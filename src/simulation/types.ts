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
  nextSessionSequence: number;
  missions: Record<MissionId, MissionState>;
  activeMissionId: MissionId | null;
  evidence: string[];
  routes: string[];
  history: string[];
  transcript: TerminalLine[];
  nextLineSequence: number;
  settings: SimulationSettings;
  pendingConfirmation: null | { kind: 'reset-all'; token: 'RESET' };
  pendingChoice: null | { kind: 'host'; options: string[]; username?: string };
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
