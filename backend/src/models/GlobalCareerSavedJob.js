const mongoose = require("mongoose");

const savedJobSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  joobleId: { type: String, required: true, trim: true },
  country: { type: String, required: true, uppercase: true, trim: true },
  countryName: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true, maxlength: 300 },
  company: { type: String, default: "", trim: true, maxlength: 300 },
  location: { type: String, default: "", trim: true, maxlength: 300 },
  salary: { type: String, default: "", trim: true, maxlength: 200 },
  employmentType: { type: String, default: "", trim: true, maxlength: 100 },
  snippet: { type: String, default: "", trim: true, maxlength: 6000 },
  source: { type: String, default: "", trim: true, maxlength: 200 },
  link: { type: String, required: true, trim: true, maxlength: 2000 },
  updated: { type: String, default: "", trim: true, maxlength: 100 },
}, { timestamps: true });

savedJobSchema.index({ userId: 1, country: 1, joobleId: 1 }, { unique: true });
module.exports = mongoose.model("GlobalCareerSavedJob", savedJobSchema);
