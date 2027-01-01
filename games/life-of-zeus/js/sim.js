// The deterministic world: heroes, shots, hazards, pickups. y is up, floor at 0.
import { T, gravity, launch } from './tuning.js';
import { clamp, approach, sign, rng, damp } from './util.js';
import { FORMS } from './content.js';
import { updateFoe, makeFoe } from './foes.js';

export const blankInput = () => ({ x: 0, down: false, jump: false, jumpP: false, strike: false, strikeP: false, dashP: false, smiteP: false });

export function makeHero(o = {}) {
  const h = {
    id: 0, kind: 'hero', x: 300, y: 0, px: 300, py: 0, vx: 0, vy: 0, face: 1, ground: true,
    form: 'youth', hp: T.maxHp, maxHp: T.maxHp, storm: 0, in: blankInput(),
    coyote: 0, jumpBuf: 0, dashBuf: 0, smiteBuf: 0, strikeBuf: 0, jumpsLeft: 0, airDash: 1, jumpT: 0, cut: false,
    dashT: 0, dashCd: 0, dashDir: 1, sinceDash: 9, dodged: false, strikeCd: 0, smiteCd: 0, volley: 0, volleyT: 0,
    mercy: 0, lock: 0, drop: 0, combo: 0, comboT: 0, score: 0, boons: [], aegis: 0, aegisT: 0, revived: false,
    down: false, downT: 0, act: '', actT: 0, actLen: 0.3, aim: 0, hidden: false, frozen: false, carry: null,
    col: '#6cc8ff', god: 'zeus', free: false, rampage: 0, plat: null, lastHit: '', idle: 0, hits: 0,
    stats: { kills: 0, dodges: 0, hurt: 0, smites: 0, best: 0, strikes: 0 },
    ...o,
  };
  h.px = h.x; h.py = h.y;
  return h;
}

export class World {
  constructor(o = {}) {
    this.seed = o.seed ?? 1; this.r = rng(this.seed);
    this.t = 0; this.W = o.W ?? 1600; this.events = [];
    this.heroes = []; this.foes = []; this.shots = []; this.orbs = []; this.hazards = []; this.pickups = []; this.props = []; this.allies = []; this.plats = [];
    this.timers = []; this.lines = []; this.line = null;
    this.assist = !!o.assist; this.god = !!o.god; this.coop = !!o.coop; this.quick = !!o.quick;
    this.over = false; this.won = false; this.scene = o.scene ?? 'cave'; this.goal = null; this.boss = null;
    this.script = null; this.pity = 0; this.prompt = null; this.cine = 0; this.bounds = null;
    this.vars = {}; this.timeScale = 1; this.nid = 1;
  }
  get me() { return this.heroes[0]; }
  emit(type, d = {}) { const e = { type, t: this.t, ...d }; this.events.push(e); return e; }
  after(sec, fn) { this.timers.push({ at: this.t + sec, fn }); }
  id() { return this.nid++; }

  addHero(o) {
    const h = makeHero(o); h.id = this.id();
    h.maxHp = (o.maxHp ?? T.maxHp) + (this.assist ? T.assistHp : 0) + (h.boons.includes('ombrios') ? 2 : 0);
    h.hp = o.hp ?? h.maxHp;
    if (h.boons.includes('aegis')) h.aegis = 1;
    this.heroes.push(h); return h;
  }
  has(h, b) { return h.boons.includes(b); }
  F(h) { return FORMS[h.form]; }
  setForm(h, form) { h.form = form; this.emit('grow', { h, form, x: h.x, y: h.y }); }
  clearInput(h) { h.in = blankInput(); h.jumpBuf = h.dashBuf = h.smiteBuf = h.strikeBuf = 0; }

  // ------------------------------------------------------------ narration
  say(who, text, dur) {
    const d = dur ?? clamp(1.4 + text.length * 0.052, 2.2, 5.2);
    this.lines.push({ who, text, dur: d });
    if (this.lines.length > 3) this.lines.splice(0, this.lines.length - 3);
  }
  sayNow(who, text, dur) { this.lines.length = 0; this.line = null; this.say(who, text, dur); }
  hush() { this.lines.length = 0; this.line = null; }
  setGoal(text, n = 0, of = 0) { this.goal = text ? { text, n, of } : null; }
  progress(n) { if (this.goal) this.goal.n = n; }

  // ------------------------------------------------------------ spawning
  spawn(kind, x, y = 0, o = {}) {
    const f = makeFoe(this, kind, x, y, o); this.foes.push(f);
    if (!o.quiet) this.emit('spawn', { f, kind, x, y });
    return f;
  }
  prop(kind, x, y = 0, o = {}) { const p = { id: this.id(), kind, x, y, t: 0, r: 50, ...o }; this.props.push(p); return p; }
  ally(god, x, y = 0, o = {}) { const a = { id: this.id(), god, x, y, vx: 0, vy: 0, face: 1, cd: 1 + this.r(), act: 0, t: 0, state: 'fight', ...o }; this.allies.push(a); return a; }
  pickup(kind, x, y, o = {}) {
    const p = { id: this.id(), kind, x, y, vx: this.r.range(-160, 160), vy: this.r.range(250, 480), t: 0, life: 14, r: 18, ...o };
    this.pickups.push(p); return p;
  }
  // Telegraphed danger. Shapes: col (x±w/2, full height or y..y+h), box, ring (circle), wave (travels).
  hazard(o) {
    const z = { id: this.id(), shape: 'box', x: 0, y: 0, w: 120, h: 120, r: 100, warn: 0.8, live: 0.25, t: 0, dmg: 1, cause: 'rock', kind: 'rock', vx: 0, hit: new Set(), fired: false, ...o };
    z.warn0 = z.warn; this.hazards.push(z);
    if (z.warn > 0.05 && !z.silent) this.emit('warn', { z, kind: z.kind, x: z.x, y: z.y });
    return z;
  }
  orb(x, y, vx, vy, o = {}) { const b = { id: this.id(), x, y, vx, vy, r: 13, t: 0, life: 5, g: 0, cause: 'slinger', kind: 'rock', dmg: 1, ...o }; this.orbs.push(b); return b; }
  lob(x, y, tx, ty, time, o = {}) { const g = o.g ?? 1400; return this.orb(x, y, (tx - x) / time, (ty - y) / time + 0.5 * g * time, { g, ...o }); }

  liveFoes() { return this.foes.filter(f => !f.dead && !f.inert); }
  clearThreats() { this.orbs.length = 0; this.hazards.length = 0; }

  // ------------------------------------------------------------ scoring
  multK(h) { return 1 + (this.mult(h) - 1) * 0.5; }
  mult(h) { return Math.min(T.maxMult, 1 + Math.floor(h.combo / T.comboPerMult)); }
  award(h, pts, x = h.x, y = h.y + 150, label) {
    if (!h) return 0;
    const v = Math.round(pts);
    h.score = Math.min(T.maxScore, h.score + v);
    this.emit('score', { h, v, x, y, label });
    return v;
  }
  addCombo(h, n = 1) {
    const before = this.mult(h);
    h.combo += n; h.comboT = T.comboWindowSec * (this.has(h, 'polieus') ? 2 : 1);
    h.stats.best = Math.max(h.stats.best, h.combo);
    if (this.has(h, 'polieus')) { h.hits += n; if (h.hits >= 15) { h.hits = 0; this.heal(h, 1); } }
    const m = this.mult(h); if (m > before) this.emit('mult', { h, mult: m, x: h.x, y: h.y });
  }
  gainStorm(h, n) {
    if (this.has(h, 'keraunios')) n *= 1.5;
    const was = h.storm; h.storm = Math.min(T.stormMax, h.storm + n);
    if (was < T.smiteCost && h.storm >= T.smiteCost && this.canSmite(h)) this.emit('stormReady', { h });
  }
  canSmite(h) { const F = this.F(h); return !!(F.smite || F.clap); }
  heal(h, n) { if (h.down || h.hp >= h.maxHp) return false; h.hp = Math.min(h.maxHp, h.hp + n); this.emit('heal', { h, x: h.x, y: h.y + 80 }); return true; }

  // ------------------------------------------------------------ step
  step(dt = T.stepSec) {
    this.t += dt;
    if (this.timers.length) {
      const due = this.timers.filter(q => q.at <= this.t);
      if (due.length) { this.timers = this.timers.filter(q => q.at > this.t); for (const q of due) q.fn(); }
    }
    if (this.line) { this.line.t += dt; if (this.line.t >= this.line.dur * (this.lines.length > 1 ? 0.85 : 1)) this.line = null; }
    if (!this.line && this.lines.length) { this.line = { ...this.lines.shift(), t: 0 }; this.emit('say', { who: this.line.who, name: this.line.name, text: this.line.text }); }

    for (const h of this.heroes) if (!h.remote) this.stepHero(h, dt);
    for (const f of this.foes) { f.px = f.x; f.py = f.y; if (!f.dead) updateFoe(this, f, dt); else f.deadT += dt; }
    this.stepShots(dt); this.stepOrbs(dt); this.stepHazards(dt); this.stepPickups(dt); this.stepAllies(dt);
    for (const p of this.props) { p.t += dt; p.update?.(this, p, dt); }
    this.foes = this.foes.filter(f => !f.dead || f.deadT < (f.linger ?? 0.6));
    if (this.props.some(p => p.gone)) this.props = this.props.filter(p => !p.gone);
    if (this.allies.some(a => a.gone)) this.allies = this.allies.filter(a => !a.gone);
    this.script?.update(this, dt);
  }

  // ------------------------------------------------------------ hero
  setAct(h, act, len = 0.3) { h.act = act; h.actT = len; h.actLen = len; }

  stepHero(h, dt) {
    const I = h.in, F = this.F(h);
    h.px = h.x; h.py = h.y;
    h.mercy -= dt; h.lock -= dt; h.drop -= dt; h.strikeCd -= dt; h.smiteCd -= dt; h.dashCd -= dt; h.sinceDash += dt; h.actT -= dt; h.volleyT -= dt;
    if (h.actT <= 0) h.act = '';
    if (h.comboT > 0) { h.comboT -= dt; if (h.comboT <= 0) h.combo = 0; }
    if (h.rampage > 0) { h.rampage -= dt; h.storm = T.stormMax; }
    if (this.has(h, 'aegis') && !h.aegis) { h.aegisT -= dt; if (h.aegisT <= 0) { h.aegis = 1; this.emit('aegisUp', { h }); } }
    const consume = () => { I.jumpP = I.strikeP = I.dashP = I.smiteP = false; };

    if (h.down) {
      h.downT += dt; consume();
      h.vx = approach(h.vx, 0, 2000 * dt); this.moveBody(h, dt, F);
      return;
    }
    if (this.canSmite(h) && !h.frozen) this.gainStorm(h, T.stormRegenPerSec * dt);

    // scripted interception (the spark, the false ending)
    if (this.script?.input?.(this, h, I, dt)) { consume(); return; }

    const ctl = !h.frozen && !this.over;
    const buf = T.on.buffer ? 1 : 0.15;
    if (ctl) {
      if (I.jumpP) h.jumpBuf = (T.jumpBufferMs / 1000) * buf;
      if (I.dashP) h.dashBuf = (T.actionBufferMs / 1000) * buf;
      if (I.smiteP) h.smiteBuf = (T.actionBufferMs / 1000) * buf;
      if (I.strikeP) h.strikeBuf = (T.actionBufferMs / 1000) * buf;
    }
    const pressed = { jump: I.jumpP, strike: I.strikeP, dash: I.dashP, smite: I.smiteP };
    consume();
    h.jumpBuf -= dt; h.dashBuf -= dt; h.smiteBuf -= dt; h.strikeBuf -= dt;
    const want = k => ctl && (h[k + 'Buf'] > 0 || pressed[k]);
    const mx = ctl && h.lock <= 0 ? clamp(I.x, -1, 1) : 0;
    h.idle = mx || I.strike || pressed.jump || pressed.dash ? 0 : h.idle + dt;

    const maxJumps = F.jumps + (this.has(h, 'aetos') ? 1 : 0), maxAir = this.has(h, 'aetos') ? 2 : 1;
    if (h.ground) { h.coyote = T.on.coyote ? T.coyoteMs / 1000 : 0.001; h.jumpsLeft = maxJumps - 1; h.airDash = maxAir; }
    else h.coyote -= dt;

    // dash
    if (want('dash')) {
      if (h.dashCd <= 0 && h.dashT <= 0 && (h.ground || h.airDash > 0)) {
        h.dashBuf = 0; h.dashT = T.dashSec; h.dashCd = T.dashSec + T.dashCooldownSec; h.dashDir = mx ? sign(mx) : h.face; h.face = h.dashDir;
        h.sinceDash = 0; h.dodged = false; h.dashHit = new Set(); h.lock = 0; h.vy = 0;
        if (!h.ground) h.airDash--;
        this.emit('dash', { h, x: h.x, y: h.y + F.h / 2, dir: h.dashDir });
      } else if (pressed.dash && h.dashT <= 0 && h.dashCd > T.actionBufferMs / 1000) this.emit('refuse', { h, what: 'dash' });
    }

    const speed = T.runSpeedU * F.speed * (h.slow || 1);
    if (h.dashT > 0) {
      h.dashT -= dt; h.vx = h.dashDir * T.runSpeedU * T.dashSpeedMult * Math.max(0.85, F.speed); h.vy = 0;
      for (const f of this.foes) {
        if (f.dead || f.inert || f.noDash || h.dashHit.has(f)) continue;
        if (Math.abs(f.x - h.x) < f.w / 2 + 30 && h.y < f.y + f.h && h.y + F.h > f.y) {
          h.dashHit.add(f); f.guardBreak = 2.5;
          this.damage(f, T.dashShockDmg * F.dmg, h, { kind: 'dash', x: f.x, y: f.y + f.h / 2, dir: h.dashDir });
        }
      }
      if (h.dashT <= 0) {
        h.vx = h.dashDir * speed * T.dashExitMult;
        if (this.has(h, 'brontaios')) this.blast(h, h.x, h.y + 60, 170, 18 * F.dmg, 'clap');
      }
    } else {
      const target = mx * speed;
      let rate;
      if (mx && sign(mx) !== sign(h.vx) && Math.abs(h.vx) > 10) rate = (speed / T.accelSec) * T.turnMult;
      else if (Math.abs(h.vx) > speed + 1 && (!mx || sign(mx) === sign(h.vx))) rate = speed / T.overspeedDecaySec * (h.ground && !mx ? 6 : 1.5);
      else rate = mx ? speed / T.accelSec : speed / T.stopSec;
      if (!h.ground) rate *= mx ? T.airControl : 0.35;
      if (h.lock > 0) rate *= 0.2;
      h.vx = approach(h.vx, target, rate * dt);
      if (mx && !(h.act === 'throw' && h.actT > h.actLen * 0.4)) h.face = sign(mx);
    }

    // jump
    if (want('jump') && h.lock <= 0) {
      if (I.down && h.ground && h.plat) { h.drop = T.dropThroughSec; h.ground = false; h.plat = null; h.coyote = 0; h.jumpBuf = 0; h.y -= 2; }
      else if (h.ground || h.coyote > 0) this.jump(h, F, false);
      else if (h.jumpsLeft > 0) { h.jumpsLeft--; this.jump(h, F, true); }
    }

    this.moveBody(h, dt, F, ctl && I.jump);

    // strike
    if (ctl && h.lock <= 0 && (I.strike || want('strike')) && h.strikeCd <= 0) { h.strikeBuf = 0; this.strike(h, F); }
    // smite
    if (want('smite') && h.smiteCd <= 0) {
      if (!this.canSmite(h)) { h.smiteBuf = 0; if (pressed.smite) this.emit('refuse', { h, what: 'locked' }); }
      else if (h.storm < T.smiteCost) { if (pressed.smite) this.emit('refuse', { h, what: 'storm' }); h.smiteBuf = 0; }
      else { h.smiteBuf = 0; this.smite(h, F); }
    }
  }

  jump(h, F, air) {
    if (h.dashT > 0) { h.dashT = 0; h.vx = h.dashDir * T.runSpeedU * F.speed * T.dashExitMult; }
    h.vy = launch((air ? T.doubleJumpHeightU : T.jumpHeightU) * F.jump);
    h.ground = false; h.plat = null; h.coyote = 0; h.jumpBuf = 0; h.jumpT = 0; h.cut = false;
    this.emit(air ? 'jump2' : 'jump', { h, x: h.x, y: h.y });
  }

  moveBody(h, dt, F, holding = false) {
    const g = gravity() * (this.gravK || 1);
    if (h.dashT <= 0) {
      h.jumpT += dt;
      if (!holding && !h.cut && h.vy > 0 && h.jumpT >= T.minHopSec && !h.ground && h.lock <= 0) { h.vy *= T.jumpCutMult; h.cut = true; }
      let k = h.vy < 0 ? T.fallGravityMult : 1;
      if (T.on.apexHang && holding && !h.ground && Math.abs(h.vy) < launch(T.jumpHeightU) * T.apexHangBand) k = T.apexGravityMult;
      if (!h.ground || h.vy > 0) h.vy = Math.max(-T.maxFallU, h.vy - g * k * dt);
    }
    h.x += h.vx * dt;
    const [lo, hi] = this.bounds ?? [0, this.W], m = F.w / 2 + 8;
    if (h.x < lo + m) { h.x = lo + m; if (h.vx < 0) h.vx = 0; }
    if (h.x > hi - m) { h.x = hi - m; if (h.vx > 0) h.vx = 0; }
    const y0 = h.y; h.y += h.vy * dt;
    if (h.y > T.ceilingU + 200) { h.y = T.ceilingU + 200; h.vy = Math.min(0, h.vy); }
    if (h.ground && h.plat && (Math.abs(h.x - h.plat.x) > h.plat.w / 2 + 10 || !this.plats.includes(h.plat))) { h.ground = false; h.plat = null; }
    if (h.ground && h.plat) { h.y = h.plat.y; }
    if (!h.ground && h.vy <= 0) {
      let land = null, ly = -Infinity;
      if (h.drop <= 0) for (const p of this.plats) if (Math.abs(h.x - p.x) <= p.w / 2 + 6 && y0 >= p.y - 1 && h.y <= p.y && p.y > ly) { land = p; ly = p.y; }
      if (!land && h.y <= 0) ly = 0;
      if (ly > -Infinity) {
        const v = -h.vy; h.y = ly; h.vy = 0; h.ground = true; h.plat = land;
        if (v > 200) this.emit('land', { h, x: h.x, y: h.y, v });
      }
    }
  }

  // ------------------------------------------------------------ offence
  targetable(f) { return !f.dead && !f.inert && !f.untargetable && f.x > -40 && f.x < this.W + 40; }
  aimPoint(f) { return [f.x + (f.ax || 0), f.y + (f.ay ?? f.h * 0.55)]; }
  findTarget(h, range = T.aimRangeU) {
    const F = this.F(h), sx = h.x, sy = h.y + F.h * 0.6;
    let best = null, bs = Infinity;
    for (const f of this.foes) {
      if (!this.targetable(f)) continue;
      const [tx, ty] = this.aimPoint(f), dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) - f.w * 0.3;
      if (d > range) continue;
      let s = d + (sign(dx) !== h.face && Math.abs(dx) > 40 ? T.aimBehindPenalty : 0) + Math.abs(dy) * 0.3 - (f.prio || 0);
      if (s < bs) { bs = s; best = f; }
    }
    return best;
  }

  strike(h, F) {
    h.stats.strikes++;
    const rate = (this.has(h, 'labrandeus') ? 0.77 : 1) * (h.rampage > 0 ? 0.7 : 1);
    const airK = !h.ground && this.has(h, 'hypsistos') ? 1.4 : 1;
    if (this.script?.strike?.(this, h)) { h.strikeCd = 0.3; return; }
    if (F.atk === 'wail') {
      h.strikeCd = T.wailCooldownSec * rate; this.setAct(h, 'wail', 0.35);
      const R = T.wailRadiusU;
      this.emit('wail', { h, x: h.x, y: h.y + 40, r: R });
      for (const f of this.foes) {
        if (f.dead || f.inert) continue;
        const [tx, ty] = this.aimPoint(f);
        if (Math.hypot(tx - h.x, ty - (h.y + 40)) < R + f.w / 2) this.damage(f, T.wailDmg * airK, h, { kind: 'wail', x: tx, y: ty, dir: sign(tx - h.x) });
      }
      this.script?.wailed?.(this, h, R);
      return;
    }
    if (h.volleyT <= 0) h.volley = 0;
    h.volley++; h.volleyT = 0.6;
    const heavy = h.volley % T.volleyEvery === 0;
    h.strikeCd = T.strikeCooldownSec * rate * (heavy ? 1.5 : 1) * (F.atk === 'spark' ? 1.15 : 1);
    const tgt = this.findTarget(h);
    const sy = h.y + F.h * 0.62;
    let ang = h.face > 0 ? 0 : Math.PI;
    if (tgt) { const [tx, ty] = this.aimPoint(tgt); if (Math.abs(tx - h.x) > 10) h.face = sign(tx - h.x); ang = Math.atan2(ty - sy, tx - h.x); }
    h.aim = Math.atan2(Math.sin(ang), Math.abs(Math.cos(ang)));
    this.setAct(h, 'throw', 0.24);
    const dmg = (heavy ? T.heavyDmg : T.boltDmg) * F.dmg * airK;
    const sx = h.x + Math.cos(ang) * 40, y0 = sy + Math.sin(ang) * 40;
    this.shoot(h, sx, y0, ang, dmg, { heavy, tgt, kind: F.atk });
    if (this.has(h, 'astrapaios')) this.shoot(h, sx, y0 + 18, ang + 0.09 * h.face, dmg * 0.45, { tgt, kind: F.atk, minor: true });
    if (!h.ground && h.vy < 0) h.vy *= 0.6;
    this.emit('shoot', { h, x: sx, y: y0, ang, heavy, kind: F.atk });
  }
  shoot(owner, x, y, ang, dmg, o = {}) {
    const sp = T.boltSpeedU * (o.heavy ? 1.1 : 1);
    const s = { id: this.id(), owner, x, y, px: x, py: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, sp, dmg, t: 0, life: T.boltLifeSec, r: T.boltRadiusU * (o.heavy ? 1.5 : 1), ...o };
    this.shots.push(s); return s;
  }

  smite(h, F) {
    if (h.rampage <= 0) h.storm -= T.smiteCost;
    h.smiteCd = T.smiteCooldownSec * (h.rampage > 0 ? 0.6 : 1); h.stats.smites++;
    const big = this.has(h, 'keraunios');
    if (!F.smite) { // before the thunderbolt: a thunderclap around the body
      const R = 300 * (big ? 1.3 : 1), y = h.y + F.h / 2;
      this.setAct(h, 'raise', 0.4);
      for (const o of this.orbs) if (Math.hypot(o.x - h.x, o.y - y) < R * 1.2) o.dead = true;
      for (const f of this.foes) if (Math.abs(f.x - h.x) < R + f.w / 2) f.guardBreak = 3;
      this.blast(h, h.x, y, R, 55 * F.dmg * (big ? 1.35 : 1), 'smite');
      return;
    }
    // choose the toughest worthwhile target near the aim
    let tgt = this.findTarget(h, T.smiteRangeU), tx = clamp(h.x + h.face * 320, 60, this.W - 60), ty = h.y;
    if (tgt) { [tx, ty] = this.aimPoint(tgt); h.face = sign(tx - h.x); }
    const R = T.smiteRadiusU * (big ? 1.35 : 1), dmg = T.smiteDmg * F.dmg * (big ? 1.35 : 1);
    this.setAct(h, 'raise', 0.45);
    this.emit('smite', { h, x: tx, y: tgt ? ty : ty + 40, r: R });
    for (const f of this.foes) {
      if (f.dead || f.inert) continue;
      const [fx, fy] = this.aimPoint(f);
      const inCol = Math.abs(fx - tx) < R + f.w / 2 && (f.y < ty + R || Math.abs(fy - ty) < R + f.h / 2);
      if (f === tgt || inCol) this.damage(f, dmg, h, { kind: 'smite', x: fx, y: fy, dir: sign(fx - h.x) });
    }
    for (const o of this.orbs) if (Math.abs(o.x - tx) < R * 1.3) o.dead = true;
    this.script?.smote?.(this, h, tx, ty);
  }
  blast(h, x, y, R, dmg, kind) {
    this.emit('blast', { h, x, y, r: R, kind });
    for (const f of this.foes) {
      if (f.dead || f.inert) continue;
      const [fx, fy] = this.aimPoint(f);
      if (Math.hypot(fx - x, fy - y) < R + f.w / 2) this.damage(f, dmg, h, { kind, x: fx, y: fy, dir: sign(fx - x) });
    }
  }

  hitTest(f, x, y, r) {
    if (f.hitR) { const [fx, fy] = this.aimPoint(f); return Math.hypot(fx - x, fy - y) < f.hitR + r; }
    return Math.abs(x - f.x) < f.w / 2 + r && y > f.y - r && y < f.y + f.h + r;
  }

  stepShots(dt) {
    for (const s of this.shots) {
      s.px = s.x; s.py = s.y; s.t += dt;
      if (s.tgt && T.on.homing && !s.tgt.dead && !s.tgt.inert) {
        const [tx, ty] = this.aimPoint(s.tgt), cur = Math.atan2(s.vy, s.vx);
        let d = Math.atan2(ty - s.y, tx - s.x) - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
        const a = cur + clamp(d, -T.homingRadPerSec * dt, T.homingRadPerSec * dt);
        s.vx = Math.cos(a) * s.sp; s.vy = Math.sin(a) * s.sp;
      }
      // two substeps so fast bolts never tunnel
      for (let i = 0; i < 2 && !s.dead; i++) {
        s.x += (s.vx * dt) / 2; s.y += (s.vy * dt) / 2;
        for (const f of this.foes) {
          if (f.dead || f.inert || (s.ally && f.objective)) continue;
          if (this.hitTest(f, s.x, s.y, s.r)) {
            s.dead = true;
            const dir = sign(s.vx);
            const dealt = this.damage(f, s.dmg, s.owner, { kind: s.heavy ? 'heavy' : s.ally ? 'ally' : 'bolt', x: s.x, y: s.y, dir });
            if (dealt && !s.ally && !s.minor && this.has(s.owner, 'kataibates')) {
              let n = null, nd = 380;
              for (const g of this.foes) if (g !== f && this.targetable(g) && !g.objective) { const d = Math.hypot(g.x - f.x, g.y - f.y); if (d < nd) { nd = d; n = g; } }
              if (n) { const [nx, ny] = this.aimPoint(n); this.emit('arc', { x: s.x, y: s.y, x2: nx, y2: ny, h: s.owner }); this.damage(n, s.dmg * 0.5, s.owner, { kind: 'arc', x: nx, y: ny, dir }); }
            }
            break;
          }
        }
      }
      if (s.t > s.life || s.y < -10 || s.x < -100 || s.x > this.W + 100) { if (!s.dead && s.y < -10) this.emit('fizzle', { x: s.x, y: 0 }); s.dead = true; }
    }
    this.shots = this.shots.filter(s => !s.dead);
  }

  damage(f, dmg, h, info = {}) {
    if (f.dead || f.inert) return 0;
    const hero = h && h.kind === 'hero' ? h : null;
    if (f.armor && info.kind !== 'smite') {
      if (f.armor === 'front' && f.guardBreak <= 0 && info.kind !== 'dash' && info.kind !== 'arc' && info.dir === -f.face && !(hero && hero.y > f.y + f.h)) {
        dmg *= 0.25; info.blocked = true;
      } else if (f.armor === 'all') { dmg *= f.armorK ?? 0.3; info.blocked = true; }
    }
    if (f.vuln) dmg *= f.vuln;
    if (f.minHp != null) dmg = Math.min(dmg, Math.max(0, f.hp - f.minHp));
    f.hp -= dmg; f.flash = T.hitFlashSec; f.lastBy = hero;
    if (!f.heavy && !f.anchored) { f.kx = (info.dir || 1) * (info.kind === 'smite' || info.kind === 'heavy' ? 520 : info.kind === 'wail' ? 600 : 160); }
    if (hero) {
      if (!info.blocked) { this.addCombo(hero); if (info.kind !== 'smite') this.gainStorm(hero, T.stormPerHit * (info.kind === 'heavy' ? 1.6 : 1)); }
    }
    this.emit(info.blocked ? 'block' : 'hit', { f, h: hero, dmg, x: info.x ?? f.x, y: info.y ?? f.y + f.h / 2, kind: info.kind, dir: info.dir || 1 });
    f.onHit?.(this, f, dmg, info, hero);
    if (f.hp <= 0 && !f.dead && !f.unkillable) this.kill(f, hero, info);
    return dmg;
  }
  kill(f, hero, info = {}) {
    f.dead = true; f.deadT = 0; f.hp = 0;
    const [x, y] = this.aimPoint(f);
    this.emit('kill', { f, h: hero, kind: f.kind, x, y, dir: info.dir || 1, how: info.kind });
    if (hero && !f.objective) {
      hero.stats.kills++; this.gainStorm(hero, T.stormPerKill);
      this.award(hero, f.boss ? f.pts : Math.round((f.pts || 100) * this.multK(hero)), x, y + 40);
    }
    if (!f.objective && !f.noDrop && !this.coop) {
      const me = this.me, need = me && me.hp < me.maxHp;
      const ch = (T.healDropChance + this.pity + (me && this.has(me, 'ombrios') ? 0.1 : 0)) * (need ? 1 : 0.3);
      if (this.r() < ch) { this.pickup('nectar', x, y); this.pity = 0; } else if (need) this.pity += T.healPityPerMiss;
      if (me && this.canSmite(me) && this.r() < 0.18) this.pickup('charge', x, y);
    }
    f.onDeath?.(this, f, hero);
    this.script?.killed?.(this, f, hero);
  }

  // ------------------------------------------------------------ defence
  hurtbox(h) { const F = this.F(h); return { x: h.x, y: h.y + F.h / 2, hw: (F.w / 2) * T.hurtboxScale + 4, hh: (F.h / 2) * (T.hurtboxScale + 0.15) }; }

  // Returns true when the blow connected (or was dodged perfectly).
  hurt(h, dmg, cause, fromX = h.x - h.face) {
    if (h.down || h.remote || this.over || h.frozen || h.safe) return false;
    const dashing = h.dashT > 0 || h.sinceDash < T.dashSec + T.dashGraceSec;
    if (dashing) {
      if (T.on.perfectDodge && !h.dodged && h.sinceDash <= T.perfectDodgeMs / 1000 + 0.05 && h.mercy <= 0) {
        h.dodged = true; h.stats.dodges++;
        const s = this.has(h, 'soter');
        this.gainStorm(h, T.perfectDodgeStorm * (s ? 2 : 1)); if (s) this.heal(h, 1);
        this.addCombo(h, 3); h.dashCd = Math.min(h.dashCd, 0.1);
        this.emit('dodge', { h, x: h.x, y: h.y + 70 });
        this.award(h, 150, h.x, h.y + 170, 'Perfect dodge');
      }
      return false;
    }
    if (h.mercy > 0 || h.rampage > 0) return false;
    if (h.aegis) { h.aegis = 0; h.aegisT = 20; h.mercy = 0.8; this.emit('aegis', { h, x: h.x, y: h.y + 70 }); return true; }
    h.lastHit = cause; h.stats.hurt++;
    if (!this.god) h.hp = Math.max(0, h.hp - dmg);
    h.mercy = T.mercySec; h.lock = T.hurtLockSec; h.combo = 0; h.comboT = 0;
    const dir = sign(h.x - fromX || -h.face);
    h.vx = dir * T.knockbackU; h.vy = 380; h.ground = false; h.plat = null; h.cut = true;
    this.setAct(h, 'hurt', 0.35);
    // a little of what was lost can be won back
    if (!this.coop && h.hp > 0 && h.score > 0) {
      const lost = Math.min(300, Math.floor(h.score * 0.05));
      if (lost >= 30) { h.score -= lost; for (let i = 0; i < 3; i++) this.pickup('glory', h.x, h.y + 60, { v: Math.round(lost / 3), life: 5, delay: 0.7, vx: -dir * (120 + i * 130) }); }
    }
    this.emit('hurt', { h, cause, x: h.x, y: h.y + 60, dir });
    if (h.hp <= 0) this.fell(h, cause);
    return true;
  }
  fell(h, cause) {
    if (!this.coop && this.has(h, 'meilichios') && !h.revived) {
      h.revived = true; h.hp = h.maxHp; h.mercy = 2.5; this.clearThreats();
      this.emit('revive', { h, x: h.x, y: h.y + 60 }); this.sayNow('muse', 'Meilichios, the gracious. Even to himself.');
      return;
    }
    h.down = true; h.downT = 0; h.hp = 0; this.clearInput(h);
    this.emit('down', { h, cause, x: h.x, y: h.y + 60 });
    if (!this.coop) { this.over = true; this.won = false; }
  }

  stepOrbs(dt) {
    for (const o of this.orbs) {
      o.t += dt; o.vy -= o.g * dt;
      if (o.home && o.t < (o.homeT ?? 1.5)) {
        const h = this.nearestHero(o.x, o.y);
        if (h) { const sp = Math.hypot(o.vx, o.vy), cur = Math.atan2(o.vy, o.vx); let d = Math.atan2(h.y + 60 - o.y, h.x - o.x) - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); const a = cur + clamp(d, -o.home * dt, o.home * dt); o.vx = Math.cos(a) * sp; o.vy = Math.sin(a) * sp; }
      }
      o.x += o.vx * dt; o.y += o.vy * dt;
      for (const h of this.heroes) {
        if (h.down || h.remote || o.dead) continue;
        const b = this.hurtbox(h);
        if (Math.abs(o.x - b.x) < b.hw + o.r * 0.7 && Math.abs(o.y - b.y) < b.hh + o.r * 0.7) { if (this.hurt(h, o.dmg, o.cause, o.x - o.vx * 0.1)) o.dead = true; }
      }
      if (o.y < 0 && !o.ghost) { o.dead = true; this.emit('orbEnd', { x: o.x, y: 0, kind: o.kind }); o.onEnd?.(this, o); }
      if (o.t > o.life || o.x < -200 || o.x > this.W + 200 || o.y < -300) o.dead = true;
    }
    this.orbs = this.orbs.filter(o => !o.dead);
  }

  inHazard(z, h, pad = 0) {
    const b = this.hurtbox(h);
    if (z.shape === 'ring') { const dx = Math.max(0, Math.abs(z.x - b.x) - b.hw), dy = Math.max(0, Math.abs(z.y - b.y) - b.hh); return Math.hypot(dx, dy) < z.r + pad; }
    if (z.shape === 'seg') { // thick segment
      const vx = z.x2 - z.x, vy = z.y2 - z.y, l2 = vx * vx + vy * vy || 1;
      for (const oy of [-0.6, 0, 0.6]) {
        const px = b.x, py = b.y + oy * b.hh, u = clamp(((px - z.x) * vx + (py - z.y) * vy) / l2, 0, 1);
        if (Math.hypot(px - (z.x + vx * u), py - (z.y + vy * u)) < z.r + b.hw * 0.6 + pad) return true;
      }
      return false;
    }
    return Math.abs(z.x - b.x) < z.w / 2 + b.hw + pad && b.y + b.hh > z.y - pad && b.y - b.hh < z.y + z.h + pad;
  }
  stepHazards(dt) {
    for (const z of this.hazards) {
      z.t += dt;
      if (!z.fired) {
        if (z.track && z.t < z.warn - (z.lockFor ?? 0.4)) { const h = z.track; z.x = damp(z.x, h.x, z.trackK ?? 5, dt); }
        z.follow?.(this, z, dt);
        if (z.dead) continue;
        if (z.t >= z.warn) { z.fired = true; this.emit('strike', { z, kind: z.kind, x: z.x, y: z.y }); z.onFire?.(this, z); }
        else continue;
      }
      z.x += z.vx * dt; if (z.vy) z.y += z.vy * dt;
      if (z.dmg > 0) for (const h of this.heroes) {
        if (z.hit.has(h) || h.down || h.remote) continue;
        if (this.inHazard(z, h)) { if (this.hurt(h, z.dmg, z.cause, z.fromX ?? (z.vx ? z.x - z.vx : z.x))) z.hit.add(h); else if (h.dodged) z.hit.add(h); }
      }
      if (z.t >= z.warn + z.live || z.x < -300 || z.x > this.W + 300) { z.dead = true; z.onEnd?.(this, z); }
    }
    this.hazards = this.hazards.filter(z => !z.dead);
  }

  nearestHero(x, y = 0) {
    let best = null, bd = Infinity;
    for (const h of this.heroes) { if (h.down) continue; const d = Math.abs(h.x - x) + Math.abs(h.y - y) * 0.5; if (d < bd) { bd = d; best = h; } }
    return best;
  }

  stepPickups(dt) {
    for (const p of this.pickups) {
      p.t += dt;
      let h = null, hd = Infinity;
      for (const q of this.heroes) { if (q.down || q.remote) continue; const d = Math.hypot(q.x - p.x, q.y + 50 - p.y); if (d < hd) { hd = d; h = q; } }
      const ready = p.t > (p.delay ?? 0.35);
      const wants = h && !(p.kind === 'nectar' && h.hp >= h.maxHp);
      if (wants && ready && T.on.magnet && (hd < T.magnetU * (p.mag || 1) || p.seek || p.pulled)) {
        p.pulled = true; p.pull = (p.pull || 300) + 3200 * dt;
        const dx = h.x - p.x, dy = h.y + this.F(h).h * 0.5 - p.y, d = Math.hypot(dx, dy) || 1, st = Math.min(d, p.pull * dt);
        p.x += (dx / d) * st; p.y += (dy / d) * st;
      } else if (!p.float) {
        p.vy -= 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        let fl = 22; for (const pl of this.plats) if (Math.abs(p.x - pl.x) < pl.w / 2 && p.y - p.vy * dt >= pl.y + 20) fl = Math.max(fl, pl.y + 22);
        if (p.y < fl) { p.y = fl; p.vy = Math.abs(p.vy) > 200 ? -p.vy * 0.35 : 0; p.vx *= 0.7; }
        if (p.y <= fl + 1) p.vx = damp(p.vx, 0, 6, dt);
        p.x = clamp(p.x, 30, this.W - 30);
      } else { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (wants && ready) {
        const F = this.F(h), rr = p.r * T.pickupScale;
        if (Math.abs(p.x - h.x) < rr + F.w / 2 && Math.abs(p.y - (h.y + F.h / 2)) < rr + F.h / 2) { p.dead = true; this.collect(h, p); continue; }
      }
      if (p.t > p.life) p.dead = true;
    }
    this.pickups = this.pickups.filter(p => !p.dead);
  }
  collect(h, p) {
    h.streak = this.t - (h.streakT ?? -9) < T.streakResetSec ? (h.streak || 0) + 1 : 0; h.streakT = this.t;
    if (p.kind === 'nectar') this.heal(h, 1);
    else if (p.kind === 'charge') this.gainStorm(h, 12);
    else if (p.kind === 'glory') this.award(h, p.v || 50, p.x, p.y + 30);
    this.emit('pickup', { h, kind: p.kind, x: p.x, y: p.y, n: h.streak });
    this.script?.collected?.(this, h, p);
  }

  // ------------------------------------------------------------ allies
  stepAllies(dt) {
    for (const a of this.allies) {
      a.t += dt; a.act -= dt; a.cd -= dt; a.px = a.x; a.py = a.y;
      if (a.update) { a.update(this, a, dt); continue; }
      if (a.state === 'fly') continue;
      // gravity
      if (a.y > 0 || a.vy > 0) { a.vy -= 2400 * dt; a.y += a.vy * dt; a.x += a.vx * dt; if (a.y <= 0) { a.y = 0; a.vy = 0; a.vx = 0; this.emit('allyLand', { a, x: a.x, y: 0 }); a.onLand?.(this, a); } continue; }
      if (a.state !== 'fight') { a.vx = 0; continue; }
      let tgt = null, td = 900;
      for (const f of this.foes) if (this.targetable(f) && !f.objective && !f.noAlly) { const d = Math.abs(f.x - a.x); if (d < td) { td = d; tgt = f; } }
      const home = a.home ?? clamp((this.me?.x ?? this.W / 2) + (a.off || 0), 80, this.W - 80);
      let goal = home;
      if (tgt) goal = clamp(tgt.x - sign(tgt.x - a.x) * 300, 80, this.W - 80);
      const dx = goal - a.x;
      a.vx = Math.abs(dx) > 60 ? approach(a.vx, sign(dx) * 300, 2000 * dt) : approach(a.vx, 0, 2400 * dt);
      a.x = clamp(a.x + a.vx * dt, 40, this.W - 40);
      if (tgt) {
        a.face = sign(tgt.x - a.x);
        if (a.cd <= 0 && td < 700) {
          a.cd = (a.rate || 1.3) * this.r.range(0.8, 1.25); a.act = 0.3;
          const [tx, ty] = this.aimPoint(tgt);
          this.shoot(a, a.x + a.face * 30, a.y + 85, Math.atan2(ty - a.y - 85, tx - a.x), (a.dmg || 7) * (tgt.boss ? 0.6 : 1), { ally: true, tgt, kind: a.god, sp: 1100 });
          const s = this.shots[this.shots.length - 1]; s.vx *= 1100 / T.boltSpeedU; s.vy *= 1100 / T.boltSpeedU; s.life = 1;
          this.emit('allyShoot', { a, x: a.x, y: a.y + 85 });
        }
      } else if (Math.abs(a.vx) > 20) a.face = sign(a.vx);
      else if (this.me) a.face = sign(this.me.x - a.x);
    }
  }

  finish(won = true) {
    if (this.over) return;
    this.over = true; this.won = won;
    if (won) { this.clearThreats(); for (const h of this.heroes) this.clearInput(h); }
    this.emit(won ? 'clear' : 'fail', {});
  }
}
