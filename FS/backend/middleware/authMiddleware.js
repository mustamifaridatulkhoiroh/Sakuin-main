const jwt = require("jsonwebtoken");

// ======================================================
// AUTHENTICATION MIDDLEWARE
// ======================================================

const authMiddleware = (req, res, next) => {
  try {
    // Pastikan JWT_SECRET tersedia dan valid
    const jwtSecret = process.env.JWT_SECRET;

    if (
      typeof jwtSecret !== "string" ||
      jwtSecret.length < 32
    ) {
      console.error("JWT configuration is invalid");

      return res.status(500).json({
        success: false,
        message: "Konfigurasi autentikasi server bermasalah"
      });
    }

    // Ambil token dari HttpOnly Cookie
    const token = req.cookies?.token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Silakan login terlebih dahulu"
      });
    }

    // Verifikasi JWT dengan algoritma HS256
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: ["HS256"]
    });

    // Pastikan payload JWT berbentuk object
    // dan memiliki ID pengguna
    if (
      !decoded ||
      typeof decoded !== "object" ||
      decoded.id === undefined ||
      decoded.id === null ||
      String(decoded.id).trim() === ""
    ) {
      return res.status(401).json({
        success: false,
        message: "Token autentikasi tidak valid"
      });
    }

    // Simpan identitas pengguna ke request
    req.user = {
      id: decoded.id,
      email:
        typeof decoded.email === "string"
          ? decoded.email
          : undefined
    };

    return next();

  } catch (error) {

    // Token sudah kedaluwarsa
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Sesi login telah berakhir. Silakan login kembali"
      });
    }

    // Token tidak valid atau belum berlaku
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Token autentikasi tidak valid"
      });
    }

    // Kesalahan autentikasi lainnya
    console.error("AUTH MIDDLEWARE ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan autentikasi"
    });
  }
};

module.exports = authMiddleware;
