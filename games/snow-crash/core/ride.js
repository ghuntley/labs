// Driving, Kourier skating, boating and flying along a route.
import { T, FEEL } from './tuning.js';
import { Sim } from './sim.js';
import { Track, SIZE, ROUTES } from './track.js';
import { clamp, approach, damp, rng } from './util.js';

const CRAFT = {
  pizza: { top: 1.08, acc: 1.15, steer: 1.1, verb: 'Flash' }, enforcer: { model: 'cop', verb: 'Siren', paint: 0x1c3a24 },
  taxi: { top: 0.95, verb: 'Horn' }, olds: { top: 0.92, acc: 0.9, armor: 0.6, verb: 'Horn', paint: 0x5a1a1a },
  ngvan: { top: 0.85, acc: 0.9, steer: 0.85, armor: 0.5, plow: true, verb: 'Horn' },
  bike: { top: 1.15, acc: 1.3, steer: 1.2, verb: 'Flash', lean: 1 }, metabike: { top: 1.5, acc: 1.6, steer: 1.3, verb: 'Pulse', lean: 1, paint: 0x30c0ff },
  fido: { top: 1.4, acc: 1.8, steer: 1.3, verb: 'Bark', jump: true, lean: 0.4 },
  kowloon: { top: 0.9, acc: 0.8, steer: 0.8, verb: 'Horn' }, liferaft: { top: 0.6, acc: 1, steer: 0.9, verb: 'Flare' },
  yacht: { top: 1.1, verb: 'Horn' }, zodiac: { top: 1.05, acc: 1.5, steer: 1.3, verb: 'Duck', paint: 0x30343a },
};
const GRAV = 2 * T.jumpHeightM / T.jumpApexS ** 2, JUMPV = 2 * T.jumpHeightM / T.jumpApexS;

export class Ride extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    const p = this.p, m = this.mode;
    this.kind = m; // drive | skate | boat | fly
    let len = p.len || 900;
    this.craft = m === 'skate' ? 'plank' : m === 'fly' ? 'heli' : m === 'boat' ? p.craft || 'zodiac' : p.car || 'pizza';
    const C = this.C = CRAFT[this.craft] || {};
    this.model = C.model || this.craft;
    const base = m === 'boat' ? [T.boatTopMps, T.boatAccelMps2, T.boatSteerMps, T.boatSteerRespS, T.boatBoostMps]
      : m === 'fly' ? [T.flyTopMps, 20, T.flySteerMps, 0.35, 15] : [T.carTopMps, T.carAccelMps2, T.carSteerMps, T.carSteerRespS, T.carBoostMps];
    [this.top, this.acc, this.steer, this.resp, this.boostAdd] = [base[0] * (C.top || 1), base[1] * (C.acc || 1), base[2] * (C.steer || 1), base[3], base[4]];
    if (m === 'skate') { this.top = 30; this.steer = T.skateSteerMps; this.resp = T.skateSteerRespS; }
    // Scale routes so each lasts a sensible time and fits its dialogue.
    const talk = this.lines.reduce((a, l) => a + Math.min(5, 1.4 + l.text.length * 0.035), 0);
    const cruise = m === 'skate' ? (p.traffic === 0 ? T.skateCoastMps : p.jam ? 13 : 21) : this.top;
    let secs = clamp(Math.max(len / 26, talk * 0.7), 26, 70);
    // room for the recorded lines, the same for every player in the scene
    const plain = secs;
    if (o.speech) secs = Math.max(secs, p.room ? Math.min(o.speech + 4, p.room) : Math.min(o.speech + 4, T.voiceRideMaxS, secs * T.voiceRideStretch));
    this.stretch = secs / plain;
    this.span = secs * 0.95;
    this.len = this.quick ? cruise * 5 : o.len || Math.round(cruise * secs);
    const def = ROUTES[this.set] || ROUTES.strip;
    const wide = this.craft === 'kowloon' ? { lanes: 5, w: 12 } : this.craft === 'yacht' ? { lanes: 5, w: 9 } : {};
    this.track = new Track(this.set, this.len, this.seed, { ...wide, ...(o.track || {}) });
    const sz = SIZE[this.craft] || [3, 5, 3];
    this.me = { s: 0, x: this.track.lane(Math.floor(this.track.lanes / 2)), y: m === 'fly' ? 40 : 0, v: m === 'skate' ? 8 : this.top * 0.5, vx: 0, vy: 0, hw: sz[0], hl: sz[1], h: sz[2], air: false, lean: 0 };
    if (m === 'fly') this.me.x = 0;
    this.boost = 0.5; this.boosting = false; this.cd = 0; this.coyote = 0; this.jumpBuf = 0; this.cut = false;
    this.tow = null; this.towCd = 0; this.duck = 0; this.spin = 0; this.airT = 0;
    this.cars = []; this.obs = []; this.picks = []; this.haz = []; this.chasers = []; this.rings = [];
    this.clock = typeof p.clock === 'number' ? p.clock : null;
    // The pizza clock always leaves a fair margin over a clean run.
    if (this.clock !== null) this.rate = (1800 - this.clock) / (this.len / (cruise * 0.6)) * this.D.clock * (1 - this.ease * 0.5);
    this.endless = !!o.endless;
    this.dens = o.dens ?? 1; this.gen(def);
    this.hazT = 4;
    if (p.chase) for (let i = 0; i < Math.min(p.chase, 6); i++) this.chasers.push({ kind: m === 'boat' ? 'speedboat' : this.craft === 'taxi' ? 'taxi' : this.set === 'alcan' ? (i % 2 ? 'pickup' : 'cop') : 'cop', s: -20 - i * 9, x: this.track.lane(i % this.track.lanes), v: this.me.v, st: 'chase', t: 2 + i * 1.7, hw: 1, hl: 2.3, id: i });
    if (p.rival || p.goal === 'jet') {
      const jet = p.goal === 'jet';
      this.rival = { kind: jet ? 'jet' : 'chopper', s: jet ? 120 : 45, x: 0, v: this.top, hp: 100, hw: jet ? 2.5 : 0.9, hl: jet ? 6 : 1.5, cd: 0, tx: 0, t: 0, jet };
      if (this.quick) this.rival.s = 30;
    }
    if (p.poon) this.hanger = { s: -9, x: this.me.x, on: false };
    if (p.air) { this.me.y = 14; this.me.air = true; this.me.v = 22; this.drop = true; }
    if (p.swarm || p.air) this.gunship = { s: 30, x: 0, y: 16, hp: 100 };
  }

  gen(def) {
    const R = rng(this.seed + 7), tr = this.track, p = this.p, m = this.kind, end = this.len - 60;
    if (m === 'fly') {
      let x = 0, y = 40;
      for (let s = 160; s < end; s += 110) { x = clamp(x + R.range(-25, 25), -32, 32); y = clamp(y + R.range(-14, 14), 22, 70); this.rings.push({ s, x, y, hit: false }); }
      return;
    }
    const dens = (p.traffic ?? def.traffic) * (p.jam ? 1.6 : 1) * this.dens;
    this.free = m === 'skate' && (dens === 0 || !def.cars.length);
    const big = this.me.hl > 5 ? 1.8 : 1;
    if (dens > 0 && def.cars.length) {
      const gap = (m === 'skate' ? 30 : 40) / dens * big * (4 / Math.max(3, tr.lanes)) ** 0.5 * (tr.lanes < 4 ? 1.5 : 1);
      let i = 0;
      for (let s = 70; s < end + 200; s += gap * R.range(0.6, 1.4)) {
        const lane = R.int(0, tr.lanes - 1);
        let kind = R.pick(def.cars);
        if (m === 'skate' && p.draft && i % 3 === 0) kind = 'semi';
        if (m === 'skate' && i === 0) kind = this.set === 'compton' ? 'olds' : this.set === 'burbclave' && p.whip ? 'van' : 'sedan';
        const sz = SIZE[kind];
        // each lane keeps one speed so traffic never overlaps itself
        const lv = m === 'boat' ? 5 + lane : p.jam ? 11 + (lane % 2) * 3 : m === 'skate' ? 21 + ((lane * 7) % 3) * 2.5 : 17 + (tr.lanes - lane) * 2.2;
        const car = { id: i, kind, lane, s, x: tr.lane(lane), v: lv, v0: lv, hw: sz[0], hl: sz[1], h: sz[2], tint: R(), passed: false, shift: 0 };
        if (i === 0 && m === 'skate') { car.s = 22; car.lane = tr.laneOf(this.me.x); car.x = this.me.x; car.v = car.v0 = 20; }
        if (this.cars.some(c => c.lane === car.lane && Math.abs(c.s - car.s) < c.hl + car.hl + 10)) continue;
        this.cars.push(car); i++;
      }
      // Traffic ahead moves on before we arrive; pull the field back so density holds.
      if (m !== 'skate') for (const c of this.cars) c.s = 60 + (c.s - 60) * 0.62;
      else for (const c of this.cars) if (c.id) c.s = 60 + (c.s - 60) * 0.5;
      // never wall off the whole road
      const kept = [];
      for (const c of this.cars) {
        if (kept.some(d => d.lane === c.lane && Math.abs(d.s - c.s) < d.hl + c.hl + 8)) continue;
        const row = new Set(kept.filter(d => Math.abs(d.s - c.s) < 22 * big).map(d => d.lane)); row.add(c.lane);
        if (row.size > Math.max(1, tr.lanes - 2)) continue;
        kept.push(c);
      }
      this.cars = kept;
    }
    // obstacles in rhythmic groups, always leaving a lane open
    const spacing = (this.free ? 26 : dens > 0 ? (p.hazards ? 90 : 170) : m === 'boat' ? 60 : this.craft === 'fido' ? 55 : 48) * (this.free ? 1 : Math.sqrt(this.stretch || 1));
    let s = this.quick ? 120 : 130, n = 0;
    while (def.obs.length && s < end) {
      const open = R.int(0, tr.lanes - 1), count = this.free || !dens ? R.int(1, Math.max(1, tr.lanes - 2)) : 1;
      let kind = R.pick(def.obs);
      if (p.hazards && n % 2 === 0) kind = 'wreck';
      if (p.wires && n % 3 === 1) { this.obs.push({ kind: 'wire', s, x: 0, hw: tr.half, hl: 0.2, h: 2, wire: true }); s += spacing; n++; continue; }
      const used = new Set([open]);
      for (let k = 0; k < count; k++) {
        const lane = R.int(0, tr.lanes - 1); if (used.has(lane)) continue; used.add(lane);
        const sz = SIZE[kind];
        if (kind === 'cone') for (let j = 0; j < 3; j++) this.obs.push({ kind, s: s + j * 3, x: tr.lane(lane) + (j - 1) * 0.8, hw: sz[0], hl: sz[1], h: sz[2], soft: 1 });
        else this.obs.push({ kind, s, x: tr.lane(lane) + R.range(-0.5, 0.5), hw: sz[0], hl: sz[1], h: sz[2], soft: sz[3] || 0, rot: R() * 6 });
      }
      if ((m === 'skate' || this.C.jump) && n % 4 === 2) this.obs.push({ kind: 'ramp', s: s - 14, x: tr.lane(open), hw: 1.6, hl: 2.5, h: 1, ramp: true });
      for (let j = 0; j < 4; j++) this.picks.push({ s: s - 6 + j * 5, x: tr.lane(open), y: 1 });
      s += spacing * R.range(0.8, 1.3) * (n % 5 === 4 ? 1.8 : 1); n++;
    }
    for (let s2 = 90; s2 < end; s2 += 120) { const x = tr.lane(R.int(0, tr.lanes - 1)); for (let j = 0; j < 5; j++) this.picks.push({ s: s2 + j * 6, x, y: 1 }); }
    this.picks.sort((a, b) => a.s - b.s);
    // keep obstacles off ramps' landing and out of each other
    if (this.cars.length && m !== 'skate') this.obs = this.obs.filter(o => o.soft || o.wire || p.hazards);
    this.obs = this.obs.filter(o => o.ramp || o.wire || !this.obs.some(r => r.ramp && Math.abs(r.x - o.x) < 2 && o.s > r.s - 5 && o.s < r.s + 30));
  }

  verbs() {
    if (this.kind === 'skate') return [this.free ? 'Push' : this.tow ? 'Release' : 'Poon', 'Jump', this.tow ? 'Reel' : ''];
    if (this.kind === 'fly') return ['Boost', '', ''];
    if (this.rival && !this.rival.jet && this.p.joust) return ['Boost', 'Strike', ''];
    if (this.C.jump) return ['Boost', 'Jump', ''];
    return ['Boost', this.C.verb || 'Horn', ''];
  }

  step(dt, I) {
    const me = this.me, tr = this.track;
    this.cd -= dt; this.towCd -= dt; this.duck -= dt;
    if (this.hurtT > T.regenDelayS) this.heal(T.regenPerS * dt);
    // steering
    const lim = tr.half - me.hw * 0.8;
    const k = this.kind === 'fly' ? 0 : tr.at(me.s).k;
    const ctl = me.air && this.kind === 'skate' ? T.skateAirControl : 1;
    const want = I.x * this.steer * clamp(0.35 + me.v / 15, 0, 1.1);
    const rate = this.steer / (Math.abs(want) > 0.1 ? this.resp : T.carSteerReleaseS * (this.resp / T.carSteerRespS)) * ctl;
    me.vx = approach(me.vx, want, rate * dt);
    me.x += (me.vx - k * me.v * me.v * T.carCurvePush * 0.25) * dt;
    if (Math.abs(me.x) > lim) {
      if (Math.abs(me.vx) > 6 && this.kind !== 'fly') { this.emit('scrape', { side: Math.sign(me.x) }); me.v *= 0.97; }
      me.x = clamp(me.x, -lim, lim); me.vx = 0;
    }
    me.lean = damp(me.lean, me.vx / this.steer, 8, dt);

    if (this.kind === 'skate') this.skate(dt, I); else this.drive(dt, I);
    me.s += me.v * dt;
    this.traffic(dt); this.collide(dt); this.chase(dt, I); this.hazards(dt); this.race(dt, I);

    if (this.hanger) {
      const h = this.hanger;
      if (!h.on && this.progress > 0.45) { h.on = true; this.emit('pooned'); }
      h.s = me.s - 8; h.x = damp(h.x, me.x + Math.sin(this.t * 1.3) * 1.5, 2.5, dt);
    }
    if (this.clock !== null) {
      this.clock += dt * this.rate;
      if (this.clock >= 1800) { this.clock = 1800; if (!this.god) return this.lose('The pizza is thirty minutes old'); }
    }
    if (!this.endless) {
      this.progress = clamp(me.s / this.len, 0, 0.999);
      if (me.s >= this.len) {
        if (this.rival && this.p.joust && this.rival.hp > 0) { this.rival.hp = 0; this.emit('rivalDown'); }
        this.add(500 + Math.round(this.hp) * 5); if (this.clock !== null) this.add((1800 - this.clock) * 2);
        this.win();
      }
    }
  }

  drive(dt, I) {
    const me = this.me, fly = this.kind === 'fly';
    const gas = fly ? 1 : I.y;
    const wasB = this.boosting;
    this.boosting = (I.a || this.surge > 0) && (this.boost > 0.02 || (wasB && this.boost > 0) || this.surge > 0) && (wasB || this.boost > 0.12 || this.surge > 0);
    if (I.pa && !this.boosting) this.emit('deny');
    if (this.boosting && !wasB) this.emit('boost');
    if (this.boosting) { if (this.surge <= 0) this.boost = Math.max(0, this.boost - T.boostDrainPerS * dt); }
    else this.boost = Math.min(1, this.boost + T.boostRegenPerS * dt);
    // Cruise by default; forward pushes to the top, back brakes.
    const top = this.top * (gas > 0.2 || this.boosting || this.auto ? 1 : 0.86) + (this.boosting ? this.boostAdd : 0);
    if (gas < -0.3 && !this.boosting) me.v = Math.max(6, me.v - T.carBrakeMps2 * dt * (this.kind === 'boat' ? 0.5 : 1));
    else if (me.v < top) me.v = Math.min(top, me.v + (this.acc * (1.25 - me.v / top * 0.8) + (this.boosting ? T.carBoostAccelMps2 : 0)) * dt);
    else me.v = Math.max(top, me.v - T.carCoastMps2 * 2 * dt);
    this.braking = gas < -0.3;
    if (fly) {
      me.vy = damp(me.vy, I.y * T.flyClimbMps, 4, dt); me.y = clamp(me.y + me.vy * dt, T.flyMinM, T.flyMaxM);
      for (const r of this.rings) if (!r.done && me.s >= r.s) {
        r.done = true;
        if (Math.hypot(r.x - me.x, r.y - me.y) < T.ringRadiusM * 1.15) { r.hit = true; this.boost = Math.min(1, this.boost + 0.25); this.emit('ring', { n: this.streak(60, 'On course'), r }); this.count('rings'); }
        else { this.combo = 0; this.emit('miss'); }
      }
      return;
    }
    if (this.C.jump) { this.jump(dt, I, 1.5); }
    else if (this.p.joust && this.rival) { if (this.take('b')) this.joust(); }
    else if (this.C.verb === 'Duck') { if (I.b || I.pb) { if (this.duck <= 0) this.emit('duck'); this.duck = 0.5; } this.take('b'); }
    else if (this.take('b')) {
      if (this.cd > 0) this.emit('deny');
      else {
        this.cd = T.flashCooldownS; let n = 0;
        for (const c of this.cars) if (c.s > me.s && c.s - me.s < T.flashRangeM && Math.abs(c.x - me.x) < c.hw + me.hw + 1) { this.yieldCar(c); n++; }
        for (const c of this.chasers) if (c.st !== 'out') { c.s -= 12; c.st = 'chase'; c.t = 2; }
        this.emit('flash', { verb: this.C.verb, n }); if (n) this.add(25 * n, 'Make way');
      }
    }
  }
  yieldCar(c) {
    const tr = this.track, dir = c.lane === 0 ? 1 : c.lane === tr.lanes - 1 ? -1 : c.x >= this.me.x ? 1 : -1;
    c.lane += dir; c.tx = tr.lane(c.lane);
  }

  jump(dt, I, mul = 1) {
    const me = this.me;
    if (I.pb) { this.jumpBuf = T.jumpBufferMs / 1000; this.take('b'); } else this.jumpBuf -= dt;
    if (!me.air) this.coyote = FEEL.coyote ? T.coyoteMs / 1000 : 0; else this.coyote -= dt;
    if (this.jumpBuf > 0 && (!me.air || this.coyote > 0)) {
      me.vy = JUMPV * Math.sqrt(mul); me.air = true; this.coyote = 0; this.jumpBuf = 0; this.cut = false; this.airT = 0; this.jumped = true;
      this.emit('jump');
    }
    if (me.air) {
      this.airT += dt;
      if (this.jumped && !I.b && !this.cut && me.vy > 0 && this.airT > 0.08) { me.vy *= T.jumpCut; this.cut = true; }
      let g = GRAV;
      if (me.vy < 0) g *= T.fallGravityMul; else if (I.b && me.vy < JUMPV * 0.15) g *= T.hangGravityMul;
      if (this.drop) g = 9;
      me.vy = Math.max(-30, me.vy - g * dt); me.y += me.vy * dt;
      if (me.y <= 0) {
        const hard = -me.vy; me.y = 0; me.vy = 0; me.air = false; this.jumped = false;
        this.emit('land', { hard, air: this.airT });
        if (this.drop) { this.drop = false; this.emit('bounce'); }
        else if (this.airT > 0.75) { this.emit('trick', { n: this.streak(T.trickPoints, 'Big air') }); this.count('tricks'); }
      }
    }
  }

  // Best vehicle to latch onto.
  poonTarget() {
    const me = this.me; let best = null, bs = 1e9;
    if (this.gunship && this.gunship.hp > 0 && this.p.air) return this.gunship;
    for (const c of this.cars) {
      const d = c.s - c.hl - me.s, dx = Math.abs(c.x - me.x);
      if (d < 2 || d > T.poonRangeM || dx > T.poonConeM) continue;
      const sc = d + dx * 4; if (sc < bs) { bs = sc; best = c; }
    }
    return best;
  }

  skate(dt, I) {
    const me = this.me;
    this.jump(dt, I);
    this.target = this.tow ? null : this.poonTarget();
    if (this.take('a')) {
      if (this.tow) this.release(true);
      else if (this.target && this.towCd <= 0) {
        this.tow = this.target; this.rope = clamp(this.tow.s - (this.tow.hl || 0) - me.s, T.poonReelM, T.poonMaxM);
        this.emit('poon', { car: this.tow }); this.count('poons'); if (!this.tow.used) { this.tow.used = true; this.streak(40, 'Pooned'); }
      } else if (this.free || !this.cars.length) { if (!me.air) { me.v = Math.min(Math.max(me.v, T.skateCoastMps + 3), me.v + 2.5); this.emit('push'); this.pushT = 0.5; } }
      else { this.emit('deny'); if (!me.air) { me.v = Math.max(me.v, Math.min(T.skatePushMps + 2, me.v + 2)); this.pushT = 0.5; } }
    }
    this.pushT = (this.pushT || 0) - dt;
    this.reeling = false; this.drafting = false;
    if (this.tow) {
      const c = this.tow, cv = c === this.gunship ? 26 : c.v;
      if (I.c && this.rope > T.poonReelM) { this.rope = Math.max(T.poonReelM, this.rope - 9 * dt); this.reeling = true; }
      const d = c.s - (c.hl || 0) - me.s;
      const want = cv + clamp((d - this.rope) * 2.5, -4, 14);
      me.v = approach(me.v, want, (want > me.v ? T.poonPullMps2 : 8) * dt);
      if (c !== this.gunship) me.x += clamp(c.x - me.x, -1, 1) * (Math.abs(c.x - me.x) > 4 ? 5 : 0.6) * dt;
      else { c.hp -= dt * (this.quick ? 40 : 6); if ((this.gsT = (this.gsT || 0) - dt) < 0) { this.gsT = 2; this.add(100, 'Hauling down'); } }
      if (I.y < -0.5) this.release(false);
      // the whip: the driver tries to shake you
      if (this.p.whip && c !== this.gunship) {
        this.whipT = (this.whipT ?? 5) - dt;
        if (this.whipT < 1 && !this.whipWarn) { this.whipWarn = true; this.emit('warn', { text: 'Handbrake! Let go or reel in' }); }
        if (this.whipT <= 0) { this.whipT = 7; this.whipWarn = false; if (this.reeling || I.c) { this.release(true); me.v += 5; this.add(200, 'Slingshot'); } else { this.release(false); me.v *= 0.6; this.hurt(8, 'Whipped into a hydrant'); } }
      }
    } else {
      this.whipWarn = false; if (this.whipT < 2) this.whipT = 4;
      let cruise = this.free ? T.skateCoastMps : I.y < -0.3 ? 4 : T.skatePushMps;
      if (this.free && I.y > 0.3) cruise += 3;
      for (const c of this.cars) { const d = c.s - c.hl - me.s; if (d > 0 && d < T.draftRangeM && Math.abs(c.x - me.x) < c.hw + 0.3 && (c.hl > 3 || this.p.draft)) { this.drafting = true; cruise = Math.max(cruise, c.v + 3); } }
      if (this.drafting && !this.wasDraft) { this.emit('draft'); this.add(75, 'Hoover draft'); }
      this.wasDraft = this.drafting;
      if (this.surge > 0) cruise = Math.max(cruise, 30);
      if (I.y < -0.3 && !me.air) me.v = Math.max(3, me.v - 14 * dt);
      else if (me.v < cruise) me.v = Math.min(cruise, me.v + T.skatePushAccelMps2 * (this.drafting || this.surge > 0 ? 2 : 1) * dt);
      else if (!me.air) me.v -= ((me.v - cruise) / T.skateOverspeedDecayS * 0.35 + T.skateDragMps2 * 0.5) * dt;
    }
    this.boosting = me.v > 27 || this.reeling;
    if (this.gunship) { const g = this.gunship; g.s = me.s + 16; g.x = damp(g.x, Math.sin(this.t * 0.4) * 4, 1, dt); g.y = 8 + Math.max(0, g.hp) * 0.08; if (g.hp <= 0 && this.tow === g) { this.release(true); this.emit('grounded'); this.add(1000, 'Gunship grounded'); } }
  }
  release(fling) {
    if (!this.tow) return;
    if (fling) { const gain = T.poonBoostMps * (1.2 - this.rope / T.poonMaxM); this.me.v += gain; this.emit('fling', { gain }); if (gain > 7 && this.t - (this.flingT ?? -9) > 4) { this.flingT = this.t; this.streak(60, 'Slingshot'); } }
    else this.emit('unpoon');
    this.tow = null; this.towCd = T.poonCooldownS;
  }

  traffic(dt) {
    const me = this.me;
    for (const c of this.cars) {
      if (c.s < me.s - 80) continue;
      c.s += c.v * dt;
      if (c.tx !== undefined) { c.x = approach(c.x, c.tx, 4 * dt); if (c.x === c.tx) c.tx = undefined; }
      // keep station behind a slower car in the same lane
      if (this.kind === 'skate' && c.id === 0 && !this.stats.poons && c.s - me.s > 25) c.v = Math.max(8, me.v - 2); else if (c.v !== c.v0 && !c.hit) c.v = approach(c.v, c.v0, 4 * dt);
    }
    // simple car following, a few times a second
    if ((this.cfT = (this.cfT || 0) - dt) <= 0) {
      this.cfT = 0.25;
      const near = this.cars.filter(c => c.s > me.s - 60 && c.s < me.s + 300).sort((a, b) => a.s - b.s);
      for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
        const a = near[i], b = near[j]; if (b.s - a.s > 30) break;
        if (Math.abs(a.x - b.x) < 2 && b.s - a.s < a.hl + b.hl + 6) { a.v = Math.min(a.v, b.v * 0.95); a.s = Math.min(a.s, b.s - a.hl - b.hl - 1); }
      }
      // skaters always get another ride
      if (this.kind === 'skate' && !this.free && !this.tow && !this.gunship && !near.some(c => c.s > me.s && c.s < me.s + 60) && me.s < this.len - 100) {
        const lane = this.track.laneOf(me.x), kind = this.track.def.cars[0], sz = SIZE[kind];
        this.cars.push({ id: 9999, kind, lane, s: me.s - 40, x: this.track.lane(lane === 0 ? 1 : lane - 1) , v: me.v + 14, v0: 22, hw: sz[0], hl: sz[1], h: sz[2], tint: this.R(), rescue: true });
        this.cars[this.cars.length - 1].lane = this.track.laneOf(this.cars[this.cars.length - 1].x);
      }
    }
  }

  collide(dt) {
    const me = this.me, sk = this.kind === 'skate';
    if (this.kind === 'fly') return;
    const hw = me.hw * T.hurtboxScale;
    for (const c of this.cars) {
      const ds = c.s - me.s; if (ds > 30 || ds < -30) continue;
      const gap = Math.abs(c.x - me.x) - c.hw - hw, along = Math.abs(ds) < c.hl + me.hl * 0.8;
      if (along && gap < 0 && me.y < c.h) {
        const side = Math.sign(me.x - c.x) || 1;
        if (ds > c.hl * 0.6 && me.v > c.v) { // rear-ended
          if (this.C.plow) { c.tx = c.x + -side * 6; c.v = me.v; c.hit = true; this.smash(c, 0.9); }
          else {
            me.s = c.s - c.hl - me.hl * 0.8; const impact = me.v - c.v;
            me.v = Math.max(4, Math.min(c.v * 0.95, me.v * (sk ? 0.6 : T.crashKeepFrac + 0.25)));
            if (impact > 6) this.crash(c, impact);
            // both vehicles shove apart so nobody stays pinned
            me.vx = side * 5; if (Math.abs(c.x - me.x) > 0.3 || impact <= 6) me.x += side * 0.4;
            if (!sk && this.track.lanes > 1 && c.tx === undefined) { const dir = c.lane === 0 ? 1 : c.lane === this.track.lanes - 1 ? -1 : -side; if (Math.sign(this.track.lane(c.lane + dir) - me.x) !== side || Math.abs(me.x) < 1) { c.lane += dir; c.tx = this.track.lane(c.lane); } }
          }
        } else { me.x = c.x + side * (c.hw + hw + 0.05); me.vx = side * 4; me.v *= 0.96; if (this.hurt(T.scrapeDamage * (this.C.armor || 1), 'Sideswiped')) this.emit('scrape', { side: -side }); }
        c.passed = true;
      } else if (along) c.close = Math.min(c.close ?? 9, gap);
      if (!c.passed && ds < -c.hl) {
        c.passed = true;
        if (c.close !== undefined && c.close < T.nearMissGapM && me.v > 18) {
          this.boost = Math.min(1, this.boost + T.boostPerNearMiss); this.count('near');
          this.emit('near', { n: this.streak(100, 'Near miss'), side: Math.sign(c.x - me.x) });
        }
      }
    }
    for (const o of this.obs) {
      if (o.gone) continue; const ds = o.s - me.s; if (ds > 12 || ds < -12) continue;
      if (Math.abs(ds) > o.hl + me.hl * 0.7 || Math.abs(o.x - me.x) > o.hw + hw) continue;
      if (o.ramp) { if (!me.air || me.y < 1.2) { me.vy = JUMPV * 1.35; me.air = true; me.y = Math.max(me.y, 0.3); this.airT = 0; this.jumped = false; o.gone = 2; this.release(false); this.emit('ramp'); } continue; }
      if (o.wire) { o.gone = 1; if (this.duck > 0) { this.streak(150, 'Ducked the wire'); this.emit('trick', {}); } else { me.v *= 0.6; this.hurt(T.crashDamage, 'Caught by a piano wire'); this.emit('crash', { k: 0.7 }); } continue; }
      if (me.y > o.h * 0.8) { if (!o.cleared) { o.cleared = true; this.streak(60, 'Cleared'); } continue; }
      if (o.soft || this.C.plow || (this.surge > 0)) { o.gone = 1; this.smash(o, o.soft ? 0.98 : 0.93); continue; }
      o.gone = this.kind === 'boat' ? 0 : 1; o.hitOnce = true;
      if (this.kind === 'boat') { me.x += (Math.sign(me.x - o.x) || 1) * 1.5; o.gone = 3; }
      this.crash(o, me.v * 0.6); me.v *= sk ? 0.55 : T.crashKeepFrac + 0.15;
      if (this.tow) this.release(false);
    }
    const pr = (me.hw + 0.8) * T.pickupScale * 0.75;
    for (const k of this.picks) {
      if (k.got) continue; const ds = k.s - me.s; if (ds > 6) break; if (ds < -4) continue;
      if (Math.abs(k.x - me.x) < pr) { k.got = true; this.boost = Math.min(1, this.boost + T.boostPerPickup * 0.4); this.chain = this.t - (this.pickT || -9) < 1 ? (this.chain || 0) + 1 : 0; this.pickT = this.t; this.add(20); this.count('intel'); this.emit('pick', { k, n: this.chain }); }
    }
  }
  smash(o, keep) { this.me.v *= keep; this.add(40); this.count('smash'); this.emit('smash', { o }); }
  crash(o, impact) {
    const k = clamp(impact / 25, 0.3, 1.2);
    if (this.hurt(T.crashDamage * k * (this.C.armor || 1), this.kind === 'skate' ? 'Wiped out' : this.kind === 'boat' ? 'Hulled' : this.craft === 'fido' ? 'Overheated' : 'Wrecked')) { this.emit('crash', { k, o }); this.freeze(40); }
  }

  chase(dt) {
    const me = this.me; let active = this.chasers.some(c => c.st === 'warn' || c.st === 'ram');
    for (const c of this.chasers) {
      if (c.st === 'out') { c.v = Math.max(0, c.v - 15 * dt); c.s += c.v * dt; c.spin = (c.spin || 0) + dt * 3; continue; }
      c.t -= dt;
      const slot = me.s - T.chaserGapM - c.id * 7 - me.hl;
      if (c.st === 'chase') {
        c.v = damp(c.v, me.v + clamp((slot - c.s) * 0.8, -10, 18), 2, dt);
        c.x = damp(c.x, clamp(me.x + ((c.id % 3) - 1) * 3, -this.track.half + 1, this.track.half - 1), 1.5, dt);
        if (c.t <= 0 && !active && Math.abs(c.s - slot) < 15) { c.st = 'warn'; c.t = this.tele(T.chaserWarnS) + 0.6; active = true; c.side = me.x > 0 ? -1 : 1; this.emit('warn', { text: 'Incoming from behind', side: c.side }); }
      } else if (c.st === 'warn') { // pull alongside
        c.v = me.v + clamp((me.s - c.s) * 2, -10, 25);
        c.x = damp(c.x, me.x + c.side * (me.hw + c.hw + 2.2), 4, dt);
        if (c.t <= 0) { c.st = 'ram'; c.t = 0.7; c.dir = -c.side; }
      } else if (c.st === 'ram') {
        c.v = me.v; c.x += c.dir * 9 * dt;
        if (Math.abs(c.x - me.x) < c.hw + me.hw * 0.8 && Math.abs(c.s - me.s) < c.hl + me.hl) {
          if (this.boosting || this.C.plow) this.wreck(c, 'Shunted');
          else { this.hurt(T.chaserDamage * (this.C.armor || 1), 'Run off the road'); me.vx = c.dir * 8; me.v *= 0.9; this.emit('crash', { k: 0.6 }); c.st = 'chase'; c.t = T.chaserRamS * 2; }
        } else if (c.t <= 0 || Math.abs(c.x) > this.track.half - 0.5) this.wreck(c, 'Dodged');
      }
      c.s += c.v * dt;
      if (this.boosting && c.st === 'chase' && me.s - c.s > 20) { c.lag = (c.lag || 0) + dt; c.v -= 10 * dt; if (c.lag > 5 + c.id) this.wreck(c, 'Shook them off'); }
    }
  }
  wreck(c, label) { c.st = 'out'; this.add(250, label); this.count('wrecked'); this.boost = Math.min(1, this.boost + 0.3); this.emit('wreck', { c }); }

  hazards(dt) {
    const p = this.p, me = this.me;
    if (!(p.fire || p.shells || p.raid)) return;
    if ((this.hazT -= dt) <= 0 && me.s < this.len - 80) {
      const warn = this.tele(T.hazardWarnS) * (p.shells ? 1.2 : 1);
      this.hazT = (p.shells ? 1.7 : 1.6) * this.R.range(0.7, 1.3) * (1 + this.ease);
      const r = T.hazardRadiusM * (p.shells ? 1.6 : 1) + me.hw * 0.5;
      const h = { s: me.s + me.v * warn, x: clamp(me.x + me.vx * 0.3 + this.R.range(-1.5, 1.5), -this.track.half, this.track.half), t: warn, T: warn, r, kind: p.shells ? 'shell' : 'fire' };
      if (FEEL.firstMiss && !this.hazN) h.x = clamp(me.x + (me.x > 0 ? -1 : 1) * (r + 3), -this.track.half - 3, this.track.half + 3);
      this.hazN = (this.hazN || 0) + 1; this.haz.push(h); this.emit('incoming', { h });
    }
    for (const h of this.haz) {
      h.t -= dt;
      if (h.t <= 0 && !h.done) {
        h.done = true; this.emit('impact', { h });
        if (Math.abs(h.s - me.s) < h.r + me.hl + 3 && Math.abs(h.x - me.x) < h.r) { if (this.hurt(T.hazardDamage * (this.C.armor || 1), h.kind === 'shell' ? 'Sunk by shellfire' : 'Shot to pieces')) this.emit('crash', { k: 0.6 }); }
      }
    }
    this.haz = this.haz.filter(h => h.t > -1);
  }

  race(dt) {
    const r = this.rival, me = this.me; if (!r) return;
    r.cd -= dt; r.t -= dt;
    if (r.hp <= 0) { r.v = Math.max(0, r.v - 20 * dt); r.s += r.v * dt; r.spin = (r.spin || 0) + dt * 4; return; }
    const gap = r.s - me.s, left = 1 - me.s / this.len;
    // stay in reach; ease off near the end so the catch always happens
    let want = this.top * 0.97;
    const lead = r.jet ? (left > 0.3 ? 40 + 60 * left : -10) : this.p.joust ? (Math.sin(this.t * 0.5) > -0.2 || left < 0.3 ? 0 : 30) : 25;
    if (FEEL.rubberBand || r.jet || this.p.joust) want = (this.p.joust || r.jet ? Math.max(me.v, this.top * 0.8) : want) + clamp((lead - gap) * 0.8, -this.top * 0.3, this.top * (this.p.joust || r.jet ? 0.3 : T.rivalBandFrac * 2));
    if (left < 0.25 && (this.p.joust || r.jet)) want = Math.min(want, me.v - 4 + clamp(gap, -5, 5));
    if (r.flee > 0) { r.flee -= dt; want = me.v + 12; }
    r.v = damp(r.v, Math.max(10, want), 1.5, dt); r.s += r.v * dt;
    if (r.t <= 0) { r.t = 2.5; r.tx = this.R.range(-this.track.half * 0.6, this.track.half * 0.6); }
    if (this.p.joust && Math.abs(gap) < 15) r.tx = damp(r.tx, me.x + (r.x < me.x ? -2.5 : 2.5), 1.5, dt);
    r.x = damp(r.x, r.tx, 0.8, dt);
    if (r.jet && (left < 0.32 || this.quick) && Math.abs(gap) < 12 && Math.abs(r.x - me.x) < 6) { r.hp = 0; this.add(1500, 'Got it'); this.emit('rivalDown'); this.win(); }
    if (!r.jet && !this.p.joust && gap < 15 && !r.caught) { r.caught = true; this.add(300, 'On his tail'); }
  }
  joust() {
    const r = this.rival, me = this.me; if (r.cd > 0 || r.hp <= 0) return;
    r.cd = T.joustCooldownS; this.emit('swing');
    if (Math.abs(r.s - me.s) < 7 && Math.abs(r.x - me.x) < T.joustReachM + 1.5) {
      r.hp -= T.joustDamage * (this.quick ? 4 : 1) / this.D.hp; r.flee = 7; this.freeze(T.hitStopHeavyMs);
      // Raven stays up until the story has been told
      if (this.narr?.telling && me.s < this.len * 0.95) r.hp = Math.max(r.hp, Math.max(5, 100 * (1 - this.narr.i / this.narr.limit) - 15));
      this.add(300, 'Clean cut'); this.emit('clash', { r });
      if (r.hp <= 0) { r.hp = 0; this.emit('rivalDown'); this.add(1000); this.win(); }
    }
  }

  idle(dt) {
    const me = this.me;
    if (this.state === 'lost' || this.p.goal === 'pool' || this.kind !== 'fly') me.v = Math.max(0, me.v - (this.state === 'lost' ? 25 : 12) * dt);
    me.s += me.v * dt; me.vx = damp(me.vx, 0, 5, dt); me.lean = damp(me.lean, 0, 5, dt); this.boosting = false;
    if (me.air && this.kind !== 'fly') { me.vy -= 20 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (!me.y) me.air = false; }
    for (const c of this.cars) c.s += c.v * dt;
    if (this.tow) this.tow = null;
  }

  hud() {
    const me = this.me, meters = [{ id: 'hp', label: this.kind === 'skate' || this.craft === 'fido' ? (this.craft === 'fido' ? 'Coolant' : 'Nerve') : 'Hull', v: this.hp / 100 }];
    if (this.kind !== 'skate') meters.push({ id: 'boost', label: this.craft === 'fido' ? 'Overdrive' : 'Boost', v: this.boost });
    if (this.rival && this.p.joust) meters.push({ id: 'foe', label: 'Raven', v: this.rival.hp / 100 });
    if (this.gunship) meters.push({ id: 'foe', label: 'Gunship altitude', v: Math.max(0, this.gunship.hp) / 100 });
    let info = `${Math.round(me.v * (this.craft === 'metabike' ? 600 : this.craft === 'fido' ? 11 : 2.237)).toLocaleString('en-US')} mph`;
    let prompt = '';
    if (this.kind === 'skate') {
      if (this.whipWarn) prompt = 'warn:He’s braking! Reel in or let go';
      else if (!this.tow && this.target) prompt = 'a:Poon';
      else if (this.drafting) prompt = 'Drafting';
    }
    if (this.rival) { const g = Math.round(this.rival.s - me.s); info += ` · ${this.rival.jet ? 'Jet' : 'Raven'} ${Math.max(0, g)} m`; if (this.p.joust && Math.abs(g) < 6) prompt = 'b:Strike!'; }
    if (this.obs.some(o => o.wire && !o.gone && o.s - me.s > 0 && o.s - me.s < 45)) prompt = 'b:Duck under the wire!';
    const left = this.chasers.filter(c => c.st !== 'out').length; if (left) info += ` · ${left} chasing`;
    return { meters, info, prompt, clock: this.clock };
  }
  pose() { const m = this.me; return [m.s, m.x, m.y, m.lean, m.v]; }
}
