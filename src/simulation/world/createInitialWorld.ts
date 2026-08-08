import type { MissionId, SimHost, SimulationWorld, VirtualEntry } from '../types';

const subnet = '10.0.8.0/24';
const archiveSubnet = '10.0.16.0/24';

const directory = (path: string, owner = 'root'): VirtualEntry => ({
  path,
  kind: 'directory',
  owner,
  mode: 'drwxr-xr-x',
});

const file = (path: string, content: string, owner = 'root'): VirtualEntry => ({
  path,
  kind: 'file',
  owner,
  mode: '-rw-r--r--',
  content,
});

const protectedFile = (path: string, content: string): VirtualEntry => ({
  path,
  kind: 'file',
  owner: 'sek',
  mode: '----------',
  content,
});

const withFilesystemAncestors = (entries: Record<string, VirtualEntry>): Record<string, VirtualEntry> => {
  const filesystem: Record<string, VirtualEntry> = {
    '/': directory('/'),
    '/root': directory('/root'),
  };

  for (const path of Object.keys(entries)) {
    const segments = path.split('/').filter(Boolean);
    let parent = '';
    for (const segment of segments.slice(0, -1)) {
      parent += `/${segment}`;
      filesystem[parent] ??= directory(parent);
    }
  }

  return { ...filesystem, ...entries };
};

const host = (
  id: string,
  ip: string,
  role: SimHost['role'],
  discovered: boolean,
  filesystem: Record<string, VirtualEntry> = {},
): SimHost => ({
  id,
  ip,
  hostname: id,
  role,
  subnet,
  discovered,
  services: [],
  processes: [],
  filesystem: withFilesystemAncestors(filesystem),
});

const mission = (id: MissionId, status: 'locked' | 'available') => ({
  id,
  status,
  objectiveIndex: 0,
  completedObjectives: [],
});

export const createInitialWorld = (seed = 1337): SimulationWorld => ({
  schemaVersion: 1,
  seed,
  hosts: {
    gateway: host('gateway', '10.0.8.1', 'gateway', true, {
      '/root': directory('/root'),
      '/etc': directory('/etc'),
      '/etc/hosts': file('/etc/hosts', '127.0.0.1 localhost\n10.0.8.1 gateway\n'),
      '/etc/shadow': protectedFile('/etc/shadow', 'root:*:0:0:99999:7:::\n'),
      '/var/log/sek/bootstrap.log': file('/var/log/sek/bootstrap.log', 'SEK bootstrap complete\ncredential_ref=ops-alpha\n'),
      '/opt/sek': directory('/opt/sek'),
      '/tmp': directory('/tmp'),
    }),
    node14: host('node14', '10.0.8.14', 'linux', false, {
      '/srv/archive/manifest.db': file('/srv/archive/manifest.db', 'archive manifest\n'),
      '/root/.ssh/archive.key': file('/root/.ssh/archive.key', 'archive access key\n'),
    }),
    node27: host('node27', '10.0.8.27', 'linux', false),
    nas31: host('nas31', '10.0.8.31', 'nas', false),
    camera42: host('camera42', '10.0.8.42', 'camera', false),
    db50: host('db50', '10.0.8.50', 'database', false),
    app61: host('app61', '10.0.8.61', 'application', false),
    node72: host('node72', '10.0.8.72', 'linux', false),
    camera83: host('camera83', '10.0.8.83', 'camera', false),
    archive90: {
      ...host('archive90', '10.0.16.90', 'nas', false, {
        '/srv/archive/objective.enc': file('/srv/archive/objective.enc', 'encrypted objective\n'),
        '/exports': directory('/exports'),
      }),
      subnet: archiveSubnet,
    },
  },
  credentials: {
    'ops-alpha': {
      id: 'ops-alpha',
      hostId: 'node14',
      username: 'ops-alpha',
      secret: 'ops-alpha',
      discovered: false,
    },
    'archive-root': {
      id: 'archive-root',
      hostId: 'archive90',
      username: 'root',
      secret: 'archive-root',
      discovered: false,
    },
  },
  sessions: {
    local: {
      id: 'local',
      hostId: 'gateway',
      username: 'root',
      cwd: '/root',
      privilege: 'root',
      connectedAt: 0,
    },
  },
  sessionOrder: ['local'],
  activeSessionId: 'local',
  nextSessionSequence: 1,
  missions: {
    recon: mission('recon', 'available'),
    foothold: mission('foothold', 'locked'),
    forensics: mission('forensics', 'locked'),
    pivot: mission('pivot', 'locked'),
    root: mission('root', 'locked'),
    extract: mission('extract', 'locked'),
  },
  activeMissionId: null,
  evidence: [],
  routes: [subnet],
  history: [],
  transcript: [],
  nextLineSequence: 1,
  settings: {
    sound: true,
    reducedMotion: false,
    telemetryOpen: false,
    theme: 'phosphor',
  },
  pendingConfirmation: null,
  pendingChoice: null,
});
