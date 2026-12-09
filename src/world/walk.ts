import type { Walker } from './Props';

/**
 * Where a walker is on its loop: a square of `side` starting at (x0, z0),
 * traversed +x, +z, -x, -z for t from 0 to 4·side.
 * Writes position and the yaw it faces (given its direction) into `out`.
 */
export function walkerPose(w: Walker, out: { x: number; z: number; yaw: number }): void {
  const L = w.side;
  const P = 4 * L;
  const t = ((w.t % P) + P) % P;
  const k = Math.min(3, Math.floor(t / L));
  const u = t - k * L;
  let dx = 0;
  let dz = 0;
  switch (k) {
    case 0:
      out.x = w.x0 + u;
      out.z = w.z0;
      dx = 1;
      break;
    case 1:
      out.x = w.x0 + L;
      out.z = w.z0 + u;
      dz = 1;
      break;
    case 2:
      out.x = w.x0 + L - u;
      out.z = w.z0 + L;
      dx = -1;
      break;
    default:
      out.x = w.x0;
      out.z = w.z0 + L - u;
      dz = -1;
  }
  // Model faces +z; yaw turns it toward the direction of travel.
  out.yaw = Math.atan2(dx * w.dir, dz * w.dir);
}
