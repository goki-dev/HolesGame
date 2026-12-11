import {
  BoxGeometry,
  CanvasTexture,
  Group,
  KeepStencilOp,
  Mesh,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { mulberry32 } from '../core/random';
import { HOLE_STENCIL_REF } from '../entities/Hole';
import { City } from './City';
import { defineKinds } from './kinds';
import { Props } from './Props';

/**
 * Material settings for ground surfaces: skip pixels a hole has marked in the
 * stencil buffer, so you can see down into the pit. See Hole for the other half.
 */
const HOLE_STENCIL_TEST = {
  stencilWrite: true,
  stencilRef: HOLE_STENCIL_REF,
  stencilFunc: NotEqualStencilFunc,
  stencilFail: KeepStencilOp,
  stencilZFail: KeepStencilOp,
  stencilZPass: KeepStencilOp,
} as const;

/** Width of the moon-dust strip round the city, in world units. */
const RIM = 30;

/** Grey moon dust with craters, tiling every 40 units. */
function moonDustTexture(full: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const rand = mulberry32(7);
  g.fillStyle = '#9d9aa6';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(40, 36, 60, 0.1)';
    g.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  // Craters: a dark bowl with a light rim, drawn so they wrap round the tile edges.
  for (let i = 0; i < 14; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 38;
    for (const dx of [-512, 0, 512]) {
      for (const dy of [-512, 0, 512]) {
        g.fillStyle = 'rgba(60, 56, 78, 0.35)';
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(235, 232, 245, 0.45)';
        g.lineWidth = Math.max(2, r * 0.18);
        g.beginPath();
        g.arc(x + dx - r * 0.06, y + dy - r * 0.06, r, Math.PI * 0.9, Math.PI * 1.9);
        g.stroke();
      }
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(full / 40, full / 40);
  return t;
}

/**
 * The play area: generated city, ground, border walls and swallowable props.
 */
export class World {
  readonly group = new Group();
  readonly props = new Props();
  readonly city: City;
  /** Half the width of the square play area, in world units. */
  readonly halfSize: number;

  constructor(seed: number, maxAnisotropy: number) {
    defineKinds(this.props);
    this.city = new City(this.props, mulberry32(seed));
    this.props.build();
    this.halfSize = this.city.half;

    this.group.add(this.makeGround(maxAnisotropy));
    this.group.add(this.makeBorder(this.city.size));
    this.group.add(this.props.group);
  }

  reset(): void {
    this.props.reset();
  }

  private makeGround(maxAnisotropy: number): Mesh {
    const tex = this.city.groundTexture;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    const size = this.city.size;

    const ground = new Mesh(
      new PlaneGeometry(size, size),
      new MeshStandardMaterial({
        map: tex,
        roughness: 0.95,
        ...HOLE_STENCIL_TEST,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    return ground;
  }

  /**
   * A flat curb band around the city (not a raised wall), so a hole that
   * hangs over the edge cuts cleanly through it like any other ground.
   */
  private makeBorder(size: number): Group {
    const border = new Group();
    const mat = new MeshStandardMaterial({ color: 0x8a8f9c, roughness: 0.8, ...HOLE_STENCIL_TEST });
    const t = 2;
    const long = new PlaneGeometry(size + t * 2, t).rotateX(-Math.PI / 2);
    const sides: [number, number, number][] = [
      [0, -(size / 2 + t / 2), 0],
      [0, size / 2 + t / 2, 0],
      [-(size / 2 + t / 2), 0, Math.PI / 2],
      [size / 2 + t / 2, 0, Math.PI / 2],
    ];
    for (const [x, z, rot] of sides) {
      const band = new Mesh(long, mat);
      band.position.set(x, -0.02, z);
      band.rotation.y = rot;
      band.receiveShadow = true;
      border.add(band);
    }
    border.add(this.makeIsland(size));
    return border;
  }

  /**
   * The city stands on an island floating in space. Round it is a strip of grey moon dust
   * with craters (wide enough that a big hole at the edge never shows its pit hanging out
   * underneath), then rocky cliffs that step in and drop away into space.
   */
  private makeIsland(size: number): Group {
    const island = new Group();
    const full = size + RIM * 2;
    const dust = new Mesh(
      new PlaneGeometry(full, full),
      new MeshStandardMaterial({ map: moonDustTexture(full), roughness: 1, ...HOLE_STENCIL_TEST }),
    );
    dust.rotation.x = -Math.PI / 2;
    dust.position.y = -0.05;
    dust.receiveShadow = true;
    island.add(dust);

    const box = new BoxGeometry(1, 1, 1);
    const layers: [number, number, number][] = [
      // [how far in from the edge, thickness, colour]
      [0, 4, 0x8d8a96],
      [3, 8, 0x6f6b7a],
      [10, 12, 0x5a5666],
      [24, 16, 0x484455],
      [44, 22, 0x3a3646],
    ];
    let top = -0.1;
    for (const [inset, h, color] of layers) {
      const w = full - inset * 2;
      const rock = new Mesh(box, new MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }));
      rock.scale.set(w, h, w);
      rock.position.y = top - h / 2;
      island.add(rock);
      top -= h;
    }
    return island;
  }
}
