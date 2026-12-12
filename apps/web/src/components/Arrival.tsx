import type { ReactNode } from 'react';
import { BuilderPortrait } from './BuilderPortrait';

interface ArrivalProps {
  title: string;
  instruction: string;
  children?: ReactNode;
}

export function Arrival({ title, instruction, children }: ArrivalProps) {
  const length = title.length <= 19 ? 'short' : title.length <= 35 ? 'medium' : 'long';
  return (
    <main className="arrival">
      <div className="arrival-scene" aria-hidden="true" />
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
