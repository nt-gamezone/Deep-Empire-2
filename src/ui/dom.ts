import { RES_KEYS, type Cost, type Faction } from '../core/types';
import { icon } from './icons';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const fmt = (n: number): string => (n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(Math.floor(n)));
export const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** A button that reports to the app through data attributes (one delegated listener handles all). */
export const btn = (act: string, label: string, arg: string | number = '', opts: { off?: string | null; cls?: string; tip?: string } = {}): string =>
  `<button class="btn ${opts.cls ?? ''}${opts.off ? ' off' : ''}" data-act="${act}" data-arg="${arg}"${opts.off ? ` data-why="${esc(opts.off)}"` : ''}${opts.tip ? ` data-tip="${esc(opts.tip)}"` : ''}>${label}</button>`;

export function costHtml(cost: Cost, f?: Faction): string {
  return `<span class="cost">${RES_KEYS.filter((k) => cost[k]).map((k) => `<i class="${f && f.res[k] < cost[k]! ? 'lack' : ''}" data-tip="${k}">${icon(k)}${cost[k]}</i>`).join('')}</span>`;
}
export const bar = (value: number, cls = ''): string => `<div class="bar ${cls}"><div style="width:${Math.max(0, Math.min(100, value * 100)).toFixed(0)}%"></div></div>`;

/** Patches `from` to match `to` in place, so buttons survive refreshes and no tap or scroll is lost. */
function morph(from: Node, to: Node): void {
  const old = [...from.childNodes], next = [...to.childNodes];
  next.forEach((n, i) => {
    const o = old[i];
    if (!o) from.appendChild(n);
    else if (o.nodeName !== n.nodeName || (o instanceof Element && o.getAttribute('data-act') !== (n as Element).getAttribute('data-act'))) from.replaceChild(n, o);
    else if (o instanceof Element) {
      const e = n as Element;
      for (const { name } of [...o.attributes]) if (!e.hasAttribute(name)) o.removeAttribute(name);
      for (const { name, value } of [...e.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
      // identical subtrees (icons, mostly) need no further work
      if (!o.isEqualNode(e)) morph(o, e);
    } else if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue;
  });
  for (const extra of old.slice(next.length)) from.removeChild(extra);
}

const cache = new WeakMap<Element, string>();
/** Updates markup only when it changed. */
export function setHtml(el: Element, html: string): void {
  if (cache.get(el) === html) return;
  cache.set(el, html);
  const template = document.createElement('template');
  template.innerHTML = html;
  morph(el, template.content);
}

export function toast(text: string, tone: 'info' | 'good' | 'bad' = 'info'): void {
  const host = $('#toasts');
  if ([...host.children].some((c) => c.textContent === text)) return;
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.textContent = text;
  host.appendChild(el);
  while (host.children.length > 3) host.firstElementChild!.remove();
  setTimeout(() => el.remove(), 4200);
}

export function confirmDialog(title: string, text: string, yes = 'Confirm'): Promise<boolean> {
  const host = $('#dialog');
  host.innerHTML = `<div class="card dialog" role="dialog"><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="row"><button class="btn" data-d="0">Cancel</button><button class="btn gold" data-d="1">${esc(yes)}</button></div></div>`;
  host.classList.add('open');
  return new Promise((resolve) => {
    host.onclick = (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
      if (!d) return;
      host.classList.remove('open'); host.innerHTML = ''; host.onclick = null;
      resolve(d.dataset.d === '1');
    };
  });
}

/** Tooltips: hover with a mouse, press and hold on touch screens. */
export function attachTooltips(): void {
  const tip = $('#tooltip');
  let timer = 0;
  const hide = () => { clearTimeout(timer); tip.classList.remove('open'); };
  const show = (el: HTMLElement) => {
    const text = el.dataset.why ?? el.dataset.tip;
    if (!text || !el.isConnected) return;
    tip.textContent = text; tip.classList.add('open');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.top - h - 8 < 6 ? r.bottom + 8 : r.top - h - 8}px`;
  };
  document.addEventListener('pointerover', (e) => {
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-tip],[data-why]');
    if (el && e.pointerType === 'mouse') { clearTimeout(timer); timer = window.setTimeout(() => show(el), 350); }
  });
  document.addEventListener('pointerdown', (e) => {
    hide();
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-tip],[data-why]');
    if (el && e.pointerType !== 'mouse') timer = window.setTimeout(() => show(el), 500);
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse') hide(); });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => setTimeout(hide, 900));
}
