import type { Faction } from '../core/types';
import type { Game } from '../world/world';
import { TECHS, TECH_LIST } from '../data';
import { canAfford, pay } from '../economy/resources';

/** Sum of a research modifier across everything the faction has completed. */
export function mod(f: Faction, key: string): number {
  let total = 0;
  for (const id of f.tech) total += TECHS[id]?.mods[key] ?? 0;
  return total;
}
export const unlocked = (f: Faction, requires?: string): boolean => !requires || f.tech.includes(requires);

export function researchBlocker(f: Faction, id: string): string | null {
  const t = TECHS[id];
  if (!t) return 'Unknown technology';
  if (f.tech.includes(id)) return 'Completed';
  if (f.researching) return 'Another project is running';
  const missing = t.requires.filter((r) => !f.tech.includes(r));
  if (missing.length) return 'Requires ' + missing.map((r) => TECHS[r]!.name).join(', ');
  if (!canAfford(f, t.cost)) return 'Not enough research points or gold';
  return null;
}
export function startResearch(g: Game, faction: number, id: string): string | null {
  const f = g.s.factions[faction]!;
  const blocker = researchBlocker(f, id);
  if (blocker) return blocker;
  pay(f, TECHS[id]!.cost);
  f.researching = { id, left: TECHS[id]!.time };
  return null;
}
export function tickResearch(g: Game, dt: number): void {
  for (const f of g.s.factions) {
    const r = f.researching;
    if (!r || !f.alive) continue;
    // research needs a working Research Center to run at full speed
    const lab = g.s.buildings.some((b) => b.faction === f.id && b.type === 'research' && b.progress >= 1);
    r.left -= dt * (lab ? 1 : 0.4);
    if (r.left <= 0) {
      f.tech.push(r.id);
      f.researching = null;
      if (f.id === 0) g.notify(`Research complete: ${TECHS[r.id]!.name}`, 'good');
    }
  }
}
export const availableTech = (f: Faction) => TECH_LIST.filter((t) => !f.tech.includes(t.id) && t.requires.every((r) => f.tech.includes(r)));
