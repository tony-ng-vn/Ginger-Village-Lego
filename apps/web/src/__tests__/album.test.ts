import { expect, it, vi } from 'vitest';
import { housePlans } from '../lib/housePlans';
import { albumStatus, nextPlan, recordFinish } from '../lib/album';

it('opens only the next house after a shared finish, including a guest who joined late', () => {
  const [base, light, mill, cap, hive] = housePlans;
  const status = () => albumStatus().filter(entry => entry.open).map(entry => entry.plan);
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  expect(status()).toEqual([base]);
  recordFinish(base!);
  recordFinish(base!);
  expect(status()).toEqual([base, light]);
  recordFinish(cap!);
  expect(status()).toEqual([base, light, cap, hive]);
  expect(albumStatus().find(entry => entry.plan === mill)?.finished).toBe(false);
  expect(nextPlan(housePlans.at(-1)!)).toBeUndefined();
  expect(storage.size).toBe(2);
  vi.unstubAllGlobals();
});
