const databaseClient = require("../databaseClient");
const sessionStore = require("../sessionStore");

class ActionExecutor {
  async execute(geminiResponse, sessionId = null, additionalContext = {}) {
    const { action, intent, data, reply, next_step, metadata } = geminiResponse;

    console.log(`🎯 Executing action: ${action} (intent: ${intent})`);

    const results = {
      success: true,
      action,
      intent,
      reply,
      next_step,
      data: null,
      metadata,
    };

    try {
      switch (action) {
        case "process_audio":
          results.data = data;
          break;

        case "return_questions":
          results.data = data;
          if (sessionId) {
            const questions =
              data?.clarification_questions || data?.questions || [];
            if (questions.length > 0) {
              sessionStore.addQuestions(sessionId, questions);
              sessionStore.update(sessionId, {
                state: "awaiting_answer",
                partial_data: data?.inspection_data || data,
              });
            }
          }
          break;

        case "request_more_info":
          results.data = data;
          if (sessionId) {
            sessionStore.update(sessionId, {
              state: "awaiting_info",
              partial_data: data,
            });
          }
          break;

        case "save_to_database":
          results.data = await this.handleSave(
            data,
            sessionId,
            additionalContext,
          );
          break;

        case "update_session":
          results.data = await this.handleUpdate(
            data,
            sessionId,
            additionalContext,
          );
          break;

        case "notify_user":
          results.data = { message: reply };
          break;

        case "end_conversation":
          if (sessionId) {
            sessionStore.update(sessionId, { state: "completed" });
          }
          results.data = { message: "Session completed" };
          break;

        default:
          console.warn(`⚠️ Unknown action: ${action}, treating as no-op`);
          results.data = data;
      }

      return results;
    } catch (error) {
      console.error("❌ Action execution error:", error.message);

      return {
        success: false,
        action,
        intent,
        reply: `Error: ${error.message}`,
        next_step: "await_user_answer",
        data: null,
        error: error.message,
      };
    }
  }

  async handleSave(inspectionData, sessionId, context) {
    if (!inspectionData) {
      throw new Error("No inspection data to save");
    }

    let apiaryId = inspectionData.apiary_id;

    if (sessionId) {
      const session = sessionStore.get(sessionId);
      if (session) {
        apiaryId = apiaryId || session.apiary_id;

        const saved = await databaseClient.saveInspection(
          apiaryId,
          inspectionData,
          context.transcription || session.transcription || "",
          context.phoneNumber || session.phone_number,
        );

        sessionStore.update(sessionId, {
          state: "saved",
          saved_at: new Date().toISOString(),
          inspection_id: saved?.inspection_id,
        });

        return {
          inspection_id: saved?.inspection_id,
          apiary_id: apiaryId,
          saved_at: new Date().toISOString(),
        };
      }
    }

    const saved = await databaseClient.saveInspection(
      apiaryId,
      inspectionData,
      context.transcription || "",
      context.phoneNumber,
    );

    return {
      inspection_id: saved?.inspection_id,
      apiary_id: apiaryId,
      saved_at: new Date().toISOString(),
    };
  }

  async handleUpdate(data, sessionId, context) {
    if (!sessionId) {
      throw new Error("No session ID provided");
    }

    const updates = {
      partial_data: data,
      updated_at: new Date().toISOString(),
    };

    if (data.questions) {
      sessionStore.addQuestions(sessionId, data.questions);
      updates.state = "awaiting_answer";
    }

    const updated = sessionStore.update(sessionId, updates);

    return {
      session_id: sessionId,
      updated: !!updated,
      state: updated?.state,
    };
  }

  async confirmInspection(sessionId, confirmed, context = {}) {
    const session = sessionStore.get(sessionId);

    if (!session) {
      throw new Error("Session not found or expired");
    }

    if (!confirmed) {
      sessionStore.update(sessionId, { state: "rejected" });
      return {
        success: true,
        confirmed: false,
        message: "Inspection rejected",
      };
    }

    const inspectionData = session.partial_data;

    if (!inspectionData || Object.keys(inspectionData).length === 0) {
      throw new Error("No inspection data to save");
    }

    const apiaryId = inspectionData.apiary_id || session.apiary_id;

    const saved = await databaseClient.saveInspection(
      apiaryId,
      inspectionData,
      session.transcription || "",
      session.phone_number,
    );

    sessionStore.update(sessionId, {
      state: "completed",
      saved: saved,
    });

    return {
      success: true,
      confirmed: true,
      inspection_id: saved?.inspection_id,
      message: "Inspection saved successfully",
    };
  }
}

const actionExecutor = new ActionExecutor();

module.exports = actionExecutor;
