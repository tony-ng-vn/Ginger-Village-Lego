import { useState } from 'react';
import { OpeningScene } from '../three/OpeningScene';
import titleCompactAvif from '../assets/icing-title-640.avif';
import titleSmallAvif from '../assets/icing-title-768.avif';
import titleMediumAvif from '../assets/icing-title-1120.avif';
import titleAvif from '../assets/icing-title.avif';
import titleArt from '../assets/icing-title.webp';
import titleSmall from '../assets/icing-title-768.webp';
import titleMedium from '../assets/icing-title-1120.webp';
import { StartHouseModal } from '../components/StartHouseModal';
import '../styles/opening.css';

const titleSizes = '(min-aspect-ratio: 28/25) min(41vw, 76svh), min(88vw, 43svh)';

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
            <picture>
              <source type="image/avif" sizes={titleSizes}
                srcSet={`${titleCompactAvif} 640w, ${titleSmallAvif} 768w, ${titleMediumAvif} 1120w, ${titleAvif} 1400w`} />
              {/* A detached img with srcSet downloads the fallback in WebKit
                  before React can attach it to this picture. */}
              <source type="image/webp" sizes={titleSizes}
                srcSet={`${titleSmall} 768w, ${titleMedium} 1120w, ${titleArt} 1400w`} />
              <img
                src={typeof HTMLPictureElement === 'undefined' ? titleArt : undefined}
                alt="Gingerbread Village"
                width="1400"
                height="596"
              />
            </picture>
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
