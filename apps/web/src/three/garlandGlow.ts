import { MathUtils, type BufferAttribute } from 'three';
import type { LastPress } from './builderGesture';

const travelMs = 580;
const { lerp, smoothstep } = MathUtils;

function sweepEnvelope(age: number) {
  return smoothstep(age, 0, 70) * (1 - smoothstep(age, travelMs, travelMs + 140));
}

function softEdge(distance: number, width: number) {
  return 1 - smoothstep(Math.abs(distance), 0, width);
}

// Without a press clock, paint steady fairy lights for reduced motion.
export function writeGarlandGlow(colors: BufferAttribute, seconds = 0, press?: LastPress, now = 0) {
  const ageA = now - (press?.times?.A ?? (press?.slot === 'A' ? press.time : -Infinity));
  const ageB = now - (press?.times?.B ?? (press?.slot === 'B' ? press.time : -Infinity));
  const gap = Math.abs(ageA - ageB);
  let meeting = 0;
  let meetingAt = .5;
  let sweepFade = 1;

  if (ageA >= 0 && ageB >= 0 && gap < 440) {
    // The heads meet when their distances from opposite ends add up to the wire length.
    const sinceMeeting = (ageA + ageB - travelMs) / 2;
    const blend = 1 - smoothstep(gap, 300, 440);
    meetingAt = .5 + (ageA - ageB) / (2 * travelMs);
    meeting = blend * smoothstep(sinceMeeting, -95, 95) * (1 - smoothstep(sinceMeeting, 95, 390));
    sweepFade = 1 - blend * smoothstep(sinceMeeting, 20, 230);
  }

  const sweepA = sweepEnvelope(ageA) * sweepFade;
  const sweepB = sweepEnvelope(ageB) * sweepFade;
  const headA = ageA / travelMs;
  const headB = 1 - ageB / travelMs;

  for (let i = 0; i < colors.count; i++) {
    const u = i / (colors.count - 1);
    const ambient = .24 + (press ? .069 * Math.sin(i * 2 + seconds * 2) : 0);
    const ruby = sweepA * softEdge(u - headA, .225);
    const teal = sweepB * softEdge(u - headB, .225);
    const wave = Math.max(ruby, teal);
    const whiteCore = smoothstep(wave, .8, 1);
    const tint = smoothstep(wave, 0, .58) * (1 - whiteCore);
    const tealShare = teal / (ruby + teal || 1);
    const honey = meeting * softEdge(u - meetingAt, .21);

    // Blend the colors under one brightness cap so overlapping glows stay soft.
    const brightness = lerp(ambient + .78 * wave, 1.21, honey);
    const red = lerp(1, lerp(1, .055, tealShare), tint);
    const green = lerp(lerp(i % 4 === 2 ? .13 : .54, .84, whiteCore), lerp(.05, .97, tealShare), tint);
    const blue = lerp(lerp(.066, .54, whiteCore), lerp(.09, .66, tealShare), tint);
    colors.setXYZ(i,
      brightness * lerp(red, 1, honey),
      brightness * lerp(green, .56, honey),
      brightness * lerp(blue, .105, honey));
  }
  colors.needsUpdate = true;
}
