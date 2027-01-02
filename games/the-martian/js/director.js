// Staging and cameras for the scripted set pieces.
import * as THREE from './gfx/three.js';
import { model, instance, tex } from './gfx/assets.js';
import { std, patch, variant } from './gfx/shade.js';
import { LOOKS, mixLook } from './gfx/sky.js';
import { plume, glow } from './gfx/fx.js';
import { need, P, surf } from './gfx/sets.js';
import { block, painted, loadFinish } from './gfx/relief.js';
import { Batch, bevelBox } from './gfx/shapes.js';
import { Decals, loadDecals } from './gfx/decals.js';
import { rockFieldMesh, rockMesh } from './gfx/terrain.js';
import { sequence, attach, RISE, MEND } from './gfx/pose.js';
import { T } from '../core/tuning.js';
import { damp, lerp, smooth, rng, approach, makeNoise } from '../core/util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const own = (m) => { m.userData.own = true; return m; };
const orbitCam = (V, st, c, r, h, a0, spin = 0.05, fov = 45) => {
  st.camera = (cam, dt) => { const a = a0 + st.t * spin * V.opts.motion + (V.orbit.off || 0); const pos = V3(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); if (st.S.terrain) pos.y = Math.max(pos.y, st.S.ground(pos.x, pos.z) + 0.6); V.focus.copy(c); V.place(pos, c, damp(4, dt), fov * V.fovK); };
};
const fixedCam = (V, pos, at, fov = 45, k = 4) => (cam, dt) => { V.focus.copy(at); V.place(pos, at, damp(k, dt), fov * V.fovK); };
const add = (st, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); st.group.add(o); return o; };

function cable(st, n = 24, r = 0.03, col = 0xdddddd) {
  const m = own(new THREE.Mesh(new THREE.BufferGeometry(), std({ color: col, roughness: 0.7, metalness: 0, emissive: col, emissiveIntensity: 0.25 })));
  m.frustumCulled = false; st.group.add(m);
  m.userData.set = (a, b, sag = 0) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
    m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), n, r, 5);
  };
  return m;
}

export async function direct(V, st) {
  const { b, S } = st; V.orbit.off = 0;
  if (b.kind === 'field') { if (b.id === '9.recover' || b.id === '9.ramp2' || b.id === '25.gut') await fieldProps(V, st); return; }
  if (b.kind === 'drive') { if (b.crash) crashEnd(V, st); return; }
  if (b.kind === 'fly') return ({ ascend: ascend, dock, eva, orbit: orbitScene })[b.mode](V, st);
  if (S.set === 'space') return spaceScene(V, st);
  if (S.terrain) {
    const a = S.anchors[b.at] || S.anchors[S.spawn], y = S.ground(a.x, a.z);
    const fn = PROC[b.fx] || (b.kind === 'code' ? CODE[b.mode] : b.id === '1.breach' ? PROC.mend : null);
    if (fn) return fn(V, st, a, y);
    const h = (st.npc = await V.actor(st, 'watney', { suit: true }));
    h.root.position.set(a.x, y, a.z); h.root.rotation.y = Math.atan2(a.lx - a.x, a.lz - a.z); h.play(b.kind === 'build' ? 'work' : 'think', 0);
    orbitCam(V, st, V3(lerp(a.x, a.lx, 0.4), y + 1.3, lerp(a.z, a.lz, 0.4)), 6.5, 1.2, h.root.rotation.y + 2.2, 0.06);
    return;
  }
  if (PROC[b.fx]) return PROC[b.fx](V, st);
}

async function fieldProps(V, st) {
  const { ids, b } = st;
  st.onEvent = (e) => {
    if (b.id === '9.recover') {
      const pf = ids.pf, parts = pf.userData.parts;
      if (e.type === 'lift' && e.item.at === 'site2') ids.soj.visible = false;
      if (e.type === 'taskDone' && e.i === 3) for (let i = 0; i < 3; i++) parts['petal' + i].visible = false;
      if (e.type === 'lift' && e.i === 6) { pf.visible = false; }
      if (e.type === 'drop' && (e.i ?? st.sim.i) === 6) { pf.visible = true; const r = ids.rover2; pf.position.copy(r.localToWorld(V3(3.2, 0, -1))); }
    }
    if (b.id === '9.ramp2') {
      if (e.type === 'drop') ids.ramp.scale.setScalar(0.4 + 0.2 * e.n);
      if (e.type === 'taskDone' && e.i === 1) { ids.rover2.add(ids.pf2); ids.pf2.position.set(0, 2.4, -1.5); ids.pf2.rotation.set(0, 0, 0); }
      if (e.type === 'taskDone' && e.i === 2) ids.ramp.visible = false;
    }
    if (b.id === '25.gut' && e.type === 'taskDone' && e.i === 2 && st.top) { ids.mav.userData.parts.ascent.visible = false; st.top.visible = true; }
    if (b.id === '25.gut' && e.type === 'taskDone' && e.i === 3 && st.top) st.top.userData.parts.tarp.visible = true;
  };
  if (b.id === '9.ramp2') ids.ramp.scale.setScalar(0.4);
  if (b.id === '25.gut') await model('mavtop').then((M) => { st.top = instance(M, { tarp: false }); st.top.position.copy(ids.mav.position); st.top.position.y += 6.4; st.top.rotation.y = ids.mav.rotation.y; st.top.visible = false; st.group.add(st.top); });
}

function crashEnd(V, st) {
  let t = -1;
  st.onEvent = (e) => { if (e.type === 'crash') { t = 0; V.shake(1); } };
  st.update = (dt) => {
    if (t < 0) return; t += dt; const u = smooth(0, 1.6, t);
    st.car.rotateZ(u * Math.PI * 0.5); st.car.position.y += u * 1.6;
    if (st.tow) { st.tow.rotateX(u * Math.PI); st.tow.position.y += u * 3.2 + Math.sin(u * Math.PI) * 3; }
    if (t < 2 && Math.random() < 0.5) V.fx.puff(st.car.position.x, st.car.position.y, st.car.position.z, { n: 3, s: 4, sp: 6, life: 3, a: 0.5 });
  };
}

// ------------------------------------------------------------ process set pieces
async function heroAt(V, st, x, z, yaw, anim = 'idle') { const h = (st.npc = await V.actor(st, 'watney', { suit: true })); h.root.position.set(x, st.S.ground(x, z), z); h.root.rotation.y = yaw; h.play(anim, 0); return h; }

// The shaft lodged in Watney's right side, and the sand the storm heaped over him.
async function fallen(V, st, a, specs) {
  // lying across the foot of the slope, so that the open side of the gully is behind him
  const G = st.S.ground, yaw = Math.atan2(a.lx - a.x, a.lz - a.z) + 0.9, c = Math.cos(yaw), s = Math.sin(yaw);
  const h = await heroAt(V, st, a.x, a.z, yaw);
  h.mesh.material = variant(h.B.mats[0], { dust: 0.5 });
  const local = (x, z) => [(x - a.x) * c - (z - a.z) * s, (x - a.x) * s + (z - a.z) * c];
  const world = (x, y, z) => h.root.localToWorld(V3(x, y, z));
  const e = 1, n = V3(G(a.x - e, a.z) - G(a.x + e, a.z), 2 * e, G(a.x, a.z - e) - G(a.x, a.z + e)).normalize();
  h.root.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), n)); h.root.updateMatrixWorld(true);
  const pose = sequence(h, specs);
  const ant = new THREE.Group(), B = new Batch(), rod = painted(0x8a8580, 0.45, 0.5), dark = painted(0x2a2624, 0.6, 0.3);
  const seg = (m, r, l, z, r2 = r) => B.add(new THREE.CylinderGeometry(r2, r, l, 8).rotateX(Math.PI / 2), m, 0, 0, z + l / 2);
  seg(rod, 0.014, 0.62, -0.05, 0.011); seg(dark, 0.022, 0.06, 0.3); seg(dark, 0.02, 0.04, 0.5);
  B.add(new THREE.CylinderGeometry(0.006, 0.011, 0.3, 6).translate(0, 0.15, 0), rod, 0, 0, 0.57, 0, Math.PI / 2 - 0.5);
  B.box(dark, 0.16, 0.012, 0.012, 0, 0, 0.45, 0.3, 0.003);
  B.build(ant);
  pose(1); attach(h, 'Spine', ant, [-0.15, 0.64, -0.04], [-0.85, 0.3, 0.1]);
  const N = makeNoise(6);
  const heap = (x, z, cx, cz, rx, rz, k) => { const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; return d < 1 ? k * (1 - d) ** 1.5 : 0; };
  const shape = (u) => (wx, wz) => {
    const [x, z] = local(wx, wz), w = N(wx * 1.3, wz * 1.3) * 0.12, left = 1 - smooth(0.1, 0.9, u);
    const over = Math.max(heap(x + w, z + w, 0.05, -0.85, 0.95, 0.85, 0.42), heap(x + w, z, 0.42, -0.15, 0.5, 0.8, 0.3), heap(x, z + w, -0.35, -0.45, 0.5, 0.6, 0.26));
    const ring = Math.max(heap(x + w, z + w, 0.1, -1.25, 1.1, 0.6, 0.2), heap(x + w, z, 0.75, -0.4, 0.45, 0.8, 0.16), heap(x, z + w, -0.7, -0.7, 0.45, 0.6, 0.14));
    const bed = heap(x + w, z + w, 0, -0.4, 1.5, 1.7, 0.08);
    return Math.max(over * left, ring * (0.6 + 0.4 * u), bed) * (1 + w * 2) - 0.06;
  };
  const drift = V.ground.drift(a.x, a.z, 4.4, shape(0)); st.group.add(drift);
  const D = new Decals();
  for (let i = 2; i < 9; i++) D.add('scuffs', lerp(a.x, a.lx, i * 0.06), 0.05, lerp(a.z, a.lz, i * 0.06), 1.8, 1.8, { pitch: -Math.PI / 2, ground: G, seg: 2, yaw: i * 1.7, a: 0.5 });
  D.build(st.group);
  const R = rng(21);
  for (let i = 0; i < 6; i++) { const t = 0.6 + R() * 3.2, r = 1.9 + R() * 3, p = world(Math.sin(t) * r, 0, Math.cos(t) * r), k = rockMesh(i, 0.12 + R() * 0.25); k.position.set(p.x, G(p.x, p.z) - 0.03, p.z); k.rotation.y = t; st.group.add(k); }
  if (h.blob) h.blob.scale.set(1.8, 1, 2.6);
  return { h, pose, ant, drift, shape, world, yaw };
}

const PROC = {
  async wake(V, st, a) {
    const { h, pose, drift, shape, world, yaw } = await fallen(V, st, a, RISE);
    let u = 0, laid = 0, jolt = 0;
    h.extra = (A) => { const K = pose(u), br = Math.sin(st.t * (2.2 + u * 2)); A.twist('Spine1', K.side, br * 0.025 - jolt * 0.12); A.twist('Head', K.up, Math.sin(st.t * 0.9) * 0.12 * u); };
    st.dof = T.dofStaged;
    st.update = (dt) => {
      u = st.u = approach(u, st.sim.progress, dt * T.risePerS); jolt *= Math.exp(-5 * dt);
      if (Math.abs(u - laid) > 0.01) { laid = u; drift.userData.shape(shape(u)); }
      const F = V.R.fx, m = V.opts.motion, wakeUp = smooth(0, 2.5, st.t);
      F.blur = (0.16 * (1 - smooth(0, 0.5, u)) * (0.5 + 0.5 * Math.sin(st.t * 1.7)) + 0.3 * (1 - wakeUp)) * m;
      F.vig = lerp(0.7, 0.4, u); F.sat = lerp(0.8, 1, u);
      st.hurtV = (1 - u) * (0.18 + 0.1 * Math.sin(st.t * 5.2)) * V.opts.flash;
    };
    st.onEvent = (e) => { if (e.type === 'hit') { jolt = 1; const p = world(0, 0.3, -0.6); V.fx.puff(p.x, p.y, p.z, { n: 8, s: 0.7, sp: 1.4, a: 0.35, life: 2 }); V.shake(0.15); } };
    V.shadowSize = 12;
    const at = V3(), pos = V3();
    st.camera = (cam, dt) => {
      const k = smooth(0, 1, u), ang = yaw - 0.95 + k * 0.35 + Math.sin(st.t * 0.12) * 0.12 * V.opts.motion + (V.orbit.off || 0), r = lerp(3.3, 3.6, k);
      at.copy(world(0, lerp(0.3, 0.8, k), lerp(-0.05, 0, k)));
      pos.set(at.x + Math.sin(ang) * r, 0, at.z + Math.cos(ang) * r); pos.y = Math.max(st.S.ground(pos.x, pos.z) + 0.5, at.y + lerp(0.95, 0.5, k));
      V.focus.copy(at); V.place(pos, at, damp(4, dt), 42 * V.fovK);
    };
  },
  async mend(V, st, a) {
    const { h, pose, ant, drift, shape, world, yaw } = await fallen(V, st, a, MEND);
    drift.userData.shape(shape(1));
    let u = st.sim.i > 0 ? 1 : 0, pulled = false;
    const drop = () => {
      if (pulled) return; pulled = true; st.group.attach(ant);
      const p = world(-0.9, 0, 0.7); ant.position.set(p.x, st.S.ground(p.x, p.z) + 0.03, p.z); ant.rotation.set(0, yaw + 1.1, Math.PI / 2);
    };
    if (st.sim.i >= 3) drop();
    h.extra = (A) => { const K = pose(u); A.twist('Spine1', K.side, Math.sin(st.t * 3.4) * 0.03); A.twist('Spine2', K.up, Math.sin(st.t * 2.1) * 0.06 * u); };
    st.onEvent = (e) => {
      if (e.type !== 'placed') return;
      if (e.n === 3) { const p = world(-0.2, 0.65, 0.05); drop(); V.shake(0.4); V.hurt = 0.7 * V.opts.flash; for (let i = 0; i < 16; i++) V.fx.smoke.spawn({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 1.5, vy: Math.random(), vz: (Math.random() - 0.5) * 1.5, life: 0.8, s0: 0.05, s1: 0.5, r: 0.9, g: 0.9, b: 0.95, a: 0.35, drag: 3 }); }
    };
    st.update = (dt) => { u = approach(u, st.sim.i > 0 ? 1 : 0, dt * 1.2); };
    V.shadowSize = 12; st.dof = T.dofStaged;
    orbitCam(V, st, world(0, 0.8, 0), 3.2, 0.35, yaw - 0.75, 0.03, 42);
  },
  flame(V, st) {
    const r = st.ids.rig; if (!r) return; const p = r.localToWorld(V3(0, 1.0, 0));
    const a = st.actors[0]; if (a) { a.root.position.copy(r.localToWorld(V3(0.9, 0, 0.9))); a.root.lookAt(p.x, 0, p.z); a.play('table', 0); }
    V.fill.color.set(0xff9040); V.fill.position.copy(p).y += 0.4;
    st.update = () => { const s = st.sim, k = s.over ? 0.2 : s.val; V.fx.flame(p.x, p.y, p.z, 0.05 + k * 0.1, s.heat > 0.75 ? [3, 0.8, 0.2] : [0.8, 1.1, 2.6]); V.fill.intensity = 2 + k * 6 + Math.random(); };
    const c = r.localToWorld(V3(-1.5, 1.8, 2.2)); st.camera = fixedCam(V, c, p.clone().add(V3(0, -0.25, 0)), 50);
  },
  purge(V, st) {
    const a = st.actors[0], t = st.ids.lab; if (!a || !t) return;
    a.root.position.copy(t.position).y = 0.93; a.play('crouch', 0); const p = t.position.clone().add(V3(0, 1.9, 0));
    V.fill.color.set(0x80a0ff); V.fill.position.copy(p);
    st.onEvent = (e) => { if (e.type === 'hit') { for (let i = 0; i < 14; i++) V.fx.fire.spawn({ x: p.x - 0.6, y: p.y - 0.2, z: p.z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 2, life: 0.4, s0: 0.15, s1: 0.4, r: 1.2, g: 1.5, b: 4, drag: 3, fin: 0.02 }); V.fill.intensity = 12; V.flashUp(0.12, 0x8090ff); } if (e.type === 'done') { V.flashUp(1); V.shake(1); V.fx.burst(p.x, p.y, p.z, 0.6); } };
    st.update = (dt) => { V.fill.intensity *= Math.exp(-8 * dt); };
    st.camera = fixedCam(V, V3(-1.5, 1.8, 1.8), V3(t.position.x, 1.5, t.position.z), 50);
  },
  tilt(V, st) {
    V.setOutdoor('stormlite', { ...LOOKS.storm, fog: 0.008, sunI: 1.2, amb: 1.6 }, 40);
    const m = st.ids.mav, top = m.userData.parts.ascent, c = m.position.clone();
    const l = new THREE.PointLight(0xffc090, 400, 80, 1.5); add(st, l, c.x - 12, c.y + 14, c.z - 12);
    st.update = () => { const s = st.sim, tilt = 0.2 + (s.val - 0.5) * 0.25; m.rotation.z = tilt; if (s.on) { const p = top.localToWorld(V3(-1.5, 17.6, 0)); V.fx.jet(p.x, p.y, p.z, -1, 0, 0, 0.4); } st.rumble = 0.1; };
    st.shakeK = 2;
    orbitCam(V, st, c.clone().add(V3(0, 11, 0)), 42, -4, m.rotation.y + 0.5, 0.03, 50);
  },
  async breach(V, st) {
    const hab = st.ids.hab, lock = hab.userData.parts.lock1, box = add(st, instance(await model('lockbox')), 0, 1.3, 7.4); lock.visible = false;
    let t = 0;
    st.update = (dt) => {
      t += dt; const u = Math.min(1, t / 3.5); box.position.set(u * 4, 1.3 + Math.abs(Math.sin(u * 9)) * 3 * (1 - u), 7.4 + u * 38); box.rotation.x = u * 12.5;
      if (t < 1.2 && Math.random() < 0.6) V.fx.jet(0, 1.5, 6.5, 0, 0.1, 1, 0.8, [V.dustCol.r, V.dustCol.g, V.dustCol.b]);
      hab.scale.y = lerp(1, 0.45, smooth(0.5, 5, t)); st.rumble = t < 3.5 ? 0.3 : 0;
    };
    V.shake(1); V.flashUp(0.5);
    st.camera = (cam, dt) => { const at = box.position.clone(); V.focus.copy(at); V.place(V3(at.x + 12, 5, at.z + 6), at, damp(5, dt), 55 * V.fovK); };
  },
  roll(V, st) {
    const box = st.ids.lockbox; if (!box) return; const A = st.S.anchors.locksite, B = st.S.anchors.locknear; let u = 0;
    st.update = (dt) => { u = lerp(u, st.sim.progress, damp(5, dt)); const x = lerp(A.x, B.x, u * 0.8), z = lerp(A.z, B.z, u * 0.8); const q = u * 10, f = q % 1, k = Math.floor(q) + smooth(0, 1, f); box.rotation.set(0, Math.PI / 2, 0); box.rotateZ(k * Math.PI / 2); box.position.set(x, st.S.ground(x, z) + 1.15 + Math.sin(f * Math.PI) * 0.3, z); };
    st.onEvent = (e) => { if (e.type === 'hit') { V.shake(0.35); V.fx.puff(box.position.x, box.position.y - 1, box.position.z, { n: 8, s: 1.5, sp: 3 }); } };
    st.camera = (cam, dt) => { const at = box.position.clone(); V.focus.copy(at); V.place(at.clone().add(V3(7, 2.2, 5)), at, damp(4, dt), 50 * V.fovK); };
  },
  async drill(V, st, a) {
    await need(['tools']);
    const h = await heroAt(V, st, a.x, a.z, Math.atan2(a.lx - a.x, a.lz - a.z), 'work');
    const d = P('drill'); d.position.set(0, 1.5, 0.6); d.rotation.x = -Math.PI / 2; h.root.add(d);
    const tip = () => d.localToWorld(V3(0, -0.6, 0));
    st.update = () => { const s = st.sim; h.rate = s.on ? 2 : 0.3; d.position.x = s.on ? (Math.random() - 0.5) * 0.02 : 0; if (s.on && Math.random() < 0.4) { const p = tip(); V.fx.sparks(p.x, p.y, p.z, 3); } if (s.heat > 0.7 && Math.random() < 0.2) { const p = tip(); V.fx.puff(p.x, p.y, p.z, { n: 1, s: 0.3, vy: 1 }); } };
    orbitCam(V, st, h.root.position.clone().add(V3(0, 1.4, 0)), 4.5, 0.6, h.root.rotation.y + 2.0, 0.05);
  },
  async inflate(V, st, a) {
    const t = st.ids.bedroom; await heroAt(V, st, a.x, a.z, Math.atan2(t.position.x - a.x, t.position.z - a.z), 'idle');
    st.update = (dt) => { const s = st.sim; st.u = lerp(st.u || 0, 0.25 + s.progress * 0.75, damp(3, dt)); const w = 1 + (s.val - 0.5) * 0.08; t.scale.set(1.15 * w, 1.15 * st.u * w, 1.15 * w); };
    orbitCam(V, st, t.position.clone().add(V3(0, 1.2, 0)), 9, 2, 0.8, 0.06);
  },
  tow(V, st) {
    const tr = st.ids.trailer, r = st.ids.rover2, c = cable(st, 12, 0.04, 0x222222); const base = tr.position.clone();
    r.position.set(base.x - 16, st.S.ground(base.x - 16, base.z), base.z); r.rotation.y = -Math.PI / 2;
    st.update = (dt) => { st.u = lerp(st.u || 0, st.sim.progress, damp(3, dt)); const ang = Math.PI * (1 - st.u); tr.rotation.set(0, 0, 0); tr.rotation.z = -ang; tr.position.set(base.x - Math.cos(ang) * 1.6 - 1.6 * st.u, st.S.ground(base.x, base.z) + 1.7 - Math.cos(ang) * 1.7, base.z); tr.updateMatrixWorld(); r.updateMatrixWorld(); c.userData.set(r.localToWorld(V3(0, 0.7, -3)), tr.localToWorld(V3(1.4, 0.6, 0)), (1 - st.sim.val) * 1.5); if (st.sim.on && Math.random() < 0.2) V.fx.puff(r.position.x + 2, r.position.y, r.position.z, { n: 1, s: 1.5 }); };
    orbitCam(V, st, V3(base.x - 6, base.y - 1.5, base.z), 20, 5, 0.3, 0.04);
  },
};

const STONE = new THREE.Vector3(0.5, 0.6, 0.5);
const CODE = {
  async hex(V, st) {
    const L = st.ids.lander; if (!L) return; const cam = L.userData.parts.cam;
    await heroAt(V, st, ...(() => { const p = L.localToWorld(V3(2.6, 0, 1.5)); return [p.x, p.z]; })(), L.rotation.y - 1.9, 'idle');
    let want = 0;
    st.update = (dt) => { const w = st.sim.want; if (w) want = ((-80 + parseInt(w, 16) * 10.6) * Math.PI) / 180; cam.rotation.y = lerp(cam.rotation.y, want, damp(6, dt)); };
    st.camera = fixedCam(V, L.localToWorld(V3(0, 5.5, -4.5)), L.localToWorld(V3(0, 0.6, 2.5)), 60);
  },
  async morse(V, st, a, y) {
    const s = st.sim, stones = rockFieldMesh(2, 400); stones.count = 0; stones.frustumCulled = false; st.group.add(stones);
    const h = await heroAt(V, st, a.x, a.z, 0, 'crouch');
    const m4 = new THREE.Matrix4(), R = rng(3), jit = Array.from({ length: 400 }, () => R());
    const layout = () => {
      let n = 0, x = 0, row = 0, last = [0, 0];
      const put = (px, pz) => { if (n >= 400) return; const wx = a.x + 5 - px, wz = a.z + 2 + pz; m4.makeRotationY(jit[n] * 6).scale(STONE).setPosition(wx, st.S.ground(wx, wz) - 0.02, wz); stones.setMatrixAt(n++, m4); last = [wx, wz]; };
      s.groups.forEach((g, i) => {
        if (!g.seq) { row++; x = 0; return; }
        const k = s.waiting || s.done || i < s.g ? g.seq.length : i === s.g ? s.k : 0;
        for (let j = 0; j < k; j++) { const len = g.seq[j] === '-' ? 3 : 1; for (let q = 0; q < len; q++) put(x + q * 0.3, row * 1.6); x += len * 0.3 + 0.3; }
        x += 0.6;
      });
      stones.count = n; stones.instanceMatrix.needsUpdate = true; return last;
    };
    let tgt = V3(a.x + 4, y, a.z + 2);
    st.onEvent = (e) => { if (e.type === 'key' || e.type === 'decoded' || e.type === 'message') { const [x, z] = layout(); if (stones.count) tgt.set(x - 0.5, st.S.ground(x - 0.5, z + 0.9), z + 0.9); } };
    layout(); tgt.z += 0.9; h.root.position.copy(tgt); h.root.rotation.y = Math.PI;
    st.update = (dt) => { h.root.position.lerp(tgt, damp(4, dt)); };
    st.camera = fixedCam(V, V3(a.x + 1, y + 8, a.z - 3), V3(a.x + 1, y, a.z + 2.8), 50);
  },
};

// ------------------------------------------------------------ ascent
async function pad(V, st) {
  const cold = st.S.look === 'cold';
  V.setOutdoor(cold ? 'cold' : 'earth', undefined, 90);
  const [macro, sand, sandN] = await Promise.all([tex('t/macro.webp', { srgb: false, repeat: true }), tex('t/sand.webp', { repeat: true }), tex('t/sand_n.webp', { srgb: false, repeat: true }), loadFinish()]);
  const gm = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: cold ? 'padground' : 'padsea', uniforms: { tM: { value: macro }, tS: { value: sand }, tSn: { value: sandN }, uA: { value: new THREE.Color(...(cold ? [0.30, 0.22, 0.14] : [0.10, 0.13, 0.05])) }, uB: { value: new THREE.Color(...(cold ? [0.20, 0.15, 0.10] : [0.20, 0.18, 0.10])) } },
    pars: 'uniform sampler2D tM, tS, tSn; uniform vec3 uA, uB;',
    frag: (f) => f.replace('#include <map_fragment>', `vec3 m = texture2D(tM, vWP.xz * 0.0007).rgb, m2 = texture2D(tM, vWP.xz * 0.006).rgb; float d = dot(texture2D(tS, vWP.xz * 0.05).rgb, vec3(0.33)) * 5.0; vec3 c = mix(uA, uB, smoothstep(0.3, 0.7, m.g * 0.6 + m2.b * 0.4)) * (0.6 + 0.8 * m2.r) * d;
      float r = length(vWP.xz), padm = max(1.0 - smoothstep(90.0, 110.0, r), (1.0 - smoothstep(13.0, 16.0, abs(vWP.x))) * step(0.0, vWP.z) * (1.0 - smoothstep(850.0, 900.0, vWP.z)));
      vec2 sl = abs(fract(vWP.xz / 12.0) - 0.5); float joint = smoothstep(0.47, 0.5, max(sl.x, sl.y));
      vec3 slab = vec3(0.25) * (0.7 + 0.5 * m2.r) * (1.0 - joint * 0.4) * mix(0.35, 1.0, smoothstep(10.0, 45.0, r + m2.g * 15.0));
      diffuseColor.rgb = mix(c, slab, padm); vec2 pn = (texture2D(tSn, vWP.xz * 0.05).xy * 2.0 - 1.0) * (1.0 - padm * 0.7); float wet = 0.0;
      ${cold ? '' : `float shore = vWP.z + 650.0 + 180.0 * sin(vWP.x * 0.0021) + (m.g - 0.5) * 500.0 + (m2.g - 0.5) * 25.0;
      wet = 1.0 - smoothstep(-4.0, 4.0, shore);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.26) * (0.8 + 0.3 * m2.r), 1.0 - smoothstep(20.0, 70.0, shore));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.16, 0.17), vec3(0.012, 0.04, 0.08), smoothstep(0.0, 500.0, -shore)), wet);
      pn = mix(pn, (texture2D(tSn, vWP.xz * 0.004 + uTime * 0.004).xy * 2.0 - 1.0) * 0.25, wet);`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1.0, 0.18, wet);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(tmToView(normalize(vec3(pn.x, 1.0, pn.y))));') });
  const g = own(new THREE.Mesh(new THREE.CircleGeometry(6000, 48).rotateX(-Math.PI / 2), gm));
  g.receiveShadow = true; st.group.add(g);
  const clad = await surf('hull', { scale: 8, color: 0xd8d8d8, shape: 'box', depth: 0 });
  const steel = painted(0x8a8c90, 0.5, 0.6, { scale: 0.1 }), white = painted(0xdddddd, 0.5, 0, { scale: 0.1 }), red = painted(0x9a3020, 0.5, 0.2, { scale: 0.1 }), B = new Batch();
  for (const [x, z] of [[-120, 60], [130, 80], [0, 160]]) { // lightning masts
    B.add(new THREE.CylinderGeometry(0.8, 1.8, 100, 10), white, x, 50, z); B.add(new THREE.CylinderGeometry(0.15, 0.6, 25, 6), steel, x, 112, z);
    for (let y = 20; y < 100; y += 20) B.add(new THREE.CylinderGeometry(2.2, 2.2, 0.6, 10), red, x, y, z);
  }
  B.add(new THREE.SphereGeometry(14, 32, 20), white, -160, 18, -60);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.add(new THREE.CylinderGeometry(0.7, 0.7, 16, 8), steel, -160 + Math.cos(a) * 11, 8, -60 + Math.sin(a) * 11); }
  B.add(new THREE.CylinderGeometry(16, 16, 30, 32), white, 190, 15, -90); B.add(new THREE.SphereGeometry(16, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1), white, 190, 30, -90);
  for (let i = 0; i < 3; i++) B.add(new THREE.CylinderGeometry(1, 1, 120, 8).rotateZ(Math.PI / 2), steel, 110, 2 + i * 0.1, -60 + i * 3);
  const vab = add(st, own(new THREE.Mesh(block(160, 160, 120), clad)), -700, 80, 900); vab.receiveShadow = true;
  B.box(steel, 60, 50, 200, -600, 25, 900, 0, 1); B.box(red, 30, 120, 2, -700, 70, 839.5, 0, 0.5);
  const R = rng(11);
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = 260 + R() * 500, w = 15 + R() * 40, h = 6 + R() * 18; if (Math.cos(a) < -0.5 && !cold) continue; B.box(i % 3 ? white : steel, w, h, w * (0.6 + R()), Math.sin(a) * r, h / 2, Math.cos(a) * r, a, 0.6); }
  for (let i = 0; i < 6; i++) { const a = 1.3 + i * 0.85; B.add(new THREE.CylinderGeometry(0.3, 0.5, 24, 6), steel, Math.sin(a) * 95, 12, Math.cos(a) * 95); B.box(steel, 5, 2.5, 1, Math.sin(a) * 95, 25, Math.cos(a) * 95, a, 0.2); }
  for (const m of B.build(st.group)) own(m);
  const b = add(st, instance(await model('booster')));
  return { ship: b.userData.parts.rocket, base: b, scale: 2.6, len: 60 };
}

async function ascend(V, st) {
  const { b, sim: s } = st; let ship, scale = 1, len = 21, earth = b.set === 'pad';
  if (earth) ({ ship, scale, len } = await pad(V, st));
  else {
    const m = st.ids.mav;
    if (b.heavy || b.sim) { m.userData.parts.ascent.visible = false; if (st.ids.mavtop) st.ids.mavtop.visible = false; ship = add(st, instance(await model('mavtop'))); ship.position.copy(m.position); ship.position.y += 6.4; ship.rotation.y = m.rotation.y; }
    else ship = m.userData.parts.ascent;
  }
  const holder = new THREE.Group(); st.group.add(holder); st.group.updateMatrixWorld(true);
  ship.getWorldPosition(holder.position); holder.attach(ship);
  const start = holder.position.clone(), yaw0 = earth ? 0.6 : st.ids.mav.rotation.y + 0.7;
  const fl = plume(earth ? 3.2 : 1.8, 18 * scale, earth ? [1, 0.55, 0.2] : [0.5, 0.6, 1], [1, 0.95, 0.9]); fl.position.y = earth ? 1 : -1; fl.visible = false; holder.add(fl);
  const gl = glow(earth ? 0xffa050 : 0xa0b8ff, 14 * scale, 1.2); gl.position.y = -4; gl.visible = false; holder.add(gl);
  V.fill.color.set(earth ? 0xffa050 : 0xb0c0ff); V.fill.distance = 200 * scale; V.fill.decay = 1.2;
  if (V.lookName === 'storm') { V.setOutdoor('stormlite', { ...LOOKS.storm, fog: 0.008, sunI: 1.2, amb: 1.6 }, 50); V.fx.setDust(1.2, V.dustCol); }
  const L0 = { ...V.look }; let alt = 0, vel = 0, gone = false;
  const smokeC = earth ? new THREE.Color(0.9, 0.88, 0.85) : V.dustCol.clone().multiplyScalar(1.2);
  if (b.sim) { V.R.fx.sat = 0.3; V.R.fx.gain.set(0.8, 1.05, 1.2); }
  st.shakeK = 2 * scale;
  st.onEvent = (e) => {
    if (e.type === 'liftoff') { fl.visible = gl.visible = true; V.shake(0.6); }
    if (e.type === 'stage') { V.shake(0.4); if (ship.userData.parts?.tarp && b.heavy) { ship.userData.parts.tarp.visible = false; V.fx.puff(holder.position.x, holder.position.y + 15, holder.position.z, { n: 10, s: 3, sp: 8 }); } }
    if (e.type === 'breakup') { gone = true; holder.visible = false; V.fill.intensity = 0; for (let i = 0; i < 4; i++) V.fx.burst(holder.position.x, holder.position.y + i * 15, holder.position.z, 8); V.flashUp(0.8, 0xffc080); V.shake(1); }
    if (e.type === 'anomaly') V.shake(0.6);
  };
  st.update = (dt) => {
    if (s.countdown > 0 || gone) return;
    if (s.failed) { fl.visible = gl.visible = false; V.fill.intensity = 0; st.rumble = 0; holder.rotation.z += dt; return; }
    vel += dt * (b.heavy ? 5 : 7) * scale; alt += vel * dt;
    holder.position.set(start.x + s.x * 6 * scale + alt * 0.12 * smooth(0.2, 1, s.progress), start.y + alt, start.z + s.y * 6 * scale);
    holder.rotation.set(s.y * 0.25, 0, -s.x * 0.25 - 0.25 * smooth(0.2, 1, s.progress));
    fl.material.uniforms.uK.value = 0.9 + Math.random() * 0.2; fl.scale.set(1 + s.progress, 1 + s.progress * 0.5, 1 + s.progress);
    V.fill.position.copy(holder.position).y -= 6; V.fill.intensity = 3000 * scale;
    st.rumble = 0.25 * (1 - s.progress * 0.6) + (s.inBand === false ? 0.3 : 0);
    if (alt < 250 * scale) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28; V.fx.smoke.spawn({ x: start.x, y: start.y - 4, z: start.z, vx: Math.cos(a) * 25 * scale, vy: 3 * scale, vz: Math.sin(a) * 25 * scale, life: 5, s0: 5 * scale, s1: 18 * scale, r: smokeC.r, g: smokeC.g, b: smokeC.b, a: 0.6, drag: 0.8 }); }
    if (Math.random() < 0.7 * V.q.fx) V.fx.smoke.spawn({ x: holder.position.x, y: holder.position.y - 20 * scale, z: holder.position.z, vx: 1, vy: -5, vz: 1, life: 4, s0: 3 * scale, s1: 12 * scale, r: smokeC.r, g: smokeC.g, b: smokeC.b, a: earth ? 0.5 : 0.2, drag: 0.5 });
    const k = smooth(0.35, 1, s.progress);
    if (k > 0) { const L = mixLook(L0, { ...LOOKS.night, sun: L0.sun, sunCol: L0.sunCol, sunI: L0.sunI, exp: L0.exp, fog: 0.0002 }, k); L.base = L0.base; V.sky.setLook(L); V.sky.mars.uniforms.uDisc.value = 1; }
  };
  st.camera = (cam, dt) => {
    const at = holder.position.clone().add(V3(0, len * 0.45, 0)); V.focus.copy(at);
    const u = smooth(0, 0.3, s.progress), a = yaw0 + st.t * 0.04, r = lerp(70, 48, u) * scale;
    const pos = V3(at.x + Math.sin(a) * r, Math.max(start.y + 2 * scale, at.y + lerp(-8, 6, u) * scale), at.z + Math.cos(a) * r);
    V.place(pos, at, damp(s.countdown > 0 ? 3 : 12, dt), 50 * V.fovK);
  };
}

// ------------------------------------------------------------ space
async function hermes(V, st) {
  const h = add(st, instance(await model('hermes')));
  const ion = plume(6, 60, [0.2, 0.4, 1], [0.5, 0.7, 1]); ion.rotation.x = Math.PI / 2; ion.position.z = -58; ion.material.uniforms.uK.value = 0.25; h.add(ion);
  return h;
}
async function mavInSpace(st, pos) {
  const m = add(st, instance(await model('mavtop'), { tarp: false }), pos.x, pos.y, pos.z); m.children.forEach((c) => (c.position.y -= 10)); return m;
}
const spin = (h, dt, r = 0.05) => { h.userData.parts.ring.rotation.z += dt * r; };

async function dock(V, st) {
  await V.setSpace('earth', { center: [900, -2300, 2600], radius: 2600, sun: [-0.7, 0.6, -0.5], size: 60 });
  const h = await hermes(V, st), s = st.sim;
  // turn the dorsal port to face the approaching probe
  h.rotateOnWorldAxis(V3(1, 0, 0), -Math.PI / 2); h.position.set(0, 0, 7.6); // port faces -Z
  const pr = add(st, instance(await model('probe')));
  const mark = own(new THREE.Mesh(new THREE.RingGeometry(1.7, 1.9, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2, 1), side: THREE.DoubleSide, transparent: true, opacity: 0.8 }))); add(st, mark, 0, 0, -0.3);
  st.onEvent = (e) => { if (e.type === 'docked') { V.shake(0.3); V.fx.jet(0, 0, 0, 0, 1, 0, 0.3); } };
  st.update = () => {
    pr.position.set(-s.x, s.y, -s.z - 4.8); pr.rotation.set(-s.vy * 0.1, -s.vx * 0.1, 0);
    const t = s.thrust || [0, 0, 0]; if (!s.over && Math.hypot(...t) > 0.3 && Math.random() < 0.5) V.fx.smoke.spawn({ x: pr.position.x + t[0] * 2, y: pr.position.y - t[1] * 2, z: pr.position.z - t[2] * 3, vx: t[0] * 5, vy: -t[1] * 5, vz: -t[2] * 5, life: 0.5, s0: 0.2, s1: 1, r: 0.9, g: 0.9, b: 1, a: 0.4 });
    mark.material.color.setRGB(...(s.off < s.tol && s.vz < s.maxClose ? [0.3, 2, 0.6] : [2, 0.8, 0.2])); mark.visible = !s.done;
  };
  st.camera = (cam, dt) => { const p = pr.position; V.focus.set(0, 0, 0); V.place(V3(p.x * 0.8 - 5, p.y * 0.8 + 5, p.z - 16), V3(p.x * 0.3, p.y * 0.3, 0), damp(6, dt), 55 * V.fovK); };
}

function floatPose(a, k = 1) {
  a.extra = (A) => { const w = Math.sin(V_t(A) * 1.3) * 0.1; A.aim('L UpperArm', 'L Forearm', V3(0.7, -0.5 + w, 0.4), k); A.aim('R UpperArm', 'R Forearm', V3(-0.7, -0.5 - w, 0.4), k); A.aim('L Thigh', 'L Calf', V3(0.15, -1, 0.35), k); A.aim('L Calf', 'L Foot', V3(0.05, -1, -0.3), k); A.aim('R Thigh', 'R Calf', V3(-0.15, -1, 0.1), k); };
}
const V_t = (a) => a.cur.t;

async function eva(V, st) {
  await V.setSpace('mars', { center: [0, -2500, 1200], radius: 2200, sun: [0.7, 0.8, -0.3], size: 40 });
  const s = st.sim, h = await hermes(V, st), beck = await V.actor(st, 'beck', { suit: true }); floatPose(beck);
  const map = (p) => V3(-p.x, p.y, p.z); // sim +x is screen right when looking down +z
  if (s.crawl) {
    // crawl along the top of the forward hull, from the nose aft
    // a stretch of hull plating with the rest of the ship ahead
    h.rotation.y = Math.PI; h.position.set(0, -9, 26 + 34);
    const [hullM, podM, foilM] = await Promise.all([surf('hull', { color: 0xe0e0e0, shape: 'cyl', cyl: [0, -9, 9, 0], depth: 1.6 }), surf('hull', { color: 0xc8c8c8, shape: 'box', scale: 0.5, depth: 1.5 }), surf('foil', { shape: 'box', scale: 1.5 })]);
    await Promise.all([loadFinish(), loadDecals()]);
    const dark = painted(0x55585e, 0.5, 0.6), B = new Batch(), D = new Decals();
    // the shell sits just outside the traced cylinder
    const hull = add(st, own(new THREE.Mesh(new THREE.CylinderGeometry(9.03, 9.03, 44, 96, 1, true).rotateX(Math.PI / 2), hullM)), 0, -9, 8); hull.receiveShadow = true;
    const R = rng(8), on = (ang, r, z) => [Math.sin(ang) * r, -9 + Math.cos(ang) * r, z];
    for (let z = -12; z < 30; z += 6) B.add(new THREE.TorusGeometry(9.02, 0.12, 8, 96), dark, 0, -9, z);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, ang = side * (0.6 + R() * 0.5), w = 0.8 + R() * 1.6, h = 0.5 + R() * 0.6, d = 1 + R() * 2.5, z = -10 + R() * 38;
      const m = add(st, own(new THREE.Mesh(block(w, h, d, i), i % 3 ? podM : foilM)), ...on(ang, 9.1, z)); m.rotation.z = -ang; m.castShadow = m.receiveShadow = true;
      if (i % 4 === 0) B.add(new THREE.CylinderGeometry(0.02, 0.04, 1.6, 6), dark, ...on(ang, 9.1 + h / 2 + 0.7, z), 0, 0, -ang); // whip antenna
      if (i % 5 === 1) B.add(new THREE.CylinderGeometry(0.25, 0.25, d * 0.8, 14).rotateX(Math.PI / 2), dark, ...on(ang + side * 0.16, 9.2, z));
    }
    for (const x of [-4.6, 4.6]) B.add(new THREE.CylinderGeometry(0.08, 0.08, 44, 10).rotateX(Math.PI / 2), dark, x, -0.9, 8);
    for (const a of [-0.42, 0.42]) for (let k = 0; k < 3; k++) B.add(new THREE.CylinderGeometry(0.035, 0.035, 44, 6).rotateX(Math.PI / 2), dark, ...on(a + k * 0.012 * Math.sign(a), 9.03, 8));
    for (let i = 0; i < 10; i++) { const a = (i % 2 ? 1 : -1) * (0.33 + R() * 0.05), z = -6 + i * 3.4; D.add(['n03', 'warn', 'caution', 'ares', 'scorch'][i % 5], ...on(a, 9.01, z), 1.1, 1.1, { pitch: -Math.PI / 2, tilt: -a, a: 0.85 }); }
    for (const m of B.build(st.group)) own(m);
    own(D.build(st.group));
    const hullY = (x) => Math.sqrt(81 - x * x) - 9;
    const holdM = std({ color: 0x332200, emissive: new THREE.Color(2.5, 1.6, 0.2), roughness: 0.4 });
    const holds = s.holds.map((g) => { const m = own(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 24), holdM)); m.rotation.x = Math.PI / 2; return add(st, m, -g.x, hullY(-g.x) + 0.1, g.z); });
    beck.extra = (A) => { const w = Math.sin(A.cur.t * 5) * 0.4; A.aim('L UpperArm', 'L Forearm', V3(0.3, 0.6 + w, 0.6), 1); A.aim('R UpperArm', 'R Forearm', V3(-0.3, 0.6 - w, 0.6), 1); };
    beck.inner.rotation.x = 1.3; beck.inner.position.set(0, 0.5, -0.9);
    st.update = () => { beck.root.position.set(-s.p.x, hullY(-s.p.x), s.p.z); holds.forEach((m, i) => { m.visible = i >= s.i; m.scale.setScalar(i === s.i ? 1.3 + Math.sin(st.t * 6) * 0.2 : 0.7); }); };
    st.camera = (cam, dt) => { const p = beck.root.position; V.focus.copy(p); V.place(V3(p.x * 0.7 + 1.5, 2.6, p.z - 5.5), V3(p.x, 0.3, p.z + 4), damp(6, dt), 55 * V.fovK); };
    return;
  }
  // airlock 2 faces the way out, so the ship falls away behind the camera
  h.rotation.y = -Math.PI / 2; h.position.set(39, -1, -13);
  const mav = await mavInSpace(st, map(s.goal)); mav.rotation.set(0.3, 0, 1.2);
  const wat = await V.actor(st, 'watney', { suit: true }); floatPose(wat); wat.play('wave', 0);
  const line = cable(st, 30, 0.04, 0xffc040);
  await loadFinish();
  { // manoeuvring unit worn over the life support pack
    const shell = painted(0xc8c8c4, 0.5), dark = painted(0x3a3c40, 0.45, 0.6), band = painted(0xc8641e, 0.5), B = new Batch(), pack = new THREE.Group();
    for (const s of [-1, 1]) {
      B.add(bevelBox(0.13, 0.6, 0.2, 0.03, 2), shell, s * 0.31, 0, 0.04);
      B.add(bevelBox(0.08, 0.07, 0.45, 0.02), shell, s * 0.33, -0.18, 0.32);
      B.add(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12), dark, s * 0.1, 0, -0.02);
      B.box(band, 0.14, 0.05, 0.21, s * 0.31, 0.1, 0.04);
      for (const y of [-0.27, 0.27]) for (const z of [-0.03, 0.11]) B.add(new THREE.CylinderGeometry(0.012, 0.025, 0.05, 8), dark, s * 0.31, y + Math.sign(y) * 0.05, z, 0, y > 0 ? Math.PI : 0);
    }
    for (const y of [-0.24, 0.24]) B.add(bevelBox(0.62, 0.08, 0.14, 0.02), shell, 0, y, 0);
    B.add(bevelBox(0.52, 0.5, 0.08, 0.02), shell, 0, 0, 0.08);
    for (const m of B.build(pack)) own(m);
    pack.position.set(0, 1.22, -0.44); beck.inner.add(pack);
  }
  beck.inner.position.y = -1;
  st.onEvent = (e) => { if (e.type === 'grab') { V.shake(0.3); } };
  st.update = (dt) => {
    const p = map(s.p), g = map(s.goal); mav.position.copy(g); mav.rotation.x += dt * 0.05;
    wat.root.position.copy(g).add(V3(0, 0.5, -3.2)); wat.root.lookAt(p);
    beck.root.position.copy(p); beck.root.lookAt(g); beck.inner.rotation.x = 0.5;
    line.userData.set(V3(0, 0, -4), p, Math.max(0.5, 6 - s.line * 0.05));
    const t = s.thrust; if (t && !s.over && Math.hypot(...t) > 0.3 && Math.random() < 0.6) V.fx.smoke.spawn({ x: p.x, y: p.y + 0.3, z: p.z, vx: t[0] * 4, vy: -t[1] * 4, vz: -t[2] * 4, life: 0.5, s0: 0.1, s1: 0.7, r: 0.9, g: 0.95, b: 1, a: 0.5 });
  };
  st.camera = (cam, dt) => { const p = beck.root.position, d = mav.position.clone().sub(p).normalize(); V.focus.copy(p); const pos = p.clone().addScaledVector(d, -5).add(V3(-1.8, 1.2, 0)); pos.z = Math.max(pos.z, -5.5); V.place(pos, p.clone().addScaledVector(d, 10), damp(8, dt), 55 * V.fovK); };
}

async function spaceScene(V, st) {
  await V.setSpace('mars', { center: [600, -2500, 900], radius: 2200, sun: [0.8, 0.7, 0.2], size: 70 });
  const { b, sim: s } = st, h = await hermes(V, st);
  if (b.fx === 'vent') {
    let on = 0; V.shadowSize = 40;
    st.onEvent = (e) => { if (e.type === 'hit') V.shake(0.3); if (e.type === 'done') { on = 4; V.flashUp(0.6, 0xc0d8ff); V.shake(1); } };
    st.shakeK = 3;
    await loadFinish(); const bitM = painted(0x999999, 0.4, 0.6), bits = []; for (let i = 0; i < 20; i++) { const m = own(new THREE.Mesh(bevelBox(0.4 + Math.random(), 0.1, 0.3 + Math.random(), 0.02), bitM)); m.visible = false; m.userData.v = V3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 10 + Math.random() * 25); add(st, m, 0, 0, 59); bits.push(m); }
    st.update = (dt) => { spin(h, dt); if (on > 0) { on -= dt; V.fx.jet(0, 0, 59, 0, 0, 1, 3); st.rumble = 0.3; for (const m of bits) { m.visible = true; m.position.addScaledVector(m.userData.v, dt); m.rotation.x += dt * 3; m.rotation.y += dt * 2; } } else st.rumble = 0; };
    orbitCam(V, st, V3(0, 0, 50), 45, 12, 0.9, 0.04, 50); return;
  }
  if (b.fx === 'reel') {
    const o = V3(7.5, 0, 39), pair = add(st, new THREE.Group());
    const a1 = await V.actor(st, 'beck', { suit: true }), a2 = await V.actor(st, 'watney', { suit: true }), vg = await V.actor(st, 'vogel', { suit: true });
    for (const a of [a1, a2, vg]) floatPose(a);
    pair.add(a1.root, a2.root); a1.root.position.set(0, -1, -0.35); a2.root.position.set(0, -1, 0.35); a2.root.rotation.y = Math.PI;
    vg.root.position.copy(o).add(V3(0.5, -1, 0)); vg.root.rotation.y = Math.PI / 2;
    const line = cable(st, 20, 0.04, 0xffc040); V.shadowSize = 30;
    st.update = (dt) => { st.u = lerp(st.u || 0, s.progress, damp(3, dt)); pair.position.copy(o).add(V3(lerp(30, 3, st.u), lerp(6, 0, st.u), lerp(8, 0, st.u))); pair.rotation.y += dt * 0.3 * (1 - st.u); line.userData.set(o, pair.position, (1 - (s.val ?? 0.5)) * 3); };
    st.camera = (cam, dt) => { const mid = o.clone().lerp(pair.position, 0.6); V.focus.copy(mid); V.place(pair.position.clone().add(V3(6, 3, 9)), mid, damp(4, dt), 50 * V.fovK); };
    return;
  }
  // Watney adrift in the open MAV, Hermes in the distance
  const mav = await mavInSpace(st, V3(0, 0, 0)); mav.rotation.set(0.2, 0.5, 0.5);
  h.position.set(-160, 40, -260); h.rotation.y = 1.2; V.shadowSize = 20;
  const w = await V.actor(st, 'watney', { suit: true }); floatPose(w); mav.add(w.root); w.root.position.set(0, 3.0, 2.6);
  st.update = (dt) => { spin(h, dt, 0.1); mav.rotation.y += dt * 0.02; };
  st.camera = (cam, dt) => { const p = w.root.getWorldPosition(V3()); V.focus.copy(p); const close = (st.cut || 0) % 2 === 1; const off = close ? V3(1.5, 1.2, 4.5).applyQuaternion(mav.quaternion) : V3(22, 6, 26); if (st.lastCut !== st.cut) { st.lastCut = st.cut; V.snap = true; } V.place(p.clone().add(off), close ? p.clone().add(V3(0, 1, 0)) : p.clone().add(V3(-4, 1, -6)), damp(3, dt), 45 * V.fovK); };
}

function orbitScene() {} // the panel draws the trajectory over Rich's desk

export function titleShot(V) {
  return (cam) => {
    const st = V.stage, t = -0.75 + Math.sin(st.t * 0.04) * 0.35 * Math.max(0.15, V.opts.motion), wide = cam.aspect > 1;
    const at = V3(-8, 2.5, 10), r = 30;
    const pos = V3(at.x + Math.sin(t) * r, 5 + Math.sin(t * 0.7) * 1.5, at.z + Math.cos(t) * r);
    pos.y = Math.max(pos.y, st.S.ground(pos.x, pos.z) + 3);
    V.focus.copy(at); V.place(pos, at, 1, wide ? 45 : 65);
    if (wide && innerHeight < 560) cam.rotateX(-0.16); else if (wide) cam.rotateY(0.28); else cam.rotateX(-0.36);
  };
}
