/**
 * Uniform grid on the XZ plane for fast "what is near this point" lookups.
 * Items are stored in the cell containing their center, so a query must pad
 * its radius by the largest item radius to catch big objects.
 */
export class SpatialGrid<T> {
  private readonly cells = new Map<number, T[]>();

  constructor(private readonly cellSize: number) {}

  clear(): void {
    this.cells.clear();
  }

  insert(item: T, x: number, z: number): void {
    const k = this.keyAt(x, z);
    let cell = this.cells.get(k);
    if (!cell) {
      cell = [];
      this.cells.set(k, cell);
    }
    cell.push(item);
  }

  remove(item: T, x: number, z: number): void {
    const cell = this.cells.get(this.keyAt(x, z));
    if (!cell) return;
    const i = cell.indexOf(item);
    if (i >= 0) {
      cell[i] = cell[cell.length - 1];
      cell.pop();
    }
  }

  /** Update an item's cell after it moved from (ox, oz) to (nx, nz). */
  move(item: T, ox: number, oz: number, nx: number, nz: number): void {
    if (this.keyAt(ox, oz) === this.keyAt(nx, nz)) return;
    this.remove(item, ox, oz);
    this.insert(item, nx, nz);
  }

  /** Fills `out` with every item in cells overlapping the circle. Clears `out` first. */
  query(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const s = this.cellSize;
    const x0 = Math.floor((x - radius) / s);
    const x1 = Math.floor((x + radius) / s);
    const z0 = Math.floor((z - radius) / s);
    const z1 = Math.floor((z + radius) / s);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const cell = this.cells.get(key(cx, cz));
        if (cell) for (const item of cell) out.push(item);
      }
    }
    return out;
  }

  private keyAt(x: number, z: number): number {
    return key(Math.floor(x / this.cellSize), Math.floor(z / this.cellSize));
  }
}

function key(cx: number, cz: number): number {
  return (cx + 32768) * 65536 + (cz + 32768);
}
