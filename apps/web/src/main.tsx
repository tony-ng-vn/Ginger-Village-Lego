import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/nunito/wght.css';
import './styles/theme.css';
import './styles/book.css';
import './styles/arrival.css';
import { App } from './App';
import { cozyAudio } from './lib/audio';

// Decode without opening the speakers. The first actual gesture unlocks playback.
void cozyAudio.preload();
window.addEventListener('click', () => cozyAudio.unlock(), { once: true, capture: true });

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
