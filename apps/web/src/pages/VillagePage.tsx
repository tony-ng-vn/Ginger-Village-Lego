import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Home,
  Moon,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SEEDED_SAMPLE_HOUSES,
  type PublicHouse,
  type ReactionKind,
} from '@gingerbread/domain';
import {
  createPlot,
  listVillageHouses,
  postHouseReaction,
  saveBuilderSlot,
} from '../lib/api';
import { cozyAudio } from '../lib/audio';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { StartHouseModal } from '../components/StartHouseModal';
import { VillageScene } from '../three/VillageScene';
import { getVillageHousePlacement } from '../three/coords';
import type { JuiceBurst } from '../three/BakingJuice';

interface VillagePageProps {
  isNight: boolean;
  onToggleNight: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onNavigatePlot: (pairKey: string, freshlyCreated?: boolean) => void;
}

export function VillagePage({
  isNight,
  onToggleNight,
  isMuted,
  onToggleMute,
  onNavigatePlot,
}: VillagePageProps) {
  const view = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ top: 60, bottom: window.innerHeight - 160 });
  useLayoutEffect(() => {
    const node = view.current!;
    const measure = () => {
      const { top, bottom } = node.getBoundingClientRect();
      setFrame(prev => prev.top === top && prev.bottom === bottom ? prev : { top, bottom });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.parentElement!);
    measure();
    return () => observer.disconnect();
  }, []);

  const [houses, setHouses] = useState<readonly PublicHouse[]>(SEEDED_SAMPLE_HOUSES);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [showStartModal, setShowStartModal] = useState(false);
  const [bursts, setBursts] = useState<JuiceBurst[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [reacting, setReacting] = useState(false);

  useEffect(() => {
    document.title = 'Gingerbread Village';
    let active = true;
    void listVillageHouses().then((loaded) => {
      if (active && loaded.length > 0) {
        setHouses(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcuts N (Day/Night) and M (Audio)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showStartModal) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'n' || e.key === 'N') {
        onToggleNight();
      } else if (e.key === 'm' || e.key === 'M') {
        onToggleMute();
      } else if (e.key === 'ArrowRight') {
        setFocusedIndex((idx) => (idx + 1) % houses.length);
      } else if (e.key === 'ArrowLeft') {
        setFocusedIndex((idx) => (idx - 1 + houses.length) % houses.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStartModal, onToggleNight, onToggleMute, houses.length]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2200);
  }, []);

  const addBurst = useCallback((burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => {
    const id = `vb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [...prev, { ...burst, id, createdAt: performance.now() }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1400);
  }, []);

  const safeIndex = Math.max(0, Math.min(focusedIndex, Math.max(0, houses.length - 1)));
  const focusedHouse = houses[safeIndex] ?? SEEDED_SAMPLE_HOUSES[0]!;

  const handleReaction = async (kind: ReactionKind) => {
    if (reacting) return;
    setReacting(true);
    const { position } = getVillageHousePlacement(safeIndex, houses.length);

    if (kind === 'doorbell') {
      cozyAudio.playDoorbell();
      addBurst({ kind: 'doorbell', position: [position[0], 2.2, position[2] + 4.0] });
      showToast(`Ding-dong! Rang ${focusedHouse.title}'s doorbell!`);
    } else {
      cozyAudio.playSnowSparkles();
      addBurst({ kind: 'sparkle', position: [position[0], 4.8, position[2] + 1.5] });
      showToast(`Tossed festive Snow Sparkles over ${focusedHouse.title}!`);
    }

    // Optimistic count bump
    setHouses((prev) =>
      prev.map((h) =>
        h.publicId === focusedHouse.publicId
          ? {
              ...h,
              reactionCounts: {
                doorbell: h.reactionCounts.doorbell + (kind === 'doorbell' ? 1 : 0),
                snowSparkles: h.reactionCounts.snowSparkles + (kind === 'snow_sparkles' ? 1 : 0),
              },
            }
          : h,
      ),
    );

    try {
      const updated = await postHouseReaction(focusedHouse.publicId, kind);
      setHouses((prev) =>
        prev.map((h) =>
          h.publicId === updated.publicId
            ? { ...h, reactionCounts: updated.reactionCounts }
            : h,
        ),
      );
    } catch {
      // Offline / sample fallback already updated optimistically
    } finally {
      setTimeout(() => setReacting(false), 350);
    }
  };

  const handleCreatePlot = async (nickname: string, title?: string) => {
    const created = await createPlot(nickname, title);
    saveBuilderSlot(created.plot.plotId, 'A');
    setShowStartModal(false);
    onNavigatePlot(created.pairKey, true);
  };

  const nightClass = isNight ? 'night-theme' : '';

  return (
    <div className="app-shell village" data-testid="village-landing">
      <div className="canvas-layer">
        <CanvasErrorBoundary fallbackTitle="Snowy Village 3D View Unavailable">
          <VillageScene
            frame={frame}
            houses={houses}
            focusedIndex={safeIndex}
            onSelectHouse={setFocusedIndex}
            isNight={isNight}
            bursts={bursts}
          />
        </CanvasErrorBoundary>
      </div>

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast-pill">{toast}</div>
        </div>
      )}

      <div className="hud-layer">
        {/* Top Bar */}
        <header className="topbar">
          <div className={`cozy-panel topbar-brand hud-interactive ${nightClass}`}>
            <Home size={24} color={isNight ? '#ffbe55' : '#d9383a'} />
            <h1 className="brand-title">Gingerbread Village</h1>
          </div>

          <div className="topbar-controls hud-interactive">
            <button
              type="button"
              className={`btn ${isNight ? 'btn-amber' : 'btn-cream'}`}
              data-testid="day-night-toggle"
              onClick={onToggleNight}
              title="Toggle daylight and night (N)"
            >
              {isNight ? <Sun size={16} /> : <Moon size={16} />}
              <span>{isNight ? 'Day' : <><span className="cozy-word">Cozy </span>Night</>}</span>
            </button>
            <button
              type="button"
              className="btn btn-cream btn-icon"
              data-testid="audio-toggle"
              onClick={onToggleMute}
              title="Toggle sound (M)"
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>
        </header>

        <div ref={view} className="village-view" />
        <footer className="village-bottom">
          <div
            className={`cozy-panel house-focus-card hud-interactive ${nightClass}`}
            data-testid="focused-house-card"
          >
            <div className="house-focus-header">
              <div>
                <h2 className="house-title" data-testid="focused-house-title">
                  {focusedHouse.title}
                </h2>
                <div className="house-meta">
                  {focusedHouse.creatorsLabel
                    ? `Built by ${focusedHouse.creatorsLabel}`
                    : 'Community Gingerbread House'}{' '}
                  / {safeIndex + 1} of {houses.length}
                  {focusedHouse.isSeededSample ? ' / Sample' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-cream btn-icon"
                  data-testid="prev-house-btn"
                  onClick={() =>
                    setFocusedIndex((idx) => (idx - 1 + houses.length) % houses.length)
                  }
                  aria-label="Previous House"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-cream btn-icon"
                  data-testid="next-house-btn"
                  onClick={() => setFocusedIndex((idx) => (idx + 1) % houses.length)}
                  aria-label="Next House"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            <div className="reaction-row">
              <button
                type="button"
                className="btn btn-amber"
                data-testid="doorbell-btn"
                onClick={() => void handleReaction('doorbell')}
              >
                <Bell size={15} />
                <span>Ring bell</span>
                <span className="brick-count-badge" data-testid="doorbell-count">
                  {focusedHouse.reactionCounts.doorbell}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-cream"
                data-testid="snow-sparkles-btn"
                onClick={() => void handleReaction('snow_sparkles')}
              >
                <Sparkles size={15} />
                <span>Sparkles</span>
                <span className="brick-count-badge" data-testid="sparkles-count">
                  {focusedHouse.reactionCounts.snowSparkles}
                </span>
              </button>
            </div>
          </div>

          <div className="village-cta-group hud-interactive">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="start-house-btn"
              onClick={() => setShowStartModal(true)}
            >
              <Home size={17} />
              <span>Start a house</span>
            </button>
          </div>
        </footer>
      </div>

      {showStartModal && (
        <StartHouseModal
          onClose={() => setShowStartModal(false)}
          onCreate={handleCreatePlot}
        />
      )}
    </div>
  );
}
