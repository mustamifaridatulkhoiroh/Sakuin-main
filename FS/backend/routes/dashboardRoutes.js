
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const {
  getDashboardSummary,
} = require("../controller/dashboardController");

// GET /api/dashboard
router.get("/", authMiddleware, getDashboardSummary);

module.exports = router;
