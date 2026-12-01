import type { Building, Unit } from '../core/types';
import type { Game } from '../world/world';
import { BUILDINGS, UNITS } from '../data';
import { dist } from '../utils/math';
import { mod } from '../research/research';
import { levelFactor } from '../economy/economy';
import { returnToBase } from '../airforce/air';

export const altitude = (g: Game, u: Unit): number => {
  const d = UNITS[u.type]!.domain;
  if (d === 'air') return u.landed ? g.heightAt(u.x, u.z) + 0.8 : 9;
  return d === 'sea' ? 0 : Math.max(0, g.heightAt(u.x, u.z));
};
export const damage = (attack: number, mult: number, defense: number): number => attack * mult * (24 / (24 + defense));

/** Submarines stay hidden until they fire or an enemy detector comes close. */
export function detectable(g: Game, u: Unit, by: number): boolean {
  if (!UNITS[u.type]!.stealth || u.revealed > g.s.time || u.faction === by) return true;
  return g.s.units.some((o) => o.faction === by && UNITS[o.type]!.detector && dist(o.x, o.z, u.x, u.z) < UNITS[o.type]!.sight);
}

export interface Target { unit?: Unit; building?: Building; x: number; z: number; y: number; reach: number }

export function resolveTarget(g: Game, id: number): Target | null {
  const unit = g.unit(id);
  if (unit) return { unit, x: unit.x, z: unit.z, y: altitude(g, unit), reach: 0 };
  const building = g.building(id);
  if (!building) return null;
  const [x, y, z] = g.buildingPos(building);
  return { building, x, y, z, reach: BUILDINGS[building.type]!.size };
}

/** Best enemy within `radius` for a weapon with the given effectiveness table. */
export function acquire(g: Game, faction: number, x: number, z: number, radius: number, vs: { land: number; sea: number; air: number; building: number }): Target | null {
  let best: Target | null = null, score = Infinity;
  for (const u of g.s.units) {
    if (!g.hostile(faction, u.faction)) continue;
    const m = vs[UNITS[u.type]!.domain];
    const d = dist(x, z, u.x, u.z);
    if (m <= 0 || d > radius || !detectable(g, u, faction)) continue;
    const s = d / (m + 0.2);
    if (s < score) { score = s; best = { unit: u, x: u.x, z: u.z, y: altitude(g, u), reach: 0 }; }
  }
  if (best || vs.building <= 0) return best;
  for (const b of g.s.buildings) {
    if (!g.hostile(faction, b.faction) || b.type === 'road') continue;
    const [bx, by, bz] = g.buildingPos(b);
    const d = dist(x, z, bx, bz) - BUILDINGS[b.type]!.size;
    if (d > radius) continue;
    const s = d * (b.type === 'turret' || b.type === 'bunker' ? 0.4 : 1);
    if (s < score) { score = s; best = { building: b, x: bx, y: by, z: bz, reach: BUILDINGS[b.type]!.size }; }
  }
  return best;
}

export function strike(g: Game, attacker: number, from: [number, number, number], t: Target, attack: number,
  vs: { land: number; sea: number; air: number; building: number }): void {
  const heavy = attack >= 20;
  let dealt = 0;
  const victim = (t.unit ?? t.building)!.faction;
  if (t.unit) {
    const d = UNITS[t.unit.type]!;
    dealt = damage(attack, vs[d.domain], d.defense);
    t.unit.hp -= dealt;
    if (attacker === 0) g.s.factions[t.unit.faction]!.relation = Math.max(-100, g.s.factions[t.unit.faction]!.relation - 0.3);
  } else if (t.building) {
    const owner = g.s.factions[t.building.faction]!;
    dealt = damage(attack, vs.building, 12) * (1 - mod(owner, 'armor'));
    t.building.hp -= dealt;
    t.building.hitAt = g.s.time;
  }
  g.events.push({ type: 'shot', x: from[0], y: from[1] + 1, z: from[2], tx: t.x, ty: t.y + 0.8, tz: t.z, heavy, damage: dealt, mine: victim === 0 });
}

export function fireUnit(g: Game, u: Unit, t: Target): void {
  const d = UNITS[u.type]!, f = g.s.factions[u.faction]!;
  let attack = d.attack * (d.domain === 'land' ? 1 + mod(f, 'landAttack') : 1);
  if (f.shortages.includes('food') || f.shortages.includes('gold')) attack *= 0.7;
  strike(g, u.faction, [u.x, altitude(g, u), u.z], t, attack, d.vs);
  u.cooldown = d.domain === 'air' ? 1.3 : 1;
  if (d.stealth) u.revealed = g.s.time + 5;
  if (d.ammo) { u.ammo -= 1; if (u.ammo < 1) returnToBase(u); }
}

export function tickDefenses(g: Game, dt: number): void {
  for (const b of g.s.buildings) {
    const def = BUILDINGS[b.type]!.defense;
    if (!def || b.progress < 1) continue;
    b.cooldown -= dt;
    if (b.cooldown > 0) continue;
    const [x, y, z] = g.buildingPos(b);
    const vs = { land: 1, sea: b.type === 'bunker' ? 1.5 : 0.9, air: b.type === 'bunker' ? 0 : 0.9, building: 0 };
    const t = acquire(g, b.faction, x, z, def.range + b.level * 1.5, vs);
    const power = g.s.factions[b.faction]!.shortages.includes('energy') ? 0.6 : 1;
    if (t) { strike(g, b.faction, [x, y + 2, z], t, def.attack * levelFactor(b.level) * power, vs); b.cooldown = 1.2; }
    else b.cooldown = 0.4;
  }
}

/** Removes everything that reached zero health and records the outcome. */
export function reap(g: Game): void {
  for (let i = g.s.units.length - 1; i >= 0; i--) {
    const u = g.s.units[i]!;
    if (u.hp > 0) continue;
    g.s.units.splice(i, 1);
    g.events.push({ type: 'explode', x: u.x, y: altitude(g, u), z: u.z, big: u.type === 'carrier' });
    if (u.faction === 0) { g.s.stats.losses++; g.notify(`${UNITS[u.type]!.name} destroyed${u.cargo.length ? ' with all aboard' : ''}`, 'bad'); }
    else if (g.hostile(0, u.faction)) g.s.stats.kills++;
  }
  for (let i = g.s.buildings.length - 1; i >= 0; i--) {
    const b = g.s.buildings[i]!;
    if (b.hp > 0) continue;
    const [x, y, z] = g.buildingPos(b);
    g.s.buildings.splice(i, 1);
    g.layout++;
    g.events.push({ type: 'explode', x, y, z, big: true });
    if (b.faction === 0) g.notify(`${BUILDINGS[b.type]!.name} destroyed`, 'bad');
    else if (g.hostile(0, b.faction)) g.s.stats.kills++;
  }
}
