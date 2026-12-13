import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { Parts, red, cream, wood, dark, pink, gold, teal, ink, snow } from './plans/parts';

const coats = [snow, '#e86a20', '#bf7c45', '#bd7440', ink, '#8d5741', '#657592', '#a88891'];
export const visitors = ['rabbit', 'fox', 'bear', 'reindeer', 'penguin', 'owl', 'kitten', 'mouse'];

function makeVisitor(index: number) {
  const head = new Parts();
  const body = new Parts();
  const fur = coats[index]!;
  const scarf = index % 2 ? teal : red;
  const bird = index === 4 || index === 5;
  const nose = bird ? gold : index === 3 ? red : index === 0 || index > 5 ? '#c85860' : dark;
  body.ball(fur, 0, .52, 0, .49, .54, .45);
  body.ball(cream, 0, .46, .21, .38, .4, .28);
  body.ring(scarf, 0, .88, 0, .425, .123);
  body.block(scarf, .22, .66, .466, .19, .51, .115, .18);
  body.block(cream, .25, .51, .527, .19, .064, .02, .18);
  if (index === 1) {
    body.ball(fur, -.51, .42, -.2, .35, .63, .31, .91);
    body.ball(cream, -.93, .72, -.2, .235, .35, .21, .91);
  }
  if (index === 0) body.ball(snow, -.42, .23, -.18, .24);
  head.ball(fur, 0, 0, 0, .71, .61, .62);
  for (const side of [-1, 1]) {
    body.ball(bird ? gold : fur, side * .26, .12, .24, .2, .135, .26);
    body.ball(fur, side * .447, .587, .11, .134, .258, .121, side * .42);
    if (index === 0 || index === 3) {
      const scale = index === 0 ? 1 : .53;
      for (const front of [false, true]) {
        head.ball(front ? '#ffadab' : fur, side * (.32 + (1 - scale) * .59), .815 * scale,
          front ? .111 : 0, front ? .105 : .18, (front ? .445 : .564) * scale, front ? .06 : .157,
          -side * (index === 0 ? .155 : .9));
      }
      if (index === 3) {
        head.rod(wood, [side * .24, .44, -.09], [side * .44, 1.03, -.09], .08, .054);
        head.rod(wood, [side * .35, .75, -.09], [side * .62, .86, -.09], .06);
      }
    } else if (index === 2 || index === 7) {
      const r = index === 7 ? .34 : .214;
      head.ball(fur, side * .47, .445, 0, r);
      head.ball('#ef9e8c', side * .47, .445, .09, .715 * r);
    } else if (!bird) {
      head.rod(fur, [side * .407, .34, .021], [side * .598, .847, 0], .253, .034);
      head.rod('#ffac92', [side * .435, .39, .178], [side * .554, .713, .08], .117, .013);
    }
    if (bird || index === 1) {
      head.ball(cream, side * .232, bird ? -.04 : -.206, .436, .349, bird ? .39 : .214, .176);
    }
    const eye = bird ? .098 : .076;
    head.ball('#241727', side * .253, .026, bird ? .611 : .577, eye, eye * 1.1, .056);
    head.ball(snow, side * .253 - .018, .062, bird ? .662 : .625, .023);
    head.ball(pink, side * .385, -.106, bird ? .59 : .511, .078, .043, .036);
  }
  if (!bird) head.ball(cream, 0, -.147, .562, .209, .146, .12);
  head.ball(nose, 0, -.092, .675, index === 3 ? .106 : .071, bird ? .078 : .051, .054);
  return { head: head.finish()!, body: body.finish()! };
}

export function WinterVisitor({ index, walking = false }: { index: number; walking?: boolean }) {
  const model = useMemo(() => makeVisitor(index), [index]);
  useEffect(() => () => {
    model.head.dispose();
    model.body.dispose();
  }, [model]);
  const root = useRef<Group>(null!);
  const face = useRef<Group>(null!);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime;
    const beat = (t + index * 3.75) % 8;
    root.current.position.y = !walking && !still && beat < 1 ? .216 * Math.abs(Math.sin(beat * Math.PI * 2)) : 0;
    face.current.rotation.y = still ? 0 : .32 * Math.sin(.98 * t + index);
    face.current.rotation.z = still ? -.09 : .143 * Math.sin(1.48 * t + index);
  });
  return (
    <group ref={root}>
      <mesh geometry={model.body} castShadow={!walking}>
        <meshStandardMaterial vertexColors roughness={.6} />
      </mesh>
      <group ref={face} position={[0, 1.41, .058]} rotation={[-.28, 0, 0]}>
        <mesh geometry={model.head} castShadow={!walking}>
          <meshStandardMaterial vertexColors roughness={.48} />
        </mesh>
      </group>
    </group>
  );
}
