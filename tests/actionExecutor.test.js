const actionExecutor = require("../core/actionExecutor");
const sessionStore = require("../sessionStore");
const databaseClient = require("../databaseClient");

jest.mock("../databaseClient");

describe("ActionExecutor", () => {
  beforeEach(() => {
    sessionStore.sessions.clear();
    jest.clearAllMocks();
  });

  describe("execute", () => {
    it("should handle process_audio action", async () => {
      const geminiResponse = {
        action: "process_audio",
        intent: "transcribe_and_analyze",
        data: { inspection_data: { apiary_id: "1" } },
        reply: "Analysis complete",
        next_step: "await_confirmation",
      };

      const result = await actionExecutor.execute(geminiResponse, null);

      expect(result.action).toBe("process_audio");
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ inspection_data: { apiary_id: "1" } });
    });

    it("should handle return_questions action", async () => {
      const session = sessionStore.create("1");
      const geminiResponse = {
        action: "return_questions",
        intent: "request_clarification",
        data: {
          clarification_questions: ["Q1?", "Q2?"],
          inspection_data: { apiary_id: "1" },
        },
        reply: "Need more info",
        next_step: "await_user_answer",
      };

      const result = await actionExecutor.execute(
        geminiResponse,
        session.session_id,
      );

      expect(result.action).toBe("return_questions");
      expect(result.success).toBe(true);
    });

    it("should handle save_to_database action", async () => {
      const session = sessionStore.create("1");
      sessionStore.update(session.session_id, {
        partial_data: { apiary_id: "1" },
      });

      databaseClient.saveInspection.mockResolvedValue({ inspection_id: "123" });

      const geminiResponse = {
        action: "save_to_database",
        intent: "save_inspection",
        data: { apiary_id: "1" },
        reply: "Saved",
        next_step: "end_session",
      };

      const result = await actionExecutor.execute(
        geminiResponse,
        session.session_id,
      );

      expect(databaseClient.saveInspection).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it("should handle end_conversation action", async () => {
      const session = sessionStore.create("1");
      const geminiResponse = {
        action: "end_conversation",
        intent: "reject_inspection",
        data: {},
        reply: "Session ended",
        next_step: "end_session",
      };

      const result = await actionExecutor.execute(
        geminiResponse,
        session.session_id,
      );

      expect(result.success).toBe(true);
      expect(sessionStore.get(session.session_id).state).toBe("completed");
    });

    it("should handle unknown action gracefully", async () => {
      const geminiResponse = {
        action: "unknown_action",
        intent: "unknown",
        data: { test: "data" },
        reply: "Unknown",
        next_step: "end_session",
      };

      const result = await actionExecutor.execute(geminiResponse, null);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ test: "data" });
    });
  });

  describe("confirmInspection", () => {
    it("should save when confirmed", async () => {
      const session = sessionStore.create("1");
      sessionStore.update(session.session_id, {
        partial_data: { apiary_id: "1" },
        phone_number: "123",
      });

      databaseClient.saveInspection.mockResolvedValue({ inspection_id: "456" });

      const result = await actionExecutor.confirmInspection(
        session.session_id,
        true,
      );

      expect(result.confirmed).toBe(true);
      expect(result.inspection_id).toBe("456");
      expect(databaseClient.saveInspection).toHaveBeenCalled();
    });

    it("should reject when not confirmed", async () => {
      const session = sessionStore.create("1");
      sessionStore.update(session.session_id, {
        partial_data: { apiary_id: "1" },
      });

      const result = await actionExecutor.confirmInspection(
        session.session_id,
        false,
      );

      expect(result.confirmed).toBe(false);
      expect(sessionStore.get(session.session_id).state).toBe("rejected");
    });

    it("should throw when session not found", async () => {
      await expect(
        actionExecutor.confirmInspection("invalid", true),
      ).rejects.toThrow("Session not found");
    });

    it("should throw when no data to save", async () => {
      const session = sessionStore.create("1");

      await expect(
        actionExecutor.confirmInspection(session.session_id, true),
      ).rejects.toThrow("No inspection data to save");
    });
  });
});
