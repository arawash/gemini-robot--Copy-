const { GoogleGenAI } = require("@google/genai");
const responseSchema = require("../schemas/geminiResponseSchema.json");
const {
  SYSTEM_PROMPT,
  buildSessionContext,
} = require("../prompts/systemPrompt");

class GeminiClient {
  constructor() {
    this.genAI = null;
    this.model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
  }

  getGenAI() {
    if (!this.genAI) {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY not set in environment");
      }
      this.genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return this.genAI;
  }

  extractText(response) {
    try {
      if (response.text) {
        return typeof response.text === "function"
          ? response.text()
          : response.text;
      }
      if (response.response && response.response.text) {
        return typeof response.response.text === "function"
          ? response.response.text()
          : response.response.text;
      }
      return null;
    } catch (e) {
      console.error("Error extracting text:", e);
      return null;
    }
  }

  parseJSONResponse(text) {
    try {
      let cleaned = text.trim();

      const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        cleaned = jsonMatch[1].trim();
      }

      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
      }

      cleaned = cleaned.replace(/\/\/.*$/gm, "");
      cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, "");
      cleaned = cleaned.replace(/'/g, '"');
      cleaned = cleaned.replace(/([{,]\s*)(\w+):/g, '$1"$2":');
      cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");

      return JSON.parse(cleaned);
    } catch (error) {
      console.error("JSON parse error:", error.message);
      throw new Error(`Invalid JSON response: ${error.message}`);
    }
  }

  async processAudio(audioBase64, mimeType, session = null) {
    const genAI = this.getGenAI();

    const contextInfo = session ? buildSessionContext(session) : "New session";

    const prompt = `${SYSTEM_PROMPT}

CURRENT SESSION CONTEXT:
${contextInfo}

TASK: Process the audio and return structured JSON with your intent, action, data, reply, and next_step.`;

    console.log("🤖 Sending audio to Gemini for decision...");

    const response = await genAI.models.generateContent({
      model: this.model,
      contents: [
        { inlineData: { data: audioBase64, mimeType } },
        { text: prompt },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: responseSchema,
      },
    });

    const responseText = this.extractText(response);
    if (!responseText) {
      throw new Error("No response from Gemini");
    }

    console.log("📥 Gemini response received, parsing...");

    const parsed = this.parseJSONResponse(responseText);

    console.log("✅ Parsed response:", {
      intent: parsed.intent,
      action: parsed.action,
      next_step: parsed.next_step,
    });

    return parsed;
  }

  async processImage(imageBase64, mimeType, session = null) {
    const genAI = this.getGenAI();

    const contextInfo = session ? buildSessionContext(session) : "New session";

    const prompt = `${SYSTEM_PROMPT}

CURRENT SESSION CONTEXT:
${contextInfo}

TASK: Analyze the image and return structured JSON with your intent, action, data, reply, and next_step. The image may contain hive frames, bees, or other beekeeping-related visuals.`;

    console.log("🤖 Sending image to Gemini for decision...");

    const response = await genAI.models.generateContent({
      model: this.model,
      contents: [
        { inlineData: { data: imageBase64, mimeType } },
        { text: prompt },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: responseSchema,
      },
    });

    const responseText = this.extractText(response);
    if (!responseText) {
      throw new Error("No response from Gemini");
    }

    console.log("📥 Gemini image response received, parsing...");

    const parsed = this.parseJSONResponse(responseText);

    console.log("✅ Parsed response:", {
      intent: parsed.intent,
      action: parsed.action,
      next_step: parsed.next_step,
    });

    return parsed;
  }

  async processText(text, session = null, context = {}) {
    const genAI = this.getGenAI();

    const contextInfo = session
      ? buildSessionContext(session)
      : "No prior context";

    let prompt = SYSTEM_PROMPT + "\n\nCURRENT SESSION CONTEXT:\n" + contextInfo;

    if (context.partialData) {
      prompt +=
        "\n\nPARTIAL DATA:\n" + JSON.stringify(context.partialData, null, 2);
    }

    if (context.userResponse) {
      prompt += "\n\nUSER RESPONSE:\n" + context.userResponse;
    }

    if (context.confirmation !== undefined) {
      prompt +=
        "\n\nUSER CONFIRMATION: " +
        (context.confirmation ? "CONFIRMED" : "REJECTED");
    }

    prompt +=
      "\n\nTASK: Analyze the input and return structured JSON with your intent, action, data, reply, and next_step.";

    console.log("🤖 Sending text to Gemini for decision...");

    const response = await genAI.models.generateContent({
      model: this.model,
      contents: [{ text: prompt }],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: responseSchema,
      },
    });

    const responseText = this.extractText(response);
    if (!responseText) {
      throw new Error("No response from Gemini");
    }

    console.log("📥 Gemini text response received, parsing...");

    const parsed = this.parseJSONResponse(responseText);

    console.log("✅ Parsed response:", {
      intent: parsed.intent,
      action: parsed.action,
      next_step: parsed.next_step,
    });

    return parsed;
  }

  async generateContent(contents, generationConfig = {}) {
    const genAI = this.getGenAI();

    const config = {
      responseMimeType: generationConfig.responseMimeType || "application/json",
      responseJsonSchema: generationConfig.responseJsonSchema || responseSchema,
    };

    const response = await genAI.models.generateContent({
      model: this.model,
      contents,
      config,
    });

    return this.extractText(response);
  }
}

const geminiClient = new GeminiClient();

module.exports = geminiClient;
