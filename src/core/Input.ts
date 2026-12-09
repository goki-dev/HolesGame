import { Vector2 } from 'three';

/**
 * Combines keyboard (WASD / arrows) and a floating virtual joystick
 * (mouse drag or touch drag anywhere on screen) into one move vector.
 *
 * `move.x` maps to world +X (screen right), `move.y` to world +Z (screen down).
 * Its length is 0..1, so analog drags give partial speed.
 */
export class Input {
  readonly move = new Vector2();

  private readonly keys = new Set<string>();
  private readonly stick = new Vector2();
  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private enabled = false;

  /** Drag distance in CSS pixels that counts as full speed. */
  private readonly maxDrag = 60;
  /** Ignore tiny drags so a tap doesn't move the hole. */
  private readonly deadZone = 0.12;

  constructor(
    private readonly surface: HTMLElement,
    private readonly joystick: HTMLElement,
    private readonly knob: HTMLElement,
  ) {
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.endDrag();
    });

    surface.addEventListener('pointerdown', this.onDown);
    surface.addEventListener('pointermove', this.onMove);
    surface.addEventListener('pointerup', this.onUp);
    surface.addEventListener('pointercancel', this.onUp);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    // iPad Safari ignores user-scalable=no, so block pinch-zoom and
    // double-tap zoom on the game surface directly.
    const block = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', block, { passive: false });
    document.addEventListener('gesturechange', block, { passive: false });
    surface.addEventListener('touchstart', block, { passive: false });
    surface.addEventListener('touchmove', block, { passive: false });
    surface.addEventListener('dblclick', block);
  }

  /** Turn steering on or off (off in menus and countdown). */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.endDrag();
      this.move.set(0, 0);
    }
  }

  update(): void {
    if (!this.enabled) {
      this.move.set(0, 0);
      return;
    }
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;

    if (kx !== 0 || ky !== 0) {
      this.move.set(kx, ky).normalize();
    } else {
      this.move.copy(this.stick);
    }
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.enabled || this.pointerId !== null) return; // only the first finger steers
    this.pointerId = e.pointerId;
    this.surface.setPointerCapture(e.pointerId);
    this.originX = e.clientX;
    this.originY = e.clientY;
    this.stick.set(0, 0);

    this.joystick.style.left = `${e.clientX}px`;
    this.joystick.style.top = `${e.clientY}px`;
    this.joystick.classList.remove('hidden');
    this.setKnob(0, 0);
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    let dx = e.clientX - this.originX;
    let dy = e.clientY - this.originY;
    const dist = Math.hypot(dx, dy);

    // Drag past the edge pulls the joystick along, so the
    // player never has to lift a finger to change direction.
    if (dist > this.maxDrag) {
      const excess = dist - this.maxDrag;
      this.originX += (dx / dist) * excess;
      this.originY += (dy / dist) * excess;
      dx = e.clientX - this.originX;
      dy = e.clientY - this.originY;
      this.joystick.style.left = `${this.originX}px`;
      this.joystick.style.top = `${this.originY}px`;
    }

    this.setKnob(dx, dy);

    const mag = Math.min(Math.hypot(dx, dy) / this.maxDrag, 1);
    if (mag < this.deadZone) {
      this.stick.set(0, 0);
    } else {
      // Remap so speed starts at 0 just outside the dead zone.
      const scaled = (mag - this.deadZone) / (1 - this.deadZone);
      this.stick.set(dx, dy).normalize().multiplyScalar(scaled);
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.endDrag();
  };

  private endDrag(): void {
    this.pointerId = null;
    this.stick.set(0, 0);
    this.joystick.classList.add('hidden');
  }

  private setKnob(dx: number, dy: number): void {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}
