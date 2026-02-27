const AGSFlatSchema = require("./apairy_flat_schema.json");
const { GoogleGenAI } = require("@google/genai");
const sessionStore = require("./sessionStore");

/**
 * AudioProcessor - Beekeeping Audio Analysis
 * @description Audio processor for beehive inspection analysis using Google Gemini API
 *
 * =====================================================
 *                  System Overview
 * =====================================================
 *
 * This system serves an Express server (server.js) for analyzing beekeeping inspection audio:
 *
 *   [Client] --> [server.js] --> [AudioProcessor] --> [Gemini API]
 *                      ^                                      |
 *                      |                                      |
 *                      +-------- [Response] <---------------+
 *
 * Flow:
 * 1. server.js receives POST request on /api/v1/analyze-audio
 * 2. Extracts audio_base64 and mime_type from request
 * 3. Passes to audioProcessor.process()
 * 4. Returns result to client as JSON
 *
 * =====================================================
 *                    Expected Data
 * =====================================================
 *
 * Input (from server.js):
 *   - audio_base64: Audio encoded in Base64
 *   - mime_type: File type (audio/mp3, audio/wav, etc)
 *   - apiary_id: Apiary number (optional)
 *
 * Output:
 *   - type: "analysis" or "questions"
 *   - success: true/false
 *   - data: Final data (if type = analysis)
 *   - metadata: Additional info (queen_status, overall_health, etc)
 *   - questions: Clarification questions (if type = questions)
 *
 * =====================================================
 *                    Data Structure
 * =====================================================
 *
 * Final data (nested format):
 * {
 *   apiary_id: "1",
 *   inspection_date: "2025-02-22T10:00:00",
 *   data: [
 *     {
 *       cell_id: "1",
 *       total_frames: 10,
 *       frames: [
 *         {
 *           frame_number: 1,
 *           honey: ["1"],
 *           eggs: ["1"],
 *           brood: { open: ["0"], sealed: ["1"] },
 *           pollen: ["2"],
 *           empty_frame: false,
 *           notes: "Note about frame"
 *         }
 *       ]
 *     }
 *   ],
 *   metadata: {
 *     queen_status: "present",
 *     overall_health: "good",
 *     description: "Healthy hive",
 *     alerts: [],
 *     confidence_score: 0.9
 *   }
 * }
 *
 * =====================================================
 *                    Environment Variables
 * =====================================================
 *
 * GEMINI_API_KEY: Google Gemini API key (required)
 * GEMINI_MODEL: Model name (default: gemini-1.5-flash)
 */
class AudioProcessor {
  constructor() {
    this.genAI = null;
    this.model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
  }

  /**
   * Initialize Gemini client
   * @description Creates connection to Google Gemini API
   * @details
   *   - Uses Singleton Pattern to avoid creating multiple connections
   *   - Connects to Google Gemini API (not OpenAI)
   *   - Uses @google/genai package
   * @usage
   *   const processor = new AudioProcessor();
   *   processor.getGenAI(); // Returns client object
   * @example
   *   // In server.js:
   *   const audioProcessor = new AudioProcessor();
   *   audioProcessor.getGenAI(); // Initialize connection
   * @variable
   *   GEMINI_API_KEY - API key from Google Cloud Console
   *   GEMINI_MODEL - Model name (default: gemini-1.5-flash)
   * @logic
   *   if (!this.genAI) {
   *     // First time: create connection
   *     this.genAI = new GoogleGenAI({ apiKey: ... });
   *   }
   *   return this.genAI; // Return existing connection
   */
  getGenAI() {
    if (!this.genAI) {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY not set in environment");
      }
      this.genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return this.genAI;
  }

  /**
   * Main processing - Convert audio to text and analyze
   * @description Main function that receives audio and returns structured data
   * @details
   *   - Receives audio from server.js
   *   - Sends single request to Gemini (instead of two)
   *   - Single request combines transcription and analysis
   * @param {string} audioBase64 - Audio encoded in Base64
   * @param {string} mimeType - File type like 'audio/mp3', 'audio/wav', 'audio/webm'
   * @param {object} options - Additional options
   * @param {string} options.apiaryId - Apiary number (default: "1")
   * @param {string} options.context - Additional context from previous conversation
   * @returns {object} Object containing { type, success, data, metadata }
   * @usage
   *   // From server.js:
   *   const result = await audioProcessor.process(audioBase64, 'audio/mp3', { apiaryId: '5' });
   *   console.log(result.data); // Final data
   * @example
   *   // Client request:
   *   {
   *     audio_base64: "UklGRi...",
   *     mime_type: "audio/webm",
   *     apiary_id: "3"
   *   }
   *
   *   // Response:
   *   {
   *     type: "analysis",
   *     success: true,
   *     data: { apiary_id: "3", data: [...], metadata: {...} }
   *   }
   * @logic
   *   1. Check if GEMINI_API_KEY exists
   *   2. Build prompt with schema
   *   3. Send single request to Gemini API:
   *      - Audio file (inlineData)
   *      - Prompt text
   *      - responseJsonSchema (to constrain output)
   *   4. Extract JSON text from response
   *   5. Convert to JavaScript objects
   *   6. Transform flat data to nested
   *   7. Return result
   */
  async process(audioBase64, mimeType, options = {}) {
    const { apiaryId = "1", context = "" } = options;
    this.getGenAI();
    try {
      console.log("🎙️  Processing audio with Gemini (single step)...");

      const prompt = this.buildPrompt(apiaryId, context);

      console.log("🤖 Sending analysis request...");
      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents: [
          { inlineData: { data: audioBase64, mimeType } },
          { text: prompt },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: AGSFlatSchema,
        },
      });

      let responseText = "";
      if (response.text) {
        responseText =
          typeof response.text === "function" ? response.text() : response.text;
      } else if (response.response) {
        responseText =
          typeof response.response.text === "function"
            ? response.response.text()
            : response.response.text;
      }

      if (!responseText) {
        throw new Error("No response text from Gemini API");
      }

      console.log("📄 Response received, parsing...");
      console.log("Raw response:", responseText /* .substring(0, 300) */);

      const parsedResponse = this.parseResponse(responseText, apiaryId);

      console.log("✅ Audio analysis complete");
      return parsedResponse;
    } catch (error) {
      console.error("❌ Error processing audio:", error.message);
      throw error;
    }
  }

  /**
   * Build prompt - Create prompt for Gemini analysis
   * @description Generates the prompt text sent to Gemini API with instructions
   * @details
   *   - Sets AI role as beekeeping expert
   *   - Requests Arabic transcription
   *   - Specifies required JSON format
   *   - Emphasizes required fields
   * @param {string} apiaryId - Apiary number (placed in JSON output)
   * @param {string} context - Context from previous conversation (optional)
   * @returns {string} Full prompt text
   * @usage
   *   const prompt = processor.buildPrompt('5', 'previous context here');
   *   // Returns long text used in generateContent
   * @example
   *   // Input:
   *   apiaryId = "3"
   *   context = "Previous cells were good"
   *
   *   // Output (starts with):
   *   "You are a beekeeping expert AI..."
   * @logic
   *   1. Set AI role: "beekeeping expert"
   *   2. Set two tasks:
   *      - TASK 1: Transcribe audio to Arabic
   *      - TASK 2: Extract structured data
   *   3. Add previous context (if any)
   *   4. Set transcription requirements:
   *      - Accuracy in Arabic
   *      - Use beekeeping terms
   *      - Mark unclear parts with [غير مسموع]
   *   5. Show required JSON format as example
   *   6. Set rules:
   *      - ["0"] = none      - ["1/low
   *"] = medium
   *      - ["2"] = high
   *   7. Emphasize required fields:
   *      - notes in each frame
   *      - queen_status, overall_health, description in metadata
   */
  buildPrompt(apiaryId, context) {
    return `You are a specialized AI system for analyzing beekeeping hive inspection audio recordings.
Your task is to convert natural verbal descriptions from beekeepers during hive inspections into accurate and logical structured data.

The input is natural human speech that may be:
- In different Arabic dialects (Saudi, Egyptian, Gulf, etc.)
- Disorganized
- Containing noise or incomplete words
- Fast or slow
- Non-technical

You must understand meaning and context first before analyzing words.

BASIC RULE:
- If information is unclear, infer carefully based on beekeeping logic
- NEVER fabricate data
- If you don't understand a word, re-interpret it from context before rejecting

=== STAGE 1: CONTEXTUAL UNDERSTANDING ===
The system follows the natural sequence of beekeeper speech:
hive → frame → content → quantity

Context rules:
1. If a hive number is mentioned without a frame number, the first content mentioned is for frame 1
2. If said: "this one", "the next", "the second", "the other side" - means current frame or next in sequence
3. If content mentioned without specifying frame: link to last active frame
4. If no active frame exists: default to frame 1
5. Word "flip it" or "other side" means continue on same frame

=== STAGE 2: BEEKEEPING DICTIONARY ===
Hive: خلية (khaliya), صندوق (sanduk), قفير (qfeer), قلية (qilya)
Frame: برواز (barwaz), إطار (itrar), ايطار (itar), هذا فيه (hatha fih), اللي بعده (elly ba3do), الاخر (elakher)
Honey: عسل (asal), رشت (rasht), رشة (rasha), رحيق (rahiq), عسل مختوم (asal mokhtam), عصر (asar)
Eggs: بيض (bayd), صوب (sub), صواب (sawab), ذري (thari), دود (dud), بزورة (bazura), طرح (tarah)
Open Brood: حوي (hay), حياة (hayat), خدمة (khidma), حضنة مفتوحة (hadna maktuha)
Sealed Brood: غمي (ghami), غامي (ghami), ختوم (khtum), ختم (khatam), مختوم (mokhtum)
Pollen: ردم (radam), خبز (khibz), حبوب لقاح (hubub luwah), غبار (ghabar)
Queen: ملكة (malika), العراد (elared), الابو (elabu), ماما (mama), الأم (elom)
Empty Frame: فاضي (fadi), اساس (asas), جديد (jdid)

=== STAGE 3: QUANTITIES ===
Low: شوية (shwaya), ربع (rub3), رشة (rasha), بسيط (basit), خفيف (khafeef), بداية (bidaya)
Medium: نصف (nisf), طيب (tayeb), زين (zayn), جيدة (jayida), ماشي حاله (mashi hala)
High: فل (full), مليان (milyan), كامل (kamal), قوي (gawi), ممتاز (mumtaz), ما شاء الله (ma shaa Allah)

=== STAGE 4: EXTRACT HIVE NUMBER (CRITICAL) ===
- Extract hive number directly from audio
- Examples: "الخلية رقم 7" (hive number 7) → cell_id = "7"
- If hive number not explicitly mentioned, infer from context

=== STAGE 5: QUEEN STATUS ===
- If queen mentioned explicitly → queen_status = "present"
- If eggs or fresh brood found and queen not mentioned → queen is implicitly present ("present")
- If queen absence explicitly mentioned → "absent"

=== STAGE 6: ALERTS ===
- If signs of disease or parasites found, add to alerts

${context ? `Previous context: ${context}` : ""}

=== REQUIRED JSON FORMAT ===

{
  "apiary_id": "1",
  "cell_id": "1",
  "total_frames": 3,
  "inspection_date": "2026-02-27T10:00:00",
  "frames": [
    {
      "frame_number": 1,
      "honey": ["0","1"], // none/low => 0, medium => 1, high => 2, not mentioned => []
      "eggs": [], // none/low => 0, medium => 1, high => 2, not mentioned => []
      "brood_open": [], // none/low => 0, medium => 1, high => 2, not mentioned => []
      "brood_sealed": [], // none/low => 0, medium => 1, high => 2, not mentioned => []
      "pollen": [], // none/low => 0, medium => 1, high => 2, not mentioned => []
      "empty_frame": false,
      "notes": "Frame content in Arabic"
    }
  ],
  "queen_status": "present", // present, absent, unknown
  "overall_health": "good", // good, warning, poor
  "description": "General description from voice",
  "alert_list": [],
  "confidence_score": 0.85
}

IMPORTANT RULES:
- honey: ["0"] = none/low, ["1"] = medium, ["2"] = high, [] = not mentioned
- eggs: ["0"] = none/low, ["1"] = medium, ["2"] = high, [] = not mentioned
- brood_open: ["0"] = none/low, ["1"] = medium, ["2"] = high, [] = not mentioned
- brood_sealed: ["0"] = none/low, ["1"] = medium, ["2"] = high, [] = not mentioned
- pollen: ["0"] = none/low, ["1"] = medium, ["2"] = high, [] = not mentioned
- empty_frame: true or false
- notes is REQUIRED for each frame
- queen_status: present, absent, unknown
- overall_health: good, warning, poor
- cell_id is the hive number extracted from the audio
- apiary_id is the apiary number (use cell_id if not specified)

Return ONLY valid JSON with no additional text.`;
  }

  /**
   * Parse response - Convert JSON text to objects
   * @description Receives JSON text from Gemini and converts to JavaScript objects
   * @details
   *   - Removes markdown code blocks
   *   - Fixes common JSON errors
   *   - Transforms flat data to nested
   *   - If parsing fails, extracts questions
   * @param {string} responseText - Response text from Gemini
   * @returns {object} Object containing { type, success, data, metadata, raw_response }
   * @usage
   *   const parsed = processor.parseResponse('{"apiary_id":"1"...}');
   *   if (parsed.type === 'analysis') { console.log(parsed.data); }
   * @example
   *   // responseText from Gemini:
   *   ```json
   *   {"apiary_id":"1","frames":[{"notes":"..."}]}
   *   ```
   *
   *   // parsed:
   *   {
   *     type: "analysis",
   *     success: true,
   *     data: { apiary_id: "1", data: [...], metadata: {...} },
   *     metadata: { queen_status: "present", ... },
   *     raw_response: "..."
   *   }
   * @logic
   *   1. Remove markdown blocks
   *   2. Extract JSON between braces
   *   3. Fix JSON errors (comments, quotes, trailing commas)
   *   4. Transform to nested format
   *   5. If parsing fails, extract questions
   */
  parseResponse(responseText, inputApiaryId = null) {
    try {
      let cleanedText = responseText.trim();

      // Remove markdown code blocks if present
      const jsonMatch = cleanedText.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        cleanedText = jsonMatch[1].trim();
      }

      // Extract JSON between first { and last }
      const firstBrace = cleanedText.indexOf("{");
      const lastBrace = cleanedText.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanedText = cleanedText.substring(firstBrace, lastBrace + 1);
      }

      // Fix common JSON errors
      cleanedText = cleanedText.replace(/\/\/.*$/gm, "");
      cleanedText = cleanedText.replace(/\/\*[\s\S]*?\*\//g, "");

      // Fix single quotes to double quotes
      cleanedText = cleanedText.replace(/'/g, '"');

      // Fix unquoted property names - only match after { or ,
      cleanedText = cleanedText.replace(/([{,]\s*)(\w+):/g, '$1"$2":');

      // Remove trailing commas using token-based method
      cleanedText = this.removeTrailingCommas(cleanedText);

      // Fix multiple commas
      cleanedText = cleanedText.replace(/,+/g, ",");

      console.log(
        "📝 Cleaned JSON:",
        cleanedText /* .substring(0, 200) */ + "...",
      );

      const jsonData = JSON.parse(cleanedText);
      console.log("✅ AI returned structured JSON");

      // Check if Gemini returned questions for clarification (even with valid JSON)
      if (jsonData.needs_clarification && jsonData.questions) {
        const partialData = this.extractPartialData(jsonData);
        return {
          type: "questions",
          success: true,
          questions: jsonData.questions,
          partial_data: partialData,
          raw_response: cleanedText,
        };
      }

      // Transform to desired format
      const inspectionData = this.transformToDataFormat(
        jsonData,
        inputApiaryId,
      );

      return {
        type: "analysis",
        success: true,
        data: inspectionData,
        metadata: jsonData.metadata || {
          queen_status: "unknown",
          overall_health: "unknown",
          alerts: [],
          confidence_score: 0.8,
        },
        raw_response: cleanedText,
      };
    } catch (error) {
      console.error("❌ Error parsing structured response:", error.message);

      // Check if it's a questions response (Gemini returns partial data + questions)
      try {
        const parsed = JSON.parse(responseText);

        if (parsed.needs_clarification && parsed.questions) {
          // Extract partial data if available
          const partialData = this.extractPartialData(parsed);

          return {
            type: "questions",
            success: true,
            questions: parsed.questions,
            partial_data: partialData,
            raw_response: responseText,
          };
        }
      } catch (e) {
        // Fallback to text-based question extraction
      }

      return {
        type: "questions",
        success: true,
        questions: this.extractQuestions(responseText),
        partial_data: null,
        raw_response: responseText,
      };
    }
  }

  /**
   * Extract partial data from Gemini response
   * @private
   */
  extractPartialData(parsedResponse) {
    try {
      // If response contains partial data
      const partialFields = [
        "frames",
        "apiary_id",
        "cell_id",
        "total_frames",
        "queen_status",
        "overall_health",
        "description",
      ];

      const partialData = {};
      for (const field of partialFields) {
        if (parsedResponse[field]) {
          partialData[field] = parsedResponse[field];
        }
      }

      return Object.keys(partialData).length > 0 ? partialData : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Remove trailing commas - Fix common JSON errors
   * @description Removes commas before } or ] that cause JSON.parse errors
   * @details
   *   - Iterates through each character
   *   - Tracks if inside a string
   *   - Only removes comma if outside string
   * @param {string} text - Text that may contain trailing commas
   * @returns {string} Fixed text without trailing commas
   * @usage
   *   const fixed = processor.removeTrailingCommas('{"a":1,}');
   *   // Returns '{"a":1}'
   * @example
   *   // Input:
   *   '{"frames":[{"frame_number":1,},],}'
   *
   *   // Output:
   *   '{"frames":[{"frame_number":1}]}'
   * @logic
   *   1. Create empty result variable
   *   2. Create inString variable to track if inside string
   *   3. Iterate through each character:
   *      - If " or ' found, start string
   *      - If same char found, end string (unless \)
   *      - If , found outside string followed by } or ], remove it
   *   4. Return result
   */
  removeTrailingCommas(text) {
    let result = "";
    let inString = false;
    let stringChar = "";
    let i = 0;

    while (i < text.length) {
      const char = text[i];
      const nextChar = text[i + 1];

      if ((char === '"' || char === "'") && !inString) {
        inString = true;
        stringChar = char;
      } else if (char === stringChar && inString) {
        if (text[i - 1] !== "\\") {
          inString = false;
          stringChar = "";
        }
      }

      // Only remove comma if NOT in a string and followed by } or ]
      if (char === "," && !inString) {
        let j = i + 1;
        while (j < text.length && /\s/.test(text[j])) {
          j++;
        }
        if (j < text.length && (text[j] === "}" || text[j] === "]")) {
          i++;
          continue;
        }
      }

      result += char;
      i++;
    }

    return result;
  }

  /**
   * Transform data - Convert flat structure to nested
   * @description Gemini returns flat data, this converts to required format
   * @details
   *   - Reason: Gemini API prefers flat data
   *   - But: System needs nested data
   * @param {object} parsedData - Data from Gemini (flat)
   * @returns {object} Data in nested format
   * @usage
   *   const nested = processor.transformToDataFormat(flatData);
   *   // Returns { apiary_id, inspection_date, data: [{ cell_id, frames: [...] }], metadata }
   * @example
   *   // Input (flat):
   *   {
   *     apiary_id: "1",
   *     cell_id: "1",
   *     total_frames: 5,
   *     frames: [
   *       { frame_number: 1, honey: ["1"], brood_open: ["1"], brood_sealed: ["0"], ... }
   *     ],
   *     queen_status: "present",
   *     overall_health: "good",
   *     description: "..."
   *   }
   *
   *   // Output (nested):
   *   {
   *     apiary_id: "1",
   *     inspection_date: "...",
   *     data: [
   *       {
   *         cell_id: "1",
   *         total_frames: 5,
   *         frames: [
   *           { frame_number: 1, honey: ["1"], brood: { open: ["1"], sealed: ["0"] }, ... }
   *         ]
   *       }
   *     ],
   *     metadata: {
   *       queen_status: "present",
   *       overall_health: "good",
   *       description: "...",
   *       ...
   *     }
   *   }
   * @logic
   *   1. Check if data is already in new format (with data array and metadata)
   *   2. If yes, pass through with minor fixes
   *   3. If no, transform from old flat format to new nested format
   */
  transformToDataFormat(parsedData, inputApiaryId = null) {
    // Fix inspection_date - use current time if null or "null" string
    let inspectionDate = parsedData.inspection_date;
    if (
      !inspectionDate ||
      inspectionDate === "null" ||
      inspectionDate === null
    ) {
      inspectionDate = new Date().toISOString();
    }

    // Use cell_id as apiary_id if available, otherwise use input or default
    const finalApiaryId =
      parsedData.cell_id || parsedData.apiary_id || inputApiaryId || "1";

    // Return flat format with data/metadata wrapper for database storage
    return {
      apiary_id: finalApiaryId,
      inspection_date: inspectionDate,
      data: [
        {
          cell_id: parsedData.cell_id || "1",
          total_frames:
            parsedData.total_frames || parsedData.frames?.length || 0,
          frames: parsedData.frames || [],
          description: parsedData.description || "",
        },
      ],
      metadata: {
        queen_status: parsedData.queen_status || "unknown",
        overall_health: parsedData.overall_health || "unknown",
        alerts: parsedData.alert_list || [],
        confidence_score: parsedData.confidence_score || 0.8,
      },
    };
  }

  /**
   * Extract questions - Extract clarification questions from text
   * @description If Gemini fails to analyze audio, extracts questions from text
   * @details
   *   - Uses regex to search for Arabic and English question patterns
   *   - Removes duplicates
   *   - Returns maximum 5 questions
   * @param {string} text - Response text that may contain questions
   * @returns {string[]} Array of questions (max 5)
   * @usage
   *   const questions = processor.extractQuestions('ما نوع الغذاء؟ كم عدد البرواز؟');
   *   // Returns ['Question 1?', 'Question 2?']
   * @example
   *   // Input:
   *   "هل الملكة موجودة؟ كم عدد البرواز؟ لماذا الخلية ضعيفة؟"
   *
   *   // Output:
   *   ["هل الملكة موجودة؟", "كم عدد البرواز؟", "لماذا الخلية ضعيفة؟"]
   * @logic
   *   1. Define regex patterns:
   *      - [؟?] : Any question (Arabic or English)
   *      - ما + ؟ : "What" questions
   *      - هل + ？ : "Is" questions
   *      - كيف + ？ : "How" questions
   *      - لماذا + ？ : "Why" questions
   *      - متى + ？ : "When" questions
   *      - أين + ？ : "Where" questions
   *      - كم + ？ : "How many" questions
   *      - من + ？ : "Who" questions
   *      - يرجى + ？ : "Please" questions
   *   2. Search for each pattern in text
   *   3. Collect all results
   *   4. Remove duplicates
   *   5. Take first 5 questions
   *   6. If nothing found, return default question
   */
  extractQuestions(text) {
    const patterns = [
      /[؟?].+/g,
      /ما[^؟?]+[؟?]/g,
      /هل[^؟?]+[؟?]/g,
      /كيف[^؟?]+[؟?]/g,
      /لماذا[^؟?]+[؟?]/g,
      /متى[^؟?]+[؟?]/g,
      /أين[^؟?]+[؟?]/g,
      /كم[^؟?]+[؟?]/g,
      /من[^؟?]+[؟?]/g,
      /يرجى[^؟?]+[؟?]/g,
    ];

    const questions = [];
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) {
        questions.push(...matches);
      }
    }

    return questions.length > 0
      ? [...new Set(questions)].slice(0, 5)
      : ["Could you provide more details about the hive inspection?"];
  }

  // =====================================================
  //              Session Management Functions
  // =====================================================

  /**
   * Start new inspection session
   * @description Creates new session and processes audio
   * @param {string} audioBase64 - Audio encoded in Base64
   * @param {string} mimeType - File type
   * @param {object} options - Options
   * @returns {object} Analysis result with session_id
   */
  async startSession(audioBase64, mimeType, options = {}) {
    const { apiaryId = "1", context = "", phone_number, platform } = options;

    this.getGenAI();

    try {
      console.log("🎙️  Starting new session + processing audio...");

      // 1. Build the prompt
      const prompt = this.buildPrompt(apiaryId, context);

      // 2. Send to Gemini
      console.log("🤖 Sending to Gemini...");
      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents: [
          { inlineData: { data: audioBase64, mimeType } },
          { text: prompt },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: AGSFlatSchema,
        },
      });

      // 3. Extract text
      let responseText = this.extractText(response);

      if (!responseText) {
        throw new Error("No response from Gemini");
      }

      console.log("📄 Response received, parsing...");
      console.log("Raw response:", responseText /* .substring(0, 300) */);

      // 4. Create session and start conversation
      const session = sessionStore.create(apiaryId, {
        phone_number,
        platform,
        conversation_history: [
          { role: "user", content: "[Audio file attached]" },
          { role: "assistant", content: responseText },
        ],
      });

      console.log(`📝 Session ${session.session_id} created`);

      // 5. Parse response
      const parsed = this.parseResponse(responseText, apiaryId);

      if (parsed.type === "questions") {
        // Gemini requests questions → save to session
        sessionStore.addQuestions(session.session_id, parsed.questions);

        return {
          session_id: session.session_id,
          type: "questions",
          needs_clarification: true,
          questions: parsed.questions,
          partial_data: parsed.partial_data || {},
        };
      }

      // Success → update session state
      sessionStore.update(session.session_id, {
        state: "completed",
        partial_data: parsed.data,
      });

      return {
        session_id: session.session_id,
        type: "analysis",
        success: true,
        data: parsed.data,
        metadata: parsed.metadata,
      };
    } catch (error) {
      console.error("❌ Error in startSession:", error.message);
      throw error;
    }
  }

  /**
   * Continue session with user answers
   * @description Receives question answers and processes them to complete data
   * @param {string} sessionId - Session identifier
   * @param {object} answers - Answers { questionId: answer }
   * @returns {object} Result
   */
  async continueSession(sessionId, answers) {
    const session = sessionStore.get(sessionId);

    if (!session) {
      throw new Error("Session not found or expired");
    }

    this.getGenAI();

    try {
      console.log(`🔄 Continuing session ${sessionId}...`);

      // 1. Prepare context
      const context = this.buildContextFromSession(session, answers);
      const prompt = this.buildContinuePrompt(session.apiary_id, context);

      // 2. Send to Gemini
      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents: [{ text: prompt }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: AGSFlatSchema,
        },
      });

      let responseText = this.extractText(response);

      if (!responseText) {
        throw new Error("No response from Gemini");
      }

      // 3. Update conversation
      sessionStore.update(sessionId, {
        conversation_history: [
          ...session.conversation_history,
          { role: "user", content: JSON.stringify(answers) },
          { role: "assistant", content: responseText },
        ],
        attempts: session.attempts + 1,
      });

      // 4. Parse response
      const parsed = this.parseResponse(responseText, session.apiary_id);

      if (parsed.type === "questions") {
        // Still has questions
        sessionStore.addQuestions(sessionId, parsed.questions);

        return {
          session_id: sessionId,
          type: "questions",
          needs_clarification: true,
          questions: parsed.questions,
          partial_data: parsed.data,
        };
      }

      // Success
      sessionStore.update(sessionId, {
        state: "completed",
        partial_data: parsed.data,
      });

      return {
        session_id: sessionId,
        type: "analysis",
        success: true,
        data: parsed.data,
        metadata: parsed.metadata,
      };
    } catch (error) {
      console.error("❌ Error in continueSession:", error.message);
      throw error;
    }
  }

  /**
   * Get session state
   * @param {string} sessionId
   * @returns {object|null}
   */
  getSession(sessionId) {
    return sessionStore.get(sessionId);
  }

  /**
   * Build context from session and answers
   * @private
   */
  buildContextFromSession(session, answers) {
    // Collect questions and answers
    const qaPairs = session.questions
      .map((q) => {
        const answer = answers[q.id] || q.answer;
        return `Question: ${q.question}\nAnswer: ${answer || "No answer provided"}`;
      })
      .join("\n\n");

    // Previous partial data
    const partialData = session.partial_data
      ? JSON.stringify(session.partial_data, null, 2)
      : "No partial data";

    return `
=== CONTEXT ===
Session: ${session.session_id}
Apiary: ${session.apiary_id}
Previous attempts: ${session.attempts}

=== PARTIAL DATA ===
${partialData}

=== QUESTIONS & ANSWERS ===
${qaPairs}
`;
  }

  /**
   * Build continue prompt
   * @private
   */
  buildContinuePrompt(apiaryId, context) {
    return `You are a beekeeping expert AI.

CONTEXT:
${context}

TASK: Based on the previous partial data and user's answers, complete the analysis.

If you have enough information, return complete structured JSON.
If you still need more information, return questions.

OUTPUT FORMAT:
{
  "apiary_id": "${apiaryId}",
  "inspection_date": "2025-02-22T10:00:00",
  "cell_id": "1",
  "total_frames": 10,
  "frames": [...],
  "queen_status": "present",
  "overall_health": "good",
  "description": "...",
  "alert_list": [],
  "confidence_score": 0.9
}

RULES:
- Merge partial data with new answers
- notes is REQUIRED for each frame
- queen_status, overall_health, description are REQUIRED
- Return ONLY valid JSON`;
  }

  /**
   * Extract text from Gemini response
   * @private
   */
  extractText(response) {
    if (response.text) {
      return typeof response.text === "function"
        ? response.text()
        : response.text;
    } else if (response.response) {
      return typeof response.response.text === "function"
        ? response.response.text()
        : response.response.text;
    }
    return null;
  }

  /**
   * Modify analysis based on user clarification
   * @description Receives current analysis with user clarification and rewrites JSON
   * @param {object} currentAnalysis - Current analysis
   * @param {string} clarification - User clarification (text)
   * @param {Array} chatHistory - Chat history
   * @returns {object} Updated analysis
   */
  async modifyAnalysis(currentAnalysis, clarification, chatHistory = []) {
    this.getGenAI();

    try {
      console.log("🔄 Modifying analysis with user clarification...");

      // Build context from previous conversation
      const historyContext = chatHistory
        .slice(-10)
        .map((msg) => `${msg.role}: ${msg.parts?.[0]?.text || msg.content}`)
        .join("\n");

      const prompt = this.buildModifyPrompt(
        currentAnalysis,
        clarification,
        historyContext,
      );

      console.log("🤖 Sending modification request to Gemini...");

      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents: [{ text: prompt }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: AGSFlatSchema,
        },
      });

      let responseText = this.extractText(response);

      if (!responseText) {
        throw new Error("No response from Gemini");
      }

      console.log("📄 Modification response received, parsing...");
      console.log("Raw response:", responseText.substring(0, 300) + "...");

      const parsed = this.parseResponse(
        responseText,
        currentAnalysis?.apiary_id,
      );

      if (parsed.type === "analysis") {
        console.log("✅ Analysis modified successfully");
        return {
          updatedAnalysis: parsed.data,
          metadata: parsed.metadata,
        };
      }

      // If asks for more clarification
      return {
        updatedAnalysis: currentAnalysis,
        needsMoreClarification: true,
        questions: parsed.questions,
      };
    } catch (error) {
      console.error("❌ Error modifying analysis:", error.message);
      throw error;
    }
  }

  /**
   * Build modify prompt
   * @private
   */
  buildModifyPrompt(currentAnalysis, clarification, historyContext) {
    return `You are a beekeeping expert AI.

TASK: Modify the existing analysis based on user's clarification.

CURRENT ANALYSIS:
${JSON.stringify(currentAnalysis, null, 2)}

USER CLARIFICATION:
${clarification}

${historyContext ? `CONVERSATION HISTORY:\n${historyContext}\n` : ""}

INSTRUCTIONS:
1. Analyze the user's clarification carefully
2. Extract specific values mentioned (cell number, frame details, health status, etc.)
3. Update the relevant fields in the analysis:
   - cell_id: If user mentions a cell/hive number, update this field
   - apiary_id: If user mentions apiary number
   - frames: If user mentions specific frame details
   - queen_status: If user mentions queen status
   - overall_health: If user mentions health status
   - Any other field the user specifically mentions
4. Keep all other fields unchanged

CRITICAL - CELL ID EXTRACTION:
- If user says "الخلية رقم ٧" or "cell is 7" → cell_id should be "7" or "7"
- If user says "خطأ، يجب أن يكون ٩" or "should be 9" → cell_id should be "9"
- Extract the NUMBER from the clarification and update cell_id

OUTPUT FORMAT (MUST BE VALID JSON):
{
  "apiary_id": "...",
  "inspection_date": "...",
  "cell_id": "UPDATED_VALUE_HERE",
  "total_frames": ...,
  "frames": [...],
  "queen_status": "...",
  "overall_health": "...",
  "description": "...",
  "alert_list": [],
  "confidence_score": 0.9
}

RULES:
- ALWAYS update cell_id if user mentions any cell/hive number
- Keep existing valid data unless clarification indicates otherwise
- notes is REQUIRED for each frame
- queen_status, overall_health, description are REQUIRED
- Return ONLY valid JSON`;
  }

  /**
   * Process clarification audio
   * @description Converts audio to text then modifies analysis
   * @param {string} audioBase64 - Audio encoded in Base64
   * @param {string} mimeType - File type
   * @param {object} currentAnalysis - Current analysis
   * @param {Array} chatHistory - Chat history
   * @returns {object} Result
   */
  async processClarificationAudio(
    audioBase64,
    mimeType,
    currentAnalysis,
    chatHistory = [],
  ) {
    this.getGenAI();

    try {
      console.log("🎙️  Processing clarification audio...");

      // 1. Convert audio to text
      const transcriptionPrompt = `Listen to this audio and transcribe it to Arabic text. The user is providing clarification or modification to a beekeeping inspection analysis.`;

      const transcriptionResponse = await this.genAI.models.generateContent({
        model: this.model,
        contents: [
          { inlineData: { data: audioBase64, mimeType } },
          { text: transcriptionPrompt },
        ],
      });

      let transcription = this.extractText(transcriptionResponse);

      if (!transcription) {
        throw new Error("Could not transcribe audio");
      }

      console.log("📝 Transcription:", transcription.substring(0, 200) + "...");

      // 2. Modify analysis with transcription
      const result = await this.modifyAnalysis(
        currentAnalysis,
        transcription,
        chatHistory,
      );

      return {
        transcription,
        ...result,
      };
    } catch (error) {
      console.error("❌ Error processing clarification audio:", error.message);
      throw error;
    }
  }

  /**
   * Generate content with custom context (for modifyAnalysis)
   * @param {Array} contents - Array of content parts with role and text
   * @param {object} generationConfig - Generation configuration
   * @returns {object} Gemini response
   */
  async generateContentWithContext(contents, generationConfig = {}) {
    this.getGenAI();

    try {
      console.log("🔄 Generating content with custom context...");

      const config = {
        responseMimeType:
          generationConfig.responseMimeType || "application/json",
        responseJsonSchema:
          generationConfig.responseJsonSchema || AGSFlatSchema,
      };

      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents,
        config,
      });

      return response;
    } catch (error) {
      console.error("❌ Error generating content:", error.message);
      throw error;
    }
  }
}

module.exports = AudioProcessor;
