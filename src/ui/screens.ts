import type { App } from '../core/app';
import type { SlotInfo } from '../save/save';
import { btn, clock, esc } from './dom';

export type ScreenId = 'menu' | 'new' | 'load' | 'save' | 'settings' | 'help' | 'pause' | 'result' | '';

const card = (title: string, body: string, back = true) => `<div class="card"><h2>${title}</h2><div class="scroll">${body}</div>${back ? btn('back', 'Back') : ''}</div>`;
const SLOT_NAMES = { auto: 'Autosave', slot1: 'Slot 1', slot2: 'Slot 2', slot3: 'Slot 3' } as const;

function slots(list: SlotInfo[], saving: boolean): string {
  return list.filter((s) => !saving || s.slot !== 'auto').map((s) => {
    const info = s.error ? `<span class="bad">${esc(s.error)}</span>` : s.savedAt ? `${new Date(s.savedAt).toLocaleString()} · played ${clock(s.time!)} · ${s.islands} island(s)` : 'Empty';
    const used = !!(s.savedAt || s.error);
    return `<article class="item slim"><div><h4>${SLOT_NAMES[s.slot]}</h4><p>${info}</p></div><div class="row">
      ${saving ? btn('saveSlot', 'Save', s.slot, { cls: 'gold' }) : btn('loadSlot', 'Load', s.slot, { cls: 'gold', off: s.savedAt ? null : s.error ?? 'Empty slot' })}
      ${used ? btn('deleteSlot', 'Delete', s.slot, { cls: 'danger' }) : ''}</div></article>`;
  }).join('');
}

export function renderScreen(app: App): string {
  const s = app.settings;
  switch (app.screen) {
    case 'menu': return `<div class="menu"><h1>DEEP<span>EMPIRE</span></h1><p>Build your island. Command the sea and sky.</p>
      ${btn('continue', 'Continue', '', { cls: 'gold', off: app.canContinue ? null : 'No saved game yet' })}${btn('show', 'New Game', 'new', { cls: app.canContinue ? '' : 'gold' })}
      ${btn('show', 'Load Game', 'load')}${btn('show', 'Settings', 'settings')}${btn('show', 'How to Play', 'help')}</div>`;
    case 'new': return card('New Game', `<p>Choose a difficulty. Starting a game replaces the autosave; manual slots are kept.</p>
      <article class="item"><div><h4>Easy</h4><p>Slower rivals, long peace.</p></div>${btn('start', 'Start', 'easy', { cls: 'gold' })}</article>
      <article class="item"><div><h4>Normal</h4><p>About 8 minutes before rivals may attack.</p></div>${btn('start', 'Start', 'normal', { cls: 'gold' })}</article>
      <article class="item"><div><h4>Hard</h4><p>Rich, aggressive rivals.</p></div>${btn('start', 'Start', 'hard', { cls: 'gold' })}</article>`);
    case 'load': return card('Load Game', slots(app.slotList, false));
    case 'save': return card('Save Game', slots(app.slotList, true));
    case 'settings': {
      const range = (key: 'master' | 'music' | 'sfx', label: string) => `<label>${label}<input type="range" min="0" max="1" step="0.05" value="${s[key]}" data-set="${key}"></label>`;
      return card('Settings', `<label>Graphics<select data-set="quality">${(['auto', 'low', 'medium', 'high'] as const).map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
        <label>Game speed<select data-set="speed">${[1, 2, 3].map((n) => `<option value="${n}" ${s.speed === n ? 'selected' : ''}>${n}×</option>`).join('')}</select></label>
        ${range('master', 'Master volume')}${range('music', 'Music volume')}${range('sfx', 'Effects volume')}
        <label>Day and night cycle<input type="checkbox" data-set="dayNight" ${s.dayNight ? 'checked' : ''}></label>
        <label>Show performance info<input type="checkbox" data-set="showFps" ${s.showFps ? 'checked' : ''}></label>
        ${btn('fullscreen', 'Toggle full screen')}`);
    }
    case 'help': return card('How to Play', `<h3>Controls</h3><p><b>Drag</b> to move the camera. <b>Pinch</b> to zoom, <b>twist</b> to rotate, slide two fingers up or down to tilt.<br>Mouse: drag, wheel, right-drag to rotate. Keys: WASD, Q/E, +/−, Esc.</p>
      <h3>Build</h3><p>Open Build, pick a structure, tap the ground, then Confirm. Roads next to buildings add 12% output. Watch energy, workers and food.</p>
      <h3>Command</h3><p>Tap your unit to select it, then tap the ground to move or an enemy to attack. Double-tap selects all units of that type on screen. Use Add to pick several.</p>
      <h3>Conquer</h3><p>Research and build a Port. Put troops near the shore, select the Landing Ship and press Load. Sail to an island and press Unload. Destroy the Command Center and towers, then hold the island for 10 seconds.</p>
      <h3>Win</h3><p>Eliminate every rival, or own 3 islands while all survivors are your allies. You lose when you hold no island.</p>`);
    case 'pause': return card('Paused', `<div class="menu">${btn('resume', 'Resume', '', { cls: 'gold' })}${btn('show', 'Save Game', 'save')}${btn('show', 'Load Game', 'load')}${btn('show', 'Settings', 'settings')}${btn('show', 'How to Play', 'help')}${btn('quit', 'Main Menu')}</div>`, false);
    case 'result': {
      const g = app.game!, won = g.s.result === 'victory';
      return `<div class="card result ${won ? 'win' : 'lose'}"><h1>${won ? 'VICTORY' : 'DEFEAT'}</h1><p>${won ? 'The seas are yours.' : 'Your last island has fallen.'}</p>
        <ul class="facts"><li>Time <b>${clock(g.s.time)}</b></li><li>Enemy targets destroyed <b>${g.s.stats.kills}</b></li><li>Units lost <b>${g.s.stats.losses}</b></li><li>Missions <b>${g.s.missions.length}</b></li></ul>
        ${btn('show', 'New Game', 'new', { cls: 'gold' })}${btn('quit', 'Main Menu')}</div>`;
    }
    default: return '';
  }
}
