const test = require("node:test");
const assert = require("node:assert/strict");
const { markets, byMarket, marketCandidateAt } = require("../src/services/flightMarketCatalog");
const { byCode } = require("../src/services/flightDiscoveryCatalog");
const { feedQuery, marketRouteStages } = require("../src/services/flightDealDiscovery");

test("configured markets have valid domestic origins and international targets", () => {
  assert.deepEqual(markets.map(m => m.code), ["IN","US","GB","AE","SG","MY","TH","AU","CA","DE","FR","JP"]);
  for (const market of markets) {
    assert.ok(market.airports.every(code => byCode.get(code)?.country === market.code));
    assert.ok(market.internationalAirports.every(code => byCode.has(code) && byCode.get(code).country !== market.code));
  }
});

test("rotation covers each market and alternates domestic and international where possible", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  const candidates = Array.from({length: markets.length * 80}, (_, i) => marketCandidateAt(i, now));
  candidates.forEach((route, i) => {
    const market = markets[i % markets.length];
    assert.equal(byCode.get(route.origin).country, market.code);
    assert.notEqual(route.origin, route.destination);
    assert.ok(route.departureDate > "2027-01-01");
    const international = byCode.get(route.destination).country !== market.code;
    assert.equal(international, market.airports.length < 2 || Math.floor(i / markets.length) % 2 === 1);
  });
  assert.equal(marketCandidateAt(0, now).origin, "DEL");
  assert.equal(marketCandidateAt(markets.length, now).destination, "DXB");
  assert.equal(marketCandidateAt(-1, now), null);
});

test("market feed matches departure market and groups only comparable prices", () => {
  const match = feedQuery({ market: "IN", type: "international", currency: "USD" });
  assert.equal(match.originCountry, "IN");
  assert.equal(match.domestic, false);
  assert.equal(match.currency, "USD");
  assert.ok(match.expiresAt.$gt);
  const stages = marketRouteStages();
  assert.equal(stages[0].$sort.amount, 1);
  assert.deepEqual(stages[1].$group._id, {route: "$routeKey", currency: "$currency"});
});
