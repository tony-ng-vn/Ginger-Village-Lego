import { useState } from 'react';
import { createPlot, saveBuilderSlot } from '../lib/api';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { StartHouseModal } from '../components/StartHouseModal';
import { ClearingScene } from '../three/WinterClearing';

export function ClearingPage({
  onNavigatePlot,
}: {
  onNavigatePlot: (key: string, fresh: boolean) => void;
}) {
  const [starting, setStarting] = useState(false);

  return (
    <main className="app-shell clearing" data-testid="clearing">
      <div className="canvas-layer">
        <CanvasErrorBoundary fallbackTitle="Snowy clearing unavailable">
          <ClearingScene />
        </CanvasErrorBoundary>
      </div>
      <div className="cover">
        <header>
          <h1>
            Gingerbread
            <br />
            Village
          </h1>
          <p>A house for two.</p>
        </header>
        <footer>
          <button data-testid="start-house-btn" className="start" onClick={() => setStarting(true)}>
            Start a house
          </button>
          <a href="/village">Visit the village</a>
        </footer>
      </div>
      {starting && (
        <StartHouseModal
          onClose={() => setStarting(false)}
          onCreate={async (name, title) => {
            const created = await createPlot(name, title);
            saveBuilderSlot(created.plot.plotId, 'A');
            onNavigatePlot(created.pairKey, true);
          }}
        />
      )}
    </main>
  );
}
