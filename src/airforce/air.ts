import type { Unit } from '../core/types';
import type { Game } from '../world/world';
import { UNITS } from '../data';
import { dist } from '../utils/math';
import { maxFuel } from '../military/production';
import { mod } from '../research/research';

export interface Airfield { id: number; x: number; z: number }
const CARRIER_CAPACITY = 5;
export const airportCapacity = (level: number): number => 3 + level * 2;

function fieldsFor(g: Game, u: Unit): Airfield[] {
  const used = new Map<number, number>();
  for (const o of g.s.units) if (o !== u && o.fuel > 0 && UNITS[o.type]!.domain === 'air') used.set(o.home, (used.get(o.home) ?? 0) + 1);
  const fields: Airfield[] = [];
  for (const b of g.s.buildings) {
    if (b.faction !== u.faction || b.type !== 'airport' || (b.progress < 1 && !b.upgrading)) continue;
    if (b.id !== u.home && (used.get(b.id) ?? 0) >= airportCapacity(b.level)) continue;
    const [x, , z] = g.buildingPos(b);
    fields.push({ id: b.id, x, z });
  }
  // only fighters and recon aircraft can operate from a carrier deck
  if (u.type === 'fighter' || u.type === 'scout') {
    for (const c of g.s.units) {
      if (c.faction !== u.faction || !UNITS[c.type]!.airbase) continue;
      if (c.id !== u.home && (used.get(c.id) ?? 0) >= CARRIER_CAPACITY) continue;
      fields.push({ id: c.id, x: c.x, z: c.z });
    }
  }
  return fields;
}
/** The assigned airfield if it still exists, otherwise the nearest one with room. */
export function airfield(g: Game, u: Unit): Airfield | null {
  const fields = fieldsFor(g, u);
  const home = fields.find((f) => f.id === u.home);
  if (home) return home;
  fields.sort((a, b) => dist(a.x, a.z, u.x, u.z) - dist(b.x, b.z, u.x, u.z));
  if (fields[0]) u.home = fields[0].id;
  return fields[0] ?? null;
}
export function returnToBase(u: Unit): void {
  if (u.order.kind === 'return') return;
  if (u.order.kind !== 'idle') u.resume = { ...u.order };
  u.order = { kind: 'return', x: u.x, z: u.z };
}

/** Fuel use, automatic return, landing, rearming and maintenance. */
export function tickAir(g: Game, u: Unit, dt: number): void {
  const d = UNITS[u.type]!, f = g.s.factions[u.faction]!;
  const full = maxFuel(g, u);
  if (u.landed) {
    const field = airfield(g, u);
    if (!field) { u.landed = false; return; }
    u.x = field.x; u.z = field.z;
    const supplied = f.res.oil > 0;
    u.fuel = Math.min(full, u.fuel + full * dt * (supplied ? 0.2 : 0.05));
    u.ammo = Math.min(d.ammo ?? 0, u.ammo + (d.ammo ?? 0) * dt * 0.2);
    u.hp = Math.min(d.hp, u.hp + d.hp * 0.04 * dt * (1 + mod(f, 'repair')));
    // resume the interrupted mission once fully ready
    if (u.resume && u.fuel >= full && u.ammo >= (d.ammo ?? 0) && u.hp > d.hp * 0.8) {
      u.order = u.resume; u.resume = null; u.landed = false; u.path = [[u.order.x, u.order.z]];
    }
    return;
  }
  u.fuel = Math.max(0, u.fuel - dt);
  const field = airfield(g, u);
  if (field && u.order.kind !== 'return') {
    const needed = dist(u.x, u.z, field.x, field.z) / d.speed + 8;
    const dry = (d.ammo ?? 0) > 0 && u.ammo < 1;
    if (u.fuel < needed || dry) {
      returnToBase(u);
      if (u.faction === 0) g.notify(`${d.name} returning to ${dry ? 'rearm' : 'refuel'}`);
    } else if (u.order.kind === 'idle') returnToBase(u);
  }
  if (u.order.kind === 'return') {
    if (field) {
      u.path = [[field.x, field.z]];
      if (dist(u.x, u.z, field.x, field.z) < 1.5) { u.landed = true; u.path = []; u.order = { kind: 'idle', x: u.x, z: u.z }; }
    } else u.order = { kind: 'idle', x: u.x, z: u.z };
  }
  if (u.fuel <= 0) u.hp -= d.hp * 0.03 * dt;
}
