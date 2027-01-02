// The games inside a scene. Each reports its own meters, verbs and markers so the interface stays generic.
import { T, FEEL } from './tuning.js';
import { clamp, damp, turn, wrap, dist2, rng, hashStr, lerp } from './util.js';
import { yawTo } from './world.js';
import { iconFor } from './feed.js';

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
// Steer an actor straight at a point. Returns true on arrival.
export function goTo(a, x, z, speed, dt, stop = 0.1) {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
  if (d <= stop) { a.speed = 0; return true; }
  const st = Math.min(d, speed * dt); a.x += dx / d * st; a.z += dz / d * st; a.speed = speed;
  a.yaw = turn(a.yaw, Math.atan2(dx, dz), 8, dt);
  return false;
}
// Walk an actor along a route around obstacles.
export function follow(g, a, to, speed, dt, stop = 0.3) {
  if (dist2(a, to) <= stop) { a.speed = 0; return true; }
  a.rt = (a.rt || 0) - dt;
  if (!a.path || a.rt <= 0 || a.pathTo !== to) { a.path = g.L.route(a.x, a.z, to.x, to.z); a.rt = 1.5; a.pathTo = to; }
  while (a.path.length > 1 && dist2(a, a.path[0]) < 0.5) a.path.shift();
  goTo(a, a.path[0].x, a.path[0].z, speed, dt, 0.01);
  a.y = g.L.floorAt(a.x, a.z);
  return false;
}

export class Mode {
  constructor(g, s) {
    this.g = g; this.s = s; this.k = s.k; this.skin = s.skin || ''; this.L = g.L; this.r = g.r;
    this.t = 0; this.got = 0; this.n = s.n || 5; this.over = false; this.crew = []; this.misses = 0; this.chain = 0; this.buf = 0; this.inv = 0;
    // never end before the lines written for it have had time to be said
    this.talkT = g.quick > 1 ? 0 : Math.min(45, (s.barks || []).reduce((a, b) => a + g.dur(b) + T.barkGapS, 0)); this.minT = this.talkT * 0.9;
  }
  get progress() { return clamp(this.got / this.n, 0, 1); }
  get count() { return `${Math.min(this.got, this.n)} / ${this.n}`; }
  get verbs() { return {}; }
  get meters() { return []; }
  get win() { return this.g.win * (this.g.feed.perk === 'style' ? 1.3 : 1); }
  // How long the lines still want. Games that would finish early keep going.
  get owed() { return this.t < this.minT && this.g.barks.length > 0; }
  score(n, why) { this.g.add(n * (this.g.feed.perk === 'fun' ? 2 : 1), why); }
  hit(n = T.scorePick, perfect = false, why) {
    this.got++; this.chain++; this.g.stats.picks++;
    if (perfect) this.g.stats.perfect++;
    this.score(n + (perfect ? T.scorePerfect : 0) + Math.min(5, this.chain - 1) * 5, why);
    if (this.got >= this.n && this.owed && this.extend) { this.n++; this.extend(); }
    if (this.got >= this.n) this.finish();
  }
  miss() { this.misses++; this.chain = 0; this.g.emit('miss'); }
  hurt(n, why) {
    if (this.hp === undefined || this.inv > 0) return false;
    n *= this.g.hurt; this.misses++; this.chain = 0; this.inv = T.mercyS;
    if (FEEL.lastStand && this.hp > 30 && this.hp - n <= 0) n = this.hp - 5;
    this.hp -= n; const p = this.g.p; this.g.emit('hurt', { n, why, x: p.x, y: p.y, z: p.z });
    if (this.hp <= 0) { if (this.g.god) this.hp = 50; else { this.hp = 0; this.g.fail(why); } }
    return true;
  }
  heal(n) { if (this.hp !== undefined) this.hp = Math.min(100, this.hp + n); }
  perk(cat) { if (cat === 'food' || cat === 'care' || cat === 'tech') this.heal(30); }
  finish(why) {
    if (this.over) return; this.over = true;
    this.g.add(T.scoreClear + (this.misses ? 0 : T.scoreFlawless), why || (this.misses ? null : 'Flawless'));
    this.g.cleared();
  }
  retry() { this.hp = 100; this.inv = 2; }
  tick(dt) { this.t += dt; this.inv -= dt; this.buf -= dt; }
  // Borrow a member of the cast for the game, or bring one in.
  borrow(who, at) {
    let a = this.g.who(who);
    if (!a) { a = this.g.actor(who, at || this.g.p, { temp: true }); this.crew.push(a); }
    a.hidden = false; a.pose = null; a.to = null; a.face = undefined; a.path = null;
    if (at) this.g.put(a, at);
    return a;
  }
}

// ---------------------------------------------------------------- small trials
export const SKINS = {
  bird: ['Toy bird', 'Steer after the drifting bird and hold it.', '#80d0ff'],
  juice: ['Floating juice', 'Hold to lift your gaze, let go to settle. Keep the globe in the band.', '#c080ff'],
  grid: ['The grid', 'Line your frame up with hers and hold it there.', '#ffe080'],
  kick: ['Force the locker', 'Kick as the marker crosses the mark.', '#ffb060'],
  signal: ['Signal', 'Hunt for the signal and hold on to it.', '#80ffc0'],
  spork: ['Stuck song', 'Tap the tray as the marker crosses the mark.', '#a0e0ff'],
  dart: ['Spitball darts', 'Fire as the marker crosses the target.', '#ff9080'],
  story: ["Loga's story", 'Answer each turn of the story as it lights.', '#ff90d0'],
  code: ['BASIC', 'Sound out each line of code as it lights.', '#80ff90'],
  boot: ['Reboot', 'Hold still. Keep steady inside the band.', '#80c0ff'],
  wait: ['Patience', 'Wait. Reach for the doughnut only once it is ready.', '#ffc070'],
  drop: ['Free fall', 'Hold to let the car drop. Let go to catch it.', '#ff7060', 'press'],
  spin: ['The dial', 'Will the dial onward as the marker crosses the mark.', '#ff60c0'],
  breath: ['Breathe', 'Hold to breathe in, let go to breathe out. Stay inside the band.', '#a0c0ff'],
  erase: ['Delete', 'Keep holding to erase her memories.', '#ff8080', 'press'],
  sign: ['Sign here', 'Keep holding to buy the Gryphon.', '#ff9060', 'press'],
  spot: ['Stray genes', 'Find each slip in the genes and hold your gaze on it.', '#ffe0a0'],
  limbo: ['Limbo', 'Duck under the cable as the marker crosses the mark.', '#60d0ff'],
  fidget: ['Fidgeting', 'Tap your foot as the marker crosses the mark.', '#a0c8d8'],
  volley: ['Keep it up', 'Hit the ball back as the marker crosses the mark.', '#ffd040'],
  hoops: ['Hoops', 'Shoot as the marker crosses the mark.', '#ff9040'],
  row: ['Row', 'Hold to pull, let go to recover. Stay inside the band.', '#90c0e0'],
};

// Where each stray mutation sits in the view from the tower, in the pad's -1..1 field.
export const SIGHTS = [[-0.55, -0.15], [0.5, 0.3], [0.05, -0.45], [-0.3, 0.4]];
// The direction in the world that a point of the pad stands for, seen from `eye` toward `aim`.
export function sightDir(eye, aim, x, y) {
  const yaw = Math.atan2(aim[0] - eye[0], aim[2] - eye[2]) - x * 0.5, pitch = Math.atan2(aim[1] - eye[1], Math.hypot(aim[0] - eye[0], aim[2] - eye[2])) + y * 0.14;
  return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
}
// Trials that rearrange the cast while they last, and how long the last success is left to play out.
const STAGED = { fidget: 'fidgetTailS', limbo: 'limboTailS', volley: 'volleyTailS', hoops: 'hoopsTailS' };

export class Rite extends Mode {
  constructor(g, s) {
    super(g, s);
    this.kind = s.kind || 'hold'; this.n = s.n || 3; this.fill = 0; this.wait = 0.6; this.collapse = 0; this.minT = 0;
    this.y = 0.3; this.vy = 0; this.band = 0.5; this.x = 0; this.dir = 1; this.mark = 0.6;
    this.cx = 0; this.cy = 0; this.tx = 0.5; this.ty = 0.3; this.seq = []; this.si = 0; this.lit = -1; this.lt = 0; this.flash = 0;
    this.def = SKINS[this.skin] || ['Focus', 'Keep going.', '#80d0ff']; this.press = this.def[3] === 'press';
    this.since = 9; this.tail = 0;
    this.next();
    const q = this.skin === 'grid' && g.who('quendy'); if (q) q.yaw = yawTo(q.x, q.z, g.p.x, g.p.z);
    this.staged = !!STAGED[this.skin];
    if (this.skin === 'limbo') {
      // two friends hold the cable and Titus ducks back and forth beneath it
      const [a, b] = this.holders = ['link', 'marty'].map(w => g.who(w)).filter(Boolean);
      if (a && b) { g.put(a, { x: -3.6, z: -3, yaw: Math.PI / 2 }); g.put(b, { x: -0.8, z: -3, yaw: -Math.PI / 2 }); a.pose = b.pose = 'carry'; a.face = b.face = undefined; }
      g.put(g.p, { x: -2.2, z: -1.7, yaw: Math.PI }); g.p.pose = null;
      for (const [w, x, z] of [['calista', 0.6, -4.6], ['quendy', -4.8, -3.6]]) { const o = g.who(w); if (o) { g.put(o, { x, z, yaw: yawTo(x, z, -2.2, -3) }); o.face = undefined; } }
    } else if (this.skin === 'volley') {
      this.mate = g.who('link');
      g.put(g.p, { x: -3, z: 0.4, yaw: Math.PI / 2 });
      if (this.mate) { g.put(this.mate, { x: 3, z: 0.4, yaw: -Math.PI / 2 }); this.mate.face = undefined; }
      const o = g.who('marty'); if (o) { g.put(o, { x: 0.5, z: -1.6, yaw: 0 }); o.face = undefined; }
    } else if (this.skin === 'fidget') {
      g.put(g.p, { x: 0.7, z: -2.0, yaw: Math.PI - 0.5 });
    } else if (this.skin === 'hoops') {
      const c = this.L.marks.focus; if (c) g.p.yaw = yawTo(g.p.x, g.p.z, c.x, c.z);
    }
  }
  get progress() { return clamp((this.got + this.fill) / this.n, 0, 1); }
  get label() { return this.def[0]; }
  get color() { return this.def[2]; }
  get help() { return this.def[1] + (this.kind === 'weave' && this.g.o.difficulty === 'story' ? ' Any press will do.' : ''); }
  get width() { return (this.kind === 'hold' ? T.holdBand : this.kind === 'beat' ? T.beatWindow : T.tuneRadius) * this.win * (1 + Math.min(0.5, this.misses * 0.08)); }
  next() {
    this.fill = 0; this.ph = this.r() * 6; this.ready = false; this.wt = 0;
    if (this.skin === 'spot') [this.tx, this.ty] = SIGHTS[this.got % SIGHTS.length];
    if (this.kind === 'beat') this.mark = this.r.range(0.3, 0.8);
    if (this.kind === 'wait') this.need = T.waitS * this.r.range(0.8, 1.3);
    if (this.kind === 'weave') { this.seq = Array.from({ length: T.weaveLen + Math.min(2, this.got) }, (_, i) => (this.r.int(0, 3) + i) % 4); this.si = 0; this.lit = -1; this.lt = -T.weaveGapS; }
  }
  won(perfect) {
    this.got++; this.flash = 1; this.since = 0; this.score(perfect ? T.scorePerfect * 2 : T.scorePick); if (perfect) this.g.stats.perfect++;
    this.g.emit('rite', { skin: this.skin, n: this.got, perfect });
    if (this.s.fail && this.got >= this.n) { this.collapse = 1.4; this.g.emit('collapse'); return; }
    if (this.got >= this.n) {
      this.fill = 0; this.g.add(T.scoreClear / 3);
      if (this.staged) { this.tail = T[STAGED[this.skin]]; return; }
      this.over = true; this.g.cleared(); return;
    }
    this.next();
    if (this.staged) this.wait = T[STAGED[this.skin]] * 0.8;
  }
  // Titus shuffles under the cable and turns round for the next pass.
  duck(dt) {
    const p = this.g.p; if (!this.got) return;
    if (goTo(p, -2.2, this.got % 2 ? -4.3 : -1.7, T.limboMps, dt, 0.05)) { p.pose = null; p.yaw = turn(p.yaw, yawTo(p.x, p.z, -2.2, -3), 8, dt); }
    else p.pose = Math.abs(p.z + 3) < 0.95 ? 'limbo' : null;
  }
  step(dt, I) {
    if (this.over) return;
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 3); this.since += dt;
    if (this.skin === 'limbo') this.duck(dt);
    if (this.tail > 0) { if ((this.tail -= dt) <= 0) { this.over = true; this.g.cleared(); } return; }
    if (this.collapse > 0) { this.collapse -= dt; this.y = damp(this.y, 0, 3, dt); if (this.collapse <= 0) { this.over = true; this.g.cleared(); } return; }
    if (this.wait > 0) { this.wait -= dt; return; }
    const sp = 1 + this.got * 0.15;
    if (this.kind === 'hold' && this.press) {
      this.inside = !!I.act; this.y = damp(this.y, I.act ? 1 : 0, 4, dt);
      this.fill = clamp(this.fill + (I.act ? T.pressFillPerS : -T.holdDrainPerS * 2) * dt, 0, 1);
      if (this.fill >= 1) this.won(false);
    } else if (this.kind === 'hold') {
      this.band = 0.5 + Math.sin(this.t * 0.8 * sp + this.ph) * 0.22 + Math.sin(this.t * 1.9 + this.ph * 2) * 0.06;
      this.vy += (I.act ? T.holdRise : -T.holdFall) * dt; this.vy *= Math.exp(-T.holdDamp * dt);
      this.y += this.vy * dt;
      if (this.y < 0) { this.y = 0; this.vy = Math.max(0, this.vy); } if (this.y > 1) { this.y = 1; this.vy = Math.min(0, this.vy); }
      this.inside = Math.abs(this.y - this.band) < this.width;
      this.fill = clamp(this.fill + (this.inside ? T.holdFillPerS : -T.holdDrainPerS) * dt, 0, 1);
      this.g.p.k = this.inside ? 1 : 0.3;
      if (this.fill >= 1) this.won(false);
    } else if (this.kind === 'beat') {
      this.x += this.dir * dt / T.beatSweepS * sp;
      if (this.x > 1) { this.x = 1; this.dir = -1; } if (this.x < 0) { this.x = 0; this.dir = 1; }
      this.inside = Math.abs(this.x - this.mark) < this.width;
      if (I.actP) { if (this.inside) this.won(Math.abs(this.x - this.mark) < T.beatPerfect * this.win); else this.miss(); }
    } else if (this.kind === 'wait') {
      this.wt += dt;
      if (!this.ready) {
        this.fill = Math.min(0.95, this.wt / this.need);
        if (I.actP) { this.miss(); this.wt = 0; this.fill = 0; }
        else if (this.wt >= this.need) { this.ready = true; this.wt = 0; this.g.emit('ready'); }
      } else if (I.actP || this.wt > 4) this.won(this.wt < 0.6);
    } else if (this.kind === 'tune') {
      if (this.skin === 'spot') { const [x, y] = SIGHTS[this.got % SIGHTS.length]; this.tx = x + Math.sin(this.t * 0.9 + this.ph) * 0.08; this.ty = y + Math.sin(this.t * 1.2 + this.ph) * 0.06; }
      else { this.tx = Math.sin(this.t * 0.55 * sp + this.ph) * 0.6; this.ty = Math.sin(this.t * 0.8 * sp + this.ph * 1.7) * 0.5; }
      if (I.px !== undefined && I.px !== null) { this.cx = damp(this.cx, I.px, 12, dt); this.cy = damp(this.cy, I.py, 12, dt); }
      else { this.cx = clamp(this.cx + I.mx * T.tunePerS * dt, -1, 1); this.cy = clamp(this.cy + I.mz * T.tunePerS * dt, -1, 1); }
      this.near = Math.hypot(this.cx - this.tx, this.cy - this.ty);
      this.inside = this.near < this.width;
      this.fill = clamp(this.fill + (this.inside ? T.tuneFillPerS : -0.08) * dt, 0, 1);
      if (this.fill >= 1) this.won(false);
    } else {
      this.lt += dt;
      if (this.lit < 0) { if (this.lt >= 0) { this.lit = this.seq[this.si]; this.lt = 0; this.g.emit('thread', { d: this.lit }); } return; }
      const win = T.weaveWindowS * this.win * (1 + Math.min(0.6, this.misses * 0.1));
      this.left = 1 - this.lt / win;
      const d = I.dir ?? -1;
      if (d === this.lit || (I.actP && d < 0 && this.g.o.difficulty === 'story')) {
        this.si++; this.fill = this.si / this.seq.length; this.flash = 0.6; this.g.emit('weave', { d: this.lit, i: this.si });
        const perfect = this.lt < 0.5; this.lit = -1; this.lt = -T.weaveGapS;
        if (this.si >= this.seq.length) this.won(perfect);
      } else if (d >= 0 || this.lt > win) { this.miss(); this.lit = -1; this.lt = -T.weaveGapS * 2; }
    }
  }
}

// ---------------------------------------------------------------- on foot through a place
const ROAM = {
  banners: { label: 'Push through', hold: 1, color: 0xff40a0 },
  evade: { label: 'Get clear', chase: 'hacker', laps: 1, color: 0x60e0ff },
  follow: { label: 'Keep up', slow: 0.85, color: 0xffd080 },
  sardines: { label: 'Search here', hold: 1.8, slow: 0.7, any: 1, color: 0xffc080, names: ['Behind the wardrobe', 'Under the dust sheet', 'Among the trunks', 'In the far corner'] },
  slalom: { label: 'Next gap', clock: 1, laps: 1, color: 0x60d0ff },
  memory: { label: 'Remember', slow: 0.8, color: 0xffd8a0, names: ['The spinning heads', 'Past the shop windows', 'Barefoot in the mud'] },
  beams: { label: 'Keep moving', beams: 'bro', all: 1, color: 0x80ff80 },
};
export class Roam extends Mode {
  constructor(g, s) {
    super(g, s);
    const D = this.def = ROAM[this.skin] || ROAM.memory, L = this.L, p = g.p;
    const path = (L.path || [[p.x, p.z], [L.marks.s1.x, L.marks.s1.z], [L.marks.s2.x, L.marks.s2.z], [L.marks.end.x, L.marks.end.z]]).map(([x, z]) => ({ x, z }));
    let pts = path.slice(1);
    // spread the wanted number of stops along the route, always ending at its end
    let n = s.n || pts.length;
    if (D.laps) { n = Math.max(n, Math.min(10, Math.round(this.talkT / 3) + 2)); pts = Array.from({ length: n }, (_, i) => path[1 + (i % (path.length - 1))]); }
    else if (n !== pts.length && !D.all) pts = Array.from({ length: n }, (_, i) => along(path, (i + 1) / n));
    this.stops = pts.map((q, i) => { const o = L.open(q.x, q.z); return { i, x: o.x, y: L.floorAt(o.x, o.z), z: o.z, k: 0, done: false, label: D.names?.[i] || D.label }; });
    this.n = this.stops.length; this.minT = 0;
    p.pose = null; p.hidden = false;
    const st = L.open(path[0].x, path[0].z); g.put(p, { x: st.x, z: st.z, yaw: yawTo(st.x, st.z, this.stops[0].x, this.stops[0].z) });
    this.home = { x: p.x, z: p.z, yaw: p.yaw }; this.cd = 0; this.dash = 0; this.hazards = []; this.hid = 0; this.nextBeam = 1.5;
    if (D.chase) { this.chaser = this.borrow(D.chase); this.placeChaser(); this.chaser.gear = 'baton'; }
    if (s.with) { const a = this.lead = this.borrow(s.with); const o = L.open(lerp(p.x, this.stops[0].x, 0.3), lerp(p.z, this.stops[0].z, 0.3)); g.put(a, { x: o.x, z: o.z, yaw: p.yaw }); }
    if (D.beams) { this.hp = 100; this.shooter = this.borrow(D.beams); this.shooter.pose = 'point'; }
    if (D.clock) { let len = 0, q = path[0]; for (const o of this.stops) { len += dist2(q, o); q = o; } this.clockMax = this.clock = (len * T.slalomPerM + T.slalomSlackS) * g.win; }
    if (this.skin === 'banners') g.feed.rate = 0.5;
    if (D.beams) { const o = L.open(0, 0); g.put(this.shooter, { x: o.x, z: o.z }); }
  }
  placeChaser() { const p = this.g.p, a = this.chaser; const o = this.L.open(p.x - Math.sin(p.yaw) * 5 + 3, p.z - Math.cos(p.yaw) * 5); this.g.put(a, { x: o.x, z: o.z, yaw: yawTo(o.x, o.z, p.x, p.z) }); this.grace = T.chaseGraceS; a.path = null; }
  get open() { const o = this.stops.filter(s => !s.done); return this.def.any ? o : o.slice(0, 1); }
  get verbs() { return this.def.hold ? { act: this.skin === 'banners' ? 'Push' : 'Search' } : this.chaser || this.shooter ? { act: 'Dash' } : {}; }
  get meters() {
    if (this.chaser) { const d = dist2(this.chaser, this.g.p); return [['Distance', d / 10, `${d.toFixed(1)} m`, 'red']]; }
    if (this.clockMax) return [['Patience', this.clock / this.clockMax, `${Math.ceil(this.clock)}s`]];
    if (this.hp !== undefined) return [['Calm', this.hp / 100, Math.ceil(this.hp), 'red']];
    return [];
  }
  retry() { super.retry(); this.g.put(this.g.p, this.home); this.hazards = []; if (this.chaser) this.placeChaser(); }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, p = g.p, D = this.def;
    this.cd -= dt; this.dash -= dt;
    if (!D.hold && (this.chaser || this.shooter)) {
      if (I.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : dt;
      if (this.buf > 0 && this.cd <= 0) { this.buf = 0; this.dash = T.dashS; this.cd = T.dashCooldownS; g.emit('dash'); }
    }
    const sp = T.roamMps * (D.slow || 1) * (I.run ? 1.25 : 1);
    if (this.dash > 0) walk(g, p, dt, 0, 1, Math.hypot(I.mx, I.mz) > 0.2 ? I.yaw - Math.atan2(I.mx, I.mz) : p.yaw, T.dashMps);
    else walk(g, p, dt, I.mx, I.mz, I.yaw, sp);

    this.near = this.open.find(s => dist2(s, p) < T.reachM * (D.hold ? 1.3 : 1)) || null;
    for (const s of this.open) {
      if (s !== this.near) { s.k = Math.max(0, s.k - dt); continue; }
      if (this.lead && dist2(this.lead, s) > 3) continue;
      s.k += D.hold ? (I.act || I.use ? dt / (T.pushS * D.hold) : -dt * 0.5) : 1;
      s.k = Math.max(0, s.k);
      if (s.k >= 1) {
        s.done = true; this.home = { x: p.x, z: p.z, yaw: p.yaw }; this.near = null;
        g.emit('task', { x: s.x, y: s.y, z: s.z, skin: this.skin });
        if (this.skin === 'banners') { g.feed.noise = 0; g.stats.resisted++; }
        this.hit(T.scoreSpot);
        if (this.over) { if (this.s.fail && this.chaser) this.caught(); return; }
      }
    }
    if (this.skin === 'banners') g.feed.noise = Math.min(0.8, g.feed.noise + dt * 0.04);
    if (this.lead) {
      const s = this.open[0], a = this.lead, gap = dist2(a, p);
      if (gap > T.leadWaitM && dist2(a, s) < dist2(p, s)) { a.speed = 0; a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 5, dt); }
      else if (follow(g, a, s, T.leadMps, dt, 0.8)) a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 5, dt);
    }
    if (this.chaser) {
      const a = this.chaser; this.grace -= dt;
      if (this.grace <= 0) {
        follow(g, a, p, T.chaseMps * (0.8 + 0.2 * g.hurt) * (1 + this.got * 0.08), dt, 0.2);
        if (dist2(a, p) < T.chaseCatchM) {
          if (this.s.fail) { if (this.got >= 2 || this.t > 12) { this.caught(); return; } g.emit('near'); this.placeChaser(); }
          else if (g.god) this.placeChaser(); else { g.fail('The old man reached you'); return; }
        }
      }
    }
    if (this.clockMax) {
      this.clock -= dt;
      if (this.clock <= 0) { this.clock = this.clockMax * 0.5; this.miss(); g.emit('warn', { s: 'You lose your stride' }); }
    }
    if (this.shooter) {
      const a = this.shooter; a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 5, dt);
      if (dist2(a, p) > 6) { a.pose = null; follow(g, a, p, 4, dt, 4); } else { a.speed = 0; a.pose = 'point'; }
      if ((this.nextBeam -= dt) <= 0) {
        this.nextBeam = T.beamEveryS * g.wind * this.r.range(0.7, 1.2);
        this.hazards.push({ id: ++this.hid, x: p.x + p.vx * 0.6, y: p.y, z: p.z + p.vz * 0.6, r: T.beamM, t: 0, warn: T.beamWarnS * g.wind });
        g.emit('incoming');
      }
      for (const h of this.hazards) {
        h.t += dt;
        if (h.t >= h.warn && !h.hit) {
          h.hit = true; g.emit('blast', { x: h.x, y: h.y, z: h.z, from: a });
          if (dist2(h, p) < h.r * 0.85) { if (FEEL.firstMiss && !this.spared) this.spared = true; else this.hurt(T.beamCost, 'Overwhelmed by cartoons'); }
        }
      }
      this.hazards = this.hazards.filter(h => h.t < h.warn + 0.3);
    }
  }
  // The story needs him to be caught in the end.
  caught() { const a = this.chaser, p = this.g.p; a.x = p.x + Math.sin(p.yaw) * 1.1; a.z = p.z + Math.cos(p.yaw) * 1.1; a.yaw = yawTo(a.x, a.z, p.x, p.z); a.speed = 0; this.g.emit('caught'); this.keep = a; if (!this.over) { this.over = true; this.g.cleared(); } }
}
function along(path, u) {
  let len = 0; for (let i = 1; i < path.length; i++) len += dist2(path[i - 1], path[i]);
  let d = len * u;
  for (let i = 1; i < path.length; i++) { const l = dist2(path[i - 1], path[i]); if (d <= l || i === path.length - 1) { const k = clamp(d / (l || 1), 0, 1); return { x: lerp(path[i - 1].x, path[i].x, k), z: lerp(path[i - 1].z, path[i].z, k) }; } d -= l; }
  return path[path.length - 1];
}

// ---------------------------------------------------------------- the Ricochet Lounge
export class Bounce extends Mode {
  constructor(g, s) {
    super(g, s);
    [this.R, this.H] = this.L.room?.drum || [9, 11]; this.R -= 0.6; this.n = Math.round(this.n * T.slamsK);
    const p = g.p; g.put(p, { x: 0, y: 0, z: 3, yaw: Math.PI }); p.vy = 0; p.pose = null;
    this.foes = g.actors.filter(a => a !== p && !a.hidden);
    this.foes.forEach((a, i) => {
      const ang = Math.PI + (i - (this.foes.length - 1) / 2) * 1.1;
      g.put(a, { x: Math.sin(ang) * 5, y: 0, z: Math.cos(ang) * 5, yaw: ang + Math.PI });
      Object.assign(a, { vx: 0, vy: 0, vz: 0, next: 0.1 + i * 0.35, stun: 0, pose: null });
    });
    this.cd = 0; this.since = 0; this.lunge = 0;
  }
  extend() {}
  get verbs() { return { act: 'Launch' }; }
  get target() {
    const p = this.g.p; let best = null, bs = 1e9;
    for (const a of this.foes) { if (a.stun > 0) continue; const d = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z), off = Math.abs(wrap(yawTo(p.x, p.z, a.x, a.z) - (this.aim ?? p.yaw))); const sc = d + off * 6; if (sc < bs) { bs = sc; best = a; } }
    return best;
  }
  body(a, dt) {
    a.vy -= T.gravMps2 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    const d = Math.hypot(a.x, a.z); let wall = false;
    if (d > this.R) {
      const nx = a.x / d, nz = a.z / d, vn = a.vx * nx + a.vz * nz; a.x = nx * this.R; a.z = nz * this.R;
      if (vn > 0) { a.vx -= (1 + T.bounceK) * vn * nx; a.vz -= (1 + T.bounceK) * vn * nz; wall = vn > 3; if (wall) this.g.emit('boing', { x: a.x, y: a.y + 1, z: a.z }); }
      a.wall = 0.25;
    }
    a.wall = (a.wall || 0) - dt;
    if (a.y > this.H - 2.2) { a.y = this.H - 2.2; a.vy = -Math.abs(a.vy) * T.bounceK; a.wall = 0.25; }
    if (a.y <= 0) { if (a.vy < -4) this.g.emit('land', { x: a.x, y: 0, z: a.z }); a.y = 0; a.vy = 0; }
    a.ground = a.y <= 0.01;
    a.pose = a.ground ? null : 'drift'; a.speed = a.ground ? Math.hypot(a.vx, a.vz) : 0;
  }
  launch(a, tx, ty, tz, sp) {
    const dx = tx - a.x, dy = ty - a.y, dz = tz - a.z, d = Math.hypot(dx, dy, dz) || 1, t = d / sp;
    a.vx = dx / d * sp; a.vz = dz / d * sp; a.vy = dy / d * sp + 0.5 * T.gravMps2 * Math.min(t, 1.5) + 1;
    a.y = Math.max(a.y, 0.05); a.yaw = Math.atan2(dx, dz);
  }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, p = g.p;
    this.cd -= dt; this.lunge -= dt; this.aim = I.yaw;
    const c = Math.cos(I.yaw), s = Math.sin(I.yaw), wx = I.mz * s - I.mx * c, wz = I.mz * c + I.mx * s;
    const can = p.ground || p.wall > 0;
    this.since = can ? 0 : this.since + dt;
    if (I.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 * 1.5 : dt;
    // in open air a second push is allowed, more weakly, so nobody is stranded
    if (this.buf > 0 && this.cd <= 0) {
      const firm = can || (FEEL.coyote && this.since < T.coyoteMs / 1000);
      if (firm || !this.puffed) {
        this.buf = 0; this.cd = T.launchCooldownS; this.puffed = !firm; this.since = 1; p.wall = 0;
        const f = this.target, sp = T.launchMps * (firm ? 1 : 0.75);
        const dirx = Math.hypot(wx, wz) > 0.2 ? wx : Math.sin(I.yaw), dirz = Math.hypot(wx, wz) > 0.2 ? wz : Math.cos(I.yaw);
        if (f && FEEL.magnetism && (Math.abs(wrap(yawTo(p.x, p.z, f.x, f.z) - Math.atan2(dirx, dirz))) < T.aimConeRad * 1.5 || Math.hypot(wx, wz) < 0.2)) {
          const t = Math.hypot(f.x - p.x, f.z - p.z) / sp; this.launch(p, f.x + f.vx * t * 0.7, Math.max(0.5, f.y + f.vy * t * 0.5), f.z + f.vz * t * 0.7, sp); this.seek = f;
        } else { const l = Math.hypot(dirx, dirz) || 1; this.launch(p, p.x + dirx / l * 6, p.y + 3, p.z + dirz / l * 6, sp); this.seek = null; }
        this.lunge = 1.2; g.emit('launch');
      } else if (I.actP) g.emit('deny');
    }
    if (can && this.lunge < 1) this.puffed = false;
    if (p.ground) { p.vx = damp(p.vx, wx * T.groundMps, 10, dt); p.vz = damp(p.vz, wz * T.groundMps, 10, dt); if (Math.hypot(wx, wz) > 0.1) p.yaw = turn(p.yaw, Math.atan2(wx, wz), 10, dt); }
    else {
      p.vx += wx * T.airAccel * dt; p.vz += wz * T.airAccel * dt;
      if (this.seek && this.lunge > 0 && this.seek.stun <= 0) {
        const f = this.seek, dx = f.x - p.x, dy = f.y - p.y, dz = f.z - p.z, d = Math.hypot(dx, dy, dz) || 1, v = Math.max(6, Math.hypot(p.vx, p.vy, p.vz));
        p.vx = damp(p.vx, dx / d * v, 3, dt); p.vy = damp(p.vy, dy / d * v, 3, dt); p.vz = damp(p.vz, dz / d * v, 3, dt);
      } else { const h = Math.hypot(p.vx, p.vz); if (h > T.airMps) { const k = damp(h, T.airMps, 1.2, dt) / h; p.vx *= k; p.vz *= k; } }
    }
    p.k = this.lunge > 0 ? 1 : 0;
    this.body(p, dt);
    for (const a of this.foes) {
      a.stun -= dt; a.next -= dt;
      if (a.ground) { a.vx = damp(a.vx, 0, 4, dt); a.vz = damp(a.vz, 0, 4, dt); }
      if (a.next <= 0 && a.stun <= 0 && (a.ground || a.wall > 0)) {
        a.next = T.foeLaunchS * this.r.range(0.7, 1.5); const ang = this.r() * 6.28, rr = this.r.range(1, this.R - 1);
        this.launch(a, Math.cos(ang) * rr, this.r.range(2, 6), Math.sin(ang) * rr, 6);
      }
      a.k = a.stun > 0 ? 1 : 0.2;
      this.body(a, dt);
      const d = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z);
      if (d < T.slamM * this.win && a.stun <= 0 && (this.lunge > 0 || !p.ground)) {
        const k = T.slamKick / (d || 1); a.vx = (a.x - p.x) * k; a.vz = (a.z - p.z) * k; a.vy = 4; a.y = Math.max(a.y, 0.1); a.stun = T.foeStunS;
        p.vx *= -0.3; p.vz *= -0.3; p.vy = 2; this.lunge = 0; this.puffed = false;
        g.stop(T.hitStopMs); g.emit('slam', { a, x: a.x, y: a.y + 1, z: a.z });
        this.hit(T.scoreGate * 1.5, a.y > 3);
        if (this.over) { g.slow(T.slowMoS); return; }
      }
    }
  }
  end() { for (const a of [this.g.p, ...this.foes]) Object.assign(a, { y: 0, vx: 0, vy: 0, vz: 0, pose: null, speed: 0, k: 0 }); }
}

// ---------------------------------------------------------------- things swarming at you
// look: what is drawn. push: shoving away rather than taking. bad: share of decoys.
export const SWARMS = {
  ads: { verb: 'Grab', look: 'card', color: 0xff40a0, bad: 0, buy: 1, names: ['Rental wings', 'Glow gills', 'Crater-view suite', 'Lunar mud slide', 'Zero-g taffy', 'Moon boots'] },
  mutant: { verb: 'Blast', look: 'mutant', color: 0x80ff40, bad: 0.2, push: 1, names: ['Spine leech', 'Swamp mutant', 'Bog lurker', 'Gloom crawler'] },
  dream: { verb: 'Take', look: 'gift', color: 0xff90e0, bad: 0, names: ['Free game', 'Free level', 'Free prize', 'Bonus round'], last: 'lizard' },
  butterfly: { verb: 'Catch', look: 'wing', color: 0xc080ff, bad: 0, names: ['Bagpipe lessons', 'Antarctic roofing', 'Industrial lard', 'Searchlight', 'Yak insurance', 'Left-handed anvil'] },
  nightmare: { verb: 'Push away', look: 'shard', color: 0xff4020, bad: 0, push: 1, names: ['Smoke over a crowd', 'Black fields', 'Falling concrete', 'A dim workroom'] },
  wishes: { verb: 'Catch', look: 'orb', color: 0xffd890, bad: 0, calm: 1, names: ['Dance badly', 'See a volcano', 'Real silence', 'Moss', 'The last fish', 'Old paintings', 'Mountains', 'A dog'] },
  mal: { verb: 'Touch', look: 'slab', color: 0x40ffc0, bad: 0, calm: 1, names: ['A slab of color', 'Ice cream', 'A kite', 'A slow drop of water'] },
  memory: { verb: 'Hold', look: 'orb', color: 0xffc8a0, bad: 0, calm: 1, names: ['A baseball', 'Onions frying', 'A camel', 'Rain on a schedule', 'Her mother\'s shoulders'] },
  hum: { verb: 'Listen', look: 'orb', color: 0xffb8e0, bad: 0, calm: 1, names: ['Cartoon giraffes', 'A deluxe channel', 'A lullaby advert', 'Someone dreaming of a yacht', 'The neighbor\'s late show'] },
  pants: { verb: 'Order', look: 'chinos', color: 0x7090c0, bad: 0, buy: 1, rush: 1, names: ['Blue chinos', 'Blue chinos', 'Same blue chinos'] },
};
// Where the swarm's -1..1 field sits on screen, clear of the interface at the edges.
export function field(w, h) { const tall = w / h < 1.2; return { cx: w / 2, cy: h * (tall ? 0.56 : 0.5), sx: w * (tall ? 0.4 : 0.3), sy: h * (tall ? 0.2 : 0.3) }; }
// The thing under a tap, with a generous reach.
export function pickAt(m, x, y, w, h, reach) {
  const F = field(w, h); let best = null, bd = reach;
  for (const it of m.items) { if (it.gone) continue; const d = Math.hypot(F.cx + it.x * F.sx - x, F.cy - it.y * F.sy - y); if (d < bd) { bd = d; best = it; } }
  return best;
}
export class Swarm extends Mode {
  constructor(g, s) {
    super(g, s); this.def = SWARMS[this.skin] || SWARMS.ads; this.items = []; this.cx = 0; this.cy = 0; this.spawn = 0.3; this.id = 0; this.fixed = true;
    this.n = Math.max(Math.round(this.n * T.swarmK), Math.round(this.talkT / (T.swarmGapS * 1.6)));
  }
  extend() {}
  get verbs() { return { act: this.def.verb }; }
  get aim() { let b = null, bd = 9; for (const it of this.items) { if (it.gone) continue; const d = Math.hypot(it.x - this.cx, it.y - this.cy); if (d < bd) { bd = d; b = it; } } return bd < T.swarmPick * this.win * 1.4 ? b : null; }
  add() {
    const D = this.def, r = this.r, last = D.last && this.got >= this.n - 1;
    const it = { id: ++this.id, x: r.range(-0.8, 0.8), y: r.range(-0.6, 0.7), t: 0, life: T.swarmLifeS * this.win * (D.rush ? 0.7 : D.calm ? 1.5 : 1), ph: r() * 6, vx: r.range(-0.12, 0.12), vy: r.range(-0.08, 0.08),
      bad: !last && r() < D.bad, look: last ? D.last : D.look, kind: r.int(0, 15), name: last ? 'A pet lizard' : r.pick(D.names) };
    if (it.bad) { it.look = 'gift'; it.name = 'Power-up decoy'; }
    this.items.push(it);
  }
  take(it) {
    if (!it || it.gone) return false;
    it.gone = true; const g = this.g;
    if (it.bad) { this.miss(); g.emit('decoy', { it }); return true; }
    g.emit('grab', { it, skin: this.skin, push: !!this.def.push });
    if (this.def.buy) { g.feed.bump('hype', 2); g.feed.bump('handle', 0.5); if (this.def.rush) { g.feed.bump('credit', -40); g.feed.p.spent += 40; } }
    if (this.skin === 'butterfly') g.feed.bump('handle', -1);
    if (this.def.calm && this.skin !== 'mal') g.feed.bump('aware', 0.5);
    this.hit(T.scorePick, it.t < 1.2);
    return true;
  }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const D = this.def;
    if (I.px !== null && I.px !== undefined) { this.cx = I.px; this.cy = I.py; }
    else { this.cx = clamp(this.cx + I.mx * T.cursorPerS * dt, -1, 1); this.cy = clamp(this.cy + I.mz * T.cursorPerS * dt, -1, 1); }
    const live = this.items.filter(i => !i.gone).length;
    if ((this.spawn -= dt) <= 0 && live < T.swarmLive + (D.rush ? 2 : 0) && live < this.n - this.got + 1) { this.add(); this.spawn = T.swarmGapS * (D.rush ? 0.5 : 1); }
    for (const it of this.items) {
      if (it.gone) continue;
      it.t += dt; const k = D.calm ? 0.6 : 1 + this.got * 0.04;
      it.x += (it.vx + Math.sin(it.t * 1.3 + it.ph) * 0.08) * k * dt; it.y += (it.vy + Math.cos(it.t * 1.1 + it.ph) * 0.06) * k * dt;
      if (Math.abs(it.x) > 0.9) it.vx *= -1; if (Math.abs(it.y) > 0.8) it.vy *= -1;
      it.x = clamp(it.x, -0.92, 0.92); it.y = clamp(it.y, -0.82, 0.82);
      if (it.t > it.life) { it.gone = true; it.lost = true; if (!it.bad && !D.calm) { this.miss(); this.g.emit('escaped', { it, push: !!D.push }); } }
    }
    this.items = this.items.filter(i => !i.gone);
    if (I.actP) { if (!this.take(this.aim)) this.g.emit('deny'); }
  }
}

// ---------------------------------------------------------------- keep or skip
export const SIFTS = {
  surf: { yes: 'Keep', no: 'Skip', free: 1, head: 'For you' },
  chat: { yes: 'Agree', no: 'Push back', free: 1, head: 'Group chat' },
  quiz: { yes: 'Bargain', no: 'Pass', head: 'School™ quiz', rule: 'Take the deals. Pass on anything without a discount.' },
  support: { yes: 'Choose', no: 'Skip', head: 'Customer assistance', rule: 'Choose anything that might reach a real person.' },
  cola: { icon: 1, yes: 'Say it', no: 'Bite back', head: 'Fizz Rewards', rule: 'Only pure praise for Fizz counts.' },
  loop: { yes: 'Next line', no: 'Next line', free: 1, head: 'Previously on' },
  spin: { yes: 'Air it', no: 'Bury it', head: 'Press office', rule: 'Air what flatters the nation. Bury the rest.' },
  films: { icon: 7, yes: "That's him", no: 'Not him', head: 'DelGlacey Murdoch', rule: 'Find his roles. None of them earned two stars.' },
  plea: { yes: 'Include', no: 'Strike out', head: 'Petition to FeedTech', rule: 'Include whatever makes her case.' },
  skim: { yes: 'Listen', no: 'Skip ahead', free: 1, head: "Violet's list", rule: 'Catch a piece here and there.' },
  facts: { yes: 'Tell her', no: 'Let it go', head: 'Something to tell her', rule: 'Keep what is real. Let the ads go.' },
};
export class Sift extends Mode {
  constructor(g, s) {
    super(g, s); this.def = SIFTS[this.skin] || SIFTS.surf; this.fixed = true; this.panel = true;
    this.deck = (s.items || [['+', 'Something shiny'], ['-', 'Something dull']]).map(([k, text], i) => ({ good: k === '+', text, icon: this.def.icon ?? iconFor(text, i) }));
    this.n = this.deck.length; this.i = -1; this.right = 0; this.gap = 0.3; this.card = null; this.counter = 0; this.last = null; this.minT = 0;
  }
  get verbs() { return { act: this.def.yes, alt: this.def.no }; }
  get meters() { return this.def.free ? [] : [[this.skin === 'cola' ? 'Fizz points' : 'Right', this.right / this.n, this.skin === 'cola' ? this.counter : this.right]]; }
  deal() { this.i++; if (this.i >= this.n) { this.card = null; if (this.s.fail) { this.collapse = 1.5; this.g.emit('collapse'); } else { if (this.right === this.n || this.def.free) this.misses = 0; this.finish(); } return; } this.card = { ...this.deck[this.i], t: 0, life: T.siftS * this.win * (this.def.free ? 1.3 : 1) + this.deck[this.i].text.length * 0.03 }; this.g.emit('deal'); }
  answer(keep) {
    const c = this.card, g = this.g, f = g.feed; if (!c) return;
    this.card = null; this.got++; this.gap = T.siftGapS;
    const ok = this.def.free ? keep !== null : keep === c.good;
    this.last = { ok, keep, text: c.text };
    if (this.def.free) {
      if (this.skin === 'skim') { if (keep) f.bump('aware', 1); }
      else if (keep) { f.bump('hype', 4); f.bump('handle', 1.5); } else if (keep === false) { f.bump('handle', -1.5); f.bump('aware', 1); }
      if (keep !== null) { this.right++; this.score(T.scorePick); }
    } else if (ok) { this.right++; this.counter += 10; this.chain++; this.score(T.scorePick + this.chain * 5); if (this.skin === 'facts' || this.skin === 'plea') f.bump('aware', 1); if (this.skin === 'cola' || this.skin === 'quiz') f.bump('handle', 1); }
    else { this.misses++; this.chain = 0; this.counter = Math.max(0, this.counter - 10); }
    g.emit('sifted', { ok, keep, free: !!this.def.free });
  }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt);
    if (this.collapse > 0) { if ((this.collapse -= dt) <= 0) { this.over = true; this.g.cleared(); } return; }
    if (!this.card) { if ((this.gap -= dt) <= 0) this.deal(); return; }
    this.card.t += dt;
    if (this.card.t < 0.2) return;
    if (I.actP || I.dir === 1) this.answer(true);
    else if (I.altP || I.dir === 3) this.answer(false);
    else if (this.card.t > this.card.life) this.answer(null);
  }
}

// ---------------------------------------------------------------- rhythm
export class Dance extends Mode {
  constructor(g, s) {
    super(g, s); this.panel = true; this.fixed = true; this.minT = 0;
    const total = Math.max((s.n || 3) * T.dancePerRound, Math.round(this.talkT / T.beatS)); this.notes = []; this.beat = -4; this.groove = 0.5; this.judged = 0;
    let b = 0, lane = 1;
    for (let i = 0; i < total; i++) {
      lane = (lane + this.r.int(1, 3)) % 4; this.notes.push({ b, lane, i });
      b += i > 8 && this.r() < 0.25 ? 0.5 : this.r() < 0.2 ? 2 : 1;
    }
    this.n = total; this.len = b; this.flash = [0, 0, 0, 0];
    g.p.pose = 'dance'; g.p.hidden = false;
    if (s.skin === 'rain') {
      // everyone joins in, in a ring around Titus
      g.put(g.p, { x: 0, z: 0.3, yaw: 0 });
      const all = g.actors.filter(a => a !== g.p && !a.hidden);
      all.forEach((a, i) => { const ang = (i - (all.length - 1) / 2) * 0.75 + Math.PI; g.put(a, { x: Math.sin(ang) * 1.5, z: 0.3 + Math.cos(ang) * 1.5, yaw: (i - 1.5) * 0.2 }); a.pose = 'dance'; });
      this.front = 0;
    } else if (g.L.id === 'party') {
      g.put(g.p, { x: 0, z: 0.5, yaw: 0 }); this.front = 0;
      const all = g.actors.filter(a => a !== g.p && !a.hidden), spots = [[-1.5, -0.6], [1.6, -0.8], [-0.4, -2.2], [2.8, -2.4], [-2.8, -2.2]];
      all.forEach((a, i) => { const [x, z] = spots[i % 5]; g.put(a, { x, z, yaw: -x * 0.15 }); a.pose = 'dance'; });
    }
    this.prices = this.skin === 'club';
  }
  get progress() { return clamp(this.judged / this.n, 0, 1); }
  get count() { return this.chain > 2 ? `${this.chain} in a row` : `${this.got} / ${this.n}`; }
  get meters() { return [[this.prices ? 'Hype' : 'Groove', this.groove, `${Math.round(this.groove * 100)}`]]; }
  get pulse() { return ((this.beat % 1) + 1) % 1; }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, prev = Math.floor(this.beat);
    this.beat += dt / T.beatS;
    if (Math.floor(this.beat) !== prev) g.emit('beat', { b: Math.floor(this.beat) });
    for (let i = 0; i < 4; i++) this.flash[i] = Math.max(0, this.flash[i] - dt * 5);
    const win = T.danceWindowS * this.win / T.beatS, easy = g.o.difficulty === 'story';
    let lane = I.dir ?? -1;
    const any = lane < 0 && I.actP;
    if (lane >= 0 || any) {
      const nt = this.notes.find(n => !n.done && Math.abs(n.b - this.beat) < win && (n.lane === lane || (any && (easy || I.tap))));
      if (nt) {
        nt.done = true; this.judged++; this.got++; this.chain++; this.flash[nt.lane] = 1; this.groove = Math.min(1, this.groove + 0.06);
        const perfect = Math.abs(nt.b - this.beat) * T.beatS < T.dancePerfectS * this.win; if (perfect) g.stats.perfect++;
        this.score(10 + (perfect ? 10 : 0) + Math.min(10, this.chain));
        g.feed.bump('hype', 1); g.emit('step', { perfect, chain: this.chain, lane: nt.lane });
      } else if (lane >= 0) { this.flash[lane] = 0.3; }
    }
    for (const nt of this.notes) if (!nt.done && this.beat - nt.b > win) { nt.done = true; nt.missed = true; this.judged++; this.groove = Math.max(0, this.groove - 0.05); this.miss(); }
    if (this.judged >= this.n && this.beat > this.len + 1) { if (this.misses > this.n * 0.1) this.misses = 1; else this.misses = 0; this.finish(); }
  }
}

// ---------------------------------------------------------------- browse, never buy
const WARES = ['Industrial searchlight', 'Wearable tesla coil', 'Cinnamon bun by the barrow', 'Collectible action figures', 'Home surgery kit', 'Sequined ball gown'];
export class Resist extends Mode {
  constructor(g, s) {
    super(g, s); this.minT = 0;
    const K = this.L.room?.kiosks || [[-4, 4], [4, 4], [0, -4]];
    this.stops = K.slice(0, s.n || 6).map(([x, z], i) => { const o = this.L.open(x + (x < 0 ? 1.7 : -1.7), z); return { i, x: o.x, y: 0, z: o.z, kx: x, kz: z, k: 0, done: false, label: WARES[i % 6] }; });
    this.n = this.stops.length; this.caved = 0;
    g.put(g.p, 'start'); g.p.pose = null;
    if (s.with) this.mate = this.borrow(s.with, { x: g.p.x + 1.2, z: g.p.z + 0.5 });
    g.feed.rate = 0.6;
  }
  get open() { return this.stops.filter(s => !s.done); }
  get verbs() { return { act: 'Browse' }; }
  get meters() { return this.near ? [['Interest', this.near.k / T.browseLimit, this.near.k >= T.browseNeed ? 'Let go!' : `${Math.round(this.near.k * 100)}%`, this.near.k > 0.85 ? 'red' : '']] : [['Unreadable', 1 - this.g.feed.p.handle / 100, `${Math.round(100 - this.g.feed.p.handle)}%`]]; }
  perk(cat) { this.caved++; this.misses++; this.g.emit('warn', { s: 'You bought something. Violet sighs.' }); }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, p = g.p;
    this.near = this.open.find(s => dist2(s, p) < T.browseM) || null;
    const holding = this.near && (I.act || I.use);
    walk(g, p, dt, holding ? 0 : I.mx, holding ? 0 : I.mz, I.yaw, T.roamMps * (I.run ? 1.3 : 1));
    p.pose = holding ? 'thumbs' : null;
    for (const s of this.open) {
      if (s === this.near && holding) {
        p.yaw = turn(p.yaw, yawTo(p.x, p.z, s.kx, s.kz), 8, dt);
        const was = s.k; s.k += T.browseFillPerS * (1 + this.got * 0.1) * dt * (g.hurt > 1 ? 1.15 : 1);
        if (was < T.browseNeed && s.k >= T.browseNeed) g.emit('ready');
        if (s.k >= T.browseLimit) { s.done = true; s.caved = true; this.caved++; this.misses++; g.feed.bump('handle', 5); g.emit('caved', { s }); this.got++; if (this.got >= this.n) this.finish(); }
      } else if (s.k >= T.browseNeed) {
        s.done = true; g.feed.bump('handle', -4); g.feed.bump('aware', 2); g.stats.resisted++;
        g.emit('task', { x: s.kx, y: 1, z: s.kz, skin: 'resist' }); this.hit(T.scoreSpot, s.k < T.browseNeed + 0.12, 'Browsed, not bought');
      } else s.k = Math.max(0, s.k - T.browseDrainPerS * dt);
    }
    if (this.mate) { const a = this.mate; if (dist2(a, p) > 2.5) follow(g, a, p, Math.max(2.5, p.speed * 1.1), dt, 2); else { a.speed = 0; a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 4, dt); } }
  }
}

// ---------------------------------------------------------------- the steak maze
export class Maze extends Mode {
  constructor(g, s) {
    super(g, s); this.minT = 0; this.n = 1;
    const M = this.M = this.L.maze; this.goal = { i: 0, x: M.goal.x, y: 0, z: M.goal.z, label: 'Center of the maze' };
    g.put(g.p, { x: M.start.x - 0.6, z: M.start.z, yaw: Math.PI }); g.p.pose = null;
    this.route = this.L.route(M.start.x, M.start.z, M.goal.x, M.goal.z);
    this.total = 0; for (let i = 1; i < this.route.length; i++) this.total += dist2(this.route[i - 1], this.route[i]);
    this.rival = this.borrow(s.with || 'violet', { x: M.start.x + 0.6, z: M.start.z, yaw: Math.PI });
    this.leg = 0; this.ran = 0; this.best = 0; this.left = this.total; this.probe = 0; this.cd = 0; this.dash = 0;
  }
  get open() { return [this.goal]; }
  get progress() { return this.best; }
  get count() { return this.lost ? 'Violet got there first' : ''; }
  get verbs() { return { act: 'Dash' }; }
  get meters() { return [['You', this.best, `${Math.round(this.best * 100)}%`], ['Violet', this.ran / this.total, `${Math.round(Math.min(1, this.ran / this.total) * 100)}%`]]; }
  step(dt, I) {
    if (this.over) return;
    this.tick(dt); const g = this.g, p = g.p, a = this.rival;
    this.cd -= dt; this.dash -= dt;
    if (I.actP && this.cd <= 0) { this.dash = T.dashS; this.cd = T.dashCooldownS * 2; g.emit('dash'); }
    if (this.dash > 0) walk(g, p, dt, 0, 1, p.yaw, T.dashMps * 0.8); else walk(g, p, dt, I.mx, I.mz, I.yaw, T.roamMps * 1.1);
    if ((this.probe -= dt) <= 0) {
      this.probe = 0.5; const r = this.L.route(p.x, p.z, this.goal.x, this.goal.z); let l = 0; for (let i = 1; i < r.length; i++) l += dist2(r[i - 1], r[i]);
      this.left = l; this.best = Math.max(this.best, clamp(1 - l / this.total, 0, 0.99));
    }
    if (this.leg < this.route.length) {
      // she keeps the race close
      const lead = this.ran / this.total - this.best, sp = T.rivalMps * (1 - clamp(lead * 3, -1, 1) * T.rivalBand) * (this.t < 1 ? 0 : 1);
      const w = this.route[this.leg], x0 = a.x, z0 = a.z;
      if (goTo(a, w.x, w.z, sp, dt, 0.15)) this.leg++;
      this.ran += Math.hypot(a.x - x0, a.z - z0);
      if (dist2(a, this.goal) < 1.2 && !this.lost) { this.lost = true; this.leg = this.route.length; this.ran = this.total; a.speed = 0; g.emit('warn', { s: 'Violet got there first. Catch up!' }); }
    } else a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 5, dt);
    if (dist2(p, this.goal) < 1.5) { this.best = 1; this.got = 1; this.misses = this.lost ? 1 : 0; g.emit('task', { x: p.x, y: 0, z: p.z }); this.finish(this.lost ? 'Found the center' : 'Beat Violet to the center'); }
  }
}

// ---------------------------------------------------------------- conversation
export const APPROACHES = {
  own: { name: 'Your own words', icon: '◆', tip: 'Say what you actually think' },
  feed: { name: 'Suggested by the feed', icon: '✦', tip: 'A reply picked for your profile' },
  crew: { name: 'Go with the crew', icon: '▲', tip: 'Say what your friends want to hear' },
  quiet: { name: 'Say less', icon: '○', tip: 'Hold back' },
};
export class Chat {
  constructor(g, s) { this.g = g; this.s = s; this.k = 'chat'; this.i = -1; this.score = 0; this.log = []; this.read = false; this.me = s.me || g.me; this.need = s.rounds.filter(r => r.o.some(o => o.g > 0)).length; }
  get round() { return this.s.rounds[this.i]; }
  get progress() { return clamp(this.i / this.s.rounds.length, 0, 1); }
  get canLook() { return !this.read && !!this.round?.o.some(o => o.g > 0); }
  order() { const r = rng(hashStr(this.round.q.id)), o = this.round.o.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = r.int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  advance() { this.i++; this.read = false; return this.i < this.s.rounds.length; }
  // Spend awareness to see which answer is the honest one.
  look() {
    const f = this.g.feed;
    if (!this.canLook || f.p.aware < T.lookCost) { this.g.emit('deny', { why: 'Read the news and look around to build awareness' }); return false; }
    f.bump('aware', -T.lookCost); this.read = true; this.g.emit('insight'); return true;
  }
  choose(i) {
    const o = this.round.o[i]; if (!o) return null;
    const g = this.g, f = g.feed; this.log.push(o.g);
    if (!g.skipping) {
      if (o.a === 'own') { f.bump('aware', T.ownAware); f.bump('handle', -3); f.p.own++; }
      else if (o.a === 'feed') { f.bump('hype', T.feedHype); f.bump('handle', 4); f.p.sponsored++; }
      else if (o.a === 'crew') { f.bump('hype', T.crewHype); f.bump('handle', 2); }
      else f.bump('aware', T.quietAware);
    }
    if (o.g > 0) { this.score++; g.add(T.scoreGood * (this.read ? 0.6 : 1), 'That landed'); g.stats.good++; }
    g.emit(o.g > 0 ? 'right' : o.g < 0 ? 'wrong' : 'even', { a: o.a });
    return [...(o.say ? [o.say] : []), ...o.r];
  }
}
