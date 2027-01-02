// Turns a layout into a lit three.js scene.
import * as THREE from './three.js';
import { model, instance, Batch } from './kit.js';
import { material, useMaterial, U } from './materials.js';
import { faceEdges } from './edges.js';
import { dressUp, clutterProps, trim } from './dressing.js';
import { ALBEDO } from './baked.js';
import { terrain, water, grass } from './ground.js';
import { pack } from './assets.js';
import { setRelief, RELIEF } from '../world.js';
import { lookFor } from '../looks.js';
import { rng, fbm, clamp } from '../util.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export async function loadRelief() { if (!RELIEF.n) { try { setRelief(await pack('relief.bin')); } catch (e) { console.warn(e); } } }

function prim(it) {
  const g = new THREE.BoxGeometry(it.w, it.h, it.d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [it.d, it.h] : Math.abs(n.getY(i)) > 0.5 ? [it.w, it.d] : [it.w, it.h];
    uv.setXY(i, uv.getX(i) * a / it.tile, uv.getY(i) * b / it.tile);
  }
  const c = new THREE.Color(it.tint ?? 0xffffff), col = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) col.set([c.r, c.g, c.b, 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('edge', new THREE.BufferAttribute(faceEdges(g.attributes.position.array, g.attributes.normal.array, uv.array, g.index.array), 4));
  return g;
}

// Teeth of rock hanging from a cavern roof.
function teeth(e, L, n) {
  const r = rng(L.seed + 5), P = [], T = [], C = [], I = [], c = new THREE.Color(e.tint ?? 0xffffff);
  for (let i = 0; i < n; i++) {
    let x, y, z, len;
    if (e.k === 'cavern') { const a = r() * 6.283, v = r.range(0.45, 0.9), k = Math.cos(v * 1.5708) ** 0.6 * 0.95; x = Math.cos(a) * e.rx * k; z = Math.sin(a) * e.rz * k; y = -4 + Math.sin(v * 1.5708) * e.h + 6; len = r.range(8, 20); }
    else { const d = r.range(e.from, e.to), a = r.range(0.8, 2.3), cx = L.course.cx(clamp(d, 0, L.course.len)); x = cx + Math.cos(a) * e.w; z = -d; y = L.height(cx, z) + Math.sin(a) * e.h + 1.5; len = r.range(2, 4.5); }
    const R = len * r.range(0.12, 0.2), o = P.length / 3, N = 7;
    for (let j = 0; j <= 3; j++) for (let k = 0; k <= N; k++) {
      const a = (k % N) / N * 6.283, rr = R * (1 - j / 3) ** 1.2 * (0.8 + 0.4 * ((k * 7 + i) % 5) / 5);
      P.push(x + Math.cos(a) * rr, y - len * j / 3, z + Math.sin(a) * rr); T.push(k / N * 2, j * len / 18); C.push(c.r, c.g, c.b, 0.5 + j * 0.15);
    }
    for (let j = 0; j < 3; j++) for (let k = 0; k < N; k++) { const a = o + j * (N + 1) + k, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  g.computeVertexNormals();
  // wind outward
  const nrm = g.attributes.normal; if (nrm.getX(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
  return g;
}

// The colour of the light the ground throws back.
function groundColour(L) {
  const g = L.ground; if (!g || L.indoor) return undefined;
  if (L.snowy || g.a === 'snow') return new THREE.Color(0.7, 0.72, 0.78);
  if (L.high) return new THREE.Color(0.4, 0.38, 0.35);
  const a = ALBEDO[g.a || 'snow'], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1, c = new THREE.Color(...a).multiplyScalar(0.25 / l);
  return c.multiply(new THREE.Color(g.tintA ?? 0xffffff)).lerp(new THREE.Color(0.25, 0.25, 0.25), 0.4);
}

// Rock seen from inside: a grid of points wrapped into a cavern, a shaft or a tunnel.
function shell(e, L, seg) {
  const nu = seg, nv = e.k === 'cavern' ? seg >> 1 : Math.min(160, Math.ceil((e.k === 'tube' ? e.to - e.from : e.y1 - e.y0) / 4));
  const P = [], T = [], C = [], I = [], c = new THREE.Color(e.tint ?? 0xffffff);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv; let x, y, z, tu, tv, ao = 1;
    if (e.k === 'cavern') {
      const a = u * Math.PI * 2, el = v * 1.5708, ca = Math.cos(a), sa = Math.sin(a);
      const n = fbm(ca * 2 + 5, sa * 2 + v * 4, 11, 4) - 0.5, k = (1 + n * 0.35) * Math.max(0, Math.cos(el)) ** 0.6;
      x = ca * e.rx * k; z = sa * e.rz * k; y = -4 + Math.sin(el) * e.h * (1 + n * 0.3); tu = u * (e.rx + e.rz) * 3.14 / 10; tv = v * e.h * 1.4 / 10; ao = 1 - v * 0.5;
    } else if (e.k === 'well') {
      const a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); y = e.y0 + (e.y1 - e.y0) * v;
      const n = fbm(ca * 1.5 + 5 + y * 0.01, sa * 1.5 + y * 0.03, 7, 4) - 0.5, r = e.r * (1 + n * 0.3);
      x = e.x + ca * r; z = e.z + sa * r; tu = u * e.r * 6.28 / 8; tv = y / 8; ao = 0.7 + n;
    } else {
      const d = e.from + (e.to - e.from) * v, a = -0.15 + u * (Math.PI + 0.3), K = L.course, cx = K.cx(clamp(d, 0, K.len));
      const n = fbm(d * 0.05, u * 4, 3, 3) - 0.5, k = 1 + n * 0.3;
      x = cx + Math.cos(a) * e.w * k; z = -d; y = L.height(cx, z) + Math.sin(a) * e.h * k; tu = u * e.w * 3 / 6; tv = d / 6; ao = 0.8 + n * 0.6;
    }
    P.push(x, y, z); T.push(tu, tv); C.push(c.r, c.g, c.b, clamp(ao, 0.3, 1));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; if (e.k === 'tube') I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  g.computeVertexNormals();
  // face inward whichever way the grid was wound
  const n = g.attributes.normal, k = (nu >> 2) + (nu + 1) * 2, px = P[k * 3], pz = P[k * 3 + 2];
  const out = e.k === 'tube' ? n.getX(k) * (L.course.cx(clamp(-pz, 0, L.course.len)) - px) : n.getX(k) * ((e.x || 0) - px) + n.getZ(k) * ((e.z || 0) - pz);
  if (out < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
  return g;
}

export class Stage {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = new THREE.Group(); R.scene.add(this.root); this.tagged = {}; this.gen = 0; }

  clear() {
    this.gen++;
    for (const o of [...this.root.children]) {
      o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); c.userData.tex?.dispose(); if (c.isInstancedMesh) c.dispose(); });
      this.root.remove(o);
    }
    this.tagged = {}; this.water = null; this.fx.clear(); this.R.setLights([]); this.L = null;
  }

  async setLook(mood, extra = {}) {
    const L = this.L, look = this.look = { ...lookFor(mood, L), groundC: groundColour(L), ...extra };
    if (L.wood) look.vol = 0.04;
    U.uFloor.value = L.indoor || L.course ? 0 : L.floorAt(L.cx, L.cz);
    if (L.o.snow && !L.indoor && !look.weather) { look.weather = 'snow'; look.snow = 0.7; }
    await this.R.setEnv(look);
    const amb = U.uAmb.value, lum = Math.min(1.2, 0.25 + (amb.r + amb.g + amb.b) * 0.6 + this.R.sun.intensity * 0.15);
    this.fx.setWeather(look.weather, { light: look.wlight ?? lum, box: L.indoor ? 16 : 36, k: L.indoor ? 0.3 : L.under ? 0.5 : 1 });
    const k = look.lightK ?? 1;
    this.R.setLights(L.lights.map(l => ({ pos: new THREE.Vector3(l.x, l.y, l.z), color: l.color, i: l.i * k * (L.indoor ? 0.6 : 1.5), range: l.range, flicker: l.flicker })));
  }

  async build(L, mood, extra) {
    this.clear(); const gen = this.gen; this.L = L;
    const q = this.R.q, extraProps = clutterProps(L, q.density), names = [...new Set([...L.items, ...extraProps].filter(i => !i.prim).map(i => i.m))];
    const [models] = await Promise.all([Promise.all(names.map(n => model(n))), this.setLook(mood, extra)]);
    if (gen !== this.gen) return false;
    const lib = Object.fromEntries(names.map((n, i) => [n, models[i]]));
    const jobs = [];
    if (L.ground) jobs.push(terrain({ ...L.ground, height: L.surface || L.height, sun: this.R.sun.intensity > 1.2 && !L.void && !L.under ? this.R.sunDir.clone() : null }));
    if (L.grass && q.grass) {
      const g = L.ground, span = Math.min(400, g.inner * 2), spanZ = Math.min(1600, (g.innerZ || g.inner) * 2);
      const m = grass({ ...L.grass, density: q.grass, height: L.height, cx: g.cx || 0, cz: g.cz || 0, span, spanZ });
      if (m) this.root.add(m);
    }
    if (L.water) { this.water = water({ ...L.water, R: this.R }); this.root.add(this.water); }
    const batch = new Batch(), r = rng(L.seed);
    // boxes and their trim, merged per material
    const boxes = new Map();
    for (const it of L.items) if (it.prim) for (const b of [it, ...(q.density > 0.4 ? trim(it, L) : [])]) {
      const k = b.m + (b.w < 100 && b.y < 12 ? '+' : ''); if (!boxes.has(k)) boxes.set(k, []); boxes.get(k).push(b);
    }
    for (const [k, list] of boxes) jobs.push(material(list[0].m).then(mat => {
      const bb = new Batch(), grp = new THREE.Group();
      for (const b of list) bb.add({ parts: [{ name: b.m, geo: prim(b), mat: useMaterial(mat) }] }, new THREE.Matrix4().makeRotationY(b.ry).setPosition(b.x, b.y, b.z));
      for (const m of bb.build(grp, 1e6)) m.castShadow = k.endsWith('+') && m.castShadow;
      return grp;
    }));
    for (const it of extraProps) batch.add(lib[it.m], new THREE.Matrix4().compose(P.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.ry), S.setScalar(it.s)));
    for (const it of L.items) {
      if (it.prim) continue;
      const md = lib[it.m];
      if (it.room || it.tag) { const o = instance(md, { shadow: !it.room && it.m !== 'skyTable' }); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry; o.scale.setScalar(it.s); this.root.add(o); if (it.tag) this.tagged[it.tag] = o; continue; }
      const keep = r();
      if (it.many && q.density < 1 && /farTree|farPine|fir|spruce|oak|fern|grain|tuft|scrub|bush|drift|flowers|reeds|hold/.test(it.m) && keep > q.density + 0.15) continue;
      M4.compose(P.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.ry), S.setScalar(it.s));
      const tint = it.tint !== undefined ? new THREE.Color(it.tint) : undefined;
      if (it.many) batch.many(md, M4.clone(), tint, it.shadow !== false && it.s < 2.5);
      else batch.add(md, M4.clone(), tint);
    }
    batch.build(this.root, 120);
    for (const e of L.fx) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    for (const e of L.extras) {
      if (e.k === 'shaft') this.fx.shaft(new THREE.Vector3(...e.a), new THREE.Vector3(...e.b), e.r, e.c, e.o);
      if (e.k === 'shafts' && this.R.sun.intensity > 1.5 && q.fx > 0.4) for (let i = 0; i < e.n; i++) {
        const b = new THREE.Vector3(e.x + r.range(-(e.narrow || e.r), e.narrow || e.r), 0, e.z + r.range(-e.r, e.r)); b.y = L.height(b.x, b.z);
        const d = this.R.sunDir.clone(); d.y = Math.max(d.y, 0.6); d.normalize();
        this.fx.shaft(b.clone().addScaledVector(d, 30), b, r.range(1.5, 3), 0xffe0b0, 0.05);
      }
      if (e.k === 'cavern' || e.k === 'well' || e.k === 'tube') jobs.push(material(e.mat).then(mat => { const m = new THREE.Mesh(shell(e, L, q.detail ? 64 : 32), useMaterial(mat)); m.receiveShadow = true; m.userData.own = true; return m; }));
      if ((e.k === 'cavern' || e.k === 'tube') && q.density > 0.4) jobs.push(material(e.mat).then(mat => { const m = new THREE.Mesh(teeth(e, L, Math.round((e.k === 'tube' ? (e.to - e.from) / 6 : 50) * q.density)), useMaterial(mat)); m.userData.own = true; return m; }));
    }
    dressUp(L, this.root, q);
    const done = await Promise.all(jobs);
    if (gen !== this.gen) { for (const m of done) m.traverse(c => c.geometry?.dispose()); return false; }
    for (const m of done) this.root.add(m);
    // let smoke and fire fill in before the first frame
    this.R.cam.position.set(L.cx, (L.marks.a?.y ?? L.height(L.cx, L.cz)) + 2, L.cz);
    if (L.fx.some(e => e.kind === 'plume')) for (let i = 0; i < 20; i++) this.fx.update(1, true);
    for (let i = 0; i < 12; i++) this.fx.update(0.15);
    return true;
  }

  update() {
    if (this.water?.userData.follow) { this.water.position.x = this.R.cam.position.x; this.water.position.z = this.R.cam.position.z; }
  }
}
