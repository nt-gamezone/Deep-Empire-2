interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s0: number; s1: number; r: number; g: number; b: number; a: number; gravity: number }

/** Fixed-size pool: when full, new particles reuse the oldest slots, so cost stays bounded. */
export class Particles {
  readonly capacity = 900;
  limit = 600;
  private pool: Particle[] = Array.from({ length: 900 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0, s1: 0, r: 1, g: 1, b: 1, a: 1, gravity: 0 }));
  private next = 0;
  readonly buffer = new Float32Array(900 * 8);

  spawn(p: Partial<Particle> & { x: number; y: number; z: number; life: number }): void {
    this.next = (this.next + 1) % this.limit;
    Object.assign(this.pool[this.next]!, { vx: 0, vy: 0, vz: 0, s0: 0.5, s1: 0.5, r: 1, g: 1, b: 1, a: 1, gravity: 0 }, p, { max: p.life });
  }
  smoke(x: number, y: number, z: number, dark = 0.75): void {
    this.spawn({ x, y, z, vx: 0.25 + Math.random() * 0.2, vy: 0.7, vz: Math.random() * 0.2 - 0.1, life: 2.6, s0: 0.35, s1: 1.4, r: dark, g: dark, b: dark, a: 0.55 });
  }
  burst(x: number, y: number, z: number, count: number, speed: number, color: [number, number, number], size = 0.4, life = 0.8): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, u = Math.random(), v = speed * (0.3 + Math.random() * 0.7);
      this.spawn({ x, y, z, vx: Math.cos(a) * v * (1 - u * 0.5), vy: u * v, vz: Math.sin(a) * v * (1 - u * 0.5), life: life * (0.5 + Math.random()), s0: size, s1: size * 0.2, r: color[0], g: color[1], b: color[2], gravity: 4 });
    }
  }
  explosion(x: number, y: number, z: number, big: boolean): void {
    const n = big ? 2 : 1;
    this.burst(x, y + 0.5, z, 18 * n, 4 * n, [1, 0.62, 0.15], 0.8 * n, 0.7);
    this.burst(x, y + 0.5, z, 8 * n, 6, [0.35, 0.3, 0.26], 0.35, 1);
    for (let i = 0; i < 6 * n; i++) this.smoke(x + Math.random() * 2 - 1, y + Math.random(), z + Math.random() * 2 - 1, 0.3);
  }
  /** A glowing tracer travelling from the shooter to the target. */
  tracer(x: number, y: number, z: number, tx: number, ty: number, tz: number, heavy: boolean): void {
    const t = 0.28;
    for (let i = 0; i < 3; i++) {
      this.spawn({ x: x - (tx - x) * i * 0.025, y: y - (ty - y) * i * 0.025, z: z - (tz - z) * i * 0.025, vx: (tx - x) / t, vy: (ty - y) / t, vz: (tz - z) / t, life: t, s0: (heavy ? 0.65 : 0.35) * (1 - i * 0.22), s1: 0.3, r: 1, g: 0.85 - i * 0.2, b: 0.35 });
    }
    this.spawn({ x, y, z, life: 0.12, s0: heavy ? 1.4 : 0.7, s1: 0.2, r: 1, g: 0.8, b: 0.4 });
  }
  /** Advances particles and packs the live ones into the vertex buffer. */
  update(dt: number): number {
    let n = 0;
    for (let i = 0; i < this.limit; i++) {
      const p = this.pool[i]!;
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.life / p.max;
      this.buffer.set([p.x, p.y, p.z, p.s1 + (p.s0 - p.s1) * k, p.r, p.g, p.b, p.a * Math.min(1, k * 2)], n++ * 8);
    }
    return n;
  }
  clear(): void { for (const p of this.pool) p.life = 0; }
}
