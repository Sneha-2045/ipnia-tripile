const { itineraryStages, diversityStages } = require("./flightDealFeedPipeline");
const { randomUUID } = require("node:crypto");
const { getDuffelConfig } = require("../config/duffel");
const { DiscoveryState, DiscoverySearch, DiscoveryDeal } = require("../models/FlightDiscovery");
const { createOfferRequest } = require("./duffelService");
const { airports, byCode, slots } = require("./flightDiscoveryCatalog");
const { markets, byMarket, marketCandidateAt } = require("./flightMarketCatalog");

const STATE = "global";
const HOUR = 3600000;
const DAY = 24 * HOUR;
const owner = randomUUID();
let timer = null;
let running = false;

function setting(name, fallback, min, max) {
  const value = Number(process.env[name]);
  return process.env[name] && Number.isInteger(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function options() {
  return {
    batch: setting("FLIGHT_DISCOVERY_BATCH_SIZE", 2, 1, 4),
    interval: setting("FLIGHT_DISCOVERY_INTERVAL_MS", 720000, 60000, HOUR),
    daily: setting("FLIGHT_DISCOVERY_DAILY_LIMIT", 240, 1, 1000),
    refresh: setting("FLIGHT_DISCOVERY_REFRESH_HOURS", 12, 1, 168) * HOUR,
  };
}
function retryCooldown(error, now = Date.now()) {
  const limited = error.code === "DUFFEL_RATE_LIMIT" || error.status === 429;
  const resetAt = error.details?.retryAt;
  if (limited) return Math.max(30 * 60000, Number.isFinite(resetAt) ? resetAt - now + 1000 : 0);
  return error.code === "DUFFEL_AUTH" ? HOUR : 15 * 60000;
}
function searchKey(route) {
  return [route.origin, route.destination, route.departureDate].join("-");
}
function validDeals(result, route, now = new Date()) {
  if (!result.liveMode) return [];
  const origin = byCode.get(route.origin), destination = byCode.get(route.destination);
  if (!origin || !destination) return [];
  return (result.flights || []).filter(offer => {
    const slice = offer.slices?.[0];
    const departure = slice?.segments?.[0]?.departingAt;
    return offer.liveMode && offer.id && offer.primaryCarrier?.name &&
      offer.providerCurrency && Number(offer.providerAmount) > 0 &&
      slice?.origin?.iataCode === route.origin && slice?.destination?.iataCode === route.destination &&
      departure?.slice(0, 10) === route.departureDate &&
      Number.isFinite(Date.parse(offer.expiresAt)) && Date.parse(offer.expiresAt) > now.getTime();
  }).map(offer => ({
    _id: offer.id, routeKey: route.origin + "-" + route.destination,
    origin: route.origin, destination: route.destination,
    originCountry: origin.country, destinationCountry: destination.country,
    originContinent: origin.continent, destinationContinent: destination.continent,
    domestic: origin.country === destination.country, departureDate: route.departureDate,
    airline: offer.primaryCarrier.name, airlineKey: offer.primaryCarrier.iataCode || offer.primaryCarrier.name,
    currency: offer.providerCurrency, amount: Number(offer.providerAmount), available: true,
    checkedAt: now, expiresAt: new Date(offer.expiresAt), offer,
  }));
}

async function acquire(now) {
  await DiscoveryState.updateOne({ _id: STATE }, { $setOnInsert: { cursor: 0 } }, { upsert: true });
  return DiscoveryState.findOneAndUpdate({
    _id: STATE,
    $and: [
      { $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }] },
      { $or: [{ nextBatchAt: { $exists: false } }, { nextBatchAt: { $lte: now } }] },
      { $or: [{ cooldownUntil: { $exists: false } }, { cooldownUntil: { $lte: now } }] },
    ],
  }, { $set: { leaseOwner: owner, leaseUntil: new Date(now.getTime() + 30 * 60000) } }, { new: true }).lean();
}

async function runBatch() {
  const config = getDuffelConfig();
  if (running || process.env.FLIGHT_DISCOVERY_ENABLED === "false" || !config.isConfigured || config.isTestKey) return;
  running = true;
  let leased = false, foundDuringBatch = false, coldStart = false;
  const start = Date.now();
  const opts = options();
  try {
    const state = await acquire(new Date());
    if (!state) return;
    leased = true;
    let cursor = state.marketCursor || 0;
    let daily = state.budgetDay === new Date().toISOString().slice(0, 10) ? state.dailySearches || 0 : 0;
    let attempts = 0, foundRoutes = 0;
    const rejectedAirports = state.rejectedAirports || {};
    coldStart = !(await DiscoveryDeal.exists({ expiresAt: { $gt: new Date() } }));
    // Limit cold-start retries so a rejected airport cannot stall discovery.
    const maxAttempts = coldStart ? Math.min(4, opts.batch * 2) : opts.batch;
    // Refresh a recently observed route before its offers expire, while keeping
    // at least one slot for new discovery in each batch.
    const due = await DiscoverySearch.findOne({
      refreshDue: true, nextSearchAt: { $lte: new Date() },
      departureDate: { $gte: new Date().toISOString().slice(0, 10) },
    }).sort({ nextSearchAt: 1 }).lean();
    // Bound both provider calls and database lookups when recent searches are skipped.
    for (let scanned = 0; scanned < 100 && attempts < maxAttempts && foundRoutes < opts.batch && daily < opts.daily; scanned++) {
      const refresh = Boolean(due && attempts === 0 && opts.batch > 1 && due.refreshCount < 2);
      let route;
      if (refresh) {
        route = { origin: due.origin, destination: due.destination, departureDate: due.departureDate };
      } else {
        route = marketCandidateAt(cursor++);
        await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, { $set: { marketCursor: cursor } });
      }
      if (!route) continue;
      if ([route.origin, route.destination].some(code => new Date(rejectedAirports[code] || 0) > new Date())) continue;
      const key = searchKey(route);
      const now = new Date();
      const previous = refresh ? due : await DiscoverySearch.findById(key).lean();
      if (!refresh && previous?.nextSearchAt && previous.nextSearchAt > now) continue;
      const day = now.toISOString().slice(0, 10);
      if (state.budgetDay !== day) {
        daily = 0;
        state.budgetDay = day;
      }
      daily++;
      attempts++;
      // Reserve budget and deduplication window before contacting the provider.
      await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, {
        $set: { budgetDay: day, dailySearches: daily }, $inc: { searches: 1 },
      });
      await DiscoverySearch.updateOne({ _id: key }, { $inc: { attempts: 1 }, $set: {
        ...route, lastAttemptAt: now, nextSearchAt: new Date(now.getTime() + opts.refresh),
        outcome: "started", refreshDue: false, refreshCount: refresh ? (previous.refreshCount || 0) + 1 : 0, cleanupAt: new Date(now.getTime() + 90 * DAY),
      } }, { upsert: true });
      try {
        const result = await createOfferRequest({ ...route, adults: 1, children: 0, infants: 0, cabinClass: "economy" });
        const deals = validDeals(result, route);
        if (!result.liveMode) throw Object.assign(new Error("Non-live response"), { code: "NON_LIVE" });
        // A completed search supersedes older offers for this exact route/date.
        // A failed search leaves the previous offers to expire naturally.
        await DiscoveryDeal.updateMany({
          routeKey: route.origin + "-" + route.destination, departureDate: route.departureDate,
          _id: { $nin: deals.map(d => d._id) }, checkedAt: { $lte: now },
        }, { $set: { available: false } });
        if (deals.length) await DiscoveryDeal.bulkWrite(deals.map(deal => ({
          updateOne: { filter: { _id: deal._id }, update: { $set: Object.fromEntries(Object.entries(deal).filter(([key]) => key !== "_id")) }, upsert: true },
        })), { ordered: false });
        marketAvailabilityCache = null;
        feedCache.clear();
        if (deals.length) { foundRoutes++; foundDuringBatch = true; }
        const refreshCount = refresh ? (previous.refreshCount || 0) + 1 : 0;
        const earliestExpiry = deals.length ? Math.min(...deals.map(d => d.expiresAt.getTime())) : 0;
        const refreshDue = Boolean(deals.length && refreshCount < 2 && earliestExpiry > now.getTime() + 6 * 60000);
        await DiscoverySearch.updateOne({ _id: key }, { $inc: { successfulSearches: 1, acceptedOffers: deals.length }, $set: {
          lastSuccessAt: now,
          outcome: "success", offerCount: deals.length, hasOffers: Boolean(previous?.hasOffers || deals.length),
          refreshDue, nextSearchAt: new Date(refreshDue ? Math.max(now.getTime() + 60000, earliestExpiry - opts.interval - 5 * 60000) : now.getTime() + opts.refresh),
        }, $addToSet: { airlines: { $each: [...new Set(deals.map(d => d.airlineKey))] } } });
        await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, {
          $inc: { successes: 1, offers: deals.length, providerOffers: result.providerOfferCount || 0 }, $set: { lastOutcome: "success" }, $unset: { lastFailureCode: 1, cooldownUntil: 1 },
        });
      } catch (error) {
        if (error.code === "DUFFEL_INVALID_AIRPORT") {
          const field = error.details?.airportField;
          const code = field === "origin" || field === "destination" ? route[field] : null;
          if (code) {
            const until = new Date(Date.now() + 30 * DAY);
            rejectedAirports[code] = until;
            await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, {
              $set: { ["rejectedAirports." + code]: until, lastFailureCode: error.code },
            });
          }
          await DiscoverySearch.updateOne({ _id: key }, { $set: {
            outcome: "invalid_airport", failureCode: error.code, refreshDue: false,
            nextSearchAt: new Date(Date.now() + 30 * DAY),
          } });
          continue;
        }
        const limited = error.code === "DUFFEL_RATE_LIMIT" || error.status === 429;
        const cooldown = retryCooldown(error);
        await DiscoverySearch.updateOne({ _id: key }, { $set: {
          outcome: limited ? "rate_limited" : "failed", failureCode: error.code || "UNKNOWN", refreshDue: false, nextSearchAt: new Date(Date.now() + cooldown),
        } });
        await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, {
          $set: { lastOutcome: limited ? "rate_limited" : "failed", lastFailureCode: error.code || "UNKNOWN", cooldownUntil: new Date(Date.now() + cooldown) },
          ...(limited ? { $inc: { rateLimits: 1 } } : {}),
        });
        break;
      }
    }
  } catch (error) {
    console.warn("[flight-discovery] batch interrupted", { name: error.name });
  } finally {
    if (leased) {
      await DiscoveryState.updateOne({ _id: STATE, leaseOwner: owner }, {
        $set: { leaseUntil: new Date(0), nextBatchAt: new Date(Date.now() + (coldStart && !foundDuringBatch ? Math.min(opts.interval, 60000) : opts.interval)),
          lastBatchAt: new Date(), lastBatchMs: Date.now() - start },
        $unset: { leaseOwner: 1 },
      }).catch(() => {});
    }
    running = false;
  }
}

function startFlightDiscovery() {
  if (timer || process.env.FLIGHT_DISCOVERY_ENABLED === "false") return;
  void runBatch();
  timer = setInterval(() => void runBatch(), 60000);
  timer.unref?.();
}
function stopFlightDiscovery() {
  if (timer) clearInterval(timer);
  timer = null;
}

function feedQuery(query, now = new Date()) {
  const match = { expiresAt: { $gt: now }, departureDate: { $gte: now.toISOString().slice(0, 10) },
    "offer.liveMode": true, available: { $ne: false }, amount: { $gt: 0 }, currency: { $regex: "^[A-Z]{3}$" } };
  if (byMarket.has(query.market)) match.originCountry = query.market;
  if (query.type === "domestic") match.domestic = true;
  if (query.type === "international") match.domestic = false;
  if (typeof query.airline === "string" && query.airline.length <= 100) match.airlineKey = query.airline;
  if (typeof query.currency === "string" && /^[A-Z]{3}$/.test(query.currency)) match.currency = query.currency;
  if (typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && query.date >= now.toISOString().slice(0, 10)) match.departureDate = query.date;
  return match;
}

const feedCache = new Map();
let marketAvailabilityCache = null;
function summarizeAvailableMarkets(rows, now = new Date()) {
  return rows.filter(row => byMarket.has(row._id) && new Date(row.validUntil).getTime() > now.getTime())
    .map(row => {
      const market = byMarket.get(row._id);
      return { code: market.code, name: market.name, shortName: market.shortName,
        validUntil: row.validUntil, offers: row.offers, routes: row.routes.length,
        destinations: row.destinations.length, airlines: row.airlines.length };
    }).sort((a, b) => b.routes - a.routes || b.airlines - a.airlines || a.name.localeCompare(b.name));
}
async function availableMarkets(now = new Date()) {
  const time = now.getTime();
  if (!marketAvailabilityCache || marketAvailabilityCache.until <= time) {
    const rows = await DiscoveryDeal.aggregate([
      { $match: feedQuery({}, now) },
      { $group: { _id: "$originCountry", validUntil: { $max: "$expiresAt" },
        offers: { $sum: 1 }, routes: { $addToSet: "$routeKey" },
        destinations: { $addToSet: "$destination" }, airlines: { $addToSet: "$airlineKey" } } },
    ]);
    marketAvailabilityCache = { until: Date.now() + 10000, rows };
  }
  return summarizeAvailableMarkets(marketAvailabilityCache.rows, now);
}
// Compare only like currencies. For each route, prefer the most represented
// currency in the selected market, then its lowest fare. A currency filter
// overrides that preference by applying before these stages.
function marketRouteStages() {
  return [
    { $setWindowFields: { partitionBy: "$currency", output: { _currencyCount: { $count: {} } } } },
    { $sort: { routeKey: 1, _currencyCount: -1, currency: 1, amount: 1, checkedAt: -1, _id: 1 } },
    { $group: { _id: "$routeKey", deal: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$deal" } },
    { $unset: "_currencyCount" },
  ];
}
async function readDeals(query = {}) {
  const started = Date.now();
  const available = await availableMarkets();
  if (query.market) {
    const selected = available.find(m => m.code === query.market) || available[0];
    if (!selected) return { success: true, liveMode: true, market: null, markets: [], items: [],
      total: 0, page: 1, limit: 12, airlines: [], currencies: [], feedStatus: "collecting",
      generatedAt: null, cacheHit: false };
    query = { ...query, market: selected.code };
  }
  const cacheKey = JSON.stringify(["market", "view", "type", "airline", "currency", "date", "sort", "diverse", "limit", "page"].map(k => query[k] || ""));
  const cached = feedCache.get(cacheKey);
  if (cached && cached.until > started) {
    return { ...cached.value, markets: available, items: cached.value.items.filter(item => new Date(item.expiresAt).getTime() > started),
      cacheHit: true, cacheReadMs: Date.now() - started };
  }
  const limit = Math.max(1, Math.min(48, parseInt(query.limit, 10) || 12));
  const page = Math.max(1, Math.min(1000, parseInt(query.page, 10) || 1));
  const match = feedQuery(query);
  // Prices in different currencies are never compared numerically.
  const priceOrder = query.sort === "price_desc" ? -1 : 1;
  const market = byMarket.has(query.market);
  const diverse = !market && query.diverse === "true";
  const pipeline = [
    { $match: match },
    ...(market || query.view === "routes" ? marketRouteStages() : itineraryStages()),
    { $setWindowFields: { partitionBy: "$destination", output: { destinationCount: { $count: {} } } } },
    ...(diverse ? diversityStages() : []),
  ];
  const order = diverse
    ? { routeRank: 1, airlineRouteRank: 1, currency: 1, amount: priceOrder, _id: 1 }
    : query.sort === "popular"
      ? { destinationCount: -1, currency: 1, amount: 1, _id: 1 }
      : { currency: 1, amount: priceOrder, _id: 1 };
  pipeline.push({ $sort: order }, { $facet: {
    items: [{ $skip: (page - 1) * limit }, { $limit: limit },
      { $unset: ["destinationCount", "airlineRouteRank", "routeRank"] }],
    total: [{ $count: "count" }],
  } });
  const [result] = await DiscoveryDeal.aggregate(pipeline).allowDiskUse(true);
  const optionsMatch = feedQuery(market ? { market: query.market } : {});
  const [airlines, currencies, state] = await Promise.all([
    DiscoveryDeal.aggregate([{ $match: optionsMatch }, { $group: { _id: "$airlineKey", name: { $first: "$airline" } } }, { $sort: { name: 1 } }]),
    DiscoveryDeal.distinct("currency", optionsMatch),
    DiscoveryState.findById(STATE).lean(),
  ]);
  const items = result?.items || [];
  const value = { success: true, liveMode: true, items, market: market ? query.market : null,
    markets: available,
    total: result?.total?.[0]?.count || 0,
    page, limit, airlines: airlines.map(a => ({ key: a._id, name: a.name })), currencies,
    generatedAt: state?.lastBatchAt || null,
    feedStatus: items.length ? "ready" : state?.cooldownUntil && state.cooldownUntil > new Date() ? "paused"
      : process.env.FLIGHT_DISCOVERY_ENABLED === "false" || !getDuffelConfig().isConfigured || getDuffelConfig().isTestKey ? "disabled" : "collecting",
    nextCheckAt: state?.cooldownUntil && state.cooldownUntil > (state.nextBatchAt || new Date(0))
      ? state.cooldownUntil : state?.nextBatchAt || null };
  if (feedCache.size >= 128) feedCache.delete(feedCache.keys().next().value);
  const earliest = value.items.length ? Math.min(...value.items.map(item => new Date(item.expiresAt).getTime())) : started + 15000;
  feedCache.set(cacheKey, { value, until: Math.min(Date.now() + 15000, earliest) });
  return { ...value, cacheHit: false, cacheReadMs: Date.now() - started };
}

async function marketMetrics() {
  const now = new Date();
  const [searches, live] = await Promise.all([
    DiscoverySearch.aggregate([{ $group: {
      _id: { origin: "$origin", destination: "$destination" },
      searches: { $sum: { $ifNull: ["$attempts", 1] } },
      successes: { $sum: { $ifNull: ["$successfulSearches", { $cond: [{ $eq: ["$outcome", "success"] }, 1, 0] }] } },
      offersFound: { $sum: { $ifNull: ["$acceptedOffers", { $ifNull: ["$offerCount", 0] }] } },
      lastSuccess: { $max: { $ifNull: ["$lastSuccessAt", { $cond: [{ $eq: ["$outcome", "success"] }, "$lastAttemptAt", null] }] } },
    } }]),
    DiscoveryDeal.aggregate([
      { $match: { ...feedQuery({}, now), originCountry: { $in: [...byMarket.keys()] } } },
      { $sort: { originCountry: 1, currency: 1, amount: 1, _id: 1 } },
      { $group: { _id: { market: "$originCountry", currency: "$currency" },
        cheapest: { $first: { amount: "$amount", origin: "$origin", destination: "$destination", departureDate: "$departureDate" } },
        offers: { $sum: 1 }, airlines: { $addToSet: "$airlineKey" } } },
    ]),
  ]);
  return markets.map(m => {
    const routes = searches.filter(s => byCode.get(s._id.origin)?.country === m.code);
    const offers = live.filter(s => s._id.market === m.code);
    const dates = routes.map(s => s.lastSuccess).filter(Boolean).map(d => new Date(d).getTime());
    return { code: m.code, name: m.name, routesSearched: routes.length,
      searches: routes.reduce((n, s) => n + s.searches, 0),
      successfulSearches: routes.reduce((n, s) => n + s.successes, 0),
      offersFound: routes.reduce((n, s) => n + s.offersFound, 0),
      activeOffers: offers.reduce((n, s) => n + s.offers, 0),
      airlines: new Set(offers.flatMap(s => s.airlines)).size,
      cheapestByCurrency: offers.map(s => ({ currency: s._id.currency, ...s.cheapest })),
      lastSuccessfulRefresh: dates.length ? new Date(Math.max(...dates)) : null };
  });
}

async function discoveryMetrics() {
  const [state, stats] = await Promise.all([
    DiscoveryState.findById(STATE).lean(),
    DiscoverySearch.aggregate([
      { $facet: {
        searchedRoutes: [{ $group: { _id: { o: "$origin", d: "$destination" } } }, { $count: "count" }],
        routes: [{ $match: { hasOffers: true } }, { $group: { _id: { o: "$origin", d: "$destination" } } }, { $count: "count" }],
        destinations: [{ $match: { hasOffers: true } }, { $group: { _id: "$destination" } }, { $count: "count" }],
        airlines: [{ $match: { hasOffers: true } }, { $unwind: "$airlines" }, { $group: { _id: "$airlines" } }, { $count: "count" }],
      } },
    ]),
  ]);
  const counts = stats?.[0] || {};
  return { markets: await marketMetrics(), catalogAirports: airports.length, countryCodes: new Set(airports.map(a => a.country)).size,
    candidateSlotsPerCycle: slots, searchedRoutes: counts.searchedRoutes?.[0]?.count || 0, searchedRoutesWithOffers: counts.routes?.[0]?.count || 0,
    destinationsWithOffers: counts.destinations?.[0]?.count || 0, airlinesWithOffers: counts.airlines?.[0]?.count || 0,
    searches: state?.searches || 0, successfulSearches: state?.successes || 0,
    offersRetrieved: state?.providerOffers || 0, acceptedOffers: state?.offers || 0, rateLimits: state?.rateLimits || 0,
    lastBatchMs: state?.lastBatchMs || null, cooldownUntil: state?.cooldownUntil || null,
    lastOutcome: state?.lastOutcome || null, lastFailureCode: state?.lastFailureCode || null,
    nextBatchAt: state?.nextBatchAt || null,
    distinctCountsWindow: "90 days", lastBatchAt: state?.lastBatchAt || null };
}

module.exports = { startFlightDiscovery, stopFlightDiscovery, runBatch, readDeals, discoveryMetrics,
  validDeals, feedQuery, searchKey, options, retryCooldown, marketRouteStages, marketMetrics, availableMarkets, summarizeAvailableMarkets };
