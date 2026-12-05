
const pool = require("../config/db");
const bcrypt = require("bcryptjs");

// ==================================================
// GET PROFILE
// GET /api/profile
// ==================================================

const getProfile = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid"
      });
    }

    const result = await pool.query(
      `
      SELECT
        id,
        name,
        email,
        phone
      FROM users
      WHERE id = $1
      `,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Profil pengguna tidak ditemukan"
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error("GET PROFILE ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Gagal mengambil profil pengguna"
    });
  }
};

// ==================================================
// UPDATE PROFILE
// PUT /api/profile
// ==================================================


const updateProfile = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { name, email, phone } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid"
      });
    }

    const cleanName = typeof name === "string" ? name.trim() : "";
    const cleanEmail = typeof email === "string"
      ? email.trim().toLowerCase()
      : "";

    const cleanPhone =
      typeof phone !== "string" || phone.trim() === ""
        ? null
        : phone.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Nama harus terdiri dari 2 sampai 100 karakter"
      });
    }

    if (
      cleanEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Format email tidak valid"
      });
    }

    if (
      phone !== undefined &&
      phone !== null &&
      typeof phone !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Nomor telepon tidak valid"
      });
    }

    if (cleanPhone && cleanPhone.length > 20) {
      return res.status(400).json({
        success: false,
        message: "Nomor telepon maksimal 20 karakter"
      });
    }

    const emailCheck = await pool.query(
      `
      SELECT id
      FROM users
      WHERE LOWER(email) = $1
        AND id <> $2
      LIMIT 1
      `,
      [cleanEmail, userId]
    );

    if (emailCheck.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Email sudah digunakan oleh pengguna lain"
      });
    }

    const result = await pool.query(
      `
      UPDATE users
      SET name = $1, email = $2, phone = $3
      WHERE id = $4
      RETURNING id, name, email, phone
      `,
      [cleanName, cleanEmail, cleanPhone, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profil berhasil diperbarui",
      data: result.rows[0]
    });

  } catch (error) {
    console.error("UPDATE PROFILE ERROR:", error.message);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Email sudah digunakan oleh pengguna lain"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Gagal memperbarui profil"
    });
  }
};


const updatePassword = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { oldPassword, newPassword } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid"
      });
    }

    if (
      typeof oldPassword !== "string" ||
      typeof newPassword !== "string" ||
      !oldPassword ||
      !newPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Password lama dan password baru wajib diisi"
      });
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      return res.status(400).json({
        success: false,
        message: "Password baru harus terdiri dari 8 sampai 72 karakter"
      });
    }

    const userResult = await pool.query(
      `SELECT password FROM users WHERE id = $1`,
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan"
      });
    }

    const currentPassword = userResult.rows[0].password;

    const passwordMatch = await bcrypt.compare(
      oldPassword,
      currentPassword
    );

    if (!passwordMatch) {
      return res.status(400).json({
        success: false,
        message: "Password lama salah"
      });
    }

    const samePassword = await bcrypt.compare(
      newPassword,
      currentPassword
    );

    if (samePassword) {
      return res.status(400).json({
        success: false,
        message: "Password baru harus berbeda dari password lama"
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    const updateResult = await pool.query(
      `
      UPDATE users
      SET password = $1
      WHERE id = $2
      RETURNING id
      `,
      [hashedPassword, userId]
    );

    if (updateResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Gagal memperbarui password pengguna"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password berhasil diperbarui"
    });

  } catch (error) {
    console.error("UPDATE PASSWORD ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Gagal memperbarui password"
    });
  }
};

// ==================================================
// EXPORT
// ==================================================

module.exports = {
  getProfile,
  updateProfile,
  updatePassword
};
