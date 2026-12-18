const mongoose = require("mongoose");

const regionAccessSchema = new mongoose.Schema({
  _id: { type: String },
  country: { type: String, required: true, uppercase: true },
  keyFingerprint: { type: String, required: true },
  blockedUntil: { type: Date, required: true, expires: 0 },
  reason: { type: String, required: true, maxlength: 300 },
}, { timestamps: true });

module.exports = mongoose.model("JoobleRegionAccess", regionAccessSchema);
