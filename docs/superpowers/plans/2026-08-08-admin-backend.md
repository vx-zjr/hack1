# Local Admin Backend and Management Web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-hosted Fastify/SQLite API and React/Vite management web for admin-managed text/image resources, viewer access, permission checks, downloads, and audit logging, deployable with Docker Compose on Linux.

**Architecture:** `admin-backend/` is a TypeScript Fastify service using Node 24's `node:sqlite`, server-side sessions in HttpOnly cookies, scrypt password hashes, generated upload paths, and role-guarded REST routes. `admin-web/` is a separate React/Vite SPA served by Nginx; Compose proxies `/api` to the API so browser requests remain same-origin. The existing Command Deck remains a separate local simulation.

**Tech Stack:** Node.js 24, TypeScript, Fastify, `@fastify/cookie`, `@fastify/multipart`, `zod`, Node `crypto.scrypt`, Node `node:sqlite`, React 19, Vite 8, Nginx, Docker Compose, Vitest, Testing Library, and Playwright.

## Global Constraints

- Preserve the existing Command Deck behavior and its fixed local test account `test / 123`; seed that account as `viewer` in the new API only.
- Use exactly two roles: `admin` and `viewer`; no public registration.
- Store SQLite data and uploaded files under Docker named volumes; do not use an external database or object storage.
- Run the API as a non-root Linux container and reject production startup when `ADMIN_PASSWORD` is unset.
- Accept only PNG, JPEG, and WebP images with a default 5 MiB limit, MIME/signature/extension checks, SHA-256 deduplication, and generated storage names.
- Use HttpOnly, SameSite Strict server-side sessions; do not store auth tokens in browser localStorage.
- Enforce authorization in the API; client-side route hiding is only presentation.
- Keep mutating requests same-origin using an Origin check and maintain one JSON error shape.
- Use the existing worktree and branch; do not alter unrelated frontend/electron/simulation files.
- Every task must add or update focused tests and end with a passing command before commit.

---

### Task 1: Scaffold the Fastify API and runtime configuration

**Files:**
- Create: `admin-backend/package.json`
- Create: `admin-backend/tsconfig.json`
- Create: `admin-backend/src/config.ts`
- Create: `admin-backend/src/types.ts`
- Create: `admin-backend/src/app.ts`
- Create: `admin-backend/src/server.ts`
- Create: `admin-backend/tests/health.test.ts`
- Modify: root `package.json` with `admin:api`, `admin:api:test`, and `admin:api:typecheck` scripts only

**Interfaces:**
- `loadConfig(env: NodeJS.ProcessEnv): AppConfig` returns `{ host, port, dataDir, uploadDir, sessionTtlHours, maxImageBytes, adminUsername, adminPassword, seedViewerPassword }` and throws a descriptive startup error when `ADMIN_PASSWORD` is empty.
- `buildApp(options: { config: AppConfig; db: DatabasePort; logger?: boolean }): Promise<FastifyInstance>` registers `/health` and returns the Fastify instance without listening.
- `AppConfig` uses `port: 8080`, `sessionTtlHours: 24`, `maxImageBytes: 5 * 1024 * 1024`, `seedViewerUsername: 'test'`, and `seedViewerPassword: '123'` unless environment overrides are explicitly provided for test isolation.

- [ ] **Step 1: Write the failing health/config tests**

```ts
it('requires ADMIN_PASSWORD outside an explicit test override', () => {
  expect(() => loadConfig({ NODE_ENV: 'production', ADMIN_USERNAME: 'admin' })).toThrow(/ADMIN_PASSWORD/);
});

it('serves a local readiness response without listening in the test', async () => {
  const app = await buildApp({ config: testConfig(), db: createTestDatabase() });
  const response = await app.inject({ method: 'GET', url: '/health' });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: 'ok', storage: 'ready' });
});
```

- [ ] **Step 2: Run `npm run admin:api:test -- --run tests/health.test.ts` and observe the missing-module/config failure.**
- [ ] **Step 3: Add the Fastify package, TypeScript config, typed config loader, app factory, server entrypoint, and root scripts.** Use `node --import tsx` only for local development; production runs compiled `dist/server.js`.
- [ ] **Step 4: Run `npm run admin:api:test -- --run tests/health.test.ts` and `npm run admin:api:typecheck`; both must pass.**
- [ ] **Step 5: Commit with `feat: scaffold admin api runtime`.**

### Task 2: Add SQLite schema, password hashing, sessions, and seed data

**Files:**
- Create: `admin-backend/src/db/database.ts`
- Create: `admin-backend/src/db/schema.ts`
- Create: `admin-backend/src/security/passwords.ts`
- Create: `admin-backend/src/security/sessions.ts`
- Create: `admin-backend/src/db/seed.ts`
- Create: `admin-backend/tests/database.test.ts`
- Modify: `admin-backend/src/types.ts`

**Interfaces:**
- `DatabasePort` exposes `exec(sql: string): void`, `prepare(sql: string): StatementPort`, `transaction<T>(fn: () => T): T`, and `close(): void`; the production adapter wraps `DatabaseSync` while tests use a temporary in-memory database.
- `hashPassword(password: string): string` and `verifyPassword(password: string, encoded: string): boolean` use `scrypt` with a random salt and constant-time comparison.
- `createSession(db, userId, ttlHours, now): { token: string; expiresAt: number }` stores only `sha256(token)` and returns the raw token once; `readSession(db, token, now)` rejects expired, revoked, disabled-user, or missing sessions.
- `initializeDatabase(config): DatabasePort` creates `users`, `sessions`, `resources`, and `audit_logs` tables with foreign keys and indexes.

- [ ] **Step 1: Add failing tests for schema creation, deterministic seed idempotency, password verification, session expiry, and revocation.** Assert that only the token hash is stored and that `test / 123` is a viewer.
- [ ] **Step 2: Run `npm run admin:api:test -- --run tests/database.test.ts` and observe failures.**
- [ ] **Step 3: Implement `DatabaseSync` initialization, schema creation, scrypt encoding (`scrypt$N$r$p$salt$hash`), session token hashing, and environment-driven admin seed.** Seed operations must be idempotent by username and must never downgrade an existing admin.
- [ ] **Step 4: Run the focused database tests and typecheck; verify restart persistence with a temporary file-backed database.**
- [ ] **Step 5: Commit with `feat: add sqlite persistence and session security`.**

### Task 3: Implement authentication, role guards, and user management API

**Files:**
- Create: `admin-backend/src/auth/authPlugin.ts`
- Create: `admin-backend/src/auth/guards.ts`
- Create: `admin-backend/src/routes/authRoutes.ts`
- Create: `admin-backend/src/routes/userRoutes.ts`
- Create: `admin-backend/src/audit/auditLog.ts`
- Create: `admin-backend/tests/auth-users.test.ts`
- Modify: `admin-backend/src/app.ts`

**Interfaces:**
- `registerAuthRoutes(app, deps)` provides `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`.
- `requireSession(request, reply): Promise<SessionUser>` reads the HttpOnly cookie and rejects with `401` for missing/invalid sessions.
- `requireRole('admin')` rejects authenticated viewers with `403`.
- `registerUserRoutes(app, deps)` provides `GET /api/users`, `POST /api/users`, and `PATCH /api/users/:id` for admin users.
- `writeAudit(db, event)` persists `{ userId, action, resourceId?, metadata, ip, now }` for successful and rejected auth/user actions.

- [ ] **Step 1: Write API injection tests for successful login, wrong password, disabled user, logout revocation, viewer `403`, admin create/disable/reset, and stable JSON error shape.**
- [ ] **Step 2: Run `npm run admin:api:test -- --run tests/auth-users.test.ts`; confirm the routes fail before implementation.**
- [ ] **Step 3: Implement cookie sessions, same-origin Origin checking for POST/PATCH, bounded in-memory login failure tracking by IP+username, auth decorators, user CRUD, and audit records.** Prevent an admin from disabling the last enabled admin account.
- [ ] **Step 4: Run focused tests and typecheck; verify no password or raw session token appears in audit output.**
- [ ] **Step 5: Commit with `feat: add session auth and user management api`.**

### Task 4: Implement resource validation, upload storage, publish, and download API

**Files:**
- Create: `admin-backend/src/resources/resourceValidation.ts`
- Create: `admin-backend/src/resources/fileStorage.ts`
- Create: `admin-backend/src/routes/resourceRoutes.ts`
- Create: `admin-backend/tests/resources.test.ts`
- Modify: `admin-backend/src/app.ts`, `admin-backend/src/types.ts`, `admin-backend/src/audit/auditLog.ts`

**Interfaces:**
- `validateResourceText(input: { title: string; body: string }): ValidationResult` returns field errors for empty/oversized title/body.
- `validateImage(buffer: Buffer, declaredMime: string, filename: string, maxBytes: number): ImageValidation` checks PNG/JPEG/WebP signatures and returns `{ mime, extension, bytes, sha256 }` or field errors.
- `FileStore.saveImage(buffer, image): StoredImage` writes a generated path below `uploadDir` and never accepts a path from the request.
- `registerResourceRoutes(app, deps)` provides `GET /api/resources`, `GET /api/resources/:id`, `POST /api/resources`, `PATCH /api/resources/:id`, `POST /api/resources/:id/publish`, `POST /api/resources/:id/archive`, and `GET /api/resources/:id/download`.

- [ ] **Step 1: Add failing tests for title/body validation, PNG/JPEG/WebP signature checks, 5 MiB rejection, duplicate SHA-256 rejection, viewer draft denial, admin draft lifecycle, and download audit records.** Use real multipart buffers through `app.inject`.
- [ ] **Step 2: Run `npm run admin:api:test -- --run tests/resources.test.ts` and confirm failures.**
- [ ] **Step 3: Implement multipart parsing with bounded fields, temporary buffers, validation-before-persist, generated filenames, transactional resource rows, publication guards, safe streaming downloads, and audit events.** A failed operation must delete its temporary file and leave no row.
- [ ] **Step 4: Run focused resource tests, full backend tests, and typecheck.**
- [ ] **Step 5: Commit with `feat: add validated resource lifecycle api`.**

### Task 5: Create the React/Vite admin web shell and authenticated catalog

**Files:**
- Create: `admin-web/package.json`
- Create: `admin-web/tsconfig.json`
- Create: `admin-web/vite.config.ts`
- Create: `admin-web/index.html`
- Create: `admin-web/src/main.tsx`
- Create: `admin-web/src/App.tsx`
- Create: `admin-web/src/api/client.ts`
- Create: `admin-web/src/auth/AuthProvider.tsx`
- Create: `admin-web/src/pages/LoginPage.tsx`
- Create: `admin-web/src/pages/CatalogPage.tsx`
- Create: `admin-web/src/styles.css`
- Create: `admin-web/tests/catalog.spec.tsx`

**Interfaces:**
- `apiFetch<T>(path, init?): Promise<T>` sends same-origin credentials and converts the API error shape into `ApiError`.
- `AuthProvider` exposes `{ user, loading, login, logout, refresh }` and redirects unauthenticated routes to `/login`.
- `ResourceCard` renders only API-provided text/image metadata and calls `/download` for the file action.

- [ ] **Step 1: Add failing component tests for login error display, viewer catalog rendering, download button, and admin-only route redirect.**
- [ ] **Step 2: Run `npm --prefix admin-web test -- --run tests/catalog.spec.tsx` and confirm missing app failures.**
- [ ] **Step 3: Scaffold React/Vite, implement the fetch client, auth provider, `/login`, `/catalog`, route guards, loading/error states, and responsive dark command-deck-adjacent styling without importing the existing Command Deck store.**
- [ ] **Step 4: Run the focused component tests and `npm --prefix admin-web run typecheck`.**
- [ ] **Step 5: Commit with `feat: add react management web shell`.**

### Task 6: Add admin dashboard, user management, resource publishing, and audit pages

**Files:**
- Create: `admin-web/src/pages/AdminOverviewPage.tsx`
- Create: `admin-web/src/pages/AdminUsersPage.tsx`
- Create: `admin-web/src/pages/AdminResourcesPage.tsx`
- Create: `admin-web/src/pages/AdminAuditPage.tsx`
- Create: `admin-web/src/components/AdminLayout.tsx`
- Create: `admin-web/tests/admin-flows.spec.tsx`
- Modify: `admin-web/src/App.tsx`, `admin-web/src/api/client.ts`, `admin-web/src/styles.css`

**Interfaces:**
- `AdminLayout` renders admin navigation only for `user.role === 'admin'` and has a visible logout action.
- `AdminResourcesPage` submits multipart title/body/image, renders field validation errors, and exposes draft/publish/archive actions.
- `AdminUsersPage` supports create, enable/disable, role change, and password reset through the API.

- [ ] **Step 1: Add failing tests for admin-only navigation, user create/disable, resource upload validation display, publish, archive, and audit filtering.**
- [ ] **Step 2: Run the focused admin component tests and confirm failures.**
- [ ] **Step 3: Implement the four pages, typed API calls, optimistic-free refresh after mutations, accessible forms, confirmation for destructive actions, and phone-width layouts.**
- [ ] **Step 4: Run all admin-web component tests and typecheck.**
- [ ] **Step 5: Commit with `feat: add admin resource and user management screens`.**

### Task 7: Add Docker Compose, Nginx proxy, runtime hardening, and environment docs

**Files:**
- Create: `admin-backend/Dockerfile`
- Create: `admin-web/Dockerfile`
- Create: `admin-web/nginx.conf`
- Create: `docker-compose.yml`
- Create: `.env.example`
- Create: `admin-backend/.dockerignore`
- Create: `admin-web/.dockerignore`
- Modify: `README.md`
- Modify: root `.gitignore`

**Interfaces:**
- `docker compose up --build -d` starts `api` and `web`; `web` is the only published service port by default.
- `GET http://localhost:<WEB_PORT>/health` is proxied to the API and returns the JSON readiness response.
- Named volumes are `sek_admin_db` mounted at `/app/data` and `sek_admin_uploads` mounted at `/app/data/uploads`.

- [ ] **Step 1: Add a Docker smoke script test that expects `/health`, seeded users, and a persistent upload volume.**
- [ ] **Step 2: Run the smoke script before Docker files exist and capture the expected missing-service failure.**
- [ ] **Step 3: Implement multi-stage Node 24 API and React/Nginx images, non-root API execution, Compose healthcheck/dependency ordering, same-origin `/api` proxy, volume declarations, and `.env.example` validation.**
- [ ] **Step 4: Build and run `docker compose config`, then run the smoke script against a disposable Compose project name.**
- [ ] **Step 5: Update README with local development, Compose deployment, backup/restore, credentials, and troubleshooting instructions; commit with `feat: add linux docker deployment for admin service`.**

### Task 8: Add end-to-end admin/viewer and Docker verification gates

**Files:**
- Create: `tests/admin-e2e/admin-management.spec.ts`
- Create: `tests/admin-e2e/playwright.config.ts`
- Create: `scripts/admin-smoke.ps1`
- Create: `scripts/admin-smoke.sh`
- Modify: root `package.json` with `admin:test`, `admin:build`, and `admin:smoke` scripts
- Modify: `README.md` with the final verification commands

**Interfaces:**
- `npm run admin:test` starts the API and web dev servers on isolated ports and runs Playwright for login, admin publish, viewer catalog/download, forbidden admin route, and mobile viewport.
- `npm run admin:build` typechecks and builds both applications.
- `npm run admin:smoke` runs the platform-appropriate Docker smoke script and exits non-zero on any failed health, auth, upload, publish, download, or persistence assertion.

- [ ] **Step 1: Add failing Playwright scenarios for the approved user journeys and a smoke script assertion list.**
- [ ] **Step 2: Run the focused E2E command and verify the expected unavailable-server failures.**
- [ ] **Step 3: Wire isolated dev ports, Playwright webServer lifecycle, API seed credentials, and Docker smoke cleanup without touching the existing `visual:smoke` script.**
- [ ] **Step 4: Run `npm run admin:test`, `npm run admin:build`, `npm test`, `npm run typecheck`, and `npm run admin:smoke`; clean all generated artifacts and verify `git status --short`.**
- [ ] **Step 5: Commit with `test: add admin service verification gates`.**

### Task 9: Review, document, and prepare the GitHub publish

**Files:**
- Modify: `docs/superpowers/sdd/2026-08-08-admin-backend/progress.md`
- Modify: `README.md` only if review finds a documentation gap

- [ ] **Step 1: Run `git diff --check`, inspect the complete branch diff, and verify no secrets, `.env`, SQLite files, uploads, Docker volumes, or build outputs are tracked.**
- [ ] **Step 2: Generate the whole-branch review package from the pre-feature baseline through the final commit and dispatch the final reviewer.**
- [ ] **Step 3: Address Critical/Important findings with one scoped fix wave and re-review; park only justified non-load-bearing residuals in the ledger.**
- [ ] **Step 4: Re-run all verification gates after review fixes.**
- [ ] **Step 5: Use the GitHub publish workflow to stage only this feature, commit any final docs, push `codex/command-deck-redesign`, and open a draft PR against `main`.**
