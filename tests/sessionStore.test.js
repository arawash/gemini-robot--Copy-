jest.mock("../queue/requestQueue", () => ({
  add: jest.fn((id, fn) => fn()),
  getStatus: jest.fn((id) => ({ status: "not_found" })),
  getQueueSize: jest.fn(() => 0),
  getActiveCount: jest.fn(() => 0),
  isProcessing: jest.fn(() => false),
  clear: jest.fn(),
}));

const sessionStore = require("../sessionStore");

describe("SessionStore", () => {
  beforeEach(() => {
    sessionStore.sessions.clear();
  });

  describe("create", () => {
    it("should create a new session with generated ID", () => {
      const session = sessionStore.create("apiary-1", { phone_number: "123" });

      expect(session.session_id).toMatch(/^sess_/);
      expect(session.apiary_id).toBe("apiary-1");
      expect(session.state).toBe("pending");
      expect(session.phone_number).toBe("123");
    });

    it("should create session with default values", () => {
      const session = sessionStore.create("1");

      expect(session.platform).toBe("unknown");
      expect(session.partial_data).toEqual({});
      expect(session.questions).toEqual([]);
      expect(session.conversation_history).toEqual([]);
      expect(session.attempts).toBe(0);
    });
  });

  describe("get", () => {
    it("should return session by ID", () => {
      const created = sessionStore.create("1");
      const retrieved = sessionStore.get(created.session_id);

      expect(retrieved.session_id).toBe(created.session_id);
    });

    it("should return null for non-existent session", () => {
      const result = sessionStore.get("non-existent-id");
      expect(result).toBeNull();
    });
  });

  describe("update", () => {
    it("should update session fields", () => {
      const session = sessionStore.create("1");
      const updated = sessionStore.update(session.session_id, {
        state: "completed",
      });

      expect(updated.state).toBe("completed");
      expect(updated.updated_at).toBeDefined();
    });

    it("should return null for non-existent session", () => {
      const result = sessionStore.update("non-existent", {
        state: "completed",
      });
      expect(result).toBeNull();
    });
  });

  describe("addQuestions", () => {
    it("should add questions to session", () => {
      const session = sessionStore.create("1");
      const questions = ["Question 1?", "Question 2?"];

      const updated = sessionStore.addQuestions(session.session_id, questions);

      expect(updated.questions).toHaveLength(2);
      expect(updated.state).toBe("questions");
      expect(updated.questions[0].question).toBe("Question 1?");
    });

    it("should return null for non-existent session", () => {
      const result = sessionStore.addQuestions("non-existent", ["Q?"]);
      expect(result).toBeNull();
    });
  });

  describe("delete", () => {
    it("should delete session", () => {
      const session = sessionStore.create("1");
      const result = sessionStore.delete(session.session_id);

      expect(result).toBe(true);
      expect(sessionStore.get(session.session_id)).toBeNull();
    });

    it("should return false for non-existent session", () => {
      const result = sessionStore.delete("non-existent");
      expect(result).toBe(false);
    });
  });

  describe("generateId", () => {
    it("should generate unique IDs", () => {
      const id1 = sessionStore.generateId();
      const id2 = sessionStore.generateId();

      expect(id1).not.toBe(id2);
      expect(id1).toMatch(/^sess_\d+_[\w]+$/);
    });
  });
});
