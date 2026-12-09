/**
 * All sound is synthesized with WebAudio, so there are no files to load.
 *
 * iOS Safari only allows audio after a user gesture, so call unlock()
 * from a tap handler (the Play button does). If iOS suspends the context
 * (backgrounding, phone call), the next tap resumes it.
 */
export class Sound {
  sfxOn = true;
  private musicOn = true;

  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private lastSwallowAt = 0;

  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;

  constructor() {
    const resume = () => {
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('touchend', resume);
  }

  /** Create or resume the audio context. Must run inside a user gesture on iOS. */
  unlock(): void {
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? 0.22 : 0;
      this.musicBus.connect(this.master);

      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      // Playing a silent buffer inside the gesture fully unlocks older iOS versions.
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.start(0);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, 0.2);
  }

  /** Pause everything while the page is hidden. */
  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  // --- Effects ------------------------------------------------------------

  /** A prop dropped in. Pitch climbs with the combo; big props add a thud. */
  swallow(value: number, combo: number, isPlayer: boolean): void {
    if (!this.ready() || !isPlayer) return;
    const now = this.ctx!.currentTime;
    if (now - this.lastSwallowAt < 0.035) return; // many at once: don't stack
    this.lastSwallowAt = now;
    const semis = Math.min(combo, 24);
    const f = 520 * Math.pow(2, semis / 12);
    this.tone(f, f * 1.5, 0.09, 'triangle', 0.18);
    if (value > 3) {
      this.tone(140, 50, 0.3, 'sine', Math.min(0.5, 0.15 + value / 60));
      this.noise(0.25, 0.12, 600);
    }
  }

  /** The player ate another hole. */
  eatHole(): void {
    if (!this.ready()) return;
    this.tone(300, 900, 0.25, 'square', 0.12);
    this.tone(600, 1400, 0.3, 'triangle', 0.15, 0.08);
    this.noise(0.3, 0.15, 1500);
  }

  /** The player got eaten. */
  eaten(): void {
    if (!this.ready()) return;
    this.tone(500, 90, 0.7, 'sawtooth', 0.12);
    this.noise(0.4, 0.15, 400);
  }

  /** Caught a police officer: a quick two-tone siren. */
  police(): void {
    if (!this.ready()) return;
    this.tone(960, 960, 0.12, 'square', 0.09);
    this.tone(720, 720, 0.12, 'square', 0.09, 0.13);
    this.tone(960, 960, 0.12, 'square', 0.09, 0.26);
  }

  /** Caught a superhero: a rising fanfare over a whoosh. */
  hero(): void {
    if (!this.ready()) return;
    this.noise(0.5, 0.12, 1800);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, 'square', 0.08, i * 0.09));
    this.tone(1047, 1568, 0.5, 'triangle', 0.16, 0.36);
    this.tone(523, 523, 0.6, 'sawtooth', 0.05, 0.36);
  }

  tick(final = false): void {
    if (!this.ready()) return;
    this.tone(final ? 1320 : 880, final ? 1320 : 880, final ? 0.35 : 0.08, 'sine', 0.2);
  }

  click(): void {
    if (!this.ready()) return;
    this.tone(660, 880, 0.05, 'triangle', 0.12);
  }

  roundEnd(win: boolean): void {
    if (!this.ready()) return;
    const notes = win ? [523, 659, 784, 1047] : [523, 466, 392, 330];
    notes.forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.18, i * 0.14));
  }

  // --- Music --------------------------------------------------------------

  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 60);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  /** A light looping groove: bass on the beat, pentatonic arpeggio on top. */
  private scheduleMusic(): void {
    const ctx = this.ctx!;
    const stepDur = 60 / 112 / 2; // eighth notes at 112 BPM
    // Chord roots (MIDI) per bar: C, A, F, G
    const roots = [48, 45, 41, 43];
    const arp = [0, 7, 12, 16, 19, 16, 12, 7];
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      const bar = Math.floor(this.step / 8) % roots.length;
      const s = this.step % 8;
      const root = roots[bar];
      const t = this.nextNoteTime;
      if (s % 4 === 0) this.note(midi(root - 12), 0.35, 'sine', 0.5, t);
      // The A chord is minor: flatten its third (16 → 15 semitones).
      const interval = bar === 1 && arp[s] === 16 ? 15 : arp[s];
      const lead = root + 12 + interval;
      this.note(midi(lead), 0.18, 'triangle', 0.16, t);
      if (s === 4) this.hat(t);
      this.nextNoteTime += stepDur;
      this.step++;
    }
  }

  private note(freq: number, dur: number, type: OscillatorType, vol: number, at: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(g).connect(this.musicBus);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private hat(at: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(at);
    src.stop(at + 0.06);
  }

  // --- Primitives ---------------------------------------------------------

  private ready(): boolean {
    return this.sfxOn && !!this.ctx && this.ctx.state === 'running';
  }

  private tone(from: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, cutoff: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t);
    src.stop(t + dur);
  }
}

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}
