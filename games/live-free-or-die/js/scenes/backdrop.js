// What stands behind the dialogue: a room, a landscape or a slow shot in space.
import { Scene, V3 } from '../view.js';
import { isPlate, plateLook, plateFov, field, drawField, traffic, drawTraffic, swarm, sunbeam, aimAt, body, Bay, Troy, gate, shield, SUN, RED, TEAL } from './common.js';
import { Ground, Forest, foliage, canopy, SEASONS, relief, reliefFn, pbrSets, globe } from '../gfx/kit.js';
import { LOOKS, geoDir, THREE } from '../gfx/stage.js';
import { clamp, easeOut, smooth, rng, fbm, ridge } from '../util.js';

// A direction in the frame of a camera orbiting at angle `a`: r right, u up, f forward.
const framed = (a, r, u, f = 1) => [Math.cos(a) * r - Math.sin(a) * f, u, -Math.sin(a) * r - Math.cos(a) * f];
// Which ships belong in each moment of the story.
const CAST = {
  '1.traders': { out: ['freighter'] }, '1.tribute': { out: ['horvath'] }, '6.drop': { out: ['freighter', 'kagongwe', 'kagongwe', 'kagongwe', 'kagongwe'] },
  '11.home': { out: ['monkey', 'tug', 'tug', 'tug', 'tug'], now: true }, '16.launch': { out: ['horvath'], now: true, fire: true }, '18.trinidad': { out: ['explorer'], now: true },
  '27.scramble': { out: ['devastator'], fire: true },
};
const MODELS = { gate: ['gate'], earth: ['tug', 'monkey', 'horvath', 'mirror', 'collector', 'vda'], earthnight: ['horvath'], station: ['station', 'freighter', 'kagongwe'], rock: ['monkey', 'collector', 'mirror', 'vda', 'tug'],
  belt: ['tug', 'collector', 'vda', 'explorer'], moon: ['horvath', 'tub'], deep: ['tub', 'freighter'], fabber: ['fabber', 'tug', 'myrmidon'], wolf: ['skyhook', 'fabber', 'tug', 'explorer'],
  troy: ['troyfit', 'door', 'gate', 'tug', 'constitution', 'vda', 'devastator'], wreck: ['troyfit', 'door', 'gate', 'devastator', 'tug', 'explorer', 'myrmidon'], troybay: Bay.need, summit: ['horvath', 'kagongwe', 'atv'], high: ['horvath', 'vda', 'collector', 'mirror'], title: ['troyfit', 'door', 'gate', 'constitution', 'tug', 'vda', 'myrmidon'], field: ['freighter'] };

export class Backdrop extends Scene {
  constructor(v, set, o = {}) { super(v, null, o); this.set = set; this.key = o.key || ''; this.ch = +this.key.split('.')[0] || 0; this.ev = {}; this.cast = CAST[this.key] || {}; }
  async load() {
    const S = this.S, s = this.set;
    await S.need([...(MODELS[s] || []), ...(this.cast.out || [])]);
    if (this.cast.now) this.ev.emerge = -6;
    this.dof = 0.35;
    if (isPlate(s)) { this.plate = true; await S.setLook(plateLook(s, s === 'field' ? { sun: [0.2, 0.6, -0.6], sunCol: [0.6, 0.75, 1.2] } : {})); S.cam.near = 0.1; S.cam.far = 5000; return; }
    const look = { fabber: 'wolf', wreck: 'troy', troybay: 'bay', summit: 'winter', title: 'troy' }[s] || s;
    const over = {};
    if (s === 'title') Object.assign(over, { sun: framed(2.45, 1, 0.5, 0.05), sunCol: [5.6, 5.0, 4.4], key: [0.05, 0.06, 0.09, 1.0], rim: [0.25, 0.4, 0.7, 3], bounce: [0.06, 0.1, 0.2], planet: { dir: framed(2.45, -0.3, -0.42), dist: 4.4, face: [-75, 25] }, vol: [0, 20000, 0, 0.004], grade: { exp: 1.1, bloom: 0.07, flare: 0.5, rays: 0.3 } });
    if (s === 'troy') Object.assign(over, { sun: framed(2.3, 1, 0.5, -0.4), sunCol: [5.6, 5.1, 4.6], key: [0.06, 0.07, 0.1, 1.0], rim: [0.2, 0.32, 0.55, 3], bounce: [0.06, 0.1, 0.2], planet: { dir: framed(2.3, -0.48, 0.05), dist: 10, face: [-75, 25] } });
    if (s === 'wreck') Object.assign(over, { sun: [-0.6, 0.5, 0.6], key: [0.16, 0.17, 0.22, 1.6] });
    if (s === 'deep') Object.assign(over, { sun: framed(0.8, -1, 0.5, -0.3), key: [0.2, 0.22, 0.28, 1.6], rim: [0.3, 0.4, 0.6, 2.5], sky: 2.2 });
    if (s === 'fabber') Object.assign(over, { sun: framed(0.9, -1, 0.6, -0.4), key: [0.14, 0.15, 0.19, 1.4], planet: { dir: framed(0.9, 0.55, -0.45), dist: 2.6, face: [100, 15] } });
    if (s === 'wolf') Object.assign(over, { sun: framed(0.4, -1, 0.4, -0.2), key: [0.14, 0.15, 0.19, 1.4], planet: { dir: framed(0.4, 0.1, -1.05), dist: 1.7, face: [100, 15] } });
    if (s === 'earthnight') Object.assign(over, { key: [0.14, 0.14, 0.2, 1.8], planet: { dir: [0.0, -0.3, -1], dist: 2.4, face: [STRIKES[0][0] + 12, 25] } });
    if (s === 'rock' || s === 'belt') Object.assign(over, { sun: framed(0.5, -1, 0.45, -0.35), key: [0.12, 0.13, 0.17, 1.4] });
    if (s === 'moon') Object.assign(over, { key: [0.14, 0.14, 0.18, 1.6] });
    if (s === 'earth' && this.key === '14.orbit') Object.assign(over, { planet: { dir: [0, 0, 1], dist: 40, face: [-60, 25] } });
    if (s === 'earth' && this.key === '17.after') Object.assign(over, { sun: [0.9, 0.2, -0.6], planet: { dir: [0, -0.5, -1], dist: 1.8, face: [-80, 38] }, city: 5 });
    if (s === 'high') Object.assign(over, { sun: [-0.6, 0.5, 0.5], planet: { dir: [0.6, -0.5, -1], dist: 5, face: [-70, 30] } });
    if (s === 'summit') Object.assign(over, { fog: [0.5, 0.56, 0.72, 0.00007], fogSun: [0.5, 0.3, 0.18, 0.0003], fogP: [-500, 0.85, 100, 0.6], sun: [-0.8, 0.22, -0.45], sunCol: [4.6, 3.5, 2.7], zenith: [0.07, 0.14, 0.4], horizon: [0.85, 0.68, 0.6], cloud: 0.4, vol: [0.002, 60, 0.05, 0.002], grade: { exp: 0.8, con: 1.12, flare: 0.3, rays: 0.3 } });
    await S.setLook(LOOKS[look] ? look : 'deep', over);
    this.focus = V3(); this.focusR = 400;
    switch (s) {
      case 'station': this.traffic = traffic(14, 3, ['freighter', 'kagongwe', 'freighter'], 1400); break;
      case 'rock': case 'belt': this.rocks = field(s === 'belt' ? 160 : 30, 7, 900, 5000, 0.15, 6, 60); this.mirrors = swarm(40, 2, V3(...framed(0.5, 1300, 350, 1400)), 350, 26); if (this.key === '24.cue') this.shell = body(S, { cast: true, a: S.T.ironA, n: S.T.ironN, h: S.T.ironH, seed: 3.1, nstr: 1, depth: 0.012 }); break;
      case 'earth': this.mirrors = swarm(36, 5, V3(-500, 150, -900), 300, 22); if (this.key === '14.orbit') { this.globe = await globe(S, 'earth', { r: 300 }); this.globe.position.set(0, -150, -500); this.globe.rotation.y = 1; } break;
      case 'wolf': this.traffic = traffic(8, 6, ['tug', 'explorer'], 1500); this.moon = await globe(S, 'earth', { r: 500, tint: [1, 0.9, 0.8] }); this.moon.position.set(...framed(0.4, -4500, 1800, 9000)); break;
      case 'fabber': this.traffic = traffic(6, 9, ['tug', 'myrmidon'], 1600); break;
      case 'troy': case 'wreck': case 'title': this.troy = new Troy(S); this.traffic = traffic(10, 12, s === 'wreck' ? ['tug', 'myrmidon'] : ['tug', 'constitution'], 1300);
        if (s === 'wreck') { const r = rng(3); this.wrecks = Array.from({ length: 9 }, (_, i) => ({ x: -900 + i * 330 + r.range(-100, 100), y: r.range(-450, 350), z: r.range(-2600, -700), a: r() * 6, p: r.range(-0.5, 0.5), s: r.range(220, 340) })); this.bits = field(90, 4, 300, 3000, 0.2, 4, 25, V3(0, 0, -2000)); }
        if (s === 'troy' && this.ch === 27) this.foes = Array.from({ length: 8 }, (_, i) => V3(...framed(2.3, (i % 2 ? 1 : -1) * (1500 + (i >> 1) * 500), -700 + ((i >> 1) % 2) * 700 + (i >> 2) * 350, 1800 + (i >> 1) * 500)));
        break;
      case 'troybay': this.bay = new Bay(S); if (this.key === '25.door') this.bay.lit = 0; this.focus = null; break;
      case 'high': this.mirrors = swarm(40, 5, V3(-1500, 400, 200), 400, 30); break;
      case 'moon': this.sh = shield(S, [1, 0.3, 0.25]); this.sh.position.set(0, 0, 0); this.sh.scale.set(320, 220, 540); this.sh.rotation.y = 1.57; break;
      case 'summit': {
        const [R, T, C, F] = await Promise.all([relief('hills'), pbrSets('snow', 'crag', 'bark'), canopy(), foliage()]);
        const f = reliefFn(R, 30000, 2600, 0, -6000), base = f(0, -3000);
        // a snowy knoll in front, falling away to the real range beyond
        const fn = (x, z) => {
          const d = Math.hypot(x * 0.7, z - 10), k = smooth((d - 14) / 500);
          const knoll = -Math.max(0, d - 10) * 0.6 + (fbm(x / 9, z / 9, 3, 3) - 0.5) * (0.9 + 3 * smooth((d - 6) / 10));
          const far = f(x, z) - base - 500 + ridge(x / 2500, z / 2500, 7, 5) * 1300 * smooth((d - 1500) / 4000) + (ridge(x / 400, z / 400, 9, 3) - 0.4) * 160 * smooth((d - 300) / 800);
          return Math.max(knoll, -700) * (1 - k) + far * k;
        };
        this.ground = new Ground(S, { fn, w: 30000, n: S.R.q.lod > 1 ? 260 : 140, dense: 2.6, look: { ...SEASONS.snow, open: [0.72, 0.75, 0.82], c1: [0.06, 0.09, 0.09], c2: [0.16, 0.15, 0.16], c3: [0.3, 0.32, 0.36] }, tex: [T.snow, T.crag], map: R.m, mx: 0, mz: -6000, ms: 30000, detail: 10, canopy: C, crowns: 700, drift: 1, cover: 0.7 });
        this.forest = new Forest(S, 400, 1, T.bark, F); const r = rng(2);
        for (let i = 0; i < 2000 && this.forest.list.length < 400; i++) { const x = r.range(-500, 500), z = r.range(-700, -20), y = fn(x, z); if (y < -25 && y > -400) this.forest.add(x, y - 1, z, r.range(10, 20)); }
        this.rocks = Array.from({ length: 30 }, () => { const x = r.range(-22, 22), z = r.range(-16, 12); return [x, fn(x, z) - 0.3, z, 0.3 + 1.6 * r() ** 2]; }).filter(([x, , z]) => Math.hypot(x - 4, z - 2) > 4 && Math.hypot(x + 2, z - 12) > 6);
        // wind-stunted firs framing the view
        for (const [x, z, h] of [[-8.5, -1, 6], [-10.5, -5, 8], [-7.5, -7, 4.5], [-11, 3, 7], [9.5, -4, 6.5], [11, 1, 8], [8.5, -9, 5]]) { this.forest.list.pop(); this.forest.add(x, fn(x, z) - 0.4, z, h); }
        this.focus = V3(0, 0, 0); this.focusR = 30; S.fx.air = true; S.cam.near = 0.5; this.dof = 0.25; this.dofAt = 14; break;
      }
    }
  }
  since(n) { return this.ev[n] === undefined ? -1 : this.t - this.ev[n]; }
  cue(n) {
    this.ev[n] = this.t; const v = this.v, fx = this.fx;
    if (n === 'boom') { v.shake(0.7); v.flash(0.25); }
    if (n === 'alarm') v.hurt(0.5);
    if (n === 'reveal') { v.flash(0.5); if (this.bay) this.ev.light = this.t; }
    if (n === 'emerge') v.flash(0.2);
    if (n === 'zap') { v.flash(0.4); v.shake(0.3); }
    if (n === 'noise') { v.flash(0.5); v.shake(0.4); }
    if (n === 'strike') v.shake(0.25);
    if (n === 'lance') { v.flash(0.5); v.shake(0.4); }
    if (n === 'shatter') { v.flash(0.3); v.shake(0.3); if (!this.plate) { fx.sparks(0, 0, 0, 200, 500, 6, 3, 1.2, 0, 0, 0, 3, 4); fx.explode(0, 0, 0, 8, 0, 0, 0, { ring: true, debris: 30 }); } }
    if (n === 'explode') { v.flash(0.8); v.shake(0.6); if (this.set === 'high') { fx.barrage(300, 0, 0, 300, 8, 1, 5); fx.after(0.8, () => { fx.explode(300, 0, 0, 16, 0, 0, 0, { ring: true, debris: 40 }); v.shake(0.8); v.flash(0.8); }); } }
  }
  // Slow drift around the subject.
  orbit(d, h, a0 = 0.5, sp = 0.02, look = V3(), fov = 45) {
    const m = this.v.opts.motion, a = a0 + Math.sin(this.t * sp * 3) * 0.35 * m + (this.t * sp * 0.2) * m, k = this.tall ? 1.5 : 1;
    this.cam(look.x + Math.sin(a) * d * k, look.y + h * k + Math.sin(this.t * 0.1) * h * 0.1 * m, look.z + Math.cos(a) * d * k, look.x, look.y, look.z, fov);
  }
  update(dt) {
    const t = this.t, m = this.v.opts.motion;
    if (this.plate) {
      // The middle of the plate sits in the middle of the screen, whatever the dialogue covers.
      const S = this.S, w = S.look.win, asp = S.w / S.h, tv = Math.min(Math.tan(w[3] * 0.97), Math.tan(w[2] * 0.97) / asp, Math.tan((this.tall ? 34 : 31) * Math.PI / 180)) * (1 - 0.05 * smooth(t / 30) * m);
      const slack = Math.max(0, w[2] * 0.97 - Math.atan(tv * asp)), yaw = Math.sin(t * 0.05 + this.ch) * Math.min(0.14, slack) * m;
      const p = w[1] - Math.atan(tv * 2 * S.shift[1] / S.h), q = yaw + Math.atan(tv * asp * 2 * S.shift[0] / S.w);
      this.cam(0, 0, 0, Math.sin(q) * Math.cos(p) * 10, Math.sin(p) * 10, -Math.cos(q) * Math.cos(p) * 10, 2 * Math.atan(tv) * 180 / Math.PI); return;
    }
    switch (this.set) {
      case 'gate': this.orbit(3300, 300, 0.55); this.focusR = 1100; break;
      case 'earthnight': this.cam(Math.sin(t * 0.03) * 100, 0, 600, 0, -120, 0, 50); break;
      case 'earth': if (this.key === '14.orbit' || this.key === '17.after') this.cam(Math.sin(t * 0.04) * 80, 0, 500, 0, -60, -500, 50); else this.orbit(900, 150, 0.6); break;
      case 'station': this.orbit(2700, 300, -0.4); this.focusR = 700; break;
      case 'rock': case 'belt': this.orbit(1100, 250, 0.5); break;
      case 'high': this.orbit(2300, 350, 0.25, 0.02, V3(-450, 150, 0)); this.focusR = 600; break;
      case 'moon': this.orbit(1500, 300, 0.3); this.focusR = 600; break;
      case 'deep': this.orbit(120, 25, 0.8, 0.04); this.focusR = 100; break;
      case 'fabber': this.orbit(1700, 350, 0.9); this.focusR = 700; break;
      case 'wolf': this.orbit(3400, 300, 0.4, 0.02, V3(0, -250, 0)); this.focusR = 900; break;
      case 'troy': this.orbit(this.foes ? 3300 : 2800, 500, 2.3, 0.015); this.focusR = 800; break;
      case 'title': { const a = 2.45 + Math.sin(t * 0.05) * 0.12 * m, d = this.tall ? 4200 : 3100; this.cam(Math.sin(a) * d, 250 + Math.sin(t * 0.1) * 40 * m, Math.cos(a) * d, 0, -60, 0, 45, -0.06); this.focusR = 800; break; }
      case 'wreck': this.cam(-600 + Math.min(t, 60) * 8 * m, 200, 600, 0, 0, -2000, 50); this.focus = null; break;
      case 'troybay': { const a = t * 0.02 * m; this.cam(Math.cos(a) * 2700, -300, Math.sin(a) * 2700, 0, -250, 0, 60); if (this.ev.light !== undefined) this.bay.lit = smooth(this.since('light') / 3); break; }
      case 'summit': this.cam(-2 + Math.sin(t * 0.05) * 1.5 * m, 2.6, 12, Math.sin(t * 0.04) * 80 * m, 110, -1000, 55); break;
      default: this.orbit(1000, 200);
    }
    if (this.since('noise') >= 0) this.v.warp = Math.max(0, 0.3 - this.since('noise') * 0.1);
  }
  emerge(gx, gy, gz, R, dir = V3(0, 0, 1)) {
    const e = this.since('emerge'), S = this.S; let k = 0.25;
    if (e >= 0 && this.cast.out) {
      k = 0.3 + Math.max(0, 1.2 - e * 0.15);
      this.cast.out.forEach((n, i) => {
        const u = e - i * 0.8; if (u < 0) return;
        const big = i === 0, size = n === 'tug' ? 60 : n === 'devastator' ? 500 : big ? 320 : 160, d = 60 + 900 * easeOut(u / 14) + u * 6;
        const off = i ? (i % 2 ? 1 : -1) * (250 + i * 90) : 0, side = V3(dir.z, 0, -dir.x);
        const p = V3(gx, gy + (i ? (i % 3 - 1) * 120 : 0), gz).addScaledVector(dir, d - size * 0.5).addScaledVector(side, off * Math.min(1, u / 5));
        S.ship(n, p.x, p.y, p.z, size * Math.min(1, 0.3 + u), yawOf(dir), 0, 0, { thrust: 1 });
        if (this.cast.fire && Math.sin(this.t * 9 + i) > 0.6) sunbeam(this.fx, p, p.clone().addScaledVector(dir, 2500).add(V3(Math.sin(i * 3 + Math.floor(this.t * 3)) * 600, -300, 0)), 8, 1, i, RED);
      });
    }
    gate(S, gx, gy, gz, R, yawOf(dir), k);
  }
  draw(dt) {
    const S = this.S, fx = this.fx, t = this.t, O = V3();
    if (this.rocks && this.set !== 'summit') drawField(S, this.rocks);
    if (this.traffic) drawTraffic(S, this.traffic);
    switch (this.set) {
      case 'field': S.ship('freighter', 14, 9 + Math.sin(t * 0.5) * 0.4, -70, 22, 1.9, 0, 0, { glow: 1.5 }); fx.sprite(14, 3, -70, 16, 0.1, 0.5, 0.45); fx.addLight(14, 2, -66, 2, 8, 7, 60);  break;
      case 'gate': this.emerge(0, 0, 0, 1000); break;
      case 'earthnight': {
        S.ship('horvath', -330 + Math.min(t, 60) * 2, 20, -300, 120, -1.9, -0.1, 0, { thrust: 0.6, glow: 1.5 });
        const e = this.since('strike');
        // The globe turns to bring each city round in turn.
        { const k = clamp((e - 0.5) / STRIKE_GAP, 0, STRIKES.length - 1), i = Math.min(STRIKES.length - 2, Math.floor(k)), lon = STRIKES[i][0] + (STRIKES[i + 1][0] - STRIKES[i][0]) * smooth((k - i) * 1.25) + 12;
          const toV = V3(0, 0.3, 1).normalize(), basis = f => { const z = f.clone().normalize(), x = V3().crossVectors(V3(0, 1, 0), z).normalize(); return new THREE.Matrix4().makeBasis(x, V3().crossVectors(z, x), z); };
          S.skyU.uPlRot.value.setFromMatrix4(basis(geoDir(lon, 25)).multiply(basis(toV).invert())); }
        if (e >= 0) STRIKES.forEach(([lo, la], i) => {
          const u = e - i * STRIKE_GAP; if (u < 0) return;
          const a = lo * Math.PI / 180, b = la * Math.PI / 180, d = V3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
          S.skyU.uDark.value[i].set(d.x, d.y, d.z, 0.12 * smooth(u / 2));
          const w = d.clone().applyMatrix3(S.skyU.uPlRot.value.clone().transpose()), P = S.skyU.uPlanet.value, c = V3(P.x, P.y, P.z).addScaledVector(w, P.w);
          const q = c.normalize().multiplyScalar(3000).add(S.cam.position); if (w.dot(c) < 0) { const f = Math.exp(-u * 0.8); fx.sprite(q.x, q.y, q.z, 300 * (0.5 + f), 6 * f + 0.6, 3 * f + 0.2, 1 * f + 0.05, 1, 6); }
        });
        break;
      }
      case 'earth':
        if (this.key === '14.orbit') {
          for (let i = 0; i < 9; i++) { const n = V3(Math.sin(i * 1.7), 1, Math.cos(i * 2.3)).normalize(); fx.flat(0, -150, -500, 400, 0.8, 0.15, 0.1, 0.22, 10, 0.004, n.x, n.y, n.z); } this.globe.rotation.y += dt * 0.03;
          const a = t * 0.5; S.ship('horvath', Math.cos(a) * 360, -150 + Math.sin(a * 2) * 120, -500 + Math.sin(a) * 360, 40, -a, 0, 0, { thrust: 1 });
        } else if (this.key === '17.after') {
          for (let i = 0; i < 40; i++) { const h = k => { const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return q - Math.floor(q); }, x = -650 + h(1) * 1300, y = -300 - h(2) * 260; fx.sprite(x, y, -600, 18 + 30 * h(3) + 6 * Math.sin(t * 2 + i), 1.3, 0.35, 0.07, 0.6); }
        } else if (this.ch >= 18) {
          for (let i = 0; i < 5; i++) S.ship('vda', -600 + i * 300, (i % 2) * 150, -i * 200, 120, 0.4 + Math.sin(t * 0.1 + i) * 0.3, 0.2);
        } else {
          S.ship('monkey', 0, 0, 0, 300, 0.6, 0, 0, { thrust: 0.5 });
          for (let i = 0; i < 4; i++) S.ship('tug', 250 + i * 60, -60 + i * 40, 150 - i * 120, 40, 0.6, 0, 0, { thrust: 0.7 });
          for (const m of this.mirrors) S.ship('mirror', m.x, m.y, m.z, m.r, 0.8 + Math.sin(t * 0.3 + m.p) * 0.1, 0.3, 0, { glow: 0.15 });
        }
        break;
      case 'station': S.ship('station', 0, 0, 0, 800, t * 0.02); S.ship('freighter', 500 - ((t * 10) % 400), -150, 700, 110, 1.2, 0, 0, { thrust: 0.8 }); break;
      case 'rock': case 'belt': {
        const late = this.ch >= 19, R = late ? 320 : 200, gone = this.since('shatter') >= 0;
        const hot = this.key === '12.glass' || this.key === '22.swell' ? 1.0 : this.key === '12.onion' ? 0.3 : 0;
        if (this.key === '20.vda') { S.ship('vda', 0, 0, 0, 330, 0.5 + Math.PI + 0.5 + Math.sin(t * 0.1) * 0.2, 0.1, 0, { glow: 0.05, tint: [0.4, 0.5, 0.8] }); S.rock(1, ...framed(0.5, 600, -100, -200), 70, t * 0.1, 0); }
        else if (!gone) {
          if (this.shell) this.shell.draw(0, 0, 0, R, R, R, t * 0.3, 0.2, 0, { metal: 0.75, k: 1.3 });
          else if (this.key === '22.swell') S.ball(0, 0, 0, R, { heat: hot, metal: 0.8, ry: t * (hot ? 0.05 : 0.3), tint: [1.2, 1.2, 1.2] });
          else if (this.key === '12.glass') S.ball(0, 0, 0, R * 0.8, { heat: 1.1, tint: [1, 0.8, 0.6], ry: t });
          else if (this.key === '12.onion') S.ball(0, 0, 0, R, { heat: hot, metal: 1, ry: t * 0.1, tint: [1.3, 1.3, 1.3] });
          else S.rock(2, 0, 0, 0, R, 0.2, t * 0.03, { metal: 0.5 });
          const src = V3(...framed(0.5, late ? -800 : -620, 200, 300)), [yw, pt] = aimAt(src, O), hit = src.clone().normalize().multiplyScalar(R * 0.9);
          S.ship(late ? 'vda' : 'collector', src.x, src.y, src.z, 160, yw, pt, 0, { glow: 1 });
          if (this.key !== '24.cue') { sunbeam(fx, src, hit, 10, 0.8); fx.addLight(hit.x * 1.3, hit.y * 1.3, hit.z * 1.3, 20, 10, 4, 700); }
        }
        for (const m of this.mirrors) S.ship('mirror', m.x, m.y, m.z, m.r, 0.5 + Math.PI + 0.6, 0.2, 0, { glow: 0.15 });
        if (!late) S.ship('monkey', ...framed(0.5, 520, -160, 250), 200, 0.5 + 1.2, 0, 0, { thrust: 0.4 });
        for (let i = 0; i < 4; i++) { const a = t * 0.08 + i * 1.57; S.ship('tug', Math.cos(a) * 520, 80 * Math.sin(i * 2), Math.sin(a) * 520, 40, -a, 0, 0, { thrust: 0.6 }); }
        break;
      }
      case 'high': {
        const H = V3(300, 0, 0), M = V3(-1300, 350, 150), l = this.since('lance'), x = this.since('explode');
        S.ship('vda', M.x, M.y, M.z, 320, ...aimAt(M, H), 0, { glow: l >= 0 ? 0.8 : 0.3 });
        for (const m of this.mirrors) S.ship('mirror', m.x, m.y, m.z, m.r, 1.6, 0.2, 0, { glow: 0.3 });
        if (x < 0.8) S.ship('horvath', H.x, H.y, H.z, 420, -1.2, 0, 0, { thrust: 1, dmg: l >= 0 ? 0.6 : 0.3, flash: l >= 0 ? 0.1 : 0 });
        if (l >= 0 && x < 1.5) { const k = Math.min(1, l * 3) * (x > 0 ? 1 - x / 1.5 : 1); sunbeam(fx, M, H, 12, 1.2 * k); fx.beam(M.x, M.y, M.z, H.x, H.y, H.z, 40, [1.5, 0.8, 0.4], 0.4 * k, 2); fx.addLight(H.x - 300, 100, 150, 12 * k, 7 * k, 3 * k, 900); if (Math.random() < 0.5) fx.sparks(H.x - 150, 40, 0, 6, 400, 8, 4, 1, 0, 0, 0, 1, 4); }
        break;
      }
      case 'moon': S.ship('horvath', 0, 0, 0, 420, 1.57, 0, 0, { thrust: 0.7 }); S.ship('tub', 500 - ((t * 60) % 1000), 200, 400, 30, 1.57, 0, 0.4, { thrust: 1 }); this.sh.material.uniforms.uK.value = 0.3; break;
      case 'deep': S.ship('tub', 0, 0, 0, 30, t * 0.05, 0.3, 0.4, { dmg: 0.6, glow: 0.2, tint: [1.8, 1.8, 2] }); { const F = V3(...framed(0.8, 200 - Math.min(100, t * 6), 30, 600)); S.ship('freighter', F.x, F.y, F.z, 150, ...aimAt(F, V3(...framed(0.8, -100, 40, 400))), 0, { thrust: 0.5, livery: 'rescue' }); fx.addLight(F.x * 0.2, 30, F.z * 0.2, 4, 5, 7, 120); } if (Math.random() < 0.2) fx.puff(10, 5, 0, 2, 12, 3, 0.6, 0.3, 10, 5, 0); break;
      case 'fabber': S.ship('fabber', 0, 0, 0, 700, 0.3); S.ship('myrmidon', 0, -20, 0, 120, 0.3 + Math.PI, 0, 0, { glow: 0.5 }); if (Math.random() < 0.3) fx.sparks((Math.random() - 0.5) * 200, 50, (Math.random() - 0.5) * 300, 6, 80, 5, 3, 4, 0, 0, 0, 0.8, 2); break;
      case 'wolf': S.ship('skyhook', 0, 500, 0, 1500, t * 0.02); S.ship('fabber', ...framed(0.4, 1500, 500, 1200), 500, 0.8); break;
      case 'troy': case 'title': {
        const door = this.key === '19.reveal' ? 1 : this.key === '25.door' ? clamp(0.2 + t / 20, 0, 1) : this.set === 'title' ? 0 : this.ch === 27 && this.key === '27.scramble' ? 0.6 : 0;
        this.troy.draw(0, 0, 0, 700, 0, { door, dmg: this.key === '27.fire' ? 0.3 : 0 });
        if (door > 0.3) { const M = this.troy.mouth, k = smooth((door - 0.3) / 0.5); fx.flat(M.x, M.y, M.z + 25, 150, 0.2, 0.4, 1.1, 0.5 * k, 9, 0, 0, 0, -1); fx.sprite(M.x, M.y, M.z - 20, 260, 0.12 * k, 0.25 * k, 0.6 * k); fx.sprite(M.x - 20, M.y, M.z - 30, 150, 0.3 * k, 0.55 * k, 1.2 * k); }
        if (this.set === 'title') gate(S, ...framed(2.45, -2700, 1500, 6500), 700, 2.9, 0.6); else this.emerge(...framed(2.3, 2600, 700, 5000), 1300, V3(...framed(2.3, -0.3, 0, -1)).normalize());
        const l = this.since('lance');
        if (l >= 0 && l < 8) { { const E = this.troy.emit; for (let i = 0; i < 6; i++) { const s = V3(...framed(2.3, -1000 + i * 700, 3500, -1500 + (i % 2) * 1200)); sunbeam(fx, s, E, 14, Math.min(1, l) * Math.min(1, 8 - l), i); } } }
        if (this.foes && this.key === '27.scramble' && this.since('emerge') > 0) this.foes.forEach((f, i) => S.ship('devastator', f.x, f.y, f.z, 420, ...aimAt(f, V3(...framed(2.3, 0, 0, 1500))), 0, { thrust: 1, tint: [1.6, 1.5, 1.4], glow: 1.5 }));
        if (this.key === '19.reveal') S.ship('constitution', 60, -20, -820, 45, 0.3, 0, 0, { thrust: 0.6 });
        if (this.set === 'title') {
          const E = this.troy.emit;
          for (let i = 0; i < 5; i++) { const s = V3(...framed(2.45, 3000 + i * 500, 2600 - i * 450, 1500 + (i % 2) * 1500)); fx.beam(s.x, s.y, s.z, E.x, E.y, E.z, 8, SUN, 0.5 + 0.15 * Math.sin(t * 1.3 + i * 2), i); fx.beam(s.x, s.y, s.z, E.x, E.y, E.z, 36, [1.5, 0.8, 0.4], 0.1, i + 7); }
          fx.sprite(E.x, E.y, E.z, 130, 2.5, 1.6, 0.8, 1, 6, t * 0.1); fx.addLight(E.x, E.y + 150, E.z - 150, 8, 5, 2, 800);
          // a cruiser and her escort crossing in the foreground
          const A = V3(...framed(2.45, 1500, -560, -1700)), B = V3(...framed(2.45, -1800, -420, -600)), [yw, pt] = aimAt(A, B), u = (t * 0.006 + 0.22) % 1, P = A.clone().lerp(B, u);
          S.ship('constitution', P.x, P.y, P.z, 170, yw, pt, 0.08, { thrust: 0.9 });
          for (let i = 0; i < 4; i++) { const Q = A.clone().lerp(B, u - 0.07 - i * 0.025); S.ship('myrmidon', Q.x, Q.y + 70 - i * 30, Q.z + (i % 2 ? 80 : -80), 26, yw, pt, 0, { thrust: 1 }); }
        }
        break;
      }
      case 'wreck':
        this.troy.draw(-2300, -250, -2600, 900, -1.9, { dmg: 0.3 }); gate(S, 600, 300, -7000, 1600, 0, 0.5);
        for (const w of this.wrecks) { S.ship('devastator', w.x, w.y, w.z, w.s, w.a + t * 0.01, w.p, w.a, { dmg: 0.9, glow: 0.1 }); if (Math.random() < 0.01) fx.explode(w.x, w.y, w.z, 2, 0, 0, 0, { debris: 0 }); }
        for (const b of this.bits) S.ship('debris', b.x, b.y, b.z, b.r, b.a + t * b.s, b.a, 0, { max: 128, livery: 'rangora' });
        { const u = Math.min(t, 60); S.ship('explorer', -300 + u * 5, 60, -200 - u * 10, 90, -0.46, 0, 0, { thrust: 0.8 }); }
        break;
      case 'troybay': this.bay.draw(); break;
      case 'summit': {
        this.forest.draw(); this.rocks.forEach(([x, y, z, r], i) => S.rock(i, x, y, z, r, x, z, { tint: [1.1, 1.1, 1.15], snow: true }));
        S.ship('atv', 3.5, this.ground.at(3.5, 2) - 0.1, 2, 1.5, 0.5);
        const e = this.since('emerge'), z = this.since('zap'), H = V3(-1000 + (z > 0 ? -z * 60 : 0), 1150 + (z > 0 ? z * 30 : 0), -4000);
        S.ship('horvath', H.x, H.y, H.z, 650, -1.2, -0.1, 0.1, { thrust: 0.6, dmg: z > 0 ? 0.4 : 0, glow: 1.5 }); fx.sprite(H.x, H.y, H.z, 700, 0.5, 0.08, 0.04, 0.5);
        if (e >= 0) { const K = V3(1300, 1350, -4200); S.ship('kagongwe', K.x, K.y, K.z, 900 * easeOut(e / 2), 1.3, 0, 0, { thrust: 0.8, glow: 1.5 }); fx.sprite(K.x, K.y, K.z, 1200 * Math.max(0, 1 - e / 2), 1, 3, 3); if (z >= 0 && z < 1.5) sunbeam(fx, K, H, 40, 1.5, 0, TEAL); }
        for (let i = 0; i < 60; i++) { const w = (a, c, B) => c + ((((a - c) % B) + B * 1.5) % B) - B / 2; fx.streak(w(i * 7.3 + t * 6, 0, 30), w(i * 3.1 - t * 1.5, 4, 10), w(i * 5.7, 6, 24), 0.95, -0.3, 0, 0.2, 0.015, 1, 1, 1, 0.5); }
        break;
      }
    }
  }
}
// Mexico City, Shanghai and Cairo, in degrees of longitude and latitude, turning westward.
const STRIKES = [[-99, 19], [-239, 31], [-329, 30]], STRIKE_GAP = 2;
const yawOf = d => Math.atan2(-d.x, -d.z);
