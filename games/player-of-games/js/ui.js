// DOM helpers, icons and the shared overlay pieces.
import { T } from '../core/tuning.js';

export const $ = id => document.getElementById(id);
export const ui = { sound: null, stage: null, fast: false };
const sfx = (n, g) => ui.sound?.play(n, g);

/** h('div.cls#id', {attrs}, ...children) */
export function h(sel, a, ...kids) {
  if (a === null || a === undefined || typeof a !== 'object' || a instanceof Node || Array.isArray(a)) { if (a !== null && a !== undefined) kids.unshift(a); a = {}; }
  const [tag, ...rest] = sel.split(/(?=[.#])/);
  const el = document.createElement(tag || 'div');
  for (const r of rest) if (r.length > 1) { if (r[0] === '.') el.classList.add(r.slice(1)); else el.id = r.slice(1); }
  for (const k in a) {
    const v = a[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'onclick') el.addEventListener('click', e => { if (el.disabled) return; if (a.snd !== 'none') sfx(a.snd || 'ui'); v(e); });
    else if (k === 'snd') continue;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) el.style.setProperty(s, v[s]);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'cls') el.className = (el.className + ' ' + v).trim();
    else if (k === 'data') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
export function add(el, kids) { for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false && k !== '') el.append(k instanceof Node ? k : String(k)); return el; }
export const fill = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };
/** Like fill, but leaves alone whatever would come out the same, so a press under way is not lost.
 * Handlers must read live state. */
export function refill(el, ...kids) {
  const next = kids.flat(9).filter(k => k instanceof Node);
  const sync = (box, list) => {
    const old = [...box.children];
    if (old.length !== list.length || old.some((o, i) => o.tagName !== list[i].tagName || o.id !== list[i].id)) { box.replaceChildren(...list); return; }
    old.forEach((o, i) => {
      const n = list[i]; if (o.outerHTML === n.outerHTML) return;
      if (o.tagName === 'DIV' && o.className === n.className && o.getAttribute('style') === n.getAttribute('style') && o.children.length && o.childNodes.length === o.children.length && n.childNodes.length === n.children.length) sync(o, [...n.children]);
      else o.replaceWith(n);
    });
  };
  sync(el, next); return el;
}
export const btn = (label, fn, o = {}) => h('button' + (o.cls ? '.' + o.cls.split(' ').join('.') : ''), { id: o.id, onclick: fn, disabled: o.disabled, title: o.title, 'aria-label': o.aria, 'aria-pressed': o.pressed === undefined ? undefined : String(o.pressed), snd: o.snd, data: o.data, style: o.style }, o.icon ? icon(o.icon) : null, label);

// 24x24 stroke icons
const I = {
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  sword: 'M20 4l-1 5L9 19l-4-4L15 5zM4 14l6 6M3 21l3-3',
  seed: 'M12 21v-9M12 12C12 7 8 5 4 5c0 5 3 7 8 7zM12 14c0-4 3-6 8-6 0 4-3 6-8 6z',
  drop: 'M12 3s7 8 7 12a7 7 0 01-14 0c0-4 7-12 7-12z',
  moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  press: 'M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 12h7M7 15h4',
  hands: 'M3 12l5-5 4 2 4-2 5 5-7 7h-4zM9 13l3 3M12 11l3 3',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  fire: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-2 1-5 1-8z',
  water: 'M3 9c3-3 6 3 9 0s6-3 9 0M3 15c3-3 6 3 9 0s6-3 9 0',
  earth: 'M2 19l7-12 4 6 3-4 6 10z',
  air: 'M3 9h11a3 3 0 10-3-3M3 13h15a3 3 0 11-3 3M3 17h7',
  life: 'M12 21C5 17 4 10 12 3c8 7 7 14 0 18zM12 21V9M12 14l3-3M12 17l-3-3',
  surge: 'M13 2L5 14h6l-1 8 9-13h-6z',
  ambush: 'M4 20h16M6 20l2-8 2 5 2-9 2 9 2-5 2 8',
  sway: 'M7 8a5 5 0 019-2l2 2M18 4v4h-4M17 16a5 5 0 01-9 2l-2-2M6 20v-4h4',
  dread: 'M12 3a8 8 0 00-8 8c0 3 2 4 3 5v4h10v-4c1-1 3-2 3-5a8 8 0 00-8-8zM9 11v1M15 11v1M10 20v-3M14 20v-3',
  muster: 'M6 21V3M6 4h12l-3 4 3 4H6',
  stride: 'M5 6l6 6-6 6M13 6l6 6-6 6',
  crown: 'M3 8l5 4 4-7 4 7 5-4-2 11H5z',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z',
  fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  rotl: 'M4 12a8 8 0 108-8H8M11 1L8 4l3 3', rotr: 'M20 12a8 8 0 11-8-8h4M13 1l3 3-3 3',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  target: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 1v5M12 18v5M1 12h5M18 12h5',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
  check: 'M5 12l5 5 9-10',
  hex: 'M12 2l9 5v10l-9 5-9-5V7zM12 8l4 2v4l-4 2-4-2v-4z',
  live: 'M12 10a2 2 0 100 4 2 2 0 000-4zM7 7a7 7 0 000 10M17 7a7 7 0 010 10M4 4a11 11 0 000 16M20 4a11 11 0 010 16',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5',
  cards: 'M8 4h11v15H8zM5 7v14h11',
  focus: 'M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3z',
  heart: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z',
  hourglass: 'M6 3h12M6 21h12M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9',
  fist: 'M7 11V7a2 2 0 014 0v3-4a2 2 0 014 0v4-2a2 2 0 014 0v6c0 4-3 7-7 7s-7-3-7-7v-2a2 2 0 012-1z',
  cloth: 'M5 4c3 2 5-2 7 0s4 2 7 0v14c-3 2-5-2-7 0s-4 2-7 0z',
  stone: 'M4 16l3-8 7-3 6 6-1 7-9 2z',
  cup: 'M6 4h12l-2 16H8zM7 9h10',
  fleet: 'M12 2l5 14-5-3-5 3zM8 18l-2 4M16 18l2 4',
  coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v10M9 9.5h4.5a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3H15',
  skip: 'M5 5l9 7-9 7zM18 5v14',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  laurel: 'M12 21C6 19 3 13 5 5M12 21c6-2 9-8 7-16M5 9l3 1M5 13l3 0M7 17l3-1M19 9l-3 1M19 13h-3M17 17l-3-1',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  next: 'M5 12h14M13 6l6 6-6 6',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
};
export function icon(n, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic ' + cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', I[n] || I.hex); s.append(p); return s;
}
export const CARD_ICONS = ['surge', 'ambush', 'sway', 'dread', 'muster', 'stride', 'fire', 'water', 'earth', 'air', 'life'];
export const EL_ICONS = ['fire', 'water', 'earth', 'air', 'life'];
export const ibtn = (ic, label, fn, o = {}) => btn(null, fn, { ...o, icon: ic, aria: label, title: o.title || label, cls: 'ib ' + (o.cls || '') });

// ------------------------------------------------------------------ toasts, banners, floats
export function toast(text, o = {}) {
  const box = $('toasts'); if (!box) return;
  const t = h('div.toast', { cls: o.kind || '' }, o.icon ? icon(o.icon) : null, h('div', o.title ? h('b', o.title) : null, h('span', text)));
  box.append(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, (o.s || T.toastS) * 1000);
}
let bannerT = 0;
export function banner(title, sub = '', o = {}) {
  const b = $('banner'), home = document.body.dataset.screen === 'play' || !$('hud').hidden ? $('h-note') : $('game');
  if (b.parentNode !== home) home.append(b);
  fill(b, o.kicker ? h('div.kicker', o.kicker) : null, h('div.bt', title), sub ? h('div.bs', sub) : null);
  b.className = ''; void b.offsetWidth; b.style.animationDuration = (o.s || 1.6) + 's'; b.className = 'show ' + (o.kind || '');
  if (o.col) b.style.setProperty('--c', o.col); else b.style.removeProperty('--c');
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.className = ''; }, (o.s || 1.6) * 1000);
}
export const clearBanner = () => { clearTimeout(bannerT); $('banner').className = ''; };

// Outcomes of fights and finds are reported at the edge of the screen; the board itself carries only marks.
const floats = [];
export function float(v, text, kind = '', col) {
  if (floats.length > 3) floats.shift().el.remove();
  const el = h('div.float', { cls: kind, style: col ? { '--c': col } : null }, text); $('h-feed').append(el);
  floats.push({ el, t: 0 });
}
export function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > T.floatS) { f.el.remove(); floats.splice(i, 1); continue; }
    const k = f.t / T.floatS;
    f.el.style.opacity = k > 0.75 ? (1 - k) / 0.25 : 1;
    f.el.style.transform = k < 0.08 ? `translateX(${(1 - k / 0.08) * -16}px)` : '';
  }
}
export function clearFloats() { for (const f of floats) f.el.remove(); floats.length = 0; }

/** Wordless marks pinned to world positions. */
export class Pins {
  constructor() { this.map = new Map(); this.p = {}; }
  set(id, v, make, key = '') {
    let e = this.map.get(id);
    if (!e) { e = { el: h('div.pin'), key: null }; $('pins').append(e.el); this.map.set(id, e); }
    if (e.key !== key) { e.key = key; fill(e.el, make()); }
    e.v = v; e.seen = true; return e.el;
  }
  /** Keep this pin at the edge of `box` while its place is out of view. */
  edge(id) { const e = this.map.get(id); if (e) e.edge = true; }
  sweep() { for (const [id, e] of this.map) { if (!e.seen) { e.el.remove(); this.map.delete(id); } e.seen = false; } }
  update() {
    for (const e of this.map.values()) {
      const p = ui.stage.project(e.v, this.p), b = e.edge && this.box;
      if (b) {
        const x = Math.max(b[0], Math.min(b[2], p.x)), y = Math.max(b[1], Math.min(b[3], p.y)), off = x !== p.x || y !== p.y;
        if (off !== !!e.off) { e.off = off; e.el.classList.toggle('away', off); }
        p.x = x; p.y = y; p.vis = true;
      } else if (e.off) { e.off = false; e.el.classList.remove('away'); }
      e.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; e.el.style.visibility = p.vis ? '' : 'hidden';
    }
  }
  clear() { for (const e of this.map.values()) e.el.remove(); this.map.clear(); }
}

/** Count a number up inside an element. */
export function roll(el, to, from = 0, s = 0.9, fmt = v => String(v)) {
  if (ui.fast) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); let last = -1;
  const f = now => { const k = Math.min(1, (now - t0) / (s * 1000)), v = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (v !== last) { el.textContent = fmt(v); if (Math.abs(v - last) > 0 && k < 1) sfx('tick', 0.5); last = v; } if (k < 1 && el.isConnected) requestAnimationFrame(f); };
  el.textContent = fmt(from); requestAnimationFrame(f);
}

export function meter(label, v, max = 100, cls = '', ic) {
  return h('div.meter', { cls, title: `${label}: ${v}` }, h('div.ml', ic ? icon(ic) : null, h('span', label), h('b', String(v))), h('div.bar', h('i', { style: { width: `${Math.max(0, Math.min(100, v / max * 100))}%` } })));
}

// ------------------------------------------------------------------ modal dialog
export function dialog(title, body, o = {}) {
  const d = $('dlg'); d.dataset.kind = o.kind || ''; d.className = o.cls || '';
  $('dlg-title').textContent = title; fill($('dlg-body'), body); $('dlg-body').scrollTop = 0;
  d.onclose = () => { d.onclose = null; o.onclose?.(); };
  if (!d.open) d.showModal();
  return d;
}
export const closeDialog = () => { const d = $('dlg'); if (d.open) d.close(); };
export const dialogOpen = () => !!document.querySelector('dialog[open]');

/** A card over the scene. Resolves with the chosen action's value. */
export function sheet(content, actions, o = {}) {
  return new Promise(res => {
    const box = $('sheet');
    const done = v => { if (ui.sheet !== api) return; ui.sheet = null; box.hidden = true; box.replaceChildren(); document.body.dataset.sheet = ''; res(v); };
    const api = { done, kind: o.kind || 'sheet', actions };
    ui.sheet?.done(null);
    ui.sheet = api;
    const t0 = performance.now();
    const row = h('div.actions', actions.map((a, i) => btn(a.label, () => { if (o.kind === 'result' && !ui.fast && performance.now() - t0 < T.resultGuardS * 1000) return; done(a.v ?? i); }, { id: a.id || (i === 0 ? 'go' : 'alt' + i), cls: a.cls ?? (i === 0 ? 'primary' : ''), icon: a.icon, snd: a.snd })));
    fill(box, h('div.panel.card', { cls: o.cls || '', role: 'dialog', 'aria-label': o.label || 'Dialog' }, h('div.scroll', content), row));
    if (o.hideGo) row.firstChild.hidden = true;
    if (o.kind !== 'result') delete box.dataset.won;
    box.hidden = false; box.className = o.wrap || ''; document.body.dataset.sheet = api.kind;
    if (!o.nofocus && !matchMedia('(pointer: coarse)').matches) row.querySelector('button')?.focus({ preventScroll: true });
  });
}
export const dropSheet = () => ui.sheet?.done(null);
