import { RotateCcw, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import type { SimulationSettings } from '../../simulation/types';

type SettingsPanelProps = {
  settings: SimulationSettings;
  modal: boolean;
  onClose: () => void;
  onSettingChange: <K extends keyof SimulationSettings>(key: K, value: SimulationSettings[K]) => void;
  onReset: (confirmation: string) => boolean;
  onFeedback: (kind: 'success' | 'warning') => void;
};

export function SettingsPanel({ settings, modal, onClose, onSettingChange, onReset, onFeedback }: SettingsPanelProps) {
  const [confirmation, setConfirmation] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  const submitReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirmation !== 'RESET') {
      setResetMessage('Type RESET exactly.');
      onFeedback('warning');
      return;
    }
    const reset = onReset('RESET');
    setResetMessage(reset ? 'Simulation reset complete.' : 'Reset rejected.');
    setConfirmation('');
    onFeedback(reset ? 'success' : 'warning');
  };

  return (
    <aside
      className="support-panel support-panel--settings"
      data-testid="settings-panel"
      role="dialog"
      aria-modal={modal}
      aria-labelledby="settings-panel-title"
    >
      <header className="support-panel__header">
        <div>
          <span>LOCAL PREFERENCES</span>
          <h2 id="settings-panel-title">Settings</h2>
        </div>
        <button type="button" data-panel-close aria-label="Close settings panel" onClick={onClose}>
          <X size={17} />
        </button>
      </header>

      <div className="support-panel__body settings-list">
        <label className="setting-row">
          <span><strong>Sound cues</strong><small>Short local oscillator feedback</small></span>
          <input
            type="checkbox"
            checked={settings.sound}
            onChange={(event) => onSettingChange('sound', event.currentTarget.checked)}
          />
        </label>
        <label className="setting-row">
          <span><strong>Reduced motion</strong><small>Remove large transitions and pulsing effects</small></span>
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(event) => onSettingChange('reducedMotion', event.currentTarget.checked)}
          />
        </label>
        <label className="setting-row">
          <span><strong>Telemetry open by default</strong><small>Reserve the desktop telemetry column</small></span>
          <input
            type="checkbox"
            checked={settings.telemetryOpen}
            onChange={(event) => onSettingChange('telemetryOpen', event.currentTarget.checked)}
          />
        </label>

        <form className="reset-confirmation" data-testid="reset-confirmation" onSubmit={submitReset}>
          <div className="reset-confirmation__heading">
            <RotateCcw size={15} />
            <div><strong>Reset simulation world</strong><small>Credentials, sessions, missions, history, and preferences return to defaults.</small></div>
          </div>
          <label htmlFor="reset-confirmation-input">Type RESET to confirm</label>
          <div className="reset-confirmation__controls">
            <input
              id="reset-confirmation-input"
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.currentTarget.value);
                setResetMessage('');
              }}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit">Reset simulation</button>
          </div>
          <p className="reset-confirmation__message" role="status" aria-live="polite">{resetMessage}</p>
        </form>
      </div>
    </aside>
  );
}
