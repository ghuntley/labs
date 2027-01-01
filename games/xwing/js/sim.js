// Client simulation: the player's starfighter, weapons, incoming fire and wingmen.
// Enemy flight and objectives live in core/battle.js.
import { T, FEEL } from '../core/tuning.js';
import { SECTORS, collide, subsOf, groundAt, rng } from '../core/world.js';
import { R, KINDS, KIND, ST, OP, createBattle, addPilot, step as stepBattle, command, pack, unpack, subInfo, sectorOf, tierOf, startStage } from '../core/battle.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const DEG = Math.PI / 180;
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// ---- tiny vector helpers on {x,y,z}
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
const copy = (o, a) => set(o, a.x, a.y, a.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = o => { const l = len3(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
const cross = (o, a, b) => set(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const dist = (a, b) => len3(a.x - b.x, a.y - b.y, a.z - b.z);
// rotate v about unit axis k
function rotA(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c);
  const x = v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d, y = v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d, z = v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d;
  return set(v, x, y, z);
}

export const emptyInput = () => ({ x: 0, y: 0, fire: false, torpedo: false, boost: false, brake: false, evade: 0, cycle: false, touch: false });

export const LIVERIES = [[0.85, 0.10, 0.06], [0.10, 0.32, 0.95], [0.95, 0.62, 0.08], [0.15, 0.7, 0.3]];
const WINGMEN = ['Rook', 'Vesper', 'Juno', 'Talon'];

export class Game {
  constructor({ seed = 1, stage = 0, phase = 0, assist = {}, attract = false } = {}) {
    this.seed = seed; this.rand = rng(seed * 31 + 7);
    this.assist = { dmg: 1, aim: 1, ...assist };
    this.attract = attract;
    this.b = createBattle(seed, stage); this.seat = 1;
    addPilot(this.b, 1);
    if (phase) startStage(this.b, stage, phase, 0);
    this.net = null; this.view = pack(this.b);
    this.events = []; this.time = 0;
    this.targets = new Map(); this.bolts = []; this.missiles = []; this.mates = new Map();
    this.total = { score: 0, kills: 0, wins: 0, best: 0, shots: 0, hits: 0 };
    this.p = this.newShip();
    this.hit = {};
    this.enterStage();
  }
  emit(type, o = {}) { o.type = type; this.events.push(o); if (this.events.length > 400) this.events.splice(0, 100); }

  newShip() {
    return { pos: v3(), vel: v3(), f: v3(0, 0, -1), u: v3(0, 1, 0), r: v3(1, 0, 0), speed: T.cruiseSpeedMps, pr: 0, yr: 0, bank: 0, roll: 0,
      hull: T.hullMax, shield: T.shieldMax, boost: 1, heat: 0, over: 0, cool: 0, torps: T.torpedoMax, torpT: 0, torpCd: 0,
      alive: true, deadT: 0, protect: 0, sinceHit: 99, sinceBoost: 9, fireT: 0, gun: 0, firing: false, boosting: false, braking: false,
      evadeT: -1, evadeCd: 0, evadeDir: 1, buf: null, lock: 0, lockT: 0, lockId: 0, target: 0, foil: 0, crashT: 0, streak: 0, streakT: 0, oob: 0, killer: '' };
  }

  get S() { return SECTORS[this.si]; }
  get me() { return this.view.p.find(q => q[0] === this.seat); }

  enterStage() {
    const w = this.view;
    this.serial = w.g; this.n = w.n; this.si = sectorOf(w.n);
    this.targets.clear(); this.bolts.length = 0; this.missiles.length = 0;
    this.subs = subsOf(this.si);
    this.subs.forEach((s, i) => {
      const info = subInfo(s);
      this.targets.set(R.subBase + i, { id: R.subBase + i, sub: s, kind: s.kind, name: info.name, x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, r: s.r, hp: w.s[i] / 100, max: info.hp, pts: info.pts, heavy: true, flash: 0, cd: 1 + this.rand() * 3, open: false });
    });
    this.lastSt = -1; this.lastPh = w.ph; this.lastDead = w.dd; this.seenKills = new Set(w.k.map(k => k[0]));
    this.stageKills = 0; this.bonus = 0; this.ended = false; this.missileT = 8;
    for (const [k, m] of this.mates) if (m.bot) this.mates.delete(k);
    this.respawn(true);
    this.emit('stage', { si: this.si, n: this.n });
  }

  respawn(first) {
    const p = this.p, S = this.S, slot = this.me ? this.me[1] : 0;
    Object.assign(p, this.newShip());
    const [x, y, z, yaw] = S.spawn;
    set(p.f, -Math.sin(yaw), 0, -Math.cos(yaw)); set(p.u, 0, 1, 0); cross(p.r, p.f, p.u);
    const off = [0, 40, -40, 80][slot % 4];
    set(p.pos, x + p.r.x * off, y + (slot % 2) * 12, z + p.r.z * off);
    if (!first) {
      // rejoin nearer the fight, on the home side
      const c = S.center; p.pos.x += (c[0] - x) * 0.3; p.pos.z += (c[2] - z) * 0.3; p.pos.y += 80;
      p.foil = 1;
    }
    set(p.vel, p.f.x * p.speed, 0, p.f.z * p.speed);
    p.protect = T.spawnProtectS;
    this.emit('spawn', { first });
  }

  // ------------------------------------------------------------ networking seam
  send(cmd) {
    if (this.net) this.net.send(cmd);
    else command(this.b, this.seat, cmd);
  }
  attach(net, seat, w) {
    this.net = net; this.seat = seat; this.b = null;
    for (const k of [...this.mates.keys()]) this.mates.delete(k);
    this.adopt(w, true);
    this.emit('joined');
  }
  detach() {
    if (!this.net) return;
    const old = this.seat;
    this.b = unpack(this.view, this.seed + Math.floor(this.time));
    this.b.pilots = this.b.pilots.filter(p => p.seat === old);
    if (!this.b.pilots.length) addPilot(this.b, old);
    this.b.pilots[0].on = true;
    this.net = null;
    for (const [k, m] of this.mates) if (!m.bot) this.mates.delete(k);
    this.adopt(pack(this.b), true);
    this.emit('left');
  }
  claim() { const w = this.view; const over = w.st >= ST.WON; return [over && w.st === ST.WON ? (w.n + 1) % (R.maxStage + 1) : w.n, over ? 0 : w.ph, over ? 0 : Math.min(60, w.pr)]; }

  adopt(w, jump = false) {
    this.view = w;
    if (w.g !== this.serial || w.n !== this.n) {
      if (jump && w.n === this.n && !(this.ended && w.st < ST.WON)) {
        // same battlefield under new authority: keep flying
        this.serial = w.g; this.seenKills = new Set(w.k.map(k => k[0]));
        for (const [id, t] of this.targets) if (!t.sub) this.targets.delete(id);
        this.lastSt = w.st; this.lastPh = w.ph; this.lastDead = w.dd; this.missiles.length = 0;
      } else { this.enterStage(); }
    }
    // kills
    for (const k of w.k) {
      if (this.seenKills.has(k[0])) continue;
      this.seenKills.add(k[0]);
      const t = this.targets.get(k[0]);
      if (t) this.onKill(t, k[1], k[2]);
    }
    if (this.seenKills.size > 200) this.seenKills = new Set(w.k.map(k => k[0]));
    const seen = new Set();
    for (const a of w.e) {
      seen.add(a[0]);
      let t = this.targets.get(a[0]);
      const K = KINDS[a[1]];
      if (!t) {
        t = { id: a[0], k: a[1], kind: K.id, name: K.name, x: a[2], y: a[3], z: a[4], dx: a[5] / 100, dy: a[6] / 100, dz: a[7] / 100, sp: a[8], r: K.r, hp: 1, max: K.hp, pts: K.pts, heavy: !!K.heavy,
          bank: 0, flash: 0, cd: 1.5 + this.rand() * 2, burst: 0, wind: 0, shots: 0, gun: 0, age: 0, vx: 0, vy: 0, vz: 0, open: true, tx: 0, ty: 0, tz: 0 };
        this.targets.set(a[0], t);
        if (!jump) this.emit('enemySpawn', { t });
      }
      t.tx = a[2]; t.ty = a[3]; t.tz = a[4]; t.tdx = a[5] / 100; t.tdy = a[6] / 100; t.tdz = a[7] / 100; t.sp = a[8];
      const hp = a[9] / 100; if (hp < t.hp - 0.001 && this.net) t.flash = Math.max(t.flash, 0.5);
      t.hp = hp; t.tgt = a[10]; t.fire = a[11]; t.tbank = a[12] / 50; t.obj = a[13]; t.snapT = 0;
      if (!this.net || jump) { t.x = t.tx; t.y = t.ty; t.z = t.tz; t.dx = t.tdx; t.dy = t.tdy; t.dz = t.tdz; }
    }
    for (const [id, t] of this.targets) if (!t.sub && !seen.has(id)) this.targets.delete(id);
    this.subs.forEach((s, i) => {
      const t = this.targets.get(R.subBase + i); t.hp = w.s[i] / 100;
      t.open = t.hp > 0 && (s.phase < 0 || s.phase === w.ph) && w.st === ST.FIGHT;
      t.obj = s.phase === w.ph ? 1 : 0;
    });
    if (w.dd !== this.lastDead) {
      this.S.caps.forEach((c, i) => { if ((w.dd & (1 << i)) && !(this.lastDead & (1 << i))) this.emit('capDown', { cap: c, i }); });
      this.lastDead = w.dd;
    }
    if (w.st !== this.lastSt || w.ph !== this.lastPh) {
      this.emit('phase', { st: w.st, ph: w.ph, prev: this.lastSt });
      if (w.st === ST.GAP) { const p = this.p; p.torps = T.torpedoMax; p.hull = Math.min(T.hullMax, p.hull + 40); }
      if ((w.st === ST.WON || w.st === ST.LOST) && !this.ended) {
        this.ended = true;
        const me = this.me, score = (me ? me[3] : 0) + this.bonus;
        this.total.score += score; this.total.best = Math.max(this.total.best, score); if (w.st === ST.WON) this.total.wins++;
        this.result = { won: w.st === ST.WON, score, kills: me ? me[4] : 0, assists: me ? me[5] : 0, saves: me ? me[6] : 0, n: w.n, si: this.si, acc: this.total.shots ? this.total.hits / this.total.shots : 0, why: w.al <= 0 ? 'The cruiser was destroyed' : w.lv <= 0 ? 'The squadron ran out of fighters' : 'Time ran out' };
        this.total.shots = this.total.hits = 0;
        this.emit('end', this.result);
      }
      this.lastSt = w.st; this.lastPh = w.ph;
    }
  }

  get score() { const me = this.me; return (me ? me[3] : 0) + this.bonus; }
  get mult() { return Math.min(T.streakMax, 1 + Math.max(0, this.p.streak - 1) * T.streakStep); }

  onKill(t, slot, saved) {
    const me = this.me, mine = me && me[1] === slot, p = this.p;
    let pts = 0;
    if (mine) {
      p.streak = p.streakT > 0 ? p.streak + 1 : 1; p.streakT = T.streakWindowS;
      const extra = t.heavy ? 0 : Math.round(t.pts * (this.mult - 1)); this.bonus += extra; pts = t.pts + extra;
      this.total.kills++; this.stageKills++;
      p.boost = Math.min(1, p.boost + 0.15);
      if (t.heavy && t.sub) p.torps = Math.min(T.torpedoMax, p.torps + 1);
    }
    if (p.target === t.id) p.target = 0;
    this.emit('kill', { t, mine, slot, pts, streak: p.streak, saved, savedMe: me && saved === me[1] });
    if (!t.sub) this.targets.delete(t.id); else { t.hp = 0; t.open = false; }
  }

  // ------------------------------------------------------------ main step
  update(dt, inp) {
    this.time += dt;
    const p = this.p;
    if (this.b) {
      const bp = this.b.pilots[0];
      bp.x = p.pos.x; bp.y = p.pos.y; bp.z = p.pos.z; bp.vx = p.vel.x; bp.vy = p.vel.y; bp.vz = p.vel.z;
      bp.alive = p.alive && p.protect <= 0; bp.hurt = p.hull < 40;
      stepBattle(this.b, dt);
      this.adopt(pack(this.b));
    }
    this.moveTargets(dt);
    this.fly(dt, inp);
    this.updateMates(dt);
    this.enemyFire(dt);
    this.moveBolts(dt);
    this.moveMissiles(dt);
  }

  moveTargets(dt) {
    for (const t of this.targets.values()) {
      t.flash = Math.max(0, t.flash - dt / T.hitFlashS);
      if (t.sub) continue;
      t.age += dt;
      if (this.net) {
        t.snapT += dt;
        const ahead = Math.min(t.snapT, 0.5) * t.sp;
        const ex = t.tx + t.tdx * ahead, ey = t.ty + t.tdy * ahead, ez = t.tz + t.tdz * ahead;
        t.x += t.dx * t.sp * dt; t.y += t.dy * t.sp * dt; t.z += t.dz * t.sp * dt;
        const k = dist(t, { x: ex, y: ey, z: ez }) > 400 ? 1 : damp(6, dt);
        t.x += (ex - t.x) * k; t.y += (ey - t.y) * k; t.z += (ez - t.z) * k;
        const kd = damp(8, dt);
        t.dx += (t.tdx - t.dx) * kd; t.dy += (t.tdy - t.dy) * kd; t.dz += (t.tdz - t.dz) * kd;
        const l = len3(t.dx, t.dy, t.dz) || 1; t.dx /= l; t.dy /= l; t.dz /= l;
      }
      t.vx = t.dx * t.sp; t.vy = t.dy * t.sp; t.vz = t.dz * t.sp;
      t.bank += (t.tbank - t.bank) * damp(5, dt);
    }
  }

  // ------------------------------------------------------------ flight
  fly(dt, inp) {
    const p = this.p, S = this.S, w = this.view;
    p.streakT -= dt; if (p.streakT <= 0) p.streak = 0;
    if (!p.alive) {
      p.deadT += dt;
      if (p.deadT > T.respawnS && w.st !== ST.LOST && w.lv > 0) this.respawn(false);
      return;
    }
    p.protect -= dt; p.sinceHit += dt; p.crashT -= dt; p.evadeCd -= dt; p.torpCd -= dt;
    p.foil = Math.min(1, p.foil + dt / T.foilTimeS * (w.st === ST.INTRO && w.tt > 22 ? 0 : 1));

    // ---- target selection
    this.pickTarget(inp);

    // ---- steering
    let ix = clamp(inp.x, -1, 1), iy = clamp(inp.y, -1, 1);
    const tgt = this.targets.get(p.target);
    if (tgt && FEEL.aimAssist) {
      const L = this.lead(tgt, this._l || (this._l = v3()));
      const d = norm(set(this._d || (this._d = v3()), L.x - p.pos.x, L.y - p.pos.y, L.z - p.pos.z));
      const ang = Math.acos(clamp(dot(d, p.f), -1, 1));
      if (FEEL.aimFriction && ang < T.aimFrictionDeg * DEG && !inp.auto) { ix *= T.aimFrictionMul; iy *= T.aimFrictionMul; }
      if (inp.touch && ang < 0.6 && dist(tgt, p.pos) < 1600) {
        const k = T.pursuitAssist * this.assist.aim * (1 - Math.min(1, Math.hypot(ix, iy)) * 0.6);
        ix = clamp(ix + clamp(dot(d, p.r) * 5, -1, 1) * k, -1, 1); iy = clamp(iy + clamp(dot(d, p.u) * 5, -1, 1) * k, -1, 1);
      }
    }
    // arena boundary turns the ship home
    const cx = p.pos.x - S.center[0], cz = p.pos.z - S.center[2], cd = Math.hypot(cx, cz);
    const out = cd > S.radius || p.pos.y > S.ceil || (!S.air && p.pos.y < S.floor);
    if (out) {
      if (p.oob <= 0) this.emit('oob');
      p.oob += dt;
      const [ax, ay] = this.steerTo(S.center[0], S.center[1], S.center[2]);
      const k = clamp(p.oob / 1.5, 0.3, 1); ix += (ax - ix) * k; iy += (ay - iy) * k;
    } else p.oob = 0;
    // pull-up assist near the surface
    p.warn = false;
    if (FEEL.groundAvoid) {
      const look = 0.9;
      for (let i = 1; i <= 3; i++) {
        const s = look * i / 3;
        if (collide(this.si, w.dd, p.pos.x + p.vel.x * s, p.pos.y + p.vel.y * s, p.pos.z + p.vel.z * s, 10, this.hit)) {
          p.warn = true;
          if (inp.touch || this.assist.avoid) {
            const up = this.hit.nx * p.u.x + this.hit.ny * p.u.y + this.hit.nz * p.u.z, rt = this.hit.nx * p.r.x + this.hit.ny * p.r.y + this.hit.nz * p.r.z;
            iy = clamp(iy + up * 1.5, -1, 1); ix = clamp(ix + rt * 1.5, -1, 1);
          }
          break;
        }
      }
    }

    // ---- throttle
    const wantBoost = inp.boost && (p.boosting ? p.boost > 0 : p.boost > T.boostMinToStart);
    if (wantBoost && !p.boosting) this.emit('boost');
    if (inp.boost && !wantBoost && !p.boostDenied) { p.boostDenied = true; this.emit('deny', { what: 'boost' }); }
    if (!inp.boost) p.boostDenied = false;
    p.boosting = wantBoost; p.braking = inp.brake && !wantBoost;
    if (p.boosting) { p.boost = Math.max(0, p.boost - T.boostDrainPerS * dt * (w.oc > 0 ? 0.3 : 1)); p.sinceBoost = 0; }
    else { p.sinceBoost += dt; if (p.sinceBoost > T.boostRegenDelayS) p.boost = Math.min(1, p.boost + T.boostRegenPerS * dt); }
    const vt = p.boosting ? T.boostSpeedMps : p.braking ? T.brakeSpeedMps : T.cruiseSpeedMps;
    p.speed += (vt - p.speed) * damp(p.boosting ? T.boostAccelPerS : p.speed > T.cruiseSpeedMps && !p.braking ? T.overspeedDecayPerS : T.accelPerS, dt);

    const tm = p.braking ? T.brakeTurnMul : p.boosting ? T.boostTurnMul : 1;
    const wy = ix * T.yawRateRadS * tm, wp = iy * T.pitchRateRadS * tm;
    p.yr += (wy - p.yr) * damp(Math.abs(wy) > Math.abs(p.yr) ? T.turnResponsePerS : T.turnReleasePerS, dt);
    p.pr += (wp - p.pr) * damp(Math.abs(wp) > Math.abs(p.pr) ? T.turnResponsePerS : T.turnReleasePerS, dt);
    // yaw about a blend of ship up and world up keeps turns readable
    const ax = this._ax || (this._ax = v3());
    copy(ax, p.u);
    rotA(p.f, ax, -p.yr * dt); rotA(p.r, ax, -p.yr * dt);
    copy(ax, p.r);
    rotA(p.f, ax, p.pr * dt); rotA(p.u, ax, p.pr * dt);
    norm(p.f);
    if (FEEL.autoLevel && Math.abs(p.f.y) < 0.97) {
      // roll so that the right vector returns to the horizon
      const hr = norm(set(this._h || (this._h = v3()), -p.f.z, 0, p.f.x));
      const err = Math.atan2(dot(cross(this._c || (this._c = v3()), p.r, hr), p.f), dot(p.r, hr));
      const k = T.levelPerS * (S.air ? 2.2 : 1) * (p.u.y < 0 ? 1.5 : 1);
      rotA(p.u, p.f, err * damp(k, dt));
    }
    norm(cross(p.r, p.f, p.u)); cross(p.u, p.r, p.f);
    p.bank += (-clamp(p.yr / T.yawRateRadS, -1, 1) * T.bankMaxRad - p.bank) * damp(T.bankResponsePerS, dt);

    // ---- buffered actions
    if (inp.evade) p.buf = { a: 'evade', d: inp.evade, t: FEEL.inputBuffer ? T.inputBufferS : 0 };
    if (inp.torpedo) p.buf = { a: 'torp', t: FEEL.inputBuffer ? T.inputBufferS : 0 };
    if (p.buf) {
      const ok = p.buf.a === 'evade' ? this.tryEvade(p.buf.d) : this.tryTorpedo();
      if (ok) p.buf = null;
      else if ((p.buf.t -= dt) < 0) { this.emit('deny', { what: p.buf.a }); p.buf = null; }
    }

    // ---- integrate
    const g = damp(p.evadeT >= 0 ? T.driftGripPerS : T.gripPerS, dt);
    p.vel.x += (p.f.x * p.speed - p.vel.x) * g; p.vel.y += (p.f.y * p.speed - p.vel.y) * g; p.vel.z += (p.f.z * p.speed - p.vel.z) * g;
    let ex = 0, ey = 0, ez = 0;
    if (p.evadeT >= 0) {
      p.evadeT += dt; const u = p.evadeT / T.evadeTimeS;
      if (u >= 1) { p.evadeT = -1; p.roll = 0; }
      else {
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; p.roll = -p.evadeDir * e * Math.PI * 2;
        const s = T.evadeSpeedMps * Math.sin(u * Math.PI) * 1.5 * p.evadeDir; ex = p.r.x * s; ey = p.r.y * s; ez = p.r.z * s;
      }
    }
    p.pos.x += (p.vel.x + ex) * dt; p.pos.y += (p.vel.y + ey) * dt; p.pos.z += (p.vel.z + ez) * dt;

    if (collide(this.si, w.dd, p.pos.x, p.pos.y, p.pos.z, 5, this.hit)) {
      const h = this.hit;
      p.pos.x += h.nx * h.depth; p.pos.y += h.ny * h.depth; p.pos.z += h.nz * h.depth;
      const into = -(p.f.x * h.nx + p.f.y * h.ny + p.f.z * h.nz);
      if (into > -0.2) { const k = into + 0.35; p.f.x += h.nx * k; p.f.y += h.ny * k; p.f.z += h.nz * k; norm(p.f); norm(cross(p.r, p.f, p.u)); cross(p.u, p.r, p.f); }
      const vi = p.vel.x * h.nx + p.vel.y * h.ny + p.vel.z * h.nz;
      if (vi < 0) { p.vel.x -= h.nx * vi * 1.3; p.vel.y -= h.ny * vi * 1.3; p.vel.z -= h.nz * vi * 1.3; }
      if (p.crashT <= 0) {
        p.crashT = T.crashMercyS; p.speed *= 0.7;
        this.emit('crash', { x: p.pos.x, y: p.pos.y, z: p.pos.z, water: h.water });
        this.hurt(T.crashDamage * clamp(into + 0.4, 0.4, 1.3), h.water ? 'the sea' : h.cap ? 'a capital ship' : S.air ? 'terrain' : 'an asteroid', null, true);
        if (!p.alive) return;
      }
    }

    // ---- regeneration
    if (p.sinceHit > T.shieldDelayS) p.shield = Math.min(T.shieldMax, p.shield + T.shieldRegenPerS * dt);
    if (p.sinceHit > T.hullRegenDelayS) p.hull = Math.min(T.hullMax, p.hull + T.hullRegenPerS * dt);
    if (p.torps < T.torpedoMax) { p.torpT += dt; if (p.torpT > T.torpedoRegenS) { p.torpT = 0; p.torps++; } }

    // ---- lock on
    let lockable = false;
    if (tgt && tgt.open) {
      const d = dist(tgt, p.pos), c = ((tgt.x - p.pos.x) * p.f.x + (tgt.y - p.pos.y) * p.f.y + (tgt.z - p.pos.z) * p.f.z) / (d || 1);
      lockable = d < T.torpedoRangeM && c > Math.cos(T.torpedoConeDeg * DEG + Math.atan(tgt.r / Math.max(d, 1)));
    }
    if (lockable) {
      if (p.lockId !== tgt.id) { p.lockId = tgt.id; p.lock = 0; }
      const was = p.lock; p.lock = Math.min(1, p.lock + dt / T.torpedoLockS); p.lockT = T.torpedoLockGraceS;
      if (was < 1 && p.lock >= 1 && p.torps > 0) this.emit('lock');
    } else if ((p.lockT -= dt) <= 0) { p.lock = Math.max(0, p.lock - dt * 2); if (p.lock === 0) p.lockId = 0; }

    // ---- cannons
    const oc = w.oc > 0;
    p.fireT -= dt; p.cool -= dt;
    if (p.over > 0) { p.over -= dt; p.heat = Math.max(T.overheatResume * 0.5, p.heat - dt / T.overheatLockS * 0.6); }
    else if (p.cool <= 0) p.heat = Math.max(0, p.heat - T.coolPerS * dt);
    const canFire = w.st !== ST.INTRO || w.tt < 15;
    p.firing = false;
    if (inp.fire && canFire) {
      if (p.over > 0) { if (!p.fireDenied) { p.fireDenied = true; this.emit('deny', { what: 'heat' }); } }
      else {
        p.firing = true;
        if (p.fireT <= 0) { this.fireCannon(); p.fireT = T.fireIntervalS * (oc ? 0.7 : 1); if (!oc) p.heat += T.heatPerShot; p.cool = T.coolDelayS;
          if (p.heat >= 1) { p.heat = 1; p.over = T.overheatLockS; this.emit('overheat'); } }
      }
    } else p.fireDenied = false;
    if (p.fireT < 0) p.fireT = 0;
  }

  // Stick input that turns the nose toward a point.
  steerTo(x, y, z, gain = 3) {
    const p = this.p, d = norm(set(this._s || (this._s = v3()), x - p.pos.x, y - p.pos.y, z - p.pos.z));
    let sx = dot(d, p.r), sy = dot(d, p.u); const f = dot(d, p.f);
    if (f < 0) { const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l; if (l < 0.05) sx = 1; return [sx, sy]; }
    return [clamp(sx * gain, -1, 1), clamp(sy * gain, -1, 1)];
  }

  lead(t, out, speed = T.boltSpeedMps) {
    const p = this.p; let tt = dist(t, p.pos) / speed;
    for (let i = 0; i < 2; i++) { set(out, t.x + t.vx * tt, t.y + t.vy * tt, t.z + t.vz * tt); tt = dist(out, p.pos) / speed; }
    return out;
  }

  pickTarget(inp) {
    const p = this.p; let cur = this.targets.get(p.target);
    if (cur && !cur.open) { cur = null; p.target = 0; }
    const scoreOf = t => {
      const dx = t.x - p.pos.x, dy = t.y - p.pos.y, dz = t.z - p.pos.z, d = len3(dx, dy, dz) || 1;
      const c = (dx * p.f.x + dy * p.f.y + dz * p.f.z) / d;
      return (1 - c) * 3000 + d * 0.6 - (t.obj ? (t.sub ? 500 : 1400) : 0) + (t.sub && !t.obj ? 900 : 0);
    };
    if (inp.cycle) {
      const list = [...this.targets.values()].filter(t => t.open).sort((a, b) => scoreOf(a) - scoreOf(b));
      if (list.length) { const i = list.indexOf(cur); p.target = list[(i + 1) % list.length].id; p.manual = 6; this.emit('target'); }
      return;
    }
    p.manual = (p.manual || 0) - 1 / 60;
    p.pickT = (p.pickT || 0) - 1 / 60;
    if (cur && (p.pickT > 0 || p.manual > 0)) return;
    p.pickT = 0.25;
    let best = null, bs = 1e9;
    for (const t of this.targets.values()) { if (!t.open) continue; const s = scoreOf(t); if (s < bs) { bs = s; best = t; } }
    if (best && best !== cur && (!cur || bs < scoreOf(cur) - 350)) { if (!(p.lock > 0.5 && cur)) p.target = best.id; }
  }

  muzzle(i, out) {
    // cannon tips with the foils open, in ship space
    const p = this.p, sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, a = 26 * DEG * p.foil;
    const lx = 5.75 - 0.84, ly = 0.19 * sy;
    const x = sx * (0.84 + lx * Math.cos(a) - ly * sy * Math.sin(a)), y = sy * (lx * Math.sin(a)) + ly * Math.cos(a), z = 2.15;
    const c = Math.cos(p.bank + p.roll), s = Math.sin(p.bank + p.roll), bx = x * c - y * s, by = x * s + y * c;
    return set(out, p.pos.x + p.r.x * bx + p.u.x * by + p.f.x * z, p.pos.y + p.r.y * bx + p.u.y * by + p.f.y * z, p.pos.z + p.r.z * bx + p.u.z * by + p.f.z * z);
  }

  fireCannon() {
    const p = this.p, order = [0, 3, 1, 2], gi = order[p.gun++ % 4];
    const m = this.muzzle(gi, v3());
    const aimD = 700, A = v3();
    const tgt = this.targets.get(p.target); let homing = 0;
    const cone = (this.touch ? T.aimAssistTouchDeg : T.aimAssistDeg) * DEG * this.assist.aim;
    let best = null, ba = cone;
    if (FEEL.aimAssist) for (const t of this.targets.values()) {
      if (!t.open) continue; const d = dist(t, p.pos); if (d > T.boltSpeedMps * T.boltLifeS) continue;
      this.lead(t, A); const l = dist(A, p.pos) || 1;
      const ang = Math.acos(clamp(((A.x - p.pos.x) * p.f.x + (A.y - p.pos.y) * p.f.y + (A.z - p.pos.z) * p.f.z) / l, -1, 1)) - (t === tgt ? 0.01 : 0) - (t.sub ? Math.atan(t.r / d) * 0.5 : 0);
      if (ang < ba) { ba = ang; best = t; }
    }
    if (best) { this.lead(best, A); homing = best.id; }
    else set(A, p.pos.x + p.f.x * aimD, p.pos.y + p.f.y * aimD, p.pos.z + p.f.z * aimD);
    const d = norm(set(v3(), A.x - m.x, A.y - m.y, A.z - m.z));
    this.bolts.push({ x: m.x, y: m.y, z: m.z, dx: d.x, dy: d.y, dz: d.z, sp: T.boltSpeedMps + p.speed * 0.5, life: T.boltLifeS, side: 0, dmg: T.boltDamage, own: true, home: homing, age: 0 });
    this.total.shots++;
    this.emit('fire', { x: m.x, y: m.y, z: m.z, own: true });
  }

  tryEvade(dir) {
    const p = this.p; if (p.evadeCd > 0 || p.evadeT >= 0) return false;
    p.evadeT = 0; p.evadeCd = T.evadeCooldownS; p.evadeDir = dir < 0 ? -1 : 1;
    // shake missiles
    let perfect = false;
    for (const m of this.missiles) if (m.side === 1 && m.home === 'me') { const d = dist(m, p.pos); if (d < 500) { m.home = 0; if (d < T.missileSpeedMps * (T.perfectDodgeWindowS + 0.6)) perfect = true; } }
    if (!perfect) for (const b of this.bolts) if (b.side === 1 && b.aimed && dist(b, p.pos) < b.sp * T.perfectDodgeWindowS) { perfect = true; break; }
    if (perfect) { this.bonus += T.perfectDodgeBonus; p.boost = Math.min(1, p.boost + 0.3); p.evadeCd *= 0.5; }
    this.emit('evade', { perfect });
    return true;
  }

  tryTorpedo() {
    const p = this.p; if (p.torps <= 0 || p.torpCd > 0 || this.view.st === ST.INTRO) return false;
    const t = p.lock >= 1 ? this.targets.get(p.lockId) : null;
    p.torps--; p.torpCd = T.torpedoCooldownS;
    this.missiles.push({ x: p.pos.x - p.u.x * 1.5, y: p.pos.y - p.u.y * 1.5, z: p.pos.z - p.u.z * 1.5, dx: p.f.x, dy: p.f.y, dz: p.f.z, sp: p.speed + 60, max: T.torpedoSpeedMps + 100, turn: T.torpedoTurnRadS, life: 6, side: 0, home: t ? t.id : 0, dmg: T.torpedoDamage, own: true, age: 0 });
    this.emit('torpedo', { locked: !!t, id: t ? t.id : 0 });
    return true;
  }

  hurt(dmg, src, from, crash) {
    const p = this.p;
    if (!p.alive || this.attract || this.god) return;
    if (!crash && (p.protect > 0 || (p.evadeT >= 0 && p.evadeT < T.evadeInvulnS))) return;
    if (this.view.st >= ST.WON) return;
    dmg *= this.assist.dmg * (1 + 0.15 * tierOf(this.n));
    p.sinceHit = 0;
    const absorbed = crash ? 0 : Math.min(p.shield, dmg);
    p.shield -= absorbed; let rest = dmg - absorbed;
    if (absorbed > 0 && p.shield <= 0) this.emit('shieldDown');
    if (rest > 0) {
      if (FEEL.lastStand && p.hull > T.lastStandHull * 0.5 && rest >= p.hull) rest = p.hull - 1;
      else if (FEEL.lastStand && p.hull < 20) rest *= 0.6;
      p.hull -= rest;
    }
    this.emit('hurt', { dmg, shield: absorbed >= dmg, from, src });
    if (p.hull <= 0) {
      p.hull = 0; p.alive = false; p.deadT = 0; p.killer = src; p.streak = 0; p.firing = p.boosting = false;
      this.send([OP.DOWN, 0, 0]);
      this.emit('death', { x: p.pos.x, y: p.pos.y, z: p.pos.z, src });
    }
  }

  // ------------------------------------------------------------ wingmen
  setPeer(seat, name, s) {
    let m = this.mates.get(seat);
    if (!m) { m = { seat, name, bot: false, x: s.x, y: s.y, z: s.z, fireT: 0 }; this.mates.set(seat, m); this.emit('peerJoin', { name }); }
    const row = this.view.p.find(q => q[0] === seat);
    Object.assign(m, s, { slot: row ? row[1] : seat % 4 });
  }
  peerTorpedo(seat, id) {
    const m = this.mates.get(seat); if (!m) return;
    this.missiles.push({ x: m.x, y: m.y, z: m.z, dx: m.dx, dy: m.dy, dz: m.dz, sp: m.sp + 60, max: T.torpedoSpeedMps + 100, turn: T.torpedoTurnRadS, life: 5, side: 0, home: id, dmg: 0, age: 0 });
  }
  dropPeer(seat) { const m = this.mates.get(seat); if (m) { this.mates.delete(seat); this.emit('peerLeave', { name: m.name }); } }

  updateMates(dt) {
    const p = this.p;
    if (!this.net && !this.noBots) {
      const mine = this.me ? this.me[1] : 0;
      const want = this.attract ? 3 : 2;
      let have = 0; for (const m of this.mates.values()) if (m.bot) have++;
      for (let i = have; i < want; i++) {
        const slot = (mine + i + 1) % 4, side = i % 2 ? -1 : 1, o = 35 + i * 20;
        this.mates.set(-1 - i, { seat: -1 - i, bot: true, i, name: WINGMEN[i], slot, x: p.pos.x + p.r.x * o * side - p.f.x * 20, y: p.pos.y + 6 * i, z: p.pos.z + p.r.z * o * side - p.f.z * 20,
          dx: p.f.x, dy: p.f.y, dz: p.f.z, sp: p.speed, bank: 0, tgt: 0, cd: 2, burst: 0, fireT: 0, think: 0, alive: true });
      }
    }
    for (const m of this.mates.values()) {
      if (m.bot) this.flyBot(m, dt);
      else {
        m.fireT -= dt;
        if (m.fire && !m.down && m.fireT <= 0) {
          m.fireT = T.fireIntervalS * 1.5;
          let dx = m.dx, dy = m.dy, dz = m.dz; const t = this.targets.get(m.tgt);
          if (t) { const l = dist(t, m) || 1, tt = l / T.boltSpeedMps; const ax = t.x + t.vx * tt - m.x, ay = t.y + t.vy * tt - m.y, az = t.z + t.vz * tt - m.z, al = len3(ax, ay, az) || 1;
            if ((ax * dx + ay * dy + az * dz) / al > 0.97) { dx = ax / al; dy = ay / al; dz = az / al; } }
          m.gun = -(m.gun || 1);
          this.bolts.push({ x: m.x - dz * 5 * m.gun, y: m.y, z: m.z + dx * 5 * m.gun, dx, dy, dz, sp: T.boltSpeedMps, life: 0.9, side: 0, dmg: 0, age: 0, home: t ? t.id : 0 });
          this.emit('fire', { x: m.x, y: m.y, z: m.z, ally: true });
        }
      }
    }
  }

  flyBot(m, dt) {
    const p = this.p, S = this.S;
    m.think -= dt; m.cd -= dt;
    let t = this.targets.get(m.tgt);
    if (t && !t.open) t = null;
    if (m.think <= 0) {
      m.think = 2 + this.rand() * 2;
      if (!t || this.rand() < 0.2) {
        let bs = 2500; t = null;
        for (const c of this.targets.values()) {
          if (!c.open || (c.sub && !c.obj)) continue;
          let s = dist(c, m) + (c.id === p.target ? 600 : 0) + this.rand() * 500;
          for (const o of this.mates.values()) if (o !== m && o.tgt === c.id) s += 800;
          if (s < bs) { bs = s; t = c; }
        }
        m.tgt = t ? t.id : 0;
      }
    }
    let tx, ty, tz, sp = T.cruiseSpeedMps;
    if (t && this.view.st === ST.FIGHT) {
      const d = dist(t, m), tt = d / T.boltSpeedMps;
      tx = t.x + t.vx * tt; ty = t.y + t.vy * tt + (t.sub ? 30 : 0); tz = t.z + t.vz * tt;
      sp = d > 800 ? 230 : clamp(t.sp || 150, 110, 200);
      if (t.sub && d < 350) { m.tgt = 0; m.think = 3; }
      const c = ((tx - m.x) * m.dx + (ty - m.y) * m.dy + (tz - m.z) * m.dz) / (d || 1);
      if (c > 0.985 && d < 800 && m.cd <= 0) { m.burst = 4; m.cd = 1.6 + this.rand() * 1.5; }
      m.fireT -= dt;
      if (m.burst > 0 && m.fireT <= 0) {
        m.burst--; m.fireT = 0.13; m.gun = -(m.gun || 1);
        const l = dist({ x: tx, y: ty, z: tz }, m) || 1;
        // wingmen soften targets but leave most kills to the player
        const dmg = this.attract ? 6 : (t.heavy ? 3 : t.hp > 0.45 ? 5 : 0);
        this.bolts.push({ x: m.x - m.dz * 5 * m.gun, y: m.y, z: m.z + m.dx * 5 * m.gun, dx: (tx - m.x) / l, dy: (ty - m.y) / l, dz: (tz - m.z) / l, sp: T.boltSpeedMps, life: 1, side: 0, dmg, bot: true, home: t.id, age: 0 });
        this.emit('fire', { x: m.x, y: m.y, z: m.z, ally: true });
      }
    } else {
      const side = m.i % 2 ? -1 : 1, o = 45 + m.i * 25;
      tx = p.pos.x + p.r.x * o * side + p.f.x * (120 + m.i * 30); ty = p.pos.y + 10 + m.i * 8 + p.f.y * 120; tz = p.pos.z + p.r.z * o * side + p.f.z * (120 + m.i * 30);
      const d = len3(tx - m.x, ty - m.y, tz - m.z);
      sp = clamp(p.speed + (d - 130) * 0.5, 90, 320);
      if (d > 3000) { m.x = p.pos.x - p.f.x * 300 + side * 50; m.y = p.pos.y + 50; m.z = p.pos.z - p.f.z * 300; }
    }
    let wx = tx - m.x, wy = ty - m.y, wz = tz - m.z, l = len3(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
    let avoid = false;
    for (let i = 1; i <= 4; i++) {
      const s = i * 90;
      if (collide(this.si, this.view.dd, m.x + m.dx * s, m.y + m.dy * s, m.z + m.dz * s, 45, this.hit)) { wx = m.dx + this.hit.nx * 2; wy = m.dy + this.hit.ny * 2; wz = m.dz + this.hit.nz * 2; avoid = true; break; }
    }
    if (S.air && m.y < groundAt(m.x, m.z) + 80) { wy += 1; avoid = true; }
    l = len3(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
    const side = wx * -m.dz + wz * m.dx;
    m.bank += (clamp(-side * 4, -1.2, 1.2) - m.bank) * damp(4, dt);
    turnToward(m, wx, wy, wz, (avoid ? 3 : 1.5) * dt);
    m.sp += (sp - m.sp) * damp(1.5, dt);
    m.x += m.dx * m.sp * dt; m.y += m.dy * m.sp * dt; m.z += m.dz * m.sp * dt;
    m.boost = m.sp > 210;
  }

  // ------------------------------------------------------------ incoming fire
  enemyFire(dt) {
    const p = this.p, w = this.view;
    this.threat = 0; this.incoming = null;
    if (w.st !== ST.FIGHT) return;
    this.missileT -= dt;
    for (const t of this.targets.values()) {
      t.cd -= dt;
      if (t.sub) { if (t.kind === 'turret' && t.hp > 0) this.turretFire(t, dt); continue; }
      const onMe = t.tgt === this.seat && p.alive;
      if (onMe && dist(t, p.pos) < 1000) {
        const behind = ((t.x - p.pos.x) * p.f.x + (t.y - p.pos.y) * p.f.y + (t.z - p.pos.z) * p.f.z) < 0;
        if (behind) this.threat++;
      }
      if (t.fire === 2) { // bombing the cruiser
        if (t.cd <= 0) { t.cd = 0.5 + this.rand() * 0.6; const c = this.S.caps.find(q => q.side === 0); this.lob(t, c.x + (this.rand() - 0.5) * 200, c.y, c.z + (this.rand() - 0.5) * 300, 500, 0, 2); }
        continue;
      }
      // choose whom this burst is for
      let V = null;
      if (t.fire === 1) {
        if (onMe) V = { x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, me: true };
        else { const m = this.mates.get(t.tgt); if (m) V = { x: m.x, y: m.y, z: m.z, vx: m.dx * m.sp, vy: m.dy * m.sp, vz: m.dz * m.sp }; }
      } else if (!this.net && t.cd <= 0 && !t.burst) {
        for (const m of this.mates.values()) {
          const d = dist(m, t); if (d < 700 && ((m.x - t.x) * t.dx + (m.y - t.y) * t.dy + (m.z - t.z) * t.dz) / d > 0.97) { t.vm = m; t.burst = 4; t.cd = 2.5; t.bt = 0; break; }
        }
      }
      if (!V && t.vm && t.burst > 0) { const m = t.vm; V = { x: m.x, y: m.y, z: m.z, vx: m.dx * m.sp, vy: m.dy * m.sp, vz: m.dz * m.sp }; }
      if (!V) { t.wind = 0; if (!t.vm) t.burst = 0; if (!t.fire) t.shots = Math.max(0, t.shots - dt); continue; }
      if (t.burst <= 0) {
        t.vm = null;
        if (t.cd > 0) continue;
        if (t.wind <= 0 && V.me) this.emit('windup', { t });
        t.wind += dt;
        if (t.wind < T.enemyWindupS) continue;
        t.wind = 0; t.burst = T.enemyBurstShots + (t.k === KIND.ace ? 3 : 0); t.bt = 0; t.cd = T.enemyCooldownS * (0.7 + this.rand() * 0.6);
      }
      t.bt -= dt;
      if (t.bt <= 0) {
        t.bt = T.enemyBurstGapS; t.burst--;
        const d = dist(t, V), tt = d / T.enemyBoltSpeedMps;
        let miss = (this.rand() - 0.5) * 2 * T.enemySpreadDeg * DEG * d;
        let aimed = true;
        if (V.me) { t.shots++; if (FEEL.firstShotsMiss && t.shots <= T.enemyMissShots) { miss = (t.shots % 2 ? 1 : -1) * 14; aimed = false; } }
        else miss += 10;
        const ox = -t.dz * miss, oz = t.dx * miss, oy = (this.rand() - 0.5) * T.enemySpreadDeg * DEG * d;
        t.gun = -(t.gun || 1);
        const b = this.lob({ x: t.x + t.dx * 4 - t.dz * t.gun, y: t.y + t.dy * 4 - 0.5, z: t.z + t.dz * 4 + t.dx * t.gun }, V.x + V.vx * tt + ox, V.y + V.vy * tt + oy, V.z + V.vz * tt + oz, T.enemyBoltSpeedMps, V.me ? T.enemyBoltDamage * KINDS[t.k].dmg : 0, 1.8);
        b.aimed = aimed && V.me; b.src = t.name;
        if (t.burst <= 0) t.vm = null;
      }
      // aces launch seekers
      if (V.me && (t.k === KIND.ace || (t.k === KIND.interceptor && this.n > 0)) && this.missileT <= 0 && dist(t, p.pos) > 350) {
        this.missileT = T.missileGapS * (t.k === KIND.ace ? 0.7 : 1.6);
        this.missiles.push({ x: t.x, y: t.y, z: t.z, dx: t.dx, dy: t.dy, dz: t.dz, sp: t.sp, max: T.missileSpeedMps, turn: T.missileTurnRadS, life: T.missileLifeS, side: 1, home: 'me', dmg: T.missileDamage, age: -T.missileWarnS * 0.5, src: t.name, from: t.id });
        this.emit('missile', { t });
      }
    }
  }

  lob(o, x, y, z, sp, dmg, life) {
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, l = len3(dx, dy, dz) || 1;
    const b = { x: o.x, y: o.y, z: o.z, dx: dx / l, dy: dy / l, dz: dz / l, sp, life, side: 1, dmg, age: 0 };
    this.bolts.push(b); this.emit('fire', { x: o.x, y: o.y, z: o.z, enemy: true, heavy: !!o.sub });
    return b;
  }

  turretFire(t) {
    if (t.cd > 0) return;
    const p = this.p, s = t.sub;
    t.cd = T.turretGapS * (0.6 + this.rand() * 0.8) * (s.heavy ? 1.3 : 1);
    let V = null; const d = dist(t, p.pos);
    const above = (p.pos.y - t.y) * s.n[1] > -20;
    if (p.alive && d < T.turretRangeM && above && this.rand() < 0.6) V = { x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, me: true };
    else for (const m of this.mates.values()) if (dist(t, m) < T.turretRangeM * 1.3) { V = { x: m.x, y: m.y, z: m.z, vx: m.dx * m.sp, vy: m.dy * m.sp, vz: m.dz * m.sp }; break; }
    if (!V) {
      // harass the allied cruiser for spectacle
      const c = this.S.caps.find(q => q.side === 0);
      if (c && this.rand() < 0.5 && s.n[1] > 0) { const b = this.lob(t, c.x + (this.rand() - .5) * 300, c.y + 40, c.z + (this.rand() - .5) * 300, T.turretBoltSpeedMps, 0, 5); b.heavy = true; }
      return;
    }
    const dd = dist(t, V), tt = dd / T.turretBoltSpeedMps, e = 10 + dd * 0.02;
    t.aim = V;
    for (let i = 0; i < 2; i++) {
      const b = this.lob({ x: t.x, y: t.y + s.n[1] * 6, z: t.z, sub: true }, V.x + V.vx * tt + (this.rand() - .5) * e * 2, V.y + V.vy * tt + (this.rand() - .5) * e * 2, V.z + V.vz * tt + (this.rand() - .5) * e * 2, T.turretBoltSpeedMps * (1 + i * 0.06), V.me ? T.turretDamage : 0, 2.6);
      b.heavy = true; b.src = t.name; b.aimed = !!V.me;
    }
  }

  damageTarget(t, dmg, b) {
    t.flash = 1;
    if (b.own) { this.total.hits += b.torp ? 0 : 1; this.emit('hit', { t, x: b.x, y: b.y, z: b.z, heavy: !!b.torp }); }
    else this.emit('spark', { x: b.x, y: b.y, z: b.z });
    if (dmg <= 0) return;
    if (b.bot) { if (this.b) { const u = t.sub ? null : this.b.en.find(e => e.id === t.id); if (t.sub || (u && (this.attract || u.hp > dmg * 2))) { if (this.attract) command(this.b, this.seat, [OP.HIT, t.id, dmg]); else if (u) u.hp -= dmg; } } return; }
    this.send([OP.HIT, t.id, Math.min(R.maxHit, Math.round(dmg))]);
    if (this.net) t.hp = Math.max(0.01, t.hp - dmg / t.max);
  }

  moveBolts(dt) {
    const p = this.p, B = this.bolts, w = this.view;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; b.life -= dt; b.age += dt;
      let dead = b.life <= 0;
      if (!dead) {
        if (b.home) { const t = this.targets.get(b.home); if (t && !t.sub) { const d = dist(t, b), tt = d / b.sp; const ax = t.x + t.vx * tt - b.x, ay = t.y + t.vy * tt - b.y, az = t.z + t.vz * tt - b.z, l = len3(ax, ay, az) || 1; turnToward(b, ax / l, ay / l, az / l, 1.5 * dt); } }
        const s = b.sp * dt;
        if (b.side === 0) {
          for (const t of this.targets.values()) {
            if (!t.open && !(t.sub && t.hp > 0)) continue;
            const r = t.r + (t.sub ? 2 : T.enemyHitPadM);
            if (segHit(b, s, t.x, t.y, t.z, r)) {
              if (t.open) this.damageTarget(t, b.dmg, b); else if (b.own) this.emit('blocked', { t, x: b.x, y: b.y, z: b.z });
              dead = true; break;
            }
          }
        } else if (p.alive && b.dmg > 0) {
          if (segHit(b, s, p.pos.x, p.pos.y, p.pos.z, T.playerHurtRadiusM + (b.heavy ? 2 : 0))) { this.hurt(b.dmg, b.src || 'enemy fire', { x: -b.dx, y: -b.dy, z: -b.dz }); dead = true; }
          else if (!b.near && segHit(b, s, p.pos.x, p.pos.y, p.pos.z, 22)) { b.near = true; this.emit('whizz', { x: b.x, y: b.y, z: b.z }); }
        }
        b.x += b.dx * s; b.y += b.dy * s; b.z += b.dz * s;
        if (!dead && !(b.heavy && b.age < 0.15) && collide(this.si, w.dd, b.x, b.y, b.z, 0, this.hit)) {
          // the collision grid is coarse: let shots through to an exposed subsystem
          const st = this.hit.cap && b.side === 0 ? this.subNear(b, 90) : null;
          if (st) { if (st.open) this.damageTarget(st, b.dmg, b); else if (b.own) this.emit('blocked', { t: st, x: b.x, y: b.y, z: b.z }); B[i] = B[B.length - 1]; B.pop(); continue; }
          dead = true; this.emit('impact', { x: b.x, y: b.y, z: b.z, side: b.side, water: this.hit.water, heavy: b.heavy }); }
      }
      if (dead) { B[i] = B[B.length - 1]; B.pop(); }
    }
  }

  // Subsystem whose volume the bolt's path crosses within `reach` metres.
  subNear(b, reach) {
    for (let i = 0; i < this.subs.length; i++) {
      const t = this.targets.get(R.subBase + i);
      if (t.hp > 0 && segHit(b, reach + t.r, t.x, t.y, t.z, t.r + 4)) return t;
    }
    return null;
  }

  moveMissiles(dt) {
    const p = this.p, M = this.missiles;
    for (let i = M.length - 1; i >= 0; i--) {
      const m = M[i]; m.age += dt; m.life -= dt;
      let boom = m.life <= 0;
      if (m.age < 0) { const t = this.targets.get(m.from); if (!t) { M.splice(i, 1); continue; } m.x = t.x; m.y = t.y; m.z = t.z; m.dx = t.dx; m.dy = t.dy; m.dz = t.dz; this.incoming = m; continue; }
      m.sp += (m.max - m.sp) * damp(2.5, dt);
      let T_ = null;
      if (m.home === 'me') { if (p.alive) { T_ = { x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, r: 6 }; this.incoming = m; } else m.home = 0; }
      else if (m.home) { T_ = this.targets.get(m.home); if (!T_ || (m.side === 0 && !T_.open && m.own)) { T_ = null; m.home = 0; } }
      if (T_) {
        const d = dist(T_, m), tt = Math.min(1, d / m.sp) * 0.8;
        const ax = T_.x + T_.vx * tt - m.x, ay = T_.y + T_.vy * tt - m.y, az = T_.z + T_.vz * tt - m.z, l = len3(ax, ay, az) || 1;
        turnToward(m, ax / l, ay / l, az / l, m.turn * dt * (m.age < 0.25 ? 0.3 : 1));
      }
      const s = m.sp * dt;
      if (m.side === 0) {
        for (const t of this.targets.values()) if (t.open && segHit(m, s, t.x, t.y, t.z, t.r + 6)) { m.torp = true; this.damageTarget(t, m.dmg * (t.heavy ? T.torpedoHeavyMul : 1), m); boom = true; break; }
      } else if (p.alive && segHit(m, s, p.pos.x, p.pos.y, p.pos.z, 9)) {
        if (m.home === 'me' || dist(m, p.pos) < 8) { this.hurt(m.dmg, `a missile from a ${m.src}`, { x: -m.dx, y: -m.dy, z: -m.dz }); boom = true; }
      }
      m.x += m.dx * s; m.y += m.dy * s; m.z += m.dz * s;
      if (!boom && collide(this.si, this.view.dd, m.x, m.y, m.z, 0, this.hit)) {
        boom = true;
        // splash onto a nearby subsystem
        if (m.side === 0 && T_ && T_.sub && dist(T_, m) < T_.r + 120) { m.torp = true; this.damageTarget(T_, m.dmg * T.torpedoHeavyMul, m); }
      }
      if (boom) { this.emit('boom', { x: m.x, y: m.y, z: m.z, side: m.side }); M.splice(i, 1); if (this.incoming === m) this.incoming = null; }
    }
  }
}

export function turnToward(o, x, y, z, maxA) {
  const c = clamp(o.dx * x + o.dy * y + o.dz * z, -1, 1), a = Math.acos(c);
  if (a <= maxA || a < 1e-5) { o.dx = x; o.dy = y; o.dz = z; return; }
  let px = x - o.dx * c, py = y - o.dy * c, pz = z - o.dz * c, l = len3(px, py, pz);
  if (l < 1e-5) { px = -o.dz; py = 0; pz = o.dx; l = len3(px, py, pz) || 1; }
  const k = Math.cos(maxA), s = Math.sin(maxA) / l;
  o.dx = o.dx * k + px * s; o.dy = o.dy * k + py * s; o.dz = o.dz * k + pz * s;
  l = len3(o.dx, o.dy, o.dz); o.dx /= l; o.dy /= l; o.dz /= l;
}
function segHit(b, s, x, y, z, r) {
  const rx = x - b.x, ry = y - b.y, rz = z - b.z;
  const t = clamp(rx * b.dx + ry * b.dy + rz * b.dz, 0, s);
  const cx = rx - b.dx * t, cy = ry - b.dy * t, cz = rz - b.dz * t;
  return cx * cx + cy * cy + cz * cz < r * r;
}
