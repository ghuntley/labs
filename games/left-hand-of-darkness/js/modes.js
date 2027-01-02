// Smaller games inside a scene: rites of timing and balance, stealth, a duel, and parley.
import { T, FEEL } from './tuning.js';
import { clamp, damp, wrap, turn, dist2, rng, hashStr } from './util.js';
import { yawTo } from './world.js';

// ---------------------------------------------------------------- rites
export const SKINS = {
  keystone: ['Winch', 'Hold to haul, let go to ease. Keep the rope inside the band.'],
  ansible: ['Ansible', 'Steer onto the carrier wave and hold it there.'],
  foretell: ['The web', 'Answer each thread of the web as it lights.'],
  mind: ['Mindspeech', 'Reach out and hold the contact steady.'],
  chop: ['Split', 'Strike as the marker crosses the mark.'],
  work: ['Work', 'Press as the marker crosses the mark.'],
  notes: ['Pattern', 'Follow the thread of the idea and hold it.'],
  ice: ['Lever', 'Hold to lever up, let go to ease. Stay inside the band.'],
  dothe: ['Dothe', 'Hold to draw up strength, let go to steady it.'],
  dig: ['Dig', 'Dig as the marker crosses the mark.'],
  seeing: ['Seeing', 'Answer each star as it appears.'],
  endure: ['Endure', 'Hold to breathe in, let go to breathe out. Stay inside the band.'],
  lash: ['Lash', 'Keep the tension steady.'],
  climb: ['Hold on', 'Hold to pull, let go to give slack. Stay inside the band.'],
  create: ['Shaping', 'Answer each force as it stirs.'],
  ember: ['Dream', 'Hold to tend the ember, let go to let it rest.'],
  crevasse: ['Haul', 'Hold to haul, let go to brace. Stay inside the band.'],
  radio: ['Signal', 'Steer onto the signal and hold it there.'],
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
  get help() {
    if (this.kind === 'tune') return this.skin === 'mind' ? 'Steer toward the other mind and hold contact.' : (SKINS[this.skin] || SKINS.radio)[1];
    if (this.kind === 'beat') return 'Press as the marker crosses the mark.';
    if (this.kind === 'hold' && this.skin === 'mind') return 'Hold to reach out, let go to ease back. Stay inside the band.';
    if (this.kind === 'hold' && this.skin === 'lash') return 'Hold to pull tight, let go to slacken. Stay inside the band.';
    return (SKINS[this.skin] || SKINS.work)[1] + (this.kind === 'weave' && this.g.o.difficulty === 'story' ? ' Any press will do.' : '');
  }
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
const TASKS = {
  farm: [['Take the stun gun from the cookhouse', 19, 12], ['Find Genly in the barracks', -19, 8], ['Cut power to the fence', 22, -14]],
  village: [['Take kadik germ', -8, -8], ['Take dried breadapple', 7, -10], ['Take sugar', -8, 10]],
  city: [['Slip into the shadow of the arcade', -9, -14], ['Double back past the corner', 8, -26], ['Lose them in the side street', -4, -42]],
};

export class Sneak {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'sneak'; this.L = g.L; this.t = 0; this.alert = 0; this.over = false; this.crew = []; this.props = []; this.caught = 0;
    const id = this.L.id, list = TASKS[id] || TASKS.city;
    this.tail = !s.tasks;
    this.tasks = list.slice(0, s.n || 3).map(([label, x, z], i) => { const o = this.L.open(x, z); return { i, label, x: o.x, z: o.z, y: this.L.floorAt(o.x, o.z), done: false, k: 0 }; });
    const p = g.p; p.pose = null;
    if (this.tail) { p.x = 0; p.z = 20; p.yaw = Math.PI; }
    this.home = { x: p.x, z: p.z, yaw: p.yaw };
    const who = id === 'city' ? 'watcher' : id === 'village' ? 'villager2' : 'guard';
    if (this.tail) {
      this.shadow = g.actor(who, { ...this.L.open(0, 34) }, { temp: true, role: 'tail' }); this.crew.push(this.shadow);
      this.crew.push(this.guard(who, [[-4, -4], [10, -2]], 0), this.guard(who, [[10, -36], [0, -30]], 1));
    } else {
      const routes = id === 'farm' ? [[[2, 14], [14, 2]], [[-14, 20], [-8, 0]], [[2, -20], [14, -14]]] : [[[-4, -2], [4, 2]], [[-4, -18], [4, -16]], [[-2, 18], [4, 16]]];
      routes.slice(0, s.n || 3).forEach((r, i) => this.crew.push(this.guard(who, r, i)));
    }
    this.place();
  }
  guard(who, r, i) {
    const pts = r.map(([x, z]) => this.L.open(x, z));
    return this.g.actor(who, pts[0], { temp: true, role: 'guard', pts, leg: 1, pause: i * 0.7, gi: i });
  }
  place() { for (const a of this.crew) if (a.pts) { a.x = a.pts[0].x; a.z = a.pts[0].z; a.leg = 1; a.yaw = yawTo(a.x, a.z, a.pts[1].x, a.pts[1].z); } }
  get progress() { return this.tasks.filter(t => t.done).length / this.tasks.length; }
  get open() { return this.tasks.filter(t => !t.done && (this.L.id !== 'farm' || t.i === this.tasks.findIndex(q => !q.done))); }

  sees(a) {
    const p = this.g.p, d = dist2(a, p), range = T.sightM * (this.creep ? 0.65 : 1);
    if (d > range) return 0;
    if (d > 2 && Math.abs(wrap(yawTo(a.x, a.z, p.x, p.z) - a.yaw)) > T.sightDeg * Math.PI / 360) return 0;
    if (this.L.blocked(a.x, a.z, p.x, p.z)) return 0;
    // crates and lumber hide a crouching figure
    if (this.creep && this.hidden) return 0;
    return 1.3 - d / range;
  }

  step(dt, I) {
    if (this.over) return;
    const g = this.g, p = g.p; this.t += dt;
    this.creep = !!I.alt; p.crouch = this.creep;
    walk(g, p, dt, I.mx, I.mz, I.yaw, this.creep ? T.creepMps : I.run ? T.runMps : T.sneakMps);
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
    const p = g.p; p.pose = null; p.gear = 'knife'; this.cx = p.x; this.cz = p.z;
    for (let i = 0; i < this.n; i++) this.crew.push(g.actor(s.foe || 'raider', { x: p.x, z: p.z }, { temp: true, role: 'foe', gear: 'knife', i, dye: [0x2a2a30, 0x3a2a24, 0x24303a][i % 3], body: ['folk3', 'folk', 'guard'][i % 3] }));
    this.retry(); this.hits = 0;
  }
  retry() {
    const p = this.g.p; Object.assign(p, { x: this.cx, z: this.cz, vx: 0, vz: 0, act: null, actT: 0, yaw: Math.PI });
    this.hp = T.duelHp; this.inv = 1; this.cd = 0; this.buf = 0; this.since = 9; this.token = 1.5; this.first = FEEL.firstMiss;
    for (const a of this.crew) {
      if (a.dead) continue;
      const ang = (a.i - 1) * 0.9;
      Object.assign(a, { x: this.cx + Math.sin(ang) * 9, z: this.cz - Math.cos(ang) * 9, hp: T.foeHp, st: 'wait', stT: 0, act: null, actT: 0, kx: 0, kz: 0, combat: true });
      a.yaw = yawTo(a.x, a.z, p.x, p.z);
    }
  }
  get alive() { return this.crew.filter(a => !a.dead); }
  get progress() { return 1 - this.alive.reduce((n, a) => n + a.hp, 0) / (T.foeHp * this.n); }

  step(dt, I) {
    const g = this.g, p = g.p;
    for (const a of this.crew) { a.actT += dt; if (a.dead) { a.x += a.kx * dt; a.z += a.kz * dt; a.kx = damp(a.kx, 0, 6, dt); a.kz = damp(a.kz, 0, 6, dt); } }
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
      Object.assign(p, { act: 'strike', actT: 0, key: ++this.key, move: ['slash', 'slash2', 'lunge'][this.combo] }); this.landed = false; g.emit('swing');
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
        go(d > 5.5 ? T.foeMps : d < 4 ? -1.5 : 0, a.i % 2 ? 1.2 : -1.2);
        if (!busy && this.token <= 0 && a === this.alive.reduce((m, b) => (dist2(b, p) < dist2(m, p) ? b : m))) { a.st = 'close'; a.stT = 0; this.token = 1; }
      } else if (a.st === 'close') {
        a.yaw = turn(a.yaw, to, 8, dt); go(T.foeMps * 1.3);
        if (d < 2.6) { a.st = 'wind'; a.stT = 0; a.wind = T.windS * g.wind; Object.assign(a, { act: 'wind', actT: 0, key: ++this.key, move: a.i % 2 ? 'heavy' : 'slash' }); g.emit('wind', { x: a.x, z: a.z }); }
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
  hit(a) {
    const g = this.g, p = g.p;
    a.hp -= T.strikeDamage; const d = dist2(a, p) || 1; a.kx = (a.x - p.x) / d * 5; a.kz = (a.z - p.z) / d * 5;
    if (a.hp <= 0) {
      a.dead = true; a.hp = 0; a.combat = false; Object.assign(a, { act: 'down', actT: 0 }); g.stop(T.killStopMs); g.add(T.scoreFoe, 'Foe down'); g.stats.foes++;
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
    if (this.hp <= 0) { if (g.god) this.hp = 40; else { this.hp = 0; p.act = 'down'; p.actT = 0; g.fail('Overwhelmed on the ice'); } }
  }
}

// ---------------------------------------------------------------- parley
export const APPROACHES = {
  candor: { name: 'Candour', icon: '◆', tip: 'Speak plainly' },
  defer: { name: 'Deference', icon: '▽', tip: 'Yield ground and honour their standing' },
  veil: { name: 'Indirection', icon: '◐', tip: 'Say it sideways' },
  silence: { name: 'Silence', icon: '○', tip: 'Hold your tongue' },
  probe: { name: 'Inquiry', icon: '◇', tip: 'Press with a question' },
};
export const TEMPERS = {
  sly: ['Cunning', 'Collects careless words. Give away nothing freely.'],
  veiled: ['Guarded', 'Speaks around the matter. Meeting them halfway opens more than force.'],
  lost: ['Unearthly', 'Offers comfort that costs everything. Hold to what is true.'],
  mad: ['Mercurial', 'Fears plots in every courtesy. Plainness disarms; flattery alarms.'],
  still: ['Unhurried', 'Has no use for cleverness. Ask simply.'],
  open: ['Sincere', 'Wants the truth between you, and some gentleness with it.'],
  clerk: ['By the book', 'Wants facts that fit the form.'],
  blunt: ['Blunt', 'Respects nerve and a straight answer.'],
  proud: ['Proud', 'Guards their shifgrethor. Neither grovel nor wound.'],
  council: ['Divided', 'Every listener weighs your words for their own faction.'],
};
// What a careful listener can read in the speaker's bearing.
const TELLS = {
  candor: ['watches you squarely, waiting to see if you will flinch.', 'has dropped the courtesies. Only a straight word will carry.', 'leans in. This is the moment to be plain.'],
  defer: ['holds their chin high. Their standing is at stake here.', 'is carrying something heavy. Give them room.', 'bristles. Yielding a step now may win two later.'],
  veil: ['is listening for more than you say. Tread around it.', 'smiles too readily. Do not hand over the plain truth.', 'has left something unsaid, and expects the same care.'],
  silence: ['waits for you to fill the quiet with a mistake.', 'has laid a snare in words. Any answer feeds it.', 'lets the pause stretch. Let it stretch further.'],
  probe: ['is holding something back. Ask after it.', 'glances away. There is more here to uncover.', 'speaks in riddles that want one clear question.'],
};

export class Parley {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = 'parley'; this.i = -1; this.score = 0; this.need = s.need || 1; this.streak = 0; this.over = false; this.log = [];
    this.insight = Math.min(T.insightMax, T.insight + (g.insight || 0)); this.tries = 0; this.read = false;
    this.temper = TEMPERS[s.temper] || TEMPERS.open;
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
    if (o.g > 0) { this.score++; this.streak++; this.g.add(T.scoreGood * (this.read ? 0.5 : 1) + (this.streak - 1) * 50, this.streak > 1 ? `Well judged ×${this.streak}` : 'Well judged'); this.g.stats.good++; if (this.streak % 3 === 0) this.insight = Math.min(T.insightMax, this.insight + 1); }
    else if (o.g < 0) this.streak = 0;
    this.g.emit(o.g > 0 ? 'right' : o.g < 0 ? 'wrong' : 'even', { a: o.a });
    const lines = [];
    if (o.say) lines.push(o.say);
    if (o.r.length) lines.push(...o.r); else if (o.g < 0 && this.s.no) lines.push(this.s.no);
    return lines;
  }
  get won() { return this.score >= this.need; }
  reset() { this.i = -1; this.score = 0; this.streak = 0; this.log = []; this.tries++; this.insight = Math.max(this.insight, 1); }
}
