import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { carryPoint } from '../three/coords';
import { CONTACT_MS, recordedTake, seatPose } from '../lib/brickFeedback';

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

  it('lifts the hanging tip of the heart window clear of the book on a phone', () => {
    const camera = new PerspectiveCamera(40, 480 / 854, 0.4, 180);
    camera.position.setFromSphericalCoords(30.25, Math.PI / 2 - 0.64, 0.35);
    camera.position.y += 5.3;
    camera.setViewOffset(480, 854, 0, 52, 480, 854);
    camera.lookAt(0, 5.3, 0);
    camera.updateMatrixWorld();
    const center = new Vector3(-1, 7.22, 3.5);
    const bounds = new Box3(new Vector3(-1, -1.3, -0.5), new Vector3(1, 0.7, 0.8));
    const pageEdge = 1 - 2 * 695 / 854;
    carryPoint(center, camera, 0.48, pageEdge + 2 * 46 / 854, bounds, pageEdge);
    const tip = center.clone().add(new Vector3(1, -1.3, 0.8)).project(camera);
    expect(tip.y).toBeGreaterThanOrEqual(pageEdge - 0.0001);
    expect(center.project(camera).x).toBeCloseTo(0.48);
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

  it.each([1, 2, 6])('seats a %i stud brick on the loudest click in each recording', (studs) => {
    const wav = readFileSync('src/assets/brick-foley.wav');
    const rate = wav.readUInt32LE(24);
    const pcm = wav.indexOf('data') + 8;
    const offsets = new Set<number>();
    for (let i = 0; i < 6; i++) {
      const take = recordedTake('snap', i, studs);
      offsets.add(take.offset);
      const start = pcm + Math.round(take.offset * rate) * 2;
      let peak = 0;
      let peakFrame = 0;
      for (let frame = 0; frame < Math.round(take.duration * rate); frame++) {
        const sample = Math.abs(wav.readInt16LE(start + frame * 2));
        if (sample > peak) {
          peak = sample;
          peakFrame = frame;
        }
      }
      const clickMs = 1000 * peakFrame / rate / take.rate;
      expect(clickMs).toBeGreaterThan(20);
      expect(clickMs).toBeLessThan(80);
      expect(seatPose(CONTACT_MS + clickMs - 1, false, take.lockMs).height).toBeGreaterThan(0);
      expect(seatPose(CONTACT_MS + clickMs + 1, false, take.lockMs).height).toBe(0);
    }
    expect(offsets.size).toBe(6);
  });
});

it('uses one deeper recorded click for the whole heart regardless of past moves', () => {
  const take = recordedTake('join', 0, 4);
  const normal = recordedTake('snap', 0, 4);
  expect(take).toEqual(recordedTake('join', 5, 4));
  expect(take.offset).toBe(normal.offset);
  expect(take.rate).toBeLessThan(normal.rate);
  expect(take.lockMs * take.rate).toBeCloseTo(normal.lockMs * normal.rate);
});
