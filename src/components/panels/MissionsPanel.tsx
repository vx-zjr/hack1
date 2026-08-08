import { Check, LockKeyhole, Target, X } from 'lucide-react';
import { missionDefinitions } from '../../simulation/missions/definitions';
import type { MissionId, SimulationWorld } from '../../simulation/types';

type MissionsPanelProps = {
  world: SimulationWorld;
  modal: boolean;
  onClose: () => void;
};

const missionIds = Object.keys(missionDefinitions) as MissionId[];

export function MissionsPanel({ world, modal, onClose }: MissionsPanelProps) {
  return (
    <aside
      className="support-panel support-panel--missions"
      data-testid="missions-panel"
      role="dialog"
      aria-modal={modal}
      aria-labelledby="missions-panel-title"
    >
      <header className="support-panel__header">
        <div>
          <span>CAMPAIGN CONTROL</span>
          <h2 id="missions-panel-title">Missions</h2>
        </div>
        <button type="button" data-panel-close aria-label="Close missions panel" onClick={onClose}>
          <X size={17} />
        </button>
      </header>

      <div className="support-panel__body mission-list" aria-label="Campaign missions">
        {missionIds.map((missionId, index) => {
          const definition = missionDefinitions[missionId];
          const state = world.missions[missionId];
          const objective = definition.objectives[state.objectiveIndex];
          return (
            <article key={missionId} className={`mission-card mission-card--${state.status}`}>
              <div className="mission-card__sequence">{String(index + 1).padStart(2, '0')}</div>
              <div className="mission-card__content">
                <div className="mission-card__heading">
                  <h3>{definition.title}</h3>
                  <span>{state.status.toUpperCase()}</span>
                </div>
                <p>{definition.brief}</p>
                {state.status === 'active' && objective ? (
                  <div className="mission-card__objective"><Target size={13} /> {objective.text}</div>
                ) : null}
                {state.status === 'complete' ? (
                  <div className="mission-card__objective"><Check size={13} /> Objectives complete</div>
                ) : null}
              </div>
              {state.status === 'locked' ? <LockKeyhole className="mission-card__lock" size={15} aria-label="Locked" /> : null}
            </article>
          );
        })}
      </div>
    </aside>
  );
}
