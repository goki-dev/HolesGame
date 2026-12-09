import { Vector3, type Camera } from 'three';
import { progress, saveSettings, settings, type Settings } from '../core/Settings';
import type { Hole } from '../entities/Hole';
import { SKINS, isUnlocked, type Skin } from '../game/skins';

export type Screen = 'menu' | 'skins' | 'settings' | 'pause' | 'results' | 'lost';

export interface UIHandlers {
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  quit(): void;
  settingsChanged(key: keyof Settings): void;
  skinChanged(): void;
  click(): void;
}

export interface ResultInfo {
  rank: number;
  total: number;
  score: number;
  best: number;
  newBest: boolean;
  unlocked: Skin[];
  standings: Hole[];
  player: Hole;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** All DOM: screens, HUD, name labels and floating score text. */
export class UI {
  private readonly screens: Record<Screen, HTMLElement> = {
    menu: $('menu'),
    skins: $('skins'),
    settings: $('settings'),
    pause: $('pause'),
    results: $('results'),
    lost: $('lost'),
  };
  private readonly hud = $('hud');
  private readonly timerEl = $('timer');
  private readonly scoreEl = $('score');
  private readonly boardEl = $('leaderboard');
  private readonly toastEl = $('toast');
  private readonly countdownEl = $('countdown');
  private readonly fpsEl = $('fps');
  private readonly labelsEl = $('labels');
  private readonly floatersEl = $('floaters');
  private readonly nameInput = $<HTMLInputElement>('name-input');

  private current: Screen | null = 'menu';
  /** Where "Back" from settings goes. */
  private settingsReturn: Screen = 'menu';
  private toastTimer = 0;
  private heroTimer = 0;
  private labels = new Map<Hole, HTMLElement>();
  private shownScore = -1;
  private shownTime = -1;
  private readonly v = new Vector3();

  constructor(private readonly h: UIHandlers) {
    this.nameInput.value = settings.name;
    this.nameInput.addEventListener('change', () => {
      settings.name = this.nameInput.value.trim().slice(0, 12);
      saveSettings();
    });
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.nameInput.blur();
    });

    this.on('btn-play', () => {
      this.nameInput.blur();
      h.play();
    });
    this.on('btn-skins', () => this.show('skins'));
    this.on('btn-settings', () => this.openSettings('menu'));
    this.on('btn-pause', () => h.pause());
    this.on('btn-resume', () => h.resume());
    this.on('btn-restart', () => h.restart());
    this.on('btn-pause-settings', () => this.openSettings('pause'));
    this.on('btn-quit', () => h.quit());
    this.on('btn-again', () => h.play());
    this.on('btn-menu', () => h.quit());
    document.querySelectorAll<HTMLElement>('[data-back]').forEach((b) =>
      b.addEventListener('click', () => {
        h.click();
        this.show(b.closest('#settings') ? this.settingsReturn : 'menu');
      }),
    );

    this.bindSettings();
    this.setupFullscreen();
    this.renderSkins();
    this.refreshMenu();
  }

  // --- Screens -------------------------------------------------------------

  show(screen: Screen | null): void {
    this.current = screen;
    for (const [name, el] of Object.entries(this.screens)) el.classList.toggle('hidden', name !== screen);
    if (screen === 'menu') this.refreshMenu();
    if (screen === 'skins') this.renderSkins();
  }

  get screen(): Screen | null {
    return this.current;
  }

  setHudVisible(on: boolean): void {
    this.hud.classList.toggle('hidden', !on);
    this.labelsEl.classList.toggle('hidden', !on);
    if (!on) this.toastEl.classList.add('hidden');
  }

  refreshMenu(): void {
    $('best-line').textContent = progress.best > 0 ? `Best score: ${progress.best.toLocaleString()}` : '';
  }

  showResults(r: ResultInfo): void {
    const suffix = (n: number) => (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
    $('result-title').textContent = r.rank === 1 ? 'You win!' : "Time's up!";
    $('result-rank').textContent = `${r.rank}${suffix(r.rank)} of ${r.total}`;
    $('result-score').textContent = r.score.toLocaleString();
    $('result-best').textContent = r.newBest ? 'New best score!' : `Best: ${r.best.toLocaleString()}`;
    const unlock = $('result-unlock');
    unlock.classList.toggle('hidden', r.unlocked.length === 0);
    unlock.textContent = r.unlocked.length ? `Unlocked: ${r.unlocked.map((s) => s.name).join(', ')}!` : '';
    this.fillBoard($('result-board'), r.standings.slice(0, 5), r.player, r.standings);
    this.show('results');
  }

  // --- HUD -----------------------------------------------------------------

  setTimer(seconds: number): void {
    const s = Math.max(0, Math.ceil(seconds));
    if (s === this.shownTime) return;
    this.shownTime = s;
    this.timerEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.timerEl.classList.toggle('urgent', s <= 10);
  }

  setScore(score: number): void {
    if (score === this.shownScore) return;
    this.shownScore = score;
    this.scoreEl.textContent = score.toLocaleString();
  }

  /** Top 5, plus the player's own line if they're not in it. */
  setLeaderboard(standings: Hole[], player: Hole): void {
    const top = standings.slice(0, 5);
    this.fillBoard(this.boardEl, top, player, standings);
  }

  setCountdown(text: string | null): void {
    if (text === null) {
      this.countdownEl.classList.add('hidden');
      return;
    }
    if (this.countdownEl.textContent === text && !this.countdownEl.classList.contains('hidden')) return;
    this.countdownEl.textContent = text;
    this.countdownEl.classList.remove('hidden', 'pop');
    void this.countdownEl.offsetWidth; // restart the animation
    this.countdownEl.classList.add('pop');
  }

  /** Big center banner and edge flash for catching a superhero. */
  heroBanner(points: number): void {
    const banner = $('hero-banner');
    const flash = $('hero-flash');
    banner.querySelector('.hero-points')!.textContent = `+${points}`;
    // Restart the animations even if one is still playing.
    for (const el of [banner, flash]) {
      el.classList.remove('hidden', 'play');
      void el.offsetWidth;
      el.classList.add('play');
    }
    clearTimeout(this.heroTimer);
    this.heroTimer = window.setTimeout(() => banner.classList.add('hidden'), 2200);
  }

  toast(text: string, seconds = 2): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), seconds * 1000);
  }

  setFps(fps: number | null): void {
    this.fpsEl.classList.toggle('hidden', fps === null);
    if (fps !== null) this.fpsEl.textContent = `${fps} fps`;
  }

  // --- World-anchored text ---------------------------------------------------

  setHoles(holes: readonly Hole[]): void {
    this.labelsEl.replaceChildren();
    this.labels.clear();
    for (const hole of holes) {
      const el = document.createElement('div');
      el.className = hole.isPlayer ? 'label me' : 'label';
      el.textContent = hole.name;
      this.labelsEl.appendChild(el);
      this.labels.set(hole, el);
    }
  }

  /** Keep each name just above its hole's rim. */
  updateLabels(camera: Camera): void {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    for (const [hole, el] of this.labels) {
      if (!hole.alive) {
        el.style.display = 'none';
        continue;
      }
      this.v.set(hole.x, 0, hole.z - hole.radius * 1.05).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.2 || Math.abs(this.v.y) > 1.2) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      const x = (this.v.x * 0.5 + 0.5) * w;
      const y = (-this.v.y * 0.5 + 0.5) * hgt;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -110%)`;
    }
  }

  /** "+120" rising from a world position. */
  floatText(text: string, x: number, z: number, camera: Camera, color = '#ffffff'): void {
    this.v.set(x, 0, z).project(camera);
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    el.style.color = color;
    el.style.left = `${(this.v.x * 0.5 + 0.5) * window.innerWidth}px`;
    el.style.top = `${(-this.v.y * 0.5 + 0.5) * window.innerHeight}px`;
    el.addEventListener('animationend', () => el.remove());
    if (this.floatersEl.childElementCount > 12) this.floatersEl.firstElementChild?.remove();
    this.floatersEl.appendChild(el);
  }

  // --- Internals -----------------------------------------------------------

  private on(id: string, fn: () => void): void {
    $(id).addEventListener('click', () => {
      this.h.click();
      fn();
    });
  }

  private fillBoard(list: HTMLElement, top: Hole[], player: Hole, all: Hole[]): void {
    const rows = top.map((h) => this.boardRow(h, all.indexOf(h) + 1, h === player));
    if (!top.includes(player)) {
      const sep = document.createElement('li');
      sep.className = 'sep';
      sep.textContent = '…';
      rows.push(sep, this.boardRow(player, all.indexOf(player) + 1, true));
    }
    list.replaceChildren(...rows);
  }

  private boardRow(h: Hole, rank: number, me: boolean): HTMLElement {
    const li = document.createElement('li');
    if (me) li.classList.add('me');
    if (!h.alive) li.classList.add('dead');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = `#${h.color.getHexString()}`;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = `${rank}. ${h.name}`;
    const pts = document.createElement('span');
    pts.className = 'pts';
    pts.textContent = h.score.toLocaleString();
    li.append(dot, name, pts);
    return li;
  }

  private openSettings(from: Screen): void {
    this.settingsReturn = from;
    this.syncSettings();
    this.show('settings');
  }

  private bindSettings(): void {
    document.querySelectorAll<HTMLButtonElement>('.toggle[data-setting]').forEach((btn) => {
      const key = btn.dataset.setting as 'sound' | 'music' | 'showFps';
      btn.addEventListener('click', () => {
        settings[key] = !settings[key];
        saveSettings();
        this.syncSettings();
        this.h.settingsChanged(key);
        this.h.click();
      });
    });
    document.querySelectorAll<HTMLElement>('.seg[data-setting]').forEach((seg) => {
      const key = seg.dataset.setting as 'difficulty' | 'roundTime' | 'quality';
      seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => {
          const raw = b.dataset.value!;
          (settings as unknown as Record<string, unknown>)[key] = key === 'roundTime' ? Number(raw) : raw;
          saveSettings();
          this.syncSettings();
          this.h.settingsChanged(key);
          this.h.click();
        }),
      );
    });
    this.syncSettings();
  }

  private syncSettings(): void {
    document.querySelectorAll<HTMLButtonElement>('.toggle[data-setting]').forEach((btn) => {
      const key = btn.dataset.setting as keyof Settings;
      btn.classList.toggle('on', !!settings[key]);
      btn.setAttribute('aria-pressed', String(!!settings[key]));
    });
    document.querySelectorAll<HTMLElement>('.seg[data-setting]').forEach((seg) => {
      const key = seg.dataset.setting as keyof Settings;
      seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.classList.toggle('on', String(settings[key]) === b.dataset.value),
      );
    });
  }

  private renderSkins(): void {
    const grid = $('skin-grid');
    grid.replaceChildren(
      ...SKINS.map((skin) => {
        const unlocked = isUnlocked(skin, progress.best);
        const b = document.createElement('button');
        b.className = 'skin';
        if (!unlocked) b.classList.add('locked');
        if (settings.skin === skin.id) b.classList.add('selected');
        const sw = document.createElement('div');
        sw.className = 'swatch';
        sw.style.boxShadow = swatchShadow(skin);
        const name = document.createElement('div');
        name.className = 'skin-name';
        name.textContent = skin.name;
        b.append(sw, name);
        if (!unlocked) {
          const lock = document.createElement('div');
          lock.className = 'lock';
          lock.textContent = `🔒 ${skin.unlock.toLocaleString()}`;
          b.append(lock);
        }
        b.addEventListener('click', () => {
          this.h.click();
          if (!unlocked) return;
          settings.skin = skin.id;
          saveSettings();
          this.renderSkins();
          this.h.skinChanged();
        });
        return b;
      }),
    );
  }

  /** Fullscreen helps in the Safari tab; hidden when already installed to the home screen. */
  private setupFullscreen(): void {
    const btn = $('btn-fullscreen');
    const doc = document as Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element };
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const supported = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
    if (!supported || standalone) return;
    btn.classList.remove('hidden');
    btn.addEventListener('click', () => {
      this.h.click();
      if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
      if (root.requestFullscreen) void root.requestFullscreen().catch(() => {});
      else root.webkitRequestFullscreen?.();
    });
  }
}

function swatchShadow(skin: Skin): string {
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  if (skin.style === 'rainbow') return '0 0 0 5px #ff4d4d, 0 0 0 9px #ffd93d, 0 0 0 13px #4dd0ff';
  if (skin.style === 'dual') return `inset 0 0 0 4px ${hex(skin.color2!)}, 0 0 0 6px ${hex(skin.color)}`;
  return `0 0 0 6px ${hex(skin.color)}`;
}
