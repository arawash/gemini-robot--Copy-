const axios = require("axios");

const DATABASE_URL = process.env.DATABASE_ROBOT_URL || "http://localhost:3000";
const API_KEY = process.env.DATABASE_ROBOT_API_KEY || "shared-secret-key";

class DatabaseClient {
  constructor() {
    this.baseUrl = DATABASE_URL;
    this.apiKey = API_KEY;
  }

  getHeaders() {
    return {
      "Content-Type": "application/json",
      "x-api-key": this.apiKey,
    };
  }

  async saveInspection(apiaryId, inspectionData, transcription, phoneNumber) {
    try {
      // Ensure we have proper apiary_id from inspectionData
      const finalApiaryId = inspectionData?.apiary_id || apiaryId;

      // Fix inspection_date if it's null or "null" string
      let fixedInspectionData = { ...inspectionData };
      if (
        !fixedInspectionData.inspection_date ||
        fixedInspectionData.inspection_date === "null" ||
        fixedInspectionData.inspection_date === null
      ) {
        fixedInspectionData.inspection_date = new Date().toISOString();
      }
      // Ensure apiary_id is set correctly
      fixedInspectionData.apiary_id = finalApiaryId;

      const response = await axios.post(
        `${this.baseUrl}/api/inspections`,
        {
          apiary_id: finalApiaryId,
          inspection_data: fixedInspectionData,
          transcription: transcription,
          phone_number: phoneNumber,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        },
      );
      return response.data.data;
    } catch (error) {
      console.error(
        `❌ Failed to save inspection for ${apiaryId}:`,
        error.message,
      );
      throw error;
    }
  }

  async saveQuestions(apiaryId, questions, transcription) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/conversations/${apiaryId}/questions`,
        {
          questions: questions,
          transcription: transcription,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        },
      );
      return response.data.data;
    } catch (error) {
      console.warn(
        `⚠️ Failed to save questions for ${apiaryId}:`,
        error.message,
      );
      // Don't throw - questions saving is not critical
    }
  }

  async getConversation(apiaryId) {
    try {
      const response = await axios.get(
        `${this.baseUrl}/api/conversations/${apiaryId}`,
        {
          headers: this.getHeaders(),
          timeout: 10000,
        },
      );
      return response.data.data;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      console.warn(
        `⚠️ Failed to get conversation for ${apiaryId}:`,
        error.message,
      );
      return null;
    }
  }

  async healthCheck() {
    try {
      const response = await axios.get(`${this.baseUrl}/health`, {
        timeout: 5000,
      });
      return response.data.success;
    } catch (error) {
      return false;
    }
  }
}

module.exports = new DatabaseClient();
