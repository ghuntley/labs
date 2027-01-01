// Renders a run and turns simulation events into motion, particles and juice.
import { C, DISPLAY, BODY, TAU, clamp, lerp, outCubic, inCubic, outBack, inOut, rr, fs, box, circ, ell, poly, line, curve, slab,
  font, text, para, wrap, icon, heartPath, star, maple, person, robot, shredder, tray, mug, LOOKS, MATE_LOOKS, SEAT_COLORS } from './art.js';
import { paintBack, paintDesk, weather, villain, MOODS } from './scene.js';
import { T, F, FX, ON } from './tuning.js';
import { RULES, CLAIMS, SOURCES } from './rules.js';
import { CLIENTS, BOSS, VILLAINS, SHIFTS } from './cast.js';
import { focused, mult, zoneNeed, canPass, rng } from './sim.js';
import { LOG } from './firm.js';

const KIND = {
  post: { band: '#3d7be0', dark: '#27479c', label: 'POST', face: '#ffffff' },
  chat: { band: '#f08a24', dark: '#b85e10', label: 'GROUP CHAT', face: '#fffaf0' },
  clip: { band: '#ec4f8b', dark: '#a82a5e', label: 'GOING VIRAL', face: '#fff5f9' },
  bot: { band: '#8a5cf0', dark: '#5530a8', label: 'AI ANSWER', face: '#f6f2ff' },
  thread: { band: '#159aa8', dark: '#0d6a75', label: 'THREAD', face: '#f2fcfc' },
};
const WHY = {
  filed: ['That was bad advice!', C.red], shredded: ['That advice was sound!', C.red],
  timeout: ['Too slow! Your client believed it.', C.red], review: ['A mistake slipped through.', C.red],
  overload: ['OmniSure overloaded your client!', C.red],
};
const ATTACK = { volley: 'Double Answer', single: 'Quick Take', review: 'Wall of Text', overload: 'Overconfidence Overload', thread: 'Endless Thread' };
const fmt = n => Math.round(n).toLocaleString('en-CA');
const short = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(Math.round(n));

export function layout(cw, ch, safe = {}) {
  const portrait = cw / ch < 1.05;
  let w, h, k;
  if (portrait) { k = Math.min(cw / 420, ch / 800); w = cw / k; h = ch / k; }
  else { k = Math.min(cw / 1180, ch / 720); w = cw / k; h = ch / k; }
  const top = (safe.t ?? 0) / k, bot = (safe.b ?? 0) / k;
  const L = { portrait, w, h, k, top, bot, cw, ch };
  if (portrait) {
    const extra = Math.max(0, h - 800 - top - bot);
    L.hudY = top;
    L.firmY = top + 58;
    L.sceneY = top + 104;
    L.sceneH = 140 + Math.min(160, extra * 0.45);
    L.deskY = L.sceneY + L.sceneH;
    const by = h - bot - 90;
    const memoH = 3 * 34 + 8 + Math.min(30, extra * 0.2);
    L.memo = { x: 12, y: by - 14 - memoH, w: w - 24, h: memoH };
    L.tickY = L.memo.y - 22;
    const y0 = L.deskY + 28, room = L.tickY - 24 - y0;
    const cardH = Math.min(190, (room - 18) / 2);
    const cw2 = Math.min(w - 28, 480);
    L.cardW = cw2; L.cardH = cardH;
    const pad = (room - cardH * 2 - 18) / 2;
    L.lanes = [{ x: w / 2, y: y0 + pad + cardH / 2 }, { x: w / 2, y: y0 + pad + cardH * 1.5 + 18 }];
    L.btn = { shred: { x: 12, y: by, w: w / 2 - 18 - 62, h: 76 }, file: { x: w / 2 + 68, y: by, w: w / 2 - 18 - 62, h: 76 },
      look: { x: w / 2 - 60, y: by, w: 56, h: 76 }, pass: { x: w / 2 + 4, y: by, w: 56, h: 76 } };
    L.client = { x: w * 0.76, y: L.deskY + 6, s: Math.min(1.1, L.sceneH / 250) };
    L.bot = { x: w * 0.22, y: L.sceneY + L.sceneH * 0.5, s: Math.min(0.9, L.sceneH / 310) };
    L.stage = { x: 10, y: y0 - 6, w: w - 20, h: cardH * 2 + 28 };
  } else {
    const extra = h - 720;
    L.hudY = top + 4;
    L.deskY = h - 196 - bot;
    L.firmY = top + 70;
    const side = clamp(w * 0.2, 230, 330);
    L.cardW = Math.min(640, w - side * 2 - 20);
    L.cardH = 150 + Math.min(30, extra * 0.2);
    const areaTop = L.firmY + 62, areaBot = L.deskY - 44;
    const mid = (areaTop + areaBot) / 2, gap = 22;
    L.lanes = [{ x: w / 2, y: mid - L.cardH / 2 - gap / 2 }, { x: w / 2, y: mid + L.cardH / 2 + gap / 2 }];
    L.stage = { x: w / 2 - L.cardW / 2 - 20, y: areaTop - 8, w: L.cardW + 40, h: areaBot - areaTop + 30 };
    L.tickY = L.deskY - 22;
    L.client = { x: w - side / 2 - 6, y: L.deskY + 8, s: clamp(side / 250, 0.95, 1.2) };
    L.bot = { x: side / 2 + 6, y: areaTop + 78, s: 0.8 };
    const by = L.deskY + 44, bh = 132;
    const bw = clamp(w * 0.17, 190, 250);
    L.btn = { shred: { x: 24, y: by, w: bw, h: bh }, file: { x: w - 24 - bw, y: by, w: bw, h: bh },
      look: { x: w - 24 - bw - 112, y: by, w: 98, h: 62 }, pass: { x: w - 24 - bw - 112, y: by + 70, w: 98, h: 62 } };
    const mx = 24 + bw + 22;
    L.memo = { x: mx, y: by - 2, w: L.btn.look.x - 20 - mx, h: bh + 4 };
  }
  L.compact = !portrait && k < 0.75;
  if (L.compact) {
    // Phones held sideways: trade desk height for thumb-sized targets.
    L.deskY = h - 214 - bot;
    const by = L.deskY + 36, bh = 164, bw = 270, tw = 124;
    L.btn = { shred: { x: 16, y: by, w: bw, h: bh }, file: { x: w - 16 - bw, y: by, w: bw, h: bh },
      look: { x: w - 16 - bw - tw * 2 - 28, y: by, w: tw, h: bh }, pass: { x: w - 16 - bw - tw - 14, y: by, w: tw, h: bh } };
    const mx = 16 + bw + 18;
    L.memo = { x: mx, y: by, w: L.btn.look.x - 18 - mx, h: bh };
    L.client.y = L.deskY + 8; L.client.s *= 0.95; L.tickY = L.deskY - 22;
    L.cardH = 146;
    const mid = (L.firmY + 58 + L.deskY - 40) / 2;
    L.lanes = [{ x: w / 2, y: mid - 82 }, { x: w / 2, y: mid + 82 }];
    L.stage = { ...L.stage, y: L.firmY + 52, h: L.deskY - 40 - L.firmY - 52 };
  }
  const ps = Math.max(portrait ? 46 : 50, 46 / k);
  L.btn.pause = { x: w - ps - (portrait ? 8 : 16), y: L.hudY + (portrait ? 6 : 8), w: ps, h: Math.min(ps, portrait ? 50 : 80) * (L.compact ? 1 : 0.96) };
  return L;
}

export class View {
  constructor(canvas) {
    this.cv = canvas; this.x = canvas.getContext('2d');
    this.fx = { shake: 0.6, flash: 0.6, motion: 1 };
    this.r = rng(99);
    this.t = 0;
    this.cam = { x: 0, y: 0, z: 1, rot: 0 };
    this.camTo = null;
    this.keys = true;
    this.reset();
  }
  reset() {
    this.parts = []; this.pops = []; this.flyers = []; this.vis = new Map(); this.coins = [];
    this.trauma = 0; this.stop = 0; this.slow = 0; this.kick = 0;
    this.shown = 0; this.scoreBump = 0; this.ghost = 0; this.ghostT = 0; this.heartHit = 0;
    this.cl = { mood: 'idle', t: 0, hop: 0, v: 0, sq: 0, sqv: 0, say: '', sayT: 0 };
    this.rb = { mood: 'smug', t: 0, sq: 0, sqv: 0, talk: 0, say: '', sayT: 0, g: 0, dx: 0 };
    this.chomp = 0; this.bump = 0; this.stack = 0; this.pile = 0.2;
    this.press = { shred: 0, file: 0, look: 0, pass: 0 };
    this.deny = { look: 0, pass: 0, shred: 0, file: 0 };
    this.tick = null; this.banner = null; this.toasts = [];
    this.mateFx = {}; this.vHit = 0; this.vGhost = 1; this.bossGhost = 1; this.bossFlash = 0;
    this.drag = null; this.flashA = 0; this.zoneA = 0; this.memoGlow = {};
    this.hits = [];
  }

  resize(cw, ch, dpr, safe) {
    this.cv.width = Math.round(cw * dpr); this.cv.height = Math.round(ch * dpr);
    this.dpr = dpr;
    this.L = layout(cw, ch, safe);
    this.cache = {};
  }
  layer(name, mood) {
    const key = name + mood;
    if (!this.cache[key]) {
      const c = document.createElement('canvas');
      const s = Math.min(this.dpr * this.L.k, 2);
      c.width = Math.ceil(this.L.w * s); c.height = Math.ceil(this.L.h * s);
      const x = c.getContext('2d'); x.scale(s, s);
      (name === 'b' ? paintBack : paintDesk)(x, this.L, mood);
      for (const k in this.cache) if (k[0] === name) delete this.cache[k];
      this.cache[key] = c;
    }
    return this.cache[key];
  }

  // ───────── helpers
  rnd(a = 0, b = 1) { return a + this.r() * (b - a); }
  lanePos(g, card) {
    const L = this.L;
    const single = !g.boss && (card.lesson || (g.cards.length <= 1 && g.dealt <= g.def.soloCards && card.lane === 0));
    if (single) return { x: L.w / 2, y: (L.lanes[0].y + L.lanes[1].y) / 2 };
    return L.lanes[card.lane];
  }
  cardPos(card) { const v = this.vis.get(card.uid); return v ? { x: v.x, y: v.y } : this.L.lanes[card.lane]; }
  btnC(n) { const b = this.L.btn[n]; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
  burst(x, y, n, o = {}) {
    if (!ON.particles) return;
    n = Math.round(n * (this.fx.motion ? 1 : 0.4));
    for (let i = 0; i < n && this.parts.length < FX.maxParticles; i++) {
      const a = (o.a ?? 0) + this.rnd(-1, 1) * (o.spread ?? Math.PI), sp = this.rnd(0.3, 1) * (o.sp ?? 420);
      this.parts.push({ x: x + this.rnd(-1, 1) * (o.jit ?? 10), y: y + this.rnd(-1, 1) * (o.jit ?? 10), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up ?? 0),
        life: 0, max: (o.life ?? FX.particleLifeSec) * this.rnd(0.6, 1.3), s: (o.s ?? 7) * this.rnd(0.6, 1.4), rot: this.rnd(0, TAU), vr: this.rnd(-12, 12),
        col: o.cols ? o.cols[i % o.cols.length] : o.col ?? C.gold, k: o.k ?? 'dot', g: o.g ?? 700, drag: o.drag ?? 2.5 });
    }
  }
  pop(s, x, y, o = {}) { this.pops.push({ s, x, y, t: 0, max: o.max ?? 1, size: o.size ?? 34, col: o.col ?? '#fff', vy: o.vy ?? -60, rot: o.rot ?? this.rnd(-0.08, 0.08) }); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  say(who, s, t = 1.8) { who.say = s; who.sayT = t; }
  mood(who, m, t = 1.1) { who.mood = m; who.t = t; }
  any(list) { return list[Math.floor(this.r() * list.length)]; }
  confetti(n = 80) {
    for (let i = 0; i < 2; i++) this.burst(i ? this.L.w : 0, this.L.h * 0.7, n / 2, { a: i ? -2.3 : -0.84, spread: 0.4, sp: 1100, k: 'conf', cols: [C.red, C.gold, C.green, C.blue, C.pink, '#fff'], life: 2.2, g: 600, drag: 1.6, s: 8 });
  }

  // ───────── events from the simulation
  on(e, g) {
    const L = this.L, cl = CLIENTS[g.def.client];
    switch (e.type) {
      case 'shift': {
        const keep = this.shown; this.reset(); this.shown = Math.min(keep, g.score);
        this.ghost = g.hearts; this.say(this.cl, cl.hello, 3.2);
        if (g.boss) this.say(this.rb, BOSS.intro, 3);
        break;
      }
      case 'go': this.kick = 1; break;
      case 'deal': {
        const p = this.lanePos(g, e.card);
        const from = e.card.from ? this.matePos(0) : { x: L.bot.x, y: L.bot.y };
        this.vis.set(e.card.uid, { x: from.x, y: from.y, tx: p.x, ty: p.y, ox: 0, vx: 0, s: 0.2, t: 0, wob: 0, flip: 0 });
        this.rb.talk = 0.6; this.rb.g = 1; this.rb.sqv = 3;
        if (e.card.kind === 'bot' && this.r() < 0.5 && !e.card.lesson) this.say(this.rb, g.boss ? this.any(BOSS.taunts) : e.card.opener, 1.3);
        if (e.card.gold) this.burst(from.x, from.y, 20, { k: 'star', col: C.gold });
        break;
      }
      case 'next': { const v = this.vis.get(e.card.uid); if (v) { v.flip = 1; v.ox *= 0.3; v.vx = 0; } break; }
      case 'right': {
        const p = this.cardPos(e.card), v = this.vis.get(e.card.uid);
        this.fly(e.card, p, v, e.approve, true);
        if (e.card.part === e.card.parts - 1) this.vis.delete(e.card.uid);
        const dir = e.approve ? 1 : -1;
        this.press[e.approve ? 'file' : 'shred'] = 1;
        if (ON.hitStop) this.stop = e.card.gold || e.tag === 'clutch' ? FX.heavyStopSec : FX.hitStopSec;
        this.shake(e.card.gold ? 0.4 : FX.traumaHit * (e.approve ? 0.6 : 1));
        this.burst(p.x + dir * L.cardW * 0.3, p.y, FX.particles, { a: dir > 0 ? 0 : Math.PI, spread: 1.1, sp: 600, k: e.approve ? 'star' : 'strip',
          cols: e.approve ? [C.green, '#9ff0c0', C.gold] : [C.paper, C.red, '#ffb3a0'] });
        const px = clamp(p.x + dir * L.cardW * 0.18, 90, L.w - 90);
        this.pop('+' + fmt(e.pts), px, p.y - (e.tag ? 22 : 10), { col: e.card.gold || g.zone > 0 ? C.gold : '#fff', size: L.portrait ? 32 : 40 });
        if (e.tag) this.pop(e.tag === 'sharp' ? 'SHARP!' : 'CLOSE CALL!', px, p.y + (L.portrait ? 22 : 30), { col: e.tag === 'sharp' ? C.cyan : '#ff9f43', size: L.portrait ? 22 : 28, max: 1.1, vy: -50 });
        for (let i = 0; i < (e.card.gold ? 8 : 3); i++) this.coins.push({ x: p.x + this.rnd(-40, 40), y: p.y + this.rnd(-20, 20), t: -i * 0.05, sx: 0, sy: 0 });
        this.mood(this.cl, 'happy', 0.9); this.cl.v = 260; this.cl.sqv = -2;
        if (this.r() < 0.3) this.say(this.cl, this.any(cl.good), 1.3);
        if (!e.approve && e.card.kind === 'bot') { this.mood(this.rb, 'hurt', 0.7); this.rb.sqv = 5; this.rb.dx = -20; }
        const rule = RULES[CLAIMS[e.card.claim].rule];
        this.tick = { s: rule.memo, ok: true, t: 0, head: e.approve ? 'Filed.' : 'Shredded.' };
        this.memoGlow[rule.index] = 1;
        if (e.streak > 0 && e.streak % 5 === 0) this.pop(`${e.streak} IN A ROW!`, L.w / 2, L.portrait ? L.deskY + 10 : L.stage.y + 10, { col: C.gold, size: L.portrait ? 30 : 44, max: 1.4, vy: -20 });
        break;
      }
      case 'wrong': {
        if (e.card) {
          const p = this.cardPos(e.card), v = this.vis.get(e.card.uid);
          this.fly(e.card, p, v, e.approve ?? true, false);
          if (e.card.part === e.card.parts - 1) this.vis.delete(e.card.uid);
          if (e.approve !== null) this.press[e.approve ? 'file' : 'shred'] = 1;
          this.burst(p.x, p.y, 18, { col: e.blocked ? C.cyan : C.red, k: 'strip', sp: 500 });
        }
        this.drag = null;
        if (ON.hitStop) this.stop = FX.heavyStopSec;
        this.shake(e.blocked ? 0.25 : FX.traumaMiss);
        this.flashA = e.blocked ? 0 : 1;
        this.mood(this.cl, e.blocked ? 'worry' : 'shock', 1.6); this.cl.sqv = 4;
        this.say(this.cl, e.blocked ? 'Phew, covered!' : this.any(cl.bad), 1.8);
        this.mood(this.rb, 'happy', 1.4);
        if (!e.blocked) { this.ghostT = FX.ghostHoldSec; this.heartHit = 1; }
        this.tick = null;
        break;
      }
      case 'fumble': case 'lapse': {
        const p = this.cardPos(e.card), v = this.vis.get(e.card.uid);
        this.flyers.push({ card: e.card, x: p.x, y: p.y, ox: v?.ox ?? 0, t: 0, mode: 'drop', ok: false });
        if (e.card.part === e.card.parts - 1) this.vis.delete(e.card.uid);
        const rule = RULES[CLAIMS[e.card.claim].rule];
        this.pop(e.type === 'lapse' ? 'MISSED' : 'OOPS', p.x, p.y, { col: '#ffcf9f', size: 30 });
        this.tick = { s: rule.memo, ok: false, t: 0, head: e.type === 'lapse' ? (e.card.from ? 'Lapsed.' : 'Missed good advice.') : 'No harm done.' };
        break;
      }
      case 'pass': {
        const p = this.cardPos(e.card);
        this.flyers.push({ card: e.card, x: p.x, y: p.y, ox: 0, t: 0, mode: 'pass' });
        this.vis.delete(e.card.uid); this.press.pass = 1;
        this.burst(p.x, p.y, 10, { col: '#fff', a: -Math.PI / 2, spread: 0.8 });
        break;
      }
      case 'lookup': {
        this.press.look = 1;
        const b = this.btnC('look');
        this.burst(b.x, b.y, 12, { col: C.cyan, k: 'star', sp: 300, g: 0 });
        if (e.card) { const v = this.vis.get(e.card.uid); if (v) v.wob = 0.5; }
        break;
      }
      case 'refuse':
        if (e.what === 'judge') { this.deny.shred = this.deny.file = 0.6; } else if (this.deny[e.what] !== undefined) this.deny[e.what] = 1;
        break;
      case 'nudge': { const v = this.vis.get(e.card.uid); if (v) { v.wob = 1; } this.nudgeT = 1; break; }
      case 'heal': this.pop('+♥', this.heartX(g.hearts - 1, g), L.hudY + 70, { col: '#ff8fa3', size: 28 }); this.burst(this.heartX(g.hearts - 1, g), L.hudY + 32, 12, { col: '#ff6b81', k: 'heart', sp: 200 }); break;
      case 'charge': { const b = this.btnC('look'); this.pop('+1', b.x, b.y - 40, { col: C.cyan, size: 24 }); break; }
      case 'sweep': this.pop(`CLEAN SWEEP +${e.pts}`, L.w / 2, this.cardPos(e.card).y - 60, { col: C.cyan, size: L.portrait ? 26 : 36, max: 1.4 }); break;
      case 'zone':
        if (e.on) { this.banner = { s: 'IN THE ZONE!', sub: 'Double points · slower fuses', t: 0, max: 1.6, col: C.gold }; this.burst(L.w / 2, L.h / 2, 40, { k: 'star', cols: [C.gold, '#fff3b0'], sp: 800, g: 200 }); this.kick = 1; }
        break;
      case 'review': this.rb.talk = 1.2; this.rb.g = 1; this.say(this.rb, 'Here’s a comprehensive answer!', 1.8); break;
      case 'reviewed': {
        const rv = e.review;
        if (rv.perfect) { this.pop(`FLAWLESS +${fmt(rv.pts)}`, L.w / 2, L.stage.y + 20, { col: C.gold, size: L.portrait ? 30 : 44, max: 1.5 }); this.burst(L.w / 2, L.stage.y + L.stage.h / 2, 36, { k: 'star', cols: [C.gold, C.green, '#fff'], sp: 700 }); this.mood(this.rb, 'hurt', 1.5); this.mood(this.cl, 'cheer', 1.4); this.shake(0.35); }
        else if (rv.pts) this.pop('+' + fmt(rv.pts), L.w / 2, L.stage.y + 20, { size: 32 });
        break;
      }
      case 'reward':
        if (e.kind === 'cover') { this.burst(L.client.x, L.client.y - 120 * L.client.s, 16, { col: C.cyan, sp: 260, g: 0 }); }
        break;
      case 'wind': this.mood(this.rb, 'charge', T.bossTelegraphSec); this.rb.g = 1; this.say(this.rb, ATTACK[e.attack] + '!', 1.3); break;
      case 'attack': this.shake(0.25); this.rb.sqv = -5; if (e.attack === 'overload') this.banner = { s: 'OVERLOAD!', sub: `Land ${T.overloadNeed} right calls to break it`, t: 0, max: 1.5, col: '#ff6b6b' }; break;
      case 'bossHit': {
        this.mood(this.rb, 'hurt', 0.6); this.rb.sqv = 6; this.bossFlash = 1; this.rb.dx = -26;
        const b = this.botPos(g);
        this.burst(b.x, b.y, 10 + e.n * 8, { cols: [C.cyan, C.violet, '#fff'], k: 'spark', sp: 500, g: 300 });
        if (this.r() < 0.3) this.say(this.rb, this.any(BOSS.hurt), 1.2);
        break;
      }
      case 'bossPhase': this.banner = { s: 'MAXIMUM CONFIDENCE', sub: BOSS.phase2, t: 0, max: 1.8, col: '#ff6b6b' }; this.shake(0.6); break;
      case 'overloadBroken': this.banner = { s: 'OVERLOAD BROKEN!', sub: `+${e.pts} · heavy damage`, t: 0, max: 1.5, col: C.cyan }; this.shake(0.6); if (ON.slowMo) this.slow = 0.5; break;
      case 'overloadHit': this.shake(0.8); break;
      case 'bossDown': {
        if (ON.slowMo) this.slow = FX.slowMoSec * 1.4;
        this.shake(1); this.vis.clear();
        const b = this.botPos(g);
        this.burst(b.x, b.y, 70, { cols: [C.cyan, C.violet, C.gold, '#fff'], k: 'conf', sp: 900, life: 1.6 });
        this.say(this.rb, BOSS.defeat, 3); this.mood(this.cl, 'cheer', 9); this.say(this.cl, cl.bye, 3);
        this.confetti(120);
        break;
      }
      case 'outro': this.mood(this.cl, 'cheer', 9); this.say(this.cl, cl.bye, 3); this.confetti(70); this.tick = null; break;
      case 'lost': this.mood(this.cl, 'sad', 99); this.mood(this.rb, 'happy', 99); this.vis.clear(); break;
    }
  }
  fly(card, p, v, approve, ok) {
    this.flyers.push({ card, x: p.x + (v?.ox ?? 0), y: p.y, ox: 0, t: 0, mode: approve ? 'file' : 'shred', ok, stamp: true });
  }

  onFirm(e, g, office) {
    const L = this.L;
    const mate = s => { const i = office.mates().findIndex(m => m.s === s); return i; };
    const fx = s => (this.mateFx[s] ??= { hop: 0, mood: 'idle', t: 0 });
    const toast = (s, col = '#fff', ic = 'people') => { this.toasts.push({ s, col, ic, t: 0 }); if (this.toasts.length > 3) this.toasts.shift(); };
    const V = VILLAINS[office.w.villain];
    switch (e.k) {
      case LOG.HIT: {
        this.vHit = 1;
        const i = mate(e.s);
        if (!e.mine && i >= 0) { Object.assign(fx(e.s), { hop: 1, mood: 'happy', t: 0.8 }); const m = this.matePos(i); this.coins.push({ x: m.x, y: m.y, t: 0, foe: true, col: SEAT_COLORS[office.mates()[i].c] }); }
        else if (e.mine) this.coins.push({ x: L.w / 2, y: L.lanes[0].y, t: -0.1, foe: true, col: C.gold });
        break;
      }
      case LOG.MISS: if (!e.mine) Object.assign(fx(e.s), { hop: 0.4, mood: 'shock', t: 0.9 }); break;
      case LOG.PASS:
        if (e.mine) toast(`Passed to ${e.whom}`, '#bfe3ff', 'plane');
        else if (e.toMe) toast(`${e.who} passed you a file!`, '#bfe3ff', 'plane');
        break;
      case LOG.ASSIST:
        if (e.mine || e.toMe) { toast(e.mine ? `Assist for ${e.whom}! +${e.pts}` : `${e.who} nailed your file! +${e.pts}`, '#9ff0c0', 'check'); Object.assign(fx(e.mine ? e.o : e.s), { hop: 1, mood: 'cheer', t: 1.2 }); }
        break;
      case LOG.FUMBLE: if (e.toMe) toast(`${e.who} fumbled that one`, '#ffcf9f', 'x'); break;
      case LOG.COVER:
        if (e.toMe) toast(`${e.who} has you covered! +Shield`, C.cyan, 'shield');
        else if (e.mine) toast(`Your streak shields ${e.whom}`, C.cyan, 'shield');
        break;
      case LOG.SURGE: toast(`${V.surge}! Land ${e.v} right calls together`, '#ff9f9f', 'bolt'); break;
      case LOG.BROKE: this.banner = { s: 'SURGE SMASHED!', sub: e.pts ? `Teamwork +${e.pts} · +1 lookup` : 'Teamwork!', t: 0, max: 1.5, col: '#9ff0c0' }; this.vHit = 2; break;
      case LOG.LANDED: toast(`${V.name} recovered some hype`, '#ffcf9f', 'up'); this.shake(0.2); break;
      case LOG.WON: {
        this.banner = { s: `${V.name.toUpperCase()} DOWN!`, sub: e.pts ? `Firm victory +${e.pts} · +1 heart` : 'Firm victory!', t: 0, max: 2, col: C.gold };
        const f = this.foePos(); this.burst(f.x, f.y, 40, { k: 'conf', cols: [C.gold, C.pink, C.cyan, '#fff'], sp: 600, life: 1.2 });
        for (const m of office.mates()) Object.assign(fx(m.s), { hop: 1, mood: 'cheer', t: 1.6 });
        break;
      }
    }
  }

  // ───────── per-frame
  timeScale(dt) {
    if (this.stop > 0) { this.stop -= dt; return 0; }
    if (this.slow > 0) { this.slow -= dt; return lerp(1, FX.slowMoScale, clamp(this.slow / 0.3)); }
    return 1;
  }

  update(dt, g, office) {
    this.t += dt;
    const L = this.L;
    const ease = k => 1 - Math.exp(-k * dt);
    this.trauma = Math.max(0, this.trauma - FX.traumaDecayPerSec * dt);
    for (const k of ['kick', 'chomp', 'bump', 'scoreBump', 'heartHit', 'flashA', 'bossFlash', 'nudgeT']) this[k] = Math.max(0, (this[k] ?? 0) - dt * (k === 'chomp' ? 2 : 3.5));
    this.vHit = Math.max(0, this.vHit - dt * 4);
    for (const k in this.press) this.press[k] = Math.max(0, this.press[k] - dt * 6);
    for (const k in this.deny) this.deny[k] = Math.max(0, this.deny[k] - dt * 3);
    for (const k in this.memoGlow) this.memoGlow[k] = Math.max(0, this.memoGlow[k] - dt * 1.5);
    for (const c of [this.cl, this.rb]) {
      c.t -= dt; c.sayT -= dt;
      if (c.t <= 0) c.mood = c === this.cl ? 'idle' : 'smug';
      c.sqv += (-c.sq * 300 - c.sqv * 16) * dt; c.sq = clamp(c.sq + c.sqv * dt, -0.25, 0.25);
    }
    this.cl.v -= 1400 * dt; this.cl.hop = Math.max(0, this.cl.hop + this.cl.v * dt); if (this.cl.hop === 0 && this.cl.v < 0) this.cl.v = 0;
    if (this.cl.mood === 'cheer' && this.cl.hop === 0 && this.fx.motion) this.cl.v = 330;
    this.rb.talk -= dt; this.rb.g = Math.max(0, this.rb.g - dt * 1.5); this.rb.dx *= 1 - ease(10);
    for (const k in this.mateFx) { const m = this.mateFx[k]; m.hop = Math.max(0, m.hop - dt * 3); if ((m.t -= dt) <= 0) m.mood = 'idle'; }

    if (g) {
      const d = g.score - this.shown;
      this.shown = Math.abs(d) < 1 ? g.score : this.shown + d * ease(FX.countUpPerSec) + Math.sign(d) * Math.min(Math.abs(d), dt * 60);
      if (d > 0 && this.shown > g.score) this.shown = g.score;
      if (this.ghost < g.hearts) this.ghost = g.hearts;
      else if (this.ghost > g.hearts && (this.ghostT -= dt) <= 0) this.ghost = Math.max(g.hearts, this.ghost - dt * 3);
      this.zoneA = lerp(this.zoneA, g.zone > 0 ? 1 : 0, ease(6));
      if (g.boss) this.bossGhost = g.boss.hp / g.boss.max > this.bossGhost ? g.boss.hp / g.boss.max : lerp(this.bossGhost, g.boss.hp / g.boss.max, ease(3));
      for (const c of g.cards) {
        let v = this.vis.get(c.uid);
        const p = this.lanePos(g, c);
        if (!v) { v = { x: p.x, y: p.y, ox: 0, vx: 0, s: 1, t: 1, wob: 0, flip: 0 }; this.vis.set(c.uid, v); }
        v.t += dt;
        const creep = L.portrait || c.lesson ? 0 : (1 - clamp(c.left / c.fuse)) * 36 - 18;
        v.x = lerp(v.x, p.x + creep, ease(v.t < 0.5 ? 13 : 8)); v.y = lerp(v.y, p.y, ease(13));
        v.s = lerp(v.s, 1, ease(14));
        v.wob = Math.max(0, v.wob - dt * 2.5); v.flip = Math.max(0, v.flip - dt * 4);
        if (!(this.drag && this.drag.uid === c.uid)) {
          const n = Math.ceil(dt / 0.008);
          for (let i = 0; i < n; i++) { const h = dt / n; v.vx += (-v.ox * FX.springK - v.vx * FX.springDamp) * h; v.ox += v.vx * h; }
        }
      }
      for (const id of this.vis.keys()) if (!g.cards.some(c => c.uid === id)) this.vis.delete(id);
    }
    if (office) { const f = office.w.hp / office.w.max; this.vGhost = f > this.vGhost ? f : lerp(this.vGhost, f, ease(4)); }

    for (const f of this.flyers) {
      f.t += dt;
      if (!f.landed && f.t >= 0.12 + FX.flyOutSec * 0.75 && (f.mode === 'shred' || f.mode === 'file')) {
        f.landed = true;
        const b = this.btnC(f.mode);
        if (f.mode === 'shred') { this.chomp = 1; this.pile = Math.min(1, this.pile + 0.06); this.burst(b.x, b.y - 20, 16, { a: -Math.PI / 2, spread: 1.2, sp: 520, k: 'strip', cols: [C.paper, '#fff', KIND[f.card.kind].band] }); }
        else { this.bump = 1; this.stack++; this.burst(b.x, b.y - 20, 12, { a: -Math.PI / 2, spread: 1.2, sp: 380, k: 'star', cols: [C.green, '#bff5d5', C.gold] }); }
      }
    }
    this.flyers = this.flyers.filter(f => f.t < 0.12 + FX.flyOutSec + 0.1);
    for (const p of this.parts) {
      p.life += dt; const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter(p => p.life < p.max);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter(p => p.t < p.max);
    for (const c of this.coins) { c.t += dt * 1.9; if (c.t >= 1 && !c.foe) this.scoreBump = 1; }
    this.coins = this.coins.filter(c => c.t < 1);
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter(t => t.t < 3);
    if (this.tick && (this.tick.t += dt) > 4) this.tick = null;
    if (this.banner && (this.banner.t += dt * 1.25) > this.banner.max) this.banner = null;
  }

  // ───────── anchors
  botPos(g) {
    const L = this.L;
    if (g?.boss) return L.portrait ? { x: L.w * 0.2, y: L.bot.y + L.sceneH * 0.08, s: L.bot.s * 1.05 } : { x: L.bot.x + 8, y: L.bot.y + (this.nMates ? 36 : 90), s: this.nMates ? 1.0 : 1.3 };
    return L.bot;
  }
  firmRect() {
    const L = this.L;
    if (L.portrait) return { x: 10, y: L.firmY, w: L.w - 20, h: 40 };
    const w = Math.min(560, L.cardW);
    return { x: L.w / 2 - w / 2, y: L.firmY + 4, w, h: 44 };
  }
  foePos() { const r = this.firmRect(); return { x: r.x + 24, y: r.y + r.h / 2 }; }
  matePos(i) {
    const L = this.L;
    if (L.portrait) { const r = this.firmRect(); return { x: r.x + r.w - 22 - i * 34, y: r.y + r.h / 2 }; }
    const n = this.nMates || 1, span = Math.min(110, (L.bot.x * 2 - 30) / Math.max(1, n));
    return { x: L.bot.x + (i - (n - 1) / 2) * span, y: L.deskY - 60 };
  }
  heartStep(g) { return this.L.portrait ? Math.min(25, 128 / Math.max(5, g?.maxHearts ?? 5)) : 36; }
  heartX(i, g) { return (this.L.portrait ? 22 : 40) + i * this.heartStep(g); }
  scorePos() { const L = this.L; return L.portrait ? { x: L.w - 64, y: L.hudY + 24 } : { x: L.btn.pause.x - 18, y: L.hudY + 30 }; }

  // ───────── drawing
  begin() {
    const x = this.x, L = this.L;
    x.setTransform(this.dpr * L.k, 0, 0, this.dpr * L.k, 0, 0);
    x.globalAlpha = 1;
    const s = this.trauma * this.trauma * this.fx.shake, t = this.t * 40;
    const cam = this.cam;
    const z = cam.z * (1 + (this.fx.motion ? this.kick * 0.012 : 0)) * (s > 0 ? 1.01 : 1);
    x.translate(L.w / 2 + Math.sin(t) * s * FX.shakeMaxFrac * L.w * 1.5, L.h / 2 + Math.cos(t * 1.3) * s * FX.shakeMaxFrac * L.w * 1.5);
    x.rotate(cam.rot + Math.sin(t * 0.7) * s * FX.shakeMaxDeg * Math.PI / 180);
    x.scale(z, z);
    x.translate(-L.w / 2 - cam.x, -L.h / 2 - cam.y);
    return x;
  }

  backdrop(mood) {
    const x = this.x, L = this.L;
    x.drawImage(this.layer('b', mood), 0, 0, L.w, L.h);
    weather(x, L, mood, this.fx.motion ? this.t : 0);
  }

  draw(g, office) {
    const x = this.begin(), L = this.L;
    this.hits = [];
    this.backdrop(g.shift);
    if (this.zoneA > 0.01) this.drawZone(g);
    const mates = office ? office.mates() : [];
    this.nMates = mates.length;

    // characters
    const f = focused(g);
    const danger = g.cards.some(c => !c.lesson && c.left < T.warnFuseSec) || (g.boss?.over && g.boss.over.left < 5);
    const b = this.botPos(g);
    if (!L.portrait) this.drawFeed(g, b);
    let rmood = this.rb.mood;
    if (g.boss) {
      if (g.boss.state === 'dead') rmood = 'dead';
      else if (rmood === 'smug' && g.boss.phase === 2) rmood = 'angry';
      if (g.boss.state === 'wind' || g.boss.over) {
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 18);
        const gl = x.createRadialGradient(b.x, b.y, 20, b.x, b.y, 190 * b.s);
        gl.addColorStop(0, `rgba(255,60,90,${0.5 + pulse * 0.3 * this.fx.flash})`); gl.addColorStop(1, 'rgba(255,60,90,0)');
        x.fillStyle = gl; x.fillRect(b.x - 200 * b.s, b.y - 200 * b.s, 400 * b.s, 400 * b.s);
      }
    }
    let by = b.y, bs = b.s, tilt = 0;
    if (g.boss?.state === 'dead') { const k = clamp(g.phaseT / 2); by += k * k * 160 * (g.phase === 'outro' ? 1 : 3); tilt = k * 0.6; }
    if (g.boss?.state === 'wind' && this.fx.motion) bs *= 1 + 0.08 * Math.sin(this.t * 30);
    const jit = g.boss?.phase === 2 && this.fx.motion && Math.sin(this.t * 7) > 0.93 ? 8 : 0;
    robot(x, b.x + this.rb.dx + jit, by, bs, { t: this.t, mood: rmood, squash: this.rb.sq, talk: this.rb.talk > 0, gesture: this.rb.g, look: 1, tilt,
      crown: !!g.boss, crack: g.boss?.phase === 2, ...(g.boss ? { body: '#ffe9f0', shade: '#e3a9c4', trim: '#d6336c', glow: g.boss.phase === 2 ? '#ffb03a' : '#ff7ad9' } : {}) });
    if (this.bossFlash > 0 && this.fx.flash > 0) { x.globalAlpha = this.bossFlash * 0.5 * this.fx.flash; circ(x, b.x, by, 90 * bs, '#fff', 0); x.globalAlpha = 1; }

    if (!L.portrait) this.drawMates(mates, g);
    else this.drawFeedSmall(g);

    const cm = this.cl.mood === 'idle' && danger ? 'worry' : this.cl.mood;
    const lookY = f ? (f.lane ? 0.6 : -0.4) : 0;
    if (g.shield) {
      x.globalAlpha = 0.35 + Math.sin(this.t * 4) * 0.1;
      ell(x, L.client.x, L.client.y - 110 * L.client.s, 105 * L.client.s, 135 * L.client.s, 'rgba(94,230,224,.35)', 5, 0, C.cyan);
      x.globalAlpha = 1;
    }
    person(x, L.client.x, L.client.y, L.client.s, LOOKS[g.def.client], { t: this.t, mood: cm, look: L.portrait ? -0.8 : -1, lookY: L.portrait ? 0.8 : lookY,
      hop: this.cl.hop, squash: this.cl.sq, phone: true, talk: this.cl.sayT > 0.6 && cm !== 'shock', jiggle: danger ? Math.sin(this.t * 50) * 0.12 : 0 });

    x.drawImage(this.layer('d', g.shift), 0, 0, L.w, L.h);
    if (!L.portrait) {
      this.drawMateNames(mates);
      mug(x, L.client.x - 120 * L.client.s, L.deskY + 14, 0.9, this.t);
      this.nameplate(CLIENTS[g.def.client].name, L.client.x + 10, L.deskY + 13);
    }

    // lane guides
    if (!L.portrait && g.phase === 'play' && !g.review) for (const c of g.cards) {
      if (c.lesson) continue;
      const v = this.vis.get(c.uid); if (!v) continue;
      const x0 = v.x + L.cardW / 2, x1 = L.client.x - 80 * L.client.s;
      if (x1 - x0 > 20) {
        x.setLineDash([4, 12]); x.lineDashOffset = -this.t * 30;
        line(x, [x0, v.y, x1, lerp(v.y, L.client.y - 130, 0.5)], 4, c.left < T.warnFuseSec ? 'rgba(255,90,80,.9)' : 'rgba(255,255,255,.45)');
        x.setLineDash([]);
      }
    }

    this.drawDesk(g);
    this.drawHud(g);
    if (office) this.drawFirm(g, office, mates);
    if (g.boss) this.drawBossBar(g);

    // speech
    if (this.cl.sayT > 0 && g.phase !== 'clear' && !this.hideIntro && !(L.portrait && this.toasts.length)) this.bubble(this.cl.say, L.client.x, L.client.y - 250 * L.client.s - 6, this.cl.sayT, L.portrait ? -1 : 0);
    if (this.rb.sayT > 0 && !L.portrait) this.bubble(this.rb.say, b.x, Math.max(b.y - 112 * b.s, 150), this.rb.sayT, 0, true);
    else if (this.rb.sayT > 0 && L.portrait && g.boss && this.cl.sayT <= 0 && !this.toasts.length) this.bubble(this.rb.say, b.x + 100 * b.s, b.y - 40, this.rb.sayT, 1, true);

    const order = g.cards.slice().sort((a, c) => (a.uid === g.focus) - (c.uid === g.focus));
    for (const c of order) this.drawLive(g, c);
    if (g.review) this.drawReview(g);
    for (const fl of this.flyers) this.drawFlyer(fl);
    this.drawTick(g);
    this.drawLesson(g);
    this.drawParts();
    this.drawToasts();
    if (g.fix) this.drawFix(g);
    if (this.banner && !g.fix) this.drawBanner();
    if (g.phase === 'intro' && !this.hideIntro) this.drawIntro(g);
    if (g.phase === 'outro') this.drawOutro(g);

    if (this.flashA > 0 && this.fx.flash > 0) {
      const a = this.flashA * this.fx.flash * 0.55;
      const gr = x.createRadialGradient(L.w / 2, L.h / 2, L.h * 0.3, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.7);
      gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(255,30,30,${a})`);
      x.fillStyle = gr; x.fillRect(-50, -50, L.w + 100, L.h + 100);
    }
  }

  nameplate(s, X, Y) {
    const x = this.x;
    font(x, 17, 400, DISPLAY); const w = x.measureText(s).width + 30;
    box(x, X - w / 2, Y - 12, w, 24, 5, '#e9b949', 3);
    text(x, s, X, Y + 1, 17, C.ink, { d: 1 });
  }

  drawZone(g) {
    const x = this.x, L = this.L;
    const warn = g.zone > 0 && g.zone < T.zoneWarnSec ? (Math.sin(this.t * 20) > 0 ? 1 : 0.4) : 1;
    x.save(); x.globalAlpha = this.zoneA * 0.16 * warn;
    x.translate(L.w / 2, L.h * 0.42); x.rotate(this.fx.motion ? this.t * 0.3 : 0);
    x.fillStyle = C.gold; x.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; x.moveTo(0, 0); x.arc(0, 0, 1400, a, a + TAU / 28); }
    x.fill(); x.restore();
    const gr = x.createRadialGradient(L.w / 2, L.h / 2, L.h * 0.35, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.65);
    gr.addColorStop(0, 'rgba(255,190,40,0)'); gr.addColorStop(1, `rgba(255,180,30,${0.4 * this.zoneA * warn})`);
    x.fillStyle = gr; x.fillRect(0, 0, L.w, L.h);
  }

  // A big phone spewing the feed, behind the bot.
  drawFeed(g, b) {
    if (g.boss) return;
    const x = this.x, L = this.L;
    x.save(); x.translate(b.x - 10, b.y + 22); x.rotate(-0.08); x.scale(0.9, 0.82);
    const gl = x.createRadialGradient(0, 0, 40, 0, 0, 220);
    gl.addColorStop(0, 'rgba(120,160,255,.45)'); gl.addColorStop(1, 'rgba(120,160,255,0)');
    x.fillStyle = gl; x.fillRect(-220, -220, 440, 440);
    box(x, -78, -140, 156, 270, 24, '#231d33', 4);
    x.save(); rr(x, -68, -126, 136, 244, 14); x.clip();
    x.fillStyle = '#3b4a8c'; x.fillRect(-70, -130, 140, 260);
    const off = (this.t * (this.fx.motion ? 40 : 0)) % 60;
    for (let i = -1; i < 6; i++) {
      const y = -130 + i * 60 - off + 60, k = Object.values(KIND)[(i + Math.floor(this.t * 40 / 60) + 5) % 5];
      box(x, -60, y, 120, 50, 8, 'rgba(255,255,255,.9)', 0);
      circ(x, -44, y + 16, 9, k.band, 0);
      box(x, -30, y + 10, 70, 7, 3, '#b9b4c9', 0); box(x, -50, y + 32, 96, 7, 3, '#d6d2e0', 0);
    }
    x.restore();
    x.restore();
    // floating likes
    if (this.fx.motion) for (let i = 0; i < 5; i++) {
      const o = (this.t * 0.35 + i / 5) % 1;
      x.globalAlpha = Math.sin(o * Math.PI) * 0.9;
      icon(x, ['heart', 'chat', 'spark', 'heart', 'flame'][i], b.x + (i % 2 ? 100 : -100) + Math.sin(o * 6 + i) * 10, b.y + 120 - o * 220, 22, [C.pink, '#fff', C.gold, C.red, '#ff9f43'][i]);
    }
    x.globalAlpha = 1;
  }
  drawFeedSmall(g) {
    const x = this.x, L = this.L;
    if (!this.fx.motion || g.boss) return;
    for (let i = 0; i < 4; i++) {
      const o = (this.t * 0.4 + i / 4) % 1;
      x.globalAlpha = Math.sin(o * Math.PI) * 0.85;
      icon(x, ['heart', 'chat', 'spark', 'flame'][i], lerp(L.bot.x + 60, L.client.x - 70, o), L.bot.y + 20 - Math.sin(o * Math.PI) * 40 + (i % 2) * 20, 16, [C.pink, '#fff', C.gold, '#ff9f43'][i]);
    }
    x.globalAlpha = 1;
  }

  drawMates(mates, g) {
    const x = this.x, L = this.L;
    const s = (mates.length > 2 ? 0.38 : mates.length > 1 ? 0.44 : 0.52) * (g.boss ? 0.85 : 1);
    mates.forEach((m, i) => {
      const p = this.matePos(i), f = this.mateFx[m.s] ?? { hop: 0, mood: 'idle' };
      const look = { ...MATE_LOOKS[m.c % 4], top: SEAT_COLORS[m.c % 4] };
      const hop = Math.sin(f.hop * Math.PI) * 30;
      person(x, p.x, L.deskY + 4, s, look, { t: this.t + i * 1.7, mood: f.mood, hop, look: 0.5, hands: false });
      // laptop back
      box(x, p.x - 30, L.deskY - 30, 60, 34, 5, '#cfd6e4', 3);
      circ(x, p.x, L.deskY - 14, 5, SEAT_COLORS[m.c % 4], 0);
      if (m.run >= 3) icon(x, 'flame', p.x + 80 * s, L.deskY - 200 * s, 20, '#ff9f43');
    });
  }
  drawMateNames(mates) {
    const x = this.x, L = this.L;
    mates.forEach((m, i) => {
      const p = this.matePos(i);
      const label = m.name.length > 11 ? m.name.slice(0, 11) : m.name;
      const ly = L.deskY + 13;
      font(x, 14, 800); const cap = mates.length > 1 ? 84 : 130; const w = Math.min(cap, x.measureText(label).width + 16);
      box(x, p.x - w / 2, ly - 11, w, 22, 11, 'rgba(42,27,45,.85)', 2, SEAT_COLORS[m.c % 4]);
      text(x, label, p.x, ly + 1, 14, '#fff', { w: 800, max: cap - 10 });
    });
  }

  bubble(s, X, Y, t, side = 0, bot = false) {
    const x = this.x, L = this.L;
    const size = L.portrait ? 14 : 18, maxW = L.portrait ? 170 : 210;
    const lines = wrap(x, s, maxW, size, 700);
    font(x, size, 700);
    const w = Math.max(...lines.map(l => x.measureText(l).width)) + 26, h = lines.length * size * 1.25 + 16;
    let bx = clamp(X - w / 2, 8, L.w - w - 8), by = Math.max(L.portrait ? L.sceneY : 70, Y - h - 10);
    if (side === -1) { bx = clamp(X - 62 * L.client.s - w - 8, 8, L.w - w - 8); by = Math.max(L.sceneY + 4, L.client.y - 215 * L.client.s - h / 2); }
    if (side === 1) { bx = X; by = Y; }
    const k = t < 0.2 ? t / 0.2 : 1;
    x.save(); x.globalAlpha = k;
    x.translate(bx + w / 2, by + h); x.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); x.translate(-bx - w / 2, -by - h);
    const fill = bot ? '#2a2150' : '#fff';
    if (!side) { const tx = clamp(X, bx + 16, bx + w - 16); poly(x, [tx - 9, by + h - 2, tx + 9, by + h - 2, tx, by + h + 12], fill, 3); }
    else { const ex = side < 0 ? bx + w : bx, d = side < 0 ? 1 : -1; poly(x, [ex - d * 2, by + h / 2 - 8, ex - d * 2, by + h / 2 + 8, ex + d * 12, by + h / 2 + 4], fill, 3); }
    box(x, bx, by, w, h, 14, fill, 3, bot ? C.ink : C.ink);
    if (!side) { const tx = clamp(X, bx + 16, bx + w - 16); x.fillStyle = fill; x.fillRect(tx - 7, by + h - 5, 14, 6); }
    lines.forEach((l, i) => text(x, l, bx + w / 2, by + 8 + size * 0.62 + i * size * 1.25, size, bot ? '#e9e2ff' : C.ink));
    x.restore();
  }

  // ───────── cards
  drawLive(g, c) {
    const v = this.vis.get(c.uid); if (!v) return;
    const x = this.x, L = this.L;
    const foc = c.uid === g.focus && g.cards.length > 1;
    const frac = clamp(c.left / c.fuse);
    const warn = !c.lesson && c.left < T.warnFuseSec;
    let ox = v.ox + Math.sin(v.wob * 30) * v.wob * 14;
    if (warn && this.fx.motion) ox += Math.sin(this.t * 60) * 2;
    const bob = this.fx.motion ? Math.sin(this.t * 2 + c.uid) * 2.5 : 0;
    const pull = clamp(v.ox / (L.cardW * FX.swipeFrac), -1, 1);
    x.save();
    x.translate(v.x + ox, v.y + bob);
    x.rotate(pull * FX.tiltDeg * Math.PI / 180 * 0.6 + (1 - v.s) * -0.5);
    const sc = v.s * (foc ? 1.02 : g.cards.length > 1 ? 0.97 : 1) * (1 + Math.abs(pull) * 0.03);
    x.scale(sc * (1 - v.flip * 0.15), sc * (1 + v.flip * 0.05));
    if (foc) { box(x, -L.cardW / 2 - 7, -L.cardH / 2 - 7, L.cardW + 14, L.cardH + 18, 24, 'rgba(255,214,90,.95)', 3); }
    this.card(c, { frac, warn, pull, dim: g.cards.length > 1 && !foc });
    x.restore();
    this.hits.push({ id: 'card', uid: c.uid, x: v.x - L.cardW / 2 - 8, y: v.y - L.cardH / 2 - 8, w: L.cardW + 16, h: L.cardH + 16 });
  }

  card(c, o = {}) {
    const x = this.x, L = this.L, W = L.cardW, H = L.cardH, P = L.portrait;
    const K = KIND[c.kind], claim = CLAIMS[c.claim], rule = RULES[claim.rule];
    const X = -W / 2, Y = -H / 2;
    const band = c.gold ? C.gold : c.from ? '#2bb3a3' : K.band, dark = c.gold ? C.goldD : c.from ? '#17786d' : K.dark;
    if (c.gold) { x.globalAlpha = 0.4 + 0.2 * Math.sin(this.t * 6); box(x, X - 10, Y - 10, W + 20, H + 24, 28, '#ffe27a', 0); x.globalAlpha = 1; }
    if (c.kind === 'thread') for (let i = c.queue.length; i > 0; i--) box(x, X + i * 7, Y + i * 7 + 4, W - i * 14 + i * 7, H, 18, '#cdeff0', 3);
    box(x, X + 4, Y + 12, W, H, 18, 'rgba(20,10,30,.3)', 0);
    slab(x, X, Y, W, H, 18, c.gold ? '#fff6d6' : K.face, dark, 6, 3.5);
    const hh = P ? 32 : 38;
    x.save(); rr(x, X, Y, W, H, 18); x.clip();
    x.fillStyle = band; x.fillRect(X, Y, W, hh);
    if (c.kind === 'bot') { x.fillStyle = 'rgba(255,255,255,.12)'; for (let i = -H; i < W; i += 28) { x.beginPath(); x.moveTo(X + i + (this.t * 20) % 28, Y + hh); x.lineTo(X + i + 14 + (this.t * 20) % 28, Y + hh); x.lineTo(X + i + 34 + (this.t * 20) % 28, Y); x.lineTo(X + i + 20 + (this.t * 20) % 28, Y); x.fill(); } }
    // fuse track
    const fh = P ? 8 : 10;
    x.fillStyle = 'rgba(42,27,45,.12)'; x.fillRect(X, Y + H - fh, W, fh);
    if (o.frac !== undefined && !c.lesson) {
      const col = c.freeze > 0 ? C.cyan : o.warn ? (Math.sin(this.t * 20) > 0 ? C.red : '#ff8a5c') : o.frac < 0.5 ? '#f5a623' : C.green;
      x.fillStyle = col; x.fillRect(X, Y + H - fh, W * o.frac, fh);
      if (this.fx.motion && o.frac > 0) circ(x, X + W * o.frac, Y + H - fh / 2, fh * 0.8 + Math.sin(this.t * 30), '#fff3b0', 0);
    }
    x.restore();
    line(x, [X, Y + hh, X + W, Y + hh], 3);
    box(x, X, Y, W, H, 18, null, 3.5);

    // header
    const hy = Y + hh / 2, hs = P ? 14 : 17;
    const ink = c.gold ? C.ink : '#fff';
    circ(x, X + 22, hy, hh * 0.34, '#fff', 2.5);
    const ic = c.from ? 'plane' : c.gold ? 'star' : { post: 'chat', chat: 'people', clip: 'play', bot: 'spark', thread: 'copy' }[c.kind];
    icon(x, ic, X + 22, hy, hh * 0.42, dark);
    const who = c.from ? `From ${c.from.name}` : c.who;
    text(x, who, X + 42, hy + 1, hs, ink, { a: 'left', w: 800, max: W * 0.48 });
    let tag = c.from ? 'ASSIST · NO RISK' : c.gold ? 'GOLDEN ×3' : K.label;
    if (c.kind === 'thread') tag = `THREAD ${c.part + 1}/${c.parts}`;
    else if (!c.from && !c.gold && c.kind === 'clip') tag = `▲ ${short(c.likes * (1 + c.age * 0.8))} views`;
    else if (!c.from && !c.gold && c.kind === 'post' && !P) tag = `♥ ${short(c.likes)}`;
    text(x, tag, X + W - 14, hy + 1, P ? 12 : 15, ink, { a: 'right', w: 800, max: W * 0.36 });

    // body
    const pad = P ? 14 : 22;
    let ty = Y + hh + 4, th = H - hh - fh - 8;
    const looked = c.looked && o.frac !== undefined;
    if (looked) {
      const rh = P ? 46 : 50;
      th -= rh;
      box(x, X + 8, Y + H - fh - rh - 4, W - 16, rh, 10, '#dff7f5', 2.5, '#1b8f8a');
      const good = claim.truth;
      circ(x, X + 28, Y + H - fh - rh / 2 - 4, 12, good ? C.green : C.red, 2.5);
      icon(x, good ? 'check' : 'x', X + 28, Y + H - fh - rh / 2 - 4, 15, '#fff', 4);
      para(x, rule.why, X + 48, Y + H - fh - rh - 2, W - 64, rh - 4, P ? 12.5 : 15, '#0f4f4c', { w: 700, lh: 1.15, min: 10 });
    } else if (c.kind === 'bot' && c.opener) {
      text(x, c.opener, X + pad, ty + (P ? 11 : 14), P ? 13 : 16, C.violetD, { a: 'left', w: 800 });
      ty += P ? 16 : 20; th -= P ? 16 : 20;
    }
    let size = P ? 22 : 28;
    if (this.bigText || L.compact) size *= 1.12;
    para(x, claim.text, X + pad, ty, W - pad * 2, th, size, C.ink, { w: 750, lh: 1.18, min: 12 });

    if (o.pull) {
      const a = Math.abs(o.pull), good = o.pull > 0;
      x.globalAlpha = a * 0.22; box(x, X, Y, W, H, 18, good ? C.green : C.red, 0); x.globalAlpha = 1;
      if (a > 0.15) { x.globalAlpha = clamp(a * 1.2); this.stampMark(good, (good ? -1 : 1) * (W / 2 - (P ? 120 : 150)), 14, (0.6 + a * 0.3) * (P ? 0.85 : 1.1)); x.globalAlpha = 1; }
    }
    if (o.dim) { box(x, X, Y, W, H, 18, 'rgba(40,30,60,.10)', 0); }
  }

  stampMark(good, X, Y, s = 1, label) {
    const x = this.x;
    x.save(); x.translate(X, Y); x.rotate(good ? -0.18 : 0.16); x.scale(s, s);
    const col = good ? C.green : C.red, str = label ?? (good ? 'APPROVED' : 'SHRED');
    font(x, 34, 400, DISPLAY); const w = x.measureText(str).width + 64;
    box(x, -w / 2, -28, w, 56, 10, 'rgba(255,255,255,.88)', 5, col);
    box(x, -w / 2 + 6, -22, w - 12, 44, 6, null, 2, col);
    icon(x, good ? 'check' : 'x', -w / 2 + 28, 0, 26, col, 5);
    text(x, str, 14, 2, 34, col, { d: 1 });
    x.restore();
  }

  drawFlyer(f) {
    const x = this.x, L = this.L;
    const hold = 0.12, k = clamp((f.t - hold) / FX.flyOutSec);
    x.save();
    if (f.mode === 'drop') {
      const d = clamp(f.t / 0.5);
      x.globalAlpha = 1 - d; x.translate(f.x + f.ox, f.y + inCubic(d) * 120); x.rotate(d * 0.3); x.scale(1 - d * 0.3, 1 - d * 0.3);
      this.card(f.card); x.restore(); return;
    }
    if (f.mode === 'pass') {
      const d = inCubic(clamp(f.t / 0.45)), m = this.matePos(0);
      x.globalAlpha = 1 - d * 0.6; x.translate(lerp(f.x, m.x, d), lerp(f.y, m.y, d) - Math.sin(d * Math.PI) * 80); x.rotate(-d * 2); x.scale(1 - d * 0.9, 1 - d * 0.9);
      this.card(f.card); x.restore(); return;
    }
    const tgt = this.btnC(f.mode), dir = f.mode === 'file' ? 1 : -1;
    const e = inCubic(k) * 0.7 + k * 0.3;
    const px = lerp(f.x + dir * 30 * outCubic(f.t / hold), tgt.x, e), py = lerp(f.y, tgt.y - 20, e) - Math.sin(k * Math.PI) * 60;
    const s = lerp(1, 0.12, outCubic(k) * 0.4 + e * 0.6);
    if (k >= 1) { x.restore(); return; }
    x.translate(px, py); x.rotate(dir * e * (f.mode === 'shred' ? 0.9 : 0.25)); x.scale(s * (f.mode === 'shred' ? 1 - e * 0.4 : 1), s);
    if (k > 0.8) x.globalAlpha = (1 - k) * 5;
    this.card(f.card);
    const st = 1 + Math.max(0, 1 - f.t / 0.08) * 0.8;
    if (f.ok) this.stampMark(f.mode === 'file', 0, 8, st * (L.portrait ? 0.9 : 1.2));
    else { this.stampMark(false, 0, 8, st * (L.portrait ? 0.9 : 1.2), 'WRONG'); }
    x.restore();
  }

  // ───────── desk controls
  drawDesk(g) {
    const x = this.x, L = this.L, P = L.portrait;
    const live = g.phase === 'play' && !g.fix;
    const f = focused(g);
    const pull = this.drag && this.vis.get(this.drag.uid) ? clamp(this.vis.get(this.drag.uid).ox / (L.cardW * FX.swipeFrac), -1, 1) : 0;
    const lesson = f?.lesson === 'lookup' && f.looked ? (CLAIMS[f.claim].truth ? 'file' : 'shred') : f?.lesson;
    for (const n of ['shred', 'file']) {
      const b = L.btn[n], good = n === 'file';
      const hov = (good ? pull : -pull) > 0.3 ? 1 : 0;
      const glow = lesson === n ? 0.5 + 0.5 * Math.sin(this.t * 8) : hov;
      const dn = this.press[n] * 6, sh = Math.sin(this.deny[n] * 25) * this.deny[n] * 6;
      let active = live && !!f;
      let label = good ? 'APPROVE' : 'SHRED';
      if (g.review) { active = live && good && !g.review.done; if (good) label = 'REBUT!'; }
      x.save(); x.translate(sh, 0);
      if (!active && !g.review) x.globalAlpha = 0.75;
      if (g.review && !good) x.globalAlpha = 0.35;
      if (glow) { x.save(); x.globalAlpha = 0.5 + glow * 0.4; box(x, b.x - 8, b.y - 8, b.w + 16, b.h + 22, 26, '#fff3a0', 0); x.restore(); }
      const col = g.review && good ? C.violet : good ? C.green : C.red, edge = g.review && good ? C.violetD : good ? C.greenD : C.redD;
      slab(x, b.x, b.y + dn, b.w, b.h, 18, col, edge, 8 - dn, 3.5);
      box(x, b.x + 8, b.y + dn + 6, b.w - 16, b.h * 0.3, 12, 'rgba(255,255,255,.16)', 0);
      if (P) {
        icon(x, good ? 'check' : 'x', b.x + b.w / 2, b.y + dn + 26, 30, '#fff', 5);
        text(x, label, b.x + b.w / 2, b.y + dn + 56, 22, '#fff', { d: 1, max: b.w - 12, stroke: edge, sw: 4 });
      } else {
        const cx = b.x + b.w / 2;
        if (g.review && good) icon(x, 'pen', cx, b.y + dn + 46, 54, '#fff');
        else if (good) tray(x, cx, b.y + dn + b.h - 54, L.compact ? 1 : 0.78, this.bump, this.stack);
        else shredder(x, cx, b.y + dn + b.h - 46, L.compact ? 0.95 : 0.72, this.chomp, this.t, this.pile);
        icon(x, good ? 'check' : 'x', b.x + 26, b.y + dn + 26, 24, '#fff', 5);
        text(x, label, cx, b.y + dn + b.h - 24, 30, '#fff', { d: 1, stroke: edge, sw: 6, max: b.w - 20 });
        if (this.keys) this.keycap(good ? '→' : '←', b.x + b.w - 26, b.y + dn + 24);
      }
      x.restore();
    }
    // tools
    const tools = [['look', 'book', 'LOOKUP', 'SPC', g.lookups > 0 && live && (g.review ? !g.review.done : f && !f.looked), String(g.lookups)],
      ['pass', 'plane', 'PASS', 'E', canPass(g), g.passCd > 0 ? String(Math.ceil(g.passCd)) : '']];
    for (const [n, ic, label, key, on, badge] of tools) {
      const b = L.btn[n], dn = this.press[n] * 4, sh = Math.sin(this.deny[n] * 25) * this.deny[n] * 8;
      const hint = n === 'look' && (lesson === 'lookup' || (this.hint && on));
      x.save(); x.translate(sh, 0);
      if (hint) { x.globalAlpha = 0.5 + 0.5 * Math.sin(this.t * 8); box(x, b.x - 7, b.y - 7, b.w + 14, b.h + 18, 20, '#fff3a0', 0); x.globalAlpha = 1; }
      slab(x, b.x, b.y + dn, b.w, b.h, 14, on ? (n === 'look' ? '#2bb3c0' : '#f0a030') : '#8d7f86', on ? (n === 'look' ? '#17707c' : '#a8651a') : '#5e525a', 6 - dn, 3);
      if (n === 'pass' && g.passCd > 0) {
        x.save(); rr(x, b.x, b.y, b.w, b.h, 14); x.clip(); x.fillStyle = 'rgba(240,160,48,.5)';
        const fr = 1 - g.passCd / T.passCooldownSec; x.fillRect(b.x, b.y + b.h * (1 - fr), b.w, b.h * fr); x.restore();
      }
      if (L.compact) {
        icon(x, ic, b.x + b.w / 2, b.y + dn + b.h * 0.42, 54, '#fff', 2.8);
        text(x, label, b.x + b.w / 2, b.y + dn + b.h - 30, 26, '#fff', { d: 1, max: b.w - 12 });
      } else {
        icon(x, ic, b.x + b.w / 2 + (this.keys && !P ? 12 : 0), b.y + dn + b.h * 0.38, 26, '#fff', 2.8);
        text(x, label, b.x + b.w / 2, b.y + dn + b.h - (P ? 16 : 13), P ? 13 : 16, '#fff', { d: 1, max: b.w - 8 });
      }
      if (badge) { circ(x, b.x + b.w - 6, b.y + dn + 6, 13, C.paper, 3); text(x, badge, b.x + b.w - 6, b.y + dn + 7, 15, C.ink, { d: 1 }); }
      if (this.keys && !P) { const kw = key.length > 1 ? 30 : 20; box(x, b.x + 7, b.y + dn + 14, kw, 19, 5, 'rgba(0,0,0,.22)', 1.5, 'rgba(255,255,255,.6)'); text(x, key, b.x + 7 + kw / 2, b.y + dn + 24, key.length > 1 ? 9 : 13, '#fff', { w: 800 }); }
      x.restore();
    }
    this.drawMemos(g);
  }
  keycap(s, X, Y) {
    const x = this.x;
    box(x, X - 14, Y - 12, 28, 24, 6, 'rgba(0,0,0,.22)', 2, 'rgba(255,255,255,.6)');
    text(x, s, X, Y + 1, 16, '#fff', { w: 800 });
  }

  drawMemos(g) {
    const x = this.x, L = this.L, M = L.memo, n = g.memos.length;
    const cols = ['#fff1a6', '#ffd3df', '#c9f2d6', '#cfe6ff'];
    g.memos.forEach((ri, i) => {
      const r = RULES[ri], glow = this.memoGlow[ri] ?? 0;
      let mx, my, mw, mh;
      if (L.portrait) { mh = Math.min(46, (M.h - 8) / n); mw = M.w; mx = M.x; my = M.y + i * (mh + 4) + Math.max(0, (M.h - n * (mh + 4)) / 2); }
      else { mw = (M.w - (n - 1) * 14) / n; mh = M.h; mx = M.x + i * (mw + 14); my = M.y; }
      x.save(); x.translate(mx + mw / 2, my + mh / 2 - glow * 6);
      if (!L.portrait) x.rotate((i - 1) * 0.018);
      box(x, -mw / 2 + 3, -mh / 2 + 5, mw, mh, 4, 'rgba(0,0,0,.3)', 0);
      box(x, -mw / 2, -mh / 2, mw, mh, 4, cols[i % 4], glow > 0.05 ? 4 : 2.5, glow > 0.05 ? C.green : C.ink);
      if (L.portrait) {
        circ(x, -mw / 2 + 12, 0, 5, C.red, 2);
        para(x, r.memo, -mw / 2 + 24, -mh / 2 + 2, mw - 32, mh - 4, 16, C.ink, { w: 700, lh: 1.1, min: 10 });
      } else {
        x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(-mw / 2, -mh / 2, mw, 22);
        text(x, 'CRA NOTE', 0, -mh / 2 + 13, 12, 'rgba(42,27,45,.55)', { w: 800 });
        circ(x, -mw / 2 + 14, -mh / 2 + 12, 6, C.red, 2.5);
        para(x, r.memo, -mw / 2 + 12, -mh / 2 + 26, mw - 24, mh - 34, L.compact ? 25 : 20, C.ink, { w: 750, a: 'center', lh: 1.15 });
      }
      x.restore();
    });
  }

  // ───────── HUD
  drawHud(g) {
    const x = this.x, L = this.L, P = L.portrait, y = L.hudY;
    if (P) { x.fillStyle = 'rgba(30,18,36,.88)'; x.fillRect(0, 0, L.w, L.firmY + 46); }
    else { const gr = x.createLinearGradient(0, 0, 0, 90); gr.addColorStop(0, 'rgba(25,12,30,.7)'); gr.addColorStop(1, 'rgba(25,12,30,0)'); x.fillStyle = gr; x.fillRect(0, 0, L.w, 90); }
    // hearts
    const step = this.heartStep(g), hs = P ? step * 0.44 : 15, hy = y + (P ? 22 : 30);
    for (let i = 0; i < g.maxHearts; i++) {
      const hx = this.heartX(i, g);
      const full = i < g.hearts, beat = full && g.hearts === 1 ? 1 + Math.sin(this.t * 10) * 0.12 : 1;
      const shakeX = !full && i === g.hearts ? Math.sin(this.t * 60) * this.heartHit * 5 : 0;
      heartPath(x, hx + shakeX, hy, hs * beat); fs(x, 'rgba(30,15,30,.6)', 3);
      if (!full && this.ghost > i) { x.globalAlpha = clamp(this.ghost - i); heartPath(x, hx + shakeX, hy, hs); fs(x, '#fff', 0); x.globalAlpha = 1; }
      if (full) { heartPath(x, hx, hy, hs * beat); fs(x, '#ff4d5e', 3); ell(x, hx - hs * 0.4, hy - hs * 0.3, hs * 0.25, hs * 0.16, 'rgba(255,255,255,.7)', 0, -0.6); }
    }
    const ax = P ? 156 : this.heartX(g.maxHearts, g), ay = P ? y + 46 : hy, as = P ? 9 : hs;
    if (g.shield) { icon(x, 'shield', ax, ay, as * 2.6, C.ink); icon(x, 'shield', ax, ay, as * 2, C.cyan); }
    // zone meter under hearts
    const zw = P ? 130 : 190, zx = P ? 12 : 24, zy = y + (P ? 42 : 56);
    box(x, zx, zy, zw, P ? 8 : 11, 5, 'rgba(30,15,30,.7)', 2.5);
    const zf = g.zone > 0 ? g.zone / (T.zoneSec + (g.perks.includes('espresso') ? 5 : 0)) : g.charge / zoneNeed(g);
    if (zf > 0) box(x, zx + 1.5, zy + 1.5, Math.max(6, (zw - 3) * zf), (P ? 8 : 11) - 3, 4, g.zone > 0 ? '#fff07a' : C.gold, 0);
    if (!P) { icon(x, 'bolt', zx + zw + 14, zy + 5, 18, g.zone > 0 ? '#fff07a' : C.gold); }

    // score
    const sp = this.scorePos(), sb = 1 + this.scoreBump * 0.12;
    x.save(); x.translate(sp.x, sp.y); x.scale(sb, sb);
    text(x, fmt(this.shown), 0, 0, P ? 28 : 40, g.zone > 0 ? C.gold : '#fff', { d: 1, a: 'right', stroke: C.ink, sw: P ? 6 : 8, max: P ? L.w - 330 : 260 });
    x.restore();
    const m = mult(g);
    if (g.streak > 1) {
      const label = `×${m % 1 ? m.toFixed(1) : m}`;
      if (P) { text(x, `${label} · ${g.streak} streak`, sp.x, y + 47, 13, '#ffcf6a', { a: 'right', w: 800 }); }
      else {
        font(x, 40, 400, DISPLAY); const sw = x.measureText(fmt(this.shown)).width;
        const mx = sp.x - sw - 50;
        x.save(); x.translate(mx, sp.y); x.rotate(-0.08); x.scale(sb, sb);
        box(x, -34, -20, 68, 40, 12, m > 1 ? '#ff8a3d' : '#8d7f86', 3.5);
        text(x, label, 0, 2, 26, '#fff', { d: 1, stroke: C.ink, sw: 5 });
        x.restore();
        icon(x, 'flame', sp.x - 92, y + 64, 16, '#ff9f43');
        text(x, `${g.streak} in a row`, sp.x, y + 65, 16, '#ffcf6a', { a: 'right', w: 800, stroke: C.ink, sw: 4 });
      }
    }
    // progress
    if (!g.boss) {
      const pw = P ? 64 : 300, px = P ? 176 : L.w / 2 - pw / 2, py = P ? y + 34 : y + 40;
      const prog = clamp(g.resolved / Math.max(g.goal, g.dealt));
      if (P) {
        text(x, g.def.date, px + 32, y + 20, 17, '#fff', { d: 1 });
        box(x, px, py, pw, 10, 5, 'rgba(0,0,0,.5)', 2); if (prog > 0) box(x, px + 1, py + 1, (pw - 2) * prog, 8, 4, '#7dffb0', 0);
      } else {
        text(x, `${g.def.date}  ·  ${g.def.name}`, L.w / 2, y + 20, 24, '#fff', { d: 1, stroke: C.ink, sw: 6 });
        box(x, px, py, pw, 14, 7, 'rgba(30,15,30,.7)', 3);
        if (prog > 0) box(x, px + 2, py + 2, Math.max(10, (pw - 4) * prog), 10, 5, '#7dffb0', 0);
        maple(x, px + pw * prog, py + 7, 13); fs(x, C.red, 2.5, '#fff');
      }
    }
    // pause
    if (!this.noChrome) {
      const b = L.btn.pause;
      slab(x, b.x, b.y, b.w, b.h - 4, 12, C.paper, C.tan, 4, 3);
      icon(x, 'pause', b.x + b.w / 2, b.y + b.h / 2 - 2, 22, C.ink);
    }
  }

  drawFirm(g, office, mates) {
    const x = this.x, L = this.L, P = L.portrait, w = office.w, r = this.firmRect();
    const V = VILLAINS[w.villain], now = office.clock ? office.clock() : office.now;
    const surge = w.surgeEnd > 0;
    box(x, r.x, r.y, r.w, r.h, r.h / 2, surge ? 'rgba(90,15,40,.92)' : 'rgba(30,18,40,.82)', 3, surge ? '#ff6b6b' : 'rgba(255,255,255,.25)');
    const fp = this.foePos();
    if (!w.rest) {
      const s = (P ? 0.3 : 0.4) * (1 + Math.min(1, this.vHit) * 0.12);
      circ(x, fp.x, fp.y, r.h / 2 + 4, surge ? '#ff6b6b' : '#4b3a6b', 3);
      villain(x, w.villain, fp.x + Math.sin(this.t * 50) * Math.min(1, this.vHit) * 3, fp.y, s, this.t, { mad: surge });
    } else { circ(x, fp.x, fp.y, r.h / 2 + 4, C.gold, 3); icon(x, 'star', fp.x, fp.y, 26, '#fff'); }
    const right = P ? mates.length * 34 + 10 : 96;
    const bx = r.x + (P ? 54 : 62), bw = r.w - (bx - r.x) - right - 8;
    let label = w.rest ? 'Feed cleared! Next wave soon…' : surge ? `${V.surge}: ${w.got}/${w.need}` : V.name;
    text(x, label, bx, r.y + 13, P ? 14 : 16, surge ? '#ffb3b3' : '#fff', { a: 'left', w: 800, max: bw - (surge ? 40 : 0) });
    if (surge) text(x, `${Math.max(0, Math.ceil((w.surgeEnd - now) / 1000))}s`, bx + bw, r.y + 13, P ? 14 : 16, '#fff', { a: 'right', w: 800 });
    const by = r.y + r.h - 17;
    box(x, bx, by, bw, 10, 5, 'rgba(0,0,0,.5)', 0);
    if (surge) {
      const seg = bw / w.need;
      for (let i = 0; i < w.need; i++) box(x, bx + i * seg + 1, by, seg - 2, 10, 3, i < w.got ? '#7dffb0' : 'rgba(255,255,255,.2)', 0);
    } else if (!w.rest) {
      box(x, bx, by, bw * clamp(this.vGhost), 10, 5, '#fff', 0);
      if (w.hp > 0) box(x, bx, by, Math.max(8, bw * w.hp / w.max), 10, 5, '#c77dff', 0);
    }
    if (P) mates.forEach((m, i) => {
      const p = this.matePos(i), f = this.mateFx[m.s] ?? { hop: 0, mood: 'idle' };
      const hop = Math.sin(f.hop * Math.PI) * 6;
      circ(x, p.x, p.y - hop, 15, SEAT_COLORS[m.c % 4], 2.5);
      x.save(); x.beginPath(); x.arc(p.x, p.y - hop, 14, 0, TAU); x.clip();
      person(x, p.x, p.y - hop + 34, 0.21, MATE_LOOKS[m.c % 4], { t: this.t + i, mood: f.mood === 'cheer' ? 'happy' : f.mood, hands: false });
      x.restore();
    });
    else {
      const live = office.live;
      circ(x, r.x + r.w - 84, r.y + r.h / 2, 6, live ? '#5dff9d' : '#b9aec0', 2);
      text(x, live ? `${mates.length + 1} LIVE` : 'FIRM', r.x + r.w - 72, r.y + r.h / 2 + 1, 16, live ? '#bfffd5' : '#e0d8e6', { a: 'left', d: 1 });
    }
  }

  drawBossBar(g) {
    const x = this.x, L = this.L, P = L.portrait, b = g.boss;
    const w = P ? 84 : 420, bx = P ? 170 : L.w / 2 - w / 2, by = P ? L.hudY + 32 : L.hudY + 34;
    text(x, P ? 'OMNISURE' : 'OMNISURE  ·  CONFIDENCE', bx + w / 2, by - 13, P ? 16 : 22, '#ff9ad5', { d: 1, stroke: C.ink, sw: 5 });
    box(x, bx, by, w, P ? 14 : 20, 8, 'rgba(20,10,30,.8)', 3);
    const ih = (P ? 14 : 20) - 6;
    box(x, bx + 3, by + 3, (w - 6) * this.bossGhost, ih, 5, '#fff', 0);
    if (b.hp) box(x, bx + 3, by + 3, (w - 6) * b.hp / b.max, ih, 5, b.phase === 2 ? '#ff5a5a' : '#ff5fc0', 0);
    this.drawOverload(g);
  }
  drawOverload(g) {
    const o = g.boss.over; if (!o) return;
    const x = this.x, L = this.L, P = L.portrait;
    const yy = L.tickY - 15, xx = L.w / 2, ww = P ? 280 : 380;
    box(x, xx - ww / 2, yy, ww, 30, 15, 'rgba(60,10,30,.92)', 3, '#ff6b6b');
    x.save(); rr(x, xx - ww / 2, yy, ww, 30, 15); x.clip(); x.fillStyle = 'rgba(255,70,90,.6)'; x.fillRect(xx - ww / 2, yy, ww * clamp(o.left / o.total), 30); x.restore();
    text(x, `OVERLOAD ${o.got}/${o.need} · ${Math.ceil(o.left)}s`, xx, yy + 16, P ? 16 : 20, '#fff', { d: 1, stroke: C.ink, sw: 4 });
  }

  drawTick(g) {
    const t = this.tick; if (!t || g.review || g.fix || g.boss?.over) return;
    if (t.t >= 1.6 && (this.coach || this.hint) && focused(g) && !focused(g).looked) return;
    const x = this.x, L = this.L, P = L.portrait;
    const a = clamp(t.t * 6) * clamp((4 - t.t) * 3);
    const size = P ? 14 : 18;
    font(x, size, 700);
    let s = `${t.head} ${t.s}`;
    if (x.measureText(s).width > L.w - 76) s = t.s;
    const w = Math.min(L.w - 20, x.measureText(s).width + 56), h = P ? 30 : 34;
    x.save(); x.globalAlpha = a;
    const y = L.tickY + (1 - outCubic(t.t * 5)) * 8;
    box(x, L.w / 2 - w / 2, y - h / 2, w, h, h / 2, 'rgba(30,18,36,.88)', 2.5, t.ok ? '#7dffb0' : '#ffb36b');
    circ(x, L.w / 2 - w / 2 + 18, y, 10, t.ok ? C.green : '#e08a2a', 0);
    icon(x, t.ok ? 'check' : 'x', L.w / 2 - w / 2 + 18, y, 13, '#fff', 4.5);
    text(x, s, L.w / 2 + 12, y + 1, size, '#fff', { max: w - 48 });
    x.restore();
  }

  drawLesson(g) {
    const c = focused(g);
    if (!c || g.phase !== 'play' || g.fix) return;
    const x = this.x, L = this.L, P = L.portrait;
    let msg = null, target = null;
    const how = (k, t) => this.keys && !P ? k : t;
    if (c.lesson === 'shred') { msg = how('Bad advice! Press ← to SHRED it.', 'Bad advice! Swipe left or tap SHRED.'); target = 'shred'; }
    else if (c.lesson === 'file') { msg = how('Sound advice. Press → to APPROVE it.', 'Sound advice. Swipe right or tap APPROVE.'); target = 'file'; }
    else if (c.lesson === 'lookup' && !c.looked) { msg = how('Not sure? Check your notes, or press SPACE to look it up.', 'Not sure? Check your notes or tap LOOKUP.'); target = 'look'; }
    else if (c.lesson === 'lookup') { const good = CLAIMS[c.claim].truth; msg = good ? 'The rule checks out. Approve it!' : 'The CRA disagrees. Shred it!'; target = good ? 'file' : 'shred'; }
    else if (this.hint && g.lookups > 0 && !c.looked) msg = how('Stuck? SPACE looks up the CRA rule.', 'Stuck? Tap LOOKUP for the CRA rule.');
    else if (this.coach) msg = this.coach;
    if (!msg) return;
    const v = this.vis.get(c.uid); if (!v) return;
    const size = c.lesson ? (P ? 16 : 22) : (P ? 14 : 18);
    const lines = wrap(x, msg, P ? L.w - 50 : 700, size, 800);
    font(x, size, 800);
    const w = Math.max(...lines.map(l => x.measureText(l).width)) + 36, h = lines.length * size * 1.25 + (c.lesson ? 18 : 12);
    if (!c.lesson && this.tick && this.tick.t < 1.6) return;
    if (!c.lesson && g.boss?.over) return;
    const y = c.lesson ? v.y - L.cardH / 2 - h - (P ? 14 : 22) : L.tickY - h / 2;
    const wob = 1 + (this.nudgeT ?? 0) * 0.08;
    x.save(); x.translate(L.w / 2, y + h / 2); x.scale(wob, wob);
    slab(x, -w / 2, -h / 2, w, h, 14, '#fff3a0', C.goldD, 4, 3);
    lines.forEach((l, i) => text(x, l, 0, -h / 2 + (c.lesson ? 9 : 6) + size * 0.62 + i * size * 1.25, size, C.ink, { w: 800 }));
    x.restore();
    if (target && target !== 'look' && !this.drag) {
      // ghost swipe hand
      const d = target === 'file' ? 1 : -1, o = (this.t * 0.9) % 1;
      const hx = v.x + d * (outCubic(o) * L.cardW * 0.3), hy = v.y + L.cardH / 2 + (P ? 34 : 44);
      x.globalAlpha = Math.sin(o * Math.PI);
      line(x, [v.x, hy, hx, hy], 8, 'rgba(255,255,255,.6)');
      circ(x, hx, hy, 16, '#fff', 4);
      x.globalAlpha = 1;
    }
  }

  drawToasts() {
    const x = this.x, L = this.L, P = L.portrait;
    this.toasts.forEach((t, i) => {
      const a = clamp(t.t * 5) * clamp((3 - t.t) * 3);
      const size = P ? 13 : 16;
      font(x, size, 800);
      const w = Math.min(L.w - 20, x.measureText(t.s).width + 48), h = P ? 26 : 32;
      const n = this.toasts.length - 1 - i;
      const cx = P ? L.w / 2 : L.w - w / 2 - 16, y = P ? L.sceneY + 14 + n * 29 : L.hudY + 104 + n * 38;
      if (P && n > 0) return;
      x.save(); x.globalAlpha = a; x.translate(cx + (P ? 0 : (1 - outCubic(t.t * 4)) * 60), y);
      box(x, -w / 2, -h / 2, w, h, h / 2, 'rgba(30,18,36,.9)', 2.5, t.col);
      icon(x, t.ic, -w / 2 + 18, 0, 16, t.col, 3.5);
      text(x, t.s, 10, 1, size, t.col, { w: 800, max: w - 44 });
      x.restore();
    });
  }

  drawParts() {
    const x = this.x;
    for (const p of this.parts) {
      const k = 1 - p.life / p.max, s = p.s * (p.k === 'conf' ? Math.min(1, k * 3) : 0.3 + k * 0.7);
      x.fillStyle = p.col;
      if (p.k === 'dot') { x.beginPath(); x.arc(p.x, p.y, s * 0.7, 0, TAU); x.fill(); continue; }
      x.save(); x.translate(p.x, p.y); x.rotate(p.rot);
      if (p.k === 'strip') x.fillRect(-s * 0.3, -s, s * 0.6, s * 2);
      else if (p.k === 'conf') x.fillRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.7 * Math.abs(Math.cos(p.rot * 0.7)) + 1);
      else if (p.k === 'star') { star(x, 0, 0, s * 1.3, s * 0.55); x.fill(); }
      else if (p.k === 'spark') x.fillRect(-s, -1.5, s * 2, 3);
      else if (p.k === 'heart') { heartPath(x, 0, 0, s); x.fill(); }
      x.restore();
    }
    const sp = this.scorePos(), fp = this.foePos();
    for (const c of this.coins) {
      if (c.t < 0) continue;
      const e = inCubic(c.t) * 0.6 + c.t * 0.4, to = c.foe ? fp : { x: sp.x - 40, y: sp.y };
      const mx = lerp(c.x, to.x, 0.5) + (c.foe ? -60 : 80), my = Math.min(c.y, to.y) - 60;
      const u = 1 - e, px = u * u * c.x + 2 * u * e * mx + e * e * to.x, py = u * u * c.y + 2 * u * e * my + e * e * to.y;
      if (c.foe) { circ(x, px, py, 11, c.col + '66', 0); circ(x, px, py, 6, '#fff', 2.5, c.col); }
      else { circ(x, px, py, 9, C.gold, 2.5); circ(x, px, py, 4.5, null, 1.5, C.goldD); }
    }
    for (const p of this.pops) {
      const k = p.t / p.max, s = outBack(p.t / 0.25);
      x.save(); x.globalAlpha = clamp((1 - k) * 3);
      font(x, p.size, 400, DISPLAY); const hw = x.measureText(p.s).width / 2 + 10;
      x.translate(clamp(p.x, hw, Math.max(hw, this.L.w - hw)), p.y + p.vy * outCubic(k)); x.rotate(p.rot); x.scale(s, s);
      text(x, p.s, 0, 0, p.size, p.col, { d: 1, stroke: C.ink, sw: p.size * 0.24, shadow: 3 });
      x.restore();
    }
  }

  drawBanner() {
    const b = this.banner, x = this.x, L = this.L;
    const k = outBack(b.t / 0.35), a = clamp((b.max - b.t) * 4);
    const y = L.portrait ? L.sceneY + L.sceneH / 2 : (L.lanes[0].y + L.lanes[1].y) / 2;
    x.save(); x.globalAlpha = a; x.translate(L.w / 2, y); x.rotate(-0.03); x.scale(1, k);
    const h = L.portrait ? 76 : 96;
    x.fillStyle = 'rgba(30,15,40,.8)'; x.fillRect(-L.w, -h / 2, L.w * 2, h);
    x.fillStyle = b.col; x.fillRect(-L.w, -h / 2, L.w * 2, 5); x.fillRect(-L.w, h / 2 - 5, L.w * 2, 5);
    text(x, b.s, 0, -h * 0.1, L.portrait ? 34 : 52, b.col, { d: 1, stroke: C.ink, sw: 10, shadow: 4, max: L.w - 40 });
    text(x, b.sub, 0, h * 0.28, L.portrait ? 15 : 20, '#fff', { w: 800, max: L.w - 40 });
    x.restore();
  }

  panel(cx, cy, w, h, k = 1) {
    const x = this.x;
    x.translate(cx, cy); x.scale(k, k);
    box(x, -w / 2 + 6, -h / 2 + 14, w, h, 22, 'rgba(10,5,20,.4)', 0);
    slab(x, -w / 2, -h / 2, w, h, 22, C.paper, C.tan, 8, 4);
    return { X: -w / 2, Y: -h / 2 };
  }

  drawFix(g) {
    const x = this.x, L = this.L, P = L.portrait, f = g.fix;
    const c = CLAIMS[f.claim], r = RULES[c.rule];
    x.fillStyle = `rgba(25,10,30,${0.55 * clamp(f.t * 5)})`; x.fillRect(-50, -50, L.w + 100, L.h + 100);
    const w = P ? L.w - 28 : 640, h = P ? 390 : 360;
    x.save();
    const { X, Y } = this.panel(L.w / 2, L.h / 2, w, h, 0.7 + 0.3 * outBack(f.t / 0.3));
    x.save(); rr(x, X, Y, w, h, 22); x.clip(); x.fillStyle = f.blocked ? '#1b8f8a' : C.red; x.fillRect(X, Y, w, 64); x.restore();
    line(x, [X, Y + 64, X + w, Y + 64], 3.5); box(x, X, Y, w, h, 22, null, 4);
    text(x, f.blocked ? 'Shield up! That one bounced.' : WHY[f.why][0], 0, Y + 34, P ? 24 : 32, '#fff', { d: 1, max: w - 30, stroke: 'rgba(0,0,0,.25)', sw: 5 });
    // the claim
    const qy = Y + 80;
    box(x, X + 20, qy, w - 40, 74, 12, c.truth ? '#e3f6ea' : '#fde4df', 2.5, c.truth ? C.green : C.red);
    const tag = c.truth ? 'TRUE' : 'FALSE';
    box(x, X + 30, qy + 22, 74, 30, 8, c.truth ? C.green : C.red, 0);
    icon(x, c.truth ? 'check' : 'x', X + 44, qy + 37, 14, '#fff', 4.5);
    text(x, tag, X + 78, qy + 38, 16, '#fff', { d: 1 });
    const ls = para(x, c.text, X + 116, qy + 6, w - 150, 62, P ? 16 : 20, C.ink, { w: 700 });
    if (!c.truth) for (const l of ls) line(x, [X + 114, l.y, X + 118 + l.w, l.y], 2.5, 'rgba(229,67,47,.75)');
    text(x, 'WHAT THE CRA SAYS', X + 24, qy + 100, 14, C.greenD, { a: 'left', w: 800 });
    para(x, r.why, X + 24, qy + 114, w - 48, P ? 90 : 70, P ? 19 : 23, C.ink, { w: 700, top: true });
    text(x, `Source: canada.ca · ${SOURCES[r.src][0]}`, 0, Y + h - 74, P ? 12 : 14, '#7a6a70', { w: 600, max: w - 40 });
    const ready = f.t >= T.fixLockSec;
    const bw = 220, byy = Y + h - 56;
    x.globalAlpha = ready ? 1 : 0.4;
    slab(x, -bw / 2, byy, bw, 40, 12, C.ink, '#000', 4, 0);
    x.save(); rr(x, -bw / 2, byy, bw, 40, 12); x.clip(); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(-bw / 2, byy, bw * clamp(f.t / T.fixAutoSec), 40); x.restore();
    text(x, g.hearts <= 0 ? 'See results' : this.keys && !P ? 'Got it  (Enter)' : 'Got it', 0, byy + 21, 20, '#fff', { d: 1 });
    x.restore();
  }

  reviewRect() {
    const L = this.L, S = L.stage;
    if (L.portrait) return { x: 10, y: S.y - 4, w: L.w - 20, h: L.btn.shred.y - S.y - 10 };
    return { x: S.x - 10, y: S.y - 6, w: S.w + 20, h: L.deskY - S.y + 30 };
  }
  drawReview(g) {
    const x = this.x, L = this.L, P = L.portrait, rv = g.review, R = this.reviewRect();
    const k = outBack(rv.age / 0.35);
    x.save(); x.translate(R.x + R.w / 2, R.y + R.h / 2); x.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); x.translate(-R.w / 2, -R.h / 2);
    box(x, 6, 14, R.w, R.h, 22, 'rgba(10,5,20,.4)', 0);
    slab(x, 0, 0, R.w, R.h, 22, '#f6f2ff', C.violetD, 8, 4);
    x.save(); rr(x, 0, 0, R.w, R.h, 22); x.clip(); x.fillStyle = C.violet; x.fillRect(0, 0, R.w, 70);
    const fr = clamp(rv.left / rv.fuse);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 62, R.w, 8);
    x.fillStyle = rv.freeze > 0 ? C.cyan : rv.left < T.warnFuseSec ? '#ff6b6b' : '#ffe27a'; x.fillRect(0, 62, R.w * fr, 8);
    x.restore(); box(x, 0, 0, R.w, R.h, 22, null, 4);
    icon(x, 'spark', 30, 31, 28, '#fff');
    text(x, `Fact check ${rv.who}`, 54, 22, P ? 22 : 28, '#fff', { d: 1, a: 'left', max: R.w - 70 });
    text(x, this.keys && !P ? 'Strike out every false line (1 2 3), then rebut (Enter).' : 'Tap every false line to strike it, then REBUT.', 54, 47, P ? 13 : 16, '#eadfff', { a: 'left', w: 700, max: R.w - 66 });
    const notes = P ? 74 : 0;
    const top = 82, avail = R.h - top - 12 - notes, lh = avail / 3;
    rv.lines.forEach((l, i) => {
      const c = CLAIMS[l.claim], y = top + i * lh, bh = lh - 10;
      let fill = '#fff', edge = '#b9a8ea';
      if (l.struck) { fill = '#ffe6e1'; edge = C.red; }
      if (l.looked && !rv.done) edge = '#1b8f8a';
      if (rv.done) { fill = l.ok ? '#dcf7e6' : '#ffd9d4'; edge = l.ok ? C.green : C.red; }
      const cur = this.keys && !P && rv.cursor === i && !rv.done;
      box(x, 14, y, R.w - 28, bh, 14, fill, cur ? 5 : 3, cur && !l.struck ? C.violetD : edge);
      circ(x, 44, y + bh / 2, 17, rv.done ? edge : l.struck ? C.red : '#ece5ff', 3, rv.done || l.struck ? C.ink : C.violetD);
      if (rv.done) icon(x, l.ok ? 'check' : 'x', 44, y + bh / 2, 20, '#fff', 4.5);
      else if (l.struck) icon(x, 'x', 44, y + bh / 2, 18, '#fff', 4.5);
      else text(x, String(i + 1), 44, y + bh / 2 + 1, 20, C.violetD, { d: 1 });
      const showWhy = rv.done || l.looked;
      const tw = R.w - 28 - 76 - (rv.done && !P ? 80 : 0);
      const ls = para(x, c.text, 74, y + 4, tw, showWhy ? bh * 0.55 : bh - 8, P ? 18 : 23, l.struck && !rv.done ? '#9a4a40' : C.ink, { w: 750, min: 11 });
      if (l.struck || (rv.done && !c.truth)) for (const q of ls) line(x, [70, q.y + 1, 78 + q.w, q.y - 1], 3.5, 'rgba(229,67,47,.85)');
      if (showWhy) para(x, (c.truth ? 'True: ' : 'False: ') + RULES[c.rule].memo, 74, y + bh * 0.56, tw, bh * 0.4, P ? 13 : 16, c.truth ? C.greenD : C.redD, { w: 800, min: 10 });
      if (rv.done && !P) text(x, c.truth ? 'TRUE' : 'FALSE', R.w - 60, y + bh / 2, 22, c.truth ? C.greenD : C.redD, { d: 1 });
      this.hits.push({ id: 'line', i, x: R.x + 14, y: R.y + y, w: R.w - 28, h: bh });
    });
    if (P) {
      const ny = R.h - notes - 6;
      box(x, 14, ny, R.w - 28, notes - 4, 10, '#fff1a6', 2.5);
      g.memos.forEach((ri, i) => text(x, '• ' + RULES[ri].memo, 24, ny + 13 + i * 22, 13, C.ink, { a: 'left', w: 700, max: R.w - 48 }));
    }
    x.restore();
  }

  drawIntro(g) {
    const x = this.x, L = this.L, P = L.portrait, t = g.phaseT;
    const k = outBack(t / 0.4), out = clamp((t - (T.introSec - 0.3)) / 0.3);
    const cl = CLIENTS[g.def.client];
    x.save(); x.globalAlpha = 1 - out;
    const cy = (L.lanes[0].y + L.lanes[1].y) / 2;
    x.translate(L.w / 2 + inCubic(out) * L.w * 0.6 - (1 - k) * L.w * 0.5, cy);
    const w = P ? L.w - 30 : 600, h = P ? 230 : 250;
    // tear-off calendar page
    x.save(); x.translate(0, 0); x.rotate(-0.02);
    slab(x, -w / 2, -h / 2, w, h, 20, C.paper, C.tan, 8, 4);
    x.save(); rr(x, -w / 2, -h / 2, w, h, 20); x.clip(); x.fillStyle = g.boss ? '#6a2fb0' : C.red; x.fillRect(-w / 2, -h / 2, w, 70); x.restore();
    box(x, -w / 2, -h / 2, w, h, 20, null, 4);
    for (const d of [-1, 1]) box(x, d * w * 0.3 - 8, -h / 2 - 14, 16, 32, 8, '#555', 3);
    text(x, `${g.def.date}  ·  ${g.boss ? 'FINAL SHIFT' : `SHIFT ${g.shift + 1} OF ${SHIFTS.length}`}`, 0, -h / 2 + 38, P ? 24 : 30, '#fff', { d: 1 });
    text(x, g.def.name, 0, -h / 2 + 112, P ? 42 : 56, C.ink, { d: 1, max: w - 40 });
    text(x, `Client: ${cl.name}, ${cl.job.toLowerCase()}`, 0, -h / 2 + 158, P ? 16 : 20, C.redD, { w: 800, max: w - 30 });
    para(x, g.def.brief, -w / 2 + 30, -h / 2 + 174, w - 60, h - 184, P ? 15 : 18, '#5a4a55', { a: 'center', w: 600 });
    x.restore(); x.restore();
  }

  drawOutro(g) {
    const x = this.x, L = this.L, t = g.phaseT;
    if (g.boss && t < 0.9) return;
    const tt = g.boss ? t - 0.9 : t;
    const s = 1 + Math.max(0, 1 - tt / 0.15) * 1.5;
    x.save(); x.translate(L.w / 2, (L.lanes[0].y + L.lanes[1].y) / 2); x.rotate(-0.1); x.scale(s * (L.portrait ? 0.62 : 1), s * (L.portrait ? 0.62 : 1));
    x.globalAlpha = clamp(tt * 8);
    box(x, -250, -80, 500, 160, 24, 'rgba(255,248,232,.95)', 10, C.green);
    box(x, -234, -64, 468, 128, 14, null, 4, C.green);
    text(x, g.boss ? 'FILED!' : 'RETURN FILED', 0, -8, g.boss ? 100 : 70, C.green, { d: 1, max: 430 });
    text(x, g.stats.wrong === 0 ? '★ FLAWLESS SHIFT ★' : `${CLIENTS[g.def.client].name} is in the clear`, 0, 44, 24, C.greenD, { w: 800 });
    x.restore();
  }

  hit(px, py) {
    const L = this.L, X = px / L.k, Y = py / L.k;
    for (const n in L.btn) { const b = L.btn[n]; if (X >= b.x - 4 && X <= b.x + b.w + 4 && Y >= b.y - 4 && Y <= b.y + b.h + 8) return { id: n }; }
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (X >= h.x && X <= h.x + h.w && Y >= h.y && Y <= h.y + h.h) return h; }
    return null;
  }
}

// Title-screen diorama: the cast loiters while paperwork drifts past.
const DRIFT = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ i, k: Object.keys(KIND)[i % 5] }));
View.prototype.drawTitle = function (dt) {
  const keep = this.L, keepCache = this.cache;
  if (this.titleFor !== keep) {
    const L = { ...keep };
    if (L.portrait) { L.sceneY = L.h * 0.08; L.deskY = Math.min(L.h * 0.66, L.h - 330 / L.k * 0.95); L.sceneH = L.deskY - L.sceneY; }
    else L.deskY = L.h * 0.74;
    this.titleL = L; this.titleFor = keep; this.titleCache = {};
  }
  this.L = this.titleL; this.cache = this.titleCache;
  try { this.titleScene(dt); } finally { this.L = keep; this.cache = keepCache; }
};
View.prototype.titleScene = function (dt) {
  this.t += dt;
  const x = this.begin(), L = this.L, t = this.fx.motion ? this.t : 1;
  this.backdrop(0);
  const short = !L.portrait && L.ch <= 520;
  for (const d of DRIFT) {
    const o = ((t * 0.05 + d.i / 8) % 1), K = KIND[d.k];
    const px = lerp(-80, L.w + 80, o), py = L.deskY * (0.25 + ((d.i * 0.37) % 0.6)) + Math.sin(t + d.i) * 14;
    x.save(); x.translate(px, py); x.rotate(Math.sin(t * 0.8 + d.i * 2) * 0.25); x.globalAlpha = 0.55;
    box(x, -44, -28, 88, 56, 9, '#fff', 3); x.save(); rr(x, -44, -28, 88, 56, 9); x.clip(); x.fillStyle = K.band; x.fillRect(-44, -28, 88, 15); x.restore();
    box(x, -44, -28, 88, 56, 9, null, 3);
    box(x, -34, -4, 60, 6, 3, '#cfc8d6', 0); box(x, -34, 9, 42, 6, 3, '#cfc8d6', 0);
    x.restore();
  }
  const ps = Math.min(0.95, L.h / 1000);
  const cast = L.portrait ? [[2, 0.2, ps], [0, 0.8, ps], [1, 0.5, ps * 1.08]] : [[3, 0.08, 0.95], [2, 0.21, 1.05], [1, 0.8, 1.0], [0, 0.92, 0.95]];
  const cyc = Math.floor(t / 2.2);
  if (!short) {
    if (L.portrait) robot(x, L.w * 0.5 + Math.sin(t * 0.7) * 80, Math.max(L.h * 0.36, L.deskY - 330 * ps), 0.55 * ps / 0.8, { t, mood: cyc % 3 ? 'smug' : 'happy', look: Math.cos(t * 0.7) });
    else robot(x, L.w * 0.13 + Math.sin(t * 0.6) * 24, L.deskY * 0.36, 0.8, { t, mood: cyc % 4 === 3 ? 'happy' : 'smug', look: 1, gesture: Math.max(0, Math.sin(t * 1.3)) });
    cast.forEach(([c, fx, s], i) => {
      const happy = (cyc + i) % 4 === 0;
      person(x, L.w * fx, L.deskY + 8, s, LOOKS[c], { t: t + i * 1.3, mood: happy ? 'happy' : (cyc + i) % 7 === 5 ? 'worry' : 'idle', look: fx < 0.5 ? 0.7 : fx > 0.5 ? -0.7 : 0, phone: i % 2 === 0, hop: happy ? Math.abs(Math.sin(t * 7)) * 10 : 0 });
    });
  }
  x.drawImage(this.layer('d', 0), 0, 0, L.w, L.h);
  if (!L.portrait && !short) {
    shredder(x, L.w * 0.14, L.h - 36, 1.15, (t % 3) < 0.4 ? 1 : 0, t, 0.6);
    tray(x, L.w * 0.86, L.h - 44, 1.15, 0, 5);
    mug(x, L.w * 0.25, L.h - 50, 1.2, t);
  }
  const g = x.createRadialGradient(L.w / 2, L.h * 0.4, L.h * 0.2, L.w / 2, L.h * 0.5, Math.max(L.w, L.h) * 0.75);
  g.addColorStop(0, 'rgba(20,10,30,0)'); g.addColorStop(1, 'rgba(20,10,30,.5)');
  x.fillStyle = g; x.fillRect(0, 0, L.w, L.h);
};

export function portrait(canvas, who, mood = 'happy') {
  const x = canvas.getContext('2d'), s = canvas.width;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, s, s);
  if (who === 'boss') {
    x.fillStyle = '#3a2a55'; x.fillRect(0, 0, s, s);
    robot(x, s / 2, s * 0.52, s / 250, { t: 1, mood: mood === 'dead' ? 'dead' : 'smug', crown: true, body: '#ffe9f0', shade: '#e3a9c4', trim: '#d6336c', glow: '#ff7ad9' });
  } else {
    x.fillStyle = ['#bfe0f5', '#cfe8c4', '#f8d7b0', '#e3d4f5', '#c9c3ef'][who]; x.fillRect(0, 0, s, s);
    person(x, s / 2, s * 1.28, s / 190, LOOKS[who], { t: 1, mood, hands: false });
  }
}
export function badge(canvas, name, col) {
  const x = canvas.getContext('2d'), s = canvas.width;
  x.clearRect(0, 0, s, s);
  circ(x, s / 2, s / 2, s / 2 - 5, col, 7);
  circ(x, s / 2 - s * 0.12, s / 2 - s * 0.14, s * 0.16, 'rgba(255,255,255,.18)', 0);
  icon(x, name, s / 2, s / 2, s * 0.56, '#fff', 2.6);
}
