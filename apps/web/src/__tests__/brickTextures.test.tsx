// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BrickMesh } from '../three/BrickMesh';
import { clearPixelTextureCache } from '../lib/pixelTextures';
import { testRoot } from './testRoot';

it('uses just the wrapping pattern for a gift and reuses it at night', async () => {
  const root = testRoot();
  const canvases = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  try {
    for (const isNight of [false, true]) {
      await act(async () => {
        root.render(<BrickMesh brickKind="gift_pile" colorVariant="berry_glaze" rotation={0}
          layer="exterior" grid={{ x: 0, y: 0, z: 0 }} isNight={isNight} />);
      });
      expect(canvases).toHaveBeenCalledTimes(1);
    }
  } finally {
    act(() => root.unmount());
    canvases.mockRestore();
    clearPixelTextureCache();
  }
});
