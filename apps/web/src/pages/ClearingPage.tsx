import { useState } from 'react';
import { createPlot, saveBuilderSlot } from '../lib/api';
import { Arrival } from '../components/Arrival';
import { BuilderPortrait } from '../components/BuilderPortrait';
import { StartHouseModal } from '../components/StartHouseModal';

export function ClearingPage({
  onNavigatePlot,
}: {
  onNavigatePlot: (key: string, fresh: boolean) => void;
}) {
  const [starting, setStarting] = useState(false);

  return (
    <Arrival title="Gingerbread Village" instruction="A house for two" cover>
      <div className="builder-pair welcome-pair" aria-hidden="true">
        <BuilderPortrait slot="A" />
        <BuilderPortrait slot="B" />
      </div>
      <footer className="front-step">
        <button className="brick-button" data-testid="start-house-btn" onClick={() => setStarting(true)}>
          Start a house
        </button>
        <a href="/village" className="text-link">Visit the village</a>
      </footer>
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
    </Arrival>
  );
}
