import type { Game } from '../world/world';
import { WORLD } from '../world/world';
import { GRID, TILE, HALF } from '../terrain/generate';

export interface NavGrid {
  size: number; cell: number; ox: number; oz: number; open: Uint8Array;
}

/** A* over a square grid with 8-way movement. Returns cell centres from start to goal. */
export function findPath(n: NavGrid, sx: number, sz: number, gx: number, gz: number): [number, number][] {
  const S = n.size;
  const toCell = (v: number, o: number) => Math.max(0, Math.min(S - 1, Math.floor((v - o) / n.cell)));
  const start = nearestOpen(n, toCell(sx, n.ox), toCell(sz, n.oz));
  const goal = nearestOpen(n, toCell(gx, n.ox), toCell(gz, n.oz));
  if (start < 0 || goal < 0) return [];
  const cost = new Float32Array(S * S).fill(Infinity);
  const from = new Int32Array(S * S).fill(-1);
  const closed = new Uint8Array(S * S);
  const heap: [number, number][] = [[0, start]];
  const push = (f: number, c: number) => {
    let i = heap.length; heap.push([f, c]);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= f) break;
      heap[i] = heap[p]!; i = p;
    }
    heap[i] = [f, c];
  };
  const pop = (): number => {
    const top = heap[0]![1], last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++;
        if (heap[c]![0] >= last[0]) break;
        heap[i] = heap[c]!; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const gxc = goal % S, gzc = Math.floor(goal / S);
  cost[start] = 0;
  // if the goal is sealed off, head for the closest reachable cell instead
  let best = start, bestH = Infinity;
  while (heap.length) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % S, cz = Math.floor(cur / S);
    const h = Math.hypot(cx - gxc, cz - gzc);
    if (h < bestH) { bestH = h; best = cur; }
    if (cur === goal) break;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz;
        if ((!dx && !dz) || x < 0 || z < 0 || x >= S || z >= S) continue;
        const next = z * S + x;
        if (!n.open[next] || closed[next]) continue;
        if (dx && dz && (!n.open[cz * S + x] || !n.open[z * S + cx])) continue;
        const g = cost[cur]! + (dx && dz ? 1.414 : 1);
        if (g < cost[next]!) {
          cost[next] = g; from[next] = cur;
          push(g + Math.hypot(x - gxc, z - gzc), next);
        }
      }
    }
  }
  const path: [number, number][] = [];
  for (let c = best; c !== start && c >= 0; c = from[c]!) {
    path.push([n.ox + ((c % S) + 0.5) * n.cell, n.oz + (Math.floor(c / S) + 0.5) * n.cell]);
  }
  return path.reverse();
}

export function nearestOpen(n: NavGrid, x: number, z: number): number {
  const S = n.size;
  for (let r = 0; r < S; r++) {
    let found = -1, bd = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const cx = x + dx, cz = z + dz;
        if (cx < 0 || cz < 0 || cx >= S || cz >= S || !n.open[cz * S + cx]) continue;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; found = cz * S + cx; }
      }
    }
    if (found >= 0) return found;
  }
  return -1;
}

const SEA_CELL = 3;
const seaCache = new WeakMap<Game, NavGrid>();
/** Water cells of the whole world (terrain never changes, so this is built once per game). */
export function seaGrid(g: Game): NavGrid {
  let n = seaCache.get(g);
  if (!n) {
    const size = Math.ceil((WORLD * 2) / SEA_CELL);
    const open = new Uint8Array(size * size);
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        let wet = true;
        for (const [a, b] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]] as const) {
          if (g.heightAt(-WORLD + (x + a) * SEA_CELL, -WORLD + (z + b) * SEA_CELL) > -0.25) wet = false;
        }
        open[z * size + x] = wet ? 1 : 0;
      }
    }
    n = { size, cell: SEA_CELL, ox: -WORLD, oz: -WORLD, open };
    seaCache.set(g, n);
  }
  return n;
}

/** Walkable tiles of one island. Roads are passable; other buildings and deep water are not. */
export function landGrid(g: Game, island: number): NavGrid {
  const isl = g.s.islands[island]!, t = g.terrain[island]!, occ = g.occupancy(island);
  const blocked = new Set(g.s.buildings.filter((b) => b.island === island && b.type !== 'road').map((b) => b.id));
  const open = new Uint8Array(GRID * GRID);
  for (let i = 0; i < open.length; i++) {
    open[i] = t.kinds[i] !== 'water' && !blocked.has(occ[i]!) ? 1 : 0;
  }
  return { size: GRID, cell: TILE, ox: isl.cx - HALF, oz: isl.cz - HALF, open };
}
