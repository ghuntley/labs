// The rules inside the egg. No DOM, no clocks: step() advances a fixed dt and
// everything that happened lands in world.events for the view and the mixer.
import { T } from './tuning.js';
import { ICONS, ICON, DAYS, GOALS, TRICKS, LINES, THOUGHTS } from './content.js';
import { rng, clamp, approach } from './rng.js';

export const MAX_SCORE = 9_999_999;
const FOOD = { meal: 1, cake: 1, crumb: 1, gold: 1 };
export const isFood = k => !!FOOD[k];
// Two room shapes: a wide one, and a snug one for upright phones.
// `lift` scales jump height and button height together, so the same share of a
// full jump reaches the buttons in either room.
const room = (W, gap, bw, lift, slow) => {
  const H = T.jumpHeight * lift, apex = T.jumpApexSec * slow, clear = (T.floorY - T.petH - T.iconY) * lift, iconY = T.floorY - T.petH - clear;
  return { W, gap, bw, lift, iconY, ceilY: iconY - (T.iconY - T.ceilY), g: (2 * H) / (apex * apex), v: (2 * H) / apex };
};
export const ROOMS = { wide: room(960, 172, 84, 1, 1), snug: room(540, 106, 84, 1.4, 1.15) };
export const iconX = (i, R = ROOMS.wide) => R.W / 2 + (i - (ICONS.length - 1) / 2) * R.gap;
const blankStats = () => ({ trained: 0, steered: 0, catches: 0, juggles: 0, hops: 0, splats: 0, poopHits: 0, banks: 0, busted: 0, dodges: 0, jabs: 0, hacks: 0, tricks: 0, hits: 0, bestMult: 1, eaten: 0, poops: 0, beeps: 0, presses: 0, bestJuggle: 0 });
export const noInput = () => ({ x: 0, jump: false, jumpP: false, kickP: false, beepP: false, poopP: false });

export function makePet(o = {}) {
  const muts = [...(o.muts ?? [])];
  const p = {
    id: o.id ?? 0, name: o.name ?? 'You', skin: o.skin ?? 0, muts, bot: !!o.bot, remote: !!o.remote,
    x: o.x ?? -1, y: T.floorY, px: 0, py: 0, vx: 0, vy: 0, face: 1, ground: true,
    coyote: 0, jumpBuf: 0, jumpT: 0, cut: true, airJumps: 0, airKicks: 0,
    kickT: 0, kickCd: 0, kickBuf: 0, kickDir: 1, beepCd: 0, beepT: 0,
    hearts: o.hearts ?? T.maxHearts, tummy: o.tummy ?? T.tummyStart, fun: o.fun ?? T.funStart,
    zaps: o.zaps ?? 1, zapT: 0, style: 0, digest: o.digest ?? 0, urge: 0,
    mercy: 0, tumble: 0, rush: 0, starve: 0, chew: 0, strain: 0, idle: 0, surf: 0, ward: muts.includes('halo'),
    score: o.score ?? 0, combo: 0, comboT: 0, mult: 1, hype: 0, zoomies: 0,
    alive: true, down: 0, in: noInput(), stats: blankStats(), lastHit: '', wish: null, emote: '', emoteT: 0,
    stage: o.stage ?? muts.length,
  };
  p.px = p.x; p.py = p.y;
  if (muts.includes('antenna') && o.zaps == null) p.zaps = 3;
  return p;
}
export const has = (p, m) => p.muts.includes(m);
export const maxZaps = p => T.maxZaps + (has(p, 'antenna') ? 2 : 0);

export class World {
  constructor(o = {}) {
    this.seed = o.seed ?? 1;
    this.r = rng(this.seed);
    this.dayIndex = o.day ?? 0;
    this.day = o.dayDef ?? DAYS[this.dayIndex];
    // Later lives swap one goal for a variant.
    if (o.remix && this.day.alt) {
      const r = rng(o.remix + this.dayIndex * 31), goals = [...this.day.goals], alt = r.pick(this.day.alt);
      if (!goals.includes(alt) && r.chance(0.75)) goals[this.dayIndex >= 3 ? 2 : r.int(1, 2)] = alt;
      this.day = { ...this.day, goals };
    }
    this.mode = o.mode ?? 'solo'; // solo | party
    this.t = 0;
    this.len = o.len ?? this.day.sec;
    this.clock = 0;
    this.over = false;
    this.won = false;
    this.pets = []; this.props = []; this.pests = []; this.hazards = []; this.events = [];
    this.nid = 1;
    const R = this.room = ROOMS[o.room] ?? ROOMS.wide;
    this.W = R.W; this.top = R.iconY;
    this.buttons = ICONS.map((c, i) => ({ i, id: c.id, x: iconX(i, R), y: R.iconY, w: R.bw, cd: 0, hit: 0 }));
    this.wisdom = { meal: 0, cake: 0, flush: 0, toy: 0, meds: 0, ...(o.wisdom ?? {}) };
    this.hackOn = o.hack ?? true;
    this.god = !!o.god;
    this.assist = !!o.assist;
    this.calm = !!o.calm; // no pests or hazards (capture, tests)
    this.owner = { who: this.day.owner, state: 'away', t: 0, dur: 0, cursor: -1, from: -1, fuse: 0, fuseMax: 1, extends: 0, left: 0, att: 0,
      by: null, right: false, stubbornAt: 0, next: this.r.range(...this.day.checkIn) * 0.6, rest: 0, caller: null, mood: 'idle', moodT: 0, target: null, hold: false };
    this.look = { state: 'board', t: this.day.look ? 7 : 0 };
    this.noise = 0; this.noiseWarned = false;
    this.jail = null; // { who, t }
    this.tilt = 0; this.shake = null;
    this.timers = { pest: this.day.pests.from, poke: 5, shake: 11, crumb: 6 };
    this.show = this.day.show ? { trick: null, n: 0, need: 1, t: 0, max: 10, gap: 2.5, crowd: 30, last: [], done: 0 } : null;
    this.goalsDone = new Set();
    this.script = null; // tutorial gate
    this.director = o.director ?? null; // party referee bridge
    this.hitStop = 0;
    this.lastLine = '';
    this.waveSide = 1;
  }

  add(p) { if (p.x < 0) p.x = p.px = this.W / 2; this.pets.push(p); return p; }
  get me() { return this.pets[0]; }
  get remaining() { return Math.max(0, this.len - this.clock); }
  emit(type, o = {}) { const e = { type, t: this.t, ...o }; this.events.push(e); return e; }
  line(list) {
    if (!Array.isArray(list)) return list;
    let s = this.r.pick(list);
    if (s === this.lastLine && list.length > 1) s = list[(list.indexOf(s) + 1) % list.length];
    return (this.lastLine = s);
  }
  say(text, who = this.owner.who, mood, pri = 0) {
    const s = this.line(text);
    if (mood) { this.owner.mood = mood; this.owner.moodT = 1.8; }
    this.emit('say', { text: s, who, pri });
  }
  think(p, key) { if (!p.bot && !p.remote) this.emit('think', { p, text: this.line(THOUGHTS[key]) }); }
  get L() { return this.owner.who === 'tank' ? LINES.tank : null; }

  // ------------------------------------------------------------------ input
  clearInput(p) { p.in = noInput(); p.jumpBuf = 0; p.kickBuf = 0; }

  // ------------------------------------------------------------------ step
  step(dt = T.stepSec) {
    for (const p of this.pets) { p.px = p.x; p.py = p.y; }
    for (const q of this.props) { q.px = q.x; q.py = q.y; }
    for (const q of this.pests) { q.px = q.x; q.py = q.y; }
    if (this.over) return;
    this.t += dt;
    if (!this.script?.freeze) this.clock += dt;
    for (const b of this.buttons) { b.cd -= dt; b.hit = Math.max(0, b.hit - dt); }
    for (const p of this.pets) if (!p.remote) this.stepPet(p, dt);
    this.stepProps(dt);
    this.stepPests(dt);
    this.stepHazards(dt);
    if (this.director) this.director.step(this, dt);
    else { this.stepOwner(dt); this.stepDay(dt); }
    this.script?.step?.(this, dt);
    if (!this.director) {
      this.checkGoals();
      if (this.clock >= this.len && !this.over && !this.endless) this.finish(true);
    }
  }

  finish(won) {
    if (this.over) return;
    this.over = true; this.won = won;
    if (won) {
      for (const g of this.day.goals ?? []) if (GOALS[g].max != null && this.goalMet(g)) this.completeGoal(g);
      const p = this.me;
      const bonus = p.hearts * 200 + (this.show ? Math.round(this.show.crowd) * 15 : 0);
      p.score = Math.min(MAX_SCORE, p.score + bonus);
      this.emit('dayEnd', { bonus, p });
    } else this.emit('dead', { p: this.me, cause: this.me.lastHit });
  }
  goalMet(g) { const G = GOALS[g], v = this.me.stats[G.stat]; return G.max != null ? v <= G.max : v >= G.n; }
  checkGoals() {
    if (!this.me || this.mode !== 'solo') return;
    for (const g of this.day.goals ?? []) if (GOALS[g].n != null && !this.goalsDone.has(g) && this.goalMet(g)) this.completeGoal(g);
  }
  completeGoal(g) {
    if (this.goalsDone.has(g)) return;
    this.goalsDone.add(g);
    this.me.score = Math.min(MAX_SCORE, this.me.score + 500);
    this.emit('goal', { id: g, text: GOALS[g].text, p: this.me });
  }

  // ------------------------------------------------------------------ scoring
  award(p, base, label, x = p.x, y = p.y - 80, style = 1) {
    if (!p || p.remote) return 0;
    const cap = (this.mode === 'party' ? 3 : T.maxMult) + (has(p, 'crown') ? (this.mode === 'party' ? 1 : 2) : 0);
    if (style > 0) {
      p.combo += style; p.comboT = T.comboSec * (has(p, 'crown') ? 1.6 : 1);
      const m = Math.min(cap, 1 + Math.floor(p.combo / T.comboPerStep));
      if (m > p.mult) { p.mult = m; this.emit('mult', { p, mult: m }); }
      p.stats.bestMult = Math.max(p.stats.bestMult, p.mult);
      p.style += style;
      if (p.style >= T.zapPerStyle) { p.style = 0; this.gainZap(p); }
      if (p.zoomies <= 0 && this.mode === 'solo') {
        p.hype += style;
        if (p.hype >= T.zoomiesNeed) { p.hype = 0; p.zoomies = T.zoomiesSec; this.emit('zoomies', { p }); }
      }
      this.director?.hype(p, style);
    }
    const pts = Math.round((base * p.mult * (p.zoomies > 0 || this.party ? 2 : 1) * (this.show ? T.showScoreMul : 1)) / 5) * 5;
    p.score = Math.min(MAX_SCORE, p.score + pts);
    this.emit('score', { p, pts, label, x, y, style });
    return pts;
  }
  breakCombo(p) { if (p.mult > 1) this.emit('comboLost', { p }); p.combo = 0; p.mult = 1; p.comboT = 0; }
  gainZap(p, n = 1) {
    if (!this.hackOn) return;
    const before = p.zaps; p.zaps = Math.min(maxZaps(p), p.zaps + n);
    if (p.zaps > before) this.emit('zap', { p });
  }
  emote(p, e, t = 0.8) { p.emote = e; p.emoteT = t; }

  // ------------------------------------------------------------------ pet
  stepPet(p, dt) {
    const I = p.in;
    p.emoteT -= dt; p.beepT -= dt; p.beepCd -= dt; p.kickCd -= dt; p.chew -= dt; p.strain -= dt; p.mercy -= dt;
    if (!p.alive) {
      I.jumpP = I.kickP = I.beepP = I.poopP = false;
      if (this.mode === 'party' && (p.down -= dt) <= 0) this.respawn(p);
      return;
    }
    // needs
    const drain = (this.script?.freeze ? 0.15 : 1) * (this.assist ? 0.6 : 1);
    const stink = this.props.reduce((n, q) => n + (q.kind === 'poop' && !q.fly ? 1 : 0), 0);
    p.tummy = Math.max(0, p.tummy - T.tummyDrainPerSec * (has(p, 'cheeks') ? 0.6 : 1) * drain * dt * (this.mode === 'party' ? 1.3 : 1));
    p.fun = Math.max(0, p.fun - (T.funDrainPerSec + Math.min(3, stink) * T.poopStinkPerSec) * drain * dt);
    if ((p.tummy <= 0 || p.fun <= 0) && !this.script?.freeze) {
      p.starve += dt;
      if (p.starve >= T.starveEverySec || (p.starve > 1 && !p.starved)) {
        p.starve = 0; p.starved = true;
        this.hurt(p, p.tummy <= 0 ? 'hungry' : 'bored', 0, true);
        if (!p.alive) return;
      }
    } else { p.starve = 0; p.starved = false; }
    if (p.rush > 0) p.rush -= dt;
    if (p.zoomies > 0) { p.zoomies -= dt; if (p.zoomies <= 0) this.emit('zoomiesEnd', { p }); }
    if (p.comboT > 0 && (p.comboT -= dt) <= 0) { if (p.mult > 1) this.emit('comboEnd', { p }); p.combo = 0; p.mult = 1; }
    if (this.hackOn && p.zaps < maxZaps(p)) {
      p.zapT += dt * (has(p, 'antenna') ? 2 : 1) * (this.day.night ? 1.5 : 1) * (this.show ? 1.6 : 1);
      if (p.zapT >= T.zapRegenSec) { p.zapT = 0; this.gainZap(p); }
    }
    // digestion
    if (p.digest >= 1) {
      if (p.urge === 0) { this.emit('urge', { p }); if (this.r.chance(0.5)) this.think(p, 'urge'); }
      p.urge += dt;
      if (p.urge >= T.poopUrgeSec && !this.script?.holdPoop) this.poop(p, false);
    }
    p.wish = this.wishFor(p);

    // control lock while tumbling
    let ctl = true;
    if (p.tumble > 0) { p.tumble -= dt; ctl = false; }
    const ax = ctl ? clamp(I.x, -1, 1) : 0;

    // buffers
    if (I.jumpP) { p.jumpBuf = T.on.jumpBuffer ? T.jumpBufferMs / 1000 : dt * 0.5; }
    if (I.kickP) { p.kickBuf = T.on.actionBuffer ? T.actionBufferMs / 1000 : dt * 0.5; }
    if (I.beepP && ctl) this.beep(p);
    if (I.poopP && ctl) {
      if (p.digest >= T.poopMin || (has(p, 'chili') && !p.ground && p.digest >= 0.25)) this.poop(p, true);
      else this.refuse(p, 'poop');
    }
    if (I.x || I.jumpP || I.kickP || I.beepP || I.poopP) p.idle = 0;
    else { const was = p.idle; p.idle += dt; if (was < 6 && p.idle >= 6 && this.mode === 'solo' && !this.script) this.think(p, p.tummy < T.lowNeed ? 'hungry' : p.fun < T.lowNeed ? 'bored' : 'idle'); }
    I.jumpP = I.kickP = I.beepP = I.poopP = false;

    // horizontal
    const top = T.runSpeed * (p.rush > 0 || p.zoomies > 0 ? T.rushSpeedMul : 1);
    if (p.kickT > 0) {
      p.kickT -= dt;
      p.vx = p.kickDir * T.kickSpeed; p.vy = 0;
      this.kickSweep(p);
      if (p.kickT <= 0) p.vx = p.kickDir * top * (1 + T.kickCarry * 0.4);
    } else if (ctl) {
      const target = ax * top;
      const acc = top / T.runAccelSec, dec = top / T.runStopSec;
      const air = p.ground ? 1 : T.airControl;
      if (ax !== 0) {
        p.face = ax > 0 ? 1 : -1;
        const turning = p.vx * ax < 0;
        if (!turning && Math.abs(p.vx) > top) p.vx = approach(p.vx, target, (top / T.carryDecaySec) * dt);
        else p.vx = approach(p.vx, target, acc * air * (turning ? T.turnBoost : 1) * dt);
        if (turning && p.ground && Math.abs(p.vx) > 200 && this.r.chance(0.1)) this.emit('skid', { p, x: p.x, y: p.y });
      } else if (p.ground) p.vx = approach(p.vx, 0, dec * (this.shake?.on ? 0.15 : 1) * dt);
      else p.vx = approach(p.vx, 0, dec * 0.12 * dt);
    } else if (p.ground) p.vx = approach(p.vx, 0, 1400 * dt);

    // jumping
    if (p.ground) { p.coyote = T.on.coyote ? T.coyoteMs / 1000 : 0; p.airJumps = has(p, 'ears') ? 1 : T.airJumps; p.airKicks = has(p, 'tail') ? 2 : T.airKicks; }
    else p.coyote -= dt;
    if (p.jumpBuf > 0 && ctl) {
      if (p.ground || p.coyote > 0) this.jump(p, 1);
      else if (p.airJumps > 0 && p.jumpBuf > (T.jumpBufferMs / 1000) - 0.05 - dt) { p.airJumps--; this.jump(p, 0.85); this.emit('doubleJump', { p, x: p.x, y: p.y }); }
    }
    p.jumpBuf -= dt;
    if (p.kickBuf > 0 && ctl && p.kickCd <= 0 && p.kickT <= 0) {
      if (p.ground || p.airKicks > 0) this.kick(p, ax);
    }
    p.kickBuf -= dt;

    // gravity
    if (!p.ground && p.kickT <= 0) {
      p.jumpT += dt;
      if (!p.cut && !I.jump && p.vy < 0 && p.jumpT >= T.minHopSec) { p.cut = true; if (T.on.variableJump) p.vy *= T.jumpCutMul; }
      let g = this.room.g;
      if (p.vy > 0) g *= T.fallGravityMul;
      else if (T.on.apexHang && I.jump && -p.vy < this.room.v * T.hangBand) g *= T.hangGravityMul;
      if (T.on.apexHang && I.jump && p.vy >= 0 && p.vy < this.room.v * T.hangBand && !p.cut) g = this.room.g * T.hangGravityMul;
      p.vy = Math.min(T.fallCap, p.vy + g * dt);
    }

    // integrate
    const prevHead = p.y - T.petH;
    let shove = 0;
    if (this.shake?.on) shove = this.tilt * T.shakePull * (p.ground ? 0.45 : 0.3);
    p.x += (p.vx + shove + (p.surfV ?? 0) * (p.surf > 0 ? 1 : 0)) * dt;
    if (p.surf > 0) p.surf -= dt;
    p.y += p.vy * dt;
    const lo = T.wallPad, hi = this.W - T.wallPad;
    if (p.x < lo || p.x > hi) {
      p.x = clamp(p.x, lo, hi);
      if (p.kickT > 0) { p.kickT = 0; this.emit('wallBonk', { p, x: p.x, y: p.y - 30 }); }
      if (Math.abs(p.vx) > 500) this.emit('wallBonk', { p, x: p.x, y: p.y - 30 });
      p.vx = p.tumble > 0 ? -p.vx * 0.4 : 0;
    }
    if (p.vy < 0 && p.kickT <= 0) this.tryBonk(p, prevHead);
    if (p.y - T.petH < this.room.ceilY - 60) { p.y = this.room.ceilY - 60 + T.petH; if (p.vy < 0) p.vy = 0; }
    if (p.y >= T.floorY) {
      if (!p.ground) {
        const v = p.vy;
        this.emit('land', { p, x: p.x, y: T.floorY, v });
      }
      p.y = T.floorY; p.vy = 0; p.ground = true;
    } else if (p.ground && p.y < T.floorY - 0.01) p.ground = false;
  }

  jump(p, k) {
    if (p.kickT > 0) { p.kickT = 0; p.vx = p.kickDir * T.runSpeed * 1.25; }
    p.vy = -this.room.v * Math.sqrt(k); p.ground = false; p.coyote = 0; p.jumpBuf = 0; p.jumpT = 0; p.cut = false;
    this.emit('jump', { p, x: p.x, y: p.y });
  }
  refuse(p, what) {
    if ((p.refuseT ?? -1) > this.t) return;
    p.refuseT = this.t + 0.35;
    this.emit('refuse', { p, what });
  }

  kick(p, ax) {
    let dir = ax ? Math.sign(ax) : p.face;
    // magnetism: snap toward a nearby target when no direction is held
    if (T.on.magnetism && !ax) {
      let best = null, bd = T.kickMagnet + 60;
      for (const q of [...this.pests, ...this.props]) {
        if (q.dead || q.kind === 'zap' || Math.abs(q.y - p.y) > 70 || (q.born ?? 1) < 1) continue;
        if (isFood(q.kind)) continue;
        const d = Math.abs(q.x - p.x) - (Math.sign(q.x - p.x) === dir ? 40 : 0);
        if (d < bd) { bd = d; best = q; }
      }
      if (best && Math.abs(best.x - p.x) > 4) dir = Math.sign(best.x - p.x);
    }
    p.face = p.kickDir = dir;
    p.kickT = T.kickSec; p.kickBuf = 0;
    p.kickCd = T.kickCooldownSec * (has(p, 'tail') ? 0.6 : 1) + T.kickSec * 0.5;
    p.kicked = new Set();
    const air = !p.ground;
    if (air) {
      p.airKicks--; p.cut = true;
      p.stats.flips = (p.stats.flips ?? 0) + 1;
      this.trick('flip', p);
      if (this.watched()) { this.award(p, 60, 'FLIP!', p.x, p.y - 80); this.cheer(p); p.fun = Math.min(100, p.fun + 3); }
    }
    this.emit('kick', { p, x: p.x, y: p.y - 30, dir, air });
    this.kickSweep(p);
  }
  watched() { const s = this.owner.state; return s === 'watch' || s === 'choose' || s === 'press'; }
  cheer(p) {
    if ((this.cheerT ?? 0) > this.t) return;
    this.cheerT = this.t + 5;
    if (this.owner.state === 'watch') this.say(this.L ? this.L.watch : LINES.amazed, this.owner.who, 'wow');
  }

  kickSweep(p) {
    const cx = p.x + p.kickDir * 20, cy = p.y - 30, R = T.kickReach + 24;
    for (const q of this.pests) {
      if (q.dead || p.kicked.has(q.id) || q.kind === 'glitch') continue;
      if (Math.abs(q.x - cx) < R + 10 && Math.abs(q.y - 22 - cy) < 62) { p.kicked.add(q.id); this.splat(q, p, 'kick'); }
    }
    for (const q of this.props) {
      if (q.dead || q.gone || p.kicked.has(q.id) || q.kind === 'zap' || q.kind === 'coin' || q.kind === 'heart') continue;
      if (Math.abs(q.x - cx) < R && Math.abs(q.y - 18 - cy) < 58) {
        p.kicked.add(q.id);
        if (q.kind === 'ball') { this.bop(q, p, true); continue; }
        if (isFood(q.kind) && this.wants(p, q)) continue; // eat instead
        this.boot(q, p);
      }
    }
    if (has(p, 'tail')) for (const b of this.buttons) {
      if (!p.kicked.has('b' + b.i) && Math.abs(b.x - cx) < 70 && Math.abs(b.y - 36 - cy) < 70) { p.kicked.add('b' + b.i); this.bonk(b, p, 'kick'); }
    }
    if (this.mode === 'party') for (const o of this.pets) {
      if (o === p || !o.alive || p.kicked.has('p' + o.id)) continue;
      if (Math.abs(o.x - cx) < R && Math.abs(o.y - p.y) < 60) {
        p.kicked.add('p' + o.id);
        this.director.shove(p, o);
      }
    }
  }
  shoved(o, dir, by) {
    if (o.mercy > 0 || !o.alive || (o.shoveCd ?? 0) > this.t) return false;
    o.shoveCd = this.t + 1.5;
    o.vx = dir * 620; o.vy = -520; o.ground = false; o.cut = true; o.tumble = 0.35; o.kickT = 0; o.y -= 1;
    this.emote(o, 'dizzy', 0.9);
    this.emit('shoved', { p: o, by, x: o.x, y: o.y - 30, dir });
    return true;
  }
  boot(q, p) {
    // Lob toward the next button ahead so bank shots are findable.
    const dir = p.kickDir;
    q.fly = 1.2; q.owner = p; q.ground = false; q.age = Math.min(q.age, 4);
    const b = this.buttons.filter(b => (b.x - q.x) * dir > 30).sort((a, c) => Math.abs(a.x - q.x) - Math.abs(c.x - q.x))[0];
    const pestAhead = this.pests.some(e => !e.dead && e.kind !== 'glitch' && (e.x - q.x) * dir > 0 && Math.abs(e.x - q.x) < 420);
    if (b && (!pestAhead || !p.ground)) {
      const tt = 0.42, dx = b.x - q.x, dy = (b.y - 30) - q.y;
      q.vx = dx / tt; q.vy = dy / tt - 0.5 * T.propGravity * tt;
    } else { q.vx = dir * T.poopKick; q.vy = -260; }
    q.y -= 2;
    this.emit('boot', { p, q, x: q.x, y: q.y - 16, kind: q.kind });
  }

  beep(p) {
    if (p.beepCd > 0) return;
    const horn = has(p, 'horn');
    p.beepCd = T.beepCooldownSec; p.beepT = 0.28; p.stats.beeps++;
    const R = T.beepRadius * (horn ? 1.9 : 1);
    this.emit('beep', { p, x: p.x, y: p.y - 40, r: R, horn });
    this.trick('beep', p);
    for (const q of this.pests) {
      if (q.dead || Math.hypot(q.x - p.x, q.y - p.y) > R + 20) continue;
      if (q.kind === 'fly' || (horn && q.kind === 'germ')) this.splat(q, p, 'beep');
      else if (q.kind === 'germ') { q.stun = T.beepStunSec; q.vx = Math.sign(q.x - p.x || 1) * 260; this.emit('stun', { q, x: q.x, y: q.y - 40 }); }
    }
    for (const q of this.props) if (q.kind === 'ball' && Math.hypot(q.x - p.x, q.y - p.y) < R) this.bop(q, p, false);
    if (this.director) return this.director.beep(p);
    // consequences outside the glass
    if (this.day.look && this.look.state === 'look' && !this.jail) return this.bust('pruitt');
    if (this.day.look && this.look.state === 'warn') this.award(p, 40, 'CLOSE CALL', p.x, p.y - 90, 1);
    if (this.day.night && !this.jail) {
      this.noise += horn ? 0.4 : 0.24;
      if (this.noise >= 1) return this.bust('dad');
      if (this.noise > 0.62 && !this.noiseWarned) { this.noiseWarned = true; this.say(LINES.dad.warn, 'dad', null, 1); this.emit('dadStir', {}); }
    }
    const o = this.owner;
    if (o.state === 'away' && !this.jail) {
      const need = this.day.beeps ?? T.beepsToCall;
      o.att += horn || has(p, 'eyes') ? 1 : 1 / need + 0.001;
      o.caller = p; o.heard = this.t;
      this.emit('attention', { p, att: Math.min(1, o.att) });
      if (o.att >= 0.999) { o.att = 1; if (o.rest <= 0) this.call(p); }
    } else if (o.state === 'choose' && this.mode === 'solo') {
      // nagging buys a little time
      if (o.extends < T.maxExtends && !o.hold) { o.extends++; o.fuse = Math.min(o.fuseMax, o.fuse + T.fuseExtendSec * 0.6); this.emit('nag', { p }); }
    }
  }

  poop(p, manual) {
    const air = !p.ground;
    p.digest = 0; p.urge = 0; p.strain = 0.35; p.stats.poops++;
    const q = this.spawn('poop', p.x - p.face * 26, p.y - (air ? 6 : 10), { vx: -p.face * 90, vy: air ? 100 : -240 });
    q.owner = p; q.hot = has(p, 'chili');
    if (q.hot) q.fuseT = 1.6;
    const poops = this.props.filter(e => e.kind === 'poop' && !e.dead);
    if (poops.length > T.maxPoops) this.remove(poops[0]);
    this.emit('poop', { p, q, x: q.x, y: q.y, air });
    this.trick('poop', p);
    if (air && q.hot) { p.vy = -this.room.v * 1.05; p.cut = true; p.airKicks = Math.max(p.airKicks, 1); q.vy = 500; this.award(p, 80, 'ROCKET!', p.x, p.y - 80); this.emit('rocket', { p, x: p.x, y: p.y }); }
    else if (manual) this.award(p, 20, air ? 'BOMBS AWAY' : 'PARDON ME', p.x, p.y - 80, air ? 1 : 0);
    if (air) { q.fly = 1; }
    if (this.watched() && this.mode === 'solo' && this.r.chance(0.6)) this.say(this.L ? 'AGAIN! AGAIN!' : LINES.gross, this.owner.who, this.L ? 'happy' : 'shock');
    if (this.show && manual) this.show.crowd = Math.min(100, this.show.crowd + 3);
  }

  // ------------------------------------------------------------------ buttons
  tryBonk(p, prevHead) {
    const head = p.y - T.petH;
    for (const b of this.buttons) {
      if (prevHead >= b.y - 6 && head <= b.y + 2) {
        // Steering the cursor is forgiving; spending your own Zap takes a squarer hit.
        const steering = this.owner.state === 'choose' || !!this.script;
        const reach = Math.min(this.room.gap / 2, steering ? b.w / 2 + 8 + (T.on.bonkAssist ? T.bonkAssist : 0) : b.w / 2 - 4);
        if (Math.abs(p.x - b.x) <= reach) {
          // only the nearest button
          const near = this.buttons.reduce((a, c) => (Math.abs(c.x - p.x) < Math.abs(a.x - p.x) ? c : a));
          if (near !== b) continue;
          p.y = b.y + T.petH; p.vy = T.bonkRebound; p.cut = true;
          this.bonk(b, p, 'head');
          return;
        }
      }
    }
  }

  bonk(b, p, how = 'head') {
    if (b.cd > 0) return;
    b.cd = 0.25; b.hit = 0.3;
    this.emit('bonk', { p, i: b.i, x: b.x, y: b.y, how });
    if (this.script?.allow && !this.script.allow(b, this)) return this.refuse(p, 'locked');
    if (this.director) return this.director.bonk(p, b, how);
    const o = this.owner;
    if (how === 'bank') { p.stats.banks++; this.award(p, 150, 'BANK SHOT!', b.x, b.y + 40, 2); }
    if (this.day.look && this.look.state === 'look' && !this.jail && how !== 'bank') return this.bust('pruitt');
    if (o.state === 'choose') {
      if (o.cursor === b.i) { o.confirmed = p; this.press(); return; }
      o.from = o.cursor; o.cursor = b.i; o.by = p; o.confirmed = null;
      if (o.extends < T.maxExtends + 1) { o.extends++; o.fuse = Math.max(o.fuse, Math.min(o.fuseMax, 1.3)); }
      o.stubbornAt = 0;
      if (!has(p, 'eyes') && !o.resisted && !this.script && this.r.chance(this.day.stubborn)) { o.stubbornAt = T.stubbornSec * 0.75; o.resisted = true; o.fuse = Math.max(o.fuse, 1.9); }
      this.emit('steer', { p, i: b.i, from: o.from, x: b.x, y: b.y });
      if (has(p, 'eyes') || how === 'bank') { o.fuse = Math.min(o.fuse, 0.35); }
      if (this.r.chance(0.25)) this.think(p, 'steered');
      if ((this.steerSayT ?? 0) < this.t) { this.steerSayT = this.t + 2.5; this.say(this.L ? this.L.steered : LINES.steered, o.who, 'shock'); }
      return;
    }
    if (o.state === 'press' || o.state === 'arrive') { if (o.state === 'arrive') { o.queued = { i: b.i, p }; } return; }
    // hack it yourself
    const free = how === 'bank' || p.zoomies > 0;
    if (!this.hackOn) return this.refuse(p, 'locked');
    if (!free && p.zaps < 1) { b.hit = 0.3; return this.emit('noZap', { p, i: b.i, x: b.x, y: b.y }); }
    if (!free) p.zaps--;
    p.stats.hacks++;
    b.cd = 0.8;
    this.emit('hack', { p, i: b.i, x: b.x, y: b.y });
    this.fire(b.i, p, 'hack');
    if (o.state === 'watch' && this.r.chance(0.3)) this.say(this.L ? this.L.steered : LINES.hack, o.who, 'shock');
  }

  // What would genuinely help right now, best first.
  needs(p) {
    const out = [];
    const poops = this.props.filter(q => q.kind === 'poop' && !q.dead).length;
    const pests = this.pests.filter(q => !q.dead && q.kind !== 'glitch').length;
    const germs = this.pests.filter(q => !q.dead && q.kind === 'germ').length;
    const ball = this.props.some(q => q.kind === 'ball' && !q.dead);
    const food = this.props.filter(q => q.kind === 'meal' && !q.dead).length;
    if (p.tummy < 72 && food < 2) out.push(['meal', (80 - p.tummy) * 1.3]);
    if (poops >= 1 || germs >= 2) out.push(['flush', 22 + poops * 16 + germs * 10]);
    if (pests >= 1) out.push(['meds', 18 + pests * 16]);
    if (p.fun < 78 && !ball) out.push(['toy', (84 - p.fun) * 1.1]);
    if (p.fun < 70 || (p.tummy < 60 && p.fun < 85)) out.push(['cake', (80 - p.fun) * 0.8 + (70 - p.tummy) * 0.4]);
    if (this.show?.trick) { const ic = TRICKS[this.show.trick].icon; if (ic) out.push([ic, 200]); }
    return out.sort((a, b) => b[1] - a[1]);
  }
  wishFor(p) { const n = this.needs(p); return n.length && n[0][1] > 25 ? n[0][0] : null; }
  useful(p, id) { return this.needs(p).some(n => n[0] === id); }

  // ------------------------------------------------------------------ owner
  call(caller) {
    const o = this.owner;
    if (o.state !== 'away' || this.jail) return;
    Object.assign(o, { state: 'arrive', t: 0, dur: T.arriveSec, att: 0, cursor: -1, by: null, queued: null, target: caller ?? this.me, left: this.r.int(...this.day.presses) });
    this.emit('arrive', { who: o.who, called: !!caller });
    const L = this.L;
    if (!this.greeted && this.day.id === 'bedroom') { this.greeted = true; this.say(LINES.hello, o.who, 'happy', 1); }
    else this.say(L ? L.arrive : this.day.night ? LINES.arriveNight : this.day.look ? LINES.arriveClass : LINES.arrive, o.who, this.day.night ? 'sleepy' : this.day.look ? 'sus' : 'happy', 1);
  }
  choose() {
    const o = this.owner, p = o.target ?? this.me;
    const needs = this.needs(p), want = needs[0]?.[0];
    let pick = this.script?.pick;
    if (!pick) {
      const w = want ? T.baseWisdom + this.wisdom[want] : 0;
      if (want && this.r.chance(w)) pick = want;
      else {
        const bias = { ...this.day.bias };
        if (want && needs.length) for (const [k] of needs.slice(0, this.day.id === 'bedroom' ? 5 : 1)) bias[k] *= 0.15;
        if (o.cursor >= 0) bias[ICONS[o.cursor].id] *= 0.2;
        pick = this.r.weighted(bias);
      }
    }
    const fuse = this.day.fuse * (has(p, 'eyes') ? 1.4 : 1);
    Object.assign(o, { state: 'choose', t: 0, cursor: ICON[pick], from: -1, fuse, fuseMax: fuse, extends: 0, by: null, confirmed: null, resisted: false, stubbornAt: 0 });
    o.right = this.useful(p, pick);
    o.own = o.cursor;
    this.emit('choose', { i: o.cursor, right: o.right });
    this.say(this.L ? this.L.pick : o.right ? LINES.right[pick] : LINES.pick[pick], o.who, o.right ? 'smug' : this.day.night ? 'sleepy' : 'idle', 1);
    if (o.queued) { const q = o.queued; o.queued = null; if (q.i !== o.cursor) { this.buttons[q.i].cd = 0; this.bonk(this.buttons[q.i], q.p, 'head'); } }
  }
  press() {
    const o = this.owner, p = o.by ?? o.confirmed ?? o.target ?? this.me;
    const id = ICONS[o.cursor].id, b = this.buttons[o.cursor];
    const good = this.useful(p, id) || this.script?.good;
    o.state = 'press'; o.t = 0; o.dur = T.pressSec; o.left--;
    b.hit = 0.4;
    p.stats.presses++;
    this.emit('press', { i: o.cursor, x: b.x, y: b.y, good, who: o.who });
    if (good) {
      p.stats.trained++;
      const before = this.wisdom[id];
      this.wisdom[id] = Math.min(0.7, before + T.learnStep * (o.by ? 0.6 : 0.3) * (has(p, 'eyes') ? 2 : 1));
      if (o.by) { p.stats.steered++; this.award(p, 150, 'GOOD HUMAN!', b.x, b.y + 50, 2); }
      else this.award(p, o.confirmed ? 120 : 80, o.confirmed ? 'YES! THAT ONE!' : 'GOOD HUMAN!', b.x, b.y + 50, 1);
      this.emote(p, 'love', 1);
      this.emit('trained', { p, i: o.cursor, steered: !!o.by, x: b.x, y: b.y });
      if (!this.L && before < 0.3 && this.wisdom[id] >= 0.3) { this.say(LINES.learned[id], o.who, 'love', 2); this.emit('learned', { id, p }); }
      else if (!this.L && !o.by) this.say(LINES.yes, o.who, 'happy');
      else o.mood = 'happy', o.moodT = 1.5;
    }
    this.fire(o.cursor, p, 'owner');
  }
  get training() { const v = Object.values(this.wisdom); return v.reduce((a, b) => a + b, 0) / (v.length * 0.7); }

  leave(quiet) {
    const o = this.owner;
    o.state = 'leave'; o.t = 0; o.dur = T.leaveSec; o.cursor = -1; o.queued = null;
    this.emit('leave', { who: o.who });
    if (!quiet && this.r.chance(0.5)) this.say(this.L ? this.L.leave : this.day.night ? 'nnnight…' : LINES.leave, o.who, this.day.night ? 'sleep' : 'idle');
  }

  stepOwner(dt) {
    const o = this.owner;
    o.t += dt; o.moodT -= dt;
    if (o.moodT <= 0) o.mood = this.day.night ? (o.state === 'away' ? 'sleep' : 'sleepy') : 'idle';
    switch (o.state) {
      case 'away':
        o.rest -= dt;
        if (this.jail) break;
        if (o.att >= 1 && o.rest <= 0) { this.call(o.caller); break; }
        if (o.att < 1 && this.t - (o.heard ?? 0) > T.attentionHoldSec) o.att = Math.max(0, o.att - T.attentionDecayPerSec * dt);
        if (!this.script?.freeze && !this.calmOwner && !(this.day.look && this.look.state !== 'board')) {
          o.next -= dt;
          if (o.next <= 0 && o.rest <= 0) this.call(null);
        }
        break;
      case 'arrive': if (o.t >= o.dur) this.choose(); break;
      case 'choose':
        if (!o.hold) o.fuse -= dt;
        if (o.stubbornAt > 0 && (o.stubbornAt -= dt) <= 0 && o.by) {
          o.from = o.cursor; o.cursor = o.own; o.by = null; o.stubbornAt = 0;
          o.fuse = Math.max(o.fuse, 1.5);
          this.emit('resist', { i: o.cursor, from: o.from });
          this.say(this.L ? this.L.stubborn : LINES.stubborn, o.who, 'angry', 1);
        }
        if (o.fuse <= 0) this.press();
        break;
      case 'press': if (o.t >= o.dur) {
        o.state = 'watch'; o.t = 0; o.dur = o.left > 0 ? T.watchSec * 0.75 : T.watchSec;
        if (!this.script && o.moodT <= 0.6 && this.r.chance(0.3)) this.say(this.L ? this.L.watch : LINES.watch, o.who, 'happy');
      } break;
      case 'watch':
        if (o.t >= o.dur && !this.script?.holdWatch) {
          if (o.left > 0 && !this.script?.onePress) this.choose(); else this.leave();
        }
        break;
      case 'leave':
        if (o.t >= o.dur) { o.state = 'away'; o.t = 0; o.rest = T.ownerRestSec * (this.script ? 0.2 : 1); o.next = this.r.range(...this.day.checkIn); o.att = 0; }
        break;
    }
  }

  // ------------------------------------------------------------------ effects of buttons
  fire(i, p, src) {
    const id = ICONS[i].id, b = this.buttons[i];
    this.emit('fire', { i, id, x: b.x, y: b.y, src, p });
    const toward = Math.sign(this.W / 2 - b.x) || 1;
    switch (id) {
      case 'meal': {
        const n = T.mealsPerPress + (p && has(p, 'cheeks') ? 1 : 0);
        for (let k = 0; k < n; k++) this.spawn('meal', b.x, b.y + 44, { vx: ((k % 2 ? -0.7 : 1) * toward) * (150 + k * 70) * (this.W / 960 + 0.25) + this.r.range(-30, 30), vy: -160 - k * 60, delay: 0.1 + k * 0.4 });
        break;
      }
      case 'cake': this.spawn('cake', b.x, b.y + 44, { vx: toward * this.r.range(140, 300) * (this.r.chance(0.25) ? -0.6 : 1), vy: -200, delay: 0.1 }); break;
      case 'toy': {
        for (const q of this.props) if (q.kind === 'ball') this.remove(q);
        this.spawn('ball', b.x, b.y + 50, { vx: toward * 160, vy: -300 });
        break;
      }
      case 'flush': this.flush(-this.waveSide, p); this.trick('flush', p); break;
      case 'meds': {
        // Aimed at the nearest pest; with none about, the patient is you.
        const pests = this.pests.filter(q => !q.dead && q.kind !== 'glitch');
        let tgt = null;
        if (pests.length && (src !== 'owner' || this.owner.by || this.owner.right || this.owner.confirmed)) tgt = pests.sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0];
        this.hazards.push({ id: this.nid++, kind: 'needle', x: clamp(tgt ? tgt.x : p.x, 50, this.W - 50), track: tgt, t: -T.needleWarnSec, warn: T.needleWarnSec, by: p, done: false });
        this.emit('needleWarn', { x: this.hazards.at(-1).x });
        break;
      }
    }
  }
  flush(side, p) {
    this.waveSide = side;
    if (this.hazards.some(h => h.kind === 'wave')) return;
    this.hazards.push({ id: this.nid++, kind: 'wave', dir: -side, x: side < 0 ? -T.waveW : this.W + T.waveW, t: -T.waveWarnSec, warn: T.waveWarnSec, by: p, hitSet: new Set(), passed: new Set() });
    this.emit('waveWarn', { side, x: side < 0 ? 40 : this.W - 40 });
  }

  spawn(kind, x, y, o = {}) {
    const q = { id: this.nid++, kind, x: clamp(x, 30, this.W - 30), y, vx: o.vx ?? 0, vy: o.vy ?? 0, age: 0, ground: false, landed: false, fly: 0, rot: 0, juggle: 0, delay: o.delay ?? 0, ...o };
    q.px = q.x; q.py = q.y; q.seed = this.r();
    this.props.push(q);
    return q;
  }
  remove(q) { q.dead = true; }
  wants(p, q) { return q.kind === 'meal' || q.kind === 'crumb' ? p.tummy < 97 || this.mode === 'party' || !!this.show : true; }

  stepProps(dt) {
    for (const q of this.props) {
      if (q.dead) continue;
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.age += dt;
      if (q.fly > 0) q.fly -= dt;
      const ball = q.kind === 'ball';
      if (q.shared && this.director) this.director.place(q);
      else {
        if (!q.ground || q.vy < 0) {
          const drift = isFood(q.kind) && !q.landed && !(q.fly > 0);
          q.vy += (ball ? T.ballGravity : q.float ? 500 : drift && q.vy > 0 ? T.propGravity * 0.45 : T.propGravity) * dt;
          if (drift && q.vy > T.snackFall * this.room.lift ** 0.5) { q.vy = T.snackFall * this.room.lift ** 0.5; q.vx *= 1 - dt * 1.2; } // snacks drift so they can be caught
          q.x += q.vx * dt; q.y += q.vy * dt; q.ground = false;
        } else {
          q.vx = approach(q.vx, 0, (ball ? 120 : 900) * dt);
          if (this.shake?.on) q.vx += this.tilt * 900 * dt;
          q.x += q.vx * dt;
        }
        q.rot += q.vx * dt * 0.03;
        if (q.x < 24 || q.x > this.W - 24) { q.x = clamp(q.x, 24, this.W - 24); q.vx *= -0.7; }
        const lid = ball && !(q.bank > 0) ? this.top + 50 : this.room.ceilY;
        if (q.y < lid && q.vy < 0) { q.y = lid; q.vy = ball ? 60 : 0; }
        if (q.y >= T.floorY) {
          q.y = T.floorY;
          if (ball) {
            if (q.vy > 160) { this.emit('bounce', { q, x: q.x, y: q.y, v: q.vy }); q.vy = -Math.max(q.vy * T.ballBounce, q.age < T.ballLifeSec - 3 ? 520 : 0); if (q.juggle > 1) this.emit('juggleEnd', { q, n: q.juggle }); q.juggle = 0; q.last = null; }
            else if (q.vy > 0) { q.vy = 0; q.ground = true; }
            if (q.vy < 0) q.y -= 0.5;
          } else {
            if (!q.landed) this.emit('plop', { q, x: q.x, y: q.y, kind: q.kind });
            if (q.vy > 500 && q.kind !== 'poop') { q.vy *= -0.3; q.y -= 0.5; q.landed = true; q.fly = 0; }
            else { q.vy = 0; q.ground = true; q.landed = true; if (q.fly > 0 && q.kind === 'poop') { q.fly = 0; if (q.hot) this.explode(q); } }
          }
        }
      }
      // lifetimes
      if (isFood(q.kind) && !q.shared && q.age > T.foodLifeSec) { this.remove(q); this.emit('fizzle', { x: q.x, y: q.y - 16 }); continue; }
      if (ball && q.age > T.ballLifeSec) { this.remove(q); this.emit('ballPop', { x: q.x, y: q.y - 24 }); continue; }
      if ((q.kind === 'zap' || q.kind === 'coin' || q.kind === 'heart') && q.age > 10) { this.remove(q); continue; }
      if (q.kind === 'poop') {
        if (q.hot && (q.fuseT -= dt) <= 0) { this.explode(q); continue; }
        if (!q.hot && q.age > T.poopHatchSec && !this.calm && !this.script && this.mode === 'solo') {
          this.remove(q); this.spawnPest(this.dayIndex > 0 && this.r.chance(0.5) ? 'fly' : 'germ', q.x); continue;
        }
        if (this.mode === 'party' && q.age > 10) { this.remove(q); this.emit('fizzle', { x: q.x, y: q.y - 16 }); continue; }
      }
      // flying props hit things
      if (q.fly > 0 && !ball) {
        for (const e of this.pests) if (!e.dead && e.kind !== 'glitch' && Math.abs(e.x - q.x) < 46 && Math.abs(e.y - q.y) < 56) {
          if (q.kind === 'poop' && q.owner) { q.owner.stats.poopHits++; this.award(q.owner, 120, 'DIRTY HIT!', e.x, e.y - 70, 2); }
          this.splat(e, q.owner, 'prop');
          if (q.hot) this.explode(q); else { this.remove(q); this.emit('splatter', { x: q.x, y: q.y - 16, kind: q.kind }); }
          break;
        }
        if (q.dead) continue;
        if (q.vy < 0) for (const b of this.buttons) if (Math.abs(b.x - q.x) < b.w / 2 + 10 && q.y - 20 < b.y + 6 && q.y > b.y - T.iconH - 20) {
          q.fly = 0; q.vy = 200; q.vx *= -0.2;
          if (q.owner) this.bonk(b, q.owner, 'bank');
          if (q.kind === 'poop') { this.remove(q); this.emit('splatter', { x: q.x, y: q.y, kind: 'poop' }); }
          break;
        }
        if (q.dead) continue;
        if (this.mode === 'party' && q.kind === 'poop' && q.owner) for (const o of this.pets) if (o !== q.owner && o.alive && Math.abs(o.x - q.x) < 44 && Math.abs(o.y - q.y) < 60) {
          this.director.shove(q.owner, o); this.remove(q); this.emit('splatter', { x: q.x, y: q.y - 16, kind: 'poop' }); break;
        }
        if (q.dead) continue;
      }
      // pets touching props
      for (const p of this.pets) {
        if (!p.alive || p.remote || q.dead || q.claimed) continue;
        const dx = q.x - p.x, dy = (q.y - 18) - (p.y - 30);
        if (ball) {
          if (Math.abs(dx) < 58 && Math.abs(dy + 6) < 58 && (q.touchT ?? 0) < this.t) {
            if (!p.ground || Math.abs(p.vx) > 60 || q.vy > 100) this.bop(q, p, false);
          }
          continue;
        }
        if (q.kind === 'poop') continue;
        const mag = q.kind === 'zap' || q.kind === 'coin' || q.kind === 'heart' ? 150 : has(p, 'tongue') && !q.shared ? 230 : 0;
        const d = Math.hypot(dx, dy);
        if (mag && d < mag && q.age > 0.35 && (this.wants(p, q)) && !(q.fly > 0)) {
          if (q.kind !== 'zap' && q.kind !== 'coin' && q.kind !== 'heart') { if (d < 200 && q.age > 0.5) { this.emit('lick', { p, x: q.x, y: q.y - 18 }); this.collect(p, q); } continue; }
          const k = Math.min(1, dt * 12); q.x -= dx * k; q.y -= dy * k; q.vy = 0; q.ground = false;
        }
        const rx = (T.petW / 2) * T.pickupScale + 8, ry = (T.petH / 2) * T.pickupScale + 8;
        if (Math.abs(dx) < rx && Math.abs(dy) < ry && q.age > 0.25 && !(q.fly > 0 && q.owner === p)) this.collect(p, q);
      }
    }
    if (this.props.some(q => q.dead)) this.props = this.props.filter(q => !q.dead);
  }

  collect(p, q) {
    if (isFood(q.kind) && !this.wants(p, q)) return;
    if (q.shared) { if (q.age < 0.45 || (q.noClaim ?? 0) > this.t) return; q.claimed = p; q.claimT = this.t; q.caught = !q.landed; this.emit('grab', { p, q, x: q.x, y: q.y - 18 }); this.director.claim(p, q); return; }
    this.remove(q);
    this.consume(p, q.kind, q.x, q.y, !q.landed || has(p, 'tongue'));
  }
  consume(p, kind, x, y, caught) {
    const party = this.mode === 'party';
    if (kind === 'zap') { this.gainZap(p); this.emit('pickup', { p, kind, x, y }); return; }
    if (kind === 'heart') { p.hearts = Math.min(T.maxHearts, p.hearts + 1); this.emit('pickup', { p, kind, x, y }); return; }
    p.picks = (p.picks ?? 0) + 1;
    if (kind === 'coin') { p.fun = Math.min(100, p.fun + 6); this.award(p, 60, '', x, y - 40, p.picks % 2); this.emit('pickup', { p, kind, x, y }); return; }
    p.chew = 0.45; p.stats.eaten++;
    let base = 30;
    const fill = (t, f, d) => { p.tummy = Math.min(100, p.tummy + t); p.fun = Math.min(100, p.fun + f); p.digest = Math.min(1.2, p.digest + d); };
    if (kind === 'meal') { fill(T.mealTummy, 0, T.digestPerMeal); base = party ? 80 : 50; }
    if (kind === 'crumb') { fill(T.crumbTummy, party ? 3 : 0, 0.1); base = party ? 30 : 20; }
    if (kind === 'cake') { fill(T.cakeTummy, T.cakeFun, T.digestPerCake); p.rush = T.rushSec; base = party ? 120 : 80; this.trick('cake', p); }
    if (kind === 'gold') { fill(30, 30, 0); p.hearts = Math.min(Math.max(p.hearts, 3), p.hearts + 1); base = 250; caught = true; this.emote(p, 'love', 1.2); }
    this.emit('eat', { p, kind, x, y: y - 18, caught });
    this.trick('eat', p);
    if (caught && kind !== 'crumb') {
      p.stats.catches++;
      this.award(p, base * (kind === 'gold' ? 1.6 : party ? 1.5 : 2), kind === 'gold' ? 'GOLDEN SNACK!' : p.ground && has(p, 'tongue') ? 'YOINK!' : 'CATCH!', x, y - 50, kind === 'gold' ? 3 : 1);
      if (this.watched()) this.cheer(p);
    } else this.award(p, base, kind === 'cake' ? 'SUGAR RUSH' : '', x, y - 50, kind === 'crumb' ? (party && p.picks % 3 === 0 ? 1 : 0) : 1);
  }

  bop(q, p, hard) {
    if (q.spent || ((q.touchT ?? 0) > this.t && !hard)) return;
    q.touchT = this.t + 0.22;
    const dir = hard ? p.kickDir : clamp((q.x - p.x) / 40, -1, 1);
    // keep rallies near the player: soft bops go up, hard ones fly
    if (hard) {
      const b = this.buttons.filter(b => (b.x - q.x) * dir > 40).sort((a, c) => Math.abs(a.x - q.x) - Math.abs(c.x - q.x))[0];
      if (b && (!q.banked || this.owner.state === 'choose')) { q.banked = true; const tt = 0.4; q.vx = (b.x - q.x) / tt; q.vy = (b.y - 20 - q.y) / tt - 0.5 * T.ballGravity * tt; q.bank = 0.8; }
      else { q.vx = dir * 480; q.vy = -560; }
    } else { q.vx = dir * 150 + p.vx * 0.25; q.vy = -T.ballKick * (p.ground ? 0.8 : 0.72); if (Math.abs(q.x - this.W / 2) > this.W / 2 - 150) q.vx = -Math.sign(q.x - this.W / 2) * 140; }
    q.ground = false; q.y = Math.min(q.y, T.floorY - 2);
    q.juggle++; q.owner = p; q.age = Math.min(q.age, T.ballLifeSec - 5); q.hits = (q.hits ?? 0) + 1;
    if (q.hits >= T.ballMaxHits) { q.age = Math.max(q.age, T.ballLifeSec - 0.6); q.spent = true; }
    p.fun = Math.min(100, p.fun + T.juggleFun);
    p.stats.juggles++; p.stats.bestJuggle = Math.max(p.stats.bestJuggle, q.juggle);
    this.emit('bop', { p, q, x: q.x, y: q.y - 24, n: q.juggle, hard });
    this.trick('juggle', p);
    this.award(p, 15 + q.juggle * 5, q.juggle > 1 ? `JUGGLE ×${q.juggle}` : 'BOP!', q.x, q.y - 70, q.juggle % 2 || hard ? 1 : 0);
    if (q.juggle === 5) this.cheer(p);
  }

  explode(q) {
    if (q.dead) return;
    this.remove(q);
    this.emit('explode', { x: q.x, y: q.y - 16, p: q.owner });
    for (const e of this.pests) if (!e.dead && Math.hypot(e.x - q.x, e.y - q.y) < 170) {
      if (q.owner) q.owner.stats.poopHits++;
      this.splat(e, q.owner, 'boom');
    }
  }

  // ------------------------------------------------------------------ pests
  spawnPest(kind, x) {
    x ??= this.r.chance(0.5) ? this.r.range(60, 200) : this.r.range(this.W - 200, this.W - 60);
    const q = { id: this.nid++, kind, x, y: kind === 'fly' ? this.top : T.floorY, vx: 0, vy: 0, born: 0, stun: 0, t: 0, seed: this.r() * 10, hp: 1 };
    if (kind === 'glitch') { q.x = clamp(this.me.x + this.r.range(-100, 100), 80, this.W - 80); q.y = T.floorY; }
    q.px = q.x; q.py = q.y;
    this.pests.push(q);
    this.emit('pestIn', { q, kind, x: q.x, y: q.y });
    return q;
  }
  nearest(x) { let best = null; for (const p of this.pets) if (p.alive && !p.remote && (!best || Math.abs(p.x - x) < Math.abs(best.x - x))) best = p; return best; }
  stepPests(dt) {
    const frozen = this.day.look && this.look.state === 'look';
    for (const q of this.pests) {
      if (q.dead) continue;
      q.t += dt;
      if (q.born < 1) { q.born = Math.min(1, q.born + dt / T.germHatchSec); continue; }
      const p = this.nearest(q.x);
      if (!p) continue;
      if (q.kind === 'glitch') {
        // tracks, locks, zaps a column, repeats twice, then fizzles
        q.phase ??= 'track'; q.pt = (q.pt ?? 0) + dt;
        if (q.phase === 'track') { q.x = approach(q.x, p.x, 260 * dt); if (q.pt > 1.1) { q.phase = 'lock'; q.pt = 0; this.emit('glitchWarn', { x: q.x }); } }
        else if (q.phase === 'lock') { if (q.pt > T.zapWarnSec) { q.phase = 'zap'; q.pt = 0; this.emit('glitchZap', { x: q.x }); for (const o of this.pets) {
            if (!o.alive || o.remote) continue;
            const d = Math.abs(o.x - q.x);
            if (d < T.glitchW / 2 + 8) this.hurt(o, 'glitch', Math.sign(o.x - q.x) || 1);
            else if (d < 170) { o.stats.dodges++; this.award(o, 60, 'DODGED!', o.x, o.y - 80); }
          } } }
        else if (q.pt > 0.35) { q.n = (q.n ?? 0) + 1; q.phase = 'track'; q.pt = 0; if (q.n >= 2) { q.dead = true; this.emit('fizzle', { x: q.x, y: T.floorY - 170 }); } }
        continue;
      }
      if (frozen) continue;
      if (q.stun > 0) { q.stun -= dt; q.vx = approach(q.vx, 0, 900 * dt); }
      else if (q.kind === 'germ') {
        const sp = T.germSpeed * (1 + this.dayIndex * 0.12);
        q.vx = approach(q.vx, Math.sign(p.x - q.x) * sp * (0.6 + 0.6 * Math.max(0, Math.sin(q.t * 5 + q.seed))), 500 * dt);
      } else if (q.kind === 'fly') {
        // Buzz overhead, shiver, then dive at where you were.
        q.ft = (q.ft ?? 1.5 + (q.seed % 1)) - dt;
        if (q.dive > 0) { q.dive -= dt; if (q.y > T.floorY - 8) q.dive = 0; }
        else if (q.aim > 0) {
          q.aim -= dt; q.vx *= 0.9; q.vy *= 0.9;
          if (q.aim <= 0) { const dx = p.x - q.x, dy = p.y - 20 - q.y, d = Math.hypot(dx, dy) || 1; q.vx = (dx / d) * 330; q.vy = (dy / d) * 330; q.dive = Math.min(0.9, d / 330 + 0.1); q.ft = 2.6; }
        } else {
          const tx = p.x + Math.sin(q.t * 1.3 + q.seed) * 130, ty = T.floorY - 120 - Math.sin(q.t * 2.1 + q.seed) * 25;
          const dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(T.flySpeed, d * 2);
          q.vx = approach(q.vx, (dx / d) * sp, 300 * dt); q.vy = approach(q.vy, (dy / d) * sp, 300 * dt);
          if (q.ft <= 0 && Math.abs(p.x - q.x) < 260) { q.aim = 0.6; this.emit('flyAim', { q, x: q.x, y: q.y }); }
        }
      }
      if (q.kind === 'fly') q.y = clamp(q.y + q.vy * dt, this.top, T.floorY - 6);
      q.x = clamp(q.x + q.vx * dt, 24, this.W - 24);
      // contact
      for (const o of this.pets) {
        if (!o.alive || o.remote || q.dead) continue;
        const hw = (T.petW / 2) * T.hurtScale + T.germW * 0.36, dx = Math.abs(o.x - q.x);
        const top = q.y - (q.kind === 'fly' ? 34 : 40);
        if (dx < hw && o.y > top + 6 && o.y - T.petH * 0.85 < q.y) {
          if (o.kickT > 0 || has(o, 'spikes') || o.zoomies > 0) { this.splat(q, o, 'kick'); continue; }
          if (!o.ground && o.vy > 100 && o.y < top + 26) { this.splat(q, o, 'stomp'); o.vy = -this.room.v * 0.8; o.cut = !o.in.jump; o.airKicks = Math.max(1, o.airKicks); continue; }
          if (q.stun > 0 || (q.kind === 'fly' && !(q.dive > 0))) continue;
          if (this.hurt(o, q.kind, Math.sign(o.x - q.x) || 1)) { q.stun = 1; q.vx = -Math.sign(o.x - q.x || 1) * 300; if (q.kind === 'fly') { q.dead = true; this.emit('fizzle', { x: q.x, y: q.y - 20 }); } }
        }
      }
    }
    if (this.pests.some(q => q.dead)) this.pests = this.pests.filter(q => !q.dead);
  }
  splat(q, p, how) {
    if (q.dead) return;
    q.dead = true;
    this.emit('splat', { q, kind: q.kind, x: q.x, y: q.y - 22, p, how, dir: p ? Math.sign(q.x - p.x) || 1 : 1 });
    if (!p || p.remote) return;
    p.stats.splats++;
    p.fun = Math.min(100, p.fun + 4);
    this.award(p, how === 'jab' ? 150 : 80, how === 'jab' ? 'JABBED IT!' : how === 'stomp' ? 'STOMP!' : how === 'beep' ? 'SHOO!' : how === 'flush' ? 'FLUSHED!' : how === 'prop' || how === 'boom' ? '' : 'SPLAT!', q.x, q.y - 60, 1);
    if (this.hackOn && this.r.chance(this.day.night ? 0.4 : 0.3)) this.spawn('zap', q.x, q.y - 30, { vy: -500, vx: this.r.range(-80, 80) });
    else if (p.hearts < T.maxHearts && this.r.chance(0.08)) this.spawn('heart', q.x, q.y - 30, { vy: -500 });
  }

  hurt(p, cause, dir = 0, quiet = false) {
    if (!p.alive || this.over) return false;
    if (!quiet && (p.mercy > 0 || p.zoomies > 0)) return false;
    if (this.god || this.script?.safe) { if (!quiet) { p.mercy = 1; this.emit('blocked', { p, x: p.x, y: p.y - 40 }); } return false; }
    if (this.assist && !quiet && (p.shrugs = (p.shrugs ?? 0) + 1) % 2) { p.mercy = T.mercySec; this.emit('blocked', { p, x: p.x, y: p.y - 40 }); return false; }
    if (p.ward && !quiet) { p.ward = false; p.mercy = T.mercySec; this.emit('ward', { p, x: p.x, y: p.y - 40 }); return false; }
    p.hearts--; p.stats.hits++; p.lastHit = cause; p.mercy = T.mercySec;
    this.breakCombo(p);
    this.emote(p, 'hurt', 0.7);
    if (!quiet) { p.vx = dir * T.hurtKnock; p.vy = -480; p.ground = false; p.y -= 1; p.cut = true; p.tumble = 0.3; p.kickT = 0; }
    this.emit('hurt', { p, cause, x: p.x, y: p.y - 36, dir });
    if (cause === 'hungry' || cause === 'bored') this.think(p, cause);
    else if (this.watched() && this.mode === 'solo' && !this.L && this.r.chance(0.5)) this.say(LINES.hurt, this.owner.who, 'shock');
    if (p.hearts <= 0) {
      p.hearts = 0; p.alive = false; p.down = 2.5; this.clearInput(p);
      this.emit('faint', { p, x: p.x, y: p.y - 30 });
      if (this.mode === 'solo') this.finish(false);
    }
    return true;
  }
  respawn(p) {
    Object.assign(p, { alive: true, hearts: 3, tummy: 70, fun: 70, x: this.r.range(150, this.W - 150), y: this.top + 70, vy: 0, vx: 0, ground: false, mercy: 2, tumble: 0, digest: 0, urge: 0 });
    p.px = p.x; p.py = p.y;
    this.emit('respawn', { p, x: p.x, y: p.y });
  }
  knock(p, cause, dir) {
    // slapstick without lasting harm
    p.fun = Math.max(this.mode === 'solo' ? Math.min(p.fun, 5) : 0, p.fun - (cause === 'wave' ? T.sweptFun : T.medsFun));
    p.tumble = cause === 'wave' ? 0.7 : 0.6; p.kickT = 0; p.cut = true; p.ground = false; p.y -= 1;
    p.vx = dir * (cause === 'wave' ? 700 : 300); p.vy = cause === 'wave' ? -380 : -600;
    this.breakCombo(p);
    this.emote(p, 'dizzy', 1.3);
    this.emit(cause === 'wave' ? 'swept' : 'jabbed', { p, x: p.x, y: p.y - 30, dir });
    if (this.r.chance(0.6)) this.think(p, cause === 'wave' ? 'swept' : 'jabbed');
  }

  // ------------------------------------------------------------------ hazards
  stepHazards(dt) {
    for (const h of this.hazards) {
      const was = h.t; h.t += dt;
      if (h.kind === 'wave') {
        if (h.t < 0) continue;
        if (was < 0) this.emit('waveGo', { dir: h.dir, x: h.x });
        h.x += h.dir * T.waveSpeed * dt;
        for (const q of this.props) if (!q.dead && !q.shared && Math.abs(q.x - h.x) < T.waveW && q.y > T.floorY - 90 && q.kind !== 'zap' && q.kind !== 'heart') {
          if (q.kind === 'ball') { q.vx = h.dir * 500; q.vy = -500; q.ground = false; q.y -= 2; continue; }
          this.remove(q); this.emit('washed', { x: q.x, y: q.y - 16, kind: q.kind });
          if (q.kind === 'poop' && h.by) { this.award(h.by, 60, 'CLEAN!', q.x, q.y - 70, 1); h.by.fun = Math.min(100, h.by.fun + 6); }
        }
        for (const q of this.pests) if (!q.dead && q.kind === 'germ' && Math.abs(q.x - h.x) < T.waveW * 0.7) this.splat(q, h.by, 'flush');
        for (const p of this.pets) {
          if (!p.alive || p.remote || h.passed.has(p.id)) continue;
          const d = (p.x - h.x) * h.dir;
          if (Math.abs(d) < T.waveW * 0.45) {
            if (has(p, 'fins')) { h.passed.add(p.id); p.surf = 0.7; p.surfV = h.dir * 500; p.vy = -700; p.ground = false; p.cut = true; p.y -= 2; p.fun = Math.min(100, p.fun + 15); p.stats.hops++; this.award(p, 150, 'SURF’S UP!', p.x, p.y - 90, 2); this.emit('surf', { p, x: p.x, y: p.y }); continue; }
            if (p.y > T.floorY - T.waveH + 14 && p.kickT <= 0 || (p.y > T.floorY - 20)) { h.passed.add(p.id); if (p.zoomies <= 0) this.knock(p, 'wave', h.dir); }
          } else if (d < -T.waveW * 0.5) {
            h.passed.add(p.id); p.stats.hops++;
            const close = p.y > T.floorY - T.waveH - 50;
            this.award(p, close ? 100 : 60, close ? 'PERFECT HOP!' : 'HOP!', p.x, p.y - 90, 1);
            this.emit('hop', { p, x: p.x, y: p.y });
          }
        }
        if (h.x < -200 || h.x > this.W + 200) h.dead = true;
      } else if (h.kind === 'needle') {
        if (h.t < -0.3 && h.track && !h.track.dead) h.x = approach(h.x, h.track.x, 400 * dt);
        if (h.t >= 0 && !h.done) {
          h.done = true;
          this.emit('needle', { x: h.x, y: T.floorY });
          let n = 0;
          for (const q of this.pests) if (!q.dead && Math.abs(q.x - h.x) < 120) { n++; if (h.by && !h.by.remote) h.by.stats.jabs++; this.splat(q, h.by, 'jab'); }
          for (const p of this.pets) {
            if (!p.alive || p.remote) continue;
            const d = Math.abs(p.x - h.x);
            if (d < T.needleW / 2 + 10 && !(h.track && n)) { if (p.zoomies <= 0) this.knock(p, 'needle', Math.sign(p.x - h.x) || 1); }
            else if (!h.track || n === 0) { if (d < 260 || p === h.by) { p.stats.dodges++; this.award(p, 80, 'NOT TODAY!', p.x, p.y - 90, 1); this.trick('jab', p); this.emit('dodge', { p, x: p.x, y: p.y }); } }
          }
          if (h.track && n && h.by) this.trick('jab', h.by);
        }
        if (h.t > 0.7) h.dead = true;
      } else if (h.kind === 'poke' || h.kind === 'drop') {
        if (h.t >= 0 && !h.done) {
          h.done = true;
          const w = h.kind === 'poke' ? T.pokeW : 80;
          this.emit(h.kind, { x: h.x, y: T.floorY, w });
          for (const q of this.pests) if (!q.dead && q.kind !== 'glitch' && Math.abs(q.x - h.x) < w / 2 + 20) this.splat(q, this.me, 'squash');
          for (const q of this.props) if (!q.dead && !q.shared && Math.abs(q.x - h.x) < w) { q.vy = -600; q.vx = Math.sign(q.x - h.x || 1) * 200; q.ground = false; q.y -= 2; }
          for (const p of this.pets) {
            if (!p.alive || p.remote) continue;
            const d = Math.abs(p.x - h.x);
            if (d < w / 2 + 6) { this.hurt(p, h.kind, Math.sign(p.x - h.x) || 1); }
            else if (d < w / 2 + 130) { p.stats.dodges++; this.award(p, d < w / 2 + 50 ? 70 : 40, d < w / 2 + 50 ? 'TOO CLOSE!' : 'MISSED ME!', p.x, p.y - 90, 1); this.emit('dodge', { p, x: p.x, y: p.y }); }
          }
        }
        if (h.t > (h.kind === 'poke' ? 0.6 : 0.5)) h.dead = true;
      }
    }
    if (this.hazards.some(h => h.dead)) this.hazards = this.hazards.filter(h => !h.dead);
    // ball bank shots
    for (const q of this.props) if (q.kind === 'ball' && q.bank > 0) {
      q.bank -= dt;
      for (const b of this.buttons) if (Math.abs(b.x - q.x) < b.w / 2 + 10 && Math.abs(q.y - 24 - (b.y - 36)) < 56) { q.bank = 0; q.vy = 150; if (q.owner) this.bonk(b, q.owner, 'bank'); break; }
    }
  }

  poke(x) { this.hazards.push({ id: this.nid++, kind: 'poke', x: clamp(x, 70, this.W - 70), t: -T.pokeWarnSec, warn: T.pokeWarnSec }); this.emit('pokeWarn', { x }); }
  drop(x, delay = 0) { this.hazards.push({ id: this.nid++, kind: 'drop', x: clamp(x, 50, this.W - 50), t: -T.dropWarnSec - delay, warn: T.dropWarnSec, seed: this.r() }); this.emit('dropWarn', { x }); }
  startShake() { this.shake = { t: -T.shakeWarnSec, on: false }; this.emit('shakeWarn', {}); }

  bust(who) {
    const p = this.me;
    p.stats.busted++;
    this.jail = { who, t: T.bustedSec * (has(p, 'halo') ? 0.6 : 1), acted: false };
    this.breakCombo(p);
    p.fun = Math.max(Math.min(p.fun, 5), p.fun - 15);
    const o = this.owner;
    if (o.state !== 'away') { o.state = 'away'; o.cursor = -1; o.queued = null; }
    o.att = 0; o.rest = 1;
    this.noise = 0; this.noiseWarned = false;
    if (this.day.look) { this.look.state = 'board'; this.look.t = 8; }
    this.emit('busted', { who, p });
    this.say(LINES[who].busted, who, null, 3);
    this.emote(p, 'shock', 1.5);
  }

  // ------------------------------------------------------------------ the day outside
  stepDay(dt) {
    const D = this.day, p = this.me, tm = this.timers;
    if (this.jail) {
      const j = this.jail; j.t -= dt;
      if (!j.acted && j.t < T.bustedSec * 0.55) { j.acted = true; if (j.who === 'pruitt') this.startShake(); else { this.hazards.push({ id: this.nid++, kind: 'needle', x: p.x, track: null, t: -T.needleWarnSec, warn: T.needleWarnSec, by: p }); this.emit('needleWarn', { x: p.x }); } }
      if (j.t <= 0) { this.jail = null; this.emit('released', { who: j.who }); this.say(LINES[j.who].back, j.who, null, 2); }
    }
    if (this.shake) {
      const s = this.shake; s.t += dt;
      if (s.t >= 0 && !s.on) {
        s.on = true; this.emit('shakeGo', {});
        for (const q of this.props) if (!q.shared) { q.vy = -this.r.range(400, 800); q.vx = this.r.range(-300, 300); q.ground = false; q.y -= 2; }
      }
      if (s.on) {
        this.tilt = Math.sin(s.t * 7) * Math.min(1, (T.shakeSec - s.t) * 2);
        if (Math.floor(s.t * 2.2) !== Math.floor((s.t - dt) * 2.2)) for (const o of this.pets) if (o.ground && o.alive) { o.vy = -420; o.ground = false; o.cut = true; o.y -= 1; o.coyote = 0.15; }
        if (s.t >= T.shakeSec) { this.shake = null; this.tilt = 0; this.emit('shakeEnd', {}); if (p.alive) this.award(p, 100, 'SURVIVED!', p.x, p.y - 90, 1); }
      }
    }
    if (D.night) {
      this.noise = Math.max(0, this.noise - dt * (has(p, 'halo') ? 0.16 : 0.1));
      if (this.noise < 0.4) this.noiseWarned = false;
    }
    if (this.script?.freeze || this.calm) { if (this.show && !this.calm) this.stepShow(dt); return; }

    // A trickle of crumbs so nobody is ever completely stuck.
    if ((tm.crumb -= dt) <= 0) {
      tm.crumb = this.r.range(5, 8);
      if (p.tummy < 60 || this.r.chance(0.35)) this.spawn('crumb', this.r.range(100, this.W - 100), this.top + 50, { vy: 0, float: true });
    }
    if ((tm.pest -= dt) <= 0) {
      tm.pest = D.pests.every * this.r.range(0.75, 1.25);
      if (this.pests.length < D.pests.max && !(D.look && this.look.state !== 'board')) {
        let x = this.r.range(80, this.W - 80);
        if (Math.abs(x - p.x) < 260) x = p.x < this.W / 2 ? this.r.range(this.W - 260, this.W - 80) : this.r.range(80, 260);
        this.spawnPest(this.r.pick(D.pests.kinds), x);
      }
    }
    if (D.look && !this.jail) {
      const L = this.look; L.t -= dt;
      if (L.t <= 0) {
        if (L.state === 'board') {
          L.state = 'warn'; L.t = T.lookWarnSec + 0.5;
          this.emit('lookWarn', {}); this.say(LINES.pruitt.warn, 'pruitt', null, 2);
        } else if (L.state === 'warn') {
          L.state = 'look'; L.t = T.lookSec;
          const o = this.owner;
          if (o.state !== 'away' && o.state !== 'leave') { const owed = o.state === 'choose' || o.state === 'arrive'; this.leave(true); if (owed) { o.owed = true; } }
          this.emit('look', {}); this.say(LINES.pruitt.look, 'pruitt', null, 2);
        } else {
          L.state = 'board'; L.t = this.r.range(...D.look.every);
          this.emit('lookEnd', {});
          this.award(p, 80, 'ACT NATURAL', p.x, p.y - 90, 1);
          if (this.owner.owed) { this.owner.owed = false; this.owner.next = 0.5; this.owner.rest = 0; }
          else if (this.r.chance(0.5)) this.say(LINES.pruitt.clear, 'pruitt', null, 1);
        }
      }
    }
    if (D.poke && (tm.poke -= dt) <= 0 && !this.shake) {
      tm.poke = this.r.range(...D.poke.every) * (this.clock > 35 ? 0.75 : 1);
      this.poke(p.x + p.vx * 0.25);
      if (this.clock > 30 && this.r.chance(0.5)) { this.hazards.push({ id: this.nid++, kind: 'poke', x: clamp(p.x + (p.x < this.W / 2 ? 230 : -230), 70, this.W - 70), t: -T.pokeWarnSec - 0.45, warn: T.pokeWarnSec }); }
      if (this.owner.state === 'away' || this.r.chance(0.4)) this.say(LINES.tank.poke, 'tank', 'happy', 1);
    }
    if (D.shake && (tm.shake -= dt) <= 0) {
      tm.shake = this.r.range(...D.shake.every); tm.poke = Math.max(tm.poke, 5);
      this.startShake(); this.say(LINES.tank.shake, 'tank', 'wow', 2);
      for (let i = 0; i < 2; i++) this.drop(i === 0 ? p.x : this.r.range(100, this.W - 100), 0.9 + i * 0.8);
    }
    if (this.show) this.stepShow(dt);
  }

  stepShow(dt) {
    const S = this.show, p = this.me;
    S.crowd = Math.max(0, S.crowd - dt * 1.2);
    if (!S.trick) {
      if ((S.gap -= dt) > 0) return;
      const pool = Object.keys(TRICKS).filter(k => !S.last.includes(k));
      const k = this.forceTrick ?? this.r.pick(pool);
      this.forceTrick = null;
      S.trick = k; S.n = 0; S.need = TRICKS[k].n ?? 1; S.max = S.t = TRICKS[k].icon ? 10 : 7;
      S.last = [k, ...S.last].slice(0, 3);
      // make sure it can be done
      if (k === 'poop') p.digest = Math.max(p.digest, 0.6);
      if (TRICKS[k].icon && p.zaps < 1) { p.zaps = 1; this.emit('zap', { p }); }
      if (k === 'eat' && p.tummy > 90) p.tummy = 90;
      this.emit('trickNew', { trick: k });
      if (this.owner.state === 'away' && this.r.chance(0.3)) this.say(k === 'poop' ? LINES.crowd[4] : k === 'flip' ? LINES.crowd[0] : k === 'eat' ? LINES.crowd[1] : LINES.crowd[2 + this.r.int(0, 1)], 'crowd', null, 0);
      return;
    }
    if ((S.t -= dt) <= 0) {
      this.emit('trickFail', { trick: S.trick });
      S.crowd = Math.max(0, S.crowd - 10); S.trick = null; S.gap = 1.5;
      this.breakCombo(p);
    }
  }
  trick(k, p) {
    const S = this.show;
    if (!S || S.trick !== k || !p || p !== this.me) return;
    if (++S.n < S.need) { this.emit('trickStep', { trick: k, n: S.n }); return; }
    const quick = S.t / S.max;
    S.done++; p.stats.tricks++; S.crowd = Math.min(100, S.crowd + 9);
    S.trick = null; S.gap = 2.4;
    p.fun = Math.min(100, p.fun + 8);
    this.emit('trickDone', { trick: k, p, x: p.x, y: p.y - 60 });
    this.award(p, 200 + Math.round(quick * 4) * 25, quick > 0.6 ? 'SHOWSTOPPER!' : 'NAILED IT!', p.x, p.y - 110, 2);
    if (S.done % 2 === 0) this.gainZap(p);
    if (S.done % 4 === 0) this.say(LINES.showWin, 'duncan', 'love', 2);
  }
}
