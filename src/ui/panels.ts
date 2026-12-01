import type { App } from '../core/app';
import { RES_KEYS, type Building, type Domain, type ResKey } from '../core/types';
import { BUILDINGS, BUILDING_LIST, UNITS, UNIT_LIST, TECHS, TECH_LIST, MISSION_LIST } from '../data';
import { unlocked, researchBlocker } from '../research/research';
import { buildBlocker, maxHp, upgradeBlocker, upgradeCost, repairCost, relocateCost } from '../buildings/construction';
import { trainBlocker, unitCount, UNIT_CAP } from '../military/production';
import { levelFactor, roadBonus } from '../economy/economy';
import { storageLimit } from '../economy/resources';
import { PRICES, LOT, quote } from '../economy/trade';
import { progress } from '../missions/missions';
import { strength } from '../ai/diplomacy';
import { airfield, airportCapacity } from '../airforce/air';
import { WORLD } from '../world/world';
import { HALF } from '../terrain/generate';
import { visible } from '../core/discovery';
import { icon } from './icons';
import { bar, btn, costHtml, esc } from './dom';

const wrap = (title: string, body: string, tabs = ''): string =>
  `<header><h2>${title}</h2>${btn('closePanel', icon('close'), '', { cls: 'sq' })}</header>${tabs}<div class="scroll">${body}</div>`;
const tabs = (items: string[], active: string): string => `<nav class="tabs">${items.map((i) => btn('tab', i, i, { cls: i === active ? 'active' : '' })).join('')}</nav>`;
const rate = (r: Record<string, number>, k: number) => Object.entries(r).map(([key, v]) => `<i>${icon(key)}${(v * k).toFixed(1)}/s</i>`).join(' ');

function buildPanel(app: App): string {
  const g = app.game!, f = g.s.factions[0]!;
  const cats = ['Civic', 'Economy', 'Industry', 'Military', 'Naval', 'Air'];
  const active = cats.includes(app.tab) ? app.tab : 'Civic';
  const missingHq = g.s.islands.some((i) => i.owner === 0 && !g.s.buildings.some((b) => b.island === i.id && b.type === 'hq'));
  const list = BUILDING_LIST.filter((d) => d.category === active && (d.id !== 'hq' || missingHq));
  const cards = list.map((d) => {
    const lock = !unlocked(f, d.requires) ? `Research ${TECHS[d.requires!]!.name}` : null;
    const why = lock ?? buildBlocker(g, 0, d.id);
    return `<article class="item"><div><h4>${d.name}</h4><p>${d.desc}</p><p class="stats">${rate(d.produces, 1)}${d.energy ? `<i>${icon('energy')}${d.energy > 0 ? '+' : ''}${d.energy}</i>` : ''}${d.housing ? `<i>${icon('pop')}+${d.housing}</i>` : ''}${d.time ? `<i>${d.time}s</i>` : ''}</p>${costHtml(d.cost, f)}${lock ? `<p class="bad">${lock}</p>` : ''}</div>${btn('place', 'Build', d.id, { cls: 'gold', off: why })}</article>`;
  }).join('');
  return wrap('Construction', cards, tabs(cats, active));
}

function trainList(app: App, b: Building): string {
  const g = app.game!, f = g.s.factions[0]!;
  const list = UNIT_LIST.filter((u) => u.building === b.type);
  if (!list.length) return '';
  const queue = b.queue.map((q, i) => `<span class="chip">${UNITS[q.unit]!.name}${i === 0 ? ` ${Math.ceil(q.left)}s` : ''}</span>`).join('');
  return `<h3>Production (${unitCount(g, 0)}/${UNIT_CAP} units)</h3><div class="queue">${queue ? queue + btn('dequeue', 'Cancel last', b.id) : '<span class="muted">Queue empty</span>'}</div>` + list.map((u) => {
    const why = !unlocked(f, u.requires) ? `Research ${TECHS[u.requires!]!.name}` : trainBlocker(g, b, u.id);
    return `<article class="item"><div><h4>${u.name}</h4><p>${u.desc}</p><p class="stats"><i>HP ${u.hp}</i><i>ATK ${u.attack}</i><i>DEF ${u.defense}</i><i>RNG ${u.range}</i><i>SPD ${u.speed}</i><i>${u.time}s</i></p>${costHtml(u.cost, f)}${why && !unlocked(f, u.requires) ? `<p class="bad">${why}</p>` : ''}</div>${btn('train', 'Train', `${b.id}:${u.id}`, { cls: 'gold', off: why })}</article>`;
  }).join('');
}

function buildingPanel(app: App): string {
  const g = app.game!, b = g.building(app.selectedBuilding);
  if (!b) return '';
  const d = BUILDINGS[b.type]!, owner = g.s.factions[b.faction]!, k = levelFactor(b.level), hp = maxHp(b);
  const stats = [
    `<li>Condition <b>${Math.ceil(b.hp)}/${hp}</b>${bar(b.hp / hp, 'hp')}</li>`,
    b.progress < 1 ? `<li>${b.upgrading ? 'Upgrading' : 'Constructing'} <b>${Math.floor(b.progress * 100)}%</b>${bar(b.progress)}</li>` : '',
    Object.keys(d.produces).length ? `<li>Produces <b>${rate(d.produces, k)}</b></li>` : '',
    Object.keys(d.consumes).length ? `<li>Consumes <b>${rate(d.consumes, k)}</b></li>` : '',
    d.energy ? `<li>Energy <b>${d.energy > 0 ? '+' : ''}${Math.round(d.energy * k)}</b></li>` : '',
    d.housing ? `<li>Housing <b>${Math.round(d.housing * k)}</b></li>` : '',
    d.storage ? `<li>Storage <b>+${Math.round(d.storage * k)}</b></li>` : '',
    d.workers ? `<li>Workers <b>${Math.round(d.workers * k)}</b></li>` : '',
    d.upkeep ? `<li>Maintenance <b>${(d.upkeep * k).toFixed(1)} gold/s</b></li>` : '',
    d.defense ? `<li>Attack / range <b>${Math.round(d.defense.attack * k)} / ${d.defense.range}</b></li>` : '',
    b.type === 'airport' ? `<li>Aircraft stationed <b>${g.s.units.filter((u) => u.home === b.id).length}/${airportCapacity(b.level)}</b></li>` : '',
    b.type !== 'road' && roadBonus(g, b) ? '<li>Road connection <b>+12% output</b></li>' : '',
  ].join('');
  if (b.faction !== 0) return wrap(`${d.name} (${esc(owner.name)})`, `<p>${d.desc}</p><ul class="facts">${stats}</ul><p>Select your forces first, then tap this building to attack it.</p>`);
  const why = upgradeBlocker(g, b);
  const actions = `<div class="row wrap">
    ${d.maxLevel > 1 ? btn('upgrade', 'Upgrade', b.id, { cls: 'gold', off: why }) : ''}
    ${b.hp < hp - 1 && b.progress >= 1 ? btn('repair', 'Repair', b.id) : ''}
    ${b.type !== 'hq' ? btn('relocate', 'Move', b.id, { off: b.progress < 1 ? 'Finish construction first' : null }) : ''}
    ${b.type !== 'hq' ? btn('demolish', 'Remove', b.id, { cls: 'danger' }) : ''}</div>
    ${d.maxLevel > 1 && b.level < d.maxLevel ? `<p>Upgrade cost ${costHtml(upgradeCost(b), owner)}</p>${why ? `<p class="bad">${why}</p>` : ''}` : ''}
    ${b.hp < hp - 1 ? `<p>Repair cost ${costHtml(repairCost(b), owner)}</p>` : ''}
    ${b.type !== 'hq' ? `<p class="muted">Moving costs ${relocateCost(b).gold} gold. Removing refunds half the build cost.</p>` : ''}`;
  return wrap(`${d.name} · Level ${b.level}/${d.maxLevel}`, `<p>${d.desc}</p><ul class="facts">${stats}</ul>${actions}${trainList(app, b)}`);
}

function forcePanel(app: App, domain: Domain): string {
  const g = app.game!;
  const title = domain === 'land' ? 'Army' : domain === 'sea' ? 'Navy' : 'Air Force';
  const mine = g.s.units.filter((u) => u.faction === 0 && UNITS[u.type]!.domain === domain);
  const facilities = g.s.buildings.filter((b) => b.faction === 0 && UNIT_LIST.some((u) => u.domain === domain && u.building === b.type));
  const aboard = domain === 'land' ? g.s.units.reduce((n, u) => n + (u.faction === 0 ? u.cargo.length : 0), 0) : 0;
  const rows = mine.map((u) => {
    const d = UNITS[u.type]!;
    const base = domain === 'air' ? airfield(g, u) : null;
    const where = g.islandAt(u.x, u.z)?.name ?? 'At sea';
    return `<article class="item slim"><div><h4>${d.name}</h4><p>${where} · ${u.landed ? 'in hangar' : u.order.kind}${d.fuel ? ` · fuel ${Math.ceil(u.fuel)}s · ammo ${Math.floor(u.ammo)}${base ? '' : ' · <span class="bad">no airfield</span>'}` : ''}${d.cargo ? ` · cargo ${u.cargo.length}/${d.cargo}` : ''}</p>${bar(u.hp / d.hp, 'hp')}</div>${btn('pick', 'Select', u.id)}</article>`;
  }).join('') || '<p class="muted">No units yet.</p>';
  const yard = facilities.map((b) => btn('openBuilding', `${BUILDINGS[b.type]!.name} (${g.s.islands[b.island]!.name})${b.queue.length ? ` · ${b.queue.length} queued` : ''}`, b.id)).join('');
  const need = domain === 'land' ? 'Build a Military Base to train ground forces.' : domain === 'sea' ? 'Build a Port on the coast. Warships need a Shipyard.' : 'Research Aviation, then build an Airport.';
  return wrap(title, `<div class="row wrap">${btn('selectAll', 'Select all', domain, { cls: 'gold', off: mine.length ? null : 'No units' })}${domain !== 'land' ? btn('selectCombat', 'Select combat units', domain, { off: mine.length ? null : 'No units' }) : ''}</div>
    <h3>Facilities</h3><div class="row wrap">${yard || `<p class="muted">${need}</p>`}</div>
    <h3>${title} units (${mine.length}${aboard ? `, ${aboard} aboard transports` : ''})</h3>${rows}`);
}

function researchPanel(app: App): string {
  const g = app.game!, f = g.s.factions[0]!;
  const cats = ['Economy', 'Construction', 'Army', 'Navy', 'Air Force', 'Logistics', 'Defense'];
  const active = cats.includes(app.tab) ? app.tab : 'Economy';
  const cur = f.researching ? `<article class="item"><div><h4>Researching ${TECHS[f.researching.id]!.name}</h4>${bar(1 - f.researching.left / TECHS[f.researching.id]!.time)}<p>${Math.ceil(f.researching.left)}s left${g.s.buildings.some((b) => b.faction === 0 && b.type === 'research') ? '' : ' (slow without a Research Center)'}</p></div></article>` : '';
  const list = TECH_LIST.filter((t) => t.category === active).map((t) => {
    const done = f.tech.includes(t.id), why = researchBlocker(f, t.id);
    return `<article class="item ${done ? 'done' : ''}"><div><h4>${t.name}</h4><p>${t.desc}</p>${t.requires.length ? `<p class="muted">Needs ${t.requires.map((r) => TECHS[r]!.name).join(', ')}</p>` : ''}${done ? '' : costHtml(t.cost, f)}</div>${done ? `<span class="good">${icon('check')}</span>` : btn('research', 'Start', t.id, { cls: 'gold', off: why })}</article>`;
  }).join('');
  return wrap(`Research · ${f.tech.length}/${TECH_LIST.length}`, cur + list, tabs(cats, active));
}

function diplomacyPanel(app: App): string {
  const g = app.game!;
  const list = g.s.factions.slice(1).map((f) => {
    const known = g.s.islands.some((i) => i.owner === f.id && i.discovered) || f.stance === 'war';
    if (!f.alive) return `<article class="item done"><div><h4>${f.name}</h4><p>Eliminated</p></div></article>`;
    const rel = Math.round(f.relation), mood = rel > 45 ? 'Friendly' : rel > -10 ? 'Neutral' : rel > -35 ? 'Wary' : 'Hostile';
    const colour = `rgb(${f.color.map((c) => Math.round(c * 255)).join()})`;
    return `<article class="item column"><h4><span class="dot" style="background:${colour}"></span>${f.name} <em class="stance ${f.stance}">${f.stance}</em></h4>
      <p>${mood} (${rel}) · ${g.s.islands.filter((i) => i.owner === f.id).length} island(s)${known ? ` · military strength ${Math.round(strength(g, f.id))}` : ' · not yet scouted'}</p>${bar((f.relation + 100) / 200)}
      <div class="row wrap">${btn('diplo', 'Gift 200 gold', `${f.id}:gift`)}${f.stance === 'war' ? btn('diplo', 'Offer peace', `${f.id}:peace`) : ''}
      ${f.stance === 'peace' ? btn('diplo', 'Alliance', `${f.id}:ally`, { off: f.relation < 50 ? 'Relations must reach 50' : null }) + btn('diplo', 'Declare war', `${f.id}:war`, { cls: 'danger' }) : ''}
      ${f.stance === 'ally' ? btn('diplo', 'End alliance', `${f.id}:break`, { cls: 'danger' }) : ''}</div></article>`;
  }).join('');
  return wrap('Diplomacy', `<p class="muted">Your strength: ${Math.round(strength(g, 0))}. Alliances improve trade prices. Expansion makes rivals wary.</p>${list}`);
}

function mapPanel(app: App): string {
  const g = app.game!;
  const colour = (owner: number) => (owner < 0 ? '#c9c4b0' : `rgb(${g.s.factions[owner]!.color.map((c) => Math.round(c * 255)).join()})`);
  const isles = g.s.islands.map((i) => `<g data-act="goto" data-arg="${i.id}"><circle cx="${i.cx}" cy="${i.cz}" r="${HALF * 0.82}" fill="${i.discovered ? '#4d8a4a' : '#31476b'}" stroke="${i.discovered ? colour(i.owner) : '#6c7f9f'}" stroke-width="5"/><text x="${i.cx}" y="${i.cz + 5}">${i.discovered ? i.name : '?'}</text></g>`).join('');
  const dots = g.s.units.filter((u) => visible(g, u)).map((u) => `<circle cx="${u.x.toFixed(0)}" cy="${u.z.toFixed(0)}" r="3.5" fill="${colour(u.faction)}" stroke="#fff" stroke-width="1"/>`).join('');
  const view = `<circle cx="${app.camera.goal.x}" cy="${app.camera.goal.z}" r="9" fill="none" stroke="#ffd86b" stroke-width="3"/>`;
  const rows = g.s.islands.map((i) => {
    const buildings = g.s.buildings.filter((b) => b.island === i.id);
    const owner = !i.discovered ? 'Unexplored' : i.owner < 0 ? 'Unclaimed' : g.s.factions[i.owner]!.name;
    const info = !i.discovered ? 'Send a ship or aircraft to scout it.' : `${buildings.length} buildings · ${buildings.filter((b) => BUILDINGS[b.type]!.defense).length} defenses${i.owner !== 0 ? ` · ${buildings.some((b) => b.type === 'hq') ? 'Command Center standing' : 'ready to capture'}` : ''}${i.capture > 0 ? ' · capture in progress' : ''}`;
    return `<article class="item slim"><div><h4><span class="dot" style="background:${colour(i.discovered ? i.owner : -1)}"></span>${i.discovered ? i.name : 'Unknown island'}</h4><p>${owner} · ${info}</p></div><div class="stack">${btn('goto', 'View', i.id)}${app.selection.size && i.owner !== 0 ? btn('campaign', 'Send selected', i.id, { cls: 'gold' }) : ''}</div></article>`;
  }).join('');
  return wrap('World Map & Campaign', `<svg class="worldmap" viewBox="${-WORLD} ${-WORLD} ${WORLD * 2} ${WORLD * 2}">${isles}${dots}${view}</svg>
    <p class="muted">To conquer an island: destroy its Command Center and defense towers, then keep ground troops ashore until capture completes. Carry troops with a Landing Ship or Transport Aircraft.</p>${rows}`);
}

function missionPanel(app: App): string {
  const g = app.game!;
  const list = [...MISSION_LIST].sort((a, b) => Number(g.s.missions.includes(a.id)) - Number(g.s.missions.includes(b.id))).map((m) => {
    const done = g.s.missions.includes(m.id), p = done ? m.count : Math.min(m.count, progress(g, m));
    return `<article class="item ${done ? 'done' : ''}"><div><h4><em class="tag">${m.category}</em> ${m.title}</h4>${bar(p / m.count)}<p>${p}/${m.count} · Reward ${costHtml(m.reward)}</p></div>${done ? `<span class="good">${icon('check')}</span>` : ''}</article>`;
  }).join('');
  return wrap(`Missions · ${g.s.missions.length}/${MISSION_LIST.length}`, list);
}

function economyPanel(app: App): string {
  const g = app.game!, f = g.s.factions[0]!;
  const rows = RES_KEYS.map((k) => {
    const net = f.flow.prod[k] - f.flow.cons[k];
    return `<tr class="${f.shortages.includes(k) ? 'short' : ''}"><td>${icon(k)} ${k}</td><td>${Math.floor(f.res[k])}/${storageLimit(f, k)}</td><td>+${f.flow.prod[k].toFixed(1)}</td><td>-${f.flow.cons[k].toFixed(1)}</td><td class="${net < 0 ? 'bad' : 'good'}">${net.toFixed(1)}</td></tr>`;
  }).join('');
  const advice: Record<string, string> = { energy: 'Energy shortage: powered buildings run slower. Build a Power Plant.', workers: 'Worker shortage: add housing so population can grow.', food: 'Famine: population is falling and troops fight poorly. Build Farms.', gold: 'Treasury empty: troops fight poorly and repairs stop.', oil: 'Out of oil: vehicles and ships move at half speed.', stone: 'Factories are starved of stone.' };
  const warnings = f.shortages.map((s) => `<p class="warn">${advice[s] ?? `Short of ${s}.`}</p>`).join('');
  const market = (Object.keys(PRICES) as ResKey[]).map((k) => {
    const q = quote(g, k), off = q.open ? null : 'Build a Market to trade';
    return `<article class="item slim"><div><h4>${icon(k)} ${LOT} ${k}</h4></div><div class="row">${btn('buy', `Buy ${q.buy}g`, k, { off })}${btn('sell', `Sell ${q.sell}g`, k, { off })}</div></article>`;
  }).join('');
  return wrap('Economy', `${warnings}<table><tr><th>Resource</th><th>Stock</th><th>In/s</th><th>Out/s</th><th>Net</th></tr>${rows}</table>
    <p>Population ${Math.floor(f.pop)}/${f.housing} · Energy ${f.energy.demand}/${f.energy.supply}</p><h3>Trade</h3>${market}`);
}

export function renderPanel(app: App): string {
  switch (app.panel) {
    case 'build': return buildPanel(app);
    case 'building': return buildingPanel(app);
    case 'army': return forcePanel(app, 'land');
    case 'navy': return forcePanel(app, 'sea');
    case 'air': return forcePanel(app, 'air');
    case 'research': return researchPanel(app);
    case 'diplomacy': return diplomacyPanel(app);
    case 'map': return mapPanel(app);
    case 'missions': return missionPanel(app);
    case 'economy': return economyPanel(app);
    default: return '';
  }
}
