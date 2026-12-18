const JoobleDailyUsage = require("../models/JoobleDailyUsage");
const JoobleSearchCache = require("../models/JoobleSearchCache");
const JoobleRegionAccess = require("../models/JoobleRegionAccess");
const { getCountryConfig } = require("../config/jooble");
const crypto = require("crypto");

const CACHE_TTL_MS = 5 * 60 * 1000;
const STALE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DETAIL_TTL_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12000;
const detailCache = new Map();

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function cleanText(value, maxLength = 4000) {
  return String(value || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function safeJoobleLink(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || !(url.hostname === "jooble.org" || url.hostname.endsWith(".jooble.org"))) return "";
    url.username = "";
    url.password = "";
    return url.toString().slice(0, 2000);
  } catch {
    return "";
  }
}

function normalizeJob(raw, country) {
  const id = String(raw?.id ?? "").trim();
  const link = safeJoobleLink(raw?.link);
  const title = cleanText(raw?.title, 300);
  if (!id || !/^\d{1,24}$/.test(id) || !title || !link) return null;
  return {
    id,
    title,
    location: cleanText(raw.location, 300),
    snippet: cleanText(raw.snippet, 6000),
    salary: cleanText(raw.salary, 200),
    employmentType: cleanText(raw.type, 100),
    source: cleanText(raw.source, 200),
    link,
    company: cleanText(raw.company, 300),
    updated: cleanText(raw.updated, 100),
    country: country.code,
    countryName: country.name,
  };
}

async function incrementDailyUsage() {
  const configured = Number.parseInt(process.env.JOOBLE_DAILY_LIMIT || "90", 10);
  const dailyLimit = Number.isFinite(configured) ? Math.max(1, Math.min(configured, 90)) : 90;
  const day = new Date().toISOString().slice(0, 10);
  const usageId = `jooble-global:${day}`;
  const filter = { _id: usageId, country: "GLOBAL", day, count: { $lt: dailyLimit } };
  const increment = await JoobleDailyUsage.findOneAndUpdate(
    filter,
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 10 * 86400000) } },
    { new: true, upsert: false }
  ).lean();
  if (increment) return;

  try {
    await JoobleDailyUsage.create({ _id: usageId, country: "GLOBAL", day, count: 1, expiresAt: new Date(Date.now() + 10 * 86400000) });
    return;
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const afterRace = await JoobleDailyUsage.findOneAndUpdate(
    filter,
    { $inc: { count: 1 } },
    { new: true }
  ).lean();
  if (!afterRace) throw apiError(429, "IPNIA has reached today's shared job-search request limit. Please try again tomorrow.");
}

async function searchJobs({ keywords, countryCode, location, page, salary }) {
  const country = getCountryConfig(countryCode);
  if (!country) throw apiError(400, "Choose a supported country.");
  if (!country.apiKey) throw apiError(503, `International job search for ${country.name} is not configured yet.`);

  const normalizedLocation = cleanText(location || country.name, 120);
  const normalizedKeywords = cleanText(keywords, 160);
  const normalizedPage = Math.max(1, Math.min(100, Number(page) || 1));
  const normalizedSalary = salary ? Math.max(0, Math.min(100000000, Number(salary))) : undefined;
  const cacheKey = crypto.createHash("sha256").update(JSON.stringify([country.code, normalizedKeywords.toLowerCase(), normalizedLocation.toLowerCase(), normalizedPage, normalizedSalary || null])).digest("hex");
  const now = new Date();
  const cached = await JoobleSearchCache.findOne({ _id: cacheKey, expiresAt: { $gt: now } }).lean();
  if (cached?.freshUntil > now) {
    cacheJobDetails(cached.data);
    return { ...cached.data, cached: true };
  }

  const keyFingerprint = crypto.createHash("sha256").update(country.apiKey).digest("hex");
  const regionalBlock = await JoobleRegionAccess.findOne({ country: country.code, keyFingerprint, blockedUntil: { $gt: now } }).lean();
  if (regionalBlock) {
    if (cached?.data) return { ...cached.data, cached: true, stale: true, message: regionalBlock.reason };
    throw apiError(502, regionalBlock.reason);
  }

  try {
    await incrementDailyUsage();
  } catch (error) {
    if (error.status === 429 && cached?.data) {
      cacheJobDetails(cached.data);
      return {
        ...cached.data,
        cached: true,
        stale: true,
        quotaReached: true,
        message: "IPNIA has reached today's shared job-search limit. These recent cached results are shown; please try again tomorrow.",
      };
    }
    throw error;
  }

  const body = {
    keywords: normalizedKeywords || "jobs",
    location: normalizedLocation,
    page: String(normalizedPage),
    ResultOnPage: 20,
    companysearch: false,
  };
  if (normalizedSalary !== undefined && Number.isFinite(normalizedSalary)) body.salary = normalizedSalary;

  let response;
  try {
    response = await fetch(`https://${country.domain}/api/${encodeURIComponent(country.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") throw apiError(504, "Job search took too long. Please try again.");
    throw apiError(502, "The job search provider is temporarily unavailable.");
  }

  if (response.status === 403) {
    const message = `Jooble did not authorize this API key for ${country.name}. Jooble requires a key issued for that regional domain; contact Jooble to enable this market.`;
    try {
      await JoobleRegionAccess.findOneAndUpdate(
        { _id: `${country.code}:${keyFingerprint}` },
        { $set: { _id: `${country.code}:${keyFingerprint}`, country: country.code, keyFingerprint, blockedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000), reason: message } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      await JoobleRegionAccess.updateOne(
        { _id: `${country.code}:${keyFingerprint}` },
        { $set: { blockedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000), reason: message } }
      );
    }
    throw apiError(502, message);
  }
  if (response.status === 429) throw apiError(429, "The job search provider's request limit has been reached. Please try again later.");
  if (!response.ok) throw apiError(502, "The job search provider returned an error.");

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw apiError(502, "The job search provider returned an invalid response.");
  }
  if (!payload || !Array.isArray(payload.jobs) || !Number.isFinite(Number(payload.totalCount))) {
    throw apiError(502, "The job search provider returned an unexpected response.");
  }

  const seen = new Set();
  const jobs = payload.jobs
    .map((job) => normalizeJob(job, country))
    .filter((job) => {
      if (!job) return false;
      const key = `${job.country}:${job.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      detailCache.set(key, { expiresAt: Date.now() + DETAIL_TTL_MS, job });
      return true;
    });

  const result = {
    jobs,
    totalCount: Math.max(0, Number(payload.totalCount)),
    page: normalizedPage,
    pageSize: 20,
    country: country.code,
    countryName: country.name,
    cached: false,
  };
  const fetchedAt = new Date();
  await JoobleSearchCache.findOneAndUpdate(
    { _id: cacheKey },
    { $set: { cacheKey, country: country.code, data: result, freshUntil: new Date(fetchedAt.getTime() + CACHE_TTL_MS), expiresAt: new Date(fetchedAt.getTime() + STALE_CACHE_TTL_MS) } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return result;
}

function cacheJobDetails(result) {
  for (const job of result?.jobs || []) detailCache.set(`${job.country}:${job.id}`, { expiresAt: Date.now() + DETAIL_TTL_MS, job });
}

async function getCachedJob(countryCode, jobId) {
  const key = `${String(countryCode || "").toUpperCase()}:${String(jobId || "")}`;
  const item = detailCache.get(key);
  if (item && item.expiresAt > Date.now()) return item.job;
  detailCache.delete(key);
  const cached = await JoobleSearchCache.findOne({ country: String(countryCode || "").toUpperCase(), expiresAt: { $gt: new Date() }, "data.jobs.id": String(jobId || "") }).lean();
  const job = cached?.data?.jobs?.find((candidate) => candidate.id === String(jobId)) || null;
  if (job) detailCache.set(key, { expiresAt: Date.now() + DETAIL_TTL_MS, job });
  return job;
}

function normalizeSavedJob(input) {
  const country = getCountryConfig(input?.country);
  const job = normalizeJob({
    id: input?.id,
    title: input?.title,
    location: input?.location,
    snippet: input?.snippet,
    salary: input?.salary,
    type: input?.employmentType,
    source: input?.source,
    link: input?.link,
    company: input?.company,
    updated: input?.updated,
  }, country || { code: "", name: "" });
  return job && country ? job : null;
}

module.exports = { searchJobs, getCachedJob, normalizeSavedJob };
