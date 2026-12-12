import type { PlacedBrick } from '@gingerbread/domain';

type Piece = Pick<PlacedBrick, 'brickKind' | 'placedAtSeq'>;

function isHalf(piece: Piece) {
  return piece.brickKind === 'heart_left' || piece.brickKind === 'heart_right';
}

export class RoomClock {
  private sample?: { offset: number; trip: number; received: number };
  private half?: { seq: number; time: number };

  record(piece: Piece, createdAt: string, sent?: number, received = Date.now()) {
    const time = Date.parse(createdAt);
    if (!Number.isFinite(time)) return;
    if (isHalf(piece) && piece.placedAtSeq > (this.half?.seq ?? 0)) {
      this.half = { seq: piece.placedAtSeq, time };
    }
    // Only our own request brackets a known instant on the room's clock.
    if (sent === undefined) return;
    const trip = received - sent;
    if (trip < 0 || trip > 1500) return;
    const offset = sent + trip / 2 - time;
    const prior = this.sample;
    // Keep the quickest recent trip unless the two clock estimates no longer overlap.
    if (prior && received - prior.received < 60000 && trip >= prior.trip &&
        Math.abs(offset - prior.offset) <= (trip + prior.trip) / 2 + 20) return;
    this.sample = { offset, trip, received };
  }

  deliveryDelay(createdAt: string, received = Date.now()) {
    const elapsed = received - Date.parse(createdAt) - (this.sample?.offset ?? 0);
    // After a reconnect there is no live walk to match. Let the builder take their time.
    return elapsed > 0 && elapsed < 1000 ? elapsed : 0;
  }

  windowTime(pieces: readonly Piece[], fallback: string) {
    // A replay acknowledgement can change the room timestamp after the click.
    let last = 0;
    for (const piece of pieces) {
      if (isHalf(piece)) last = Math.max(last, piece.placedAtSeq);
    }
    const time = this.half?.seq === last ? this.half.time : Date.parse(fallback);
    const local = new Date(time + (this.sample?.offset ?? 0));
    return Number.isFinite(local.getTime()) ? local.toISOString() : fallback;
  }
}
