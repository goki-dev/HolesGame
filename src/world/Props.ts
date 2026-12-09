import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { SpatialGrid } from './SpatialGrid';

const UP = new Vector3(0, 1, 0);

export type PropState = 'idle' | 'falling' | 'gone';

/** One swallowable object. Its origin is the center of its base. */
export interface Prop {
  kind: PropKind;
  /** Instance slot in each of the kind's meshes. */
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Where it was placed, for resetting the map between rounds. */
  homeX: number;
  homeZ: number;
  scale: Vector3;
  /** Radius of the circle that encloses the footprint; must fit inside the hole. */
  radius: number;
  height: number;
  /** How much a hole grows from swallowing this. */
  value: number;
  /** Per-instance colors for tinted parts, by slot. */
  colors: Color[] | null;
  state: PropState;
  // Falling state; offsets are relative to the hole that is swallowing it.
  ox: number;
  oz: number;
  vy: number;
  tilt: number;
  tiltAxis: Vector3;
  /** Animation clock (radians), used by kinds with a pose function. */
  anim: number;
  /** Set for props that walk around (people). */
  walker: Walker | null;
}

/**
 * A prop that walks laps of a rectangular loop (a block's sidewalk).
 * Position along the loop is `t`, from 0 to 4·side.
 */
export interface Walker {
  x0: number;
  z0: number;
  side: number;
  t: number;
  /** +1 or -1 around the loop. */
  dir: number;
  /** Current speed in units per second (animation uses it too). */
  speed: number;
  /** Seconds until it may turn around on its own. */
  turnIn: number;
  t0: number;
  dir0: number;
}

/** Returns a part's local transform for the prop's current pose, or null to use the static one. */
export type PoseFn = (part: number, p: Prop) => Matrix4 | null;

export interface PartDef {
  geometry: BufferGeometry;
  material: Material;
  /** Transform of this part relative to the prop's base. */
  local: Matrix4;
  /** Gets a per-instance color: true for slot 0, or a slot number into Shape.colors. */
  tint?: boolean | number;
}

/** Size and look of one prop before it is placed. */
export interface Shape {
  scale: Vector3;
  radius: number;
  height: number;
  color?: Color;
  /** Several per-instance colors (slot 0 is the same as `color`). */
  colors?: Color[];
}

/** A type of prop: one InstancedMesh per part, sharing instance indices. */
export class PropKind {
  readonly meshes: InstancedMesh[] = [];
  readonly items: Prop[] = [];

  constructor(
    readonly name: string,
    readonly parts: PartDef[],
    readonly pose: PoseFn | null = null,
  ) {}

  build(): void {
    const n = Math.max(1, this.items.length);
    for (const p of this.parts) {
      const mesh = new InstancedMesh(p.geometry, p.material, n);
      mesh.count = this.items.length;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Instances span the whole map and fall around; skip culling by stale bounds.
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.meshes.push(mesh);
    }
  }
}

/**
 * All swallowable props on the map plus the spatial grid used to find them.
 * Usage: define() kinds, tryAdd() props, then build() once.
 */
export class Props {
  readonly group = new Group();
  readonly all: Prop[] = [];
  readonly grid = new SpatialGrid<Prop>(4);
  /** Largest prop radius, used to pad grid queries. */
  maxRadius = 0;

  private readonly kinds = new Map<string, PropKind>();
  private readonly dirty = new Set<InstancedMesh>();
  private readonly nearby: Prop[] = [];

  define(name: string, parts: PartDef[], pose: PoseFn | null = null): void {
    this.kinds.set(name, new PropKind(name, parts, pose));
  }

  /**
   * Place a prop unless it overlaps one already placed (pass gap = null to
   * skip that check, e.g. for people who walk around anyway).
   * Returns the prop, or null if it didn't fit.
   */
  tryAdd(kind: string, x: number, z: number, yaw: number, shape: Shape, gap: number | null = 0.15): Prop | null {
    const k = this.kinds.get(kind);
    if (!k) throw new Error(`Unknown prop kind: ${kind}`);

    if (gap !== null) {
      for (const o of this.grid.query(x, z, shape.radius + this.maxRadius + gap, this.nearby)) {
        if (Math.hypot(o.x - x, o.z - z) < o.radius + shape.radius + gap) return null;
      }
    }

    const p: Prop = {
      kind: k,
      index: k.items.length,
      x,
      y: 0,
      z,
      yaw,
      homeX: x,
      homeZ: z,
      scale: shape.scale,
      radius: shape.radius,
      height: shape.height,
      // Roughly volume, flattened so huge buildings don't dwarf everything else.
      value: Math.pow(shape.radius * shape.radius * shape.height, 0.8),
      colors: shape.colors ?? (shape.color ? [shape.color] : null),
      state: 'idle',
      ox: 0,
      oz: 0,
      vy: 0,
      tilt: 0,
      tiltAxis: new Vector3(1, 0, 0),
      anim: 0,
      walker: null,
    };
    k.items.push(p);
    this.all.push(p);
    this.grid.insert(p, x, z);
    this.maxRadius = Math.max(this.maxRadius, p.radius);
    return p;
  }

  /** Create the instanced meshes. Call once after all props are added. */
  build(): void {
    for (const kind of this.kinds.values()) {
      kind.build();
      for (const mesh of kind.meshes) this.group.add(mesh);
      for (const p of kind.items) {
        this.write(p);
        if (!p.colors) continue;
        kind.parts.forEach((part, i) => {
          if (part.tint === undefined || part.tint === false) return;
          const c = p.colors![part.tint === true ? 0 : part.tint];
          if (c) kind.meshes[i].setColorAt(p.index, c);
        });
      }
    }
    this.flush();
  }

  /** Put every prop back where it started. */
  reset(): void {
    this.grid.clear();
    for (const p of this.all) {
      p.state = 'idle';
      p.x = p.homeX;
      p.z = p.homeZ;
      p.y = 0;
      p.vy = 0;
      p.tilt = 0;
      if (p.walker) {
        p.walker.t = p.walker.t0;
        p.walker.dir = p.walker.dir0;
      }
      this.grid.insert(p, p.x, p.z);
      this.write(p);
    }
    this.flush();
  }

  /** Write a prop's current transform into its instance slots. */
  write(p: Prop): void {
    _q.setFromAxisAngle(UP, p.yaw);
    if (p.tilt !== 0) _q.premultiply(_qt.setFromAxisAngle(p.tiltAxis, p.tilt));
    _m.compose(_pos.set(p.x, p.y, p.z), _q, p.scale);
    const { meshes, parts, pose } = p.kind;
    for (let i = 0; i < meshes.length; i++) {
      const local = (pose && pose(i, p)) || parts[i].local;
      meshes[i].setMatrixAt(p.index, _part.multiplyMatrices(_m, local));
      this.dirty.add(meshes[i]);
    }
  }

  /** Collapse a prop's instances to nothing so they don't draw. */
  hide(p: Prop): void {
    _m.makeScale(0, 0, 0);
    for (const mesh of p.kind.meshes) {
      mesh.setMatrixAt(p.index, _m);
      this.dirty.add(mesh);
    }
  }

  /** Upload changed instance matrices; call once per frame. */
  flush(): void {
    for (const mesh of this.dirty) mesh.instanceMatrix.needsUpdate = true;
    this.dirty.clear();
  }
}

const _m = new Matrix4();
const _part = new Matrix4();
const _q = new Quaternion();
const _qt = new Quaternion();
const _pos = new Vector3();
