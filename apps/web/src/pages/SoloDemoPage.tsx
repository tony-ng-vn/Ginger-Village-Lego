import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPlotCommand,
  createSoloDemoState,
  projectPlotForBuilder,
  switchSoloDemoKit,
  type BuilderSlot,
  type PlotCommand,
  type SoloDemoSession,
} from '@gingerbread/domain';
import { createPlot, saveBuilderSlot } from '../lib/api';
import { blobToDataUrl } from '../lib/photoCompression';
import { PlotWorkspace } from '../components/PlotWorkspace';
import { StartHouseModal } from '../components/StartHouseModal';
import type { JuiceBurst } from '../three/BakingJuice';

interface SoloDemoPageProps {
  isNight: boolean;
  onToggleNight: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onNavigateVillage: () => void;
  onNavigatePlot: (pairKey: string, freshlyCreated?: boolean) => void;
}

/**
 * 100% client-side isolated Solo Demo (ADR 0003).
 * Uses createSoloDemoState() + applyPlotCommand() directly from @gingerbread/domain.
 * Makes ZERO network calls to private Plot APIs and cannot publish to the Village.
 */
export function SoloDemoPage({
  isNight,
  onToggleNight,
  isMuted,
  onToggleMute,
  onNavigateVillage,
  onNavigatePlot,
}: SoloDemoPageProps) {
  const [session, setSession] = useState<SoloDemoSession>(() => createSoloDemoState());
  const [showStartRealModal, setShowStartRealModal] = useState(false);
  const [justPlacedMap, setJustPlacedMap] = useState<Record<string, number>>({});
  const [bursts, setBursts] = useState<JuiceBurst[]>([]);

  // In-memory local data URLs for optional Solo Demo Surprise photos (zero upload calls!)
  const localPhotoMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    document.title = 'Solo Demo — Gingerbread Village';
  }, []);

  const addBurst = useCallback((burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => {
    const id = `sb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [...prev, { ...burst, id, createdAt: performance.now() }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1400);
  }, []);

  const projectedPlot = useMemo(
    () => projectPlotForBuilder(session.plot, session.activeKit),
    [session.plot, session.activeKit],
  );

  const handleSwitchKit = useCallback((slot: BuilderSlot) => {
    setSession((prev) => switchSoloDemoKit(prev, slot));
  }, []);

  const handleExecuteCommand = useCallback(
    async (command: PlotCommand): Promise<{ ok: boolean; errorMessage?: string }> => {
      let outcome: { ok: boolean; errorMessage?: string } = { ok: false };
      setSession((prev) => {
        const res = applyPlotCommand(prev.plot, command);
        if (!res.ok) {
          outcome = { ok: false, errorMessage: res.error.message };
          return prev;
        }
        outcome = { ok: true };
        for (const ev of res.value.emittedEvents) {
          if (ev.kind === 'brick_placed') {
            const now = performance.now();
            setJustPlacedMap((m) => ({ ...m, [ev.brick.brickId]: now }));
            setTimeout(() => {
              setJustPlacedMap((m) => {
                const copy = { ...m };
                delete copy[ev.brick.brickId];
                return copy;
              });
            }, 500);
          }
        }
        return {
          ...prev,
          plot: res.value.state,
        };
      });
      return outcome;
    },
    [],
  );

  const handleLocalPhoto = useCallback(async (blob: Blob): Promise<string> => {
    const dataUrl = await blobToDataUrl(blob);
    const key = `solo-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    localPhotoMapRef.current.set(key, dataUrl);
    return key;
  }, []);

  const handleLoadLocalPhoto = useCallback(
    async (surpriseId: string): Promise<string | null> => {
      const surprise = session.plot.surprises.find((s) => s.surpriseId === surpriseId);
      if (!surprise?.photoObjectKey) return null;
      return localPhotoMapRef.current.get(surprise.photoObjectKey) ?? null;
    },
    [session.plot.surprises],
  );

  const handleStartRealHouse = async (nickname: string, title?: string) => {
    const created = await createPlot(nickname, title);
    saveBuilderSlot(created.plot.plotId, 'A');
    setShowStartRealModal(false);
    onNavigatePlot(created.pairKey, true);
  };

  return (
    <>
      <PlotWorkspace
        plot={projectedPlot}
        displayedBricks={projectedPlot.placedBricks}
        isNight={isNight}
        onToggleNight={onToggleNight}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        isSoloDemo={true}
        onSwitchSoloKit={handleSwitchKit}
        onExecuteCommand={handleExecuteCommand}
        onUploadPhoto={handleLocalPhoto}
        onLoadPhotoUrl={handleLoadLocalPhoto}
        onNavigateVillage={onNavigateVillage}
        onStartRealHouse={() => setShowStartRealModal(true)}
        justPlacedMap={justPlacedMap}
        bursts={bursts}
        onTriggerBurst={addBurst}
      />

      {showStartRealModal && (
        <StartHouseModal
          onClose={() => setShowStartRealModal(false)}
          onCreate={handleStartRealHouse}
        />
      )}
    </>
  );
}
