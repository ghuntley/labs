// DOM helpers, HUD widgets and the panel for each kind of scene.
import { CAST, nameOf } from './gfx/actor.js';
import { paintScan } from './scans.js';
import { earthAt, marsAt, ORBIT } from '../core/fly.js';
import { T } from '../core/tuning.js';
import { clamp } from '../core/util.js';
import { chunks, partsOf, briefLine, itemLine, optLines, decoyLine } from '../core/voice.js';
import { Layout } from './layout.js';

export const $ = (id) => document.getElementById(id);
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c);
  return e;
}
export const fmt = (n) => { const r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100; return r.toLocaleString('en-US'); };
const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const unquote = (t) => t.replace(/^"(.*)"$/, '$1');
export const speaker = (w) => (w === 'narr' ? '' : nameOf(w));
// Text of a line, with each character's words marked by their name.
export function said(parts) {
  if (parts.length === 1 && parts[0][0] === 'narr') return [parts[0][1]];
  return parts.flatMap(([w, t], i) => [i ? ' ' : null, w === 'narr' ? h('span', { class: 'sp', 'data-k': i }, t) : h('span', { class: 'sp ch-line', 'data-k': i }, h('em', { text: speaker(w) }), unquote(t))]);
}
let layout = null;
const mount = (e) => { e.classList.add('wid'); layout.mount(e); return e; };
// Keeps a slider's fill in step with its value.
export function fill(i) { const lo = +i.min, hi = +i.max; i.style.setProperty('--p', (((+i.value - lo) / (hi - lo || 1)) * 100).toFixed(1) + '%'); }
// iOS only moves a slider when the thumb itself is grabbed, so touches anywhere on the track are handled here.
export function touchSliders(root = document) {
  let cur = null;
  const to = (i, x) => {
    const r = i.getBoundingClientRect(), lo = +i.min, hi = +i.max, st = +i.step || 1, pad = 14;
    const v = clamp(lo + Math.round((((x - r.left - pad) / Math.max(1, r.width - pad * 2)) * (hi - lo)) / st) * st, lo, hi);
    if (Math.abs(v - +i.value) > st / 2) { i.value = v; fill(i); i.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  root.addEventListener('input', (e) => { if (e.target.type === 'range') fill(e.target); }, true);
  root.addEventListener('pointerdown', (e) => { const i = e.target; if (e.pointerType === 'touch' && i.type === 'range' && !i.disabled) cur = { i, id: e.pointerId, x: e.clientX, y: e.clientY, on: false }; }, true);
  root.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const dx = Math.abs(e.clientX - cur.x), dy = Math.abs(e.clientY - cur.y);
    if (!cur.on && dx > 6 && dx > dy) { cur.on = true; try { cur.i.setPointerCapture(e.pointerId); } catch { /* gone */ } }
    if (cur.on) to(cur.i, e.clientX);
  }, true);
  root.addEventListener('pointerup', (e) => { if (!cur || e.pointerId !== cur.id) return; if (cur.on || Math.hypot(e.clientX - cur.x, e.clientY - cur.y) < 10) to(cur.i, e.clientX); cur.i.dispatchEvent(new Event('change', { bubbles: true })); cur = null; }, true);
  root.addEventListener('pointercancel', (e) => { if (cur && e.pointerId === cur.id) cur = null; }, true);
}
const shake = (e) => { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); };

// ------------------------------------------------------------ HUD
export class Hud {
  constructor() { this.g = {}; this.marks = new Map(); this.subT = 0; this.warnT = 0; this.hintT = 0; this.capT = 0; this.shown = 0; this.queue = []; this.pages = []; this.layout = layout = new Layout(); }
  reset() {
    this.clearPlay(); $('near').replaceChildren();
    for (const id of ['sub', 'warn']) $(id).classList.remove('on', 'voiced');
    $('sub').replaceChildren(); $('warn').textContent = ''; $('caption').textContent = '';
    this.subT = this.warnT = this.capT = 0; this.queue = []; this.pages = [];
  }
  // Removes everything that belongs to live play.
  clearPlay() {
    $('gauges').replaceChildren(); this.g = {}; $('marks').replaceChildren(); this.marks.clear(); this.layout.clear();
    $('prompt').hidden = true; $('compass').hidden = true; $('hint').textContent = ''; $('objective').textContent = ''; this.hintT = 0;
  }
  gauge(id, label, v, text, low) {
    let g = this.g[id];
    if (!g) { g = this.g[id] = { b: h('b'), lag: h('i', { class: 'lag' }), i: h('i') }; g.e = h('div', { class: 'gauge', 'data-g': id }, h('span', { class: 'lbl', text: label }), g.b, h('div', { class: 'bar' }, g.lag, g.i)); $('gauges').append(g.e); }
    const s = clamp(v, 0, 1).toFixed(3); g.i.style.setProperty('--v', s); g.lag.style.setProperty('--v', s); setText(g.b, text); g.e.classList.toggle('low', !!low);
  }
  obj(t) { setText($('objective'), t); }
  sub(text, who, dur) {
    if (!text) return;
    const d = dur || clamp(2 + text.length * 0.055, 3.5, 9);
    if ($('sub').classList.contains('voiced') && this.subT > 0) { this.queue = [[text, who, d]]; return; }
    if (this.subT > 1.5 && this.queue.length < 3) { this.queue.push([text, who, d]); this.subT = Math.min(this.subT, 3); return; }
    this.showSub(text, who, d);
  }
  showSub(text, who, d, voiced) {
    const parts = chunks(text), total = parts.reduce((a, c) => a + c.length, 0) || 1;
    this.subT = d; this.subWho = who; let left = d;
    this.pages = parts.slice(1).map((c, i) => [(left -= (d * parts[i].length) / total), c]);
    this.page(parts[0]); $('sub').classList.add('on'); $('sub').classList.toggle('voiced', !!voiced);
  }
  page(text) { $('sub').replaceChildren(h('span', null, this.subWho ? h('b', { text: this.subWho }) : null, text)); }
  // A subtitle that follows a spoken line.
  voiceSub(text, who, d) { this.queue = []; this.showSub(unquote(text), who, d, true); }
  warn(t, d = 1.6) { $('warn').textContent = t; $('warn').classList.add('on'); this.warnT = d; }
  hint(html, d = 6) { $('hint').innerHTML = html; $('hint').classList.remove('off'); this.hintT = d; }
  caption(t) { $('caption').textContent = `[${t}]`; this.capT = 2.5; }
  toast(title, text, cls = '') {
    const f = $('feed'), e = h('div', { class: 'toast ' + cls }, h('b', { text: title }), text ? ' ' + text : '');
    f.append(e); while (f.children.length > (this.layout.mode === 'wide' ? 3 : 2)) f.firstChild.remove();
    setTimeout(() => { e.style.opacity = 0; setTimeout(() => e.remove(), 500); }, T.toastS * 1000);
  }
  prompt(text, key, v) {
    const p = $('prompt'); if (p.hidden !== !text) p.hidden = !text; if (!text) return;
    setText(p.children[0], key); setText(p.children[1], text); p.children[2].style.setProperty('--v', v || 0);
  }
  // Bearing and distance to the objective, kept in the corner.
  compass(rel, text) {
    const c = $('compass'); if (c.hidden !== (rel === null)) c.hidden = rel === null; if (rel === null) return;
    c.firstChild.style.transform = `rotate(${(-rel).toFixed(2)}rad)`; setText(c.lastChild, text);
  }
  // A wordless marker over a point in the world. Its label lives at the edge of the screen.
  mark(id, pr, cls = '', color) {
    let m = this.marks.get(id);
    if (!pr) { if (m) { m.remove(); this.marks.delete(id); } return; }
    if (!m) { m = h('div', { class: 'mark ' + cls }); if (color) m.style.setProperty('--c', color); $('marks').append(m); this.marks.set(id, m); }
    const W = innerWidth, H = innerHeight; let x = pr.x, y = pr.y, edge = false;
    if (pr.behind) { x = 1 - x; y = 1 - y; }
    if (pr.behind || x < 0.04 || x > 0.96 || y < 0.08 || y > 0.92) {
      edge = true; let dx = x - 0.5, dy = y - 0.5; if (pr.behind && Math.abs(dx) < 0.3) dx = dx < 0 ? -0.5 : 0.5;
      const k = Math.min(0.45 / (Math.abs(dx) || 1e-6), 0.38 / (Math.abs(dy) || 1e-6)); x = 0.5 + dx * k; y = 0.5 + dy * k; m.style.setProperty('--a', Math.atan2(dy * H, dx * W) + 'rad');
    }
    m.classList.toggle('edge', edge);
    m.style.transform = `translate(${(x * W).toFixed(1)}px, ${(y * H).toFixed(1)}px) translate(-50%, -50%)`;
  }
  // Names of crewmates in view, keyed by the colour of their marker.
  nearby(list) {
    const k = list.map((p) => p.join(':')).join('|'); if (k === this.nearK) return; this.nearK = k;
    $('near').replaceChildren(...list.slice(0, 4).map(([name, color, dist]) => h('div', { style: `--c:${color}` }, h('i'), h('b', { text: name }), h('span', { text: dist }))));
  }
  update(dt, score) {
    if (this.subT > 0) {
      this.subT -= dt;
      while (this.pages.length && this.subT <= this.pages[0][0]) this.page(this.pages.shift()[1]);
      if (this.subT <= 0) { if (this.queue.length) this.showSub(...this.queue.shift()); else $('sub').classList.remove('on'); }
    }
    if (this.warnT > 0 && (this.warnT -= dt) <= 0) $('warn').classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) $('hint').classList.add('off');
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').textContent = '';
    if (this.shown !== score) { const d = score - this.shown; this.shown = d < 0 || d < 1 ? score : this.shown + Math.max(1, d * Math.min(1, dt * 6)); setText($('score'), fmt(Math.round(this.shown))); }
  }
}

// ------------------------------------------------------------ panels
function pane(s, cls, body, foot) {
  const msg = h('p', { class: 'msg', 'aria-live': 'polite' }), bl = briefLine(s.beat);
  const sc = h('div', { class: 'scroll' }, bl ? h('p', { class: 'brief', 'data-v': bl.id }, said(bl.parts)) : null, body);
  const e = h('section', { class: 'pane ' + (cls || ''), 'aria-label': s.beat.title }, sc, msg, foot ? h('footer', null, foot) : null);
  mount(e);
  return { e, sc, msg, say(t, k = '', l) { if (l) { msg.replaceChildren(...said(l.parts).filter(Boolean)); msg.dataset.v = l.id; } else { msg.textContent = t || ''; delete msg.dataset.v; } msg.className = 'msg ' + k; if (k === 'bad') shake(msg); } };
}
// Scrolls a panel just far enough to show one of its children.
function reveal(box, e) {
  const a = box.getBoundingClientRect(), b = e.getBoundingClientRect();
  if (b.top < a.top) box.scrollTop += b.top - a.top - 8; else if (b.bottom > a.bottom) box.scrollTop += Math.min(b.bottom - a.bottom + 8, b.top - a.top);
}
const btn = (text, fn, o = {}) => h('button', { type: 'button', onclick: fn, ...o }, text);
// A stepper that repeats while held.
function stepper(d, label, fn) {
  let timer = 0, ran = false;
  const stop = () => { clearTimeout(timer); timer = 0; };
  const again = (ms) => { timer = setTimeout(() => { if (!b.isConnected) return stop(); ran = true; fn(); again(T.repeatEveryMs); }, ms); };
  const b = btn(d < 0 ? '−' : '+', () => { if (!ran) fn(); ran = false; }, { 'aria-label': (d < 0 ? 'Decrease ' : 'Increase ') + label });
  b.addEventListener('pointerdown', (e) => { if (e.button) return; ran = false; stop(); again(T.repeatDelayMs); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, stop);
  return b;
}
const hintBtn = (s) => btn('Hint', () => s.act('hint'), { class: 'hintb', title: 'Reveals part of the answer for a few points' });

export function makePanel(s, ctx) {
  const k = s.beat.kind === 'fly' ? s.beat.mode : s.beat.kind;
  const p = (PANELS[k] || (() => ({})))(s, ctx);
  if (s.beat.kind !== 'talk' && ctx.voice && ctx.voiced()) ctx.voice.play(briefLine(s.beat), T.voiceCardDelayS);
  return { update() {}, on() {}, key() { return false; }, ...p };
}

const PANELS = {
  talk(s, ctx) {
    const b = s.beat, chat = b.look === 'chat', V = ctx.voice;
    let root, typed = 0, full = '', span = null, log, seq = [], at = 0, wait = -1, heard = false, shown = null, first = true, live = false;
    if (chat) { log = h('div', { class: 'log' }); const box = h('div', { class: 'reply' }); root = pane(s, 'chat', [log]); root.box = box; root.msg.replaceWith(box); }
    else root = mount(h('div', { class: 'talk' }));
    let intro = !chat && b.brief && !ctx.resumed ? briefLine(b) : null;
    let clock = b.id === '11.chat' ? 11 * 60 + 6 : b.id === '25.congrats' ? 12 * 60 + 55 : 8 * 60 + (b.idx % 7) * 23;
    const stamp = () => { clock += clock === 666 || clock === 775 ? 12 : 6 + ((clock * 7) % 9); return `[${String(((clock / 60) | 0) % 24).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}] `; };
    const advance = () => { wait = -1; if (intro) { intro = null; begin(); return; } V?.stop(); s.act('next'); };
    const next = () => {
      if (at < seq.length - 1) { V?.stop(); at++; show(); V?.play(seq.slice(at)); return; }
      if (!live && !intro && span && typed < full.length) { typed = full.length; span.textContent = full; return; }
      advance();
    };
    const whole = (L) => L.parts.map((q) => q[1]).join(' ');
    const logLine = (L) => {
      const w = L.parts[0][0], text = whole(L), as = L.as || w, late = b.ci >= 24;
      const who = as === 'jpl' ? (late ? 'HOUSTON' : 'JPL') : late && as === 'watney' ? 'MAV' : (nameOf(as).split(' ').pop() || '').toUpperCase();
      log.append(h('p', { class: w === 'narr' ? 'narr' : w === 'watney' ? 'me' : '', 'data-v': L.id, text: w === 'narr' ? text : `${stamp()}${who}: ${text}` })); log.scrollTop = log.scrollHeight;
    };
    const mixed = (L) => L.parts.some((q) => q[0] !== L.parts[0][0]);
    const show = (k = 0) => {
      const L = seq[at]; if (!L) return;
      if (chat) { if (shown !== L) logLine(L); shown = L; return; }
      shown = L;
      const split = live && mixed(L), [w, text] = split ? L.parts[k] : [L.parts[0][0], whole(L)], c = CAST[w] || [null, w, ''];
      full = split ? unquote(text) : text; typed = ctx.prefs.instant || intro || live ? full.length : 0;
      span = h('span', { text: full.slice(0, typed) });
      const remote = c[0] && !ctx.present(w), focus = document.activeElement?.id === 'next';
      root.replaceChildren(h('button', { class: 'line' + (w === 'narr' ? ' narr' : ''), id: 'next', type: 'button', onclick: next, 'aria-label': (c[1] ? c[1] + ': ' : '') + full, 'data-v': L.id },
        c[1] ? h('span', { class: 'who' }, c[1], h('small', { text: remote ? 'Radio' : c[2] })) : null, span, h('span', { class: 'more', text: '▸' })));
      if (focus) $('next').focus({ preventScroll: true });
    };
    const begin = () => {
      if (s.over) return;
      span = null; at = 0; wait = -1; heard = false; shown = null; live = !!V && ctx.voiced();
      const L = s.line;
      seq = intro ? [intro] : L?.j !== undefined ? optLines(b, L.i, L.j) : L ? [{ ...itemLine(b, s.i), as: L.as }] : [];
      if (!live) seq = seq.slice(-1);
      const opts = !intro && s.asking ? s.opts.map((o, i) => btn([h('kbd', { text: i + 1 }), ' ', o.text], () => { V?.stop(); s.act('choose', i); }, { disabled: s.tried.has(i), 'data-opt': i })) : null;
      if (chat) root.box.replaceChildren(opts ? h('div', null, h('div', { class: 'lbl', text: s.item.text, 'data-v': `${b.id}/i${s.i}` }), h('div', { class: 'opts' }, opts)) : btn('Continue', next, { class: 'primary', id: 'next' }));
      else if (opts) { root.classList.add('asking'); root.replaceChildren(h('div', { class: 'q', text: s.item.text, 'data-v': `${b.id}/i${s.i}` }), h('div', { class: 'opts' }, opts)); }
      else root.classList.remove('asking');
      show();
      if (chat) { log.scrollTop = log.scrollHeight; if (opts) root.sc.scrollTop = root.sc.scrollHeight; }
      if (!V) return;
      if (!live) { V.stop(); return; }
      const lead = chat && first && !ctx.resumed ? [briefLine(b)] : [];
      if (opts) { if (s.tried.size) V.stop(); else V.play([...lead, itemLine(b, s.i)], 0.1); }
      else V.play([...lead, ...seq], first ? T.voiceCardDelayS : 0.1);
      V.preload([itemLine(b, s.i + 1), ...(opts ? s.item.opts.flatMap((_, j) => optLines(b, s.i, j).slice(0, 1)) : [])]);
    };
    if (ctx.resumed && chat) for (const it of s.log) if (it !== s.line) logLine({ id: '', parts: partsOf(it), as: it.as });
    begin();
    return {
      resume() { begin(); },
      on(e) { if (e.type === 'line') { if (first) first = false; else begin(); } },
      part(L, k, clip) {
        const i = seq.findIndex((q) => q.id === L.id); if (i < 0) return;
        heard = !clip.silent;
        if (i !== at || (k > 0 && mixed(seq[i]))) { at = i; show(k); }
      },
      idle(L, cut) {
        if (!seq.length || L.id !== seq[seq.length - 1].id) return;
        if (!cut && heard) wait = T.voiceAdvanceS;
        else if (live && !chat && mixed(seq[at])) { live = false; show(); }
      },
      replay() { wait = -1; return seq.length ? seq.slice(at) : itemLine(b, s.i); },
      update(dt) {
        if (span && typed < full.length) { typed = Math.min(full.length, typed + dt * T.typeCps); span.textContent = full.slice(0, typed | 0); }
        if (wait >= 0 && (wait -= dt) < 0 && ctx.prefs.autoNext && ctx.voiced() && !s.over) advance();
      },
      key(e) {
        if (s.asking && !intro) { const i = +e.key - 1; if (i >= 0 && i < s.opts.length) { s.act('choose', i); return true; } return false; }
        if (['Enter', 'Space', 'KeyE'].includes(e.code)) { next(); return true; } return false;
      },
    };
  },

  calc(s) {
    const b = s.beat, rows = {};
    const vars = b.vars.map((v) => {
      const out = h('output'); let ctl, sync;
      if (v.type === 'range') {
        const inp = h('input', { type: 'range', min: v.min, max: v.max, step: v.step, value: v.init, 'aria-label': v.label, oninput: () => { s.act('set', v.id, +inp.value); draw(); } });
        const rep = (d) => stepper(d, v.label, () => { s.act('nudge', v.id, d); draw(); });
        ctl = h('div', { class: 'row' }, rep(-1), inp, rep(1)); sync = (x) => { inp.value = x; fill(inp); out.textContent = `${fmt(x)} ${v.unit}`; };
      } else if (v.type === 'toggle') {
        const t = btn('', () => { s.act('set', v.id, !s.v[v.id]); draw(); }, { 'aria-label': v.label }); ctl = h('div', { class: 'picks' }, t);
        sync = (x) => { t.textContent = x ? '✓ Yes' : 'No'; t.setAttribute('aria-pressed', String(!!x)); };
      } else {
        const bs = v.opts.map(([l, x]) => btn(l, () => { s.act('set', v.id, x); draw(); })); ctl = h('div', { class: 'picks', role: 'group', 'aria-label': v.label }, bs);
        sync = (x) => bs.forEach((e, i) => e.setAttribute('aria-pressed', String(v.opts[i][1] === x)));
      }
      rows[v.id] = { sync, e: h('div', { class: 'var', 'data-var': v.id }, h('label', null, h('span', { text: v.label }), out), v.hint ? h('small', { text: v.hint }) : null, ctl) };
      return rows[v.id].e;
    });
    const outs = (b.outs || []).filter((o) => o.label && o.label !== '-').map((o) => ({ o, e: h('b') }));
    const goals = b.items.map((g) => h('li', { text: g.label }));
    const go = btn('Commit', () => s.act('go'), { class: 'primary', id: 'go' });
    const P = pane(s, 'calc', [h('div', { class: 'vars' }, vars)], [hintBtn(s), btn('Reset', () => { s.act('reset'); P.say(''); draw(); }), go]);
    P.msg.before(h('div', { class: 'readout' }, outs.length ? h('div', { class: 'outs' }, outs.map(({ o, e }) => h('div', null, h('span', { text: o.label }), e))) : null, h('ul', { class: 'goals' }, goals)));
    function draw() {
      for (const id in rows) rows[id].sync(s.v[id]);
      for (const { o, e } of outs) e.textContent = `${fmt(s.r.env[o.id])} ${o.unit}`;
      goals.forEach((g, i) => g.classList.toggle('ok', s.r.goals[i]));
      go.classList.toggle('ready', s.r.done); go.textContent = s.r.done ? 'Commit ✓' : 'Commit';
    }
    draw();
    return { update: () => { if (P.last !== JSON.stringify(s.v)) { P.last = JSON.stringify(s.v); draw(); } }, on(e) { if (e.type === 'miss') P.say(e.why, 'bad'); if (e.type === 'goal') P.say(s.r.done ? 'The numbers work.' : '', 'good'); if (e.type === 'hinted') { rows[e.id].e.classList.add('hinted'); reveal(P.sc, rows[e.id].e); } } };
  },

  build(s, ctx) {
    const steps = h('ol', { class: 'steps' }), ask = h('div', { class: 'ask' }), count = h('div', { class: 'lbl' });
    const bs = s.opts.map((o, i) => btn(o.label, () => s.act('pick', i), { 'data-pick': i }));
    const P = pane(s, 'build', [count, ask, h('div', { class: 'choices' }, bs), steps], [hintBtn(s)]);
    const draw = () => { count.textContent = `Step ${Math.min(s.i + 1, s.beat.items.length)} of ${s.beat.items.length}`; ask.textContent = s.item.label; bs.forEach((b, i) => { b.disabled = s.opts[i].left <= 0; b.classList.toggle('used', b.disabled); }); };
    draw();
    return { on(e) {
      if (e.type === 'placed') { bs.forEach((b) => b.classList.remove('hint')); const l = itemLine(s.beat, e.n - 1); steps.prepend(h('li', { 'data-v': l.id }, h('b', { text: e.item.pick }), said(l.parts))); P.say(''); draw(); if (!s.done) ctx.voice?.follow(l); }
      if (e.type === 'wrong') { shake(bs[e.k]); draw(); const d = s.opts[e.k].d; P.decoy = d === undefined ? null : decoyLine(s.beat, d); }
      if (e.type === 'miss') { P.say(e.why, 'bad', P.decoy); if (P.decoy) ctx.voice?.play(P.decoy, 0.15); P.decoy = null; }
      if (e.type === 'hinted' && bs[e.k]) { bs[e.k].classList.add('hint'); reveal(P.sc, bs[e.k]); }
    } };
  },

  scan(s, ctx) {
    const cv = h('canvas', { width: 1024, height: 768 }), wrap = h('div', { class: 'scanwrap', role: 'application', 'aria-label': 'Image. Click to mark, or use arrow keys and Enter.', tabindex: 0 });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
    wrap.append(cv, svg); paintScan(cv, s.beat).catch(() => P.say('Imagery failed to load.', 'bad'));
    if (s.beat.img === 'pano') cv.animate?.([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 2500, easing: 'steps(24)' });
    const ask = h('div', { class: 'ask' }), count = h('div', { class: 'lbl' });
    const found = h('ol', { class: 'found' });
    const P = pane(s, 'wide scan', [h('div', { class: 'scanhead' }, count, ask), wrap, found], [hintBtn(s)]);
    const pin = (x, y, cls) => { const p = h('div', { class: `pin ${cls}`, style: `left:${x * 100}%;top:${y * 100}%` }); wrap.append(p); return p; };
    // pointer events, because a quick second tap may never become a click
    let down = null;
    wrap.addEventListener('pointerdown', (e) => { down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; });
    wrap.addEventListener('pointercancel', () => { down = null; });
    wrap.addEventListener('pointerup', (e) => {
      if (!down || !e.isPrimary || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 14) { down = null; return; }
      down = null; const r = wrap.getBoundingClientRect(); s.act('pick', (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });
    const draw = () => { count.textContent = `Find ${s.i + 1} of ${s.beat.items.length}`; ask.textContent = s.item.label; };
    draw(); let cur = null, cx = 0.5, cy = 0.5;
    return {
      on(e) {
        if (e.type === 'found') {
          wrap.querySelectorAll('.hint').forEach((n) => n.remove()); pin(e.item.x, e.item.y, '').setAttribute('aria-label', e.item.label); found.append(h('li', { text: e.item.label })); const l = itemLine(s.beat, e.n - 1); P.say(e.item.text, 'good', l); if (!s.done) ctx.voice?.follow(l);
          if (s.beat.line && e.n > 1) { const a = s.beat.items[e.n - 2], l = document.createElementNS(svg.namespaceURI, 'line'); for (const [k, v] of Object.entries({ x1: a.x * 100, y1: a.y * 100, x2: e.item.x * 100, y2: e.item.y * 100, stroke: '#7fe0a0', 'stroke-width': 0.5, 'stroke-dasharray': '1.5 1' })) l.setAttribute(k, v); svg.append(l); }
          if (!s.done) draw();
        }
        if (e.type === 'wrong') { const p = pin(e.x, e.y, 'x'); setTimeout(() => p.remove(), 1000); P.say('Nothing conclusive there.', 'bad'); }
        if (e.type === 'hinted') { wrap.querySelectorAll('.hint').forEach((n) => n.remove()); pin(e.x + 0.02, e.y - 0.015, 'hint'); }
      },
      key(e) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[e.code];
        if (d) { cx = clamp(cx + d[0] * 0.03, 0, 1); cy = clamp(cy + d[1] * 0.03, 0, 1); cur ||= pin(cx, cy, 'cur'); cur.style.left = cx * 100 + '%'; cur.style.top = cy * 100 + '%'; return true; }
        if (cur && (e.code === 'Enter' || e.code === 'Space')) { s.act('pick', cx, cy); return true; }
        return false;
      },
    };
  },

  code(s, ctx) {
    const word = h('div', { class: 'word' + (s.mode === 'patch' ? ' bytes' : '') }), seq = h('div', { class: 'seq' }), info = h('div', { class: 'lbl info' });
    let dial = null, needle = null;
    if (s.mode === 'hex') {
      dial = h('canvas', { class: 'dial', width: 600, height: 330 });
      needle = (k) => {
        const g = dial.getContext('2d'); g.clearRect(0, 0, 600, 330); const cx = 300, cy = 300, R = 250;
        for (let i = 0; i < 16; i++) { const a = Math.PI + (i / 15) * Math.PI, on = i === k; g.fillStyle = on ? '#ff8a3d' : '#3a2c24'; g.beginPath(); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 22, 0, 7); g.fill(); g.fillStyle = on ? '#1c0c04' : '#e8dccf'; g.font = '600 24px Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i.toString(16).toUpperCase(), cx + Math.cos(a) * R, cy + Math.sin(a) * R + 1); }
        if (k >= 0) { const a = Math.PI + (k / 15) * Math.PI; g.strokeStyle = '#6fd3ff'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34)); g.stroke(); }
        g.fillStyle = '#c9a24a'; g.beginPath(); g.moveTo(cx, cy - 30); g.lineTo(cx + 28, cy + 18); g.lineTo(cx - 28, cy + 18); g.fill();
      };
    }
    const keys = s.keys.map((k) => btn(k === '.' ? '• Dot' : k === '-' ? '— Dash' : k, () => s.act('key', k), { 'data-key': k }));
    const pad = h('div', { class: 'keypad ' + s.mode }, keys);
    const nx = btn('Continue', () => s.act('next'), { class: 'primary', id: 'next', hidden: true });
    const P = pane(s, 'code ' + s.mode, [h('div', { class: 'codeview' }, info, dial, word, seq)], [nx]);
    P.msg.before(pad); const foot = nx.parentElement; foot.hidden = true;
    const sym = (c) => (c === '.' ? '•' : c === '-' ? '—' : c);
    const draw = () => {
      info.textContent = s.mode === 'hex' ? `Incoming ${s.i + 1}/${s.beat.items.length} · read the camera` : s.mode === 'morse' ? `Message ${s.i + 1}/${s.beat.items.length} · lay the stones` : `Step ${s.i + 1}/${s.beat.items.length} · type the bytes`;
      word.replaceChildren(...s.groups.map((g, i) => { const done = i < s.g || s.waiting; const hide = s.mode === 'hex' && !done; return h('span', { class: !g.seq ? 'sp' : done ? 'ok' : i === s.g ? 'cur' : '', text: !g.seq ? ' ' : hide ? '?' : g.ch }); }));
      const g = s.groups[s.g];
      if (g && !s.waiting) {
        const pre = s.mode === 'hex' ? '0x' : s.mode === 'morse' ? g.ch + '  ' : '';
        seq.replaceChildren(pre, ...[...g.seq].map((c, i) => h(i < s.k ? 'i' : i === s.k ? 'u' : 'span', { text: s.mode === 'hex' && i >= s.k ? '_' : sym(c) })));
      } else seq.textContent = '';
      needle?.(s.want ? parseInt(s.want, 16) : -1);
      keys.forEach((b) => b.classList.toggle('next', s.mode !== 'hex' && b.dataset.key === s.want));
      pad.hidden = s.waiting; foot.hidden = !s.waiting;
    };
    draw();
    return {
      on(e) {
        if (e.type === 'message') P.say('');
        if (e.type === 'decoded') { const l = itemLine(s.beat, s.i); P.say(e.item.text, 'good', l); if (s.i < s.beat.items.length - 1) ctx.voice?.follow(l); }
        if (e.type === 'wrong') { shake(seq); P.say(s.mode === 'hex' ? 'Check where the camera is pointing.' : 'That symbol is off. Try again.', 'bad'); }
        if (e.type === 'key') P.say('');
        if (!s.done) draw();
      },
      key(e) {
        if (s.waiting) { if (e.code === 'Enter' || e.code === 'Space') { s.act('next'); return true; } return false; }
        const k = e.key.toUpperCase(); const m = s.mode === 'morse' ? ({ '.': '.', ',': '.', ArrowLeft: '.', '-': '-', ArrowRight: '-' }[e.key]) : k;
        if (m && s.keys.includes(m)) { s.act('key', m); return true; } return false;
      },
    };
  },

  orbit(s) {
    const cv = h('canvas', { class: 'orbitc', width: 640, height: 640 }), g = cv.getContext('2d');
    const mk = (id, label, min, max, f) => {
      const o = h('output'), set = (v) => { s.act(id, clamp(v, min, max)); draw(); }, i = h('input', { type: 'range', min, max, step: 0.01, value: s[id], 'aria-label': label, oninput: () => set(+i.value) });
      const rep = (d) => stepper(d, label, () => set(s[id] + d * 0.02));
      return { sync() { i.value = s[id]; fill(i); o.textContent = f(s[id]); }, e: h('div', { class: 'var' }, h('label', null, h('span', { text: label }), o), h('div', { class: 'row' }, rep(-1), i, rep(1))) };
    };
    const a = mk('thrust', 'Ion thrust', 0, 1, (v) => Math.round(v * 100) + '%'), b = mk('swing', 'Earth flyby angle', -0.6, 1.2, (v) => Math.round((v * 180) / Math.PI) + '°');
    const o1 = h('b'), o2 = h('b');
    const go = btn('Run trajectory', () => s.act('go'), { class: 'primary', id: 'go' });
    const key = h('div', { class: 'legend' }, [['#5ab0ff', 'Earth'], ['#ff7a4a', 'Mars'], ['#fff', 'Hermes']].map(([c, t]) => h('span', { style: `--c:${c}`, text: t })));
    const P = pane(s, 'orbit', [h('div', { class: 'vars' }, a.e, b.e)], [hintBtn(s), go]);
    P.sc.before(h('div', { class: 'chart' }, cv, h('div', { class: 'chartside' }, key, h('div', { class: 'outs' }, h('div', null, h('span', { text: 'Closest approach' }), o1), h('div', null, h('span', { text: 'Arrival' }), o2)))));
    const X = (p) => [320 + p[0] * 165, 320 - p[1] * 165];
    const dot = (p, r, c) => { const [x, y] = X(p); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    function paint(u = 1) {
      g.fillStyle = '#05070c'; g.fillRect(0, 0, 640, 640);
      for (const [r, c] of [[1, '#2a4a70'], [ORBIT.marsR, '#6a3020']]) { g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); g.arc(320, 320, r * 165, 0, 7); g.stroke(); }
      dot([0, 0], 12, '#ffd27a');
      const pts = s.tr.pts, n = Math.max(1, Math.floor(pts.length * u));
      g.lineWidth = 3; g.strokeStyle = s.ok ? '#7fe0a0' : '#ffc08a'; g.beginPath(); pts.slice(0, n).forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...X(p))); g.stroke();
      const t = u < 1 ? pts[n - 1][2] : s.tr.t;
      dot(earthAt(t), 11, '#5ab0ff'); dot(marsAt(t), 11, '#ff7a4a'); dot(pts[n - 1], 7, '#fff');
    }
    function draw() { a.sync(); b.sync(); o1.textContent = s.tr.miss < s.tol ? 'Intercept ✓' : `${Math.round(s.tr.miss * 150)} M km`; o2.textContent = `Sol ${s.tr.sol}`; go.classList.toggle('ready', s.ok); paint(); }
    draw(); let last = '';
    return { cue(l) { P.say('', 'good', l); }, update() { const k = s.thrust + ',' + s.swing; if (k !== last) { last = k; draw(); } if (s.flying) paint(Math.min(1, s.flying)); }, on(e) { if (e.type === 'miss') P.say(e.why, 'bad'); if (e.type === 'launch') { P.say('Intercept confirmed. Hermes swings past Earth.', 'good'); go.disabled = true; } } };
  },

  proc(s, ctx) {
    const L = s.labels, meter = (label, inner) => { const em = h('em'); return { em, e: h('div', { class: 'meter' }, h('div', { class: 'lbl' }, h('span', { text: label }), em), h('div', { class: 'track' }, inner)) }; };
    const hold = (a, text) => holdBtn(ctx, a, text);
    if (s.mode === 'pulse') {
      const band = h('div', { class: 'band' }), nd = h('div', { class: 'needle' }), m = meter(L[1], [band, nd]);
      const pips = h('div', { class: 'pips', 'aria-label': L[2] }, Array.from({ length: s.n }, () => h('i')));
      mount(h('div', { class: 'inst pulse' }, h('div', { class: 'meters' }, m.e, pips), h('div', { class: 'ctlrow', 'data-game-controls': true }, hold('act', L[0]))));
      return { update() { band.style.left = (s.zone - s.win_) * 100 + '%'; band.style.width = s.win_ * 200 + '%'; nd.style.left = s.needle * 100 + '%'; setText(m.em, `${L[2]} ${s.hits}/${s.n}`); [...pips.children].forEach((p, i) => p.classList.toggle('on', i < s.hits)); } };
    }
    const band = h('div', { class: 'band' }), nd = h('div', { class: 'needle' }), m = meter(L[2], [band, nd]), st = h('div', { class: 'state' });
    const f2 = h('div', { class: 'fillb' }), m2 = meter(s.mode === 'twin' ? L[3] : 'Risk', [f2, h('div', { class: 'band hot', style: 'left:80%;width:20%' })]);
    const f3 = h('div', { class: 'fillb', style: 'background:var(--cy)' }), m3 = meter(s.mode === 'twin' ? L[4] : L[2], [f3]);
    if (s.mode !== 'twin') m.e.querySelector('.lbl span').textContent = L[1];
    m.e.classList.add('main');
    mount(h('div', { class: 'inst' }, st, h('div', { class: 'meters' }, m.e, m2.e, m3.e), h('div', { class: 'ctlrow', 'data-game-controls': true }, hold('act', L[0]), s.mode === 'twin' ? hold('alt', L[1]) : null)));
    return { update() {
      band.style.left = (s.band - s.half) * 100 + '%'; band.style.width = s.half * 200 + '%'; nd.style.left = s.val * 100 + '%';
      const r = s.mode === 'twin' ? s.heat : s.danger; f2.style.transform = `scaleX(${r})`; setText(m2.em, Math.round(r * 100) + '%');
      f3.style.transform = `scaleX(${s.progress})`; setText(m3.em, Math.round(s.progress * 100) + '%');
      const t = s.inBand ? '✓ Steady' : s.val < s.band ? '▲ Too low: hold' : '▼ Too high: release'; setText(st, t); st.className = 'state ' + (s.inBand ? 'ok' : 'bad');
    } };
  },

  ascend(s) {
    const zone = h('div', { class: 'zone' }), dot = h('div', { class: 'dot' }), push = h('div', { class: 'push', hidden: true });
    const k = (s.tol / 1.6) * 100; zone.style.width = zone.style.height = k + '%';
    mount(h('div', { class: 'scope' }, zone, push, dot));
    const t = tele(['Altitude', 'Velocity', 'Stress']);
    return { update() {
      dot.style.left = 50 + (s.x / 1.6) * 50 + '%'; dot.style.top = 50 - (s.y / 1.6) * 50 + '%'; zone.classList.toggle('out', s.inBand === false);
      push.hidden = !(s.gustOn > 0); if (s.gustOn > 0) push.style.transform = `rotate(${Math.atan2(s.gy, -s.gx)}rad)`;
      const lie = s.beat.sim && s.progress > 0.3 && s.progress < 0.45 ? 0.6 : 1;
      t[0](s.countdown > 0 ? `T−${Math.ceil(s.countdown)}` : `${(s.alt ** 1.6 * 140 * lie).toFixed(1)} km`); t[1](`${fmt(s.alt ** 1.3 * 4100)} m/s`); t[2](Math.round(s.stress * 100) + '%', s.stress > 0.6 ? 'bad' : '');
    } };
  },
  dock(s) {
    const t = tele(['Range', 'Closing', 'Offset', 'Fuel']);
    return { update() { t[0](s.z.toFixed(1) + ' m'); t[1](s.vz.toFixed(2) + ' m/s', s.vz <= s.maxClose ? 'ok' : s.z < 20 ? 'bad' : ''); t[2](s.off.toFixed(1) + ' m', s.off < s.tol ? 'ok' : s.z < 15 ? 'bad' : ''); t[3](Math.round(s.fuel * 100) + '%', s.fuel < 0.2 ? 'bad' : ''); } };
  },
  eva(s) {
    const t = tele(s.crawl ? ['Handholds', 'Time'] : ['Range', 'Rel. speed', 'Tether left', 'Fuel', 'Time']);
    const clock = () => { const r = Math.max(0, s.limit - s.t); return [`${(r / 60) | 0}:${String((r % 60) | 0).padStart(2, '0')}`, r < 15 ? 'bad' : '']; };
    return { update() {
      if (s.crawl) { t[0](`${s.i}/${s.holds.length}`); t[1](...clock()); return; }
      t[0](s.dist.toFixed(1) + ' m', s.dist < T.evaGrabM * s.D.window ? 'ok' : ''); t[1](s.rel.toFixed(1) + ' m/s', s.rel < T.evaGrabMps * s.D.window ? 'ok' : s.dist < 15 ? 'bad' : '');
      t[2](Math.round(s.tether - s.line) + ' m'); t[3](Math.round(s.fuel * 100) + '%', s.fuel < 0.25 ? 'bad' : ''); t[4](...clock());
    } };
  },
};

function tele(names) {
  const e = mount(h('div', { class: 'tele' }));
  return names.map((n) => { const b = h('b'); e.append(h('div', null, h('span', { text: n }), b)); return (v, c = '') => { setText(b, v); if (b.className !== c) b.className = c; }; });
}
export function holdBtn(ctx, a, text) {
  const b = h('button', { type: 'button', tabindex: -1, 'data-hold': a }, h('kbd', { text: ctx.key(a) }), h('span', { text }));
  bindHold(b, ctx.input, a); return b;
}
export function bindHold(b, input, a) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture?.(e.pointerId); } catch { /* pointer already gone */ } input.press(a); b.classList.add('on'); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { input.release(a); b.classList.remove('on'); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
