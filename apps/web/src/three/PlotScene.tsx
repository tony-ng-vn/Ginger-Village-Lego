import type { TakeBrick } from '../components/BuildingBook';
import type { MovingBricks } from '../lib/brickFeedback';
import type { PartnerHand } from '../lib/usePartnerHand';
import type { DecorationDrag } from '../components/DecorationBook';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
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
import { Steam } from './Steam';
import { chimneyVent } from './chimney';
import { HeartWindow } from './HeartWindow';
import type { useHeartPage } from '../lib/useHeartPage';
import { CarriedBrick, DecorationHand, WaitingBrick, soundPickup, type Hand, type TouchPoint } from './CarriedBrick';
import { FloorStuds, SettledStuds } from './StudParts';
import { groupStuds } from './studGroups';
import { BrickMesh } from './BrickMesh';
import { Html } from '@react-three/drei';
import { BookCamera, WinterClearing } from './WinterClearing';
import { LightingRig } from './LightingRig';
import { Snowfall } from './Snowfall';
import { BakingJuiceLayer } from './BakingJuice';
import type { JuiceBurst } from '../lib/bursts';
import { SurpriseAnchorPad, SurpriseMesh } from './SurpriseMesh';
import {
  PartnerMittens,
  SpotPingBeacon,
  type ActiveFloatingEmote,
  type ActiveSpotPing,
} from './PartnerPresence';
import { gridToWorldCenter, studToWorldCenter, worldToGridCell, type SceneFrame } from './coords';

export type WorkspaceToolMode = 'build' | 'remove' | 'recolor' | 'surprise' | 'ping';

export interface PlotSceneProps {
  decorationDrag: React.RefObject<DecorationDrag>;
  space?: SceneFrame;
  hand: Hand;
  pending: React.RefObject<string>;
  step: ReturnType<typeof getBuildStep>;
  take: React.RefObject<TakeBrick>;
  pickup: React.MutableRefObject<((piece: BlueprintTarget) => void) | null>;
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
  activeEmotes: readonly ActiveFloatingEmote[];
  selectedSurpriseAnchorId: string | null;
  onPlaceGuidedTarget: (target: BlueprintTarget) => void;
  onPlaceFreeRemixBrick: (grid: GridCoord) => void;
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
  onSeat: (brick: PlacedBrick, reducedMotion: boolean) => void;
  rear: boolean;
  paired: boolean;
  partnerOnline: boolean;
}

// A camera orbit also emits a click when the pointer comes up over the same mesh.
const tapDistance = 7;

function PlotBaseplate({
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
  showGrid: boolean;
  decorationDrag: React.RefObject<DecorationDrag>;
  selectedBrickKind: BrickKind | null;
  selectedRotation: RotationDeg;
  selectedColorVariant: string;
  slot: BuilderSlot;
  pose: GripPose;
  pointing: boolean;
  onHoverCell: (grid: GridCoord | null) => void;
  onClickCell: (grid: GridCoord) => void;
}) {
  const [hoverCell, setHoverCell] = useState<GridCoord | null>(null);
  const [overSnow, setOverSnow] = useState(false);
  const lift = useRef<TouchPoint | null>(null);
  const camera = useThree(state => state.camera);
  const size = useThree(state => state.size);
  const hit = useMemo(() => {
    const ray = new Raycaster();
    const point = new Vector3();
    const pointer = new Vector2();
    const snow = new Plane(new Vector3(0, 1, 0), 0);
    return (x: number, y: number) => {
      pointer.set((x - size.left) * 2 / size.width - 1, 1 - (y - size.top) * 2 / size.height);
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(snow, point)) return null;
      const inside = Math.max(Math.abs(point.x), Math.abs(point.z)) <= PLOT_GRID_SIZE / 2;
      return { grid: { ...worldToGridCell(point.x, point.z), y: 0 }, inside };
    };
  }, [camera, size]);

  function clear() {
    lift.current = null;
    setHoverCell(null);
  }

  useImperativeHandle(decorationDrag, () => ({
    move(x, y, bookTop) {
      const aim = hit(x, y);
      if (!aim) return clear();
      // Keep the model under the finger on the way out of the book. The other
      // screen sees it at the closest edge, even when its tray is elsewhere.
      const inside = aim.inside && y < bookTop;
      lift.current = inside ? null : { x, y, bookTop };
      setOverSnow(inside);
      setHoverCell(prev => prev?.x === aim.grid.x && prev.z === aim.grid.z ? prev : aim.grid);
    },
    drop(x, y) {
      const aim = hit(x, y);
      clear();
      if (aim?.inside && showFreeRemixCursor) onClickCell(aim.grid);
    },
    cancel: clear,
  }), [hit, onClickCell, showFreeRemixCursor]);

  const active = showFreeRemixCursor || pointing;
  useEffect(() => {
    if (active) onHoverCell(hoverCell);
    else clear();
  }, [active, hoverCell, onHoverCell]);
  useEffect(() => {
    if (active) return () => onHoverCell(null);
  }, [active, onHoverCell]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const { x, z } = worldToGridCell(e.point.x, e.point.z);
    if (!active || lift.current) return;
    setOverSnow(true);
    if (x !== hoverCell?.x || z !== hoverCell?.z) setHoverCell({ x, y: 0, z });
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta >= tapDistance) return;
    const { x, z } = worldToGridCell(e.point.x, e.point.z);
    clear();
    onClickCell({ x, y: 0, z });
  };

  return (
    <group>
      {/* The original square stays available for free placement under the snow. */}
      <mesh
        position={[0, -0.32, 0]}
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={() => setHoverCell(null)}
        onClick={handleClick}
      >
        <boxGeometry args={[PLOT_GRID_SIZE, 0.64, PLOT_GRID_SIZE]} />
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

      {showFreeRemixCursor && selectedBrickKind && hoverCell && (
        <>
          <DecorationHand slot={slot} pose={pose} grid={hoverCell} kind={selectedBrickKind} lift={lift}
            color={selectedColorVariant} rotation={selectedRotation} night={isNight} />
          {overSnow && (
            <BrickMesh
              brickKind={selectedBrickKind}
              grid={hoverCell}
              rotation={selectedRotation}
              colorVariant={selectedColorVariant}
              layer={BRICK_CATALOG_BY_KIND[selectedBrickKind].defaultLayer}
              isNight={isNight}
              ghostMode="valid"
            />
          )}
        </>
      )}
    </group>
  );
}

export function PlotScene({
  decorationDrag,
  space,
  hand,
  step,
  take,
  pickup,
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
  onSeat,
  rear,
  paired,
  partnerOnline,
}: PlotSceneProps) {
  const movingBricks = Object.keys(justPlacedMap).length > 0;
  const view = useBuildView(mode === 'free_remix' ? 5 : stage, rear && mode === 'guided',
    movingBricks && !isReplaying && !guidedTarget && !partnerPiece);
  const press = useMemo(() => ({ slot: viewerSlot, time: -Infinity }), [viewerSlot]);
  const grips = useMemo(() => ({ A: new BuilderTrack(-1), B: new BuilderTrack(1) }), []);
  const [hoveredBrickId, setHoveredBrickId] = useState<string | null>(null);

  // Leave picking to the individual meshes when the tool needs a brick identity.
  const { groups, individual } = useMemo(() =>
    toolMode === 'build' ? groupStuds(placedBricks, justPlacedMap) : { groups: [], individual: placedBricks },
    [toolMode, placedBricks, justPlacedMap],
  );

  const vent = useMemo(() => chimneyVent(placedBricks, justPlacedMap), [placedBricks, justPlacedMap]);
  const hearthPos = useMemo<[number, number, number] | null>(() => {
    const hearth = placedBricks.find((b) => b.brickKind === 'hearth_fireplace');
    if (!hearth) return null;
    return studToWorldCenter(hearth.grid);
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
      onCreated={({ camera }) => {
        pickup.current = piece => soundPickup(grips[piece.kit], piece, camera, false);
      }}
      shadows
      dpr={[1, 1.6]}
      camera={{ position: [12.5, 11.8, 15.8], fov: 40, near: 0.4, far: 180 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%' }}
    >
      <LightingRig evening
        isNight={isNight || heart.lit || Boolean(heart.frame?.joining)}
        hearthPosition={hearthPos}
        movingShadows={Boolean(heart.frame || guidedTarget || partnerCursor?.grid || activeEmotes.length || movingBricks)}
      />
      <Snowfall count={355} spreadX={33} spreadZ={30} height={22} isNight={isNight} />
      <BookCamera space={space} joining={heart.frame?.joining} section={view.section}
        rear={view.rear} decorating={Boolean(selectedBrickKind)} />
      <WinterClearing
        tracks={grips}
        press={press}
        rear={view.rear}
        redHolding={Boolean(viewerSlot === 'A' ? guidedTarget : partnerPiece)}
        tealHolding={Boolean(viewerSlot === 'B' ? guidedTarget : partnerPiece)}
        paired={paired}
        away={paired && !partnerOnline && !isReplaying ? (viewerSlot === 'A' ? 'B' : 'A') : undefined}
        beforeGarden={view.section <= 3}
        isNight={isNight || heart.lit}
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
        onClickCell={(grid) => {
          if (isReplaying) return;
          if (toolMode === 'ping') {
            onDropSpotPing(grid, null);
          } else if (mode === 'free_remix' && toolMode === 'build' && selectedBrickKind) {
            onPlaceFreeRemixBrick(grid);
          }
        }}
      />

      {vent && !roofLifted && (
        <group position={vent} key={mode}><Steam /></group>
      )}
      <SettledStuds groups={groups} lifted={roofLifted} />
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

      {/* Live Partner Presence: Floating Mittens, Spot Pings, & Emotes */}
      {mode === 'free_remix' && partnerCursor?.grid && !partnerCursor.targetId && partnerCursor.brickKind && (
        <DecorationHand slot={partnerCursor.slot} pose={grips[partnerCursor.slot]} grid={partnerCursor.grid}
          kind={partnerCursor.brickKind} color={partnerCursor.colorVariant}
          rotation={partnerCursor.rotation} night={isNight} name={partnerName} />
      )}
      {partnerCursor && !heart.frame && !partnerCursor.targetId && !partnerCursor.brickKind && (
        <PartnerMittens cursor={partnerCursor} partnerName={partnerName} activeEmotes={activeEmotes} />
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
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta < tapDistance) onPlace(target);
        }}
      />
      <Html center position={center} zIndexRange={partner ? [3, 2] : [5, 4]}>
        <button
          type="button"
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
