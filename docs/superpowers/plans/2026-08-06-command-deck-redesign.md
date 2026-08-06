# SEK//OS Command Deck Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current cinematic dashboard demo with a responsive, terminal-first, locally simulated Linux/SSH Command Deck while preserving the welcome particle morph.

**Architecture:** A pure TypeScript simulation layer owns the deterministic world, command registry, missions, and persistence. React renders a compressed boot/login/handshake flow and a Command Deck that dispatches commands into that layer; desktop and mobile use the same store and command engine. Electron remains a narrow shell that can close the application but cannot expose process, filesystem, SSH, or scanner APIs to simulation commands.

**Tech Stack:** Electron 42, React 19, TypeScript 6, Vite 8, Zustand 5, Framer Motion 12, Three.js 0.184, Vitest, Playwright.

## Global Constraints

- Keep the approved `test` / `123` fixed login.
- Preserve the approved removal of the date/time expiry gate.
- The login form must be ready within three seconds; after valid credentials are submitted, the Command Deck must be ready within five seconds.
- Preserve the right-side welcome particle morph, with adaptive density and a reduced-motion/static fallback.
- All commands, hosts, files, credentials, SSH sessions, scans, logs, processes, exploits, and exports are local simulation only.
- Do not execute a real process, access the real filesystem, open SSH, scan a network, capture packets, or call a target API.
- Remove runtime public-IP geolocation, network-time, proxy, and remote-font dependencies.
- Desktop 1440 × 900 and mobile 390 × 844 must expose the same commands, missions, sessions, and persistence.
- Persist mission progress, discovered hosts, virtual filesystem mutations, sessions, history, transcript, and settings under the versioned `sek-sim-v1` key.
- Cap command history at 500 entries and transcript output at 2,000 rows.
- New production behavior follows red-green-refactor: write the failing real-behavior test, observe the intended failure, implement the minimum change, then rerun the focused and affected suites.
- Preserve unrelated user changes. Stage only files named in each task.
- Keep files focused; do not rebuild a monolithic replacement for `Dashboard.tsx`.

## Execution Precondition: Preserve the Approved Dirty Baseline

The working tree already contains the approved time-limit removal and credential update in `README.md`, `scripts/visual-smoke.mjs`, `src/lib/auth.ts`, and `src/pages/LoadingPage.tsx`. Before creating an isolated implementation worktree, verify and commit only those four files:

```powershell
git diff --check -- README.md scripts/visual-smoke.mjs src/lib/auth.ts src/pages/LoadingPage.tsx
npm run build
git add -- README.md scripts/visual-smoke.mjs src/lib/auth.ts src/pages/LoadingPage.tsx
git commit -m "fix: remove expiry and set test credentials"
```

Expected: build exit code 0; the commit contains only the four named files. Do not add `.superpowers/` visual-companion artifacts.

## Target File Structure

```text
src/
  app/
    AppFlow.tsx                       # phase routing and global visual chrome
  pages/
    BootPage.tsx                      # ≤3 second boot sequence
    LoginPage.tsx                     # fixed credentials + particle panel
    HandshakePage.tsx                 # ≤5 second session restore animation
    CommandDeckPage.tsx               # responsive shell composition
  components/
    terminal/
      TerminalPane.tsx                # transcript viewport
      CommandPrompt.tsx               # prompt input and history navigation
      MobileKeyRow.tsx                # Esc/Ctrl/Tab/arrows/pipe/home shortcuts
    navigation/
      NavigationRail.tsx              # desktop Home/Sessions/Missions/Settings
      MobileNavigation.tsx            # mobile four-item navigation
    panels/
      SessionsPanel.tsx               # simulated SSH session switcher
      MissionsPanel.tsx               # mission/objective view
      SettingsPanel.tsx               # sound/motion/reset controls
      TelemetryPanel.tsx              # objective/session/host metrics only
    ErrorBoundary.tsx                 # renderer recovery UI
  simulation/
    types.ts                           # public domain contracts
    world/
      createInitialWorld.ts           # deterministic world fixture
      filesystem.ts                   # normalized virtual-path operations
      worldQueries.ts                  # host/session/credential lookups
    engine/
      tokenize.ts                      # quote-aware tokenization
      commandRegistry.ts               # registry and suggestions
      executeCommand.ts                # transaction, rollback, mission evaluation
      output.ts                        # terminal line factory and bounds
    commands/
      shell.ts                         # shell/process-independent commands
      files.ts                         # virtual filesystem commands
      network.ts                       # simulated recon/network commands
      ssh.ts                           # simulated sessions/tunnels/scp
      forensics.ts                     # logs/hash/audit/timeline commands
      privilege.ts                     # simulated process/service/escalation commands
      missions.ts                      # mission and application meta commands
      index.ts                         # first-release registry
    missions/
      definitions.ts                   # six-stage campaign data
      evaluateMissions.ts              # objective completion and unlocks
    persistence/
      simulationStorage.ts             # validation, migration, backup, bounds
  store/
    useAppStore.ts                     # boot/login/handshake/deck state
    useSimulationStore.ts              # persisted simulation actions
  three/
    modelQuality.ts                     # adaptive particle quality policy
tests/
  e2e/
    entry-flow.spec.ts
    command-deck.spec.ts
    mobile-command-deck.spec.ts
    local-only.spec.ts
vitest.config.ts
playwright.config.ts
```

Files removed in the final cleanup task are listed explicitly there, after replacement behavior is tested.

---

### Task 1: Test Harness and Deterministic Simulation World

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `vitest.config.ts`
- Create: `src/simulation/types.ts`
- Create: `src/simulation/world/createInitialWorld.ts`
- Test: `src/simulation/world/createInitialWorld.test.ts`

**Interfaces:**
- Produces: `createInitialWorld(seed?: number): SimulationWorld`
- Produces: shared domain types `SimulationWorld`, `SimHost`, `VirtualEntry`, `SimSession`, `Credential`, `MissionState`, `TerminalLine`, `SimulationSettings`, `CommandHandler`, and `CommandExecution`
- Consumes: no new application interfaces

- [ ] **Step 1: Add the unit-test runner without changing production behavior**

Run:

```powershell
npm install --save-dev vitest@^3.2.4
```

Add these scripts to `package.json`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
```

- [ ] **Step 2: Write the failing deterministic-world test**

Create `src/simulation/world/createInitialWorld.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createInitialWorld } from './createInitialWorld';

describe('createInitialWorld', () => {
  it('creates the stable tutorial world and local root session', () => {
    const world = createInitialWorld(1337);

    expect(world.schemaVersion).toBe(1);
    expect(Object.keys(world.hosts)).toHaveLength(10);
    expect(world.hosts.gateway.ip).toBe('10.0.8.1');
    expect(world.hosts.node14.ip).toBe('10.0.8.14');
    expect(world.hosts.node14.discovered).toBe(false);
    expect(world.sessions.local).toMatchObject({
      hostId: 'gateway',
      username: 'root',
      cwd: '/root',
      privilege: 'root',
    });
    expect(world.activeSessionId).toBe('local');
    expect(world.history).toEqual([]);
    expect(world.transcript).toEqual([]);
  });

  it('returns the same tutorial-critical data for the same seed', () => {
    expect(createInitialWorld(1337)).toEqual(createInitialWorld(1337));
  });
});
```

- [ ] **Step 3: Run the test and verify the intended failure**

Run:

```powershell
npm test -- src/simulation/world/createInitialWorld.test.ts
```

Expected: FAIL because `./createInitialWorld` does not exist.

- [ ] **Step 4: Define the domain contracts and initial world**

Implement these public shapes in `src/simulation/types.ts`:

```ts
export type OutputTone = 'normal' | 'muted' | 'success' | 'warning' | 'danger' | 'info';
export type PrivilegeLevel = 'guest' | 'user' | 'root';
export type MissionId = 'recon' | 'foothold' | 'forensics' | 'pivot' | 'root' | 'extract';

export type TerminalLine = {
  id: string;
  text: string;
  tone: OutputTone;
  timestamp: number;
};

export type VirtualEntry = {
  path: string;
  kind: 'file' | 'directory';
  owner: string;
  mode: string;
  content?: string;
};

export type SimService = { port: number; name: string; version: string; discovered: boolean };
export type SimProcess = { pid: number; name: string; user: string; state: 'running' | 'stopped' };

export type SimHost = {
  id: string;
  ip: string;
  hostname: string;
  role: 'gateway' | 'linux' | 'nas' | 'camera' | 'database' | 'application';
  subnet: string;
  discovered: boolean;
  services: SimService[];
  processes: SimProcess[];
  filesystem: Record<string, VirtualEntry>;
};

export type Credential = {
  id: string;
  hostId: string;
  username: string;
  secret: string;
  discovered: boolean;
};

export type SimSession = {
  id: string;
  hostId: string;
  username: string;
  cwd: string;
  privilege: PrivilegeLevel;
  connectedAt: number;
};

export type MissionState = {
  id: MissionId;
  status: 'locked' | 'available' | 'active' | 'complete';
  objectiveIndex: number;
  completedObjectives: string[];
};

export type SimulationSettings = {
  sound: boolean;
  reducedMotion: boolean;
  telemetryOpen: boolean;
  theme: 'phosphor';
};

export type SimulationWorld = {
  schemaVersion: 1;
  seed: number;
  hosts: Record<string, SimHost>;
  credentials: Record<string, Credential>;
  sessions: Record<string, SimSession>;
  sessionOrder: string[];
  activeSessionId: string;
  missions: Record<MissionId, MissionState>;
  activeMissionId: MissionId | null;
  evidence: string[];
  routes: string[];
  history: string[];
  transcript: TerminalLine[];
  nextLineSequence: number;
  settings: SimulationSettings;
  pendingConfirmation: null | { kind: 'reset-all'; token: 'RESET' };
  pendingChoice: null | { kind: 'host'; options: string[] };
};

export type CommandContext = { world: SimulationWorld; now: number };
export type CommandResult = { world: SimulationWorld; lines: Omit<TerminalLine, 'id' | 'timestamp'>[] };
export type CommandHandler = {
  name: string;
  aliases: string[];
  usage: string;
  summary: string;
  execute: (args: string[], context: CommandContext) => CommandResult;
};
export type CommandExecution = CommandResult & { commandName: string | null };
```

Implement `createInitialWorld(1337)` with ten literal host records: `gateway`, `node14`, `node27`, `nas31`, `camera42`, `db50`, `app61`, `node72`, `camera83`, and `archive90`. Only `gateway` starts discovered. Include the tutorial-critical paths `/root`, `/etc`, `/etc/hosts`, `/var/log/sek/bootstrap.log`, `/opt/sek`, and `/tmp` on the gateway; include `/srv/archive/manifest.db` and `/root/.ssh/archive.key` on `node14`; include `/srv/archive/objective.enc` and `/exports` on `archive90`. Store `ops-alpha` for `node14` and `archive-root` for `archive90`, both initially undiscovered. Initialize `routes` as `['10.0.8.0/24']`, `nextLineSequence` as `1`, `theme` as `phosphor`, `recon` as available, and the other five missions as locked.

- [ ] **Step 5: Run focused tests and type checking**

Run:

```powershell
npm test -- src/simulation/world/createInitialWorld.test.ts
npm run typecheck
```

Expected: both commands exit 0.

- [ ] **Step 6: Commit the deterministic foundation**

```powershell
git add -- package.json package-lock.json vitest.config.ts src/simulation/types.ts src/simulation/world/createInitialWorld.ts src/simulation/world/createInitialWorld.test.ts
git commit -m "feat: add deterministic simulation world"
```

---

### Task 2: Tokenizer, Command Registry, and Transaction Engine

**Files:**
- Create: `src/simulation/engine/tokenize.ts`
- Create: `src/simulation/engine/tokenize.test.ts`
- Create: `src/simulation/engine/commandRegistry.ts`
- Create: `src/simulation/engine/commandRegistry.test.ts`
- Create: `src/simulation/engine/output.ts`
- Create: `src/simulation/engine/executeCommand.ts`
- Create: `src/simulation/engine/executeCommand.test.ts`

**Interfaces:**
- Consumes: `CommandHandler`, `CommandExecution`, and `SimulationWorld` from Task 1
- Produces: `tokenize(input: string): string[]`
- Produces: `createCommandRegistry(handlers: CommandHandler[]): CommandRegistry`
- Produces: `executeCommand(input: string, world: SimulationWorld, registry: CommandRegistry, now?: number): CommandExecution`
- Produces: `appendBoundedOutput(world, input, lines, now): SimulationWorld`

- [ ] **Step 1: Write failing parser and registry tests**

Create tests that assert literal behavior:

```ts
import { describe, expect, it } from 'vitest';
import { tokenize } from './tokenize';

describe('tokenize', () => {
  it('keeps quoted paths and escaped spaces together', () => {
    expect(tokenize('grep "ssh user" /var/log/auth.log')).toEqual([
      'grep',
      'ssh user',
      '/var/log/auth.log',
    ]);
    expect(tokenize('cat /opt/sek/key\\ file')).toEqual(['cat', '/opt/sek/key file']);
  });

  it('rejects an unclosed quote', () => {
    expect(() => tokenize('cat "broken')).toThrow('unclosed quote');
  });
});
```

In `commandRegistry.test.ts`, register a `scan` handler with alias `nmap`; assert both names resolve to the same handler and `suggest('scna')` returns `['scan']`.

In `executeCommand.test.ts`, create a handler that throws after producing a modified local copy; assert the returned world equals the pre-command world and output contains `internal simulation error`.

- [ ] **Step 2: Run tests and verify missing-module failures**

```powershell
npm test -- src/simulation/engine/tokenize.test.ts src/simulation/engine/commandRegistry.test.ts src/simulation/engine/executeCommand.test.ts
```

Expected: FAIL because the engine modules do not exist.

- [ ] **Step 3: Implement quote-aware tokenization and registry lookup**

Use this registry contract:

```ts
export type CommandRegistry = {
  resolve: (name: string) => CommandHandler | undefined;
  suggest: (name: string) => string[];
  list: () => CommandHandler[];
};
```

Normalize command names to lowercase. Reject duplicate names or aliases during registry creation. Implement a small Levenshtein-distance helper inside `commandRegistry.ts`; return at most three unique suggestions with distance at most `max(2, floor(input.length / 3))`.

- [ ] **Step 4: Implement atomic execution and bounded output**

`executeCommand` must:

1. Trim empty input and return the unchanged world with no lines.
2. Tokenize input and turn tokenizer errors into warning output.
3. Resolve the handler or return `command not found: <name>` plus suggestions.
4. Preserve an original snapshot and pass a separate `structuredClone` working world to the handler so accidental handler mutation cannot corrupt the input.
5. Catch exceptions and discard the handler result.
6. Append the submitted command to history.
7. Add stable line IDs in the format `line-<nextLineSequence>` and increment `nextLineSequence` for every emitted line.
8. Cap history at 500 and transcript at 2,000.

Use this failure line:

```ts
{ text: '[ERR] internal simulation error; transaction rolled back', tone: 'danger' }
```

- [ ] **Step 5: Run engine tests and the full unit suite**

```powershell
npm test -- src/simulation/engine
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit the command engine**

```powershell
git add -- src/simulation/engine
git commit -m "feat: add transactional command engine"
```

---

### Task 3: Virtual Filesystem, Shell, and File Commands

**Files:**
- Create: `src/simulation/world/filesystem.ts`
- Create: `src/simulation/world/filesystem.test.ts`
- Create: `src/simulation/world/worldQueries.ts`
- Create: `src/simulation/commands/shell.ts`
- Create: `src/simulation/commands/files.ts`
- Create: `src/simulation/commands/shell-files.test.ts`

**Interfaces:**
- Consumes: Task 1 world types and Task 2 `CommandHandler`
- Produces: `resolvePath(cwd: string, input: string): string`
- Produces: `readEntry(world, sessionId, path): VirtualEntry | undefined`
- Produces: `listDirectory(world, sessionId, path): VirtualEntry[]`
- Produces: `shellCommands: CommandHandler[]` and `fileCommands: CommandHandler[]`

- [ ] **Step 1: Write failing filesystem and shell tests**

Cover these real behaviors:

```ts
it('changes directory without touching the real filesystem', () => {
  const after = run('cd /etc', createInitialWorld()).world;
  expect(after.sessions.local.cwd).toBe('/etc');
});

it('reads a virtual file and refuses a missing file', () => {
  expect(text(run('cat /etc/hosts', createInitialWorld()))).toContain('10.0.8.1');
  expect(text(run('cat /etc/shadow', createInitialWorld()))).toContain('Permission denied');
});

it('supports help, history, whoami, pwd, and ls', () => {
  const world = createInitialWorld();
  expect(text(run('whoami', world))).toContain('root');
  expect(text(run('pwd', world))).toContain('/root');
  expect(text(run('ls /', world))).toContain('etc');
});
```

The test helper `run` must call the real Task 2 engine with the real shell/file registry; do not call handlers directly.

- [ ] **Step 2: Run focused tests and verify the expected failures**

```powershell
npm test -- src/simulation/world/filesystem.test.ts src/simulation/commands/shell-files.test.ts
```

Expected: FAIL because filesystem helpers and handlers do not exist.

- [ ] **Step 3: Implement normalized virtual-path operations**

`resolvePath` must collapse `.`, `..`, and duplicate slashes, always return an absolute path, and never inspect the host OS. `readEntry` and `listDirectory` must select the filesystem from the active simulated host. Permission checks use the entry owner/mode and session privilege.

- [ ] **Step 4: Implement the shell and file registry entries**

Implement these exact command behaviors:

| Command | Required simulated behavior |
| --- | --- |
| `help` | list command families or show one handler's usage |
| `clear` | clear transcript but preserve history and world |
| `history` | print numbered bounded command history |
| `whoami`, `id`, `groups` | report active simulated user and privilege |
| `pwd`, `cd`, `ls` | operate on active session and virtual paths |
| `cat`, `tail`, `grep`, `find` | read/search only virtual entries |
| `cp`, `mv`, `chmod` | mutate virtual entries only after permission checks |
| `env` | print fixed simulated variables including `SEK_SIMULATION=1` |
| `ps`, `top`, `jobs`, `kill` | report or mutate simulated process data stored on the host |

When `grep` returns the literal `credential_ref=ops-alpha` marker from `/var/log/sek/bootstrap.log`, it also marks credential `ops-alpha` discovered and adds evidence `credential-ops-alpha`. This is a simulation-world effect attached to that virtual clue, not a real filesystem or credential lookup.

Use Linux-style `No such file or directory`, `Not a directory`, and `Permission denied` lines. `clear` returns a world with `transcript: []`; the engine then appends no visible success line.

- [ ] **Step 5: Run focused, full, and type tests**

```powershell
npm test -- src/simulation/world src/simulation/commands/shell-files.test.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit shell and virtual filesystem behavior**

```powershell
git add -- src/simulation/world/filesystem.ts src/simulation/world/filesystem.test.ts src/simulation/world/worldQueries.ts src/simulation/commands/shell.ts src/simulation/commands/files.ts src/simulation/commands/shell-files.test.ts
git commit -m "feat: add virtual shell and filesystem commands"
```

---

### Task 4: Simulated Network and SSH Sessions

**Files:**
- Create: `src/simulation/commands/network.ts`
- Create: `src/simulation/commands/ssh.ts`
- Create: `src/simulation/commands/network-ssh.test.ts`

**Interfaces:**
- Consumes: `SimulationWorld`, Task 2 handler contract, and Task 3 world queries
- Produces: `networkCommands: CommandHandler[]`
- Produces: `sshCommands: CommandHandler[]`
- Produces: session IDs in the stable format `ssh-<hostId>-<ordinal>`

- [ ] **Step 1: Write failing end-to-end command tests**

Use the real engine and assert:

```ts
it('discovers hosts and services without making a network request', () => {
  const scanned = run('scan 10.0.8.0/24', createInitialWorld()).world;
  expect(scanned.hosts.node14.discovered).toBe(true);
  expect(scanned.hosts.node14.services.find((service) => service.port === 22)?.discovered).toBe(true);
});

it('requires discovery and a simulated credential before ssh succeeds', () => {
  const initial = createInitialWorld();
  expect(text(run('ssh ops@10.0.8.14', initial))).toContain('host unreachable');

  const discovered = run('scan', initial).world;
  expect(text(run('ssh ops@10.0.8.14', discovered))).toContain('Permission denied');

  const withCredential = structuredClone(discovered);
  withCredential.credentials['ops-alpha'].discovered = true;
  const connected = run('ssh 14', withCredential).world;
  expect(connected.sessions[connected.activeSessionId]).toMatchObject({ hostId: 'node14', username: 'ops' });
});
```

- [ ] **Step 2: Run and observe missing-handler failures**

```powershell
npm test -- src/simulation/commands/network-ssh.test.ts
```

Expected: FAIL because the network/SSH handlers are absent.

- [ ] **Step 3: Implement network command behavior**

Implement:

- `scan` and alias `nmap`: discover literal hosts in the requested simulated subnet and reveal their services.
- `ping`: deterministic three-line latency output for discovered reachable hosts.
- `ports`: list discovered services for one host.
- `hosts`: list discovered hostnames, addresses, and roles.
- `netstat`: list active simulated listeners and tunnels on the active host.
- `traceroute` and `route`: use literal world routes; never resolve external DNS.
- `whois`: return a clearly simulated local registry record.
- `inspect`: show normalized host/service/credential metadata that is already discovered.

Default `scan` to the active host's subnet. Support `scan local` as the same operation.

- [ ] **Step 4: Implement SSH/session command behavior**

Implement:

- `ssh` and alias `connect`: infer a unique discovered host suffix, validate credentials, create and activate a session.
- `sessions`: list session IDs, host, user, cwd, and active marker.
- `disconnect` and `exit`: remove the active SSH session and return to the previous session; never remove `local`.
- `fingerprint`: show only discovered simulated host fingerprints.
- `keys`: show discovered keys; when run as root on `node14`, reading `/root/.ssh/archive.key` discovers the simulated `archive-root` credential.
- `tunnel` and `proxy`: add simulated routes required by the pivot mission.
- `scp`: copy between virtual filesystems only; an `localhost:/exports/` destination records a simulated export and never creates a real file.

Ambiguous host shorthand must set `pendingChoice` and output numbered candidates; `select <number>` completes the deferred host selection.

- [ ] **Step 5: Verify focused and full behavior**

```powershell
npm test -- src/simulation/commands/network-ssh.test.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit network and SSH simulation**

```powershell
git add -- src/simulation/commands/network.ts src/simulation/commands/ssh.ts src/simulation/commands/network-ssh.test.ts
git commit -m "feat: add simulated network and ssh commands"
```

---

### Task 5: Forensics, Services, and Privilege Simulation

**Files:**
- Create: `src/simulation/commands/forensics.ts`
- Create: `src/simulation/commands/privilege.ts`
- Create: `src/simulation/commands/forensics-privilege.test.ts`

**Interfaces:**
- Consumes: Task 1 world and Task 2 handler contracts
- Produces: `forensicsCommands: CommandHandler[]`
- Produces: `privilegeCommands: CommandHandler[]`
- Adds evidence IDs `credential-ops-alpha`, `audit-sek-agent`, `manifest-hash`, and `root-sek-agent`

- [ ] **Step 1: Write failing evidence and escalation tests**

```ts
it('discovers the tutorial credential through virtual log analysis', () => {
  const result = run('grep credential /var/log/sek/bootstrap.log', createInitialWorld());
  expect(result.world.credentials['ops-alpha'].discovered).toBe(true);
  expect(result.world.evidence).toContain('credential-ops-alpha');
});

it('keeps privilege escalation locked until audit evidence is discovered', () => {
  const sshWorld = worldOnNode14AsOps();
  expect(text(run('sudo -s', sshWorld))).toContain('Permission denied');

  const audited = run('audit sek-agent', sshWorld).world;
  const exploited = run('exploit sek-agent', audited).world;
  const root = run('sudo -s', exploited).world;
  expect(root.sessions[root.activeSessionId].privilege).toBe('root');
});
```

- [ ] **Step 2: Run tests and verify absent-command failures**

```powershell
npm test -- src/simulation/commands/forensics-privilege.test.ts
```

Expected: FAIL because the handlers do not exist.

- [ ] **Step 3: Implement forensics commands**

Implement `journalctl`, `logs`, `dmesg`, `audit`, `hash`, `strings`, `events`, `trace`, `timeline`, `watch`, and `diff`. All output comes from virtual entries or literal deterministic host data. `hash` uses Web Crypto or a pure deterministic hash helper against virtual file content; it never opens a host file. `watch` emits a bounded snapshot rather than creating an unbounded timer.

Specific evidence effects:

- Task 3's `grep credential /var/log/sek/bootstrap.log` behavior remains the only path that discovers `ops-alpha`.
- `audit sek-agent` on `node14` adds `audit-sek-agent`.
- `hash /srv/archive/manifest.db` adds `manifest-hash`.

- [ ] **Step 4: Implement service and privilege commands**

Implement `services`, `systemctl`, `sudo`, `su`, and `exploit`. `exploit` accepts only literal simulated service IDs. `exploit sek-agent` succeeds only after `audit-sek-agent`, adds `root-sek-agent`, and does not change privilege by itself. `sudo -s` or `su root` changes the active simulated session to root only after `root-sek-agent` exists.

- [ ] **Step 5: Run focused, full, and type tests**

```powershell
npm test -- src/simulation/commands/forensics-privilege.test.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit forensics and privilege simulation**

```powershell
git add -- src/simulation/commands/forensics.ts src/simulation/commands/privilege.ts src/simulation/commands/forensics-privilege.test.ts
git commit -m "feat: add forensic and privilege simulations"
```

---

### Task 6: Mission Engine and Complete Command Registry

**Files:**
- Create: `src/simulation/missions/definitions.ts`
- Create: `src/simulation/missions/evaluateMissions.ts`
- Create: `src/simulation/missions/evaluateMissions.test.ts`
- Create: `src/simulation/commands/missions.ts`
- Create: `src/simulation/commands/index.ts`
- Modify: `src/simulation/engine/executeCommand.ts`
- Test: `src/simulation/missions/campaign.integration.test.ts`

**Interfaces:**
- Consumes: every command array from Tasks 3–5
- Produces: `missionDefinitions: Record<MissionId, MissionDefinition>`
- Produces: `evaluateMissions(before, after, commandName): { world: SimulationWorld; lines: Omit<TerminalLine, 'id' | 'timestamp'>[] }`
- Produces: `missionCommands: CommandHandler[]`
- Produces: `commandRegistry` containing every first-release handler and alias

Define the mission contracts in `definitions.ts`:

```ts
export type MissionObjective = {
  id: string;
  text: string;
  hint: string;
  isComplete: (world: SimulationWorld) => boolean;
};

export type MissionDefinition = {
  id: MissionId;
  title: string;
  brief: string;
  objectives: MissionObjective[];
  unlocks: MissionId | null;
};
```

- [ ] **Step 1: Write failing mission predicate tests**

Define and test these exact completion predicates:

| Mission | Completion predicate |
| --- | --- |
| `recon` | `node14` discovered and SSH port discovered |
| `foothold` | an active or retained session exists for `node14` as `ops` |
| `forensics` | evidence includes `audit-sek-agent` and `manifest-hash` |
| `pivot` | route `10.0.16.0/24` exists and `archive90` is discovered |
| `root` | evidence includes `root-sek-agent` and one session has root on `node14` |
| `extract` | evidence includes `objective-exported` |

Test that completing one mission marks it complete and unlocks the next without deleting free-shell state.

- [ ] **Step 2: Write the failing full-campaign integration test**

Use this literal command path through the real registry:

```ts
const commands = [
  'use recon',
  'scan 10.0.8.0/24',
  'ports 10.0.8.14',
  'use foothold',
  'grep credential /var/log/sek/bootstrap.log',
  'ssh ops@10.0.8.14',
  'use forensics',
  'journalctl',
  'audit sek-agent',
  'hash /srv/archive/manifest.db',
  'use pivot',
  'tunnel 10.0.16.0/24',
  'scan 10.0.16.0/24',
  'use root',
  'exploit sek-agent',
  'sudo -s',
  'use extract',
  'keys',
  'ssh root@10.0.16.90',
  'find / -name objective.enc',
  'scp /srv/archive/objective.enc localhost:/exports/',
];

const finalWorld = commands.reduce((world, input) => execute(input, world).world, createInitialWorld(1337));
expect(Object.values(finalWorld.missions).every((mission) => mission.status === 'complete')).toBe(true);
expect(finalWorld.evidence).toContain('objective-exported');
```

- [ ] **Step 3: Run mission tests and observe failures**

```powershell
npm test -- src/simulation/missions
```

Expected: FAIL because definitions/evaluation/registry integration do not exist.

- [ ] **Step 4: Implement mission definitions and evaluation**

Each `MissionDefinition` contains `id`, `title`, `brief`, objective-local hints, and `unlocks`. Keep one active objective index. `evaluateMissions` runs after a successful command transaction and adds one success line when an objective or mission completes; repeated evaluation is idempotent.

- [ ] **Step 5: Implement mission and application-control commands**

Implement:

- `missions`, `use`, `objective`, `status`, `hint`, and `inventory`.
- `save`, which returns `simulation state flushed · schema v1`; the store performs the actual automatic persistence.
- `sound on|off`, `reduced-motion on|off`, and `theme phosphor`.
- `reset --all`, which sets `pendingConfirmation` and asks for `confirm RESET`.
- `confirm RESET`, which returns a fresh `createInitialWorld` only when the pending token matches.
- `select <number>`, which resolves Task 4's pending host choice.

Build `commandRegistry` from all command arrays. Reject duplicate aliases at module initialization.

- [ ] **Step 6: Run campaign, full, and type tests**

```powershell
npm test -- src/simulation/missions
npm test
npm run typecheck
```

Expected: campaign and all prior tests pass.

- [ ] **Step 7: Commit missions and complete registry**

```powershell
git add -- src/simulation/missions src/simulation/commands/missions.ts src/simulation/commands/index.ts src/simulation/engine/executeCommand.ts
git commit -m "feat: add hybrid mission campaign"
```

---

### Task 7: Versioned Persistence and Simulation Store

**Files:**
- Create: `src/simulation/persistence/simulationStorage.ts`
- Create: `src/simulation/persistence/simulationStorage.test.ts`
- Create: `src/store/useSimulationStore.ts`
- Create: `src/store/useSimulationStore.test.ts`

**Interfaces:**
- Consumes: `createInitialWorld`, `executeCommand`, and `commandRegistry`
- Produces: `STORE_NAME = 'sek-sim-v1'`
- Produces: `hydrateSimulation(raw: string | null): HydrationResult`
- Produces: `serializeSimulation(world: SimulationWorld): string`
- Produces: `useSimulationStore` actions `submitCommand`, `selectSession`, `setPanel`, `setSetting`, `resetWorld`, and `restoreWorld`

The store shape is:

```ts
export type PanelId = null | 'sessions' | 'missions' | 'settings';

export type SimulationStoreState = {
  world: SimulationWorld;
  activePanel: PanelId;
  submitCommand: (input: string) => void;
  selectSession: (sessionId: string) => void;
  setPanel: (panel: PanelId) => void;
  setSetting: <K extends keyof SimulationSettings>(key: K, value: SimulationSettings[K]) => void;
  resetWorld: (confirmation: string) => boolean;
  restoreWorld: () => void;
};
```

- [ ] **Step 1: Write failing migration and bound tests**

Assert:

- Null storage creates `createInitialWorld(1337)`.
- A valid schema-v1 value restores sessions, missions, and settings.
- Invalid JSON returns a fresh world and a `backupRaw` value.
- History is truncated to the newest 500 entries.
- Transcript is truncated to the newest 2,000 lines.
- Unknown schema versions return a fresh world plus the original backup.

- [ ] **Step 2: Write failing store action tests**

Create the store through an exported `createSimulationStore(storage)` factory so tests can pass a real in-memory `Storage` implementation. Assert that `submitCommand('scan')` updates discovered hosts and persists `sek-sim-v1`; assert `resetWorld('wrong')` refuses and `resetWorld('RESET')` clears progress.

- [ ] **Step 3: Run persistence tests and observe failures**

```powershell
npm test -- src/simulation/persistence src/store/useSimulationStore.test.ts
```

Expected: FAIL because persistence/store modules do not exist.

- [ ] **Step 4: Implement schema validation, backup, and bounds**

Use explicit property checks rather than trusting parsed JSON. Return:

```ts
export type HydrationResult = {
  world: SimulationWorld;
  backupRaw: string | null;
  warning: string | null;
};
```

The browser adapter stores invalid raw data under `sek-sim-v1-backup-<timestamp>` before replacing it. Storage exceptions keep the active in-memory world and append one warning line.

- [ ] **Step 5: Implement the Zustand store**

Use vanilla Zustand for the testable factory and `useStore` for the React hook. `submitCommand` calls the real command engine, stores the returned world, and flushes after every command. Panel UI state is ephemeral; world and user settings are persisted.

- [ ] **Step 6: Run persistence, store, full, and type tests**

```powershell
npm test -- src/simulation/persistence src/store/useSimulationStore.test.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 7: Commit persistence and store behavior**

```powershell
git add -- src/simulation/persistence src/store/useSimulationStore.ts src/store/useSimulationStore.test.ts
git commit -m "feat: persist simulation sessions and progress"
```

---

### Task 8: Compressed Boot, Fixed Login, and Handshake Flow

**Files:**
- Modify: `package.json`
- Create: `playwright.config.ts`
- Create: `tests/e2e/entry-flow.spec.ts`
- Create: `src/store/useAppStore.ts`
- Create: `src/app/AppFlow.tsx`
- Create: `src/pages/BootPage.tsx`
- Create: `src/pages/LoginPage.tsx`
- Create: `src/pages/HandshakePage.tsx`
- Modify: `src/App.tsx`
- Modify: `src/lib/auth.ts`
- Modify: `src/three/ModelScene.tsx`
- Modify: `src/styles/globals.css`

**Interfaces:**
- Consumes: `validateCredentials`, `ModelScene`, and `useSimulationStore`
- Produces: `AppPhase = 'boot' | 'login' | 'handshake' | 'deck'`
- Produces: `useAppStore` actions `setPhase`, `authenticate`, and `completeHandshake`
- Produces stable selectors `boot-screen`, `login-screen`, `handshake-screen`, and `command-deck`

Use this app-store contract:

```ts
export type AppPhase = 'boot' | 'login' | 'handshake' | 'deck';

export type AppState = {
  phase: AppPhase;
  authError: string | null;
  pendingAuth: { ok: boolean; message?: string } | null;
  setPhase: (phase: AppPhase) => void;
  authenticate: (username: string, password: string) => void;
  completeHandshake: () => void;
};
```

- [ ] **Step 1: Add the web-only and Playwright scripts/configuration**

Add:

```json
"dev:web": "vite --host 127.0.0.1",
"test:e2e": "playwright test"
```

Create `playwright.config.ts` with base URL `http://127.0.0.1:4173`, desktop viewport 1440 × 900, screenshot on failure, and:

```ts
webServer: {
  command: 'npm run dev:web -- --port 4173 --strictPort',
  url: 'http://127.0.0.1:4173',
  reuseExistingServer: true,
}
```

- [ ] **Step 2: Write the failing entry-flow browser test**

```ts
import { expect, test } from '@playwright/test';

test('fixed login reaches the Command Deck within the approved timing', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  const started = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('login-screen')).toBeVisible({ timeout: 3_000 });
  const loginReady = Date.now();

  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  const submitted = Date.now();
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });

  expect(loginReady - started).toBeLessThanOrEqual(3_000);
  expect(Date.now() - submitted).toBeLessThanOrEqual(5_000);
});

test('invalid credentials return to the login form with a field error', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('skip-boot').click();
  await expect(page.getByTestId('login-screen')).toBeVisible();
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('wrong');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByText('输入错误，请联系管理员')).toBeVisible({ timeout: 5_000 });
});
```

- [ ] **Step 3: Run the browser test and verify selector/timing failure**

```powershell
npx playwright install chromium
npm run test:e2e -- tests/e2e/entry-flow.spec.ts
```

Expected: FAIL because the new phase selectors and compressed flow are absent.

- [ ] **Step 4: Implement the app flow and pages**

`BootPage` streams compact local boot lines for 2,000 ms and exposes a `skip-boot` button. `LoginPage` reuses the current login form and `ModelScene`, removes public geolocation, uses `test` / `123`, and labels the app `LOCAL SIMULATION`. `HandshakePage` shows session restore output for 3,000 ms on success; invalid credentials spend the same short handshake interval before returning to Login with the error.

`AppFlow` is the only phase switch. It renders shared background chrome and the close control, while `App.tsx` becomes a thin wrapper around `AppFlow` and `ErrorBoundary` once that boundary exists in Task 12.

- [ ] **Step 5: Run the entry-flow test, unit suite, and type check**

```powershell
npm run test:e2e -- tests/e2e/entry-flow.spec.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit the compressed entry flow**

```powershell
git add -- package.json package-lock.json playwright.config.ts tests/e2e/entry-flow.spec.ts src/store/useAppStore.ts src/app/AppFlow.tsx src/pages/BootPage.tsx src/pages/LoginPage.tsx src/pages/HandshakePage.tsx src/App.tsx src/lib/auth.ts src/three/ModelScene.tsx src/styles/globals.css
git commit -m "feat: add compressed command deck entry flow"
```

---

### Task 9: Desktop Command Deck and Real Terminal Interaction

**Files:**
- Create: `tests/e2e/command-deck.spec.ts`
- Create: `src/pages/CommandDeckPage.tsx`
- Create: `src/components/terminal/TerminalPane.tsx`
- Create: `src/components/terminal/CommandPrompt.tsx`
- Create: `src/components/navigation/NavigationRail.tsx`
- Create: `src/components/panels/TelemetryPanel.tsx`
- Modify: `src/app/AppFlow.tsx`
- Modify: `src/styles/globals.css`

**Interfaces:**
- Consumes: `useSimulationStore` and `TerminalLine`
- Produces: prompt label from `activeSession` as `<username>@<hostname>:<cwd>#|$`
- Produces: `CommandPrompt` props `value`, `onChange`, `onSubmit`, `history`, and `disabled`
- Produces selectors `terminal-transcript`, `command-input`, `telemetry-panel`, and `desktop-navigation`

- [ ] **Step 1: Write the failing desktop interaction test**

```ts
test('executes commands, preserves prompt focus, and updates telemetry', async ({ page }) => {
  await login(page);
  const input = page.getByTestId('command-input');
  await input.fill('scan');
  await input.press('Enter');

  await expect(page.getByTestId('terminal-transcript')).toContainText('10.0.8.14');
  await expect(page.getByTestId('telemetry-panel')).toContainText('hosts 10');
  await expect(input).toBeFocused();
});

test('supports command history and quoted virtual paths', async ({ page }) => {
  await login(page);
  const input = page.getByTestId('command-input');
  await input.fill('grep "credential" /var/log/sek/bootstrap.log');
  await input.press('Enter');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('grep "credential" /var/log/sek/bootstrap.log');
});
```

- [ ] **Step 2: Run the browser test and verify the missing deck failure**

```powershell
npm run test:e2e -- tests/e2e/command-deck.spec.ts
```

Expected: FAIL because the Command Deck components are not implemented.

- [ ] **Step 3: Implement terminal transcript and prompt**

`TerminalPane` renders bounded transcript lines with semantic tone classes and follows the newest output unless the user has scrolled upward. `CommandPrompt` submits on Enter, inserts a newline only with Shift+Enter when multiline is enabled, navigates history with ArrowUp/ArrowDown, completes an unambiguous command name with Tab, and refocuses after each result.

The prompt derives from the active session. Root ends in `#`; user and guest end in `$`.

- [ ] **Step 4: Implement the desktop Command Deck shell**

Compose:

- 56 px navigation rail with Home, Sessions, Missions, Settings.
- Flexible terminal column.
- 280 px collapsible telemetry panel showing active objective, session, discovered host count, discovered port count, and alert count.
- Top status strip with `SEK://OS`, `LOCAL SIMULATION`, active node, user, and local time.

Do not mount Recharts or legacy dashboard modules.

- [ ] **Step 5: Run desktop browser, unit, and build checks**

```powershell
npm run test:e2e -- tests/e2e/command-deck.spec.ts
npm test
npm run build
```

Expected: all commands exit 0; the only accepted build warning is the existing large client chunk until Task 13 cleanup.

- [ ] **Step 6: Commit the desktop Command Deck**

```powershell
git add -- tests/e2e/command-deck.spec.ts src/pages/CommandDeckPage.tsx src/components/terminal/TerminalPane.tsx src/components/terminal/CommandPrompt.tsx src/components/navigation/NavigationRail.tsx src/components/panels/TelemetryPanel.tsx src/app/AppFlow.tsx src/styles/globals.css
git commit -m "feat: build terminal-first command deck"
```

---

### Task 10: Sessions, Missions, Settings, and Reset Panels

**Files:**
- Create: `src/components/panels/SessionsPanel.tsx`
- Create: `src/components/panels/MissionsPanel.tsx`
- Create: `src/components/panels/SettingsPanel.tsx`
- Create: `src/lib/sound.ts`
- Create: `src/lib/sound.test.ts`
- Modify: `src/pages/CommandDeckPage.tsx`
- Modify: `tests/e2e/command-deck.spec.ts`
- Modify: `src/styles/globals.css`

**Interfaces:**
- Consumes: store actions `selectSession`, `setSetting`, and `resetWorld`
- Produces: one shared `activePanel: null | 'sessions' | 'missions' | 'settings'`
- Produces: `playUiSound(kind: 'key' | 'success' | 'warning' | 'session', enabled: boolean): void`
- Produces selectors `sessions-panel`, `missions-panel`, `settings-panel`, and `reset-confirmation`

- [ ] **Step 1: Add failing panel interaction tests**

Assert that:

- Sessions opens, lists `local`, and later lists `node14` after a simulated SSH connection.
- Missions opens and shows Recon as available.
- Settings toggles sound and reduced motion and the values survive reload.
- Reset requires entering literal `RESET`; any other text leaves state unchanged.

Add `src/lib/sound.test.ts` first and assert that `getSoundPattern('success')` returns the literal two-note pattern `[{ frequency: 660, duration: 0.04 }, { frequency: 880, duration: 0.06 }]`, while an unknown value is rejected by TypeScript rather than handled at runtime.

- [ ] **Step 2: Run the panel tests and observe failures**

```powershell
npm run test:e2e -- tests/e2e/command-deck.spec.ts
```

Expected: FAIL on the new panel selectors.

- [ ] **Step 3: Implement accessible desktop panels**

Use a single active panel at a time. Panels are modal drawers on tablet/mobile and inline overlays on desktop. Each has an accessible heading, close button, Escape handling, focus return, and no hidden mounted Three.js/chart content.

Settings includes sound, reduced motion, telemetry-open default, and reset. Reset uses a text field and calls `resetWorld('RESET')` only on exact input.

Implement `sound.ts` with fixed local oscillator patterns for `key`, `success`, `warning`, and `session`. Create the `AudioContext` lazily after the first user gesture, close each oscillator after its bounded duration, and do nothing when sound is disabled. Do not use speech synthesis, remote audio, or downloaded media. Trigger sounds from command submission/result tone, session switching, and explicit panel confirmations.

- [ ] **Step 4: Run browser, unit, and type checks**

```powershell
npm run test:e2e -- tests/e2e/command-deck.spec.ts
npm test -- src/lib/sound.test.ts
npm test
npm run typecheck
```

Expected: all commands exit 0.

- [ ] **Step 5: Commit support panels**

```powershell
git add -- src/components/panels/SessionsPanel.tsx src/components/panels/MissionsPanel.tsx src/components/panels/SettingsPanel.tsx src/lib/sound.ts src/lib/sound.test.ts src/pages/CommandDeckPage.tsx tests/e2e/command-deck.spec.ts src/styles/globals.css
git commit -m "feat: add command deck support panels"
```

---

### Task 11: Mobile Command Deck and Adaptive Particle Quality

**Files:**
- Create: `tests/e2e/mobile-command-deck.spec.ts`
- Create: `src/components/terminal/MobileKeyRow.tsx`
- Create: `src/components/navigation/MobileNavigation.tsx`
- Create: `src/three/modelQuality.ts`
- Create: `src/three/modelQuality.test.ts`
- Modify: `src/pages/LoginPage.tsx`
- Modify: `src/pages/CommandDeckPage.tsx`
- Modify: `src/three/ModelScene.tsx`
- Modify: `src/styles/globals.css`

**Interfaces:**
- Produces: `getModelQuality({ width, reducedMotion, devicePixelRatio }): ModelQuality`
- `ModelQuality` is `{ nodeCount: number; maxDpr: number; animate: boolean }`
- Produces mobile selectors `mobile-key-row`, `mobile-navigation`, and `mobile-panel-sheet`

- [ ] **Step 1: Write failing particle-quality unit tests**

```ts
expect(getModelQuality({ width: 1440, reducedMotion: false, devicePixelRatio: 2 })).toEqual({
  nodeCount: 48_000,
  maxDpr: 1.25,
  animate: true,
});
expect(getModelQuality({ width: 390, reducedMotion: false, devicePixelRatio: 3 })).toEqual({
  nodeCount: 16_000,
  maxDpr: 1,
  animate: true,
});
expect(getModelQuality({ width: 390, reducedMotion: true, devicePixelRatio: 3 })).toEqual({
  nodeCount: 8_000,
  maxDpr: 1,
  animate: false,
});
```

- [ ] **Step 2: Write failing 390 × 844 browser tests**

Use a test-local viewport of 390 × 844 and assert:

- Login form and particle panel fit without horizontal scrolling.
- Command input font size is at least 16 px.
- Mobile key row contains Esc, Ctrl, Tab, ArrowUp, ArrowDown, `|`, and `~/`.
- Pressing the Tab accessory completes `mis` to `missions`.
- Bottom navigation opens Sessions, Missions, and Settings as sheets.
- Terminal input remains visible after a simulated viewport resize to 390 × 500.
- The same `scan` command updates the same simulation state as desktop.

- [ ] **Step 3: Run mobile and quality tests and observe failures**

```powershell
npm test -- src/three/modelQuality.test.ts
npm run test:e2e -- tests/e2e/mobile-command-deck.spec.ts
```

Expected: FAIL because the quality policy and mobile components are absent.

- [ ] **Step 4: Implement the pure quality policy and ModelScene props**

Change `ModelScene` to accept:

```ts
type ModelSceneProps = {
  reducedMotion?: boolean;
  compact?: boolean;
};
```

Use `getModelQuality` to allocate the appropriate node count, cap Canvas DPR, and freeze on the first stable form when `animate` is false. If WebGL initialization fails, `LoginPage` renders a local static outline panel with `ENTITY // STATIC FALLBACK`.

- [ ] **Step 5: Implement mobile terminal controls and sheets**

`MobileKeyRow` invokes prompt actions rather than synthesizing unsafe global key events. Ctrl arms the next key, Tab calls completion, arrows call history navigation, and literal shortcuts insert text. `MobileNavigation` exposes the same four destinations as desktop. Use `100dvh`, `env(safe-area-inset-*)`, a sticky prompt area, and `visualViewport` height updates to keep input visible.

- [ ] **Step 6: Run mobile, desktop, unit, and build checks**

```powershell
npm test -- src/three/modelQuality.test.ts
npm run test:e2e -- tests/e2e/mobile-command-deck.spec.ts tests/e2e/command-deck.spec.ts
npm test
npm run build
```

Expected: all commands exit 0.

- [ ] **Step 7: Commit mobile adaptation**

```powershell
git add -- tests/e2e/mobile-command-deck.spec.ts src/components/terminal/MobileKeyRow.tsx src/components/navigation/MobileNavigation.tsx src/three/modelQuality.ts src/three/modelQuality.test.ts src/pages/LoginPage.tsx src/pages/CommandDeckPage.tsx src/three/ModelScene.tsx src/styles/globals.css
git commit -m "feat: adapt command deck for mobile"
```

---

### Task 12: Renderer Recovery and Electron Safety Boundary

**Files:**
- Create: `src/components/ErrorBoundary.tsx`
- Create: `src/components/ErrorBoundary.test.tsx`
- Create: `tests/e2e/local-only.spec.ts`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `src/App.tsx`
- Modify: `electron/main.ts`
- Modify: `electron/preload.ts`
- Modify: `src/vite-env.d.ts`
- Modify: `src/styles/globals.css`

**Interfaces:**
- Consumes: browser `localStorage`, Electron `closeApp`
- Produces: renderer error recovery action `restore session`
- Narrows `window.hackos` to `platform`, versions, and `closeApp`

- [ ] **Step 1: Add component-test dependencies and write the failing recovery test**

Run:

```powershell
npm install --save-dev @testing-library/react@^16.3.0 @testing-library/jest-dom@^6.8.0 jsdom@^26.1.0
```

Create `src/components/ErrorBoundary.test.tsx`:

```tsx
/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Bomb(): never {
  throw new Error('render failed');
}

describe('ErrorBoundary', () => {
  it('offers session restore without clearing persisted state', () => {
    const restore = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<ErrorBoundary onRestore={restore} onReset={() => undefined}><Bomb /></ErrorBoundary>);

    expect(screen.getByText('RENDER RECOVERY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'restore session' }));
    expect(restore).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Write the failing runtime local-only browser test**

Track every page request and fail if its origin differs from the local base URL:

```ts
test('does not make runtime external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const requestUrl = new URL(request.url());
    const local = new URL(baseURL!);
    if (requestUrl.origin !== local.origin && requestUrl.protocol !== 'data:') external.push(request.url());
  });

  await login(page);
  await page.getByTestId('command-input').fill('scan 10.0.8.0/24');
  await page.getByTestId('command-input').press('Enter');
  await expect(page.getByTestId('terminal-transcript')).toContainText('node14');
  expect(external).toEqual([]);
});
```

- [ ] **Step 3: Run both tests and verify intended failures**

```powershell
npm test -- src/components/ErrorBoundary.test.tsx
npm run test:e2e -- tests/e2e/local-only.spec.ts
```

Expected: component test FAIL because `ErrorBoundary` does not exist; browser test FAIL if Google Fonts, geolocation, or another external request remains.

- [ ] **Step 4: Add renderer recovery**

`ErrorBoundary` accepts `children`, `onRestore`, and `onReset`. It catches render failures, shows a local Phosphor Tactical recovery screen headed `RENDER RECOVERY`, and offers `restore session` and `reset local world`. Restore remounts `AppFlow` without clearing persistence. Reset requires the same literal `RESET` confirmation used elsewhere.

- [ ] **Step 5: Harden Electron and remove unused IPC**

In `electron/main.ts`:

- Remove `dialog` and the `app:select-folder` handler.
- Remove `HACKOS_PROXY_SERVER` switches.
- Set `sandbox: true`.
- Set `devTools: isDev`.
- Keep `contextIsolation: true` and `nodeIntegration: false`.

In preload and `vite-env.d.ts`, remove `selectFolder`. Expose only versions, platform, and `closeApp`.

- [ ] **Step 6: Remove runtime external styles and verify the boundary**

Delete the Google Fonts `@import` from `globals.css`; use local system stacks:

```css
--font-mono: "JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace;
--font-display: "Arial Narrow", "Segoe UI", sans-serif;
```

No new remote font download is added. Run:

```powershell
npm run test:e2e -- tests/e2e/local-only.spec.ts
npm test -- src/components/ErrorBoundary.test.tsx
npm run typecheck
npm run build
```

Expected: no external requests; typecheck and build exit 0.

- [ ] **Step 7: Commit renderer and Electron safety**

```powershell
git add -- package.json package-lock.json src/components/ErrorBoundary.tsx src/components/ErrorBoundary.test.tsx tests/e2e/local-only.spec.ts src/App.tsx electron/main.ts electron/preload.ts src/vite-env.d.ts src/styles/globals.css
git commit -m "security: enforce local-only simulation boundary"
```

---

### Task 13: Remove Legacy Surfaces, Update Documentation, and Run Full QA

**Files:**
- Delete: `src/pages/AuthAnimation.tsx`
- Delete: `src/pages/SecurityInjectionPage.tsx`
- Delete: `src/pages/TerminalCutscene.tsx`
- Delete: `src/pages/Dashboard.tsx`
- Delete: `src/pages/WelcomePage.tsx`
- Delete: `src/pages/LoadingPage.tsx`
- Delete: `src/store/useFlowStore.ts`
- Delete: `src/lib/geolocation.ts`
- Delete: `src/lib/fakeData.ts`
- Delete: `src/three/models/generators.ts`
- Delete: `giveyou/`
- Delete: `welcomeweb/`
- Delete: `scripts/visual-smoke.mjs`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `README.md`
- Modify: `.gitignore`
- Modify: `tests/e2e/entry-flow.spec.ts`
- Modify: `tests/e2e/command-deck.spec.ts`
- Modify: `tests/e2e/mobile-command-deck.spec.ts`
- Modify: `tests/e2e/local-only.spec.ts`

**Interfaces:**
- Consumes: all completed replacement pages, command engine, store, and Electron shell
- Produces: documented developer commands and final acceptance evidence
- Removes: Recharts dependency and every unused legacy UI/API surface

- [ ] **Step 1: Verify every legacy file is unreferenced before deletion**

Run a focused import search for each exact module basename and inspect the results:

```powershell
rg -n "AuthAnimation|SecurityInjectionPage|TerminalCutscene|Dashboard|WelcomePage|LoadingPage|useFlowStore|geolocation|fakeData|models/generators" src electron scripts tests
```

Expected: only the legacy files themselves appear. If a replacement still imports one, move the needed local behavior into the approved replacement module and rerun this check before deleting.

- [ ] **Step 2: Delete legacy files and remove unused dependencies**

Remove the listed legacy files/directories with explicit paths. Then run:

```powershell
npm uninstall recharts
```

Replace `visual:smoke` in `package.json` with:

```json
"visual:smoke": "playwright test tests/e2e/entry-flow.spec.ts tests/e2e/command-deck.spec.ts tests/e2e/mobile-command-deck.spec.ts tests/e2e/local-only.spec.ts"
```

Add `.superpowers/` to `.gitignore` so visual-companion artifacts never enter commits.

- [ ] **Step 3: Rewrite README around the new product contract**

Document:

- `test` / `123` fixed login.
- Command Deck and Phosphor Tactical direction.
- Local simulation safety statement.
- Command families and six campaign stages.
- Desktop/mobile support.
- Persistence key and `reset --all` behavior.
- `npm run dev`, `npm run dev:web`, `npm test`, `npm run test:e2e`, `npm run visual:smoke`, `npm run build`, and `npm run dist`.
- No runtime external network dependency.

Remove descriptions of the old long injection/cutscene/dashboard flow, public geolocation, old API key modules, simulated multi-hour downloads, and folder selection.

- [ ] **Step 4: Run the entire automated verification matrix**

```powershell
npm test
npm run typecheck
npm run visual:smoke
npm run build
```

Expected:

- Vitest: all tests pass, zero failures.
- TypeScript: exit code 0 for renderer and Electron.
- Playwright: desktop, mobile, entry, persistence, command, and local-only tests pass.
- Vite build: exit code 0.

- [ ] **Step 5: Perform fresh browser visual verification**

At 1440 × 900 verify:

- Login fits and right particle morph animates.
- `test` / `123` reaches the Command Deck.
- `scan`, `missions`, session switching, Settings, reload restore, and reset work.
- No framework overlay or relevant console error appears.

At 390 × 844 verify:

- No horizontal scroll or clipped prompt.
- Software-keyboard viewport keeps the prompt visible.
- Mobile key row and all four navigation sheets respond.
- The same command results and persistence state appear.

Save QA screenshots outside the repository and record the exact viewport and state in the completion report.

- [ ] **Step 6: Inspect the final diff and commit cleanup**

```powershell
git diff --check
git status --short
git diff --stat
git add -A -- .gitignore README.md package.json package-lock.json src electron tests scripts giveyou welcomeweb
git commit -m "refactor: complete command deck redesign"
```

Expected: the commit contains only the planned redesign and cleanup. `.superpowers/`, screenshots, build artifacts, and dependency directories are absent.

- [ ] **Step 7: Re-run completion proof after the final commit**

```powershell
npm test
npm run typecheck
npm run visual:smoke
npm run build
git status --short
```

Expected: every verification command exits 0 and the worktree is clean.
