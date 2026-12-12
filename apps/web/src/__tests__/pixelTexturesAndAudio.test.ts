import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cozyAudio } from '../lib/audio';
import { clearPixelTextureCache, getPixelTexture } from '../lib/pixelTextures';
import {
  getVillageHousePlacement,
  gridToWorldCenter,
  rotationToRadians,
  worldToGridCell,
} from '../three/coords';

describe('pixelTextures, audio, and 3D coordinates', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      return {
        fillStyle: '',
        fillRect: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearPixelTextureCache();
    cozyAudio.setMuted(false);
  });

  it('keeps pixel edges sharp up close and filters distant patterns between mip levels', () => {
    const texA = getPixelTexture('gingerbread', '#B66B36', '#8E4B20', '#FFF8EC');
    const texB = getPixelTexture('gingerbread', '#B66B36', '#8E4B20', '#FFF8EC');
    const texC = getPixelTexture('peppermint', '#D93644', '#FFFDF9', '#FFF8F0');

    expect(texA).toBe(texB);
    expect(texA).not.toBe(texC);
    expect(texA.magFilter).toBe(THREE.NearestFilter);
    expect(texA.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(texA.generateMipmaps).toBe(true);
    expect(texA.colorSpace).toBe(THREE.SRGBColorSpace);
  });

  it('keeps Web Audio synthesizer safe in headless environments and respects mute before any interaction', () => {
    expect(cozyAudio.isMuted()).toBe(false);
    cozyAudio.setMuted(true);
    expect(cozyAudio.isMuted()).toBe(true);
    expect(() => cozyAudio.playContact('snap')).not.toThrow();
    expect(() => cozyAudio.playDoorbell()).not.toThrow();
    expect(() => cozyAudio.playUnwrapSparkle()).not.toThrow();
    expect(() => cozyAudio.playLightsOnFinale()).not.toThrow();

    expect(cozyAudio.toggleMute()).toBe(false);
    expect(() => cozyAudio.playSnowSparkles()).not.toThrow();
    expect(cozyAudio.setMuted(true)).toBe(true);
  });

  it('ends the walk with the heart chord once and skips it if a builder mutes the song', () => {
    vi.useFakeTimers();
    const chord = vi.spyOn(cozyAudio, 'playWindowChord');
    try {
      cozyAudio.playLightsOnFinale();
      vi.advanceTimersByTime(5200);
      expect(chord).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1700);
      expect(chord).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
      cozyAudio.playLightsOnFinale();
      vi.advanceTimersByTime(1000);
      cozyAudio.setMuted(true);
      vi.advanceTimersByTime(8000);
      expect(chord).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      cozyAudio.setMuted(true);
      vi.useRealTimers();
    }
  });

  it('maps 16x16 Plot stud grid to centered Three.js world coordinates cleanly', () => {
    expect(gridToWorldCenter({ x: 4, y: 0, z: 4 }, { w: 8, h: 1, d: 4 }, 0)).toEqual([0, 0.5, -2]);
    expect(gridToWorldCenter({ x: 11, y: 1, z: 5 }, { w: 6, h: 3, d: 1 }, 90)).toEqual([3.5, 2.5, 0]);
    expect(rotationToRadians(90)).toBeCloseTo(Math.PI / 2);
    expect(worldToGridCell(-7.5, 7.5)).toEqual({ x: 0, z: 15 });

    const p0 = getVillageHousePlacement(0, 4);
    const p1 = getVillageHousePlacement(1, 4);
    expect(p1.position[0]).toBeGreaterThan(p0.position[0]);
  });
});
