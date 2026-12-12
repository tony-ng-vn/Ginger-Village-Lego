import { MathUtils, type BufferAttribute } from 'three';
import type { LastPress } from './builderGesture';

export type GarlandPress = LastPress & { times?: Partial<Record<'A' | 'B', number>> };

const travelMs = 580;
const { lerp, smoothstep } = MathUtils;

function sweepEnvelope(age: number) {
  return smoothstep(age, 0, 70) * (1 - smoothstep(age, travelMs, travelMs + 140));
}

function softEdge(distance: number, width: number) {
  return 1 - smoothstep(Math.abs(distance), 0, width);
}

// Without a press clock, paint steady fairy lights for reduced motion.
export function writeGarlandGlow(colors: BufferAttribute, seconds = 0, press?: GarlandPress, now = 0) {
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
    const ambient = .51 + (press ? .12 * Math.sin(i * 2 + seconds * 2) : 0);
    const ruby = sweepA * softEdge(u - headA, .225);
    const teal = sweepB * softEdge(u - headB, .225);
    const wave = Math.max(ruby, teal);
    const whiteCore = smoothstep(wave, .65, 1);
    const tint = wave * (1 - whiteCore);
    const tealShare = teal / (ruby + teal || 1);
    const honey = meeting * softEdge(u - meetingAt, .21);

    // Blend the colors under one brightness cap so overlapping glows stay soft.
    const brightness = lerp(ambient + .54 * wave, 1.24, honey);
    const red = lerp(1, lerp(1, .12, tealShare), tint);
    const green = lerp(lerp(.65, .85, whiteCore), lerp(.2, .91, tealShare), tint);
    const blue = lerp(lerp(.32, .57, whiteCore), lerp(.28, .76, tealShare), tint);
    colors.setXYZ(i,
      brightness * lerp(red, 1, honey),
      brightness * lerp(green, .72, honey),
      brightness * lerp(blue, .32, honey));
  }
  colors.needsUpdate = true;
}
