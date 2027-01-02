// Travel along a course: hauling, running, skiing, driving, rowing and marching.
import { T, FEEL, SURFACES } from './tuning.js';
import { clamp, damp, approach } from './util.js';
import { roadBody } from './cast.js';

export const ROAD = new Set(['trek', 'ski', 'drive', 'row', 'march']);
export const CROSSING = { title: 'The shared crossing', set: 'ice', mood: 'clear', music: 'journey', me: 'trekker', cast: [], steps: [{ t: 'play', k: 'trek', course: 'coop', coop: 1, goal: 'Cross the Gobrin Ice together', barks: [] }] };
export const courseOf = s => (s.k === 'march' ? 'parade' : s.course);

export function paceOf(s) {
  if (s.k === 'ski') return T.skiMps;
  if (s.k === 'drive') return s.car ? T.carMps : T.driveMps;
  if (s.k === 'row') return 5.5;
  if (s.k === 'march') return T.marchMps;
  return s.chase ? T.chaseFootMps : s.foot ? T.footMps : T.haulMps;
}
// Courses are cut to a length that fits their pace and leaves time for what is said on the way.
export function courseLen(s, quick = 1) {
  if (s.coop) return T.coopLenM;
  const want = clamp((s.len || 200) / (s.k === 'march' ? 5 : s.k === 'trek' || s.k === 'row' ? T.trekLenPerS : 14), s.k === 'march' ? 30 : T.trekMinS, T.trekMaxS);
  const sec = Math.max(want, Math.min(T.trekMaxS, (s.barks?.length || 0) * T.trekPerBarkS));
  return Math.max(60, Math.round(sec * paceOf(s) * (s.k === 'trek' ? 1.05 : 1) / quick));
}

const CHASERS = { flight: ['hearthman', 'hearthman2', 'warder'], escape: ['hode'], raid: ['raider', 'raider'], haharath: ['edondurath'] };

export class Journey {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = s.k; this.L = g.L; this.K = g.L.course; this.C = this.K.C;
    this.pace = paceOf(s); this.t = 0; this.r = g.r;
    this.cold = s.k === 'trek' ? (s.cold || this.C.cold || 0) * (s.wet ? 1.2 : 1) : 0;
    this.hp = 100; this.str = T.strength; this.rations = s.mate || s.coop ? T.startRations : 0;
    this.d = 0; this.off = 0; this.h = 0; this.v = 0; this.side = 0; this.steer = 0;
    this.beat = 0; this.beatN = 0; this.heaved = -1; this.chain = 0; this.surge = 0; this.inv = 0; this.fall = 0; this.edge = 0; this.cd = 0; this.callCd = 0; this.callT = 0;
    this.cp = 0; this.started = false; this.surf = 'firm'; this.hits = 0; this.hop = 0; this.hopV = 0; this.over = false;
    this.gust = { st: 'calm', t: T.gustEveryS * 0.7, dir: 1 }; this.hazards = []; this.hzT = 3; this.hid = 0;
    this.items = this.K.items.map(i => ({ ...i, got: false, y: this.L.height(i.x, i.z) }));
    this.gates = this.K.gates.map(i => ({ ...i, got: false }));
    this.windy = s.k === 'trek' && (this.cold >= 0.8 || s.storm) && !s.chase;
    this.props = []; this.crew = [];
    const p = this.p = g.p;
    p.pose = null; p.hidden = false; p.gear = null;
    this.place();
    this.setup();
    this.place(); this.follow(0);
  }

  setup() {
    const { g, s, k, p } = this, ch = g.ch;
    const add = (who, o) => { const a = g.actor(who, 0, 0, { temp: true, ...o }); this.crew.push(a); return a; };
    if (k === 'trek') {
      this.sledge = !s.foot;
      if (this.sledge) {
        this.sl = { m: s.dothe ? 'sledgeBare' : s.course === 'charuthe' ? 'sledgeOld' : 'sledge', x: 0, y: 0, z: 0, yaw: Math.PI, gap: s.course === 'charuthe' || s.dothe ? 3 : 3.3, rope: s.course === 'charuthe' || !!s.dothe, tracks: true };
        this.props.push(this.sl);
        if (s.dothe) this.props.push({ m: 'burden', on: this.sl, dy: 0.55 });
        p.pose = 'haul';
      }
      if (s.mate) this.mate = add(s.mate, { body: roadBody(s.mate, ch), pose: 'shove', role: 'mate', md: 0, mo: 0 });
      if (s.storm && this.mate) { this.mate.pose = null; this.mate.md = 22; this.mate.mo = 8; this.lost = true; }
      if (s.course === 'esagel') for (let i = 0; i < 3; i++) add(i ? 'trekker' : 'mavriva', { role: 'lead', lead: 10 + i * 4, lo: (i - 1) * 2.5, dye: i ? [0, 0x5a6a4a, 0x6a4a3a][i] : undefined });
      if (s.course === 'raid') for (let i = 0; i < 3; i++) add(['villager', 'villager2', 'refugee'][i], { role: 'lead', lead: 8 + i * 5, lo: (i - 1) * 3 });
      if (s.chase) { this.gap = T.chaseGapM + 6; (CHASERS[s.course] || ['raider']).forEach((w, i) => add(w, { role: 'chaser', lead: -i * 2.5, lo: (i - 0.5) * 2.4 })); }
      if (s.clock) this.clock = this.clockMax = this.K.len / this.pace * T.clockSlack / Math.sqrt(g.hurt);
      if (s.dothe) this.str = 80;
      if (s.camp) this.campD = this.K.len * T.campAt;
      if (s.coop) {
        this.rations = 2; this.windy = true;
        // companions of the road fill in while no one else is on the Ice
        this.guides = [0, 1].map(i => add('trekker', { role: 'guide', md: 3 + i * 3, mo: i ? 4 : -4, lo: i ? 4.5 : -4.5, lead: i ? 5 : -2, dye: i ? 0x3a6a8a : 0xb08030, pose: 'haul', name: i ? 'Trapper' : 'Guide' }));
        for (const a of this.guides) this.props.push({ m: 'sledge', x: 0, y: 0, z: 0, yaw: Math.PI, tow: a, tracks: true });
      }
    } else if (k === 'ski') {
      p.pose = 'ski'; p.gear = 'ski';
      if (s.mate) this.mate = add(s.mate, { body: roadBody(s.mate, ch), pose: 'ski', gear: 'ski', role: 'mate', md: 6, mo: 4 });
      this.v = this.pace * 0.6; this.started = true;
    } else if (k === 'drive') {
      p.hidden = true; this.veh = { m: s.car ? 'car' : 'landboat', x: 0, y: 0, z: 0, yaw: Math.PI, rad: s.car ? 1 : 1.8 }; this.props.push(this.veh); this.started = true;
      if (!s.car) this.props.push({ m: 'landboat', x: 0, y: 0, z: 0, yaw: Math.PI, lead: 45 });
    } else if (k === 'row') {
      this.veh = { m: 'rowboat', x: 0, y: 0, z: 0, yaw: Math.PI, rad: 1, oars: true }; this.props.push(this.veh); p.pose = 'row'; this.started = true; this.hzT = 8; this.stroke = 0;
    } else if (k === 'march') {
      this.started = true; this.slot = 0; this.inStep = 0; this.v = this.pace;
      const row = (who, lead, lo, o) => add(who, { role: 'parade', lead, lo, ...o });
      row('estraven', 0.6, 1.6); row('argaven', -2.6, 1.2, { body: 'argaven' }); row('tibe', -3, -1.8);
      for (let i = 0; i < 4; i++) row('villager', 6 + (i % 2) * 2.2, (i - 1.5) * 1.9, { pose: 'juggle', gear: 'orbs', dye: [0x8a2a24, 0x2e6a4a, 0x5a3a7a, 0x2e4a8a][i], body: ['folk', 'folk2', 'folk3', 'youth'][i] });
      for (let i = 0; i < 9; i++) row('villager2', 12 + Math.floor(i / 3) * 3.2, (i % 3 - 1) * 2.2, { pose: 'horn', gear: 'gossiwor', dye: 0xc8a020, body: ['folk', 'folk2', 'folk3'][i % 3] });
      for (let i = 0; i < 6; i++) row('villager', 24 + (i >> 1) * 3, i % 2 ? 1.8 : -1.8, { pose: i < 4 ? 'bear' : null, gear: i < 4 ? 'banner' : null, dye: [0x2e4a6a, 0x3a5a3a, 0x5a3a5a, 0x7a5a3a][i % 4], body: ['folk3', 'folk', 'folk2'][i % 3] });
      for (let i = 0; i < 4; i++) row('guard', -12 - (i >> 1) * 1.8, i % 2 ? 2.4 : -2.4, { gear: 'gun', dye: 0x7a1a1a });
      for (let i = 0; i < 4; i++) row('villager', -19 + (i < 2 ? 2.3 : -2.3), i % 2 ? 1.05 : -1.05, { pose: 'shoulder', dye: 0x8a6a20, body: i % 2 ? 'folk' : 'folk3', fixed: true });
      for (let i = 0; i < 4; i++) row('goss', -25 - (i >> 1) * 2, i % 2 ? 1.6 : -1.6, { dye: [0xd8d8d0, 0x9a2a20, 0xc8a020, 0x3a7a3a][i] });
      for (let i = 0; i < 12; i++) add('villager', { role: 'crowd', md: 4 + i * 5, mo: (i % 2 ? 1 : -1) * 5.9, body: ['folk', 'folk2', 'folk3', 'youth'][i % 4], dye: [0x7a2a24, 0x2e4a6a, 0x3a5a3a, 0x8a6a30, 0x5a3a5a][i % 5], pose: i % 3 ? 'clap' : 'cheer' });
      this.props.push({ m: 'litter', x: 0, y: 0, z: 0, yaw: Math.PI, lead: -19 });
    }
    for (const a of this.crew) if (a.role === 'lead') { a.md = a.lead; a.mo = a.lo; }
  }

  get progress() { return clamp(this.d / this.K.len, 0, 1); }
  get yaw() { return Math.PI - this.h; }
  // heading of the course itself at distance d
  bend(d) { return Math.atan2(this.K.cx(d + 4) - this.K.cx(d), 4); }
  at(d, off, o) { o.x = this.K.cx(clamp(d, 0, this.K.len)) + off; o.z = -d; o.y = this.L.height(o.x, o.z); return o; }

  place() {
    const p = this.p;
    this.at(this.d, this.off, p); p.yaw = this.yaw; p.speed = this.v; p.y += this.hop;
    if (this.k === 'row') { p.yaw = this.yaw + Math.PI; p.y = 0.05; }
    if (this.veh) { this.at(this.d, this.off, this.veh); this.veh.yaw = this.yaw; if (this.k === 'row') this.veh.y = -0.15; }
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
    this.d = this.cp; this.off = this.safeOff(this.d); this.h = this.bend(this.d); this.v = this.k === 'ski' ? this.pace * 0.6 : 0; this.side = 0;
    this.hp = 100; this.str = this.s.dothe ? 80 : T.strength; this.inv = 2; this.fall = 0; this.chain = 0; this.hazards = []; this.gust = { st: 'calm', t: T.gustEveryS, dir: 1 };
    if (this.s.chase) this.gap = T.chaseGapM + 6;
    if (this.clockMax) this.clock = Math.max(this.clock, (this.K.len - this.d) / this.pace * T.clockSlack);
    if (this.mate) { this.mate.md = this.d + (this.lost ? 16 : 0); this.mate.mo = this.off; }
    for (const a of this.guides || []) a.md = this.d + a.lead;
    this.rations = Math.max(this.rations, this.s.mate ? 1 : 0);
    this.snap = true; this.place(); this.follow(0);
  }
  // Catch up with companions already out on the Ice.
  join(d) { this.d = this.cp = clamp(d, 0, this.K.len - 50); this.off = this.safeOff(this.d); this.h = this.bend(this.d); for (const a of this.guides || []) a.md = this.d; for (const it of this.items) if (it.d < this.d) it.got = true; this.snap = true; this.place(); this.follow(0); }
  // Take a free place beside a companion standing at (x, z).
  beside(x, z) {
    const K = this.K, lead = clamp(-z, 0, K.len), lo = x - K.cx(lead);
    const clear = (d, o) => Math.abs(o) < K.w - 1 && !K.obs.some(b => Math.hypot(b.d - d, b.off - o) < b.r + 2.5) && ![0, 4, 8].some(k => K.crevAt?.(o, d + k));
    for (const [dd, o] of [[-3, 3.5], [-3, -3.5], [-5, 2], [-5, -2], [0, 5], [0, -5], [-6, 0]]) {
      const d = Math.max(0, lead + dd);
      if (clear(d, lo + o)) { this.join(d); this.off = lo + o; this.snap = true; this.place(); this.follow(0); return; }
    }
    this.join(lead - 4);
  }
  safeOff(d) {
    let off = 0;
    for (const c of this.K.crev) if (c.d > d - 4 && c.d < d + 25) off = c.gapX;
    for (const b of this.K.obs) if (Math.abs(b.d - d) < 12 && Math.abs(b.off - off) < b.r + 2) off = clamp(b.off + (b.off > 0 ? -1 : 1) * (b.r + 3), -this.K.w, this.K.w);
    return off;
  }

  // The cleanest line ahead: through snow bridges, around obstacles.
  line(d = this.d, off = this.off, look = 30) {
    const K = this.K; let want = off * 0.9, forced = false;
    for (const c of K.crev) if (c.d + Math.abs(c.tilt) * K.w > d - 5 && c.d < d + look + 14) {
      if (c.x0 >= c.gapX) { if (off > c.gapX - 1) { want = c.gapX - 2; forced = true; } }
      else if (c.x1 <= c.gapX) { if (off < c.gapX + 1) { want = c.gapX + 2; forced = true; } }
      else { want = c.gapX; forced = true; }
      if (forced) break;
    }
    if (!forced) {
      for (const gt of this.gates) if (!gt.got && !gt.check && gt.d > d && gt.d < d + look * 1.6) { want = gt.off; break; }
      for (const it of this.items) if (!it.got && it.d > d && it.d < d + look) { want = it.off; break; }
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

  // Steering relative to the course, so letting go follows the road.
  steerOn(dt, steer, rate, grip = 1, max = T.steerMaxRad) {
    const base = this.bend(this.d);
    this.steer = damp(this.steer, steer, 10, dt);
    const rel = this.h - base;
    let want = steer ? clamp(rel + steer * 0.5, -max, max) : 0;
    if (this.drift) want += this.drift;
    const nr = approach(rel, want, rate * (steer ? 1 : 0.6) * dt);
    this.h = base + nr;
    const lat = Math.sin(nr) * this.v;
    this.side = damp(this.side, lat, 8 * grip, dt);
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
      if (this.k === 'drive') { if (this.hurt(T.crashCost, 'The machine could go no further', 'crash')) this.v *= 0.4; }
      else if (this.hurt(T.bumpCost, this.k === 'ski' ? 'Thrown from your skis' : this.k === 'row' ? 'The boat is swamped' : 'Too many falls', 'bump')) { this.v *= T.bumpSlow; this.chain = 0; this.str = Math.max(0, this.str - 10); }
    }
  }

  // A pulse to pull in time with. Returns 0 for nothing, 1 good, 2 perfect, -1 off the beat.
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
    this.t += dt; this.inv -= dt; this.cd -= dt; this.callCd -= dt; this.callT -= dt; this.surge = Math.max(0, this.surge - dt / T.heaveSurgeS); this.scrape = Math.max(0, (this.scrape || 0) - dt);
    if (!this.started && (I.mz > 0.2 || I.actP || Math.abs(I.mx) > 0.3)) { this.started = true; this.g.emit('go'); }
    this[this.k](dt, I);
    if (this.g.failed) return;
    if (this.d - this.cp > T.checkpointM * (this.k === 'trek' ? 1 : 2)) this.cp = this.d - 10;
    this.place(); this.follow(dt);
    if (this.d >= this.K.len && !this.over) {
      this.over = true; this.v = 0; this.p.speed = 0;
      this.g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless), this.hits ? 'Journey done' : 'Not a scratch');
      this.g.cleared();
    }
  }

  trek(dt, I) {
    const { s, g } = this, p = this.p;
    if (this.camp) return this.makeCamp(dt, I);
    if (this.fall > 0) {
      this.fall -= dt; this.v = 0; p.pose = 'hang';
      if (this.fall <= 0) { this.d = Math.max(0, this.fallC.d - 10); this.off = this.fallC.gapX; this.h = this.bend(this.d); this.side = 0; this.inv = 1.5; p.pose = this.sledge ? 'haul' : null; this.snap = true; g.emit('rescued'); }
      return;
    }
    const surf = this.surf = this.K.surfAt(this.off, this.d), S = SURFACES[surf] || SURFACES.firm;
    if (surf !== this.lastSurf) { if (this.lastSurf && surf !== 'firm') g.emit('surf', { surf, name: S.name }); this.lastSurf = surf; }

    // heave in rhythm
    const hv = this.started ? this.rhythm(dt, I.actP, T.heaveBeatS, T.heaveWindowS) : 0;
    if (hv > 0) {
      this.surge = hv === 2 ? 1.3 : 1; this.str = Math.min(T.strength, this.str + (s.dothe ? T.dotheGain : T.heaveGain) * (hv === 2 ? 1.5 : 1));
      g.add(hv === 2 ? T.scorePerfect : T.scoreHeave); if (hv === 2) g.stats.perfect++;
      g.emit('heave', { perfect: hv === 2, chain: this.chain });
    } else if (hv < 0) { this.str = Math.max(0, this.str - T.heaveCost * 2); this.surge = 0.3; g.emit('miss'); }

    // pace
    const push = I.mz > 0.3 || I.run, ease = I.mz < -0.3, brace = I.alt;
    this.bracing = brace;
    let f = !this.started ? 0 : brace ? 0.25 : ease ? T.easeFrac : push ? T.pushFrac : s.chase ? 1 : T.cruiseFrac;
    if (this.str <= 1) this.tired = true; else if (this.str > 30) this.tired = false;
    if (this.tired) f = Math.min(f, s.chase ? 0.95 : T.tiredFrac);
    const rough = S.rough && this.surge > 0.2 ? 1.05 : S.speed;
    const target = this.pace * f * rough * (1 + T.heaveSurge * this.surge * (1 + this.chain * 0.04)) * (s.dothe ? 1.25 : 1) * (this.near ? 1.08 : 1);
    this.v = damp(this.v, target, T.haulAccelPerS, dt);
    if (s.dothe) { if (this.started) { const was = this.str; this.str -= T.dotheCost * this.pace / this.K.len * g.hurt * dt; if (was >= 40 && this.str < 40) g.emit('fading'); if (this.str <= 0) { this.str = 0; this.down('The dothe strength gave out'); } } }
    else {
      // running for your life costs less than hauling
      const cost = s.chase ? T.pushDrainPerS * 0.4 : T.pushDrainPerS, was = this.tired;
      this.str = clamp(this.str + ((push && this.started && !this.tired ? -cost : ease || brace ? T.easeGainPerS : T.restGainPerS) - (this.v > 1 && !this.tired ? S.drain : 0)) * dt, 0, T.strength);
      if (this.str <= 1 && !was && !s.chase) g.emit('winded');
    }

    // gusts
    if (this.windy && this.started) {
      const G = this.gust; G.t -= dt;
      if (G.t <= 0) {
        if (G.st === 'calm') { G.st = 'warn'; G.t = T.gustWarnS * g.wind; G.dir = this.r() < 0.5 ? -1 : 1; g.emit('gustWarn', { dir: G.dir }); }
        else if (G.st === 'warn') { G.st = 'blow'; G.t = T.gustS; g.emit('gust', { dir: G.dir }); }
        else { G.st = 'calm'; G.t = T.gustEveryS * (s.storm ? 0.7 : 1) * this.r.range(0.8, 1.3); if (this.braced > T.gustS * 0.5) { g.add(T.scorePerfect, 'Weathered the gust'); } this.braced = 0; }
      }
      if (G.st === 'blow') {
        const k = brace ? T.braceK : 1; if (brace) this.braced = (this.braced || 0) + dt;
        this.off += G.dir * T.gustMps * k * dt; this.drain(T.gustColdPerS * k * dt, 'The wind took the last of your warmth');
      }
    }
    p.pose = brace ? 'brace' : this.sledge ? 'haul' : null; p.k = clamp(this.v / this.pace * 0.6 + this.surge * 0.4, 0, 1);

    // the Unshadow pulls you off your bearing
    this.drift = s.blind && this.callT <= 0 ? Math.sin(this.t * 0.45) * T.driftRad + Math.sin(this.t * 1.1) * 0.15 : 0;
    this.steerOn(dt, I.mx, T.steerRadPerS * (0.6 + 0.4 * S.grip), S.grip);
    this.collide();

    // crevasses
    const q = this.K.crevAt?.(this.off, this.d);
    if (q && Math.abs(q.dd) < q.c.half * 0.7 && q.edge > 1.2) {
      this.edge += dt;
      if (this.edge > (FEEL.grace ? T.crevGraceS : 0)) {
        this.edge = 0; this.fallC = q.c; this.fall = T.fallS; this.chain = 0; this.inv = 0;
        g.emit('fall', { x: p.x, y: p.y, z: p.z });
        this.hurt(T.crevCost, 'The crevasse was too deep', 'fall');
        return;
      }
    } else this.edge = 0;

    // cinders from Drumner
    if (s.fire && this.started) this.cinders(dt);

    // cold
    if (this.cold && this.started) {
      let c = T.coldPerS * this.cold * (this.v < this.pace * 0.3 && !this.sheltered ? 1 + T.stillColdPerS : 1);
      if (this.near) c *= 1 - T.mateBonus;
      if (this.lost) c += T.lostColdPerS * 0.5;
      this.drain(c * dt, 'The cold was stronger');
    }

    // forage and shelter
    this.sheltered = false;
    for (const it of this.items) {
      if (it.got) continue;
      const dist = Math.hypot(it.x - p.x, it.z - p.z);
      if (it.kind === 'shelter') {
        if (dist < T.shelterM) { this.sheltered = true; this.heal(T.shelterPerS * dt); if (!it.used) { it.used = true; g.add(T.scorePick, 'Shelter from the wind'); g.emit('shelter', { x: it.x, y: it.y, z: it.z }); } }
        continue;
      }
      if (FEEL.magnet && dist < T.magnetM) { const k = Math.min(1, dt * 7); it.x += (p.x - it.x) * k; it.z += (p.z - it.z) * k; }
      if (dist < T.pickupM) {
        it.got = true; g.stats.picks++; g.add(T.scorePick, s.mate || s.coop ? 'Provisions' : 'A moment of rest');
        if (s.mate || s.coop) { this.rations = Math.min(T.maxRations, this.rations + 1); this.heal(8); } else this.heal(25);
        g.emit('pick', { x: it.x, y: it.y, z: it.z });
      }
    }

    // call out, or eat
    if (I.useP) {
      if (s.coop && this.rations <= 0 && g.draw?.()) { /* the hub answers */ }
      else if ((s.storm || s.blind) && this.callCd <= 0) { this.callCd = T.callCooldownS; this.callT = T.callS; g.emit('call'); }
      else if (this.rations > 0 && (this.hp < 90 || this.str < 70)) { this.rations--; this.hp = Math.min(100, this.hp + T.rationWarmth); this.str = Math.min(T.strength, this.str + T.rationStrength); g.emit('eat'); }
      else g.emit('deny');
    }

    if (this.mate) {
      const m = this.mate;
      if (s.storm) {
        if (this.lost) {
          // the partner waits ahead, wandering; a call draws them in
          const gap = m.md - this.d;
          if (this.callT > 0) { m.md = damp(m.md, this.d + 2, 0.8, dt); m.mo = damp(m.mo, this.off + 1.5, 0.8, dt); }
          else { m.md += this.pace * 0.35 * dt; m.mo = damp(m.mo, this.line(m.md, m.mo), 1, dt); if (gap > 40) m.md = this.d + 40; }
          if (Math.hypot(m.md - this.d, m.mo - this.off) < 5) { this.lost = false; this.foundT = 14; g.add(100, 'Found each other'); g.emit('found'); this.heal(20); }
        } else {
          this.foundT -= dt; m.md = damp(m.md, this.d + 1.5, 4, dt); m.mo = damp(m.mo, this.off + 1.8, 3, dt);
          if (this.foundT <= 0 && this.progress < 0.8 && this.gust.st !== 'warn') { this.lost = true; m.md = this.d + 24; m.mo = clamp(this.off + (this.off > 0 ? -9 : 9), -this.K.w, this.K.w); g.emit('lost'); }
        }
        this.near = !this.lost;
      } else this.near = true;
    }
    if (s.coop) {
      for (const a of this.guides) {
        a.hidden = !!g.humans;
        const want = this.d + a.lead + Math.sin(this.t * 0.2 + a.lo) * 4;
        if (this.started) a.md += clamp(this.pace + (want - a.md) * 0.3, 1.2, this.pace * 1.6) * dt;
        a.mo = damp(a.mo, this.line(a.md, clamp(this.off + a.lo, -this.K.w + 1, this.K.w - 1)), 1.2, dt);
      }
      this.near = !!g.company || this.guides.some(a => !a.hidden && Math.hypot(a.md - this.d, a.mo - this.off) < T.mateNearM);
    }

    if (s.chase && this.started) {
      const sp = this.pace * T.chaseFrac * (0.85 + 0.15 * g.hurt) * (this.gap > T.chaseMaxM * 0.8 ? 1.08 : 1);
      this.gap = Math.min(T.chaseMaxM, this.gap + (this.v * Math.cos(this.h - this.bend(this.d)) - sp) * dt);
      if (this.gap <= 0) { this.gap = 0; this.down('They caught you'); if (g.god) this.gap = 10; }
    }
    if (this.clockMax && this.started) { this.clock -= dt; if (this.clock <= 0) { this.clock = 0; this.down('The three days ran out'); if (g.god) this.clock = 10; } }
    if (this.campD && this.d >= this.campD && !q) { this.campD = 0; this.camp = { k: 0 }; this.v = 0; this.hazards = []; this.gust = { st: 'calm', t: T.gustEveryS, dir: 1 }; g.emit('camp'); }
  }

  makeCamp(dt, I) {
    const c = this.camp; this.p.pose = 'kneel'; this.p.k = I.act ? 0.6 : 0.2;
    if (this.mate) this.mate.pose = 'kneel';
    c.k = clamp(c.k + (I.act || I.use ? dt / T.campHoldS : -dt * 0.1), 0, 1);
    if (c.k >= 1) {
      this.camp = null; this.hp = 100; this.str = T.strength; this.cp = this.d; this.rations = Math.min(T.maxRations, this.rations + 1);
      if (this.mate) this.mate.pose = 'shove';
      this.g.add(100, 'Camp well made'); this.g.emit('camped');
      const tent = { m: 'tent', x: this.p.x + 4, y: 0, z: this.p.z + 2, yaw: 0.5 }; tent.y = this.L.height(tent.x, tent.z); this.props.push(tent);
    }
  }

  cinders(dt) {
    this.hzT -= dt;
    if (this.hzT <= 0) {
      this.hzT = T.cinderEveryS / Math.sqrt(this.g.hurt) * this.r.range(0.7, 1.3);
      const d = this.d + this.v * T.cinderWarnS + 2, first = FEEL.firstMiss && !this.hid;
      const hz = { id: ++this.hid, d, off: clamp(this.off + (first ? 6 : this.r.range(-2, 2)), -this.K.w, this.K.w), r: T.cinderM, t: 0, warn: T.cinderWarnS * this.g.wind };
      this.hazards.push(this.at(hz.d, hz.off, hz)); this.g.emit('warn', { x: hz.x, z: hz.z });
    }
    for (const hz of this.hazards) {
      hz.t += dt;
      if (hz.t >= hz.warn && !hz.hit) { hz.hit = true; this.g.emit('cinder', { x: hz.x, y: hz.y, z: hz.z }); if (Math.hypot(hz.x - this.p.x, hz.z - this.p.z) < hz.r * T.hurtK + 0.4) this.hurt(T.cinderCost, 'Struck by falling fire', 'fire'); }
    }
    this.hazards = this.hazards.filter(hz => hz.t < hz.warn + 0.5);
  }

  ski(dt, I) {
    const g = this.g, slope = -(this.C.climb || 0);
    const tuck = I.mz > 0.3, brake = I.mz < -0.3 || I.alt;
    const cruise = this.pace * (tuck ? 1.25 : brake ? 0.55 : 1) * (1 + slope * 0.4);
    if (this.v < cruise) this.v = approach(this.v, cruise, T.skiAccel * dt); else this.v = approach(this.v, cruise, (brake ? 12 : 2.5) * dt);
    if (I.actP) {
      if (this.cd <= 0) { this.cd = T.pushCooldownS; this.v = Math.min(T.skiMaxMps, this.v + T.pushKick); this.hopV = 3.2; this.hop = 0.01; g.emit('push'); }
      else g.emit('deny');
    }
    if (this.hop > 0) { this.hop += this.hopV * dt; this.hopV -= 11 * dt; if (this.hop <= 0) { this.hop = 0; g.emit('land'); } }
    this.steerOn(dt, I.mx, T.skiSteer, T.skiGrip / 6, 0.8);
    this.p.k = -this.steer;
    this.collide(0.4);
    for (const gt of this.gates) if (!gt.got && this.d >= gt.d) {
      gt.got = true;
      if (Math.abs(this.off - gt.off) < T.gateM) { this.chain++; this.v = Math.min(T.skiMaxMps, this.v + T.gateBoost); g.add(T.scoreGate * Math.min(3, this.chain), this.chain > 1 ? `Clean line ×${this.chain}` : 'Clean line'); g.stats.gates++; g.emit('gate', { chain: this.chain, x: gt.x, z: gt.z }); }
      else this.chain = 0;
    }
  }

  drive(dt, I) {
  const g = this.g;
  let top = this.pace * (I.mz > 0.3 ? 1.2 : 1);
  const brake = I.mz < -0.3 || I.alt;
  // checkpoints: slow down to be waved through
  const gt = this.gates.find(c => !c.got && c.check);
  this.check = gt && gt.d - this.d < 70 ? gt : null;
  if (this.check && !gt.told) { gt.told = true; g.emit('check'); }
  if (this.hold > 0) { this.hold -= dt; top = 0; }
  if (I.actP) { if (this.cd <= 0 && this.str > 20) { this.cd = 3; this.surge = 1.5; this.str -= 20; g.emit('boost'); } else g.emit('deny'); }
  this.str = Math.min(100, this.str + 5 * dt);
  if (this.surge > 0) top *= 1.25;
  if (brake || this.hold > 0) this.v = approach(this.v, this.hold > 0 ? 0 : 4, T.driveBrake * dt);
  else this.v = approach(this.v, top, (this.v < top ? T.driveAccel : 6) * dt);
  this.steerOn(dt, I.mx, T.driveSteer, 0.8, 0.6);
  this.collide(this.veh.rad * 0.8);
  if (gt && this.d >= gt.d - 8) {
    gt.got = true; this.check = null;
    if (this.v <= T.checkMps * 1.3) { g.add(100, 'Papers in order'); this.hold = 1.2; g.emit('passed'); }
    else { this.inv = 0; this.hurt(10, 'Stopped by the inspectors', 'crash'); this.v = 5; g.emit('flagged'); }
  }
  // falling rock on the Kargav
  if (!this.s.car) {
    this.hzT -= dt;
    if (this.hzT <= 0 && this.progress > 0.1 && this.progress < 0.9) {
      this.hzT = 5 * this.r.range(0.8, 1.4);
      const warn = 1.8 * g.wind, d = this.d + this.v * warn, first = FEEL.firstMiss && !this.hid;
      const hz = { id: ++this.hid, d, off: first ? clamp(this.off + 5, -5, 5) : clamp(this.off, -4, 4), r: 2.6, t: 0, warn, rock: true };
      if (first && Math.abs(hz.off - this.off) < 4) hz.off = -this.off || -4;
      this.hazards.push(this.at(hz.d, hz.off, hz)); g.emit('warn', { x: hz.x, z: hz.z });
    }
    for (const hz of this.hazards) {
      hz.t += dt;
      if (hz.t >= hz.warn && !hz.hit) { hz.hit = true; g.emit('rockfall', { x: hz.x, y: hz.y, z: hz.z }); if (Math.hypot(hz.x - this.p.x, hz.z - this.p.z) < hz.r + 1) { if (this.hurt(T.crashCost, 'Buried by falling rock', 'crash')) this.v *= 0.5; } }
    }
    this.hazards = this.hazards.filter(hz => hz.t < hz.warn + 0.5);
  }
  }

  row(dt, I) {
    const g = this.g;
    const hv = this.rhythm(dt, I.actP || I.fwdP, T.rowBeatS, T.rowWindowS);
    this.duck = I.alt;
    if (hv > 0 && !this.duck) { this.v = Math.min(T.rowMaxMps, this.v + T.rowKick * (hv === 2 ? 1.2 : 1) * (0.8 + this.chain * 0.05)); this.stroke = 1; g.add(hv === 2 ? T.scorePerfect : T.scoreHeave); if (hv === 2) g.stats.perfect++; g.emit('stroke', { perfect: hv === 2, chain: this.chain }); }
    else if (hv < 0) { this.v = Math.min(T.rowMaxMps, this.v + 1); this.stroke = 0.6; g.emit('miss'); }
    if (I.mz > 0.3 && !this.duck) this.v = Math.max(this.v, damp(this.v, 3.6, 2, dt));
    this.v *= Math.exp(-T.rowDrag * (this.duck ? 1.6 : 1) * dt);
    this.stroke = Math.max(0, this.stroke - dt * 1.2);
    this.oph = (this.oph || 0) + dt * (0.3 + this.stroke); this.p.ph = this.oph; this.p.k = this.duck ? 1 : 0;
    this.steerOn(dt, I.mx, T.rowSteer, 0.5, 0.9);
    this.collide(0.8);
    // the sonic gun on the pier
    if (this.progress > 0.25 && this.progress < 0.85) {
      const G = this.gust; G.t -= dt;
      if (G.t <= 0) {
        if (G.st === 'calm') { G.st = 'warn'; G.t = T.sonicWarnS * g.wind; g.emit('sonicWarn'); }
        else { G.st = 'calm'; G.t = T.sonicEveryS * this.r.range(0.8, 1.2); g.emit('sonic', { hit: !this.duck }); if (this.duck) g.add(T.scorePerfect * 2, 'Kept low'); else { this.hurt(T.sonicCost, 'The sonic gun found you', 'sonic'); this.v *= 0.3; } }
      }
    } else this.gust.st = 'calm';
  }

  march(dt, I) {
    const g = this.g;
    this.slot += this.pace * dt;
    const hv = this.rhythm(dt, I.actP, T.marchBeatS * 2, T.heaveWindowS);
    if (hv > 0) { g.add(hv === 2 ? T.scorePerfect : T.scoreHeave); if (hv === 2) g.stats.perfect++; g.emit('heave', { perfect: hv === 2, chain: this.chain, step: true }); }
    else if (hv < 0) g.emit('miss');
    // the procession sways; keep to your place in it
    this.slotOff = Math.sin(this.slot * 0.09) * 1.8 - 0.6;
    const err = this.slot - this.d;
    this.v = damp(this.v, clamp(this.pace + I.mz * 1.6 + (Math.abs(err) > 4 ? err * 0.8 : 0), 0.5, 6), 5, dt);
    this.d += this.v * dt; this.off = clamp(this.off + I.mx * 2.4 * dt, -3.5, 3.5); this.h = damp(this.h, I.mx * 0.4, 6, dt);
    this.keep = Math.hypot(this.off - this.slotOff, this.d - this.slot) < T.marchZoneM;
    if (this.keep) { this.inStep += dt; if (this.inStep > 2) { this.inStep = 0; g.add(20); } }
    if (!this.sun && this.progress > 0.3) { this.sun = true; g.setMood('sunbreak'); }
    if (!this.horns && this.progress > 0.55) { this.horns = true; g.emit('sfx', { n: 'gossiwor' }); }
  }

  // sledges, partners and everyone else on the road
  follow(dt) {
    const p = this.p, snap = this.snap || !dt; this.snap = false;
    if (this.sl) {
      const sl = this.sl;
      if (snap || sl.init !== true) { sl.x = p.x - Math.sin(p.yaw) * sl.gap; sl.z = p.z - Math.cos(p.yaw) * sl.gap; sl.init = true; }
      const dx = p.x - sl.x, dz = p.z - sl.z, d = Math.hypot(dx, dz) || 1;
      if (d > sl.gap) { sl.x = p.x - dx / d * sl.gap; sl.z = p.z - dz / d * sl.gap; }
      sl.yaw = Math.atan2(dx, dz); sl.y = this.L.height(sl.x, sl.z);
    }
    for (const pr of this.props) {
      if (pr.on) { pr.x = pr.on.x; pr.y = pr.on.y + pr.dy; pr.z = pr.on.z; pr.yaw = pr.on.yaw; }
      if (pr.lead !== undefined) { const d = (this.k === 'march' ? this.slot : this.d) + pr.lead; this.at(d, 0, pr); pr.yaw = Math.PI - this.bend(d); }
    }
    for (const a of this.crew) {
      const ox = a.x, oz = a.z;
      if (a.role === 'mate') {
        if (this.k === 'ski') {
          const want = this.d + (this.s.course === 'border' ? 9 : 5 + Math.sin(this.t * 0.3) * 4);
          a.md = snap ? want : a.md + (this.v + (want - a.md) * 0.8) * dt;
          const mo = this.line(a.md, clamp(this.off + 3.5, -this.K.w + 1, this.K.w - 1));
          const prev = a.mo; a.mo = snap ? mo : damp(a.mo, mo, 1.5, dt); a.k = clamp(-(a.mo - prev) * 20, -1, 1);
          this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(a.md);
        } else if (this.s.storm) { this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(a.md); }
        else if (this.sl) {
          if (this.camp) { a.x = p.x + 1.6; a.z = p.z - 0.5; a.yaw = -2; }
          else { a.x = this.sl.x - Math.sin(this.sl.yaw) * 2.05; a.z = this.sl.z - Math.cos(this.sl.yaw) * 2.05; a.yaw = this.sl.yaw; a.k = p.k; }
          a.y = this.L.height(a.x, a.z);
        }
      } else if (a.role === 'lead') {
        const want = this.d + a.lead; a.md = snap ? want : Math.max(a.md, a.md + (this.v + (want - a.md)) * dt);
        a.mo = snap ? a.lo : damp(a.mo, this.line(a.md, a.lo), 1.5, dt); this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(a.md);
      } else if (a.role === 'guide') { this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(a.md); a.k = 0.5;
      } else if (a.role === 'chaser') {
        a.md = this.d - this.gap + a.lead; a.mo = snap ? this.off + a.lo : damp(a.mo, this.off + a.lo, 2, dt); this.at(a.md, a.mo, a); a.yaw = Math.PI - this.bend(Math.max(0, a.md));
      } else if (a.role === 'parade') { this.at(this.slot + a.lead, a.fixed ? a.lo : a.lo + (this.slotOff || 0) * 0.6 + 0.4, a); a.yaw = Math.PI; }
      else if (a.role === 'crowd') { while (a.md < this.d - 12) a.md += 60; this.at(a.md, a.mo, a); a.yaw = a.mo > 0 ? -Math.PI / 2 : Math.PI / 2; }
      a.speed = snap || a.role === 'crowd' ? 0 : damp(a.speed, Math.hypot(a.x - ox, a.z - oz) / dt, 10, dt);
      if (a.role === 'mate' && this.sl && !this.camp) a.speed = this.v;
    }
    for (const pr of this.props) if (pr.tow) { const a = pr.tow; pr.x = a.x - Math.sin(a.yaw) * 3.3; pr.z = a.z - Math.cos(a.yaw) * 3.3; pr.y = this.L.height(pr.x, pr.z); pr.yaw = a.yaw; pr.hide = a.hidden; }
  }
}
