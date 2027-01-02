const mongoose = require("mongoose");
const crypto = require("node:crypto");
const { getPromotionRate, minorDigits } = require("./promotionFx");
const { getFlightPriceAuditSecret } = require("./flightPriceAudit");
const { FlightPromoCampaign: Campaign, FlightPromoClaim: Claim, FlightPromoRedemption: Redemption } = require("../models/FlightPromotion");

class PromotionError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function eligibilityPolicy() {
  const configured = Number(process.env.FLIGHT_BENEFITS_SENIOR_AGE || 65);
  const seniorAge = Number.isInteger(configured) && configured >= 18 && configured <= 120 ? configured : 65;
  return { _id: `flight-eligibility-v1-age${seniorAge}`, id: `flight-eligibility-v1-age${seniorAge}`, amountUsdCents: 10000, currency: "USD", seniorAge,
    termsVersion: `flight-eligibility-v1-age${seniorAge}`,
    terms: "Eligibility is reviewed by IPNIA. Students must provide current enrolment evidence. Senior citizens must meet the age requirement on departure. One credit may be applied per eligible booking, subject to the funded campaign terms shown at checkout." };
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
  return Campaign.findOne({ _id: id, active: true, amountUsdCents: 10000, startsAt: { $lte: now }, endsAt: { $gt: now },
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
function flightDeparture(raw) {
  if (!raw?.live_mode || !Array.isArray(raw.slices) || !raw.slices.length) return null;
  const dates = raw.slices.map(s => s.segments?.[0]?.departing_at?.slice(0, 10));
  return dates.every(validDay) ? dates.sort()[0] : null;
}
function amountMinor(value, digits) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(String(value));
  if (!match || (match[2] || "").slice(digits).replace(/0/g, "")) throw new PromotionError("Invalid fare precision.");
  const result = Number(match[1]) * 10 ** digits + Number((match[2] || "").slice(0, digits).padEnd(digits, "0"));
  if (!Number.isSafeInteger(result)) throw new PromotionError("Invalid fare amount.");
  return result;
}
function calculateCredit(c, claim, raw, customerName, now = new Date(), fx = null) {
  const policy = eligibilityPolicy();
  const matchesPolicy = claim?.campaignId === policy.id && c?.termsVersion === policy.termsVersion && c?.seniorAge === policy.seniorAge;
  if (!c || !claim || claim.status !== "approved" || (!matchesPolicy && claim.campaignId !== c._id) || claim.termsVersion !== c.termsVersion)
    throw new PromotionError("An approved offer is required.");
  if (!claim.verifiedName || nameKey(claim.verifiedName) !== nameKey(customerName))
    throw new PromotionError("The verified traveller must be the primary traveller.");
  if (!raw?.expires_at || !Number.isFinite(Date.parse(raw.expires_at)) || Date.parse(raw.expires_at) <= now.getTime()) throw new PromotionError("The flight offer has expired.");
  const departure = flightDeparture(raw);
  if (!departure || departure < now.toISOString().slice(0, 10)) throw new PromotionError("A current flight offer is required.");
  if (claim.type === "student" && (!validDay(claim.eligibleThrough) || claim.eligibleThrough < departure))
    throw new PromotionError("Student verification does not cover the departure date.");
  if (claim.type === "senior" && (!validDay(claim.seniorEligibleFrom) || claim.seniorEligibleFrom > departure))
    throw new PromotionError("The senior age requirement is not met on departure.");
  if (!["student", "senior"].includes(claim.type)) throw new PromotionError("Invalid offer category.");
  const currency = raw.total_currency;
  let digits;
  try { digits = minorDigits(currency); } catch { throw new PromotionError("Unsupported payment currency."); }
  if (currency === "USD") fx = { rate: 1, date: null, source: "USD" };
  if (!fx || !Number.isFinite(fx.rate) || fx.rate <= 0) throw new PromotionError("Exchange rate is required.");
  const originalMinor = amountMinor(raw.total_amount, digits);
  if (!Number.isSafeInteger(c.amountUsdCents) || c.amountUsdCents < 1) throw new PromotionError("Invalid credit amount.");
  const creditMinor = Math.round(c.amountUsdCents / 100 * fx.rate * 10 ** digits);
  const payableMinor = originalMinor - creditMinor;
  if (!Number.isSafeInteger(creditMinor) || creditMinor < 1 || payableMinor < 10 ** digits)
    throw new PromotionError("The fare must exceed the credit by at least one currency unit.");
  return { campaignId: c._id, claimId: String(claim._id), type: claim.type, termsVersion: c.termsVersion,
    currency, digits, originalMinor, creditMinor, payableMinor, creditUsdCents: c.amountUsdCents,
    fx: { rate: fx.rate, date: fx.date, source: fx.source },
    ...(currency === "USD" ? { originalUsdCents: originalMinor, payableUsdCents: payableMinor } : {}) };
}
function signCreditQuote(quote, raw, userId) {
  const payload = Buffer.from(JSON.stringify({ quote, offerId: raw.id, fare: String(raw.total_amount),
    userId, expires: Math.min(Date.now() + 15 * 60000, Date.parse(raw.expires_at)) })).toString("base64url");
  const sig = crypto.createHmac("sha256", getFlightPriceAuditSecret()).update("promo-quote:" + payload).digest("base64url");
  return payload + "." + sig;
}
function readCreditQuote(token, raw, userId, claimId) {
  try {
    const [payload, signature, extra] = String(token || "").split(".");
    if (!payload || !signature || extra) return null;
    const expected = crypto.createHmac("sha256", getFlightPriceAuditSecret()).update("promo-quote:" + payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.expires > Date.now() && data.offerId === raw.id && data.fare === String(raw.total_amount) &&
      data.quote.currency === raw.total_currency && data.userId === userId && data.quote.claimId === claimId ? data.quote : null;
  } catch { return null; }
}
async function quoteCredit({ userId, claimId, raw, customerName, session = null, quoteToken = null }) {
  if (!userId || !mongoose.isValidObjectId(claimId)) throw new PromotionError("Sign in and select an approved offer.");
  const c = await activeCampaign(new Date(), session);
  if (!c) throw new PromotionError("This promotion is not currently available.");
  const policy = eligibilityPolicy();
  const acceptedIds = c.termsVersion === policy.termsVersion && c.seniorAge === policy.seniorAge ? [c._id, policy.id] : [c._id];
  const claim = await Claim.findOne({ _id: claimId, userId, campaignId: { $in: acceptedIds } }).session(session);
  if (claim && claim.campaignId !== c._id &&
      (claim.acceptedCampaignId !== c._id || claim.acceptedCampaignTermsVersion !== c.termsVersion))
    throw new PromotionError("Accept the current campaign terms before using this credit.");
  const key = c._id + ":offer:" + raw.id;
  const used = await Redemption.exists({ $or: [{ redemptionKey: key },
    { campaignId: c._id, offerId: raw.id, status: { $in: ["reserved", "redeemed"] } }] }).session(session);
  if (used) throw new PromotionError("This flight offer has already been reserved or redeemed.");
  const previous = quoteToken && readCreditQuote(quoteToken, raw, userId, claimId);
  if (quoteToken && !previous) throw new PromotionError("The credit quote expired. Review your flight again.");
  if (session && raw.total_currency !== "USD" && !previous) throw new PromotionError("Review the converted credit before payment.");
  let fx;
  try { fx = previous?.fx || await getPromotionRate(raw.total_currency); }
  catch { throw new PromotionError("Exchange rates are temporarily unavailable. Please try again."); }
  const quote = calculateCredit(c, claim, raw, customerName, new Date(), fx);
  if (previous && (previous.campaignId !== quote.campaignId || previous.type !== quote.type ||
      previous.creditMinor !== quote.creditMinor || previous.payableMinor !== quote.payableMinor))
    throw new PromotionError("The credit changed. Review your flight again.");
  return { ...quote, ...(!session ? { quoteToken: signCreditQuote(quote, raw, userId) } : {}) };
}
// Called inside the same MongoDB transaction as the payment record creation.
async function reserveCredit({ userId, claimId, raw, customerName, orderId, session, quoteToken }) {
  if (!session) throw new Error("A transaction is required");
  const quote = await quoteCredit({ userId, claimId, raw, customerName, session, quoteToken });
  const funded = await Campaign.updateOne({ _id: quote.campaignId, active: true,
    remainingUsdCents: { $gte: quote.creditUsdCents } }, { $inc: { remainingUsdCents: -quote.creditUsdCents } }, { session });
  if (!funded.modifiedCount) throw new PromotionError("The promotional budget is exhausted.");
  await Redemption.create([{ campaignId: quote.campaignId, userId, claimId, orderId,
    redemptionKey: quote.campaignId + ":offer:" + raw.id,
    offerId: raw.id, type: quote.type, originalMinor: quote.originalMinor, creditMinor: quote.creditMinor,
    payableMinor: quote.payableMinor, currency: quote.currency, verificationStatus: "approved",
    amountUsdCents: quote.creditUsdCents }], { session });
  return { ...quote, userId, verificationStatus: "approved", bookingReference: orderId };
}
async function recordPromoPayment(orderId, status) {
  if (status !== "SUCCESS") return;
  await Redemption.updateOne({ orderId, status: "reserved" }, { $set: { status: "redeemed" } });
}
function matchesPromoPayment(payment, order) {
  if (!payment.flightPromotion) return true;
  try {
    const p = payment.flightPromotion;
    const currency = p.currency || "USD";
    const digits = p.digits ?? 2;
    return order?.order_currency === currency &&
      amountMinor(order.order_amount, digits) === (p.payableMinor ?? p.payableUsdCents);
  } catch { return false; }
}
module.exports = { PromotionError, eligibilityPolicy, validDay, seniorEligibleFrom, usdCents, internationalDeparture,
  calculateCredit, flightDeparture, amountMinor, readCreditQuote, activeCampaign, publicCampaign, quoteCredit, reserveCredit, recordPromoPayment, matchesPromoPayment };
