# Agentra

**Multi-Tenant AI Agent-as-a-Service Platform** — Turn your company's internal documents and live MCP tool integrations into a private, citation-grounded AI assistant with hierarchical RBAC, multi-turn conversation memory, Bring-Your-Own-Key (BYOK) Gemini support, and a zero-dependency drop-in embeddable website widget.

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        SPA["React Admin & Team Portal<br/>(Vite + TypeScript + Tailwind v4)"]
        Widget["Drop-in Embeddable Widget<br/>(GET /widget.js · Shadow DOM)"]
    end

    subgraph Backend["Spring Boot 4.2.0 Backend (Java 21)"]
        Security["Security & Auth<br/>(JWT + Google OAuth2)"]
        RateLimit["Tiered Rate Limiter<br/>(Bucket4j + Caffeine)"]
        ChatEngine["Chat & Tool Loop<br/>(Memory + RAG + MCP)"]
        Ingest["Document Ingestion<br/>(PDFBox + Chunking + Embeddings)"]
    end

    subgraph Data["Supabase & External Services"]
        PG[("PostgreSQL + pgvector<br/>(Tenants, RBAC, Chunks, Sessions)")]
        Storage[("Supabase Storage<br/>(PDF, TXT, MD files)")]
        Gemini["Google Gemini API<br/>(Chat + gemini-embedding-001)"]
        MCP["External MCP Servers<br/>(Live Tool Integrations)"]
    end

    SPA --> Security
    Widget --> Security
    Security --> RateLimit
    RateLimit --> ChatEngine
    RateLimit --> Ingest
    ChatEngine --> PG
    ChatEngine --> Gemini
    ChatEngine --> MCP
    Ingest --> Storage
    Ingest --> Gemini
    Ingest --> PG
```

---

## Key Features

- **Multi-Tenant Isolation & Hierarchical RBAC**
  - Strict `companyId` tenant isolation across users, documents, agents, chat sessions, and MCP servers.
  - Four clearance tiers: `SUPER_ADMIN` (platform directory), `COMPANY_ADMIN` (level `3`), `MANAGER` (level `2`), `EMPLOYEE` (level `1`), plus anonymous widget visitors (level `0`).
  - Document-level access control (`PUBLIC`, `INTERNAL`, `MANAGER`, `ADMIN_ONLY`), optional `department` scoping, and `ownerUserId` for personal documents.

- **Grounded RAG Pipeline (`pgvector`)**
  - Supports `.pdf` (Apache PDFBox 3.0.8), `.txt`, and `.md` uploads up to 10 MB stored in Supabase Storage.
  - Asynchronous chunking (`chunk-size=1000`, `chunk-overlap=200`) and embedding via `gemini-embedding-001` (768 dimensions).
  - Pre-filters vector search in PostgreSQL by `company_id`, `COMPLETED` status, `min_clearance_level`, `department`, and `owner_user_id`.
  - Returns source citations (`documentId`, `fileName`, `pageNumber`, `similarityScore`) alongside every grounded reply.

- **Multi-Turn Conversation Memory**
  - Persists `chat_sessions` and `chat_messages` in PostgreSQL with strict ownership checks (authenticated `userId` or anonymous `visitorToken`).
  - Prepends a 10-message sliding window to Gemini while storing only final user/assistant turns and serialized citations.
  - Full history listing, per-session deletion, and "Clear all history" support in both the dashboard and `widget.js`.

- **Bring Your Own Key (BYOK) Gemini Config**
  - Each tenant configures its own Gemini API key and model name; keys are encrypted at rest and never returned by read endpoints.

- **MCP (Model Context Protocol) Integrations**
  - `COMPANY_ADMIN` can register external HTTP/SSE MCP servers, store encrypted `Authorization` headers, test connectivity/tool discovery (`POST /api/mcp-servers/{id}/test`), and control whether tools are exposed to public widget visitors.

- **Zero-Dependency Drop-In Embeddable Widget (`/widget.js`)**
  - Served directly by the Spring Boot backend and mounted inside an open **Shadow DOM** so host website CSS cannot leak into the widget.
  - Supports `PUBLIC`, `EMPLOYEE_ONLY`, and `HYBRID` auth modes, per-agent `allowedOrigins` enforcement, email/password + Google OAuth2 sign-in, and automatic `sessionStorage` conversation restoration.

- **Tiered API Rate Limiting**
  - Powered by **Bucket4j 8.23.0** and bounded **Caffeine** caches (`maximumSize=50_000`, 15-minute access expiry) with `X-Rate-Limit-Remaining` and `429 Too Many Requests` (`Retry-After`) responses.
  - Separate limits for auth/login (per IP), widget chat (per IP & per `embedKey`), authenticated chat (per `userId` & per `companyId`), and document uploads (per `companyId`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 21, Spring Boot 4.2.0, Spring Security, Spring Data JPA, Hibernate, Maven Wrapper |
| **Database & Storage** | PostgreSQL with `pgvector` (Supabase), Supabase Storage |
| **AI & Document Processing** | Google Gemini REST API (`generateContent` + `gemini-embedding-001`), Apache PDFBox 3.0.8 |
| **Auth & Security** | JJWT `0.13.0` (Stateless Bearer JWT), Google OAuth2 (`tokeninfo`), AES encryption for BYOK/MCP secrets |
| **Rate Limiting** | Bucket4j `8.23.0` (`bucket4j_jdk17-core`), Caffeine |
| **Frontend** | React 19, TypeScript, Vite 8, React Router 7, Tailwind CSS v4, Lucide React, `react-markdown`, `oxlint` |
| **Embeddable Widget** | Vanilla ES5/IIFE JavaScript (`widget.js`) with Shadow DOM isolation |

---

## Project Structure

```text
Agentra/
├── backend/
│   ├── application.properties                  # Server, RAG, CORS, MCP, and rate-limit config
│   ├── api.md                                  # Complete HTTP API reference
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/agentra/backend/
│       │   ├── admin/                          # Super-admin authentication
│       │   ├── agent/                          # Assistant config, embed keys, authMode
│       │   ├── aiconfig/                       # Encrypted Gemini BYOK configuration
│       │   ├── chat/                           # ChatController, ChatService, GeminiClient, sessions/messages
│       │   ├── common/                         # GlobalExceptionHandler & shared exceptions
│       │   ├── company/                        # Tenant registration & lookup
│       │   ├── document/                       # Upload, ingestion, RBAC metadata
│       │   ├── embedding/                      # Gemini embedding client
│       │   ├── mcp/                            # MCP server config, SSRF guard, tool loader
│       │   ├── rag/                            # Vector chunk storage & pgvector search
│       │   ├── security/                       # SecurityConfig, JwtService, RateLimitFilter/Service
│       │   ├── tool/                           # Built-in AgentTool registry
│       │   ├── user/                           # Auth, Google OAuth2, team & access management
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
        ├── App.tsx                             # Routes & RoleGuard protection
        ├── context/                            # AuthContext, ToastContext
        ├── lib/                                # Typed API client, session storage, formatting, nav
        ├── components/                         # AppShell, FileDropzone, SourceCitations, etc.
        └── pages/                              # ChatPage, DocumentsPage, TeamPage, McpServersPage, etc.
```

---

## Core Workflows

1. **Workspace Onboarding**:
   - Register a company via `POST /api/companies` (creates the company and a default inactive assistant with an `embedKey`).
   - Register the initial `COMPANY_ADMIN` via `POST /api/auth/register` and sign in at `/login`.
   - Configure the company's Gemini key & model in **AI Config (BYOK)**, then activate the assistant and set `authMode` / `allowedOrigins` in **Agent Settings**.

2. **Document Ingestion & Retrieval**:
   - `COMPANY_ADMIN` or `MANAGER` uploads `.pdf`, `.txt`, or `.md` files with `accessLevel`, optional `department`, and optional `ownerUserId`.
   - Documents transition through `UPLOADED` -> `PROCESSING` -> `COMPLETED` (or `FAILED` with error details and reprocess support).
   - Queries via `POST /api/chat` or `POST /api/widget/{embedKey}/chat` execute Gemini with `search_company_documents`, `list_company_documents`, `get_my_profile`, and active `mcp_*` tools.

3. **Embedding the Widget on Any Website**:
   Add a single `<script>` tag to any tenant webpage:
   ```html
   <script
     src="http://localhost:8080/widget.js"
     data-embed-key="ag_pub_your_embed_key"
   ></script>
   ```
   Optional attributes: `data-api-base`, `data-position` (`bottom-right` or `bottom-left`), and `data-accent` (hex color).

---

## Getting Started

### 1. Database Migrations (Supabase PostgreSQL)
Run the SQL migration scripts in `backend/src/main/resources/db/` in your Supabase SQL Editor (after your base schema for `companies`, `users`, `agents`, `documents`, `document_chunks`, `ai_configs`, and `mcp_servers` is in place):
- `backend/src/main/resources/db/V2__rbac_and_google_oauth.sql`
- `backend/src/main/resources/db/V3__conversation_memory.sql`

### 2. Backend Setup (`backend/`)
Create `backend/.env` with your environment variables:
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

Compile and start the Spring Boot server (runs on `http://localhost:8080`):
```powershell
cd backend
.\mvnw.cmd clean compile
.\mvnw.cmd spring-boot:run
```

### 3. Frontend Setup (`frontend/`)
Configure `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:8080
# Optional: enable Google Sign-In button on /login
VITE_GOOGLE_CLIENT_ID=
```

Install dependencies and start the Vite dev server (runs on `http://localhost:5173`):
```powershell
cd frontend
npm install
npm run dev
```

Useful scripts:
- `npm run lint` — Run `oxlint`
- `npm run build` — Type-check (`tsc -b`) and build production assets to `frontend/dist/`

### 4. Testing the Embeddable Widget Demo
Serve `frontend/demo` on `http://localhost:5500`:
```powershell
python -m http.server 5500 --directory frontend/demo
```
Open `http://localhost:5500/embed-test.html` (after replacing `REPLACE_WITH_EMBED_KEY` with your agent's `embedKey` and ensuring `http://localhost:5500` is allowed in **Agent Settings**).

---

## API Documentation

Full endpoint specifications, request/response schemas, validation rules, and error payloads are documented in [`backend/api.md`](backend/api.md).
