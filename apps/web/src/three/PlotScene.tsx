import { PrintAhead } from './PrintAhead';
import { WinterVisitor } from './WinterVisitor';
import { districtFor, districts } from '../lib/album';
import { cottage, landmarkStage, type HousePlan } from '../lib/housePlans';
import { Landmark } from './plans/Landmark';
import { createTargetPicker } from './targetPicker';
import type { FitAt, TakeBrick } from '../components/BuildingBook';
import type { MovingBricks } from '../lib/brickFeedback';
import type { PartnerHand } from '../lib/usePartnerHand';
import type { DecorationDrag } from '../components/DecorationBook';
import { Raycaster, Vector2 } from 'three';
import { decorationYard, type DecorationSpot } from './decorationYard';
import { useEffect, useLayoutEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useBuildView } from './useBuildView';
import { BuilderTrack } from './builderTrack';
import type { GripPose } from './handMotion';
import type { ShareCarry } from './useHandMotion';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BRICK_CATALOG_BY_KIND,
  BLUEPRINT_BY_TARGET_ID,
  PLOT_GRID_SIZE,
  cellKey,
  getAvailableSurpriseAnchors,
  type BlueprintTarget,
  type BrickKind,
  type BuilderSlot,
  type getBuildStep,
  type GridCoord,
  type PlacedBrick,
  type PlotMode,
  type ProjectedSurprise,
  type RotationDeg,
  type StageNumber,
  type SurpriseAnchor,
} from '@gingerbread/domain';
import { Postcard, type PostcardPrinter } from './Postcard';
import { Steam } from './Steam';
import { chimneyVent, firelight } from './chimney';
import { HeartWindow } from './HeartWindow';
import type { useHeartPage } from '../lib/useHeartPage';
import { CarriedBrick, DecorationHand, WaitingBrick, pickupX, type Hand, type TouchPoint } from './CarriedBrick';
import { FloorStuds, SettledStuds } from './StudParts';
import { groupStuds } from './studGroups';
import { BrickMesh } from './BrickMesh';
import { Html } from '@react-three/drei';
import type { ActiveEmote } from './builderReaction';
import { LightOnSnow } from './LightOnSnow';
import { BookCamera, WinterClearing } from './WinterClearing';
import { PrepareGuide } from './PlaceGuide';
import { LightingRig } from './LightingRig';
import { Snowfall } from './Snowfall';
import { BakingJuiceLayer } from './BakingJuice';
import type { JuiceBurst } from '../lib/bursts';
import { SurpriseAnchorPad, SurpriseMesh } from './SurpriseMesh';
import {
  PartnerMittens,
  SpotPingBeacon,
  type ActiveSpotPing,
} from './PartnerPresence';
import { gridToWorldCenter, worldToGridCell, type SceneFrame } from './coords';

export type WorkspaceToolMode = 'build' | 'remove' | 'recolor' | 'surprise' | 'ping';

export interface PlotSceneProps {
  plan: HousePlan;
  onPostcardReady: (printer: PostcardPrinter | null) => void;
  decorationDrag: React.RefObject<DecorationDrag>;
  space?: SceneFrame;
  hand: Hand;
  pending: React.RefObject<string>;
  step: ReturnType<typeof getBuildStep>;
  take: React.RefObject<TakeBrick>;
  fit: React.MutableRefObject<FitAt | null>;
  pickupPan: React.MutableRefObject<((slot: BuilderSlot) => number) | null>;
  heart: ReturnType<typeof useHeartPage>;
  viewerName: string;
  stage: StageNumber;
  mode: PlotMode;
  viewerSlot: BuilderSlot;
  placedBricks: readonly PlacedBrick[];
  surprises: readonly ProjectedSurprise[];
  selectedBrickKind: BrickKind | null;
  selectedRotation: RotationDeg;
  selectedColorVariant: string;
  toolMode: WorkspaceToolMode;
  isNight: boolean;
  roofLifted: boolean;
  isReplaying: boolean;
  justPlacedMap: MovingBricks;
  bursts: readonly JuiceBurst[];
  partnerCursor: PartnerHand | null;
  partnerName: string;
  activePings: readonly ActiveSpotPing[];
  activeEmotes: readonly ActiveEmote[];
  selectedSurpriseAnchorId: string | null;
  onPlaceGuidedTarget: (target: BlueprintTarget) => void;
  onPlaceFreeRemixBrick: (spot: DecorationSpot) => void;
  onRemoveBrick: (brick: PlacedBrick) => void;
  onRecolorBrick: (brick: PlacedBrick) => void;
  onSelectSurprise: (surprise: ProjectedSurprise) => void;
  onSelectSurpriseAnchor: (anchor: SurpriseAnchor) => void;
  onDropSpotPing: (grid: GridCoord, targetId: string | null) => void;
  onCursorMove: (grid: GridCoord | null) => void;
  guidedTarget: BlueprintTarget | null;
  partnerPiece: BlueprintTarget | null;
  onCarry: ShareCarry;
  partnerFit: BlueprintTarget | null;
  onWrongFit: () => void;
  onContact: (brick: PlacedBrick, screenX: number) => number;
  hearthLit: boolean;
  onSeat: (brick: PlacedBrick, reducedMotion: boolean) => void;
  rear: boolean;
  paired: boolean;
  partnerOnline: boolean;
}

// A camera orbit also emits a click when the pointer comes up over the same mesh.
const tapDistance = 7;

function PlotBaseplate({
  placedBricks,
  roofLifted,
  decorationDrag,
  slot,
  pose,
  pointing,
  isNight,
  showFreeRemixCursor,
  showGrid,
  selectedBrickKind,
  selectedRotation,
  selectedColorVariant,
  onHoverCell,
  onClickCell,
}: {
  isNight: boolean;
  showFreeRemixCursor: boolean;
  placedBricks: readonly PlacedBrick[];
  roofLifted: boolean;
  showGrid: boolean;
  decorationDrag: React.RefObject<DecorationDrag>;
  selectedBrickKind: BrickKind | null;
  selectedRotation: RotationDeg;
  selectedColorVariant: string;
  slot: BuilderSlot;
  pose: GripPose;
  pointing: boolean;
  onHoverCell: (grid: GridCoord | null) => void;
  onClickCell: (spot: DecorationSpot) => void;
}) {
  const [hover, setHover] = useState<DecorationSpot | null>(null);
  const lift = useRef<TouchPoint | null>(null);
  const camera = useThree(state => state.camera);
  const size = useThree(state => state.size);
  const yard = useMemo(() => showFreeRemixCursor ? decorationYard(placedBricks, roofLifted) : null,
    [showFreeRemixCursor, placedBricks, roofLifted]);

  const hit = useMemo(() => {
    const ray = new Raycaster();
    const pointer = new Vector2();
    return (x: number, y: number) => {
      if (!yard || !selectedBrickKind) return null;
      pointer.set((x - size.left) * 2 / size.width - 1, 1 - (y - size.top) * 2 / size.height);
      ray.setFromCamera(pointer, camera);
      return yard(ray.ray, selectedBrickKind, selectedRotation);
    };
  }, [camera, size, yard, selectedBrickKind, selectedRotation]);

  function preview(spot: DecorationSpot | null) {
    setHover(prev => prev && spot && prev.inside === spot.inside && prev.blocked === spot.blocked &&
      prev.grid.x === spot.grid.x && prev.grid.z === spot.grid.z && prev.grid.y === spot.grid.y ? prev : spot);
  }

  function clear() {
    lift.current = null;
    setHover(null);
  }

  useImperativeHandle(decorationDrag, () => ({
    move(x, y, bookTop) {
      const aim = hit(x, y);
      if (!aim) return clear();
      // Both screens see the lift, even when one book is farther from the yard.
      if (y >= bookTop) aim.inside = false;
      lift.current = aim.inside ? null : { x, y, bookTop };
      preview(aim);
    },
    drop(x, y) {
      const aim = hit(x, y);
      clear();
      if (aim?.inside) onClickCell(aim);
    },
    cancel: clear,
  }), [hit, onClickCell]);

  const active = showFreeRemixCursor || pointing;
  useEffect(() => {
    if (active) onHoverCell(hover?.grid ?? null);
    else clear();
  }, [active, hover, onHoverCell]);
  useEffect(() => {
    if (active) return () => onHoverCell(null);
  }, [active, onHoverCell]);

  function fromBoard(e: ThreeEvent<MouseEvent>) {
    if (pointing) return { grid: { ...worldToGridCell(e.point.x, e.point.z), y: 0 }, inside: true };
    const spot = yard && selectedBrickKind && yard(e.ray, selectedBrickKind, selectedRotation);
    return spot?.inside ? spot : null;
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!active || e.delta >= tapDistance) return;
    const aim = fromBoard(e);
    clear();
    if (aim) onClickCell(aim);
  };

  // A tall stack can project past the back edge of the ground plane.
  const reach = showFreeRemixCursor ? PLOT_GRID_SIZE * 3 : PLOT_GRID_SIZE;

  return (
    <group>
      {/* The original square stays available for free placement under the snow. */}
      <mesh
        position={[0, -0.32, 0]}
        receiveShadow
        onPointerMove={e => { if (active && !lift.current) preview(fromBoard(e)); }}
        onPointerOut={clear}
        onClick={handleClick}
      >
        <boxGeometry args={[reach, 0.64, reach]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>

      {showGrid && <FloorStuds />}

      {showFreeRemixCursor && (
        <gridHelper
          args={[
            PLOT_GRID_SIZE,
            PLOT_GRID_SIZE,
            isNight ? '#44608c' : '#c3dbf0',
            isNight ? '#2b3e63' : '#d6e7f7',
          ]}
          position={[0, 0.015, 0]}
          raycast={() => null}
        />
      )}

      {showFreeRemixCursor && selectedBrickKind && hover && (
        <>
          <DecorationHand slot={slot} pose={pose} grid={hover.grid} kind={selectedBrickKind} lift={lift}
            color={selectedColorVariant} rotation={selectedRotation} night={isNight} />
          {hover.inside && (
            <BrickMesh
              brickKind={selectedBrickKind}
              grid={hover.grid}
              rotation={selectedRotation}
              colorVariant={selectedColorVariant}
              layer={BRICK_CATALOG_BY_KIND[selectedBrickKind].defaultLayer}
              isNight={isNight}
              ghostMode={hover.blocked ? 'blocked' : 'valid'}
            />
          )}
        </>
      )}
    </group>
  );
}

export function PlotScene({
  plan,
  onPostcardReady,
  decorationDrag,
  space,
  hand,
  step,
  take,
  fit,
  pickupPan,
  pending,
  heart,
  viewerName,
  stage,
  mode,
  viewerSlot,
  placedBricks,
  surprises,
  selectedBrickKind,
  selectedRotation,
  selectedColorVariant,
  toolMode,
  isNight,
  roofLifted,
  isReplaying,
  justPlacedMap,
  bursts,
  partnerCursor,
  partnerName,
  activePings,
  activeEmotes,
  selectedSurpriseAnchorId,
  onPlaceGuidedTarget,
  onPlaceFreeRemixBrick,
  onRemoveBrick,
  onRecolorBrick,
  onSelectSurprise,
  onSelectSurpriseAnchor,
  onDropSpotPing,
  onCursorMove,
  guidedTarget,
  partnerPiece,
  onCarry,
  partnerFit,
  onWrongFit,
  onContact,
  hearthLit,
  onSeat,
  rear,
  paired,
  partnerOnline,
}: PlotSceneProps) {
  const progress = useMemo(() => plan === cottage ? 0 : landmarkStage(placedBricks, justPlacedMap),
    [plan, placedBricks, justPlacedMap]);
  const initialProgress = useRef(progress);
  const movingBricks = Object.keys(justPlacedMap).length > 0;
  const view = useBuildView(mode === 'free_remix' ? 5 : stage, rear && mode === 'guided',
    movingBricks && !isReplaying && !guidedTarget && !partnerPiece);
  const press = useMemo(() => ({
    slot: viewerSlot, time: -Infinity, times: { A: -Infinity, B: -Infinity },
  }), [viewerSlot]);
  const grips = useMemo(() => {
    const A = new BuilderTrack(-1);
    const B = new BuilderTrack(1);
    A.partner = B;
    B.partner = A;
    return { A, B };
  }, []);
  useLayoutEffect(() => {
    grips.A.bricks = grips.B.bricks = placedBricks;
  }, [grips, placedBricks]);
  const [hoveredBrickId, setHoveredBrickId] = useState<string | null>(null);

  // Leave picking to the individual meshes when the tool needs a brick identity.
  const { groups, individual } = useMemo(() =>
    toolMode === 'build' ? groupStuds(placedBricks, justPlacedMap) : { groups: [], individual: placedBricks },
    [toolMode, placedBricks, justPlacedMap],
  );

  const vent = useMemo(() => chimneyVent(placedBricks, justPlacedMap), [placedBricks, justPlacedMap]);
  const hearthPos = useMemo<[number, number, number] | null>(() => {
    const hearth = placedBricks.find((b) => b.brickKind === 'hearth_fireplace');
    return hearth ? firelight(hearth) : null;
  }, [placedBricks]);

  const availableSurpriseAnchors = useMemo(() => {
    if (toolMode !== 'surprise') return [];
    return getAvailableSurpriseAnchors(stage, mode);
  }, [toolMode, stage, mode]);

  const occupiedAnchorKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const s of surprises) {
      if (s.anchorId) keys.add(s.anchorId);
      keys.add(cellKey(s.grid.x, s.grid.y, s.grid.z));
    }
    return keys;
  }, [surprises]);

  const windowLit = mode === 'guided' ? heart.lit || (isNight && !heart.frame) : isNight;

  const canRemoveBrick = (brick: PlacedBrick): boolean => {
    if (toolMode !== 'remove' || isReplaying) return false;
    if (mode === 'free_remix') {
      return brick.targetId === null;
    }
    if (!brick.targetId) return false;
    const target = BLUEPRINT_BY_TARGET_ID[brick.targetId];
    return Boolean(target && target.stage === stage && brick.placedBy === viewerSlot);
  };

  return (
    <Canvas
      onCreated={({ camera, get }) => {
        const pick = createTargetPicker();
        fit.current = (x, y, own, other, aligned) => {
          const state = get();
          return pick(x, y, state.camera, state.size, own, other, aligned);
        };
        pickupPan.current = slot => pickupX(grips[slot], camera);
      }}
      shadows
      dpr={[1, 1.6]}
      camera={{ position: [12.5, 11.8, 15.8], fov: 40, near: 0.4, far: 180 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%' }}
    >
      {mode === 'free_remix' && <Postcard tracks={grips} onReady={onPostcardReady} />}
      {step && <PrintAhead plan={plan} page={step.number} />}
      {step && <PrepareGuide />}
      <LightingRig evening
        isNight={isNight || windowLit || Boolean(heart.frame?.joining)}
        hearthPosition={hearthLit ? hearthPos : null}
        movingShadows={Boolean(heart.frame || guidedTarget || partnerCursor?.grid || activeEmotes.length || movingBricks)}
      />
      <Snowfall count={355} spreadX={33} spreadZ={30} height={22} isNight={isNight} />
      <BookCamera tall={plan !== cottage} space={space} joining={heart.frame?.joining} section={view.section}
        rear={view.rear} decorating={Boolean(selectedBrickKind)} />
      <WinterClearing
        footsteps={!isReplaying && Boolean(step) && !heart.frame?.joining && toolMode === 'build'}
        reactions={activeEmotes}
        tracks={grips}
        press={press}
        rear={view.rear}
        redHolding={Boolean(viewerSlot === 'A' ? guidedTarget : partnerPiece)}
        tealHolding={Boolean(viewerSlot === 'B' ? guidedTarget : partnerPiece)}
        paired={paired}
        away={paired && !partnerOnline && !isReplaying ? (viewerSlot === 'A' ? 'B' : 'A') : undefined}
        beforeGarden={view.section <= 3}
        lightingHeart={Boolean(heart.frame?.joining)}
        isNight={isNight || windowLit}
        finished={view.section === 5}
      />

      {step && !isReplaying && toolMode === 'build' && !heart.frame?.joining &&
        (['A', 'B'] as const).map(slot => {
          const local = slot === viewerSlot;
          const target = step[slot];
          if (!target || (local ? guidedTarget : !paired || partnerPiece)) return null;
          return (
            <WaitingBrick key={target.targetId} target={target} isNight={isNight}
              garden={view.section > 3} rear={view.rear} take={local ? take : undefined} />
          );
        })}

      <PlotBaseplate
        placedBricks={placedBricks}
        roofLifted={roofLifted}
        decorationDrag={decorationDrag}
        slot={viewerSlot}
        pose={grips[viewerSlot]}
        pointing={!isReplaying && toolMode === 'ping'}
        isNight={isNight}
        showGrid={mode === 'guided' || Boolean(selectedBrickKind)}
        showFreeRemixCursor={
          Boolean(selectedBrickKind) && mode === 'free_remix' && toolMode === 'build' && !isReplaying
        }
        selectedBrickKind={selectedBrickKind}
        selectedRotation={selectedRotation}
        selectedColorVariant={selectedColorVariant}
        onHoverCell={onCursorMove}
        onClickCell={(spot) => {
          if (isReplaying) return;
          if (toolMode === 'ping') {
            onDropSpotPing(spot.grid, null);
          } else if (mode === 'free_remix' && toolMode === 'build' && selectedBrickKind) {
            onPlaceFreeRemixBrick(spot);
          }
        }}
      />

      {plan === cottage && hearthLit && vent && !roofLifted && (
        <group position={vent} key={mode}><Steam /></group>
      )}
      <group position={[-4.33, .08, 4.76]} rotation={[0, .49, 0]} scale={.73}>
        <WinterVisitor index={districts.indexOf(districtFor(plan))} />
      </group>
      <SettledStuds groups={groups} lifted={roofLifted} />
      {progress > 0 && (
        <Landmark id={plan.id} key={plan.id + progress} stage={progress} raised={roofLifted}
          reveal={!isReplaying && progress > initialProgress.current} />
      )}
      {individual.map((brick) => {
        const half = brick.brickKind === 'heart_left' || brick.brickKind === 'heart_right';
        if (heart.frame && half) return null;
        const arrival = half && brick.targetId ? undefined : justPlacedMap[brick.brickId];
        const pane = brick.brickKind === 'sugar_pane';
        const removable = canRemoveBrick(brick);
        const recolorable = mode === 'free_remix' && toolMode === 'recolor' && !isReplaying;
        return (
          <BrickMesh
            key={brick.brickId}
            brickKind={brick.brickKind}
            hearthLit={hearthLit}
            grid={brick.grid}
            rotation={brick.rotation}
            colorVariant={brick.colorVariant}
            layer={brick.layer}
            isNight={half || pane || brick.brickKind === 'light_strip' ? windowLit : isNight}
            roofLifted={roofLifted}
            arrival={arrival}
            grip={!isReplaying && arrival
              ? { pose: grips[brick.placedBy], slot: brick.placedBy, targetId: brick.targetId ?? brick.brickKind,
                  guided: Boolean(brick.targetId), partner: brick.placedBy !== viewerSlot }
              : undefined}
            onContact={screenX => onContact(brick, screenX)}
            onSeat={(still) => {
              if (!still) {
                press.slot = brick.placedBy;
                press.time = performance.now();
                press.times[brick.placedBy] = press.time;
              }
              onSeat(brick, still);
            }}
            highlightRemovable={removable && hoveredBrickId === brick.brickId}
            highlightRecolor={recolorable && hoveredBrickId === brick.brickId}
            onPointerOver={(e) => {
              if (removable || recolorable) {
                e.stopPropagation();
                setHoveredBrickId(brick.brickId);
              }
            }}
            onPointerOut={() => {
              if (hoveredBrickId === brick.brickId) setHoveredBrickId(null);
            }}
            onClick={(e) => {
              if (e.delta >= tapDistance) return;
              if (toolMode === 'ping') {
                e.stopPropagation();
                onDropSpotPing(brick.grid, brick.targetId);
              } else if (removable) {
                e.stopPropagation();
                onRemoveBrick(brick);
              } else if (recolorable) {
                e.stopPropagation();
                onRecolorBrick(brick);
              }
            }}
          />
        );
      })}

      {heart.lit && windowLit && <LightOnSnow joining={Boolean(heart.frame?.joining)} />}
      {heart.frame && (
        <HeartWindow frame={heart.frame} tracks={grips} hand={hand} viewer={viewerSlot}
          onCarry={onCarry} remote={partnerPiece ? partnerCursor?.carry : undefined}
          names={viewerSlot === 'A' ? { A: viewerName, B: partnerName } : { A: partnerName, B: viewerName }} />
      )}
      {guidedTarget && !heart.frame && (
        <CarriedBrick key={guidedTarget.targetId + '-in-hand'} hand={hand} target={guidedTarget}
          pose={grips[viewerSlot]} onCarry={onCarry} pending={pending}
          isNight={isNight} />
      )}
      {partnerPiece && !heart.frame && (
        <CarriedBrick key={partnerPiece.targetId + '-across'} target={partnerPiece}
          pose={grips[partnerPiece.kit]} name={partnerName} remote={partnerCursor?.carry}
          isNight={isNight} />
      )}
      {partnerFit && (
        <Placement
          key={partnerFit.targetId}
          target={partnerFit}
          isNight={isNight}
          onPlace={onWrongFit}
          partner
        />
      )}
      {guidedTarget && (
        <Placement
          key={guidedTarget.targetId}
          target={guidedTarget}
          isNight={isNight}
          onPlace={onPlaceGuidedTarget}
        />
      )}

      {/* Wrapped & Unwrapped Surprises */}
      {surprises.map((surprise) => (
        <SurpriseMesh
          key={surprise.surpriseId}
          surprise={surprise}
          isNight={isNight}
          roofLifted={roofLifted}
          onSelect={onSelectSurprise}
        />
      ))}

      {/* Clickable Anchor Pads in "Hide a Surprise" mode */}
      {toolMode === 'surprise' &&
        availableSurpriseAnchors.map((anchor) => {
          const occupied =
            occupiedAnchorKeys.has(anchor.anchorId) ||
            occupiedAnchorKeys.has(cellKey(anchor.grid.x, anchor.grid.y, anchor.grid.z));
          // Show interior anchors when roof is lifted or no roof exists yet
          const hasRoof = placedBricks.some((b) => b.layer === 'roof');
          if (anchor.layer === 'interior' && hasRoof && !roofLifted) {
            return null;
          }
          return (
            <SurpriseAnchorPad
              key={anchor.anchorId}
              anchor={anchor}
              occupied={occupied}
              selected={selectedSurpriseAnchorId === anchor.anchorId}
              onSelect={onSelectSurpriseAnchor}
            />
          );
        })}

      {mode === 'free_remix' && partnerCursor?.grid && !partnerCursor.targetId && partnerCursor.brickKind && (
        <DecorationHand slot={partnerCursor.slot} pose={grips[partnerCursor.slot]} grid={partnerCursor.grid}
          kind={partnerCursor.brickKind} color={partnerCursor.colorVariant}
          rotation={partnerCursor.rotation} night={isNight} name={partnerName} />
      )}
      {partnerCursor?.grid && !heart.frame && !partnerCursor.targetId && !partnerCursor.brickKind && (
        <PartnerMittens cursor={partnerCursor} partnerName={partnerName} />
      )}
      {activePings.map((ping) => (
        <SpotPingBeacon key={ping.pingId} ping={ping} />
      ))}

      {/* Tactile Baking Juice bursts (icing squish, crumbs, sparkles) */}
      <BakingJuiceLayer bursts={bursts} />
    </Canvas>
  );
}

function Placement({
  target,
  isNight,
  onPlace,
  partner = false,
}: {
  partner?: boolean;
  target: BlueprintTarget;
  isNight: boolean;
  onPlace: (target: BlueprintTarget) => void;
}) {
  const spot = useRef<HTMLButtonElement>(null);
  const def = BRICK_CATALOG_BY_KIND[target.brickKind];
  const center = gridToWorldCenter(target.grid, def.footprint, target.requiredRotation);
  return (
    <>
      <BrickMesh
        brickKind={target.brickKind}
        grid={target.grid}
        rotation={target.requiredRotation}
        colorVariant={target.defaultColorVariant}
        layer={target.layer}
        isNight={isNight}
        ghostMode="own"
        aligned={() => spot.current?.dataset.aligned === 'true'}
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta < tapDistance) onPlace(target);
        }}
      />
      <Html center position={center} zIndexRange={partner ? [3, 2] : [5, 4]}>
        <button
          type="button"
          ref={spot}
          className="place-spot"
          aria-label={`Space for ${def.label}`}
          data-fit={target.targetId}
          data-testid={partner ? 'partner-fit' : 'place-brick'}
          onClick={() => onPlace(target)}
          autoFocus={!partner}
        />
      </Html>
    </>
  );
}
