const mongoose = require("mongoose");
const { FlightPromoCampaign: Campaign, FlightPromoClaim: Claim, FlightPromoRedemption: Redemption } = require("../models/FlightPromotion");

class PromotionError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function validDay(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
}
function nameKey(s) { return String(s || "").trim().replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, "").replace(/\s+/g, " ").toLocaleLowerCase("en"); }
function seniorEligibleFrom(dob, age) {
  if (!validDay(dob) || !Number.isInteger(age) || age < 18 || age > 120) throw new PromotionError("Invalid birth date or age threshold.");
  const [y, m, d] = dob.split("-").map(Number);
  const year = y + age;
  // A leap-day birthday reaches the threshold on March 1 in a non-leap year.
  return new Date(Date.UTC(year, m - 1, d)).toISOString().slice(0, 10);
}
function usdCents(value) {
  const s = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) throw new PromotionError("This fare cannot be credited in USD.");
  const [whole, fraction = ""] = s.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new PromotionError("Invalid fare amount.");
  return cents;
}
async function activeCampaign(now = new Date(), session = null) {
  const id = process.env.FLIGHT_PROMO_CAMPAIGN_ID;
  if (!id) return null;
  return Campaign.findOne({ _id: id, active: true, startsAt: { $lte: now }, endsAt: { $gt: now },
    fundingReference: { $type: "string", $ne: "" }, fulfillmentReference: { $type: "string", $ne: "" },
    $expr: { $gte: ["$remainingUsdCents", "$amountUsdCents"] } }).session(session);
}
function publicCampaign(c) {
  if (!c) return null;
  return { id: c._id, amountUsdCents: c.amountUsdCents, currency: "USD", seniorAge: c.seniorAge,
    termsVersion: c.termsVersion, terms: c.terms, endsAt: c.endsAt };
}
function internationalDeparture(raw) {
  if (!raw?.live_mode || !Array.isArray(raw.slices) || !raw.slices.length) return null;
  const dates = [];
  let international = false;
  for (const slice of raw.slices) {
    const a = slice.origin?.iata_country_code, b = slice.destination?.iata_country_code;
    const date = slice.segments?.[0]?.departing_at?.slice(0, 10);
    if (!a || !b || !validDay(date)) return null;
    if (a !== b) international = true;
    dates.push(date);
  }
  return international ? [...dates].sort()[0] : null;
}
function calculateCredit(c, claim, raw, customerName, now = new Date()) {
  if (!c || !claim || claim.status !== "approved" || claim.campaignId !== c._id || claim.termsVersion !== c.termsVersion)
    throw new PromotionError("An approved offer is required.");
  if (!claim.verifiedName || nameKey(claim.verifiedName) !== nameKey(customerName))
    throw new PromotionError("The verified traveller must be the primary traveller.");
  if (!raw?.expires_at || !Number.isFinite(Date.parse(raw.expires_at)) || Date.parse(raw.expires_at) <= now.getTime()) throw new PromotionError("The flight offer has expired.");
  const departure = internationalDeparture(raw);
  if (!departure || departure < now.toISOString().slice(0, 10)) throw new PromotionError("Only international flights qualify.");
  if (claim.type === "student" && (!validDay(claim.eligibleThrough) || claim.eligibleThrough < departure))
    throw new PromotionError("Student verification does not cover the departure date.");
  if (claim.type === "senior" && (!validDay(claim.seniorEligibleFrom) || claim.seniorEligibleFrom > departure))
    throw new PromotionError("The senior age requirement is not met on departure.");
  if (!["student", "senior"].includes(claim.type) || raw.total_currency !== "USD")
    throw new PromotionError("This offer is available for USD fares only.");
  const originalUsdCents = usdCents(raw.total_amount);
  const creditUsdCents = c.amountUsdCents;
  if (!Number.isSafeInteger(creditUsdCents) || creditUsdCents < 1 || originalUsdCents - creditUsdCents < 100)
    throw new PromotionError("The payable fare after credit must be at least USD 1.");
  return { campaignId: c._id, claimId: String(claim._id), type: claim.type, termsVersion: c.termsVersion,
    currency: "USD", originalUsdCents, creditUsdCents, payableUsdCents: originalUsdCents - creditUsdCents };
}
async function quoteCredit({ userId, claimId, raw, customerName, session = null }) {
  if (!userId || !mongoose.isValidObjectId(claimId)) throw new PromotionError("Sign in and select an approved offer.");
  const c = await activeCampaign(new Date(), session);
  if (!c) throw new PromotionError("This promotion is not currently available.");
  const claim = await Claim.findOne({ _id: claimId, userId, campaignId: c._id }).session(session);
  const used = await Redemption.exists({ redemptionKey: c._id + ":" + userId }).session(session);
  if (used) throw new PromotionError("This promotion has already been reserved or redeemed.");
  return calculateCredit(c, claim, raw, customerName);
}
// Called inside the same MongoDB transaction as the payment record creation.
async function reserveCredit({ userId, claimId, raw, customerName, orderId, session }) {
  if (!session) throw new Error("A transaction is required");
  const quote = await quoteCredit({ userId, claimId, raw, customerName, session });
  const funded = await Campaign.updateOne({ _id: quote.campaignId, active: true,
    remainingUsdCents: { $gte: quote.creditUsdCents } }, { $inc: { remainingUsdCents: -quote.creditUsdCents } }, { session });
  if (!funded.modifiedCount) throw new PromotionError("The promotional budget is exhausted.");
  await Redemption.create([{ campaignId: quote.campaignId, userId, claimId, orderId,
    redemptionKey: quote.campaignId + ":" + userId,
    offerId: raw.id, amountUsdCents: quote.creditUsdCents }], { session });
  return quote;
}
async function recordPromoPayment(orderId, status) {
  if (status !== "SUCCESS") return;
  await Redemption.updateOne({ orderId, status: "reserved" }, { $set: { status: "redeemed" } });
}
function matchesPromoPayment(payment, order) {
  if (!payment.flightPromotion) return true;
  try {
    return order?.order_currency === "USD" &&
      usdCents(order.order_amount) === payment.flightPromotion.payableUsdCents;
  } catch { return false; }
}
module.exports = { PromotionError, validDay, seniorEligibleFrom, usdCents, internationalDeparture,
  calculateCredit, activeCampaign, publicCampaign, quoteCredit, reserveCredit, recordPromoPayment, matchesPromoPayment };
