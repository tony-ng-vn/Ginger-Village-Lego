import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CircleGeometry, Color, Float32BufferAttribute, LatheGeometry, MathUtils,
  Matrix4, Vector2, type Group, type InstancedMesh, type MeshBasicMaterial, type MeshStandardMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useReducedMotion } from '../lib/useReducedMotion';

type PlaceGuideProps = {
  w: number;
  h: number;
  d: number;
  aligned?: () => boolean;
};

const waiting = {
  glaze: new Color('#ffd39a'),
  glow: new Color('#784215'),
  icing: new Color('#fff1cc'),
};
const fitted = {
  glaze: new Color('#a4efda'),
  glow: new Color('#1c614b'),
  icing: new Color('#e0ffed'),
};

const rimSegments = 20;
const ignoreRaycast = () => null;

function glazedShell(w: number, h: number, d: number) {
  const inset = Math.min(.04, w / 8, h / 8, d / 8);
  const shell = new RoundedBoxGeometry(w - inset, h - inset, d - inset, 2, .12);
  const points = shell.getAttribute('position');
  const normals = shell.getAttribute('normal');
  const colors = new Float32BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; i++) {
    const height = MathUtils.smoothstep(points.getY(i), -h / 2, h / 2);
    const up = normals.getY(i);
    // The baked highlight follows the rounded shoulder by day and at night.
    const shoulder = MathUtils.smoothstep(up, .03, .58) * (1 - MathUtils.smoothstep(up, .8, 1));
    const shade = .47 + .38 * height;
    colors.setXYZ(i, shade + .52 * shoulder, .68 * shade + .76 * shoulder, .37 * shade + .96 * shoulder);
  }
  return shell.setAttribute('color', colors);
}

function socketRim() {
  // The dark rim foot and inner edge keep the cream lip legible on snow and icing.
  const profile = [
    [.36, -.012, .19], [.354, .024, .34], [.321, .074, .84], [.287, .09, 1],
    [.254, .079, .88], [.221, .043, .46], [.213, .012, .21],
  ] as const;
  const rim = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), rimSegments);
  const count = rim.getAttribute('position').count;
  const colors = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) {
    const shade = profile[i % profile.length]![2];
    colors.setXYZ(i, shade, shade, shade);
  }
  return rim.setAttribute('color', colors);
}

// Keep the guide's material programs alive between pickups. This group is
// never drawn. Three can link its shaders as the book opens without waiting
// for their status on the first tap.
export function PrepareGuide() {
  const { gl, camera, scene } = useThree();
  const sample = useRef<Group>(null);
  useEffect(() => {
    if (sample.current) gl.compile(sample.current, camera, scene);
  }, [gl, camera, scene]);
  return <group ref={sample} visible={false}>
    <PlaceGuide w={1} h={1} d={1} />
  </group>;
}

export function PlaceGuide({ w, h, d, aligned }: PlaceGuideProps) {
  const still = useReducedMotion();
  const shell = useMemo(() => glazedShell(w, h, d), [w, h, d]);
  const rim = useMemo(socketRim, []);
  const seat = useMemo(() => new CircleGeometry(.228, rimSegments)
    .rotateX(-Math.PI / 2).translate(0, .025, 0), []);
  const glaze = useRef<MeshStandardMaterial>(null);
  const icing = useRef<MeshBasicMaterial>(null);
  const mint = useRef<MeshBasicMaterial>(null);
  const sockets = useRef<InstancedMesh>(null);
  const seated = useRef<InstancedMesh>(null);
  const fit = useRef(0);
  // Each ring marks a grid cell, including on furniture with no molded studs.
  const columns = Math.max(1, Math.floor(w));
  const rows = Math.max(1, Math.floor(d));
  const count = columns * rows;
  const top = h / 2 - Math.min(.018, h / 16);
  const socketScale = Math.min(1, w, d);

  useEffect(() => () => shell.dispose(), [shell]);
  useEffect(() => () => {
    rim.dispose();
    seat.dispose();
  }, [rim, seat]);

  useLayoutEffect(() => {
    if (!sockets.current || !seated.current) return;
    const matrix = new Matrix4().makeScale(socketScale, socketScale, socketScale);
    let index = 0;
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < columns; x++) {
        matrix.setPosition(x - (columns - 1) / 2, top, z - (rows - 1) / 2);
        sockets.current.setMatrixAt(index, matrix);
        seated.current.setMatrixAt(index, matrix);
        index++;
      }
    }
    for (const mesh of [sockets.current, seated.current]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [columns, rows, top, socketScale]);

  useFrame((_, delta) => {
    if (!glaze.current || !icing.current || !mint.current || !seated.current) return;
    const goal = aligned?.() ? 1 : 0;
    const next = still ? goal : MathUtils.damp(fit.current, goal, 20, Math.min(delta, .05));
    const amount = Math.abs(next - goal) < .002 ? goal : next;
    const showSeats = amount > 0;
    if (fit.current === amount && seated.current.visible === showSeats) return;
    fit.current = amount;

    glaze.current.color.lerpColors(waiting.glaze, fitted.glaze, amount);
    glaze.current.emissive.lerpColors(waiting.glow, fitted.glow, amount);
    icing.current.color.lerpColors(waiting.icing, fitted.icing, amount);
    // The socket centers fill in as the piece fits, so the cue has a change in shape.
    seated.current.visible = showSeats;
    mint.current.opacity = amount * .94;
  });

  return (
    <>
      {/* Keep the parent hit area rectangular, including the rounded-away corners. */}
      <mesh visible={false}>
        <boxGeometry args={[w, h, d]} />
        <meshBasicMaterial />
      </mesh>
      <mesh geometry={shell} raycast={ignoreRaycast}>
        <meshStandardMaterial ref={glaze} color={waiting.glaze} emissive={waiting.glow}
          emissiveIntensity={.55} vertexColors roughness={.29} transparent opacity={.61} depthWrite={false} />
      </mesh>
      <instancedMesh ref={sockets} args={[rim, undefined, count]} raycast={ignoreRaycast}>
        <meshBasicMaterial ref={icing} color={waiting.icing} vertexColors toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={seated} args={[seat, undefined, count]} raycast={ignoreRaycast}
        visible={false} renderOrder={1}>
        <meshBasicMaterial ref={mint} color="#b0f6d8" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}
