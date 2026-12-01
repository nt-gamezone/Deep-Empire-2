import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, run } from './helpers';
import { SaveManager, serialize, deserialize, type Store } from '../src/save/save';

const memory = (): Store & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, get: async (k) => map.get(k) ?? null, set: async (k, v) => { map.set(k, v); }, remove: async (k) => { map.delete(k); } };
};

test('save and load round-trips the whole state', () => {
  const g = fresh(); run(g, 90);
  const copy = deserialize(serialize(g));
  assert.deepEqual(copy.s, JSON.parse(JSON.stringify(g.s)));
  assert.deepEqual(copy.terrain[0]!.heights, g.terrain[0]!.heights);
});

test('a loaded game continues identically', () => {
  const g = fresh(); run(g, 60);
  const copy = deserialize(serialize(g));
  g.events = [];
  run(g, 60); run(copy, 60);
  assert.deepEqual(JSON.parse(JSON.stringify(copy.s)), JSON.parse(JSON.stringify(g.s)));
});

test('corrupt, foreign and future saves are rejected with a message', () => {
  const good = serialize(fresh());
  assert.throws(() => deserialize('nonsense'), /not readable/);
  assert.throws(() => deserialize('{}'), /not a Deep Empire save/);
  assert.throws(() => deserialize(good.replace('"version":1', '"version":99')), /unsupported/);
  assert.throws(() => deserialize(good.replace('Haven', 'Havem')), /corrupted/);
});

test('slots list, report errors and delete', async () => {
  const store = memory(), saves = new SaveManager(store);
  await saves.save('slot1', fresh());
  store.map.set('slot2', 'broken');
  const list = await saves.list();
  assert.ok(list.find((s) => s.slot === 'slot1')!.savedAt);
  assert.ok(list.find((s) => s.slot === 'slot2')!.error);
  assert.equal(list.find((s) => s.slot === 'slot3')!.savedAt, undefined);
  await saves.remove('slot1');
  await assert.rejects(saves.load('slot1'), /empty/);
});
