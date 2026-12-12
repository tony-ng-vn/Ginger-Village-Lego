import { MathUtils, Vector3 } from 'three';
import { builderAt, delivery, liftPiece, station, walkHome, type Load, type Stance, type Station } from './builderWalk';

function rest(base: Station): Stance {
  return { x: base.x, y: 0, z: base.z, yaw: base.yaw, bend: 0 };
}

// The two builders take short, staggered walks while the book stays open.
function wander(base: Station, ms: number) {
  const home = rest(base);
  const { smoothstep } = MathUtils;
  const t = ms / 1000 % (base.side < 0 ? 10.9 : 13.2);
  const step = smoothstep(t, 0, 1.22) - smoothstep(t, 2.55, 3.85);
  const reach = base.garden ? .55 : 1.14;
  if (base.beside) home.z += base.direction * step * reach;
  else home.x -= base.side * base.direction * step * reach;
  home.yaw -= base.side * (.67 * step - .95 * Math.sin(Math.PI * smoothstep(t, 2.4, 3.97)));
  return home;
}

// One actor per seat persists across held, committed and batched brick meshes.
// The active brick writes before the character reads, once per rendered frame.
export class BuilderTrack {
  base: Station;
  feet: Stance;
  position = new Vector3();
  targetId = '';
  time = -Infinity;
  yaw = 0;
  twist = 0;
  scale = 1;
  private carrying = false;
  private home?: { at: number; path: ReturnType<typeof walkHome> };
  private idleAt?: number;

  constructor(side: number) {
    this.base = station(side, false, false, false);
    this.feet = rest(this.base);
  }

  moveTo(base: Station) {
    this.base = base;
    this.feet = rest(base);
    this.home = undefined;
    this.idleAt = performance.now() + (base.side < 0 ? 3100 : 5450);
    this.carrying = false;
  }

  carry(id: string, load: Load, now: number) {
    this.targetId = id;
    this.time = now;
    this.position.copy(load.position);
    this.yaw = load.yaw;
    this.carrying = true;
  }

  send(id: string, destination: Vector3, at: number) {
    const seen = id === this.targetId && at - this.time < 700;
    const start = seen ? this : liftPiece(this.base, 260);
    const path = delivery(this.base, start, destination);
    const twist = seen ? this.twist : 0;
    const scale = seen ? this.scale : 1;
    if (at >= this.time) this.targetId = id;
    return {
      ...path, twist, scale,
      hold: (load: Load, now: number) => {
        if (this.targetId === id) this.carry(id, load, now);
      },
    };
  }

  sample(now: number, still: boolean) {
    const holding = this.carrying;
    this.carrying = false;
    if (holding) {
      this.feet = builderAt(this, this.base);
      this.home = undefined;
      this.idleAt = undefined;
    } else if (still) {
      this.feet = rest(this.base);
      this.home = undefined;
    } else {
      if (this.idleAt === undefined) {
        this.home = { at: now, path: walkHome(this.base, this.feet) };
        this.idleAt = now + this.home.path.duration + (this.base.side < 0 ? 3100 : 5450);
      }
      if (this.home && now - this.home.at >= this.home.path.duration) this.home = undefined;
      this.feet = this.home
        ? this.home.path.at(now - this.home.at)
        : wander(this.base, Math.max(0, now - this.idleAt));
    }
    return { feet: this.feet, holding };
  }
}
