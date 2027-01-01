const test = require("node:test");
const assert = require("node:assert/strict");
const { markets, byMarket, marketCandidateAt } = require("../src/services/flightMarketCatalog");
const { byCode } = require("../src/services/flightDiscoveryCatalog");
const { feedQuery, marketRouteStages } = require("../src/services/flightDealDiscovery");

test("configured markets have valid domestic origins and international targets", () => {
  assert.ok(markets.length > 100);
  assert.ok(byMarket.has("IN") && byMarket.has("BR"));
  for (const market of markets) {
    assert.ok(market.airports.every(code => byCode.get(code)?.country === market.code));
    assert.ok((market.internationalAirports || []).every(code => byCode.has(code) && byCode.get(code).country !== market.code));
  }
});

test("rotation covers each market and alternates domestic and international where possible", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  const candidates = Array.from({length: markets.length * 4}, (_, i) => marketCandidateAt(i, now));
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

test("country tabs exclude expired and unknown markets and include newly available countries", () => {
  const { summarizeAvailableMarkets } = require("../src/services/flightDealDiscovery");
  const now = new Date("2027-01-01T00:00:00Z");
  const row = (id, until) => ({ _id: id, validUntil: until, offers: 2, routes: ["r"],
    destinations: ["d"], airlines: ["a"] });
  const result = summarizeAvailableMarkets([
    row("IN", "2026-12-31T23:59:59Z"), row("BR", "2027-01-01T00:01:00Z"),
    row("ZZ", "2027-01-01T00:01:00Z"),
  ], now);
  assert.deepEqual(result.map(m => m.code), ["BR"]);
  assert.equal(result[0].routes, 1);
});

test("market feed matches departure market and groups only comparable prices", () => {
  const match = feedQuery({ market: "IN", type: "international", currency: "USD" });
  assert.equal(match.originCountry, "IN");
  assert.equal(match.domestic, false);
  assert.equal(match.currency, "USD");
  assert.ok(match.expiresAt.$gt);
  const stages = marketRouteStages();
  assert.equal(stages[1].$sort.amount, 1);
  assert.equal(stages[2].$group._id, "$routeKey");
});
