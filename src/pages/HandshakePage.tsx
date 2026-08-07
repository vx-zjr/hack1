import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { useSimulationStore } from '../store/useSimulationStore';

const HANDSHAKE_DURATION_MS = 3_000;
const SUCCESS_LINES = [
  '[AUTH] fixed credential signature accepted',
  '[SESS] locating sek-sim-v1 snapshot',
  '[WORLD] restoring hosts, missions, and terminal state',
  '[READY] routing operator to Command Deck',
] as const;
const FAILURE_LINES = [
  '[AUTH] fixed credential signature received',
  '[SESS] checking local authorization policy',
  '[DENY] credential pair rejected',
  '[RESET] returning to fixed login channel',
] as const;

export default function HandshakePage() {
  const pendingAuth = useAppStore((state) => state.pendingAuth);
  const completeHandshake = useAppStore((state) => state.completeHandshake);
  const restoreWorld = useSimulationStore().restoreWorld;
  const [visibleLines, setVisibleLines] = useState(1);
  const lines = pendingAuth?.ok === true ? SUCCESS_LINES : FAILURE_LINES;

  useEffect(() => {
    const startedAt = performance.now();
    const streamTimer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const nextCount = Math.min(lines.length, Math.floor(elapsed / 650) + 1);
      setVisibleLines((current) => current === nextCount ? current : nextCount);
    }, 100);
    const completeTimer = window.setTimeout(() => {
      if (pendingAuth?.ok === true) restoreWorld();
      completeHandshake();
    }, HANDSHAKE_DURATION_MS);

    return () => {
      window.clearInterval(streamTimer);
      window.clearTimeout(completeTimer);
    };
  }, [completeHandshake, lines.length, pendingAuth?.ok, restoreWorld]);

  return (
    <main className="entry-terminal-screen" data-testid="handshake-screen">
      <section className="entry-terminal-panel terminal-border" aria-label="本地认证握手">
        <div className="entry-kicker">LOCAL HANDSHAKE // 03.0 SEC</div>
        <h1>SESSION RESTORE</h1>
        <div className="handshake-meter" aria-hidden="true"><span /></div>
        <div className="entry-output" aria-live="polite">
          {lines.slice(0, visibleLines).map((line) => <div key={line}>{line}</div>)}
          <span className="entry-cursor" aria-hidden="true" />
        </div>
      </section>
    </main>
  );
}
