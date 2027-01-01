// Read-only pipeline audit. Run from backend with node scripts/audit-flight-deal-feed.js.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
const { DiscoveryState, DiscoveryDeal } = require("../src/models/FlightDiscovery");
const { itineraryStages, diversityStages } = require("../src/services/flightDealFeedPipeline");

const distinct = key => [{ $group: { _id: key } }, { $count: "n" }];
const count = [{ $count: "n" }];
async function stats(stages) {
  const [result] = await DiscoveryDeal.aggregate([...stages, { $facet: {
    records: count, offers: distinct("$_id"), routes: distinct("$routeKey"),
    destinations: distinct("$destination"), airlines: distinct("$airlineKey"),
  } }]).allowDiskUse(true);
  return Object.fromEntries(Object.entries(result).map(([key, value]) => [key, value[0]?.n || 0]));
}
async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { autoCreate: false, autoIndex: false });
  try {
    const state = await DiscoveryState.findById("global").lean();
    const active = [{ $match: { expiresAt: { $gt: new Date() }, departureDate: { $gte: new Date().toISOString().slice(0, 10) } } }];
    const legacyRoute = [...active, { $sort: { currency: 1, amount: 1, checkedAt: -1 } },
      { $group: { _id: { route: "$routeKey", date: "$departureDate" }, deal: { $first: "$$ROOT" } } },
      { $replaceRoot: { newRoot: "$deal" } }];
    const legacyDestination = [...legacyRoute, { $sort: { currency: 1, amount: 1, checkedAt: -1 } },
      { $group: { _id: "$destination", deal: { $first: "$$ROOT" } } }, { $replaceRoot: { newRoot: "$deal" } }];
    const distinctFlights = [...active, ...itineraryStages()];
    const stages = {
      stored: await stats([]), active: await stats(active),
      legacyRouteDate: await stats(legacyRoute), legacyDestination: await stats(legacyDestination),
      distinctItineraries: await stats(distinctFlights),
      newFirstPage: await stats([...distinctFlights, ...diversityStages(),
        { $sort: { routeRank: 1, airlineRouteRank: 1, currency: 1, amount: 1, _id: 1 } }, { $limit: 12 }]),
    };
    console.log(JSON.stringify({ providerOffersLifetime: state?.providerOffers, acceptedOffersLifetime: state?.offers,
      stages, removedByExpiryOrDate: stages.stored.records - stages.active.records,
      legacyRouteCollapses: stages.active.records - stages.legacyRouteDate.records,
      legacyDestinationCollapses: stages.legacyRouteDate.records - stages.legacyDestination.records,
      itineraryCollapses: stages.active.records - stages.distinctItineraries.records,
    }, null, 2));
  } finally { await mongoose.disconnect(); }
}
main().catch(error => { console.error(error.name, error.message); process.exitCode = 1; });
