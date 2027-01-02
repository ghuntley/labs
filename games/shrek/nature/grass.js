// Dense blade grass streamed in chunks around the camera.
import * as THREE from '../vendor/three.module.min.js';
import { random, fbm, clamp } from '../engine/math.js';
import { F } from './foliage.js';
import { TUNE } from './tune.js';

// A clump of curved blades one metre tall; the shader scales it. uv = (side, root..tip).
function clump(blades, seg, radius, seed) {
  const r = random(seed), pos = [], uv = [], nrm = [], idx = [], rnd = [], fc = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * radius, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const face = r() * 6.283, fx = Math.cos(face), fz = Math.sin(face), h = r.range(.5, 1.2), w = r.range(.011, .02) * (seg < 3 ? 1.8 : 1), lean = r.range(.2, .75), q = r(), base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, ww = w * (1 - t * t * .9) * (i === seg ? 0 : 1), off = lean * t * t * h;
      for (const s of i === seg ? [0] : [-1, 1]) {
        pos.push(x + fx * off - fz * ww * s, t * h * (1 - lean * .3 * t), z + fz * off + fx * ww * s);
        nrm.push(fx * .35 - fz * s * .25, 1, fz * .35 + fx * s * .25); uv.push(s, t); rnd.push(q, x, z); fc.push(fx, fz);
      }
    }
    for (let i = 0; i < seg - 1; i++) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const k = base + (seg - 1) * 2; idx.push(k, k + 1, k + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fc, 2)); g.setIndex(idx);
  return g;
}

export class Grass {
  // o: { density, height, color, tip, dry, mask(x,z) }
  constructor(R, field, o = {}) {
    this.R = R; this.field = field; this.o = o; const lvl = R.q.level;
    this.range = (o.range || 1) * TUNE.grassRangeM[lvl]; this.per = TUNE.grassPerM2[lvl] * (o.density ?? 1) * .5;
    this.root = new THREE.Group(); this.root.name = 'grass'; this.chunks = new Map(); this.pool = [];
    this.on = this.range > 0 && this.per > 0 && TUNE.on.grass && !!field.grass;
    if (!this.on) return;
    this.near = clump(lvl >= 3 ? 16 : 10, lvl >= 3 ? 3 : 2, .6, 5); this.far = clump(8, 2, .7, 6);
    const S = TUNE.grassChunkM; this.S = S; this.cap = Math.ceil(S * S * this.per);
    const c0 = new THREE.Color(o.color || '#3d5a1a'), c1 = new THREE.Color(o.tip || '#8fa040'), c2 = new THREE.Color(o.dry || '#a89a50');
    this.uni = { grC0: { value: c0 }, grC1: { value: c1 }, grC2: { value: c2 }, grK: { value: new THREE.Vector4(o.height || TUNE.grassHeightM, this.range, o.dryness ?? .3, 1) }, fBend: F.fBend };
    const m = this.mat = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide });
    R.shade(m, 'grass', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aR; attribute vec2 aF; attribute vec4 iP; attribute vec4 iQ; uniform vec4 grK; uniform vec4 fBend[${TUNE.maxBenders}]; varying vec4 vG;`)
        .replace('#include <beginnormal_vertex>', 'float gc = iQ.x, gs = iQ.y; mat2 gR = mat2(gc, gs, -gs, gc); vec3 objectNormal = normal; objectNormal.xz = gR * objectNormal.xz;')
        .replace('#include <begin_vertex>', `
        float t = uv.y; vec3 lp = position; lp.xz = gR * lp.xz;
        float dist = distance(iP.xyz, cameraPosition);
        float fade = 1. - smoothstep(grK.y * .6, grK.y, dist);
        float H = grK.x * iP.w * fade;
        vec2 rt = gR * aR.yz; vec2 bl = (lp.xz - rt) * (.6 + H * .8);
        vec3 transformed = iP.xyz + vec3(rt.x + bl.x, lp.y * H, rt.y + bl.y);
        // widen far blades so coverage holds
        vec2 fw = gR * aF; transformed.xz += vec2(-fw.y, fw.x) * uv.x * (.002 + dist * .0011) * (1. - t * .7) * fade;
        float tm = gSun.w; vec2 wd = gWind.xy;
        float gust = textureLod(gNoise, iP.xz * .025 - wd * tm * .035, 0.).r;
        float wv = sin(tm * 2.2 + dot(iP.xz, wd) * .6 + aR.x * 3.) * .5 + .5;
        float push = (gust * 1.3 + wv * .35 - .2) * gWind.z * t * t * H * .55;
        transformed.xz += wd * push + vec2(sin(tm * 5. + aR.x * 40.), cos(tm * 4.3 + aR.x * 30.)) * .015 * t * gWind.z;
        transformed.y -= abs(push) * .3;
        ${TUNE.on.bend ? `for (int i = 0; i < ${TUNE.maxBenders}; i++) { vec4 b = fBend[i]; if (b.w <= 0.) break; vec2 d = transformed.xz - b.xz; float l = length(d);
          if (l < b.w && abs(iP.y - b.y) < 1.5) { float k = smoothstep(b.w, b.w * .2, l); transformed.xz += d / max(l, 1e-3) * k * t * H * .9; transformed.y -= k * t * H * .6; } }` : ''}
        vG = vec4(t, aR.x, iQ.z, iQ.w);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 grC0, grC1, grC2; uniform vec4 grK; varying vec4 vG;')
        .replace('#include <color_fragment>', `
        vec3 gcol = mix(grC0, grC1, smoothstep(0., 1., vG.x) * (.6 + .4 * vG.y));
        gcol = mix(gcol, grC2 * (.45 + .55 * vG.x), clamp((vG.z - .3) * grK.z * 1.6 + (vG.y - .92) * 6., 0., .7));
        diffuseColor.rgb = gcol * (.8 + .4 * vG.y);`)
        .replace('#include <normal_fragment_maps>', `normal = normalize(vNormal);
        gSss = .6 * vG.x; gSssCol = vec3(1., 1.1, .5); gTrans = .4; gWrap = .4; gOcc = mix(.35, 1., vG.x) * (1. - vG.w * .4); gSelf = mix(.4, 1., smoothstep(0., .7, vG.x));`);
    }, this.uni);
  }

  fill(ci, cj, far) {
    const S = this.S, f = this.field, r = random((ci * 73856093) ^ (cj * 19349663)), n = far ? this.cap >> 1 : this.cap;
    let ch = this.pool.pop();
    if (!ch) {
      const mk = src => { const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); return g; };
      ch = { P: new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4), Q: new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4) };
      ch.g = [mk(this.near), mk(this.far)]; for (const g of ch.g) { g.setAttribute('iP', ch.P); g.setAttribute('iQ', ch.Q); g.boundingSphere = new THREE.Sphere(); }
      ch.mesh = new THREE.Mesh(ch.g[0], this.mat); ch.mesh.receiveShadow = true; ch.mesh.matrixAutoUpdate = false; ch.mesh.userData.noGi = true;
    }
    let k = 0; const P = ch.P.array, Q = ch.Q.array, x0 = ci * S, z0 = cj * S;
    for (let i = 0; i < this.cap; i++) {
      const x = x0 + r() * S, z = z0 + r() * S, a = r(), b = r(), c = r();
      if (far && i >= n) break;
      if (!f.inside(x, z)) continue;
      let d = f.at(f.grass, x, z); if (this.o.mask) d *= this.o.mask(x, z);
      if (a > d * 1.1 - .08) continue;
      const patch = fbm(x / 9, z / 9, 41, 2), y = f.height(x, z);
      P[k * 4] = x; P[k * 4 + 1] = y - .03; P[k * 4 + 2] = z; P[k * 4 + 3] = (.65 + b * .5) * (1 + patch * .9) * (.45 + .55 * d);
      Q[k * 4] = Math.cos(c * 6.283); Q[k * 4 + 1] = Math.sin(c * 6.283); Q[k * 4 + 2] = clamp(.4 + fbm(x / 20, z / 20, 77, 2) * 1.6); Q[k * 4 + 3] = f.at(f.shade, x, z);
      k++;
    }
    ch.P.needsUpdate = ch.Q.needsUpdate = true; ch.far = far; ch.n = k;
    const g = ch.g[far ? 1 : 0]; g.instanceCount = k; g.boundingSphere.center.set(x0 + S / 2, f.height(x0 + S / 2, z0 + S / 2), z0 + S / 2); g.boundingSphere.radius = S;
    ch.mesh.geometry = g; ch.mesh.visible = k > 0; if (!ch.mesh.parent) this.root.add(ch.mesh);
    return ch;
  }
  update(cam, all) {
    if (!this.on) return;
    const S = this.S, p = cam.position, R = this.range, ci = Math.floor(p.x / S), cj = Math.floor(p.z / S), n = Math.ceil(R / S);
    if (p.y - this.field.height(p.x, p.z) > R) { this.root.visible = false; return; } this.root.visible = true;
    const want = new Set(); let budget = all || this.R.capture ? 1e9 : 3;
    const todo = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (ci + i + .5) * S, z = (cj + j + .5) * S, d = Math.hypot(x - p.x, z - p.z); if (d > R + S * .7) continue;
      const key = (ci + i) + ',' + (cj + j); want.add(key); const far = d > R * .4, ch = this.chunks.get(key);
      if (!ch || ch.far !== far) todo.push([d, key, ci + i, cj + j, far]);
    }
    for (const [key, ch] of this.chunks) if (!want.has(key)) { ch.mesh.visible = false; this.pool.push(ch); this.chunks.delete(key); }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [, key, i, j, far] of todo) { if (budget-- <= 0) break; const old = this.chunks.get(key); if (old) this.pool.push(old); this.chunks.set(key, this.fill(i, j, far)); }
  }
  dispose() { if (!this.on) return; for (const ch of [...this.chunks.values(), ...this.pool]) for (const g of ch.g) g.dispose(); this.mat.dispose(); this.root.removeFromParent(); }
}
