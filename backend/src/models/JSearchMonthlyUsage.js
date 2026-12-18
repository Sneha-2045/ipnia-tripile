const mongoose = require("mongoose");

const monthlyUsageSchema = new mongoose.Schema({
  _id: { type: String },
  periodStart: { type: Date, required: true },
  credits: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.model("JSearchMonthlyUsage", monthlyUsageSchema);
