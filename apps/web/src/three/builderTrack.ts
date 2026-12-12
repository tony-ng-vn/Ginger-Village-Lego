import { BLUEPRINT_BY_TARGET_ID, BRICK_CATALOG_BY_KIND, getRotatedFootprint, type PlacedBrick, type GridSize } from '@gingerbread/domain';
import { MathUtils, Vector3 } from 'three';
import { delivery, liftPiece, station, walkHome, type Load, type Stance, type Station } from './builderWalk';
import { ground, type Ladder } from './workPath';

function rest(base: Station): Stance {
  return { x: base.x, y: 0, z: base.z, yaw: base.yaw, bend: 0 };
}

// The two builders take short, staggered walks while the book stays open.
function wander(base: Station, ms: number) {
  const home = rest(base);
  const { smoothstep } = MathUtils;
  const t = ms / 1000 % (base.side < 0 ? 10.9 : 13.2);
  const step = smoothstep(t, 0, 1.22) - smoothstep(t, 2.55, 3.85);
  if (base.beside) home.z += base.direction * step * base.stroll;
  else home.x -= base.side * base.direction * step * base.stroll;
  home.yaw -= base.side * (.67 * step - .95 * Math.sin(Math.PI * smoothstep(t, 2.4, 3.97)));
  return home;
}

// One actor per seat persists across held, committed and batched brick meshes.
// The active brick writes before the character reads, once per rendered frame.
export class BuilderTrack {
  partner?: BuilderTrack;
  private space?: Uint8Array;
  bricks: readonly PlacedBrick[] = [];
  ladders: Ladder[] = [];
  base: Station;
  feet: Stance;
  atDoor = false;
  position = new Vector3();
  targetId = '';
  time = -Infinity;
  yaw = 0;
  twist = 0;
  scale = 1;
  handsFree?: Stance;
  private stance?: Stance;
  private carrying = false;
  private trip?: { id: string; start: number; route: ReturnType<typeof delivery> };
  private home?: { at: number; path: ReturnType<typeof walkHome> };
  private idleAt?: number;

  constructor(side: number) {
    this.base = station(side, false, false, false);
    this.feet = rest(this.base);
  }

  private get pause() {
    return this.base.side < 0 ? 3100 : 5450;
  }

  moveTo(base: Station) {
    this.ladders = [];
    this.space = undefined;
    this.base = base;
    this.trip = undefined;
    this.feet = rest(base);
    this.home = undefined;
    this.idleAt = performance.now() + this.pause;
    this.carrying = false;
    this.handsFree = undefined;
  }

  carry(id: string, load: Load, now: number) {
    this.targetId = id;
    this.time = now;
    this.position.copy(load.position);
    this.yaw = load.yaw;
    this.handsFree = load.handsFree;
    this.stance = load.feet;
    this.carrying = true;
  }

  returnTrip(from: Stance) {
    const route = walkHome(this.base, from, ground(this.bricks), this.partner?.space);
    this.space = route.space;
    return route;
  }

  private deliver(id: string, start: Load, destination: Vector3, size?: GridSize) {
    const part = BLUEPRINT_BY_TARGET_ID[id];
    const shape = size ?? (part && getRotatedFootprint(
      BRICK_CATALOG_BY_KIND[part.brickKind].footprint, part.requiredRotation,
    ));
    const route = delivery(this.base, start, destination, false, ground(this.bricks, id), shape, this.partner?.space);
    this.space = route.space;
    this.ladders = route.ladders;
    return route;
  }

  // Walk while the room checks the move. Only a saved brick can start the press.
  approach(id: string, hover: Vector3, now: number, size?: GridSize) {
    if (this.trip?.id !== id) {
      const start = this.targetId === id ? this : liftPiece(this.base, 260);
      this.trip = { id, start: now, route: this.deliver(id, start, hover, size) };
    }
    return this.trip.route.at(now - this.trip.start);
  }

  cancelApproach(id: string) {
    if (this.trip?.id === id) this.trip = undefined;
  }

  send(id: string, destination: Vector3, at: number, delay = 0, size?: GridSize) {
    const seen = id === this.targetId && at - this.time < 700;
    const start = seen ? this : liftPiece(this.base, 260);
    const trip = this.trip?.id === id ? this.trip : undefined;
    const path = trip?.route ?? this.deliver(id, start, destination, size);
    const elapsed = trip ? Math.max(0, at - trip.start) : 0;
    // A live walk already spent part of the wait on screen. Only speed up the
    // missing part, keeping the full route and at least half its normal time.
    const remaining = Math.max(0, path.duration - elapsed);
    const duration = Math.max(remaining / 2, path.duration - Math.max(elapsed, delay));
    const speed = duration ? remaining / duration : 1;
    this.cancelApproach(id);
    const twist = seen ? this.twist : 0;
    const scale = seen ? this.scale : 1;
    if (at >= this.time) this.targetId = id;
    let released: number | undefined;
    return {
      duration,
      // Finish the last placement as the next piece lifts. The press keeps its own clock.
      flightTime: (ms: number) => {
        if (released === undefined && this.targetId !== id) released = ms;
        if (released === undefined) return ms;
        const glide = 120;
        const skip = Math.max(0, duration - released - glide);
        return ms + skip * MathUtils.smoothstep(ms - released, 0, glide);
      },
      at: (ms: number) => path.at(ms * speed + elapsed),
      twist, scale,
      hold: (load: Load, now: number) => {
        if (this.targetId !== id) return;
        const bend = MathUtils.clamp((destination.y - load.position.y) * 1.17, 0, 1);
        const feet = load.feet ?? { ...path.end, bend };
        this.ladders = path.ladders;
        this.carry(id, { ...load, feet }, now);
      },
    };
  }

  sample(now: number, still: boolean, away = false) {
    const holding = this.carrying && !this.handsFree;
    if (this.carrying) {
      this.carrying = false;
      this.feet = this.handsFree ?? this.stance ?? this.feet;
      this.home = undefined;
      this.idleAt = undefined;
    } else if (still) {
      this.feet = rest(this.base);
      this.space = undefined;
      this.ladders = [];
      this.home = undefined;
      this.idleAt = undefined;
    } else {
      const wandering = this.idleAt !== undefined && now >= this.idleAt;
      if (this.idleAt === undefined || (away && wandering)) {
        this.home = { at: now, path: this.returnTrip(this.feet) };
        this.ladders = this.home.path.ladders;
        this.idleAt = now + this.home.path.duration + this.pause;
      }
      if (away) this.idleAt = Infinity;
      else if (this.idleAt === Infinity) this.idleAt = now + this.pause;
      if (this.home && now - this.home.at >= this.home.path.duration) {
        this.home = undefined;
        this.ladders = [];
        this.space = undefined;
      }
      this.feet = this.home
        ? this.home.path.at(now - this.home.at)
        : wander(this.base, Math.max(0, now - this.idleAt));
    }
    return { feet: this.feet, holding, resting: away && !holding && !this.home };
  }
}
