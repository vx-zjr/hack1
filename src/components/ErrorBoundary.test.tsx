/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ErrorBoundary } from './ErrorBoundary';

const appMocks = vi.hoisted(() => ({
  failedMount: null as number | null,
  mounts: 0,
  resetWorld: vi.fn(() => true),
}));

vi.mock('../app/AppFlow', async () => {
  const { useState: useMockState } = await import('react');
  return {
    default: function MockAppFlow() {
      const [mount] = useMockState(() => {
        appMocks.mounts += 1;
        return appMocks.mounts;
      });
      if (mount === appMocks.failedMount) {
        throw new Error('transient AppFlow failure');
      }
      return <div>AppFlow mount {mount}</div>;
    },
  };
});

vi.mock('../store/useSimulationStore', () => ({
  useSimulationStore: () => ({ resetWorld: appMocks.resetWorld }),
}));

function Bomb(): never {
  throw new Error('render failed');
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  appMocks.failedMount = null;
  appMocks.mounts = 0;
  appMocks.resetWorld.mockReset();
  appMocks.resetWorld.mockReturnValue(true);
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('offers session restore without clearing persisted state', () => {
    const restore = vi.fn();
    localStorage.setItem('sek-sim-v1', '{"version":1,"mission":"recon"}');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<ErrorBoundary onRestore={restore} onReset={() => undefined}><Bomb /></ErrorBoundary>);

    expect(screen.getByText('RENDER RECOVERY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'restore session' }));
    expect(restore).toHaveBeenCalledOnce();
    expect(localStorage.getItem('sek-sim-v1')).toBe('{"version":1,"mission":"recon"}');
  });

  it('rejects an inexact reset confirmation and accepts only literal RESET', () => {
    const reset = vi.fn(() => true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<ErrorBoundary onRestore={() => undefined} onReset={reset}><Bomb /></ErrorBoundary>);

    fireEvent.change(screen.getByLabelText('Type RESET to confirm'), { target: { value: 'reset' } });
    fireEvent.click(screen.getByRole('button', { name: 'reset local world' }));
    expect(screen.getByRole('status')).toHaveTextContent('Type RESET exactly.');
    expect(reset).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Type RESET to confirm'), { target: { value: 'RESET' } });
    fireEvent.click(screen.getByRole('button', { name: 'reset local world' }));
    expect(reset).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledWith('RESET');
  });

  it('remounts the failed application while preserving the saved world', () => {
    let mounts = 0;

    function RecoverableApp({ failed, onCrash }: { failed: boolean; onCrash: () => void }) {
      const [mount] = useState(() => {
        mounts += 1;
        return mounts;
      });
      if (failed) throw new Error('render failed');
      return <button type="button" onClick={onCrash}>session mount {mount}</button>;
    }

    function RecoveryHarness() {
      const [failed, setFailed] = useState(false);
      return (
        <ErrorBoundary onRestore={() => setFailed(false)} onReset={() => false}>
          <RecoverableApp failed={failed} onCrash={() => setFailed(true)} />
        </ErrorBoundary>
      );
    }

    localStorage.setItem('sek-sim-v1', 'persisted-world');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<RecoveryHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'session mount 1' }));
    expect(screen.getByText('RENDER RECOVERY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'restore session' }));

    expect(screen.getByRole('button', { name: 'session mount 2' })).toBeInTheDocument();
    expect(localStorage.getItem('sek-sim-v1')).toBe('persisted-world');
  });
});

describe('App recovery wiring', () => {
  it('remounts AppFlow after a transient render failure without clearing persistence', () => {
    localStorage.setItem('sek-sim-v1', 'saved-session');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(<App />);
    expect(screen.getByText('AppFlow mount 1')).toBeInTheDocument();

    appMocks.failedMount = 1;
    view.rerender(<App />);
    expect(screen.getByText('RENDER RECOVERY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'restore session' }));

    expect(screen.getByText('AppFlow mount 2')).toBeInTheDocument();
    expect(localStorage.getItem('sek-sim-v1')).toBe('saved-session');
  });

  it('wires an accepted recovery reset through the guarded simulation action', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(<App />);
    appMocks.failedMount = 1;
    view.rerender(<App />);

    fireEvent.change(screen.getByLabelText('Type RESET to confirm'), { target: { value: 'RESET' } });
    fireEvent.click(screen.getByRole('button', { name: 'reset local world' }));

    expect(appMocks.resetWorld).toHaveBeenCalledOnce();
    expect(appMocks.resetWorld).toHaveBeenCalledWith('RESET');
    expect(screen.getByText('AppFlow mount 2')).toBeInTheDocument();
  });
});
