import { useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ProjectedSurprise, SurpriseAnchor } from '@gingerbread/domain';
import { rotationToRadians, studToWorldCenter } from './coords';

interface SurpriseMeshProps {
  surprise: ProjectedSurprise;
  isNight: boolean;
  roofLifted: boolean;
  onSelect: (surprise: ProjectedSurprise) => void;
}

export function SurpriseMesh({
  surprise,
  isNight,
  roofLifted,
  onSelect,
}: SurpriseMeshProps) {
  const shimmerRef = useRef<THREE.Group>(null);
  const badgeRef = useRef<THREE.Group>(null);
  const [wx, wy, wz] = studToWorldCenter(surprise.grid);
  const rotY = rotationToRadians(surprise.rotation);

  // Interior Surprises are most clickable when roof is lifted or before roof exists,
  // but still visible whenever camera peeks in!
  const isWaitingForPartner = surprise.canUnwrap || surprise.isSealed;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (shimmerRef.current) {
      shimmerRef.current.rotation.y = t * 1.4;
      shimmerRef.current.position.y = Math.sin(t * 2.6) * 0.08;
    }
    if (badgeRef.current) {
      badgeRef.current.position.y = 0.62 + Math.sin(t * 3.1) * 0.08;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(surprise);
  };

  const renderVessel = () => {
    switch (surprise.vessel) {
      case 'photo_frame':
        return (
          <group position={[0, -0.08, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.64, 0.72, 0.14]} />
              <meshStandardMaterial color="#d49b35" roughness={0.35} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.08]}>
              <boxGeometry args={[0.48, 0.54, 0.04]} />
              <meshStandardMaterial
                color={surprise.isWrapped ? '#ffd97d' : '#fffaf0'}
                emissive={surprise.isWrapped ? '#ffbe55' : '#000000'}
                emissiveIntensity={surprise.isWrapped ? 0.55 : 0}
              />
            </mesh>
          </group>
        );
      case 'folded_letter':
        return (
          <group position={[0, -0.22, 0]} rotation={[0, 0.25, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.68, 0.14, 0.48]} />
              <meshStandardMaterial color="#fff8e8" roughness={0.55} />
            </mesh>
            {/* Red wax holiday seal */}
            <mesh position={[0, 0.1, 0]}>
              <cylinderGeometry args={[0.11, 0.11, 0.06, 8]} />
              <meshStandardMaterial
                color="#d9383a"
                emissive={surprise.isWrapped ? '#ff595e' : '#000000'}
                emissiveIntensity={surprise.isWrapped ? 0.4 : 0}
              />
            </mesh>
          </group>
        );
      case 'mailbox_note':
        return (
          <group position={[0, -0.1, 0]}>
            <mesh castShadow rotation={[0, 0, 0.2]}>
              <boxGeometry args={[0.56, 0.36, 0.14]} />
              <meshStandardMaterial color="#fff6e0" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.04, 0.09]}>
              <boxGeometry args={[0.16, 0.16, 0.05]} />
              <meshStandardMaterial color="#d9383a" roughness={0.4} />
            </mesh>
          </group>
        );
      case 'keepsake_box':
      default:
        return (
          <group position={[0, -0.14, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.62, 0.56, 0.62]} />
              <meshStandardMaterial color="#c93647" roughness={0.45} />
            </mesh>
            {/* Golden ribbon bands */}
            <mesh>
              <boxGeometry args={[0.66, 0.58, 0.16]} />
              <meshStandardMaterial color="#ffd15c" roughness={0.35} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.16, 0.58, 0.66]} />
              <meshStandardMaterial color="#ffd15c" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.35, 0]}>
              <boxGeometry args={[0.28, 0.14, 0.28]} />
              <meshStandardMaterial color="#ffd15c" roughness={0.3} />
            </mesh>
          </group>
        );
    }
  };

  return (
    <group position={[wx, wy, wz]} rotation={[0, rotY, 0]} onClick={handleClick}>
      {renderVessel()}
      {/* Orbiting golden sparkles when wrapped */}
      {surprise.isWrapped && (
        <group ref={shimmerRef} raycast={() => null}>
          {[0, 1, 2, 3].map((idx) => {
            const a = (idx / 4) * Math.PI * 2;
            return (
              <mesh key={idx} position={[Math.cos(a) * 0.52, 0.22 + (idx % 2) * 0.2, Math.sin(a) * 0.52]}>
                <boxGeometry args={[0.12, 0.12, 0.12]} />
                <meshBasicMaterial color={surprise.isSealed ? '#8ecae6' : '#ffe27a'} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Floating indicator pill when relevant (waiting to unwrap or sealed) */}
      {(isWaitingForPartner || surprise.canEdit) && (surprise.layer === 'exterior' || roofLifted) && (
        <group ref={badgeRef} position={[0, 0.72, 0]}>
          <Html center distanceFactor={16} style={{ pointerEvents: 'none' }}>
            <div
              className={`surprise-3d-tag ${
                surprise.isSealed
                  ? 'sealed'
                  : surprise.canUnwrap
                    ? 'unwrap'
                    : 'authored'
              } ${isNight ? 'night' : ''}`}
            >
              {surprise.isSealed
                ? 'Sealed · Lights On'
                : surprise.canUnwrap
                  ? 'Tap to Unwrap!'
                  : 'Your Surprise'}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}

interface SurpriseAnchorPadProps {
  anchor: SurpriseAnchor;
  occupied: boolean;
  selected: boolean;
  onSelect: (anchor: SurpriseAnchor) => void;
}

export function SurpriseAnchorPad({
  anchor,
  occupied,
  selected,
  onSelect,
}: SurpriseAnchorPadProps) {
  const [wx, wy, wz] = studToWorldCenter(anchor.grid);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (ringRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 4.2) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }
  });

  if (occupied) return null;

  return (
    <group
      position={[wx, wy - 0.35, wz]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(anchor);
      }}
    >
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.25, 0.46, 16]} />
        <meshBasicMaterial
          color={selected ? '#49d98b' : '#ffd166'}
          side={THREE.DoubleSide}
          transparent
          opacity={0.92}
        />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[0.32, 0.32, 0.32]} />
        <meshStandardMaterial
          color={selected ? '#49d98b' : '#ffbe55'}
          emissive={selected ? '#49d98b' : '#ffaa33'}
          emissiveIntensity={0.6}
          transparent
          opacity={0.78}
        />
      </mesh>
      <Html center position={[0, 0.85, 0]} distanceFactor={18} style={{ pointerEvents: 'none' }}>
        <div className={`anchor-3d-label ${selected ? 'selected' : ''}`}>{anchor.label}</div>
      </Html>
    </group>
  );
}
