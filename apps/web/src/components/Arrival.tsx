import type { ReactNode } from 'react';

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
