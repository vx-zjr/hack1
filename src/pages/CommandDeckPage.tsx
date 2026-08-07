import { Clock3, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavigationRail } from '../components/navigation/NavigationRail';
import { MissionsPanel } from '../components/panels/MissionsPanel';
import { SessionsPanel } from '../components/panels/SessionsPanel';
import { SettingsPanel } from '../components/panels/SettingsPanel';
import { TelemetryPanel } from '../components/panels/TelemetryPanel';
import { CommandPrompt } from '../components/terminal/CommandPrompt';
import { TerminalPane } from '../components/terminal/TerminalPane';
import { playUiSound } from '../lib/sound';
import type { SimulationSettings } from '../simulation/types';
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
  const { world, activePanel, submitCommand, selectSession, setPanel, setSetting, resetWorld } = useSimulationStore();
  const [command, setCommand] = useState('');
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  const pendingResultSoundRef = useRef(false);
  const session = world.sessions[world.activeSessionId];
  const host = world.hosts[session.hostId];
  const promptLabel = `${session.username}@${host.hostname}:${session.cwd}${session.privilege === 'root' ? '#' : '$'}`;

  const selectNavigation = (panel: PanelId) => {
    if (panel !== null && document.activeElement instanceof HTMLElement) panelTriggerRef.current = document.activeElement;
    setPanel(panel);
    if (panel === null) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>('[data-testid="command-input"]')?.focus({ preventScroll: true });
      });
    }
  };

  const closePanel = () => {
    setPanel(null);
    window.requestAnimationFrame(() => panelTriggerRef.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    if (activePanel === null) return;
    document.querySelector<HTMLButtonElement>(`[data-testid="${activePanel}-panel"] [data-panel-close]`)?.focus({ preventScroll: true });
  }, [activePanel]);

  useEffect(() => {
    if (activePanel === null) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closePanel();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [activePanel]);

  useEffect(() => {
    if (!pendingResultSoundRef.current) return;
    pendingResultSoundRef.current = false;
    const tone = world.transcript.at(-1)?.tone;
    if (tone === 'success') playUiSound('success', world.settings.sound);
    else if (tone === 'warning' || tone === 'danger') playUiSound('warning', world.settings.sound);
  }, [world.nextLineSequence, world.settings.sound, world.transcript]);

  const handleSubmit = (input: string) => {
    playUiSound('key', world.settings.sound);
    pendingResultSoundRef.current = true;
    submitCommand(input);
  };

  const handleSessionSelect = (sessionId: string) => {
    selectSession(sessionId);
    playUiSound('session', world.settings.sound);
  };

  const handleSettingChange = <K extends keyof SimulationSettings>(key: K, value: SimulationSettings[K]) => {
    setSetting(key, value);
    playUiSound('success', key === 'sound' ? Boolean(value) : world.settings.sound);
  };

  return (
    <main className={`command-deck${world.settings.reducedMotion ? ' is-reduced-motion' : ''}`} data-testid="command-deck">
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
              onSubmit={handleSubmit}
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

        {activePanel === 'sessions' ? (
          <SessionsPanel world={world} onClose={closePanel} onSelectSession={handleSessionSelect} />
        ) : null}
        {activePanel === 'missions' ? <MissionsPanel world={world} onClose={closePanel} /> : null}
        {activePanel === 'settings' ? (
          <SettingsPanel
            settings={world.settings}
            onClose={closePanel}
            onSettingChange={handleSettingChange}
            onReset={resetWorld}
            onFeedback={(kind) => playUiSound(kind, world.settings.sound)}
          />
        ) : null}
      </div>
    </main>
  );
}
