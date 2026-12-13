import { useSceneFrame } from '../lib/useSceneFrame';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  X,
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
  ApiClientError, listVillageHouses, streetSize,
  postHouseReaction,
} from '../lib/api';
import { districtFor, districts } from '../lib/album';
import { publicPlan } from '../lib/publicModel';
import { visitors } from '../three/WinterVisitor';
import { cozyAudio } from '../lib/audio';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { StartHouseModal } from '../components/StartHouseModal';
import { VillageScene } from '../three/VillageScene';
import { getVillageHousePlacement } from '../three/coords';
import { useBursts } from '../lib/bursts';

const views = ['The whole house', 'At the door', 'Inside', 'Around the back'];

interface VillagePageProps {
  isNight: boolean;
  onToggleNight: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onCreate: (nickname: string, title?: string) => Promise<void>;
}

export function VillagePage({
  isNight,
  onToggleNight,
  isMuted,
  onToggleMute,
  onCreate,
}: VillagePageProps) {
  const { view, frame } = useSceneFrame();
  const [houses, setHouses] = useState<readonly PublicHouse[]>(SEEDED_SAMPLE_HOUSES);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [showStartModal, setShowStartModal] = useState(false);
  const { bursts, addBurst } = useBursts();
  const toastTimer = useRef<number>();
  const [toast, setToast] = useState<string | null>(null);
  const reaction = useRef<AbortController | null>(null);
  const cooldown = useRef<number>();
  const [welcome, setWelcome] = useState<{ house: string; index: number; ring: number }>();
  const [reacting, setReacting] = useState(false);

  const [shot, setShot] = useState<number | null>(null);
  const shutter = useRef<null | (() => void)>(null);
  const cameraButton = useRef<HTMLButtonElement>(null);
  const changeView = useCallback((n: number) => {
    setShot(i => i === null ? null : (i + n + views.length) % views.length);
  }, []);

  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const focusedHouse = houses[focusedIndex]!;
  const loop = !offset && !more;
  const canBack = loop || offset > 0 || focusedIndex > 0;
  const canNext = loop || more || focusedIndex < houses.length - 1;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const load = useCallback(async (start: number, direction: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setToast(null);
    try {
      const { houses, nextCursor } = await listVillageHouses(start, controller.signal);
      if (controller.signal.aborted) return;
      setOffset(start);
      setHouses(houses);
      setMore(Boolean(nextCursor));
      setFocusedIndex(direction < 0 ? Math.max(0, houses.length - 2) : Math.min(direction, houses.length - 1));
    } catch {
      if (!controller.signal.aborted) showToast(direction
        ? 'Could not reach the next houses. Try again.'
        : 'Offline. Showing sample houses.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    document.title = 'Gingerbread Village';
    void load(0, 0);
    return () => {
      request.current?.abort();
      reaction.current?.abort();
      window.clearTimeout(cooldown.current);
      window.clearTimeout(toastTimer.current);
      cozyAudio.silence();
    };
  }, [load]);

  const move = useCallback((step: number) => {
    if (loading || !(step > 0 ? canNext : canBack)) return;
    const next = focusedIndex + step;
    if (loop || (next >= 0 && next < houses.length)) {
      setFocusedIndex((next + houses.length) % houses.length);
    } else {
      // Keep the current house in view as the next stretch of road arrives.
      void load(offset + step * (streetSize - 1), step);
    }
  }, [loading, canNext, canBack, focusedIndex, loop, houses.length, load, offset]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showStartModal || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'n' || e.key === 'N') onToggleNight();
      if (e.key === 'm' || e.key === 'M') onToggleMute();
      if (shot !== null) {
        if (e.key === 'Escape') setShot(null);
        if (e.key === 'ArrowRight') changeView(1);
        if (e.key === 'ArrowLeft') changeView(-1);
        return;
      }
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStartModal, onToggleNight, onToggleMute, move, shot, changeView]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (shot === null && wasOpen.current) cameraButton.current?.focus();
    wasOpen.current = shot !== null;
  }, [shot]);

  const handleReaction = async (kind: ReactionKind) => {
    if (reacting) return;
    setReacting(true);
    const { position } = getVillageHousePlacement(offset + focusedIndex);

    if (kind === 'doorbell') {
      cozyAudio.playDoorbell();
      addBurst({ kind: 'doorbell', position: [position[0], 2.2, position[2] + 4.0] });
      const sample = SEEDED_SAMPLE_HOUSES.findIndex(h => h.publicId === focusedHouse.publicId);
      const index = sample >= 0 ? sample : districts.indexOf(districtFor(publicPlan(focusedHouse)));
      setWelcome(last => ({ house: focusedHouse.publicId, index, ring: (last?.ring ?? 0) + 1 }));
      const neighbor = visitors[index];
      showToast('Ding-dong! ' + (neighbor === 'owl' ? 'An ' : 'A ') + neighbor + ' answers the bell.');
    } else {
      cozyAudio.playSnowSparkles();
      addBurst({ kind: 'sparkle', position: [position[0], 4.8, position[2] + 1.5] });
      showToast(`Tossed festive Snow Sparkles over ${focusedHouse.title}!`);
    }

    // Give immediate local feedback, but only the server can count a visit.
    const controller = new AbortController();
    reaction.current = controller;
    try {
      const updated = await postHouseReaction(focusedHouse.publicId, kind, controller.signal);
      if (controller.signal.aborted) return;
      setHouses(prev => prev.map(h => h.publicId === updated.publicId
        ? { ...h, reactionCounts: updated.reactionCounts }
        : h));
    } catch (error) {
      if (!controller.signal.aborted) showToast(error instanceof ApiClientError && error.status === 429
        ? 'Too many reactions. Try again in a little while.'
        : 'Could not confirm your reaction. Check your connection.');
    } finally {
      if (!controller.signal.aborted) {
        reaction.current = null;
        cooldown.current = window.setTimeout(() => setReacting(false), 350);
      }
    }
  };

  const nightClass = isNight ? 'night-theme' : '';

  return (
    <div className="app-shell village" data-testid="village-landing">
      <div className="canvas-layer">
        <CanvasErrorBoundary fallbackTitle="Snowy Village 3D View Unavailable">
          <VillageScene
            frame={frame}
            houses={houses}
            focusedIndex={focusedIndex}
            offset={offset}
            shot={shot}
            shutter={shutter}
            onSelectHouse={index => { if (!loading) setFocusedIndex(index); }}
            isNight={isNight}
            bursts={bursts}
            welcome={welcome?.house === focusedHouse.publicId ? welcome : undefined}
          />
        </CanvasErrorBoundary>
      </div>

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast-pill">{toast}</div>
        </div>
      )}

      <div className={shot === null ? "hud-layer" : "hud-layer viewfinder"}>
        {/* Top Bar */}
        <header className="topbar">
          {shot === null ? <a href="/" className={`cozy-panel topbar-brand hud-interactive ${nightClass}`}>
            <Home size={24} color={isNight ? '#ffbe55' : '#d9383a'} />
            <h1 className="brand-title">Gingerbread Village</h1>
          </a> : <button autoFocus type="button" className="btn btn-cream hud-interactive" onClick={() => setShot(null)}>
            <X size={17} />Close
          </button>}

          <div className="topbar-controls hud-interactive">
            {shot === null && <button ref={cameraButton} type="button" className="btn btn-cream btn-icon"
              disabled={loading} aria-label="Photo mode" title="Photo mode"
              onClick={() => { setToast(null); setShot(0); }}>
              <Camera size={18} />
            </button>}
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

        <div ref={view} className="scene-space" />
        {shot === null ? <footer className="village-bottom">
          <div
            className={`cozy-panel house-focus-card hud-interactive ${nightClass}`}
            data-testid="focused-house-card"
          >
            <div className="house-focus-header">
              <div>
                <h2 className="house-title" aria-live="polite" data-testid="focused-house-title">
                  {focusedHouse.title}
                </h2>
                <div className="house-meta">
                  {focusedHouse.creatorsLabel
                    ? `Built by ${focusedHouse.creatorsLabel}`
                    : 'Community Gingerbread House'}{' '}
                  / {offset + focusedIndex + 1}{more ? ' / More ahead' : ' of ' + (offset + houses.length)}
                  {focusedHouse.isSeededSample ? ' / Sample' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-cream btn-icon"
                  data-testid="prev-house-btn"
                  disabled={loading || !canBack}
                  onClick={() => move(-1)}
                  aria-label="Previous House"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-cream btn-icon"
                  data-testid="next-house-btn"
                  disabled={loading || !canNext}
                  onClick={() => move(1)}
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
                disabled={reacting}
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
                disabled={reacting}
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
            <a href="/village?plans" className="btn btn-cream">House plans</a>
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
        </footer> : <footer className="lens-actions hud-interactive">
          <div>
            <button type="button" aria-label="Previous view" onClick={() => changeView(-1)}><ChevronLeft /></button>
            <span aria-live="polite">{views[shot]}</span>
            <button type="button" aria-label="Next view" onClick={() => changeView(1)}><ChevronRight /></button>
          </div>
          <button type="button" className="btn btn-amber" onClick={() => {
            try {
              if (!shutter.current) throw new Error('Camera is starting');
              shutter.current();
              cozyAudio.playRotateTick();
            } catch {
              showToast('Could not save this view. Try again.');
            }
          }}><Camera size={18} />Save photo</button>
        </footer>}
      </div>

      {showStartModal && (
        <StartHouseModal
          onClose={() => setShowStartModal(false)}
          onCreate={onCreate}
        />
      )}
    </div>
  );
}
