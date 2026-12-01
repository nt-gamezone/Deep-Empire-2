import type { Building, Unit } from '../core/types';
import type { Game } from '../world/world';
import { WORLD } from '../world/world';
import { BUILDINGS, UNITS } from '../data';
import { canAfford, pay } from '../economy/resources';
import { mod, unlocked } from '../research/research';
import { landGrid, nearestOpen, seaGrid } from '../naval/pathfinding';
import { GRID } from '../terrain/generate';

export const UNIT_CAP = 40;
export const unitCount = (g: Game, faction: number): number =>
  g.s.units.reduce((n, u) => (u.faction === faction ? n + 1 + u.cargo.length : n), 0)
  + g.s.buildings.reduce((n, b) => (b.faction === faction ? n + b.queue.length : n), 0);
export const maxFuel = (g: Game, u: Unit): number => (UNITS[u.type]!.fuel ?? 0) * (1 + mod(g.s.factions[u.faction]!, 'fuel'));

export function makeUnit(g: Game, faction: number, type: string, x: number, z: number, home = 0): Unit {
  const d = UNITS[type]!;
  const u: Unit = {
    id: g.s.nextId++, type, faction, x, z, heading: 0, hp: d.hp, order: { kind: 'idle', x, z }, resume: null,
    path: [], cooldown: 0, fuel: 0, ammo: d.ammo ?? 0, home, cargo: [], landed: d.domain === 'air', revealed: 0, chase: 0,
  };
  u.fuel = maxFuel(g, u);
  g.s.units.push(u);
  return u;
}

export function trainBlocker(g: Game, b: Building, type: string): string | null {
  const d = UNITS[type]!, f = g.s.factions[b.faction]!;
  if (d.building !== b.type) return `Trained at the ${BUILDINGS[d.building]!.name}`;
  if (b.progress < 1 && !b.upgrading) return 'Still under construction';
  if (!unlocked(f, d.requires)) return 'Research required';
  if (b.queue.length >= 5) return 'Queue is full';
  if (unitCount(g, b.faction) >= UNIT_CAP) return `Unit limit of ${UNIT_CAP} reached`;
  if (!canAfford(f, d.cost)) return 'Not enough resources';
  return null;
}
export function train(g: Game, b: Building, type: string): string | null {
  const err = trainBlocker(g, b, type);
  if (err) return err;
  pay(g.s.factions[b.faction]!, UNITS[type]!.cost);
  b.queue.push({ unit: type, left: UNITS[type]!.time });
  return null;
}

/** Where a freshly trained unit appears next to its building. */
export function spawnPoint(g: Game, b: Building, type: string): [number, number] {
  const [x, , z] = g.buildingPos(b);
  const domain = UNITS[type]!.domain;
  if (domain === 'air') return [x, z];
  const grid = domain === 'sea' ? seaGrid(g) : landGrid(g, b.island);
  // spread arrivals so units do not stack on one point
  const jitter = ((g.s.nextId % 5) - 2) * 1.2;
  const cell = nearestOpen(grid, Math.floor((x + jitter - grid.ox) / grid.cell), Math.floor((z + 2 - grid.oz) / grid.cell));
  const S = domain === 'sea' ? grid.size : GRID;
  if (cell < 0) return [Math.min(WORLD, x), z];
  return [grid.ox + ((cell % S) + 0.5) * grid.cell, grid.oz + (Math.floor(cell / S) + 0.5) * grid.cell];
}

export function tickProduction(g: Game, dt: number): void {
  for (const b of g.s.buildings) {
    const job = b.queue[0];
    if (!job || (b.progress < 1 && !b.upgrading)) continue;
    job.left -= dt * (1 + 0.2 * (b.level - 1));
    if (job.left > 0) continue;
    b.queue.shift();
    const [x, z] = spawnPoint(g, b, job.unit);
    makeUnit(g, b.faction, job.unit, x, z, UNITS[job.unit]!.domain === 'air' ? b.id : 0);
    if (b.faction === 0) {
      g.s.stats.trained[UNITS[job.unit]!.domain]++;
      g.events.push({ type: 'trained', mine: true });
      g.notify(`${UNITS[job.unit]!.name} ready`, 'good');
    }
  }
}
