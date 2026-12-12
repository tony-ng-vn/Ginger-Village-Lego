import { useCallback, useState } from 'react';
import type { JuiceBurst } from '../three/BakingJuice';

export function useBursts() {
  const [bursts, setBursts] = useState<JuiceBurst[]>([]);
  const addBurst = useCallback((burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => {
    const id = `pb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [...prev, { ...burst, id, createdAt: performance.now() }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1400);
  }, []);

  return { bursts, addBurst };
}
