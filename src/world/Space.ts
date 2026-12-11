import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
  DoubleSide,
} from 'three';
import { mulberry32 } from '../core/random';

/** The colour of empty space, used for the background and the fog. */
export const SPACE_COLOR = 0x0b0e26;

/**
 * Outer space all round the city's island: stars, two hazy nebulas and a few planets.
 * It follows the camera, so it always surrounds the view and is never reached.
 * Nothing here is fogged: fog would wash the stars out.
 */
export class Space {
  readonly group = new Group();
  private readonly twinkle: PointsMaterial;
  private readonly planets: Group[] = [];

  constructor() {
    const rand = mulberry32(2026);
    const stars = (n: number, size: number, color: number): PointsMaterial => {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        // Evenly over a big ball.
        const u = rand() * 2 - 1;
        const a = rand() * Math.PI * 2;
        const k = Math.sqrt(1 - u * u);
        pos.set([Math.cos(a) * k * 900, u * 900, Math.sin(a) * k * 900], i * 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      const m = new PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false });
      const p = new Points(g, m);
      p.frustumCulled = false;
      p.renderOrder = -1;
      this.group.add(p);
      return m;
    };
    stars(4000, 1.6, 0xc9d2ff);
    stars(700, 2.6, 0xfff6d8);
    this.twinkle = stars(250, 3.4, 0xffffff);

    // Faint purple and blue haze far away.
    const ball = new IcosahedronGeometry(1, 3);
    for (const [x, y, z, col, r] of [
      [-420, -380, 200, 0x7a4ad8, 260],
      [450, -420, -250, 0x2f7ad8, 300],
    ] as const) {
      const glow = new Mesh(ball, new MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false, fog: false }));
      glow.position.set(x, y, z);
      glow.scale.setScalar(r);
      this.group.add(glow);
    }

    // Planets below the island: a big ringed one, a little red one and a cratered moon.
    const lit = (color: number, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.85, fog: false, ...extra });
    const sphere = new IcosahedronGeometry(1, 5);

    const ringed = this.planet(-260, -190, 120);
    ringed.add(scaled(new Mesh(sphere, lit(0xe8a65c)), 55));
    const band = scaled(new Mesh(sphere, lit(0xc97a3a, { transparent: true, opacity: 0.45 })), 55.5);
    band.scale.y *= 0.3;
    ringed.add(band);
    const ring = new Mesh(new RingGeometry(72, 105, 96), lit(0xf2d6a2, { side: DoubleSide, transparent: true, opacity: 0.8 }));
    ring.rotation.x = -Math.PI / 2 + 0.35;
    ringed.add(ring);
    ringed.rotation.z = 0.3;

    const red = this.planet(300, -150, -140);
    red.add(scaled(new Mesh(sphere, lit(0xd8574a)), 24));
    const cap = scaled(new Mesh(sphere, lit(0xffffff)), 8);
    cap.position.set(0, 20, 0);
    cap.scale.y *= 0.4;
    red.add(cap);

    const moon = this.planet(180, -260, 260);
    moon.add(scaled(new Mesh(sphere, lit(0xc8cbd6)), 34));
    const crater = new CylinderGeometry(1, 1, 1, 24);
    for (const [cx, cy, cz, cr] of [
      [18, 14, 24, 7],
      [-10, 24, 22, 5],
      [6, -6, 33, 6],
    ]) {
      const c = new Mesh(crater, lit(0xa3a7b5));
      c.position.set(cx, cy, cz);
      c.lookAt(0, 0, 0);
      c.rotateX(Math.PI / 2);
      c.scale.set(cr, 1.5, cr);
      moon.add(c);
    }
  }

  private planet(x: number, y: number, z: number): Group {
    const g = new Group();
    g.position.set(x, y, z);
    this.group.add(g);
    this.planets.push(g);
    return g;
  }

  /** Keep space centred on what the camera is looking at, and let it twinkle and turn. */
  update(x: number, z: number, time: number): void {
    this.group.position.set(x, 0, z);
    this.twinkle.opacity = 0.55 + Math.sin(time * 2.3) * 0.3;
    this.planets.forEach((p, i) => (p.rotation.y = time * (0.02 + i * 0.015)));
  }
}

function scaled(m: Mesh, s: number): Mesh {
  m.scale.setScalar(s);
  return m;
}

