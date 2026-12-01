import type { ResKey } from '../core/types';
import type { Game } from '../world/world';
import { grant, storageLimit } from './resources';

export const PRICES: Partial<Record<ResKey, number>> = { wood: 1.2, stone: 1.5, steel: 3.5, food: 1, oil: 3 };
export const LOT = 50;

/** Gold needed to buy, or gained by selling, one lot. Better markets and allies narrow the spread. */
export function quote(g: Game, res: ResKey): { buy: number; sell: number; open: boolean } {
  const markets = g.s.buildings.filter((b) => b.faction === 0 && b.type === 'market' && b.progress >= 1);
  const level = markets.reduce((n, b) => n + b.level, 0);
  const allies = g.s.factions.filter((f) => f.id && f.alive && f.stance === 'ally').length;
  const spread = Math.max(0.12, 0.45 - level * 0.05 - allies * 0.08);
  const base = (PRICES[res] ?? 1) * LOT;
  return { buy: Math.ceil(base * (1 + spread)), sell: Math.floor(base * (1 - spread)), open: markets.length > 0 };
}
export function trade(g: Game, res: ResKey, side: 'buy' | 'sell'): string | null {
  if (!PRICES[res]) return 'That cannot be traded';
  const f = g.s.factions[0]!, q = quote(g, res);
  if (!q.open) return 'Build a Market to trade';
  if (side === 'buy') {
    if (f.res.gold < q.buy) return 'Not enough gold';
    if (f.res[res] + LOT > storageLimit(f, res)) return 'Storage is full';
    f.res.gold -= q.buy; f.res[res] += LOT;
  } else {
    if (f.res[res] < LOT) return `Need ${LOT} ${res} to sell`;
    f.res[res] -= LOT; grant(f, { gold: q.sell });
  }
  return null;
}
