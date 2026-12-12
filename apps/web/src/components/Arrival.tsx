import type { ReactNode } from 'react';
import { BuilderPortrait } from './BuilderPortrait';

interface ArrivalProps {
  title: string;
  instruction: string;
  children?: ReactNode;
}

// Give nearby flakes a shorter fall and a softer edge.
const snowfall = Array.from({ length: 36 }, (_, i) => {
  const depth = (i * 11 % 17) / 16;
  const seconds = 16 - depth * 9;
  return <i key={i} style={{
    left: (i * 61.8 % 100) + '%',
    width: 1.5 + depth * 3,
    opacity: .28 + depth * .52,
    animationDuration: seconds + 's',
    animationDelay: -(i * 1.37 % seconds) + 's',
  }} />;
});

export function Arrival({ title, instruction, children }: ArrivalProps) {
  const length = title.length <= 19 ? 'short' : title.length <= 35 ? 'medium' : 'long';
  return (
    <main className="arrival">
      <div className="arrival-scene" aria-hidden="true" />
      <div className="arrival-snow" aria-hidden="true">{snowfall}</div>
      <header className="arrival-title" data-length={length}>
        <h1>{title}</h1>
        <p role="status">{instruction}</p>
      </header>
      {children}
    </main>
  );
}

export function InvitationHelp({ onBack, onRetry }: { onBack: () => void; onRetry?: () => void }) {
  return (
    <Arrival title={onRetry ? 'Gingerbread Village' : 'House not found'}
      instruction={onRetry ? "We couldn't reach your house." : 'Ask for the full invitation link.'}>
      <div className="arrival-help">
        <BuilderPortrait slot="A" />
        <div className="arrival-actions">
          <button className="brick-button" onClick={onRetry ?? onBack}>
            {onRetry ? 'Try again' : 'Back to clearing'}
          </button>
          {onRetry && <button className="text-link" onClick={onBack}>Back to clearing</button>}
        </div>
        <BuilderPortrait slot="B" />
      </div>
    </Arrival>
  );
}
