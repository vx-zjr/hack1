import { useCallback, useState } from 'react';
import AppFlow from './app/AppFlow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useSimulationStore } from './store/useSimulationStore';

export default function App() {
  const [flowVersion, setFlowVersion] = useState(0);
  const { resetWorld } = useSimulationStore();
  const remountFlow = useCallback(() => setFlowVersion((version) => version + 1), []);
  const resetFlow = useCallback((confirmation: string) => {
    const accepted = resetWorld(confirmation);
    if (accepted) remountFlow();
    return accepted;
  }, [remountFlow, resetWorld]);

  return (
    <ErrorBoundary onRestore={remountFlow} onReset={resetFlow}>
      <AppFlow key={flowVersion} />
    </ErrorBoundary>
  );
}
