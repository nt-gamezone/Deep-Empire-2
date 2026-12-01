import type { Game } from '../world/world';
import type { Difficulty, Domain, ResKey, Unit } from './types';
import { newGame } from './newgame';
import { step, STEP } from './sim';
import { visible } from './discovery';
import { Renderer, type Quality } from '../rendering/renderer';
import { Camera } from '../camera/camera';
import { attachInput } from '../camera/input';
import { Audio } from '../audio/audio';
import { BUILDINGS, UNITS } from '../data';
import { GRID, HALF, TILE } from '../terrain/generate';
import { clamp, dist } from '../utils/math';
import { construct, demolish, placementError, relocate, repair, upgrade } from '../buildings/construction';
import { train } from '../military/production';
import { commandAttack, commandMove, setOrder } from '../military/orders';
import { load, unload } from '../military/transport';
import { returnToBase } from '../airforce/air';
import { startResearch } from '../research/research';
import { trade } from '../economy/trade';
import { grant } from '../economy/resources';
import { declareWar, diplomacy, type DiplomacyAction } from '../ai/diplomacy';
import { anchorage } from '../ai/ai';
import { altitude } from '../combat/combat';
import { SaveManager, type Slot, type SlotInfo } from '../save/save';
import { browserStore } from '../save/storage';
import { loadSettings, storeSettings, type Settings } from '../save/settings';
import { $, attachTooltips, confirmDialog, setHtml, toast } from '../ui/dom';
import { contextBar, dock, objective, topBar } from '../ui/hud';
import { renderPanel } from '../ui/panels';
import { renderScreen, type ScreenId } from '../ui/screens';
import { Overlay } from '../ui/overlay';

export interface Placement { type: string; island: number; tx: number; tz: number; rot: number; moving: number }
type Command = 'move' | 'attack' | 'patrol' | null;

/** Connects the simulation to rendering, input, audio, saving and the user interface. */
export class App {
  game: Game | null = null;
  readonly renderer: Renderer;
  readonly camera = new Camera();
  readonly settings: Settings = loadSettings();
  private audio = new Audio(this.settings);
  private saves = new SaveManager(browserStore());
  private overlay: Overlay;
  selection = new Set<number>();
  selectedBuilding = 0;
  placement: Placement | null = null;
  command: Command = null;
  multi = false;
  panel = '';
  tab = '';
  screen: ScreenId = 'menu';
  private screenStack: ScreenId[] = [];
  paused = false;
  fps = 60;
  canContinue = false;
  slotList: SlotInfo[] = [];
  /** true once the player has started or loaded a game (the menu shows a demo world before that) */
  private playing = false;
  private accumulator = 0;
  private uiClock = 0;
  private saveClock = 0;
  private slowTime = 0;
  private autoQuality: Quality;
  private pressing = false;
  private marker: { x: number; z: number; t: number } | null = null;
  private last = performance.now();
  private moveCamera: (dt: number) => void;

  constructor() {
    const view = $<HTMLCanvasElement>('#view');
    this.renderer = new Renderer(view);
    this.overlay = new Overlay($<HTMLCanvasElement>('#overlay'));
    const modest = (navigator.hardwareConcurrency || 4) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3;
    this.autoQuality = modest ? 'low' : 'medium';
    this.applyQuality();
    this.moveCamera = attachInput(view, this.camera, (x, y, double) => void this.tap(x, y, double));
    view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); void this.autosave().finally(() => location.reload()); });
    attachTooltips();
    this.bindUi();
  }

  async start(): Promise<void> {
    this.showMenuWorld();
    await this.refreshSlots();
    this.refresh();
    requestAnimationFrame((t) => this.frame(t));
  }

  private showMenuWorld(): void {
    this.playing = false;
    this.game = newGame('normal', 20260);
    this.renderer.setGame(this.game);
    this.camera.jump(-5, 10, 62);
    this.clearSelection();
  }

  private attach(game: Game): void {
    this.game = game;
    this.playing = true;
    this.renderer.setGame(game);
    this.overlay.clear();
    this.clearSelection();
    this.panel = ''; this.paused = false; this.accumulator = 0; this.saveClock = 0;
    this.screenStack = [];
    this.screen = game.s.result ? 'result' : '';
    this.focusHome();
    Object.assign(this.camera, this.camera.goal);
    this.refresh();
  }

  private bindUi(): void {
    const root = $('#app');
    root.addEventListener('pointerdown', (e) => { this.audio.unlock(); if ((e.target as HTMLElement).closest('#panel,#screens')) this.pressing = true; });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { this.pressing = false; }, 80));
    root.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (!el) return;
      if (el.dataset.why) { toast(el.dataset.why, 'bad'); return; }
      this.audio.play('click');
      void this.act(el.dataset.act!, el.dataset.arg ?? '').then(() => this.refresh());
    });
    root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement, key = el.dataset.set as keyof Settings | undefined;
      if (!key) return;
      const value = el.type === 'checkbox' ? el.checked : key === 'quality' ? el.value : Number(el.value);
      Object.assign(this.settings, { [key]: value });
      storeSettings(this.settings);
      this.audio.apply();
      if (key === 'quality') this.applyQuality();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { void this.autosave(); this.audio.suspend(); }
      else { this.audio.unlock(); this.last = performance.now(); }
    });
    addEventListener('pagehide', () => void this.autosave());
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.playing) return;
      if (this.placement) this.placement = null;
      else if (this.panel) this.panel = '';
      else if (this.selection.size) this.clearSelection();
      else if (this.screen === '') this.show('pause');
      else if (this.screen !== 'result') void this.act('back', '').then(() => this.refresh());
      this.refresh();
    });
    // stop the browser from scrolling or zooming the page itself
    document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.scroll,.resources,#dock,#context,input')) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private applyQuality(): void {
    const q = this.settings.quality === 'auto' ? this.autoQuality : this.settings.quality;
    if (q !== this.renderer.quality) this.renderer.setQuality(q);
  }

  private async refreshSlots(): Promise<void> {
    this.slotList = await this.saves.list();
    this.canContinue = this.slotList.some((s) => s.savedAt);
  }
  async autosave(): Promise<void> {
    if (!this.playing || !this.game) return;
    try { await this.saves.save('auto', this.game); } catch (e) { toast((e as Error).message, 'bad'); }
  }

  private show(screen: ScreenId): void {
    if (screen === this.screen) return;
    this.screenStack.push(this.screen);
    this.screen = screen;
  }

  selectedUnits(): Unit[] {
    return this.game ? this.game.s.units.filter((u) => this.selection.has(u.id) && u.faction === 0) : [];
  }
  private clearSelection(): void { this.selection.clear(); this.selectedBuilding = 0; this.placement = null; this.command = null; this.multi = false; if (this.panel === 'building') this.panel = ''; }
  private focusHome(): void {
    const g = this.game!;
    const home = g.s.buildings.find((b) => b.faction === 0 && b.type === 'hq') ?? g.s.buildings.find((b) => b.faction === 0);
    if (home) { const [x, , z] = g.buildingPos(home); this.camera.jump(x, z + 2, 44); }
  }
  private report(error: string | null, ok?: () => void): void {
    if (error) { toast(error, 'bad'); this.audio.play('bad'); } else ok?.();
  }

  // ----- world interaction -----

  private startPlacement(type: string, moving = 0): void {
    const g = this.game!, size = BUILDINGS[type]!.size;
    const from = moving ? g.building(moving)! : null;
    let isl = g.islandAt(this.camera.goal.x, this.camera.goal.z);
    if (!isl || isl.owner !== 0) isl = g.s.islands.filter((i) => i.owner === 0).sort((a, b) => dist(a.cx, a.cz, this.camera.goal.x, this.camera.goal.z) - dist(b.cx, b.cz, this.camera.goal.x, this.camera.goal.z))[0];
    if (!isl) return;
    // suggest the valid spot closest to the middle of the view
    const cx = clamp(Math.floor((this.camera.goal.x - isl.cx + HALF) / TILE), 0, GRID - size);
    const cz = clamp(Math.floor((this.camera.goal.z - isl.cz + HALF) / TILE), 0, GRID - size);
    let best = { tx: cx, tz: cz }, bd = Infinity;
    for (let z = 0; z <= GRID - size; z++) for (let x = 0; x <= GRID - size; x++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d < bd && !placementError(g, 0, type, isl.id, x, z, moving)) { bd = d; best = { tx: x, tz: z }; }
    }
    this.clearSelection();
    this.panel = '';
    this.placement = { type, island: isl.id, ...best, rot: from?.rot ?? 0, moving };
    const [px, pz] = g.tileCenter(isl.id, best.tx, best.tz, size);
    this.camera.jump(px, pz, Math.min(this.camera.goal.dist, 50));
  }

  private unitAt(sx: number, sy: number): Unit | null {
    const g = this.game!;
    let best: Unit | null = null, bd = 34;
    for (const u of g.s.units) {
      if (!visible(g, u)) continue;
      const p = this.camera.project(u.x, altitude(g, u) + 0.5, u.z);
      if (!p) continue;
      const d = Math.hypot(p[0] - sx, p[1] - sy) - (u.faction === 0 ? 4 : 0);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  private buildingAt(sx: number, sy: number) {
    const g = this.game!, point = this.camera.pick(g, sx, sy);
    const t = point && g.tileAt(point[0], point[2]);
    if (t) {
      const id = g.occupancy(t.island)[t.tz * GRID + t.tx];
      if (id && g.s.islands[t.island]!.discovered) return g.building(id)!;
    }
    // tall models can be tapped above their footprint
    for (const b of g.s.buildings) {
      if (!g.s.islands[b.island]!.discovered || b.type === 'road') continue;
      const [x, y, z] = g.buildingPos(b), p = this.camera.project(x, y + 1, z);
      if (p && Math.hypot(p[0] - sx, p[1] - sy) < 18) return b;
    }
    return undefined;
  }

  private async attackTarget(faction: number, id: number, x: number, z: number): Promise<void> {
    const g = this.game!, f = g.s.factions[faction]!;
    if (f.stance !== 'war') {
      if (!(await confirmDialog('Declare war?', `Attacking will start a war with ${f.name}.`, 'Declare war'))) return;
      declareWar(g, faction);
    }
    const n = commandAttack(g, this.selectedUnits(), id, x, z);
    if (!n) toast('None of the selected units can attack that', 'bad');
    else { this.audio.play('order'); this.marker = { x, z, t: 0.6 }; }
    this.command = null;
  }

  private moveTo(x: number, z: number, kind: 'move' | 'patrol'): void {
    const units = this.selectedUnits();
    const moved = commandMove(this.game!, units, x, z, kind);
    if (!moved) toast(units.some((u) => UNITS[u.type]!.domain === 'land') ? 'Ground units cannot cross water. Use a transport.' : 'Cannot move there', 'bad');
    else {
      this.audio.play('order'); this.marker = { x, z, t: 0.6 };
      if (moved < units.length) toast(`${units.length - moved} unit(s) cannot reach that point`);
    }
    this.command = null;
  }

  private async tap(sx: number, sy: number, double: boolean): Promise<void> {
    const g = this.game;
    if (!g || !this.playing || this.screen) return;
    this.audio.unlock();
    const point = this.camera.pick(g, sx, sy);
    if (this.placement) {
      const p = this.placement, size = BUILDINGS[p.type]!.size;
      const t = point && g.tileAt(point[0], point[2]);
      if (t) Object.assign(p, { island: t.island, tx: t.tx - Math.floor((size - 1) / 2), tz: t.tz - Math.floor((size - 1) / 2) });
      this.refresh();
      return;
    }
    const unit = this.unitAt(sx, sy);
    const building = unit ? undefined : this.buildingAt(sx, sy);
    const mine = this.selectedUnits();
    if (mine.length && this.command === 'attack') {
      const t = unit ?? building;
      if (t && t.faction !== 0) {
        const [x, z] = unit ? [unit.x, unit.z] : [g.buildingPos(building!)[0], g.buildingPos(building!)[2]];
        await this.attackTarget(t.faction, t.id, x, z);
      } else toast('Tap an enemy unit or building');
    } else if (mine.length && this.command && point) {
      this.moveTo(point[0], point[2], this.command === 'patrol' ? 'patrol' : 'move');
    } else if (unit && unit.faction === 0) {
      if (double) {
        for (const u of g.s.units) {
          const p = this.camera.project(u.x, altitude(g, u), u.z);
          if (u.faction === 0 && u.type === unit.type && p && p[0] > 0 && p[1] > 0 && p[0] < this.camera.width && p[1] < this.camera.height) this.selection.add(u.id);
        }
      } else if (this.multi) { if (!this.selection.delete(unit.id)) this.selection.add(unit.id); }
      else { this.selection.clear(); this.selection.add(unit.id); }
      this.selectedBuilding = 0; this.panel = ''; this.audio.play('select');
    } else if (mine.length && unit) {
      await this.attackTarget(unit.faction, unit.id, unit.x, unit.z);
    } else if (mine.length && building && building.faction !== 0 && g.s.factions[building.faction]!.stance !== 'ally') {
      const [x, , z] = g.buildingPos(building);
      await this.attackTarget(building.faction, building.id, x, z);
    } else if (building && (!mine.length || (building.faction === 0 && building.type !== 'road'))) {
      this.clearSelection(); this.selectedBuilding = building.id; this.panel = 'building'; this.audio.play('select');
    } else if (mine.length && point) {
      this.moveTo(point[0], point[2], 'move');
    } else if (unit) {
      const f = g.s.factions[unit.faction]!;
      toast(`${f.name} ${UNITS[unit.type]!.name}: ${Math.ceil(unit.hp)}/${UNITS[unit.type]!.hp} HP`);
    } else { this.clearSelection(); this.panel = ''; }
    this.refresh();
  }

  // ----- button actions -----

  private async act(name: string, arg: string): Promise<void> {
    const g = this.game!;
    const id = Number(arg);
    switch (name) {
      case 'show':
        if (arg === 'load' || arg === 'save') await this.refreshSlots();
        this.show(arg as ScreenId); break;
      case 'back': this.screen = this.screenStack.pop() ?? (this.playing ? '' : 'menu'); break;
      case 'resume': this.screen = ''; this.screenStack = []; break;
      case 'pause': this.show('pause'); break;
      case 'quit':
        await this.autosave(); await this.refreshSlots();
        this.screen = 'menu'; this.screenStack = []; this.panel = ''; this.showMenuWorld(); break;
      case 'start': {
        if (this.canContinue && !(await confirmDialog('Start a new game?', 'The current autosave will be replaced.', 'Start'))) break;
        await this.busy('Raising islands…', () => this.attach(newGame(arg as Difficulty)));
        await this.autosave(); this.canContinue = true;
        toast('Welcome, Governor. Follow the objective at the lower left.', 'good'); break;
      }
      case 'continue': {
        await this.refreshSlots();
        const newest = this.slotList.filter((s) => s.savedAt).sort((a, b) => b.savedAt! - a.savedAt!)[0];
        if (newest) await this.act('loadSlot', newest.slot);
        break;
      }
      case 'loadSlot':
        try {
          const loaded = await this.saves.load(arg as Slot);
          await this.busy('Loading…', () => this.attach(loaded));
          toast('Game loaded', 'good');
        } catch (e) { toast((e as Error).message, 'bad'); }
        break;
      case 'saveSlot': {
        const used = this.slotList.find((s) => s.slot === arg)?.savedAt;
        if (used && !(await confirmDialog('Overwrite save?', 'This slot already holds a game.', 'Overwrite'))) break;
        try { await this.saves.save(arg as Slot, g); toast('Game saved', 'good'); } catch (e) { toast((e as Error).message, 'bad'); }
        await this.refreshSlots(); break;
      }
      case 'deleteSlot':
        if (await confirmDialog('Delete save?', 'This cannot be undone.', 'Delete')) { await this.saves.remove(arg as Slot); await this.refreshSlots(); }
        break;
      case 'fullscreen':
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else { await document.documentElement.requestFullscreen(); await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'); }
        } catch { /* not supported on this device */ }
        break;
      case 'speed':
        if (this.paused) { this.paused = false; this.settings.speed = 1; }
        else if (this.settings.speed >= 3) this.paused = true;
        else this.settings.speed++;
        storeSettings(this.settings); break;
      case 'panel':
        this.placement = null;
        this.panel = this.panel === arg ? '' : arg; this.tab = ''; this.scrollPanelTop(); break;
      case 'closePanel': this.panel = ''; this.selectedBuilding = 0; break;
      case 'tab': this.tab = arg; this.scrollPanelTop(); break;
      case 'focusHome': this.focusHome(); break;
      case 'place': this.startPlacement(arg); break;
      case 'relocate': this.startPlacement(g.building(id)!.type, id); break;
      case 'rotate': if (this.placement) this.placement.rot = (this.placement.rot + 1) % 4; break;
      case 'cancel': this.placement = null; break;
      case 'confirm': {
        const p = this.placement;
        if (!p) break;
        const error = p.moving ? relocate(g, g.building(p.moving)!, p.island, p.tx, p.tz, p.rot) : construct(g, 0, p.type, p.island, p.tx, p.tz, p.rot);
        this.report(error, () => {
          this.audio.play('build');
          // roads are usually laid in long runs, so placement stays active
          if (p.type === 'road') { if (p.rot % 2) p.tz++; else p.tx++; } else this.placement = null;
        });
        break;
      }
      case 'upgrade': this.report(upgrade(g, g.building(id)!), () => this.audio.play('build')); break;
      case 'repair': this.report(repair(g, g.building(id)!), () => this.audio.play('build')); break;
      case 'demolish': {
        const b = g.building(id);
        if (b && (await confirmDialog('Remove building?', `${BUILDINGS[b.type]!.name} will be demolished for a 50% refund.`, 'Remove')) && g.building(id)) {
          this.report(demolish(g, b), () => { this.panel = ''; this.selectedBuilding = 0; });
        }
        break;
      }
      case 'train': { const [b, type] = arg.split(':'); this.report(train(g, g.building(Number(b))!, type!)); break; }
      case 'dequeue': { const job = g.building(id)?.queue.pop(); if (job) grant(g.s.factions[0]!, UNITS[job.unit]!.cost); break; }
      case 'openBuilding': {
        const b = g.building(id)!, [x, , z] = g.buildingPos(b);
        this.clearSelection(); this.selectedBuilding = id; this.panel = 'building'; this.camera.jump(x, z, 40); break;
      }
      case 'pick': {
        const u = g.unit(id);
        if (u) { this.clearSelection(); this.selection.add(id); this.panel = ''; this.camera.jump(u.x, u.z, Math.min(this.camera.goal.dist, 50)); }
        break;
      }
      case 'selectAll': case 'selectCombat': {
        const units = g.s.units.filter((u) => u.faction === 0 && UNITS[u.type]!.domain === (arg as Domain) && (name === 'selectAll' || !UNITS[u.type]!.cargo));
        this.clearSelection(); for (const u of units) this.selection.add(u.id); this.panel = ''; break;
      }
      case 'cmd': this.command = this.command === arg ? null : (arg as Command); this.panel = ''; break;
      case 'stop': for (const u of this.selectedUnits()) setOrder(g, u, { kind: 'idle', x: u.x, z: u.z }); this.command = null; break;
      case 'rtb': for (const u of this.selectedUnits()) if (UNITS[u.type]!.domain === 'air' && !u.landed) { returnToBase(u); u.resume = null; } break;
      case 'load': case 'unload': {
        const errors: string[] = [];
        let done = 0;
        for (const u of this.selectedUnits().filter((x) => UNITS[x.type]!.cargo)) { const e = (name === 'load' ? load : unload)(g, u); if (e) errors.push(e); else done++; }
        if (done) { this.audio.play('order'); toast(name === 'load' ? 'Troops aboard' : 'Troops ashore', 'good'); } else if (errors[0]) this.report(errors[0]);
        break;
      }
      case 'multi': this.multi = !this.multi; break;
      case 'deselect': this.clearSelection(); break;
      case 'research': this.report(startResearch(g, 0, arg)); break;
      case 'buy': case 'sell': this.report(trade(g, arg as ResKey, name)); break;
      case 'diplo': {
        const [f, action] = arg.split(':');
        if ((action === 'war' || action === 'break') && !(await confirmDialog('Are you sure?', action === 'war' ? 'Other empires will trust you less.' : 'Relations will suffer.'))) break;
        this.report(diplomacy(g, Number(f), action as DiplomacyAction)); break;
      }
      case 'goto': { const i = g.s.islands[id]!; this.camera.jump(i.cx, i.cz, 62); this.panel = ''; break; }
      case 'campaign': await this.campaign(id); break;
    }
  }

  /** Sends the selected forces towards an island, attacking its key buildings when at war. */
  private async campaign(island: number): Promise<void> {
    const g = this.game!, isl = g.s.islands[island]!, units = this.selectedUnits();
    if (!units.length) return;
    const owner = isl.owner > 0 ? g.s.factions[isl.owner]! : null;
    const targets = g.s.buildings.filter((b) => b.island === island && (b.type === 'hq' || BUILDINGS[b.type]!.defense));
    const target = targets.find((b) => b.type !== 'hq') ?? targets[0];
    const first = units[0]!;
    const [ax, az] = anchorage(g, isl, first.x, first.z);
    const sailors = units.filter((u) => UNITS[u.type]!.domain === 'sea' && (UNITS[u.type]!.cargo || !target || !owner));
    const fighters = units.filter((u) => !sailors.includes(u));
    let sent = commandMove(g, sailors, ax, az);
    if (target && owner && isl.discovered) {
      const [x, , z] = g.buildingPos(target);
      await this.attackTarget(owner.id, target.id, x, z);
      sent += fighters.filter((u) => u.order.kind === 'attack').length;
    } else sent += commandMove(g, fighters, isl.cx, isl.cz);
    toast(sent ? `${sent} unit(s) heading to ${isl.discovered ? isl.name : 'the unknown island'}` : 'Those units cannot get there. Load ground troops on a transport.', sent ? 'good' : 'bad');
    this.panel = '';
  }

  private async busy(text: string, work: () => void): Promise<void> {
    const el = $('#loading');
    el.querySelector('p')!.textContent = text;
    el.classList.remove('hidden');
    await new Promise((r) => setTimeout(r, 60));
    work();
    el.classList.add('hidden');
  }

  // ----- loop -----

  private events(): void {
    const g = this.game!, p = this.renderer.particles;
    for (const e of g.events) {
      if (e.type === 'notify') { toast(e.text, e.tone); if (e.tone !== 'info') this.audio.play(e.tone); }
      else if (e.type === 'shot') {
        const near = dist(e.tx, e.tz, this.camera.x, this.camera.z) < this.camera.dist + 30;
        p.tracer(e.x, e.y, e.z, e.tx, e.ty, e.tz, e.heavy);
        p.burst(e.tx, e.ty, e.tz, 3, 2, [1, 0.7, 0.3], 0.35, 0.5);
        if (near) { this.audio.play(e.heavy ? 'cannon' : 'shot'); this.overlay.damage(e.tx, e.ty, e.tz, e.damage, e.mine); }
      } else if (e.type === 'explode') {
        p.explosion(e.x, e.y, e.z, e.big);
        if (dist(e.x, e.z, this.camera.x, this.camera.z) < this.camera.dist + 40) this.audio.play('explode');
      } else if (e.type === 'built') { p.burst(e.x, e.y + 1.5, e.z, 18, 3, [1, 0.85, 0.35], 0.4, 0.9); if (e.mine) this.audio.play('built'); }
      else if (e.type === 'result') { this.screen = 'result'; this.screenStack = []; this.panel = ''; this.audio.play(e.result); void this.autosave(); }
    }
    g.events = [];
  }

  private frame(now: number): void {
    const real = Math.max(0, (now - this.last) / 1000), dt = Math.min(0.1, real);
    this.last = now;
    const g = this.game!;
    if (real > 0 && real < 1) this.fps += (1 / Math.max(real, 0.001) - this.fps) * 0.05;
    const running = this.playing && !this.screen && !this.paused && !document.querySelector('#dialog.open');
    if (running) {
      this.accumulator += dt * this.settings.speed;
      for (let i = 0; i < 6 && this.accumulator >= STEP; i++) { step(g); this.accumulator -= STEP; }
      this.accumulator = Math.min(this.accumulator, STEP * 2);
      this.saveClock += dt;
      if (this.saveClock > 30) { this.saveClock = 0; void this.autosave(); }
      // drop to a cheaper preset when the device keeps struggling
      this.slowTime = this.fps < 25 ? this.slowTime + dt : 0;
      if (this.slowTime > 5 && this.settings.quality === 'auto' && this.autoQuality !== 'low') {
        this.autoQuality = this.autoQuality === 'high' ? 'medium' : 'low';
        this.applyQuality(); this.slowTime = 0; toast('Graphics lowered to keep the game smooth');
      }
    }
    for (const id of this.selection) if (!g.unit(id)) this.selection.delete(id);
    if (this.selectedBuilding && !g.building(this.selectedBuilding)) { this.selectedBuilding = 0; if (this.panel === 'building') this.panel = ''; }
    this.events();
    this.camera.width = this.renderer.canvas.clientWidth || 1;
    this.camera.height = this.renderer.canvas.clientHeight || 1;
    if (!this.playing) this.camera.goal.yaw += dt * 0.06;
    else if (!this.screen) this.moveCamera(dt);
    this.camera.update(dt);
    if (this.marker) this.marker.t -= dt;
    const p = this.placement;
    this.renderer.render({
      time: now / 1000, dt: running || !this.playing ? dt * (running ? this.settings.speed : 1) : 0,
      selected: this.selection, selectedBuilding: this.selectedBuilding, dayNight: this.settings.dayNight && this.playing, marker: this.marker,
      ghost: p ? { ...p, valid: !placementError(g, 0, p.type, p.island, p.tx, p.tz, p.moving) } : null,
    }, this.camera);
    if (this.playing) this.overlay.draw(g, this.camera, this.selection, this.selectedBuilding, running ? dt : 0);
    this.uiClock += dt;
    if (this.uiClock > 0.25) { this.uiClock = 0; if (!this.pressing) this.refresh(); }
    requestAnimationFrame((t) => this.frame(t));
  }

  private scrollPanelTop(): void { document.querySelector('#panel .scroll')?.scrollTo(0, 0); }

  refresh(): void {
    const inGame = this.playing;
    $('#hud').classList.toggle('hidden', !inGame);
    if (!inGame) this.overlay.clear();
    if (inGame) {
      setHtml($('#top'), topBar(this));
      setHtml($('#dock'), dock(this));
      setHtml($('#context'), contextBar(this));
      setHtml($('#objective'), objective(this));
      const panel = $('#panel'), html = this.panel ? renderPanel(this) : '';
      panel.classList.toggle('open', !!html);
      $('#hud').classList.toggle('with-panel', !!html);
      if (html) setHtml(panel, html);
    }
    const screens = $('#screens');
    screens.className = this.screen ? `open on-${this.screen}` : '';
    setHtml(screens, this.screen ? renderScreen(this) : '');
  }
}
