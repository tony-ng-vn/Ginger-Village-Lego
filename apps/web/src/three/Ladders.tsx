import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedMesh, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BuilderTrack } from './builderTrack';
import type { Ladder } from './workPath';
import { wool } from './Mitten';

const timber = new RoundedBoxGeometry(1, 1, 1, 1, .105);
const caramel = '#be6d31';
const maple = '#ffcd7f';
const snow = '#fff6dc';

// Rungs, rails and the work board share one draw call and one shadow.
export function Ladders({ track }: { track: BuilderTrack }) {
  const model = useRef<InstancedMesh>(null!);
  const last = useRef<Ladder[]>();
  const block = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);
  const ribbon = track.base.side < 0 ? wool.A : wool.B;
  useFrame(({ gl }) => {
    const mesh = model.current;
    if (last.current === track.ladders) return;
    last.current = track.ladders;
    let i = 0;
    for (const { x, z, bottom, top, yaw } of track.ladders) {
      block.rotation.y = yaw;
      const dx = Math.sin(yaw);
      const dz = Math.cos(yaw);
      function part(side: number, y: number, forward: number, w: number, h: number, d: number, paint: string) {
        if (i >= mesh.instanceMatrix.count) return;
        block.position.set(x + side * dz + forward * dx, y, z + forward * dz - side * dx);
        block.scale.set(w, h, d);
        block.updateMatrix();
        mesh.setMatrixAt(i, block.matrix);
        mesh.setColorAt(i, color.set(paint));
        i++;
      }
      const height = top - bottom;
      for (const sign of [-1, 1]) {
        const edge = sign * .43;
        part(edge, bottom + height / 2, .29, .136, height, .166, caramel);
        part(edge, bottom + .075, .29, .19, .15, .21, ribbon);
        part(edge, top - .18, .29, .158, .1, .18, snow);
        part(edge, top - .32, .29, .16, .14, .18, ribbon);
      }
      const steps = Math.ceil(height / .5);
      for (let j = 1; j < steps; j++) {
        part(0, bottom + j * height / steps - .05, .225, .86, .102, .26, maple);
      }
      part(0, top - .07, 0, 1.12, .14, .84, caramel);
      part(0, top - .035, -.4, 1.1, .073, .085, maple);
    }
    mesh.count = i;
    mesh.visible = i > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    gl.shadowMap.needsUpdate = true;
  }, -.8);
  return (
    <instancedMesh ref={model} args={[timber, undefined, 384]} frustumCulled={false} castShadow receiveShadow>
      <meshStandardMaterial roughness={.71} />
    </instancedMesh>
  );
}
