# Agentra

**Multi-Tenant AI Agent-as-a-Service Platform** — Turn your company's internal documents and live MCP tool integrations into a private, citation-grounded AI assistant with hierarchical RBAC, multi-turn conversation memory, Bring-Your-Own-Key (BYOK) Gemini support, tiered rate limiting, and a zero-dependency drop-in website widget.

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
  - [Grounded RAG Pipeline (`pgvector`)](#grounded-rag-pipeline-pgvector)
  - [Multi-Turn Conversation Memory](#multi-turn-conversation-memory)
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

Agentra lets multiple organizations onboard onto a single platform while keeping every company's data, AI credentials, team members, knowledge base, chat sessions, and external tools strictly isolated by `companyId`.

Organizations can:
1. Upload PDF, plain text, and Markdown documents with granular clearance tiers, department scoping, and personal document ownership.
2. Connect their own encrypted Google Gemini API key (BYOK) and select their preferred Gemini model.
3. Attach external Model Context Protocol (MCP) servers so the assistant can invoke live company tools alongside document retrieval.
4. Use the built-in React team portal or embed the assistant onto any external company website using a single `<script>` tag (`/widget.js`) with Shadow DOM isolation.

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
        Chat["Chat & Agent Loop<br/>(Memory + RAG + Tool Execution)"]
        Ingest["Async Document Ingestion<br/>(PDFBox + Chunking + Embeddings)"]
    end

    subgraph Infra["Supabase & External Services"]
        PG[("PostgreSQL + pgvector<br/>(Tenants, RBAC, Chunks, Sessions)")]
        Storage[("Supabase Storage<br/>(Raw PDF / TXT / MD)")]
        Gemini["Google Gemini API<br/>(generateContent + gemini-embedding-001)"]
        MCP["External MCP Servers<br/>(Live HTTP/SSE Tool Endpoints)"]
    end

    SPA --> CORS
    Widget --> CORS
    CORS --> Auth
    Auth --> RL
    RL --> Chat
    RL --> Ingest
    Chat --> PG
    Chat --> Gemini
    Chat --> MCP
    Ingest --> Storage
    Ingest --> Gemini
    Ingest --> PG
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

| Role / Actor | Clearance | Documents | Chat & Memory | Team & Workspace | MCP & AI Config |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | — | No tenant access | No tenant access | View all companies (`GET /api/companies`) | — |
| **`COMPANY_ADMIN`** | `3` | Upload any tier, edit access (`PATCH`), reprocess, delete | Chat, view/delete own sessions | Create/update users, roles, departments, status | Full BYOK Gemini, Agent settings, MCP CRUD & test |
| **`MANAGER`** | `2` | Read `PUBLIC`/`INTERNAL`/`MANAGER` (dept-matched); upload up to `MANAGER` in own dept | Chat, view/delete own sessions | — | Read agent config |
| **`EMPLOYEE`** | `1` | Read `PUBLIC` & `INTERNAL` (dept-matched + personal `ownerUserId`) | Chat, view/delete own sessions | — | Read agent config |
| **Anonymous Visitor** | `0` | `PUBLIC` only (via widget in `PUBLIC`/`HYBRID` mode) | Widget chat & `visitorToken` session memory | — | — |

### Grounded RAG Pipeline (`pgvector`)

- **Supported Formats**: `.pdf` (extracted via Apache PDFBox 3.0.8), `.txt`, and `.md` up to `10 MB`.
- **Chunking & Embeddings**: Splits text into `1000`-character chunks with `200`-character overlap (`max-pdf-pages=500`), embedded in batches of `50` using `gemini-embedding-001` (`768` dimensions).
- **5-Condition Vector Pre-Filtering**: Every similarity search (`top-k=5`, `similarity-threshold=0.50`) pre-filters inside PostgreSQL before ranking:
  1. `company_id = :companyId`
  2. `status = 'COMPLETED'`
  3. `min_clearance_level <= :userClearance`
  4. `department IS NULL OR department = :userDepartment`
  5. `owner_user_id IS NULL OR owner_user_id = :userId`
- **Instant RBAC Updates**: `PATCH /api/documents/{id}/access` updates `accessLevel`, `department`, and `ownerUserId` immediately without re-embedding.

### Multi-Turn Conversation Memory

- **Schema**: `chat_sessions` and `chat_messages` (with `ON DELETE CASCADE` from companies, agents, users, and sessions).
- **Sliding Window**: When `sessionId` is supplied, the backend loads up to the last **10 messages** in chronological order (`USER` -> `"user"`, `ASSISTANT` -> `"model"`), appends the new prompt, and persists only the final user prompt, final assistant reply, and serialized `sources_json` (skipping intermediate `functionCall`/`functionResponse` payloads).
- **Strict Ownership Guard**: Authenticated sessions are scoped to `(companyId, userId)`; anonymous widget sessions are scoped to `(companyId, userId IS NULL, visitorToken)`. Cross-user or cross-tenant access returns `404 Not Found`.

### Built-In Tools & MCP Integrations

- **Built-in Tools**: `search_company_documents`, `list_company_documents`, and `get_my_profile` (authenticated users only).
- **Dynamic MCP Tools**: Admins can register external MCP servers (`/api/mcp-servers`), encrypt `Authorization` headers at rest, run live tool discovery (`POST /api/mcp-servers/{id}/test`), and expose tools prefixed with `mcp_` to Gemini's function-calling loop (up to 5 tool turns per request).
- **SSRF Protection**: Controlled via `agentra.mcp.allow-localhost` (`true` for local dev, set `false` in production to block localhost/private IPs).

### Drop-In Shadow DOM Widget (`widget.js`)

Served directly from `GET /widget.js` and mounted in an open **Shadow DOM** (`#agentra-widget-host`) with `:host { all: initial; }` so host CSS cannot break widget styling.

| Script Attribute | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `data-embed-key` | Yes | — | Public `ag_pub_...` key for the tenant's agent |
| `data-api-base` | No | Script origin | Override backend base URL |
| `data-position` | No | `bottom-right` | `bottom-right` or `bottom-left` |
| `data-accent` | No | `#2563eb` | Hex accent color for launcher, buttons, and bubbles |

**Adaptive Widget Auth Modes**:
- `PUBLIC`: Immediate anonymous chat, no login UI.
- `EMPLOYEE_ONLY`: Locks composer and prompts for email/password or Google Sign-In (`POST /api/widget/{embedKey}/auth/login` or `/auth/oauth/google`).
- `HYBRID`: Immediate visitor chat with an **Employee Sign In** toggle in the header; clears `sessionId` and on-screen messages on sign-in/sign-out to prevent thread mixing.

### Tiered API Rate Limiting

Implemented with **Bucket4j** + bounded **Caffeine** cache (`maximumSize=50_000`, `expireAfterAccess=15m`):

| Route | Scope / Bucket Key | Default Limit | Response Headers |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/*`, `POST /api/widget/*/auth/*` | `auth:{ip}` | `10 / min` | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/widget/{embedKey}/chat` | `widget-chat-ip:{ip}` & `widget-chat-key:{embedKey}` | `15 / min` (IP), `100 / min` (key) | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/chat` | `chat-user:{userId}` & `chat-company:{companyId}` | `30 / min` (user), `200 / min` (company) | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |
| `POST /api/documents`, `/upload` | `doc-upload:{companyId}` | `10 / min` | `X-Rate-Limit-Remaining`, `Retry-After` on `429` |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 21, Spring Boot 4.2.0, Spring Security, Spring Data JPA, Hibernate, Bean Validation, Maven Wrapper |
| **Database & Storage** | PostgreSQL with `pgvector` (Supabase), Supabase Storage REST API |
| **AI & Document Processing** | Google Gemini REST API (`generateContent`, `gemini-embedding-001`), Apache PDFBox 3.0.8 |
| **Auth & Encryption** | JJWT `0.13.0`, Google OAuth2 (`tokeninfo`), AES encryption for Gemini & MCP credentials |
| **Rate Limiting** | Bucket4j `8.23.0` (`bucket4j_jdk17-core`), Caffeine |
| **Frontend** | React 19.3, TypeScript 7, Vite 8.4, React Router 7, Tailwind CSS v4, Lucide React, `react-markdown`, `oxlint` |
| **Embeddable Widget** | Zero-dependency IIFE JavaScript (`widget.js`) + Shadow DOM |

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
│       │   ├── admin/                          # Super-admin auth controller & service
│       │   ├── agent/                          # Agent config, embedKey, authMode, allowedOrigins
│       │   ├── aiconfig/                       # Encrypted Gemini BYOK config
│       │   ├── chat/                           # ChatController, ChatService, GeminiClient, sessions & messages
│       │   ├── common/                         # GlobalExceptionHandler & domain exceptions
│       │   ├── company/                        # Company registration & lookup
│       │   ├── document/                       # Upload, async ingestion, RBAC metadata
│       │   ├── embedding/                      # Gemini embedding client
│       │   ├── mcp/                            # MCP server CRUD, SSRF validator, tool loader
│       │   ├── rag/                            # Vector chunk persistence & pgvector similarity search
│       │   ├── security/                       # SecurityConfig, JwtService, RateLimitFilter/Service
│       │   ├── tool/                           # Built-in AgentTool registry
│       │   ├── user/                           # Auth, Google OAuth2, team & role/department management
│       │   └── widget/                         # Public widget config, auth, chat & session endpoints
│       └── resources/
│           ├── db/
│           │   ├── V2__rbac_and_google_oauth.sql
│           │   └── V3__conversation_memory.sql
│           └── static/
│               └── widget.js                   # Drop-in Shadow DOM widget bundle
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
        ├── lib/                                # Typed API client, session helpers, formatting, nav
        ├── components/                         # AppShell, FileDropzone, SourceCitations, Badge, etc.
        └── pages/                              # ChatPage, DocumentsPage, TeamPage, McpServersPage, etc.
```

---

## End-to-End Workflows

1. **Tenant Onboarding & Configuration**
   - Register a workspace via `POST /api/companies` (creates the company + default inactive agent with an `embedKey`).
   - Register the first `COMPANY_ADMIN` via `POST /api/auth/register` and sign in at `/login`.
   - Save your encrypted Gemini API key and model in **AI Config (BYOK)**, then activate the agent and configure `authMode` / `allowedOrigins` in **Agent Settings**.

2. **Knowledge Base Ingestion & RBAC**
   - `COMPANY_ADMIN` or `MANAGER` uploads documents with `accessLevel`, `department`, and optional `ownerUserId`.
   - Documents move from `UPLOADED` -> `PROCESSING` -> `COMPLETED` (the UI polls every 3s until settled).
   - Admins can adjust `accessLevel`, `department`, or `ownerUserId` anytime without re-embedding.

3. **Multi-Turn Chat & Tool Loop**
   - User or widget visitor sends a message (optionally with `sessionId`).
   - Backend loads the last 10 messages, merges built-in + active `mcp_*` tools, runs up to 5 Gemini tool-calling turns, persists the turn, and returns the reply with `sessionId` and `sources`.

---

## Getting Started

### Prerequisites

- **Java 21+** (Maven Wrapper `./mvnw` / `.\mvnw.cmd` is included)
- **Node.js 20+** and `npm`
- **Supabase project** (PostgreSQL with `pgvector` extension enabled + Storage bucket)
- **Google Gemini API key** (configured per tenant in the UI)

### 1. Database Setup (Supabase PostgreSQL)

Ensure your base tables (`companies`, `users`, `agents`, `documents`, `document_chunks`, `ai_configs`, `mcp_servers`) exist, then execute the migrations in the Supabase SQL Editor in order:
1. [`backend/src/main/resources/db/V2__rbac_and_google_oauth.sql`](backend/src/main/resources/db/V2__rbac_and_google_oauth.sql)
2. [`backend/src/main/resources/db/V3__conversation_memory.sql`](backend/src/main/resources/db/V3__conversation_memory.sql)

### 2. Backend Configuration & Run

Create `backend/.env`:

```env
DB_HOST=your-postgres-host
DB_PORT=5432
DB_NAME=postgres
DB_USERNAME=postgres
DB_PASSWORD=your-db-password

JWT_SECRET=your-256-bit-or-longer-jwt-secret
JWT_EXPIRATION_MS=86400000
ENCRYPTION_KEY=your-32-byte-encryption-key

SUPER_ADMIN_USERNAME=superadmin
SUPER_ADMIN_PASSWORD=your-super-admin-password

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=agentra-documents

# Optional: enable Google OAuth2 sign-in
GOOGLE_OAUTH_CLIENT_ID=
```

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
| **Team & Access** | `/api/users` | `GET/POST /api/users`, `PATCH /api/users/{id}`, `PATCH /api/users/{userId}/access` |
| **Agent & AI Config** | `/api/agents`, `/api/ai-config` | `GET/PATCH /api/agents/me`, `GET/PUT /api/ai-config/gemini` |
| **Documents (RBAC)** | `/api/documents` | `POST /api/documents/upload`, `GET /api/documents`, `PATCH /api/documents/{id}/access`, `POST /api/documents/{id}/reprocess`, `DELETE /api/documents/{id}` |
| **MCP Integrations** | `/api/mcp-servers` | `GET/POST /api/mcp-servers`, `PATCH/DELETE /api/mcp-servers/{id}`, `POST /api/mcp-servers/{id}/test` |
| **Chat & Memory** | `/api/chat` | `POST /api/chat`, `GET /api/chat/sessions`, `GET /api/chat/sessions/{id}/messages`, `DELETE /api/chat/sessions/{id}`, `DELETE /api/chat/sessions` |
| **Embeddable Widget** | `/widget.js`, `/api/widget/{embedKey}` | `GET /widget.js`, `GET /config`, `POST /auth/login`, `POST /auth/oauth/google`, `POST /chat`, `GET/DELETE /sessions/{id}` |

For full request/response JSON schemas, validation rules, and error payloads, see [`backend/api.md`](backend/api.md).
