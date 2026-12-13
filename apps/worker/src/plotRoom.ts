import {
  acknowledgeReplay,
  readCursor,
  applyPlotCommand,
  canViewerReadSurprisePhoto,
  claimBuilderSlot,
  createInitialPlotState,
  getBrickDefinition,
  isValidEmoteKind,
  isValidGridCoord,
  projectPlotForBuilder,
  roomChanges,
  sanitizeNickname,
  setPlotPublished,
  type ApiErrorCode,
  type BuilderCursorState,
  type BuilderSlot,
  type GetPlotResponse,
  type PlotCommand,
  type PlotEvent,
  type PlotState,
  type WsClientMessage,
  type WsServerMessage,
} from '@gingerbread/domain';
import { generateId, generatePairKey, hashPairKey } from './crypto.js';
import {
  deviceHeader, matchRecovery, matchSeat, ownsSeat, privateRoom, type RoomState, type Seat,
} from './builderKeys.js';
import { syncPublicHouseFromPlotState } from './db.js';
import type { Env } from './env.js';
import { domainErrorToHttpStatus } from './errors.js';

const STORAGE_KEY_PLOT_STATE = 'plot_state';
const PHOTO_KEY_REGEX = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/;
const CURSOR_MIN_INTERVAL_MS = 25;

interface SocketAttachment {
  device?: string;
  changes?: boolean;
  placementRows?: boolean;
  slot: BuilderSlot | null;
}

interface InternalErrorPayload {
  error: {
    code: ApiErrorCode;
    message: string;
  };
}

function internalJson<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function internalError(status: number, code: ApiErrorCode, message: string): Response {
  const payload: InternalErrorPayload = { error: { code, message } };
  return internalJson(payload, status);
}

function parseSlot(value: unknown): BuilderSlot | null {
  if (value === 'A' || value === 'B') return value;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The hosted Worker reuses the same command validation without a socket runtime.
interface RoomContext {
  storage: {
    get(key: string): Promise<RoomState | undefined>;
    put(key: string, state: RoomState): Promise<void>;
  };
  getWebSockets(): WebSocket[];
  acceptWebSocket(ws: WebSocket): void;
}

export class PlotRoom implements DurableObject {
  private cachedState: RoomState | null = null;
  // On a cold start or a missed save the next update includes full room details.
  private readonly sentRevision = new WeakMap<WebSocket, number>();
  private readonly cursors = new Map<BuilderSlot, BuilderCursorState>();
  private readonly pendingCursors = new Set<BuilderSlot>();
  private readonly lastCursorBroadcastAt = new Map<BuilderSlot, number>();

  constructor(
    private readonly ctx: RoomContext,
    private readonly env: Env,
  ) {}

  private async loadState(): Promise<RoomState | null> {
    if (this.cachedState) {
      return this.cachedState;
    }
    const stored = await this.ctx.storage.get(STORAGE_KEY_PLOT_STATE);
    if (stored) this.cachedState ??= stored;
    return this.cachedState;
  }

  private async saveState(state: RoomState): Promise<RoomState> {
    if (privateRoom(state.plotId) && !state.seatKeys) throw new Error('Missing builder keys');
    const saved = { ...state, revision: (state.revision ?? 0) + 1 };
    await this.ctx.storage.put(STORAGE_KEY_PLOT_STATE, saved);
    this.cachedState = saved;
    return saved;
  }

  // A room can receive a second request between a read and a write.
  // Keep hand motion independent and never hold this queue for a request body.
  private writes = Promise.resolve();

  private change<T>(action: () => Promise<T>): Promise<T> {
    const result = this.writes.then(action);
    this.writes = result.then(() => {}, () => {});
    return result;
  }

  private async updateSeat(state: RoomState, slot: BuilderSlot, seat: Seat) {
    await this.saveState({ ...state, seatKeys: { ...state.seatKeys, [slot]: seat } });
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.getAttachment(ws);
      if (attachment.slot === slot && !ownsSeat(seat.devices, attachment.device ?? null)) {
        ws.serializeAttachment({ slot: null });
        ws.close(1000, 'Device signed out');
      }
    }
  }

  private getOnlineSlots(): BuilderSlot[] {
    const slots = new Set<BuilderSlot>();
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.getAttachment(ws);
      if (attachment.slot) {
        slots.add(attachment.slot);
      }
    }
    return Array.from(slots).sort();
  }

  private getAttachment(ws: WebSocket): SocketAttachment {
    try {
      const raw = ws.deserializeAttachment() as SocketAttachment | null;
      if (raw && (raw.slot === 'A' || raw.slot === 'B' || raw.slot === null)) {
        return raw;
      }
    } catch {
      // Ignore malformed attachment
    }
    return { slot: null };
  }

  private sendWs(ws: WebSocket, message: WsServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
      if (message.type === 'changes' || message.type === 'snapshot') {
        const revision = message.type === 'snapshot' ? message.plot.revision
          : 'rows' in message.changes ? message.changes.revision : message.changes.details.revision;
        if (revision !== undefined) this.sentRevision.set(ws, revision);
        else this.sentRevision.delete(ws);
      }
    } catch {
      // Socket closed; cleanup occurs in webSocketClose / webSocketError
    }
  }

  private buildCursorsRecord(): Partial<Record<BuilderSlot, BuilderCursorState>> {
    const online = new Set(this.getOnlineSlots());
    const result: Partial<Record<BuilderSlot, BuilderCursorState>> = {};
    for (const [slot, cursor] of this.cursors.entries()) {
      if (online.has(slot)) {
        result[slot] = cursor;
      }
    }
    return result;
  }

  private broadcastPresence(): void {
    const onlineSlots = this.getOnlineSlots();
    const cursors = this.buildCursorsRecord();
    const message: WsServerMessage = {
      type: 'presence_update',
      onlineSlots,
      cursors,
    };
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.getAttachment(ws);
      if (attachment.slot) {
        this.sendWs(ws, message);
      }
    }
  }

  private broadcastSnapshot(state: PlotState): void {
    const onlineSlots = this.getOnlineSlots();
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.getAttachment(ws);
      if (!attachment.slot || !state.builders[attachment.slot]) continue;
      this.sendWs(ws, {
        type: 'snapshot',
        plot: projectPlotForBuilder(state, attachment.slot),
        onlineSlots,
      });
    }
  }

  private broadcastEventApplied(
    state: PlotState,
    events: readonly PlotEvent[],
    senderWs?: WebSocket,
    requestId?: string,
  ): void {
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.getAttachment(ws);
      if (!attachment.slot || !state.builders[attachment.slot]) continue;
      const id = ws === senderWs ? requestId : undefined;
      const revision = attachment.placementRows ? this.sentRevision.get(ws) : undefined;
      const changes = attachment.changes
        ? roomChanges(state, attachment.slot, state.latestSeq - events.length, revision, attachment.placementRows) : null;
      this.sendWs(ws, changes
        ? { type: 'changes', changes, requestId: id }
        : { type: 'event_applied', events, requestId: id, plot: projectPlotForBuilder(state, attachment.slot) });
    }
  }

  private normalizeAndValidateCommand(
    state: PlotState,
    slot: BuilderSlot,
    raw: unknown,
    now: string,
  ): { ok: true; command: PlotCommand } | { ok: false; status: number; code: ApiErrorCode; message: string } {
    if (!isRecord(raw) || typeof raw.type !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Command payload must be an object with a valid type.',
      };
    }

    if (raw.actorSlot !== undefined && raw.actorSlot !== slot) {
      return {
        ok: false,
        status: 403,
        code: 'BAD_REQUEST',
        message: 'Command actorSlot must match the requesting Builder slot.',
      };
    }

    const commandNow = typeof raw.now === 'string' && raw.now.trim().length > 0 ? raw.now : now;

    // Cross-Plot photo key guard (ADR 0001 / ADR 0002):
    // Any Surprise photoObjectKey MUST reside under this Plot's own prefix `<plotId>/`.
    if (
      (raw.type === 'place_surprise' || raw.type === 'update_surprise') &&
      raw.photoObjectKey !== undefined &&
      raw.photoObjectKey !== null
    ) {
      if (
        typeof raw.photoObjectKey !== 'string' ||
        !PHOTO_KEY_REGEX.test(raw.photoObjectKey) ||
        !raw.photoObjectKey.startsWith(`${state.plotId}/`)
      ) {
        return {
          ok: false,
          status: 403,
          code: 'SURPRISE_FORBIDDEN',
          message: 'photoObjectKey does not belong to this Plot.',
        };
      }
    }

    switch (raw.type) {
      case 'finish_book':
      case 'rewind_book': {
        const { expectedSeq, step, ready } = raw;
        if (typeof expectedSeq === 'number' && Number.isSafeInteger(expectedSeq) && expectedSeq >= 0) {
          const edit = { actorSlot: slot, now: commandNow, expectedSeq };
          if (raw.type === 'finish_book' && typeof ready === 'boolean') {
            return { ok: true, command: { ...edit, type: raw.type, ready } };
          }
          if (raw.type === 'rewind_book' && typeof step === 'number' && Number.isSafeInteger(step)) {
            return { ok: true, command: { ...edit, type: raw.type, step } };
          }
        }
        return { ok: false, status: 400, code: 'INVALID_BOOK', message: 'Check the page and try again.' };
      }
      case 'place_brick': {
        if (!isValidGridCoord(raw.grid)) {
          return {
            ok: false,
            status: 400,
            code: 'INVALID_GRID_BOUNDS',
            message: 'place_brick requires a valid grid { x, y, z }.',
          };
        }
        const part = getBrickDefinition(raw.brickKind);
        if (!part) {
          return { ok: false, status: 400, code: 'INVALID_BRICK_KIND', message: 'Choose a brick in the tray.' };
        }
        const brickId =
          typeof raw.brickId === 'string' && raw.brickId.trim().length > 0
            ? raw.brickId.trim()
            : generateId();
        return {
          ok: true,
          command: {
            type: 'place_brick',
            brickId,
            ...(typeof raw.edition === 'number' ? { edition: raw.edition } : {}),
            actorSlot: slot,
            brickKind: part.brickKind,
            targetId: typeof raw.targetId === 'string' ? raw.targetId : null,
            grid: { x: raw.grid.x, y: raw.grid.y, z: raw.grid.z },
            rotation: raw.rotation as 0 | 90 | 180 | 270,
            ...(typeof raw.colorVariant === 'string' ? { colorVariant: raw.colorVariant } : {}),
            ...(typeof raw.layer === 'string' ? { layer: raw.layer as never } : {}),
            now: commandNow,
          },
        };
      }
      case 'remove_brick': {
        if (typeof raw.brickId !== 'string' || raw.brickId.trim().length === 0) {
          return {
            ok: false,
            status: 400,
            code: 'BAD_REQUEST',
            message: 'remove_brick requires brickId.',
          };
        }
        return {
          ok: true,
          command: {
            type: 'remove_brick',
            brickId: raw.brickId,
            actorSlot: slot,
            now: commandNow,
          },
        };
      }
      case 'recolor_brick': {
        if (typeof raw.brickId !== 'string' || typeof raw.colorVariant !== 'string') {
          return {
            ok: false,
            status: 400,
            code: 'BAD_REQUEST',
            message: 'recolor_brick requires brickId and colorVariant.',
          };
        }
        return {
          ok: true,
          command: {
            type: 'recolor_brick',
            brickId: raw.brickId,
            actorSlot: slot,
            colorVariant: raw.colorVariant,
            now: commandNow,
          },
        };
      }
      case 'place_surprise': {
        if (typeof raw.note !== 'string') {
          return {
            ok: false,
            status: 400,
            code: 'INVALID_SURPRISE_NOTE',
            message: 'place_surprise requires a note string.',
          };
        }
        const surpriseId =
          typeof raw.surpriseId === 'string' && raw.surpriseId.trim().length > 0
            ? raw.surpriseId.trim()
            : generateId();
        return {
          ok: true,
          command: {
            type: 'place_surprise',
            surpriseId,
            actorSlot: slot,
            vessel: raw.vessel as never,
            anchorId: typeof raw.anchorId === 'string' ? raw.anchorId : null,
            ...(typeof raw.layer === 'string' ? { layer: raw.layer as never } : {}),
            ...(isValidGridCoord(raw.grid)
              ? { grid: { x: raw.grid.x, y: raw.grid.y, z: raw.grid.z } }
              : {}),
            ...(typeof raw.rotation === 'number' ? { rotation: raw.rotation as never } : {}),
            note: raw.note,
            photoObjectKey: typeof raw.photoObjectKey === 'string' ? raw.photoObjectKey : null,
            sealedUntilLightsOn: Boolean(raw.sealedUntilLightsOn),
            now: commandNow,
          },
        };
      }
      case 'update_surprise': {
        if (typeof raw.surpriseId !== 'string' || raw.surpriseId.trim().length === 0) {
          return {
            ok: false,
            status: 400,
            code: 'BAD_REQUEST',
            message: 'update_surprise requires surpriseId.',
          };
        }
        return {
          ok: true,
          command: {
            type: 'update_surprise',
            surpriseId: raw.surpriseId,
            actorSlot: slot,
            ...(typeof raw.vessel === 'string' ? { vessel: raw.vessel as never } : {}),
            ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
            ...(raw.photoObjectKey === null || typeof raw.photoObjectKey === 'string'
              ? { photoObjectKey: raw.photoObjectKey }
              : {}),
            ...(typeof raw.sealedUntilLightsOn === 'boolean'
              ? { sealedUntilLightsOn: raw.sealedUntilLightsOn }
              : {}),
            now: commandNow,
          },
        };
      }
      case 'delete_surprise': {
        if (typeof raw.surpriseId !== 'string' || raw.surpriseId.trim().length === 0) {
          return {
            ok: false,
            status: 400,
            code: 'BAD_REQUEST',
            message: 'delete_surprise requires surpriseId.',
          };
        }
        return {
          ok: true,
          command: {
            type: 'delete_surprise',
            surpriseId: raw.surpriseId,
            actorSlot: slot,
            now: commandNow,
          },
        };
      }
      case 'unwrap_surprise': {
        if (typeof raw.surpriseId !== 'string' || raw.surpriseId.trim().length === 0) {
          return {
            ok: false,
            status: 400,
            code: 'BAD_REQUEST',
            message: 'unwrap_surprise requires surpriseId.',
          };
        }
        return {
          ok: true,
          command: {
            type: 'unwrap_surprise',
            surpriseId: raw.surpriseId,
            actorSlot: slot,
            now: commandNow,
          },
        };
      }
      default:
        return {
          ok: false,
          status: 400,
          code: 'BAD_REQUEST',
          message: `Unknown command type "${raw.type}".`,
        };
    }
  }

  private async executeCommand(
    slot: BuilderSlot,
    rawCommand: unknown,
    delivery: { senderWs?: WebSocket; requestId?: string; seenSeq?: unknown; after?: unknown },
  ): Promise<
    | { ok: true; state: PlotState; emittedEvents: readonly PlotEvent[] }
    | { ok: false; status: number; code: ApiErrorCode; message: string }
  > {
    const state = await this.loadState();
    if (!state) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Plot not found.' };
    }
    if (!state.builders[slot]) {
      return {
        ok: false,
        status: 403,
        code: 'UNAUTHORIZED',
        message: `Builder Slot ${slot} has not been claimed yet.`,
      };
    }

    const now = new Date().toISOString();
    const normalized = this.normalizeAndValidateCommand(state, slot, rawCommand, now);
    if (!normalized.ok) {
      return normalized;
    }

    const prevLatestSeq = state.latestSeq;
    const transition = applyPlotCommand(state, normalized.command);
    if (!transition.ok) {
      return {
        ok: false,
        status: domainErrorToHttpStatus(transition.error.code),
        code: transition.error.code,
        message: transition.error.message,
      };
    }

    let nextState = transition.value.state;
    const emittedEvents = transition.value.emittedEvents;

    // Only the author knows the move at save time. A connected partner can
    // still lose the broadcast or close the tab before finishing a replay.
    let seen = state.builders[slot].lastSeenSeq;
    const { seenSeq, after } = delivery;
    if (typeof seenSeq === 'number' && Number.isSafeInteger(seenSeq) &&
        typeof after === 'number' && Number.isSafeInteger(after) && seenSeq <= after && after <= prevLatestSeq) {
      seen = Math.max(seen, seenSeq);
    }
    nextState = acknowledgeReplay(nextState, slot, seen === prevLatestSeq ? nextState.latestSeq : seen, now);

    nextState = await this.saveState(nextState);

    if (nextState.isPublished) {
      await syncPublicHouseFromPlotState(this.env.VILLAGE_DB, nextState);
    }

    this.broadcastEventApplied(nextState, emittedEvents, delivery.senderWs, delivery.requestId);

    return { ok: true, state: nextState, emittedEvents };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return this.respond(request, null);
    const body = await request.json().catch(() => null);
    return this.change(() => this.respond(request, isRecord(body) ? body : null));
  }

  private async respond(request: Request, body: Record<string, unknown> | null): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const device = request.headers.get(deviceHeader);
    const denied = () => internalError(403, 'UNAUTHORIZED', 'Use your private builder key.');

    try {
      // POST /internal/init
      if (request.method === 'POST' && path === '/internal/init') {
        if (
          !body ||
          typeof body.plotId !== 'string' ||
          typeof body.publicId !== 'string' ||
          typeof body.pairKeyHash !== 'string' ||
          typeof body.creatorNickname !== 'string'
        ) {
          return internalError(400, 'BAD_REQUEST', 'Invalid plot initialization payload.');
        }

        const nickCheck = sanitizeNickname(body.creatorNickname);
        if (!nickCheck.ok) {
          return internalError(400, nickCheck.error.code, nickCheck.error.message);
        }

        const title = typeof body.title === 'string' ? body.title.trim() : undefined;
        if (title !== undefined && title.length > 60) {
          return internalError(400, 'INVALID_TITLE', 'House title must be 60 characters or fewer.');
        }

        const now = typeof body.now === 'string' ? body.now : new Date().toISOString();
        const initial = createInitialPlotState({
          plotId: body.plotId,
          publicId: body.publicId,
          pairKeyHash: body.pairKeyHash,
          creatorNickname: nickCheck.value,
          ...(typeof body.picturePlan === 'string' ? { picturePlan: body.picturePlan } : {}),
          ...(title && title.length > 0 ? { title } : {}),
          isSoloDemo: false,
          now,
        });

        if (privateRoom(initial.plotId) && !device) return denied();
        const saved = await this.saveState(device ? { ...initial, seatKeys: { A: { devices: [device] } } } : initial);
        return internalJson({ plot: projectPlotForBuilder(saved, 'A') }, 201);
      }

      const state = await this.loadState();
      if (!state) return internalError(404, 'NOT_FOUND', 'Plot not found.');
      const personal = privateRoom(state.plotId);
      const owner = personal ? matchSeat(state, device) : null;
      const reading = request.method === 'GET' && path === '/internal/state';
      const claiming = request.method === 'POST' && path === '/internal/claim';
      const restore = request.method === 'POST' && path === '/internal/restore';
      if (personal) {
        const requested = body?.slot ?? url.searchParams.get('slot');
        if (claiming) {
          if (!device || owner) return denied();
        } else if (restore) {
          const seat = await matchRecovery(state, body?.token);
          if (!device || !seat) return denied();
          const devices = state.seatKeys![seat]!.devices;
          await this.updateSeat(state, seat, { devices: [...devices.slice(-3), device] });
          return internalJson({ slot: seat });
        } else if (!reading || requested !== null) {
          if (!owner || (requested !== null && requested !== owner)) return denied();
        }
        if (path === '/internal/upload' && owner) return internalJson({ allowed: true });
        if (request.method === 'POST' && owner) {
          const seat = state.seatKeys![owner]!;
          if (path === '/internal/key') {
            const token = generatePairKey();
            await this.updateSeat(state, owner, { ...seat, recovery: await hashPairKey('restore/' + token) });
            return internalJson({ token });
          }
          if (path === '/internal/leave') {
            await this.updateSeat(state, owner, { ...seat, devices: seat.devices.filter(d => d !== device) });
            return internalJson({ slot: owner });
          }
        }
      }

      // GET /internal/state
      if (reading) {
        const slotParam = url.searchParams.get('slot');
        const slot = slotParam === null ? owner : parseSlot(slotParam);
        if (slotParam !== null && slot === null) {
          return internalError(400, 'BAD_REQUEST', 'Invalid Builder slot. Expected "A" or "B".');
        }

        // The invitation only needs seat availability, never hand or surprise data.
        let onlineSlots: BuilderSlot[] | undefined;
        if (!slot) {
          if (this.env.PLOT_ROOMS) onlineSlots = this.getOnlineSlots();
          else {
            const seats = await this.env.VILLAGE_DB.prepare(
              'SELECT slot FROM private_hands WHERE plot_id = ? AND updated_ms > ?',
            ).bind(state.plotId, Date.now() - 18000).all<{ slot: BuilderSlot }>();
            onlineSlots = seats.results.map(row => row.slot);
          }
        }
        const response: GetPlotResponse = {
          ...(personal && { personal: true }),
          onlineSlots,
          plotId: state.plotId,
          publicId: state.publicId,
          title: state.title,
          stage: state.stage,
          mode: state.mode,
          builders: {
            A: state.builders.A ? { ...state.builders.A } : null,
            B: state.builders.B ? { ...state.builders.B } : null,
          },
          plot: slot && state.builders[slot] ? projectPlotForBuilder(state, slot) : null,
        };
        return internalJson(response);
      }

      // POST /internal/claim
      if (claiming) {
        if (!body) {
          return internalError(400, 'BAD_REQUEST', 'Expected JSON body.');
        }

        // Strict two-slot cap (ADR 0002): reject any claim once both A and B exist.
        if (state.builders.A !== null && state.builders.B !== null) {
          return internalError(
            409,
            'ALL_SLOTS_CLAIMED',
            'Both Builder slots on this Plot have already been claimed.',
          );
        }

        let requestedSlot: BuilderSlot | undefined;
        if (body.slot !== undefined) {
          const parsed = parseSlot(body.slot);
          if (!parsed) {
            return internalError(400, 'BAD_REQUEST', 'Invalid Builder slot. Only "A" and "B" exist.');
          }
          requestedSlot = parsed;
        }

        if (typeof body.nickname !== 'string') {
          return internalError(400, 'INVALID_NICKNAME', 'Nickname is required to claim a Builder slot.');
        }

        const now = new Date().toISOString();
        const claimed = claimBuilderSlot(state, {
          ...(requestedSlot ? { slot: requestedSlot } : {}),
          nickname: body.nickname,
          now,
        });

        if (!claimed.ok) {
          return internalError(
            domainErrorToHttpStatus(claimed.error.code),
            claimed.error.code,
            claimed.error.message,
          );
        }

        const assignedSlot = claimed.value.slot;
        const nextState = await this.saveState(personal ? {
          ...claimed.value.state, seatKeys: { ...state.seatKeys, [assignedSlot]: { devices: [device!] } },
        } : claimed.value.state);

        if (nextState.isPublished) {
          await syncPublicHouseFromPlotState(this.env.VILLAGE_DB, nextState);
        }

        this.broadcastSnapshot(nextState);

        return internalJson({
          slot: assignedSlot,
          plot: projectPlotForBuilder(nextState, assignedSlot),
        });
      }

      // POST /internal/commands
      if (request.method === 'POST' && path === '/internal/commands') {
        if (!body) {
          return internalError(400, 'BAD_REQUEST', 'Expected JSON body.');
        }

        const slot = parseSlot(body.slot);
        if (!slot) {
          return internalError(400, 'BAD_REQUEST', 'Valid Builder slot ("A" or "B") is required.');
        }

        const result = await this.executeCommand(slot, body.command, { seenSeq: body.seenSeq, after: body.after });
        if (!result.ok) {
          return internalError(result.status, result.code, result.message);
        }

        const changes = roomChanges(result.state, slot, body.after, body.revision);
        const emitted = result.emittedEvents.length;
        if (changes && result.state.latestSeq - changes.after >= emitted) return internalJson({ changes, emitted });
        return internalJson({
          plot: projectPlotForBuilder(result.state, slot),
          emittedEvents: result.emittedEvents,
        });
      }

      // POST /internal/publish
      if (request.method === 'POST' && path === '/internal/publish') {
        if (!body || typeof body.isPublished !== 'boolean') {
          return internalError(400, 'BAD_REQUEST', 'isPublished boolean is required.');
        }

        const slot = parseSlot(body.slot);
        if (!slot || !state.builders[slot]) {
          return internalError(403, 'UNAUTHORIZED', 'A claimed Builder slot is required.');
        }

        if (body.title !== undefined && typeof body.title !== 'string') {
          return internalError(400, 'INVALID_TITLE', 'title must be a string.');
        }

        const now = new Date().toISOString();
        const updated = setPlotPublished(state, {
          isPublished: body.isPublished,
          ...(body.title !== undefined ? { title: body.title } : {}),
          now,
        });

        if (!updated.ok) {
          return internalError(
            domainErrorToHttpStatus(updated.error.code),
            updated.error.code,
            updated.error.message,
          );
        }

        const nextState = await this.saveState(updated.value);
        const publicHouse = await syncPublicHouseFromPlotState(this.env.VILLAGE_DB, nextState);
        this.broadcastSnapshot(nextState);

        return internalJson({
          plot: projectPlotForBuilder(nextState, slot),
          publicHouse,
        });
      }

      // POST /internal/ack-replay
      if (request.method === 'POST' && path === '/internal/ack-replay') {
        if (!body) {
          return internalError(400, 'BAD_REQUEST', 'Expected JSON body.');
        }

        const slot = parseSlot(body.slot);
        if (!slot || !state.builders[slot]) {
          return internalError(403, 'UNAUTHORIZED', 'A claimed Builder slot is required.');
        }

        const rawSeq = body.lastSeenSeq ?? body.upToSeq;
        if (typeof rawSeq !== 'number' || !Number.isInteger(rawSeq) || rawSeq < 0) {
          return internalError(400, 'BAD_REQUEST', 'lastSeenSeq must be a non-negative integer.');
        }

        const now = new Date().toISOString();
        const nextState = acknowledgeReplay(state, slot, rawSeq, now);
        if (nextState !== state) {
          await this.saveState(nextState);
        }

        return internalJson({
          slot,
          lastSeenSeq: nextState.builders[slot]!.lastSeenSeq,
        });
      }

      // GET /internal/surprises/:surpriseId/photo-auth?slot=A|B
      const photoAuthMatch = path.match(/^\/internal\/surprises\/([^/]+)\/photo-auth$/);
      if (request.method === 'GET' && photoAuthMatch) {
        const slot = parseSlot(url.searchParams.get('slot'));
        if (!slot || !state.builders[slot]) {
          return internalError(403, 'UNAUTHORIZED', 'A valid claimed Builder slot is required.');
        }

        const surpriseId = decodeURIComponent(photoAuthMatch[1]!);
        const surprise = state.surprises.find((s) => s.surpriseId === surpriseId);
        if (!surprise) {
          return internalError(404, 'SURPRISE_NOT_FOUND', 'Surprise not found on this Plot.');
        }

        if (!surprise.photoObjectKey) {
          return internalError(404, 'NOT_FOUND', 'This Surprise does not have a photo.');
        }

        if (
          !surprise.photoObjectKey.startsWith(`${state.plotId}/`) ||
          !canViewerReadSurprisePhoto(state, surpriseId, slot)
        ) {
          const isSealed = surprise.sealedUntilLightsOn && !state.lightsOnFinaleTriggered;
          return internalError(
            403,
            isSealed ? 'SURPRISE_SEALED' : 'SURPRISE_FORBIDDEN',
            isSealed
              ? 'This Surprise photo is sealed until Lights On at the end of Stage 4.'
              : 'You cannot view this Surprise photo until you unwrap it.',
          );
        }

        return internalJson({
          allowed: true,
          photoObjectKey: surprise.photoObjectKey,
        });
      }

      // GET /internal/ws
      if (request.method === 'GET' && path === '/internal/ws') {
        const upgradeHeader = request.headers.get('Upgrade');
        if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
          return internalError(426, 'BAD_REQUEST', 'Expected Upgrade: websocket header.');
        }

        const slotParam = parseSlot(url.searchParams.get('slot'));
        const boundSlot = slotParam && state.builders[slotParam] ? slotParam : null;
        if (personal && boundSlot !== owner) return denied();

        const pair = new WebSocketPair();
        const client = pair[0];
        const server = pair[1];

        this.ctx.acceptWebSocket(server);
        server.serializeAttachment({ slot: boundSlot, device: device ?? undefined } satisfies SocketAttachment);

        if (boundSlot) {
          this.sendWs(server, {
            type: 'snapshot',
            plot: projectPlotForBuilder(state, boundSlot),
            onlineSlots: this.getOnlineSlots(),
          });
          this.broadcastPresence();
        }

        return new Response(null, {
          status: 101,
          webSocket: client,
        });
      }

      return internalError(404, 'NOT_FOUND', 'Unknown internal PlotRoom endpoint.');
    } catch {
      return internalError(500, 'INTERNAL_ERROR', 'Unexpected error inside PlotRoom.');
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') {
      this.sendWs(ws, {
        type: 'error',
        code: 'BAD_REQUEST',
        message: 'Binary WebSocket messages are not supported.',
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(message);
    } catch {
      this.sendWs(ws, {
        type: 'error',
        code: 'BAD_REQUEST',
        message: 'Malformed JSON WebSocket payload.',
      });
      return;
    }

    if (!isRecord(parsed) || typeof parsed.type !== 'string') {
      this.sendWs(ws, {
        type: 'error',
        code: 'BAD_REQUEST',
        message: 'WebSocket message must include a type.',
      });
      return;
    }

    const msg = parsed as unknown as WsClientMessage;
    if (msg.type === 'hello' || msg.type === 'command') {
      return this.change(() => this.handleMessage(ws, msg));
    }
    return this.handleMessage(ws, msg);
  }

  private async handleMessage(ws: WebSocket, msg: WsClientMessage): Promise<void> {
    const state = await this.loadState();
    if (!state) {
      this.sendWs(ws, { type: 'error', code: 'NOT_FOUND', message: 'Plot not found.' });
      return;
    }

    if (msg.type === 'hello') {
      const slot = parseSlot(msg.slot);
      const { device } = this.getAttachment(ws);
      if (!slot || !state.builders[slot] || (privateRoom(state.plotId) && matchSeat(state, device ?? null) !== slot)) {
        this.sendWs(ws, {
          type: 'error',
          code: 'UNAUTHORIZED',
          message: 'Claimed Builder slot ("A" or "B") is required in hello.',
        });
        return;
      }

      ws.serializeAttachment({
        slot, device, changes: msg.changes === true, placementRows: msg.placementRows === true,
      } satisfies SocketAttachment);

      let currentState = state;
      if (
        typeof msg.lastSeenSeq === 'number' &&
        Number.isInteger(msg.lastSeenSeq) &&
        msg.lastSeenSeq >= 0
      ) {
        const acked = acknowledgeReplay(currentState, slot, msg.lastSeenSeq, new Date().toISOString());
        if (acked !== currentState) {
          currentState = await this.saveState(acked);
        }
      }

      this.sendWs(ws, {
        type: 'snapshot',
        plot: projectPlotForBuilder(currentState, slot),
        onlineSlots: this.getOnlineSlots(),
      });
      this.broadcastPresence();
      return;
    }

    const attachment = this.getAttachment(ws);
    const boundSlot = attachment.slot;
    if (!boundSlot || !state.builders[boundSlot] ||
        (privateRoom(state.plotId) && matchSeat(state, attachment.device ?? null) !== boundSlot)) {
      this.sendWs(ws, {
        type: 'error',
        code: 'UNAUTHORIZED',
        message: 'Send a valid "hello" message with your claimed Builder slot first.',
      });
      return;
    }

    switch (msg.type) {
      case 'cursor_move': {
        if (msg.slot !== boundSlot) return;
        const nowMs = Date.now();
        this.cursors.set(boundSlot, readCursor(boundSlot, msg));
        // Coalesce rapid moves but always deliver the last pickup or release.
        if (this.pendingCursors.has(boundSlot)) return;
        const sinceLast = nowMs - (this.lastCursorBroadcastAt.get(boundSlot) ?? 0);
        if (sinceLast < CURSOR_MIN_INTERVAL_MS) {
          this.pendingCursors.add(boundSlot);
          await new Promise(resolve => setTimeout(resolve, CURSOR_MIN_INTERVAL_MS - sinceLast));
          this.pendingCursors.delete(boundSlot);
          if (!this.cursors.has(boundSlot)) return;
        }
        this.lastCursorBroadcastAt.set(boundSlot, Date.now());
        this.broadcastPresence();
        return;
      }

      case 'spot_ping': {
        if (msg.slot !== boundSlot || !isValidGridCoord(msg.grid)) {
          this.sendWs(ws, {
            type: 'error',
            code: 'BAD_REQUEST',
            message: 'Invalid spot_ping payload.',
          });
          return;
        }
        const label =
          typeof msg.label === 'string' && msg.label.trim().length > 0
            ? msg.label.trim().slice(0, 48)
            : undefined;
        const pingMsg: WsServerMessage = {
          type: 'spot_ping',
          pingId: generateId(),
          actorSlot: boundSlot,
          grid: { x: msg.grid.x, y: msg.grid.y, z: msg.grid.z },
          targetId: typeof msg.targetId === 'string' ? msg.targetId : null,
          ...(label !== undefined ? { label } : {}),
          createdAt: new Date().toISOString(),
        };
        for (const sock of this.ctx.getWebSockets()) {
          if (this.getAttachment(sock).slot) {
            this.sendWs(sock, pingMsg);
          }
        }
        return;
      }

      case 'emote': {
        if (msg.slot !== boundSlot || !isValidEmoteKind(msg.emote)) {
          this.sendWs(ws, {
            type: 'error',
            code: 'BAD_REQUEST',
            message: 'Invalid emote payload.',
          });
          return;
        }
        const emoteMsg: WsServerMessage = {
          type: 'emote',
          emoteId: generateId(),
          actorSlot: boundSlot,
          emote: msg.emote,
          createdAt: new Date().toISOString(),
        };
        for (const sock of this.ctx.getWebSockets()) {
          if (this.getAttachment(sock).slot) {
            this.sendWs(sock, emoteMsg);
          }
        }
        return;
      }

      case 'command': {
        const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
        const result = await this.executeCommand(boundSlot, msg.command, { senderWs: ws, requestId });
        if (!result.ok) {
          this.sendWs(ws, {
            type: 'error',
            ...(requestId ? { requestId } : {}),
            code: result.code,
            message: result.message,
          });
        }
        return;
      }

      default: {
        this.sendWs(ws, {
          type: 'error',
          code: 'BAD_REQUEST',
          message: 'Unsupported WebSocket message type.',
        });
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleSocketDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleSocketDisconnect(ws);
  }

  private handleSocketDisconnect(ws: WebSocket): void {
    const attachment = this.getAttachment(ws);
    if (attachment.slot) {
      const stillConnected = this.ctx
        .getWebSockets()
        .some((sock) => sock !== ws && this.getAttachment(sock).slot === attachment.slot);
      if (!stillConnected) {
        this.cursors.delete(attachment.slot);
      }
      this.broadcastPresence();
    }
  }
}
