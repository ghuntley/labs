// Ghost Driver simulation. Pure logic in road space, stepped at a fixed rate.
import { T, F } from './tuning.js';
import * as L from './rules.js';
import { chapterAt, chapterStart, chapterInfo, EDGE, HALF_ROAD, laneX, laneOf, curvature, ROW, CIV, trafficRow, trafficShift } from './road.js';

const { R, OP, NOTE } = L;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);
const LIMIT = EDGE - 1.1;
const cruiseFloor = g => g.cruise() * 0.8;

export const COPS = {
  cruiser: { hw: 1.0, hl: 2.5, hp: 1, score: 1, name: 'Cruiser', code: 0 },
  interceptor: { hw: 1.0, hl: 2.4, hp: 1, score: 1.5, name: 'Interceptor', code: 1 },
  heavy: { hw: 1.3, hl: 3.4, hp: 2, score: 3, name: 'Armored truck', code: 2 },
};
export const COP_KINDS = ['cruiser', 'interceptor', 'heavy'];

export class Game {
  constructor({ seed = 1, chapter = 0, mode = 'solo', opts = {}, bots = true, endless = false } = {}) {
    this.seed = seed >>> 0;
    this.mode = mode; // 'solo' | 'pack'
    this.opts = { guard: false, god: false, autoSurge: false, ...opts };
    this.rand = L.rng(L.hash(seed, 99));
    this.events = [];
    this.time = 0;
    this.timeScale = 1; this.stopT = 0; this.slowT = 0; this.slowCool = 0;
    this.endless = endless;
    this.useBots = bots;
    this.mates = new Map();
    this.net = null;
    this.uid = 1;
    this.stats = { near: 0, close: 0, takedowns: 0, phases: 0, perfects: 0, feints: 0, dodges: 0, wisps: 0, rifts: 0,
      bestChain: 0, top: 0, hits: 0, chapters: 0, vanishes: 0, surges: 0, dist: 0, covers: 0, relics: 0, enforcers: 0 };
    this.reset(chapter);
    if (mode === 'pack') this.startLocalHeat();
  }

  reset(chapter) {
    const s0 = chapterStart(chapter) + 40;
    this.chapter = chapter; this.startChapter = chapter;
    this.p = {
      s: s0, x: 2, vx: 0, v: T.cruiseMps * 0.8, steer: 0, off: 0,
      hp: T.presenceMax, spirit: T.spiritStart, charges: T.vanishCharges,
      surge: false, surgeT: 0, surgeTail: 0, vanishT: 0, vanishAge: 9, exitT: 0, bufT: 0, graceT: 0, pending: null,
      inv: 0, hurtT: 0, drift: 0, driftDir: 0, brake: false, brakeT: 0, feintCool: 0, feintArmed: false, burst: 0,
      riftT: 0, possessT: 0, down: 0, alive: true, scrape: 0, draft: false, kx: 0, air: 0,
    };
    this.score = 0; this.scoreF = 0; this.bonus = 0;
    this.chain = 0; this.chainT = 0;
    this.dread = 0;
    this.cars = []; this.wisps = []; this.cops = []; this.blocks = []; this.rifts = []; this.snares = []; this.decoys = []; this.relics = [];
    this.taken = new Set(); this.seen = new Map();
    this.heli = null; this.enforcer = null;
    this.clock = 0; // traffic clock
    this.phase = 'intro'; this.phaseT = 0;
    this.over = false; this.won = false; this.cause = '';
    this.spawnT = 6; this.attackT = 3; this.attacks = 0; this.copN = 0;
    this.nextBlock = s0 + 1500; this.nextSpikes = s0 + 1100;
    this.chapterHits = 0; this.struggle = 0;
    this.fence = null;
    this.planRifts();
  }

  get info() { return chapterInfo(this.chapter); }
  get mult() { return Math.min(T.chainMax, 1 + Math.floor(this.chain / T.chainPerStep)); }
  get ghost() { return this.p.vanishT > 0 || this.p.riftT > 0; }
  get powered() { return this.p.surge || this.p.surgeTail > 0 || this.p.possessT > 0; }
  get progress() { return clamp((this.p.s - chapterStart(this.chapter)) / this.info.len, 0, 1); }
  get humans() { let n = 1; for (const m of this.mates.values()) if (!m.bot) n++; return n; }
  get total() { return Math.floor(this.score + this.bonus); }
  emit(type, o = {}) { o.type = type; this.events.push(o); if (this.events.length > 400) this.events.splice(0, 100); }

  planRifts() {
    if (!F.rifts || this.mode === 'pack') return;
    const c = this.info, a = chapterStart(this.chapter);
    for (let i = 0; i < c.rifts; i++) {
      const s = a + c.len * (c.rifts === 1 ? 0.55 : 0.3 + i * 0.4) + this.rand() * 300;
      if (s > this.p.s + 300) this.rifts.push({ id: this.uid++, s, x: this.rand() < 0.5 ? -HALF_ROAD + 1.5 : HALF_ROAD - 1.5, used: false });
    }
  }

  // ------------------------------------------------------------ main step
  step(dtReal, inp = {}) {
    let dt = dtReal;
    this.slowCool -= dtReal;
    if (this.stopT > 0) { this.stopT -= dtReal; this.keepEdge(inp); return; }
    if (this.slowT > 0) {
      this.slowT -= dtReal;
      this.timeScale = this.slowT > 0.15 ? T.slowMoScale : T.slowMoScale + (1 - T.slowMoScale) * (1 - Math.max(0, this.slowT) / 0.15);
    } else this.timeScale = 1;
    dt *= this.timeScale;
    if (dt <= 0) return;
    this.time += dt; this.phaseT += dt;
    if (this.mode === 'pack') this.stepHeat(dt);
    else this.clock += dt;
    this.stepPlayer(dt, inp);
    this.stepTraffic(dt);
    this.stepDirector(dt);
    this.stepCops(dt);
    this.stepHazards(dt);
    this.stepHeli(dt);
    if (this.mode === 'pack') this.stepPack(dt);
    this.stepFlow(dt);
  }
  keepEdge(inp) { if (inp.vanish) this.p.bufT = T.vanishBufferSec; }

  hitStop(t) { if (F.hitStop && this.mode === 'solo') this.stopT = Math.max(this.stopT, t); }
  slowMo(t = T.slowMoSec, force = false) {
    if (!F.slowMo || this.mode !== 'solo' || (this.slowCool > 0 && !force)) return;
    this.slowT = t; this.slowCool = T.slowMoGapSec;
  }

  cruise() {
    if (this.mode === 'pack') return R.packMps;
    return T.cruiseMps + T.cruiseGainPerChapterMps * Math.min(8, this.chapter);
  }

  // ------------------------------------------------------------ player
  stepPlayer(dt, inp) {
    const p = this.p;
    p.inv -= dt; p.hurtT -= dt; p.exitT -= dt; p.bufT -= dt; p.feintCool -= dt; p.surgeTail -= dt; p.vanishAge += dt;
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) { if (this.chain >= T.chainPerStep) this.emit('chainEnd'); this.chain = 0; } }

    const locked = !p.alive || this.phase === 'escape' || this.phase === 'count' || this.over;
    let steer = locked ? 0 : clamp(inp.steer || 0, -1, 1);
    let wantSurge = !locked && !!inp.surge;
    let brake = !locked && !!inp.brake;
    if (this.phase === 'escape') { steer = clamp(-p.x * 0.3, -1, 1); wantSurge = true; }
    if (this.opts.autoSurge && !locked && !brake && (p.surge ? p.spirit > 1 : p.spirit > 70)) wantSurge = true;

    // vanish
    if (inp.vanish && !locked) {
      if (!this.tryVanish()) {
        if (F.vanishBuffer && (p.vanishT > 0 ? p.vanishT < T.vanishBufferSec : (1 - (p.charges % 1)) * T.vanishRechargeSec < T.vanishBufferSec)) p.bufT = T.vanishBufferSec;
        else if (p.vanishT <= 0) this.emit('refuse', { what: 'vanish' });
      }
    } else if (p.bufT > 0 && !locked && this.tryVanish()) p.bufT = 0;

    if (p.graceT > 0) {
      p.graceT -= dt;
      if (p.graceT <= 0 && p.pending) { const h = p.pending; p.pending = null; if (this.hurt(h.dmg, h.cause, h.src, true) && h.car) this.knock(h.car, 0.5); }
    }
    if (p.vanishT > 0) {
      p.vanishT -= dt;
      if (p.vanishT <= 0) {
        // Never rematerialise inside something solid.
        if (this.overlapping(4) && p.vanishAge < T.vanishSec + 1.5) p.vanishT = 0.05;
        else { p.vanishT = 0; p.exitT = T.vanishExitGraceSec; this.emit('appear'); }
      }
    } else if (p.charges < T.vanishCharges) {
      const before = Math.floor(p.charges);
      p.charges = Math.min(T.vanishCharges, p.charges + dt / T.vanishRechargeSec);
      if (Math.floor(p.charges) > before) this.emit('charged');
    }

    // possession
    if (p.possessT > 0) {
      const b = p.possessT; p.possessT -= dt;
      if (b > T.possessWarnSec && p.possessT <= T.possessWarnSec) this.emit('possessWarn');
      if (p.possessT <= 0) { p.possessT = 0; p.surgeTail = 0.6; p.inv = Math.max(p.inv, 1); this.emit('possessEnd'); }
    }
    if (p.riftT > 0) {
      p.riftT -= dt;
      if (p.riftT <= 0) this.leaveRift();
    }

    // surge
    const free = p.possessT > 0 || this.phase === 'escape';
    if (free && p.alive) wantSurge = true;
    if (wantSurge && !p.surge) {
      if (free || p.spirit >= T.surgeMinStart) {
        p.surge = true; p.surgeT = 0; p.v += T.surgeKickMps; this.stats.surges++;
        if (p.feintArmed) this.feint();
        this.emit('surge');
        // The launch blast throws off anyone riding alongside.
        for (const c of this.cops) if (!c.dead && c.kind !== 'heavy' && Math.abs(c.s - p.s) < 9 && Math.abs(c.x - p.x) < 6.5) this.damageCop(c, 'surge');
      } else if (!this.refused) { this.refused = true; this.emit('refuse', { what: 'surge' }); }
    }
    if (!wantSurge) this.refused = false;
    if (p.surge) {
      p.surgeT += dt;
      if (!free) p.spirit = Math.max(0, p.spirit - T.surgeDrainPerSec * dt);
      if ((!wantSurge && p.surgeT >= T.surgeMinSec) || (!free && p.spirit <= 0) || !p.alive) {
        p.surge = false; p.surgeTail = Math.max(p.surgeTail, T.surgeTailSec); this.emit('surgeEnd');
      }
    } else if (p.alive) p.spirit = Math.min(T.spiritMax, p.spirit + T.spiritRegenPerSec * dt);

    // brake and feint
    if (p.surge) brake = false;
    if (brake) {
      p.brakeT += dt;
      if (F.feint && !p.feintArmed && p.brakeT >= T.feintArmSec && p.feintCool <= 0 && this.chasers().length) {
        p.feintArmed = true; this.emit('feintReady');
        for (const c of this.chasers()) if (c.state !== 'strike') { c.state = 'fooled'; c.t = 0; }
      }
      if (p.brakeT > T.feintMaxSec && this.chasers().length) {
        p.feintArmed = false; p.brakeT = 0; p.feintCool = 3;
        for (const c of this.cops) if (c.state === 'fooled') { c.state = 'stalk'; c.t = 0; }
        this.hurt(T.dmgBoxed, 'Boxed in by the patrol', null, true);
      }
    } else {
      if (p.feintArmed) this.feint();
      p.brakeT = 0;
    }
    p.brake = brake;

    // longitudinal
    const cruise = this.cruise();
    let target = cruise;
    if (!p.alive) target = this.mode === 'pack' ? cruise : 0;
    else if (this.phase === 'count') target = cruise;
    else if (this.phase === 'escape') target = 95;
    else if (p.possessT > 0) target = T.possessMps;
    else if (p.surge) target = T.surgeMps + (cruise - T.cruiseMps);
    else if (brake) target = T.brakeMps;
    else if (p.riftT > 0) target = cruise + 20;
    if (p.burst > 0) { target = Math.max(target, cruise + p.burst); p.burst = Math.max(0, p.burst - 14 * dt); }
    if (p.draft && !p.surge) target += 4;
    let rate = p.v < target ? (p.surge || p.burst > 0 ? T.surgeAccelMps2 : T.accelMps2) : (brake ? T.brakeDecelMps2 : T.overspeedDecayMps2);
    if (!p.alive) rate = 30;
    p.v = approach(p.v, target, rate * dt);

    // lateral
    p.steer = steer;
    const top = T.steerMps * (1 + (p.surge ? T.steerSurgeBonus : 0));
    let want = steer * top;
    if (brake && p.brakeT > 0.2 && Math.abs(steer) < 0.1 && F.feint) want = clamp(((p.x < 0 ? -1 : 1) * (HALF_ROAD - 0.5) - p.x) * 1.5, -5, 5);
    const turning = want !== 0 && Math.sign(want) !== Math.sign(p.vx) && p.vx !== 0;
    const acc = top / (Math.abs(want) < Math.abs(p.vx) && !turning ? T.steerStopSec : T.steerAccelSec) * (turning ? T.steerTurnBoost : 1);
    p.vx = approach(p.vx, want, acc * dt);
    p.kx = approach(p.kx, 0, 30 * dt);
    let push = 0;
    const curv = curvature(p.s);
    if (F.curvePush && p.alive && !locked) push = clamp(-curv * T.curvePushMps2 * (p.v / 70), -T.curvePushMaxMps, T.curvePushMaxMps) * 0.6;
    p.x += (p.vx + p.kx + push) * dt;
    p.scrape = 0;
    if (Math.abs(p.x) > LIMIT) {
      const side = Math.sign(p.x);
      p.x = side * LIMIT;
      if (Math.sign(p.vx) === side) {
        if (Math.abs(p.vx) > 6) this.emit('scrape', { side });
        p.vx *= 0.3;
      }
      p.kx = 0;
      if (Math.sign(steer) === side || Math.abs(push) > 0.5) {
        p.scrape = side;
        if (!p.surge && p.v > cruise * 0.8) p.v -= 10 * dt;
      }
    }

    // drift: holding a hard line, or carving through a bend
    const carving = Math.abs(steer) > T.driftSteerMin || (Math.abs(steer) > 0.25 && Math.abs(curv) > 0.0008);
    if (F.drift && carving && p.v > 45 && p.alive && !p.scrape) {
      if (Math.sign(steer) !== p.driftDir && p.drift > 0.5) { this.emit('switch'); this.addSpirit(1.5); }
      p.driftDir = Math.sign(steer);
      p.drift = Math.min(1, p.drift + dt / T.driftBuildSec);
      if (p.drift > 0.6) { this.addSpirit(T.driftSpiritPerSec * dt * 0.5); this.addScore(T.driftScorePerSec * dt, true); }
    } else p.drift = Math.max(0, p.drift - dt * 2.5);

    // advance
    const before = p.s;
    if (this.mode === 'pack') {
      // soft tether to the pack: speed differences are compressed
      let rel = (p.v - cruise) * T.packDriftK;
      if (!p.surge && !brake && p.burst <= 0) rel = -p.off * T.packReturnK + Math.min(0, rel) * 0.5 + (p.draft ? 3 : 0);
      if (rel > 0 && p.off > R.aheadM * 0.6) rel *= clamp((R.aheadM - p.off) / (R.aheadM * 0.4), 0, 1);
      // the Enforcer holds the front of the pack
      const E = this.enforcer;
      if (E && !E.dead && E.off < 40) { const lim = E.off + T.packHuntAheadM; if (p.off > lim) rel = Math.min(rel, -Math.min(40, (p.off - lim) * 3)); else if (rel > 0) rel = Math.min(rel, (lim - p.off) / dt); }
      if (rel < 0 && p.off < -R.backM * 0.5) rel *= clamp((R.backM + p.off) / (R.backM * 0.5), 0, 1);
      if (this.phase === 'count') rel = 0;
      p.off = clamp(p.off + rel * dt, -R.backM, R.aheadM);
      p.s = this.base + L.anchorAt(this.heatMs) + p.off;
    } else p.s += p.v * dt;
    const ds = Math.max(0, p.s - before);
    if (p.alive && this.phase !== 'count' && this.phase !== 'podium' && !this.over) {
      this.stats.dist += ds;
      this.addScore(ds * T.scorePerM * 0.4, false, true);
      const mph = this.mph();
      if (mph > this.stats.top) this.stats.top = mph;
    }
  }

  mph() {
    const p = this.p, over = clamp((p.v - 80) / 50, 0, 1.2);
    return Math.round(p.v * T.gaugeScale + over * T.gaugeSurgeBonusMph);
  }

  addSpirit(n) { this.p.spirit = Math.min(T.spiritMax, this.p.spirit + n); }
  addScore(n, styled = true, raw = false) {
    if (this.over || this.phase === 'podium' || this.phase === 'count') return 0;
    let v = n;
    if (!raw) v *= (styled ? this.mult : 1) * (this.powered ? T.surgeScoreMult : 1);
    else if (this.powered) v *= T.surgeScoreMult;
    this.scoreF += v;
    this.score = Math.floor(this.scoreF);
    return Math.round(v);
  }
  style(kind, pts, o = {}) {
    const before = this.mult;
    this.chain++; this.chainT = T.chainSec;
    if (this.chain > this.stats.bestChain) this.stats.bestChain = this.chain;
    const got = this.addScore(pts);
    this.emit('style', { kind, pts: got, ...o });
    if (this.mult > before) this.emit('mult', { mult: this.mult });
    return got;
  }
  addDread(n) {
    if (!F.possession || this.p.possessT > 0) return;
    if (this.mode === 'pack') { this.dreadQ = (this.dreadQ || 0) + n; return; }
    this.dread = Math.min(T.dreadMax, this.dread + n);
    if (this.dread >= T.dreadMax && this.phase === 'run' && !this.fence?.warned) { this.dread = 0; this.possess(T.possessSec); }
  }
  possess(sec) {
    const p = this.p;
    p.possessT = sec; p.charges = T.vanishCharges; p.spirit = Math.max(p.spirit, 50);
    this.emit('possess');
    this.shockwave(40);
  }
  heal(n) { if (this.p.alive) this.p.hp = Math.min(T.presenceMax, this.p.hp + n); }

  chasers() { return this.cops.filter(c => !c.dead && c.state !== 'leave' && Math.abs(c.s - this.p.s) < T.feintRangeM); }

  feint() {
    const p = this.p;
    p.feintArmed = false; p.brakeT = 0; p.feintCool = T.feintCooldownSec; p.burst = T.feintBurstMps;
    p.inv = Math.max(p.inv, 0.8);
    this.stats.feints++;
    let n = 0;
    for (const c of this.chasers()) {
      if (c.kind === 'heavy') { c.state = 'recover'; c.t = -1; continue; }
      this.wreck(c, 'feint'); n++;
    }
    this.addSpirit(25);
    this.style('feint', T.scoreFeint, { n });
    this.addDread(T.dreadFeint);
    this.emit('feint', { n });
    this.slowMo(0.45);
  }

  // Seconds until the nearest thing ahead in our path reaches us.
  threatAhead(maxT = 1.5) {
    const p = this.p; let best = Infinity, what = null;
    const test = (o, hw, hl, v) => {
      const gap = o.s - p.s - hl - T.carHalfLengthM;
      if (gap < -1 || Math.abs(o.x - p.x) > hw + T.carHalfWidthM * T.hurtWidthScale) return;
      const rel = p.v - v; if (rel <= 1) return;
      const t = Math.max(0, gap) / rel;
      if (t < best) { best = t; what = o; }
    };
    for (const c of this.cars) if (!c.hit) test(c, CIV[c.kind].hw, CIV[c.kind].hl, T.trafficMps);
    for (const b of this.blocks) if (!b.hit) test(b, b.hw, b.hl, 0);
    for (const c of this.cops) if (!c.dead) {
      test(c, c.hw, c.hl, c.v);
      if (c.move !== 'drop' && (c.state === 'strike' || (c.state === 'windup' && c.t > c.windup - 0.15))) {
        const t = c.state === 'strike' ? 0.05 : c.windup - c.t + 0.1;
        if (t < best && Math.abs(c.s - p.s) < 30) { best = t; what = c; }
      }
    }
    for (const z of this.snares) if (!z.done && Math.abs(z.x - p.x) < T.snareRadiusM + 1) { const t = z.warn - z.t; if (t < best) { best = t; what = z; } }
    return best <= maxT ? { t: best, what } : null;
  }

  tryVanish() {
    const p = this.p;
    if (!p.alive || p.vanishT > 0 || p.riftT > 0 || p.charges < 1) return false;
    const threat = this.threatAhead(T.perfectVanishSec);
    const late = !!p.pending;
    p.charges -= 1; p.vanishT = T.vanishSec; p.vanishAge = 0; p.pending = null; p.graceT = 0;
    this.stats.vanishes++;
    const d = { id: this.uid++, s: p.s + 6, x: p.x, v: p.v, t: 0 };
    this.decoys.push(d);
    for (const c of this.cops) if (!c.dead && c.state !== 'leave' && c.state !== 'enter' && Math.abs(c.s - p.s) < 60) {
      // Only a committed attacker is fooled into wrecking; the rest hesitate.
      c.doomed = c.state === 'windup' || c.state === 'strike';
      c.lure = d; c.state = 'lured'; c.t = 0;
    }
    this.emit('vanish', { perfect: late || !!threat });
    if (late || threat) {
      this.stats.perfects++;
      p.charges = Math.min(T.vanishCharges, p.charges + T.perfectRefundFrac);
      this.heal(T.perfectHeal); this.addSpirit(8);
      this.style('perfect', T.scorePerfect);
      this.addDread(T.dreadPerfect);
      this.slowMo();
    }
    // A vanish within reach of the last fence carries all the way through.
    if (this.fence && !this.fence.done) { const t = (this.fence.s - p.s) / Math.max(20, p.v); if (t > 0 && t < T.fenceReachSec + T.vanishSec * 0.6) p.vanishT = Math.max(p.vanishT, t + 0.2); }
    if (this.mode === 'pack') { this.tryCover(); this.lunge(); }
    return true;
  }

  overlapping(margin = 0) {
    const p = this.p;
    const hit = (o, hw, hl) => Math.abs(o.s - p.s) < hl + T.carHalfLengthM + margin && Math.abs(o.x - p.x) < hw + T.carHalfWidthM;
    return this.cars.some(c => !c.hit && hit(c, CIV[c.kind].hw, CIV[c.kind].hl)) ||
      this.blocks.some(b => !b.hit && b.kind !== 'spikes' && hit(b, b.hw, b.hl)) ||
      this.cops.some(c => !c.dead && hit(c, c.hw, c.hl));
  }

  hurt(dmg, cause, src, forced = false) {
    const p = this.p;
    if (!p.alive || this.over || this.phase === 'escape' || this.phase === 'podium') return false;
    if (this.ghost || p.inv > 0 || p.exitT > 0) return false;
    if (!forced && F.vanishGrace && p.charges >= 1 && !p.pending) {
      p.pending = { dmg, cause, src }; p.graceT = T.vanishGraceSec; return 'pending';
    }
    if (p.pending && !forced) return 'pending';
    if (this.mode === 'solo') dmg *= this.chapter < 5 ? T.dmgByChapter[this.chapter] : 1.3;
    if (this.opts.guard) dmg *= T.guardScale;
    if (this.opts.god) dmg = 0;
    let hp = p.hp - dmg;
    if (F.lastStand && this.mode === 'solo' && hp <= 0 && p.hp > T.lastStandAbove) hp = 4;
    p.hp = Math.max(0, hp);
    p.inv = F.mercy ? T.mercySec : 0.3; p.hurtT = 0.4;
    p.v = Math.max(T.brakeMps, p.v * T.crashKeepFrac);
    if (p.surge && p.possessT <= 0) { p.surge = false; this.emit('surgeEnd'); }
    p.burst = 0;
    if (src) p.kx = (p.x < src.x ? -1 : 1) * T.knockbackMps;
    this.chain = Math.floor(this.chain / 2); this.chainT = this.chain ? T.chainSec : 0;
    this.stats.hits++; this.chapterHits++; this.struggle = Math.min(1, this.struggle + 0.34);
    this.cause = cause;
    this.emit('hurt', { dmg, cause, src });
    this.hitStop(T.hitStopHeavySec);
    if (p.hp <= 0) this.bust(cause);
    return true;
  }

  bust(cause) {
    const p = this.p;
    p.alive = false; p.hp = 0; p.surge = false; p.pending = null; p.bufT = 0; p.feintArmed = false; p.possessT = 0; p.vanishT = 0;
    this.cause = cause;
    this.emit('busted', { cause });
    if (this.mode === 'pack') { p.down = T.respawnSec; this.chain = 0; for (const c of this.cops) if (!c.dead) { c.state = 'leave'; c.t = 0; } }
    else { this.phase = 'busted'; this.phaseT = 0; this.slowMo(0.9, true); }
  }

  clearInput() { this.p.bufT = 0; }

  // ------------------------------------------------------------ traffic
    stepTraffic(dt) {
    const p = this.p, shift = trafficShift(this.clock);
    const k0 = Math.floor((p.s - T.trafficBehindM - shift) / ROW), k1 = Math.floor((p.s + T.trafficAheadM - shift) / ROW);
    const live = new Map();
    for (const c of this.cars) live.set(c.id, c);
    const cars = [], wisps = [];
    const wl = this.wispMap || new Map(), wm = new Map();
        for (let k = k0; k <= k1; k++) {
      // density is fixed per stretch of traffic space so rows never change underfoot
      const d = this.mode === 'pack' ? 0.8 : this.rowDensity(k);
      const row = trafficRow(this.seed, k, d);
      for (const c of row.cars) {
        let o = live.get(c.id);
        if (!o) {
          if (this.cleared && this.cleared(c.base + shift)) continue;
          o = { ...c, s: c.base + shift, ox: 0, os: 0, hit: false, minGap: 9, passed: c.base + shift < p.s, t: 0, spin: 0, y: 0, vy: 0, vx: 0, vs: 0 };
          if (this.quiet(o.s)) o.skip = true;
        }
        if (o.skip) o.s = c.base + shift;
        cars.push(o);
      }
      for (const w of row.wisps) {
        if (this.taken.has(w.id)) continue;
        const o = wl.get(w.id) || { ...w, s: 0, pull: false };
        if (!o.pull) o.s = w.base + shift;
        wm.set(w.id, o); wisps.push(o);
      }
    }
    if (this.extraCars) { this.extraCars = this.extraCars.filter(c => c.base + shift > p.s - T.trafficBehindM); cars.push(...this.extraCars); }
    if (this.extraWisps) for (const w of this.extraWisps) if (!this.taken.has(w.id) && w.s > p.s - 20) wisps.push(w);
    this.cars = cars; this.wisps = wisps; this.wispMap = wm;

    const hw = T.carHalfWidthM * T.hurtWidthScale, hl = T.carHalfLengthM * T.hurtLengthScale;
    for (const c of cars) {
      if (c.skip) continue;
      const D = CIV[c.kind];
      if (c.hit) {
        c.t += dt; c.x += c.vx * dt; c.os += c.vs * dt; c.vs *= Math.exp(-1.5 * dt); c.vx *= Math.exp(-1.2 * dt);
        c.y += c.vy * dt; c.vy -= 22 * dt; if (c.y < 0) { c.y = 0; c.vy = Math.abs(c.vy) > 3 ? -c.vy * 0.3 : 0; }
        c.rot = (c.rot || 0) + c.spin * dt; if (c.y === 0) c.spin *= Math.exp(-2 * dt);
        c.s = c.base + shift + c.os;
        continue;
      }
            c.s = c.base + shift;
      const ds = c.s - p.s;
      if (Math.abs(ds) > 30 || !p.alive) { if (ds < -10) c.passed = true; continue; }
      const gapX = Math.abs(c.x - p.x) - D.hw - T.carHalfWidthM;
      const along = Math.abs(ds) < D.hl + hl || (c.prevDs !== undefined && c.prevDs > 0 && ds < 0);
      c.prevDs = ds;
      if (p.riftT > 0) continue;
      if (along) {
        if (gapX < c.minGap) c.minGap = gapX;
        const pen = (D.hw + hw) - Math.abs(c.x - p.x);
        if (pen > 0) {
          if (p.vanishT > 0) { if (!c.phased) { c.phased = true; this.phased(c); } }
          else if (this.powered) this.knock(c, 1);
          else if (p.inv > 0 || p.exitT > 0) { /* pass */ }
          else if (F.cornerSlip && pen < T.cornerSlipM && Math.abs(ds) > D.hl * 0.3) {
            const side = p.x < c.x ? -1 : 1;
            if (Math.abs(p.x + side * pen) <= LIMIT) { p.x += side * Math.min(pen + 0.05, 14 * dt + 0.1); if (!c.clipped) { c.clipped = true; this.emit('clip', { x: c.x, s: c.s }); } }
            else this.crash(c, D);
          } else this.crash(c, D);
        }
      }
      if (!c.passed && ds < -D.hl) {
        c.passed = true;
        if (!c.hit && !c.phased && c.minGap < T.nearMissM && p.v - T.trafficMps > T.nearMissMinRelMps && p.inv <= 0) this.nearMiss(c);
      }
    }

    for (const w of wisps) {
      if (!p.alive) break;
      const ds = w.s - p.s, dx = w.x - p.x;
      if (ds > 25 || ds < -6) continue;
      if (F.magnet && Math.abs(dx) < T.wispMagnetM && ds < 16) w.pull = true;
      if (w.pull) {
        w.x = approach(w.x, p.x, T.wispMagnetMps * dt);
        w.s = approach(w.s, p.s, (T.wispMagnetMps + p.v) * dt);
        if (w.s < p.s) w.s = p.s;
      }
      if (Math.abs(w.s - p.s) < 3.5 && Math.abs(w.x - p.x) < T.wispRadiusM) {
        this.taken.add(w.id); w.got = true;
        this.stats.wisps++;
        this.wispRun = this.time - (this.wispAt || -9) < 0.8 ? (this.wispRun || 0) + 1 : 0; this.wispAt = this.time;
        this.addSpirit(w.spirit ? T.wispSpirit * 1.5 : T.wispSpirit);
        if (w.gift) p.charges = Math.min(T.vanishCharges, p.charges + 0.1);
        this.addScore(T.scoreWisp);
        this.emit('wisp', { x: w.x, s: w.s, n: this.wispRun });
      }
    }
    if (this.taken.size > 3000) this.taken = new Set([...this.taken].slice(-1000));
  }
  // Place one extra civilian `ahead` metres in front of the player.
  addCar(ahead, x, kind = 0, tint = 0) {
    const s = this.p.s + ahead;
    const c = { id: 1e7 + this.uid++, kind, lane: laneOf(x), x, base: s - trafficShift(this.clock), s, tint, ox: 0, os: 0, hit: false, minGap: 9, passed: false, t: 0, spin: 0, y: 0, vy: 0, vx: 0, vs: 0 };
    (this.extraCars ||= []).push(c);
    return c;
  }
  rowDensity(k) {
    // Rows are met later than their base; approximate the chapter they belong to.
    const n = chapterAt(k * ROW * 1.45);
    const into = k * ROW * 1.45 - chapterStart(n);
    if (n === this.startChapter && into < 500) return 0.4;
    return Math.round(chapterInfo(n).density * 10) / 10;
  }
  quiet(s) {
    if (this.mode === 'pack') return false;
    if (s < chapterStart(this.startChapter) + 260) return true;
    if (this.fence && s > this.fence.s - 500) return true;
    for (const b of this.blocks) if (b.kind !== 'spikes' && Math.abs(b.s - s) < 60) return true;
    return false;
  }

  nearMiss(c) {
    const close = c.minGap < T.closeCallM;
    this.stats.near++; if (close) this.stats.close++;
    this.addSpirit(close ? 9 : 5);
    this.p.charges = Math.min(T.vanishCharges, this.p.charges + (close ? 0.15 : 0.07));
    this.style(close ? 'close' : 'near', close ? T.scoreClose : T.scoreNear, { x: c.x, s: c.s, side: Math.sign(c.x - this.p.x) });
    this.addDread(close ? T.dreadNear * 1.7 : T.dreadNear);
  }
  phased(o) {
    this.stats.phases++;
    this.addSpirit(5);
    this.style('phase', T.scorePhase, { x: o.x, s: o.s });
    this.addDread(T.dreadPhase);
  }
  crash(c, D) {
    const r = this.hurt(D.hl > 3 ? T.dmgTruck : T.dmgTraffic, D.hl > 3 ? 'Rear-ended a truck' : 'Rear-ended traffic', c);
    if (r === true) this.knock(c, 0.5);
    else if (r === 'pending' && !this.p.pending.car && this.p.pending.src === c) this.p.pending.car = c;
  }
  knock(c, k) {
    if (c.hit) return;
    const side = c.x < this.p.x ? -1 : 1;
    c.hit = true; c.t = 0; c.vx = side * (8 + this.rand() * 6) * k; c.vs = (this.p.v - T.trafficMps) * 0.9 * k + 4;
    c.vy = (5 + this.rand() * 4) * k; c.spin = side * (3 + this.rand() * 4) * k;
    if (k >= 1) { this.style('smash', 100, { x: c.x, s: c.s }); this.emit('smash', { x: c.x, s: c.s, big: CIV[c.kind].hl > 3 }); this.hitStop(T.hitStopLightSec * 0.6); }
  }

  // ------------------------------------------------------------ director
  pressure() {
    let k = 1 + Math.max(0, Math.floor(this.chapter / 5)) * 0.25;
    if (F.adaptive && this.mode === 'solo') k *= 1 - T.adaptiveRange * this.struggle + (this.chapterHits === 0 && this.progress > 0.5 ? 0.1 : 0);
    return k;
  }

  stepDirector(dt) {
    const p = this.p, info = this.info;
    this.struggle = Math.max(0, this.struggle - dt / 40);
    if (this.phase !== 'run' || !p.alive || this.opts.noCops) return;
    const active = this.cops.filter(c => !c.dead && c.state !== 'leave').length;
    const pack = this.mode === 'pack';
    const into = pack ? this.heatMs / 1000 : this.phaseT;
    let max = pack ? (into < 30 ? 1 : 2) : info.maxCops + (this.chapter >= 5 ? 1 : 0);
    if (!pack && p.hp < 35 && F.adaptive) max = Math.max(1, max - 1);
    // a breath at the start and end of each chapter
    const calmZone = !pack && ((this.progress > 0.93 && this.chapter % 5 !== 4) || (this.fence && this.fence.s - p.s < 700));
    this.spawnT -= dt * this.pressure();
    if (this.spawnT <= 0 && active < max && p.riftT <= 0 && !calmZone) {
      const list = pack ? (into < 25 ? ['cruiser'] : into < 60 ? ['cruiser', 'interceptor'] : ['interceptor', 'cruiser', 'heavy']) : info.cops;
      const kind = list[this.copN++ % list.length];
      if (!(kind === 'heavy' && this.cops.some(c => c.kind === 'heavy' && !c.dead))) this.spawnCop(kind);
      this.spawnT = T.copSpawnGapSec * (pack ? 1.3 : 1) * (0.7 + this.rand() * 0.6) * (this.chapter === 0 ? 1.5 : 1);
    }
    if (calmZone) return;

    // roadblocks and spikes
    const blockRate = pack ? 0.7 : info.blocks, spikeRate = pack ? 0.5 : info.spikes;
    const ahead = p.s + T.blockWarnM + 60;
    if (ahead > this.nextBlock) {
      if (blockRate > 0 && !this.nearRift(ahead) && !(this.fence && ahead > this.fence.s - 600)) this.spawnBlock(ahead);
      this.nextBlock = ahead + (blockRate > 0 ? 1300 / blockRate : 800) * (0.8 + this.rand() * 0.5);
    }
    if (ahead > this.nextSpikes) {
      if (spikeRate > 0 && !this.nearRift(ahead) && !this.blocks.some(b => Math.abs(b.s - ahead) < 250) && !(this.fence && ahead > this.fence.s - 600)) this.spawnSpikes(ahead);
      this.nextSpikes = ahead + (spikeRate > 0 ? 1000 / spikeRate : 800) * (0.8 + this.rand() * 0.5);
    }
    const heli = pack ? (into > 50 && into < 85) : info.heli && this.progress > 0.15 && this.progress < 0.85;
    if (heli && !this.heli) { this.heli = { t: 0, x: p.x, s: p.s + 60, lx: p.x, ls: p.s + 20, fire: 3, on: 0 }; this.emit('heli'); }
    if (this.heli) this.heli.leaving = !heli;
  }
  nearRift(s) { return this.rifts.some(r => Math.abs(r.s - s) < 250); }

  clearTraffic(s, span) { for (const c of this.cars) if (!c.hit && Math.abs(c.s + (s - this.p.s) / Math.max(30, this.p.v) * T.trafficMps - s) < span) c.skip = true; }

  spawnBlock(s, full = false) {
    const id = this.uid++;
    const hard = this.chapter >= 3 || (this.mode === 'pack' && this.heatMs > 60000);
    // Early blocks leave two lanes; later ones one. Some are sealed: vanish or nothing.
    const sealed = full || (this.mode === 'solo' && this.chapter >= 1 && this.rand() < 0.22);
    const gap = Math.floor(this.rand() * 4), wide = !hard && this.rand() < 0.7;
    const gap2 = wide ? (gap === 3 ? 2 : gap + 1) : -1;
    for (let l = -1; l <= 4; l++) {
      if (!sealed && (l === gap || l === gap2)) continue;
      const edge = l < 0 || l > 3;
      const x = edge ? (l < 0 ? -1 : 1) * (HALF_ROAD + 1.2) : laneX(l);
      this.blocks.push({ id: this.uid++, group: id, kind: edge ? 'barrier' : (l + id) % 2 ? 'patrol' : 'barrier', s: s + (edge ? 0 : (this.rand() - 0.5) * 2), x,
        hw: edge ? 1.3 : 1.9, hl: edge ? 0.6 : 1.3, hit: false, t: 0, sealed, rot: (this.rand() - 0.5) * 0.7 });
    }
    this.blockMeta = this.blockMeta || [];
    this.blockMeta.push({ id, s, gapX: sealed ? null : laneX(gap) + (wide ? (gap2 - gap) * 2 : 0), sealed, warned: false, done: false });
    this.clearTraffic(s, 90);
    if (sealed) {
      // a sealed wall always comes with the means to pass it
      this.extraWisps = (this.extraWisps || []).filter(w => w.s > this.p.s);
      for (let i = 0; i < 6; i++) this.extraWisps.push({ id: -this.uid++, x: 0, s: s - 200 + i * 14, gift: true });
    }
    return id;
  }
  spawnSpikes(s) {
    const id = this.uid++, l0 = Math.floor(this.rand() * 3), n = this.chapter >= 2 ? 2 : 1;
    for (let i = 0; i < n; i++) this.blocks.push({ id: this.uid++, group: id, kind: 'spikes', s, x: laneX(l0 + i), hw: 1.9, hl: 0.5, hit: false, t: 0 });
    this.emit('spikes', { s, x: laneX(l0) });
  }

  spawnCop(kind, o = {}) {
    const D = COPS[kind], p = this.p;
    const side = p.x > 0 ? -1 : 1;
    const fromAhead = kind === 'heavy' || (kind === 'interceptor' && this.rand() < 0.6) || (kind === 'cruiser' && this.copN % 2 === 0);
    const c = { id: this.uid++, kind, hw: D.hw, hl: D.hl, hp: D.hp, s: p.s + (fromAhead ? 130 : -45), x: clamp(p.x + side * 4, -7, 7),
      v: p.v, vx: 0, state: 'enter', t: 0, side, dead: false, windup: T.copWindupSec, rot: 0, y: 0, vy: 0, spin: 0, flash: 0, seenT: 0, lure: null, move: '', ...o };
    if (kind === 'heavy' && o.x === undefined) c.x = clamp(p.x, -6, 6);
    this.cops.push(c);
    this.emit('cop', { c, ahead: fromAhead });
    return c;
  }

  // ------------------------------------------------------------ police
  attackers() { return this.cops.filter(c => !c.dead && (c.state === 'windup' || c.state === 'strike')).length; }

  stepCops(dt) {
    const p = this.p;
    this.attackT -= dt;
    for (const d of this.decoys) { d.t += dt; d.s += d.v * dt; d.v *= Math.exp(-0.25 * dt); }
    this.decoys = this.decoys.filter(d => d.t < T.decoySec);

    for (const c of this.cops) {
      c.t += dt; c.flash -= dt;
      if (c.dead) {
        c.v = Math.max(0, c.v - 28 * dt); c.s += c.v * dt; c.x += c.vx * dt;
        if (Math.abs(c.x) > EDGE + 1) { c.vx *= -0.4; c.x = clamp(c.x, -EDGE - 1, EDGE + 1); }
        c.y += c.vy * dt; c.vy -= 24 * dt;
        if (c.y < 0) { c.y = 0; c.vy = c.vy < -4 ? -c.vy * 0.35 : 0; if (c.vy) this.emit('thud', { x: c.x, s: c.s }); }
        c.rot += c.spin * dt; c.roll = (c.roll || 0) + (c.y > 0 ? c.rollV * dt : 0);
        if (c.y === 0) { c.spin *= Math.exp(-2.5 * dt); c.vx *= Math.exp(-2 * dt); }
        continue;
      }
      const ds = c.s - p.s;
      let ts = 0, tx = c.x, gain = 1.6, maxRel = T.copApproachMps, steerK = 1, direct = null;
      const flankX = () => { let x = p.x + c.side * T.copFlankM; if (Math.abs(x) > LIMIT) { c.side = -c.side; x = p.x + c.side * T.copFlankM; } return x; };

      if (p.riftT > 0 && c.state !== 'leave') { c.state = 'leave'; c.t = 0; }
      switch (c.state) {
        case 'enter':
          if (c.kind === 'heavy') { ts = 34; tx = p.x; maxRel = 60; if (ds < 40) this.setState(c, 'stalk'); }
          else if (c.kind === 'cruiser' && ds > 20) { ts = 14; tx = flankX(); maxRel = 45; }
          else if (c.kind === 'interceptor' && ds > 20) { ts = 26; tx = p.x; maxRel = 50; c.move = 'check'; if (ds < 30) this.setState(c, 'stalk'); }
          else { ts = c.kind === 'interceptor' ? -22 : -6; tx = c.kind === 'interceptor' ? p.x : flankX(); if (c.kind === 'interceptor') c.move = 'ram'; maxRel = 40; if (Math.abs(ds - ts) < 8) this.setState(c, 'stalk'); }
          if (c.t > 8) this.setState(c, 'stalk');
          break;
        case 'stalk': {
          if (c.kind === 'heavy') { ts = 30; tx = p.x; steerK = 0.45; }
          else if (c.move === 'check') { ts = 24; tx = p.x; }
          else if (c.move === 'ram') { ts = -20; tx = p.x; }
          else { ts = 0.5; tx = flankX(); }
          const ready = c.t > T.copStalkSec / this.pressure() && this.attackT <= 0 && p.alive && this.phase === 'run' &&
            this.attackers() < T.copMaxAttackers + (this.chapter >= 4 ? 1 : 0) && !this.ghost;
          if (ready && Math.abs(ds - ts) < 8) this.windup(c);
          if (c.t > 14) this.setState(c, 'leave');
          break;
        }
        case 'windup':
          if (c.move === 'side') { ts = 0.5; tx = p.x + c.side * (T.copFlankM + 1.0); if (c.t > c.windup * 0.4) tx = c.holdX; else { c.holdX = tx; c.lockX = p.x; } }
          else if (c.move === 'ram') { ts = -24; if (c.t < c.windup * 0.6) c.lockX = p.x + (c.miss ? c.side * 3.5 : 0); tx = c.lockX; }
          else if (c.move === 'check') { ts = 26; if (c.t < c.windup * 0.6) c.lockX = p.x + (c.miss ? c.side * 3.5 : 0); tx = c.lockX; }
          else if (c.move === 'drop') { ts = 34; tx = c.lockX; }
          gain = 3;
          if (c.t >= c.windup) { this.setState(c, 'strike'); c.fromX = c.x; c.lockV = p.v; this.emit('strike', { c }); }
          break;
        case 'strike':
          if (c.move === 'side') {
            const u = Math.min(1, c.t / T.copStrikeSec);
            direct = { x: c.fromX + (c.lockX - c.side * T.ramOvershootM - c.fromX) * (u * u * (3 - 2 * u)), rel: c.miss ? -14 : clamp(c.lockV - p.v, -30, 30) * 1.5 };
            if (c.t > T.copStrikeSec + 0.1) this.endStrike(c);
          } else if (c.move === 'ram') {
            direct = { x: approach(c.x, c.lockX, 6 * dt), rel: T.ramSpeedMps * 0.7 };
            if (ds > 30 || c.t > 1.6) this.endStrike(c);
          } else if (c.move === 'check') {
            direct = { x: c.x, rel: -38 };
            if (ds < -20 || c.t > 1.6) this.endStrike(c);
          } else if (c.move === 'drop') {
            this.dropMines(c); this.endStrike(c);
          }
          break;
        case 'recover':
          ts = c.kind === 'heavy' ? 34 : c.move === 'check' ? -14 : c.move === 'ram' ? 24 : -4;
          tx = c.x; steerK = 0.5; maxRel = 20;
          if (c.t > T.copRecoverSec) {
            if (c.move === 'ram') c.move = 'check'; else if (c.move === 'check') c.move = 'ram';
            c.side = c.x < p.x ? -1 : 1;
            this.setState(c, 'stalk');
          }
          break;
        case 'fooled': {
          const i = this.cops.indexOf(c) % 2 ? 1 : -1;
          ts = 3 + (this.cops.indexOf(c) % 3) * 5; tx = clamp(p.x + i * 3.6, -LIMIT, LIMIT); gain = 2.5;
          if (!p.feintArmed && c.t > 0.2) this.setState(c, 'stalk');
          break;
        }
        case 'lured': {
          const d = c.lure;
          if (!d || d.t >= T.decoySec) { c.lure = null; this.setState(c, 'recover'); break; }
          ts = d.s - p.s - (c.doomed ? 0 : 12); tx = d.x; gain = 3; maxRel = c.doomed ? 45 : 20; steerK = 1.6;
          if (c.doomed && Math.abs(c.s - d.s) < 5 && Math.abs(c.x - d.x) < 3) {
            if (c.kind === 'heavy') { this.damageCop(c, 'decoy'); c.lure = null; if (!c.dead) this.setState(c, 'recover'); }
            else this.wreck(c, 'decoy');
            d.t = Math.max(d.t, T.decoySec - 0.3);
            continue;
          }
          break;
        }
        case 'leave':
          direct = { x: c.x, rel: approach(c.v - p.v, ds > 60 ? 30 : -30, 30 * dt) };
          break;
      }
      if (c.dead) continue;
      if (direct) {
        const nx = clamp(direct.x, -LIMIT - 0.5, LIMIT + 0.5);
        c.vx = (nx - c.x) / dt; c.x = nx;
        c.v = approach(c.v, p.v + direct.rel, (c.state === 'leave' ? 60 : 160) * dt);
      } else {
        // Cops keep up with a cruising car but cannot match a surge for long.
        let rel = clamp((ts - ds) * gain, -maxRel, maxRel);
        let cap = this.cruise() + maxRel + 6;
        if (this.mode === 'pack') cap += 30;
        if (c.state === 'lured' || c.state === 'fooled') cap += 60;
        else if (c.state === 'enter' || c.kind === 'interceptor') cap += 22;
        const wantV = Math.min(cap, Math.max(0, p.v + rel));
        c.v = approach(c.v, wantV, (p.surge && c.state !== 'enter' ? 40 : 80) * dt);
        const wantVx = clamp((clamp(tx, -LIMIT, LIMIT) - c.x) * 3, -T.copSteerMps * steerK, T.copSteerMps * steerK);
        c.vx = approach(c.vx, wantVx, 40 * dt);
        c.x += c.vx * dt;
      }
      c.s += c.v * dt;
      if (this.mode === 'pack' && this.phase === 'count') c.s = p.s + ds;

      // separation from other cops
      for (const o of this.cops) {
        if (o === c || o.dead) continue;
        const ox = c.x - o.x, os = c.s - o.s;
        if (Math.abs(os) < 5 && Math.abs(ox) < 2.4) c.x += (ox >= 0 ? 1 : -1) * 4 * dt;
      }

      // contact with the player
      const nds = c.s - p.s, ndx = c.x - p.x;
      const touch = Math.abs(nds) < c.hl + T.carHalfLengthM * T.hurtLengthScale && Math.abs(ndx) < c.hw + T.carHalfWidthM * T.hurtWidthScale;
      if (touch && p.alive && p.riftT <= 0) {
        if (p.vanishT > 0) { if (!c.phased) { c.phased = true; this.phased(c); } }
        else if (this.powered || p.burst > 8) {
          if (!(c.hitCool > this.time)) { c.hitCool = this.time + 0.8; this.damageCop(c, 'surge'); }
        } else if (c.state === 'strike' && !c.miss) {
          const r = this.hurt(c.kind === 'heavy' ? T.dmgHeavy : T.dmgRam, c.move === 'side' ? `Rammed by a ${COPS[c.kind].name.toLowerCase()}` : c.move === 'ram' ? 'Run down by an interceptor' : 'Brake-checked by an interceptor', c);
          if (r) { c.landed = true; if (r === true || c.move === 'side') { c.state = 'recover'; c.t = 0; } }
        } else if (p.inv <= 0 && p.exitT <= 0) {
          // a shove, not a wound
          const side = ndx > 0 ? -1 : 1;
          if (Math.abs(nds) > c.hl) {
            if (c.kind === 'heavy' && nds > 0) this.hurt(T.dmgHeavy * 0.6, 'Ran into an armored truck', c);
            else { c.s += Math.sign(nds || 1) * 30 * dt; if (nds > 0 && p.v > cruiseFloor(this)) p.v -= 60 * dt; }
          } else { p.kx = side * 5; c.x -= side * 12 * dt; }
          if (!(c.bumpT > this.time)) { c.bumpT = this.time + 0.5; this.emit('bump', { x: c.x, s: c.s }); }
        }
      }
      if (c.dead) continue;

      // cops that blunder into traffic or roadblocks while committed crash
      if ((c.state === 'strike' || (c.state === 'recover' && c.t < 0.4 && !c.landed)) && c.kind !== 'heavy' && !c.miss) {
        for (const o of this.cars) {
          if (o.hit || o.skip) continue;
          const D = CIV[o.kind];
          if (Math.abs(o.s - c.s) < D.hl + c.hl * 0.7 && Math.abs(o.x - c.x) < D.hw + c.hw * 0.6) { this.knock(o, 0.6); this.wreck(c, 'bait'); break; }
        }
        if (!c.dead && c.state === 'strike' && c.move === 'side' && Math.abs(c.x) > LIMIT - 0.2 && !c.landed) this.wreck(c, 'bait');
      } else if (c.state !== 'leave') {
        // otherwise they nudge traffic aside
        for (const o of this.cars) {
          if (o.hit || o.skip) continue;
          if (Math.abs(o.s - c.s) < 6 && Math.abs(o.x - c.x) < 2.2) { if (Math.abs(o.s - p.s) < 120) this.knock(o, 0.4); }
        }
      }
      if (!c.dead) for (const b of this.blocks) {
        if (!b.hit && b.kind !== 'spikes' && Math.abs(b.s - c.s) < 3 && Math.abs(b.x - c.x) < b.hw + c.hw) {
          if (b.kind === 'fence') break;
          this.smashBlock(b);
          if (c.kind !== 'heavy' && (c.state === 'strike' || c.state === 'recover' || c.state === 'lured')) this.wreck(c, 'bait');
          break;
        }
      }
      if (!c.dead && c.state !== 'leave' && p.s - c.s > T.copLoseM) { this.setState(c, 'leave'); this.style('lost', 150); this.emit('lost', { c }); }
    }
    this.cops = this.cops.filter(c => c.dead ? c.t < T.wreckSec + 1.5 : (c.s - p.s > -T.copLoseM - 40 && c.s - p.s < 400 && !(c.state === 'leave' && c.t > 5)));
  }
  setState(c, s) { c.state = s; c.t = 0; }

  windup(c) {
    const p = this.p;
    if (c.kind === 'heavy') c.move = 'drop';
    else if (c.kind === 'cruiser') c.move = 'side';
    c.windup = (c.move === 'ram' ? T.ramWindupSec : c.move === 'check' ? T.checkWindupSec : T.copWindupSec) / Math.min(1.25, this.pressure());
    if (this.chapter === 0 && this.mode === 'solo') c.windup *= 1.3;
    if (!F.telegraph) c.windup = 0.05;
    c.lockX = p.x; c.holdX = c.x; c.landed = false; c.miss = false;
    if (F.firstAttackMisses && this.attacks === 0 && this.mode === 'solo' && c.move !== 'drop') { c.miss = true; c.windup += 0.35; }
    this.attacks++;
    this.attackT = T.copAttackGapSec / this.pressure() * (c.move === 'side' ? 1.3 : 1) * (this.chapter === 0 && this.mode === 'solo' ? 2.2 : 1) + c.windup;
    this.setState(c, 'windup');
    this.emit('windup', { c });
  }
  endStrike(c) {
    if (c.state !== 'strike') return;
    if (!c.landed && c.move !== 'drop' && this.p.alive && !this.p.pending) {
      this.stats.dodges++; this.addSpirit(8);
      this.style('dodge', T.scoreDodge, { x: c.x, s: c.s });
      this.addDread(4);
    }
    this.setState(c, 'recover');
  }
  dropMines(c) {
    const id = this.uid++;
    for (const dx of [-4, 0, 4]) {
      const x = clamp(c.x + dx, -7, 7);
      this.snares.push({ id: this.uid++, group: id, x, s: c.s - 4, t: 0, warn: 1.0, kind: 'mine', done: false, rel: c.s - 4 - this.p.s });
    }
    // leave one gap
    this.snares.splice(this.snares.length - 1 - Math.floor(this.rand() * 3), 1);
    this.emit('mines', { c });
  }

  damageCop(c, how) {
    c.hp -= this.p.possessT > 0 ? 2 : 1; c.flash = T.hitFlashSec;
    if (c.hp <= 0) return this.wreck(c, how);
    c.s += 10; c.v = this.p.v + 10; this.setState(c, 'recover');
    this.p.v *= 0.93;
    this.emit('dent', { c }); this.hitStop(T.hitStopLightSec);
    this.style('dent', 300, { x: c.x, s: c.s });
  }
  wreck(c, how) {
    if (c.dead) return;
    const p = this.p, side = c.x < p.x ? -1 : 1;
    c.dead = true; c.t = 0; c.state = 'dead'; c.how = how;
    const big = how === 'surge' || how === 'blast';
    c.vx = side * (big ? 9 : 5) * (0.7 + this.rand() * 0.6);
    c.vy = big ? 7 + this.rand() * 4 : 2.5;
    c.v = Math.max(c.v, p.v) + (big ? 12 : -4);
    c.spin = side * (4 + this.rand() * 4); c.rollV = side * (big ? 7 : 0);
    this.stats.takedowns++;
    this.heal(how === 'blast' ? 0 : T.takedownHeal); this.addSpirit(how === 'surge' || how === 'blast' ? 4 : 10);
    this.style(how === 'bait' || how === 'decoy' ? 'bait' : 'takedown', c.kind === 'heavy' ? T.scoreHeavy : T.scoreTakedown * COPS[c.kind].score, { x: c.x, s: c.s, how });
    this.addDread(T.dreadTakedown);
    this.emit('takedown', { c, how });
    if (big) this.hitStop(c.kind === 'heavy' ? T.hitStopHeavySec : T.hitStopLightSec);
    if (c.kind === 'heavy') this.slowMo(0.6);
  }
  shockwave(r) {
    for (const c of this.cops) if (!c.dead && Math.abs(c.s - this.p.s) < r) this.wreck(c, 'blast');
    this.emit('shockwave', { r });
  }

  // ------------------------------------------------------------ hazards
  smashBlock(b) {
    if (b.hit) return;
    b.hit = true; b.t = 0;
    b.vx = (b.x < this.p.x ? -1 : 1) * (6 + this.rand() * 8); b.vs = this.p.v * 0.8; b.vy = 6 + this.rand() * 6; b.y = 0; b.spin = (this.rand() - 0.5) * 10;
  }

  stepHazards(dt) {
    const p = this.p, hw = T.carHalfWidthM * T.hurtWidthScale, hl = T.carHalfLengthM * T.hurtLengthScale;
    const prevS = this.prevS ?? p.s; this.prevS = p.s;
    for (const m of this.blockMeta || []) {
      if (!m.warned && m.s - p.s < T.blockWarnM) {
        m.warned = true;
        if (m.sealed && p.charges < 1) p.charges = 1;
        this.emit('blockAhead', { m });
      }
      if (!m.done && p.s > m.s + 4) {
        m.done = true;
        if (!m.hurt && p.alive && p.riftT <= 0) this.style(m.how || 'thread', m.how ? 300 : 250);
      }
    }
    for (const b of this.blocks) {
      if (b.hit) {
        b.t += dt; b.x += b.vx * dt; b.s += b.vs * dt; b.vs *= Math.exp(-1.2 * dt); b.y += b.vy * dt; b.vy -= 22 * dt;
        if (b.y < 0) { b.y = 0; b.vy = 0; b.vx *= Math.exp(-8 * dt); b.spin *= Math.exp(-8 * dt); }
        b.rot += b.spin * dt; continue;
      }
      const crossed = prevS - hl - b.hl <= b.s && p.s + hl + b.hl >= b.s;
      if (!crossed || Math.abs(b.x - p.x) > b.hw + hw || !p.alive || p.riftT > 0) continue;
      const m = this.blockMeta?.find(m => m.id === b.group);
      if (b.kind === 'fence') { this.crossFence(b); continue; }
      if (p.vanishT > 0) { if (!b.phased) { b.phased = true; if (!m || !m.how) this.phased(b); if (m) m.how = 'ghosted'; } continue; }
      if (b.kind === 'spikes') {
        if (this.powered) { b.hit = true; b.vs = 0; b.vx = 0; b.vy = 0; b.y = 0; b.spin = 0; b.rot = 0; continue; }
        this.hurt(T.dmgSpikes, 'Shredded on a spike strip', b);
        continue;
      }
      if (this.powered && !(b.sealed && p.possessT <= 0)) {
        for (const o of this.blocks) if (o.group === b.group && Math.abs(o.x - p.x) < 5) this.smashBlock(o);
        if (m) m.how = 'broke';
        this.stats.takedowns++;
        this.emit('breakthrough', { x: b.x, s: b.s }); this.hitStop(T.hitStopHeavySec); this.addDread(8);
        continue;
      }
      const r = this.hurt(T.dmgBlock, b.sealed ? 'Stopped by a sealed blockade' : 'Slammed into a roadblock', b);
      if (r === true) { this.smashBlock(b); if (m) m.hurt = true; }
      else if (r === 'pending') { this.p.pending.block = b; if (m) m.pendingHit = b; }
    }
    // resolve deferred block hits
    for (const m of this.blockMeta || []) if (m.pendingHit && !p.pending) {
      if (p.vanishT <= 0 && p.hurtT > 0) { this.smashBlock(m.pendingHit); m.hurt = true; }
      m.pendingHit = null;
    }
    if (this.blocks.length && this.blocks.some(b => b.s < p.s - 80 || b.t > 3)) this.blocks = this.blocks.filter(b => (b.s >= p.s - 80 && !(b.t > 3)) || (b === this.fence && !this.endless));
    if (this.blockMeta?.length && this.blockMeta[0].s < p.s - 100) this.blockMeta = this.blockMeta.filter(m => m.s >= p.s - 100);

    // snares ride along with the player's frame so they stay readable at any speed
    for (const z of this.snares) {
      z.t += dt;
      if (z.kind === 'mine') { z.rel -= (z.t < 0.5 ? 0 : 26) * dt; z.s = p.s + z.rel; if (z.rel < 2 && !z.done) this.fireSnare(z); }
      else { z.s = p.s + 3; if (z.t >= z.warn && !z.done) this.fireSnare(z); }
    }
    this.snares = this.snares.filter(z => !z.done || z.t < z.doneT + 0.6);

    for (const r of this.rifts) {
      if (r.used) continue;
      if (!r.warned && r.s - p.s < 420) { r.warned = true; this.emit('riftAhead', { r }); }
      if (prevS <= r.s && p.s >= r.s - 1) {
        r.used = true;
        if (Math.abs(p.x - r.x) < T.riftHalfWidthM + 0.8 && p.alive && this.phase === 'run') this.enterRift(r);
      }
    }
    if (this.rifts.length && this.rifts[0].s < p.s - 50) this.rifts.shift();
  }
  fireSnare(z) {
    const p = this.p;
    z.done = true; z.doneT = z.t;
    const inside = Math.abs(z.x - p.x) < (z.kind === 'mine' ? 1.9 : T.snareRadiusM) + 0.4;
    this.emit('snare', { z, inside });
    if (!inside || !p.alive) { if (z.kind !== 'mine' && p.alive) { this.stats.dodges++; this.style('dodge', T.scoreDodge); } return; }
    if (p.vanishT > 0) { this.phased(z); return; }
    if (p.possessT > 0) return;
    this.hurt(T.dmgSnare, z.kind === 'mine' ? 'Caught by a truck mine' : 'Pinned by the searchlight', z);
  }

  enterRift(r) {
    const p = this.p;
    p.riftT = T.riftSec; p.vanishT = 0; this.stats.rifts++;
    this.style('rift', T.scoreRift);
    this.emit('rift', { r });
    // a weaving ribbon of wisps on the other side
    this.extraWisps = [];
    const ph = this.rand() * 6;
    for (let i = 0; i < 24; i++) this.extraWisps.push({ id: -this.uid++, s: p.s + 60 + i * 18, x: Math.sin(i * 0.35 + ph) * 5.5, spirit: true });
    this.snares = [];
  }
  leaveRift() {
    const p = this.p;
    p.riftT = 0; p.inv = 1.5; p.burst = 30;
    this.extraWisps = [];
    for (const c of this.cars) if (Math.abs(c.s - p.s) < 80) c.skip = true;
    this.blocks = this.blocks.filter(b => b.kind === 'fence' || b.s > p.s + 250);
    this.blockMeta = (this.blockMeta || []).filter(m => m.s > p.s + 250);
    this.heal(10); this.addSpirit(30);
    this.spawnT = 3;
    this.emit('riftExit');
  }

  stepHeli(dt) {
    const h = this.heli, p = this.p;
    if (!h) return;
    h.t += dt;
    h.on = approach(h.on, h.leaving ? 0 : 1, dt * 0.7);
    if (h.leaving && h.on <= 0) { this.heli = null; return; }
    h.s = p.s + 55 + Math.sin(h.t * 0.4) * 10 + (1 - h.on) * 80;
    h.x = approach(h.x, Math.sin(h.t * 0.3) * 8, 6 * dt);
    const tracking = !this.ghost && p.alive;
    if (tracking) h.lx = approach(h.lx, p.x, 5 * dt);
    h.ls = p.s + 6;
    if (h.leaving || h.on < 1 || !tracking || this.phase !== 'run') return;
    h.fire -= dt * this.pressure();
    if (h.fire <= 0) {
      h.fire = T.snareGapSec * (0.8 + this.rand() * 0.5);
      const z = { id: this.uid++, x: clamp(p.x + p.vx * 0.3, -7, 7), s: p.s, t: 0, warn: T.snareWarnSec, kind: 'flare', done: false };
      this.snares.push(z);
      this.emit('snareWarn', { z });
    }
  }

  // ------------------------------------------------------------ flow
  stepFlow(dt) {
    const p = this.p;
    if (this.mode === 'pack') return;
    if (this.phase === 'intro' && this.phaseT >= (this.opts.introSec ?? T.introSec)) { this.phase = 'run'; this.phaseT = 0; this.spawnT = this.chapter === 0 ? 5 : 1.5; this.emit('go'); this.enterChapter(true); }
    if (this.phase === 'run') {
      const n = chapterAt(p.s);
      if (n > this.chapter) {
        this.stats.chapters++;
        const clean = this.chapterHits === 0;
        const pts = this.addScore(T.scoreChapter + (clean ? T.scoreClean : 0), false);
        this.heal(T.chapterHeal);
        this.emit('clear', { chapter: this.chapter, pts, clean });
        this.chapter = n; this.chapterHits = 0; this.copN = 0;
        for (const c of this.cops) if (!c.dead) this.setState(c, 'leave');
        this.spawnT = 6; if (this.heli) this.heli.leaving = true;
        this.nextBlock = Math.max(this.nextBlock, p.s + 900); this.nextSpikes = Math.max(this.nextSpikes, p.s + 700);
        this.planRifts();
        this.enterChapter(false);
      }
      if (this.fence && !this.fence.warned && this.fence.s - p.s < 650) {
        this.dread = Math.min(this.dread, T.dreadMax * 0.8);
        this.fence.warned = true; p.charges = Math.max(p.charges, 1);
        if (p.riftT > 0) this.leaveRift();
        for (const c of this.cops) if (!c.dead) this.setState(c, 'leave');
        this.emit('fenceAhead');
      }
      if (this.fence && !this.fence.done && this.fence.s - p.s < 400) { p.charges = Math.max(p.charges, p.vanishT > 0 ? 0 : 1); if (p.possessT > 0.5) p.possessT = 0.5; for (const c of this.cars) if (c.s > this.fence.s - 300) c.skip = true; }
    }
    if (this.phase === 'busted' && this.phaseT > T.bustedSec && !this.over) { this.over = true; this.emit('over', { won: false }); }
    if (this.phase === 'escape' && this.phaseT > T.escapeSec && !this.over) { this.over = true; this.won = true; this.emit('over', { won: true }); }
  }
  enterChapter(first) {
    if (this.chapter % 5 === 4) {
      const s = chapterStart(this.chapter) + this.info.len - 150;
      this.fence = { id: this.uid++, group: -1, kind: 'fence', s, x: 0, hw: EDGE + 4, hl: 0.8, hit: false, t: 0 };
      this.blocks.push(this.fence);
    } else this.fence = null;
    this.emit('chapter', { chapter: this.chapter, first });
  }
  crossFence(b) {
    const p = this.p;
    if (b.done || p.s < b.s - 3) return;
    b.done = true;
    const ghosted = p.vanishT > 0 || p.exitT > 0;
    // The fence never ends the run: without a vanish the car tears through at a cost.
    if (!ghosted && !this.opts.god) { p.hp = Math.max(1, p.hp - T.dmgFence); this.emit('hurt', { dmg: T.dmgFence, cause: 'Tore through the fence', src: b }); b.torn = true; }
    const pts = this.addScore(ghosted ? T.scoreEscape : T.scoreEscape / 4, false);
    this.stats.chapters++;
    this.emit('escape', { ghosted, pts });
    if (this.endless) { this.fence = null; b.hit = !ghosted; b.vs = b.vx = b.vy = b.y = b.spin = b.rot = 0; p.inv = 2; return; }
    this.phase = 'escape'; this.phaseT = 0; p.vanishT = 0; p.possessT = 0;
    this.slowMo(1.0, true);
  }
  resumeEndless() {
    this.endless = true; this.over = false; this.won = false; this.phase = 'run'; this.phaseT = 0; this.fence = null;
    this.blocks = []; this.p.inv = 2; this.p.hp = T.presenceMax; this.p.surge = false; this.spawnT = 4;
  }

  // ============================================================ pack mode
  startLocalHeat() {
    this.w = L.initial(this.seed);
    this.me = 1;
    this.localNow = 0;
    L.presence(this.w, [{ seatId: 1, online: true }], 0);
    this.w.t0 -= R.countMs - 1500; this.w.end = this.w.t0 + R.heatMs; this.w.next = this.w.end + R.podiumMs;
    this.beginHeat();
  }
  now() { return this.net ? this.net.now() : this.localNow; }
  cmd(op, a, b = 0) {
    if (this.net) this.net.send([op, a, b]);
    L.act(this.w, this.me, [op, a, b], this.now());
  }
  // AI rivals act only on this client's copy of the world.
  botAct(id, op, a) {
    const w = this.w, now = this.now();
    if (op === OP.DREAD) { if (!this.net) L.act(w, id, [op, a, 0], now); return; }
    if (op === OP.COVER && this.net) { this.onNote(NOTE.COVER, id, a); return; }
    const before = w.ln;
    L.act(w, id, [op, a, 0], now);
    if (this.net && w.ln !== before) {
      // Keep bot outcomes out of the hub's numbering.
      const notes = w.log.filter(n => n[0] > before);
      w.log = w.log.filter(n => n[0] <= before); w.ln = before;
      for (const [, kind, who, b] of notes) this.onNote(kind, who, b);
    }
  }
  beginHeat() {
    const w = this.w;
    this.heat = w.h; this.seed = w.seed;
    const ch = L.heatChapter(w.seed);
    const keepBots = [...this.mates.values()].filter(m => !m.bot);
    this.reset(ch);
    this.rand = L.rng(L.hash(w.seed, 5, this.me));
    this.base = chapterStart(ch) + 40;
    this.heatMs = this.now() - w.t0;
    this.clock = Math.max(0, this.heatMs / 1000);
    this.p.s = this.base + L.anchorAt(this.heatMs); this.p.v = R.packMps;
    const slot = Math.max(0, w.seats.indexOf(this.me));
    this.p.x = laneX(slot % 4); this.p.off = -slot * 3;
    this.prevS = this.p.s;
    this.phase = this.heatMs < 0 ? 'count' : 'run'; this.phaseT = 0;
    this.spawnT = 4; this.nextBlock = this.p.s + 1400; this.nextSpikes = this.p.s + 2000;
    this.blockMeta = []; this.extraWisps = []; this.extraCars = null; this.wispMap = new Map();
    this.seenNote = w.ln; this.dreadQ = 0; this.dreadT = 0; this.enfCool = 0; this.coverCool = 0; this.draftT = 0;
    for (const k in this.stats) this.stats[k] = 0;
    this.relics = Array.from({ length: R.relics }, (_, i) => { const r = L.relic(w.seed, i); return { ...r, s: this.base + r.s, got: 0 }; });
    this.mates = new Map(keepBots.map(m => [m.id, m]));
    this.fillBots();
    this.emit('heat', { chapter: ch });
  }
  fillBots() {
    const humans = this.net ? Math.max(this.humans, this.w.seats.filter(s => s > 0).length) : this.humans;
    const want = this.useBots && humans < 2 ? R.fill - 1 : 0;
    const bots = [...this.mates.values()].filter(m => m.bot);
    for (let i = bots.length; i < want; i++) {
      const id = -(i + 1);
      const names = ['Vesper', 'Morrow', 'Lazarus', 'Ondine'];
      this.mates.set(id, { id, bot: true, name: names[i], k: i + 1, off: 6 + i * 9, x: laneX((i + 2) % 4), vx: 0, v: R.packMps, f: 0, score: 0, skill: [0.7, 0.9, 1.1][i % 3] * (0.92 + this.rand() * 0.16), t: this.rand() * 10, cops: [], tx: 0, think: 0 });
      if (!this.w.seats.includes(id)) this.w.seats.push(id);
    }
    if (want === 0 && bots.length) {
      for (const b of bots) this.mates.delete(b.id);
      this.w.seats = this.w.seats.filter(s => s > 0);
      this.w.rows = this.w.rows.filter(r => r.id > 0);
      this.emit('botsLeft');
    }
    for (const b of this.mates.values()) if (b.bot && !this.w.seats.includes(b.id)) this.w.seats.push(b.id);
  }

  // Called by the link with the hub's world (plus our unconfirmed commands).
  adopt(w, me, baseline) {
    const wasLocal = !this.adopted, old = this.w;
    this.adopted = true;
    const same = w.seed === this.seed && (wasLocal || w.h === this.heat);
    const humans = w.seats.length;
    if (same && humans < 2) this.carryBots(old, w, me);
    this.w = w; this.me = me;
    if (!same) {
      const fresh = this.phase === 'podium' && !baseline;
      this.mates.clear(); this.beginHeat();
      if (!fresh) this.emit('joined');
    } else {
      this.heat = w.h;
      if (baseline) this.seenNote = w.ln;
    }
    this.fillBots();
  }
  // AI rivals live only on this client, so fold their outcomes back in.
  carryBots(old, w, me) {
    for (const r of old.rows) if (r.id < 0) { w.rows.push(r); if (!w.seats.includes(r.id)) w.seats.push(r.id); }
    old.rel.forEach((id, i) => { if (id < 0 && !w.rel[i]) w.rel[i] = id; });
    old.enf.forEach((e, i) => {
      if (!e.by.some(id => id < 0)) return;
      const E = w.enf[i], mine = E.max ? E.max - E.hp : 0, bots = (e.botHits || 0);
      E.max = Math.max(e.max, L.enforcerHp(w)); E.hp = Math.max(0, E.max - mine - bots); E.botHits = bots;
      E.by = [...new Set([...E.by, ...e.by])];
      if (!E.dead && E.hp <= 0) E.dead = e.dead || me;
    });
  }
  detach() {
    // carry on locally from the same moment
    const now = this.net ? this.net.now() : this.localNow;
    this.net = null; this.adopted = false; this.localNow = now;
    for (const [id, m] of this.mates) if (!m.bot) this.mates.delete(id);
    this.w.seats = [this.me, ...this.w.seats.filter(s => s < 0)];
    this.w.rows = this.w.rows.filter(r => r.id === this.me || r.id < 0);
    this.fillBots();
  }

  stepHeat(dt) {
    if (!this.net) { this.localNow += dt * 1000; L.tick(this.w, this.localNow); }
    if (this.w.h !== this.heat || this.w.seed !== this.seed) this.beginHeat();
    const now = this.now();
    this.heatMs = now - this.w.t0;
    this.clock = Math.max(0, this.heatMs) / 1000;
    const p = this.p;
    if (this.phase === 'count' && this.heatMs >= 0) { this.phase = 'run'; this.phaseT = 0; this.emit('go'); }
    if (this.phase === 'run' && this.heatMs >= R.heatMs) {
      this.phase = 'podium'; this.phaseT = 0; this.snares = [];
      for (const c of this.cops) if (!c.dead) this.setState(c, 'leave');
      if (!p.alive) this.respawn();
      this.emit('heatEnd');
    }
    this.chapter = chapterAt(p.s);
    if (!this.net) {
      let r = this.w.rows.find(r => r.id === this.me);
      if (!r && this.heatMs >= 0) { L.reduce(this.w, { h: this.w.h, n: 0, q: [], s: 0, k: this.look || 0 }, null, { seatId: this.me, now }); r = this.w.rows.find(r => r.id === this.me); }
      if (r && !this.w.done) { r.s = Math.min(R.maxScore, this.score); r.k = this.look || 0; }
    }
    const mine = this.w.rows.find(r => r.id === this.me);
    this.bonus = mine ? mine.b : 0;
    this.dread = this.w.dread;
    if (this.w.poss > now && p.possessT <= 0 && p.alive && this.phase === 'run' && this.w.poss - now > 500) this.possess((this.w.poss - now) / 1000);
    this.dreadT -= dt;
    if (this.dreadQ >= 1 && this.dreadT <= 0) {
      const n = Math.min(R.maxDread, Math.floor(this.dreadQ));
      this.dreadQ = 0; this.dreadT = 0.5;
      if (this.phase === 'run') this.cmd(OP.DREAD, n);
    }
    for (const [n, kind, a, b] of this.w.log) {
      if (n <= this.seenNote) continue;
      this.seenNote = n;
      this.onNote(kind, a, b);
    }
  }
  nameOf(id) { return id === this.me ? 'You' : this.mates.get(id)?.name || 'A ghost'; }
  onNote(kind, a, b) {
    const mine = a === this.me;
    if (kind === NOTE.RELIC) { if (mine) { this.stats.relics++; this.addSpirit(20); this.heal(8); } this.emit('relic', { who: a, mine, i: b }); }
    else if (kind === NOTE.HIT) { if (this.enforcer) this.enforcer.flash = 0.12; this.emit('enfHit', { who: a, mine }); }
    else if (kind === NOTE.KILL) {
      if (mine) { this.stats.enforcers++; this.stats.takedowns++; }
      else if (a < 0 && this.net && this.w.enf[b]?.by.includes(this.me)) this.addScore(R.enforcerAssist, false, true);
      if (this.enforcer) { this.enforcer.dead = true; this.enforcer.dt = 0; }
      this.emit('enfKill', { who: a, mine, helped: this.w.enf[b]?.by.includes(this.me) });
    } else if (kind === NOTE.COVER) {
      if (mine) this.stats.covers++;
      if (b === this.me) {
        for (const c of this.cops) if (!c.dead && c.state !== 'leave') { this.setState(c, 'leave'); }
        this.snares = []; this.heal(15); this.p.inv = Math.max(this.p.inv, 1.5); this.spawnT = 4;
      }
      this.emit('cover', { who: a, whom: b, mine, saved: b === this.me });
    }
  }
  get threatened() { return this.p.alive && (this.cops.some(c => !c.dead && c.state !== 'leave' && Math.abs(c.s - this.p.s) < 60) || this.p.hp < 40); }
  coverTarget() {
    if (this.coverCool > 0) return null;
    let best = null, bd = 60;
    for (const m of this.mates.values()) {
      const d = Math.abs(m.off - this.p.off);
      if ((m.f & L.FLAG.THREAT) && !(m.f & L.FLAG.DOWN) && d < bd) { bd = d; best = m; }
    }
    return best;
  }
  // Vanishing behind the Enforcer lunges through it.
  lunge() {
    const E = this.enforcer, p = this.p;
    if (E && !E.dead && E.s - p.s > 0 && E.s - p.s < 45 && Math.abs(E.x - p.x) < 5) p.burst = 45;
  }
  tryCover() {
    const best = this.coverTarget();
    if (!best) return;
    this.coverCool = 12;
    if (best.bot) {
      best.f &= ~L.FLAG.THREAT; best.safe = 10;
      if (this.net) { this.addScore(R.coverScore, false, true); this.onNote(NOTE.COVER, this.me, best.id); return; }
    }
    this.cmd(OP.COVER, best.id);
  }
  respawn() {
    const p = this.p;
    Object.assign(p, { alive: true, hp: T.presenceMax, inv: 2.5, down: 0, v: R.packMps, charges: Math.max(1, p.charges), spirit: Math.max(p.spirit, 40) });
    this.emit('respawn');
  }

  stepPack(dt) {
    const p = this.p, w = this.w, anchor = this.base + L.anchorAt(this.heatMs);
    this.coverCool -= dt; this.enfCool -= dt;
    if (!p.alive) { p.down -= dt; if (p.down <= 0) this.respawn(); }

    for (const r of this.relics) {
      r.got = w.rel[r.i] || 0;
      if (r.got || r.tried || !p.alive || this.phase !== 'run') continue;
      if (Math.abs(r.s - p.s) < 5 && Math.abs(r.x - p.x) < 2.8) { r.tried = true; this.cmd(OP.RELIC, r.i); r.got = w.rel[r.i]; }
    }

    // Enforcer
    let ei = -1;
    for (let i = 0; i < R.enforcers; i++) { const e = L.enforcer(w.seed, i); if (this.heatMs >= e.ms && this.heatMs < e.end) ei = i; }
    if (ei >= 0 && (!this.enforcer || this.enforcer.i !== ei) && !w.enf[ei].dead && this.phase === 'run') {
      this.enforcer = { i: ei, x: 0, s: 0, off: 200, hw: 1.5, hl: 4, flash: 0, dead: false, dt: 0, fire: 5 };
      this.addSpirit(30);
      this.emit('enforcer');
    }
    const E = this.enforcer;
    if (E) {
      const st = w.enf[E.i];
      E.max = st.max || L.enforcerHp(w); E.hp = st.max ? st.hp : E.max;
      if (st.dead && !E.dead) { E.dead = true; E.dt = 0; }
      E.flash -= dt;
      if (E.dead) { E.dt += dt; E.s += 30 * dt; if (E.dt > 3) this.enforcer = null; }
      else if (ei !== E.i || this.phase !== 'run') this.enforcer = null;
      else {
        const q = L.enforcerPose(w.seed, E.i, this.heatMs);
        E.x = q.x; E.s = anchor + q.off; E.off = q.off;
        const ds = E.s - p.s, dx = Math.abs(E.x - p.x);
        const striking = this.powered || p.vanishT > 0 || p.burst > 5;
        if (p.alive && Math.abs(ds) < E.hl + (striking ? 4 : 2) && dx < E.hw + (striking ? 1.8 : 0.8)) {
          if (striking && this.enfCool <= 0) {
            this.enfCool = 1.0; this.cmd(OP.HIT, E.i);
            if (this.net && st.botHits && st.dead && !w.log.some(n => n[1] === NOTE.KILL && n[3] === E.i)) { this.addScore(R.enforcerKill, false, true); this.onNote(NOTE.KILL, this.me, E.i); }
            E.flash = 0.12; this.emit('smash', { x: E.x, s: E.s, big: true });
            p.off -= 10; p.burst = 0; p.v = Math.min(p.v, R.packMps + 15);
            this.addSpirit(10);
          } else if (!striking && this.enfCool <= 0) {
            if (this.hurt(10, 'Clipped by the Enforcer', E, true) === true) p.kx = (p.x < E.x ? -1 : 1) * 10;
          }
        }
        E.fire -= dt;
        if (E.fire <= 0 && q.off < 40 && p.alive) {
          E.fire = 3.5 + this.rand() * 1.5;
          if (ds > 12) { const z = { id: this.uid++, x: clamp(E.x, -7, 7), s: E.s, t: 0, warn: 1, kind: 'mine', done: false, rel: ds - 4 }; this.snares.push(z); this.emit('mines', { c: E }); }
        }
      }
    }

    // slipstream
    let draft = false;
    for (const m of this.mates.values()) {
      const d = m.off - p.off;
      if (d > 4 && d < 32 && Math.abs(m.x - p.x) < 1.8 && !(m.f & L.FLAG.DOWN)) { draft = true; break; }
    }
    draft = draft && p.alive && this.phase === 'run';
    this.draftT = draft ? 0.4 : (this.draftT || 0) - dt;
    if (draft) { this.addSpirit(5 * dt); this.addScore(40 * dt, false); }
    if (draft && !p.draft && !(this.draftSaid > this.time)) { this.draftSaid = this.time + 6; this.emit('draft'); }
    p.draft = this.draftT > 0 && p.alive;

    for (const m of this.mates.values()) {
      if (m.bot) this.stepBot(m, dt, anchor);
      m.s = anchor + m.off;
    }
  }

  stepBot(m, dt, anchor) {
    const w = this.w, now = this.now(), run = this.phase === 'run';
    m.t += dt; m.think -= dt; m.safe = (m.safe || 0) - dt;
    if (run) {
      let r = w.rows.find(r => r.id === m.id);
      if (!r) { r = { id: m.id, s: 0, b: 0, k: m.k, j: 0, d: R.dreadSlack, dt: now, ht: 0, ct: 0, kills: 0, cov: 0, rel: 0 }; w.rows.push(r); }
      // rivals keep the race close without ever running away with it
      const gap = clamp((this.total - (m.score || 0)) / 20000, -0.5, 0.5);
      m.acc = (m.acc || 0) + dt * 230 * m.skill * (1 + gap) * (m.f & L.FLAG.SURGE ? 1.8 : 1);
      r.s = Math.floor(m.acc);
      m.score = L.total(r);
    }
    let goal = 8 + Math.sin(m.t * 0.21 + m.id * 2) * 14 + this.p.off * 0.5;
    if (this.enforcer && !this.enforcer.dead && this.enforcer.off < 40) goal = Math.min(goal, 8);
    const E = this.enforcer;
    if (m.think <= 0) {
      m.think = 0.4 + this.rand() * 0.5;
      // pick the clearest lane
      const s = anchor + m.off;
      let best = m.tx, bc = 1e9;
      const rel = this.relics.find(r => !r.got && r.s > s && r.s - s < 160);
      for (let l = 0; l < 4; l++) {
        const x = laneX(l); let cost = Math.abs(x - m.x) * 0.3 + this.rand();
        for (const c of this.cars) if (!c.hit && !c.skip && Math.abs(c.x - x) < 2.5 && c.s - s > -4 && c.s - s < 70) cost += 20;
        if (rel && Math.abs(rel.x - x) < 1 && (rel.i + m.id + 9) % 3 === 0) cost -= 8;
        if (E && !E.dead && Math.abs(E.x - x) < 3) cost -= (m.f & L.FLAG.SURGE) ? 8 : -10;
        if (cost < bc) { bc = cost; best = x; }
      }
      m.tx = best;
      if (run) {
        const q = this.rand();
        if (!(m.f & L.FLAG.SURGE) && q < 0.05 * m.skill + (E && !E.dead ? 0.05 : 0)) { m.f |= L.FLAG.SURGE; m.surgeT = 1.5 + this.rand() * 1.5; }
        else if (q > 0.975 && !(m.f & L.FLAG.VANISH)) { m.f |= L.FLAG.VANISH; m.vanT = 1; this.emit('mateVanish', { m }); if ((this.threatened && this.rand() < 0.35 && this.p.hp < 60)) this.botAct(m.id, OP.COVER, this.me); }
        if (q > 0.5 && q < 0.56) this.botAct(m.id, OP.DREAD, 4);
        if (m.safe <= 0 && q > 0.3 && q < 0.34 && this.heatMs > 8000) m.f |= L.FLAG.THREAT;
        if (q > 0.8 && q < 0.83) m.f &= ~L.FLAG.THREAT;
      }
    }
    if (m.f & L.FLAG.SURGE) {
      m.surgeT -= dt; goal = E && !E.dead && E.off < 40 ? E.off : 40;
      if (E && !E.dead && E.off < 40) m.tx = E.x;
      if (m.surgeT <= 0) m.f &= ~L.FLAG.SURGE;
    }
    if (m.f & L.FLAG.VANISH) { m.vanT -= dt; if (m.vanT <= 0) m.f &= ~L.FLAG.VANISH; }
    if (!run) { goal = 4 - m.id * 5; m.f = 0; }
    else if (Math.abs(m.x - this.p.x) < 3 && Math.abs(goal - this.p.off) < 9 && !(E && !E.dead && m.f & L.FLAG.SURGE)) goal = this.p.off + 12;
    const sp = m.f & L.FLAG.SURGE ? 30 : 8;
    const d = clamp((goal - m.off) * 0.8, -sp, sp);
    m.off = clamp(m.off + d * dt, -R.backM, R.aheadM);
    m.v = R.packMps + d + (m.f & L.FLAG.SURGE ? 30 : 0);
    m.vx = approach(m.vx, clamp((m.tx - m.x) * 2.5, -11, 11), 50 * dt);
    m.x += m.vx * dt;
    m.cops = m.f & L.FLAG.THREAT ? [{ x: m.x + 3 * Math.sign(-m.x || 1), ds: -9, kind: 'cruiser' }] : [];
    if (!run) return;
    const s = anchor + m.off;
    for (const r of this.relics) if (!r.got && Math.abs(r.s - s) < 4 && Math.abs(r.x - m.x) < 2.5) this.botAct(m.id, OP.RELIC, r.i);
    if (E && !E.dead && (m.f & L.FLAG.SURGE) && Math.abs(E.s - s) < 7 && Math.abs(E.x - m.x) < 3) {
      const st = w.enf[E.i], hp0 = st.max ? st.hp : L.enforcerHp(w);
      const late = L.enforcer(w.seed, E.i).end - this.heatMs < 6000;
      if (!(m.hitCool > this.time) && !(this.botHitCool > this.time) && (hp0 > 1 || late)) { m.hitCool = this.time + 5; this.botHitCool = this.time + 2.5; this.botAct(m.id, OP.HIT, E.i); if (st.max && st.hp < hp0) st.botHits = (st.botHits || 0) + 1; m.off -= 8; m.f &= ~L.FLAG.SURGE; }
    }
  }

  standings() {
    if (!this.w) return [];
    const rows = this.w.rows.map(r => ({ id: r.id, name: this.nameOf(r.id), score: r.id === this.me ? Math.max(L.total(r), this.total) : L.total(r), me: r.id === this.me, k: r.k }));
    if (!rows.some(r => r.me)) rows.push({ id: this.me, name: 'You', score: this.total, me: true, k: this.look || 0 });
    for (const m of this.mates.values()) if (!rows.some(r => r.id === m.id)) rows.push({ id: m.id, name: m.name, score: 0, me: false, k: m.k });
    return rows.sort((a, b) => b.score - a.score || (a.me ? -1 : 1));
  }
}
