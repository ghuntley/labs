// On foot, adrift in weightlessness, and in conversation.
import { Mode, yawTo, faceTo, fwd, offAxis, turnToward, aimAt, dist3 } from './base.js';
import { T, FEEL, bufferS } from '../tuning.js';
import { heroOf, SPEAKER } from '../cast.js';
import { clamp, approach, damp, dampA, wrap } from '../util.js';

const r2 = v => Math.round(v * 100) / 100;
const ok = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);

export class Talk extends Mode {
  constructor(g) { super(g); this.holdIntro = true; this.freeLook = false; this.stage(); if (this.hero) Object.assign(this.p, { x: this.hero.x, y: this.hero.y, z: this.hero.z }); }
  get pad() { return {}; }
  idle() { this.arrivals(); }
  arrivals() { const w = SPEAKER[this.g.line?.w]; for (const c of this.cast) if (c.late && c.id === w) c.hidden = false; }
}

const HAZ = { car: 'A car is falling! Dodge!', pit: 'The ground is opening! Dodge!', robot: 'The robot is lunging! Dodge!', debris: 'Falling debris! Dodge!' };

export class Walk extends Mode {
  constructor(g) {
    super(g);
    const L = this.L, s = L.spawn;
    const p = this.p = { x: s.x, y: L.ground(s.x, s.z), z: s.z, yaw: yawTo(s.face[0] - s.x, s.face[1] - s.z), pitch: -0.12, vx: 0, vz: 0, speed: 0, ground: true };
    this.stage({ hero: false });
    this.hero = this.actor(heroOf(g.beat), { x: p.x, z: p.z, yaw: p.yaw + Math.PI }); this.hero.me = true;
    this.seq = true; this.shareable = true; this.roams = true; this.ownsLook = true;
    this.stride = 0; this.near = null; this.lookT = 9; this.dash = 0; this.dashCd = 0; this.safe = 0; this.haz = null; this.gaze = null; this.act = 0;
    for (const t of g.tasks) {
      const c = this.cast.find(c => c.id === t.id), a = L.marks[t.id];
      if (c) { Object.assign(t, { who: c, a: { reach: L.indoor ? 2.4 : 3.4 } }); c.stay = true; c.follow = false; this.track(t); }
      else if (a?.goal) Object.assign(t, { x: a.x, y: L.ground(a.x, a.z) + (a.h ?? 1.2), z: a.z, a });
      else throw new Error(`no place for ${t.id} in ${L.id}`);
      t.reach = (t.a.reach || (L.indoor ? 2.2 : T.reachM + 0.4)) * (g.opts.assist ? 1.3 : 1);
      t.auto = !!t.a.auto || !!t.who?.run;
    }
  }
  track(t) { const c = t.who; t.x = c.x; t.y = c.y + c.h * 0.85; t.z = c.z; }
  get hazard() { return this.kind === 'hazard'; }
  get pad() { return { act: 'Use', alt: this.hazard ? 'Dodge' : null, run: 'Run', look: true, move: true }; }
  get hint() { return this.hazard ? 'When the ground glows red, get clear or dodge.' : this.g.tasks.some(t => t.opt) ? 'Follow the markers. Blue rings are optional discoveries.' : 'Follow the markers.'; }
  canShare(t) { return !t.auto && !t.a.hazard; }
  save() { const p = this.p; return { p: [p.x, p.z, p.yaw].map(r2), c: this.cast.map(c => [r2(c.x), r2(c.z)]) }; }
  restore(s) {
    this.gaze = null; this.act = 0;
    if (!ok(s.p, 3)) return;
    const p = this.p; [p.x, p.z, p.yaw] = s.p; this.L.confine(p, T.bodyR); p.y = this.L.ground(p.x, p.z);
    this.cast.forEach((c, i) => { if (ok(s.c?.[i], 2)) { [c.x, c.z] = s.c[i]; c.y = c.home.y ?? this.L.ground(c.x, c.z); } if (c.leave && this.g.task(c.id)?.done) c.hidden = true; });
    for (const t of this.g.tasks) if (t.who) this.track(t);
    this.sync(); this.hero.yaw = p.yaw + Math.PI;
  }
  sync() { const h = this.hero, p = this.p; h.x = p.x; h.y = p.y; h.z = p.z; h.speed = p.speed; }
  completed(t) {
    for (const c of this.cast) {
      if (c.until === t.id) { c.hidden = false; c.until = null; }
      if (c.leave && c !== t.who && this.g.task(c.id)?.done) c.hidden = true;
    }
    if (t.who) { if (!t.who.home.pose && !t.who.home.stay) { t.who.stay = false; t.who.follow = true; } t.who.run = null; this.hero.yaw = faceTo(t.x - this.p.x, t.z - this.p.z); }
    else if (!t.a.hazard) {
      if (t.a.gaze) { const [x, y, z] = t.a.gaze; this.gaze = { x, y, z, t: 5 }; this.hero.yaw = faceTo(x - this.p.x, z - this.p.z); }
      else if (!t.auto) { this.act = 0.9; if (Math.hypot(t.x - this.p.x, t.z - this.p.z) > 0.3) this.hero.yaw = faceTo(t.x - this.p.x, t.z - this.p.z); }
    }
  }
  cue(fx) { if (fx === 'crash' && this.L.id === 'street') for (const c of this.cast) c.hidden = true; }

  stepCast(dt) {
    const L = this.L, p = this.p, g = this.g;
    for (const c of this.cast) {
      if (c.hidden) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-3;
      let sp = 0, tx = 0, tz = 0;
      if (c.run && g.task(c.id) === g.next && g.phase === 'play') {
        const [rx, rz] = c.run, rd = Math.hypot(rx - c.x, rz - c.z);
        if (rd > 0.3 && (d < 9 || c.going)) { c.going = true; sp = 3.4; tx = rx; tz = rz; }
      } else if (c.follow && !c.stay) {
        const want = (L.indoor ? 1.6 : 2.4) + c.slot * 0.8;
        if (d > want + 1.2 || (c.speed > 0.2 && d > want)) {
          sp = clamp((d - want) * 1.5, 1.3, 8);
          c.rt = (c.rt || 0) - dt;
          if (!c.way || c.rt <= 0) { c.way = L.route(c.x, c.z, p.x, p.z); c.rt = 0.5; }
          while (c.way.length > 1 && Math.hypot(c.way[0].x - c.x, c.way[0].z - c.z) < 0.5) c.way.shift();
          tx = c.way[0].x; tz = c.way[0].z;
          if (d > 40) { c.x = p.x - dx / d * 2; c.z = p.z - dz / d * 2; }
        }
      }
      const ox = c.x, oz = c.z;
      if (sp > 0) {
        const a = faceTo(tx - c.x, tz - c.z); c.yaw = dampA(c.yaw, a, 8, dt);
        c.x += Math.sin(a) * sp * dt; c.z += Math.cos(a) * sp * dt; L.confine(c, 0.3); c.y = L.ground(c.x, c.z);
      } else if (c.pose === 'idle' && c.home.y === undefined && (d < 6 || c.follow)) c.yaw = dampA(c.yaw, faceTo(dx, dz), 4, dt);
      c.speed = damp(c.speed, Math.hypot(c.x - ox, c.z - oz) / dt, 10, dt);
    }
    for (const t of g.tasks) if (t.who) this.track(t);
  }
  look(inp) { const p = this.p; if (inp.lx || inp.ly) { this.lookT = 0; this.gaze = null; } p.yaw = wrap(p.yaw - inp.lx); p.pitch = clamp(p.pitch + inp.ly * 0.8, -0.9, 0.7); }
  settle(dt) {
    const p = this.p; this.lookT += dt; this.act = Math.max(0, this.act - dt);
    if (this.gaze) {
      this.gaze.t -= dt; if (this.gaze.t <= 0 || (!this.g.busy && this.gaze.t < 3.5)) this.gaze = null;
      else { const e = { x: p.x, y: p.y + 1.6, z: p.z, yaw: p.yaw, pitch: p.pitch }; turnToward(e, this.gaze, 2 * dt); p.yaw = e.yaw; p.pitch = damp(p.pitch, clamp(e.pitch * 0.8, -0.4, 0.6), 3, dt); }
    }
  }
  idle(dt, inp) {
    const p = this.p; this.look(inp); this.settle(dt);
    p.vx = damp(p.vx, 0, 12, dt); p.vz = damp(p.vz, 0, 12, dt); p.speed = Math.hypot(p.vx, p.vz); this.dash = 0; this.near = null; this.prompt = '';
    this.stepCast(dt); this.sync();
  }

  move(dt, inp, top) {
    const p = this.p, L = this.L, g = this.g;
    let mx = inp.mx, my = inp.my; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    const f = fwd(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const wx = f[0] * my + rx * mx, wz = f[2] * my + rz * mx;
    if (m > 0.1) this.gaze = null;
    this.dashCd -= dt; this.safe -= dt;
    if (inp.altP) this.jbuf = bufferS(); else this.jbuf = Math.max(0, (this.jbuf || 0) - dt);
    if (this.hazard && this.jbuf > 0 && this.dashCd <= 0) {
      this.jbuf = 0; this.dash = T.dodgeS; this.dashCd = T.dodgeCooldownS; this.safe = T.dodgeSafeS;
      const a = m > 0.1 ? faceTo(wx, wz) : this.hero.yaw; this.dx = Math.sin(a); this.dz = Math.cos(a); this.hero.yaw = a; g.emit('dodge');
    }
    if (this.dash > 0) { this.dash -= dt; p.vx = this.dx * T.dodgeMs; p.vz = this.dz * T.dodgeMs; }
    else {
      const tx = wx * top, tz = wz * top, dvx = tx - p.vx, dvz = tz - p.vz, dl = Math.hypot(dvx, dvz);
      const rate = top / (m > 0.05 ? (tx * p.vx + tz * p.vz < 0 ? T.accelS / T.turnGain : T.accelS) : T.stopS) * dt;
      if (dl <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dvx / dl * rate; p.vz += dvz / dl * rate; }
    }
    const ox = p.x, oz = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt; L.confine(p, T.bodyR);
    for (const c of this.cast) { if (c.hidden || c.home.y !== undefined) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-3) { p.x = c.x + dx / d * 0.6; p.z = c.z + dz / d * 0.6; } }
    p.y = damp(p.y, L.ground(p.x, p.z), 18, dt);
    p.speed = Math.min(Math.hypot(p.vx, p.vz), Math.hypot(p.x - ox, p.z - oz) / dt);
    if (p.speed > 0.4) this.hero.yaw = dampA(this.hero.yaw, faceTo(p.vx, p.vz), T.faceTurnPerS, dt);
    // the camera drifts in behind a walker going forward
    if (FEEL.camFollow && this.lookT > T.camFollowDelayS && my > 0.3 && p.speed > 1.5 && !this.gaze) p.yaw = dampA(p.yaw, wrap(this.hero.yaw + Math.PI), T.camFollowPerS * 0.6, dt);
    this.stride += p.speed * dt;
    if (this.stride > 1.1 + p.speed * 0.16) { this.stride = 0; g.emit('step', { surf: L.iceZ !== undefined && p.z < L.iceZ ? 'ice' : L.surface, k: clamp(p.speed / 7, 0.3, 1) }); }
    this.sync();
  }

  step(dt, inp) {
    const L = this.L, p = this.p, g = this.g;
    this.look(inp); this.settle(dt);
    const top = (inp.run || g.boost > 0 ? T.runMs : T.walkMs) * (L.indoor ? 0.75 : 1);
    this.move(dt, inp, top); this.stepCast(dt);
    this.prompt = ''; this.warn = ''; this.working = null;

    // ---- hazards
    const H = this.haz;
    if (H) {
      H.t += dt; this.warn = HAZ[H.kind]; this.near = null;
      if (H.t >= H.dur) {
        const hit = Math.hypot(p.x - H.x, p.z - H.z) < H.r * T.hazardHurtR && !(FEEL.mercyFrames && this.safe > 0);
        g.emit('strike', { kind: H.kind, x: H.x, y: L.ground(H.x, H.z), z: H.z, hit });
        if (hit) { g.emit('stumble'); H.tries++; H.t = -0.8; H.x = p.x; H.z = p.z; H.dur *= 1.15; this.safe = T.hurtSafeS; if (H.tries < 3) return; }
        this.haz = null; this.warn = ''; g.complete(H.task, { perfect: !H.tries });
      } else if (H.t < 0) { H.x = p.x; H.z = p.z; this.warn = ''; }
      return;
    }

    // ---- interaction
    let best = null, bs = 1e9;
    for (const t of g.tasks) {
      if (!g.open(t)) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (t.a.hazard) { if (d < 5) { this.haz = { task: t, kind: t.a.hazard, x: p.x, z: p.z, r: T.hazardR, t: 0, dur: T.hazardWarnS * g.ease, tries: 0 }; g.emit('alarm'); } continue; }
      if (d > t.reach) { if (t.a.work) t.k = Math.max(0, t.k - dt); continue; }
      if (t.auto) { if (t.who?.run && Math.hypot(t.who.run[0] - t.x, t.who.run[1] - t.z) > 1) continue; g.complete(t); return; }
      const sc = d / t.reach + (t.opt ? 0.5 : 0);
      if (sc < bs) { bs = sc; best = t; }
    }
    this.near = best;
    if (!best) return;
    this.prompt = (best.a.work ? 'Hold: ' : '') + best.label;
    if (best.a.work) {
      if (inp.act) { if (best.k === 0) g.emit('work', { id: best.id }); best.k += dt / best.a.work * g.ease; this.hero.yaw = dampA(this.hero.yaw, faceTo(best.x - p.x, best.z - p.z), 8, dt); this.working = best.a.pose || 'work'; if (best.k >= 1) { g.complete(best); this.near = null; this.prompt = ''; this.working = null; } }
      else { best.k = Math.max(0, best.k - dt * 0.6); this.working = null; }
    } else if (g.takeBuf()) { g.complete(best); this.near = null; this.prompt = ''; }
  }
  progress() {
    const req = this.g.required, n = req.filter(t => t.done).length, t = this.g.next;
    if (!t) return 1;
    const d = Math.hypot(t.x - this.p.x, t.z - this.p.z);
    this.d0 = this.d0t === t ? Math.max(this.d0, d) : (this.d0t = t, Math.max(d, 1));
    return (n + clamp(1 - d / this.d0, 0, 1) * 0.9) / req.length;
  }
  marks() {
    const out = [];
    for (const t of this.g.tasks) if (this.g.open(t) && t !== this.near) out.push({ x: t.x, y: t.y + (t.who ? 0.6 : 0.3), z: t.z, t, k: t.k, dist: Math.hypot(t.x - this.p.x, t.z - this.p.z), c: t.a.hazard ? 'red' : undefined });
    return out;
  }
  // Steers the body toward a point, turning the view with it.
  go(tx, tz, dt, B, run) {
    const p = this.p;
    B.rt = (B.rt || 0) - dt;
    if (!B.way || B.rt <= 0 || Math.hypot(B.gx - tx, B.gz - tz) > 1) { B.way = this.L.route(p.x, p.z, tx, tz); B.rt = 1; B.gx = tx; B.gz = tz; }
    while (B.way.length > 1 && Math.hypot(B.way[0].x - p.x, B.way[0].z - p.z) < 0.4) B.way.shift();
    const w = B.way[0], e = wrap(yawTo(w.x - p.x, w.z - p.z) - p.yaw);
    if (B.stuck > 1.5) { B.stuck = 0; B.hops++; B.way = null; const q = this.L.confine({ x: w.x, z: w.z }, T.bodyR); p.x = q.x; p.z = q.z; }
    return { lx: -clamp(e, -4 * dt, 4 * dt), ly: clamp(-0.12 - p.pitch, -dt, dt), mx: -Math.sin(e), my: Math.cos(e), run };
  }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    if (this.haz) { const H = this.haz; if (H.t < 0.3) return {}; const a = wrap(yawTo(this.p.x - H.x || 1, this.p.z - H.z) - this.p.yaw); return { mx: -Math.sin(a), my: Math.cos(a), altP: this.dashCd <= 0 }; }
    if (this.near === t) return t.a.work ? { act: true } : { actP: true, act: true };
    const d = Math.hypot(t.x - this.p.x, t.z - this.p.z);
    if (t.who?.run && d < 3) return {};
    return this.go(t.x, t.z, dt, B, d > 14);
  }
}

export class Eva extends Mode {
  constructor(g) {
    super(g);
    const L = this.L, s = L.spawn;
    const p = this.p = { x: s.x, y: s.y || 0, z: s.z, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, speed: 0 };
    aimAt(p, { x: s.face[0], y: p.y, z: s.face[1] });
    this.stage({ hero: false });
    this.seq = true; this.shareable = true; this.roams = true; this.ownsLook = true; this.thrust = 0;
    for (const t of g.tasks) {
      const c = this.cast.find(c => c.id === t.id), a = L.marks[t.id];
      if (c) Object.assign(t, { who: c, x: c.x, y: c.y + 1.4, z: c.z, a: { reach: 3.6 } });
      else if (a?.goal) Object.assign(t, { x: a.x, y: a.y, z: a.z, a });
      else throw new Error(`no place for ${t.id} in ${L.id}`);
      t.reach = (t.a.reach || 4) * (g.opts.assist ? 1.3 : 1); t.auto = !!t.a.auto;
    }
  }
  get pad() { return { act: 'Use', alt: 'Rise', down: 'Sink', run: 'Boost', look: true, move: true }; }
  get hint() { return this.L.space ? 'Drift on your jets. Rise and sink to change height.' : 'Push off and drift. Rise and sink to change height.'; }
  canShare(t) { return !t.auto && !t.a.aim; }
  save() { const p = this.p; return { p: [p.x, p.y, p.z, p.yaw, p.pitch].map(r2) }; }
  restore(s) { if (ok(s.p, 5)) { [this.p.x, this.p.y, this.p.z, this.p.yaw, this.p.pitch] = s.p; this.bound(); } }
  bound() {
    const p = this.p, E = this.L.eva; let hit = false;
    if (E.box) { ['x', 'y', 'z'].forEach((k, i) => { const v = clamp(p[k], -E.box[i], E.box[i]); if (v !== p[k]) { p[k] = v; p['v' + k] = 0; hit = true; } }); }
    else { const d = Math.hypot(p.x, p.y, p.z); if (d > E.r) { const k = E.r / d; p.x *= k; p.y *= k; p.z *= k; hit = true; } }
    for (const b of this.L.balls || []) { const d = dist3(p, b) || 1; if (d < b.r) { const k = b.r / d; p.x = b.x + (p.x - b.x) * k; p.y = b.y + (p.y - b.y) * k; p.z = b.z + (p.z - b.z) * k; hit = true; } }
    return hit;
  }
  drift(dt) {
    const p = this.p, f = fwd(p.yaw), r = [Math.cos(p.yaw), -Math.sin(p.yaw)];
    for (const c of this.cast) {
      if (c.follow) {
        const s = c.slot % 2 ? -1 : 1, k = this.L.eva.box ? 1.6 : 2.6;
        const q = { x: p.x + r[0] * k * s + f[0] * 2.5, y: p.y - 1.5, z: p.z + r[1] * k * s + f[2] * 2.5 };
        if (this.g.phase === 'play' || dist3(c, q) > 6) { c.x = damp(c.x, q.x, 1.2, dt); c.y = damp(c.y, q.y, 1.2, dt); c.z = damp(c.z, q.z, 1.2, dt); }
      }
      if (dist3(c, p) < 14 || c.follow) c.yaw = dampA(c.yaw, faceTo(p.x - c.x, p.z - c.z), 2, dt);
    }
  }
  idle(dt, inp) { super.idle(dt, inp); this.thrust = 0; this.near = null; this.prompt = ''; this.p.speed = 0; this.drift(dt); }
  step(dt, inp) {
    const L = this.L, p = this.p, g = this.g, K = L.eva.k;
    this.look(inp);
    const f = fwd(p.yaw, p.pitch), r = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)], up = inp.up || (inp.alt ? 1 : 0);
    const ax = f[0] * inp.my + r[0] * inp.mx, ay = f[1] * inp.my + up, az = f[2] * inp.my + r[2] * inp.mx;
    const m = Math.hypot(ax, ay, az), boost = inp.run || g.boost > 0, max = (boost ? T.evaBoostMs : T.evaMaxMs) * K;
    if (m > 0.05) { const k = T.evaAccelMs2 * K * (boost ? 2 : 1.3) * dt / Math.max(1, m); p.vx += ax * k; p.vy += ay * k; p.vz += az * k; if (this.thrust < 0.05 && L.space) g.emit('jet'); }
    this.thrust = damp(this.thrust, m > 0.05 ? 1 : 0, 10, dt);
    const drag = Math.exp(-(m > 0.05 ? 0.4 : T.evaDampPerS) * dt); p.vx *= drag; p.vy *= drag; p.vz *= drag;
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp > max) { const k = approach(sp, max, 12 * K * dt) / sp; p.vx *= k; p.vy *= k; p.vz *= k; }
    const ox = p.x, oy = p.y, oz = p.z;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (this.bound()) { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; }
    p.speed = Math.hypot(p.x - ox, p.y - oy, p.z - oz) / dt;
    this.drift(dt);
    let best = null, bs = 1e9; this.prompt = '';
    for (const t of g.tasks) {
      if (!g.open(t)) continue;
      const d = dist3(t, p), off = offAxis(p, t);
      if (t.a.aim) { if (off < 0.16 * g.ease) { if (t.k === 0) g.emit('scan'); t.k += dt / (T.scanHoldS * 1.5); best = t; if (t.k >= 1) { g.complete(t); return; } } else t.k = Math.max(0, t.k - dt); continue; }
      if (d > t.reach) { t.k = Math.max(0, t.k - dt); continue; }
      if (t.auto) { g.complete(t); return; }
      if (d + off < bs) { bs = d + off; best = t; }
    }
    this.near = best;
    if (best && !best.a.aim) {
      this.prompt = (best.a.work ? 'Hold: ' : '') + best.label;
      if (best.a.work) {
        if (inp.act) { if (best.k === 0) g.emit('work', { id: best.id }); best.k += dt / (best.a.work * T.evaWorkS) * g.ease; if (best.k >= 1) { g.complete(best); this.prompt = ''; } }
        else best.k = Math.max(0, best.k - dt * 0.5);
      } else if (g.takeBuf()) { g.complete(best); this.prompt = ''; }
    }
  }
  marks() { return this.g.tasks.filter(t => this.g.open(t) && (t !== this.near || t.a.aim)).map(t => ({ x: t.x, y: t.y + (t.who ? 0.6 : 0), z: t.z, t, k: t.k, dist: t.a.aim ? 0 : dist3(t, this.p), shape: t.a.aim ? 'ring' : undefined })); }
  bot(dt, B) {
    const t = this.g.next; if (!t) return {};
    const p = this.p, d = dist3(t, p);
    let to = t;
    for (const b of this.L.balls || []) { // swing around whatever is in the way
      const ux = (t.x - p.x) / d, uy = (t.y - p.y) / d, uz = (t.z - p.z) / d, s = (b.x - p.x) * ux + (b.y - p.y) * uy + (b.z - p.z) * uz;
      if (s > 0 && s < d && Math.hypot(p.x + ux * s - b.x, p.y + uy * s - b.y, p.z + uz * s - b.z) < b.r + 0.2) to = { x: b.x + (p.x < b.x ? -1 : 1) * (b.r + 1.2), y: b.y, z: b.z };
    }
    const e = turnToward(p, to, 3 * dt);
    if (t.a.aim) return {};
    if (d < t.reach * 0.75) return t.a.work ? { act: true } : { actP: true, act: true };
    if (B.stuck > 2) { B.stuck = 0; B.hops++; const k = (t.reach * 0.6) / d; p.x = t.x + (p.x - t.x) * k; p.y = t.y + (p.y - t.y) * k; p.z = t.z + (p.z - t.z) * k; }
    return { my: e < 0.6 ? 1 : 0, run: d > 25 };
  }
}
