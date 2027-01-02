// Moving along a course: on foot, on horseback, in the tumbler, down the shaft,
// up a castle wall and through the sky on gravBoots.
import { T, FEEL, SURFACES } from './tuning.js';
import { clamp, damp } from './util.js';
import { mountOf, troop } from './cast.js';

export const ROAD = new Set(['run', 'foot', 'ride', 'drive', 'drop', 'climb', 'fly']);
export const CROSSING = { title: 'The shared siege', set: 'siege', mood: 'golden', music: 'war', cast: [], steps: [
  { t: 'play', k: 'run', by: 'ride', course: 'coop', coop: 1, goal: 'Charge the walls of Jupiter together', barks: [] },
  { t: 'play', k: 'fight', foe: 'jupiter', n: 4, waves: 3, boss: 'novas', hp: 240, allies: 'sevro,mustang', arm: 'blade', coop: 1, goal: 'Break the garrison together', barks: [] },
] };
export const courseOf = s => s.course;

export function paceOf(s) {
  const by = s.by || 'foot';
  if (by === 'ride') return s.fall ? T.ponyMps : T.rideMps;
  if (by === 'foot') return s.chase || s.race ? T.chaseFootMps : T.footMps;
  return T[by + 'Mps'];
}
// Courses are cut to a length that fits their pace and leaves time for what is said on the way.
export function courseLen(s, quick = 1) {
  if (s.coop) return Math.round(T.coopLenM / (quick > 1 ? 3 : 1));
  const want = clamp((s.len || 200) / T.runLenPerS, T.runMinS, T.runMaxS);
  const sec = Math.max(want, Math.min(T.runMaxS, (s.barks?.length || 0) * T.runPerBarkS));
  return Math.max(s.by === 'climb' ? 30 : 60, Math.round(sec * paceOf(s) / quick));
}

const WHY = { foot: 'Too many falls', ride: 'Thrown from the saddle', drive: 'The tumbler could go no further', drop: 'The fall was too hard', climb: 'Your grip gave out', fly: 'Struck from the sky' };
const HAZARD = { rock: 'Buried by falling rock', arrow: 'Caught in the arrow storm', bolt: 'Struck by lightning' };
const CAUGHT = { rider: 'The cavalry ran you down', mars: "Titus's men caught you", bear: 'The bloodback caught you' };

export class Journey {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = s.by || 'foot'; this.L = g.L; this.K = g.L.course; this.C = this.K.C;
    this.pace = paceOf(s); this.t = 0; this.r = g.r;
    this.flat = this.K.axis === 'ground'; this.jumps = this.k === 'foot' || this.k === 'ride';
    const H = this.k === 'ride' ? T.rideJumpM : T.jumpM, U = this.k === 'ride' ? T.rideJumpUpS : T.jumpUpS;
    this.grav = 2 * H / (U * U); this.lift = 2 * H / U;
    this.hp = 100; this.str = T.stamina;
    this.d = 0; this.off = 0; this.up = 0; this.h = 0; this.v = 0; this.side = 0; this.rise = 0; this.steer = 0;
    this.beat = 0; this.beatN = 0; this.heaved = -1; this.chain = 0; this.surge = 0; this.inv = 0; this.cd = 0; this.buf = 0;
    this.cp = 0; this.started = false; this.surf = 'firm'; this.hits = 0; this.hop = 0; this.hopV = 0; this.over = false; this.ph = 0;
    this.gust = { st: 'calm', t: T.gustEveryS * 0.7, dir: 1 }; this.hazards = []; this.hzT = 4; this.hid = 0;
    this.items = this.K.items.map(i => ({ ...i, got: false }));
    this.gates = this.K.gates.map(i => ({ ...i, got: false }));
    this.windy = !!this.C.gust;
    this.props = []; this.crew = []; this.mates = [];
    const p = this.p = g.p;
    Object.assign(p, { pose: null, hidden: false, gear: null, act: null, horse: null, air: false, combat: false });
    this.place(); this.setup(); this.place(); this.follow(0);
  }

  setup() {
    const { g, s, k, p } = this;
    const add = (who, o) => { const a = g.actor(who, 0, 0, { temp: true, body: g.castBody(who), ...o }); this.crew.push(a); return a; };
    const mount = w => (k === 'ride' ? { horse: mountOf(w), pose: 'ride' } : {});
    if (k === 'ride') Object.assign(p, { horse: s.fall ? 'horse2' : 'quietus', pony: !!s.fall, pose: 'ride' });
    if (k === 'drive') { p.hidden = true; this.veh = { m: 'tumbler', x: 0, y: 0, z: 0, yaw: Math.PI, rad: 1.4 }; this.props.push(this.veh); }
    if (k === 'drop') { p.pose = 'drop'; p.gear = 'scanner'; }
    if (k === 'climb') p.pose = 'climb';
    if (k === 'fly') { p.pose = 'fly'; ['sevro', 'thistle', 'howler', 'howler2'].forEach((w, i) => add(w, { role: 'wing', lead: [6, 10, 14, 4][i], lo: [-6, 7, -11, 11][i], lu: [2, -1, 4, 3][i], pose: 'fly' })); }
    if (k === 'foot' && g.ch >= 30) p.gear = 'slingBlade';
    const crew = s.with ? String(s.with).split(',') : [];
    crew.forEach((w, i) => this.mates.push(add(w, { role: 'mate', lead: (s.course === 'yorkton' ? 5 : 2.5) + i * 2.5 + (k === 'ride' ? 3 : 0), lo: (i % 2 ? -1 : 1) * (k === 'ride' ? 3.5 : 2.4), ...mount(w) })));
    this.mate = this.mates[0] || null;
    if (s.course === 'highlands' && !s.chase) add('fitchner', { role: 'wing', lead: 12, lo: 0, lu: 4, pose: 'hover' });
    if (s.course === 'field' || s.course === 'snowfield') for (let i = 0; i < 4; i++) add(s.course === 'field' ? (i % 2 ? 'howler2' : 'howler') : troop(['minerva', 'ceres', 'rogue', 'diana'][i], i), { role: 'wing', lead: 6 + i * 3, lo: (i - 1.5) * 4, lu: 0, gear: 'sword' });
    if (s.course === 'meadow') add('mustang', { role: 'wing', lead: 30, lo: -6, lu: 0, horse: 'quietus', pose: 'ride' });
    if (s.chase) {
      this.gap = T.chaseGapM + 6;
      if (s.chase === 'bear') add('bear', { role: 'chaser', beast: 'bear', lead: 0, lo: 0 });
      else for (let i = 0; i < 3; i++) add(troop(s.chase === 'rider' ? 'ceres' : s.chase, i), { role: 'chaser', lead: -i * 2.5, lo: (i - 1) * 2.6, ...(s.chase === 'rider' ? { horse: i % 2 ? 'horse' : 'horse2', pose: 'ride' } : { gear: 'club' }) });
    }
    if (s.race) this.rival = add(s.race, { role: 'rival', md: 6, mo: 2.5 });
    if (s.coop) this.guides = ['sevro', 'mustang', 'howler'].map((w, i) => add(w, { role: 'guide', md: 4 + i * 3, mo: [-5, 5, -9][i], lo: [-5, 5, -9][i], lead: [4, 8, -2][i], ...mount(w) }));
    for (const a of this.crew) if (a.md === undefined) { a.md = a.lead || 0; a.mo = a.lo || 0; }
  }

  get progress() { return clamp(this.d / this.K.len, 0, 1); }
  get yaw() { return this.k === 'drop' ? 0 : Math.PI - this.h; }
  bend(d) { return this.flat || this.k === 'fly' ? Math.atan2(this.K.cx(d + 4) - this.K.cx(d), 4) : 0; }
  at(d, off, o, up = 0) { return this.K.pos(d, off, up, o); }
  get lead() { return this.rival ? this.d - this.rival.md : 0; }

  place() {
    const p = this.p;
    this.at(this.d, this.off, p, this.k === 'fly' ? this.up : this.hop); p.yaw = this.yaw; p.speed = this.v;
    if (this.veh) { this.at(this.d, this.off, this.veh); this.veh.yaw = this.yaw; }
  }

  hurt(n, why, kind = 'bump') {
    if (this.inv > 0 || this.over) return false;
    n *= this.g.hurt * (this.C.calm ? 0.6 : 1); this.hits++;
    if (FEEL.lastStand && this.hp > T.lastStandFrac * 100 && this.hp - n <= 0) n = this.hp - 5;
    this.hp -= n; this.inv = T.mercyS;
    this.g.emit('hurt', { n, why, kind, x: this.p.x, y: this.p.y, z: this.p.z });
    if (this.hp <= 0) this.down(why);
    return true;
  }
  down(why) {
    if (this.g.god) { this.hp = 30; return; }
    this.hp = 0; this.g.fail(why);
  }
  heal(n) { this.hp = Math.min(100, this.hp + n); this.str = Math.min(T.stamina, this.str + n); }

  retry() {
    this.hp = 100; this.str = T.stamina; this.inv = 2; this.chain = 0; this.hazards = []; this.gust = { st: 'calm', t: T.gustEveryS, dir: 1 }; this.tired = false;
    this.join(this.cp);
    if (this.s.chase) this.gap = T.chaseGapM + 6;
  }
  // Pick up partway along, beside companions already out on the field.
  join(d) {
    this.d = this.cp = clamp(d, 0, Math.max(0, this.K.len - this.pace * 5)); this.off = this.safeOff(this.d); this.up = 0; this.h = this.bend(this.d);
    this.v = 0; this.side = 0; this.rise = 0; this.hop = 0; this.hopV = 0; this.surge = 0; this.late = 0;
    for (const a of this.guides || []) a.md = this.d + a.lead;
    if (this.rival) this.rival.md = this.d + 6;
    for (const it of this.items) if (it.d < this.d) it.got = true;
    for (const gt of this.gates) if (gt.d < this.d) gt.got = true;
    this.snap = true; this.place(); this.follow(0);
  }
  beside(x, z) {
    const K = this.K, lead = clamp(-z, 0, K.len), lo = x - K.cx(lead);
    const clear = (d, o) => Math.abs(o) < K.w - 1 && !K.obs.some(b => Math.hypot(b.d - d, b.off - o) < b.r + 2.5);
    for (const [dd, o] of [[-3, 3.5], [-3, -3.5], [-5, 2], [-5, -2], [0, 5], [0, -5], [-6, 0]]) {
      const d = Math.max(0, lead + dd);
      if (clear(d, lo + o)) { this.join(d); this.off = lo + o; this.snap = true; this.place(); this.follow(0); return; }
    }
    this.join(lead - 4);
  }
  safeOff(d) { return this.line(d - 4, 0, this.pace * 2); }

  // The cleanest line ahead. Bars are vaulted, so only solid things are avoided.
  line(d = this.d, off = this.off, look = this.pace * 2.5) {
    const K = this.K, rad = (this.veh?.rad || 0.5) + (this.flat ? 1.3 : 0.9);
    let want = off * 0.95;
    for (const gt of this.gates) if (!gt.got && gt.d > d && gt.d < d + look * 1.4) { want = gt.off; break; }
    for (const it of this.items) if (!it.got && it.d > d && it.d < d + look) { want = it.off; break; }
    const near = K.obs.filter(b => !b.bar && b.d > d - 1.5 && b.d < d + look);
    const hz = this.hazards.filter(h => !h.hit && h.d > d - 2);
    if (near.length || hz.length) {
      // score candidate lanes by how soon they run into something
      let best = want, bs = -1e9;
      for (let c = -K.w + 0.6; c <= K.w - 0.6 + 1e-6; c += 0.5) {
        let sc = -Math.abs(c - want) * 0.6 - Math.abs(c - off) * 0.4;
        for (const b of near) { const need = (b.hw || b.r) + rad; if (Math.abs(b.off - c) < need) sc -= 100 * (1.2 - (b.d - d) / look); }
        for (const h of hz) if (Math.abs(h.off - c) < h.r + 1.2) sc -= 120;
        if (sc > bs) { bs = sc; best = c; }
      }
      want = best;
    }
    return clamp(want, -K.w + 0.5, K.w - 0.5);
  }
  // In the sky, the clearest point ahead.
  aim() {
    const K = this.K, look = this.pace * 3;
    let want = [this.off * 0.9, this.up * 0.9];
    for (const gt of this.gates) if (!gt.got && gt.d > this.d && gt.d < this.d + look * 1.5) { want = [gt.off, gt.up]; break; }
    const near = [...K.obs.filter(b => b.d > this.d - 4 && b.d < this.d + look), ...this.hazards.filter(h => !h.hit)];
    if (!near.length) return want;
    let best = want, bs = -1e9;
    for (let x = -K.w + 1; x <= K.w - 1; x += 2.5) for (let y = -K.h + 1; y <= K.h - 1; y += 2.5) {
      let sc = -Math.hypot(x - want[0], y - want[1]) * 0.5 - Math.hypot(x - this.off, y - this.up) * 0.5;
      for (const b of near) if (Math.hypot(b.off - x, b.up - y) < b.r + 3) sc -= 100;
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    return best;
  }

  // A pulse to climb in time with. 0 nothing, 1 good, 2 perfect, -1 off the beat.
  rhythm(dt, pressed, beatS, win) {
    this.beat += dt / beatS;
    const n = Math.floor(this.beat); if (n !== this.beatN) { this.beatN = n; this.g.emit('beat', { n }); if (this.heaved < n - 1) this.chain = 0; }
    if (!pressed) return 0;
    const near = Math.round(this.beat), err = Math.abs(this.beat - near) * beatS, w = win * this.g.win;
    if (err <= w && this.heaved !== near) { this.heaved = near; this.chain = Math.min(T.climbChainMax, this.chain + 1); return err <= T.climbPerfectS * this.g.win ? 2 : 1; }
    if (this.heaved === near) return 0;
    this.chain = 0; return -1;
  }
  get pulse() { return this.beat % 1; }

  burst(pressed) {
    if (!pressed) return;
    if (this.cd > 0 || this.str < T.burstCost * 0.7) { this.g.emit('deny'); return; }
    this.cd = T.burstCooldownS + T.burstS * 0.5; this.str = Math.max(0, this.str - T.burstCost); this.surge = 1; this.g.emit('burst', { k: this.k });
  }

  step(dt, I) {
    if (this.over) return;
    const g = this.g;
    this.t += dt; this.inv -= dt; this.cd -= dt; this.buf -= dt; this.surge = Math.max(0, this.surge - dt / T.burstS);
    if (!this.started) {
      this.idle = (this.idle || 0) + dt;
      if (I.mz > 0.2 || I.actP || I.altP || Math.abs(I.mx) > 0.3 || this.idle > 2.5) { this.started = true; g.emit('go'); }
      else return;
    }
    this.hp = Math.min(100, this.hp + T.regenPerS * dt);
    if (this.k === 'climb') this.climb(dt, I); else this.move(dt, I);
    if (g.failed) return;
    if (this.windy) this.wind(dt);
    if (this.C.hazard) this.rain(dt);
    if (g.failed) return;
    this.collect(dt);
    this.contest(dt);
    if (g.failed) return;
    if (this.d - this.cp > T.checkpointS * this.pace) this.cp = this.d - this.pace;
    this.place(); this.follow(dt);
    if (this.d >= this.K.len && !this.over) {
      this.over = true; this.v = 0; this.p.speed = 0; this.hop = 0; this.hazards = [];
      if (this.jumps) { this.p.air = false; this.p.act = null; }
      this.place();
      if (this.s.fall) { g.emit('tumble'); g.cleared(); return; }
      if (this.rival && this.lead > -2) g.add(T.scoreFlawless, 'First to the finish');
      g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless), this.hits ? 'Made it' : 'Not a scratch');
      g.cleared();
    }
  }

  move(dt, I) {
    const { s, g, p, k } = this, air = k === 'fly';
    const surf = this.surf = this.flat && this.hop <= 0 ? this.K.surfAt(this.off, this.d) : this.flat ? this.surf : 'firm', S = SURFACES[surf] || SURFACES.firm;
    if (surf !== this.lastSurf) { if (this.lastSurf && surf !== 'firm' && surf !== 'road') g.emit('surf', { surf, name: S.name }); this.lastSurf = surf; }
    const push = !air && (I.mz > 0.3 || I.run), ease = !air && I.mz < -0.3;
    if (this.str <= 1 && !this.tired) { this.tired = true; if (k === 'foot') g.emit('winded'); } else if (this.str > 30) this.tired = false;
    const hard = s.chase || s.race;
    let f = ease ? T.easeFrac : push ? T.pushFrac : hard ? 1 : T.cruiseFrac;
    if (this.tired) f = Math.min(f, hard ? 0.95 : T.tiredFrac);
    this.str = clamp(this.str + ((push && !this.tired ? -T.pushDrainPerS * (hard ? 0.6 : 1) : ease ? T.easeGainPerS : T.restGainPerS) - (this.tired ? 0 : S.drain)) * dt, 0, T.stamina);
    this.burst(this.jumps ? I.altP || I.useP : I.actP || I.altP);
    const target = this.pace * f * S.speed * (1 + T.burstGain * Math.min(1, this.surge * 1.5)) * (this.near ? 1.06 : 1);
    // speed earned in a burst bleeds away slowly
    this.v = damp(this.v, target, target > this.v ? T.accelPerS * (this.surge > 0 ? 3 : 1) : T.accelPerS * 0.6, dt);

    if (this.jumps) {
      if (I.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : dt;
      if (this.buf > 0 && this.hop <= 0) { this.buf = 0; this.hop = 0.01; this.hopV = this.lift; g.emit('jump', { k }); if (this.late) { this.late = 0; this.vault(); } }
      if (this.late > 0 && (this.late -= dt) <= 0) { this.late = 0; this.trip(); }
      if (this.hop > 0) {
        this.hop += this.hopV * dt; this.hopV -= this.grav * (this.hopV < 0 ? T.fallK : 1) * dt;
        if (this.hop <= 0) { this.hop = 0; this.hopV = 0; g.emit('land', { k }); }
      }
      p.jump = this.hop > 0;
    }

    // steering is sideways across the course, so letting go follows the road
    this.steer = damp(this.steer, I.mx, 12, dt);
    const lat = air ? T.airSideMps : T.sideMps * (k === 'ride' ? 1.3 : k === 'drive' ? 1.5 : 1);
    this.side = damp(this.side, I.mx * lat, T.steerRate * S.grip, dt);
    const prev = this.d;
    this.d += this.v * dt; this.off = clamp(this.off + this.side * dt, -this.K.w, this.K.w);
    if (air) { this.rise = damp(this.rise, I.mz * lat * 0.8, 8, dt); this.up = clamp(this.up + this.rise * dt, -this.K.h, this.K.h); }
    this.h = this.flat || air ? this.bend(this.d) + clamp(Math.atan2(this.side, Math.max(4, this.v)), -T.steerMaxRad, T.steerMaxRad) * 0.7 : 0;
    if (k === 'ride') p.k = clamp(this.v / this.pace, 0, 1);
    if (air || k === 'drop') p.k = this.steer;
    this.collide(prev);
  }

  climb(dt, I) {
    const g = this.g, p = this.p;
    const hv = this.rhythm(dt, I.actP, T.climbBeatS, T.climbWindowS);
    if (hv > 0) {
      this.kick = (this.kick || 0) + T.climbKickM * (hv === 2 ? 1.3 : 1) * (1 + this.chain * 0.06);
      g.add(hv === 2 ? T.scorePerfect : T.scoreStep); if (hv === 2) g.stats.perfect++;
      g.emit('heave', { perfect: hv === 2, chain: this.chain });
    } else if (hv < 0) { this.kick = (this.kick || 0) + 0.3; g.emit('miss'); }
    const take = Math.min(this.kick || 0, (this.kick || 0) * dt * 7 + 0.01); this.kick = Math.max(0, (this.kick || 0) - take);
    const base = this.pace * (I.mz > 0.3 ? 0.6 : 0.45);
    const prev = this.d; this.d += base * dt + take; this.v = damp(this.v, base + take / dt, 8, dt);
    this.steer = damp(this.steer, I.mx, 10, dt);
    this.side = damp(this.side, I.mx * 3.6, 10, dt); this.off = clamp(this.off + this.side * dt, -this.K.w, this.K.w);
    this.ph += (base * dt + take) * 0.6 + Math.abs(this.side) * dt * 0.3; p.ph = this.ph;
    // an overhang stops the climb until you move around it
    for (const b of this.K.obs) {
      if (Math.abs(b.off - this.off) < b.hw + 0.2 && prev <= b.d - 2 && this.d > b.d - 2) {
        this.d = b.d - 2; this.kick = 0; this.v = 0;
        if (!b.told) { b.told = true; g.emit('blocked'); }
      }
    }
  }

  vault() {
    this.chain++; this.g.add(T.scoreStep * 2 * Math.min(4, this.chain), this.chain > 1 ? `Clean vault ×${this.chain}` : 'Clean vault'); this.g.stats.gates++;
    this.str = Math.min(T.stamina, this.str + 8); this.g.emit('vault', { chain: this.chain });
  }
  trip() { if (this.hurt(T.bumpCost, WHY[this.k])) { this.v *= T.bumpSlow; this.chain = 0; } }

  collide(prev) {
    const rad = (this.veh?.rad || 0.4), k = this.k;
    for (const b of this.K.obs) {
      if (b.d < prev - 8) continue; if (b.d > this.d + 8) break;
      const dx = this.off - b.off;
      if (b.bar) {
        if (prev < b.d && this.d >= b.d && Math.abs(dx) < b.hw + 0.2) {
          if (this.hop > T.vaultClearM || (FEEL.grace && this.hop > 0 && this.hopV > 0)) this.vault();
          else if (FEEL.grace && this.hop <= 0) this.late = T.coyoteMs / 1000;
          else this.trip();
        }
        continue;
      }
      if (k === 'fly') {
        if (Math.hypot(dx, this.up - b.up, this.d - b.d) < b.r * 0.8 + rad && this.hurt(T.bumpCost, WHY[k])) { this.v *= 0.5; this.chain = 0; }
        continue;
      }
      if (b.hw) {
        if (prev < b.d && this.d >= b.d - 0.5 && Math.abs(dx) < b.hw + rad * 0.5 && this.hurt(T.bumpCost, WHY[k])) { this.v *= T.bumpSlow; this.chain = 0; }
        continue;
      }
      const dd = this.d - b.d, m = b.r * (0.6 + T.hurtK * 0.4) + rad;
      if (dx * dx + dd * dd >= m * m) continue;
      const dir = dx >= 0 ? 1 : -1;
      this.off = clamp(b.off + dir * Math.sqrt(Math.max(0, m * m - dd * dd)), -this.K.w - 1, this.K.w + 1); this.side = dir * 2;
      if (this.hurt(k === 'drive' ? T.crashCost : T.bumpCost, WHY[k], k === 'drive' ? 'crash' : 'bump')) { this.v *= T.bumpSlow; this.chain = 0; }
    }
  }

  wind(dt) {
    const G = this.gust, g = this.g; G.t -= dt;
    if (G.t <= 0) {
      if (G.st === 'calm') { G.st = 'warn'; G.t = T.gustWarnS * g.wind; G.dir = this.r() < 0.5 ? -1 : 1; g.emit('gustWarn', { dir: G.dir }); }
      else if (G.st === 'warn') { G.st = 'blow'; G.t = T.gustS; g.emit('gust', { dir: G.dir }); }
      else { G.st = 'calm'; G.t = T.gustEveryS * this.r.range(0.8, 1.3); }
    }
    if (G.st === 'blow') this.off = clamp(this.off + G.dir * T.gustMps * (this.k === 'climb' ? 0.45 : this.k === 'fly' ? 1.8 : 0.8) * dt, -this.K.w, this.K.w);
  }

  rain(dt) {
    const g = this.g, kind = this.C.hazard; this.hzT -= dt;
    if (this.hzT <= 0 && this.progress > 0.08 && this.progress < 0.88) {
      this.hzT = T.hazardEveryS / Math.sqrt(g.hurt) * this.r.range(0.7, 1.3);
      const warn = T.hazardWarnS * g.wind, first = FEEL.firstMiss && !this.hid, r = T.hazardM * (this.k === 'fly' ? 1.6 : 1);
      let off = clamp(this.off + (first ? (this.off > 0 ? -6 : 6) : this.r.range(-1.5, 1.5)), -this.K.w, this.K.w);
      const hz = { id: ++this.hid, kind, d: this.d + Math.max(this.v, this.pace * 0.7) * warn, off, up: this.up, r, t: 0, warn };
      this.hazards.push(this.at(hz.d, hz.off, hz, hz.up)); g.emit('warn', { x: hz.x, z: hz.z, kind });
    }
    for (const hz of this.hazards) {
      hz.t += dt;
      if (hz.t >= hz.warn && !hz.hit) {
        hz.hit = true; g.emit('impact', { kind, x: hz.x, y: hz.y, z: hz.z });
        const e = Math.hypot(hz.off - this.off, (hz.d - this.d) * 0.6, this.k === 'fly' ? hz.up - this.up : 0);
        if (e < hz.r * T.hurtK + 0.4 && this.hurt(T.hazardCost, HAZARD[kind], kind)) this.v *= 0.6;
      }
    }
    this.hazards = this.hazards.filter(hz => hz.t < hz.warn + 0.5);
  }

  collect(dt) {
    const g = this.g, p = this.p;
    for (const it of this.items) {
      if (it.got) continue;
      const dist = Math.hypot(it.x - p.x, it.z - p.z);
      if (FEEL.magnet && dist < T.magnetM) { const k = Math.min(1, dt * 8); it.x += (p.x - it.x) * k; it.z += (p.z - it.z) * k; }
      if (dist < T.pickupM) { it.got = true; g.stats.picks++; g.add(T.scorePick, 'Supplies'); this.heal(25); g.emit('pick', { x: it.x, y: it.y, z: it.z }); }
    }
    for (const gt of this.gates) if (!gt.got && this.d >= gt.d) {
      gt.got = true;
      if (Math.hypot(this.off - gt.off, this.k === 'fly' ? this.up - gt.up : 0) < T.gateM * (this.k === 'fly' ? 1.5 : this.k === 'drop' ? 0.6 : 1)) {
        gt.ok = true; this.chain++; this.surge = Math.max(this.surge, T.gateBoost * 2.5); this.str = Math.min(T.stamina, this.str + 10);
        g.add(T.scoreGate * Math.min(3, this.chain), this.chain > 1 ? `Clean line ×${this.chain}` : 'Clean line'); g.stats.gates++; g.emit('gate', { chain: this.chain, x: gt.x, y: gt.y, z: gt.z });
      } else this.chain = 0;
    }
  }

  contest(dt) {
    const { s, g } = this;
    if (s.chase) {
      const sp = this.pace * T.chaseFrac * (0.88 + 0.12 * g.hurt) * (this.gap > T.chaseMaxM * 0.8 ? 1.08 : 1);
      this.gap = Math.min(T.chaseMaxM, this.gap + (this.v - sp) * dt);
      if (this.gap <= 1.5) { this.gap = 1.5; this.down(CAUGHT[s.chase] || 'They caught you'); if (g.god) this.gap = 12; }
    }
    if (this.rival) {
      const a = this.rival, lead = this.d - a.md;
      // the rival eases off near the end, and never vanishes over the horizon
      const rub = clamp(lead * T.raceRubber, -0.12, 0.08) * (this.progress > 0.85 ? 0.4 : 1);
      a.md += this.pace * (T.raceFrac * (0.94 + 0.06 * g.hurt) + rub) * dt;
      if (s.race === 'harmony' && a.md - this.d > 25) a.md = this.d + 25;
      if (s.race !== 'harmony' && a.md - this.d > T.raceLoseM) { this.down('The Jackal slipped away'); if (g.god) a.md = this.d + 20; }
      a.mo = damp(a.mo, this.line(a.md, a.mo), 2, dt);
    }
    if (s.coop) {
      for (const a of this.guides) {
        a.hidden = !!g.humans;
        const want = this.d + a.lead + Math.sin(this.t * 0.2 + a.lo) * 4;
        a.md += clamp(this.pace + (want - a.md) * 0.3, 3, this.pace * 1.6) * dt;
        a.mo = damp(a.mo, this.line(a.md, clamp(this.off + a.lo, -this.K.w + 1, this.K.w - 1)), 1.5, dt);
      }
      this.near = !!g.company || this.guides.some(a => !a.hidden && Math.hypot(a.md - this.d, a.mo - this.off) < T.mateNearM);
    }
  }

  follow(dt) {
    const snap = this.snap || !dt; this.snap = false;
    for (const a of this.crew) {
      const ox = a.x, oz = a.z;
      if (a.role === 'mate' || a.role === 'wing') {
        const want = this.d + a.lead + Math.sin(this.t * 0.4 + a.lo) * (this.k === 'fly' ? 3 : 1);
        a.md = snap ? want : a.md + (this.v + (want - a.md) * 1.2) * dt;
        const base = clamp(this.off * 0.6 + a.lo, -this.K.w + 0.5, this.K.w - 0.5), mo = this.flat && !a.lu ? this.line(a.md, base, 12) : base;
        a.mo = snap ? mo : damp(a.mo, mo, 2, dt);
        this.at(a.md, a.mo, a, (a.lu || 0) + (this.k === 'fly' ? this.up * 0.5 : 0));
      } else if (a.role === 'chaser') {
        a.md = this.d - this.gap + a.lead; a.mo = snap ? this.off + a.lo : damp(a.mo, this.off + a.lo, 2, dt); this.at(a.md, a.mo, a);
      } else this.at(a.md, a.mo, a);
      a.yaw = Math.PI - this.bend(Math.max(0, a.md));
      a.speed = snap ? 0 : damp(a.speed, Math.hypot(a.x - ox, a.z - oz) / dt, 10, dt);
      if (a.horse) a.k = clamp(a.speed / 12, 0, 1);
    }
  }
}
