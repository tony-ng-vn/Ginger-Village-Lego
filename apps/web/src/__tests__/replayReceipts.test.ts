import { afterEach, expect, it, vi } from 'vitest';
import { ReplayReceipts } from '../lib/replayReceipts';

afterEach(() => vi.useRealTimers());

it('folds the moves already seen into the next save and sends one receipt when play stops', async () => {
  vi.useFakeTimers();
  const send = vi.fn(async (n: number) => n);
  const receipts = new ReplayReceipts(send);
  for (let n = 1; n <= 50; n += 2) {
    receipts.saw(n);
    expect(receipts.next).toBe(n);
    receipts.confirm(n + 1);
    receipts.saw(n + 1);
    await vi.advanceTimersByTimeAsync(1400);
  }
  expect(send).not.toHaveBeenCalled();
  receipts.saw(51);
  receipts.saw(52);
  receipts.saw(51);
  await vi.advanceTimersByTimeAsync(1600);
  expect(send.mock.calls).toEqual([[52]]);
  expect(receipts.next).toBeUndefined();
});

it('never acknowledges a partner during a replay until the last frame or an explicit skip', async () => {
  vi.useFakeTimers();
  const send = vi.fn(async (n: number) => n);
  const receipts = new ReplayReceipts(send);
  receipts.pause();
  receipts.saw(18);
  expect(receipts.next).toBeUndefined();
  receipts.flush();
  await vi.advanceTimersByTimeAsync(5000);
  expect(send).not.toHaveBeenCalled();
  receipts.finish(15);
  expect(send.mock.calls).toEqual([[18]]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(send).toHaveBeenCalledOnce();
});

it('flushes a final receipt on exit and retries a failed save without forgetting a later move', async () => {
  vi.useFakeTimers();
  const send = vi.fn(async (n: number) => n).mockRejectedValueOnce(Error('offline'));
  const receipts = new ReplayReceipts(send);
  receipts.saw(4);
  receipts.flush();
  expect(send.mock.calls).toEqual([[4]]);
  await vi.advanceTimersByTimeAsync(10);
  expect(receipts.next).toBe(4);
  receipts.saw(6);
  receipts.flush();
  await vi.advanceTimersByTimeAsync(10000);
  expect(send.mock.calls).toEqual([[4], [6]]);
  expect(receipts.next).toBeUndefined();
});

it('keeps new moves pending when an older receipt arrives late', async () => {
  vi.useFakeTimers();
  let resolve!: (seq: number) => void;
  const delayed = new Promise<number>(done => { resolve = done; });
  const send = vi.fn(async (n: number) => n).mockReturnValueOnce(delayed);
  const receipts = new ReplayReceipts(send);
  receipts.saw(2);
  receipts.flush();
  receipts.flush();
  receipts.saw(3);
  resolve(2);
  await vi.advanceTimersByTimeAsync(0);
  expect(receipts.next).toBe(3);
  await vi.advanceTimersByTimeAsync(1600);
  expect(send.mock.calls).toEqual([[2], [3]]);
});
