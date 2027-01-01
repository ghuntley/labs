// The shared colony: forage, feasts, hazards and the migration clock.
// The browser runs this offline; the hub runs the same code for live colonies.
import { T, F, clamp, rng, wrap } from './tuning.js';
import { HABITATS, habitat, collide, groundAt, covered, HALF } from './layout.js';

export const PHASES = ['forage', 'migrate', 'molt', 'won'];
export const HSTATE = ['patrol', 'notice', 'chase', 'wind', 'lunge', 'rest', 'flee'];
export const EVENTS = ['take', 'bank', 'grab', 'drop', 'deliver', 'slam', 'impact', 'notice', 'wind', 'lunge', 'hiss',
  'revive', 'frenzy', 'clear', 'overrun', 'late', 'exit', 'stage', 'won', 'spawnFeast', 'lost'];
const EV = Object.fromEntries(EVENTS.map((e, i) => [e, i]));

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Colony {
  constructor({ seed = 1, stage = 0, live = false, goalMul = 1, calm = false, quick = false } = {}) {
    this.seed = seed >>> 0;
    this.rand = rng(this.seed ^ 0x9e3779b9);
    this.live = live;
    this.goalMul = goalMul;
    this.calm = calm;
    this.quick = quick;
    this.time = 0;
    this.members = new Map();
    this.events = [];
    this.evSeq = 0;
    this.slamSeq = 0;
    this.total = 0;
    this.cleared = 0;
    this.enter(stage);
  }

  emit(type, x, z, by = 0, v = 0) {
    this.events.push({ n: ++this.evSeq, type, x, z, by, v });
    if (this.events.length > 40) this.events.shift();
  }

  humans() { let n = 0; for (const m of this.members.values()) if (!m.bot) n++; return n; }
  goalFor(stage) {
    const extra = Math.max(0, this.humans() - 1);
    return Math.max(4, Math.round(T.goalBase[stage] * (1 + extra * T.goalPerExtraSeat) * this.goalMul));
  }

  add(id, { coat = 0, bot = false } = {}) {
    let m = this.members.get(id);
    if (m) return m;
    m = { id, coat, bot, x: this.L.nest.x, y: 0, z: this.L.nest.z, yaw: Math.PI, carry: 0, cap: T.carryCap, score: 0, banked: 0,
      haul: -1, down: false, hidden: false, out: false, strong: false, reviveT: 0, ready: false, exited: false, shieldT: 0, placed: false };
    this.members.set(id, m);
    if (!bot && this.phase === 'forage') this.goal = Math.max(this.goal, this.goalFor(this.stage));
    return m;
  }
  remove(id) {
    const m = this.members.get(id);
    if (!m) return;
    this.release(m);
    this.members.delete(id);
    for (const h of this.hunters) if (h.target === id) this.setH(h, 'patrol');
  }

  enter(stage) {
    this.stage = clamp(stage, 0, HABITATS.length - 1);
    const L = (this.L = habitat(this.stage));
    this.phase = 'forage';
    this.t = 0; // seconds in this stage; drives deterministic sweeps
    this.phaseT = 0;
    this.stock = 0;
    this.goal = this.goalFor(this.stage);
    this.late = false;
    this.success = false;
    this.heat = 0; this.frenzy = 0;
    this.slams = [];
    this.slamT = this.quick ? 4 : T.firstSlamDelaySec * (this.stage ? 0.6 : 1);
    this.firstSlam = true;
    // Crumb slots: each points at a spot; `wait` > 0 while regrowing.
    const order = L.spots.map((_, i) => i);
    const head = order.slice(0, L.trail), rest = order.slice(L.trail);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    this.deck = head.concat(rest);
    this.deckAt = 0;
    this.crumbs = [];
    const n = Math.min(T.activeCrumbs + Math.max(0, this.humans() - 1) * 4, L.spots.length - 8);
    for (let i = 0; i < n; i++) this.crumbs.push({ spot: this.deck[this.deckAt++], wait: 0 });
    this.feasts = L.feasts.map((f, i) => ({ i, x: f.x, y: f.y, z: f.z, on: i < 3, wait: i < 3 ? 0 : T.feastRespawnSec, haulers: [] }));
    const count = this.calm ? 0 : L.hunters + (this.humans() > 3 ? 1 : 0);
    this.hunters = [];
    for (let i = 0; i < count; i++) {
      const w = (i * 2 + 1) % L.patrol.length, p = L.patrol[w];
      this.hunters.push({ i, x: p.x, z: p.z, y: L.base(p.x, p.z), yaw: 0, state: 'patrol', st: 0, target: 0, wp: w, lost: 0, lx: 0, lz: 0, cool: 6 + i * 5 });
    }
    for (const m of this.members.values()) Object.assign(m, { carry: 0, haul: -1, ready: false, exited: false, reviveT: 0, placed: false, x: L.nest.x, y: 0, z: L.nest.z });
    this.emit('stage', L.nest.x, L.nest.z, 0, this.stage);
  }

  setPhase(p) { this.phase = p; this.phaseT = 0; }

  // ---------------------------------------------------------------- actions
  pose(id, x, y, z, yaw, flags = {}) {
    const m = this.members.get(id);
    if (!m) return;
    m.x = x; m.y = y; m.z = z; m.yaw = yaw; m.placed = true;
    let down = !!flags.down;
    // A revived roach may report "down" for a moment until its client hears.
    if (m.grace > this.time) { if (!down) m.grace = 0; down = false; }
    if (down && !m.down) {
      this.release(m);
      const lost = Math.ceil(m.carry / 2);
      if (lost) { m.carry -= lost; this.emit('lost', x, z, id, lost); }
      m.reviveT = 0;
    }
    m.down = down;
    m.out = !!flags.out;
    m.strong = !!flags.strong;
    m.cap = flags.strong ? T.carryCap + 8 : T.carryCap;
    m.royal = !!flags.royal;
    m.hidden = covered(this.L, x, y, z);
    if (m.out) this.release(m);
  }

  active(m) { return m && !m.down && !m.out && m.placed; }

  take(id, slot, slack = 0) {
    const m = this.members.get(id), c = this.crumbs[slot];
    if (!this.active(m) || !c || c.wait > 0 || this.phase === 'molt' || this.phase === 'won') return 0;
    const s = this.L.spots[c.spot];
    if (dist(m, s) > T.magnetRadiusCm * 2.6 + slack || Math.abs(m.y - s.y) > 8 + slack) return 0;
    if (m.carry >= m.cap) return 0;
    const v = Math.min(s.v, m.cap - m.carry);
    m.carry += v;
    m.score += T.ptsCrumb * v;
    c.wait = T.crumbRespawnSec * (0.7 + this.rand() * 0.6);
    return v;
  }

  bank(id, slack = 0) {
    const m = this.members.get(id);
    if (!this.active(m) || !m.carry || dist(m, this.L.nest) > T.nestRadiusCm + 2 + slack) return 0;
    const v = m.carry;
    m.carry = 0;
    m.score += v * T.ptsBank * (this.frenzy > 0 ? 2 : 1);
    this.feed(m, v);
    this.emit('bank', m.x, m.z, id, v);
    return v;
  }

  feed(m, v) {
    m.banked += v;
    this.total += v;
    if (this.phase !== 'forage') return;
    this.stock += v;
    if (this.frenzy <= 0) {
      this.heat += v;
      if (this.heat >= T.frenzyGoal * (this.quick ? 0.3 : 1) && this.stock < this.goal) {
        this.heat = 0; this.frenzy = T.frenzySec;
        for (const h of this.hunters) this.setH(h, 'flee');
        this.emit('frenzy', this.L.nest.x, this.L.nest.z, m.id);
      }
    }
    if (this.stock >= this.goal) {
      this.success = true; this.cleared++;
      const bonus = T.ptsClear + Math.round(Math.max(0, T.quietSec - this.t)) * T.ptsPerSecLeft;
      for (const o of this.members.values()) { o.score += bonus; this.release(o); }
      this.slams = [];
      for (const h of this.hunters) this.setH(h, 'flee');
      this.setPhase('migrate');
      this.emit('clear', this.L.exit.x, this.L.exit.z, m.id, bonus);
    }
  }

  grab(id, i, slack = 0) {
    const m = this.members.get(id), f = this.feasts[i];
    if (!this.active(m) || !f || !f.on || m.haul >= 0 || this.phase !== 'forage') return false;
    if (dist(m, f) > T.actRadiusCm + T.feastRadiusCm + slack || Math.abs(m.y - f.y) > 6 + slack || f.haulers.length >= 4) return false;
    f.haulers.push(id); m.haul = i;
    this.emit('grab', f.x, f.z, id, i);
    return true;
  }
  release(m) {
    if (!m || m.haul < 0) return;
    const f = this.feasts[m.haul];
    if (f) f.haulers = f.haulers.filter(h => h !== m.id);
    m.haul = -1;
  }
  drop(id) {
    const m = this.members.get(id);
    if (m && m.haul >= 0) { this.emit('drop', m.x, m.z, id, m.haul); this.release(m); }
  }

  hiss(id, strong = false) {
    const m = this.members.get(id);
    if (!this.active(m)) return;
    const r = T.hissRadiusCm * (strong ? 1.5 : 1);
    for (const h of this.hunters) {
      if (dist(h, m) < r + 8 && h.state !== 'lunge') { this.setH(h, 'flee'); h.st = strong ? -2.5 : 0; h.fx = m.x; h.fz = m.z; }
    }
    if (strong) for (const o of this.members.values()) if (dist(o, m) < r) o.shieldT = 3;
    this.emit('hiss', m.x, m.z, id, strong ? 1 : 0);
  }

  leaveBy(id, slack = 0) {
    const m = this.members.get(id);
    if (!m || this.phase !== 'migrate' || m.exited || dist(m, this.L.exit) > T.exitRadiusCm + slack) return false;
    m.exited = true; m.score += T.ptsExit;
    this.emit('exit', m.x, m.z, id);
    return true;
  }
  ready(id) { const m = this.members.get(id); if (m) m.ready = true; }
  award(id, pts) { const m = this.members.get(id); if (m) m.score = Math.min(T.maxScore, m.score + pts); }

  // ---------------------------------------------------------------- step
  step(dt) {
    this.time += dt; this.t += dt; this.phaseT += dt;
    const L = this.L;
    if (this.phase === 'molt') {
      const hs = [...this.members.values()].filter(m => !m.bot && !m.out);
      if ((hs.length && hs.every(m => m.ready)) || (this.live && this.phaseT > T.moltSec)) this.enter(this.stage + 1);
      return;
    }
    if (this.phase === 'won') {
      if (this.live && this.phaseT > T.wonSec) {
        for (const m of this.members.values()) { m.score = 0; m.banked = 0; }
        this.total = 0; this.cleared = 0;
        this.enter(0);
      }
      return;
    }

    for (const c of this.crumbs) {
      if (c.wait > 0 && (c.wait -= dt) <= 0) {
        c.wait = 0;
        for (let k = 0; k < this.deck.length; k++) {
          const s = this.deck[this.deckAt++ % this.deck.length];
          if (!this.crumbs.some(o => o !== c && o.spot === s)) { c.spot = s; break; }
        }
      }
    }

    // Revives: standing beside a flipped nestmate rights them.
    for (const m of this.members.values()) {
      if (m.shieldT > 0) m.shieldT -= dt;
      if (!m.down || m.out) continue;
      let helper = null;
      for (const o of this.members.values()) if (o !== m && this.active(o) && !(o.bot && m.noBotSave) && dist(o, m) < T.reviveRadiusCm && Math.abs(o.y - m.y) < 5) { helper = o; break; }
      if (helper) {
        m.reviveT += dt;
        if (m.reviveT >= T.reviveSec) {
          m.reviveT = 0; m.down = false; m.grace = this.time + 1.5;
          helper.score += T.ptsRevive;
          this.emit('revive', m.x, m.z, m.id, helper.id);
        }
      } else m.reviveT = Math.max(0, m.reviveT - dt * 0.5);
    }

    if (this.frenzy > 0) this.frenzy = Math.max(0, this.frenzy - dt);
    else this.heat = Math.max(0, this.heat - (dt * T.frenzyGoal) / (T.frenzyWindowSec * 2.5));

    this.stepFeasts(dt);
    for (const h of this.hunters) this.stepHunter(h, dt);
    this.stepSlams(dt);

    if (this.phase === 'forage') {
      const quiet = this.quick ? 40 : T.quietSec;
      if (!this.late && this.t > quiet) { this.late = true; this.emit('late', L.nest.x, L.nest.z); }
      if (this.t > quiet + (this.quick ? 10 : T.overrunSec)) {
        for (const o of this.members.values()) this.release(o);
        this.slams = [];
        this.emit('overrun', L.exit.x, L.exit.z);
        this.success = false;
        this.setPhase('migrate');
      }
    } else if (this.phase === 'migrate') {
      const hs = [...this.members.values()].filter(m => !m.bot && !m.out);
      const limit = this.quick ? 6 : T.migrateSec;
      if ((hs.length && hs.every(m => m.exited) && this.phaseT > 1.5) || this.phaseT > limit) {
        if (this.stage >= HABITATS.length - 1) { this.setPhase('won'); this.emit('won', L.exit.x, L.exit.z, 0, this.cleared); }
        else { for (const m of this.members.values()) m.ready = m.bot; this.setPhase('molt'); }
      }
    }
  }

  haulMul(f) {
    const n = f.haulers.length;
    if (!n) return 0;
    let mul = n === 1 ? T.haulSoloMul : n === 2 ? T.haulPairMul : T.haulTrioMul;
    if (f.haulers.some(id => this.members.get(id)?.strong)) mul = Math.max(mul, 0.95);
    if (this.frenzy > 0) mul *= T.frenzySpeedMul;
    return mul;
  }

  stepFeasts(dt) {
    const L = this.L;
    for (const f of this.feasts) {
      if (!f.on) {
        if (this.phase === 'forage' && (f.wait -= dt) <= 0) {
          if (this.feasts.filter(o => o.on).length >= 3) { f.wait = 3; continue; }
          Object.assign(f, { x: L.feasts[f.i].x, y: L.feasts[f.i].y, z: L.feasts[f.i].z, on: true, haulers: [] });
          this.emit('spawnFeast', f.x, f.z, 0, f.i);
        }
        continue;
      }
      if (!f.haulers.length) continue;
      let cx = 0, cz = 0;
      for (const id of [...f.haulers]) {
        const m = this.members.get(id);
        if (!this.active(m) || dist(m, f) > T.haulBreakCm + 6) { if (m) { this.emit('drop', f.x, f.z, id, f.i); this.release(m); } else f.haulers = f.haulers.filter(h => h !== id); continue; }
        cx += m.x; cz += m.z;
      }
      const n = f.haulers.length;
      if (!n) continue;
      cx /= n; cz /= n;
      const dx = cx - f.x, dz = cz - f.z, d = Math.hypot(dx, dz);
      const pull = d - T.haulLeashCm * 0.6;
      if (pull > 0) {
        const sp = Math.min(pull, T.runSpeedCmS * this.haulMul(f) * 1.25 * dt + Math.max(0, d - T.haulLeashCm) * 4 * dt);
        f.x += (dx / d) * sp; f.z += (dz / d) * sp;
        // Feasts are bumped up curbs and over low clutter.
        collide(L, f, 2, 2, 6);
        f.y = groundAt(L, f.x, f.z, f.y, 6);
      }
      if (dist(f, L.nest) < T.nestRadiusCm + 3) {
        const ids = [...f.haulers];
        f.on = false; f.wait = T.feastRespawnSec; f.haulers = [];
        ids.forEach((id, k) => {
          const m = this.members.get(id);
          m.haul = -1;
          m.score += (k === 0 ? T.ptsFeast : T.ptsFeastAssist) + (ids.length > 1 ? 150 : 0);
        });
        this.emit('deliver', f.x, f.z, ids[0], ids.length);
        const lead = this.members.get(ids[0]);
        const share = Math.round(T.feastValue / ids.length);
        for (const id of ids.slice(1)) this.members.get(id).banked += share;
        lead.banked -= share * (ids.length - 1);
        this.feed(lead, T.feastValue + (ids.length > 1 ? 4 : 0));
      }
    }
  }

  // ---------------------------------------------------------------- slams
  stepSlams(dt) {
    for (const s of this.slams) {
      const before = s.t;
      s.t += dt;
      if (before < s.warn && s.t >= s.warn) this.emit('impact', s.x, s.z, 0, s.id);
    }
    this.slams = this.slams.filter(s => s.t < s.warn + T.slamHoldSec + 0.6);
    if (this.calm || this.phase !== 'forage' || this.frenzy > 0 || this.slams.length > 8) return;
    this.slamT -= dt * (this.late ? 1.8 : 1);
    if (this.slamT > 0) return;
    const targets = [...this.members.values()].filter(m => this.active(m) && !m.hidden);
    const humans = targets.filter(m => !m.bot);
    this.slamT = T.slamEverySec[this.stage] * (0.75 + this.rand() * 0.5) / (1 + Math.max(0, humans.length - 1) * 0.35);
    if (!targets.length) { this.slamT = 1; return; }
    const pool = humans.length && this.rand() < 0.8 ? humans : targets;
    const m = pool[Math.floor(this.rand() * pool.length)];
    const r = T.slamRadiusCm[this.stage];
    // Lead the target a little so standing paths get threatened.
    let x = m.x + Math.sin(m.yaw) * 6 + (this.rand() - 0.5) * 2 * T.slamAimJitterCm;
    let z = m.z + Math.cos(m.yaw) * 6 + (this.rand() - 0.5) * 2 * T.slamAimJitterCm;
    if (this.firstSlam && F.firstMiss) {
      // The opening blow lands beside you, in view.
      const side = m.yaw + 0.9;
      x = m.x + Math.sin(side) * (r + 9); z = m.z + Math.cos(side) * (r + 9);
      this.firstSlam = false;
    }
    this.addSlam(x, z, r);
  }
  addSlam(x, z, r = T.slamRadiusCm[this.stage], warn = T.slamWarnSec) {
    x = clamp(x, -HALF, HALF); z = clamp(z, -HALF, HALF);
    const s = { id: ++this.slamSeq, x, z, y: groundAt(this.L, x, z, 12, 0), r, t: 0, warn, a: this.rand() * 6.283 };
    this.slams.push(s);
    this.emit('slam', x, z, 0, s.id);
    return s;
  }

  // ---------------------------------------------------------------- hunters
  setH(h, state) {
    h.state = state; h.st = 0;
    if (state === 'patrol') { h.target = 0; h.lost = 0; }
  }
  prey(m, h) {
    return this.active(m) && !m.hidden && m.shieldT <= 0 && m.y - this.L.base(m.x, m.z) < 9 && this.frenzy <= 0 && this.phase === 'forage';
  }
  moveH(h, tx, tz, speed, dt, turn = 6) {
    const want = Math.atan2(tx - h.x, tz - h.z);
    const da = wrap(want - h.yaw);
    h.yaw = wrap(h.yaw + clamp(da, -turn * dt, turn * dt));
    const sp = speed * (Math.abs(da) > 1.6 ? 0.3 : 1) * dt;
    h.x += Math.sin(h.yaw) * sp; h.z += Math.cos(h.yaw) * sp;
    const hit = collide(this.L, h, 3, 4, 5.5);
    if (hit) {
      // Slide around obstacles.
      const side = (h.i % 2 ? 1 : -1);
      h.x += -hit.nz * side * sp; h.z += hit.nx * side * sp;
      collide(this.L, h, 3, 4, 5.5);
    }
    // Keep out of the nest.
    const n = this.L.nest, d = dist(h, n), keep = T.nestRadiusCm + 14;
    if (d < keep && d > 0.01) { h.x = n.x + ((h.x - n.x) / d) * keep; h.z = n.z + ((h.z - n.z) / d) * keep; }
    h.y += (groundAt(this.L, h.x, h.z, h.y, 5.5) - h.y) * Math.min(1, dt * 10);
    return hit;
  }
  stepHunter(h, dt) {
    h.st += dt; h.cool -= dt;
    const L = this.L, m = this.members.get(h.target);
    const speedUp = (this.late ? 1.2 : 1) * (1 + this.stage * 0.06);
    switch (h.state) {
      case 'patrol': {
        const p = L.patrol[h.wp];
        this.moveH(h, p.x, p.z, T.hunterPatrolCmS, dt, 3);
        if (dist(h, p) < 8 || h.st > 14) { h.wp = (h.wp + 1 + (this.rand() < 0.3 ? 1 : 0)) % L.patrol.length; h.st = 0; }
        if (h.cool > 0) break;
        let best = null, bd = T.hunterSightCm;
        for (const o of this.members.values()) {
          if (!this.prey(o, h)) continue;
          if (this.hunters.filter(q => q !== h && q.target === o.id).length >= T.maxAttackers) continue;
          const d = dist(h, o) * (o.bot ? 1.8 : 1);
          if (d < bd) { bd = d; best = o; }
        }
        if (best) { h.target = best.id; h.lost = 0; h.chase = 0; this.setH(h, 'notice'); this.emit('notice', h.x, h.z, best.id, h.i); }
        break;
      }
      case 'notice':
        if (!m) { this.setH(h, 'patrol'); break; }
        this.moveH(h, m.x, m.z, 0, dt, 8);
        if (h.st > T.hunterNoticeSec) this.setH(h, 'chase');
        break;
      case 'chase': {
        if (!m || this.phase !== 'forage') { this.setH(h, 'patrol'); h.cool = 3; break; }
        h.chase += dt;
        const ok = this.prey(m, h);
        h.lost = ok ? 0 : h.lost + dt;
        if (ok) { h.lx = m.x; h.lz = m.z; }
        if (h.lost > T.coverBreakSec || dist(h, m) > T.hunterLoseCm || h.chase > 14) { this.setH(h, 'patrol'); h.cool = 5; break; }
        this.moveH(h, h.lx, h.lz, T.hunterChaseCmS * speedUp, dt);
        if (ok && dist(h, m) < T.hunterReachCm) { this.setH(h, 'wind'); this.emit('wind', h.x, h.z, m.id, h.i); }
        break;
      }
      case 'wind':
        if (m && h.st < T.hunterWindSec * 0.6) {
          this.moveH(h, m.x, m.z, 0, dt, 7);
          const d = Math.min(T.hunterLungeCm, dist(h, m) + 3);
          h.lx = h.x + Math.sin(h.yaw) * d; h.lz = h.z + Math.cos(h.yaw) * d;
        }
        if (h.st >= T.hunterWindSec) { this.setH(h, 'lunge'); h.sx = h.x; h.sz = h.z; this.emit('lunge', h.lx, h.lz, h.target, h.i); }
        break;
      case 'lunge': {
        const k = Math.min(1, h.st / T.hunterLungeSec);
        h.x = h.sx + (h.lx - h.sx) * k; h.z = h.sz + (h.lz - h.sz) * k;
        collide(L, h, 3, 4, 5.5);
        h.y = groundAt(L, h.x, h.z, h.y, 5.5);
        if (k >= 1) this.setH(h, 'rest');
        break;
      }
      case 'rest':
        if (h.st > T.hunterRestSec) {
          if (m && this.prey(m, h) && h.chase < 14) this.setH(h, 'chase');
          else { this.setH(h, 'patrol'); h.cool = 4; }
        }
        break;
      case 'flee': {
        const fx = h.fx ?? m?.x ?? L.nest.x, fz = h.fz ?? m?.z ?? L.nest.z;
        if (h.st > 0) {
          const d = Math.hypot(h.x - fx, h.z - fz) || 1;
          let tx = h.x + ((h.x - fx) / d) * 20, tz = h.z + ((h.z - fz) / d) * 20;
          if (Math.abs(tx) > HALF - 5 || Math.abs(tz) > HALF - 5) { tx = L.patrol[h.wp].x; tz = L.patrol[h.wp].z; }
          this.moveH(h, tx, tz, T.hunterChaseCmS, dt);
        }
        if (h.st > T.hissFleeSec && this.frenzy <= 0 && this.phase === 'forage') { h.fx = h.fz = undefined; this.setH(h, 'patrol'); h.cool = 3; }
        break;
      }
    }
  }
}

// ------------------------------------------------------------------ wire
export const MODE = 'colony-v1';
export const FLAG = { down: 1, out: 2, air: 4, glide: 8, dash: 16, climb: 32, strong: 64, royal: 128, moving: 256 };
export const OP = { take: 0, bank: 1, grab: 2, drop: 3, hiss: 4, exit: 5, ready: 6, award: 7 };
export const packOp = (type, arg = 0) => arg * 8 + type;
export const MAX_OP = 255 * 8 + 7;
const LIMIT = 2000; // tenths of a cm
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['g', 'x', 'y', 'z', 'a', 'f', 's', 'n', 'o'];

// g: generation*8+stage while in a live colony, 0 alone.
// s: stage*1000 + permille of the larder filled, reported while alone.
// n: ops issued so far; o: the newest of them, resent until acknowledged.
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length) return false;
  for (const k of KEYS) if (!Object.hasOwn(s, k)) return false;
  if (!int(s.g, 0, 8e6) || !int(s.x, -LIMIT, LIMIT) || !int(s.z, -LIMIT, LIMIT) || !int(s.y, 0, LIMIT) || !int(s.a, -3142, 3142) ||
      !int(s.f, 0, 511) || !int(s.s, 0, 3999) || !Array.isArray(s.o) || s.o.length > T.maxOpsPerPacket) return false;
  if (!int(s.n, prev?.n ?? 0, 1e7) || s.n < s.o.length) return false;
  for (const c of s.o) if (!int(c, 0, MAX_OP)) return false;
  return true;
}
export const toWire = v => clamp(Math.round(v * 10), -LIMIT, LIMIT);

export function applyOp(c, id, code, slack = 10) {
  const type = code % 8, arg = Math.floor(code / 8), m = c.members.get(id);
  if (!m) return;
  switch (type) {
    case OP.take: c.take(id, arg, slack); break;
    case OP.bank: c.bank(id, slack); break;
    case OP.grab: c.grab(id, arg, slack); break;
    case OP.drop: c.drop(id); break;
    case OP.hiss:
      if (c.time - (m.hissAt ?? -99) < T.hissCooldownSec * 0.4) break;
      m.hissAt = c.time; c.hiss(id, arg === 1); break;
    case OP.exit: c.leaveBy(id, slack); break;
    case OP.ready: if (c.phase === 'molt') c.ready(id); break;
    case OP.award: {
      // Style points (dodges, combos, secrets), rate limited.
      const pts = Math.min(arg * 10, Math.floor(m.budget ?? 0));
      if (pts > 0) { m.budget -= pts; c.award(id, pts); }
      break;
    }
  }
}

const R = v => Math.round(v * 10);
export function encode(c, w = {}) {
  w.t = Math.round(c.time * 1000);
  w.st = c.stage; w.ph = PHASES.indexOf(c.phase); w.ct = Math.round(c.t * 1000); w.pt = Math.round(c.phaseT * 100);
  w.k = c.stock; w.q = c.goal; w.fl = (c.late ? 1 : 0) | (c.success ? 2 : 0); w.cl = c.cleared; w.tot = c.total;
  w.fz = Math.round(c.frenzy * 10); w.ht = Math.round((c.heat / T.frenzyGoal) * 100);
  w.c = c.crumbs.map(k => (k.wait > 0 ? -1 - k.spot : k.spot));
  w.f = c.feasts.map(f => [R(f.x), R(f.y), R(f.z), f.on ? 1 : 0, ...f.haulers]);
  w.h = c.hunters.map(h => [R(h.x), R(h.y), R(h.z), Math.round(h.yaw * 100), HSTATE.indexOf(h.state), Math.round(h.st * 100), h.target, R(h.lx), R(h.lz)]);
  w.s = c.slams.map(s => [s.id, R(s.x), R(s.y), R(s.z), s.r, Math.round(s.t * 1000), Math.round(s.warn * 1000), Math.round(s.a * 100)]);
  w.m = [...c.members.values()].map(m => [m.id, m.coat, m.carry, m.score, m.banked, m.haul, (m.exited ? 1 : 0) | (m.ready ? 2 : 0) | (m.shieldT > 0 ? 4 : 0), Math.round((m.reviveT / T.reviveSec) * 100)]);
  w.n = c.evSeq;
  w.v = c.events.slice(-16).map(e => [e.n, EV[e.type], Math.round(e.x), Math.round(e.z), e.by, e.v]);
  return w;
}
