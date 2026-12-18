const crypto = require("crypto");
const JSearchMonthlyUsage = require("../models/JSearchMonthlyUsage");
const JSearchSearchCache = require("../models/JSearchSearchCache");
const { COUNTRIES, DEFAULT_FIELDS } = require("../config/jsearch");

const FRESH_CACHE_MS = 5 * 60 * 1000;
const STALE_CACHE_MS = 24 * 60 * 60 * 1000;
const PROVIDER_TIMEOUT_MS = 60 * 1000;
const CACHE_LOCK_MS = 70 * 1000;

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function cleanText(value, limit = 12000) {
  return String(value ?? "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ").trim().slice(0, limit);
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:") return "";
    url.username = "";
    url.password = "";
    return url.toString().slice(0, 2500);
  } catch { return ""; }
}

function normalizeJob(raw, country) {
  const providerId = cleanText(raw?.job_id, 512);
  // Use a path-safe stable identifier because JSearch IDs can contain URL delimiters.
  const id = providerId ? Buffer.from(providerId).toString("base64url") : "";
  const title = cleanText(raw?.job_title, 300);
  const link = safeHttpsUrl(raw?.job_apply_link || raw?.apply_options?.[0]?.apply_link);
  if (!id || !title || !link) return null;
  const cityState = [raw?.job_city, raw?.job_state].filter(Boolean).join(", ");
  const min = raw?.job_min_salary != null && raw.job_min_salary !== "" && Number.isFinite(Number(raw.job_min_salary)) ? Number(raw.job_min_salary) : null;
  const max = raw?.job_max_salary != null && raw.job_max_salary !== "" && Number.isFinite(Number(raw.job_max_salary)) ? Number(raw.job_max_salary) : null;
  const salaryText = cleanText(raw?.job_salary_string || raw?.job_salary, 300);
  const salary = salaryText || (min != null && max != null ? `${min.toLocaleString()}–${max.toLocaleString()}${raw?.job_salary_period ? ` ${raw.job_salary_period}` : ""}` : min != null ? `${min.toLocaleString()}+${raw?.job_salary_period ? ` ${raw.job_salary_period}` : ""}` : "");
  return {
    id,
    title,
    company: cleanText(raw?.employer_name, 300),
    companyLogo: safeHttpsUrl(raw?.employer_logo),
    employerWebsite: safeHttpsUrl(raw?.employer_website),
    publisher: cleanText(raw?.job_publisher, 200),
    employmentType: cleanText(raw?.job_employment_type || raw?.job_employment_types?.join(", "), 120),
    location: cleanText(raw?.job_location || cityState || raw?.job_country, 300),
    city: cleanText(raw?.job_city, 150),
    state: cleanText(raw?.job_state, 150),
    salary,
    salaryMin: min,
    salaryMax: max,
    salaryPeriod: cleanText(raw?.job_salary_period, 40),
    description: cleanText(raw?.job_description, 12000),
    snippet: cleanText(raw?.job_description, 1200),
    experienceYears: Number.isFinite(Number(raw?.required_experience_years)) ? Number(raw.required_experience_years) : null,
    education: cleanText(typeof raw?.education_required === "string" ? raw.education_required : raw?.education_required?.level, 150),
    remote: Boolean(raw?.job_is_remote) || String(raw?.work_arrangement || "").toLowerCase() === "remote",
    postedAt: cleanText(raw?.job_posted_at_datetime_utc || raw?.job_posted_at, 100),
    postedAtTimestamp: Number.isFinite(Number(raw?.job_posted_at_timestamp)) ? Number(raw.job_posted_at_timestamp) : null,
    highlights: raw?.job_highlights && typeof raw.job_highlights === "object" ? raw.job_highlights : {},
    link,
    isDirectApply: Boolean(raw?.job_apply_is_direct),
    applyOptions: Array.isArray(raw?.apply_options) ? raw.apply_options.slice(0, 12).map((option) => ({
      publisher: cleanText(option?.publisher, 200),
      link: safeHttpsUrl(option?.apply_link),
      direct: Boolean(option?.is_direct),
    })).filter((option) => option.link) : [],
    source: cleanText(raw?.job_publisher, 200) || "JSearch",
    updated: cleanText(raw?.job_posted_at_datetime_utc || raw?.job_posted_at, 100),
    country: country.code,
    countryName: country.name,
  };
}

function billingPeriod(now = new Date()) {
  const configuredDay = Number.parseInt(process.env.JSEARCH_BILLING_CYCLE_START_DAY || "1", 10);
  const startDay = Number.isFinite(configuredDay) ? Math.max(1, Math.min(31, configuredDay)) : 1;
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const atCycleDay = (yearValue, monthValue) => {
    const lastDay = new Date(Date.UTC(yearValue, monthValue + 1, 0)).getUTCDate();
    return new Date(Date.UTC(yearValue, monthValue, Math.min(startDay, lastDay)));
  };
  const currentStart = atCycleDay(year, month);
  const start = now >= currentStart ? currentStart : atCycleDay(year, month - 1);
  const end = atCycleDay(start.getUTCFullYear(), start.getUTCMonth() + 1);
  return { start, end, id: `jsearch-usage:${start.toISOString().slice(0, 10)}` };
}

async function reserveCredits(credits) {
  const configured = Number.parseInt(process.env.JSEARCH_MONTHLY_CREDIT_LIMIT || "200", 10);
  const limit = Number.isFinite(configured) ? Math.max(1, configured) : 200;
  const period = billingPeriod();
  const filter = { _id: period.id, credits: { $lte: limit - credits } };
  const reserved = await JSearchMonthlyUsage.findOneAndUpdate(filter, { $inc: { credits } }, { new: true }).lean();
  if (reserved) return { credits: reserved.credits, limit, period };
  try {
    const created = await JSearchMonthlyUsage.create({ _id: period.id, periodStart: period.start, credits, expiresAt: new Date(period.end.getTime() + 60 * 86400000) });
    return { credits: created.credits, limit, period };
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const retry = await JSearchMonthlyUsage.findOneAndUpdate(filter, { $inc: { credits } }, { new: true }).lean();
  if (!retry) throw apiError(429, "IPNIA has reached its configured JSearch monthly credit limit. Cached results will be shown when available; please try again next billing period.");
  return { credits: retry.credits, limit, period };
}

function cacheResult(record, extras = {}) {
  return { ...record.data, cached: true, ...extras };
}

async function claimCacheKey(cacheKey, countryCode) {
  const now = new Date();
  try {
    await JSearchSearchCache.findOneAndUpdate(
      { _id: cacheKey, $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lt: now } }] },
      { $set: { cacheKey, country: countryCode, lockUntil: new Date(now.getTime() + CACHE_LOCK_MS), expiresAt: new Date(now.getTime() + STALE_CACHE_MS) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return true;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}

async function waitForCachedResult(cacheKey) {
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const record = await JSearchSearchCache.findOne({ _id: cacheKey, expiresAt: { $gt: new Date() } }).lean();
    if (record?.data && record.freshUntil > new Date()) return record;
  }
  return null;
}

async function releaseLock(cacheKey) {
  await JSearchSearchCache.updateOne({ _id: cacheKey }, { $set: { lockUntil: new Date(0) } }).catch(() => {});
}

function normalizePayload(payload, country, numPages, usage) {
  if (payload?.status === "ERROR") {
    const errorMessage = String(payload?.error?.message || "").toLowerCase();
    if (/quota|limit|subscription|credit/.test(errorMessage)) throw apiError(429, "JSearch reports that this RapidAPI subscription has reached its request allowance. Please review the plan quota or try again after it resets.");
    if (/invalid|parameter|country|language|query|field/.test(errorMessage) || Number(payload?.error?.code) === 400) throw apiError(400, "JSearch rejected the search parameters. Check the keyword, country, language, and selected filters.");
    console.warn("[jsearch] provider returned an error", { code: payload?.error?.code || "unknown", requestId: payload?.request_id || "unavailable" });
    throw apiError(502, "JSearch could not complete this search. Check the query and RapidAPI subscription.");
  }
  const envelope = payload?.data;
  const jobs = Array.isArray(envelope) ? envelope : envelope?.jobs;
  if (payload?.status && payload.status !== "OK") throw apiError(502, "JSearch returned an unexpected response status.");
  if (!Array.isArray(jobs)) throw apiError(502, "JSearch returned an invalid jobs response.");
  const seen = new Set();
  const normalizedJobs = jobs.map((raw) => normalizeJob(raw, country)).filter((job) => {
    if (!job || seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  });
  const cursor = !Array.isArray(envelope) && typeof envelope.cursor === "string" && envelope.cursor.length <= 4000 ? envelope.cursor : null;
  return {
    jobs: normalizedJobs,
    cursor,
    hasMore: Boolean(cursor),
    numPages,
    pageSize: 10 * numPages,
    creditsUsed: usage.credits,
    monthlyCreditLimit: usage.limit,
    country: country.code,
    countryName: country.name,
    cached: false,
  };
}

async function searchJobs(input) {
  const countryCode = String(input.country || "").toUpperCase();
  const countryConfig = COUNTRIES[countryCode];
  if (!countryConfig) throw apiError(400, "Choose a supported JSearch country.");
  const country = { ...countryConfig, code: countryCode };
  const apiKey = String(process.env.JSEARCH_API_KEY || "").trim();
  const host = String(process.env.JSEARCH_API_HOST || "jsearch.p.rapidapi.com").trim();
  const baseUrl = String(process.env.JSEARCH_API_BASE_URL || "https://jsearch.p.rapidapi.com").trim().replace(/\/+$/, "");
  if (!apiKey) throw apiError(503, "Global job search is not configured yet. Please contact IPNIA support.");
  if (host !== "jsearch.p.rapidapi.com" || baseUrl !== "https://jsearch.p.rapidapi.com") throw apiError(503, "JSearch RapidAPI configuration is invalid. Check the backend environment.");

  const params = { ...input, country: country.code.toLowerCase() };
  const canonicalParams = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== "" && value !== false).sort(([a], [b]) => a.localeCompare(b)));
  const cacheKey = crypto.createHash("sha256").update(JSON.stringify(canonicalParams)).digest("hex");
  const now = new Date();
  const cached = await JSearchSearchCache.findOne({ _id: cacheKey, expiresAt: { $gt: now } }).lean();
  if (cached?.data && cached.freshUntil > now) return cacheResult(cached);

  if (!await claimCacheKey(cacheKey, country.code)) {
    const pending = await waitForCachedResult(cacheKey);
    if (pending) return cacheResult(pending);
    throw apiError(409, "This identical job search is already running. Please retry in a few seconds.");
  }

  const numPages = Math.max(1, Math.min(20, Number(input.num_pages) || 1));
  let usage;
  try {
    try { usage = await reserveCredits(numPages); }
    catch (error) {
      if (error.status === 429 && cached?.data) {
        await releaseLock(cacheKey);
        return cacheResult(cached, {
          stale: true,
          quotaReached: true,
          message: "IPNIA has reached its monthly JSearch request allowance. Recent cached results are shown; please try again next billing period.",
        });
      }
      throw error;
    }

    const queryParams = new URLSearchParams();
    queryParams.set("query", String(input.query).trim());
    queryParams.set("country", country.code.toLowerCase());
    queryParams.set("num_pages", String(numPages));
    for (const name of ["cursor", "language", "location", "date_posted", "employment_types", "job_requirements", "radius", "exclude_job_publishers", "fields"]) {
      if (input[name] !== undefined && input[name] !== "") queryParams.set(name, String(input[name]));
    }
    if (input.work_from_home !== undefined) queryParams.set("work_from_home", String(Boolean(input.work_from_home)));

    let response;
    try {
      response = await fetch(`${baseUrl}/search-v2?${queryParams.toString()}`, {
        method: "GET",
        headers: { "x-rapidapi-key": apiKey, "x-rapidapi-host": host, Accept: "application/json" },
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "AbortError") throw apiError(504, "JSearch took too long to respond. Please try again.");
      throw apiError(502, "JSearch is temporarily unavailable. Please try again.");
    }

    if (response.status === 401 || response.status === 403) throw apiError(503, "RapidAPI rejected the JSearch credentials or subscription. Check the JSEARCH_API_KEY and JSearch plan on RapidAPI.");
    if (response.status === 402 || response.status === 429) throw apiError(429, "The JSearch RapidAPI plan has reached a request or rate limit. Please try again after the quota resets.");
    if (response.status === 400) throw apiError(400, "JSearch rejected one or more search parameters. Check the country, language, and filters.");
    if (!response.ok) {
      console.warn("[jsearch] upstream HTTP error", { status: response.status });
      if (response.status === 404) throw apiError(502, "The JSearch endpoint was not found for this RapidAPI integration. Check the JSearch endpoint and backend deployment version.");
      throw apiError(502, `JSearch returned an upstream error (HTTP ${response.status}). Please try again later.`);
    }

    let payload;
    try { payload = await response.json(); }
    catch { throw apiError(502, "JSearch returned an invalid JSON response."); }
    const result = normalizePayload(payload, { ...country, code: country.code }, numPages, usage);
    const savedAt = new Date();
    await JSearchSearchCache.findOneAndUpdate(
      { _id: cacheKey },
      { $set: { cacheKey, country: country.code, data: result, freshUntil: new Date(savedAt.getTime() + FRESH_CACHE_MS), expiresAt: new Date(savedAt.getTime() + STALE_CACHE_MS), lockUntil: new Date(0) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return result;
  } catch (error) {
    await releaseLock(cacheKey);
    if (error.status === 429 && cached?.data) {
      return cacheResult(cached, { stale: true, quotaReached: true, message: "JSearch has reached its current request allowance. Recent cached results are shown; please try again after the quota resets." });
    }
    throw error;
  }
}

async function getCachedJob(countryCode, jobId) {
  const code = String(countryCode || "").toUpperCase();
  const record = await JSearchSearchCache.findOne({ country: code, expiresAt: { $gt: new Date() }, "data.jobs.id": String(jobId || "") }).lean();
  return record?.data?.jobs?.find((job) => job.id === String(jobId)) || null;
}

function normalizeSavedJob(input) {
  const country = COUNTRIES[String(input?.country || "").toUpperCase()];
  const link = safeHttpsUrl(input?.link);
  const title = cleanText(input?.title, 300);
  const id = cleanText(input?.id, 512);
  if (!country || !id || !title || !link) return null;
  return { ...input, id, title, link, country: String(input.country).toUpperCase(), countryName: country.name,
    company: cleanText(input.company, 300), companyLogo: safeHttpsUrl(input.companyLogo), employerWebsite: safeHttpsUrl(input.employerWebsite),
    publisher: cleanText(input.publisher, 200), employmentType: cleanText(input.employmentType, 120), location: cleanText(input.location, 300),
    salary: cleanText(input.salary, 300), salaryMin: Number.isFinite(Number(input.salaryMin)) ? Number(input.salaryMin) : null,
    salaryMax: Number.isFinite(Number(input.salaryMax)) ? Number(input.salaryMax) : null, salaryPeriod: cleanText(input.salaryPeriod, 40),
    description: cleanText(input.description, 12000), snippet: cleanText(input.snippet, 1200), experienceYears: Number.isFinite(Number(input.experienceYears)) ? Number(input.experienceYears) : null,
    education: cleanText(input.education, 150), remote: Boolean(input.remote), postedAt: cleanText(input.postedAt, 100), source: cleanText(input.source, 200), updated: cleanText(input.updated, 100), provider: "jsearch" };
}

module.exports = { searchJobs, getCachedJob, normalizeSavedJob, billingPeriod };
