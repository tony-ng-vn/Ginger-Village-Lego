import type { ReactNode } from 'react';
import type { BuilderSlot } from '@gingerbread/domain';
import { useReducedMotion } from '../lib/useReducedMotion';
import { Canvas } from '@react-three/fiber';
import { Snowfall } from '../three/Snowfall';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';

export function BuilderPortrait({ slot }: { slot: BuilderSlot }) {
  return <span className="baker" data-seat={slot} aria-hidden="true" />;
}

interface ArrivalProps {
  title: string;
  instruction: string;
  children?: ReactNode;
  cover?: boolean;
}

export function Arrival({ title, instruction, children, cover }: ArrivalProps) {
  const still = useReducedMotion();
  const length = title.length <= 18 ? 'short' : title.length <= 35 ? 'medium' : 'long';
  return (
    <main className="arrival" data-testid={cover ? 'clearing' : undefined}>
      <div className="arrival-scene" aria-hidden="true" />
      {cover && (
        <div className="arrival-weather" aria-hidden="true">
          <CanvasErrorBoundary fallbackTitle="Snowfall unavailable">
            <Canvas dpr={1} camera={{ position: [0, 6, 12], fov: 43 }} frameloop={still ? 'demand' : 'always'}>
              <Snowfall count={250} spreadX={32} height={13} spreadZ={14} isNight />
            </Canvas>
          </CanvasErrorBoundary>
        </div>
      )}
      <header className="arrival-title" data-length={length}>
        <h1>{title}</h1>
        <p role="status">{instruction}</p>
      </header>
      {children}
    </main>
  );
}
