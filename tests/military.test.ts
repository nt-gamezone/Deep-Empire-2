import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calm, fresh, place, rich, run } from './helpers';
import { makeUnit, train, trainBlocker, spawnPoint } from '../src/military/production';
import { commandAttack, commandMove, setOrder } from '../src/military/orders';
import { load, unload } from '../src/military/transport';
import { declareWar, diplomacy } from '../src/ai/diplomacy';
import { anchorage } from '../src/ai/ai';
import { detectable } from '../src/combat/combat';
import { UNITS, UNIT_LIST, TECH_LIST } from '../src/data';
import { dist } from '../src/utils/math';

test('every unit can be trained at its facility and appears in the right domain', () => {
  const g = fresh(); calm(g); rich(g);
  g.s.factions[0]!.tech = TECH_LIST.map((t) => t.id);
  const sites: Record<string, ReturnType<typeof place>> = {};
  for (const t of ['port', 'shipyard', 'airport', 'base']) sites[t] = place(g, t);
  for (const d of UNIT_LIST) {
    const b = sites[d.building]!;
    rich(g);
    assert.equal(train(g, b, d.id), null, d.id);
    run(g, d.time + 1);
    const u = g.s.units.find((x) => x.faction === 0 && x.type === d.id && x.id >= b.id)!;
    assert.ok(u, d.id);
    if (d.domain === 'sea') assert.ok(g.heightAt(u.x, u.z) < 0, `${d.id} spawns on water`);
    if (d.domain === 'land') assert.ok(g.heightAt(u.x, u.z) > -0.5, `${d.id} spawns on land`);
  }
});

test('training enforces research and facility', () => {
  const g = fresh(); rich(g);
  const base = place(g, 'base');
  assert.equal(trainBlocker(g, base, 'tank'), 'Research required');
  assert.match(trainBlocker(g, base, 'patrol')!, /Trained at/);
});

test('ground units move on their island and cannot cross the sea', () => {
  const g = fresh(); calm(g);
  const u = g.s.units.find((x) => x.faction === 0 && x.type === 'infantry')!;
  const start: [number, number] = [u.x, u.z];
  assert.equal(commandMove(g, [u], u.x + 8, u.z + 4), 1);
  run(g, 15);
  assert.ok(dist(u.x, u.z, ...start) > 3);
  assert.equal(u.order.kind, 'idle');
  assert.equal(commandMove(g, [u], 115, -45), 0);
});

test('ships sail to another island over water only and discover it', () => {
  const g = fresh(); calm(g); rich(g);
  const port = place(g, 'port');
  const [x, z] = spawnPoint(g, port, 'patrol');
  const ship = makeUnit(g, 0, 'patrol', x, z);
  const isl = g.s.islands[1]!;
  const [ax, az] = anchorage(g, isl, ship.x, ship.z);
  assert.equal(commandMove(g, [ship], ax, az), 1);
  for (const [px, pz] of ship.path) assert.ok(g.heightAt(px, pz) < 0, 'path stays on water');
  run(g, 60);
  assert.ok(dist(ship.x, ship.z, ax, az) < 6);
  assert.ok(isl.discovered);
});

test('patrol loops between two points', () => {
  const g = fresh(); calm(g);
  const s = makeUnit(g, 0, 'patrol', 40, 10);
  commandMove(g, [s], 60, 10, 'patrol');
  run(g, 30);
  assert.equal(s.order.kind, 'patrol');
});

test('combat damages and destroys, only between enemies', () => {
  const g = fresh(); calm(g);
  const a = makeUnit(g, 0, 'destroyer', 50, 20), b = makeUnit(g, 1, 'patrol', 62, 20);
  run(g, 3);
  assert.equal(b.hp, UNITS.patrol!.hp, 'no fire during peace');
  declareWar(g, 1);
  commandAttack(g, [a], b.id, b.x, b.z);
  run(g, 20);
  assert.equal(g.unit(b.id), undefined);
  assert.ok(g.s.stats.kills >= 1);
  assert.ok(a.hp < UNITS.destroyer!.hp);
});

test('submarines hide until detected', () => {
  const g = fresh(); calm(g);
  const sub = makeUnit(g, 1, 'submarine', 60, 20);
  assert.equal(detectable(g, sub, 0), false);
  makeUnit(g, 0, 'patrol', 70, 20);
  assert.equal(detectable(g, sub, 0), true);
});

test('aircraft fly, burn fuel, return, land and rearm', () => {
  const g = fresh(); calm(g); rich(g);
  const port = place(g, 'airport');
  const [x, , z] = g.buildingPos(port);
  const jet = makeUnit(g, 0, 'fighter', x, z, port.id);
  assert.ok(jet.landed);
  setOrder(g, jet, { kind: 'move', x: 100, z: -40 });
  run(g, 4);
  assert.equal(jet.landed, false);
  assert.ok(jet.fuel < UNITS.fighter!.fuel!);
  run(g, 140);
  assert.ok(jet.landed, 'returned home');
  assert.equal(jet.fuel, UNITS.fighter!.fuel);
  assert.ok(jet.hp > 0);
});

test('transports load, carry and unload troops on another island', () => {
  const g = fresh(); calm(g); rich(g);
  const port = place(g, 'port');
  const [x, z] = spawnPoint(g, port, 'transport');
  const ferry = makeUnit(g, 0, 'transport', x, z);
  const troop = g.s.units.find((u) => u.faction === 0 && u.type === 'infantry')!;
  Object.assign(troop, { x: ferry.x, z: ferry.z - 4 });
  assert.equal(load(g, ferry), null);
  assert.ok(ferry.cargo.length > 0);
  const [ax, az] = anchorage(g, g.s.islands[1]!, ferry.x, ferry.z);
  setOrder(g, ferry, { kind: 'move', x: ax, z: az });
  run(g, 60);
  assert.equal(unload(g, ferry), null);
  assert.equal(g.islandAt(troop.x, troop.z)?.id, 1);
});

test('an invasion with real orders captures an enemy island and can win the war', () => {
  const g = fresh(); calm(g); rich(g);
  declareWar(g, 1);
  g.s.units = g.s.units.filter((u) => u.faction !== 1);
  const hq = g.s.buildings.find((b) => b.island === 1 && b.type === 'hq')!;
  const [hx, , hz] = g.buildingPos(hq);
  const force = Array.from({ length: 12 }, (_, i) => makeUnit(g, 0, 'infantry', hx - 6 + (i % 4) * 2, hz + 6 + Math.floor(i / 4) * 2));
  for (let wave = 0; wave < 30 && g.s.islands[1]!.owner !== 0; wave++) {
    const target = g.s.buildings.find((b) => b.island === 1 && b.faction === 1 && (b.type === 'turret' || b.type === 'hq'));
    if (target) { const [x, , z] = g.buildingPos(target); commandAttack(g, force.filter((u) => u.hp > 0 && u.order.kind === 'idle'), target.id, x, z); }
    rich(g);
    run(g, 5);
  }
  assert.equal(g.s.islands[1]!.owner, 0);
  assert.equal(g.s.factions[1]!.alive, false);
});

test('victory and defeat conditions', () => {
  const win = fresh(); calm(win);
  for (const i of win.s.islands) if (i.owner > 0) { i.owner = -1; }
  win.s.buildings = win.s.buildings.filter((b) => b.faction === 0); win.layout++;
  run(win, 2);
  assert.equal(win.s.result, 'victory');
  const lose = fresh(); calm(lose);
  lose.s.buildings = lose.s.buildings.filter((b) => b.faction !== 0); lose.layout++;
  run(lose, 2);
  assert.equal(lose.s.result, 'defeat');
});

test('diplomacy: gifts, alliance gating and war', () => {
  const g = fresh(); rich(g);
  assert.equal(diplomacy(g, 2, 'ally'), 'Relations must reach 50');
  for (let i = 0; i < 4; i++) diplomacy(g, 2, 'gift');
  assert.equal(diplomacy(g, 2, 'ally'), null);
  assert.equal(g.hostile(0, 2), false);
  diplomacy(g, 1, 'war');
  assert.equal(g.hostile(0, 1), true);
  assert.equal(diplomacy(g, 1, 'peace'), 'They are not ready to talk yet');
});
