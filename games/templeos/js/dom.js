// Small DOM helpers and the DolDoc renderer.
import { layout } from '../core/doldoc.js';
import { CGA } from '../core/dc.js';

export const $ = id => document.getElementById(id);
export function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  if (a) for (const k in a) {
    const v = a[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
export const btn = (label, onclick, a = {}) => h('button', { type: 'button', onclick, ...a }, label);
export const setText = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };
export const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
export const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);

// A softer reading of the sixteen colours for the modern theme.
const SOFT = ['#e8e0d0', '#e6dcc8', '#8fd18a', '#6fd0d0', '#ff8a70', '#d0a0ff', '#e0b070', '#b8b0a0', '#8a8478', '#90b0ff', '#a0f0a0', '#a0f0f0', '#ffa090', '#f0a0f0', '#ffe080', '#ffffff'];

/** Render DolDoc source. on: {link(href), run(code), song(notes)} */
export function doldoc(src, on = {}, classic = false) {
  const pal = classic ? CGA : SOFT;
  const style = r => {
    let fg = r.fg, bg = r.bg, s = '';
    if (r.iv) { if (classic) [fg, bg] = [bg, fg]; else s += `background:${pal[fg]};color:#1a140c;`; }
    if (classic || !r.iv) { if (fg !== 1 || classic) s += `color:${pal[fg]};`; if (bg !== 15) s += `background:${CGA[bg]};`; }
    if (r.ul) s += 'text-decoration:underline;';
    return s || null;
  };
  const walk = (kids, trim) => {
    const out = [];
    kids.forEach((r, i) => {
      const cls = 'dd' + (r.bk ? ' blink' : '') + (r.center ? ' center' : '');
      if (r.k === 'text') { let s = r.s; if (trim && i === 0) s = s.replace(/^\n/, ''); out.push(h('span', { class: cls, style: style(r) }, s)); }
      else if (r.k === 'link') out.push(h('button', { type: 'button', class: 'dd-link', onclick: () => on.link?.(r.href) }, r.s));
      else if (r.k === 'macro') out.push(h('button', { type: 'button', class: 'dd-link dd-macro', onclick: () => on.run?.(r.run) }, r.s));
      else if (r.k === 'button') out.push(h('button', { type: 'button', class: 'dd-btn', onclick: () => on.run?.(r.run) }, r.s));
      else if (r.k === 'song') out.push(h('button', { type: 'button', class: 'dd-link dd-song', onclick: () => on.song?.(r.notes) }, '♪ ' + r.s));
      else if (r.k === 'check') out.push(h('label', { class: 'dd' }, h('input', { type: 'checkbox' }), r.s));
      else if (r.k === 'tree') out.push(h('details', { class: 'dd-tree', open: r.open || on.open }, h('summary', null, r.s), h('div', null, walk(r.kids, true))));
      else if (r.k === 'sprite') out.push(h('span', { class: 'dd' }, `<${r.s}>`));
    });
    return out;
  };
  return h('div', { class: 'doldoc' + (classic ? ' cga' : '') }, walk(layout(src)));
}
