// Ambient life and loose dynamic props.
import * as THREE from 'three';
import { Kit, col, mixc } from './kit.js';
import { worldMat, G } from './mat.js';
import * as P from './props.js';
import * as I from '../island.js';
import { ZONES } from '../content.js';
import { rng, TAU, lerp, clamp, sstep } from '../util.js';

const mesh = (fn, mat = worldMat(), shadow = true) => { const k = new Kit(); fn(k); const m = new THREE.Mesh(k.geometry(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; };

export function oddityGeo(id) {
  const k = new Kit();
  if (id === 'boot') {
    k.mat('#5a3a24', 'skin', { r: 0.5, s: 3 }); k.cyl(0, 0.08, -0.08, 0.1, 0.11, 0.36, 12); k.box(0, 0.1, 0.04, 0.19, 0.16, 0.42, 0.07, { steps: 2 });
    k.mat('#2a1e18', 'flat').box(0, 0.025, 0.04, 0.21, 0.05, 0.45, 0.02); k.mat('#1a120c').disc(0, 0.445, -0.08, 0.09, 12);
    k.mat('#d8c8a0', 'rope'); for (let i = 0; i < 4; i++) k.box(0, 0.2 + i * 0.055, 0.025, 0.1, 0.015, 0.02);
    k.mat('#4a8a3a', 'leaf').tube([[0.05, 0.45, -0.1], [0.14, 0.4, -0.05], [0.13, 0.2, 0.0]], 0.02, 5, { sq: 0.4 });
  } else if (id === 'chest') return chestGeo(1);
  else {
    k.mat('#ffd21a', 'flat', { r: 0.3 }); k.ball(0, 0.16, 0, 0.2, 0.16, 0.25, 14); k.ball(0, 0.38, 0.1, 0.14, 0.14, 0.14, 14); k.limb([0, 0.2, -0.18], [0, 0.3, -0.28], 0.08, 0.02, 8);
    k.mat('#ff7a1a', 'flat', { r: 0.3 }).ball(0, 0.36, 0.25, 0.07, 0.025, 0.07, 10);
    k.mat('#111', 'flat', { r: 0.1 }); for (const s of [1, -1]) k.ball(s * 0.07, 0.42, 0.21, 0.022, 0.026, 0.02, 8);
    k.mat('#1e2a48', 'cloth', { s: 5 }); k.push(0, 0.5, 0.08); k.ball(0, 0, 0, 0.2, 0.07, 0.11, 12); k.mat('#f0c040', 'metal', { m: 1, r: 0.3 }).torus(0, -0.01, 0, 0.13, 0.012, 14, 4); k.pop();
  }
  return k.geometry();
}
export function chestGeo(s = 1, c = '#8a5a30') {
  const k = new Kit(); k.push(0, 0, 0, 0, 0, 0, s);
  k.mat(c, 'planks', { s: 2 }).box(0, 0.17, 0, 0.6, 0.34, 0.4, 0.02);
  k.push(0, 0.34, 0, Math.PI / 2); const arc = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; arc.push([Math.cos(a) * 0.2, Math.sin(a) * 0.14]); } k.extrude(arc, 0.6); k.pop();
  k.mat('#e0b040', 'metal', { m: 1, r: 0.3 }); for (const x of [-0.22, 0.22]) { k.box(x, 0.17, 0, 0.05, 0.35, 0.42); k.push(x, 0.34, 0, Math.PI / 2); k.extrude(arc.map(p => [p[0] * 1.05, p[1] * 1.08]), 0.05); k.pop(); }
  k.box(0, 0.34, 0, 0.63, 0.04, 0.43); k.box(0, 0.3, 0.215, 0.09, 0.12, 0.03, 0.01);
  k.pop(); return k.geometry();
}

export function pickupGeos() {
  const out = {};
  let k = new Kit(); k.push(0, 0, 0, 0, Math.PI / 2); k.mat('#ffc531', 'metal', { m: 1, r: 0.25, e: 0.35 }); k.turned([[0, -0.025], [0.13, -0.025], [0.15, -0.012], [0.15, 0.012], [0.13, 0.025], [0, 0.025]], 14);
  k.mat('#ffe58a', 'metal', { m: 1, r: 0.2, e: 0.5 }); for (const s of [1, -1]) { k.torus(0, s * 0.026, 0, 0.1, 0.012, 14, 4); k.ball(0, s * 0.026, 0, 0.05, 0.012, 0.03, 8); } k.pop(); out.coin = k.geometry();
  // healing pickup: a coconut cooler
  k = new Kit(); k.mat('#6aa83a', 'skin', { r: 0.5, s: 3 }).ball(0, 0, 0, 0.2, 0.22, 0.2, 12, { t1: 0.78 }); k.mat('#fff8e8', 'flat', { r: 0.4 }).disc(0, 0.168, 0, 0.128, 12);
  k.mat('#ff4a6a', 'flat').tube([[0.03, 0.1, 0], [0.06, 0.32, 0], [0.14, 0.38, 0]], 0.015, 5);
  k.mat('#ffffff', 'flat', { e: 0.6, r: 0.4 }).ball(0, 0, 0.17, 0.11, 0.11, 0.05, 10); k.mat('#ff3048', 'flat', { e: 1.2 }); k.box(0, 0, 0.222, 0.13, 0.045, 0.02); k.box(0, 0, 0.222, 0.045, 0.13, 0.02); out.heal = k.geometry();
  k = new Kit(); k.mat('#b8864a', 'cloth', { s: 4 }).lathe([[0.001, -0.25], [0.2, -0.22], [0.27, -0.05], [0.2, 0.12], [0.08, 0.2], [0.14, 0.3], [0.1, 0.31]], 12); k.mat('#e8402a', 'rope', { s: 6 }).torus(0, 0.19, 0, 0.09, 0.025, 10, 5);
  k.mat('#ffc531', 'metal', { m: 1, r: 0.25, e: 0.6 }).ball(0, -0.04, 0.25, 0.09, 0.09, 0.03, 10); out.purse = k.geometry();
  k = new Kit(); k.mat('#e0a83a', 'metal', { m: 1, r: 0.3 }).rod([0, 0, -0.02], [0, 0, 0.02], 0.007, 0.007, 6); out.shell = k.geometry();
  return out;
}

export class Life {
  constructor(scene, world, q = 1) {
    this.scene = scene; this.R = rng(31); const R = this.R; this.t = 0;
    this.group = new THREE.Group(); scene.add(this.group);
    // ---- gulls
    const body = mesh(k => { k.mat('#f6f6f2', 'flat', { r: 0.7 }).ball(0, 0, 0, 0.13, 0.12, 0.36, 8); k.ball(0, 0.07, 0.3, 0.09, 0.09, 0.1, 8); k.mat('#f0a020').rod([0, 0.06, 0.38], [0, 0.04, 0.52], 0.03, 0.005, 5); k.mat('#c8ccd0').slab([[-0.3, 0], [-0.55, 0.02], [-0.55, -0.02]], 0.16); }, worldMat(), false).geometry;
    const wing = s => mesh(k => { k.mat((x, y, z, u) => mixc('#e8ecf0', '#40464e', sstep(0.7, 0.85, u)), 'flat', { r: 0.8 }); k.sheet(5, 1, (u, v) => [s * u * 0.85, Math.sin(u * 3) * 0.08, lerp(0.14, -0.02, u) - v * lerp(0.32, 0.08, u) - u * 0.12]); }).geometry;
    const wl = wing(1), wr = wing(-1);
    this.gulls = [];
    for (let i = 0; i < Math.round(9 * Math.max(q, 0.5)); i++) {
      const g = new THREE.Group(), a = new THREE.Mesh(wl, worldMat()), b = new THREE.Mesh(wr, worldMat()); g.add(new THREE.Mesh(body, worldMat()), a, b); g.scale.setScalar(1.5);
      this.group.add(g); this.gulls.push({ g, a, b, r: R.range(18, 55), h: R.range(12, 26), sp: R.range(0.08, 0.16) * R.sign(), ph: R() * 6, cx: R.range(-15, 15), cz: R.range(-5, 30) });
    }
    // ---- marker buoys along each depth boundary off the home shore
    const bgeo = mesh(k => { k.mat('#ffffff', 'flat', { r: 0.4 }).lathe([[0.001, -0.5], [0.5, -0.3], [0.6, 0.1], [0.45, 0.5], [0.15, 0.7]], 10); k.mat('#333', 'metal', { m: 0.5, r: 0.5 }).cyl(0, 0.6, 0, 0.06, 0.05, 1.3, 6); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.rod([Math.cos(a) * 0.4, 0.45, Math.sin(a) * 0.4], [0, 1.6, 0], 0.03, 0.03, 4); } k.mat('#ffffff', 'flat', { e: 2.5 }).ball(0, 2.0, 0, 0.16, 0.16, 0.16, 8); k.cyl(0, 1.2, 0, 0.25, 0.25, 0.3, 8); }).geometry;
    this.buoys = [];
    for (let z = 1; z < 5; z++) for (let i = 0; i < 2; i++) {
      const a = (i ? 1 : -1) * (0.55 + z * 0.12) + 0.05; let off = ZONES[z].from;
      for (let j = 0; j < 12; j++) { const [x, zz] = I.polar(a, off); if (I.depthAt(x, zz) >= ZONES[z].from) break; off += 1; }
      const [x, zz] = I.polar(a, off); this.buoys.push({ x, z: zz, zone: z, ph: R() * 6, s: 0.55 + z * 0.2 });
    }
    this.buoyMesh = new THREE.InstancedMesh(bgeo, worldMat(), this.buoys.length); this.buoyMesh.frustumCulled = false;
    this.buoys.forEach((b, i) => this.buoyMesh.setColorAt(i, new THREE.Color(ZONES[b.zone].color)));
    this.group.add(this.buoyMesh); this.M4 = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3();

    // ---- boats
    this.dinghy = mesh(k => P.rowboat(k, '#e8a02a', '#fff4dc')); this.dinghy.position.copy(world.moor); this.dinghy.rotation.y = 0.2; this.group.add(this.dinghy);
    this.sail = mesh(k => this.sailboat(k), worldMat(), false); this.group.add(this.sail);
    this.sail2 = mesh(k => this.sailboat(k, '#e8604a', '#2a5a8a'), worldMat(), false); this.group.add(this.sail2);

    // ---- beach crabs
    const cg = mesh(k => { k.mat('#f0603a', 'skin', { r: 0.4 }).ball(0, 0.08, 0, 0.13, 0.06, 0.1, 8); for (const s of [1, -1]) { k.ball(s * 0.13, 0.1, 0.1, 0.045, 0.04, 0.05, 6); for (let i = 0; i < 3; i++) k.rod([s * 0.1, 0.07, -0.05 + i * 0.05], [s * 0.2, 0, -0.07 + i * 0.07], 0.012, 0.006, 3); k.mat('#111').ball(s * 0.04, 0.16, 0.07, 0.018, 0.018, 0.018, 5); k.mat('#f0603a', 'skin', { r: 0.4 }); } }).geometry;
    this.crabs = Array.from({ length: q < 0.7 ? 3 : 7 }, (_, i) => { const m = new THREE.Mesh(cg, worldMat()); m.castShadow = true; this.group.add(m); const a = -0.9 + i * 0.33; return { m, a, home: a, off: -R.range(1, 3), dir: 1, wait: R() * 3, run: 0 }; });

    // ---- lighthouse beam
    const bg = new THREE.CylinderGeometry(0.6, 9, 120, 20, 1, true); bg.translate(0, -60, 0); bg.rotateZ(Math.PI / 2);
    this.beamMat = new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vU; varying vec3 vN; varying vec3 vV; void main(){ vU = position.x / 120.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uA; varying float vU; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(vec3(1.0, 0.85, 0.55) * f * (1.0 - vU) * (1.0 - vU) * uA, 1.0); }' });
    this.beam = new THREE.Group(); this.beam.position.copy(world.lamp); const b1 = new THREE.Mesh(bg, this.beamMat), b2 = new THREE.Mesh(bg, this.beamMat); b2.rotation.y = Math.PI; b1.frustumCulled = b2.frustumCulled = false; this.beam.add(b1, b2); this.beam.renderOrder = 7; this.group.add(this.beam);

    // ---- flag on the pier head
    const fk = new Kit(); fk.mat('#eeeeee', 'wood').cyl(0, 0, 0, 0.05, 0.035, 4.2, 6); const pole = new THREE.Mesh(fk.geometry(), worldMat()); pole.position.set(I.PIER.x + I.PIER.headW / 2 - 0.3, I.PIER.y, I.PIER.z1 - 0.3); pole.castShadow = true; this.group.add(pole);
    const fl = new THREE.PlaneGeometry(1.5, 0.9, 10, 4); fl.translate(0.75, 0, 0); this.flagBase = fl.attributes.position.array.slice();
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 80; const c = cv.getContext('2d'); c.fillStyle = '#1f6f78'; c.fillRect(0, 0, 128, 80); c.fillStyle = '#ffcf3a'; c.beginPath(); c.ellipse(70, 40, 30, 17, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(45, 40); c.lineTo(22, 22); c.lineTo(22, 58); c.fill(); c.fillStyle = '#1f6f78'; c.beginPath(); c.arc(84, 35, 4, 0, 7); c.fill();
    const ft = new THREE.CanvasTexture(cv); ft.colorSpace = THREE.SRGBColorSpace;
    this.flag = new THREE.Mesh(fl, new THREE.MeshStandardMaterial({ map: ft, side: THREE.DoubleSide, roughness: 0.9 })); this.flag.position.set(0, 3.7, 0); this.flag.rotation.y = -0.5; pole.add(this.flag);

    // ---- leaping background fish
    this.leapers = []; this.leapT = 2;
    this.leapGeo = mesh(k => P.simpleFish(k, 0, 0, 0, 0.7, 0, 0, '#5a90c0'), worldMat(), false).geometry;
    // ---- shadow blobs for the hooked mystery and cruising shoals
    const sg = new THREE.CircleGeometry(1, 16); sg.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: G.uTime, uA: { value: 0.5 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT, uA; varying vec2 vP; void main(){ vec2 p = vP; p.x += sin(uT * 12.0 + p.y * 4.0) * 0.08 * (0.5 - p.y * 0.5); float body = length(vec2(p.x * 2.6, p.y * 1.15 + -0.15)); float tail = max(abs(p.x) * 2.2 - (-p.y - 0.45) * 1.6, max(p.y + 0.45, -p.y - 1.0)); float a = (1.0 - smoothstep(0.6, 1.0, body)) + (1.0 - smoothstep(-0.05, 0.1, tail)) * 0.8; gl_FragColor = vec4(0.02, 0.08, 0.14, min(a, 1.0) * uA); }' });
    this.shadowGeo = sg;
    this.shoal = new THREE.InstancedMesh(sg, this.shadowMat, 24); this.shoal.frustumCulled = false; this.shoal.renderOrder = 3; this.shoal.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shoalFish = Array.from({ length: 24 }, () => ({ a: R.range(-1.3, 1.3), off: R.range(5, 16), ph: R() * 6, s: R.range(0.3, 0.6) }));
    this.group.add(this.shoal);
  }
  sailboat(k, c1 = '#ffffff', c2 = '#c8402f') {
    k.push(0, 0, 0, 0, 0, 0, 2.2); P.rowboat(k, c2, '#f4f0e6'); k.mat('#f4f0e6', 'wood').box(0, 0.75, -0.3, 1.3, 0.1, 2.6); k.box(0, 1.0, -0.4, 0.8, 0.45, 1.1, 0.05); k.pop();
    k.mat('#8a6a48', 'wood').cyl(0, 1.5, 0.8, 0.12, 0.07, 11, 6); k.rod([0, 3, 0.8], [0, 3, -3.6], 0.07, 0.07, 5);
    k.mat((x, y) => (Math.floor(y / 1.6) % 3 === 0 ? col(c2) : col(c1)), 'cloth'); k.sheet(4, 10, (u, v) => [Math.sin(u * 3.14) * 0.6 * (1 - v), 3.1 + v * 9, 0.7 - u * 4.2 * (1 - v)]);
    k.mat(c1, 'cloth'); k.sheet(3, 6, (u, v) => [Math.sin(u * 3.14) * 0.5 * (1 - v), 2.6 + v * 8.5 + u * 0.3, lerp(1.2, 4.6, u) * (1 - v) + 1.0 * v]);
  }
  makeShadow() { const m = new THREE.Mesh(this.shadowGeo, this.shadowMat.clone()); m.material.uniforms.uT = G.uTime; m.renderOrder = 3; return m; }

  update(dt, cam, player, fx, sea, glow) {
    this.t += dt; const t = this.t, R = this.R;
    for (const b of this.gulls) {
      const a = b.ph + t * b.sp, x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r;
      b.g.position.set(x, b.h + Math.sin(t * 0.5 + b.ph) * 2, z); b.g.rotation.set(0, Math.atan2(-Math.sin(a) * b.sp, Math.cos(a) * b.sp), Math.sign(b.sp) * 0.35);
      const glide = sstep(0.2, 0.6, Math.sin(t * 0.4 + b.ph * 3)), f = Math.sin(t * 9 + b.ph) * 0.6 * (1 - glide) + 0.12;
      b.a.rotation.z = f; b.b.rotation.z = -f;
    }
    this.buoys.forEach((b, i) => { this.E.set(Math.sin(t * 1.3 + b.ph) * 0.12, b.ph, Math.cos(t * 1.1 + b.ph) * 0.12); this.M4.compose(this.V.set(b.x, Math.sin(t * 1.5 + b.ph) * 0.12, b.z), this.Q.setFromEuler(this.E), this.S.setScalar(b.s)); this.buoyMesh.setMatrixAt(i, this.M4); });
    this.buoyMesh.instanceMatrix.needsUpdate = true;
    this.dinghy.position.y = -0.25 + Math.sin(t * 1.4) * 0.05; this.dinghy.rotation.z = Math.sin(t * 1.1) * 0.05; this.dinghy.rotation.x = Math.sin(t * 0.9) * 0.02;
    [[this.sail, 190, 0.012, 0.3], [this.sail2, 260, -0.008, -0.6]].forEach(([s, r, sp, ph]) => { const a = ph + t * sp; s.position.set(Math.sin(a) * r, -0.6 + Math.sin(t + ph) * 0.15, Math.cos(a) * r); s.rotation.set(0, a + (sp > 0 ? Math.PI / 2 : -Math.PI / 2), 0.1 * Math.sign(sp) + Math.sin(t * 0.8) * 0.03); });
    for (const c of this.crabs) {
      const [x, z] = I.polar(c.a, c.off); let moving = false;
      const pd = player ? Math.hypot(player.x - x, player.z - z) : 99;
      if (pd < 4 && c.run <= 0) { c.run = 1.2; c.dir = Math.sign(c.a - I.angOf(player.x, player.z)) || 1; }
      if (c.run > 0) { c.run -= dt; c.a += (c.dir * dt * (pd < 5 ? 3 : 0.8)) / 30; moving = true; if (Math.abs(c.a - c.home) > 0.25) c.dir = -Math.sign(c.a - c.home); }
      else if ((c.wait -= dt) < 0) { c.wait = R.range(1, 4); c.run = R.range(0.5, 1.5); c.dir = R.sign(); }
      c.m.position.set(x, I.height(x, z) + (moving ? Math.abs(Math.sin(t * 30)) * 0.02 : 0), z); c.m.rotation.y = c.a + Math.PI;
    }
    this.beam.rotation.y = t * 0.5; this.beamMat.uniforms.uA.value = clamp((glow - 0.9) * 0.22, 0, 0.4); this.beam.visible = glow > 0.95;
    const fp = this.flag.geometry.attributes.position;
    for (let i = 0; i < fp.count; i++) { const x = this.flagBase[i * 3], y = this.flagBase[i * 3 + 1]; fp.setZ(i, Math.sin(x * 4 - t * 7 + y * 2) * 0.12 * x); fp.setY(i, y - x * 0.06); }
    fp.needsUpdate = true; this.flag.geometry.computeVertexNormals();
    // shoals
    this.shoalFish.forEach((f, i) => { const grp = i >> 2, a = f.a * 0.15 + (grp - 2.5) * 0.4 + Math.sin(t * 0.05 + grp) * 0.25 + t * 0.004, off = 6 + (grp % 3) * 4 + (f.off - 10) * 0.2; const [x, z] = I.polar(a + Math.sin(t + f.ph) * 0.004, off); const dir = Math.cos(t * 0.05 + grp) > 0 ? 1 : -1; this.E.set(0, a + (dir * Math.PI) / 2, 0); this.M4.compose(this.V.set(x, 0.03, z), this.Q.setFromEuler(this.E), this.S.setScalar(f.s)); this.shoal.setMatrixAt(i, this.M4); });
    this.shoal.instanceMatrix.needsUpdate = true; this.shadowMat.uniforms.uA.value = 0.32;
    // leapers
    this.leapT -= dt;
    if (this.leapT < 0 && fx) {
      this.leapT = R.range(1.5, 4.5);
      const a = (player ? I.angOf(player.x, player.z) : 0) + R.range(-0.7, 0.7), [x, z] = I.polar(a, R.range(14, 45));
      let L = this.leapers.find(l => !l.on); if (!L && this.leapers.length < 4) { L = { m: new THREE.Mesh(this.leapGeo, worldMat()) }; this.group.add(L.m); this.leapers.push(L); }
      if (L) { Object.assign(L, { on: true, x, z, t: 0, dir: R() * TAU, s: R.range(0.8, 1.8) }); L.m.visible = true; L.m.scale.setScalar(L.s); fx.splash(x, z, 0.5 * L.s); sea.ripple(x, z, 0.8); }
    }
    for (const L of this.leapers) if (L.on) {
      L.t += dt / 0.9; const u = L.t, d = u * 2.5 * L.s; L.m.position.set(L.x + Math.sin(L.dir) * d, Math.sin(u * Math.PI) * 1.4 * L.s - 0.2, L.z + Math.cos(L.dir) * d); L.m.rotation.set(lerp(-1, 1, u), L.dir, 0, 'YXZ');
      if (u >= 1) { L.on = false; L.m.visible = false; fx?.splash(L.m.position.x, L.m.position.z, 0.6 * L.s); sea?.ripple(L.m.position.x, L.m.position.z, 1); }
    }
  }
  reset() { this.t = 0; this.R = rng(31); this.leapT = 1; for (const L of this.leapers) { L.on = false; L.m.visible = false; } }
}
