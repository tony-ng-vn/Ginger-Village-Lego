import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BRICK_CATALOG_BY_KIND,
  getColorVariantSpec,
  getRotatedFootprint,
  type BuilderSlot,
  type BrickKind,
  type BrickLayer,
  type GridCoord,
  type RotationDeg,
} from '@gingerbread/domain';
import type { BuilderTrack } from './builderTrack';
import { turnTo } from './builderWalk';
import { landingFrom } from './handMotion';
import { Fir } from './Fir';
import { Steam } from './Steam';
import { Lantern } from './Lanterns';
import { CandyCane, Holly, SnowFriend } from './Confections';
import { HandGrip } from './Mitten';
import { SnapBurst } from './BakingJuice';
import { CONTACT_MS, HOVER_HEIGHT, seatPose, type DeliveryTiming } from '../lib/brickFeedback';
import { StudBrick, LightStrip, useRoofLift } from './StudParts';
import { hasStuds } from './studGroups';
import { getPixelTexture } from '../lib/pixelTextures';
import { gridToWorldCenter, rotationToRadians } from './coords';

export type GhostVisualMode = 'own' | 'valid' | 'blocked';

export interface BrickMeshProps {
  brickKind: BrickKind;
  grid: GridCoord;
  rotation: RotationDeg;
  colorVariant: string;
  layer: BrickLayer;
  isNight: boolean;
  roofLifted?: boolean;
  ghostMode?: GhostVisualMode;
  arrival?: DeliveryTiming;
  grip?: { pose: BuilderTrack; guided: boolean; slot: BuilderSlot; targetId: string; partner: boolean };
  onContact?: (screenX: number) => number;
  onSeat?: (reducedMotion: boolean) => void;
  highlightRemovable?: boolean;
  highlightRecolor?: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void;
}

const NOOP_RAYCAST = () => null;

function LegoStuds({
  w,
  d,
  y,
  color,
  opacity,
  transparent,
  maxStuds = 12,
}: {
  w: number;
  d: number;
  y: number;
  color: string;
  opacity: number;
  transparent: boolean;
  maxStuds?: number;
}) {
  const positions = useMemo(() => {
    const pts: [number, number][] = [];
    const stepX = w * d > maxStuds ? 2 : 1;
    const stepZ = w * d > maxStuds * stepX ? 2 : 1;
    for (let ix = 0; ix < w; ix += stepX) {
      for (let iz = 0; iz < d; iz += stepZ) {
        if (pts.length >= maxStuds) break;
        pts.push([ix - (w - stepX) / 2, iz - (d - stepZ) / 2]);
      }
    }
    return pts;
  }, [w, d, maxStuds]);

  return (
    <>
      {positions.map(([sx, sz], i) => (
        <mesh key={i} position={[sx, y + 0.08, sz]} castShadow={!transparent}>
          <cylinderGeometry args={[0.24, 0.24, 0.16, 8]} />
          <meshStandardMaterial
            color={color}
            roughness={0.55}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
      ))}
    </>
  );
}

export function BrickMesh({
  brickKind,
  grid,
  rotation,
  colorVariant,
  layer,
  isNight,
  roofLifted = false,
  ghostMode,
  arrival,
  grip,
  onContact,
  onSeat,
  highlightRemovable = false,
  highlightRecolor = false,
  onClick,
  onPointerOver,
  onPointerOut,
}: BrickMeshProps) {
  const def = BRICK_CATALOG_BY_KIND[brickKind];
  const variant =
    getColorVariantSpec(brickKind, colorVariant) ?? def.colorVariants[0]!;
  const groupRef = useRef<THREE.Group>(null);
  const contentRef = useRef<THREE.Group>(null);
  const press = useRef<{ placement: number; start: number; lockMs: number; seated: boolean } | null>(null);
  const twinkleRef = useRef<THREE.Group>(null);

  const isGhost = ghostMode !== undefined;
  const isLiftedRoof = layer === 'roof' && roofLifted && !isGhost;

  useRoofLift(contentRef, isLiftedRoof);
  const [wx, wy, wz] = useMemo(
    () => gridToWorldCenter(grid, def.footprint, rotation),
    [grid.x, grid.y, grid.z, def.footprint, rotation],
  );
  const rotY = rotationToRadians(rotation);
  const still = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  const mitten = useRef<THREE.Group>(null);
  const landing = useRef<{
    at: number;
    path: ReturnType<typeof landingFrom> | ReturnType<BuilderTrack['send']>;
  } | null>(null);

  const primary = variant.primaryHex;
  const accent = variant.accentHex;
  const icing = variant.icingHex ?? '#FFF8EC';
  const emissive = variant.emissiveHex ?? '#FFBE55';

  // Crisp procedural pixel-art textures (memoized & cached globally)
  const studded = hasStuds(brickKind);
  const textures = useMemo(() => {
    if (isGhost || studded || brickKind === 'light_strip') return null;
    return {
      gingerbread: getPixelTexture('gingerbread', primary, accent, icing, Math.max(1, Math.round(def.footprint.w / 2)), Math.max(1, def.footprint.h)),
      icing: getPixelTexture('icing', icing, accent, '#FFFFFF', Math.max(1, Math.round(def.footprint.w / 2)), 1),
      peppermint: getPixelTexture('peppermint', primary, accent, icing, 1, Math.max(1, def.footprint.h)),
      windowPane: getPixelTexture(isNight ? 'window_night' : 'window_day', primary, accent, icing, 1, 1),
      rug: getPixelTexture('woven_rug', primary, accent, icing, 1, 1),
      chimney: getPixelTexture('chimney_brick', primary, accent, icing, 1, 1),
      snowRoof: getPixelTexture('snow_roof', primary, accent, icing, 1, Math.max(1, Math.round(def.footprint.d / 2))),
      gift: getPixelTexture('gift_wrap', primary, accent, icing, 1, 1),
    };
  }, [brickKind, studded, isGhost, primary, accent, icing, isNight, def.footprint.w, def.footprint.h, def.footprint.d]);

  useFrame(({ clock, camera }) => {
    const group = groupRef.current;
    if (!group) return;
    group.position.set(wx, wy, wz);
    group.rotation.y = rotY;
    group.scale.setScalar(1);

    if (arrival && !isGhost) {
      const justPlacedAt = arrival.at;
      const now = performance.now();
      let elapsed = now - justPlacedAt;
      if (grip && !still) {
        if (landing.current?.at !== justPlacedAt) {
          const { pose, slot, partner, targetId } = grip;
          const seen = pose.targetId === targetId && justPlacedAt - pose.time < 700;
          const hover = new THREE.Vector3(wx, wy + HOVER_HEIGHT, wz);
          const path = grip.guided ? pose.send(targetId, hover, justPlacedAt, arrival.delay)
            : landingFrom(hover, seen ? pose.position : partner ? null : hover, slot);
          landing.current = { at: justPlacedAt, path };
        }
        const path = landing.current.path;
        if ('flightTime' in path) elapsed = path.flightTime(elapsed);
        if (elapsed < path.duration) {
          if ('hold' in path) {
            const load = path.at(elapsed);
            const straight = THREE.MathUtils.smoothstep(elapsed, path.duration * .43, path.duration);
            group.position.copy(load.position);
            group.rotation.y += turnTo(path.twist, 0, straight);
            group.scale.setScalar(THREE.MathUtils.lerp(path.scale, 1, straight));
            path.hold(load, now);
          } else {
            path.move(group.position, elapsed);
          }
          return;
        }
        elapsed -= path.duration;
      }
      let current = press.current;
      // Start the press on the frame that starts the recording, even after a slow frame.
      if (current?.placement !== justPlacedAt && (still || elapsed >= CONTACT_MS)) {
        const lockMs = onContact?.(group.position.clone().project(camera).x) ?? 40;
        current = { placement: justPlacedAt, start: now, lockMs, seated: false };
        press.current = current;
      }
      if (current?.placement === justPlacedAt) {
        const pose = seatPose(CONTACT_MS + now - current.start, still, current.lockMs);
        group.position.y += pose.height;
        if (mitten.current) {
          const release = THREE.MathUtils.smoothstep(now - current.start - current.lockMs, 15, 189);
          const side = grip?.slot === 'A' ? -1 : 1;
          mitten.current.position.set(side * release * 1.65, release * 0.94, 0.62 * release);
          mitten.current.scale.setScalar(1 - release);
          mitten.current.visible = release < 1;
        }
        if (pose.height === 0 && !current.seated) {
          current.seated = true;
          onSeat?.(still);
        }
      } else {
        group.position.y += seatPose(elapsed, still).height;
      }
      const path = landing.current?.path;
      if (grip && path && 'hold' in path && !current?.seated) {
        path.hold({ position: group.position, yaw: grip.pose.yaw }, now);
      }
    }

    // 3. Subtle twinkle for fairy lights / candles in Cozy Night
    if (twinkleRef.current && (isNight || brickKind === 'hearth_fireplace') && !isGhost && !still) {
      const t = clock.getElapsedTime();
      twinkleRef.current.children.forEach((child, idx) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          if (brickKind === 'hearth_fireplace') {
            child.scale.y = 1 + Math.sin(t * 8 + idx * 3) * .25 + Math.sin(t * 17) * .14;
            child.rotation.z = Math.sin(t * 7 + idx) * .25;
          }
          child.material.emissiveIntensity = 1.1 + Math.sin(t * 4.2 + idx * 1.3) * 0.6;
        }
      });
    }
  }, -2);

  const { w, h, d } = def.footprint;

  // A full-height ghost would tint the actual piece in the builder's hands.
  if (ghostMode === 'valid' || ghostMode === 'blocked') {
    const blocked = ghostMode === 'blocked';
    return (
      <group position={[wx, grid.y + .05, wz]} rotation={[0, rotY, 0]}>
        <mesh>
          <boxGeometry args={[w, .05, d]} />
          <meshBasicMaterial color={blocked ? '#a12133' : '#087b68'} />
        </mesh>
        <mesh position={[0, .04, 0]}>
          <boxGeometry args={[w - .13, .05, d - .13]} />
          <meshBasicMaterial color={blocked ? '#ff9881' : '#9bf2ce'} />
        </mesh>
        {!blocked && <LegoStuds w={w} d={d} y={.055} color="#fff6bb" opacity={1} transparent={false} />}
      </group>
    );
  }

  const ghostColor = '#ffb137';

  // Render clean wireframe + translucent ghost silhouette for blueprint targets
  if (isGhost) {
    return (
      <group
        ref={groupRef}
        position={[wx, wy, wz]}
        rotation={[0, rotY, 0]}
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      >
        <group ref={contentRef}>
          <mesh>
            <boxGeometry args={[w - 0.04, h - 0.04, d - 0.04]} />
            <meshStandardMaterial
              color={ghostColor}
              emissive={ghostColor}
              emissiveIntensity={0.48}
              transparent
              opacity={.68}
              depthWrite={false}
            />
          </mesh>
          {/* Crisp outline box */}
          <lineSegments>
            <edgesGeometry args={[new THREE.BoxGeometry(w - 0.02, h - 0.02, d - 0.02)]} />
            <lineBasicMaterial color={ghostColor} transparent opacity={0.95} />
          </lineSegments>
        </group>
      </group>
    );
  }

  // Restoring undefined after a roof lift removes Three's hit test on the mesh.
  const raycastProp = isLiftedRoof ? NOOP_RAYCAST : THREE.Mesh.prototype.raycast;
  const hoverTint = highlightRemovable ? '#ff6b6b' : highlightRecolor ? '#66e0a3' : undefined;

  const renderDetailGeometry = () => {
    if (studded) return <StudBrick kind={brickKind} width={w} variant={variant} night={isNight} />;
    switch (brickKind) {
      case 'light_strip':
        return <LightStrip variant={variant} night={isNight} />;
      case 'gingerbread_base_slab':
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, h * 0.84, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.82} />
            </mesh>
            {/* Whipped icing border rim */}
            <mesh position={[0, h * 0.44, 0]} receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.02, 0.14, d - 0.02]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            <LegoStuds w={w} d={d} y={h * 0.5} color={icing} opacity={1} transparent={false} maxStuds={8} />
          </>
        );

      case 'festive_rug':
        return (
          <>
            <mesh position={[0, -h / 2 + 0.13, 0]} receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.1, 0.24, d - 0.1]} />
              <meshStandardMaterial map={textures!.rug} roughness={0.92} />
            </mesh>
            {/* Cream pixel fringe edges */}
            <mesh position={[0, -h / 2 + 0.07, d / 2 - 0.04]} raycast={raycastProp}>
              <boxGeometry args={[w - 0.2, 0.08, 0.08]} />
              <meshStandardMaterial color={icing} roughness={0.9} />
            </mesh>
            <mesh position={[0, -h / 2 + 0.07, -d / 2 + 0.04]} raycast={raycastProp}>
              <boxGeometry args={[w - 0.2, 0.08, 0.08]} />
              <meshStandardMaterial color={icing} roughness={0.9} />
            </mesh>
          </>
        );

      case 'hearth_fireplace':
        return (
          <>
            {/* Chimney body */}
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.08, h - 0.12, d - 0.06]} />
              <meshStandardMaterial map={textures!.chimney} roughness={0.82} />
            </mesh>
            {/* Frosted mantel shelf */}
            <mesh position={[0, h / 2 - 0.1, 0.08]} castShadow raycast={raycastProp}>
              <boxGeometry args={[w + 0.1, 0.22, d + 0.14]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.5} />
            </mesh>
            {/* Dark firebox recess */}
            <mesh position={[0, -0.32, d / 2 - 0.02]} raycast={raycastProp}>
              <boxGeometry args={[1.05, 0.9, 0.18]} />
              <meshStandardMaterial color="#2a1610" roughness={0.95} />
            </mesh>
            {/* The two flames lean on different beats. */}
            <mesh position={[0, -0.62, d / 2 + 0.05]} raycast={raycastProp}>
              <boxGeometry args={[0.78, 0.22, 0.22]} />
              <meshStandardMaterial color="#4f2614" roughness={0.9} />
            </mesh>
            <group ref={twinkleRef}>
              <mesh position={[-0.16, -0.34, d / 2 + 0.07]} raycast={raycastProp}>
                <sphereGeometry args={[.167, 12, 8]} />
                <meshStandardMaterial
                  color="#ff9924"
                  emissive="#ff7b00"
                  emissiveIntensity={isNight ? 2.1 : 0.7}
                />
              </mesh>
              <mesh position={[0.14, -0.38, d / 2 + 0.08]} raycast={raycastProp}>
                <sphereGeometry args={[.143, 12, 8]} />
                <meshStandardMaterial
                  color="#ffd95c"
                  emissive="#ffba24"
                  emissiveIntensity={isNight ? 2.3 : 0.8}
                />
              </mesh>
            </group>
            {/* Mini stockings hanging on mantel */}
            <mesh position={[-0.55, 0.56, d / 2 + 0.09]} raycast={raycastProp}>
              <boxGeometry args={[0.2, 0.32, 0.12]} />
              <meshStandardMaterial color="#d9383a" roughness={0.7} />
            </mesh>
            <mesh position={[0.55, 0.56, d / 2 + 0.09]} raycast={raycastProp}>
              <boxGeometry args={[0.2, 0.32, 0.12]} />
              <meshStandardMaterial color="#2d6a4f" roughness={0.7} />
            </mesh>
          </>
        );

      case 'mini_christmas_tree':
        return (
          <group position={[0, -1, 0]}>
            <Fir color={primary} height={1.86} />
            <mesh position={[0, 1.86, 0]} raycast={raycastProp}>
              <octahedronGeometry args={[.156]} />
              <meshStandardMaterial color="#ffd966" emissive="#ffbe33" emissiveIntensity={1.6} />
            </mesh>
          </group>
        );

      case 'cozy_armchair':
        return (
          <>
            {/* Seat */}
            <mesh position={[0, -0.52, 0.05]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[0.88, 0.52, 0.82]} />
              <meshStandardMaterial map={textures!.rug} roughness={0.85} />
            </mesh>
            {/* Backrest (on -z so chair faces +z!) */}
            <mesh position={[0, 0.15, -0.32]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.88, 0.92, 0.24]} />
              <meshStandardMaterial map={textures!.rug} roughness={0.85} />
            </mesh>
            {/* Armrests */}
            <mesh position={[-0.38, -0.22, 0.06]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.18, 0.46, 0.78]} />
              <meshStandardMaterial color={primary} roughness={0.85} />
            </mesh>
            <mesh position={[0.38, -0.22, 0.06]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.18, 0.46, 0.78]} />
              <meshStandardMaterial color={primary} roughness={0.85} />
            </mesh>
            {/* Cream pillow */}
            <mesh position={[0, -0.14, -0.1]} raycast={raycastProp}>
              <boxGeometry args={[0.42, 0.34, 0.18]} />
              <meshStandardMaterial color={icing} roughness={0.9} />
            </mesh>
          </>
        );

      case 'cocoa_table':
        return (
          <>
            {/* Tabletop */}
            <mesh position={[0, 0.14, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.12, 0.18, d - 0.12]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.75} />
            </mesh>
            {/* 4 chunky legs */}
            {(
              [
                [-0.32, -0.76],
                [0.32, -0.76],
                [-0.32, 0.76],
                [0.32, 0.76],
              ] as const
            ).map(([lx, lz], idx) => (
              <mesh key={idx} position={[lx, -0.18, lz]} castShadow raycast={raycastProp}>
                <boxGeometry args={[0.16, 0.58, 0.16]} />
                <meshStandardMaterial color={accent} roughness={0.85} />
              </mesh>
            ))}
            {[-1, 1].map(side => (
              <group key={side} position={[0, .355, .38 * side]}>
                <mesh castShadow raycast={raycastProp}>
                  <cylinderGeometry args={[.177, .151, .255, 16]} />
                  <meshStandardMaterial color={side < 0 ? '#c91634' : '#097970'} roughness={.27} />
                </mesh>
                <mesh position={[.157, 0, 0]} raycast={raycastProp}>
                  <torusGeometry args={[.079, .025, 6, 12]} />
                  <meshStandardMaterial color={side < 0 ? '#c91634' : '#097970'} />
                </mesh>
                <mesh position={[0, .126, 0]} raycast={raycastProp}>
                  <cylinderGeometry args={[.141, .14, .025, 16]} />
                  <meshStandardMaterial color="#fff3de" />
                </mesh>
              </group>
            ))}
            <group position={[0, .51, 0]}><Steam cocoa /></group>
          </>
        );

      case 'interior_candlestick':
        return (
          <>
            <mesh position={[0, -0.38, 0]} castShadow raycast={raycastProp}>
              <cylinderGeometry args={[0.26, 0.3, 0.14, 8]} />
              <meshStandardMaterial color="#d49b35" roughness={0.4} metalness={0.35} />
            </mesh>
            <mesh position={[0, -0.05, 0]} castShadow raycast={raycastProp}>
              <cylinderGeometry args={[0.11, 0.12, 0.56, 8]} />
              <meshStandardMaterial color="#fff8e8" roughness={0.55} />
            </mesh>
            <group ref={twinkleRef}>
              <mesh position={[0, 0.34, 0]} raycast={raycastProp}>
                <boxGeometry args={[0.14, 0.24, 0.14]} />
                <meshStandardMaterial
                  color="#ffdf70"
                  emissive="#ffaa22"
                  emissiveIntensity={isNight ? 2.4 : 0.8}
                />
              </mesh>
            </group>
          </>
        );

      case 'gingerbread_back_wall':
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.82} />
            </mesh>
            {/* Piped icing crown & baseboard */}
            <mesh position={[0, h / 2 - 0.12, 0]} raycast={raycastProp}>
              <boxGeometry args={[w + 0.04, 0.2, d + 0.08]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            <mesh position={[0, -h / 2 + 0.12, 0]} raycast={raycastProp}>
              <boxGeometry args={[w + 0.04, 0.2, d + 0.08]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            <LegoStuds w={w} d={d} y={h / 2} color={icing} opacity={1} transparent={false} maxStuds={6} />
          </>
        );

      case 'window_wall_long':
      case 'window_wall': {
        const isLong = brickKind === 'window_wall_long';
        const winPositions = isLong ? [-1.5, 1.5] : [0];
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.82} />
            </mesh>
            {/* Icing top/bottom trim */}
            <mesh position={[0, h / 2 - 0.11, 0]} raycast={raycastProp}>
              <boxGeometry args={[w + 0.04, 0.18, d + 0.08]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            <mesh position={[0, -h / 2 + 0.11, 0]} raycast={raycastProp}>
              <boxGeometry args={[w + 0.04, 0.18, d + 0.08]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            {/* Glowing paned sugar-glass windows on both exterior (+z) & interior (-z) faces */}
            {winPositions.map((wxOff, idx) => (
              <group key={idx} position={[wxOff, 0.12, 0]}>
                <mesh position={[0, 0, d / 2 + 0.02]} raycast={raycastProp}>
                  <boxGeometry args={[1.38, 1.38, 0.12]} />
                  <meshStandardMaterial
                    map={textures!.windowPane}
                    emissive={isNight ? emissive : '#000000'}
                    emissiveIntensity={isNight ? 1.15 : 0}
                    roughness={0.3}
                  />
                </mesh>
                <mesh position={[0, 0, -d / 2 - 0.02]} raycast={raycastProp}>
                  <boxGeometry args={[1.38, 1.38, 0.12]} />
                  <meshStandardMaterial
                    map={textures!.windowPane}
                    emissive={isNight ? emissive : '#000000'}
                    emissiveIntensity={isNight ? 0.9 : 0}
                    roughness={0.3}
                  />
                </mesh>
              </group>
            ))}
          </>
        );
      }

      case 'candy_door_wall':
        return (
          <>
            {/* Gingerbread surrounding wall */}
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.82} />
            </mesh>
            {/* Piped peppermint door arch frame */}
            <mesh position={[0, -0.22, d / 2 + 0.04]} castShadow raycast={raycastProp}>
              <boxGeometry args={[1.48, 2.38, 0.16]} />
              <meshStandardMaterial map={textures!.peppermint} roughness={0.45} />
            </mesh>
            {/* Warm chocolate/candy door leaf */}
            <mesh position={[0, -0.28, d / 2 + 0.09]} raycast={raycastProp}>
              <boxGeometry args={[1.12, 2.08, 0.12]} />
              <meshStandardMaterial color="#6a361a" roughness={0.72} />
            </mesh>
            {/* Little glowing heart window in the door */}
            <mesh position={[0, 0.18, d / 2 + 0.16]} raycast={raycastProp}>
              <boxGeometry args={[0.44, 0.44, 0.06]} />
              <meshStandardMaterial
                color={isNight ? '#ffd26b' : '#b4ddf7'}
                emissive={isNight ? '#ffad33' : '#000000'}
                emissiveIntensity={isNight ? 1.4 : 0}
                roughness={0.25}
              />
            </mesh>
            {/* Brass candy doorknob */}
            <mesh position={[0.36, -0.35, d / 2 + 0.2]} raycast={raycastProp}>
              <boxGeometry args={[0.16, 0.16, 0.14]} />
              <meshStandardMaterial color="#f5c653" roughness={0.35} metalness={0.4} />
            </mesh>
          </>
        );

      case 'corner_icing_pillar':
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w * 0.92, h, d * 0.92]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.42} />
            </mesh>
            {/* Candy stud beads stacked up the pillar */}
            {[-0.9, 0, 0.9].map((py, i) => (
              <mesh key={i} position={[0, py, 0]} raycast={raycastProp}>
                <boxGeometry args={[w + 0.08, 0.22, d + 0.08]} />
                <meshStandardMaterial color={i % 2 === 0 ? accent : '#d9383a'} roughness={0.4} />
              </mesh>
            ))}
          </>
        );

      case 'candy_window_sill':
        return (
          <>
            <mesh position={[0, 0.08, -0.2]} castShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.1, 0.34, 0.56]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
            <Holly color={primary} />
          </>
        );

      case 'door_wreath':
        return <Holly wreath color={primary} />;

      case 'roof_slope_panel':
      case 'roof_upper_panel':
        return (
          <>
            {/* Chunky LEGO stepped pitched roof: lower at -x (outer eaves), higher at +x (inner peak) */}
            <mesh position={[-0.45, -0.12, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[1.1, 0.68, d]} />
              <meshStandardMaterial map={textures!.snowRoof} roughness={0.74} />
            </mesh>
            <mesh position={[0.45, 0.14, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[1.1, 0.72, d]} />
              <meshStandardMaterial map={textures!.snowRoof} roughness={0.74} />
            </mesh>
            {/* Snowy scalloped royal-icing overhang along eaves */}
            <mesh position={[-0.94, -0.34, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.26, 0.34, d + 0.14]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.42} />
            </mesh>
            <mesh position={[0.45, 0.52, 0]} raycast={raycastProp}>
              <boxGeometry args={[1.06, 0.12, d]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
          </>
        );

      case 'roof_gable_wall':
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.82} />
            </mesh>
            {/* Decorative icing scallop line */}
            <mesh position={[0, -h / 2 + 0.12, 0]} raycast={raycastProp}>
              <boxGeometry args={[w + 0.06, 0.18, d + 0.1]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
          </>
        );

      case 'roof_gable_peak':
        return (
          <>
            {/* Lower gable core */}
            <mesh position={[0, -0.35, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, 1.15, d]} />
              <meshStandardMaterial map={textures!.snowRoof} roughness={0.75} />
            </mesh>
            {/* Upper pitched crest */}
            <mesh position={[0, 0.45, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w * 0.62, 0.78, d]} />
              <meshStandardMaterial map={textures!.snowRoof} roughness={0.72} />
            </mesh>
            {/* Frosted snow blanket along crest */}
            <mesh position={[0, 0.88, 0]} raycast={raycastProp}>
              <boxGeometry args={[w * 0.66, 0.16, d + 0.08]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.42} />
            </mesh>
          </>
        );

      case 'brick_chimney':
        return (
          <>
            <mesh castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w * 0.84, h - 0.2, d * 0.84]} />
              <meshStandardMaterial map={textures!.chimney} roughness={0.82} />
            </mesh>
            {/* Thick snowy frosting chimney cap */}
            <mesh position={[0, h / 2 - 0.14, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[w * 0.98, 0.34, d * 0.98]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.42} />
            </mesh>
            {/* Dark soot flue opening */}
            <mesh position={[0, h / 2 + 0.04, 0]} raycast={raycastProp}>
              <boxGeometry args={[w * 0.5, 0.08, d * 0.5]} />
              <meshStandardMaterial color="#2b2024" roughness={0.95} />
            </mesh>
          </>
        );

      case 'icing_ridge_trim':
        return (
          <>
            <mesh position={[0, -0.22, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.92, 0.44, d]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.4} />
            </mesh>
            {/* Piped royal-icing pearls along the ridge */}
            {[-1.5, -0.5, 0.5, 1.5].map((pz, idx) => (
              <mesh key={idx} position={[0, 0.12, pz]} castShadow raycast={raycastProp}>
                <boxGeometry args={[0.56, 0.34, 0.56]} />
                <meshStandardMaterial color={idx % 2 === 0 ? primary : accent} roughness={0.38} />
              </mesh>
            ))}
          </>
        );

      case 'rooftop_gumdrop':
      case 'gumdrop_cluster':
        return (
          <>
            <mesh position={[0, -0.1, 0]} castShadow raycast={raycastProp}>
              <cylinderGeometry args={[0.28, 0.42, 0.68, 8]} />
              <meshStandardMaterial color={primary} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.25, 0]} raycast={raycastProp}>
              <boxGeometry args={[0.3, 0.12, 0.3]} />
              <meshStandardMaterial color={icing} roughness={0.4} />
            </mesh>
            {brickKind === 'gumdrop_cluster' && (
              <>
                <mesh position={[-0.28, -0.24, 0.24]} castShadow raycast={raycastProp}>
                  <cylinderGeometry args={[0.16, 0.24, 0.42, 8]} />
                  <meshStandardMaterial color="#d9383a" roughness={0.35} />
                </mesh>
                <mesh position={[0.28, -0.24, -0.2]} castShadow raycast={raycastProp}>
                  <cylinderGeometry args={[0.16, 0.24, 0.42, 8]} />
                  <meshStandardMaterial color="#ffbe55" roughness={0.35} />
                </mesh>
              </>
            )}
          </>
        );

      case 'eaves_fairy_lights': {
        const bulbColors =
          colorVariant === 'warm_starlight'
            ? ['#ffd97d', '#fff4cc', '#ffbe55', '#ffd97d', '#fff4cc', '#ffbe55']
            : colorVariant === 'mint_berry_twinkle'
              ? ['#6ff5c8', '#ff7bb6', '#ffffff', '#6ff5c8', '#ff7bb6', '#ffffff']
              : ['#ff5252', '#ffd15c', '#5ce696', '#6ec6ff', '#ff7bb6', '#ffd15c'];
        return (
          <>
            {/* Dark evergreen wire */}
            <mesh position={[0, 0.15, 0]} raycast={raycastProp}>
              <boxGeometry args={[w, 0.12, 0.14]} />
              <meshStandardMaterial color={primary} roughness={0.8} />
            </mesh>
            <group ref={twinkleRef}>
              {[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((bx, idx) => (
                <mesh key={idx} position={[bx, -0.08, 0]} raycast={raycastProp}>
                  <boxGeometry args={[0.26, 0.3, 0.26]} />
                  <meshStandardMaterial
                    color={bulbColors[idx % bulbColors.length]!}
                    emissive={bulbColors[idx % bulbColors.length]!}
                    emissiveIntensity={isNight ? 1.8 : 0.22}
                    roughness={0.3}
                  />
                </mesh>
              ))}
            </group>
          </>
        );
      }

      case 'gumdrop_garden_border':
        return (
          <>
            {/* Frosted snow base rail */}
            <mesh position={[0, -0.34, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, 0.26, 0.72]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.5} />
            </mesh>
            {/* Three jewel gumdrops */}
            {[-0.95, 0, 0.95].map((gx, i) => (
              <mesh key={i} position={[gx, 0.04, 0]} castShadow raycast={raycastProp}>
                <cylinderGeometry args={[0.22, 0.34, 0.56, 8]} />
                <meshStandardMaterial
                  color={[primary, '#d9383a', '#ffbe55'][i % 3]!}
                  roughness={0.35}
                />
              </mesh>
            ))}
          </>
        );

      case 'peppermint_candy_cane':
        return <CandyCane color={primary} />;

      case 'snowy_pine_tree':
        return <group position={[0, -h / 2, 0]}><Fir color={primary} height={h} /></group>;

      case 'pixel_snowman':
        return <SnowFriend color={primary} />;

      case 'candy_mailbox':
        return (
          <>
            {/* Striped post */}
            <mesh position={[0, -0.32, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.28, 1.32, 0.28]} />
              <meshStandardMaterial map={textures!.peppermint} roughness={0.45} />
            </mesh>
            {/* Festive mailbox box */}
            <mesh position={[0, 0.54, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.66, 0.58, 0.88]} />
              <meshStandardMaterial color={primary} roughness={0.48} />
            </mesh>
            {/* Snowy cap */}
            <mesh position={[0, 0.86, 0]} raycast={raycastProp}>
              <boxGeometry args={[0.7, 0.12, 0.92]} />
              <meshStandardMaterial color={icing} roughness={0.45} />
            </mesh>
            {/* Little red flag */}
            <mesh position={[0.38, 0.68, 0.08]} raycast={raycastProp}>
              <boxGeometry args={[0.08, 0.36, 0.18]} />
              <meshStandardMaterial color="#ffd15c" roughness={0.4} />
            </mesh>
          </>
        );

      case 'yard_lantern':
        return <group position={[0, -h / 2, 0]}><Lantern glow={emissive} /></group>;

      case 'porch_step':
        return (
          <>
            <mesh position={[0, -0.22, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w, 0.52, d]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.06, 0]} receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w + 0.04, 0.12, d + 0.04]} />
              <meshStandardMaterial map={textures!.icing} roughness={0.45} />
            </mesh>
          </>
        );

      case 'chocolate_fence':
        return (
          <>
            {[-0.68, 0, 0.68].map((fx, i) => (
              <group key={i} position={[fx, 0, 0]}>
                <mesh castShadow raycast={raycastProp}>
                  <boxGeometry args={[0.28, 0.92, 0.24]} />
                  <meshStandardMaterial map={textures!.gingerbread} roughness={0.78} />
                </mesh>
                <mesh position={[0, 0.48, 0]} raycast={raycastProp}>
                  <boxGeometry args={[0.32, 0.12, 0.28]} />
                  <meshStandardMaterial color={icing} roughness={0.45} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, -0.05, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.1, 0.18, 0.16]} />
              <meshStandardMaterial color={accent} roughness={0.8} />
            </mesh>
          </>
        );

      case 'gift_pile':
        return (
          <>
            <mesh position={[0, -0.45, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.88, 0.88, 0.88]} />
              <meshStandardMaterial map={textures!.gift} roughness={0.45} />
            </mesh>
            <mesh position={[0.04, 0.34, -0.04]} rotation={[0, 0.22, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.64, 0.64, 0.64]} />
              <meshStandardMaterial color={accent} roughness={0.45} />
            </mesh>
            <mesh position={[0.04, 0.72, -0.04]} raycast={raycastProp}>
              <boxGeometry args={[0.32, 0.16, 0.32]} />
              <meshStandardMaterial color="#ffd15c" roughness={0.35} />
            </mesh>
          </>
        );

      case 'snow_bench':
        return (
          <>
            <mesh position={[0, -0.1, 0]} castShadow receiveShadow raycast={raycastProp}>
              <boxGeometry args={[w - 0.1, 0.2, 0.72]} />
              <meshStandardMaterial map={textures!.gingerbread} roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.04, 0]} raycast={raycastProp}>
              <boxGeometry args={[w - 0.14, 0.1, 0.68]} />
              <meshStandardMaterial color={icing} roughness={0.5} />
            </mesh>
            <mesh position={[-0.72, -0.34, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.24, 0.34, 0.62]} />
              <meshStandardMaterial color={accent} roughness={0.82} />
            </mesh>
            <mesh position={[0.72, -0.34, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.24, 0.34, 0.62]} />
              <meshStandardMaterial color={accent} roughness={0.82} />
            </mesh>
          </>
        );

      case 'star_topper':
        return (
          <group ref={twinkleRef}>
            <mesh position={[0, -0.55, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.22, 0.8, 0.22]} />
              <meshStandardMaterial color={accent} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.18, 0]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.78, 0.78, 0.26]} />
              <meshStandardMaterial
                color={primary}
                emissive="#ffd25a"
                emissiveIntensity={isNight ? 1.9 : 0.35}
                roughness={0.3}
              />
            </mesh>
            <mesh position={[0, 0.18, 0]} rotation={[0, 0, Math.PI / 4]} castShadow raycast={raycastProp}>
              <boxGeometry args={[0.72, 0.72, 0.24]} />
              <meshStandardMaterial
                color={primary}
                emissive="#ffd25a"
                emissiveIntensity={isNight ? 1.9 : 0.35}
                roughness={0.3}
              />
            </mesh>
          </group>
        );

      case 'peppermint_swirl_disc':
        return (
          <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow raycast={raycastProp}>
            <cylinderGeometry args={[0.42, 0.42, 0.28, 12]} />
            <meshStandardMaterial map={textures!.peppermint} roughness={0.35} />
          </mesh>
        );

      default:
        return (
          <mesh castShadow receiveShadow raycast={raycastProp}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
        );
    }
  };

  return (
    <group
      ref={groupRef}
      position={[wx, wy, wz]}
      rotation={[0, rotY, 0]}
      onClick={isLiftedRoof ? undefined : onClick}
      onPointerOver={isLiftedRoof ? undefined : onPointerOver}
      onPointerOut={isLiftedRoof ? undefined : onPointerOut}
    >
      {arrival && !still && (
        <group position={[0, .12 - h / 2, 0]} rotation={[0, -rotY, 0]}>
          <SnapBurst key={arrival.at} press={press} x={wx} z={wz}
            base={getRotatedFootprint(def.footprint, rotation)} />
        </group>
      )}
      {grip && !grip.guided && !still && (
        <group rotation={[0, -rotY, 0]}>
          <group ref={mitten}>
            <HandGrip slot={grip.slot} width={getRotatedFootprint(def.footprint, rotation).w} height={h} />
          </group>
        </group>
      )}
      <group ref={contentRef}>
        {renderDetailGeometry()}
        {hoverTint && (
          <lineSegments raycast={NOOP_RAYCAST}>
            <edgesGeometry args={[new THREE.BoxGeometry(w + 0.08, h + 0.08, d + 0.08)]} />
            <lineBasicMaterial color={hoverTint} />
          </lineSegments>
        )}
      </group>
    </group>
  );
}
