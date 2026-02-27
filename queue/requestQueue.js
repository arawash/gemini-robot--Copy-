const PQueueModule = require("p-queue");
const PQueue = PQueueModule.default || PQueueModule;

class RequestQueue {
  constructor() {
    this.queue = new PQueue({
      concurrency: 3,
      interval: 1000,
      intervalCap: 10,
    });

    this.activeRequests = new Map();
    this.completedRequests = new Map();
    this.maxHistory = 100;
  }

  async add(requestId, taskFn) {
    const existingRequest = this.activeRequests.get(requestId);
    if (existingRequest) {
      console.log(
        `📋 Request ${requestId} already in queue, waiting for completion`,
      );
      return existingRequest;
    }

    const requestTask = this.queue.add(async () => {
      console.log(`🚀 Starting request: ${requestId}`);
      this.activeRequests.set(requestId, {
        status: "processing",
        startTime: Date.now(),
      });

      try {
        const result = await taskFn();
        console.log(`✅ Completed request: ${requestId}`);

        this.completedRequests.set(requestId, {
          status: "completed",
          result,
          completedAt: Date.now(),
        });

        this.cleanupOldRequests();
        return result;
      } catch (error) {
        console.error(`❌ Failed request ${requestId}:`, error.message);

        this.completedRequests.set(requestId, {
          status: "failed",
          error: error.message,
          failedAt: Date.now(),
        });

        throw error;
      } finally {
        this.activeRequests.delete(requestId);
      }
    });

    this.activeRequests.set(requestId, {
      status: "queued",
      queueTime: Date.now(),
    });

    return requestTask;
  }

  getStatus(requestId) {
    if (this.activeRequests.has(requestId)) {
      return { status: "processing", ...this.activeRequests.get(requestId) };
    }
    if (this.completedRequests.has(requestId)) {
      return this.completedRequests.get(requestId);
    }
    return { status: "not_found" };
  }

  isProcessing(requestId) {
    return this.activeRequests.has(requestId);
  }

  getQueueSize() {
    return this.queue.size;
  }

  getActiveCount() {
    return this.queue.active;
  }

  cleanupOldRequests() {
    if (this.completedRequests.size > this.maxHistory) {
      const entries = Array.from(this.completedRequests.entries());
      const toDelete = entries.slice(0, entries.length - this.maxHistory);
      toDelete.forEach(([key]) => this.completedRequests.delete(key));
    }
  }

  async pause() {
    this.queue.pause();
    console.log("⏸️ Queue paused");
  }

  async start() {
    this.queue.start();
    console.log("▶️ Queue started");
  }

  clear() {
    this.queue.clear();
    this.activeRequests.clear();
    this.completedRequests.clear();
    console.log("🗑️ Queue cleared");
  }
}

const requestQueue = new RequestQueue();

module.exports = requestQueue;
