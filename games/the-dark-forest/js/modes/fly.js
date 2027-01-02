// Flight: fighters, shuttles and warships, and the shared rescue run through the dying fleet.
import { Mode, yawTo, pitchTo, fwd, dist3, offAxis } from './base.js';
import { T, FEEL, bufferS } from '../tuning.js';
import { FLIGHTS, flightPath, populate } from '../courses.js';
import { clamp, damp, dampA, lerp, wrap, rng, hashStr } from '../util.js';

export const RUN_PODS = 12;
const RUN = { craft: 'fighter', s: 1, k: 1.15, gun: true, dragon: 1.2, fire: true, run: true, way: [[0, 0, -1000]] };

export class Fly extends Mode {
  constructor(g) {
    super(g);
    const F = this.F = this.kind === 'run' ? RUN : FLIGHTS[this.kind];
    if (!F) throw new Error('no flight ' + this.kind);
    this.run = !!F.run; this.seq = !this.run; this.shareable = this.run;
    this.big = !!F.big; this.K = this.big ? 2.2 : 1;
    const p = this.p; Object.assign(p, { speed: 0 });
    this.v = T.flyMaxMs * F.k * 0.6; this.yr = 0; this.pr = 0; this.bank = 0; this.hp = 1; this.fuel = 1; this.thr = 0.6;
    this.rollT = 0; this.rollCd = 0; this.rollA = 0; this.side = 0; this.safe = 0; this.gunCd = 0; this.hits = 0; this.chain = 0; this.kills = 0;
    this.gates = []; this.rocks = []; this.ships = []; this.pods = []; this.strikes = []; this.blasts = []; this.strikeT = 6; this.blastT = 2; this.d = 0; this.lit = 0;
    this.gateR = T.flyGateR * this.K * (g.opts.assist ? 1.4 : 1);
    if (this.run) this.makeRun(); else this.makeCourse();
    this.wing = F.wing ? Array.from({ length: F.wing.n }, (_, i) => { const r = g.R, s = i % 2 ? 1 : -1, row = Math.floor(i / 2) + 1; return F.wing.n > 6 ? { o: [r.range(-1, 1) * F.wing.spread * 1.6, r.range(-0.5, 0.5) * F.wing.spread, r.range(-220, -30)], x: 0, y: 0, z: 0, ph: r() * 6 } : { o: [s * F.wing.spread * (0.5 + row * 0.6), (row % 2) * 6 + 4, -20 - row * 25], x: 0, y: 0, z: 0, ph: i }; }) : [];
    if (F.escort) this.wing = [{ o: [130, 30, -260], x: 0, y: 0, z: 0, ph: 1, m: F.escort }];
    if (this.run) this.wing = [0, 1, 2].map(i => ({ o: [(i - 1) * 60 || 30, i * 12 - 8, -90 - i * 30], x: 0, y: 0, z: 0, ph: i, ai: true, yaw: 0, pitch: 0, goal: null, hold: 0, wait: 8 + i * 6 }));
    this.follow(0);
    if (F.chase) this.quarry = { ...this.path.at(500), d: 500 };
  }
  makeCourse() {
    const F = this.F, g = this.g, path = this.path = flightPath(F.way);
    Object.assign(this, populate(F, path, hashStr(this.kind)));
    const d0 = path.dir(20); this.p.yaw = yawTo(d0.x, d0.z); this.p.pitch = pitchTo(d0.x, d0.y, d0.z);
    let prev = 0;
    g.tasks.forEach((t, i) => {
      const d = path.marks[i], q = path.at(d);
      Object.assign(t, { d, ...q, d0: prev, rescue: !!F.rescue?.includes(t.id), act: F.act?.[t.id], halt: !!F.halt || (!!F.slow && i === g.tasks.length - 1) });
      if (t.rescue) for (let k = 0; k < 3; k++) this.pods.push({ x: q.x + (k - 1) * 14, y: q.y + (k % 2) * 8, z: q.z - k * 6, t, got: false, ph: k });
      const n = Math.floor((d - prev) / (F.halt ? 170 : 320 * F.k));
      for (let j = 1; j <= n; j++) { const gd = prev + (d - prev) * j / (n + 1); this.gates.push({ ...path.at(gd), d: gd, dir: path.dir(gd), got: false, t }); }
      prev = d;
    });
    // keep the waymarks themselves clear
    this.rocks = this.rocks.filter(r => !this.gates.some(q => dist3(q, r) < r.r + this.gateR * 0.8));
    this.end = path.at(path.len); this.endDir = path.dir(path.len - 20);
  }
  makeRun() {
    // The same field for everyone in the shared run.
    const r = rng(2015), g = this.g;
    g.tasks.forEach((t, i) => {
      const a = i / RUN_PODS * Math.PI * 2 + r.range(-0.2, 0.2), d = i % 2 ? r.range(900, 1500) : r.range(450, 800);
      Object.assign(t, { x: Math.sin(a) * d, y: r.range(-220, 220), z: -Math.cos(a) * d, rescue: true });
      this.pods.push({ x: t.x, y: t.y, z: t.z, t, got: false, ph: i });
    });
    for (let i = 0; i < 110; i++) {
      const a = r() * 6.283, d = r.range(200, 1800), q = { x: Math.sin(a) * d, y: r.range(-350, 350), z: Math.cos(a) * d, r: r.range(7, 22), m: r.pick(['wreck1', 'wreck2', 'wreck3', 'shard']), seed: r() * 10 };
      q.hp = q.r > 12 ? 8 : 4;
      if (!g.tasks.some(t => dist3(t, q) < 90)) this.rocks.push(q);
    }
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.283, d = r.range(500, 2600), q = { x: Math.sin(a) * d, y: r.range(-500, 500), z: Math.cos(a) * d, s: r.range(2.5, 3.5), m: r.int(1, 3), yaw: r() * 6.283, lit: 0.3, dying: r() < 0.7, seed: r() * 100 };
      if (!g.tasks.some(t => dist3(t, q) < 200)) this.ships.push(q);
    }
    const a = g.R() * 6.283; Object.assign(this.p, { x: Math.sin(a) * 150, z: Math.cos(a) * 150, yaw: a + Math.PI });
    this.clock = 0;
  }
  get pad() { return { act: this.F.gun ? 'Fire' : this.F.act ? 'Act' : null, alt: this.big || this.F.halt ? 'Brake' : 'Roll', run: 'Boost', move: true, look: false }; }
  get hint() {
    if (this.run) return 'Fly to each lifeboat and hold close to take its people aboard. Stay off the droplet\'s line.';
    if (this.F.halt) return 'Creep forward through each mark and come to a halt.';
    if (this.F.rescue) return 'Reach the lifeboats and hold close. Roll clear when the droplet\'s path lights up.';
    if (this.F.dragon) return 'Thread the wreckage. Steer clear of the droplet\'s path.';
    if (this.F.gun) return 'Fly through the marks and shoot debris out of your way.';
    return 'Steer through the marks.';
  }
  get target() {
    const g = this.g;
    if (this.run) { let best = null, bd = 1e9; for (const t of g.tasks) if (!t.done) { const d = dist3(t, this.p) * (t === this.tgt ? 0.8 : 1); if (d < bd) { bd = d; best = t; } } return (this.tgt = best); }
    return g.next;
  }
  get via() { const t = this.g.next; return this.run || !t ? null : this.gates.find(q => !q.got && q.t === t) || null; }
  follow(dt) {
    const p = this.p, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (const w of this.wing) {
      if (w.ai && dt) continue;
      const [ox, oy, oz] = w.o, wob = Math.sin(this.g.t * 0.7 + w.ph) * 2;
      const x = p.x + ox * c + oz * s, y = p.y + oy + wob - oz * Math.sin(p.pitch), z = p.z - ox * s + oz * c;
      if (!dt) { w.x = x; w.y = y; w.z = z; } else { const k = this.F.escort ? 4 : 5; w.x = damp(w.x, x, k, dt); w.y = damp(w.y, y, k, dt); w.z = damp(w.z, z, k, dt); }
    }
  }
  hurt(n, why) {
    const g = this.g;
    if ((FEEL.mercyFrames && this.safe > 0) || this.rollT > 0 || g.phase !== 'play') return;
    this.hp -= n / g.ease; this.safe = T.hurtSafeS; this.hits++; this.chain = 0; this.since = 0;
    g.emit('stumble', { why });
    if (this.hp <= 0) { if (g.god) this.hp = 0.5; else g.fail(why); }
  }
  aid() { this.hp = Math.min(1, this.hp + 0.4); this.fuel = 1; }
  completed(t) { for (const q of this.pods) if (q.t === t) q.got = true; for (const q of this.gates) if (q.t === t) q.got = true; if (t.id === 'a2') this.lit = 1; }

  steer(dt, inp, free = true) {
    const p = this.p, F = this.F, g = this.g, heavy = this.big ? 0.6 : 1;
    this.yr = damp(this.yr, -inp.mx * T.flyTurnRadS * heavy, T.flyResponsePerS * heavy, dt);
    this.pr = damp(this.pr, inp.my * T.flyPitchRadS * heavy, T.flyResponsePerS * heavy, dt);
    p.yaw = wrap(p.yaw + this.yr * dt); p.pitch = clamp(p.pitch + this.pr * dt, -1.2, 1.2);
    if (Math.abs(inp.my) < 0.1) p.pitch = damp(p.pitch, 0, 0.5, dt);
    // a gentle hand toward the next mark
    const aim = this.via || this.target;
    if (free && aim && FEEL.aimAssist && (g.assistAim || Math.hypot(inp.mx, inp.my) < 0.2)) {
      const dx = aim.x - p.x, dy = aim.y - p.y, dz = aim.z - p.z, ey = wrap(yawTo(dx, dz) - p.yaw), ep = pitchTo(dx, dy, dz) - p.pitch;
      const lim = g.assistAim ? 0.7 : 0.35, k = T.flyAssistRadS * (g.assistAim ? 1.6 : 1) * dt;
      if (Math.abs(ey) < lim && Math.abs(ep) < lim) { p.yaw = wrap(p.yaw + clamp(ey, -k, k)); p.pitch += clamp(ep, -k, k); }
    }
    const cruise = T.flyMaxMs * F.k * (0.6 + 0.4 * g.pace) * (this.lit ? 1.25 : 1);
    const canRoll = !(this.big || F.halt);
    this.boosting = !!inp.run && this.fuel > 0.02 && free;
    if (this.boosting) { if (!this.wasBoost) g.emit('boost'); this.fuel = Math.max(0, this.fuel - dt / T.flyBoostS); } else this.fuel = Math.min(1, this.fuel + dt / T.flyBoostRegenS);
    this.wasBoost = this.boosting;
    let want = this.boosting ? T.flyBoostMs * F.k : cruise;
    if (!canRoll && inp.alt) want = F.halt ? 0 : T.flyBrakeMs * F.k;
    if (g.boost > 0) want *= 1.15;
    this.cruise = want;
    // ease off near anything that must be approached gently
    const t = this.target;
    if (t && (t.rescue || t.halt) && !this.via) { const d = dist3(t, p); if (d < 220) want = Math.min(want, Math.max(t.halt ? 6 : 12, d * 0.45)); }
    if (!free) want = F.halt || F.slow ? 0 : cruise * 0.6;
    this.v = damp(this.v, want, T.flyAccelPerS * (this.big ? 0.7 : 1), dt); this.thr = damp(this.thr, clamp(this.v / (T.flyBoostMs * F.k), 0, 1), 4, dt);
    // barrel roll
    this.rollCd -= dt;
    if (inp.altP) this.jbuf = bufferS(); else this.jbuf = Math.max(0, (this.jbuf || 0) - dt);
    if (canRoll && free && this.jbuf > 0 && this.rollCd <= 0) { this.jbuf = 0; this.rollT = T.flyRollS; this.rollCd = T.flyRollCooldownS; this.rollDir = inp.mx < -0.2 ? -1 : inp.mx > 0.2 ? 1 : this.dodgeSide || 1; g.emit('roll'); }
    let side = 0;
    if (this.rollT > 0) { this.rollT -= dt; side = this.rollDir * T.flyRollMs; this.rollA = -this.rollDir * (1 - Math.max(0, this.rollT) / T.flyRollS) * Math.PI * 2; } else this.rollA = 0;
    this.bank = damp(this.bank, this.yr * 0.7, 5, dt);
    const f = fwd(p.yaw, p.pitch); this.dir = f;
    p.x += (f[0] * this.v + Math.cos(p.yaw) * side) * dt; p.y += f[1] * this.v * dt; p.z += (f[2] * this.v - Math.sin(p.yaw) * side) * dt;
    p.speed = this.v;
    this.follow(dt);
  }
  idle(dt) {
    const p = this.p; this.prompt = ''; this.warn = ''; this.firing = false; this.strikes = []; this.blasts = [];
    if (this.g.phase === 'intro') { this.dir = fwd(p.yaw, p.pitch); return; }
    if (this.run || this.F.halt || this.F.slow) { this.steer(dt, { mx: 0, my: 0 }, false); return; }
    this.steer(dt, { mx: 0, my: clamp(-p.pitch, -1, 1) }, false);
    this.chase(dt);
  }
  chase(dt) { const q = this.quarry; if (!q) return; q.d += this.v * dt; const a = this.path.at(Math.min(q.d, this.path.len)), over = Math.max(0, q.d - this.path.len); Object.assign(q, { x: a.x + this.endDir.x * over, y: a.y + this.endDir.y * over, z: a.z + this.endDir.z * over }); }

  step(dt, inp) {
    const g = this.g, p = this.p, F = this.F;
    this.steer(dt, inp);
    this.safe -= dt; this.since = (this.since || 0) + dt; this.warn = ''; this.prompt = '';
    if (FEEL.regen && this.since > 5) this.hp = Math.min(1, this.hp + T.flyRegenPerS * dt);
    if (F.wind) { p.x += Math.sin(g.t * 0.8) * 6 * dt; p.y += Math.sin(g.t * 1.3) * 4 * dt; }
    const t = this.target; if (!t) return;

    // guns
    this.gunCd -= dt; this.firing = !!F.gun && inp.act;
    if (this.firing && this.gunCd <= 0) {
      this.gunCd = 1 / T.flyGunHz; let hit = null, best = T.flyGunConeRad * g.ease;
      for (const r of this.rocks) { if (r.dead) continue; const d = dist3(r, p); if (d > T.flyGunRangeM) continue; const o = offAxis(p, r) - Math.atan(r.r / d); if (o < best) { best = o; hit = r; } }
      const f = this.dir, R = T.flyGunRangeM;
      g.emit('shoot', { x: hit ? hit.x : p.x + f[0] * R, y: hit ? hit.y : p.y + f[1] * R, z: hit ? hit.z : p.z + f[2] * R, hit: !!hit });
      if (hit && --hit.hp <= 0) { hit.dead = true; this.kills++; g.add(T.ptsKill, 'Debris cleared'); g.emit('boom', { x: hit.x, y: hit.y, z: hit.z, s: hit.r }); }
    }
    // collisions
    const body = (this.big ? 10 : 4) * T.flyHurtK;
    for (const r of this.rocks) {
      if (r.dead || Math.abs(r.z - p.z) > 80) continue;
      if (dist3(r, p) < r.r * 0.8 + body) { r.dead = true; g.emit('boom', { x: r.x, y: r.y, z: r.z, s: r.r }); this.v *= 0.6; this.hurt(T.flyHitDmg, this.F.fire ? 'Lost in the wreckage' : 'Wrecked among the asteroids'); }
    }
    for (const s of this.ships) {
      const R = 9 * s.s, d = dist3(s, p);
      if (d < R + body) { const k = (R + body) / (d || 1); p.x = s.x + (p.x - s.x) * k; p.y = s.y + (p.y - s.y) * k; p.z = s.z + (p.z - s.z) * k; this.v *= 0.7; this.hurt(T.flyHitDmg, 'Collision'); }
    }
    if (F.dragon && (this.run || g.progress < 0.9)) this.dragon(dt); else this.strikes = [];
    if (F.blasts) this.barrage(dt);
    if (g.failed) return;
    if (this.quarry) { this.quarry.d = Math.max(this.quarry.d, this.d + lerp(500, 150, g.progress)); this.chase(0); }

    // waymarks
    const via = this.via;
    if (via) {
      const d = dist3(via, p), past = (p.x - via.x) * via.dir.x + (p.y - via.y) * via.dir.y + (p.z - via.z) * via.dir.z;
      if (d < this.gateR * 1.3) { via.got = true; this.chain++; g.add(T.ptsGate, 'On course'); g.emit('gate', { n: this.chain, x: via.x, y: via.y, z: via.z }); g.idleT = 0; this.fuel = Math.min(1, this.fuel + 0.15); }
      else if ((past > 30 && d < 600) || (!this.run && dist3(t, p) < dist3(t, via) - 40)) { via.got = true; via.missed = true; this.chain = 0; }
    }
    const d = dist3(t, p);
    if (!this.run) { this.d = Math.max(this.d, t.d - d); }
    if (this.run) {
      this.clock += dt;
      const out = Math.hypot(p.x, p.z);
      if (out > 2300 || Math.abs(p.y) > 900) { this.warn = 'Leaving the debris field'; p.yaw = dampA(p.yaw, yawTo(-p.x, -p.z), 1.5, dt); p.pitch = damp(p.pitch, pitchTo(-p.x, -p.y, -p.z), 1.5, dt); }
      this.allies(dt);
    } else if (d > (t.d - t.d0) + 900) this.warn = 'Off course. Turn back to the marker.';

    const R = this.gateR * 1.6;
    if (t.rescue) {
      for (const q of this.run ? g.tasks : [t]) {
        if (q.done) continue;
        const dq = dist3(q, p);
        if (dq < 90) { this.prompt = 'Taking survivors aboard'; if (q.k === 0) g.emit('lock'); q.k += dt / T.flyRescueS * (g.boost > 0 ? 1.6 : 1); if (q.k >= 1) { g.emit('rescued', { x: q.x, y: q.y, z: q.z }); if (this.run) g.add(T.ptsRescue, 'Survivors aboard'); g.complete(q, { perfect: !this.hits }); this.hits = 0; } }
        else q.k = Math.max(0, q.k - dt * 0.3);
      }
    } else if (t.act) {
      if (d < 450 || this.armed === t) { this.armed = t; this.prompt = t.act; if (g.takeBuf() || (d < R && !F.act) || (this.armedT = (this.armedT || 0) + dt) > 8) { this.armed = null; this.armedT = 0; this.prompt = ''; g.complete(t, { perfect: !this.hits }); this.hits = 0; } }
      else t.k = clamp(1 - d / (t.d - t.d0), 0, 0.95);
    } else if (t.halt) {
      t.k = clamp(1 - d / (t.d - t.d0), 0, 0.95);
      if (d < R * 1.2) { this.v *= 0.5; g.complete(t, { perfect: this.chain > 0 || !this.hits }); }
    } else {
      t.k = clamp(1 - d / (t.d - t.d0), 0, 0.95);
      const dir = this.path.dir(t.d - 15), past = (p.x - t.x) * dir.x + (p.y - t.y) * dir.y + (p.z - t.z) * dir.z;
      if (d < R * 1.5 || (past > 0 && d < 500 * this.K)) { g.complete(t, { perfect: !this.hits && d < R * 1.5 }); this.hits = 0; }
    }
    if (this.run && !g.next) g.add(Math.max(0, 3000 - this.clock * 12), 'Swift rescue');

    this.meters = [{ id: 'hp', label: 'Hull', v: this.hp, warn: this.hp < 0.35 }, { id: 'v', label: 'Thrust', v: this.fuel, text: this.speedText() }];
    if (this.run) this.meters.push({ id: 'n', label: 'Rescued', v: g.tasks.filter(q => q.done).length / RUN_PODS, text: `${g.tasks.filter(q => q.done).length}/${RUN_PODS}` });
  }
  speedText() {
    const k = this.kind, u = this.g.progress;
    if (k === 'escape' || k === 'quantum') return `${(u * (k === 'escape' ? 1 : 5) + 0.05).toFixed(2)}% c`;
    if (k === 'mantis') return `${Math.round(Math.max(0, this.path.len - this.d) * 1.4 + 50)} m`;
    return `${Math.round(this.v / 10)} km/s`;
  }
  progress() { return this.run ? this.g.tasks.filter(t => t.done).length / RUN_PODS : clamp(this.d / this.path.len, 0, 1); }

  // The droplet's line is shown, then crossed in an instant.
  dragon(dt) {
    const g = this.g, p = this.p, R = g.R;
    this.strikeT -= dt * this.F.dragon;
    const t = this.target, busy = t && (t.rescue || t.halt) && !this.via && dist3(t, p) < 420; // never while taking people aboard
    if (this.strikeT <= 0 && g.playT > 5 && !busy) {
      this.strikeT = R.range(6, 9);
      const lead = T.dragonWarnS * g.ease, f = this.dir, ahead = this.ahead(lead), c = { x: p.x + f[0] * ahead, y: p.y + f[1] * ahead, z: p.z + f[2] * ahead };
      const a = p.yaw + R.range(0.9, 2.2) * (R() < 0.5 ? 1 : -1), e = R.range(-0.3, 0.3), u = fwd(a, e), L = 1500;
      // the line runs across the way ahead, offset so that one side is the short way out
      let off = R.range(-0.4, 0.4) * T.dragonR * this.K; if (Math.abs(p.pitch) > 0.5) off = Math.sign(p.pitch) * Math.abs(off); c.y += off;
      this.strikes.push({ a: { x: c.x - u[0] * L, y: c.y - u[1] * L, z: c.z - u[2] * L }, b: { x: c.x + u[0] * L, y: c.y + u[1] * L, z: c.z + u[2] * L }, u, c, t: 0, lead, r: T.dragonR * (this.big ? 1.6 : 1), up: off > 0 ? -1 : 1 });
      g.emit('incoming');
    }
    for (const s of this.strikes) {
      s.t += dt;
      if (s.t < s.lead) this.warn = 'Droplet inbound! Climb or dive clear!';
      else if (!s.done) {
        s.done = true; g.emit('dragon', { s });
        if (this.lineGap(s) < s.r) this.hurt(T.dragonDmg, 'Caught in the droplet\'s wake'); else { g.add(T.ptsPerfect, 'Evaded'); g.emit('evaded'); }
      }
    }
    this.strikes = this.strikes.filter(s => s.t < s.lead + 1.5);
  }
  // How far the craft will travel in `sec` seconds if nothing changes.
  ahead(sec) {
    const t = this.target, gentle = t && (t.rescue || t.halt) && !this.via, h = sec / 12, k = T.flyAccelPerS * (this.big ? 0.7 : 1);
    let v = this.v, s = 0, d = t ? dist3(t, this.p) : 0;
    for (let i = 0; i < 12; i++) {
      let want = this.cruise ?? v; if (gentle && d < 220) want = Math.min(want, Math.max(t.halt ? 6 : 12, d * 0.45));
      v = damp(v, want, k, h); s += v * h; d -= v * h;
    }
    return s;
  }
  lineGap(s) { const p = this.p, x = p.x - s.c.x, y = p.y - s.c.y, z = p.z - s.c.z, k = x * s.u[0] + y * s.u[1] + z * s.u[2]; return Math.hypot(x - s.u[0] * k, y - s.u[1] * k, z - s.u[2] * k); }
  barrage(dt) {
    const g = this.g, p = this.p;
    if (g.progress > 0.7) { this.blasts = []; return; }
    this.blastT -= dt;
    if (this.blastT <= 0) {
      this.blastT = g.R.range(1.6, 2.6); const lead = 1.8 * g.ease, f = this.dir, o = () => g.R.range(-40, 40);
      this.blasts.push({ x: p.x + f[0] * this.v * lead + o(), y: p.y + f[1] * this.v * lead + o(), z: p.z + f[2] * this.v * lead + o(), r: 55, t: 0, lead }); g.emit('incoming');
    }
    for (const b of this.blasts) {
      b.t += dt; if (b.t < b.lead) this.warn = 'Incoming fire. Steer clear!';
      else if (!b.done) { b.done = true; g.emit('boom', { x: b.x, y: b.y, z: b.z, s: 60, big: true }); if (dist3(b, p) < b.r) this.hurt(0.18, 'Blue Space is lost'); }
    }
    this.blasts = this.blasts.filter(b => !b.done);
  }
  // When flying the run alone, wingmen fetch a few of the lifeboats themselves.
  allies(dt) {
    const g = this.g;
    for (const w of this.wing) {
      w.wait -= dt;
      const alone = !g.peers;
      if (w.goal?.done) w.goal = null;
      if (!w.goal && alone && w.wait <= 0 && (this.aiGot || 0) < 4) {
        const open = g.tasks.filter(t => !t.done && t !== this.tgt && !this.wing.some(o => o.goal === t));
        if (open.length > 2) w.goal = open.sort((a, b) => dist3(a, w) - dist3(b, w))[0];
      }
      const c = Math.cos(this.p.yaw), s = Math.sin(this.p.yaw);
      const to = w.goal || { x: this.p.x + w.o[0] * c + w.o[2] * s, y: this.p.y + w.o[1], z: this.p.z - w.o[0] * s + w.o[2] * c };
      const dx = to.x - w.x, dy = to.y - w.y, dz = to.z - w.z, d = Math.hypot(dx, dy, dz) || 1;
      if (w.goal) {
        w.yaw = dampA(w.yaw, yawTo(dx, dz), 2.5, dt); w.pitch = damp(w.pitch, pitchTo(dx, dy, dz), 2.5, dt);
        const v = Math.min(120, d), f = fwd(w.yaw, w.pitch); w.x += f[0] * v * dt; w.y += f[1] * v * dt; w.z += f[2] * v * dt;
        if (d < 60 && (w.hold += dt) > 3) { w.hold = 0; w.wait = 14; this.aiGot = (this.aiGot || 0) + 1; g.emit('rescued', { x: w.goal.x, y: w.goal.y, z: w.goal.z }); g.complete(w.goal, { by: 'Wingman' }); w.goal = null; }
      } else { w.x = damp(w.x, to.x, 1.2, dt); w.y = damp(w.y, to.y, 1.2, dt); w.z = damp(w.z, to.z, 1.2, dt); w.yaw = dampA(w.yaw, d > 80 ? yawTo(dx, dz) : this.p.yaw, 3, dt); w.pitch = damp(w.pitch, d > 80 ? pitchTo(dx, dy, dz) : this.p.pitch, 3, dt); }
    }
  }
  marks() {
    const t = this.target, out = []; if (!t) return out;
    const via = this.via;
    if (this.run) for (const q of this.g.tasks) if (!q.done && q !== t) out.push({ x: q.x, y: q.y, z: q.z, t: q, c: 'cyan', edge: false, opt: true });
    out.push({ x: t.x, y: t.y, z: t.z, t, k: t.rescue ? t.k : 0, dist: dist3(t, this.p) * (this.kind === 'mantis' ? 1.4 : 10), edge: !via, c: t.rescue ? 'green' : undefined });
    if (via) out.push({ x: via.x, y: via.y, z: via.z, c: 'cyan' });
    return out;
  }
  bot() {
    const p = this.p, t = this.target; if (!t) return {};
    const aim = this.via || t;
    let dx = aim.x - p.x, dy = aim.y - p.y, dz = aim.z - p.z, fire = false;
    const d = Math.hypot(dx, dy, dz);
    let ey = wrap(yawTo(dx, dz) - p.yaw), ep = pitchTo(dx, dy, dz) - p.pitch;
    for (const r of this.rocks) { if (r.dead) continue; const rd = dist3(r, p); if (rd < 400 && offAxis(p, r) < 0.1) { fire = true; if (!this.F.gun && rd < 200) ep += r.y > p.y ? -0.5 : 0.5; } }
    for (const s of this.strikes) if (!s.done) ep = s.up * 0.9;
    for (const b of this.blasts) if (!b.done) ep = b.y > p.y ? -0.8 : 0.8;
    return { mx: clamp(-ey * 3, -1, 1), my: clamp(ep * 3, -1, 1), run: d > 500 && Math.abs(ey) < 0.2 && this.fuel > 0.3, act: fire, actP: !!this.armed };
  }
}
