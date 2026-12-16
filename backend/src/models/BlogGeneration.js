const mongoose = require("mongoose");

const blogGenerationSchema = new mongoose.Schema({
  idempotencyKey: { type: String, required: true, unique: true, index: true },
  dayKey: { type: String, required: true, index: true },
  slot: { type: String, default: "manual" },
  topic: { type: String, default: "" },
  status: { type: String, enum: ["running", "published", "failed"], required: true, index: true },
  blogId: { type: mongoose.Schema.Types.ObjectId, ref: "BlogPost", default: null },
  attemptCount: { type: Number, default: 0 },
  startedAt: { type: Date, default: Date.now },
  leaseUntil: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  error: { type: String, default: "", maxlength: 2000 },
  trigger: { type: String, enum: ["scheduled", "manual"], required: true },
}, { timestamps: true });

blogGenerationSchema.index({ dayKey: 1, status: 1 });
module.exports = mongoose.models.BlogGeneration || mongoose.model("BlogGeneration", blogGenerationSchema);
