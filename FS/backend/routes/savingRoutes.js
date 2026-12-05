const express = require("express");
const router = express.Router();

// ========================================
// IMPORT AUTHENTICATION MIDDLEWARE
// ========================================

const authMiddleware = require("../middleware/authMiddleware");

// ========================================
// IMPORT SAVING CONTROLLER
// ========================================

const {
  getDreamGoals,
  createDreamGoal,
  updateDreamGoal,
  deleteDreamGoal,
  markAchieved,
  togglePause,
} = require("../controller/savingController");

// ========================================
// AUTHENTICATION
// Semua endpoint tujuan impian wajib login.
// ========================================

router.use(authMiddleware);

// ========================================
// GET ALL DREAM GOALS
// ========================================

router.get("/", getDreamGoals);

// ========================================
// CREATE DREAM GOAL
// ========================================

router.post("/", createDreamGoal);

// ========================================
// UPDATE DREAM GOAL
// ========================================

router.put("/:id", updateDreamGoal);

// ========================================
// DELETE DREAM GOAL
// ========================================

router.delete("/:id", deleteDreamGoal);

// ========================================
// MARK DREAM GOAL AS ACHIEVED
// ========================================

router.patch("/:id/achieve", markAchieved);

// ========================================
// TOGGLE PAUSE DREAM GOAL
// ========================================

router.patch("/:id/pause", togglePause);

// ========================================
// EXPORT ROUTER
// ========================================

module.exports = router;
