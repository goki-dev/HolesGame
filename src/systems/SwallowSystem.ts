import type { Hole } from '../entities/Hole';
import { EDGE_MARGIN, FIT_RATIO } from '../game/rules';
import type { Prop, Props } from '../world/Props';

/** Gravity at radius 1; scaled up for big holes so big things don't fall slowly. */
const GRAVITY = 25;
/** How fast a falling prop slides toward the hole's center. */
const PULL = 4;
/** How fast it tips over (radians per second) and the most it tips. */
const TILT_SPEED = 2.5;
const MAX_TILT = 1.2;

interface Falling {
  prop: Prop;
  hole: Hole;
}

export type SwallowListener = (hole: Hole, prop: Prop) => void;

/**
 * Finds props that fit inside a hole, animates them falling in, and
 * grows the hole when they reach the bottom. Falling props are tracked
 * relative to their hole, so they move with it.
 */
export class SwallowSystem {
  /** Called when a prop finishes falling and the hole has grown. */
  onSwallow: SwallowListener | null = null;

  private readonly falling: Falling[] = [];
  private readonly nearby: Prop[] = [];

  constructor(private readonly props: Props) {}

  update(dt: number, holes: readonly Hole[]): void {
    for (const hole of holes) if (hole.alive) this.capture(hole);
    this.fall(dt);
    this.props.flush();
  }

  /** A hole died: whatever it was swallowing is lost. */
  cancel(hole: Hole): void {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      if (this.falling[i].hole !== hole) continue;
      const p = this.falling[i].prop;
      p.state = 'gone';
      this.props.hide(p);
      this.removeAt(i);
    }
  }

  clear(): void {
    this.falling.length = 0;
  }

  private capture(hole: Hole): void {
    const r = hole.radius;
    this.props.grid.query(hole.x, hole.z, r + this.props.maxRadius, this.nearby);

    for (const p of this.nearby) {
      if (p.state !== 'idle' || p.radius >= r * FIT_RATIO) continue;
      const dx = p.x - hole.x;
      const dz = p.z - hole.z;
      const d = Math.hypot(dx, dz);
      if (d > r - p.radius * EDGE_MARGIN) continue;

      this.props.grid.remove(p, p.x, p.z);
      p.state = 'falling';
      p.ox = dx;
      p.oz = dz;
      p.vy = 0;
      p.tilt = 0;
      // Tip toward the center: rotating "up" about (up × dirToCenter)
      // moves the top toward the center.
      if (d > 1e-3) p.tiltAxis.set(-dz / d, 0, dx / d);
      else p.tiltAxis.set(Math.cos(p.yaw), 0, Math.sin(p.yaw));
      this.falling.push({ prop: p, hole });
    }
  }

  private fall(dt: number): void {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const { prop: p, hole } = this.falling[i];

      // Slide toward the center and keep the prop inside the pit walls.
      const pull = 1 - Math.exp(-PULL * dt);
      p.ox -= p.ox * pull;
      p.oz -= p.oz * pull;
      const maxOff = Math.max(0, hole.radius - p.radius * 0.7);
      const off = Math.hypot(p.ox, p.oz);
      if (off > maxOff) {
        const k = maxOff / off;
        p.ox *= k;
        p.oz *= k;
      }

      p.vy -= GRAVITY * Math.sqrt(Math.max(1, hole.radius)) * dt;
      p.y += p.vy * dt;
      p.tilt = Math.min(p.tilt + TILT_SPEED * dt, MAX_TILT);
      p.x = hole.x + p.ox;
      p.z = hole.z + p.oz;

      // Gone once even its tallest point is under the pit floor.
      if (p.y + p.height + p.radius < -hole.pitDepth) {
        p.state = 'gone';
        this.props.hide(p);
        hole.addMass(p.value);
        this.removeAt(i);
        this.onSwallow?.(hole, p);
      } else {
        this.props.write(p);
      }
    }
  }

  private removeAt(i: number): void {
    this.falling[i] = this.falling[this.falling.length - 1];
    this.falling.pop();
  }
}
