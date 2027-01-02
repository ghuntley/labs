// Forward-moving courses: matrix runs, glides, flights and drives.
// The player travels along s with lateral freedom in x and y.
import { T, FEEL } from './tuning.js';
import { clamp, damp, rng, sat, lerp } from './util.js';
import { paceLines } from './voice.js';

// kind sets the look; w/h half extents of the corridor; ground locks y.
const C = (o) => ({ kind: 'matrix', len: 1400, speed: 55, w: 14, h: 8, gates: 8, gap: 4.2, pickups: 30, hazards: 0, foes: 0, beams: 0, fire: true, dmg: 1, ...o });
export const COURSES = {
  dream: C({ theme: 'dream', len: 900, speed: 45, gates: 5, gap: 6, pickups: 24, fire: false, safe: true, label: 'Chase the dream of the matrix' }),
  nerve: C({ kind: 'nerve', theme: 'nerve', len: 900, speed: 40, w: 7, h: 7, gates: 8, gap: 3.4, pickups: 20, fire: false, safe: true, label: 'Hold still through the surgery' }),
  home: C({ theme: 'bama', len: 1500, speed: 60, w: 20, h: 10, gates: 7, gap: 6.5, pickups: 45, fire: false, safe: true, label: 'Fly home through the matrix' }),
  library: C({ theme: 'bama', len: 900, speed: 55, gates: 6, gap: 4.5, pickups: 20, label: 'Count the windows in the library ice' }),
  probe: C({ theme: 'sensenet', len: 1300, speed: 50, gates: 9, gap: 4.2, hazards: 10, pickups: 24, label: 'Map a route through Sense/Net ice' }),
  mainline: C({ theme: 'sensenet', len: 1300, speed: 58, gates: 9, gap: 4, hazards: 10, foes: 6, label: 'Break through the Sense/Net gates' }),
  spheres: C({ theme: 'spheres', len: 1100, speed: 50, gates: 4, gap: 5, hazards: 14, pickups: 30, foes: 4, label: 'Glide through the custodial spheres' }),
  hold: C({ theme: 'spheres', len: 1000, speed: 45, gates: 3, gap: 5, foes: 12, pickups: 12, label: 'Hold the line open for Molly' }),
  reverse: C({ theme: 'sensenet', len: 1000, speed: 80, gates: 7, gap: 4.6, pickups: 30, fire: false, label: 'Back out and pull the subprograms home' }),
  copenhagen: C({ theme: 'paradise', len: 1100, speed: 55, gates: 5, gap: 5, pickups: 30, foes: 3, label: 'Find the blue Bell Europa glyph' }),
  kirensk: C({ kind: 'air', theme: 'siberia', craft: 'nightwing', len: 1500, speed: 55, w: 22, h: 9, gates: 7, gap: 7, beams: 14, pickups: 16, fire: false, label: 'Glide the Nightwing toward Kirensk' }),
  zerog: C({ theme: 'bama', len: 1100, speed: 55, gates: 8, gap: 4.2, foes: 5, label: 'Practise a run in zero gravity' }),
  berne: C({ theme: 'berne', len: 1300, speed: 60, gates: 6, gap: 5, hazards: 8, pickups: 20, label: 'Climb toward the white cube over Berne' }),
  scooter: C({ kind: 'space', theme: 'orbit', craft: 'scooter', len: 1300, speed: 55, w: 20, h: 12, gates: 8, gap: 6.5, hazards: 10, pickups: 16, fire: false, label: 'Ride the scooter out to Marcus Garvey' }),
  ladder: C({ theme: 'sikkim', len: 1000, speed: 55, gates: 6, gap: 4.6, foes: 5, pickups: 20, label: 'Trace who owns Bockris Systems' }),
  records: C({ theme: 'freeside', len: 1100, speed: 60, gates: 7, gap: 4.4, foes: 8, hazards: 6, label: 'Ride the phone line into Freeside security' }),
  trike: C({ kind: 'road', theme: 'road', craft: 'trike', ground: true, len: 1100, speed: 38, w: 6, h: 0, gates: 6, gap: 3.2, hazards: 12, pickups: 20, fire: false, label: 'Ride the trike across Freeside' }),
  approach: C({ theme: 'ta', len: 1200, speed: 60, gates: 6, gap: 5, foes: 6, pickups: 20, label: 'Follow the Flatline to the Tessier-Ashpool ice' }),
  axis: C({ kind: 'tube', theme: 'axis', len: 900, speed: 40, w: 5, h: 5, gates: 8, gap: 3, pickups: 24, fire: false, label: 'Fall up the axis into Straylight' }),
  kuang: C({ theme: 'kuang', len: 1300, speed: 55, gates: 7, gap: 4.6, foes: 10, hazards: 8, label: 'Grow Kuang toward the T-A core' }),
  arches: C({ theme: 'kuang', len: 1200, speed: 60, gates: 8, gap: 4.4, foes: 8, beams: 6, label: 'Steer Kuang across the emerald arches' }),
  dock: C({ kind: 'space', theme: 'dock', craft: 'garvey', len: 1100, speed: 40, w: 16, h: 10, gates: 8, gap: 5.5, hazards: 6, pickups: 10, fire: false, label: 'Tow Haniwa into the Straylight dock' }),
  cart: C({ kind: 'road', theme: 'stray', craft: 'cart', ground: true, len: 900, speed: 26, w: 3.6, h: 0, gates: 5, gap: 2.4, hazards: 14, pickups: 20, fire: false, label: 'Lean through the corridors of Straylight' }),
  cart2: C({ kind: 'road', theme: 'stray', craft: 'cart', ground: true, len: 800, speed: 30, w: 3.6, h: 0, gates: 4, gap: 2.4, hazards: 14, pickups: 16, fire: false, label: 'Hold on as the cart screams onward' }),
  mercury: C({ kind: 'nerve', theme: 'mercury', len: 800, speed: 45, w: 7, h: 7, gates: 8, gap: 3.6, pickups: 24, fire: false, safe: true, label: 'Follow the dub home' }),
  breach: C({ theme: 'core', craft: 'kuang', len: 1600, speed: 75, w: 18, h: 10, gates: 8, gap: 5, foes: 12, hazards: 10, label: 'Drive Kuang through the Tessier-Ashpool ice' }),
  shadow: C({ theme: 'shadow', craft: 'kuang', len: 1300, speed: 70, w: 18, h: 10, gates: 5, gap: 5.5, beams: 14, foes: 8, chaser: true, label: 'Outrun the shadow, then dive into it' }),
  overbeach: C({ kind: 'air', theme: 'overbeach', craft: 'kuang', len: 1300, speed: 60, w: 24, h: 10, gates: 7, gap: 8, pickups: 30, fire: false, safe: true, label: 'Bank Kuang over the silver beach' }),
  sting: C({ theme: 'core', craft: 'kuang', len: 1700, speed: 80, w: 18, h: 10, gates: 8, gap: 5, foes: 22, beams: 8, fury: true, label: 'Dive for the lock beneath the blue towers' }),
  october: C({ theme: 'bama', len: 1200, speed: 55, w: 20, h: 10, gates: 6, gap: 7, pickups: 30, fire: false, safe: true, label: 'One last run past the Fission Authority' }),
  // live co-op
  raid: C({ theme: 'ta', len: 1e9, speed: 60, w: 18, h: 10, gates: 0, pickups: 0, raid: true, label: 'Break the shared ice' }),
};

export class Course {
  constructor(id, { seed = 1, quick = false, assist = 0, ease = 0, lines = [], voiced = null } = {}) {
    const d = this.def = COURSES[id]; if (!d) throw new Error('no course ' + id);
    this.id = id; this.r = rng(seed * 7919 + id.length);
    this.len = quick ? Math.min(d.len, d.speed * 4) : d.len; this.k = this.len / d.len;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.s = 0; this.t = 0; this.speed = d.speed * 0.6;
    this.hp = T.courseHp; this.boost = 1; this.boosting = false; this.cool = 0; this.roll = 0; this.rollCool = 0; this.rollDir = 1; this.safe = 0;
    this.score = 0; this.combo = 0; this.comboT = 0; this.got = 0; this.gatesHit = 0; this.gatesMissed = 0; this.kills = 0; this.fury = 0; this.furyT = 0;
    this.dmgK = (assist ? T.assistDmg : 1) * (1 - ease); this.gapK = 1 + ease + (assist ? 0.25 : 0);
    this.events = []; this.done = false; this.failed = false; this.target = null; this.quick = quick;
    this.lines = lines.map((l, i) => ({ ...l, at: 0.06 + 0.85 * i / Math.max(1, lines.length) }));
    this.pace = 1; this.held = 0;
    if (voiced && lines.length) {
      // lengthen the flight, then ease off, so the dialogue fits inside it
      const secs = lines.map(l => (l.t === 'say' ? voiced(l) || l.text.length / 15 : 0)), base = this.len / d.speed, p = paceLines(secs, base);
      this.len = Math.max(this.len, Math.min(T.voiceRunMaxM, this.len * p.total / base)); this.k = this.len / d.len;
      this.pace = this.len / d.speed / p.total; this.speed *= this.pace; this.lines.forEach((l, i) => { l.at = p.at[i]; });
    }
    this.items = []; this.nid = 1; this.chase = 0;
    if (!d.raid) this.build();
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  add(o) { o.id = this.nid++; this.items.push(o); return o; }
  build() {
    const d = this.def, r = this.r, L = this.len, n = v => (this.quick ? Math.min(v, 2) : Math.round(v * this.k));
    const gap = d.gap * this.gapK; let gx = 0, gy = 0;
    const G = n(d.gates), marks = [];
    for (let i = 0; i < G; i++) {
      const s = L * (0.12 + 0.82 * (G === 1 ? 0.5 : i / (G - 1)));
      gx = clamp(gx + r.range(-0.7, 0.7) * d.w, -d.w + gap * 0.6, d.w - gap * 0.6); gy = d.ground ? 0 : clamp(gy + r.range(-0.7, 0.7) * d.h, -d.h + gap * 0.5, d.h - gap * 0.5);
      const wall = d.kind === 'matrix' && !d.safe && i % 2 === 1;
      this.add({ type: 'gate', s, x: gx, y: gy, r: gap, wall, hp: wall && d.fire ? 60 : 0, max: 60 }); marks.push([s, gx, gy]);
    }
    const along = s => { let a = [0, 0, 0]; for (const m of marks) { if (m[0] > s) { const t = sat((s - a[0]) / (m[0] - a[0])); return [lerp(a[1], m[1], t), lerp(a[2], m[2], t)]; } a = m; } return [a[1], a[2]]; };
    const near = s => marks.some(m => Math.abs(m[0] - s) < d.speed * 0.5);
    const P = n(d.pickups);
    for (let i = 0; i < P; i += 5) {
      const s0 = L * (0.06 + 0.88 * i / P), off = r.chance(0.3) ? r.range(-0.5, 0.5) * d.w : 0;
      for (let j = 0; j < 5 && i + j < P; j++) { const s = s0 + j * d.speed * 0.14; if (near(s)) continue; const [x, y] = along(s); this.add({ type: 'bit', s, x: clamp(x + off, -d.w, d.w), y: d.ground ? 0 : y + Math.sin(j) * 0.8, r: d.ground ? 1.1 : 1.8, gold: off !== 0 }); }
    }
    const spread = (cnt, f) => { cnt = n(cnt); for (let i = 0; i < cnt; i++) { let s = L * (0.15 + 0.78 * (i + r()) / cnt); if (near(s)) s += d.speed * 0.6; if (s < L - 20 && !near(s)) f(s, i); } };
    spread(d.hazards, s => { const [x, y] = along(s), rad = d.ground ? 0.9 : d.w * 0.2; this.add({ type: 'rock', s, x: clamp(x + r.range(-1.5, 1.5) * rad, -d.w, d.w), y: d.ground ? 0 : clamp(y + r.range(-1.5, 1.5) * rad, -d.h, d.h), r: rad, seed: r() }); });
    spread(d.beams, (s, i) => this.add({ type: 'beam', s, x: r.range(-0.7, 0.7) * d.w, y: r.range(-0.7, 0.7) * d.h, vert: i % 2 === 0, r: 1.3, amp: r.range(0.1, 0.35), ph: r() * 6 }));
    spread(d.foes, s => this.add({ type: 'foe', s, x: r.range(-0.8, 0.8) * d.w, y: r.range(-0.8, 0.8) * d.h, r: 2.2, hp: 40, max: 40, ph: r() * 6, shot: r.range(0.5, 1.5) }));
    this.items.sort((a, b) => a.s - b.s);
  }
  get progress() { return sat(this.s / this.len); }
  beamPos(b) { return (b.vert ? b.x + Math.sin(this.t * 1.3 + b.ph) * b.amp * this.def.w : b.y + Math.sin(this.t * 1.3 + b.ph) * b.amp * this.def.h); }

  hurt(n, why) {
    if (this.safe > 0 || this.roll > 0 || this.done || this.furyT > 0) return false;
    if (this.def.safe || this.quick) { this.emit('bump', { why }); this.combo = 0; this.safe = 0.5; return true; }
    let dmg = n * this.dmgK * this.def.dmg;
    if (FEEL.lastSliver && this.hp > 30 && dmg >= this.hp) dmg = this.hp - 5;
    this.hp = Math.max(0, this.hp - dmg); this.safe = T.courseMercySec; this.combo = 0; this.speed *= 0.8;
    this.emit('hurt', { why, dmg });
    if (this.hp <= 0) { this.failed = true; this.why = why; this.emit('fail', { why }); }
    return true;
  }
  award(n, type, o) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 2.5;
    const pts = Math.round(n * (1 + Math.min(this.combo, 20) * 0.05) / 10) * 10; this.score += pts;
    if (this.def.fury) { this.fury = Math.min(1, this.fury + n / 1500); if (this.fury >= 1 && this.furyT <= 0) { this.furyT = 6; this.fury = 0; this.emit('fury'); } }
    this.emit(type, { pts, combo: this.combo, ...o });
  }

  // inp: {mx, my, fire, boost, brake, roll}
  step(dt, inp) {
    if (this.done || this.failed) return;
    const d = this.def; this.t += dt;
    this.safe -= dt; this.cool -= dt; this.rollCool -= dt; this.roll -= dt; this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if (this.furyT > 0) { this.furyT -= dt; if (this.furyT <= 0) this.emit('furyEnd'); }
    const span = d.ground ? 9 : d.w * 1.5 * T.courseSteer;
    if (inp.roll && this.rollCool <= 0) { this.roll = T.rollSec; this.rollCool = T.rollCoolSec; this.rollDir = inp.mx < -0.1 ? -1 : 1; this.emit('roll'); }
    else if (inp.roll) this.emit('deny');
    const tx = (inp.mx || 0) * span + (this.roll > 0 ? this.rollDir * span * 0.6 : 0), ty = d.ground ? 0 : (inp.my || 0) * span * 0.8;
    this.vx = damp(this.vx, tx, T.courseAccel, dt); this.vy = damp(this.vy, ty, T.courseAccel, dt);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (Math.abs(this.x) > d.w) { this.x = clamp(this.x, -d.w, d.w); this.vx = 0; }
    if (Math.abs(this.y) > d.h) { this.y = clamp(this.y, -d.h, d.h); this.vy = 0; }
    const wantB = !!inp.boost && this.boost > (this.boosting ? 0 : 0.15);
    if (wantB && !this.boosting) this.emit('boost');
    this.boosting = wantB; this.boost = sat(this.boost + (wantB ? -T.boostDrain : T.boostRegen) * dt);
    let target = d.speed * this.pace * (wantB ? T.courseBoost : inp.brake ? T.courseBrake : 1) * (this.furyT > 0 ? 1.25 : 1);
    // hold the finish back a little while a line is still being spoken
    if (inp.owed > 0.3 && this.held < T.voiceRunHoldSec) {
      const fit = (this.len - this.s) / (inp.owed + 0.4);
      if (fit < target) { target = Math.max(fit, d.speed * T.voiceRunHoldPace); this.held += dt; }
    }
    this.speed = damp(this.speed, target, 2.5, dt);
    const s0 = this.s; this.s += this.speed * dt;
    if (FEEL.regen && this.safe < -3) this.hp = Math.min(T.courseHp, this.hp + 3 * dt);
    if (d.chaser) this.chase = this.progress;

    while (this.lines.length && this.progress >= this.lines[0].at) this.emit('line', { line: this.lines.shift() });

    // targeting and fire
    this.target = null; let best = 1e9;
    if (d.fire) for (const it of this.items) {
      if (it.dead || !(it.hp > 0)) continue; const ds = it.s - this.s; if (ds < 4 || ds > T.fireRangeM) continue;
      const ang = Math.atan2(Math.hypot(it.x - this.x, it.y - this.y), ds) * 57.3; if (ang < T.lockDeg + (it.type === 'core' ? 20 : 0) && ang + ds * 0.03 < best) { best = ang + ds * 0.03; this.target = it; }
    }
    if (inp.fire && d.fire && this.cool <= 0) {
      this.cool = T.fireCoolSec * (this.furyT > 0 ? 0.6 : 1); const t = this.target;
      this.emit('fire', { x: t ? t.x : this.x, y: t ? t.y : this.y, s: t ? t.s : this.s + 120, hit: !!t });
      if (t) this.damage(t, T.fireDmg * (this.furyT > 0 ? 2 : 1));
    } else if (inp.firePressed && !d.fire) this.emit('deny');

    for (const it of this.items) {
      if (it.dead || it.gone) continue;
      const ds = it.s - this.s;
      if (it.type === 'foe') {
        if (ds < 220) {
          it.s += this.speed * (it.hold ?? 0.55) * dt; it.x = clamp(it.x + Math.sin(this.t * 1.1 + it.ph) * 4 * dt, -d.w, d.w); it.y = clamp(it.y + Math.cos(this.t * 0.9 + it.ph) * 2.5 * dt, -d.h, d.h);
          it.life = (it.life || 0) + dt; if (it.life > 7) it.hold = 0;
          it.shot -= dt;
          if (it.shot <= 0 && ds > 30 && ds < 150) {
            it.shot = 2.2 + this.r(); const miss = FEEL.firstMiss && !it.fired ? 4 : 0; it.fired = true;
            this.add({ type: 'bolt', s: it.s, x: it.x, y: it.y, tx: this.x + miss, ty: this.y + miss * 0.5, r: 1.3, v: 50 }); this.emit('foeFire', { it });
          }
        }
      } else if (it.type === 'bolt') {
        it.s -= it.v * dt; const tt = Math.max(0.05, (it.s - this.s) / (it.v + this.speed));
        it.x += (it.tx - it.x) / tt * dt; it.y += (it.ty - it.y) / tt * dt;
      } else if (it.type === 'core') { it.s = this.s + it.ahead; continue; }
      if (it.type === 'bit' && ds < 10 && ds > -2 && Math.hypot(it.x - this.x, it.y - this.y) < it.r * 2.5) { it.x = damp(it.x, this.x, 10, dt); it.y = damp(it.y, this.y, 10, dt); }
      if (it.s > this.s || (it.s < s0 - 5 && it.type !== 'bolt')) { if (it.s < s0 - 5) it.gone = true; continue; }
      it.gone = true;
      const dist = Math.hypot(it.x - this.x, it.y - this.y);
      switch (it.type) {
        case 'bit': if (dist < it.r * T.pickupScale) { it.dead = true; this.got++; this.boost = sat(this.boost + 0.04); this.award(it.gold ? 100 : 50, 'bit', { it }); this.onBit?.(it); } break;
        case 'gate':
          if (dist < it.r + 0.8 || it.open) { this.gatesHit++; this.boost = sat(this.boost + 0.15); this.award(dist < it.r * 0.4 ? 300 : 200, 'gate', { it, perfect: dist < it.r * 0.4 }); }
          else { this.gatesMissed++; if (it.wall) this.hurt(T.gateDmg, 'You hit solid ice'); else { this.combo = 0; this.emit('miss', { it }); } }
          break;
        case 'rock': case 'foe':
          if (dist < it.r + 0.8 * T.courseHurt + (d.ground ? 0.3 : 0.4)) { if (this.furyT > 0 && it.type === 'foe') this.damage(it, 999); else { this.hurt(T.hazardDmg, it.type === 'foe' ? 'Black ice caught you' : d.ground ? 'You clipped an obstacle' : 'You flew into an obstacle'); if (it.type === 'foe') it.dead = true; } }
          else if (dist < it.r + T.nearMissM) this.award(100, 'near', { it });
          break;
        case 'beam': { const o = Math.abs((it.vert ? this.x : this.y) - this.beamPos(it)); if (o < it.r) this.hurt(T.hazardDmg, d.kind === 'air' ? 'A ground laser found you' : 'A trace beam burned through'); else if (o < it.r + 2) this.award(100, 'near', { it }); break; }
        case 'bolt': if (dist < it.r * 1.2) { if (this.roll > 0) this.award(150, 'dodge', { it }); else this.hurt(8, 'A tracer burned through'); } break;
      }
    }
    if (this.items.length > 200 || (this.t * 2 | 0) !== ((this.t - dt) * 2 | 0)) this.items = this.items.filter(i => !(i.gone || i.dead) || i.s > this.s - 30 && i.type !== 'bolt');
    if (this.s >= this.len && !this.failed) { this.done = true; for (const l of this.lines) this.emit('line', { line: l }); this.lines = []; this.score += Math.round(this.hp) * 10; this.emit('finish'); }
  }
  damage(t, n) {
    if (t.type === 'core' || t.shared) { this.onHit?.(t, n); t.flash = 1; this.emit('hit', { it: t }); return; }
    t.hp -= n; t.flash = 1;
    if (t.hp > 0) { this.emit('hit', { it: t }); return; }
    if (t.type === 'gate') { t.open = true; t.hp = 0; this.award(250, 'breach', { it: t }); }
    else { t.dead = true; this.kills++; this.award(200, 'kill', { it: t }); }
  }
}

// Autopilot for demos, tests and capture.
export function coursePilot(c) {
  const d = c.def; let goal = null;
  for (const it of c.items) { if (it.dead || it.gone || it.s < c.s) continue; if (it.type === 'gate' || (it.type === 'bit' && it.s - c.s < 60) || it.type === 'core') { if (!goal || it.s < goal.s) goal = it; } }
  let gx = goal ? goal.x : 0, gy = goal ? goal.y : 0;
  if (goal?.type === 'core') { gx = Math.sin(c.t * 0.5) * d.w * 0.5; gy = Math.cos(c.t * 0.4) * d.h * 0.4; const b = c.items.find(i => i.type === 'bit' && !i.dead && !i.gone && i.s > c.s && i.s - c.s < 80); if (b) { gx = b.x; gy = b.y; } }
  for (const it of c.items) {
    if (it.dead || it.gone) continue; const ds = it.s - c.s; if (ds < 0 || ds > c.speed * 0.9) continue;
    if (it.type === 'rock' || it.type === 'foe') { const dx = gx - it.x, dy = gy - it.y, dd = Math.hypot(dx, dy), m = it.r + 2.2; if (dd < m) { if (d.ground) gx = it.x + (it.x > 0 ? -m : m); else { const a = dd > 0.1 ? Math.atan2(dy, dx) : Math.atan2(-it.y, -it.x); gx = it.x + Math.cos(a) * m; gy = it.y + Math.sin(a) * m; } } }
    if (it.type === 'beam') { const p = c.beamPos(it); if (it.vert && Math.abs(gx - p) < 3.5) gx = p + (p > 0 ? -4 : 4); if (!it.vert && Math.abs(gy - p) < 3.5) gy = p + (p > 0 ? -4 : 4); }
  }
  gx = clamp(gx, -d.w, d.w); gy = clamp(gy, -d.h, d.h);
  return { mx: clamp((gx - c.x) * 0.5 - c.vx * 0.05, -1, 1), my: clamp((gy - c.y) * 0.5 - c.vy * 0.05, -1, 1), fire: !!c.target, boost: c.boost > 0.6 && !goal };
}
