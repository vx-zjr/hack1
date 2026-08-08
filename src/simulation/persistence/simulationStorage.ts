import type {
  Credential,
  MissionId,
  MissionState,
  SimHost,
  SimProcess,
  SimService,
  SimSession,
  SimulationSettings,
  SimulationWorld,
  TerminalLine,
  VirtualEntry,
} from '../types';
import { missionDefinitions } from '../missions/definitions';
import { createInitialWorld } from '../world/createInitialWorld';
import { resolvePath } from '../world/filesystem';

export const STORE_NAME = 'sek-sim-v1';

const HISTORY_LIMIT = 500;
const TRANSCRIPT_LIMIT = 2_000;
const missionIds: MissionId[] = ['recon', 'foothold', 'forensics', 'pivot', 'root', 'extract'];
const hostRoles = new Set<SimHost['role']>(['gateway', 'linux', 'nas', 'camera', 'database', 'application']);
const outputTones = new Set<TerminalLine['tone']>(['normal', 'muted', 'success', 'warning', 'danger', 'info']);
const privileges = new Set<SimSession['privilege']>(['guest', 'user', 'root']);
const missionStatuses = new Set<MissionState['status']>(['locked', 'available', 'active', 'complete']);
const tutorialHostIds = ['gateway', 'node14', 'node27', 'nas31', 'camera42', 'db50', 'app61', 'node72', 'camera83', 'archive90'];
const requiredCredentialIds = ['ops-alpha', 'archive-root'];

export type HydrationResult = {
  world: SimulationWorld;
  backupRaw: string | null;
  warning: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isPositiveInteger = (value: unknown): value is number => isFiniteNumber(value) && Number.isSafeInteger(value) && value > 0;

const isVirtualEntry = (value: unknown): value is VirtualEntry => isRecord(value)
  && typeof value.path === 'string'
  && (value.kind === 'file' || value.kind === 'directory')
  && typeof value.owner === 'string'
  && typeof value.mode === 'string'
  && (value.content === undefined || typeof value.content === 'string');

const isService = (value: unknown): value is SimService => isRecord(value)
  && isFiniteNumber(value.port)
  && typeof value.name === 'string'
  && typeof value.version === 'string'
  && typeof value.discovered === 'boolean';

const isProcess = (value: unknown): value is SimProcess => isRecord(value)
  && isFiniteNumber(value.pid)
  && typeof value.name === 'string'
  && typeof value.user === 'string'
  && (value.state === 'running' || value.state === 'stopped');

const isHost = (value: unknown): value is SimHost => isRecord(value)
  && typeof value.id === 'string'
  && typeof value.ip === 'string'
  && typeof value.hostname === 'string'
  && typeof value.role === 'string' && hostRoles.has(value.role as SimHost['role'])
  && typeof value.subnet === 'string'
  && typeof value.discovered === 'boolean'
  && Array.isArray(value.services) && value.services.every(isService)
  && Array.isArray(value.processes) && value.processes.every(isProcess)
  && isRecord(value.filesystem) && Object.values(value.filesystem).every(isVirtualEntry);

const isCredential = (value: unknown): value is Credential => isRecord(value)
  && typeof value.id === 'string'
  && typeof value.hostId === 'string'
  && typeof value.username === 'string'
  && typeof value.secret === 'string'
  && typeof value.discovered === 'boolean';

const isSession = (value: unknown): value is SimSession => isRecord(value)
  && typeof value.id === 'string'
  && typeof value.hostId === 'string'
  && typeof value.username === 'string'
  && typeof value.cwd === 'string'
  && typeof value.privilege === 'string' && privileges.has(value.privilege as SimSession['privilege'])
  && isFiniteNumber(value.connectedAt);

const isMission = (value: unknown): value is MissionState => isRecord(value)
  && typeof value.id === 'string' && missionIds.includes(value.id as MissionId)
  && typeof value.status === 'string' && missionStatuses.has(value.status as MissionState['status'])
  && isFiniteNumber(value.objectiveIndex) && Number.isInteger(value.objectiveIndex) && value.objectiveIndex >= 0
  && isStringArray(value.completedObjectives);

const isTerminalLine = (value: unknown): value is TerminalLine => isRecord(value)
  && typeof value.id === 'string'
  && typeof value.text === 'string'
  && typeof value.tone === 'string' && outputTones.has(value.tone as TerminalLine['tone'])
  && isFiniteNumber(value.timestamp);

const isSettings = (value: unknown): value is SimulationSettings => isRecord(value)
  && typeof value.sound === 'boolean'
  && typeof value.reducedMotion === 'boolean'
  && typeof value.telemetryOpen === 'boolean'
  && value.theme === 'phosphor';

const isPendingConfirmation = (value: unknown): value is SimulationWorld['pendingConfirmation'] => value === null
  || (isRecord(value) && value.kind === 'reset-all' && value.token === 'RESET');

const isPendingChoice = (value: unknown): value is SimulationWorld['pendingChoice'] => value === null
  || (isRecord(value)
    && value.kind === 'host'
    && isStringArray(value.options)
    && (value.username === undefined || typeof value.username === 'string'));

const maximumOrdinal = (ids: string[], pattern: RegExp): number => ids.reduce((maximum, id) => {
  const ordinal = pattern.exec(id)?.[1];
  const parsed = ordinal === undefined ? NaN : Number(ordinal);
  return Number.isSafeInteger(parsed) ? Math.max(maximum, parsed) : maximum;
}, 0);

const hasUniqueStrings = (values: string[]): boolean => new Set(values).size === values.length;

const hasMatchingRecordIds = <T extends { id: string }>(records: Record<string, T>): boolean =>
  Object.entries(records).every(([key, record]) => record.id === key);

const hasValidFilesystem = (host: SimHost): boolean => {
  const filesystem = host.filesystem;
  if (filesystem['/']?.kind !== 'directory' || filesystem['/root']?.kind !== 'directory') return false;

  return Object.entries(filesystem).every(([key, entry]) => {
    if (key !== entry.path || !key.startsWith('/') || resolvePath('/', key) !== key) return false;
    if (key === '/') return entry.kind === 'directory';
    const parentPath = key.slice(0, key.lastIndexOf('/')) || '/';
    return filesystem[parentPath]?.kind === 'directory';
  });
};

const hasValidMissionProgress = (world: SimulationWorld): boolean => {
  if (Object.keys(world.missions).length !== missionIds.length || !hasMatchingRecordIds(world.missions)) return false;

  for (const missionId of missionIds) {
    const state = world.missions[missionId];
    const objectiveIds = missionDefinitions[missionId].objectives.map((objective) => objective.id);
    if (state.objectiveIndex > objectiveIds.length || !hasUniqueStrings(state.completedObjectives)) return false;
    if (state.completedObjectives.length !== state.objectiveIndex) return false;
    if (!state.completedObjectives.every((objectiveId, index) => objectiveId === objectiveIds[index])) return false;
    if (state.status === 'complete' ? state.objectiveIndex !== objectiveIds.length : state.objectiveIndex >= objectiveIds.length) return false;
  }

  const activeMissionIds = missionIds.filter((missionId) => world.missions[missionId].status === 'active');
  return world.activeMissionId === null
    ? activeMissionIds.length === 0
    : activeMissionIds.length === 1 && activeMissionIds[0] === world.activeMissionId;
};

const hasWorldIntegrity = (world: SimulationWorld): boolean => {
  if (!tutorialHostIds.every((hostId) => world.hosts[hostId] !== undefined)
    || !requiredCredentialIds.every((credentialId) => world.credentials[credentialId] !== undefined)
    || !hasMatchingRecordIds(world.hosts)
    || !hasMatchingRecordIds(world.credentials)
    || !hasMatchingRecordIds(world.sessions)
    || !Object.values(world.hosts).every(hasValidFilesystem)
    || !Object.values(world.credentials).every((credential) => world.hosts[credential.hostId] !== undefined)
    || world.sessions.local === undefined
    || !Object.values(world.sessions).every((session) => {
      const host = world.hosts[session.hostId];
      return host !== undefined
        && resolvePath('/', session.cwd) === session.cwd
        && host.filesystem[session.cwd]?.kind === 'directory';
    })
    || !hasUniqueStrings(world.sessionOrder)
    || world.sessionOrder.length !== Object.keys(world.sessions).length
    || !world.sessionOrder.every((sessionId) => world.sessions[sessionId] !== undefined)
    || world.sessions[world.activeSessionId] === undefined
    || !hasUniqueStrings(world.transcript.map((line) => line.id))
    || !hasValidMissionProgress(world)) {
    return false;
  }

  return world.pendingChoice === null || (world.pendingChoice.options.length > 0
    && hasUniqueStrings(world.pendingChoice.options)
    && world.pendingChoice.options.every((hostId) => world.hosts[hostId] !== undefined));
};

const isSimulationWorld = (value: unknown): value is SimulationWorld => {
  if (!isRecord(value)
    || value.schemaVersion !== 1
    || !isFiniteNumber(value.seed)
    || !isRecord(value.hosts) || !Object.values(value.hosts).every(isHost)
    || !isRecord(value.credentials) || !Object.values(value.credentials).every(isCredential)
    || !isRecord(value.sessions) || !Object.values(value.sessions).every(isSession)
    || !isStringArray(value.sessionOrder)
    || typeof value.activeSessionId !== 'string'
    || !isPositiveInteger(value.nextSessionSequence)
    || !isRecord(value.missions) || !missionIds.every((id) => isMission((value.missions as Record<string, unknown>)[id]))
    || !(value.activeMissionId === null || (typeof value.activeMissionId === 'string' && missionIds.includes(value.activeMissionId as MissionId)))
    || !isStringArray(value.evidence)
    || !isStringArray(value.routes)
    || !isStringArray(value.history)
    || !Array.isArray(value.transcript) || !value.transcript.every(isTerminalLine)
    || !isPositiveInteger(value.nextLineSequence)
    || !isSettings(value.settings)
    || !isPendingConfirmation(value.pendingConfirmation)
    || !isPendingChoice(value.pendingChoice)) {
    return false;
  }

  const world = value as SimulationWorld;
  return hasWorldIntegrity(world)
    && world.nextLineSequence > maximumOrdinal(world.transcript.map((line) => line.id), /^line-(\d+)$/)
    && world.nextSessionSequence > maximumOrdinal(Object.keys(world.sessions), /^ssh-.*-(\d+)$/);
};

const withBounds = (world: SimulationWorld): SimulationWorld => ({
  ...world,
  history: world.history.slice(-HISTORY_LIMIT),
  transcript: world.transcript.slice(-TRANSCRIPT_LIMIT),
});

const invalidResult = (raw: string, warning: string): HydrationResult => ({
  world: createInitialWorld(1337),
  backupRaw: raw,
  warning,
});

export const hydrateSimulation = (raw: string | null): HydrationResult => {
  if (raw === null) return { world: createInitialWorld(1337), backupRaw: null, warning: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return invalidResult(raw, 'Saved simulation data is invalid and was reset.');
  }

  if (!isRecord(parsed) || parsed.schemaVersion !== 1) {
    return invalidResult(raw, 'Saved simulation data uses an unsupported schema and was reset.');
  }
  if (!isSimulationWorld(parsed)) {
    return invalidResult(raw, 'Saved simulation data failed validation and was reset.');
  }

  return { world: withBounds(parsed), backupRaw: null, warning: null };
};

export const serializeSimulation = (world: SimulationWorld): string => JSON.stringify(withBounds(world));
