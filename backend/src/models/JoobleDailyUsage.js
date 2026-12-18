const mongoose = require("mongoose");

const usageSchema = new mongoose.Schema({
  _id: { type: String },
  country: { type: String, required: true, uppercase: true },
  day: { type: String, required: true },
  count: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.model("JoobleDailyUsage", usageSchema);
