import { newGame } from '../src/core/newgame';
import { step } from '../src/core/sim';
import { BUILDINGS } from '../src/data';
import { addBuilding, placementError } from '../src/buildings/construction';
import { updateCapacity } from '../src/economy/economy';
import type { Game } from '../src/world/world';
import { GRID } from '../src/terrain/generate';

export const fresh = (seed = 12345) => newGame('normal', seed);
export function run(g: Game, seconds: number): void { for (let i = 0; i < seconds * 10; i++) step(g); }
export function rich(g: Game, faction = 0): void {
  const f = g.s.factions[faction]!;
  for (const k of Object.keys(f.res) as (keyof typeof f.res)[]) f.res[k] = 99999;
}
export function findSpot(g: Game, type: string, island = 0, faction = 0): [number, number] {
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) if (!placementError(g, faction, type, island, x, z)) return [x, z];
  throw new Error(`no spot for ${BUILDINGS[type]!.name}`);
}
/** Places a finished building without paying for it. */
export function place(g: Game, type: string, island = 0, faction = 0) {
  const [x, z] = findSpot(g, type, island, faction);
  const b = addBuilding(g, faction, type, island, x, z, 0, true);
  updateCapacity(g, g.s.factions[faction]!);
  return b;
}
/** Keeps rival empires passive so a test can observe one system in isolation. */
export function calm(g: Game): void {
  for (const f of g.s.factions) if (f.id) f.ai.think = 1e9;
}
