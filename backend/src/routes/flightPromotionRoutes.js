const express = require("express");
const mongoose = require("mongoose");
const { requireAuth, requireAdmin } = require("../middleware/requireAuth");
const { FlightPromoClaim: Claim, FlightPromoRedemption: Redemption, FlightPromoCampaign: Campaign } = require("../models/FlightPromotion");
const { Payment } = require("../models/Payment");
const { getOfferById } = require("../services/duffelService");
const { verifyFlightPriceSnapshot } = require("../services/flightPriceAudit");
const { PromotionError, eligibilityPolicy, activeCampaign, publicCampaign, seniorEligibleFrom, validDay, quoteCredit } = require("../services/flightPromotion");
const router = express.Router();

function handle(error, res, next) {
  if (error instanceof PromotionError) return res.status(error.status).json({ success: false, message: error.message });
  return next(error);
}
router.get("/campaign", async (_req, res, next) => {
  try { res.set("Cache-Control", "no-store").json({ success: true, campaign: publicCampaign(await activeCampaign()) }); }
  catch (e) { next(e); }
});
async function eligibilityContext() {
  const campaign = await activeCampaign();
  return campaign ? publicCampaign(campaign) : eligibilityPolicy();
}
function claimCampaignIds(campaign) {
  const policy = eligibilityPolicy();
  return campaign.termsVersion === policy.termsVersion && campaign.seniorAge === policy.seniorAge
    ? [...new Set([campaign.id, policy.id])] : [campaign.id];
}
router.get("/eligibility", async (_req, res, next) => {
  try {
    const campaign = await activeCampaign();
    res.set("Cache-Control", "no-store").json({ success: true,
      policy: campaign ? publicCampaign(campaign) : eligibilityPolicy(), creditAvailable: Boolean(campaign) });
  }
  catch (e) { next(e); }
});
router.get("/claim", requireAuth, async (req, res, next) => {
  try {
    const campaign = await eligibilityContext();
    const claim = await Claim.findOne({ campaignId: { $in: claimCampaignIds(campaign) }, userId: req.auth.userId }).lean();
    res.set("Cache-Control", "no-store").json({ success: true, claim: claim ? {
      id: claim._id, type: claim.type, status: claim.status,
      termsAccepted: claim.campaignId === campaign.id || claim.acceptedCampaignId === campaign.id,
    } : null });
  } catch (e) { next(e); }
});
router.post("/accept-terms", requireAuth, async (req, res, next) => {
  try {
    const campaign = await activeCampaign();
    if (!campaign || req.body.termsVersion !== campaign.termsVersion || !mongoose.isValidObjectId(req.body.claimId))
      throw new PromotionError("Current campaign terms are required.");
    const claim = await Claim.findOneAndUpdate({ _id: req.body.claimId, userId: req.auth.userId,
      campaignId: { $in: claimCampaignIds(publicCampaign(campaign)) } },
      { $set: { acceptedCampaignId: campaign._id, acceptedCampaignTermsVersion: campaign.termsVersion, campaignAcceptedAt: new Date() } }, { new: true });
    if (!claim) throw new PromotionError("Eligibility request not found.", 404);
    res.json({ success: true });
  } catch (e) { handle(e, res, next); }
});
router.post("/claim", requireAuth, async (req, res, next) => {
  try {
    const campaign = await eligibilityContext();
    if (!["student", "senior"].includes(req.body.type) || req.body.termsVersion !== campaign.termsVersion || req.body.statusConfirmed !== true)
      throw new PromotionError("Select an offer and accept the current terms.");
    if (req.body.type === "senior" && (!validDay(req.body.birthDate) || req.body.birthDate > new Date().toISOString().slice(0, 10)))
      throw new PromotionError("A valid date of birth is required.");
    const existing = await Claim.findOne({ campaignId: { $in: claimCampaignIds(campaign) }, userId: req.auth.userId });
    const claim = existing || await Claim.findOneAndUpdate({ campaignId: campaign.id, userId: req.auth.userId },
      { $setOnInsert: { type: req.body.type, status: "pending", termsVersion: campaign.termsVersion, acceptedAt: new Date() } }, { upsert: true, new: true });
    res.json({ success: true, claim: { id: claim._id, type: claim.type, status: claim.status } });
  } catch (e) { handle(e, res, next); }
});
// Reviewers verify evidence through the operator's approved offline process.
router.get("/review", requireAdmin, async (_req, res, next) => {
  try {
    const claims = await Claim.find({ status: "pending" }).sort({ createdAt: 1 }).limit(50)
      .select("campaignId userId type termsVersion createdAt").lean();
    res.set("Cache-Control", "no-store").json({ success: true, claims });
  } catch (e) { next(e); }
});
router.post("/review/:id", requireAdmin, async (req, res, next) => {
  try {
    const { decision, verifiedName, eligibleThrough, birthDate, reviewReference } = req.body;
    if (!mongoose.isValidObjectId(req.params.id) || !["approved", "rejected"].includes(decision) ||
        typeof reviewReference !== "string" || !reviewReference.trim()) throw new PromotionError("A review decision and reference are required.");
    const claim = await Claim.findOne({ _id: req.params.id, status: "pending" });
    if (!claim) throw new PromotionError("Pending claim not found.", 404);
    const policy = eligibilityPolicy();
    const campaign = claim.campaignId === policy.id ? policy : await Campaign.findById(claim.campaignId);
    if (!campaign) throw new PromotionError("Campaign not found.", 404);
    const changes = { status: decision, reviewedBy: req.auth.userId, reviewedAt: new Date(), reviewReference: reviewReference.trim() };
    if (decision === "approved") {
      if (typeof verifiedName !== "string" || verifiedName.trim().length < 2) throw new PromotionError("Verified traveller name is required.");
      changes.verifiedName = verifiedName.trim();
      if (claim.type === "student") {
        if (!validDay(eligibleThrough)) throw new PromotionError("Student eligibility end date is required.");
        changes.eligibleThrough = eligibleThrough;
      } else {
        changes.seniorEligibleFrom = seniorEligibleFrom(birthDate, campaign.seniorAge);
      }
    }
    const updated = await Claim.findOneAndUpdate({ _id: claim._id, status: "pending" }, { $set: changes }, { new: true });
    if (!updated) throw new PromotionError("This claim has already been reviewed.", 409);
    res.json({ success: true, status: updated.status });
  } catch (e) { handle(e, res, next); }
});
router.post("/quote", requireAuth, async (req, res, next) => {
  try {
    const { claimId, flightOfferId, travellerName, priceAuditToken } = req.body;
    if (typeof flightOfferId !== "string" || !flightOfferId.startsWith("off_"))
      throw new PromotionError("A current flight offer is required.");
    const raw = await getOfferById(flightOfferId);
    const snapshot = verifyFlightPriceSnapshot(priceAuditToken);
    if (!snapshot || snapshot.offerId !== flightOfferId || raw?.id !== flightOfferId ||
        snapshot.currency !== raw.total_currency || Number(snapshot.amount) !== Number(raw.total_amount))
      throw new PromotionError("The flight price changed or expired. Search again before using the offer.");
    const quote = await quoteCredit({ userId: req.auth.userId, claimId, raw, customerName: travellerName });
    res.set("Cache-Control", "no-store").json({ success: true, quote });
  } catch (e) { handle(e, res, next); }
});
// Release only after an operator has reconciled the Cashfree order externally.
router.post("/release/:orderId", requireAdmin, async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    if (req.body.noChargeConfirmed !== true || typeof req.body.reference !== "string" || !req.body.reference.trim())
      throw new PromotionError("Confirmed reconciliation and reference are required.");
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({ ipniaOrderId: req.params.orderId }).session(session);
      if (!payment || !["FAILED", "USER_DROPPED"].includes(payment.paymentStatus))
        throw new PromotionError("Only reconciled failed or dropped payments can be released.");
      const r = await Redemption.findOneAndUpdate({ orderId: req.params.orderId, status: "reserved" },
        { $set: { status: "released", reconciliationReference: req.body.reference.trim() }, $unset: { redemptionKey: 1 } }, { new: true, session });
      if (!r) throw new PromotionError("Reservation not found.", 404);
      await Campaign.updateOne({ _id: r.campaignId }, { $inc: { remainingUsdCents: r.amountUsdCents } }, { session });
    });
    res.json({ success: true });
  } catch (e) { handle(e, res, next); } finally { await session.endSession(); }
});
module.exports = router;
