// DOM layer: windows, focus lists, dialogue, toasts and modal panels.
import { T, clamp } from './tuning.js';
import { portraitURL } from './art.js';

export const $ = id => document.getElementById(id);
export function h(tag, attrs, ...kids) {
  const [t, ...cls] = tag.split('.');
  const e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'text') e.textContent = v;
    else if (k in e && k !== 'list' && !k.includes('-')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k));
  return e;
}
export const face = (look, cls) => h('img' + (cls ? '.' + cls : ''), { src: portraitURL(look), alt: '', draggable: false });
export const setText = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };
export const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
export function bar(cls = '', lag = false) { const b = h('div.bar' + (cls ? '.' + cls : ''), lag ? h('i.lag') : null, h('i.fill')); b.fill = b.lastChild; b.lag = lag ? b.firstChild : null; return b; }
export function setBar(b, v, lag) { const s = `scaleX(${clamp(v).toFixed(3)})`; if (b._s !== s) { b._s = s; b.fill.style.transform = s; } if (lag !== undefined && b.lag) { const l = `scaleX(${clamp(lag).toFixed(3)})`; if (b._l !== l) { b._l = l; b.lag.style.transform = l; } } }

export const ui = { sfx: () => {}, touch: false };

// A keyboard- and pointer-navigable list of buttons.
export class List {
  constructor(el, o = {}) { this.el = el; this.o = o; this.items = []; this.i = 0; this.btns = []; }
  set(items, keep = false) {
    const prev = this.items[this.i]?.key;
    this.items = items;
    if (keep && prev !== undefined) { const k = items.findIndex(it => it.key === prev); this.i = k >= 0 ? k : clamp(this.i, 0, Math.max(0, items.length - 1)); }
    else this.i = clamp(this.o.start ?? 0, 0, Math.max(0, items.length - 1));
    const top = this.el.scrollTop;
    this.btns = items.map((it, i) => {
      const b = h('button.item' + (it.cls ? '.' + it.cls.split(' ').join('.') : '') + (it.off ? '.off' : ''), { type: 'button', 'data-key': it.key, id: it.id, 'aria-disabled': it.off ? 'true' : null }, it.body ?? [h('span.grow', it.label, it.sub ? h('span.sub', it.sub) : null), it.cost !== undefined ? h('span.cost', it.cost) : null]);
      b.addEventListener('click', e => { e.stopPropagation(); this.select(i, true); this.activate(); });
      b.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && this.i !== i) this.select(i, true, true); });
      return b;
    });
    this.el.replaceChildren(...this.btns);
    if (keep) this.el.scrollTop = top;
    this.paint(!keep);
    return this;
  }
  get cur() { return this.items[this.i]; }
  paint(scroll = true) {
    this.btns.forEach((b, i) => b.classList.toggle('sel', i === this.i));
    const b = this.btns[this.i];
    if (b && scroll && this.el.scrollHeight > this.el.clientHeight) {
      const r = b.getBoundingClientRect(), p = this.el.getBoundingClientRect();
      if (r.top < p.top) this.el.scrollTop -= p.top - r.top; else if (r.bottom > p.bottom) this.el.scrollTop += r.bottom - p.bottom;
    }
    this.o.onSel?.(this.cur, this.i);
  }
  select(i, quiet, hover) { if (!this.items.length) return; this.i = (i + this.items.length) % this.items.length; if (!quiet) ui.sfx('move'); this.paint(!hover); }
  move(d) { if (this.items.length > 1) this.select(this.i + d); }
  activate() {
    const it = this.cur; if (!it) return;
    if (it.off) { ui.sfx('buzz'); this.o.onOff?.(it); return; }
    ui.sfx(it.snd ?? 'ok');
    it.act?.(it, this.i);
  }
  key(k) {
    const cols = this.o.cols ?? 1;
    if (k === 'up') this.move(-cols); else if (k === 'down') this.move(cols);
    else if (k === 'left' && cols > 1) this.move(-1); else if (k === 'right' && cols > 1) this.move(1);
    else if (k === 'ok') this.activate();
    else if (k === 'back' && this.o.back) { ui.sfx('back'); this.o.back(); }
    else return false;
    return true;
  }
}

// ---------------------------------------------------------------- dialogue
export class Dialog {
  constructor() {
    this.el = $('dialog'); this.box = $('dlg-box'); this.ch = $('choices'); this.nar = $('narrate'); this.card = $('card');
    this.cur = null; this.speed = 1; this.skipping = false; this.auto = 0;
    this.list = new List(this.ch);
    this.el.addEventListener('click', e => { if (e.target.closest('#choices,#dlg-skip')) return; this.advance(); });
    this.nar.addEventListener('click', () => this.advance());
    $('dlg-skip').addEventListener('click', e => { e.stopPropagation(); ui.sfx('ok'); this.skip(); });
  }
  get open() { return !!this.cur; }
  get cur() { return this._cur; }
  set cur(c) { this._cur = c; document.body.dataset.dlg = c ? (c.opts ? 'choice' : c.kind) : ''; }
  skip() { if (!this.cur || this.cur.opts) return; this.skipping = true; this.finish(0); }
  say(who, text, opts) {
    if (this.skipping && !opts) return Promise.resolve(0);
    if (opts) this.skipping = false;
    return new Promise(res => {
      const url = who?.look ? portraitURL(who.look) : '';
      $('dlg-face').hidden = !url; if (url) $('dlg-face').src = url;
      const n = $('dlg-name'); n.hidden = !who?.name; n.textContent = who?.name ?? ''; n.style.color = who?.color ?? '#fff';
      this.cur = { kind: 'say', text, n: 0, t: 0, res, opts, shown: -1 };
      this.el.hidden = false; this.ch.hidden = true; $('dlg-next').hidden = true; $('dlg-skip').hidden = !!opts || !this.canSkip;
      this.el.classList.toggle('top', !!this.top);
      if (opts || this.speed > 3) this.cur.n = text.length;
      this.paint();
    });
  }
  choose(who, text, opts) { return this.say(who, text, opts); }
  async narrate(lines) {
    for (const text of lines) {
      if (this.skipping) return;
      await new Promise(res => { this.cur = { kind: 'nar', text, t: 0, res }; this.nar.firstChild.textContent = text; this.nar.hidden = false; this.nar.style.opacity = 0; });
    }
    this.nar.hidden = true;
  }
  title(kicker, name, dur = T.bannerSec) {
    if (this.skipping) return Promise.resolve();
    return new Promise(res => { this.card.children[0].textContent = kicker; this.card.children[1].textContent = name; this.card.hidden = false; this.card.style.opacity = 0; this.cur = { kind: 'card', t: 0, dur, res }; });
  }
  paint() {
    const c = this.cur, n = Math.floor(c.n);
    if (n === c.shown) return;
    if (n > c.shown && c.shown >= 0 && n % 3 === 0 && c.text[n - 1] !== ' ') ui.sfx('blip');
    c.shown = n;
    $('dlg-shown').textContent = c.text.slice(0, n); $('dlg-rest').textContent = c.text.slice(n);
    if (n >= c.text.length) {
      c.done = true; c.t = 0;
      if (c.opts) { this.ch.hidden = false; this.list.set(c.opts.map((o, i) => ({ key: i, label: o, act: () => { if (this.cur === c && c.t > 0.25) this.finish(i); } }))); }
      else $('dlg-next').hidden = false;
    }
  }
  update(dt) {
    const c = this.cur; if (!c) return;
    c.t += dt;
    if (c.kind === 'say') {
      if (!c.done) { c.n = Math.min(c.text.length, c.n + dt * T.textCharsPerSec * this.speed); this.paint(); }
      else if (this.auto && c.t > this.auto + (this.autoRead ? c.text.length * 0.03 : 0)) this.finish(0);
    } else if (c.kind === 'nar') {
      this.nar.style.opacity = clamp(c.t / 0.35);
      this.nar.firstChild.style.opacity = clamp(c.t / 0.6);
      if (this.auto && c.t > this.auto + (this.autoRead ? c.text.length * 0.04 : 0)) this.finish(0);
    } else if (c.kind === 'card') {
      this.card.style.opacity = clamp(Math.min(c.t / 0.5, (c.dur - c.t) / 0.6));
      this.card.children[2].style.transform = `scaleX(${clamp(c.t / 0.9)})`;
      if (c.t >= c.dur || (this.auto && !this.autoRead && c.t > this.auto)) this.finish(0);
    }
  }
  advance() {
    const c = this.cur; if (!c) return;
    if (c.kind === 'say') {
      if (!c.done) { c.n = c.text.length; this.paint(); return; }
      if (c.opts || c.t < 0.08) return;
      ui.sfx('move'); this.finish(0);
    } else if (c.kind === 'nar') { if (c.t > 0.3) this.finish(0); }
    else if (c.t > 0.6 && c.t < c.dur - 0.3) c.t = c.dur - 0.3;
  }
  key(k) {
    const c = this.cur; if (!c) return false;
    if (c.opts) { if (k !== 'back') this.list.key(k); return true; }
    if (k === 'ok' || k === 'back') this.advance();
    else if (k === 'menu' && this.canSkip) this.skip();
    return true;
  }
  finish(v) {
    const c = this.cur; if (!c) return;
    this.cur = null;
    if (c.kind === 'say') { this.el.hidden = true; this.ch.hidden = true; }
    if (c.kind === 'card') this.card.hidden = true;
    if (c.kind === 'nar' && this.skipping) this.nar.hidden = true;
    c.res(v);
  }
  clear() { this.cur = null; this.skipping = false; this.el.hidden = this.nar.hidden = this.card.hidden = true; }
}

// ---------------------------------------------------------------- toasts & tips
export class Toasts {
  constructor() { this.el = $('toasts'); this.tipEl = $('tip'); this.list = []; this.tipT = 0; }
  add(text, cls = '', dur = T.toastSec) {
    const e = h('div.win.slim.toast' + (cls ? '.' + cls : ''), text);
    this.el.append(e); this.list.push({ e, t: 0, dur });
    while (this.list.length > 4) this.list.shift().e.remove();
  }
  tip(parts, dur = 7) {
    this.tipEl.replaceChildren(...parts.map((p, i) => (i % 2 ? h('b', p) : p)));
    this.tipEl.hidden = false; this.tipT = dur; this.tipD = dur;
  }
  hideTip() { this.tipT = Math.min(this.tipT, 0.3); }
  update(dt) {
    for (const t of this.list) { t.t += dt; t.e.style.opacity = clamp(Math.min(t.t / 0.15, (t.dur - t.t) / 0.4)); t.e.style.transform = `translateY(${(1 - clamp(t.t / 0.2)) * -8}px)`; if (t.t >= t.dur) t.e.remove(); }
    this.list = this.list.filter(t => t.t < t.dur);
    if (this.tipT > 0) { this.tipT -= dt; this.tipEl.style.opacity = clamp(Math.min((this.tipD - this.tipT) / 0.25, this.tipT / 0.3)); if (this.tipT <= 0) this.tipEl.hidden = true; }
  }
  clear() { this.el.replaceChildren(); this.list = []; this.tipT = 0; this.tipEl.hidden = true; }
}

// ---------------------------------------------------------------- modal panels
// A panel is { el, key(k), update(dt), close() }. Only the top one takes input.
export class Panels {
  constructor() { this.el = $('panel'); this.stack = []; this.el.addEventListener('click', e => { if (e.target === this.el && this.top?.dismiss) this.top.dismiss(); }); }
  get top() { return this.stack[this.stack.length - 1]; }
  get open() { return this.stack.length > 0; }
  push(p) {
    this.stack.push(p);
    p.close = v => { const i = this.stack.indexOf(p); if (i < 0) return; this.stack.splice(i, 1); this.sync(); p.done?.(v); this.top?.refresh?.(); };
    this.sync();
    return p;
  }
  open_(make) { return new Promise(res => { const p = make(); p.done = res; this.push(p); }); }
  sync() { this.el.hidden = !this.stack.length; this.el.replaceChildren(...(this.top ? [this.top.el] : [])); this.onchange?.(); }
  clear() { this.stack = []; this.sync(); }
}

export function reveal(b) {
  const sc = b.closest('.scroll, .tabs'); if (!sc) return;
  const r = b.getBoundingClientRect(), p = sc.getBoundingClientRect();
  if (r.top < p.top) sc.scrollTop -= p.top - r.top + 4; else if (r.bottom > p.bottom) sc.scrollTop += r.bottom - p.bottom + 4;
  if (r.left < p.left) sc.scrollLeft -= p.left - r.left + 4; else if (r.right > p.right) sc.scrollLeft += r.right - p.right + 4;
}

// Generic spatial focus for arbitrary panel contents.
export function focusables(root) { return [...root.querySelectorAll('button, input')].filter(b => !b.disabled && b.offsetParent !== null); }
export function navKey(p, k) {
  const all = focusables(p.el); if (!all.length) return false;
  let cur = all.find(b => b.classList.contains('sel'));
  const set = b => { for (const x of p.el.querySelectorAll('.sel')) x.classList.remove('sel'); b.classList.add('sel'); reveal(b); b.dispatchEvent(new Event('navsel')); };
  if (!cur) {
    cur = all.find(b => b.dataset.first !== undefined) ?? all.find(b => b.closest('.pbody')) ?? all[0];
    if (['up', 'down', 'left', 'right'].includes(k)) { set(cur); ui.sfx('move'); return true; }
  }
  if (k === 'ok') { if (cur.tagName === 'BUTTON') cur.click(); return true; }
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k];
  if (!d) return false;
  if (cur.type === 'range' && d[0]) { cur.value = +cur.value + d[0] * (+cur.step || 1) * 2; cur.dispatchEvent(new Event('input')); cur.dispatchEvent(new Event('change')); return true; }
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bs = 1e9;
  for (const b of all) {
    if (b === cur) continue;
    const q = b.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
    const along = dx * d[0] + dy * d[1]; if (along < 4) continue;
    const off = Math.abs(dx * d[1]) + Math.abs(dy * d[0]);
    const s = along + off * 2.5; if (s < bs) { bs = s; best = b; }
  }
  if (best) { set(best); ui.sfx('move'); }
  return true;
}

export function frame(title, o = {}) {
  const p = { o };
  p.body = h('div.pbody.scroll');
  p.meta = h('span.meta');
  p.title = h('h2', title);
  p.foot = o.foot !== undefined ? h('div.pfoot', o.foot) : null;
  const x = o.noClose ? null : h('button.btn', { type: 'button', 'aria-label': 'Close', 'data-close': '', on: { click: () => p.dismiss() } }, o.closeLabel ?? '×');
  p.el = h('div.win' + (o.cls ? '.' + o.cls.split(' ').join('.') : ''), { role: 'dialog', 'aria-label': title, id: o.id }, h('div.phead', p.title, p.meta, x), o.tabs ?? null, p.body, p.foot);
  if (!o.noClose) p.dismiss = () => { ui.sfx('back'); p.close(); };
  p.key = k => { if (k === 'back' || k === 'menu') { p.dismiss?.(); return true; } if (o.key?.(k)) return true; return navKey(p, k); };
  return p;
}
export function ask(panels, title, text, options) {
  return panels.open_(() => {
    const p = frame(title, { cls: 'narrow', noClose: true, id: 'ask' });
    const list = h('div');
    p.body.append(...[].concat(text).filter(Boolean).map(t => h('p', { style: 'margin:0 .5em .8em;font-size:.9em;line-height:1.5' }, t)), list);
    const L = new List(list, { back: options.cancel !== undefined ? () => p.close(options.cancel) : null });
    L.set(options.map((o, i) => ({ key: i, label: o.label ?? o, sub: o.sub, id: o.id, act: () => p.close(i) })));
    p.key = k => { if (k === 'menu') k = 'back'; L.key(k); return true; };
    return p;
  });
}
