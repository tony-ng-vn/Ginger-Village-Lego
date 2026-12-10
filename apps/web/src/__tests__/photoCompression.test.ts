import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTO_EDGE_PX,
  compressSurprisePhoto,
  computeScaledDimensions,
} from '../lib/photoCompression';

describe('photoCompression helpers', () => {
  it('preserves dimensions when longest edge is within 1280px', () => {
    expect(computeScaledDimensions(800, 600)).toEqual({ width: 800, height: 600 });
    expect(computeScaledDimensions(1280, 720)).toEqual({ width: 1280, height: 720 });
  });

  it('scales landscape and portrait photos down preserving aspect ratio', () => {
    expect(computeScaledDimensions(2560, 1280, MAX_PHOTO_EDGE_PX)).toEqual({
      width: 1280,
      height: 640,
    });
    expect(computeScaledDimensions(1500, 3000, MAX_PHOTO_EDGE_PX)).toEqual({
      width: 640,
      height: 1280,
    });
  });

  it('rejects non-positive image dimensions', () => {
    expect(() => computeScaledDimensions(0, 100)).toThrow(/positive/);
    expect(() => computeScaledDimensions(200, -10)).toThrow(/positive/);
  });

  it('rejects unsupported non-image MIME types before canvas work', async () => {
    const badBlob = new Blob(['not an image'], { type: 'application/pdf' });
    await expect(compressSurprisePhoto(badBlob)).rejects.toThrow(/JPEG, PNG, or WebP/);
  });
});
