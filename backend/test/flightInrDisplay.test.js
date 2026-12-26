const test = require("node:test");
const assert = require("node:assert/strict");
const { convertToInr, addInrDisplay } = require("../src/services/flightInrDisplay");

test("converts via USD reference rates without relabeling provider prices", async (t) => {
  const rates = { USD: 1, INR: 90, EUR: 0.9 };
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ result: "success", rates, time_last_update_unix: Math.floor(Date.now() / 1000) })));
  assert.equal(convertToInr("10", "EUR", { rates }), "1000.00");
  assert.equal(convertToInr("123", "INR"), "123.00");
  assert.equal(convertToInr("10", "XYZ", { rates }), null);
  const [flight] = await addInrDisplay([{ totalAmount: "10", totalCurrency: "EUR", providerAmount: "10", providerCurrency: "EUR" }]);
  assert.equal(flight.inrDisplay.total, "1000.00");
  assert.equal(flight.providerCurrency, "EUR");
  assert.equal(flight.providerAmount, "10");
});
