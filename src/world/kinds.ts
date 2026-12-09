import {
  BoxGeometry,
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
import { range, type Rand } from '../core/random';
import type { Props, Shape } from './Props';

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

  props.define('crate', [{ geometry: box, material: tint, local: T(0, 0.5, 0), tint: true }]);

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

  props.define('car', [
    { geometry: box, material: tint, local: TS(0, 0.4, 0, 1, 0.5, 2), tint: true },
    { geometry: box, material: glass, local: TS(0, 0.85, -0.1, 0.85, 0.4, 1.0) },
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({
        geometry: wheel,
        material: rubber,
        local: TS(0.5 * sx, 0.2, 0.65 * sz, 0.15, 0.2, 0.2),
      })),
    ),
  ]);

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

  props.define('building', [
    { geometry: box, material: windowed(), local: T(0, 0.5, 0), tint: true },
    { geometry: box, material: roofTop, local: TS(0, 1.0, 0, 0.92, 0.015, 0.92) },
    { geometry: box, material: roofTop, local: TS(0.2, 1.02, -0.15, 0.22, 0.03, 0.18) },
  ]);
}

/** Uniformly scaled shape. */
function uni(s: number, radius: number, height: number, color?: Color): Shape {
  return { scale: new Vector3(s, s, s), radius: radius * s, height: height * s, color };
}

const hsl = (h: number, s: number, l: number) => new Color().setHSL(h, s, l);

/** Random size and color for each kind. Sized kinds take their dimensions. */
export const shapes = {
  cone: (r: Rand) => uni(range(r, 0.9, 1.15), 0.32, 0.61),
  hydrant: (r: Rand) => uni(range(r, 0.95, 1.1), 0.24, 0.65),
  trash: (r: Rand) => uni(range(r, 0.95, 1.05), 0.3, 0.81),
  lamp: (r: Rand) => uni(range(r, 0.95, 1.05), 0.3, 3.3),
  bush: (r: Rand) => uni(range(r, 0.8, 1.3), 0.55, 0.9, hsl(range(r, 0.26, 0.34), 0.5, range(r, 0.32, 0.42))),
  crate: (r: Rand) => {
    const s = range(r, 0.4, 0.9);
    return uni(s, Math.SQRT1_2, 1, hsl(r(), 0.5, range(r, 0.5, 0.62)));
  },
  bench: (r: Rand) => uni(range(r, 0.95, 1.05), 0.85, 0.95),
  stall: (r: Rand) => uni(1, 1.37, 2.1, hsl(r(), 0.7, 0.55)),
  car: (r: Rand) => uni(range(r, 0.95, 1.1), Math.hypot(0.5, 1), 1.05, hsl(r(), 0.65, range(r, 0.42, 0.58))),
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
