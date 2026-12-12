// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createFirGeometry } from './Fir';
import { createSnowbankGeometry } from './Valley';

describe('winter clearing geometry', () => {
  it('keeps the decorated fir dimensions within a smaller triangle budget', () => {
    const tree = createFirGeometry('#11604e');
    const position = tree.getAttribute('position');
    const vertex = new Vector3();
    const bounds = new Box3();
    for (const index of new Set(tree.index!.array)) {
      bounds.expandByPoint(vertex.fromBufferAttribute(position, index));
    }
    expect(bounds.min.toArray()).toEqual([
      expect.closeTo(-1.099258, 5),
      expect.closeTo(-.025, 5),
      expect.closeTo(-1.114702, 5),
    ]);
    expect(bounds.max.toArray()).toEqual([
      expect.closeTo(1.099258, 5),
      expect.closeTo(4.08, 5),
      expect.closeTo(1.2324, 5),
    ]);
    expect(tree.index!.count / 3).toBeLessThanOrEqual(6600);
  });

  it('keeps the snow fade without submitting fully transparent faces', () => {
    const snow = createSnowbankGeometry();
    const color = snow.getAttribute('color');
    const index = snow.index!;
    let invisible = 0;
    let faded = 0;
    for (let i = 0; i < index.count; i += 3) {
      const alpha = Math.max(
        color.getW(index.getX(i)),
        color.getW(index.getX(i + 1)),
        color.getW(index.getX(i + 2)),
      );
      if (alpha === 0) invisible++;
      if (alpha > 0 && alpha < 1) faded++;
    }
    expect(faded).toBeGreaterThan(0);
    expect(invisible).toBe(0);
  });
});
