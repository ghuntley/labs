// Driving, skiing and flying: Varoom, Halogen, BlackDiamond, Talons, BomberGolf.
import { Sim, inp, dress } from '../sim.js';
import { G, T } from '../tuning.js';
import { clamp, damp, smooth, fbm, ridged, wrap, turnTo, approach, dist, yawTo, TAU, fmtTime, lerp } from '../util.js';

const PAINT = ['#d8a020', '#c02828', '#2868c8', '#28a060', '#e0e0e0', '#e06020', '#8040b0', '#20a0b0'];

/** Varoom's InitTrack: straights and arcs of one radius, closed into a loop. */
export function varoomTrack(R = 42, step = 3) {
  const pts = []; let x = 0, z = 0, th = 0;
  const go = (len, turn) => { const n = Math.max(1, Math.round(len / step)); for (let i = 0; i < n; i++) { pts.push({ x, z }); th += turn / n; x += Math.sin(th) * len / n; z -= Math.cos(th) * len / n; } };
  const arc = deg => go(Math.abs(deg) / 180 * Math.PI * R, deg / 180 * Math.PI);
  go(6 * R, 0); arc(180); go(R, 0); arc(-90); arc(180); arc(-90); go(R, 0); arc(180);
  const n = pts.length, ex = x, ez = z; let cx = 0, cz = 0;
  pts.forEach((p, i) => { p.x -= ex * i / n; p.z -= ez * i / n; cx += p.x / n; cz += p.z / n; });
  let d = 0;
  pts.forEach((p, i) => { p.x -= cx; p.z -= cz; });
  pts.forEach((p, i) => { const q = pts[(i + 1) % n]; p.d = d; d += Math.hypot(q.x - p.x, q.z - p.z); p.ry = Math.atan2(q.x - p.x, q.z - p.z); });
  return { pts, len: d };
}

export class Varoom extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.varoom;
    const tr = this.tr = varoomTrack(42, 3), R = 42; this.half = 7;
    // DipY: five dips around the origin
    const dip = (x, z) => .005 * 6 * Math.min(Math.hypot(x, z), 400) * Math.cos(5 * Math.atan2(z, x)) * .5;
    const h = (x, z) => dip(x, z) + smooth((Math.hypot(x, z) - 260) / 300) * (fbm(x * .004, z * .004) * 120);
    for (const p of tr.pts) p.y = h(p.x, p.z);
    this.world = { env: 'day', set: 'road', shadow: 45, ground: { h: (x, z) => h(x, z) - .25, kind: 'grass', size: 1100 }, road: { pts: tr.pts, half: this.half, loop: true, kerb: true } };
    this.laps = this.quick ? .04 : 2;
    const p0 = tr.pts[0];
    this.prop('gantry', p0.x, p0.z, { y: p0.y, ry: p0.ry });
    for (let i = 0; i < 4; i++) { const p = tr.pts[10 + i * 12]; this.prop('stand', p.x + Math.cos(p.ry) * 22, p.z - Math.sin(p.ry) * 22, { ry: p.ry - Math.PI / 2, y: p.y - .3 }); }
    const near = (x, z) => tr.pts.some((p, i) => i % 3 === 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < 900);
    dress(this, ['bush', 'bush', 'oak', 'pine', 'oak2'], 512, 10, 330, { avoid: near, s0: 1, s1: 1.8 });
    this.cars = [];
    for (let i = 0; i < K.cars; i++) {
      const c = this.add({ m: 'racer', tint: PAINT[i], gait: 2.9, i: 0, d: i ? -i * 9 : -K.cars * 9 + 4, lane: i % 2 ? 3 : -3, v: 0, skill: this.r.range(.9, 1.05) });
      if (!i) c.lane = 0;
      this.cars.push(c); this.place(c);
    }
    this.me = this.cars[0]; this.me.d = -K.cars * 9; this.place(this.me);
    this.count = this.quick ? 0 : 3; this.cam = { mode: 'follow', e: this.me, dist: 8.5, pitch: .2, h: 1.3, ahead: 4, fov: 60, k: 10 };
    this.ctl = { stick: true, a: 'Gas', b: 'Brake' }; this.peer = { m: 'racer' }; this.crashes = 0; this.raceT = 0;
    this.hint = 'Hold up or Gas to accelerate. Stay on the asphalt.';
  }
  at(d) {
    const { pts, len } = this.tr, n = pts.length, u = ((d % len) + len) % len, f = u / len * n, i = Math.floor(f) % n, t = f - Math.floor(f), a = pts[i], b = pts[(i + 1) % n];
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), ry: a.ry + wrap(b.ry - a.ry) * t, i };
  }
  place(c) { const p = this.at(c.d); c.x = p.x + Math.cos(p.ry) * c.lane; c.z = p.z - Math.sin(p.ry) * c.lane; c.y = p.y; c.ry = p.ry; c.i = p.i; }
  step(dt, I) {
    const K = this.K, me = this.me;
    if (this.count > 0) { const b = Math.ceil(this.count); this.count -= dt; const a = Math.ceil(this.count); this.say(a > 0 ? String(a) : 'GO!', .8); if (a !== b || this.t <= dt) this.sfx(a > 0 ? 'beep' : 'go'); return; }
    this.raceT += dt;
    const gas = I.a || I.y > .3 || (I.touch && !I.b && I.y > -.3), brake = I.b || I.y < -.3;
    const off = Math.abs(me.lane) > this.half + .5;
    me.v = approach(me.v, gas ? (off ? 22 : K.maxMps) : 0, (brake ? 40 : gas ? (off && me.v > 22 ? 25 : K.accel) : 6) * dt);
    if (brake) me.v = Math.max(0, me.v - 30 * dt);
    me.steer = damp(me.steer || 0, I.x, 10, dt);
    me.ry = wrap(me.ry - me.steer * 1.5 * clamp(me.v / 15, 0, 1) * (1 - me.v / 160) * dt);
    me.x += Math.sin(me.ry) * me.v * dt; me.z += Math.cos(me.ry) * me.v * dt;
    // track progress
    const { pts, len } = this.tr, n = pts.length; let best = me.i, bd = 1e9;
    for (let k = -6; k <= 10; k++) { const i = (me.i + k + n) % n, d = (pts[i].x - me.x) ** 2 + (pts[i].z - me.z) ** 2; if (d < bd) { bd = d; best = i; } }
    const p = pts[best], fx = Math.sin(p.ry), fz = Math.cos(p.ry), along = (me.x - p.x) * fx + (me.z - p.z) * fz;
    me.lane = (me.x - p.x) * fz - (me.z - p.z) * fx;
    let nd = p.d + along; nd += Math.round((me.d - nd) / len) * len; me.d = nd; me.i = best;
    if (Math.abs(me.lane) > 30) { this.place(Object.assign(me, { lane: 0, v: 10 })); this.say('Back on track'); }
    me.y = this.h(me.x, me.z) + .25; me.speed = me.v; me.rz = me.steer * -.03;
    const ahead = this.at(me.d + 4); me.rx = -Math.atan2(ahead.y - p.y, 4);
    if (off && me.v > 10 && this.r() < .3) this.fx('dust', me.x, me.y, me.z, { n: 1, s: 1.5 });
    for (const c of this.cars) {
      if (c === me) continue;
      const gap = c.d - me.d, band = 1 - clamp(gap / 150, -1, 1) * T.rubberBand;
      const curve = Math.abs(wrap(this.at(c.d + 30).ry - c.ry));
      c.v = approach(c.v, K.rivalMps * c.skill * band * (curve > .4 ? .85 : 1), 12 * dt); c.d += c.v * dt; c.speed = c.v;
      if (gap > 0 && gap < 25 && Math.abs(c.lane - me.lane) < 2.5) c.lane = approach(c.lane, me.lane > 0 ? -3.5 : 3.5, 3 * dt);
      this.place(c);
      const dx = me.x - c.x, dz = me.z - c.z, d = Math.hypot(dx, dz);
      if (d < 2.6 && d > 0) {
        me.x += dx / d * (2.6 - d); me.z += dz / d * (2.6 - d);
        if (this.t - (this.bumpT || -9) > .6) { this.bumpT = this.t; this.crashes++; me.v *= .7; this.sfx('crash'); this.shake(.5); this.fx('spark', (me.x + c.x) / 2, me.y + .5, (me.z + c.z) / 2, { n: 20 }); }
      }
    }
    this.cam.kick = me.v / K.maxMps; this.tone = 30 + me.v * 3;
    this.pos = 1 + this.cars.filter(c => c.d > me.d).length;
    this.progress = clamp(me.d / (len * this.laps), 0, 1);
    if (me.d >= len * this.laps) {
      this.tone = 0; this.score = Math.max(100, Math.round(5000 - this.raceT * 40 + (9 - this.pos) * 300));
      this.win(`Finished ${['1st', '2nd', '3rd'][this.pos - 1] || this.pos + 'th'} in ${fmtTime(this.raceT)}.`, this.pos === 1 ? 3 : this.pos <= 3 ? 2 : 1);
    }
  }
  hud() { return [['Place', `${this.pos || 8}/8`], ['Lap', `${clamp(Math.floor(this.me.d / this.tr.len) + 1, 1, Math.ceil(this.laps))}/${Math.ceil(this.laps)}`], ['km/h', Math.round(this.me.v * 3.6)], ['Time', fmtTime(this.raceT)]]; }
  bot() { const me = this.me, p = this.at(me.d + 14 + me.v * .3), e = wrap(yawTo(me, p) - me.ry); return inp({ x: clamp(-e * 4, -1, 1), a: true }); }
}

export class Halogen extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.halogen; this.goal = this.n(K.goalM, 60);
    // UpdateRoad's wandering trend
    let x = 0, tr = 0; this.road = [];
    for (let i = 0; i <= (this.goal + 400) / 5; i++) {
      if (i > 20) { tr = clamp(tr + this.r.sym(.5) - x * .0004, -1.6, 1.6); x += tr; }
      this.road.push({ x, y: 0, z: -i * 5, d: i * 5 });
    }
    this.road.forEach((p, i) => { const q = this.road[i + 1] || p, a = this.road[i - 1] || p; p.ry = Math.atan2(q.x - a.x, q.z - a.z); });
    this.world = { env: 'night', set: 'road', shadow: 30, ground: { flat: 'dirt', size: 6000, y: -.1, mat: { color: 0x555555 } }, road: { pts: this.road, half: K.halfWidthM + 1, loop: false }, head: { I: 500, d: 160, a: .5, y: 1.2, ty: -1 }, envOver: { I: .4, env: 2.2, gain: 1, look: { exp: 1.8, fog: [.012, .04, 0, 600], fogC: [.012, .018, .035], fogS: [0, 0, 0] } } };
    this.road.forEach((p, i) => {
      if (i % 2 === 0) for (const s of [-1, 1]) this.prop('marker', p.x + s * (K.halfWidthM + 1.6), p.z, { s: 1.2 });
      if (i % 3 === 0) for (const s of [-1, 1]) this.prop(this.r.pick(['pine', 'pinefar', 'deadtree', 'rock2']), p.x + s * this.r.range(14, 60), p.z + this.r.sym(6), { s: this.r.range(1, 1.8), ry: this.r() * 6, lod: 1 });
    });
    const e = this.road[Math.floor(this.goal / 5)]; this.prop('gantry', e.x, e.z, { ry: e.ry });
    this.me = this.add({ m: 'sedan', tint: '#b02020', ry: Math.PI, gait: 2.9, v: 0 }); this.setHp(3);
    this.cam = { mode: 'follow', e: this.me, dist: 7.5, pitch: .16, h: 1.4, ahead: 8, fov: 62, k: 12 };
    this.ctl = { stick: true, a: 'Gas', b: 'Brake' }; this.peer = { m: 'sedan' }; this.hint = 'Follow your headlights. Keep the car between the posts.';
  }
  cx(d) { const f = clamp(d / 5, 0, this.road.length - 1.001), i = Math.floor(f); return lerp(this.road[i].x, this.road[i + 1].x, f - i); }
  step(dt, I) {
    const K = this.K, me = this.me, gas = I.a || I.y > .3 || (I.touch && !I.b), brake = I.b || I.y < -.3;
    me.v = approach(me.v, gas && !brake ? K.maxMps : 0, (brake ? 30 : gas ? 10 : 4) * dt);
    me.ry = wrap(me.ry - I.x * 1.1 * clamp(me.v / 12, 0, 1) * dt);
    me.x += Math.sin(me.ry) * me.v * dt; me.z += Math.cos(me.ry) * me.v * dt; me.speed = me.v;
    const d = -me.z, off = me.x - this.cx(d);
    if (Math.abs(off) > K.halfWidthM + .6 || d < -10) {
      this.fx('spark', me.x, 1, me.z, { n: 25 }); this.sfx('crash'); this.hurt(1, 'You ran off the road in the dark.');
      me.x = this.cx(Math.max(0, d)); me.z = -Math.max(0, d); me.ry = this.road[clamp(Math.floor(d / 5), 0, this.road.length - 1)].ry; me.v *= .4; this.hurtT = 0;
      if (this.state === 'play') this.say('Off the road!', 1.2);
    }
    this.tone = me.v > 1 ? 30 + me.v * 3 : 0; this.cam.kick = me.v / K.maxMps;
    this.progress = clamp(d / this.goal, 0, 1); this.score = Math.max(0, Math.round(d));
    if (d >= this.goal) { this.tone = 0; this.score += Math.round(Math.max(0, 2000 - this.t * 20)) + this.hp * 200; this.win(`Reached the end of the night road in ${fmtTime(this.t)}.`, this.hp >= 3 && this.t < this.goal / 40 ? 3 : this.hp >= 2 ? 2 : 1); }
  }
  hud() { return [['Distance', `${Math.max(0, Math.round(-this.me.z))}/${this.goal} m`], ['km/h', Math.round(this.me.v * 3.6)]]; }
  bot() { const me = this.me, d = -me.z + 18, e = wrap(yawTo(me, { x: this.cx(d), z: -d }) - me.ry); return inp({ x: clamp(-e * 4, -1, 1), a: me.v < 42 }); }
}

export class BlackDiamond extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.blackdiamond; this.L = this.n(K.lengthM, 60);
    const h = (x, z) => -z * .32 + (fbm(x * .03, z * .03, 3, 2) - .5) * 3 + smooth((Math.abs(x) - K.widthM / 2 - 4) / 60) * (30 + fbm(x * .01, z * .01) * 60);
    this.world = { env: 'snow', shadow: 40, weather: 'snow', ground: { h, kind: 'snow', size: 1400, cz: 200, detail: 1.2 } };
    this.obs = [];
    const n = Math.round(K.objs * this.L / K.lengthM);
    for (let i = 0; i < n; i++) {
      const j = this.r.int(0, 65535), x = this.r.sym(K.widthM / 2), z = 25 + this.r() * (this.L - 35);
      const t = j & 7 ? 'tree' : j & 31 ? 'rock' : j & 63 ? 'big' : 'wolf';
      const ob = { t, x, z, r: { tree: 1.1, rock: .7, big: 1.6, wolf: .8 }[t] };
      if (t === 'wolf') { ob.e = this.add({ m: 'wolf', x, z, y: h(x, z) - .15, gait: 4, s: 1.4, speed: 6 }); ob.dir = this.r.sign(); }
      else this.prop(t === 'tree' ? 'snowpine' : t === 'rock' ? 'rock1' : 'boulder', x, z, { ry: this.r() * 6, s: t === 'tree' ? .9 : t === 'rock' ? .8 : .9 });
      this.obs.push(ob);
    }
    for (let i = 0; i < 2; i++) { const z = this.L * (.3 + i * .4); this.obs.push({ t: 'wolf', x: 0, z, r: .8, dir: 1, e: this.add({ m: 'wolf', x: 0, z, y: h(0, z), gait: 4, s: 1.4, speed: 6 }) }); }
    for (let z = 40; z < this.L; z += 80) this.prop('chairlift', K.widthM / 2 + 8, z, { y: h(K.widthM / 2 + 8, z), rx: Math.atan(.32) });
    for (let i = 0; i < 260; i++) { const s = this.r.sign(), x = s * this.r.range(K.widthM / 2 + 3, 120), z = this.r.range(-60, this.L + 120); if (Math.abs(x - K.widthM / 2 - 8) > 6) this.prop(Math.abs(x) > 60 ? 'pinefar' : 'snowpine', x, z, { s: this.r.range(.9, 1.8), ry: this.r() * 6, lod: 1 }); }
    for (let z = 20; z < this.L; z += 20) for (const s of [-1, 1]) this.prop('flag', s * (K.widthM / 2 + 1), z, { tint: s > 0 ? '#d03030' : '#3050d0', s: .7 });
    this.prop('cabin', -10, this.L + 25, { ry: Math.PI }); this.prop('cabin', 12, this.L + 30, { ry: Math.PI + .4 }); this.prop('gantry', 0, this.L, { sx: 2.4 });
    this.me = this.add({ p: 'skier', x: 0, z: 0, y: h(0, 0), over: 'ski', parts: [{ m: 'skis', x: 0, y: .05, z: 0, rx: Math.atan(.32) }], v: 6, vx: 0 });
    this.pen = 0; this.cam = { mode: 'follow', e: this.me, yaw: 0, dist: 8, pitch: .3, h: 1.5, ahead: 6, fov: 60, k: 10 };
    this.ctl = { stick: true, a: 'Tuck', b: 'Brake' }; this.peer = { p: 'skier', over: 'ski' }; this.hint = 'Weave between trees, rocks and wolves. Every touch costs penalty.';
  }
  step(dt, I) {
    const K = this.K, me = this.me, fast = I.a || I.y > .3, slow = I.b || I.y < -.3;
    me.v = damp(me.v, K.mps * (fast ? 1.4 : slow ? .55 : 1), 1.5, dt);
    me.vx = damp(me.vx, -I.x * K.steerMps, 7, dt);
    me.x = clamp(me.x + me.vx * dt, -K.widthM / 2, K.widthM / 2); me.z += me.v * dt; me.y = this.h(me.x, me.z);
    me.ry = damp(me.ry, Math.atan2(me.vx, me.v), 10, dt); me.rx = .25;
    if (Math.abs(me.vx) > 5 && this.r() < .4) this.fx('dust', me.x, me.y, me.z, { n: 1, s: .8, c: [1, 1, 1.1] });
    let hit = false;
    for (const o of this.obs) {
      if (o.e) { o.x += o.dir * 5 * dt; if (Math.abs(o.x) > K.widthM / 2) o.dir = -Math.sign(o.x); o.e.x = o.x; o.e.y = this.h(o.x, o.z) - .15; o.e.ry = o.dir * Math.PI / 2; }
      if (Math.abs(o.z - me.z) < 3 && Math.hypot(o.x - me.x, o.z - me.z) < o.r + .3) {
        hit = true;
        if (!o.hit) { o.hit = true; this.sfx(o.t === 'wolf' ? 'growl' : 'crash'); this.shake(.4); this.fx('dust', me.x, me.y + 1, me.z, { n: 10, s: 1.5, c: [1, 1, 1.1] }); me.v *= .5; this.pen += 10; }
      }
    }
    if (hit) { this.pen += K.penaltyPerSec * dt; me.flash = .6; }
    this.cam.kick = (me.v - K.mps) / 8; this.progress = clamp(me.z / this.L, 0, 1);
    if (me.z >= this.L) { const p = Math.round(this.pen); this.score = Math.max(50, 2000 - p * 10 - Math.round(this.t * 10)); this.win(`Down the mountain with ${p} penalty.`, p === 0 ? 3 : p <= K.par ? 2 : 1); }
  }
  hud() { return [['Penalty', Math.round(this.pen)], ['Left', `${Math.max(0, Math.round(this.L - this.me.z))} m`], ['km/h', Math.round(this.me.v * 3.6)]]; }
  bot() {
    const me = this.me; let best = me.x, bs = 1e9;
    for (let x = -20; x <= 20; x += 1.5) {
      let s = Math.abs(x - me.x) * .3;
      for (const o of this.obs) { const dz = o.z - me.z; if (dz < -2 || dz > 40) continue; const ox = o.e ? o.x + o.dir * 5 * dz / me.v : o.x, gap = Math.abs(ox - x) - o.r - 1.2; if (gap < 0) s += (45 - dz) * 3; }
      if (s < bs) { bs = s; best = x; }
    }
    return inp({ x: clamp(-(best - me.x) * .8, -1, 1) });
  }
}

export class Talons extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.talons; this.goal = this.n(K.fish, 1); this.song = 'talons';
    const s = this.seed;
    const h = (x, z) => { const r = Math.hypot(x, z), lake = smooth((r - 90) / 160); return -12 + lake * (fbm(x * .004, z * .004, 5, s) * 90 - 10) + smooth((r - 380) / 400) * ridged(x * .0025, z * .0025, 5, s) * 260 + (fbm(x * .01, z * .01, 3, s + 1) - .62) * 60 * (1 - lake); };
    this.world = { env: 'day', shadow: 60, far: 5000, ground: { h, kind: 'alpine', size: 2400, detail: 1.3, over: { snow: 110, sand: 2.5 } }, water: { y: 0, size: 6000, deep: [.01, .06, .09], shallow: [.04, .18, .2] } };
    dress(this, ['pine', 'pinefar', 'pinefar', 'oak'], 700, 100, 600, { s0: 1.2, s1: 2.4, avoid: (x, z) => h(x, z) < 3 || h(x, z) > 90 });
    this.fish = [];
    const spot = (k) => { for (let i = 0; i < 200; i++) { const a = k === undefined || i > 50 ? this.r() * TAU : k * 2.4 + this.r.sym(.5), d = this.r.range(40, 220), x = Math.sin(a) * d, z = Math.cos(a) * d; if (h(x, z) < -4) return { x, z }; } return { x: 0, z: 0 }; };
    for (let i = 0; i < this.goal; i++) { const p = this.quick ? { x: 0, z: -10 } : spot(i); this.fish.push(this.add({ m: 'fish', x: p.x, z: p.z, y: .3, s: 5, spin: 8, ph0: this.r() * 6, halo: { c: '#80e0ff', s: 7, k: 1.5, y: 1 } })); }
    for (let i = 0; i < 5; i++) { const p = spot(); this.add({ m: 'sailboat', x: p.x, z: p.z, ry: this.r() * 6, boat: 1, tint: '#f0e8d8' }); }
    for (let i = 0; i < 40; i++) { const a = this.r() * TAU, d = this.r.range(50, 300); this.add({ m: 'gull', cx: Math.sin(a) * d, cz: Math.cos(a) * d, a: this.r() * 6, y: 0, s: 2.5, spin: 9, ph: this.r() * 6, bird: 1 }); }
    this.me = this.add({ m: 'eagle', x: 0, y: this.quick ? 12 : 45, z: this.quick ? 60 : 180, ry: Math.PI, s: 1.6, spin: 7, pitch: 0, roll: 0, v: K.mps });
    this.got = 0; this.cam = { mode: 'follow', e: this.me, dist: 6.5, pitch: .22, h: 1, ahead: 8, fov: 62, k: 14 };
    this.ctl = { stick: true, a: 'Dive', b: 'Climb' }; this.peer = { m: 'eagle', s: 1.6, spin: 7 };
    this.hint = 'Swoop low over the glowing fish. Up or Dive descends, as in the original.'; this.say(`Catch ${this.goal} fish`, 3);
    this.fly(0);
  }
  fly(dt) {
    for (const e of this.ents) {
      if (e.bird) { e.a += dt * .6; e.x = e.cx + Math.sin(e.a) * 25; e.z = e.cz + Math.cos(e.a) * 25; e.ry = e.a + Math.PI / 2; e.y = Math.max(0, this.h(e.x, e.z)) + 18; }
      if (e.boat) { e.x += Math.sin(e.ry) * 2 * dt; e.z += Math.cos(e.ry) * 2 * dt; if (this.h(e.x + Math.sin(e.ry) * 10, e.z + Math.cos(e.ry) * 10) > -2) e.ry += dt; }
    }
    for (const f of this.fish) { const t = (this.t * .8 + f.ph0) % 3; f.y = t < 1 ? Math.sin(t * Math.PI) * 2.5 : .2; f.rx = t < 1 ? (t - .5) * 2 : 0; }
  }
  step(dt, I) {
    const K = this.K, me = this.me;
    const pin = I.a ? -1 : I.b ? 1 : -I.y;
    me.roll = damp(me.roll, I.x * .9, 4, dt); me.pitch = damp(me.pitch, pin * .6, 3, dt);
    me.ry = wrap(me.ry - me.roll * 1.5 * dt);
    me.v = clamp(damp(me.v, K.mps - me.pitch * 30, .8, dt), 16, 60);
    const r = Math.hypot(me.x, me.z); if (r > 450) { me.ry = turnTo(me.ry, Math.atan2(-me.x, -me.z), 1.5 * dt); this.say('Turn back to the lake', 1); }
    me.x += Math.sin(me.ry) * Math.cos(me.pitch) * me.v * dt; me.z += Math.cos(me.ry) * Math.cos(me.pitch) * me.v * dt; me.y = Math.min(260, me.y + Math.sin(me.pitch) * me.v * dt);
    const g = Math.max(0, this.h(me.x, me.z), this.h(me.x + Math.sin(me.ry) * 15, me.z + Math.cos(me.ry) * 15));
    if (me.y < g + 2.5) { me.y = damp(me.y, g + 2.5, 10, dt); me.y = Math.max(me.y, Math.max(0, this.h(me.x, me.z)) + 1.5); if (me.pitch < 0) me.pitch *= .8; }
    me.rx = -me.pitch; me.rz = me.roll; me.amp = me.pitch > .1 ? 1 : .25;
    this.cam.roll = -me.roll * .25; this.cam.kick = clamp((me.v - K.mps) / 20, 0, 1);
    this.fly(dt);
    let near = null, nd = 1e9;
    for (const f of this.fish) {
      if (f.dead) continue; const d = dist(f, me);
      if (d < nd) { nd = d; near = f; }
      if (d < K.catchM * (this.assist ? 1.5 : 1) && me.y < 10) {
        f.dead = true; this.got++; this.award(100, f); this.fx('splash', f.x, 0, f.z, { s: 2 }); this.sfx('splash'); this.sfx('pick'); this.fx('kick', 0, 0, 0, { v: .6 });
        this.progress = this.got / this.goal;
        if (this.got >= this.goal) { this.score += Math.max(0, Math.round(1500 - this.t * 8)); this.win(`Caught ${this.goal} fish in ${fmtTime(this.t)}.`, this.par(this.t, K.par)); }
      } else this.circle(f.x, .3, f.z, 5 + Math.sin(this.t * 4), '#80e0ff', .25, 20);
    }
    if (near) { this.near = near; this.tag(`Nearest fish ${Math.round(nd / 5) * 5} m`, near.x, 8, near.z, 'deed'); }
  }
  hud() { const me = this.me, deg = v => Math.round(v * 57.3); return [['Fish', `${this.goal - this.got} left`], ['Height', Math.round(me.y)], ['Pitch', deg(me.pitch) + '°'], ['Heading', ((deg(-me.ry) + 180) % 360 + 360) % 360 + '°'], ['Time', fmtTime(this.t)]]; }
  bot() {
    const me = this.me; let f = null, bd = 1e9;
    for (const q of this.fish) if (!q.dead) { const d = dist(q, me) + Math.abs(wrap(yawTo(me, q) - me.ry)) * 60; if (d < bd) { bd = d; f = q; } }
    if (!f) return inp();
    const d = dist(f, me), e = wrap(yawTo(me, f) - me.ry), want = d > 150 ? 25 : 4;
    return inp({ x: clamp(-e * 3, -1, 1), y: clamp(-(want - me.y) * .15, -1, 1) });
  }
}

export class BomberGolf extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.bombergolf, M = this.M = K.mapM; this.goal = this.n(K.targets, 1);
    const h = (x, z) => (fbm(x * .01, z * .01, 3, 4) - .5) * 6 + smooth((Math.max(Math.abs(x), Math.abs(z)) - M - 20) / 200) * 80 * fbm(x * .005, z * .005);
    this.world = { env: 'day', shadow: 160, ground: { h, kind: 'grass', size: 1400 }, envOver: { look: { fog: [.0006, .02, 0, 2000] } } };
    dress(this, ['oak', 'pine', 'oak2'], 64 * 3, 10, M * 1.6, { s0: 1.5, s1: 2.5 });
    this.targets = [];
    for (let i = 0; i < this.goal; i++) {
      const tank = i % 2 === 1, x = this.quick ? -60 : this.r.sym(M * .8), z = this.quick ? -60 : this.r.sym(M * .8);
      this.targets.push(this.add({ m: tank ? 'tank' : 'bunker', x, z, y: h(x, z), s: tank ? 2.6 : 2.4, ry: this.r() * TAU, tank, dir: i & 2 ? 1 : -1, tint: '#a04838' }));
    }
    this.me = this.add({ m: 'bomber', x: -150, y: 90, z: 150, ry: 2.36, v: K.mps, s: 1.2 }); this.tf = this.me.ry; this.alt = 90;
    if (this.quick) { this.me.x = -60 - Math.sin(2.36) * 60; this.me.z = -60 - Math.cos(2.36) * 60; }
    this.strokes = 0; this.left = this.goal; this.bombs = []; this.held = ''; this.rep = 0;
    this.cam = { mode: 'fixed', pos: [0, 330, 260], at: [0, 0, 0], fov: 50, k: 3 };
    this.ctl = { stick: true, a: 'Bomb' }; this.peer = { m: 'bomber', s: 1.2 };
    this.hint = 'Like golf, fewer inputs win. Bombs fall for 3 seconds; drop when the ring covers a target.';
    this.fall = this.quick ? 1 : K.fallSec;
  }
  impact() { const me = this.me, d = me.v * this.fall * .5; return { x: me.x + Math.sin(me.ry) * d, z: me.z + Math.cos(me.ry) * d }; }
  step(dt, I) {
    const K = this.K, me = this.me;
    const key = I.x > .5 ? 'r' : I.x < -.5 ? 'l' : I.y > .5 ? 'u' : I.y < -.5 ? 'd' : '';
    this.rep -= dt;
    if (key && (key !== this.held || this.rep <= 0)) {
      this.rep = key !== this.held ? .3 : .15; this.strokes++; this.sfx('click', .6);
      if (key === 'r') this.tf -= K.turnRad; if (key === 'l') this.tf += K.turnRad;
      if (key === 'u') me.v = Math.min(80, me.v + 10); if (key === 'd') me.v = Math.max(20, me.v - 10);
    }
    this.held = key;
    if (Math.max(Math.abs(me.x), Math.abs(me.z)) > this.M + 60) this.tf = me.ry + wrap(Math.atan2(-me.x, -me.z) - me.ry);
    const err = this.tf - me.ry; me.ry += err * Math.min(1, dt * 2); me.rz = clamp(-err, -.7, .7);
    me.x += Math.sin(me.ry) * me.v * dt; me.z += Math.cos(me.ry) * me.v * dt;
    this.tone = 100 + 40 * clamp(Math.abs(err), 0, 1);
    for (const t of this.targets) if (t.tank && !t.dead) { t.ry += t.dir * dt * Math.PI / 16; t.x += Math.sin(t.ry) * 6 * dt; t.z += Math.cos(t.ry) * 6 * dt; t.y = this.h(t.x, t.z); }
    const im = this.impact();
    if (I.pa || I.click) {
      this.strokes++; this.sfx('drop');
      this.bombs.push(this.add({ m: 'bomb', x: me.x, y: me.y, z: me.z, x0: me.x, z0: me.z, tx: im.x, tz: im.z, t: 0, s: 4, ry: me.ry }));
    }
    for (const b of this.bombs) {
      if (b.dead) continue; b.t += dt / this.fall; const k = Math.min(1, b.t);
      b.x = lerp(b.x0, b.tx, k); b.z = lerp(b.z0, b.tz, k); b.y = lerp(this.alt, this.h(b.tx, b.tz), k * k); b.rx = k * 1.3;
      this.circle(b.tx, this.h(b.tx, b.tz) + 1, b.tz, K.blastM * (1 - k * .7), '#ff6040', .8, 20);
      if (b.t >= 1) {
        b.dead = true; this.fx('boom', b.x, b.y + 2, b.z, { s: 4 }); this.sfx('boom');
        for (const t of this.targets) if (!t.dead && dist(t, b) < K.blastM + 4) {
          t.dead = true; this.left--; this.award(200, t); this.fx('boom', t.x, t.y + 3, t.z, { s: 5 });
          this.add({ x: t.x, y: t.y, z: t.z, emit: { k: 'burn', s: 5, rate: 8 } });
        }
      }
    }
    this.bombs = this.bombs.filter(b => !b.dead);
    this.circle(im.x, this.h(im.x, im.z) + 1, im.z, K.blastM, '#ffe080', .7, 28);
    this.line([me.x, me.y, me.z], [im.x, 1, im.z], '#ffe080', .3);
    for (const t of this.targets) if (!t.dead) this.circle(t.x, t.y + 1, t.z, 11, '#ff5040', .6, 4 + (t.tank ? 0 : 2));
    this.cam.at = [me.x * .6, 0, me.z * .6]; this.cam.pos = [me.x * .6, 300, me.z * .6 + 230];
    this.progress = 1 - this.left / this.goal;
    if (!this.left) { this.tone = 0; this.score += Math.max(0, 3000 - this.strokes * 30); this.win(`All targets down in ${this.strokes} ${this.strokes === 1 ? 'stroke' : 'strokes'}.`, this.par(this.strokes, K.par)); }
  }
  hud() { return [['Targets', this.left], ['Strokes', this.strokes], ['Speed', this.me.v]]; }
  bot() {
    const me = this.me, im = this.impact(); let t = null, bd = 1e9;
    for (const q of this.targets) if (!q.dead) { const d = dist(q, me) + Math.abs(wrap(yawTo(me, q) - me.ry)) * 80; if (d < bd) { bd = d; t = q; } }
    if (!t) return inp();
    const lead = t.tank ? { x: t.x + Math.sin(t.ry) * 6 * this.fall, z: t.z + Math.cos(t.ry) * 6 * this.fall } : t;
    const e = wrap(yawTo(me, lead) - this.tf), pulse = !this.held && this.t - (this.bt || 0) > .4;
    if (this.run && this.t > this.run) this.run = 0;
    if (!this.run && Math.abs(e) > 1.2 && dist(t, me) < 120) this.run = this.t + 3;
    const turn = pulse && !this.run && Math.abs(e) > .16; if (turn) this.bt = this.t;
    return inp({ x: turn ? -Math.sign(e) : 0, pa: dist(im, lead) < 13 && !this.bombs.some(b => dist({ x: b.tx, z: b.tz }, lead) < 15) });
  }
}
