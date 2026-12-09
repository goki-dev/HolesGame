export type SkinStyle = 'solid' | 'dual' | 'rainbow';

export interface Skin {
  id: string;
  name: string;
  color: number;
  /** Inner ring color for 'dual'. */
  color2?: number;
  style: SkinStyle;
  /** Best score needed to unlock. */
  unlock: number;
}

export const SKINS: readonly Skin[] = [
  { id: 'sky', name: 'Sky', color: 0x4fc3f7, style: 'solid', unlock: 0 },
  { id: 'mint', name: 'Mint', color: 0x5be3a4, style: 'solid', unlock: 0 },
  { id: 'sunset', name: 'Sunset', color: 0xff8a3d, color2: 0xffd166, style: 'dual', unlock: 300 },
  { id: 'grape', name: 'Grape', color: 0xa66bff, style: 'solid', unlock: 600 },
  { id: 'cherry', name: 'Cherry', color: 0xff4d6d, color2: 0xffffff, style: 'dual', unlock: 1000 },
  { id: 'gold', name: 'Gold', color: 0xffc93c, color2: 0xff9f1c, style: 'dual', unlock: 2000 },
  { id: 'neon', name: 'Neon', color: 0x39ff14, color2: 0x00e5ff, style: 'dual', unlock: 3500 },
  { id: 'rainbow', name: 'Rainbow', color: 0xff0000, style: 'rainbow', unlock: 5000 },
];

/** Plain colors for bots, distinct from each other. */
export const BOT_COLORS = [0xff5c5c, 0xffb347, 0xf7e463, 0x8be04e, 0x4ee0c8, 0x5c8dff, 0xc77dff, 0xff7ac6, 0xb0b0b0];

export const BOT_NAMES = [
  'Gobbler', 'Sinkhole', 'Vortex', 'Pitstop', 'Crater', 'Muncher', 'Abyss', 'Drain',
  'Void', 'Chomp', 'Gulp', 'Slurp', 'Burrow', 'Tunnel', 'Rumble', 'Doughnut', 'Black Pea', 'Manhole',
];

export function skinById(id: string): Skin {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

export function isUnlocked(skin: Skin, best: number): boolean {
  return best >= skin.unlock;
}
