# AGENTS.md - Developer Guide for Gemini Robot

This file provides guidance for agentic coding agents working in this repository.

## Project Overview

Gemini Robot is a Node.js/Express server that processes beekeeping audio inspections using Google Gemini API. It transcribes audio and returns structured JSON data about hive inspections.

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **AI**: Google Gemini API (`@google/genai`)
- **Package Manager**: npm

You are a senior Node.js architect.

Your task is to refactor my existing codebase to become AI-driven using Google Gemini.

Requirements:

1. All business logic must be handled by Gemini.
2. Use @google/genai official SDK.
3. Use structured JSON output with responseSchema.
4. Remove all manual intent detection and parsing.
5. The backend should only:
   - Send user input + context to Gemini
   - Execute the structured response
6. Use message queues for concurrency control.
7. Maintain session context separately from AI logic.
8. The AI should decide:
   - intent
   - actions
   - reply message
   - next step

Refactor my codebase to follow this architecture:
User → Queue → Session Context → Gemini (structured) → Action Executor


Refactor this project to be fully AI-driven using Google Gemini.

Instructions:

- Remove all business rules and conditional logic.
- Replace logic with a single Gemini call using @google/genai SDK.
- Enforce structured JSON output using responseSchema.
- The schema must include:
    intent
    action
    data
    reply
    next_step
- The system must execute only what Gemini returns.
- Keep session state external.
- Implement message queue (PQueue) to prevent race conditions.
- Follow clean architecture principles.

Return the new folder structure and full updated code.


Convert this project into an AI Agent architecture.

Gemini must act as:
- Decision engine
- State machine
- Flow controller

The backend must act as:
- Tool executor
- Database adapter
- Transport layer

Implement tool-calling if appropriate.

