import type { MissionId, SimulationWorld } from '../types';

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

const hasEvidence = (world: SimulationWorld, evidence: string) => world.evidence.includes(evidence);

export const missionDefinitions: Record<MissionId, MissionDefinition> = {
  recon: {
    id: 'recon',
    title: 'Recon',
    brief: 'Map the primary simulated subnet and identify node14 SSH exposure.',
    objectives: [
      {
        id: 'discover-node14',
        text: 'Discover node14.',
        hint: 'Scan the 10.0.8.0/24 simulated subnet.',
        isComplete: (world) => world.hosts.node14.discovered,
      },
      {
        id: 'discover-node14-ssh',
        text: 'Discover the SSH port on node14.',
        hint: 'Inspect the discovered ports on 10.0.8.14.',
        isComplete: (world) => world.hosts.node14.services.some((service) => service.port === 22 && service.discovered),
      },
    ],
    unlocks: 'foothold',
  },
  foothold: {
    id: 'foothold',
    title: 'Foothold',
    brief: 'Recover the operations credential and retain access to node14.',
    objectives: [
      {
        id: 'retain-node14-ops-session',
        text: 'Open an ops session on node14.',
        hint: 'Search the bootstrap log for a credential, then connect over simulated SSH.',
        isComplete: (world) => Object.values(world.sessions).some((session) => session.hostId === 'node14' && session.username === 'ops'),
      },
    ],
    unlocks: 'forensics',
  },
  forensics: {
    id: 'forensics',
    title: 'Forensics',
    brief: 'Audit the SEK agent and preserve the archive manifest fingerprint.',
    objectives: [
      {
        id: 'audit-sek-agent',
        text: 'Record the sek-agent audit evidence.',
        hint: 'Audit sek-agent while connected to node14.',
        isComplete: (world) => hasEvidence(world, 'audit-sek-agent'),
      },
      {
        id: 'hash-manifest',
        text: 'Hash the archive manifest.',
        hint: 'Hash /srv/archive/manifest.db on node14.',
        isComplete: (world) => hasEvidence(world, 'manifest-hash'),
      },
    ],
    unlocks: 'pivot',
  },
  pivot: {
    id: 'pivot',
    title: 'Pivot',
    brief: 'Route into the archive subnet and locate archive90.',
    objectives: [
      {
        id: 'route-archive-subnet',
        text: 'Add the 10.0.16.0/24 route.',
        hint: 'Create a simulated tunnel to 10.0.16.0/24.',
        isComplete: (world) => world.routes.includes('10.0.16.0/24'),
      },
      {
        id: 'discover-archive90',
        text: 'Discover archive90.',
        hint: 'Scan the newly routed archive subnet.',
        isComplete: (world) => world.hosts.archive90.discovered,
      },
    ],
    unlocks: 'root',
  },
  root: {
    id: 'root',
    title: 'Root',
    brief: 'Apply the audited escalation and obtain root on node14.',
    objectives: [
      {
        id: 'exploit-sek-agent',
        text: 'Record the sek-agent root capability.',
        hint: 'Apply the simulated sek-agent exploit after its audit.',
        isComplete: (world) => hasEvidence(world, 'root-sek-agent'),
      },
      {
        id: 'root-node14-session',
        text: 'Obtain root in a node14 session.',
        hint: 'Enter a root shell from the escalated node14 session.',
        isComplete: (world) => Object.values(world.sessions).some((session) => session.hostId === 'node14' && session.privilege === 'root'),
      },
    ],
    unlocks: 'extract',
  },
  extract: {
    id: 'extract',
    title: 'Extract',
    brief: 'Reach the archive objective and record a local simulated export.',
    objectives: [
      {
        id: 'export-objective',
        text: 'Export objective.enc.',
        hint: 'Recover the archive key, connect to archive90, and SCP the objective into /exports/.',
        isComplete: (world) => hasEvidence(world, 'objective-exported'),
      },
    ],
    unlocks: null,
  },
};
