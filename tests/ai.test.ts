import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, run } from './helpers';

test('enemy empires build, train and research over time', () => {
  const g = fresh(4242);
  const count = (f: number) => [g.s.buildings.filter((b) => b.faction === f).length, g.s.units.filter((u) => u.faction === f).length];
  const start = [1, 2, 3].map(count);
  run(g, 420);
  [1, 2, 3].forEach((f, i) => {
    const [b, u] = count(f);
    assert.ok(b! >= start[i]![0]! + 6, `empire ${f} buildings ${b}`);
    assert.ok(u! > start[i]![1]!, `empire ${f} units ${u}`);
    assert.ok(g.s.factions[f]!.tech.length >= 1);
    for (const v of Object.values(g.s.factions[f]!.res)) assert.ok(Number.isFinite(v) && v >= 0);
  });
});

test('a hostile AI attacks an idle player, and long games stay stable', () => {
  const g = fresh(777);
  g.s.difficulty = 'hard';
  let warred = false, hurt = false;
  for (let t = 0; t < 1500 && !g.s.result; t += 10) {
    run(g, 10);
    warred ||= g.s.factions.some((f) => f.stance === 'war');
    hurt ||= g.s.stats.losses > 0 || g.s.buildings.some((b) => b.faction === 0 && b.hitAt > 0) || g.s.islands[0]!.owner !== 0;
    g.events = [];
  }
  assert.ok(warred, 'war was declared');
  assert.ok(hurt, 'the player was attacked');
  for (const u of g.s.units) assert.ok(Number.isFinite(u.x) && Number.isFinite(u.z) && Number.isFinite(u.hp));
});
