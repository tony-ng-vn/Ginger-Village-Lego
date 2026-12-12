import { useCallback, useEffect, useRef, useState } from 'react';

export interface JuiceBurst {
  readonly id: string;
  readonly kind: 'snap' | 'sparkle' | 'doorbell';
  readonly position: [number, number, number];
  readonly createdAt: number;
  readonly base?: { w: number; d: number };
  readonly color?: string;
}

export const burstMs = { snap: 260, doorbell: 1150, sparkle: 1250 };

export function useBursts() {
  const [bursts, setBursts] = useState<JuiceBurst[]>([]);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(timer => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const addBurst = useCallback((burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setBursts(prev => prev.filter(b => b.id !== String(timer)));
    }, burstMs[burst.kind]);
    timers.current.add(timer);
    const effect = { ...burst, id: String(timer), createdAt: performance.now() };
    setBursts(prev => [...prev, effect]);
  }, []);

  return { bursts, addBurst };
}
