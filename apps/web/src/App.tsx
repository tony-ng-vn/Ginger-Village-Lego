import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { readPairKey, type BuilderPlotView } from '@gingerbread/domain';
import { createPlot, saveBuilderSlot } from './lib/api';
import { RestoreBuilder } from './components/PairOnboardingOverlay';
import { InvitationHelp } from './components/Arrival';
import { recentBook } from './lib/recentHouse';
import { cozyAudio } from './lib/audio';
import { TownPage } from './pages/TownPage';
import { PlansPage } from './pages/PlansPage';
import { cottage, type HousePlan } from './lib/housePlans';
import { VillagePage } from './pages/VillagePage';
import { PlotPage } from './pages/PlotPage';
import { ClearingPage } from './pages/ClearingPage';

type RouteState =
  | { kind: 'town' }
  | { kind: 'plans' }
  | { kind: 'village' }
  | { kind: 'broken' }
  | { kind: 'clearing' }
  | { kind: 'restore'; pairKey: string; token: string }
  | { kind: 'plot'; pairKey: string; initialPlot?: BuilderPlotView; personal?: boolean };

function parsePathname(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/village') {
    const query = new URLSearchParams(window.location.search);
    if (query.has('town')) return { kind: 'town' };
    return query.has('plans') ? { kind: 'plans' } : { kind: 'village' };
  }
  if (clean === '/plot' || clean.startsWith('/plot/')) {
    const pairKey = readPairKey(clean.slice(6));
    const token = /^#key=([a-zA-Z0-9_-]{32})$/.exec(window.location.hash)?.[1];
    if (pairKey && token) return { kind: 'restore', pairKey, token };
    return pairKey ? { kind: 'plot', pairKey } : { kind: 'broken' };
  }
  return { kind: 'clearing' };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parsePathname(window.location.pathname));
  const [visit, setVisit] = useState(0);
  const [isNight, setIsNight] = useState(false);
  const [isMuted, setIsMuted] = useState(() => cozyAudio.isMuted());

  // A private link is for a deliberate transfer. Never put the token in an invitation or the back stack.
  useLayoutEffect(() => {
    if (window.location.hash.startsWith('#key=')) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }, [route]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, nextRoute: RouteState, state: { fromBook?: true } = {}) => {
    if (window.location.pathname + window.location.search !== path) {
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

  const createHouse = useCallback(async (nickname: string, title?: string, plan: HousePlan = cottage) => {
    const { plot, pairKey, slot, personal } = await createPlot(nickname, title);
    if (!personal) saveBuilderSlot(plot.plotId, slot);
    // Only the creator has this first view. The invitation URL carries no seat.
    const query = plan === cottage ? '' : '?plan=' + plan.id;
    navigate('/plot/' + encodeURIComponent(pairKey) + query, { kind: 'plot', pairKey, initialPlot: plot, personal });
  }, [navigate]);

  if (route.kind === 'town') {
    return <TownPage onCreate={createHouse} muted={isMuted} toggleMute={handleToggleMute} />;
  }

  if (route.kind === 'plans') {
    return <PlansPage onCreate={createHouse} />;
  }

  if (route.kind === 'broken') {
    return <InvitationHelp onBack={handleNavigateVillage} />;
  }

  if (route.kind === 'clearing') {
    const previous = window.history.state?.fromBook === true && window.history.length > 1;
    const recent = !previous && recentBook();
    const resume = previous ? () => window.history.back()
      : recent ? () => navigate(recent, parsePathname(recent.split('?')[0]!)) : undefined;
    return <ClearingPage onCreate={createHouse} onResume={resume} />;
  }

  if (route.kind === 'restore') {
    return <RestoreBuilder pairKey={route.pairKey} token={route.token}
      onOpen={() => setRoute({ kind: 'plot', pairKey: route.pairKey })} />;
  }

  if (route.kind === 'plot') {
    return (
      <PlotPage
        key={route.pairKey + ':' + visit}
        onReopen={() => {
          setVisit(v => v + 1);
          setRoute({ kind: 'plot', pairKey: route.pairKey });
        }}
        onOpenTown={path => navigate(path, { kind: 'town' })}
        pairKey={route.pairKey}
        initialPlot={route.initialPlot}
        initialPersonal={route.personal}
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
