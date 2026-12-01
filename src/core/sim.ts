import type { Game } from '../world/world';
import { economyTick } from '../economy/economy';
import { tickConstruction } from '../buildings/construction';
import { tickProduction } from '../military/production';
import { tickResearch } from '../research/research';
import { tickUnits } from '../military/movement';
import { tickDefenses, reap } from '../combat/combat';
import { tickConquest, tickOutcome } from '../combat/conquest';
import { tickAi } from '../ai/ai';
import { tickDiplomacy } from '../ai/diplomacy';
import { tickMissions } from '../missions/missions';
import { discover } from './discovery';

export const STEP = 0.1;

/** Advances the whole simulation by one fixed step. Pure game logic, no browser APIs. */
export function step(g: Game, dt = STEP): void {
  if (g.s.result) return;
  g.s.time += dt;
  tickConstruction(g, dt);
  tickProduction(g, dt);
  tickResearch(g, dt);
  tickUnits(g, dt);
  tickDefenses(g, dt);
  reap(g);
  g.economyClock += dt;
  if (g.economyClock >= 1 - 1e-6) {
    const span = g.economyClock;
    g.economyClock = 0;
    for (const f of g.s.factions) if (f.alive) economyTick(g, f, span);
    tickAi(g, span);
    tickDiplomacy(g, span);
    tickConquest(g, span);
    discover(g);
    tickMissions(g);
    tickOutcome(g);
  }
}
