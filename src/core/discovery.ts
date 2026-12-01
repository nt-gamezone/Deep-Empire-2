import type { Unit } from './types';
import type { Game } from '../world/world';
import { UNITS } from '../data';
import { HALF } from '../terrain/generate';
import { dist } from '../utils/math';
import { detectable } from '../combat/combat';

/** Reveals islands that come within sight of the player's or an ally's forces. */
export function discover(g: Game): void {
  for (const isl of g.s.islands) {
    if (isl.discovered) continue;
    const friend = (f: number) => f === 0 || g.s.factions[f]?.stance === 'ally';
    const seen = friend(isl.owner)
      || g.s.units.some((u) => friend(u.faction) && dist(u.x, u.z, isl.cx, isl.cz) < HALF + UNITS[u.type]!.sight);
    if (seen) { isl.discovered = true; if (g.s.time > 0) g.notify(`Island discovered: ${isl.name}`, 'info'); }
  }
}

/** Whether the player can currently see an enemy unit. */
export function visible(g: Game, u: Unit): boolean {
  if (u.faction === 0 || g.s.factions[u.faction]!.stance === 'ally') return true;
  if (!detectable(g, u, 0)) return false;
  if (g.s.units.some((o) => o.faction === 0 && dist(o.x, o.z, u.x, u.z) < UNITS[o.type]!.sight + 8)) return true;
  return g.s.buildings.some((b) => {
    if (b.faction !== 0) return false;
    const [x, , z] = g.buildingPos(b);
    return dist(x, z, u.x, u.z) < 45;
  });
}
