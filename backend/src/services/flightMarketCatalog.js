const configured = require("../data/flightMarkets.json");
const { byCode, hash } = require("./flightDiscoveryCatalog");

// Fail early on a bad configuration rather than search an airport in the wrong market.
const markets = configured.map(m => {
  const airports = [...new Set(m.airports)];
  if (!/^[A-Z]{2}$/.test(m.code) || !airports.length ||
      airports.some(code => byCode.get(code)?.country !== m.code) ||
      (m.internationalAirports || []).some(code => !byCode.has(code) || byCode.get(code).country === m.code)) {
    throw new Error("Invalid flight market configuration: " + m.code);
  }
  return { ...m, airports };
});
const byMarket = new Map(markets.map(m => [m.code, m]));
if (byMarket.size !== markets.length) throw new Error("Duplicate flight market");
const internationalHubs = ["HKG", "DOH", "AMS", "IST", "ICN", "BKK", "SIN", "DXB", "LHR", "CDG", "JFK"]
  .filter(code => byCode.has(code));

// A cursor advances one market at a time. Each round alternates domestic and
// international searches, with a different pair and departure date each cycle.
function marketCandidateAt(cursor, now = new Date()) {
  if (!Number.isSafeInteger(cursor) || cursor < 0) return null;
  const market = markets[cursor % markets.length];
  const round = Math.floor(cursor / markets.length);
  let international = round % 2 === 1 || market.airports.length < 2;
  const pair = market.airports.length < 2 ? round : Math.floor(round / 2);
  const origin = market.airports[pair % market.airports.length];
  let destination;
  if (international) {
    const pool = [...new Set([...(market.internationalAirports || []), ...markets.flatMap(m => m.airports.slice(0, 2)), ...internationalHubs])]
      .filter(code => byCode.get(code)?.country !== market.code);
    if (!pool.length) return null;
    destination = pool[((pair % market.airports.length) + Math.floor(pair / market.airports.length)) % pool.length];
  } else {
    const shift = 1 + (Math.floor(pair / market.airports.length) % (market.airports.length - 1));
    destination = market.airports[(pair % market.airports.length + shift) % market.airports.length];
  }
  const offsets = [7, 14, 21, 35, 50, 75, 100, 140];
  const offset = offsets[hash(origin + destination + ":" + round) % offsets.length];
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { origin, destination, departureDate: new Date(today + offset * 86400000).toISOString().slice(0, 10) };
}

module.exports = { markets, byMarket, marketCandidateAt };
