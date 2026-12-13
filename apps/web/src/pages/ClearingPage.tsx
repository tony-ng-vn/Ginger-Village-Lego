import { useState } from 'react';
import { OpeningScene } from '../three/OpeningScene';
import titleArt from '../assets/icing-title.webp';
import titleSmall from '../assets/icing-title-768.webp';
import titleMedium from '../assets/icing-title-1120.webp';
import { StartHouseModal } from '../components/StartHouseModal';
import '../styles/opening.css';

export function ClearingPage({ onCreate, onResume }: {
  onResume?: () => void;
  onCreate: (nickname: string, title?: string) => Promise<void>;
}) {
  const [starting, setStarting] = useState(false);

  return (
    <main className="cover" data-testid="clearing">
      <div className="cover-cottage" aria-hidden="true" />
      <OpeningScene paused={starting} />
      <div className="cover-page">
        <header>
          <h1>
            <img
              sizes="(min-aspect-ratio: 28/25) min(41vw, 76svh), min(88vw, 43svh)"
              srcSet={`${titleSmall} 768w, ${titleMedium} 1120w, ${titleArt} 1400w`}
              src={titleArt}
              alt="Gingerbread Village"
              width="1400"
              height="596"
            />
          </h1>
          <p>Build a home together</p>
        </header>
        <footer>
          <button className="brick-button" data-testid={onResume ? 'resume-house-btn' : 'start-house-btn'}
            onClick={onResume ?? (() => setStarting(true))}>
            {onResume ? 'Back to our house' : 'Start a house'}
          </button>
          <div className="cover-links">
            {onResume && (
              <button className="text-link" data-testid="start-house-btn" onClick={() => setStarting(true)}>
                New house
              </button>
            )}
            <a href="/village?town" className="text-link">Our town</a>
            <a href="/village?town&railway" aria-label="Play railway" className="text-link train-link">
              <span>Play&nbsp;</span>Railway
            </a>
            <a href="/village" aria-label="Visit the village" className="text-link">
              <span>Visit the&nbsp;</span>Village
            </a>
          </div>
        </footer>
      </div>
      {starting && <StartHouseModal onClose={() => setStarting(false)} onCreate={onCreate} />}
    </main>
  );
}
