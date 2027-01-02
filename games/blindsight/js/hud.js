// Heads-up display, world markers, subtitles and the controls of each challenge.
import { T } from './tuning.js';
import { TINT, CAPTION, CREW, crewName, subtitle } from './cast.js';
import { nameOf } from './campaign.js';
import { keyName } from './input.js';
import { glyph, glyphName } from './glyphs.js';
import { clamp, dist2, wrap } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const chapterName = c => `Chapter ${c.n}`;
const AMBER = '#ffae52', CYAN = '#6ccfff', GREEN = '#62f0a0', RED = '#ff5a48', DIM = '#9aa6b2', INK = '#e6ecf0';
const MONO = 'Mono, ui-monospace, monospace';
const MACHINE = new Set(['rold', 'rman', 'rwoman', 'captain', 'hail', 'probe', 'probe2', 'comet', 'log', 'radio']);
const SYMPTOM = { ghost: 'Movement at the edge of sight', warp: 'Space is bending', neglect: 'Half the world is missing', tilt: 'Your sense of up has slipped' };
const TUNE_COL = { sky: '#ffb060', radar: GREEN, memory: '#e0b0ff', tap: AMBER, radio: '#a8c8ff', scan: '#ff9070', diffraction: '#c0e0ff' };

// How the player handles this moment; input and display agree on it.
export function controlOf(g) {
  const G = g.game; if (!G) return g.mode;
  if (G.kind === 'fly') return 'fly';
  if (G.kind === 'hold') return 'hold';
  if (G.kind === 'guard') return 'fire';
  return G.ctl;
}
export const STAGED = new Set(['hold', 'tap', 'aim', 'fire']);

export function hintFor(g, dev, keys, prefs = {}) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad', G = g.game;
  const A = pad ? 'A' : `${k('act')} or click`, move = t ? 'Left thumb' : pad ? 'Left stick' : `${k('up')} ${k('left')} ${k('down')} ${k('right')}`;
  const look = t ? 'drag on the right' : pad ? 'right stick' : prefs.lock ? 'click, then move the mouse' : 'drag';
  const aim = t ? 'Drag' : pad ? 'Stick' : `Mouse or ${move}`;
  const choose = t ? '' : pad ? 'Choose with the D-pad and A.' : 'Click, or press a number.';
  switch (g.mode) {
    case 'walk': return `${move} to move, ${look} to look. ${t ? 'Tap the prompt' : pad ? 'Press A' : `Press ${keyName(keys.act[1] || keys.act[0])}`} at each amber mark.`;
    case 'hold': return prefs.toggleHold ? `${t ? 'Tap' : `Press ${A}`} to start and stop pushing. Keep the needle in the band.` : `Hold ${t ? 'anywhere' : A} to push right. Let go to drift left.`;
    case 'read': return G.ctl === 'choose' ? choose : `${t ? 'Tap anywhere' : `Press ${A}`} when a tell surfaces.${G.cfg.hard ? ' Let the red crosses pass.' : ''}`;
    case 'synth': case 'room': case 'prep': return choose;
    case 'tune': return G.open ? `${aim} onto the mark and ${t ? 'rest there' : `hold ${A}`}.` : `${aim} to sweep. Follow the rising signal, then ${t ? 'rest on it' : `hold ${A}`} to lock.`;
    case 'blind':
      if (G.mode === 'will') return `${t ? 'Tap anywhere' : `Press ${A}`} whenever you decide.`;
      return `${aim} to feel for the pull. ${t ? 'Press Reach' : `Press ${A}`} where it is strongest.`;
    case 'guard': return t ? 'Tap each target to fire.' : `${aim} to aim, ${A} to fire.`;
    case 'fly': return `${move} to steer through the gates. Red rings mark hazards.`;
    case 'dive': {
      if (t) return `Left thumb drifts, drag to look, hold the button to work.${G.fast ? ' Boost to hurry.' : ''}${G.sonar ? ' Ping for sonar.' : ''}`;
      const ping = G.sonar ? ` ${pad ? 'B' : k('alt')} for sonar.` : '';
      const run = G.fast ? ` Hold ${pad ? 'LT' : k('sprint')} to boost.` : '';
      return `${move} to drift, ${look} to look. Hold ${pad ? 'A' : k('act')} at each mark.${run}${ping}`;
    }
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.mc = $('meter'); this.mx = this.mc.getContext('2d'); this.mapc = $('map'); this.mapx = this.mapc.getContext('2d');
    this.cache = {}; this.kick = 0; this.pops = []; this.trace = [];
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  tint(id, w) { $(id).style.setProperty('--c', TINT[w] || AMBER); }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.mw = this.mapw = 0;
    this.big = w >= 1600 && h >= 900; this.cls('hud', 'big', this.big);
    this.upright = h >= w || (w <= 700 && h > 520); this.short = !this.upright && h <= 520;
    this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700)); this.arrange(); }
  // Everything lives against an edge. Which edge depends on the shape of the screen and on what is being played.
  arrange() {
    const up = !!this.upright, side = !!this.sided, high = !!this.short && !!this.staged, compact = !!this.short || (up && this.w <= 700), key = `${up}${side}${high}${compact}`;
    if (key === this.arranged) return; this.arranged = key;
    const left = $('left'), dock = $('dock'), tr = $('tr'), notes = $('notes'), shelf = side && up;
    // above a panel docked at the bottom, both corners share one shelf
    if (shelf) left.prepend(tr); else left.after(tr);
    if (up) $('vitals').after($('top')); else tr.after($('top'));
    if (shelf) { $('goalcount').after($('score')); tr.append($('party')); notes.append($('caption'), $('feed')); }
    else {
      tr.firstElementChild.after($('score'));
      if (compact && !side) $('score').after($('caption')); else $('hint').after($('caption'));
      if (side) { $('hint').after($('party')); left.append($('feed')); } else { $(compact ? 'caption' : 'score').after($('party')); tr.append($('feed')); }
    }
    if (shelf) notes.before($('bark')); else if (high) $('top').prepend($('bark')); else dock.prepend($('bark'));
    this.mw = 0;
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g) {
    this.cache = {}; this.g = g; this.shown = 0; this.bannerT = this.hintT = this.judgeT = this.capT = this.wordT = 0; this.sided = this.staged = false; this.arrange(); this.order = []; this.q = null; this.G = null; this.mw = this.mapw = 0; this.pops = []; this.trace = []; this.route = null;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'answers', 'lives', 'gauges', 'evidence', 'show']) $(id).textContent = '';
    $('word').classList.remove('on'); this.cls('hud', 'big', this.big); this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700));
    const s = g.scene; document.body.dataset.mode = g.mode; document.body.dataset.ctl = '';
    this.text('chapter', `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title); this.text('goal', g.goal);
    for (const id of ['result', 'talk', 'prompt', 'work', 'stage', 'stagebtn', 'meterbox', 'quiz', 'vitals', 'map']) this.vis(id, false);
    for (const c of ['over', 'talking', 'sided', 'staged', 'alert']) this.cls('hud', c, false);
    for (const id of ['bark', 'warn', 'banner']) this.cls(id, 'on', false);
    this.cls('left', 'titled', false);
    for (const id of ['hint', 'judge', 'caption', 'target']) this.text(id, '');
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub || ''); this.bannerT = t; this.cls('banner', 'on', true); this.cls('left', 'titled', true); }
  hint(t, dur = 8) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t, cls) { const f = $('feed'), d = el('div', cls, t); f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }
  judge(t, bad, dur = 1.1) { this.text('judge', t); this.cls('judge', 'bad', bad); this.judgeT = dur; }
  word(t, dur = 2.4) { const w = $('word'); w.textContent = t; w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); this.wordT = dur; }
  cap(t) { if (this.prefs.captions) { this.text('caption', `[${t}]`); this.capT = 2.2; } }
  pop(x, y, c, r = 1) { this.pops.push({ x, y, c, r, t: 0 }); }
  answer(i) { return $('answers').querySelector(`[data-pick="${i}"]`); }

  handle(g, e) {
    const G = g.game, ch = g.scene.ch?.n || 1;
    switch (e.type) {
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'crew': if (!G || G.kind !== 'dive' || e.d > 0) this.feed(`${crewName(e.k, ch)} ${e.d > 0 ? 'steadier' : 'shaken'} ${e.d > 0 ? '+' : '−'}${Math.round(Math.abs(e.d))}`, e.d > 0 ? 'up' : 'down'); break;
      case 'cue': if (e.line) { this.text('barkwho', nameOf(e.line.w)); this.text('barktext', subtitle(e.line)); this.tint('barkwho', e.line.w); this.cls('bark', 'narr', e.line.w === 'n'); this.cls('bark', 'machine', MACHINE.has(e.line.w)); } this.cls('bark', 'on', !!e.line); break;
      case 'line': this.line(g, e.line); break;
      case 'choice': this.ask(g, e.ask); break;
      case 'hush': case 'talkEnd': case 'skipped': this.vis('talk', false); this.cls('hud', 'talking', false); this.data('asking', 0); break;
      case 'sfx': if (CAPTION[e.n]) this.cap(CAPTION[e.n]); break;
      case 'nudge': this.hint('Follow the amber mark to carry on.', 6); break;
      case 'gameStart': this.hint('', 0); this.judge('', false, 0); this.banner(e.retry ? 'Again' : '', e.def.title, e.retry ? '' : e.def.tip, e.retry ? 0.8 : T.introS + (e.def.tip ? 1.6 : 0.4)); break;
      case 'go': if (this.bannerT > 0.6) this.bannerT = G?.ctl === 'choose' && !g.def.tip ? 0.01 : g.def.tip ? 1.6 : 0.4; break;
      case 'ask': if (G?.kind === 'read') this.judge(''); break;
      case 'miss': if (G?.ctl === 'choose') this.feed(e.why, 'down'); else this.judge(e.why, true); break;
      case 'steady': if (e.perfect && e.streak % 3 === 0) this.judge('Steady'); break;
      case 'shove': this.judge('Hold on!', true); break;
      case 'caught':
        this.kick = 1;
        if (e.word) { this.word(e.word); if (e.tell) this.pop(e.tell.x, e.tell.y, AMBER); }
        else { this.judge(e.perfect ? 'Dead centre' : 'Caught'); this.pop(e.x, e.y, CYAN, 1.4); }
        break;
      case 'passed': this.judge('Noise ignored'); break;
      case 'pre': this.kick = 0.5; break;
      case 'locked': this.kick = 1; this.judge(e.perfect ? 'Clean lock' : 'Locked'); this.pop(e.x, e.y, GREEN, 1.5); break;
      case 'shot': this.kick = 1; this.pop(e.x, e.y, e.hit ? (e.perfect ? '#fff' : AMBER) : DIM, e.hit ? 1.2 : 0.5); if (e.hit && e.streak > 2 && e.streak % 3 === 0) this.judge(`${e.streak} in a row`); break;
      case 'gate': if (e.perfect) this.feed('Clean pass'); else if (e.streak > 2) this.feed(`${e.streak} gates in a row`); break;
      case 'graze': this.feed('Near miss'); break;
      case 'hurt': if (G?.kind === 'guard') this.judge(G.mode === 'spine' ? 'Breached' : 'Escaped', true); break;
      case 'right': this.answer(e.i ?? 0)?.classList.add('right'); break;
      case 'wrong': {
        const b = this.answer(e.i); if (b) { b.classList.add('wrong'); b.disabled = true; }
        else if (e.i < 0) this.answer(0)?.classList.add('late');
        if (G?.mode === 'fail') this.feed('No fit', 'down');
        break;
      }
      case 'weigh': this.answer(e.i)?.classList.add('right'); break;
      case 'task': this.route = null; break;
      case 'worked': if (!e.t.m) this.feed('Done: ' + e.t.label, 'up'); this.route = null; break;
      case 'falter': if (!e.m.scripted) this.cap('ragged breathing on the comm'); break;
      case 'recovered': this.feed(`${crewName(e.m.k, ch)} pulled together`); break;
      case 'surgewarn': this.cap('dosimeter alarm'); this.route = null; break;
      case 'surge': this.cap('roaring interference'); break;
      case 'symptom': if (SYMPTOM[e.kind]) this.feed(SYMPTOM[e.kind], 'down'); break;
      case 'spawn': if (G?.kind === 'dive') this.cap('skittering behind you'); break;
      case 'died': this.feed('Signal lost', 'down'); break;
      case 'won': this.judge(''); this.hint('', 0); if (e.def.cfg.end !== 'die' && e.def.cfg.mode !== 'fail' && e.def.cfg.mode !== 'virus') this.feed('Complete', 'up'); break;
    }
  }

  options(id, list, f) {
    const ch = $(id); ch.textContent = ''; this.order = [];
    list.forEach((o, n) => {
      const btn = el('button'); btn.dataset.pick = o.i;
      btn.append(el('kbd', '', n + 1));
      if (o.g) { btn.insertAdjacentHTML('beforeend', glyph(o.g)); btn.setAttribute('aria-label', glyphName(o.g)); }
      else {
        const s = el('span', '', o.t); btn.append(s);
        if (o.sub) s.append(el('small', '', o.sub));
        if (o.v !== undefined) { const b = el('span', 'bar'), i = el('i'); i.style.setProperty('--v', o.v); i.style.background = CREW[o.key]?.color || ''; b.append(i); s.append(b); }
      }
      btn.onclick = ev => { ev.stopPropagation(); f?.(o.i); }; ch.append(btn); this.order.push(o.i);
    });
  }
  line(g, l) {
    if (g.line !== l) return; // skipped past within the same frame
    this.vis('talk', true); this.cls('hud', 'talking', true);
    this.text('talkwho', nameOf(l.w)); this.tint('talkwho', l.w); this.text('talktext', subtitle(l));
    this.cls('talktext', 'narr', l.w === 'n'); this.cls('talktext', 'machine', MACHINE.has(l.w));
    const hide = !this.prefs.subs && this.voiced?.(l); this.cls('talktext', 'quiet', hide); this.vis('talkwho', !hide);
    const p = $('talktext'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
    $('choices').textContent = ''; this.order = [];
    this.vis('talkbar', true); this.data('line', g.talk.n); this.data('asking', 0);
  }
  ask(g, a) {
    if (g.talk?.ask !== a) return;
    this.vis('talk', true); this.cls('hud', 'talking', true); this.vis('talkwho', true);
    this.text('talkwho', 'Decide'); this.tint('talkwho', ''); this.text('talktext', a.ask);
    for (const c of ['narr', 'machine', 'quiet']) this.cls('talktext', c, false);
    const ch = g.scene.ch?.n || 1;
    this.options('choices', a.opts.map((o, i) => ({ i, t: o.label, sub: o.fx && Object.entries(o.fx).map(([k, d]) => `${crewName(k, ch)} ${d > 0 ? '↑' : '↓'}`).join(' · ') })), i => this.onPick?.(i));
    this.vis('talkbar', false); this.data('asking', 1);
  }

  update(g, dt, dev) {
    const G = g.game, live = G && g.phase === 'play';
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('left', 'titled', false); }
    if (this.wordT > 0 && (this.wordT -= dt) <= 0) $('word').classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    this.kick = Math.max(0, this.kick - dt * 4);
    for (const p of this.pops) p.t += dt; if (this.pops.length) this.pops = this.pops.filter(p => p.t < 0.6);
    this.shown = g.score - this.shown < 2 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    const mode = g.mode, ctl = live ? controlOf(g) : '';
    if (this.cache.mode !== mode) { this.cache.mode = mode; document.body.dataset.mode = mode; }
    if (this.cache.ctl !== ctl) { this.cache.ctl = ctl; document.body.dataset.ctl = ctl; this.mw = 0; }
    if (this.cache.dev !== dev) { this.cache.dev = dev; this.mw = 0; }
    this.data('score', g.score); this.data('scene', g.scene.i); this.data('mode', mode); this.data('phase', g.phase); this.data('ctl', ctl);
    this.data('state', g.done ? 'done' : g.phase === 'lost' ? 'failed' : g.talk ? 'talk' : 'live');
    this.data('progress', Math.round(g.progress * 100));
    this.data('lives', G?.lives ?? 0);
    this.data('crew', `${Math.round(g.crew.bio)},${Math.round(g.crew.gang)},${Math.round(g.crew.bates)}`);
    this.cls('hud', 'nosubs', !this.prefs.subs && g.cue && this.voiced?.(g.cue.line));
    this.text('goal', g.goal); this.bar('goalbar', g.progress);

    let count = '', warn = '';
    if (g.explore) {
      const req = g.explore.spots.filter(s => s.kind !== 'see'), sec = g.explore.spots.filter(s => s.kind === 'see');
      count = `${req.filter(s => s.done).length} of ${req.length}` + (sec.length ? ` · ${sec.filter(s => s.done).length}/${sec.length} observed` : '');
    } else if (G) { count = G.count; if (live) warn = G.warn; }
    this.text('goalcount', count);
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn); this.cls('warn', 'safe', G?.safe && G.phase !== 'calm'); this.cls('hud', 'alert', !!warn || this.wordT > 0);

    const lives = G && G.maxLives && G.lives !== undefined && G.showLives !== false, gauges = G ? G.gauges : [];
    this.vis('vitals', !!(lives || gauges.length));
    const lk = lives ? `${G.lives}/${G.maxLives}` : '';
    if (this.cache.lk !== lk) { this.cache.lk = lk; $('lives').replaceChildren(...(lives ? Array.from({ length: G.maxLives }, (_, i) => el('i', i >= G.lives ? 'off' : '')) : [])); }
    this.gauges(gauges);

    const key = dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[1] || this.prefs.keys.act[0]);
    const near = g.near && !g.talk && !g.done;
    this.vis('prompt', !!near);
    if (near) { this.text('prompttext', g.near.label || 'Look'); this.text('promptkey', key); }
    const work = live && G.kind === 'dive' && G.near;
    this.vis('work', !!work);
    if (work) { this.text('worktext', work.label); this.text('workkey', (this.prefs.toggleHold ? '' : 'Hold ') + key); this.bar('work', work.work); }

    if (G !== this.G) { this.G = G; this.q = null; this.mw = this.mapw = 0; this.trace = []; this.route = null; }
    const stage = STAGED.has(ctl), quiz = ctl === 'choose' && !!G.q;
    // keep the panel's side through the pause between two questions
    this.sided = quiz || (ctl === 'choose' && this.sided); this.staged = stage; this.cls('hud', 'sided', this.sided); this.cls('hud', 'staged', stage); this.arrange();
    this.vis('stage', stage); this.vis('meterbox', stage); this.vis('quiz', quiz);
    this.vis('stagebtn', stage && (ctl === 'aim'));
    this.vis('map', ctl === 'move');
    this.aim(g, near);
    if (stage) this.meter(g, G, dt);
    else if (quiz) this.quiz(G);
    else if (ctl === 'move') this.map(g, G);
    this.draw(g);
  }

  gauges(list) {
    const box = $('gauges'), k = list.map(q => q.k).join();
    if (this.cache.gk !== k) {
      this.cache.gk = k;
      box.replaceChildren(...list.map(q => { const d = el('div', 'gauge' + (q.bad ? ' bad' : '')), b = el('div', 'bar'), i = el('i'); if (q.color) i.style.background = q.color; b.append(i); d.append(el('span', 'lbl', q.label), b, el('b')); return d; }));
    }
    list.forEach((q, i) => {
      const d = box.children[i], v = Math.round(clamp(q.v, 0, 1) * 200) / 200;
      if (d._v !== v) { d._v = v; d.children[1].firstChild.style.setProperty('--v', v); d.lastChild.textContent = Math.round(v * 100); }
      if (d._low !== !!q.low) { d._low = !!q.low; d.classList.toggle('low', d._low); }
    });
  }

  // The name of the nearest mark is read in the corner; the world itself carries only marks.
  aim(g, near) {
    let best = null, bd = 1e9, txt = '', cls = '';
    const G = g.game;
    if (g.explore && !g.talk && !g.done && !near) {
      const reach = g.L.indoor ? 5 : 14;
      for (const sp of g.spots) { const d = dist2(g.spotPos(sp), g.p); if (sp.kind === 'see' && d < reach && d < bd) { best = sp; bd = d; } }
      const t = g.target;
      if (t) { const d = dist2(g.spotPos(t), g.p); if (!best || d < bd) { best = t; bd = d; } }
      if (best) { txt = `${best.label || 'Look'} · ${Math.max(1, Math.round(bd))} m`; cls = best.kind === 'see' ? 'see' : ''; }
    }
    this.aimed = best; this.way = null;
    if (G?.kind === 'dive' && g.phase === 'play') {
      const sh = G.phase !== 'calm' && !G.drone ? G.shelter() : null, down = G.crew.find(m => m.down && !m.scripted);
      const to = sh || down?.a || G.goal;
      if (to) {
        if (!this.route || g.t - this.route.t > 0.4 || this.route.k !== (sh ? 's' : down ? 'd' : 'g')) {
          const path = g.L.route(g.p.x, g.p.z, to.x, to.z); let len = 0, a = g.p; for (const p of path) { len += dist2(a, p); a = p; }
          this.route = { t: g.t, k: sh ? 's' : down ? 'd' : 'g', path, len };
        }
        const r = this.route, w = r.path.find(p => dist2(p, g.p) > 1.5) || to;
        this.way = { x: w.x, y: g.L.ground(w.x, w.z) + 1.5, z: w.z, direct: r.path.length < 2, k: r.k };
        if (sh) { txt = G.safe ? 'In shelter' : `Shelter · ${Math.round(r.len)} m`; cls = 'safe'; }
        else if (down) { txt = `${crewName(down.k, G.ch)} · ${Math.round(r.len)} m`; cls = 'bad'; }
        else if (!G.near) txt = `${Math.max(1, Math.round(r.len))} m` + (!G.cfg.hunt && G.phase === 'calm' ? ` · surge in ${Math.ceil(G.surgeT)} s` : '');
      }
    }
    this.text('target', txt);
    for (const c of ['see', 'safe', 'bad']) this.cls('target', c, cls === c);
  }

  quiz(G) {
    const q = G.q;
    if (q !== this.q) {
      const had = document.activeElement?.closest?.('#answers');
      this.q = q; this.text('quizwho', q.who); this.text('quiztext', q.text);
      $('quiz').dataset.kind = q.mode || (q.prep ? 'prep' : q.weigh ? 'weigh' : G.kind);
      $('evidence').replaceChildren(...(q.notes || []).filter(Boolean).map(n => el('li', '', n)));
      const show = $('show'); show.innerHTML = '';
      if (q.show) { show.innerHTML = `<div class="shown" role="img" aria-label="${glyphName(q.show)}">${glyph(q.show)}</div>`; }
      if (q.rules) show.innerHTML += `<div class="rules">${q.rules.map(([a, b]) => `<div role="img" aria-label="${glyphName(['glyph', a])} gives ${glyphName(['glyph', b])}">${glyph(['glyph', a])}<i></i>${glyph(['glyph', b])}</div>`).join('')}</div>`;
      this.options('answers', q.opts, i => this.onAnswer?.(i));
      this.cls('answers', 'tiles', !!q.opts[0]?.g);
      this.vis('quiztime', !!q.total);
      $('quizbox').scrollTop = 0;
      if (had || this.cache.dev === 'pad') $('answers').firstElementChild?.focus({ preventScroll: true });
    }
    if (q.total) { this.bar('quizbar', q.left / q.total); this.cls('quiztime', 'low', q.left / q.total < 0.35); }
  }

  // The instrument strip at the foot of the screen.
  meter(g, G, dt) {
    const c = this.mc, x = this.mx;
    if (!this.mw) {
      this.mw = c.clientWidth; this.mh = c.clientHeight; c.width = this.mw * this.s; c.height = this.mh * this.s;
      this.col = G.kind === 'tune' ? TUNE_COL[G.mode] || CYAN : G.kind === 'guard' ? (G.mode === 'calibrate' ? CYAN : '#ff7a50') : G.kind === 'blind' ? '#b8c8ff' : G.look === 'laser' ? '#ff6a50' : G.look === 'revive' ? '#ff8070' : AMBER;
      $('stage').style.setProperty('--c', this.col);
      const l = G.kind === 'read' ? 'Catch' : G.label || 'Hold';
      this.text('stagelabel', l); this.text('stagebtn', l);
    }
    const w = this.mw, h = this.mh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const bg = x.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, 'rgba(4,6,8,0)'); bg.addColorStop(0.12, 'rgba(4,6,8,.72)'); bg.addColorStop(0.88, 'rgba(4,6,8,.72)'); bg.addColorStop(1, 'rgba(4,6,8,0)');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 1.5;
    const col = this.col, k = Math.min(1.25, h / 104), quiet = !this.cache.judge, t = g.t;
    const L = Math.min(44, w * 0.1), W = w - L * 2, X = v => L + clamp(v, 0, 1) * W, cy = h * 0.56;
    const caption = s => { if (!quiet || !s) return; x.font = `${Math.round(12 * Math.max(1, k))}px ${MONO}`; x.fillStyle = '#c4ced6'; x.fillText(s.toUpperCase(), w / 2, 13 * Math.min(k, 1.1)); };
    const strip = (y, v, color, th = 4) => { x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(L, y, W, th); x.fillStyle = color; x.fillRect(L, y, W * clamp(v, 0, 1), th); };
    const pips = (y, got, n) => { const s = Math.min(26, W / n), x0 = w / 2 - s * n / 2; for (let i = 0; i < n; i++) { x.fillStyle = i < got ? col : 'rgba(255,255,255,.18)'; x.fillRect(x0 + i * s + 2, y, s - 4, 4); } };
    const ticks = (y, n = 40) => { x.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i <= n; i++) { const l = i % 5 ? 3 : 7; x.fillRect(X(i / n), y - l, 1, l); } };
    const wave = (amp, f, rough, color, y = cy, span = 20 * k) => {
      x.strokeStyle = color; x.lineWidth = 1.8; x.beginPath();
      for (let i = 0; i <= 120; i++) { const u = i / 120, env = Math.sin(u * Math.PI), n = rough * (Math.sin(i * 12.9898 + Math.floor(t * 24) * 78.233) * 0.5 + Math.sin(i * 4.1 + t * 31) * 0.5); const v = (Math.sin(u * f - t * 9) * amp + n) * env; x.lineTo(X(u), y - v * span); }
      x.stroke();
    };
    const y2 = h - 16 * k;

    if (G.kind === 'hold') {
      const bh = 22 * k, a = X(G.c - G.half), b = X(G.c + G.half);
      x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(L, cy - bh / 2, W, bh); ticks(cy + bh / 2 + 9);
      x.globalAlpha = G.inside ? 0.4 : 0.2; x.fillStyle = col; x.fillRect(a, cy - bh / 2, b - a, bh);
      x.globalAlpha = 0.35; const core = (b - a) * T.holdPerfectFrac; x.fillStyle = '#fff'; x.fillRect((a + b - core) / 2, cy - bh / 2, core, bh); x.globalAlpha = 1;
      x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(a, cy - bh / 2, b - a, bh);
      const nx = X(G.v); x.fillStyle = G.inside ? '#fff' : RED; x.fillRect(nx - 2, cy - bh / 2 - 5, 4, bh + 10);
      x.beginPath(); x.moveTo(nx, cy - bh / 2 - 2); x.lineTo(nx - 7, cy - bh / 2 - 11); x.lineTo(nx + 7, cy - bh / 2 - 11); x.fill();
      if (G.warnT) { x.fillStyle = RED; x.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30); for (let i = 0; i < 2; i++) { const px = clamp(nx + G.dir * (18 + i * 11), 10, w - 10); x.beginPath(); x.moveTo(px + G.dir * 8, cy); x.lineTo(px, cy - 8); x.lineTo(px, cy + 8); x.fill(); } x.globalAlpha = 1; }
      caption(G.started ? G.label : 'Hold to begin');
      strip(y2, G.progress, col, 4); strip(y2 + 8, G.grip, G.grip < 0.4 ? RED : GREEN, 3);
    } else if (G.kind === 'read') {
      const s = G.tell, u = s ? s.t / s.life : 0;
      wave(s ? 0.9 * (1 - u * 0.6) : 0.08 + this.kick * 0.5, s ? 40 : 14, s?.decoy ? 0.8 : 0.12, s ? (s.decoy ? RED : col) : 'rgba(200,210,220,.5)');
      if (s) strip(y2 - 10, 1 - u, s.decoy ? RED : col, 3);
      caption(s ? (s.decoy ? 'Noise' : 'Tell') : 'Observing');
      pips(y2 + 4, G.got, G.need);
    } else if (G.kind === 'tune') {
      wave(0.1 + G.sig * 0.9, 18 + G.got * 5, (1 - G.sig) * 0.5, G.on ? '#fff' : col);
      caption(G.on ? `${G.label} ${Math.round(G.lock * 100)}%` : `Signal ${Math.round(G.sig * 100)}%`);
      strip(y2 - 6, G.lock > 0 ? G.lock : G.sig, G.lock > 0 ? GREEN : col, 4); pips(y2 + 5, G.got, G.n);
    } else if (G.kind === 'blind' && G.mode === 'will') {
      // the readiness potential climbs before the choice is felt
      this.traceT = (this.traceT || 0) + dt; while (this.traceT > 1 / 40) { this.traceT -= 1 / 40; this.trace.push(G.charge); if (this.trace.length > 120) this.trace.shift(); }
      x.strokeStyle = G.pre ? RED : col; x.lineWidth = 2; x.beginPath();
      for (let i = 0; i < 120; i++) { const v = this.trace[this.trace.length - 120 + i] || 0; x.lineTo(X(i / 119), cy + 18 * k - Math.sqrt(v) * 36 * k + Math.sin(i * 3.1 + t * 20) * (1.5 + v * 3)); } x.stroke();
      caption(G.pre ? 'Motor cortex firing' : 'Readiness potential'); pips(y2 + 4, G.got, G.n);
    } else if (G.kind === 'blind') {
      const p = G.pull || 0, n = 24, on = Math.round(p * p * n);
      for (let i = 0; i < n; i++) { const bh = (6 + i / n * 26) * k; x.fillStyle = i < on ? (p > 0.8 ? '#fff' : col) : 'rgba(255,255,255,.1)'; x.fillRect(X(i / n) + 1, cy + 16 * k - bh, W / n - 3, bh); }
      caption(G.age < 0 ? 'Wait' : G.seen ? 'Watch it' : p > 1 - G.radius / 1.4 ? `${G.label} now` : 'Feel for it'); pips(y2 + 4, G.got, G.n);
    } else if (G.kind === 'guard') {
      // each contact's remaining time
      for (const f of G.foes) { const px = X(f.x * 0.5 + 0.5), u = f.u || 0, bh = 34 * k; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(px - 4, cy - bh / 2, 8, bh); x.fillStyle = u > 0.7 ? RED : col; x.fillRect(px - 4, cy + bh / 2 - bh * u, 8, bh * u); }
      x.fillStyle = G.hot ? '#fff' : DIM; x.fillRect(X(G.ax * 0.5 + 0.5) - 1, cy - 20 * k, 2, 40 * k);
      caption(G.hot ? 'On target' : `${G.foes.length} contact${G.foes.length === 1 ? '' : 's'}`); strip(y2 + 4, G.progress, col, 4);
    }
  }

  // A chart of the passages, turning with the eye.
  map(g, G) {
    const c = this.mapc, x = this.mapx, N = g.L.net; if (!N) return;
    if (!this.mapw) { this.mapw = c.clientWidth; c.width = c.height = this.mapw * this.s; }
    const S = this.mapw; if (!S) return;
    const p = g.p, yaw = this.view.yaw, R = 34, k = S / 2 / R, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const M = q => { const dx = q.x - p.x, dz = q.z - p.z; return [S / 2 + (-dx * fz + dz * fx) * k, S / 2 - (dx * fx + dz * fz) * k]; };
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, S, S); x.save();
    x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, 7); x.fillStyle = 'rgba(6,6,8,.6)'; x.fill(); x.clip();
    const lit = G.ping >= 0 ? 1 - G.ping / T.sonarS : 0;
    x.strokeStyle = x.fillStyle = G.phase === 'surge' ? 'rgba(255,90,70,.35)' : `rgba(${170 - lit * 60},${150 + lit * 60},${150 + lit * 100},${0.28 + lit * 0.3})`; x.lineCap = x.lineJoin = 'round';
    for (const l of N.links) { x.lineWidth = l.r * 2 * k; x.beginPath(); for (const q of l.pts) x.lineTo(...M(q)); x.stroke(); }
    x.beginPath(); for (const n of N.list) { const [a, b] = M(n); x.moveTo(a + n.r * k, b); x.arc(a, b, n.r * k, 0, 7); } x.fill();
    const dot = (q, r, col, shape) => {
      let [a, b] = M(q); const d = Math.hypot(a - S / 2, b - S / 2), m = S / 2 - 6; if (d > m) { a = S / 2 + (a - S / 2) / d * m; b = S / 2 + (b - S / 2) / d * m; }
      x.fillStyle = x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
      if (shape === 'ring') { x.arc(a, b, r, 0, 7); x.stroke(); } else if (shape === 'x') { x.moveTo(a - r, b - r); x.lineTo(a + r, b + r); x.moveTo(a + r, b - r); x.lineTo(a - r, b + r); x.stroke(); } else if (shape === 'd') { x.moveTo(a, b - r); x.lineTo(a + r, b); x.lineTo(a, b + r); x.lineTo(a - r, b); x.fill(); } else { x.arc(a, b, r, 0, 7); x.fill(); }
    };
    if (this.route) { x.strokeStyle = this.route.k === 's' ? GREEN : this.route.k === 'd' ? RED : AMBER; x.lineWidth = 1.5; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(S / 2, S / 2); for (const q of this.route.path) x.lineTo(...M(q)); x.stroke(); x.setLineDash([]); }
    if (!G.cfg.hunt) for (const s of G.shelters) dot(s, 5, GREEN, 'ring');
    for (const m of G.crew) if (!m.gone) dot(m.a, m.down ? 4.5 : 3, m.down ? RED : CREW[m.k].color, m.down ? 'x' : '');
    for (const f of G.foes) if (f.live) dot(f, 4, RED, 'x');
    if (G.goal) dot(G.goal, 5.5, AMBER, 'd');
    if (lit) { x.strokeStyle = `rgba(108,207,255,${lit})`; x.lineWidth = 1.5; x.beginPath(); x.arc(...M(G.pingAt), G.ping * T.sonarMps * k, 0, 7); x.stroke(); }
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(S / 2, S / 2 - 6); x.lineTo(S / 2 + 4.5, S / 2 + 5); x.lineTo(S / 2 - 4.5, S / 2 + 5); x.fill();
    x.restore(); x.strokeStyle = 'rgba(200,210,220,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, 7); x.stroke();
  }

  // Marks only: no words are drawn over the world.
  draw(g) {
    const x = this.x, V = this.view, w = this.w, h = this.h, G = g.game; this.clear();
    if (g.talk || g.done || !w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineJoin = 'miter'; x.lineCap = 'butt'; x.globalAlpha = 1; x.setLineDash([]);
    const ink = (c, lw = 2) => { x.lineWidth = lw + 3; x.strokeStyle = 'rgba(0,0,0,.55)'; x.stroke(); x.lineWidth = lw; x.strokeStyle = c; x.stroke(); };
    const diamond = (px, py, r, c) => { x.beginPath(); x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath(); ink(c); x.fillStyle = c; x.beginPath(); x.arc(px, py, r * 0.3, 0, 7); x.fill(); };
    const ring = (px, py, r, c, lw = 2) => { x.beginPath(); x.arc(px, py, Math.max(0.1, r), 0, 7); ink(c, lw); };
    const cross = (px, py, r, c) => { x.beginPath(); x.moveTo(px - r, py - r); x.lineTo(px + r, py + r); x.moveTo(px + r, py - r); x.lineTo(px - r, py + r); ink(c, 2.5); };
    const hex = (px, py, r, c) => { x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(px + Math.cos(i * 1.0472) * r, py + Math.sin(i * 1.0472) * r); x.closePath(); ink(c, 2.5); };
    const brackets = (px, py, r, c, lw = 2) => { const l = r * 0.45; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(px + a * r, py + b * (r - l)); x.lineTo(px + a * r, py + b * r); x.lineTo(px + a * (r - l), py + b * r); } ink(c, lw); };
    const arc = (px, py, r, u, c, lw = 3) => { if (u <= 0) return; x.beginPath(); x.arc(px, py, r, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); ink(c, lw); };
    const chevron = (px, py, a, r, c) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(r, 0); x.lineTo(-r * 0.6, -r); x.lineTo(-r * 0.1, 0); x.lineTo(-r * 0.6, r); x.closePath(); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke(); x.fillStyle = c; x.fill(); x.restore(); };
    const mark = (q, c, shape = diamond, edge = true, r = 10) => {
      const s = V.project(q.x, q.y, q.z); let px = s.x, py = s.y; const m = 36;
      if (s.behind || px < m || px > w - m || py < m || py > h - m) {
        if (!edge) return;
        // an arrow on the rim, toward what lies off screen
        const a = Math.atan2(q.x - V.camPos.x, q.z - V.camPos.z) - V.yaw;
        let dx = px - w / 2, dy = py - h / 2; if (s.behind || Math.abs(wrap(a)) > 1.2) { dx = -Math.sin(a) * w; dy = h * 0.1; }
        const k = Math.min((w / 2 - m) / (Math.abs(dx) || 1e-3), (h / 2 - m - 60) / (Math.abs(dy) || 1e-3)); px = w / 2 + dx * k; py = h / 2 + dy * k;
        chevron(px, py, Math.atan2(dy, dx), 11, c); return;
      }
      shape(px, py, r, c);
    };
    const t = g.t, pulse = 1 + Math.sin(t * 4) * 0.1;
    if (g.explore) {
      for (const sp of g.spots) {
        if (sp === g.near) continue;
        const see = sp.kind === 'see', q = g.spotMark(sp);
        mark(q, see ? CYAN : AMBER, see ? (a, b, r, c) => ring(a, b, r * 0.75, c) : diamond, !see, (see ? 9 : 11) * pulse);
        if (sp === this.aimed) { const s = V.project(q.x, q.y, q.z); if (!s.behind) { x.globalAlpha = 0.5; ring(s.x, s.y, 19, see ? CYAN : AMBER, 1); x.globalAlpha = 1; } }
      }
      if (this.cache.dev !== 'touch') { x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(w / 2 - 1.5, h / 2 - 1.5, 3, 3); }
    }
    if (!G || g.phase !== 'play') return;
    const F = V.field, P = (a, b) => V.fromField(a, b), U = Math.min(F.hw, F.hh * 1.3), col = this.col || AMBER;

    if (G.kind === 'fly' && G.next) { const n = G.next, s = V.project(n.x, n.y, n.z); if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) { const dx = n.ox - G.x, dy = -(n.oy - G.y), l = Math.hypot(dx, dy) || 1; chevron(w / 2 + dx / l * (w / 2 - 40), h / 2 + dy / l * (h / 2 - 80), Math.atan2(dy, dx), 12, CYAN); } }
    if (G.kind === 'dive') {
      const way = this.way;
      if (G.phase !== 'calm') for (const s of G.shelters) mark({ x: s.x, y: g.L.ground(s.x, s.z) + 1.5, z: s.z }, GREEN, hex, false, 13 * pulse);
      for (const m of G.crew) {
        if (m.gone) continue;
        const q = { x: m.a.x, y: m.a.y + 2.3, z: m.a.z };
        if (m.down) mark(q, RED, cross, !m.scripted, 9 * pulse);
        else if (dist2(m.a, g.p) > 3) { x.globalAlpha = 0.7; mark(q, CREW[m.k].color, (a, b, r, c) => { x.fillStyle = c; x.fillRect(a - 4, b - 1.5, 8, 3); }, false); x.globalAlpha = 1; }
      }
      for (const f of G.foes) if (f.live && dist2(f, g.p) < 22) mark({ x: f.x, y: f.y + 1.5, z: f.z }, RED, (a, b, r, c) => brackets(a, b, r * 1.6, c), true, 10);
      const goal = G.goal;
      if (way && !way.direct) { // the way round, when the goal lies behind rock
        const c = way.k === 's' ? GREEN : way.k === 'd' ? RED : AMBER;
        mark(way, c, (a, b, r, cc) => { for (let i = 0; i < 2; i++) { x.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 - i * 1.5); x.beginPath(); x.moveTo(a - 12, b + 6 + i * 9 - 4); x.lineTo(a, b - 4 + i * 9 - 4); x.lineTo(a + 12, b + 6 + i * 9 - 4); ink(cc, 3); } x.globalAlpha = 1; });
        if (goal && !G.task?.m) { x.globalAlpha = 0.45; mark(goal, AMBER, diamond, false, 8); x.globalAlpha = 1; }
      } else if (way?.k === 's') { const s = G.shelter(); if (!G.safe) mark({ x: s.x, y: g.L.ground(s.x, s.z) + 1.5, z: s.z }, GREEN, () => {}, true); }
      else if (goal && !G.near) mark(G.task.m ? { ...goal, y: goal.y + 0.8 } : goal, G.task.m ? RED : AMBER, G.task.m ? () => {} : diamond, true, 12 * pulse);
      if (G.near) { const q = G.posOf(G.near), s = V.project(q.x, g.L.ground(q.x, q.z) + 1.5, q.z); const px = s.behind ? w / 2 : clamp(s.x, 60, w - 60), py = s.behind ? h / 2 : clamp(s.y, 80, h - 120); x.globalAlpha = 0.4; ring(px, py, 30, INK, 1.5); x.globalAlpha = 1; arc(px, py, 30, G.near.work, GREEN, 5); brackets(px, py, 18, G.working ? GREEN : AMBER); }
    }
    if (G.kind === 'read' && G.tell) {
      const s = G.tell, p = P(s.x, s.y), u = s.t / s.life, r = 22 + (1 - Math.min(1, s.t * 6)) * 30;
      if (s.decoy) { cross(p.x, p.y, 13, RED); x.setLineDash([6, 6]); ring(p.x, p.y, r + 4, RED); x.setLineDash([]); }
      else { brackets(p.x, p.y, r, col, 2.5); arc(p.x, p.y, r + 12, 1 - u, u < T.tellPerfectFrac ? '#fff' : col, 3); x.fillStyle = col; x.beginPath(); x.arc(p.x, p.y, 4, 0, 7); x.fill(); }
    }
    if (G.ctl === 'aim') {
      const p = P(G.ax, G.ay), R = r => r * U;
      // the corners of the field
      x.globalAlpha = 0.25; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = P(a * 1.08, b * 1.1); x.moveTo(q.x - a * 16, q.y); x.lineTo(q.x, q.y); x.lineTo(q.x, q.y + b * 16); } ink(INK, 1); x.globalAlpha = 1;
      if (G.kind === 'tune') {
        for (const f of G.fixed) { const q = P(f.x, f.y); x.globalAlpha = 0.6; diamond(q.x, q.y, 7, GREEN); x.globalAlpha = 1; }
        if (G.mode === 'sky' && G.fixed.length > 1) { x.globalAlpha = 0.4; x.beginPath(); for (const f of G.fixed) { const q = P(f.x, f.y); x.lineTo(q.x, q.y); } ink(GREEN, 1); x.globalAlpha = 1; }
        const q = P(G.tg.x, G.tg.y), r = R(G.radius);
        if (G.reveal > 0.02) { x.globalAlpha = G.reveal; ring(q.x, q.y, r, G.on ? '#fff' : col); x.fillStyle = col; x.beginPath(); x.arc(q.x, q.y, 5, 0, 7); x.fill(); const e = (t * 1.2) % 1; x.globalAlpha = G.reveal * (1 - e) * 0.6; ring(q.x, q.y, r * (1 + e), col, 1); x.globalAlpha = 1; }
        if (G.guide > 0) { x.globalAlpha = G.guide * 0.7; const a = Math.atan2(-G.diry * F.hh, G.dirx * F.hw); chevron(p.x + Math.cos(a) * 44, p.y + Math.sin(a) * 44, a, 8, col); x.globalAlpha = 1; }
        // the reticle tightens as the signal grows
        const rr = 16 + (1 - G.sig) * 26; brackets(p.x, p.y, rr, G.on ? GREEN : col, 2);
        x.globalAlpha = 0.35; ring(p.x, p.y, 30, INK, 1); x.globalAlpha = 1; arc(p.x, p.y, 30, G.lock > 0 ? G.lock : G.sig, G.lock > 0 ? GREEN : col, G.lock > 0 ? 4 : 2);
        x.fillStyle = '#fff'; x.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (G.kind === 'blind') {
        if (G.shown && !G.shown.ok) { const q = P(G.shown.x, G.shown.y); x.globalAlpha = 1 - G.shown.t; x.setLineDash([4, 5]); ring(q.x, q.y, R(G.radius) * 0.7, RED); x.setLineDash([]); x.globalAlpha = 1; }
        if (G.seen) { const q = P(G.seen.x, G.seen.y); x.globalAlpha = 0.5; brackets(q.x, q.y, 40, col, 1.5); x.globalAlpha = 1; }
        const pull = G.pull || 0, hot = pull > 1 - G.radius / 1.4;
        if (pull > 0 || (G.age >= 0 && !G.seen)) {
          // an uneasy drift of motes, leaning the way the hand wants to go
          const a = Math.atan2(-G.diry * F.hh, G.dirx * F.hw), spread = 2.6 - pull * 1.6;
          for (let i = 0; i < 14; i++) {
            const ph = (t * (0.8 + pull * 1.5) + i * 0.618) % 1, j = Math.sin(i * 91.7) * spread, d = 22 + ph * 46;
            x.globalAlpha = (1 - ph) * (0.35 + pull * 0.6); x.fillStyle = hot ? '#fff' : col; x.beginPath(); x.arc(p.x + Math.cos(a + j) * d, p.y + Math.sin(a + j) * d, 1.5 + pull * 2, 0, 7); x.fill();
          }
          x.globalAlpha = 1;
        }
        ring(p.x, p.y, hot ? 16 : 20 + Math.sin(t * (4 + pull * 14)) * 3 * pull, hot ? '#fff' : col, hot ? 3.5 : 1.5);
        if (hot) arc(p.x, p.y, 24, 1, col, 1.5);
      } else if (G.kind === 'guard') {
        for (const f of G.foes) {
          const q = P(f.x, f.y), u = f.u || 0, r = clamp(R(G.radius) * 0.75, 16, 40), c = u > 0.7 ? RED : col;
          brackets(q.x, q.y, r, c, u > 0.7 ? 3 : 1.5); x.globalAlpha = 0.8; arc(q.x, q.y, r + 8, 1 - u, c, 2); x.globalAlpha = 1;
        }
        const c = G.hot ? '#fff' : col, r = 14 + this.kick * 8;
        ring(p.x, p.y, r, c, G.hot ? 3 : 1.5);
        x.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); x.moveTo(p.x + ca * (r - 5), p.y + sa * (r - 5)); x.lineTo(p.x + ca * (r + 8), p.y + sa * (r + 8)); } ink(c, 2);
      }
    }
    for (const o of this.pops) { if (o.x === undefined) continue; const q = P(o.x, o.y), u = o.t / 0.6; x.globalAlpha = 1 - u; ring(q.x, q.y, (14 + u * 46) * o.r, o.c, 3 * (1 - u) + 0.5); x.globalAlpha = 1; }
  }
}
