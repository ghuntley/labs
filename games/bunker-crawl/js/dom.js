import { icon } from './icons.js';
import { fmtStat } from './stats.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-AU');
export const short = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
export const pct = v => `${Math.round(v * 100)}%`;

// h('div.cls#id', {attrs}, ...children)
export function h(sel, a, ...kids) {
  if (a == null || typeof a !== 'object' || a instanceof Node || Array.isArray(a)) { if (a != null) kids.unshift(a); a = {}; }
  const [tag, ...rest] = sel.split(/(?=[.#])/);
  const e = document.createElement(tag || 'div');
  for (const r of rest) if (r[0] === '.') e.classList.add(r.slice(1)); else e.id = r.slice(1);
  for (const k in a) {
    const v = a[k]; if (v == null || v === false) continue;
    if (k === 'on') e.addEventListener('click', v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'cls') e.className += ' ' + v;
    else if (k === 'data') Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
export const ic = (n, cls) => { const t = document.createElement('template'); t.innerHTML = icon(n, cls); return t.content.firstChild; };
export const btn = (label, on, o = {}) => h('button' + (o.c?.trim() ? '.' + o.c.trim().split(/\s+/).join('.') : ''), { type: 'button', on, disabled: o.off, id: o.id, 'aria-label': o.aria, 'aria-pressed': o.pressed === undefined ? null : String(!!o.pressed), title: o.title, style: o.style, data: o.data }, o.i ? ic(o.i) : null, label);
export const text = (id, s) => { const e = typeof id === 'string' ? $(id) : id; s = String(s); if (e && e.textContent !== s) e.textContent = s; };
export const mods = (m, k = 1) => h('ul.mods', Object.entries(m || {}).map(([s, v]) => h('li' + (v * k < 0 ? '.neg' : ''), fmtStat(s, v * k))));

export const CUR = { scrip: ['coin', 'scrip'], scrap: ['scrap', 'scrap'], gilt: ['gilt', 'gilt'] };
export const cost = (c, hero) => h('span.cost', Object.entries(c).filter(([, v]) => v > 0).map(([k, v]) => h('span.cur.' + k + (hero && hero[k] < v ? '.short' : ''), { title: CUR[k][1] }, ic(CUR[k][0]), fmt(v), h('span.sr', ' ' + CUR[k][1]))));
export const wallet = hero => h('div.wallet', { data: { scrip: hero.scrip, scrap: hero.scrap, gilt: hero.gilt } }, Object.keys(CUR).map(k => h('span.cur.' + k, { title: k }, ic(CUR[k][0]), h('b', short(hero[k])), h('small', k))));
