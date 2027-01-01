const crypto = require("node:crypto");
const BlogPost = require("../models/BlogPost");
const BlogGeneration = require("../models/BlogGeneration");
const BlogAutomationSetting = require("../models/BlogAutomationSetting");
const BlogGenerationLock = require("../models/BlogGenerationLock");
const { createFeaturedImage, imageConfig } = require("./blogImageService");

const INTERNAL_PAGES = [
  { path: "/flights/search", label: "search flights" },
  { path: "/hotels/search", label: "search hotels" },
  { path: "/deals", label: "travel deals" },
  { path: "/travel-ecosystem", label: "IPNIA travel services" },
  { path: "/business-travel", label: "business travel" },
  { path: "/education-travel", label: "education travel" },
  { path: "/experience-travel", label: "experience travel" },
  { path: "/pilgrim-travel", label: "pilgrim travel" },
  { path: "/forex", label: "travel forex" },
];
const BLOG_CATEGORIES = ["Flights & Air Travel", "Hotels & Accommodation", "Education & Study Abroad", "Forex & Currency Exchange", "Travel Guides & Destinations", "Travel Deals & Planning"];

const EXISTING_STATIC_TOPICS = [
  "How to Find Cheap Flights", "Best Places to Travel in USA", "How to Find Cheap Hotels",
  "Best All Inclusive Resorts", "Best Time to Book International Flights", "Best Road Trips in USA",
  "International Travel Checklist", "Hotel vs Airbnb", "Best Places to Visit USA by Month",
  "Budget Vacation Planning", "Family Vacation Planning", "Solo Travel Tips",
  "Weekend Getaways in USA", "Travel Packing Checklist", "Airport Travel Tips",
];

function getConfig() {
  const baseUrl = String(process.env.OLLAMA_BASE_URL || "").trim().replace(/\/+$/, "");
  const model = String(process.env.OLLAMA_MODEL || "llama3.1:8b").trim();
  const timeoutMs = Math.max(30000, Math.min(300000, Number(process.env.OLLAMA_TIMEOUT_MS || 180000)));
  if (!baseUrl || !model) throw new Error("Ollama is not configured. Set OLLAMA_BASE_URL and OLLAMA_MODEL.");
  if (process.env.NODE_ENV === "production") {
    if (!baseUrl.startsWith("https://")) throw new Error("Production Ollama connections must use HTTPS.");
    if (!String(process.env.OLLAMA_API_KEY || "").trim()) throw new Error("OLLAMA_API_KEY is required for production Ollama authentication.");
  }
  return { baseUrl, model, timeoutMs, apiKey: String(process.env.OLLAMA_API_KEY || "").trim() };
}

function slugify(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 150);
}

function normalizeTopic(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length > 2);
}

function topicSimilarity(a, b) {
  const left = new Set(normalizeTopic(a));
  const right = new Set(normalizeTopic(b));
  if (!left.size || !right.size) return 0;
  const intersection = [...left].filter((word) => right.has(word)).length;
  return intersection / (left.size + right.size - intersection);
}

function asString(value, max = 10000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanStringList(value, maxItems = 12, maxLength = 100) {
  return Array.isArray(value) ? value.slice(0, maxItems).map((item) => asString(item, maxLength)).filter(Boolean) : [];
}

function buildMarkdown(data) {
  const blocks = [asString(data.introduction, 8000)];
  for (const section of data.sections) {
    blocks.push(`## ${asString(section.heading, 180)}`);
    for (const paragraph of section.paragraphs || []) blocks.push(asString(paragraph, 4000));
    for (const subsection of section.subsections || []) {
      blocks.push(`### ${asString(subsection.heading, 180)}`);
      for (const paragraph of subsection.paragraphs || []) blocks.push(asString(paragraph, 4000));
      if (Array.isArray(subsection.bullets) && subsection.bullets.length) {
        blocks.push(subsection.bullets.map((item) => `- ${asString(item, 1000)}`).join("\n"));
      }
    }
    if (Array.isArray(section.bullets) && section.bullets.length) blocks.push(section.bullets.map((item) => `- ${asString(item, 1000)}`).join("\n"));
  }
  blocks.push(`## Conclusion\n\n${asString(data.conclusion, 5000)}`);
  return blocks.filter(Boolean).join("\n\n");
}

function countWords(value) {
  return String(value || "").match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length || 0;
}

const TRUSTED_SOURCE_DOMAINS = ["iata.org", "icao.int", "unwto.org", "who.int", "cdc.gov", "faa.gov", "tsa.gov", "travel.state.gov", "gov.in", "gov.uk", "europa.eu", "airindia.com", "goindigo.in", "emirates.com", "qatarairways.com", "singaporeair.com"];

function trustedSourceHost(hostname) {
  return TRUSTED_SOURCE_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

async function verifySources(sources) {
  return Promise.all(sources.map(async (source) => {
    const url = new URL(source.url);
    if (url.protocol !== "https:" || url.username || url.password || !trustedSourceHost(url.hostname)) {
      throw new Error("Generated source references must use verified official or recognized travel information domains.");
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      let response = await fetch(url.toString(), { method: "HEAD", redirect: "manual", signal: controller.signal, headers: { "User-Agent": "IPNIA-BlogSourceVerifier/1.0" } });
      if (response.status === 405) {
        response = await fetch(url.toString(), { method: "GET", redirect: "manual", signal: controller.signal, headers: { Range: "bytes=0-0", "User-Agent": "IPNIA-BlogSourceVerifier/1.0" } });
      }
      if (!response.ok) throw new Error("A generated source could not be verified.");
      return { ...source, verifiedAt: new Date() };
    } catch (error) {
      if (error.name === "AbortError") throw new Error("Verifying an external source timed out.");
      throw error;
    } finally { clearTimeout(timeout); }
  }));
}

function validateAndNormalize(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null;
  if (!data) throw new Error("Ollama returned an invalid article object.");
  data.title = asString(data.title, 180);
  data.topic = asString(data.topic, 220);
  data.excerpt = asString(data.excerpt, 500);
  data.category = asString(data.category, 80);
  if (!BLOG_CATEGORIES.includes(data.category)) throw new Error("Generated article category must match one of the six IPNIA travel blog categories.");
  data.metaTitle = asString(data.metaTitle, 70);
  data.metaDescription = asString(data.metaDescription, 180);
  data.primaryKeyword = asString(data.primaryKeyword, 100);
  data.imageAlt = asString(data.imageAlt, 240);
  data.featuredImageDescription = asString(data.featuredImageDescription, 500);
  data.introduction = asString(data.introduction, 8000);
  data.conclusion = asString(data.conclusion, 5000);
  data.sections = Array.isArray(data.sections) ? data.sections.slice(0, 12) : [];
  data.sections = data.sections.map((section) => ({
    heading: asString(section.heading, 180),
    paragraphs: Array.isArray(section.paragraphs) ? section.paragraphs.map((x) => asString(x, 4000)).filter(Boolean) : [],
    bullets: Array.isArray(section.bullets) ? section.bullets.map((x) => asString(x, 1000)).filter(Boolean) : [],
    subsections: Array.isArray(section.subsections) ? section.subsections.slice(0, 6).map((subsection) => ({
      heading: asString(subsection.heading, 180),
      paragraphs: Array.isArray(subsection.paragraphs) ? subsection.paragraphs.map((x) => asString(x, 4000)).filter(Boolean) : [],
      bullets: Array.isArray(subsection.bullets) ? subsection.bullets.map((x) => asString(x, 1000)).filter(Boolean) : [],
    })) : [],
  }));
  data.faqs = Array.isArray(data.faqs) ? data.faqs.slice(0, 8).map((faq) => ({ question: asString(faq.question, 300), answer: asString(faq.answer, 2000) })) : [];
  data.sources = Array.isArray(data.sources) ? data.sources.slice(0, 8).map((source) => ({ title: asString(source.title, 240), url: asString(source.url, 1000), publisher: asString(source.publisher, 120) })) : [];
  data.tags = cleanStringList(data.tags, 12, 60);
  data.secondaryKeywords = cleanStringList(data.secondaryKeywords, 12, 100);
  data.internalLinks = Array.isArray(data.internalLinks) ? data.internalLinks.slice(0, 8).map((link) => ({ label: asString(link.label, 120), path: asString(link.path, 200) })) : [];

  const required = ["title", "topic", "excerpt", "category", "metaTitle", "metaDescription", "primaryKeyword", "featuredImageDescription", "imageAlt", "introduction", "conclusion"];
  if (required.some((key) => !data[key]) || data.sections.length < 5 || data.sections.some((section) => !section.heading || (!section.paragraphs.length && !section.subsections.length))) {
    throw new Error("Generated article is missing required SEO fields or detailed sections.");
  }
  if (data.faqs.length < 5 || data.faqs.length > 7 || data.faqs.some((faq) => !faq.question || !faq.answer)) {
    throw new Error("Generated article must include five to seven complete FAQs.");
  }
  if (/^https?:\/\//i.test(data.featuredImageDescription)) {
    throw new Error("Featured image must be a description, not an unverified image URL.");
  }
  for (const source of data.sources) {
    let url;
    try { url = new URL(source.url); } catch { throw new Error("A source reference contains an invalid URL."); }
    if (url.protocol !== "https:" || !source.title || !source.publisher) throw new Error("Source references must have an HTTPS URL, title, and publisher.");
  }
  data.internalLinks = data.internalLinks.filter((link) => INTERNAL_PAGES.some((page) => page.path === link.path));
  if (data.internalLinks.length === 0) throw new Error("Generated article must link to at least one relevant existing IPNIA page.");
  const content = buildMarkdown(data);
  if (/(?:\b\d+(?:\.\d+)?\s*%|[$€£₹]\s*\d|\b\d{3,}\b)/u.test(content)) {
    throw new Error("Generated article contains an unverified numeric or fare claim.");
  }
  const wordCount = countWords(`${content}\n${data.faqs.map((faq) => `${faq.question} ${faq.answer}`).join(" ")}`);
  if (wordCount < 1000 || wordCount > 1500) throw new Error(`Generated article length is ${wordCount} words; required range is 1,000–1,500.`);
  return {
    title: data.title,
    topic: data.topic,
    slug: slugify(data.title),
    content,
    excerpt: data.excerpt,
    category: data.category,
    tags: data.tags,
    metaTitle: data.metaTitle,
    metaDescription: data.metaDescription,
    primaryKeyword: data.primaryKeyword,
    keywords: [data.primaryKeyword, ...data.secondaryKeywords].filter((value, index, list) => list.indexOf(value) === index),
    featuredImage: "",
    imageAlt: data.imageAlt,
    faqs: data.faqs,
    sources: data.sources,
    internalLinks: data.internalLinks,
    wordCount,
    featuredImageDescription: data.featuredImageDescription,
  };
}

async function callOllama(systemPrompt, userPrompt) {
  const config = getConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(`${config.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}) },
      body: JSON.stringify({
        model: config.model,
        stream: false,
        format: "json",
        options: { temperature: 0.5, num_ctx: 16384 },
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}.`);
    const payload = await response.json();
    if (payload.error) throw new Error("Ollama reported a generation error.");
    const content = payload?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new Error("Ollama returned an empty response.");
    try { return JSON.parse(content); } catch { throw new Error("Ollama response was not valid JSON."); }
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Ollama request timed out.");
    throw error;
  } finally { clearTimeout(timeout); }
}

async function getRecentTopics() {
  const existing = await BlogPost.find().select("title topic slug").sort({ createdAt: -1 }).limit(120).lean();
  const generated = await BlogGeneration.find({ topic: { $ne: "" } }).select("topic").sort({ createdAt: -1 }).limit(120).lean();
  return [...new Set([...EXISTING_STATIC_TOPICS, ...existing.flatMap((item) => [item.title, item.topic, item.slug]), ...generated.map((item) => item.topic)].filter(Boolean))];
}

async function generateCandidate(avoidTopics = []) {
  const knownTopics = await getRecentTopics();
  const settings = await BlogAutomationSetting.findById("global").select("topics").lean();
  const requestedTopics = Array.isArray(settings?.topics) ? settings.topics.filter(Boolean).slice(0, 100) : [];
  const allAvoid = [...new Set([...knownTopics, ...avoidTopics])].slice(-180);
  const system = [
    "You are an editorial travel writer for IPNIA, an Indian travel services company.",
    "IPNIA's actual offerings are flight search and booking, hotel search and booking, business travel and China business tours, education travel, experience travel, pilgrim travel, forex, and travel deals.",
    "Write useful evergreen travel planning content. Never invent prices, schedules, product capabilities, statistics, research, laws, visa rules, or market data.",
    "Avoid time-sensitive policy and legal advice. Use practical examples that are clearly illustrative. Do not mention unsupported IPNIA features.",
    "Only use internal links from the exact allow-list supplied. Return JSON only, matching the requested schema.",
  ].join(" ");
  const user = `Choose one new useful long-tail topic for IPNIA readers. If editorial topics are configured, choose one suitable unused topic from this list: ${JSON.stringify(requestedTopics)}. Otherwise choose a relevant fresh topic. Avoid duplicate or near-duplicate topics from this list: ${JSON.stringify(allAvoid)}.\n\nCreate an original 1,000–1,500 word article body plus five to seven FAQs. Include an H1 title field, introduction, at least five detailed H2 sections, useful H3 subsections, practical examples, actionable tips, and a conclusion. Avoid unsupported numeric facts. Include external source references only when needed for factual claims, and do not fabricate URLs. Never state current exchange rates, prices, visa/entry rules, airline baggage policies, schedules, or hotel details as facts unless supported by verified source references. Label changeable details as subject to change and direct readers to the official provider for current terms.\n\nSet category to exactly one of: ${JSON.stringify(BLOG_CATEGORIES)}.\n\nReturn this JSON shape: {"topic":"...","title":"...","excerpt":"...","category":"...","tags":["..."],"metaTitle":"...","metaDescription":"...","primaryKeyword":"...","secondaryKeywords":["..."],"featuredImageDescription":"...","imageAlt":"...","introduction":"...","sections":[{"heading":"...","paragraphs":["..."],"bullets":["..."],"subsections":[{"heading":"...","paragraphs":["..."],"bullets":["..."]}]}],"faqs":[{"question":"...","answer":"..."}],"conclusion":"...","internalLinks":[{"path":"/deals","label":"..."}],"sources":[{"title":"...","publisher":"...","url":"https://..."}]}.\n\nAllowed internal links: ${JSON.stringify(INTERNAL_PAGES)}. Featured image is a text description; do not return an image URL.`;
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const raw = await callOllama(system, user);
      const article = validateAndNormalize(raw);
      article.sources = await verifySources(article.sources);
      const collision = allAvoid.find((topic) => topicSimilarity(topic, article.topic) >= 0.48 || topicSimilarity(topic, article.title) >= 0.55);
      const duplicateSlug = await BlogPost.exists({ slug: article.slug });
      if (collision || duplicateSlug) {
        allAvoid.push(article.topic, article.title);
        lastError = new Error("Generated topic duplicates an existing article.");
        continue;
      }
      return article;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  throw new Error(lastError?.message || "Ollama could not produce a valid article after three attempts.");
}

function istDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: process.env.BLOG_TIMEZONE || "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function startOfIstDay(dayKey) {
  if ((process.env.BLOG_TIMEZONE || "Asia/Kolkata") !== "Asia/Kolkata") throw new Error("BLOG_TIMEZONE must be Asia/Kolkata for the daily publishing limit.");
  return new Date(`${dayKey}T00:00:00+05:30`);
}

async function acquireGenerationLock(dayKey, owner) {
  const lockId = `blog-generation:${dayKey}`;
  const now = new Date();
  try {
    await BlogGenerationLock.findOneAndUpdate(
      { _id: lockId, expiresAt: { $lt: now } },
      { $set: { owner, expiresAt: new Date(Date.now() + 15 * 60 * 1000) }, $setOnInsert: { _id: lockId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return lockId;
  } catch (error) {
    if (error.code === 11000) return null;
    throw error;
  }
}

async function releaseGenerationLock(lockId, owner) {
  await BlogGenerationLock.deleteOne({ _id: lockId, owner });
}

async function dailyUsage(dayKey) {
  const start = startOfIstDay(dayKey);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const [published, running] = await Promise.all([
    BlogPost.countDocuments({ status: "published", publishedAt: { $gte: start, $lt: end } }),
    BlogGeneration.countDocuments({ dayKey, status: "running" }),
  ]);
  return published + running;
}

async function runBlogGeneration({ trigger = "manual", slot = "manual", idempotencyKey, targetDay = istDayKey() }) {
  const key = idempotencyKey || `manual:${crypto.randomUUID()}`;
  const alreadyCreatedBlog = await BlogPost.findOne({ generationKey: key }).lean();
  if (alreadyCreatedBlog) {
    await BlogGeneration.findOneAndUpdate({ idempotencyKey: key }, { $set: { dayKey: targetDay, slot, status: "published", blogId: alreadyCreatedBlog._id, completedAt: new Date(), error: "", leaseUntil: null, trigger }, $setOnInsert: { attemptCount: 1, startedAt: new Date() } }, { upsert: true });
    return { success: true, duplicate: true, blog: alreadyCreatedBlog };
  }
  const existingGeneration = await BlogGeneration.findOne({ idempotencyKey: key }).lean();
  if (existingGeneration?.status === "published") return { success: true, duplicate: true, blogId: existingGeneration.blogId };
  if (existingGeneration?.status === "running" && existingGeneration.leaseUntil && new Date(existingGeneration.leaseUntil) > new Date()) return { success: false, busy: true, message: "This generation is already running." };

  const owner = crypto.randomUUID();
  const lockId = await acquireGenerationLock(targetDay, owner);
  if (!lockId) return { success: false, busy: true, message: "Another blog generation is running for today." };
  let generation;
  try {
    const dailyLimit = Math.max(1, Math.min(3, Number(process.env.BLOG_DAILY_LIMIT || 3)));
    if (await dailyUsage(targetDay) >= dailyLimit) throw new Error(`The daily publication limit of ${dailyLimit} has been reached.`);
    generation = await BlogGeneration.findOneAndUpdate(
      { idempotencyKey: key },
      { $set: { dayKey: targetDay, slot, status: "running", startedAt: new Date(), leaseUntil: new Date(Date.now() + 15 * 60 * 1000), completedAt: null, error: "", trigger }, $inc: { attemptCount: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    let blog = await BlogPost.findOne({ generationKey: key });
    if (!blog) {
      const article = await generateCandidate();
      generation.topic = article.topic;
      await generation.save();
      blog = await BlogPost.findOneAndUpdate({ generationKey: key }, { $setOnInsert: { ...article, generationKey: key, status: "draft", generationMethod: "ollama", publishedAt: null } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    }
    if (!blog.featuredImage) {
      blog.featuredImage = await createFeaturedImage(blog, key);
      await blog.save();
    }
    blog.status = "published";
    blog.publishedAt = new Date();
    await blog.save();
    generation.status = "published";
    generation.leaseUntil = null;
    generation.blogId = blog._id;
    generation.completedAt = new Date();
    generation.error = "";
    await generation.save();
    console.info("[blog-automation] article published", { generationId: String(generation._id), blogId: String(blog._id), slug: blog.slug, trigger, dayKey: targetDay, wordCount: blog.wordCount });
    return { success: true, blog: blog.toObject(), generation: generation.toObject() };
  } catch (error) {
    if (generation) {
      generation.status = "failed";
      generation.leaseUntil = null;
      generation.completedAt = new Date();
      generation.error = String(error.message || "Blog generation failed.").slice(0, 1900);
      await generation.save().catch(() => {});
    } else if (key) {
      await BlogGeneration.findOneAndUpdate({ idempotencyKey: key }, { $set: { dayKey: targetDay, slot, status: "failed", leaseUntil: null, trigger, completedAt: new Date(), error: String(error.message || "Blog generation failed.").slice(0, 1900) }, $inc: { attemptCount: 1 } }, { upsert: true }).catch(() => {});
    }
    console.error("[blog-automation] generation failed", { idempotencyKey: key, trigger, dayKey: targetDay, error: error.message });
    return { success: false, message: error.message || "Blog generation failed.", generationId: generation ? String(generation._id) : null };
  } finally {
    await releaseGenerationLock(lockId, owner).catch(() => {});
  }
}

async function getAutomationEnabled() {
  const setting = await BlogAutomationSetting.findById("global").lean();
  if (setting) return setting.enabled;
  return String(process.env.BLOG_AUTOMATION_ENABLED || "false").toLowerCase() === "true";
}

async function setAutomationEnabled(enabled, userId) {
  if (enabled) { getConfig(); imageConfig(); }
  return BlogAutomationSetting.findByIdAndUpdate("global", { $set: { enabled: Boolean(enabled), updatedBy: String(userId) } }, { new: true, upsert: true, setDefaultsOnInsert: true });
}

async function setEditorialTopics(topics, userId) {
  if (!Array.isArray(topics) || topics.length > 100) throw new Error("Topics must be a list of up to 100 items.");
  const normalized = [...new Set(topics.map((topic) => String(topic || "").trim()).filter(Boolean))];
  if (normalized.some((topic) => topic.length < 5 || topic.length > 180)) throw new Error("Each topic must contain 5 to 180 characters.");
  return BlogAutomationSetting.findByIdAndUpdate("global", { $set: { topics: normalized, updatedBy: String(userId) } }, { new: true, upsert: true, setDefaultsOnInsert: true });
}

async function getDashboardData() {
  const dayKey = istDayKey();
  const start = startOfIstDay(dayKey);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const monthStart = new Date(`${dayKey.slice(0, 7)}-01T00:00:00+05:30`);
  const [total, published, failed, today, month, recent, enabled, settings] = await Promise.all([
    BlogGeneration.countDocuments({}),
    BlogPost.countDocuments({ status: "published" }),
    BlogGeneration.countDocuments({ status: "failed" }),
    BlogPost.countDocuments({ status: "published", publishedAt: { $gte: start, $lt: end } }),
    BlogPost.countDocuments({ status: "published", publishedAt: { $gte: monthStart } }),
    BlogGeneration.find().sort({ createdAt: -1 }).limit(30).populate("blogId", "title slug").lean(),
    getAutomationEnabled(),
    BlogAutomationSetting.findById("global").select("topics").lean(),
  ]);
  let ollamaConfigured = false;
  try { getConfig(); ollamaConfigured = true; } catch { /* Missing provider config is shown in the admin UI. */ }
  let imageConfigured = false;
  try { imageConfig(); imageConfigured = true; } catch { /* Image setup status is shown to administrators. */ }
  return { totalGenerated: total, totalPublished: published, failedGenerations: failed, blogsPublishedToday: today, blogsPublishedThisMonth: month, dailyTarget: Math.max(1, Math.min(3, Number(process.env.BLOG_DAILY_LIMIT || 3))), automationEnabled: enabled, recent, topics: settings?.topics || [], ollamaConfigured, imageConfigured, schedule: String(process.env.BLOG_SCHEDULE_TIMES || "09:00,14:00,19:00").split(",").map((x) => x.trim()) };
}

module.exports = {
  INTERNAL_PAGES,
  BLOG_CATEGORIES,
  callOllama,
  generateCandidate,
  getConfig,
  getDashboardData,
  getAutomationEnabled,
  istDayKey,
  runBlogGeneration,
  setAutomationEnabled,
  setEditorialTopics,
  slugify,
  topicSimilarity,
  verifySources,
  validateAndNormalize,
};
