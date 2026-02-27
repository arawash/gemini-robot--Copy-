require("dotenv").config();

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const apiRoutes = require("./routes/api");
const databaseClient = require("./databaseClient");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(morgan("tiny"));

app.get("/health", async (req, res) => {
  const dbHealthy = await databaseClient.healthCheck();
  res.json({
    success: true,
    data: {
      status: "ok",
      service: "Gemini Robot",
      version: "3.0.0-AI-DRIVEN",
      database_connected: dbHealthy,
      timestamp: new Date().toISOString(),
      architecture: "AI-Agent (Gemini as Decision Engine)",
    },
  });
});

app.get("/api/v1/info", (req, res) => {
  res.json({
    success: true,
    data: {
      service: "Gemini Robot",
      version: "3.0.0-AI-DRIVEN",
      description:
        "AI-driven unified API for text, audio, and image processing",
      architecture:
        "User → Queue → Session → Gemini (Decision) → Action Executor",
      endpoints: {
        process:
          "POST /api/v1/process - Unified endpoint for text, audio, or image",
        sessions_get: "GET /api/v1/sessions/:id - Get session status",
        sessions_confirm:
          "POST /api/v1/sessions/:id/confirm - Confirm/reject inspection",
        status: "GET /api/v1/status/:requestId - Get request status",
        queue_stats: "GET /api/v1/queue/stats - Queue statistics",
      },
      input_types: {
        text: '{ text: "your message here" }',
        audio: '{ audio_base64: "...", mime_type: "audio/webm" }',
        image: '{ image_base64: "...", mime_type: "image/jpeg" }',
      },
    },
  });
});

app.use("/api/v1", apiRoutes);

app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: err.message || "Internal server error",
    },
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Endpoint not found",
      path: req.url,
    },
  });
});

app.listen(PORT, () => {
  console.log("\n" + "=".repeat(60));
  console.log("🤖 Gemini Robot Started (AI-Driven Architecture)");
  console.log(`📡 Port: ${PORT}`);
  console.log("🔄 Queue: Enabled (PQueue)");
  console.log("🧠 AI: Decision Engine (Gemini)");
  console.log("=".repeat(60) + "\n");
});

module.exports = app;
