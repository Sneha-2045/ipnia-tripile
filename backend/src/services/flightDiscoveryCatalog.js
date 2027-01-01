// Candidate pairs are search hypotheses. Only Duffel offers establish availability.
const airports = require("../data/scheduledAirports.json");

function hash(value) {
  let h = 2166136261;
  for (const ch of String(value)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const byCode = new Map(airports.map(a => [a.code, a]));
const byCountry = new Map();
const byContinent = new Map();
for (const airport of airports) {
  for (const [map, key] of [[byCountry, airport.country], [byContinent, airport.continent]]) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(airport);
  }
}
const origins = [...airports].sort((a, b) => hash(a.code) - hash(b.code) || a.code.localeCompare(b.code));
const lanes = 4;
// Airports already offered by IPNIA's booking form provide a useful starting
// pool. All pairs are generated and rotated; the worldwide catalog remains active.
const hubCodes = "DEL BOM BLR HYD MAA CCU GOI PNQ AMD COK DXB SIN LHR LGW JFK EWR SNA LAX SFO ORD AUH DOH FRA CDG AMS BKK HKG NRT SYD"
  .split(" ").filter(code => byCode.has(code));
const hubSlots = hubCodes.length * (hubCodes.length - 1);
const slots = origins.length * lanes + hubSlots;

function mixedHash(value) {
  let x = hash(value);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

function hubCandidates(cycle) {
  const ordered = [...hubCodes].sort((a, b) =>
    mixedHash(a + ":" + cycle) - mixedHash(b + ":" + cycle));
  const pairs = [];
  for (let shift = 1; shift < ordered.length; shift++) {
    for (let i = 0; i < ordered.length; i++) {
      pairs.push({ origin: ordered[i], destination: ordered[(i + shift) % ordered.length] });
    }
  }
  return pairs;
}

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function destinationsFor(origin, cycle = 0) {
  const selected = new Set([origin.code]);
  const sameCountry = byCountry.get(origin.country) || [];
  const sameContinent = byContinent.get(origin.continent) || [];
  const pools = [
    [sameCountry, a => a.country === origin.country, 700],
    [sameContinent, a => a.country !== origin.country, 1200],
    [airports, a => a.continent !== origin.continent, 6000],
    [airports, a => a.country !== origin.country, 4000],
  ];
  return pools.map(([pool, accept, targetKm], lane) => {
    if (!pool.length) return null;
    let seed = hash(origin.code + ":" + lane + ":" + cycle) || 1;
    const start = seed % pool.length;
    let best = null, bestScore = Infinity;
    // Sample a small pool for plausible distances and larger connecting airports.
    // These are search heuristics and do not imply an operating route.
    for (let i = 0; i < Math.min(32, pool.length); i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const target = pool[i === 0 ? start : (seed >>> 0) % pool.length];
      if (selected.has(target.code) || !accept(target)) continue;
      const sizePenalty = lane === 0 ? 0 : target.size === "large" ? 0 : target.size === "medium" ? 0.2 : 0.6;
      const score = Math.abs(Math.log(Math.max(50, distanceKm(origin, target)) / targetKm)) * 0.6 + sizePenalty;
      if (score < bestScore) { best = target; bestScore = score; }
    }
    if (!best) {
      for (let i = 0; i < pool.length; i++) {
        const target = pool[(start + i) % pool.length];
        if (!selected.has(target.code) && accept(target)) { best = target; break; }
      }
    }
    if (best) selected.add(best.code);
    return best;
  });
}

let cachedCycle = -1;
let cycleCandidates = [];
function candidatesForCycle(cycle) {
  if (cycle !== cachedCycle) {
    const perOrigin = origins.map(origin => destinationsFor(origin, cycle));
    const worldwide = Array.from({ length: lanes }, (_, lane) =>
      origins.map((origin, index) => {
        const destination = perOrigin[index][lane];
        return destination ? { origin: origin.code, destination: destination.code } : null;
      })).flat();
    const hubs = hubCandidates(cycle);
    const hubKeys = new Set(hubs.map(r => r.origin + "-" + r.destination));
    const globalUnique = worldwide.map(r => r && !hubKeys.has(r.origin + "-" + r.destination) ? r : null);
    // Start with two hub pairs, then explore a worldwide candidate. Once the
    // hub pairs are exhausted, continue through the entire airport catalog.
    cycleCandidates = [];
    let h = 0, w = 0;
    while (h < hubs.length || w < globalUnique.length) {
      if (h < hubs.length) cycleCandidates.push(hubs[h++]);
      if (h < hubs.length) cycleCandidates.push(hubs[h++]);
      if (w < globalUnique.length) cycleCandidates.push(globalUnique[w++]);
    }
    cachedCycle = cycle;
  }
  return cycleCandidates;
}

function candidateAt(cursor, now = new Date()) {
  const index = cursor % slots;
  const cycle = Math.floor(cursor / slots);
  const route = candidatesForCycle(cycle)[index];
  if (!route) return null;
  const offsets = [7, 14, 21, 35, 50, 75, 100, 140];
  const offset = offsets[hash(route.origin + route.destination + ":" + cycle) % offsets.length];
  // UTC tomorrow or later, independent of the server's local timezone.
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { ...route, departureDate: new Date(today + offset * 86400000).toISOString().slice(0, 10) };
}

module.exports = { airports, byCode, slots, candidatesForCycle, candidateAt, hash };
