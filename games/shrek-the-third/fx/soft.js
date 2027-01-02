// Ropes, chains and cloth on screen.
import * as THREE from '../vendor/three.module.min.js';
import { Rope, Cloth } from './physics.js';
import { TUNE } from './tuning.js';
import { rng } from '../core/math.js';

const ROPES = {
  rope: { w: 0.025, col: '#b89a68', rough: 0.95, twist: 1 }, chain: { w: 0.03, col: '#6a6c72', rough: 0.45, metal: 0.9 },
  hair: { w: 0.05, col: '#e8c060', rough: 0.5, twist: 0.6 }, vine: { w: 0.03, col: '#4a6a2a', rough: 0.8, twist: 0.7 },
  string: { w: 0.006, col: '#e8e0d0', rough: 0.9 }, wire: { w: 0.008, col: '#555860', rough: 0.4, metal: 0.8 },
  ribbon: { w: 0.03, col: '#c8283a', rough: 0.6 }, fuse: { w: 0.012, col: '#6a5a48', rough: 1, twist: 1 }, kelp: { w: 0.04, col: '#5a6a28', rough: 0.5 },
};
export const ROPE_KINDS = Object.keys(ROPES);

let twistTex, linkGeo;
function twist() {
  if (twistTex) return twistTex;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = ((x / N) * 3 + (y / N) * 2) % 1, v = 0.55 + 0.45 * Math.sin(u * Math.PI) ** 0.6, f = 0.92 + 0.08 * Math.sin((x - y) * 1.3); const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 * v * f; d[i + 3] = 255; }
  twistTex = new THREE.DataTexture(d, N, N); twistTex.wrapS = twistTex.wrapT = THREE.RepeatWrapping; twistTex.generateMipmaps = true; twistTex.minFilter = THREE.LinearMipmapLinearFilter; twistTex.magFilter = THREE.LinearFilter; twistTex.colorSpace = THREE.SRGBColorSpace; twistTex.needsUpdate = true;
  return twistTex;
}
function link() { // a stadium-shaped link, long axis +Y, unit length 1
  if (linkGeo) return linkGeo;
  const g = new THREE.TorusGeometry(0.26, 0.09, 6, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getY(i) > 0 ? 0.2 : -0.2));
  return (linkGeo = g);
}

const _a = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

export function makeRope(F, o) {
  const kind = ROPES[o.kind] ? o.kind : 'rope', D = ROPES[kind], w = o.radius || (o.width ? o.width / 2 : D.w); // w is the radius
  const st = { ...o };
  const A = () => F.point(st.from ?? st.a ?? st.pos, st.fromSocket || st.socket) || [0, 2, 0], B = () => (st.to ?? st.b) == null ? null : F.point(st.to ?? st.b, st.toSocket || st.socket);
  const a0 = A(), b0 = B(), span = b0 ? Math.hypot(b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]) : 0;
  const len = Math.max(0.1, o.length ?? (b0 ? span * (1 + (o.slack ?? 0.08)) + 0.01 : 3));
  const n = o.segments || Math.max(8, Math.min(32, Math.round(len * 5)));
  const rope = new Rope([...a0], b0 && [...b0], len, n); if (o.gravity != null) rope.grav = o.gravity;
  const mat = F.R.shade(new THREE.MeshStandardMaterial({ color: new THREE.Color(o.color || o.tint || D.col), roughness: D.rough, metalness: D.metal || 0, map: D.twist ? twist() : null }), { kind: kind === 'hair' ? 'hair' : D.metal ? 'metal' : 'cloth', character: false });
  let mesh, geo; const sides = w < 0.012 ? 4 : 6, chain = kind === 'chain';
  const pitch = w * 3.2, maxLinks = Math.min(400, Math.ceil((len * 1.5) / pitch) + 2);
  if (chain) { mesh = new THREE.InstancedMesh(link(), mat, maxLinks); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  else {
    geo = new THREE.BufferGeometry(); const vc = n * (sides + 1), idx = [], uv = new Float32Array(vc * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j <= sides; j++) { const v = i * (sides + 1) + j; uv[v * 2] = j / sides; uv[v * 2 + 1] = ((i / (n - 1)) * len) / (w * 8); if (i < n - 1 && j < sides) idx.push(v, v + 1, v + sides + 1, v + 1, v + sides + 2, v + sides + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    mesh = new THREE.Mesh(geo, mat);
  }
  mesh.frustumCulled = false; mesh.castShadow = w > 0.015; mesh.receiveShadow = true; mesh.name = 'fx:' + kind;
  (o.parent || F.root).add(mesh);
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];
  function draw() {
    const P = rope.P;
    if (chain) {
      let L = 0; for (let i = 3; i < n * 3; i += 3) L += Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2], P[i + 2] - P[i - 1]);
      const cnt = Math.min(maxLinks, Math.max(2, Math.round(L / pitch))), s = (L / cnt) * 1.45;
      for (let i = 0; i < cnt; i++) {
        const u = (i + 0.5) / cnt; rope.at(u, tmp); rope.at(Math.min(1, u + 0.5 / cnt), tmp2); _t.set(tmp2[0] - tmp[0], tmp2[1] - tmp[1], tmp2[2] - tmp[2]);
        if (_t.lengthSq() < 1e-12) _t.set(0, 1, 0); _t.normalize();
        _n.set(0, 1, 0); if (Math.abs(_t.y) > 0.95) _n.set(1, 0, 0); _b.crossVectors(_t, _n).normalize(); _n.crossVectors(_b, _t);
        if (i % 2) _m.makeBasis(_b, _t, _n); else _m.makeBasis(_n, _t, _a.copy(_b).negate());
        _m.scale(_s.set(s, s, s)).setPosition(tmp[0], tmp[1], tmp[2]); mesh.setMatrixAt(i, _m);
      }
      mesh.count = cnt; mesh.instanceMatrix.needsUpdate = true; return;
    }
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(n - 1, i + 1) * 3;
      _t.set(P[i1] - P[i0], P[i1 + 1] - P[i0 + 1], P[i1 + 2] - P[i0 + 2]).normalize();
      if (i === 0) { _n.set(0.3, 0.1, 1); }
      _b.crossVectors(_t, _n); if (_b.lengthSq() < 1e-8) _b.set(1, 0, 0); _b.normalize(); _n.crossVectors(_b, _t);
      const r = w * (o.taper ? 1 - (o.taper * i) / (n - 1) : 1);
      for (let j = 0; j <= sides; j++) {
        const an = (j / sides) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), v = (i * (sides + 1) + j) * 3;
        const x = _n.x * c + _b.x * s, y = _n.y * c + _b.y * s, z = _n.z * c + _b.z * s;
        nor[v] = x; nor[v + 1] = y; nor[v + 2] = z; pos[v] = P[i * 3] + x * r; pos[v + 1] = P[i * 3 + 1] + y * r; pos[v + 2] = P[i * 3 + 2] + z * r;
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  }
  const wind = [0, 0, 0]; let a = a0, b = b0, gy = null;
  const H = {
    object: mesh, rope, kind,
    set(p = {}) { Object.assign(st, p); if (p.length) rope.len = p.length; if (p.color) mat.color.set(p.color); if ('to' in p) rope.b = p.to; if (p.visible !== undefined) mesh.visible = p.visible; return H; },
    at: u => rope.at(u), get end() { return rope.at(1); },
    remove() { F.soft.delete(H); mesh.removeFromParent(); geo?.dispose(); if (chain) mesh.dispose(); mat.dispose(); },
    stop() { H.remove(); },
    _pre() { a = A(); b = B(); if (b && st.taut) rope.len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const g = F.ground(a[0], a[1], a[2]); gy = g == null ? null : g + w; const W = F.R.wind, k = (o.wind ?? (chain ? 0.2 : 1)) * W.z * 1.5; wind[0] = W.x * k; wind[2] = W.y * k; },
    _step(dt) { rope.step(dt, a, b, wind, gy); },
    _draw: draw,
  };
  H._pre(); for (let i = 0; i < 40; i++) rope.step(1 / 60, a, b, null, gy); draw();
  return H;
}

// ---------------------------------------------------------------- cloth
const CLOTH = {
  flag: { size: [1.6, 1], pin: 'left', col: '#b02a30', trim: '#f0c040', emblem: 'crown', wind: 30, grav: 3, fly: true },
  pennant: { size: [1.8, 0.7], pin: 'left', col: '#2a4a9a', trim: '#f0e0b0', emblem: 'none', wind: 30, grav: 3, fly: true, cut: 'pennant' },
  banner: { size: [1.2, 2.6], pin: 'top', col: '#8a1e2e', trim: '#e8b840', emblem: 'crown', wind: 3, grav: 9, cut: 'swallow' },
  curtain: { size: [3, 4], pin: 'top', col: '#8a1424', trim: '#d8a838', emblem: 'none', wind: 0.6, grav: 12, folds: 7 },
  sail: { size: [6, 5], pin: 'all', col: '#e8dcc0', trim: '#a83228', emblem: 'none', wind: 9, grav: 3, billow: true },
  tapestry: { size: [2.4, 3], pin: 'top', col: '#3a5a48', trim: '#c8a050', emblem: 'tree', wind: 0.5, grav: 12 },
  sheet: { size: [2, 2], pin: 'corners', col: '#e8e4dc', trim: '#e8e4dc', emblem: 'none', wind: 5, grav: 9 },
  cape: { size: [0.8, 1.3], pin: 'top', col: '#7a1a2a', trim: '#d8a838', emblem: 'none', wind: 4, grav: 9 },
};
export const CLOTH_KINDS = Object.keys(CLOTH);

const texCache = new Map();
function emblem(c, kind, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.beginPath();
  const P = pts => { pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); };
  if (kind === 'crown') { P([[-40, 25], [-48, -25], [-22, -2], [0, -38], [22, -2], [48, -25], [40, 25]]); c.fill(); c.fillRect(-40, 30, 80, 10); }
  else if (kind === 'cross') { c.fillRect(-10, -50, 20, 100); c.fillRect(-50, -10, 100, 20); }
  else if (kind === 'star' || kind === 'sun') { const n = kind === 'sun' ? 12 : 5; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.283 - 1.5708, r = i % 2 ? (n > 5 ? 30 : 20) : 48; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }
  else if (kind === 'fleur' || kind === 'lily') { c.ellipse(0, -15, 11, 32, 0, 0, 7); c.ellipse(-24, 0, 10, 22, -0.7, 0, 7); c.ellipse(24, 0, 10, 22, 0.7, 0, 7); c.fill(); c.fillRect(-26, 14, 52, 9); c.beginPath(); P([[-8, 22], [8, 22], [16, 44], [-16, 44]]); c.fill(); }
  else if (kind === 'skull') { c.lineWidth = 11; c.lineCap = 'round'; c.moveTo(-40, -30); c.lineTo(40, 40); c.moveTo(40, -30); c.lineTo(-40, 40); c.stroke(); c.beginPath(); c.arc(0, -8, 28, 0, 7); c.fill(); c.fillRect(-15, 10, 30, 24); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(0,0,0,.85)'; for (const e of [-11, 11]) { c.beginPath(); c.arc(e, -6, 8, 0, 7); c.fill(); } }
  else if (kind === 'shield') { c.moveTo(-36, -40); c.lineTo(36, -40); c.lineTo(36, 0); c.quadraticCurveTo(34, 30, 0, 48); c.quadraticCurveTo(-34, 30, -36, 0); c.fill(); }
  else if (kind === 'tree' || kind === 'onion') { if (kind === 'tree') { c.arc(0, -14, 30, 0, 7); c.fill(); c.fillRect(-6, 0, 12, 46); } else { c.moveTo(0, -48); c.bezierCurveTo(10, -20, 44, -14, 40, 14); c.bezierCurveTo(36, 44, -36, 44, -40, 14); c.bezierCurveTo(-44, -14, -10, -20, 0, -48); c.fill(); } }
  else if (kind === 'moon') { c.arc(0, 0, 40, 0.6, 5.68); c.quadraticCurveTo(-10, 0, 32, 22.6); c.fill(); }
  else if (kind === 'heart') { c.moveTo(0, 40); c.bezierCurveTo(-60, 0, -30, -50, 0, -20); c.bezierCurveTo(30, -50, 60, 0, 0, 40); c.fill(); }
  else if (kind === 'diamond') { P([[0, -48], [34, 0], [0, 48], [-34, 0]]); c.fill(); }
  else if (typeof kind === 'string' && kind.length <= 3) { c.font = 'bold 90px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(kind, 0, 5); }
  c.restore();
}
function clothTexture(kind, D, col, trim, em, aspect, cut, pattern) {
  const key = [kind, col, trim, em, aspect.toFixed(1), cut, pattern].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const W = aspect >= 1 ? 256 : Math.max(64, Math.round(256 * aspect)), H = aspect >= 1 ? Math.max(64, Math.round(256 / aspect)) : 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rng(key.length * 7 + W), m = Math.min(W, H);
  c.fillStyle = col; c.fillRect(0, 0, W, H);
  c.fillStyle = c.strokeStyle = trim;
  if (pattern === 'stripes') for (let i = 1; i < 6; i += 2) c.fillRect(0, (i * H) / 6, W, H / 6);
  else if (pattern === 'vstripes') for (let i = 1; i < 7; i += 2) c.fillRect((i * W) / 7, 0, W / 7, H);
  else if (pattern === 'check') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect((i * W) / 4, (j * H) / 4, W / 4, H / 4);
  else if (pattern === 'split') c.fillRect(W / 2, 0, W / 2, H);
  else if (pattern === 'bend') { c.beginPath(); c.moveTo(0, H); c.lineTo(W, 0); c.lineTo(W, H); c.fill(); }
  if (kind === 'sail') { c.fillStyle = 'rgba(90,70,40,.18)'; for (let i = 1; i < 8; i++) c.fillRect((i * W) / 8, 0, 2, H); c.fillStyle = 'rgba(120,100,70,.25)'; c.fillRect(W * 0.62, H * 0.6, W * 0.14, H * 0.16); const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(80,60,30,0)'); g.addColorStop(1, 'rgba(80,60,30,.25)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  else if (kind === 'curtain') { c.fillRect(0, H - m * 0.07, W, m * 0.07); c.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < W; x += 6) c.fillRect(x, H - m * 0.07, 2, m * 0.07); }
  else if (kind !== 'sheet' && !pattern) {
    c.lineWidth = m * 0.06; const i = m * 0.07;
    if (cut === 'swallow') { c.beginPath(); c.moveTo(i, -5); c.lineTo(i, H - i * 1.5); c.lineTo(W / 2, H * 0.8 - i); c.lineTo(W - i, H - i * 1.5); c.lineTo(W - i, -5); c.stroke(); }
    else if (cut !== 'pennant') c.strokeRect(i, i, W - 2 * i, H - 2 * i);
    else c.fillRect(0, 0, W * 0.12, H);
  }
  if (kind === 'tapestry') { c.globalAlpha = 0.25; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(r() * W, r() * H, 3 + r() * 5, 0, 7); c.fill(); } c.globalAlpha = 1; }
  c.fillStyle = c.strokeStyle = trim;
  if (em && em !== 'none') emblem(c, em, W / 2, cut === 'swallow' ? H * 0.4 : H / 2, m * 0.55);
  // weave and wear
  for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; c.fillRect(r() * W, r() * H, 1 + r() * 6, 1); }
  for (let y = 0; y < H; y += 3) { c.fillStyle = 'rgba(0,0,0,.035)'; c.fillRect(0, y, W, 1); }
  if (cut) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath();
    if (cut === 'swallow') { c.moveTo(-1, H + 1); c.lineTo(W / 2, H * 0.8); c.lineTo(W + 1, H + 1); }
    else if (cut === 'point') { c.moveTo(-1, H * 0.8); c.lineTo(W / 2, H); c.lineTo(W + 1, H * 0.8); c.lineTo(W + 1, H + 1); c.lineTo(-1, H + 1); }
    else if (cut === 'pennant') { c.moveTo(0, -1); c.lineTo(W + 1, -1); c.lineTo(W + 1, H + 1); c.lineTo(0, H + 1); c.lineTo(W, H / 2); }
    c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
export function trimCloth() { for (const t of texCache.values()) t.dispose(); texCache.clear(); }

const hex = c => (c == null ? null : '#' + new THREE.Color(c).getHexString());

export function makeCloth(F, o) {
  const kind = CLOTH[o.kind] ? o.kind : 'banner', D = CLOTH[kind], st = { ...o };
  const [w, h] = Array.isArray(o.size) ? o.size : typeof o.size === 'number' ? [o.size, (o.size * D.size[1]) / D.size[0]] : [o.width || D.size[0], o.height || D.size[1]];
  const sim = (F.R.q.cloth ?? 1) > 0 && o.simulate !== false, res = sim ? (F.R.q.detail >= 3 ? 12 : 8) : 8;
  const nx = Math.max(3, Math.round(res * Math.min(1, w / h) + (D.folds ? 8 : 0))), ny = Math.max(3, Math.round(res * Math.min(1, h / w)));
  const pin = typeof o.pin === 'string' ? ({ side: 'left', pole: 'left', hoist: 'left', top2: 'corners', four: 'all' }[o.pin] || o.pin) : D.pin;
  const cl = new Cloth(w, h, nx, ny, pin);
  if (D.billow) for (let i = 0; i < cl.C.length; i += 4) cl.C[i + 2] *= 1.06;
  const geo = new THREE.PlaneGeometry(w, h, nx, ny); // same vertex order as Cloth: row by row from the top left
  geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  let map = o.map || o.texture || null;
  if (typeof map === 'string') map = null;
  else if (map && !map.isTexture) { map = map.getContext || map.width ? new THREE.CanvasTexture(map) : null; if (map) map.colorSpace = THREE.SRGBColorSpace; }
  const own = !map;
  const col = hex(o.color || o.tint) || D.col;
  if (!map) map = clothTexture(kind, D, col, hex(o.trim) || D.trim, o.emblem ?? D.emblem, w / h, o.cut === undefined ? D.cut : o.cut, o.pattern);
  const mat = o.material || F.R.shade(new THREE.MeshStandardMaterial({ map, color: own ? 0xffffff : new THREE.Color(o.color || 0xffffff), roughness: kind === 'curtain' ? 0.8 : 0.9, side: THREE.DoubleSide, alphaTest: 0.5 }), { kind: 'cloth', thin: kind === 'curtain' ? 0.1 : 0.5, sss: 0.4, character: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  // pos is the top centre of a hanging cloth, or the top of the hoist for a flag
  const obj = new THREE.Group(); obj.name = 'fx:' + kind; obj.add(mesh);
  mesh.position.x = pin === 'left' ? 0 : -w / 2; if (o.center) mesh.position.y = h / 2;
  const place = () => { const p = F.point(st.attach || st.follow || st.pos || [0, h, 0]); if (p) obj.position.set(p[0] + (st.offset?.[0] || 0), p[1] + (st.offset?.[1] || 0), p[2] + (st.offset?.[2] || 0)); };
  place(); obj.rotation.y = o.yaw || 0;
  (o.parent || F.root).add(obj);
  let open = o.open ?? 0, openT = open, t = (o.pos?.[0] || 0) * 1.7;
  const pos = geo.attributes.position.array, wind = [0, 0, 0], fold = D.folds || 0;
  const write = () => {
    for (let k = 0; k < cl.n; k++) {
      const i = k * 3, u = cl.R[i] / w; let z = cl.P[i + 2];
      if (fold) z += Math.sin(u * fold * Math.PI * 2) * (0.05 + open * 0.12) * Math.min(1.5, w / 2);
      pos[i] = cl.P[i]; pos[i + 1] = cl.P[i + 1]; pos[i + 2] = z;
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  const H = {
    object: obj, mesh, cloth: cl, kind, material: mat,
    set(p = {}) {
      Object.assign(st, p); if (p.yaw !== undefined) obj.rotation.y = p.yaw; if (p.open !== undefined) openT = p.open; if (p.visible !== undefined) obj.visible = p.visible;
      if (p.color || p.tint) { if (own && !o.material) mat.map = clothTexture(kind, D, hex(p.color || p.tint), hex(st.trim) || D.trim, st.emblem ?? D.emblem, w / h, o.cut === undefined ? D.cut : o.cut, o.pattern); else mat.color.set(p.color || p.tint); }
      if (p.pos) place(); return H;
    },
    remove() { F.soft.delete(H); obj.removeFromParent(); geo.dispose(); if (!o.material) mat.dispose(); },
    stop() { H.remove(); },
    _pre(dt) {
      if (st.attach || st.follow) place();
      open += (openT - open) * Math.min(1, dt * 3); cl.gather = open * 0.75;
      obj.getWorldPosition(_a); H.far = _a.distanceTo(F.cam) > TUNE.clothCullM + w * 4;
      const W = F.R.wind, yaw = obj.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), str = (st.wind ?? 1) * Math.max(D.fly ? 0.6 : 0.15, W.z);
      const lx = (W.x * c - W.y * s) * str, lz = (W.x * s + W.y * c) * str;
      if (D.fly) { wind[0] = D.wind * Math.min(2, 0.6 + str * 0.5); wind[1] = 2.5; wind[2] = lz * 2; }
      else if (D.billow) { wind[0] = lx; wind[1] = 0; wind[2] = (st.billow ?? 1) * D.wind * (0.6 + str * 0.5) * 2; }
      else { const k = D.wind * (st.wind ?? 1); wind[0] = lx * k * 0.5; wind[1] = 0; wind[2] = (lz + 0.5 * Math.sin(t * 0.7)) * k + (st.wind ?? 1) * 0.6; }
      t += dt;
    },
    _step(dt) { if (sim && !H.far) cl.step(dt, wind, D.grav); },
    _draw() {
      if (H.far && H.drawn) return;
      if (!sim) { // cheap travelling wave where simulation is off
        const amp = Math.min(w, h) * (D.fly ? 0.12 : D.billow ? 0.1 : 0.03) * (st.wind ?? 1);
        for (let k = 0; k < cl.n; k++) { const i = k * 3, u = cl.R[i] / w, v = -cl.R[i + 1] / h; cl.P[i] = cl.R[i] * (1 - cl.gather); cl.P[i + 1] = cl.R[i + 1];
          cl.P[i + 2] = D.billow ? Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * amp * 1.5 : pin === 'left' ? Math.sin(t * 6 - u * 7 + v) * amp * u : Math.sin(t * 2 + u * 4 + v * 3) * amp * v; }
      }
      write(); H.drawn = true;
    },
  };
  H._pre(0); if (sim) for (let i = 0; i < (D.fly || D.billow ? 60 : 10); i++) cl.step(1 / 60, wind, D.grav);
  H.far = false; H._draw();
  return H;
}
