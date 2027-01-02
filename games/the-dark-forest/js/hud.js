// Heads-up display: objectives, markers, gauges, subtitles and choices.
import { T } from './tuning.js';
import { keyName } from './input.js';
import { clamp } from './util.js';
import { RigUI } from './rigui.js';
import { pages, pageAt } from './subs.js';
import { FULL } from './cast.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const AMBER = '#ffbe5c', CYAN = '#8fdcff', COLS = { cyan: CYAN, red: '#ff5a48', green: '#7fe0a0', amber: AMBER };

export const nameOf = w => (w ? FULL[w] || w : '');

export function hintFor(g, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad', m = g.m, P = m.pad;
  const wasd = ['up', 'left', 'down', 'right'].map(k).join('');
  const move = t ? 'Left thumb' : pad ? 'Left stick' : wasd;
  const key = (a, label) => (t ? label : pad ? { act: 'A', alt: 'B', run: 'RT', sink: 'LB' }[a] : k(a));
  const b = (a, label) => (label ? (t ? ` ${label}.` : ` ${key(a, label)}: ${label.toLowerCase()}.`) : '');
  let c = '';
  switch (g.mode) {
    case 'walk': case 'forest': c = `${move} to move, ${t ? 'drag to look' : pad ? 'right stick to look' : 'drag or arrows to look'}.${b('act', P.act)}${b('alt', P.alt)}${t ? ' Push far to hurry.' : b('run', P.run)}`; break;
    case 'eva': c = `${move} to drift.${b('alt', 'Rise')}${b('sink', 'Sink')}${b('act', 'Use')}`; break;
    case 'scan': c = `${t ? 'Drag or use the stick' : pad ? 'Sticks' : `Drag, ${wasd} or arrows`} to look.${b('act', P.act)}`; break;
    case 'guard': c = `${t ? 'Drag or use the stick' : pad ? 'Sticks' : `Drag, ${wasd} or arrows`} to aim. ${t ? P.act + '.' : pad ? `RT: ${P.act.toLowerCase()}.` : `Click or ${k('act')}: ${P.act.toLowerCase()}.`}${b('alt', P.alt)}`; break;
    case 'command': c = t ? 'Touch and drag over the fleet.' + b('alt', P.alt) : pad ? `Left stick to move.${b('act', P.act)}${b('alt', P.alt)}` : `Drag with the mouse, or ${wasd} and ${k('act')}.${b('alt', P.alt)}`; break;
    case 'drive': c = `${move} to ${t || m.V.sail ? 'steer' : 'drive'}.${m.V.sail ? b('act', P.act) : b('alt', P.alt) + b('run', P.run)}`; break;
    case 'fly': c = `${move} to steer.${b('act', P.act)}${b('alt', P.alt)}${b('run', P.run)}`; break;
    case 'crawl': c = `${move} to climb.${b('act', P.act)}`; break;
    case 'rig': return m.hint;
    default: return '';
  }
  return `${m.hint} ${c}`.trim();
}

// Which arrangement of the edges suits this screen.
export const layoutFor = (w, h) => (h > w * 1.05 ? 'tall' : h <= 540 ? 'short' : 'wide');

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d'); this.cache = {};
    this.rig = new RigUI(i => this.onCard?.(i));
    this.rows = []; this.lay = '';
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 400) / 400; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.rig.w = 0; this.arrange(this.dev === 'touch'); this.shownLine = undefined; this.taskKey = ''; }
  // Every word on screen lives in one of the edge docks. Which dock depends on the screen and the controls.
  arrange(touch) {
    const lay = layoutFor(this.w, this.h), key = lay + touch;
    if (key === this.lay) return;
    this.lay = key; this.form = lay; document.body.dataset.lay = lay;
    const tl = $('tl'), tc = $('tc'), dock = $('dock'), hud = $('hud');
    const stacked = lay === 'tall';
    (stacked ? tl : tc).prepend($('banner'));
    if (touch || stacked) tl.append($('meters')); else hud.insertBefore($('meters'), $('rig'));
    if (stacked) { $('obj').after($('warn'), $('prompt'), $('hint')); }
    else {
      tc.append($('warn'));
      if (touch || lay === 'short') tc.append($('prompt')); else dock.prepend($('prompt'));
      tc.append($('hint'));
    }
    this.shownLine = undefined; this.taskKey = '';
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g, base = 0) {
    this.cache = {}; this.g = g; this.base = base; this.shown = base; this.bannerT = 0; this.hintT = 0; this.warnT = 0; this.shownLine = undefined; this.taskKey = ''; this.meters = []; this.rows = []; this.focus = null;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    $('feed').textContent = ''; $('meters').textContent = ''; $('choices').textContent = ''; $('tasks').textContent = ''; $('seen').textContent = '';
    const b = g.beat; document.body.dataset.mode = g.mode;
    this.text('chapter', b.ci < 0 ? 'Shared rescue' : `Chapter ${b.ch.n} · ${b.bi + 1}/${b.ch.beats.length}`);
    this.text('scenename', b.ch.title); this.text('goal', b.goal);
    this.vis('result', false); this.cls('hud', 'over', false); this.vis('talk', false); this.cls('hud', 'talking', false); this.vis('prompt', false);
    this.cls('warn', 'on', false); this.cls('banner', 'on', false); this.cls('hud', 'bannered', false); this.cls('hud', 'rigging', false); this.cls('hud', 'metered', false); this.cls('hud', 'hinting', false);
    this.text('hint', ''); this.text('score', fmt(base));
    this.rig.reset(g);
    this.data('beat', b.i); this.data('mode', g.mode); this.data('score', base);
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.bannerT = t; this.cls('banner', 'on', true); this.cls('hud', 'bannered', true); }
  hint(t, dur = 9) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; this.cls('hud', 'hinting', !!this.cache.hint); }
  feed(t) { const f = $('feed'), d = document.createElement('div'); d.textContent = t; f.append(d); while (f.children.length > (this.form === 'wide' ? 3 : this.form === 'short' ? 1 : 2)) f.firstChild.remove(); setTimeout(() => d.remove(), 2900); }
  warn(t) { this.text('warn', t); this.warnT = 2.6; }

  handle(g, e) {
    switch (e.type) {
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'task': if (e.by) this.feed(`${e.by}: ${e.t.label}`); break;
      case 'warn': this.warn(e.text); break;
      case 'deny': if (e.i !== undefined) this.rig.deny(e.i); break;
      case 'hint': this.hint(hintFor(g, this.dev, this.prefs.keys), 7); break;
      case 'aid': this.feed('Refreshed by a relayed signal'); break;
    }
  }

  // How many characters fit in two lines of the subtitle band.
  room(held) {
    const f = this.form, ts = this.prefs.text || 1, W = this.w, rig = this.g?.mode === 'rig';
    let w, px, rows = 1.8;
    if (f === 'tall') { w = Math.min(W - 24, 720) - (held ? 10 : this.dev === 'keys' ? 150 : 120); px = (held ? 18 : 16) + (W >= 700 ? 3.5 : 0); rows = this.h < 720 || rig ? 1.8 : 2.6; }
    else if (f === 'short') { w = held ? Math.min(W, 1100) - 260 : Math.min(500, (rig ? W * 0.56 - 30 : Math.min(W - (W < 760 ? 290 : 380), 640)) - (W < 760 ? 70 : this.dev === 'keys' ? 150 : 120)); px = 15; rows = 1.6; }
    else { w = held ? Math.min(W, 1100) - 300 : Math.min(680, rig ? W * 0.66 - 240 : Math.min((W <= 1100 ? W - 440 : W - 620) - 30, W - 520)); px = held ? 22 : 20; }
    return clamp(Math.floor(w / (px * ts * 0.5) * rows), 40, 150);
  }
  speech(g) {
    const c = g.choice, l = c ? c.l : g.line, held = g.blocked || (g.mode === 'talk' && !!l), end = g.phase === 'end';
    const key = l ? `${l.c}:${l.v}:${c ? c.tried.size : 'l'}` : '';
    if (key !== this.shownLine) {
      this.shownLine = key; this.page = -1;
      const show = !!l && !(l.title && !held);
      this.vis('talk', show);
      this.pages = !show ? null : c ? [{ t: l.q, at: 0 }] : pages(l.t, this.room(held));
      if (show) {
        this.text('talkwho', c ? 'Your call' : nameOf(l.w));
        this.cls('talktext', 'narr', !l.w && !c); this.cls('talk', 'asking', !!c);
        const ch = $('choices'); ch.textContent = '';
        if (c) c.order.forEach((i, n) => {
          const b = document.createElement('button'); b.dataset.pick = i; b.disabled = c.tried.has(i);
          const k = document.createElement('kbd'); k.textContent = n + 1; const s = document.createElement('span'); s.textContent = l.a[i].t; b.append(k, s);
          b.onclick = ev => { ev.stopPropagation(); this.onPick?.(i); }; ch.append(b);
        });
        if (c && this.bannerT > 0.4) this.bannerT = 0.4;
      }
      this.data('line', l ? l.v ?? 0 : -1); this.data('asking', c ? 1 : 0);
    }
    if (this.pages) {
      const i = pageAt(this.pages, g.lineT / Math.max(0.1, g.lineDur - (g.voiced ? T.lineGapS : 0)));
      if (i !== this.page) { this.page = i; this.text('talktext', this.pages[i].t); }
    }
    this.cls('talk', 'held', held); this.cls('hud', 'talking', held);
    this.cls('talk', 'nosubs', !this.prefs.subs && g.voiced);
    this.vis('talkbar', !c);
    const kb = this.dev === 'keys' && !held, tight = this.form !== 'wide' && !held, on = end && g.mode !== 'talk';
    const K = a => keyName(this.prefs.keys[a][0]);
    const next = kb ? (tight ? `${K('next')} ›` : `Next · ${K('next')}`) : tight ? '›' : 'Next';
    const skip = on ? `Continue${kb ? ' · ' + K('skip') : ''}` : kb ? (tight ? `${K('skip')} »` : `Skip · ${K('skip')}`) : tight ? '»' : 'Skip';
    if (this.cache.next !== next) { this.text('next', next); $('next').setAttribute('aria-label', 'Next line'); }
    if (this.cache.skiptalk !== skip) { this.text('skiptalk', skip); $('skiptalk').setAttribute('aria-label', on ? 'Continue' : 'Skip dialogue'); }
    this.cls('talk', 'tight', tight);
  }

  // Objectives, with the distance to each. The one nearest the middle of the view is picked out,
  // so that markers in the world need no words of their own.
  tasks(g) {
    const key = g.tasks.map(t => (t.done ? 2 : g.open(t) ? 1 : 0)).join('') + (g.phase === 'end' ? 'e' : '') + (this.focus?.i ?? '');
    if (key === this.taskKey) return; this.taskKey = key;
    const box = $('tasks'); box.textContent = ''; this.rows = [];
    if (g.mode === 'rig' || g.mode === 'talk') return;
    const end = g.phase !== 'play' && g.phase !== 'intro';
    const open = end ? [] : g.tasks.filter(t => g.open(t) && !t.opt), opt = g.tasks.filter(t => t.opt && !t.done && (!end || g.roam)), done = g.required.filter(t => t.done).length;
    const add = (t, c = '', task = null) => {
      const li = document.createElement('li'), s = document.createElement('span'); li.className = c; s.textContent = t; li.append(s); box.append(li);
      if (task) { const d = document.createElement('em'); li.append(d); this.rows.push({ t: task, d, li, v: '' }); if (task === this.focus) li.classList.add('on'); }
    };
    const cap = this.form === 'wide' ? 3 : this.form === 'short' ? 1 : 2;
    let list = open.slice(0, cap);
    if (this.focus && !this.focus.opt && open.includes(this.focus) && !list.includes(this.focus)) list = [...list.slice(0, cap - 1), this.focus];
    for (const t of list) add(t.label, '', t);
    if (open.length > cap) add(`and ${open.length - cap} more`, 'more');
    else if (g.seq && g.required.length > 1 && !end) add(`${done} of ${g.required.length}`, 'more');
    if (this.focus?.opt && opt.includes(this.focus)) add(this.focus.label, 'opt', this.focus);
    else if (opt.length === 1) add(opt[0].label, 'opt', opt[0]);
    else if (opt.length) add(`${opt.length} optional discoveries`, 'opt');
  }

  update(g, dt, dev) {
    this.dev = dev; const m = g.m;
    this.arrange(dev === 'touch');
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('hud', 'bannered', false); }
    if (this.hintT > 0 && g.phase === 'play' && (this.hintT -= dt) <= 0) this.hint('');
    if (this.hintT > 0 && g.phase !== 'play' && g.phase !== 'intro') this.hint('', 0);
    const score = Math.min(T.maxScore, this.base + g.score);
    this.shown = score - this.shown < 2 ? score : this.shown + (score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    this.data('score', score); this.data('state', g.done ? 'done' : g.failed ? 'failed' : g.blocked ? 'talk' : g.phase === 'end' ? 'wrap' : 'live');
    this.data('progress', Math.round(g.progress * 100));
    this.bar('goalbar', g.mode === 'talk' ? 0 : g.progress);
    this.speech(g);

    // gauges
    const ms = g.phase === 'play' ? m.meters : [];
    if (ms.map(q => q.id).join() !== this.meters.map(q => q.id).join()) {
      const box = $('meters'); box.textContent = '';
      this.meters = ms.map(q => { const e = document.createElement('div'); e.className = 'meter'; e.innerHTML = '<span></span><b></b><div class="bar"><i></i></div>'; e.children[0].textContent = q.label; box.append(e); return { id: q.id, e, b: e.children[1], i: e.children[2].firstChild }; });
      this.cls('hud', 'metered', ms.length > 0);
    }
    ms.forEach((q, i) => { const o = this.meters[i], t = q.text ?? `${Math.round(clamp(q.v, 0, 1) * 100)}%`; if (o.t !== t) o.b.textContent = o.t = t; o.i.style.setProperty('--v', clamp(q.v, 0, 1).toFixed(3)); if (o.w !== !!q.warn) { o.w = !!q.warn; o.e.classList.toggle('warn', o.w); } });

    this.warnT -= dt;
    const live = (g.phase === 'play' || g.roam) && !g.blocked;
    const warn = !live ? '' : this.warnT > 0 ? this.cache.warn : m.warn || '';
    const inRig = g.mode === 'rig'; this.rig.warn = inRig ? warn : '';
    if (warn && !inRig) this.text('warn', warn); this.cls('warn', 'on', !!warn && !inRig); this.cls('hud', 'warning', !!warn && !inRig);

    // prompt
    let p = '', k = 0, key = 'act';
    if (live) {
      const n = m.near;
      if (m.prompt) {
        p = m.prompt; k = n?.k || 0;
        if (/^Brake/.test(p)) key = 'alt';
        else if (g.mode === 'command') key = '';
        else if (g.mode === 'fly' && m.target?.rescue) { key = ''; k = m.target.k; }
        else if (g.mode === 'crawl') k = g.next?.k || 0;
      }
    }
    this.vis('prompt', !!p); this.cls('hud', 'prompting', !!p); this.cls('hud', 'crewed', !$('party').hidden);
    if (p) { this.text('prompttext', p); this.vis('promptkey', !!key); this.text('promptkey', dev === 'pad' ? (key === 'alt' ? 'B' : 'A') : key ? keyName(this.prefs.keys[key][0]) : ''); this.bar('promptbar', k); }
    this.rig.update(g, dt, dev, this.prefs.keys);
    const rigging = !this.rig.root.hidden;
    this.cls('hud', 'rigging', rigging);
    // keep the subject of the scene in the part of the view the instrument leaves free
    let sx = 0, sy = 0;
    if (rigging) {
      const r = this.rig.box();
      if (this.form === 'tall') {
        sy = (this.h - r.top) / this.h * 0.55;
        const k = $('party').hidden + ':' + this.h + this.w + this.cache.flare;
        if (k !== this.topKey) { this.topKey = k; $('hud').style.setProperty('--toph', Math.round($('tr').getBoundingClientRect().bottom + 6) + 'px'); }
      }
      else sx = -(this.w - r.left) / this.w * 0.9;
    } else if (g.blocked && g.mode !== 'walk' && g.mode !== 'eva' && g.mode !== 'scan') sy = g.choice ? 0.22 : 0.12;
    this.view.shift = [sx, sy];
    this.draw(g);
    this.tasks(g);
    for (const r of this.rows) { const v = this.dist?.get(r.t) || ''; if (v !== r.v) r.d.textContent = r.v = v; }
  }

  // Shapes only: every label belongs to an edge dock.
  draw(g) {
    const x = this.x, V = this.view, w = this.w, h = this.h, m = g.m; this.clear();
    const D = this.dist = new Map();
    let focus = null, fd = Infinity, seen = '';
    const done = () => { this.focus = focus; this.text('seen', seen); };
    if (!w || !V.st || g.done || g.failed || g.blocked || g.mode === 'talk') return done();
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineJoin = 'round';
    const consider = (t, p) => { const [px, py, on] = V.project(p[0], p[1], p[2]); if (!on) return; const d = Math.hypot(px - w / 2, py - h / 2) * (t.opt ? 1.5 : 1) * (t === this.focus ? 0.8 : 1); if (d < fd) { fd = d; focus = t; } };
    const mark = (p, c, { edge = true, opt = false, k = 0, on: hot = false } = {}) => {
      let [px, py] = V.project(p[0], p[1], p[2]); const mg = 40;
      const behind = V.behind(p[0], p[1], p[2]);
      const off = behind || px < mg || px > w - mg || py < mg || py > h - mg;
      if (off) {
        if (!edge) return;
        let dx = px - w / 2, dy = py - h / 2; if (behind && Math.hypot(dx, dy) < 50) dy = 100;
        const s = Math.min((w / 2 - mg) / (Math.abs(dx) || 1e-3), (h / 2 - mg - 30) / (Math.abs(dy) || 1e-3)); px = w / 2 + dx * s; py = h / 2 + dy * s;
        x.save(); x.translate(px, py); x.rotate(Math.atan2(dy, dx)); x.fillStyle = c; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(12, 0); x.lineTo(-7, -10); x.lineTo(-3, 0); x.lineTo(-7, 10); x.closePath(); x.stroke(); x.fill(); x.restore();
        return;
      }
      x.save(); x.translate(px, py); x.globalAlpha = opt && !hot ? 0.7 : 1;
      const r = hot ? 11 : 9;
      x.beginPath(); if (opt) x.arc(0, 0, hot ? 8 : 6, 0, 7); else { x.moveTo(0, -r); x.lineTo(r, 0); x.lineTo(0, r); x.lineTo(-r, 0); x.closePath(); }
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fill(); x.strokeStyle = c; x.lineWidth = hot ? 2.5 : 2; x.stroke();
      if (!opt) { x.fillStyle = c; x.fillRect(-2.5, -2.5, 5, 5); }
      if (k > 0) { x.beginPath(); x.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + k * 6.283); x.lineWidth = 3; x.stroke(); }
      x.restore();
    };
    const dist = d => (g.mode === 'crawl' ? `${Math.max(1, Math.round(d))} cm` : d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`);
    const live = g.phase === 'play';

    if (live || g.roam) {
      if (m.near) { focus = m.near; fd = -1; }
      for (const q of m.marks()) {
        const p = [q.x, q.y, q.z], opt = q.opt ?? !!q.t?.opt, c = COLS[q.c] || (opt ? CYAN : AMBER), hot = !!q.t && q.t === this.focus;
        if (q.t) { if (q.dist) D.set(q.t, dist(q.dist)); if (!q.opt) consider(q.t, p); }
        const edge = q.edge ?? !opt;
        if (q.shape) {
          const [px, py, on] = V.project(q.x, q.y, q.z);
          if (on) {
            x.strokeStyle = c; x.lineWidth = hot || !opt ? 2.4 : 1.6; x.globalAlpha = opt ? 0.8 : 1;
            const r = q.shape === 'box' ? 13 : hot ? 22 : 18;
            x.beginPath();
            if (q.shape === 'box') for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1; x.moveTo(px + sx * r, py + sy * (r - 7)); x.lineTo(px + sx * r, py + sy * r); x.lineTo(px + sx * (r - 7), py + sy * r); }
            else for (let i = 0; i < 4; i++) { x.moveTo(px + Math.cos(i * 1.5708 + 0.35) * r, py + Math.sin(i * 1.5708 + 0.35) * r); x.arc(px, py, r, i * 1.5708 + 0.35, i * 1.5708 + 1.22); }
            x.stroke();
            if (q.k > 0) { x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.arc(px, py, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.min(1, q.k) * 6.283); x.stroke(); }
            x.globalAlpha = 1; continue;
          }
        }
        mark(p, c, { edge, opt, k: q.k, on: hot });
      }
      const cx = w / 2, cy = h / 2;
      if (g.mode === 'eva') { x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(cx, cy, 2, 0, 7); x.fill(); }
      else if (g.mode === 'scan') {
        const r = clamp(Math.tan(m.aim) / Math.tan(V.R.cam.fov * Math.PI / 360) * h / 2, 18, 80);
        x.strokeStyle = m.near ? '#fff' : 'rgba(255,255,255,.7)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke();
        for (let i = 0; i < 4; i++) { const a = i * 1.5708; x.beginPath(); x.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); x.lineTo(cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6)); x.stroke(); }
        if (m.near && m.near.k > 0) { x.strokeStyle = AMBER; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r + 8, -Math.PI / 2, -Math.PI / 2 + m.near.k * 6.283); x.stroke(); }
      } else if (g.mode === 'guard' || (g.mode === 'fly' && m.F.gun)) {
        let rx = cx, ry = cy;
        if (g.mode === 'fly' && m.dir) [rx, ry] = V.project(m.p.x + m.dir[0] * 400, m.p.y + m.dir[1] * 400, m.p.z + m.dir[2] * 400);
        const r = g.mode === 'guard' ? 20 : 12;
        x.strokeStyle = m.hot ? COLS.red : m.lock ? COLS.green : 'rgba(255,255,255,.85)'; x.lineWidth = 2; x.beginPath(); x.arc(rx, ry, r, 0, 7);
        for (let i = 0; i < 4; i++) { const a = i * 1.5708; x.moveTo(rx + Math.cos(a) * (r - 5), ry + Math.sin(a) * (r - 5)); x.lineTo(rx + Math.cos(a) * (r + 7), ry + Math.sin(a) * (r + 7)); }
        x.stroke(); x.fillStyle = x.strokeStyle; x.fillRect(rx - 1.5, ry - 1.5, 3, 3);
        if (m.heat > 0.02) { x.strokeStyle = AMBER; x.lineWidth = 3; x.beginPath(); x.arc(rx, ry, r + 12, Math.PI * 0.25, Math.PI * (0.25 + 0.5 * m.heat)); x.stroke(); }
      }
    }
    let pd = Infinity;
    for (const pr of V.peers) {
      const p = V.peerAt(g, pr); if (!p) continue;
      const [px, py, on] = V.project(p[0], p[1], p[2]); if (!on) continue;
      x.fillStyle = '#7fe0d0'; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(px - 7, py - 10); x.lineTo(px + 7, py - 10); x.lineTo(px, py); x.closePath(); x.stroke(); x.fill();
      const d = Math.abs(px - w / 2); if (d < pd) { pd = d; seen = '▼ ' + pr.name; }
    }
    done();
  }
}
