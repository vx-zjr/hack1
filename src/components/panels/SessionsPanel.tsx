import { Radio, Server, X } from 'lucide-react';
import type { SimulationWorld } from '../../simulation/types';

type SessionsPanelProps = {
  world: SimulationWorld;
  modal: boolean;
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
};

export function SessionsPanel({ world, modal, onClose, onSelectSession }: SessionsPanelProps) {
  return (
    <aside
      className="support-panel"
      data-testid="sessions-panel"
      role="dialog"
      aria-modal={modal}
      aria-labelledby="sessions-panel-title"
    >
      <header className="support-panel__header">
        <div>
          <span>CONNECTION MATRIX</span>
          <h2 id="sessions-panel-title">Sessions</h2>
        </div>
        <button type="button" data-panel-close aria-label="Close sessions panel" onClick={onClose}>
          <X size={17} />
        </button>
      </header>

      <div className="support-panel__body">
        <p className="support-panel__intro">All connections are deterministic local simulations.</p>
        <div className="session-list" aria-label="Simulated sessions">
          {world.sessionOrder.map((sessionId) => {
            const session = world.sessions[sessionId];
            const host = world.hosts[session.hostId];
            const active = sessionId === world.activeSessionId;
            return (
              <article key={sessionId} className={`session-card${active ? ' is-active' : ''}`}>
                <div className="session-card__icon" aria-hidden="true">
                  {sessionId === 'local' ? <Server size={16} /> : <Radio size={16} />}
                </div>
                <div className="session-card__identity">
                  <strong>{sessionId}</strong>
                  <span>{session.username}@{host.hostname}</span>
                  <small>{host.ip} · {session.cwd} · {session.privilege}</small>
                </div>
                {active ? (
                  <b className="session-card__active">ACTIVE · {sessionId}</b>
                ) : (
                  <button
                    type="button"
                    aria-label={`Switch to ${sessionId} session`}
                    onClick={() => onSelectSession(sessionId)}
                  >
                    SWITCH
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
