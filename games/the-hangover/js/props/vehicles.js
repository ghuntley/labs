// Vehicles: wheels, steering, doors, lids, lamps, light bars and damage states.
import * as THREE from '../../vendor/three.js';
import { VEHICLES } from '../core/catalog.js';
import { instance } from './store.js';
import { LAMP } from './mats.js';
import { PT } from './tuning.js';

const PAINTS = ['#8e1b1b', '#1f3a5f', '#c9ccd0', '#2b2d30', '#e6e6e2', '#5d6b5a', '#7a6a55', '#3f5f7a', '#a8a29a', '#6b1f2a', '#27443a', '#b08a3a'];
// state -> which optional parts show, how far the crash morph goes, grime
const STATES = {
  classic: {
    clean: { top: 1 }, topdown: { top: 0 },
    wrecked: { top: 1, show: ['x_wreck'], dirt: 0.8 },
    trashed: { top: 1, show: ['x_wreck', 'x_crash'], crash: 1, grime: 0.35, dirt: 1, ajar: { door_fr: 0.04 } },
    ruined: { top: 0, show: ['x_wreck', 'x_crash'], crash: 1, grime: 0.9, dirt: 1.4, ajar: { door_fr: 0.05 } },
  },
  '*': { clean: {}, dented: { show: ['x_crash'], crash: 1, grime: 0.3, dirt: 0.8 } },
};
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const fileFor = (id, lite) => `assets/props/cars/${id}${lite && id !== 'classic' ? '_lo' : ''}.glb`;

export class Vehicles {
  constructor(R, store, mats) { this.R = R; this.store = store; this.mats = mats; this.live = new Set(); this.atlas = null; this.shared = {}; }

  lite(t) { return !!(t.data?.traffic || t.def?.traffic || t.data?.lite) || (this.R.q?.detail ?? 2) === 0; }
  load(id) { return Promise.all([this.store.file(fileFor(id, (this.R.q?.detail ?? 2) === 0)).p, this.tex().p]); }
  tex() { return this.store.texture('assets/props/cars.webp'); }

  lampSet(key, init, rest) {
    if (key && this.shared[key]) return this.shared[key];
    const u = { value: Object.assign(new Array(16).fill(0), { [LAMP.always]: 3, [LAMP.screen]: 0.5 }, init) };
    const s = { u, mat: this.mats.kit({ lamps: u, rest, wear: 0.3, dirt: 0.25, grime: 2 }) };
    if (key) this.shared[key] = s; return s;
  }

  create(t) {
    const id = t.model, def = VEHICLES[id], root = new THREE.Group(); root.name = 'car:' + id;
    const lite = this.lite(t), path = fileFor(id, lite);
    const car = { id, t, root, lite, ready: false, gone: false, spin: 0, steer: 0, state: null, doors: {}, lid: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, lastV: 0, time: hash(t.id) * 10, lights: [] };
    const h = { root, car, update: (dt, th) => this.update(car, dt, th || t), dispose: () => this.dispose(car) };
    root.userData.car = car;
    this.live.add(car);
    const e = this.store.file(path), tx = this.tex();
    const go = () => { if (!car.gone && e.gltf) this.build(car, e); };
    if (e.gltf && tx.tex) go();
    else {
      // stand-in until the model arrives
      const [w, hh, l] = def.size, g = new THREE.BoxGeometry(w * 0.95, hh * 0.6, l * 0.95);
      car.stub = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.5 })); car.stub.position.y = hh * 0.45; root.add(car.stub);
      this.store.track(Promise.all([e.p, tx.p]).then(go));
    }
    return h;
  }

  build(car, e) {
    const { t, id } = car, src = e.nodes[id] || e.gltf.scene.children[0], X = src.userData, M = this.mats;
    if (car.stub) { car.stub.removeFromParent(); car.stub.geometry.dispose(); car.stub.material.dispose(); car.stub = null; }
    car.X = X;
    const seed = t.data?.seed ?? t.def?.seed;
    const pick = X.paints || PAINTS;
    const color = t.data?.color ?? t.data?.paint ?? t.def?.color ?? (X.fixed || (seed === undefined && !car.lite && X.paint) ? X.paint : pick[Math.floor(hash(seed ?? t.id) * pick.length)]);
    const own = !car.lite; car.rest = own ? M.rest() : null;
    car.paint = M.paint({ color, color2: X.paint2, metal: X.metal ?? 0.45, metal2: X.metal2, rough: X.rough ?? 0.36, own: own && !!VEHICLES[id].states[1], rest: car.rest });
    car.lamps = own ? this.lampSet(null, {}, car.rest) : this.lampSet(t.lights ? 'on' : 'off', t.lights ? { [LAMP.head]: PT.headlightGlow, [LAMP.tail]: PT.tailGlow } : {});
    const tex = this.tex().tex, decal = tex ? M.decal('cars', tex) : car.lamps.mat;
    const glass = car.lite ? M.glass({ solid: true, color: '#141a1e' }) : M.glass({ color: X.glass || '#1a2226', opacity: X.tint ?? 0.32 });
    const bind = g => (g === 'paint' ? car.paint : g === 'glass' || g === 'glass_top' ? glass : g === 'glass_dark' ? M.glass({ color: '#0c1012', opacity: 0.75 }) : g === 'decal' ? decal : car.lamps.mat);
    const { root: model, parts } = instance(src, bind);
    car.model = model; car.parts = parts; car.glass = glass;
    car.body = new THREE.Group(); car.body.add(model); car.root.add(car.body);

    // wheels
    car.wheels = [];
    const wsrc = parts.wheel;
    if (wsrc) {
      wsrc.removeFromParent();
      (X.wheels || []).forEach(([x, y, z], i) => {
        const hub = new THREE.Group(), spin = new THREE.Group(), w = wsrc.clone(true);
        hub.position.set(x, y, z); if (x < 0) w.rotation.y = Math.PI;
        spin.add(w); hub.add(spin); car.root.add(hub);
        car.wheels.push({ hub, spin, front: z === Math.max(...X.wheels.map(q => q[2])) });
      });
    }
    car.movers = []; car.extras = []; car.morphs = []; car.topGlass = [];
    for (const [name, n] of Object.entries(parts)) {
      if (n.userData.open !== undefined) car.movers.push({ name, n, k: 0, max: n.userData.open, axis: n.userData.axis || 'y' });
      else if (n.userData.slide) car.movers.push({ name, n, k: 0, slide: n.userData.slide, at: n.position.clone() });
      if (name.startsWith('x_')) car.extras.push(n);
    }
    model.traverse(n => { if (n.isMesh) { if (n.morphTargetInfluences) car.morphs.push(n); if (n.userData.group === 'glass_top') car.topGlass.push(n); } });
    if (parts.steer) { const s = parts.steer, tilt = s.userData.tilt || 0.4; car.steerAxis = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt)); }
    car.slides = car.movers.some(m => m.slide);
    car.ready = true;
    this.apply(car, t.state);
    this.update(car, 0, t, true);
  }

  apply(car, state) {
    car.state = state;
    const table = STATES[car.id] || STATES['*'], S = car.S = table[state] || table[Object.keys(table)[0]] || {};
    const top = car.t.data?.top ?? S.top ?? 1;
    if (car.parts.top) car.parts.top.visible = !!top;
    if (car.parts.topdown) car.parts.topdown.visible = !top;
    for (const g of car.topGlass) g.visible = !!top;
    for (const n of car.extras) n.visible = (S.show || []).some(s => n.userData.name === s || n.userData.name.startsWith(s + '_'));
    for (const n of car.morphs) n.morphTargetInfluences.fill(S.crash || 0);
    if (car.paint.userData.u && !car.paint.userData.shared) { car.paint.userData.u.uPaintK.value.w = S.grime || 0; car.paint.userData.u.uKit.value.y = S.crash || 0; }
    if (!car.lite) this.R.tune?.(car.lamps.mat, { dirt: 0.08 + (S.dirt || 0) * 0.4, wear: 0.2 + (S.dirt || 0) * 0.5 });
    car.topNow = top;
  }

  update(car, dt, t, snap) {
    if (!car.ready) return;
    car.t = t;
    if (t.state !== car.state || (t.data?.top !== undefined && t.data.top !== car.topNow)) this.apply(car, t.state);
    const X = car.X, v = t.speed || 0; car.time += dt;
    // wheels
    car.spin = (car.spin + v * dt / (X.wheelR || 0.33)) % (Math.PI * 2);
    car.steer = snap ? (t.steer || 0) : damp(car.steer, clamp(t.steer || 0, -1, 1), 14, dt);
    for (const w of car.wheels) { w.spin.rotation.x = car.spin; if (w.front) w.hub.rotation.y = car.steer * PT.steerMaxRad; }
    if (car.steerAxis) car.parts.steer.quaternion.setFromAxisAngle(car.steerAxis, car.steer * PT.steerMaxRad * PT.steerWheelTurns);

    // doors and lids
    for (const m of car.movers) {
      let want;
      if (m.name.startsWith('door')) want = (car.slides && !m.slide && typeof (t.data?.doors ?? t.doors) !== 'object' ? 0 : doorOpen(t, m.name)) + (car.S.ajar?.[m.name] || 0);
      else if (m.name === 'hood') want = t.data?.hood || 0;
      else want = +t.open || 0;
      want = clamp(want, 0, 1);
      m.k = snap ? want : damp(m.k, want, m.slide ? PT.doorSwingPerSec * 0.5 : m.name.startsWith('door') ? PT.doorSwingPerSec : PT.lidSwingPerSec * 2, dt);
      if (m.slide) { const o = clamp(m.k * 5, 0, 1), s = clamp((m.k - 0.1) / 0.9, 0, 1); m.n.position.set(m.at.x + m.slide[0] * o, m.at.y + m.slide[1] * s, m.at.z + m.slide[2] * s); }
      else m.n.rotation[m.axis] = m.k * m.max;
    }

    // body on its springs
    if (!car.lite && dt > 0) {
      const acc = clamp((v - car.lastV) / dt, -12, 12); car.lastV = v;
      const w = PT.bodySpringHz * Math.PI * 2, motion = this.R.settings?.motion ?? 1;
      const tr = car.steer * PT.bodyRollPerSteer * clamp(Math.abs(v) / 20, 0, 1) * motion, tp = -acc * PT.bodyPitchPerAccel * 0.5 * motion;
      const h = Math.min(dt, 0.05);
      car.rollV += ((tr - car.roll) * w * w - 2 * PT.bodyDamping * w * car.rollV) * h; car.roll += car.rollV * h;
      car.pitchV += ((tp - car.pitch) * w * w - 2 * PT.bodyDamping * w * car.pitchV) * h; car.pitch += car.pitchV * h;
      car.body.rotation.set(car.pitch, 0, car.roll);
    }

    // lamps
    const on = !!t.lights;
    if (car.lite) {
      const want = this.lampSet(on ? 'on' : 'off', on ? { [LAMP.head]: PT.headlightGlow, [LAMP.tail]: PT.tailGlow } : {});
      if (want !== car.lamps) { const old = car.lamps.mat; car.model.traverse(n => { if (n.material === old) n.material = want.mat; }); car.lamps = want; }
      return;
    }
    car.body.updateWorldMatrix(true, false); car.rest.uRest.value.copy(car.body.matrixWorld).invert();
    const L = car.lamps.u.value;
    L[LAMP.head] = on ? PT.headlightGlow : 0;
    L[LAMP.tail] = t.brake ? PT.brakeGlow : on ? PT.tailGlow : 0;
    L[LAMP.reverse] = v < -0.3 ? 3 : 0;
    L[LAMP.screen] = on ? 1.2 : 0.35;
    L[LAMP.amber] = t.data?.hazard ? (car.time % 0.8 < 0.4 ? 4 : 0) : 0;
    if (X.siren) this.siren(car, t, L);
  }

  siren(car, t, L) {
    const calm = (this.R.settings?.flash ?? 1);
    let a = 0, b = 0, c = 0;
    if (t.siren) {
      if (calm <= 0.05) { a = b = 0.5; c = 0.2; }
      else {
        const hz = calm < 0.6 ? PT.sirenCalmHz : PT.sirenHz, ph = (car.time * hz) % 1;
        const pulse = p => (calm < 0.6 ? 0.5 + 0.5 * Math.sin(p * Math.PI * 2) : (p % 1) < 0.5 ? ((p * 8) % 1 < 0.6 ? 1 : 0.15) : 0);
        a = pulse(ph); b = pulse((ph + 0.5) % 1); c = calm < 0.6 ? 0 : ((ph * 2) % 1 > 0.9 ? 1 : 0);
        const k = 0.4 + 0.6 * calm; a *= k; b *= k; c *= k;
      }
    }
    L[LAMP.sirenA] = a * PT.sirenGlow; L[LAMP.sirenB] = b * PT.sirenGlow; L[LAMP.sirenC] = c * PT.sirenGlow; L[LAMP.sirenD] = (t.siren ? 0.5 + 0.5 * Math.sin(car.time * 5) : 0) * 3;
    car.sirenK = [a, b];
  }

  // Hands real lights to the few cars nearest the camera.
  frame(camera, g, dt = 1 / 30) {
    const R = this.R; if (!R.light) return;
    this.cabin(camera, g, dt);
    const want = [];
    for (const car of this.live) {
      if (!car.ready || car.lite || !car.root.visible) continue;
      const d = car.root.position.distanceTo(camera.position);
      if (d < 80 && (car.t.siren && car.X.siren || car.t.lights && (R.look?.night ?? 0) > 0.25)) want.push([d - (car.t.siren ? 50 : 0), car]);
    }
    want.sort((p, q) => p[0] - q[0]);
    const keep = new Set(want.slice(0, (R.q?.detail ?? 2) >= 2 ? PT.maxLitCars : 1).map(p => p[1]));
    for (const car of this.live) {
      if (!keep.has(car)) { this.unlight(car); continue; }
      const X = car.X, t = car.t, night = (R.look?.night ?? 0) > 0.25;
      const mode = (t.siren && X.siren ? 's' : '') + (t.lights && night ? 'h' : '');
      if (car.mode !== mode) {
        this.unlight(car); car.mode = mode;
        if (mode.includes('h')) { const [x, y, z] = X.head?.[0] || [0.6, 0.7, 2.3]; car.lights.push(R.light({ type: 'spot', parent: car.root, pos: [0, y + 0.2, z + 0.3], dir: [0, -0.12, 1], angle: 0.55, penumbra: 0.7, color: '#fff0d8', power: PT.headlightPower, range: PT.headlightRangeM, glow: 0.3, priority: 3, bake: false })); }
        if (mode.includes('s')) for (const [s, col] of [[1, '#ff2010'], [-1, '#2050ff']]) { const l = R.light({ parent: car.root, pos: [s * 0.9, X.siren + 0.3, -0.2], color: col, power: 0, range: PT.sirenRangeM, glow: 1.5, priority: 4, bake: false }); l.side = s; car.lights.push(l); }
      }
      for (const l of car.lights) if (l.side) l.set({ power: Math.max(0.01, PT.sirenPower * (car.sirenK?.[l.side > 0 ? 0 : 1] || 0)) });
    }
  }
  // A soft fill inside the cabin of an occupied car, so that riders read through the glass after dark.
  cabin(camera, g, dt) {
    const R = this.R, night = R.look?.night ?? 0, aboard = new Map();
    if (g?.actors) for (const a of g.actors.values()) { const h = a.ride?.host; if (h?.vehicle && a.visible !== false) { const e = aboard.get(h) || { front: false, rear: false }; if (a.ride.off[2] < (VEHICLES[h.model]?.seats[0][2] ?? 0) - 0.4 || a.creature === 'tiger') e.rear = true; else e.front = true; aboard.set(h, e); } }
    let best = null, bd = PT.cabinFillReachM;
    for (const car of this.live) {
      if (!car.ready || car.lite || !car.root.visible || car.t.data?.fill === 0) continue;
      const who = aboard.get(car.t) || (car.t.data?.fill ? { front: true, rear: true } : null); car.who = who;
      if (!who) continue;
      const d = car.root.position.distanceTo(camera.position); if (d < bd) { bd = d; best = car; }
    }
    for (const car of this.live) {
      // by day only a trace, to lift faces shaded by the roof
      const roofed = car.id !== 'classic' || car.topNow;
      const want = car === best ? (car.t.data?.fill ?? 1) * (night * PT.cabinFillNight + (1 - night) * (roofed ? PT.cabinFillDay : 0)) : 0;
      car.fillK = car.fillK === undefined || R.capture ? want : damp(car.fillK, want, 4, dt);
      if (car.fillK < 0.01) { if (car.fill) { for (const l of car.fill) l.remove(); car.fill = null; } continue; }
      if (!car.fill) {
        const S = VEHICLES[car.id].seats, f = S[0], r = S[S.length - 1], two = r[2] < f[2] - 0.4;
        const mk = (y, z, range) => R.light({ type: 'spot', parent: car.root, pos: [0, y, z], dir: [0, -0.25, -1], angle: 1.25, penumbra: 1, color: PT.cabinFillColor, power: 0.01, range, glow: 0, priority: 40, bake: false, keep: false });
        car.fill = [mk(f[1] + 0.85, f[2] + 0.75, 2.2)];
        if (two && (R.q?.detail ?? 2) >= 1) car.fill.push(mk(r[1] + 0.8, r[2] + 0.75, 1.8));
      }
      const who = car.who || { front: true, rear: true };
      car.fill[0].set({ power: car.fillK * (who.front || car.fill.length < 2 ? 1 : 0.4) });
      car.fill[1]?.set({ power: car.fillK * (who.rear ? 1.1 : 0.4) });
    }
  }
  unlight(car) { for (const l of car.lights) l.remove(); car.lights = []; car.mode = ''; }

  dispose(car) {
    car.gone = true; this.unlight(car); for (const l of car.fill || []) l.remove(); car.fill = null; this.live.delete(car); car.root.removeFromParent();
    if (car.stub) { car.stub.geometry.dispose(); car.stub.material.dispose(); }
    if (car.ready) { if (!car.lite) car.lamps.mat.dispose(); if (!car.paint.userData.shared) car.paint.dispose(); }
  }
}

// `doors` may be a number for all, a list per seat [fl, fr, rl, rr], or a map by name.
const SEAT = ['door_fl', 'door_fr', 'door_rl', 'door_rr'];
function doorOpen(t, name) {
  const d = t.data?.doors ?? t.doors;
  if (!d) return 0;
  if (typeof d === 'number' || typeof d === 'boolean') return +d;
  if (Array.isArray(d)) return +(d[SEAT.indexOf(name)] || 0);
  const k = name.slice(5); return +(d[name] ?? d[k] ?? d[SEAT.indexOf(name)] ?? 0);
}
