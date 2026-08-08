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
