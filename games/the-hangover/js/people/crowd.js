// Draws a background crowd as one or two skinned batches. Bone matrices for every extra live in a float texture.
import * as THREE from '../../vendor/three.js';
import { clamp } from './rig.js';
import { Throng, Bakery, CB, samplePose, KINDS } from './extras.js';
import { FEEL } from './tuning.js';

const PER = CB * 3 + 2; // texels per extra: three a bone, then two dyes

const VPARS = `
attribute vec4 crJ; attribute float crI;
uniform highp sampler2D crBones;
varying vec3 crTint; varying float crAO;
mat4 crBone(float b, int row) {
  int x = int(b + 0.5) * 3;
  vec4 a = texelFetch(crBones, ivec2(x, row), 0), c = texelFetch(crBones, ivec2(x + 1, row), 0), d = texelFetch(crBones, ivec2(x + 2, row), 0);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0);
}
`;
const VSKIN = `
int crRow = int(crI + 0.5);
mat4 crM = crBone(crJ.x, crRow) * crJ.z + crBone(crJ.y, crRow) * (1.0 - crJ.z);
float crSlot = floor(crJ.w / 2.0);
crAO = fract(crJ.w / 2.0) * 2.0;
crTint = crSlot > 0.5 ? texelFetch(crBones, ivec2(${CB * 3} + int(crSlot) - 1, crRow), 0).rgb * 4.65 : vec3(1.0);
`;

function material(R, map, bones, depth) {
  const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0 });
  m.name = depth ? 'crowd_depth' : 'crowd';
  m.onBeforeCompile = sh => {
    sh.uniforms.crBones = { value: bones };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + VSKIN + 'objectNormal = normalize(mat3(crM) * objectNormal);')
      .replace('#include <begin_vertex>', (depth ? VSKIN : '') + 'vec3 transformed = (crM * vec4(position, 1.0)).xyz;');
    if (!depth) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 crTint; varying float crAO;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= crTint * mix(0.55, 1.0, crAO);');
  };
  m.customProgramCacheKey = () => (depth ? 'crowdDepth' : 'crowd');
  if (!depth) R.treat?.(m, { kind: 'character', rim: 0.6 });
  return m;
}

// Unpacks the shared crowd figures.
export function crowdKit(pk, map, lib) {
  const figs = {};
  for (const name in pk.figs) {
    const m = pk.figs[name], v = pk.v, k = m.k, n = m.n, [pq, uq, nq] = m.q;
    const P = v[k + '.p'], N = v[k + '.n'], UV = v[k + '.uv'], J = v[k + '.j'], W = v[k + '.w'], M = v[k + '.m'];
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), j = new Float32Array(n * 4);
    for (let i = 0; i < n * 3; i++) { const c = i % 3; pos[i] = m.lo[c] + (P[i] / pq) * m.sc[c]; nrm[i] = N[i] / nq; }
    for (let i = 0; i < n * 2; i++) uv[i] = UV[i] / uq;
    for (let i = 0; i < n; i++) {
      const w1 = W[i * 3] / 255, slot = M[i * 4] >> 4;
      j[i * 4] = Math.min(J[i * 4], CB - 1); j[i * 4 + 1] = Math.min(J[i * 4 + 1], CB - 1); j[i * 4 + 2] = 1 - w1; j[i * 4 + 3] = Math.min(slot, 2) * 2 + Math.min(M[i * 4 + 1] / 255, 0.999);
    }
    figs[name] = { n, pos, nrm, uv, j, near: v[k + '.i'], far: v[k + '.l'] || v[k + '.i'] };
  }
  return { figs, map, bakery: new Bakery(lib, pk.frames) };
}

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _c = new THREE.Color(), _inv = new THREE.Matrix4();

// kit(): promise of the shared figures. game(): the running game, when known.
export function makeCrowd(R, n, o, kit, game) {
  const root = new THREE.Group(); root.name = 'crowd'; root.userData.hgIgnore = true;
  o = o || {};
  const T = new Throng(n, o), level = () => clamp(R.q?.detail ?? 2, 0, 4);
  let K = null, dead = false, batches = null, data = null, tex = null, dirty = true, since = 1, frame = 0, guessed = !!KINDS[o.kind] && o.kind !== 'street';
  const local = new Float32Array(CB * 12), near = [], cnt = [0, 0], lo = [0, 0];

  function free() {
    if (!batches) return;
    for (const b of batches) { b.removeFromParent(); b.geometry.dispose(); b.material.dispose(); b.customDepthMaterial?.dispose(); }
    tex.dispose(); batches = null;
  }
  function build() {
    free(); dirty = false;
    const L = T.list; if (!L.length) return;
    let nv = 0, ni = 0;
    for (const e of L) { const f = (e.mesh = K.figs[e.fig] || Object.values(K.figs)[0]); e.base = nv; nv += f.n; ni += f.near.length; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), j = new Float32Array(nv * 4), id = new Float32Array(nv);
    data = new Float32Array(PER * 4 * L.length);
    for (const e of L) {
      const f = e.mesh; pos.set(f.pos, e.base * 3); nrm.set(f.nrm, e.base * 3); uv.set(f.uv, e.base * 2); j.set(f.j, e.base * 4); id.fill(e.i, e.base, e.base + f.n);
      [e.t1, e.t2].forEach((c, s) => { _c.set(c); const q = (e.i * PER + CB * 3 + s) * 4; data[q] = _c.r; data[q + 1] = _c.g; data[q + 2] = _c.b; data[q + 3] = 1; });
      e.state = -1; e.posed = false;
    }
    tex = new THREE.DataTexture(data, PER, L.length, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), uv: new THREE.BufferAttribute(uv, 2), crJ: new THREE.BufferAttribute(j, 4), crI: new THREE.BufferAttribute(id, 1) };
    batches = [true, false].map(shadow => {
      const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]);
      const len = shadow ? ni * 2 : ni, ix = new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(len) : new Uint16Array(len), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
      const m = new THREE.Mesh(g, material(R, K.map, tex, false)); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.userData.hgIgnore = true; m.visible = false;
      if (shadow) {
        m.customDepthMaterial = material(R, null, tex, true);
        // the cheaper figures follow in the same buffer and cast the shadows
        m.onBeforeShadow = () => g.setDrawRange(lo[0], lo[1]); m.onAfterShadow = () => g.setDrawRange(0, cnt[0]);
      }
      root.add(m); return m;
    });
    since = 1;
  }

  const clip = (e, name) => K.bakery.get(e.fr, name, T.seat, e.v);
  const speedOf = e => clip(e, 'walk').speed;

  function pose(e) {
    samplePose(clip(e, e.clip), e.t, local, 0);
    if (e.prev && e.fade < 1) samplePose(clip(e, e.prev), e.prevT, local, 0, 1 - e.fade * e.fade * (3 - 2 * e.fade));
    const c = Math.cos(e.heading) * e.scale, s = Math.sin(e.heading) * e.scale, k = e.scale, [x, y, z] = e.pos, o0 = e.i * PER * 4;
    for (let b = 0; b < CB * 12; b += 12) for (let q = 0; q < 4; q++) {
      const X = local[b + q], Y = local[b + 4 + q], Z = local[b + 8 + q], w = q === 3 ? 1 : 0;
      data[o0 + b + q] = c * X + s * Z + x * w; data[o0 + b + 4 + q] = k * Y + y * w; data[o0 + b + 8 + q] = -s * X + c * Z + z * w;
    }
    e.posed = true;
  }

  // Decides who is drawn, at which detail, and who casts a shadow.
  function sort(force) {
    const cam = R.camera, lv = level(); let changed = force;
    root.updateWorldMatrix(true, false);
    if (cam) { cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m); }
    const zoom = cam ? clamp((cam.fov || 55) / 55, 0.4, 1.5) : 1;
    let reach = FEEL.crowdShadowM[lv];
    if (cam) {
      near.length = 0;
      for (const e of T.list) {
        _v.set(e.pos[0], e.pos[1] + 0.9, e.pos[2]).applyMatrix4(root.matrixWorld); _s.center.copy(_v); _s.radius = 1.5;
        e.real = _v.distanceTo(cam.position); e.dist = e.real * zoom; e.seen = e.dist < FEEL.crowdFarM[lv] && _f.intersectsSphere(_s);
        if (e.real < reach && (e.seen || e.real < 4)) near.push(e.real);
      }
      const most = FEEL.crowdShadowMax[lv];
      if (near.length > most) { near.sort((a, b) => a - b); reach = most ? near[most] : 0; }
    }
    for (const e of T.list) {
      let st = 1;
      if (cam) {
        const d = e.dist, shadow = e.real < reach;
        const far = d > FEEL.crowdLodM[lv] * (e.state === 2 ? 0.92 : 1.08);
        st = !e.seen && !(shadow && e.real < 4) ? 0 : shadow ? 3 : far ? 2 : 1;
      } else e.dist = 10;
      if (st !== e.state) { e.state = st; changed = true; }
    }
    if (!changed) return;
    cnt[0] = cnt[1] = 0;
    const put = (b, I, base) => { const out = batches[b].geometry.index.array; let o1 = cnt[b]; for (let i = 0; i < I.length; i++) out[o1++] = I[i] + base; cnt[b] = o1; };
    for (const e of T.list) if (e.state) put(e.state === 3 ? 0 : 1, e.state === 2 ? e.mesh.far : e.mesh.near, e.base);
    const drawn = cnt[0];
    for (const e of T.list) if (e.state === 3) put(0, e.mesh.far, e.base);
    lo[0] = drawn; lo[1] = cnt[0] - drawn;
    batches.forEach((m, b) => { const g = m.geometry, n = b ? cnt[1] : drawn; g.setDrawRange(0, n); m.visible = n > 0; if (n) { g.index.clearUpdateRanges(); g.index.addUpdateRange(0, cnt[b]); g.index.needsUpdate = true; } });
    cnt[0] = drawn;
  }

  function update(dt, g) {
    if (dead) return;
    g = g?.world ? g : game?.();
    if (!guessed) { // a street crowd on a school lawn is students
      let p = root.parent; while (p && !p.name) p = p.parent;
      if (p) { guessed = true; if (/school/.test(p.name) && !T.list.some(e => e.pinned)) { const t2 = new Throng(n, { ...o, kind: 'school' }); Object.assign(T, t2); dirty = true; } }
    }
    if (!T.settled && g?.world) { root.updateWorldMatrix(true, false); _v.setFromMatrixPosition(root.matrixWorld); T.settle(g.world, _v.x, _v.z); }
    if (!K) return;
    let rebuilt = false; if (dirty) { build(); rebuilt = true; }
    if (!batches) return;
    root.updateWorldMatrix(true, false); _inv.copy(root.matrixWorld).invert();
    let focus = null, avoid = null;
    if (R.camera) { _v.copy(R.camera.position).applyMatrix4(_inv); focus = _v.getComponent(T.along); }
    if (g?.me?.pos && !g.me.ride) { _v.fromArray(g.me.pos).applyMatrix4(_inv); avoid = [_v.x, _v.y, _v.z]; }
    T.update(dt, speedOf, focus, avoid);
    since += dt; frame++;
    if (rebuilt || since > 0.1 || dt === 0) { sort(rebuilt); since = 0; }
    let any = false;
    for (const e of T.list) {
      if (!e.state) { e.posed = false; continue; }
      const every = e.dist < 15 ? 1 : e.dist < 35 ? 2 : 4;
      if (!e.posed || (frame + e.i) % every === 0) { pose(e); any = true; }
    }
    if (any) tex.needsUpdate = true;
  }

  const ready = T.n ? kit().then(k => { if (dead) return; K = k; update(0); }).catch(err => console.warn('people:', err.message || err)) : Promise.resolve();
  return {
    root, ready, extras: T,
    update,
    set(i, pos, heading, clip) { if (T.set(i, pos, heading, clip)) dirty = true; const e = T.list[i]; if (e) { e.posed = false; since = 1; } },
    dispose() { dead = true; free(); root.removeFromParent(); },
  };
}
