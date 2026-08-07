import { Clock3, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavigationRail } from '../components/navigation/NavigationRail';
import { TelemetryPanel } from '../components/panels/TelemetryPanel';
import { CommandPrompt } from '../components/terminal/CommandPrompt';
import { TerminalPane } from '../components/terminal/TerminalPane';
import type { PanelId } from '../store/useSimulationStore';
import { useSimulationStore } from '../store/useSimulationStore';

function LocalClock() {
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setTime(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  return <time dateTime={time.toISOString()}>{time.toLocaleTimeString([], { hour12: false })}</time>;
}

export default function CommandDeckPage() {
  const { world, activePanel, submitCommand, setPanel, setSetting } = useSimulationStore();
  const [command, setCommand] = useState('');
  const session = world.sessions[world.activeSessionId];
  const host = world.hosts[session.hostId];
  const promptLabel = `${session.username}@${host.hostname}:${session.cwd}${session.privilege === 'root' ? '#' : '$'}`;

  const selectNavigation = (panel: PanelId) => {
    setPanel(panel);
    if (panel === null) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>('[data-testid="command-input"]')?.focus({ preventScroll: true });
      });
    }
  };

  return (
    <main className="command-deck" data-testid="command-deck">
      <header className="deck-status-strip">
        <div className="deck-status-strip__brand">SEK<span>://</span>OS</div>
        <div className="deck-status-strip__local"><ShieldCheck size={13} /> LOCAL SIMULATION</div>
        <div className="deck-status-strip__datum"><span>NODE</span><b>{host.hostname}</b></div>
        <div className="deck-status-strip__datum"><span>USER</span><b>{session.username}</b></div>
        <div className="deck-status-strip__clock"><Clock3 size={13} /><LocalClock /></div>
      </header>

      <div className={`command-deck__layout${world.settings.telemetryOpen ? ' telemetry-is-open' : ''}`}>
        <NavigationRail activePanel={activePanel} onSelect={selectNavigation} />

        <section className="terminal-workspace" aria-label="Primary terminal workspace">
          <header className="terminal-workspace__header">
            <div>
              <span>COMMAND DECK / HOME</span>
              <strong>{host.hostname} // {host.role.toUpperCase()}</strong>
            </div>
            <div className="terminal-workspace__route">ROUTE <b>{host.subnet}</b></div>
          </header>

          <TerminalPane lines={world.transcript} />

          <div className="command-prompt-shell">
            <span className="command-prompt-label">{promptLabel}</span>
            <CommandPrompt
              value={command}
              onChange={setCommand}
              onSubmit={submitCommand}
              history={world.history}
              disabled={false}
            />
            <span className="command-prompt-caret" aria-hidden="true" />
          </div>

          <footer className="terminal-workspace__footer">
            <span><kbd>↑</kbd><kbd>↓</kbd> HISTORY</span>
            <span><kbd>TAB</kbd> COMPLETE</span>
            <span>OUTPUT {world.transcript.length}/2000</span>
          </footer>
        </section>

        <TelemetryPanel
          world={world}
          open={world.settings.telemetryOpen}
          onToggle={() => setSetting('telemetryOpen', !world.settings.telemetryOpen)}
        />
      </div>
    </main>
  );
}
