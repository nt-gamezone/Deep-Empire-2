import type { Faction } from '../core/types';
import type { Game } from '../world/world';
import { canAfford, pay, grant } from '../economy/resources';
import { clamp } from '../utils/math';
import { UNITS } from '../data';

export const GRACE = { easy: 720, normal: 480, hard: 300 } as const;
export const strength = (g: Game, faction: number): number =>
  g.s.units.reduce((n, u) => {
    if (u.faction !== faction) return n;
    const d = UNITS[u.type]!;
    return n + (d.attack * u.hp) / 100 + u.cargo.reduce((m, c) => m + UNITS[c.type]!.attack, 0);
  }, 0);

function setStance(g: Game, f: Faction, stance: Faction['stance']): void {
  f.stance = stance; f.since = g.s.time;
  if (stance !== 'war') {
    // stand down any attack already ordered
    for (const u of g.s.units) if ((u.faction === 0 || u.faction === f.id) && u.order.kind === 'attack') { u.order = { kind: 'idle', x: u.x, z: u.z }; u.path = []; }
  }
}
export function declareWar(g: Game, id: number, byAi = false): void {
  const f = g.s.factions[id]!;
  if (f.stance === 'war' || !f.alive) return;
  setStance(g, f, 'war');
  f.relation = Math.min(f.relation, byAi ? -45 : -60);
  g.notify(byAi ? `${f.name} declared war on you!` : `You declared war on ${f.name}`, 'bad');
  if (!byAi) for (const o of g.s.factions) if (o.id && o.id !== id) o.relation = Math.max(-100, o.relation - 8);
}

export type DiplomacyAction = 'gift' | 'peace' | 'ally' | 'war' | 'break';
export function diplomacy(g: Game, id: number, action: DiplomacyAction): string | null {
  const me = g.s.factions[0]!, f = g.s.factions[id]!;
  if (!f.alive) return 'That empire no longer exists';
  if (action === 'war') { declareWar(g, id); return null; }
  if (action === 'gift') {
    if (!canAfford(me, { gold: 200 })) return 'A gift costs 200 gold';
    pay(me, { gold: 200 }); grant(f, { gold: 200 });
    f.relation = clamp(f.relation + (f.stance === 'war' ? 8 : 15), -100, 100);
    g.notify(`${f.name} accepted your gift`, 'good');
  } else if (action === 'peace') {
    if (f.stance !== 'war') return 'You are not at war';
    if (g.s.time - f.since < 60) return 'They are not ready to talk yet';
    const outmatched = strength(g, 0) > strength(g, id) * 1.4;
    if (!outmatched && f.relation < -35) return 'Offer refused. Send gifts or weaken their forces.';
    setStance(g, f, 'peace'); f.relation = Math.max(f.relation, -15);
    g.notify(`Peace signed with ${f.name}`, 'good');
  } else if (action === 'ally') {
    if (f.stance !== 'peace') return 'Alliances require peace';
    if (f.relation < 50) return 'Relations must reach 50';
    setStance(g, f, 'ally');
    g.notify(`${f.name} is now your ally`, 'good');
  } else {
    if (f.stance !== 'ally') return 'There is no alliance';
    setStance(g, f, 'peace'); f.relation -= 30;
  }
  return null;
}

export function tickDiplomacy(g: Game, dt: number): void {
  const mine = g.s.islands.filter((i) => i.owner === 0).length;
  for (const f of g.s.factions) {
    if (!f.id || !f.alive) continue;
    const temper = g.s.difficulty === 'easy' ? 0.5 : g.s.difficulty === 'hard' ? 1.6 : 1;
    // expansion and a weak army both invite hostility; peace slowly heals old wounds
    if (f.stance === 'peace') f.relation -= dt * temper * (0.025 + 0.025 * (mine - 1) + (strength(g, f.id) > strength(g, 0) * 1.5 ? 0.025 : 0));
    else if (f.stance === 'war') f.relation += dt * 0.02;
    else f.relation += dt * 0.01;
    f.relation = clamp(f.relation, -100, 100);
    if (f.stance === 'peace' && f.relation < -30 && g.s.time > GRACE[g.s.difficulty]) declareWar(g, f.id, true);
    else if (f.stance === 'war' && g.s.time - f.since > 300 && f.relation > -40 && strength(g, f.id) < strength(g, 0) * 0.35) {
      setStance(g, f, 'peace'); f.relation = -10;
      g.notify(`${f.name} sued for peace`, 'info');
    }
  }
}
