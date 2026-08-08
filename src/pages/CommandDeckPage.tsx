import { Clock3, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { MobileNavigation } from '../components/navigation/MobileNavigation';
import { NavigationRail } from '../components/navigation/NavigationRail';
import { MissionsPanel } from '../components/panels/MissionsPanel';
import { SessionsPanel } from '../components/panels/SessionsPanel';
import { SettingsPanel } from '../components/panels/SettingsPanel';
import { TelemetryPanel } from '../components/panels/TelemetryPanel';
import { CommandPrompt, type CommandPromptController } from '../components/terminal/CommandPrompt';
import { MobileKeyRow } from '../components/terminal/MobileKeyRow';
import { TerminalPane } from '../components/terminal/TerminalPane';
import { getResultSoundKind, getTranscriptDelta, playUiSound, primeUiSound } from '../lib/sound';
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
  const [controlArmed, setControlArmed] = useState(false);
  const [modalPanels, setModalPanels] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
  const deckRef = useRef<HTMLElement>(null);
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  const promptRef = useRef<CommandPromptController>(null);
  const worldRef = useRef(world);
  worldRef.current = world;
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
    const query = window.matchMedia('(max-width: 900px)');
    const updatePanelMode = (event: MediaQueryListEvent) => setModalPanels(event.matches);
    setModalPanels(query.matches);
    query.addEventListener('change', updatePanelMode);
    return () => query.removeEventListener('change', updatePanelMode);
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null) return;
    let frame = 0;
    const updateViewportHeight = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        deckRef.current?.style.setProperty('--mobile-viewport-height', `${viewport.height}px`);
      });
    };
    updateViewportHeight();
    viewport.addEventListener('resize', updateViewportHeight);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', updateViewportHeight);
    };
  }, []);

  useEffect(() => {
    if (activePanel === null) return;
    document.querySelector<HTMLButtonElement>(`[data-testid="${activePanel}-panel"] [data-panel-close]`)?.focus({ preventScroll: true });
  }, [activePanel, modalPanels]);

  useEffect(() => {
    if (!modalPanels || activePanel === null) return;
    const appRoot = document.getElementById('root');
    if (appRoot === null) return;
    const previousInert = appRoot.inert;
    const previousInertAttribute = appRoot.getAttribute('inert');
    const previousAriaHidden = appRoot.getAttribute('aria-hidden');
    appRoot.inert = true;
    appRoot.setAttribute('aria-hidden', 'true');
    return () => {
      if (previousInertAttribute === null) {
        appRoot.removeAttribute('inert');
        appRoot.inert = previousInert;
      } else {
        appRoot.setAttribute('inert', previousInertAttribute);
      }
      if (previousAriaHidden === null) appRoot.removeAttribute('aria-hidden');
      else appRoot.setAttribute('aria-hidden', previousAriaHidden);
    };
  }, [activePanel, modalPanels]);

  useEffect(() => {
    if (activePanel === null) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePanel();
        return;
      }
      if (event.key !== 'Tab' || !modalPanels) return;
      const panel = document.querySelector<HTMLElement>(`[data-testid="${activePanel}-panel"]`);
      if (panel === null) return;
      const focusable = [...panel.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
        .filter((element) => element.getClientRects().length > 0);
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [activePanel, modalPanels]);

  const handleSubmit = (input: string) => {
    const beforeTranscript = world.transcript;
    if (input.trim().toLowerCase() === 'sound on') primeUiSound(true);
    playUiSound('key', world.settings.sound);
    flushSync(() => submitCommand(input));
    const updatedWorld = worldRef.current;
    const resultLines = getTranscriptDelta(beforeTranscript, updatedWorld.transcript);
    const resultSound = getResultSoundKind(resultLines.map((line) => line.tone));
    if (resultSound !== null) playUiSound(resultSound, updatedWorld.settings.sound);
  };

  const handleSessionSelect = (sessionId: string) => {
    selectSession(sessionId);
    playUiSound('session', world.settings.sound);
  };

  const handleSettingChange = <K extends keyof SimulationSettings>(key: K, value: SimulationSettings[K]) => {
    if (key === 'sound' && value === true) primeUiSound(true);
    setSetting(key, value);
    playUiSound('success', key === 'sound' ? Boolean(value) : world.settings.sound);
  };

  const supportPanel = activePanel === 'sessions' ? (
    <SessionsPanel world={world} modal={modalPanels} onClose={closePanel} onSelectSession={handleSessionSelect} />
  ) : activePanel === 'missions' ? (
    <MissionsPanel world={world} modal={modalPanels} onClose={closePanel} />
  ) : activePanel === 'settings' ? (
    <SettingsPanel
      settings={world.settings}
      modal={modalPanels}
      onClose={closePanel}
      onSettingChange={handleSettingChange}
      onReset={resetWorld}
      onFeedback={(kind) => playUiSound(kind, world.settings.sound)}
    />
  ) : null;

  return (
    <main ref={deckRef} className={`command-deck${world.settings.reducedMotion ? ' is-reduced-motion' : ''}`} data-testid="command-deck">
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
              ref={promptRef}
              value={command}
              onChange={setCommand}
              onSubmit={handleSubmit}
              history={world.history}
              disabled={false}
              controlArmed={controlArmed}
              onControlArmedChange={setControlArmed}
            />
            <span className="command-prompt-caret" aria-hidden="true" />
          </div>

          <MobileKeyRow prompt={promptRef} ctrlArmed={controlArmed} />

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

        {modalPanels ? null : supportPanel}
      </div>
      <MobileNavigation activePanel={activePanel} onSelect={selectNavigation} />
      {modalPanels && supportPanel !== null
        ? createPortal(<div className="mobile-panel-sheet" data-testid="mobile-panel-sheet">{supportPanel}</div>, document.body)
        : null}
    </main>
  );
}
