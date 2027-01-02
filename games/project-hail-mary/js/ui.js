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
  drop: 'M12 3s7 8 7 12a7 7 0 01-14 0c0-4 7-12 7-12z',
  moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  fire: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-2 1-5 1-8z',
  air: 'M3 9h11a3 3 0 10-3-3M3 13h15a3 3 0 11-3 3M3 17h7',
  life: 'M12 21C5 17 4 10 12 3c8 7 7 14 0 18zM12 21V9M12 14l3-3M12 17l-3-3',
  bolt: 'M13 2L5 14h6l-1 8 9-13h-6z',
  cycle: 'M7 8a5 5 0 019-2l2 2M18 4v4h-4M17 16a5 5 0 01-9 2l-2-2M6 20v-4h4',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z',
  auto: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  target: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 1v5M12 18v5M1 12h5M18 12h5',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
  check: 'M5 12l5 5 9-10',
  hex: 'M12 2l9 5v10l-9 5-9-5V7zM12 8l4 2v4l-4 2-4-2v-4z',
  live: 'M12 10a2 2 0 100 4 2 2 0 000-4zM7 7a7 7 0 000 10M17 7a7 7 0 010 10M4 4a11 11 0 000 16M20 4a11 11 0 010 16',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5',
  spark: 'M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3z',
  heart: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z',
  time: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 3',
  fist: 'M7 11V7a2 2 0 014 0v3-4a2 2 0 014 0v4-2a2 2 0 014 0v6c0 4-3 7-7 7s-7-3-7-7v-2a2 2 0 012-1z',
  stone: 'M4 16l3-8 7-3 6 6-1 7-9 2z',
  ship: 'M12 2l5 14-5-3-5 3zM8 18l-2 4M16 18l2 4',
  skip: 'M5 5l9 7-9 7zM18 5v14',
  play: 'M7 4l13 8-13 8z',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  next: 'M5 12h14M13 6l6 6-6 6',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  person: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-5 4-7 8-7s8 2 8 7',
  rocky: 'M8 9l4-3 4 3-1 5H9zM8 10L4 8l-2 8M16 10l4-2 2 8M9 14l-3 6M15 14l3 6M12 14v6',
  note: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M19 6a8 8 0 010 12',
  log: 'M5 6h14M5 10h14M5 14h14M5 18h9',
  clip: 'M9 12l6-6a3 3 0 014 4l-8 8a5 5 0 01-7-7l7-7',
  stop: 'M6 6h12v12H6z',
  door: 'M6 21V3h12v18M3 21h18M14 12v1',
  // tools
  ray: 'M3 12h8M13 6l8-3M13 12h9M13 18l8 3M3 8v8',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-2 1-5 1-8z',
  lamp: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z',
  weight: 'M7 9h10l3 11H4zM12 9a3 3 0 110-6 3 3 0 010 6z',
  filter: 'M3 4h18l-7 9v7l-4-2v-5z',
  magnet: 'M5 4h5v8a2 2 0 004 0V4h5v8a7 7 0 01-14 0zM5 8h5M14 8h5',
  wrench: 'M15 4a5 5 0 00-5 7l-7 7 3 3 7-7a5 5 0 007-6l-3 3-3-1-1-3z',
  blob: 'M12 5c4 0 8 3 7 8s-5 7-8 6-7-2-7-7 4-7 8-7z',
  hand: 'M8 13V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v6-3a1.5 1.5 0 013 0v5c0 4-3 7-7 7-3 0-5-2-6-4l-3-5a1.5 1.5 0 012.5-1.5z',
  foil: 'M4 6h13l3 3v9H4zM17 6v3h3M7 10l4 0M7 14h8',
  plate: 'M5 4h14v16H5zM8 9l4-3M8 13l8-6',
  cooler: 'M12 2v20M3.5 7l17 10M3.5 17l17-10M9 4l3 3 3-3M9 20l3-3 3 3',
  chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  switch: 'M7 3h10v18H7zM12 12l3-6M12 11a1 1 0 100 2 1 1 0 000-2z',
  ring: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8a4 4 0 100 8 4 4 0 000-8z',
  vial: 'M9 3h6M10 3v15a2 2 0 004 0V3M10 11h4',
  vial2: 'M6 3h5M7 3v15a1.5 1.5 0 003 0V3M14 3h5M15 3v15a1.5 1.5 0 003 0V3M15 10h3M7 13h3',
  gauge: 'M4 17a9 9 0 1116 0zM12 14l4-5',
  flask: 'M9 3h6M10 3v6l-6 11h16L14 9V3M7 15h10',
  box: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9',
  tape: 'M10 5a7 7 0 100 14 7 7 0 000-14zM10 10a2 2 0 100 4 2 2 0 000-4zM10 19h12',
  slide: 'M3 8h18v8H3zM7 8v8M14 11a1 1 0 100 2 1 1 0 000-2z',
  // words
  me: 'M12 4a3 3 0 100 6 3 3 0 000-6zM6 20c0-5 3-7 6-7s6 2 6 7M12 16v2',
  you: 'M16 5a3 3 0 100 6 3 3 0 000-6zM11 20c0-4 2-6 5-6s5 2 5 6M2 12h7M6 9l3 3-3 3',
  yes: 'M5 12l5 5 9-10', no: 'M6 6l12 12M18 6L6 18',
  good: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 14c2 3 6 3 8 0M9 9v1M15 9v1',
  bad: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 16c2-3 6-3 8 0M9 9v1M15 9v1',
  ask: 'M8 8a4 4 0 117 3c-2 1.5-3 2-3 4M12 19v1',
  one: 'M12 10a2 2 0 100 4 2 2 0 000-4z', two: 'M7 10a2 2 0 100 4 2 2 0 000-4zM17 10a2 2 0 100 4 2 2 0 000-4z', three: 'M12 5a2 2 0 100 4 2 2 0 000-4zM6 15a2 2 0 100 4 2 2 0 000-4zM18 15a2 2 0 100 4 2 2 0 000-4z',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  eat: 'M20 8A9 9 0 1020 16l-8-4zM20 12h1',
  see: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  make: 'M14 4l6 6-3 3-6-6zM12 11l-8 8 1 1 8-8',
  go: 'M4 12h16M14 6l6 6-6 6',
  sleep: 'M6 6h8l-8 10h8M15 13h5l-5 6h5',
  big: 'M4 4h16v16H4zM9 9l-3-3M15 15l3 3M15 9l3-3M9 15l-3 3',
  small: 'M10 10h4v4h-4zM3 3l5 5M21 21l-5-5M21 3l-5 5M3 21l5-5',
  same: 'M5 9h14M5 15h14',
  world: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c-4 5-4 13 0 18M12 3c4 5 4 13 0 18',
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  heat: 'M8 20c-3-4 3-6 0-10s0-5 0-6M13 20c-3-4 3-6 0-10s0-5 0-6M18 20c-3-4 3-6 0-10s0-5 0-6',
  think: 'M12 3a7 7 0 00-4 12.7V19h8v-3.3A7 7 0 0012 3zM10 22h4M10 10h4',
  give: 'M3 14h5l4 2h4a2 2 0 010 3H9M3 20h5l6 1 8-5M14 4v7M11 8l3 3 3-3',
  wup: 'M12 20V4M6 10l6-6 6 6', wdown: 'M12 4v16M6 14l6 6 6-6', wleft: 'M20 12H4M10 6l-6 6 6 6', wright: 'M4 12h16M14 6l6 6-6 6',
  open: 'M5 21V4h10v17M15 4l5 3v14l-5 0M12 12v1',
  many: 'M5 6h1M12 5h1M18 7h1M8 11h1M15 12h1M5 16h1M11 17h1M18 17h1M20 12h1',
  feel: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z',
  wstop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM8 12h8',
  cell: 'M12 4c5 0 8 3 8 8s-4 8-8 8-8-4-8-8 3-8 8-8zM12 10a2 2 0 100 4 2 2 0 000-4z',
  danger: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  die: 'M12 3v8M7 6a8 8 0 1010 0',
  crew: 'M8 6a3 3 0 100 6 3 3 0 000-6zM17 7a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM2 20c0-4 3-6 6-6s6 2 6 6M16 14c3 0 6 2 6 6',
};
const WORD_ICON = { star: 'sun', up: 'wup', down: 'wdown', left: 'wleft', right: 'wright', stop: 'wstop', astrophage: 'eat', where: 'ask', sol: 'sun', eridani: 'sun', fix: 'wrench', why: 'ask', light: 'lamp', radiation: 'bolt',
  amaze: 'spark', fuel: 'drop', science: 'flask', predator: 'eat', friend: 'crew', happy: 'good', sad: 'bad', fear: 'danger', save: 'shield', brave: 'fist', gravity: 'weight', hurry: 'auto', wait: 'time', push: 'hand', turn: 'cycle', cold: 'cooler', name: 'chat', understand: 'check', water: 'drop', thanks: 'heart' };
export const wordIcon = w => icon(WORD_ICON[w] || w, 'wi');
export function icon(n, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic ' + cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', I[n] || I.hex); s.append(p); return s;
}
export const ibtn = (ic, label, fn, o = {}) => btn(null, fn, { ...o, icon: ic, aria: label, title: o.title || label, cls: 'ib ' + (o.cls || '') });

// ------------------------------------------------------------------ toasts, banners, floats
export function toast(text, o = {}) {
  const box = $('toasts'); if (!box) return;
  const t = h('div.toast', { cls: o.kind || '' }, o.icon ? icon(o.icon) : null, h('div', o.title ? h('b', o.title) : null, h('span', text)));
  box.append(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, (o.s || T.toastS) * 1000);
}
/** Chords drawn as six rungs, lowest at the bottom. Each tone keeps its own colour and place. */
export const TONE_COL = ['#ff7a5c', '#ffb347', '#f2e15c', '#6fdc8c', '#5cc8f0', '#b79cff'];
export function chordGlyph(chords, o = {}) {
  const NS = 'http://www.w3.org/2000/svg', n = Math.max(1, chords.length), W = 14;
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${n * W} 30`); s.setAttribute('class', 'chord ' + (o.cls || '')); s.setAttribute('aria-hidden', 'true');
  chords.forEach((c, i) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `translate(${i * W} 0)`); g.setAttribute('class', 'ch');
    for (let t = 0; t < 6; t++) {
      const on = c.includes(t), r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', on ? 1.5 : 5); r.setAttribute('width', on ? 11 : 4); r.setAttribute('y', 25.5 - t * 5); r.setAttribute('height', on ? 3.8 : 1.6); r.setAttribute('rx', 1.2);
      if (on) r.setAttribute('fill', TONE_COL[t]); else r.setAttribute('class', 'off');
      g.append(r);
    }
    s.append(g);
  });
  return s;
}
export const stars = (n, of = 3) => h('span.stars', { 'aria-label': `${n} of ${of} stars` }, Array.from({ length: of }, (_, i) => icon('star', i < n ? 'on' : '')));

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
    box.hidden = false; box.className = o.wrap || ''; document.body.dataset.sheet = api.kind;
    if (!o.nofocus && !matchMedia('(pointer: coarse)').matches) row.querySelector('button')?.focus({ preventScroll: true });
  });
}
export const dropSheet = () => ui.sheet?.done(null);
