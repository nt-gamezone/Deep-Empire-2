import type { Building, GameEvent, GameState, Island } from '../core/types';
import { BUILDINGS } from '../data';
import { generateTerrain, GRID, TILE, HALF, sampleHeight, type Terrain } from '../terrain/generate';

export const WORLD = 180;

/** Runtime wrapper around the saved state: terrain and lookup caches are rebuilt, never stored. */
export class Game {
  readonly s: GameState;
  readonly terrain: Terrain[];
  events: GameEvent[] = [];
  /** bumped whenever buildings are added, removed or moved */
  layout = 1;
  economyClock = 0;
  private occ: Map<number, Int32Array> = new Map();
  private occLayout = 0;

  constructor(state: GameState) {
    this.s = state;
    this.terrain = state.islands.map((i) => generateTerrain(i.seed));
  }

  notify(text: string, tone: 'info' | 'good' | 'bad' = 'info'): void {
    this.events.push({ type: 'notify', text, tone });
  }

  /** Building id occupying each tile of an island (0 = free). */
  occupancy(island: number): Int32Array {
    if (this.occLayout !== this.layout) { this.occ.clear(); this.occLayout = this.layout; }
    let grid = this.occ.get(island);
    if (!grid) {
      grid = new Int32Array(GRID * GRID);
      for (const b of this.s.buildings) {
        if (b.island !== island) continue;
        const n = BUILDINGS[b.type]!.size;
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) grid[(b.tz + z) * GRID + b.tx + x] = b.id;
      }
      this.occ.set(island, grid);
    }
    return grid;
  }

  islandAt(x: number, z: number): Island | undefined {
    return this.s.islands.find((i) => Math.abs(x - i.cx) < HALF && Math.abs(z - i.cz) < HALF);
  }

  heightAt(x: number, z: number): number {
    const i = this.islandAt(x, z);
    return i ? sampleHeight(this.terrain[i.id]!, x - i.cx + HALF, z - i.cz + HALF) : -2.2;
  }

  tileAt(x: number, z: number): { island: number; tx: number; tz: number } | null {
    const i = this.islandAt(x, z);
    if (!i) return null;
    return { island: i.id, tx: Math.floor((x - i.cx + HALF) / TILE), tz: Math.floor((z - i.cz + HALF) / TILE) };
  }

  tileCenter(island: number, tx: number, tz: number, size = 1): [number, number] {
    const i = this.s.islands[island]!;
    return [i.cx - HALF + (tx + size / 2) * TILE, i.cz - HALF + (tz + size / 2) * TILE];
  }

  buildingPos(b: Building): [number, number, number] {
    const n = BUILDINGS[b.type]!.size;
    const [x, z] = this.tileCenter(b.island, b.tx, b.tz, n);
    return [x, this.footprint(b.island, b.tx, b.tz, n).avg, z];
  }

  footprint(island: number, tx: number, tz: number, size: number): { min: number; max: number; avg: number } {
    const h = this.terrain[island]!.heights;
    let min = Infinity, max = -Infinity, sum = 0, count = 0;
    for (let z = tz; z <= tz + size; z++) {
      for (let x = tx; x <= tx + size; x++) {
        const v = h[z * (GRID + 1) + x] ?? -2.2;
        min = Math.min(min, v); max = Math.max(max, v); sum += v; count++;
      }
    }
    return { min, max, avg: sum / count };
  }

  building(id: number): Building | undefined { return this.s.buildings.find((b) => b.id === id); }
  unit(id: number) { return this.s.units.find((u) => u.id === id); }

  hostile(a: number, b: number): boolean {
    if (a === b || a < 0 || b < 0) return false;
    if (a !== 0 && b !== 0) return false;
    return this.s.factions[a === 0 ? b : a]!.stance === 'war';
  }
}
