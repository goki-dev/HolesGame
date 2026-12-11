import { BufferAttribute, BufferGeometry, Color, Group, Points, PointsMaterial } from 'three';
import { mulberry32 } from '../core/random';

/** Empty space: the background and the fog. */
export const SPACE_COLOR = 0x000000;

/**
 * Black space full of stars, all round the city. It follows the camera, so it always surrounds
 * the view and is never reached. The stars are drawn first and are not fogged.
 */
export class Space {
  readonly group = new Group();
  private readonly twinkle: PointsMaterial;
  private readonly bright = new Color(0xffffff);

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
      const m = new PointsMaterial({ color, size, sizeAttenuation: false, fog: false });
      const p = new Points(g, m);
      p.frustumCulled = false;
      // Before everything else, including the invisible surface past the city's edge.
      p.renderOrder = -2;
      this.group.add(p);
      return m;
    };
    stars(5000, 1.5, 0x8f96b8);
    stars(1200, 2.2, 0xd8dcf0);
    this.twinkle = stars(300, 3, 0xffffff);
  }

  /** Keep the stars centred on what the camera is looking at, and let some twinkle. */
  update(x: number, z: number, time: number): void {
    this.group.position.set(x, 0, z);
    this.twinkle.color.copy(this.bright).multiplyScalar(0.55 + Math.sin(time * 2.3) * 0.35);
  }
}
