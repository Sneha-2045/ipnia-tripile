const mongoose = require("mongoose");

const searchCacheSchema = new mongoose.Schema({
  _id: { type: String },
  cacheKey: { type: String, required: true, index: true },
  country: { type: String, required: true, uppercase: true, index: true },
  data: { type: mongoose.Schema.Types.Mixed },
  freshUntil: { type: Date },
  expiresAt: { type: Date, required: true, expires: 0 },
  lockUntil: { type: Date },
}, { timestamps: true });

searchCacheSchema.index({ country: 1, "data.jobs.id": 1 });

module.exports = mongoose.model("JSearchSearchCache", searchCacheSchema);
