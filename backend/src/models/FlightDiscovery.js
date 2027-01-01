const mongoose = require("mongoose");

const stateSchema = new mongoose.Schema({
  _id: String, cursor: { type: Number, default: 0 }, marketCursor: { type: Number, default: 0 },
  leaseOwner: String, leaseUntil: Date, nextBatchAt: Date, cooldownUntil: Date,
  rejectedAirports: { type: Map, of: Date }, lastFailureCode: String,
  budgetDay: String, dailySearches: { type: Number, default: 0 },
  searches: { type: Number, default: 0 }, successes: { type: Number, default: 0 },
  offers: { type: Number, default: 0 }, providerOffers: { type: Number, default: 0 }, rateLimits: { type: Number, default: 0 },
  lastBatchAt: Date, lastBatchMs: Number, lastOutcome: String,
}, { versionKey: false });

const searchSchema = new mongoose.Schema({
  _id: String, origin: String, destination: String, departureDate: String,
  lastAttemptAt: Date, nextSearchAt: Date, outcome: String, failureCode: String,
  refreshDue: Boolean, refreshCount: { type: Number, default: 0 },
  offerCount: { type: Number, default: 0 }, hasOffers: Boolean, airlines: [String],
  attempts: Number, successfulSearches: Number, acceptedOffers: Number, lastSuccessAt: Date,
  cleanupAt: { type: Date, index: { expires: 0 } },
}, { versionKey: false });

searchSchema.index({ refreshDue: 1, nextSearchAt: 1 });

const dealSchema = new mongoose.Schema({
  _id: String, routeKey: String, origin: String, destination: String,
  originCountry: String, destinationCountry: String, originContinent: String, destinationContinent: String, domestic: Boolean,
  departureDate: String, airline: String, airlineKey: String,
  currency: String, amount: Number, sortAmount: Number,
  available: Boolean,
  checkedAt: Date, expiresAt: { type: Date, index: { expires: 0 } },
  offer: mongoose.Schema.Types.Mixed,
}, { versionKey: false });
dealSchema.index({ expiresAt: 1, currency: 1, amount: 1 });
dealSchema.index({ routeKey: 1, checkedAt: -1 });

module.exports = {
  DiscoveryState: mongoose.model("FlightDiscoveryState", stateSchema),
  DiscoverySearch: mongoose.model("FlightDiscoverySearch", searchSchema),
  DiscoveryDeal: mongoose.model("FlightDiscoveryDeal", dealSchema),
};
