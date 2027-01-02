// Connects a baked world to the things that move through it: light for people,
// their shadows on the set, and the volumetric haze.
import * as THREE from '../three.js';
import { NVOL } from '../post.js';

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Shadows cast by characters only; the set's own shadows are baked.
export class CharShadow {
  constructor(R, size = 1024) {
    this.R = R; this.size = size;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true }); this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.NearestFilter;
    this.cam = new THREE.OrthographicCamera(-6, 6, 6, -6, 0.5, 40); this.cam.layers.set(1);
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  }
  render(W, focus, dir, k) {
    const r = this.R.r, c = this.cam, ext = 6, tx = ext * 2 / this.size;
    c.position.copy(focus).addScaledVector(dir, 18); c.up.set(0, Math.abs(dir.y) > 0.99 ? 0 : 1, Math.abs(dir.y) > 0.99 ? 1 : 0); c.lookAt(focus); c.updateMatrixWorld();
    // snap to texels
    const e = c.matrixWorldInverse.elements, ox = e[12] - Math.round(e[12] / tx) * tx, oy = e[13] - Math.round(e[13] / tx) * tx;
    c.left = -ext - ox; c.right = ext - ox; c.bottom = -ext - oy; c.top = ext - oy; c.updateProjectionMatrix();
    const sc = this.R.scene, bg = sc.background, prev = r.getRenderTarget(), om = sc.overrideMaterial;
    sc.background = null; sc.overrideMaterial = this.mat;
    r.setRenderTarget(this.rt); r.clear(); r.render(sc, c); r.setRenderTarget(prev);
    sc.background = bg; sc.overrideMaterial = om;
    W.u.tSh.value = this.rt.depthTexture; W.u.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); W.u.uShK.value.set(1, 1.6 / this.size, k, 0);
  }
  dispose() { this.rt.dispose(); this.mat.dispose(); }
}
export function caster(root) { root.traverse(o => { if (o.isMesh && o.castShadow) o.layers.enable(1); }); }

const _i = new Float32Array(12), _d = new Float32Array(12);

export function makeLight() { return { sh: new Float32Array(12), keys: [], sun: 1, spec: 1, rim: null, dir: new THREE.Vector3(0, 1, 0), level: 0 }; }

// Light reaching a figure standing at p. Fills L in the form people.js expects.
export function figureLight(W, x, y, z, L) {
  const V = W.vol, look = W.look, gain = (look.skinK ?? 1) * W.u.uBake.value;
  L.sun = V.at(V.ind, x, y, z, _i); V.at(V.dir, x, y, z, _d);
  // the strongest few lamps become analytic keys; the rest stays in the harmonics
  const cand = [];
  for (const k of W.keys) {
    let px = k.p[0], py = k.p[1], pz = k.p[2];
    if (k.u) { const [ux, uy, uz] = k.u, t = Math.max(-1, Math.min(1, ((x - px) * ux + (y - py) * uy + (z - pz) * uz) / (ux * ux + uy * uy + uz * uz || 1))); px += ux * t; py += uy * t; pz += uz * t; }
    let dx = px - x, dy = py - y, dz = pz - z; const d2 = dx * dx + dy * dy + dz * dz, r2 = k.r * k.r; if (d2 > r2) continue;
    const d = Math.sqrt(d2) || 1; dx /= d; dy /= d; dz /= d;
    let w = 1 - (d2 / r2) ** 2; w *= w;
    if (k.t === 1) { const c = -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2]); w *= sstep(k.k[0], k.k[1], c); }
    else if (k.t === 2) w *= Math.max(0, -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2]));
    if (w <= 0) continue;
    const f = w / (d2 + (k.a ? k.a * k.a * 0.3 : 0.05));
    cand.push({ dx, dy, dz, c: [k.c[0] * f, k.c[1] * f, k.c[2] * f], l: lum(k.c[0], k.c[1], k.c[2]) * f });
  }
  cand.sort((a, b) => b.l - a.l);
  // scale the analytic sum to what the shadowed bake measured
  const total = cand.reduce((s, c) => s + c.l, 0) * 0.25, meas = lum(_d[0], _d[1], _d[2]);
  const vis = total > 1e-6 ? Math.min(1.2, meas / total) : 0;
  L.keys.length = 0; let used = [0, 0, 0];
  for (const c of cand.slice(0, 3)) {
    if (c.l * vis < 0.01) break;
    const col = c.c.map(v => v * vis); L.keys.push({ dir: [c.dx, c.dy, c.dz], col });
    for (let i = 0; i < 3; i++) used[i] += col[i] * 0.25;
  }
  for (let i = 0; i < 3; i++) { const rest = _d[i] > 1e-6 ? Math.max(0, 1 - used[i] / _d[i]) : 0; for (let j = 0; j < 4; j++) L.sh[j * 3 + i] = (_i[j * 3 + i] + _d[j * 3 + i] * rest) * gain; }
  for (const k of L.keys) for (let i = 0; i < 3; i++) k.col[i] *= gain;
  L.level = lum(L.sh[0], L.sh[1], L.sh[2]) + L.keys.reduce((s, k) => s + lum(...k.col) * 0.25, 0);
  if (L.keys[0]) L.dir.fromArray(L.keys[0].dir); else L.dir.set(L.sh[4], L.sh[7], L.sh[10]).normalize();
  L.spec = Math.min(2, Math.max(0.2, L.level / (W.avg || 0.5)));
  return L;
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Keep faces readable: roll off hot light, lift the dark, ease strong casts.
export function gradeFigure(L, { floor = 0.12, ceil = 1.6, grey = 0.25, fillDir = null, fill = 0 } = {}) {
  let lv = L.level, k = 1;
  if (lv > ceil) k = (ceil + (lv - ceil) * 0.25) / lv;
  const m = (L.sh[0] + L.sh[1] + L.sh[2]) / 3;
  const sh = L.sh;
  // saturated neon is eased further, so that skin stays skin
  const ease = (r, g, b) => { const hi = Math.max(r, g, b), lo = Math.min(r, g, b), s = hi > 1e-5 ? 1 - Math.max(0, lo) / hi : 0; return Math.min(0.85, grey + Math.max(0, s - 0.45) * 0.8); };
  const gs = ease(sh[0], sh[1], sh[2]);
  for (let b = 0; b < 12; b += 3) { const mm = (sh[b] + sh[b + 1] + sh[b + 2]) / 3; for (let i = 0; i < 3; i++) sh[b + i] = (sh[b + i] + (mm - sh[b + i]) * gs) * k; }
  for (const q of L.keys) { const mm = (q.col[0] + q.col[1] + q.col[2]) / 3, gq = ease(q.col[0], q.col[1], q.col[2]); for (let i = 0; i < 3; i++) q.col[i] = (q.col[i] + (mm - q.col[i]) * gq) * k; }
  lv *= k;
  const add = Math.max(0, floor - lv) + fill;
  if (add > 0) {
    // borrow the hue of the room
    const hue = m > 1e-4 ? [0, 1, 2].map(i => 0.5 + 0.5 * Math.min(2, sh[i] / (m * k + 1e-6))) : [1, 0.97, 0.94];
    if (fillDir) {
      // make up what the key lights leave dark on the side facing the camera
      let lit = 0; for (const q of L.keys) lit += lum(...q.col) * Math.max(0, q.dir[0] * fillDir[0] + q.dir[1] * fillDir[1] + q.dir[2] * fillDir[2]);
      const want = Math.max(add * 3, Math.min(lv, 1.2) * 1.6 - lit);
      const key = { dir: fillDir, col: hue.map(h => h * want) }; if (L.keys.length >= 3) L.keys[2] = key; else L.keys.push(key); for (let i = 0; i < 3; i++) sh[i] += hue[i] * add * 0.25;
    }
    else for (let i = 0; i < 3; i++) { sh[i] += hue[i] * add; sh[6 + i] += hue[i] * add * 0.5; }
  }
  L.level = lv + add;
  return L;
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
// The colour of a light at unit luminance, with `keep` of its saturation. Strong neon is eased further.
const hue = (c, keep) => {
  const l = lum(c[0], c[1], c[2]); if (!(l > 1e-5)) return [1, 0.97, 0.94];
  const hi = Math.max(c[0], c[1], c[2]), lo = Math.max(0, Math.min(c[0], c[1], c[2])), s = 1 - lo / hi;
  const k = keep * (1 - 0.5 * Math.max(0, s - 0.5));
  return [0, 1, 2].map(i => Math.max(0, 1 + (Math.min(3, c[i] / l) - 1) * k));
};

// Shape the light on someone seen in close-up, the way a gaffer would: one key from the side the
// face turns toward, in the colour of the room's own lamps, a quieter fill and an edge from behind.
// view: unit vector from the face to the camera. face: horizontal direction the face points.
// side: fixes which side of the lens the key stands on.
export function shapeFigure(L, view, face, { target = 0.8, ratio = 0.2, keep = 0.5, edge = 0.5, side = 0 } = {}) {
  const sh = L.sh, amb = [sh[0], sh[1], sh[2]];
  const vl = Math.hypot(view[0], view[2]) || 1, cx = view[0] / vl, cz = view[2] / vl, rx = cz, rz = -cx;
  const top = L.keys[0], topL = top ? lum(...top.col) : 0;
  const lampSide = top ? top.dir[0] * rx + top.dir[2] * rz : 0;
  if (!side) { const turn = face[0] * rx + face[1] * rz; side = Math.abs(turn) > 0.15 ? Math.sign(turn) : lampSide < 0 ? -1 : 1; }
  // the key stands about 65 degrees off the lens, drawn a little toward a real lamp on that side
  let kx = cx * 0.38 + rx * side * 0.92, kz = cz * 0.38 + rz * side * 0.92, ky = 0.5;
  if (top && lampSide * side > 0.2) { const h = Math.hypot(top.dir[0], top.dir[2]) || 1; kx += top.dir[0] / h * 0.3; kz += top.dir[2] / h * 0.3; ky = Math.max(0.35, Math.min(0.6, top.dir[1])); }
  const key = unit(kx, ky, kz);
  // colour: the key from the lamps in front of the face, the fill from the whole room
  const sum = [...amb], front = amb.map(v => v * 0.5); let back = null, backL = 0;
  for (const q of L.keys) {
    const d = dot3(q.dir, view), w = 0.25 * (0.4 + Math.max(0, d)), l = lum(...q.col);
    for (let i = 0; i < 3; i++) { sum[i] += q.col[i] * 0.25; front[i] += q.col[i] * w; }
    if (d < 0.1 && l > backL) { back = q; backL = l; }
  }
  const kc = hue(front, keep * 0.8), fc = hue(sum, keep * 1.2);
  // exposure of the face follows the room, compressed
  const lv = target * Math.pow(Math.max(0.05, L.level) / target, 0.45);
  const E = lv * 2.4, fillE = E * ratio, keyE = (E - fillE) * 1.45;
  // an edge light from behind on the shadow side, in the colour of whatever is back there
  const ec = hue(back ? back.col : L.rim || sum, 0.7), ed = unit(-cx * 0.6 - rx * side * 0.75, 0.45, -cz * 0.6 - rz * side * 0.75);
  const out = [{ dir: key, col: kc.map(c => c * keyE) }, { dir: ed, col: ec.map(c => c * E * edge * (back ? 1.2 : 0.7)) }];
  // keep the room's own strongest lamp as a third, quieter source
  if (top && topL > 0.05) { const g = Math.min(topL, E * 0.15); out.push({ dir: top.dir, col: hue(top.col, 0.7).map(c => c * g) }); }
  const a0 = lum(...amb), g = a0 > 1e-4 ? fillE / a0 : 0;
  for (let i = 0; i < 3; i++) sh[i] = fc[i] * fillE;
  for (let b = 3; b < 12; b += 3) {
    const m = lum(sh[b], sh[b + 1], sh[b + 2]), lim = Math.min(1, 0.6 / (Math.abs(m) * g / fillE + 1e-6));
    for (let i = 0; i < 3; i++) sh[b + i] = (m + (sh[b + i] - m) * keep) * g * 0.7 * lim;
  }
  L.keys = out; L.level = lv; L.dir.fromArray(key); L.side = side;
  return L;
}

export function setupEnv(W) {
  const V = W.vol, look = W.look, n = V.ind.n; let s = 0;
  for (let i = 0; i < n; i++) s += lum(V.ind.sh[i * 12] + V.dir.sh[i * 12], V.ind.sh[i * 12 + 1] + V.dir.sh[i * 12 + 1], V.ind.sh[i * 12 + 2] + V.dir.sh[i * 12 + 2]);
  W.avg = Math.max(0.05, s / n);
  const env = { key: null, vol: null, meter: look.meter ?? 1, jump: W.meta.wrap ? 40 : 1.5 };
  if (W.L.sun) env.key = { dir: new THREE.Vector3(...W.L.sun.d), k: look.contact ?? 0.5 };
  const v = look.vol;
  if (v && W.R.q.vol) {
    W.volTex = V.texture(v.direct ?? 0.3);
    const sun = W.L.sun, f = W.u.uFog.value;
    env.vol = { tex: W.volTex, noise: W.u.tNoise.value, lo: V.lo, hi: V.hi, density: v.d ?? 0.02, falloff: v.h || 0, base: v.y || 0, amb: (v.amb ?? 1) * (W.meta.wrap ? 1 : 0.8), clear: 4, cap: v.cap ?? Math.min(12, (W.meta.wrap ? 0.1 : 0.06) / Math.max(v.d ?? 0.02, 0.002)), far: v.far || 50, g: v.g ?? 0.6, noiseK: v.noise ?? 0.5,
      sunD: new THREE.Vector3(...(sun ? sun.d : [0, 1, 0])), sunC: new THREE.Vector3(...(sun ? sun.c : [0, 0, 0])).multiplyScalar(v.sun ?? 1), out: new THREE.Vector3(f.x, f.y, f.z).multiplyScalar(v.out ?? 0.5), lights: [], all: [] };
    const lk = v.lights ?? 1;
    for (const k of W.keys) {
      const g = (k.vol ?? (k.t === 1 ? 1 : k.t === 2 ? 0.3 : 0.6)) * lk; if (g <= 0) continue;
      // the glow of a lamp reaches only as far as it clearly outshines the room
      const w = lum(...k.c) * g, reach = Math.min(k.r, 30, Math.max(3, Math.sqrt(w / (W.avg * 0.5))));
      env.vol.all.push({ p: [...k.p, reach], c: [k.c[0] * g, k.c[1] * g, k.c[2] * g, k.a ? k.a * k.a + 0.2 : 0.4], d: k.t === 1 ? [...k.d, k.k[0]] : k.t === 2 ? [...k.d, 0] : [0, -1, 0, -2], w: lum(...k.c) * g });
    }
  }
  return env;
}
export function focusEnv(env, p) {
  const v = env?.vol; if (!v) return;
  v.lights = v.all.map(l => [Math.hypot(l.p[0] - p.x, l.p[1] - p.y, l.p[2] - p.z) / (4 + Math.sqrt(l.w)), l]).sort((a, b) => a[0] - b[0]).slice(0, NVOL).map(a => a[1]);
}
