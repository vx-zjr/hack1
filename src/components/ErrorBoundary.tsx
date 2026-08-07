import { Component, type ChangeEvent, type FormEvent, type ReactNode } from 'react';

type ErrorBoundaryProps = {
  children: ReactNode;
  onRestore: () => void;
  onReset: (confirmation: string) => boolean | void;
};

type ErrorBoundaryState = {
  failed: boolean;
  confirmation: string;
  resetMessage: string;
};

const readyState: ErrorBoundaryState = {
  failed: false,
  confirmation: '',
  resetMessage: '',
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = readyState;

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { failed: true };
  }

  private restore = () => {
    this.props.onRestore();
    this.setState(readyState);
  };

  private updateConfirmation = (event: ChangeEvent<HTMLInputElement>) => {
    this.setState({ confirmation: event.currentTarget.value, resetMessage: '' });
  };

  private reset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (this.state.confirmation !== 'RESET') {
      this.setState({ resetMessage: 'Type RESET exactly.' });
      return;
    }

    const accepted = this.props.onReset('RESET');
    if (accepted === false) {
      this.setState({ resetMessage: 'Reset rejected.' });
      return;
    }
    this.setState(readyState);
  };

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="render-recovery" data-testid="render-recovery">
        <section className="render-recovery__panel" aria-labelledby="render-recovery-title">
          <p className="render-recovery__eyebrow">LOCAL SIMULATION // SAFE MODE</p>
          <h1 id="render-recovery-title">RENDER RECOVERY</h1>
          <p className="render-recovery__copy">
            The interface stopped rendering. Restore the saved local session, or reset the simulated world.
          </p>

          <button className="render-recovery__restore" type="button" onClick={this.restore}>
            restore session
          </button>

          <form className="render-recovery__reset" onSubmit={this.reset}>
            <label htmlFor="render-recovery-confirmation">Type RESET to confirm</label>
            <div>
              <input
                id="render-recovery-confirmation"
                value={this.state.confirmation}
                onChange={this.updateConfirmation}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit">reset local world</button>
            </div>
            <p role="status" aria-live="polite">{this.state.resetMessage}</p>
          </form>
        </section>
      </main>
    );
  }
}
