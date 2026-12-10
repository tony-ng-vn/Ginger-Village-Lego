import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Gift,
  Globe,
  Link2,
  MapPin,
  Moon,
  Palette,
  RotateCw,
  SkipForward,
  Smile,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  RotateCcw,
} from 'lucide-react';
import {
  BRICK_CATALOG,
  BRICK_CATALOG_BY_KIND,
  EMOTE_KINDS,
  STAGE_METADATA,
  SURPRISE_ANCHORS_BY_ID,
  cellKey,
  getAvailableSurpriseAnchors,
  getRemainingKitBrickCounts,
  getRemainingTargetsForKit,
  isRotationEquivalent,
  normalizeRotation,
  type BlueprintTarget,
  type BrickKind,
  type BuilderCursorState,
  type BuilderPlotView,
  type BuilderSlot,
  type EmoteKind,
  type GridCoord,
  type PlacedBrick,
  type PlotCommand,
  type ProjectedSurprise,
  type RotationDeg,
  type SurpriseAnchor,
} from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';
import { PlotScene, type WorkspaceToolMode } from '../three/PlotScene';
import { gridToWorldCenter, studToWorldCenter } from '../three/coords';
import type { JuiceBurst } from '../three/BakingJuice';
import type { ActiveFloatingEmote, ActiveSpotPing } from '../three/PartnerPresence';
import {
  KeepsakeViewModal,
  SurpriseComposerModal,
  type SurpriseComposerSubmitPayload,
} from './SurpriseModals';

const EMOTE_ICONS: Record<EmoteKind, string> = {
  wave: '👋',
  sparkle: '✨',
  cheer: '🎉',
  heart: '❤️',
  cocoa: '☕',
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

export interface PlotWorkspaceProps {
  plot: BuilderPlotView;
  displayedBricks: readonly PlacedBrick[];
  isNight: boolean;
  onToggleNight: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isSoloDemo: boolean;
  onSwitchSoloKit?: (slot: BuilderSlot) => void;
  partnerOnline?: boolean;
  partnerCursor?: BuilderCursorState | null;
  activePings?: readonly ActiveSpotPing[];
  activeEmotes?: readonly ActiveFloatingEmote[];
  isReplaying?: boolean;
  replayStepIndex?: number;
  replayTotalSteps?: number;
  canRewatchReplay?: boolean;
  onSkipReplay?: () => void;
  onRewatchReplay?: () => void;
  showSaveLinkBanner?: boolean;
  onDismissSaveLinkBanner?: () => void;
  onOpenShareModal?: () => void;
  onExecuteCommand: (command: PlotCommand) => Promise<{ ok: boolean; errorMessage?: string }>;
  onUploadPhoto?: (blob: Blob) => Promise<string>;
  onLoadPhotoUrl?: (surpriseId: string) => Promise<string | null>;
  onTogglePublish?: (nextPublished: boolean) => Promise<void>;
  onSendSpotPing?: (grid: GridCoord, targetId: string | null) => void;
  onSendEmote?: (emote: EmoteKind) => void;
  onCursorMove?: (
    brickKind: BrickKind | null,
    grid: GridCoord | null,
    rotation: RotationDeg,
    targetId: string | null,
  ) => void;
  onNavigateVillage: () => void;
  onStartRealHouse?: () => void;
  justPlacedMap: Readonly<Record<string, number>>;
  bursts: readonly JuiceBurst[];
  onTriggerBurst: (burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => void;
}

export function PlotWorkspace({
  plot,
  displayedBricks,
  isNight,
  onToggleNight,
  isMuted,
  onToggleMute,
  isSoloDemo,
  onSwitchSoloKit,
  partnerOnline = false,
  partnerCursor = null,
  activePings = [],
  activeEmotes = [],
  isReplaying = false,
  replayStepIndex = 0,
  replayTotalSteps = 0,
  canRewatchReplay = false,
  onSkipReplay,
  onRewatchReplay,
  showSaveLinkBanner = false,
  onDismissSaveLinkBanner,
  onOpenShareModal,
  onExecuteCommand,
  onUploadPhoto,
  onLoadPhotoUrl,
  onTogglePublish,
  onSendSpotPing,
  onSendEmote,
  onCursorMove,
  onNavigateVillage,
  onStartRealHouse,
  justPlacedMap,
  bursts,
  onTriggerBurst,
}: PlotWorkspaceProps) {
  const [toolMode, setToolMode] = useState<WorkspaceToolMode>('build');
  const [roofLifted, setRoofLifted] = useState(false);
  const [selectedBrickKind, setSelectedBrickKind] = useState<BrickKind | null>(null);
  const [selectedRotation, setSelectedRotation] = useState<RotationDeg>(0);
  const [selectedColorVariant, setSelectedColorVariant] = useState<string>('classic_gingerbread');
  const [trayExpanded, setTrayExpanded] = useState(true);
  const [showEmoteWheel, setShowEmoteWheel] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [composerAnchor, setComposerAnchor] = useState<SurpriseAnchor | null>(null);
  const [editingSurprise, setEditingSurprise] = useState<ProjectedSurprise | null>(null);
  const [viewingSurprise, setViewingSurprise] = useState<ProjectedSurprise | null>(null);
  const [publishingBusy, setPublishingBusy] = useState(false);
  const [showFinaleBanner, setShowFinaleBanner] = useState(plot.lightsOnFinaleTriggered);

  const prevLightsOnRef = useRef(plot.lightsOnFinaleTriggered);
  const prevStageRef = useRef(plot.stage);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Trigger celebratory Stage complete & Lights On Cozy Night finale cues
  useEffect(() => {
    if (plot.lightsOnFinaleTriggered && !prevLightsOnRef.current) {
      setShowFinaleBanner(true);
      if (!isNight) {
        onToggleNight();
      }
      cozyAudio.playLightsOnFinale();
      onTriggerBurst({ kind: 'sparkle', position: [0, 5.2, 2] });
      onTriggerBurst({ kind: 'sparkle', position: [-3.5, 4.5, 4] });
      onTriggerBurst({ kind: 'sparkle', position: [3.5, 4.5, 4] });
      showToast('Lights On! Cozy Night finale & Free Remix unlocked!');
    } else if (plot.stage > prevStageRef.current) {
      cozyAudio.playStageComplete();
      onTriggerBurst({ kind: 'sparkle', position: [0, 4.2, 0] });
      showToast(`Stage ${plot.stage} unlocked: ${STAGE_METADATA[plot.stage].shortTitle}!`);
    }
    prevLightsOnRef.current = plot.lightsOnFinaleTriggered;
    prevStageRef.current = plot.stage;
  }, [plot.lightsOnFinaleTriggered, plot.stage, isNight, onToggleNight, onTriggerBurst, showToast]);

  // Remaining guided targets & Brick counts for the active Builder's Kit
  const remainingOwnTargets = useMemo(() => {
    if (plot.mode !== 'guided') return [];
    return getRemainingTargetsForKit(plot.placedBricks, plot.stage, plot.viewerSlot);
  }, [plot.mode, plot.placedBricks, plot.stage, plot.viewerSlot]);

  const remainingKitCounts = useMemo(() => {
    if (plot.mode !== 'guided') return {};
    return getRemainingKitBrickCounts(plot.placedBricks, plot.stage, plot.viewerSlot);
  }, [plot.mode, plot.placedBricks, plot.stage, plot.viewerSlot]);

  const kitBrickKinds = useMemo<BrickKind[]>(() => {
    if (plot.mode === 'free_remix') {
      return BRICK_CATALOG.map((b) => b.brickKind);
    }
    return Object.keys(remainingKitCounts) as BrickKind[];
  }, [plot.mode, remainingKitCounts]);

  // Keep a valid BrickKind selected automatically
  useEffect(() => {
    if (kitBrickKinds.length === 0) {
      setSelectedBrickKind(null);
      return;
    }
    if (!selectedBrickKind || !kitBrickKinds.includes(selectedBrickKind)) {
      const nextKind = kitBrickKinds[0]!;
      setSelectedBrickKind(nextKind);
      setSelectedColorVariant(BRICK_CATALOG_BY_KIND[nextKind].defaultColorVariant);
    }
  }, [kitBrickKinds, selectedBrickKind]);

  // Update color variant default when switching brick kind
  const handleSelectBrickKind = useCallback((kind: BrickKind) => {
    setSelectedBrickKind(kind);
    setSelectedColorVariant(BRICK_CATALOG_BY_KIND[kind].defaultColorVariant);
    if (toolMode !== 'build' && toolMode !== 'recolor') {
      setToolMode('build');
    }
  }, [toolMode]);

  const handleRotate = useCallback(() => {
    setSelectedRotation((prev) => normalizeRotation(prev + 90));
    cozyAudio.playRotateTick();
  }, []);

  const handleToggleRoof = useCallback(() => {
    setRoofLifted((prev) => !prev);
  }, []);

  // Keyboard shortcuts: R / Space (rotate), L (Lift-off Roof), N (Day/Night), M (mute), Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (composerAnchor || viewingSurprise) return;

      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        e.preventDefault();
        handleRotate();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleToggleRoof();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        onToggleNight();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        onToggleMute();
      } else if (e.key === 'Escape') {
        setToolMode('build');
        setShowEmoteWheel(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerAnchor, viewingSurprise, handleRotate, handleToggleRoof, onToggleNight, onToggleMute]);

  // Next matching guided target for active BrickKind (fallback to first remaining target to avoid 1-frame flicker)
  const activeGuidedTarget = useMemo<BlueprintTarget | null>(() => {
    if (plot.mode !== 'guided' || remainingOwnTargets.length === 0) return null;
    if (selectedBrickKind) {
      const exact = remainingOwnTargets.find((t) => t.brickKind === selectedBrickKind);
      if (exact) return exact;
    }
    return remainingOwnTargets[0] ?? null;
  }, [plot.mode, remainingOwnTargets, selectedBrickKind]);

  const activeTargetRotationMatches = useMemo(() => {
    if (!activeGuidedTarget) return false;
    return isRotationEquivalent(
      selectedRotation,
      activeGuidedTarget.requiredRotation,
      activeGuidedTarget.rotationSymmetry,
    );
  }, [activeGuidedTarget, selectedRotation]);

  // Interior Surprise waiting cue on Lift-off Roof button
  const hasRoof = useMemo(
    () => displayedBricks.some((b) => b.layer === 'roof'),
    [displayedBricks],
  );
  const hasWaitingInteriorSurprise = useMemo(
    () =>
      plot.surprises.some(
        (s) => s.layer === 'interior' && (s.canUnwrap || s.isSealed),
      ),
    [plot.surprises],
  );
  const pulseRoofButton = hasRoof && !roofLifted && hasWaitingInteriorSurprise;

  const partnerSlot: BuilderSlot = plot.viewerSlot === 'A' ? 'B' : 'A';
  const partnerName =
    plot.builders[partnerSlot]?.nickname ??
    (isSoloDemo ? 'Guildmas Elf' : `Kit ${partnerSlot}`);
  const myName = plot.builders[plot.viewerSlot]?.nickname ?? `Kit ${plot.viewerSlot}`;

  // Place a guided blueprint target
  const handlePlaceGuidedTarget = useCallback(
    async (target: BlueprintTarget) => {
      if (isReplaying) return;
      if (selectedBrickKind !== target.brickKind) {
        handleSelectBrickKind(target.brickKind);
        showToast(`Selected ${BRICK_CATALOG_BY_KIND[target.brickKind].label} — tap again to snap!`);
        return;
      }
      if (!isRotationEquivalent(selectedRotation, target.requiredRotation, target.rotationSymmetry)) {
        cozyAudio.playRotateTick();
        showToast('Press R or tap Rotate to match the blueprint outline!');
        return;
      }

      const brickId = makeId('brk');
      const res = await onExecuteCommand({
        type: 'place_brick',
        brickId,
        actorSlot: plot.viewerSlot,
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: selectedRotation,
        colorVariant: target.defaultColorVariant,
        layer: target.layer,
        now: new Date().toISOString(),
      });

      if (res.ok) {
        cozyAudio.playBrickSnap();
        const def = BRICK_CATALOG_BY_KIND[target.brickKind];
        onTriggerBurst({
          kind: 'snap',
          position: gridToWorldCenter(target.grid, def.footprint, selectedRotation),
        });
      } else if (res.errorMessage) {
        showToast(res.errorMessage);
      }
    },
    [
      isReplaying,
      selectedBrickKind,
      selectedRotation,
      handleSelectBrickKind,
      onExecuteCommand,
      plot.viewerSlot,
      onTriggerBurst,
      showToast,
    ],
  );

  // Place a Free Remix Brick on the Plot grid
  const handlePlaceFreeRemixBrick = useCallback(
    async (grid: GridCoord) => {
      if (isReplaying || !selectedBrickKind) return;
      const def = BRICK_CATALOG_BY_KIND[selectedBrickKind];
      const brickId = makeId('remix');
      const res = await onExecuteCommand({
        type: 'place_brick',
        brickId,
        actorSlot: plot.viewerSlot,
        brickKind: selectedBrickKind,
        targetId: null,
        grid,
        rotation: selectedRotation,
        colorVariant: selectedColorVariant,
        layer: def.defaultLayer,
        now: new Date().toISOString(),
      });
      if (res.ok) {
        cozyAudio.playBrickSnap();
        onTriggerBurst({
          kind: 'snap',
          position: gridToWorldCenter(grid, def.footprint, selectedRotation),
        });
      } else if (res.errorMessage) {
        showToast(res.errorMessage);
      }
    },
    [
      isReplaying,
      selectedBrickKind,
      selectedRotation,
      selectedColorVariant,
      onExecuteCommand,
      plot.viewerSlot,
      onTriggerBurst,
      showToast,
    ],
  );

  const handleRemoveBrick = useCallback(
    async (brick: PlacedBrick) => {
      const res = await onExecuteCommand({
        type: 'remove_brick',
        brickId: brick.brickId,
        actorSlot: plot.viewerSlot,
        now: new Date().toISOString(),
      });
      if (res.ok) {
        cozyAudio.playBrickRemove();
        showToast('Brick removed cleanly.');
      } else if (res.errorMessage) {
        showToast(res.errorMessage);
      }
    },
    [onExecuteCommand, plot.viewerSlot, showToast],
  );

  const handleRecolorBrick = useCallback(
    async (brick: PlacedBrick) => {
      const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
      const nextColor =
        def.colorVariants.some((c) => c.key === selectedColorVariant)
          ? selectedColorVariant
          : def.colorVariants[
              (def.colorVariants.findIndex((c) => c.key === brick.colorVariant) + 1) %
                def.colorVariants.length
            ]!.key;

      const res = await onExecuteCommand({
        type: 'recolor_brick',
        brickId: brick.brickId,
        actorSlot: plot.viewerSlot,
        colorVariant: nextColor,
        now: new Date().toISOString(),
      });
      if (res.ok) {
        cozyAudio.playRotateTick();
        onTriggerBurst({
          kind: 'sparkle',
          position: gridToWorldCenter(brick.grid, def.footprint, brick.rotation),
        });
      } else if (res.errorMessage) {
        showToast(res.errorMessage);
      }
    },
    [selectedColorVariant, onExecuteCommand, plot.viewerSlot, onTriggerBurst, showToast],
  );

  // Select / Unwrap / Edit Surprise
  const handleSelectSurprise = useCallback(
    async (surprise: ProjectedSurprise) => {
      if (surprise.layer === 'interior' && hasRoof && !roofLifted) {
        setRoofLifted(true);
        showToast('Lifted the roof to peek inside!');
      }

      if (surprise.isSealed && surprise.authorSlot !== plot.viewerSlot) {
        cozyAudio.playRotateTick();
        showToast('Sealed until Lights On at the end of Stage 4!');
        return;
      }

      if (surprise.canUnwrap) {
        const res = await onExecuteCommand({
          type: 'unwrap_surprise',
          surpriseId: surprise.surpriseId,
          actorSlot: plot.viewerSlot,
          now: new Date().toISOString(),
        });
        if (res.ok) {
          cozyAudio.playUnwrapSparkle();
          onTriggerBurst({ kind: 'sparkle', position: studToWorldCenter(surprise.grid) });
          // Find newly projected surprise on next render via callback or open modal when updated
          setViewingSurprise({
            ...surprise,
            isWrapped: false,
            canUnwrap: false,
            unwrappedAt: new Date().toISOString(),
          });
        } else if (res.errorMessage) {
          showToast(res.errorMessage);
        }
        return;
      }

      if (surprise.canEdit) {
        const anchor = surprise.anchorId ? SURPRISE_ANCHORS_BY_ID[surprise.anchorId] : null;
        if (anchor) {
          setEditingSurprise(surprise);
          setComposerAnchor(anchor);
          return;
        }
      }

      // Already unwrapped or authored without anchor: open keepsake view
      setViewingSurprise(surprise);
    },
    [hasRoof, roofLifted, plot.viewerSlot, onExecuteCommand, onTriggerBurst, showToast],
  );

  // Keep viewingSurprise synced with latest projected payload (e.g. after unwrap returns note & photo!)
  useEffect(() => {
    if (!viewingSurprise) return;
    const fresh = plot.surprises.find((s) => s.surpriseId === viewingSurprise.surpriseId);
    if (
      fresh &&
      (fresh.note !== viewingSurprise.note ||
        fresh.photoObjectKey !== viewingSurprise.photoObjectKey)
    ) {
      setViewingSurprise(fresh);
    }
  }, [plot.surprises, viewingSurprise]);

  // Available unoccupied Surprise anchors for quick-pick
  const unoccupiedAnchors = useMemo(() => {
    const occupied = new Set<string>();
    for (const s of plot.surprises) {
      if (s.anchorId) occupied.add(s.anchorId);
      occupied.add(cellKey(s.grid.x, s.grid.y, s.grid.z));
    }
    return getAvailableSurpriseAnchors(plot.stage, plot.mode).filter(
      (a) => !occupied.has(a.anchorId) && !occupied.has(cellKey(a.grid.x, a.grid.y, a.grid.z)),
    );
  }, [plot.surprises, plot.stage, plot.mode]);

  const handleSurpriseSubmit = async (payload: SurpriseComposerSubmitPayload) => {
    let photoObjectKey: string | null | undefined = editingSurprise?.photoObjectKey ?? null;
    if (payload.compressedPhotoBlob && onUploadPhoto) {
      photoObjectKey = await onUploadPhoto(payload.compressedPhotoBlob);
    }

    if (editingSurprise) {
      const res = await onExecuteCommand({
        type: 'update_surprise',
        surpriseId: editingSurprise.surpriseId,
        actorSlot: plot.viewerSlot,
        vessel: payload.vessel,
        note: payload.note,
        photoObjectKey,
        sealedUntilLightsOn: payload.sealedUntilLightsOn,
        now: new Date().toISOString(),
      });
      if (!res.ok) throw new Error(res.errorMessage ?? 'Could not update Surprise.');
      showToast('Wrapped Surprise updated!');
    } else {
      const surpriseId = makeId('surp');
      const res = await onExecuteCommand({
        type: 'place_surprise',
        surpriseId,
        actorSlot: plot.viewerSlot,
        vessel: payload.vessel,
        anchorId: payload.anchorId,
        note: payload.note,
        photoObjectKey,
        sealedUntilLightsOn: payload.sealedUntilLightsOn,
        now: new Date().toISOString(),
      });
      if (!res.ok) throw new Error(res.errorMessage ?? 'Could not place Surprise.');
      cozyAudio.playUnwrapSparkle();
      const anchor = SURPRISE_ANCHORS_BY_ID[payload.anchorId];
      if (anchor) {
        onTriggerBurst({ kind: 'sparkle', position: studToWorldCenter(anchor.grid) });
      }
      showToast('Surprise wrapped and tucked away!');
    }

    setEditingSurprise(null);
    setComposerAnchor(null);
    setToolMode('build');
  };

  const handleDeleteSurprise = async (surpriseId: string) => {
    const res = await onExecuteCommand({
      type: 'delete_surprise',
      surpriseId,
      actorSlot: plot.viewerSlot,
      now: new Date().toISOString(),
    });
    if (!res.ok) throw new Error(res.errorMessage ?? 'Could not remove Surprise.');
    showToast('Wrapped Surprise removed.');
    setEditingSurprise(null);
    setComposerAnchor(null);
  };

  const stageMeta = STAGE_METADATA[plot.stage];
  const progress = plot.stageProgress;
  const myHalfDone =
    plot.mode === 'guided' &&
    (plot.viewerSlot === 'A' ? progress.kitA.remaining === 0 : progress.kitB.remaining === 0);

  const activeBrickDef = selectedBrickKind ? BRICK_CATALOG_BY_KIND[selectedBrickKind] : null;
  const nightClass = isNight ? 'night-theme' : '';

  return (
    <div className="app-shell" data-testid={isSoloDemo ? 'solo-demo-workspace' : 'plot-workspace'}>
      {/* 3D Plot Canvas */}
      <div className="canvas-layer">
        <CanvasErrorBoundary fallbackTitle="Plot 3D Diorama Unavailable">
          <PlotScene
            stage={plot.stage}
            mode={plot.mode}
            viewerSlot={plot.viewerSlot}
            placedBricks={displayedBricks}
            surprises={plot.surprises}
            selectedBrickKind={selectedBrickKind}
            selectedRotation={selectedRotation}
            selectedColorVariant={selectedColorVariant}
            toolMode={toolMode}
            isNight={isNight}
            roofLifted={roofLifted}
            isReplaying={isReplaying}
            justPlacedMap={justPlacedMap}
            bursts={bursts}
            partnerCursor={partnerCursor}
            partnerName={partnerName}
            activePings={activePings}
            activeEmotes={activeEmotes}
            selectedSurpriseAnchorId={composerAnchor?.anchorId ?? null}
            onPlaceGuidedTarget={handlePlaceGuidedTarget}
            onPlaceFreeRemixBrick={handlePlaceFreeRemixBrick}
            onRemoveBrick={handleRemoveBrick}
            onRecolorBrick={handleRecolorBrick}
            onSelectSurprise={handleSelectSurprise}
            onSelectSurpriseAnchor={(anchor) => {
              setEditingSurprise(null);
              setComposerAnchor(anchor);
            }}
            onDropSpotPing={(grid, targetId) => {
              onSendSpotPing?.(grid, targetId);
              cozyAudio.playSpotPing();
              showToast('Dropped a candy-cane Spot Ping!');
              setToolMode('build');
            }}
            onCursorMove={(grid, targetId) => {
              onCursorMove?.(selectedBrickKind, grid, selectedRotation, targetId);
            }}
            onWrongRotationAttempt={() => {
              cozyAudio.playRotateTick();
              showToast('Wrong angle! Press R or tap Rotate to match the blueprint.');
            }}
          />
        </CanvasErrorBoundary>
      </div>

      {/* Floating Toast Notification */}
      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast-pill">{toast}</div>
        </div>
      )}

      {/* Responsive HUD Overlay */}
      <div className="hud-layer">
        <div>
          {/* Top HUD Row */}
          <div className="plot-top-row">
            {/* Stage & Dual-Half Progress Card */}
            <div className={`cozy-panel stage-card hud-interactive ${nightClass}`}>
              <div className="stage-header-line">
                <button
                  type="button"
                  className="btn btn-cream btn-icon"
                  style={{ minHeight: 34, minWidth: 34, padding: 6 }}
                  onClick={onNavigateVillage}
                  title="Back to Village"
                  aria-label="Back to Village"
                >
                  <ArrowLeft size={16} />
                </button>
                <strong style={{ fontSize: '0.98rem' }}>{plot.title}</strong>
                <span
                  className={`stage-pill ${plot.mode === 'free_remix' ? 'remix' : ''}`}
                  data-testid="stage-badge"
                >
                  {plot.mode === 'free_remix'
                    ? 'Free Remix'
                    : `Stage ${plot.stage} · ${stageMeta.shortTitle}`}
                </span>
              </div>

              {plot.mode === 'guided' ? (
                <div className="kit-progress-row">
                  <span
                    className={`kit-badge ${plot.viewerSlot === 'A' ? 'mine' : ''} ${
                      progress.kitA.remaining === 0 ? 'done' : ''
                    }`}
                    data-testid="kit-a-progress"
                  >
                    {progress.kitA.remaining === 0 && <Check size={13} />}
                    Kit A ({plot.builders.A?.nickname ?? 'Waiting'}): {progress.kitA.placed}/
                    {progress.kitA.total}
                  </span>
                  <span
                    className={`kit-badge ${plot.viewerSlot === 'B' ? 'mine' : ''} ${
                      progress.kitB.remaining === 0 ? 'done' : ''
                    }`}
                    data-testid="kit-b-progress"
                  >
                    {progress.kitB.remaining === 0 && <Check size={13} />}
                    Kit B ({plot.builders.B?.nickname ?? 'Unclaimed'}): {progress.kitB.placed}/
                    {progress.kitB.total}
                  </span>
                  {!isSoloDemo && (
                    <span className="kit-badge" title="Partner presence">
                      <span className={`online-dot ${partnerOnline ? 'online' : ''}`} />
                      {partnerOnline ? `${partnerName} live` : `${partnerName} away`}
                    </span>
                  )}
                </div>
              ) : (
                <div className="kit-progress-row">
                  <span className="kit-badge done">
                    <Sparkles size={13} /> All 4 Stages Complete · Free Remix Unlocked
                  </span>
                  {!isSoloDemo && (
                    <span className="kit-badge">
                      <span className={`online-dot ${partnerOnline ? 'online' : ''}`} />
                      {partnerOnline ? `${partnerName} live` : `${partnerName} away`}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Top-right Quick Controls */}
            <div className="topbar-controls hud-interactive">
              {/* Isolated Solo Demo Kit A / Kit B Switcher */}
              {isSoloDemo && onSwitchSoloKit && (
                <div
                  className={`cozy-panel kit-switcher ${nightClass}`}
                  data-testid="kit-switcher"
                  role="group"
                  aria-label="Solo Demo Kit Switcher"
                >
                  <button
                    type="button"
                    data-testid="kit-switch-a"
                    className={plot.viewerSlot === 'A' ? 'active' : ''}
                    onClick={() => onSwitchSoloKit('A')}
                  >
                    Kit A
                  </button>
                  <button
                    type="button"
                    data-testid="kit-switch-b"
                    className={plot.viewerSlot === 'B' ? 'active' : ''}
                    onClick={() => onSwitchSoloKit('B')}
                  >
                    Kit B
                  </button>
                </div>
              )}

              {/* One-tap Lift-off Roof */}
              <button
                type="button"
                className={`btn ${roofLifted ? 'btn-amber' : 'btn-cream'} ${
                  pulseRoofButton ? 'btn-pulse' : ''
                }`}
                data-testid="lift-roof-toggle"
                onClick={handleToggleRoof}
                title="Lift-off Roof (L)"
              >
                {roofLifted ? <EyeOff size={16} /> : <Eye size={16} />}
                <span>
                  {pulseRoofButton
                    ? 'Peek inside!'
                    : roofLifted
                      ? 'Lower Roof'
                      : 'Lift-off Roof'}
                </span>
              </button>

              {/* Day / Cozy Night Toggle */}
              <button
                type="button"
                className={`btn ${isNight ? 'btn-amber' : 'btn-cream'}`}
                data-testid="day-night-toggle"
                onClick={onToggleNight}
                title="Toggle Day / Cozy Night (N)"
              >
                {isNight ? <Sun size={16} /> : <Moon size={16} />}
                <span>{isNight ? 'Day' : 'Cozy Night'}</span>
              </button>

              {/* Sound Toggle */}
              <button
                type="button"
                className="btn btn-cream btn-icon"
                data-testid="audio-toggle"
                onClick={onToggleMute}
                title="Toggle Winter Music-Box & SFX (M)"
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              >
                {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>

              {/* Pair Link Share Button (real Plots only) */}
              {!isSoloDemo && onOpenShareModal && (
                <button
                  type="button"
                  className="btn btn-cream"
                  data-testid="share-pair-link-btn"
                  onClick={onOpenShareModal}
                >
                  <Link2 size={16} />
                  <span>Pair Link</span>
                </button>
              )}

              {/* Display in Village Toggle (real Plots only, especially prominent after Stage 4) */}
              {!isSoloDemo && onTogglePublish && (
                <button
                  type="button"
                  className={`btn ${plot.isPublished ? 'btn-holly' : 'btn-cream'}`}
                  data-testid="publish-village-toggle"
                  disabled={publishingBusy}
                  onClick={async () => {
                    setPublishingBusy(true);
                    try {
                      await onTogglePublish(!plot.isPublished);
                      showToast(
                        !plot.isPublished
                          ? 'House displayed in the Village! Surprises stay strictly private.'
                          : 'House returned to private Plot only.',
                      );
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Could not update Village visibility.');
                    } finally {
                      setPublishingBusy(false);
                    }
                  }}
                >
                  <Globe size={16} />
                  <span>{plot.isPublished ? 'In Village' : 'Display in Village'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Center Contextual Banners: Save Pair Link, Async Replay, Lights On Finale */}
          <div className="center-banners">
            {showSaveLinkBanner && !isSoloDemo && onOpenShareModal && (
              <div className={`cozy-panel cozy-banner hud-interactive ${nightClass}`}>
                <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                  Save your Pair Link & send it to your partner so they can claim Kit B!
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: 34, padding: '4px 10px' }}
                    onClick={onOpenShareModal}
                  >
                    <Link2 size={14} /> Copy Link
                  </button>
                  {onDismissSaveLinkBanner && (
                    <button
                      type="button"
                      className="btn btn-cream"
                      style={{ minHeight: 34, padding: '4px 10px' }}
                      onClick={onDismissSaveLinkBanner}
                    >
                      Got it
                    </button>
                  )}
                </div>
              </div>
            )}

            {(isReplaying || canRewatchReplay) && (
              <div
                className="cozy-panel cozy-banner replay hud-interactive"
                data-testid="replay-banner"
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                  {isReplaying
                    ? `While you were away... ${partnerName} placed Bricks (${replayStepIndex}/${replayTotalSteps})`
                    : `Caught up on ${partnerName}'s recent Bricks!`}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {isReplaying && onSkipReplay && (
                    <button
                      type="button"
                      className="btn btn-cream"
                      data-testid="replay-skip-btn"
                      style={{ minHeight: 34, padding: '4px 10px' }}
                      onClick={onSkipReplay}
                    >
                      <SkipForward size={14} /> Skip Replay
                    </button>
                  )}
                  {!isReplaying && canRewatchReplay && onRewatchReplay && (
                    <button
                      type="button"
                      className="btn btn-cream"
                      data-testid="replay-rewatch-btn"
                      style={{ minHeight: 34, padding: '4px 10px' }}
                      onClick={onRewatchReplay}
                    >
                      <RotateCcw size={14} /> Re-watch Replay
                    </button>
                  )}
                </div>
              </div>
            )}

            {showFinaleBanner && plot.lightsOnFinaleTriggered && (
              <div
                className="cozy-panel cozy-banner finale hud-interactive"
                data-testid="lights-on-finale-banner"
              >
                <div style={{ flex: '1 1 320px' }}>
                  <strong style={{ fontSize: '0.96rem' }}>
                    Lights On! Your Gingerbread House is glowing in Cozy Night!
                  </strong>
                  <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                    Free Remix is unlocked and sealed Surprises are ready to unwrap.
                    {!isSoloDemo && ' Surprises stay strictly private even when displayed in the Village.'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {isSoloDemo && onStartRealHouse ? (
                    <button
                      type="button"
                      className="btn btn-amber"
                      data-testid="solo-start-real-house-btn"
                      onClick={onStartRealHouse}
                    >
                      <Sparkles size={15} /> Start a Real House with a Partner
                    </button>
                  ) : (
                    !plot.isPublished &&
                    onTogglePublish && (
                      <button
                        type="button"
                        className="btn btn-amber"
                        onClick={() => onTogglePublish(true)}
                      >
                        <Globe size={15} /> Display in Village
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className="btn btn-cream"
                    style={{ minHeight: 34, padding: '4px 10px' }}
                    onClick={() => setShowFinaleBanner(false)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Middle Floating Side Tools */}
        <div className="workspace-mid">
          <div className="side-tools hud-interactive">
            <button
              type="button"
              className={`btn ${toolMode === 'surprise' ? 'btn-amber' : 'btn-cream'}`}
              data-testid="surprise-btn"
              onClick={() => {
                setToolMode((m) => (m === 'surprise' ? 'build' : 'surprise'));
              }}
            >
              <Gift size={16} />
              <span>{toolMode === 'surprise' ? 'Done Hiding' : 'Hide a Surprise'}</span>
            </button>

            {plot.surprises.length > 0 && (
              <div className={`cozy-panel ${nightClass}`} style={{ padding: 8, maxWidth: 210 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, marginBottom: 4 }}>
                  Surprises ({plot.surprises.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {plot.surprises.map((s, idx) => (
                    <button
                      key={s.surpriseId}
                      type="button"
                      data-testid={`surprise-item-${s.surpriseId}`}
                      className={`btn ${s.canUnwrap ? 'btn-amber' : 'btn-cream'}`}
                      style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.76rem', justifyContent: 'flex-start' }}
                      onClick={() => handleSelectSurprise(s)}
                    >
                      <Gift size={13} />
                      <span>
                        {s.isSealed
                          ? `Sealed #${idx + 1}`
                          : s.canUnwrap
                            ? `Unwrap #${idx + 1}!`
                            : s.canEdit
                              ? `Edit Yours #${idx + 1}`
                              : `Keepsake #${idx + 1}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="side-tools hud-interactive" style={{ alignItems: 'flex-end' }}>
            {!isSoloDemo && onSendSpotPing && (
              <button
                type="button"
                className={`btn ${toolMode === 'ping' ? 'btn-primary' : 'btn-cream'}`}
                data-testid="spot-ping-btn"
                onClick={() => setToolMode((m) => (m === 'ping' ? 'build' : 'ping'))}
                title="Drop a glowing Spot Ping beacon"
              >
                <MapPin size={16} />
                <span>{toolMode === 'ping' ? 'Tap Spot...' : 'Spot Ping'}</span>
              </button>
            )}

            {!isSoloDemo && onSendEmote && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-cream"
                  data-testid="emote-wheel-btn"
                  onClick={() => setShowEmoteWheel((v) => !v)}
                >
                  <Smile size={16} />
                  <span>Emote</span>
                </button>
                {showEmoteWheel && (
                  <div className={`cozy-panel emote-popover ${nightClass}`}>
                    {EMOTE_KINDS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className="btn btn-cream btn-icon"
                        style={{ minWidth: 38, minHeight: 38, padding: 4, fontSize: '1.1rem' }}
                        onClick={() => {
                          onSendEmote(em);
                          cozyAudio.playRotateTick();
                          setShowEmoteWheel(false);
                          showToast(`Sent ${EMOTE_ICONS[em]} to ${partnerName}!`);
                        }}
                        aria-label={`Send ${em} emote`}
                      >
                        {EMOTE_ICONS[em]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Kit Tray & Active Action Controls */}
        <div className={`cozy-panel kit-tray hud-interactive ${nightClass}`}>
          {toolMode === 'surprise' ? (
            <div>
              <div className="kit-tray-header">
                <strong style={{ fontSize: '0.9rem' }}>
                  Pick a cozy spot to tuck your Surprise (or tap a glowing gold pad on the House):
                </strong>
                <button
                  type="button"
                  className="btn btn-cream"
                  style={{ minHeight: 34, padding: '4px 10px' }}
                  onClick={() => setToolMode('build')}
                >
                  Cancel
                </button>
              </div>
              <div className="kit-bricks-scroll" style={{ marginTop: 8 }}>
                {unoccupiedAnchors.length === 0 ? (
                  <span className="helper-text">All Surprise spots are full for this Stage!</span>
                ) : (
                  unoccupiedAnchors.map((anchor) => (
                    <button
                      key={anchor.anchorId}
                      type="button"
                      data-testid={`anchor-pick-${anchor.anchorId}`}
                      className="brick-tile"
                      onClick={() => {
                        if (anchor.layer === 'interior' && hasRoof && !roofLifted) {
                          setRoofLifted(true);
                        }
                        setEditingSurprise(null);
                        setComposerAnchor(anchor);
                      }}
                    >
                      <span className="brick-count-badge">
                        {anchor.layer === 'interior' ? 'Inside' : 'Yard'}
                      </span>
                      <span className="brick-tile-name">{anchor.label}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="kit-tray-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '0.9rem' }}>
                    {plot.mode === 'free_remix'
                      ? 'Free Remix Catalog'
                      : `${myName}'s Kit ${plot.viewerSlot} · Stage ${plot.stage}`}
                  </strong>
                  {myHalfDone && (
                    <span className="helper-text" style={{ fontWeight: 700 }}>
                      {isSoloDemo
                        ? `Your Kit ${plot.viewerSlot} half is done! Toggle to Kit ${partnerSlot} above to finish Stage ${plot.stage}.`
                        : `Your Kit ${plot.viewerSlot} half is complete! Waiting for ${partnerName} to finish Kit ${partnerSlot}.`}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {/* Rotate active Brick */}
                  <button
                    type="button"
                    className="btn btn-cream"
                    data-testid="rotate-brick-btn"
                    onClick={handleRotate}
                    title="Rotate Brick 90° (R or Space)"
                  >
                    <RotateCw size={15} />
                    <span>Rotate {selectedRotation}°</span>
                  </button>

                  {/* Guided Quick-Snap button (enforces exact rotation & Kit match!) */}
                  {plot.mode === 'guided' && activeGuidedTarget && toolMode === 'build' && (
                    <button
                      type="button"
                      className={`btn ${activeTargetRotationMatches ? 'btn-holly' : 'btn-amber'}`}
                      data-testid="snap-next-target-btn"
                      onClick={() => {
                        if (!activeTargetRotationMatches) {
                          handleRotate();
                        } else {
                          void handlePlaceGuidedTarget(activeGuidedTarget);
                        }
                      }}
                    >
                      <Sparkles size={15} />
                      <span>
                        {activeTargetRotationMatches ? 'Snap Brick' : 'Rotate to Align'}
                      </span>
                    </button>
                  )}

                  {/* Recolor tool (Free Remix only) */}
                  {plot.mode === 'free_remix' && (
                    <button
                      type="button"
                      className={`btn ${toolMode === 'recolor' ? 'btn-amber' : 'btn-cream'}`}
                      data-testid="recolor-mode-btn"
                      onClick={() => setToolMode((m) => (m === 'recolor' ? 'build' : 'recolor'))}
                    >
                      <Palette size={15} />
                      <span>Recolor</span>
                    </button>
                  )}

                  {/* Remove Brick toggle */}
                  <button
                    type="button"
                    className={`btn ${toolMode === 'remove' ? 'btn-primary' : 'btn-cream'}`}
                    data-testid="remove-mode-btn"
                    onClick={() => setToolMode((m) => (m === 'remove' ? 'build' : 'remove'))}
                    title="Remove a Brick you placed"
                  >
                    <Trash2 size={15} />
                    <span>{toolMode === 'remove' ? 'Tap Brick' : 'Remove'}</span>
                  </button>

                  {/* Collapse/Expand Kit Tray for small mobile screens */}
                  <button
                    type="button"
                    className="btn btn-cream btn-icon"
                    onClick={() => setTrayExpanded((v) => !v)}
                    aria-label={trayExpanded ? 'Collapse Kit tray' : 'Expand Kit tray'}
                  >
                    {trayExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                  </button>
                </div>
              </div>

              {/* Color Swatches in Free Remix */}
              {trayExpanded && plot.mode === 'free_remix' && activeBrickDef && (
                <div className="color-swatches-row">
                  <span className="helper-text" style={{ fontWeight: 700 }}>
                    Color:
                  </span>
                  {activeBrickDef.colorVariants.map((variant) => (
                    <button
                      key={variant.key}
                      type="button"
                      className={`swatch-btn ${selectedColorVariant === variant.key ? 'active' : ''}`}
                      style={{ backgroundColor: variant.primaryHex }}
                      title={variant.label}
                      aria-label={variant.label}
                      onClick={() => setSelectedColorVariant(variant.key)}
                    />
                  ))}
                </div>
              )}

              {/* Scrollable Brick Kit Tray */}
              {trayExpanded && (
                <div className="kit-bricks-scroll">
                  {kitBrickKinds.map((kind) => {
                    const def = BRICK_CATALOG_BY_KIND[kind];
                    const remaining = remainingKitCounts[kind] ?? 0;
                    const isSelected = selectedBrickKind === kind;
                    const primarySwatch = def.colorVariants[0]?.primaryHex ?? '#b56b35';
                    return (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`kit-brick-${kind}`}
                        className={`brick-tile ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectBrickKind(kind)}
                      >
                        <div className="brick-tile-top">
                          <span
                            className="brick-swatch"
                            style={{ backgroundColor: primarySwatch }}
                          />
                          {plot.mode === 'guided' && (
                            <span className="brick-count-badge">x{remaining}</span>
                          )}
                        </div>
                        <span className="brick-tile-name">{def.label}</span>
                      </button>
                    );
                  })}
                  {kitBrickKinds.length === 0 && (
                    <span className="helper-text">
                      All Bricks in your Kit for Stage {plot.stage} are placed!
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Surprise Composer Modal */}
      {composerAnchor && (
        <SurpriseComposerModal
          anchor={composerAnchor}
          editingSurprise={editingSurprise}
          lightsOnAlready={plot.lightsOnFinaleTriggered}
          onClose={() => {
            setComposerAnchor(null);
            setEditingSurprise(null);
          }}
          onSubmit={handleSurpriseSubmit}
          onDelete={editingSurprise ? handleDeleteSurprise : undefined}
        />
      )}

      {/* Keepsake View Modal */}
      {viewingSurprise && (
        <KeepsakeViewModal
          surprise={viewingSurprise}
          authorName={
            plot.builders[viewingSurprise.authorSlot]?.nickname ??
            `Builder ${viewingSurprise.authorSlot}`
          }
          loadPhotoUrl={onLoadPhotoUrl}
          onClose={() => setViewingSurprise(null)}
        />
      )}
    </div>
  );
}
