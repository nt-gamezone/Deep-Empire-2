const svg = (body: string, color = 'currentColor') => `<svg viewBox="0 0 24 24" aria-hidden="true" style="color:${color}" fill="currentColor">${body}</svg>`;
const line = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;

export const ICONS: Record<string, string> = {
  gold: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#7a5a10" stroke-width="1.6"/>', '#f0c14b'),
  wood: svg('<rect x="3" y="5" width="18" height="6" rx="3"/><rect x="3" y="13" width="18" height="6" rx="3"/><circle cx="6" cy="8" r="1.6" fill="#f0d2a8"/><circle cx="6" cy="16" r="1.6" fill="#f0d2a8"/>', '#b57a45'),
  stone: svg('<path d="M3 18l3-9 6-4 7 5 2 8z"/>', '#aab2bd'),
  steel: svg('<path d="M3 5h18v4h-6v6h6v4H3v-4h6V9H3z"/>', '#8fb3d1'),
  food: svg('<path d="M11 22V9h2v13zM12 10C7 10 6 5 6 3c4 0 6 3 6 7zm0 0c5 0 6-5 6-7-4 0-6 3-6 7zm0 7c-5 0-6-5-6-7 4 0 6 3 6 7zm0 0c5 0 6-5 6-7-4 0-6 3-6 7z"/>', '#e8cf5a'),
  oil: svg('<path d="M12 2s7 8 7 13a7 7 0 01-14 0c0-5 7-13 7-13z"/>', '#9b7be0'),
  research: svg('<path d="M9 2h6v2h-1v5l6 10a2 2 0 01-2 3H6a2 2 0 01-2-3l6-10V4H9z"/>', '#5ad1c8'),
  pop: svg('<circle cx="9" cy="8" r="4"/><path d="M2 21c0-9 14-9 14 0z"/><circle cx="17" cy="9" r="3"/><path d="M16 14c5 0 6 3 6 7h-4z"/>', '#7ee08a'),
  energy: svg('<path d="M14 2L4 14h6l-1 8 11-13h-7z"/>', '#ffd84a'),
  build: svg(line('M14 6l4 4M3 21l9-9M12 5l3-3 7 7-3 3z')),
  army: svg('<path d="M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z"/>'),
  navy: svg(line('M12 8v13M8 11h8M4 14c0 4 4 7 8 7s8-3 8-7') + '<circle cx="12" cy="5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/>'),
  air: svg('<path d="M11 2h2l1 7 8 5v2l-8-2-1 5 3 2v1l-4-1-4 1v-1l3-2-1-5-8 2v-2l8-5z"/>'),
  tech: svg('<path d="M9 2h6v2h-1v5l6 10a2 2 0 01-2 3H6a2 2 0 01-2-3l6-10V4H9z"/>'),
  diplomacy: svg(line('M3 8h5l4-3 4 3h5M3 8v8l4 3 5-4 5 4 4-3V8M8 12l4-3 4 4')),
  map: svg(line('M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15')),
  mission: svg(line('M5 22V3M5 4h13l-3 4 3 4H5')),
  economy: svg(line('M4 20V12M10 20V4M16 20v-9M22 20H2')),
  menu: svg(line('M4 6h16M4 12h16M4 18h16')),
  pause: svg('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'),
  play: svg('<path d="M6 3l15 9-15 9z"/>'),
  rotate: svg(line('M20 11a8 8 0 10-2 6M20 5v6h-6')),
  check: svg(line('M4 13l5 5L20 6')),
  close: svg(line('M5 5l14 14M19 5L5 19')),
  home: svg(line('M3 12l9-9 9 9M6 10v11h12V10')),
};
export const icon = (name: string): string => ICONS[name] ?? '';
