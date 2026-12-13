import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CylinderGeometry, LatheGeometry, MathUtils, PlaneGeometry, Vector2, type BufferGeometry, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Lantern, glowMap } from './Lanterns';
import { drift, pawprint } from './welcome';
import { Fir } from './Fir';
import { getVillageHousePlacement } from './coords';
import { biscuit, paint, randomSequence } from './miniatures';
import { Parts, red, snow, wood } from './plans/parts';

// Each stretch is anchored to an address. Crossing a page boundary never moves
// the trees behind the house in view. One batch covers both sides of the lane.
function treeLine(front: boolean) {
  const random = randomSequence(front ? 114 : 1983);
  const shapes: BufferGeometry[] = [];
  for (let i = 0; i < (front ? 11 : 24); i++) {
    const x = -11 + (front ? i * 2 : (i % 8) * 2.75) + random() * 1.8;
    const z = front ? 21 + random() * 5 : -19 - Math.floor(i / 8) * 4 - random() * 3;
    const h = (front ? .76 : .87) + random() * (front ? .57 : .85);
    const trunk = new CylinderGeometry(.11 * h, .17 * h, 1.42 * h, 6);
    shapes.push(paint(trunk.translate(x, .63 * h, z), '#66352b'));
    const tint = random() > .48 ? '#205256' : '#153b44';
    for (let tier = 0; tier < 4; tier++) {
      const r = (1.55 - tier * .32) * h;
      // A rolled edge lets the snow catch the light, even on the distant trees.
      const part = new LatheGeometry([
        new Vector2(0, 0), new Vector2(r, -.12), new Vector2(r * .93, .37 * h),
        new Vector2(r * .78, .53 * h), new Vector2(0, 1.68 * h),
      ], 12);
      const pos = part.getAttribute('position');
      const colors = paint(part, tint).getAttribute('color');
      for (let k = 0; k < pos.count; k++) {
        const band = k % 5;
        const lobe = Math.floor(k / 5) % 2;
        if (band >= 3) colors.setXYZ(k, .82, .91, .99);
        if (band >= 1 && band <= 3 && lobe) {
          pos.setXYZ(k, pos.getX(k) * .8, pos.getY(k) + .21 * h, pos.getZ(k) * .8);
        }
      }
      part.computeVertexNormals();
      shapes.push(part.rotateY(tier * 1.4).translate(x, (.81 + tier * .95) * h, z));
    }
  }
  return mergeGeometries(shapes)!;
}

function gate() {
  const p = new Parts();
  // Three cookie steps meet the top of the snow, with icing along each tread.
  for (let i = 0; i < 3; i++) {
    const h = (i + 1) * .25;
    const z = 10.05 - i * .58;
    p.block(wood, 0, h / 2, z, 2.83 - i * .1, h, .61);
    p.block('#fff2d6', 0, h, z, 2.87 - i * .1, .07, .63);
  }
  for (const side of [-1, 1]) {
    // Keep the front path clear for visitors and the camera.
    for (let i = 0; i < 6; i++) {
      const x = side * (1.92 + i * 1.12);
      p.block('#964821', x, .33, 9.17, .236, .716, .23);
      p.ball(snow, x, .725, 9.17, .194, .132, .179);
      p.ball(snow, x + .32, .018, 9.13, .73, .19 + .08 * Math.cos(i * 3), .48);
    }
    p.block(wood, side * 4.72, .436, 9.17, 5.6, .146, .152);
    p.block('#ebf6ff', side * 4.72, .527, 9.17, 5.6, .092, .181);
    for (let i = 0; i < 3; i++) {
      p.ball(red, side * (2.1 + i * .192), .27, 9.5, .126);
      p.ball('#187053', side * (2.02 + i * .22), .292, 9.48, .17, .073, .144, side * .4);
    }
    for (let i = 0; i < 4; i++) {
      p.ball('#e4eef9', side * (6.8 + i * .78), .008, -9.39, 1.35, .35 + .12 * (i % 3), .83);
    }
  }
  // Little tracks lead from the lane to the steps. They sit in shallow impressions.
  for (let i = 0; i < 9; i++) {
    const { x, z, a } = pawprint(i);
    p.ball('#b2c4d9', x, .016, z, .148, .026, .168);
    for (let j = -1; j <= 1; j++) {
      p.ball('#a9b8ce', x - .192 * Math.sin(a) + .1 * j * Math.cos(a), .018,
        z - .184 * Math.cos(a) - .1 * j * Math.sin(a), .05, .017, .051);
    }
  }
  return p.finish()!;
}

function powder() {
  const field = new PlaneGeometry(22, 105, 32, 96).rotateX(-Math.PI / 2);
  const tint = paint(field, '#eaf4ff').getAttribute('color');
  const vertices = field.getAttribute('position');
  const uvs = field.getAttribute('uv');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i);
    const distance = drift(z);
    const billow = .28 * Math.sin(.86 * x + z * .71) + .46 * Math.cos(.57 * x - z * .53);
    const seam = Math.min(1, (11 - Math.abs(x)) / 3);
    const grain = Math.sin(x * 4.5 - z) * Math.cos(z * 3 + x);
    vertices.setY(i, distance * (1 + billow * seam) + .017 * grain * seam);
    const light = seam * (.15 * billow + .036 * grain) - distance * .23;
    tint.setXYZ(i, .81 + light, .894 + light * .77, .98 + light * .43);
    uvs.setXY(i, x / 2, z / 2);
  }
  field.computeVertexNormals();
  return field;
}

// The repeated pattern, trees and furniture share their GPU buffers across all pages.
const north = treeLine(false), south = treeLine(true), border = gate(), field = powder();
export function SnowLane({ offset, count }: { offset: number; count: number }) {
  const addresses = useMemo(() => Array.from({ length: count + 6 }, (_, i) => offset + i - 3), [offset, count]);
  const back = useRef<Group>(null!);
  const front = useRef<Group>(null!);
  useFrame(({ camera }) => {
    // Lower the near treeline as the camera swings through it. A narrow phone
    // puts the lens far beyond the trees, even on the close-up of the door.
    const z = camera.matrixWorld.elements[10]!;
    back.current.scale.y = 1 - MathUtils.smoothstep(-z, .06, .42);
    front.current.scale.y = 1 - MathUtils.smoothstep(z, .06, .42);
    back.current.visible = back.current.scale.y > 0;
    front.current.visible = front.current.scale.y > 0;
  });
  const stretch = (geometry: BufferGeometry) => addresses.map(i => {
    const { position: [x, , z] } = getVillageHousePlacement(i);
    return <mesh key={i} position={[x, 0, z * .33]} geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={.86} />
    </mesh>;
  });
  return <group position-y={-.75}>
    <group ref={back}>{stretch(north)}</group>
    <group ref={front}>{stretch(south)}</group>
    {addresses.map(i => <mesh key={i} position-x={getVillageHousePlacement(i).position[0]} geometry={field} receiveShadow>
      <meshStandardMaterial vertexColors roughness={.97} bumpMap={biscuit} bumpScale={.049} />
    </mesh>)}
  </group>;
}

export function FrontGarden({ night }: { night: boolean }) {
  return <group position={[0, -.75, 0]}>
    <mesh geometry={border} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.88} />
    </mesh>
    <group position={[-8.4, 0, -10.36]}><Fir height={4.72} /></group>
    <group position={[8.55, 0, -9.93]}><Fir height={5.65} color="#195357" /></group>
    <group position={[7.61, 0, 9.32]}>
      <Lantern glow={night ? '#ffaf54' : '#ffd394'} />
      {night && <mesh position={[0, .013, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[6, 6]} />
        <meshBasicMaterial transparent depthWrite={false} blending={AdditiveBlending} map={glowMap}
          color="#ffae50" opacity={.64} />
      </mesh>}
    </group>
  </group>;
}
