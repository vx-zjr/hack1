import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { commandRegistry } from '../../simulation/commands';

export type CommandPromptProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  history: string[];
  disabled: boolean;
  controlArmed: boolean;
  onControlArmedChange: (armed: boolean) => void;
};

export type CommandPromptController = {
  focus: () => void;
  complete: () => boolean;
  historyUp: () => void;
  historyDown: () => void;
  insertText: (text: string) => void;
  escape: () => void;
  toggleControl: () => void;
};

export const CommandPrompt = forwardRef<CommandPromptController, CommandPromptProps>(function CommandPrompt(
  { value, onChange, onSubmit, history, disabled, controlArmed, onControlArmedChange },
  controllerRef,
) {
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

  const insertText = (text: string) => {
    const input = inputRef.current;
    if (input === null || disabled) return;
    const selectionStart = input.selectionStart ?? value.length;
    const selectionEnd = input.selectionEnd ?? selectionStart;
    const nextValue = `${value.slice(0, selectionStart)}${text}${value.slice(selectionEnd)}`;
    const nextCaret = selectionStart + text.length;
    setHistoryIndex(null);
    draftRef.current = nextValue;
    onChange(nextValue);
    input.focus({ preventScroll: true });
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const escapePrompt = () => {
    onControlArmedChange(false);
    setHistoryIndex(null);
    draftRef.current = '';
    onChange('');
    inputRef.current?.focus({ preventScroll: true });
    window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  useImperativeHandle(controllerRef, () => ({
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    complete: () => {
      onControlArmedChange(false);
      const completed = completeCommand();
      inputRef.current?.focus({ preventScroll: true });
      return completed;
    },
    historyUp: () => {
      onControlArmedChange(false);
      selectHistory(-1);
      inputRef.current?.focus({ preventScroll: true });
    },
    historyDown: () => {
      onControlArmedChange(false);
      selectHistory(1);
      inputRef.current?.focus({ preventScroll: true });
    },
    insertText: (text) => {
      onControlArmedChange(false);
      insertText(text);
    },
    escape: escapePrompt,
    toggleControl: () => {
      onControlArmedChange(!controlArmed);
      inputRef.current?.focus({ preventScroll: true });
    },
  }));

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (controlArmed) {
      onControlArmedChange(false);
      if (event.key.toLowerCase() === 'c') {
        event.preventDefault();
        escapePrompt();
        return;
      }
    }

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
});
