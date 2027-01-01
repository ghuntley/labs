// Draws a Match: floor, actors, effects and HUD.
import { T, FX, FEEL, clamp, lerp, damp } from './tuning.js';
import { ITEMS, GPU, TOKEN, GOLD, CELL, RACK, REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE, BASES, tierOf, mulOf, rng } from './rules.js';
import { MOOD, railEnds, beltDir, hazardEnd } from './sim.js';
import { INK, TAU, BODY, rr, circ, ell, poly, fs, line, star, sparkle, text, wrap, lin, rad, glow, shadow, easeOut, easeBack } from './paint.js';
import { drawChar, drawHelper, TEAM, CREW, emblem, crewMark, LOOKS } from './chars.js';
import { itemSprite, stackPiece, pieceH, tower, miniRocket } from './props.js';
import { paintBackdrop, ambient, weather, THEMES } from './scenery.js';
import { Fx } from './fx.js';
import { LINES, POSTS, MOVE_TEXT } from './content.js';
import { drawHud } from './hud.js';

const W = T.arenaW, H = T.arenaH;
const CONF = ['#22c8ff', '#ffe14d', '#ff5fd2', '#7dff6a', '#ffffff'];

export function makeLayout(w, h, o = {}) {
  const portrait = h > w * 1.08;
  const L = { w, h, portrait, touch: !!o.touch };
  const ins = o.insets ?? { t: 0, r: 0, b: 0, l: 0 };
  L.ins = ins;
  if (!portrait) {
    const u = L.u = Math.min(w / 1280, h / 720);
    L.hu = clamp(u, 0.6, 1.7) * (o.big ? 1.12 : 1);
    const gut = 112 * u;
    const top = 104 * L.hu + ins.t, bot = 30 * u + ins.b, head = 50 * u;
    const aw = w - gut * 2 - ins.l - ins.r, ah = h - top - bot - head;
    const sq = clamp(ah / (aw / W * H), 0.72, 0.86);
    const s = Math.min(aw / W, ah / (H * sq));
    L.s = s; L.sx = s; L.sy = s * sq;
    const fw = W * s, fh = H * L.sy;
    const fx = (w - fw) / 2, fy = top + head + (ah - fh) * 0.7;
    L.floor = { x: fx, y: fy, w: fw, h: fh };
    L.map = (x, y) => [fx + x * s, fy + y * L.sy];
    L.unmap = (px, py) => [(px - fx) / s, (py - fy) / L.sy];
    L.dir = (x, y) => [x, y];
    const g = Math.min(fx, 190 * u), tw = Math.min(g * 0.66, 104 * u);
    const th = Math.min(fh * 0.74, 400 * u);
    L.towers = [0, 1].map(i => ({ x: i ? fx + fw + g / 2 + 4 * u : fx - g / 2 - 4 * u, y: fy + fh - 6 * u, w: tw, h: th }));
  } else {
    const u = L.u = Math.min(w / 560, h / 1000) * 1.0;
    L.hu = clamp(w / 430, 0.8, 1.5) * (o.big ? 1.1 : 1);
    const top = 142 * L.hu + ins.t, bot = (o.touch ? 118 : 84) + ins.b, head = 44 * u, side = 14;
    const aw = w - side * 2, ah = h - top - bot - head;
    // Rotated: arena x runs up the screen.
    let s = aw / H;
    const sq = clamp(ah / (W * s), 0.66, 1);
    s = Math.min(s, ah / (W * sq));
    L.s = s; L.sx = s; L.sy = s * sq;
    const fw = H * s, fh = W * L.sy;
    const fx = (w - fw) / 2, fy = top + head + Math.max(0, (ah - fh) * 0.5);
    L.floor = { x: fx, y: fy, w: fw, h: fh };
    L.map = (x, y) => [fx + y * s, fy + (W - x) * L.sy];
    L.unmap = (px, py) => [W - (py - fy) / L.sy, (px - fx) / s];
    L.dir = (x, y) => [-y, x]; // screen vector -> arena vector
  }
  L.cs = L.s * (portrait ? 1.3 : 1.22); // character scale
  return L;
}

export class View {
  constructor(cv, prefs = {}) {
    this.cv = cv; this.c = cv.getContext('2d');
    this.prefs = prefs;
    this.fx = new Fx();
    this.t = 0;
    this.cam = { x: 0.5, y: 0.5, zoom: 1, rot: 0 };
    this.zoomKick = 0;
    this.hud = true;
    this.bg = null; this.bgKey = '';
    this.insets = { t: 0, r: 0, b: 0, l: 0 };
    this.reset(null);
  }
  get shakeAmt() { return FEEL.shake ? (this.prefs.shake ?? 1) : 0; }
  get flashAmt() { return this.prefs.flash ?? 1; }
  get motion() { return this.prefs.motion ?? 1; }

  resize(w, h, dpr, touch) {
    this.dpr = dpr; this.touch = touch;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.L = makeLayout(w, h, { touch, insets: this.insets, big: this.prefs.big });
    this.bgKey = '';
  }

  reset(m, me = null) {
    this.m = m; this.me = me;
    this.fx.reset(m ? m.seed : 7);
    this.say = rng(m ? m.seed ^ 0x51 : 3);
    this.av = new Map();
    this.shown = [0, 0]; this.held = [0, 0]; this.pop = [0, 0];
    this.bubbles = []; this.queued = null; this.banner = null; this.hint = null; this.caps = [];
    this.talkCd = 2; this.seenMoves = this.seenMoves ?? new Set();
    this.hudPop = { hype: 0, score: 0, boost: 0, post: 0, nope: 0, nopePost: 0, load: 0 };
    this.viralA = 0;
    this.hitStop = 0; this.slow = 0;
    this.landed = new Set();
    if (m) { this.shown = [...m.score]; }
  }

  actor(b) {
    const key = (b.team ? 'r' : 'p') + b.id;
    let a = this.av.get(key);
    if (!a) { a = { phase: 0, run: 0, dir: b.team ? -1 : 1, sq: 0, sqv: 0, lean: 0, pose: '', poseT: 0, mood: '', moodT: 0, talk: 0, flash: 0, sway: 0, swayV: 0, air: 0, trail: [], blinkSeed: this.av.size * 1.3 }; this.av.set(key, a); }
    return a;
  }
  P(x, y, z = 0) { const p = this.L.map(x, y); p[1] -= z * this.L.s; return p; }
  // arena vector -> screen vector (unnormalised squash ignored)
  V(x, y) { return this.L.portrait ? [y, -x] : [x, y]; }

  pickLine(who, k) { const l = LINES[who][k]; return l[Math.floor(this.say() * l.length)]; }
  speak(who, k, force = false, str, delay = 0) {
    if (!this.m) return;
    if (!force && (this.talkCd > 0 || this.bubbles.length || this.queued)) return;
    if (delay) { this.queued = { who, k, str, at: delay }; this.bubbles = this.bubbles.filter(b => b.who !== who); return; }
    const s = str ?? this.pickLine(who, k);
    this.bubbles = this.m.over ? this.bubbles.filter(b => b.who !== who) : [];
    this.bubbles.push({ who, s, life: 2.3, max: 2.3 });
    this.talkCd = 5;
    const b = who === 'dario' ? this.m.boss : this.speaker();
    if (b) this.actor(b).talk = 0.9;
    this.onSpeak?.(who, s);
  }
  speaker() { return this.me ?? this.m.players[0]; }
  announce(s, sub = '', col = '#ffe14d', life = 1.8, o = {}) { this.banner = { s, sub, col, life, max: life, ...o }; }
  tip(s, life = 3.2, key) {
    if (this.prefs.hints === false) return;
    if (key) { if (this.seenMoves.has(key)) return; this.seenMoves.add(key); }
    this.hint = { s, life, max: life };
  }
  caption(s) {
    if (!this.prefs.captions) return;
    if (this.caps.some(c => c.s === s && c.life > 1)) return;
    this.caps.push({ s, life: 2.2 });
    if (this.caps.length > 2) this.caps.shift();
  }
  stop(sec) { if (FEEL.hitStop) this.hitStop = Math.max(this.hitStop, sec); }

  // ------------------------------------------------------------ events -> juice
  handle(e) {
    const m = this.m, fx = this.fx, mine = this.me && e.id === this.me.id;
    const p = m.player(e.id), a = p && this.actor(p);
    const r = e.rid !== undefined ? m.rivals[e.rid] : null;
    const loud = mine || !this.me; // teammates get quieter callouts
    switch (e.type) {
      case 'count':
        if (e.n === 0) { this.announce('SCALE!', '', '#7dff6a', 0.8, { big: 1, low: 1 }); this.speak(this.say() < 0.5 ? 'elon' : 'dario', 'start', true); }
        break;
      case 'grab': {
        if (!p) break;
        a.sqv -= e.k === TOKEN ? 0.6 : 1.6;
        const col = e.k === GOLD ? '#ffd23f' : e.k === TOKEN ? '#d9a8ff' : e.k === CELL ? '#7dff6a' : e.k === RACK ? '#a58bff' : '#7dffcf';
        fx.burst(e.x, e.y, e.k === TOKEN ? 3 : e.k === GOLD ? 26 : 7, { col: [col, '#fff'], k: 'spark', speed: e.k === GOLD ? 520 : 260, z: 24, life: 0.35 });
        if (e.beam) {
          const n = this.holdFor(0, e.beam);
          fx.fly(e.k, e.x, e.y, 30, BASES[0].x, BASES[0].y, 40, 0.45, { arc: 160, done: n, s: 0.8 });
        }
        if (e.k === GOLD) {
          fx.ring(e.x, e.y, 20, 160, '#ffd23f', 0.5, 10);
          fx.word(e.x, e.y, 'GOLDEN GPU!', { col: '#ffd23f', size: 32, life: 1.3 });
          a.mood = 'cheer'; a.moodT = 0.8;
          if (mine) { fx.kick(0.25); this.stop(FX.hitStopLightSec); }
        } else if (e.k === CELL && mine) fx.word(e.x, e.y, 'RECHARGED', { col: '#7dff6a', size: 22 });
        if (mine) {
          this.hudPop.load = 1;
          const before = tierOf(e.load - ITEMS[e.k].load, p.mods.tierShift);
          if (!e.beam && e.tier > before) {
            fx.word(p.x, p.y, `×${mulOf(e.load, p.mods.tierShift)} HAUL!`, { col: ['#fff', '#7dffcf', '#ffe14d', '#ff8ae0'][e.tier], size: 26 + e.tier * 4, z: 190 });
            fx.ring(p.x, p.y, 20, 90, '#ffe14d', 0.35, 6);
            if (e.tier === 1) this.tip('Bigger hauls score more. Take them home to bank!', 3.5, 'bank');
          }
          if (e.load >= p.mods.maxLoad && !e.beam) fx.word(p.x, p.y, 'FULL! BANK IT', { col: '#ff8ae0', size: 24, z: 200 });
        }
        break;
      }
      case 'rgrab':
        if (e.k === GOLD) { fx.word(e.x, e.y, e.id ? 'Subagent got the gold' : 'Dario got the gold', { col: '#ffb38a', size: 20 }); fx.burst(e.x, e.y, 14, { col: '#ffd23f', k: 'spark', speed: 300 }); }
        break;
      case 'boost':
        if (!a) break;
        a.sq = -0.12; a.sqv = 0;
        fx.burst(e.x, e.y, 10, { col: ['#ffffff', '#bfefff', '#ffcf6b'], k: 'puff', dir: Math.atan2(-e.dy, -e.dx), spread: 0.7, speed: 260, z: 14, size: 13, life: 0.4 });
        fx.ring(e.x, e.y, 10, 60, '#bff4ff', 0.25, 5);
        if (mine) { this.hudPop.boost = 1; this.zoomKick = 1; }
        break;
      case 'refuse':
        if (mine) { if (e.act === 'boost') this.hudPop.nope = 1; else this.hudPop.nopePost = 1; }
        break;
      case 'charged': if (mine) this.hudPop.boost = 0.7; break;
      case 'postReady': if (mine) this.hudPop.post = 1; break;
      case 'pad': fx.ring(e.x, e.y, 20, 90, '#7dff6a', 0.35, 7); fx.burst(e.x, e.y, 10, { col: '#7dff6a', k: 'spark', speed: 300 }); break;
      case 'bank': {
        if (!p) break;
        const n = Math.min(12, e.stack.length || Math.ceil(e.load / 1.5));
        const each = e.v / Math.max(1, n);
        for (let i = 0; i < n; i++) {
          const done = this.holdFor(0, each);
          fx.fly(e.stack[i] ?? GPU, e.x, e.y, 120 + i * 8, BASES[0].x + fx.rnd(-20, 20), BASES[0].y + fx.rnd(-20, 20), 10, 0.32 + (e.beamed ? 0.3 : 0), { delay: i * 0.045, arc: e.beamed ? 200 : 90, done });
        }
        a.mood = 'cheer'; a.moodT = 0.7; a.sqv = 3;
        const big = e.tier >= 2;
        fx.word(e.x, e.y, `+${e.v}`, { col: big ? '#ffe14d' : '#8fe6ff', size: loud ? 30 + e.tier * 7 : 24, life: 1.2, z: 150, sub: e.sync ? 'SYNC BONUS!' : e.tier && loud ? `×${+e.mul.toFixed(2)}` : '' });
        fx.ring(BASES[0].x, BASES[0].y, 40, 130 + e.tier * 40, TEAM[0].main, 0.45, 10);
        fx.burst(BASES[0].x, BASES[0].y, 8 + e.tier * 10, { col: CONF, k: 'conf', speed: 260 + e.tier * 80, up: 520, g: 1100, z: 30, life: 1, drag: 1.5, size: 8 });
        if (mine) { fx.kick(0.12 + e.tier * 0.1); if (big) this.stop(e.tier > 2 ? FX.hitStopMedSec : FX.hitStopLightSec); }
        if (e.tier >= 2 && mine && this.say() < 0.6) this.speak('elon', 'big', false, undefined, 0.9);
        if (e.sync) this.caption('Sync bonus');
        break;
      }
      case 'courier': {
        const done = this.holdFor(0, e.v);
        fx.fly('rocket', e.x, e.y, 80, BASES[0].x, BASES[0].y, 20, 0.6, { arc: 180, done });
        break;
      }
      case 'rbank': {
        const rb = m.rivals[e.id];
        if (rb) { const ra = this.actor(rb); ra.mood = 'happy'; ra.moodT = 0.7; ra.sqv = 2.5; }
        const n = Math.min(6, Math.max(1, e.load));
        for (let i = 0; i < n; i++) fx.fly(e.stack?.[i] ?? GPU, e.x, e.y, 110, BASES[1].x, BASES[1].y, 10, 0.32, { delay: i * 0.05, done: this.holdFor(1, e.v / n) });
        if (e.boss || !m.coop) fx.word(e.x, e.y, `+${e.v}`, { col: '#ffab80', size: e.boss ? 26 : 20, z: 140 });
        fx.ring(BASES[1].x, BASES[1].y, 40, 120, TEAM[1].main, 0.4, 8);
        if (e.boss && e.v >= 150 && this.say() < 0.5) this.speak('dario', 'big', false, undefined, 0.8);
        break;
      }
      case 'post':
        if (a) { a.pose = 'post'; a.poseT = 0.3; a.mood = 'shout'; a.moodT = 0.35; const [vx] = this.V(Math.cos(e.a), Math.sin(e.a)); if (Math.abs(vx) > 0.2) a.dir = Math.sign(vx); a.faceT = 0.3; }
        break;
      case 'postEnd': fx.burst(e.x, e.y, 6, { col: ['#fff', '#8fe6ff'], k: 'dot', speed: 200, z: 60, life: 0.3 }); break;
      case 'distract': {
        if (r) { const ra = this.actor(r); ra.sqv = 4; ra.flash = 1; }
        fx.burst(e.x, e.y, 14, { col: ['#ff5f8f', '#fff', '#8fe6ff', '#ffe14d'], k: 'star', speed: 320, z: 80, life: 0.6, size: 9 });
        if (loud || e.broke) fx.word(e.x, e.y, e.broke ? 'INTERRUPTED!' : 'DISTRACTED!', { col: '#ff8ae0', size: e.broke ? 32 : 26, z: 170 });
        if (mine) { this.stop(e.broke ? FX.hitStopMedSec : FX.hitStopLightSec); fx.kick(e.broke ? 0.3 : 0.15); }
        if (e.boss) this.speak('dario', e.broke ? 'broke' : 'distract', e.broke, undefined, 0.8);
        break;
      }
      case 'dispel':
        fx.ring(e.x, e.y, e.r * 0.6, e.r * 1.4, '#fff', 0.4, 10);
        fx.burst(e.x, e.y, 22, { col: ['#ffd9b8', '#fff', '#ff7a45'], k: 'conf', speed: 420, z: 20, life: 0.6 });
        fx.word(e.x, e.y, e.k === REFUSE ? 'POPPED!' : 'CLEARED!', { col: '#8fe6ff', size: 28, z: 60 });
        if (mine) { this.stop(FX.hitStopLightSec); fx.kick(0.2); }
        break;
      case 'snag': {
        const n = Math.max(1, Math.min(4, e.kinds?.length ?? e.n));
        for (let i = 0; i < n; i++) fx.fly(e.kinds?.[i] ?? GPU, e.x, e.y, 130, e.tx, e.ty, 130, 0.3, { delay: i * 0.06, arc: 60, to: p });
        if (loud) fx.word(e.x, e.y, 'YOINK!', { col: '#ffe14d', size: 34, z: 180 });
        fx.burst(e.x, e.y, 12, { col: ['#ffe14d', '#fff'], k: 'star', speed: 300, z: 110, size: 10 });
        if (r) { const ra = this.actor(r); ra.mood = 'shock'; ra.moodT = 0.9; ra.sqv = -3; if (r.boss && this.say() < 0.6) this.speak('dario', 'snag', false, undefined, 0.8); }
        if (a) { a.mood = 'smug'; a.moodT = 1; }
        if (mine) { this.stop(FX.hitStopMedSec); fx.kick(0.22); }
        break;
      }
      case 'caught':
        if (a) { a.sqv = 5; a.flash = 1; }
        if (loud) fx.word(e.x, e.y, MOVE_TEXT[e.k]?.caught || 'Oops!', { col: '#ff9a7a', size: 26, z: 170, life: 1.2, sub: e.lost ? `-${e.lost} chips spilled` : '' });
        fx.burst(e.x, e.y, 16, { col: ['#fff8e8', '#ffe2b8', '#ffffff'], k: 'paper', speed: 320, up: 380, g: 700, z: 60, life: 0.9, size: 10, drag: 2 });
        if (mine) { this.stop(FX.hitStopHeavySec * 0.7); fx.kick(0.45); if (this.say() < 0.5) this.speak('elon', 'caught', false, undefined, 0.9); this.tip(e.k === ESSAY ? 'Grab your spilled chips back before Dario does!' : 'Spilled! Scoop your chips back up.', 2.6, 'spill'); }
        break;
      case 'shield':
        fx.ring(e.x, e.y, 30, 110, '#bff4ff', 0.4, 10); fx.word(e.x, e.y, 'PLOT ARMOUR!', { col: '#bff4ff', size: 26, z: 160 }); break;
      case 'dodge':
        if (loud) fx.word(e.x, e.y, 'CLOSE CALL!', { col: '#7dff6a', size: 30, z: 170, sub: '+1 boost' });
        fx.ring(e.x, e.y, 20, 110, '#7dff6a', 0.35, 7);
        fx.burst(e.x, e.y, 12, { col: ['#7dff6a', '#fff'], k: 'spark', speed: 380, z: 50 });
        if (mine) { if (FEEL.slowMo && !m.coop) this.slow = 0.18; if (this.say() < 0.4) this.speak('elon', 'dodge', false, undefined, 0.8); }
        break;
      case 'rescue':
        fx.word(e.x, e.y, 'BAILED OUT!', { col: '#7dff6a', size: 28, z: 170 });
        fx.burst(e.x, e.y, 18, { col: CONF, k: 'star', speed: 340, z: 60, size: 10 });
        fx.ring(e.x, e.y, 20, 120, '#7dff6a', 0.4, 8);
        break;
      case 'warn': {
        const mt = MOVE_TEXT[e.k];
        if (!mt) break;
        const key = 'mv' + e.k, line = ['review', 'rail', 'essay', 'limit', 'think', 'refuse'][e.k];
        this.taught ??= {};
        if (!this.taught[key]) {
          this.taught[key] = 1;
          this.tip(`${mt.name}: ${mt.hint}`, 3.4);
          this.callout = { k: e.k, life: 1.6, max: 1.6 };
          this.speak('dario', line, true);
        } else if (!this.lastCall || this.t - this.lastCall > 1) {
          this.callout = { k: e.k, life: 1.3, max: 1.3 };
          if (this.say() < 0.35) this.speak('dario', line);
        }
        this.lastCall = this.t;
        this.caption(`Dario: ${mt.name}`);
        break;
      }
      case 'fire':
        if (e.k === REVIEW) {
          fx.ring(e.x, e.y, e.h.r * 0.5, e.h.r * 1.25, '#ff7a45', 0.35, 10);
          fx.burst(e.x, e.y, 12, { col: ['#fff', '#ffb38a'], k: 'puff', speed: 330, z: 6, size: 12, life: 0.4 });
          fx.decal(e.x, e.y, 'stamp', { r: e.h.r * 0.8, life: 5 });
          if (this.me && Math.hypot(this.me.x - e.x, this.me.y - e.y) < 300) fx.kick(0.15);
        } else if (e.k === RAIL) {
          const [ax, ay, bx, by] = railEnds(e.h);
          for (let i = 0; i <= 4; i++) fx.burst(lerp(ax, bx, i / 4), lerp(ay, by, i / 4), 3, { col: '#fff', k: 'puff', speed: 120, z: 5, size: 11 });
        }
        break;
      case 'insight':
        for (const [x, y] of e.from ?? []) fx.fly(GPU, x, y, 20, e.x, e.y, 120, 0.4, { arc: 80, to: m.boss });
        fx.ring(e.x, e.y, 30, T.thinkRadius, '#ffb38a', 0.5, 10);
        fx.word(e.x, e.y, e.n ? `EUREKA! +${e.n}` : 'EUREKA!', { col: '#ffb38a', size: 28, z: 180 });
        break;
      case 'shower':
        this.announce('SUPPLY DROP!', 'Fresh GPUs falling in the middle', '#7dffcf', 1.5);
        fx.ring(e.x, e.y, 140, 60, '#7dffcf', 1.4, 8); fx.ring(e.x, e.y, 20, 130, '#7dffcf', 1.2, 6);
        this.caption('Supply drop incoming');
        break;
      case 'goldSoon': this.caption('Golden GPU incoming'); this.tip('Golden GPU incoming! Beat Dario to it.', 2.6, 'gold'); break;
      case 'hypeFull':
        this.hudPop.hype = 1;
        if (this.me) { this.tip(this.touch ? 'Hype is full! Tap VIRAL! to go viral.' : `Hype is full! Press ${this.keyName?.('post') ?? 'E'} to GO VIRAL!`, 3); fx.word(this.me.x, this.me.y, 'HYPE FULL!', { col: '#ff8ae0', size: 28, z: 200 }); }
        break;
      case 'viral':
        this.announce('GOING VIRAL!', m.coop ? 'Whole crew: chips fly straight home' : `Chips fly straight home at ×${T.viralMul}`, '#ff8ae0', 1.4, { big: 1 });
        fx.kick(0.4); this.stop(FX.hitStopMedSec);
        for (const q of m.players) { fx.ring(q.x, q.y, 30, 260, '#ff8ae0', 0.6, 12); fx.burst(q.x, q.y, 30, { col: CONF, k: 'conf', speed: 500, up: 500, g: 900, z: 60, life: 1.2, size: 9, drag: 1.5 }); }
        this.speak('elon', 'viral', true, undefined, 1.2);
        this.hint = null;
        break;
      case 'viralEnding': this.caption('Viral boost ending'); break;
      case 'surge': this.announce('FINAL STRETCH', `Every haul ×${T.surgeMul}`, '#ffe14d', 1.8); break;
      case 'phase2': this.announce('DARIO SCALES UP', 'Extended edition unlocked', '#ff9a6a', 2); this.speak('dario', 'phase2', true); fx.kick(0.3); break;
      case 'helper': fx.burst(e.x, e.y, 14, { col: '#ffd9b8', k: 'puff', speed: 200, size: 14 }); break;
      case 'end': {
        this.held = [0, 0]; this.hint = null; this.callout = null; this.banner = null;
        const won = e.winner === 0;
        this.bubbles = [];
        this.speak(won ? 'elon' : 'dario', 'win', true);
        this.speak(won ? 'dario' : 'elon', 'lose', true);
        for (const b of this.bubbles) b.life = b.max = 3.2;
        if (FEEL.slowMo) this.slow = FX.slowMoSec;
        fx.kick(0.5);
        const b = BASES[e.winner];
        for (let i = 0; i < 4; i++) fx.burst(b.x, b.y, 30, { col: won ? CONF : ['#ff7a45', '#ffd9b8', '#fff'], k: 'conf', speed: 700, up: 900, g: 900, z: 80, life: 2.2, size: 11, drag: 1.2 });
        break;
      }
    }
  }
  // Keep banked points off the bar until their chips land.
  holdFor(team, v) {
    this.held[team] += v;
    const m = this.m;
    return () => { if (this.m !== m) return; this.held[team] = Math.max(0, this.held[team] - v); this.pop[team] = 1; if (team === 0) { this.hudPop.score = 1; this.onClink?.(); } };
  }

  // ------------------------------------------------------------ per-frame animation
  update(dt, raw = dt) {
    this.t += dt;
    const m = this.m;
    this.fx.update(dt);
    this.zoomKick = Math.max(0, this.zoomKick - raw * 4);
    for (const k in this.hudPop) this.hudPop[k] = Math.max(0, this.hudPop[k] - raw * 3.5);
    for (const k of ['banner', 'hint', 'callout']) if (this[k] && (this[k].life -= raw) <= 0) this[k] = null;
    for (const b of this.bubbles) b.life -= raw;
    this.bubbles = this.bubbles.filter(b => b.life > 0);
    for (const b of this.caps) b.life -= raw;
    this.caps = this.caps.filter(b => b.life > 0);
    this.talkCd -= raw;
    if (this.queued && (this.queued.at -= raw) <= 0) { const q = this.queued; this.queued = null; if (!this.m?.over) this.speak(q.who, q.k, true, q.str); }
    if (!m) return;
    this.viralA = lerp(this.viralA, m.viralT > 0 ? 1 : 0, damp(6, raw));
    for (let i = 0; i < 2; i++) {
      if (!this.fx.flyers.length) this.held[i] = 0;
      const goal = Math.max(0, m.score[i] - this.held[i]);
      this.shown[i] = Math.abs(goal - this.shown[i]) < 1 ? goal : lerp(this.shown[i], goal, damp(10, raw));
      this.pop[i] = Math.max(0, this.pop[i] - raw * 5);
    }
    for (const b of m.players) this.animate(b, dt);
    for (const b of m.rivals) this.animate(b, dt);
    // landing puffs
    for (const it of m.items) {
      if (it.k !== TOKEN && !it.spill && m.t >= it.land && m.t - it.land < 0.1 && !this.landed.has(it.id)) {
        this.landed.add(it.id);
        this.fx.burst(it.x, it.y, it.k === GOLD ? 16 : 4, { col: it.k === GOLD ? '#ffd23f' : 'rgba(255,255,255,.8)', k: 'puff', speed: it.k === GOLD ? 300 : 110, z: 4, size: 8, life: 0.3 });
        if (it.k === GOLD) { this.fx.ring(it.x, it.y, 20, 140, '#ffd23f', 0.5, 8); this.onLand?.(it); }
      }
    }
    if (this.landed.size > 400) this.landed.clear();
    if (m.over && m.winner === 0 && this.fx.r() < dt * 20) {
      this.fx.add({ k: 'conf', x: this.fx.rnd(0, W), y: this.fx.rnd(0, H), z: 500, vz: -160, g: 20, drag: 0, life: 2.5, size: 10, col: CONF[Math.floor(this.fx.r() * 5)], vr: 8, vx: this.fx.rnd(-60, 60) });
    }
  }
  animate(b, dt) {
    const a = this.actor(b), sp = Math.hypot(b.vx, b.vy);
    const [vx] = this.V(b.vx, b.vy);
    a.run = lerp(a.run, clamp(sp / 220, 0, 1), damp(14, dt));
    a.phase += dt * (sp / 26 + (sp > 20 ? 4 : 0));
    if (a.faceT > 0) a.faceT -= dt;
    else if (Math.abs(vx) > 40) a.dir = Math.sign(vx);
    a.lean = lerp(a.lean, clamp(vx / 400, -1.4, 1.4) * FX.leanDeg * Math.PI / 180 * (b.dashT > 0 ? 2.2 : 1), damp(12, dt));
    // springs
    const h = Math.min(dt, 1 / 30);
    a.sqv += (-a.sq * FX.squashStiffness - a.sqv * FX.squashDamping) * h; a.sq = clamp(a.sq + a.sqv * h, -FX.squashMax, FX.squashMax);
    a.swayV += ((clamp(-vx * 0.025, -12, 12) - a.sway) * 120 - a.swayV * 9) * h; a.sway = clamp(a.sway + a.swayV * h, -16, 16);
    if (a.poseT > 0 && (a.poseT -= dt) <= 0) a.pose = '';
    if (a.moodT > 0 && (a.moodT -= dt) <= 0) a.mood = '';
    if (a.talk > 0) a.talk -= dt;
    if (a.flash > 0) a.flash = Math.max(0, a.flash - dt * 6);
    a.air = lerp(a.air, b.dashT > 0 ? 1 : 0, damp(b.dashT > 0 ? 30 : 12, dt));
    if (b.dashT > 0 || (b.padT > 0) || (!b.team && this.m.viralT > 0 && sp > 100)) {
      a.trailT = (a.trailT ?? 0) - dt;
      if (a.trailT <= 0) { a.trailT = 0.025; a.trail.push({ x: b.x, y: b.y, life: 0.22 }); }
    }
    for (const t of a.trail) t.life -= dt;
    if (a.trail.length && a.trail[0].life <= 0) a.trail = a.trail.filter(t => t.life > 0);
    // footstep dust
    if (sp > 200 && b.dashT <= 0) {
      a.dust = (a.dust ?? 0) - dt;
      if (a.dust <= 0) { a.dust = 0.16; this.fx.add({ k: 'puff', x: b.x, y: b.y, z: 3, vx: -b.vx * 0.15, vy: -b.vy * 0.15, life: 0.35, size: b.surf === 'ice' ? 6 : 8, col: b.surf === 'ice' ? '#e8f8ff' : 'rgba(255,255,255,.55)' }); }
    }
  }

  // ------------------------------------------------------------ drawing
  ensureBg(vi) {
    const key = vi + ':' + this.L.w + 'x' + this.L.h + ':' + this.dpr + ':' + this.L.floor.y;
    if (key !== this.bgKey) { this.bg = paintBackdrop(vi, this.L, this.detail ?? Math.min(this.dpr, 2)); this.bgKey = key; }
  }

  draw() {
    const c = this.c, L = this.L, m = this.m;
    if (!L) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (!m) { c.fillStyle = '#120a33'; c.fillRect(0, 0, L.w, L.h); return; }
    this.ensureBg(m.vi);

    // camera
    const tr = this.fx.trauma * this.fx.trauma * this.shakeAmt;
    const shx = (Math.sin(this.t * 71) + Math.sin(this.t * 43.7)) * 0.5 * tr * L.w * FX.shakeMaxFrac;
    const shy = (Math.sin(this.t * 59.3) + Math.sin(this.t * 37.1)) * 0.5 * tr * L.w * FX.shakeMaxFrac;
    let zoom = this.cam.zoom * (1 + (this.viralA * (FX.camZoomViral - 1) + this.zoomKick * 0.008) * this.motion);
    let cx = this.cam.x * L.w, cy = this.cam.y * L.h;
    if (this.cam.follow) { const f = this.cam.follow; const [px, py] = this.P(f.x, f.y, f.z ?? 50); cx = px + (this.cam.dx ?? 0); cy = py + (this.cam.dy ?? 0); }
    if (this.shakeAmt && !this.cam.follow) zoom = Math.max(zoom, 1 + tr * 0.03);
    if (!this.cam.free) { cx = clamp(cx, L.w / 2 / zoom, L.w - L.w / 2 / zoom); cy = clamp(cy, L.h / 2 / zoom, L.h - L.h / 2 / zoom); }
    this.view = { cx, cy, zoom };
    c.save();
    c.translate(L.w / 2 + shx, L.h / 2 + shy);
    c.rotate(this.cam.rot + Math.sin(this.t * 51) * tr * FX.shakeMaxDeg * Math.PI / 180);
    c.scale(zoom, zoom);
    c.translate(-cx, -cy);
    if (zoom < 1 || this.cam.free || this.cam.rot) { c.fillStyle = THEMES[m.vi].ink; c.fillRect(-L.w, -L.h, L.w * 3, L.h * 3); }
    c.drawImage(this.bg, 0, 0, L.w, L.h);
    ambient(c, m.vi, L, this.t, this.viralA);
    this.drawTowers(c);
    this.drawFloor(c);
    this.drawActors(c);
    this.drawAir(c);
    weather(c, m.vi, L, this.t);
    c.restore();

    if (this.viralA > 0.02) this.drawViralFrame(c);
    if (this.overlay) this.overlay(c, this);
    if (this.hud) drawHud(c, this);
    if (this.post) this.post(c, this);
  }
  toScreen(x, y, z = 0) { const [px, py] = this.P(x, y, z), v = this.view; return [(px - v.cx) * v.zoom + this.L.w / 2, (py - v.cy) * v.zoom + this.L.h / 2]; }

  drawTowers(c) {
    const L = this.L, m = this.m;
    if (!L.towers) return;
    L.towers.forEach((t, i) => {
      const f = this.shown[i] / m.target;
      glow(c, t.x, t.y - t.h * f * 0.5, t.w * 1.8, TEAM[i].main, 0.25 + this.pop[i] * 0.3);
      ell(c, t.x, t.y + 12 * L.u, t.w * 0.85, 16 * L.u); fs(c, 'rgba(10,5,30,.45)', 0);
      this.towerTop ??= [0, 0];
      this.towerTop[i] = tower(c, i, t.x, t.y, t.w, t.h, f, this.t, { pop: this.pop[i] * this.motion });
    });
  }

  // Draw in floor space: a circle of radius r in arena units.
  fell(c, x, y, r) { const [px, py] = this.L.map(x, y); ell(c, px, py, r * this.L.sx, r * this.L.sy); }
  fpoly(c, pts) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) { const [px, py] = this.L.map(pts[i], pts[i + 1]); c.lineTo(px, py); } c.closePath(); }
  lane(h, u0, u1, wv = h.r) {
    const ca = Math.cos(h.a), sa = Math.sin(h.a), P = (u, v) => [h.x + ca * u - sa * v, h.y + sa * u + ca * v];
    return [...P(u0, -wv), ...P(u1, -wv), ...P(u1, wv), ...P(u0, wv)];
  }

  drawFloor(c) {
    const m = this.m, L = this.L, t = this.t, s = L.s;
    // venue features
    for (const f of m.venue.features) {
      if (f.k === 'belt') {
        this.fpoly(c, [f.x, f.y, f.x + f.w, f.y, f.x + f.w, f.y + f.h, f.x, f.y + f.h]); fs(c, '#7a5a58', 3.5 * s);
        const d = beltDir(f, Math.max(0, m.t)) * Math.sign(f.vx), ph = ((t * 90) % 45);
        const soon = f.flip - (Math.max(0, m.t) % f.flip) < 1.5;
        c.save(); c.clip();
        c.strokeStyle = soon && Math.floor(t * 8) % 2 ? '#ff5a5a' : 'rgba(255,214,120,.6)'; c.lineWidth = 6 * s; c.lineJoin = 'round'; c.lineCap = 'round';
        c.beginPath();
        for (let x = -45; x < f.w + 45; x += 45) {
          const xx = f.x + x + (d > 0 ? ph : 45 - ph), yy = f.y + f.h / 2;
          c.moveTo(...L.map(xx - d * 10, yy - 24)); c.lineTo(...L.map(xx + d * 10, yy)); c.lineTo(...L.map(xx - d * 10, yy + 24));
        }
        c.stroke(); c.restore();
      } else if (f.k === 'ice') {
        const [px, py] = L.map(f.x, f.y), rx = (L.portrait ? f.ry : f.rx) * L.sx, ry = (L.portrait ? f.rx : f.ry) * L.sy;
        ell(c, px, py, rx, ry); c.fillStyle = lin(c, px - rx, py - ry, px + rx, py + ry, '#d8f6ff', '#8fd3f5', '#bdeaff'); c.fill(); fs(c, null, 3 * s, '#5aa8d8');
        c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 6 * s; c.lineCap = 'round';
        for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(px + i * rx * 0.4 - 20 * s, py + ry * 0.3 - (i % 2) * 30 * s); c.lineTo(px + i * rx * 0.4 + 20 * s, py - (i % 2) * 30 * s); c.stroke(); }
        c.restore();
      } else if (f.k === 'pad') {
        this.fell(c, f.x, f.y, f.r); fs(c, 'rgba(30,90,80,.55)', 3 * s, 'rgba(20,40,50,.7)');
        this.fell(c, f.x, f.y, f.r * (0.55 + 0.35 * ((t * 1.5) % 1))); fs(c, null, 3 * s, 'rgba(125,255,106,.5)');
        const [px, py] = L.map(f.x, f.y);
        c.save(); c.translate(px, py); c.scale(s * 1.3, s * 1.3 * L.sy / L.sx); c.globalAlpha = 0.8;
        poly(c, [5, -18, -10, 3, -1, 3, -5, 18, 11, -4, 2, -4]); fs(c, '#b6ff9e', 0); c.restore();
      } else if (f.k === 'drift') {
        const [px, py] = L.map(f.x, f.y);
        this.fell(c, f.x, f.y, f.r); c.fillStyle = rad(c, px, py, 0, f.r * s, 'rgba(190,120,255,.45)', 'rgba(90,60,220,.25)'); c.fill();
        c.setLineDash([14 * s, 10 * s]); c.lineDashOffset = -t * 30; fs(c, null, 3.5 * s, 'rgba(210,170,255,.8)'); c.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          const a = t * 0.35 * 2 + i * TAU / 6, rr_ = f.r * (0.45 + (i % 2) * 0.3);
          c.beginPath();
          for (let k = 0; k <= 8; k++) c.lineTo(...L.map(f.x + Math.cos(a + k * 0.07) * rr_, f.y + Math.sin(a + k * 0.07) * rr_));
          fs(c, null, 3 * s, 'rgba(230,200,255,.45)');
        }
      }
    }
    // bases
    for (let i = 0; i < 2; i++) {
      const b = BASES[i], col = TEAM[i], R = T.baseRadius;
      const want = i === 0 && this.me && tierOf(this.me.load, this.me.mods.tierShift) > 0 && !m.over;
      const pulse = want ? (Math.sin(t * 8) + 1) / 2 : 0;
      const [px, py] = L.map(b.x, b.y);
      glow(c, px, py, R * 1.7 * s, col.main, 0.35 + pulse * 0.3 + this.pop[i] * 0.4);
      this.fell(c, b.x, b.y, R + 8); fs(c, col.deep, 4 * s);
      this.fell(c, b.x, b.y, R); fs(c, col.dark, 0);
      this.fell(c, b.x, b.y, R - 12); fs(c, col.deep, 0);
      c.save(); c.translate(px, py); c.scale(1, L.sy / L.sx); c.rotate(t * (i ? -0.8 : 0.8));
      c.setLineDash([22 * s, 14 * s]); circ(c, 0, 0, (R - 5) * s); fs(c, null, 6 * s, col.main); c.setLineDash([]);
      c.restore();
      c.save(); c.translate(px, py); c.scale(1, L.sy / L.sx);
      c.globalAlpha = 0.9; emblem(c, i, 0, 0, 34 * s * (1 + this.pop[i] * 0.2), col.light); c.restore();
      if (want) { const k = (t * 1.6) % 1; c.globalAlpha = 1 - k; this.fell(c, b.x, b.y, R + k * 50); fs(c, null, 5 * s, col.light); c.globalAlpha = 1; }
    }
    // decals
    for (const d of this.fx.decals) {
      const [px, py] = L.map(d.x, d.y);
      c.save(); c.globalAlpha = Math.min(1, d.life / 2) * 0.3; c.translate(px, py); c.scale(1, L.sy / L.sx); c.rotate(d.rot);
      circ(c, 0, 0, d.r * s); fs(c, null, 6 * s, '#ff5a36');
      circ(c, 0, 0, d.r * 0.8 * s); fs(c, null, 2.5 * s, '#ff5a36');
      text(c, 'REVIEWED', 0, 2, d.r * 0.36 * s, { fill: '#ff5a36', max: d.r * 1.4 * s });
      c.restore();
    }
    for (const h of m.hazards) this.drawHazardFloor(c, h);
    // guide home for a loaded newcomer
    if (this.me && this.guide && this.me.load > 0 && !m.over) {
      const p = this.me, b = BASES[0], d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d > 160) for (let k = ((t * 120) % 60) + 50; k < d - 90; k += 60) {
        const [px, py] = L.map(lerp(p.x, b.x, k / d), lerp(p.y, b.y, k / d));
        circ(c, px, py, 6 * s); fs(c, 'rgba(140,230,255,.85)', 2.5 * s);
      }
    }
    // Where a post would go.
    const me = this.me;
    if (me && this.hud && !m.over && m.t > 0 && me.postCd <= 0 && !me.aim && me.assistAim !== false) {
      m.aimFor(me);
      const o = me.mark;
      if (o && o.team) {
        const [px, py] = L.map(o.x, o.y);
        c.save(); c.translate(px, py); c.scale(1, L.sy / L.sx); c.rotate(t * 2);
        for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.beginPath(); c.arc(0, 0, 44 * s, -0.4, 0.4); fs(c, null, 8 * s, INK); fs(c, null, 4 * s, '#ffffff'); }
        c.restore();
      }
    }
    for (const r of this.fx.rings) {
      const k = 1 - r.life / r.max;
      c.globalAlpha = 1 - k; this.fell(c, r.x, r.y, lerp(r.r0, r.r1, easeOut(k))); fs(c, null, r.lw * s * (1 - k * 0.6), r.col);
    }
    c.globalAlpha = 1;
  }

  drawHazardFloor(c, h) {
    const m = this.m, L = this.L, s = L.s, t = this.t;
    const age = m.t - h.t0, k = clamp(age / h.warn, 0, 1), live = age >= h.warn, left = hazardEnd(h) - m.t;
    const fade = clamp(left / 0.3, 0, 1);
    const [px, py] = L.map(h.x, h.y);
    c.save();
    if (h.k === REVIEW) {
      const locked = age >= (h.track ?? 0);
      if (!live) {
        this.fell(c, h.x, h.y, h.r); fs(c, locked ? 'rgba(255,60,50,.32)' : 'rgba(255,60,90,.22)', 0);
        const lk = h.track ? clamp((age - h.track) / (h.warn - h.track), 0, 1) : k;
        if (locked) { this.fell(c, h.x, h.y, h.r * lk); fs(c, 'rgba(255,80,50,.5)', 0); }
        this.fell(c, h.x, h.y, h.r); fs(c, null, 8 * s, INK);
        if (!locked) { c.setLineDash([16 * s, 12 * s]); c.lineDashOffset = t * 60; }
        fs(c, null, 5 * s, locked ? '#ffef5a' : '#ff5a7a'); c.setLineDash([]);
        c.save(); c.translate(px, py); c.scale(1, L.sy / L.sx);
        for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); line(c, h.r * s * 0.78, 0, h.r * s * 1.12, 0, INK, 9 * s); line(c, h.r * s * 0.78, 0, h.r * s * 1.12, 0, '#ffef5a', 4.5 * s); }
        c.restore();
        if (locked) text(c, '!', px, py, 54 * s, { fill: '#ffef5a', stroke: INK, lw: 9 * s });
      }
    } else if (h.k === ESSAY) {
      if (!live) {
        this.fpoly(c, this.lane(h, 0, h.len)); fs(c, `rgba(255,90,60,${0.14 + k * 0.16})`, 0);
        this.fpoly(c, this.lane(h, 0, h.len * k, h.r)); fs(c, 'rgba(255,240,220,.22)', 0);
        this.fpoly(c, this.lane(h, 0, h.len)); fs(c, null, 7 * s, INK);
        c.setLineDash([18 * s, 12 * s]); c.lineDashOffset = -t * 80; fs(c, null, 4 * s, '#ffef5a'); c.setLineDash([]);
        const ca = Math.cos(h.a), sa = Math.sin(h.a);
        for (let u = ((t * 300) % 140) + 40; u < h.len - 20; u += 140) {
          const Q = (du, dv) => L.map(h.x + ca * (u + du) - sa * dv, h.y + sa * (u + du) + ca * dv);
          poly(c, [...Q(-16, -30), ...Q(14, 0), ...Q(-16, 30)], false); fs(c, null, 12 * s, INK); fs(c, null, 6 * s, '#fff3d6');
        }
      } else {
        const u1 = Math.min(h.len, (age - h.warn) / T.essayRollSec * h.len);
        c.globalAlpha = (age - h.warn) / T.essayRollSec > 1 ? fade * 0.8 : 1;
        this.fpoly(c, this.lane(h, 0, u1)); fs(c, '#fbf1dc', 4 * s);
        const ca = Math.cos(h.a), sa = Math.sin(h.a);
        c.beginPath();
        for (let u = 24, i = 0; u < u1 - 10; u += 20, i++) {
          const len = h.r - 16 - ((i * 37) % 5 === 4 ? 50 : (i * 13) % 14);
          c.moveTo(...L.map(h.x + ca * u + sa * (h.r - 16), h.y + sa * u - ca * (h.r - 16)));
          c.lineTo(...L.map(h.x + ca * u - sa * len, h.y + sa * u + ca * len));
        }
        fs(c, null, 5 * s, 'rgba(120,80,60,.45)');
      }
    } else if (h.k === RAIL && live) {
      const [ax, ay, bx, by] = railEnds(h);
      c.globalAlpha = fade * 0.5; line(c, ...L.map(ax, ay), ...L.map(bx, by), '#ff6a35', 40 * s);
    } else if (h.k === RAIL && !live) {
      const [ax, ay, bx, by] = railEnds(h);
      const A = L.map(ax, ay), B = L.map(bx, by);
      line(c, ...A, ...B, 'rgba(27,21,48,.5)', 22 * s);
      c.setLineDash([14 * s, 12 * s]); line(c, ...A, lerp(A[0], B[0], k), lerp(A[1], B[1], k), '#ffb36b', 12 * s); c.setLineDash([]);
    } else if (h.k === LIMIT) {
      c.globalAlpha = live ? fade : 0.4 + k * 0.5;
      const r = live ? h.r : h.r * easeOut(k);
      this.fell(c, h.x, h.y, r); fs(c, live ? 'rgba(120,60,200,.42)' : 'rgba(120,60,200,.2)', 0);
      c.save(); c.clip();
      c.strokeStyle = 'rgba(220,180,255,.35)'; c.lineWidth = 10 * s; c.beginPath();
      for (let i = -r * 2; i < r * 2; i += 36) { const o = i + (t * 20) % 36; c.moveTo(px + o * s - r * s, py + r * s); c.lineTo(px + o * s + r * s, py - r * s); }
      c.stroke(); c.restore();
      this.fell(c, h.x, h.y, r); fs(c, null, 8 * s, INK); fs(c, null, 4 * s, '#d9b0ff');
      if (live) { c.save(); c.translate(px, py); c.scale(1, Math.max(0.75, L.sy / L.sx)); text(c, '429', 0, 0, 50 * s, { fill: '#f0dcff', stroke: '#3a1670', lw: 9 * s }); text(c, 'SLOW', 0, 36 * s, 18 * s, { fill: '#fff', stroke: '#3a1670', lw: 6 * s }); c.restore(); }
    } else if (h.k === REFUSE) {
      c.globalAlpha = live ? fade : 0.4 + k * 0.5;
      const r = live ? h.r * (1 + Math.max(0, 0.15 - (age - h.warn)) * 0.6) : h.r;
      this.fell(c, h.x, h.y, r); c.fillStyle = rad(c, px, py, r * s * 0.3, r * s, 'rgba(255,220,190,.18)', 'rgba(255,140,90,.5)'); c.fill();
      fs(c, null, 8 * s, INK);
      if (!live) c.setLineDash([14 * s, 10 * s]);
      fs(c, null, 4.5 * s, '#ffc9a0'); c.setLineDash([]);
    } else if (h.k === THINK) {
      const b = m.boss ?? h;
      this.fell(c, b.x, b.y, h.r); fs(c, 'rgba(255,190,120,.10)', 0);
      c.setLineDash([10 * s, 12 * s]); c.lineDashOffset = t * 40; fs(c, null, 4 * s, 'rgba(255,200,150,.8)'); c.setLineDash([]);
      this.fell(c, b.x, b.y, h.r * (1 - k)); fs(c, 'rgba(255,190,120,.16)', 3 * s, 'rgba(255,220,180,.7)');
    }
    c.restore();
  }

  drawActors(c) {
    const m = this.m, L = this.L, list = [];
    const depth = (x, y) => L.map(x, y)[1];
    for (const it of m.items) list.push({ d: depth(it.x, it.y), it });
    for (const b of m.rivals) list.push({ d: depth(b.x, b.y), b });
    for (const b of m.players) list.push({ d: depth(b.x, b.y) + (b === this.me ? 2 : 0), b });
    for (const h of m.hazards) {
      const age = m.t - h.t0;
      if (h.k === RAIL && age >= h.warn) {
        const [ax, ay, bx, by] = railEnds(h), n = 7;
        for (let i = 0; i <= n; i++) {
          const x0 = lerp(ax, bx, i / n), y0 = lerp(ay, by, i / n);
          list.push({ d: depth(x0, y0), rail: [x0, y0, i, h] });
          if (i < n) { const x1 = lerp(ax, bx, (i + 1) / n), y1 = lerp(ay, by, (i + 1) / n); list.push({ d: depth((x0 + x1) / 2, (y0 + y1) / 2) - 0.5, rope: [x0, y0, x1, y1, i, h] }); }
        }
      } else if (h.k === ESSAY && age >= h.warn && age - h.warn < T.essayRollSec) {
        const u = (age - h.warn) / T.essayRollSec * h.len, x = h.x + Math.cos(h.a) * u, y = h.y + Math.sin(h.a) * u;
        list.push({ d: depth(x, y), roll: [x, y, h] });
      } else if (h.k === REVIEW && age > h.warn - 0.12) list.push({ d: depth(h.x, h.y) + 1, stamp: h });
    }
    // shadows first
    for (const o of list) {
      if (o.b) { const [px, py] = L.map(o.b.x, o.b.y), r = (o.b.team && !o.b.boss ? 24 : 32) * L.cs; shadow(c, px, py, r, r * 0.38, 0.32); }
    }
    // ground markers under players
    for (const p of m.players) {
      const col = m.coop ? CREW[p.slot % 4] : TEAM[0].main;
      if (p === this.me || m.coop) {
        c.globalAlpha = p === this.me ? 0.95 : 0.6;
        this.fell(c, p.x, p.y, 36); fs(c, null, 7 * L.s, INK); fs(c, null, 4 * L.s, col);
        c.globalAlpha = 1;
      }
    }
    list.sort((a, b) => a.d - b.d);
    for (const o of list) {
      if (o.it) this.drawItem(c, o.it);
      else if (o.b) this.drawBody(c, o.b);
      else if (o.rail) this.drawRail(c, ...o.rail);
      else if (o.rope) this.drawRope(c, ...o.rope);
      else if (o.roll) this.drawRoll(c, ...o.roll);
      else if (o.stamp) this.drawStamp(c, o.stamp);
    }
    // refusal domes over their chips
    for (const h of m.hazards) if (h.k === REFUSE && m.t >= h.t0 + h.warn) {
      const [px, py] = L.map(h.x, h.y), rx = h.r * L.sx, ry = h.r * L.sy, fade = clamp((hazardEnd(h) - m.t) / 0.3, 0, 1);
      c.save(); c.globalAlpha = fade;
      c.beginPath(); c.ellipse(px, py, rx, ry + 50 * L.s, 0, Math.PI, 0); c.ellipse(px, py, rx, ry, 0, 0, Math.PI);
      c.fillStyle = 'rgba(255,170,120,.16)'; c.fill();
      c.beginPath(); c.ellipse(px, py, rx, ry + 50 * L.s, 0, Math.PI, 0); fs(c, null, 3.5 * L.s, 'rgba(255,220,190,.9)');
      c.beginPath(); c.ellipse(px, py, rx * 0.8, (ry + 50 * L.s) * 0.82, 0, Math.PI * 1.15, Math.PI * 1.35); fs(c, null, 6 * L.s, 'rgba(255,255,255,.7)');
      const ly = py - ry - 50 * L.s;
      this.tag(c, px, ly, "I can't help with that", '#fff3e6', '#a8401f', 17);
      c.restore();
    }
  }

  tag(c, x, y, s, bg, fg, size = 16) {
    const z = size * clamp(this.L.s, 0.7, 1.4);
    c.font = `800 ${z}px ${BODY}`;
    const w = c.measureText(s).width + z * 1.1, h = z * 1.6;
    x = clamp(x, w / 2 + 4, this.L.w - w / 2 - 4);
    rr(c, x - w / 2, y - h / 2, w, h, h / 2); fs(c, bg, Math.max(2, z * 0.16));
    text(c, s, x, y + z * 0.05, z, { font: BODY, weight: 800, fill: fg });
  }

  drawItem(c, it) {
    const m = this.m, L = this.L, s = L.s * (L.portrait ? 1.35 : 1.25), t = this.t + it.id * 0.7;
    const [px, py] = L.map(it.x, it.y);
    const fall = it.land - m.t;
    let z = 16 + Math.sin(t * 4) * 4, sc = 1;
    if (fall > 0) {
      const total = it.k === GOLD ? 2.2 : T.dropSec;
      const k = clamp(fall / total, 0, 1);
      if (it.k === GOLD) {
        const pulse = (this.t * 2) % 1;
        this.fell(c, it.x, it.y, 30 + pulse * 60); c.globalAlpha = 1 - pulse; fs(c, null, 5 * L.s, '#ffd23f'); c.globalAlpha = 1;
        this.fell(c, it.x, it.y, 44); fs(c, 'rgba(255,210,63,.3)', 4 * L.s, '#ffd23f');
        c.save(); c.globalCompositeOperation = 'lighter';
        c.fillStyle = lin(c, 0, py - 500 * L.s, 0, py, 'rgba(255,210,63,0)', 'rgba(255,210,63,.45)');
        c.fillRect(px - 34 * L.s, py - 500 * L.s, 68 * L.s, 500 * L.s); c.restore();
        text(c, String(Math.ceil(fall)), px, py - 4, 30 * s, { fill: '#ffd23f', stroke: INK });
        if (fall > 0.6) return;
        z = 16 + (fall / 0.6) ** 2 * 600;
      } else {
        shadow(c, px, py, 18 * s * (1 - k * 0.6), 7 * s * (1 - k * 0.6), 0.25);
        z = 16 + k * k * 420;
        c.globalAlpha = clamp((1 - k) * 3, 0, 1);
      }
    } else {
      const since = -fall;
      if (since < 0.25 && !it.spill) sc = 1 + Math.sin(since / 0.25 * Math.PI) * 0.25;
      const left = it.exp - m.t;
      if (left < 3 && Math.floor(left * 8) % 2) c.globalAlpha = 0.45;
      if (it.k !== TOKEN) shadow(c, px, py, (it.k === GOLD ? 30 : 20) * s, 7 * s, 0.25);
    }
    const y = py - z * s - 8 * s;
    if (it.k === GOLD) {
      glow(c, px, y, 90 * s, '#ffb020', 0.7);
      c.save(); c.translate(px, y); c.rotate(this.t); c.fillStyle = 'rgba(255,230,120,.35)';
      for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); poly(c, [0, 0, 80 * s, -10 * s, 80 * s, 10 * s]); c.fill(); }
      c.restore();
    } else if (it.k === GPU) glow(c, px, y, 40 * s, '#3dffa0', 0.28);
    else if (it.k === CELL) glow(c, px, y, 46 * s, '#2ee66b', 0.5);
    else if (it.k === RACK) glow(c, px, y, 50 * s, '#8a6bff', 0.45);
    const frame = it.k === TOKEN ? it.id % 8 : Math.floor(t * 16) % 8;
    const spr = itemSprite(it.k, it.k === RACK ? frame % 6 : frame, s * (this.detail ?? this.dpr));
    const R = spr.R * s * sc * (it.k === GPU ? 0.95 : 1);
    if (it.k === TOKEN) { const w = 0.8 + 0.2 * Math.cos(t * 4); c.drawImage(spr.cv, px - R * w, y + 6 * s - R, R * 2 * w, R * 2); }
    else c.drawImage(spr.cv, px - R, y - R - (it.k === RACK ? 8 * s : 0), R * 2, R * 2);
    if (it.k === GOLD) sparkle(c, px + 30 * s, y - 24 * s, (8 + Math.sin(t * 8) * 5) * s);
    c.globalAlpha = 1;
  }

  drawBody(c, b) {
    const m = this.m, L = this.L, a = this.actor(b), t = this.t;
    const [px, py] = L.map(b.x, b.y);
    const helper = b.team && !b.boss;
    const s = L.cs * (helper ? 0.95 : 0.82) * (m.coop ? 0.88 : 1);
    const won = m.over && m.winner === b.team, lost = m.over && !won;
    let pose = a.pose || 'idle', mood = a.mood || (b.team ? 'calm' : 'grin'), lift = a.air * 16, alpha = 1;
    if (!b.team) {
      if (b.dashT > 0) { pose = 'dash'; mood = 'shout'; }
      if (m.viralT > 0 && !a.mood) mood = 'cheer';
      if (b.stuckT > 0) { pose = 'shrug'; mood = 'worry'; }
      else if (b.mercyT > 0 && !m.over && Math.floor(t * 14) % 2) alpha = 0.55;
    } else {
      if (b.mood === MOOD.DISTRACT) { pose = 'phone'; mood = 'read'; }
      else if (b.mood === MOOD.THINK) { pose = 'think'; mood = 'focus'; }
      else if (b.mood === MOOD.CAST) { pose = 'cast'; mood = 'shout'; }
    }
    if (won) { pose = 'cheer'; mood = 'cheer'; lift = Math.abs(Math.sin(m.endT * 7 + b.x)) * 26 * (helper ? 0.6 : 1); }
    if (lost) { pose = b.team ? 'clap' : 'shrug'; mood = b.team ? (m.endT < 1.2 ? 'shock' : 'happy') : 'sad'; lift = 0; }
    if (m.over) a.dir = b.team ? -1 : 1;

    // afterimages
    for (const tr of a.trail) {
      const [tx, ty] = L.map(tr.x, tr.y), k = tr.life / 0.22;
      const col = m.viralT > 0 && !b.team ? `hsl(${(t * 400 + k * 200) % 360},100%,65%)` : b.padT > 0 ? '#7dff6a' : b.team ? '#ffb38a' : (m.coop ? CREW[b.slot % 4] : '#5fd8ff');
      c.globalAlpha = k * 0.5; ell(c, tx, ty - (40 + k * 10) * s, 20 * s * (0.4 + k * 0.6), 40 * s * (0.4 + k * 0.6)); c.fillStyle = col; c.fill();
    }
    c.globalAlpha = 1;
    if (!b.team && m.viralT > 0) glow(c, px, py - 55 * s, 120 * s, Math.floor(t * 6) % 2 ? '#ff5fd2' : '#ffd23f', 0.55);
    if (b.team && b.buffT > 0) glow(c, px, py - 55 * s, 100 * s, '#ff9a50', 0.5);

    const y = py - lift * s + 6 * s;
    const sq = FEEL.squash ? a.sq : 0;
    const top = helper ? 78 : 128;
    c.globalAlpha = alpha * (b !== this.me && !b.team && this.me && m.coop ? 0.92 : 1);
    const look = b.look ?? 0;
    if (helper) drawHelper(c, { x: px, y, s, dir: a.dir, t: t + b.id, phase: a.phase, run: a.run, mood: won ? 'cheer' : lost ? 'sad' : mood, sq });
    else drawChar(c, { who: b.team ? 'dario' : 'elon', x: px, y, s, dir: a.dir, t, seed: a.blinkSeed, phase: a.phase, run: m.over || b.stuckT > 0 ? 0 : a.run, pose, mood, talk: a.talk > 0 ? t : 0, sq, lean: a.lean, look, air: a.air > 0.5 || lift > 8, flame: b.dashT > 0 ? 1 : (!b.team && m.viralT > 0 ? 0.4 : 0), crew: m.coop ? CREW[b.slot % 4] : undefined });
    c.globalAlpha = 1;
    if (a.flash > 0 && this.flashAmt > 0) glow(c, px, y - 60 * s, 80 * s, '#ffffff', a.flash * 0.7 * this.flashAmt);

    let headY = y - top * s;
    // The haul rides overhead on a hover tray.
    const st = b.stack;
    if (st.length && !m.over) {
      const ss = s * (helper ? 0.85 : 0.95), hat = !b.team && (LOOKS[look]?.hat === 'cowboy' || LOOKS[look]?.hat === 'crown');
      let sy = headY - (hat ? 22 : 8) * s + Math.sin(t * 4 + b.x) * 1.5 * s;
      const tier = b.team ? 0 : tierOf(b.load, b.mods.tierShift);
      const n = Math.min(st.length, m.coop && b !== this.me ? 5 : 8), base = sy;
      if (tier >= 1) glow(c, px, sy - n * 5 * ss, (50 + tier * 14) * ss, ['#fff', '#3dffa0', '#ffc928', '#ff5fd2'][tier], 0.5);
      ell(c, px, sy, 25 * ss, 6.5 * ss); fs(c, b.team ? TEAM[1].main : TEAM[0].main, 3 * ss);
      sy -= 3 * ss;
      for (let i = 0; i < n; i++) {
        const k = st[st.length - n + i], hgt = pieceH(k) * 0.62 * ss, f = (i + 1) / 10;
        const off = (a.sway * f * 1.6 + Math.sin(t * 5 + i * 0.5) * i * 0.25) * ss;
        c.save(); c.translate(px + off, sy - hgt / 2 - 2 * ss); c.scale(ss, ss * 0.8);
        stackPiece(c, k, 0, 0, a.sway * 0.006 * f + ((i * 7) % 3 - 1) * 0.05);
        c.restore();
        sy -= hgt;
      }
      headY = sy - 6 * ss;
      if (b === this.me || (b.boss && b.load >= 6)) {
        const popk = (b === this.me ? 1 + this.hudPop.load * 0.3 : 1) * ss;
        const bx = px - a.dir * 40 * ss, by = base - 8 * ss;
        if (b === this.me && tier > 0) {
          const lab = `×${mulOf(b.load, b.mods.tierShift)}`;
          rr(c, bx - 24 * popk, by - 12 * popk, 48 * popk, 24 * popk, 12 * popk); fs(c, ['#e8f6ff', '#7dffcf', '#ffe14d', '#ff8ae0'][tier], 3 * ss);
          text(c, lab, bx, by + 1, 15 * popk, { font: BODY, weight: 900, fill: INK });
        } else {
          circ(c, bx, by, 13 * popk); fs(c, b.team ? TEAM[1].main : ['#e8f6ff', '#7dffcf', '#ffe14d', '#ff8ae0'][tier], 3 * ss);
          text(c, b.load, bx, by + 1, 14 * popk, { fill: INK });
        }
      }
    }
    a.headY = headY; a.sx = px; a.sy = py;

    // status over heads
    const hy = y - top * s;
    if (!b.team && b.stuckT > 0) {
      for (let i = 0; i < 3; i++) {
        const an = t * 7 + i * TAU / 3, qx = px + Math.cos(an) * 34 * s, qy = hy - 6 * s + Math.sin(an) * 9 * s;
        c.save(); c.translate(qx, qy); c.rotate(an); rr(c, -8 * s, -10 * s, 16 * s, 20 * s, 2); fs(c, '#fff8e8', 2.5 * s); line(c, -4 * s, -3 * s, 4 * s, -3 * s, '#c98', 2 * s); line(c, -4 * s, 3 * s, 4 * s, 3 * s, '#c98', 2 * s); c.restore();
      }
      if (m.coop && m.players.length > 1) this.tag(c, px, headY - 34 * s, b === this.me ? 'Stuck! A teammate can free you' : 'Help! Touch to free', '#7dff6a', INK, 16);
    }
    if (!b.team && b.shields > 0 && !m.over) { circ(c, px, y - 60 * s, 66 * s); fs(c, 'rgba(160,230,255,.12)', 3 * s, 'rgba(190,240,255,.7)'); }
    if (b.team && !m.over) {
      if (b.mood === MOOD.DISTRACT) {
        const bx = px + 44 * s, by = hy + (helper ? -6 : 6) * s;
        rr(c, bx - 24 * s, by - 15 * s, 48 * s, 30 * s, 14 * s); fs(c, '#fff', 3 * s);
        for (let i = 0; i < 3; i++) { circ(c, bx + (i - 1) * 12 * s, by - Math.max(0, Math.sin(t * 12 - i)) * 5 * s, 4.2 * s); fs(c, INK, 0); }
      } else if (b.mood === MOOD.THINK) {
        const h = m.hazards.find(h => h.k === THINK);
        if (h) {
          const k = clamp((m.t - h.t0) / h.warn, 0, 1), bx = px, by = Math.min(headY, hy) - 44 * s;
          circ(c, px + 20 * s, by + 34 * s, 6 * s); fs(c, '#fff', 3 * s);
          rr(c, bx - 62 * s, by - 22 * s, 124 * s, 44 * s, 22 * s); fs(c, '#fff', 3.5 * s);
          c.save(); rr(c, bx - 62 * s, by - 22 * s, 124 * s, 44 * s, 22 * s); c.clip(); c.fillStyle = '#ffc08a'; c.fillRect(bx - 62 * s, by - 22 * s, 124 * s * k, 44 * s); c.restore();
          rr(c, bx - 62 * s, by - 22 * s, 124 * s, 44 * s, 22 * s); fs(c, null, 3.5 * s);
          text(c, 'thinking' + '...'.slice(0, 1 + Math.floor(t * 4) % 3), bx, by + 1, 19 * s, { font: BODY, weight: 800, fill: '#7a2e14' });
          if (this.me && this.me.postCd <= 0 && this.hud) this.tag(c, bx, by - 42 * s, this.touch ? 'POST now!' : `[${this.keyName?.('post') ?? 'E'}] Interrupt!`, '#8fe6ff', INK, 16);
          a.headY = by - 60 * s;
        }
      }
    }
    if (m.coop && !b.team && b !== this.me) {
      const ny = py + 20 * L.cs;
      crewMark(c, b.slot, px, headY - 14 * s, 8 * Math.max(0.8, s));
      if (b.name && !this.noNames) text(c, b.name, px, ny + 4, 13 * clamp(L.s, 0.85, 1.3), { font: BODY, weight: 800, fill: CREW[b.slot % 4], stroke: INK, lw: 4 });
    }
    // boost pips under your own feet
    if (b === this.me && !m.over && this.hud) {
      const n = b.mods.charges, w = 15 * clamp(L.s, 0.8, 1.3), g = 4;
      for (let i = 0; i < n; i++) {
        const x0 = px - (n * (w + g) - g) / 2 + i * (w + g), y0 = py + 14 * L.cs + 4;
        rr(c, x0, y0, w, w * 0.5, 3); fs(c, i < b.charges || m.viralT > 0 ? '#5fe0ff' : 'rgba(20,20,50,.7)', 2.5);
        if (i === b.charges && m.viralT <= 0) { c.fillStyle = 'rgba(95,224,255,.6)'; c.fillRect(x0 + 1, y0 + 1, (w - 2) * (b.recharge / T.boostRechargeSec), w * 0.5 - 2); }
      }
    }
  }

  railUp(h, i) {
    const age = this.m.t - h.t0 - h.warn, left = hazardEnd(h) - this.m.t;
    return easeBack(clamp(age / 0.22 - Math.abs(i - 3.5) * 0.12, 0, 1)) * clamp(left / 0.25, 0, 1);
  }
  // Guardrails are a row of chunky striped bollards, legible from any angle.
  drawRail(c, x, y, i, h) {
    const up = this.railUp(h, i), s = this.L.s * 1.3;
    if (up <= 0.02) return;
    const [px, py] = this.P(x, y);
    c.save(); c.translate(px, py); c.scale(s, s * up);
    ell(c, 0, 0, 17, 8); fs(c, '#4a4060', 3);
    rr(c, -10, -58, 20, 58, 8); fs(c, '#fff3e0', 0);
    c.save(); c.clip(); c.fillStyle = '#ff6a35';
    for (let j = 0; j < 4; j++) { poly(c, [-12, -j * 22 - 4, 12, -j * 22 - 14, 12, -j * 22 - 3, -12, -j * 22 + 7]); c.fill(); }
    c.fillStyle = 'rgba(80,20,10,.18)'; c.fillRect(3, -60, 10, 62); c.restore();
    rr(c, -10, -58, 20, 58, 8); fs(c, null, 3.2);
    circ(c, 0, -62, 7); fs(c, Math.floor(this.t * 4 + i) % 2 ? '#ffe14d' : '#ffb02e', 3);
    c.restore();
  }
  drawRope(c, x0, y0, x1, y1, i, h) {
    const up = Math.min(this.railUp(h, i), this.railUp(h, i + 1)), s = this.L.s;
    if (up <= 0.05) return;
    for (const z of [22, 46]) {
      const A = this.P(x0, y0, z * 1.3 * up), B = this.P(x1, y1, z * 1.3 * up);
      line(c, ...A, ...B, INK, 13 * s); line(c, ...A, ...B, z > 30 ? '#ffcf33' : '#ff7a45', 7.5 * s);
    }
  }
  drawRoll(c, x, y, h) {
    const s = this.L.s, ca = Math.cos(h.a + Math.PI / 2) * h.r, sa = Math.sin(h.a + Math.PI / 2) * h.r;
    const A = this.P(x - ca, y - sa, 22), B = this.P(x + ca, y + sa, 22);
    line(c, ...A, ...B, INK, 50 * s); line(c, ...A, ...B, '#f3e2c0', 42 * s);
    line(c, A[0], A[1] - 9 * s, B[0], B[1] - 9 * s, '#fffaf0', 12 * s);
    const E = A[1] > B[1] ? A : B;
    circ(c, E[0], E[1], 20 * s); fs(c, '#e6cfa4', 3.5 * s);
    c.beginPath(); for (let i = 0; i < 20; i++) { const an = i * 0.6 + this.t * 20, r = i * 0.9 * s; c.lineTo(E[0] + Math.cos(an) * r, E[1] + Math.sin(an) * r); } fs(c, null, 2.5 * s, '#a07a50');
    if (this.fx.r() < 0.5) this.fx.add({ k: 'paper', x, y, z: 30, vx: this.fx.rnd(-150, 150), vy: this.fx.rnd(-150, 150), vz: 200, g: 600, life: 0.6, size: 9, col: '#fff8e8', vr: 9 });
  }
  drawStamp(c, h) {
    const m = this.m, s = this.L.s, dt = m.t - (h.t0 + h.warn);
    const z = dt < 0 ? (-dt / 0.12) * 260 : Math.max(0, dt - 0.15) * 900;
    const [px, py] = this.P(h.x, h.y, z);
    c.save(); c.globalAlpha = clamp(1 - (dt - 0.15) / 0.2, 0, 1); c.translate(px, py); c.scale(s * 1.5, s * 1.5);
    if (dt >= 0 && dt < 0.08) c.scale(1.15, 0.85);
    rr(c, -12, -78, 24, 50, 8); fs(c, '#9a5a34', 3.5);
    circ(c, 0, -84, 18); fs(c, '#c0703e', 3.5);
    rr(c, -40, -34, 80, 26, 7); fs(c, '#7a4428', 3.5);
    rr(c, -36, -10, 72, 12, 3); fs(c, '#ff4a36', 3.5);
    c.restore();
  }

  drawAir(c) {
    const m = this.m, L = this.L, s = L.s, fx = this.fx;
    // posts
    for (const p of m.posts) {
      const [px, py] = this.P(p.x, p.y, 62);
      const [vx, vy] = this.V(p.vx, p.vy), l = Math.hypot(vx, vy) || 1;
      for (let i = 1; i < 5; i++) { c.globalAlpha = 0.35 - i * 0.07; circ(c, px - vx / l * i * 20 * s, py - vy / l * i * 20 * s, (16 - i * 2.5) * s); fs(c, '#8fe6ff', 0); }
      c.globalAlpha = 1;
      glow(c, px, py, 60 * s, '#40c8ff', 0.6);
      const str = POSTS[p.line % POSTS.length], z = 19 * clamp(s, 0.75, 1.4);
      c.font = `800 ${z}px ${BODY}`;
      const w = c.measureText(str).width + z * 2.4, h = z * 1.9;
      c.save(); c.translate(px, py); c.rotate(Math.sin(this.t * 30) * 0.06);
      rr(c, -w / 2, -h / 2, w, h, h * 0.4); fs(c, '#fff', 3.5);
      circ(c, -w / 2 + z * 0.85, 0, z * 0.42); fs(c, '#22a8ff', 0);
      poly(c, [-w / 2 + z * 0.65, 0, -w / 2 + z * 0.8, z * 0.16, -w / 2 + z * 1.07, -z * 0.15], false); fs(c, null, z * 0.13, '#fff');
      text(c, str, z * 0.5, 1, z, { font: BODY, weight: 800, fill: INK });
      c.restore();
    }
    for (const f of fx.flyers) {
      if (f.t < 0) continue;
      const k = f.t / f.dur, e = k * k * (3 - 2 * k) ;
      const x1 = f.to ? f.to.x : f.x1, y1 = f.to ? f.to.y : f.y1;
      const at = q => this.P(lerp(f.x0, x1, q), lerp(f.y0, y1, q), lerp(f.z0, f.z1, q) + Math.sin(q * Math.PI) * f.arc);
      const [px, py] = at(e);
      if (f.k === 'rocket') { const [qx, qy] = at(Math.min(1, e + 0.03)); miniRocket(c, px, py, Math.atan2(qy - py, qx - px), s * 1.4, this.t); glow(c, px, py, 40 * s, '#ffb02e', 0.5); continue; }
      if (f.arc > 120) { const [qx, qy] = at(Math.max(0, e - 0.12)); c.globalAlpha = 0.5; line(c, qx, qy, px, py, '#ff8ae0', 8 * s); c.globalAlpha = 1; }
      c.save(); c.translate(px, py); c.scale(L.cs * f.s, L.cs * f.s); stackPiece(c, f.k, 0, 0, k * 5); c.restore();
    }
    for (const p of fx.parts) {
      const k = p.life / p.max, [px, py] = this.P(p.x, p.y, p.z), z = p.size * s;
      switch (p.k) {
        case 'puff': c.globalAlpha = k * 0.7; circ(c, px, py, z * (1.5 - k * 0.7)); c.fillStyle = p.col; c.fill(); break;
        case 'spark': { c.globalAlpha = Math.min(1, k * 2); const [vx, vy] = this.V(p.vx, p.vy); line(c, px, py, px - vx * 0.04 * s, py - vy * 0.04 * s, p.col, z * 0.7 * k + 1); break; }
        case 'conf': case 'paper':
          c.globalAlpha = Math.min(1, k * 3); c.save(); c.translate(px, py); c.rotate(p.rot); c.scale(1, Math.cos(p.rot * 1.3));
          c.fillStyle = p.col; if (p.k === 'paper') { c.fillRect(-z * 0.7, -z, z * 1.4, z * 2); c.strokeStyle = 'rgba(60,40,40,.5)'; c.lineWidth = 1; c.strokeRect(-z * 0.7, -z, z * 1.4, z * 2); } else c.fillRect(-z * 0.6, -z * 0.35, z * 1.2, z * 0.7);
          c.restore(); break;
        case 'star': c.globalAlpha = Math.min(1, k * 2); star(c, px, py, z * 1.2, z * 0.55, 5, p.rot); fs(c, p.col, 2); break;
        default: c.globalAlpha = k; circ(c, px, py, z * k); c.fillStyle = p.col; c.fill();
      }
    }
    c.globalAlpha = 1;
    if (this.hideWords) return;
    // speech bubbles
    for (const b of this.bubbles) {
      const who = b.who === 'dario' ? m.boss : this.speaker();
      if (!who || this.noBubbles || (who.team && who.mood === MOOD.THINK)) continue;
      const a = this.actor(who);
      if (a.sx === undefined) continue;
      this.bubble(c, a.sx, Math.min(a.headY, a.sy - 110 * L.cs) - 14 * s, b);
    }
    for (const w of m.over && m.endT > 0.3 ? [] : fx.words) {
      const k = 1 - w.life / w.max, [px, py] = this.P(w.x, w.y, (w.z * 1.05 + 30) * (L.cs / s) + easeOut(k) * 40);
      const sc = k < 0.2 ? easeBack(k / 0.2) : 1, z = w.size * clamp(s, 0.72, 1.4) * sc;
      if (z < 2) continue;
      c.globalAlpha = clamp(w.life / 0.25, 0, 1);
      const x = clamp(px, z * 3, L.w - z * 3), y = Math.max(this.hud && !this.cam.follow ? (this.hudBottom ?? 0) + z * 0.6 : z, py);
      text(c, w.s, x, y, z, { fill: w.col, stroke: INK, lw: z * 0.26, drop: z * 0.1 });
      if (w.sub) text(c, w.sub, x, y + z * 0.95, z * 0.58, { font: BODY, weight: 900, fill: '#fff', stroke: INK, lw: z * 0.2 });
    }
    c.globalAlpha = 1;
  }

  bubble(c, x, y, b) {
    const L = this.L, z = 17 * clamp(L.s * 1.05, 0.78, 1.5) * (this.prefs.big ? 1.15 : 1);
    const k = easeBack(clamp((b.max - b.life) / 0.18, 0, 1));
    c.font = `700 ${z}px ${BODY}`;
    const lines = wrap(c, b.s, z * 12);
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + z * 1.4, h = lines.length * z * 1.25 + z * 0.8;
    const bx = clamp(x, w / 2 + 8, L.w - w / 2 - 8);
    let by = y - h - z * 0.6;
    const minY = this.hud ? (this.hudBottom ?? 100) : 8;
    let side = 0;
    if (by < minY) {
      // No headroom: sit beside the speaker.
      by = Math.max(minY, y - h * 0.2); side = x < L.w / 2 ? 1 : -1;
    }
    if (side) {
      const nx = clamp(x + side * (w / 2 + 50 * L.cs), w / 2 + 8, L.w - w / 2 - 8);
      return this.bubbleBox(c, nx, by, w, h, z, k, b, lines, x + side * 34 * L.cs, by + h * 0.6, side);
    }
    this.bubbleBox(c, bx, by, w, h, z, k, b, lines, x, by + h, 0);
  }
  bubbleBox(c, bx, by, w, h, z, k, b, lines, x, y, side) {
    c.save(); c.globalAlpha = clamp(b.life / 0.2, 0, 1);
    c.translate(x, y); c.scale(k, k); c.translate(-x, -y);
    const col = b.who === 'dario' ? '#fff1e2' : '#eafaff';
    const tail = side ? [bx - side * (w / 2 - 6), y - z * 0.5, x, y + z * 0.5, bx - side * (w / 2 - 6), y + z * 0.4]
      : [clamp(x, bx - w / 2 + z, bx + w / 2 - z) - z * 0.5, by + h - 4, x, by + h + z * 0.8, clamp(x, bx - w / 2 + z, bx + w / 2 - z) + z * 0.6, by + h - 4];
    rr(c, bx - w / 2, by + 4, w, h, z * 0.8); fs(c, 'rgba(20,10,40,.35)', 0);
    poly(c, tail); fs(c, col, 6);
    rr(c, bx - w / 2, by, w, h, z * 0.8); fs(c, col, 3);
    poly(c, tail); fs(c, col, 0);
    lines.forEach((l, i) => text(c, l, bx, by + z * 0.4 + z * 0.65 + i * z * 1.25, z, { font: BODY, weight: 700, fill: INK }));
    c.restore();
  }

  drawViralFrame(c) {
    const L = this.L, m = this.m;
    let a = this.viralA * (0.35 + 0.65 * this.flashAmt);
    if (m.viralT > 0 && m.viralT < T.viralWarnSec && this.flashAmt > 0.3) a *= 0.5 + 0.5 * Math.sin(this.t * 18);
    const hue = (this.t * 120) % 360, e = 70 * L.u + 20;
    c.save(); c.globalAlpha = a * 0.55;
    const g = (x0, y0, x1, y1, rx, ry, rw, rh, hh) => { c.fillStyle = lin(c, x0, y0, x1, y1, `hsla(${hh},100%,60%,.8)`, `hsla(${hh},100%,60%,0)`); c.fillRect(rx, ry, rw, rh); };
    g(0, 0, e, 0, 0, 0, e, L.h, hue); g(L.w, 0, L.w - e, 0, L.w - e, 0, e, L.h, hue + 120);
    g(0, L.h, 0, L.h - e, 0, L.h - e, L.w, e, hue + 240); g(0, 0, 0, e, 0, 0, L.w, e, hue + 60);
    c.restore();
  }
}
