// Verlet ropes, chains and cloth.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, random, hash } from '../engine/math.js';
import { TUNE } from './tune.js';

const arr = p => (p?.isVector3 ? [p.x, p.y, p.z] : p?.isObject3D ? p.getWorldPosition(new THREE.Vector3()).toArray() : p);
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- verlet core
export class Verlet {
  constructor(n) { this.n = n; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.w = new Float32Array(n).fill(1); this.links = []; this.drag = .02; }
  put(i, x, y, z) { const k = i * 3; this.p[k] = this.o[k] = x; this.p[k + 1] = this.o[k + 1] = y; this.p[k + 2] = this.o[k + 2] = z; }
  move(i, x, y, z) { const k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; }
  at(i, out = []) { out[0] = this.p[i * 3]; out[1] = this.p[i * 3 + 1]; out[2] = this.p[i * 3 + 2]; return out; }
  // stiff 0..1; slack links only resist stretching
  link(a, b, len, stiff = 1, slack = false) {
    const p = this.p; len ??= Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
    this.links.push({ a, b, len, stiff, slack });
  }
  integrate(dt, gx, gy, gz) {
    const { p, o, w } = this, k = 1 - this.drag, d2 = dt * dt;
    for (let i = 0; i < this.n; i++) {
      if (!w[i]) continue; const j = i * 3;
      const x = p[j], y = p[j + 1], z = p[j + 2];
      p[j] = x + (x - o[j]) * k + gx * d2; p[j + 1] = y + (y - o[j + 1]) * k + gy * d2; p[j + 2] = z + (z - o[j + 2]) * k + gz * d2;
      o[j] = x; o[j + 1] = y; o[j + 2] = z;
    }
  }
  solve(iters) {
    const { p, w, links } = this;
    for (let it = 0; it < iters; it++) for (let l = 0; l < links.length; l++) {
      const L = links[l], a = L.a * 3, b = L.b * 3, wa = w[L.a], wb = w[L.b], ws = wa + wb; if (!ws) continue;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (L.slack && d < L.len) continue;
      const f = (d - L.len) / d * L.stiff / ws, fa = f * wa, fb = f * wb;
      p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb;
    }
  }
  kick(x, y, z) { for (let i = 0; i < this.n; i++) if (this.w[i]) { this.o[i * 3] -= x; this.o[i * 3 + 1] -= y; this.o[i * 3 + 2] -= z; } }
}

// ---------------------------------------------------------------- rope geometry
export class Tube {
  constructor(n, sides, mat) {
    this.n = n; this.sides = sides;
    const vc = n * (sides + 1), g = this.g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.uv = new Float32Array(vc * 2); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.userData.noGi = true;
  }
  // pts: flat xyz; rad: number or per-point array
  write(pts, rad, n = this.n) {
    const P = this.g.attributes.position.array, N = this.g.attributes.normal.array, S = this.sides; let len = 0;
    _x.set(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, c = i * 3, r = typeof rad === 'number' ? rad : rad[i];
      _y.set(pts[b] - pts[a], pts[b + 1] - pts[a + 1], pts[b + 2] - pts[a + 2]).normalize();
      if (i === 0) _x.crossVectors(_y, Math.abs(_y.y) < .9 ? _up : _z.set(1, 0, 0)).normalize();
      else { _x.addScaledVector(_y, -_x.dot(_y)).normalize(); len += Math.hypot(pts[c] - pts[c - 3], pts[c + 1] - pts[c - 2], pts[c + 2] - pts[c - 1]); }
      _z.crossVectors(_y, _x);
      for (let j = 0; j <= S; j++) {
        const t = j / S * 6.2832, cs = Math.cos(t), sn = Math.sin(t), k = (i * (S + 1) + j);
        const nx = _x.x * cs + _z.x * sn, ny = _x.y * cs + _z.y * sn, nz = _x.z * cs + _z.z * sn;
        P[k * 3] = pts[c] + nx * r; P[k * 3 + 1] = pts[c + 1] + ny * r; P[k * 3 + 2] = pts[c + 2] + nz * r;
        N[k * 3] = nx; N[k * 3 + 1] = ny; N[k * 3 + 2] = nz;
        this.uv[k * 2] = j / S * r * 6.28; this.uv[k * 2 + 1] = len;
      }
    }
    this.g.setDrawRange(0, Math.max(0, n - 1) * S * 6);
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = this.g.attributes.uv.needsUpdate = true;
  }
}

let linkGeo = null;
function chainLink() {
  if (linkGeo) return linkGeo;
  // oval link, long axis Y, length 1
  const g = new THREE.TorusGeometry(.25, .09, 6, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sign(p.getY(i)) * .16);
  return (linkGeo = g);
}

const ROPES = { rope: { mat: 'rope', w: .04 }, chain: { mat: 'iron', w: .12 }, vine: { mat: 'bark_moss', w: .06, color: '#90b060' }, string: { mat: 'linen', w: .012 }, cable: { mat: 'iron', w: .05 }, web: { mat: 'silk', w: .015, color: '#ffffff' } };

export function createRope(R, F, o = {}) {
  const kind = ROPES[o.kind] ? o.kind : 'rope', K = ROPES[kind];
  const W = o.width || (o.r ? o.r * 2 : 0) || K.w;
  let A = arr(o.from || o.a) || [0, 3, 0], B = arr(o.to || o.b) || null;
  const hang = !B || o.hang || o.free;
  let len = o.length || (B ? Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) : 3);
  const sag = o.sag ?? (hang ? 0 : len * .08);
  // arc length of a parabola with that sag
  if (!o.length && !hang) len += 8 * sag * sag / (3 * Math.max(len, .01));
  if (!B) B = [A[0], A[1] - len, A[2]];
  const n = clamp(Math.round(o.segments || len / (kind === 'chain' ? Math.max(.15, W * 2) : .3)), 4, [8, 14, 20, 28, 36][R.q.level]) + 1;
  const V = new Verlet(n); V.drag = kind === 'chain' ? .006 : .02;
  const lay = () => { for (let i = 0; i < n; i++) { const t = i / (n - 1); V.put(i, A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - (hang ? 0 : sag * 4 * t * (1 - t)), A[2] + (B[2] - A[2]) * t); } };
  lay(); V.w[0] = 0; if (!hang) V.w[n - 1] = 0;
  const seg = () => len / (n - 1);
  for (let i = 0; i < n - 1; i++) V.link(i, i + 1, seg());
  const load = o.load || o.object || o.attach || null;
  if (load && hang) V.w[n - 1] = 1 / (o.mass || 6);

  const root = new THREE.Group(); root.name = 'rope'; F.root.add(root);
  const mat = o.material || R.material(K.mat, { ...(o.color || K.color ? { color: o.color || K.color } : {}), pom: 0, ...(kind === 'chain' ? {} : { scale: clamp(W * 12, .5, 4) }) });
  let tube = null, links = null, nl = 0, cutAt = -1;
  if (kind === 'chain' && R.q.level >= 1) {
    nl = clamp(Math.round(len / (W * 1.25)), 2, 400);
    links = new THREE.InstancedMesh(chainLink(), mat, nl); links.frustumCulled = false; links.castShadow = R.q.level >= 2; links.receiveShadow = true; links.userData.noGi = true; root.add(links);
  } else { tube = new Tube(n, R.q.level >= 2 ? 6 : 4, mat); tube.mesh.castShadow = R.q.level >= 2; root.add(tube.mesh); }
  let loadOff = o.offset;
  if (load && !loadOff) { // hang it by its top
    load.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(load);
    loadOff = [0, bb.isEmpty() ? 0 : -(bb.max.y - load.getWorldPosition(new THREE.Vector3()).y), 0];
  }
  if (load && !load.parent) root.add(load);

  const sample = (t, out) => { const f = clamp(t) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i, a = i * 3, b = a + 3, p = V.p; return out.set(p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u); };
  const q2 = new THREE.Vector3(), roll = new THREE.Quaternion().setFromAxisAngle(_up, Math.PI / 2);
  function draw() {
    if (tube) tube.write(V.p, W / 2);
    else {
      const s = len / nl / .66;
      for (let i = 0; i < nl; i++) {
        sample((i + .5) / nl, _p); sample(i / nl, q2); sample((i + 1) / nl, _y); _y.sub(q2).normalize();
        _q.setFromUnitVectors(_up, _y); if (i & 1) _q.multiply(roll);
        links.setMatrixAt(i, _m.compose(_p, _q, Math.floor((i + .5) / nl * (n - 1)) === cutAt ? _s.set(0, 0, 0) : _s.set(W * 1.6, s, W * 1.6)));
      }
      links.instanceMatrix.needsUpdate = true;
    }
    if (load) {
      sample(hang ? 1 : o.at ?? .5, _p);
      if (hang) { sample(.85, q2); _y.subVectors(q2, _p).normalize(); load.quaternion.setFromUnitVectors(_up, _y); }
      load.position.fromArray(loadOff).applyQuaternion(load.quaternion).add(_p);
      if (load.parent && load.parent !== root) load.parent.worldToLocal(load.position);
    }
  }

  let acc = 0, t = hash(String(A)) % 100;
  const floor = () => F.ground(A[0], Math.min(A[1], B[1]), A[2]);
  let gy = floor();
  function step(dt) {
    t += dt;
    const wk = (o.wind ?? (kind === 'chain' ? .15 : .6)) * (R.look?.interior ? .2 : 1), gust = .6 + .4 * Math.sin(t * .9) + .2 * Math.sin(t * 2.3);
    V.integrate(dt, R.wind.x * wk * gust, -TUNE.gravity, R.wind.y * wk * gust);
    V.solve(TUNE.ropeIters);
    if (o.collide !== false) for (let i = 1; i < n; i++) if (V.w[i] && V.p[i * 3 + 1] < gy + W / 2) V.p[i * 3 + 1] = gy + W / 2;
  }
  for (let i = 0; i < 40; i++) step(1 / 60);
  draw();

  const H = {
    object: root, sim: V,
    // set(a, b) or set({ from, to, length })
    set(a, b) {
      if (a && !Array.isArray(a) && !a.isVector3 && !a.isObject3D) { if (a.length) { len = a.length; for (const l of V.links) l.len = seg(); } b = a.to; a = a.from; }
      if (a) A = arr(a).slice(0, 3);
      if (b) { B = arr(b).slice(0, 3); if (!hang && !o.length && o.stretch !== false) { const d = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]); len = d + 8 * sag * sag / (3 * Math.max(d, .01)); for (const l of V.links) l.len = seg(); } }
      const far = Math.hypot(V.p[0] - A[0], V.p[1] - A[1], V.p[2] - A[2]) > Math.max(3, len);
      if (far) { lay(); gy = floor(); }
      if (V.w[0] === 0) V.put(0, ...A);
      if (V.w[n - 1] === 0) V.put(n - 1, ...B);
      if (far) draw();
      return H;
    },
    at: u => sample(u, new THREE.Vector3()).toArray(),
    get end() { return V.at(n - 1); },
    push(v) { V.kick(v[0] / 60, v[1] / 60, v[2] / 60); return H; },
    // let go of one end ('from' | 'to') or cut at u
    release(which = 'to') { V.w[which === 'from' ? 0 : n - 1] = 1; return H; },
    cut(u = .5) {
      const i = clamp(Math.floor(u * (n - 1)), 0, n - 2); V.links = V.links.filter(l => l.a !== i); cutAt = i;
      if (tube) { const S = tube.sides, ix = Array.from(tube.g.index.array); ix.splice(i * S * 6, S * 6); tube.g.setIndex(ix); }
      return H;
    },
    update(dt) {
      if (o.from?.isObject3D) H.set(o.from); if (o.to?.isObject3D) H.set(null, o.to);
      if (R.camera.position.distanceToSquared(_p.fromArray(A)) > 150 * 150) return;
      acc = Math.min(acc + dt, .1);
      while (acc >= 1 / 60 - 1e-6) { step(1 / 60); acc -= 1 / 60; }
      draw();
    },
    remove() { if (!root.parent) return; root.removeFromParent(); tube?.g.dispose(); links?.dispose(); F.drop(H); },
  };
  return H;
}

// ---------------------------------------------------------------- cloth
// pin: which points hold. shape(u, v) -> [x, y, z] in local space, v = 0 at the top.
const CLOTH = {
  flag: { w: 1.6, h: 1, pin: 'left', wind: 1.6, grav: .6, color: '#a32028', mat: 'cloth', art: 'flag' },
  pennant: { w: 1.8, h: .6, pin: 'left', wind: 1.8, grav: .5, color: '#c89a28', mat: 'cloth', taper: .95 },
  banner: { w: 1, h: 2, pin: 'top', wind: .7, grav: 1, color: '#8a1c24', mat: 'cloth', art: 'banner', tail: true },
  curtain: { w: 2.4, h: 3, pin: 'top', wind: .35, grav: 1, color: '#7a1e2a', mat: 'velvet', folds: 6 },
  cape: { w: .9, h: 1.3, pin: 'top', wind: .6, grav: 1, color: '#8a1820', mat: 'velvet', cape: true },
  sail: { w: 5, h: 4, pin: 'sail', wind: 1.2, grav: .4, color: '#e8dcc0', mat: 'linen', billow: .12 },
  sheet: { w: 2, h: 1.6, pin: 'top', wind: 1, grav: .9, color: '#f0ece0', mat: 'linen' },
  awning: { w: 3, h: 2, pin: 'corners', wind: .5, grav: .5, color: '#c84a3a', mat: 'linen', flat: .25, art: 'stripes' },
  tent: { w: 3, h: 2.4, pin: 'tent', wind: .35, grav: .6, color: '#c8b48a', mat: 'linen', tent: true },
  tablecloth: { w: 2.2, h: 1.6, pin: 'none', wind: .15, grav: 1, color: '#f2eee4', mat: 'linen', flat: 0 },
  tapestry: { w: 2, h: 2.6, pin: 'top', wind: .2, grav: 1.2, color: '#3a4a7a', mat: 'cloth', art: 'banner' },
  bunting: { w: 6, h: .4, pin: 'top', wind: 1.2, grav: .7, color: '#e04a4a', mat: 'cloth', bunting: true, art: 'bunting' },
};
export const CLOTHS = Object.keys(CLOTH);

const arts = new Map();
function art(kind, color, color2) {
  if (typeof document === 'undefined') return null;
  const key = kind + color + color2; if (arts.has(key)) return arts.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = kind === 'banner' ? 512 : 256; const g = c.getContext('2d'), W = c.width, H = c.height;
  const base = '#' + new THREE.Color(color).getHexString(), ink = color2 ? '#' + new THREE.Color(color2).getHexString() : '#e0b040';
  g.fillStyle = base; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = ink;
  const r = random(hash(key));
  if (kind === 'bunting') { for (let i = 0; i < 16; i++) { g.fillStyle = [base, '#f0c040', '#4a80d0', '#60b060', '#e080c0'][i % 5]; g.fillRect(i * 16, 0, 16, H); } }
  else if (kind === 'stripes') { g.fillStyle = color2 ? ink : '#f2ead8'; for (let i = 0; i < 8; i += 2) g.fillRect(i * 32, 0, 32, H); }
  else if (kind === 'flag') {
    g.fillRect(0, 0, W, 28); g.fillRect(0, H - 28, W, 28);
    g.beginPath(); g.moveTo(0, 60); g.lineTo(90, 128); g.lineTo(0, 196); g.fill();
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? 26 : 52; g.lineTo(165 + Math.cos(a) * q, 128 + Math.sin(a) * q); } g.fill();
  } else {
    g.lineWidth = 10; g.strokeRect(16, 14, W - 32, H); g.lineWidth = 3; g.strokeRect(30, 28, W - 60, H);
    g.beginPath(); g.arc(128, 170, 62, 0, 7); g.lineWidth = 8; g.stroke();
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 20 : 46; g.lineTo(128 + Math.cos(a) * q, 170 + Math.sin(a) * q); } g.fill();
    for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(60, 290 + i * 50); g.lineTo(128, 250 + i * 50); g.lineTo(196, 290 + i * 50); g.lineWidth = 14; g.stroke(); }
  }
  for (let i = 0; i < 700; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.04)'; g.fillRect(r() * W, r() * H, 2 + r() * 10, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; arts.set(key, t); return t;
}
let artN = 0; const artMats = new Map();
function clothMat(R, C, o, w, h) {
  if (o.material?.isMaterial) return o.material;
  const color = o.color ?? C.color, lib = typeof o.material === 'string' ? o.material : C.mat;
  const map = o.map || (o.art !== false && (o.art || C.art) ? art(o.art || C.art, color, o.color2) : null);
  if (!map || !R.shade) return R.material(lib, { color, side: 'double', pom: 0 });
  const key = map.uuid + lib + w.toFixed(2) + h.toFixed(2); if (artMats.has(key)) return artMats.get(key);
  const m = R.material(lib, { color: '#ffffff', side: 'double', pom: 0, weather: 0, _fx: ++artN });
  R.shade(m, 'fxcloth', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D cTex; uniform vec3 cInv;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 cu = vSUv * cInv.xy; if (cInv.z > .5) cu.y = 1. - cu.y; diffuseColor.rgb *= texture2D(cTex, cu).rgb; }');
  }, { cTex: { value: map }, cInv: { value: new THREE.Vector3(1 / w, 1 / h, map.flipY ? 1 : 0) } });
  artMats.set(key, m); return m;
}

export function createCloth(R, F, o = {}) {
  const kind = CLOTH[o.kind] ? o.kind : 'banner', C = CLOTH[kind];
  const w = o.w || o.width || C.w, h = o.h || o.height || C.h, tail = o.tail ?? C.tail;
  const sim = R.q.cloth !== false && TUNE.on.cloth && o.still !== true;
  const res = [.3, .25, .18, .13, .1][R.q.level] * Math.max(1, Math.sqrt(w * h) / 2);
  let nx = clamp(Math.round(w / res), 4, 24), ny = clamp(Math.round(h / res), 3, 24);
  if (C.tent) nx += nx % 2;
  if (C.bunting) { nx = 47; ny = 2; }
  if (C.folds) nx = Math.max(nx, C.folds * 4 > 24 ? 24 : C.folds * 4);
  const N = (nx + 1) * (ny + 1), id = (i, j) => j * (nx + 1) + i;

  // local rest shape. pos is the top centre (or the top of the hoist for flags).
  const rest = new Float32Array(N * 3), pin = o.pin || C.pin;
  const hoist = (pin === 'left') && o.anchor !== 'center';
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let u = i / nx; const v = j / ny; if (C.bunting) u = (Math.floor(i / 3) + (i % 3) / 2) / 16;
    let x = (u - .5) * w, y = -v * h, z = 0;
    if (hoist) x = u * w;
    if (C.taper) y = -h / 2 + (y + h / 2) * (1 - C.taper * u);
    if (tail) y += Math.min(h * .18, w * .35) * (1 - Math.abs(u * 2 - 1)) * clamp((v - .7) / .3);
    if (C.folds) z = Math.sin(u * C.folds * 6.283 + .8) * Math.min(.14, w / C.folds * .35);
    if (C.cape) { const a = (u - .5) * 2.8, r = w * (.3 + v * .45) * (1 + .08 * Math.sin(u * 25) * v); x = Math.sin(a) * r; z = -Math.cos(a) * r * .7 + w * .1; }
    if (C.billow) z = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * C.billow * w;
    if (C.flat !== undefined) { z = (v - .5) * h; y = -v * h * C.flat; if (C.flat) z = v * h; }
    if (C.tent) { const s = u * 2 - 1; x = s * w / 2; y = -Math.abs(s) * h; z = (v - .5) * (o.d || w * 1.2); }
    if (C.tent) nx += nx % 2;
  if (C.bunting) { y -= Math.sin(u * Math.PI) * w * .06; }
    rest.set([x, y, z], id(i, j) * 3);
  }
  const pinned = (i, j) => {
    const u = i / nx, v = j / ny;
    if (typeof pin === 'function') return pin(u, v);
    switch (pin) {
      case 'left': return i === 0; case 'right': return i === nx; case 'top': return j === 0; case 'bottom': return j === ny;
      case 'corners': return (i === 0 || i === nx) && (j === 0 || j === ny);
      case 'top2': case 'topcorners': return (i === 0 || i === nx) && j === 0;
      case 'sail': return j === 0 || ((i === 0 || i === nx) && j === ny);
      case 'edges': return i === 0 || i === nx || j === 0 || j === ny;
      case 'sides': return i === 0 || i === nx;
      case 'tent': return i === nx >> 1 || i === 0 || i === nx;
      case 'center': return Math.abs(u - .5) < .3 && Math.abs(v - .5) < .3;
      default: return false;
    }
  };

  const V = new Verlet(N); V.drag = .03;
  const frame = new THREE.Matrix4(), pos = new THREE.Vector3().fromArray(arr(o.pos || o.at) || [0, 2, 0]);
  let yaw = o.yaw || 0;
  const setFrame = () => frame.makeRotationY(yaw).setPosition(pos);
  setFrame();
  const world = (k, out) => out.fromArray(rest, k * 3).applyMatrix4(frame);
  const place = () => { for (let k = 0; k < N; k++) { world(k, _p); V.put(k, _p.x, _p.y, _p.z); } };
  place();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const k = id(i, j); if (pinned(i, j)) V.w[k] = 0;
    if (C.bunting && i % 3 === 2) { if (j < ny) V.link(k, k + nx + 1); continue; }
    if (i < nx) V.link(k, k + 1); if (j < ny) V.link(k, k + nx + 1);
    if (i < nx && j < ny) { V.link(k, k + nx + 2, undefined, .5); V.link(k + 1, k + nx + 1, undefined, .5); }
    if (i < nx - 1 && !(C.bunting && i % 3)) V.link(k, k + 2, undefined, C.folds ? .8 : .15); if (j < ny - 1) V.link(k, k + 2 * (nx + 1), undefined, .15);
  }
  if (C.billow || C.tent || C.flat) for (const l of V.links) l.len *= 1.02;
  // tethers keep hanging cloth from stretching
  if (pin === 'top' || pin === 'left') for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = pin === 'top' ? id(i, 0) : id(0, j), k = id(i, j); if (a !== k && (i + j) % 2 === 0) { V.link(a, k, undefined, 1, true); V.links[V.links.length - 1].len *= 1.03; } }

  // colliders: [{ box: [cx,cy,cz,sx,sy,sz] } | { sphere: [x,y,z,r] }] in world space
  const cols = [...(o.colliders || o.collide || [])];
  if (kind === 'tablecloth' && !cols.length) { const tw = o.table?.[0] ?? w * .7, td = o.table?.[1] ?? h * .65; cols.push({ box: [pos.x, pos.y - .4, pos.z, tw, .8, td], yaw }); }

  const g = new THREE.BufferGeometry(), uv = new Float32Array(N * 2), idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const k = id(i, j); uv[k * 2] = i / nx * w; uv[k * 2 + 1] = j / ny * h;
    if (C.bunting) uv[k * 2] = (Math.floor(i / 3) + .3 + (i % 3) * .2) / 16 * w;
    if (i < nx && j < ny) {
      if (C.tent) nx += nx % 2;
  if (C.bunting) { if (j === 0 && i % 3 === 0) idx.push(k, id(i + 1, ny), k + 2); continue; }
      idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(V.p, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, clothMat(R, C, o, w, h)); mesh.name = 'cloth:' + kind; mesh.frustumCulled = false;
  mesh.castShadow = R.q.level >= 2; mesh.receiveShadow = true; mesh.userData.noGi = true;
  F.root.add(mesh);

  const gy = F.ground(pos.x, pos.y, pos.z) + .01;
  const windK = (o.wind ?? 1) * C.wind * TUNE.clothWind, grav = TUNE.gravity * (o.gravity ?? C.grav);
  let t = (hash(String(o.pos)) % 1000) / 10, acc = 0, open = o.open || 0, settled = 0;

  function collide() {
    const p = V.p, actors = F.actorsNear ? F.actorsNear(pos.x, pos.z, Math.max(w, h) + 1) : null;
    for (let k = 0; k < N; k++) {
      if (!V.w[k]) continue; const a = k * 3;
      if (p[a + 1] < gy) { p[a + 1] = gy; V.o[a] += (p[a] - V.o[a]) * .5; V.o[a + 2] += (p[a + 2] - V.o[a + 2]) * .5; }
      for (const c of cols) {
        if (c.sphere) { const [x, y, z, r] = c.sphere, dx = p[a] - x, dy = p[a + 1] - y, dz = p[a + 2] - z, d = Math.hypot(dx, dy, dz); if (d < r && d > 1e-5) { p[a] = x + dx / d * r; p[a + 1] = y + dy / d * r; p[a + 2] = z + dz / d * r; } }
        else if (c.box) {
          const [x, y, z, sx, sy, sz] = c.box, cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0), dx = p[a] - x, dz = p[a + 2] - z;
          let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ly = p[a + 1] - y;
          const ex = sx / 2 + .015 - Math.abs(lx), ey = sy / 2 + .015 - Math.abs(ly), ez = sz / 2 + .015 - Math.abs(lz);
          if (ex <= 0 || ey <= 0 || ez <= 0) continue;
          if (ey <= ex && ey <= ez) { ly += Math.sign(ly || 1) * ey; V.o[a] += (p[a] - V.o[a]) * .8; V.o[a + 2] += (p[a + 2] - V.o[a + 2]) * .8; }
          else if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez;
          p[a] = x + lx * cs + lz * sn; p[a + 1] = y + ly; p[a + 2] = z - lx * sn + lz * cs;
        }
      }
      if (actors) for (const A of actors) {
        const r = A.r * (A.size || 1) * .9, dx = p[a] - A.pos[0], dz = p[a + 2] - A.pos[2];
        if (p[a + 1] < A.pos[1] || p[a + 1] > A.pos[1] + A.h * (A.size || 1)) continue;
        const d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { p[a] = A.pos[0] + dx / d * r; p[a + 2] = A.pos[2] + dz / d * r; }
      }
    }
  }

  function step(dt) {
    t += dt;
    const inside = R.look?.interior ? .25 : 1;
    let wx = R.wind.x, wz = R.wind.y, ws = Math.hypot(wx, wz);
    if (hoist) { // flags stream away from their pole
      const fx = Math.cos(yaw), fz = -Math.sin(yaw), s = Math.max(1.5, ws);
      wx = (wx / (ws || 1)) * .5 + fx; wz = (wz / (ws || 1)) * .5 + fz; const l = Math.hypot(wx, wz) || 1; wx = wx / l * s * 2; wz = wz / l * s * 2;
    } else if (ws < .3) { wx = .3; wz = .1; }
    const gust = (.65 + .35 * Math.sin(t * .7) + .2 * Math.sin(t * 1.9 + 1)) * windK * (hoist ? 1 : inside);
    V.integrate(dt, wx * gust * .5, -grav, wz * gust * .5);
    // travelling ripples across the sheet
    const nrm = g.attributes.normal.array, p = V.p, d2 = dt * dt;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = id(i, j); if (!V.w[k]) continue; const a = k * 3;
      const ph = t * 5 - (hoist ? i / nx * w : j / ny * h) * 3 - i * .3;
      const f = (Math.sin(ph) * .8 + Math.sin(ph * 1.7 + j) * .4 + (nrm[a] * wx + nrm[a + 2] * wz) * .8) * gust * d2 * 1.5;
      p[a] += nrm[a] * f; p[a + 1] += nrm[a + 1] * f; p[a + 2] += nrm[a + 2] * f;
    }
    V.solve(TUNE.clothIters);
    collide();
  }
  function repin() {
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = id(i, j); if (V.w[k]) continue;
      _p.fromArray(rest, k * 3);
      if (open) _p.x = (o.side === 'right' ? w / 2 : -w / 2) + (_p.x - (o.side === 'right' ? w / 2 : -w / 2)) * (1 - open * .75);
      _p.applyMatrix4(frame); V.put(k, _p.x, _p.y, _p.z);
    }
  }
  const draw = () => { g.attributes.position.needsUpdate = true; g.computeVertexNormals(); };
  draw();
  if (kind === 'tablecloth' || pin === 'none') { for (let i = 0; i < 120; i++) step(1 / 60); }
  else if (sim) for (let i = 0; i < 30; i++) { step(1 / 60); if (i % 10 === 0) g.computeVertexNormals(); }
  else if (hoist || C.flat === undefined) { // a frozen ripple stands in for motion
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = id(i, j); if (!V.w[k]) continue; _p.fromArray(rest, k * 3); _p.z += Math.sin(i * .9 + j * .5) * .04 * Math.max(w, h) * (hoist ? i / nx : j / ny); _p.applyMatrix4(frame); V.put(k, _p.x, _p.y, _p.z); }
  }
  draw();

  const H = {
    object: mesh, sim: V,
    // set({ pos, yaw, open }) ; open 0..1 gathers a curtain to one side
    set(q = {}) {
      if (q.pos || q.at) { _p.fromArray(arr(q.pos || q.at)); const jump = _p.distanceTo(pos) > 3; pos.copy(_p); if (q.yaw !== undefined) yaw = q.yaw; setFrame(); if (jump || !sim) { place(); draw(); } }
      else if (q.yaw !== undefined) { yaw = q.yaw; setFrame(); if (!sim) { place(); draw(); } }
      if (q.open !== undefined) open = q.open;
      if (q.visible !== undefined) mesh.visible = q.visible;
      repin(); settled = 0; return H;
    },
    push(v) { V.kick(v[0] / 60, v[1] / 60, v[2] / 60); settled = 0; return H; },
    release() { V.w.fill(1); settled = 0; return H; },
    update(dt) {
      if (!sim || !mesh.visible || dt <= 0) return;
      if (o.attach?.isObject3D) { o.attach.getWorldPosition(_p); H.set({ pos: _p.toArray() }); }
      const d = R.camera.position.distanceTo(pos); if (d > 60 + w * 4) return;
      if (kind === 'tablecloth' && (settled += dt) > 4) return;
      acc = Math.min(acc + dt, .07);
      const st = d > 25 ? 1 / 30 : 1 / 60;
      let moved = false;
      while (acc >= st - 1e-6) { step(st); acc -= st; moved = true; }
      if (moved) draw();
    },
    remove() { if (!mesh.parent) return; mesh.removeFromParent(); g.dispose(); F.drop(H); },
  };
  return H;
}
