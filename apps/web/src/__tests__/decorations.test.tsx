// @vitest-environment jsdom
import { BRICK_CATALOG } from "@gingerbread/domain";
import { Box3 } from "three";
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

it('seats every free decoration on its support without entering the next cell', async () => {
  const root = testRoot();
  const canvases = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  try {
    for (const part of BRICK_CATALOG.filter(p => p.introducedInStage === 'free_remix' || p.brickKind === 'candy_mailbox')) {
      let store!: ReturnType<typeof root.render>;
      await act(async () => {
        store = root.render(<BrickMesh brickKind={part.brickKind} colorVariant={part.defaultColorVariant}
          rotation={90} layer={part.defaultLayer} grid={{ x: 8, y: 1, z: 8 }} isNight={false} />);
      });
      const scene = store.getState().scene;
      const { min, max } = new Box3().setFromObject(scene, true);
      const { w, d, h } = part.footprint;
      expect.soft(min.y, part.brickKind).toBeCloseTo(1, 4);
      expect.soft(Math.min(min.x, min.z, d - max.x, w - max.z, 1 + h - max.y), part.brickKind).toBeGreaterThanOrEqual(-.0001);
      if (part.brickKind === 'gift_pile') {
        const boxes: Box3[] = [];
        scene.traverse(obj => { if (obj.type === 'Mesh') boxes.push(new Box3().setFromObject(obj)); });
        boxes.sort((a, b) => a.min.y - b.min.y);
        for (const [i, box] of boxes.slice(1).entries()) expect.soft(box.min.y).toBeCloseTo(boxes[i]!.max.y, 4);
      }
    }
  } finally {
    act(() => root.unmount());
    canvases.mockRestore();
    clearPixelTextureCache();
  }
});
