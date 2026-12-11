import { CanvasTexture, SRGBColorSpace } from 'three';
import { chance, pick, range, shuffle, type Rand } from '../core/random';
import { OUTFITS } from '../game/rules';
import { rollPerson, shapes } from './kinds';
import { pickCar } from './objects';
import type { Props, Walker } from './Props';
import { walkerPose } from './walk';

/** City layout, in world units. */
export const BLOCK = 22;
export const ROAD = 6;
export const BLOCKS = 9;
const SIDEWALK = 1.6;
/** Ground texture resolution (pixels per side). */
const TEX_SIZE = 3072;

/** Everyday clutter, by where it shows up. */
const SIDEWALK_THINGS = ['hydrant', 'trash', 'cone', 'bush', 'mailbox', 'newsbox', 'bike', 'planter', 'vending'] as const;
const DOWNTOWN_THINGS = ['cardboard', 'woodcrate', 'barrel', 'bike', 'planter', 'vending', 'newsbox'] as const;
const CARGO = ['cardboard', 'cardboard', 'woodcrate', 'barrel'] as const;

type BlockType = 'downtown' | 'residential' | 'park' | 'plaza' | 'parking' | 'industrial';

interface Block {
  type: BlockType;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Generates a grid city: BLOCKS×BLOCKS blocks separated by roads.
 * Places props into `props` and paints a matching ground texture.
 */
export class City {
  readonly size = BLOCKS * BLOCK + (BLOCKS + 1) * ROAD;
  readonly half = this.size / 2;
  /** Road centerline coordinates; the same set is used for X and Z. */
  readonly roadLines: number[] = [];
  readonly blocks: Block[] = [];
  readonly groundTexture: CanvasTexture;

  constructor(
    private readonly props: Props,
    private readonly rand: Rand,
  ) {
    for (let i = 0; i <= BLOCKS; i++) this.roadLines.push(-this.half + ROAD / 2 + i * (BLOCK + ROAD));

    const types: BlockType[] = shuffle(rand, [
      ...Array<BlockType>(16).fill('downtown'),
      ...Array<BlockType>(22).fill('residential'),
      ...Array<BlockType>(11).fill('park'),
      ...Array<BlockType>(10).fill('plaza'),
      ...Array<BlockType>(10).fill('parking'),
      ...Array<BlockType>(11).fill('industrial'),
    ]);
    const mid = Math.floor(BLOCKS / 2);
    for (let i = 0; i < BLOCKS; i++) {
      for (let j = 0; j < BLOCKS; j++) {
        const x0 = -this.half + ROAD + i * (BLOCK + ROAD);
        const z0 = -this.half + ROAD + j * (BLOCK + ROAD);
        const type = i === mid && j === mid ? 'park' : types.pop()!;
        this.blocks.push({ type, x0, z0, x1: x0 + BLOCK, z1: z0 + BLOCK });
      }
    }

    // Big things first so small things fill the gaps around them.
    for (const b of this.blocks) this.fillBlock(b);
    this.fillStreets();
    for (const b of this.blocks) this.fillSidewalks(b);
    // People last: they skip the overlap check, so they'd block other props.
    for (const b of this.blocks) this.addPeople(b);

    this.groundTexture = this.paintGround();
  }

  /** A random point on a road, for spawning holes. */
  randomRoadPoint(rand: Rand, avoidEdge = false): { x: number; z: number } {
    const lines = avoidEdge ? this.roadLines.slice(1, -1) : this.roadLines;
    const line = pick(rand, lines);
    const margin = avoidEdge ? ROAD + BLOCK / 2 : ROAD;
    const along = range(rand, -this.half + margin, this.half - margin);
    return rand() < 0.5 ? { x: line, z: along } : { x: along, z: line };
  }

  // --- Placement ----------------------------------------------------------

  private put(kind: keyof typeof shapes, x: number, z: number, yaw = this.rand() * Math.PI * 2, gap?: number): boolean {
    const make = shapes[kind] as (r: Rand) => ReturnType<typeof shapes.cone>;
    return !!this.props.tryAdd(kind, x, z, yaw, make(this.rand), gap);
  }

  private fillBlock(b: Block): void {
    const r = this.rand;
    const ix0 = b.x0 + SIDEWALK;
    const iz0 = b.z0 + SIDEWALK;
    const inner = BLOCK - SIDEWALK * 2;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const lot = inner / 2;
    const lots = [
      [ix0 + lot / 2, iz0 + lot / 2],
      [ix0 + lot * 1.5, iz0 + lot / 2],
      [ix0 + lot / 2, iz0 + lot * 1.5],
      [ix0 + lot * 1.5, iz0 + lot * 1.5],
    ];
    const randomInside = (margin: number) => [range(r, ix0 + margin, ix0 + inner - margin), range(r, iz0 + margin, iz0 + inner - margin)];

    switch (b.type) {
      case 'downtown': {
        if (chance(r, 0.35)) {
          // One big building filling the block: a plain block, a stepped skyscraper or a glass tower.
          const w = range(r, 12, 15.5);
          const d = range(r, 12, 15.5);
          const k = r();
          if (k < 0.34) this.props.tryAdd('building', cx, cz, 0, shapes.building(r, w, d, range(r, 26, 40)));
          else if (k < 0.67) this.props.tryAdd('tower', cx, cz, 0, shapes.tower(r, w, d, range(r, 34, 50)));
          else this.props.tryAdd('glasstower', cx, cz, 0, shapes.glasstower(r, w * 0.9, d * 0.9, range(r, 30, 46)));
        } else {
          lots.forEach(([x, z], i) => {
            if (!chance(r, 0.85)) return;
            const w = range(r, 6, 8.4);
            const d = range(r, 6, 8.4);
            const k = r();
            if (k < 0.35) this.props.tryAdd('building', x, z, 0, shapes.building(r, w, d, range(r, 8, 20)));
            else if (k < 0.6) this.props.tryAdd('apartment', x, z, 0, shapes.apartment(r, w, d, range(r, 9, 16)));
            else if (k < 0.78) this.props.tryAdd('glasstower', x, z, 0, shapes.glasstower(r, w * 0.9, d * 0.9, range(r, 14, 24)));
            else {
              // A shop facing the street on the outer side of the block.
              const yaw = i < 2 ? Math.PI : 0;
              this.props.tryAdd('shop', x, z, yaw, shapes.shop(r, range(r, 5, 6.5), range(r, 4.5, 5.5), range(r, 3.4, 4.4)));
            }
          });
        }
        for (let i = 0; i < 8; i++) {
          const [x, z] = randomInside(0.6);
          this.put(chance(r, 0.7) ? pick(r, DOWNTOWN_THINGS) : 'trash', x, z);
        }
        break;
      }
      case 'residential': {
        lots.forEach(([x, z], i) => {
          const w = range(r, 3.8, 5);
          const d = range(r, 3.8, 5);
          // Face the street on the outer side of the block.
          const yaw = i < 2 ? Math.PI : 0;
          const back = i < 2 ? 0.8 : -0.8;
          if (chance(r, 0.15)) this.props.tryAdd('shop', x, z + back, yaw, shapes.shop(r, w, d, range(r, 2.8, 3.4)));
          else this.props.tryAdd('house', x, z + back, yaw, shapes.house(r, w, d, range(r, 2.4, 3)));
          this.put(pickCar(r), x + range(r, -3, 3), z - back * 4.2, chance(r, 0.5) ? 0 : Math.PI);
          this.put(chance(r, 0.5) ? 'oak' : 'pine', x + pick(r, [-3.4, 3.4]), z + range(r, -3, 3));
          for (let k = 0; k < 3; k++) this.put('bush', x + range(r, -4, 4), z + range(r, -4, 4));
        });
        break;
      }
      case 'park': {
        const fountain = chance(r, 0.6) && this.put('fountain', cx, cz, 0);
        for (let i = 0; i < 18; i++) {
          const [x, z] = randomInside(1);
          if (Math.abs(x - cx) < 1.6 || Math.abs(z - cz) < 1.6) continue; // keep the paths clear
          this.put(chance(r, 0.5) ? 'oak' : 'pine', x, z);
        }
        for (let i = 0; i < 12; i++) {
          const [x, z] = randomInside(0.6);
          this.put('bush', x, z);
        }
        // Benches along the cross paths, facing them.
        for (const s of [-1, 1]) {
          this.put('bench', cx + s * (fountain ? 5 : 3.5), cz - 2, 0);
          this.put('bench', cx - 2, cz + s * (fountain ? 5 : 3.5), Math.PI / 2);
          this.put('lamp', cx + s * 2, cz + s * 7.5, 0);
        }
        break;
      }
      case 'plaza': {
        for (let row = 0; row < 2; row++) {
          for (let k = 0; k < 3; k++) {
            if (!chance(r, 0.8)) continue;
            this.put('stall', cx - 5.5 + k * 5.5, cz - 3 + row * 6, row === 0 ? Math.PI : 0);
          }
        }
        for (let c = 0; c < 3; c++) {
          const [x, z] = randomInside(2);
          for (let k = 0; k < 6; k++) this.put(pick(r, CARGO), x + range(r, -1.6, 1.6), z + range(r, -1.6, 1.6));
        }
        for (let i = 0; i < 4; i++) {
          const [x, z] = randomInside(1);
          this.put(pick(r, ['bench', 'trash', 'cone', 'lamp'] as const), x, z);
        }
        break;
      }
      case 'industrial': {
        // One or two long warehouses, with crates and barrels piled in the yard.
        // Props only know their footprint as a circle, so two long sheds side by side would
        // "overlap": they skip the check (the boxes themselves are well apart).
        const two = chance(r, 0.5);
        const spots = two ? [cz - inner / 4, cz + inner / 4] : [cz - 3];
        spots.forEach((z, k) => {
          const w = range(r, 13, 16);
          const d = two ? range(r, 6.5, 7.5) : range(r, 8, 9.5);
          this.props.tryAdd('warehouse', cx, z, k === 0 ? Math.PI : 0, shapes.warehouse(r, w, d, range(r, 4.5, 6.5)), two ? null : 0.15);
        });
        for (let c = 0; c < 4; c++) {
          const [x, z] = randomInside(1.5);
          for (let k = 0; k < 5; k++) this.put(pick(r, CARGO), x + range(r, -1.4, 1.4), z + range(r, -1.4, 1.4));
        }
        for (let i = 0; i < 3; i++) {
          const [x, z] = randomInside(2);
          this.put(chance(r, 0.3) ? 'bus' : pickCar(r), x, z, chance(r, 0.5) ? 0 : Math.PI / 2);
        }
        for (let i = 0; i < 4; i++) {
          const [x, z] = randomInside(0.6);
          this.put(pick(r, ['cone', 'trash', 'barrel'] as const), x, z);
        }
        break;
      }
      case 'parking': {
        for (const rowZ of [-4.5, 4.5]) {
          for (let k = 0; k < 6; k++) {
            if (!chance(r, 0.8)) continue;
            this.put(pickCar(r), cx - 7 + k * 2.8, cz + rowZ, chance(r, 0.5) ? 0 : Math.PI);
          }
        }
        if (chance(r, 0.5)) this.put('bus', cx, cz, Math.PI / 2);
        for (let i = 0; i < 5; i++) this.put('cone', cx + range(r, -8, 8), cz + range(r, -1.2, 1.2));
        break;
      }
    }
  }

  private fillStreets(): void {
    const r = this.rand;
    const lanes = this.roadLines;
    // Spans of road between intersections (along the road).
    const spans = this.blocks.slice(0, BLOCKS).map((b) => [b.x0, b.x1]);

    for (const line of lanes) {
      for (const [a, b] of spans) {
        for (const side of [-1, 1]) {
          for (let t = a + 2.5; t < b - 2.5; t += 5.2) {
            if (!chance(r, 0.28)) continue;
            const yawFlip = chance(r, 0.5) ? 0 : Math.PI;
            this.put(pickCar(r), line + side * 1.9, t, yawFlip); // vertical road
            if (chance(r, 0.28)) this.put(pickCar(r), t, line + side * 1.9, Math.PI / 2 + yawFlip); // horizontal
          }
        }
      }
    }

    for (let i = 0; i < 22; i++) {
      const line = pick(r, lanes);
      const t = range(r, -this.half + 10, this.half - 10);
      const side = pick(r, [-1, 1]);
      if (chance(r, 0.5)) this.put('bus', line + side * 1.4, t, 0);
      else this.put('bus', t, line + side * 1.4, Math.PI / 2);
    }

    // Road works: short lines of cones.
    for (let i = 0; i < 44; i++) {
      const p = this.randomRoadPoint(r);
      const vertical = lanes.includes(p.x);
      for (let k = 0; k < 5; k++) {
        if (vertical) this.put('cone', p.x + 1, p.z + k * 1.1);
        else this.put('cone', p.x + k * 1.1, p.z + 1);
      }
    }
  }

  /** A few people walking laps of the block's sidewalk; busier blocks get more. */
  private addPeople(b: Block): void {
    const r = this.rand;
    const busy = b.type === 'downtown' || b.type === 'plaza' ? 7 : b.type === 'park' ? 6 : 4;
    const inset = SIDEWALK / 2;
    const side = BLOCK - inset * 2;
    const pose = { x: 0, z: 0, yaw: 0 };
    for (let i = 0; i < busy; i++) {
      const walker: Walker = {
        x0: b.x0 + inset,
        z0: b.z0 + inset,
        side,
        t: r() * side * 4,
        dir: chance(r, 0.5) ? 1 : -1,
        speed: 0,
        turnIn: range(r, 3, 12),
        t0: 0,
        dir0: 1,
      };
      walker.t0 = walker.t;
      walker.dir0 = walker.dir;
      walkerPose(walker, pose);
      let roll = r();
      const outfit = OUTFITS.find((o) => (roll -= o.share) < 0) ?? OUTFITS[OUTFITS.length - 1];
      const { kind, shape } = rollPerson(r, outfit.look);
      const p = this.props.tryAdd(kind, pose.x, pose.z, pose.yaw, shape, null);
      if (p) {
        p.walker = walker;
        p.anim = r() * Math.PI * 2;
        p.value *= outfit.bonus;
      }
    }
  }

  private fillSidewalks(b: Block): void {
    const r = this.rand;
    const e = SIDEWALK / 2;
    const edges: [number, number, number, number][] = [
      [b.x0, b.z0 + e, b.x1, b.z0 + e],
      [b.x0, b.z1 - e, b.x1, b.z1 - e],
      [b.x0 + e, b.z0, b.x0 + e, b.z1],
      [b.x1 - e, b.z0, b.x1 - e, b.z1],
    ];
    for (const [ax, az, bx, bz] of edges) {
      for (const t of [0.12, 0.5, 0.88]) {
        this.put('lamp', ax + (bx - ax) * t, az + (bz - az) * t, 0, 0.05);
      }
      for (let k = 0; k < 3; k++) {
        const t = range(r, 0.05, 0.95);
        const kind = pick(r, SIDEWALK_THINGS);
        this.put(kind, ax + (bx - ax) * t, az + (bz - az) * t, undefined, 0.05);
      }
    }
  }

  // --- Ground texture -----------------------------------------------------

  private paintGround(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TEX_SIZE;
    const ctx = canvas.getContext('2d')!;
    const ppu = TEX_SIZE / this.size;
    const px = (u: number) => (u + this.half) * ppu;
    const rect = (x0: number, z0: number, w: number, d: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(px(x0), px(z0), w * ppu, d * ppu);
    };
    const r = this.rand;

    // Asphalt
    rect(-this.half, -this.half, this.size, this.size, '#5a5e68');
    speckle(ctx, 0, 0, TEX_SIZE, TEX_SIZE, 9000, r, ['#535761', '#61656f']);

    for (const b of this.blocks) {
      rect(b.x0, b.z0, BLOCK, BLOCK, '#c7cad1'); // sidewalk
      ctx.strokeStyle = '#b5b9c1';
      ctx.lineWidth = 1;
      for (let t = 0; t <= BLOCK; t += 2) {
        ctx.beginPath();
        ctx.moveTo(px(b.x0 + t), px(b.z0));
        ctx.lineTo(px(b.x0 + t), px(b.z1));
        ctx.moveTo(px(b.x0), px(b.z0 + t));
        ctx.lineTo(px(b.x1), px(b.z0 + t));
        ctx.stroke();
      }

      const ix = b.x0 + SIDEWALK;
      const iz = b.z0 + SIDEWALK;
      const inner = BLOCK - SIDEWALK * 2;
      const cx = (b.x0 + b.x1) / 2;
      const cz = (b.z0 + b.z1) / 2;
      switch (b.type) {
        case 'downtown':
          rect(ix, iz, inner, inner, '#b9bdc6');
          break;
        case 'residential':
        case 'park':
          rect(ix, iz, inner, inner, b.type === 'park' ? '#79c06a' : '#86c46d');
          speckle(ctx, px(ix), px(iz), inner * ppu, inner * ppu, 700, r, ['#6fb35f', '#92cf78']);
          if (b.type === 'park') {
            rect(cx - 1.2, iz, 2.4, inner, '#d9c9a3');
            rect(ix, cz - 1.2, inner, 2.4, '#d9c9a3');
          } else {
            // Driveways to the street
            for (const x of [ix + inner / 4, ix + (inner * 3) / 4]) {
              rect(x - 1.2, b.z0, 2.4, 4, '#a9adb5');
              rect(x - 1.2, b.z1 - 4, 2.4, 4, '#a9adb5');
            }
          }
          break;
        case 'industrial':
          // Concrete yard with oil stains.
          rect(ix, iz, inner, inner, '#a39f97');
          speckle(ctx, px(ix), px(iz), inner * ppu, inner * ppu, 600, r, ['#98948c', '#aeaaa2']);
          for (let k = 0; k < 6; k++) {
            ctx.fillStyle = 'rgba(40, 40, 46, 0.25)';
            ctx.beginPath();
            ctx.ellipse(px(ix + r() * inner), px(iz + r() * inner), (0.6 + r()) * ppu, (0.4 + r() * 0.6) * ppu, r() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        case 'plaza':
          rect(ix, iz, inner, inner, '#dccfb6');
          ctx.strokeStyle = '#cbbd9f';
          for (let t = 0; t <= inner; t += 2.5) {
            ctx.beginPath();
            ctx.moveTo(px(ix + t), px(iz));
            ctx.lineTo(px(ix + t), px(iz + inner));
            ctx.moveTo(px(ix), px(iz + t));
            ctx.lineTo(px(ix + inner), px(iz + t));
            ctx.stroke();
          }
          break;
        case 'parking':
          rect(ix, iz, inner, inner, '#4d515a');
          ctx.strokeStyle = '#e8e8e8';
          ctx.lineWidth = 0.12 * ppu;
          for (const rowZ of [-4.5, 4.5]) {
            for (let k = 0; k <= 6; k++) {
              const x = cx - 8.4 + k * 2.8;
              ctx.beginPath();
              ctx.moveTo(px(x), px(cz + rowZ - 2.2));
              ctx.lineTo(px(x), px(cz + rowZ + 2.2));
              ctx.stroke();
            }
          }
          ctx.lineWidth = 1;
          break;
      }
    }

    // Lane markings between intersections, and crosswalks at their ends.
    const spans = this.blocks.slice(0, BLOCKS).map((b) => [b.x0, b.x1]);
    for (const line of this.roadLines) {
      for (const [a, b] of spans) {
        for (let t = a + 1; t < b - 1; t += 3) {
          rect(line - 0.12, t, 0.24, 1.6, '#f2cf5b');
          rect(t, line - 0.12, 1.6, 0.24, '#f2cf5b');
        }
        for (const end of [a, b - 1.4]) {
          for (let s = -ROAD / 2 + 0.3; s < ROAD / 2 - 0.2; s += 0.9) {
            rect(line + s, end, 0.5, 1.4, '#e9e9e9');
            rect(end, line + s, 1.4, 0.5, '#e9e9e9');
          }
        }
      }
    }

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }
}

/** Sprinkle small dots for texture so flat areas don't look plastic. */
function speckle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  rand: Rand,
  colors: string[],
): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x + rand() * w, y + rand() * h, 2, 2);
  }
}
