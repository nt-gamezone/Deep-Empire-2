import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calm, fresh, place, rich, run } from './helpers';
import { economyTick, updateCapacity } from '../src/economy/economy';
import { storageLimit } from '../src/economy/resources';
import { quote, trade, LOT } from '../src/economy/trade';
import { startResearch } from '../src/research/research';
import { progress, tickMissions } from '../src/missions/missions';
import { MISSION_LIST, TECH_LIST, BUILDING_LIST, UNIT_LIST } from '../src/data';

test('farms produce food and citizens consume it', () => {
  const g = fresh(); calm(g);
  const f = g.s.factions[0]!;
  economyTick(g, f, 1);
  assert.ok(f.flow.prod.food > 0);
  assert.ok(f.flow.cons.food > 0);
  assert.ok(f.flow.cons.gold > 0 || f.flow.prod.gold > 0);
});

test('population grows to housing capacity and falls when food runs out', () => {
  const g = fresh(); calm(g);
  const f = g.s.factions[0]!;
  run(g, 20);
  assert.ok(f.pop > 18 && f.pop <= f.housing);
  g.s.buildings = g.s.buildings.filter((b) => !(b.faction === 0 && (b.type === 'farm' || b.type === 'hq'))); g.layout++;
  f.res.food = 0;
  const pop = f.pop;
  run(g, 10);
  assert.ok(f.pop < pop);
  assert.ok(f.shortages.includes('food'));
});

test('storage limits cap production', () => {
  const g = fresh(); calm(g);
  const f = g.s.factions[0]!;
  updateCapacity(g, f);
  f.res.food = storageLimit(f, 'food');
  economyTick(g, f, 100);
  assert.ok(f.res.food <= storageLimit(f, 'food'));
});

test('energy shortage and missing inputs slow production', () => {
  const g = fresh(); calm(g); rich(g);
  const f = g.s.factions[0]!; f.pop = 500;
  for (let i = 0; i < 4; i++) place(g, 'factory');
  f.res.steel = 0;
  economyTick(g, f, 1);
  assert.ok(f.shortages.includes('energy'));
  const slow = f.flow.prod.steel;
  for (let i = 0; i < 3; i++) place(g, 'power');
  economyTick(g, f, 1);
  assert.ok(f.flow.prod.steel > slow);
  f.res.stone = 0;
  economyTick(g, f, 1);
  assert.equal(f.flow.prod.steel, 0);
  assert.ok(f.shortages.includes('stone'));
});

test('trade needs a market and moves resources with a spread', () => {
  const g = fresh(); calm(g);
  assert.equal(trade(g, 'wood', 'buy'), 'Build a Market to trade');
  place(g, 'market');
  const f = g.s.factions[0]!, q = quote(g, 'wood');
  assert.ok(q.buy > q.sell);
  const wood = f.res.wood, gold = f.res.gold;
  assert.equal(trade(g, 'wood', 'buy'), null);
  assert.equal(f.res.wood, wood + LOT);
  assert.equal(f.res.gold, gold - q.buy);
  assert.equal(trade(g, 'wood', 'sell'), null);
  assert.equal(f.res.wood, wood);
});

test('research checks requirements, completes and unlocks', () => {
  const g = fresh(); calm(g); rich(g);
  assert.match(startResearch(g, 0, 'armor')!, /Requires/);
  assert.equal(startResearch(g, 0, 'mechanized'), null);
  assert.equal(startResearch(g, 0, 'urban'), 'Another project is running');
  place(g, 'research');
  run(g, 25);
  assert.ok(g.s.factions[0]!.tech.includes('mechanized'));
});

test('data tables are consistent', () => {
  const ids = new Set(TECH_LIST.map((t) => t.id));
  for (const t of TECH_LIST) for (const r of t.requires) assert.ok(ids.has(r), r);
  for (const d of [...BUILDING_LIST, ...UNIT_LIST]) if (d.requires) assert.ok(ids.has(d.requires), d.requires);
  for (const u of UNIT_LIST) assert.ok(BUILDING_LIST.some((b) => b.id === u.building), u.building);
  const cats = new Set(TECH_LIST.map((t) => t.category));
  for (const c of ['Economy', 'Construction', 'Army', 'Navy', 'Air Force', 'Logistics', 'Defense']) assert.ok(cats.has(c), c);
});

test('missions track progress and pay rewards once', () => {
  const g = fresh(); calm(g);
  const m = MISSION_LIST.find((x) => x.id === 't1')!;
  assert.equal(progress(g, m), 2);
  place(g, 'house');
  const gold = g.s.factions[0]!.res.gold;
  tickMissions(g);
  assert.ok(g.s.missions.includes('t1'));
  assert.equal(g.s.factions[0]!.res.gold, gold + m.reward.gold!);
  tickMissions(g);
  assert.equal(g.s.factions[0]!.res.gold, gold + m.reward.gold!);
});
