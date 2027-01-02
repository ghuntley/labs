// Heads-up display, world markers, subtitles and the controls of each challenge.
import { T } from './tuning.js';
import { TINT, CAPTION, INNER, isRadio, subtitle } from './cast.js';
import { ORDERS } from './battle.js';
import { ABIL } from './fleet.js';
import { nameOf } from './campaign.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
export const chapterName = c => (c.n ? `Chapter ${c.n}` : c.title);
// A rounded box, also where canvas roundRect is missing.
const pill = (x, a, b, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
const who = l => (INNER.has(l.w) ? `${nameOf(l.w)}, thinking` : isRadio(l.w) && l.w !== 'radio' ? `${nameOf(l.w)} · comms` : nameOf(l.w));
const hex = c => '#' + c.toString(16).padStart(6, '0');
const CD = { doctor: T.doctorCdS, focus: T.focusCdS, scatter: T.scatterCdS, trap: T.trapCdS, boost: 4 };
const PAD = ['X', 'Y', 'RB', 'LT'], DPAD = ['↑', '→', '↓', '←'];
const FONT = 'Barlow, sans-serif';

export function hintFor(g, dev, keys, prefs = {}) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad', G = g.game;
  const A = pad ? 'A' : `${k('act')} or the mouse`, move = t ? 'Left thumb' : pad ? 'Left stick' : `${k('up')} ${k('left')} ${k('down')} ${k('right')}`;
  switch (g.mode) {
    case 'walk': return t ? 'Left thumb to walk, drag on the right to look. Tap the prompt at each marker.' : `${move} to walk, ${pad ? 'right stick' : 'drag'} to look. ${pad ? 'A' : `${k('act')} or E`} at each marker.`;
    case 'hold': return prefs.toggleHold ? `${t ? 'Tap' : `Press ${A}`} to start and stop pushing. Keep the light in the band.` : `Hold ${t ? 'anywhere' : A} to push right, let go to drift left.`;
    case 'rhythm': return `${t ? 'Tap anywhere' : `Press ${A}`} as each note meets the ring.`;
    case 'quiz': return t ? '' : pad ? 'Choose with the D-pad and A.' : 'Click an answer or press 1, 2, 3.';
    case 'fly': return `${move} to steer. Hold ${t ? 'the button' : pad ? 'A' : k('act')} to speed up.`;
    case 'battle': {
      const kit = G.kit, fire = G.armed, go = !G.M.anchor, o = [];
      if (t) {
        if (go) o.push('Left thumb to move, drag right to aim. Launch to push off.'); else o.push('Drag on the right to aim.');
        if (fire) o.push(prefs.autoFire !== false ? 'Aim at a target to fire.' : 'Hold Fire to shoot.');
        if (kit.has('shield')) o.push('Shield blocks fire from the front.');
        if (kit.has('orders')) o.push('Tap an order to direct your toons.');
      } else if (pad) {
        o.push(go ? 'Left stick to move, right stick to aim, A to launch, LB and RB to sink and rise.' : 'Right stick to aim.');
        if (fire) o.push('RT fires.');
        if (kit.has('shield')) o.push(kit.has('spin') ? 'X shields, B spins.' : 'X shields.');
        if (kit.has('orders')) o.push('D-pad gives orders.');
      } else {
        o.push(prefs.dragAim ? 'Drag to aim.' : 'Click to capture the mouse and aim.');
        if (go) o.push(`${move} to move, ${k('launch')} to launch, ${k('rise')} and ${k('sink')} to rise and sink.`);
        if (fire) o.push(`Hold click or ${k('fire')} to fire.`);
        if (kit.has('shield')) o.push(`${k('shield')} shields${kit.has('spin') ? `, ${k('spin')} spins` : ''}.`);
        if (kit.has('orders')) o.push('1 to 4 give orders.');
      }
      return o.join(' ');
    }
    case 'fleet': {
      const tap = t ? 'Tap' : pad ? 'Press A on' : 'Click';
      if (G.mode === 'pilot') return G.M.trap ? `${move} to steer. ${t ? 'Tap the button' : pad ? 'X' : k('act')} lays a trap behind you.` : `${move} to fly. ${t ? 'Your fighter fires by itself. Boost' : pad ? 'Hold RT to fire. X' : `Hold ${k('act')} to fire. ${k('sprint')}`} boosts.`;
      if (G.mode === 'find') return `${tap} the ship the swarm turns around.`;
      if (G.mode === 'final') return `${tap} the marker to advance, then use each command as it appears.`;
      return `${tap} an enemy to attack or open space to move. ${t ? 'Choose one squadron below.' : pad ? 'LB picks a squadron, X Y RB give commands.' : `1 to 4 pick a squadron, ${k('ab1')} ${k('ab2')} ${k('ab3')} give commands.`}`;
    }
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
  tint(id, w) { $(id).style.setProperty('--c', TINT[w] || '#ffb060'); }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.mw = 0;
    this.big = w >= 1600 && h >= 900; this.cls('hud', 'big', this.big);
    this.upright = h >= w || (w <= 700 && h > 520); this.short = !this.upright && h <= 520;
    this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700)); this.arrange(); }
  // Everything lives against an edge. Which edge depends on the shape of the screen and on what is being played.
  arrange() {
    const up = !!this.upright, side = !!this.sided, high = !!this.short && !!(this.staged || this.fighting || this.commanding), low = !!this.short && !!this.folding, compact = !!this.short || (up && this.w <= 700), shelf = up && (side || !!this.fighting), key = `${up}${side}${high}${low}${compact}${shelf}`;
    if (key === this.arranged) return; this.arranged = key;
    const left = $('left'), dock = $('dock'), tr = $('tr'), notes = $('notes'); this.cls('hud', 'shelf', shelf);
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
    this.cache = {}; this.g = g; this.shown = 0; this.bannerT = this.hintT = this.judgeT = this.capT = this.wordT = 0; this.sided = this.staged = this.folding = this.fighting = this.commanding = false; this.barKey = ''; this.lag = 1; this.lagT = 0; this.arrange(); this.order = []; this.F = null; this.q = null; this.G = null; this.mw = 0;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'answers', 'grid', 'lives', 'squads', 'abils']) $(id).textContent = '';
    $('word').classList.remove('on'); this.cls('hud', 'big', this.big); this.cls('hud', 'upright', this.upright); this.cls('hud', 'compact', this.short || (this.upright && this.w <= 700));
    const s = g.scene; document.body.dataset.mode = g.mode;
    this.text('chapter', s.match ? chapterName(s.ch) : `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}`); this.vis('journalbtn', !s.match); this.text('scenename', s.title); this.text('goal', g.goal);
    for (const id of ['result', 'talk', 'prompt', 'stage', 'meterbox', 'quiz', 'fold', 'vitals', 'g1', 'g2', 'cmdbar', 'charges']) this.vis(id, false);
    for (const c of ['over', 'talking', 'sided', 'fighting', 'command']) this.cls('hud', c, false);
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
      case 'cue': if (e.line) { this.text('barkwho', who(e.line)); this.text('barktext', subtitle(e.line)); this.tint('barkwho', e.line.w); this.cls('bark', 'narr', e.line.w === 'n'); this.cls('bark', 'inner', INNER.has(e.line.w)); this.cls('bark', 'radio', isRadio(e.line.w)); } this.cls('bark', 'on', !!e.line); break;
      case 'line': this.line(g, e.line); break;
      case 'choice': this.ask(g, e.ask); break;
      case 'hush': case 'talkEnd': case 'skipped': this.vis('talk', false); this.cls('hud', 'talking', false); this.data('asking', 0); break;
      case 'sfx': if (CAPTION[e.n] && this.prefs.captions) { this.text('caption', `[${CAPTION[e.n]}]`); this.capT = 2.2; } break;
      case 'nudge': this.hint('Follow the orange marker to carry on.', 6); break;
      case 'gameStart': this.hint('', 0); this.banner(e.retry ? 'Once more' : '', e.def.title, e.retry ? '' : e.def.tip, e.retry ? 0.8 : T.introS + 1.4); break;
      case 'go': if (this.bannerT > 0.5) this.bannerT = g.game?.kind === 'quiz' || g.game?.kind === 'fold' ? 0.01 : (g.game?.kind === 'battle' || g.game?.kind === 'fleet') && (this.short || this.upright) ? 0.01 : 0.5; break;
      case 'note': this.kick = 1; this.judge((e.perfect ? 'Perfect' : 'Good') + (e.streak > 3 ? ` ×${e.streak}` : '')); break;
      case 'miss': if (g.game?.kind === 'fleet') this.feed(e.why); else this.judge(e.why, true); break;
      case 'tap': this.kick = 0.4; break;
      case 'steady': if (e.perfect && e.streak % 3 === 0) this.judge('Steady'); break;
      case 'shove': this.judge('Hold fast!', true); break;
      case 'gate': if (e.perfect) this.feed('True flight'); else if (e.streak > 2) this.feed(`${e.streak} rings in a row`); break;
      case 'order': if (g.game?.kind === 'battle') this.feed(`Toons: ${ORDERS[e.i]}`); break;
      case 'froze': if (e.mine && g.game?.goal === 'match') this.feed('Enemy frozen'); else if (e.ally && g.game?.goal === 'match' && e.u.name) this.feed(`${e.u.name} was frozen`); break;
      case 'foeThaw': if (g.t - (this.thawT || -9) > 6) { this.thawT = g.t; this.feed('An enemy has thawed'); } break;
      case 'wave': if (!e.quiet && (e.n > 1 || g.game?.M.endless)) this.feed(`Wave ${e.n} incoming`); break;
      case 'wiped': this.feed(`${e.q.L.name}'s squadron is lost`); break;
      case 'ability': this.feed(ABIL[e.a]); break;
      case 'mine': if (g.t - (this.mineT || -9) > 8) { this.mineT = g.t; this.feed('Mine detected'); } break;
      case 'select': { const q = g.game?.squads[e.i]; if (q?.L.note) this.hint(`${q.L.name}: ${q.L.note}`, 3); break; }
      case 'pick': if (e.k.word) this.word(e.k.word); break;
      case 'right': $('answers').querySelector('[data-pick="0"]')?.classList.add('right'); break;
      case 'wrong': { const b = $('answers').querySelector(`[data-pick="${e.i}"]`); if (b) { b.classList.add('wrong'); b.disabled = true; } break; }
      case 'won': this.judge(''); this.hint('', 0); if (!g.scene.match && e.def.cfg.m !== 'final') this.feed(e.def.engine === 'battle' || e.def.engine === 'fleet' ? 'Victory' : 'Well done'); break;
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
    this.cls('talktext', 'narr', l.w === 'n'); this.cls('talktext', 'inner', INNER.has(l.w)); this.cls('talk', 'radio', isRadio(l.w));
    const hide = !this.prefs.subs && this.voiced?.(l); this.cls('talktext', 'quiet', hide); this.vis('talkwho', !hide);
    const p = $('talktext'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
    $('choices').textContent = ''; this.order = [];
    this.vis('talkbar', true); this.data('line', g.talk.n); this.data('asking', 0);
  }
  ask(g, a) {
    if (g.talk?.ask !== a) return;
    this.vis('talk', true); this.cls('hud', 'talking', true); this.vis('talkwho', true);
    this.text('talkwho', 'Choose'); this.tint('talkwho', ''); this.text('talktext', a.ask);
    for (const c of ['narr', 'inner', 'quiet']) this.cls('talktext', c, false); this.cls('talk', 'radio', false);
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
      if (G.kind === 'battle' || G.kind === 'fleet') { count = G.status; if (live) warn = G.warning; }
      if (G.kind === 'fly') count = `${G.got} of ${G.gates.length} rings`;
      if (G.kind === 'arena') { count = `${G.got} of ${G.count} gathered`; if (live && G.waves.some(w => w.t < 0)) warn = 'A wave is coming. Dash through it!'; }
      if (G.kind === 'rhythm') count = G.t < G.lead ? 'Get ready' : `${Math.floor(G.got)} of ${G.notes.length}`;
      if (G.kind === 'quiz') count = `Question ${Math.min(G.k + 1, G.def.asks.length)} of ${G.def.asks.length}`;
      if (G.kind === 'fold') count = `Route ${Math.min(G.lv + 1, G.levels)} of ${G.levels}`;
      if (G.kind === 'hold') { count = `${Math.round(G.progress * 100)}%`; if (live && G.grip < 0.35) warn = 'Slipping away'; }
    }
    this.text('goalcount', count);
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn); this.cls('hud', 'alert', !!warn || this.wordT > 0);

    const lives = G && G.maxLives && !G.soft;
    let a = null, b = null, charges = -1;
    if (G?.kind === 'battle') {
      if (G.maxLives || G.goal === 'match') a = ['Suit', 1 - G.me.hp];
      if (G.armed) b = ['Beam', 1 - G.heat, G.hot];
      if (!G.M.anchor) charges = G.charges;
    } else if (G?.kind === 'fleet') {
      if (G.mode === 'pilot' && G.M.fuel) b = ['Fuel', G.fuel, G.fuel < 0.25];
      else if (G.fleet0 && G.mode === 'command') a = ['Fleet', G.strength / G.fleet0];
    }
    this.vis('vitals', !!(lives || a || b || charges >= 0)); this.vis('g1', !!a); this.vis('g2', !!b); this.vis('charges', charges >= 0);
    if (a) {
      // the lost part lingers a moment before it drains
      if (a[1] >= this.lag || G !== this.G) { this.lag = a[1]; this.lagT = 0; } else if ((this.lagT += dt) > 0.4) this.lag = Math.max(a[1], this.lag - dt * 1.5);
      this.text('g1label', a[0]); this.bar('g1bar', a[1]); this.bar('g1lag', this.lag); this.cls('g1', 'low', a[1] < 0.4);
    }
    if (b) { this.text('g2label', b[0]); this.bar('g2bar', b[1]); this.cls('g2', 'low', b[2]); }
    if (charges >= 0) this.text('charges', `Launch ${'▮'.repeat(charges)}${'▯'.repeat(Math.max(0, T.launchCharges - charges))}${G.nearT === 0 ? ' · free push' : ''}`);
    const lk = lives ? `${G.lives}/${G.maxLives}` : '';
    if (this.cache.lk !== lk) { this.cache.lk = lk; $('lives').replaceChildren(...(lives ? Array.from({ length: G.maxLives }, (_, i) => { const e = document.createElement('i'); e.textContent = '◆'; if (i >= G.lives) e.className = 'off'; return e; }) : [])); }

    const near = g.near && !g.talk && !g.done;
    this.vis('prompt', !!near);
    if (near) { this.text('prompttext', g.near.label || 'Look'); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[1] || this.prefs.keys.act[0])); }

    const kind = live || (G && g.phase === 'outro' && G.kind === 'fold') ? G.kind : '';
    if (G !== this.G) { this.G = G; this.F = this.q = null; this.mw = 0; this.barKey = ''; this.thawT = this.mineT = -9; }
    const stage = kind === 'hold' || kind === 'rhythm', quiz = kind === 'quiz' && !!G.q;
    this.sided = quiz || kind === 'fold'; this.staged = stage; this.folding = kind === 'fold'; this.fighting = kind === 'battle' || (kind === 'fleet' && G.mode === 'pilot'); this.cls('hud', 'fighting', this.fighting); this.commanding = kind === 'fleet' && G.mode !== 'pilot'; this.cls('hud', 'command', this.commanding); this.cls('hud', 'sided', this.sided); this.arrange();
    this.commands(G, kind, dev);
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
    let label = best ? `${best.label || 'Look'} · ${Math.max(1, Math.round(bd))} m` : '';
    const G = g.game;
    if (G?.kind === 'battle' && g.phase === 'play') {
      const m = G.mark, l = G.lock;
      if (l && !l.gone) label = `${l.ball ? 'Target' : l.name || 'Locked'} · ${Math.round(l.hp * 100)}%`;
      else if (m) label = `${G.ring ? (G.ring.door ? 'Door' : 'Waypoint') : G.goal === 'rush' && !G.stage ? 'Formation' : 'Enemy gate'} · ${Math.round(Math.hypot(m.x - G.me.x, m.y - G.me.y, m.z - G.me.z))} m`;
    } else if (G?.kind === 'fleet' && G.arming) { const n = G.chainFrom(G.cursor.x, G.cursor.z).length; label = n ? `Chain of ${n}` : ''; }
    this.text('target', label);
    this.cls('target', 'see', best?.kind === 'see');
  }

  // Orders for the toons, or squadrons and commands for the fleet.
  commands(G, kind, dev) {
    const battle = kind === 'battle' && G.kit.has('orders'), fleet = kind === 'fleet' && (G.squads.length > 0 || G.abil.length > 0) && !(G.mode === 'pilot' && dev === 'touch');
    this.vis('cmdbar', battle || fleet);
    if (!battle && !fleet) return;
    const key = a => (dev === 'keys' ? keyName(this.prefs.keys[a][0]) : '');
    const mk = (label, k, color, f) => {
      const b = document.createElement('button'); b.type = 'button';
      if (k) { const e = document.createElement('kbd'); e.textContent = k; b.append(e); }
      const s = document.createElement('span'); s.textContent = label; b.append(s);
      const n = document.createElement('em'); b.append(n);
      if (color) b.style.setProperty('--c', color);
      b.onclick = e => { e.stopPropagation(); b.blur(); f(); };
      return b;
    };
    const sig = battle ? `b${dev}` : `f${dev}${G.abil.join()}${G.squads.map(q => q.who + (G.mineQ(q) ? 1 : 0)).join()}`;
    if (sig !== this.barKey) {
      this.barKey = sig;
      const sq = $('squads'), ab = $('abils');
      if (battle) {
        sq.replaceChildren(...ORDERS.map((o, i) => { const b = mk(o, dev === 'keys' ? String(i + 1) : dev === 'pad' ? DPAD[i] : '', '', () => this.onOrder?.(i)); b.dataset.order = i; if (i === 3 && G.M.noGate) b.hidden = true; return b; }));
        ab.replaceChildren();
      } else {
        const list = G.mode === 'command' ? G.squads : [];
        const mine = list.filter(q => G.mineQ(q));
        sq.replaceChildren(...(mine.length > 1 ? [mk('All', dev === 'keys' ? '0' : '', '', () => this.onCmd?.({ k: 'sel', i: -1 }))] : []),
          ...list.map(q => { const b = mk(q.pilot || q.L.name, G.mineQ(q) && dev === 'keys' ? String(q.i + 1) : '', hex(q.L.color), () => this.onCmd?.({ k: 'sel', i: q.i })); b.dataset.squad = q.i; return b; }));
        if (mine.length > 1) sq.firstElementChild.dataset.squad = -1;
        ab.replaceChildren(...G.abil.map((a, i) => {
          const k = G.mode === 'pilot' ? (dev === 'keys' ? key(a === 'trap' ? 'act' : 'sprint') : dev === 'pad' ? 'X' : '') : dev === 'pad' ? PAD[i] : key('ab' + (i + 1));
          const b = mk(ABIL[a], k, '', () => this.onCmd?.({ k: 'abil', i: a })); b.dataset.abil = a;
          if (G.mode === 'final' || a === 'relief') b.classList.add('urgent');
          return b;
        }));
      }
    }
    if (battle) { for (const b of $('squads').children) { const on = +b.dataset.order === G.order; if (b._on !== on) { b._on = on; b.setAttribute('aria-pressed', String(on)); } } return; }
    for (const b of $('squads').children) {
      const i = +b.dataset.squad, q = G.squads[i], on = G.sel === i, n = q ? q.ships.length : '', off = !!q && (!n || !G.mineQ(q));
      if (b._on !== on) { b._on = on; b.setAttribute('aria-pressed', String(on)); }
      if (b._n !== n) { b._n = n; b.lastChild.textContent = n; }
      if (b.disabled !== off) b.disabled = off;
      b.classList.toggle('down', !!q?.down);
    }
    for (const b of $('abils').children) {
      const a = b.dataset.abil, cd = G.cd[a] || 0, v = Math.round(clamp(cd / (CD[a] || 1), 0, 1) * 50) / 50, on = a === 'doctor' && G.arming;
      if (b._v !== v) { b._v = v; b.style.setProperty('--cd', v); b.classList.toggle('cool', v > 0); b.lastChild.textContent = v > 0 ? Math.ceil(cd) : ''; }
      if (b._on !== on) { b._on = on; b.setAttribute('aria-pressed', String(on)); }
    }
  }

  quiz(G) {
    const q = G.q;
    if (q !== this.q) {
      this.q = q; this.text('quizwho', who(q.line) || 'A question'); this.tint('quizwho', q.line.w); this.text('quiztext', subtitle(q.line));
      this.options('answers', q.order.map(i => [q.line.a[i], i]), i => this.onAnswer?.(i));
      this.cls('quiz', 'it', G.cfg.theme === 'val'); this.vis('quiztime', !!G.limit && !G.soft);
    }
    if (G.limit) this.bar('quizbar', q.left / q.total);
  }

  fold(G) {
    const F = G.F, grid = $('grid');
    if (F !== this.F) {
      this.F = F; grid.style.setProperty('--n', F.n); 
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
      this.col = G.cfg.color || (G.cfg.fight ? '#ff9060' : '#ffd890');
      $('stage').style.setProperty('--c', this.col); this.text('stagelabel', G.cfg.label || (G.kind === 'hold' ? 'Hold' : 'Tap'));
    }
    const w = this.mw, h = this.mh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const bg = x.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, 'rgba(6,9,24,0)'); bg.addColorStop(0.15, 'rgba(6,9,24,.7)'); bg.addColorStop(0.85, 'rgba(6,9,24,.7)'); bg.addColorStop(1, 'rgba(6,9,24,0)');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const col = this.col, k = Math.min(1, h / 104), quiet = !this.cache.judge;
    const glow = (px, py, r, color, a = 1) => { const gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = a; x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; };
    const caption = (t, px) => { if (!quiet || !t) return; x.font = `700 12px ${FONT}`; x.fillStyle = '#d8dcf0'; x.fillText(t, px, 13 * k); };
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
      if (G.warn) { x.fillStyle = '#ff7088'; x.font = `700 28px ${FONT}`; x.globalAlpha = 0.6 + 0.4 * Math.sin(g.t * 30); x.fillText(G.dir > 0 ? '»' : '«', clamp(nx + G.dir * 30, 14, w - 14), cy - 2); x.globalAlpha = 1; }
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
    if (G.t < G.lead - G.beat * 0.5) { x.font = `700 20px ${FONT}`; x.fillStyle = '#fff'; x.fillText(String(Math.ceil((G.lead - G.t) / G.beat)), hit, cy + 1); }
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
    if (G?.kind === 'battle' && g.phase === 'play') this.reticle(g, G, mark);
    if (G?.kind === 'fleet' && g.phase === 'play') {
      if (G.mode === 'pilot') for (const s of G.ships) if (s.side) { const q = V.project(s.x, 0, s.z); if (q.behind || q.x < 0 || q.x > w || q.y < 0 || q.y > h) mark(s.x, 0, s.z, '#ff6a5a', true, 7); }
      if (G.mode === 'pilot') for (const c of G.cells) mark(c.x, 4, c.z, '#ffd27a', true, 8);
      for (const b of G.beacons) if (!b.done) mark(b.x, 0, b.z, '#ffd27a', true, 6);
      if (G.mode === 'command') for (const E of G.groups) { const q = V.project(E.x, 0, E.z); if (q.behind || q.x < 0 || q.x > w || q.y < 0 || q.y > h) mark(E.x, 0, E.z, '#ff6a5a', true, 7); }
    }
    if (G?.kind === 'arena' && g.phase === 'play') for (const k of G.picks) { const s = V.project(k.x, g.p.y + 1, k.z); if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) mark(k.x, g.p.y + 1, k.z, '#ffd27a'); }
  }

  // Crosshair, lock and the direction of incoming fire.
  reticle(g, G, mark) {
    const x = this.x, V = this.view, w = this.w, h = this.h, me = G.me, cx = w / 2, cy = h / 2;
    const m = G.mark;
    if (m) mark(m.x, m.y, m.z, G.ring?.door ? '#70ff9a' : '#ffc060', true, 9);
    const foes = G.foesOf();
    // threats closing in from outside the view
    let shown = 0;
    const near = foes.map(u => [u, Math.hypot(u.x - me.x, u.y - me.y, u.z - me.z)]).sort((a, b) => a[1] - b[1]);
    for (const [u, d] of near) {
      const threat = u.tgt === me && (u.wind > 0 || u.fire > 0);
      if (!threat && (shown >= (G.goal === 'targets' ? 3 : 2) || (m && G.goal !== 'targets'))) continue;
      const s = V.project(u.x, u.y, u.z), off = s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h;
      if (!off) continue;
      shown++;
      // direction in view space
      const dx = u.x - me.x, dy = u.y - me.y, dz = u.z - me.z, rx = -Math.cos(G.yaw), rz = Math.sin(G.yaw);
      const ux = -Math.sin(G.yaw) * Math.sin(G.pitch), uy = Math.cos(G.pitch), uz = -Math.cos(G.yaw) * Math.sin(G.pitch);
      const a = Math.atan2(-(dx * ux + dy * uy + dz * uz), dx * rx + dz * rz), R = Math.min(w, h) * 0.36;
      x.save(); x.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.rotate(a);
      const k = threat ? 1.3 : 0.9; x.beginPath(); x.moveTo(10 * k, 0); x.lineTo(-6 * k, -9 * k); x.lineTo(-2 * k, 0); x.lineTo(-6 * k, 9 * k); x.closePath();
      x.globalAlpha = threat ? 1 : clamp(1.2 - d / 50, 0.4, 0.9); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,10,.6)'; x.stroke(); x.fillStyle = threat ? '#ff4a3a' : u.ball ? '#ffffff' : '#ff8a70'; x.fill(); x.restore();
    }
    if (me.out) return;
    const l = G.lock;
    if (G.armed) {
      const c = G.hot ? '#ff5a5a' : l ? '#ffb060' : 'rgba(255,255,255,.85)', r = l ? 9 : 12;
      x.lineCap = 'round';
      for (const [lw, col] of [[4, 'rgba(0,0,10,.5)'], [2, c]]) {
        x.lineWidth = lw; x.strokeStyle = col; x.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (l ? Math.PI / 4 : 0); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)); }
        x.stroke();
      }
      x.fillStyle = c; x.beginPath(); x.arc(cx, cy, 2, 0, 7); x.fill();
      if (G.heat > 0.02) { x.lineWidth = 3; x.strokeStyle = G.heat > 0.7 ? '#ff6a5a' : 'rgba(255,200,140,.8)'; x.beginPath(); x.arc(cx, cy, 28, Math.PI * 0.25, Math.PI * (0.25 + 0.5 * G.heat)); x.stroke(); }
      if (l && !l.gone) {
        const s = V.project(l.x, l.y, l.z), d = Math.hypot(l.x - me.x, l.y - me.y, l.z - me.z), R = clamp(h * 1.1 / d, 16, 60);
        if (!s.behind) {
          x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,10,.5)'; x.beginPath(); x.arc(s.x, s.y, R, 0, 7); x.stroke();
          x.lineWidth = 1.5; x.strokeStyle = 'rgba(255,255,255,.6)'; x.stroke();
          x.lineWidth = 4; x.strokeStyle = '#9ad8ff'; x.beginPath(); x.arc(s.x, s.y, R, -Math.PI / 2, -Math.PI / 2 + l.hp * Math.PI * 2); x.stroke();
        }
      }
    } else { x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(cx, cy, 3, 0, 7); x.fill(); }
    if (G.ring && G.M.hold && G.ring.k > 0) { x.lineWidth = 4; x.strokeStyle = '#ffc060'; x.beginPath(); x.arc(cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + G.ring.k * Math.PI * 2); x.stroke(); }
    if (G.cap > 0) { x.lineWidth = 4; x.strokeStyle = '#70ff9a'; x.beginPath(); x.arc(cx, cy, 36, -Math.PI / 2, -Math.PI / 2 + G.cap * Math.PI * 2); x.stroke(); }
    if (G.shield) { x.lineWidth = 3; x.strokeStyle = 'rgba(150,210,255,.7)'; x.beginPath(); x.arc(cx, cy, 44, Math.PI * 1.2, Math.PI * 1.8); x.stroke(); }
    x.lineCap = 'butt';
  }
}
