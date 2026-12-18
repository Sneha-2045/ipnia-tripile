const mongoose = require("mongoose");

const recentSearchSchema = new mongoose.Schema({
  keywords: { type: String, default: "", trim: true, maxlength: 160 },
  country: { type: String, required: true, uppercase: true, trim: true },
  countryName: { type: String, required: true, trim: true },
  location: { type: String, default: "", trim: true, maxlength: 120 },
  searchedAt: { type: Date, default: Date.now },
}, { _id: false });

const preferenceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  preferredCountries: { type: [String], default: [] },
  preferredCategories: { type: [String], default: [] },
  recentSearches: { type: [recentSearchSchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.model("GlobalCareerPreference", preferenceSchema);
