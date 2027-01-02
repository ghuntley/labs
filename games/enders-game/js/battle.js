// The Battle Room: weightless combat between two armies in a great cube hung with blocks called stars.
// The home gate is in the +z wall and the enemy gate in the -z wall.
import { Engine } from './engine.js';
import { T, FEEL } from './tuning.js';
import { clamp, damp, wrap, lerp } from './util.js';

export const ROOM = { x: 20, y: 20, z: 30 };
export const ORDERS = ['Attack', 'Flank', 'Guard', 'Gate'];
const D2R = Math.PI / 180;

// Army colours: suit, trim, light.
export const ARMIES = {
  launch: ['Launch', 0x8a94a0, 0xd8b040, 0xffd060], dragon: ['Dragon', 0x6c7078, 0xe8742a, 0xff8a30], sal: ['Salamander', 0x24503a, 0xe07a2a, 0xff7030],
  rat: ['Rat', 0x6a5a48, 0xc8b080, 0xffc070], phoenix: ['Phoenix', 0x8a2a24, 0xf0b030, 0xffa040], rabbit: ['Rabbit', 0xc8c8c0, 0x4a7ac0, 0x70b0ff],
  condor: ['Condor', 0x26262c, 0xe0e0e0, 0xc0d0ff], leopard: ['Leopard', 0xb08a40, 0x3a2a18, 0xffd040], centipede: ['Centipede', 0x5a3a6a, 0x90c050, 0xb0ff60],
  badger: ['Badger', 0x3a3a3a, 0xd0d0d0, 0x90e0ff], griffin: ['Griffin', 0x2a4a7a, 0xd0a040, 0x60c0ff], tiger: ['Tiger', 0xc06a20, 0x201810, 0xff5030],
  bully: ['Older boys', 0x4a4a50, 0x8a3030, 0xff4040],
};

// ---------------------------------------------------------------- star layouts: [x, y, z, half x, half y, half z]
const cube = (x, y, z, h = 2.6) => [x, y, z, h, h, h];
const LAYOUTS = {
  none: () => [],
  few: () => [cube(-9, 5, 4), cube(9, -5, -4), cube(0, 9, -10), cube(2, -10, 10)],
  grid: () => [cube(-10, 8, 10), cube(10, -8, 10), cube(10, 8, 0), cube(-10, -8, 0), cube(0, 0, 0, 3), cube(-10, 8, -10), cube(10, -8, -10), cube(0, 12, 14, 2)],
  scatter: () => [cube(-12, -4, 12, 3), cube(8, 10, 9), cube(4, -9, 2, 3.2), cube(-7, 7, -3), cube(13, 0, -6), cube(-3, -3, -12, 3), cube(9, 11, -15, 2.2), cube(-13, 12, -14, 2.2)],
  maze: () => {
    const o = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
      if ((i + j + k) % 2) continue;
      const x = (k ? 8 : -8) + (j - 1) * 3, y = (j - 1) * 11, z = 15 - i * 10;
      o.push((i + j) % 3 ? [x, y, z, 3.5, 2.2, 2.2] : [x, y, z, 2.2, 3.5, 2.5]);
    }
    return o;
  },
  wall: () => {
    const o = [cube(-4, 4, 17, 3.6), cube(4, 4, 17, 3.6), cube(-4, -4, 17, 3.6), cube(4, -4, 17, 3.6)];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; o.push(cube(Math.cos(a) * 10, Math.sin(a) * 10, -22, 2.4)); }
    return o;
  },
  course: () => [cube(-13, -10, 12, 3), cube(2, 13, -12, 3), cube(15, 12, 16, 2.5)],
};

// The formation's way around the wall of stars, then straight down the middle.
const ROUTE = [[0, 0, 26], [12.5, 4, 25.5], [12.5, 4, 8], [0, 0, -8]].map(([x, y, z]) => ({ x, y, z }));
const ROUTE_LEN = ROUTE.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - ROUTE[i].x, p.y - ROUTE[i].y, p.z - ROUTE[i].z), 0);
function along(k, out) {
  let d = clamp(k, 0, 1) * ROUTE_LEN;
  for (let i = 1; i < ROUTE.length; i++) {
    const a = ROUTE[i - 1], b = ROUTE[i], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (d <= l || i === ROUTE.length - 1) { const u = Math.min(1, d / l); out.x = lerp(a.x, b.x, u); out.y = lerp(a.y, b.y, u); out.z = lerp(a.z, b.z, u); return out; }
    d -= l;
  }
  return out;
}

// ---------------------------------------------------------------- missions
// goal: rings | targets | freeze | army | escape | rush | match
export const MISSIONS = {
  first: { goal: 'rings', army: 'launch', stars: 'course', unarmed: true, rings: [[0, 0, 16], [-8, 4, 6], [6, 8, -2], [12, -4, -10], [0, -10, -16], [-12, 0, -12], [-6, 8, 0], [0, 0, 8]], pals: 3 },
  race: { goal: 'rings', army: 'launch', stars: 'course', unarmed: true, rival: 'Alai', rings: [[6, 4, 14], [14, 10, 2], [10, -6, -10], [-4, -12, -18], [-14, -2, -14], [-8, 10, 0], [4, 12, 14], [15, -14, 22]] },
  war: { goal: 'army', army: 'launch', foe: 'launch', stars: 'none', allies: 4, foes: 12, skill: 0.6, loose: true, noGate: true },
  targets: { goal: 'targets', army: 'sal', stars: 'none', targets: 12, anchor: true },
  condor: { goal: 'rings', army: 'sal', foe: 'condor', stars: 'scatter', unarmed: true, watch: 8, hold: 3, rings: [[-10, 10, 14], [12, 12, 2], [10, -12, -8], [-12, -6, 4]] },
  leopard: { goal: 'freeze', army: 'sal', foe: 'leopard', stars: 'scatter', foes: 9, need: 5, locked: true, siege: 90, skill: 0.7, start: [12, -8, 6] },
  centipede: { goal: 'army', army: 'rat', foe: 'centipede', stars: 'few', allies: 6, foes: 14, emerge: 18, late: 10, skill: 0.7, kit: ['shield'], noGate: true },
  nova: { goal: 'escape', army: 'rat', foe: 'bully', stars: 'few', unarmed: true, foes: 12, start: [0, -6, -22], rings: [[-14, 10, -14], [12, 12, -4], [-10, -12, 4], [12, -6, 16]], pals: 4 },
  drill: { goal: 'targets', army: 'dragon', stars: 'grid', targets: 12, allies: 6, kit: ['shield', 'spin'], teach: true, moving: true },
  rabbit: { goal: 'army', army: 'dragon', foe: 'rabbit', stars: 'grid', allies: 10, foes: 15, skill: 1, kit: ['shield', 'spin', 'orders'] },
  phoenix: { goal: 'army', army: 'dragon', foe: 'phoenix', stars: 'scatter', allies: 10, foes: 17, skill: 1.05, adapt: true, kit: ['shield', 'spin', 'orders'] },
  salamander: { goal: 'army', army: 'dragon', foe: 'sal', stars: 'none', allies: 10, foes: 18, skill: 1, ambush: true, kit: ['shield', 'spin', 'orders'], noGate: true },
  badger: { goal: 'army', army: 'dragon', foe: 'badger', stars: 'maze', allies: 10, foes: 16, skill: 1.05, thaw: 12, kit: ['shield', 'spin', 'orders'] },
  griffin: { goal: 'rush', army: 'dragon', foe: 'griffin', foe2: 'tiger', stars: 'wall', allies: 10, foes: 18, skill: 0.9, kit: ['shield', 'spin'] },
  skirmish: { goal: 'match', army: 'dragon', foe: 'griffin', stars: 'grid', allies: 3, foes: 4, skill: 1.1, kit: ['shield', 'spin'], limit: 150, toWin: 25 },
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

export class Battle extends Engine {
  constructor(g, def) {
    super(g, def);
    const M = this.M = { ...(MISSIONS[this.cfg.m] || MISSIONS.rabbit), ...(this.cfg.over || {}) };
    this.name = this.cfg.m; this.goal = M.goal; this.kit = new Set(M.kit || []);
    this.stars = (LAYOUTS[M.stars] || LAYOUTS.none)().map(([x, y, z, hx, hy, hz]) => ({ x, y, z, hx, hy, hz }));
    this.units = []; this.rings = []; this.targets = []; this.id = 0; this.kills = 0; this.frozen = 0; this.order = 0; this.orderT = 0;
    this.score = [0, 0]; this.home = { x: g.p.x, y: g.p.y, z: g.p.z, yaw: g.p.yaw };
    this.live = null; // set by a live match
    const quick = g.quick > 1;
    const [sx, sy, sz] = M.start || (M.goal === 'rush' ? [0, 0, 26] : [0, 0, ROOM.z - 4]);
    this.me = this.unit(0, sx, sy, sz, { me: true, army: M.army });
    this.yaw = Math.PI; this.pitch = 0; this.charges = T.launchCharges; this.recharge = 0; this.nearT = 9; this.spinT = 0; this.spinCd = 0; this.shield = !!M.locked;
    this.heat = 0; this.hot = false; this.lock = null; this.lockT = 0; this.firing = false; this.hurtT = 9; this.kick = 0; this.lbuf = 0; this.taught = { shield: 0, spin: 0 };
    this.lives = this.maxLives = M.goal === 'match' || M.goal === 'rings' || (M.goal === 'targets') ? 0 : Math.max(2, T.brLives + this.D.lives + Math.min(3, g.fails));
    if (!this.maxLives) { delete this.lives; delete this.maxLives; }
    this.skill = (M.skill || 1) * this.pace * (1 - this.ease * 0.5);
    const fewer = n => Math.max(1, Math.round(n * (this.D.pace < 1 ? 0.8 : 1) * (1 - this.ease * 0.4)));

    (M.rings || []).forEach(([x, y, z], i) => this.rings.push({ i, x, y, z, r: T.ringM * (M.hold ? 1.3 : 1), st: 0, k: 0 }));
    if (M.goal === 'escape') this.rings.push({ i: this.rings.length, x: 0, y: 0, z: ROOM.z - 2, r: T.gateM, st: 0, k: 0, door: true });
    this.ri = 0;
    if (M.rival) this.rival = this.unit(0, 3, 0, sz, { pal: true, rival: true, ri: 0, name: M.rival });
    for (let i = 0; i < (M.pals || 0); i++) this.unit(0, this.r.range(-8, 8), this.r.range(-6, 6), sz - this.r.range(0, 6), { pal: true });
    if (M.targets) { this.need = M.targets; for (let i = 0; i < 3; i++) this.addTarget(); }
    const allies = M.allies || 0, foes = M.foes ? (M.goal === 'freeze' || M.goal === 'match' ? M.foes : fewer(M.foes)) : 0;
    for (let i = 0; i < allies; i++) {
      const a = i / allies * Math.PI * 2, u = this.unit(0, Math.cos(a) * 4, Math.sin(a) * 4, ROOM.z - 3 - (i % 2) * 2, { toon: i % 3 });
      if (M.late) { u.wait = M.late + i * 0.4; u.z = ROOM.z - 1; }
      if (M.goal === 'rush') { u.slot = i; u.x = Math.cos(a) * 3; u.y = Math.sin(a) * 3; u.z = 25; }
    }
    for (let i = 0; i < foes; i++) {
      const a = i / foes * Math.PI * 2 + this.r(); let u;
      if (M.goal === 'freeze') u = this.unit(1, this.r.range(-14, 6), this.r.range(-4, 14), this.r.range(-20, 6), { guard: true });
      else if (M.goal === 'escape') u = this.unit(1, this.r.range(-14, 14), this.r.range(-14, 14), this.r.range(-8, 20), { chase: true });
      else if (M.ambush) u = this.unit(1, Math.cos(a) * this.r.range(10, 17), Math.sin(a) * this.r.range(10, 17), this.r.range(4, 22));
      else if (M.goal === 'rush') u = this.unit(1, Math.cos(a) * this.r.range(5, 15), Math.sin(a) * this.r.range(5, 15), this.r.range(-26, -14), { army: i % 2 ? M.foe2 : M.foe });
      else if (M.loose) u = this.unit(1, this.r.range(-14, 14), this.r.range(-14, 14), this.r.range(-20, 4));
      else u = this.unit(1, Math.cos(a) * 4, Math.sin(a) * 4, -ROOM.z + 3 + (i % 2) * 2);
      u.toon = i % 3; u.role = ['push', 'hold', 'flank'][i % 3]; u.hunter = M.goal === 'army' && !M.late && i % (M.loose ? 4 : 3) === 0;
      if (M.emerge) { u.wait = 1 + i * M.emerge / foes; u.x *= 0.3; u.y *= 0.3; u.z = -ROOM.z + 1; }
      this.unstick(u);
    }
    for (let i = 0; i < (M.watch || 0) * 2; i++) { const s = i % 2; const u = this.unit(s, this.r.range(-14, 14), this.r.range(-14, 14), (s ? -1 : 1) * this.r.range(4, 16), { extra: true, toon: i % 3 }); this.unstick(u); }
    this.total = foes; this.need = M.need || this.need || foes;
    this.siege = M.siege ? M.siege * Math.sqrt(this.lenient) : 0; this.cap = 0; this.foeCap = 0;
    this.form = { x: 0, y: 0, z: 26, k: 0 }; this.stage = 0;
    if (M.goal === 'rush') { this.me.z = 26; }
    this.limit = M.limit || 0;
    this.quick = quick;
    this.place();
  }

  unit(side, x, y, z, o = {}) {
    const u = { id: ++this.id, side, x, y, z, vx: 0, vy: 0, vz: 0, yaw: side ? 0 : Math.PI, pitch: 0, hp: 0, out: false, outT: 0, wait: 0, tgt: null, fire: 0, wind: 0, rest: this.r.range(0.5, 2.5), hop: this.r.range(0, 1.5), gx: x, gy: y, gz: z, army: side ? this.M.foe : this.M.army, shots: 0, ...o };
    this.units.push(u); return u;
  }
  place() { const p = this.g.p, m = this.me; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = this.yaw; }
  end() { const p = this.g.p, h = this.home; p.x = h.x; p.y = h.y; p.z = h.z; p.yaw = h.yaw; }
  get armed() { return !this.M.unarmed; }
  get ring() { return this.rings[this.ri] || null; }
  active(side) { let n = 0; for (const u of this.units) if (u.side === side && !u.out && !u.me && !u.pal && !u.gone) n++; return n; }
  gate(side) { return { x: 0, y: 0, z: side ? ROOM.z - 1.5 : -ROOM.z + 1.5 }; } // the gate `side` attacks

  // ---------------------------------------------------------------- geometry
  inside(x, y, z, pad = 0) { for (const s of this.stars) if (Math.abs(x - s.x) < s.hx + pad && Math.abs(y - s.y) < s.hy + pad && Math.abs(z - s.z) < s.hz + pad) return s; return null; }
  unstick(u) { for (let i = 0; i < 20 && this.inside(u.x, u.y, u.z, 1); i++) { u.x = this.r.range(-16, 16); u.y = this.r.range(-16, 16); } }
  // Distance along a ray to the first star or wall.
  ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max;
    for (const s of this.stars) {
      let t0 = 0, t1 = best;
      for (let a = 0; a < 3 && t0 <= t1; a++) {
        const o = a === 0 ? ox - s.x : a === 1 ? oy - s.y : oz - s.z, d = a === 0 ? dx : a === 1 ? dy : dz, h = a === 0 ? s.hx : a === 1 ? s.hy : s.hz;
        if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) t0 = 1e9; continue; }
        let p = (-h - o) / d, q = (h - o) / d; if (p > q) [p, q] = [q, p];
        if (p > t0) t0 = p; if (q < t1) t1 = q;
      }
      if (t0 <= t1 && t0 < best) best = t0;
    }
    for (const [o, d, h] of [[ox, dx, ROOM.x], [oy, dy, ROOM.y], [oz, dz, ROOM.z]]) if (Math.abs(d) > 1e-9) { const t = ((d > 0 ? h : -h) - o) / d; if (t < best) best = Math.max(0, t); }
    return best;
  }
  sees(a, b) {
    if (!this.stars.length) return true;
    const d = dist(a, b); if (d < 0.01) return true;
    return this.ray(a.x, a.y, a.z, (b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d, d) >= d - 0.01;
  }
  surface(u) {
    const r = T.launchReachM;
    return Math.abs(u.x) > ROOM.x - r || Math.abs(u.y) > ROOM.y - r || Math.abs(u.z) > ROOM.z - r || !!this.inside(u.x, u.y, u.z, r);
  }
  collide(u) {
    const r = T.brBodyM; let hit = 0;
    const wall = (k, v, h) => { if (u[k] > h - r) { u[k] = h - r; if (u[v] > 0) { hit = Math.max(hit, u[v]); u[v] *= -T.brBounce; } } else if (u[k] < -h + r) { u[k] = -h + r; if (u[v] < 0) { hit = Math.max(hit, -u[v]); u[v] *= -T.brBounce; } } };
    wall('x', 'vx', ROOM.x); wall('y', 'vy', ROOM.y); wall('z', 'vz', ROOM.z);
    for (const s of this.stars) {
      const dx = u.x - s.x, dy = u.y - s.y, dz = u.z - s.z, ox = s.hx + r - Math.abs(dx), oy = s.hy + r - Math.abs(dy), oz = s.hz + r - Math.abs(dz);
      if (ox <= 0 || oy <= 0 || oz <= 0) continue;
      const [k, v, o, d] = ox < oy && ox < oz ? ['x', 'vx', ox, dx] : oy < oz ? ['y', 'vy', oy, dy] : ['z', 'vz', oz, dz];
      const sg = d < 0 ? -1 : 1; u[k] += o * sg;
      if (u[v] * sg < 0) { hit = Math.max(hit, Math.abs(u[v])); u[v] *= -T.brBounce; }
    }
    return hit;
  }
  addTarget() {
    const i = this.made = (this.made || 0) + 1; if (i > this.need) return;
    const far = this.M.moving ? this.r.range(10, 30) : lerp(9, 30, (i - 1) / this.need);
    let t;
    for (let n = 0; n < 30; n++) {
      if (this.M.moving) t = { x: this.r.range(-15, 15), y: this.r.range(-14, 14), z: this.r.range(-22, 14) };
      else { const a = this.r.range(-0.6, 0.6) * Math.min(1, 22 / far), b = this.r.range(-0.45, 0.45) * Math.min(1, 22 / far); t = { x: Math.sin(a) * far, y: Math.sin(b) * far, z: ROOM.z - 4 - Math.cos(a) * Math.cos(b) * far }; }
      if (!this.inside(t.x, t.y, t.z, 1.5) && (this.M.moving || this.sees(this.me, t)) && !this.targets.some(o => dist(o, t) < 4)) break;
    }
    this.targets.push({ id: ++this.id, ...t, x0: t.x, y0: t.y, hp: 0, ball: true, side: 1, ph: this.r() * 6, vx: 0, vy: 0, vz: 0 });
  }

  // ---------------------------------------------------------------- the player
  look(dx, dy) { this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch - dy, -1.45, 1.45); }
  get aim() { return dirOf(this.yaw, this.pitch); }
  foesOf() { return this.goal === 'targets' ? this.targets : this.units.filter(u => u.side !== this.me.side && !u.out && u.wait <= 0 && !u.gone && !u.pal && !u.extra); }

  // The target nearest the line of sight, inside a forgiving cone.
  acquire(inp, dt) {
    const me = this.me, [ax, ay, az] = this.aim, o = inp.eye || me;
    const cone = (inp.assist && FEEL.aimHelp ? T.aimConeTouchDeg : T.aimConeDeg) * D2R * Math.sqrt(this.lenient);
    let best = null, bs = 1e9;
    for (const u of this.foesOf()) {
      const dx = u.x - o.x, dy = u.y - o.y, dz = u.z - o.z, d = Math.hypot(dx, dy, dz); if (d > T.beamRangeM + (inp.eye ? 5 : 0) || d < 0.1) continue;
      const ang = Math.acos(clamp((dx * ax + dy * ay + dz * az) / d, -1, 1)), lim = cone + Math.atan(0.7 / d) + (u === this.lock ? cone * 0.6 : 0);
      if (ang > lim) continue;
      const sc = ang / lim + d / 200 - (u === this.lock ? 0.3 : 0);
      if (sc < bs && this.sees(me, u)) { bs = sc; best = u; }
    }
    if (best) { this.lock = best; this.lockT = T.aimStickS; }
    else if (this.lock) { this.lockT -= dt; if (this.lockT <= 0 || this.lock.out || this.lock.gone || !this.sees(me, this.lock)) this.lock = null; }
  }

  launch(mx, my, mz) {
    const me = this.me, surf = this.nearT < T.launchCoyoteMs / 1000;
    if (!surf && this.charges < 1) return false;
    let [dx, dy, dz] = mx || my || mz ? [mx, my, mz] : this.aim; const l = Math.hypot(dx, dy, dz) || 1;
    const s = T.launchMps * (surf ? T.launchSurfaceK : 1) * (this.shield && !this.M.locked ? 0.8 : 1);
    me.vx = dx / l * s; me.vy = dy / l * s; me.vz = dz / l * s;
    if (!surf) this.charges--; this.nearT = 9; this.kick = 1;
    this.emit('launch', { surf }); return true;
  }

  stepMe(dt, inp) {
    const me = this.me, M = this.M;
    if (inp.aimYaw !== undefined) { this.yaw = inp.aimYaw; this.pitch = inp.aimPitch; }
    else if (inp.lx || inp.ly) this.look(inp.lx, inp.ly);
    this.kick = Math.max(0, this.kick - dt * 1.5);
    me.mercy = Math.max(0, (me.mercy || 0) - dt);
    if (me.out) {
      this.firing = false; this.lock = null; me.outT -= dt;
      me.x += me.vx * dt; me.y += me.vy * dt; me.z += me.vz * dt; this.collide(me);
      if (me.outT <= 0) this.respawn(me);
      return;
    }
    const [ax, ay, az] = this.aim, rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let mx = ax * (inp.mz || 0) + rx * (inp.mx || 0), my = ay * (inp.mz || 0) + (inp.my || 0), mz = az * (inp.mz || 0) + rz * (inp.mx || 0);
    const m = Math.hypot(mx, my, mz); if (m > 1) { mx /= m; my /= m; mz /= m; }

    if (inp.shieldP) { if (this.kit.has('shield')) { this.shield = !this.shield; this.taught.shield++; this.emit('shield', { on: this.shield }); } else if (!M.locked) this.emit('deny'); }
    this.spinCd -= dt; this.spinT -= dt;
    if (inp.spinP) {
      if (this.kit.has('spin') && this.spinCd <= 0) { this.spinT = T.spinS; this.spinCd = T.spinCooldownS; me.hp = Math.max(0, me.hp - T.spinShed); this.taught.spin++; this.emit('spin'); }
      else this.emit('deny');
    }
    if (inp.order !== undefined && inp.order >= 0) this.command(inp.order);

    this.nearT = this.surface(me) ? 0 : this.nearT + dt;
    if (this.charges < T.launchCharges) { this.recharge += dt * (this.nearT === 0 ? 4 : 1); if (this.recharge > T.launchRechargeS) { this.recharge = 0; this.charges++; } }
    if (inp.launchP) this.lbuf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6;
    if (this.lbuf > 0 && !M.anchor) {
      if (this.launch(mx, my, mz)) this.lbuf = 0; else { this.lbuf -= dt; if (this.lbuf <= 0) this.emit('deny'); }
    }

    const top = (this.shield ? T.brShieldMps : T.brMps) * this.boost * (M.anchor ? 0.25 : 1), sp = Math.hypot(me.vx, me.vy, me.vz);
    if (m > 0.05) {
      // momentum above cruising speed bleeds away slowly
      const keep = sp > top ? top + (sp - top) * Math.exp(-T.launchDecayPerS * dt) : top;
      const k = sp > top * 1.1 ? T.brAccelPerS * 0.6 : T.brAccelPerS;
      me.vx = damp(me.vx, mx * keep, k, dt); me.vy = damp(me.vy, my * keep, k, dt); me.vz = damp(me.vz, mz * keep, k, dt);
    } else {
      const k = Math.exp(-(inp.brake || M.anchor || this.shield ? T.brBrakePerS : T.brDriftPerS) * dt); me.vx *= k; me.vy *= k; me.vz *= k;
    }
    me.x += me.vx * dt; me.y += me.vy * dt; me.z += me.vz * dt;
    if (M.anchor) { me.x = clamp(me.x, -5, 5); me.y = clamp(me.y, -4, 4); me.z = clamp(me.z, ROOM.z - 8, ROOM.z - 2); }
    const hit = this.collide(me); if (hit > 6) this.emit('bump', { v: hit });
    me.yaw = this.yaw; me.pitch = this.pitch;

    // the beam
    const was = this.firing; this.firing = false;
    if (this.armed) {
      this.acquire(inp, dt);
      if (this.lock && inp.assist && FEEL.aimHelp && inp.aimYaw === undefined) {
        const u = this.lock, wy = Math.atan2(u.x - me.x, u.z - me.z), wp = Math.atan2(u.y - me.y, Math.hypot(u.x - me.x, u.z - me.z)), k = Math.min(1, T.aimPullPerS * dt);
        this.yaw = wrap(this.yaw + wrap(wy - this.yaw) * k); this.pitch += (wp - this.pitch) * k;
      }
      const want = !!inp.act || (!!inp.auto && !!this.lock);
      if (this.hot && this.heat < 0.4) this.hot = false;
      this.firing = want && !this.hot;
      if (want && this.hot && inp.actP) this.emit('deny');
      this.heat = clamp(this.heat + (this.firing ? T.heatPerS : -T.coolPerS) * dt, 0, 1);
      if (this.heat >= 1) { this.hot = true; this.firing = false; this.emit('overheat'); }
      if (this.firing && !was) this.emit('fire');
      if (this.firing) {
        if (this.lock) {
          const u = this.lock, d = dist(me, u), need = lerp(T.freezeNearS, T.freezeFarS, clamp(d / T.beamRangeM, 0, 1)) / Math.sqrt(this.lenient) * (this.goal === 'match' ? T.matchFreezeK : 1);
          this.damage(u, dt / need * this.boost * (this.quick ? 3 : 1), me);
        } else this.beamLen = this.ray(me.x, me.y, me.z, ax, ay, az, T.beamRangeM);
      }
    }
    this.hurtT += dt;
    if (this.hurtT > T.hurtDelayS) me.hp = Math.max(0, me.hp - T.hurtHealPerS * dt);
    else if (this.goal !== 'match' && this.hurtT > 0.1) me.hp = Math.max(0, me.hp - T.hurtTricklePerS * dt);
  }

  command(i) {
    if (!this.kit.has('orders') || i > 3) return;
    if (i === 3 && this.M.noGate) { this.emit('deny'); return; }
    this.order = i; this.orderT = 0;
    for (const u of this.units) if (u.side === this.me.side && !u.me) u.hop = 0;
    this.emit('order', { i });
  }

  hurt(n, from) {
    const me = this.me; if (me.out || me.mercy > 0 || this.over) return;
    let k = this.drain > 1 ? 1 : this.drain; // hard mode already raises their skill
    if (this.shield && from) {
      const [ax, ay, az] = this.aim, d = dist(me, from) || 1;
      if (((from.x - me.x) * ax + (from.y - me.y) * ay + (from.z - me.z) * az) / d > Math.cos(T.shieldConeDeg * D2R)) k *= T.shieldK;
    }
    if (this.spinT > 0) k *= T.spinK;
    if (this.M.ambush && from && this.covered(from)) k *= T.coverK;
    if (me.hp > 0.8 && this.goal !== 'match') k *= 0.6; // the last sliver holds a little longer
    if (this.goal === 'rush' && this.stage === 0) k *= 0.5;
    const before = me.hp; me.hp += n * k; this.hurtT = 0; this.from = from;
    if (Math.floor(before * 4) !== Math.floor(me.hp * 4)) this.emit('struck');
    if (me.hp >= 1) {
      if (this.g.god) { me.hp = 0.6; return; }
      me.hp = 1; me.out = true; me.outT = T.thawS; this.bad(); this.shield = !!this.M.locked; this.lbuf = 0;
      if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
      this.emit('hurt', { why: 'Frozen' });
      if (this.goal === 'match') { this.point(1 - me.side, from, me); return; }
      this.lives--;
      if (this.lives <= 0) this.lose(this.goal === 'escape' ? 'The older boys caught you' : 'Your suit froze solid');
    }
  }
  // With no stars to hide behind, a frozen soldier close by and in the line of fire takes most of it.
  covered(from) {
    const me = this.me, d = dist(me, from) || 1, dx = (from.x - me.x) / d, dy = (from.y - me.y) / d, dz = (from.z - me.z) / d;
    for (const u of this.units) {
      if (!u.out || u.me) continue;
      const x = u.x - me.x, y = u.y - me.y, z = u.z - me.z, along = x * dx + y * dy + z * dz;
      if (along > 0 && along < Math.min(d, 10) && x * x + y * y + z * z - along * along < T.coverM * T.coverM) return true;
    }
    return false;
  }
  respawn(u) {
    u.out = false; u.hp = 0; u.vx = u.vy = u.vz = 0; u.mercy = T.mercyThawS; u.tgt = null; u.fire = u.wind = 0;
    if (this.goal === 'match' || (u.me && this.goal !== 'escape' && this.goal !== 'freeze' && this.goal !== 'rush')) {
      const s = u.side ? -1 : 1; u.x = this.r.range(-3, 3); u.y = this.r.range(-3, 3); u.z = s * (ROOM.z - 3);
      if (u.me) { this.yaw = u.side ? 0 : Math.PI; this.pitch = 0; }
    }
    if (u.me) { this.charges = T.launchCharges; this.emit('thawed'); }
  }
  point(side, by, u) {
    if (this.live) { this.live.point(side, by, u); return; } // the hub keeps score
    this.score[side]++;
    this.emit('point', { side, by });
  }

  damage(u, n, by) {
    if (u.out || u.gone) return;
    if (u.me) { this.hurt(n, by); return; }
    if (u.remote) { u.hitT = 0; return; } // whoever owns that soldier decides
    u.hp += n * (u.guard ? (this.goal === 'freeze' ? 0.65 : 0.6) : 1) * (by?.me && this.goal === 'rush' ? 0.5 : by?.me && this.goal === 'army' ? T.armyFreezeK : 1); u.hitT = 0;
    if (u.hp < 1) return;
    u.hp = 1;
    if (u.ball) {
      u.gone = true; this.targets = this.targets.filter(t => t !== u); this.kills++; if (this.lock === u) this.lock = null;
      this.good(T.scoreFreeze, '', false); this.emit('froze', { u, mine: true, streak: this.streak }); this.addTarget(); return;
    }
    u.out = true; u.outT = this.goal === 'match' ? T.thawS : this.M.thaw && u.side === 1 && !by?.me ? this.M.thaw * this.r.range(0.8, 1.3) : Infinity;
    u.fire = u.wind = 0; u.tgt = null; if (this.lock === u) this.lock = null;
    if (u.side !== this.me.side && !u.extra) this.frozen++;
    if (by?.me) { this.kills++; this.good(T.scoreFreeze, this.streak > 1 && (this.streak + 1) % 3 === 0 ? `${this.streak + 1} frozen` : '', false); }
    if (this.goal === 'match') this.point(1 - u.side, by, u);
    this.emit('froze', { u, mine: !!by?.me, ally: u.side === this.me.side, streak: this.streak });
  }

  // ---------------------------------------------------------------- everyone else
  pick(u) {
    let best = null, bs = 1e9;
    for (const o of this.units) {
      if (o.side === u.side || o.out || o.wait > 0 || o.pal || o.gone || !!o.extra !== !!u.extra) continue;
      const d = dist(u, o); if (d > T.foeRangeM * (u.side ? 1 : 1.1)) continue;
      if (o.me && !this.mayTarget(u)) continue;
      const s = d + (o === u.tgt ? -6 : 0) + (o.me ? (this.goal === 'freeze' ? 0 : u.hunter ? -T.foeHuntM : 4) : 0);
      if (s < bs && this.sees(u, o)) { bs = s; best = o; }
    }
    return best;
  }
  mayTarget(u) {
    if (this.t < (FEEL.firstGrace ? T.foeGraceS : 0)) return false;
    if (!FEEL.tokens || this.goal === 'match') return true;
    let n = 0; for (const o of this.units) if (o !== u && o.tgt === this.me && !o.out) n++;
    const cap = T.foeTokens - (this.me.hp > 0.6 ? 1 : 0);
    return n < Math.max(1, cap);
  }
  waypoint(u) {
    const M = this.M, r = this.r, s = u.side ? -1 : 1, me = this.me; // s: the sign of this side's home wall
    let x, y, z;
    const spread = (cx, cy, cz, k = 6) => { x = cx + r.range(-k, k); y = cy + r.range(-k, k); z = cz + r.range(-k, k); };
    if (u.pal) spread(r.range(-14, 14), r.range(-14, 14), r.range(-20, 20), 2);
    else if (u.side === me.side && !u.extra && this.goal !== 'match') {
      const o = this.kit.has('orders') ? this.order : 0;
      if (this.goal === 'targets') spread(me.x, me.y, me.z - 6, 6);
      else if (o === 1) { const a = u.toon * 2.1 + 0.5; spread(Math.cos(a) * 16, Math.sin(a) * 16, u.z * s > 0 ? -s * 4 : -s * 14, 3); }
      else if (o === 2) spread(me.x, me.y, me.z, 5);
      else if (o === 3) { const G = this.gate(u.side); spread(G.x, G.y, G.z + s * 2, 2.5); }
      else this.hunt(u, spread);
    } else if (this.goal === 'freeze') { const G = this.gate(1); spread(u.x * 0.8, u.y * 0.8, Math.min(G.z - 4, u.z + 3), 5); }
    else if (this.goal === 'rush') { if (u.army === M.foe2 || this.stage > 0) this.hunt(u, spread); else spread(u.x, u.y, Math.min(-12, u.z), 4); }
    else if (M.ambush && this.t < 8) spread(u.x, u.y, u.z, 2);
    else if (M.adapt && this.order === 1 && this.orderT > 12) { const a = u.toon * 2.1; spread(Math.cos(a) * 15, Math.sin(a) * 15, r.range(-6, 14), 4); }
    else if (u.role === 'hold' && !u.extra && this.t < 40 && this.goal === 'army' && !M.loose) spread(u.x, u.y, s * 14, 6);
    else if (u.role === 'flank' && !u.extra && !M.loose) { const a = u.id * 1.7; spread(Math.cos(a) * 15, Math.sin(a) * 15, r.range(-12, 12), 3); }
    else this.hunt(u, spread);
    for (let i = 0; i < 6 && this.inside(x, y, z, 1.2); i++) { x += r.range(-6, 6); y += r.range(-6, 6); z += r.range(-4, 4); }
    u.gx = clamp(x, -ROOM.x + 1.5, ROOM.x - 1.5); u.gy = clamp(y, -ROOM.y + 1.5, ROOM.y - 1.5); u.gz = clamp(z, -ROOM.z + 1.5, ROOM.z - 1.5);
  }
  hunt(u, spread) {
    let best = null, bd = 1e9;
    for (const o of this.units) if (o.side !== u.side && !o.out && !o.pal && !o.gone && o.wait <= 0 && !!o.extra === !!u.extra) { const d = dist(u, o) + ((o.id * 7 + u.id * 13) % 10) - (u.hunter && o.me ? T.foeHuntM * 2 : 0); if (d < bd) { bd = d; best = o; } }
    if (!best) { spread(0, 0, 0, 10); return; }
    const d = dist(u, best) || 1, k = clamp(1 - 13 / d, -0.3, 1);
    spread(lerp(u.x, best.x, k), lerp(u.y, best.y, k), lerp(u.z, best.z, k), 5);
  }
  steer(u, tx, ty, tz, sp, dt, k = 2.5) {
    let dx = tx - u.x, dy = ty - u.y, dz = tz - u.z; const d = Math.hypot(dx, dy, dz);
    const v = Math.min(sp, d * 1.5) / (d || 1); dx *= v; dy *= v; dz *= v;
    // slide around a star in the way
    const s = this.inside(u.x + dx * 0.5, u.y + dy * 0.5, u.z + dz * 0.5, 0.8);
    if (s) { const ox = u.x - s.x, oy = u.y - s.y, oz = u.z - s.z; if (Math.abs(oz) / s.hz > Math.max(Math.abs(ox) / s.hx, Math.abs(oy) / s.hy)) { dx = (ox < 0 ? -1 : 1) * sp; dy = (oy < 0 ? -0.5 : 0.5) * sp; } else dz = (oz < 0 ? -1 : 1) * sp; }
    u.vx = damp(u.vx, dx, k, dt); u.vy = damp(u.vy, dy, k, dt); u.vz = damp(u.vz, dz, k, dt);
  }
  face(u, t, dt) {
    const dx = t.x - u.x, dy = t.y - u.y, dz = t.z - u.z; if (Math.abs(dx) + Math.abs(dz) < 0.01) return;
    u.yaw = wrap(u.yaw + wrap(Math.atan2(dx, dz) - u.yaw) * Math.min(1, 6 * dt)); u.pitch = damp(u.pitch, Math.atan2(dy, Math.hypot(dx, dz)), 6, dt);
  }

  stepUnit(u, dt) {
    if (u.me || u.gone) return;
    if (u.remote) { this.live?.follow(u, dt); return; }
    if (u.wait > 0) { u.wait -= dt; if (u.wait <= 0) { u.vz = (u.side ? 1 : -1) * 8; u.hop = 0; } return; }
    u.hitT = (u.hitT ?? 9) + dt;
    if (u.out) {
      u.outT -= dt; const k = Math.exp(-0.3 * dt); u.vx *= k; u.vy *= k; u.vz *= k;
      u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; this.collide(u);
      if (u.outT <= 0) {
        this.respawn(u);
        if (this.M.thaw) { this.frozen--; u.hp = 0.3; this.signal('thaw'); this.emit('foeThaw', { u }); }
      }
      return;
    }
    if (u.hitT > 1.5) u.hp = Math.max(0, u.hp - T.freezeDecayPerS * dt * (this.M.thaw ? 2 : 1));
    const mine = u.side === this.me.side;

    if (u.rival) {
      const R = this.rings[u.ri];
      if (R) { const lead = u.ri - this.ri; this.steer(u, R.x, R.y, R.z, 8.5 * (lead > 0 ? 0.8 : lead < 0 ? 1.25 : 1) * Math.min(1.1, this.pace), dt); if (dist(u, R) < R.r) u.ri++; this.face(u, R, dt); }
      else this.steer(u, u.x, u.y, u.z, 1, dt);
    } else if (u.chase) {
      const me = this.me, d = dist(u, me);
      if (this.t > 2.5 && d < 18 && !me.out && (u.cool || 0) < this.t) { this.steer(u, me.x, me.y, me.z, 6 * this.pace, dt, 1.6); this.face(u, me, dt); if (d < 1.5) { this.hurt(0.25, null); u.cool = this.t + 4; u.vx *= -1; u.vy *= -1; u.vz *= -1; } }
      else { u.hop -= dt; if (u.hop <= 0) { u.hop = 4; u.gx = this.r.range(-15, 15); u.gy = this.r.range(-15, 15); u.gz = this.r.range(-15, 22); } this.steer(u, u.gx, u.gy, u.gz, 3, dt); }
    } else if (this.goal === 'rush' && mine) {
      const F = this.form, a = u.slot / this.M.allies * Math.PI * 2, G = this.gate(0);
      if (this.stage === 0) { this.steer(u, F.x + Math.cos(a) * 3.2, F.y + Math.sin(a) * 3.2, F.z - 0.5 - (u.slot % 2) * 2, 9, dt, 4); u.guard = true; }
      else { u.guard = false; const c = u.slot % 4; this.steer(u, G.x + (c & 1 ? 1.6 : -1.6), G.y + (c & 2 ? 1.6 : -1.6), G.z + 1 + (u.slot >> 2), 17, dt, 4); }
      this.fight(u, dt);
    } else {
      u.hop -= dt;
      if (u.hop <= 0) { u.hop = T.foeHopS * this.r.range(0.7, 1.4); this.waypoint(u); }
      this.steer(u, u.gx, u.gy, u.gz, u.pal ? 4 : T.foeMps * (this.goal === 'match' ? 1.2 : mine ? 1.15 : this.pace) * (this.order === 3 && mine ? 1.5 : 1), dt);
      if (!u.pal && this.goal !== 'targets') this.fight(u, dt);
    }
    if (!u.tgt && !u.rival && !u.chase && Math.hypot(u.vx, u.vz) > 1) this.face(u, { x: u.x + u.vx, y: u.y + u.vy, z: u.z + u.vz }, dt);
    u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; this.collide(u);
  }

  // Pick a target, take aim where it can be seen, fire a burst, rest.
  fight(u, dt) {
    const mine = u.side === this.me.side;
    if (u.tgt && (u.tgt.out || u.tgt.gone)) { u.tgt = null; u.fire = u.wind = 0; u.rest = 0.4; }
    if (u.wind > 0) {
      this.face(u, u.tgt, dt); u.wind -= dt;
      if (u.wind <= 0) { u.fire = T.foeBurstS * this.r.range(0.8, 1.2); u.shots++; }
      return;
    }
    if (u.fire > 0) {
      u.fire -= dt; this.face(u, u.tgt, dt);
      u.los = (u.los || 0) - dt; if (u.los <= 0) { u.los = 0.25; if (!this.sees(u, u.tgt)) u.fire = 0; }
      const t = u.tgt;
      if (u.fire > 0) {
        if (t.me) {
          const miss = FEEL.firstMiss && u.shots === 1 && u.fire > T.foeBurstS - 0.5 && this.goal !== 'match';
          const [ax, ay, az] = this.aim, d = dist(t, u) || 1, seen = ((u.x - t.x) * ax + (u.y - t.y) * ay + (u.z - t.z) * az) / d > 0.3;
          u.miss = miss;
          if (!miss) this.hurt(T.hurtPerS * (this.D.pace > 1 && this.goal !== 'match' ? this.skill / Math.sqrt(this.D.pace) : this.skill) * dt * (this.goal === 'army' ? T.armyHurtK * (this.kit.has('spin') ? 1 : 0.75) : 1) * (this.goal === 'match' ? T.matchBotHurtK : seen ? 1 : 0.6), u);
        } else {
          let rate = this.goal === 'match' ? 1 / T.matchBotFreezeS : mine ? 1 / T.allyFreezeS : 1 / T.foeFreezeS * (this.D.pace > 1 ? this.skill / this.D.pace * 1.05 : this.skill);
          if (u.extra) rate *= 0.35;
          if (mine && this.order === 1) rate *= 1.25;
          if (!mine && this.order === 2) rate *= 0.7; if (!mine && this.order === 1) rate *= 1.15;
          if (mine && this.order === 1 && this.M.adapt && this.orderT > 12) rate *= 0.6;
          if (mine && this.order === 1 && this.orderT < 8 && this.t > 9) rate *= 1.2;
          if (this.goal === 'rush') rate *= mine ? 0.6 : t.slot % 3 === 0 ? 14 : 0.8; // the outer wall of the formation takes the fire
          if (this.M.ambush && mine && this.t < 10) rate *= 1.3;
          if (this.quick && mine) rate *= 4;
          this.damage(t, rate * dt * (mine ? this.boost : 1), u);
        }
      }
      if (u.fire <= 0) { u.rest = T.foeRestS * this.r.range(0.6, 1.4) / (mine || this.goal === 'match' ? 1 : this.pace); u.tgt = null; u.miss = false; }
      return;
    }
    u.rest -= dt;
    if (u.rest > 0) return;
    u.tgt = this.pick(u);
    if (!u.tgt) { u.rest = 0.5; return; }
    u.wind = u.tgt.me ? T.foeWindupS * Math.sqrt(this.lenient) : 0.25;
    if (u.tgt.me) this.emit('aimed', { u });
  }

  // ---------------------------------------------------------------- the course of the battle
  step(dt, inp) {
    this.t += dt; this.orderT += dt;
    const M = this.M, me = this.me;
    this.stepMe(dt, inp);
    if (this.over) return;
    for (const u of this.units) this.stepUnit(u, dt);
    if (this.over) return;
    for (const t of this.targets) { t.hitT = (t.hitT ?? 9) + dt; if (t.hitT > 1) t.hp = Math.max(0, t.hp - 0.2 * dt); if (M.moving) { t.x = t.x0 + Math.sin(this.t * 0.6 + t.ph) * 2; t.y = t.y0 + Math.cos(this.t * 0.5 + t.ph) * 1.5; } }
    this.place();

    const R = this.ring;
    if (R) {
      const d = dist(me, R);
      if (d < R.r * 1.25) {
        R.k += M.hold ? dt / M.hold : 1;
        if (R.k >= 1) {
          R.st = 1; this.ri++; this.g.stats.gates++; this.good(T.scoreGate, '', false); this.charges = T.launchCharges;
          this.emit('ring', { q: R, streak: this.streak });
        }
      } else R.k = Math.max(0, R.k - dt * 0.5);
    }
    let p = 0;
    switch (this.goal) {
      case 'rings': case 'escape':
        p = this.ri / this.rings.length;
        if (this.ri >= this.rings.length) { if (this.rival && this.rival.ri < this.rings.length) { this.good(150, 'First to the corner', true); } this.win(); }
        break;
      case 'targets': p = this.kills / this.need; if (this.kills >= this.need) this.win(); break;
      case 'freeze':
        p = this.kills / this.need; this.siege -= dt;
        if (this.kills >= this.need) this.win();
        else if (this.siege <= 0) { if (this.g.god) this.siege = 10; else this.lose('Leopard Army opened the gate'); }
        break;
      case 'army': {
        const left = this.active(1), mine = this.active(0);
        p = 1 - left / this.total;
        if (!M.noGate) {
          const G = this.gate(0), H = this.gate(1);
          const at = (side, g) => this.units.filter(u => u.side === side && !u.out && u.wait <= 0 && !u.pal && dist(u, g) < T.gateM + 2).length;
          const a = at(0, G), b = at(1, H);
          this.cap = clamp(this.cap + (a >= Math.min(3, mine + 1) && a > 0 && (this.order === 3 || left <= 4) ? dt / T.gateHoldS : -dt / 4), 0, 1);
          this.foeCap = clamp(this.foeCap + (b >= 3 && this.t > 30 ? dt / 8 * this.drain : -dt / 4), 0, 1);
          p = Math.max(p, this.cap);
          if (this.cap >= 1) { this.good(200, 'Gate taken', true); this.win(); }
          else if (this.foeCap >= 1) this.lose(`${ARMIES[M.foe][0]} Army took your gate`);
        }
        if (left === 0) this.win();
        else if (mine === 0 && M.allies && !M.loose && left > 6 && !this.g.god) this.lose('Your whole army is frozen');
        break;
      }
      case 'rush': {
        const F = this.form;
        if (this.stage === 0) {
          F.k = Math.min(1, F.k + dt / (this.quick ? 6 : 22));
          along(F.k, F);
          const d = dist(me, F); if (d > 7) { const k = (d - 7) / d * Math.min(1, dt * 3); me.x += (F.x - me.x) * k; me.y += (F.y - me.y) * k; me.z += (F.z - me.z) * k; this.collide(me); }
          if (F.k >= 1) { this.stage = 1; this.signal('rush'); this.emit('rush'); this.charges = T.launchCharges; }
          p = F.k * 0.6;
        } else {
          const G = this.gate(0), d = dist(me, G);
          const n = this.units.filter(u => u.side === 0 && !u.me && !u.out && dist(u, G) < 6).length;
          if (d < T.gateM + 2) this.cap = Math.min(1, this.cap + dt / (n >= 2 || !this.active(0) ? 1.2 : 3));
          p = 0.6 + 0.3 * clamp(1 - d / 24, 0, 1) + 0.1 * this.cap;
          if (this.cap >= 1) { this.good(200, 'Gate taken', true); this.win(); }
        }
        break;
      }
      case 'match':
        p = Math.max(this.t / this.limit, Math.max(...this.score) / M.toWin);
        if (this.live) this.live.step(dt);
        else if (this.t >= this.limit || Math.max(...this.score) >= M.toWin) this.finishMatch();
        break;
    }
    if (!this.over) this.progress = clamp(p, 0, 0.999);
  }
  finishMatch() {
    const a = this.score[this.me.side], b = this.score[1 - this.me.side];
    this.result = { a, b, won: a > b, draw: a === b, kills: this.kills };
    this.win();
  }
  // After the whistle everyone drifts to a stop.
  settle(dt) { for (const u of this.units) { const k = Math.exp(-1.5 * dt); u.vx *= k; u.vy *= k; u.vz *= k; u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; this.collide(u); u.fire = u.wind = 0; u.tgt = null; } this.firing = false; this.place(); }

  aid(k) { this.me.hp = Math.max(0, this.me.hp - k); this.charges = T.launchCharges; }
  get status() {
    const M = this.M, clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
    switch (this.goal) {
      case 'rings': return `${this.ri} of ${this.rings.length} ${M.hold ? 'vantage points' : 'rings'}` + (this.rival ? ` · ${M.rival} ${this.rival.ri}` : '');
      case 'escape': return this.ring?.door ? 'Reach the door' : `${this.ri} of ${this.rings.length - 1} waypoints`;
      case 'targets': return `${this.kills} of ${this.need} targets`;
      case 'freeze': return `${this.kills} of ${this.need} frozen · ${clock(this.siege)} left`;
      case 'army': return `${ARMIES[M.army][0]} ${this.active(0) + 1} · ${M.foe === M.army ? 'Rivals' : ARMIES[M.foe][0]} ${this.active(1)}` + (this.cap > 0 ? ` · Gate ${Math.round(this.cap * 100)}%` : '');
      case 'rush': return this.stage ? (this.cap > 0 ? `Opening the gate ${Math.round(this.cap * 100)}%` : 'Break for the enemy gate') : `Hold formation · ${Math.round(this.form.k * 100)}%`;
      case 'match': return `${this.score[this.me.side]} – ${this.score[1 - this.me.side]} · ${clock(this.limit - this.t)}`;
    }
    return '';
  }
  get warning() {
    if (this.me.out) return `Frozen · thawing in ${Math.ceil(this.me.outT)}`;
    if (this.foeCap > 0.05) return 'The enemy is at your gate!';
    if (this.hot) return 'Beam overheated';
    if (this.me.hp > 0.6) return this.kit.has('spin') && this.spinCd <= 0 ? 'Suit freezing. Spin!' : 'Suit freezing. Find cover!';
    if (this.M.teach && this.kills >= 2 && !this.taught.shield) return 'Try the shield stance';
    if (this.M.teach && this.kills >= 5 && !this.taught.spin) return 'Try a spin';
    if (this.M.adapt && this.order === 1 && this.orderT > 12) return 'Phoenix has read your plan. Change orders.';
    if (this.goal === 'rush' && this.stage === 0 && dist(this.me, this.form) > 6) return 'Stay inside the formation';
    return '';
  }
  // Where the marker in the world should point.
  get mark() {
    if (this.ring) return this.ring;
    if (this.goal === 'rush') return this.stage ? this.gate(0) : this.form;
    if (this.goal === 'army' && !this.M.noGate && (this.order === 3 || this.active(1) <= 4)) return this.gate(0);
    return null;
  }

  // ---------------------------------------------------------------- autopilot
  bot() {
    const me = this.me, dt = 1 / 60, o = {};
    if (me.out) return o;
    let goal = this.ring, tgt = null;
    if (this.armed) {
      let bd = 1e9;
      for (const u of this.foesOf()) { const d = dist(me, u) - (u === this.bt ? 5 : 0); if (d < bd && this.sees(me, u)) { bd = d; tgt = u; } }
      if (tgt && bd > T.beamRangeM - 4) tgt = null;
      this.bt = tgt;
      if (!goal) {
        if (this.goal === 'rush') goal = this.stage ? this.gate(0) : along(this.form.k + 0.06, this.ahead ||= {});
        else if (this.mark && (this.order === 3 || this.active(1) <= 2)) goal = this.mark;
        else if (!tgt) { let b = 1e9; for (const u of this.foesOf()) { const d = dist(me, u); if (d < b) { b = d; goal = u; } } if (!goal) goal = { x: 0, y: 0, z: 0 }; }
      }
    }
    if (this.kit.has('orders')) {
      const left = this.active(1);
      if (!this.M.noGate && left <= 4 && this.order !== 3) o.order = 3;
      else if (this.order !== 3 && this.orderT > 10) o.order = this.order === 0 ? 1 : 0;
    }
    if (this.M.teach) { if (this.kills === 2 && !this.taught.shield) o.shieldP = true; if (this.kills === 4 && this.shield) o.shieldP = true; if (this.kills === 5 && !this.taught.spin) o.spinP = true; }
    else if (this.kit.has('spin') && me.hp > 0.5 && this.spinCd <= 0) o.spinP = true;
    const look = tgt && !(this.goal === 'rush' && this.stage) ? tgt : goal;
    if (this.goal === 'rush' && this.stage) { // straight through, then hold the gate
      const d = dist(me, goal);
      if (d < 2.5) return { aimYaw: Math.PI, aimPitch: 0, brake: true };
      if (Math.hypot(me.vx, me.vy, me.vz) < 12 && d > 10 && this.charges > 0 && Math.abs(wrap(this.yaw - Math.PI)) < 0.3) o.launchP = true;
    }
    if (!look) return o;
    const wy = Math.atan2(look.x - me.x, look.z - me.z), wp = Math.atan2(look.y - me.y, Math.hypot(look.x - me.x, look.z - me.z));
    const k = Math.min(1, dt * (this.quick ? 20 : 7));
    o.aimYaw = wrap(this.yaw + wrap(wy - this.yaw) * k); o.aimPitch = this.pitch + (wp - this.pitch) * k;
    const [ax, ay, az] = dirOf(o.aimYaw, o.aimPitch), rx = -Math.cos(o.aimYaw), rz = Math.sin(o.aimYaw);
    let mx = 0, my = 0, mz = 0;
    if (goal) {
      let gx = goal.x, gy = goal.y, gz = goal.z; const d = dist(me, goal) || 1;
      const s = this.inside(me.x + (gx - me.x) / d * 3, me.y + (gy - me.y) / d * 3, me.z + (gz - me.z) / d * 3, 1);
      if (s && (!this.detour || this.detour.t < this.t)) {
        const c = [[s.x - s.hx - 2.5, me.y, me.z], [s.x + s.hx + 2.5, me.y, me.z], [me.x, s.y - s.hy - 2.5, me.z], [me.x, s.y + s.hy + 2.5, me.z], [me.x, me.y, s.z - s.hz - 2.5], [me.x, me.y, s.z + s.hz + 2.5]]
          .filter(([x, y, z]) => Math.abs(x) < ROOM.x - 1 && Math.abs(y) < ROOM.y - 1 && Math.abs(z) < ROOM.z - 1 && !this.inside(x, y, z, 1))
          .map(([x, y, z]) => ({ x, y, z })).filter(c => this.sees(me, c)).sort((a, b) => dist(me, a) + dist(a, goal) - dist(me, b) - dist(b, goal));
        if (c[0]) this.detour = { ...c[0], t: this.t + 1.5 };
      }
      if (this.detour && (this.detour.t < this.t || dist(me, this.detour) < 1)) this.detour = null;
      if (this.detour) ({ x: gx, y: gy, z: gz } = this.detour);
      const l = Math.hypot(gx - me.x, gy - me.y, gz - me.z) || 1, f = this.goal === 'rush' && !this.stage ? Math.min(1, d / 4) : 1;
      mx = (gx - me.x) / l * f; my = (gy - me.y) / l * f; mz = (gz - me.z) / l * f;
      if (d > 14 && !(this.goal === 'rush' && this.stage) && !s && !this.detour && (this.charges > 0 || this.nearT === 0) && look === goal && Math.abs(wrap(wy - this.yaw)) < 0.2 && (this.t % 1.5) < dt) o.launchP = true;
    } else if (tgt) {
      const d = dist(me, tgt), f = d > 18 ? 1 : d < 8 ? -0.6 : 0, st = Math.sin(this.t * 0.8) * 0.7;
      mx = ax * f + rx * st; my = ay * f; mz = az * f + rz * st;
    }
    // express the wanted direction in view space
    const f = mx * ax + my * ay + mz * az;
    o.mz = f; o.mx = mx * rx + mz * rz; o.my = clamp((my - ay * f) / Math.max(0.3, 1 - ay * ay), -1, 1);
    if (!goal && !tgt) o.brake = true;
    if (this.ring && this.M.hold && dist(me, this.ring) < 3) { o.mx = o.my = o.mz = 0; o.brake = true; }
    o.act = !!tgt && look === tgt;
    o.assist = true;
    return o;
  }
}
