// Heads-up display, world markers, subtitles and the controls of each challenge.
import { T } from './tuning.js';
import { TINT, CAPTION, subtitle } from './cast.js';
import { nameOf } from './campaign.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
export const chapterName = c => (c.n > 20 ? 'Shared expedition' : `Chapter ${c.n}`);
const SLICE = ['#70c0ff', '#ffa050', '#90ff90'], TILE = ['#30e0a0', '#4080ff', '#ffb030', '#e050c0'];
// A rounded box, also where canvas roundRect is missing.
const pill = (x, a, b, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
const who = l => (l.w === 'think' ? 'Yatima, thinking' : nameOf(l.w));

export function hintFor(g, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad', G = g.game, X = g.explore;
  const ks = ['up', 'left', 'down', 'right'].map(k), move = t ? 'Left thumb' : pad ? 'Left stick' : ks.join(ks.every(c => c.length === 1) ? '' : ' ');
  const A = t ? 'the button' : pad ? 'A' : k('act'), B = t ? 'Shift' : pad ? 'B' : k('alt'), R = t ? 'Rush' : pad ? 'RT' : k('sprint');
  switch (g.mode) {
    case 'walk': {
      const base = `${move} to ${g.L.float ? 'drift' : 'move'}. `;
      if (X.chase) return base + 'Reach each mark before Blanca does.';
      if (X.hazard) return base + `Keep out of the rings. ${t ? 'Dash' : B} to dash clear.`;
      if (X.slices) return base + `${t ? 'Tap Shift to step' : `${B} steps`} into another slice of space, where other things can be found.`;
      if (X.spots.some(s => s.rush)) return base + `At the mark, hold ${R} to hurry time along.`;
      return base + (t ? 'Drag on the right to look. Tap the prompt at each mark.' : `${pad ? 'Right stick' : 'Drag'} to look, ${A} at each mark.`);
    }
    case 'fly': return `${move} to steer. Hold ${R} to rush. ` + (G.slices > 1 ? `${t ? 'Tap Shift to cross' : `${B} shifts`} to the other slice.` : `${t ? 'Dash' : B} to dash aside.`);
    case 'pursuit': return `${move} to fly. ${t ? 'Shift crosses to the other' : `${B} shifts`} slice, ${t ? 'Dash' : A} dashes, hold ${R} to rush.`;
    case 'tune': return (t ? 'Drag on the figure to search for the resonance. Rest there to lock in.' : `${pad ? move : `${move} or drag`} to search for the resonance. Hold ${A} there to lock in.`) + (G.axes > 2 ? ` ${t ? 'Tap Shift to change' : `${B} changes`} plane.` : '');
    case 'orbit': return G.grip !== undefined ? `${t ? 'Push up or right' : pad ? 'Stick up or right' : `${k('up')} or ${k('right')}`} thrusts outward, the other way inward.` : `${move}: sideways aims, up and down sets speed. ${t ? 'Launch' : A} to launch.`;
    case 'bridge': return (t ? 'Tap a neighbouring mind to hop.' : pad ? 'Point with the stick, A to hop.' : `Click a neighbouring mind, or point with ${move} and press ${A}.`) + (G.cfg.shift ? ` ${t ? 'Tap Shift to cross' : `${B} crosses`} to the other side.` : '');
    case 'tiles': return t ? 'Tap the tile that fits the gap.' : pad ? 'D-pad to choose, A to place.' : `Click a tile or press 1, 2, 3. ${k('help')} for a hint.`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.mc = $('meter'); this.mx = this.mc.getContext('2d'); this.cache = {};
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  tint(id, w) { $(id).style.setProperty('--c', TINT[w] || '#e8c27a'); }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.mw = 0;
    this.big = w >= 1600 && h >= 900; this.cls('hud', 'big', this.big);
    this.upright = h >= w || (w <= 700 && h > 520); this.short = !this.upright && h <= 520;
    this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700)); this.arrange(); }
  // Everything lives against an edge. Which edge depends on the shape of the screen and on what is being played.
  arrange() {
    const up = !!this.upright, side = !!this.sided, high = !!this.short && !!this.staged, compact = !!this.short || (up && this.w <= 700), key = `${up}${side}${high}${compact}${!!this.staged}`;
    if (key === this.arranged) return; this.arranged = key;
    const left = $('left'), dock = $('dock'), tr = $('tr'), notes = $('notes'), shelf = (side || (!!this.staged && compact)) && up;
    this.cls('hud', 'shelf', shelf);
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
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g) {
    this.cache = {}; this.g = g; this.shown = 0; this.bannerT = this.hintT = this.judgeT = this.capT = this.wordT = 0; this.sided = this.staged = false; this.arrange(); this.order = []; this.round = null; this.G = null; this.mw = 0;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'answers', 'lives']) $(id).textContent = '';
    $('word').classList.remove('on'); this.cls('hud', 'big', this.big); this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700));
    const s = g.scene; document.body.dataset.mode = g.mode;
    this.text('chapter', s.run ? chapterName(s.ch) : `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title); this.text('goal', g.goal);
    for (const id of ['result', 'talk', 'prompt', 'meterbox', 'quiz', 'vitals', 'g2', 'verbs']) this.vis(id, false);
    for (const c of ['over', 'talking', 'sided']) this.cls('hud', c, false);
    for (const id of ['bark', 'warn', 'banner']) this.cls(id, 'on', false);
    this.cls('left', 'titled', false);
    for (const id of ['hint', 'judge', 'caption', 'target']) this.text(id, '');
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub || ''); this.bannerT = t; this.cls('banner', 'on', true); this.cls('left', 'titled', true); }
  hint(t, dur = 8) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t) { const f = $('feed'), d = document.createElement('div'); d.textContent = t; f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }
  judge(t, bad) { this.text('judge', t); this.cls('judge', 'bad', bad); this.judgeT = 0.9; }
  word(t) { const w = $('word'); w.textContent = t; w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); this.wordT = 2.2; }

  handle(g, e) {
    switch (e.type) {
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'cue': if (e.line) { this.text('barkwho', who(e.line)); this.text('barktext', subtitle(e.line)); this.tint('barkwho', e.line.w); this.cls('bark', 'narr', e.line.w === 'n'); this.cls('bark', 'inner', e.line.w === 'think'); } this.cls('bark', 'on', !!e.line); break;
      case 'line': this.line(g, e.line); break;
      case 'choice': this.ask(g, e.ask); break;
      case 'hush': case 'talkEnd': case 'skipped': this.vis('talk', false); this.cls('hud', 'talking', false); this.data('asking', 0); break;
      case 'sfx': if (CAPTION[e.n] && this.prefs.captions) { this.text('caption', `[${CAPTION[e.n]}]`); this.capT = 2.2; } break;
      case 'nudge': this.hint(e.slice ? 'That lies in another slice of space. Shift to reach it.' : 'Follow the mark to carry on.', 6); break;
      case 'gameStart': this.hint('', 0); this.banner(e.retry ? 'Once more' : '', e.def.title, e.retry ? '' : e.def.tip, e.retry ? 0.8 : T.introS + (e.def.engine === 'fly' ? 2.5 : 1.2)); break;
      case 'miss': this.judge(e.why, true); this.feed(e.why); break;
      case 'missgate': if (e.why) this.feed(e.why); break;
      case 'crash': this.judge(e.why, true); this.judgeT = 1.6; break;
      case 'steady': if (e.perfect && e.streak % 3 === 0) this.judge('Steady'); break;
      case 'in': if (g.game?.kind === 'tune') this.judge('Resonance'); break;
      case 'locked': this.judge('Locked in'); break;
      case 'shove': this.judge('Hold fast!', true); break;
      case 'gate': if (e.perfect) this.feed('True flight'); else if (e.streak > 2) this.feed(`${e.streak} in a row`); break;
      case 'graze': this.feed('Close call'); break;
      case 'heal': this.feed('Strength restored'); break;
      case 'pick': if (e.k.word) this.word(e.k.word); break;
      case 'wrong': { const b = $('answers').querySelector(`[data-pick="${e.i}"]`); if (b) { b.classList.add('wrong'); b.disabled = true; } break; }
      case 'universe': if (e.lv > 1) this.banner('The Long Pursuit', `Universe ${e.lv}`, '', 2.2); break;
      case 'held': this.banner('', 'The doorway holds', 'Fly through the gate', 2.4); break;
      case 'slipped': this.banner('', 'The doorway slipped away', 'On to the next', 2.4); break;
      case 'won': this.judge(''); this.hint('', 0); this.feed('Well done'); break;
    }
  }

  options(id, list, f) {
    const ch = $(id); ch.textContent = ''; this.order = [];
    list.forEach(([t, i], n) => {
      const btn = document.createElement('button'); btn.dataset.pick = i;
      const k = document.createElement('kbd'); k.textContent = n + 1; const s = document.createElement('span'); s.textContent = t; btn.append(k, s);
      btn.onclick = ev => { ev.stopPropagation(); f?.(i); }; ch.append(btn); this.order.push(i);
    });
  }
  line(g, l) {
    if (g.line !== l) return; // skipped past within the same frame
    this.vis('talk', true); this.cls('hud', 'talking', true);
    this.text('talkwho', who(l)); this.tint('talkwho', l.w); this.text('talktext', subtitle(l));
    this.cls('talktext', 'narr', l.w === 'n'); this.cls('talktext', 'inner', l.w === 'think');
    const hide = !this.prefs.subs && this.voiced?.(l); this.cls('talktext', 'quiet', hide); this.vis('talkwho', !hide);
    const p = $('talktext'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
    $('choices').textContent = ''; this.order = [];
    this.vis('talkbar', true); this.data('line', g.talk.n); this.data('asking', 0);
  }
  ask(g, a) {
    if (g.talk?.ask !== a) return;
    this.vis('talk', true); this.cls('hud', 'talking', true); this.vis('talkwho', true);
    this.text('talkwho', 'Choose'); this.tint('talkwho', ''); this.text('talktext', a.ask);
    for (const c of ['narr', 'inner', 'quiet']) this.cls('talktext', c, false);
    this.options('choices', a.opts.map((o, i) => [o.label, i]), i => this.onPick?.(i));
    this.vis('talkbar', false); this.data('asking', 1);
  }

  update(g, dt, dev) {
    const G = g.game, live = G && g.phase === 'play';
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('left', 'titled', false); }
    if (this.wordT > 0 && (this.wordT -= dt) <= 0) $('word').classList.remove('on'); this.cls('hud', 'big', this.big);
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    this.shown = g.score - this.shown < 2 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    const mode = g.mode;
    if (this.cache.mode !== mode) { this.cache.mode = mode; document.body.dataset.mode = mode; }
    if (this.cache.dev !== dev) { this.cache.dev = dev; this.mw = 0; }
    this.data('score', g.score); this.data('scene', g.scene.i); this.data('mode', mode); this.data('phase', g.phase);
    this.data('state', g.done ? 'done' : g.phase === 'lost' ? 'failed' : g.talk ? 'talk' : 'live');
    this.data('progress', Math.round(g.progress * 100));
    this.data('lives', G?.lives ?? 0);
    this.cls('hud', 'nosubs', !this.prefs.subs && g.cue && this.voiced?.(g.cue.line));
    this.text('goal', g.goal); this.bar('goalbar', g.progress);

    let count = '', warn = '';
    const X = g.explore;
    if (X) {
      const req = X.spots.filter(s => s.kind !== 'see'), sec = X.spots.filter(s => s.kind === 'see');
      count = X.chase ? `${X.chase.i} of ${X.chase.n}` : `${req.filter(s => s.done).length} of ${req.length}` + (sec.length ? ` · ${sec.filter(s => s.done).length}/${sec.length} discoveries` : '');
      if (X.slices) count += ` · slice ${'ABC'[g.st.slice]}`;
      if (!g.talk && g.near && g.near.slice !== undefined && g.near.slice !== g.st.slice) warn = 'Shift to reach this';
    } else if (G) { count = G.count(); if (live) warn = G.warn(); }
    this.text('goalcount', count);
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn); this.cls('hud', 'alert', !!warn || this.wordT > 0);

    const lives = G && G.maxLives && !G.soft, rush = X?.spots.find(s => s.rush && !s.done && s.t > 0);
    const gauge = G ? G.gauge() : rush ? ['Time', rush.frac || 0] : null;
    this.vis('vitals', !!(lives || gauge)); this.vis('g2', !!gauge);
    if (gauge) { this.text('g2label', gauge[0]); this.bar('g2bar', gauge[1]); this.cls('g2', 'low', !rush && gauge[1] < 0.35); }
    const lk = lives ? `${G.lives}/${G.maxLives}` : '';
    if (this.cache.lk !== lk) { this.cache.lk = lk; $('lives').replaceChildren(...(lives ? Array.from({ length: G.maxLives }, (_, i) => { const e = document.createElement('i'); e.textContent = '◆'; if (i >= G.lives) e.className = 'off'; return e; }) : [])); }

    const near = g.near && !g.talk && !g.done;
    this.vis('prompt', !!near);
    if (near) {
      const sp = g.near, off = sp.slice !== undefined && sp.slice !== g.st.slice, a = off ? 'alt' : sp.rush ? 'sprint' : 'act';
      this.text('prompttext', off ? `Shift to reach: ${sp.label}` : sp.rush ? `Hold to rush: ${sp.label}` : sp.label || 'Look');
      this.text('promptkey', dev === 'pad' ? { act: 'A', alt: 'B', sprint: 'RT' }[a] : keyName(a === 'act' ? this.prefs.keys.act[1] || this.prefs.keys.act[0] : this.prefs.keys[a][0]));
    }

    const kind = live ? G.kind : '';
    if (G !== this.G) { this.G = G; this.round = null; this.mw = 0; }
    const meter = kind === 'tune' || kind === 'orbit';
    this.sided = kind === 'tiles'; this.staged = meter; this.cls('hud', 'sided', this.sided); this.cls('hud', 'staged', meter); this.arrange();
    this.vis('meterbox', meter); this.vis('quiz', this.sided);
    // buttons for the puzzles, which have no touch stick
    const puzzle = kind === 'tune' || kind === 'bridge';
    this.vis('verbs', puzzle);
    if (puzzle) {
      const [, alt] = G.verbs(), key = a => (dev === 'keys' ? ` (${keyName(this.prefs.keys[a][0])})` : '');
      this.vis('v-alt', !!alt); this.text('v-alt', alt + key('alt'));
      this.vis('v-undo', kind === 'bridge' && !!G.cfg.shift); this.text('v-undo', 'Undo' + key('undo'));
      this.text('v-help', 'Hint' + key('help'));
    }
    this.aim(g, near);
    if (meter) this.meter(g, G, dt);
    else if (kind === 'tiles') this.tiles(G);
    this.draw(g);
  }

  // The name of the nearest star is read in the corner; the world itself carries only marks.
  aim(g, near) {
    let best = null, bd = 1e9;
    if (g.explore && !g.talk && !g.done && !near) {
      const reach = g.L.indoor ? 5 : 14;
      for (const sp of g.spots) { const q = g.spotPos(sp), d = Math.hypot(q.x - g.p.x, q.z - g.p.z); if (sp.kind === 'see' && d < reach && d < bd) { best = sp; bd = d; } }
      const t = g.target;
      if (t) { const q = g.spotPos(t), d = Math.hypot(q.x - g.p.x, q.z - g.p.z); if (!best || d < bd) { best = t; bd = d; } }
    }
    this.aimed = best;
    this.text('target', best ? `${best.label || 'Look'} · ${Math.max(1, Math.round(bd))} m` + (best.slice !== undefined && best.slice !== g.st.slice ? ' · other slice' : '') : '');
    this.cls('target', 'see', best?.kind === 'see');
  }

  tiles(G) {
    if (G.round === this.round && this.cache.hinted === G.hinted) { [...$('answers').children].forEach((b, i) => b.classList.toggle('cur', i === G.sel)); return; }
    this.round = G.round; this.cache.hinted = G.hinted;
    this.text('quizwho', 'Wang tiles'); this.tint('quizwho', 'kar'); this.text('quiztext', 'Which tile fits the gap?');
    const C = [[0, 0], [100, 0], [100, 100], [0, 100]];
    const svg = (t, hollow) => `<svg viewBox="-6 -6 112 112" aria-hidden="true">${t.map((c, i) => {
      if (c < 0) return ''; const a = C[i], b = C[(i + 1) % 4], mx = (a[0] + b[0] + 50) / 3, my = (a[1] + b[1] + 50) / 3, dx = (b[0] - a[0]) / 100, dy = (b[1] - a[1]) / 100;
      const shape = hollow ? `<path d="M${a} L${b}" stroke="${TILE[c]}" stroke-width="10"/>` : `<path d="M50 50L${a}L${b}Z" fill="${TILE[c]}" stroke="#0a0d1c" stroke-width="3"/>`;
      const px = hollow ? (a[0] + b[0]) / 2 * 0.75 + 12.5 : mx * 1.1 - 5, py = hollow ? (a[1] + b[1]) / 2 * 0.75 + 12.5 : my * 1.1 - 5;
      return shape + Array.from({ length: c + 1 }, (_, j) => `<circle cx="${px + dx * (j - c / 2) * 11}" cy="${py + dy * (j - c / 2) * 11}" r="3.6" fill="${hollow ? TILE[c] : '#0a0d1c'}"/>`).join('');
    }).join('')}</svg>`;
    $('gap').innerHTML = svg(G.needs, true);
    const box = $('answers'); box.textContent = ''; this.order = [];
    G.opts.forEach((t, i) => {
      const b = document.createElement('button'); b.dataset.pick = i; b.className = 'tileopt'; b.setAttribute('aria-label', `Tile ${i + 1}`);
      b.innerHTML = `<kbd>${i + 1}</kbd>${svg(t)}`; if (G.out.has(i)) { b.classList.add('wrong'); b.disabled = true; }
      if (G.hinted === G.round && i === G.sel) b.classList.add('right');
      b.onclick = ev => { ev.stopPropagation(); this.onAnswer?.(i); }; box.append(b); this.order.push(i);
    });
  }

  meter(g, G, dt) {
    const c = this.mc, x = this.mx;
    if (!this.mw) { this.mw = c.clientWidth; this.mh = c.clientHeight; c.width = this.mw * this.s; c.height = this.mh * this.s; this.col = G.cfg.color || '#ffd890'; }
    const w = this.mw, h = this.mh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const bg = x.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, 'rgba(6,9,24,0)'); bg.addColorStop(0.15, 'rgba(6,9,24,.7)'); bg.addColorStop(0.85, 'rgba(6,9,24,.7)'); bg.addColorStop(1, 'rgba(6,9,24,0)');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 12px Outfit, sans-serif';
    const col = this.col, k = Math.min(1, h / 104), L = Math.min(40, w * 0.09), W = w - L * 2, X = v => L + clamp(v, 0, 1) * W, cy = h * 0.55, bh = 18 * k;
    const track = (y, hh = bh) => { x.fillStyle = 'rgba(255,255,255,.1)'; pill(x, L, y - hh / 2, W, hh, hh / 2); x.fill(); };
    const fill = (a, b, y, color, al = 1, hh = bh) => { if (b - a < 0.002) return; x.globalAlpha = al; x.fillStyle = color; pill(x, X(a), y - hh / 2, (b - a) * W, hh, hh / 2); x.fill(); x.globalAlpha = 1; };
    const label = (t, px, y = 14 * k, al = 'center') => { x.textAlign = al; x.fillStyle = '#d8dcf0'; x.fillText(t, px, y); };
    const dot = (v, y, color) => { x.fillStyle = color; x.beginPath(); x.arc(X(v), y, 8 * k, 0, 7); x.fill(); };
    if (G.kind === 'tune') {
      const [n1, n2] = G.cfg.names || ['', ''];
      label(n1.toUpperCase(), L, 14 * k, 'left'); label(n2.toUpperCase(), L + W, 14 * k, 'right');
      track(cy); fill(0, G.solved ? 1 : G.res, cy, col, 0.35 + G.res * 0.5);
      // a trembling trace that settles as the signal clears
      x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.globalAlpha = 0.7; x.beginPath();
      for (let i = 0; i <= 60; i++) { const u = i / 60; x.lineTo(X(u), cy + Math.sin(u * 30 + g.t * 12) * (1 - G.res) * bh * 0.4 * Math.sin(u * 3.14)); } x.stroke(); x.globalAlpha = 1;
      track(cy + 22 * k, 6); fill(0, G.lock, cy + 22 * k, '#fff', 1, 6);
      label(G.solved ? 'LOCKED' : G.inside ? 'HOLD' : G.res > 0.75 ? 'CLOSE' : 'SIGNAL', w / 2, cy + 38 * k);
    } else if (G.grip !== undefined) {
      const r = Math.hypot(G.b.x, G.b.y), span = G.half * 3, f = v => 0.5 + (v - G.R) / span / 2;
      label('INWARD', L, 14 * k, 'left'); label('OUTWARD', L + W, 14 * k, 'right');
      track(cy); fill(f(G.R - G.half), f(G.R + G.half), cy, col, G.inside ? 0.6 : 0.3);
      dot(f(r), cy, G.inside ? '#fff' : '#ff7088');
      if (G.warning) { x.fillStyle = '#ff7088'; x.font = '700 28px Outfit, sans-serif'; x.textAlign = 'center'; x.fillText(G.dir > 0 ? '»' : '«', clamp(X(f(r)) + G.dir * 30, 14, w - 14), cy - 2); }
      track(cy + 24 * k, 6); fill(0, G.progress, cy + 24 * k, col, 1, 6);
    } else {
      label('SPEED', L, 14 * k, 'left'); label('AIM', L + W, 14 * k, 'right');
      track(cy - 6 * k, 12); fill(0, G.pow, cy - 6 * k, col, 0.8, 12);
      track(cy + 18 * k, 6); dot(0.5 - G.aim / 2, cy + 18 * k, '#fff');
    }
  }

  // Marks only: no words are drawn over the world.
  draw(g) {
    const x = this.x, V = this.view, w = this.w, h = this.h, G = g.game; this.clear();
    if (g.talk || g.done || !w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineJoin = 'round';
    const star = (px, py, r, c, round) => { x.beginPath(); if (round) { x.arc(px, py, r * 0.7, 0, 7); x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,10,.6)'; x.stroke(); x.lineWidth = 2.5; x.strokeStyle = c; x.stroke(); return; } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.36 : r; x.lineTo(px + Math.sin(a) * q, py - Math.cos(a) * q); } x.closePath(); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,10,.6)'; x.stroke(); x.fillStyle = c; x.fill(); };
    const mark = (px0, py0, pz0, c, edge = true, r = 11, ring = false, round = false) => {
      const s = V.project(px0, py0, pz0); let px = s.x, py = s.y; const m = 34;
      if (s.behind || px < m || px > w - m || py < m || py > h - m) {
        if (!edge) return;
        let dx = px - w / 2, dy = py - h / 2; if (s.behind) { dx = -dx; dy = Math.abs(dy) + h * 0.3; }
        const k = Math.min((w / 2 - m) / (Math.abs(dx) || 1e-3), (h / 2 - m - 50) / (Math.abs(dy) || 1e-3)); px = w / 2 + dx * k; py = h / 2 + dy * k;
        const a = Math.atan2(dy, dx); // an arrow toward what lies off screen
        x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(r + 14, 0); x.lineTo(r + 4, -7); x.lineTo(r + 4, 7); x.closePath();
        x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,10,.6)'; x.stroke(); x.fillStyle = c; x.fill(); x.restore();
      }
      if (ring) { x.beginPath(); x.arc(px, py, r + 7, 0, 7); x.lineWidth = 1.5; x.strokeStyle = c; x.globalAlpha = 0.7; x.stroke(); x.globalAlpha = 1; }
      star(px, py, r, c, round);
    };
    const pulse = 1 + Math.sin(g.t * 4) * 0.12;
    if (g.explore) for (const sp of g.spots) {
      if (sp === g.near) continue;
      const q = g.spotPos(sp), see = sp.kind === 'see';
      const off = sp.slice !== undefined && sp.slice !== g.st.slice;
      mark(q.x, g.L.ground(q.x, q.z) + (q.id ? q.h + 0.4 : 1.3), q.z, sp.slice !== undefined ? SLICE[sp.slice] : see ? '#8cc8ff' : '#ffd27a', !see, (see ? 9 : 12) * pulse, sp === this.aimed, see || off);
    }
    if (G?.kind === 'fly' && G.next && g.phase === 'play') { const n = G.next, s = V.project(n.x, n.y, n.z); if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) mark(n.x, n.y, n.z, '#ffd27a'); }
    if (G?.kind === 'pursuit' && g.phase === 'play') {
      const t = G.target;
      for (const k of G.marks) { const s = V.project(k.x, 1, k.z), off = k.slice !== G.slice; if (k === t || off || s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) mark(k.x, 1, k.z, SLICE[k.slice], k === t, k === t ? 12 * pulse : 8, k === t, off); }
      if (t && t.slice < 0) mark(t.x, 3, t.z, '#ffd890', true, 15 * pulse, true);
    }
  }
}
