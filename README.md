# Agentra

**Multi-Tenant AI Agent-as-a-Service Platform** — Turn your company's internal documents, web pages, and live MCP tool integrations into a private, citation-grounded AI assistant with hierarchical RBAC, multi-turn conversation memory, real-time SSE streaming, multi-provider Bring-Your-Own-Key (BYOK) LLM support, analytics & audit logging, tiered rate limiting, and a zero-dependency drop-in website widget.

![Java 21](https://img.shields.io/badge/Java-21-007396?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot 4.2.0](https://img.shields.io/badge/Spring%20Boot-4.2.0-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![PostgreSQL pgvector](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
  - [High-Level System Architecture](#high-level-system-architecture)
  - [Security & Request Filter Chain](#security--request-filter-chain)
- [Core Capabilities](#core-capabilities)
  - [Multi-Tenant Isolation & Hierarchical RBAC](#multi-tenant-isolation--hierarchical-rbac)
  - [Multi-Provider BYOK AI Support](#multi-provider-byok-ai-support)
  - [Knowledge Ingestion & Hybrid Search (`pgvector` + `tsvector`)](#knowledge-ingestion--hybrid-search-pgvector--tsvector)
  - [Real-Time SSE Streaming](#real-time-sse-streaming)
  - [Multi-Turn Conversation Memory & Message Feedback](#multi-turn-conversation-memory--message-feedback)
  - [Admin Analytics & Enterprise Audit Logging](#admin-analytics--enterprise-audit-logging)
  - [Built-In Tools & MCP Integrations](#built-in-tools--mcp-integrations)
  - [Drop-In Shadow DOM Widget (`widget.js`)](#drop-in-shadow-dom-widget-widgetjs)
  - [Tiered API Rate Limiting](#tiered-api-rate-limiting)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [End-to-End Workflows](#end-to-end-workflows)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Database Setup (Supabase PostgreSQL)](#1-database-setup-supabase-postgresql)
  - [2. Backend Configuration & Run](#2-backend-configuration--run)
  - [3. Frontend Configuration & Run](#3-frontend-configuration--run)
  - [4. Testing the Embeddable Widget Demo](#4-testing-the-embeddable-widget-demo)
- [API Reference](#api-reference)

---

## Overview

Agentra lets multiple organizations onboard onto a single platform while keeping every company's data, AI credentials, team members, knowledge base, chat sessions, audit logs, and external tools strictly isolated by `companyId`.

Organizations can:
1. Ingest `.pdf`, `.docx`, `.txt`, `.md`, `.csv` files and web URLs with granular clearance tiers, department scoping, and personal document ownership.
2. Bring their own encrypted API key and choose **any LLM provider or model** — Google Gemini, OpenAI, Anthropic Claude, Groq, OpenRouter, Mistral, DeepSeek, local Ollama, or any custom OpenAI-compatible endpoint.
3. Attach external Model Context Protocol (MCP) servers so the assistant can invoke live company tools alongside hybrid document retrieval.
4. Track usage, token spend, latency, satisfaction rate (👍/👎), and security/RBAC audit events in the **Analytics & Audit** dashboard.
5. Stream real-time responses in the React team portal or embed the assistant onto any external website with a single `<script>` tag (`/widget.js`) isolated inside an open Shadow DOM.

---

## Architecture

### High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Surfaces"]
        SPA["React Admin & Team Portal<br/>(Vite + TypeScript + Tailwind v4)"]
        Widget["Drop-in Embeddable Widget<br/>(GET /widget.js · Open Shadow DOM)"]
    end

    subgraph Backend["Spring Boot 4.2.0 Backend (Java 21)"]
        CORS["Split CORS Policy<br/>(Dashboard Origins vs. Per-Tenant Widget Origins)"]
        Auth["Stateless Auth<br/>(JJWT 0.13.0 + Google OAuth2)"]
        RL["Tiered Rate Limiter<br/>(Bucket4j 8.23 + Caffeine)"]
        Chat["Multi-Provider Chat & SSE Stream<br/>(Memory + Hybrid RAG + Tool Loop)"]
        Ingest["Async Document & URL Ingestion<br/>(PDFBox + POI + Jsoup + Embeddings)"]
        Audit["Analytics & Audit Service<br/>(Telemetry + audit_logs)"]
    end

    subgraph Infra["Supabase & External Services"]
        PG[("PostgreSQL + pgvector + tsvector<br/>(Tenants, RBAC, Chunks, Sessions, Audit)")]
        Storage[("Supabase Storage<br/>(Raw Files)")]
        LLMs["BYOK LLM Providers<br/>(Gemini / OpenAI / Anthropic / Groq / OpenRouter / Ollama / Custom)"]
        MCP["External MCP Servers<br/>(Live HTTP/SSE Tool Endpoints)"]
    end

    SPA --> CORS
    Widget --> CORS
    CORS --> Auth
    Auth --> RL
    RL --> Chat
    RL --> Ingest
    RL --> Audit
    Chat --> PG
    Chat --> LLMs
    Chat --> MCP
    Ingest --> Storage
    Ingest --> LLMs
    Ingest --> PG
    Audit --> PG
```

### Security & Request Filter Chain

Every HTTP request passes through a stateless Spring Security pipeline:

```mermaid
flowchart LR
    Req["Incoming Request"] --> Cors["CorsFilter<br/>(Split Dashboard / Widget)"]
    Cors --> Jwt["JwtAuthenticationFilter<br/>(Populates AuthenticatedUser)"]
    Jwt --> Rate["RateLimitFilter<br/>(Bucket4j + Caffeine)"]
    Rate --> Authz["Authorization Rules<br/>(Role & Endpoint Guards)"]
    Authz --> Ctrl["Controller / Service<br/>(Tenant & Ownership Checks)"]
```

- **Split CORS**: Dashboard routes (`/**`) are restricted to `agentra.cors.allowed-origins` with credentials enabled; widget routes (`/api/widget/**`) allow `*` at the HTTP layer while `WidgetService` enforces each agent's `allowedOrigins` whitelist in Java.
- **Filter Order**: `RateLimitFilter` runs **after** `JwtAuthenticationFilter` so authenticated routes can enforce per-`userId` and per-`companyId` buckets directly from `SecurityContextHolder`.

---

## Core Capabilities

### Multi-Tenant Isolation & Hierarchical RBAC

| Role / Actor | Clearance | Documents | Chat & Memory | Analytics & Audit | Team & Workspace | MCP & AI Config |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | — | No tenant access | No tenant access | — | View all companies (`GET /api/companies`) | — |
| **`COMPANY_ADMIN`** | `3` | Upload/scrape any tier, edit access (`PATCH`), reprocess, delete | Chat (SSE), view/delete own sessions, feedback | View analytics & `audit_logs` (`/api/admin/*`) | Create/update users, roles, departments, status | Full multi-provider BYOK, Agent settings, MCP CRUD & test |
| **`MANAGER`** | `2` | Read `PUBLIC`/`INTERNAL`/`MANAGER` (dept-matched); upload up to `MANAGER` in own dept | Chat (SSE), view/delete own sessions, feedback | — | — | Read agent config |
| **`EMPLOYEE`** | `1` | Read `PUBLIC` & `INTERNAL` (dept-matched + personal `ownerUserId`) | Chat (SSE), view/delete own sessions, feedback | — | — | Read agent config |
| **Anonymous Visitor** | `0` | `PUBLIC` only (via widget in `PUBLIC`/`HYBRID` mode) | Widget chat (SSE) & `visitorToken` session memory, feedback | — | — | — |

### Multi-Provider BYOK AI Support

Each tenant can configure and switch between **any supported LLM platform and model** (encrypted at rest in `ai_provider_configs`):

| Provider (`AiProvider`) | Default Base URL | API Key Required | Protocol |
| :--- | :--- | :---: | :--- |
| **`GEMINI`** | `https://generativelanguage.googleapis.com` | Yes | Native Gemini REST + SSE |
| **`OPENAI`** | `https://api.openai.com/v1` | Yes | OpenAI Chat Completions + SSE |
| **`ANTHROPIC`** | `https://api.anthropic.com` | Yes | Anthropic Messages API + SSE |
| **`GROQ`** | `https://api.groq.com/openai/v1` | Yes | OpenAI-Compatible + SSE |
| **`OPENROUTER`** | `https://openrouter.ai/api/v1` | Yes | OpenAI-Compatible + SSE |
| **`MISTRAL`** | `https://api.mistral.ai/v1` | Yes | OpenAI-Compatible + SSE |
| **`DEEPSEEK`** | `https://api.deepseek.com/v1` | Yes | OpenAI-Compatible + SSE |
| **`OLLAMA`** | `http://localhost:11434/v1` | No | OpenAI-Compatible + SSE |
| **`OPENAI_COMPATIBLE`** | Custom `baseUrl` (Together, Fireworks, vLLM, LM Studio, xAI, etc.) | Optional | OpenAI-Compatible + SSE |

- Full **function/tool calling** and **real-time SSE streaming** work across all providers (`GeminiClientService`, `OpenAiCompatibleClientService`, and `AnthropicClientService`).
- Use `PUT /api/ai-config` to upsert & activate any provider, `GET /api/ai-config` to fetch the active config, `GET /api/ai-config/providers` to list supported providers and configured status, and `DELETE /api/ai-config/{provider}` to remove a config. Legacy `GET/PUT /api/ai-config/gemini` endpoints remain supported.
- **Note on Embeddings:** RAG vector embeddings currently use `gemini-embedding-001` (`768` dimensions). You can switch **chat** to any provider/model freely while keeping a Gemini key saved for document embeddings.

### Knowledge Ingestion & Hybrid Search (`pgvector` + `tsvector`)

- **Supported Sources**: `.pdf` (Apache PDFBox), `.docx` (Apache POI), `.txt`, `.md`, `.csv`, and Web URL scraping (Jsoup) up to `10 MB` per file.
- **Chunking & Embeddings**: Splits text into `1000`-character chunks with `200`-character overlap (`max-pdf-pages=500`), embedded in batches of `50` using `gemini-embedding-001` (`768` dimensions).
- **Hybrid Search (RRF)**: Combines `pgvector` semantic similarity and PostgreSQL `tsvector` Full-Text Search (with GIN index) using Reciprocal Rank Fusion.
- **5-Condition Vector Pre-Filtering**: Every search (`top-k=5`, `similarity-threshold=0.50`) pre-filters inside PostgreSQL before ranking:
  1. `company_id = :companyId`
  2. `status = 'COMPLETED'`
  3. `min_clearance_level <= :userClearance`
  4. `department IS NULL OR department = :userDepartment`
  5. `owner_user_id IS NULL OR owner_user_id = :userId`
- **Instant RBAC Updates**: `PATCH /api/documents/{id}/access` updates `accessLevel`, `department`, and `ownerUserId` immediately without re-embedding.

### Real-Time SSE Streaming

Both the React dashboard (`POST /api/chat/stream`) and embeddable widget (`POST /api/widget/{embedKey}/chat/stream`) stream Server-Sent Events (`text/event-stream`):
- `event: status` → `{"message": "Searching company documents..."}`
- `event: token` → `{"text": "<incremental chunk>"}`
- `event: done` → `{"messageId": "...", "sessionId": "...", "usedRag": true/false, "sources": [...], "timestamp": "..."}`
- `event: error` → `{"message": "<safe error message>"}`

Synchronous JSON endpoints (`POST /api/chat` and `POST /api/widget/{embedKey}/chat`) remain available unchanged.

### Multi-Turn Conversation Memory & Message Feedback

- **Schema**: `chat_sessions` and `chat_messages` (with `ON DELETE CASCADE` from companies, agents, users, and sessions).
- **Sliding Window**: Loads up to the last **10 messages** in chronological order for multi-turn context, persisting only final user/assistant turns and serialized `sources_json`.
- **Strict Ownership Guard**: Authenticated sessions are scoped to `(companyId, userId)`; anonymous widget sessions are scoped to `(companyId, userId IS NULL, visitorToken)`. Cross-user or cross-tenant access returns `404 Not Found`.
- **Message Feedback (👍 / 👎)**: Both the React **Test Chat Playground** and `widget.js` let users vote (`"UP"`, `"DOWN"`, or `"NONE"` to toggle off) via `POST /api/chat/messages/{messageId}/feedback` and `POST /api/widget/{embedKey}/messages/{messageId}/feedback`.

### Admin Analytics & Enterprise Audit Logging

- **Analytics Dashboard (`/analytics` in React UI, `GET /api/admin/analytics?days=30`)** — `COMPANY_ADMIN` only:
  - Date-range selector (`7d`, `30d`, `90d`).
  - KPI cards: Total Chats (replies & sessions), Satisfaction Rate (`thumbsUpRate%` + 👍/👎 breakdown), Tokens Used (prompt vs. completion), and Avg Response Time.
  - Daily Chat Volume bar chart with hover tooltips and Top Cited Documents ranked list.
- **Immutable Audit Logs (`GET /api/admin/audit-logs?action=&page=0&size=20`)** — `COMPANY_ADMIN` only:
  - Tracks `LOGIN_SUCCESS`, `LOGIN_FAILED`, `OAUTH_LOGIN_SUCCESS`, `DOCUMENT_UPLOADED`, `DOCUMENT_URL_INGESTED`, `DOCUMENT_ACCESS_CHANGED`, `DOCUMENT_DELETED`, `USER_ROLE_CHANGED`, and `RATE_LIMIT_BLOCKED`.
  - Filterable by action, color-coded pills, actor email/role badge, parsed details summary, IP address, and pagination.

### Built-In Tools & MCP Integrations

- **Built-in Tools**: `search_company_documents`, `list_company_documents`, and `get_my_profile` (authenticated users only).
- **Dynamic MCP Tools**: Admins can register external MCP servers (`/api/mcp-servers`), encrypt `Authorization` headers at rest, run live tool discovery (`POST /api/mcp-servers/{id}/test`), and expose tools prefixed with `mcp_` to any LLM provider's tool-calling loop (up to 5 tool turns per request).
- **SSRF Protection**: Controlled via `agentra.mcp.allow-localhost` (`true` for local dev, set `false` in production to block localhost/private IPs).

### Drop-In Shadow DOM Widget (`widget.js`)

Served directly from `GET /widget.js` and mounted in an open **Shadow DOM** (`#agentra-widget-host`) with `:host { all: initial; }` so host CSS cannot break widget styling.

| Script Attribute | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `data-embed-key` | Yes | — | Public `ag_pub_...` key for the tenant's agent |
| `data-api-base` | No | Script origin | Override backend base URL |
| `data-position` | No | `bottom-right` | `bottom-right` or `bottom-left` |
| `data-accent` | No | `#2563eb` | Hex accent color for launcher, buttons, and bubbles |

**Features**:
- Adaptive Auth Modes: `PUBLIC`, `EMPLOYEE_ONLY`, and `HYBRID` (email/password + Google Sign-In).
- Real-time SSE streaming with live tool status indicators and `AbortController` cancellation on Clear Chat / Sign Out.
- Citation pills, session restore across refreshes, and inline 👍/👎 feedback buttons.

### Tiered API Rate Limiting

Implemented with **Bucket4j** + bounded **Caffeine** cache (`maximumSize=50_000`, `expireAfterAccess=15m`):

| Route | Scope / Bucket Key | Default Limit | Response Headers |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/*`, `POST /api/widget/*/auth/*` | `auth:{ip}` | `10 / min` | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/widget/{embedKey}/chat(/stream)` | `widget-chat-ip:{ip}` & `widget-chat-key:{embedKey}` | `15 / min` (IP), `100 / min` (key) | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/chat(/stream)` | `chat-user:{userId}` & `chat-company:{companyId}` | `30 / min` (user), `200 / min` (company) | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/documents`, `/upload`, `/url` | `doc-upload:{companyId}` | `10 / min` | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 21, Spring Boot 4.2.0, Spring Security, Spring Data JPA, Hibernate, Bean Validation, Maven Wrapper |
| **Database & Storage** | PostgreSQL with `pgvector` + `tsvector` FTS (Supabase), Supabase Storage REST API |
| **AI Providers** | Google Gemini, OpenAI, Anthropic Claude, Groq, OpenRouter, Mistral, DeepSeek, Ollama, Custom OpenAI-Compatible |
| **Document Parsing** | Apache PDFBox (`.pdf`), Apache POI (`.docx`), Jsoup (Web URL scraping) |
| **Auth & Encryption** | JJWT `0.13.0`, Google OAuth2 (`tokeninfo`), AES encryption for BYOK API keys & MCP credentials |
| **Rate Limiting** | Bucket4j `8.23.0` (`bucket4j_jdk17-core`), Caffeine |
| **Frontend** | React 19.3, TypeScript 7, Vite 8.4, React Router 7, Tailwind CSS v4, Lucide React, `react-markdown`, `oxlint` |
| **Embeddable Widget** | Zero-dependency IIFE JavaScript (`widget.js`) + Open Shadow DOM + Fetch SSE |

---

## Project Structure

```text
Agentra/
├── backend/
│   ├── application.properties                  # Server, DB, RAG, CORS, MCP & rate-limit properties
│   ├── api.md                                  # Detailed HTTP API reference
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/agentra/backend/
│       │   ├── admin/                          # Super-admin auth + Admin Analytics & Audit endpoints
│       │   ├── agent/                          # Agent config, embedKey, authMode, allowedOrigins
│       │   ├── aiconfig/                       # Multi-provider encrypted BYOK config & metadata
│       │   ├── audit/                          # AuditAction, AuditLog entity/repo/service
│       │   ├── chat/                           # ChatController, ChatService, Gemini/OpenAI/Anthropic clients, sessions & feedback
│       │   ├── common/                         # GlobalExceptionHandler & domain exceptions
│       │   ├── company/                        # Company registration & lookup
│       │   ├── document/                       # Upload, URL scraping, async ingestion, RBAC metadata
│       │   ├── embedding/                      # Gemini embedding client
│       │   ├── mcp/                            # MCP server CRUD, SSRF validator, tool loader
│       │   ├── rag/                            # Chunking, extraction, pgvector + tsvector hybrid search
│       │   ├── security/                       # SecurityConfig, JwtService, RateLimitFilter/Service
│       │   ├── tool/                           # Built-in AgentTool registry (Gemini/OpenAI/Anthropic schemas)
│       │   ├── user/                           # Auth, Google OAuth2, team & role/department management
│       │   └── widget/                         # Public widget config, auth, chat/stream, sessions & feedback
│       └── resources/
│           ├── db/
│           │   ├── V2__rbac_and_google_oauth.sql
│           │   ├── V3__conversation_memory.sql
│           │   ├── V4__broader_ingestion_and_hybrid_search.sql
│           │   ├── V5__audit_logs_and_telemetry.sql
│           │   └── V6__multi_provider_ai_config.sql
│           └── static/
│               └── widget.js                   # Drop-in Shadow DOM streaming widget bundle
└── frontend/
    ├── package.json
    ├── index.html
    ├── demo/                                   # Standalone HTML pages simulating tenant websites
    │   ├── embed-test.html                     # 1-line <script> embed test with conflicting host CSS
    │   ├── acme-demo.html
    │   ├── apex-dynamics.html
    │   ├── nova-systems.html
    │   └── vertex-labs-demo.html
    └── src/
        ├── App.tsx                             # Router & RoleGuard routes
        ├── context/                            # AuthContext, ToastContext
        ├── lib/                                # Typed API client (REST + SSE), session helpers, nav
        ├── components/                         # AppShell, FileDropzone, SourceCitations, Badge, etc.
        └── pages/                              # ChatPage, AnalyticsAuditPage, DocumentsPage, TeamPage, etc.
```

---

## End-to-End Workflows

1. **Tenant Onboarding & Multi-Provider AI Config**
   - Register a workspace via `POST /api/companies` (creates the company + default inactive agent with an `embedKey`).
   - Register the first `COMPANY_ADMIN` via `POST /api/auth/register` and sign in at `/login`.
   - Save an encrypted API key and model for any provider (`PUT /api/ai-config`), keeping a Gemini key configured if using RAG vector embeddings.
   - Activate the agent and configure `authMode` / `allowedOrigins` in **Agent Settings**.

2. **Knowledge Base Ingestion & RBAC**
   - `COMPANY_ADMIN` or `MANAGER` uploads files (`.pdf`, `.docx`, `.txt`, `.md`, `.csv`) or submits a Web URL with `accessLevel`, `department`, and optional `ownerUserId`.
   - Documents transition from `UPLOADED` -> `PROCESSING` -> `COMPLETED` and are searchable via hybrid `pgvector` + `tsvector` retrieval.

3. **Streaming Multi-Turn Chat, Feedback & Analytics**
   - Users or widget visitors stream messages via `/api/chat/stream` or `/api/widget/{embedKey}/chat/stream`.
   - Backend loads the last 10 messages, merges built-in + active `mcp_*` tools, runs up to 5 tool-calling turns against the company's active provider, persists the reply with token/latency telemetry, and returns `messageId` for 👍/👎 feedback.
   - Admins review usage, citations, satisfaction, and security events in **Analytics & Audit** (`/analytics`).

---

## Getting Started

### Prerequisites

- **Java 21+** (Maven Wrapper `./mvnw` / `.\mvnw.cmd` is included)
- **Node.js 20+** and `npm`
- **Supabase project** (PostgreSQL with `pgvector` extension enabled + Storage bucket)
- **LLM API key** (or local Ollama) — plus a Google Gemini API key for vector embeddings

### 1. Database Setup (Supabase PostgreSQL)

Ensure your base tables (`companies`, `users`, `agents`, `documents`, `document_chunks`, `ai_provider_configs`, `mcp_server_configs`) exist, then execute the migrations in the Supabase SQL Editor in order:
1. [`backend/src/main/resources/db/V2__rbac_and_google_oauth.sql`](backend/src/main/resources/db/V2__rbac_and_google_oauth.sql)
2. [`backend/src/main/resources/db/V3__conversation_memory.sql`](backend/src/main/resources/db/V3__conversation_memory.sql)
3. [`backend/src/main/resources/db/V4__broader_ingestion_and_hybrid_search.sql`](backend/src/main/resources/db/V4__broader_ingestion_and_hybrid_search.sql)
4. [`backend/src/main/resources/db/V5__audit_logs_and_telemetry.sql`](backend/src/main/resources/db/V5__audit_logs_and_telemetry.sql)
5. [`backend/src/main/resources/db/V6__multi_provider_ai_config.sql`](backend/src/main/resources/db/V6__multi_provider_ai_config.sql)

### 2. Backend Configuration & Run

Create `backend/.env` (**never commit `.env` to Git**):

```env
# Use Supabase Session Pooler (port 5432) on IPv4-only networks
DB_HOST=aws-1-<region>.pooler.supabase.com
DB_PORT=5432
DB_NAME=postgres
DB_USERNAME=postgres.<project-ref>
DB_PASSWORD=your-db-password

JWT_SECRET=your-256-bit-or-longer-jwt-secret
JWT_EXPIRATION_MS=86400000
ENCRYPTION_KEY=your-32-byte-encryption-key

SUPER_ADMIN_USERNAME=superadmin
SUPER_ADMIN_PASSWORD=your-super-admin-password

SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=agentra-documents

# Optional: enable Google OAuth2 sign-in
GOOGLE_OAUTH_CLIENT_ID=
```

> **Tip:** Supabase's direct host (`db.<project-ref>.supabase.co`) is IPv6-only unless you have the IPv4 add-on. On IPv4-only Wi-Fi/ISPs, copy the **Session pooler** host and `postgres.<project-ref>` username from Supabase → **Connect**.

Compile and start the backend (`http://localhost:8080`):

```powershell
cd backend
.\mvnw.cmd clean compile
.\mvnw.cmd spring-boot:run
```

### 3. Frontend Configuration & Run

Configure `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8080
# Optional: render Google Sign-In button on /login
VITE_GOOGLE_CLIENT_ID=
```

Install dependencies and start the Vite dev server (`http://localhost:5173`):

```powershell
cd frontend
npm install
npm run dev
```

Available frontend scripts:
- `npm run dev` — Start Vite dev server
- `npm run lint` — Run `oxlint`
- `npm run build` — Run TypeScript check (`tsc -b`) and build `frontend/dist/`

### 4. Testing the Embeddable Widget Demo

Serve `frontend/demo` on `http://localhost:5500`:

```powershell
python -m http.server 5500 --directory frontend/demo
```

Open `http://localhost:5500/embed-test.html` (replace `REPLACE_WITH_EMBED_KEY` with your agent's `embedKey`, and ensure `http://localhost:5500` is included in **Allowed widget origins** or left blank).

---

## API Reference

| Area | Base Path | Key Endpoints |
| :--- | :--- | :--- |
| **Auth & Onboarding** | `/api/auth`, `/api/companies` | `POST /api/companies`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/oauth/google`, `GET /api/auth/me` |
| **Super Admin** | `/api/super-admin`, `/api/companies` | `POST /api/super-admin/login`, `GET /api/companies` |
| **Admin Analytics & Audit** | `/api/admin` | `GET /api/admin/analytics?days=30`, `GET /api/admin/audit-logs?action=&page=0&size=20` |
| **Team & Access** | `/api/users` | `GET/POST /api/users`, `PATCH /api/users/{id}`, `PATCH /api/users/{userId}/access` |
| **Agent & AI Config** | `/api/agents`, `/api/ai-config` | `GET/PATCH /api/agents/me`, `GET/PUT /api/ai-config`, `GET /api/ai-config/providers`, `DELETE /api/ai-config/{provider}`, `GET/PUT /api/ai-config/gemini` |
| **Documents (RBAC)** | `/api/documents` | `POST /api/documents/upload`, `POST /api/documents/url`, `GET /api/documents`, `PATCH /api/documents/{id}/access`, `POST /api/documents/{id}/reprocess`, `DELETE /api/documents/{id}` |
| **MCP Integrations** | `/api/mcp-servers` | `GET/POST /api/mcp-servers`, `PATCH/DELETE /api/mcp-servers/{id}`, `POST /api/mcp-servers/{id}/test` |
| **Chat, Streaming & Feedback** | `/api/chat` | `POST /api/chat`, `POST /api/chat/stream`, `GET /api/chat/sessions`, `GET /api/chat/sessions/{id}/messages`, `POST /api/chat/messages/{id}/feedback`, `DELETE /api/chat/sessions/{id}`, `DELETE /api/chat/sessions` |
| **Embeddable Widget** | `/widget.js`, `/api/widget/{embedKey}` | `GET /widget.js`, `GET /config`, `POST /auth/login`, `POST /auth/oauth/google`, `POST /chat`, `POST /chat/stream`, `POST /messages/{id}/feedback`, `GET/DELETE /sessions/{id}` |

For full request/response JSON schemas, validation rules, and error payloads, see [`backend/api.md`](backend/api.md).
