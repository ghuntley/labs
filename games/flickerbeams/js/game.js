// The local princess: movement, combat, pickups and score. No DOM.
import { T, F, ENEMIES, UPGRADES } from './tuning.js';
import { world, solidAt, moveBody, collide, walkable, fits, nearestFloor, shotBlocked, lineClear, regionAt, keysIn, cellAt, GHOST } from './world.js';
import { Realm } from './realm.js';
import { ATK, shotAt, shotCount, hits } from './attacks.js';
import { clamp, wrap, rng, DEG, segDist } from './util.js';
import { blankSave, wallet, has, progOf } from './save.js';

export const noInput = () => ({ mx: 0, mz: 0, aim: null, aimAssist: true, press: {}, held: {} });

export class Game {
  constructor({ seed = 7, save = null, opts = {} } = {}) {
    this.seed = seed;
    this.rand = rng(seed ^ 0x5bd1);
    this.save = { ...blankSave(), ...(save || {}) };
    this.opts = { god: false, extraHp: 0, autoAim: true, holdAttack: true, ...opts };
    this.time = 0;
    this.events = [];
    this.me = 1;
    this.realm = new Realm({ seed, prog: progOf(this.save) });
    this.R = this.realm; // the authority in use: local realm or a network mirror
    this.own = true; // does shared progress belong in my save?
    this.shots = [];
    this.drops = [];
    this.allies = new Map();
    this.cut = new Set(); // enemy shots destroyed locally
    this.struck = new Set();
    this.seenEv = 0;
    this.score = 0; this.chain = 0; this.chainT = 0;
    this.stats = { kills: 0, falls: 0, perfects: 0, dashes: 0, slashes: 0, shots: 0, chains: 0, hitsTaken: 0, bestChain: 0, bosses: 0, revives: 0, res: 0, start: this.save.clr === 0 && !this.save.gun };
    this.stop = 0; this.slow = 0; this.slowScale = 1;
    this.buf = null;
    this.crates = world.crates.map(c => ({ ...c, hp: 1, dead: false }));
    this.crystals = world.crystals.map(c => ({ ...c, cd: 0 }));
    this.hintsSeen = new Set();
    this.over = false; this.wonT = 0;
    this.encHurt = false;
    const at = this.save.at ? world.pads[this.save.at - 1] : null;
    this.p = this.makeBody(at ? at.x : world.start.x, at ? at.z + 1.5 : world.start.z);
    this.p.a = -Math.PI / 2;
    this.checkpoint = { x: this.p.x, z: this.p.z };
    this.region = regionAt(this.p.x, this.p.z);
    this.realm.addPlayer(this.me, this.p.x, this.p.z);
    this.open = this.R.open;
    this.near = null;
    this.idleT = 0;
    this.lastSafe = { x: this.p.x, z: this.p.z };
  }
  get maxHp() { return T.hp + (has(this.save, 'heart') ? 1 : 0) + this.opts.extraHp; }
  get maxDash() { return T.dashCharges + (has(this.save, 'chain') ? 1 : 0); }
  get maxAmmo() { return T.ammoMax + (has(this.save, 'capacitor') ? 2 : 0); }
  get maxKits() { return T.kits + (has(this.save, 'cell') ? 1 : 0); }
  get guns() { const b = this.R.prog.bosses | this.save.bosses; return [0, ...(b & 1 ? [1] : []), ...(b & 2 ? [2] : [])]; }
  get hasGun() { return !!this.save.gun || !!(this.R.prog.sw & 1); }
  has(id) { return has(this.save, id); }
  get wallet() { return wallet(this.save); }

  makeBody(x, z) {
    return {
      x, z, vx: 0, vz: 0, a: 0, hp: this.maxHp, st: 'move', stT: 0, dash: this.maxDash, dashCd: 0, dashT: 9, dashDir: 0, dashLen: 0, chained: 0,
      combo: 0, comboT: 9, swing: null, ammo: this.maxAmmo, gun: 0, gunCd: 0, trickle: 0, kits: this.maxKits, inv: 0, kx: 0, kz: 0,
      charge: 0, healT: 0, healLeft: 0, reviveT: 0, downT: 0, air: false, grace: 0, lastHurtBy: '', moving: 0, carry: 0,
    };
  }
  ev(type, o = {}) { this.events.push({ type, ...o }); }

  // ------------------------------------------------------------ authority swap
  useMirror(m, seat) {
    this.R = m; this.me = seat; this.seenEv = m.events.length ? m.events[m.events.length - 1].n : 0;
    this.cut.clear(); this.struck.clear(); this.shots.length = 0;
    this.open = m.open;
  }
  useLocal() {
    if (this.R === this.realm) return;
    const prog = { ...this.R.prog };
    const chorus = this.R.chorus;
    this.realm = new Realm({ seed: this.seed + Math.floor(this.time), prog });
    this.realm.chorus = chorus;
    this.R = this.realm; this.me = 1; this.seenEv = 0;
    this.realm.addPlayer(1, this.p.x, this.p.z);
    this.cut.clear(); this.struck.clear(); this.shots.length = 0;
    this.open = this.R.open;
    for (const [id, a] of this.allies) if (!a.bot) this.allies.delete(id);
    if (this.p.st === 'down') this.respawn();
  }

  // ------------------------------------------------------------ main step
  // dt is real seconds. Returns the simulated step.
  update(dt, inp) {
    const local = this.R === this.realm;
    let sdt = dt;
    if (this.stop > 0) { this.stop -= dt; this.capture(inp); if (local) return; sdt = 0; }
    if (this.slow > 0) { this.slow -= dt; if (local) sdt = dt * this.slowScale; }
    if (sdt > 0) this.step(sdt, inp);
    else { if (this.R.advance) { this.prevT = this.R.t; this.R.advance(dt, this.p); this.open = this.R.open; } this.sync(); }
  }
  capture(inp) {
    for (const k of ['dash', 'slash', 'shoot', 'heal', 'use', 'swap', 'burst']) if (inp.press[k]) { this.queue(k, inp); inp.press[k] = false; }
  }
  queue(k, inp) {
    this.buf = { k, t: (k === 'dash' ? T.dashBufferMs : T.bufferMs) / 1000, mx: inp.mx, mz: inp.mz };
    if (!F.buffer) this.buf.t = 0.001;
  }
  clearInput() { this.buf = null; this.p.charge = 0; }

  step(dt, inp) {
    const p = this.p;
    this.time += dt;
    this.capture(inp);
    if (this.R === this.realm) {
      const rp = this.realm.players.get(1);
      rp.x = p.x; rp.z = p.z; rp.alive = p.st !== 'dead' && p.st !== 'down'; rp.low = p.hp <= 1;
      this.prevT = this.realm.t;
      this.botStep?.(dt);
      this.realm.step(dt);
    } else {
      this.prevT = this.R.t;
      this.R.advance(dt, p);
    }
    this.open = this.R.open;
    this.stepPlayer(dt, inp);
    if (this.buf) { this.buf.t -= dt; if (this.buf.t < 0) this.buf = null; }
    this.stepShots(dt);
    this.stepHazards(dt);
    this.sync(dt);
    this.stepWorld(dt);
  }
  sync() {
    for (const e of this.R.events) if (e.n > this.seenEv) { this.seenEv = e.n; this.onRealm(e); }
  }

  // ------------------------------------------------------------ player
  aimDir(inp, range = T.aimAssistRangeM, cone = T.aimAssistDeg) {
    const p = this.p;
    let a = inp.aim ?? (Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mz, inp.mx) : p.a);
    if (inp.aimAssist && this.opts.autoAim) {
      const wide = inp.aim == null ? Math.max(cone, 50) : cone;
      let best = null, bs = 1e9;
      const consider = (x, z) => {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d > range) return;
        const da = Math.abs(wrap(Math.atan2(z - p.z, x - p.x) - a)) / DEG;
        const lim = inp.aim == null && inp.touch ? 180 : wide;
        if (da > lim) return;
        const s = da / 30 + d / 6;
        if (s < bs && lineClear(p.x, p.z, x, z, this.open)) { bs = s; best = Math.atan2(z - p.z, x - p.x); }
      };
      for (const f of this.R.foes) if (this.targetable(f)) consider(f.x, f.z);
      if (best === null) for (const s of world.switches) if (s.shoot && !this.open[s.gate]) consider(s.x, s.z);
      if (best !== null) a = best;
    }
    return a;
  }
  targetable(f) { return f.hp > 0 && f.st !== 'spawn' && f.st !== 'under'; }

  canAct(k) {
    const p = this.p;
    switch (p.st) {
      case 'move': return true;
      case 'dash': return k === 'dash' ? p.stT >= T.dashS - 0.02 : (k === 'slash' || k === 'shoot') && p.stT > T.dashS * 0.55 && !p.air;
      case 'slash': {
        if (k === 'dash' || k === 'burst') return true;
        const s = p.swing;
        return p.stT >= (k === 'slash' ? s.nextS : s.activeS + 0.04);
      }
      case 'shoot': return k !== 'shoot' || p.gunCd <= 0;
      case 'hurt': return false;
      case 'heal': return k === 'dash';
      default: return false;
    }
  }
  setSt(st) { this.p.st = st; this.p.stT = 0; }

  tryAct(inp) {
    const b = this.buf, p = this.p;
    if (!b) {
      if (this.opts.holdAttack && inp.held.slash && !this.has('spin') && (p.st === 'move' || p.st === 'slash') && this.canAct('slash') && (this.heldT || 0) > 0.25) this.doSlash(inp);
      if (inp.held.shoot && p.gunCd <= 0 && (p.st === 'move' || p.st === 'shoot') && this.hasGun && p.ammo >= T.guns[p.gun].cost && (this.heldS || 0) > 0.3) this.doShoot(inp);
      return;
    }
    if (b.k === 'swap') { this.buf = null; return this.swap(); }
    if (b.k === 'use') { this.buf = null; if (p.st === 'move') this.use(); return; }
    if (!this.canAct(b.k)) return;
    const i2 = Math.hypot(inp.mx, inp.mz) > 0.2 ? inp : { ...inp, mx: b.mx, mz: b.mz };
    switch (b.k) {
      case 'dash': if (this.doDash(i2) === 'wait') return; break;
      case 'slash': this.doSlash(i2); break;
      case 'shoot': if (p.gunCd > 0) return; this.doShoot(i2); break;
      case 'heal': this.doHeal(); break;
      case 'burst': this.doBurst(); break;
    }
    this.buf = null;
  }
  refuse(what) { if ((this.refuseT || 0) <= 0) { this.ev('refuse', { what }); this.refuseT = 0.25; } }

  doDash(inp) {
    const p = this.p;
    if (p.air) return 'wait';
    const chain = F.chainDash && p.dashT >= T.chainFromS && p.dashT <= T.chainToS;
    const cost = chain ? (this.has('chain') ? T.chainCostLong : T.chainCost) : 1;
    if (p.dash < cost - 1e-6) {
      if (this.buf && this.buf.t > 0.02 && p.dash > cost - 0.3) return 'wait';
      this.refuse('dash'); return false;
    }
    p.dash -= cost;
    const m = Math.hypot(inp.mx, inp.mz);
    p.dashDir = m > 0.2 ? Math.atan2(inp.mz, inp.mx) : (inp.aim != null && !inp.touch ? inp.aim : p.a);
    p.a = p.dashDir;
    p.chained = chain ? p.chained + 1 : 0;
    p.leashed = !!this.activeEnc; // no falling out of a live arena
    [p.dashDir, p.dashLen, p.crossing] = p.leashed ? [p.dashDir, T.dashM + (chain ? T.chainBonusM : 0), false] : this.planDash(p.dashDir, T.dashM + (chain ? T.chainBonusM : 0));
    p.dashCost = cost; p.a = p.dashDir;
    p.dashT = 0; p.dashCd = T.dashRechargeDelayS; p.dodged = false;
    p.iframe = T.dashIFramesS;
    p.swing = null; p.charge = 0; p.kx = p.kz = 0;
    if (p.st === 'heal') this.endHeal();
    this.setSt('dash');
    this.stats.dashes++;
    if (chain) this.stats.chains++;
    this.ev('dash', { x: p.x, z: p.z, a: p.dashDir, chain: p.chained });
    return true;
  }
  // Choose a dash that ends on solid ground when one is reasonably close.
  // Returns [angle, length, crossesWater].
  planDash(a, len) {
    const p = this.p;
    const scan = (ang, L) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      let water = false, lastFit = -1, maxL = L;
      for (let l = 0.25; l <= L + 1e-6; l += 0.25) {
        const x = p.x + c * l, z = p.z + s * l, k = solidAt(Math.floor(x), Math.floor(z), this.open);
        if (k === 2) { maxL = l - 0.25; break; }
        if (k === 1) water = true;
        else if (water && fits(x, z, this.open, 0.4)) lastFit = l;
      }
      return { water, lastFit, maxL, ok: maxL < L ? !water || walkable(p.x + c * maxL, p.z + s * maxL, this.open) : fits(p.x + c * L, p.z + s * L, this.open, 0.3) };
    };
    const base = scan(a, len);
    if (!base.water || base.ok) return [a, len, base.water];
    if (!F.ledgeCatch) return [a, len, true];
    const tryAng = ang => {
      const r = scan(ang, len + T.ledgeCatchM + 0.5);
      const c = Math.cos(ang), s = Math.sin(ang);
      // just short: reach a little further
      for (let l = len; l <= Math.min(r.maxL, len + T.ledgeCatchM + 0.5); l += 0.25) if (fits(p.x + c * l, p.z + s * l, this.open, 0.4)) return [ang, Math.min(r.maxL, l + 0.5) , true];
      const r0 = scan(ang, len);
      if (r0.ok && r0.water) return [ang, len, true];
      if (r0.lastFit > 1.5) return [ang, Math.max(1.5, r0.lastFit - 0.5), true]; // overshot a small platform
      return null;
    };
    for (const off of [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36]) {
      const r = tryAng(a + off);
      if (r) {
        const c = Math.cos(r[0]), s = Math.sin(r[0]);
        if (!fits(p.x + c * r[1], p.z + s * r[1], this.open, 0.3)) r[1] += r[1] < len ? 0.5 : -0.5;
        return r;
      }
    }
    return [a, len, true];
  }

  doSlash(inp) {
    const p = this.p;
    const fromDash = (p.st === 'dash' || p.dashT < T.dashS + T.lungeWindowS) && this.has('lunge');
    let a = inp.aim ?? (Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mz, inp.mx) : p.a);
    if (fromDash) {
      if (inp.aim == null) a = p.dashDir;
      const L = T.lunge;
      p.swing = { ...L, kind: 'lunge', activeS: L.durS, nextS: L.durS + L.recoverS, hit: new Set(), arcDeg: 360 };
      p.a = a; p.combo = 0; p.comboT = 0;
      this.setSt('slash'); this.stats.slashes++;
      this.ev('slash', { x: p.x, z: p.z, a, n: 3 });
      return;
    }
    const n = p.comboT < T.comboResetS + 0.2 ? p.combo % 3 : 0;
    const c = T.combo[n];
    let lunge = c.lungeM;
    if (F.magnetism) {
      let best = null, bs = 1e9;
      const cone = (inp.aim == null ? T.magnetConeDeg * (inp.touch ? 2.2 : 1.3) : T.magnetConeDeg * 0.7) * DEG;
      for (const f of this.R.foes) {
        if (!this.targetable(f)) continue;
        const d = Math.hypot(f.x - p.x, f.z - p.z) - f.def.r;
        if (d > T.magnetRangeM) continue;
        const fa = Math.atan2(f.z - p.z, f.x - p.x), da = Math.abs(wrap(fa - a));
        if (da > cone && d > 1) continue;
        const s = da * 2 + d * 0.5;
        if (s < bs) { bs = s; best = { fa, d }; }
      }
      if (best) { a = best.fa; lunge = clamp(best.d - T.magnetStopM * 0.6, 0, 2.2); }
    }
    p.swing = { ...c, kind: 'combo', n, lungeM: lunge, hit: new Set() };
    p.combo = n + 1; p.comboT = 0; p.a = a;
    this.setSt('slash'); this.stats.slashes++;
    this.ev('slash', { x: p.x, z: p.z, a, n });
    this.applySwing();
  }
  doSpin() {
    const p = this.p, S = T.spin;
    p.swing = { ...S, kind: 'spin', arcDeg: 360, activeS: 0.12, nextS: 0.12 + S.recoverS, lungeM: 0, hit: new Set() };
    p.charge = 0; p.combo = 0;
    this.setSt('slash'); this.stats.slashes++;
    this.ev('slash', { x: p.x, z: p.z, a: p.a, n: 4 });
    this.applySwing();
  }
  inSwing(s, x, z, r) {
    const p = this.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > s.reachM + r) return false;
    if (s.arcDeg >= 360 || d < r + 0.6) return true;
    return Math.abs(wrap(Math.atan2(dz, dx) - p.a)) < (s.arcDeg * DEG) / 2 + Math.atan2(r, Math.max(d, 0.1));
  }
  applySwing() {
    const p = this.p, s = p.swing;
    const heavy = s.kind !== 'combo' || s.n === 2;
    for (const f of [...this.R.foes]) {
      if (s.hit.has(f.id) || !this.targetable(f) || !this.inSwing(s, f.x, f.z, f.def.r + 0.15)) continue;
      s.hit.add(f.id);
      const ang = s.kind === 'lunge' ? p.a : Math.atan2(f.z - p.z, f.x - p.x);
      const flags = (heavy ? 1 : 0) | (s.kind === 'spin' ? 4 : 0) | (s.kind === 'lunge' ? 4 : 0);
      const dealt = this.R.damage(this.me, f.id, s.dmg * (p.grace > 0 ? 1.5 : 1), ang, s.knockMps, flags);
      const hx = f.x - Math.cos(ang) * f.def.r * 0.7, hz = f.z - Math.sin(ang) * f.def.r * 0.7;
      if (dealt > 0) {
        this.gainAmmo(T.ammoPerHit);
        this.hitStop(f.hp <= 0 && f.kind !== 'dummy' ? Math.max(s.stopMs, T.killStopMs) : s.stopMs);
        this.ev('hit', { f: f.id, x: hx, z: hz, a: ang, heavy, dmg: dealt, kind: f.kind });
      } else if (f.guard) {
        this.hitStop(50);
        p.kx = -Math.cos(ang) * 9; p.kz = -Math.sin(ang) * 9;
        this.ev('blocked', { x: hx, z: hz, a: ang });
      }
    }
    for (const c of this.crates) if (!c.dead && this.inSwing(s, c.x, c.z, 0.5)) this.breakCrate(c);
    for (const c of this.crystals) if (c.cd <= 0 && !s.hit.has('c' + c.id) && this.inSwing(s, c.x, c.z, 0.6)) {
      s.hit.add('c' + c.id); c.cd = 0.25; c.hits = (c.hits || 0) + 1;
      this.gainAmmo(1.5); this.hitStop(35);
      if (c.hits % 6 === 0) c.cd = 5;
      this.ev('crystal', { x: c.x, z: c.z, id: c.id });
    }
    for (const w of world.switches) if (!w.shoot && !this.open[w.gate] && this.inSwing(s, w.x, w.z, 0.6)) this.R.flip(this.me, w.id);
    // cutting shots
    const mirror = this.has('mirror');
    if (mirror || heavy) {
      const o = {};
      for (const att of this.R.atks) {
        const d = ATK[att.k];
        if (d.shape !== 'shots') continue;
        for (let i = 0, n = shotCount(d); i < n; i++) {
          const key = att.id * 100 + i;
          if (this.cut.has(key) || !shotAt(att, i, this.R.t, o) || !this.inSwing(s, o.x, o.z, 0.6)) continue;
          this.cut.add(key);
          if (mirror) {
            const src = this.R.foes.find(f => f.id === att.s);
            const a = src ? Math.atan2(src.z - o.z, src.x - o.x) : o.a + Math.PI;
            this.shots.push({ x: o.x, z: o.z, vx: Math.cos(a) * 30, vz: Math.sin(a) * 30, life: 1, dmg: T.reflectDmg, r: 0.45, pierce: 0, knock: 6, hit: new Set(), kind: 'mirror', flags: 3 });
          }
          this.ev(mirror ? 'reflect' : 'cut', { x: o.x, z: o.z });
        }
      }
    }
  }
  gainAmmo(n) {
    const p = this.p, before = Math.floor(p.ammo);
    p.ammo = Math.min(this.maxAmmo, p.ammo + n);
    if (Math.floor(p.ammo) > before && this.hasGun) this.ev('ammo', { n: Math.floor(p.ammo) });
  }
  hitStop(ms) { if (F.hitStop) this.stop = Math.max(this.stop, ms / 1000); }
  slowmo(s, scale = T.slowmoScale) { if (F.slowmo && this.R === this.realm) { this.slow = s; this.slowScale = scale; } }

  doShoot(inp) {
    const p = this.p;
    if (!this.hasGun) return this.refuse('nogun');
    const g = T.guns[p.gun];
    if (p.ammo < g.cost) { this.ev('empty'); this.refuse('ammo'); p.gunCd = 0.25; return; }
    p.ammo -= g.cost; p.gunCd = g.coolS; p.trickle = 0;
    const a = this.aimDir(inp);
    p.a = a;
    for (let i = 0; i < g.count; i++) {
      const off = g.count > 1 ? ((i / (g.count - 1)) - 0.5) * g.spreadDeg * DEG : 0;
      const sp = g.mps * (g.count > 1 ? 0.9 + ((i * 7) % 3) * 0.08 : 1);
      this.shots.push({ x: p.x + Math.cos(a) * 0.6, z: p.z + Math.sin(a) * 0.6, vx: Math.cos(a + off) * sp, vz: Math.sin(a + off) * sp,
        life: g.rangeM / g.mps, dmg: g.dmg * (p.grace > 0 ? 1.5 : 1), r: g.rM, pierce: g.pierce, knock: g.knockMps, hit: new Set(), kind: g.id, flags: g.id === 'lance' ? 3 : 0 });
    }
    p.kx -= Math.cos(a) * g.recoilMps; p.kz -= Math.sin(a) * g.recoilMps;
    p.swing = null; this.setSt('shoot');
    this.stats.shots++;
    this.ev('shoot', { x: p.x, z: p.z, a, gun: g.id });
  }
  swap(to) {
    const gs = this.guns;
    if (!this.hasGun || gs.length < 2) return this.refuse('swap');
    this.p.gun = to !== undefined && gs.includes(to) ? to : gs[(gs.indexOf(this.p.gun) + 1) % gs.length];
    this.ev('swap', { gun: this.p.gun });
  }
  doHeal() {
    const p = this.p;
    if (p.kits <= 0) return this.refuse('kits');
    if (p.hp >= this.maxHp) return this.refuse('full');
    p.kits--; p.healT = 0; p.healLeft = 0; p.swing = null;
    this.setSt('heal');
    this.ev('healStart', { x: p.x, z: p.z });
  }
  // A cell interrupted before it takes hold is handed back.
  endHeal() { const p = this.p; if (!p.healLeft && p.healT < T.kitChannelS) p.kits = Math.min(this.maxKits, p.kits + 1); p.healLeft = 0; }
  doBurst() {
    if (this.R.chorus >= T.chorusMax && this.R.burst(this.me)) { this.p.inv = Math.max(this.p.inv, 1); return; }
    this.refuse('burst');
  }

  stepPlayer(dt, inp) {
    const p = this.p;
    p.stT += dt; p.dashT += dt; p.comboT += dt;
    p.inv -= dt; p.iframe = (p.iframe || 0) - dt; p.gunCd -= dt; p.grace -= dt;
    this.refuseT = (this.refuseT || 0) - dt;
    this.heldT = inp.held.slash ? (this.heldT || 0) + dt : 0;
    this.heldS = inp.held.shoot ? (this.heldS || 0) + dt : 0;

    if (p.st === 'dead') { if (p.stT > T.respawnS) this.respawn(); return; }
    if (p.st === 'down') return this.stepDown(dt);

    // resources
    if (p.st !== 'dash') {
      p.dashCd -= dt;
      if (p.dashCd <= 0) p.dash = Math.min(this.maxDash, p.dash + dt / T.dashRechargeS);
    }
    if (p.ammo < T.ammoTrickleCap) { p.trickle += dt; if (p.trickle > T.ammoTrickleS / 2) { p.trickle = 0; this.gainAmmo(1); } }

    if (p.st === 'fall') {
      if (p.stT > T.fallS) {
        p.x = this.lastSafe.x; p.z = this.lastSafe.z; p.vx = p.vz = p.kx = p.kz = 0; p.air = false;
        this.setSt('move'); p.inv = 1;
        if (!this.opts.god && p.hp > 1) { p.hp--; this.ev('hurt', { x: p.x, z: p.z, by: 'The Glitching Sea', soft: true }); this.encHurt = true; }
        this.ev('respawnSoft', { x: p.x, z: p.z });
      }
      return;
    }

    const dashes = this.stats.dashes;
    this.tryAct(inp);
    if (this.stats.dashes !== dashes) p.stT = dt; // move on the very step the dash is pressed

    // charged spin
    if (this.has('spin')) {
      if (inp.held.slash && (p.st === 'move' || p.st === 'slash')) {
        const was = p.charge; p.charge += dt;
        if (was < T.spin.chargeS && p.charge >= T.spin.chargeS) this.ev('charged');
      } else if (!inp.held.slash) {
        if (p.charge >= T.spin.chargeS && (p.st === 'move' || p.st === 'slash')) this.doSpin();
        p.charge = 0;
      }
    }

    let mx = inp.mx, mz = inp.mz;
    const m = Math.hypot(mx, mz);
    if (m > 1) { mx /= m; mz /= m; }

    if (p.st === 'dash') {
      const sp = p.dashLen / T.dashS, h = Math.min(dt, Math.max(0, T.dashS - (p.stT - dt)));
      const c = Math.cos(p.dashDir), s = Math.sin(p.dashDir);
      const bx = p.x, bz = p.z;
      const blocked = moveBody(p, c * sp * h, s * sp * h, T.bodyRadiusM * 0.8, this.open, !p.leashed);
      if (blocked && F.cornerNudge) this.nudge(p, c, s, sp * h - Math.hypot(p.x - bx, p.z - bz), !p.leashed);
      p.vx = c * sp; p.vz = s * sp;
      p.air = !walkable(p.x, p.z, this.open);
      if (p.stT >= T.dashS) this.land(c, s);
      return;
    }

    let speed = T.runMps;
    if (p.st === 'slash') {
      const s = p.swing;
      if (s.kind === 'lunge') {
        if (p.stT <= s.durS + dt) {
          const h = Math.min(dt, Math.max(0, s.durS - (p.stT - dt))), sp = s.distM / s.durS;
          moveBody(p, Math.cos(p.a) * sp * h, Math.sin(p.a) * sp * h, T.bodyRadiusM, this.open);
          this.applySwing();
        }
        speed = 0;
      } else {
        if (p.stT <= 0.08) { const sp = s.lungeM / 0.08; moveBody(p, Math.cos(p.a) * sp * dt, Math.sin(p.a) * sp * dt, T.bodyRadiusM, this.open); }
        if (p.stT <= s.activeS + dt) this.applySwing();
        speed *= p.stT > s.activeS + s.recoverS * 0.6 ? 0.7 : T.slashMoveKeep * 0.4;
      }
      if (p.stT >= s.activeS + s.recoverS) { this.setSt('move'); }
    } else if (p.st === 'shoot') {
      speed *= 0.6;
      if (p.stT > 0.16) this.setSt('move');
    } else if (p.st === 'hurt') {
      speed = 0;
      if (p.stT > T.hurtLockS) this.setSt('move');
    } else if (p.st === 'heal') {
      speed = 0;
      p.healT += dt;
      if (p.healT >= T.kitChannelS) {
        if (!p.healLeft) { p.healLeft = this.maxHp; p.healTick = 0; this.ev('heal', { x: p.x, z: p.z }); }
        p.healTick -= dt;
        while (p.healTick <= 0 && p.hp < this.maxHp) { p.hp++; p.healTick += T.kitTickS * 0.6; this.ev('healTick', { hp: p.hp }); }
        if (p.hp >= this.maxHp) { p.healLeft = 0; this.setSt('move'); }
      }
    }
    if (p.charge > 0.2) speed *= 0.6;

    // accelerate toward the wanted velocity
    const tvx = mx * speed, tvz = mz * speed;
    const dvx = tvx - p.vx, dvz = tvz - p.vz, dv = Math.hypot(dvx, dvz);
    const cur = Math.hypot(p.vx, p.vz);
    let rate = T.runMps / (m > 0.1 ? T.accelS : T.stopS);
    if (m > 0.1 && p.vx * mx + p.vz * mz < 0) rate *= T.turnBoost;
    if (cur > T.runMps * 1.05 && p.carry > 0) { rate = T.runMps / T.dashCarryDecayS * 1.5; }
    p.carry -= dt;
    const k = dv > 0 ? Math.min(1, (rate * dt) / dv) : 1;
    p.vx += dvx * k; p.vz += dvz * k;
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > 0.01) {
      const bx = p.x, bz = p.z;
      if (moveBody(p, p.vx * dt, p.vz * dt, T.bodyRadiusM, this.open) && F.cornerNudge && m > 0.5)
        this.nudge(p, mx, mz, sp * dt - Math.hypot(p.x - bx, p.z - bz), false);
    }
    p.moving = sp;
    if (p.st === 'move' && m > 0.2) p.a = Math.atan2(mz, mx);
    else if (p.st === 'move' && inp.aim != null && inp.faceAim) p.a = inp.aim;
    this.idleT = m > 0.2 || p.st !== 'move' ? 0 : this.idleT + dt;

    if (p.kx || p.kz) {
      moveBody(p, p.kx * dt, p.kz * dt, T.bodyRadiusM, this.open);
      const e = Math.exp(-12 * dt); p.kx *= e; p.kz *= e;
      if (Math.hypot(p.kx, p.kz) < 0.1) p.kx = p.kz = 0;
    }
    // bodies push apart gently; bosses are solid
    for (const f of this.R.foes) {
      if (!this.targetable(f) || f.def.fly && f.def.boss === undefined) continue;
      const rr = f.def.r * 0.8 + T.bodyRadiusM, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4 && !(p.swing?.kind === 'lunge' && p.st === 'slash')) {
        const push = Math.min(rr - d, (f.def.mass > 50 ? 20 : 5) * dt);
        moveBody(p, (dx / d) * push, (dz / d) * push, T.bodyRadiusM, this.open);
      }
    }
    if (fits(p.x, p.z, this.open, 0.45) && cellAt(p.x, p.z) !== GHOST) { this.lastSafe.x = p.x; this.lastSafe.z = p.z; }
    else if (!walkable(p.x, p.z, this.open)) { const n = nearestFloor(p.x, p.z, this.open, 8); if (n) { p.x = n.x; p.z = n.z; } }
  }
  // slide around a corner that only clips the body
  nudge(p, c, s, lost, air) {
    if (lost < 0.01) return;
    const m = Math.hypot(c, s) || 1; c /= m; s /= m;
    if (Math.abs(c) > 0.3 && Math.abs(s) > 0.3) return;
    for (const off of [0.15, 0.3, T.cornerNudgeM]) for (const sg of [1, -1]) {
      const ox = -s * off * sg, oz = c * off * sg;
      const q = { x: p.x + ox + c * 0.3, z: p.z + oz + s * 0.3 };
      const r = { ...q };
      if (!collide(r, T.bodyRadiusM * (air ? 0.8 : 1), this.open, air) && (air || walkable(q.x, q.z, this.open))) {
        const st = Math.min(off, Math.max(lost, 0.05));
        moveBody(p, -s * st * sg, c * st * sg, T.bodyRadiusM * (air ? 0.8 : 1), this.open, air);
        return;
      }
    }
  }
  land(c, s) {
    const p = this.p;
    if (!walkable(p.x, p.z, this.open)) {
      const n = F.ledgeCatch ? nearestFloor(p.x, p.z, this.open, T.ledgeSideM + 0.4, 0.3) : null;
      if (n) { p.x = n.x; p.z = n.z; }
      else {
        this.setSt('fall'); p.vx = p.vz = 0; this.buf = null; p.air = false;
        this.ev('fall', { x: p.x, z: p.z });
        return;
      }
    }
    p.air = false;
    collide(p, T.bodyRadiusM, this.open);
    let keep = T.runMps * (1 + T.dashExitKeep + Math.min(3, p.chained) * 0.15);
    if (p.crossing) {
      // clearing a gap hands the charge back, so island chains never stall
      p.dash = Math.min(this.maxDash, p.dash + Math.max(p.dashCost, 1));
      if (!walkable(p.x + c * 1.5, p.z + s * 1.5, this.open)) keep = 0;
      p.crossing = false;
    }
    p.vx = c * keep; p.vz = s * keep; p.carry = T.dashCarryDecayS;
    this.setSt('move');
    this.ev('land', { x: p.x, z: p.z });
  }

  // ------------------------------------------------------------ harm
  hurt(by, fx, fz, dmg = 1) {
    const p = this.p;
    if (p.st === 'dead' || p.st === 'down' || p.st === 'fall') return false;
    if (p.iframe > 0) {
      if (!p.dodged && p.dashT <= T.perfectDodgeS + 0.08) {
        p.dodged = true; this.stats.perfects++;
        p.dash = Math.min(this.maxDash, p.dash + 1);
        this.addScore(50);
        this.R.perfect(this.me);
        this.slowmo(T.perfectSlowS, 0.35);
        this.ev('perfect', { x: p.x, z: p.z });
      }
      return false;
    }
    if (p.inv > 0) return false;
    if (this.opts.god) { p.inv = 0.5; this.stats.hitsTaken++; this.ev('godHit', { by }); return false; }
    p.hp = Math.max(0, p.hp - dmg);
    this.stats.hitsTaken++; this.encHurt = true;
    this.chain = 0; this.chainT = 0;
    p.inv = T.mercyS; p.lastHurtBy = by; p.charge = 0; p.swing = null;
    const a = Math.atan2(p.z - fz, p.x - fx);
    p.kx = Math.cos(a) * T.hurtKnockMps; p.kz = Math.sin(a) * T.hurtKnockMps;
    p.vx = p.vz = 0;
    if (p.st === 'heal') this.endHeal();
    this.buf = null;
    this.hitStop(T.hurtStopMs);
    this.ev('hurt', { x: p.x, z: p.z, a, by });
    if (p.hp <= 0) this.die(by); else this.setSt('hurt');
    return true;
  }
  die(by) {
    const p = this.p;
    this.stats.falls++; this.save.falls = Math.min(1e7, this.save.falls + 1);
    this.buf = null; p.kx = p.kz = 0;
    const friends = [...this.allies.values()].some(a => !a.down && Math.hypot(a.x - p.x, a.z - p.z) < 40);
    if (friends && (this.R !== this.realm || !this.botReviveUsed)) {
      this.setSt('down'); p.downT = T.downedS; p.reviveT = 0;
      if (this.R === this.realm) this.botReviveUsed = true;
      this.ev('downed', { x: p.x, z: p.z, by });
    } else {
      this.setSt('dead');
      this.slowmo(0.5, 0.3);
      this.ev('dead', { x: p.x, z: p.z, by });
    }
  }
  stepDown(dt) {
    const p = this.p;
    p.downT -= dt;
    let helper = null, anyUp = false;
    for (const a of this.allies.values()) {
      if (a.down) continue;
      anyUp = true;
      if (Math.hypot(a.x - p.x, a.z - p.z) < T.reviveRadiusM) helper = a;
    }
    if (helper) p.reviveT += dt * (helper.bot ? 0.7 : 1); else p.reviveT = Math.max(0, p.reviveT - dt * 0.5);
    if (helper && p.reviveT >= T.reviveS) {
      p.hp = Math.min(this.maxHp, T.reviveHp); p.inv = 2; p.dash = this.maxDash;
      this.setSt('move');
      this.R.revived?.(this.me, helper.id);
      this.ev('revived', { x: p.x, z: p.z, by: helper.name });
      return;
    }
    if (helper) p.downT = Math.max(p.downT, 1);
    if (p.downT <= 0 || !anyUp || (this.buf?.k === 'use' && p.stT > 2)) {
      this.buf = null;
      this.setSt('dead'); p.stT = T.respawnS * 0.5;
      this.ev('dead', { x: p.x, z: p.z, by: p.lastHurtBy });
    }
  }
  respawn() {
    const old = this.p;
    if (this.R === this.realm) {
      for (const id of [...this.realm.active.keys()]) this.realm.resetEnc(world.encs[id]);
      // roaming foes forget the chase
      this.realm.atks = [];
      for (const f of [...this.realm.foes]) if (f.roam >= 0 && f.awake) { this.realm.foes.splice(this.realm.foes.indexOf(f), 1); this.realm.roused.delete(f.roam); }
    }
    const at = this.checkpoint;
    this.p = this.makeBody(at.x, at.z);
    this.p.gun = old.gun; this.p.a = -Math.PI / 2; this.p.inv = 1.5;
    this.lastSafe = { x: at.x, z: at.z };
    this.shots.length = 0; this.buf = null; this.botReviveUsed = false;
    for (const c of this.crates) if (c.kit) c.dead = false;
    this.ev('respawn', { x: at.x, z: at.z });
  }
  warp(x, z) {
    const n = nearestFloor(x, z, this.open, 10) || { x, z };
    Object.assign(this.p, { x: n.x, z: n.z, vx: 0, vz: 0, kx: 0, kz: 0, air: false });
    if (this.p.st !== 'dead' && this.p.st !== 'down') this.setSt('move');
    this.lastSafe = { x: n.x, z: n.z };
    this.ev('warp', { x: n.x, z: n.z });
  }

  stepHazards(dt) {
    const p = this.p, t = this.R.t, t0 = Math.min(this.prevT ?? t, t);
    if (p.st === 'dead' || p.st === 'down') return;
    const o = {};
    for (const att of this.R.atks) {
      const d = ATK[att.k];
      if (t < att.t0 + d.wind) continue;
      if (Math.abs(att.x - p.x) > 45 || Math.abs(att.z - p.z) > 45) continue;
      if (d.shape === 'shots') {
        for (let i = 0, n = shotCount(d); i < n; i++) {
          if (!shotAt(att, i, t, o)) continue;
          const key = att.id * 100 + i;
          if (this.cut.has(key)) continue;
          if (shotBlocked(o.x, o.z, this.open)) { this.cut.add(key); this.ev('fizz', { x: o.x, z: o.z }); continue; }
          const back = d.mps * Math.max(dt, 0.016);
          if (segDist(p.x, p.z, o.x, o.z, o.x - Math.cos(o.a) * back, o.z - Math.sin(o.a) * back) < d.r + T.hurtRadiusM) {
            if (p.iframe > 0 && this.has('veil')) { this.cut.add(key); this.gainAmmo(1); this.ev('veil', { x: o.x, z: o.z }); }
            if (this.hurt(this.sourceName(att), o.x - Math.cos(o.a), o.z - Math.sin(o.a))) this.cut.add(key);
          }
        }
      } else if (!this.struck.has(att.id) && hits(att, p.x, p.z, T.hurtRadiusM, t0, t)) {
        if (this.hurt(this.sourceName(att), att.x, att.z)) this.struck.add(att.id);
        else if (p.iframe > 0 && d.shape !== 'wave' && d.shape !== 'sweep') this.struck.add(att.id);
      }
    }
    if (this.cut.size > 600 || this.struck.size > 200) {
      const live = new Set(this.R.atks.map(a => a.id));
      for (const k of this.cut) if (!live.has(Math.floor(k / 100))) this.cut.delete(k);
      for (const k of this.struck) if (!live.has(k)) this.struck.delete(k);
    }
  }
  sourceName(att) {
    const f = this.R.foes.find(f => f.id === att.s);
    if (f) return f.def.name;
    return { burst: 'Buoy', bite: 'Mite' }[att.k] || 'The tide';
  }

  stepShots(dt) {
    for (const s of this.shots) {
      const sp = Math.hypot(s.vx, s.vz), n = Math.max(1, Math.ceil((sp * dt) / 0.4)), h = dt / n;
      for (let i = 0; i < n && s.life > 0; i++) {
        s.x += s.vx * h; s.z += s.vz * h; s.life -= h;
        for (const w of world.switches) if (!this.open[w.gate] && Math.hypot(w.x - s.x, w.z - s.z) < 1.1) { this.R.flip(this.me, w.id); s.life = 0; }
        if (s.life <= 0) break;
        if (shotBlocked(s.x, s.z, this.open)) { s.life = 0; this.ev('spark', { x: s.x, z: s.z, kind: s.kind }); break; }
        for (const c of this.crates) if (!c.dead && Math.abs(c.x - s.x) < 0.6 && Math.abs(c.z - s.z) < 0.6) { this.breakCrate(c); if (!s.pierce) s.life = 0; }
        if (s.life <= 0) break;
        for (const f of this.R.foes) {
          if (s.hit.has(f.id) || !this.targetable(f)) continue;
          if (Math.hypot(f.x - s.x, f.z - s.z) > f.def.r + s.r) continue;
          s.hit.add(f.id);
          const a = Math.atan2(s.vz, s.vx);
          const dealt = this.R.damage(this.me, f.id, s.dmg, a, s.knock, s.flags);
          if (dealt > 0) { this.ev('hit', { f: f.id, x: s.x, z: s.z, a, heavy: s.kind === 'lance', dmg: dealt, kind: f.kind, shot: s.kind }); if (s.kind === 'lance') this.hitStop(40); }
          else if (f.guard) this.ev('blocked', { x: s.x, z: s.z, a, shot: true });
          if (s.pierce-- <= 0 || dealt <= 0) { s.life = 0; break; }
        }
      }
    }
    if (this.shots.length) this.shots = this.shots.filter(s => s.life > 0);
  }

  breakCrate(c) {
    c.dead = true;
    this.ev('crate', { x: c.x, z: c.z });
    this.gainAmmo(0.5);
    if (c.kit) this.drop('kit', c.x, c.z);
    else if (this.rand() < 0.5) this.drop('glimmer', c.x, c.z);
  }
  drop(kind, x, z) {
    const n = nearestFloor(x, z, this.open, 4, 0.3) || { x, z };
    this.drops.push({ kind, x: n.x, z: n.z, t: 0, vx: (this.rand() - 0.5) * 4, vz: (this.rand() - 0.5) * 4 });
    if (this.drops.length > 30) this.drops.shift();
  }

  addScore(n, x, z) {
    n = Math.round(n / 10) * 10;
    this.score = Math.min(T.maxScore, this.score + n);
    if (x !== undefined && n) this.ev('score', { n, x, z });
  }
  get mult() { return clamp(this.chain, 1, T.chainMax); }

  // ------------------------------------------------------------ realm events
  onRealm(e) {
    const p = this.p, mine = e.by === this.me, nearMe = e.x === undefined || Math.hypot(e.x - p.x, e.z - p.z) < 40;
    switch (e.type) {
      case 'kill': case 'drown': {
        const def = ENEMIES[e.k];
        if (e.k !== 'dummy' && (mine || e.c?.includes(this.me))) {
          this.chain = this.chainT > 0 ? this.chain + 1 : 1; this.chainT = T.chainWindowS;
          this.stats.bestChain = Math.max(this.stats.bestChain, this.chain);
          this.stats.kills++; this.save.kills = Math.min(1e8, this.save.kills + 1);
          this.addScore(def.score * (def.boss !== undefined ? 1 : this.mult) + (e.type === 'drown' ? 50 : 0), e.x, e.z);
          if (mine) this.gainAmmo(T.ammoPerKill);
          // drops: likelier when hurt, with a pity counter
          this.pity = (this.pity || 0) + def.drop * (p.hp < this.maxHp ? 1.6 : 0.6) * (p.kits === 0 ? 1.5 : 1);
          if (def.drop && (this.rand() < def.drop || this.pity > 1) && p.kits < this.maxKits) { this.pity = 0; this.drop('kit', e.x, e.z); }
        }
        if (def.boss !== undefined) {
          this.stats.bosses++;
          this.slowmo(1.6, 0.25); this.hitStop(200);
          if (nearMe) { p.hp = this.maxHp; p.kits = this.maxKits; p.ammo = this.maxAmmo; }
        } else if (mine && this.R.active.size && !this.R.foes.some(f => f.enc >= 0 && f.hp > 0)) {
          const A = [...this.R.active].find(([id]) => this.inEnc(world.encs[id]));
          if (A && A[1].wave === world.encs[A[0]].waves.length - 1) this.slowmo(T.slowmoS, 0.3);
        }
        break;
      }
      case 'encStart': {
        const enc = world.encs[e.id];
        if (mine || this.inEnc(enc, 0)) { this.encHurt = false; this.botReviveUsed = this.R === this.realm ? false : this.botReviveUsed; }
        // pull stragglers in company into the arena
        if (!mine && this.R !== this.realm && !this.inEnc(enc, 0.5) && p.st !== 'dead') {
          const d = Math.hypot(enc.cx - p.x, enc.cz - p.z);
          if (d < 45 || enc.boss) {
            const src = this.allies.get(e.by);
            const tx = src && this.inEnc(enc, 1, src) ? src.x : enc.cx + (enc.cx - p.x) * 0.3, tz = src && this.inEnc(enc, 1, src) ? src.z : enc.cz + 4;
            this.warp(tx, tz);
            this.encHurt = false;
          }
        }
        if (this.inEnc(enc, -1)) {
          // never start a fight standing in a closing gate
          const n = nearestFloor(clamp(p.x, enc.x + 1.5, enc.x + enc.w - 1.5), clamp(p.z, enc.z + 1.5, enc.z + enc.h - 1.5), this.open, 6);
          if (n && (n.x !== p.x || n.z !== p.z) && !walkable(p.x, p.z, this.open)) { p.x = n.x; p.z = n.z; }
          this.setCheckpointNear(enc);
        }
        break;
      }
      case 'encClear': {
        const enc = world.encs[e.id];
        if (this.inEnc(enc, -6)) {
          const first = !(this.save.got & (1 << e.id));
          this.save.got |= 1 << e.id;
          this.addScore(enc.boss ? Math.max(500, 3000 - Math.round(e.dur) * 10) : 250);
          if (!this.encHurt) this.addScore(enc.boss ? 2000 : 300);
          this.botReviveUsed = false;
          e = { ...e, here: true, flawless: !this.encHurt, reward: first ? enc.reward : 0 };
          if (enc.boss === 'harbour') p.gun = 1;
          if (enc.boss === 'reel') p.gun = 2;
          if (enc.boss === 'queen') this.win();
          this.dirty = true;
        }
        break;
      }
      case 'phase': { // each turn of a long fight sheds one repair cell
        const b = this.boss;
        if (b && p.kits < this.maxKits) { const a = Math.atan2(p.z - b.z, p.x - b.x) + 0.8; this.drop('kit', p.x + Math.cos(a) * 4, p.z + Math.sin(a) * 4); }
        break;
      }
      case 'res': if (mine) { this.stats.res++; this.addScore(20); } break;
      case 'chorus':
        if (nearMe && p.st !== 'dead') {
          if (p.st === 'down') { p.hp = T.reviveHp; this.setSt('move'); }
          else p.hp = Math.min(this.maxHp, p.hp + 2);
          p.grace = T.chorusGraceS; p.inv = Math.max(p.inv, 1.5); p.dash = this.maxDash; p.ammo = this.maxAmmo;
        }
        break;
      case 'revived': if (e.to !== this.me && mine) { this.stats.revives++; this.addScore(300); } break;
      case 'key': case 'switch': case 'pad': this.dirty = true; break;
    }
    this.events.push({ ...e, type: 'r:' + e.type, mine, near: nearMe });
  }
  inEnc(e, inset = 0, q = this.p) { return q.x > e.x + inset && q.x < e.x + e.w - inset && q.z > e.z + inset && q.z < e.z + e.h - inset; }
  setCheckpointNear(enc) {
    // respawn just outside the fight that killed you
    if (this.entry && !this.inEnc(enc, -0.5, this.entry) && Math.hypot(this.entry.x - enc.cx, this.entry.z - enc.cz) < 40) this.checkpoint = { ...this.entry };
  }
  win() {
    if (this.over) return;
    this.over = true; this.wonT = 0;
    this.addScore(5000 + Math.max(0, 3000 - this.stats.falls * 300));
    this.save.wins = Math.min(1e6, this.save.wins + 1);
    if (this.stats.start && this.own) { const s = Math.max(1, Math.min(360000, Math.round(this.time))); this.save.time = this.save.time ? Math.min(this.save.time, s) : s; }
    this.dirty = true;
    this.ev('win');
  }

  // ------------------------------------------------------------ world interaction
  keyReady(k) { const g = this.R.prog; return !(g.keys & (1 << k.id)) && (k.enc === undefined || !!(g.clr & (1 << k.enc))); }
  stepWorld(dt) {
    const p = this.p;
    if (this.over) this.wonT += dt;
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0; }
    for (const c of this.crystals) if (c.cd > 0) c.cd -= dt;
    if (this.own) for (const k in this.R.prog) if (this.save[k] !== this.R.prog[k]) { this.save[k] = this.R.prog[k]; this.dirty = true; }
    if (p.st === 'dead' || p.st === 'down' || p.st === 'fall') { this.near = null; return; }
    const D = o => Math.hypot(o.x - p.x, o.z - p.z);

    if (!p.air && walkable(p.x, p.z, this.open)) {
      const r = regionAt(p.x, p.z);
      if (r !== this.region && [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([i, j]) => !walkable(p.x + i, p.z + j, this.open) || regionAt(p.x + i, p.z + j) === r)) { this.region = r; this.ev('region', { r }); }
      if (!world.encs.some(e => !(this.R.prog.clr & (1 << e.id)) && this.inEnc(e, -2.5)) && fits(p.x, p.z, this.open, 0.5) && cellAt(p.x, p.z) !== GHOST) this.entry = { x: p.x, z: p.z };
    }
    for (const d of this.drops) {
      d.t += dt;
      const q = { x: d.x, z: d.z }; moveBody(q, d.vx * dt, d.vz * dt, 0.2, this.open); d.x = q.x; d.z = q.z;
      d.vx *= 0.9; d.vz *= 0.9;
      const want = d.kind !== 'kit' || p.kits < this.maxKits || p.hp < this.maxHp;
      const dist = D(d);
      if (d.t > 0.4 && want && dist < (d.kind === 'kit' ? 2.5 : T.magnetRadiusM)) {
        const s = Math.min(dist, (8 + d.t * 10) * dt + 0.05);
        d.x += ((p.x - d.x) / (dist || 1)) * s; d.z += ((p.z - d.z) / (dist || 1)) * s;
        if (dist < 0.7) {
          d.gone = true;
          if (d.kind === 'kit') { if (p.kits < this.maxKits) p.kits++; else p.hp = Math.min(this.maxHp, p.hp + 2); }
          else { this.addScore(20); this.gainAmmo(0.5); }
          this.ev('pickup', { kind: d.kind, x: d.x, z: d.z });
        }
      }
      if (d.t > 40) d.gone = true;
    }
    if (this.drops.some(d => d.gone)) this.drops = this.drops.filter(d => !d.gone);

    if (!this.save.gun && (D(world.armory) < 2.2 || (this.R.prog.sw & 1) || this.region > 0)) {
      this.save.gun = 1; p.ammo = this.maxAmmo; this.dirty = true;
      if (D(world.armory) < 3) this.ev('gun', { x: p.x, z: p.z });
    }
    for (const k of world.keys) if (this.keyReady(k) && D(k) < T.pickupRadiusM + 0.4) this.R.takeKey(this.me, k.id);
    for (const c of world.caches) if (!(this.save.cache & (1 << c.id)) && D(c) < T.pickupRadiusM + 0.3) {
      this.save.cache |= 1 << c.id; this.dirty = true; this.addScore(200 * c.n);
      this.ev('cache', { x: c.x, z: c.z, n: c.n });
    }
    for (const d of world.pads) if (D(d) < 2.6) {
      if (!(this.R.prog.pads & (1 << d.id))) this.R.touchPad(this.me, d.id);
      if (this.atPad !== d.id) {
        this.atPad = d.id;
        const healed = p.hp < this.maxHp || p.kits < this.maxKits;
        p.hp = this.maxHp; p.kits = this.maxKits; p.ammo = this.maxAmmo; this.botReviveUsed = false;
        if (this.own) { this.save.at = d.id + 1; this.dirty = true; }
        this.ev('rest', { id: d.id, healed, x: d.x, z: d.z });
      }
      this.checkpoint = { x: d.x, z: d.z + 1 };
    } else if (this.atPad === d.id && D(d) > 5) this.atPad = -1;

    for (const h of world.hints) if (!this.hintsSeen.has(h.id) && D(h) < h.r) { this.hintsSeen.add(h.id); this.ev('hint', { id: h.id }); }

    // what can be used here
    let best = null, bd = T.interactRadiusM;
    const offer = (kind, o, r = T.interactRadiusM, extra) => { const d = D(o) - (r - T.interactRadiusM); if (d < bd) { bd = d; best = { kind, x: o.x, z: o.z, id: o.id, ...extra }; } };
    if (!this.R.active.size || ![...this.R.active.keys()].some(id => this.inEnc(world.encs[id], -1))) {
      for (const n of world.npcs) offer('npc', n, 3.2);
      offer('forge', world.forge, 3);
      for (const m of world.memories) offer('memory', m, 2.4);
      for (const s of world.switches) if (!s.shoot && !this.open[s.gate]) offer('switch', s, 2.6);
      for (const d of world.pads) offer('pad', d, 2.4);
      for (const g of world.gates) if ((g.kind === 'keys' || g.kind === 'throne') && !this.open[g.id]) offer('gate', { x: g.cx, z: g.cz, id: g.id }, 4);
    }
    this.near = best;
  }
  use() {
    const n = this.near;
    if (!n) return;
    if (n.kind === 'switch') return this.R.flip(this.me, n.id);
    if (n.kind === 'memory') {
      const first = !(this.save.mem & (1 << n.id));
      if (first) { this.save.mem |= 1 << n.id; this.dirty = true; this.addScore(300); }
      return this.ev('use', { ...n, first });
    }
    this.ev('use', { ...n });
  }
  buy(i) {
    const u = UPGRADES[i];
    if (!u || this.save.up & (1 << i) || this.wallet < u.cost) return false;
    this.save.up |= 1 << i; this.dirty = true;
    const p = this.p;
    if (u.id === 'heart') p.hp = this.maxHp;
    if (u.id === 'cell') p.kits = this.maxKits;
    if (u.id === 'chain') p.dash = this.maxDash;
    if (u.id === 'capacitor') p.ammo = this.maxAmmo;
    this.ev('buy', { id: u.id });
    return true;
  }
  travel(id) {
    const d = world.pads[id];
    if (!d || !(this.R.prog.pads & (1 << id))) return false;
    this.warp(d.x, d.z + 1.2);
    this.checkpoint = { x: d.x, z: d.z + 1 };
    return true;
  }
  get activeEnc() {
    for (const [id, A] of this.R.active) if (this.inEnc(world.encs[id], -2)) return { e: world.encs[id], A };
    return null;
  }
  get boss() { return this.R.foes.find(f => f.def.boss !== undefined && Math.hypot(f.x - this.p.x, f.z - this.p.z) < 50) || null; }

  // Where Mote should lead.
  goal() {
    const g = this.R.prog, p = this.p;
    if (!this.hasGun) return { ...world.armory, what: 'armory' };
    if (!(g.sw & 1)) return { x: world.switches[0].x, z: world.switches[0].z, what: 'switch' };
    if (!(g.clr & 1) && this.region === 0) return { x: world.encs[0].cx, z: world.encs[0].cz, what: 'fight' };
    const bossEnc = b => world.encs.find(e => e.boss === b);
    const regionGoal = (reg, b) => {
      if (keysIn(g.keys, reg) >= 2) { const e = bossEnc(b); return { x: e.cx, z: e.cz + 6, what: 'boss' }; }
      let best = null, bd = 1e9;
      for (const k of world.keys) if (k.reg === reg && !(g.keys & (1 << k.id))) {
        const e = world.encs[k.enc], tgt = g.clr & (1 << k.enc) ? k : { x: e.cx + (k.reg === 3 && e.cx === 212 ? 6 : 0), z: e.cz };
        const d = Math.hypot(tgt.x - p.x, tgt.z - p.z) + (k.id === 2 || k.id === 4 ? 25 : 0);
        if (d < bd) { bd = d; best = { x: tgt.x, z: tgt.z, what: 'key' }; }
      }
      return best;
    };
    if ((g.bosses & 3) === 3) return g.bosses & 4 ? null : { x: 150, z: this.region === 4 && g.clr & (1 << 9) ? 36 : world.encs[9].cz, what: 'boss' };
    if (this.region === 2 && !(g.bosses & 1)) return regionGoal(2, 'harbour');
    if (this.region === 3 && !(g.bosses & 2)) return regionGoal(3, 'reel');
    if (this.region >= 2) return { x: world.pads[0].x, z: world.pads[0].z, what: 'home' };
    return !(g.bosses & 1) ? { x: world.pads[1].x, z: world.pads[1].z, what: 'west' } : { x: world.pads[3].x, z: world.pads[3].z, what: 'east' };
  }
}
