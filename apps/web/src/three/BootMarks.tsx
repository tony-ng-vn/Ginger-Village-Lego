import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, InstancedMesh, LinearFilter, MathUtils, Object3D } from 'three';
import { printLife, printLimit, type SnowTrail } from './snowTrail';

// A shallow blue hollow with a rim of powder catching the light.
function impression() {
  const edge = 32;
  const pixels = new Uint8Array(edge * edge * 4);
  for (let j = 0; j < edge; j++) {
    for (let i = 0; i < edge; i++) {
      const x = (i + .5) / edge * 2 - 1;
      const y = (j + .5) / edge * 2 - 1;
      const r = Math.hypot(x, y);
      const lip = MathUtils.smoothstep(r, .54, .82);
      const alpha = (1 - MathUtils.smoothstep(r, .69, 1)) * (.34 + .14 * y);
      pixels.set([37 + 215 * lip, 39 + 216 * lip, 102 + 153 * lip, 255 * alpha], (j * edge + i) * 4);
    }
  }
  const texture = new DataTexture(pixels, edge, edge);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const sole = impression();

export function BootMarks({ trail }: { trail: SnowTrail }) {
  const mesh = useRef<InstancedMesh>(null!);
  const stamp = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const marks = mesh.current;
    marks.count = trail.prints.length;
    if (!marks.count) return;
    trail.prints.forEach((print, i) => {
      const age = clock.elapsedTime - print.time;
      const size = print.size * (1 - MathUtils.smoothstep(age, 1.2, printLife));
      stamp.position.set(print.x, .046, print.z);
      stamp.rotation.set(-Math.PI / 2, print.yaw, 0, 'YXZ');
      stamp.scale.set(.208 * size, .262 * size, 1);
      stamp.updateMatrix();
      marks.setMatrixAt(i, stamp.matrix);
    });
    marks.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, printLimit]}
      frustumCulled={false} raycast={() => null} renderOrder={-3}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial map={sole} transparent depthWrite={false} />
    </instancedMesh>
  );
}
