import type { Faction, Island, Unit } from '../core/types';
import type { Game } from '../world/world';
import { BUILDINGS, TECHS, UNITS } from '../data';
import { construct, placementError, upgrade, upgradeBlocker, buildBlocker } from '../buildings/construction';
import { train, trainBlocker } from '../military/production';
import { commandAttack, commandMove, setOrder } from '../military/orders';
import { load, unload, LOAD_RANGE } from '../military/transport';
import { availableTech, startResearch } from '../research/research';
import { seaGrid, nearestOpen } from '../naval/pathfinding';
import { GRID, HALF } from '../terrain/generate';
import { dist } from '../utils/math';
import { rng } from '../utils/rng';

/** Desired number of each building per island, roughly in construction order. */
const PLAN: [string, number][] = [
  ['farm', 2], ['lumber', 1], ['mine', 1], ['power', 1], ['house', 3], ['base', 1], ['market', 1], ['research', 1],
  ['turret', 2], ['oilwell', 1], ['port', 1], ['farm', 3], ['factory', 1], ['warehouse', 1], ['power', 2],
  ['shipyard', 1], ['airport', 1], ['residential', 1], ['mine', 2], ['lumber', 2], ['turret', 4], ['oilwell', 2], ['bunker', 1],
];

function tryBuild(g: Game, f: Faction, type: string, island: number, random: () => number): boolean {
  if (buildBlocker(g, f.id, type)) return false;
  const coast = BUILDINGS[type]!.rule === 'coast';
  const spots: [number, number, number][] = [];
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const d = Math.hypot(x - GRID / 2, z - GRID / 2);
      spots.push([(coast ? -d : d) + random() * 7, x, z]);
    }
  }
  spots.sort((a, b) => a[0] - b[0]);
  for (const [, x, z] of spots) {
    if (!placementError(g, f.id, type, island, x, z)) return construct(g, f.id, type, island, x, z, Math.floor(random() * 4)) === null;
  }
  return false;
}

function develop(g: Game, f: Faction, random: () => number): void {
  const islands = g.s.islands.filter((i) => i.owner === f.id);
  const mine = g.s.buildings.filter((b) => b.faction === f.id);
  const busy = mine.filter((b) => b.progress < 1).length;
  const count = (island: number, type: string) => mine.filter((b) => b.island === island && b.type === type).length;
  // surplus gold is traded for whatever construction is short of
  for (const key of ['wood', 'stone', 'steel'] as const) {
    if (f.res[key] < 120 && f.res.gold > 900) { f.res.gold -= 120; f.res[key] += 60; }
  }
  if (busy < 2) {
    let built = false;
    // urgent needs come first
    const home = islands[Math.floor(random() * islands.length)]!;
    if (f.energy.demand > f.energy.supply) built = tryBuild(g, f, 'power', home.id, random);
    else if (f.pop > f.housing - 4 && count(home.id, 'house') < 7) built = tryBuild(g, f, 'house', home.id, random);
    else if (f.res.food < 80 && count(home.id, 'farm') < 6) built = tryBuild(g, f, 'farm', home.id, random);
    else if (f.res.wood < 120 && count(home.id, 'lumber') < 5) built = tryBuild(g, f, 'lumber', home.id, random);
    if (!built) {
      outer: for (const isl of islands) {
        const seen: Record<string, number> = {};
        for (const [type, want] of PLAN) {
          if (isl !== islands[0] && !['farm', 'house', 'turret', 'power', 'lumber', 'mine'].includes(type)) continue;
          const have = seen[type] ??= mine.filter((b) => b.island === isl.id && b.type === type).length;
          if (have < want && tryBuild(g, f, type, isl.id, random)) break outer;
        }
      }
    }
  }
  if (random() < 0.25) {
    const options = mine.filter((b) => !upgradeBlocker(g, b) && b.type !== 'road');
    const pick = options[Math.floor(random() * options.length)];
    if (pick && f.res.gold > 500) upgrade(g, pick);
  }
  if (!f.researching) {
    const next = availableTech(f).sort((a, b) => TECHS[a.id]!.cost.research! - TECHS[b.id]!.cost.research!)[0];
    if (next) startResearch(g, f.id, next.id);
  }
}

function recruit(g: Game, f: Faction, random: () => number): void {
  const cap = Math.min(30, 4 + Math.floor(g.s.time / (g.s.difficulty === 'hard' ? 50 : 80)));
  const mine = g.s.units.filter((u) => u.faction === f.id);
  if (mine.length >= cap) return;
  const count = (t: string) => mine.filter((u) => u.type === t).length;
  for (const b of g.s.buildings.filter((x) => x.faction === f.id && !x.queue.length)) {
    let wanted = Object.values(UNITS).filter((u) => u.building === b.type && !trainBlocker(g, b, u.id)).map((u) => u.id);
    wanted = wanted.filter((t) => !(t === 'transport' || t === 'airlift') || count(t) < 1)
      .filter((t) => t !== 'carrier' || count(t) < 1);
    if (!wanted.length) continue;
    const pick = wanted.includes('transport') ? 'transport' : wanted[Math.floor(random() * wanted.length)]!;
    train(g, b, pick);
  }
}

/** A point on open water just off the side of an island that faces `from`. */
export function anchorage(g: Game, isl: Island, fx: number, fz: number): [number, number] {
  const a = Math.atan2(fz - isl.cz, fx - isl.cx), sea = seaGrid(g);
  for (let r = 14; r <= HALF + 12; r += 2) {
    const x = isl.cx + Math.cos(a) * r, z = isl.cz + Math.sin(a) * r;
    if (g.heightAt(x, z) < -0.6) {
      const c = nearestOpen(sea, Math.floor((x - sea.ox) / sea.cell), Math.floor((z - sea.oz) / sea.cell));
      return [sea.ox + ((c % sea.size) + 0.5) * sea.cell, sea.oz + (Math.floor(c / sea.size) + 0.5) * sea.cell];
    }
  }
  return [isl.cx + HALF, isl.cz];
}

function command(g: Game, f: Faction): void {
  const home = g.s.islands.find((i) => i.owner === f.id);
  if (!home) return;
  const mine = g.s.units.filter((u) => u.faction === f.id);
  const idle = mine.filter((u) => u.order.kind === 'idle');
  // 1. defend: anything hostile near an owned island draws every free unit
  for (const isl of g.s.islands.filter((i) => i.owner === f.id)) {
    const intruder = g.s.units.find((u) => g.hostile(f.id, u.faction) && dist(u.x, u.z, isl.cx, isl.cz) < HALF + 10 && !UNITS[u.type]!.stealth);
    if (intruder) { commandAttack(g, idle, intruder.id, intruder.x, intruder.z); return; }
  }
  const warring = f.stance === 'war';
  // 2. choose an invasion target: the player when at war, otherwise unclaimed land
  const neutral = g.s.islands.filter((i) => i.owner === -1).sort((a, b) => dist(a.cx, a.cz, home.cx, home.cz) - dist(b.cx, b.cz, home.cx, home.cz))[0];
  const enemy = g.s.islands.filter((i) => i.owner === 0).sort((a, b) => dist(a.cx, a.cz, home.cx, home.cz) - dist(b.cx, b.cz, home.cx, home.cz))[0];
  const target = warring ? enemy : g.s.time > 240 ? neutral : undefined;
  const ferry = mine.find((u) => u.type === 'transport' || u.type === 'airlift');
  if (target && ferry) invade(g, f, ferry, home, target, mine);
  // 3. strike waves from sea and air
  if (!warring || !enemy || g.s.time < f.ai.attack) return;
  const wave = idle.filter((u) => UNITS[u.type]!.domain !== 'land' && UNITS[u.type]!.attack > 5);
  if (wave.length < (g.s.difficulty === 'easy' ? 4 : 3)) return;
  const goal = g.s.buildings.find((b) => b.island === enemy.id && BUILDINGS[b.type]!.rule === 'coast' && b.faction === 0)
    ?? g.s.buildings.find((b) => b.island === enemy.id && b.faction === 0);
  if (!goal) return;
  const [x, , z] = g.buildingPos(goal);
  commandAttack(g, wave.filter((u) => UNITS[u.type]!.domain === 'air'), goal.id, x, z);
  const [ax, az] = anchorage(g, enemy, home.cx, home.cz);
  commandMove(g, wave.filter((u) => UNITS[u.type]!.domain === 'sea'), ax, az);
  f.ai.attack = g.s.time + (g.s.difficulty === 'hard' ? 80 : 140);
}

function invade(g: Game, f: Faction, ferry: Unit, home: Island, target: Island, mine: Unit[]): void {
  if (ferry.order.kind !== 'idle' && !ferry.landed) return;
  const flies = UNITS[ferry.type]!.domain === 'air';
  const need = flies ? 2 : 3;
  // troops already ashore push towards the enemy command center
  const ashore = mine.filter((u) => UNITS[u.type]!.domain === 'land' && g.islandAt(u.x, u.z)?.id === target.id && u.order.kind === 'idle');
  if (ashore.length) {
    const goal = g.s.buildings.find((b) => b.island === target.id && b.faction !== f.id && (b.type === 'hq' || BUILDINGS[b.type]!.defense));
    if (goal && g.hostile(f.id, goal.faction)) { const [x, , z] = g.buildingPos(goal); commandAttack(g, ashore, goal.id, x, z); }
  }
  if (!ferry.cargo.length) {
    const troops = mine.filter((u) => UNITS[u.type]!.domain === 'land' && g.islandAt(u.x, u.z)?.id === home.id && u.type !== 'guard');
    if (troops.length < need) return;
    const [px, pz] = anchorage(g, home, target.cx, target.cz);
    if (!flies && dist(ferry.x, ferry.z, px, pz) > 8) { setOrder(g, ferry, { kind: 'move', x: px, z: pz }); return; }
    // muster: troops march to the pick-up point before boarding
    const ready = troops.filter((u) => dist(u.x, u.z, ferry.x, ferry.z) <= LOAD_RANGE);
    if (ready.length >= need) load(g, ferry);
    else commandMove(g, troops.filter((u) => u.order.kind === 'idle'), ferry.x, ferry.z);
    return;
  }
  const [x, z] = flies ? [target.cx + 12, target.cz + 12] : anchorage(g, target, home.cx, home.cz);
  if (dist(ferry.x, ferry.z, x, z) < 8) unload(g, ferry);
  else setOrder(g, ferry, { kind: 'move', x, z });
}

export function tickAi(g: Game, dt: number): void {
  for (const f of g.s.factions) {
    if (!f.id || !f.alive) continue;
    f.ai.think -= dt;
    if (f.ai.think > 0) continue;
    f.ai.think = g.s.difficulty === 'easy' ? 6 : g.s.difficulty === 'hard' ? 2.5 : 4;
    const random = rng(g.s.seed + f.id * 1000 + Math.floor(g.s.time * 10));
    develop(g, f, random);
    recruit(g, f, random);
    command(g, f);
  }
}
