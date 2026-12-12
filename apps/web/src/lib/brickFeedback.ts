export type DeliveryTiming = { at: number; delay: number };
export type MovingBricks = Readonly<Record<string, DeliveryTiming>>;

export const CONTACT_MS = 103;
export const HOVER_HEIGHT = 0.72;

// Times of the main click in each cut of brick-foley.wav, measured before repitching.
const SNAP_MS = [41.9, 31, 34.3, 31.3, 28.3, 67.2];
const CUT_SECONDS = 0.14;
const recordings = {
  pickup: { first: 0, count: 4, gain: 0.52 },
  snap: { first: 4, count: SNAP_MS.length, gain: 1 },
  join: { first: 4, count: 1, gain: 1 },
  align: { first: 10, count: 3, gain: 0.29 },
  miss: { first: 10, count: 3, gain: 0.16 },
  remove: { first: 13, count: 3, gain: 0.75 },
};

export type Contact = keyof typeof recordings;

export function recordedTake(kind: Contact, index: number, studs: number) {
  const { first, count, gain } = recordings[kind];
  const variation = index % count;
  let rate = kind === 'join' ? 0.81 : studs === 1 ? 1.04 : studs > 2 ? 0.95 : 1;
  // The tap and graze use the same three brush cuts at different speeds.
  if (kind === 'align') rate *= 1.6;
  if (kind === 'miss') rate *= 0.5;
  return {
    offset: (first + variation) * CUT_SECONDS,
    duration: CUT_SECONDS,
    gain,
    rate,
    lockMs: kind === 'snap' || kind === 'join' ? SNAP_MS[variation]! / rate : 0,
  };
}

export function seatPose(elapsed: number, still: boolean, lockMs = 40) {
  if (still) return { height: 0, contact: true };
  if (elapsed < CONTACT_MS) {
    const fall = (Math.max(0, elapsed) / CONTACT_MS) ** 2;
    return { height: HOVER_HEIGHT * (1 - fall) + 0.18 * fall, contact: false };
  }
  // The studs resist briefly before the last fraction of the press.
  const press = Math.min(1, (elapsed - CONTACT_MS) / lockMs);
  return { height: 0.18 * (1 - press ** 2), contact: true };
}
