const mongoose = require("mongoose");

const searchCacheSchema = new mongoose.Schema({
  _id: { type: String },
  cacheKey: { type: String, required: true, index: true },
  country: { type: String, required: true, uppercase: true, index: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  freshUntil: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

searchCacheSchema.index({ country: 1, "data.jobs.id": 1 });

module.exports = mongoose.model("JoobleSearchCache", searchCacheSchema);
