// Smaller games inside a scene: tasks of timing and balance, stealth, a fight, and talk.
import { T, FEEL } from './tuning.js';
import { clamp, damp, wrap, turn, dist2, rng, hashStr } from './util.js';
import { yawTo } from './world.js';

// ---------------------------------------------------------------- rites
// label, help, colour, and for sequences the four things answered (up, right, down, left)
export const SKINS = {
  edit: ['Edit', 'Strike out each line the recorder tries to keep.', '#ffb070', ['CUT', 'FIX', 'DROP', 'VETO']],
  plow: ['Plow', 'Hold to bear down, let go to ease off. Keep the furrow straight.', '#e0b070'],
  signal: ['Signals', 'Answer each flag the landing officer shows.', '#ffe070', ['HIGH', 'RIGHT', 'LOW', 'LEFT']],
  search: ['Search', 'Follow the unexplored category and hold it.', '#80c0ff'],
  candle: ['Blow', 'Hold to breathe in, let go to blow. Stay inside the band.', '#ffc070'],
  song: ['Song', 'Keep time with the accordion.', '#ff9a70', ['♪', '♫', '♩', '♬']],
  link: ['Link', 'Guide Minerva along the carrier and hold her steady.', '#80d0ff'],
  work: ['Work', 'Strike as the marker crosses the mark.', '#f0c080'],
  cook: ['Serve', 'Plate up as the marker crosses the mark.', '#ffa060'],
  ledger: ['Ledger', 'Enter each figure in its place.', '#d8e0a0', ['ADD', 'NEXT', 'LESS', 'BACK']],
  pump: ['Pump', 'Hold to pump, let go to recover. Keep the flow steady.', '#80c8f0'],
  chop: ['Chop', 'Swing as the marker crosses the mark.', '#c0d080'],
  rope: ['Haul', 'Hold to pull, let go to give slack. Stay inside the band.', '#e0c090'],
  letters: ['Seal', 'Fold and seal each envelope in turn.', '#f0e0c0', ['FOLD', 'TUCK', 'SEAL', 'SIGN']],
  engine: ['Engine', 'Work through the starting drill.', '#f0a060', ['SPARK', 'GAS', 'CHOKE', 'CRANK']],
  pool: ['Shoot', 'Take the shot as the marker crosses the mark.', '#80e0a0'],
  chess: ['Chess', 'Answer each of Gramp\'s moves.', '#e8d8b8', ['♔', '♖', '♙', '♘']],
  resolve: ['Decide', 'Hold to steel yourself, let go to breathe. Stay inside the band.', '#c0c8e0'],
  mend: ['Hold on', 'Hold to breathe in, let go to breathe out. Stay inside the band.', '#80f0c0'],
};

export class Rite {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'rite'; this.kind = s.kind || 'hold'; this.skin = s.skin || 'work';
    this.n = s.n || 3; this.got = 0; this.fill = 0; this.t = 0; this.misses = 0; this.r = g.r; this.wait = 0.6; this.over = false; this.collapse = 0;
    this.y = 0.3; this.vy = 0; this.band = 0.5; this.x = 0; this.dir = 1; this.mark = 0.6;
    this.cx = 0; this.cy = 0; this.tx = 0.5; this.ty = 0.3; this.seq = []; this.si = 0; this.lit = -1; this.lt = 0; this.flash = 0;
    this.next();
  }
  get progress() { return clamp((this.got + this.fill) / this.n, 0, 1); }
  get label() { return (SKINS[this.skin] || SKINS.work)[0]; }
  get help() { return (SKINS[this.skin] || SKINS.work)[1] + (this.kind === 'weave' && this.g.o.difficulty === 'story' ? ' Any press will do.' : ''); }
  get width() { return (this.kind === 'hold' ? T.holdBand : this.kind === 'beat' ? T.beatWindow : T.tuneRadius) * this.g.win * (1 + Math.min(0.5, this.misses * 0.08)); }
  next() {
    this.fill = 0; this.ph = this.r() * 6;
    if (this.kind === 'beat') this.mark = this.r.range(0.3, 0.8);
    if (this.kind === 'weave') { this.seq = Array.from({ length: T.weaveLen + Math.min(2, this.got >> 1) }, (_, i) => (this.r.int(0, 3) + i) % 4); this.si = 0; this.lit = -1; this.lt = -T.weaveGapS; }
  }
  win(perfect) {
    this.got++; this.g.add(perfect ? T.scorePerfect * 2 : T.scoreHeave * 2); if (perfect) this.g.stats.perfect++;
    this.g.emit('rite', { skin: this.skin, n: this.got, perfect });
    if (this.s.fail && this.got >= this.n) { this.collapse = 1.4; this.g.emit('collapse'); return; }
    if (this.got >= this.n) { this.over = true; this.fill = 0; this.g.add(T.scoreClear / 3); this.g.cleared(); return; }
    this.next();
  }
  miss() { this.misses++; this.g.emit('miss'); }
  step(dt, I) {
    if (this.over) return;
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 3);
    if (this.collapse > 0) { this.collapse -= dt; this.y = damp(this.y, 0, 3, dt); if (this.collapse <= 0) { this.over = true; this.g.cleared(); } return; }
    if (this.wait > 0) { this.wait -= dt; return; }
    const sp = 1 + this.got * 0.15;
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
      if (this.x > 1) { this.x = 1; this.dir = -1; } if (this.x < 0) { this.x = 0; this.dir = 1; }
      this.inside = Math.abs(this.x - this.mark) < this.width;
      if (I.actP) {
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
export class Sneak {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'sneak'; this.L = g.L; this.t = 0; this.alert = 0; this.over = false; this.crew = []; this.props = []; this.caught = 0;
    const S = this.L.sneak; this.sight = T.sightM * (this.L.indoor ? 0.75 : 1);
    this.tail = !s.tasks;
    this.tasks = S.tasks.slice(0, s.n || 3).map(([label, x, z], i) => { const o = this.L.open(x, z); return { i, label, x: o.x, z: o.z, y: this.L.floorAt(o.x, o.z), done: false, k: 0 }; });
    const p = g.p; p.pose = null;
    if (this.tail) { p.x = 0; p.z = 20; p.yaw = Math.PI; }
    else if (S.home) { const o = this.L.open(...S.home); Object.assign(p, { x: o.x, z: o.z, yaw: yawTo(o.x, o.z, this.tasks[0].x, this.tasks[0].z) }); }
    p.y = this.L.floorAt(p.x, p.z);
    this.home = { x: p.x, z: p.z, yaw: p.yaw };
    if (this.tail) { this.shadow = g.actor(S.who, { ...this.L.open(0, 28) }, { temp: true, role: 'tail' }); this.crew.push(this.shadow); }
    S.routes.slice(0, s.n || 3).forEach((r, i) => this.crew.push(this.guard(S.who, r, i)));
    if (this.L.indoor) for (const t of this.tasks) this.props.push({ m: 'recorder', x: t.x, y: t.y, z: t.z, yaw: 0, task: t });
    this.place();
  }
  guard(who, r, i) {
    const pts = r.map(([x, z]) => this.L.open(x, z));
    return this.g.actor(who, pts[0], { temp: true, role: 'guard', pts, leg: 1, pause: i * 0.7, gi: i });
  }
  place() { for (const a of this.crew) if (a.pts) { a.x = a.pts[0].x; a.z = a.pts[0].z; a.leg = 1; a.yaw = yawTo(a.x, a.z, a.pts[1].x, a.pts[1].z); } }
  get progress() { return this.tasks.filter(t => t.done).length / this.tasks.length; }
  get open() { return this.tasks.filter(t => !t.done); }

  sees(a) {
    const p = this.g.p, d = dist2(a, p), range = this.sight * (this.creep ? 0.65 : 1);
    if (d > range) return 0;
    if (d > 2 && Math.abs(wrap(yawTo(a.x, a.z, p.x, p.z) - a.yaw)) > T.sightDeg * Math.PI / 360) return 0;
    if (this.L.blocked(a.x, a.z, p.x, p.z)) return 0;
    // cover hides a crouching figure
    if (this.creep && this.hidden) return 0;
    return 1.3 - d / range;
  }

  step(dt, I) {
    if (this.over) return;
    const g = this.g, p = g.p; this.t += dt;
    this.creep = !!I.alt; p.crouch = this.creep;
    walk(g, p, dt, I.mx, I.mz, I.yaw, this.creep ? T.creepMps : I.run && !this.L.indoor ? T.runMps : T.sneakMps);
    let seen = 0;
    this.hidden = !!this.L.cover?.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < T.coverM);
    for (const a of this.crew) {
      if (a.role === 'tail') {
        // the shadow keeps pace behind and peers about
        const d = dist2(a, p), want = T.tailGapM;
        a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 3, dt);
        a.speed = d > want ? damp(a.speed, 3, 4, dt) : damp(a.speed, 0, 4, dt);
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt; g.confine(a);
        a.glance = (this.t % 8) > 5.5;
        if (a.glance && !a.told) { a.told = true; g.emit('glance'); } if (!a.glance) a.told = false;
        if (a.glance && d < 16 && !this.L.blocked(a.x, a.z, p.x, p.z) && !this.creep && !this.hidden) seen = Math.max(seen, 0.7);
        continue;
      }
      const to = a.pts[a.leg];
      if (a.pause > 0) { a.pause -= dt; a.speed = 0; a.yaw += Math.sin(this.t * 1.3 + a.gi) * 0.8 * dt; }
      else {
        const d = dist2(a, to);
        if (d < 0.4) { a.leg = 1 - a.leg; a.pause = 2; }
        else { a.yaw = turn(a.yaw, yawTo(a.x, a.z, to.x, to.z), 4, dt); a.speed = T.guardMps; a.x += (to.x - a.x) / d * a.speed * dt; a.z += (to.z - a.z) / d * a.speed * dt; }
      }
      a.y = this.L.floorAt(a.x, a.z);
      a.see = this.sees(a); seen = Math.max(seen, a.see);
    }
    const before = this.alert;
    this.alert = clamp(this.alert + (seen ? T.spotPerS * seen * g.hurt : -T.calmPerS) * dt, 0, 1);
    if (before < 0.15 && this.alert >= 0.15) g.emit('spotted');
    if (this.alert >= 1) {
      if (g.god) this.alert = 0.5;
      else { this.caught++; g.fail(this.tail ? 'Your watcher has you in plain sight' : 'You were seen'); return; }
    }
    this.near = this.open.find(t => dist2(t, p) < T.interactM) || null;
    for (const t of this.tasks) {
      if (t.done) continue;
      if (t === this.near && (I.act || I.use || this.tail)) {
        t.k += dt / (this.tail ? 0.6 : T.taskHoldS);
        if (t.k >= 1) { t.done = true; this.home = { x: p.x, z: p.z, yaw: p.yaw }; g.add(T.scoreSpot, t.label); g.emit('task', { x: t.x, y: t.y, z: t.z }); if (this.shadow) { this.alert = 0; } }
      } else t.k = Math.max(0, t.k - dt);
    }
    if (this.tasks.every(t => t.done)) { this.over = true; p.crouch = false; p.speed = 0; p.vx = p.vz = 0; g.add(T.scoreClear + (this.caught ? 0 : T.scoreFlawless), this.caught ? 'Done' : 'Never seen'); g.cleared(); }
  }
  retry() {
    const p = this.g.p; Object.assign(p, this.home, { vx: 0, vz: 0, speed: 0 }); this.alert = 0; this.place();
    for (const a of this.crew) if (a.pts && dist2(a, p) < 10) { a.x = a.pts[1].x; a.z = a.pts[1].z; a.leg = 0; a.pause = 2.5; }
    if (this.shadow) { const o = this.L.open(p.x, p.z + 14); this.shadow.x = o.x; this.shadow.z = o.z; }
  }
}

// ---------------------------------------------------------------- duel
export class Duel {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'duel'; this.t = 0; this.over = false; this.props = []; this.n = s.n || 3; this.crew = []; this.key = 0;
    const p = g.p; p.pose = null; p.gear = s.gear || 'staff'; [this.cx, this.cz] = g.L.arena || [p.x, p.z];
    this.sport = !!s.sport; this.foeHp = this.sport ? T.foeHp * 2.6 : T.foeHp * 1.4;
    for (let i = 0; i < this.n; i++) this.crew.push(g.actor(s.foe || 'loper', { x: p.x, z: p.z }, { temp: true, role: 'foe', gear: this.sport ? 'foil' : null, i }));
    // Buck fights at your side
    if (!this.sport) this.ally = g.actor('buck', { x: this.cx + 3, z: this.cz + 2 }, { temp: true, role: 'ally', kick: 3 });
    this.retry(); this.hits = 0;
  }
  retry() {
    const p = this.g.p; Object.assign(p, { x: this.cx, z: this.cz, vx: 0, vz: 0, act: null, actT: 0, yaw: Math.PI });
    this.hp = T.duelHp; this.inv = 1; this.cd = 0; this.buf = 0; this.since = 9; this.token = 1.5; this.first = FEEL.firstMiss;
    for (const a of this.crew) {
      if (a.dead) continue;
      const ang = (a.i - (this.n - 1) / 2) * 0.9, R = this.sport ? 5 : 10;
      Object.assign(a, { x: this.cx + Math.sin(ang) * R, z: this.cz - Math.cos(ang) * R, hp: this.foeHp, st: 'wait', stT: 0, act: null, actT: 0, kx: 0, kz: 0, combat: true });
      a.yaw = yawTo(a.x, a.z, p.x, p.z);
    }
  }
  get alive() { return this.crew.filter(a => !a.dead); }
  get progress() { return 1 - this.alive.reduce((n, a) => n + a.hp, 0) / (this.foeHp * this.n); }

  step(dt, I) {
    const g = this.g, p = g.p;
    for (const a of this.crew) { a.actT += dt; if (a.dead && a.flee) { a.speed = a.actT > 0.4 ? 9 : 0; if (a.speed) { a.act = null; a.yaw = turn(a.yaw, yawTo(p.x, p.z, a.x, a.z), 6, dt); a.x += Math.sin(a.yaw) * 9 * dt; a.z += Math.cos(a.yaw) * 9 * dt; a.y = g.L.floorAt(a.x, a.z); } if (a.actT > 4) a.hidden = true; } else if (a.dead) { a.x += a.kx * dt; a.z += a.kz * dt; a.kx = damp(a.kx, 0, 6, dt); a.kz = damp(a.kz, 0, 6, dt); } }
    if (this.ally) this.help(dt);
    if (this.over) { this.endT -= dt; if (this.endT <= 0 && !this.sent) { this.sent = true; p.act = null; p.combat = false; g.cleared(); } return; }
    this.t += dt; this.inv -= dt; this.cd -= dt; this.buf -= dt; this.since += dt; p.actT += dt; p.combat = true;
    if (I.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : dt;
    const free = !p.act || (p.act === 'strike' && p.actT > T.strikeS * 0.6) || (p.act === 'hurt' && p.actT > 0.3);
    if (I.altP && this.cd <= 0 && p.act !== 'roll') {
      const c = Math.cos(I.yaw), s = Math.sin(I.yaw); let dx = I.mz * s - I.mx * c, dz = I.mz * c + I.mx * s;
      if (Math.hypot(dx, dz) < 0.2) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); }
      const l = Math.hypot(dx, dz); this.rx = dx / l; this.rz = dz / l;
      Object.assign(p, { act: 'roll', actT: 0, yaw: Math.atan2(dx, dz) }); this.cd = T.dodgeS + T.dodgeCooldownS; this.since = 0; g.emit('dodge');
    } else if (this.buf > 0 && free) {
      this.buf = 0; this.combo = ((this.combo || 0) + 1) % 3;
      let best = null, bd = FEEL.magnetism ? T.magnetRangeM : T.reachM;
      for (const a of this.alive) { const d = dist2(a, p); if (d < bd) { bd = d; best = a; } }
      this.target = best; if (best) p.yaw = yawTo(p.x, p.z, best.x, best.z);
      Object.assign(p, { act: 'strike', actT: 0, key: ++this.key, move: (this.sport ? ['lunge', 'slash', 'lunge'] : ['slash', 'slash2', 'heavy'])[this.combo] }); this.landed = false; g.emit('swing');
    }
    if (p.act === 'roll') {
      p.x += this.rx * T.dodgeMps * dt; p.z += this.rz * T.dodgeMps * dt; p.speed = 0;
      if (p.actT > T.dodgeS) { p.act = null; p.vx = this.rx * 3; p.vz = this.rz * 3; }
    } else if (p.act === 'strike') {
      p.vx = p.vz = p.speed = 0;
      const a = this.target;
      if (a && !a.dead && !this.landed) { const d = dist2(a, p); if (d > 1.5) { const st = Math.min(d - 1.5, 14 * dt); p.x += (a.x - p.x) / d * st; p.z += (a.z - p.z) / d * st; } }
      if (!this.landed && p.actT >= T.strikeLeadS) {
        this.landed = true;
        if (a && !a.dead && dist2(a, p) < T.reachM + 0.5) this.hit(a);
      }
      if (p.actT > T.strikeS) p.act = null;
    } else if (p.act === 'hurt') { if (p.actT > 0.3) p.act = null; }
    else walk(g, p, dt, I.mx, I.mz, I.yaw, 4.6);
    const dc = Math.hypot(p.x - this.cx, p.z - this.cz); if (dc > 16) { p.x = this.cx + (p.x - this.cx) / dc * 16; p.z = this.cz + (p.z - this.cz) / dc * 16; }
    g.confine(p); p.y = g.L.floorAt(p.x, p.z);

    // foes take turns
    this.token -= dt;
    const busy = this.alive.some(a => a.st === 'wind' || a.st === 'close');
    for (const a of this.alive) {
      a.stT += dt; a.x += a.kx * dt; a.z += a.kz * dt; a.kx = damp(a.kx, 0, 8, dt); a.kz = damp(a.kz, 0, 8, dt);
      const d = dist2(a, p) || 0.01, to = yawTo(a.x, a.z, p.x, p.z); a.speed = 0;
      const go = (sp, side = 0) => { const ux = (p.x - a.x) / d, uz = (p.z - a.z) / d; a.x += (ux * sp - uz * side) * dt; a.z += (uz * sp + ux * side) * dt; a.speed = Math.abs(sp) + Math.abs(side); };
      if (a.st === 'wait') {
        a.yaw = turn(a.yaw, to, 6, dt);
        const keep = this.sport ? 3.5 : 5.5; go(d > keep ? T.foeMps : d < keep - 1.5 ? -1.5 : 0, a.i % 2 ? 1.2 : -1.2);
        if (!busy && this.token <= 0 && a === this.alive.reduce((m, b) => (dist2(b, p) < dist2(m, p) ? b : m))) { a.st = 'close'; a.stT = 0; this.token = 1; }
      } else if (a.st === 'close') {
        a.yaw = turn(a.yaw, to, 8, dt); go(T.foeMps * 1.3);
        if (d < 2.6) { a.st = 'wind'; a.stT = 0; a.wind = T.windS * g.wind; Object.assign(a, { act: 'wind', actT: 0, key: ++this.key, move: this.sport ? 'lunge' : 'heavy' }); g.emit('wind', { x: a.x, z: a.z }); }
        else if (a.stT > 4) { a.st = 'wait'; this.token = 0.5; }
      } else if (a.st === 'wind') {
        if (a.stT < a.wind * 0.6) a.yaw = turn(a.yaw, to, 5, dt);
        if (a.stT >= a.wind) {
          a.st = 'rec'; a.stT = 0; Object.assign(a, { act: 'strike', actT: 0 });
          const inArc = d < 3.1 && Math.abs(wrap(to - a.yaw)) < 1.1;
          if (this.first) { this.first = false; g.emit('whiff'); }
          else if (this.since < T.perfectDodgeS + T.dodgeS * 0.5 && d < 5) { g.add(T.scorePerfect * 2, 'Perfect dodge'); g.stats.perfect++; this.hp = Math.min(T.duelHp, this.hp + 10); g.slow(0.5); g.emit('perfect'); }
          else if (inArc && p.act !== 'roll' && this.inv <= 0) this.hurt(a);
          else g.emit('whiff');
        }
      } else if (a.st === 'rec' || a.st === 'stag') {
        if (a.stT > (a.st === 'stag' ? 0.45 : T.foeRecoverS)) { a.st = 'wait'; a.act = null; this.token = Math.max(this.token, 0.4); }
      }
      for (const b of this.alive) if (b !== a) { const e = dist2(a, b); if (e < 1.2 && e > 0) { a.x += (a.x - b.x) / e * (1.2 - e) * 0.5; a.z += (a.z - b.z) / e * (1.2 - e) * 0.5; } }
      a.y = g.L.floorAt(a.x, a.z);
    }
  }
  help(dt) {
    const b = this.ally, p = this.g.p; b.kick -= dt; b.actT += dt;
    const f = this.alive.sort((x, y) => dist2(x, b) - dist2(y, b))[0];
    const to = f || { x: p.x + 3, z: p.z + 2 }, d = dist2(b, to);
    b.speed = 0; if (b.actT > 0.8) b.pose = null;
    if (d > 0.1) b.yaw = turn(b.yaw, yawTo(b.x, b.z, to.x, to.z), 5, dt);
    if (d > (f ? 2.6 : 4)) { b.speed = 5; b.x += (to.x - b.x) / d * 5 * dt; b.z += (to.z - b.z) / d * 5 * dt; }
    else if (f && b.kick <= 0 && !this.over) { b.kick = 3.5; b.pose = 'rear'; b.actT = 0; this.hit(f, b); }
    b.y = this.g.L.floorAt(b.x, b.z);
  }
  hit(a, from) {
    const g = this.g, p = from || g.p;
    a.hp -= T.strikeDamage; const d = dist2(a, p) || 1, kb = this.sport ? 2.5 : 5; a.kx = (a.x - p.x) / d * kb; a.kz = (a.z - p.z) / d * kb;
    if (a.hp <= 0) {
      a.dead = true; a.hp = 0; a.combat = false; a.flee = !this.sport; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); g.stop(T.killStopMs); g.add(T.scoreFoe, this.sport ? 'Touché' : 'Loper driven off'); g.stats.foes++;
      g.emit('kill', { a, x: a.x, y: a.y, z: a.z });
      if (!this.alive.length) { this.over = true; this.endT = 1.6; g.slow(T.slowMoS); g.add(T.scoreClear + (this.hits ? 0 : T.scoreFlawless)); }
      return;
    }
    g.stop(T.hitStopMs); g.emit('hit', { a, x: a.x, y: a.y, z: a.z });
    if (a.st !== 'wind' || a.stT < a.wind * 0.5) { a.st = 'stag'; a.stT = 0; Object.assign(a, { act: 'hurt', actT: 0, key: ++this.key }); }
  }
  hurt(a) {
    const g = this.g, p = g.p; let n = T.foeDamage * g.hurt; this.hits++;
    if (FEEL.lastStand && this.hp > 30 && this.hp - n <= 0) n = this.hp - 5;
    this.hp -= n; this.inv = T.mercyS * 0.7; Object.assign(p, { act: 'hurt', actT: 0, key: ++this.key });
    g.emit('hurt', { n, kind: 'blow', x: p.x, y: p.y, z: p.z });
    if (this.hp <= 0) { if (g.god) this.hp = 40; else { this.hp = 0; if (!this.sport) { p.act = 'down'; p.actT = 0; } g.fail(this.sport ? 'The bout went the other way' : 'The lopers drove you back'); } }
  }
}

// ---------------------------------------------------------------- parley
export const APPROACHES = {
  quip: { name: 'Quip', icon: '✦', tip: 'Turn it aside with a joke' },
  yarn: { name: 'Yarn', icon: '❖', tip: 'Tell a story' },
  dodge: { name: 'Dodge', icon: '◐', tip: 'Sidestep the question' },
  bluff: { name: 'Bluff', icon: '♠', tip: 'Claim more than you hold' },
  deal: { name: 'Bargain', icon: '⚖', tip: 'Offer a trade' },
  plain: { name: 'Plain talk', icon: '◆', tip: 'Say it straight' },
  mum: { name: 'Keep mum', icon: '○', tip: 'Say nothing at all' },
};
export const TEMPERS = {
  patient: ['Patient', 'A diplomat with all the time in the world. He enjoys a good answer more than a quick one.'],
  brass: ['Brass', 'Likes confidence, brevity and no surprises.'],
  machine: ['Literal', 'Takes you at your word. Give her something to think about.'],
  crowd: ['Fickle', 'Wants a show, and respects a performer who knows his price.'],
  trader: ['Shrewd', 'Smells need a mile off. Never show your hand.'],
  wheedle: ['Wheedling', 'Will take whatever you leave on the table. Name your price and hold it.'],
  bully: ['Bully', 'Probing for weakness. Give no ground and no opening.'],
  scholar: ['Scholarly', 'Records everything. Charm him, and keep your wisdom to yourself.'],
  sheriff: ['Nosy', 'Suspicious of strangers and fond of a plain answer.'],
  gruff: ['Gruff', 'Has no patience for hogwash.'],
};
// What twenty centuries of listening to people can read in a face.
const TELLS = {
  quip: ['is braced for an argument. A joke would catch them off guard.', 'looks far too solemn. This wants puncturing.', 'is fighting a smile already.'],
  yarn: ['would rather hear a story than a fact.', 'has settled in to listen. Spin them something.', 'wants color, and you have plenty.'],
  dodge: ['has laid a neat little trap in that question. Step around it.', 'is fishing. Let the hook go by.', 'expects a yes or a no. Offer neither.'],
  bluff: ['is testing your nerve. Show more than you have.', 'respects a bold front.', 'cannot check your cards. Play them high.'],
  deal: ['wants something. Find the price.', 'is ready to trade, if the terms are right.', 'thinks in bargains. Speak the language.'],
  plain: ['has heard enough cleverness. Say it straight.', 'is watching to see whether you will be square with them.', 'deserves the plain truth this time.'],
  mum: ['is waiting for you to fill the silence. Let them wait.', 'will write down anything you say. So say nothing.', 'has asked a question no words improve.'],
};

export class Parley {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'parley'; this.i = -1; this.score = 0; this.need = s.need || 1; this.streak = 0; this.over = false; this.log = [];
    this.insight = Math.min(T.insightMax, T.insight + (g.insight || 0)); this.tries = 0; this.read = false;
    this.temper = TEMPERS[s.temper] || TEMPERS.patient; this.resist = !!s.resist;
    this.me = s.me || g.me;
  }
  get round() { return this.s.rounds[this.i]; }
  get progress() { return clamp(this.i / this.s.rounds.length, 0, 1); }
  get tell() { const r = this.round; if (!r) return ''; const good = r.o.find(o => o.g > 0) || r.o[0]; const L = TELLS[good.a]; return L[hashStr(r.q.id) % L.length]; }
  // Options in a fixed but unpredictable order.
  order() { const r = rng(hashStr(this.round.q.id) + this.tries), o = this.round.o.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = r.int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  advance() { this.i++; this.read = false; return this.i < this.s.rounds.length; }
  useInsight() { if (this.read || this.insight <= 0) { this.g.emit('deny'); return false; } this.insight--; this.read = true; this.g.emit('insight'); return true; }
  choose(i) {
    const o = this.round.o[i]; if (!o) return null;
    this.log.push(o.g);
    if (o.g > 0) { this.score++; this.streak++; this.g.add(T.scoreGood * (this.read ? 0.5 : 1) + (this.streak - 1) * 50, (this.resist ? 'Wisdom withheld' : 'Well played') + (this.streak > 1 ? ` ×${this.streak}` : '')); this.g.stats.good++; if (this.streak % 3 === 0) this.insight = Math.min(T.insightMax, this.insight + 1); }
    else if (o.g < 0) { this.streak = 0; if (this.resist) this.g.stats.leaks++; }
    this.g.emit(o.g > 0 ? 'right' : o.g < 0 ? 'wrong' : 'even', { a: o.a, resist: this.resist });
    const lines = [];
    if (o.say) lines.push(o.say);
    if (o.r.length) lines.push(...o.r); else if (o.g < 0 && this.s.no) lines.push(this.s.no);
    return lines;
  }
  get won() { return this.score >= this.need; }
  reset() { this.i = -1; this.score = 0; this.streak = 0; this.log = []; this.tries++; this.insight = Math.max(this.insight, 1); }
}
