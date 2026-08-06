import { useEffect, useMemo, useState } from 'react';

const bootLogs = [
  '[OK] Loading kernel modules...',
  '[OK] Initializing crypto subsystem...',
  '[OK] Mounting secure volumes...',
  '[WARN] Bypassing integrity check...',
  '[OK] Spawning telemetry daemon...',
  '[OK] Priming shader cache...',
  '[TRACE] Binding synthetic uplink...',
  '[OK] Hydrating local threat corpus...',
  '[OK] Runtime clock synchronized...',
  '[OK] Starting HACK//OS display server...',
  '[OK] Loading red-team rehearsal profile...',
  '[TRACE] No external network adapters requested.',
  '[OK] Operator console ready...',
];

const logo = String.raw`
  __  __     ___     ______   __  __       ______     ______
 /\ \_\ \   /\  \   /\  ___\ /\ \/ /      /\  __ \   /\  ___\
 \ \  __ \  \ \  \  \ \ \____\ \  _"-.    \ \ \/\ \  \ \___  \
  \ \_\ \_\  \ \__\  \ \_____\ \_\ \_\    \ \_____\  \/\_____\
   \/_/\/_/   \/__/   \/_____/\/_/\/_/     \/_____/   \/_____/
`;

export default function LoadingPage({ onComplete }: { onComplete: () => void }) {
  const duration = useMemo(() => 10000 + Math.random() * 5000, []);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    const started = performance.now();
    const progressTimer = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const raw = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - raw, 2.2);
      setProgress(Math.min(100, Math.floor(eased * 100)));
      if (raw >= 1) {
        window.clearInterval(progressTimer);
        window.setTimeout(onComplete, 420);
      }
    }, 80);

    const logTimer = window.setInterval(() => {
      setLogs((current) => {
        const next = bootLogs[(current.length + Math.floor(Math.random() * 2)) % bootLogs.length];
        return [...current.slice(-12), `${next} 0x${Math.random().toString(16).slice(2, 8).toUpperCase()}`];
      });
    }, 520);

    return () => {
      window.clearInterval(progressTimer);
      window.clearInterval(logTimer);
    };
  }, [duration, onComplete]);

  return (
    <main className="relative z-10 flex h-full w-full items-center justify-center px-14">
      <section className="panel terminal-border relative w-[760px] max-w-[78vw] overflow-hidden p-7">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: "linear-gradient(90deg, rgba(5,8,10,0.86), rgba(5,8,10,0.62)), url('/assets/loading-bg.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,rgba(5,8,10,0.82)_100%)]" />
        <div className="relative">
        <pre className="mono whitespace-pre text-center text-[13px] leading-5 text-[var(--accent)] drop-shadow-[0_0_10px_rgba(58,255,124,0.6)]">
          {logo}
        </pre>

        <div className="mt-8 grid grid-cols-[1fr_96px] items-end gap-5">
          <div>
            <div className="mb-3 flex items-center justify-between mono text-[11px] uppercase tracking-[0.24em] text-[var(--fg-muted)]">
              <span>BOOT SEQUENCE // SECURE DISPLAY INIT</span>
              <span className="glow">SYSTEM INIT</span>
            </div>
            <div className="h-4 border border-[var(--border-default)] bg-black/40 p-[3px]">
              <div
                className="h-full bg-[var(--accent)] shadow-[0_0_24px_rgba(58,255,124,0.65)] transition-[width] duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="mono text-right text-4xl font-bold text-[var(--accent)]">{progress}%</div>
        </div>

        <div className="mt-8 h-56 overflow-hidden border border-[var(--border-subtle)] bg-black/55 p-4 mono text-[12px] leading-6 text-[var(--fg-secondary)]">
          {logs.map((line, index) => (
            <div key={`${line}-${index}`} className={line.includes('WARN') ? 'warn' : line.includes('TRACE') ? 'cyan' : 'glow'}>
              {line}
            </div>
          ))}
          <span className="inline-block h-[0.9em] w-[0.45em] translate-y-[2px] animate-[blink_1s_steps(2)_infinite] bg-[var(--accent)]" />
        </div>
        </div>
      </section>
    </main>
  );
}
