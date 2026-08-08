# SEK//OS Command Deck Redesign

Date: 2026-08-06

Status: Approved design

## 1. Context

The current application is an Electron, React, TypeScript, Vite, and Three.js UI demo. Its main flow is a long sequence of loading, fixed-account login, authentication animation, security injection, terminal cutscene, and a dashboard containing mostly panel-driven simulated modules.

This redesign changes the product into a terminal-first, locally simulated Linux and SSH experience. The application must feel like a credible command-line operations environment without executing operating-system commands, opening real SSH connections, scanning networks, or sending simulated commands to external services.

The approved direction is:

- Command Deck layout.
- Phosphor Tactical visual style.
- A hybrid of free terminal exploration and optional missions.
- Fixed local login using `test` / `123`.
- Approximate Linux-like commands rather than strict Linux emulation.
- Identical functional scope on desktop and mobile.
- Persistent local progress, command history, sessions, and preferences.
- Preservation of the welcome page's right-side particle morph effect.

The existing uncommitted removal of the time limit and the `test` / `123` credential change are treated as baseline behavior for the redesign.

## 2. Goals

1. Make the terminal the primary interaction surface.
2. Provide a coherent simulated world of hosts, files, credentials, SSH sessions, permissions, logs, processes, and missions.
3. Let users explore freely while optionally following a stable campaign suitable for a later external tutorial.
4. Keep clickable UI deliberately limited to session, mission, navigation, and settings support.
5. Deliver the same commands and missions on desktop and mobile.
6. Restore the user's last simulation state after reload or application restart.
7. Preserve the welcome page particle morph as the principal non-terminal visual effect.
8. Keep every security-related behavior local, deterministic, and harmless.

## 3. Non-goals

- Full POSIX or Linux shell compatibility.
- Real process execution, filesystem access, SSH, port scanning, exploitation, packet capture, or target lookup.
- Real user accounts or remote authentication.
- A graphical dashboard where panels replace commands.
- A built-in long-form tutorial. The application only supplies concise `help`, `hint`, and objective feedback.
- A large plugin system in the first release.
- Persistent cloud accounts, synchronization, or telemetry.

## 4. Product Experience

### 4.1 Entry flow

The current 69–85 second entry sequence will be replaced with at most eight seconds of automated waiting, excluding the time the user spends entering credentials:

1. **Boot, 2–3 seconds:** compact Linux-style kernel output. It may be skipped.
2. **Login:** fixed `test` / `123` credentials. The page keeps the existing right-side particle morph.
3. **Handshake, 3–5 seconds:** a short local authentication and session-restoration sequence rendered as terminal output.
4. **Command Deck:** the previous simulation state is restored and the prompt receives focus.

The old standalone security injection and terminal cutscene stages will not remain as long blocking pages. Their strongest visual ideas may be folded into the short handshake and command output.

The login form must be ready within three seconds of application launch. After valid credentials are submitted, the Command Deck must be ready within five seconds.

### 4.2 Hybrid operation model

The default state is a free shell. Commands may be executed regardless of whether a mission is active. Missions add objectives, gated discoveries, and progress tracking without replacing the shell.

The core mission commands are:

- `missions` to list available missions.
- `use <mission>` to activate a mission.
- `objective` to show the current objective.
- `status` to show concise world and mission state.
- `hint` to provide a limited contextual clue.

Commands outside the current objective still produce meaningful output. When a result depends on an unmet prerequisite, the command runs but withholds the gated discovery and explains the current world condition in Linux-style language.

### 4.3 Clickable surfaces

Only four persistent navigation surfaces are included:

- **Home:** return to the primary terminal.
- **Sessions:** inspect and switch simulated SSH sessions.
- **Missions:** inspect objectives and campaign progress.
- **Settings:** sound, motion, display, persistence, and reset controls.

All four surfaces support keyboard activation. On desktop they appear in a narrow rail. On mobile they appear in a compact bottom bar and open sheets or drawers. They never replace command access.

## 5. Visual Design

### 5.1 Phosphor Tactical

The global design language uses:

- Near-black green-tinted surfaces as the base.
- Phosphor green for prompts, success, focus, and active state.
- Muted gray-green for secondary information.
- Amber for warnings and incomplete objectives.
- Red only for threats, critical errors, and the welcome particle entity.
- Monospaced typography for terminal and status data.
- A compact display face only for major identity or scene titles.
- Thin borders, restrained glow, subtle scanlines, and a low-opacity grid.

Glow is functional rather than decorative. Focused input, active session, selected objective, and critical state may glow; ordinary panels do not.

### 5.2 Welcome particle effect

The current right-side morphing particle entity remains on the fixed-login page. It is the main high-energy visual focal point and retains red threat coloring against the green terminal system.

The effect must:

- Reuse the existing local Three.js particle system where practical.
- Avoid blocking login input or layout measurement.
- Reduce particle count and cap device pixel ratio on smaller or slower devices.
- Respect `prefers-reduced-motion` and the application's reduced-motion setting.
- Fall back to a static local silhouette if WebGL cannot initialize.

### 5.3 Sound and motion

Sound is optional, persisted, and controlled from Settings. It is limited to short terminal, confirmation, warning, and session-transition cues. Automatic speech is removed from the core experience.

Motion is limited to page transitions, streaming output, cursor behavior, drawers, and particle morphing. Reduced-motion mode removes large transitions and particle morphing while retaining state clarity.

## 6. Responsive Layout

### 6.1 Desktop, at least 1024 px

The Command Deck uses three columns:

- A narrow navigation rail.
- A flexible terminal workspace.
- A collapsible telemetry panel.

The telemetry panel displays only the active objective, session identity, host and port counts, alert count, and a few simulated resource readings. It must not become a second dashboard.

### 6.2 Tablet, 768–1023 px

The navigation rail becomes icon-only. Telemetry moves into a drawer. The terminal remains the dominant surface.

### 6.3 Mobile, below 768 px

The terminal occupies the available width and height. Mobile retains every command, mission, and session feature.

The mobile layout includes:

- A 16 px or larger command input to prevent browser zoom.
- A horizontally scrollable accessory row containing Esc, Ctrl, Tab, arrow history controls, pipe, and home-path shortcuts.
- A dedicated submit control.
- A four-item bottom navigation bar.
- Session, mission, telemetry, and settings sheets.
- Safe-area padding for notches and home indicators.
- Stable input placement when the software keyboard opens.

## 7. System Architecture

The redesign uses three explicit layers.

### 7.1 Experience layer

Responsibilities:

- Boot, login, handshake, and Command Deck scenes.
- Terminal input and output rendering.
- Navigation rail, mobile navigation, drawers, and sheets.
- Telemetry projections from simulation state.
- Responsive layout, audio, animation, and accessibility.

This layer dispatches parsed command requests and renders command events. It does not contain mission or command business rules.

### 7.2 Command engine

Responsibilities:

- Tokenize input while supporting quotes and escaped spaces.
- Normalize aliases and shorthand.
- Resolve the current host, user, directory, and mission context.
- Dispatch a command handler from a registry.
- Validate preconditions.
- Apply a state transaction.
- Return structured output events and telemetry events.
- Suggest near matches for unknown commands.

Each command handler exposes a small contract: command metadata, accepted aliases, argument normalization, precondition checks, and execution against an immutable simulation snapshot. Handlers do not render React components.

### 7.3 Simulation world

The world contains:

- Eight to twelve simulated hosts with roles such as gateway, Linux server, NAS, camera, application node, and database.
- A virtual filesystem per relevant host.
- Discovered ports and services.
- Credentials and keys that may be locked or discovered.
- A stack of local and SSH sessions.
- Current user and permission level per session.
- Simulated processes, services, routes, logs, and audit events.
- Mission definitions, objectives, completion conditions, and unlocks.
- Inventory and discovered evidence.

The world is deterministic for tutorial-critical values. Cosmetic addresses, timings, and low-value output may vary from a stable seed without changing mission solutions.

### 7.4 Proposed module boundaries

The implementation should move away from the current oversized `Dashboard.tsx` and use focused modules:

```text
src/
  app/
    AppFlow.tsx
  pages/
    BootPage.tsx
    LoginPage.tsx
    HandshakePage.tsx
    CommandDeckPage.tsx
  components/
    terminal/
    navigation/
    telemetry/
    mobile/
  simulation/
    engine/
    commands/
    missions/
    world/
    persistence/
    types.ts
  store/
    useAppStore.ts
    useSimulationStore.ts
```

The exact filenames may change during planning, but the layer boundaries may not be collapsed back into one page component.

## 8. Command Processing

A command follows one transaction:

1. Capture the submitted text and append it to bounded command history.
2. Tokenize and normalize aliases.
3. Resolve the command and infer optional context such as the current subnet or a discovered host suffix.
4. Check world and permission preconditions.
5. Execute the handler against a simulation snapshot.
6. Commit the resulting world transaction if successful.
7. Stream structured terminal lines and telemetry events.
8. Re-evaluate mission completion conditions.
9. Persist the bounded state.
10. Return focus to the prompt.

If a handler fails internally, its state transaction is discarded. The prompt remains usable.

## 9. Command Catalogue

The first release includes these command families.

### 9.1 Shell and files

`help`, `clear`, `history`, `whoami`, `pwd`, `ls`, `cd`, `cat`, `grep`, `find`, `tail`, `cp`, `mv`, `chmod`, and `env`.

### 9.2 Network and reconnaissance

`scan`, `nmap`, `ping`, `netstat`, `traceroute`, `ports`, `hosts`, `route`, `whois`, and `inspect`.

### 9.3 SSH and sessions

`ssh`, `connect`, `disconnect`, `exit`, `sessions`, `scp`, `fingerprint`, `keys`, `tunnel`, and `proxy`.

### 9.4 Logs and forensics

`journalctl`, `logs`, `dmesg`, `audit`, `hash`, `strings`, `events`, `trace`, `timeline`, `watch`, and `diff`.

### 9.5 Privilege and processes

`ps`, `top`, `kill`, `jobs`, `sudo`, `su`, `id`, `groups`, `services`, `systemctl`, and the explicitly simulated `exploit` command.

### 9.6 Mission and application controls

`missions`, `use`, `objective`, `status`, `hint`, `inventory`, `save`, `reset --all`, `theme`, `sound`, and `reduced-motion`.

### 9.7 Loose syntax rules

The parser accepts practical shorthand:

- `scan` means scan the current subnet.
- `nmap 10.0.8.14` routes to the same scanning handler with an explicit host.
- `ssh 14` resolves a unique discovered host ending in `.14`.
- `show logs` aliases to the context-appropriate log command.
- Missing optional parameters are inferred from the active session or objective.

Ambiguous shorthand produces a numbered terminal choice list and waits for `select <number>` or a more specific command. It never silently selects between multiple valid targets.

Persistence is automatic. The `save` command only forces an immediate persistence flush and confirms the current schema version; it is not required for normal use.

## 10. Campaign

The initial optional campaign has six stages:

1. **Recon:** discover the local subnet, gateway, and initial services.
2. **Foothold:** locate or derive credentials and open the first simulated SSH session.
3. **Forensics:** inspect files, logs, audit events, and process evidence.
4. **Pivot:** create a simulated tunnel and move to a second network segment.
5. **Root:** complete a simulated privilege escalation chain.
6. **Extract:** locate the objective data and perform a local simulated export. The first release reports the simulated artifact in the terminal and does not create a real file.

Each stage defines:

- A stable mission ID.
- A concise brief.
- One active objective at a time.
- Completion predicates over simulation state.
- Optional hints.
- Unlocks and evidence.
- Deterministic tutorial-critical output.

The user may abandon, switch, or resume missions without losing free-shell state.

## 11. State and Persistence

The simulation uses a versioned Zustand persisted store under `sek-sim-v1`.

Persisted data includes:

- Active and completed missions.
- Discovered hosts, services, credentials, and evidence.
- Virtual filesystem mutations.
- SSH session stack and each session's current directory and user.
- Command history, capped at 500 entries.
- Terminal transcript, capped at 2,000 output rows.
- Theme, sound, reduced-motion, and layout preferences.

Ephemeral animation timers, DOM state, WebGL objects, and pending UI transitions are never persisted.

On startup, persistence is validated and migrated by schema version. Invalid state is copied to a local backup key before the world resets. If storage is unavailable, the app continues in memory and emits a non-blocking terminal warning.

`reset --all` requires a typed confirmation before clearing the persisted world. Reset returns the user to a fresh local session without changing the fixed login credentials.

## 12. Error Handling

Errors are rendered as terminal output rather than web toasts whenever the user action originated in the terminal.

- Unknown commands return `command not found` plus near matches.
- Invalid arguments return concise usage and one example.
- Permission errors identify the current user but do not reveal the mission solution.
- Unreachable hosts explain whether discovery or routing is missing.
- Locked objectives allow ordinary command behavior while withholding gated results.
- Internal engine errors roll back the transaction, write a local diagnostic entry, and restore the prompt.
- Persistence errors keep the in-memory session active.
- Rendering errors are caught by an error boundary that offers session restoration.
- WebGL errors use a static particle fallback without blocking login.

## 13. Local-only Safety Boundary

The renderer must never invoke a real shell, Node process API, native SSH client, scanner, packet API, or remote target service.

The redesign removes runtime external lookups, including public IP geolocation and network time. Required fonts and visual assets are bundled locally. Electron preload exposes only narrowly required application controls. Simulation commands cannot call preload APIs.

The UI must label itself as a local simulation in persistent chrome and in `help` output without weakening the visual theme.

## 14. Performance and Accessibility

Targets:

- Login form ready in at most three seconds and Command Deck ready within five seconds after valid credential submission.
- First non-streaming command response in at most 100 ms on a supported device.
- Desktop target of 60 FPS.
- Supported mobile target of at least 30 FPS.
- No unbounded terminal, history, log, or particle collections.

Implementation constraints:

- Cap device pixel ratio for WebGL.
- Adapt particle count by viewport and reduced-motion setting.
- Avoid mounting hidden heavy Three.js or chart surfaces.
- Keep terminal transcript bounded and render only the needed visible window when necessary.
- Preserve keyboard focus after command completion.
- Provide visible focus, semantic buttons, accessible names, and sufficient contrast.
- Support keyboard-only navigation.
- Keep mobile touch targets at least 44 px where practical.
- Respect safe areas and software-keyboard viewport changes.

## 15. Testing Strategy

### 15.1 Unit tests

- Tokenization, quoting, aliases, missing arguments, and near-match suggestions.
- Every command handler's real state transition.
- Permission, discovery, routing, and session preconditions.
- Mission completion predicates and unlocks.
- State bounding for history and transcript.
- Persistence validation and migrations.

### 15.2 Integration tests

- The six-stage campaign from a fresh deterministic world.
- Free exploration before, during, and after missions.
- Multiple SSH sessions and directory contexts.
- Reload and restoration during a mission.
- Corrupt-state recovery and `reset --all` confirmation.
- Error rollback preserving prior world state.

### 15.3 Browser tests

- Desktop at 1440 × 900: boot, login, handshake, command execution, session switching, and persistence.
- Mobile at 390 × 844: login, software-keyboard layout, accessory keys, command execution, sheets, rotation-safe layout, and persistence.
- No blank page, framework overlay, clipping, inaccessible controls, or relevant console errors.
- Particle effect renders on desktop and adapts or falls back on mobile and reduced-motion settings.

### 15.4 Electron verification

- TypeScript and production renderer builds.
- Electron main and preload compilation.
- Packaged asset paths.
- Frameless window close behavior.
- Verification that simulation commands cannot reach Electron or Node execution APIs.

## 16. Acceptance Criteria

The redesign is accepted when:

1. The login form is ready within three seconds; after `test` / `123` is submitted, the Command Deck is ready within five seconds.
2. The welcome page retains a responsive right-side particle morph effect.
3. The same command and mission functionality works at 1440 × 900 and 390 × 844.
4. The command engine supports every first-release command family with loose syntax and Linux-style errors.
5. The six-stage campaign is completable, resumable, and compatible with free exploration.
6. Reload restores missions, hosts, files, sessions, history, transcript, and preferences.
7. `reset --all` safely returns the simulation to its initial state.
8. No command executes a real process, opens real SSH, scans a network, or calls a target service.
9. The application has no required runtime external network dependency.
10. Production TypeScript, Vite, and Electron builds pass.
11. Browser validation passes for the supported desktop and mobile viewports.

## 17. Migration from the Current App

The implementation will:

- Reuse and optimize the welcome particle system and selected background treatments.
- Preserve the fixed login behavior and current close control where appropriate.
- Replace the old long authentication, injection, and terminal-cutscene sequence with the compressed handshake.
- Replace the dashboard with the Command Deck.
- Split the current large dashboard responsibilities into terminal, navigation, telemetry, command-engine, world, mission, and persistence modules.
- Remove obsolete static prototype copies and unused model-generation code after references are verified.
- Remove simulated dashboard modules that do not fit the new command world; their useful ideas are represented through command handlers and missions instead.
- Remove public geolocation, network-time, and remote-font runtime dependencies.

Implementation planning must preserve the user's current uncommitted time-limit and credential changes while replacing the surrounding UI.

Because this is a cohesive but substantial redesign, the implementation plan must stage the work into independently verifiable increments: simulation foundation, command and mission engine, entry flow, Command Deck desktop UI, mobile adaptation, persistence and recovery, then full browser and Electron QA.
