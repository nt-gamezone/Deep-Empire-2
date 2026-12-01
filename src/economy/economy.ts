import { RES_KEYS, type Building, type Faction } from '../core/types';
import type { Game } from '../world/world';
import { BUILDINGS, UNITS } from '../data';
import { mod } from '../research/research';
import { emptyRes, storageLimit } from './resources';
import { GRID } from '../terrain/generate';

export const levelFactor = (level: number): number => 1 + 0.65 * (level - 1);
export const AI_INCOME = { easy: 0.8, normal: 1.05, hard: 1.4 } as const;

export function roadBonus(g: Game, b: Building): boolean {
  const n = BUILDINGS[b.type]!.size;
  const occ = g.occupancy(b.island);
  for (let i = -1; i <= n; i++) {
    for (const [x, z] of [[b.tx + i, b.tz - 1], [b.tx + i, b.tz + n], [b.tx - 1, b.tz + i], [b.tx + n, b.tz + i]] as const) {
      if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
      const id = occ[z * GRID + x]!;
      if (id && g.building(id)?.type === 'road') return true;
    }
  }
  return false;
}

/** Recomputes capacity figures without moving any resources. */
export function updateCapacity(g: Game, f: Faction): void {
  let supply = 0, demand = 0, housing = 0, storage = 400;
  for (const b of g.s.buildings) {
    if (b.faction !== f.id || (b.progress < 1 && !b.upgrading)) continue;
    const d = BUILDINGS[b.type]!, k = levelFactor(b.level);
    if (d.energy > 0) supply += d.energy * k; else demand += -d.energy * k;
    housing += d.housing * k;
    storage += d.storage * k;
  }
  f.energy = { supply: Math.round(supply), demand: Math.round(demand) };
  f.housing = Math.round(housing);
  f.storage = Math.round(storage * (1 + mod(f, 'storage')));
}

/** Advances one faction's economy by `dt` seconds. */
export function economyTick(g: Game, f: Faction, dt: number): void {
  updateCapacity(g, f);
  const prod = emptyRes(), cons = emptyRes();
  const mine = g.s.buildings.filter((b) => b.faction === f.id && (b.progress >= 1 || b.upgrading));
  const power = f.energy.demand > 0 ? Math.min(1, f.energy.supply / f.energy.demand) : 1;
  const jobs = mine.reduce((n, b) => n + BUILDINGS[b.type]!.workers * levelFactor(b.level), 0);
  const labor = jobs > 0 ? Math.min(1, f.pop / jobs) : 1;
  const income = f.id === 0 ? 1 : AI_INCOME[g.s.difficulty];
  const short = new Set<string>();
  if (power < 0.999) short.add('energy');
  if (labor < 0.999) short.add('workers');

  const apply = (key: (typeof RES_KEYS)[number], amount: number) => {
    if (amount >= 0) {
      prod[key] += amount;
      const cap = storageLimit(f, key);
      if (f.res[key] < cap) f.res[key] = Math.min(cap, f.res[key] + amount * dt);
    } else {
      cons[key] -= amount;
      const next = f.res[key] + amount * dt;
      if (next < 0) short.add(key);
      f.res[key] = Math.max(0, next);
    }
  };

  for (const b of mine) {
    const d = BUILDINGS[b.type]!, k = levelFactor(b.level);
    let eff = (d.energy < 0 ? 0.25 + 0.75 * power : 1) * (d.workers > 0 ? labor : 1);
    if (b.type !== 'road' && roadBonus(g, b)) eff *= 1.12;
    // buildings that convert inputs can only run as fast as their stock allows
    for (const key of RES_KEYS) {
      const need = (d.consumes[key] ?? 0) * k * eff * dt;
      if (need > f.res[key]) { eff *= f.res[key] / need; short.add(key); }
    }
    for (const key of RES_KEYS) {
      const use = d.consumes[key] ?? 0;
      if (use) apply(key, -use * k * eff);
      const out = d.produces[key] ?? 0;
      if (out) apply(key, out * k * eff * income * (1 + mod(f, 'production') + (key === 'food' ? mod(f, 'food') : 0)));
    }
    if (d.upkeep) apply('gold', -d.upkeep * k);
  }

  const upkeep = 1 + mod(f, 'upkeep');
  const count = (units: typeof g.s.units) => {
    for (const u of units) {
      if (u.faction !== f.id) continue;
      for (const key of RES_KEYS) {
        const use = UNITS[u.type]!.upkeep[key] ?? 0;
        if (use) apply(key, -use * upkeep);
      }
      for (const c of u.cargo) apply('gold', -(UNITS[c.type]!.upkeep.gold ?? 0) * upkeep);
    }
  };
  count(g.s.units);

  apply('gold', f.pop * 0.09 * income);
  apply('food', -f.pop * 0.045);

  if (f.res.food <= 0.01) { short.add('food'); f.pop = Math.max(5, f.pop - 0.5 * dt); }
  else if (f.pop < f.housing) f.pop = Math.min(f.housing, f.pop + (0.25 + f.housing * 0.004) * dt);
  if (f.pop > f.housing) f.pop = Math.max(f.housing, f.pop - 0.6 * dt);

  f.flow = { prod, cons };
  f.shortages = [...short];
}
