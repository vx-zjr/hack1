import { useEffect, useRef } from 'react';
import type { TerminalLine } from '../../simulation/types';

type TerminalPaneProps = {
  lines: TerminalLine[];
};

const FOLLOW_THRESHOLD_PX = 28;

export function TerminalPane({ lines }: TerminalPaneProps) {
  const transcriptRef = useRef<HTMLDivElement>(null);
  const shouldFollowOutput = useRef(true);

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript !== null && shouldFollowOutput.current) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }, [lines]);

  const updateFollowState = () => {
    const transcript = transcriptRef.current;
    if (transcript === null) return;
    const distanceFromBottom = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight;
    shouldFollowOutput.current = distanceFromBottom <= FOLLOW_THRESHOLD_PX;
  };

  return (
    <section className="terminal-pane terminal-border" aria-label="Terminal output">
      <div className="terminal-pane__bar" aria-hidden="true">
        <span>SESSION OUTPUT</span>
        <span>LOCAL / BOUNDED STREAM</span>
      </div>
      <div
        ref={transcriptRef}
        className="terminal-transcript thin-scrollbar"
        data-testid="terminal-transcript"
        role="log"
        aria-live="polite"
        onScroll={updateFollowState}
      >
        {lines.length === 0 ? (
          <div className="terminal-empty">
            <span>[SESSION RESTORED]</span> local shell ready — enter <strong>help</strong> for commands
          </div>
        ) : lines.map((line) => (
          <div key={line.id} className={`terminal-line terminal-line--${line.tone}`}>
            {line.text}
          </div>
        ))}
      </div>
    </section>
  );
}
