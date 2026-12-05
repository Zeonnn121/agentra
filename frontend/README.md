# Agentra Frontend

The web client for Agentra, a multi-tenant **AI Agent-as-a-Service** platform. It gives each
company a private RAG agent, a document knowledge base, team management and a bring-your-own-key
(BYOK) Gemini configuration, plus a platform console for the super administrator.

This app talks to the Spring Boot backend in [`../backend`](../backend). The endpoint contract is
documented in [`agentra_frontend_api_documentation.md`](./agentra_frontend_api_documentation.md);
where the two disagree, the backend source is authoritative.

---

## 1. Tech stack

| Concern | Choice |
| --- | --- |
| UI runtime | React 19 |
| Language | TypeScript (~7.0, strict via `tsc -b`) |
| Build tool | Vite 8 with `@vitejs/plugin-react` |
| Styling | Tailwind CSS v4 via `@tailwindcss/vite` (no `tailwind.config.js`) |
| Routing | React Router 7 (declarative `BrowserRouter` / `Routes`) |
| Icons | `lucide-react` |
| Markdown | `react-markdown` (agent replies) |
| Linting | Oxlint (`oxlint`, React + TypeScript plugins) |
| Devtools | `@vitejs/devtools` (enabled for `serve` only) |
| State | React hooks + two context providers. No Redux/Zustand/React Query |

---

## 2. Requirements

- Node.js and npm (use the Node version supported by Vite 8; see the Vite release notes).
- A running Agentra backend. Default expected URL: `http://localhost:8080`.
  The backend CORS allow-list includes `http://localhost:5173` (Vite's default port) and
  `http://localhost:3000`.

---

## 3. Getting started

```bash
cd frontend
npm install
npm run dev
```

Vite prints the local URL (normally `http://localhost:5173`). Open it and sign in, or create a
workspace at `/register-company`.

### Environment

Create `frontend/.env` if you need a non-default API URL:

```properties
VITE_API_BASE_URL=http://localhost:8080
```

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No | `http://localhost:8080` | Base URL of the Agentra backend. Trailing slashes are stripped in code. |

Only variables prefixed with `VITE_` are exposed to the browser. Never put secrets (Gemini API keys,
Supabase keys, JWT secrets) in this file — the backend owns all credentials.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR and devtools. |
| `npm run build` | `tsc -b` type-check, then production build into `dist/`. |
| `npm run preview` | Serves the built `dist/` locally. |
| `npm run lint` | Runs Oxlint. |

---

## 4. Project structure

```
frontend/
├── index.html
├── package.json
├── vite.config.ts            # React + Tailwind plugins, devtools for serve
├── tsconfig.json             # references app/node configs
├── tsconfig.app.json         # browser build options (bundler mode, noEmit)
├── tsconfig.node.json        # config-file typings
├── .oxlintrc.json            # react/rules-of-hooks = error, only-export-components = warn
├── agentra_frontend_api_documentation.md
├── public/                   # favicon.svg, icons.svg
└── src/
    ├── main.tsx              # StrictMode root
    ├── App.tsx               # providers + route tree
    ├── index.css             # Tailwind import, theme, base layer, markdown-body
    ├── assets/
    ├── components/           # AppShell, guards, form + feedback primitives
    ├── context/              # AuthContext, ToastContext
    ├── lib/                  # api client, session, navigation, file/format helpers
    ├── pages/                # one component per route
    └── types/index.ts        # API payload and view-model types
```

---

## 5. Architecture

### 5.1 Bootstrap

`src/main.tsx` renders `<App />` inside `StrictMode` and imports `index.css`. `App.tsx` composes,
outside in:

```
AuthProvider → ToastProvider → BrowserRouter → Routes
```

- `AuthProvider` restores and validates the session.
- `ToastProvider` exposes `useToast()` for success/error notifications used across pages.
- The router mounts public pages plus a protected branch (`ProtectedRoute` → `AppShell` →
  `RoleGuard`).

### 5.2 Routes and role access

| Path | Page | Allowed roles |
| --- | --- | --- |
| `/login` | `LoginPage` (company + super-admin tabs) | Public |
| `/register-company` | `RegisterCompanyPage` | Public |
| `/` | redirect to the role home | Any authenticated |
| `/chat` | `ChatPage` | `COMPANY_ADMIN`, `EMPLOYEE` |
| `/documents` | `DocumentsPage` | `COMPANY_ADMIN`, `EMPLOYEE` (admin-only actions) |
| `/team` | `TeamPage` | `COMPANY_ADMIN` |
| `/agent` | `AgentSettingsPage` | `COMPANY_ADMIN` |
| `/ai-config` | `AiConfigPage` | `COMPANY_ADMIN` |
| `/company` | `CompanyOverviewPage` | `COMPANY_ADMIN` |
| `/admin/companies` | `CompaniesPage` | `SUPER_ADMIN` |
| `*` | `NotFoundPage` (inline in `App.tsx`) | Public |

Navigation lives in `src/lib/navigation.ts`. `navItemsFor(role)` decides the sidebar and
`homePathFor(role)` decides the landing route (`SUPER_ADMIN` → `/admin/companies`, everyone else →
`/chat`). Add new admin pages to `navItemsFor` as well as the route table.

Guards:

- `ProtectedRoute` shows `FullPageLoader` while auth restores, then redirects unauthenticated users
  to `/login`.
- `RoleGuard` renders its children only when `user.role` is in `roles`; otherwise it redirects to
  that role's home, so a wrong-role URL never renders another tenant's screen.

### 5.3 Authentication and session lifecycle

Session state is a JWT plus a small profile. `src/lib/session.ts` owns localStorage:

| Key | Contents |
| --- | --- |
| `agentra.accessToken` | Raw JWT, sent as `Authorization: Bearer <token>`. |
| `agentra.sessionUser` | `{userId, companyId, name, email, role}`. |

`SessionUser` is a browser view model, not a backend DTO. Login mapping:

- Company login (`POST /api/auth/login`): nested `{accessToken, tokenType, expiresInMs, user}`, and
  `user.id` becomes `userId`.
- Super admin (`POST /api/super-admin/login`): `{accessToken, tokenType, expiresInMs, username,
  role}`. There is no company, so the session stores `userId: null`, `companyId: null` and uses the
  username for both `name` and `email`.

Startup behaviour in `AuthContext`:

1. If there is no token or no stored user, state is `anonymous` immediately.
2. Otherwise `GET /api/auth/me` revalidates the token and refreshes `userId`/`companyId`/`role`.
3. A `401` clears the session; any other failure (backend down) keeps the cached session rather
   than logging the user out.

`api.ts` registers `setUnauthorizedListener`, so **any** 401 outside the login endpoints clears
storage and flips the context to anonymous in one place. Login/register calls pass
`skipUnauthorizedHandling: true` so bad credentials surface as a form error instead of a redirect.

The backend does not issue refresh tokens and does not re-check `isActive` on every request, so a
token stays valid until it expires (`JWT_EXPIRATION_MS`, 24 h by default). Deactivating a member
therefore blocks the *next* sign-in but not their current session; the UI says so explicitly.

### 5.4 API client conventions

All HTTP goes through `src/lib/api.ts`. Do not call `fetch` from a page.

- `API_BASE_URL` comes from `VITE_API_BASE_URL` (fallback `http://localhost:8080`), with trailing
  slashes removed.
- `Accept: application/json` always; `Content-Type: application/json` only when a JSON body is
  present. `FormData` uploads deliberately omit `Content-Type` so the browser sets the multipart
  boundary.
- `204 No Content` resolves to `undefined`; empty or non-JSON response bodies are tolerated.
- Non-2xx responses are parsed for `message` and `validationErrors` and thrown as `ApiError`
  (with `status`). Use `describeApiError(error, fallback)` for a display string.
- Network failure throws `ApiError(status 0)` with a message naming the configured base URL, which
  is the quickest way to diagnose a backend that is not running.
- `ApiError.validationErrors` is keyed by backend field name (`email`, `password`, `apiKey`, …);
  pages feed it into `FormField`'s `error` prop.

The `api` object groups endpoints by domain: `api.auth`, `api.users`, `api.superAdmin`,
`api.companies`, `api.agents`, `api.aiConfig`, `api.documents`, `api.chat`. Add new calls there
and keep the response types in `src/types/index.ts`.

---

## 6. Pages

| Page | Behaviour |
| --- | --- |
| **LoginPage** | Two tabs sharing one form shell: *Company login* (email + password) and *Super admin* (username + password). Redirects an already-signed-in user to their home. On success routes by role. Links to company onboarding. |
| **RegisterCompanyPage** | Two-step onboarding: `POST /api/companies` then `POST /api/auth/register` with `role: "COMPANY_ADMIN"`. Auto-suggests the slug from the company name until the user edits it. Keeps the created company if only account creation fails, then finishes the account step. On success goes to `/login` with the email prefilled. |
| **ChatPage** | Loads `GET /api/agents/me`; handles *loading / ready / missing / error*. Chat is disabled unless the agent exists and is active. Sends `POST /api/chat`, renders replies as Markdown, and shows grounded/inactive badges, model name and per-document/page citations. Failed messages stay in the transcript as error bubbles. Enter sends, Shift+Enter adds a newline. Conversation is in memory only and is lost on reload. |
| **DocumentsPage** | Lists the tenant knowledge base. Admins get the drag-and-drop uploader, reprocess and delete; employees get a read-only notice. Client-side validation mirrors the backend (`.pdf`, `.txt`, `.md`, non-empty, ≤10 MB). While any document is `UPLOADED`/`PROCESSING` it polls every **3 seconds** and stops when everything is `COMPLETED`/`FAILED`. Failed rows show the backend error message. Reprocess is disabled while `PROCESSING`. Delete asks for confirmation because it also destroys indexed chunks. |
| **TeamPage** | Company-admin member management. Inline add form (name, email, temporary password, role) because the backend sends no invitation emails. Inline role select and deactivate/reactivate per row, plus a confirm dialog for deactivation. The current user's own row cannot change its role or be deactivated. Password is not resettable from this page (no endpoint). |
| **AgentSettingsPage** | Edits the company agent name (≤120), system prompt (≤8000, with guidance about tone/scope) and active flag. Caches the prompt locally so a backend that omits `systemPrompt` from the summary does not wipe the editor; warns about unsaved changes on navigation. Missing agent is a distinct state with a retry action. |
| **AiConfigPage** | BYOK Gemini credentials. `GET /api/ai-config/gemini` — a `404` is treated as "not configured", not an error. Saves `{apiKey, modelName}` with `PUT`. The key input is always empty after load/save; the UI only shows `apiKeyConfigured`. Default model is `gemini-3.5-flash-lite`. Validation mirrors the backend (key 10–256 chars, model ≤100). |
| **CompanyOverviewPage** | Read-only workspace summary: `GET /api/companies/me` plus, in parallel, `GET /api/agents/me` and `GET /api/documents`. Those two use `Promise.allSettled`, so a missing AI config or empty knowledge base degrades to a metric instead of breaking the page. |
| **CompaniesPage** | Super-admin tenant list from `GET /api/companies` with client-side search over name, slug and id. |
| **NotFoundPage** | 404 page with a link back to the workspace (inline in `App.tsx`). |

### Role visibility cheatsheet

| Capability | `SUPER_ADMIN` | `COMPANY_ADMIN` | `EMPLOYEE` |
| --- | :--: | :--: | :--: |
| Platform company list | ✅ | — | — |
| Chat with the company agent | — | ✅ | ✅ |
| View knowledge base | — | ✅ | ✅ |
| Upload / reprocess / delete documents | — | ✅ | — |
| Manage team members | — | ✅ | — |
| Edit agent settings | — | ✅ | — |
| Configure Gemini BYOK | — | ✅ | — |
| View company overview | — | ✅ | — |

The backend enforces the same matrix, so the UI must never be the only guard.

---

## 7. Components and helpers

### Components

| File | Purpose |
| --- | --- |
| `AppShell.tsx` | Sidebar + sticky header + content outlet; mobile drawer closes on navigation and Escape; footer shows user, role badge and sign-out. |
| `ProtectedRoute.tsx` | Auth gate described above. |
| `RoleGuard.tsx` | Role gate described above. |
| `Button.tsx` | Variants (`primary`, `secondary`, `ghost`), sizes, `loading` spinner, optional leading `icon`, square icon-only usage. |
| `FormField.tsx` | Label + control + hint + error; also exports `inputClass` and `ErrorNotice` (with optional retry). |
| `Badge.tsx` | Tone badges plus `RoleBadge`, `DocumentStatusBadge`, `FileTypeBadge` and `GroundedBadge`. |
| `ConfirmDialog.tsx` | Modal confirmation with busy state, used for destructive document/member actions. |
| `EmptyState.tsx` | Icon, title, description and optional action for empty lists and missing agents. |
| `Spinner.tsx` | `Spinner`, `InlineLoader` (row-level) and `FullPageLoader` (route-level). |
| `PageHeader.tsx` | Page title/description/actions plus `SectionCard` for grouped content. |
| `FileDropzone.tsx` | Drag-and-drop + browse upload target with disabled/uploading states. |
| `SourceCitations.tsx` | Collapsible citation list (document name, page, similarity) attached to an answer. |

### Helpers

| File | Purpose |
| --- | --- |
| `lib/api.ts` | API client, `ApiError`, `describeApiError`, 401 listener. |
| `lib/session.ts` | Token/profile persistence and role validation on read. |
| `lib/navigation.ts` | Nav items per role and home path per role. |
| `lib/files.ts` | Upload limits and validation (`MAX_UPLOAD_BYTES`, `ACCEPTED_EXTENSIONS`). |
| `lib/format.ts` | Byte/date/relative-time formatting, similarity %, initials, `slugify`, `roleLabel`. |
| `context/ToastContext.tsx` | `useToast()` with `success`, `error`, `info`. |
| `context/AuthContext.tsx` | `useAuth()` → `user`, `status`, `login`, `superAdminLogin`, `logout`, `hasRole`. |

Multi-tenant rule for new code: never send `companyId` from the browser. The backend derives it
from the JWT. Sending it is at best ignored and at worst a cross-tenant bug.

---

## 8. Styling

- Tailwind v4 is configured entirely in CSS. `src/index.css` has `@import "tailwindcss"`, a
  `@theme` block for the Inter-first font stack, and a `@layer base` for page background and
  selection colours. There is **no** `tailwind.config.js`; add tokens to `@theme` instead.
- Visual language: slate neutrals on `bg-slate-100`, indigo/violet accents, white cards with
  `rounded-2xl border border-slate-200 shadow-sm`. Reuse `SectionCard`, `PageHeader` and `Button`
  rather than restyling per page.
- `index.css` also defines `.markdown-body` for `react-markdown` answers (spacing, code blocks,
  links, tables) and a slim scrollbar utility used by the chat transcript.
- Utilities are sorted by hand (Prettier/Tailwind plugins are not part of this project).

---

## 9. UX conventions

- Every async page has four states: loading (`InlineLoader`/`FullPageLoader`), error
  (`ErrorNotice` with retry), empty (`EmptyState`) and loaded.
- Mutations show a spinner on the triggering control and report through toasts. Field-level errors
  come from `ApiError.validationErrors`; form-level errors go to a notice inside the card.
- Destructive actions (delete document, deactivate member) require `ConfirmDialog`; the confirm
  button shows a busy state and the dialog cannot be dismissed mid-flight.
- Read-only roles see explanatory copy instead of hidden actions, so employees understand why the
  uploader is absent.
- Interactive elements use real `button`/`a` semantics, labels, `aria-pressed`, `aria-label` and
  visible focus rings. Keep this when adding controls.
- Timestamps are rendered with `Intl` via `lib/format.ts`; similarity is shown as 0–100 %.

---

## 10. Types

`src/types/index.ts` holds the API contract used by the client: `Role`, `DocumentStatus`,
`FileType`, `SessionUser`, `AuthenticatedUser`, `LoginResponse`, `SuperAdminLoginResponse`,
`TenantUserProfile`, `CreateTeamMemberPayload`, `UpdateTeamMemberPayload`, `Company`,
`RegisterCompanyResponse`, `AgentSummary`, `UpdateAgentPayload`, `AiConfig`, `UpsertAiConfigPayload`,
`DocumentRecord`, `ChatResponse`, `SourceCitation`, `ApiErrorPayload`, `ToastVariant`.

Keep each interface commented with the endpoint that produces it. `AgentSummary.systemPrompt` is
optional because the current backend summary does not return it; treat it as forward compatible
rather than guaranteed.

---

## 11. Known limitations

- No refresh token or silent renewal; after `expiresInMs` the next request 401s and the user signs
  in again.
- Deactivating a member does not revoke their existing JWT (up to 24 h by default).
- No password reset or invitation email flows yet; admins set a temporary password.
- Docs polling is fixed at 3 s and only runs while something is `UPLOADED`/`PROCESSING`.
- Chat transcripts are in-memory and per-tab; reloading clears them.
- The client allows one upload at a time and validates extension/size before upload, but the backend
  remains the authority (PDF page cap, text-based PDFs only).
- AI config is Gemini-only in the UI even though the API is provider-shaped.
- No component/unit test suite in this app; verification is `tsc -b` + build + lint plus manual
  smoke-testing against a running backend.

---

## 12. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| "Could not reach the Agentra API at …" | Backend not running, wrong `VITE_API_BASE_URL`, or a blocked CORS origin. Check the backend port and `agentra.cors.allowed-origins`. |
| Redirected to `/login` immediately | Token missing/expired, or the backend returned 401 (also cleared storage). Check the backend logs and `JWT_SECRET`. |
| 403 on an action the UI allows | Role mismatch or inactive agent; the backend enforces roles independently of the sidebar. |
| `GET /api/ai-config/gemini` 404 toast/banner | Expected before BYOK is saved; the page treats it as "not configured". |
| Documents stuck in `UPLOADED` | Ingestion queue/backend issue; check `rag-ingest-*` logs and the row's `errorMessage` after refresh. |
| `npm run build` type errors | Run `npx tsc -b` for full messages. `noUnusedLocals`/`noUnusedParameters` are enabled. |

---

## 13. Verification

Before calling a UI change done:

```bash
cd frontend
npm run build   # tsc -b + vite build
npm run lint    # oxlint
```

Then smoke-test the affected route against a running backend. Type-checking does not prove API
behaviour, and Oxlint does not catch runtime/role-guard mistakes.
