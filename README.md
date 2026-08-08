# SEK//OS Command Deck

SEK//OS is a terminal-first, local-only operations simulation for Electron and the web. Its Command Deck uses a **Phosphor Tactical** visual direction: near-black green-tinted surfaces, phosphor prompts and focus states, restrained glow, scanlines, compact telemetry, and a red particle entity on the fixed-login screen.

Sign in with the single fixed local account:

```text
username: test
password: 123
```

There are no remote accounts or authentication services. The renderer does not execute operating-system commands, open real SSH connections, scan networks, capture packets, invoke target services, or require any runtime external network resource. Hosts, files, credentials, processes, logs, services, missions, SSH sessions, and command results exist only in the deterministic in-memory/local-storage simulation.

## Product model

The terminal is the primary interface. The only persistent navigation surfaces are **Home**, **Sessions**, **Missions**, and **Settings**. Desktop uses a navigation rail and compact telemetry column; mobile provides the same commands, missions, sessions, persistence, and settings through a four-item bottom bar, responsive sheets, a terminal key row, and a keyboard-safe prompt.

Supported command families include:

- Shell and files: `help`, `clear`, `history`, `whoami`, `pwd`, `ls`, `cd`, `cat`, `grep`, `find`, `tail`, `cp`, `mv`, `chmod`, and `env`.
- Network and reconnaissance: `scan`, `nmap`, `ping`, `netstat`, `traceroute`, `ports`, `hosts`, `route`, `whois`, and `inspect`.
- SSH and sessions: `ssh`, `connect`, `disconnect`, `exit`, `sessions`, `scp`, `fingerprint`, `keys`, `tunnel`, and `proxy`.
- Logs and forensics: `journalctl`, `logs`, `dmesg`, `audit`, `hash`, `strings`, `events`, `trace`, `timeline`, `watch`, and `diff`.
- Privilege and processes: `ps`, `top`, `kill`, `jobs`, `sudo`, `su`, `id`, `groups`, `services`, `systemctl`, and the explicitly simulated `exploit` command.
- Missions and application controls: `missions`, `use`, `objective`, `status`, `hint`, `inventory`, `save`, `reset --all`, `theme`, `sound`, and `reduced-motion`.

The optional campaign has six resumable stages: **Recon**, **Foothold**, **Forensics**, **Pivot**, **Root**, and **Extract**. Free exploration remains available before, during, and after a mission.

## Persistence and reset

World progress, command history, transcript, sessions, virtual filesystem changes, discoveries, missions, and preferences persist locally under the versioned key `sek-sim-v1`. No cloud synchronization or telemetry is involved.

A terminal reset is deliberately two-step and case-sensitive:

```text
reset --all
confirm RESET
```

The first command only creates a pending reset. The second must contain literal uppercase `RESET`; any other confirmation is rejected. In **Settings**, the equivalent reset control also requires typing literal `RESET` before **Reset simulation** clears persisted world state. Reset preserves the fixed `test` / `123` credentials.

## Development

```powershell
npm install
npm run dev
npm run dev:web
npm test
npm run test:e2e
npm run visual:smoke
npm run build
npm run dist
```

- `npm run dev` starts Vite, Electron TypeScript watch mode, and the frameless Electron shell.
- `npm run dev:web` starts the browser-only Vite development server on `127.0.0.1`.
- `npm test` runs the Vitest unit and integration suite.
- `npm run test:e2e` runs the complete Playwright browser suite.
- `npm run visual:smoke` runs the entry, desktop Command Deck, mobile Command Deck, and local-only Playwright acceptance specs.
- `npm run build` type-checks the renderer and Electron code, then creates the production renderer build.
- `npm run dist` builds and packages the desktop application with Electron Builder.

The application uses operating-system font stacks and bundles its visual assets, Three.js particle system, simulation data, and command engine. No custom font files or remote font services are required, so a production build has no required runtime external network dependency.

## Safety boundary

SEK//OS is a harmless interface simulation, not a shell or security tool. Linux-like commands operate only on immutable simulation snapshots and committed local state transactions. The Electron preload exposes only narrow window controls; simulation commands cannot access Node process APIs, the filesystem, real networking, native SSH, or operating-system execution.

## Admin backend and management web

The repository also includes a self-hosted management service for small text/image resources:

- `admin-backend/` — Fastify + TypeScript API with Node 24 SQLite, session auth, role checks, upload validation, downloads, and audit logs.
- `admin-web/` — React/Vite management web with viewer catalog and admin pages for users, resources, and audits.
- `docker-compose.yml` — Linux deployment with a non-root API container, Nginx SPA, and persistent named volumes.

### Docker quick start

```powershell
Copy-Item .env.example .env
# Edit .env and replace ADMIN_PASSWORD before starting. Set SECURE_COOKIES=true when serving over HTTPS.
docker compose up --build -d
```

Open `http://localhost:51960/`. The seeded viewer account is `test / 123`; the administrator uses `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env`.

Check readiness with `curl http://localhost:51960/health`. Stop the stack with `docker compose down`; named volumes remain in place. To back up data, stop the stack and copy the `sek_admin_db` and `sek_admin_uploads` volumes with `docker run --rm -v <volume>:/source -v "$PWD/backups":/backup alpine tar czf /backup/<name>.tgz -C /source .`.

### Local development

```powershell
npm install --prefix admin-backend
npm install --prefix admin-web
$env:ADMIN_PASSWORD='admin-secret'
npm run admin:api
npm run admin:web
```

The API defaults to port `8080`; the React admin web defaults to `51960` and expects the API to be available through the same origin in Docker. Backend tests use `npm run admin:api:test`, UI tests use `npm run admin:test`, and both apps can be built with `npm run admin:build`.
