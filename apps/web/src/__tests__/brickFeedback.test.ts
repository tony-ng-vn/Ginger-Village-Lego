import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { carryPoint } from '../three/coords';
import { seatPose, contactSound } from '../lib/brickFeedback';

describe('Seating a brick', () => {
  it('keeps a brick above the front of the board while dragging it to the back row', () => {
    const camera = new PerspectiveCamera(40, 480 / 854, 0.4, 180);
    camera.position.set(3.8, 21, 17);
    camera.lookAt(0, 0.65, 0);
    camera.updateMatrixWorld();
    for (const y of [-0.76, -0.32, 0, 0.4, 0.82]) {
      const part = new Vector3(-3, 1.22, -3.5);
      carryPoint(part, camera, 0.4, y);
      expect(part.y).toBeGreaterThanOrEqual(1.219);
      part.project(camera);
      expect(part.x).toBeCloseTo(0.4);
      expect(part.y).toBeCloseTo(y);
    }
  });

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
