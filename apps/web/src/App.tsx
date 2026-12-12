import { useCallback, useEffect, useState } from 'react';
import { readPairKey, type BuilderPlotView } from '@gingerbread/domain';
import { createPlot, saveBuilderSlot } from './lib/api';
import { InvitationHelp } from './components/Arrival';
import { cozyAudio } from './lib/audio';
import { VillagePage } from './pages/VillagePage';
import { PlotPage } from './pages/PlotPage';
import { ClearingPage } from './pages/ClearingPage';

type RouteState =
  | { kind: 'village' }
  | { kind: 'broken' }
  | { kind: 'clearing' }
  | { kind: 'plot'; pairKey: string; initialPlot?: BuilderPlotView };

function parsePathname(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/village') {
    return { kind: 'village' };
  }
  if (clean === '/plot' || clean.startsWith('/plot/')) {
    const pairKey = readPairKey(clean.slice(6));
    return pairKey ? { kind: 'plot', pairKey } : { kind: 'broken' };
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

  const navigate = useCallback((path: string, nextRoute: RouteState, state: { fromBook?: true } = {}) => {
    if (window.location.pathname !== path) {
      window.history.pushState(state, '', path);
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

  const createHouse = useCallback(async (nickname: string, title?: string) => {
    const { plot, pairKey, slot } = await createPlot(nickname, title);
    saveBuilderSlot(plot.plotId, slot);
    // Only the creator has this first view. The invitation URL carries no seat.
    navigate(`/plot/${encodeURIComponent(pairKey)}`, { kind: 'plot', pairKey, initialPlot: plot });
  }, [navigate]);

  if (route.kind === 'broken') {
    return <InvitationHelp onBack={handleNavigateVillage} />;
  }

  if (route.kind === 'clearing') {
    // The invitation stays on the previous history entry. Only mark the way back.
    const canResume = window.history.state?.fromBook === true && window.history.length > 1;
    return <ClearingPage onCreate={createHouse} onResume={canResume ? () => window.history.back() : undefined} />;
  }

  if (route.kind === 'plot') {
    return (
      <PlotPage
        key={route.pairKey}
        pairKey={route.pairKey}
        initialPlot={route.initialPlot}
        isNight={isNight}
        onToggleNight={handleToggleNight}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onNavigateVillage={handleNavigateVillage}
        onLeaveHouse={() => navigate('/', { kind: 'clearing' }, { fromBook: true })}
      />
    );
  }

  return (
    <VillagePage
      isNight={isNight}
      onToggleNight={handleToggleNight}
      isMuted={isMuted}
      onToggleMute={handleToggleMute}
      onCreate={createHouse}
    />
  );
}
