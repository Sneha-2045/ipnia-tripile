const mongoose = require("mongoose");

const sourceSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 240 },
  url: { type: String, required: true, trim: true, maxlength: 1000 },
  publisher: { type: String, required: true, trim: true, maxlength: 120 },
  verifiedAt: { type: Date, default: null },
}, { _id: false });

const faqSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true, maxlength: 300 },
  answer: { type: String, required: true, trim: true, maxlength: 2000 },
}, { _id: false });

const blogPostSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  content: { type: String, required: true, minlength: 5000, maxlength: 60000 },
  excerpt: { type: String, required: true, trim: true, maxlength: 500 },
  category: { type: String, required: true, trim: true, maxlength: 80, index: true },
  tags: { type: [String], default: [] },
  metaTitle: { type: String, required: true, trim: true, maxlength: 70 },
  metaDescription: { type: String, required: true, trim: true, maxlength: 180 },
  primaryKeyword: { type: String, required: true, trim: true, maxlength: 100 },
  keywords: { type: [String], default: [] },
  featuredImage: { type: String, default: "" },
  featuredImageDescription: { type: String, default: "", maxlength: 500 },
  imageAlt: { type: String, required: true, trim: true, maxlength: 240 },
  faqs: { type: [faqSchema], default: [] },
  sources: { type: [sourceSchema], default: [] },
  internalLinks: { type: [{ label: String, path: String }], default: [] },
  topic: { type: String, required: true, trim: true, maxlength: 220, index: true },
  generationKey: { type: String, default: undefined },
  wordCount: { type: Number, required: true, min: 1000, max: 1500 },
  status: { type: String, enum: ["draft", "published", "unpublished"], default: "draft", index: true },
  publishedAt: { type: Date, default: null },
  generationMethod: { type: String, enum: ["ollama"], default: "ollama" },
  featured: { type: Boolean, default: false },
  viewCount: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

blogPostSchema.index({ status: 1, publishedAt: -1 });
blogPostSchema.index({ generationKey: 1 }, { unique: true, sparse: true });
blogPostSchema.index({ title: "text", excerpt: "text", content: "text", tags: "text", category: "text" });

module.exports = mongoose.models.BlogPost || mongoose.model("BlogPost", blogPostSchema);
