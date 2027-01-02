// Small DOM helpers and the drawn glyphs.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs, ...kids) {
  const [sel, id] = tag.split('#'), [t, ...cls] = sel.split('.');
  const e = document.createElement(t || 'div'); if (id) e.id = id; if (cls.length) e.className = cls.filter(Boolean).join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const k in attrs || {}) {
    const v = attrs[k]; if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : (e.style[s] = v[s]);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids); return e;
}
function add(e, kids) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(e, k); else e.append(k instanceof Node ? k : String(k)); } }
export const fill = (e, ...kids) => { e.textContent = ''; add(e, kids); return e; };
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const btn = (label, fn, cls = '', attrs = {}) => h('button' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick: fn, ...attrs }, label);

const G = {
  blade: 'M12 2l3 5-1.5 10h-3L9 7zM7 17h10M12 17v5', cloth: 'M4 5c3-2 5 2 8 0s5-2 8 0v13c-3-2-5 2-8 0s-5-2-8 0zM8 5v13M16 5v13', earth: 'M3 19l6-11 4 6 3-4 5 9z',
  water: 'M12 3c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z', fire: 'M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-3 1-6 1-10z', air: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M5 17h6',
  life: 'M12 21V10M12 14c-5 0-7-3-7-8 5 0 7 3 7 8zM12 11c0-5 3-8 7-8 0 5-3 8-7 8z',
  s0: 'M5 19L19 5M14 5h5v5M5 13l6 6', s1: 'M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7z', s2: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 .01 0', s3: 'M4 20h16M6 20V9M12 20V9M18 20V9M3 9l9-6 9 6z',
  menu: 'M4 7h16M4 12h16M4 17h16', view: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', walk: 'M13 4a1.5 1.5 0 1 0 .01 0M10 21l2-7 3 3v4M12 14l1-6-4 2-1 4M13 8l3 4h3',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c1 1 1 2 1 2.5h6c0-.5 0-1.5 1-2.5A6 6 0 0 0 12 3z',
  threat: 'M12 3l10 18H2zM12 10v5M12 18v.5', fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z', next: 'M5 12h14M13 6l6 6-6 6', pact: 'M8 12l3 3 5-6M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0',
  wave: 'M7 11V6a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v7V5a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v5c0 4-3 7-7 7s-6-2-8-6l-1-3a1.5 1.5 0 0 1 3-1z',
  close: 'M6 6l12 12M18 6L6 18', book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14', turn: 'M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2M20 12a8 8 0 0 1-14 5l-2 2v-6h6l-2 2',
  trap: 'M12 3l9 9-9 9-9-9zM12 8v5M12 16v.5', sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6',
  check: 'M5 12l5 5 9-10', zin: 'M12 5v14M5 12h14', zout: 'M5 12h14', rotl: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 6 6v3', rotr: 'M16 5l4 4-4 4M20 9H10a6 6 0 0 0-6 6v3',
  // pieces
  troop: 'M12 4l6 3v6c0 4-3 6-6 7-3-1-6-3-6-7V7z', lancer: 'M4 20L20 4M13 4h7v7M4 14l6 6', breaker: 'M14 3l7 7-5 5-7-7zM11 13l-8 8', snare: 'M12 3v18M3 12h18M6 6l12 12M18 6L6 18',
  watcher: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 .01 0', ghost: 'M6 21V10a6 6 0 0 1 12 0v11l-3-2-3 2-3-2zM10 10v1M14 10v1', source: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 8a4 4 0 1 0 .01 0',
  host: 'M12 3l4 7H8zM7 12l4 8H3zM17 12l4 8h-8z', premise: 'M12 2l6 8-6 12-6-12zM6 10h12', seed: 'M12 3c5 5 6 9 6 12a6 6 0 0 1-12 0c0-3 1-7 6-12zM12 21V11', fodder: 'M12 21v-8M12 13a4 4 0 1 0-.01 0M8 21h8',
  leviathan: 'M2 13c4-6 12-7 17-2l3-3v8l-3-3c-5 5-13 5-17 0zM7 12v.5', prowler: 'M4 4l4 5h8l4-5v9l-8 8-8-8zM9 13h1M14 13h1', kite: 'M12 3l8 8-8 6-8-6zM12 17v5M4 11h16',
  oracle: 'M12 2a5 5 0 1 0 .01 0M12 12v10M7 22h10M8 16h8', seer: 'M12 2l9 18H3zM12 11a2.5 2.5 0 1 0 .01 0', bastion: 'M5 21V5h3v3h3V5h2v3h3V5h3v16zM10 21v-6h4v6',
};
export function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic ' + cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', G[name] || G.premise); s.append(p); return s;
}
export const ibtn = (name, label, fn, attrs = {}) => h('button.ib', { type: 'button', onclick: fn, title: label, 'aria-label': label, ...attrs }, icon(name));
