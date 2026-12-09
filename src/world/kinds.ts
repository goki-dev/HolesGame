import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  Matrix4,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  SphereGeometry,
  Vector3,
  Vector4,
} from 'three';
import { chance, pick, range, type Rand } from '../core/random';
import { defineStreetObjects, defineVehicles, objectShapes } from './objects';
import type { PartDef, PoseFn, Props, Shape } from './Props';

/**
 * Every swallowable object type, built from primitives so there is
 * nothing to download. Each prop's origin is the center of its base.
 */

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const TS = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
  T(x, y, z).scale(new Vector3(sx, sy, sz));

const mat = (color: number, extra: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color, roughness: 0.8, ...extra });

export function defineKinds(props: Props): void {
  const box = new BoxGeometry(1, 1, 1);
  const tint = mat(0xffffff, { roughness: 0.7 });
  const tintFlat = mat(0xffffff, { flatShading: true });
  const wood = mat(0x9b6b43);
  const darkMetal = mat(0x3a3d44, { roughness: 0.6 });
  const glass = mat(0x2a3a4e, { roughness: 0.25 });
  const rubber = mat(0x1f1f22, { roughness: 0.95 });
  const bark = mat(0x7a5232, { roughness: 0.95 });
  const leaves = mat(0x3f9b54, { flatShading: true });
  const pineLeaves = mat(0x2f7d4a, { flatShading: true });
  const stone = mat(0xb8b2a6);
  const water = mat(0x4aa3df, { roughness: 0.15 });
  const red = mat(0xd63a32, { roughness: 0.5 });
  const orange = mat(0xff7a1a, { roughness: 0.6 });
  const white = mat(0xf2f2f2);
  const binGreen = mat(0x2e6b4f);
  const lampLight = mat(0xfff3c4, { emissive: 0xffd970, emissiveIntensity: 0.8 });
  const roofTile = mat(0x9c4a3c);
  const door = mat(0x5a3b26);
  const roofTop = mat(0x6f737c);

  const wheel = new CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2);

  props.define('cone', [
    { geometry: box, material: darkMetal, local: TS(0, 0.03, 0, 0.45, 0.06, 0.45) },
    { geometry: new CylinderGeometry(0.04, 0.2, 0.55, 12), material: orange, local: T(0, 0.335, 0) },
    { geometry: new CylinderGeometry(0.11, 0.135, 0.09, 12), material: white, local: T(0, 0.33, 0) },
  ]);

  props.define('hydrant', [
    { geometry: new CylinderGeometry(0.14, 0.16, 0.5, 10), material: red, local: T(0, 0.25, 0) },
    { geometry: new SphereGeometry(0.15, 10, 6), material: red, local: T(0, 0.5, 0) },
    { geometry: box, material: red, local: TS(0, 0.32, 0, 0.42, 0.1, 0.1) },
  ]);

  props.define('trash', [
    { geometry: new CylinderGeometry(0.26, 0.22, 0.75, 12), material: binGreen, local: T(0, 0.375, 0) },
    { geometry: new CylinderGeometry(0.28, 0.28, 0.06, 12), material: darkMetal, local: T(0, 0.78, 0) },
  ]);

  props.define('lamp', [
    { geometry: new CylinderGeometry(0.06, 0.09, 3.2, 8), material: darkMetal, local: T(0, 1.6, 0) },
    { geometry: box, material: darkMetal, local: TS(0.25, 3.15, 0, 0.5, 0.06, 0.06) },
    { geometry: box, material: lampLight, local: TS(0.5, 3.08, 0, 0.35, 0.12, 0.22) },
  ]);

  props.define('bush', [
    { geometry: new IcosahedronGeometry(0.55, 0), material: tintFlat, local: TS(0, 0.42, 0, 1, 0.8, 1), tint: true },
  ]);

  props.define('bench', [
    { geometry: box, material: wood, local: TS(0, 0.45, 0, 1.6, 0.08, 0.5) },
    { geometry: box, material: wood, local: TS(0, 0.75, -0.22, 1.6, 0.4, 0.07) },
    { geometry: box, material: darkMetal, local: TS(-0.7, 0.22, 0, 0.08, 0.45, 0.45) },
    { geometry: box, material: darkMetal, local: TS(0.7, 0.22, 0, 0.08, 0.45, 0.45) },
  ]);

  const pole = new CylinderGeometry(0.05, 0.05, 2, 6);
  props.define('stall', [
    { geometry: box, material: wood, local: TS(0, 0.45, 0, 2, 0.9, 1.1) },
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({ geometry: pole, material: darkMetal, local: T(0.95 * sx, 1.0, 0.5 * sz) })),
    ),
    { geometry: box, material: tint, local: TS(0, 2.05, 0, 2.3, 0.12, 1.5), tint: true },
  ]);

  defineVehicles(props);
  defineStreetObjects(props);

  props.define('bus', [
    { geometry: box, material: tint, local: TS(0, 1.35, 0, 2, 2.2, 6.4), tint: true },
    { geometry: box, material: glass, local: TS(0, 1.75, 0, 2.04, 0.6, 6.0) },
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({
        geometry: wheel,
        material: rubber,
        local: TS(1.0 * sx, 0.38, 2.2 * sz, 0.25, 0.38, 0.38),
      })),
    ),
  ]);

  props.define('pine', [
    { geometry: new CylinderGeometry(0.15, 0.2, 1.0, 8), material: bark, local: T(0, 0.5, 0) },
    { geometry: new CylinderGeometry(0, 0.9, 1.5, 8), material: pineLeaves, local: T(0, 1.55, 0) },
    { geometry: new CylinderGeometry(0, 0.65, 1.2, 8), material: pineLeaves, local: T(0, 2.3, 0) },
  ]);

  props.define('oak', [
    { geometry: new CylinderGeometry(0.15, 0.22, 1.4, 8), material: bark, local: T(0, 0.7, 0) },
    { geometry: new IcosahedronGeometry(1, 1), material: leaves, local: TS(0, 2.0, 0, 1, 0.9, 1) },
  ]);

  props.define('fountain', [
    { geometry: new CylinderGeometry(2.4, 2.6, 0.6, 24), material: stone, local: T(0, 0.3, 0) },
    { geometry: new CylinderGeometry(2.15, 2.15, 0.1, 24), material: water, local: T(0, 0.58, 0) },
    { geometry: new CylinderGeometry(0.3, 0.4, 1.6, 10), material: stone, local: T(0, 1.1, 0) },
    { geometry: new CylinderGeometry(0.9, 0.4, 0.3, 16), material: stone, local: T(0, 1.9, 0) },
  ]);

  props.define('house', [
    { geometry: box, material: tint, local: T(0, 0.5, 0), tint: true },
    { geometry: roofGeometry(), material: roofTile, local: TS(0, 1, 0, 1.12, 0.55, 1.1) },
    { geometry: box, material: door, local: TS(0, 0.3, 0.5, 0.18, 0.6, 0.02) },
  ]);

  definePeople(props, box);

  props.define('building', [
    { geometry: box, material: windowed(), local: T(0, 0.5, 0), tint: true },
    { geometry: box, material: roofTop, local: TS(0, 1.0, 0, 0.92, 0.015, 0.92) },
    { geometry: box, material: roofTop, local: TS(0.2, 1.02, -0.15, 0.22, 0.03, 0.18) },
  ]);
}

/**
 * Pedestrian color slots. Tinted parts read these from each person, so one
 * kind covers every skin tone, hair color and clothing color.
 */
const TOP = 0;
const BOTTOM = 1;
const SKIN = 2;
const HAIR = 3;

/** A body material: a fixed material, or a per-person color slot. */
type Cloth = MeshStandardMaterial | number;

/**
 * Pedestrians. Every outfit shares the same body (parts 0–3 are the limbs the
 * walk cycle animates) and adds its own extras: hair, ties, hats, vests.
 */
function definePeople(props: Props, box: BoxGeometry): void {
  const pose = makePersonPose();
  const tinted = mat(0xffffff, { roughness: 0.75 });
  const head = new SphereGeometry(0.15, 10, 8);
  const part = (geometry: BufferGeometry, c: Cloth, local: Matrix4): PartDef =>
    typeof c === 'number' ? { geometry, material: tinted, local, tint: c } : { geometry, material: c, local };

  const body = (legs: Cloth, arms: Cloth, torso: Cloth, extras: PartDef[], face: Cloth = SKIN): PartDef[] => [
    part(box, legs, limb(-0.09, LEG_HIP, LEG, 0.13, 0.15, 0)),
    part(box, legs, limb(0.09, LEG_HIP, LEG, 0.13, 0.15, 0)),
    part(box, arms, limb(-0.25, ARM_SHOULDER, ARM, 0.09, 0.1, 0)),
    part(box, arms, limb(0.25, ARM_SHOULDER, ARM, 0.09, 0.1, 0)),
    part(box, torso, TS(0, 1.05, 0, 0.4, 0.6, 0.22)),
    part(head, face, T(0, 1.5, 0)),
    ...extras,
  ];
  const define = (name: string, parts: PartDef[]) => props.define(name, parts, pose);

  // Hair: a cap over the top of the head, plus a fall down the back for long hair.
  const dome = new SphereGeometry(0.165, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const shortHair = part(dome, HAIR, T(0, 1.51, -0.012));
  const longHair = [shortHair, part(box, HAIR, TS(0, 1.36, -0.1, 0.3, 0.4, 0.08))];
  const ponytail = [shortHair, part(box, HAIR, TS(0, 1.46, -0.19, 0.09, 0.26, 0.09))];
  const skirt = (len: number) => part(new CylinderGeometry(0.21, 0.28, len, 10), BOTTOM, T(0, 0.86 - len / 2, 0));

  // Office workers: jacket and trousers or skirt, white shirt, tie or collar.
  const shirt = mat(0xf4f4f0);
  const tie = mat(0x9c1f2e, { roughness: 0.5 });
  define('office-m', body(BOTTOM, TOP, TOP, [
    shortHair,
    part(box, shirt, TS(0, 1.24, 0.112, 0.14, 0.22, 0.01)),
    part(box, tie, TS(0, 1.14, 0.12, 0.05, 0.32, 0.01)),
  ]));
  define('office-f', body(SKIN, TOP, TOP, [
    ...longHair,
    skirt(0.36),
    part(box, shirt, TS(0, 1.25, 0.112, 0.16, 0.18, 0.01)),
  ]));

  // Casual: T-shirt or hoodie with jeans, or a dress for some women.
  define('casual-m', body(BOTTOM, TOP, TOP, [shortHair]));
  define('casual-f', body(BOTTOM, TOP, TOP, ponytail));
  define('casual-dress', body(SKIN, SKIN, TOP, [...longHair, skirt(0.42)]));

  // Police: light-blue shirt, dark-blue trousers and peaked cap, gold badge.
  const copShirt = mat(0x5fb0ff, { roughness: 0.6 });
  const copDark = mat(0x234a86, { roughness: 0.6 });
  const brim = mat(0x111318, { roughness: 0.5 });
  const gold = mat(0xffcc33, { roughness: 0.3, metalness: 0.6, emissive: 0x332200 });
  define('police', body(copDark, copShirt, copShirt, [
    part(new CylinderGeometry(0.17, 0.15, 0.1, 12), copDark, T(0, 1.66, 0)),
    part(box, brim, TS(0, 1.62, 0.12, 0.26, 0.025, 0.14)),
    part(box, gold, TS(-0.1, 1.2, 0.115, 0.08, 0.09, 0.015)),
    part(box, HAIR, TS(0, 1.47, -0.13, 0.24, 0.12, 0.06)),
  ]));

  // Chefs: white double-breasted jacket, dark trousers, tall toque.
  const chefWhite = mat(0xf7f7f5, { roughness: 0.85 });
  const chefPants = mat(0x2b2b2e);
  const button = mat(0x222222);
  define('chef', body(chefPants, chefWhite, chefWhite, [
    part(new CylinderGeometry(0.13, 0.13, 0.22, 12), chefWhite, T(0, 1.73, 0)),
    part(head, chefWhite, TS(0, 1.88, 0, 1.25, 0.75, 1.25)),
    part(box, mat(0xd63a32), TS(0, 1.33, 0.1, 0.2, 0.06, 0.04)),
    ...[0.06, -0.06].flatMap((x) => [1.18, 1.03, 0.88].map((y) => part(box, button, TS(x, y, 0.113, 0.035, 0.035, 0.01)))),
  ]));

  // Engineers: hi-vis vest with reflective stripes, jeans, yellow hard hat.
  const vest = mat(0xff7a1a, { roughness: 0.6, emissive: 0x401800 });
  const reflect = mat(0xe8eef2, { roughness: 0.2, metalness: 0.5 });
  const hat = mat(0xffd21f, { roughness: 0.4 });
  define('engineer', body(mat(0x3b5f8f), TOP, TOP, [
    part(box, vest, TS(0, 1.06, 0, 0.42, 0.52, 0.24)),
    part(box, reflect, TS(0, 0.98, 0, 0.43, 0.05, 0.25)),
    part(box, reflect, TS(0, 1.14, 0, 0.43, 0.05, 0.25)),
    part(dome, hat, T(0, 1.55, 0)),
    part(new CylinderGeometry(0.21, 0.21, 0.03, 14), hat, T(0, 1.56, 0.02)),
  ]));

  // Costumed hero fans: red armored suit, silver chest plate and belt,
  // red helmet with a black visor, glowing faceted eyes and a gold crest.
  const heroRed = mat(0xd81e28, { roughness: 0.4, metalness: 0.2 });
  const darkRed = mat(0x5a0a0f, { roughness: 0.6 });
  const silver = mat(0xc9d3d6, { roughness: 0.3, metalness: 0.7 });
  const visor = mat(0x160406, { roughness: 0.3 });
  const bugEye = mat(0xff3b30, { roughness: 0.2, emissive: 0x900810, metalness: 0.3 });
  const crest = mat(0xffd23f, { roughness: 0.3, metalness: 0.6, emissive: 0x332200 });
  const eyeBall = new SphereGeometry(1, 10, 8);
  define('hero', body(darkRed, heroRed, heroRed, [
    part(box, silver, TS(0, 1.18, 0.02, 0.42, 0.24, 0.24)),
    part(box, silver, TS(0, 0.8, 0, 0.42, 0.08, 0.24)),
    part(box, crest, TS(0, 0.8, 0.125, 0.09, 0.07, 0.02)),
    part(box, visor, TS(0, 1.52, 0.09, 0.27, 0.09, 0.08)),
    part(eyeBall, bugEye, TS(-0.07, 1.525, 0.12, 0.065, 0.04, 0.04)),
    part(eyeBall, bugEye, TS(0.07, 1.525, 0.12, 0.065, 0.04, 0.04)),
    part(box, crest, TS(0, 1.64, 0.09, 0.06, 0.07, 0.03)),
  ], heroRed));
}

export type Look = 'office' | 'casual' | 'police' | 'chef' | 'engineer' | 'hero';

const SKINS = [0xffdbac, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3a1e];
const HAIRS = [0x1b1714, 0x1b1714, 0x3b2a1e, 0x6a4e32, 0xa5754a, 0xd8b46a, 0x9a9a9a, 0xa8432a];
const SUITS = [0x34373f, 0x5d626c, 0x26304a, 0x4e3e30, 0x1f2024, 0x8a8170];
const PANTS = [0x2f4d78, 0x3b5f8f, 0x22324d, 0x2a2a2e, 0x7a6a50, 0x5d626c];

/**
 * Pick the kind and look of one pedestrian: gender, clothes, skin and hair.
 * About half of everyone who isn't in a costume or uniform is a woman.
 */
export function rollPerson(r: Rand, look: Look): { kind: string; shape: Shape } {
  const c = (hex: number) => new Color(hex);
  const skin = c(pick(r, SKINS));
  const hair = c(pick(r, HAIRS));
  const woman = chance(r, 0.5);
  let kind: string = look;
  let top = c(0xffffff);
  let bottom = c(0xffffff);
  let height = 1.68;
  switch (look) {
    case 'office': {
      const suit = c(pick(r, SUITS));
      kind = woman ? 'office-f' : 'office-m';
      top = suit;
      bottom = woman && chance(r, 0.5) ? c(0x1f2024) : suit;
      break;
    }
    case 'casual':
      kind = woman ? (chance(r, 0.45) ? 'casual-dress' : 'casual-f') : 'casual-m';
      top = hsl(r(), range(r, 0.45, 0.85), range(r, 0.45, 0.68));
      bottom = kind === 'casual-dress' ? top : c(pick(r, PANTS));
      break;
    case 'engineer':
      top = hsl(pick(r, [0.6, 0.0, 0.33, 0.08]), 0.45, range(r, 0.35, 0.5));
      height = 1.75;
      break;
    case 'chef':
      height = 2.0;
      break;
    case 'police':
      height = 1.72;
      break;
  }
  const s = range(r, woman ? 0.9 : 0.95, woman ? 1.02 : 1.1);
  return {
    kind,
    shape: { scale: new Vector3(s, s, s), radius: 0.3 * s, height: height * s, colors: [top, bottom, skin, hair] },
  };
}

// Person limb layout: pivot height and length.
const LEG_HIP = 0.75;
const LEG = 0.75;
const ARM_SHOULDER = 1.32;
const ARM = 0.55;

/** A limb box hanging from a pivot at (x, pivotY), swung forward by `angle` around X. */
function limb(x: number, pivotY: number, len: number, w: number, d: number, angle: number, out = new Matrix4()): Matrix4 {
  return out
    .makeTranslation(x, pivotY, 0)
    .multiply(_rot.makeRotationX(angle))
    .multiply(_off.makeTranslation(0, -len / 2, 0))
    .multiply(_scl.makeScale(w, len, d));
}
const _rot = new Matrix4();
const _off = new Matrix4();
const _scl = new Matrix4();

/** Walk/run cycle: legs and arms swing opposite each other, wider when running. */
function makePersonPose(): PoseFn {
  const out = new Matrix4();
  return (part, p) => {
    if (part > 3) return null; // torso and head don't move
    const speed = p.walker?.speed ?? 0;
    const amp = Math.min(0.9, 0.22 * speed);
    const s = Math.sin(p.anim) * amp;
    switch (part) {
      case 0:
        return limb(-0.09, LEG_HIP, LEG, 0.13, 0.15, s, out);
      case 1:
        return limb(0.09, LEG_HIP, LEG, 0.13, 0.15, -s, out);
      case 2:
        return limb(-0.25, ARM_SHOULDER, ARM, 0.09, 0.1, -s * 0.9, out);
      default:
        return limb(0.25, ARM_SHOULDER, ARM, 0.09, 0.1, s * 0.9, out);
    }
  };
}

/** Uniformly scaled shape. */
function uni(s: number, radius: number, height: number, color?: Color): Shape {
  return { scale: new Vector3(s, s, s), radius: radius * s, height: height * s, color };
}

const hsl = (h: number, s: number, l: number) => new Color().setHSL(h, s, l);

/** Random size and color for each kind. Sized kinds take their dimensions. */
export const shapes = {
  ...objectShapes,
  cone: (r: Rand) => uni(range(r, 0.9, 1.15), 0.32, 0.61),
  hydrant: (r: Rand) => uni(range(r, 0.95, 1.1), 0.24, 0.65),
  trash: (r: Rand) => uni(range(r, 0.95, 1.05), 0.3, 0.81),
  lamp: (r: Rand) => uni(range(r, 0.95, 1.05), 0.3, 3.3),
  bush: (r: Rand) => uni(range(r, 0.8, 1.3), 0.55, 0.9, hsl(range(r, 0.26, 0.34), 0.5, range(r, 0.32, 0.42))),
  bench: (r: Rand) => uni(range(r, 0.95, 1.05), 0.85, 0.95),
  stall: (r: Rand) => uni(1, 1.37, 2.1, hsl(r(), 0.7, 0.55)),
  bus: (r: Rand) => uni(1, Math.hypot(1, 3.2), 2.45, r() < 0.6 ? hsl(0.13, 0.9, 0.55) : hsl(0.0, 0.7, 0.5)),
  pine: (r: Rand) => uni(range(r, 0.8, 1.4), 0.9, 2.9),
  oak: (r: Rand) => uni(range(r, 0.8, 1.4), 1.0, 2.9),
  fountain: () => uni(1, 2.6, 2.05),
  house: (r: Rand, w: number, d: number, h: number): Shape => ({
    scale: new Vector3(w, h, d),
    radius: Math.hypot(w, d) / 2,
    height: h * 1.55,
    color: hsl(range(r, 0.05, 0.6), range(r, 0.3, 0.55), range(r, 0.68, 0.82)),
  }),
  building: (r: Rand, w: number, d: number, h: number): Shape => ({
    scale: new Vector3(w, h, d),
    radius: Math.hypot(w, d) / 2,
    height: h,
    color: r() < 0.5 ? hsl(range(r, 0.55, 0.65), 0.15, range(r, 0.6, 0.78)) : hsl(range(r, 0.07, 0.12), 0.25, range(r, 0.65, 0.8)),
  }),
};

/** Unit triangular prism: 1 wide (x), 1 tall (y), 1 long (z), base at y=0. */
function roofGeometry(): CylinderGeometry {
  const r = 1 / Math.sqrt(3); // base width = r·√3 = 1
  const g = new CylinderGeometry(r, r, 1, 3);
  g.rotateX(-Math.PI / 2); // ridge along z, apex up
  g.translate(0, r / 2, 0);
  g.scale(1, 1 / (1.5 * r), 1);
  return g;
}

/**
 * X-ray cut-out so tall buildings never hide the player: building pixels that
 * are in front of the player and within a circle around it on screen are
 * dithered away. main.ts updates this every frame.
 * x, y: player position in drawing-buffer pixels (origin bottom-left)
 * z: circle radius in pixels (0 = off), w: player's view-space depth.
 */
export const xray = { value: new Vector4(0, 0, 0, 0) };

/**
 * Building material that paints a window grid in object space, using the
 * instance's scale so windows stay the same size on any building and stay
 * put while the building falls. Also applies the x-ray cut-out.
 */
function windowed(): MeshStandardMaterial {
  const m = mat(0xffffff, { roughness: 0.6 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uXray = xray;
    shader.vertexShader =
      'varying vec3 vBox;\nvarying vec3 vBoxN;\nvarying float vViewDepth;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        vBoxN = normal;
        #ifdef USE_INSTANCING
          vec3 instScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #else
          vec3 instScale = vec3(1.0);
        #endif
        vBox = (position + vec3(0.0, 0.5, 0.0)) * instScale;`,
        )
        .replace('#include <project_vertex>', '#include <project_vertex>\nvViewDepth = -mvPosition.z;');
    shader.fragmentShader =
      'varying vec3 vBox;\nvarying vec3 vBoxN;\nvarying float vViewDepth;\nuniform vec4 uXray;\n' +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
        if (uXray.z > 0.0 && vViewDepth < uXray.w) {
          float xd = distance(gl_FragCoord.xy, uXray.xy);
          if (xd < uXray.z) {
            // Fully cut inside, 4-level ordered dither toward the edge.
            float edge = smoothstep(uXray.z * 0.65, uXray.z, xd);
            float dither = fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25)));
            if (dither >= edge) discard;
          }
        }`,
        )
        .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (abs(vBoxN.y) < 0.5) {
          float u = abs(vBoxN.x) > 0.5 ? vBox.z : vBox.x;
          float fu = fract(u / 1.8 + 0.5);
          float fv = fract(vBox.y / 2.4);
          float win = step(0.25, fu) * step(fu, 0.75) * step(0.3, fv) * step(fv, 0.8) * step(1.6, vBox.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.24, 0.36), win * 0.85);
        }`,
      );
  };
  return m;
}
