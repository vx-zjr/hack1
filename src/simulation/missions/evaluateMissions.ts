import type { CommandResult, SimulationWorld } from '../types';
import { missionDefinitions } from './definitions';

export const evaluateMissions = (
  before: SimulationWorld,
  after: SimulationWorld,
  commandName: string,
): CommandResult => {
  void before;
  void commandName;
  const activeMissionId = after.activeMissionId;
  if (!activeMissionId) return { world: after, lines: [] };

  const state = after.missions[activeMissionId];
  if (state.status !== 'active') return { world: after, lines: [] };

  const definition = missionDefinitions[activeMissionId];
  let objectiveIndex = state.objectiveIndex;
  const completedObjectives = [...state.completedObjectives];
  const lines: CommandResult['lines'] = [];

  while (objectiveIndex < definition.objectives.length) {
    const objective = definition.objectives[objectiveIndex];
    if (!objective.isComplete(after)) break;
    if (!completedObjectives.includes(objective.id)) completedObjectives.push(objective.id);
    objectiveIndex += 1;
    lines.push({ text: `objective complete · ${objective.text}`, tone: 'success' });
  }

  if (objectiveIndex === state.objectiveIndex) return { world: after, lines: [] };

  const missionComplete = objectiveIndex === definition.objectives.length;
  const missions = {
    ...after.missions,
    [activeMissionId]: {
      ...state,
      status: missionComplete ? 'complete' as const : state.status,
      objectiveIndex,
      completedObjectives,
    },
  };

  if (missionComplete && definition.unlocks && missions[definition.unlocks].status === 'locked') {
    missions[definition.unlocks] = { ...missions[definition.unlocks], status: 'available' };
  }
  if (missionComplete) lines.push({ text: `mission complete · ${definition.title}`, tone: 'success' });

  return {
    world: { ...after, missions, activeMissionId: missionComplete ? null : activeMissionId },
    lines,
  };
};
