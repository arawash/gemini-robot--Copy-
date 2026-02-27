const express = require("express");
const router = express.Router();

const geminiClient = require("../core/geminiClient");
const actionExecutor = require("../core/actionExecutor");
const sessionStore = require("../sessionStore");
const requestQueue = require("../queue/requestQueue");

const response = {
  success(data, message = null) {
    return { success: true, data, ...(message && { message }) };
  },
  error(message, code = "INTERNAL_ERROR", details = null) {
    return {
      success: false,
      error: { code, message, ...(details && { details }) },
    };
  },
};

const ALLOWED_AUDIO_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/wav",
  "audio/mp3",
  "audio/ogg",
  "audio/m4a",
];

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

function detectInputType(body) {
  const { text, message, audio_base64, mime_type, image_base64 } = body;

  if (
    audio_base64 &&
    mime_type &&
    ALLOWED_AUDIO_TYPES.some((t) => mime_type.includes(t))
  ) {
    return "audio";
  }

  if (
    image_base64 &&
    mime_type &&
    ALLOWED_IMAGE_TYPES.some((t) => mime_type.includes(t))
  ) {
    return "image";
  }

  if (text || message) {
    return "text";
  }

  return null;
}

router.post("/process", async (req, res) => {
  try {
    const {
      text,
      message,
      audio_base64,
      image_base64,
      mime_type,
      apiary_id,
      phone_number,
      platform,
      session_id,
    } = req.body;

    console.log("📥 POST /api/v1/process");

    const inputType = detectInputType(req.body);

    if (!inputType) {
      return res
        .status(400)
        .json(
          response.error(
            "Invalid input. Provide one of: text, message, audio_base64, or image_base64",
            "VALIDATION_ERROR",
          ),
        );
    }

    console.log(`🔍 Detected input type: ${inputType}`);

    let session;

    if (session_id) {
      session = sessionStore.get(session_id);
      if (!session) {
        return res
          .status(404)
          .json(
            response.error("Session not found or expired", "SESSION_NOT_FOUND"),
          );
      }
    } else {
      session = sessionStore.create(apiary_id || "1", {
        phone_number: phone_number || null,
        platform: platform || "unknown",
      });
    }

    const requestId = `process_${session.session_id}_${Date.now()}`;

    const result = await requestQueue.add(requestId, async () => {
      let geminiResponse;

      if (inputType === "audio") {
        geminiResponse = await geminiClient.processAudio(
          audio_base64,
          mime_type,
          session,
        );

        if (geminiResponse.data?.transcription) {
          sessionStore.update(session.session_id, {
            transcription: geminiResponse.data.transcription,
          });
        }
      } else if (inputType === "image") {
        geminiResponse = await geminiClient.processImage(
          image_base64,
          mime_type,
          session,
        );
      } else {
        const userText = text || message;
        geminiResponse = await geminiClient.processText(userText, session, {
          partialData: session.partial_data,
          userResponse: userText,
        });
      }

      const executionResult = await actionExecutor.execute(
        geminiResponse,
        session.session_id,
        { phoneNumber: phone_number, platform },
      );

      return {
        session_id: session.session_id,
        input_type: inputType,
        ...executionResult,
      };
    });

    res.json(
      response.success({
        session_id: session.session_id,
        request_id: requestId,
        input_type: inputType,
        intent: result.intent,
        action: result.action,
        reply: result.reply,
        next_step: result.next_step,
        data: result.data,
        metadata: result.metadata,
      }),
    );
  } catch (error) {
    console.error("❌ Process error:", error);
    res
      .status(500)
      .json(
        response.error(error.message || "Processing failed", "PROCESS_ERROR"),
      );
  }
});

router.get("/sessions/:id", (req, res) => {
  try {
    const { id } = req.params;
    const session = sessionStore.get(id);

    if (!session) {
      return res
        .status(404)
        .json(
          response.error("Session not found or expired", "SESSION_NOT_FOUND"),
        );
    }

    res.json(
      response.success({
        session_id: session.session_id,
        apiary_id: session.apiary_id,
        phone_number: session.phone_number,
        platform: session.platform,
        state: session.state,
        created_at: session.created_at,
        updated_at: session.updated_at,
        questions: session.questions,
        attempts: session.attempts,
        partial_data: session.partial_data,
      }),
    );
  } catch (error) {
    console.error("❌ Get session error:", error);
    res
      .status(500)
      .json(
        response.error(
          error.message || "Failed to get session",
          "SESSION_ERROR",
        ),
      );
  }
});

router.post("/sessions/:id/confirm", async (req, res) => {
  try {
    const { id } = req.params;
    const { confirmed } = req.body;

    console.log("📥 POST /sessions/:id/confirm", { sessionId: id, confirmed });

    const result = await actionExecutor.confirmInspection(id, confirmed, {});

    res.json(response.success(result));
  } catch (error) {
    console.error("❌ Confirm error:", error);

    if (error.message.includes("not found")) {
      return res
        .status(404)
        .json(response.error(error.message, "SESSION_NOT_FOUND"));
    }

    res
      .status(500)
      .json(
        response.error(error.message || "Confirmation failed", "CONFIRM_ERROR"),
      );
  }
});

router.get("/status/:requestId", (req, res) => {
  try {
    const { requestId } = req.params;
    const status = requestQueue.getStatus(requestId);

    res.json(response.success(status));
  } catch (error) {
    res.status(500).json(response.error(error.message, "STATUS_ERROR"));
  }
});

router.get("/queue/stats", (req, res) => {
  res.json(
    response.success({
      queue_size: requestQueue.getQueueSize(),
      active_count: requestQueue.getActiveCount(),
    }),
  );
});

module.exports = router;
