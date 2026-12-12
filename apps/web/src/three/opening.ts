import { pickupFeet, station } from './builderWalk';
import { MathUtils, Vector3 } from 'three';

const { lerp, smoothstep } = MathUtils;
const left = station(-1, false, false, false);
const right = station(1, false, false, false);

// Keep the doorway on the same sightline as the heart between the builders.
export function openingFrame(width: number, height: number) {
  const wide = width >= height * 1.12;
  return {
    center: width * (wide ? .706 : .5),
    floor: wide ? height * .895 : Math.min(height * .775, height - 122),
    zoom: wide ? Math.min(width * .076, height * .115) : Math.min(width * .134, height * .088),
  };
}

export function opening(seconds: number, still: boolean) {
  const t = still ? 5 : seconds % 12;
  const scale = .69;
  const together = smoothstep(t, 3.07, 3.24) - smoothstep(t, 8.35, 8.87);
  const glow = smoothstep(t, 3.24, 3.54) - smoothstep(t, 7.93, 8.35);
  const pulse = Math.sin(Math.PI * smoothstep(t, 3.24, 3.94));
  const lift = smoothstep(t, 4, 5.35) - smoothstep(t, 6.84, 7.93);
  function half(side: number) {
    const begin = side === 1 ? 1.37 : .94;
    const approach = smoothstep(t, begin, 3.05) - smoothstep(t, 8.82, 10.95);
    const x = lerp(lerp(1.86, .795, approach), scale, together);
    const sway = Math.sin(approach * Math.PI * 4);
    const y = 1.04 + .042 * sway - .061 * pulse + .082 * lift;
    const yaw = -side * (.59 + approach * .41 + .043 * sway - lift * .09);
    const position = new Vector3(side * x, y, .92 + .11 * lift);
    return {
      position, yaw, feet: pickupFeet(side < 0 ? left : right, position, yaw),
      turn: -side * .23 * (1 - approach),
      roll: side * (.068 * sway + .058 * (1 - approach)),
    };
  }
  return { left: half(-1), right: half(1), scale, glow, pulse, lift };
}
