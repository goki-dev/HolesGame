import { Color, Vector2, type Scene } from 'three';
import type { CameraRig } from '../core/CameraRig';
import type { Input } from '../core/Input';
import type { Quality } from '../core/Quality';
import { shuffle } from '../core/random';
import { progress, saveProgress, settings } from '../core/Settings';
import type { Sound } from '../core/Sound';
import { Hole } from '../entities/Hole';
import type { Particles } from '../fx/Particles';
import { PeopleSystem } from '../systems/PeopleSystem';
import { SwallowSystem } from '../systems/SwallowSystem';
import type { UI } from '../ui/UI';
import type { Prop } from '../world/Props';
import type { World } from '../world/World';
import { Bot } from './Bot';
import {
  BOT_COUNT,
  COUNTDOWN,
  EAT_BONUS,
  EAT_RATIO,
  HOLE_EAT_MARGIN,
  MASS_TRANSFER,
  RESPAWN_DELAY,
  SPAWN_PROTECTION,
  scoreOf,
} from './rules';
import { BOT_COLORS, BOT_NAMES, SKINS, skinById, type Skin } from './skins';

const HERO_RED = new Color(0xd3202c);
const HERO_GOLD = new Color(0xffd23f);

export type GameState = 'menu' | 'countdown' | 'playing' | 'paused' | 'over';

export interface GameDeps {
  scene: Scene;
  world: World;
  rig: CameraRig;
  input: Input;
  sound: Sound;
  fx: Particles;
  ui: UI;
  quality: Quality;
}

/** Seconds between swallows that still count toward a combo. */
const COMBO_WINDOW = 0.6;
/** How often "+N" text pops for the player. */
const FLOAT_INTERVAL = 0.35;

/**
 * Round flow (menu → countdown → playing → over), the player, the bots,
 * holes eating holes, respawns, and hooking gameplay events to effects.
 */
export class Game {
  state: GameState = 'menu';
  holes: Hole[] = [];
  player: Hole | null = null;

  private bots: Bot[] = [];
  private readonly swallow: SwallowSystem;
  private readonly people: PeopleSystem;
  private readonly rand = Math.random;
  private timeLeft = 0;
  private countdown = 0;
  private pausedFrom: GameState = 'playing';
  private standings: Hole[] = [];
  private boardTimer = 0;
  private lastTick = -1;
  private combo = 0;
  private comboTimer = 0;
  private pendingValue = 0;
  private floatTimer = 0;

  constructor(private readonly d: GameDeps) {
    this.swallow = new SwallowSystem(d.world.props);
    this.people = new PeopleSystem(d.world.props);
    this.swallow.onSwallow = (hole, prop) => this.onSwallow(hole, prop);
  }

  // --- Flow ----------------------------------------------------------------

  startRound(): void {
    const { world, rig, ui, sound, fx, input } = this.d;
    sound.unlock();
    if (settings.music) sound.startMusic();

    this.clearHoles();
    world.reset();
    this.swallow.clear();
    fx.clear();

    this.player = new Hole(settings.name || 'You', true, skinById(settings.skin));
    this.holes.push(this.player);
    const names = shuffle(this.rand, [...BOT_NAMES]);
    const colors = shuffle(this.rand, [...BOT_COLORS]);
    for (let i = 0; i < BOT_COUNT; i++) {
      const skin: Skin = { id: `bot${i}`, name: names[i], color: colors[i % colors.length], style: 'solid', unlock: 0 };
      const hole = new Hole(names[i], false, skin);
      this.holes.push(hole);
      this.bots.push(new Bot(hole, settings.difficulty, this.rand));
    }
    for (const h of this.holes) {
      const p = this.findSpawn(h);
      h.spawn(p.x, p.z, COUNTDOWN + 2);
      this.d.scene.add(h.group);
    }

    this.timeLeft = settings.roundTime;
    this.countdown = COUNTDOWN;
    this.lastTick = -1;
    this.combo = 0;
    this.pendingValue = 0;
    this.standings = [...this.holes];

    rig.yaw = 0;
    rig.snap(this.player.x, this.player.z, this.player.radius);
    input.setEnabled(false);
    ui.setHoles(this.holes);
    ui.setTimer(this.timeLeft);
    ui.setScore(0);
    ui.setLeaderboard(this.standings, this.player);
    ui.show(null);
    ui.setHudVisible(true);
    this.state = 'countdown';
  }

  pause(): void {
    if (this.state !== 'playing' && this.state !== 'countdown') return;
    this.pausedFrom = this.state;
    this.state = 'paused';
    this.d.input.setEnabled(false);
    this.d.sound.stopMusic();
    this.d.ui.show('pause');
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.state = this.pausedFrom;
    this.d.input.setEnabled(this.state === 'playing');
    if (settings.music) this.d.sound.startMusic();
    this.d.ui.show(null);
  }

  quitToMenu(): void {
    this.clearHoles();
    this.d.world.reset();
    this.swallow.clear();
    this.d.fx.clear();
    this.d.input.setEnabled(false);
    this.d.sound.stopMusic();
    this.d.ui.setHudVisible(false);
    this.d.ui.show('menu');
    this.state = 'menu';
  }

  setPlayerSkin(): void {
    this.player?.setSkin(skinById(settings.skin));
  }

  /** Dev helper. */
  debugSetPlayerRadius(r: number): void {
    this.player?.setTargetRadius(r);
  }

  // --- Frame ---------------------------------------------------------------

  update(dt: number, time: number): void {
    const { rig, ui } = this.d;

    // People keep walking in every state but pause (the menu looks alive too).
    if (this.state !== 'paused') {
      this.people.update(dt, this.holes);
      this.d.world.props.flush();
    }

    switch (this.state) {
      case 'menu':
        rig.yaw += dt * 0.05;
        rig.update(dt, 0, 0, 7);
        return;

      case 'over':
        rig.yaw += dt * 0.08;
        if (this.player) rig.update(dt, this.player.x, this.player.z, Math.max(2, this.player.radius * 1.3));
        this.updateHoles(dt, time, false);
        return;

      case 'paused':
        return;

      case 'countdown': {
        this.countdown -= dt;
        const n = Math.ceil(this.countdown);
        if (n !== this.lastTick && n > 0) {
          this.lastTick = n;
          ui.setCountdown(String(n));
          this.d.sound.tick();
        }
        this.updateHoles(dt, time, false);
        this.followPlayer(dt);
        if (this.countdown <= 0) {
          this.state = 'playing';
          this.lastTick = -1;
          ui.setCountdown('GO!');
          this.d.sound.tick(true);
          this.d.input.setEnabled(true);
          window.setTimeout(() => this.state === 'playing' && ui.setCountdown(null), 700);
        }
        return;
      }

      case 'playing':
        this.updatePlaying(dt, time);
        return;
    }
  }

  private updatePlaying(dt: number, time: number): void {
    const { input, ui, quality, sound } = this.d;
    const player = this.player!;

    this.timeLeft -= dt;
    input.update();
    this.updateHoles(dt, time, true);
    this.swallow.update(dt, this.holes);
    this.combat();
    this.respawns(dt);
    this.followPlayer(dt);

    // Combo and floating score text
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    this.floatTimer -= dt;
    if (this.floatTimer <= 0 && this.pendingValue > 0) {
      const pts = scoreOf(this.pendingValue);
      if (pts > 0 && player.alive) ui.floatText(`+${pts}`, player.x, player.z - player.radius, this.d.rig.camera);
      this.pendingValue = 0;
      this.floatTimer = FLOAT_INTERVAL;
    }

    // HUD
    ui.setTimer(this.timeLeft);
    ui.setScore(player.score);
    this.boardTimer -= dt;
    if (this.boardTimer <= 0) {
      this.boardTimer = 0.25;
      this.standings.sort((a, b) => b.mass - a.mass);
      ui.setLeaderboard(this.standings, player);
    }

    const secs = Math.ceil(this.timeLeft);
    if (secs <= 10 && secs > 0 && secs !== this.lastTick) {
      this.lastTick = secs;
      sound.tick();
    }

    quality.sample(dt);
    if (this.timeLeft <= 0) this.endRound();
  }

  private updateHoles(dt: number, time: number, steer: boolean): void {
    const half = this.d.world.halfSize;
    const ctx = { props: this.d.world.props, holes: this.holes, city: this.d.world.city };
    for (const bot of this.bots) {
      if (steer) bot.update(dt, ctx);
      else bot.move.set(0, 0);
      bot.hole.update(dt, bot.move, half, time);
    }
    if (this.player) {
      this.player.update(dt, steer ? this.d.input.move : ZERO, half, time);
    }
  }

  private followPlayer(dt: number): void {
    const p = this.player!;
    // While dead, watch whoever ate us.
    const target = !p.alive && p.eatenBy?.alive ? p.eatenBy : p;
    this.d.rig.update(dt, target.x, target.z, Math.max(p.radius, target === p ? 0 : target.radius * 0.8));
  }

  private endRound(): void {
    const { ui, sound, input } = this.d;
    const player = this.player!;
    this.state = 'over';
    input.setEnabled(false);
    sound.stopMusic();
    ui.setCountdown(null);
    ui.setHudVisible(false);

    this.standings.sort((a, b) => b.mass - a.mass);
    const rank = this.standings.indexOf(player) + 1;
    const score = player.score;
    const oldBest = progress.best;
    const newBest = score > oldBest;
    progress.games++;
    if (newBest) progress.best = score;
    saveProgress();
    const unlocked = SKINS.filter((s) => s.unlock > oldBest && s.unlock <= progress.best);

    sound.roundEnd(rank === 1);
    ui.showResults({
      rank,
      total: this.standings.length,
      score,
      best: progress.best,
      newBest,
      unlocked,
      standings: [...this.standings],
      player,
    });
  }

  // --- Rules ---------------------------------------------------------------

  private combat(): void {
    const hs = this.holes;
    for (let i = 0; i < hs.length; i++) {
      for (let j = i + 1; j < hs.length; j++) {
        let big = hs[i];
        let small = hs[j];
        if (!big.vulnerable || !small.vulnerable) continue;
        if (small.radius > big.radius) [big, small] = [small, big];
        if (big.radius < small.radius * EAT_RATIO) continue;
        const d = Math.hypot(big.x - small.x, big.z - small.z);
        if (d > big.radius - small.radius * HOLE_EAT_MARGIN) continue;
        this.eat(big, small);
      }
    }
  }

  private eat(eater: Hole, victim: Hole): void {
    const { fx, sound, rig, ui } = this.d;
    const gained = victim.mass * MASS_TRANSFER + EAT_BONUS;
    eater.addMass(gained);
    fx.explode(victim.x, victim.z, victim.radius, victim.color, 30);
    victim.die(eater, RESPAWN_DELAY);
    this.swallow.cancel(victim);

    if (victim.isPlayer) {
      sound.eaten();
      rig.shake(0.7);
      this.combo = 0;
      ui.toast(`Eaten by ${eater.name}!`, 2.5);
    } else if (eater.isPlayer) {
      sound.eatHole();
      rig.shake(0.45);
      ui.toast(`You ate ${victim.name}!`, 1.6);
      this.pendingValue += gained;
    }
  }

  private respawns(dt: number): void {
    for (const h of this.holes) {
      if (h.alive) continue;
      h.respawnIn -= dt;
      if (h.respawnIn > 0) continue;
      const p = this.findSpawn(h);
      h.spawn(p.x, p.z, SPAWN_PROTECTION);
      if (h.isPlayer) {
        this.d.rig.snap(h.x, h.z, h.radius);
        this.d.ui.toast('Back in!', 1.2);
      }
    }
  }

  /** The best of several random road points: far from other holes, weighted by their size. */
  private findSpawn(self: Hole): { x: number; z: number } {
    const city = this.d.world.city;
    let best = city.randomRoadPoint(this.rand, true);
    let bestScore = -Infinity;
    for (let k = 0; k < 16; k++) {
      // Inner roads only, so nobody starts pinned against the wall.
      const p = city.randomRoadPoint(this.rand, true);
      let score = Infinity;
      for (const h of this.holes) {
        if (h === self || !h.alive || !h.group.visible) continue;
        score = Math.min(score, Math.hypot(h.x - p.x, h.z - p.z) - h.radius * 3);
      }
      if (score === Infinity) score = this.rand();
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private onSwallow(hole: Hole, prop: Prop): void {
    const { fx, sound, rig } = this.d;
    const player = this.player!;
    // Only spend particles on holes near the camera.
    const near = Math.hypot(hole.x - rig.focusX, hole.z - rig.focusZ) < 35 * Math.max(1, rig.zoomLevel);
    if (near) fx.rimBurst(hole.x, hole.z, hole.radius, hole.color, Math.min(14, 2 + Math.round(prop.value * 0.6)));

    const hero = prop.kind.name === 'hero';
    if (hole !== player) {
      // Let the player know a rival got one.
      if (hero) this.d.ui.toast(`${hole.name} caught a superhero!`, 1.6);
      return;
    }
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    if (hero) {
      // The rarest catch gets the full show: banner, edge flash, fanfare, confetti.
      this.d.ui.heroBanner(scoreOf(prop.value));
      sound.hero();
      fx.explode(player.x, player.z, player.radius, HERO_RED, 24);
      fx.explode(player.x, player.z, player.radius, HERO_GOLD, 24);
      rig.shake(0.5);
    } else if (prop.kind.name === 'police') {
      // Bonus catch: its own pop and sound instead of joining the running "+N".
      this.d.ui.floatText(`COP! +${scoreOf(prop.value)}`, player.x, player.z - player.radius * 1.4, rig.camera, '#5fb0ff');
      sound.police();
    } else {
      this.pendingValue += prop.value;
      sound.swallow(prop.value, this.combo, true);
    }
    if (prop.value > 3) rig.shake(Math.min(0.45, prop.value / (player.mass + 10)));
  }

  private clearHoles(): void {
    for (const h of this.holes) {
      this.d.scene.remove(h.group);
      h.dispose();
    }
    this.holes = [];
    this.bots = [];
    this.player = null;
    this.standings = [];
  }
}

const ZERO = new Vector2();
