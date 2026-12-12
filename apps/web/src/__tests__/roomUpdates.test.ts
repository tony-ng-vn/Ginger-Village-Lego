// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import {
  claimBuilderSlot, createInitialPlotState, getStageTargets, placeBrick, projectPlotForBuilder, roomChanges,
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
  const joined = claimBuilderSlot(initial, { nickname: 'Mint', now });
  if (!joined.ok) throw Error(joined.error.message);
  const saved = placeBrick(joined.value.state, { ...move, now });
  if (!saved.ok) throw Error(saved.error.message);
  const state = { ...saved.value.state, revision: 3 };
  return {
    base: projectPlotForBuilder({ ...joined.value.state, revision: 2 }, 'A'),
    final: projectPlotForBuilder(state, 'A'),
    changes: roomChanges(state, 'A', 0)!,
    batch: roomChanges(state, 'A', 0, 2)!,
  };
}

it('rebuilds a command reply from its original view and accepts full replies from older rooms', async () => {
  const { base, final, changes, batch } = fixture();
  const full = { plot: final, emittedEvents: changes.events };
  const send = vi.fn().mockResolvedValueOnce(Response.json({ changes: batch, emitted: 1 }))
    .mockResolvedValueOnce(Response.json({ changes, emitted: 1 }))
    .mockResolvedValueOnce(Response.json(full));
  vi.stubGlobal('fetch', send);
  try {
    expect(await executePlotCommand('room', 'A', move, base)).toEqual(full);
    expect(JSON.parse(send.mock.calls[0]![1].body)).toMatchObject({ after: 0, revision: 2 });
    expect(await executePlotCommand('room', 'A', move, base)).toEqual(full);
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
    expect(requests[1]).toMatchObject({ version: '1', changes: true, revision: 2 });
    expect(requests[2]?.version).toBeUndefined();
    expect(requests[2]?.changes).toBeFalsy();
    expect(received.map(m => m.type)).toEqual(['snapshot', 'event_applied']);
    expect(requests[3]).toMatchObject({ version: '3', changes: true, after: 1, revision: 3 });
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
