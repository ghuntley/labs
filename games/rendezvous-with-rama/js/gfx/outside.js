// Rooms aboard Endeavour and on the Moon, and the places in open space.
import * as THREE from './three.js';
import { TAU } from '../world.js';
import { POLE, BOMB } from '../levels.js';
import { rng, clamp, smooth, lerp, noise1 } from '../util.js';
import { E } from './env.js';
import { COMMON, BRDF } from './glsl.js';
import { loadHDRI } from './hdri.js';
import { Decals, decalMesh, clutter, contacts, contactFor } from './dress.js';
import { loadModels, data, tex, models } from './assets.js';
import { spawn, modelMat, part, holoMat, stdMat } from './mat.js';
import { makeEarth, makeCloudy, makeHull, latLon } from './space.js';
import { glow } from './fx.js';
import { V, U, Batch, mesh, put, M, S, lamp, grid, ring } from './kit.js';
import { stage } from './sets.js';
import * as A from './actors.js';
import { EARTH, PLANETS, planetAt, phoenixAt, sunward, meteorAt, MISSILE_YAW, SUN_DIR, SUN_R } from '../modes/scan.js';

const on = (st, f) => st.tick.push(f);
const keep = o => { o.traverse(c => { c.userData.own = true; }); return o; };

// ---------------------------------------------------------------- rooms
const ROOM_LOOK = { bridge: [1.25, 1.1], cabin: [1.25, 1.0], cabin2: [1.2, 1.0], lab: [1.1, 1.0], scope: [1.3, 1.0], council: [1.5, 1.2], lock: [1.1, 0.3] };
// Signs and wear on the walls and floors of each room: [kind, x, y, z, nx, ny, nz, size, alpha].
const UP = [0, 1, 0];
const MARKS = {
  bridge: [['hazard', 0, 0, 4.3, ...UP, 2.4, 0.7], ['roundel', 0, 0, 3.3, ...UP, 1.3, 0.5], ['warn', -1.3, 1.7, 4.98, 0, 0, -1, 0.4], ['scuff', 1.5, 0, -0.5, ...UP, 2, 0.5], ['scuff', -1.8, 0, 1, ...UP, 2, 0.5], ['stencil', 1.3, 1.7, 4.98, 0, 0, -1, 0.8, 0.8]],
  cabin: [['scuff', 0, 0, 0.5, ...UP, 1.8, 0.4], ['hazard', -0.6, 0, 2.5, ...UP, 1.6, 0.5]],
  cabin2: [['scuff', -0.5, 0, 1, ...UP, 2.2, 0.5], ['grime', 1, 0, 0.5, ...UP, 2, 0.35], ['warn', 2.3, 1.8, -3.98, 0, 0, 1, 0.5], ['hazard', -1.6, 0, -3.0, ...UP, 2.2, 0.8]],
  lab: [['hazard', 1.2, 0, -2.9, ...UP, 2, 0.7], ['warn', -0.2, 1.7, -3.48, 0, 0, 1, 0.5], ['grime', 0.3, 0, 0.9, ...UP, 1.8, 0.35], ['scuff', -1, 0, 1.5, ...UP, 2, 0.4]],
  scope: [['scuff', 0.5, 0, 0.5, ...UP, 2.5, 0.5], ['hazard', 2.9, 0, 0.1, ...UP, 3, 0.6], ['warn', 0, 1.8, 2.98, 0, 0, -1, 0.6], ['oil', 2.6, 0, 1.8, ...UP, 1.2, 0.5]],
  council: [['roundel', 0, 0.006, 7.2, ...UP, 2.4, 0.2]],
  lock: [],
};
const painted = {};
export async function room(id, o = {}, ch = 0) {
  const st = stage();
  const [, lm] = await Promise.all([loadModels(`room_${id}.bin`), data(`lm_${id}.webp`, { repeat: false }), loadHDRI(id)]);
  const [gain, key] = ROOM_LOOK[id], dim = (o.props || []).includes('dim');
  st.dimmed = dim;
  const mat = modelMat({ lightmap: lm, unique: true, lmGain: gain * (dim ? 0.6 : 1), rim: 0.15, age: id === 'council' ? 0.25 : id === 'lock' ? 0.8 : 0.5, ground: id !== 'lock', scale: id === 'lock' ? 1.6 : 1 });
  if (!(id in painted)) {
    const D = new Decals(), wall = 'room:' + id;
    for (const [k, x, y, z, nx, ny, nz, s, a = 0.9] of MARKS[id]) D.onto(wall, k, [x, y, z], [nx, ny, nz], s, s, { a, lift: 0.006, depth: 0.08, rot: k === 'hazard' && x > 2 ? Math.PI / 2 : 0 });
    if (id === 'lock') for (let i = 0; i < 12; i++) { const a = 1 + (i % 3) * 2.1, z = -6.5 - i * 9.5; D.onto(wall, i % 4 ? 'glyph' : 'mark', [Math.cos(a) * 2.15, Math.sin(a) * 2.15, z], [-Math.cos(a), -Math.sin(a), 0], 0.9, 0.9, { up: [0, 0, -1], a: 0.6, depth: 0.4 }); }
    painted[id] = D.geometry();
  }
  if (painted[id]) st.root.add(decalMesh(painted[id]));
  const r = spawn('room:' + id, { mat, shadow: false }); st.root.add(r); st.mats = [mat];
  const mk = models['room:' + id].marks; st.marks = mk;
  st.eye.fromArray(mk.eye); st.look.fromArray(mk.look);
  if (id === 'bridge') { st.eye.set(1.5, 1.75, 2.6); st.look.set(-0.6, 1.6, -4); } st.fov = id === 'council' ? 55 : 58;
  st.room = id; st.near = 0.05; st.farClip = 600; st.shadow = id === 'council' ? 14 : 6;
  st.indoor = { key: key * (dim ? 0.5 : 1), hemi: 0.35, env: 1, exp: 1.1, torch: id === 'lock' ? 0.35 : 0, fog: id === 'lock' ? [0.004, 0.004, 0.005, 0.035] : null };
  st.keyDir = V(0.35, 1, 0.5).normalize();
  const lights = (mk.lights || []).slice().sort((a, b) => b[3] - a[3]);
  for (const l of lights.filter(l => l[2] > -20 && l[2] < 20).slice(0, 3)) st.lamps.push({ p: V(l[0], l[1], l[2]), c: [l[4], l[5], l[6]], i: Math.min(id === 'council' ? 60 : 6, l[3] * 0.06), d: id === 'council' ? 30 : 10 });
  st.sky = { sun: V(0.5, 0.4, 0.7).normalize(), r: 0.01, gain: 1 };

  if (id === 'bridge' || id === 'cabin') {
    // what lies outside the window depends on the chapter
    if (ch >= 44) { st.sky = { sun: V(-0.25, 0.08, -1).normalize(), r: ch >= 46 ? 0.02 : 0.09, gain: 1, prom: 1 }; }
    else if (ch >= 37 && ch <= 41) st.sky = { sun: V(0.35, 0.12, -1).normalize(), r: 0.06, gain: 0.8 };
    if (ch >= 4 && ch < 44) {
      const h = keep(makeHull(1)); h.userData.u.uSun.value.set(0.4, 0.5, 0.75).normalize();
      if (ch === 4) { h.position.set(4000, -1500, -42000); h.rotation.set(0.1, Math.PI + 0.7, 0, 'YXZ'); } else { h.position.set(22000, -17000, -26000); h.rotation.set(0, -Math.PI / 2 + 0.25, 0); }
      st.far.add(h);
    }
    if (ch === 44) { const h = keep(makeHull(1)); h.userData.u.uSun.value.copy(st.sky.sun); h.position.set(9000, -2000, -90000); h.rotation.y = 2.6; st.far.add(h); }
    if ((o.props || []).includes('roll')) on(st, (dt, t, v) => v.spinSky(t * 0.12));
    if (id === 'bridge') { const h = A.holoRama(o.cast ? 0.8 : 1.1); h.position.set(0, 1.4, -1.6); st.root.add(h); on(st, (dt, t) => { h.rotation.y = t * 0.2; }); }
  }
  if (id === 'cabin') {
    // Nathaniel Dance's 1776 portrait of Captain Cook
    const t = await tex('cook.webp', { repeat: false });
    // oil on canvas under old varnish: the weave and the brushwork catch the light
    const pm = mesh(new THREE.PlaneGeometry(0.68, 0.88), stdMat({ map: t, roughness: 0.4 }, { key: dim ? 'oild' : 'oil',
      color: `float wv = sin(vMapUv.x * 900.) * sin(vMapUv.y * 1100.); float stroke = luma(diffuseColor.rgb); float varnish = texture2D(tWear, vMapUv * .8).g; gRim = 0.;`,
      pbr: 'roughnessFactor = .25 + .35 * varnish;',
      normal: 'normal = normalize(normal + vec3(dFdx(stroke), dFdy(stroke), 0.) * -1.5 + vec3(wv * .03, 0., 0.));',
      emit: `totalEmissiveRadiance += diffuseColor.rgb * ${(dim ? 0.25 : 0.4).toFixed(2)};` }), -1.2, 1.75, -2.925, st.root); pm.castShadow = false;
  }
  if (id === 'cabin2') {
    await loadModels('beasts.bin');
    const B = new Batch(), leg = M(0x8e9296, 0.5, 0.2);
    for (const [x, z] of [[-2.6, -2.5], [-2.6, -0.5], [-2.6, 1.5], [2.6, 1.8]]) { B.box(leg, 0.5, 0.9, 0.9, x * 1.04, 0.45, z); B.box(M(0x3a3d41, 0.6), 0.02, 0.6, 0.7, x * 1.04 - Math.sign(x) * 0.255, 0.45, z); }
    B.build(st.root);
    [['goldie', 0.85, 0.625, -1.6], ['blackie', -2.55, 1.65, -2.5], ['blondie', -2.55, 1.65, -0.5], ['brownie', 2.55, 1.65, 1.8]].forEach(([k, x, y, z], i) => {
      const s = A.simp(k); s.root.position.set(x, y, z); s.root.scale.setScalar(i ? 0.95 : 1.05); s.root.rotation.y = Math.atan2(x, z - (i ? z + 1.5 : 3)); st.root.add(s.root);
      on(st, (dt, t, v) => { const c = v.camPos, want = Math.atan2(x - c.x, z - c.z) - s.root.rotation.y; s.update(t, clamp(Math.atan2(Math.sin(want), Math.cos(want)), -0.8, 0.8) * 0.7); });
    });
  }
  if (id === 'lab') { st.castIds = ['ernst']; st.cues.zap = v => { v.burst(V(0, 1.2, -0.5), [0.5, 0.7, 1], 50); v.flash(0.5, [0.6, 0.8, 1]); v.shake(0.4); }; }
  if (id === 'council' || id === 'scope') {
    const moon = mesh(grid(-400, 400, -400, 400, 64, 64, (x, z) => { const d = Math.hypot(x, z); return -1.5 - (id === 'scope' ? 6 : 0) + smooth((d - 30) / 200) * (noise1(x / 60, 1) * 8 + noise1(z / 45, 2) * 8 + d * 0.04); }, 2), S('regolith', { scale: 10, color: 0x9a9a9a, depth: 0 }), 0, 0, 0, st.root);
    moon.castShadow = false; st.farClip = 1200;
    st.sky = { sun: V(-0.8, 0.25, 0.3).normalize(), r: 0.008, gain: 0.8 };
  }
  if (id === 'council') {
    const e = keep(makeEarth(2200)); e.position.set(0, 5200, -16000); e.rotation.set(0.3, 2, 0); e.userData.u.uSun.value.set(-0.7, 0.3, 0.6).normalize(); st.far.add(e);
    const dome = mesh(new THREE.SphereGeometry(14, 48, 16, 0, TAU, 0, Math.PI / 2).scale(1, 9 / 14, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      uniforms: { tWear: E.tWear },
      fragmentShader: COMMON + BRDF + 'uniform sampler2D tWear; varying vec3 vW; varying vec3 vN; void main(){ vec3 n = -normalize(vN), V = normalize(cameraPosition - vW); float sm = texture2D(tWear, vW.xz * .08 + vW.y * .05).g; Surf S = surf(vec3(1.), .1 + .3 * sm, 0.); vec3 f = envBrdf(S, abs(dot(n, V))); gl_FragColor = vec4(vec3(.3, .4, .6) * (max(f - .03, 0.) * .2 + .004 * sm), 1.); }',
    }), 0, 1.1, 0, st.root); dome.renderOrder = 4;
    const props = o.props || [];
    if (props.includes('holospider')) { const h = A.holo('spider'); h.scale.setScalar(1.6); h.position.set(0, 0.8, 0); h.userData.holo.uniforms.uA.value = 1.8; st.root.add(h); on(st, (dt, t) => { h.rotation.y = Math.sin(t * 0.3) * 0.6; }); }
    else if (props.includes('assembly')) {
      const cols = [0xb5651d, 0x2c7fde, 0x9a9a9a, 0xd34b20, 0x9a8a75, 0xe9b64e, 0x6fafbf];
      cols.forEach((c, i) => { const m = holoMat(c); const s = mesh(new THREE.SphereGeometry(0.12 + (i === 4 ? 0.2 : i === 5 ? 0.12 : 0), 20, 12), m, 0, 2.4, 0, st.root); on(st, (dt, t) => { const a = i / 7 * TAU + t * 0.1; s.position.set(Math.cos(a) * 1.4, 2.3 + Math.sin(t + i) * 0.1, Math.sin(a) * 1.4); }); });
    } else { const h = A.holoRama(o.cast ? 2.0 : 2.6); h.position.set(0, 2.4, 0); st.root.add(h); on(st, (dt, t) => { h.rotation.set(0.15, t * 0.15, 0); }); }
  }
  if (id === 'scope') {
    // the great reflector in its crater
    const pts = []; for (let i = 0; i <= 16; i++) { const r = i / 16 * 100; pts.push(new THREE.Vector2(r, r * r / 260)); }
    const dish = mesh(new THREE.LatheGeometry(pts, 64), S('plate', { scale: 12, color: 0xaaaaaa, metal: 0.3, rough: 1.4, side: THREE.DoubleSide, depth: 0 }), -30, -10, -260, st.root);
    dish.rotation.x = 0.25;
    const B = new Batch(), m = M(0x888888, 0.5, 0.7);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; B.rod(m, [-30 + Math.cos(a) * 95, 30, -260 + Math.sin(a) * 95], [-30, 90, -240], 0.8); }
    B.ball(m, 5, -30, 90, -240); B.build(st.root, { shadow: false });
    st.outdoorKey = 1;
  }
  if (id === 'lock') {
    st.gates = [-10, -22, -34, -108].map(z => {
      const g = new THREE.Group(); g.position.z = z; st.root.add(g);
      const B = new Batch(), m = S('plate', { scale: 1.5, color: 0x9a9a9a, metal: 0.5, local: true });
      const leaves = [];
      for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3, leaf = new THREE.Group(); g.add(leaf);
        const geo = new THREE.CylinderGeometry(1.3, 1.3, 0.3, 16, 1, false, a, TAU / 3).rotateX(Math.PI / 2);
        mesh(geo, m, 0, 0, 0, leaf);
        const mid = a + TAU / 6; leaf.userData.d = V(Math.sin(mid), -Math.cos(mid), 0);
        leaves.push(leaf);
      }
      B.add(M(0xcc8844, 0.4, 0.8), new THREE.TorusGeometry(1.22, 0.04, 6, 48), 0, 0, 0.2); B.build(g, { shadow: false });
      const l = glow([1, 0.5, 0.2], 0.8, 0.8); l.position.set(0, 1.5, 0.9); g.add(l);
      return { set(k) { const e = smooth(k); g.children.forEach(c => { if (c.userData.d) c.position.copy(c.userData.d).multiplyScalar(e * 1.5); }); g.rotation.z = e * 2; l.material.uniforms.uC.value.set(k > 0.5 ? 0.3 : 1, k > 0.5 ? 1 : 0.5, 0.2); } };
    });
    st.lamps = [{ follow: true, p: V(0, 1, 0), c: [1, 0.9, 0.8], i: 3, d: 14 }];
    const end = glow([0.5, 0.7, 1], 6, 0.3); end.position.set(0, 0, -122); st.root.add(end);
    mesh(new THREE.CircleGeometry(2.4, 24), M(0x050505, 1), 0, 0, -123, st.root);
  }
  return st;
}

// ---------------------------------------------------------------- space
function space(sun = [0.6, 0.4, 0.6], o = {}) {
  const st = stage(); st.sky = { sun: V(...sun).normalize(), r: 0.01, gain: 1, ...o };
  st.space = true; st.keyDir = st.sky.sun.clone(); st.farClip = 20000; st.near = 0.2;
  return st;
}
function hull(st, s = 1) { const h = keep(makeHull(s)); h.userData.u.uSun.value.copy(st.sky.sun); st.far.add(h); st.hull = h; return h; }

export function earthSet(g) {
  const m = g.m, night = (g.o.props || []).includes('night');
  const st = space(night ? [0.3, 0.2, -1] : [-0.5, 0.35, 0.8]);
  const e = keep(makeEarth(EARTH.r)); e.position.set(0, 0, EARTH.z); e.userData.u.uSun.value.copy(st.sky.sun); st.far.add(e);
  if (m.globeRot) e.rotation.set(m.globeRot[0], m.globeRot[1], 0, 'XYZ');
  else { e.rotation.set(0.2, 1.2, 0); e.position.set(300, -500, EARTH.z); st.look.set(0, 0, -100); st.fov = 50; on(st, dt => { e.rotation.y += dt * 0.01; }); }
  if (night) {
    e.userData.u.uSun.value.set(0.9, 0.3, -0.5).normalize();
    const three = [0, 1, 2].map(i => { const s = glow([1, 0.95, 0.9], 160, 0); s.position.set(-500 + i * 180, 700 + (i % 2) * 90, -2500); st.far.add(s); return s; });
    let t0 = -1; st.cues.three = () => { t0 = 0; };
    on(st, dt => { if (t0 < 0) return; t0 += dt; three.forEach((s, i) => { s.material.uniforms.uK.value = clamp(t0 - i * 0.8, 0, 1.2); }); });
  }
  if (g.o.fx === 'meteor') {
    const head = glow([1, 0.8, 0.55], 520, 2.2); st.far.add(head);
    const frags = [0, 1, 2, 3, 4, 5, 6].map(() => { const f = glow([1, 0.6, 0.3], 110, 0); st.far.add(f); return f; });
    const blast = glow([1, 0.6, 0.3], 900, 0); st.far.add(blast);
    const at = (k, o = V()) => { const p = m.onGlobe(...meteorAt(k)); return o.set(p.x, p.y, p.z); };
    const aus = m.onGlobe(47.5, 14, 1.08), it = m.onGlobe(45.4, 11.9, 1.0), A3 = V(aus.x, aus.y, aus.z), I3 = V(it.x, it.y, it.z);
    blast.position.copy(I3);
    // the churning column of dust and smoke, and the fire inside it
    const smoke = ribbon(40, `void main(){ float x = abs(vUv.y), u = vUv.x;
  float n = texture2D(tNoise, vec2(u * 2.2 + uTime * .05, vUv.y * .22)).g, n2 = texture2D(tNoise, vec2(u * 6. + uTime * .12, vUv.y * .5)).b;
  float body = smoothstep(1., .2, x + (n - .5) * .9 + (n2 - .5) * .4) * smoothstep(1., .35, u) * smoothstep(0., .03, u) * smoothstep(1., .8, x);
  vec3 c = mix(vec3(1.6, .7, .3), vec3(.42, .38, .36) * (.6 + .8 * n), smoothstep(.02, .3, u));
  gl_FragColor = vec4(c, body * uA * .75); }`);
    smoke.material.blending = THREE.NormalBlending; smoke.renderOrder = 9; st.far.add(smoke);
    const fire = ribbon(32, `void main(){ float x = abs(vUv.y), u = vUv.x;
  float n = texture2D(tNoise, vec2(u * 3. - uTime * 1.5, vUv.y * .3)).g;
  float k = exp(-x * x * 6.) * exp(-u * 3.) * (.6 + .8 * n) * smoothstep(0., .03, u) * smoothstep(1., .8, x);
  gl_FragColor = vec4(mix(vec3(1., .85, .6), vec3(1., .4, .12), sat(u * 2.5)) * k * uA * 3., 1.); }`);
    st.far.add(fire);
    let phase = 0, pt = 0, hit = 0, since = -1, k0 = 0, fade = 1; const cur = V(), from = V(), tail = V(), mid = V(), bend = V(), goal = V(); let held = 0;
    st.cues.breakup = v => { if (!phase) { bend.copy(cur); k0 = m.pass || 0; } phase = 2; pt = 0; from.copy(cur); v.flash(0.15); };
    st.cues.impact = v => { phase = 3; hit = 1; since = 0; const d = latLon(45.4, 11.9); e.userData.u.uHit.value.set(d.x, d.y, d.z, 1); v.flash(0.3, [1, 0.7, 0.4]); v.shake(0.6); };
    on(st, (dt, t, v) => {
      pt += dt;
      const trail = g.task('trail');
      if (phase === 0 && trail.done) { phase = 1; pt = 0; from.copy(cur); bend.copy(cur); k0 = m.pass || 0; }
      let show = 1;
      if (phase === 0) { cur.set(m.mover.x, m.mover.y, m.mover.z); const k = m.pass || 0; show = smooth(k / 0.08) * smooth((1 - k) / 0.08); at(k - 0.6, tail); mid.lerpVectors(cur, tail, 0.5); }
      else {
        if (phase === 1) cur.lerpVectors(from, A3, smooth(pt / 2));
        else if (phase === 2) cur.lerpVectors(from, goal.lerpVectors(A3, I3, 0.6 + 0.1 * Math.sin(t)), smooth(pt / 1.2));
        else cur.lerp(I3, 1 - Math.exp(-12 * dt));
        held += dt; const e2 = smooth(held / 2); at(k0 - 0.6 + 0.1 * e2, tail); mid.lerpVectors(cur, tail, 0.5).lerp(bend, 0.5 * e2);
      }
      const path = (f, o) => { const w = 1 - f; return o.set(0, 0, 0).addScaledVector(cur, w * w).addScaledVector(mid, 2 * w * f).addScaledVector(tail, f * f); };
      head.position.copy(cur); head.visible = phase < 3; head.material.uniforms.uK.value = (2 + 0.4 * noise1(t * 18, 3)) * show;
      if (phase === 3) fade = Math.max(0, fade - dt * 0.12);
      smoke.visible = fade > 0; smoke.material.uniforms.uA.value = fade * show; smoke.userData.set(path, f => 24 + f * 110);
      fire.visible = phase < 3; fire.material.uniforms.uA.value = show; fire.userData.set(path, f => 40 + f * 30);
      frags.forEach((f, i) => {
        f.visible = phase === 2; if (phase !== 2) return;
        f.material.uniforms.uK.value = 1.2 + 0.5 * noise1(t * 15, i);
        f.position.copy(cur).add(V(Math.sin(i * 2.4) * 45 + 20, Math.cos(i * 1.7) * 35 + 10, 8 * i).multiplyScalar(Math.min(1, pt)));
        v.farBolts.seg(f.position, f.position.clone().lerp(from, 0.35), 9, [1, 0.6, 0.3], 0.8);
      });
      blast.visible = since >= 0;
      if (since >= 0) {
        since += dt; hit = Math.max(0.25, hit - dt * 0.08); e.userData.u.uHit.value.w = hit; e.userData.u.uHitT.value = since;
        blast.material.uniforms.uK.value = 2.5 * Math.exp(-since * 1.5) + 0.4 * hit; blast.scale.setScalar(500 + 500 * Math.exp(-since * 2));
      }
    });
  }
  return st;
}

export function orrerySet(g) {
  const st = space([0, 0, 1], { r: 0, off: true, gain: 0.5 });
  const sun = glow([1, 0.8, 0.5], 22, 1.5); st.root.add(sun);
  const cols = [0x9a8a80, 0xd8c090, 0x4a80d0, 0xc0603a, 0xc8a080, 0xd8c8a0, 0x90c8d0, 0x5070d0];
  const line = (pts, c, k = 1) => { const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); l.userData.own = true; st.root.add(l); return l; };
  PLANETS.forEach(([, r], i) => {
    line(Array.from({ length: 128 }, (_, k) => V(Math.cos(k / 128 * TAU) * r, 0, Math.sin(k / 128 * TAU) * r)), [0.25, 0.45, 0.7], 0.8);
    const p = planetAt(i), s = i > 3 ? (i < 6 ? 1.8 : 1.2) : 0.8;
    mesh(new THREE.SphereGeometry(s, 24, 16), M(cols[i], 0.7, 0, 0.5), p.x, 0, p.z, st.root);
  });
  const R = rng(3), N = 3000, P = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = R() * TAU, r = R() < 0.95 ? R.range(25, 34) : R.range(12, 24); P.set([Math.cos(a) * r, R.range(-1, 1), Math.sin(a) * r], i * 3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const belt = new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(0.7, 0.75, 0.8), size: 0.35, transparent: true, opacity: 0.7, depthWrite: false })); belt.userData.own = true; st.root.add(belt);
  on(st, dt => { belt.rotation.y += dt * 0.01; });
  // sweep
  const sw = mesh(new THREE.CircleGeometry(80, 32, 0, 1.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vP; void main(){ float a = atan(-vP.y, vP.x) / 1.2, r = length(vP) / 80.; float k = pow(1. - clamp(a, 0., 1.), 3.) * .25 + smoothstep(.02, 0., a) * .8; k += .06 * smoothstep(.97, 1., fract(r * 8.)) * (1. - a); gl_FragColor = vec4(vec3(.2, .9, .7) * k * smoothstep(1., .8, r), 1.); }' }), 0, 0, 0, st.root);
  on(st, dt => { sw.rotation.y -= dt * 0.6; });
  // hyperbolic path of 31/439
  const hp = []; for (let i = 0; i <= 100; i++) { const u = (i / 100 - 0.5) * 2; const x = 8 - 60 * u * u * 1.6, z = u * 110; const a = 0.9; hp.push(V(x * Math.cos(a) - z * Math.sin(a), u * 14, x * Math.sin(a) + z * Math.cos(a))); }
  const hl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(hp), new THREE.LineBasicMaterial({ color: new THREE.Color(3, 0.8, 0.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); hl.userData.own = true; st.root.add(hl);
  hl.visible = g.mode === 'rig';
  st.cues.alert = v => { hl.visible = true; v.flash(0.1, [1, 0.3, 0.2]); };
  for (const t of g.tasks) if (t.x !== undefined) { const s = glow(t.id === 'contact' ? [1, 0.4, 0.3] : [0.5, 0.9, 1], 5, 1); s.position.set(t.x, t.y, t.z); st.root.add(s); }
  st.lamps.push({ p: V(0, 0, 0), c: [1, 0.9, 0.8], i: 400, d: 200 });
  st.eye.set(0, 70, 80); st.look.set(0, 0, 0); st.orbit = 0.03;
  return st;
}

export function deepSet(g) {
  const o = g.o, props = o.props || [];
  if (props.includes('missile')) {
    const st = space([-0.7, 0.5, 0.5], { r: 0.05, gain: 0.6 });
    const c = A.craft('missile'); c.root.position.set(0, 0, -60); c.root.rotation.set(0.25, MISSILE_YAW, 0, 'YXZ'); st.root.add(c.root); st.shadow = 15; st.fill = 1.1;
    // Mercury, where the dish points
    const merc = glow([1, 0.9, 0.8], 4, 1.2); merc.position.set(30, 22, -120); st.root.add(merc);
    return st;
  }
  if (props.includes('farewell')) {
    const st = space([0.75, -0.25, -0.6], { r: 0.025, gain: 1.3 });
    const [a, b, c] = g.tasks;
    const at = V(a.x, a.y, a.z), s = glow([0.85, 0.92, 1], 110, 1.6); s.position.copy(at); st.root.add(s);
    // Venus, which Rama has already passed
    const venus = keep(makeCloudy(900)); venus.position.set(a.x * 10 + 1500, a.y * 10 - 1500, a.z * 10); venus.userData.u.uSun.value.set(0.9, 0.1, -0.1).normalize(); st.far.add(venus);
    // what was never learned: the ghost of the cylinder
    const ghost = A.holoRama(220, 0x8fb8e8); ghost.position.set(b.x, b.y, b.z); st.root.add(ghost);
    const e = A.craft('endeavour'); e.root.position.set(c.x * 0.2, c.y * 0.2, c.z * 0.2); e.root.rotation.set(0.15, -0.9, 0.1, 'YXZ'); st.root.add(e.root);
    on(st, (dt, t, v) => {
      e.update(dt); s.material.uniforms.uK.value = 1.4 + Math.sin(t * 2) * 0.3;
      for (let i = 0; i < 10; i++) { const p0 = at.clone().add(V(i * 22, -i * 12, 0)), p1 = at.clone().add(V(i * 22 + 22, -i * 12 - 12, 0)); v.bolts.seg(p0, p1, 10, [0.6, 0.75, 1], 0.5 * (1 - i / 10)); }
      ghost.rotation.set(0.3, t * 0.08, 0.2); ghost.userData.holo.uniforms.uA.value = (a.done ? 0.4 : 0.12) * (0.85 + 0.15 * Math.sin(t));
    });
    st.keyDir = V(0.6, 0.35, 0.3).normalize(); st.shadow = 80; st.fill = 0.9;
    return st;
  }
  if (o.kind === 'flyby') {
    const st = space([0.75, 0.55, 0.35]);
    const h = hull(st, 0.05); // 2700 long, 500 radius
    // Rama draws near as the probe closes, so the first sight is a distant speck
    const place = () => { const u = clamp(-g.m.p.z / 2300, 0, 1), k = (1 - u) ** 2.2; h.position.set(-950 - k * 5000, -350 - k * 1500, -900 - k * 16000); };
    h.rotation.set(0, Math.PI + 0.18, 0); place();
    const c = st.craft = A.craft('sita'); st.root.add(c.root); st.shadow = 12;
    st.pods = [];
    on(st, (dt, t) => {
      h.rotateZ(dt * 0.05); place();
      const done = g.task('pods').done;
      if (done && !st.pods.length) for (let i = 0; i < 8; i++) { const p = put(st.root, 'pod', c.root.position.x, c.root.position.y, c.root.position.z, 0, 2); p.userData.v = V(Math.cos(i * 0.8) * 25, Math.sin(i * 0.8) * 25, -20 - i * 3); st.pods.push(p); }
      for (const p of st.pods) { p.position.addScaledVector(p.userData.v, dt); p.position.z -= g.m.p.v * dt; p.rotation.x += dt; }
    });
    st.cues.reveal = v => v.flash(0.12);
    st.dust = 400;
    return st;
  }
  // approach
  const st = space([0.15, 0.6, 0.8]);
  st.keyDir = V(0.6, 0.55, 0.55).normalize();
  // seen three-quarter on at first, swinging round to face the pole as the ship closes
  const h = hull(st, 1); let spin = 0;
  const near = (dt = 0) => { const u = clamp(-g.m.p.z / 5000, 0, 1); spin += dt * 0.03; h.position.set(lerp(22000, 13000, u), lerp(1000, -1500, u), lerp(-62000, -32000, u)); h.rotation.set(lerp(0.22, 0.15, u), Math.PI + lerp(1.0, 0.7, u), spin, 'YXZ'); };
  near(); on(st, near);
  const c = st.craft = A.craft('endeavour'); st.root.add(c.root); st.shadow = 90; st.dust = 1500;
  return st;
}

export function poleSet(g) {
  // light the face of the first pillbox that holds the wheel
  const [bx, bz] = POLE.boxes[0], ry0 = Math.atan2(POLE.ship[0] - bx, POLE.ship[2] - bz) + 0.9, wa = ry0 + Math.atan2(-1, 1) + 0.7;
  const st = space([Math.sin(wa), 0.75, Math.cos(wa)]);
  const h = hull(st, 1); h.rotation.x = Math.PI / 2; h.position.y = -0.3; h.userData.u.uSunI.value = 1.9;
  st.grounded = true;
  const disc = mesh(grid(-1500, 1500, -1500, 1500, 64, 64, () => 0, 2.5), S('plain', { scale: 6, color: 0xb4b4b8, rough: 0.9, macro: 0.3, key: 'pole', depth: 1.5, extra: {
    color: `float r = length(gP.xz); if (r > 1400. || (r > 900. && ign(gl_FragCoord.xy) < (r - 900.) / 500.)) discard;
float ln = smoothstep(.6, .2, abs(r - 50.)); float ln2 = smoothstep(.15, .05, abs(mod(r, 25.) - 12.5)) * step(60., r);
float turn = texture2D(tNoise, vec2(r / 400., .3)).g; diffuseColor.rgb *= .85 + .3 * turn;
diffuseColor.rgb *= (r < 50. ? .75 : 1.) * (1. + ln * 1.5) * (1. - ln2 * .3);`,
  } }), 0, 0, 0, st.root); disc.castShadow = false;
  POLE.boxes.forEach(([x, z], i) => {
    const ry = i === 0 ? Math.atan2(POLE.ship[0] - x, POLE.ship[2] - z) + 0.9 : Math.atan2(-x, -z);
    const b = put(st.root, 'pillbox', x, 0, z, ry, 1, { scale: 2.5, age: 0.6 });
    if (i === 0) st.box = b;
  });
  const c = st.craft = A.craft('endeavour'); c.root.position.fromArray(POLE.ship); c.root.rotation.y = 1.2; st.root.add(c.root);
  {
    const R = rng(71), D = new Decals();
    for (const [x, z] of POLE.boxes) { D.floor('grime', x, z, 22, { a: 0.5, rot: x }); D.floor('glyph', x * 0.8, z * 0.8, 8, { a: 0.4, rot: z }); }
    for (let i = 0; i < 16; i++) { const a = R() * TAU, r = R.range(55, 140); D.floor(R.pick(['dust', 'crack', 'scuff']), Math.cos(a) * r, Math.sin(a) * r, R.range(4, 12), { rot: R() * 6, a: 0.35 }); }
    if (g.mode !== 'ship') { // stores set down beside the ship
      const [sx, , sz] = POLE.ship, mx = lerp(sx, bx, 0.55), mz = lerp(sz, bz, 0.55);
      const list = clutter(st.root, { seed: 3, kinds: ['crate', 'case', 'reel', 'bottles', 'coil', 'pallet'], groups: 5, per: [2, 4], spread: 1.6, around: R => [mx + R.range(-8, 8), mz + R.range(-8, 8)], ok: (x, z, r) => Math.hypot(x - bx, z - bz) > 12 + r && Math.hypot(x - mx, z - mz) > 3 });
      contacts(st.root, list.map(p => contactFor(p)));
      D.floor('scorch', sx, sz, 40, { a: 0.35 }); D.floor('mark', mx, mz, 3, { a: 0.8 });
    }
    D.build(st.root);
  }
  on(st, (dt, t, v) => { c.update(dt); v.spinSky(t * 0.026, true); });
  st.shadow = 90; st.focus = V(...POLE.ship);
  // wheel and hatch
  const wheel = part(st.box, 'wheel'), hatch = part(st.box, 'hatch'), ax = V(-Math.SQRT1_2, 0, Math.SQRT1_2), w0 = wheel.position.clone();
  st.wheel = { out: g.mode === 'rig' ? 1 : 0, ang: 0, open: 0 };
  // behind the hatch: the vestibule and the first of the inner doors
  {
    const B = new Batch(), dark = S('plate', { scale: 1.5, color: 0x55585e, metal: 0.4, side: THREE.DoubleSide, depth: 0 }), trim = M(0x8a8e94, 0.4, 0.7), vest = new THREE.Group(); st.box.add(vest);
    B.add(dark, new THREE.CylinderGeometry(3.15, 3.15, 2.4, 24, 1, true, -0.6, 1.2), 0, 1.8, 0);
    B.add(dark, new THREE.CylinderGeometry(4.75, 4.75, 0.04, 24, 1, false, -0.6, 1.2), 0, 0.62, 0);
    B.add(dark, new THREE.CylinderGeometry(4.75, 4.75, 0.04, 24, 1, false, -0.6, 1.2), 0, 2.98, 0);
    for (const s of [-1, 1]) B.box(dark, 0.06, 2.4, 1.6, s * 1.97, 1.8, 3.46, s * Math.PI / 6);
    B.add(trim, new THREE.TorusGeometry(1.02, 0.07, 8, 48), 0, 1.8, 3.22);
    B.add(M(0x2a2c30, 0.5, 0.5), new THREE.CylinderGeometry(1.0, 1.0, 0.08, 48).rotateX(Math.PI / 2), 0, 1.8, 3.2);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2; B.box(trim, 1.0, 0.04, 0.04, Math.cos(a) * 0.5, 1.8 + Math.sin(a) * 0.5, 3.26, 0, 0, a); }
    B.add(trim, new THREE.TorusGeometry(0.3, 0.03, 6, 24), 0, 1.8, 3.3);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.box(trim, 0.05, 2.3, 0.08, s * (1.68 + i * 0.2), 1.8, 3.0 + i * 0.35, s * Math.PI / 6);
    B.build(vest, { shadow: false });
    const l = glow([1, 0.55, 0.25], 1.2, 0); l.position.set(0, 2.9, 3.6); vest.add(l);
    const lp = st.box.localToWorld(V(0, 2.6, 4.0)), L = { p: lp, c: [1, 0.7, 0.45], i: 0, d: 6 }; st.lamps.push(L);
    on(st, dt => { const k = st.wheel.open; l.material.uniforms.uK.value = lerp(l.material.uniforms.uK.value, k * 0.8, 1 - Math.exp(-2 * dt)); L.i = l.material.uniforms.uK.value * 5; });
  }
  st.cues.wheelout = () => { st.wheel.out = 1; };
  st.cues.hatch = v => { st.wheel.open = 1; const p = st.box.localToWorld(V(0, 1.8, 5.5)); v.burst(p, [0.9, 0.95, 1], 120, 4); };
  let wo = st.wheel.out, ho = 0;
  on(st, dt => {
    wo = lerp(wo, st.wheel.out, 1 - Math.exp(-4 * dt)); ho = lerp(ho, st.wheel.open, 1 - Math.exp(-1.5 * dt));
    wheel.position.copy(w0).addScaledVector(ax, wo * 0.35); wheel.quaternion.setFromAxisAngle(ax, st.wheel.ang); hatch.rotation.y = ho * 1.1;
  });
  if (g.mode === 'rig') {
    st.eye.copy(st.box.localToWorld(V(-6.0, 2.3, 8.4))); st.look.copy(st.box.localToWorld(V(-3.3, 1.8, 3.6))); st.fov = 50;
    st.shadow = 15; st.focus = st.box.position.clone();
    const mp = st.box.localToWorld(V(-5.9, 1.3, 2.4)); st.castIds = ['mercer']; st.castAt = [[mp.x, mp.y, mp.z]]; st.outfit = 'eva'; st.float = true;
  }
  if (g.m.kind === 'dock') { const r = ring(30, 1.2, [0.3, 1, 0.6], 1.5); r.position.set(POLE.ship[0], 0.3, POLE.ship[2]); st.root.add(r); const r2 = ring(12, 0.8, [0.3, 1, 0.6], 1); r2.position.copy(r.position); st.root.add(r2); }
  return st;
}

export async function bombSet(g) {
  const st = space([-0.55, 0.5, 0.65], { r: 0.07, gain: 0.12 });
  const k = g.m.kind;
  const mis = st.missile = A.craft('missile'); st.root.add(mis.root);
  const h = hull(st, 0.2);
  st.shadow = 16; st.fill = 1.5; st.keyK = 1.25;
  if (k === 'scooter') {
    // skimming the polar face, then out over the rim
    h.rotation.x = Math.PI / 2; h.position.set(0, -40, 2000 - 330);
    h.userData.u.uSunI.value = 2.2;
    // the Sun stands off to one side, seen through the filters
    st.sky = { sun: V(-0.5, 0.24, -0.83).normalize(), r: 0.07, gain: 0.12, k: 0.45, cor: 0.6, warm: 0.7 };
    st.keyDir = V(-0.6, 0.6, 0.5).normalize();
    mis.root.position.set(0, 80, -1340); mis.root.rotation.y = 0.9;
    const glint = glow([1, 0.95, 0.85], 60, 1.2); mis.root.add(glint);
    on(st, (dt, t) => { const d = g.m.p.z + 1340; glint.scale.setScalar(Math.max(8, d * 0.06)); glint.material.uniforms.uK.value = clamp(d / 400, 0, 1.2) * (0.8 + 0.2 * Math.sin(t * 6)); });
    st.craft = await A.scooter(); st.root.add(st.craft.root); st.dust = 200;
    st.cues.seen = v => v.flash(0.08);
    return st;
  }
  h.position.set(-7000, -6000, -16000); h.rotation.set(0.2, 0.8, 0);
  st.craft = await A.scooter(); st.root.add(st.craft.root);
  const dish = part(mis.body, 'dish');
  if (k === 'push') { st.craft.root.position.set(0, 0, 12.2); st.shadow = 25; return st; }
  st.craft.root.position.set(5, 5.5, -1); st.craft.root.rotation.set(0.3, 2, 0);
  st.lamps.push({ follow: true, p: V(0.5, 0.8, 0), c: [1, 0.95, 0.9], i: 14, d: 25 });
  const jet = glow([0.7, 0.4, 1], 4, 0); jet.position.fromArray(BOMB.rcs); mis.body.add(jet);
  let jt = 0, loose = false;
  st.cues.thrust = v => { jt = 5; v.shake(0.4); };
  st.cues.cut = v => { const t = g.tasks.filter(t => t.done).at(-1); if (t) { v.burst(V(t.x, t.y, t.z), [1, 0.7, 0.3], 50); if (t.id === 'feed') loose = true; } };
  for (const t of g.tasks) if (t.id !== 'hold') { const s = glow([1, 0.6, 0.2], 0.8, 0.8); s.position.set(t.x, t.y, t.z); st.root.add(s); on(st, () => { s.visible = g.open(t); }); }
  on(st, (dt, t) => { jt = Math.max(0, jt - dt); jet.material.uniforms.uK.value = jt > 0 ? 1.5 + Math.random() : 0; if (loose) { dish.rotation.y += dt * 0.2; dish.rotation.z = Math.min(0.6, dish.rotation.z + dt * 0.1); } });
  return st;
}

export function eclipseSet(g) {
  const burn = g.m.kind === 'burn';
  const st = space(burn ? [0.42, -0.1, -1] : [0, 0, -1], { r: burn ? 0.17 : 0.16, gain: 0.5, prom: 1 });
  const h = hull(st, 1); h.userData.u.uHeat.value = 0.02;
  if (burn) { st.sky.k = 0.5; st.sky.cor = 0.5; st.sky.warm = 0.8; h.position.set(150000, 50000, -330000); h.rotation.set(0.3, 1.9, 0); h.userData.u.uHeat.value = 0.03; } else { h.position.set(0, 0, -58000); h.rotation.y = Math.PI; }
  st.craft = A.craft('endeavour'); st.root.add(st.craft.root); st.shadow = 90;
  st.keyDir = burn ? V(0.8, 0.45, 0.25).normalize() : V(0.3, 0.5, -1).normalize(); st.keyK = burn ? 1.3 : 0.5;
  if (burn) { st.craft.root.rotation.set(0.2, 1.25, 0); st.fill = 1.1; st.dust = 900; }
  return st;
}

// A glowing ribbon along a path, rebuilt each frame. Used for the tunnel Rama bores through the corona.
function ribbon(n, frag, uniforms = {}) {
  const g = new THREE.BufferGeometry(), P = new Float32Array((n + 1) * 6), T = new Float32Array((n + 1) * 4), I = [];
  for (let i = 0; i <= n; i++) { T.set([i / n, -1, i / n, 1], i * 4); if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: E.uTime, tNoise: E.tNoise, tCloud: E.tCloud, uA: U(0), ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: COMMON + 'uniform float uTime, uA; uniform sampler2D tNoise, tCloud; varying vec2 vUv;\n' + frag }));
  m.frustumCulled = false; m.userData.own = true; m.renderOrder = 10;
  const a = V(), b = V(), d = V(), s = V();
  m.userData.set = (at, w) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n; at(u, a); at(u + 0.01, b); d.subVectors(b, a); s.crossVectors(d, a).normalize().multiplyScalar(w(u));
      P.set([a.x - s.x, a.y - s.y, a.z - s.z, a.x + s.x, a.y + s.y, a.z + s.z], i * 6);
    }
    g.attributes.position.needsUpdate = true;
  };
  return m;
}

export function sunSet(g) {
  const st = space(SUN_DIR, { r: SUN_R, gain: 0.25, prom: 1 });
  st.sky.k = 0.32; st.sky.cor = 0.4; st.sky.warm = 1; st.bloom = 0.06;
  const m = g.m, root = new THREE.Group(); st.root.add(root);
  const sun = V(...SUN_DIR).normalize();
  const bar = mesh(new THREE.CylinderGeometry(5, 5, 26, 16).rotateZ(Math.PI / 2), lamp(9, 8, 7), 0, 0, 0, root);
  const halo = glow([1, 0.9, 0.8], 120, 0.6); root.add(halo);
  const glint = glow([1, 0.95, 0.85], 90, 0); root.add(glint);
  // the mirror cocoon: black sky above, the Sun's face below
  const shell = mesh(new THREE.SphereGeometry(38, 64, 40), new THREE.ShaderMaterial({
    uniforms: { uTime: E.uTime, uA: U(0), tNoise: E.tNoise, uSun: U(sun), uR: U(SUN_R) }, transparent: true,
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: COMMON + BRDF + `uniform float uTime, uA, uR; uniform vec3 uSun; uniform sampler2D tNoise; varying vec3 vN; varying vec3 vW;
void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, n);
  Surf S = surf(vec3(.95, .93, .9), .08, 1.); // a perfect conductor
  // the Sun lies just beside the cocoon, so it fills much of the lower hemisphere
  vec3 L = normalize(uSun - normalize(vW) + vec3(0., 0., .45));
  float c = acos(clamp(dot(R, L), -1., 1.));
  float g = texture2D(tNoise, R.xy * 2. + uTime * .01).g;
  vec3 col = vec3(1., .72, .4) * smoothstep(.75, .6, c) * (4. + 3. * g) + vec3(1., .5, .2) * exp(-c * 1.6) * 1.2;
  col = col * envBrdf(S, dot(n, V)) + min(ggx(S, n, V, L), vec3(20.));
  col += vec3(.03, .03, .04) + vec3(1., .7, .45) * pow(clamp(1. - dot(n, V), 0., 1.), 3.) * 2.;
  gl_FragColor = vec4(safe3(col), uA); }`,
  }), 0, 0, 0, root);
  const tube = ribbon(64, `void main(){ float x = abs(vUv.y), u = vUv.x;
  float n = texture2D(tNoise, vec2(u * 3. + uTime * .08, vUv.y * .3)).g, n2 = texture2D(tCloud, vec2(u * 2. - uTime * .03, vUv.y * .5)).r;
  float wall = exp(-sq((x - .62 - (n2 - .5) * .2) * 5.)), core = exp(-x * x * 6.) * .25;
  float k = (wall * (.5 + n) + core) * smoothstep(1., .2, u) * smoothstep(0., .04, u) * smoothstep(1., .85, x);
  gl_FragColor = vec4(mix(vec3(.6, .75, 1.), vec3(1., .75, .5), u) * k * uA * .7, 1.); }`);
  st.root.add(tube);
  const feeds = [0, 1, 2, 3, 4].map(i => { const f = ribbon(24, `uniform float uI; void main(){ float x = abs(vUv.y), u = vUv.x;
  float n = texture2D(tNoise, vec2(u * 2.5 - uTime * .5 + uI, vUv.y * .25 + uI * .3)).g;
  float k = exp(-x * x * 5.) * smoothstep(.25, .8, n + .25 * u) * smoothstep(0., .25, u) * smoothstep(1., .9, u);
  gl_FragColor = vec4(mix(vec3(1., .45, .15), vec3(1., .8, .5), u) * k * uA * 1.3, 1.); }`, { uI: U(i * 0.37) }); st.root.add(f); return f; });
  const S2 = { haze: 0, cocoon: 0, stretch: 0, tube: 0, feed: 0, depart: 0 }, C = { ...S2 };
  for (const k in S2) st.cues[k] = v => { S2[k] = 1; if (k === 'cocoon') v.flash(0.25); if (k === 'depart') v.flash(0.15); };
  const P = (u, o = V()) => { const p = phoenixAt(u); return o.set(p.x, p.y, p.z); };
  const haze = glow([1, 0.7, 0.5], 160, 0); root.add(haze);
  let gone = 0;
  on(st, (dt, t, v) => {
    for (const k in S2) C[k] = lerp(C[k], S2[k], 1 - Math.exp(-1.5 * dt));
    if (S2.depart) gone += dt * 0.04;
    const u = m.pu + gone, p = P(u), d = P(u + 0.01).sub(p).normalize();
    root.position.copy(p); root.quaternion.setFromUnitVectors(V(1, 0, 0), d); root.updateMatrixWorld(true);
    const flick = 1 - C.haze * 0.6 * Math.abs(noise1(t * 14, 2));
    bar.visible = C.cocoon < 0.6; bar.position.y = noise1(t * 20, 1) * C.haze * 3; bar.material.color.setRGB(9 * flick, 8 * flick, 7 * flick);
    haze.material.uniforms.uK.value = C.haze * (1 - C.cocoon) * 0.5 * flick;
    shell.material.uniforms.uA.value = C.cocoon; shell.visible = C.cocoon > 0.02;
    const k = 0.4 + C.cocoon * 0.6; shell.scale.set(k * (1 + C.stretch * 1.1), k * (1 - C.stretch * 0.2), k * (1 - C.stretch * 0.2));
    halo.material.uniforms.uK.value = (0.45 + C.feed * 0.3) * (C.cocoon > 0.5 ? 0.6 : flick);
    halo.scale.setScalar(110 + C.cocoon * 90);
    glint.material.uniforms.uK.value = C.cocoon * (1.2 + 0.3 * Math.sin(t * 3)); glint.position.copy(root.worldToLocal(p.clone().add(V(0, -14, 26))));
    tube.visible = C.tube > 0.02; tube.material.uniforms.uA.value = C.tube;
    if (tube.visible) tube.userData.set((f, o) => P(u + 0.03 - f * 0.75, o), f => 55 + f * 70);
    const B = v.bolts;
    if (C.stretch > 0.02 && C.depart < 0.5) for (let i = -4; i <= 4; i++) { // field lines bending round the cocoon
      if (!i) continue; let prev = null;
      for (let j = 0; j <= 20; j++) { const x = (j / 20 - 0.5) * 420, y = i * 16 + Math.sign(i) * 40 * Math.exp(-x * x / 5000) / (1 + Math.abs(i) * 0.4); const q = root.localToWorld(V(x, y, 0)); if (prev) B.seg(prev, q, 3, [0.5, 0.8, 1], 0.35 * C.stretch * Math.sin(j / 20 * Math.PI) * (0.6 + 0.4 * Math.sin(j * 0.8 - t * 5 + i))); prev = q; }
    }
    feeds.forEach((f, i) => {
      const a = C.feed * (1 - C.depart); f.visible = a > 0.02; f.material.uniforms.uA.value = a; if (!f.visible) return;
      const q = sunward(u + (i - 2) * 0.07, 0.42), base = V(q.x, q.y, q.z), side = d.clone().multiplyScalar((i - 2) * 25);
      f.userData.set((s, o) => o.lerpVectors(base, p, s).addScaledVector(side, Math.sin(s * Math.PI) * 1.5 + Math.sin(s * 7 + t * 2 + i) * 0.3 * (1 - s)), s => 26 * (1 - s) + 6);
    });
  });
  return st;
}
