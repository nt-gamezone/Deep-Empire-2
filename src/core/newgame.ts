import type { Difficulty, Faction, GameState } from './types';
import { Game } from '../world/world';
import { emptyRes } from '../economy/resources';
import { addBuilding, placementError } from '../buildings/construction';
import { raiseHq } from '../combat/conquest';
import { updateCapacity } from '../economy/economy';
import { makeUnit, spawnPoint } from '../military/production';
import { discover } from './discovery';
import { GRID } from '../terrain/generate';

const EMPIRES: [string, [number, number, number]][] = [
  ['Your Empire', [0.16, 0.55, 0.95]], ['Crimson Pact', [0.86, 0.18, 0.16]],
  ['Jade Dominion', [0.12, 0.68, 0.36]], ['Violet League', [0.62, 0.3, 0.82]],
];
const ISLANDS: [string, number, number, number][] = [
  ['Haven', -5, 10, 0], ['Ember Reach', 115, -45, 1], ['Jade Atoll', -112, -88, 2],
  ['Violet Spire', -45, 122, 3], ['Gull Rock', 92, 78, -1], ['Mist Cay', 20, -105, -1],
];

function faction(id: number): Faction {
  const [name, color] = EMPIRES[id]!;
  return {
    id, name, color, res: { ...emptyRes(), gold: 900, wood: 500, stone: 320, steel: 60, food: 350, oil: 80, research: id ? 20 : 15 },
    pop: 18, tech: [], researching: null, relation: id ? 0 : 100, stance: id ? 'peace' : 'ally', since: 0,
    flow: { prod: emptyRes(), cons: emptyRes() }, energy: { supply: 0, demand: 0 }, housing: 0, storage: 1200,
    shortages: [], alive: true, ai: { think: id * 1.3, attack: 0, target: 0 },
  };
}

export function newGame(difficulty: Difficulty = 'normal', seed = Math.floor(Math.random() * 1e9)): Game {
  const state: GameState = {
    seed, time: 0, difficulty, factions: EMPIRES.map((_, i) => faction(i)),
    islands: ISLANDS.map(([name, cx, cz, owner], id) => ({
      id, name, owner, cx, cz, seed: (seed + id * 7919) % 2147483647, discovered: id === 0, capture: 0, captor: -1,
    })),
    buildings: [], units: [], missions: [], nextId: 1,
    stats: { trained: { land: 0, sea: 0, air: 0 }, kills: 0, losses: 0 }, result: null,
  };
  const g = new Game(state);
  for (const isl of state.islands) {
    if (isl.owner < 0) continue;
    const f = isl.owner;
    raiseHq(g, f, isl.id);
    const starter = f === 0 ? ['house', 'house', 'farm'] : ['house', 'house', 'farm', 'power', 'base', 'turret', 'lumber'];
    for (const type of starter) {
      const spots: [number, number, number][] = [];
      for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) spots.push([Math.hypot(x - 13, z - 18), x, z]);
      spots.sort((a, b) => a[0] - b[0]);
      // leave a one tile gap around the command center for streets
      const spot = spots.find(([, x, z]) => !placementError(g, f, type, isl.id, x, z) && Math.hypot(x - 15, z - 15) > 3.5);
      if (spot) addBuilding(g, f, type, isl.id, spot[1], spot[2], 0, true);
    }
    const hq = g.s.buildings.find((b) => b.island === isl.id && b.type === 'hq')!;
    for (const type of f === 0 ? ['infantry', 'infantry', 'recon'] : ['infantry', 'infantry', 'guard']) {
      const [x, z] = spawnPoint(g, hq, type);
      makeUnit(g, f, type, x, z);
    }
    updateCapacity(g, state.factions[f]!);
  }
  discover(g);
  return g;
}
