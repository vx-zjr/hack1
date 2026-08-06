import type { SimHost, SimSession, SimulationWorld } from '../types';

export const getSession = (world: SimulationWorld, sessionId: string): SimSession | undefined => world.sessions[sessionId];

export const getHostForSession = (world: SimulationWorld, sessionId: string): SimHost | undefined => {
  const session = getSession(world, sessionId);
  return session ? world.hosts[session.hostId] : undefined;
};

export const getActiveSession = (world: SimulationWorld): SimSession => world.sessions[world.activeSessionId];

export const getActiveHost = (world: SimulationWorld): SimHost => {
  const session = getActiveSession(world);
  return world.hosts[session.hostId];
};
