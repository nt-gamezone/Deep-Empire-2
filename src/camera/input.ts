import type { Camera } from './camera';

/** Touch, mouse and keyboard gestures: drag to pan, pinch to zoom, twist to rotate, tap to select. */
export function attachInput(el: HTMLElement, cam: Camera, onTap: (x: number, y: number, double: boolean) => void): (dt: number) => void {
  const pointers = new Map<number, { x: number; y: number; sx: number; sy: number; button: number }>();
  let moved = false, started = 0, lastTap = { t: 0, x: 0, y: 0 };
  const keys = new Set<string>();
  const pair = () => {
    const [a, b] = [...pointers.values()] as unknown as [{ x: number; y: number }, { x: number; y: number }];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };
  el.addEventListener('pointerdown', (e) => {
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    if (!pointers.size) { moved = false; started = performance.now(); } else moved = true;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button });
  });
  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const before = pointers.size === 2 ? pair() : null;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.sx, p.y - p.sy) > 10) moved = true;
    if (before) {
      const now = pair();
      if (now.d > 10 && before.d > 10) cam.zoom(before.d / now.d);
      let turn = now.a - before.a;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      cam.rotate(turn, 0);
      // two fingers moving up or down together tilt the view
      cam.rotate(0, (now.my - before.my) * 0.004);
    } else if (pointers.size === 1 && moved) {
      if (p.button === 2 || e.shiftKey) cam.rotate(-dx * 0.006, dy * 0.005);
      else cam.pan(dx, dy);
    }
  });
  const end = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (e.type === 'pointerup' && !pointers.size && !moved && p.button !== 2 && performance.now() - started < 600) {
      const now = performance.now();
      const double = now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
      lastTap = { t: double ? 0 : now, x: e.clientX, y: e.clientY };
      onTap(e.clientX, e.clientY, double);
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => { keys.clear(); pointers.clear(); });
  return (dt: number) => {
    const s = 600 * dt;
    if (keys.has('w') || keys.has('arrowup')) cam.pan(0, s);
    if (keys.has('s') || keys.has('arrowdown')) cam.pan(0, -s);
    if (keys.has('a') || keys.has('arrowleft')) cam.pan(s, 0);
    if (keys.has('d') || keys.has('arrowright')) cam.pan(-s, 0);
    if (keys.has('q')) cam.rotate(1.6 * dt);
    if (keys.has('e')) cam.rotate(-1.6 * dt);
    if (keys.has('+') || keys.has('=')) cam.zoom(1 - dt);
    if (keys.has('-')) cam.zoom(1 + dt);
  };
}
