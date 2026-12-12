import { puzzleSize } from '../lib/puzzles';
import { Timelapse } from './Timelapse';
import { useFirstFire } from '../lib/useFirstFire';
import type { PostcardPrinter } from '../three/Postcard';
import type { DecorationSpot } from '../three/decorationYard';
import { useSceneFrame } from '../lib/useSceneFrame';
import type { MovingBricks } from '../lib/brickFeedback';
import type { PartnerHand } from '../lib/usePartnerHand';
import { cottage, displayBricks, planStep, roomPlacement, roomColor, type HousePlan } from '../lib/housePlans';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DecorationBook, type DecorationDrag } from './DecorationBook';
import { BuildingBook, fittingClue, type FitAt, type TakeBrick } from './BuildingBook';
import { BuilderPortrait } from './BuilderPortrait';
import {
  BRICK_CATALOG_BY_KIND,
  EMOTE_KINDS,
  BLUEPRINT_BY_TARGET_ID,
  SURPRISE_ANCHORS_BY_ID,
  cellKey,
  getAvailableSurpriseAnchors,
  normalizeRotation,
  type BlueprintTarget,
  type BrickCarry,
  type BrickKind,
  type BuilderCursorState,
  type BuilderPlotView,
  type BuilderSlot,
  type EmoteKind,
  type GridCoord,
  type PlacedBrick,
  type ProjectedSurprise,
  type RotationDeg,
  type SurpriseAnchor,
} from '@gingerbread/domain';
import type { BrowserCommand } from '../lib/api';
import type { RoomClock } from '../lib/roomClock';
import { useHeartPage } from '../lib/useHeartPage';
import { cozyAudio } from '../lib/audio';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';
import { soundPickup, type Hand } from '../three/CarriedBrick';
import { PlotScene, type WorkspaceToolMode } from '../three/PlotScene';
import { gridToWorldCenter, studToWorldCenter } from '../three/coords';
import type { JuiceBurst } from '../lib/bursts';
import type { ActiveEmote } from '../three/builderReaction';
import type { ActiveSpotPing } from '../three/PartnerPresence';
import {
  KeepsakeViewModal,
  SurpriseComposerModal,
  type SurpriseComposerSubmitPayload,
} from './SurpriseModals';

const reactionText: Record<EmoteKind, string> = {
  wave: 'waves.',
  sparkle: 'sends a sparkle.',
  cheer: 'cheers.',
  heart: 'sends a heart.',
  cocoa: 'offers cocoa.',
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

export interface PlotWorkspaceProps {
  plan?: HousePlan;
  hint?: string | null;
  onHelp?: (piece: BlueprintTarget) => void;
  onOpenTown?: (path: string) => void;
  plot: BuilderPlotView;
  roomClock: RoomClock;
  displayedBricks: readonly PlacedBrick[];
  isMuted: boolean;
  onToggleMute: () => void;
  partnerOnline?: boolean;
  reconnecting?: boolean;
  partnerCursor?: PartnerHand | null;
  activePings?: readonly ActiveSpotPing[];
  activeEmotes?: readonly ActiveEmote[];
  isReplaying?: boolean;
  replayStepIndex?: number;
  replayTotalSteps?: number;
  canRewatchReplay?: boolean;
  onSkipReplay?: () => void;
  onRewatchReplay?: () => void;
  onBuilderOptions?: { label: string; open: () => void };
  onOpenShareModal?: () => void;
  onExecuteCommand: (command: BrowserCommand) => Promise<{ ok: boolean; errorMessage?: string }>;
  onUploadPhoto?: (blob: Blob) => Promise<string>;
  onLoadPhotoUrl?: (surpriseId: string) => Promise<string | null>;
  onTogglePublish?: (nextPublished: boolean) => Promise<void>;
  onSendSpotPing?: (grid: GridCoord, targetId: string | null) => void;
  onSendEmote?: (emote: EmoteKind) => void;
  onCursorMove?: (hand: Omit<BuilderCursorState, 'slot' | 'updatedAt'>) => void;
  onNavigateVillage: () => void;
  justPlacedMap: MovingBricks;
  bursts: readonly JuiceBurst[];
  onTriggerBurst: (burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => void;
}

export function PlotWorkspace({
  plot,
  roomClock,
  displayedBricks: savedBricks,
  plan = cottage,
  onHelp,
  hint,
  onOpenTown,
  isMuted,
  onToggleMute,
  partnerOnline = false,
  reconnecting = false,
  partnerCursor = null,
  activePings = [],
  activeEmotes = [],
  isReplaying = false,
  replayStepIndex = 0,
  replayTotalSteps = 0,
  canRewatchReplay = false,
  onSkipReplay,
  onRewatchReplay,
  onOpenShareModal,
  onBuilderOptions,
  onExecuteCommand,
  onUploadPhoto,
  onLoadPhotoUrl,
  onTogglePublish,
  onSendSpotPing,
  onSendEmote,
  onCursorMove,
  onNavigateVillage,
  justPlacedMap,
  bursts,
  onTriggerBurst,
}: PlotWorkspaceProps) {
  const displayedBricks = useMemo(() => displayBricks(plan, savedBricks), [plan, savedBricks]);
  const [film, setFilm] = useState<readonly PlacedBrick[] | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const closeFilm = useCallback(() => setFilm(null), []);
  const townUrl = '/village?town';
  const [toolMode, setToolMode] = useState<WorkspaceToolMode>('build');
  const [roofLifted, setRoofLifted] = useState(false);
  const [selectedBrickKind, setSelectedBrickKind] = useState<BrickKind | null>(null);
  const [selectedRotation, setSelectedRotation] = useState<RotationDeg>(0);
  const [selectedColorVariant, setSelectedColorVariant] = useState<string>('classic_gingerbread');
  const [menuOpen, setMenuOpen] = useState(false);
  const [heldId, setHeldId] = useState<string | null>(null);
  const hand = useRef<Hand['current']>(null);
  const [postcard, setPostcard] = useState<PostcardPrinter | null>(null);
  const decorationDrag = useRef<DecorationDrag>(null);
  const take = useRef<TakeBrick>(null);
  const fit = useRef<FitAt | null>(null);
  const pickupPan = useRef<((slot: BuilderSlot) => number) | null>(null);
  const sharePiece = (piece: BlueprintTarget, carry: BrickCarry) => {
    onCursorMove?.({
      brickKind: piece.brickKind, grid: piece.grid, rotation: piece.requiredRotation,
      targetId: piece.targetId, carry,
    });
  };
  const pending = useRef<string | null>(null);
  const [placement, setPlacement] = useState<{ id: string; phase: 'checking' | 'retry' } | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [composerAnchor, setComposerAnchor] = useState<SurpriseAnchor | null>(null);
  const [editingSurprise, setEditingSurprise] = useState<ProjectedSurprise | null>(null);
  const [viewingSurprise, setViewingSurprise] = useState<ProjectedSurprise | null>(null);
  const [publishingBusy, setPublishingBusy] = useState(false);

  const [isNight, setIsNight] = useState(plot.lightsOnFinaleTriggered);
  const onToggleNight = useCallback(() => setIsNight(lit => !lit), []);
  const [welcomed, setWelcomed] = useState(plot.lightsOnFinaleTriggered);
  // The room can finish before the builders press the last two lights into place.
  const homecoming = plot.lightsOnFinaleTriggered && !welcomed;
  const lastDelivery = homecoming && Object.keys(justPlacedMap).length > 0;
  const prevStageRef = useRef(plot.stage);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => () => {
    cozyAudio.silence();
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    if (lastDelivery) return;
    if (homecoming) {
      setWelcomed(true);
      setRoofLifted(false);
      setIsNight(true);
      cozyAudio.playLightsOnFinale();
      onTriggerBurst({ kind: 'sparkle', position: [0, 5.2, 2] });
      onTriggerBurst({ kind: 'sparkle', position: [-3.5, 4.5, 4] });
      onTriggerBurst({ kind: 'sparkle', position: [3.5, 4.5, 4] });
    } else if (plot.stage > prevStageRef.current) {
      cozyAudio.playStageComplete();
      onTriggerBurst({ kind: 'sparkle', position: [0, 4.2, 0] });
    }
    prevStageRef.current = plot.stage;
  }, [lastDelivery, homecoming, plot.stage, onTriggerBurst]);

  const step = plot.mode === 'guided' ? planStep(plan, plot.placedBricks, plot.stage) : null;
  const partnerSlot: BuilderSlot = plot.viewerSlot === 'A' ? 'B' : 'A';
  const partner = plot.builders[partnerSlot]?.nickname;
  const partnerName = partner ?? 'Your partner';
  const mine = step?.[plot.viewerSlot];
  const clue = step && fittingClue(step, plot.viewerSlot);
  const held = mine && heldId === mine.targetId && !isReplaying && toolMode === 'build' ? mine : null;

  useEffect(() => {
    if (heldId && !held) setHeldId(null);
    if (!held) {
      // A save can resolve just before the last frame of the old mesh. Let that
      // frame keep walking until the placed brick takes over.
      if (pending.current !== mine?.targetId) pending.current = null;
      onCursorMove?.({ brickKind: null, grid: null, rotation: 0, targetId: null });
    }
  }, [held, heldId, mine?.targetId, onCursorMove]);

  const shareCell = useCallback((grid: GridCoord | null) => {
    const decorating = customizing && toolMode === 'build' && grid;
    onCursorMove?.({ brickKind: decorating ? selectedBrickKind : null, grid, rotation: selectedRotation,
      targetId: null, colorVariant: decorating ? selectedColorVariant : undefined });
  }, [customizing, toolMode, selectedBrickKind, selectedRotation, selectedColorVariant, onCursorMove]);

  // Update color variant default when switching brick kind
  const handleSelectBrickKind = useCallback(
    (kind: BrickKind) => {
      setSelectedBrickKind(kind);
      setSelectedColorVariant(BRICK_CATALOG_BY_KIND[kind].defaultColorVariant);
      if (toolMode !== 'build' && toolMode !== 'recolor') {
        setToolMode('build');
      }
    },
    [toolMode],
  );

  const handleRotate = useCallback(() => {
    setSelectedRotation((prev) => normalizeRotation(prev + 90));
    cozyAudio.playRotateTick();
  }, []);

  const handleToggleRoof = useCallback(() => {
    setRoofLifted((prev) => !prev);
  }, []);

  // Leave Space and Enter to the focused piece or placement target.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.closest('dialog') ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (composerAnchor || viewingSurprise || film) return;

      if (customizing && toolMode === 'build' && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleRotate();
      } else if (plot.mode === 'free_remix' && (e.key === 'l' || e.key === 'L')) {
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
        setMenuOpen(false);
        setHeldId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    film, customizing,
    toolMode,
    plot.mode,
    composerAnchor,
    viewingSurprise,
    handleRotate,
    handleToggleRoof,
    onToggleNight,
    onToggleMute,
  ]);

  // Keep hidden gifts discoverable when the roof is on.
  const hasRoof = useMemo(() => displayedBricks.some((b) => b.layer === 'roof'), [displayedBricks]);
  const hasWaitingInteriorSurprise = useMemo(
    () => plot.surprises.some((s) => s.layer === 'interior' && (s.canUnwrap || s.isSealed)),
    [plot.surprises],
  );
  // Both the mesh and the focusable spot can receive a placement.
  const handlePlaceGuidedTarget = async (target: BlueprintTarget) => {
    if (reconnecting || menuOpen || held?.targetId !== target.targetId || pending.current === target.targetId) return;
    pending.current = target.targetId;
    const walk = !heart.frame && !hand.current?.aligned;
    // A tap can beat the first frame. Send the destination directly from the book.
    if (walk) {
      const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
      const goal = gridToWorldCenter(target.grid, footprint, target.requiredRotation);
      sharePiece(target, { grip: 'held', points: [goal] });
    }
    setPlacement(null);
    // A normal trip should finish without flashing a progress message.
    const checking = setTimeout(() => {
      if (pending.current === target.targetId) setPlacement({ id: target.targetId, phase: 'checking' });
    }, 800);
    let saved = false;
    try {
      const res = await onExecuteCommand({
        type: 'place_brick',
        actorSlot: plot.viewerSlot,
        ...roomPlacement(plan, target, makeId('brk')),
      });
      if (pending.current !== target.targetId) return;
      saved = res.ok;
      setPlacement(res.ok ? null : { id: target.targetId, phase: 'retry' });
      if (res.ok) setHeldId(id => id === target.targetId ? null : id);
      else {
        if (walk) sharePiece(target, { grip: 'held', points: [] });
        if (res.errorMessage) showToast(res.errorMessage);
      }
    } finally {
      clearTimeout(checking);
      if (!saved && pending.current === target.targetId) pending.current = null;
    }
  };

  // Place a Free Remix Brick on the Plot grid
  const handlePlaceFreeRemixBrick = useCallback(
    async ({ grid, blocked }: DecorationSpot) => {
      if (isReplaying || !selectedBrickKind) return;
      if (blocked) {
        cozyAudio.playContact('miss');
        showToast(blocked === 'tall' ? 'This stack is too tall.' : 'Try the snow or an open stud.');
        return;
      }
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
      });
      if (!res.ok && res.errorMessage) {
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
        setToolMode('build');
      } else if (res.errorMessage) {
        showToast(res.errorMessage);
      }
    },
    [onExecuteCommand, plot.viewerSlot, showToast],
  );

  const handleRecolorBrick = useCallback(
    async (brick: PlacedBrick) => {
      const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
      const nextColor = def.colorVariants.some((c) => c.key === selectedColorVariant)
        ? selectedColorVariant
        : def.colorVariants[
            (def.colorVariants.findIndex((c) => c.key === brick.colorVariant) + 1) %
              def.colorVariants.length
          ]!.key;

      const res = await onExecuteCommand({
        type: 'recolor_brick',
        brickId: brick.brickId,
        actorSlot: plot.viewerSlot,
        colorVariant: roomColor(plan, brick.targetId, nextColor),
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
    [plan, selectedColorVariant, onExecuteCommand, plot.viewerSlot, onTriggerBurst, showToast],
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
      (fresh.note !== viewingSurprise.note || fresh.photoObjectKey !== viewingSurprise.photoObjectKey)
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

  const nightClass = isNight ? 'night-theme' : '';
  const done = plot.mode === 'free_remix';
  const welcoming = done && !lastDelivery && !isReplaying && !customizing && toolMode === 'build';
  const other = step?.[partnerSlot];
  const partnerPiece = partnerOnline && !isReplaying && other && other.targetId === partnerCursor?.targetId
    ? other : null;
  const partnerHolding = Boolean(partnerPiece);

  const firstFire = useFirstFire(displayedBricks, justPlacedMap, isReplaying);
  const heart = useHeartPage(step, displayedBricks, plot, Boolean(held),
    partnerHolding && partnerOnline, !isReplaying && toolMode === 'build', roomClock);
  const framing = welcoming || Boolean(heart.frame) || (customizing && !isReplaying);
  const { view, frame } = useSceneFrame(framing);

  return (
    <div className="app-shell" data-testid="plot-workspace" data-plan={plan.id}>
      {/* 3D Plot Canvas */}
      <div className="canvas-layer" ref={canvas} style={film ? { pointerEvents: 'none' } : undefined}>
        <CanvasErrorBoundary fallbackTitle="Plot 3D Diorama Unavailable">
          <PlotScene
            plan={plan}
            onPostcardReady={setPostcard}
            space={framing ? frame : undefined}
            heart={heart}
            viewerName={plot.builders[plot.viewerSlot]?.nickname ?? 'You'}
            hand={hand}
            pickupPan={pickupPan}
            pending={pending}
            decorationDrag={decorationDrag}
            fit={fit}
            take={take}
            step={step && !puzzleSize(plan, step.number) ? step : null}
            stage={plot.stage}
            mode={plot.mode}
            viewerSlot={plot.viewerSlot}
            placedBricks={film ?? displayedBricks}
            surprises={film ? [] : plot.surprises}
            guidedTarget={held}
            partnerPiece={partnerPiece}
            onCarry={carry => { if (held) sharePiece(held, carry); }}
            partnerFit={held && clue && step ? step[partnerSlot] : null}
            onWrongFit={() => {
              cozyAudio.playContact('miss');
              showToast(`That space fits ${partnerName}'s piece. ${clue}`);
            }}
            rear={mine?.grid.z === 3 || mine?.targetId === 's3_gable_back'}
            paired={Boolean(partner)}
            partnerOnline={partnerOnline}
            selectedBrickKind={customizing ? selectedBrickKind : null}
            selectedRotation={selectedRotation}
            selectedColorVariant={selectedColorVariant}
            toolMode={toolMode}
            isNight={film ? film.filter(b => b.brickKind.startsWith('heart_')).length >= 2 ||
              film.length === displayedBricks.length : isNight || homecoming}
            roofLifted={!film && roofLifted}
            isReplaying={isReplaying || !!film}
            justPlacedMap={film ? {} : justPlacedMap}
            onContact={(brick, screenX) => {
              const { w, d } = BRICK_CATALOG_BY_KIND[brick.brickKind].footprint;
              return cozyAudio.playContact('snap', w * d, {
                partner: brick.placedBy !== plot.viewerSlot, screenX, variant: brick.placedAtSeq,
              });
            }}
            hearthLit={firstFire.lit}
            onSeat={(brick, reducedMotion) => {
              firstFire.seat(brick);
              if (!reducedMotion && brick.placedBy === plot.viewerSlot && !isMuted && !isReplaying) {
                navigator.vibrate?.(9);
              }
            }}
            bursts={film ? [] : bursts}
            partnerCursor={partnerOnline && !isReplaying && !film ? partnerCursor : null}
            partnerName={partnerName}
            activePings={film ? [] : activePings}
            activeEmotes={film ? [] : activeEmotes}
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
            onCursorMove={shareCell}
          />
        </CanvasErrorBoundary>
      </div>

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast-pill">{toast}</div>
        </div>
      )}

      <div className="gesture-announcements" aria-live="polite" aria-relevant="additions text">
        {activeEmotes.map(({ actorSlot, emote, createdAtMs }) => (
          <span key={actorSlot + createdAtMs}>
            {plot.builders[actorSlot]?.nickname ?? (actorSlot === 'A' ? 'Ruby' : 'Mint')} {reactionText[emote]}
          </span>
        ))}
      </div>

      <div className="hud-layer">
        {film ? <div /> : <header className="build-head">
          <div className="nameplate" data-holding={partnerHolding}
            data-connection={reconnecting ? 'waiting' : partnerOnline ? 'live' : 'away'}>
            <div className="partner-portrait">
              <BuilderPortrait slot={partnerSlot} />
            </div>
            <strong>{plot.title}</strong>
            <span aria-live="polite">
              {reconnecting ? 'Reconnecting...' :
                partner ? `${partner} ${partnerOnline ? 'live' : 'away'}` : 'Waiting for a partner'}
            </span>
          </div>
          <div className="hud-interactive">
            <button
              type="button"
              className="menu-toggle"
              data-testid="build-menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
            {menuOpen && (
              <>
                <div className="menu-shade" onClick={() => setMenuOpen(false)} />
                <div className="build-options">
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenShareModal?.();
                    }}
                  >
                    House invitation
                  </button>
                  {welcoming && !roofLifted && (
                    <button
                      disabled={!postcard}
                      aria-label="Save our postcard"
                      onClick={() => {
                        setMenuOpen(false);
                        try {
                          postcard?.save(plot.builders.A?.nickname ?? 'Ruby', plot.builders.B?.nickname ?? 'Mint',
                            plot.stageProgress.totalTargets / 2, displayedBricks);
                        } catch {
                          showToast('Could not save the postcard. Try again.');
                        }
                      }}
                    >
                      {postcard ? 'Save our postcard' : 'Postcard ready at the door'}
                    </button>
                  )}
                  {done && onTogglePublish && (
                    <button
                      data-testid="publish-village-toggle"
                      disabled={publishingBusy}
                      onClick={async () => {
                        setPublishingBusy(true);
                        try {
                          await onTogglePublish(!plot.isPublished);
                          showToast(
                            plot.isPublished ? 'House made private.' : 'Your gifts stay private.',
                          );
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Could not update the village.',
                          );
                        } finally {
                          setPublishingBusy(false);
                        }
                      }}
                    >
                      {plot.isPublished ? 'In Village / Make private' : 'Display in village'}
                    </button>
                  )}
                  {hasRoof && done && (
                    <button
                      data-testid="lift-roof-toggle"
                      onClick={() => {
                        handleToggleRoof();
                        setMenuOpen(false);
                      }}
                    >
                      {roofLifted
                        ? 'Lower roof'
                        : hasWaitingInteriorSurprise
                          ? 'Look inside for gifts'
                          : 'Lift roof'}
                    </button>
                  )}
                  {!isReplaying && (
                    <>
                      <button
                        data-testid="surprise-btn"
                        onClick={() => {
                          setMenuOpen(false);
                          setToolMode('surprise');
                        }}
                      >
                        Hide a surprise
                      </button>
                      {plot.surprises.length > 0 && <strong>Surprises ({plot.surprises.length})</strong>}
                      {plot.surprises.map((s, i) => (
                        <button
                          key={s.surpriseId}
                          data-testid={`surprise-item-${s.surpriseId}`}
                          onClick={() => {
                            setMenuOpen(false);
                            void handleSelectSurprise(s);
                          }}
                        >
                          {s.isSealed
                            ? `Sealed #${i + 1}`
                            : s.canUnwrap
                              ? `Unwrap #${i + 1}!`
                              : s.canEdit
                                ? `Edit yours #${i + 1}`
                                : `Keepsake #${i + 1}`}
                        </button>
                      ))}
                      {!done &&
                        plot.placedBricks.some(
                          (brick) =>
                            brick.placedBy === plot.viewerSlot &&
                            brick.targetId &&
                            BLUEPRINT_BY_TARGET_ID[brick.targetId]?.stage === plot.stage,
                        ) && (
                          <button
                            onClick={() => {
                              setMenuOpen(false);
                              setToolMode('remove');
                            }}
                          >
                            Take back a piece
                          </button>
                        )}
                      {onSendSpotPing && (
                        <button
                          data-testid="spot-ping-btn"
                          onClick={() => {
                            setMenuOpen(false);
                            setToolMode('ping');
                          }}
                        >
                          Point to a spot
                        </button>
                      )}
                      {onSendEmote && partner && (
                        <div className="messages">
                          {EMOTE_KINDS.map((em) => (
                            <button
                              key={em}
                              aria-label={`Send ${em} emote`}
                              onClick={() => {
                                onSendEmote(em);
                                setMenuOpen(false);
                              }}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                      {canRewatchReplay && (
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            onRewatchReplay?.();
                          }}
                        >
                          Watch replay
                        </button>
                      )}
                    </>
                  )}
                  <button data-testid="day-night-toggle" onClick={onToggleNight}>
                    {isNight ? 'Dusk' : 'Night'}
                  </button>
                  <button onClick={onToggleMute}>{isMuted ? 'Turn sound on' : 'Mute sound'}</button>
                  {onBuilderOptions && (
                    <button onClick={() => {
                      setMenuOpen(false);
                      onBuilderOptions.open();
                    }}>{onBuilderOptions.label}</button>
                  )}
                  <button onClick={onNavigateVillage}>Back to clearing</button>
                </div>
              </>
            )}
          </div>
        </header>}

        {framing && <div ref={view} className="scene-space" />}
        {film ? (
          <Timelapse bricks={displayedBricks} canvas={canvas} onFrame={setFilm} onClose={closeFilm} />
        ) : isReplaying ? (
          <div className="note hud-interactive" data-testid="replay-banner">
            {partnerName} built while you were away. {replayStepIndex}/{replayTotalSteps}
            <button className="btn btn-cream" onClick={onSkipReplay}>
              Skip replay
            </button>
          </div>
        ) : toolMode === 'ping' || (toolMode === 'remove' && !customizing) ? (
          <div className="note hud-interactive">
            {toolMode === 'ping'
              ? 'Tap a spot to show your partner.'
              : 'Tap one of your pieces to take it back.'}
            <button className="btn btn-cream" onClick={() => setToolMode('build')}>
              Cancel
            </button>
          </div>
        ) : heart.frame?.joining ? (
          <section className="book heart-story" role="status">
            <div className="leaf">
              <span className="step">{plot.builders.A?.nickname} &amp; {plot.builders.B?.nickname}</span>
              <h2>{heart.lit ? 'Our first light' : 'Two halves'}</h2>
            </div>
            <div className="leaf action">
              {heart.lit ? (
                <strong data-testid="heart-lit">You lit the windows together.</strong>
              ) : <strong>Both hands in place.</strong>}
            </div>
          </section>
        ) : step && toolMode === 'build' ? (
          <BuildingBook
            key={step.number}
            plan={plan}
            hint={hint}
            onHelp={onHelp}
            fit={fit}
            take={take}
            firstFire={firstFire.announce && step.number === 18}
            heart={Boolean(heart.frame)}
            hand={hand}
            step={step}
            slot={plot.viewerSlot}
            partner={partner}
            partnerHolding={partnerHolding}
            partnerAway={!partnerOnline}
            reconnecting={reconnecting}
            placement={placement && held?.targetId === placement.id ? placement.phase : undefined}
            held={Boolean(held)}
            onInvite={onOpenShareModal}
            onPick={(target) => {
              soundPickup(target, false, pickupPan.current?.(target.kit));
              sharePiece(target, { grip: 'held', points: [] });
              setRoofLifted(false);
              setHeldId(target.targetId);
            }}
          />
        ) : lastDelivery ? null : welcoming ? (
          <section className="home-note hud-interactive" data-testid="lights-on-finale-banner" aria-labelledby="welcome-home">
            <span className="step" data-testid="stage-badge">
              {isNight ? 'Lights on' : 'At dusk'}
            </span>
            <h2 id="welcome-home" aria-live="polite">
              Welcome home, {plot.builders.A?.nickname} and {plot.builders.B?.nickname}.
            </h2>
            <p>You each placed {plot.stageProgress.totalTargets / 2} pieces.</p>
            <button
              className="invite"
              onClick={() => {
                handleSelectBrickKind('gift_pile');
                setCustomizing(true);
              }}
            >
              Decorate together
            </button>
            <button className="film-link" onClick={() => setFilm([])}>Watch timelapse</button>
            {!plot.isSoloDemo && plot.builders.B && (
              <a className="next-house" href={townUrl} onClick={event => {
                if (!onOpenTown || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                onOpenTown(townUrl);
              }}>Next house</a>
            )}
          </section>
        ) : toolMode === 'surprise' ? (
          <div className={`cozy-panel kit-tray hud-interactive ${nightClass}`}>
            <div className="kit-tray-header">
              <strong style={{ fontSize: '0.9rem' }}>Pick a hiding spot.</strong>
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
        ) : selectedBrickKind && (
          <DecorationBook
            drag={decorationDrag}
            kind={selectedBrickKind}
            color={selectedColorVariant}
            rotation={selectedRotation}
            tool={toolMode}
            onChoose={handleSelectBrickKind}
            onColor={setSelectedColorVariant}
            onRotate={handleRotate}
            onTool={setToolMode}
            onDone={() => {
              setCustomizing(false);
              setToolMode('build');
            }}
          />
        )}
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
