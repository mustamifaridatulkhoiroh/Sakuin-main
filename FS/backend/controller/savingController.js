
const pool = require("../config/db");

// ======================================================
// HELPER: VALIDASI ID
// ======================================================
const isValidId = (id) => {
  return (
    typeof id === "string" &&
    /^[1-9]\d*$/.test(id) &&
    Number.isSafeInteger(Number(id))
  );
};

// ======================================================
// HELPER: VALIDASI FORMAT TANGGAL
// Format yang diterima: YYYY-MM-DD
// ======================================================
const isValidDate = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  // Pastikan format YYYY-MM-DD
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  // Pastikan tanggal benar-benar ada di kalender
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

// ======================================================
// HELPER: VALIDASI INPUT GOAL
// ======================================================
const validateGoal = (data) => {
  const {
    nama,
    emoji,
    warna,
    target,
    terkumpul,
    deadline,
    catatan,
  } = data;

  // Validasi nama
  if (
    typeof nama !== "string" ||
    nama.trim().length < 2 ||
    nama.trim().length > 100
  ) {
    return "Nama impian harus berupa teks dengan panjang 2-100 karakter";
  }

  // Validasi emoji
  if (
    typeof emoji !== "string" ||
    emoji.trim().length === 0 ||
    emoji.length > 20
  ) {
    return "Emoji tidak valid";
  }

  // Validasi warna
  if (
    typeof warna !== "string" ||
    warna.trim().length === 0 ||
    warna.length > 50
  ) {
    return "Warna tidak valid";
  }

  // Validasi target
  const targetNumber = Number(target);
  const terkumpulNumber = Number(terkumpul);

  if (
    target === undefined ||
    target === null ||
    target === "" ||
    !Number.isFinite(targetNumber) ||
    targetNumber <= 0
  ) {
    return "Target tabungan harus berupa angka lebih dari 0";
  }

  // Validasi jumlah terkumpul
  if (
    terkumpul === undefined ||
    terkumpul === null ||
    terkumpul === "" ||
    !Number.isFinite(terkumpulNumber) ||
    terkumpulNumber < 0
  ) {
    return "Jumlah terkumpul harus berupa angka minimal 0";
  }

  if (terkumpulNumber > targetNumber) {
    return "Jumlah terkumpul tidak boleh melebihi target";
  }

  // Validasi deadline
  if (
    deadline !== undefined &&
    deadline !== null &&
    deadline !== ""
  ) {
    if (!isValidDate(deadline)) {
      return "Tanggal deadline tidak valid. Gunakan format YYYY-MM-DD";
    }
  }

  // Validasi catatan
  if (
    catatan !== undefined &&
    catatan !== null &&
    (typeof catatan !== "string" || catatan.length > 500)
  ) {
    return "Catatan maksimal 500 karakter";
  }

  return null;
};

// ======================================================
// HELPER: ERROR RESPONSE
// ======================================================
const handleError = (res, error, message) => {
  console.error(message, error.message);

  return res.status(500).json({
    success: false,
    message: "Terjadi kesalahan pada server",
  });
};

// ======================================================
// GET ALL DREAM GOALS
// ======================================================
const getDreamGoals = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    const result = await pool.query(
      `SELECT
        id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan,
        created_at,
        tercapai,
        tanggal_tercapai,
        dijeda
      FROM dream_goals
      WHERE user_id = $1
      ORDER BY created_at DESC`,
      [userId]
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    return handleError(res, error, "GET DREAM GOALS ERROR:");
  }
};

// ======================================================
// CREATE DREAM GOAL
// ======================================================
const createDreamGoal = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    const {
      nama,
      emoji,
      warna,
      target,
      terkumpul,
      deadline,
      catatan,
    } = req.body;

    console.log("=== DEBUG CREATE DREAM GOAL ===");
    console.log("Deadline diterima:", deadline);
    console.log("Tipe deadline:", typeof deadline);
    console.log("Hasil isValidDate:", isValidDate(deadline));

    const validationError = validateGoal({
      nama,
      emoji,
      warna,
      target,
      terkumpul: terkumpul === undefined ? 0 : terkumpul,
      deadline,
      catatan,
    });

    console.log("Validation error:", validationError);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const result = await pool.query(
      `INSERT INTO dream_goals (
        user_id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING
        id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan,
        created_at,
        tercapai,
        tanggal_tercapai,
        dijeda`,
      [
        userId,
        nama.trim(),
        emoji.trim(),
        warna.trim(),
        Number(target),
        terkumpul === undefined ? 0 : Number(terkumpul),
        deadline || null,
        catatan?.trim() || null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Impian berhasil ditambahkan",
      data: result.rows[0],
    });
  } catch (error) {
    return handleError(res, error, "CREATE DREAM GOAL ERROR:");
  }
};

// ======================================================
// UPDATE DREAM GOAL
// ======================================================
const updateDreamGoal = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID impian tidak valid",
      });
    }

    const {
      nama,
      emoji,
      warna,
      target,
      terkumpul,
      deadline,
      catatan,
    } = req.body;

    console.log("=== DEBUG UPDATE DREAM GOAL ===");
    console.log("Deadline diterima:", deadline);
    console.log("Tipe deadline:", typeof deadline);
    console.log("Hasil isValidDate:", isValidDate(deadline));

    const validationError = validateGoal({
      nama,
      emoji,
      warna,
      target,
      terkumpul,
      deadline,
      catatan,
    });

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const result = await pool.query(
      `UPDATE dream_goals
      SET
        nama = $1,
        emoji = $2,
        warna = $3,
        target = $4,
        terkumpul = $5,
        deadline = $6,
        catatan = $7
      WHERE
        id = $8
        AND user_id = $9
        AND COALESCE(tercapai, false) = false
      RETURNING
        id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan,
        created_at,
        tercapai,
        tanggal_tercapai,
        dijeda`,
      [
        nama.trim(),
        emoji.trim(),
        warna.trim(),
        Number(target),
        Number(terkumpul),
        deadline || null,
        catatan?.trim() || null,
        id,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Impian tidak ditemukan atau sudah tercapai",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Impian berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (error) {
    return handleError(res, error, "UPDATE DREAM GOAL ERROR:");
  }
};

// ======================================================
// DELETE DREAM GOAL
// ======================================================
const deleteDreamGoal = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID impian tidak valid",
      });
    }

    const result = await pool.query(
      `DELETE FROM dream_goals
      WHERE id = $1 AND user_id = $2
      RETURNING id`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Impian tidak ditemukan",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Impian berhasil dihapus",
    });
  } catch (error) {
    return handleError(res, error, "DELETE DREAM GOAL ERROR:");
  }
};

// ======================================================
// MARK DREAM GOAL AS ACHIEVED
// ======================================================
const markAchieved = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID impian tidak valid",
      });
    }

    const result = await pool.query(
      `UPDATE dream_goals
      SET
        tercapai = true,
        tanggal_tercapai = COALESCE(
          tanggal_tercapai,
          CURRENT_TIMESTAMP
        )
      WHERE
        id = $1
        AND user_id = $2
        AND COALESCE(tercapai, false) = false
        AND terkumpul >= target
      RETURNING
        id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan,
        created_at,
        tercapai,
        tanggal_tercapai,
        dijeda`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Impian belum mencapai target atau sudah ditandai selesai",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Impian berhasil ditandai selesai",
      data: result.rows[0],
    });
  } catch (error) {
    return handleError(res, error, "MARK ACHIEVED ERROR:");
  }
};

// ======================================================
// TOGGLE PAUSE DREAM GOAL
// ======================================================
const togglePause = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;
    const { dijeda } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Sesi pengguna tidak valid",
      });
    }

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID impian tidak valid",
      });
    }

    if (typeof dijeda !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Status dijeda harus berupa boolean",
      });
    }

    const result = await pool.query(
      `UPDATE dream_goals
      SET dijeda = $1
      WHERE
        id = $2
        AND user_id = $3
        AND COALESCE(tercapai, false) = false
      RETURNING
        id,
        nama,
        emoji,
        warna,
        target,
        terkumpul,
        deadline,
        catatan,
        created_at,
        tercapai,
        tanggal_tercapai,
        dijeda`,
      [dijeda, id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Impian tidak ditemukan atau sudah tercapai",
      });
    }

    return res.status(200).json({
      success: true,
      message: dijeda
        ? "Impian berhasil dijeda"
        : "Impian berhasil dilanjutkan",
      data: result.rows[0],
    });
  } catch (error) {
    return handleError(res, error, "TOGGLE PAUSE ERROR:");
  }
};

// ======================================================
// EXPORT
// ======================================================
module.exports = {
  getDreamGoals,
  createDreamGoal,
  updateDreamGoal,
  deleteDreamGoal,
  markAchieved,
  togglePause,
};
