// DOM plumbing: a tiny templating layer where panels are rebuilt only when
// their structure changes and live values are patched in place.
import { drawDog, drawCat } from './chars.js';
import { BREEDS } from './content.js';
import { F } from './tuning.js';

export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class Pane {
  constructor(el) { this.el = el; this.b = []; this.acts = {}; this.ports = []; }
  reset() { this.b = []; this.acts = {}; this.ports = []; this.n = 0; }
  // live text
  t(fn, cls = '', tag = 'span') { const i = this.b.push({ k: 't', fn }) - 1; return `<${tag} data-b="${i}" class="${cls}"></${tag}>`; }
  h(fn, cls = '', tag = 'span') { const i = this.b.push({ k: 'h', fn }) - 1; return `<${tag} data-b="${i}" class="${cls}"></${tag}>`; }
  bar(fn, col, cls) { const i = this.b.push({ k: 'p', fn, cls }) - 1; return `<div class="bar" data-b="${i}" style="--c:${col || 'var(--z)'}"><i></i></div>`; }
  // element class toggled by fn
  c(fn, base, on, inner, tag = 'div', attr = '') { const i = this.b.push({ k: 'c', fn, on }) - 1; return `<${tag} data-b="${i}" class="${base}" ${attr}>${inner}</${tag}>`; }
  btn(label, act, o = {}) {
    const id = o.id || `a${this.n++}`; this.acts[id] = act;
    let bind = '';
    if (o.can || o.label) bind = `data-b="${this.b.push({ k: 'btn', can: o.can, label: o.label, on: o.on }) - 1}"`;
    else if (o.on) bind = `data-b="${this.b.push({ k: 'btn', on: o.on }) - 1}"`;
    return `<button data-a="${id}" ${o.dom ? `id="${o.dom}"` : ''} ${bind} class="${o.cls || ''}" ${o.hold ? 'data-hold' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''} ${o.style ? `style="${o.style}"` : ''}>${label}</button>`;
  }
  tog(label, get, set) { const id = `a${this.n++}`; this.acts[id] = () => set(!get()); const i = this.b.push({ k: 'tog', fn: get }) - 1; return `<label class="tog"><input type="checkbox" data-a="${id}" data-b="${i}"> ${label}</label>`; }
  por(kind, look, o = {}) { const i = this.ports.push({ kind, look, ...o }) - 1; return `<canvas class="por ${o.cls || ''}" width="${o.px || 128}" height="${o.px || 128}" data-p="${i}"></canvas>`; }
  mount(html) {
    this.el.innerHTML = html;
    for (const n of this.el.querySelectorAll('[data-b]')) this.b[n.dataset.b].n = n;
    for (const n of this.el.querySelectorAll('canvas[data-p]')) paint(n, this.ports[n.dataset.p]);
    this.flush();
  }
  flush() {
    for (const b of this.b) {
      const n = b.n; if (!n) continue;
      switch (b.k) {
        case 't': { const v = String(b.fn()); if (v !== b.v) { b.v = v; n.textContent = v; } break; }
        case 'h': { const v = b.fn(); if (v !== b.v) { b.v = v; n.innerHTML = v; } break; }
        case 'p': { const v = Math.round(Math.max(0, Math.min(1, b.fn() || 0)) * 400) / 400; if (v !== b.v) { b.v = v; n.style.setProperty('--p', v); } if (b.cls) { const c = 'bar ' + b.cls(); if (c !== b.cv) { b.cv = c; n.className = c; } } break; }
        case 'c': { const v = !!b.fn(); if (v !== b.v) { b.v = v; n.classList.toggle(b.on, v); } break; }
        case 'tog': { const v = !!b.fn(); if (n.checked !== v) n.checked = v; break; }
        case 'btn': {
          if (b.can) { const v = !b.can(); if (v !== b.d) { b.d = v; n.classList.toggle('off', v); n.setAttribute('aria-disabled', v); } }
          if (b.on) { const v = !!b.on(); if (v !== b.o) { b.o = v; n.classList.toggle('on', v); n.setAttribute('aria-pressed', v); } }
          if (b.label) { const v = b.label(); if (v !== b.v) { b.v = v; n.innerHTML = v; } }
        }
      }
    }
  }
}

export function paint(cv, p) {
  const x = cv.getContext('2d'), S = cv.width; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
  if (p.kind === 'dog') {
    if (p.full) { const k = S / 300; x.setTransform(k, 0, 0, k, S * 0.47, S * 0.9); drawDog(x, p.look, p.set ?? -1, { t: p.t ?? 1, happy: p.happy }); }
    else { const B = BREEDS[p.look] ?? BREEDS[0], low = B.short || B.long, k = S / 140, cx = (B.long ? 78 : B.short ? 62 : 60) + 12, cy = (low ? 112 : 130) + 14; x.setTransform(k, 0, 0, k, S * 0.5 - cx * k, S * 0.5 + cy * k); drawDog(x, p.look, p.set ?? -1, { t: 1, noWeapon: true, happy: p.happy }); }
  } else {
    const L = p.look, k = (S / (L.thing ? 260 : L.wings || L.horns > 2 || ['witch', 'tophat'].includes(L.prop) ? 300 : 255)) * (L.small ? 1.3 : 1) / (L.big ? 1.12 : 1) * (p.zoom || 1);
    x.setTransform(-k, 0, 0, k, S / 2 + (L.thing ? 0 : 10 * k), S * 0.93); drawCat(x, L, { t: 1.3, hiss: p.hiss || 0 });
    if (p.shadow) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#0d0711'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'source-over'; }
  }
}

// Click + hold-to-repeat delegation.
export function delegate(root, get, after) {
  let timer = 0, held = false, rep = false;
  const stop = () => { clearTimeout(timer); timer = 0; held = false; };
  const fire = el => { const pane = get(el), fn = pane?.acts[el.dataset.a]; if (fn) { const r = fn(el); after(r, el); } };
  root.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !root.contains(el)) return;
    if (rep && el.hasAttribute('data-hold')) { rep = false; return; }
    rep = false; fire(el);
  });
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-hold]'); rep = false; if (!el || e.button > 0) return;
    held = true; const id = el.dataset.a;
    const again = d => { timer = setTimeout(() => { if (!held) return; const cur = el.isConnected ? el : root.querySelector(`[data-a="${id}"]`); if (!cur) return stop(); rep = true; fire(cur); again(F.holdRepeatMs); }, d); };
    again(F.holdDelayMs + 100);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) root.addEventListener(ev, stop);
  addEventListener('blur', stop);
}
