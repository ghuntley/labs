// Small DOM helpers shared by the interface modules.
import { ITEMS, TIERS, CAST } from '../core/data.js';
import { icon } from './icons.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
export function btn(html, fn, cls) { const b = el('button', cls, html); b.type = 'button'; b.onclick = fn; return b; }
export const text = (e, t) => { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } };
export const html = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
export const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
export const cls = (e, c, on) => { if (e.classList.contains(c) !== !!on) e.classList.toggle(c, !!on); };
export function bar(e, v, k = '--v') { v = Math.round(Math.max(0, Math.min(1, v || 0)) * 500) / 500; if (e[k] !== v) { e[k] = v; e.style.setProperty(k, v); } }
export function replay(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

export const speaker = who => CAST[who] || (who === 'card' || who === 'ach' || who === 'boss' ? CAST.sys : [who, '#e0d0c0']);
export const boxName = b => `${TIERS[b.tier]?.name || ''} ${b.kind} Box`.replace(/\s+/g, ' ');
export const tierCol = t => TIERS[t]?.col || '#b8acc8';
export function item(id) { return id === 'gold' ? { name: 'Gold', icon: 'gold', desc: 'Spend it on deeper floors.', kind: 'gold', tier: 'gold' } : ITEMS[id] || { name: id, icon: 'misc', desc: '', kind: 'junk' }; }
export const itemIcon = id => { const it = item(id); return icon(it.icon, it.tier && !['potion', 'mana'].includes(it.icon) ? tierCol(it.tier) : undefined); };
export const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
