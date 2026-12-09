import { Vector2 } from 'three';
import type { Rand } from '../core/random';
import type { Hole } from '../entities/Hole';
import type { City } from '../world/City';
import type { Prop, Props } from '../world/Props';
import { EAT_RATIO, FIT_RATIO } from './rules';

export type Difficulty = 'easy' | 'normal' | 'hard';

interface Profile {
  /** Seconds between decisions. */
  think: number;
  /** Top speed multiplier. */
  speed: number;
  /** Multiplier on mass gained from everything it eats. */
  gain: number;
  /** Chance to go after a smaller hole when one is close (0..1). */
  aggression: number;
  /** Multiplier on how far away it notices bigger holes. */
  awareness: number;
}

const PROFILES: Record<Difficulty, Profile> = {
  easy: { think: 0.6, speed: 0.65, gain: 0.7, aggression: 0, awareness: 0.6 },
  normal: { think: 0.35, speed: 0.8, gain: 0.8, aggression: 0.5, awareness: 1 },
  hard: { think: 0.2, speed: 0.9, gain: 0.9, aggression: 0.9, awareness: 1.3 },
};

export interface BotContext {
  props: Props;
  holes: readonly Hole[];
  city: City;
}

/**
 * Steers one hole. Priorities each decision: flee bigger holes,
 * chase smaller ones (if aggressive), go for the best food nearby,
 * otherwise wander along the roads.
 */
export class Bot {
  readonly move = new Vector2();
  private readonly profile: Profile;
  private thinkIn = 0;
  private tx = 0;
  private tz = 0;
  private prey: Hole | null = null;
  private food: Prop | null = null;
  private readonly nearby: Prop[] = [];
  /** Seconds since this bot was created; used for ignore timeouts. */
  private clock = 0;
  /** Closest it has got to the current food, and how long since that improved. */
  private bestDist = Infinity;
  private stuckFor = 0;
  /** Food it gave up on (unreachable), and until when to leave it alone. */
  private readonly ignored = new Map<Prop, number>();

  constructor(
    readonly hole: Hole,
    difficulty: Difficulty,
    private readonly rand: Rand,
  ) {
    this.profile = PROFILES[difficulty];
    hole.speedFactor = this.profile.speed;
    hole.gainFactor = this.profile.gain;
    this.thinkIn = rand() * this.profile.think;
  }

  update(dt: number, ctx: BotContext): void {
    const me = this.hole;
    if (!me.alive) {
      this.move.set(0, 0);
      this.prey = null;
      this.food = null;
      return;
    }

    this.clock += dt;
    this.thinkIn -= dt;
    // Retarget early if the food we wanted is gone.
    if (this.food && this.food.state !== 'idle') this.thinkIn = Math.min(this.thinkIn, 0.05);
    if (this.thinkIn <= 0) {
      this.thinkIn = this.profile.think * (0.8 + this.rand() * 0.4);
      this.think(ctx);
    }

    if (this.prey) {
      if (!this.prey.vulnerable) this.prey = null;
      else {
        this.tx = this.prey.x;
        this.tz = this.prey.z;
      }
    } else if (this.food?.walker) {
      // People move: aim at where they are now, not where they were.
      this.tx = this.food.x;
      this.tz = this.food.z;
    }

    const dx = this.tx - me.x;
    const dz = this.tz - me.z;
    const d = Math.hypot(dx, dz);
    if (this.food && this.checkStuck(dt, d)) return;
    if (d < 0.2) {
      this.move.set(0, 0);
      this.thinkIn = Math.min(this.thinkIn, 0.05);
    } else {
      // Ease off when arriving so it doesn't overshoot small targets.
      const speed = Math.min(1, d / Math.max(1, me.radius));
      this.move.set(dx / d, dz / d).multiplyScalar(Math.max(0.35, speed));
    }
  }

  /**
   * Gives up on food it can't get to (no progress for a while), so a prop
   * that won't drop in can't pin the bot in place. Returns true if it gave up.
   */
  private checkStuck(dt: number, d: number): boolean {
    if (d < this.bestDist - 0.25) {
      this.bestDist = d;
      this.stuckFor = 0;
      return false;
    }
    this.stuckFor += dt;
    if (this.stuckFor < 1.2) return false;
    this.ignored.set(this.food!, this.clock + 12);
    this.food = null;
    this.bestDist = Infinity;
    this.stuckFor = 0;
    this.thinkIn = 0;
    this.move.set(0, 0);
    return true;
  }

  private think(ctx: BotContext): void {
    const me = this.hole;
    const r = me.radius;
    this.prey = null;
    const lastFood = this.food;
    this.food = null;
    for (const [p, until] of this.ignored) if (until <= this.clock) this.ignored.delete(p);

    // 1. Flee from anything that could eat us.
    let fx = 0;
    let fz = 0;
    let threatened = false;
    let bestPrey: Hole | null = null;
    let bestPreyD = Infinity;
    for (const h of ctx.holes) {
      if (h === me || !h.alive) continue;
      const dx = me.x - h.x;
      const dz = me.z - h.z;
      const d = Math.hypot(dx, dz) || 0.001;
      if (h.radius >= r * EAT_RATIO) {
        const danger = ((h.radius + r) * 2 + 5) * this.profile.awareness;
        if (d < danger) {
          const w = 1 - d / danger;
          fx += (dx / d) * w;
          fz += (dz / d) * w;
          threatened = true;
        }
      } else if (r >= h.radius * EAT_RATIO && h.vulnerable) {
        const reach = 8 + r * 3;
        if (d < reach && d < bestPreyD) {
          bestPrey = h;
          bestPreyD = d;
        }
      }
    }

    if (threatened) {
      // Steer away from the map edge so it doesn't get cornered.
      const edge = ctx.city.half - r - 6;
      if (me.x > edge) fx -= 1;
      if (me.x < -edge) fx += 1;
      if (me.z > edge) fz -= 1;
      if (me.z < -edge) fz += 1;
      const len = Math.hypot(fx, fz) || 1;
      this.tx = me.x + (fx / len) * 15;
      this.tz = me.z + (fz / len) * 15;
      return;
    }

    // 2. Hunt a smaller hole.
    if (bestPrey && this.rand() < this.profile.aggression) {
      this.prey = bestPrey;
      return;
    }

    // 3. Best food nearby: value weighted against distance.
    const sense = Math.min(40, 8 + r * 4);
    let best: Prop | null = null;
    let bestScore = 0;
    for (const p of ctx.props.grid.query(me.x, me.z, sense, this.nearby)) {
      if (p.state !== 'idle' || p.radius >= r * FIT_RATIO * 0.97 || this.ignored.has(p)) continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      const score = Math.pow(p.value, 0.7) / (d + r);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      if (best !== lastFood) {
        this.bestDist = Infinity;
        this.stuckFor = 0;
      }
      this.food = best;
      this.tx = best.x;
      this.tz = best.z;
      return;
    }

    // 4. Wander to a random spot on the road network.
    if (Math.hypot(this.tx - me.x, this.tz - me.z) < r + 1 || this.rand() < 0.1) {
      const p = ctx.city.randomRoadPoint(this.rand);
      this.tx = p.x;
      this.tz = p.z;
    }
  }
}
