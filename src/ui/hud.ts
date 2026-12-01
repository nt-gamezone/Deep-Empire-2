import type { App } from '../core/app';
import { RES_KEYS } from '../core/types';
import { UNITS, BUILDINGS, MISSION_LIST } from '../data';
import { storageLimit } from '../economy/resources';
import { progress } from '../missions/missions';
import { placementError, buildBlocker, relocateCost } from '../buildings/construction';
import { loadable } from '../military/transport';
import { icon } from './icons';
import { bar, btn, clock, costHtml, esc, fmt } from './dom';

export function topBar(app: App): string {
  const g = app.game!, f = g.s.factions[0]!;
  const items = RES_KEYS.map((k) => {
    const net = f.flow.prod[k] - f.flow.cons[k], cap = storageLimit(f, k);
    const state = f.shortages.includes(k) ? 'short' : f.res[k] >= cap - 0.5 ? 'full' : '';
    return `<div class="res ${state}" data-act="panel" data-arg="economy" data-tip="${k}: ${Math.floor(f.res[k])} / ${cap} (${net >= 0 ? '+' : ''}${net.toFixed(1)} per second)">${icon(k)}<b>${fmt(f.res[k])}</b><small class="${net < -0.05 ? 'neg' : ''}">${net >= 0 ? '+' : ''}${net.toFixed(1)}</small></div>`;
  }).join('');
  const energy = f.energy.supply - f.energy.demand;
  return `<div class="resources">${items}
    <div class="res ${f.shortages.includes('workers') ? 'short' : ''}" data-tip="Population ${Math.floor(f.pop)} of ${f.housing} housing">${icon('pop')}<b>${Math.floor(f.pop)}</b><small>/${f.housing}</small></div>
    <div class="res ${energy < 0 ? 'short' : ''}" data-tip="Energy: ${f.energy.demand} used of ${f.energy.supply}">${icon('energy')}<b>${energy >= 0 ? '+' : ''}${energy}</b><small>${f.energy.demand}/${f.energy.supply}</small></div>
  </div>
  <div class="top-actions">
    <span class="clock">${clock(g.s.time)}${app.settings.showFps ? ` · ${app.fps.toFixed(0)} fps · ${app.renderer.drawCalls} dc · ${app.renderer.quality}` : ''}</span>
    ${btn('speed', app.paused ? icon('pause') : `${app.settings.speed}×`, '', { cls: 'sq', tip: 'Game speed' })}
    ${btn('pause', icon('menu'), '', { cls: 'sq', tip: 'Pause menu' })}
  </div>`;
}

export const DOCK: [string, string, string][] = [
  ['build', 'build', 'Build'], ['army', 'army', 'Army'], ['navy', 'navy', 'Navy'], ['air', 'air', 'Air'], ['research', 'tech', 'Research'],
  ['diplomacy', 'diplomacy', 'Diplomacy'], ['map', 'map', 'Map'], ['missions', 'mission', 'Missions'], ['economy', 'economy', 'Economy'],
];
export const dock = (app: App): string =>
  DOCK.map(([id, ic, label]) => btn('panel', `${icon(ic)}<span>${label}</span>`, id, { cls: app.panel === id ? 'dock active' : 'dock' })).join('')
  + btn('focusHome', `${icon('home')}<span>Home</span>`, '', { cls: 'dock' });

export function objective(app: App): string {
  const g = app.game!, m = MISSION_LIST.find((x) => !g.s.missions.includes(x.id));
  if (!m || app.panel || app.placement || app.selection.size) return '';
  return `<button class="objective" data-act="panel" data-arg="missions">${icon('mission')}<span>${esc(m.title)}<em>${Math.min(m.count, progress(g, m))}/${m.count}</em></span></button>`;
}

/** The action strip for placing buildings and commanding units. */
export function contextBar(app: App): string {
  const g = app.game!, f = g.s.factions[0]!;
  const p = app.placement;
  if (p) {
    const d = BUILDINGS[p.type]!, moving = p.moving ? g.building(p.moving) : undefined;
    const error = placementError(g, 0, p.type, p.island, p.tx, p.tz, p.moving) ?? (moving ? null : buildBlocker(g, 0, p.type));
    return `<div class="context"><div class="info"><strong>${moving ? 'Relocate' : 'Place'} ${d.name}</strong>
      ${costHtml(moving ? relocateCost(moving) : d.cost, f)}<span class="${error ? 'bad' : 'good'}">${error ?? 'Valid spot. Tap the ground to move it.'}</span></div>
      <div class="actions">${p.type === 'road' ? '' : btn('rotate', `${icon('rotate')} Rotate`)}${btn('confirm', `${icon('check')} Confirm`, '', { cls: 'gold', off: error })}${btn('cancel', `${icon('close')} ${p.type === 'road' ? 'Done' : 'Cancel'}`)}</div></div>`;
  }
  const units = app.selectedUnits();
  if (!units.length) return '';
  const types = new Map<string, number>();
  for (const u of units) types.set(u.type, (types.get(u.type) ?? 0) + 1);
  const hp = units.reduce((n, u) => n + u.hp / UNITS[u.type]!.hp, 0) / units.length;
  const one = units.length === 1 ? units[0]! : null, d = one ? UNITS[one.type]! : null;
  const carriers = units.filter((u) => UNITS[u.type]!.cargo);
  const air = units.some((u) => UNITS[u.type]!.domain === 'air');
  const detail = d && one
    ? `HP ${Math.ceil(one.hp)}/${d.hp} · ATK ${d.attack} · DEF ${d.defense} · RNG ${d.range} · SPD ${d.speed}${d.fuel ? ` · Fuel ${Math.ceil(one.fuel)}s` : ''}${d.ammo ? ` · Ammo ${Math.floor(one.ammo)}` : ''}${d.cargo ? ` · Cargo ${one.cargo.length}/${d.cargo}` : ''} · ${one.landed ? 'landed' : one.order.kind}`
    : [...types].map(([t, n]) => `${n}× ${UNITS[t]!.name}`).join(', ');
  const hint = app.command ? `Tap ${app.command === 'attack' ? 'an enemy target' : 'a destination'}` : app.multi ? 'Tap your units to add or remove them' : '';
  return `<div class="context"><div class="info"><strong>${d ? d.name : `${units.length} units`}</strong>${bar(hp, 'hp')}<span>${detail}</span>${hint ? `<span class="good">${hint}</span>` : ''}</div>
    <div class="actions">
      ${btn('cmd', 'Move', 'move', { cls: app.command === 'move' ? 'active' : '' })}
      ${btn('cmd', 'Attack', 'attack', { cls: app.command === 'attack' ? 'active' : '' })}
      ${btn('cmd', 'Patrol', 'patrol', { cls: app.command === 'patrol' ? 'active' : '' })}
      ${btn('stop', 'Stop')}
      ${air ? btn('rtb', 'Land') : ''}
      ${carriers.length ? btn('load', 'Load', '', { off: carriers.some((u) => loadable(g, u).length) ? null : 'No ground units within reach' }) + btn('unload', 'Unload', '', { off: carriers.some((u) => u.cargo.length) ? null : 'Nothing aboard' }) : ''}
      ${btn('multi', 'Add', '', { cls: app.multi ? 'active' : '', tip: 'Select several units one by one' })}
      ${btn('deselect', icon('close'), '', { cls: 'sq' })}
    </div></div>`;
}
