// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import {
  createInitialPlotState, getStageTargets, placeBrick, projectPlotForBuilder, roomChanges,
  type WsServerMessage,
} from '@gingerbread/domain';
import { browserSync } from '../lib/browserSync';
import { executePlotCommand } from '../lib/api';

const now = '2026-12-12T00:00:00.000Z';
const initial = createInitialPlotState({ plotId: 'snow', publicId: 'snow', creatorNickname: 'Ruby', now });
const first = getStageTargets(1)[0]!;
const move = {
  type: 'place_brick', actorSlot: 'A', brickId: 'first', targetId: first.targetId,
  brickKind: first.brickKind, grid: first.grid, rotation: first.requiredRotation,
} as const;

function fixture() {
  const saved = placeBrick(initial, { ...move, now });
  if (!saved.ok) throw Error(saved.error.message);
  return {
    base: projectPlotForBuilder(initial, 'A'),
    final: projectPlotForBuilder(saved.value.state, 'A'),
    changes: roomChanges(saved.value.state, 'A', 0)!,
  };
}

it('rebuilds a command reply from its original view and accepts full replies from older rooms', async () => {
  const { base, final, changes } = fixture();
  const full = { plot: final, emittedEvents: changes.events };
  const send = vi.fn().mockResolvedValueOnce(Response.json({ changes, emitted: 1 }))
    .mockResolvedValueOnce(Response.json(full));
  vi.stubGlobal('fetch', send);
  try {
    expect(await executePlotCommand('room', 'A', move, base)).toEqual(full);
    expect(JSON.parse(send.mock.calls[0]![1].body).after).toBe(0);
    expect(await executePlotCommand('room', 'A', move, base)).toEqual(full);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('recovers a missing event with a fresh read and never applies a partial house', async () => {
  vi.useFakeTimers();
  const { base, final, changes } = fixture();
  const received: WsServerMessage[] = [];
  const requests: Record<string, unknown>[] = [];
  const replies = [
    { type: 'snapshot', plot: base, onlineSlots: ['A'] },
    { type: 'changes', changes: { ...changes, events: [] } },
    { type: 'event_applied', events: changes.events, plot: final },
  ];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    const next = replies.shift();
    return Response.json({ version: String(requests.length), messages: next ? [next] : [] });
  });
  const sync = browserSync('house', 'A', 0, message => received.push(message));
  try {
    await vi.advanceTimersByTimeAsync(2500);
    expect(requests[1]).toMatchObject({ version: '1', changes: true });
    expect(requests[2]?.version).toBeUndefined();
    expect(requests[2]?.changes).toBeFalsy();
    expect(received.map(m => m.type)).toEqual(['snapshot', 'event_applied']);
    expect(requests[3]).toMatchObject({ version: '3', changes: true, after: 1 });
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
