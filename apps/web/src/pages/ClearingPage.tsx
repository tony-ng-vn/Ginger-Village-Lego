import { useState } from 'react';
import { createPlot, saveBuilderSlot } from '../lib/api';
import { OpeningScene } from '../three/OpeningScene';
import titleArt from '../assets/icing-title.webp';
import { StartHouseModal } from '../components/StartHouseModal';
import '../styles/opening.css';

export function ClearingPage({
  onNavigatePlot,
}: {
  onNavigatePlot: (key: string, fresh: boolean) => void;
}) {
  const [starting, setStarting] = useState(false);

  return (
    <main className="cover" data-testid="clearing">
      <div className="cover-cottage" aria-hidden="true" />
      <OpeningScene paused={starting} />
      <div className="cover-page" aria-hidden={starting || undefined}>
        <header>
          <h1><img src={titleArt} alt="Gingerbread Village" width="1400" height="596" /></h1>
          <p>Build a home together</p>
        </header>
        <footer>
          <button className="brick-button" disabled={starting} data-testid="start-house-btn" onClick={() => setStarting(true)}>
            Start a house
          </button>
          <a href="/village" tabIndex={starting ? -1 : undefined} className="text-link">Visit the village</a>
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
