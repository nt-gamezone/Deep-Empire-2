export interface Settings {
  quality: 'auto' | 'low' | 'medium' | 'high'; master: number; music: number; sfx: number;
  dayNight: boolean; showFps: boolean; speed: number;
}
export const DEFAULTS: Settings = { quality: 'auto', master: 0.8, music: 0.4, sfx: 0.7, dayNight: true, showFps: false, speed: 1 };
export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem('deep-empire:settings') ?? '{}') as Partial<Settings>;
    const merged = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) if (typeof raw[key] === typeof DEFAULTS[key]) Object.assign(merged, { [key]: raw[key] });
    return merged;
  } catch { return { ...DEFAULTS }; }
}
export function storeSettings(s: Settings): void {
  try { localStorage.setItem('deep-empire:settings', JSON.stringify(s)); } catch { /* storage blocked */ }
}
