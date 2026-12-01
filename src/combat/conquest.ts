import type { Game } from '../world/world';
import { BUILDINGS, UNITS } from '../data';
import { addBuilding, placementError } from '../buildings/construction';
import { GRID } from '../terrain/generate';

export const CAPTURE_TIME = 10;

/** Places a free Command Center on the free spot closest to the island centre. */
export function raiseHq(g: Game, faction: number, island: number): boolean {
  const spots: [number, number, number][] = [];
  for (let z = 0; z < GRID - 1; z++) for (let x = 0; x < GRID - 1; x++) spots.push([Math.hypot(x - 15, z - 15), x, z]);
  spots.sort((a, b) => a[0] - b[0]);
  for (const [, x, z] of spots) {
    if (!placementError(g, faction, 'hq', island, x, z)) { addBuilding(g, faction, 'hq', island, x, z, 0, true); return true; }
  }
  return false;
}

/**
 * An island falls once its Command Center and defenses are gone and only one
 * other side has ground troops on it for CAPTURE_TIME seconds.
 */
export function tickConquest(g: Game, dt: number): void {
  for (const isl of g.s.islands) {
    const here = g.s.buildings.filter((b) => b.island === isl.id);
    if (isl.owner >= 0 && !here.length) {
      if (isl.owner === 0) g.notify(`${isl.name} has been razed`, 'bad');
      isl.owner = -1;
    }
    const sides = new Set(g.s.units.filter((u) => UNITS[u.type]!.domain === 'land' && g.islandAt(u.x, u.z)?.id === isl.id).map((u) => u.faction));
    const defended = here.some((b) => b.faction === isl.owner && (b.type === 'hq' || BUILDINGS[b.type]!.defense));
    const invaders = [...sides].filter((f) => f !== isl.owner);
    const captor = invaders[0];
    const valid = captor !== undefined && invaders.length === 1 && !sides.has(isl.owner) && !defended
      && (isl.owner < 0 || g.hostile(captor, isl.owner));
    if (!valid) { isl.capture = Math.max(0, isl.capture - dt * 2); continue; }
    if (isl.captor !== captor) { isl.captor = captor; isl.capture = 0; if (isl.owner === 0) g.notify(`${isl.name} is being captured!`, 'bad'); }
    isl.capture += dt;
    if (isl.capture < CAPTURE_TIME) continue;
    const old = isl.owner;
    isl.owner = captor; isl.capture = 0;
    for (const b of here) { b.faction = captor; b.queue = []; }
    g.layout++;
    if (!here.some((b) => b.type === 'hq')) raiseHq(g, captor, isl.id);
    g.events.push({ type: 'captured', island: isl.id });
    if (captor === 0) { isl.discovered = true; g.notify(`${isl.name} is now yours!`, 'good'); }
    else if (old === 0) g.notify(`${isl.name} was captured by ${g.s.factions[captor]!.name}`, 'bad');
  }
}

export function tickOutcome(g: Game): void {
  const s = g.s;
  for (const f of s.factions) {
    if (!f.alive || s.islands.some((i) => i.owner === f.id)) continue;
    f.alive = false;
    s.units = s.units.filter((u) => u.faction !== f.id);
    if (f.id) g.notify(`${f.name} has been eliminated`, 'good');
  }
  if (s.result) return;
  const rivals = s.factions.filter((f) => f.id && f.alive);
  const mine = s.islands.filter((i) => i.owner === 0).length;
  if (!s.factions[0]!.alive) s.result = 'defeat';
  else if (!rivals.length || (mine >= 3 && rivals.every((f) => f.stance === 'ally'))) s.result = 'victory';
  if (s.result) g.events.push({ type: 'result', result: s.result });
}
