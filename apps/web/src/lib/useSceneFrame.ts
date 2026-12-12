import { useLayoutEffect, useRef, useState } from 'react';

// Use the space left by the controls, including wrapped names and phone safe areas.
export function useSceneFrame(visible = true) {
  const view = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ top: 60, bottom: window.innerHeight - 160 });
  useLayoutEffect(() => {
    const node = view.current;
    if (!visible || !node) return;
    const measure = () => {
      const { top, bottom } = node.getBoundingClientRect();
      setFrame(prev => prev.top === top && prev.bottom === bottom ? prev : { top, bottom });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.parentElement!);
    measure();
    return () => observer.disconnect();
  }, [visible]);
  return { view, frame };
}
