const test = require("node:test");
const assert = require("node:assert/strict");
const { createOfferRequest } = require("../src/services/duffelService");

test("Duffel invalid airport responses identify the rejected field", async t => {
  const previous = process.env.DUFFEL_API_KEY;
  process.env.DUFFEL_API_KEY = "test-fixture";
  t.after(() => {
    if (previous === undefined) delete process.env.DUFFEL_API_KEY;
    else process.env.DUFFEL_API_KEY = previous;
  });
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    errors: [{ code: "invalid_iata_code", message: "Field 'destination' is invalid." }],
  }), { status: 422 }));
  await assert.rejects(
    createOfferRequest({ origin: "LHR", destination: "AHA", departureDate: "2027-03-01", adults: 1 }),
    error => error.code === "DUFFEL_INVALID_AIRPORT" && error.details.airportField === "destination"
  );
});
