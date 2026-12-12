import {
  SEEDED_SAMPLE_HOUSES,
  readRoomUpdate,
  type BuilderPlotView,
  type CommandChanges,
  type AckReplayResponse,
  type ApiErrorResponse,
  type BuilderSlot,
  type ClaimPlotSlotRequest,
  type ClaimPlotSlotResponse,
  type CreatePlotResponse,
  type ExecutePlotCommandResponse,
  type GetPlotResponse,
  type GetVillageHouseResponse,
  type ListVillageHousesResponse,
  type PlotCommand,
  type PostHouseReactionResponse,
  type PublicHouse,
  type PublishPlotResponse,
  type ReactionKind,
  type UploadSurprisePhotoResponse,
} from '@gingerbread/domain';

const jsonHeaders = { 'Content-Type': 'application/json', Accept: 'application/json' };

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  if (!res.ok) {
    if (isJson) {
      const body = (await res.json().catch(() => null)) as ApiErrorResponse | null;
      if (body?.error) {
        throw new ApiClientError(res.status, body.error.code, body.error.message);
      }
    }
    throw new ApiClientError(res.status, 'INTERNAL_ERROR', `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

// ============================================================================
// Public Village Surface (Unauthenticated Visitor)
// ============================================================================

export async function listVillageHouses(): Promise<readonly PublicHouse[]> {
  try {
    const res = await fetch('/api/village/houses', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return SEEDED_SAMPLE_HOUSES;
    }
    const data = (await res.json()) as ListVillageHousesResponse;
    if (!Array.isArray(data.houses) || data.houses.length === 0) {
      return SEEDED_SAMPLE_HOUSES;
    }
    return data.houses;
  } catch {
    return SEEDED_SAMPLE_HOUSES;
  }
}

export async function getVillageHouse(publicId: string): Promise<PublicHouse> {
  const res = await fetch(`/api/village/houses/${encodeURIComponent(publicId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await parseResponse<GetVillageHouseResponse>(res);
  return data.house;
}

export async function postHouseReaction(
  publicId: string,
  kind: ReactionKind,
): Promise<PostHouseReactionResponse> {
  const res = await fetch(`/api/village/houses/${encodeURIComponent(publicId)}/reactions`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ kind }),
  });
  return parseResponse<PostHouseReactionResponse>(res);
}

// ============================================================================
// Private Pair Surface (Pair Link Capability)
// ============================================================================

export async function createPlot(
  nickname: string,
  title?: string,
): Promise<CreatePlotResponse> {
  const res = await fetch('/api/plots', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ nickname, personal: true, ...(title ? { title } : {}) }),
  });
  return parseResponse<CreatePlotResponse>(res);
}

async function roomRequest<T>(url: string, init: RequestInit, timeoutMs = 10_000): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return await parseResponse<T>(res);
  } finally {
    clearTimeout(timeout);
  }
}

export function getPlot(
  pairKey: string,
  slot?: BuilderSlot | null,
  timeoutMs?: number,
): Promise<GetPlotResponse> {
  const query = slot ? `?slot=${encodeURIComponent(slot)}` : '';
  return roomRequest(`/api/plots/${encodeURIComponent(pairKey)}${query}`, {
    headers: { Accept: 'application/json' },
  }, timeoutMs);
}

export function claimPlotSlot(
  pairKey: string,
  payload: ClaimPlotSlotRequest,
): Promise<ClaimPlotSlotResponse> {
  return roomRequest(`/api/plots/${encodeURIComponent(pairKey)}/claim`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(payload),
  });
}

function builderAccess<T>(pairKey: string, action: 'restore' | 'key' | 'leave', data: object) {
  return roomRequest<T>('/api/plots/' + encodeURIComponent(pairKey) + '/' + action, {
    method: 'POST', headers: jsonHeaders, body: JSON.stringify(data),
  });
}

export function restoreBuilder(pairKey: string, token: string) {
  return builderAccess(pairKey, 'restore', { token });
}

export function makeBuilderKey(pairKey: string, slot: BuilderSlot) {
  return builderAccess<{ token: string }>(pairKey, 'key', { slot });
}

export function forgetDevice(pairKey: string, slot: BuilderSlot) {
  return builderAccess(pairKey, 'leave', { slot });
}

// Both builders use the time assigned by the room when a brick is saved.
type Placement = Extract<PlotCommand, { type: 'place_brick' }>;
export type BrowserCommand = Exclude<PlotCommand, Placement> | Omit<Placement, 'now'>;

export async function executePlotCommand(
  pairKey: string,
  slot: BuilderSlot,
  command: BrowserCommand,
  base?: BuilderPlotView | null,
  seenSeq?: number,
): Promise<ExecutePlotCommandResponse> {
  const reply = await roomRequest<ExecutePlotCommandResponse | CommandChanges>(`/api/plots/${encodeURIComponent(pairKey)}/commands`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ slot, command, after: base?.latestSeq, revision: base?.revision, seenSeq }),
  }, command.type === 'place_brick' ? 5000 : undefined);
  if ('plot' in reply) return reply;
  const update = base && readRoomUpdate(base, reply.changes);
  if (!update) throw new Error('Could not confirm the room update.');
  const { plot, events } = update;
  return { plot, emittedEvents: events.slice(events.length - reply.emitted) };
}

export async function publishPlot(
  pairKey: string,
  slot: BuilderSlot,
  isPublished: boolean,
  title?: string,
): Promise<PublishPlotResponse> {
  const res = await fetch(`/api/plots/${encodeURIComponent(pairKey)}/publish`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ slot, isPublished, ...(title ? { title } : {}) }),
  });
  return parseResponse<PublishPlotResponse>(res);
}

export async function ackReplay(
  pairKey: string,
  slot: BuilderSlot,
  lastSeenSeq: number,
): Promise<AckReplayResponse> {
  const res = await fetch(`/api/plots/${encodeURIComponent(pairKey)}/ack-replay`, {
    method: 'POST',
    keepalive: true,
    headers: jsonHeaders,
    body: JSON.stringify({ slot, lastSeenSeq }),
  });
  return parseResponse<AckReplayResponse>(res);
}

export async function uploadSurprisePhoto(
  pairKey: string,
  blob: Blob,
): Promise<UploadSurprisePhotoResponse> {
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const formData = new FormData();
  formData.append('file', blob, `surprise.${ext}`);

  let res = await fetch(`/api/plots/${encodeURIComponent(pairKey)}/surprises/photo`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: formData,
  });

  // Fallback to raw binary upload if server prefers direct Content-Type image upload
  if (res.status === 415) {
    res = await fetch(`/api/plots/${encodeURIComponent(pairKey)}/surprises/photo`, {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'image/webp',
        Accept: 'application/json',
      },
      body: blob,
    });
  }

  return parseResponse<UploadSurprisePhotoResponse>(res);
}

export async function fetchSurprisePhotoObjectUrl(
  pairKey: string,
  surpriseId: string,
  slot: BuilderSlot,
): Promise<string> {
  const res = await fetch(
    `/api/plots/${encodeURIComponent(pairKey)}/surprises/${encodeURIComponent(surpriseId)}/photo?slot=${encodeURIComponent(slot)}`,
  );
  if (!res.ok) {
    throw new ApiClientError(res.status, 'UNAUTHORIZED', 'Unable to load Surprise photo.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function getPlotWebSocketUrl(pairKey: string, slot: BuilderSlot): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/plots/${encodeURIComponent(pairKey)}/ws?slot=${encodeURIComponent(slot)}`;
}

// ============================================================================
// LocalStorage Slot Persistence (Zero-Login Pair Links, ADR 0002)
// ============================================================================

const SLOT_STORAGE_PREFIX = 'gingerbread:slot:';

export function saveBuilderSlot(plotId: string, slot: BuilderSlot): void {
  try {
    localStorage.setItem(`${SLOT_STORAGE_PREFIX}${plotId}`, JSON.stringify({ plotId, slot }));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function forgetBuilderSlot(plotId: string) {
  try {
    localStorage.removeItem(SLOT_STORAGE_PREFIX + plotId);
  } catch {
    // This browser never saved a seat.
  }
}

export function loadBuilderSlot(plotId: string): BuilderSlot | null {
  try {
    const raw = localStorage.getItem(`${SLOT_STORAGE_PREFIX}${plotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { plotId?: string; slot?: string };
    if (parsed.slot === 'A' || parsed.slot === 'B') {
      return parsed.slot;
    }
    return null;
  } catch {
    return null;
  }
}
