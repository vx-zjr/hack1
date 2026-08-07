import { AnimatePresence, motion } from 'framer-motion';
import { CloseControl } from '../components/CloseControl';
import BootPage from '../pages/BootPage';
import HandshakePage from '../pages/HandshakePage';
import LoginPage from '../pages/LoginPage';
import { useAppStore, type AppPhase } from '../store/useAppStore';
import { SmokeBackground } from '../three/background/SmokeBackground';

const transition = { duration: 0.18 };
const sceneMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

function renderPhase(phase: AppPhase) {
  switch (phase) {
    case 'boot':
      return <BootPage />;
    case 'login':
      return <LoginPage />;
    case 'handshake':
      return <HandshakePage />;
    case 'deck':
      return (
        <main className="deck-placeholder" data-testid="command-deck">
          <div className="entry-kicker">LOCAL SIMULATION // COMMAND DECK</div>
          <h1>SEK//OS</h1>
          <section className="terminal-border" aria-label="Command Deck terminal placeholder">
            <p>[SESSION RESTORED] LOCAL SHELL READY</p>
            <p><strong>operator@sek-local</strong>:~$ <span className="entry-cursor" aria-hidden="true" /></p>
          </section>
        </main>
      );
  }
}

export default function AppFlow() {
  const phase = useAppStore((state) => state.phase);

  return (
    <div className="app-shell">
      <SmokeBackground />
      <div className="grid-bg" />
      <div className="vignette" />
      <div className="scanlines" />
      <CloseControl />

      <AnimatePresence mode="wait">
        <motion.div key={phase} className="screen" {...sceneMotion} transition={transition}>
          {renderPhase(phase)}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
