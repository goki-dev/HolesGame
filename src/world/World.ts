import {
  Group,
  KeepStencilOp,
  Mesh,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  PlaneGeometry,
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
    // Grass beyond the border so holes at the edge don't look into the void.
    const outside = new Mesh(
      new PlaneGeometry(size * 6, size * 6),
      new MeshStandardMaterial({ color: 0x6fae5f, roughness: 1, ...HOLE_STENCIL_TEST }),
    );
    outside.rotation.x = -Math.PI / 2;
    outside.position.y = -0.05;
    border.add(outside);
    return border;
  }
}
