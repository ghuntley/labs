// Games inside a scene: trials of timing and nerve, the clawDrill, stealth, fighting and parley.
import { T, FEEL } from './tuning.js';
import { clamp, damp, wrap, turn, dist2, rng, hashStr, lerp } from './util.js';
import { yawTo } from './world.js';
import { troop } from './cast.js';

// ---------------------------------------------------------------- trials
export const SKINS = {
  scan: ['Scanner', 'Steer onto the gas pocket and hold the reading steady.'],
  firefly: ['Firefly', 'Follow the firefly and cup it gently in your hands.'],
  cut: ['Cut', 'Strike as the marker crosses the mark.'],
  dirge: ['Dirge', 'Beat your chest with the others as the marker crosses the mark.'],
  dig: ['Dig', 'Dig as the marker crosses the mark.'],
  catch: ['Catch', 'Snatch as the marker crosses the mark.'],
  fire: ['Spark', 'Strike a spark as the marker crosses the mark.'],
  endure: ['Endure', 'Hold to breathe in, let go to breathe out. Stay inside the band.'],
  breath: ['Breath', 'Hold to draw breath, let go to let it out. Stay inside the band.'],
  nerve: ['Nerve', 'Hold to steady yourself, let go to ease off. Keep your rage inside the band.'],
  dance: ['Dance', 'Step the way each beat points.'],
  cube: ['Puzzle', 'Turn each face the way it shows.'],
};
const FALLBACK = { hold: 'endure', beat: 'catch', tune: 'scan', weave: 'dance' };

export class Rite {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'rite'; this.kind = s.kind || 'hold'; this.skin = SKINS[s.skin] ? s.skin : FALLBACK[this.kind];
    this.n = (s.n || 3) + (this.kind === 'beat' ? 2 : 0); this.got = 0; this.fill = 0; this.t = 0; this.misses = 0; this.r = g.r; this.wait = 0.6; this.over = false;
    this.y = 0.3; this.vy = 0; this.band = 0.5; this.x = 0; this.dir = 1; this.mark = 0.6;
    this.cx = 0; this.cy = 0; this.tx = 0.5; this.ty = 0.3; this.seq = []; this.si = 0; this.lit = -1; this.lt = 0; this.flash = 0;
    this.next();
  }
  get progress() { return clamp((this.got + this.fill) / this.n, 0, 1); }
  get label() { return SKINS[this.skin][0]; }
  get help() { return SKINS[this.skin][1] + (this.kind === 'weave' && this.g.o.difficulty === 'story' ? ' Any press will do.' : ''); }
  get width() { return (this.kind === 'hold' ? T.holdBand : this.kind === 'beat' ? T.beatWindow : T.tuneRadius) * this.g.win * (1 + Math.min(0.5, this.misses * 0.08)); }
  next() {
    this.fill = 0; this.ph = this.r() * 6;
    if (this.kind === 'beat') { this.mark = this.skin === 'dirge' ? 0.6 : this.r.range(0.3, 0.8); if (Math.abs(this.mark - this.x) < 0.3) this.mark = this.x > 0.5 ? 0.25 : 0.75; }
    if (this.kind === 'weave') { this.seq = Array.from({ length: T.weaveLen + Math.min(2, this.got >> 1) }, (_, i) => (this.r.int(0, 3) + i) % 4); this.si = 0; this.lit = -1; this.lt = -T.weaveGapS; }
  }
  win(perfect) {
    this.got++; this.g.add(perfect ? T.scorePerfect * 2 : T.scoreStep * 2); if (perfect) this.g.stats.perfect++;
    this.g.emit('rite', { skin: this.skin, n: this.got, perfect });
    if (this.got >= this.n) { this.over = true; this.fill = 0; this.g.add(T.scoreClear / 3); this.g.cleared(); return; }
    this.next();
  }
  miss() { this.misses++; this.g.emit('miss'); }
  step(dt, I) {
    if (this.over) return;
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 3);
    if (this.wait > 0) { this.wait -= dt; return; }
    // the dirge slows as the hearts of the mourners stop beating with the dead
    const sp = this.skin === 'dirge' ? 1.1 - this.got * 0.18 : 1 + this.got * 0.15;
    if (this.kind === 'hold') {
      this.band = 0.5 + Math.sin(this.t * 0.8 * sp + this.ph) * 0.22 + Math.sin(this.t * 1.9 + this.ph * 2) * 0.06;
      this.vy += (I.act ? T.holdRise : -T.holdFall) * dt; this.vy *= Math.exp(-T.holdDamp * dt);
      this.y += this.vy * dt;
      if (this.y < 0) { this.y = 0; this.vy = Math.max(0, this.vy); } if (this.y > 1) { this.y = 1; this.vy = Math.min(0, this.vy); }
      this.inside = Math.abs(this.y - this.band) < this.width;
      this.fill = clamp(this.fill + (this.inside ? T.holdFillPerS : -T.holdDrainPerS) * dt, 0, 1);
      this.g.p.k = this.inside ? 1 : 0.3;
      if (this.fill >= 1) { this.flash = 1; this.win(false); }
    } else if (this.kind === 'beat') {
      this.x += this.dir * dt / T.beatSweepS * sp;
      this.cool = (this.cool || 0) - dt;
      if (this.x > 1) { this.x = 1; this.dir = -1; } if (this.x < 0) { this.x = 0; this.dir = 1; }
      this.inside = Math.abs(this.x - this.mark) < this.width;
      if (I.actP && this.cool <= 0) {
        this.cool = 0.35;
        if (this.inside) { this.flash = 1; this.win(Math.abs(this.x - this.mark) < T.beatPerfect * this.g.win); }
        else this.miss();
      }
    } else if (this.kind === 'tune') {
      this.tx = Math.sin(this.t * 0.55 * sp + this.ph) * 0.6; this.ty = Math.sin(this.t * 0.8 * sp + this.ph * 1.7) * 0.5;
      if (I.px !== undefined && I.px !== null) { this.cx = damp(this.cx, I.px, 12, dt); this.cy = damp(this.cy, I.py, 12, dt); }
      else { this.cx = clamp(this.cx + I.mx * T.tuneMps * dt, -1, 1); this.cy = clamp(this.cy + I.mz * T.tuneMps * dt, -1, 1); }
      this.near = Math.hypot(this.cx - this.tx, this.cy - this.ty);
      this.inside = this.near < this.width;
      this.fill = clamp(this.fill + (this.inside ? T.tuneFillPerS : -0.08) * dt, 0, 1);
      if (this.fill >= 1) { this.flash = 1; this.win(false); }
    } else {
      this.lt += dt;
      if (this.lit < 0) { if (this.lt >= 0) { this.lit = this.seq[this.si]; this.lt = 0; this.g.emit('thread', { d: this.lit }); } return; }
      const win = T.weaveWindowS * this.g.win * (1 + Math.min(0.6, this.misses * 0.1));
      this.left = 1 - this.lt / win;
      const d = I.dir ?? -1;
      if (d === this.lit || (I.actP && d < 0 && this.g.o.difficulty === 'story')) {
        this.si++; this.fill = this.si / this.seq.length; this.flash = 0.6; this.g.emit('weave', { d: this.lit, i: this.si });
        const perfect = this.lt < 0.5; this.lit = -1; this.lt = -T.weaveGapS;
        if (this.si >= this.seq.length) this.win(perfect);
      } else if (d >= 0 || this.lt > win) { this.miss(); this.lit = -1; this.lt = -T.weaveGapS * 2; }
    }
  }
}

// ---------------------------------------------------------------- the clawDrill
// Follow a winding vein of helium down through the rock. Pushing the drill fills
// the hold faster and heats the bits; gas pockets must be steered around.
export class Drill {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'drill'; this.kind = 'drill'; this.skin = 'drill'; this.crew = []; this.props = [];
    this.need = s.n || 100; this.rate = this.need / T.drillS * T.drillRate * (g.quick > 1 ? g.quick : 1);
    this.r = rng(hashStr(s.goal || 'drill')); this.ph = this.r() * 6; this.hits = 0; this.over = false; this.flash = 0; this.t = 0;
    this.got = 0; this.n = 0; this.depth = 0; this.haul = 0; this.rival = 0; this.x = this.vein(0); this.wait = 0.5;
    this.reset();
    g.p.pose = 'seated';
  }
  reset() { this.heat = 0; this.hot = 0; this.gas = []; this.gasT = T.gasEveryS * 0.8; this.gid = 0; this.tick = Math.floor(this.haul / 10); }
  vein(d) { return clamp(Math.sin(d * 0.32 + this.ph) * 0.5 + Math.sin(d * 0.71 + this.ph * 2) * 0.22, -0.8, 0.8); }
  get label() { return 'ClawDrill'; }
  get help() { return 'Steer along the silver vein. Hold to push the drill, and let go before it overheats. Steer clear of gas.'; }
  get width() { return T.drillBand * this.g.win; }
  get progress() { return clamp(this.haul / this.need, 0, 1); }
  heal(n) { this.heat = Math.max(0, this.heat - n / 50); this.hot = 0; }
  retry() { this.reset(); }
  step(dt, I) {
    if (this.over) return;
    const g = this.g; this.flash = Math.max(0, this.flash - dt * 3);
    if (this.wait > 0) { this.wait -= dt; return; }
    this.t += dt;
    if (I.px !== undefined && I.px !== null) this.x = damp(this.x, I.px, 10, dt);
    else this.x = clamp(this.x + I.mx * T.drillMps * dt, -1, 1);
    const push = !!I.act && this.hot <= 0;
    this.pushing = push;
    if (this.hot > 0) { this.hot -= dt; this.heat = Math.max(0, this.heat - dt / T.overheatS * 0.7); }
    else this.heat = clamp(this.heat + (push ? T.heatPerS * (0.6 + 0.4 * g.hurt) : -T.coolPerS) * dt, 0, 1);
    if (this.heat >= 1 && this.hot <= 0) { this.hot = T.overheatS; g.emit('overheat'); }
    const speed = this.hot > 0 ? 0.3 : push ? T.drillPush : 1;
    this.depth += dt * (0.7 + speed * 0.5);
    this.inside = Math.abs(this.x - this.vein(this.depth)) < this.width;
    if (this.inside && this.hot <= 0) this.haul += this.rate * speed * dt * 1.15;
    // Gamma keeps boring whatever happens, but never runs away with it
    this.rival = Math.min(this.need * 0.96, Math.max(this.rival + this.rate * T.rivalFrac * dt, this.haul - this.need * 0.3));
    if (Math.floor(this.haul / 10) > this.tick) { this.tick = Math.floor(this.haul / 10); g.add(T.scoreStep * 2); g.emit('haul', { n: this.tick }); this.flash = 0.5; }

    this.gasT -= dt;
    if (this.gasT <= 0 && this.progress < 0.92) {
      this.gasT = T.gasEveryS * this.r.range(0.8, 1.2);
      const warn = T.gasWarnS * g.wind, first = FEEL.firstMiss && !this.gid;
      const x = first ? clamp(this.x + (this.x > 0 ? -0.7 : 0.7), -0.9, 0.9) : this.vein(this.depth + warn * 1.2);
      this.gas.push({ id: ++this.gid, x, t: 0, warn, r: 0.26 }); g.emit('gas');
    }
    for (const q of this.gas) {
      q.t += dt;
      if (q.t >= q.warn && !q.done) {
        q.done = true;
        if (Math.abs(q.x - this.x) < q.r * T.hurtK + 0.05) { this.hits++; this.haul = Math.max(0, this.haul - T.gasCost * g.hurt); this.heat = Math.min(0.95, this.heat + 0.3); g.emit('hurt', { n: T.gasCost, kind: 'gas', x: g.p.x, y: g.p.y, z: g.p.z }); }
        else { g.add(T.scorePerfect, 'Dodged the gas'); g.stats.perfect++; g.emit('gasMiss'); }
      }
    }
    this.gas = this.gas.filter(q => q.t < q.warn + 0.4);
    g.p.k = push ? 1 : 0;
    if (this.haul >= this.need) {
      this.haul = this.need; this.over = true; this.pushing = false;
      g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless) + Math.max(0, this.need - this.rival) * 5, 'Ahead of Gamma');
      g.cleared();
    }
  }
}

// ---------------------------------------------------------------- walking
export function walk(g, a, dt, mx, mz, yaw, speed) {
  // input is relative to the camera: forward is the way the camera faces
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let wx = mz * s - mx * c, wz = mz * c + mx * s;
  const m = Math.hypot(wx, wz); if (m > 1) { wx /= m; wz /= m; }
  const tx = wx * speed, tz = wz * speed, moving = m > 0.05;
  const rate = speed / (moving ? T.accelS : T.stopS) * ((tx * a.vx + tz * a.vz) < 0 ? T.turnBoost : 1);
  const dx = tx - a.vx, dz = tz - a.vz, dl = Math.hypot(dx, dz), st = Math.min(dl, rate * dt);
  if (dl > 1e-6) { a.vx += dx / dl * st; a.vz += dz / dl * st; }
  a.x += a.vx * dt; a.z += a.vz * dt;
  g.confine(a);
  a.speed = Math.hypot(a.vx, a.vz);
  if (moving) a.yaw = turn(a.yaw, Math.atan2(wx, wz), T.turnPerS, dt);
  a.y = damp(a.y, g.L.floorAt(a.x, a.z), 20, dt);
}

// ---------------------------------------------------------------- stealth
// A set that hosts stealth gives L.sneak = { start: [x, z], tasks: [[x, z]...], routes: [[[x, z], [x, z]]...] }.
export class Sneak {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'sneak'; this.L = g.L; this.t = 0; this.alert = 0; this.over = false; this.crew = []; this.props = []; this.caught = 0; this.lureCd = 0; this.lure = null;
    const S = this.L.sneak || { start: [this.L.marks.start.x, this.L.marks.start.z], tasks: [1, 2, 3].map(i => [this.L.marks['s' + i].x, this.L.marks['s' + i].z]), routes: [] };
    const labels = String(s.tasks || 'Slip past;Keep going;Get clear').split(';');
    this.tasks = labels.map((label, i) => { const [x, z] = S.tasks[i % S.tasks.length], o = this.L.open(x, z); return { i, label, x: o.x, z: o.z, y: this.L.floorAt(o.x, o.z), done: false, k: 0, burn: /burn|fire/i.test(label) }; });
    const p = g.p; p.pose = null; p.act = null;
    const st = this.L.open(S.start[0], S.start[1]);
    Object.assign(p, { x: st.x, z: st.z, y: this.L.floorAt(st.x, st.z), yaw: yawTo(st.x, st.z, this.tasks[0].x, this.tasks[0].z) });
    this.home = { x: p.x, z: p.z, yaw: p.yaw };
    S.routes.forEach((r, i) => {
      const pts = r.map(([x, z]) => this.L.open(x, z));
      this.crew.push(g.actor(troop(s.guard || 'gray', i), pts[0], { temp: true, role: 'guard', pts, leg: 1, pause: i * 0.7, gi: i, gear: s.guard === 'gray' ? 'pike' : 'spear' }));
    });
    if (s.with) { this.mate = g.actor(s.with, { x: p.x + 1, z: p.z + 1 }, { temp: true, role: 'mate', crouch: true, body: g.castBody(s.with) }); this.crew.push(this.mate); }
    this.place();
  }
  place() {
    for (const a of this.crew) if (a.pts) { a.x = a.pts[0].x; a.z = a.pts[0].z; a.leg = 1; a.lureT = 0; a.see = 0; a.yaw = yawTo(a.x, a.z, a.pts[1].x, a.pts[1].z); a.y = this.L.floorAt(a.x, a.z); }
    if (this.mate) { const p = this.g.p, o = this.L.open(p.x - Math.sin(p.yaw) * 1.5 + 0.8, p.z - Math.cos(p.yaw) * 1.5); Object.assign(this.mate, { x: o.x, z: o.z, y: this.L.floorAt(o.x, o.z), yaw: p.yaw, speed: 0 }); }
  }
  get progress() { return this.tasks.filter(t => t.done).length / this.tasks.length; }
  // one errand at a time, in the order the story tells them
  get open() { const t = this.tasks.find(q => !q.done); return t ? [t] : []; }
  heal() { this.alert = 0; }

  sees(a) {
    const p = this.g.p, d = dist2(a, p), range = T.sightM * (this.creep ? 0.65 : 1);
    if (d > range) return 0;
    if (d > 1.8 && Math.abs(wrap(yawTo(a.x, a.z, p.x, p.z) - a.yaw)) > T.sightDeg * Math.PI / 360) return 0;
    if (this.L.blocked(a.x, a.z, p.x, p.z)) return 0;
    if (this.creep && this.hidden && d > 1.5) return 0;
    return 1.3 - d / range;
  }

  step(dt, I) {
    if (this.over) return;
    const g = this.g, p = g.p; this.t += dt; this.lureCd -= dt;
    this.creep = !!I.alt; p.crouch = this.creep;
    walk(g, p, dt, I.mx, I.mz, I.yaw, this.creep ? T.creepMps : I.run ? T.runMps : T.sneakMps);
    this.hidden = !!this.L.cover?.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < T.coverM);
    this.near = this.open.find(t => dist2(t, p) < T.interactM) || null;

    // a thrown stone turns every nearby head
    if (I.useP && !this.near) {
      if (this.lureCd > 0) g.emit('deny');
      else {
        const yaw = I.yaw, o = this.L.open(p.x + Math.sin(yaw) * T.lureM, p.z + Math.cos(yaw) * T.lureM);
        this.lure = { x: o.x, z: o.z, y: this.L.floorAt(o.x, o.z), t: T.lureS }; this.lureCd = T.lureCooldownS;
        for (const a of this.crew) if (a.pts && dist2(a, o) < 18) a.lureT = T.lureS;
        g.emit('lure', { ...this.lure });
      }
    }
    if (this.lure && (this.lure.t -= dt) <= 0) this.lure = null;

    let seen = 0;
    for (const a of this.crew) {
      if (!a.pts) continue;
      const to = a.pts[a.leg];
      if (a.lureT > 0 && this.lure) { a.lureT -= dt; a.speed = 0; a.yaw = turn(a.yaw, yawTo(a.x, a.z, this.lure.x, this.lure.z), 5, dt); }
      else if (a.see > 0 && this.alert > 0.3) { a.speed = 0; a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 1.5, dt); }
      else if (a.pause > 0) { a.pause -= dt; a.speed = 0; a.yaw += Math.sin(this.t * 1.3 + a.gi) * 0.8 * dt; }
      else {
        const d = dist2(a, to);
        if (d < 0.4) { a.leg = 1 - a.leg; a.pause = 2; }
        else { a.yaw = turn(a.yaw, yawTo(a.x, a.z, to.x, to.z), 4, dt); a.speed = T.guardMps; a.x += (to.x - a.x) / d * a.speed * dt; a.z += (to.z - a.z) / d * a.speed * dt; }
      }
      a.y = this.L.floorAt(a.x, a.z);
      a.see = this.sees(a); seen = Math.max(seen, a.see);
    }
    if (this.mate) {
      const m = this.mate, tx = p.x - Math.sin(p.yaw) * 1.6 + Math.cos(p.yaw) * 0.9, tz = p.z - Math.cos(p.yaw) * 1.6 - Math.sin(p.yaw) * 0.9, d = Math.hypot(tx - m.x, tz - m.z);
      if (d > 14) { const o = this.L.open(tx, tz); m.x = o.x; m.z = o.z; }
      m.speed = damp(m.speed, d > 0.8 ? Math.min(7, d * 2.2) : 0, 8, dt);
      if (d > 0.3 && m.speed > 0.1) { m.x += (tx - m.x) / d * m.speed * dt; m.z += (tz - m.z) / d * m.speed * dt; m.yaw = turn(m.yaw, Math.atan2(tx - m.x, tz - m.z), 8, dt); }
      g.confine(m); m.y = this.L.floorAt(m.x, m.z); m.crouch = this.creep || m.speed < 0.5;
    }
    const before = this.alert;
    this.alert = clamp(this.alert + (seen ? T.spotPerS * seen * g.hurt : -T.calmPerS) * dt, 0, 1);
    if (before < 0.15 && this.alert >= 0.15) g.emit('spotted');
    if (this.alert >= 1) {
      if (g.god) this.alert = 0.5;
      else { this.caught++; g.fail('You were seen'); return; }
    }
    for (const t of this.tasks) {
      if (t.done) continue;
      if (t === this.near && (I.act || I.use)) {
        t.k += dt / T.taskHoldS; p.act = 'use'; p.actT = t.k;
        if (t.k >= 1) { t.done = true; p.act = null; this.home = { x: p.x, z: p.z, yaw: p.yaw }; g.add(T.scoreSpot, t.label); g.emit('task', { x: t.x, y: t.y, z: t.z, burn: t.burn }); }
      } else { t.k = Math.max(0, t.k - dt); if (t === this.near || !this.near) p.act = null; }
    }
    if (this.tasks.every(t => t.done)) { this.over = true; p.crouch = false; p.act = null; p.speed = 0; p.vx = p.vz = 0; g.add(T.scoreClear + (this.caught ? 0 : T.scoreFlawless), this.caught ? 'Done' : 'Never seen'); g.cleared(); }
  }
  retry() {
    const p = this.g.p; Object.assign(p, this.home, { vx: 0, vz: 0, speed: 0, act: null, y: this.L.floorAt(this.home.x, this.home.z) }); this.alert = 0; this.lure = null; this.lureCd = 0; this.place();
    for (const a of this.crew) if (a.pts) { if (dist2(a, p) < 10) { a.x = a.pts[1].x; a.z = a.pts[1].z; a.leg = 0; a.yaw = yawTo(p.x, p.z, a.x, a.z); } a.pause = 2.5; }
  }
}

// ---------------------------------------------------------------- fighting
const MOVES = { fists: ['jab', 'cross', 'hook'], club: ['slash', 'slash2', 'heavy'], blade: ['slash', 'slash2', 'lunge'], razor: ['slash', 'slash2', 'lunge'] };
const HEAVY = { fists: 'kick', club: 'heavy', blade: 'heavy', razor: 'heavy' };
// What each kind of foe asks of the player.
//   grunt presses, brute slams the ground, lancer charges in a line, guard blocks light blows
const BOSS = {
  julian: { moves: ['strike'], gear: null, weak: 1 },
  vixus: { moves: ['strike', 'strike', 'charge'], gear: null },
  pax: { moves: ['strike', 'slam', 'charge', 'slam'], gear: 'axe', shield: 1, guard: 1 },
  cassius: { moves: ['strike', 'flurry', 'charge', 'flurry'], gear: 'ionBlade', guard: 1 },
  novas: { moves: ['strike', 'charge', 'slam'], gear: 'pulseSpear', guard: 1 },
  apollo: { moves: ['charge', 'slam', 'strike', 'volley'], gear: 'pulseSpear' },
  mercury: { moves: ['flurry', 'charge', 'flurry', 'volley'], gear: 'razor' },
  jupiter: { moves: ['slam', 'strike', 'charge', 'volley', 'flurry'], gear: 'axe', guard: 1 },
};
export function armOf(who, arm, ch) {
  if (arm === 'fists') return null;
  if (who === 'darrow') return arm === 'razor' ? 'razor' : arm === 'club' ? (ch >= 30 ? 'slingBlade' : 'club') : 'slingBlade';
  if (BOSS[who]?.gear) return BOSS[who].gear;
  if (who === 'gray') return 'pike';
  if (who === 'sevro' || who === 'tactus') return arm === 'razor' ? 'razor' : arm === 'club' ? 'knife' : 'sword';
  return arm === 'razor' ? 'razor' : arm === 'club' ? 'club' : 'sword';
}
const list = v => (v ? String(v).split(',') : []);

export class Fight {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'fight'; this.t = 0; this.over = false; this.props = []; this.crew = []; this.key = 0; this.zones = []; this.zid = 0;
    this.arm = s.arm || 'fists'; this.A = g.L.arena; this.sky = s.sky ? g.L.floorAt(this.A.x, this.A.z) + T.skyM : null;
    this.waves = s.waves || 1; this.wave = 0; this.per = s.n || 0; this.hits = 0; this.fury = 0; this.coop = !!s.coop; this.shared = 0;
    this.floor = s.stop || (s.lose ? 0.55 : 0);
    this.duel = !!s.boss && !this.per;
    const p = g.p; p.pose = null; p.gear = armOf('darrow', this.arm, g.ch); p.air = !!s.sky; p.fists = this.arm === 'fists'; p.horse = null;
    if (s.sky) p.body = 'armor';
    this.total = 0;
    for (let w = 0; w < this.waves; w++) this.total += this.per * this.gruntHp;
    if (s.boss) this.total += this.bossHp * (1 - this.floor);
    this.dealt = 0;
    const allies = list(s.allies);
    this.allies = allies.map((w, i) => this.add(w, { role: 'ally', i, gear: armOf(w, this.arm, g.ch), body: g.castBody(w) }));
    if (this.coop) this.guides = this.allies;
    this.retry();
  }
  get gruntHp() { return (this.s.boss ? T.foeHp : this.s.hp || T.foeHp) * (this.per === 1 ? 5 : this.per <= 3 && !this.s.boss ? 1.6 : 1); }
  get bossHp() { return Math.max(T.bossMinHp, (this.s.hp || T.bossHp) * T.bossHpK) * (this.floor ? 1 / (1 - this.floor) * 0.8 : 1); }
  add(who, o) { const a = this.g.actor(who, { x: this.A.x, z: this.A.z }, { temp: true, kx: 0, kz: 0, combat: true, air: !!this.s.sky, fists: !o.gear, ...o }); this.crew.push(a); return a; }
  ground(a) { a.y = this.sky ?? this.g.L.floorAt(a.x, a.z); }
  put(a, ang, r) {
    a.x = this.A.x + Math.sin(ang) * r; a.z = this.A.z + Math.cos(ang) * r;
    if (this.sky === null) this.g.confine(a);
    this.ground(a);
  }
  keep(a) {
    const dx = a.x - this.A.x, dz = a.z - this.A.z, d = Math.hypot(dx, dz);
    if (d > this.A.r) { a.x = this.A.x + dx / d * this.A.r; a.z = this.A.z + dz / d * this.A.r; }
    if (this.sky === null) this.g.confine(a);
    this.ground(a);
  }

  spawn() {
    const s = this.s, last = this.wave === this.waves - 1, R = this.A.r;
    // clear the fallen of earlier waves
    for (const a of this.crew) if (a.dead) a.gone = true;
    this.crew = this.crew.filter(a => !a.gone); this.g.actors = this.g.actors.filter(a => !a.gone);
    const n = this.coop && this.g.humans ? Math.min(7, this.per + this.g.humans) : this.per;
    for (let i = 0; i < n; i++) {
      let kind = 'grunt';
      if (s.foe !== 'narol' && s.foe !== 'dummy' && n >= 3) kind = i === 2 ? 'brute' : i === 3 || (i === 1 && this.arm !== 'fists' && this.wave > 0) ? 'lancer' : i === 4 ? 'guard' : 'grunt';
      const who = s.foe === 'dummy' ? 'dummy' : troop(s.foe, kind === 'brute' || kind === 'guard' ? 2 : i % 2);
      let gear = armOf(who, this.arm === 'razor' ? 'blade' : this.arm, this.g.ch);
      if (kind === 'lancer' && gear) gear = 'spear';
      if (kind === 'brute' && gear && who !== 'gray') gear = this.arm === 'club' ? 'club' : 'axe';
      const hp = this.gruntHp * (kind === 'brute' ? 1.3 : 1) * (this.g.quick > 1 ? 0.4 : 1);
      const a = this.add(who, { role: 'foe', kind, i, gear, shield: kind === 'guard', hp, max: hp, min: s.boss ? 0 : hp * this.floor, scale: kind === 'brute' ? 1.1 : undefined });
      this.put(a, Math.PI + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2.2), R * 0.75);
      this.ready(a);
    }
    if (s.boss && last) {
      const B = BOSS[s.boss] || { moves: ['strike', 'slam', 'charge'] }, hp = this.bossHp * (this.g.quick > 1 ? 0.4 : 1);
      const a = this.boss = this.add(s.boss, { role: 'foe', kind: 'boss', boss: true, i: 9, B, gear: this.arm === 'fists' ? null : B.gear || 'sword', shield: !!B.shield, hp, max: hp, min: hp * this.floor, mi: 0 });
      if (this.coop) a.name = 'Garrison captain';
      this.put(a, Math.PI, R * 0.6); this.ready(a);
      if (!this.duel) this.g.emit('boss', { a });
    }
  }
  ready(a) { Object.assign(a, { st: 'wait', stT: 0, act: null, actT: 0, kx: 0, kz: 0, combat: true, poise: 0, cool: 0.8 + (a.i % 4) * 0.5 }); a.yaw = yawTo(a.x, a.z, this.g.p.x, this.g.p.z); }

  retry() {
    const p = this.g.p;
    for (const a of this.crew) if (a.role === 'foe') a.gone = true;
    this.crew = this.crew.filter(a => !a.gone); this.g.actors = this.g.actors.filter(a => !a.gone);
    this.put(p, 0, this.A.r * 0.45);
    Object.assign(p, { vx: 0, vz: 0, act: null, actT: 0, yaw: Math.PI, speed: 0, combat: true, slow: false });
    this.hp = T.hp; this.inv = 1; this.cd = 0; this.hcd = 0; this.buf = 0; this.queued = null; this.since = 9; this.token = 1.2; this.first = FEEL.firstMiss && !this.s.lose;
    this.combo = -1; this.comboT = 0; this.counter = 0; this.zones = []; this.gapT = 0; this.boss = null; this.dealt = this.wave * this.per * this.gruntHp; this.streak = 0;
    this.allies.forEach((a, i) => { this.put(a, (i - (this.allies.length - 1) / 2) * 0.7 + (this.allies.length === 1 ? 0.5 : 0), this.A.r * 0.5); Object.assign(a, { act: null, actT: 0, cool: 1 + i * 0.4, yaw: Math.PI, combat: true }); });
    this.spawn();
  }
  get alive() { return this.crew.filter(a => a.role === 'foe' && !a.dead); }
  get progress() {
    if (this.over) return 1;
    const u = clamp(this.dealt / (this.total * (this.g.quick > 1 ? 0.4 : 1) || 1), 0, 1);
    return this.s.lose ? Math.max(u, clamp(1 - this.hp / T.hp, 0, 1) * 0.95) : u;
  }
  heal(n) { this.hp = Math.min(T.hp, this.hp + n); }
  rally(n) { this.heal(n); this.gain(n); }
  // A defender felled by another player in the shared siege.
  credit(n = 1) {
    if (!this.coop || this.over) return;
    for (let i = 0; i < n; i++) { const a = this.alive.find(f => !f.boss); if (a) { this.dealt += a.hp; this.fell(a, true); } else if (this.boss && !this.boss.dead) this.damage(this.boss, this.boss.max * 0.08, { ally: true }); }
  }

  pick(I, range) {
    const p = this.g.p, c = Math.cos(I.yaw), s = Math.sin(I.yaw), wx = I.mz * s - I.mx * c, wz = I.mz * c + I.mx * s, steer = Math.hypot(wx, wz) > 0.3;
    const face = steer ? Math.atan2(wx, wz) : p.yaw;
    let best = null, bs = 1e9;
    for (const a of this.alive) {
      const d = dist2(a, p); if (d > range) continue;
      const off = Math.abs(wrap(yawTo(p.x, p.z, a.x, a.z) - face)), sc = d + off * (steer ? 2.5 : 1) - (a === this.target ? 0.8 : 0);
      if (sc < bs) { bs = sc; best = a; }
    }
    return best;
  }

  attack(I, heavy) {
    const g = this.g, p = g.p;
    if (heavy && this.fury >= 100) return this.unleash();
    if (heavy) { this.hcd = T.heavyCooldownS; this.combo = -1; }
    else this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0;
    this.heavy = heavy; this.dur = heavy ? T.heavyS : T.comboS[this.combo]; this.lead = heavy ? T.heavyLeadS : T.strikeLeadS;
    const a = this.target = this.pick(I, FEEL.magnetism ? T.magnetRangeM : T.reachM);
    if (a) p.yaw = yawTo(p.x, p.z, a.x, a.z);
    else if (Math.hypot(I.mx, I.mz) > 0.3) { const c = Math.cos(I.yaw), s = Math.sin(I.yaw); p.yaw = Math.atan2(I.mz * s - I.mx * c, I.mz * c + I.mx * s); }
    Object.assign(p, { act: 'strike', actT: 0, key: ++this.key, move: heavy ? HEAVY[this.arm] : MOVES[this.arm][this.combo] });
    this.landed = false; this.comboT = this.dur + T.comboKeepS;
    g.emit('swing', { heavy, arm: this.arm });
  }
  unleash() {
    const g = this.g, p = g.p; this.fury = 0; this.inv = 1.2; this.heavy = true; this.landed = true; this.dur = 0.6; this.target = null;
    Object.assign(p, { act: 'strike', actT: 0, key: ++this.key, move: 'heavy' });
    g.emit('fury', { x: p.x, y: p.y, z: p.z }); g.add(T.scorePerfect * 2, g.ch >= 30 ? "Reaper's fury" : 'Fury unleashed');
    this.heal(15);
    for (const a of this.alive) if (dist2(a, p) < T.furyM) this.damage(a, T.furyDamage * (a.boss ? 0.8 : 1), { heavy: true, fury: true });
  }

  step(dt, I) {
    const g = this.g, p = g.p;
    for (const a of this.crew) { a.actT += dt; if (a.dead) { a.x += a.kx * dt; a.z += a.kz * dt; a.kx = damp(a.kx, 0, 6, dt); a.kz = damp(a.kz, 0, 6, dt); this.keep(a); if (this.sky !== null) { a.drop = (a.drop || 0) + dt * 12; a.y -= a.drop; } } }
    p.actT += dt;
    if (this.over) { this.endT -= dt; if (p.act === 'strike' && p.actT > 0.6) p.act = null; if (this.endT <= 0 && !this.sent) { this.sent = true; g.cleared(); } return; }
    this.t += dt; this.inv -= dt; this.cd -= dt; this.hcd -= dt; this.buf -= dt; this.since += dt; this.comboT -= dt; this.counter -= dt; p.combat = true;

    // ---- the player
    if (I.actP || I.useP) {
      if (I.useP && this.hcd > 0 && this.fury < 100) g.emit('deny');
      else { this.buf = FEEL.buffer ? T.bufferMs / 1000 : dt; this.queued = I.useP ? 'heavy' : 'light'; }
    }
    const free = !p.act || (p.act === 'strike' && p.actT > this.dur * T.cancelFrac) || (p.act === 'hurt' && p.actT > 0.3) || (p.act === 'roll' && p.actT > T.dodgeS * 0.8);
    if (I.altP && this.cd <= 0 && p.act !== 'roll') {
      const c = Math.cos(I.yaw), s = Math.sin(I.yaw); let dx = I.mz * s - I.mx * c, dz = I.mz * c + I.mx * s;
      if (Math.hypot(dx, dz) < 0.2) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); }
      const l = Math.hypot(dx, dz); this.rx = dx / l; this.rz = dz / l;
      Object.assign(p, { act: 'roll', actT: 0, yaw: Math.atan2(dx, dz) }); this.cd = T.dodgeS + T.dodgeCooldownS; this.since = 0; g.emit('dodge');
    } else if (this.buf > 0 && free) { this.buf = 0; this.attack(I, this.queued === 'heavy'); }

    if (p.act === 'roll') {
      const v = T.dodgeMps * (1.25 - p.actT / T.dodgeS * 0.5);
      p.x += this.rx * v * dt; p.z += this.rz * v * dt; p.speed = 0;
      if (p.actT > T.dodgeS) { p.act = null; p.vx = this.rx * 3; p.vz = this.rz * 3; }
    } else if (p.act === 'strike') {
      p.vx = p.vz = p.speed = 0;
      const a = this.target;
      if (a && !a.dead && !this.landed) { const d = dist2(a, p); p.yaw = yawTo(p.x, p.z, a.x, a.z); if (d > 1.5) { const st = Math.min(d - 1.5, T.lungeMps * dt); p.x += (a.x - p.x) / d * st; p.z += (a.z - p.z) / d * st; } }
      if (!this.landed && p.actT >= this.lead) {
        this.landed = true;
        const base = this.heavy ? T.heavyDamage : T.comboDamage[this.combo], crit = this.counter > 0, dmg = base * (crit ? T.counterK : 1);
        let any = false;
        for (const f of this.alive) {
          const d = dist2(f, p);
          if (f === a ? d < T.reachM + 0.8 : d < T.reachM && Math.abs(wrap(yawTo(p.x, p.z, f.x, f.z) - p.yaw)) < (this.heavy ? 1.6 : 0.9)) { this.damage(f, f === a ? dmg : dmg * 0.6, { heavy: this.heavy || this.combo === 2, brk: this.heavy || crit, crit }); any = true; }
        }
        if (any) { this.counter = 0; this.gain(T.furyPerHit * (this.heavy ? 1.5 : 1)); }
      }
      if (p.actT > this.dur) p.act = null;
    } else if (p.act === 'hurt') { p.speed = 0; if (p.actT > 0.35) p.act = null; }
    else if (this.sky !== null) {
      const c = Math.cos(I.yaw), s = Math.sin(I.yaw), wx = I.mz * s - I.mx * c, wz = I.mz * c + I.mx * s, v = T.fightMps * 1.4;
      p.vx = damp(p.vx, wx * v, 8, dt); p.vz = damp(p.vz, wz * v, 8, dt); p.x += p.vx * dt; p.z += p.vz * dt; p.speed = Math.hypot(p.vx, p.vz);
      const f = this.alive[0]; if (f) p.yaw = turn(p.yaw, yawTo(p.x, p.z, f.x, f.z), 8, dt);
    } else walk(g, p, dt, I.mx, I.mz, I.yaw, T.fightMps);
    this.keep(p);

    // ---- foes
    this.token -= dt;
    const alive = this.alive;
    let busy = alive.filter(a => a.st === 'wind' || a.st === 'close' || a.st === 'rush').length;
    const tokens = this.hp < 35 ? 1 : T.tokens;
    for (const a of alive) {
      a.stT += dt; a.cool -= dt; a.x += a.kx * dt; a.z += a.kz * dt; a.kx = damp(a.kx, 0, 8, dt); a.kz = damp(a.kz, 0, 8, dt);
      const d = dist2(a, p) || 0.01, to = yawTo(a.x, a.z, p.x, p.z); a.speed = 0;
      const go = (sp, side = 0) => { const ux = (p.x - a.x) / d, uz = (p.z - a.z) / d; a.x += (ux * sp - uz * side) * dt; a.z += (uz * sp + ux * side) * dt; a.speed = Math.abs(sp) + Math.abs(side); };
      const sp = T.foeMps * (a.boss ? 1.2 : a.kind === 'brute' ? 0.8 : 1) * (this.sky !== null ? 1.5 : 1);
      if (a.st === 'wait') {
        a.yaw = turn(a.yaw, to, 6, dt);
        const hold = Math.min(a.boss ? 3.2 : a.kind === 'lancer' ? 7 : 5, this.A.r * 0.8);
        go(d > hold + 0.8 ? sp : d < hold - 1.2 ? -1.8 : 0, a.boss ? 0.8 : a.i % 2 ? 1.2 : -1.2);
        if (a.cool <= 0 && (a.boss || (busy < tokens && this.token <= 0 && d < 14))) {
          a.mv = a.boss ? a.B.moves[a.mi++ % a.B.moves.length] : a.kind === 'brute' ? 'slam' : a.kind === 'lancer' ? 'charge' : 'strike';
          if (a.mv === 'charge' && d < 3.5) a.mv = 'strike';
          a.st = 'close'; a.stT = 0; a.flurry = a.mv === 'flurry' ? 2 : 0; busy++; this.token = T.tokenGapS;
        }
      } else if (a.st === 'close') {
        a.yaw = turn(a.yaw, to, 8, dt);
        const reach = a.mv === 'charge' || a.mv === 'volley' ? T.chargeM : a.mv === 'slam' ? 3.2 : 2.5;
        if (d < reach) this.windUp(a);
        else { go(sp * 1.35); if (a.stT > 4) { a.st = 'wait'; a.cool = 1; } }
      } else if (a.st === 'wind') {
        if (a.stT < a.wind * (a.mv === 'charge' ? 0.5 : 0.6)) a.yaw = turn(a.yaw, to, 5, dt);
        if (a.stT >= a.wind) this.release(a, d, to);
      } else if (a.st === 'rush') {
        const v = T.chargeM / 0.35; a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt;
        if (!a.struck && dist2(a, p) < 1.6) { a.struck = true; this.land(a, true, (a.boss ? T.bossDamage : T.foeDamage) * 1.2); }
        if (a.stT > 0.35) { a.st = 'rec'; a.stT = 0; if (!a.struck) this.land(a, dist2(a, p) < 4 ? null : false, 0); }
      } else if (a.st === 'rec' || a.st === 'stag' || a.st === 'guard') {
        if (a.st === 'guard') a.yaw = turn(a.yaw, to, 8, dt);
        const len = a.st === 'stag' ? a.stagT || T.staggerS : a.st === 'guard' ? T.guardS : T.foeRecoverS * (a.boss ? (a.B.weak ? 1.3 : 0.85) : 1);
        if (a.st === 'rec' && a.stT > 0.4) a.act = null;
        if (a.stT > len) { if (a.st === 'guard') a.poise = 0; a.st = 'wait'; a.act = null; a.cool = a.boss ? (this.s.lose ? 0.2 : 0.6) : 1 + g.r() * 1.5; }
      }
      for (const b of alive) if (b !== a) { const e = dist2(a, b); if (e < 1.3 && e > 0) { a.x += (a.x - b.x) / e * (1.3 - e) * 0.5; a.z += (a.z - b.z) / e * (1.3 - e) * 0.5; } }
      if (d < 0.9 && a.st !== 'rush' && p.act !== 'roll') { a.x -= (p.x - a.x) / d * (0.9 - d); a.z -= (p.z - a.z) / d * (0.9 - d); }
      this.keep(a);
      if (g.failed || this.over) return;
    }

    // ---- bolts called down by Proctors
    for (const z of this.zones) {
      z.t += dt;
      if (z.t >= z.warn && !z.hit) { z.hit = true; g.emit('bolt', { x: z.x, y: z.y, z: z.z, r: z.r }); if (dist2(z, p) < z.r * T.hurtK + 0.4) this.land(z.by, true, T.bossDamage); }
    }
    this.zones = this.zones.filter(z => z.t < z.warn + 0.3);
    if (g.failed || this.over) return;

    // ---- allies keep some of the crowd busy
    for (const a of this.allies) {
      if (this.coop) a.hidden = g.humans >= 2;
      if (a.hidden) continue;
      a.cool -= dt;
      const foes = this.alive; if (!foes.length) { a.speed = 0; if (a.actT > 0.5) a.act = null; continue; }
      const f = a.foe && !a.foe.dead ? a.foe : (a.foe = foes.filter(q => !q.boss).sort((u, v) => dist2(u, a) - dist2(v, a))[a.i % Math.max(1, Math.min(2, foes.length))] || foes[0]);
      const d = dist2(a, f) || 0.01; a.yaw = turn(a.yaw, yawTo(a.x, a.z, f.x, f.z), 8, dt); a.speed = 0;
      if (a.act && a.actT > 0.5) a.act = null;
      if (!a.act && d > 1.9) { a.speed = T.fightMps; a.x += (f.x - a.x) / d * a.speed * dt; a.z += (f.z - a.z) / d * a.speed * dt; }
      else if (!a.act && a.cool <= 0) {
        a.cool = T.allyEveryS * (0.8 + g.r() * 0.5); Object.assign(a, { act: 'strike', actT: 0, key: ++this.key, move: MOVES[a.gear ? 'blade' : 'fists'][this.key % 3] });
        // the last blow belongs to the player
        if (f.hp - T.allyDamage > f.min + (f.boss ? f.max * 0.3 : 0) || (!f.boss && foes.length > 1)) this.damage(f, T.allyDamage * (f.boss ? 0.5 : 1), { ally: a });
      }
      this.keep(a);
      if (this.over) return;
    }

    // ---- next wave
    if (!this.alive.length) {
      if (this.wave < this.waves - 1) {
        if (!this.gapT) { this.gapT = T.waveGapS; this.heal(T.waveHeal); g.emit('wave', { n: this.wave + 2, of: this.waves }); }
        else if ((this.gapT -= dt) <= 0) { this.gapT = 0; this.wave++; this.spawn(); this.token = 1.2; }
      } else this.finish();
    }
  }

  gain(n) { const was = this.fury; this.fury = Math.min(100, this.fury + n); if (was < 100 && this.fury >= 100) this.g.emit('furyReady'); }

  windUp(a) {
    const g = this.g, p = g.p, k = g.wind * (a.B?.weak ? 1.25 : 1) * (this.s.lose ? 0.8 : 1);
    a.st = 'wind'; a.stT = 0; a.struck = false; a.stubborn = false;
    a.wind = (a.mv === 'slam' ? T.slamWindS : a.mv === 'charge' ? T.chargeWindS : a.mv === 'volley' ? 0.6 : a.mv === 'flurry' ? T.bossWindS * (a.flurry < 2 ? 0.6 : 0.9) : a.boss ? T.bossWindS : T.windS) * k;
    const move = a.mv === 'slam' ? 'heavy' : a.mv === 'charge' ? 'lunge' : a.mv === 'volley' ? 'raise' : a.gear ? (a.key % 2 ? 'slash' : 'slash2') : ['cross', 'hook', 'kick'][this.key % 3];
    Object.assign(a, { act: 'wind', actT: 0, key: ++this.key, move });
    a.tx = p.x; a.tz = p.z;
    if (a.mv === 'slam') { a.tx = a.x + Math.sin(a.yaw) * 1.2; a.tz = a.z + Math.cos(a.yaw) * 1.2; a.rad = T.slamM * (a.boss ? 1 : 0.8); }
    g.emit('wind', { x: a.x, z: a.z, mv: a.mv });
  }
  release(a, d, to) {
    const g = this.g, p = g.p, base = a.boss ? T.bossDamage * (a.B.weak ? 0.6 : 1) : T.foeDamage;
    Object.assign(a, { act: 'strike', actT: 0 });
    if (a.mv === 'charge') { a.st = 'rush'; a.stT = 0; g.emit('rush', { a }); return; }
    a.st = 'rec'; a.stT = 0;
    if (a.mv === 'slam') {
      g.emit('slam', { x: a.tx, y: a.y, z: a.tz, r: a.rad });
      const e = Math.hypot(p.x - a.tx, p.z - a.tz); this.land(a, e < a.rad * T.hurtK + 0.5 ? true : e < a.rad + 2.5 ? null : false, T.slamDamage * (a.boss ? 1 : 0.75));
    } else if (a.mv === 'volley') {
      for (let i = 0; i < 3; i++) {
        const ang = g.r() * 6.28, r = i ? 3.5 : 0, z = { id: ++this.zid, x: p.x + Math.sin(ang) * r, z: p.z + Math.cos(ang) * r, r: 2.6, t: -i * 0.25, warn: 1.1 * g.wind, by: a };
        this.ground(z); this.zones.push(z);
      }
      g.emit('volley');
    } else {
      const hit = d < 3.1 && Math.abs(wrap(to - a.yaw)) < 1.1;
      this.land(a, hit ? true : d < 5 ? null : false, base * (a.mv === 'flurry' ? 0.7 : 1));
      if (a.flurry > 0 && !g.failed && !this.over) { a.flurry--; this.windUp(a); }
    }
  }
  // hit: true lands, null was narrowly avoided, false was nowhere near
  land(a, hit, n) {
    const g = this.g, p = g.p;
    if (hit === false) { g.emit('whiff'); return; }
    if (this.since < T.perfectDodgeS + T.dodgeS * 0.5) {
      this.since = 9; this.counter = T.counterS; g.add(T.scorePerfect * 2, 'Perfect dodge'); g.stats.perfect++; this.heal(8); this.gain(T.furyPerPerfect); g.slow(0.45); g.emit('perfect'); return;
    }
    if (!hit || p.act === 'roll' || this.inv > 0) { g.emit('whiff'); return; }
    if (this.first) { this.first = false; g.emit('whiff'); return; }
    this.hurt(n);
  }

  damage(a, n, o = {}) {
    const g = this.g, p = g.p, from = o.ally || p;
    if (a.dead || this.over) return;
    if (!o.ally && !o.fury) {
      const guarded = a.st === 'guard' || (a.kind === 'guard' && (a.st === 'wait' || a.st === 'close'));
      if (guarded && !o.brk) {
        a.poise++; g.emit('block', { a, x: a.x, y: a.y, z: a.z }); g.stop(30);
        if (a.kind === 'guard' && a.poise > 4) { a.poise = 0; a.st = 'stag'; a.stT = 0; a.stagT = 0.8; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); }
        else if (a.kind === 'guard') { a.st = 'guard'; a.stT = T.guardS - 0.5; a.act = 'block'; a.actT = 0; }
        return;
      }
      if (guarded) { g.emit('break', { a, x: a.x, y: a.y, z: a.z }); g.add(T.scorePerfect, 'Guard broken'); a.st = 'stag'; a.stT = 0; a.stagT = 1.1; a.poise = 0; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); }
    }
    if (this.s.lose && !o.ally) n *= 0.9;
    const before = a.hp; a.hp = Math.max(a.min, a.hp - n); this.dealt += before - a.hp;
    const d = dist2(a, from) || 1, kb = T.knockMps * (o.fury ? 2.4 : o.heavy ? 1.6 : 0.8) * (a.boss || a.kind === 'brute' ? 0.4 : 1) * (o.ally ? 0.4 : 1);
    if (a.st !== 'rush') { a.kx = (a.x - from.x) / d * kb; a.kz = (a.z - from.z) / d * kb; }
    if (a.hp <= a.min + 0.01) {
      if (this.s.lose) { this.dealt = this.total; this.defeat(); return; }
      this.fell(a, !!o.ally);
      return;
    }
    if (o.ally) { g.emit('clash', { a, x: a.x, y: a.y, z: a.z }); if (!a.boss && a.st === 'wait') { a.st = 'stag'; a.stT = 0; a.stagT = 0.3; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); } return; }
    this.streak++;
    g.stop(o.heavy ? T.heavyStopMs : T.hitStopMs); g.emit('hit', { a, x: a.x, y: a.y, z: a.z, heavy: !!o.heavy, crit: !!o.crit, arm: this.arm });
    if (a.st === 'stag' && a.stT === 0) return;
    a.poise++;
    if (a.boss) {
      // bosses shrug off most blows, answer a flurry with a guard, and reel from a heavy one
      if (o.fury || (o.brk && a.st !== 'wind' && a.st !== 'rush') || (a.B.weak && a.st !== 'wind')) { a.st = 'stag'; a.stT = 0; a.stagT = o.fury ? 1.2 : 0.6; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); }
      else if (a.poise >= T.guardHits && (a.st === 'wait' || a.st === 'rec' || a.st === 'close')) {
        a.poise = 0;
        if (a.B.guard && !this.s.lose && g.r() < 0.6) { a.st = 'guard'; a.stT = 0; a.act = 'block'; a.actT = 0; g.emit('guardUp', { a }); }
        else { a.mv = a.B.moves.includes('slam') ? 'slam' : 'strike'; a.flurry = 0; this.windUp(a); }
      }
    } else if (a.kind === 'brute' && !o.heavy) { /* brutes keep coming */ }
    else if (!o.heavy && a.poise > 3 && a.st !== 'wind' && a.st !== 'rush') { a.poise = 0; a.mv = 'strike'; a.flurry = 0; this.windUp(a); a.stubborn = true; }
    else if (a.st !== 'rush' && (a.st !== 'wind' || o.heavy || (a.mv === 'strike' && !a.stubborn && a.stT < a.wind * 0.5))) { a.st = 'stag'; a.stT = 0; a.stagT = o.heavy ? 0.7 : T.staggerS; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); }
  }
  fell(a, byAlly) {
    const g = this.g;
    a.dead = true; a.combat = false; a.st = 'down';
    const yields = !this.s.boss && this.floor > 0 || (a.boss && (this.floor > 0 || this.s.mercy));
    if (yields) { a.act = null; a.pose = 'kneel'; a.kx = a.kz = 0; }
    else Object.assign(a, { act: 'down', actT: 0, slow: !!a.boss });
    if (!byAlly) { g.stop(T.killStopMs); g.add(a.boss ? T.scoreBoss : T.scoreFoe, a.boss ? 'Victory' : yields ? 'Yields' : 'Foe down'); g.stats.foes++; this.gain(10); }
    else g.add(T.scoreFoe / 2);
    g.emit('kill', { a, x: a.x, y: a.y, z: a.z, ally: byAlly, yields, boss: !!a.boss, arm: this.arm });
    if (!this.alive.length && this.wave === this.waves - 1) this.finish();
  }
  finish() {
    if (this.over) return;
    const g = this.g; this.over = true; this.endT = 1.6; this.zones = [];
    if (!this.s.mercy) g.slow(T.slowMoS);
    g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless), this.hits ? null : 'Untouched');
  }
  defeat() {
    const g = this.g, p = g.p; this.over = true; this.endT = 2; this.hp = 0; this.zones = [];
    Object.assign(p, { act: 'down', actT: 0, slow: true, combat: false });
    for (const a of this.alive) { a.act = null; a.st = 'wait'; }
    g.emit('hurt', { n: 30, kind: 'blow', x: p.x, y: p.y, z: p.z }); g.add(T.scoreClear / 2);
  }
  hurt(n) {
    const g = this.g, p = g.p; n *= this.s.lose ? 1.1 : g.hurt; this.hits++; this.streak = 0;
    if (FEEL.lastStand && !this.s.lose && this.hp > T.lastStandFrac * 100 && this.hp - n <= 0) n = this.hp - 5;
    this.hp -= n; this.inv = T.mercyS * 0.6; Object.assign(p, { act: 'hurt', actT: 0, key: ++this.key });
    if (this.hp <= 0) {
      if (this.s.lose) return this.defeat();
      g.emit('hurt', { n, kind: 'blow', x: p.x, y: p.y, z: p.z });
      if (g.god) this.hp = 40; else { this.hp = 0; p.act = 'down'; p.actT = 0; g.fail(this.duel ? 'Beaten in the duel' : 'Overwhelmed'); }
      return;
    }
    g.emit('hurt', { n, kind: 'blow', x: p.x, y: p.y, z: p.z });
  }
}

// ---------------------------------------------------------------- parley
export const TEMPERS = {
  eo: ['Unbending', 'Believes in more than survival. Meet her hope with your own.'],
  dancer: ['Patient', 'Tests everyone. Look past the obvious move.'],
  matteo: ['Exacting', 'Wants the poise of a Peerless: pride without bluster.'],
  clerk: ['Suspicious', 'The machine reads your pulse. Stay calm and stay in character.'],
  fitchner: ['Contrary', 'Mocks the eager and respects the stubborn.'],
  cassius: ['Proud', 'Honour and family come first. Never shame him.'],
  mustang: ['Shrewd', 'Sees through flattery. Offer something real.'],
  titus: ['Brutal', 'Understands only strength.'],
  tamara: ['Wary', 'Trusts no one. Show her what she gains.'],
  novas: ['Haughty', 'Expects you to kneel. Do not give him the satisfaction.'],
  apollo: ['Vain', 'A god who loves an audience. Keep him talking.'],
  jackal: ['Cold', 'Every courtesy hides a knife. Watch what he wants.'],
  augustus: ['Ruthless', 'Values ambition and despises weakness.'],
};
const TELLS = {
  hard: ['is testing whether you will bend. Stand your ground.', 'respects only nerve. Answer with steel.', 'waits to see fear. Give them none.'],
  soft: ['has lowered their guard a little. Be gentle.', 'needs an ally more than a rival just now.', 'is listening for honesty. Speak from the heart.'],
  sly: ['is playing a game of their own. Play along, sideways.', 'expects the obvious answer. Sidestep it.', 'watches for a slip. Keep your cards close.'],
  calm: ['wants to rattle you. Stay level.', 'is weighing your judgment. Think before you speak.', 'leaves a gap. Fill it carefully.'],
  quiet: ['is baiting you. Let your actions answer.', 'has said enough. Show, rather than tell.'],
};
const tone = o => (!o.say ? 'quiet' : /fierce|command|angry|proud|resolve|scorn|triumph/.test(o.say.e) ? 'hard' : /warm|tender|sad|joy|plead|grief/.test(o.say.e) ? 'soft' : /sly|wry|smug|laugh|cold/.test(o.say.e) ? 'sly' : 'calm');

export class Parley {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'parley'; this.i = -1; this.score = 0; this.need = s.need || 1; this.streak = 0; this.over = false; this.log = [];
    this.insight = Math.min(T.insightMax, T.insight + (g.insight || 0)); this.tries = 0; this.read = false;
    this.temper = TEMPERS[s.with] || TEMPERS.dancer;
    this.me = g.me;
  }
  get round() { return this.s.rounds[this.i]; }
  get progress() { return clamp(this.i / this.s.rounds.length, 0, 1); }
  get tell() { const r = this.round; if (!r) return ''; if (this.s.remote) return 'Look past the frame of the question.'; const good = r.o.find(o => o.g > 0) || r.o[0], L = TELLS[tone(good)]; return L[hashStr(r.q.id) % L.length]; }
  // Options in a fixed but unpredictable order.
  order() { const r = rng(hashStr(this.round.q.id) + this.tries), o = this.round.o.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = r.int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  advance() { this.i++; this.read = false; return this.i < this.s.rounds.length; }
  useInsight() { if (this.read || this.insight <= 0) { this.g.emit('deny'); return false; } this.insight--; this.read = true; this.g.emit('insight'); return true; }
  choose(i) {
    const o = this.round.o[i]; if (!o) return null;
    this.log.push(o.g);
    if (o.g > 0) { this.score++; this.streak++; this.g.add(T.scoreGood * (this.read ? 0.5 : 1) + (this.streak - 1) * 50, this.streak > 1 ? `Well judged ×${this.streak}` : 'Well judged'); this.g.stats.good++; if (this.streak % 3 === 0) this.insight = Math.min(T.insightMax, this.insight + 1); }
    else if (o.g < 0) this.streak = 0;
    this.g.emit(o.g > 0 ? 'right' : o.g < 0 ? 'wrong' : 'even');
    const lines = [];
    if (o.say) lines.push(o.say);
    if (o.r.length) lines.push(...o.r); else if (o.g < 0 && this.s.no) lines.push(this.s.no);
    return lines;
  }
  get won() { return this.score >= this.need; }
  reset() { this.i = -1; this.score = 0; this.streak = 0; this.log = []; this.tries++; this.insight = Math.max(this.insight, 1); }
}
