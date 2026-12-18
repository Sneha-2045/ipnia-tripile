const express = require("express");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");
const { requireAuth, optionalAuth } = require("../middleware/requireAuth");
const { COUNTRIES, getCountryConfig } = require("../config/jooble");
const { searchJobs, getCachedJob, normalizeSavedJob } = require("../services/joobleService");
const GlobalCareerSavedJob = require("../models/GlobalCareerSavedJob");
const GlobalCareerAlert = require("../models/GlobalCareerAlert");
const GlobalCareerPreference = require("../models/GlobalCareerPreference");

const router = express.Router();
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 24,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many job searches. Please wait a few minutes and try again." },
});
const accountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many account requests. Please try again later." },
});

const supportedCountries = Object.keys(COUNTRIES);
const supportedCategories = [
  "Software Development", "Data Science and AI", "Engineering", "Finance and Accounting",
  "Healthcare", "Hospitality", "Marketing", "Business Management",
];

function sendError(res, error) {
  const status = error.status || 500;
  return res.status(status).json({ success: false, message: error.message || "Unable to complete job search." });
}

router.get("/countries", (req, res) => {
  const countries = Object.entries(COUNTRIES).map(([code, country]) => ({
    code,
    name: country.name,
    configured: Boolean(process.env.JOOBLE_API_KEY),
  }));
  return res.json({ success: true, countries, categories: supportedCategories });
});

router.get("/search", searchLimiter, optionalAuth, async (req, res) => {
  const keywords = String(req.query.keywords || "").trim();
  const country = String(req.query.country || "").trim().toUpperCase();
  const city = String(req.query.location || "").trim();
  const page = Number.parseInt(String(req.query.page || "1"), 10);
  const salary = req.query.salary == null || req.query.salary === "" ? undefined : Number(req.query.salary);
  if (!supportedCountries.includes(country)) return res.status(400).json({ success: false, message: "Choose a supported country." });
  if (!keywords || keywords.length > 160) return res.status(400).json({ success: false, message: "Enter job title or keywords (160 characters or fewer)." });
  if (city.length > 120) return res.status(400).json({ success: false, message: "Location must be 120 characters or fewer." });
  if (!Number.isInteger(page) || page < 1 || page > 100) return res.status(400).json({ success: false, message: "Page must be between 1 and 100." });
  if (salary !== undefined && (!Number.isFinite(salary) || salary < 0 || salary > 100000000)) return res.status(400).json({ success: false, message: "Enter a valid minimum salary." });

  try {
    const result = await searchJobs({ keywords, countryCode: country, location: city, page, salary });
    if (req.auth?.userId) {
      const config = getCountryConfig(country);
      void GlobalCareerPreference.findOneAndUpdate(
        { userId: req.auth.userId },
        {
          $setOnInsert: { userId: req.auth.userId, preferredCountries: [], preferredCategories: [] },
          $push: {
            recentSearches: {
              $each: [{ keywords, country, countryName: config.name, location: city, searchedAt: new Date() }],
              $position: 0,
              $slice: 10,
            },
          },
        },
        { upsert: true, new: true }
      ).catch(() => {});
    }
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/job/:country/:id", optionalAuth, async (req, res) => {
  const country = String(req.params.country || "").trim().toUpperCase();
  const id = String(req.params.id || "").trim();
  if (!supportedCountries.includes(country) || !/^\d{1,24}$/.test(id)) {
    return res.status(400).json({ success: false, message: "Invalid job reference." });
  }
  const job = await getCachedJob(country, id);
  if (job) return res.json({ success: true, job });
  if (req.auth?.userId) {
    try {
      const saved = await GlobalCareerSavedJob.findOne({ userId: req.auth.userId, country, joobleId: id }).lean();
      if (saved) return res.json({ success: true, job: {
        id: saved.joobleId,
        title: saved.title,
        location: saved.location,
        snippet: saved.snippet,
        salary: saved.salary,
        employmentType: saved.employmentType,
        source: saved.source,
        link: saved.link,
        company: saved.company,
        updated: saved.updated,
        country: saved.country,
        countryName: saved.countryName,
      } });
    } catch {
      return res.status(500).json({ success: false, message: "This job could not be loaded." });
    }
  }
  return res.status(404).json({ success: false, message: "This job result has expired. Search again to refresh it." });
});

router.get("/saved", requireAuth, accountLimiter, async (req, res) => {
  try {
    const jobs = await GlobalCareerSavedJob.find({ userId: req.auth.userId }).sort({ createdAt: -1 }).limit(200).lean();
    return res.json({ success: true, jobs: jobs.map((job) => ({
      id: job.joobleId,
      title: job.title,
      location: job.location,
      snippet: job.snippet,
      salary: job.salary,
      employmentType: job.employmentType,
      source: job.source,
      link: job.link,
      company: job.company,
      updated: job.updated,
      country: job.country,
      countryName: job.countryName,
    })) });
  } catch {
    return res.status(500).json({ success: false, message: "Saved jobs could not be loaded." });
  }
});

router.post("/saved", requireAuth, accountLimiter, async (req, res) => {
  const job = normalizeSavedJob(req.body || {});
  if (!job) return res.status(400).json({ success: false, message: "The job details are invalid or the original Jooble link is unavailable." });
  try {
    const saved = await GlobalCareerSavedJob.findOneAndUpdate(
      { userId: req.auth.userId, joobleId: job.id, country: job.country },
      { $setOnInsert: {
        userId: req.auth.userId,
        joobleId: job.id,
        country: job.country,
        countryName: job.countryName,
        title: job.title,
        company: job.company,
        location: job.location,
        salary: job.salary,
        employmentType: job.employmentType,
        snippet: job.snippet,
        source: job.source,
        link: job.link,
        updated: job.updated,
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    return res.status(201).json({ success: true, job: {
      id: saved.joobleId,
      title: saved.title,
      location: saved.location,
      snippet: saved.snippet,
      salary: saved.salary,
      employmentType: saved.employmentType,
      source: saved.source,
      link: saved.link,
      company: saved.company,
      updated: saved.updated,
      country: saved.country,
      countryName: saved.countryName,
    } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "This job is already saved." });
    return res.status(500).json({ success: false, message: "This job could not be saved." });
  }
});

router.delete("/saved/:country/:id", requireAuth, accountLimiter, async (req, res) => {
  const country = String(req.params.country || "").toUpperCase();
  const id = String(req.params.id || "");
  if (!supportedCountries.includes(country) || !/^\d{1,24}$/.test(id)) return res.status(400).json({ success: false, message: "Invalid saved job reference." });
  try {
    await GlobalCareerSavedJob.deleteOne({ userId: req.auth.userId, country, joobleId: id });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, message: "The saved job could not be removed." });
  }
});

router.get("/alerts", requireAuth, accountLimiter, async (req, res) => {
  try {
    const alerts = await GlobalCareerAlert.find({ userId: req.auth.userId }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, alerts });
  } catch {
    return res.status(500).json({ success: false, message: "Job alerts could not be loaded." });
  }
});

router.post("/alerts", requireAuth, accountLimiter, async (req, res) => {
  const keywords = String(req.body?.keywords || "").trim();
  const country = String(req.body?.country || "").trim().toUpperCase();
  const city = String(req.body?.city || "").trim();
  const category = String(req.body?.category || "").trim();
  const config = getCountryConfig(country);
  if (!keywords || keywords.length > 160 || !config || city.length > 120 || (category && !supportedCategories.includes(category))) {
    return res.status(400).json({ success: false, message: "Enter valid search criteria for this alert." });
  }
  try {
    const alert = await GlobalCareerAlert.create({ userId: req.auth.userId, keywords, country, countryName: config.name, city, category });
    return res.status(201).json({ success: true, alert });
  } catch {
    return res.status(500).json({ success: false, message: "The alert could not be saved." });
  }
});

router.delete("/alerts/:id", requireAuth, accountLimiter, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid alert." });
  try {
    await GlobalCareerAlert.deleteOne({ _id: req.params.id, userId: req.auth.userId });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, message: "The alert could not be removed." });
  }
});

router.get("/preferences", requireAuth, accountLimiter, async (req, res) => {
  try {
    const preferences = await GlobalCareerPreference.findOne({ userId: req.auth.userId }).lean();
    return res.json({
      success: true,
      preferences: preferences || { preferredCountries: [], preferredCategories: [], recentSearches: [] },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Career preferences could not be loaded." });
  }
});

router.put("/preferences", requireAuth, accountLimiter, async (req, res) => {
  const preferredCountries = Array.isArray(req.body?.preferredCountries) ? [...new Set(req.body.preferredCountries.map((value) => String(value).toUpperCase()))] : null;
  const preferredCategories = Array.isArray(req.body?.preferredCategories) ? [...new Set(req.body.preferredCategories.map((value) => String(value)))] : null;
  if (!preferredCountries || preferredCountries.length > 10 || preferredCountries.some((code) => !supportedCountries.includes(code))) {
    return res.status(400).json({ success: false, message: "Choose up to 10 supported preferred countries." });
  }
  if (!preferredCategories || preferredCategories.length > 8 || preferredCategories.some((category) => !supportedCategories.includes(category))) {
    return res.status(400).json({ success: false, message: "Choose up to 8 supported preferred categories." });
  }
  try {
    const preferences = await GlobalCareerPreference.findOneAndUpdate(
      { userId: req.auth.userId },
      { $set: { preferredCountries, preferredCategories }, $setOnInsert: { userId: req.auth.userId } },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    return res.json({ success: true, preferences });
  } catch {
    return res.status(500).json({ success: false, message: "Career preferences could not be saved." });
  }
});

module.exports = router;
