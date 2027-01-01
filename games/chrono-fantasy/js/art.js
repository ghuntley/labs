// Browser-side sprite caches over the software painters.
import { figure, LOOKS, CELL, FOOT_X, FOOT_Y } from './sprites.js';
import { monster, paintAeon, strider, cat } from './monsters.js';
import { portrait } from './portraits.js';
import { Pix, C, mix } from './pix.js';
import * as P from './props.js';

const cache = new Map();
const memo = (k, fn) => { let v = cache.get(k); if (!v) { v = fn(); cache.set(k, v); } return v; };

function trim(p) {
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.d[y * p.w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
function wrap(p, ax, ay, box) {
  const [x, y, w, h] = box ?? trim(p);
  const c = p.crop(x, y, w, h);
  return { c: c.canvas(), w, h, ax: ax - x, ay: ay - y, pix: c };
}
export function silhouette(s, color = '#ffffff') {
  const k = 'sil' + color;
  if (s[k]) return s[k];
  const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
  const g = c.getContext('2d'); g.drawImage(s.c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, s.w, s.h);
  return (s[k] = c);
}

// look: 'lyra' | 'm:<monster>' | 'a:<aeon>' | 'cat' | 'strider:<pilot>'
export function sprite(look, dir = 0, pose = 'idle', f = 0) {
  if (look.startsWith('m:')) {
    const id = look.slice(2), fr = f & 3, flip = dir === 2;
    const base = memo(`m|${id}|${fr}`, () => { const p = monster(id, fr); const b0 = memo('mb|' + id, () => { const q = monster(id, 0); const [x, y, w, h] = trim(q); return { x, y, w, h, W: q.w, H: q.h }; }); return wrap(p, Math.round(b0.x + b0.w / 2), b0.y + b0.h); });
    return flip ? memo(`m|${id}|${fr}|f`, () => ({ ...wrap(base.pix.flip(), base.w - base.ax, base.ay, [0, 0, base.w, base.h]) })) : base;
  }
  if (look.startsWith('a:')) { const id = look.slice(2); return memo(`a|${id}|${f & 3}`, () => { const p = paintAeon(id, f & 3); return wrap(p, 64, 108, [0, 0, p.w, p.h]); }); }
  if (look.startsWith('strider:')) {
    const who = look.slice(8), pilot = LOOKS[who] ? who : 'trooper', walk = pose === 'walk';
    return memo(`s|${look}|${dir}|${walk}|${f & 3}`, () => { let p = strider(f & 3, { pilot, walk, s: 0.8, c: pilot === 'lyra' ? '#8a5a4a' : who === 'pell' ? '#5e6a58' : '#6a6458' }); const b = [0, 0, p.w, p.h]; let ax = Math.round(p.w * 0.47); if (dir === 2) { p = p.flip(); ax = p.w - ax; } return wrap(p, ax, p.h - 1, b); });
  }
  if (look === 'cat') return memo(`cat|${dir}|${f & 1}`, () => wrap(cat(f, dir), 10, 15, [0, 0, 20, 16]));
  if (!LOOKS[look]) look = 'man';
  return memo(`h|${look}|${dir}|${pose}|${f}`, () => wrap(figure(look, dir, pose, f), FOOT_X, FOOT_Y + 1));
}

export function portraitURL(look) {
  return memo('P|' + look, () => {
    let p;
    if (look === 'inkwell') { const m = monster('b_inkwell', 0); p = new Pix(48, 48); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) p.px(x, y, mix('#4a2a6a', '#120a20', y / 48)); const q = m.crop(30, 22, 56, 56); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) { const c = q.get(Math.floor(x * 56 / 48), Math.floor(y * 56 / 48)); if (c) p.px(x, y, c); } }
    else p = portrait(look);
    return { url: p ? p.canvas().toDataURL() : '' };
  }).url;
}
export function iconURL(key, fn) { return memo('I|' + key, () => ({ url: fn().toDataURL() })).url; }

export function chestSprite(open, kind) { return memo(`chest|${open}|${kind}`, () => { const a = P.chest(open, kind); return wrap(a.p, a.ax, a.ay, [0, 0, a.p.w, a.p.h]); }); }
export function misc(key) {
  return memo('misc|' + key, () => {
    if (key === 'purse') { const p = new Pix(12, 12); p.ball(6, 7, 4.5, 4, '#3a9a5a'); p.rect(4, 2, 4, 2, '#2a7a4a'); p.hl(4, 4, 4, '#f0c040'); p.outline(); return wrap(p, 6, 11); }
    if (key === 'gear' || key === 'gear2' || key === 'gear3') { const a = key === 'gear' ? P.gear(46, '#6a5a8a', 14) : key === 'gear2' ? P.gear(28, '#8a6a4a', 10) : P.gear(64, '#3a3260', 18); return wrap(a.p, a.ax, a.ay, [0, 0, a.p.w, a.p.h]); }
    if (key === 'clock') { const a = P.bigClock(54); return wrap(a.p, a.ax, a.ay, [0, 0, a.p.w, a.p.h]); }
    if (key === 'ship') { const a = P.airship(); return wrap(a.p, a.ax, a.ay, [0, 0, a.p.w, a.p.h]); }
  });
}

// Soft round light sprite.
export function glowSprite(color) {
  return memo('g|' + color, () => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), col = C(color), r = col & 255, gg = (col >> 8) & 255, b = (col >> 16) & 255;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(0.25, `rgba(${r},${gg},${b},0.55)`); gr.addColorStop(0.6, `rgba(${r},${gg},${b},0.16)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  });
}
export { CELL };
