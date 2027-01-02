// Heads-up display, world markers, subtitles and the controls of each challenge.
import { T } from './tuning.js';
import { TINT, CAPTION, GIFTS, subtitle } from './cast.js';
import { nameOf } from './campaign.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
export const chapterName = c => `Chapter ${c.n}`;
// A rounded box, also where canvas roundRect is missing.
const pill = (x, a, b, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
const who = l => (l.w === 'think' ? 'Meg, thinking' : nameOf(l.w));

export function hintFor(g, dev, keys, prefs = {}) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad', G = g.game;
  const A = pad ? 'A' : `${k('act')} or the mouse`, move = t ? 'Left thumb' : pad ? 'Left stick' : `${k('up')} ${k('left')} ${k('down')} ${k('right')}`;
  switch (g.mode) {
    case 'walk': return t ? 'Left thumb to walk, drag on the right to look. Tap the prompt at each star.' : `${move} to walk, ${pad ? 'right stick' : 'drag'} to look. ${pad ? 'A' : `${k('act')} or E`} at each star.`;
    case 'hold': return prefs.toggleHold ? `${t ? 'Tap' : `Press ${A}`} to start and stop pushing. Keep the light in the band.` : `Hold ${t ? 'anywhere' : A} to push right, let go to drift left.`;
    case 'rhythm': return `${t ? 'Tap anywhere' : `Press ${A}`} as each note meets the ring.`;
    case 'quiz': return t ? '' : pad ? 'Choose with the D-pad and A.' : 'Click an answer or press 1, 2, 3.';
    case 'fly': return `${move} to steer. Hold ${t ? 'the button' : pad ? 'A' : k('act')} to ${G.cfg.breath !== undefined ? 'soar, and later to breathe' : 'soar'}.`;
    case 'arena': return `${move} to move. ${t ? 'Dash' : pad ? 'A' : k('act')} to dash through danger.`;
    case 'fold': return t ? 'Tap a tile to turn it.' : pad ? 'D-pad to choose, A to turn, B to undo, Y for a hint.' : `Click a tile to turn it, Shift-click to turn back. ${k('alt')} undoes, ${k('help')} hints.`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.mc = $('meter'); this.mx = this.mc.getContext('2d'); this.cache = {}; this.kick = 0;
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
    const up = !!this.upright, side = !!this.sided, high = !!this.short && !!this.staged, low = !!this.short && !!this.folding, compact = !!this.short || (up && this.w <= 700), key = `${up}${side}${high}${low}${compact}`;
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
    if (low) $('vitals').after($('foldbar')); else $('foldbox').append($('foldbar'));
    if (shelf) notes.before($('bark')); else if (high) $('top').prepend($('bark')); else dock.prepend($('bark'));
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g) {
    this.cache = {}; this.g = g; this.shown = 0; this.bannerT = this.hintT = this.judgeT = this.capT = this.wordT = 0; this.sided = this.staged = this.folding = false; this.arrange(); this.order = []; this.F = null; this.q = null; this.G = null; this.mw = 0;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'answers', 'grid', 'lives']) $(id).textContent = '';
    $('word').classList.remove('on'); this.cls('hud', 'big', this.big); this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700));
    const s = g.scene; document.body.dataset.mode = g.mode;
    this.text('chapter', `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title); this.text('goal', g.goal);
    for (const id of ['result', 'talk', 'prompt', 'stage', 'meterbox', 'quiz', 'fold', 'vitals', 'g2']) this.vis(id, false);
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
      case 'gift': if (GIFTS[e.n]) this.banner(...GIFTS[e.n], e.n === 'used' ? 1.6 : 3); break;
      case 'sfx': if (CAPTION[e.n] && this.prefs.captions) { this.text('caption', `[${CAPTION[e.n]}]`); this.capT = 2.2; } break;
      case 'nudge': this.hint('Follow the golden star to carry on.', 6); break;
      case 'gameStart': this.hint('', 0); this.banner(e.retry ? 'Once more' : '', e.def.title, e.retry ? '' : e.def.tip, e.retry ? 0.8 : T.introS + 1.4); break;
      case 'go': if (this.bannerT > 0.5) this.bannerT = g.game?.kind === 'quiz' || g.game?.kind === 'fold' ? 0.01 : 0.5; break;
      case 'note': this.kick = 1; this.judge((e.perfect ? 'Perfect' : 'Good') + (e.streak > 3 ? ` ×${e.streak}` : '')); break;
      case 'miss': this.judge(e.why, true); break;
      case 'tap': this.kick = 0.4; break;
      case 'steady': if (e.perfect && e.streak % 3 === 0) this.judge('Steady'); break;
      case 'shove': this.judge('Hold fast!', true); break;
      case 'gate': if (e.perfect) this.feed('True flight'); else if (e.streak > 2) this.feed(`${e.streak} rings in a row`); break;
      case 'thin': this.banner('', 'The air grows thin', 'Hold to breathe through your flower', 2.6); break;
      case 'pick': if (e.k.word) this.word(e.k.word); break;
      case 'right': $('answers').querySelector('[data-pick="0"]')?.classList.add('right'); break;
      case 'wrong': { const b = $('answers').querySelector(`[data-pick="${e.i}"]`); if (b) { b.classList.add('wrong'); b.disabled = true; } break; }
      case 'won': this.judge(''); this.hint('', 0); if (!e.def.cfg.nova && !e.def.cfg.love) this.feed('Well done'); break;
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
    if (g.explore) {
      const req = g.explore.spots.filter(s => s.kind !== 'see'), sec = g.explore.spots.filter(s => s.kind === 'see');
      count = `${req.filter(s => s.done).length} of ${req.length}` + (sec.length ? ` · ${sec.filter(s => s.done).length}/${sec.length} discoveries` : '');
    } else if (G) {
      if (G.kind === 'fly') { count = `${G.got} of ${G.gates.length} rings`; if (live && G.thin && G.air < 0.4) warn = 'Breathe!'; }
      if (G.kind === 'arena') { count = `${G.got} of ${G.count} gathered`; if (live && G.waves.some(w => w.t < 0)) warn = 'A wave is coming. Dash through it!'; }
      if (G.kind === 'rhythm') count = G.t < G.lead ? 'Get ready' : `${Math.floor(G.got)} of ${G.notes.length}`;
      if (G.kind === 'quiz') count = `Question ${Math.min(G.k + 1, G.def.asks.length)} of ${G.def.asks.length}`;
      if (G.kind === 'fold') count = `${G.theme === 'atoms' ? 'Lattice' : 'Fold'} ${Math.min(G.lv + 1, G.levels)} of ${G.levels}`;
      if (G.kind === 'hold') { count = `${Math.round(G.progress * 100)}%`; if (live && G.grip < 0.35) warn = 'Slipping away'; }
    }
    this.text('goalcount', count);
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn); this.cls('hud', 'alert', !!warn || this.wordT > 0);

    const lives = G && G.maxLives && !G.soft, air = G?.kind === 'fly' && G.thin;
    this.vis('vitals', !!(lives || air)); this.vis('g2', !!air);
    if (air) { this.text('g2label', 'Breath'); this.bar('g2bar', G.air); this.cls('g2', 'low', G.air < 0.35); }
    const lk = lives ? `${G.lives}/${G.maxLives}` : '';
    if (this.cache.lk !== lk) { this.cache.lk = lk; $('lives').replaceChildren(...(lives ? Array.from({ length: G.maxLives }, (_, i) => { const e = document.createElement('i'); e.textContent = '✦'; if (i >= G.lives) e.className = 'off'; return e; }) : [])); }

    const near = g.near && !g.talk && !g.done;
    this.vis('prompt', !!near);
    if (near) { this.text('prompttext', g.near.label || 'Look'); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[1] || this.prefs.keys.act[0])); }

    const kind = live || (G && g.phase === 'outro' && G.kind === 'fold') ? G.kind : '';
    if (G !== this.G) { this.G = G; this.F = this.q = null; this.mw = 0; }
    const stage = kind === 'hold' || kind === 'rhythm', quiz = kind === 'quiz' && !!G.q;
    this.sided = quiz || kind === 'fold'; this.staged = stage; this.folding = kind === 'fold'; this.cls('hud', 'sided', this.sided); this.arrange();
    this.vis('stage', stage); this.vis('meterbox', stage); this.vis('quiz', quiz); this.vis('fold', kind === 'fold');
    this.aim(g, near);
    if (kind === 'hold' || kind === 'rhythm') this.meter(g, G, dt);
    else if (kind === 'quiz' && G.q) this.quiz(G);
    else if (kind === 'fold') this.fold(G);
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
    this.text('target', best ? `${best.label || 'Look'} · ${Math.max(1, Math.round(bd))} m` : '');
    this.cls('target', 'see', best?.kind === 'see');
  }

  quiz(G) {
    const q = G.q;
    if (q !== this.q) {
      this.q = q; this.text('quizwho', who(q.line) || 'A question'); this.tint('quizwho', q.line.w); this.text('quiztext', subtitle(q.line));
      this.options('answers', q.order.map(i => [q.line.a[i], i]), i => this.onAnswer?.(i));
      this.cls('quiz', 'it', G.cfg.theme === 'it'); this.vis('quiztime', !!G.limit && !G.soft);
    }
    if (G.limit) this.bar('quizbar', q.left / q.total);
  }

  fold(G) {
    const F = G.F, grid = $('grid');
    if (F !== this.F) {
      this.F = F; grid.style.setProperty('--n', F.n); this.cls('fold', 'atoms', G.theme === 'atoms');
      $('foldin').style.setProperty('--y', (F.y0 + 0.5) / F.n); $('foldout').style.setProperty('--y', (F.y1 + 0.5) / F.n);
      grid.replaceChildren(...F.tiles.map((t, k) => {
        const b = document.createElement('button'); b.className = 'tile'; b.dataset.tile = k; b.setAttribute('aria-label', `Tile ${t.y + 1}, ${t.x + 1}`);
        t.base = t.rot - (t.spin || 0);
        b.innerHTML = `<svg viewBox="0 0 100 100"><path d="${t.sides[1] === 2 ? 'M50 0V100' : 'M50 0Q50 50 100 50'}"/></svg>`;
        b.onclick = e => this.onTile?.(k, e.shiftKey);
        return b;
      }));
    }
    this.cls('fold', 'solved', G.solved);
    F.tiles.forEach((t, k) => {
      const b = grid.children[k], r = (t.base + (t.spin || 0)) * 90;
      if (b._r !== r) { b._r = r; b.firstChild.style.transform = `rotate(${r}deg)`; }
      b.classList.toggle('lit', G.lit.has(k)); b.classList.toggle('cur', G.cur === k);
    });
    $('undo').disabled = !G.undo.length || G.solved;
  }

  meter(g, G, dt) {
    const c = this.mc, x = this.mx;
    if (!this.mw) {
      this.mw = c.clientWidth; this.mh = c.clientHeight; c.width = this.mw * this.s; c.height = this.mh * this.s;
      this.col = G.cfg.color || (G.off ? '#8ac8ff' : G.cfg.thaw ? '#ffb0a0' : '#ffd890');
      $('stage').style.setProperty('--c', this.col); this.text('stagelabel', G.cfg.label || (G.kind === 'hold' ? 'Hold' : 'Tap'));
    }
    const w = this.mw, h = this.mh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const bg = x.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, 'rgba(6,9,24,0)'); bg.addColorStop(0.15, 'rgba(6,9,24,.7)'); bg.addColorStop(0.85, 'rgba(6,9,24,.7)'); bg.addColorStop(1, 'rgba(6,9,24,0)');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const col = this.col, k = Math.min(1, h / 104), quiet = !this.cache.judge;
    const glow = (px, py, r, color, a = 1) => { const gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = a; x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; };
    const caption = (t, px) => { if (!quiet || !t) return; x.font = '700 12px Karla, sans-serif'; x.fillStyle = '#d8dcf0'; x.fillText(t, px, 13 * k); };
    if (G.kind === 'hold') {
      const cy = h * 0.5, L = Math.min(40, w * 0.09), W = w - L * 2, X = v => L + v * W, bh = 24 * k;
      x.fillStyle = 'rgba(255,255,255,.1)'; pill(x, L, cy - bh / 2, W, bh, bh / 2); x.fill();
      const a = X(G.c - G.half), b = X(G.c + G.half);
      x.globalAlpha = G.inside ? 0.55 : 0.3; x.fillStyle = col; pill(x, a, cy - bh / 2, b - a, bh, 10); x.fill();
      x.globalAlpha = 0.5; const core = (b - a) * T.holdPerfectFrac; x.fillStyle = '#fff'; x.fillRect((a + b - core) / 2, cy - 2, core, 4); x.globalAlpha = 1;
      x.strokeStyle = col; x.lineWidth = 2; pill(x, a, cy - bh / 2, b - a, bh, 10); x.stroke();
      const nx = X(G.v), nc = G.inside ? '#fff6dc' : '#ff7088';
      glow(nx, cy, 30 * k, G.inside ? col : '#ff4060', 0.8);
      x.fillStyle = nc; x.beginPath(); x.arc(nx, cy, 9.5 * k, 0, 7); x.fill();
      if (G.warn) { x.fillStyle = '#ff7088'; x.font = '700 28px Karla, sans-serif'; x.globalAlpha = 0.6 + 0.4 * Math.sin(g.t * 30); x.fillText(G.dir > 0 ? '»' : '«', clamp(nx + G.dir * 30, 14, w - 14), cy - 2); x.globalAlpha = 1; }
      caption(G.started ? (G.cfg.label || 'Hold').toUpperCase() : 'HOLD TO BEGIN', w / 2);
      const y2 = cy + 26 * k;
      x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(L, y2, W, 5); x.fillStyle = col; x.fillRect(L, y2, W * G.progress, 5);
      x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(L, y2 + 10, W, 3); x.fillStyle = G.grip < 0.4 ? '#ff6078' : '#9fe8c8'; x.fillRect(L, y2 + 10, W * G.grip, 3);
      return;
    }
    // rhythm: notes travel in from the right
    const cy = h * 0.6, R = 21 * k, hit = Math.max(w * 0.2, 44), span = G.beat * (w < 340 ? 2.4 : 3.2), pps = (w - hit) / span;
    this.kick = Math.max(0, this.kick - dt * 5);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, cy - 1, w, 2);
    if (G.off) {
      const first = Math.floor(G.t / G.beat);
      for (let i = first; i < first + 5; i++) { const px = hit + (i * G.beat - G.t) * pps; if (px < hit - 30) continue; glow(px, cy, 28 * k, '#ff2040', 0.6); x.fillStyle = '#ff4060'; x.fillRect(px - 2, cy - R, 4, R * 2); }
    }
    glow(hit, cy, 40 * k + this.kick * 20, col, 0.25 + this.kick * 0.5 + (G.off ? 0 : G.pulse * 0.2));
    x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.arc(hit, cy, R + this.kick * 6 + (G.off ? 0 : G.pulse * 3), 0, 7); x.stroke();
    for (const n of G.notes) {
      const d = n.t - G.t; if (d > span || n.st > 0 || d < -0.5) continue;
      const px = hit + d * pps;
      x.globalAlpha = n.st < 0 ? 0.25 : clamp((span - d) * 2.5, 0, 1);
      x.fillStyle = col; x.beginPath(); x.arc(px, cy, 13 * k, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(px, cy, 5.5 * k, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    if (G.t < G.lead - G.beat * 0.5) { x.font = '700 20px Karla, sans-serif'; x.fillStyle = '#fff'; x.fillText(String(Math.ceil((G.lead - G.t) / G.beat)), hit, cy + 1); }
    caption((G.cfg.label || '').toUpperCase(), w / 2);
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
      mark(q.x, g.L.ground(q.x, q.z) + (q.id ? q.h + 0.4 : 1.2), q.z, see ? '#8cc8ff' : '#ffd27a', !see, (see ? 9 : 12) * pulse, sp === this.aimed, see);
    }
    if (G?.kind === 'fly' && G.next && g.phase === 'play') { const n = G.next, s = V.project(n.x, n.y, n.z); if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) mark(n.x, n.y, n.z, '#ffd27a'); }
    if (G?.kind === 'arena' && g.phase === 'play') for (const k of G.picks) { const s = V.project(k.x, g.p.y + 1, k.z); if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) mark(k.x, g.p.y + 1, k.z, '#ffd27a'); }
  }
}
