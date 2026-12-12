import { useState } from 'react';
import { OpeningScene } from '../three/OpeningScene';
import titleArt from '../assets/icing-title.webp';
import { StartHouseModal } from '../components/StartHouseModal';
import '../styles/opening.css';

export function ClearingPage({ onCreate }: {
  onCreate: (nickname: string, title?: string) => Promise<void>;
}) {
  const [starting, setStarting] = useState(false);

  return (
    <main className="cover" data-testid="clearing">
      <div className="cover-cottage" aria-hidden="true" />
      <OpeningScene paused={starting} />
      <div className="cover-page">
        <header>
          <h1><img src={titleArt} alt="Gingerbread Village" width="1400" height="596" /></h1>
          <p>Build a home together</p>
        </header>
        <footer>
          <button className="brick-button" data-testid="start-house-btn" onClick={() => setStarting(true)}>
            Start a house
          </button>
          <a href="/village" className="text-link">Visit the village</a>
        </footer>
      </div>
      {starting && <StartHouseModal onClose={() => setStarting(false)} onCreate={onCreate} />}
    </main>
  );
}
