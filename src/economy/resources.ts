import { RES_KEYS, type Cost, type Faction, type Res } from '../core/types';

export const emptyRes = (): Res => ({ gold: 0, wood: 0, stone: 0, steel: 0, food: 0, oil: 0, research: 0 });
export const canAfford = (f: Faction, cost: Cost): boolean => RES_KEYS.every((k) => f.res[k] >= (cost[k] ?? 0));
export function pay(f: Faction, cost: Cost): boolean {
  if (!canAfford(f, cost)) return false;
  for (const k of RES_KEYS) f.res[k] -= cost[k] ?? 0;
  return true;
}
export function storageLimit(f: Faction, k: string): number {
  return k === 'gold' ? f.storage * 5 : k === 'research' ? 5000 : f.storage;
}
/** Adds resources, clamped to storage limits. Never removes stock already above the limit. */
export function grant(f: Faction, gain: Cost, factor = 1): void {
  for (const k of RES_KEYS) {
    const add = (gain[k] ?? 0) * factor;
    if (add > 0) f.res[k] = Math.max(f.res[k], Math.min(storageLimit(f, k), f.res[k] + add));
  }
}
export const scaleCost = (c: Cost, factor: number): Cost =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round((v as number) * factor)]));
