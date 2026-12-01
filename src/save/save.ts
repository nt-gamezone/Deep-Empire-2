import { RES_KEYS, type GameState } from '../core/types';
import { Game } from '../world/world';
import { BUILDINGS, UNITS, TECHS } from '../data';

export const SAVE_VERSION = 1;
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type Slot = (typeof SLOTS)[number];
export interface SaveFile { format: 'deep-empire'; version: number; savedAt: number; checksum: number; data: string }
export interface Store { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; remove(key: string): Promise<void> }

export function checksum(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function serialize(g: Game, now = Date.now()): string {
  const data = JSON.stringify({ ...g.s, economyClock: g.economyClock });
  const file: SaveFile = { format: 'deep-empire', version: SAVE_VERSION, savedAt: now, checksum: checksum(data), data };
  return JSON.stringify(file);
}

function fail(reason: string): never { throw new Error(`Save cannot be loaded: ${reason}`); }
const finite = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);

function validate(s: GameState): void {
  if (!s || !finite(s.time) || !finite(s.seed) || !finite(s.nextId)) fail('header is incomplete');
  for (const k of ['factions', 'islands', 'buildings', 'units', 'missions'] as const) if (!Array.isArray(s[k])) fail(`${k} are missing`);
  if (!['easy', 'normal', 'hard'].includes(s.difficulty) || !s.stats?.trained) fail('settings are invalid');
  for (const f of s.factions) {
    if (!f.res || !RES_KEYS.every((k) => finite(f.res[k])) || !finite(f.pop) || !Array.isArray(f.tech) || !f.tech.every((t) => TECHS[t])) fail('empire data is damaged');
  }
  s.islands.forEach((i, n) => { if (i.id !== n || !finite(i.seed) || !finite(i.cx) || !finite(i.cz)) fail('island data is damaged'); });
  for (const b of s.buildings) if (!BUILDINGS[b.type] || !s.factions[b.faction] || !s.islands[b.island] || !finite(b.hp) || !finite(b.tx) || !finite(b.tz) || !Array.isArray(b.queue)) fail('building data is damaged');
  const units = s.units.flatMap((u) => [u, ...(u.cargo ?? [])]);
  for (const u of units) if (!UNITS[u.type] || !s.factions[u.faction] || !finite(u.x) || !finite(u.z) || !finite(u.hp) || !u.order || !Array.isArray(u.path) || !Array.isArray(u.cargo)) fail('unit data is damaged');
}

export function deserialize(text: string): Game {
  let file: SaveFile;
  try { file = JSON.parse(text) as SaveFile; } catch { fail('file is not readable'); }
  if (file?.format !== 'deep-empire' || typeof file.data !== 'string') fail('not a Deep Empire save');
  if (file.version !== SAVE_VERSION) fail(`unsupported save version ${file.version}`);
  if (checksum(file.data) !== file.checksum) fail('data is corrupted');
  const parsed = JSON.parse(file.data) as GameState & { economyClock?: number };
  const { economyClock = 0, ...state } = parsed;
  validate(state);
  const game = new Game(state);
  game.economyClock = economyClock;
  return game;
}

export interface SlotInfo { slot: Slot; savedAt?: number; time?: number; islands?: number; error?: string }

export class SaveManager {
  constructor(private store: Store) {}
  async save(slot: Slot, g: Game): Promise<void> { await this.store.set(slot, serialize(g)); }
  async load(slot: Slot): Promise<Game> {
    const text = await this.store.get(slot);
    if (!text) fail('slot is empty');
    return deserialize(text);
  }
  remove(slot: Slot): Promise<void> { return this.store.remove(slot); }
  async list(): Promise<SlotInfo[]> {
    return Promise.all(SLOTS.map(async (slot): Promise<SlotInfo> => {
      try {
        const text = await this.store.get(slot);
        if (!text) return { slot };
        const g = deserialize(text);
        return { slot, savedAt: (JSON.parse(text) as SaveFile).savedAt, time: g.s.time, islands: g.s.islands.filter((i) => i.owner === 0).length };
      } catch (e) { return { slot, error: (e as Error).message }; }
    }));
  }
}
