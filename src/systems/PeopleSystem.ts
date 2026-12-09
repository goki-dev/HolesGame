import type { Hole } from '../entities/Hole';
import type { Prop, Props } from '../world/Props';
import { walkerPose } from '../world/walk';

const WALK_SPEED = 1.3;
const RUN_SPEED = 4.6;
/** How quickly people change speed (higher = snappier). */
const ACCEL = 6;
/** A hole this close (plus its radius × PANIC_SCALE) makes people run. */
const PANIC_BASE = 5;
const PANIC_SCALE = 2.5;

/**
 * Moves people around their block's sidewalk. They stroll, sometimes turn
 * around, and sprint away along the sidewalk when a hole comes near.
 */
export class PeopleSystem {
  private readonly people: Prop[];
  private readonly pose = { x: 0, z: 0, yaw: 0 };

  constructor(private readonly props: Props) {
    this.people = props.all.filter((p) => p.walker);
  }

  update(dt: number, holes: readonly Hole[]): void {
    const pose = this.pose;
    for (const p of this.people) {
      const w = p.walker!;
      if (p.state !== 'idle') continue;

      // Nearest hole close enough to scare them.
      let threat: Hole | null = null;
      let threatD = Infinity;
      for (const h of holes) {
        if (!h.alive) continue;
        const d = Math.hypot(h.x - p.x, h.z - p.z);
        if (d < PANIC_BASE + h.radius * PANIC_SCALE && d < threatD) {
          threat = h;
          threatD = d;
        }
      }

      let target = WALK_SPEED;
      if (threat) {
        // Run whichever way along the sidewalk gets further from the hole.
        target = RUN_SPEED;
        const probe = 0.6;
        const t = w.t;
        w.t = t + probe;
        walkerPose(w, pose);
        const ahead = Math.hypot(threat.x - pose.x, threat.z - pose.z);
        w.t = t - probe;
        walkerPose(w, pose);
        const behind = Math.hypot(threat.x - pose.x, threat.z - pose.z);
        w.t = t;
        w.dir = ahead >= behind ? 1 : -1;
      } else {
        w.turnIn -= dt;
        if (w.turnIn <= 0) {
          w.turnIn = 4 + Math.random() * 10;
          if (Math.random() < 0.4) w.dir = -w.dir;
        }
      }

      w.speed += (target - w.speed) * (1 - Math.exp(-ACCEL * dt));
      w.t += w.dir * w.speed * dt;
      walkerPose(w, pose);

      this.props.grid.move(p, p.x, p.z, pose.x, pose.z);
      p.x = pose.x;
      p.z = pose.z;
      p.yaw = pose.yaw;
      // Step cycle: a bit faster than speed so running looks frantic.
      p.anim += dt * (3 + w.speed * 2.2);
      p.y = Math.abs(Math.sin(p.anim)) * 0.03 * w.speed;
      this.props.write(p);
    }
  }
}
