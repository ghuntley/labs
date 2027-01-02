// The heads-up display. Text stays along the edges; only wordless markers float over the scene.
import { pages, pageAt, teaser } from '../core/subs.js';
import { T } from '../core/tuning.js';
import { clamp } from '../core/world.js';
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const C = { cream: '#f6e8c8', mustard: '#e8a92c', rust: '#d4582a', avocado: '#9aa83a', teal: '#3f9a94', dim: 'rgba(246,232,200,.18)' };
const ARROWS = { 2: ['◀', '▶'], 3: ['◀', '▲', '▶'], 4: ['◀', '▼', '▲', '▶'] };

export const hintFor = (g, dev, keys) => {
  const own = g.game?.help; if (own) return typeof own === 'function' ? own(dev, keys) : own[dev] ?? own.keys ?? '';
  const k = keyName(keys.act[0]), t = dev === 'touch', p = dev === 'pad', A = t ? 'Tap' : p ? 'Press A' : `Press ${k}`, H = t ? 'Hold' : p ? 'Hold A' : `Hold ${k}`, M = t ? 'Drag' : p ? 'Use the stick' : 'Use A / D';
  return { walk: t ? 'Left thumb to walk, drag right to look' : p ? 'Left stick to walk' : 'WASD to walk, drag to look', timing: `${A} in the zone`, rhythm: g.game?.o?.lanes > 1 ? `${t ? 'Swipe' : 'Use the arrows'} or ${A.toLowerCase()} on the beat` : `${A} on the beat`,
    charge: `${H}, release in the zone`, mix: `${H} to pour, release in the zone`, balance: `${M} to stay centred`, mash: `${H} or keep pressing`, dodge: t ? 'Swipe left or right to dodge' : `${M} to dodge`,
    abide: `${H} to keep your cool`, scrub: t ? 'Rub back and forth' : `${M} back and forth, or drag`, drive: t ? 'Steer with your left thumb' : p ? 'RT to drive, stick to steer' : 'W / S to drive, A / D to steer' }[g.game?.kind || g.ctl] || '';
};

export class Hud {
  constructor(prefs) { this.prefs = prefs; this.cache = {}; this.cv = $('marks'); this.cx = this.cv.getContext('2d'); this.tc = $('trackcv'); this.tx = this.tc.getContext('2d'); this.resize(); }
  resize() { const d = Math.min(devicePixelRatio || 1, 2); this.dpr = d; this.W = innerWidth; this.H = innerHeight; this.cv.width = this.W * d; this.cv.height = this.H * d; }
  text(id, s) { s = String(s ?? ''); if (this.cache[id] !== s) { this.cache[id] = s; $(id).textContent = s; } }
  vis(id, on) { on = !!on; if (this.cache['v' + id] !== on) { this.cache['v' + id] = on; $(id).hidden = !on; } }
  cls(id, c, on) { const k = `c${id}.${c}`; on = !!on; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  bar(id, v) { const s = clamp(v, 0, 1).toFixed(3); if (this.cache['b' + id] !== s) { this.cache['b' + id] = s; $(id).style.setProperty('--v', s); } }
  data(k, v) { v = String(v); if (document.body.dataset[k] !== v) document.body.dataset[k] = v; }

  reset(label) {
    this.text('chapter', label); this.subFor = this.askFor = this.cueFor = this.docFor = this.panelFor = null; this.lag = 0; $('feed').textContent = '';
    for (const id of ['subs', 'cue', 'choices', 'prompt', 'track', 'card', 'doc', 'panel', 'meter', 'result', 'skip']) this.vis(id, false);
    for (const id of ['goal', 'count', 'timer', 'speed', 'hint', 'caption']) this.text(id, '');
    this.cls('hud', 'over', false); this.cls('hud', 'asking', false); this.cls('hud', 'reading', false); this.cls('banner', 'on', false); this.bannerT = this.capT = this.hintT = 0; this.clearMarks();
  }
  clearMarks() { this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.cv.width, this.cv.height); }
  banner(kicker, title, sub = '', sec = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.cls('banner', 'on', true); this.bannerT = sec; }
  feed(s) { const li = el('li', '', s), f = $('feed'); f.append(li); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => li.remove(), 4500); }
  pop(s, q = 1) { const p = $('pop'); p.textContent = s; p.className = `q${q}`; void p.offsetWidth; p.classList.add('on'); }
  caption(s) { if (s && this.prefs.captions) { this.text('caption', `[${s}]`); this.capT = 2.5; } }
  hint(s, sec = 6) { this.autoHint = s; this.hintT = s ? sec : 0; }

  handle(e, x) {
    if (e === 'judge') this.pop(x.label, x.q);
    else if (e === 'toast') this.feed(x.text);
    else if (e === 'banner') this.banner(x.kicker, x.title, x.sub);
  }

  update(g, dt, dev, stage, voiced) {
    const h = g.hud;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.cls('banner', 'on', false);
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    if (this.hintT > 0) this.hintT -= dt;
    this.text('goal', h.goal); this.text('count', h.count);
    this.text('timer', h.timer != null ? `${Math.floor(h.timer / 60)}:${String(Math.floor(h.timer % 60)).padStart(2, '0')}` : '');
    this.text('speed', h.speed != null ? `${h.speed} mph` : '');
    this.vis('meter', h.meter); if (h.meter) { this.text('meterlabel', h.meter.label); this.bar('meterbar', h.meter.v); }
    this.vis('mellow', !g.ch.noMellow); this.bar('mellowbar', g.mellow); this.bar('mellowlag', g.mellow);
    this.cls('mellow', 'low', g.mellow < T.mellowLow); this.text('mellowtxt', g.mellow < T.mellowLow ? 'rattled' : g.mellow > 0.85 ? 'serene' : '');
    let hint = (typeof h.hint === 'function' ? h.hint(dev, this.prefs.keys) : h.hint && typeof h.hint === 'object' ? h.hint[dev] ?? h.hint.keys : h.hint) || (this.hintT > 0 && this.prefs.hints ? this.autoHint : '');
    if (!hint && this.prefs.hints && g.free && g.idleT > T.hintAfterSec) hint = 'Follow the gold marker, or skip ahead from the pause menu.';
    this.text('hint', g.talking || g.ask ? '' : hint);
    this.vis('skip', g.talking);

    // subtitles
    const s = g.dlg || (g.bg?.line ? g.bg : null), showSub = s && (this.prefs.subs || !voiced) && !(g.cueS?.kind === 'cue');
    this.vis('subs', showSub);
    if (showSub) {
      if (this.subFor !== s) { this.subFor = s; const tight = this.H < 700 && (g.game || g.free || this.H < 480); this.pages = pages(s.line.text, Math.round((this.W < 640 ? (tight ? 60 : 90) : tight ? 80 : 130) / (this.prefs.text || 1))); }
      const narr = s.line.role === 'stranger' && !s.who;
      this.text('who', narr ? '' : s.name); this.text('line', this.pages[pageAt(this.pages, s.t / s.dur)]);
      this.cls('subs', 'narr', narr); this.cls('subs', 'fx', s.line.fx); this.cls('subs', 'over', s.over && !s.waiting); this.cls('subs', 'wait', s.waiting);
    }
    // timed line
    const c = g.cueS; this.vis('cue', c);
    if (c) {
      if (this.cueFor !== c || this.cueW !== this.W) { this.cueFor = c; this.cueW = this.W; this.text('cuekind', c.kind === 'cut' ? 'Cut in' : 'Your line'); this.text('cuetext', teaser(c.line.text, Math.round((this.W < 640 ? 52 : this.H < 480 ? 80 : 120) / (this.prefs.text || 1)))); this.text('cuekey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[0])); this.cls('cue', 'cut', c.kind === 'cut'); }
      const left = c.at - c.t, span = c.kind === 'cut' ? Math.max(0.6, c.at) : c.at;
      $('cuering').style.setProperty('--r', (1 + clamp(left / span, -0.3, 1.2) * 0.9).toFixed(3));
      this.cls('cue', 'now', Math.abs(left) * 1000 < (c.kind === 'cut' ? T.cutGoodMs : T.cueGoodMs) * g.window * 0.8); this.cls('cue', 'wait', !c.live);
    }
    // choices
    const a = g.ask; this.vis('choices', a); this.cls('hud', 'asking', a);
    if (a) {
      if (this.askFor !== a) {
        this.askFor = a; this.text('askprompt', a.prompt); this.vis('asktimer', a.sec);
        $('choicelist').replaceChildren(...a.list.map((o, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span', '', o.text)); b.style.animationDelay = `${i * 50}ms`; b.onclick = () => this.onPick?.(i); return b; }));
      }
      if (a.sec) this.bar('askbar', 1 - a.t / a.sec);
    }
    const pr = h.prompt || g.focus?.label; this.vis('prompt', pr && !g.talking);
    if (pr) { this.text('prompttext', pr); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[1] || this.prefs.keys.act[0])); }
    this.vis('card', g.card_); if (g.card_) { this.text('cardtitle', g.card_.title); this.text('cardsub', g.card_.sub); $('card').className = g.card_.kind; }
    this.vis('doc', g.doc_); this.cls('hud', 'reading', g.doc_);
    if (g.doc_ && this.docFor !== g.doc_) {
      const d = this.docFor = g.doc_; this.text('doctitle', d.title); this.text('doctext', d.text); $('doc').dataset.kind = d.kind;
      const art = this.art(d.art, stage); this.vis('docart', art); if (art) this.paint($('docart'), art, 1);
    }
    this.vis('track', h.track); if (h.track) this.track(h.track);
    this.panel(h.panel, stage, g);
    this.marks(g, stage);
  }

  art(a, stage) { return typeof a === 'function' ? a : a ? stage?.mod?.art?.[a] || stage?.dressing?.art?.[a] || null : null; }
  paint(cv, fn, v) { if (cv.width !== 480) { cv.width = 480; cv.height = 320; } const x = cv.getContext('2d'); x.clearRect(0, 0, 480, 320); x.save(); fn(x, 480, 320, v); x.restore(); }

  // Side panel: { kind: 'table', title, rows: [[a, b, mine]] } | { kind: 'text', title, text } | { kind: 'reveal', art, v } | { kind: 'frames', title, frames: [[marks, total]], now } | { kind: 'draw', draw(el, g), key }
  panel(p, stage, g) {
    this.vis('panel', p); if (!p) { this.panelFor = null; return; }
    const box = $('panel');
    if (p.kind === 'reveal') {
      if (this.panelFor?.art !== p.art) { box.replaceChildren(el('canvas')); box.className = ''; }
      this.panelFor = p; const fn = this.art(p.art, stage); if (fn && this.revV !== p.v) { this.revV = p.v; this.paint(box.firstChild, fn, p.v); } return;
    }
    const key = p.key ?? JSON.stringify(p); if (this.panelFor === key) return; this.panelFor = key; this.revV = null;
    box.className = p.wide || p.kind === 'frames' ? 'wide' : ''; box.textContent = '';
    if (p.title) box.append(el('div', 'lbl', p.title));
    if (p.kind === 'table') { const t = el('table'); for (const [a, b, me] of p.rows) { const r = el('tr', me ? 'me' : ''); r.append(el('td', '', a), el('td', '', String(b))); t.append(r); } box.append(t); }
    else if (p.kind === 'text') box.append(el('div', '', p.text));
    else if (p.kind === 'frames') { const f = el('div', 'frames'); p.frames.forEach(([m, t], i) => { const d = el('div', i === p.now ? 'now' : ''); d.append(el('small', '', m || ''), el('b', '', t ?? '–')); f.append(d); }); box.append(f); }
    else if (p.draw) p.draw(box, g);
  }

  track(t) {
    this.text('tracklabel', t.label || '');
    this.text('pips', t.pips ? (t.pips[1] <= 8 ? '●'.repeat(Math.min(t.pips[0], t.pips[1])) + '○'.repeat(Math.max(0, t.pips[1] - t.pips[0])) : `${t.pips[0]}/${t.pips[1]}`) : '');
    const cv = this.tc, W = cv.clientWidth || 400, H = cv.clientHeight || 44, d = this.dpr;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const x = this.tx; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
    const rr = (a, b, w, h, c, r = 6) => { x.fillStyle = c; x.beginPath(); x.roundRect ? x.roundRect(a, b, Math.max(0, w), h, r) : x.rect(a, b, w, h); x.fill(); };
    const y = H * 0.25, h = H * 0.5;
    const zone = () => { rr(t.lo * W, y - 3, (t.hi - t.lo) * W, h + 6, 'rgba(154,168,58,.55)', 4); x.strokeStyle = C.cream; x.lineWidth = 2; x.setLineDash([4, 3]); x.strokeRect(t.lo * W, y - 3, (t.hi - t.lo) * W, h + 6); x.setLineDash([]); };
    const needle = p => { rr(p * W - 3, 2, 6, H - 4, C.cream, 3); };
    if (t.draw) return t.draw(x, W, H, C);
    switch (t.kind) {
      case 'zone': rr(0, y, W, h, C.dim); zone(); if (t.sweet != null) rr(t.sweet * W - 1.5, y, 3, h, C.mustard, 1); needle(clamp(t.pos, 0, 1)); break;
      case 'fill':
        rr(0, y, W, h, C.dim);
        if (t.layers) { let o = 0; for (const [v, c] of t.layers) { rr(o * W, y, Math.min(v, 1 - o) * W, h, c, 2); o += v; } } else rr(0, y, t.v * W, h, C.mustard);
        zone(); needle(clamp(t.v, 0, 1)); break;
      case 'balance': rr(0, y - 4, W, h, C.dim); x.save(); x.translate(0, -4); zone(); x.restore(); x.fillStyle = t.pos > t.lo && t.pos < t.hi ? C.cream : C.rust; x.beginPath(); x.arc(t.pos * W, y - 4 + h / 2, h * 0.6, 0, 7); x.fill(); rr(0, H - 5, W * clamp(t.prog, 0, 1), 5, C.teal, 2); break;
      case 'bar': rr(0, y, W, h, C.dim); rr(0, y, W * clamp(t.v, 0, 1), h, t.calm ? (t.kick > 0.3 ? C.rust : C.teal) : C.mustard); if (t.breath != null) { x.strokeStyle = C.cream; x.lineWidth = 2; x.beginPath(); x.arc(W - h * 0.6, H / 2, h * (0.3 + t.breath * 0.3), 0, 7); x.stroke(); } break;
      case 'rhythm': {
        const hx = 40; rr(0, y, W, h, C.dim); x.strokeStyle = C.cream; x.lineWidth = 3; x.beginPath(); x.arc(hx, H / 2, H * 0.4, 0, 7); x.stroke();
        x.font = `700 ${H * 0.4}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (const n of t.notes) { const u = (n.t - t.now) / t.lead, px = hx + u * (W - hx); x.fillStyle = n.done < 0 ? C.rust : C.mustard; x.beginPath(); x.arc(px, H / 2, H * 0.32, 0, 7); x.fill(); if (t.lanes > 1) { x.fillStyle = '#1c0f08'; x.fillText(ARROWS[t.lanes][n.lane], px, H / 2 + 1); } }
        break;
      }
      case 'dodge': {
        const w = W / t.lanes; x.font = `800 ${H * 0.5}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (let i = 0; i < t.lanes; i++) {
          rr(i * w + 3, 2, w - 6, H - 4, C.dim);
          if (i === t.warn) { rr(i * w + 3, 2, (w - 6) * clamp(t.u, 0, 1), H - 4, C.rust); x.fillStyle = '#fff'; x.fillText('!', i * w + w * 0.75, H / 2); }
          if (i === t.at) { x.fillStyle = C.cream; x.beginPath(); x.arc(i * w + w / 2, H / 2, H * 0.28, 0, 7); x.fill(); }
        }
        break;
      }
    }
  }

  marks(g, stage) {
    this.clearMarks(); if (!stage || this.noMarks) return;
    const list = g.free ? g.items : g.hud.marks || []; if (!list.length) return;
    const x = this.cx, o = {}; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const it of list) {
      const p = it.p || it; stage.project(p.x, p.y + (it.h ?? (it.goal ? 1.2 : 1.1)), p.z, o);
      let sx = o.x * this.W, sy = o.y * this.H; const out = o.behind || sx < 20 || sx > this.W - 20 || sy < 20 || sy > this.H - 20;
      if (out) {
        if (it.opt) continue;
        let dx = sx - this.W / 2, dy = sy - this.H / 2; if (o.behind) { dx = -dx; dy = Math.abs(dy) + this.H; }
        const k = Math.min((this.W / 2 - 28) / (Math.abs(dx) || 1e-3), (this.H / 2 - 28) / (Math.abs(dy) || 1e-3)); sx = this.W / 2 + dx * k; sy = this.H / 2 + dy * k;
        x.save(); x.translate(sx, sy); x.rotate(Math.atan2(dy, dx)); x.fillStyle = C.mustard; x.strokeStyle = '#1c0f08'; x.lineWidth = 2; x.beginPath(); x.moveTo(12, 0); x.lineTo(-8, -10); x.lineTo(-4, 0); x.lineTo(-8, 10); x.closePath(); x.fill(); x.stroke(); x.restore(); continue;
      }
      const f = g.focus === it, r = (f ? 11 : 8) + Math.sin(g.time * 4 + (it.i || 0)) * 1.5;
      x.lineWidth = 3; x.strokeStyle = 'rgba(28,15,8,.7)'; x.fillStyle = it.opt ? 'rgba(246,232,200,.25)' : C.mustard;
      x.beginPath(); if (it.opt) x.arc(sx, sy, r * 0.8, 0, 7); else { x.moveTo(sx, sy - r * 1.3); x.lineTo(sx + r, sy); x.lineTo(sx, sy + r * 1.3); x.lineTo(sx - r, sy); x.closePath(); }
      x.stroke(); x.fill(); if (it.opt) { x.lineWidth = 2; x.strokeStyle = C.cream; x.stroke(); }
    }
  }
}
