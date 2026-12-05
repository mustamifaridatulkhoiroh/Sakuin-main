const pool = require("../config/db");
const bcrypt = require("bcryptjs");
const nodemailer = require("nodemailer");
const otpGenerator = require("otp-generator");
const jwt = require("jsonwebtoken");

// ==================================================
// 1. EMAIL CONFIGURATION
// ==================================================

const transporter = nodemailer.createTransport({
  host: process.env.MAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.MAIL_PORT || 587),
  secure: Number(process.env.MAIL_PORT || 587) === 465,
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
  tls: {
    minVersion: "TLSv1.2",
  },
});

// ==================================================
// 2. CONFIGURATION
// ==================================================

const OTP_EXPIRY_MINUTES = 5;
const RESET_VERIFICATION_MINUTES = 10;
const BCRYPT_ROUNDS = 12;

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

const generateOTP = () => {
  return otpGenerator.generate(6, {
    upperCaseAlphabets: false,
    lowerCaseAlphabets: false,
    specialChars: false,
    digits: true,
  });
};

const hashOTP = async (otp) => {
  return bcrypt.hash(otp, BCRYPT_ROUNDS);
};

const verifyOTP = async (otp, hashedOTP) => {
  return bcrypt.compare(otp, hashedOTP);
};

// ==================================================
// 3. VALIDATION HELPERS
// ==================================================

const validateEmail = (email) => {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
};

const validatePassword = (password) => {
  return (
    typeof password === "string" &&
    password.length >= 8 &&
    password.length <= 72
  );
};

const normalizeEmail = (email) => {
  return email.trim().toLowerCase();
};

const validateOTPInput = (otp) => {
  return (
    typeof otp === "string" &&
    /^\d{6}$/.test(otp)
  );
};

const escapeHTML = (value = "") => {
  const entities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return String(value).replace(/[&<>"']/g, (char) => {
    return entities[char];
  });
};

// ==================================================
// 4. SEND OTP EMAIL
// ==================================================

const sendOTPEmail = async (email, otp, type, name = "") => {
  const isReset = type === "reset";

  const safeName = escapeHTML(name);
  const safeOTP = escapeHTML(otp);

  const subject = isReset
    ? "Reset Password Sakuin"
    : "Verifikasi OTP Sakuin";

  const title = isReset
    ? "Reset Password"
    : "Verifikasi Akun Sakuin";

  const message = isReset
    ? "Gunakan kode OTP berikut untuk melanjutkan proses reset password."
    : `Halo ${safeName}, gunakan kode OTP berikut untuk memverifikasi akun Sakuin kamu.`;

  await transporter.sendMail({
    from: {
      name: "Sakuin",
      address: process.env.MAIL_USER,
    },

    to: email,

    subject,

    html: `
      <div style="
        font-family: Arial, sans-serif;
        padding: 24px;
        background: #f8fafc;
        color: #334155;
        max-width: 500px;
        margin: auto;
      ">

        <h2 style="color: #0E4834;">
          ${title}
        </h2>

        <p>${message}</p>

        <div style="
          font-size: 32px;
          font-weight: bold;
          letter-spacing: 8px;
          color: #10B981;
          margin: 24px 0;
        ">
          ${safeOTP}
        </div>

        <p>
          Kode OTP berlaku selama
          <b>${OTP_EXPIRY_MINUTES} menit</b>.
        </p>

        <p style="font-size: 12px; color: #64748b;">
          Jika kamu tidak meminta kode ini,
          abaikan email ini.
        </p>

        <hr style="border: 1px solid #e2e8f0;">

        <p style="font-size: 12px; color: #64748b;">
          Sakuin - Personal Finance Management
        </p>

      </div>
    `,
  });
};

// ==================================================
// 5. REGISTER + SEND OTP
// ==================================================

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 100 ||
      !validateEmail(email) ||
      !validatePassword(password)
    ) {
      return res.status(400).json({
        success: false,
        message: "Nama, email, atau password tidak valid.",
      });
    }

    const normalizedEmail = normalizeEmail(email);
    const cleanName = name.trim();

    const userExist = await pool.query(
      `SELECT id, is_verified
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (
      userExist.rows.length > 0 &&
      userExist.rows[0].is_verified
    ) {
      return res.status(409).json({
        success: false,
        message: "Email sudah terdaftar.",
      });
    }

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_ROUNDS
    );

    const otp = generateOTP();
    const hashedOtp = await hashOTP(otp);

    const otpExpired = new Date(
      Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
    );

    let userId;

    if (userExist.rows.length > 0) {
      const result = await pool.query(
        `UPDATE users
         SET
           name = $1,
           password = $2,
           otp = $3,
           otp_expired_at = $4
         WHERE email = $5
           AND is_verified = false
         RETURNING id`,
        [
          cleanName,
          hashedPassword,
          hashedOtp,
          otpExpired,
          normalizedEmail,
        ]
      );

      if (result.rows.length === 0) {
        return res.status(409).json({
          success: false,
          message: "Registrasi tidak dapat diproses.",
        });
      }

      userId = result.rows[0].id;
    } else {
      const result = await pool.query(
        `INSERT INTO users (
          name,
          email,
          password,
          otp,
          otp_expired_at,
          is_verified
        )
        VALUES ($1, $2, $3, $4, $5, false)
        RETURNING id`,
        [
          cleanName,
          normalizedEmail,
          hashedPassword,
          hashedOtp,
          otpExpired,
        ]
      );

      userId = result.rows[0].id;
    }

    try {
      await sendOTPEmail(
        normalizedEmail,
        otp,
        "register",
        cleanName
      );
    } catch (emailError) {
      // Hapus OTP yang gagal dikirim.
      await pool.query(
        `UPDATE users
         SET otp = NULL, otp_expired_at = NULL
         WHERE id = $1 AND otp = $2`,
        [userId, hashedOtp]
      );

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: "OTP berhasil dikirim. Silakan periksa email kamu.",
      email: normalizedEmail,
    });

  } catch (error) {
    console.error("REGISTER ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registrasi gagal. Silakan coba kembali.",
    });
  }
};

// ==================================================
// 6. VERIFY OTP REGISTER
// ==================================================

const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (
      !validateEmail(email) ||
      !validateOTPInput(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "Email atau format OTP tidak valid.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const user = await pool.query(
      `SELECT
        id,
        otp,
        otp_expired_at,
        is_verified
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (user.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const userData = user.rows[0];

    if (userData.is_verified) {
      return res.status(400).json({
        success: false,
        message: "Akun sudah diverifikasi.",
      });
    }

    if (
      !userData.otp ||
      !userData.otp_expired_at ||
      new Date(userData.otp_expired_at).getTime() <= Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const isMatch = await verifyOTP(
      otp,
      userData.otp
    );

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const result = await pool.query(
      `UPDATE users
       SET
         is_verified = true,
         otp = NULL,
         otp_expired_at = NULL
       WHERE id = $1
         AND is_verified = false
         AND otp = $2
         AND otp_expired_at > NOW()
       RETURNING id`,
      [userData.id, userData.otp]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Email berhasil diverifikasi. Silakan login.",
    });

  } catch (error) {
    console.error("VERIFY OTP ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat verifikasi OTP.",
    });
  }
};

// ==================================================
// 7. LOGIN
// ==================================================

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validasi input
    if (
      !validateEmail(email) ||
      typeof password !== "string" ||
      password.length === 0 ||
      password.length > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Email atau password tidak valid.",
      });
    }

    // Validasi JWT Secret
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret || jwtSecret.length < 32) {
      console.error("JWT_SECRET configuration is invalid");

      return res.status(500).json({
        success: false,
        message: "Konfigurasi autentikasi server bermasalah.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    // Ambil data pengguna dari database
    const result = await pool.query(
      `SELECT
        id,
        name,
        email,
        password,
        is_verified
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Email atau password salah.",
      });
    }

    const userData = result.rows[0];

    // Periksa status verifikasi akun
    if (!userData.is_verified) {
      return res.status(403).json({
        success: false,
        message: "Silakan verifikasi email terlebih dahulu.",
      });
    }

    // Verifikasi password
    const validPassword = await bcrypt.compare(
      password,
      userData.password
    );

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: "Email atau password salah.",
      });
    }

    // Buat JWT
    const token = jwt.sign(
      {
        id: userData.id,
        email: userData.email,
      },
      jwtSecret,
      {
        expiresIn: "7d",
        algorithm: "HS256",
      }
    );

    // Simpan JWT ke HttpOnly Cookie
    res.cookie(
      "token",
      token,
      getCookieOptions()
    );

    // Kirim respons login tanpa mengekspos JWT
    return res.status(200).json({
      success: true,
      message: "Login berhasil.",
      user: {
        id: userData.id,
        name: userData.name,
        email: userData.email,
      },
    });

  } catch (error) {
    console.error("LOGIN ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat login.",
    });
  }
};

// ==================================================
// 8. SEND OTP RESET PASSWORD
// ==================================================

const sendResetOtp = async (req, res) => {
  try {
    const { email } = req.body;

    if (!validateEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Format email tidak valid.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const user = await pool.query(
      `SELECT id, name, is_verified
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    // Respons dibuat sama agar tidak mengungkap
    // apakah suatu email terdaftar.
    if (
      user.rows.length === 0 ||
      !user.rows[0].is_verified
    ) {
      return res.status(200).json({
        success: true,
        message: "Jika email terdaftar, instruksi reset password akan dikirim.",
      });
    }

    const userData = user.rows[0];

    const otp = generateOTP();
    const hashedOtp = await hashOTP(otp);

    const otpExpired = new Date(
      Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
    );

    await pool.query(
      `UPDATE users
       SET
         reset_otp = $1,
         reset_otp_expired_at = $2,
         reset_otp_verified_at = NULL
       WHERE id = $3`,
      [
        hashedOtp,
        otpExpired,
        userData.id,
      ]
    );

    try {
      await sendOTPEmail(
        normalizedEmail,
        otp,
        "reset",
        userData.name
      );
    } catch (emailError) {
      await pool.query(
        `UPDATE users
         SET
           reset_otp = NULL,
           reset_otp_expired_at = NULL,
           reset_otp_verified_at = NULL
         WHERE id = $1 AND reset_otp = $2`,
        [userData.id, hashedOtp]
      );

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: "Jika email terdaftar, instruksi reset password akan dikirim.",
    });

  } catch (error) {
    console.error("SEND RESET OTP ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Gagal memproses permintaan reset password.",
    });
  }
};

// ==================================================
// 9. VERIFY OTP RESET PASSWORD
// ==================================================

const verifyResetOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (
      !validateEmail(email) ||
      !validateOTPInput(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "Email atau format OTP tidak valid.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const user = await pool.query(
      `SELECT
        id,
        reset_otp,
        reset_otp_expired_at
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (user.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const userData = user.rows[0];

    if (
      !userData.reset_otp ||
      !userData.reset_otp_expired_at ||
      new Date(userData.reset_otp_expired_at).getTime() <= Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const isMatch = await verifyOTP(
      otp,
      userData.reset_otp
    );

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    const result = await pool.query(
      `UPDATE users
       SET reset_otp_verified_at = NOW()
       WHERE id = $1
         AND reset_otp = $2
         AND reset_otp_expired_at > NOW()
       RETURNING id`,
      [
        userData.id,
        userData.reset_otp,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP tidak valid atau sudah kedaluwarsa.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "OTP valid. Silakan buat password baru.",
    });

  } catch (error) {
    console.error("VERIFY RESET OTP ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat verifikasi OTP.",
    });
  }
};

// ==================================================
// 10. RESET PASSWORD
// ==================================================

const resetPassword = async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    if (
      !validateEmail(email) ||
      !validatePassword(newPassword)
    ) {
      return res.status(400).json({
        success: false,
        message: "Email atau password baru tidak valid.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const user = await pool.query(
      `SELECT id
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (user.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Permintaan reset password tidak valid.",
      });
    }

    const hashedPassword = await bcrypt.hash(
      newPassword,
      BCRYPT_ROUNDS
    );

    // Verifikasi OTP hanya berlaku selama 10 menit.
    // UPDATE ini sekaligus menghapus status verifikasi
    // sehingga tidak dapat digunakan kembali.
    const result = await pool.query(
      `UPDATE users
       SET
         password = $1,
         reset_otp = NULL,
         reset_otp_expired_at = NULL,
         reset_otp_verified_at = NULL
       WHERE id = $2
         AND reset_otp IS NOT NULL
         AND reset_otp_expired_at > NOW()
         AND reset_otp_verified_at IS NOT NULL
         AND reset_otp_verified_at >
             NOW() - INTERVAL '10 minutes'
       RETURNING id`,
      [
        hashedPassword,
        user.rows[0].id,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "Verifikasi OTP tidak berlaku. Silakan ulangi proses reset password.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password berhasil diperbarui. Silakan login kembali.",
    });

  } catch (error) {
    console.error("RESET PASSWORD ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat reset password.",
    });
  }
};

// ==================================================
// 11. LOGOUT
// ==================================================

const logout = (req, res) => {
  res.clearCookie("token", getCookieOptions());

  return res.status(200).json({
    success: true,
    message: "Logout berhasil.",
  });
};

// ==================================================
// 12. GET CURRENT USER
// ==================================================

const getMe = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid.",
      });
    }

    const result = await pool.query(
      `SELECT id, name, email
       FROM users
       WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });

  } catch (error) {
    console.error("GET ME ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Gagal mengambil informasi pengguna.",
    });
  }
};

// ==================================================
// 13. EXPORT
// ==================================================

module.exports = {
  register,
  verifyOtp,
  login,
  sendResetOtp,
  verifyResetOtp,
  resetPassword,
  logout,
  getMe,
};
