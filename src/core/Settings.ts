import type { Difficulty } from '../game/Bot';

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  sound: boolean;
  music: boolean;
  quality: QualitySetting;
  difficulty: Difficulty;
  /** Round length in seconds. */
  roundTime: number;
  showFps: boolean;
  skin: string;
  name: string;
}

export interface Progress {
  best: number;
  games: number;
}

const SETTINGS_KEY = 'holes.settings.v1';
const PROGRESS_KEY = 'holes.progress.v1';

const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: true,
  quality: 'auto',
  difficulty: 'normal',
  roundTime: 120,
  showFps: false,
  skin: 'sky',
  name: '',
};

function read<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
  } catch {
    // Storage may be unavailable (private mode, quota); fall back to defaults.
  }
  return { ...fallback };
}

function write(key: string, value: object): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not fatal: the game still works, it just won't remember.
  }
}

export const settings: Settings = read(SETTINGS_KEY, DEFAULT_SETTINGS);
export const progress: Progress = read(PROGRESS_KEY, { best: 0, games: 0 });

export function saveSettings(): void {
  write(SETTINGS_KEY, settings);
}

export function saveProgress(): void {
  write(PROGRESS_KEY, progress);
}
