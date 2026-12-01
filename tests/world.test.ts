import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calm, findSpot, fresh, place, rich, run } from './helpers';
import { construct, demolish, placementError, relocate, repair, upgrade, maxHp } from '../src/buildings/construction';
import { generateTerrain, GRID } from '../src/terrain/generate';
import { BUILDINGS, BUILDING_LIST, TECH_LIST } from '../src/data';

test('terrain is deterministic and has water, beach and land', () => {
  const a = generateTerrain(99), b = generateTerrain(99), c = generateTerrain(100);
  assert.deepEqual(a.heights, b.heights);
  assert.notDeepEqual(a.heights, c.heights);
  for (const kind of ['water', 'beach', 'grass', 'hill']) assert.ok((a.kinds as string[]).includes(kind), kind);
  assert.equal(a.kinds.length, GRID * GRID);
});

test('every building type can be placed on the home island (many seeds)', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const g = fresh(seed * 991);
    for (const d of BUILDING_LIST) if (d.id !== 'hq') assert.doesNotThrow(() => findSpot(g, d.id), `${d.id} seed ${seed}`);
  }
});

test('placement rejects water, overlap, foreign islands and out of bounds', () => {
  const g = fresh();
  const water = g.terrain[0]!.kinds.indexOf('water');
  assert.equal(placementError(g, 0, 'house', 0, water % GRID, Math.floor(water / GRID)), 'Cannot build on water');
  const hq = g.s.buildings.find((b) => b.faction === 0 && b.type === 'hq')!;
  assert.equal(placementError(g, 0, 'house', 0, hq.tx, hq.tz), 'Space is occupied');
  assert.equal(placementError(g, 0, 'house', 1, 10, 10), 'You do not control this island');
  assert.equal(placementError(g, 0, 'farm', 0, GRID - 1, 5), 'Outside the island');
});

test('construction charges resources, takes time, upgrades and refunds', () => {
  const g = fresh(); calm(g);
  const f = g.s.factions[0]!, before = f.res.gold;
  const [x, z] = findSpot(g, 'warehouse');
  assert.equal(construct(g, 0, 'warehouse', 0, x, z, 1), null);
  assert.equal(f.res.gold, before - BUILDINGS.warehouse!.cost.gold!);
  const b = g.s.buildings.at(-1)!;
  assert.ok(b.progress < 1);
  const storage = f.storage;
  run(g, BUILDINGS.warehouse!.time + 1);
  assert.equal(b.progress, 1);
  assert.ok(f.storage > storage, 'warehouse raises storage');
  rich(g);
  assert.equal(upgrade(g, b), null);
  run(g, 30);
  assert.equal(b.level, 2);
  assert.equal(upgrade(g, b), 'Research Engineering or Megaprojects');
  f.tech.push('urban', 'engineering');
  assert.equal(upgrade(g, b), null);
  b.progress = 1; b.upgrading = false;
  b.hp = 10;
  assert.equal(repair(g, b), null);
  assert.equal(b.hp, maxHp(b));
  const gold = (f.res.gold = 100);
  assert.equal(demolish(g, b), null);
  assert.ok(f.res.gold > gold);
  assert.equal(g.building(b.id), undefined);
});

test('relocation moves a building and charges gold; command centre cannot be removed', () => {
  const g = fresh(); calm(g);
  const b = place(g, 'warehouse');
  const [x, z] = findSpot(g, 'warehouse');
  const gold = g.s.factions[0]!.res.gold;
  assert.equal(relocate(g, b, 0, x, z, 2), null);
  assert.deepEqual([b.tx, b.tz, b.rot], [x, z, 2]);
  assert.ok(g.s.factions[0]!.res.gold < gold);
  assert.ok(demolish(g, g.s.buildings.find((v) => v.type === 'hq')!));
});

test('locked buildings need research', () => {
  const g = fresh(); rich(g);
  const [x, z] = findSpot(g, 'airport');
  assert.equal(construct(g, 0, 'airport', 0, x, z), 'Research required');
  assert.ok(TECH_LIST.some((t) => t.id === BUILDINGS.airport!.requires));
});
