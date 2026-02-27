const request = require("supertest");
const express = require("express");

jest.mock("../core/geminiClient", () => ({
  processAudio: jest.fn(),
  processText: jest.fn(),
  processImage: jest.fn(),
}));

jest.mock("../core/actionExecutor", () => ({
  execute: jest.fn(),
  confirmInspection: jest.fn(),
}));

jest.mock("../queue/requestQueue", () => ({
  add: jest.fn((id, fn) => fn()),
  getStatus: jest.fn(),
  getQueueSize: jest.fn(() => 0),
  getActiveCount: jest.fn(() => 0),
}));

const apiRoutes = require("../routes/api");
const geminiClient = require("../core/geminiClient");
const actionExecutor = require("../core/actionExecutor");

const app = express();
app.use(express.json());
app.use("/api/v1", apiRoutes);

describe("API Routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/v1/process", () => {
    it("should reject invalid input", async () => {
      const res = await request(app).post("/api/v1/process").send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should process text input", async () => {
      geminiClient.processText.mockResolvedValue({
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "test" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      actionExecutor.execute.mockResolvedValue({
        success: true,
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "test" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      const res = await request(app)
        .post("/api/v1/process")
        .send({ text: "Hello world", apiary_id: "1" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.input_type).toBe("text");
      expect(geminiClient.processText).toHaveBeenCalled();
    });

    it("should process audio input", async () => {
      geminiClient.processAudio.mockResolvedValue({
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "audio" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      actionExecutor.execute.mockResolvedValue({
        success: true,
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "audio" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      const res = await request(app).post("/api/v1/process").send({
        audio_base64: "UklGRiQAAAA",
        mime_type: "audio/webm",
        apiary_id: "1",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.input_type).toBe("audio");
      expect(geminiClient.processAudio).toHaveBeenCalled();
    });

    it("should process image input", async () => {
      geminiClient.processImage.mockResolvedValue({
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "image" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      actionExecutor.execute.mockResolvedValue({
        success: true,
        intent: "transcribe_and_analyze",
        action: "process_audio",
        data: { result: "image" },
        reply: "Done",
        next_step: "await_confirmation",
      });

      const res = await request(app).post("/api/v1/process").send({
        image_base64: "/9j/4AAQ",
        mime_type: "image/jpeg",
        apiary_id: "1",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.input_type).toBe("image");
      expect(geminiClient.processImage).toHaveBeenCalled();
    });
  });

  describe("GET /api/v1/sessions/:id", () => {
    it("should return 404 for non-existent session", async () => {
      const res = await request(app).get("/api/v1/sessions/invalid-id");

      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/v1/queue/stats", () => {
    it("should return queue stats", async () => {
      const res = await request(app).get("/api/v1/queue/stats");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("queue_size");
      expect(res.body.data).toHaveProperty("active_count");
    });
  });
});
