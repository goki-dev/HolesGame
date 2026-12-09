import { PerspectiveCamera, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);

/**
 * A tilted top-down camera that follows a target smoothly.
 * The offset grows with the target's radius, so the view zooms out
 * as the hole gets bigger. Supports a slow orbit (menu) and shake.
 */
export class CameraRig {
  readonly camera: PerspectiveCamera;
  /** Rotation around the target. Gameplay keeps this at 0 so screen-up = world -Z. */
  yaw = 0;

  /** Offset from the target at radius 1. Mostly above, slightly behind. */
  private readonly baseOffset = new Vector3(0, 13.5, 7.5);
  /** How quickly the camera catches up (higher = tighter follow). */
  private readonly followSharpness = 6;
  /** How quickly the zoom changes when the radius changes. */
  private readonly zoomSharpness = 2.5;

  private readonly focus = new Vector3();
  private readonly offset = new Vector3();
  private zoom = 1;
  private trauma = 0;

  constructor(aspect: number) {
    this.camera = new PerspectiveCamera(50, aspect, 0.5, 1500);
  }

  /** Current zoom factor (1 = radius-1 view). Use it to scale fog and shadow range. */
  get zoomLevel(): number {
    return this.zoom;
  }

  get focusX(): number {
    return this.focus.x;
  }

  get focusZ(): number {
    return this.focus.z;
  }

  /** Jump straight to the target with no smoothing (use on spawn). */
  snap(x: number, z: number, radius: number): void {
    this.focus.set(x, 0, z);
    this.zoom = this.zoomFor(radius);
    this.apply();
  }

  /** Add screen shake, 0..1. */
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number, x: number, z: number, radius: number): void {
    const f = 1 - Math.exp(-this.followSharpness * dt);
    this.focus.x += (x - this.focus.x) * f;
    this.focus.z += (z - this.focus.z) * f;

    const zf = 1 - Math.exp(-this.zoomSharpness * dt);
    this.zoom += (this.zoomFor(radius) - this.zoom) * zf;

    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.apply();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Zoom grows a bit slower than the radius so a big hole doesn't feel tiny on screen. */
  private zoomFor(radius: number): number {
    // Portrait screens see less sideways, so pull back a little more.
    const portraitBoost = this.camera.aspect < 1 ? 1.35 : 1;
    return Math.pow(radius, 0.85) * portraitBoost;
  }

  private apply(): void {
    this.offset.copy(this.baseOffset).applyAxisAngle(UP, this.yaw).multiplyScalar(this.zoom);
    this.camera.position.copy(this.focus).add(this.offset);
    this.camera.lookAt(this.focus);
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma * 0.35 * this.zoom;
      this.camera.position.x += (Math.random() * 2 - 1) * s;
      this.camera.position.y += (Math.random() * 2 - 1) * s * 0.5;
      this.camera.position.z += (Math.random() * 2 - 1) * s;
    }
  }
}
