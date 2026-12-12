import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { housePlans } from '../lib/housePlans';
import { albumStatus, districts, recordFinish, townStatus } from '../lib/album';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: store.get.bind(store), setItem: store.set.bind(store) });
});
afterEach(() => vi.unstubAllGlobals());

it('opens each neighborhood as a group and needs each distinct house to advance', () => {
  expect(districts.map(d => d.plans.length)).toEqual([1, 1, 2, 2, 3, 3, 4, 5]);
  expect(districts.flatMap(d => d.plans)).toEqual(housePlans);
  for (const district of districts) {
    const unfinished = albumStatus().filter(e => e.open && !e.finished);
    expect(unfinished.map(e => e.plan)).toEqual(district.plans);
    for (const plan of [...district.plans].reverse()) {
      expect(townStatus().district).toBe(district);
      recordFinish(plan);
      recordFinish(plan);
    }
  }
  expect(townStatus().finished).toBe(21);
  expect(townStatus().next).toBeUndefined();
  expect(store.size).toBe(21);
});

it('credits a guest without skipping the unfinished town and honors previous unlocks', () => {
  store.set('ginger:finished:v1:cottage', '1');
  expect(townStatus().next?.id).toBe('beacon');
  recordFinish(housePlans[3]!);
  expect(townStatus().next?.id).toBe('beacon');
  expect(albumStatus()[3]?.open).toBe(true);
  expect(albumStatus()[4]?.open).toBe(false);
  recordFinish(housePlans[1]!);
  expect(townStatus().next?.id).toBe('mill');
  recordFinish(housePlans[2]!);
  expect(townStatus().next?.id).toBe('hive');
});
