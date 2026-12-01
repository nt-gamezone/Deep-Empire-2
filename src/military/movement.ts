import type { Unit } from '../core/types';
import type { Game } from '../world/world';
import { UNITS } from '../data';
import { clamp, dist } from '../utils/math';
import { acquire, detectable, fireUnit, resolveTarget } from '../combat/combat';
import { route } from './orders';
import { tickAir } from '../airforce/air';
import { mod } from '../research/research';

function advance(g: Game, u: Unit, dt: number): void {
  const d = UNITS[u.type]!, f = g.s.factions[u.faction]!;
  let budget = d.speed * dt;
  if (d.domain !== 'air' && d.upkeep.oil && f.res.oil <= 0) budget *= 0.5;
  while (budget > 0 && u.path.length) {
    const [x, z] = u.path[0]!;
    const left = dist(u.x, u.z, x, z);
    if (left > 0.001) u.heading = Math.atan2(x - u.x, z - u.z);
    if (left <= budget) { u.x = x; u.z = z; budget -= left; u.path.shift(); }
    else { u.x += ((x - u.x) / left) * budget; u.z += ((z - u.z) / left) * budget; budget = 0; }
  }
}

/** Repairs units idling next to the matching friendly facility. */
function repairNearBase(g: Game, u: Unit, dt: number): void {
  const d = UNITS[u.type]!, f = g.s.factions[u.faction]!;
  if (u.hp >= d.hp || f.res.gold <= 0 || d.domain === 'air') return;
  const types = d.domain === 'sea' ? ['port', 'shipyard'] : ['base', 'hq'];
  const near = g.s.buildings.some((b) => {
    if (b.faction !== u.faction || !types.includes(b.type) || b.progress < 1) return false;
    const [x, , z] = g.buildingPos(b);
    return dist(x, z, u.x, u.z) < 16;
  });
  if (!near) return;
  const heal = Math.min(d.hp - u.hp, d.hp * 0.04 * dt * (1 + mod(f, 'repair')));
  u.hp += heal;
  f.res.gold = Math.max(0, f.res.gold - heal * 0.08);
}

export function tickUnits(g: Game, dt: number): void {
  for (const u of g.s.units) {
    if (u.hp <= 0) continue;
    const d = UNITS[u.type]!;
    u.cooldown -= dt;
    if (d.domain === 'air') {
      tickAir(g, u, dt);
      if (u.landed) continue;
    }
    const order = u.order;
    if (order.kind === 'attack') {
      const t = resolveTarget(g, order.target!);
      if (!t || !g.hostile(u.faction, (t.unit ?? t.building)!.faction) || (t.unit && !detectable(g, t.unit, u.faction))) {
        u.order = { kind: 'idle', x: u.x, z: u.z }; u.path = [];
      } else {
        const gap = dist(u.x, u.z, t.x, t.z) - t.reach;
        if (gap <= d.range) {
          u.path = [];
          u.heading = Math.atan2(t.x - u.x, t.z - u.z);
          if (u.cooldown <= 0) fireUnit(g, u, t);
        } else {
          // re-plan occasionally while chasing
          u.chase -= dt;
          if (u.chase <= 0 || !u.path.length) {
            u.chase = 1.5;
            if (!route(g, u, t.x, t.z)) { u.order = { kind: 'idle', x: u.x, z: u.z }; }
          }
          advance(g, u, dt);
          // ground and sea units stop when no further approach is possible
          if (!u.path.length && d.domain !== 'air' && dist(u.x, u.z, t.x, t.z) - t.reach > d.range) {
            u.order = { kind: 'idle', x: u.x, z: u.z };
            if (u.faction === 0) g.notify(`${d.name} cannot get in range`);
          }
        }
      }
    } else {
      // units on the move fire at anything in range without stopping
      if (u.cooldown <= 0 && d.attack > 0 && order.kind !== 'return') {
        const t = acquire(g, u.faction, u.x, u.z, order.kind === 'idle' ? d.range * 1.25 : d.range, d.vs);
        if (t) {
          if (dist(u.x, u.z, t.x, t.z) - t.reach <= d.range) fireUnit(g, u, t);
          else if (order.kind === 'idle' && t.unit && route(g, u, t.x, t.z)) u.path = u.path.slice(0, 2);
        } else u.cooldown = 0.35;
      }
      advance(g, u, dt);
      if (!u.path.length) {
        if (order.kind === 'move') {
          u.order = { kind: 'idle', x: u.x, z: u.z };
        } else if (order.kind === 'patrol') {
          const back = { x: order.ox ?? u.x, z: order.oz ?? u.z };
          u.order = { kind: 'patrol', x: back.x, z: back.z, ox: order.x, oz: order.z };
          route(g, u, back.x, back.z);
        }
      }
    }
    u.x = clamp(u.x, -179, 179); u.z = clamp(u.z, -179, 179);
    repairNearBase(g, u, dt);
  }
}
