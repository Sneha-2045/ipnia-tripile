const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateCredit, seniorEligibleFrom, usdCents, PromotionError, internationalDeparture } = require("../src/services/flightPromotion");
const now = new Date("2027-01-01T00:00:00Z");
const campaign = { _id: "test", amountUsdCents: 10000, termsVersion: "v1", seniorAge: 65 };
const claim = { _id: "claim", campaignId: "test", termsVersion: "v1", status: "approved", type: "student",
  verifiedName: "Alex Morgan", eligibleThrough: "2027-12-31" };
const offer = { id: "off_test", live_mode: true, expires_at: "2027-01-01T01:00:00Z",
  total_amount: "450.25", total_currency: "USD", slices: [{
    origin: { iata_country_code: "IN" }, destination: { iata_country_code: "GB" },
    segments: [{ departing_at: "2027-04-10T12:00:00" }],
  }] };
test("student credit preserves the provider fare and calculates payable cents", () => {
  const q = calculateCredit(campaign, claim, offer, "Mr Alex Morgan", now);
  assert.equal(q.originalUsdCents, 45025);
  assert.equal(q.creditUsdCents, 10000);
  assert.equal(q.payableUsdCents, 35025);
  assert.equal(offer.total_amount, "450.25");
});
test("student eligibility, name, expiry and domestic restrictions", () => {
  assert.throws(() => calculateCredit(campaign, { ...claim, status: "pending" }, offer, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, { ...claim, eligibleThrough: "2027-04-09" }, offer, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, offer, "Other Person", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, expires_at: "2026-12-31" }, "Alex Morgan", now), PromotionError);
  const domestic = { ...offer, slices: [{ ...offer.slices[0], destination: { iata_country_code: "IN" } }] };
  assert.equal(internationalDeparture(domestic), null);
  assert.throws(() => calculateCredit(campaign, claim, domestic, "Alex Morgan", now), PromotionError);
});
test("senior age is evaluated on the departure date", () => {
  assert.equal(seniorEligibleFrom("1962-04-10", 65), "2027-04-10");
  const senior = { ...claim, type: "senior", seniorEligibleFrom: "2027-04-10" };
  assert.equal(calculateCredit(campaign, senior, offer, "Alex Morgan", now).creditUsdCents, 10000);
  assert.throws(() => calculateCredit(campaign, { ...senior, seniorEligibleFrom: "2027-04-11" }, offer, "Alex Morgan", now), PromotionError);
  assert.equal(seniorEligibleFrom("1960-02-29", 65), "2025-03-01");
});
test("USD-only integer arithmetic rejects mismatched currencies and insufficient fares", () => {
  assert.equal(usdCents("100.05"), 10005);
  assert.throws(() => usdCents("100.005"), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, total_currency: "INR" }, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, total_amount: "100.00" }, "Alex Morgan", now), PromotionError);
});
test("a reserved or redeemed campaign cannot be reserved again", async t => {
  const { FlightPromoCampaign: C, FlightPromoClaim: Q, FlightPromoRedemption: R } = require("../src/models/FlightPromotion");
  const { quoteCredit } = require("../src/services/flightPromotion");
  const query = value => ({ session: async () => value });
  t.mock.method(C, "findOne", () => query(campaign));
  t.mock.method(Q, "findOne", () => query(claim));
  t.mock.method(R, "exists", () => query({ _id: "already-used" }));
  process.env.FLIGHT_PROMO_CAMPAIGN_ID = "test";
  await assert.rejects(quoteCredit({ userId: "user", claimId: "507f1f77bcf86cd799439011", raw: offer, customerName: "Alex Morgan" }), /already been reserved/);
  delete process.env.FLIGHT_PROMO_CAMPAIGN_ID;
});
test("Cashfree confirmation must match the reserved credit payable and currency", () => {
  const { matchesPromoPayment } = require("../src/services/flightPromotion");
  const payment = { flightPromotion: { payableUsdCents: 35025 } };
  assert.equal(matchesPromoPayment(payment, { order_currency: "USD", order_amount: 350.25 }), true);
  assert.equal(matchesPromoPayment(payment, { order_currency: "USD", order_amount: 450.25 }), false);
  assert.equal(matchesPromoPayment(payment, { order_currency: "INR", order_amount: 350.25 }), false);
  assert.equal(matchesPromoPayment(payment, {}), false);
});
