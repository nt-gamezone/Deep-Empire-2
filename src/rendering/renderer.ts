import objectVert from '../../shaders/object.vert.glsl';
import objectFrag from '../../shaders/object.frag.glsl';
import depthFrag from '../../shaders/depth.frag.glsl';
import waterVert from '../../shaders/water.vert.glsl';
import waterFrag from '../../shaders/water.frag.glsl';
import skyVert from '../../shaders/sky.vert.glsl';
import skyFrag from '../../shaders/sky.frag.glsl';
import partVert from '../../shaders/particle.vert.glsl';
import partFrag from '../../shaders/particle.frag.glsl';
import { Batch, program, type Program } from './gl';
import { MeshBuilder, paint, TEAM } from './meshbuilder';
import { BUILDING_MODELS, UNIT_MODELS, PROP_MODELS, FAR_PROPS, SCAFFOLD, STAR, WINDMILL, RADAR, RING, CLOUD } from './models';
import { Particles } from './particles';
import { lookAt, multiply, normalize, ortho, type Mat4, type Vec3 } from './math3d';
import type { Camera } from '../camera/camera';
import { Game, WORLD } from '../world/world';
import { BUILDINGS, UNITS } from '../data';
import { GRID, TILE, HALF } from '../terrain/generate';
import { altitude } from '../combat/combat';
import { visible } from '../core/discovery';
import { maxHp } from '../buildings/construction';
import { hash2 } from '../utils/rng';
import { clamp, lerp } from '../utils/math';

export type Quality = 'low' | 'medium' | 'high';
const QUALITY = {
  low: { dpr: 0.85, shadow: 0, water: 80, particles: 220, clouds: 0, detail: false },
  medium: { dpr: 1.35, shadow: 1024, water: 130, particles: 500, clouds: 14, detail: true },
  high: { dpr: 2, shadow: 2048, water: 190, particles: 900, clouds: 24, detail: true },
};
export interface Ghost { type: string; island: number; tx: number; tz: number; rot: number; valid: boolean }
export interface Frame { time: number; dt: number; selected: Set<number>; selectedBuilding: number; ghost: Ghost | null; dayNight: boolean; marker: { x: number; z: number; t: number } | null }

const mesh = (draw: (m: MeshBuilder) => void) => { const m = new MeshBuilder(); draw(m); return m.data; };
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Renderer {
  readonly particles = new Particles();
  quality: Quality = 'medium';
  drawCalls = 0;
  private gl: WebGL2RenderingContext;
  private obj: Program; private depth: Program; private water: Program; private sky: Program; private part: Program;
  private batches = new Map<string, Batch>();
  private terrain: Batch[] = [];
  private grids: Batch[] = [];
  private props: Map<string, Batch>[] = [];
  private farProps: Map<string, Batch>[] = [];
  private propLayout = -1;
  private game: Game | null = null;
  private waterVao: WebGLVertexArrayObject | null = null;
  private waterCount = 0;
  private waterBuffers: WebGLBuffer[] = [];
  private depthTex: WebGLTexture;
  private shadowTex: WebGLTexture | null = null;
  private shadowFbo: WebGLFramebuffer | null = null;
  private dummyShadow: WebGLTexture;
  private partVao: WebGLVertexArrayObject;
  private partBuf: WebGLBuffer;
  private emptyVao: WebGLVertexArrayObject;
  private smokeClock = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', alpha: false });
    if (!gl) throw new Error('This device or browser does not support WebGL 2. Update Chrome and try again.');
    this.gl = gl;
    this.obj = program(gl, objectVert, objectFrag);
    this.depth = program(gl, objectVert, depthFrag);
    this.water = program(gl, waterVert, waterFrag);
    this.sky = program(gl, skyVert, skyFrag);
    this.part = program(gl, partVert, partFrag);
    for (const [prefix, set] of [['b:', BUILDING_MODELS], ['u:', UNIT_MODELS]] as const)
      for (const [id, draw] of Object.entries(set)) this.batches.set(prefix + id, new Batch(gl, mesh(draw)));
    for (const [id, draw] of Object.entries({ scaffold: SCAFFOLD, star: STAR, windmill: WINDMILL, radar: RADAR, ring: RING, cloud: CLOUD }))
      this.batches.set(id, new Batch(gl, mesh(draw)));
    this.batches.set('tile', new Batch(gl, mesh((m) => m.plate([[-0.9, -0.9], [-0.9, 0.9], [0.9, 0.9], [0.9, -0.9]], 0, TEAM))));
    this.depthTex = gl.createTexture()!;
    this.dummyShadow = this.makeShadowTexture(1);
    this.emptyVao = gl.createVertexArray()!;
    this.partVao = gl.createVertexArray()!;
    this.partBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    for (const [loc, off] of [[0, 0], [1, 16]] as const) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, off); }
    gl.bindVertexArray(null);
    this.setQuality('medium');
  }

  private makeShadowTexture(size: number): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  setQuality(q: Quality): void {
    const gl = this.gl, cfg = QUALITY[q];
    this.quality = q;
    this.particles.clear();
    this.particles.limit = cfg.particles;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); this.shadowTex = null; this.shadowFbo = null; }
    if (cfg.shadow) {
      this.shadowTex = this.makeShadowTexture(cfg.shadow);
      this.shadowFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.buildWater(cfg.water);
  }

  private buildWater(n: number): void {
    const gl = this.gl;
    for (const b of this.waterBuffers) gl.deleteBuffer(b);
    if (this.waterVao) gl.deleteVertexArray(this.waterVao);
    // vertices are denser near the camera and stretch out to the horizon
    const verts: number[] = [], idx: number[] = [];
    const warp = (t: number) => Math.sign(t) * (Math.abs(t) * 150 + Math.abs(t) ** 4 * 750);
    for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) verts.push(warp((x / n) * 2 - 1), warp((z / n) * 2 - 1));
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const i = z * (n + 1) + x; idx.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2); }
    this.waterVao = gl.createVertexArray();
    gl.bindVertexArray(this.waterVao);
    const vb = gl.createBuffer()!, ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.waterBuffers = [vb, ib];
    this.waterCount = idx.length;
  }

  /** Builds static geometry for a newly loaded world and frees the previous one. */
  setGame(game: Game): void {
    const gl = this.gl;
    for (const b of [...this.terrain, ...this.grids, ...this.props.flatMap((m) => [...m.values()]), ...this.farProps.flatMap((m) => [...m.values()])]) b.dispose();
    this.game = game;
    this.propLayout = -1;
    this.particles.clear();
    const colors = { sand: paint(0xe5d29a), sand2: paint(0xd6bd83), grass: paint(0x6aa447), grass2: paint(0x548f3c), grass3: paint(0x7fae4c), rock: paint(0x8b8579), rock2: paint(0x6e6a64), peak: paint(0xa9a49a), bed: paint(0x6e8f7a) };
    this.terrain = []; this.grids = []; this.props = []; this.farProps = [];
    for (const isl of game.s.islands) {
      const t = game.terrain[isl.id]!, m = new MeshBuilder(), lines = new MeshBuilder(), V = GRID + 1;
      const at = (x: number, z: number, lift = 0): Vec3 => [x * TILE - HALF, t.heights[z * V + x]! + lift, z * TILE - HALF];
      for (let z = 0; z < GRID; z++) {
        for (let x = 0; x < GRID; x++) {
          const a = at(x, z), b = at(x + 1, z), c = at(x, z + 1), d = at(x + 1, z + 1);
          for (const [i, tri] of [[a, c, b], [b, c, d]].entries()) {
            const [p, q, r] = tri as [Vec3, Vec3, Vec3];
            const h = (p[1] + q[1] + r[1]) / 3;
            const steep = Math.max(p[1], q[1], r[1]) - Math.min(p[1], q[1], r[1]);
            const v = hash2(x * 2 + i, z, isl.seed);
            const col = h < -0.3 ? colors.bed : h < 0.6 ? (v > 0.5 ? colors.sand : colors.sand2)
              : h > 5 ? colors.peak : steep > 1.5 || h > 3.9 ? (v > 0.5 ? colors.rock : colors.rock2)
                : v < 0.33 ? colors.grass : v < 0.66 ? colors.grass2 : colors.grass3;
            m.tri(p, q, r, col);
          }
          if (t.kinds[z * GRID + x] !== 'water') {
            for (const [p, q] of [[a, b], [a, c], [c, d], [b, d]] as [Vec3, Vec3][]) {
              const side: Vec3 = p[0] === q[0] ? [0.04, 0, 0] : [0, 0, 0.04];
              const lift = (v: Vec3, s: number): Vec3 => [v[0] + side[0] * s, v[1] + 0.06, v[2] + side[2] * s];
              lines.quad(lift(p, -1), lift(p, 1), lift(q, 1), lift(q, -1), TEAM).quad(lift(p, -1), lift(q, -1), lift(q, 1), lift(p, 1), TEAM);
            }
          }
        }
      }
      const land = new Batch(gl, m.data); land.add(isl.cx, 0, isl.cz); this.terrain.push(land);
      const grid = new Batch(gl, lines.data); grid.add(isl.cx, 0, isl.cz, 0, 1, 1, [0.85, 0.95, 1]); this.grids.push(grid);
      for (const [list, set] of [[this.props, PROP_MODELS], [this.farProps, FAR_PROPS]] as const)
        list.push(new Map(Object.entries(set).map(([k, d]) => [k, new Batch(gl, mesh(d))])));
    }
    this.buildDepthTexture(game);
  }

  private buildDepthTexture(g: Game): void {
    const gl = this.gl, S = 512, px = new Uint8Array(S * S);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = g.heightAt(((x + 0.5) / S - 0.5) * WORLD * 2, ((z + 0.5) / S - 0.5) * WORLD * 2);
      px[z * S + x] = clamp(((h + 2.5) / 3) * 255, 0, 255);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, S, S, 0, gl.RED, gl.UNSIGNED_BYTE, px);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  private fillProps(g: Game): void {
    for (const isl of g.s.islands) {
      const occ = g.occupancy(isl.id);
      for (const set of [this.props[isl.id]!, this.farProps[isl.id]!]) {
        for (const b of set.values()) b.clear();
        for (const p of g.terrain[isl.id]!.props) {
          if (occ[p.tile]) continue;
          const [x, z] = g.tileCenter(isl.id, p.tile % GRID, Math.floor(p.tile / GRID));
          set.get(p.kind)!.add(x + p.dx, g.heightAt(x + p.dx, z + p.dz) - 0.03, z + p.dz, p.rot, p.scale);
        }
      }
    }
    this.propLayout = g.layout;
  }

  private ghostY(g: Game, f: { island: number; tx: number; tz: number; type: string }): number {
    return g.footprint(f.island, f.tx, f.tz, BUILDINGS[f.type]!.size).avg;
  }

  private fillDynamic(g: Game, f: Frame, cam: Camera): void {
    for (const b of this.batches.values()) b.clear();
    const get = (k: string) => this.batches.get(k)!;
    this.smokeClock += f.dt;
    const puff = this.smokeClock > (this.quality === 'low' ? 0.9 : 0.35);
    if (puff) this.smokeClock = 0;
    for (const b of g.s.buildings) {
      if (!g.s.islands[b.island]!.discovered) continue;
      const d = BUILDINGS[b.type]!, faction = g.s.factions[b.faction]!;
      let [x, y, z] = g.buildingPos(b);
      if (b.type === 'road') y = g.footprint(b.island, b.tx, b.tz, 1).avg + 0.02;
      const heading = (b.rot * Math.PI) / 2;
      const building = b.progress < 1;
      const height = building && !b.upgrading ? 0.12 + 0.88 * b.progress : 1;
      const hit = g.s.time - b.hitAt < 0.25 ? 0.6 : 0;
      get('b:' + b.type).add(x, y, z, heading, 1, height, faction.color, hit);
      if (building) get('scaffold').add(x, y, z, heading, d.size, (0.5 + b.progress * 0.8) / d.size * 1.5, faction.color);
      if (building && puff) this.particles.spawn({ x: x + (Math.random() - 0.5) * d.size * 2, y: y + 0.3, z: z + (Math.random() - 0.5) * d.size * 2, vy: 0.5, life: 0.9, s0: 0.5, s1: 1, r: 0.85, g: 0.75, b: 0.55, a: 0.6 });
      for (let i = 1; i < b.level; i++) get('star').add(x + (i - b.level / 2) * 0.45, y + (d.size === 1 ? 2.3 : 3.6), z, f.time, 1);
      const off = (ox: number, oz: number): [number, number] => [x + Math.cos(heading) * ox + Math.sin(heading) * oz, z - Math.sin(heading) * ox + Math.cos(heading) * oz];
      if (!building || b.upgrading) {
        if (b.type === 'farm') { const [px, pz] = off(1.05, -0.72); get('windmill').add(px, y + 1.65, pz, heading, 1, 1, faction.color, 0, f.time * 1.4); }
        if (b.type === 'base') { const [px, pz] = off(1.2, -1.05); get('radar').add(px, y + 0.18, pz, f.time * 1.5, 1.2, 1, faction.color); }
        if (b.type === 'airport') { const [px, pz] = off(1.85, -1.7); get('radar').add(px, y + 2.75, pz, f.time * 2, 0.8, 1, faction.color); }
        if (puff && b.type === 'factory') for (const ox of [-1.2, -0.4]) { const [px, pz] = off(ox, -1.3); this.particles.smoke(px, y + 2.6, pz, 0.55); }
        if (puff && b.type === 'power') { const [px, pz] = off(-0.35, -0.25); this.particles.smoke(px, y + 1.6, pz, 0.92); }
      }
      const hp = b.hp / maxHp(b);
      if (puff && hp < 0.55) { this.particles.smoke(x, y + 1, z, 0.18); if (hp < 0.3) this.particles.burst(x, y + 0.6, z, 4, 1.2, [1, 0.5, 0.1], 0.6, 0.7); }
      if (f.selectedBuilding === b.id) get('ring').add(x, y + 0.2, z, f.time * 0.5, d.size * 1.6, 1, [1, 0.82, 0.3]);
    }
    for (const u of g.s.units) {
      if (!visible(g, u)) continue;
      const d = UNITS[u.type]!, faction = g.s.factions[u.faction]!;
      const moving = u.path.length > 0;
      let y = altitude(g, u);
      if (d.domain === 'sea') y += Math.sin(f.time * 1.7 + u.id) * 0.05 - (d.stealth && u.revealed <= g.s.time ? 0.25 : 0);
      if (d.domain === 'air' && !u.landed) y += Math.sin(f.time * 2 + u.id) * 0.2;
      if (d.domain === 'land' && moving) y += Math.abs(Math.sin(f.time * 9 + u.id)) * 0.07;
      const roll = d.domain === 'sea' ? Math.sin(f.time * 1.2 + u.id * 2) * 0.03 : d.domain === 'air' && !u.landed ? Math.sin(f.time + u.id) * 0.12 : 0;
      const scale = d.domain === 'land' ? 1.15 : 1;
      get('u:' + u.type).add(u.x, y, u.z, u.heading, scale, 1, faction.color, 0, roll);
      if (puff && d.domain === 'sea' && moving) this.particles.spawn({ x: u.x - Math.sin(u.heading) * 2, y: 0.15, z: u.z - Math.cos(u.heading) * 2, life: 1.8, s0: 0.5, s1: 1.8, a: 0.6 });
      if (puff && u.hp < d.hp * 0.4) this.particles.smoke(u.x, y + 0.6, u.z, 0.25);
      const selected = f.selected.has(u.id);
      if (selected || u.faction !== 0) {
        const ground = d.domain === 'sea' ? 0.18 : d.domain === 'land' ? y + 0.15 : y - 0.35;
        const r = d.domain === 'sea' ? (u.type === 'carrier' ? 3.8 : 2.5) : d.domain === 'air' ? 1.7 : 1.05;
        get('ring').add(u.x, ground, u.z, f.time, selected ? r : r * 0.75, 1, selected ? [1, 0.85, 0.3] : faction.color);
        if (selected && u.order.kind !== 'idle' && u.order.kind !== 'return') get('ring').add(u.order.x, Math.max(0.2, g.heightAt(u.order.x, u.order.z) + 0.2), u.order.z, -f.time, 0.55, 1, u.order.kind === 'attack' ? [1, 0.25, 0.2] : [0.4, 1, 0.55]);
      }
    }
    if (f.marker && f.marker.t > 0) get('ring').add(f.marker.x, Math.max(0.25, g.heightAt(f.marker.x, f.marker.z) + 0.2), f.marker.z, 0, 0.5 + f.marker.t * 2, 1, [0.4, 1, 0.55]);
    // clouds drift slowly and stay below the overview camera
    const clouds = QUALITY[this.quality].clouds;
    for (let i = 0; i < clouds; i++) {
      const x = ((hash2(i, 1, 5) * 500 + f.time * (0.8 + hash2(i, 3, 5))) % 500) - 250, z = hash2(i, 2, 5) * 440 - 220;
      const y = 34 + hash2(i, 4, 5) * 10;
      // hide clouds that would block the view near the focus point
      if (Math.hypot(x - cam.x, z - cam.z) < cam.dist * 0.75 + 12) continue;
      get('cloud').add(x, y, z, i, 0.8 + hash2(i, 6, 5));
    }
  }

  render(f: Frame, cam: Camera): void {
    const g = this.game, gl = this.gl;
    if (!g) return;
    const cfg = QUALITY[this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.dpr);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (this.propLayout !== g.layout) this.fillProps(g);
    this.fillDynamic(g, f, cam);

    // a full day lasts eight minutes and nights stay bright enough to play
    const day = f.dayNight ? ((g.s.time / 480) + 0.12) % 1 : 0.18;
    const elevation = Math.sin(day * Math.PI * 2);
    const night = clamp((0.15 - elevation) * 2.2, 0, 1);
    const dusk = clamp(1 - Math.abs(elevation - 0.12) * 3.5, 0, 1);
    const sunDir = normalize([Math.cos(day * 6.283) * 0.75, Math.max(0.3, Math.abs(elevation)), 0.45]);
    const sun = mix3(mix3([0.92, 0.84, 0.68], [1.0, 0.55, 0.28], dusk * 0.8), [0.34, 0.44, 0.7], night);
    const skyC = mix3([0.42, 0.5, 0.62], [0.29, 0.35, 0.56], night);
    const groundC = mix3([0.3, 0.26, 0.2], [0.17, 0.18, 0.28], night);
    const fogC = mix3(mix3([0.7, 0.83, 0.93], [0.95, 0.66, 0.5], dusk * 0.6), [0.07, 0.1, 0.2], night);
    const fog: [number, number] = [cam.dist * 1.3 + 70, cam.dist * 2 + 360];

    const range = clamp(cam.dist * 0.75, 28, 130);
    const light: Mat4 = multiply(ortho(range, 1, 400), lookAt([cam.x + sunDir[0] * 180, sunDir[1] * 180, cam.z + sunDir[2] * 180], [cam.x, 0, cam.z]));
    const far = cam.dist > 85;
    const onScreen = (id: number) => { const i = g.s.islands[id]!; return Math.hypot(i.cx - cam.x, i.cz - cam.z) < cam.dist * 2.2 + 90; };
    let calls = 0;
    const solids = (shadowPass: boolean, prog: Program) => {
      gl.uniform1f(prog.u('uDetail'), 1);
      for (const [i, t] of this.terrain.entries()) if (onScreen(i)) calls += t.draw();
      gl.uniform1f(prog.u('uDetail'), 0);
      for (const isl of g.s.islands) {
        if (!onScreen(isl.id)) continue;
        const set = far || this.quality === 'low' || Math.hypot(isl.cx - cam.x, isl.cz - cam.z) > 90 ? this.farProps[isl.id]! : this.props[isl.id]!;
        for (const b of set.values()) calls += b.draw();
      }
      for (const [key, b] of this.batches) {
        if (key === 'ring' || key === 'tile' || key === 'cloud') continue;
        if (shadowPass && key === 'star') continue;
        calls += b.draw();
      }
    };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    if (this.shadowFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, cfg.shadow, cfg.shadow);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u('uViewProj'), false, light);
      gl.uniformMatrix4fv(this.depth.u('uLight'), false, light);
      solids(true, this.depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const common = (p: Program) => {
      gl.uniform3fv(p.u('uSunDir'), sunDir); gl.uniform3fv(p.u('uSunColor'), sun); gl.uniform3fv(p.u('uSkyColor'), skyC);
      gl.uniform3fv(p.u('uFogColor'), fogC); gl.uniform3fv(p.u('uEye'), cam.eye); gl.uniform2fv(p.u('uFog'), fog);
    };
    // sky
    gl.depthMask(false);
    gl.useProgram(this.sky.p); common(this.sky);
    gl.uniformMatrix4fv(this.sky.u('uInverse'), false, cam.inverse);
    gl.uniform1f(this.sky.u('uTime'), f.time); gl.uniform1f(this.sky.u('uNight'), night);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); calls++;
    gl.depthMask(true);

    gl.useProgram(this.obj.p); common(this.obj);
    gl.uniform3fv(this.obj.u('uGroundColor'), groundC);
    gl.uniformMatrix4fv(this.obj.u('uViewProj'), false, cam.viewProj);
    gl.uniformMatrix4fv(this.obj.u('uLight'), false, light);
    gl.uniform1f(this.obj.u('uNight'), night);
    gl.uniform1f(this.obj.u('uShadowOn'), this.shadowTex ? 1 : 0);
    gl.uniform1f(this.obj.u('uShadowTexel'), 1 / (cfg.shadow || 1));
    gl.uniform1f(this.obj.u('uUnlit'), 0);
    gl.uniform4f(this.obj.u('uGhost'), 0, 0, 0, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex ?? this.dummyShadow);
    gl.uniform1i(this.obj.u('uShadowMap'), 1);
    gl.activeTexture(gl.TEXTURE0);
    solids(false, this.obj);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.water.p); common(this.water);
    gl.uniformMatrix4fv(this.water.u('uViewProj'), false, cam.viewProj);
    gl.uniform1f(this.water.u('uTime'), f.time); gl.uniform1f(this.water.u('uWorld'), WORLD);
    gl.uniform2f(this.water.u('uCenter'), cam.x, cam.z);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex); gl.uniform1i(this.water.u('uDepth'), 0);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.waterVao); gl.drawElements(gl.TRIANGLES, this.waterCount, gl.UNSIGNED_INT, 0); calls++;
    gl.enable(gl.CULL_FACE);

    gl.useProgram(this.obj.p);
    // placement preview
    if (f.ghost) {
      const gh = f.ghost, size = BUILDINGS[gh.type]!.size;
      const tint: [number, number, number] = gh.valid ? [0.25, 1, 0.45] : [1, 0.22, 0.18];
      gl.uniform1f(this.obj.u('uUnlit'), 1);
      calls += this.grids[gh.island]!.draw();
      gl.disable(gl.DEPTH_TEST);
      const tiles = this.batches.get('tile')!;
      for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        const [px, pz] = g.tileCenter(gh.island, gh.tx + x, gh.tz + z);
        tiles.add(px, g.heightAt(px, pz) + 0.15, pz, 0, 1, 1, tint);
      }
      calls += tiles.draw();
      gl.enable(gl.DEPTH_TEST);
      gl.uniform1f(this.obj.u('uUnlit'), 0);
      gl.uniform4f(this.obj.u('uGhost'), tint[0], tint[1], tint[2], 0.72);
      const model = this.batches.get('b:' + gh.type)!;
      model.clear();
      const [px, pz] = g.tileCenter(gh.island, gh.tx, gh.tz, size);
      model.add(px, this.ghostY(g, gh) + 0.05, pz, (gh.rot * Math.PI) / 2, 1, 1, g.s.factions[0]!.color);
      calls += model.draw();
      gl.uniform4f(this.obj.u('uGhost'), 0, 0, 0, 0);
    }
    gl.uniform4f(this.obj.u('uGhost'), 1, 1, 1, 0.82);
    calls += this.batches.get('cloud')!.draw();
    gl.uniform4f(this.obj.u('uGhost'), 0, 0, 0, 0);
    gl.uniform1f(this.obj.u('uUnlit'), 1);
    gl.disable(gl.CULL_FACE);
    calls += this.batches.get('ring')!.draw();
    gl.uniform1f(this.obj.u('uUnlit'), 0);

    const count = this.particles.update(f.dt);
    if (count) {
      gl.depthMask(false);
      gl.useProgram(this.part.p);
      gl.uniformMatrix4fv(this.part.u('uViewProj'), false, cam.viewProj);
      gl.uniform1f(this.part.u('uScale'), h * 1.1);
      gl.bindVertexArray(this.partVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.particles.buffer.subarray(0, count * 8), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, count); calls++;
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    this.drawCalls = calls;
  }
}
