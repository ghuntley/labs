// Local flight and combat simulation. Headless: rendering, audio and HUD
// listen to `game.events`. Positions are formation space (x right, y up, z ahead).
import { T, F } from './tuning.js';
import * as L from './rules.js';

const { R, KINDS, OP, STAGES } = L;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const BOT_NAMES = ['Kestrel', 'Mako'];

// What each kind throws at the player.
const ARMS = {
  raider: { gun: 1, cool: [2.2, 4] },
  dart: { gun: 1, cool: [2.5, 4] },
  striker: { gun: 1, cool: [9, 9], once: 1.6 },
  hunter: { missile: 1, gun: 1, cool: [2.6, 4], first: 2.2 },
  bomber: { missile: 2, flak: 1, gun: 1, cool: [2.2, 3.2], first: 3.5 },
  ace: { missile: 2, gun: 1, cool: [2.2, 3.2], first: 2.6 },
  battery: { missile: 1, flak: 1, cool: [9, 9], once: 1.0 },
  cruiser: { missile: 2, flak: 2, cool: [1.6, 2.2], first: 0.8 },
  turret: { missile: 1, flak: 2, gun: 1, cool: [3, 5], first: 8 },
  core: { missile: 3, flak: 3, gun: 1, cool: [2.2, 3], first: 9 },
};

const flatCourse = { sky: false, railY: () => 80, floor: () => -20 };

export class Game {
  constructor({ seed = 1, stage = 0, bots = true, course = null, opts = {} } = {}) {
    this.opts = { assist: F.aimAssist, guard: false, autoFire: false, autoMissile: false, ...opts };
    this.rand = L.rng(seed ^ 0x51ed);
    this.course = course || flatCourse;
    this.events = [];
    this.time = 0;          // local seconds flown
    this.now = 1e6;         // ledger clock, ms
    this.seat = 1;
    this.net = null;        // { send(cmd), now() } while attached to a live room
    this.useBots = bots;
    this.w = L.initial(seed, stage);
    this.w.fresh = 0;
    L.presence(this.w, [{ seatId: 1, online: true }], this.now);
    if (!bots) this.w.p = this.w.p.filter(p => p.s > 0);
    this.auth = this.w;
    this.score = 0;
    this.lives = T.lives;
    this.nextLife = T.extraLifeEvery;
    this.stats = { kills: 0, assists: 0, saves: 0, dodges: 0, perfects: 0, bestChain: 0, shots: 0, hits: 0, missiles: 0, stages: 0, deaths: 0, rolls: 0, crossfires: 0 };
    this.over = false;
    this.victory = false;
    this.chain = 0; this.chainT = 0;
    this.multi = 0; this.multiT = -9;
    this.timeScale = 1; this.slowT = 0; this.stopT = 0;
    this.p = {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, yaw: 0, spin: 0,
      armor: T.armorMax, missiles: T.missileStart, boost: 1, boosting: false, boostT: 0, burn: 0,
      rollT: -1, rollDir: 0, rollCool: 0, rollBuf: 0, rollBufDir: 0, invuln: 0,
      alive: true, respawn: 0, gunCool: 0, gunHold: 0, firing: false,
      misCool: 0, misBuf: 0, salvo: [], salvoT: 0, trickle: 0, rail: 0,
      aim: [0, 0, T.aimDepthM], dir: [0, 0, 1], target: null, linked: false, linkT: 0, skim: 0, agl: 100,
    };
    this.p.invuln = 1;
    this.mates = new Map();
    this.uid = 1000;
    this.extra = 0;         // scenery gained by boosting
    this.speed = L.CRUISE;
    this.credit = null;
    this.enterStage(true);
  }

  emit(type, o = {}) { o.type = type; this.events.push(o); return o; }
  get t() { return (this.now - this.w.t0) / 1000; }
  get end() { return this.w.end / 1000; }
  get stage() { return L.stageOf(this.w.n); }
  get loop() { return L.loopOf(this.w.n); }
  get info() { return STAGES[this.stage]; }
  get phase() { const t = this.t; return t < R.introMs / 1000 ? 'intro' : t < this.end ? 'combat' : 'clear'; }
  get overdrive() { return L.overdrive(this.w, this.now); }
  get me() { return this.w.p.find(p => p.s === this.seat); }
  get s() { return this.s0 + this.t * L.CRUISE + this.extra; }
  get mul() { return Math.min(T.chainMaxMul, 1 + Math.floor(this.chain / T.chainPerStep)); }
  get humans() { return this.w.p.filter(p => p.s > 0 && p.on).length; }
  get shared() { return !!this.net; }

  // ------------------------------------------------------------ ledger link
  submit(cmd) {
    L.act(this.w, this.seat, this.w.n, cmd, this.now);
    if (this.net) this.net.send(cmd);
  }

  // Attach to (or refresh from) a live ledger. `w` already includes prediction.
  adopt(w, auth, seat, now, baseline) {
    const shift = (now - w.t0) - (this.now - this.w.t0);
    const moved = w.n !== this.n || w.seed !== this.seed || (baseline && Math.abs(shift) > 1500);
    const seamless = baseline && w.n === this.n && Math.abs(shift) < 1500, s = this.s;
    this.w = w; this.auth = auth; this.seat = seat; this.now = now;
    if (baseline) this.credit = null;
    if (moved) {
      this.enterStage(false, baseline ? (seamless ? 'quiet' : 'jump') : false);
      if (seamless) this.s0 = s - this.t * L.CRUISE;
    }
    if (baseline) {
      // Never replay what happened before we arrived.
      for (const r of auth.e) if (r[1] <= 0) { this.credited.add(r[0]); const e = this.byId.get(r[0]); if (e) { e.dead = true; e.gone = true; } }
      this.odSeen = this.overdrive;
      this.wonSeen = !!w.won;
    }
  }

  detach() {
    if (!this.net) return;
    this.net = null;
    for (const m of [...this.mates.values()]) if (!m.bot) this.mates.delete(m.seat);
    const w = JSON.parse(JSON.stringify(this.w));
    const me = w.p.find(p => p.s === this.seat);
    w.p = me ? [{ ...me, s: 1, on: 1 }] : [];
    w.fresh = 0;
    L.presence(w, [{ seatId: 1, online: true }], this.now);
    if (!this.useBots) w.p = w.p.filter(p => p.s > 0);
    this.w = this.auth = w; this.seat = 1;
    this.credit = null;
  }

  // ------------------------------------------------------------ stages
  enterStage(first = false, jumped = false) {
    this.n = this.w.n; this.seed = this.w.seed;
    this.list = L.schedule(this.w.seed, this.w.n);
    this.enemies = []; this.byId = new Map();
    this.spawned = new Set();
    this.credited = new Set();
    this.shots = []; this.missiles = []; this.threats = []; this.pickups = []; this.locks = [];
    this.p.salvo = []; this.p.target = null;
    this.s0 = (L.hash(this.w.seed, this.w.n) % 16000);
    this.extra = 0;
    this.attackT = T.firstShotGraceSec * (this.w.n === 0 ? 1.6 : 0.6);
    this.coverT = T.coverEverySec * 0.8;
    this.stageHits = 0; this.stageKills = 0; this.cleared = false; this.wonSeen = false;
    this.odSeen = this.overdrive;
    this.bossSeen = false; this.coreSeen = false; this.shotsAtMe = 0;
    this.joinedLate = this.t > R.introMs / 1000 + 2;
    if (this.t > this.end) { this.cleared = true; this.satOut = true; } else this.satOut = false;
    // Skip anything already well under way.
    for (const d of this.list) if (this.t > d.t + d.life - 1.5 || (KINDS[d.kind].ground || d.kind === 'striker') && this.t > d.t + 1) this.spawned.add(d.id);
    this.onStage?.(this.stage);
    this.emit('stage', { n: this.w.n, stage: this.stage, first, jumped });
  }

  // ------------------------------------------------------------ main step
  step(dtReal, input = {}) {
    let dt = dtReal;
    if (!this.net) {
      if (this.stopT > 0) { this.stopT -= dtReal; dt = dtReal * 0.05; }
      else if (this.slowT > 0) {
        this.slowT -= dtReal;
        const k = clamp(this.slowT / (T.slowMoSec * 0.5), 0, 1);
        this.timeScale = 1 + (T.slowMoScale - 1) * k;
        dt = dtReal * this.timeScale;
      } else this.timeScale = 1;
      this.now += dt * 1000;
      L.tick(this.w, this.now);
      if (!this.useBots && this.w.p.length > 1) this.w.p = this.w.p.filter(p => p.s > 0);
    } else {
      this.timeScale = 1;
      this.now = this.net.now();
    }
    if (this.w.n !== this.n) this.enterStage();
    this.time += dt;
    this.dt = dt;

    const p = this.p;
    const target = L.CRUISE * (1 + (F.overspeed ? T.boostOverspeed * p.burn : 0));
    this.speed = target;
    this.extra += (target - L.CRUISE) * dt;

    this.updatePlayer(dt, this.over ? {} : input);
    this.updateEnemies(dt);
    this.updateMates(dt);
    this.updateWeapons(dt, this.over ? {} : input);
    this.updateShots(dt);
    this.updateMissiles(dt);
    this.updateThreats(dt);
    this.updatePickups(dt);
    this.reconcile();
    this.updateFlow(dt);
  }

  // ------------------------------------------------------------ player
  updatePlayer(dt, inp) {
    const p = this.p;
    p.invuln = Math.max(0, p.invuln - dt);
    if (!p.alive) {
      p.respawn -= dt;
      p.burn = approach(p.burn, 0, dt * 2); p.boosting = false; p.firing = false;
      if (p.respawn <= 0 && !this.over) {
        if (this.lives > 0) this.respawn();
        else this.finish(false);
      }
      return;
    }
    const W = T.boxHalfWidthM, H = T.boxHalfHeightM;
    let mx = clamp(inp.mx || 0, -1, 1), my = clamp(inp.my || 0, -1, 1);
    if (inp.tx !== undefined && inp.tx !== null) {
      mx = clamp(((inp.tx * W - p.x) * T.pointerResp) / T.strafeMps, -1, 1);
      my = clamp(((inp.ty * H - p.y) * T.pointerResp) / T.climbMps, -1, 1);
    }
    if (this.over) { mx = clamp(-p.x * 0.1, -1, 1); my = clamp(-p.y * 0.1, -1, 1); }
    const drive = (v, m, max) => {
      const tv = m * max;
      const rev = tv * v < 0;
      const rate = (max / (Math.abs(tv) < Math.abs(v) && !rev ? T.brakeSec : T.accelSec)) * (rev ? T.reverseMul : 1);
      return approach(v, tv, rate * dt);
    };
    p.vx = drive(p.vx, mx, T.strafeMps);
    p.vy = drive(p.vy, my, T.climbMps);
    const soft = (pos, v, lim) => {
      if (!F.edgeSoftening) return v;
      const room = lim - pos * Math.sign(v);
      return room < T.edgeSoftM ? v * Math.max(0.15, room / T.edgeSoftM) : v;
    };
    p.x = clamp(p.x + soft(p.x, p.vx, W) * dt, -W, W);
    p.y = clamp(p.y + soft(p.y, p.vy, H) * dt, -H, H);

    // barrel roll
    p.rollCool = Math.max(0, p.rollCool - dt);
    if (inp.roll) {
      p.rollBufDir = inp.roll === 2 ? (Math.abs(mx) > 0.2 ? Math.sign(mx) : p.x > 0 ? -1 : 1) : Math.sign(inp.roll);
      p.rollBuf = F.inputBuffer ? T.rollBufferSec : dt;
      if (p.rollCool > p.rollBuf + 1e-6 || (p.rollT >= 0 && T.rollSec - p.rollT + T.rollCooldownSec > p.rollBuf)) { this.emit('refuse', { what: 'roll' }); }
    }
    if (p.rollBuf > 0) {
      if (p.rollT < 0 && p.rollCool <= 0) { this.startRoll(p.rollBufDir); p.rollBuf = 0; }
      else p.rollBuf -= dt;
    }
    if (p.rollT >= 0) {
      const a = p.rollT / T.rollSec;
      p.rollT += dt;
      const b = Math.min(1, p.rollT / T.rollSec);
      const ease = u => 1 - (1 - u) ** 2.2;
      p.x = clamp(p.x + p.rollDir * T.rollShiftM * (ease(b) - ease(a)), -W, W);
      const sm = b * b * (3 - 2 * b);
      p.spin = p.rollDir * Math.PI * 2 * (0.35 * b + 0.65 * sm);
      if (p.rollT >= T.rollSec) { p.rollT = -1; p.spin = 0; p.rollCool = T.rollCooldownSec; }
    }

    // afterburner
    const want = !!inp.boost && !this.over;
    const od = this.overdrive;
    if (!want) p.boostDry = false;
    if (want && !p.boosting) {
      if (od || (p.boost >= T.boostMinStart && !p.boostDry)) { p.boosting = true; p.boostT = 0; this.emit('boost'); }
      else if (!p.boostHeld) this.emit('refuse', { what: 'boost' });
    } else if (!want && p.boosting) p.boosting = false;
    p.boostHeld = want;
    if (p.boosting) {
      p.boostT += dt;
      if (!od) p.boost -= T.boostDrainPerSec * dt;
      if (p.boost <= 0) { p.boost = 0; p.boosting = false; p.boostDry = true; this.emit('boostEnd'); } // release to relight
      if (p.boostT >= T.boostShakeSec) {
        for (const m of this.threats) if (m.kind === 'missile' && !m.mate && m.homing && m.age > 0.4) {
          m.homing = false; this.dodged(m, false, 'OUTRUN');
        }
      }
    } else p.boost = Math.min(1, p.boost + T.boostRegenPerSec * dt);
    p.burn += ((p.boosting ? 1 : 0) - p.burn) * damp(p.boosting ? 6 : 3, dt);
    p.z += ((p.boosting ? T.boostSurgeM : 0) - p.z) * damp(T.boostSurgeResp, dt);

    // attitude
    const k = damp(T.attitudeResp, dt);
    p.roll += (clamp(p.vx * T.bankDegPerMps, -T.bankMaxDeg, T.bankMaxDeg) * DEG - p.roll) * k;
    p.pitch += (p.vy * T.pitchDegPerMps * DEG - p.pitch) * k;
    p.yaw += (p.vx * T.yawDegPerMps * DEG - p.yaw) * k;

    // aim ray
    const ax = (p.x + p.vx * T.aimLeadSec * 0.3) * T.aimGainX;
    const ay = (p.y + p.vy * T.aimLeadSec * 0.3) * T.aimGainY + T.aimBiasYM;
    p.aim[0] = ax; p.aim[1] = ay; p.aim[2] = T.aimDepthM;
    const dx = ax - p.x, dy = ay - p.y, dz = T.aimDepthM - p.z, l = Math.hypot(dx, dy, dz);
    p.dir[0] = dx / l; p.dir[1] = dy / l; p.dir[2] = dz / l;

    // ground proximity
    const s = this.s + p.z;
    p.agl = this.course.sky ? 1e4 : this.course.railY(s) + p.y - Math.max(0, this.course.floor(p.x, s));
    if (p.agl < T.skimHeightM && this.phase === 'combat') {
      p.skim += dt * T.skimPointsPerSec;
      if (p.skim >= 50) { p.skim -= 50; this.addScore(50); }
    }

    if (F.missileTrickle && p.missiles < T.missileTrickleBelow) {
      p.trickle += dt;
      if (p.trickle >= T.missileTrickleSec) { p.trickle = 0; p.missiles++; }
    }
  }

  // Player position that puts the reticle on a formation point.
  aimFor(pos) {
    const z = Math.max(pos[2] - this.p.z, 30), k = (T.aimDepthM - this.p.z) / z;
    // aim = p + (pos - p) * k  and  aim = p*gain + bias
    const x = (pos[0] * k) / (T.aimGainX - 1 + k);
    const y = (pos[1] * k - T.aimBiasYM) / (T.aimGainY - 1 + k);
    return [clamp(x / T.boxHalfWidthM, -1, 1), clamp(y / T.boxHalfHeightM, -1, 1)];
  }

  startRoll(dir) {
    const p = this.p;
    p.rollT = 0; p.rollDir = dir;
    p.invuln = Math.max(p.invuln, T.rollInvulnSec);
    this.stats.rolls++;
    this.emit('roll', { dir });
    let best = null, bt = 1e9;
    for (const m of this.threats) {
      if (m.mate || m.dead) continue;
      const tti = this.tti(m);
      if (m.kind === 'missile' && m.homing) {
        m.homing = false; m.decoy = [p.x - dir * 14, p.y - 6, p.z - 10];
        if (tti < bt) { bt = tti; best = m; }
      } else if (m.kind === 'bolt' && !m.counted && tti < T.perfectDodgeSec) {
        const ix = m.pos[0] + m.vel[0] * tti, iy = m.pos[1] + m.vel[1] * tti;
        if (Math.hypot(ix - p.x, iy - p.y) < T.hurtRadiusM * 2 && tti < bt) { bt = tti; best = m; }
      } else if (m.kind === 'flak' && tti < T.perfectDodgeSec && Math.hypot(m.pos[0] - p.x, m.pos[1] - p.y) < T.flakRadiusM && tti < bt) { bt = tti; best = m; }
    }
    if (best && bt < T.dodgeWindowSec + (best.kind === 'missile' ? 2 : 0)) this.dodged(best, bt < T.perfectDodgeSec);
  }

  tti(m) {
    if (m.kind === 'flak') return Math.max(0, m.fuse);
    const dz = m.pos[2] - this.p.z;
    return m.vel[2] < -1 ? Math.max(0, dz / -m.vel[2]) : 9;
  }

  dodged(m, perfect, label) {
    if (m.counted) return;
    m.counted = true;
    if (m.burst) for (const o of this.threats) if (o.burst === m.burst) o.counted = true;
    this.stats.dodges++;
    this.p.boost = Math.min(1, this.p.boost + T.boostPerDodge * (perfect ? 1.5 : 1));
    const pts = this.addScore(perfect ? T.perfectPoints : T.dodgePoints, true);
    if (perfect) {
      this.stats.perfects++;
      this.chainT = Math.max(this.chainT, T.chainWindowSec);
      this.slowMo(0.6);
    }
    this.emit('dodge', { perfect, pts, label: label || (perfect ? 'PERFECT DODGE' : 'EVADED') });
  }

  slowMo(k = 1) { if (F.slowMo && !this.net) this.slowT = Math.max(this.slowT, T.slowMoSec * k); }
  hitStop(k = 1) {
    if (!F.hitStop) return;
    if (!this.net) this.stopT = Math.max(this.stopT, T.hitStopSec * k);
    else this.emit('freeze', { sec: T.hitStopSec * k }); // the shared clock can't stop; hold the effects instead
  }

  respawn() {
    const p = this.p;
    Object.assign(p, { alive: true, armor: T.armorMax, x: 0, y: -4, z: -20, vx: 0, vy: 0, roll: 0, pitch: 0, spin: 0, rollT: -1, rollBuf: 0, misBuf: 0, invuln: T.spawnShieldSec, boost: Math.max(p.boost, 0.6) });
    p.missiles = Math.max(p.missiles, 24);
    this.attackT = 3;
    this.emit('respawn');
  }

  hurt(dmg, cause, from) {
    const p = this.p;
    if (!p.alive || this.over || p.invuln > 0) return false;
    if (this.opts.guard) dmg *= T.assistDamageMul;
    if (this.opts.god) dmg = 0;
    if (F.lastStand && dmg >= p.armor && p.armor > T.lastStandAbove && dmg < 500) dmg = p.armor - 5;
    p.armor = Math.max(0, p.armor - dmg);
    this.stageHits++;
    if (F.mercy) p.invuln = T.mercySec;
    this.chain = Math.floor(this.chain / 2);
    this.emit('hurt', { dmg, cause, from });
    if (p.armor <= 0) {
      p.alive = false; p.respawn = T.respawnSec; p.boosting = false; p.firing = false;
      p.rollT = -1; p.spin = 0; p.rollBuf = 0; p.misBuf = 0; p.salvo = [];
      this.locks = [];
      this.lives--; this.stats.deaths++;
      this.chain = 0; this.chainT = 0;
      this.cause = cause;
      for (const m of this.threats) if (!m.mate) m.homing = false;
      this.emit('death', { cause, pos: [p.x, p.y, p.z], last: this.lives <= 0 });
      this.slowMo(1);
    }
    return true;
  }

  finish(won) {
    if (this.over) return;
    this.over = true; this.victory = won;
    this.p.boosting = false; this.p.firing = false;
    this.emit('over', { won, score: this.score });
  }

  addScore(base, scaled = false) {
    let v = base;
    if (scaled) {
      v *= this.mul;
      if (this.p.boosting) v *= T.boostScoreMul;
      if (this.overdrive) v *= T.overdriveScoreMul;
    }
    v = Math.round(v / 10) * 10;
    if (this.over) return 0;
    this.score = Math.min(99_999_990, this.score + v);
    while (this.score >= this.nextLife) {
      this.nextLife += T.extraLifeEvery;
      if (this.lives < T.maxLives) { this.lives++; this.emit('extend'); }
    }
    return v;
  }

  // ------------------------------------------------------------ enemies
  spawn(d) {
    this.spawned.add(d.id);
    const K = KINDS[d.kind];
    const e = {
      id: d.id, def: d, kind: d.kind, K, pos: [0, 0, 0], vel: [0, 0, 0], r: K.r,
      hp: L.maxHp(this.w, d), max: L.maxHp(this.w, d), dead: false, gone: false,
      flash: 0, locks: 0, inbound: 0, acq: 0, slip: 0, seen: 0, wind: 0, attack: null, burst: 0, burstT: 0,
      cool: 0, fired: 0, shield: false, flare: false, bank: 0,
    };
    const A = ARMS[d.kind];
    e.cool = A.once ?? A.first ?? T.firstAttackMinSec + this.rand() * (T.firstAttackMaxSec - T.firstAttackMinSec) + (this.n === 0 ? 0.8 : 0);
    if (K.ground) this.anchor(e);
    this.place(e, this.t);
    this.enemies.push(e); this.byId.set(d.id, e);
    if (d.kind === 'hunter' || d.kind === 'ace') this.emit('behind', { e });
    if (d.kind === 'ace' || d.kind === 'bomber' || d.kind === 'cruiser') this.emit('heavy', { e });
    return e;
  }

  anchor(e) {
    const d = e.def, c = this.course;
    const s = this.s + d.z - (this.t - d.t) * L.CRUISE;
    let x = d.x, h;
    if (c.sky) { h = c.railY(s) - 55 - (d.id % 3) * 12; e.surface = 'sky'; }
    else {
      // Prefer the surface this stage is built around.
      const land = this.info.ground === 'land';
      let best = null;
      for (const o of [0, 20, -20, 40, -40, 60, -60, 90, -90]) {
        const cx = d.x + o;
        if (Math.abs(cx) > 130) continue;
        const f = c.floor(cx, s);
        const ok = land ? f > 3 && Math.abs(c.floor(cx + 12, s) - f) < 6 && Math.abs(c.floor(cx, s + 12) - f) < 6 : f < -8;
        if (ok) { best = cx; break; }
      }
      if (best !== null) x = best;
      const f = c.floor(x, s);
      e.surface = f > 1 ? 'land' : 'sea';
      h = Math.max(0, f);
    }
    e.anchor = { s, x, h };
  }

  place(e, t) {
    if (e.anchor) {
      const a = e.anchor;
      e.pos[0] = a.x; e.pos[2] = a.s - this.s;
      e.pos[1] = a.h + (e.surface === 'sky' ? 0 : e.kind === 'cruiser' ? 10 : 6) - this.course.railY(a.s);
      return;
    }
    L.enemyPos(e.def, t, e.pos);
  }

  updateEnemies(dt) {
    const t = this.t, live = t < this.end;
    if (live) for (const d of this.list) if (d.t <= t && !this.spawned.has(d.id)) {
      // Anything destroyed before it appeared here (we joined late) stays gone.
      if (t > d.t + d.life || L.find(this.w, d.id)?.[1] === 0) { this.spawned.add(d.id); this.credited.add(d.id); continue; }
      this.spawn(d);
    }
    let attackers = 0;
    for (const e of this.enemies) if (e.wind > 0 || e.burst > 0) attackers++;
    this.attackT -= dt;
    const prev = [0, 0, 0];
    for (const e of this.enemies) {
      if (e.gone) continue;
      prev[0] = e.pos[0]; prev[1] = e.pos[1]; prev[2] = e.pos[2];
      this.place(e, t);
      if (dt > 0) for (let i = 0; i < 3; i++) e.vel[i] += ((e.pos[i] - prev[i]) / dt - e.vel[i]) * damp(10, dt);
      e.bank += (clamp(e.vel[0] * 0.012, -1.2, 1.2) - e.bank) * damp(4, dt);
      e.flash = Math.max(0, e.flash - dt);
      const r = L.find(this.w, e.id);
      if (r) { e.hp = r[1]; e.max = r[2]; }
      if (e.dead) continue;
      if (r && r[1] <= 0) { this.kill(e, r); continue; }
      e.shield = L.shielded(this.w, e.def, t);
      const fl = L.flaring(e.def, t);
      if (fl && !e.flare) this.emit('flare', { e });
      e.flare = fl;
      const age = t - e.def.t;
      if (age > e.def.life || (e.anchor && e.pos[2] < -200)) { e.gone = true; continue; }
      if (!live) { if (!e.K.boss) { e.leaving = true; } e.wind = 0; e.burst = 0; if (age > 0 && t > this.end + 3) e.gone = true; continue; }

      const vis = this.inView(e);
      e.seen = vis ? e.seen + dt : 0;

      // head-on collision
      if (e.kind === 'striker' && prev[2] >= this.p.z && e.pos[2] < this.p.z && this.p.alive) {
        const d = Math.hypot(e.pos[0] - this.p.x, e.pos[1] - this.p.y);
        if (d < 9) { if (this.hurt(T.collisionDamage, 'Mid-air collision', e.pos)) this.damage(e, 100); }
        else if (d < 22) this.nearMiss(e.pos);
        this.emit('flyby', { e, d });
      }
      if ((e.kind === 'hunter' || e.kind === 'ace') && prev[2] < 0 && e.pos[2] >= 0) this.emit('flyby', { e, d: 30 });

      if (!e.def.calm && !e.shield) attackers = this.enemyAI(e, dt, attackers);
    }
    if (this.enemies.some(e => e.gone)) {
      this.enemies = this.enemies.filter(e => { if (e.gone) this.byId.delete(e.id); return !e.gone; });
    }
  }

  inView(e) {
    const z = e.pos[2] - this.p.z;
    return z > 80 && Math.abs(e.pos[0]) < z * 0.85 + 20 && Math.abs(e.pos[1]) < z * 0.5 + 20;
  }

  enemyAI(e, dt, attackers) {
    const A = ARMS[e.kind], p = this.p;
    if (e.burst > 0) {
      e.burstT -= dt;
      while (e.burstT <= 0 && e.burst > 0) { this.fireBolt(e); e.burst--; e.burstT += T.enemyGunGapSec; }
      return attackers;
    }
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) { e.wind = 0; this.launchAttack(e); }
      return attackers;
    }
    e.cool -= dt;
    if (e.cool > 0 || !p.alive || this.over) return attackers;
    if (e.seen < 0.5 || e.pos[2] > 1300 || e.pos[2] < 160) return attackers;
    const diff = this.stage + this.loop * 2;
    let tokens = T.maxAttackers + (diff >= 2 ? 1 : 0) + (diff >= 5 ? 1 : 0) + (e.K.boss ? 1 : 0);
    if (F.adaptive && p.armor <= T.lowArmor) tokens = Math.max(1, tokens - 1);
    if (F.attackTokens && (attackers >= tokens || this.attackT > 0)) return attackers;
    const incoming = this.threats.filter(m => m.kind === 'missile' && !m.mate && m.homing).length;
    const maxIn = T.maxIncoming + (diff >= 2 ? 1 : 0) + (diff >= 4 ? 1 : 0);
    const opts = [];
    if (A.gun && e.pos[2] < 1000) opts.push('gun');
    // From the fjord on, some raiders carry a missile too.
    if (e.kind === 'raider' && diff >= 2 && e.id % 4 === 0 && incoming < maxIn) opts.push('missile');
    if (A.missile && incoming < maxIn) opts.push('missile', 'missile');
    if (A.flak) opts.push('flak');
    if (!opts.length) { e.cool = 0.8; return attackers; }
    e.attack = opts[Math.floor(this.rand() * opts.length)];
    e.wind = e.windMax = T.telegraphSec;
    e.cool = (A.cool[0] + this.rand() * (A.cool[1] - A.cool[0])) * Math.max(0.6, 1 - diff * 0.06);
    this.attackT = T.attackGapSec * (diff ? Math.max(0.4, 1 - diff * 0.15) : 1.3) * (e.K.boss ? 0.8 : 1);
    this.emit('windup', { e, attack: e.attack });
    return attackers + 1;
  }

  launchAttack(e) {
    const A = ARMS[e.kind], p = this.p;
    if (!p.alive) return;
    e.fired++;
    if (e.attack === 'gun') {
      e.burst = T.enemyGunBurst + (e.K.heavy ? 3 : 0); e.burstT = 0; e.burstId = ++this.uid;
      let ox = (this.rand() - 0.5) * 2 * T.enemyAimErrM, oy = (this.rand() - 0.5) * 2 * T.enemyAimErrM;
      if (F.firstShotMisses && (this.shotsAtMe < 2 || (!e.K.heavy && e.fired === 1 && this.rand() < 0.5))) {
        ox = (p.x > 0 ? -1 : 1) * (7 + this.rand() * 3); oy = 2;
      }
      this.shotsAtMe++;
      e.mark = [p.x + ox + p.vx * 0.15, p.y + oy + p.vy * 0.15, p.z];
      this.emit('enemyGun', { e });
    } else if (e.attack === 'missile') {
      const n = A.missile || 1;
      for (let i = 0; i < n; i++) this.fireThreat(e.pos, null, i, n, e);
      this.emit('incoming', { e, n });
    } else if (e.attack === 'flak') {
      const n = A.flak;
      for (let i = 0; i < n; i++) {
        const a = this.rand() * 6.283, d = i === 0 ? 0 : 14 + this.rand() * 6;
        const x = clamp(p.x + p.vx * 0.4 + Math.cos(a) * d, -T.boxHalfWidthM, T.boxHalfWidthM);
        const y = clamp(p.y + Math.sin(a) * d * 0.6, -T.boxHalfHeightM, T.boxHalfHeightM);
        this.threats.push({ id: ++this.uid, kind: 'flak', pos: [x, y, 0], vel: [0, 0, 0], fuse: T.flakWarnSec + i * 0.25, max: T.flakWarnSec + i * 0.25, from: e.pos.slice(), src: e.K.name });
      }
      this.emit('flakWarn', { e });
    }
  }

  fireBolt(e) {
    const m = e.mark, o = e.pos;
    const sp = (this.rand() - 0.5) * 3;
    let dx = m[0] + sp - o[0], dy = m[1] + (this.rand() - 0.5) * 2 - o[1], dz = m[2] - o[2];
    const l = Math.hypot(dx, dy, dz) || 1, v = T.enemyGunSpeedMps;
    this.threats.push({ id: ++this.uid, kind: 'bolt', pos: o.slice(), vel: [dx / l * v, dy / l * v, dz / l * v], age: 0, burst: e.burstId, src: e.K.name });
  }

  fireThreat(from, mate, i = 0, n = 1, src = null) {
    const side = n > 1 ? (i / (n - 1)) * 2 - 1 : this.rand() < 0.5 ? -1 : 1;
    const m = {
      id: ++this.uid, kind: 'missile', pos: [from[0] + side * 4, from[1], from[2]],
      vel: [side * 40, 30, -T.enemyMissileSpeedMps * 0.4], cur: T.enemyMissileSpeedMps * 0.4,
      arc: [side * (30 + this.rand() * 30), 20 + this.rand() * 25], from: [from[0] + side * 4, from[1]],
      span: Math.max(50, from[2] - (mate ? mate.z : this.p.z)),
      age: -i * 0.25, homing: true, mate, src: src ? src.K.name : 'Missile', r: 12, hp: 10, locks: 0, inbound: 0, acq: 0, slip: 0,
      speed: T.enemyMissileSpeedMps * (1 + 0.05 * Math.min(5, this.stage + this.loop)),
    };
    if (mate) { m.speed = 120; m.isCover = true; m.K = { name: 'Missile', pts: 0 }; }
    this.threats.push(m);
    return m;
  }

  // ------------------------------------------------------------ weapons
  *targets() {
    for (const e of this.enemies) if (!e.dead && !e.gone && !e.shield && !e.leaving) yield e;
    for (const m of this.threats) if (m.isCover && !m.dead) yield m;
  }

  // Angle between the aim ray and a target, less the target's own size.
  offAim(e) {
    const p = this.p, dx = e.pos[0] - p.x, dy = e.pos[1] - p.y, dz = e.pos[2] - p.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const c = (dx * p.dir[0] + dy * p.dir[1] + dz * p.dir[2]) / d;
    return Math.max(0, Math.acos(clamp(c, -1, 1)) - Math.atan(e.r / d));
  }

  lockCap(e) {
    const left = e.hp - e.inbound * T.missileDamage;
    return clamp(Math.ceil(left / T.missileDamage), 0, e.K.boss ? 3 : e.K.heavy ? 3 : 1);
  }

  updateWeapons(dt, inp) {
    const p = this.p;
    if (!p.alive) return;
    const od = this.overdrive;
    const combat = this.phase === 'combat';

    // drop stale locks
    this.locks = this.locks.filter(l => {
      l.t += dt;
      const e = l.e;
      const ok = !e.dead && !e.gone && !e.shield && !e.leaving && e.pos[2] - p.z > 30 && l.t < T.lockKeepSec;
      if (!ok) e.locks = Math.max(0, e.locks - 1);
      return ok;
    });

    // acquire
    const maxLocks = od ? T.lockMaxOverdrive : Math.min(T.lockMax, p.missiles - p.salvo.length);
    const cone = (T.lockConeDeg + (od ? 8 : 0)) * DEG;
    const rate = (p.boosting ? T.boostLockMul : 1) * (od ? 4 : 1);
    let best = null, bestA = 1e9, snap = null, snapA = T.snapConeDeg * DEG;
    const gunCone = (this.opts.assist ? T.cannonAssistDeg : T.cannonConeDeg) * DEG;
    for (const e of this.targets()) {
      const z = e.pos[2] - p.z;
      if (z < 20) continue;
      const a = this.offAim(e);
      e.off = a;
      if (z < T.cannonRangeM && a < gunCone && a + z * 1e-5 < bestA) { bestA = a + z * 1e-5; best = e; }
      if (z < T.lockMinM || z > T.lockRangeM || !combat) continue;
      if (a < snapA && e.hp - e.inbound * T.missileDamage > 0) { snapA = a; snap = e; }
      const bonus = e.isCover ? 2 : 1;
      if (a < cone * bonus) {
        e.slip = 0;
        for (const l of this.locks) if (l.e === e) l.t = 0;
        if (this.locks.length < maxLocks && e.locks < this.lockCap(e)) {
          e.acq += dt * rate;
          const need = e.locks ? T.lockRepeatSec : T.lockAcquireSec;
          if (e.acq >= need) {
            e.acq = 0; e.locks++;
            this.locks.push({ e, t: 0, born: this.time });
            this.emit('lock', { e, n: this.locks.length });
          }
        }
      } else {
        e.slip += dt;
        if (!F.lockGrace || e.slip > T.lockGraceSec) e.acq = 0;
      }
    }
    p.target = best;

    // cannon
    if (inp.fireTap) p.gunHold = T.cannonTapSec;
    p.gunHold = Math.max(0, p.gunHold - dt);
    const auto = this.opts.autoFire && best && combat;
    p.firing = !this.over && (!!inp.fire || p.gunHold > 0 || !!auto);
    p.gunCool -= dt;
    if (p.firing) {
      while (p.gunCool <= 0) { p.gunCool += 1 / T.cannonRps; this.fireGun(best); }
    } else if (p.gunCool < 0) p.gunCool = 0;

    // missiles
    p.misCool = Math.max(0, p.misCool - dt);
    let press = !!inp.missile;
    if (this.opts.autoMissile && this.locks.length && (this.locks.length >= Math.min(3, maxLocks) || this.time - this.locks[0].born > 0.9)) press = true;
    if (press) {
      if (p.misCool > 0 && F.inputBuffer) p.misBuf = T.missileBufferSec;
      else if (p.misCool <= 0) this.launch(snap, !!inp.missile);
    } else if (p.misBuf > 0) {
      p.misBuf -= dt;
      if (p.misCool <= 0) { p.misBuf = 0; this.launch(snap, true); }
    }
    p.salvoT -= dt;
    while (p.salvo.length && p.salvoT <= 0) {
      const e = p.salvo.shift();
      p.salvoT = T.missileSalvoGapSec;
      if (!od) { if (p.missiles <= 0) { e.inbound--; p.salvo.forEach(o => o.inbound--); p.salvo = []; break; } p.missiles--; }
      this.stats.missiles++;
      const side = p.rail++ % 2 ? -1 : 1;
      this.spawnMissile([p.x + side * 4, p.y - 1, p.z + 2], e, null, side);
    }
  }

  launch(snap, manual) {
    const p = this.p;
    let list = this.locks.map(l => l.e);
    if (!list.length && snap) list = [snap];
    if (!this.overdrive && p.missiles - p.salvo.length <= 0) { if (manual) this.emit('refuse', { what: 'empty' }); return; }
    if (!list.length) { if (manual) this.emit('refuse', { what: 'nolock' }); return; }
    for (const l of this.locks) l.e.locks = 0;
    this.locks = [];
    for (const e of list) { e.inbound++; p.salvo.push(e); }
    p.misCool = T.missileCooldownSec;
    p.salvoT = Math.min(p.salvoT, 0);
    this.emit('salvo', { n: list.length, ids: list.filter(e => !e.isCover).map(e => e.id) });
  }

  fireGun(target) {
    const p = this.p;
    const side = (this.stats.shots++ % 2) ? 1 : -1;
    const o = [p.x + side * 1.5, p.y + 0.3, p.z + 6];
    let d;
    if (target) {
      const tt = dist3(o, target.pos) / T.cannonSpeedMps;
      d = [target.pos[0] + target.vel[0] * tt - o[0], target.pos[1] + target.vel[1] * tt - o[1], target.pos[2] + target.vel[2] * tt - o[2]];
    } else {
      const far = 600;
      d = [p.x + p.dir[0] * far - o[0], p.y + p.dir[1] * far - o[1], p.z + p.dir[2] * far - o[2]];
    }
    const l = Math.hypot(...d), v = T.cannonSpeedMps;
    this.shots.push({ pos: o, vel: [d[0] / l * v, d[1] / l * v, d[2] / l * v], life: T.cannonRangeM / v, target, mine: true });
  }

  spawnMissile(o, e, owner, side, cosmetic = false) {
    const k = this.rand();
    const m = {
      id: ++this.uid, pos: o.slice(), vel: [side * (25 + k * 45), (this.rand() - 0.4) * 60, 90],
      speed: 80, target: e, age: 0, owner, cosmetic, wob: this.rand() * 6.283, dead: false,
    };
    this.missiles.push(m);
    this.emit('launch', { m, mine: !owner });
    return m;
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.life -= dt;
      const a = s.pos, b = [a[0] + s.vel[0] * dt, a[1] + s.vel[1] * dt, a[2] + s.vel[2] * dt];
      const check = e => {
        if (e.dead || e.gone) return false;
        // closest approach on the segment
        const sx = b[0] - a[0], sy = b[1] - a[1], sz = b[2] - a[2];
        const u = clamp(((e.pos[0] - a[0]) * sx + (e.pos[1] - a[1]) * sy + (e.pos[2] - a[2]) * sz) / (sx * sx + sy * sy + sz * sz || 1), 0, 1);
        const d = Math.hypot(a[0] + sx * u - e.pos[0], a[1] + sy * u - e.pos[1], a[2] + sz * u - e.pos[2]);
        return d < e.r * 1.15;
      };
      let hitE = s.target && check(s.target) ? s.target : null;
      if (!hitE && s.mine) for (const e of this.targets()) if (Math.abs(e.pos[2] - b[2]) < 80 && check(e)) { hitE = e; break; }
      s.pos = b;
      if (hitE) {
        s.life = 0;
        if (s.mine) { this.stats.hits++; this.damage(hitE, T.cannonDamage); this.emit('hit', { e: hitE, pos: b }); }
        else if (s.owner) this.botDamage(s.owner, hitE, T.cannonDamage);
      }
    }
    this.shots = this.shots.filter(s => s.life > 0);
  }

  updateMissiles(dt) {
    for (const m of this.missiles) {
      m.age += dt;
      let e = m.target;
      if (e && (e.dead || e.gone || e.leaving)) {
        if (!m.owner) e.inbound = Math.max(0, e.inbound - 1);
        m.target = e = null;
        if (!m.owner) { // retarget
          let bd = 400;
          for (const o of this.targets()) {
            if (o.pos[2] < m.pos[2] || o.hp - o.inbound * T.missileDamage <= 0) continue;
            const d = dist3(o.pos, m.pos);
            if (d < bd) { bd = d; e = o; }
          }
          if (e) { m.target = e; e.inbound++; }
        }
      }
      if (e && e.flare && !m.decoyed && dist3(e.pos, m.pos) < 160) {
        if (!m.owner) { e.inbound = Math.max(0, e.inbound - 1); this.emit('decoyed', { e }); }
        m.decoyed = true; m.target = null;
        m.decoy = [e.pos[0] + (this.rand() - 0.5) * 120, e.pos[1] - 50, e.pos[2] - 30];
        e = null;
      }
      m.speed = Math.min(T.missileSpeedMps, m.speed + T.missileAccelMps2 * dt * (m.age > 0.12 ? 1 : 0.2));
      const goal = e ? e.pos : m.decoy;
      let dx, dy, dz;
      if (goal) {
        const d = dist3(goal, m.pos), lead = e ? d / (m.speed + 200) : 0;
        dx = goal[0] + (e ? e.vel[0] * lead : 0) - m.pos[0];
        dy = goal[1] + (e ? e.vel[1] * lead : 0) - m.pos[1];
        dz = goal[2] + (e ? e.vel[2] * lead : 0) - m.pos[2];
        // corkscrew that settles as it closes
        const w = Math.min(1, d / 300) * 0.35;
        const l = Math.hypot(dx, dy, dz) || 1;
        dx = dx / l + Math.cos(m.age * 9 + m.wob) * w; dy = dy / l + Math.sin(m.age * 9 + m.wob) * w; dz /= l;
        const turn = m.age < 0.15 ? 1.5 : T.missileTurn * (1 + 2 * clamp(1 - d / 200, 0, 1)) + m.age * 3;
        this.steer(m, dx, dy, dz, turn, dt);
        const stepLen = m.speed * dt;
        if (d < Math.max(stepLen * 1.2, e ? e.r : 6)) {
          m.dead = true;
          if (e) {
            if (!m.owner) { e.inbound = Math.max(0, e.inbound - 1); this.damage(e, T.missileDamage); }
            else if (!m.cosmetic) this.botDamage(m.owner, e, T.missileDamage);
            this.emit('impact', { e, pos: m.pos.slice(), mine: !m.owner });
          } else this.emit('pop', { pos: m.pos.slice() });
          continue;
        }
      } else this.steer(m, m.vel[0] * 0.2, m.vel[1] * 0.2, 100, 2, dt);
      m.pos[0] += m.vel[0] * dt; m.pos[1] += m.vel[1] * dt; m.pos[2] += m.vel[2] * dt;
      if (m.age > T.missileLifeSec || (!goal && m.age > 1.5)) {
        m.dead = true;
        if (e && !m.owner) e.inbound = Math.max(0, e.inbound - 1);
        this.emit('pop', { pos: m.pos.slice() });
      }
    }
    this.missiles = this.missiles.filter(m => !m.dead);
  }

  steer(m, dx, dy, dz, turn, dt) {
    const l = Math.hypot(dx, dy, dz) || 1, v = Math.hypot(m.vel[0], m.vel[1], m.vel[2]) || 1;
    const k = damp(turn, dt);
    let x = m.vel[0] / v + (dx / l - m.vel[0] / v) * k, y = m.vel[1] / v + (dy / l - m.vel[1] / v) * k, z = m.vel[2] / v + (dz / l - m.vel[2] / v) * k;
    const n = (Math.hypot(x, y, z) || 1) / m.speed;
    m.vel[0] = x / n; m.vel[1] = y / n; m.vel[2] = z / n;
  }

  damage(e, dmg) {
    if (e.dead) return;
    if (e.isCover) {
      e.hp -= dmg;
      if (e.hp <= 0) {
        e.dead = true;
        this.emit('pop', { pos: e.pos.slice(), big: true });
        if (e.mate && this.mates.has(e.mate.seat)) this.submit([OP.SAVE, 0, e.mate.c]);
      }
      return;
    }
    e.flash = T.hitFlashSec;
    e.touched = true;
    this.submit([OP.HIT, e.id, clamp(Math.round(dmg), 1, R.maxHit)]);
    this.check(e);
  }
  botDamage(mate, e, dmg) {
    if (e.dead || e.isCover || !mate.bot) return;
    e.flash = Math.max(e.flash, T.hitFlashSec * 0.5);
    this.submit([OP.BOTHIT, e.id, (mate.c << 9) | clamp(Math.round(dmg), 1, R.maxHit)]);
    this.check(e);
  }
  check(e) {
    const r = L.find(this.w, e.id);
    if (!r) return;
    e.hp = r[1]; e.max = r[2];
    if (r[1] <= 0 && !e.dead) this.kill(e, r);
  }

  kill(e, r) {
    e.dead = true; e.gone = true; e.wind = 0; e.burst = 0;
    const me = this.me, mine = !!me && r[6] === me.c + 1;
    let pts = 0;
    if (!this.credited.has(e.id) && me) {
      this.credited.add(e.id);
      if (mine) {
        this.chain++; this.chainT = T.chainWindowSec;
        this.stats.bestChain = Math.max(this.stats.bestChain, this.chain);
        this.stats.kills++; this.stageKills++;
        pts = this.addScore(e.K.pts, true);
        this.p.boost = Math.min(1, this.p.boost + T.boostPerKill * (e.K.heavy ? 4 : 1));
        this.multi = this.time - this.multiT < T.multiKillWindowSec ? this.multi + 1 : 1;
        this.multiT = this.time;
        if (this.multi >= 3) {
          const bonus = this.addScore(T.multiKillPoints * this.multi, true);
          this.emit('multi', { n: this.multi, pts: bonus });
        }
        if (e.K.heavy) { this.hitStop(1.5); if (e.kind === 'ace' || e.kind === 'core') this.slowMo(e.kind === 'core' ? 2.5 : 1); }
      } else if (r[3] & (1 << me.c)) {
        this.stats.assists++;
        this.chainT = Math.max(this.chainT, T.chainWindowSec * 0.6);
        pts = this.addScore(e.K.pts * T.assistFrac, true);
        this.emit('assist', { e, pts });
      }
    }
    if (e.kind === 'core') { this.slowMo(2.5); for (const m of this.threats) m.dead = true; }
    const by = [...this.mates.values()].find(m => m.c === r[6] - 1);
    this.emit('kill', { e, mine, pts, by: by || null, pos: e.pos.slice() });
    // supplies
    if (!this.over && e.kind !== 'core' && e.pos[2] > 80) {
      const low = this.p.missiles < 16 || this.p.armor < 50;
      const chance = T.pickupChance * (low && F.adaptive ? 2.5 : 1);
      if ((e.K.heavy && (mine || e.K.boss)) || (mine && this.rand() < chance)) this.drop(e.pos);
    }
  }

  drop(pos, kind) {
    const p = this.p;
    kind ||= p.armor < 60 && (p.missiles > 20 || this.rand() < 0.6) ? 'repair' : this.rand() < 0.2 && p.boost < 0.5 ? 'fuel' : 'ammo';
    this.pickups.push({ id: ++this.uid, kind, pos: pos.slice(), age: 0, tx: clamp(pos[0] / 4, -18, 18), ty: clamp(pos[1] / 4, -8, 8) });
  }

  // ------------------------------------------------------------ threats
  nearMiss(pos) {
    if (this.time - (this.lastNear || -9) < 0.8) return;
    this.lastNear = this.time;
    const pts = this.addScore(T.nearMissPoints, true);
    this.emit('near', { pts, pos: pos.slice() });
  }

  updateThreats(dt) {
    const p = this.p;
    for (const m of this.threats) {
      if (m.dead) continue;
      if (m.kind === 'flak') {
        m.fuse -= dt; m.pos[2] = p.z;
        if (m.fuse <= 0) {
          m.dead = true;
          this.emit('flak', { pos: m.pos.slice() });
          const d = Math.hypot(m.pos[0] - p.x, m.pos[1] - p.y);
          if (d < T.flakRadiusM) this.hurt(T.flakDamage, `Flak from ${m.src}`, m.pos);
        }
        continue;
      }
      m.age += dt;
      if (m.age < 0) continue;
      const z0 = m.pos[2];
      if (m.kind === 'missile') {
        const tgt = m.mate ? [m.mate.x, m.mate.y, m.mate.z] : m.homing ? [p.x, p.y, p.z] : m.decoy;
        const d = tgt ? dist3(tgt, m.pos) : 1e9;
        if (m.homing && !m.mate && d < T.enemyMissileCommitM) m.committed = true;
        m.cur = Math.min(m.speed, m.cur + 260 * dt);
        if (tgt && !m.committed && dt > 0) {
          // The seeker chases its mark at a limited lateral speed; the body
          // flies a curve from the launch point onto that mark.
          if (!m.mark) m.mark = [tgt[0], tgt[1]];
          const lim = (m.mate || !m.homing ? 500 : T.enemyMissileLatMps) * dt;
          const ex = tgt[0] - m.mark[0], ey = tgt[1] - m.mark[1], el = Math.hypot(ex, ey);
          const f = el > lim ? lim / el : 1;
          m.mark[0] += ex * f; m.mark[1] += ey * f;
          const nz = m.pos[2] - m.cur * dt;
          const u = clamp(1 - (nz - tgt[2]) / m.span, 0, 1);
          const w = u * u * (3 - 2 * u) * 0.6 + u * 0.4, bow = Math.sin(u * Math.PI) * (1 - u * 0.5);
          const gx = m.from[0] + (m.mark[0] - m.from[0]) * w + m.arc[0] * bow;
          const gy = m.from[1] + (m.mark[1] - m.from[1]) * w + m.arc[1] * bow;
          m.vel[0] = (gx - m.pos[0]) / dt; m.vel[1] = (gy - m.pos[1]) / dt; m.vel[2] = -m.cur;
        }
        if (m.mate) {
          if (!this.mates.has(m.mate.seat) || m.mate.down) { m.dead = true; continue; }
          if (d < 10) { m.dead = true; this.emit('pop', { pos: m.pos.slice(), big: true }); this.mateHit(m.mate); continue; }
        } else if (m.homing && d < T.hurtRadiusM + 2.5) {
          m.dead = true;
          this.emit('pop', { pos: m.pos.slice(), big: true });
          this.hurt(T.missileHitDamage, `Missile from ${m.src}`, m.pos);
          continue;
        } else if (!m.homing && m.decoy && d < 12) { m.dead = true; this.emit('pop', { pos: m.pos.slice() }); continue; }
        if (m.age > T.enemyMissileLifeSec + (m.mate ? 4 : 0)) { m.dead = true; this.emit('pop', { pos: m.pos.slice() }); continue; }
      }
      m.pos[0] += m.vel[0] * dt; m.pos[1] += m.vel[1] * dt; m.pos[2] += m.vel[2] * dt;
      if (!m.mate && z0 >= p.z && m.pos[2] < p.z) {
        const u = (z0 - p.z) / Math.max(1e-6, z0 - m.pos[2]);
        const ix = m.pos[0] - m.vel[0] * dt * (1 - u), iy = m.pos[1] - m.vel[1] * dt * (1 - u);
        const d = Math.hypot(ix - p.x, iy - p.y);
        if (m.kind === 'bolt') {
          if (d < T.hurtRadiusM) { if (this.hurt(T.gunDamage, `Cannon fire from ${m.src}`, m.pos)) m.dead = true; }
          else if (d < T.nearMissM && p.alive && !m.counted) {
            for (const o of this.threats) if (o.burst === m.burst) o.counted = true;
            this.nearMiss(m.pos);
          }
        } else if (m.homing) {
          m.homing = false;
          if (d < T.hurtRadiusM + 3) { m.dead = true; this.emit('pop', { pos: m.pos.slice(), big: true }); this.hurt(T.missileHitDamage, `Missile from ${m.src}`, m.pos); }
          else if (p.alive) this.dodged(m, d < 15);
        }
      }
      if (m.pos[2] < p.z - 150 || (m.kind === 'bolt' && m.age > 4)) m.dead = true;
    }
    this.threats = this.threats.filter(m => !m.dead);
  }

  get threatened() { return this.threats.some(m => m.kind === 'missile' && !m.mate && m.homing); }

  // ------------------------------------------------------------ pickups
  updatePickups(dt) {
    const p = this.p;
    for (const k of this.pickups) {
      k.age += dt;
      const dz = k.pos[2] - p.z;
      const sp = Math.max(T.pickupSpeedMps, dz * 0.9);
      k.pos[2] -= sp * dt;
      const d = Math.hypot(k.pos[0] - p.x, k.pos[1] - p.y);
      const magnet = p.alive && dz < 160 && (d < T.pickupMagnetM || k.pulled);
      if (magnet) k.pulled = true;
      const tx = magnet ? p.x : k.tx, ty = magnet ? p.y : k.ty;
      const f = damp(magnet ? 7 : 1.5, dt);
      k.pos[0] += (tx - k.pos[0]) * f; k.pos[1] += (ty - k.pos[1]) * f;
      if (p.alive && Math.abs(k.pos[2] - p.z) < 14 && d < T.pickupRadiusM + (magnet ? 6 : 0)) {
        k.dead = true;
        if (k.kind === 'repair') p.armor = Math.min(T.armorMax, p.armor + T.repairAmount);
        else if (k.kind === 'fuel') p.boost = 1;
        else p.missiles = Math.min(T.missileMax, p.missiles + T.resupplyMissiles);
        this.emit('pickup', { kind: k.kind });
      } else if (k.pos[2] < p.z - 60) k.dead = true;
    }
    this.pickups = this.pickups.filter(k => !k.dead);
  }

  // ------------------------------------------------------------ wingmen
  // Live peers are written in by the network layer.
  setPeer(seat, name, pose) {
    let m = this.mates.get(seat);
    if (!m) { m = this.newMate(seat, name, false); Object.assign(m, pose); this.emit('join', { m }); }
    Object.assign(m, pose);
    return m;
  }
  dropPeer(seat) {
    const m = this.mates.get(seat);
    if (m) { this.mates.delete(seat); if (!m.bot) this.emit('leave', { m }); }
  }
  newMate(seat, name, bot) {
    const i = this.mates.size;
    const m = { seat, name, bot, c: 0, x: i ? 45 : -45, y: 10, z: 80, vx: 0, vy: 0, roll: 0, spin: 0, rollT: -1, fire: false, boost: false, down: false, threat: false, score: 0, target: null, cool: 1 + i, mis: 3 + i * 2, gun: 0, home: i, wander: this.rand() * 10, cover: 0 };
    this.mates.set(seat, m);
    return m;
  }
  mateHit(m) {
    if (m.bot) { m.evade = 1; this.emit('mateHit', { m }); }
  }

  // A wingman under fire: give this pilot something to intercept.
  callCover(m) {
    if (this.threats.some(t => t.mate === m) || this.phase !== 'combat' || !this.p.alive || this.over) return;
    const src = this.enemies.find(e => !e.dead && e.pos[2] > 300 && e.pos[2] < 900 && !e.shield);
    const from = src ? src.pos.slice() : [m.x * 2, m.y + 40, 600];
    from[2] = clamp(from[2], 450, 650);
    this.fireThreat(from, m, 0, 1, src);
    this.emit('cover', { m });
  }

  updateMates(dt) {
    // bots mirror the ledger roster
    for (const q of this.w.p) {
      if (q.s < 0 && !this.mates.has(q.s)) this.newMate(q.s, BOT_NAMES[-q.s - 1], true).home = -q.s - 1;
    }
    for (const m of [...this.mates.values()]) {
      const q = this.w.p.find(o => o.s === m.seat);
      if (!q) { if (m.bot) this.mates.delete(m.seat); continue; }
      m.c = q.c; m.kills = q.k;
      if (m.bot) this.botStep(m, dt);
      else {
        m.cover -= dt;
        if (m.threat && !m.wasThreat && m.cover <= 0) { this.callCover(m); m.cover = 6; }
        m.wasThreat = m.threat;
      }
    }
    const p = this.p;
    // periodic cover call for bots
    if (this.phase === 'combat' && this.t > 12) {
      this.coverT -= dt;
      if (this.coverT <= 0) {
        this.coverT = T.coverEverySec * (0.8 + this.rand() * 0.5);
        const bots = [...this.mates.values()].filter(m => m.bot);
        if (bots.length && this.enemies.some(e => !e.dead && !e.def.calm && e.pos[2] > 250)) this.callCover(bots[Math.floor(this.rand() * bots.length)]);
      }
    }
    // formation link
    let linked = false;
    if (p.alive && !this.over && this.phase === 'combat') for (const m of this.mates.values()) {
      if (!m.down && Math.hypot(m.x - p.x, m.y - p.y) < T.linkRangeM) { linked = true; break; }
    }
    if (linked && !p.linked && this.time - (this.lastLink || -99) > 8) { this.lastLink = this.time; this.emit('linked'); }
    p.linked = linked;
    if (linked) {
      p.boost = Math.min(1, p.boost + dt * 0.04);
      p.linkT -= dt;
      if (p.linkT <= 0) { p.linkT = 0.5; this.submit([OP.LINK, 0, 0]); }
    }
  }

  botStep(m, dt) {
    const p = this.p, side = m.home ? 1 : -1;
    m.wander += dt;
    // Hold a loose echelon; every so often tuck in beside the player.
    const tuck = ((m.wander + m.home * 13) % 30) > 23;
    let tx = tuck ? p.x + side * 20 : side * 48 + Math.sin(m.wander * 0.4 + m.home * 2) * 14;
    let ty = tuck ? p.y + 4 : 10 + m.home * 6 + Math.sin(m.wander * 0.6 + m.home) * 7;
    let tz = tuck ? p.z + 45 : 80 + m.home * 30 + Math.sin(m.wander * 0.3) * 15;
    if (tuck && Math.abs(tx) > 40) tx = p.x - side * 22;
    const k = damp(1.6, dt);
    const nx = m.x + clamp((tx - m.x) * k, -T.botSpeedMps * dt, T.botSpeedMps * dt);
    const ny = m.y + clamp((ty - m.y) * k, -20 * dt, 20 * dt);
    if (dt > 0) { m.vx += ((nx - m.x) / dt - m.vx) * damp(5, dt); m.vy = (ny - m.y) / dt; }
    m.x = nx; m.y = ny; m.z += (tz - m.z) * damp(0.8, dt);
    m.roll = clamp(m.vx * 0.035, -1.1, 1.1);
    m.boost = p.boosting && tuck;
    if (m.evade && m.rollT < 0) { m.rollT = 0; m.evade = 0; }
    if (m.rollT >= 0) { m.rollT += dt; m.spin = side * Math.PI * 2 * Math.min(1, m.rollT / 0.7); if (m.rollT > 0.7) { m.rollT = -1; m.spin = 0; } }

    // Bots occasionally save the player.
    for (const t of this.threats) if (t.kind === 'missile' && !t.mate && t.homing && !t.rolled && t.age > 1) {
      t.rolled = true;
      if (this.rand() < (p.armor < 50 ? 0.3 : 0.1) && this.time - (this.lastBotSave || -99) > 20) {
        this.lastBotSave = this.time;
        const me = this.me;
        if (me) { t.dead = true; this.emit('pop', { pos: t.pos.slice(), big: true }); this.submit([OP.BOTSAVE, m.c, me.c]); }
      }
    }

    m.cool -= dt; m.mis -= dt;
    let e = m.target;
    if (e && (e.dead || e.gone || e.shield || e.leaving || e.pos[2] < m.z + 60)) e = m.target = null;
    if (this.phase !== 'combat' || this.over && !this.victory) { m.fire = false; return; }
    if (!e && m.cool <= 0) {
      m.cool = 0.8 + this.rand() * 1.2;
      const cands = this.enemies.filter(o => !o.dead && !o.shield && !o.def.calm && o.pos[2] > m.z + 120 && o.pos[2] < 700 && this.t - o.def.t > Math.min(4, o.def.life * 0.45));
      // Prefer something the player isn't working on, but join in on heavies.
      cands.sort((a, b) => (b.K.heavy ? 1 : 0) - (a.K.heavy ? 1 : 0) || (a === p.target) - (b === p.target) || Math.abs(a.pos[0] - m.x) - Math.abs(b.pos[0] - m.x));
      e = m.target = cands[0] || null;
      m.engage = 0.8 + this.rand() * 0.8;
    }
    m.fire = false;
    if (!e) return;
    m.engage -= dt;
    if (m.engage < 0) { m.target = null; m.cool = 1.5 + this.rand() * 2; return; }
    m.fire = true;
    m.gun -= dt;
    if (m.gun <= 0) {
      m.gun = T.cannonDamage / T.botDps;
      const o = [m.x, m.y, m.z + 8];
      const d = dist3(o, e.pos), v = T.cannonSpeedMps, tt = d / v;
      const dir = [e.pos[0] + e.vel[0] * tt - o[0], e.pos[1] + e.vel[1] * tt - o[1], e.pos[2] + e.vel[2] * tt - o[2]];
      const l = Math.hypot(...dir);
      this.shots.push({ pos: o, vel: dir.map(c => (c / l) * v), life: 1, target: e, mine: false, owner: m });
    }
    if (m.mis <= 0) {
      m.mis = T.botMissileEverySec * (0.7 + this.rand() * 0.8);
      this.spawnMissile([m.x + side * 3, m.y - 1, m.z], e, m, side);
    }
  }

  // Cosmetic fire from a live wingman.
  peerSalvo(m, ids) {
    ids.forEach((id, i) => { const e = this.byId.get(id); if (e && !e.dead) this.spawnMissile([m.x, m.y - 1, m.z], e, m, i % 2 ? -1 : 1, true); });
  }
  peerFire(m, dt) {
    m.gun -= dt;
    if (!m.fire || m.down || m.gun > 0) return;
    m.gun = 0.09;
    const e = this.byId.get(m.g - 1), o = [m.x, m.y, m.z + 8];
    const d = e ? [e.pos[0] - o[0], e.pos[1] - o[1], e.pos[2] - o[2]] : [m.x * 3, m.y * 3, 400];
    const l = Math.hypot(...d);
    this.shots.push({ pos: o, vel: d.map(c => (c / l) * T.cannonSpeedMps), life: 0.6, target: e || null, mine: false, owner: null });
  }

  // ------------------------------------------------------------ confirmed credit
  reconcile() {
    const me = this.auth.p.find(q => q.s === this.seat);
    if (!me) return;
    const c = this.credit;
    if (c) {
      if (me.x > c.x) {
        const n = me.x - c.x; this.stats.crossfires += n;
        this.emit('crossfire', { pts: this.addScore(T.crossfirePoints * n, true) });
      }
      if (me.v > c.v) { this.stats.saves += me.v - c.v; this.emit('saved', { pts: this.addScore(T.savePoints, true) }); }
      if (me.r > c.r) {
        const by = this.auth.p.find(q => q !== me && q.v > (c.all[q.s] ?? q.v));
        for (const t of this.threats) if (t.kind === 'missile' && !t.mate && t.homing) { t.dead = true; this.emit('pop', { pos: t.pos.slice(), big: true }); }
        if (this.p.alive) this.p.armor = Math.min(T.armorMax, this.p.armor + T.rescueRepair);
        this.emit('rescued', { m: by ? this.mates.get(by.s) : null });
      }
    }
    if (!c || c.x !== me.x || c.v !== me.v || c.r !== me.r || c.n !== this.auth.p.length || this.auth.p.some(q => c.all[q.s] !== q.v)) {
      this.credit = { x: me.x, v: me.v, r: me.r, n: this.auth.p.length, all: Object.fromEntries(this.auth.p.map(q => [q.s, q.v])) };
    }
  }

  // ------------------------------------------------------------ flow
  updateFlow(dt) {
    for (const m of this.mates.values()) if (!m.bot) this.peerFire(m, dt);
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) { this.chain = 0; this.chainT = 0; } }
    const od = this.overdrive;
    if (od !== this.odSeen) { this.odSeen = od; this.emit(od ? 'overdrive' : 'overdriveEnd'); }
    const t = this.t, fin = L.isFinal(this.w.n);
    if (this.w.won && !this.wonSeen) {
      this.wonSeen = true;
      if (!fin) this.emit('objective', { pts: this.addScore(T.objectivePoints) });
    }
    if (fin) {
      if (!this.bossSeen && t >= R.bossAtMs / 1000 - 1 && t < this.end) { this.bossSeen = true; this.emit('boss'); }
      if (!this.coreSeen && this.w.boss >= L.BOSS_PARTS.length) { this.coreSeen = true; this.emit('core'); }
    }
    if (!this.cleared && t >= this.end) {
      this.cleared = true;
      for (const m of this.threats) m.dead = true;
      this.locks.forEach(l => (l.e.locks = 0)); this.locks = [];
      const p = this.p;
      const lines = [];
      if (!this.over) {
        if (!fin || this.w.won) {
          this.stats.stages++;
          lines.push([fin ? 'Fortress destroyed' : 'Stage clear', this.addScore(T.clearPoints * (this.stage + 1))]);
          if (!this.stageHits && !this.joinedLate) lines.push(['Untouched', this.addScore(T.noHitPoints)]);
          if (this.w.won && !fin) lines.push(['Squadron objective', T.objectivePoints]);
        }
        p.missiles = Math.min(T.missileMax, p.missiles + T.stageResupply);
        p.armor = Math.min(T.armorMax, p.armor + T.stageRepair);
        p.boost = 1;
      }
      this.emit('clear', { lines, won: !!this.w.won, final: fin, down: this.w.down, total: this.list.total });
    }
    if (fin && this.cleared && !this.satOut && !this.over && !this.endless && t > this.end + 6 && this.p.alive) {
      if (this.w.won) this.finish(true);
      else if (!this.shared || this.humans <= 1) this.finish(false);
    }
  }

  // Keep flying after a victory.
  resumeEndless() { this.over = false; this.victory = false; this.endless = true; }

  bossHealth() {
    if (!L.isFinal(this.w.n)) return null;
    let hp = 0, max = 0;
    for (const d of this.list) if (KINDS[d.kind].boss) {
      const r = L.find(this.w, d.id), m = r ? r[2] : L.maxHp(this.w, d);
      max += m; hp += r ? r[1] : m;
    }
    return { frac: hp / max, parts: this.w.boss, exposed: this.w.boss >= L.BOSS_PARTS.length };
  }
}
