import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/nunito/wght.css';
import './styles/theme.css';
import './styles/book.css';
import './styles/arrival.css';
import { App } from './App';
import { cozyAudio } from './lib/audio';

// A phone may need another gesture to restart audio after an interruption.
void cozyAudio.preload();
document.addEventListener('visibilitychange', () => cozyAudio.onVisibilityChange());
for (const gesture of ['pointerdown', 'keydown', 'click']) {
  window.addEventListener(gesture, () => cozyAudio.unlock(), { capture: true, passive: true });
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
