const test = require("node:test");
const assert = require("node:assert/strict");
const { airports, byCode, slots, candidatesForCycle, candidateAt } = require("../src/services/flightDiscoveryCatalog");
const { validDeals, feedQuery, searchKey, options } = require("../src/services/flightDealDiscovery");

test("catalog spans countries and continents and generates unique rotating candidates", () => {
  assert.ok(airports.length > 3000);
  assert.equal(byCode.size, airports.length);
  assert.ok(new Set(airports.map(a => a.country)).size > 150);
  assert.ok(new Set(airports.map(a => a.continent)).size >= 6);
  const first = candidatesForCycle(0).filter(Boolean);
  assert.equal(new Set(first.map(r => r.origin + "-" + r.destination)).size, first.length);
  assert.ok(first.every(r => r.origin !== r.destination && byCode.has(r.origin) && byCode.has(r.destination)));
  assert.ok(first.some(r => byCode.get(r.origin).country === byCode.get(r.destination).country));
  assert.ok(first.some(r => byCode.get(r.origin).continent !== byCode.get(r.destination).continent));
  const later = candidatesForCycle(1).filter(Boolean);
  assert.notDeepEqual(first.slice(0, 30), later.slice(0, 30));
  assert.equal(candidatesForCycle(0).length, slots);
});

test("candidate dates are future dates and vary", () => {
  const now = new Date("2027-01-01T23:59:00Z");
  const routes = Array.from({ length: 80 }, (_, i) => candidateAt(i, now)).filter(Boolean);
  assert.ok(routes.every(r => r.departureDate > "2027-01-01"));
  assert.ok(new Set(routes.map(r => r.departureDate)).size > 3);
  assert.equal(searchKey(routes[0]), [routes[0].origin, routes[0].destination, routes[0].departureDate].join("-"));
});

test("only live, unexpired, matching offers become deals", () => {
  const route = { origin: "LHR", destination: "CDG", departureDate: "2027-02-01" };
  const now = new Date("2027-01-01T00:00:00Z");
  const offer = { id: "fixture", liveMode: true, primaryCarrier: { name: "Fixture airline", iataCode: "XX" },
    providerAmount: "123.45", providerCurrency: "USD", expiresAt: "2027-01-01T01:00:00Z",
    slices: [{ origin: { iataCode: "LHR" }, destination: { iataCode: "CDG" },
      segments: [{ departingAt: "2027-02-01T12:00:00" }] }] };
  const result = { liveMode: true, flights: [offer, { ...offer, liveMode: false },
    { ...offer, expiresAt: "2026-12-31T00:00:00Z" }, { ...offer, providerAmount: "0" },
    { ...offer, slices: [] }] };
  const deals = validDeals(result, route, now);
  assert.equal(deals.length, 1);
  assert.equal(deals[0].amount, 123.45);
  assert.equal(deals[0].domestic, false);
  assert.deepEqual(validDeals({ ...result, liveMode: false }, route, now), []);
});

test("feed filters preserve expiry and support journey, airline, date and currency", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const match = feedQuery({ type: "domestic", airline: "XX", currency: "USD", date: "2027-02-01" }, now);
  assert.equal(match.domestic, true);
  assert.equal(match.airlineKey, "XX");
  assert.equal(match.currency, "USD");
  assert.equal(match.departureDate, "2027-02-01");
  assert.deepEqual(match.expiresAt, { $gt: now });
  assert.equal(feedQuery({ type: "international" }, now).domestic, false);
  assert.ok(feedQuery({ date: "bad" }, now).departureDate.$gte);
});

test("worker options are bounded", () => {
  const config = options();
  assert.ok(config.batch >= 1 && config.batch <= 4);
  assert.ok(config.daily >= 1 && config.daily <= 1000);
  assert.ok(config.interval >= 60000);
});

test("homepage selection prefers different origins, countries and carriers", () => {
  const { diversifyDeals } = require("../src/services/flightDealDiscovery");
  const deals = [
    { origin: "AAA", destinationCountry: "AA", destinationContinent: "EU", airlineKey: "A" },
    { origin: "AAA", destinationCountry: "AA", destinationContinent: "EU", airlineKey: "A" },
    { origin: "BBB", destinationCountry: "BB", destinationContinent: "AS", airlineKey: "B" },
  ];
  assert.deepEqual(diversifyDeals(deals, 2), [deals[0], deals[2]]);
});

test("provider limits honor reset times and other failures receive cooldowns", () => {
  const { retryCooldown } = require("../src/services/flightDealDiscovery");
  const now = 1800000000000;
  assert.equal(retryCooldown({ status: 429 }, now), 30 * 60000);
  assert.equal(retryCooldown({ code: "DUFFEL_RATE_LIMIT", details: { retryAt: now + 3600000 } }, now), 3601000);
  assert.equal(retryCooldown({ code: "DUFFEL_AUTH" }, now), 3600000);
  assert.equal(retryCooldown({ code: "DUFFEL_NETWORK" }, now), 15 * 60000);
});
