
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  getTransactions,
  getSummary,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} = require("../controller/transactionController");

// Semua endpoint transaksi wajib login
router.use(authMiddleware);

// Ringkasan transaksi
router.get("/summary", getSummary);

// Daftar transaksi
router.get("/", getTransactions);

// Tambah transaksi
router.post("/", createTransaction);

// Ubah transaksi
router.put("/:id", updateTransaction);

// Hapus transaksi
router.delete("/:id", deleteTransaction);

module.exports = router;
