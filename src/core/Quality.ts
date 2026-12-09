import type { DirectionalLight, Material, Mesh, Scene, WebGLRenderer } from 'three';
import type { QualitySetting } from './Settings';

export type QualityLevel = 'low' | 'medium' | 'high';

const LEVELS: QualityLevel[] = ['low', 'medium', 'high'];

const PRESETS: Record<QualityLevel, { pixelRatio: number; shadows: boolean; shadowSize: number }> = {
  low: { pixelRatio: 1, shadows: false, shadowSize: 0 },
  medium: { pixelRatio: 1.5, shadows: true, shadowSize: 1024 },
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048 },
};

/** Below this average FPS, auto mode steps the quality down. */
const MIN_FPS = 42;
/** Seconds of play per FPS sample window. */
const WINDOW = 3;

/**
 * Applies a quality preset (resolution and shadows) and, in auto mode,
 * steps it down when the frame rate stays low during play.
 */
export class Quality {
  level: QualityLevel = 'high';
  private auto = false;
  private frames = 0;
  private time = 0;
  private settle = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly sun: DirectionalLight,
  ) {}

  configure(setting: QualitySetting): void {
    this.auto = setting === 'auto';
    // Touch devices (iPad) start at medium; desktops at high.
    const start: QualityLevel =
      setting === 'auto' ? (navigator.maxTouchPoints > 0 ? 'medium' : 'high') : setting;
    this.apply(start);
  }

  apply(level: QualityLevel): void {
    const p = PRESETS[level];
    const shadowsChanged = this.renderer.shadowMap.enabled !== p.shadows;
    this.level = level;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.renderer.shadowMap.enabled = p.shadows;
    this.sun.castShadow = p.shadows;
    if (p.shadows && this.sun.shadow.mapSize.x !== p.shadowSize) {
      this.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (shadowsChanged) {
      // Turning shadows on or off changes shaders, so materials must recompile.
      this.scene.traverse((o) => {
        const m = (o as Mesh).material as Material | Material[] | undefined;
        if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
        else if (m) m.needsUpdate = true;
      });
    }
    this.frames = 0;
    this.time = 0;
    this.settle = 2; // ignore the hitch right after a change
  }

  /** Call every frame while the round is being played. */
  sample(dt: number): void {
    if (!this.auto) return;
    if (this.settle > 0) {
      this.settle -= dt;
      return;
    }
    this.frames++;
    this.time += dt;
    if (this.time < WINDOW) return;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    const i = LEVELS.indexOf(this.level);
    if (fps < MIN_FPS && i > 0) this.apply(LEVELS[i - 1]);
  }
}
