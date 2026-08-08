import { Activity, Cpu, MemoryStick, PanelRightClose, PanelRightOpen, Radio } from 'lucide-react';
import { missionDefinitions } from '../../simulation/missions/definitions';
import type { SimulationWorld } from '../../simulation/types';

type TelemetryPanelProps = {
  world: SimulationWorld;
  open: boolean;
  onToggle: () => void;
};

export function TelemetryPanel({ world, open, onToggle }: TelemetryPanelProps) {
  const session = world.sessions[world.activeSessionId];
  const host = world.hosts[session.hostId];
  const totalHostCount = Object.keys(world.hosts).length;
  const discoveredHosts = Object.values(world.hosts).filter((candidate) => candidate.discovered);
  const discoveredPortCount = discoveredHosts.reduce(
    (count, candidate) => count + candidate.services.filter((service) => service.discovered).length,
    0,
  );
  const alertCount = world.transcript.filter((line) => line.tone === 'danger').length;
  const activeMission = world.activeMissionId === null ? null : world.missions[world.activeMissionId];
  const activeDefinition = activeMission === null ? null : missionDefinitions[activeMission.id];
  const activeObjective = activeMission === null
    ? 'FREE SHELL'
    : activeDefinition?.objectives[activeMission.objectiveIndex]?.text ?? 'OBJECTIVES COMPLETE';

  return (
    <aside className={`telemetry-panel${open ? '' : ' is-collapsed'}`} data-testid="telemetry-panel" aria-label="Simulation telemetry">
      <header className="telemetry-panel__header">
        <div>
          <span>TELEMETRY</span>
          <strong>LIVE PROJECTION</strong>
        </div>
        <button
          type="button"
          aria-label={open ? 'Collapse telemetry panel' : 'Expand telemetry panel'}
          aria-controls="telemetry-panel-content"
          aria-expanded={open}
          onClick={onToggle}
        >
          {open ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
        </button>
      </header>

      {open ? (
        <div id="telemetry-panel-content" className="telemetry-panel__content">
          <section className="telemetry-objective">
            <span>ACTIVE OBJECTIVE</span>
            <strong>{activeObjective}</strong>
            <small>{activeDefinition?.title ?? 'UNASSIGNED // LOCAL EXPLORATION'}</small>
          </section>

          <dl className="telemetry-session">
            <div><dt>session</dt><dd>{session.id}</dd></div>
            <div><dt>identity</dt><dd>{session.username}@{host.hostname}</dd></div>
            <div><dt>cwd</dt><dd>{session.cwd}</dd></div>
          </dl>

          <div className="telemetry-counts" aria-label="Discovered simulation counts">
            <div><span>hosts {totalHostCount} total</span><b>discovered {String(discoveredHosts.length).padStart(2, '0')}/{totalHostCount}</b></div>
            <div><span>ports {discoveredPortCount}</span><b>{String(discoveredPortCount).padStart(2, '0')}</b></div>
            <div className={alertCount > 0 ? 'has-alerts' : ''}><span>alerts {alertCount}</span><b>{String(alertCount).padStart(2, '0')}</b></div>
          </div>

          <section className="telemetry-resources" aria-label="Simulated resource readings">
            <div><Cpu size={14} /><span>cpu</span><b>18%</b></div>
            <div><MemoryStick size={14} /><span>memory</span><b>42%</b></div>
            <div><Radio size={14} /><span>link</span><b>1.4 ms</b></div>
          </section>

          <footer><Activity size={13} /> SIMULATION STATE // LOCAL ONLY</footer>
        </div>
      ) : null}
    </aside>
  );
}
