
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");

const app = express();

// ======================================================
// ENVIRONMENT CONFIGURATION
// ======================================================

const PORT = process.env.PORT || 3000;

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

const isProduction = process.env.NODE_ENV === "production";

// ======================================================
// CORS CONFIGURATION
// ======================================================

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
    ],
    optionsSuccessStatus: 204,
  })
);

// ======================================================
// SECURITY HEADERS - HELMET
// ======================================================

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],

        scriptSrc: ["'self'"],

        styleSrc: ["'self'", "'unsafe-inline'"],

        imgSrc: [
          "'self'",
          "data:",
          "https:",
        ],

        fontSrc: [
          "'self'",
          "data:",
          "https:",
        ],

        connectSrc: [
          "'self'",
          FRONTEND_URL,
          "https://generativelanguage.googleapis.com",
        ],

        objectSrc: ["'none'"],

        frameAncestors: ["'none'"],

        baseUri: ["'self'"],

        formAction: ["'self'"],

        ...(isProduction
          ? { upgradeInsecureRequests: [] }
          : {}),
      },
    },

    frameguard: {
      action: "deny",
    },

    noSniff: true,

    referrerPolicy: {
      policy: "strict-origin-when-cross-origin",
    },

    hidePoweredBy: true,
  })
);

// ======================================================
// REQUEST BODY LIMIT
// ======================================================

app.use(
  express.json({
    limit: "100kb",
  })
);

app.use(
  express.urlencoded({
    extended: false,
    limit: "100kb",
  })
);

// ======================================================
// COOKIE PARSER
// ======================================================

app.use(cookieParser());

// ======================================================
// GENERAL RESPONSE HEADERS
// ======================================================

app.use((req, res, next) => {
  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  res.setHeader(
    "X-Frame-Options",
    "DENY"
  );

  res.setHeader(
    "Referrer-Policy",
    "strict-origin-when-cross-origin"
  );

  next();
});

// ======================================================
// ROUTES
// ======================================================

const authRoutes = require("./routes/authRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const profileRoutes = require("./routes/profileRoutes");
const savingRoutes = require("./routes/savingRoutes");
const aiRoutes = require("./routes/aiRoutes");

// Authentication
app.use("/api/auth", authRoutes);

// Transactions
app.use("/api/transactions", transactionRoutes);

// Dashboard
app.use("/api/dashboard", dashboardRoutes);

// Profile
app.use("/api/profile", profileRoutes);

// Savings
app.use("/api/savings", savingRoutes);

// AI
app.use("/api/ai", aiRoutes);

// ======================================================
// HEALTH CHECK
// ======================================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Sakuin API is running",
  });
});

// ======================================================
// NOT FOUND HANDLER
// ======================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint tidak ditemukan",
  });
});

// ======================================================
// GLOBAL ERROR HANDLER
// ======================================================

app.use((err, req, res, next) => {
  console.error("SERVER ERROR:", err.message);

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Ukuran data yang dikirim terlalu besar",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Terjadi kesalahan pada server",
  });
});

// ======================================================
// START SERVER
// ======================================================

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Sakuin API berjalan pada port ${PORT}`);
  });
}

// ======================================================
// EXPORT APP
// ======================================================

module.exports = app;
