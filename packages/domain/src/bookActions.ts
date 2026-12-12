import { planBook, planById } from './housePlans.js';
import type { PlotTransition } from './state.js';
import type { BuilderSlot, DomainResult, PictureBook, PlotEvent, PlotState } from './types.js';

export type BookCommand = {
  readonly actorSlot: BuilderSlot;
  readonly expectedSeq: number;
  readonly now: string;
} & (
  | { readonly type: 'rewind_book'; readonly step: number }
  | { readonly type: 'finish_book'; readonly ready: boolean }
);

function rewind(state: PlotState, book: PictureBook, command: BookCommand & { type: 'rewind_book' }): DomainResult<PlotTransition> {
  const { step, actorSlot, now } = command;
  const plan = planById(book.planId);
  const first = (step - 1) * 2;
  const page = plan && planBook(plan)[first];
  if (!Number.isSafeInteger(step) || !page || first >= state.placedBricks.length) {
    return { ok: false, error: { code: 'INVALID_BOOK', message: 'Choose a step you have already started.' } };
  }
  // A picture book always saves two pieces per page, in either order.
  // Reverse the removals so replay restores the wall before the roof.
  const removed = state.placedBricks.slice(first);
  const events: PlotEvent[] = removed.reverse().map((brick, i) => ({
    kind: 'brick_removed', seq: state.latestSeq + i + 1, actorSlot, createdAt: now,
    brickId: brick.brickId, removedBrick: brick,
  }));
  return {
    ok: true,
    value: {
      state: {
        ...state,
        pictureBook: { planId: book.planId, edition: book.edition + 1, readyBy: null },
        stage: page.stage, updatedAt: now, latestSeq: state.latestSeq + events.length,
        placedBricks: state.placedBricks.slice(0, first),
        events: [...state.events, ...events],
      },
      emittedEvents: events,
    },
  };
}

export function editBook(state: PlotState, command: BookCommand): DomainResult<PlotTransition> {
  const book = state.pictureBook;
  const { actorSlot, now } = command;
  if (!book || state.mode !== 'guided' || command.expectedSeq !== state.latestSeq) {
    return { ok: false, error: { code: 'BOOK_CHANGED', message: 'The house changed. Check it together first.' } };
  }
  if (command.type === 'rewind_book') return rewind(state, book, command);
  if (!state.builders.A || !state.builders.B || state.placedBricks.length < 2) {
    return { ok: false, error: { code: 'FINISH_NOT_READY', message: 'Place at least one brick each before you finish.' } };
  }
  if (!command.ready || !book.readyBy || book.readyBy === actorSlot) {
    const withdrawal = book.readyBy === actorSlot ? null : book.readyBy;
    const readyBy = command.ready ? actorSlot : withdrawal;
    const next = { ...state, updatedAt: now, pictureBook: { ...book, readyBy } };
    return { ok: true, value: { state: next, emittedEvents: [] } };
  }

  const event: PlotEvent = {
    kind: 'stage_advanced', actorSlot, toStage: 'free_remix', createdAt: now, seq: state.latestSeq + 1,
  };
  return {
    ok: true,
    value: {
      state: {
        ...state, updatedAt: now, latestSeq: event.seq, events: [...state.events, event],
        pictureBook: { ...book, readyBy: null },
        stage: 4, mode: 'free_remix', lightsOnFinaleTriggered: true,
      },
      emittedEvents: [event],
    },
  };
}
