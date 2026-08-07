import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { commandRegistry } from '../../simulation/commands';

export type CommandPromptProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  history: string[];
  disabled: boolean;
};

export function CommandPrompt({ value, onChange, onSubmit, history, disabled }: CommandPromptProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef('');
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const commandNames = useMemo(
    () => commandRegistry.list().map((command) => command.name).sort(),
    [],
  );

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const selectHistory = (direction: -1 | 1) => {
    if (history.length === 0) return;

    if (direction === -1) {
      const nextIndex = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      if (historyIndex === null) draftRef.current = value;
      setHistoryIndex(nextIndex);
      onChange(history[nextIndex]);
      return;
    }

    if (historyIndex === null) return;
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      onChange(history[nextIndex]);
      return;
    }

    setHistoryIndex(null);
    onChange(draftRef.current);
  };

  const completeCommand = () => {
    const normalized = value.trim().toLowerCase();
    if (normalized.length === 0 || /\s/.test(normalized)) return false;
    const matches = commandNames.filter((commandName) => commandName.startsWith(normalized));
    if (matches.length === 1) {
      setHistoryIndex(null);
      onChange(`${matches[0]} `);
      return true;
    }
    return false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (value.trim().length === 0) return;
      onSubmit(value);
      onChange('');
      draftRef.current = '';
      setHistoryIndex(null);
      window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectHistory(-1);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectHistory(1);
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && completeCommand()) {
      event.preventDefault();
    }
  };

  return (
    <input
      ref={inputRef}
      className="command-input"
      data-testid="command-input"
      aria-label="Command input"
      autoCapitalize="none"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        setHistoryIndex(null);
        draftRef.current = event.target.value;
        onChange(event.target.value);
      }}
      onKeyDown={handleKeyDown}
    />
  );
}
