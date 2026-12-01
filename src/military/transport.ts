import type { Unit } from '../core/types';
import type { Game } from '../world/world';
import { UNITS } from '../data';
import { dist } from '../utils/math';
import { landGrid } from '../naval/pathfinding';

export const LOAD_RANGE = 18;

export function loadable(g: Game, t: Unit): Unit[] {
  return g.s.units
    .filter((u) => u.faction === t.faction && UNITS[u.type]!.domain === 'land' && dist(u.x, u.z, t.x, t.z) <= LOAD_RANGE)
    .sort((a, b) => dist(a.x, a.z, t.x, t.z) - dist(b.x, b.z, t.x, t.z));
}
export function load(g: Game, t: Unit): string | null {
  const room = (UNITS[t.type]!.cargo ?? 0) - t.cargo.length;
  if (room <= 0) return 'No space left aboard';
  const boarding = loadable(g, t).slice(0, room);
  if (!boarding.length) return 'No ground units close enough. Bring the transport near the shore.';
  for (const u of boarding) {
    g.s.units.splice(g.s.units.indexOf(u), 1);
    u.path = []; u.order = { kind: 'idle', x: u.x, z: u.z };
    t.cargo.push(u);
  }
  return null;
}
export function unload(g: Game, t: Unit): string | null {
  if (!t.cargo.length) return 'Nothing aboard';
  const spots: [number, number][] = [];
  for (const isl of g.s.islands) {
    const grid = landGrid(g, isl.id);
    for (let i = 0; i < grid.open.length; i++) {
      if (!grid.open[i]) continue;
      const x = grid.ox + ((i % grid.size) + 0.5) * grid.cell, z = grid.oz + (Math.floor(i / grid.size) + 0.5) * grid.cell;
      if (dist(x, z, t.x, t.z) <= LOAD_RANGE) spots.push([x, z]);
    }
  }
  if (!spots.length) return 'Move closer to an island to unload';
  spots.sort((a, b) => dist(a[0], a[1], t.x, t.z) - dist(b[0], b[1], t.x, t.z));
  t.cargo.forEach((u, i) => {
    const [x, z] = spots[(i * 2) % spots.length]!;
    Object.assign(u, { x, z, path: [], order: { kind: 'idle', x, z } });
    g.s.units.push(u);
  });
  t.cargo = [];
  return null;
}
