import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';

const MAX = 400;
const GRAVITY = 22;

/**
 * Pooled confetti-like bursts drawn with one InstancedMesh.
 * Used when a hole gulps something and when a hole gets eaten.
 */
export class Particles {
  readonly mesh: InstancedMesh;
  private count = 0;
  private readonly px = new Float32Array(MAX);
  private readonly py = new Float32Array(MAX);
  private readonly pz = new Float32Array(MAX);
  private readonly vx = new Float32Array(MAX);
  private readonly vy = new Float32Array(MAX);
  private readonly vz = new Float32Array(MAX);
  private readonly life = new Float32Array(MAX);
  private readonly maxLife = new Float32Array(MAX);
  private readonly size = new Float32Array(MAX);
  private readonly spin = new Float32Array(MAX);
  private readonly colors: Color[] = [];

  constructor() {
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), MAX);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < MAX; i++) {
      this.colors.push(new Color());
      this.mesh.setColorAt(i, this.colors[i]);
    }
  }

  /** Sparkles flying out from a hole's rim. */
  rimBurst(x: number, z: number, radius: number, color: Color, count: number): void {
    for (let n = 0; n < count && this.count < MAX; n++) {
      const a = Math.random() * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const speed = (2 + Math.random() * 3) * Math.sqrt(radius);
      this.add(
        x + c * radius,
        0.1,
        z + s * radius,
        c * speed,
        (4 + Math.random() * 4) * Math.sqrt(radius),
        s * speed,
        0.12 * Math.sqrt(radius) * (0.6 + Math.random() * 0.8),
        0.5 + Math.random() * 0.3,
        color,
      );
    }
  }

  /** A big pop in every direction (hole eaten). */
  explode(x: number, z: number, radius: number, color: Color, count: number): void {
    for (let n = 0; n < count && this.count < MAX; n++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (3 + Math.random() * 6) * Math.sqrt(radius);
      this.add(
        x,
        0.2,
        z,
        Math.cos(a) * speed,
        (6 + Math.random() * 6) * Math.sqrt(radius),
        Math.sin(a) * speed,
        0.2 * Math.sqrt(radius) * (0.6 + Math.random() * 0.8),
        0.7 + Math.random() * 0.4,
        color,
      );
    }
  }

  clear(): void {
    this.count = 0;
    this.mesh.count = 0;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.swapRemove(i);
        continue;
      }
      this.vy[i] -= GRAVITY * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      const s = this.size[i] * Math.min(1, t * 2.5);
      _q.setFromAxisAngle(_axis, this.spin[i] * t * 10);
      _m.compose(_p.set(this.px[i], this.py[i], this.pz[i]), _q, _s.set(s, s, s));
      this.mesh.setMatrixAt(i, _m);
      i++;
    }
    this.mesh.count = this.count;
    if (this.count > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: Color): void {
    const i = this.count++;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.size[i] = size;
    this.life[i] = this.maxLife[i] = life;
    this.spin[i] = Math.random() * 2 - 1;
    this.colors[i].copy(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.2);
    this.mesh.setColorAt(i, this.colors[i]);
  }

  private swapRemove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.px[i] = this.px[last];
    this.py[i] = this.py[last];
    this.pz[i] = this.pz[last];
    this.vx[i] = this.vx[last];
    this.vy[i] = this.vy[last];
    this.vz[i] = this.vz[last];
    this.size[i] = this.size[last];
    this.life[i] = this.life[last];
    this.maxLife[i] = this.maxLife[last];
    this.spin[i] = this.spin[last];
    this.colors[i].copy(this.colors[last]);
    this.mesh.setColorAt(i, this.colors[i]);
  }
}

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _axis = new Vector3(1, 1, 0).normalize();
