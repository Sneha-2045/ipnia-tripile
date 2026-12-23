const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { integrationStatus } = require("../src/config/integrationStatus");
const { signAuthToken, verifyAuthToken } = require("../src/services/authToken");
const { verifyWebhookSignature, createCashfreeOrder } = require("../src/services/cashfreeService");

test("configuration status never returns credential values", () => {
  const previous = process.env.JSEARCH_API_KEY;
  process.env.JSEARCH_API_KEY = "test-only-private-value";
  try {
    const status = integrationStatus();
    assert.equal(status.jsearch.configured, true);
    assert.doesNotMatch(JSON.stringify(status), /test-only-private-value/);
  } finally {
    if (previous === undefined) delete process.env.JSEARCH_API_KEY;
    else process.env.JSEARCH_API_KEY = previous;
  }
});

test("JWT and Cashfree signatures validate with isolated test credentials", () => {
  const previous = Object.fromEntries(["JWT_SECRET", "CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET", "CASHFREE_WEBHOOK_SECRET"].map((key) => [key, process.env[key]]));
  Object.assign(process.env, { JWT_SECRET: "test-only-jwt", CASHFREE_CLIENT_ID: "test-only-id", CASHFREE_CLIENT_SECRET: "test-only-secret", CASHFREE_WEBHOOK_SECRET: "test-only-webhook" });
  try {
    const token = signAuthToken({ _id: "test-user", email: "test@example.invalid" });
    assert.equal(verifyAuthToken(token).sub, "test-user");
    const rawBody = '{"test":true}', timestamp = "123";
    const signature = crypto.createHmac("sha256", process.env.CASHFREE_WEBHOOK_SECRET).update(timestamp + rawBody).digest("base64");
    assert.equal(verifyWebhookSignature({ rawBody, timestamp, signature }), true);
    assert.equal(verifyWebhookSignature({ rawBody: rawBody + " ", timestamp, signature }), false);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Cashfree order initialization builds the expected request without contacting a provider", async (t) => {
  const previous = Object.fromEntries(["CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET", "CASHFREE_ENV"].map((key) => [key, process.env[key]]));
  Object.assign(process.env, { CASHFREE_CLIENT_ID: "test-id", CASHFREE_CLIENT_SECRET: "test-secret", CASHFREE_ENV: "sandbox" });
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://sandbox.cashfree.com/pg/orders");
    assert.equal(options.headers["x-client-id"], "test-id");
    assert.equal(JSON.parse(options.body).order_id, "test-order");
    return new Response(JSON.stringify({ order_id: "test-order" }), { status: 200 });
  });
  const order = await createCashfreeOrder({ orderId: "test-order", amount: 10, currency: "INR", customer: { name: "Test", email: "test@example.invalid", phone: "0000000000" }, returnUrl: "https://example.invalid/return", notifyUrl: "https://example.invalid/webhook" });
  assert.equal(order.order_id, "test-order");
});
