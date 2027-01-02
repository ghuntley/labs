// Everything drawn over the scene.
import { CAST } from '../core/cast.js';
import { T } from '../core/tuning.js';
import { MOMENTS, chapterOf, yearOf } from '../core/book.js';
import { clamp, dist, wrap, pages } from '../core/util.js';
import { keyName } from './input.js';
import { CAPTIONS } from './audio.js';

const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const nameOf = who => (who === 'n' ? '' : CAST[who]?.name || '');
export const COLORS = ['#ffb050', '#60d0ff', '#ff70a0', '#90ff90', '#c090ff', '#fff070', '#ff8060', '#70ffe0'];
const Y0 = 1920, Y1 = 1980, tl = y => ((y - Y0) / (Y1 - Y0) * 100).toFixed(1) + '%';
const LIFE = ['1922', '1945', '1948', '1950s', '1960s', '1968'];

export class Hud {
  constructor(view, prefs) {
    this.v = view; this.prefs = prefs; this.shed = []; this.fitKey = ''; this.c = {}; this.tags = new Map(); this.p = {}; this.device = 'keys'; this.timers = [];
    for (const y of [1922, 1945, 1968]) { const s = el('span', '', y); s.style.left = tl(y); $('tlrange').append(s); }
    const u = $('unstuck');
    u.addEventListener('pointerdown', e => { e.preventDefault(); try { u.setPointerCapture(e.pointerId); } catch { /* */ } this.onHold?.(true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) u.addEventListener(t, () => this.onHold?.(false));
    u.addEventListener('click', e => { if (e.detail === 0) this.onLeave?.(); });
  }
  text(id, s) { if (this.c[id] !== s) { this.c[id] = s; $(id).textContent = s; if (id !== 'goaldist' && id !== 'hscore' && id !== 'clocktime' && id !== 'judge' && id !== 'padlabel') this.dirty = true; } }
  vis(id, on) { on = !!on; const e = $(id); if (e.hidden === on) { e.hidden = !on; if (id !== 'marker') this.dirty = true; } }
  cls(id, c, on) { $(id).classList.toggle(c, !!on); }
  bar(id, v) { const k = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.c['%' + id] !== k) { this.c['%' + id] = k; $(id).style.setProperty('--v', k); } }
  data(k, v) { v = String(v); if (document.body.dataset[k] !== v) document.body.dataset[k] = v; }
  key(a = 'act') { return this.device === 'touch' ? '' : this.device === 'pad' ? { act: 'A', sight: 'X', light: 'Y', emote: 'LB', run: 'RB' }[a] || '' : keyName(this.prefs.keys[a][0]); }
  verb(kind) { // phrasing per device
    const k = this.key(), t = this.device === 'touch';
    return { press: t ? 'Tap' : `Press ${k}`, hold: this.prefs.toggle ? (t ? 'Tap' : `Press ${k}`) : t ? 'Hold' : `Hold ${k}`, move: t ? 'Use the stick' : this.device === 'pad' ? 'Use the left stick' : `Use ${['up', 'left', 'down', 'right'].map(a => keyName(this.prefs.keys[a][0])).join(' ')}`,
      lr: t ? 'Steer with the stick or hold' : this.device === 'pad' ? 'Steer with the stick' : `${keyName(this.prefs.keys.left[0])} / ${keyName(this.prefs.keys.right[0])}`, look: t ? 'Drag to look' : this.device === 'pad' ? 'Turn with the right stick' : `Drag or press ${this.key('lookL')} / ${this.key('lookR')} to look` }[kind];
  }

  clear() {
    for (const id of ['sub', 'choices', 'prompt', 'unstuck', 'act', 'field', 'marker', 'result', 'clockbar']) this.vis(id, false);
    $('feed').textContent = ''; $('tags').textContent = ''; this.tags.clear(); $('scope').className = ''; $('veil').style.opacity = 0;
    this.vis('banner', false); this.vis('hint', false); this.cls('hud', 'titled', false); this.cls('hud', 'over', false); this.text('caption', ''); this.text('goaldist', '');
    this.line = null; this.choice = null; this.task = null; this.listKey = ''; this.actKind = ''; this.bannerT = this.hintT = this.capT = 0; this.timers = []; this.dirty = true; this.hintFor = null;
  }
  reset(g) {
    this.clear(); this.g = g; this.shown = g.score;
    this.text('hyear', g.coop ? `Page ${g.w.page} of 5` : g.mo.year); this.text('hplace', g.coop ? `${g.mo.year} · ${g.mo.place}` : g.mo.place);
    this.vis('timeline', !g.coop && yearOf(g.mo)); this.vis('clockbar', g.coop); this.cls('hud', 'coop', g.coop);
    this.data('moment', g.mo.id); this.update(g, 0, this.device);
  }
  banner(kicker, year, title, sub = '', sec = T.titleSec) { this.text('bkicker', kicker); this.text('byear', year); this.text('btitle', title); this.text('bsub', sub); this.cls('byear', 'long', String(year).length > 6); this.vis('banner', true); this.cls('banner', 'out', false); this.cls('hud', 'titled', true); this.bannerT = sec; }
  intro(g) { const c = chapterOf(g.mo), first = c.moments[0] === g.mo; this.banner(first ? `Chapter ${c.n} · ${c.title}` : g.mo.place, g.mo.year, g.mo.title, first ? g.mo.place : ''); }
  hint(s, sec = 6, task = null) { if (!s || !this.prefs.hints) return; this.text('hint', s); this.vis('hint', true); this.hintT = sec; this.hintFor = task; }
  feed(s, cls = '') {
    const f = $('feed'), d = el('div', cls, s); f.append(d); while (f.children.length > 5) f.firstChild.remove();
    this.dirty = true;
    this.timers.push({ t: T.toastSec, f: () => { d.style.opacity = 0; } }, { t: T.toastSec + 0.45, f: () => { d.remove(); this.dirty = true; } });
  }

  handle(g, e) {
    switch (e.type) {
      case 'sfx': if (this.prefs.captions && CAPTIONS[e.k]) { this.text('caption', `[${CAPTIONS[e.k]}]`); this.capT = 2.5; } break;
      case 'award': if (e.n && e.why !== 'good' && e.why !== 'perfect') this.feed(`+${e.n}`, 'pts'); break;
      case 'task': { if (this.bannerT > 1.6) this.bannerT = 1.6; const o = $('goal'); o.classList.remove('new'); void o.offsetWidth; o.classList.add('new'); break; }
      case 'power': case 'tick': this.judge(e.ok ? 'Just right' : 'Try again', !e.ok); break;
      case 'wrong': this.judge('Not quite. Watch again', true); break;
      case 'caught': this.feed('Seen. Wait for the right moment'); break;
      case 'strike': if (e.inside) this.feed('Caught by it'); break;
      case 'hint': this.hint('Stuck? You can skip any task from the pause menu.', 6, e.task); break;
    }
  }
  judge(s, miss) { this.text('judge', s); this.cls('judge', 'miss', miss); this.judgeT = 0.8; }

  // ------------------------------------------------------------ per frame
  update(g, dt, device) {
    this.device = device;
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT < 0.6) this.cls('banner', 'out', true); if (this.bannerT <= 0) { this.vis('banner', false); this.cls('hud', 'titled', false); } }
    if (this.hintT > 0 && ((this.hintT -= dt) <= 0 || (this.hintFor && (g.task !== this.hintFor || g.task.closing)))) { this.hintT = 0; this.vis('hint', false); }
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
    if (this.timers.length) { for (const t of this.timers) if ((t.t -= dt) <= 0) t.f(); this.timers = this.timers.filter(t => t.t > 0); }

    // subtitles
    const L = g.line || this.bark || null;
    if (L !== this.line) {
      this.line = L; this.vis('sub', L);
      if (L) {
        this.text('subwho', L.detail ? L.detail.title + (nameOf(L.who) ? ' · ' + nameOf(L.who) : '') : nameOf(L.who));
        const w = this.v.w, h = this.v.h, room = (w < 720 ? (h < 700 ? 80 : 95) : h < 500 ? 110 : 220) / (this.prefs.text || 1);
        this.pg = pages(L.text, room); this.text('subtext', this.pg[0]);
        this.cls('sub', 'narr', L.who === 'n'); this.cls('sub', 'detail', L.detail); this.cls('sub', 'aside', !g.line);
      }
    }
    if (L && this.pg.length > 1) {
      let at = clamp(L.t / Math.max(0.1, L.dur), 0, 0.999) * L.text.length, i = 0;
      while (i < this.pg.length - 1 && at > this.pg[i].length) at -= this.pg[i++].length + 1;
      this.text('subtext', this.pg[i]);
    }
    if (L) { this.cls('sub', 'bare', !this.prefs.subs && L.voiced); this.cls('sub', 'wait', !g.autoAdvance && L.t > L.dur); this.vis('next', !!g.line); }

    // objective
    const t = g.task; let goal = '';
    if (g.coop) goal = g.w.ph === 0 ? `Gather the fragments · ${g.count}/${g.frags.length}` : '';
    else if (t && !t.closing) { goal = t.goal; const n = t.spots.length; if (n > 1) goal += ` · ${t.spots.filter(s => s.done).length}/${n}`; if (t.v === 'follow' && t.waiting) goal += ' · Catch up'; }
    this.text('goaltext', goal); this.cls('goal', 'off', !goal);
    const nd = g.details.length; this.text('hdetails', nd ? `◇ ${g.details.filter(d => d.found).length}/${nd}` : '');
    this.shown = Math.abs(g.score - this.shown) < 1 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 6) + Math.sign(g.score - this.shown) * 0.5;
    this.text('hscore', g.mo.o.quiet ? '' : Math.round(this.shown).toLocaleString('en-US'));
    this.data('score', g.score); this.data('phase', g.phase); this.data('task', t ? t.v : g.choice ? 'choose' : g.line ? 'talk' : '');

    this.choices(g);
    // prompt
    const tg = g.target, showP = tg && !g.choice;
    this.vis('prompt', showP && !(g.phase === 'ready' && tg.found && !g.sight));
    if (showP) {
      const s = tg.line ? tg.title : t.v === 'use' ? t.goal : t.v === 'search' ? 'Search here' : tg.ref ? tg.ref.name : 'Look closer';
      if (this.c.prompt !== s + device) { this.c.prompt = s + device; $('prompt').firstChild.textContent = this.key(); $('prompt').lastChild.textContent = s; }
      this.cls('prompt', 'detail', tg.line);
    }
    const ready = g.phase === 'ready' && !g.line && !g.coop;
    document.body.classList.toggle('ready', ready);
    this.vis('unstuck', ready);
    if (ready) { this.bar('unstuck', g.hold); const s = `${this.verb('hold')}`; if (this.c.un !== s) { this.c.un = s; $('unstuck').lastChild.textContent = s; } }
    if (device === 'touch') this.text('padlabel', g.coop ? 'Hurry' : g.phase === 'ready' && !g.coop ? 'Unstuck' : t?.v === 'dodge' ? 'Dodge' : t?.v === 'drive' ? 'Faster' : g.act ? (['hold', 'rewind', 'hide', 'focus'].includes(t.v) ? 'Hold' : 'Tap') : t?.v === 'look' ? 'Look' : tg ? 'Use' : g.line ? 'Next' : 'Act');

    this.activity(g, t);
    this.marker(g);
    this.peers(g);
    const fk = `${this.v.w}x${this.v.h}${document.body.classList.contains('ctl')}${$('party').hidden}${this.prefs.text}${this.listKey}`;
    if (this.dirty || fk !== this.fitKey) { this.dirty = false; this.fitKey = fk; this.fit(); }
    // scope overlay
    const sc = t?.v === 'pipe' ? 'pipe' : g.set.film ? 'film' : t?.v === 'sneak' && t.state === 'watch' ? 'dread' : t?.v === 'hide' && t.ui.on ? 'blanket' : g.fx.glow || g.bonus ? 'glow' : '';
    if (this.c.scope !== sc) { this.c.scope = sc; $('scope').className = sc; }
    if (!this.v.R.post) { // without post-processing, fades and flashes are drawn here
      const f = this.v.R.fx, dark = Math.max(f.fade, f.warp, 1 - (f.exposure ?? 1)), fl = f.flash > dark;
      $('veil').style.opacity = clamp(fl ? f.flash : dark, 0, 1).toFixed(2); $('veil').style.background = fl ? f.flashC || '#fff' : f.fadeC || '#000';
      const filt = g.set.film ? 'grayscale(1) contrast(1.2)' : f.sight > 0.3 ? 'hue-rotate(160deg) saturate(.6)' : ''; if (this.c.filt !== filt) { this.c.filt = filt; $('scene').style.filter = filt; }
    }
  }

  choices(g) {
    const box = $('choices');
    if (g.choice) {
      if (this.choice === g.choice) return; this.choice = g.choice; this.listKey = '';
      if (box.parentNode.id !== 'south') $('south').insertBefore(box, $('sub'));
      box.className = ''; box.replaceChildren(...g.choice.opts.map((o, i) => { const b = el('button'); b.dataset.pick = i; b.append(el('kbd', '', String(i + 1)), el('span', '', o.line.text)); b.onclick = () => this.onPick?.(i); return b; }));
      this.vis('choices', true); this.dirty = true; return;
    }
    this.choice = null;
    // seated or riding: details are offered as a list
    const remote = !g.coop && (g.locked || g.me.look?.ride) && !g.act && !(g.line && !g.line.detail) && g.phase !== 'leaving' && !g.task?.spots[0]?.screen;
    const list = remote ? g.details.filter(d => !d.found || g.sight).slice(0, 4) : [];
    const key = list.map(d => d.i).join();
    if (key === this.listKey && (key || box.hidden)) return;
    this.listKey = key; this.vis('choices', list.length);
    if (!list.length) return;
    if (box.parentNode.id !== 'slot') $('slot').append(box);
    box.className = 'list'; box.replaceChildren(...list.map((d, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span', '', '◇ ' + d.title)); b.onclick = () => { b.blur(); this.onDetail?.(d.i); }; return b; }));
    this.listed = list;
  }

  activity(g, t) {
    const screen = t && !t.closing && t.spots[0]?.screen;
    this.vis('field', screen);
    if (screen) {
      if (this.fieldFor !== t) { this.fieldFor = t; $('field').replaceChildren(...t.spots.map((s, i) => { const b = el('button', '', t.kind === 'life' ? LIFE[i] || '' : '✦'); b.setAttribute('aria-label', b.textContent === '✦' ? `Moment ${i + 1}` : b.textContent); b.style.animationDelay = -i * 0.7 + 's'; b.onclick = () => this.onSpot?.(i); return b; })); }
      const near = this.device !== 'touch' ? t.spots[t.sel || 0] : null;
      t.spots.forEach((s, i) => { const c = $('field').children[i].classList; c.toggle('got', !!s.done); c.toggle('near', s === near); });
    }
    const kind = t && !t.closing && !g.coop && (g.act && t.v !== 'dodge' || t.v === 'sneak') ? t.v : '';
    this.vis('act', kind); if (!kind) { this.task = null; return; }
    const u = t.ui, body = $('actbody'), prog = t.prog || 0;
    if (this.task !== t) {
      this.task = t; body.textContent = ''; this.text('judge', '');
      const A = this.a = {}; const add = (p, tag, c, s) => p.appendChild(el(tag, c, s));
      const bar = () => { A.bar = add(add(body, 'div', 'bar'), 'i'); };
      let h = '';
      if (kind === 'beat') { A.ring = add(body, 'div', 'ring'); add(A.ring, 'i'); A.o = add(A.ring, 'i'); bar(); h = `${this.verb('press')} as the rings meet`; }
      else if (kind === 'focus' || kind === 'power') { const m = add(body, 'div', 'meter'); A.z = add(m, 'div', 'zone'); A.pin = add(m, 'div', 'pin'); if (kind === 'focus') bar(); h = kind === 'focus' ? `${this.verb('lr')} to stay in the light` : `${this.verb('press')} inside the green`; }
      else if (kind === 'clock') { A.d = add(body, 'div', 'dial'); A.h = add(A.d, 'i'); bar(); h = `${this.verb('press')} when the hand is in the green`; }
      else if (kind === 'memory') { const m = add(body, 'div', 'mem'); A.m = ['←', '↑', '→', '↓'].map((s, i) => { const b = add(m, 'button', '', s); b.setAttribute('aria-label', ['Left', 'Up', 'Right', 'Down'][i]); b.onpointerdown = e => { e.preventDefault(); this.onPick?.(i); }; b.onclick = e => { if (e.detail === 0) this.onPick?.(i); }; return b; }); }
      else if (kind === 'climb' || kind === 'dance') { const m = add(body, 'div', 'sides'); A.l = add(m, 'span', '', '‹'); A.r = add(m, 'span', '', '›'); bar(); h = this.device === 'touch' ? 'Tap again and again' : `Alternate ${this.verb('lr')}, or ${this.verb('press').toLowerCase()}`; }
      else if (kind === 'sneak') { A.s = add(body, 'div', 'state'); bar(); h = 'Move while it is safe. Freeze when watched'; }
      else { const m = add(body, 'div', 'meter'); A.f = add(m, 'div', 'fill'); h = kind === 'mash' ? `${this.verb('press')} quickly` : kind === 'still' ? 'Be still' : kind === 'wait' ? '' : kind === 'rewind' ? `${this.verb('hold')} to run the film backwards` : this.verb('hold'); }
      this.text('acthint', h); this.dirty = true;
    }
    const A = this.a, pc = v => (v * 100).toFixed(1) + '%';
    if (A.bar) A.bar.style.setProperty('--v', kind === 'sneak' ? u.left : prog);
    if (A.f) A.f.style.width = pc(prog);
    if (kind === 'beat') { const ph = u.phase ?? 0; A.o.style.transform = `scale(${Math.max(0.6, 1 + (1 - ph) * 2.2)})`; A.o.style.opacity = clamp(ph * 3, 0, 1); A.ring.classList.toggle('hit', !!u.last && u.last !== 'miss'); if (u.last) this.judge({ perfect: 'Perfect', good: 'Good', miss: 'Missed' }[u.last], u.last === 'miss'); }
    if (A.z && u.half) { A.z.style.left = pc(clamp(u.z - u.half, 0, 1)); A.z.style.width = pc(clamp(u.z + u.half, 0, 1) - clamp(u.z - u.half, 0, 1)); A.pin.style.left = pc(u.x); A.z.classList.toggle('on', !!u.on); }
    if (A.d && u.half) { A.h.style.transform = `rotate(${u.x * 360}deg)`; A.d.style.background = `conic-gradient(from ${(u.z - u.half) * 360}deg, rgba(127,224,176,.7) 0 ${u.half * 720}deg, rgba(20,14,30,.75) 0)`; }
    if (A.m) { this.text('acthint', u.watch ? 'Watch' : 'Now repeat it'); A.m.forEach((b, i) => { b.classList.toggle('lit', u.lit === i); b.classList.toggle('hint', u.hint === i); }); }
    if (A.l) { A.l.classList.toggle('on', u.side < 0); A.r.classList.toggle('on', u.side > 0); }
    if (A.s) { const s = { calm: 'Go', warn: 'Careful…', watch: t.w ? 'Freeze!' : 'Wait' }[u.state] || ''; if (A.s.textContent !== s) { A.s.textContent = s; A.s.className = 'state ' + u.state; } }
    if (kind === 'still') this.text('acthint', u.on === false ? 'Hold still' : 'Be still');
  }

  /** Keeps the middle of the screen clear by setting aside whatever matters least. */
  fit() {
    for (const e of this.shed) e.classList.remove('shed'); this.shed = []; this.cls('hud', 'tight', false);
    const H = this.v.h; if (!H || $('hud').hidden) return;
    const drop = (e, over) => { if (e && over() && e.getClientRects().length) { e.classList.add('shed'); this.shed.push(e); } };
    const south = $('south'), low = () => south.offsetHeight > 0 && south.getBoundingClientRect().top < H * 0.61;
    drop($('timeline'), low); drop($('caption'), low);
    if (low() && this.line) { this.hintT = Math.max(this.hintT, 4); drop($('hint'), low); }
    if (low()) this.cls('hud', 'tight', true);
    drop($('hint'), low);
    const ne = $('ne'), high = () => ne.getBoundingClientRect().bottom > H * 0.35;
    // the newest notice matters more than the standing list of travellers
    const news = [...$('feed').children].filter(e => e.getClientRects().length), last = news.filter(e => !e.classList.contains('pts')).pop() || news[news.length - 1];
    for (const e of news) if (e !== last) drop(e, high);
    drop($('roster'), high); drop(last, high);
    const list = [...$('slot').querySelectorAll('button')].reverse(); for (const b of list.slice(0, -1)) drop(b, high);
    const nw = $('nw'), top = () => nw.getBoundingClientRect().bottom > H * 0.35;
    drop($('bsub'), top); drop($('hmeta'), top); drop($('btitle'), top);
  }

  marker(g) {
    const gl = g.goal(), m = $('marker'), v = this.v;
    if (!gl || v.g !== g || (g.target === gl) || (g.coop && g.w.ph)) { this.text('goaldist', ''); return this.vis('marker', false); }
    const d = dist(gl, g.me), y = (gl.m?.abs || gl.ref?.abs ? 0 : g.set.h(gl.x, gl.z)) + (gl.y ?? 1.5) + 0.5;
    const p = v.project(gl.x, y, gl.z, this.p), W = v.w, H = v.h, pad = 40;
    let x = p.x, yy = p.y; const edge = !p.on;
    if (edge) {
      const a = wrap(Math.atan2(gl.x - g.me.x, gl.z - g.me.z) - v.yaw), sx = -Math.sin(a), sy = -Math.cos(a) * 0.6 + (Math.abs(a) > 1.6 ? 0.5 : 0);
      const k = Math.min((W / 2 - pad) / (Math.abs(sx) || 1e-3), (H / 2 - pad * 2) / (Math.abs(sy) || 1e-3));
      x = W / 2 + sx * k; yy = H / 2 + sy * k; m.firstChild.style.transform = `rotate(${Math.atan2(sx, -sy)}rad)`;
    } else { m.firstChild.style.transform = ''; yy = clamp(yy, 60, H - 60); }
    this.vis('marker', edge || d > 4 || g.task?.v === 'look'); this.cls('marker', 'edge', edge);
    m.style.transform = `translate(${x.toFixed(0)}px,${yy.toFixed(0)}px) translate(-50%,-50%)`;
    this.text('goaldist', g.set.indoor || g.task?.v === 'look' || d < 4 ? '' : Math.round(d) + ' m');
  }

  // Travellers carry a coloured pip; their names and words stay in the corner.
  peers(g) {
    const seen = new Set(), v = this.v;
    for (const p of v.peers) {
      seen.add(p.id); let t = this.tags.get(p.id);
      if (!t) { t = el('div', 'ptag'); t.style.color = COLORS[(p.id | 0) % 8]; $('tags').append(t); this.tags.set(p.id, t); }
      const s = v.project(p.x, g.set.h(p.x, p.z) + 2.1, p.z, this.p); t.hidden = !s.on;
      if (s.on) t.style.transform = `translate(${s.x.toFixed(0)}px,${s.y.toFixed(0)}px)`;
      const say = p.sayT > 0 ? p.say : ''; if (t.say !== say) { t.say = say; t.classList.toggle('say', !!say); if (say) this.feed(`${p.name}: ${say}`); }
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.remove(); this.tags.delete(id); }
  }
  timeline(g, others) {
    const key = g.idx + '|' + others.map(p => p.id + ':' + p.at).join();
    if (key === this.c.tl) return; this.c.tl = key;
    const dot = (i, cls, c) => { const y = MOMENTS[i] && yearOf(MOMENTS[i]); if (!y) return []; const d = el('i', cls); d.style.left = tl(y); if (c) d.style.background = c; return [d]; };
    $('tldots').replaceChildren(...dot(g.idx, 'me'), ...others.flatMap(p => dot(p.at, '', COLORS[p.id % 8])));
  }
}
