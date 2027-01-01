const express = require("express");
const rateLimit = require("express-rate-limit");
const { requireAdmin } = require("../middleware/requireAuth");
const controller = require("../controllers/blogController");

const router = express.Router();
const publicLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });
const adminLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

router.get("/sitemap.xml", publicLimiter, controller.sitemap);
router.get("/", publicLimiter, controller.listPublished);
router.get("/admin/dashboard", requireAdmin, controller.dashboard);
router.get("/admin/connectivity", requireAdmin, controller.connectivity);
router.get("/admin/posts", requireAdmin, controller.adminPosts);
router.get("/admin/logs", requireAdmin, controller.logs);
router.patch("/admin/automation", requireAdmin, adminLimiter, controller.updateAutomation);
router.patch("/admin/topics", requireAdmin, adminLimiter, controller.updateTopics);
router.post("/admin/generate", requireAdmin, adminLimiter, controller.generate);
router.patch("/admin/posts/:id", requireAdmin, adminLimiter, controller.updatePost);
router.patch("/admin/posts/:id/status", requireAdmin, adminLimiter, controller.setPostStatus);
router.delete("/admin/posts/:id", requireAdmin, adminLimiter, controller.deletePost);
router.get("/:slug", publicLimiter, controller.getPublished);

module.exports = router;
