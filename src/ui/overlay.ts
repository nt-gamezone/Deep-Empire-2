import type { Camera } from '../camera/camera';
import type { Game } from '../world/world';
import { UNITS, BUILDINGS } from '../data';
import { visible } from '../core/discovery';
import { altitude } from '../combat/combat';
import { maxHp } from '../buildings/construction';
import { CAPTURE_TIME } from '../combat/conquest';

interface Floater { x: number; y: number; z: number; text: string; color: string; life: number }

/** 2D layer above the 3D view: health bars, progress, damage numbers and island labels. */
export class Overlay {
  private floaters: Floater[] = [];
  private ctx: CanvasRenderingContext2D;
  constructor(private canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }

  damage(x: number, y: number, z: number, amount: number, mine: boolean): void {
    if (this.floaters.length > 30) this.floaters.shift();
    this.floaters.push({ x, y: y + 1, z, text: `-${Math.max(1, Math.round(amount))}`, color: mine ? '#ff7a6b' : '#ffe08a', life: 1 });
  }
  clear(): void { this.floaters = []; this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  draw(g: Game, cam: Camera, selected: Set<number>, selectedBuilding: number, dt: number): void {
    const c = this.ctx, dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(cam.width * dpr), h = Math.round(cam.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cam.width, cam.height);
    const meter = (x: number, y: number, z: number, value: number, color: string, width = 28) => {
      const p = cam.project(x, y, z);
      if (!p) return;
      c.fillStyle = 'rgba(5,10,22,.75)'; c.fillRect(p[0] - width / 2 - 1, p[1] - 1, width + 2, 6);
      c.fillStyle = color; c.fillRect(p[0] - width / 2, p[1], width * Math.max(0, Math.min(1, value)), 4);
    };
    const health = (v: number, friendly: boolean) => (!friendly ? '#ff5d4f' : v > 0.55 ? '#58e07a' : v > 0.28 ? '#f5c542' : '#ff6a3d');
    for (const u of g.s.units) {
      const d = UNITS[u.type]!, v = u.hp / d.hp;
      if (!visible(g, u) || (v >= 0.999 && !selected.has(u.id) && u.faction === 0) || cam.dist > 150) continue;
      const y = altitude(g, u) + (u.type === 'carrier' ? 3.2 : 1.9);
      meter(u.x, y, u.z, v, health(v, u.faction === 0), 24);
      if (u.cargo.length) { const p = cam.project(u.x, y + 0.8, u.z); if (p) { c.fillStyle = '#fff'; c.font = 'bold 11px system-ui'; c.textAlign = 'center'; c.fillText(`${u.cargo.length} aboard`, p[0], p[1]); } }
    }
    for (const b of g.s.buildings) {
      if (!g.s.islands[b.island]!.discovered || cam.dist > 150) continue;
      const [x, y, z] = g.buildingPos(b), v = b.hp / maxHp(b), top = y + BUILDINGS[b.type]!.size + 1.8;
      if (b.progress < 1) meter(x, top, z, b.progress, '#f0c14b', 34);
      else if (v < 0.999 || b.id === selectedBuilding) meter(x, top, z, v, health(v, b.faction === 0), 34);
      if (b.queue.length && b.faction === 0) meter(x, top + 0.7, z, 1 - b.queue[0]!.left / UNITS[b.queue[0]!.unit]!.time, '#5ab4ff', 26);
    }
    c.textAlign = 'center';
    for (const isl of g.s.islands) {
      const p = cam.project(isl.cx, 11, isl.cz);
      if (!p) continue;
      if (cam.dist > 100) {
        const label = isl.discovered ? isl.name : 'Unexplored';
        c.font = '600 13px system-ui';
        const tw = c.measureText(label).width + 20;
        c.fillStyle = 'rgba(8,17,38,.82)'; c.fillRect(p[0] - tw / 2, p[1] - 12, tw, 22);
        const owner = isl.discovered && isl.owner >= 0 ? g.s.factions[isl.owner]!.color : [0.75, 0.75, 0.75];
        c.fillStyle = `rgb(${owner.map((n) => Math.round(n! * 255)).join()})`; c.fillRect(p[0] - tw / 2, p[1] + 10, tw, 3);
        c.fillStyle = '#fff'; c.fillText(label, p[0], p[1] + 4);
      }
      if (isl.capture > 0) { meter(isl.cx, 9, isl.cz, isl.capture / CAPTURE_TIME, '#ffb02e', 80); c.fillStyle = '#ffd37a'; c.font = 'bold 12px system-ui'; c.fillText('CAPTURING', p[0], p[1] + 34); }
    }
    this.floaters = this.floaters.filter((f) => (f.life -= dt) > 0);
    c.font = 'bold 13px system-ui';
    for (const f of this.floaters) {
      const p = cam.project(f.x, f.y + (1 - f.life) * 1.5, f.z);
      if (!p) continue;
      c.globalAlpha = Math.min(1, f.life * 2); c.fillStyle = '#000'; c.fillText(f.text, p[0] + 1, p[1] + 1);
      c.fillStyle = f.color; c.fillText(f.text, p[0], p[1]); c.globalAlpha = 1;
    }
  }
}
