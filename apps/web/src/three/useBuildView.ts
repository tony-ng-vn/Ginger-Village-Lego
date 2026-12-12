import { useLayoutEffect, useRef } from 'react';

// A placement can advance the book before the last brick reaches the wall.
export function useBuildView(section: number, rear: boolean, delivering: boolean) {
  const last = useRef({ section, rear });
  useLayoutEffect(() => {
    if (!delivering) last.current = { section, rear };
  }, [delivering, section, rear]);
  return delivering ? last.current : { section, rear };
}
