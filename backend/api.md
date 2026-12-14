# Backend API reference

This document describes the HTTP endpoints implemented by the Spring Boot backend controllers. Paths are relative to the backend host; no fixed API base URL is configured here.

## Conventions

- JSON endpoints use `Content-Type: application/json` and return JSON unless noted otherwise.
- Authenticated endpoints require `Authorization: Bearer <accessToken>`.
- Roles are `SUPER_ADMIN`, `COMPANY_ADMIN`, `MANAGER`, and `EMPLOYEE` (anonymous widget visitors operate at clearance level `0`).
- `{id}` values are UUIDs. `{embedKey}` is the agent's public widget embed key.
- Dates are ISO-8601 offset date-times. The backend returns error responses for invalid requests and denied access; see [Errors](#errors).

## Authentication and company setup

### `POST /api/companies`

Publicly registers a company and creates its default, initially inactive assistant.

Request:

```json
{
  "name": "Acme",
  "slug": "acme"
}
```

`name` must be 2–100 characters. `slug` must be 2–60 lowercase letters/digits separated by single hyphens.

Returns **201 Created** with `{ "company": CompanyResponse, "defaultAgent": AgentSummaryResponse }`. A duplicate slug returns **409 Conflict**.

### `POST /api/auth/register`

Publicly registers a user in an existing company. `SUPER_ADMIN` cannot be assigned through this endpoint.

Request:

```json
{
  "companyId": "company-uuid",
  "name": "Alex User",
  "email": "alex@example.com",
  "password": "password123",
  "role": "COMPANY_ADMIN"
}
```

`name` must be 2–100 characters, `email` must be valid and at most 150 characters, and `password` must be 8–72 characters. `role` must be `COMPANY_ADMIN`, `MANAGER`, or `EMPLOYEE`.

Returns **201 Created** with a `UserResponse`. The password is not returned. Unknown company returns **404**; duplicate email returns **409**.

### `POST /api/auth/login`

Authenticates a company user and issues a bearer token.

Request: `{ "email": "alex@example.com", "password": "password123" }`

Returns **200 OK**:

```json
{
  "accessToken": "…",
  "tokenType": "Bearer",
  "expiresInMs": 3600000,
  "user": {
    "id": "user-uuid",
    "companyId": "company-uuid",
    "name": "Alex User",
    "email": "alex@example.com",
    "role": "COMPANY_ADMIN",
    "department": "Engineering",
    "oauthProvider": "LOCAL",
    "isActive": true,
    "createdAt": "2026-01-01T10:00:00Z",
    "updatedAt": "2026-01-01T10:00:00Z"
  }
}
```

Invalid credentials or an inactive account return **401 Unauthorized**.

### `POST /api/auth/oauth/google`

Authenticates a pre-registered company user using a Google ID token (SPA and embedded-widget friendly; CORS permits `*` origins). The backend verifies the token with Google (`tokeninfo`), checks that `aud` matches `agentra.oauth.google.client-id` and `email_verified` is `true`, and links `oauthProvider` (`"GOOGLE"`) and `oauthSubject` on first login.

Request:

```json
{
  "idToken": "<google_id_token>"
}
```

Returns **200 OK** with the same `AuthResponse` shape as `POST /api/auth/login`.

If the verified Google email is not pre-registered in a company workspace, returns **403 Forbidden** (unregistered accounts are never auto-created). Invalid or unverified Google tokens or inactive accounts return **401 Unauthorized**.

### `POST /api/super-admin/login`

Authenticates the configured super-admin account. This is separate from company-user login.

Request: `{ "username": "…", "password": "…" }`

Returns **200 OK** with `accessToken`, `tokenType` (`Bearer`), `expiresInMs`, `username`, and `role` (`SUPER_ADMIN`). Invalid credentials return **401 Unauthorized**.

### `GET /api/auth/me`

Returns the current authenticated principal: `userId`, `companyId`, `email`, and `role`. Requires a valid bearer token.

Returns **200 OK**.

## Companies

### `GET /api/companies`

Lists all companies. Requires `SUPER_ADMIN`.

Returns **200 OK** with an array of `CompanyResponse` objects (`id`, `name`, `slug`, `createdAt`, `updatedAt`).

### `GET /api/companies/me`

Returns the authenticated company. Requires `COMPANY_ADMIN`.

Returns **200 OK** with a `CompanyResponse`.

### `GET /api/companies/{id}`

Returns a company by UUID. A `SUPER_ADMIN` may view any company; a company user may view only their own company.

Returns **200 OK** with a `CompanyResponse`; an unknown company returns **404**, and cross-company access returns **403**.

## Team members

All `/api/users` routes require `COMPANY_ADMIN`. Team operations are scoped to the caller's company.

### `GET /api/users`

Lists company members in creation order.

Returns **200 OK** with an array of `UserResponse` objects: `id`, `companyId`, `name`, `email`, `role`, `department`, `oauthProvider`, `isActive`, `createdAt`, and `updatedAt`.

### `POST /api/users`

Creates a team member in the caller's company.

Request:

```json
{
  "name": "Jamie User",
  "email": "jamie@example.com",
  "password": "password123",
  "role": "EMPLOYEE",
  "department": "Engineering"
}
```

Validation rules for name, email, password, and role are the same as `POST /api/auth/register`; `SUPER_ADMIN` is not allowed. `department` is optional (maximum 100 characters).

Returns **201 Created** with the new `UserResponse`. Duplicate email returns **409 Conflict**.

### `PATCH /api/users/{id}`

Updates a team member in the caller's company. All request properties are optional; include only fields to change.

Request example: `{ "name": "Jamie Smith", "role": "MANAGER", "department": "Engineering", "isActive": true }`

`name`, if supplied, must be 2–100 characters. `department`, if supplied, must be at most 100 characters. `role` cannot be `SUPER_ADMIN`. A user cannot change their own role or deactivate their own account.

Returns **200 OK** with the updated `UserResponse`; missing/out-of-company member returns **404**; prohibited changes return **403**.

### `PATCH /api/users/{userId}/access`

Updates a team member's `role` and `department` within the caller's company. Requires `COMPANY_ADMIN`.

Request:

```json
{
  "role": "MANAGER",
  "department": "Engineering"
}
```

`role` is required (`EMPLOYEE`, `MANAGER`, or `COMPANY_ADMIN`; `SUPER_ADMIN` is prohibited). `department` is optional (maximum 100 characters; `null` or blank clears the department). An admin cannot change their own role.

Returns **200 OK** with the updated `UserResponse`; missing/out-of-company member returns **404**; prohibited changes return **403**.

## Assistant configuration

### `GET /api/agents/me`

Returns the assistant configuration for the authenticated user's company. Requires `COMPANY_ADMIN`, `MANAGER`, or `EMPLOYEE`.

Returns **200 OK** with an `AgentSummaryResponse`: `id`, `companyId`, `name`, `systemPrompt`, `isActive`, `embedKey`, `allowedOrigins`, `authMode`, `createdAt`, and `updatedAt`.

### `PATCH /api/agents/me`

Updates (or creates, if absent) the company's assistant. Requires `COMPANY_ADMIN`.

Request:

```json
{
  "name": "Acme Assistant",
  "systemPrompt": "Answer questions clearly and accurately.",
  "isActive": true,
  "allowedOrigins": "https://acme.example",
  "authMode": "HYBRID"
}
```

`name` and `systemPrompt` are required (maximum 120 and 8,000 characters, respectively); `isActive` is required. `allowedOrigins` is optional, maximum 2,000 characters, and accepts comma-separated origins. `authMode` is optional and accepts `PUBLIC`, `EMPLOYEE_ONLY`, or `HYBRID` (case-insensitive).

Returns **200 OK** with the updated `AgentSummaryResponse`.

### `GET /api/ai-config/gemini`

Returns the caller company's Gemini configuration. Requires `COMPANY_ADMIN`.

Returns **200 OK** with `id`, `companyId`, `provider`, `modelName`, `apiKeyConfigured`, `createdAt`, and `updatedAt`. The API key itself is never returned. If not configured, returns **404**.

### `PUT /api/ai-config/gemini`

Creates or replaces the caller company's Gemini configuration. Requires `COMPANY_ADMIN`.

Request:

```json
{
  "apiKey": "your-gemini-api-key",
  "modelName": "gemini-model-name"
}
```

`apiKey` is required (10–256 characters); `modelName` is required (maximum 100 characters). The key is encrypted for storage.

Returns **200 OK** with the same shape as the GET endpoint; it includes only whether a key is configured, not the key.

## Chat

### `POST /api/chat`

Sends a message to the caller company's active assistant. Requires `COMPANY_ADMIN`, `MANAGER`, or `EMPLOYEE`.

Request: `{ "message": "What is our vacation policy?" }`

`message` is required and must be at most 16,000 characters. The assistant can search uploaded company documents (pre-filtered in `pgvector` by company, `COMPLETED` status, user clearance level, department, and `ownerUserId`) and invoke authorized tools; the response indicates whether it used document sources.

Returns **200 OK** with `companyId`, `agentId`, `agentName`, `modelUsed`, `reply`, `grounded`, `sources`, and `timestamp`. Each source has `documentId`, `fileName`, `pageNumber`, and `similarityScore`. An inactive assistant is denied (**403**); missing assistant or Gemini configuration returns **404**.

## Documents

All document routes are scoped to the authenticated user's company. Listing and reading require `COMPANY_ADMIN`, `MANAGER`, or `EMPLOYEE` (filtered by the caller's clearance level, department, and `userId`); uploading requires `COMPANY_ADMIN` or `MANAGER`; updating access metadata, deleting, and reprocessing require `COMPANY_ADMIN`.

### `POST /api/documents` and `POST /api/documents/upload`

Uploads a document using `multipart/form-data` with a required `file` part and optional RBAC metadata parts:

- `file` (required): PDF, plain text (`.txt`), or Markdown (`.md`), up to 10 MB.
- `accessLevel` (optional): `PUBLIC` (`0`), `INTERNAL` (`1`, default), `MANAGER` (`2`), or `ADMIN_ONLY` (`3`).
- `department` (optional): Department name (e.g., `Engineering`). If omitted (`null`/blank), the document is accessible across departments for its clearance tier.
- `ownerUserId` (optional): UUID of a user in the same company for personal documents (e.g., individual payslips).

Role rules on upload:
- `COMPANY_ADMIN` can assign any `accessLevel`, `department`, or `ownerUserId`.
- `MANAGER` cannot upload `ADMIN_ONLY` documents (**403 Forbidden**) and is restricted to their own `department` (defaults to the manager's department if omitted; specifying a different department returns **403 Forbidden**).

The document is stored and queued for ingestion after the request transaction commits.

Returns **201 Created** with a `DocumentResponse`: `id`, `companyId`, `uploadedBy`, `fileName`, `contentType`, `fileType`, `fileSize`, `storagePath`, `status`, `accessLevel`, `minClearanceLevel`, `department`, `ownerUserId`, `errorMessage`, `createdAt`, and `updatedAt`. Unsupported or invalid uploads return **400**; files over 10 MB return **413**.

### `GET /api/documents`

Lists the caller company's documents accessible to the caller (enforcing `minClearanceLevel <= userClearance`, `department`, and `ownerUserId` rules), newest first.

Returns **200 OK** with an array of `DocumentResponse` objects.

### `GET /api/documents/{id}`

Returns one document belonging to the caller's company that the caller has clearance to view.

Returns **200 OK** with a `DocumentResponse`; missing, out-of-company, or unauthorized document returns **404**.

### `PATCH /api/documents/{id}/access`

Updates a document's RBAC metadata immediately without re-embedding. Requires `COMPANY_ADMIN`.

Request:

```json
{
  "accessLevel": "MANAGER",
  "department": "Engineering",
  "ownerUserId": null
}
```

`accessLevel` is required (`PUBLIC`, `INTERNAL`, `MANAGER`, or `ADMIN_ONLY`). `department` is optional (maximum 100 characters; `null` or blank clears it). `ownerUserId`, if provided, must belong to the caller's company.

Returns **200 OK** with the updated `DocumentResponse`; missing/out-of-company document returns **404**.

### `DELETE /api/documents/{id}`

Deletes a company document, its stored file, and associated indexed chunks.

Returns **204 No Content**; missing or out-of-company document returns **404**.

### `POST /api/documents/{id}/reprocess`

Resets the document's processing state and queues ingestion again. A document already being processed cannot be reprocessed.

Returns **202 Accepted** with a `DocumentResponse`; missing document returns **404**, and already-processing document returns **400**.

## Embeddable widget

Widget endpoints are public and use the `{embedKey}` rather than a user token. If the assistant has configured allowed origins, requests must include an `Origin` header matching one of them. Chat authorization also follows the configured assistant `authMode`; `EMPLOYEE_ONLY` requires a signed-in user from the same company.

### `GET /api/widget/{embedKey}/config`

Gets the assistant's public widget settings.

Returns **200 OK** with `agentName`, `active`, and `authMode`. Unknown embed key returns **404**; a disallowed/missing required origin returns **403**.

### `POST /api/widget/{embedKey}/chat`

Sends a message through the widget. Request body is the same `{ "message": "..." }` shape and validation as `POST /api/chat`. An optional bearer token (standard or Google OAuth2) may be supplied for authenticated widget modes; anonymous visitors have clearance level `0` (`PUBLIC` documents only), while authenticated users receive their role's clearance (`1`–`3`), `department`, and `userId` document filtering.

Returns **200 OK** with `agentName`, `reply`, `grounded`, `sources`, and `timestamp`. Each source has `documentId`, `fileName`, `pageNumber`, and `similarityScore`. The assistant must be active; origin, authentication-mode, and company-membership restrictions apply.

## Errors

Application errors generally use this shape:

```json
{
  "timestamp": "2026-01-01T10:00:00Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed for one or more fields.",
  "path": "/api/example",
  "validationErrors": {
    "field": "validation message"
  }
}
```

Validation failures return **400** with per-field `validationErrors`. Other common statuses are **401** (missing/invalid authentication or credentials), **403** (insufficient permission), **404** (resource not found), **409** (duplicate/conflicting record), **413** (upload too large), and **500** (unexpected server error). Security-filter authentication and authorization errors also return JSON with `timestamp`, `status`, `error`, `message`, and `path`.
