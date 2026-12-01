import { clamp, lerp } from '../utils/math';
import { invert, lookAt, multiply, normalize, perspective, sub, transform, type Mat4, type Vec3 } from '../rendering/math3d';
import type { Game } from '../world/world';
import { WORLD } from '../world/world';

export const MIN_DIST = 14;
export const MAX_DIST = 330;

/** Orbit camera. Input changes the goal values and the view eases towards them. */
export class Camera {
  x = 0; z = 0; dist = 55; yaw = 0.6; pitch = 0.85;
  goal = { x: 0, z: 0, dist: 55, yaw: 0.6, pitch: 0.85 };
  width = 1; height = 1;
  eye: Vec3 = [0, 40, 40];
  viewProj: Mat4 = new Float32Array(16);
  inverse: Mat4 = new Float32Array(16);

  jump(x: number, z: number, dist = this.goal.dist): void { Object.assign(this.goal, { x, z, dist }); this.clampGoal(); }
  private clampGoal(): void {
    const g = this.goal;
    g.x = clamp(g.x, -WORLD, WORLD); g.z = clamp(g.z, -WORLD, WORLD);
    g.dist = clamp(g.dist, MIN_DIST, MAX_DIST); g.pitch = clamp(g.pitch, 0.38, 1.45);
  }
  /** Moves the focus by a drag expressed in screen pixels. */
  pan(dx: number, dy: number): void {
    const k = (this.goal.dist * 1.0) / this.height;
    const fx = -Math.sin(this.goal.yaw), fz = -Math.cos(this.goal.yaw), rx = -fz, rz = fx;
    const forward = dy / Math.max(0.5, Math.sin(this.goal.pitch));
    this.goal.x += (-dx * rx + forward * fx) * k;
    this.goal.z += (-dx * rz + forward * fz) * k;
    this.clampGoal();
  }
  zoom(factor: number): void { this.goal.dist *= factor; this.clampGoal(); }
  rotate(yaw: number, pitch = 0): void { this.goal.yaw += yaw; this.goal.pitch += pitch; this.clampGoal(); }

  update(dt: number): void {
    const t = 1 - Math.exp(-dt * 12);
    for (const k of ['x', 'z', 'dist', 'yaw', 'pitch'] as const) this[k] = lerp(this[k], this.goal[k], t);
    const flat = Math.cos(this.pitch) * this.dist;
    this.eye = [this.x + Math.sin(this.yaw) * flat, Math.sin(this.pitch) * this.dist + 1, this.z + Math.cos(this.yaw) * flat];
    // portrait screens get a wider vertical field of view so the island still fits
    const aspect = this.width / this.height;
    const fov = aspect < 1 ? 1.05 : 0.75;
    this.viewProj = multiply(perspective(fov, aspect, 1, 1400), lookAt(this.eye, [this.x, 1, this.z]));
    this.inverse = invert(this.viewProj);
  }
  /** World position to CSS pixel coordinates; null when behind the camera. */
  project(x: number, y: number, z: number): [number, number] | null {
    const [cx, cy, , w] = transform(this.viewProj, x, y, z);
    return w <= 0 ? null : [(cx / w * 0.5 + 0.5) * this.width, (0.5 - cy / w * 0.5) * this.height];
  }
  /** The first point where the ray under a screen position meets land or sea. */
  pick(g: Game, sx: number, sy: number): Vec3 | null {
    const nx = (sx / this.width) * 2 - 1, ny = 1 - (sy / this.height) * 2;
    const p = transform(this.inverse, nx, ny, 1);
    const dir = normalize(sub([p[0] / p[3], p[1] / p[3], p[2] / p[3]], this.eye));
    const at = (t: number): Vec3 => [this.eye[0] + dir[0] * t, this.eye[1] + dir[1] * t, this.eye[2] + dir[2] * t];
    const under = (q: Vec3) => q[1] <= Math.max(0, g.heightAt(q[0], q[2]));
    let prev = 0;
    for (let t = 1; t < 900; t += 0.6) {
      if (under(at(t))) {
        let lo = prev, hi = t;
        for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (under(at(mid))) hi = mid; else lo = mid; }
        return at(hi);
      }
      prev = t;
    }
    return null;
  }
}
