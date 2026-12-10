import { useMemo, useState } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import {
  BRICK_CATALOG_BY_KIND,
  CANONICAL_BLUEPRINT,
  PLOT_GRID_SIZE,
  SURPRISE_ANCHORS,
  cellKey,
  getAvailableSurpriseAnchors,
  isRotationEquivalent,
  type BlueprintTarget,
  type BrickKind,
  type BuilderCursorState,
  type BuilderSlot,
  type GridCoord,
  type PlacedBrick,
  type PlotMode,
  type ProjectedSurprise,
  type RotationDeg,
  type StageNumber,
  type SurpriseAnchor,
} from '@gingerbread/domain';
import { getPixelTexture } from '../lib/pixelTextures';
import { BrickMesh, type GhostVisualMode } from './BrickMesh';
import { DioramaCamera } from './DioramaCamera';
import { LightingRig } from './LightingRig';
import { Snowfall } from './Snowfall';
import { BakingJuiceLayer, type JuiceBurst } from './BakingJuice';
import { SurpriseAnchorPad, SurpriseMesh } from './SurpriseMesh';
import {
  PartnerMittens,
  SpotPingBeacon,
  type ActiveFloatingEmote,
  type ActiveSpotPing,
} from './PartnerPresence';
import { studToWorldCenter, worldToGridCell } from './coords';

export type WorkspaceToolMode = 'build' | 'remove' | 'recolor' | 'surprise' | 'ping';

export interface PlotSceneProps {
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
  justPlacedMap: Readonly<Record<string, number>>;
  bursts: readonly JuiceBurst[];
  partnerCursor: BuilderCursorState | null;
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
  onCursorMove?: (grid: GridCoord | null, targetId: string | null) => void;
  onWrongRotationAttempt?: (target: BlueprintTarget) => void;
}

function PlotBaseplate({
  isNight,
  showFreeRemixCursor,
  selectedBrickKind,
  selectedRotation,
  selectedColorVariant,
  onHoverCell,
  onClickCell,
}: {
  isNight: boolean;
  showFreeRemixCursor: boolean;
  selectedBrickKind: BrickKind | null;
  selectedRotation: RotationDeg;
  selectedColorVariant: string;
  onHoverCell: (grid: GridCoord | null) => void;
  onClickCell: (grid: GridCoord) => void;
}) {
  const snowTex = useMemo(
    () => getPixelTexture('snow_ground', '#F4F9FF', '#DCEBFF', '#FFFFFF', 4, 4),
    [],
  );
  const pineTex = useMemo(
    () => getPixelTexture('pine_foliage', '#266141', '#D93644', '#F4FAFF', 1, 1),
    [],
  );
  const [hoverCell, setHoverCell] = useState<GridCoord | null>(null);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const { x, z } = worldToGridCell(e.point.x, e.point.z);
    const next: GridCoord = { x, y: 0, z };
    setHoverCell(next);
    onHoverCell(next);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!showFreeRemixCursor && !onClickCell) return;
    e.stopPropagation();
    const { x, z } = worldToGridCell(e.point.x, e.point.z);
    onClickCell({ x, y: 0, z });
  };

  return (
    <group>
      {/* Wide winter snow surrounding the Plot */}
      <mesh position={[0, -0.62, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[48, 32]} />
        <meshStandardMaterial map={snowTex} roughness={0.94} />
      </mesh>

      {/* Raised 16x16 Plot diorama baseplate */}
      <mesh
        position={[0, -0.32, 0]}
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={() => {
          setHoverCell(null);
          onHoverCell(null);
        }}
        onClick={handleClick}
      >
        <boxGeometry args={[PLOT_GRID_SIZE, 0.64, PLOT_GRID_SIZE]} />
        <meshStandardMaterial map={snowTex} roughness={0.84} />
      </mesh>

      {/* Cozy gingerbread wooden diorama plinth trim */}
      <mesh position={[0, -0.5, 0]} receiveShadow raycast={() => null}>
        <boxGeometry args={[PLOT_GRID_SIZE + 0.5, 0.34, PLOT_GRID_SIZE + 0.5]} />
        <meshStandardMaterial color="#7a411e" roughness={0.82} />
      </mesh>

      {/* Subtle 16x16 stud grid guide lines */}
      <gridHelper
        args={[PLOT_GRID_SIZE, PLOT_GRID_SIZE, isNight ? '#44608c' : '#c3dbf0', isNight ? '#2b3e63' : '#d6e7f7']}
        position={[0, 0.015, 0]}
        raycast={() => null}
      />

      {/* Free Remix live placement ghost on baseplate */}
      {showFreeRemixCursor && selectedBrickKind && hoverCell && (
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

      {/* Decorative distant snowbanks & backdrop pines */}
      {(
        [
          [-13, -12, 1.1],
          [14, -11, 0.95],
          [-15, 6, 0.85],
          [15, 9, 1.05],
        ] as const
      ).map(([tx, tz, sc], idx) => (
        <group key={idx} position={[tx, -0.5, tz]} scale={sc} raycast={() => null}>
          <mesh position={[0, 0.7, 0]}>
            <boxGeometry args={[0.55, 1.4, 0.55]} />
            <meshStandardMaterial color="#6e3f24" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.9, 0]}>
            <boxGeometry args={[2.4, 1.25, 2.4]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.0, 0]}>
            <boxGeometry args={[1.7, 1.1, 1.7]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.9, 0]}>
            <boxGeometry args={[1.05, 0.9, 1.05]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function PlotScene({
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
  onWrongRotationAttempt,
}: PlotSceneProps) {
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const [hoveredBrickId, setHoveredBrickId] = useState<string | null>(null);

  const placedTargetIds = useMemo(() => {
    const s = new Set<string>();
    for (const b of placedBricks) {
      if (b.targetId) s.add(b.targetId);
    }
    return s;
  }, [placedBricks]);

  const remainingStageTargets = useMemo(() => {
    if (mode !== 'guided' || isReplaying) return [];
    return CANONICAL_BLUEPRINT.filter(
      (t) => t.stage === stage && !placedTargetIds.has(t.targetId),
    );
  }, [mode, isReplaying, stage, placedTargetIds]);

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

  const canRemoveBrick = (brick: PlacedBrick): boolean => {
    if (toolMode !== 'remove' || isReplaying) return false;
    if (mode === 'free_remix') {
      return brick.targetId === null;
    }
    if (!brick.targetId) return false;
    const target = CANONICAL_BLUEPRINT.find((t) => t.targetId === brick.targetId);
    return Boolean(target && target.stage === stage && brick.placedBy === viewerSlot);
  };

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [12.5, 11.8, 15.8], fov: 40, near: 0.4, far: 180 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%' }}
    >
      <LightingRig isNight={isNight} hearthPosition={hearthPos} centerX={0} />
      <Snowfall count={220} spreadX={34} spreadZ={34} height={22} isNight={isNight} />
      <DioramaCamera target={[0, 2.4, 0]} minDistance={9} maxDistance={32} />

      <PlotBaseplate
        isNight={isNight}
        showFreeRemixCursor={mode === 'free_remix' && toolMode === 'build' && !isReplaying}
        selectedBrickKind={selectedBrickKind}
        selectedRotation={selectedRotation}
        selectedColorVariant={selectedColorVariant}
        onHoverCell={(grid) => {
          if (onCursorMove && !hoveredTargetId) {
            onCursorMove(grid, null);
          }
        }}
        onClickCell={(grid) => {
          if (isReplaying) return;
          if (toolMode === 'ping') {
            onDropSpotPing(grid, null);
          } else if (mode === 'free_remix' && toolMode === 'build' && selectedBrickKind) {
            onPlaceFreeRemixBrick(grid);
          }
        }}
      />

      {/* All placed LEGO-style Bricks */}
      {placedBricks.map((brick) => {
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
            isNight={isNight}
            roofLifted={roofLifted}
            justPlacedAt={justPlacedMap[brick.brickId]}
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

      {/* Guided Blueprint Ghost Outlines */}
      {remainingStageTargets.map((target) => {
        const isOwnKit = target.kit === viewerSlot;
        const isMatchingBrick = isOwnKit && selectedBrickKind === target.brickKind;
        const isHovered = hoveredTargetId === target.targetId;
        const rotationMatches = isRotationEquivalent(
          selectedRotation,
          target.requiredRotation,
          target.rotationSymmetry,
        );

        let ghostMode: GhostVisualMode = isOwnKit ? 'own' : 'partner';
        if (isMatchingBrick && toolMode === 'build') {
          if (isHovered) {
            ghostMode = rotationMatches ? 'valid' : 'wrong_rotation';
          } else {
            ghostMode = rotationMatches ? 'valid' : 'own';
          }
        }

        // Show preview rotated at user's active rotation when hovering a matching own target
        const displayRotation =
          isMatchingBrick && isHovered ? selectedRotation : target.requiredRotation;

        return (
          <BrickMesh
            key={target.targetId}
            brickKind={target.brickKind}
            grid={target.grid}
            rotation={displayRotation}
            colorVariant={target.defaultColorVariant}
            layer={target.layer}
            isNight={isNight}
            ghostMode={ghostMode}
            onPointerOver={(e) => {
              if (!isOwnKit && toolMode !== 'ping') return;
              e.stopPropagation();
              setHoveredTargetId(target.targetId);
              onCursorMove?.(target.grid, target.targetId);
            }}
            onPointerOut={() => {
              if (hoveredTargetId === target.targetId) setHoveredTargetId(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (toolMode === 'ping' || e.shiftKey) {
                onDropSpotPing(target.grid, target.targetId);
                return;
              }
              if (!isOwnKit || toolMode !== 'build') return;
              if (selectedBrickKind !== target.brickKind) {
                // Still allow direct click to guide player clearly
                onPlaceGuidedTarget(target);
                return;
              }
              if (!rotationMatches) {
                onWrongRotationAttempt?.(target);
                return;
              }
              onPlaceGuidedTarget(target);
            }}
          />
        );
      })}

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
      {partnerCursor && (
        <PartnerMittens
          cursor={partnerCursor}
          partnerName={partnerName}
          activeEmotes={activeEmotes}
        />
      )}
      {activePings.map((ping) => (
        <SpotPingBeacon key={ping.pingId} ping={ping} />
      ))}

      {/* Tactile Baking Juice bursts (icing squish, crumbs, sparkles) */}
      <BakingJuiceLayer bursts={bursts} />
    </Canvas>
  );
}

// Re-export SURPRISE_ANCHORS usage sanity helper for components
export { SURPRISE_ANCHORS };
