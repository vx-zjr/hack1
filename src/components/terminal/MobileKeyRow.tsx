import { useState, type RefObject } from 'react';
import type { CommandPromptController } from './CommandPrompt';

type MobileKeyRowProps = {
  prompt: RefObject<CommandPromptController | null>;
};

type PromptKey = {
  label: string;
  text: string;
  action: (prompt: CommandPromptController) => void;
};

const PROMPT_KEYS: PromptKey[] = [
  { label: 'Esc', text: 'ESC', action: (prompt) => prompt.escape() },
  { label: 'Tab', text: 'TAB', action: (prompt) => prompt.complete() },
  { label: 'ArrowUp', text: '↑', action: (prompt) => prompt.historyUp() },
  { label: 'ArrowDown', text: '↓', action: (prompt) => prompt.historyDown() },
  { label: '|', text: '|', action: (prompt) => prompt.insertText('|') },
  { label: '~/', text: '~/', action: (prompt) => prompt.insertText('~/') },
];

export function MobileKeyRow({ prompt }: MobileKeyRowProps) {
  const [ctrlArmed, setCtrlArmed] = useState(false);

  const invoke = (action: PromptKey['action']) => {
    const controller = prompt.current;
    if (controller === null) return;
    action(controller);
    setCtrlArmed(false);
  };

  return (
    <div className="mobile-key-row" data-testid="mobile-key-row" aria-label="Terminal accessory keys">
      <button type="button" aria-label={PROMPT_KEYS[0].label} onClick={() => invoke(PROMPT_KEYS[0].action)}>
        {PROMPT_KEYS[0].text}
      </button>
      <button
        type="button"
        className={ctrlArmed ? 'is-armed' : undefined}
        aria-label="Ctrl"
        aria-pressed={ctrlArmed}
        onClick={() => {
          setCtrlArmed((armed) => !armed);
          prompt.current?.focus();
        }}
      >
        CTRL
      </button>
      {PROMPT_KEYS.slice(1).map((key) => (
        <button key={key.label} type="button" aria-label={key.label} onClick={() => invoke(key.action)}>
          {key.text}
        </button>
      ))}
    </div>
  );
}
