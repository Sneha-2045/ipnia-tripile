const express = require("express");
const { requireAdmin } = require("../middleware/requireAuth");
const { integrationStatus } = require("../config/integrationStatus");
const { databaseStatus } = require("../config/database");

const router = express.Router();
router.get("/integrations", requireAdmin, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ success: true, database: databaseStatus(), integrations: integrationStatus() });
});
module.exports = router;
