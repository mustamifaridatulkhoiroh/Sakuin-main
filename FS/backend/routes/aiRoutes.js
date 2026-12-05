const express = require("express");
const router = express.Router();

const { GoogleGenAI, Type } = require("@google/genai");
const { rateLimit } = require("express-rate-limit");

const authMiddleware = require("../middleware/authMiddleware");

// ======================================================
// GEMINI CONFIGURATION
// ======================================================

const MODEL = "gemini-3.6-flash";

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (
    !apiKey ||
    typeof apiKey !== "string" ||
    !apiKey.trim()
  ) {
    throw new Error("Gemini API configuration is unavailable");
  }

  return new GoogleGenAI({ apiKey });
};

// ======================================================
// RATE LIMITING
// ======================================================

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Terlalu banyak permintaan AI. Silakan coba beberapa saat lagi.",
  },
});

// ======================================================
// INPUT VALIDATION HELPERS
// ======================================================

const MAX_NUMBER = 1e15;
const MAX_PROMPT_LENGTH = 10000;

const isPlainObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};

const isValidNumber = (value, allowZero = true) => {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return false;
  }

  const number = Number(value);

  return (
    Number.isFinite(number) &&
    Math.abs(number) <= MAX_NUMBER &&
    (allowZero ? number >= 0 : number > 0)
  );
};

const toNumber = (value) => Number(value);

const isValidText = (value, maxLength = 100) => {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= maxLength
  );
};

const sanitizeText = (value, maxLength = 100) => {
  return value.trim().slice(0, maxLength);
};

const isValidPromptLength = (prompt) => {
  return (
    typeof prompt === "string" &&
    prompt.length <= MAX_PROMPT_LENGTH
  );
};

// ======================================================
// ERROR RESPONSE
// ======================================================

const handleAIError = (res, error, label) => {
  // Jangan mencatat prompt, data keuangan, API key,
  // atau respons mentah Gemini ke log.

  console.error(label, error?.name || "UnknownError");

  return res.status(503).json({
    success: false,
    message: "Layanan AI sedang tidak tersedia. Silakan coba kembali.",
  });
};

// ======================================================
// VALIDATE GEMINI RESPONSE
// ======================================================

const generateJSON = async (
  systemInstruction,
  userPrompt,
  responseSchema
) => {
  if (!isValidPromptLength(userPrompt)) {
    throw new Error("AI prompt exceeds allowed length");
  }

  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema,
    },
  });

  const rawText = response.text;

  if (
    typeof rawText !== "string" ||
    !rawText.trim() ||
    rawText.length > MAX_PROMPT_LENGTH
  ) {
    throw new Error("Invalid AI response");
  }

  let result;

  try {
    result = JSON.parse(rawText);
  } catch {
    throw new Error("Failed to parse AI response");
  }

  if (!isPlainObject(result)) {
    throw new Error("Invalid AI response structure");
  }

  return result;
};

// ======================================================
// DASHBOARD INSIGHT
// ======================================================

router.post(
  "/dashboard-insight",
  authMiddleware,
  aiLimiter,
  async (req, res) => {
    try {
      const body = req.body || {};

      const {
        netSurplus,
        totalInflow,
        totalOutflow,
        budgetPercentage,
      } = body;

      if (
        !isValidNumber(netSurplus) ||
        !isValidNumber(totalInflow) ||
        !isValidNumber(totalOutflow) ||
        !isValidNumber(budgetPercentage)
      ) {
        return res.status(400).json({
          success: false,
          message: "Data keuangan tidak valid",
        });
      }

      if (Number(budgetPercentage) > 100000) {
        return res.status(400).json({
          success: false,
          message: "Persentase anggaran tidak valid",
        });
      }

      const systemInstruction = `
        Anda adalah asisten keuangan pribadi.
        Berikan analisis keuangan berdasarkan data yang diberikan.
        Gunakan bahasa Indonesia yang jelas dan mudah dipahami.
        Jangan membuat angka atau informasi yang tidak tersedia.
        Berikan saran yang realistis.
      `;

      const userPrompt = `
        Analisis kondisi keuangan berikut:

        Sisa saldo: ${toNumber(netSurplus)}
        Total pemasukan: ${toNumber(totalInflow)}
        Total pengeluaran: ${toNumber(totalOutflow)}
        Persentase anggaran: ${toNumber(budgetPercentage)}%

        Berikan headline dan insight singkat.
      `;

      const schema = {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          insight: { type: Type.STRING },
        },
        required: ["headline", "insight"],
      };

      const result = await generateJSON(
        systemInstruction,
        userPrompt,
        schema
      );

      if (
        !isValidText(result.headline, 300) ||
        !isValidText(result.insight, 1500)
      ) {
        throw new Error("Invalid dashboard insight response");
      }

      return res.status(200).json({
        success: true,
        data: {
          headline: result.headline.trim(),
          insight: result.insight.trim(),
        },
      });
    } catch (error) {
      return handleAIError(res, error, "DASHBOARD AI ERROR:");
    }
  }
);

// ======================================================
// SAVINGS INSIGHT
// ======================================================

router.post(
  "/savings-insight",
  authMiddleware,
  aiLimiter,
  async (req, res) => {
    try {
      const body = req.body || {};

      const {
        totalGoalAktif,
        totalTarget,
        totalTerkumpul,
        progressKeseluruhan,
        goalTercapai,
        goals,
      } = body;

      if (
        !isValidNumber(totalGoalAktif) ||
        !isValidNumber(totalTarget) ||
        !isValidNumber(totalTerkumpul) ||
        !isValidNumber(progressKeseluruhan) ||
        !isValidNumber(goalTercapai)
      ) {
        return res.status(400).json({
          success: false,
          message: "Data tabungan tidak valid",
        });
      }

      if (!Array.isArray(goals) || goals.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Daftar target tabungan tidak valid",
        });
      }

      const cleanGoals = [];

      for (const goal of goals) {
        if (
          !isPlainObject(goal) ||
          !isValidText(goal.nama, 100) ||
          !isValidNumber(goal.target) ||
          !isValidNumber(goal.terkumpul)
        ) {
          return res.status(400).json({
            success: false,
            message: "Terdapat data target tabungan yang tidak valid",
          });
        }

        cleanGoals.push({
          nama: sanitizeText(goal.nama, 100),
          target: toNumber(goal.target),
          terkumpul: toNumber(goal.terkumpul),
        });
      }

      const savingsData = {
        totalGoalAktif: toNumber(totalGoalAktif),
        totalTarget: toNumber(totalTarget),
        totalTerkumpul: toNumber(totalTerkumpul),
        progressKeseluruhan: toNumber(progressKeseluruhan),
        goalTercapai: toNumber(goalTercapai),
        goals: cleanGoals,
      };

      const systemInstruction = `
        Anda adalah asisten perencanaan tabungan pribadi.
        Analisis perkembangan tabungan berdasarkan data.
        Gunakan bahasa Indonesia yang jelas.
        Berikan saran realistis dan jangan mengarang angka.
      `;

      const userPrompt = `
        Analisis perkembangan tabungan berikut:
        ${JSON.stringify(savingsData)}

        Berikan headline, highlights, dan suggestion.
      `;

      const schema = {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          highlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestion: { type: Type.STRING },
        },
        required: ["headline", "highlights", "suggestion"],
      };

      const result = await generateJSON(
        systemInstruction,
        userPrompt,
        schema
      );

      if (
        !isValidText(result.headline, 300) ||
        !isValidText(result.suggestion, 1500) ||
        !Array.isArray(result.highlights) ||
        result.highlights.length > 10 ||
        !result.highlights.every((item) => isValidText(item, 500))
      ) {
        throw new Error("Invalid savings insight response");
      }

      return res.status(200).json({
        success: true,
        data: {
          headline: result.headline.trim(),
          highlights: result.highlights.map((item) => item.trim()),
          suggestion: result.suggestion.trim(),
        },
      });
    } catch (error) {
      return handleAIError(res, error, "SAVINGS AI ERROR:");
    }
  }
);

// ======================================================
// TRANSACTION INSIGHT
// ======================================================

router.post(
  "/transaction-insight",
  authMiddleware,
  aiLimiter,
  async (req, res) => {
    try {
      const body = req.body || {};

      const {
        totalInflow,
        totalOutflow,
        monthlyLimit,
        topCategory,
      } = body;

      if (
        !isValidNumber(totalInflow) ||
        !isValidNumber(totalOutflow) ||
        !isValidNumber(monthlyLimit)
      ) {
        return res.status(400).json({
          success: false,
          message: "Data transaksi tidak valid",
        });
      }

      if (
        topCategory !== null &&
        topCategory !== undefined &&
        !isValidText(topCategory, 100)
      ) {
        return res.status(400).json({
          success: false,
          message: "Kategori transaksi tidak valid",
        });
      }

      const cleanCategory = topCategory
        ? sanitizeText(topCategory, 100)
        : "Tidak tersedia";

      const systemInstruction = `
        Anda adalah asisten analisis transaksi keuangan.
        Analisis pemasukan dan pengeluaran.
        Gunakan bahasa Indonesia yang mudah dipahami.
        Berikan saran pengelolaan keuangan yang realistis.
      `;

      const userPrompt = `
        Analisis transaksi berikut:

        Total pemasukan: ${toNumber(totalInflow)}
        Total pengeluaran: ${toNumber(totalOutflow)}
        Batas pengeluaran bulanan: ${toNumber(monthlyLimit)}
        Kategori teratas: ${cleanCategory}

        Berikan headline dan insight singkat.
      `;

      const schema = {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          insight: { type: Type.STRING },
        },
        required: ["headline", "insight"],
      };

      const result = await generateJSON(
        systemInstruction,
        userPrompt,
        schema
      );

      if (
        !isValidText(result.headline, 300) ||
        !isValidText(result.insight, 1500)
      ) {
        throw new Error("Invalid transaction insight response");
      }

      return res.status(200).json({
        success: true,
        data: {
          headline: result.headline.trim(),
          insight: result.insight.trim(),
        },
      });
    } catch (error) {
      return handleAIError(res, error, "TRANSACTION AI ERROR:");
    }
  }
);

// ======================================================
// PREDICT TRANSACTION CATEGORY
// ======================================================

router.post(
  "/predict",
  authMiddleware,
  aiLimiter,
  async (req, res) => {
    try {
      const body = req.body || {};

      const {
        date,
        amount_rupiah,
        transaction_type,
      } = body;

      if (
        !isValidText(date, 30) ||
        !isValidNumber(amount_rupiah, false) ||
        !isValidText(transaction_type, 20)
      ) {
        return res.status(400).json({
          success: false,
          message: "Data prediksi transaksi tidak valid",
        });
      }

      const allowedTypes = ["income", "expense"];
      const cleanType = transaction_type.trim().toLowerCase();

      if (!allowedTypes.includes(cleanType)) {
        return res.status(400).json({
          success: false,
          message: "Jenis transaksi tidak valid",
        });
      }

      const parsedDate = new Date(date);

      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Tanggal transaksi tidak valid",
        });
      }

      const amount = toNumber(amount_rupiah);

      const systemInstruction = `
        Anda adalah asisten klasifikasi kategori transaksi keuangan.
        Pilih satu kategori yang paling sesuai.
        Jangan membuat informasi transaksi yang tidak diberikan.
        Gunakan kategori yang telah ditentukan.
      `;

      const userPrompt = `
        Klasifikasikan transaksi berikut:

        Tanggal: ${sanitizeText(date, 30)}
        Jumlah: ${amount}
        Jenis transaksi: ${cleanType}

        Pilih salah satu kategori:

        Food, Entertainment, Transportation, Shopping,
        Salary, Health, Education, Utilities, Rent,
        Bills, Others.

        Berikan kategori dan confidence.
      `;

      const schema = {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
        },
        required: ["category", "confidence"],
      };

      const result = await generateJSON(
        systemInstruction,
        userPrompt,
        schema
      );

      const allowedCategories = [
        "Food",
        "Entertainment",
        "Transportation",
        "Shopping",
        "Salary",
        "Health",
        "Education",
        "Utilities",
        "Rent",
        "Bills",
        "Others",
      ];

      if (
        !allowedCategories.includes(result.category) ||
        !Number.isFinite(result.confidence) ||
        result.confidence < 0 ||
        result.confidence > 1
      ) {
        throw new Error("Invalid prediction result");
      }

      return res.status(200).json({
        success: true,
        data: {
          category: result.category,
          confidence: result.confidence,
        },
      });
    } catch (error) {
      return handleAIError(res, error, "PREDICTION AI ERROR:");
    }
  }
);

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;
