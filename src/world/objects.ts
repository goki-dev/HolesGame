import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Matrix4,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  Shape as Outline,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pick, range, type Rand } from '../core/random';
import type { PartDef, Props, Shape } from './Props';

/**
 * Cars and everyday street objects. Parts that share a material are merged
 * into one geometry, so a detailed car still costs only a few draw calls.
 */

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const TS = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
  T(x, y, z).scale(new Vector3(sx, sy, sz));
const mat = (color: number, extra: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const hsl = (h: number, s: number, l: number) => new Color().setHSL(h, s, l);

type Piece = [BufferGeometry, Matrix4];

/** Bake several transformed geometries into one. */
function merge(pieces: Piece[]): BufferGeometry {
  return mergeGeometries(
    pieces.map(([g, m]) => {
      const c = g.index ? g.toNonIndexed() : g.clone();
      c.deleteAttribute('uv');
      return c.applyMatrix4(m);
    }),
  )!;
}

/** A side profile (x = forward, y = up) extruded across the car's width, with +x turned to face +z. */
function profile(points: [number, number][], width: number): BufferGeometry {
  const outline = new Outline(points.map(([x, y]) => ({ x, y }) as never));
  return new ExtrudeGeometry(outline, { depth: width, bevelEnabled: false })
    .translate(0, 0, -width / 2)
    .rotateY(-Math.PI / 2);
}

const box = new BoxGeometry(1, 1, 1);
const wheelGeo = new CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2);

const paint = mat(0xffffff, { roughness: 0.35, metalness: 0.25 });
const glass = mat(0x1d2836, { roughness: 0.1, metalness: 0.4 });
const rubber = mat(0x1c1c1f, { roughness: 0.95 });
const chrome = mat(0xc9ced6, { roughness: 0.25, metalness: 0.8 });
const trim = mat(0x2a2c31, { roughness: 0.6 });
const headlight = mat(0xfffbe6, { emissive: 0xfff3c0, emissiveIntensity: 0.6, roughness: 0.2 });
const taillight = mat(0xc4161c, { emissive: 0x7a0000, roughness: 0.3 });
const plate = mat(0xf2f2ea);

interface CarSpec {
  /** Body side profile, front at +x. */
  body: [number, number][];
  /** Glasshouse side profile. */
  cabin: [number, number][];
  /** Roof slab: x from, x to, height. */
  roof: [number, number, number];
  width: number;
  /** Wheel x positions (front, back), radius. */
  wheels: [number, number, number];
  extras?: PartDef[];
}

function defineCar(props: Props, name: string, s: CarSpec): void {
  const w = s.width;
  const half = w / 2;
  const front = Math.max(...s.body.map((p) => p[0]));
  const back = Math.min(...s.body.map((p) => p[0]));
  const [rx0, rx1, ry] = s.roof;
  const [wf, wb, wr] = s.wheels;
  const tireW = 0.16;

  const shell: Piece[] = [
    [box, TS(0, ry + 0.015, (rx0 + rx1) / 2, w * 0.98, 0.03, rx1 - rx0)],
    // B-pillars and side mirrors in body color.
    ...[-1, 1].map((sx): Piece => [box, TS(sx * (half - 0.03), ry - 0.16, (rx0 + rx1) / 2, 0.05, 0.32, 0.07)]),
    ...[-1, 1].map((sx): Piece => [box, TS(sx * (half + 0.04), s.cabin[0][1] + 0.06, rx1 + 0.22, 0.09, 0.07, 0.1)]),
  ];
  const wheels: Piece[] = [];
  const hubs: Piece[] = [];
  for (const z of [wf, wb]) {
    for (const sx of [-1, 1]) {
      wheels.push([wheelGeo, TS(sx * (half - tireW / 2 + 0.02), wr, z, tireW, wr, wr)]);
      hubs.push([wheelGeo, TS(sx * (half + 0.025), wr, z, 0.02, wr * 0.55, wr * 0.55)]);
    }
  }
  const lightY = s.body[2]?.[1] ?? 0.45;
  props.define(name, [
    { geometry: profile(s.body, w), material: paint, local: new Matrix4(), tint: true },
    { geometry: profile(s.cabin, w * 0.9), material: glass, local: new Matrix4() },
    { geometry: merge(shell), material: paint, local: new Matrix4(), tint: true },
    { geometry: merge(wheels), material: rubber, local: new Matrix4() },
    { geometry: merge(hubs), material: chrome, local: new Matrix4() },
    {
      geometry: merge([
        [box, TS(0, 0.27, front + 0.01, w * 0.96, 0.12, 0.08)],
        [box, TS(0, 0.27, back - 0.01, w * 0.96, 0.12, 0.08)],
        [box, TS(0, lightY - 0.06, front + 0.005, w * 0.36, 0.1, 0.03)],
      ]),
      material: trim,
      local: new Matrix4(),
    },
    {
      geometry: merge([-1, 1].map((sx): Piece => [box, TS(sx * half * 0.66, lightY - 0.04, front + 0.005, w * 0.24, 0.08, 0.03)])),
      material: headlight,
      local: new Matrix4(),
    },
    {
      geometry: merge([-1, 1].map((sx): Piece => [box, TS(sx * half * 0.7, lightY, back - 0.005, w * 0.22, 0.08, 0.03)])),
      material: taillight,
      local: new Matrix4(),
    },
    {
      geometry: merge([
        [box, TS(0, 0.36, back - 0.03, 0.3, 0.09, 0.02)],
        [box, TS(0, 0.36, front + 0.06, 0.3, 0.09, 0.02)],
      ]),
      material: plate,
      local: new Matrix4(),
    },
    ...(s.extras ?? []),
  ]);
}

/** Vehicles. Each car fits a 1 × 2 footprint like the old box car, so placement is unchanged. */
export function defineVehicles(props: Props): void {
  const sedan: CarSpec = {
    body: [[-1, 0.16], [1, 0.16], [1, 0.46], [0.92, 0.58], [0.4, 0.64], [-0.6, 0.64], [-0.96, 0.6], [-1, 0.46]],
    cabin: [[-0.72, 0.62], [0.42, 0.62], [0.08, 0.96], [-0.46, 0.96]],
    roof: [-0.46, 0.08, 0.96],
    width: 0.96,
    wheels: [0.62, -0.62, 0.2],
  };
  defineCar(props, 'car', sedan);
  defineCar(props, 'hatch', {
    body: [[-0.9, 0.16], [0.95, 0.16], [0.95, 0.46], [0.86, 0.58], [0.38, 0.64], [-0.86, 0.64], [-0.9, 0.5]],
    cabin: [[-0.86, 0.62], [0.4, 0.62], [0.06, 0.98], [-0.78, 0.98]],
    roof: [-0.78, 0.06, 0.98],
    width: 0.94,
    wheels: [0.58, -0.58, 0.2],
  });
  defineCar(props, 'suv', {
    body: [[-1.02, 0.2], [1.02, 0.2], [1.02, 0.58], [0.95, 0.7], [0.5, 0.76], [-1.0, 0.76], [-1.02, 0.6]],
    cabin: [[-0.98, 0.74], [0.5, 0.74], [0.24, 1.18], [-0.94, 1.18]],
    roof: [-0.94, 0.24, 1.18],
    width: 1.02,
    wheels: [0.64, -0.64, 0.25],
    extras: [
      {
        geometry: merge([-1, 1].map((sx): Piece => [box, TS(sx * 0.36, 1.23, -0.35, 0.05, 0.05, 1.1)])),
        material: trim,
        local: new Matrix4(),
      },
    ],
  });
  // Taxi: a yellow sedan with a roof sign and a checker stripe.
  const sign = mat(0xfff6d0, { emissive: 0xffe9a0, emissiveIntensity: 0.4 });
  defineCar(props, 'taxi', {
    ...sedan,
    extras: [
      { geometry: box, material: sign, local: TS(0, 1.04, -0.19, 0.4, 0.13, 0.16) },
      {
        geometry: merge(
          [-1, 1].flatMap((sx) =>
            Array.from({ length: 8 }, (_, i): Piece => [box, TS(sx * 0.485, 0.42 + (i % 2) * 0.05, -0.8 + i * 0.22, 0.01, 0.05, 0.11)]),
          ),
        ),
        material: trim,
        local: new Matrix4(),
      },
    ],
  });
}

/** Everyday sidewalk objects that replace the old plain crates. */
export function defineStreetObjects(props: Props): void {
  const tint = mat(0xffffff, { roughness: 0.7 });
  const card = mat(0xffffff, { roughness: 0.95 });
  const tape = mat(0xd9c08a, { roughness: 0.5 });
  const wood = mat(0xb48452, { roughness: 0.9 });
  const darkWood = mat(0x8a6038, { roughness: 0.9 });
  const metal = mat(0x4a4e56, { roughness: 0.5, metalness: 0.5 });
  const terracotta = mat(0xc0643c, { roughness: 0.9 });
  const leaves = mat(0x4c9e4a, { flatShading: true });
  const dark = mat(0x222428, { roughness: 0.6 });
  const glassFront = mat(0x9fd3ff, { emissive: 0x2a5a80, emissiveIntensity: 0.6, roughness: 0.2 });
  const paper = mat(0xeeeeea);
  const flat = new Matrix4();

  // Cardboard box: brown, with packing tape over the top and down the sides.
  props.define('cardboard', [
    { geometry: box, material: card, local: T(0, 0.5, 0), tint: true },
    {
      geometry: merge([
        [box, TS(0, 1.003, 0, 0.18, 0.01, 1.0)],
        [box, TS(0, 0.88, 0.503, 0.18, 0.24, 0.01)],
        [box, TS(0, 0.88, -0.503, 0.18, 0.24, 0.01)],
      ]),
      material: tape,
      local: flat,
    },
  ]);

  // Slatted wooden crate.
  const slats: Piece[] = [];
  for (const y of [0.18, 0.5, 0.82]) {
    slats.push([box, TS(0, y, 0.47, 1.0, 0.2, 0.06)], [box, TS(0, y, -0.47, 1.0, 0.2, 0.06)]);
    slats.push([box, TS(0.47, y, 0, 0.06, 0.2, 1.0)], [box, TS(-0.47, y, 0, 0.06, 0.2, 1.0)]);
  }
  const posts: Piece[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push([box, TS(sx * 0.46, 0.5, sz * 0.46, 0.1, 1.0, 0.1)]);
  posts.push([box, TS(0, 0.95, 0, 0.92, 0.06, 0.92)]);
  props.define('woodcrate', [
    { geometry: merge(slats), material: wood, local: flat },
    { geometry: merge(posts), material: darkWood, local: flat },
  ]);

  // Steel drum in the instance color, with rolling rings.
  const drum = new CylinderGeometry(0.3, 0.3, 0.9, 16);
  props.define('barrel', [
    { geometry: drum, material: tint, local: T(0, 0.45, 0), tint: true },
    {
      // The top ring sits a little below the lid: level with it, the two lids flickered.
      geometry: merge([0.06, 0.32, 0.58, 0.83].map((y): Piece => [new CylinderGeometry(0.315, 0.315, 0.04, 16), T(0, y, 0)])),
      material: metal,
      local: flat,
    },
  ]);

  // Post box: blue body on a short leg, rounded top, mail slot.
  props.define('mailbox', [
    {
      geometry: merge([
        [box, TS(0, 0.75, 0, 0.45, 0.6, 0.4)],
        [new CylinderGeometry(0.2, 0.2, 0.45, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), TS(0, 1.05, 0, 1, 1, 1)],
      ]),
      material: tint,
      local: flat,
      tint: true,
    },
    { geometry: merge([[box, TS(0, 0.22, 0, 0.12, 0.44, 0.12)], [box, TS(0, 0.95, 0.205, 0.26, 0.04, 0.01)]]), material: dark, local: flat },
  ]);

  // Potted shrub.
  props.define('planter', [
    { geometry: new CylinderGeometry(0.38, 0.28, 0.55, 12), material: terracotta, local: T(0, 0.275, 0) },
    { geometry: new IcosahedronGeometry(0.42, 1), material: leaves, local: TS(0, 0.82, 0, 1, 0.85, 1) },
  ]);

  // Vending machine: colored cabinet, lit window, dark slot.
  props.define('vending', [
    { geometry: box, material: tint, local: TS(0, 0.9, 0, 0.9, 1.8, 0.7), tint: true },
    { geometry: box, material: glassFront, local: TS(-0.1, 1.15, 0.352, 0.55, 0.9, 0.01) },
    { geometry: merge([[box, TS(0.3, 1.1, 0.352, 0.14, 0.4, 0.01)], [box, TS(0, 0.3, 0.352, 0.6, 0.14, 0.01)]]), material: dark, local: flat },
  ]);

  // Newspaper box on a post.
  props.define('newsbox', [
    { geometry: box, material: tint, local: TS(0, 0.75, 0, 0.5, 0.55, 0.42), tint: true },
    { geometry: merge([[box, TS(0, 0.24, 0, 0.08, 0.48, 0.08)], [box, TS(0, 1.04, 0, 0.52, 0.04, 0.44)]]), material: dark, local: flat },
    { geometry: box, material: paper, local: TS(0, 0.82, 0.212, 0.36, 0.22, 0.01) },
  ]);

  // Bicycle on its stand: two wheels, a frame in the instance color.
  const rim = new TorusGeometry(0.32, 0.035, 6, 18).rotateY(Math.PI / 2);
  const bar = (y0: number, z0: number, y1: number, z1: number): Piece => {
    const len = Math.hypot(y1 - y0, z1 - z0);
    const m = T(0, (y0 + y1) / 2, (z0 + z1) / 2)
      .multiply(new Matrix4().makeRotationX(-Math.atan2(z1 - z0, y1 - y0)))
      .scale(new Vector3(0.05, len, 0.05));
    return [box, m];
  };
  props.define('bike', [
    { geometry: merge([[rim, T(0, 0.35, 0.52)], [rim, T(0, 0.35, -0.52)]]), material: rubber, local: flat },
    {
      geometry: merge([bar(0.35, -0.52, 0.72, -0.05), bar(0.35, -0.52, 0.38, 0.05), bar(0.38, 0.05, 0.72, -0.05), bar(0.72, -0.05, 0.72, 0.4), bar(0.35, 0.52, 0.82, 0.42), bar(0.35, 0.05, 0.75, -0.12)]),
      material: tint,
      local: flat,
      tint: true,
    },
    { geometry: merge([[box, TS(0, 0.84, 0.42, 0.5, 0.04, 0.04)], [box, TS(0, 0.78, -0.12, 0.12, 0.05, 0.24)]]), material: dark, local: flat },
  ]);

}

const uni = (s: number, radius: number, height: number, color?: Color): Shape => ({
  scale: new Vector3(s, s, s),
  radius: radius * s,
  height: height * s,
  color,
});

/** Random size and color for the vehicles and street objects. */
export const objectShapes = {
  car: (r: Rand) => uni(range(r, 0.95, 1.08), Math.hypot(0.5, 1), 1.0, carPaint(r)),
  hatch: (r: Rand) => uni(range(r, 0.95, 1.05), Math.hypot(0.48, 0.95), 1.0, carPaint(r)),
  suv: (r: Rand) => uni(range(r, 0.97, 1.08), Math.hypot(0.52, 1.03), 1.25, carPaint(r)),
  taxi: (r: Rand) => uni(range(r, 0.98, 1.05), Math.hypot(0.5, 1), 1.1, hsl(0.13, 0.95, 0.52)),
  cardboard: (r: Rand) => {
    const s = range(r, 0.35, 0.75);
    return uni(s, Math.SQRT1_2, 1, hsl(range(r, 0.07, 0.1), range(r, 0.35, 0.5), range(r, 0.45, 0.58)));
  },
  woodcrate: (r: Rand) => uni(range(r, 0.55, 0.85), Math.SQRT1_2, 1),
  barrel: (r: Rand) => uni(range(r, 0.9, 1.05), 0.3, 0.9, new Color(pick(r, [0x2f5fb3, 0xc23b2f, 0x3a8c4a, 0xe0a52a, 0x4a4e56]))),
  mailbox: (r: Rand) => uni(range(r, 0.95, 1.05), 0.32, 1.25, new Color(pick(r, [0x2b5cb8, 0xc8302b, 0x2f7a3e]))),
  planter: (r: Rand) => uni(range(r, 0.85, 1.15), 0.42, 1.15),
  vending: (r: Rand) => uni(range(r, 0.95, 1.05), Math.hypot(0.45, 0.35), 1.8, new Color(pick(r, [0xc8302b, 0x2b5cb8, 0xe8e8e8, 0x2f8a4a]))),
  newsbox: (r: Rand) => uni(range(r, 0.95, 1.05), 0.33, 1.06, new Color(pick(r, [0x2b5cb8, 0xc8302b, 0xe0a52a, 0x2f8a4a]))),
  bike: (r: Rand) => uni(range(r, 0.95, 1.05), 0.86, 0.9, hsl(r(), 0.7, range(r, 0.4, 0.55))),
};

/** A random parked or driving car body style. */
export function pickCar(r: Rand): 'car' | 'hatch' | 'suv' | 'taxi' {
  const x = r();
  return x < 0.4 ? 'car' : x < 0.65 ? 'hatch' : x < 0.88 ? 'suv' : 'taxi';
}

/** Paint colors weighted toward what you actually see on roads: white, black, silver, grey, then a few colors. */
function carPaint(r: Rand): Color {
  const x = r();
  if (x < 0.22) return new Color(0xeeeeec);
  if (x < 0.38) return new Color(0x1d1e22);
  if (x < 0.54) return new Color(0xaeb3ba);
  if (x < 0.66) return new Color(0x5e636b);
  return pick(r, [hsl(0.0, 0.7, 0.42), hsl(0.6, 0.6, 0.35), hsl(0.58, 0.5, 0.55), hsl(0.33, 0.35, 0.33), hsl(0.08, 0.6, 0.5), hsl(0.95, 0.5, 0.3)]);
}
