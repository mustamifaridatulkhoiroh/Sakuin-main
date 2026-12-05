const express = require("express");
const rateLimit = require("express-rate-limit");

const router = express.Router();

// Import controller
const {
  register,
  verifyOtp,
  login,
  sendResetOtp,
  verifyResetOtp,
  resetPassword,
  logout,
  getMe
} = require("../controller/authController");

// Import authentication middleware
const authMiddleware = require("../middleware/authMiddleware");

// ========================================
// RATE LIMITER CONFIGURATION
// ========================================

const createLimiter = (maxRequests, windowMinutes, message) => {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message
    }
  });
};

// Maksimal 5 pendaftaran dalam 15 menit
const registerLimiter = createLimiter(
  5,
  15,
  "Terlalu banyak percobaan pendaftaran. Silakan coba kembali nanti."
);

// Maksimal 5 percobaan verifikasi OTP dalam 15 menit
const verifyOtpLimiter = createLimiter(
  5,
  15,
  "Terlalu banyak percobaan verifikasi OTP. Silakan coba kembali nanti."
);

// Maksimal 10 percobaan login dalam 15 menit
const loginLimiter = createLimiter(
  10,
  15,
  "Terlalu banyak percobaan login. Silakan coba kembali nanti."
);

// Maksimal 3 permintaan OTP reset password dalam 15 menit
const forgotPasswordLimiter = createLimiter(
  3,
  15,
  "Terlalu banyak permintaan OTP reset password. Silakan coba kembali nanti."
);

// Maksimal 5 percobaan verifikasi OTP reset dalam 15 menit
const verifyResetOtpLimiter = createLimiter(
  5,
  15,
  "Terlalu banyak percobaan verifikasi OTP reset password."
);

// Maksimal 5 percobaan reset password dalam 15 menit
const resetPasswordLimiter = createLimiter(
  5,
  15,
  "Terlalu banyak percobaan reset password. Silakan coba kembali nanti."
);

// ========================================
// REGISTER
// ========================================
router.post(
  "/register",
  registerLimiter,
  register
);

// ========================================
// VERIFY OTP REGISTER
// ========================================
router.post(
  "/verify-otp",
  verifyOtpLimiter,
  verifyOtp
);

// ========================================
// LOGIN
// ========================================
router.post(
  "/login",
  loginLimiter,
  login
);

// ========================================
// CHECK LOGIN SESSION
// ========================================
router.get(
  "/me",
  authMiddleware,
  getMe
);

// ========================================
// LOGOUT
// ========================================
router.post(
  "/logout",
  logout
);

// ========================================
// FORGOT PASSWORD
// ========================================
router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  sendResetOtp
);

// ========================================
// VERIFY RESET OTP
// ========================================
router.post(
  "/verify-reset-otp",
  verifyResetOtpLimiter,
  verifyResetOtp
);

// ========================================
// RESET PASSWORD
// ========================================
router.post(
  "/reset-password",
  resetPasswordLimiter,
  resetPassword
);

module.exports = router;
