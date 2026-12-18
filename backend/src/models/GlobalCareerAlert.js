const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  keywords: { type: String, required: true, trim: true, maxlength: 160 },
  country: { type: String, required: true, uppercase: true, trim: true },
  countryName: { type: String, required: true, trim: true },
  city: { type: String, default: "", trim: true, maxlength: 120 },
  category: { type: String, default: "", trim: true, maxlength: 100 },
  active: { type: Boolean, default: true },
}, { timestamps: true });

alertSchema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("GlobalCareerAlert", alertSchema);
