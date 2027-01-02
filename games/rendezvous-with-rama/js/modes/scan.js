// Observation: hold the reticle on each subject to record it.
import { Mode, yawTo, pitchTo, offAxis, turnToward, fwd } from './base.js';
import { T, FEEL } from '../tuning.js';
import { W, frame, toXYZ, domeZ, domeR, stairR } from '../world.js';
import { clamp, damp, dampA, lerp, wrap } from '../util.js';

export const latLon = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return [Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)]; };
const V = (x, y, z) => ({ x, y, z });
const dirV = (yaw, pitch, d = 100) => { const f = fwd(yaw, pitch); return V(f[0] * d, f[1] * d, f[2] * d); };

export const EARTH = { r: 1000, z: -2700 };
export const METEOR_PASS = 6;
export const meteorAt = k => [lerp(54, 49, k), lerp(62, 24, k), lerp(1.35, 1.15, k)];
export const PLANETS = [['Mercury', 8], ['Venus', 12], ['Earth', 16], ['Mars', 21], ['Jupiter', 40], ['Saturn', 54], ['Uranus', 66], ['Neptune', 76]];
export const planetAt = i => { const a = [0.4, 2.2, 3.6, 5.3, 1.2, 4.2, 2.7, 5.9][i], r = PLANETS[i][1]; return V(Math.cos(a) * r, 0, Math.sin(a) * r); };
// Waterfall midpoint, matching the stream drawn in the interior.
export const FALLS = [1004, -5082, 1403];

// The centipede wound round Big Horn, k in 0..1 from tail to head. Rama frame.
export function centipedeAt(k, t = 0) {
  const z = 46750 - k * 1500 + Math.sin(k * 9 - t * 1.4) * 28, y = W.horn.tip + 6500 - z;
  const r = 700 * (1 - y / 6500) ** 1.15 * (1 + 1.3 * Math.exp(-y / 780)) * 1.06 + 4, a = -2.6 + k * 3.6 + Math.sin(t * 0.2) * 0.08;
  return [Math.cos(a) * r, Math.sin(a) * r, z];
}

// Each layout: eye, optional Rama frame, targets, field of view.
function layout(g) {
  const o = g.o, set = g.beat.set, has = p => (o.props || []).includes(p);
  const inRama = (F, eye, T3, extra = {}) => ({ F, eye, t: Object.fromEntries(Object.entries(T3).map(([k, v]) => [k, Array.isArray(v) ? V(...F.toLocal(v)) : v])), ...extra });
  if (set === 'earth') {
    // The globe is turned by the view so that `face` looks at the camera.
    const meteor = o.fx === 'meteor';
    return { eye: V(0, 0, 0), fov: meteor ? 56 : 50, face: meteor ? [48, 25] : [52, 115], globe: meteor ? { trail: [52, 45, 1.25], austria: [47.5, 14, 1.08], italy: [45.4, 11.9, 1.0] } : { tunguska: [60.9, 101.9, 1], sikhote: [46.2, 134.6, 1] }, moving: meteor ? ['trail'] : [], seq: meteor };
  }
  if (set === 'orrery') {
    const at = (r, a, y = 0) => V(Math.cos(a) * r, y, Math.sin(a) * r);
    return { eye: V(0, 62, 70), fov: 60, t: { ceres: at(28, 1.9), giants: at(30, 3.3), thule: at(60, 4.4, 4), contact: at(48, 5.6, 9), swarm: at(18, 0.6) }, look: V(0, 0, 0) };
  }
  if (set === 'hub' && o.kind === 'flare') {
    const F = frame(0, 0, 0), town = W.towns[3];
    return inRama(F, V(0, -50, -40), {
      throw: [0, 0, 6000], walls: toXYZ(1.2, 8000, 9000), land: toXYZ(-0.5, 8000, 12000), band: toXYZ(0.3, 8050, 24000),
      ladders: toXYZ(W.stairs[1], 500, domeZ(500)), stairs: toXYZ(W.stairs[2], 3500, domeZ(3500)), horns: [0, 0, 45000], sea: toXYZ(2.2, 8050, 24000),
      newyork: toXYZ(0, 8000, 24500), towns: toXYZ(town.a, 8000, town.z),
    }, { fov: 70, look: V(0, 0, -5000), seq: o.flares === 1 });
  }
  if (set === 'hub') { // telescope
    const F = frame(0, 0, 0);
    return inRama(F, V(0, -60, -30), {
      cleaners: toXYZ(W.valleys[0], 8000, 11000), scavengers: toXYZ(0.05, 8000, 5600), centipede: centipedeAt(0.5), dozer: toXYZ(1.3, 7350, 37000),
      crane: toXYZ(-1.2, 7050, 33500), spiders: toXYZ(2.6, 8000, 12000), raft: toXYZ(0.02, 8050, 19560),
    }, { fov: 60, zoom: 7, auto: true, span: { centipede: 560, dozer: 750, crane: 950, scavengers: 900 }, level: true, look: V(0, -3000, -9000) });
  }
  if (set === 'camp' && o.kind === 'light') {
    const F = frame(0, W.R, W.footZ + 60);
    return inRama(F, V(-8, 2.2, -34), { front: toXYZ(1.5, 8050, 23000), slab: toXYZ(1.1, 8050, 21500), party: toXYZ(0.45, 8000, 19300) }, { fov: 50, zoom: 14, seq: true, look: V(...F.toLocal(toXYZ(1.2, 8000, 21000))) });
  }
  if (set === 'camp') return { F: frame(0, W.R, W.footZ + 60), eye: V(0, 1.4, 3), fov: 55, spider: true, seq: true, t: {}, look: V(0, 1.2, -10) };
  if (set === 'stairs') {
    const r = stairR(o.at), a = o.beta ? W.stairs[1] : 0, F = frame(a, r, domeZ(r) + 6);
    return inRama(F, V(0, 0, -2), {
      suns: toXYZ(W.valleys[1], 8000, 12000), well: [0, 0, 46000], sea: toXYZ(a + 0.6, 8050, 24000), turn: toXYZ(a, 8000, 9000), others: toXYZ(a + W.stairs[2], 4000, domeZ(4000)),
      mist: toXYZ(a - 0.9, 7000, 23000), falls: FALLS, whistle: toXYZ(a + 2.4, 8000, 14000), beads: toXYZ(W.valleys[2], 8000, 13000), south: toXYZ(a + 0.5, 7550, 30700), plain: toXYZ(a - 0.45, 8000, 11000),
    }, { fov: 70, zoom: o.beta ? 12 : 30, auto: !!o.beta, look: V(0, 2000, -6000), seq: true });
  }
  if (set === 'council') return { eye: V(0, 2.4, 6.0), fov: 42, holo: true, t: { none: V(0, 2.6, 0.3), muscle: V(1.0, 1.9, 0.5), cells: V(0, 3.3, 0.2) }, look: V(0, 2.5, 0), seq: true };
  if (has('missile')) {
    const at = (x, y, z) => { const c = Math.cos(0.25), s = Math.sin(0.25); [y, z] = [y * c - z * s, y * s + z * c]; const a = Math.cos(MISSILE_YAW), b = Math.sin(MISSILE_YAW); return V(x * a + z * b, y, -60 - x * b + z * a); };
    return { eye: V(0, 0, 0), fov: 26, zoom: 13, obj: V(0, 0, -60), t: { cams: at(0, -1.8, 7.2), dish: at(0, 5, 3.5), marks: at(0, 0.5, -6) }, look: V(0, 1, -60) };
  }
  if (set === 'sun') return { eye: V(0, 0, 0), fov: 46, phoenix: true, seq: true, t: {}, look: dirV(-0.3, 0) };
  if (has('farewell')) return { eye: V(0, 0, 0), fov: 55, t: { star: dirV(0.12, 0.14, 1000), loss: dirV(-0.42, 0.02, 1000), self: dirV(0.62, -0.2, 1000) }, look: dirV(0, 0.05), seq: true };
  throw new Error('no scan layout for ' + set);
}

// Routes the first spider takes through Camp Alpha, clear of the tents and tables.
const SPIDER_OUT = [[-4.5, 4.5], [-9, 4], [-10, -5], [-5, -8], [3, -8], [9, -3], [6, 5], [3, 10], [-5, 10]];
const SPIDER_IN = [[-4, 0], [-3.5, -6], [2.5, -7.5], [3.5, -2], [7, 5], [6.5, 10.5], [0, 8], [-5, 6]];

export const MISSILE_YAW = 1.15;
// Path of the phoenix round the limb of the Sun, u in 0..1.
export const SUN_DIR = [0.05, -0.62, -1], SUN_R = 0.36;
export const phoenixAt = u => {
  const l = Math.hypot(...SUN_DIR), c = SUN_DIR.map(v => v / l), cy = yawTo(c[0], c[2]), cp = Math.asin(c[1]);
  const th = lerp(2.35, 0.55, u), r = SUN_R + 0.07 + 0.9 * (u - 0.55) ** 2;
  return dirV(cy - Math.cos(th) * r / Math.cos(cp) * 0.95, cp + Math.sin(th) * r, 1000);
};
export const sunward = (u, k) => { const p = phoenixAt(u), l = Math.hypot(...SUN_DIR); return V(lerp(p.x, SUN_DIR[0] / l * 1000, k), lerp(p.y, SUN_DIR[1] / l * 1000, k), lerp(p.z, SUN_DIR[2] / l * 1000, k)); };

export class Scan extends Mode {
  constructor(g) {
    super(g);
    const S = this.S = layout(g);
    Object.assign(this.p, S.eye);
    this.seq = !!S.seq; this.shareable = !S.seq && this.kind !== 'flare';
    this.fov = S.fov; this.zoom = S.zoom || S.fov; this.zoomed = false; this.cone = T.scanConeRad * g.ease;
    if (S.globe) {
      // rotate so that `face` points at +z
      const f = latLon(...S.face), ry = -Math.atan2(f[0], f[2]), rx = Math.asin(f[1]);
      this.globeRot = [rx, ry];
      this.onGlobe = (lat, lon, k = 1) => {
        let [x, y, z] = latLon(lat, lon);
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        return V(x * EARTH.r * k, y * EARTH.r * k, EARTH.z + z * EARTH.r * k);
      };
      S.t = Object.fromEntries(Object.entries(S.globe).map(([k, v]) => [k, this.onGlobe(...v)]));
      S.look = V(0, 0, -1);
    }
    this.u = 0; this.flare = 0; this.flares = 0; this.flareZ = 0; this.roll = 0; this.rollT = 0;
    this.mover = V(0, 0, 0);
    this.move(0);
    for (const t of g.tasks) {
      const q = S.t[t.id] || this.mover;
      Object.assign(t, { x: q.x, y: q.y, z: q.z, moving: !S.t[t.id] || (S.moving || []).includes(t.id) });
      if (S.phoenix) t.moving = true;
    }
    const l = S.look || g.tasks[0];
    this.p.yaw = yawTo(l.x - this.p.x, l.z - this.p.z); this.p.pitch = pitchTo(l.x - this.p.x, l.y - this.p.y, l.z - this.p.z);
    this.yaw0 = this.p.yaw; this.pitch0 = this.p.pitch;
    if (this.kind === 'flare' && g.o.flares > 1) this.launch();
  }
  get aim() { return this.cone * (this.zoomed ? (this.S.auto ? clamp(this.zoom / 14, 0.3, 0.8) : 0.45) : 1) * (this.S.holo || this.S.obj ? 0.8 : 1) * (this.S.spider || this.S.moving?.length ? 1.5 : 1); }
  get pad() { return { act: this.kind === 'flare' ? 'Flare' : this.S.zoom ? 'Zoom' : null, look: true, move: true }; }
  get hint() {
    return { flare: 'Throw a flare, then hold your gaze on each feature before the light dies.', track: 'Keep the moving target inside the reticle.', light: 'Steer the hub searchlight onto each disturbance.', scope: this.S.auto ? 'Find each subject. The telescope closes in by itself.' : 'Find each subject. Zoom in for a closer look.', holo: 'Study each part of the hologram.', radar: 'Sweep the radar plot and identify each contact.' }[this.kind] || 'Hold your gaze on each marker to observe it.';
  }
  launch() { this.flare = 1e-3; this.flares++; this.flareZ = 1500 + (this.g.o.flares > 1 ? ((this.flares - 1) % 5) * 7000 : 5000); this.g.emit('flare'); }
  get lit() { return this.kind !== 'flare' || (this.flare > T.flareRiseS && this.flare < T.flareLifeS); }
  get flareK() { if (!this.flare) return 0; return clamp(this.flare / T.flareRiseS, 0, 1) * clamp((T.flareLifeS - this.flare) / 3, 0, 1); }
  cue(fx) { if (fx === 'roll') this.rollT = Math.PI / 2; }
  save() { return {}; }
  restore() { if (this.kind === 'flare' && this.g.tasks.some(t => t.done)) this.launch(); this.roll = this.rollT; }
  completed(t) {
    if (this.S.auto && this.zoomed && this.subject === t) { this.linger = t; this.lingerT = 0; }
    if (t.id === 'throw') this.launch(); if (t.id === 'turn') this.rollT = Math.PI / 2; if (t.id === 'mist') this.rollT = 0; }

  move(dt) {
    const S = this.S, g = this.g, t = g.next, m = this.mover; this.u += dt;
    if (S.spider) {
      const id = t?.id || 'leave';
      if (id === 'watch') { Object.assign(m, V(-4.5, 1.0, 4.5)); this.sa = 0; }
      else if (id === 'leave' && this.gone !== undefined) { // straight up the slope beside the steps
        this.gone += dt; const v = Math.min(9, 2 + this.gone * 4) * dt;
        m.x = damp(m.x, 12, 1.2, dt); m.z += v; m.y = 1 + (m.z > 60 ? W.R - domeR(W.footZ - (m.z - 60)) : 0);
      } else {
        // round the camp, then in among the gear
        const path = id === 'track2' ? SPIDER_IN : SPIDER_OUT; this.sa = (this.sa || 0) + dt * (id === 'track2' ? 0.16 : 0.11);
        const f = (this.sa % 1) * path.length, i = Math.floor(f), u = f - i, at = k => path[(i + k + path.length) % path.length];
        const cr = (c) => { const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(k => at(k)[c]); return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u); };
        const k = dt ? 2.5 : 1e3; m.x = damp(m.x, cr(0), k, dt); m.z = damp(m.z, cr(1), k, dt); m.y = 1;
      }
      if (id === 'leave' && this.gone === undefined) this.gone = 0;
    } else if (S.phoenix) {
      const n = g.tasks.filter(q => q.done).length, goal = 0.1 + n * 0.15;
      this.pu = this.pu === undefined ? goal : damp(this.pu, goal, 0.8, dt);
      Object.assign(m, phoenixAt(this.pu + Math.sin(this.u * 0.2) * 0.01));
    } else if (S.moving?.length) {
      // one westward pass every few seconds, replayed until it has been followed
      const k = this.pass = (this.u / METEOR_PASS) % 1;
      Object.assign(m, this.onGlobe(...meteorAt(k)));
    }
    for (const q of g.tasks) if (q.moving) { q.x = m.x; q.y = m.y; q.z = m.z; }
    if (S.phoenix && t && (t.id === 'tube' || t.id === 'feed')) Object.assign(t, t.id === 'tube' ? phoenixAt(this.pu - 0.12) : sunward(this.pu, 0.12));
  }
  common(dt) {
    this.move(dt);
    if (this.flare) { this.flare += dt; if (this.flare > T.flareLifeS + 1) this.flare = 0; }
    if (this.S.level) {
      // turn the eyepiece so that the ground under the subject lies at the bottom
      const t = this.zoomed && this.subject;
      this.rollT = t && t.id !== 'centipede' ? this.levelAt(t) : 0;
      this.roll = dampA(this.roll, this.rollT, 4, dt);
    } else this.roll = damp(this.roll, this.rollT, 1.5, dt);
    this.fov = Math.exp(damp(Math.log(this.fov), Math.log(this.zoomed ? this.zoom : this.S.fov), 6, dt));
  }
  // Camera roll that puts the direction toward the axis at the top of the view.
  levelAt(t) {
    const p = this.p, f = fwd(p.yaw, p.pitch), r = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const up = [-t.x, -t.y, 0], d = v => v[0] * up[0] + v[1] * up[1];
    return Math.atan2(-d(r), d(u));
  }
  // The telescope stays on what it found while that is described, until the viewer turns away.
  lingers(dt, inp) {
    const t = this.linger; if (!t) return false;
    this.lingerT += dt;
    const said = this.g.line && t.say.includes(this.g.line);
    if ((inp.mx || inp.my || inp.lx || inp.ly) && offAxis(this.p, t) > 0.02 || this.lingerT > 1.2 && !said || this.lingerT > 9) { this.linger = null; return false; }
    if (!inp.mx && !inp.my) turnToward(this.p, t, offAxis(this.p, t) * Math.min(1, dt * 4));
    return true;
  }
  idle(dt, inp) {
    this.look(this.S.auto ? { ...inp, lx: inp.lx * this.fov / 60, ly: inp.ly * this.fov / 60 } : inp, 1.5);
    if (this.g.phase === 'end') {
      if (this.S.auto) this.zoomed = this.lingers(dt, inp);
      // the view stays lit while it is described, and dies with the closing words
      if (this.flare > T.flareLifeS - 5 && !this.g.beat.outro.includes(this.g.line)) this.flare = T.flareLifeS - 5;
    }
    this.common(dt); this.near = null;
  }
  step(dt, inp) {
    const g = this.g, p = this.p, k = this.fov / 60;
    let sx = (inp.lx + inp.mx * T.keyTurnRadS * 0.6 * dt) * k, sy = (inp.ly + inp.my * T.keyTurnRadS * 0.5 * dt) * k;
    if (this.S.level && this.roll) { const c = Math.cos(this.roll), s = Math.sin(this.roll); [sx, sy] = [sx * c - sy * s, sx * s + sy * c]; }
    p.yaw = wrap(p.yaw - sx);
    p.pitch = clamp(p.pitch + sy, -1.5, 1.5);
    this.common(dt);
    const next = g.next;
    if (this.kind === 'flare') {
      if (next?.id === 'throw') { this.near = next; this.prompt = next.label; if (g.takeBuf()) { this.prompt = ''; g.complete(next); } return; }
      this.prompt = this.lit ? '' : 'Throw another flare';
      if (g.buf > 0 && (!this.flare || this.flare > T.flareLifeS - 4)) { g.takeBuf(); this.launch(); }
      this.meters = [{ id: 'flare', label: 'Flare', v: this.flare ? clamp(1 - this.flare / T.flareLifeS, 0, 1) : 0 }];
    } else if (this.S.zoom && g.takeBuf()) { this.zoomed = !this.zoomed; this.manualZoom = true; g.emit('zoom', { on: this.zoomed }); }
    else if (this.S.auto && !this.manualZoom) { // the telescope closes in by itself once a subject is found
      let t = null, o = 1;
      for (const q of g.tasks) {
        if (!g.open(q) || q.id === 'whistle' || q.id === 'beads') continue;
        const d = offAxis(p, q); if (d < (q === this.subject ? 0.08 : 0.035) && d < o) { o = d; t = q; }
      }
      if (this.lingers(dt, inp)) t = this.linger;
      else if (t) {
        this.zoom = clamp(Math.atan((this.S.span?.[t.id] || 1100) / Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z)) * 114.6, 1, 16);
        if (!inp.mx && !inp.my && !inp.lx && !inp.ly) turnToward(p, t, o * Math.min(1, dt * 3));
      }
      this.subject = t;
      if (!!t !== this.zoomed) { this.zoomed = !!t; g.emit('zoom', { on: this.zoomed }); }
    }
    const cone = this.aim;
    let best = null, bo = 1e9;
    for (const t of g.tasks) {
      if (!g.open(t)) continue;
      const off = offAxis(p, t);
      if (off < bo) { bo = off; best = t; }
    }
    this.near = null;
    for (const t of g.tasks) {
      if (t.done) continue;
      if (t === best && bo < cone && this.lit) {
        this.near = t; if (t.k === 0) g.emit('scan');
        const hold = T.scanHoldS * (t.moving ? 2.2 : this.S.auto ? 2.4 : 1) * (g.boost > 0 ? 0.6 : 1) / g.ease;
        t.k += dt / hold;
        if (t.k >= 1) { g.complete(t); this.near = null; return; }
      } else t.k = Math.max(0, t.k - dt * (t.moving ? 0.4 : 1.5));
    }
    if (FEEL.aimAssist && g.assistAim && best && bo < cone * 2.5 && (inp.mx || inp.my)) turnToward(p, best, T.scanAssist * 0.3 * dt);
  }
  bot(dt) {
    const t = this.g.next; if (!t) return {};
    if (t.id === 'throw' || (this.kind === 'flare' && !this.flare)) return { actP: true };
    turnToward(this.p, t, (this.S.auto && this.zoomed ? 0.6 : 2.5) * dt); return {};
  }
}
