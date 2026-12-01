import type { MissionDef } from '../core/types';
import type { Game } from '../world/world';
import { MISSION_LIST } from '../data';
import { grant } from '../economy/resources';

export function progress(g: Game, m: MissionDef): number {
  const s = g.s, me = s.factions[0]!;
  switch (m.type) {
    case 'build': return s.buildings.filter((b) => b.faction === 0 && b.type === m.target && (b.progress >= 1 || b.upgrading)).length;
    case 'research': return me.tech.length;
    case 'pop': return Math.floor(me.pop);
    case 'resource': return Math.floor(me.res[m.target as 'steel']);
    case 'train': return s.stats.trained[m.target as 'land'];
    case 'kill': return s.stats.kills;
    case 'discover': return s.islands.filter((i) => i.discovered && i.owner !== 0).length;
    case 'islands': return s.islands.filter((i) => i.owner === 0).length;
    default: return 0;
  }
}
export function tickMissions(g: Game): void {
  for (const m of MISSION_LIST) {
    if (g.s.missions.includes(m.id) || progress(g, m) < m.count) continue;
    g.s.missions.push(m.id);
    grant(g.s.factions[0]!, m.reward);
    const reward = Object.entries(m.reward).map(([k, v]) => `+${v} ${k}`).join(', ');
    g.notify(`Mission complete: ${m.title} (${reward})`, 'good');
  }
}
