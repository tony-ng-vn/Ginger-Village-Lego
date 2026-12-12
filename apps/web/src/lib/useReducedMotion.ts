import { useSyncExternalStore } from 'react';

// Share one browser listener across the entire scene, including instanced roof courses.
const listeners = new Set<() => void>();
let media: MediaQueryList | undefined;

function preference() {
  if (typeof window !== 'undefined') media ??= window.matchMedia?.('(prefers-reduced-motion: reduce)');
  return media;
}

function notify() {
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  if (!listeners.size) preference()?.addEventListener?.('change', notify);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      media?.removeEventListener?.('change', notify);
      media = undefined;
    }
  };
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => Boolean(preference()?.matches), () => false);
}
