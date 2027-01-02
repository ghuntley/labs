// The command simulations: fleets of light manoeuvring over a dark field.
// Play happens on the x/z plane; height is only for show. The player's side starts at +z.
import { Engine } from './engine.js';
import { T, FEEL } from './tuning.js';
import { clamp, damp, lerp, wrap, rng } from './util.js';

export const FIELD = { x: 60, z: 42 };
const M_probe = f => f.M.probe && !f.probing && !f.kills && !f.arming && !f.shots.length && f.ready('doctor');
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Each squadron leader fights in their own way.
export const LEADERS = {
  alai: { name: 'Alai', color: 0x50b0ff, big: 1.3, note: 'Strongest with a large force' },
  bean: { name: 'Bean', color: 0x60f0c0, small: 1.6, speed: 1.3, note: 'Fast and deadly with a few ships' },
  dink: { name: 'Dink', color: 0xa0a0ff, guard: 0.7, note: 'Steady under fire' },
  petra: { name: 'Petra', color: 0xffb060, range: 1.35, note: 'Longest reach' },
  tom: { name: 'Tom', color: 0xff7080, dmg: 1.25, speed: 1.15, note: 'Reckless charge' },
  shen: { name: 'Shen', color: 0xd0a0ff, guard: 0.8, note: 'Holds the line' },
  one: { name: 'Fighter 1', color: 0x50b0ff }, two: { name: 'Fighter 2', color: 0x60f0c0 }, three: { name: 'Fighter 3', color: 0xa0a0ff }, four: { name: 'Fighter 4', color: 0xffb060 },
  red: { name: 'Red wing', color: 0xff9070 }, blue: { name: 'Blue wing', color: 0x70b0ff }, gold: { name: 'Gold wing', color: 0xffd070 },
};

// squads: [leader, ships]. waves: [{ at, groups: [[x, z, n, kind]] }]
// kinds: swarm (closes in), hold (guards its post), globe, spread, flank, heavy
export const MISSIONS = {
  arcade: { mode: 'pilot', trap: true, need: 14, chase: true },
  duel: { mode: 'pilot', fuel: true, rocks: 7, need: 16, boost: true },
  squadron: { mode: 'command', hp: 5, squads: [['one', 3], ['two', 3], ['three', 3], ['four', 3]], beacons: [[-38, -10], [0, -26], [38, -10]], need: 2, abil: ['focus'],
    waves: [{ at: 0, groups: [[-38, -16, 8, 'hold'], [0, -30, 11, 'hold'], [38, -16, 8, 'hold']] }, { at: 25, groups: [[0, -40, 7, 'swarm']] }, { at: 50, groups: [[-55, -30, 5, 'flank'], [55, -30, 5, 'flank']] }] },
  queen: { mode: 'find', rounds: 3 },
  archive: { mode: 'command', squads: [['red', 12], ['blue', 12], ['gold', 10]], abil: ['focus', 'scatter'],
    waves: [{ at: 0, groups: [[0, -28, 10, 'decoy'], [-40, -30, 10, 'flank']] }, { at: 30, groups: [[35, -32, 20, 'swarm']] }, { at: 60, groups: [[-30, -34, 12, 'decoy'], [40, -20, 12, 'flank']] }] },
  drill: { mode: 'command', squads: [['alai', 16], ['dink', 10], ['bean', 4]], abil: ['focus', 'scatter'], beacons: [[44, -28]], need: 1, clear: true,
    waves: [{ at: 0, groups: [[-20, -28, 20, 'swarm'], [44, -30, 5, 'hold']] }, { at: 28, groups: [[-45, -30, 12, 'flank'], [10, -38, 10, 'swarm']] }, { at: 60, groups: [[-10, -36, 16, 'mass']] }] },
  globe: { mode: 'command', squads: [['alai', 14], ['dink', 12], ['bean', 10]], abil: ['doctor', 'focus', 'scatter'],
    probe: 14, waves: [{ at: 0, groups: [[0, -18, 72, 'globe']] }] },
  belt: { mode: 'command', squads: [['alai', 12], ['petra', 10], ['bean', 6], ['dink', 10]], abil: ['doctor', 'focus', 'scatter'], rocks: 12, mines: 9, lossAt: 0.12,
    waves: [{ at: 0, groups: [[-40, -25, 12, 'spread'], [0, -32, 12, 'spread'], [40, -25, 12, 'spread']] }, { at: 40, groups: [[-50, 0, 12, 'flank'], [50, -10, 12, 'flank']] }, { at: 80, groups: [[0, -36, 18, 'mass']] }] },
  collapse: { mode: 'command', squads: [['petra', 14], ['alai', 14], ['shen', 10], ['dink', 10]], abil: ['doctor', 'focus', 'scatter'], collapse: 14,
    waves: [{ at: 0, groups: [[-40, -28, 18, 'swarm'], [20, -32, 16, 'spread']] }, { at: 14, groups: [[-55, -5, 14, 'swarm']] }, { at: 40, groups: [[30, -36, 22, 'mass']] }, { at: 75, groups: [[-30, -36, 14, 'spread'], [40, -20, 14, 'swarm']] }] },
  final: { mode: 'final', squads: [['alai', 24], ['petra', 20], ['dink', 20], ['bean', 16]], abil: ['doctor', 'scatter', 'regroup'], planet: { x: 0, z: -24, r: 9 } },
  coop: { mode: 'command', squads: [['alai', 14], ['petra', 12], ['dink', 12], ['bean', 8]], abil: ['doctor', 'focus', 'scatter'], endless: true, waves: [] },
};
export const ABIL = { doctor: 'Doctor Device', focus: 'Focus fire', scatter: 'Scatter', regroup: 'Regroup', relief: 'Relieve Petra', trap: 'Lay trap', boost: 'Boost' };

export class Fleet extends Engine {
  constructor(g, def) {
    super(g, def);
    const M = this.M = MISSIONS[this.cfg.m] || MISSIONS.globe;
    this.name = this.cfg.m; this.mode = M.mode; this.quick = g.quick > 1;
    this.ships = []; this.squads = []; this.groups = []; this.rocks = []; this.mines = []; this.bolts = []; this.traps = []; this.beacons = []; this.chains = []; this.shots = [];
    this.id = 0; this.kills = 0; this.lost = 0; this.sel = -1; this.arming = false; this.cd = {}; this.cursor = { x: 0, z: 10 }; this.wave = 0; this.stage = 0; this.stageT = 0;
    this.abil = [...(M.abil || [])]; this.total = 0; this.spawned = 0; this.live = null; this.home = { x: g.p.x, y: g.p.y, z: g.p.z };
    if (this.cfg.seed !== undefined) this.r = rng(this.cfg.seed + 1);
    this.foeK = Math.sqrt(this.drain) * (this.quick ? 0.3 : 1); this.myK = this.quick ? 4 : 1;
    const r = this.r;
    for (let i = 0; i < (M.rocks || 0); i++) {
      for (let n = 0; n < 20; n++) { const o = { x: r.range(-52, 52), y: 0, z: r.range(-32, 20), r: r.range(2.5, 5), seed: r() * 10 }; if (Math.hypot(o.x, o.z - 20) > 12 && !this.rocks.some(q => d2(q, o) < q.r + o.r + 6)) { this.rocks.push(o); break; } }
    }
    for (let i = 0; i < (M.mines || 0); i++) {
      for (let n = 0; n < 20; n++) { const o = { id: ++this.id, x: r.range(-50, 50), y: 0, z: r.range(-30, 12), seen: false, t: -1 }; if (!this.rocks.some(q => d2(q, o) < q.r + 3)) { this.mines.push(o); break; } }
    }
    if (this.mode === 'pilot') this.setupPilot();
    else if (this.mode === 'find') { this.round = 0; this.setupFind(); }
    else this.setupCommand();
    this.place();
  }
  end() { Object.assign(this.g.p, this.home); }
  place() { const c = this.me || this.squads[Math.max(0, this.sel)] || this.cursor; this.g.p.x = c.x; this.g.p.y = 0; this.g.p.z = c.z; }
  ship(side, x, z, o = {}) { const s = { id: ++this.id, side, x, y: this.r.range(-1.5, 1.5), z, vx: 0, vz: side ? 1 : -1, hp: 1, max: 1, fire: this.r() * 1.5, tgt: null, ...o }; this.ships.push(s); return s; }

  // ================================================================ piloting
  setupPilot() {
    const M = this.M;
    this.me = this.ship(0, 0, 20, { me: true, hp: 1, y: 0 }); this.heading = Math.PI; this.fireT = 0;
    this.lives = this.maxLives = Math.max(3, 6 + this.D.lives + Math.min(3, this.g.fails));
    this.abil = [M.trap ? 'trap' : 'boost']; this.fuel = 1; this.spawnT = 1; this.mercy = 0; this.boostT = 0; this.need = M.need; this.cells = [];
    this.dest = null;
  }
  pilotHurt() {
    if (this.mercy > 0 || this.over) return;
    this.mercy = T.mercyS * 1.5; this.bad(); this.emit('hurt', { why: 'Hit' });
    if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
    if (!this.g.god) this.lives--;
    if (this.lives <= 0) this.lose(this.M.trap ? 'Your ship was caught' : 'Your fighter was destroyed');
  }
  stepPilot(dt, inp) {
    const me = this.me, M = this.M, r = this.r;
    this.mercy -= dt; this.boostT -= dt; this.fireT -= dt;
    let mx = inp.mx || 0, mz = -(inp.mz || 0);
    if (inp.cmd?.k === 'tap' || inp.cmd?.k === 'drag') this.dest = { x: inp.cmd.x, z: inp.cmd.z };
    if (inp.cmd?.k === 'release') this.dest = null;
    if (Math.hypot(mx, mz) > 0.1) this.dest = null;
    else if (this.dest) { const d = d2(me, this.dest); if (d > 1.5) { mx = (this.dest.x - me.x) / d; mz = (this.dest.z - me.z) / d; } }
    const m = Math.hypot(mx, mz);
    if (inp.cmd?.k === 'abil' || inp.altP || (M.trap && inp.actP)) this.use(0);
    const sp = T.pilotMps * (this.boostT > 0 ? 1.7 : 1) * (this.fuel <= 0 ? 0.5 : 1);
    // in the arcade the ship never stops
    const go = M.chase ? 1 : Math.min(1, m);
    if (m > 0.1) this.heading = wrap(this.heading + clamp(wrap(Math.atan2(mx, mz) - this.heading), -T.pilotTurnPerS * dt * 1.4, T.pilotTurnPerS * dt * 1.4));
    const tx = M.chase ? Math.sin(this.heading) * sp : mx * sp * (m > 1 ? 1 / m : 1), tz = M.chase ? Math.cos(this.heading) * sp : mz * sp * (m > 1 ? 1 / m : 1);
    me.vx = damp(me.vx, tx, M.chase ? 8 : 6, dt); me.vz = damp(me.vz, tz, M.chase ? 8 : 6, dt);
    me.x += me.vx * dt; me.z += me.vz * dt;
    if (M.chase && (Math.abs(me.x) > FIELD.x - 4 || Math.abs(me.z) > FIELD.z - 4) && me.vx * me.x + me.vz * me.z > 0) this.heading = wrap(this.heading + clamp(wrap(Math.atan2(-me.x, -me.z) - this.heading), -9 * dt, 9 * dt));
    me.x = clamp(me.x, -FIELD.x, FIELD.x); me.z = clamp(me.z, -FIELD.z, FIELD.z);
    if (this.avoid(me, 1) && Math.hypot(me.vx, me.vz) > 8) this.pilotHurt();
    if (M.fuel) {
      this.fuel = Math.max(0, this.fuel - T.fuelPerS * dt * (0.4 + go) * this.drain);
      if (this.cells.length < 1 && this.fuel < 0.7) this.cells.push({ id: ++this.id, x: r.range(-40, 40), y: 0, z: r.range(-28, 28) });
      for (const c of this.cells) if (d2(c, me) < 4) { c.gone = true; this.fuel = Math.min(1, this.fuel + 0.5); this.emit('pick', { k: c, streak: 1 }); }
      this.cells = this.cells.filter(c => !c.gone);
    }
    // arrivals
    const foes = this.ships.filter(s => s.side === 1);
    this.spawnT -= dt;
    const cap = Math.round((M.chase ? 5 : 3) + this.progress * (M.chase ? 3 : 2));
    if (this.spawnT <= 0 && foes.length < cap && this.spawned < this.need + (M.chase ? 6 : 0)) {
      this.spawnT = M.chase ? 0.9 : 1.6;
      const a = r() * 6.283, x = clamp(me.x + Math.cos(a) * 45, -FIELD.x, FIELD.x), z = clamp(me.z + Math.sin(a) * 45, -FIELD.z, FIELD.z);
      if (Math.hypot(x - me.x, z - me.z) > 25) { this.spawned++; this.ship(1, x, z, { hp: 1, fire: r.range(1.5, 3), ph: r() * 6, y: 0 }); }
      else this.spawnT = 0.1;
    }
    let near = null, nd = 40;
    for (const f of foes) {
      const d = d2(f, me) || 1; if (d < nd) { nd = d; near = f; }
      let ux = (me.x - f.x) / d, uz = (me.z - f.z) / d, v;
      if (M.chase) { v = T.pilotMps * (0.62 + 0.12 * Math.sin(f.ph)) * this.pace; ux += me.vx * 0.03; uz += me.vz * 0.03; }
      else { v = 9 * this.pace; const k = d < 16 ? -0.6 : d < 24 ? 0 : 1, s = f.id % 2 ? 1 : -1; [ux, uz] = [ux * k - uz * s * 0.8, uz * k + ux * s * 0.8]; }
      const l = Math.hypot(ux, uz) || 1;
      f.vx = damp(f.vx, ux / l * v, 2.2, dt); f.vz = damp(f.vz, uz / l * v, 2.2, dt);
      f.x = clamp(f.x + f.vx * dt, -FIELD.x, FIELD.x); f.z = clamp(f.z + f.vz * dt, -FIELD.z, FIELD.z); this.avoid(f, 1);
      if (M.chase) { if (d < 1.6) { this.pilotHurt(); f.vx = -f.vx * 2; f.vz = -f.vz * 2; f.x -= ux * 3; f.z -= uz * 3; } }
      else {
        f.fire -= dt * this.pace; f.wind = f.fire < 0.6 && d < 34;
        if (f.fire <= 0) { f.fire = r.range(2.8, 4); if (d < 34) { const s = 18, lead = 0.5, off = FEEL.firstMiss && !f.shot ? 5 : r.range(-1.5, 1.5); f.shot = true; const ax = me.x + me.vx * d / s * lead - f.x + off, az = me.z + me.vz * d / s * lead - f.z - off, al = Math.hypot(ax, az) || 1; this.bolts.push({ side: 1, x: f.x, z: f.z, vx: ax / al * s, vz: az / al * s, t: 2.4 }); this.emit('zap', { foe: true }); } }
      }
    }
    if (!M.chase && this.fireT <= 0 && (inp.act || (near && inp.auto))) {
      this.fireT = T.pilotFireS;
      const a = near ? Math.atan2(near.x + near.vx * nd / T.pilotBoltMps - me.x, near.z + near.vz * nd / T.pilotBoltMps - me.z) : this.heading;
      this.bolts.push({ side: 0, x: me.x, z: me.z, vx: Math.sin(a) * T.pilotBoltMps, vz: Math.cos(a) * T.pilotBoltMps, t: 0.8 }); this.emit('zap', {});
    }
    for (const b of this.bolts) {
      b.t -= dt; b.x += b.vx * dt; b.z += b.vz * dt;
      if (this.rocks.some(q => d2(q, b) < q.r)) { b.t = 0; continue; }
      if (b.side) { if (d2(b, me) < 1.1) { b.t = 0; this.pilotHurt(); } }
      else for (const f of foes) if (!f.dead && d2(b, f) < 2.4) { b.t = 0; f.hp -= T.pilotDmg * this.boost * this.myK; f.flash = 0.1; if (f.hp <= 0) this.kill(f); break; }
    }
    for (const t of this.traps) {
      t.t += dt;
      for (const f of foes) if (!f.dead && t.n < T.trapMax && t.t > 0.3 && d2(f, t) < T.trapR) { this.kill(f); t.n++; if (t.n === 3) this.good(100, 'Triple trap', true); }
    }
    this.traps = this.traps.filter(t => t.t < 5 && t.n < T.trapMax); this.bolts = this.bolts.filter(b => b.t > 0);
    this.sweep();
    this.progress = Math.min(0.999, this.kills / this.need);
    if (this.kills >= this.need) this.win();
  }
  avoid(s, pad) {
    let hit = false;
    for (const q of this.rocks) { const d = d2(s, q), m = q.r + pad; if (d < m && d > 0.01) { s.x = q.x + (s.x - q.x) / d * m; s.z = q.z + (s.z - q.z) / d * m; hit = true; } }
    return hit;
  }
  kill(s, how) {
    if (s.dead) return; s.dead = true; s.hp = 0;
    if (s.side) { this.kills++; this.good(this.mode === 'pilot' ? T.scoreFreeze : T.scoreShip, '', false); }
    else { this.lost++; }
    this.emit('boom', { s, how, mine: !s.side });
  }
  sweep() { for (const s of this.ships) if (s.flash > 0) s.flash -= 1 / 60; if (this.ships.some(s => s.dead)) this.ships = this.ships.filter(s => !s.dead); }

  // ================================================================ finding the queen
  setupFind() {
    this.ships = []; const n = 26 + this.round * 10, r = this.r;
    this.qc = { x: r.range(-15, 15), z: r.range(-8, 8) }; this.qt = r() * 10; this.qseed = r() * 6;
    this.queen = this.ship(1, this.qc.x, this.qc.z, { queen: true });
    for (let i = 0; i < n; i++) { const ring = 1 + (i % 3), a = r() * 6.283; this.ship(1, 0, 0, { ring, a, rad: 7 + ring * 6 + r.range(-1.5, 1.5), w: (ring % 2 ? 1 : -1) * (0.5 - ring * 0.08) * (1 + this.round * 0.25) }); }
    this.cursor = { x: 0, z: 0 }; this.watch = 0; this.wrongT = 0;
    this.stepFind(0, {});
  }
  stepFind(dt, inp) {
    this.qt += dt; this.watch += dt; this.wrongT -= dt;
    const t = this.qt, q = this.queen, k = 0.25 + this.round * 0.08;
    const nx = Math.sin(t * k + this.qseed) * 26, nz = Math.sin(t * k * 1.7) * 10;
    q.vx = (nx - q.x) / (dt || 1); q.vz = (nz - q.z) / (dt || 1); if (!dt) { q.vx = 1; q.vz = 0; } q.x = nx; q.z = nz;
    for (const s of this.ships) {
      if (s.queen) continue;
      s.a += s.w * dt; const rad = s.rad * (1 + 0.12 * Math.sin(t + s.ring));
      const x = q.x + Math.cos(s.a) * rad, z = q.z + Math.sin(s.a) * rad * 0.8;
      s.vx = (x - s.x) / (dt || 1); s.vz = (z - s.z) / (dt || 1); s.x = x; s.z = z; s.y = Math.sin(s.a * 2) * 2;
    }
    this.moveCursor(dt, inp);
    const c = inp.cmd?.k === 'tap' ? inp.cmd : inp.actP ? this.cursor : null;
    if (c && this.wrongT <= 0) {
      let best = null, bd = 6; for (const s of this.ships) { const d = d2(s, c); if (d < bd) { bd = d; best = s; } }
      if (d2(q, c) < 3.5 * this.lenient) best = q;
      if (!best) { this.emit('deny'); return; }
      if (best === q) {
        this.round++; this.good(T.scoreQuiz * 2, 'Queen found', true); this.emit('found', { s: q });
        for (const s of this.ships) this.emit('boom', { s, how: 'still' });
        this.progress = Math.min(0.999, this.round / this.M.rounds);
        if (this.round >= this.M.rounds) this.win(); else this.setupFind();
      } else { this.bad(); this.wrongT = 1; best.flash = 1; this.emit('miss', { why: 'Only a worker' }); }
    }
    for (const s of this.ships) if (s.flash > 0) s.flash -= dt;
  }
  moveCursor(dt, inp) {
    if (inp.mx || inp.mz) { this.cursor.x = clamp(this.cursor.x + (inp.mx || 0) * 45 * dt, -FIELD.x, FIELD.x); this.cursor.z = clamp(this.cursor.z - (inp.mz || 0) * 45 * dt, -FIELD.z, FIELD.z); this.keyed = true; }
    if (inp.cmd?.k === 'hover') { this.cursor.x = inp.cmd.x; this.cursor.z = inp.cmd.z; this.keyed = false; }
  }

  // ================================================================ command
  setupCommand() {
    const M = this.M, n = M.squads.length;
    M.squads.forEach(([who, count], i) => {
      const x = (i - (n - 1) / 2) * (this.mode === 'final' ? 8 : 22), z = this.mode === 'final' ? 36 : 30;
      const q = { i, who, L: LEADERS[who], x, z, gx: x, gz: z, n0: count, ships: [], target: null, focus: 0, scatter: 0, down: false, owner: 0 };
      for (let k = 0; k < count; k++) { const [ox, oy, oz] = this.slot(k, count); q.ships.push(this.ship(0, x + ox, z + oz, { q, k, ox, oy, oz, y: oy, hp: M.hp || 1, max: M.hp || 1 })); }
      this.squads.push(q);
    });
    this.fleet0 = this.ships.length;
    this.beacons = (M.beacons || []).map(([x, z], i) => ({ i, x, z, y: 0, r: 7, k: 0, done: false }));
    this.waves = (M.waves || []).map(w => ({ ...w }));
    this.total = this.waves.reduce((s, w) => s + w.groups.reduce((a, g) => a + this.size(g[2]), 0), 0);
    this.sel = -1; // -1 commands every squadron
    if (M.probe) { this.probing = true; this.probed = 0; this.abil = []; }
    if (this.mode === 'final') {
      this.planet = { ...M.planet, y: 0, hp: 1 };
      const n2 = Math.round(260 * (this.cfg.lite || this.g.lite ? 0.6 : 1));
      const G = this.group(0, this.planet.z, 0, 'shell');
      for (let i = 0; i < n2; i++) { const a = i * 2.39996, y = 1 - 2 * (i + 0.5) / n2, rr = Math.sqrt(1 - y * y), R = 17 + (i % 5) * 2.2; G.ships.push(this.ship(1, 0, 0, { g: G, a, sy: y, rr, R, hp: 3, max: 3 })); }
      this.total = n2; this.orbit(0);
      this.abil = [];
      this.marks = [{ x: 0, z: 14 }];
    }
  }
  size(n) { return Math.max(2, Math.round(n * (this.D.pace < 1 ? 0.75 : this.D.pace > 1 ? 1.1 : 1) * (1 - this.ease * 0.5))); }
  slot(k, n) { const a = k * 2.39996, r = T.flSpreadM * 0.75 * Math.sqrt(k + 0.5); return [Math.cos(a) * r, Math.sin(k * 1.3) * 1.6, Math.sin(a) * r]; }
  group(x, z, n, kind) {
    const G = { id: ++this.id, x, z, hx: x, hz: z, kind, ships: [], n0: n, t: 0, side: x < 0 ? -1 : 1 };
    const spread = G.spread = kind === 'spread' ? 2.6 : kind === 'mass' ? 0.8 : 1.5;
    for (let k = 0; k < n; k++) {
      let [ox, oy, oz] = this.slot(k, n); ox *= spread; oz *= spread;
      if (kind === 'globe') { const y = 1 - 2 * (k + 0.5) / n, rr = Math.sqrt(1 - y * y), a = k * 2.39996; ox = Math.cos(a) * rr * 10; oy = y * 10; oz = Math.sin(a) * rr * 10; }
      G.ships.push(this.ship(1, x + ox, z + oz, { g: G, ox, oy, oz, y: oy }));
    }
    if (kind === 'globe') G.ships.push(this.ship(1, x, z, { g: G, ox: 0, oy: 0, oz: 0, y: 0, core: true, hp: 4, max: 4 }));
    this.groups.push(G); this.spawned += G.ships.length;
    return G;
  }
  get alive() { return this.squads.filter(q => q.ships.length); }
  mineQ(q) { return !this.live || q.owner === this.live.seat || (!q.owner && this.live.host); }
  get chosen() { const a = this.alive.filter(q => this.mineQ(q) && !q.down); return this.sel < 0 ? a : a.filter(q => q.i === this.sel); }

  // A tap on the field: choose a squadron, attack a group, or move.
  tap(x, z, force) {
    const p = { x, z };
    if (this.arming) { this.arming = false; this.doctor(x, z); return; }
    let q = null, qd = T.flPickM; for (const s of this.alive) { const d = d2(s, p); if (d < qd && this.mineQ(s)) { qd = d; q = s; } }
    let G = null, gd = T.flOrderM + 2; for (const g of this.groups) { if (g.kind === 'shell') continue; const d = d2(g, p) - Math.sqrt(g.ships.length); if (d < gd) { gd = d; G = g; } }
    if (q && !force && (!G || qd < gd)) { if (q.down) { this.relieve(); return; } this.select(this.sel === q.i ? -1 : q.i); return; }
    this.order(x, z, G);
  }
  select(i) { const q = this.squads[i]; if (i >= 0 && (!q || !q.ships.length || !this.mineQ(q))) { this.emit('deny'); return; } if (q?.down) { this.relieve(); return; } this.sel = i; this.emit('select', { i }); }
  order(x, z, G = null) {
    const list = this.chosen; if (!list.length) { this.emit('deny'); return; }
    if (this.mode === 'final' && this.stage !== 0 && this.stage !== 3) { if (this.stage < 3) { this.emit('deny'); return; } }
    list.forEach((q, i) => {
      const off = (i - (list.length - 1) / 2) * (this.mode === 'final' ? 5 : 11), tight = !G && this.mode !== 'final', a = i / list.length * 6.283, rr = tight && list.length > 1 ? 5 : 0;
      q.gx = clamp(tight ? x + Math.cos(a) * rr : (G ? G.x : x) + off, -FIELD.x, FIELD.x); q.gz = clamp(tight ? z + Math.sin(a) * rr : G ? G.z : z, -FIELD.z, FIELD.z); q.target = G; q.off = off;
    });
    this.emit('order', { x: G ? G.x : x, z: G ? G.z : z, attack: !!G });
    this.live?.order(list);
  }
  ready(a) { return !(this.cd[a] > 0); }
  use(i) {
    const a = typeof i === 'string' ? i : this.abil[i]; if (!a) return;
    if (!this.ready(a)) { this.emit('deny'); return; }
    switch (a) {
      case 'trap': this.traps.push({ id: ++this.id, x: this.me.x, y: 0, z: this.me.z, t: 0, n: 0 }); this.cd.trap = T.trapCdS; this.emit('trap'); break;
      case 'boost': this.boostT = 1.2; this.cd.boost = 4; this.mercy = Math.max(this.mercy, 0.5); this.emit('dash'); break;
      case 'doctor':
        if (this.mode === 'final') { this.doctor(this.planet.x, this.planet.z); break; }
        this.arming = !this.arming; this.emit('arm', { on: this.arming }); break;
      case 'focus': for (const q of this.chosen) q.focus = T.focusS; this.cd.focus = T.focusCdS; this.emit('ability', { a }); this.live?.ability(a); break;
      case 'scatter':
        for (const q of this.mode === 'final' ? this.alive : this.chosen) q.scatter = T.scatterS;
        this.cd.scatter = T.scatterCdS; this.emit('ability', { a }); this.live?.ability(a);
        if (this.mode === 'final') this.next(2);
        break;
      case 'regroup': this.next(3); break;
      case 'relief': this.relieve(); break;
    }
  }
  relieve() {
    const q = this.squads.find(s => s.down); if (!q) return;
    q.down = false; q.who = 'tom'; q.L = LEADERS.tom; q.focus = T.focusS; this.abil = this.abil.filter(a => a !== 'relief');
    this.signal('save'); this.emit('ability', { a: 'relief' }); this.saved = this.t;
  }
  // How many ships a shot at this point would take with it.
  chainFrom(x, z) {
    let first = null, bd = 9; for (const s of this.ships) if (s.side && !s.dead) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; first = s; } }
    if (!first) return [];
    const globe = first.g?.kind === 'globe', R = T.doctorChainM * (globe ? 1.8 : 1), max = globe ? 999 : T.doctorMax, out = [first], seen = new Set([first]);
    const foes = this.ships.filter(s => s.side && !s.dead);
    for (let i = 0; i < out.length && out.length < max; i++) for (const s of foes) if (out.length < max && !seen.has(s) && Math.hypot(s.x - out[i].x, (s.y - out[i].y) * 0.6, s.z - out[i].z) < R) { seen.add(s); out.push(s); }
    return out;
  }
  doctor(x, z) {
    const from = this.alive.slice().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (!from) return;
    if (this.mode === 'final') { this.shots.push({ x0: from.x, z0: from.z, x, z, t: 0, planet: true }); this.cd.doctor = 99; this.abil = []; this.emit('doctor'); this.signal('dive'); this.next(5); return; }
    const c = this.chainFrom(x, z);
    if (!c.length) { this.emit('deny'); this.emit('miss', { why: 'No ships there' }); return; }
    this.cd.doctor = T.doctorCdS; this.launch(from, c[0]);
    this.live?.doctor(c[0].x, c[0].z);
  }
  launch(from, s) { this.shots.push({ x0: from.x, z0: from.z, x: s.x, z: s.z, t: 0, s }); this.emit('doctor'); }
  stepShots(dt) {
    for (const s of this.shots) {
      s.t += dt / T.doctorFlyS; if (s.s && !s.s.dead) { s.x = s.s.x; s.z = s.s.z; }
      if (s.t >= 1 && !s.done) {
        s.done = true;
        if (s.planet) { this.burst = 0; this.emit('planetburst'); continue; }
        const list = this.chainFrom(s.x, s.z);
        this.emit('field', { x: s.x, z: s.z, n: list.length });
        if (this.live?.mirror) continue; // the host decides what the chain takes
        if (list.length >= 8) { this.signal('chain'); this.good(T.scoreChain * list.length, `Chain of ${list.length}`, true); }
        list.forEach((f, i) => this.chains.push({ f, t: i * Math.min(T.doctorHopS, 1.6 / list.length), from: i ? list[Math.max(0, i - 1 - (i % 3))] : f }));
        for (const f of list) f.doomed = true;
      }
    }
    this.shots = this.shots.filter(s => !s.done);
    for (const c of this.chains) { c.t -= dt; if (c.t <= 0) { this.emit('hop', { a: c.from, b: c.f }); this.kill(c.f, 'chain'); } }
    this.chains = this.chains.filter(c => c.t > 0);
  }

  power(q) {
    const L = q.L, n = q.ships.length; let k = (L.dmg || 1) * this.boost * this.myK * (this.M.hp ? this.M.hp * 0.6 : 1);
    if (L.big && n >= 10) k *= L.big; if (L.small && n <= 8) k *= L.small; if (q.focus > 0) k *= T.focusK; if (q.down) k = 0; if (q.scatter > 0) k *= 0.5;
    return k;
  }

  stepCommand(dt, inp) {
    const M = this.M;
    this.moveCursor(dt, inp);
    const c = inp.cmd;
    if (c) {
      if (c.k === 'tap') this.tap(c.x, c.z, c.force);
      else if (c.k === 'sel') this.select(c.i);
      else if (c.k === 'abil') this.use(c.i);
      else if (c.k === 'next') { const a = this.alive.filter(q => this.mineQ(q)); const j = a.findIndex(q => q.i === this.sel); this.select(j + 1 < a.length ? a[j + 1].i : -1); }
      else if (c.k === 'doctor') this.doctor(c.x, c.z);
    }
    if (inp.actP) this.tap(this.cursor.x, this.cursor.z);
    if (inp.altP) { if (this.arming) { this.arming = false; this.emit('arm', { on: false }); } else this.select(-1); }

    // reinforcements
    const foesLeft = this.ships.reduce((n, s) => n + s.side, 0);
    if (this.live?.mirror) { this.live.follow(dt); for (const q of this.squads) this.stepSquad(q, dt); for (const G of this.groups) this.drift(G, dt); this.combat(dt); this.stepShots(dt); this.tidy(); this.progress = Math.min(0.999, Math.max(0, this.wave - 1) / 5); return; }
    if (M.endless && !foesLeft && !this.chains.length) {
      this.wave++; const w = this.wave, n = 18 + w * 9, kinds = ['swarm', 'mass', 'flank', 'spread', 'globe'], parts = 1 + Math.min(2, w >> 1);
      if (w > 5) { this.finishWaves(true); return; }
      for (let i = 0; i < parts; i++) { const kind = kinds[(w + i) % kinds.length]; this.group(parts === 1 ? this.r.range(-20, 20) : (i / (parts - 1) - 0.5) * 70 + this.r.range(-8, 8), -34, Math.round(n / parts), kind === 'globe' ? 'mass' : kind); }
      this.total = this.spawned;
      if (w > 1) {
        for (const q of this.squads) {
          if (!q.ships.length) { q.x = q.gx = (q.i - 1.5) * 22; q.z = q.gz = 30; q.target = null; }
          const add = Math.min(q.n0 - q.ships.length, Math.ceil(q.n0 * 0.5));
          for (let k = 0; k < add; k++) this.reinforce(q);
        }
        this.good(200, `Wave ${w - 1} held`);
      }
      this.emit('wave', { n: w });
    }
    while (this.waves.length && ((this.t >= this.waves[0].at && foesLeft < 30) || (foesLeft < 4 && this.t > 3))) {
      const w = this.waves.shift(); for (const [x, z, n, k] of w.groups) this.group(x, z, this.size(n), k);
      if (this.wave++) this.emit('wave', { n: this.wave });
      break;
    }
    if (this.probing) {
      const G = this.groups[0], near = G && this.alive.some(q => d2(q, G) < 26);
      this.probed += dt * (near ? 1 : 0.3) * (this.quick ? 6 : 1);
      if (this.probed >= M.probe) { this.probing = false; this.abil = [...M.abil]; this.emit('stage', { n: 1 }); this.emit('wave', { n: 2, quiet: true }); }
    }
    if (M.collapse && this.t > M.collapse && !this.collapsed) {
      this.collapsed = true; const q = this.squads[0];
      if (q.ships.length) { q.down = true; q.target = null; if (this.sel === 0) this.sel = -1; this.abil.push('relief'); this.signal('collapse'); this.emit('collapse', { q }); }
    }
    if (this.collapsed && !this.saved && this.t > M.collapse + 20) this.relieve();

    for (const q of this.squads) this.stepSquad(q, dt);
    for (const G of this.groups) this.stepGroup(G, dt);
    this.combat(dt);
    for (const m of this.mines) {
      const near = this.ships.some(s => !s.side && d2(s, m) < 14); if (near && !m.seen) { m.seen = true; this.emit('mine', { m }); }
      if (m.t < 0 && this.ships.some(s => !s.side && d2(s, m) < T.mineR * 0.8)) { m.t = 1.2; this.emit('warn'); }
      if (m.t >= 0 && (m.t -= dt) < 0) { m.gone = true; this.emit('blast', { m }); for (const s of this.ships) if (d2(s, m) < T.mineR + 1) this.hit(s, s.side ? 2 : 1.2 * this.foeK); }
    }
    this.mines = this.mines.filter(m => !m.gone);
    this.stepShots(dt); this.tidy();

    for (const b of this.beacons) {
      if (b.done) continue;
      const mine = this.ships.some(s => !s.side && d2(s, b) < b.r + 2), theirs = this.ships.some(s => s.side && d2(s, b) < b.r + 3);
      b.held = mine && !theirs; b.contested = mine && theirs;
      if (b.held) { b.k += dt / 6 * (this.quick ? 3 : 1); if (b.k >= 1) { b.k = 1; b.done = true; this.good(200, 'Objective taken', true); this.emit('captured', { b }); } }
    }
    if (this.lost >= this.fleet0 * (M.lossAt || 0.25)) this.signal('loss');
    const got = this.beacons.filter(b => b.done).length, cleared = !this.waves.length && !this.groups.length;
    const left = this.ships.reduce((n, s) => n + (s.side ? 0 : 1), 0);
    if (M.endless) this.progress = Math.min(0.999, (this.wave - 1) / 5);
    else if (M.beacons && !M.clear) { this.progress = Math.min(0.999, this.beacons.reduce((s, b) => s + b.k, 0) / M.need); if (got >= M.need) this.win(); }
    else { const base = M.probe ? 0.4 * Math.min(1, this.probed / M.probe) : 0; this.progress = Math.min(0.999, base + (this.kills / Math.max(1, this.total)) * (M.probe ? 0.6 : M.clear ? 0.8 : 1) + (M.clear ? got / M.need * 0.2 : 0)); if (cleared && (!M.clear || got >= M.need)) { if (left > this.fleet0 * 0.8) this.good(200, 'Fleet intact', true); this.win(); } }
    if (!left && !this.over) {
      if (M.endless) this.finishWaves(false);
      else if (this.g.god) this.win(); else this.lose('The fleet is lost');
    }
  }
  finishWaves(won) { if (this.over) return; this.result = { a: Math.max(0, Math.min(5, this.wave - 1)), won, kills: this.kills }; if (won) this.win(); else { this.over = 'won'; this.progress = 1; } }
  reinforce(q) { const [ox, oy, oz] = this.slot(q.ships.length, q.n0); q.ships.push(this.ship(0, q.x + ox, q.z + oz, { q, k: q.n0 + this.id, ox, oy, oz, y: oy })); }
  // A mirrored group only keeps station around the point the host reports.
  drift(G, dt) {
    G.t += dt; const rot = Math.sin(G.t * 0.3) * 0.4, c = Math.cos(rot), sn = Math.sin(rot);
    for (const s of G.ships) this.fly(s, G.x + (s.ox * c - s.oz * sn), s.oy, G.z + (s.ox * sn + s.oz * c), T.flFoeMps * 1.8 + 4, dt);
  }
  tidy() {
    this.sweep();
    for (const q of this.squads) if (q.ships.some(s => s.dead)) { q.ships = q.ships.filter(s => !s.dead); q.ships.forEach((s, i) => { [s.ox, s.oy, s.oz] = this.slot(i, 0); }); if (!q.ships.length) { this.emit('wiped', { q }); this.bad(); if (this.sel === q.i) this.sel = -1; if (q.down) { q.down = false; this.abil = this.abil.filter(a => a !== 'relief'); this.signal('save'); this.saved = this.t; } } }
    for (const G of this.groups) if (G.ships.some(s => s.dead)) { G.ships = G.ships.filter(s => !s.dead); if (G.kind !== 'shell' && (G.kind !== 'globe' || G.ships.length < 12)) G.ships.forEach((s, i) => { const [x, y, z] = this.slot(i, 0); s.ox = x * G.spread; s.oy = y; s.oz = z * G.spread; }); }
    this.groups = this.groups.filter(G => G.ships.length);
  }
  hit(s, n) {
    if (s.dead) return;
    if (!s.side) { n *= (s.q.L.guard || 1) * (s.q.scatter > 0 ? 0.35 : 1); if (this.mode === 'final' && this.ships.length && this.lost > this.fleet0 * 0.7) n = 0; }
    s.hp -= n; s.flash = 0.12;
    if (s.hp <= 0) this.kill(s);
  }
  fly(s, tx, ty, tz, sp, dt) {
    const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz), v = Math.min(sp, d * 2) / (d || 1);
    let vx = dx / 1 * v, vz = dz * v;
    for (const q of this.rocks) { const ox = s.x - q.x, oz = s.z - q.z, o = Math.hypot(ox, oz), m = q.r + 3; if (o < m && o > 0.01) { vx += ox / o * (m - o) * 3; vz += oz / o * (m - o) * 3; } }
    s.vx = damp(s.vx, vx, T.flTurnPerS, dt); s.vz = damp(s.vz, vz, T.flTurnPerS, dt);
    s.x += s.vx * dt; s.z += s.vz * dt; s.y = damp(s.y, ty, 2, dt);
  }
  stepSquad(q, dt) {
    if (!q.ships.length) return;
    q.focus -= dt; q.scatter -= dt;
    if (q.target && !q.target.ships.length) { q.target = null; q.gx = q.x; q.gz = q.z; }
    let gx = q.gx, gz = q.gz;
    if (q.target) { const d = d2(q, q.target) || 1, stop = T.flRangeM * (q.L.range || 1) * 0.55; gx = clamp(q.target.x + (q.x - q.target.x) / d * stop + q.off * 0.4, -FIELD.x, FIELD.x); gz = clamp(q.target.z + (q.z - q.target.z) / d * stop, -FIELD.z, FIELD.z); }
    if (q.down) { gx = q.x; gz = q.z; }
    const sp = T.flShipMps * (q.L.speed || 1) * (this.mode === 'final' ? (this.stage === 5 ? 1.3 : this.stage >= 3 ? 0.5 : 0.55) : 1) * (this.quick ? 2 : 1), d = Math.hypot(gx - q.x, gz - q.z);
    if (d > 0.05) { const s = Math.min(d, sp * dt); q.x += (gx - q.x) / d * s; q.z += (gz - q.z) / d * s; }
    const wide = q.scatter > 0 ? (this.mode === 'final' ? 4 : 2.2) : 1;
    q.ships.forEach((s, i) => {
      let ox = s.ox * wide, oz = s.oz * wide, oy = s.oy * wide;
      if (this.mode === 'final' && this.stage < 2) { const a = i / q.ships.length * 6.283 + this.t; ox = Math.cos(a) * 3; oy = Math.sin(a) * 3; oz = (i % 6) * 1.5 - 4; } // the cylinder
      if (q.down) { ox += Math.sin(this.t + i) * 3; oz += Math.cos(this.t * 0.7 + i) * 3; }
      this.fly(s, q.x + ox, oy, q.z + oz, sp * 1.5, dt);
    });
  }
  nearestSquad(p) { let b = null, bd = 1e9; for (const q of this.squads) if (q.ships.length) { const d = d2(q, p); if (d < bd) { bd = d; b = q; } } return b; }
  stepGroup(G, dt) {
    if (G.kind === 'shell') return;
    G.t += dt; const q = this.nearestSquad(G); let gx = G.x, gz = G.z, sp = T.flFoeMps * this.pace, wide = 1;
    if (q) {
      const d = d2(G, q) || 1, ux = (q.x - G.x) / d, uz = (q.z - G.z) / d, close = (k = 8) => { gx = q.x - ux * k; gz = q.z - uz * k; };
      switch (G.kind) {
        case 'hold': if (d < 22 || this.t > 60) close(); else { gx = G.hx; gz = G.hz; } break;
        case 'decoy': if (G.t < 8) close(14); else if (G.t < 16) { gx = G.hx; gz = G.hz - 6; } else close(); break;
        case 'flank': if (G.t < 7) { gx = G.side * 52; gz = 10; sp *= 1.3; } else close(); break;
        case 'globe': if (this.probing) { gx = G.hx + Math.sin(G.t * 0.4) * 6; gz = G.hz; break; } sp *= 0.3; close(16); if (this.kills > 10 || G.t > 50) { sp *= 2; close(10); } break;
        case 'mass': sp *= 0.8; close(8); break;
        case 'spread': if (d < 14 && G.t % 12 < 5) { gx = G.x - ux * 8; gz = G.z - uz * 8; } else close(10); break;
        default: close();
      }
      if (G.t > 60 || (G.ships.length < 4 && G.kind !== 'hold')) close(5);
    }
    gx = clamp(gx, -FIELD.x, FIELD.x); gz = clamp(gz, -FIELD.z, FIELD.z);
    const d = Math.hypot(gx - G.x, gz - G.z); if (d > 0.05) { const s = Math.min(d, sp * dt); G.x += (gx - G.x) / d * s; G.z += (gz - G.z) / d * s; }
    const rot = G.kind === 'globe' ? G.t * 0.2 : Math.sin(G.t * 0.3) * 0.4, c = Math.cos(rot), sn = Math.sin(rot);
    for (const s of G.ships) this.fly(s, G.x + (s.ox * c - s.oz * sn) * wide, s.oy, G.z + (s.ox * sn + s.oz * c) * wide, sp * 1.8 + 2, dt);
  }
  combat(dt) {
    const mine = [], foes = []; for (const s of this.ships) (s.side ? foes : mine).push(s);
    const fin = this.mode === 'final';
    for (const s of this.ships) {
      s.fire -= dt; if (s.fire > 0 || s.dead || s.doomed) continue;
      s.fire = 0.8 + this.r() * 0.6;
      if (this.probing || (fin && (s.side ? this.r() > 0.12 : this.stage === 0))) continue;
      const R = s.side ? T.flRangeM * 0.9 : T.flRangeM * (s.q.L.range || 1), list = s.side ? mine : foes;
      let t = s.tgt && !s.tgt.dead && d2(s, s.tgt) < R ? s.tgt : null;
      if (!t) { let bd = R; const pref = s.q?.target; for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.dead) continue; const d = Math.abs(o.x - s.x) + Math.abs(o.z - s.z); if (d > R * 1.5) continue; const e = d2(s, o) - (pref && o.g === pref ? 4 : 0); if (e < bd) { bd = e; t = o; } } }
      s.tgt = t; if (!t) { s.fire = 0.3; continue; }
      const dmg = s.side ? T.flFoeDps * this.foeK * (this.M.endless ? 1.2 + this.wave * 0.22 : 1) * (t.q.down ? 1.3 : 1) * (fin ? 1.2 : 1) : T.flDps * this.power(s.q);
      if (dmg <= 0) continue;
      this.emit('lance', { a: s, b: t });
      if (this.live?.mirror) t.flash = 0.12; else this.hit(t, dmg * (0.7 + this.r() * 0.8));
    }
  }

  // ================================================================ the last battle
  // 0 approach in the cylinder, 1 scatter, 2 scattered, 3 regroup and dive, 4 in range, 5 fired
  next(n) {
    this.stage = n; this.stageT = 0; this.sel = -1;
    const P = this.planet;
    if (n === 1) { this.abil = ['scatter']; this.signal('close'); }
    if (n === 2) { this.abil = []; this.signal('scatter'); this.alive.forEach((q, i) => { const a = (i - 1.5) * 0.9; q.gx = Math.sin(a) * 50; q.gz = 10 - Math.abs(Math.sin(a)) * 30; q.scatter = 99; }); }
    if (n === 3) { this.abil = []; this.signal('regroup'); this.alive.forEach((q, i) => { q.scatter = 0; q.gx = (i - 1.5) * 4; q.gz = P.z + P.r + 5; }); }
    if (n === 4) { this.abil = ['doctor']; }
    if (n === 5) this.alive.forEach((q, i) => { q.gx = (i - 1.5) * 12; q.gz = P.z + P.r + 30 + (i % 2) * 5; }); // get clear
    this.emit('stage', { n });
  }
  orbit(dt) {
    const P = this.planet, G = this.groups[0]; if (!G) return;
    const lead = this.alive[0];
    for (const s of G.ships) {
      s.a += dt * (0.12 + (s.id % 7) * 0.01);
      let R = s.R, x = P.x + Math.cos(s.a) * s.rr * R, y = s.sy * R * 0.7, z = P.z + Math.sin(s.a) * s.rr * R;
      // part of the swarm reaches out toward the intruders
      const q = this.squads[s.id % 4];
      if (q?.ships.length && s.id % 3 === 0 && this.stage >= 1 && this.stage < 5) { const k = this.stage === 2 ? 0.75 : this.stage >= 3 ? 0.5 : 0.35; x = lerp(x, q.x + s.rr * Math.cos(s.a * 3) * 9, k); z = lerp(z, q.z + Math.sin(s.a * 3) * 9, k); y *= 0.4; }
      if (!dt) { s.x = x; s.y = y; s.z = z; } else this.fly(s, x, y, z, 16, dt);
    }
    return lead;
  }
  stepFinal(dt, inp) {
    this.stageT += dt; this.moveCursor(dt, inp);
    const c = inp.cmd, P = this.planet;
    if (c?.k === 'abil') this.use(c.i);
    else if (c?.k === 'tap' || inp.actP) {
      const p = c?.k === 'tap' ? c : this.cursor;
      if (this.stage === 0) this.order(clamp(p.x, -30, 30), clamp(p.z, 8, 36));
      else if (this.stage === 4 && d2(p, P) < P.r + 8) this.use('doctor');
      else if (this.abil[0] && this.stage !== 4) this.use(0);
    }
    const A = this.alive, cz = A.reduce((s, q) => s + q.z, 0) / Math.max(1, A.length);
    if (this.stage === 0) { if (cz < 18) this.next(1); else if (this.stageT > 14) for (const q of A) q.gz = 14; }
    if (this.stage === 1 && this.stageT > 12) this.use('scatter');
    if (this.stage === 2) { if (this.stageT > (this.quick ? 1 : 7) && !this.abil.length) { this.abil = ['regroup']; this.emit('stage', { n: 2 }); } if (this.stageT > 20) this.next(3); }
    if (this.stage === 3 && this.stageT > 2) this.signal('dive');
    if (this.stage === 3 && A.some(q => d2(q, P) < P.r + 9)) this.next(4);
    for (const q of this.squads) this.stepSquad(q, dt);
    if (this.burst === undefined) { this.orbit(dt); if (this.stage >= 1) this.combat(dt); }
    this.stepShots(dt);
    if (this.burst !== undefined) {
      this.burst += dt; const R = P.r + (this.burst - T.planetCrackS) * 22; // the crust holds for a moment
      if (R > P.r) for (const s of this.ships) if (s.side && !s.dead && Math.hypot(s.x - P.x, s.y, s.z - P.z) < R) { s.dead = true; if (s.id % 4 === 0) this.emit('boom', { s, how: 'chain' }); }
      P.hp = Math.max(0, 1 - this.burst / 2);
      if (this.burst > (this.quick ? 1 : 5.5)) { this.ships = []; this.win(); }
    }
    this.tidy();
    if (!this.over) this.progress = [clamp((36 - cz) / 18, 0, 1) * 0.2, 0.25, 0.35 + Math.min(1, this.stageT / 5) * 0.1, 0.5 + 0.2 * clamp(1 - Math.min(...A.map(q => d2(q, P))) / 50, 0, 1), 0.8, 0.85 + Math.min(0.14, (this.burst || 0) / 30)][this.stage];
  }

  step(dt, inp) {
    this.t += dt;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.mode === 'pilot') this.stepPilot(dt, inp);
    else if (this.mode === 'find') this.stepFind(dt, inp);
    else if (this.mode === 'final') this.stepFinal(dt, inp);
    else this.stepCommand(dt, inp);
    this.place();
  }
  settle(dt) { for (const s of this.ships) { s.x += s.vx * dt * 0.5; s.z += s.vz * dt * 0.5; } this.bolts = []; if (this.burst !== undefined) this.burst += dt; }
  aid(k) { if (this.me) { this.fuel = Math.min(1, this.fuel + k); this.mercy = Math.max(this.mercy, k * 4); } for (const s of this.ships) if (!s.side) s.hp = Math.min(s.max, s.hp + k * s.max); for (const a in this.cd) if (this.cd[a] < 90) this.cd[a] = Math.max(0, this.cd[a] - k * 10); }
  get strength() { return this.ships.reduce((n, s) => n + (s.side ? 0 : 1), 0); }
  get enemies() { return this.ships.reduce((n, s) => n + s.side, 0); }

  get status() {
    const M = this.M;
    if (this.mode === 'pilot') return `${this.kills} of ${this.need} ${M.trap ? 'caught' : 'destroyed'}`;
    if (this.mode === 'find') return `Queen ${Math.min(this.round + 1, M.rounds)} of ${M.rounds}`;
    if (this.mode === 'final') return ['Drift toward the planet', 'The swarm is closing', this.abil.length ? 'Regroup beyond the swarm' : 'Scattering', 'Dive for the planet', 'Fire Doctor Device', ''][this.stage] + (this.stage < 5 ? ` · ${this.strength} ships` : '');
    const got = this.beacons.filter(b => b.done).length;
    if (this.probing) return 'Probe the globe and hold fire';
    return (M.endless ? `Wave ${this.wave} · ` : '') + (M.beacons ? `Objectives ${got}/${M.need} · ` : '') + `Fleet ${this.strength} · Enemy ${this.enemies}`;
  }
  get warning() {
    if (this.mode === 'pilot') return this.M.fuel && this.fuel < 0.25 ? 'Fuel low. Find a fuel cell.' : '';
    if (this.mode === 'find') return '';
    if (this.squads.some(q => q.down)) return 'Petra has stopped answering. Relieve her!';
    if (M_probe(this)) return 'Doctor Device ready';
    if (this.arming) return 'Choose a target for Doctor Device';
    if (this.mode === 'final') return ['', 'Scatter now!', this.abil.length ? 'Regroup now!' : '', '', 'Fire at the planet!', ''][this.stage];
    if (this.mines.some(m => m.t >= 0)) return 'Mine triggered!';
    if (this.beacons.some(b => b.contested)) return 'Clear the defenders from the objective';
    return '';
  }

  // ---------------------------------------------------------------- autopilot
  bot() {
    const o = {}; this.bt = (this.bt || 0) - 1 / 60;
    if (this.mode === 'pilot') {
      const me = this.me, foes = this.ships.filter(s => s.side); let x = -me.x * 0.02, z = -me.z * 0.02, near = null, nd = 1e9;
      for (const f of foes) { const d = d2(f, me) || 1; if (d < nd) { nd = d; near = f; } if (d < 22) { x += (me.x - f.x) / d * (22 - d) / 10; z += (me.z - f.z) / d * (22 - d) / 10; } }
      for (const b of this.bolts) if (b.side && d2(b, me) < 10) { x += -b.vz / 20; z += b.vx / 20; }
      for (const q of this.rocks) { const d = d2(q, me) - q.r; if (d < 6) { x += (me.x - q.x) / (d + q.r) * 2; z += (me.z - q.z) / (d + q.r) * 2; } }
      const c = this.cells[0];
      if (c && this.fuel < 0.6) { const d = d2(c, me) || 1; x += (c.x - me.x) / d * 2; z += (c.z - me.z) / d * 2; }
      else if (this.M.chase) { const a = this.t * 0.35; x += (Math.cos(a) * 35 - me.x) * 0.05; z += (Math.sin(a * 2) * 22 - me.z) * 0.05; if ((nd < 12 || this.t % 5 < 0.1 && nd < 20) && this.ready('trap')) o.cmd = { k: 'abil', i: 0 }; }
      else if (near && nd > 26) { x += (near.x - me.x) / nd; z += (near.z - me.z) / nd; }
      if (Math.abs(me.x) > 45) x -= me.x * 0.08; if (Math.abs(me.z) > 30) z -= me.z * 0.1;
      const l = Math.hypot(x, z) || 1; o.mx = x / l; o.mz = -z / l; o.act = !this.M.chase; return o;
    }
    if (this.bt > 0) return o;
    this.bt = this.quick ? 0.3 : 1.2;
    if (this.mode === 'find') { if (this.watch > (this.quick ? 0.5 : 5)) o.cmd = { k: 'tap', x: this.queen.x, z: this.queen.z }; return o; }
    if (this.mode === 'final') {
      if (this.stage === 0 && this.stageT > 1) o.cmd = { k: 'tap', x: 0, z: 12, force: true };
      else if (this.abil.length && this.stageT > (this.quick ? 0.3 : 2.5)) o.cmd = { k: 'abil', i: 0 };
      return o;
    }
    if (this.probing) { if (this.t > 1 && this.alive[0]?.gz > 20) o.cmd = { k: 'tap', x: 0, z: 2, force: true }; return o; }
    if (this.abil.includes('relief')) { if (this.t > this.M.collapse + 3 || this.quick) o.cmd = { k: 'abil', i: 'relief' }; return o; }
    const A = this.alive.filter(q => this.mineQ(q) && !q.down); if (!A.length) return o;
    if (this.abil.includes('doctor') && this.ready('doctor')) {
      let best = null, bn = 6;
      for (const G of this.groups) for (let i = 0; i < G.ships.length; i += 5) { const s = G.ships[i], n = this.chainFrom(s.x, s.z).length; if (n > bn) { bn = n; best = s; } }
      if (best) { o.cmd = { k: 'doctor', x: best.x, z: best.z }; return o; }
    }
    const engaged = A.some(q => this.groups.some(G => d2(G, q) < 20));
    if (engaged && this.abil.includes('focus') && this.ready('focus')) { this.sel = -1; o.cmd = { k: 'abil', i: 'focus' }; return o; }
    const b = this.beacons.filter(b => !b.done).sort((p, q) => d2(p, A[0]) - d2(q, A[0]))[0];
    const G = this.groups.slice().sort((p, q) => d2(p, b || A[0]) - d2(q, b || A[0]))[0];
    this.sel = -1;
    if (b && (!G || d2(G, b) > 14)) { if (!this.M.clear || !G) { if (Math.hypot(A[0].gx - b.x, A[0].gz - b.z) > 10 || A[0].target) this.order(b.x, b.z); return o; } }
    if (G && A.some(q => q.target !== G)) { this.order(G.x, G.z, G); }
    return o;
  }
}
