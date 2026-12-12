import { expect, it } from 'vitest';
import { housePlans, planBook, landmarkStage } from '../lib/housePlans';
import { makeLandmark } from '../three/plans/landmarks';

it('builds every landmark in the clearing and keeps each one to three draws or fewer', () => {
  const outlines = new Set<string>();
  for (const plan of housePlans.slice(1)) {
    const model = makeLandmark(plan.id);
    const parts = [model.fixed, model.moving, model.glass].filter((part) => part !== null);
    expect(model.fixed, plan.name).toBeTruthy();
    expect(!!model.moving, plan.name).toBe(!!model.motion);
    let vertices = 0;
    for (const part of parts) {
      part.computeBoundingBox();
      const { min, max } = part.boundingBox!;
      const dx = part === model.moving ? model.pivot[0] : 0;
      const dy = part === model.moving ? model.pivot[1] : 0;
      expect(Math.max(Math.abs(min.x + dx), Math.abs(max.x + dx)), plan.id).toBeLessThan(9.2);
      expect(max.y + dy, plan.id).toBeLessThan(17);
      vertices += part.getAttribute('position').count;
      part.dispose();
    }
    expect(vertices / 3, plan.name).toBeLessThan(31000);
    const { min, max } = model.fixed!.boundingBox!;
    outlines.add([min.x, max.x, max.y, min.z, max.z].map((x) => x.toFixed(1)).join(','));
  }
  expect(outlines.size).toBe(20);
});

it('seats each addition only once both builders have finished that page', () => {
  const book = planBook(housePlans[1]!);
  const bricks = book.map(t => ({ targetId: t.targetId, brickId: 'house-beacon-' + t.targetId }));
  expect(landmarkStage(bricks.slice(0, 89))).toBe(0);
  expect(landmarkStage(bricks.slice(0, 90))).toBe(1);
  expect(landmarkStage(bricks.slice(0, 118))).toBe(2);
  expect(landmarkStage(bricks.slice(0, 213))).toBe(2);
  const last = bricks[213]!;
  expect(landmarkStage(bricks, { [last.brickId]: { at: 10, delay: 0 } })).toBe(2);
  expect(landmarkStage(bricks)).toBe(3);
});

it('gives every house a different street front before its roof goes up', () => {
  const fronts = new Set<string>();
  for (const plan of housePlans.slice(1)) {
    const front = makeLandmark(plan.id, 1).fixed!;
    front.computeBoundingBox();
    const { min, max } = front.boundingBox!;
    expect(max.y, plan.id).toBeLessThan(4.65);
    fronts.add([min.x, max.x, max.y, front.attributes.position!.count].join(','));
    front.dispose();
  }
  expect(fronts.size).toBe(20);
});
