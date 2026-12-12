import type { BuilderSlot, PlotState } from '@gingerbread/domain';
import { constantTimeEqual, hashPairKey } from './crypto.js';

export interface Seat {
  readonly devices: readonly string[];
  readonly recovery?: string;
}

export type RoomState = PlotState & {
  readonly seatKeys?: Partial<Record<BuilderSlot, Seat>>;
};

// Older houses have a bare UUID. A missing key list must never downgrade a new one.
export const privateRoom = (id: string) => id.startsWith('paired_');

export const deviceHeader = 'X-Ginger-Device';
const validKey = /^[a-zA-Z0-9_-]{32}$/;

export async function deviceProof(request: Request) {
  const raw = request.headers.get('Cookie')?.split(';').map(item => item.trim())
    .find(item => item.startsWith('gbSeat='))?.slice(7);
  return raw && validKey.test(raw) ? hashPairKey('seat/' + raw) : null;
}

export function deviceCookie(request: Request, room: string, key: string) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return 'gbSeat=' + key + '; Path=/api/plots/' + room +
    '; HttpOnly; SameSite=Lax; Max-Age=' + (key ? 31_536_000 : 0) + secure;
}

export function ownsSeat(devices: readonly string[] | undefined, proof: string | null) {
  return !!proof && !!devices?.some(device => constantTimeEqual(device, proof));
}

export function matchSeat(state: RoomState, proof: string | null) {
  if (ownsSeat(state.seatKeys?.A?.devices, proof)) return 'A';
  if (ownsSeat(state.seatKeys?.B?.devices, proof)) return 'B';
  return null;
}

export async function matchRecovery(state: RoomState, token: unknown) {
  if (typeof token !== 'string' || !validKey.test(token)) return null;
  const digest = await hashPairKey('restore/' + token);
  for (const slot of ['A', 'B'] as const) {
    const saved = state.seatKeys?.[slot]?.recovery;
    if (saved && constantTimeEqual(saved, digest)) return slot;
  }
  return null;
}
