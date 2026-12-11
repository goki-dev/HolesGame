import {
  AdditiveBlending,
  AlwaysStencilFunc,
  BackSide,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  ReplaceStencilOp,
  RingGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { GROWTH, START_RADIUS, scoreOf } from '../game/rules';
import type { Skin } from '../game/skins';

/** Stencil value a hole writes; the ground skips pixels with this value. */
export const HOLE_STENCIL_REF = 1;

/** Pit depth at radius 1. Scales with the hole. */
const PIT_DEPTH = 4;
/** How close to the map edge a hole's center may go. */
const EDGE_REACH = 0.4;
/** Swirling streaks that flow from the rim down into the middle. */
const FLOW_STREAKS = 9;
/** How many times a second a streak makes its way from the rim to the middle. */
const FLOW_SPEED = 0.45;
/** Seconds the shrink-away animation takes when a hole is eaten. */
const DEATH_TIME = 0.35;

// Shared by every hole.
let shared: {
  flat: CircleGeometry;
  wall: CylinderGeometry;
  ring: RingGeometry;
  innerRing: RingGeometry;
  streak: RingGeometry;
  maskMat: MeshBasicMaterial;
  wallMat: MeshBasicMaterial;
  floorMat: MeshBasicMaterial;
} | null = null;

function getShared() {
  if (shared) return shared;
  shared = {
    flat: new CircleGeometry(1, 64).rotateX(-Math.PI / 2),
    wall: new CylinderGeometry(1, 1, PIT_DEPTH, 64, 1, true),
    ring: new RingGeometry(1, 1.08, 64).rotateX(-Math.PI / 2),
    innerRing: new RingGeometry(0.96, 1.0, 64).rotateX(-Math.PI / 2),
    // A curved streak: a short piece of a thin ring.
    streak: new RingGeometry(0.9, 0.97, 20, 1, 0, 1.1).rotateX(-Math.PI / 2),
    maskMat: new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: HOLE_STENCIL_REF,
      stencilFunc: AlwaysStencilFunc,
      stencilZPass: ReplaceStencilOp,
    }),
    wallMat: new MeshBasicMaterial({ map: makeWallTexture(), side: BackSide }),
    floorMat: new MeshBasicMaterial({ color: 0x000000 }),
  };
  return shared;
}

/**
 * A hole in the ground. Rendering works in three layers:
 *  1. `mask`: an invisible disc drawn first that writes the stencil buffer.
 *  2. The ground skips stencilled pixels, leaving an opening.
 *  3. `pit`: a dark open cylinder + floor below ground, seen through the opening.
 * Objects that fall below y=0 are hidden by the ground everywhere except
 * through the opening, so they appear to drop into the hole.
 */
export class Hole {
  readonly group = new Group();
  readonly velocity = new Vector2();
  readonly color = new Color();
  radius = START_RADIUS;
  /** Total value swallowed. */
  mass = 0;
  alive = true;
  /** Seconds of spawn protection left (can't eat or be eaten). */
  protectedFor = 0;
  /** Seconds until respawn, while dead. */
  respawnIn = 0;
  /** Multiplier on top speed (bots use it for difficulty). */
  speedFactor = 1;
  /** Multiplier on mass gained (bots use it for difficulty). */
  gainFactor = 1;
  /** Who ate this hole last. */
  eatenBy: Hole | null = null;

  private targetRadius = START_RADIUS;
  private readonly rim = new Group();
  private readonly rimMat = new MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly innerMat = new MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  private readonly inner: Mesh;
  private skin!: Skin;
  private pulse = 0;
  private deathT = 0;
  private hue = 0;
  private readonly streaks: { mesh: Mesh; mat: MeshBasicMaterial; phase: number; angle: number }[] = [];

  /** Base speed in world units per second at radius 1. */
  private readonly baseSpeed = 9 * 0.6; // 40% slower than it used to be
  /** How quickly velocity reaches the target (higher = snappier). */
  private readonly response = 10;
  /** How quickly the radius catches up after swallowing. */
  private readonly growSharpness = 4;

  constructor(
    readonly name: string,
    readonly isPlayer: boolean,
    skin: Skin,
  ) {
    const s = getShared();
    const mask = new Mesh(s.flat, s.maskMat);
    mask.renderOrder = -1; // before the ground

    const wall = new Mesh(s.wall, s.wallMat);
    wall.position.y = -PIT_DEPTH / 2;
    const floor = new Mesh(s.flat, s.floorMat);
    floor.position.y = -PIT_DEPTH;

    const outer = new Mesh(s.ring, this.rimMat);
    this.inner = new Mesh(s.innerRing, this.innerMat);
    this.rim.add(outer, this.inner);
    this.rim.position.y = 0.01;

    this.group.add(mask, wall, floor, this.rim);
    // Faint streaks swirling inwards, just under the lip.
    for (let i = 0; i < FLOW_STREAKS; i++) {
      const mat = new MeshBasicMaterial({ color: 0xa8b8ff, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
      const mesh = new Mesh(s.streak, mat);
      mesh.position.y = -0.02;
      this.group.add(mesh);
      this.streaks.push({ mesh, mat, phase: i / FLOW_STREAKS, angle: (i * 2.4) % (Math.PI * 2) });
    }
    this.setSkin(skin);
    this.applyRadius();
  }

  get x(): number {
    return this.group.position.x;
  }

  get z(): number {
    return this.group.position.z;
  }

  get pitDepth(): number {
    return PIT_DEPTH * this.radius;
  }

  /** Bigger holes move a bit faster so the map never feels slower as you grow. */
  get maxSpeed(): number {
    return this.baseSpeed * (0.85 + 0.15 * this.radius) * this.speedFactor;
  }

  get score(): number {
    return scoreOf(this.mass);
  }

  /** Alive and out of spawn protection. */
  get vulnerable(): boolean {
    return this.alive && this.protectedFor <= 0;
  }

  setSkin(skin: Skin): void {
    this.skin = skin;
    this.color.setHex(skin.color);
    this.rimMat.color.setHex(skin.color);
    this.inner.visible = skin.style === 'dual';
    if (skin.color2 !== undefined) this.innerMat.color.setHex(skin.color2);
  }

  /** Place a fresh, small hole. */
  spawn(x: number, z: number, protection: number): void {
    this.group.position.set(x, 0, z);
    this.group.visible = true;
    this.velocity.set(0, 0);
    this.mass = 0;
    this.radius = this.targetRadius = START_RADIUS;
    this.alive = true;
    this.protectedFor = protection;
    this.deathT = 0;
    this.pulse = 0;
    this.eatenBy = null;
    this.applyRadius();
  }

  die(eater: Hole, respawnDelay: number): void {
    this.alive = false;
    this.mass = 0; // the eater took it
    this.eatenBy = eater;
    this.respawnIn = respawnDelay;
    this.deathT = 0;
    this.velocity.set(0, 0);
  }

  addMass(value: number): void {
    this.mass += value * this.gainFactor;
    this.targetRadius = Math.sqrt(START_RADIUS ** 2 + GROWTH * this.mass);
    // Rim "gulp": a bigger kick for bigger bites relative to our size.
    this.pulse = Math.min(1, this.pulse + 0.25 + value / (this.mass + 5));
  }

  /** Dev helper: jump to a radius by setting the matching mass. */
  setTargetRadius(r: number): void {
    this.mass = Math.max(0, (r * r - START_RADIUS ** 2) / GROWTH);
    this.targetRadius = Math.max(r, START_RADIUS);
  }

  /**
   * @param dt    seconds since the last frame
   * @param move  desired direction, length 0..1
   * @param halfSize  half the map width; the hole stays fully inside
   * @param time  seconds, for animations
   */
  update(dt: number, move: Vector2, halfSize: number, time: number): void {
    if (!this.alive) {
      this.updateDeath(dt);
      return;
    }
    this.protectedFor = Math.max(0, this.protectedFor - dt);

    if (this.radius !== this.targetRadius) {
      this.radius += (this.targetRadius - this.radius) * (1 - Math.exp(-this.growSharpness * dt));
      if (Math.abs(this.targetRadius - this.radius) < 1e-3) this.radius = this.targetRadius;
      this.applyRadius();
    }

    const speed = this.maxSpeed;
    // Frame-rate independent exponential smoothing toward the target velocity.
    const t = 1 - Math.exp(-this.response * dt);
    this.velocity.x += (move.x * speed - this.velocity.x) * t;
    this.velocity.y += (move.y * speed - this.velocity.y) * t;

    const p = this.group.position;
    p.x += this.velocity.x * dt;
    p.z += this.velocity.y * dt;

    // The center may go right up to the map edge (the hole hangs over it),
    // so props parked against the border can still be centered and swallowed.
    const limit = halfSize - EDGE_REACH;
    if (p.x < -limit || p.x > limit) {
      p.x = Math.max(-limit, Math.min(limit, p.x));
      this.velocity.x = 0;
    }
    if (p.z < -limit || p.z > limit) {
      p.z = Math.max(-limit, Math.min(limit, p.z));
      this.velocity.y = 0;
    }

    this.updateRim(dt, time);
    this.updateFlow(dt);
  }

  /** Each streak shrinks from the rim to the middle, turning as it goes, then starts again. */
  private updateFlow(dt: number): void {
    for (const st of this.streaks) {
      st.phase = (st.phase + dt * FLOW_SPEED) % 1;
      const k = st.phase;
      st.mesh.scale.setScalar(1 - k * 0.9);
      st.mesh.rotation.y = st.angle + k * 2.6;
      // Fade in at the rim and out near the middle.
      st.mat.opacity = Math.sin(k * Math.PI) * 0.45;
    }
  }

  private updateRim(dt: number, time: number): void {
    this.pulse *= Math.exp(-7 * dt);
    this.rim.scale.setScalar(1 + 0.12 * this.pulse);
    // Blink while spawn-protected.
    this.rim.visible = this.protectedFor <= 0 || Math.floor(time * 8) % 2 === 0;
    if (this.skin.style === 'rainbow') {
      this.hue = (this.hue + dt * 0.25) % 1;
      this.rimMat.color.setHSL(this.hue, 1, 0.55);
      this.color.copy(this.rimMat.color);
    }
  }

  private updateDeath(dt: number): void {
    if (!this.group.visible) return;
    this.deathT += dt;
    const s = Math.max(0, 1 - this.deathT / DEATH_TIME);
    this.group.scale.setScalar(Math.max(1e-3, this.radius * s));
    if (this.eatenBy) {
      const k = 1 - Math.exp(-12 * dt);
      this.group.position.x += (this.eatenBy.x - this.group.position.x) * k;
      this.group.position.z += (this.eatenBy.z - this.group.position.z) * k;
    }
    if (s === 0) this.group.visible = false;
  }

  private applyRadius(): void {
    this.group.scale.setScalar(this.radius);
  }

  dispose(): void {
    this.rimMat.dispose();
    this.innerMat.dispose();
    for (const st of this.streaks) st.mat.dispose();
  }
}

/** Pit wall: black, with only a hint of colour right at the lip. */
function makeWallTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256); // canvas top = top of the wall
  g.addColorStop(0, '#101218');
  g.addColorStop(0.15, '#000000');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
