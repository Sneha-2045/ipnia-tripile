const mongoose = require("mongoose");
const BlogPost = require("../models/BlogPost");
const BlogGeneration = require("../models/BlogGeneration");
const editorialBlogs = require("../data/editorialBlogs.json");
const { getDashboardData, runBlogGeneration, setAutomationEnabled, setEditorialTopics } = require("../services/blogAutomationService");

function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

async function listPublished(req, res, next) {
  try {
    const filter = { status: "published" };
    const category = String(req.query.category || "").trim().slice(0, 80);
    const country = String(req.query.country || "").trim().slice(0, 80);
    const query = String(req.query.q || "").trim().slice(0, 100);
    if (category) filter.category = category;
    if (query) {
      const safe = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ title: new RegExp(safe, "i") }, { excerpt: new RegExp(safe, "i") }, { tags: new RegExp(safe, "i") }, { category: new RegExp(safe, "i") }];
    }
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
    const stored = await BlogPost.find(filter).select("title slug excerpt category country tags metaTitle metaDescription featuredImage imageAlt featured publishedAt createdAt wordCount").sort({ featured: -1, publishedAt: -1 }).limit(limit).lean();
    const matching = editorialBlogs.filter((post) => (!country || post.country === country) && (!category || post.category === category) && (!query || `${post.title} ${post.excerpt} ${post.country} ${post.keywords.join(" ")}`.toLowerCase().includes(query.toLowerCase())));
    const posts = [...matching, ...stored.filter((item) => !editorialBlogs.some((post) => post.slug === item.slug) && (!country || item.country === country))].slice(0, limit);
    const popular = await BlogPost.find({ status: "published" }).select("title slug excerpt category featuredImage imageAlt publishedAt viewCount").sort({ viewCount: -1, publishedAt: -1 }).limit(4).lean();
    const categories = await BlogPost.distinct("category", { status: "published" });
    return res.json({ success: true, posts, popular, categories: [...new Set([...categories, ...editorialBlogs.map((post) => post.category)])] });
  } catch (error) { return next(error); }
}

async function getPublished(req, res, next) {
  try {
    const slug = String(req.params.slug || "");
    const editorial = editorialBlogs.find((item) => item.slug === slug);
    if (editorial) {
      const linked = editorial.internalLinks.map((link) => editorialBlogs.find((item) => `/blog/${item.slug}` === link.path)).filter(Boolean);
      const related = [...linked, ...editorialBlogs.filter((item) => item.country === editorial.country && item.slug !== slug && !linked.includes(item))].slice(0, 4);
      return res.json({ success: true, post: editorial, related });
    }
    const post = await BlogPost.findOneAndUpdate({ slug, status: "published" }, { $inc: { viewCount: 1 } }, { new: true }).lean();
    if (!post) return res.status(404).json({ success: false, message: "Article not found." });
    const related = await BlogPost.find({ status: "published", category: post.category, _id: { $ne: post._id } }).select("title slug excerpt category featuredImage imageAlt publishedAt").sort({ publishedAt: -1 }).limit(4).lean();
    return res.json({ success: true, post, related });
  } catch (error) { return next(error); }
}

async function sitemap(req, res, next) {
  try {
    const posts = await BlogPost.find({ status: "published" }).select("slug updatedAt publishedAt").sort({ publishedAt: -1 }).lean();
    const all = [...posts, ...editorialBlogs.filter((post) => !posts.some((item) => item.slug === post.slug))];
    const urls = all.map((post) => `  <url><loc>${escapeXml(`https://ipnia.com/blog/${post.slug}`)}</loc><lastmod>${new Date(post.updatedAt || post.publishedAt).toISOString()}</lastmod></url>`).join("\n");
    res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=300").type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  } catch (error) { return next(error); }
}

async function dashboard(req, res, next) {
  try { return res.json({ success: true, dashboard: await getDashboardData() }); }
  catch (error) { return next(error); }
}

async function updateAutomation(req, res, next) {
  try {
    if (typeof req.body.enabled !== "boolean") return res.status(400).json({ success: false, message: "enabled must be a boolean." });
    const setting = await setAutomationEnabled(req.body.enabled, req.auth.userId);
    return res.json({ success: true, enabled: setting.enabled });
  } catch (error) { return next(error); }
}

async function updateTopics(req, res, next) {
  try {
    const setting = await setEditorialTopics(req.body.topics, req.auth.userId);
    return res.json({ success: true, topics: setting.topics });
  } catch (error) { return res.status(400).json({ success: false, message: error.message }); }
}

async function generate(req, res, next) {
  try {
    const count = Number(req.body.count || 1);
    if (![1, 3].includes(count)) return res.status(400).json({ success: false, message: "Generate count must be one or three." });
    const results = [];
    for (let index = 0; index < count; index += 1) {
      const result = await runBlogGeneration({ trigger: "manual", slot: `manual-${index + 1}` });
      results.push(result);
      if (!result.success) break;
    }
    return res.status(results.some((item) => item.success) ? 201 : 503).json({ success: results.every((item) => item.success), results });
  } catch (error) { return next(error); }
}

async function adminPosts(req, res, next) {
  try {
    const status = ["draft", "published", "unpublished"].includes(req.query.status) ? req.query.status : null;
    const filter = status ? { status } : {};
    const posts = await BlogPost.find(filter).sort({ updatedAt: -1 }).limit(200).lean();
    return res.json({ success: true, posts });
  } catch (error) { return next(error); }
}

async function updatePost(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid article ID." });
    const current = await BlogPost.findById(req.params.id);
    if (!current) return res.status(404).json({ success: false, message: "Article not found." });
    const allowed = ["title", "slug", "content", "excerpt", "category", "tags", "metaTitle", "metaDescription", "primaryKeyword", "keywords", "featuredImageDescription", "imageAlt", "faqs", "sources", "internalLinks", "featured"];
    const patch = {};
    for (const key of allowed) if (req.body[key] !== undefined) patch[key] = req.body[key];
    if (patch.slug) patch.slug = String(patch.slug).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    const content = String(patch.content ?? current.content);
    const faqs = patch.faqs ?? current.faqs;
    const wordCount = `${content} ${faqs.map((faq) => `${faq.question} ${faq.answer}`).join(" ")}`.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length || 0;
    if (wordCount < 1000 || wordCount > 1500) return res.status(400).json({ success: false, message: "Edited article must remain between 1,000 and 1,500 words." });
    patch.wordCount = wordCount;
    const post = await BlogPost.findByIdAndUpdate(req.params.id, { $set: patch }, { new: true, runValidators: true });
    return res.json({ success: true, post });
  } catch (error) { return next(error); }
}

async function setPostStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid article ID." });
    if (!["published", "unpublished", "draft"].includes(req.body.status)) return res.status(400).json({ success: false, message: "Invalid article status." });
    if (req.body.status === "published") {
      const post = await BlogPost.findById(req.params.id).select("featuredImage").lean();
      const { verifyImage } = require("../services/blogImageService");
      if (!post?.featuredImage) return res.status(400).json({ success: false, message: "An article needs a verified featured image before publication." });
      const image = new URL(post.featuredImage);
      if (!image.hostname.endsWith(".cloudinary.com")) return res.status(400).json({ success: false, message: "Featured images must be stored in Cloudinary." });
      await verifyImage(post.featuredImage);
    }
    const patch = { status: req.body.status, publishedAt: req.body.status === "published" ? new Date() : null };
    const post = await BlogPost.findByIdAndUpdate(req.params.id, { $set: patch }, { new: true, runValidators: true });
    if (!post) return res.status(404).json({ success: false, message: "Article not found." });
    return res.json({ success: true, post });
  } catch (error) { return next(error); }
}

async function deletePost(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid article ID." });
    const post = await BlogPost.findByIdAndDelete(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Article not found." });
    return res.json({ success: true });
  } catch (error) { return next(error); }
}

async function logs(req, res, next) {
  try {
    const activity = await BlogGeneration.find().sort({ createdAt: -1 }).limit(100).populate("blogId", "title slug").lean();
    return res.json({ success: true, activity });
  } catch (error) { return next(error); }
}

async function connectivity(req, res) {
  const { getConfig } = require("../services/blogAutomationService");
  const { checkImageReadiness } = require("../services/blogImageService");
  try {
    const config = getConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${config.baseUrl}/api/tags`, { headers: { Accept: "application/json", ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}) }, signal: controller.signal });
      if (!response.ok) return res.status(502).json({ success: false, configured: true, reachable: false, message: `Ollama returned HTTP ${response.status}.` });
      const payload = await response.json();
      const models = Array.isArray(payload.models) ? payload.models.map((model) => String(model.name || "")) : [];
      const modelAvailable = models.some((name) => name === config.model || name.startsWith(`${config.model}:`));
      return res.json({ success: true, configured: true, reachable: true, model: config.model, modelAvailable, image: await checkImageReadiness() });
    } finally { clearTimeout(timer); }
  } catch (error) { return res.status(503).json({ success: false, configured: false, message: error.message }); }
}

module.exports = { adminPosts, connectivity, dashboard, deletePost, generate, getPublished, listPublished, logs, setPostStatus, sitemap, updateAutomation, updatePost, updateTopics };
