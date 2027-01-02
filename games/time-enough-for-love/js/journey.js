// Travel along a course: running, driving a wagon, crawling, motoring, marching and flying.
import { T, FEEL, SURFACES } from './tuning.js';
import { clamp, damp, approach } from './util.js';

export const ROAD = new Set(['trek', 'fly', 'drive', 'march']);
export const CROSSING = { title: 'The wagon train', set: 'prairie', mood: 'golden', music: 'frontier', me: 'settler', cast: [], steps: [{ t: 'play', k: 'trek', course: 'coop', coop: 1, wagon: 1, goal: 'Bring the wagon train to Hopeless Pass', barks: [] }] };
export const courseOf = s => s.course;

export function paceOf(s) {
  if (s.k === 'fly') return s.space ? T.spaceMps : T.flyMps;
  if (s.k === 'drive') return T.driveMps;
  if (s.k === 'march') return T.marchMps;
  return s.chase ? T.chaseFootMps : s.wagon ? T.wagonMps : T.crawlMps;
}
// Courses are cut to a length that fits their pace and leaves time for what is said on the way.
export function courseLen(s, quick = 1) {
  if (s.coop) return T.coopLenM;
  const per = { march: 6, trek: T.trekLenPerS, drive: 14, fly: 22 }[s.k];
  const want = clamp((s.len || 200) / per, s.k === 'march' || s.chase ? 28 : T.trekMinS, T.trekMaxS);
  const sec = Math.max(want, Math.min(T.trekMaxS, (s.barks?.length || 0) * T.trekPerBarkS));
  return Math.max(60, Math.round(sec * paceOf(s) / quick));
}

export const CHASERS = { alleys: ['guard', 'guard', 'guard'], pasture: ['bull'] };
// What each kind of journey needs loaded.
export function roadNeeds(s) {
  const bodies = [], models = [];
  if (s.k === 'trek') {
    if (s.chase) bodies.push(...CHASERS[s.course]);
    if (s.wagon) { models.push('wagonBody', 'wheel', 'keg', 'spring', 'campfire'); bodies.push('mule', 'mule2', 'loper', 'dog'); }
    if (s.coop) bodies.push('settler');
    if (s.flares) bodies.push('schultz');
  }
  if (s.k === 'fly') models.push('ring', ...(s.space ? [s.course === 'orbit' ? 'yacht' : 'libby'] : ['biplane', 'propeller']));
  if (s.k === 'drive') { models.push('maxwell', 'carWheel', 'marker'); bodies.push('chaddock'); }
  if (s.k === 'march') bodies.push('recruit');
  return { bodies, models };
}

// Where the team walks ahead of a wagon: [forward, sideways].
const TEAM = [[4.2, -0.65], [4.2, 0.65], [7, -0.65], [7, 0.65]];
// [forward, sideways, height of the hips]
export const SEAT = { wagon: [2.15, 0, 1.62], car: [-0.2, 0.3, 1.04] };

export class Journey {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = s.k; this.L = g.L; this.K = g.L.course; this.C = this.K.C;
    this.pace = paceOf(s); this.t = 0; this.r = g.r;
    this.thirst = s.k === 'trek' ? this.C.thirst || 0 : 0;
    this.hp = 100; this.str = T.strength; this.rations = s.wagon ? T.startRations : 0;
    this.d = 0; this.off = 0; this.h = 0; this.v = 0; this.side = 0; this.steer = 0; this.up = 0; this.vy = 0; this.roll = 0;
    this.beat = 0; this.beatN = 0; this.heaved = -1; this.chain = 0; this.surge = 0; this.inv = 0; this.fall = 0; this.edge = 0; this.cd = 0;
    this.cp = 0; this.started = false; this.surf = 'firm'; this.hits = 0; this.over = false;
    this.gust = { st: 'calm', t: (s.flares ? T.flareEveryS : T.gustEveryS) * 0.7, dir: 1 }; this.hazards = []; this.hzT = 4; this.hid = 0;
    this.items = this.K.items.map(i => ({ ...i, got: false, y: this.L.height(i.x, i.z) }));
    this.gates = this.K.gates.map(i => ({ ...i, got: false }));
    this.windy = s.k === 'trek' && !!(s.wagon || s.flares) && !s.calm;
    this.props = []; this.crew = [];
    const p = this.p = g.p;
    p.pose = null; p.hidden = false; p.gear = null;
    this.place();
    this.setup();
    this.place(); this.follow(0);
  }

  setup() {
    const { g, s, k, p } = this;
    const add = (who, o) => { const a = g.actor(who, 0, 0, { temp: true, ...o }); this.crew.push(a); return a; };
    const rig = (driver, n = 4, lead) => {
      const w = { m: 'wagonBody', x: 0, y: 0, z: 0, yaw: Math.PI, rad: T.wagonRadM, wheels: 'wagon', tracks: true, driver };
      this.props.push(w); driver.pose = 'ride'; driver.ride = w; driver.seat = SEAT.wagon;
      for (let i = 0; i < n; i++) add(i === 0 && lead ? lead : i % 2 ? 'mule2' : 'mule', { role: 'team', rig: w, fz: TEAM[i][0], fx: TEAM[i][1] });
      return w;
    };
    if (k === 'trek') {
      if (s.wagon) {
        this.veh = rig(p, 4, s.mate);
        if (s.mate) this.mate = this.crew[0];
        add('dog', { role: 'lead', lead: 9, lo: 4 });
        this.lopers = [0, 1, 2].map(i => add('loper', { role: 'loper', i, hidden: true, md: 0, mo: 0 }));
      }
      if (s.flares) {
        p.pose = 'crawl';
        if (s.mate) this.mate = add(s.mate, { role: 'mate', pose: 'crawl', md: -1, mo: 2 });
        add('schultz', { role: 'lead', lead: 1.5, lo: -2.6, pose: 'crawl' });
      }
      if (s.chase) { this.gap = T.chaseGapM + 6; (CHASERS[s.course] || []).forEach((w, i, a) => add(w, { role: 'chaser', lead: -i * 0.8, lo: a.length === 1 ? 1.8 : (i - (a.length - 1) / 2) * 2.2 })); }
      if (s.camp) this.campD = this.K.len * T.campAt;
      if (s.coop) {
        this.rations = 2;
        // other settlers fill in while no one else is on the trail
        this.guides = [0, 1].map(i => { const a = add('settler', { role: 'guide', md: i ? 14 : 8, mo: i ? 9 : -10, lo: i ? 9 : -10, lead: i ? 14 : 8, dye: i ? 0x3a6a8a : 0xb08030, name: i ? 'Settler' : 'Scout' }); rig(a, 2); return a; });
      }
    } else if (k === 'fly') {
      p.hidden = true; this.veh = { m: s.space ? (s.course === 'orbit' ? 'yacht' : 'libby') : 'biplane', x: 0, y: 0, z: 0, yaw: Math.PI, rad: T.flyRadM, air: true, scale: s.course === 'orbit' ? 0.4 : s.space ? 0.55 : 1 };
      this.props.push(this.veh); this.v = this.pace; this.started = true;
      if (!s.space) this.props.push({ m: 'biplane', x: 0, y: 0, z: 0, yaw: Math.PI, air: true, wing: 1 });
    } else if (k === 'drive') {
      this.veh = { m: 'maxwell', x: 0, y: 0, z: 0, yaw: Math.PI, rad: 1, wheels: 'car', tracks: true }; this.props.push(this.veh); this.started = true;
      p.pose = 'ride'; p.ride = this.veh; p.seat = SEAT.car;
      add('chaddock', { role: 'rider', pose: 'passenger', ride: this.veh, seat: [SEAT.car[0], -0.3, SEAT.car[2]] });
    } else if (k === 'march') {
      this.started = true; this.slot = 0; this.inStep = 0; this.v = this.pace; this.slotOff = 0;
      for (let i = 0; i < 16; i++) add('recruit', { role: 'parade', lead: -1 + (i >> 2) * 2, lo: 1.5 + (i % 4) * 1.4, dye: [0x6e6446, 0x665e42, 0x746a4a][i % 3] });
      for (let i = 0; i < 8; i++) add('recruit', { role: 'parade', lead: 22 + (i >> 2) * 2, lo: -6 + (i % 4) * 1.4, fixed: true });
    }
    for (const a of this.crew) if (a.role === 'lead') { a.md = a.lead; a.mo = a.lo; }
  }

  get progress() { return clamp(this.d / this.K.len, 0, 1); }
  get yaw() { return Math.PI - this.h; }
  // heading of the course itself at distance d
  bend(d) { return Math.atan2(this.K.cx(d + 4) - this.K.cx(d), 4); }
  at(d, off, o) { o.x = this.K.cx(clamp(d, 0, this.K.len)) + off; o.z = -d; o.y = this.L.height(o.x, o.z); return o; }

  place() {
    const p = this.p, v = this.veh;
    if (this.k === 'fly') {
      this.at(this.d, this.off, p); p.y = this.K.cy(this.d) + this.up; p.yaw = this.yaw; p.speed = this.v;
      if (v) Object.assign(v, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: -this.vy * 0.025, bank: this.steer * 0.7 + (this.roll > 0 ? (1 - this.roll / T.flyRollS) * Math.PI * 2 * this.rollDir : 0) });
      return;
    }
    if (v) { this.at(this.d, this.off, v); v.yaw = this.yaw; v.speed = this.v; }
    if (p.ride) this.seat(p); else { this.at(this.d, this.off, p); p.yaw = this.yaw; p.speed = this.v; }
  }
  seat(a) {
    const v = a.ride, [f, x, y] = a.seat, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    a.x = v.x + s * f + c * x; a.z = v.z + c * f - s * x; a.y = v.y + y; a.yaw = v.yaw; a.speed = 0;
  }

  // ---------------------------------------------------------------- shared pieces
  hurt(n, why, kind = 'bump') {
    if (this.inv > 0 || this.over) return false;
    n *= this.g.hurt; this.hits++;
    if (FEEL.lastStand && this.hp > T.lastStandFrac * 100 && this.hp - n <= 0) n = this.hp - 5;
    this.hp -= n; this.inv = T.mercyS;
    this.g.emit('hurt', { n, why, kind, x: this.p.x, y: this.p.y, z: this.p.z });
    if (this.hp <= 0) this.down(why);
    return true;
  }
  drain(n, why) {
    if (this.over) return;
    this.hp -= n * this.g.hurt;
    if (this.hp <= 0) this.down(why);
  }
  down(why) {
    if (this.g.god) { this.hp = 30; return; }
    this.hp = 0; this.g.fail(why);
  }
  heal(n) { this.hp = Math.min(100, this.hp + n); this.str = Math.min(T.strength, this.str + n); }

  // Back to the last checkpoint with full strength.
  retry() {
    this.d = this.cp; this.off = this.safeOff(this.d); this.h = this.bend(this.d); this.v = this.k === 'fly' ? this.pace : 0; this.side = 0; this.up = 0; this.vy = 0; this.roll = 0;
    this.hp = 100; this.str = T.strength; this.inv = 2; this.fall = 0; this.chain = 0; this.hazards = []; this.calmDown();
    if (this.s.chase) this.gap = T.chaseGapM + 6;
    if (this.mate && this.s.flares) { this.mate.md = this.d; this.mate.mo = this.off + 2; }
    for (const a of this.guides || []) a.md = this.d + a.lead;
    this.rations = Math.max(this.rations, this.s.wagon ? 1 : 0);
    this.snap = true; this.place(); this.follow(0);
  }
  calmDown() { this.gust = { st: 'calm', t: this.s.flares ? T.flareEveryS : T.gustEveryS, dir: 1 }; for (const a of this.lopers || []) a.hidden = true; }
  // Catch up with companions already on the trail.
  join(d) { this.d = this.cp = clamp(d, 0, this.K.len - 50); this.off = this.safeOff(this.d); this.h = this.bend(this.d); for (const a of this.guides || []) a.md = this.d + a.lead; for (const it of [...this.items, ...this.gates]) if (it.d < this.d) it.got = true; this.snap = true; this.place(); this.follow(0); }
  // Take a free place beside a companion standing at (x, z).
  beside(x, z) {
    const K = this.K, lead = clamp(-z, 0, K.len), lo = x - K.cx(lead);
    const clear = (d, o) => Math.abs(o) < K.w - 2 && !K.obs.some(b => Math.hypot(b.d - d, b.off - o) < b.r + 4) && ![0, 4, 8].some(k => K.crevAt?.(o, d + k));
    for (const [dd, o] of [[0, 7], [0, -7], [-6, 6], [-6, -6], [0, 11], [0, -11], [-14, 0]]) {
      const d = Math.max(0, lead + dd);
      if (clear(d, lo + o)) { this.join(d); this.off = lo + o; this.snap = true; this.place(); this.follow(0); return; }
    }
    this.join(lead - 12);
  }
  safeOff(d) {
    let off = 0;
    for (const c of this.K.crev) if (c.d > d - 4 && c.d < d + 25) off = c.gapX;
    for (const b of this.K.obs) if (Math.abs(b.d - d) < 14 && Math.abs(b.off - off) < b.r + 3) off = clamp(b.off + (b.off > 0 ? -1 : 1) * (b.r + 4), -this.K.w, this.K.w);
    return off;
  }

  // The cleanest line ahead: across the fords, around obstacles.
  line(d = this.d, off = this.off, look = 30) {
    const K = this.K; let want = off * 0.9, forced = false;
    for (const c of K.crev) if (c.d + Math.abs(c.tilt) * K.w > d - 5 && c.d < d + look + 20) {
      if (c.x0 >= c.gapX) { if (off > c.gapX - 1) { want = c.gapX - 2; forced = true; } }
      else if (c.x1 <= c.gapX) { if (off < c.gapX + 1) { want = c.gapX + 2; forced = true; } }
      else { want = c.gapX; forced = true; }
      if (forced) break;
    }
    if (!forced) {
      for (const gt of this.gates) if (!gt.got && gt.d > d && gt.d < d + look * 1.6) { want = gt.off; break; }
      for (const it of this.items) if (!it.got && !it.used && it.d > d && it.d < d + look) { want = it.off; break; }
      const rad = (this.veh?.rad || 0.6) + (this.k === 'trek' ? 1.6 : 2.2);
      // nearest obstacles have the last word
      for (let n = K.obs.length - 1; n >= 0; n--) {
        const b = K.obs[n];
        if (b.d < d - 2 || b.d > d + look) continue;
        const need = b.r + rad;
        if (Math.abs(b.off - want) < need) {
          let dir = want >= b.off ? 1 : -1;
          if (Math.abs(b.off + dir * need) > K.w) dir = -dir;
          want = b.off + dir * (need + 0.4);
        }
      }
    }
    for (const hz of this.hazards) if (hz.d > d - 2 && Math.abs(hz.off - want) < hz.r + 1.5) want = hz.off + (hz.off > 0 ? -1 : 1) * (hz.r + 2.5);
    return clamp(want, -K.w + 0.5, K.w - 0.5);
  }
  // The same in the air: [offset, height].
  skyline(look = 160) {
    let off = this.off * 0.95, up = this.up * 0.95;
    const gt = this.gates.find(g => !g.got && g.d > this.d);
    if (gt && gt.d < this.d + look * 1.5) { off = gt.off; up = gt.up; }
    for (let n = this.K.obs.length - 1; n >= 0; n--) {
      const b = this.K.obs[n];
      if (b.d < this.d - 4 || b.d > this.d + look * 0.6) continue;
      const need = b.r + T.flyRadM + 4, du = b.col ? 0 : up - b.up;
      if (Math.hypot(off - b.off, du) < need) { let dir = off >= b.off ? 1 : -1; if (Math.abs(b.off + dir * need) > this.K.w) dir = -dir; off = b.off + dir * (need + 1); }
    }
    return [clamp(off, -this.K.w, this.K.w), up];
  }

  // Steering relative to the course, so letting go follows the road.
  steerOn(dt, steer, rate, grip = 1, max = T.steerMaxRad) {
    const base = this.bend(this.d);
    this.steer = damp(this.steer, steer, 10, dt);
    const rel = this.h - base;
    const want = steer ? clamp(rel + steer * 0.5, -max, max) : 0;
    const nr = approach(rel, want, rate * (steer ? 1 : 0.6) * dt);
    this.h = base + nr;
    this.side = damp(this.side, Math.sin(nr) * this.v, 8 * grip, dt);
    this.d += Math.cos(nr) * this.v * dt; this.off += this.side * dt;
    const lim = this.K.w + (this.k === 'drive' ? 0.5 : 2);
    if (Math.abs(this.off) > lim) {
      this.off = clamp(this.off, -lim, lim); this.side *= 0.5;
      if (this.k === 'drive') { this.v *= 1 - dt * 1.5; this.scrape = 0.3; }
      this.h = base + nr * (1 - Math.min(1, dt * 4));
    }
  }

  collide(rad = 0.5) {
    for (const b of this.K.obs) {
      if (b.d < this.d - 6) continue; if (b.d > this.d + 6) break;
      const dx = this.off - b.off, dd = this.d - b.d, m = b.r * (0.6 + T.hurtK * 0.4) + rad, dist = Math.hypot(dx, dd);
      if (dist >= m) continue;
      const dir = dx >= 0 ? 1 : -1;
      this.off = b.off + dir * Math.sqrt(Math.max(0, m * m - dd * dd)); this.side = dir * 2;
      if (this.k === 'drive') { if (this.hurt(T.crashCost, 'The Maxwell has had enough', 'crash')) this.v *= 0.4; }
      else if (this.hurt(T.bumpCost, this.s.wagon ? 'A broken axle, far from help' : 'Snagged in the wire', 'bump')) { this.v *= T.bumpSlow; this.chain = 0; this.str = Math.max(0, this.str - 10); if (this.s.chase) this.hp = 100; }
    }
  }

  // A pulse to keep time with. Returns 0 for nothing, 1 good, 2 perfect, -1 off the beat.
  rhythm(dt, pressed, beatS, win) {
    this.beat += dt / beatS;
    const n = Math.floor(this.beat); if (n !== this.beatN) { this.beatN = n; this.g.emit('beat', { n }); if (this.heaved < n - 1) this.chain = 0; }
    if (!pressed) return 0;
    const near = Math.round(this.beat), err = Math.abs(this.beat - near) * beatS, w = win * this.g.win;
    if (err <= w && this.heaved !== near) { this.heaved = near; this.chain = Math.min(T.heaveChainMax, this.chain + 1); return err <= T.heavePerfectS * this.g.win ? 2 : 1; }
    if (this.heaved === near) return 0;
    this.chain = 0; return -1;
  }
  get pulse() { return this.beat % 1; }

  // ---------------------------------------------------------------- step
  step(dt, I) {
    if (this.over) return;
    this.t += dt; this.inv -= dt; this.cd -= dt; this.surge = Math.max(0, this.surge - dt / T.heaveSurgeS); this.scrape = Math.max(0, (this.scrape || 0) - dt);
    if (!this.started && (I.mz > 0.2 || I.actP || Math.abs(I.mx) > 0.3)) { this.started = true; this.g.emit('go'); }
    this[this.k](dt, I);
    if (this.g.failed) return;
    if (this.d - this.cp > T.checkpointM * (this.k === 'trek' ? 1 : this.k === 'fly' ? 4 : 2)) this.cp = this.d - 10;
    this.place(); this.follow(dt);
    if (this.d >= this.K.len && !this.over) {
      this.over = true; this.v = 0; this.p.speed = 0; if (this.veh) this.veh.speed = 0; this.calmDown();
      for (const a of this.crew) a.speed = 0;
      this.g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless), this.hits ? 'Made it' : 'Not a scratch');
      this.g.cleared();
    }
  }

  trek(dt, I) {
    const { s, g } = this, p = this.p, wagon = !!s.wagon;
    if (this.camp) return this.makeCamp(dt, I);
    if (this.fall > 0) {
      this.fall -= dt; this.v = 0;
      if (this.fall <= 0) { this.d = Math.max(0, this.fallC.d - 14); this.off = this.fallC.gapX; this.h = this.bend(this.d); this.side = 0; this.inv = 1.5; this.snap = true; g.emit('rescued'); }
      return;
    }
    const surf = this.surf = this.K.surfAt(this.off, this.d), S = SURFACES[surf] || SURFACES.firm;
    if (surf !== this.lastSurf) { if (this.lastSurf && surf !== 'firm') g.emit('surf', { surf, name: S.name }); this.lastSurf = surf; }

    const G = this.gust, brace = !!I.alt, lit = s.flares && G.st === 'blow';
    // keep time with the team
    const hv = this.started ? this.rhythm(dt, I.actP && !lit, T.heaveBeatS, T.heaveWindowS) : 0;
    if (hv > 0) {
      this.surge = hv === 2 ? 1.3 : 1; this.str = Math.min(T.strength, this.str + T.heaveGain * (hv === 2 ? 1.5 : 1));
      g.add(hv === 2 ? T.scorePerfect : T.scoreHeave); if (hv === 2) g.stats.perfect++;
      g.emit('heave', { perfect: hv === 2, chain: this.chain });
    } else if (hv < 0) { this.str = Math.max(0, this.str - T.heaveCost * 2); this.surge = 0.3; g.emit('miss'); }

    // pace
    const push = I.mz > 0.3 || I.run, ease = I.mz < -0.3;
    this.bracing = brace;
    let f = !this.started ? 0 : brace ? (s.flares ? 0 : 0.3) : ease ? T.easeFrac : push ? T.pushFrac : s.chase ? 1 : T.cruiseFrac;
    if (this.str <= 1) this.tired = true; else if (this.str > 30) this.tired = false;
    if (this.tired) f = Math.min(f, s.chase ? 0.95 : T.tiredFrac);
    const rough = S.rough && this.surge > 0.2 ? 1.05 : S.speed;
    const target = this.pace * f * rough * (1 + T.heaveSurge * this.surge * (1 + this.chain * 0.04)) * (this.near && s.coop ? 1.08 : 1);
    this.v = damp(this.v, target, wagon ? T.wagonAccelPerS : s.flares && brace ? 10 : T.haulAccelPerS, dt);
    const cost = s.chase ? T.pushDrainPerS * 0.4 : T.pushDrainPerS, was = this.tired;
    this.str = clamp(this.str + ((push && this.started && !this.tired && !brace ? -cost : ease || brace ? T.easeGainPerS : T.restGainPerS) - (this.v > 1 && !this.tired ? S.drain : 0)) * dt, 0, T.strength);
    if (this.str <= 1 && !was && !s.chase) g.emit('winded');

    if (this.windy && this.started) this.peril(dt, brace);
    p.k = clamp(this.v / this.pace * 0.6 + this.surge * 0.4, 0, 1);
    if (s.flares) { this.ph = (this.ph || 0) + dt * this.v * 0.45; p.ph = this.ph; }

    this.steerOn(dt, I.mx, (wagon ? T.wagonSteerRadPerS : T.steerRadPerS) * (0.6 + 0.4 * S.grip), S.grip, wagon ? 0.9 : T.steerMaxRad);
    this.collide(wagon ? T.wagonRadM : 0.5);

    // gullies
    const q = this.K.crevAt?.(this.off, this.d);
    if (q && Math.abs(q.dd) < q.c.half * 0.7 && q.edge > 1.2) {
      this.edge += dt;
      if (this.edge > (FEEL.grace ? T.crevGraceS : 0)) {
        this.edge = 0; this.fallC = q.c; this.fall = T.fallS; this.chain = 0; this.inv = 0;
        g.emit('fall', { x: p.x, y: p.y, z: p.z });
        this.hurt(T.crevCost, 'The wagon went into the gully', 'fall');
        return;
      }
    } else this.edge = 0;

    if (s.flares && this.started && G.st === 'calm') this.shells(dt, T.shellEveryS, T.shellWarnS, T.shellM, T.shellCost, 'Caught in the open');

    // thirst
    if (this.thirst && this.started) {
      let c = T.thirstPerS * this.thirst * (this.v < this.pace * 0.3 && !this.sheltered ? 1 + T.stillThirstPerS : 1);
      if (this.near) c *= 1 - T.mateBonus;
      this.drain(c * dt, 'The water ran out');
    }

    // casks and springs
    for (const it of this.items) {
      if (it.got) continue;
      const dist = Math.hypot(it.x - p.x, it.z - p.z);
      if (it.kind === 'shelter') {
        if (dist < T.shelterM) { this.sheltered = true; this.heal(T.shelterPerS * dt); if (!it.used) { it.used = true; g.add(T.scorePick, 'Fresh water'); g.emit('shelter', { x: it.x, y: it.y, z: it.z }); } }
        continue;
      }
      if (FEEL.magnet && dist < T.magnetM) { const k = Math.min(1, dt * 7); it.x += (p.x - it.x) * k; it.z += (p.z - it.z) * k; }
      if (dist < T.pickupM) {
        it.got = true; g.stats.picks++; g.add(T.scorePick, 'Water cask');
        this.rations = Math.min(T.maxRations, this.rations + 1); this.heal(10);
        g.emit('pick', { x: it.x, y: it.y, z: it.z });
      }
    }
    if (this.sheltered && !this.items.some(it => it.kind === 'shelter' && Math.hypot(it.x - p.x, it.z - p.z) < T.shelterM)) this.sheltered = false;

    if (I.useP) {
      if (s.coop && this.rations <= 0 && g.draw?.()) { /* the hub answers */ }
      else if (this.rations > 0 && (this.hp < 90 || this.str < 70)) { this.rations--; this.hp = Math.min(100, this.hp + T.rationWater); this.str = Math.min(T.strength, this.str + T.rationStrength); g.emit('eat'); }
      else g.emit('deny');
    }

    if (this.mate) this.near = true;
    if (s.coop) {
      for (const a of this.guides) {
        a.hidden = !!g.humans; a.ride.hide = a.hidden;
        for (const t of this.crew) if (t.rig === a.ride) t.hidden = a.hidden;
        const want = this.d + a.lead + Math.sin(this.t * 0.2 + a.lo) * 5;
        if (this.started) a.md += clamp(this.pace + (want - a.md) * 0.3, 1.5, this.pace * 1.6) * dt;
        a.mo = damp(a.mo, this.line(a.md, clamp(this.off + a.lo, -this.K.w + 2, this.K.w - 2)), 1, dt);
      }
      this.near = !!g.company || this.guides.some(a => !a.hidden && Math.hypot(a.md - this.d, a.mo - this.off) < T.mateNearM);
    }

    if (s.chase && this.started) {
      const sp = this.pace * T.chaseFrac * (0.85 + 0.15 * g.hurt) * (this.gap > T.chaseMaxM * 0.8 ? 1.08 : 1);
      this.gap = Math.min(T.chaseMaxM, this.gap + (this.v * Math.cos(this.h - this.bend(this.d)) - sp) * dt);
      if (this.gap <= 0) { this.gap = 0; this.down(s.course === 'pasture' ? 'The bull won that argument' : 'The guards caught you'); if (g.god) this.gap = 10; }
    }
    if (this.campD && this.d >= this.campD && !q && G.st === 'calm') { this.campD = 0; this.camp = { k: 0 }; this.v = 0; this.hazards = []; this.calmDown(); g.emit('camp'); g.setMood('dusk'); }
  }

  // Lopers close in on the wagon, or a star shell lights up no man's land.
  peril(dt, brace) {
    const G = this.gust, g = this.g, flare = !!this.s.flares, len = flare ? T.flareS : T.gustS;
    G.t -= dt;
    if (G.t <= 0) {
      if (G.st === 'calm') {
        if (this.progress > 0.92) { G.t = 5; return; }
        G.st = 'warn'; G.t = (flare ? T.flareWarnS : T.gustWarnS) * g.wind; G.dir = this.r() < 0.5 ? -1 : 1; this.braced = 0; this.seen = 0; this.caught = false;
        g.emit(flare ? 'flareWarn' : 'gustWarn', { dir: G.dir });
        for (const a of this.lopers || []) { a.hidden = false; a.md = this.d + 14 + a.i * 4; a.mo = this.off + G.dir * (26 + a.i * 3); a.flee = false; }
      } else if (G.st === 'warn') { G.st = 'blow'; G.t = len; g.emit(flare ? 'flare' : 'gust', { dir: G.dir }); }
      else {
        G.st = 'calm'; G.t = (flare ? T.flareEveryS : T.gustEveryS) * this.r.range(0.8, 1.3);
        if (flare ? this.seen < 0.3 : this.braced > len * 0.5) { g.add(T.scorePerfect * 2, flare ? 'Unseen' : 'Drove off the lopers'); g.emit('held'); }
        for (const a of this.lopers || []) a.flee = true;
      }
    }
    if (G.st !== 'blow') return;
    if (flare) {
      if (!brace && this.v > 0.8) { this.seen += dt; if (this.seen > T.flareGraceS) { if (!this.caught) { this.caught = true; this.hits++; g.emit('hurt', { n: 10, kind: 'seen', x: this.p.x, y: this.p.y, z: this.p.z }); } this.drain(T.flareCostPerS * dt, 'Spotted under the flare'); } }
    } else {
      const k = brace ? T.braceK : 1; if (brace) this.braced += dt;
      this.off -= G.dir * T.gustMps * k * dt; this.drain(T.gustCostPerS * k * dt, 'The lopers scattered the team');
    }
  }

  makeCamp(dt, I) {
    const c = this.camp;
    c.k = clamp(c.k + (I.act || I.use ? dt / T.campHoldS : -dt * 0.1), 0, 1);
    if (c.k >= 1) {
      this.camp = null; this.hp = 100; this.str = T.strength; this.cp = this.d; this.rations = Math.min(T.maxRations, this.rations + 1);
      this.g.add(100, 'Camp well made'); this.g.emit('camped'); this.g.setMood('dawn');
      const fire = { m: 'campfire', x: this.p.x + 5, y: 0, z: this.p.z, yaw: 0, fire: true }; fire.y = this.L.height(fire.x, fire.z); this.props.push(fire);
    }
  }

  // Something lands where you are headed unless you steer away.
  shells(dt, every, warnS, r, cost, why) {
    this.hzT -= dt;
    if (this.hzT <= 0 && this.progress > 0.08 && this.progress < 0.92) {
      this.hzT = every / Math.sqrt(this.g.hurt) * this.r.range(0.7, 1.3);
      const warn = warnS * this.g.wind, d = this.d + this.v * warn + 1, first = FEEL.firstMiss && !this.hid, lim = this.K.w - 1;
      let off = clamp(this.off + this.r.range(-1.5, 1.5), -lim, lim);
      if (first) off = this.off + (this.off > 0 ? -1 : 1) * (r + 3);
      const hz = { id: ++this.hid, d, off, r, t: 0, warn, rut: this.k === 'drive' };
      this.hazards.push(this.at(hz.d, hz.off, hz)); this.g.emit('warn', { x: hz.x, z: hz.z });
    }
    for (const hz of this.hazards) {
      hz.t += dt;
      if (hz.t >= hz.warn && !hz.hit) {
        hz.hit = true; this.g.emit(hz.rut ? 'rut' : 'shell', { x: hz.x, y: hz.y, z: hz.z });
        if (Math.hypot(hz.x - this.p.x, hz.z - this.p.z) < hz.r * T.hurtK + (this.veh?.rad || 0.4)) { if (this.hurt(cost, why, hz.rut ? 'crash' : 'fire')) this.v *= 0.5; }
      }
    }
    this.hazards = this.hazards.filter(hz => hz.t < hz.warn + 0.5);
  }

  fly(dt, I) {
    const g = this.g, C = this.C;
    const boost = !!I.act && this.str > 1 && !this.tired;
    if (I.actP && (this.tired || this.str <= 1)) g.emit('deny');
    if (boost !== !!this.boosting && boost) g.emit('boost');
    this.boosting = boost;
    this.str = clamp(this.str + (boost ? -T.flyBoostCostPerS : T.flyBoostGainPerS) * dt, 0, 100);
    if (this.str <= 1) this.tired = true; else if (this.str > 25) this.tired = false;
    const top = this.pace * (boost ? T.flyBoost : 1);
    this.v = approach(this.v, top, (this.v < top ? T.flyAccel * 1.5 : T.flyAccel * 0.6) * dt);
    if (I.altP) {
      if (this.cd <= 0) { this.roll = T.flyRollS; this.rollDir = I.mx < 0 ? -1 : 1; this.cd = T.flyRollCooldownS; this.inv = Math.max(this.inv, T.flyRollS); g.emit('roll'); }
      else g.emit('deny');
    }
    this.steer = damp(this.steer, I.mx, T.flyRespPerS, dt);
    this.vy = damp(this.vy, I.mz * T.flyRiseMps, T.flyRespPerS, dt);
    let lat = this.steer * T.flySideMps;
    if (this.roll > 0) { this.roll = Math.max(0, this.roll - dt); lat = this.rollDir * T.flyRollMps; }
    this.side = lat; this.off += lat * dt; this.up += this.vy * dt; this.d += this.v * dt;
    if (Math.abs(this.off) > C.w) this.off = damp(this.off, clamp(this.off, -C.w, C.w), 6, dt);
    if (Math.abs(this.up) > C.rise) { this.up = damp(this.up, clamp(this.up, -C.rise, C.rise), 6, dt); }
    this.h = this.bend(this.d) + Math.atan2(lat, this.v) * 0.6;
    const y = this.K.cy(this.d) + this.up;
    for (const b of this.K.obs) {
      if (b.d < this.d - 12) continue; if (b.d > this.d + 12) break;
      const m = b.r * T.hurtK + T.flyRadM, dx = this.off - b.off, dd = this.d - b.d, dy = b.col ? 0 : y - b.y;
      if (b.col && y > b.top) continue;
      if (Math.hypot(dx, dd, dy) < m && this.hurt(T.flyCrashCost, this.s.space ? 'The hull gave way' : 'One pylon too many', 'crash')) {
        this.v *= 0.55; this.chain = 0; this.off += (dx >= 0 ? 1 : -1) * 3;
      }
    }
    for (const gt of this.gates) if (!gt.got && this.d >= gt.d) {
      gt.got = true;
      if (Math.hypot(this.off - gt.off, y - gt.y) < T.ringM * Math.sqrt(g.win)) {
        gt.ok = true; this.chain++; this.v += T.ringBoost; this.heal(6); g.stats.gates++;
        g.add(T.scoreGate * Math.min(3, this.chain), this.chain > 1 ? `On course ×${this.chain}` : 'On course'); g.emit('gate', { chain: this.chain, x: gt.x, y: gt.y, z: gt.z });
      } else this.chain = 0;
    }
  }

  drive(dt, I) {
    const g = this.g;
    let top = this.pace * (I.mz > 0.3 ? 1.2 : 1);
    const brake = I.mz < -0.3 || I.alt;
    if (I.actP) { if (this.cd <= 0 && this.str > 20) { this.cd = 3; this.surge = 1.5; this.str -= 20; g.emit('boost'); } else g.emit('deny'); }
    this.str = Math.min(100, this.str + 5 * dt);
    if (this.surge > 0) top *= 1.25;
    if (brake) this.v = approach(this.v, 4, T.driveBrake * dt);
    else this.v = approach(this.v, top, (this.v < top ? T.driveAccel : 5) * dt);
    this.steerOn(dt, I.mx, T.driveSteer, 0.8, 0.6);
    this.collide(this.veh.rad * 0.8);
    for (const gt of this.gates) if (!gt.got && this.d >= gt.d) {
      gt.got = true;
      if (Math.abs(this.off - gt.off) < T.gateM) { this.chain++; this.v += T.gateBoost; g.add(T.scoreGate * Math.min(3, this.chain), this.chain > 1 ? `Smooth going ×${this.chain}` : 'Smooth going'); g.stats.gates++; g.emit('gate', { chain: this.chain, x: gt.x, z: gt.z }); }
      else this.chain = 0;
    }
    this.shells(dt, T.rutEveryS, T.rutWarnS, T.rutM, T.crashCost * 0.7, 'Shaken to pieces in the ruts');
  }

  march(dt, I) {
    const g = this.g;
    this.slot += this.pace * dt;
    const hv = this.rhythm(dt, I.actP, T.marchBeatS * 2, T.heaveWindowS);
    if (hv > 0) { g.add(hv === 2 ? T.scorePerfect : T.scoreHeave); if (hv === 2) g.stats.perfect++; g.emit('heave', { perfect: hv === 2, chain: this.chain, step: true }); }
    else if (hv < 0) g.emit('miss');
    // the column wheels; keep your place beside it
    this.slotOff = Math.sin(this.slot * 0.09) * 1.8 - 1;
    const err = this.slot - this.d;
    this.v = damp(this.v, clamp(this.pace + I.mz * 1.6 + (Math.abs(err) > 4 ? err * 0.8 : 0), 0.5, 6), 5, dt);
    this.d += this.v * dt; this.off = clamp(this.off + I.mx * 2.4 * dt, -5, 5); this.h = damp(this.h, I.mx * 0.4, 6, dt);
    this.keep = Math.hypot(this.off - this.slotOff, this.d - this.slot) < T.marchZoneM;
    if (this.keep) { this.inStep += dt; if (this.inStep > 2) { this.inStep = 0; g.add(20); } }
  }

  // teams, partners and everyone else on the road
  follow(dt) {
    const snap = this.snap || !dt; this.snap = false;
    for (const pr of this.props) if (pr.wing) {
      const d = this.d + 45 + Math.sin(this.t * 0.3) * 10, o = 22 + Math.sin(this.t * 0.4) * 8;
      this.at(d, o, pr); pr.y = this.K.cy(d) + 6 + Math.sin(this.t * 0.5) * 4; pr.yaw = Math.PI - this.bend(d); pr.bank = Math.cos(this.t * 0.4) * 0.3; pr.pitch = 0;
    }
    for (const a of this.crew) {
      const ox = a.x, oz = a.z;
      if (a.role === 'guide') { const w = a.ride; this.at(a.md, a.mo, w); w.yaw = Math.PI - this.bend(a.md); w.speed = snap ? 0 : Math.hypot(w.x - (w.px ?? w.x), w.z - (w.pz ?? w.z)) / dt; w.px = w.x; w.pz = w.z; this.seat(a); continue; }
      if (a.role === 'rider') { this.seat(a); continue; }
      if (a.role === 'team') {
        const w = a.rig, s = Math.sin(w.yaw), c = Math.cos(w.yaw);
        a.x = w.x + s * a.fz + c * a.fx; a.z = w.z + c * a.fz - s * a.fx; a.y = this.L.height(a.x, a.z); a.yaw = w.yaw; a.speed = w.speed || 0;
        a.pose = w === this.veh && this.gust.st === 'blow' && this.bracing && a.fz > 5 ? 'rear' : null;
        continue;
      }
      if (a.role === 'mate') {
        const want = this.d - 0.5 + Math.sin(this.t * 0.3) * 1.5;
        a.md = snap ? want : a.md + Math.max(0, this.v + (want - a.md) * 0.8) * dt;
        a.mo = snap ? this.off + 2.2 : damp(a.mo, this.line(a.md, clamp(this.off + 2.2, -this.K.w, this.K.w), 10), 1.5, dt);
        this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(a.md); a.ph = (this.ph || 0) + 0.4;
      } else if (a.role === 'lead') {
        const want = this.d + a.lead + Math.sin(this.t * 0.4) * 2; a.md = snap ? want : Math.max(a.md, a.md + (this.v + (want - a.md)) * dt);
        a.mo = snap ? a.lo : damp(a.mo, this.line(a.md, clamp(this.off + a.lo, -this.K.w, this.K.w), 15), 1.5, dt); this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(Math.max(0, a.md)); a.ph = (this.ph || 0) + 0.7;
      } else if (a.role === 'chaser') {
        // drawn closer than the true gap, so the pursuit stays in view
        a.md = this.d - 1.6 - this.gap * T.chaseShowK + a.lead; a.mo = snap ? this.off + a.lo : damp(a.mo, this.off + a.lo, 2, dt); this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(Math.max(0, a.md));
      } else if (a.role === 'loper') {
        if (a.hidden) continue;
        const dir = this.gust.dir, close = this.gust.st === 'blow' ? (this.bracing ? 6 : 3.2) : 12;
        const wo = this.off + dir * ((a.flee ? 45 : close) + a.i * 1.5), wd = this.d + 2 + a.i * 3.5;
        const pd = a.md, po = a.mo;
        a.md += clamp((wd - a.md) * 2 + this.v, -4, 16) * dt; a.mo = approach(a.mo, wo, (a.flee ? 12 : 9) * dt);
        this.at(a.md, a.mo, a); a.combat = !a.flee;
        if (dt) a.yaw = Math.atan2(a.mo - po, -(a.md - pd));
        if (a.flee && Math.abs(a.mo - this.off) > 40) a.hidden = true;
      } else if (a.role === 'parade') { this.at(this.slot + a.lead, a.fixed ? a.lo : a.lo + this.slotOff, a); a.yaw = Math.PI; }
      a.speed = snap ? 0 : damp(a.speed, Math.hypot(a.x - ox, a.z - oz) / dt, 10, dt);
    }
  }
}
