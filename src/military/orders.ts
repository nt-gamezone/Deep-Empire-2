import type { Order, Unit } from '../core/types';
import type { Game } from '../world/world';
import { WORLD } from '../world/world';
import { UNITS } from '../data';
import { findPath, landGrid, seaGrid } from '../naval/pathfinding';
import { clamp, dist } from '../utils/math';

/** Computes the route for a unit towards a point. Returns false if the unit cannot get there. */
export function route(g: Game, u: Unit, x: number, z: number): boolean {
  const domain = UNITS[u.type]!.domain;
  if (domain === 'air') { u.path = [[x, z]]; return true; }
  if (domain === 'sea') {
    u.path = findPath(seaGrid(g), u.x, u.z, x, z);
    return u.path.length > 0 || dist(u.x, u.z, x, z) < 4;
  }
  const here = g.islandAt(u.x, u.z), there = g.islandAt(x, z);
  if (!here || here.id !== there?.id) { u.path = []; return false; }
  const grid = landGrid(g, here.id);
  u.path = findPath(grid, u.x, u.z, x, z);
  const end = u.path[u.path.length - 1];
  const tile = g.tileAt(x, z)!;
  if (end && grid.open[tile.tz * grid.size + tile.tx]) u.path[u.path.length - 1] = [x, z];
  return u.path.length > 0 || dist(u.x, u.z, x, z) < 2.5;
}

export function setOrder(g: Game, u: Unit, order: Order): boolean {
  order.x = clamp(order.x, -WORLD + 2, WORLD - 2);
  order.z = clamp(order.z, -WORLD + 2, WORLD - 2);
  u.resume = null;
  u.chase = 0;
  if (order.kind === 'idle') { u.order = order; u.path = []; return true; }
  if (order.kind === 'attack') { u.order = order; u.path = []; u.landed = false; return true; }
  if (!route(g, u, order.x, order.z)) return false;
  u.order = order;
  u.landed = false;
  return true;
}

/** Moves a group, fanning destinations out so units do not pile on top of each other. */
export function commandMove(g: Game, units: Unit[], x: number, z: number, kind: 'move' | 'patrol' = 'move'): number {
  let moved = 0;
  units.forEach((u, i) => {
    const spread = UNITS[u.type]!.domain === 'land' ? 1.8 : 3.5;
    const r = i === 0 ? 0 : spread * Math.sqrt(i), a = i * 2.4;
    const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
    const order: Order = { kind, x: tx, z: tz, ox: u.x, oz: u.z };
    if (setOrder(g, u, { ...order }) || setOrder(g, u, { ...order, x, z })) moved++;
  });
  return moved;
}

export function commandAttack(g: Game, units: Unit[], target: number, x: number, z: number): number {
  let n = 0;
  for (const u of units) {
    const d = UNITS[u.type]!;
    if (d.attack <= 0) continue;
    const enemy = g.unit(target);
    const kind = enemy ? UNITS[enemy.type]!.domain : 'building';
    if (d.vs[kind] <= 0) continue;
    setOrder(g, u, { kind: 'attack', x, z, target });
    n++;
  }
  return n;
}
