// DOM helpers and formatting.
import { icon } from './icons.js';
import { canvas } from './art.js';
import { lookOf, drawPortrait } from './people.js';
import { coverURL } from './covers.js';
import { eraOf } from './sim.js';
import { GENRES, songTitle } from './data.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export { icon };

export function num(n) {
  const a = Math.abs(n), sg = n < 0 ? '-' : '';
  const f = (v, d, u) => sg + String(+v.toFixed(d)) + u;
  if (a >= 1e9) return f(a / 1e9, a >= 1e10 ? 1 : 2, 'B');
  if (a >= 1e6) return f(a / 1e6, a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2, 'M');
  if (a >= 1e4) return f(a / 1e3, a >= 1e5 ? 0 : 1, 'K');
  return sg + Math.round(a).toLocaleString('en-US');
}
export const money = n => (n < 0 ? '-$' : '$') + num(Math.abs(n));
export const sc = v => (v / 10).toFixed(1);
export const scoreCol = v => (v >= 9 ? '#e8a200' : v >= 7.5 ? '#2fae62' : v >= 6 ? '#3b8fd9' : v >= 4.5 ? '#e8822a' : '#e0402f');
export const CERTS = ['', 'Gold', 'Platinum', 'Diamond'];

export function setText(el, s) { s = String(s); if (el.textContent !== s) el.textContent = s; }
export function setHTML(el, s) { if (el._h !== s) { el._h = s; el.innerHTML = s; return true; } return false; }
export function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

// Button markup. data-act is routed by main.js.
export function btn(act, label, { arg = '', cls = '', id = '', off = false, title = '', key = '' } = {}) {
  return `<button class="btn ${cls}" data-act="${act}"${arg !== '' ? ` data-arg="${esc(arg)}"` : ''}${id ? ` id="${id}"` : ''}${off ? ' aria-disabled="true"' : ''}${title ? ` title="${esc(title)}"` : ''}>${label}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
}
export function pickB(act, arg, on, inner, { off = false, cls = '', id = '', title = '' } = {}) {
  return `<button class="pick ${cls}" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${!!on}"${off ? ' aria-disabled="true"' : ''}${id ? ` id="${id}"` : ''}${title ? ` title="${esc(title)}"` : ''}>${inner}</button>`;
}

const faces = new Map();
export function face(look, era, bg) {
  const k = `${look}.${era}.${bg}`;
  let u = faces.get(k);
  if (!u) { const c = canvas(144, 144); drawPortrait(c.getContext('2d'), 144, lookOf(look, era), bg ?? ['#6a4a9a', '#2f7f8a', '#b0506a', '#c07a2a', '#3f6ab0'][look % 5]); u = c.toDataURL(); if (faces.size > 120) faces.clear(); faces.set(k, u); }
  return u;
}
export const descOf = x => ({ g: x.g, g2: x.g2 ?? -1, t: x.t, seed: x.seed, n: x.n, score: x.score, era: x.era ?? eraOf(x.at ?? 0), mix: x.mix, fx: x.fx });
export const cover = (x, size = 128, label = false, artist = '') => coverURL(descOf(x), size, { label, artist });
export const titleOf = x => songTitle(x.t, x.n) + (x.isSeq ? ' II' : '');
export const genreOf = x => GENRES[x.g].name + (x.g2 >= 0 ? ' × ' + GENRES[x.g2].name : '');

export function sparkline(h, col = '#6fdc8c') {
  if (!h || h.length < 2) return '<svg class="spark"></svg>';
  const m = Math.max(...h, 1), pts = h.map((v, i) => `${(i / (h.length - 1) * 100).toFixed(1)},${(15 - v / m * 13).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 16" preserveAspectRatio="none"><polyline points="0,16 ${pts} 100,16" fill="${col}" fill-opacity=".2" stroke="none"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
export const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
