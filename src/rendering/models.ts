import { MeshBuilder, TEAM, TEAM_DARK, paint, type Paint } from './meshbuilder';

const wall = paint(0xe8dcc0), wall2 = paint(0xcfc3ad), brick = paint(0xa9573f), wood = paint(0x8a5a33), roofRed = paint(0xb3472f),
  roofBlue = paint(0x34557d), stone = paint(0x8e949b), stoneDark = paint(0x5c636c), concrete = paint(0xb9bdbd), asphalt = paint(0x3f444c),
  steel = paint(0x6f7c8a), dark = paint(0x262b33), glass = paint(0x6fb7d6, 0.5), glow = paint(0x55626d, 0.5), gold = paint(0xe2b64a),
  green = paint(0x4f8f3a), crop = paint(0xd9b64c), leaf = paint(0x2f7d43), leaf2 = paint(0x5b9c3c), pine = paint(0x21603e),
  trunk = paint(0x6b4a2f), soil = paint(0x76512f), white = paint(0xf0f2f4), olive = paint(0x5e6b45), hullRed = paint(0x7e2f28), skin = paint(0xd9a57b);

type Draw = (m: MeshBuilder) => void;

/** Concrete plinth that reaches below the surface so buildings sit cleanly on slopes. */
const base = (m: MeshBuilder, s: number, p: Paint = stone) => m.box(0, -1.6, 0, s, 1.68, s, p);
const house = (m: MeshBuilder, x: number, z: number, w: number, h: number, d: number, roof: Paint) => {
  m.box(x, 0, z, w, h, d, wall).roof(x, h, z, w + 0.16, h * 0.65, d + 0.2, roof);
  m.box(x - w * 0.22, 0.05, z + d / 2, 0.16, 0.34, 0.04, wood).box(x + w * 0.2, h * 0.42, z + d / 2, 0.22, 0.22, 0.04, glass);
  m.box(x + w / 2, h * 0.42, z, 0.04, 0.22, 0.24, glass).box(x - w / 2, h * 0.42, z, 0.04, 0.22, 0.24, glass);
};
const windows = (m: MeshBuilder, x: number, z: number, w: number, d: number, floors: number, step = 0.42) => {
  for (let f = 0; f < floors; f++) {
    for (let i = -1; i <= 1; i++) {
      m.box(x + i * w * 0.28, 0.22 + f * step, z, 0.17, 0.2, d + 0.04, glass);
      m.box(x, 0.22 + f * step, z + i * d * 0.28, w + 0.04, 0.2, 0.17, glass);
    }
  }
};
const flag = (m: MeshBuilder, x: number, y: number, z: number, h = 0.9) => m.box(x, y, z, 0.06, h, 0.06, dark).box(x + 0.26, y + h - 0.3, z, 0.48, 0.28, 0.04, TEAM);
const fence = (m: MeshBuilder, r: number) => { for (let i = -r; i <= r; i += 0.6) for (const [x, z] of [[i, r], [i, -r], [r, i], [-r, i]] as const) m.box(x, 0.08, z, 0.08, 0.3, 0.08, wood); };

export const BUILDING_MODELS: Record<string, Draw> = {
  hq: (m) => {
    base(m, 3.7);
    m.box(0, 0.08, 0, 3, 0.9, 2.4, wall).box(0, 0.98, 0, 3.15, 0.16, 2.55, TEAM).box(0, 1.14, 0, 1.7, 1, 1.5, wall2);
    m.cyl(0, 2.14, 0, 0.95, 0, 0.8, TEAM, 4);
    for (const x of [-1.45, 1.45]) for (const z of [-1.15, 1.15]) m.cyl(x, 0.08, z, 0.36, 0.3, 1.5, stone).cyl(x, 1.58, z, 0.42, 0, 0.55, TEAM);
    for (const x of [-0.7, -0.25, 0.25, 0.7]) m.cyl(x, 0.08, 1.45, 0.08, 0.08, 0.85, white);
    m.box(0, 0.93, 1.42, 1.8, 0.14, 0.4, gold).box(0, 0.08, 1.21, 0.5, 0.65, 0.05, wood);
    windows(m, 0, 0, 1.7, 1.5, 1); flag(m, 0, 2.8, 0, 1);
    for (const x of [-1, 1]) m.box(x, 0.35, 0, 0.3, 0.3, 2.44, glass);
  },
  house: (m) => { base(m, 1.8, green); house(m, -0.1, -0.1, 1.15, 0.75, 0.95, roofRed); m.box(0.25, 0.9, -0.3, 0.18, 0.5, 0.18, brick); m.blob(0.62, 0.3, 0.6, 0.24, 0.28, leaf2); m.box(-0.3, 0.07, 0.65, 0.3, 0.03, 0.5, concrete); flag(m, -0.7, 0.05, 0.62, 0.55); },
  residential: (m) => {
    base(m, 3.7, concrete);
    for (const [x, z, f, roof] of [[-0.9, -0.85, 5, TEAM], [0.95, -0.7, 3, roofBlue], [-0.75, 0.95, 3, roofRed], [0.9, 0.9, 4, TEAM_DARK]] as const) {
      m.box(x, 0.08, z, 1.25, f * 0.42, 1.15, f % 2 ? wall : wall2).box(x, 0.08 + f * 0.42, z, 1.36, 0.14, 1.26, roof);
      windows(m, x, z, 1.25, 1.15, f);
    }
    m.blob(0.05, 0.4, 0.15, 0.32, 0.36, leaf);
  },
  farm: (m) => {
    base(m, 3.7, soil);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) m.cyl(-1.55 + i * 0.42, 0.08, -0.1 + j * 0.37, 0.14, 0, 0.3 + ((i + j) % 3) * 0.05, i < 3 ? crop : leaf2, 4);
    m.box(-0.8, 0.08, -1.1, 1.3, 0.8, 1, brick).roof(-0.8, 0.88, -1.1, 1.45, 0.55, 1.15, TEAM).box(-0.8, 0.08, -0.59, 0.4, 0.5, 0.04, wood);
    m.cyl(1.05, 0.08, -1.1, 0.35, 0.18, 1.8, white).cyl(1.05, 1.88, -1.1, 0.24, 0, 0.35, roofRed);
    fence(m, 1.75);
  },
  lumber: (m) => {
    base(m, 1.8, soil); house(m, -0.25, -0.35, 1.1, 0.6, 0.8, TEAM);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) m.box(-0.45 + j * 0.28 + i * 0.14, 0.08 + i * 0.2, 0.5, 0.24, 0.2, 0.65, i % 2 ? trunk : wood);
    m.cyl(0.62, 0.08, 0.1, 0.17, 0.17, 0.35, trunk).cyl(0.62, 0.43, 0.1, 0.3, 0.3, 0.04, steel, 10);
  },
  mine: (m) => {
    base(m, 1.8, stoneDark);
    m.blob(-0.35, 0.25, -0.35, 0.65, 0.75, stone).blob(0.35, 0.15, -0.5, 0.5, 0.5, stoneDark);
    m.box(-0.25, 0.08, 0.2, 0.52, 0.55, 0.14, dark).box(-0.55, 0.08, 0.28, 0.12, 0.7, 0.14, wood).box(0.05, 0.08, 0.28, 0.12, 0.7, 0.14, wood).box(-0.25, 0.7, 0.28, 0.76, 0.14, 0.18, TEAM);
    m.box(0.45, 0.2, 0.5, 0.42, 0.25, 0.55, steel, 1.2, 1.1).blob(0.45, 0.48, 0.5, 0.18, 0.12, gold).box(0.45, 0.08, 0.35, 0.05, 0.03, 0.9, dark);
  },
  factory: (m) => {
    base(m, 3.7, asphalt);
    m.box(-0.3, 0.08, 0.25, 2.7, 1, 2.1, brick);
    for (let i = 0; i < 3; i++) m.roof(-0.3, 1.08, -0.45 + i * 0.7, 2.7, 0.4, 0.7, i === 1 ? TEAM : steel);
    for (const x of [-1.2, -0.4]) m.cyl(x, 0.08, -1.3, 0.25, 0.19, 2.5, stone).cyl(x, 2.2, -1.3, 0.22, 0.22, 0.2, TEAM);
    m.cyl(1.4, 0.08, -0.9, 0.5, 0.5, 0.9, steel, 9).cyl(1.4, 0.98, -0.9, 0.5, 0, 0.25, dark, 9);
    for (const x of [-1.1, -0.3, 0.5]) m.box(x, 0.4, 1.31, 0.45, 0.35, 0.04, glass);
  },
  oilwell: (m) => {
    base(m, 1.8, asphalt);
    for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]] as const) for (let i = 0; i < 4; i++) m.box(x * (1 - i * 0.2), 0.08 + i * 0.45, z * (1 - i * 0.2), 0.09, 0.47, 0.09, dark);
    for (const y of [0.55, 1.1]) m.box(0, y, 0, 0.85 - y * 0.4, 0.07, 0.85 - y * 0.4, steel);
    m.box(0, 1.85, 0, 0.35, 0.18, 0.35, TEAM).cyl(0.6, 0.08, 0.55, 0.25, 0.25, 0.5, TEAM_DARK).cyl(0, 0.08, 0, 0.07, 0.07, 1.8, steel, 5);
  },
  power: (m) => {
    base(m, 1.8, concrete);
    m.cyl(-0.35, 0.08, -0.25, 0.55, 0.32, 1, white, 9).cyl(-0.35, 1.08, -0.25, 0.32, 0.42, 0.4, white, 9);
    m.box(0.45, 0.08, 0.35, 0.75, 0.65, 0.7, TEAM).box(0.45, 0.73, 0.35, 0.82, 0.1, 0.77, dark).box(0.45, 0.28, 0.72, 0.45, 0.22, 0.04, glow);
    for (const x of [-0.6, -0.25]) m.box(x, 0.08, 0.6, 0.08, 0.75, 0.08, steel).box(x, 0.75, 0.6, 0.3, 0.06, 0.06, gold);
  },
  warehouse: (m) => {
    base(m, 1.8, asphalt);
    m.box(0, 0.08, -0.15, 1.6, 0.75, 1.2, wall2).roof(0, 0.83, -0.15, 1.7, 0.45, 1.3, TEAM).box(0, 0.08, 0.46, 0.6, 0.55, 0.04, dark);
    for (const [x, z, s] of [[-0.55, 0.68, 0.3], [-0.2, 0.72, 0.22], [0.6, 0.68, 0.34]] as const) m.box(x, 0.08, z, s, s, s, wood);
  },
  market: (m) => {
    base(m, 1.8, concrete);
    for (const [x, z, p] of [[-0.45, -0.4, TEAM], [0.45, -0.4, gold], [-0.45, 0.45, white], [0.45, 0.45, TEAM]] as const) {
      for (const dx of [-0.27, 0.27]) m.box(x + dx, 0.08, z, 0.05, 0.55, 0.05, wood);
      m.cyl(x, 0.62, z, 0.46, 0, 0.35, p, 4).box(x, 0.08, z, 0.45, 0.25, 0.28, wood).blob(x, 0.4, z, 0.13, 0.09, crop);
    }
    flag(m, 0, 0.08, 0, 1.2);
  },
  road: (m) => { m.box(0, -0.5, 0, 2, 0.57, 2, asphalt).box(0, 0.075, 0, 0.14, 0.01, 0.8, gold); },
  research: (m) => {
    base(m, 1.8, white);
    m.box(0, 0.08, 0, 1.45, 0.62, 1.25, white).box(0, 0.7, 0, 1.52, 0.1, 1.32, TEAM).blob(-0.1, 0.8, -0.05, 0.55, 0.55, glass, 9);
    m.box(0.55, 0.8, 0.4, 0.07, 0.8, 0.07, steel).blob(0.55, 1.65, 0.4, 0.12, 0.12, gold);
    windows(m, 0, 0, 1.45, 1.25, 1);
  },
  port: (m) => {
    base(m, 3.7, concrete);
    m.box(-0.8, 0.08, -0.8, 1.6, 0.8, 1.2, wall).roof(-0.8, 0.88, -0.8, 1.7, 0.45, 1.3, TEAM);
    for (let i = 0; i < 4; i++) m.box(-1.5 + i, 0.08, 1.2, 0.8, 0.12, 1.2, wood).cyl(-1.5 + i, -1.2, 1.75, 0.1, 0.1, 1.55, trunk, 5);
    m.cyl(1.1, 0.08, -0.9, 0.4, 0.22, 2, white).cyl(1.1, 2.08, -0.9, 0.28, 0.28, 0.3, glow).cyl(1.1, 2.38, -0.9, 0.35, 0, 0.35, TEAM);
    for (const x of [0.2, 0.65]) m.box(x, 0.08, 0.1, 0.4, 0.4, 0.55, x > 0.4 ? TEAM : steel);
  },
  shipyard: (m) => {
    base(m, 3.7, asphalt);
    m.box(0, 0.08, 0.2, 1.2, 0.45, 2.6, hullRed, 1.25, 1.05).box(0, 0.53, 0.2, 1.45, 0.25, 2.7, steel, 1.08, 1).box(0, 0.78, -0.3, 0.6, 0.45, 0.7, white);
    for (const z of [-0.9, 1.1]) { for (const x of [-1.5, 1.5]) m.box(x, 0.08, z, 0.18, 2.2, 0.18, gold); m.box(0, 2.28, z, 3.2, 0.18, 0.22, gold); m.box(0.3, 1.6, z, 0.04, 0.7, 0.04, dark); }
    m.box(-1.25, 0.08, -1.5, 0.9, 0.7, 0.6, TEAM);
  },
  airport: (m) => {
    base(m, 5.7, concrete);
    m.box(0, 0.07, 1.4, 5.4, 0.04, 1.8, asphalt);
    for (let i = -2; i <= 2; i++) m.box(i, 0.11, 1.4, 0.55, 0.01, 0.1, white);
    for (const x of [-1.8, 0]) { m.box(x, 0.08, -1.5, 1.5, 0.55, 1.5, steel).roof(x, 0.63, -1.5, 1.55, 0.65, 1.6, TEAM).box(x, 0.08, -0.73, 1.1, 0.5, 0.04, dark); }
    m.cyl(1.85, 0.08, -1.7, 0.4, 0.28, 2, white).cyl(1.85, 2.08, -1.7, 0.45, 0.55, 0.45, glass, 8).cyl(1.85, 2.53, -1.7, 0.6, 0, 0.25, TEAM, 8);
    m.box(1.9, 0.08, -0.4, 1.1, 0.5, 0.7, wall); windows(m, 1.9, -0.4, 1.1, 0.7, 1);
  },
  base: (m) => {
    base(m, 3.7, soil);
    for (const z of [-1.05, 0.1]) m.box(-0.75, 0.08, z, 1.9, 0.5, 0.8, olive).roof(-0.75, 0.58, z, 2, 0.4, 0.95, TEAM_DARK).box(0.22, 0.08, z, 0.04, 0.38, 0.28, dark);
    m.cyl(1.2, 0.08, -1.05, 0.45, 0.45, 0.1, concrete, 10);
    for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) m.box(1.2 + x, 0.08, 1 + z, 0.08, 1.2, 0.08, wood);
    m.box(1.2, 1.28, 1, 0.7, 0.4, 0.7, olive).cyl(1.2, 1.68, 1, 0.6, 0, 0.4, TEAM, 4);
    for (let i = 0; i < 7; i++) m.box(-1.65 + i * 0.35, 0.08, 1.6, 0.3, 0.2, 0.22, crop);
    flag(m, 0.7, 0.08, -0.4, 1.5);
  },
  turret: (m) => {
    base(m, 1.8, concrete);
    m.cyl(0, 0.08, 0, 0.65, 0.45, 1.25, stone, 8).cyl(0, 1.33, 0, 0.62, 0.62, 0.18, stoneDark, 8).blob(0, 1.7, 0, 0.42, 0.35, TEAM, 8);
    for (const x of [-0.14, 0.14]) m.box(x, 1.65, 0.55, 0.1, 0.1, 0.8, dark);
  },
  bunker: (m) => {
    base(m, 1.8, stoneDark);
    m.box(0, 0.08, 0, 1.75, 0.65, 1.55, concrete, 0.78, 0.78).box(0, 0.4, 0.68, 0.9, 0.15, 0.06, dark).cyl(0, 0.73, -0.1, 0.55, 0.4, 0.4, TEAM, 8);
    m.box(0, 0.85, 0.65, 0.2, 0.2, 1.3, dark); flag(m, -0.55, 0.7, -0.45, 0.7);
  },
};
export const SCAFFOLD: Draw = (m) => {
  for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) m.box(x, 0, z, 0.08, 1.5, 0.08, wood);
  for (const y of [0.7, 1.45]) for (const s of [-0.95, 0.95]) { m.box(0, y, s, 1.98, 0.07, 0.07, gold); m.box(s, y, 0, 0.07, 0.07, 1.98, gold); }
};
/** Small gold pennant shown once per upgrade level above the first. */
export const STAR: Draw = (m) => { m.cyl(0, 0, 0, 0, 0.17, 0.2, gold, 4).cyl(0, 0.2, 0, 0.17, 0, 0.2, gold, 4); };

const soldier = (m: MeshBuilder, x: number, z: number, shield = false) => {
  m.box(x - 0.08, 0, z, 0.1, 0.24, 0.12, dark).box(x + 0.08, 0, z, 0.1, 0.24, 0.12, dark).box(x, 0.24, z, 0.3, 0.34, 0.2, TEAM);
  m.blob(x, 0.7, z, 0.12, 0.12, skin).blob(x, 0.78, z, 0.14, 0.09, olive).box(x + 0.19, 0.3, z + 0.15, 0.05, 0.05, 0.45, dark);
  if (shield) m.box(x - 0.08, 0.15, z + 0.2, 0.36, 0.5, 0.06, steel);
};
const tracks = (m: MeshBuilder, w: number, l: number) => { for (const x of [-w, w]) m.box(x, 0, 0, 0.22, 0.25, l, dark, 1, 0.85); };
const hull = (m: MeshBuilder, l: number, w: number, p: Paint = steel) => {
  m.box(0, -0.15, -l * 0.1, w * 0.75, 0.55, l * 0.75, hullRed, 1.33, 1.02).box(0, 0.4, -l * 0.1, w, 0.14, l * 0.765, p);
  const f = l * 0.28, e = l * 0.58, a = w / 2;
  m.plate([[-a, f], [0, e], [a, f]], 0.54, p);
  m.tri([a, 0.54, f], [0, 0.54, e], [0, -0.15, f], p).tri([0, 0.54, e], [-a, 0.54, f], [0, -0.15, f], p);
};
const gun = (m: MeshBuilder, y: number, z: number, s = 1) => { m.cyl(0, y, z, 0.22 * s, 0.18 * s, 0.2 * s, TEAM).box(0, y + 0.06 * s, z + 0.35 * s, 0.07 * s, 0.07 * s, 0.55 * s, dark); };
const plane = (m: MeshBuilder, l: number, span: number, sweep: number, body: Paint) => {
  m.box(0, -0.15, -l * 0.05, 0.3, 0.3, l * 0.8, body, 0.8, 1).box(0, -0.12, l * 0.43, 0.24, 0.22, l * 0.18, body, 0.3, 0.4);
  m.plate([[-span, -sweep], [-0.1, 0.35], [0.1, 0.35], [span, -sweep], [span, -sweep - 0.22], [0, -0.25], [-span, -sweep - 0.22]], 0, TEAM);
  m.plate([[-span * 0.42, -l * 0.5], [0, -l * 0.28], [span * 0.42, -l * 0.5]], 0.05, TEAM_DARK);
  m.box(0, 0.12, -l * 0.4, 0.06, 0.45, 0.32, TEAM, 1, 0.4).blob(0, 0.16, l * 0.18, 0.13, 0.12, glass);
};

export const UNIT_MODELS: Record<string, Draw> = {
  infantry: (m) => { soldier(m, -0.3, -0.15); soldier(m, 0.3, -0.15); soldier(m, 0, 0.3); },
  guard: (m) => { soldier(m, -0.28, 0.1, true); soldier(m, 0.28, 0.1, true); soldier(m, 0, -0.3); },
  recon: (m) => { for (const x of [-0.35, 0.35]) for (const z of [-0.38, 0.38]) m.box(x, 0, z, 0.17, 0.32, 0.32, dark); m.box(0, 0.18, 0, 0.6, 0.25, 1.1, olive).box(0, 0.43, -0.15, 0.55, 0.22, 0.4, TEAM, 0.8, 0.8).box(0.2, 0.4, -0.45, 0.03, 0.7, 0.03, dark); },
  apc: (m) => { for (const x of [-0.45, 0.45]) for (const z of [-0.5, 0, 0.5]) m.box(x, 0, z, 0.2, 0.36, 0.36, dark); m.box(0, 0.2, 0, 0.85, 0.45, 1.65, olive, 0.8, 0.82).box(0, 0.65, 0, 0.5, 0.2, 0.7, TEAM, 0.85, 0.85).box(0, 0.74, 0.55, 0.07, 0.07, 0.5, dark); },
  tank: (m) => { tracks(m, 0.52, 1.75); m.box(0, 0.18, 0, 0.9, 0.32, 1.6, olive, 0.9, 0.85).box(0, 0.5, -0.1, 0.68, 0.32, 0.75, TEAM, 0.75, 0.75).box(0, 0.6, 0.75, 0.12, 0.12, 1.1, dark).cyl(0.15, 0.82, -0.25, 0.14, 0.14, 0.1, dark); },
  artillery: (m) => { tracks(m, 0.42, 1.3); m.box(0, 0.18, -0.1, 0.75, 0.25, 1.1, olive).box(0, 0.43, -0.3, 0.55, 0.35, 0.5, TEAM); for (let i = 0; i < 6; i++) m.box(0, 0.65 + i * 0.12, 0.05 + i * 0.2, 0.14, 0.14, 0.24, dark); },
  transport: (m) => { hull(m, 3.6, 1.5, olive); m.box(0, 0.54, -1.15, 0.9, 0.7, 0.6, TEAM).box(0, 1.0, -0.83, 0.75, 0.15, 0.05, glass); for (let i = 0; i < 3; i++) m.box(0, 0.54, -0.35 + i * 0.5, 0.9, 0.2, 0.35, wood); },
  patrol: (m) => { hull(m, 2.5, 0.9); m.box(0, 0.54, -0.45, 0.55, 0.4, 0.75, white, 0.85, 0.8).box(0, 0.74, -0.45, 0.58, 0.1, 0.65, glass).box(0, 0.94, -0.5, 0.05, 0.55, 0.05, dark).box(0, 0.94, -0.7, 0.4, 0.12, 0.25, TEAM); gun(m, 0.54, 0.5, 0.8); },
  frigate: (m) => { hull(m, 3.7, 1.15); m.box(0, 0.54, -0.5, 0.75, 0.45, 1.3, concrete, 0.85, 0.9).box(0, 0.99, -0.2, 0.5, 0.35, 0.5, TEAM).box(0, 1.3, -0.25, 0.06, 0.75, 0.06, dark).box(0, 1.75, -0.25, 0.55, 0.06, 0.06, steel); gun(m, 0.54, 0.9); gun(m, 0.54, -1.55); },
  destroyer: (m) => { hull(m, 4.5, 1.3); m.box(0, 0.54, -0.35, 0.85, 0.5, 1.5, concrete, 0.85, 0.9).box(0, 1.04, 0.05, 0.6, 0.45, 0.55, TEAM, 0.8, 0.8); for (const z of [-0.55, -1.0]) m.cyl(0, 1.0, z, 0.18, 0.14, 0.5, dark); gun(m, 0.54, 1.45, 1.2); gun(m, 0.68, 0.8); gun(m, 0.54, -1.8, 1.2); m.box(0, 1.45, 0.05, 0.06, 0.8, 0.06, dark); },
  submarine: (m) => { m.box(0, -0.2, 0, 0.75, 0.55, 2.7, dark, 0.65, 0.9).box(0, -0.15, 1.6, 0.5, 0.4, 0.55, dark, 0.3, 0.2).box(0, -0.15, -1.55, 0.45, 0.35, 0.45, dark, 0.3, 0.2).box(0, 0.35, 0.15, 0.35, 0.5, 0.75, TEAM, 0.75, 0.75).box(0, 0.85, 0.25, 0.06, 0.4, 0.06, steel); },
  carrier: (m) => { hull(m, 6.4, 1.9); m.box(0, 0.68, -0.25, 2.5, 0.18, 5.9, asphalt); for (let i = -4; i <= 4; i++) m.box(-0.25, 0.87, -0.25 + i * 0.6, 0.08, 0.01, 0.35, white); m.box(0.9, 0.86, -0.7, 0.5, 0.75, 1.1, concrete).box(0.9, 1.61, -0.7, 0.55, 0.2, 0.7, TEAM).box(0.9, 1.8, -0.7, 0.06, 0.8, 0.06, dark); for (const z of [-2.4, 1.6]) m.plate([[-1.1, z - 0.3], [-0.75, z + 0.35], [-0.4, z - 0.3]], 0.9, steel); },
  scout: (m) => { plane(m, 1.9, 1.35, 0.1, white); },
  fighter: (m) => { plane(m, 2.1, 1.0, 0.75, steel); },
  bomber: (m) => { plane(m, 2.9, 1.9, 0.6, olive); for (const x of [-0.85, 0.85]) m.box(x, -0.2, -0.15, 0.2, 0.2, 0.65, dark); },
  airlift: (m) => { plane(m, 2.8, 1.7, 0.15, concrete); m.box(0, -0.28, -0.2, 0.5, 0.45, 1.5, concrete, 0.8, 0.9); for (const x of [-0.75, 0.75]) m.box(x, -0.16, 0.1, 0.18, 0.18, 0.55, dark); },
};

export const PROP_MODELS: Record<string, Draw> = {
  pine: (m) => { m.cyl(0, -0.2, 0, 0.1, 0.08, 0.6, trunk, 5).cyl(0, 0.3, 0, 0.65, 0, 0.8, pine, 6).cyl(0, 0.75, 0, 0.5, 0, 0.75, pine, 6).cyl(0, 1.2, 0, 0.33, 0, 0.6, leaf, 6); },
  oak: (m) => { m.cyl(0, -0.2, 0, 0.13, 0.09, 0.9, trunk, 5).blob(0, 1.0, 0, 0.6, 0.55, leaf).blob(0.28, 1.35, 0.1, 0.4, 0.38, leaf2); },
  palm: (m) => { for (let i = 0; i < 4; i++) m.cyl(i * i * 0.025, i * 0.38 - 0.2, 0, 0.1 - i * 0.012, 0.09 - i * 0.012, 0.42, trunk, 5); for (let i = 0; i < 6; i++) { const a = i * 1.047, c = Math.cos(a), s = Math.sin(a); const x = 0.28, y = 1.35; m.tri([x, y, 0], [x + c * 0.75 - s * 0.2, y - 0.18, s * 0.75 + c * 0.2], [x + c * 0.75 + s * 0.2, y - 0.18, s * 0.75 - c * 0.2], leaf2).tri([x, y, 0], [x + c * 0.75 + s * 0.2, y - 0.18, s * 0.75 - c * 0.2], [x + c * 0.75 - s * 0.2, y - 0.18, s * 0.75 + c * 0.2], leaf2); } },
  rock: (m) => { m.blob(0, 0.1, 0, 0.55, 0.42, stone).blob(0.4, 0, 0.25, 0.3, 0.28, stoneDark); },
};
/** Simplified trees used when the camera is far away. */
export const FAR_PROPS: Record<string, Draw> = {
  pine: (m) => { m.cyl(0, 0, 0, 0.6, 0, 1.7, pine, 4); },
  oak: (m) => { m.cyl(0, 0.3, 0, 0.1, 0.65, 0.65, leaf, 4).cyl(0, 0.95, 0, 0.65, 0, 0.65, leaf, 4); },
  palm: (m) => { m.cyl(0, 0, 0, 0.08, 0.08, 1.3, trunk, 3).cyl(0, 1.2, 0, 0.7, 0, 0.25, leaf2, 4); },
  rock: (m) => { m.cyl(0, 0, 0, 0.55, 0, 0.5, stone, 4); },
};
export const WINDMILL: Draw = (m) => { m.box(0, -0.75, 0, 0.14, 1.5, 0.04, wood).box(0, -0.07, 0.02, 1.5, 0.14, 0.04, wood).blob(0, 0, 0.06, 0.1, 0.1, gold); };
export const RADAR: Draw = (m) => { m.box(0, 0, 0, 0.08, 0.3, 0.08, dark).box(0, 0.25, 0, 0.8, 0.3, 0.08, steel, 0.8, 1); };
export const RING: Draw = (m) => {
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, b = ((i + 0.8) / 20) * Math.PI * 2;
    m.quad([Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82], [Math.cos(b) * 0.82, 0, Math.sin(b) * 0.82], [Math.cos(b), 0, Math.sin(b)], TEAM);
  }
};
export const CLOUD: Draw = (m) => { m.blob(0, 0, 0, 3.2, 1.2, white, 8).blob(2.4, -0.2, 0.6, 2.2, 0.9, white, 7).blob(-2.5, -0.15, -0.3, 2.4, 1, white, 7).blob(0.6, 0.7, -0.4, 1.8, 1, white, 7); };
