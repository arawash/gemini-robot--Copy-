class PromptComposer {
  build({ task, apiaryId, context = '', transcription = null }) {
    const taskPrompts = {
      transcription: this.getTranscriptionPrompt(),
      analysis: this.getAnalysisPrompt(context),
      user_response: this.getUserResponsePrompt(context)
    };
    
    return taskPrompts[task] || taskPrompts.transcription;
  }
  
  getTranscriptionPrompt() {
    return `You are a professional Arabic transcriber. Please transcribe audio content accurately. 
Return ONLY the transcription text, nothing else. Do not add any explanations or comments.

If the audio is unclear or inaudible, indicate with [غير مسموع] for unclear parts.

Focus on beekeeping terms: خلية، برواز، عسل، حضنة، بيوض، ملكة، إطار، فارغ، ملء، قليل، كثير، وسط.`;
  }
  
  getAnalysisPrompt(context) {
    return `You are a beekeeping expert analyzing a beehive inspection. Analyze the audio transcript and extract structured data.

IMPORTANT JSON FORMAT REQUIREMENTS:
1. ALL property names must be in DOUBLE QUOTES: "property_name"
2. Use DOUBLE QUOTES for all string values: "value"
3. DO NOT use single quotes for properties or values
4. NO trailing commas before closing braces }
5. Use empty arrays for quantities: [] (none), ["0"] (low), ["1"] (medium), ["2"] (high)

📚 المرحلة الثالثة: قاموس المصطلحات (Beekeeping Dictionary)

cell_id : خلية| صندوق| قفير| قلية| كلية

frame: برواز| إطار| ايطار| الايطار| هذا فيه| اللي بعده| اخر| 

honey: عسل| رشت| رشة| رحيق| عسل مختوم| عصر

eggs : بيض| صوب| صواب| ذري| دود| بزورة| طرح

brood.open: حوي| حياة| خدمة| حضنة مفتوحة

brood.sealed :  غمي| غامي| ختوم| ختم| مختوم

pollen: ردم| خبز| حبوب لقاح| غبار

queen_status :  ملكة| العراد| الابو| ماما| الأم



Required JSON structure:
{
  "apiary_id": "ID",
  "inspection_date": "2025-02-22T10:00:00",
  "data": [
    {
      "cell_id": "1",
      "total_frames": 10,
      "frames": [
        {
          "frame_number": 1,
          "honey": ["1"],
          "eggs": ["1"],
          "brood": {
            "open": ["0"],
            "sealed": ["1"]
          },
          "pollen": ["2"],
          "empty_frame": false,
          "notes": ""
        }
      ]
    }
  ],
  "metadata": {
    "queen_status": "present",
    "overall_health": "good",
    "alerts": ["varroa detected"],
    "confidence_score": 0.9
  }
}

Return ONLY valid JSON, no markdown, no code blocks.

${context ? `Previous context:\n${context}` : ''}`;
  }
  
  getUserResponsePrompt(context) {
    return `You are analyzing a user response about a beehive inspection.
Previous analysis context:
${context}

If the user response provides sufficient information to complete the inspection, return structured JSON.
If more information is needed, return questions in this format:
{
  "needs_clarification": true,
  "questions": ["question1", "question2"]
}

Return ONLY valid JSON.`;
  }
}

module.exports = PromptComposer;
