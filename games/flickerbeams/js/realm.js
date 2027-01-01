// Authoritative world simulation: foes, bosses, encounters and shared progress.
// Runs in the browser when alone and on the hub when two or more share a sea.
import { T, F, ENEMIES, KINDS } from './tuning.js';
import { world, computeOpen, moveBody, walkable, nearestFloor, lineClear, pathClear, flowField, W, cellAt, FLOOR } from './world.js';
import { ATK, ATK_IDS, total, lineLen, moveU } from './attacks.js';
import { rng, clamp, turn, wrap, TAU } from './util.js';

export const ST = ['idle', 'move', 'wind', 'act', 'recover', 'stun', 'spawn', 'under', 'stagger'];
export const MAX_FOES = 28, MAX_ATKS = 40;
export const blankProg = () => ({ keys: 0, clr: 0, bosses: 0, sw: 0, pads: 0 });
export const PROG_MAX = { keys: (1 << world.keys.length) - 1, clr: (1 << world.encs.length) - 1, bosses: 7, sw: 15, pads: (1 << world.pads.length) - 1 };
export const BOSSES = ['harbour', 'reel', 'queen'];

const isBoss = f => f.def.boss !== undefined;

export class Realm {
  constructor({ seed = 1, prog = null, coop = false } = {}) {
    this.rand = rng(seed);
    this.t = 0;
    this.coop = coop;
    this.prog = { ...blankProg(), ...(prog || {}) };
    this.players = new Map();
    this.foes = [];
    this.atks = [];
    this.active = new Map(); // enc id -> {wave, wait, t}
    this.events = []; // {n, type, ...}
    this.evN = 0;
    this.nextId = 1; this.nextAtk = 1;
    this.chorus = 0;
    this.open = computeOpen(this.prog, this.active);
    this.roused = new Set();
    this.fields = new Map();
    this.hpScale = 1;
    this.dmgScale = 1;
    for (const d of world.dummies) this.spawn('dummy', d.x, d.z, { instant: true });
  }

  // ------------------------------------------------------------ players
  addPlayer(id, x = world.start.x, z = world.start.z, bot = false) {
    const p = { id, x, z, alive: true, down: false, bot, budget: 120, lastHurt: -9, reviveT: 0 };
    this.players.set(id, p);
    return p;
  }
  removePlayer(id) { this.players.delete(id); this.fields.delete(id); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  emit(type, o = {}) {
    const e = { n: ++this.evN, type, t: this.t, ...o };
    this.events.push(e);
    if (this.events.length > 32) this.events.shift();
    return e;
  }
  refresh() { computeOpen(this.prog, this.active, this.open); this.fields.clear(); }

  // ------------------------------------------------------------ foes
  spawn(kind, x, z, o = {}) {
    if (this.foes.length >= MAX_FOES) return null;
    const def = ENEMIES[kind];
    if (!def.fly || def.boss !== undefined) { const f = nearestFloor(x, z, this.open, 8, Math.min(def.r, 1)); if (f) { x = f.x; z = f.z; } }
    const extra = Math.max(0, this.near(x, z, 40) - 1);
    let scale = kind === 'dummy' ? 1 : (1 + extra * T.hpPerExtraPlayer) * this.hpScale;
    if (def.boss !== undefined && [...this.players.values()].some(p => p.bot)) scale *= T.echoBossHp;
    const f = {
      id: this.nextId++ % 100000 || 1, kind, def, x, z, a: o.a ?? Math.PI / 2, hp: Math.round(def.hp * scale), max: Math.round(def.hp * scale),
      st: o.instant ? 'idle' : 'spawn', stT: 0, cd: 0.6 + this.rand() * 1.0, kx: 0, kz: 0, enc: o.enc ?? -1, home: { x, z },
      tgt: null, att: null, strafe: this.rand() < 0.5 ? 1 : -1, hitBy: new Map(), seen: 0, shots: 0, phase: 0, step: 0, roam: o.roam ?? -1,
      guard: !!def.shield, lastHit: -9, stag: 0, awake: o.enc !== undefined,
    };
    if (this.nextId > 99999) this.nextId = 1;
    this.foes.push(f);
    return f;
  }
  near(x, z, r) { let n = 0; for (const p of this.players.values()) if (!p.bot && Math.hypot(p.x - x, p.z - z) < r) n++; return n; }
  setSt(f, st) { f.st = st; f.stT = 0; }
  foe(id) { return this.foes.find(f => f.id === id); }

  attack(f, k, x, z, a, p = 0, delay = 0) {
    if (this.atks.length >= MAX_ATKS) this.atks.shift();
    const att = { id: this.nextAtk++ % 100000, k, x, z, a: wrap(a), t0: this.t + delay, p, s: f ? f.id : 0 };
    if (this.nextAtk > 99999) this.nextAtk = 1;
    if (ATK[k].move) att.p = this.reach(x, z, att.a, p > 0 ? p : ATK[k].len, f);
    this.atks.push(att);
    return att;
  }
  // how far a moving strike can travel before a wall or edge
  reach(x, z, a, len, f) {
    const c = Math.cos(a), s = Math.sin(a), r = f ? Math.min(f.def.r, 1.5) : 0.5;
    let d = 0;
    while (d < len) {
      const n = d + 0.25;
      if (!walkable(x + c * (n + r), z + s * (n + r), this.open)) break;
      d = n;
    }
    return Math.max(0.25, d);
  }
  cancel(f) {
    // remove telegraphs that have not fired
    this.atks = this.atks.filter(a => !(a.s === f.id && this.t < a.t0 + ATK[a.k].wind));
    f.att = null;
  }

  // ------------------------------------------------------------ damage
  // Returns the damage dealt (0 if blocked or ignored).
  damage(pid, fid, amt, ang = 0, knock = 0, flags = 0) {
    const f = this.foe(fid);
    if (!f || f.hp <= 0 || f.st === 'spawn' || f.st === 'under') return 0;
    const p = this.players.get(pid);
    if (this.coop && p) {
      if (Math.hypot(p.x - f.x, p.z - f.z) > 40) return 0;
      amt = Math.min(amt, p.budget);
      if (amt <= 0) return 0;
      p.budget -= amt;
    }
    const heavy = flags & 1, unblockable = flags & 2;
    if (f.guard && !unblockable && f.st !== 'recover' && f.st !== 'stun' && Math.abs(wrap(ang + Math.PI - f.a)) < 1.25) {
      if (heavy && flags & 4) { this.setSt(f, 'stun'); this.cancel(f); f.stunS = 1.6; this.emit('break', { f: f.id, x: f.x, z: f.z }); }
      else { this.emit('block', { f: f.id, x: f.x, z: f.z, by: pid }); return 0; }
    }
    if (f.st === 'stagger') amt *= 1.5;
    // resonance: another princess struck this foe a moment ago
    let res = false;
    for (const [o, t] of f.hitBy) if (o !== pid && this.t - t < T.resonanceWindowS) res = true;
    const echo = res && (p?.bot || [...f.hitBy].every(([o, t]) => o === pid || this.t - t >= T.resonanceWindowS || this.players.get(o)?.bot));
    if (res) amt *= 1 + (echo ? T.echoResonanceBonus : T.resonanceBonus);
    if (f.kind !== 'dummy' && this.players.size > 1 && !this.bursting) {
      const before = this.chorus;
      const gain = (res ? T.chorusPerResonance : T.chorusPerHit) * (p?.bot || echo ? T.echoChorusScale : 1) * (isBoss(f) ? T.chorusBossScale : 1);
      this.chorus = Math.min(T.chorusMax, this.chorus + gain);
      if (before < T.chorusMax && this.chorus >= T.chorusMax) this.emit('chorusReady');
    }
    f.hitBy.set(pid, this.t);
    f.lastHit = this.t;
    amt = Math.round(amt * this.dmgScale * 10) / 10;
    f.hp -= amt;
    f.awake = true;
    if (res) this.emit('res', { f: f.id, x: f.x, z: f.z, by: pid });
    if (f.def.mass < 50) {
      const k = knock / f.def.mass * (f.st === 'act' ? 0.2 : 1);
      f.kx = Math.cos(ang) * k; f.kz = Math.sin(ang) * k;
      // light foes flinch out of their approach; heavies only on a heavy blow
      if ((f.def.mass < 1 && f.st !== 'act' && !(f.kind === 'buoy' && f.st === 'wind')) || (heavy && f.def.mass < 2 && f.st !== 'act')) {
        if (f.st === 'wind' && f.att && !heavy && this.t > f.att.t0 + ATK[f.att.k].wind * 0.6) { /* committed */ }
        else { this.cancel(f); this.setSt(f, 'stun'); f.stunS = heavy ? 0.5 : 0.22; }
      }
    }
    if (isBoss(f)) this.bossHurt(f, amt);
    if (f.hp <= 0) this.kill(f, pid);
    return amt;
  }
  kill(f, pid, how = 'kill') {
    f.hp = 0; f.dead = true;
    this.cancel(f);
    if (f.kind === 'dummy') { f.dead = false; f.hp = f.max; this.setSt(f, 'spawn'); f.stT = -1.5; this.emit('kill', { f: f.id, k: f.kind, x: f.x, z: f.z, by: pid }); return; }
    const credit = [...f.hitBy.keys()];
    this.emit(how, { f: f.id, k: f.kind, x: f.x, z: f.z, by: pid, c: credit });
    this.foes.splice(this.foes.indexOf(f), 1);
    if (isBoss(f)) {
      this.atks = [];
      for (const o of this.foes) if (o.enc === f.enc) { o.dead = true; this.emit('kill', { f: o.id, k: o.kind, x: o.x, z: o.z, by: 0, c: [] }); }
      this.foes = this.foes.filter(o => !o.dead);
      this.prog.bosses |= 1 << f.def.boss;
    }
  }
  perfect(pid) {
    if (this.players.size > 1) {
      const b = this.chorus;
      this.chorus = Math.min(T.chorusMax, b + T.chorusPerPerfect);
      if (b < T.chorusMax && this.chorus >= T.chorusMax) this.emit('chorusReady');
    }
  }
  // Release the shared chorus around a player.
  burst(pid) {
    const p = this.players.get(pid);
    if (!p || !p.alive || this.chorus < T.chorusMax) return false;
    this.chorus = 0;
    this.emit('chorus', { by: pid, x: p.x, z: p.z });
    this.atks = this.atks.filter(a => ATK[a.k].shape !== 'shots' && !(this.t < a.t0 + ATK[a.k].wind && !isBoss(this.foe(a.s) || { def: {} })));
    this.bursting = true;
    for (const f of [...this.foes]) {
      if (f.att && !this.atks.includes(f.att)) { f.att = null; this.setSt(f, 'recover'); }
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d > T.chorusRadiusM + f.def.r || f.kind === 'dummy') continue;
      const save = p.budget; p.budget = 1e9;
      if (isBoss(f)) { this.damage(pid, f.id, T.chorusBossDmg, 0, 0, 2); if (!f.dead) this.stagger(f, 2.2); }
      else this.damage(pid, f.id, T.chorusDmg, Math.atan2(f.z - p.z, f.x - p.x), 14, 7);
      p.budget = save;
    }
    this.bursting = false; this.chorus = 0;
    return true;
  }

  // ------------------------------------------------------------ progress
  takeKey(pid, id) {
    const k = world.keys[id], p = this.players.get(pid);
    if (!k || !p || this.prog.keys & (1 << id)) return false;
    if (k.enc !== undefined && !(this.prog.clr & (1 << k.enc))) return false;
    if (Math.hypot(p.x - k.x, p.z - k.z) > 6) return false;
    this.prog.keys |= 1 << id;
    this.emit('key', { id, by: pid });
    this.refresh();
    return true;
  }
  flip(pid, id) {
    const s = world.switches[id], p = this.players.get(pid);
    if (!s || !p) return false;
    const g = world.gates[s.gate];
    if (this.prog.sw & (1 << g.bit) || Math.hypot(p.x - s.x, p.z - s.z) > (s.shoot ? 30 : 8)) return false;
    this.prog.sw |= 1 << g.bit;
    this.emit('switch', { id, by: pid });
    this.refresh();
    return true;
  }
  touchPad(pid, id) {
    const d = world.pads[id], p = this.players.get(pid);
    if (!d || !p || Math.hypot(p.x - d.x, p.z - d.z) > 8) return false;
    if (!(this.prog.pads & (1 << id))) { this.prog.pads |= 1 << id; this.emit('pad', { id, by: pid }); }
    return true;
  }

  // ------------------------------------------------------------ step
  step(dt) {
    this.t += dt;
    for (const p of this.players.values()) p.budget = Math.min(160, p.budget + dt * 110);
    this.stepEncounters(dt);
    this.stepRoamers();
    for (const f of [...this.foes]) if (!f.dead) this.stepFoe(f, dt);
    this.separate(dt);
    if (this.atks.length) this.atks = this.atks.filter(a => this.t < a.t0 + total(a) + 0.05);
  }

  inEnc(e, p, inset = 0) {
    return p.x > e.x + inset && p.x < e.x + e.w - inset && p.z > e.z + inset && p.z < e.z + e.h - inset;
  }
  stepEncounters(dt) {
    for (const e of world.encs) {
      if (this.prog.clr & (1 << e.id)) continue;
      let A = this.active.get(e.id);
      if (!A) {
        for (const p of this.players.values()) {
          if (p.bot || !p.alive || !this.inEnc(e, p, e.inset)) continue;
          if (e.boss && Math.hypot(p.x - e.cx, p.z - e.cz) > e.w / 2 - e.inset + 2) continue;
          A = { wave: -1, wait: e.boss ? 0.2 : 0.7, t: 0, empty: 0 };
          this.active.set(e.id, A);
          this.refresh();
          this.emit('encStart', { id: e.id, by: p.id });
          break;
        }
        continue;
      }
      A.t += dt;
      let any = false;
      for (const p of this.players.values()) if (!p.bot && p.alive && this.inEnc(e, p, -1.5)) any = true;
      A.empty = any ? 0 : A.empty + dt;
      if (A.empty > (this.coop ? 1.5 : 0.8)) { this.resetEnc(e); continue; }
      const left = this.foes.some(f => f.enc === e.id);
      if (left) continue;
      if (A.wave >= e.waves.length - 1) {
        this.active.delete(e.id);
        this.prog.clr |= 1 << e.id;
        this.refresh();
        this.emit('encClear', { id: e.id, dur: Math.round(A.t * 10) / 10 });
        continue;
      }
      A.wait -= dt;
      if (A.wait <= 0) {
        A.wave++; A.wait = 1.0;
        const wv = e.waves[A.wave];
        for (const [k, dx, dz] of wv) this.spawn(k, e.cx + dx, e.cz + dz, { enc: e.id });
        // company brings a few more
        const extra = e.boss ? 0 : Math.min(3, this.near(e.cx, e.cz, 30) - 1);
        for (let i = 0; i < extra; i++) { const [k, dx, dz] = wv[i % wv.length]; this.spawn(k === 'bulwark' ? 'mite' : k, e.cx - dx * 0.7, e.cz - dz * 0.7, { enc: e.id }); }
        if (!e.boss) this.emit('wave', { id: e.id, w: A.wave });
      }
    }
  }
  resetEnc(e) {
    this.active.delete(e.id);
    const ids = new Set(this.foes.filter(f => f.enc === e.id).map(f => f.id));
    this.foes = this.foes.filter(f => f.enc !== e.id);
    this.atks = e.boss ? [] : this.atks.filter(a => !ids.has(a.s));
    this.refresh();
    this.emit('encReset', { id: e.id });
  }
  stepRoamers() {
    if ((this.roamT = (this.roamT || 0) - 1) > 0) return;
    this.roamT = 10;
    for (const s of world.spawns) {
      if (this.roused.has(s.id)) continue;
      for (const p of this.players.values()) {
        if (!p.bot && Math.hypot(p.x - s.x, p.z - s.z) < 30) {
          if (this.spawn(s.kind, s.x, s.z, { roam: s.id, instant: true })) this.roused.add(s.id);
          break;
        }
      }
    }
    // roamers left far behind go back to sleep
    for (const f of [...this.foes]) {
      if (f.roam < 0) continue;
      let far = true;
      for (const p of this.players.values()) if (!p.bot && Math.hypot(p.x - f.x, p.z - f.z) < 48) far = false;
      if (far) { this.cancel(f); this.foes.splice(this.foes.indexOf(f), 1); this.roused.delete(f.roam); }
    }
  }

  pickTarget(f) {
    let best = null, bd = 1e9;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      let d = Math.hypot(p.x - f.x, p.z - f.z);
      if (f.enc >= 0 && !this.inEnc(world.encs[f.enc], p, -2)) continue;
      if (p.bot) d += 5;
      if (p === f.tgt) d -= 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  tokens(f, p) {
    if (!F.tokens || f.def.token === 'none') return true;
    let used = 0;
    for (const o of this.foes) if (o !== f && o.tgt === p && o.def.token === f.def.token && (o.st === 'wind' || o.st === 'act')) used++;
    const cap = 2 - (p.low ? 1 : 0);
    return used < Math.max(1, cap);
  }

  // steer toward a point, using a flow field when the straight line is blocked
  steer(f, tx, tz, speed, dt, p = null) {
    let dx = tx - f.x, dz = tz - f.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    dx /= d; dz /= d;
    if (!f.def.fly && p && !pathClear(f.x, f.z, tx, tz, this.open, Math.min(0.45, f.def.r * 0.7))) {
      let fl = this.fields.get(p.id);
      if (!fl || this.t - fl.t > 0.6) { fl = { t: this.t, d: flowField(p.x, p.z, this.open, 28) }; this.fields.set(p.id, fl); }
      const i = Math.floor(f.x), j = Math.floor(f.z);
      let best = fl.d[j * W + i], bi = 0, bj = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const v = fl.d[(j + b) * W + i + a];
        if (v < best) { best = v; bi = a; bj = b; }
      }
      if (bi || bj) { const gx = i + bi + 0.5 - f.x, gz = j + bj + 0.5 - f.z, g = Math.hypot(gx, gz) || 1; dx = gx / g; dz = gz / g; }
    }
    const m = Math.min(d, speed * dt);
    this.moveFoe(f, dx * m, dz * m);
    return d;
  }
  moveFoe(f, dx, dz) {
    if (f.def.fly) {
      f.x += dx; f.z += dz;
      const e = f.enc >= 0 ? world.encs[f.enc] : null;
      if (e) { f.x = clamp(f.x, e.x + 1, e.x + e.w - 1); f.z = clamp(f.z, e.z + 1, e.z + e.h - 1); }
      else { const hx = f.x - f.home.x, hz = f.z - f.home.z, h = Math.hypot(hx, hz); if (h > 16) { f.x = f.home.x + hx / h * 16; f.z = f.home.z + hz / h * 16; } }
      return false;
    }
    return moveBody(f, dx, dz, Math.min(f.def.r, 0.9) * 0.8, this.open);
  }
  separate(dt) {
    const fs = this.foes;
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j];
      const dx = b.x - a.x, dz = b.z - a.z, m = a.def.r + b.def.r, d2 = dx * dx + dz * dz;
      if (d2 >= m * m || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = Math.min(m - d, 4 * dt * 2) ;
      const wa = b.def.mass / (a.def.mass + b.def.mass), ux = dx / d, uz = dz / d;
      if (a.def.mass < 50 && a.st !== 'act') this.moveFoe(a, -ux * push * wa, -uz * push * wa);
      if (b.def.mass < 50 && b.st !== 'act') this.moveFoe(b, ux * push * (1 - wa), uz * push * (1 - wa));
    }
  }

  begin(f, k, x = f.x, z = f.z, a = f.a, p = 0) {
    f.att = this.attack(f, k, x, z, a, p);
    f.after = 0.6;
    this.setSt(f, 'wind');
    return f.att;
  }

  stepFoe(f, dt) {
    f.stT += dt;
    // knockback
    if (f.kx || f.kz) {
      const sp = Math.hypot(f.kx, f.kz);
      if (!f.def.fly && sp > 7 && f.def.mass < 2) {
        // a hard shove can throw light foes into the sea
        const nx = f.x + f.kx * dt, nz = f.z + f.kz * dt;
        if (cellAt(nx + Math.sign(f.kx) * 0.3, nz + Math.sign(f.kz) * 0.3) === 0) {
          f.x = nx; f.z = nz;
          if (cellAt(f.x, f.z) === 0) { const by = [...f.hitBy.keys()].pop() || 0; this.kill(f, by, 'drown'); return; }
        } else this.moveFoe(f, f.kx * dt, f.kz * dt);
      } else this.moveFoe(f, f.kx * dt, f.kz * dt);
      const k = Math.exp(-9 * dt);
      f.kx *= k; f.kz *= k;
      if (sp < 0.2) f.kx = f.kz = 0;
    }
    if (!f.def.fly && f.def.mass < 50 && cellAt(f.x, f.z) !== FLOOR && !walkable(f.x, f.z, this.open) && !f.kx) {
      const n = nearestFloor(f.x, f.z, this.open, 3, 0.3); if (n) { f.x = n.x; f.z = n.z; }
    }
    if (f.st === 'spawn') {
      if (f.stT > (isBoss(f) ? 2.6 : 0.9)) { this.setSt(f, 'idle'); if (isBoss(f)) f.cd = 0.8; }
      return;
    }
    if (f.kind === 'dummy') { if (this.t - f.lastHit > 3) f.hp = f.max; return; }
    if (isBoss(f)) return this.stepBoss(f, dt);

    const p = (f.tgt = this.pickTarget(f));
    if (f.st === 'stun') { if (f.stT > f.stunS) { this.setSt(f, 'idle'); f.cd = Math.max(f.cd, 0.35); } return; }

    // committed attack timeline
    if (f.st === 'wind' || f.st === 'act') {
      const att = f.att, d = ATK[att.k], el = this.t - att.t0;
      if (f.st === 'wind') {
        const track = d.lock ?? (d.shape === 'disc' || d.move ? d.wind * 0.55 : d.wind * 0.7);
        if (p && el < track && f.kind !== 'heron' && f.kind !== 'pylon') {
          const want = Math.atan2(p.z - f.z, p.x - f.x);
          f.a = turn(f.a, want, (d.lock ? 5 : 4) * dt);
          att.a = wrap(f.a); att.x = f.x; att.z = f.z;
          if (d.move) att.p = this.reach(f.x, f.z, att.a, d.len, f);
        }
        if (f.kind === 'heron') { const u = clamp(el / d.wind, 0, 1); f.x = f.fx + (att.x - f.fx) * u; f.z = f.fz + (att.z - f.fz) * u; }
        if (el >= d.wind) {
          this.setSt(f, 'act');
          if (f.kind === 'buoy') { f.att = null; this.kill(f, 0, 'pop'); return; }
        }
        return;
      }
      if (d.move) {
        const u = moveU(att, this.t) * lineLen(att);
        f.x = att.x + Math.cos(att.a) * u; f.z = att.z + Math.sin(att.a) * u;
      }
      const actS = d.shape === 'shots' ? (d.gap || 0) * d.n + 0.1 : d.act;
      if (el >= d.wind + actS) { f.att = null; this.setSt(f, 'recover'); f.cd = f.def.cd * (0.75 + this.rand() * 0.5); }
      return;
    }
    if (f.st === 'recover') { if (f.stT > f.after) this.setSt(f, 'idle'); return; }

    if (!p) { f.st = 'idle'; return; }
    const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), want = Math.atan2(dz, dx);
    if (!f.awake) {
      if (d < f.def.sight && (d < 6 || lineClear(f.x, f.z, p.x, p.z, this.open))) {
        f.awake = true;
        for (const o of this.foes) if (o.roam >= 0 && Math.hypot(o.x - f.x, o.z - f.z) < 8) o.awake = true;
      } else return;
    }
    if (f.roam >= 0 && Math.hypot(f.x - f.home.x, f.z - f.home.z) > 26) { f.awake = false; }
    // on screen? (view is wider than tall)
    const onScreen = !F.offscreenHold || (Math.abs(dx) < 13 && Math.abs(dz) < 10);
    f.seen = onScreen ? f.seen + dt : 0;
    f.cd -= dt;
    const ready = f.cd <= 0 && f.seen > 0.5 && this.tokens(f, p);
    f.a = turn(f.a, want, (f.def.shield ? 2.2 : 8) * dt);
    let moving = true;
    const orbit = (rad, sp) => {
      const radial = clamp((d - rad) * 0.5, -1, 1), c = Math.cos(want), s = Math.sin(want);
      let mx = c * radial - s * f.strafe * 0.8, mz = s * radial + c * f.strafe * 0.8;
      const m = Math.hypot(mx, mz) || 1;
      if (radial > 0.9) this.steer(f, p.x, p.z, sp, dt, p);
      else if (this.moveFoe(f, (mx / m) * sp * dt, (mz / m) * sp * dt) && this.rand() < 0.1) f.strafe *= -1;
    };
    switch (f.kind) {
      case 'mite':
        if (d < 4 && ready) { f.a = want; this.begin(f, 'bite'); f.after = 0.55; return; }
        if (f.cd > 0 || !this.tokens(f, p)) orbit(4.5, f.def.mps * 0.6); else this.steer(f, p.x, p.z, f.def.mps, dt, p);
        break;
      case 'warden':
        if (d < 2.9 && ready) { f.a = want; this.begin(f, 'cleave'); f.after = 0.8; return; }
        if (d > 2.2) { if (ready || d > 5) this.steer(f, p.x, p.z, f.def.mps, dt, p); else orbit(3.6, f.def.mps * 0.5); } else moving = false;
        break;
      case 'bulwark':
        if (d < 5.5 && ready && Math.abs(wrap(want - f.a)) < 0.5) { this.begin(f, 'bash'); f.after = 1.3; return; }
        if (d > 2.4) this.steer(f, p.x, p.z, f.def.mps, dt, p); else moving = false;
        break;
      case 'eye':
        if (d < 13 && ready && lineClear(f.x, f.z, p.x, p.z, this.open)) {
          f.a = want;
          const miss = F.firstShotMiss && f.shots === 0 ? (this.rand() < 0.5 ? -9 : 9) : 0;
          f.shots++;
          this.begin(f, 'triple', f.x, f.z, want, miss); f.after = 0.5; return;
        }
        orbit(8, f.def.mps);
        break;
      case 'lancer':
        if (d < 17 && ready && lineClear(f.x, f.z, p.x, p.z, this.open)) { f.a = want; this.begin(f, 'snipe'); f.after = 0.9; return; }
        if (d > 11) this.steer(f, p.x, p.z, f.def.mps, dt, p); else if (d < 6) orbit(9, f.def.mps); else moving = false;
        break;
      case 'buoy':
        if (d < 2.3 && f.seen > 0.4) { this.begin(f, 'burst'); return; }
        this.steer(f, p.x, p.z, f.def.mps, dt, p);
        break;
      case 'heron':
        if (d < 11 && ready) {
          const n = nearestFloor(p.x, p.z, this.open, 3, 0.5);
          if (n) { f.fx = f.x; f.fz = f.z; f.a = want; this.begin(f, 'stomp', n.x, n.z, want); f.after = 0.9; return; }
        }
        orbit(7, f.def.mps);
        break;
      case 'pylon':
        moving = false;
        if (f.cd <= 0) { this.begin(f, 'ring8', f.x, f.z, this.rand() * TAU); f.after = 0.2; return; }
        break;
    }
    f.st = moving ? 'move' : 'idle';
  }

  // ------------------------------------------------------------ bosses
  bossHurt(f, amt) {
    const frac = f.hp / f.max;
    const ph = f.kind === 'queen' ? (frac < 0.33 ? 2 : frac < 0.68 ? 1 : 0) : frac < 0.5 ? 1 : 0;
    if (ph > f.phase && f.hp > 0) { f.phase = ph; f.shift = true; }
    if (f.st !== 'stagger' && f.kind !== 'queen') {
      f.stag += amt / f.max;
    }
  }
  stagger(f, s = 2.4) {
    this.cancel(f);
    this.atks = this.atks.filter(a => a.s !== f.id || ATK[a.k].shape === 'shots');
    f.queue = []; f.stag = 0; f.stunS = s; f.hidden = false;
    this.setSt(f, 'stagger');
    this.emit('stagger', { f: f.id, x: f.x, z: f.z });
  }
  arenaPoint(e, margin = 4) {
    for (let i = 0; i < 12; i++) {
      const a = this.rand() * TAU, r = Math.sqrt(this.rand()) * (Math.min(e.w, e.h) / 2 - margin);
      const x = e.cx + Math.cos(a) * r, z = e.cz + Math.sin(a) * r;
      if (walkable(x, z, this.open)) return { x, z };
    }
    return { x: e.cx, z: e.cz };
  }

  stepBoss(f, dt) {
    const e = world.encs[f.enc] || { cx: f.home.x, cz: f.home.z, w: 36, h: 36, id: -1 };
    f.queue ||= [];
    if (!f.tgt || !f.tgt.alive || !this.players.has(f.tgt.id) || f.retarget) { f.tgt = this.pickTarget(f); f.retarget = false; }
    const p = f.tgt;
    if (f.st === 'stagger') { if (f.stT > f.stunS) { this.setSt(f, 'idle'); f.cd = 0.6; } return; }

    // run queued script steps: [time, fn]
    while (f.queue.length && f.queue[0][0] <= this.t) f.queue.shift()[1]();
    if (f.st === 'wind' || f.st === 'act') {
      const att = f.att;
      if (att) {
        const d = ATK[att.k], el = this.t - att.t0;
        if (f.st === 'wind') {
          if (p && d.move && el < d.wind * 0.6) {
            f.a = turn(f.a, Math.atan2(p.z - f.z, p.x - f.x), 5 * dt);
            att.a = wrap(f.a);
            att.p = this.reach(f.x, f.z, att.a, f.reachLen || d.len, f);
          }
          if (el >= d.wind) this.setSt(f, 'act');
        } else if (d.move) {
          const u = moveU(att, this.t) * lineLen(att);
          f.x = att.x + Math.cos(att.a) * u; f.z = att.z + Math.sin(att.a) * u;
          if (el >= d.wind + d.act) {
            f.att = null;
            if (att.k === 'charge' && lineLen(att) < d.len - 3 && !f.queue.length) {
              // slammed into the sea wall
              this.emit('crash', { f: f.id, x: f.x, z: f.z });
              if (f.phase === 0 || this.rand() < 0.5) return this.stagger(f, 2.0);
            }
          }
        } else if (d.shape === 'sweep') f.a = att.a;
      }
      if (this.t >= f.until && !f.queue.length) { f.att = null; this.setSt(f, 'recover'); f.retarget = true; }
      return;
    }
    if (f.st === 'under') {
      if (this.t >= f.until) { this.setSt(f, 'recover'); f.after = 0.3; }
      return;
    }
    if (f.st === 'recover') { if (f.stT > (f.after ?? 0.8)) { this.setSt(f, 'idle'); f.cd = 0.2; } return; }
    if (!p) return;
    if (f.stag > 0.34) return this.stagger(f, 2.0);

    const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), want = Math.atan2(dz, dx);
    f.a = turn(f.a, want, 4 * dt);
    f.cd -= dt;
    if (f.shift) { f.shift = false; return this.bossShift(f, e, p); }

    // approach between moves
    const hold = f.kind === 'harbour' ? 6 : f.kind === 'reel' ? 8 : 5;
    if (f.cd > 0 || (d > 14 && f.kind !== 'reel' && f.stT < 1.5)) {
      if (d > hold) { this.steer(f, p.x, p.z, f.def.mps * (f.phase ? 1.25 : 1), dt); if (f.st !== 'move') { f.st = 'move'; } }
      else f.st = 'idle';
      if (f.cd > 0 || f.stT < 1.2) return;
    }
    const pick = list => {
      const opts = list.filter(m => m !== f.last);
      const m = opts[Math.floor(this.rand() * opts.length)];
      f.last = m; return m;
    };
    f.step++;
    this.bossMove(f, e, p, d, want, pick);
  }

  // helpers to script a boss move
  hold(f, s, after = 0.8) { this.setSt(f, 'wind'); f.until = this.t + s; f.after = after; f.att = null; f.reachLen = 0; }
  at(f, s, fn) { f.queue.push([this.t + s, fn]); f.queue.sort((a, b) => a[0] - b[0]); }
  strike(f, k, x, z, a, p = 0) { const att = this.attack(f, k, x, z, a, p); f.att = att; f.st = 'wind'; f.stT = 0; return att; }
  aim(f) { const p = f.tgt; return p ? Math.atan2(p.z - f.z, p.x - f.x) : f.a; }
  targets(e) { return [...this.players.values()].filter(p => p.alive && !p.bot && (e.id < 0 || this.inEnc(e, p, -2))); }

  bossShift(f, e, p) {
    this.emit('phase', { f: f.id, k: f.kind, ph: f.phase });
    this.atks = [];
    f.queue = [];
    this.hold(f, 2.2, 0.6);
    if (f.kind === 'harbour') {
      this.strike(f, 'quake', f.x, f.z, 0);
      for (let i = 0; i < 3; i++) this.spawn(i ? 'mite' : 'eye', e.cx + (i - 1) * 9, e.cz - 8, { enc: e.id });
    } else if (f.kind === 'reel') {
      this.strike(f, 'bloom', f.x, f.z, 0);
      for (let i = 0; i < 2; i++) this.spawn('pylon', e.cx + (i ? 10 : -10), e.cz, { enc: e.id });
    } else {
      this.strike(f, 'nova', f.x, f.z, 0);
      if (f.phase === 1) for (let i = 0; i < 2; i++) this.spawn('pylon', e.cx + (i ? 11 : -11), e.cz - 4, { enc: e.id });
      if (f.phase === 2) { this.at(f, 1.0, () => this.attack(f, 'crown', f.x, f.z, 0.3)); }
    }
  }

  bossMove(f, e, p, d, want, pick) {
    const R = this.rand, ph = f.phase;
    f.a = want;
    if (f.kind === 'harbour') {
      const m = pick(d < 7 ? ['slam', 'slam', 'sweep', 'fan', 'drops'] : ['charge', 'charge', 'sweep', 'fan', 'drops']);
      if (m === 'slam') {
        const x = f.x + Math.cos(want) * 3, z = f.z + Math.sin(want) * 3;
        this.hold(f, 1.2, 1.1);
        this.strike(f, 'slam', x, z, want);
        if (ph) this.attack(f, 'quake', x, z, 0, 0, 0.1);
      } else if (m === 'charge') {
        const n = ph ? 2 : 1;
        this.hold(f, n * 1.5, 1.0);
        this.strike(f, 'charge', f.x, f.z, want);
        if (n > 1) this.at(f, 1.5, () => { f.a = this.aim(f); this.strike(f, 'charge', f.x, f.z, f.a); f.until = this.t + 1.5; });
      } else if (m === 'sweep') {
        this.hold(f, 2.8, 0.9);
        this.strike(f, 'sweep', f.x, f.z, want, R() < 0.5 ? 1 : -1);
        if (ph) this.at(f, 1.2, () => this.attack(f, 'fan', f.x, f.z, this.aim(f)));
      } else if (m === 'fan') {
        this.hold(f, ph ? 1.8 : 1.2, 0.7);
        this.strike(f, 'fan', f.x, f.z, want);
        this.at(f, 0.55, () => this.attack(f, 'fan', f.x, f.z, this.aim(f) + 0.1));
        if (ph) this.at(f, 1.1, () => this.attack(f, 'fan', f.x, f.z, this.aim(f)));
      } else {
        this.hold(f, 1.8, 0.6);
        const n = ph ? 7 : 5;
        for (let i = 0; i < n; i++) this.at(f, i * 0.22, () => {
          const ts = this.targets(e), q = ts[i % Math.max(1, ts.length)] || p;
          const o = i < ts.length || i % 2 === 0 ? { x: q.x, z: q.z } : this.arenaPoint(e);
          const a = this.attack(f, 'drop', o.x, o.z, 0);
          if (!f.att) f.att = a;
        });
        f.until = this.t + n * 0.22 + 0.9;
      }
      return;
    }
    if (f.kind === 'reel') {
      const m = pick(['spiral', 'bloom', 'tape', 'blink', 'seeker', ...(ph ? ['lattice'] : [])]);
      if (m === 'spiral') {
        this.hold(f, 2.6, 1.1);
        this.strike(f, 'spiral', f.x, f.z, want, R() < 0.5 ? 1 : -1);
        if (ph) this.at(f, 1.6, () => this.attack(f, 'seeker', f.x, f.z, this.aim(f)));
      } else if (m === 'bloom') {
        this.hold(f, 2.0, 1.1);
        this.strike(f, 'bloom', f.x, f.z, R() * TAU);
      } else if (m === 'tape' || m === 'lattice') {
        this.hold(f, 2.2, 0.7);
        const base = m === 'lattice' ? (R() < 0.5 ? 0 : Math.PI / 4) : want + Math.PI / 2;
        const rows = m === 'lattice' ? [base, base + Math.PI / 2] : [base];
        for (const a of rows) {
          const nx = -Math.sin(a), nz = Math.cos(a), off = ((p.x - e.cx) * nx + (p.z - e.cz) * nz);
          const gapAt = Math.round(off / 5);
          for (let i = -3; i <= 3; i++) {
            const o = i * 5 + (off - gapAt * 5);
            if (Math.abs(o) > 17) continue;
            const att = this.attack(f, 'tape', e.cx + nx * o, e.cz + nz * o, a, 0, a === base ? 0 : 0.9);
            f.att ||= att;
          }
        }
        if (m === 'tape') this.at(f, 1.0, () => {
          const a = base + Math.PI / 2, nx = -Math.sin(a), nz = Math.cos(a), q = f.tgt || p;
          for (let i = -1; i <= 1; i++) this.attack(f, 'tape', q.x + nx * i * 6, q.z + nz * i * 6, a);
        });
        f.until = this.t + 2.6;
      } else if (m === 'blink') {
        this.hold(f, 0.1, 0.2);
        this.setSt(f, 'under'); f.until = this.t + 0.7;
        const q = this.arenaPoint(e, 7);
        this.emit('blink', { f: f.id, x: q.x, z: q.z });
        f.bx = q.x; f.bz = q.z;
        this.at(f, 0.65, () => { f.x = q.x; f.z = q.z; this.attack(f, 'burst', q.x, q.z, 0, 0, -0.3); });
        f.last = 'blink';
        this.at(f, 0.75, () => { this.hold(f, 1.0, 0.8); this.strike(f, ph ? 'bloom' : 'ring8', f.x, f.z, R() * 3); });
        f.until = this.t + 0.8;
      } else {
        this.hold(f, 1.9, 0.8);
        this.strike(f, 'seeker', f.x, f.z, want);
        for (let i = 1; i < (ph ? 4 : 3); i++) this.at(f, i * 0.45, () => { f.a = this.aim(f); this.attack(f, 'seeker', f.x, f.z, f.a); });
        if (this.foes.length < 3 && f.step % 3 === 0) this.spawn('buoy', e.cx + 8, e.cz + 6, { enc: e.id });
      }
      return;
    }
    // queen
    const close = ['crescent', 'rend', 'lances', 'stars'];
    const far = ['rend', 'lances', 'stars', 'crown'];
    let list = d < 6 ? close : far;
    if (ph >= 1) list = [...list, 'halo', 'rewind'];
    if (ph >= 2) list = [...list, 'eclipse', 'eclipse'];
    if (ph >= 2 && !f.didEclipse) { list = ['eclipse']; f.didEclipse = true; f.last = ''; }
    const m = pick(list);
    const rend = (i, n) => {
      const q = f.tgt || p;
      f.a = this.aim(f);
      f.reachLen = clamp(Math.hypot(q.x - f.x, q.z - f.z) + 4, 6, 15);
      const att = this.strike(f, 'rend', f.x, f.z, f.a, f.reachLen);
      (f.trail ||= []).push({ x: att.x, z: att.z, a: att.a, p: att.p });
      if (f.trail.length > 4) f.trail.shift();
      f.until = this.t + 0.9;
      if (i + 1 < n) this.at(f, 0.9, () => rend(i + 1, n));
      else if (ph >= 1) this.at(f, 0.85, () => { this.strike(f, 'crescent', f.x, f.z, (f.a = this.aim(f))); f.until = this.t + 0.8; });
    };
    if (m === 'rend') { this.hold(f, 1, 1.0); f.trail = []; rend(0, ph ? 3 : 2); }
    else if (m === 'crescent') {
      this.hold(f, 1.45, 1.0);
      this.strike(f, 'crescent', f.x, f.z, want);
      this.at(f, 0.7, () => { f.a = this.aim(f); this.strike(f, 'crescent', f.x, f.z, f.a); });
    } else if (m === 'lances') {
      this.hold(f, 2.0, 0.8);
      const n = ph ? 8 : 6;
      for (let i = 0; i < n; i++) { const a = this.attack(f, 'lances', f.x, f.z, want + (i / n) * TAU); f.att ||= a; }
      for (let i = 0; i < n; i++) this.attack(f, 'lances', f.x, f.z, want + ((i + 0.5) / n) * TAU, 0, 0.85);
    } else if (m === 'stars') {
      this.hold(f, 2.0, 0.7);
      const n = 5 + ph * 2;
      for (let i = 0; i < n; i++) this.at(f, i * 0.16, () => {
        const ts = this.targets(e), q = ts[i % Math.max(1, ts.length)] || p;
        const a = this.attack(f, 'star', q.x + (i > 1 ? (R() - 0.5) * 5 : 0), q.z + (i > 1 ? (R() - 0.5) * 5 : 0), 0);
        f.att ||= a;
      });
    } else if (m === 'crown') {
      this.hold(f, 1.6, 0.8);
      this.strike(f, 'crown', f.x, f.z, R() * TAU);
      if (ph) this.at(f, 0.9, () => this.attack(f, 'seeker', f.x, f.z, this.aim(f)));
    } else if (m === 'halo') {
      this.hold(f, 3.4, 0.9);
      this.strike(f, 'halo', f.x, f.z, want + Math.PI / 2, R() < 0.5 ? 1 : -1);
    } else if (m === 'rewind') {
      // echoes of her last cuts replay while she casts again
      this.hold(f, 2.2, 0.9);
      this.emit('rewind', { f: f.id, x: f.x, z: f.z });
      const tr = f.trail?.length ? f.trail : [0, 1, 2].map(i => ({ x: e.cx + Math.cos(i * 2.1) * 10, z: e.cz + Math.sin(i * 2.1) * 10, a: i * 2.1 + Math.PI, p: 18 }));
      tr.forEach((s, i) => this.attack(f, 'rend', s.x, s.z, s.a, s.p, 0.3 + i * 0.35));
      this.at(f, 0.4, () => this.strike(f, 'nova', f.x, f.z, 0));
    } else if (m === 'eclipse') {
      this.hold(f, 3.4, 1.4);
      this.atks = [];
      // the refuge is always within a short run of the one she hunts
      const inward = Math.atan2(e.cz - p.z, e.cx - p.x), a = inward + (R() - 0.5) * 2.4, r = 8 + R() * 3;
      let x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      const off = Math.hypot(x - e.cx, z - e.cz), lim = Math.min(e.w, e.h) / 2 - 5;
      if (off > lim) { x = e.cx + ((x - e.cx) / off) * lim; z = e.cz + ((z - e.cz) / off) * lim; }
      this.strike(f, 'eclipse', x, z, 0);
      this.emit('eclipse', { f: f.id, x, z });
    }
  }
}

// ---------------------------------------------------------------- wire format
const q = v => Math.round(v * 10), qa = a => Math.round(wrap(a) * 100);
export function encode(r) {
  return {
    t: Math.round(r.t * 100),
    g: [r.prog.keys, r.prog.clr, r.prog.bosses, r.prog.sw, r.prog.pads],
    c: Math.floor(r.chorus),
    n: [...r.active].map(([id, A]) => [id, A.wave]),
    f: r.foes.map(f => [f.id, KINDS.indexOf(f.kind), q(f.x), q(f.z), qa(f.a), Math.ceil(f.hp), f.max, ST.indexOf(f.st), f.phase, f.enc, Math.round(f.stT * 10)]),
    a: r.atks.map(a => [a.id, ATK_IDS.indexOf(a.k), q(a.x), q(a.z), qa(a.a), Math.round(a.t0 * 100), Math.round(a.p * 10), a.s]),
    e: r.events.slice(-24).map(({ t, ...e }) => (e.x === undefined ? e : { ...e, x: Math.round(e.x * 10) / 10, z: Math.round(e.z * 10) / 10 })),
  };
}
export function decode(s) {
  const [keys, clr, bosses, sw, pads] = s.g;
  return {
    t: s.t / 100, prog: { keys, clr, bosses, sw, pads }, chorus: s.c,
    active: new Map(s.n.map(([id, wave]) => [id, { wave }])),
    foes: s.f.map(([id, k, x, z, a, hp, max, st, phase, enc, stT]) => ({ id, kind: KINDS[k], def: ENEMIES[KINDS[k]], x: x / 10, z: z / 10, a: a / 100, hp, max, st: ST[st], phase, enc, stT: stT / 10, guard: !!ENEMIES[KINDS[k]].shield })),
    atks: s.a.map(([id, k, x, z, a, t0, p, src]) => ({ id, k: ATK_IDS[k], x: x / 10, z: z / 10, a: a / 100, t0: t0 / 100, p: p / 10, s: src })),
    events: s.e,
  };
}
