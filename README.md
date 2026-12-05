# Project Echo — AI-Powered Organizational Memory & Intelligence Platform

Project Echo transforms scattered meetings, emails, project documents, technical discussions, architecture decisions, and incident histories into a centralized, searchable, interconnected, and reusable organizational brain.

---

## Core Capabilities

1. **Retrieve** — Hybrid dense semantic + BM25 lexical retrieval (`Reciprocal Rank Fusion`) across 80+ interconnected organizational records and newly ingested files.
2. **Understand** — Grounded AI Memory Assistant synthesizing 10-part structured answers (Direct Answer, Historical Context, Supporting Evidence, Source Documents, Meetings, Emails, Decisions, People, Timeline, Recommendations) with strict citation verification and an abstention guardrail.
3. **Connect** — Interactive `@xyflow/react` Knowledge Graph Explorer dynamically linking issues, meetings, emails, discussions, decisions, and final resolution reports.
4. **Reuse** — Cross-Project Knowledge Discovery, Historical Decision Intelligence (`ADR-001` through `ADR-010`), AI Organizational Insights, and Institutional Knowledge Preservation (including the New Employee Onboarding Assistant).

---

## Architecture & Runtime Implementation Notes

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Motion (`motion/react`), Lucide React, `@xyflow/react`, and `recharts` covering all 17 enterprise pages.
- **Backend & Storage**: Express + TypeScript (`server.ts`, `/server/*`) running on port 3000 with persistent SQLite (`node:sqlite` `DatabaseSync` at `data/echo.db`) implementing all 14 organizational collections (`organizations`, `users`, `departments`, `employees`, `projects`, `knowledge_records`, `documents`, `embeddings`, `relationships`, `decisions`, `search_history`, `conversations`, `ai_insights`, `activity_logs`) with strict `org_id` tenant isolation.
- **AI & Embeddings**: Server-side `@google/genai` integration using `gemini-4-hydrogen` for RAG reasoning, query rewriting, entity extraction, and insight generation, plus `gemini-embedding-2` and a 256-dimensional normalized semantic feature index for instant hybrid retrieval. *(Adapted from standalone Python FastAPI / MongoDB / Ollama to Node.js Express + SQLite + Gemini so the complete full-stack application runs natively inside this container on port 3000.)*
- **Document Parsing**: Real multipart uploads (`multer`) extracting text from PDF (`unpdf`), DOCX (`mammoth`), CSV (`csv-parse`), JSON, and TXT with SHA-256 duplicate protection.

---

## Project Structure

```
project-echo/
├── dataset/                # 80 synthetic records + projects/employees/decisions/relationships (JSON & CSV)
├── scripts/                # Deterministic dataset generator (generate_dataset.ts)
├── server/                 # Database schema/seeder, JWT auth, Gemini RAG engine, Express API routes
├── src/                    # React SPA (Layout, API client, Types, and all 17 frontend pages)
├── tests/                  # End-to-end API, search, graph, ingestion & isolation test suite
├── server.ts               # Unified Express + Vite entrypoint (port 3000)
└── .env.example            # Environment variable template
```

---

## Setup & Execution

### Linux / macOS
```bash
npm install
npm run dev
```

### Windows PowerShell
```powershell
npm install
$env:GEMINI_API_KEY="your_gemini_api_key"
npm run dev
```

Open `http://localhost:3000` and click **Sign in with Demo Admin (Elena Vance · VP Engineering)** (`elena.vance@nexora.io` / `EchoAdmin2026!`) or register a new user/organization.

### Run End-to-End Verification Suite
```bash
npx tsx tests/e2e.test.ts
```

---

## Hackathon Demonstration Walkthrough

1. **Seeded Memory**: Sign in as Elena Vance (`Nexora Systems`) — 80 interconnected records, 10 ADRs, and 199 graph edges are automatically indexed.
2. **AI Memory Assistant**: Ask *"Why did Project Alpha change its database architecture?"* to view the grounded 10-part answer citing `REC-001`, `REC-016`, `REC-031`, `REC-046`, `REC-066`, and `REC-076`.
3. **Knowledge Graph Explorer**: Click **Trace Project Alpha DB Migration (ADR-001)** to inspect the causal graph from meeting to final report.
4. **Cross-Project Discovery**: Open **Cross-Project Discovery** or ask *"Did any other project face a similar problem?"* to see how Project Beta reused Project Alpha's connection pooling fix (`REC-056` → `REC-059` / `ADR-004`).
5. **Project Memory Timeline & Preservation**: Inspect **Project Workspaces** and **Knowledge Preservation** to generate a grounded onboarding brief for new hires.
