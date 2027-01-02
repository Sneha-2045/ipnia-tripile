const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const duffel = require("../src/services/duffelService");
const cashfree = require("../src/services/cashfreeService");
const { Payment } = require("../src/models/Payment");
const { FlightPromoCampaign: C, FlightPromoClaim: Q, FlightPromoRedemption: R } = require("../src/models/FlightPromotion");
const { signFlightPriceSnapshot } = require("../src/services/flightPriceAudit");

test("payment creates a Cashfree order for the funded payable amount and records the original fare", async t => {
  process.env.FLIGHT_PROMO_CAMPAIGN_ID = "test";
  process.env.FLIGHT_PRICE_AUDIT_SECRET = "isolated-test-only";
  const raw = { id: "off_test", live_mode: true, expires_at: new Date(Date.now() + 3600000).toISOString(),
    total_amount: "450.25", total_currency: "USD", slices: [{
      origin: { iata_country_code: "IN" }, destination: { iata_country_code: "GB" },
      segments: [{ departing_at: "2030-04-10T12:00:00" }],
    }] };
  const c = { _id: "test", amountUsdCents: 10000, termsVersion: "v1", seniorAge: 65 };
  const claim = { _id: "507f1f77bcf86cd799439011", campaignId: "test", termsVersion: "v1", type: "student",
    status: "approved", verifiedName: "Alex Morgan", eligibleThrough: "2031-01-01" };
  const query = v => ({ session: async () => v });
  const session = { withTransaction: async fn => fn(), endSession: async () => {} };
  t.mock.method(mongoose, "startSession", async () => session);
  t.mock.method(duffel, "getOfferById", async () => raw);
  t.mock.method(C, "findOne", () => query(c));
  t.mock.method(Q, "findOne", () => query(claim));
  t.mock.method(R, "exists", () => query(null));
  t.mock.method(C, "updateOne", async () => ({ modifiedCount: 1 }));
  let redemption, payment, cashfreeOrder;
  t.mock.method(R, "create", async docs => { redemption = docs[0]; });
  t.mock.method(Payment, "create", async docs => {
    payment = { ...(Array.isArray(docs) ? docs[0] : docs), save: async () => {} };
    return Array.isArray(docs) ? [payment] : payment;
  });
  t.mock.method(cashfree, "createCashfreeOrder", async data => {
    cashfreeOrder = data; return { order_id: data.orderId, payment_session_id: "test-session" };
  });
  const { createOrder } = require("../src/controllers/paymentController");
  const req = { auth: { userId: "user" }, body: { flightOfferId: raw.id, priceAuditToken: signFlightPriceSnapshot(raw),
    promoClaimId: claim._id, customer: { name: "Alex Morgan", email: "a@example.com", phone: "9999999999" } },
    protocol: "https", get: () => "example.com" };
  let status, response, error;
  const res = { status(n) { status = n; return this; }, json(d) { response = d; return this; } };
  await createOrder(req, res, e => { error = e; });
  assert.ifError(error);
  assert.equal(status, 201);
  assert.equal(cashfreeOrder.amount, 350.25);
  assert.equal(cashfreeOrder.currency, "USD");
  assert.equal(payment.flightPriceVerification.providerAmount, "450.25");
  assert.equal(payment.flightPromotion.creditUsdCents, 10000);
  assert.equal(redemption.amountUsdCents, 10000);
  assert.equal(response.promotion.payableUsdCents, 35025);
  delete process.env.FLIGHT_PROMO_CAMPAIGN_ID;
});
test("Cashfree order payload contains the calculated payable amount", async t => {
  process.env.CASHFREE_CLIENT_ID = "test";
  process.env.CASHFREE_CLIENT_SECRET = "test";
  process.env.CASHFREE_ENV = "sandbox";
  let payload;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    payload = JSON.parse(options.body);
    return { ok: true, text: async () => JSON.stringify({ order_id: "test", payment_session_id: "test" }) };
  });
  await cashfree.createCashfreeOrder({ orderId: "test", amount: 350.25, currency: "USD",
    customer: { name: "Alex Morgan", email: "a@example.com", phone: "9999999999" },
    returnUrl: "https://example.com/return", notifyUrl: "https://example.com/notify" });
  assert.equal(payload.order_amount, 350.25);
  assert.equal(payload.order_currency, "USD");
});
