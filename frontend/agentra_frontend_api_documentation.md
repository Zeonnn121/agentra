# Agentra Backend — Frontend API Documentation

**Base URL (Local Development):** `http://localhost:8080`  
**Content-Type:** `application/json` (except file uploads, which use `multipart/form-data`)  
**Authentication:** Stateless JWT (`Authorization: Bearer <accessToken>`)

---

## 1. Roles & Permissions Overview

| Role | Capabilities |
| :--- | :--- |
| **Public** | Company onboarding, User login |
| **`COMPANY_ADMIN`** | Full access: configure Gemini API key, update/activate AI agent, upload/reprocess/delete documents, view documents, manage team members, chat with agent |
| **`EMPLOYEE`** | Read-only & chat: view company agent, list/view company documents, chat with company AI agent |

> **Multi-Tenant Security Note:** The frontend **never** sends `companyId` in request bodies or query parameters for authenticated routes. The backend extracts `companyId`, `userId`, and `role` strictly from the verified JWT.

---

## 2. Standard Error Response Format

All `4xx` and `5xx` errors return a consistent JSON structure:

```json
{
  "timestamp": "2026-12-06T00:15:00.123456Z",
  "status": 400,
  "error": "Bad Request",
  "message": "File exceeds maximum allowed size of 10 MB.",
  "path": "/api/documents/upload",
  "validationErrors": {
    "email": "must be a well-formed email address"
  }
}
```

### Common HTTP Status Codes
- `400 Bad Request` — Validation error, missing file, unsupported file type, or invalid state.
- `401 Unauthorized` — Missing, expired, or invalid JWT token (redirect user to login).
- `403 Forbidden` — Role lacks permission (e.g., `EMPLOYEE` trying to upload a document) or agent is inactive.
- `404 Not Found` — Resource does not exist or belongs to another company.

---

## 3. Authentication & Onboarding

### 3.1 Register Company & Admin
Creates a new company tenant, its initial `COMPANY_ADMIN` user, and a default (inactive) AI agent.

- **Endpoint:** `POST /api/companies/register`
- **Auth:** Public

**Request Body:**
```json
{
  "companyName": "Acme Technologies",
  "adminName": "Admin User",
  "adminEmail": "admin@acmetech.com",
  "password": "StrongPassword123"
}
```

**Response (`201 Created`):**
```json
{
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "companyName": "Acme Technologies",
  "adminUserId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "adminEmail": "admin@acmetech.com",
  "role": "COMPANY_ADMIN"
}
```

---

### 3.2 Login
Authenticates a `COMPANY_ADMIN` or `EMPLOYEE` and returns a JWT access token.

- **Endpoint:** `POST /api/auth/login`
- **Auth:** Public

**Request Body:**
```json
{
  "email": "rahul.sharma@acmetech.com",
  "password": "StrongPassword123"
}
```

**Response (`200 OK`):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "userId": "c9f1a2b3-4d5e-6789-0abc-def123456789",
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "name": "Rahul Sharma",
  "email": "rahul.sharma@acmetech.com",
  "role": "EMPLOYEE"
}
```

---

## 4. AI Provider Configuration (BYOK — Gemini)

### 4.1 Save or Update Gemini API Key
Encrypts the company's Gemini API key (AES-256-GCM) and stores the selected model.

- **Endpoint:** `PUT /api/ai-config/gemini`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Request Body:**
```json
{
  "apiKey": "AIzaSy...",
  "modelName": "gemini-3.5-flash-lite"
}
```

**Response (`200 OK`):**
```json
{
  "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "provider": "GEMINI",
  "modelName": "gemini-3.5-flash-lite",
  "configured": true,
  "updatedAt": "2026-12-05T18:30:00Z"
}
```

> **Security Note:** The raw API key is never returned in any response.

---

### 4.2 Get Current Gemini Configuration
- **Endpoint:** `GET /api/ai-config/gemini`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Response (`200 OK`):** Same structure as `PUT /api/ai-config/gemini`.

---

## 5. AI Agent Management

### 5.1 Get Company Agent
Returns the company's AI agent profile and whether it is currently active.

- **Endpoint:** `GET /api/agents/me`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN`, `EMPLOYEE`)

**Response (`200 OK`):**
```json
{
  "id": "8e1f2a3b-4c5d-6e7f-8a9b-0c1d2e3f4a5b",
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "name": "Acme Support Bot",
  "systemPrompt": "You are Acme Technologies' senior cloud architect. Be concise and always sign off with — Acme AI.",
  "active": true,
  "createdAt": "2026-12-04T22:00:00Z",
  "updatedAt": "2026-12-05T10:15:00Z"
}
```

---

### 5.2 Update / Activate Company Agent
Updates the agent's display name, system prompt, and active toggle.

- **Endpoint:** `PATCH /api/agents/me`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Request Body:**
```json
{
  "name": "Acme Support Bot",
  "systemPrompt": "You are Acme Technologies' official AI assistant. Be concise and always sign off with — Acme AI.",
  "isActive": true
}
```

**Response (`200 OK`):** Same structure as `GET /api/agents/me`.

---

## 6. Document Management & RAG Ingestion

Supported file types: **`.pdf`**, **`.txt`**, **`.md`** (max **10 MB** per file).

### Document Status Lifecycle
1. `UPLOADED` — File saved in Supabase Storage; queued for background ingestion.
2. `PROCESSING` — Backend is extracting text, chunking, and generating 768-dim Gemini embeddings.
3. `COMPLETED` — Indexed in `pgvector` and immediately searchable in `POST /api/chat`.
4. `FAILED` — Ingestion failed; check `errorMessage` and allow the admin to retry via `reprocess`.

---

### 6.1 Upload Document
Uploads a file to private Supabase Storage and automatically triggers async RAG ingestion.

- **Endpoint:** `POST /api/documents/upload` *(alias: `POST /api/documents`)*
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)
- **Content-Type:** `multipart/form-data`
- **Form Field:** `file` (File)

**Response (`201 Created`):**
```json
{
  "id": "7b2c3d4e-5f6a-7b8c-9d0e-1f2a3b4c5d6e",
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "uploadedBy": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "fileName": "Employee_Handbook.pdf",
  "contentType": "application/pdf",
  "fileType": "PDF",
  "fileSize": 245120,
  "storagePath": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2/7b2c3d4e-5f6a-7b8c-9d0e-1f2a3b4c5d6e_Employee_Handbook.pdf",
  "status": "UPLOADED",
  "errorMessage": null,
  "createdAt": "2026-12-05T16:15:00Z",
  "updatedAt": "2026-12-05T16:15:00Z"
}
```

---

### 6.2 List Company Documents
Returns all documents belonging to the logged-in user's company, ordered newest first.

- **Endpoint:** `GET /api/documents`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN`, `EMPLOYEE`)

**Response (`200 OK`):** Array of document objects (same schema as `6.1`).

---

### 6.3 Get Single Document (Status Polling)
Use this endpoint to poll a newly uploaded or reprocessed document until `status` is `COMPLETED` or `FAILED`.

- **Endpoint:** `GET /api/documents/{id}`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN`, `EMPLOYEE`)

**Response (`200 OK`):** Single document object (same schema as `6.1`).

---

### 6.4 Reprocess Document
Re-downloads the file from Supabase Storage, deletes old chunks, and regenerates embeddings. Useful for retrying `FAILED` documents.

- **Endpoint:** `POST /api/documents/{id}/reprocess`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Response (`202 Accepted`):** Document object with `"status": "UPLOADED"` and `"errorMessage": null`.

---

### 6.5 Delete Document
Deletes the file from Supabase Storage and cascades deletion to all its `pgvector` chunks.

- **Endpoint:** `DELETE /api/documents/{id}`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Response:** `204 No Content`

---

## 7. Grounded RAG Chat

### 7.1 Send Chat Message
Embeds the user's question, retrieves top-K tenant-isolated chunks from `pgvector`, and generates a grounded Gemini response with source citations.

- **Endpoint:** `POST /api/chat`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN`, `EMPLOYEE`)

**Request Body:**
```json
{
  "message": "Who do I contact for IT support or payroll questions?"
}
```

**Response (`200 OK` — Grounded Answer):**
```json
{
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "agentId": "8e1f2a3b-4c5d-6e7f-8a9b-0c1d2e3f4a5b",
  "agentName": "Acme Support Bot",
  "modelUsed": "gemini-3.5-flash-lite",
  "reply": "Based on the company documents, the available contacts are:\n\n* **IT Support:** it-support@acme.example (Employee_Directory.pdf, Page 1)\n* **Payroll Questions:** payroll@acme.example (Employee_Directory.pdf, Page 1)\n\n— Acme AI",
  "grounded": true,
  "sources": [
    {
      "documentId": "7b2c3d4e-5f6a-7b8c-9d0e-1f2a3b4c5d6e",
      "fileName": "Employee_Directory.pdf",
      "pageNumber": 1,
      "similarityScore": 0.8412
    }
  ],
  "timestamp": "2026-12-05T19:00:00Z"
}
```

**Response (`200 OK` — No Relevant Company Documents Found):**
```json
{
  "companyId": "39adf0d2-c09a-4ef8-9bd9-f20e3536e2e2",
  "agentId": "8e1f2a3b-4c5d-6e7f-8a9b-0c1d2e3f4a5b",
  "agentName": "Acme Support Bot",
  "modelUsed": "gemini-3.5-flash-lite",
  "reply": "I could not find relevant information in your company's uploaded documents to answer that question.",
  "grounded": false,
  "sources": [],
  "timestamp": "2026-12-05T19:01:00Z"
}
```

---

## 8. Team Management (Company Admin)

All endpoints are scoped to the caller's company. `EMPLOYEE` requests receive `403 Forbidden`, and `SUPER_ADMIN` accounts cannot be managed through these endpoints.

### 8.1 List Team Members
Returns every user in the caller's company, oldest first.

- **Endpoint:** `GET /api/users`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Response (`200 OK`):** Array of user objects (same schema as the `user` object in `3.2`, including `isActive`).

---

### 8.2 Add Team Member
Creates an active user inside the caller's company. No invitation email is sent; the admin shares the password directly.

- **Endpoint:** `POST /api/users`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Request Body:**
```json
{
  "name": "Jordan Lee",
  "email": "jordan.lee@acme.example",
  "password": "AtLeast8Characters",
  "role": "EMPLOYEE"
}
```

**Response (`201 Created`):** User object with `"isActive": true`.

**Errors:** `409 Conflict` when the email already exists, `403 Forbidden` when `role` is `SUPER_ADMIN`, `400 Bad Request` for validation failures.

---

### 8.3 Update Team Member
Updates the member's name, role or active status. Omitted fields stay unchanged.

- **Endpoint:** `PATCH /api/users/{id}`
- **Auth:** `Bearer <token>` (`COMPANY_ADMIN` only)

**Request Body:**
```json
{
  "role": "COMPANY_ADMIN",
  "isActive": false
}
```

**Response (`200 OK`):** Updated user object.

**Errors:** `404 Not Found` when the member belongs to another company, `403 Forbidden` when trying to change your own role or deactivate yourself, or when assigning `SUPER_ADMIN`.

---

## 9. Frontend Integration Tips

1. **Markdown Rendering:** `POST /api/chat` returns Markdown in `reply` (newlines `\n`, bold `**text**`, bullet lists `*`). Render it with a Markdown component (such as `react-markdown`) rather than raw text.
2. **Citation Pills:** Render `sources[]` below each assistant message as badges (e.g., `Employee_Directory.pdf · p. 1`) whenever `grounded === true`.
3. **Upload Status Polling:** After `POST /api/documents/upload` returns `201`, poll `GET /api/documents/{id}` every `2–3` seconds until `status` becomes `COMPLETED` or `FAILED`.
4. **Role-Based UI:** Hide Admin settings (`/api/ai-config/gemini`, `PATCH /api/agents/me`, upload/delete/reprocess buttons) when `user.role === "EMPLOYEE"`.
5. **CORS:** Before calling `http://localhost:8080` from a browser frontend (e.g., `http://localhost:5173` or `http://localhost:3000`), ensure CORS is enabled in Spring Security (`SecurityConfig.java`).