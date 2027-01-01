const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  _id: { type: String, default: "global" },
  enabled: { type: Boolean, required: true, default: false },
  topics: { type: [String], default: [] },
  updatedBy: { type: String, default: "system" },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.BlogAutomationSetting || mongoose.model("BlogAutomationSetting", schema);
