import { useCallback, useEffect, useState } from 'react';
import { cozyAudio } from './lib/audio';
import { VillagePage } from './pages/VillagePage';
import { PlotPage } from './pages/PlotPage';
import { ClearingPage } from './pages/ClearingPage';

type RouteState =
  | { kind: 'village' }
  | { kind: 'clearing' }
  | { kind: 'plot'; pairKey: string; freshlyCreated: boolean };

function parsePathname(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/village') {
    return { kind: 'village' };
  }
  const plotMatch = /^\/plot\/([^/]+)$/.exec(clean);
  if (plotMatch && plotMatch[1]) {
    return {
      kind: 'plot',
      pairKey: decodeURIComponent(plotMatch[1]),
      freshlyCreated: false,
    };
  }
  return { kind: 'clearing' };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parsePathname(window.location.pathname));
  const [isNight, setIsNight] = useState(false);
  const [isMuted, setIsMuted] = useState(() => cozyAudio.isMuted());

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, nextRoute: RouteState) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(nextRoute);
  }, []);

  const handleToggleNight = useCallback(() => {
    setIsNight((prev) => !prev);
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted(cozyAudio.toggleMute());
  }, []);

  const handleNavigateVillage = useCallback(() => {
    navigate('/', { kind: 'clearing' });
  }, [navigate]);

  const handleNavigatePlot = useCallback(
    (pairKey: string, freshlyCreated = false) => {
      navigate(`/plot/${encodeURIComponent(pairKey)}`, {
        kind: 'plot',
        pairKey,
        freshlyCreated,
      });
    },
    [navigate],
  );

  if (route.kind === 'clearing') {
    return <ClearingPage onNavigatePlot={handleNavigatePlot} />;
  }

  if (route.kind === 'plot') {
    return (
      <PlotPage
        key={route.pairKey}
        pairKey={route.pairKey}
        freshlyCreated={route.freshlyCreated}
        isNight={isNight}
        onToggleNight={handleToggleNight}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onNavigateVillage={handleNavigateVillage}
      />
    );
  }

  return (
    <VillagePage
      isNight={isNight}
      onToggleNight={handleToggleNight}
      isMuted={isMuted}
      onToggleMute={handleToggleMute}
      onNavigatePlot={handleNavigatePlot}
    />
  );
}
