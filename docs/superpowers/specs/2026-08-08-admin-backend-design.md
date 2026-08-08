# Local Admin Backend and Management Web Design

## Goal

Add a self-hosted Linux/Docker management service for the SEK project. Administrators manage users and publish small text/image resources; ordinary users sign in, view published resources, download permitted files, and receive consistent permission responses.

## Approved scope

- A separate React + Vite management web app, independent from the existing Command Deck UI.
- A TypeScript Fastify API with SQLite persistence on a single Linux host.
- Two roles: `admin` and `viewer`.
- No public registration.
- Existing `test / 123` remains a seeded `viewer` account for local testing.
- The first administrator is created from `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables.
- Administrators can create/disable users, reset passwords, upload/edit/publish resources, and inspect audit logs.
- Viewers can list published resources, view text/image metadata, and download resources allowed by publication state.
- Uploads are limited to small text/image resources. Images accept PNG, JPEG, and WebP; default maximum size is 5 MB.
- Docker Compose is the deployment entrypoint. SQLite and uploaded files are stored in named volumes under the API container.
- The existing local-only Command Deck simulation remains unchanged and is not coupled to the admin service.

## Architecture

The repository gains two bounded applications:

```text
admin-backend/
  src/                  Fastify API, auth, persistence, validation, audit
admin-web/
  src/                  React/Vite login, catalog, and admin screens
docker-compose.yml      Linux deployment for api and web
```

The API owns authentication, authorization, validation, persistence, upload storage, and download auditing. The React app only renders API results and calls the API; it never treats client-side role checks as an authorization boundary. In production Compose, Nginx serves the built SPA and proxies `/api` to the API container, keeping browser requests same-origin.

## Authentication and authorization

- Login is `POST /api/auth/login` with username/password.
- Successful login creates a server-side session record and sets an HttpOnly, SameSite Strict cookie.
- `GET /api/auth/me` returns the current user and role; logout revokes the session and clears the cookie.
- Mutating requests require a same-origin `Origin` check in addition to the authenticated session.
- Failed login attempts are rate-limited in memory per client IP and username for the single-host deployment.
- Passwords are hashed with Node's built-in `crypto.scrypt`; plaintext passwords are never persisted or logged.
- `admin` can access user, resource, and audit management. `viewer` can only access published resource reads/downloads and their own session information.
- Disabled users cannot create new sessions; existing sessions are rejected on each authenticated request.

## Data model

SQLite tables:

### `users`

`id`, `username` (unique), `role` (`admin`/`viewer`), `password_hash`, `enabled`, `created_at`, `updated_at`, `last_login_at`.

### `sessions`

`id`, `user_id`, `token_hash`, `expires_at`, `created_at`, `last_seen_at`, `revoked_at`.

### `resources`

`id`, `title`, `body`, `image_path`, `image_mime`, `image_size`, `sha256`, `validation_status`, `publication_status` (`draft`/`published`/`archived`), `created_by`, `created_at`, `updated_at`, `published_at`.

### `audit_logs`

`id`, `user_id` (nullable for rejected/anonymous actions), `action`, `resource_id` (nullable), `metadata_json`, `ip`, `created_at`.

The API starts a transaction for resource metadata and file moves so a failed validation or persistence step leaves no partially published resource. Image files use generated names and are never served by user-supplied paths.

## API surface

### Public/authenticated routes

- `GET /health` — liveness and SQLite readiness.
- `POST /api/auth/login` — authenticate and set the session cookie.
- `POST /api/auth/logout` — revoke the current session.
- `GET /api/auth/me` — return the authenticated user.
- `GET /api/resources` — viewers receive published resources; admins may request drafts and archived records.
- `GET /api/resources/:id` — return permitted text and image metadata.
- `GET /api/resources/:id/download` — stream the permitted image/resource and write an audit record.

### Admin routes

- `GET /api/users` — paginated user list with role and enabled state.
- `POST /api/users` — create a viewer or admin account.
- `PATCH /api/users/:id` — enable/disable, change role, or reset password.
- `POST /api/resources` — multipart upload of title, body, and optional image.
- `PATCH /api/resources/:id` — edit draft metadata or replace the image.
- `POST /api/resources/:id/publish` — validate and publish a draft.
- `POST /api/resources/:id/archive` — remove a resource from viewer listings without deleting audit history.
- `GET /api/audit-logs` — filterable audit log list.

Errors use one JSON shape: `{ "error": { "code": string, "message": string, "details"?: object } }`. Authorization failures return `401` for missing/invalid sessions and `403` for insufficient role. Validation failures return `400` with field-level details; missing resources return `404`.

## Validation rules

- Titles are required, trimmed, and bounded to a small configured maximum.
- Bodies are UTF-8 text with a configured maximum; empty body is rejected for resources that have no image.
- Image uploads are limited to PNG, JPEG, and WebP, checked by MIME, extension, and file signature, with a 5 MB default limit.
- Files receive a SHA-256 digest. A duplicate digest is rejected unless the administrator explicitly replaces the existing resource image.
- Publication requires a valid title/body or image and a successful image validation status.
- Download checks both role and `publication_status` before opening the file.

## React management web

- `/login`: username/password form and server error display.
- `/catalog`: viewer-facing published resource cards with text, image previews, and download buttons.
- `/admin/overview`: counts for users, published/draft resources, and recent audit actions.
- `/admin/users`: search, create, disable/enable, role change, and password reset.
- `/admin/resources`: upload form, validation feedback, draft editing, publish/archive actions, and download preview.
- `/admin/audit`: filterable action list.

The app loads `/api/auth/me` on startup, redirects unauthenticated users to `/login`, and hides admin navigation for viewers while relying on the API for enforcement. Responsive layouts target desktop and phone widths; no admin screen changes the existing Command Deck route.

## Docker and operations

- `docker compose up --build -d` starts `api` and `web` on a configurable host port.
- The API image uses a Linux Node LTS slim base, installs production dependencies, runs as a non-root user, and exposes port `8080` internally.
- The web image builds React assets and serves them with Nginx, proxying `/api` to `api:8080`.
- Named volumes persist SQLite data and uploads. The README documents backup by copying the SQLite volume and uploads volume while the API is stopped.
- `.env.example` documents `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_TTL_HOURS`, `MAX_IMAGE_BYTES`, and the published web port. Production startup rejects an unset administrator password.

## Testing strategy

- Fastify injection tests cover login/logout, disabled users, role guards, validation errors, resource lifecycle, downloads, and audit records without requiring a listening port.
- Persistence tests cover schema initialization, seed idempotency, session expiry/revocation, and restart persistence.
- Upload tests use real multipart buffers and verify MIME/signature/size/hash behavior.
- React Playwright tests cover admin upload/publish, viewer read/download, forbidden admin routes, login errors, and mobile layout.
- A Docker smoke script builds the images, starts Compose, waits for `/health`, creates/reads a resource through the API, and confirms data remains after a container restart.

## Out of scope

- Public registration, email verification, password reset email, multi-tenant organizations, external object storage, full antivirus scanning, and cloud deployment.
- Replacing the existing SEK Command Deck authentication or simulation world.
