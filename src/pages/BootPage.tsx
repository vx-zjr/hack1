import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';

const BOOT_DURATION_MS = 2_000;
const BOOT_LINES = [
  '[    0.000000] Linux sek-os 6.8.12-local #1 SMP PREEMPT_DYNAMIC',
  '[    0.083012] command deck kernel initialized',
  '[    0.224703] local simulation boundary .......... enforced',
  '[    0.487190] virtual hosts ...................... mounted',
  '[    0.792414] mission registry ................... ready',
  '[    1.105829] session persistence ................ available',
  '[    1.438256] external network bridge ............ disabled',
  '[    1.801670] starting fixed-account login',
] as const;

export default function BootPage() {
  const setPhase = useAppStore((state) => state.setPhase);
  const [visibleLines, setVisibleLines] = useState(1);

  useEffect(() => {
    const startedAt = performance.now();
    const streamTimer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const nextCount = Math.min(BOOT_LINES.length, Math.floor(elapsed / 240) + 1);
      setVisibleLines((current) => current === nextCount ? current : nextCount);
    }, 80);
    const completeTimer = window.setTimeout(() => setPhase('login'), BOOT_DURATION_MS);

    return () => {
      window.clearInterval(streamTimer);
      window.clearTimeout(completeTimer);
    };
  }, [setPhase]);

  return (
    <main className="entry-terminal-screen" data-testid="boot-screen">
      <section className="entry-terminal-panel terminal-border" aria-label="本地系统启动">
        <div className="entry-kicker">SEK//OS BOOT CHANNEL</div>
        <h1>LOCAL KERNEL START</h1>
        <div className="entry-output" aria-live="polite">
          {BOOT_LINES.slice(0, visibleLines).map((line) => <div key={line}>{line}</div>)}
          <span className="entry-cursor" aria-hidden="true" />
        </div>
        <button data-testid="skip-boot" type="button" onClick={() => setPhase('login')}>
          跳过启动 / SKIP BOOT
        </button>
      </section>
    </main>
  );
}
