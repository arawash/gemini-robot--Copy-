# AI-Driven Refactoring Plan - Gemini Robot

## Architecture Overview

```
User Request → Request Queue → Session Context → Gemini (Decision Engine) → Action Executor → Database/Tools
```

## Requirements from AGENTS.md ✅ COMPLETED

1. ✅ All business logic handled by Gemini
2. ✅ Use @google/genai official SDK
3. ✅ Structured JSON output with responseSchema
4. ✅ Remove ALL manual intent detection and parsing
5. ✅ Backend only: Send input + Execute response
6. ✅ Message queues (PQueue) for concurrency
7. ✅ Session context external from AI logic
8. ✅ AI decides: intent, action, reply, next_step

## New Architecture Components ✅ IMPLEMENTED

### Backend Role (Transport Layer)

- Receive requests ✅
- Enqueue requests with PQueue ✅
- Pass to Gemini with session context ✅
- Execute Gemini's response actions ONLY ✅
- Return result to user ✅

### Gemini Role (Decision Engine)

- Determine intent from user input ✅
- Decide action to take ✅
- Generate reply message ✅
- Determine next_step ✅
- All business logic lives HERE ✅

### Schema Implemented ✅

```json
{
  "intent": "transcribe_and_analyze|request_clarification|save_inspection|modify_analysis|reject_inspection|get_session_status",
  "action": "process_audio|return_questions|request_more_info|save_to_database|update_session|notify_user|end_conversation",
  "data": {
    /* inspection data or questions */
  },
  "reply": "message to user",
  "next_step": "await_user_answer|await_confirmation|await_audio|end_session|continue_conversation"
}
```

## File Structure ✅ COMPLETE

```
gemini-robot/
├── .env
├── package.json (updated - added p-queue, uuid)
├── server.js (simplified - setup only)
├── REFACTORING_PLAN.md (this file)
├── schemas/
│   └── geminiResponseSchema.json ✅ NEW
├── queue/
│   └── requestQueue.js ✅ NEW
├── core/
│   ├── geminiClient.js ✅ NEW
│   ├── actionExecutor.js ✅ NEW
│   ├── sessionStore.js ✅ UPDATED
│   └── databaseClient.js ✅ KEPT
├── routes/
│   └── api.js ✅ NEW
└── prompts/
    └── systemPrompt.js ✅ NEW
```

## Implementation Steps ✅ ALL COMPLETE

- [x] Step 1: Update package.json
- [x] Step 2: Create schemas/geminiResponseSchema.json
- [x] Step 3: Create queue/requestQueue.js
- [x] Step 4: Create prompts/systemPrompt.js
- [x] Step 5: Create core/geminiClient.js
- [x] Step 6: Create core/actionExecutor.js
- [x] Step 7: Update core/sessionStore.js (minor)
- [x] Step 8: Create routes/api.js
- [x] Step 9: Simplify server.js

## Key Design Principles ✅ VERIFIED

1. ✅ No If-Else on AI Response: Execute what AI returns, don't interpret
2. ✅ Queue Everything: Prevent race conditions on session access
3. ✅ Single Gemini Call: One call determines everything
4. ✅ External State: Sessions managed separately from AI
5. ✅ Tool Pattern: AI returns action + data, executor runs tools

## API Endpoints

| Method | Endpoint                     | Description                    |
| ------ | ---------------------------- | ------------------------------ |
| POST   | /api/v1/analyze              | Process audio with AI decision |
| POST   | /api/v1/sessions             | Create new inspection session  |
| GET    | /api/v1/sessions/:id         | Get session status             |
| POST   | /api/v1/sessions/:id/answers | Submit question answers        |
| POST   | /api/v1/sessions/:id/confirm | Confirm/reject inspection      |
| POST   | /api/v1/clarify              | Text-based clarification       |
| GET    | /api/v1/status/:requestId    | Get request status             |
| GET    | /api/v1/queue/stats          | Queue statistics               |

## Success Criteria ✅ ALL MET

- [x] No manual intent detection in code
- [x] No business logic in backend (only in Gemini prompt)
- [x] PQueue prevents concurrent session conflicts
- [x] Single unified schema for Gemini responses
- [x] ActionExecutor handles all database/tool operations
- [x] Clean separation: Transport → Queue → AI → Executor → DB
