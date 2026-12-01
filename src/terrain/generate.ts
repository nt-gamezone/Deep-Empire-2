import { fbm, hash2 } from '../utils/rng';
import { clamp } from '../utils/math';

export const GRID = 32;
export const TILE = 2;
export const HALF = (GRID * TILE) / 2;

export type TileKind = 'water' | 'beach' | 'grass' | 'hill';
export interface Prop { tile: number; kind: 'pine' | 'palm' | 'oak' | 'rock'; dx: number; dz: number; scale: number; rot: number }
export interface Terrain { seed: number; heights: Float32Array; kinds: TileKind[]; props: Prop[] }

/** Builds an island heightfield from its seed. The same seed always gives the same island. */
export function generateTerrain(seed: number): Terrain {
  const V = GRID + 1;
  const heights = new Float32Array(V * V);
  const hx = 0.28 + hash2(1, 2, seed) * 0.44;
  const hz = 0.12 + hash2(3, 4, seed) * 0.2;
  for (let z = 0; z < V; z++) {
    for (let x = 0; x < V; x++) {
      const u = x / GRID, v = z / GRID;
      const d = Math.hypot(u - 0.5, v - 0.5) * 2;
      const wobble = (fbm(u * 4, v * 4, seed + 31) - 0.5) * 0.45;
      const fall = clamp((0.98 - d - wobble) / 0.32, 0, 1);
      const flat = fall * fall * (3 - 2 * fall);
      const rolling = 1.0 + Math.max(0, fbm(u * 5, v * 5, seed) - 0.42) * 3.2;
      const hill = Math.exp(-((u - hx) ** 2 + (v - hz) ** 2) / 0.014) * 5.5
        + Math.exp(-((u - (1 - hx)) ** 2 + (v - (1 - hz)) ** 2) / 0.008) * 3.8;
      let h = -2.2 + flat * (2.2 + rolling + hill * (0.7 + fbm(u * 11, v * 11, seed + 5) * 0.6));
      // level plateau in the middle for the command center
      const c = clamp((0.2 - Math.hypot(u - 0.5, v - 0.5)) / 0.08, 0, 1);
      h = h * (1 - c) + 1.25 * c;
      if (x === 0 || z === 0 || x === GRID || z === GRID) h = -2.2;
      heights[z * V + x] = h;
    }
  }
  const kinds: TileKind[] = [];
  const props: Prop[] = [];
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const i = z * V + x;
      const c = [heights[i], heights[i + 1], heights[i + V], heights[i + V + 1]] as number[];
      const avg = (c[0]! + c[1]! + c[2]! + c[3]!) / 4;
      const min = Math.min(...c);
      const kind: TileKind = min < -0.05 ? 'water' : avg < 0.65 ? 'beach' : avg > 2.7 ? 'hill' : 'grass';
      kinds.push(kind);
      const tile = z * GRID + x;
      const r = hash2(x, z, seed + 99);
      const central = Math.hypot(x - GRID / 2, z - GRID / 2) < 6;
      const forest = fbm(x / 6, z / 6, seed + 77);
      const add = (k: Prop['kind'], n: number) => props.push({
        tile, kind: k, dx: (hash2(x, z, seed + n) - 0.5) * 1.1, dz: (hash2(z, x, seed + n) - 0.5) * 1.1,
        scale: 0.75 + hash2(x + n, z, seed) * 0.55, rot: hash2(x, z + n, seed) * 6.28,
      });
      if (kind === 'grass' && !central && forest > 0.52 && r < 0.75) add(r < 0.35 ? 'oak' : 'pine', 1);
      else if (kind === 'hill' && r < 0.4) add(r < 0.18 ? 'rock' : 'pine', 2);
      else if (kind === 'beach' && r < 0.09) add('palm', 3);
      else if (kind === 'beach' && r > 0.95) add('rock', 4);
      else if (kind === 'grass' && !central && r > 0.965) add('oak', 5);
    }
  }
  return { seed, heights, kinds, props };
}

/** Height at a position local to the island's north-west corner. */
export function sampleHeight(t: Terrain, lx: number, lz: number): number {
  const gx = lx / TILE, gz = lz / TILE;
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return -2.2;
  const x = Math.floor(gx), z = Math.floor(gz), fx = gx - x, fz = gz - z;
  const V = GRID + 1, i = z * V + x, h = t.heights;
  // same triangle split as the rendered mesh
  if (fx + fz <= 1) return h[i]! + (h[i + 1]! - h[i]!) * fx + (h[i + V]! - h[i]!) * fz;
  return h[i + V + 1]! + (h[i + V]! - h[i + V + 1]!) * (1 - fx) + (h[i + 1]! - h[i + V + 1]!) * (1 - fz);
}
