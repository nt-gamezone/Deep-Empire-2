import { cross, normalize, sub, type Vec3 } from './math3d';

/** Vertex alpha selects the material: 0 plain, 0.5 night-lit window, 1 team colour. */
export interface Paint { rgb: Vec3; mat: number }
export const paint = (hex: number, mat = 0): Paint => ({ rgb: [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255], mat });
export const TEAM = paint(0xffffff, 1);
export const TEAM_DARK = paint(0xaaaaaa, 1);

/** Accumulates flat-shaded low-poly geometry. */
export class MeshBuilder {
  data: number[] = [];

  tri(a: Vec3, b: Vec3, c: Vec3, p: Paint): this {
    const n = normalize(cross(sub(b, a), sub(c, a)));
    for (const v of [a, b, c]) this.data.push(...v, ...n, ...p.rgb, p.mat);
    return this;
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, p: Paint): this { return this.tri(a, b, c, p).tri(a, c, d, p); }

  /** Box with optional taper of the top face, positioned by its bottom centre. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, p: Paint, taperX = 1, taperZ = 1): this {
    const a = w / 2, b = d / 2, c = a * taperX, e = b * taperZ, t = y + h;
    const v: Vec3[] = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b],
      [x - c, t, z - e], [x + c, t, z - e], [x + c, t, z + e], [x - c, t, z + e]];
    const f = (i: number, j: number, k: number, l: number) => this.quad(v[i]!, v[j]!, v[k]!, v[l]!, p);
    f(4, 7, 6, 5); f(0, 1, 2, 3); f(3, 2, 6, 7); f(1, 0, 4, 5); f(2, 1, 5, 6); f(0, 3, 7, 4);
    return this;
  }
  /** Gabled roof with the ridge running along x. */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, p: Paint): this {
    const a = w / 2, b = d / 2;
    const l: Vec3 = [x - a, y + h, z], r: Vec3 = [x + a, y + h, z];
    this.quad([x - a, y, z + b], [x + a, y, z + b], r, l, p);
    this.quad([x + a, y, z - b], [x - a, y, z - b], l, r, p);
    this.tri([x + a, y, z + b], [x + a, y, z - b], r, p);
    return this.tri([x - a, y, z - b], [x - a, y, z + b], l, p);
  }
  /** Vertical cylinder or cone. */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, p: Paint, sides = 7): this {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2;
      const p0: Vec3 = [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], p1: Vec3 = [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0];
      const q0: Vec3 = [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], q1: Vec3 = [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1];
      if (r1 > 0.001) { this.quad(p0, q0, q1, p1, p); this.tri([x, y + h, z], q1, q0, p); } else this.tri(p0, q0, p1, p);
    }
    return this;
  }
  /** Lumpy low-poly ball. */
  blob(x: number, y: number, z: number, rx: number, ry: number, p: Paint, sides = 6): this {
    const rings = 3;
    const at = (i: number, j: number): Vec3 => {
      const v = (j / rings) * Math.PI - Math.PI / 2, u = (i / sides) * Math.PI * 2 + j * 0.4;
      const wob = j > 0 && j < rings ? 1 + 0.18 * Math.sin((i % sides) * 2.7 + j * 1.9) : 1;
      return [x + Math.cos(v) * Math.cos(u) * rx * wob, y + Math.sin(v) * ry, z + Math.cos(v) * Math.sin(u) * rx * wob];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) {
      if (j > 0) this.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j), p);
      if (j < rings - 1) this.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1), p);
    }
    return this;
  }
  /** Flat polygon strip such as a wing, defined clockwise seen from above; has two faces. */
  plate(points: [number, number][], y: number, p: Paint): this {
    for (let i = 1; i < points.length - 1; i++) {
      const v = [points[0]!, points[i]!, points[i + 1]!].map(([x, z]) => [x, y, z] as Vec3) as [Vec3, Vec3, Vec3];
      this.tri(v[0], v[1], v[2], p).tri(v[0], v[2], v[1], p);
    }
    return this;
  }
}
