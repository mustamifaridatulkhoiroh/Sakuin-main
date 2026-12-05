const express = require("express");
const router = express.Router();

// ========================================
// IMPORT AUTHENTICATION MIDDLEWARE
// ========================================

const authMiddleware = require("../middleware/authMiddleware");

// ========================================
// IMPORT PROFILE CONTROLLER
// ========================================

const {
  getProfile,
  updateProfile,
  updatePassword,
} = require("../controller/profileController");

// ========================================
// AUTHENTICATION
// Semua endpoint profil wajib login.
// ========================================

router.use(authMiddleware);

// ========================================
// GET PROFILE
// ========================================

router.get("/", getProfile);

// ========================================
// UPDATE PROFILE
// ========================================

router.put("/", updateProfile);

// ========================================
// UPDATE PASSWORD
// ========================================

router.put("/password", updatePassword);

// ========================================
// EXPORT ROUTER
// ========================================

module.exports = router;
