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
test("student eligibility, name, expiry and domestic fares", () => {
  assert.throws(() => calculateCredit(campaign, { ...claim, status: "pending" }, offer, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, { ...claim, eligibleThrough: "2027-04-09" }, offer, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, offer, "Other Person", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, expires_at: "2026-12-31" }, "Alex Morgan", now), PromotionError);
  const domestic = { ...offer, slices: [{ ...offer.slices[0], destination: { iata_country_code: "IN" } }] };
  assert.equal(internationalDeparture(domestic), null);
  assert.equal(calculateCredit(campaign, claim, domestic, "Alex Morgan", now).payableUsdCents, 35025);
});
test("senior age is evaluated on the departure date", () => {
  assert.equal(seniorEligibleFrom("1962-04-10", 65), "2027-04-10");
  const senior = { ...claim, type: "senior", seniorEligibleFrom: "2027-04-10" };
  assert.equal(calculateCredit(campaign, senior, offer, "Alex Morgan", now).creditUsdCents, 10000);
  assert.throws(() => calculateCredit(campaign, { ...senior, seniorEligibleFrom: "2027-04-11" }, offer, "Alex Morgan", now), PromotionError);
  assert.equal(seniorEligibleFrom("1960-02-29", 65), "2025-03-01");
});
test("integer arithmetic rejects missing rates and insufficient fares", () => {
  assert.equal(usdCents("100.05"), 10005);
  assert.throws(() => usdCents("100.005"), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, total_currency: "INR" }, "Alex Morgan", now), PromotionError);
  assert.throws(() => calculateCredit(campaign, claim, { ...offer, total_amount: "100.00" }, "Alex Morgan", now), PromotionError);
});
test("a reserved or redeemed offer cannot be reserved again", async t => {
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
test("both categories qualify on domestic and international flights after review", () => {
  const domestic = { ...offer, slices: [{ ...offer.slices[0], destination: { iata_country_code: "IN" } }] };
  for (const type of ["student", "senior"]) for (const raw of [domestic, offer]) {
    const verified = { ...claim, type, seniorEligibleFrom: "2020-01-01" };
    assert.equal(calculateCredit(campaign, verified, raw, "Alex Morgan", now).payableMinor, 35025);
    assert.throws(() => calculateCredit(campaign, { ...verified, status: "pending" }, raw, "Alex Morgan", now));
  }
  assert.throws(() => calculateCredit(campaign, { ...claim, type: "student+senior" }, offer, "Alex Morgan", now));
});
test("converted credits use currency minor units, including zero-decimal currencies", () => {
  const inr = calculateCredit(campaign, claim, { ...offer, total_currency: "INR", total_amount: "65000.00" },
    "Alex Morgan", now, { rate: 83.25, source: "ECB_REFERENCE", date: "2027-01-01" });
  assert.equal(inr.creditMinor, 832500);
  assert.equal(inr.payableMinor, 5667500);
  const jpy = calculateCredit(campaign, claim, { ...offer, total_currency: "JPY", total_amount: "65000" },
    "Alex Morgan", now, { rate: 150, source: "ECB_REFERENCE", date: "2027-01-01" });
  assert.equal(jpy.digits, 0);
  assert.equal(jpy.payableMinor, 50000);
  const { matchesPromoPayment } = require("../src/services/flightPromotion");
  assert.equal(matchesPromoPayment({ flightPromotion: inr }, { order_currency: "INR", order_amount: 56675 }), true);
  assert.equal(matchesPromoPayment({ flightPromotion: inr }, { order_currency: "INR", order_amount: 65000 }), false);
});
test("reference rates use the USD cross rate and reject missing data", () => {
  const { parseRates } = require("../src/services/promotionFx");
  const parsed = parseRates('<Cube time="2027-01-01"><Cube currency="USD" rate="1.25"/><Cube currency="INR" rate="100"/></Cube>');
  assert.equal(parsed.rates.INR / parsed.rates.USD, 80);
  assert.throws(() => parseRates('<Cube time="2027-01-01"/>'));
});
test("converted quote is bound to the offer, user and claim", async t => {
  const { FlightPromoCampaign: C, FlightPromoClaim: Q, FlightPromoRedemption: R } = require("../src/models/FlightPromotion");
  const { quoteCredit, readCreditQuote } = require("../src/services/flightPromotion");
  const query = v => ({ session: async () => v });
  process.env.FLIGHT_PROMO_CAMPAIGN_ID = "test";
  process.env.FLIGHT_PRICE_AUDIT_SECRET = "test-only";
  t.mock.method(C, "findOne", () => query(campaign));
  t.mock.method(Q, "findOne", () => query(claim));
  t.mock.method(R, "exists", () => query(null));
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, text: async () =>
    '<Cube time="' + new Date().toISOString().slice(0, 10) + '"><Cube currency="USD" rate="1.25"/><Cube currency="INR" rate="100"/></Cube>' }));
  const raw = { ...offer, expires_at: new Date(Date.now() + 3600000).toISOString(),
    slices: [{ ...offer.slices[0], segments: [{ departing_at: "2030-04-10T12:00:00" }] }],
    total_currency: "INR", total_amount: "65000.00" };
  const claimId = "507f1f77bcf86cd799439011";
  t.mock.method(Q, "findOne", () => query({ ...claim, _id: claimId, eligibleThrough: "2031-01-01" }));
  try {
    const q = await quoteCredit({ userId: "user", claimId, raw, customerName: "Alex Morgan" });
    assert.equal(q.payableMinor, 5700000);
    assert.ok(readCreditQuote(q.quoteToken, raw, "user", claimId));
    assert.equal(readCreditQuote(q.quoteToken, raw, "other", claimId), null);
    assert.equal(readCreditQuote(q.quoteToken, { ...raw, total_amount: "66000.00" }, "user", claimId), null);
    const payable = await quoteCredit({ userId: "user", claimId, raw, customerName: "Alex Morgan", session: {}, quoteToken: q.quoteToken });
    assert.equal(payable.payableMinor, q.payableMinor);
    await assert.rejects(quoteCredit({ userId: "user", claimId, raw, customerName: "Alex Morgan", session: {} }), /Review the converted credit/);
  } finally { delete process.env.FLIGHT_PROMO_CAMPAIGN_ID; }
});
test("verified eligibility can be used only with matching funded terms and acceptance", async t => {
  const { eligibilityPolicy, quoteCredit } = require("../src/services/flightPromotion");
  const { FlightPromoCampaign: C, FlightPromoClaim: Q, FlightPromoRedemption: R } = require("../src/models/FlightPromotion");
  const policy = eligibilityPolicy();
  const c = { ...campaign, termsVersion: policy.termsVersion, seniorAge: policy.seniorAge };
  const claimId = "507f1f77bcf86cd799439011";
  const verified = { ...claim, _id: claimId, campaignId: policy.id, termsVersion: policy.termsVersion, eligibleThrough: "2031-01-01" };
  const raw = { ...offer, expires_at: new Date(Date.now() + 3600000).toISOString(),
    slices: [{ ...offer.slices[0], segments: [{ departing_at: "2030-04-10T12:00:00" }] }] };
  const query = v => ({ session: async () => v });
  process.env.FLIGHT_PROMO_CAMPAIGN_ID = "test";
  t.mock.method(C, "findOne", () => query(c));
  t.mock.method(Q, "findOne", () => query(verified));
  t.mock.method(R, "exists", () => query(null));
  try {
    await assert.rejects(quoteCredit({ userId: "user", claimId, raw, customerName: "Alex Morgan" }), /Accept the current campaign terms/);
    verified.acceptedCampaignId = c._id;
    verified.acceptedCampaignTermsVersion = c.termsVersion;
    const q = await quoteCredit({ userId: "user", claimId, raw, customerName: "Alex Morgan" });
    assert.equal(q.payableMinor, 35025);
  } finally { delete process.env.FLIGHT_PROMO_CAMPAIGN_ID; }
});
