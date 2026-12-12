import { describe, expect, it } from 'vitest';
import { seatPose, contactSound } from '../lib/brickFeedback';

describe('Seating a brick', () => {
  it('keeps the brick rigid, locks after first contact and skips travel in reduced motion', () => {
    let previous = Infinity;
    let contacts = 0;
    for (let t = 0; t <= 350; t += 5) {
      const pose = seatPose(t, false);
      expect(pose.height).toBeLessThanOrEqual(previous);
      expect(pose.height).toBeGreaterThanOrEqual(0);
      if (pose.contact && previous > 0.18) contacts++;
      expect(pose.contact).toBe(pose.height <= 0.18);
      previous = pose.height;
    }
    expect(contacts).toBe(1);
    expect(previous).toBe(0);
    expect(seatPose(0, true)).toEqual({ height: 0, contact: true });
  });

  it.each([44100, 48000])('gives the latch two transients and room for a partner at %i Hz', (rate) => {
    const samples = contactSound('snap', rate, 2, 15);
    const peak = (ms: number, end: number) =>
      samples.slice(ms * rate / 1000, end * rate / 1000).reduce((max, s) => Math.max(max, Math.abs(s)), 0);
    expect(peak(0, 6)).toBeGreaterThan(0.08);
    expect(peak(0, 6)).toBeLessThan(peak(16, 32));
    expect(peak(0, 140)).toBeLessThanOrEqual(0.5);
    expect(peak(90, 120)).toBeLessThan(0.01);
    expect(samples).not.toEqual(contactSound('snap', rate, 4, 15));
    expect(samples).not.toEqual(contactSound('snap', rate, 2, 16));
  });
});
