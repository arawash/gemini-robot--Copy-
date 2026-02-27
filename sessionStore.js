/**
 * SessionStore - In-memory session storage
 *
 * States:
 * - pending: Initial state, awaiting processing
 * - processing: Currently being processed by AI
 * - awaiting_answer: Waiting for user clarification
 * - awaiting_info: Waiting for more information
 * - awaiting_confirmation: Analysis complete, waiting for user confirm
 * - completed: Successfully completed
 * - saved: Data saved to database
 * - rejected: User rejected the analysis
 * - failed: Processing failed
 */

class SessionStore {
  constructor() {
    // تخزين في الذاكرة: sessionId -> Session
    this.sessions = new Map();

    // مدة صلاحية الجلسة بالمللي ثانية (30 دقيقة)
    this.SESSION_TTL = 30 * 60 * 1000;

    // تشغيل منظف الجلسات المنتهية
    this.cleanupInterval = setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  /**
   * إنشاء جلسة جديدة
   * @param {string} apiaryId - رقم النحل
   * @param {object} initialData - البيانات الأولية
   * @returns {object} الجلسة الجديدة
   */
  create(apiaryId, initialData = {}) {
    const sessionId = this.generateId();
    const now = new Date().toISOString();

    const session = {
      session_id: sessionId,
      apiary_id: apiaryId,
      phone_number: initialData.phone_number || null,
      platform: initialData.platform || "unknown",
      state: "pending",
      created_at: now,
      updated_at: now,
      partial_data: initialData.partial_data || {},
      transcription: initialData.transcription || "",
      questions: initialData.questions || [],
      conversation_history: initialData.conversation_history || [],
      attempts: 0,
    };

    this.sessions.set(sessionId, session);
    console.log(
      `📝 Session created: ${sessionId} for platform: ${initialData.platform || "unknown"}`,
    );

    return session;
  }

  /**
   * جلب جلسة بواسطة ID
   * @param {string} sessionId
   * @returns {object|null} الجلسة أو null إذا لم توجد
   */
  get(sessionId) {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return null;
    }

    // 检查是否过期
    if (this.isExpired(session)) {
      this.delete(sessionId);
      return null;
    }

    return session;
  }

  /**
   * تحديث جلسة
   * @param {string} sessionId
   * @param {object} updates
   * @returns {object|null} الجلسة المحدثة
   */
  update(sessionId, updates) {
    const session = this.get(sessionId);

    if (!session) {
      return null;
    }

    const updatedSession = {
      ...session,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    this.sessions.set(sessionId, updatedSession);

    return updatedSession;
  }

  /**
   * إضافة سؤال للجلسة
   * @param {string} sessionId
   * @param {string[]} questions - مصفوفة الأسئلة
   * @returns {object|null} الجلسة المحدثة
   */
  addQuestions(sessionId, questions) {
    const session = this.get(sessionId);

    if (!session) {
      return null;
    }

    const questionObjects = questions.map((q, index) => ({
      id: `${Date.now()}-${index}`,
      question: q,
      answer: null,
      answered_at: null,
    }));

    return this.update(sessionId, {
      questions: [...session.questions, ...questionObjects],
      state: "questions",
    });
  }

  /**
   * إضافة إجابة على سؤال
   * @param {string} sessionId
   * @param {string} questionId
   * @param {string} answer
   * @returns {object|null} الجلسة المحدثة
   */
  answerQuestion(sessionId, questionId, answer) {
    const session = this.get(sessionId);

    if (!session) {
      return null;
    }

    const updatedQuestions = session.questions.map((q) => {
      if (q.id === questionId) {
        return {
          ...q,
          answer: answer,
          answered_at: new Date().toISOString(),
        };
      }
      return q;
    });

    // إضافة للمحادثة
    const conversation_history = [
      ...session.conversation_history,
      { role: "user", content: answer, question_id: questionId },
    ];

    return this.update(sessionId, {
      questions: updatedQuestions,
      conversation_history,
    });
  }

  /**
   * حذف جلسة
   * @param {string} sessionId
   * @returns {boolean} نجاح الحذف
   */
  delete(sessionId) {
    const deleted = this.sessions.delete(sessionId);
    if (deleted) {
      console.log(`🗑️ Session deleted: ${sessionId}`);
    }
    return deleted;
  }

  /**
   * حذف الجلسات المنتهية الصلاحية
   */
  cleanup() {
    let count = 0;
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      const updated = new Date(session.updated_at).getTime();
      if (now - updated > this.SESSION_TTL) {
        this.sessions.delete(sessionId);
        count++;
      }
    }

    if (count > 0) {
      console.log(`🧹 Cleaned up ${count} expired sessions`);
    }
  }

  /**
   * التحقق من انتهاء صلاحية الجلسة
   * @param {object} session
   * @returns {boolean}
   */
  isExpired(session) {
    const updated = new Date(session.updated_at).getTime();
    return Date.now() - updated > this.SESSION_TTL;
  }

  /**
   * توليد ID فريد
   * @returns {string}
   */
  generateId() {
    return `sess_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * إيقاف المنظف
   */
  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.sessions.clear();
  }
}

// تصدير كائن واحد (singleton)
const sessionStore = new SessionStore();

module.exports = sessionStore;
