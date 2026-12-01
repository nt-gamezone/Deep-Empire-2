import type { Building, Cost } from '../core/types';
import type { Game } from '../world/world';
import { BUILDINGS } from '../data';
import { GRID } from '../terrain/generate';
import { canAfford, grant, pay, scaleCost } from '../economy/resources';
import { mod, unlocked } from '../research/research';
import { updateCapacity, levelFactor } from '../economy/economy';

/** Returns why a building cannot stand on this spot, or null when the spot is valid. */
export function placementError(g: Game, faction: number, type: string, island: number, tx: number, tz: number, ignore = 0): string | null {
  const d = BUILDINGS[type]!;
  const isl = g.s.islands[island];
  if (!isl) return 'Outside the world';
  if (isl.owner !== faction) return 'You do not control this island';
  const n = d.size;
  if (tx < 0 || tz < 0 || tx + n > GRID || tz + n > GRID) return 'Outside the island';
  const terrain = g.terrain[island]!, occ = g.occupancy(island);
  let hill = false;
  for (let z = tz; z < tz + n; z++) {
    for (let x = tx; x < tx + n; x++) {
      const id = occ[z * GRID + x]!;
      if (id && id !== ignore) return 'Space is occupied';
      const k = terrain.kinds[z * GRID + x]!;
      if (k === 'water') return 'Cannot build on water';
      if (k === 'hill') hill = true;
    }
  }
  const fp = g.footprint(island, tx, tz, n);
  const limit = d.rule === 'hill' ? 3.2 : d.rule === 'road' ? 2.2 : 0.75 + n * 0.55;
  if (fp.max - fp.min > limit) return 'Ground is too steep';
  const near = (r: number, test: (i: number) => boolean) => {
    let found = 0;
    for (let z = Math.max(0, tz - r); z < Math.min(GRID, tz + n + r); z++)
      for (let x = Math.max(0, tx - r); x < Math.min(GRID, tx + n + r); x++) if (test(z * GRID + x)) found++;
    return found;
  };
  if (d.rule === 'coast' && !near(2, (i) => terrain.kinds[i] === 'water')) return 'Must be built on the coast';
  if (d.rule === 'hill' && !hill && !near(1, (i) => terrain.kinds[i] === 'hill')) return 'Must touch the hills';
  if (d.rule === 'forest') {
    const trees = new Set(terrain.props.filter((p) => p.kind !== 'rock' && !occ[p.tile]).map((p) => p.tile));
    for (let z = tz; z < tz + n; z++) for (let x = tx; x < tx + n; x++) trees.delete(z * GRID + x);
    if (near(3, (i) => trees.has(i)) < 3) return 'Needs 3 trees within 3 tiles';
  }
  if (type === 'hq' && g.s.buildings.some((b) => b.island === island && b.type === 'hq' && b.id !== ignore)) return 'Island already has a Command Center';
  return null;
}

export function addBuilding(g: Game, faction: number, type: string, island: number, tx: number, tz: number, rot = 0, instant = false): Building {
  const d = BUILDINGS[type]!;
  const b: Building = {
    id: g.s.nextId++, type, faction, island, tx, tz, rot, level: 1, hp: d.hp,
    progress: instant || d.time === 0 ? 1 : 0, upgrading: false, queue: [], cooldown: 0, hitAt: -99,
  };
  g.s.buildings.push(b);
  g.layout++;
  return b;
}

export function buildBlocker(g: Game, faction: number, type: string): string | null {
  const f = g.s.factions[faction]!, d = BUILDINGS[type]!;
  if (!unlocked(f, d.requires)) return 'Research required';
  if (!canAfford(f, d.cost)) return 'Not enough resources';
  return null;
}

export function construct(g: Game, faction: number, type: string, island: number, tx: number, tz: number, rot = 0): string | null {
  const err = buildBlocker(g, faction, type) ?? placementError(g, faction, type, island, tx, tz);
  if (err) return err;
  pay(g.s.factions[faction]!, BUILDINGS[type]!.cost);
  addBuilding(g, faction, type, island, tx, tz, rot);
  updateCapacity(g, g.s.factions[faction]!);
  return null;
}

export const maxHp = (b: Building): number => Math.round(BUILDINGS[b.type]!.hp * levelFactor(b.level));
export const upgradeCost = (b: Building): Cost => scaleCost(BUILDINGS[b.type]!.cost, 0.8 * b.level + (b.level > 1 ? 0.4 : 0.2));
export const upgradeTime = (b: Building): number => BUILDINGS[b.type]!.time * (0.8 + 0.5 * b.level);

export function upgradeBlocker(g: Game, b: Building): string | null {
  const f = g.s.factions[b.faction]!, d = BUILDINGS[b.type]!;
  if (b.progress < 1) return 'Still under construction';
  if (b.level >= d.maxLevel) return 'Maximum level';
  if (b.level >= 2 + mod(f, 'maxLevel')) return 'Research Engineering or Megaprojects';
  if (!canAfford(f, upgradeCost(b))) return 'Not enough resources';
  return null;
}
export function upgrade(g: Game, b: Building): string | null {
  const err = upgradeBlocker(g, b);
  if (err) return err;
  pay(g.s.factions[b.faction]!, upgradeCost(b));
  b.upgrading = true;
  b.progress = 0;
  return null;
}
export function demolish(g: Game, b: Building): string | null {
  if (b.type === 'hq') return 'The Command Center cannot be removed';
  grant(g.s.factions[b.faction]!, BUILDINGS[b.type]!.cost, 0.5);
  g.s.buildings.splice(g.s.buildings.indexOf(b), 1);
  g.layout++;
  return null;
}
export const relocateCost = (b: Building): Cost => ({ gold: Math.round((BUILDINGS[b.type]!.cost.gold ?? 0) * 0.2) });
export function relocate(g: Game, b: Building, island: number, tx: number, tz: number, rot: number): string | null {
  if (b.progress < 1) return 'Finish construction first';
  const err = placementError(g, b.faction, b.type, island, tx, tz, b.id);
  if (err) return err;
  if (!pay(g.s.factions[b.faction]!, relocateCost(b))) return 'Not enough gold';
  Object.assign(b, { island, tx, tz, rot });
  g.layout++;
  return null;
}
export const repairCost = (b: Building): Cost => scaleCost(BUILDINGS[b.type]!.cost, 0.5 * (1 - b.hp / maxHp(b)));
export function repair(g: Game, b: Building): string | null {
  if (b.hp >= maxHp(b)) return 'No damage';
  if (!pay(g.s.factions[b.faction]!, repairCost(b))) return 'Not enough resources';
  b.hp = maxHp(b);
  return null;
}

export function tickConstruction(g: Game, dt: number): void {
  for (const b of g.s.buildings) {
    const f = g.s.factions[b.faction]!;
    if (b.progress < 1) {
      const time = b.upgrading ? upgradeTime(b) : BUILDINGS[b.type]!.time;
      b.progress = Math.min(1, b.progress + (dt * (1 + mod(f, 'buildSpeed'))) / Math.max(0.1, time));
      if (b.progress >= 1) {
        if (b.upgrading) { b.level++; b.upgrading = false; b.hp = maxHp(b); }
        const [x, y, z] = g.buildingPos(b);
        g.events.push({ type: 'built', x, y, z, mine: b.faction === 0 });
        if (b.faction === 0) g.notify(`${BUILDINGS[b.type]!.name} ready (level ${b.level})`, 'good');
      }
    } else if (b.hp < maxHp(b) && g.s.time - b.hitAt > 15 && f.res.gold > 0) {
      const heal = Math.min(maxHp(b) - b.hp, maxHp(b) * 0.01 * dt);
      b.hp += heal;
      f.res.gold = Math.max(0, f.res.gold - heal * 0.15);
    }
  }
}
