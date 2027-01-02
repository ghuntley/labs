// The black cat: one seamless skinned body, sculpted from blended shapes and walked on planted feet.
// state 0 idle, 1 walk, 2 shiver.
import { THREE, mesh, once, glowTex, canvasTex } from './core.js';
import { whenTrimmed } from './decals.js';
import { rng } from '../../../core/util.js';

let shared = null;
whenTrimmed(() => { shared = null; });

// ---------------------------------------------------------------- skeleton (rest pose, +Z forward, metres)
const TAIL = 9, TAIL_LEN = 0.031, TZ = -0.165;
const BONES = [   // name, parent, position
  ['hips', null, [0, 0.225, -0.1]], ['spine', 'hips', [0, 0.23, -0.01]], ['chest', 'spine', [0, 0.225, 0.07]],
  ['neck', 'chest', [0, 0.245, 0.125]], ['head', 'neck', [0, 0.29, 0.17]],
];
for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
  BONES.push(['ear' + k, 'head', [s * 0.03, 0.335, 0.185]]);
  BONES.push(['arm' + k, 'chest', [s * 0.034, 0.21, 0.1]], ['fore' + k, 'arm' + k, [s * 0.034, 0.136, 0.085]], ['paw' + k, 'fore' + k, [s * 0.032, 0.03, 0.098]]);
  BONES.push(['thigh' + k, 'hips', [s * 0.04, 0.215, -0.11]], ['shin' + k, 'thigh' + k, [s * 0.042, 0.149, -0.068]], ['hock' + k, 'shin' + k, [s * 0.038, 0.078, -0.138]], ['toe' + k, 'hock' + k, [s * 0.037, 0.016, -0.128]]);
}
for (let i = 0; i < TAIL; i++) BONES.push(['tail' + i, i ? 'tail' + (i - 1) : 'hips', [0, 0.25, TZ - i * TAIL_LEN]]);
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i])), BP = n => BONES[BI[n]][2];

// ---------------------------------------------------------------- sculpture
// Tapered capsules and ellipsoids, each blended into the rest with radius `k` and owned by a bone.
function shapes() {
  const S = [];
  const cap = (bone, a, b, r0, r1 = r0, o = {}) => S.push({ bone: BI[bone], a, b, r0, r1, k: o.k ?? 0.02, grp: o.grp || 0 });
  const ell = (bone, c, rx, ry, rz, o = {}) => S.push({ bone: BI[bone], c, r: [rx, ry, rz], rm: Math.min(rx, ry, rz), k: o.k ?? 0.02, grp: o.grp || 0 });
  // Torso: deep chest, rounded haunch, loose belly.
  ell('hips', [0, 0.23, -0.105], 0.052, 0.06, 0.072, { k: 0.04 });
  ell('spine', [0, 0.232, -0.015], 0.048, 0.055, 0.08, { k: 0.04 });
  ell('spine', [0, 0.205, -0.045], 0.038, 0.034, 0.06, { k: 0.03 });
  ell('chest', [0, 0.22, 0.07], 0.053, 0.066, 0.075, { k: 0.04 });
  ell('chest', [0, 0.215, 0.125], 0.04, 0.052, 0.04, { k: 0.03 });
  // Neck and head.
  cap('neck', [0, 0.24, 0.115], [0, 0.287, 0.172], 0.046, 0.04, { k: 0.03 });
  ell('head', [0, 0.303, 0.195], 0.052, 0.045, 0.047, { k: 0.02 });
  ell('head', [0, 0.291, 0.205], 0.057, 0.034, 0.038, { k: 0.015 });     // cheeks
  ell('head', [0, 0.287, 0.236], 0.022, 0.018, 0.018, { k: 0.014 });     // muzzle
  ell('head', [0, 0.299, 0.232], 0.013, 0.014, 0.017, { k: 0.012 });     // bridge
  ell('head', [0, 0.271, 0.23], 0.013, 0.01, 0.014, { k: 0.01 });        // chin
  for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
    ell('head', [s * 0.012, 0.284, 0.243], 0.013, 0.012, 0.012, { k: 0.006 });
    const g1 = s > 0 ? 1 : 2, g2 = s > 0 ? 3 : 4;
    ell('arm' + k, [s * 0.033, 0.23, 0.092], 0.024, 0.052, 0.038, { k: 0.025, grp: g1 });
    cap('arm' + k, BP('arm' + k), BP('fore' + k), 0.029, 0.021, { k: 0.02, grp: g1 });
    cap('fore' + k, BP('fore' + k), BP('paw' + k), 0.02, 0.0145, { k: 0.012, grp: g1 });
    ell('paw' + k, [s * 0.032, 0.014, 0.107], 0.018, 0.014, 0.022, { k: 0.01, grp: g1 });
    ell('thigh' + k, [s * 0.037, 0.205, -0.1], 0.03, 0.062, 0.058, { k: 0.025, grp: g2 });
    cap('thigh' + k, BP('thigh' + k), BP('shin' + k), 0.038, 0.023, { k: 0.02, grp: g2 });
    cap('shin' + k, BP('shin' + k), BP('hock' + k), 0.023, 0.014, { k: 0.012, grp: g2 });
    cap('hock' + k, BP('hock' + k), BP('toe' + k), 0.014, 0.013, { k: 0.008, grp: g2 });
    ell('toe' + k, [s * 0.037, 0.013, -0.117], 0.017, 0.013, 0.023, { k: 0.01, grp: g2 });
  }
  for (let i = 0; i < TAIL; i++) {
    const a = BP('tail' + i), r = t => 0.019 - 0.008 * (t / TAIL) ** 1.5;
    cap('tail' + i, i ? a : [0, 0.247, TZ + 0.02], [0, a[1], a[2] - TAIL_LEN], r(i), r(i + 1), { k: i ? 0.004 : 0.02, grp: 5 });
  }
  return S;
}
function sdf(s, x, y, z) {
  if (s.c) {
    const dx = (x - s.c[0]) / s.r[0], dy = (y - s.c[1]) / s.r[1], dz = (z - s.c[2]) / s.r[2];
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - 1) * s.rm;
  }
  const ax = x - s.a[0], ay = y - s.a[1], az = z - s.a[2], bx = s.b[0] - s.a[0], by = s.b[1] - s.a[1], bz = s.b[2] - s.a[2];
  const t = Math.min(1, Math.max(0, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
  const dx = ax - bx * t, dy = ay - by * t, dz = az - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (s.r0 + (s.r1 - s.r0) * t);
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Surface nets over the blended field. */
function sculpt(S, h) {
  const lo = [-0.095, -0.012, TZ - TAIL * TAIL_LEN - 0.03], hi = [0.095, 0.37, 0.28];
  const [nx, ny, nz] = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), F = new Float32Array(nx * ny * nz).fill(1);
  for (const s of S) {
    const m = s.k + h * 2, r = s.c ? s.r : [0, 1, 2].map(() => Math.max(s.r0, s.r1));
    const a = s.c || s.a, b = s.c || s.b;
    const i0 = [0, 1, 2].map(i => Math.max(0, Math.floor((Math.min(a[i], b[i]) - r[i] - m - lo[i]) / h)));
    const i1 = [nx, ny, nz].map((n, i) => Math.min(n - 1, Math.ceil((Math.max(a[i], b[i]) + r[i] + m - lo[i]) / h)));
    for (let k = i0[2]; k <= i1[2]; k++) for (let j = i0[1]; j <= i1[1]; j++) for (let i = i0[0]; i <= i1[0]; i++) {
      const o = i + nx * (j + ny * k); F[o] = smin(F[o], sdf(s, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h), s.k);
    }
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + nx * (j + ny * k); let mask = 0;
    for (let c = 0; c < 8; c++) if (F[o + off[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [p, q] of E) {
      const a = F[o + off[p]], b = F[o + off[q]]; if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b); x += (p & 1) + ((q & 1) - (p & 1)) * t; y += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t; z += (p >> 2) + ((q >> 2) - (p >> 2)) * t; n++;
    }
    cell[o] = pos.length / 3; pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
    if (!i || !j || !k) continue;
    const in0 = mask & 1;
    for (const [c, u, v] of [[1, nx, nx * ny], [2, nx * ny, 1], [4, 1, nx]]) {
      if (((mask >> c) & 1) === in0) continue;
      const A = cell[o], B = cell[o - u], C = cell[o - u - v], D = cell[o - v];
      if (in0) idx.push(A, B, C, A, C, D); else idx.push(A, C, B, A, D, C);
    }
  }
  return { pos, idx };
}

function ear(pos, idx, skin, s, bone) {
  // A cupped, pointed ear.
  const base = pos.length / 3, R = 6, C = 8, o = BP(bone);
  for (const side of [1, -1]) for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
    const v = j / R, u = i / C * 2 - 1, w = 0.026 * (1 - v) ** 0.75 + 0.002;
    const x = u * w, y = v * 0.056 - 0.014, z = 0.012 * u * u * (1 - v) - (side < 0 ? 0.012 * (1 - v * 0.7) * (1 - u * u * 0.8) : 0);
    // Lean outward and turn slightly out.
    const ca = Math.cos(0.38 * s), sa = Math.sin(0.38 * s), X = x * ca + y * sa, Y = y * ca - x * sa;
    const cb = Math.cos(0.35 * s), sb = Math.sin(0.35 * s);
    pos.push(o[0] + X * cb + z * sb, o[1] + Y, o[2] + z * cb - X * sb); skin.push(BI[bone]);
  }
  const n = (R + 1) * (C + 1);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const a = base + j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1;
    idx.push(a, b, d, a, d, c, a + n, d + n, b + n, a + n, c + n, d + n);
  }
}

function body(h) {
  const S = shapes(), { pos, idx } = sculpt(S, h), nv = pos.length / 3, ears = [];
  ear(pos, idx, ears, 1, 'earL'); ear(pos, idx, ears, -1, 'earR');
  const N = pos.length / 3, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), uv = new Float32Array(N * 2);
  const acc = new Float32Array(BONES.length);
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    uv[i * 2] = (z + x * 0.7) * 9; uv[i * 2 + 1] = (y + x * 0.5) * 9;
    if (i >= nv) { si[i * 4] = ears[i - nv]; sw[i * 4] = 1; continue; }
    acc.fill(0);
    // Limbs on opposite sides never share a vertex.
    let near = null, nd = 1;
    const ds = S.map(s => { const d = sdf(s, x, y, z); if (d < nd) { nd = d; near = s; } return d; });
    S.forEach((s, k) => {
      if (s.grp && near.grp && s.grp !== near.grp) return;
      if (s.grp && s.grp < 5 && !near.grp && y > 0.275) return;
      const d = Math.max(0, ds[k] - nd), w = Math.exp(-d / (s.grp === 5 || near.grp === 5 ? 0.006 : 0.011));
      if (w > 0.01) acc[s.bone] = Math.max(acc[s.bone], w);
    });
    let tot = 0;
    for (let c = 0; c < 4; c++) { let b = 0; for (let k = 1; k < acc.length; k++) if (acc[k] > acc[b]) b = k; si[i * 4 + c] = b; sw[i * 4 + c] = acc[b]; tot += acc[b]; acc[b] = 0; }
    for (let c = 0; c < 4; c++) sw[i * 4 + c] /= tot || 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function parts(detail) {
  if (shared) return shared;
  const r = rng(7);
  const coat = canvasTex(128, 128, (c, w) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 1800; i++) { const v = 90 + r() * 80 | 0, x = r() * w, y = r() * w; c.strokeStyle = `rgba(${v},${v},${v},0.5)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7, y + 2 + r() * 2); c.stroke(); }
  }, { repeat: true });
  coat.colorSpace = THREE.NoColorSpace;
  const fur = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0b, roughness: 0.6, specularIntensity: 0.6, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x4a4c50), bumpMap: coat, bumpScale: 0.8 });
  fur.userData.character = false; fur.userData.finish = false;
  const eyeTex = canvasTex(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, '#d8c860'); g.addColorStop(0.7, '#98a040'); g.addColorStop(1, '#303010');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#000'; c.beginPath(); c.ellipse(32, 32, 7, 24, 0, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(24, 22, 4, 0, 7); c.fill();
  });
  const eyeGeo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  { const p = eyeGeo.attributes.position, u = eyeGeo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * 0.5 + 0.5, p.getY(i) * 0.5 + 0.5); }
  const whisk = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) whisk.push(s * 0.018, 0.285 - i * 0.002, 0.248, s * (0.075 + i * 0.004), 0.291 - i * 0.009, 0.252 - i * 0.012);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(whisk, 3));
  shared = {
    fur, geo: body(detail > 0 ? 0.0065 : 0.01), eyeGeo, wg,
    eye: new THREE.MeshBasicMaterial({ map: eyeTex, color: 0x8a8a80 }),
    nose: new THREE.MeshStandardMaterial({ color: 0x1a1416, roughness: 0.35 }),
    hair: new THREE.LineBasicMaterial({ color: 0x555555, transparent: true, opacity: 0.35 }),
    shade: new THREE.MeshBasicMaterial({ map: glowTex(), color: 0, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    disc: new THREE.PlaneGeometry(0.3, 0.6).rotateX(-Math.PI / 2),
  };
  for (const [k, v] of Object.entries(shared)) once('cat:' + k, () => v);
  return shared;
}

// ---------------------------------------------------------------- gait
const STRIDE = 0.3, DUTY = 0.6;
const seg = (a, b) => { const p = BP(a), q = BP(b); return { len: Math.hypot(q[1] - p[1], q[2] - p[2]), ang: Math.atan2(q[2] - p[2], p[1] - q[1]) }; };
/** Two-bone solve in the YZ plane. Angles are measured from straight down toward +Z. Returns [upper, lower]. */
function solve(dy, dz, l1, l2, bend) {
  const d = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 1e-3, Math.hypot(dy, dz)));
  const base = Math.atan2(dz, -dy), a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const up = base + a * bend, ky = -Math.cos(up) * l1, kz = Math.sin(up) * l1;
  return [up, Math.atan2(Math.sin(base) * d - kz, Math.cos(base) * d + ky)];
}

export function cat(V) {
  const P = parts(V?.q?.detail ?? 2), root = new THREE.Group();
  mesh(P.disc, P.shade, 0, 0.01, 0, root);   // contact shadow
  const B = {}, list = BONES.map(([n, p, at]) => { const b = new THREE.Bone(); b.name = n; const o = p ? BP(p) : [0, 0, 0]; b.position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]); if (p) B[p].add(b); B[n] = b; return b; });
  const skin = new THREE.SkinnedMesh(P.geo, P.fur); skin.add(B.hips); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(list));
  skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false; root.add(skin);
  const H = BP('head'), onHead = (o, x, y, z) => { o.position.set(x - H[0], y - H[1], z - H[2]); B.head.add(o); return o; };
  for (const s of [-1, 1]) { const e = onHead(new THREE.Mesh(P.eyeGeo, P.eye), s * 0.022, 0.306, 0.2335); e.scale.set(0.0105, 0.0085, 0.006); e.rotation.set(0, s * 0.38, s * 0.18, 'YXZ'); }
  onHead(new THREE.Mesh(P.eyeGeo, P.nose), 0, 0.294, 0.2525).scale.set(0.007, 0.005, 0.004);
  onHead(new THREE.LineSegments(P.wg, P.hair), 0, 0, 0);

  const legs = [];
  for (const [k, o] of [['L', 0], ['R', 0.5]]) {
    legs.push({ up: B['arm' + k], low: B['fore' + k], end: B['paw' + k], a: seg('arm' + k, 'fore' + k), b: seg('fore' + k, 'paw' + k), top: BP('arm' + k), foot: BP('paw' + k), par: B.chest, ph: o + 0.25, bend: -1 });
    legs.push({ up: B['thigh' + k], low: B['shin' + k], mid: B['hock' + k], end: B['toe' + k], a: seg('thigh' + k, 'shin' + k), b: seg('shin' + k, 'hock' + k), c: seg('hock' + k, 'toe' + k), top: BP('thigh' + k), foot: BP('toe' + k), par: B.hips, ph: o, bend: 1 });
  }
  const tail = Array.from({ length: TAIL }, (_, i) => B['tail' + i]), hip0 = B.hips.position.clone();
  const v = new THREE.Vector3(), prev = new THREE.Vector3();
  let time = 0, walk = 0, shake = 0, last = -1, phase = 0, seen = false, arch = 0;
  // Pitch of a bone chain in the body's frame (rotation about X; positive tips the nose down).
  const pitchOf = b => { let a = 0; for (; b && b.isBone; b = b.parent) a += b.rotation.x; return a; };

  root.userData.update = (dt, data, pr) => {
    const st = pr?.state ?? data?.state ?? 0;
    if (pr && !pr.visible) { seen = false; last = st; return; }
    let moved = seen ? Math.hypot(root.position.x - prev.x, root.position.z - prev.z) : 0;
    if (moved > 0.5) { moved = 0; seen = false; }
    prev.copy(root.position);
    if (st === 1 && (last === 0 || !seen)) { time = 0; phase = 0.1; walk = 1; shake = 0; arch = 0; }   // identical gait on every pass
    seen = true; last = st; time += dt;
    const k = Math.min(1, dt * 9); walk += ((st === 1 ? 1 : 0) - walk) * k; shake += ((st === 2 ? 1 : 0) - shake) * Math.min(1, dt * 14); arch += ((st === 2 ? 1 : 0) - arch) * Math.min(1, dt * 8);
    if (st === 1) phase += (pr ? moved : dt * 0.8) / STRIDE;
    const ph = phase * Math.PI * 2, sh = Math.sin(time * 48) * shake;

    // Body.
    B.hips.position.set(hip0.x + Math.sin(ph) * 0.004 * walk, hip0.y - 0.008 * walk + Math.cos(ph * 2) * 0.004 * walk - 0.004 * arch, hip0.z);
    B.hips.rotation.set(-0.08 * walk - 0.18 * arch + Math.sin(ph * 2) * 0.02 * walk, Math.sin(ph) * 0.05 * walk, Math.sin(ph) * 0.04 * walk + sh * 0.16);
    B.spine.rotation.set(0.08 * walk + 0.18 * arch, -Math.sin(ph) * 0.06 * walk, -sh * 0.2);
    B.chest.rotation.set(0.08 * walk + 0.15 * arch - Math.sin(ph * 2) * 0.02 * walk, -Math.sin(ph) * 0.05 * walk, Math.sin(time * 48 + 1.5) * 0.22 * shake);
    const cp = pitchOf(B.chest);
    B.neck.rotation.set(0.1 * walk - cp * 0.6 + 0.1 * arch, 0, 0);
    B.head.rotation.set(-0.08 * walk - cp * 0.4 - 0.1 * arch + Math.cos(ph * 2) * 0.03 * walk, Math.sin(time * 0.8) * 0.35 * (1 - walk) * (1 - arch) + 0.25 * walk, Math.sin(time * 48 + 2.5) * 0.4 * shake, 'YXZ');
    B.earL.rotation.z = -0.3 * arch; B.earR.rotation.z = 0.3 * arch;

    // Legs reach for feet that stay planted through each stance.
    root.updateMatrixWorld(true);
    for (const l of legs) {
      const u = (((phase + l.ph) % 1) + 1) % 1, reach = STRIDE * DUTY;
      let fz, fy = 0, sw = 0;
      if (u < DUTY) fz = reach * (0.5 - u / DUTY);
      else { const s = (u - DUTY) / (1 - DUTY); sw = Math.sin(s * Math.PI); fz = reach * (-0.5 + s * s * (3 - 2 * s)); fy = sw * (l.mid ? 0.03 : 0.04); }
      const tz = l.foot[2] + (fz + (l.mid ? 0.01 : 0.0)) * walk, ty = l.foot[1] + fy * walk;
      // Joint position in the root's frame.
      skin.worldToLocal(l.up.getWorldPosition(v));
      const pp = pitchOf(l.par);
      let ay = ty, az = tz, cAng = 0;
      if (l.mid) { cAng = l.c.ang - fz * 3.2 * walk - sw * 0.5 * walk; ay += Math.cos(cAng) * l.c.len; az -= Math.sin(cAng) * l.c.len; }
      const [a1, a2] = solve(ay - v.y, az - v.z, l.a.len, l.b.len, l.bend);
      // Rotation about X that carries a segment from its rest angle to `ang`.
      const r1 = -(a1 - l.a.ang), r2 = -(a2 - l.b.ang);
      l.up.rotation.x = r1 - pp; l.low.rotation.x = r2 - r1;
      if (l.mid) { const r3 = -(cAng - l.c.ang); l.mid.rotation.x = r3 - r2; l.end.rotation.x = -r3 + sw * 0.5 * walk; }
      else l.end.rotation.x = -r2 + sw * 0.9 * walk;
    }

    // Tail: carried high with a curled tip on the move, upright when idle, bristling in the shiver.
    const hp = B.hips.rotation.x;
    tail.forEach((j, i) => {
      const t = i / (TAIL - 1);
      const idle = i === 0 ? 0.5 : i < 4 ? 0.3 : i > 6 ? -0.3 : 0.05;
      const go = i === 0 ? 0.35 : i < 4 ? 0.3 : i > 5 ? -0.32 : 0.08;
      const up = i === 0 ? 0.6 : i < 4 ? 0.22 : -0.06;
      let x = idle + (go - idle) * walk; x += (up - x) * arch;
      j.rotation.set(x - (i === 0 ? hp : 0), Math.sin(time * 2.6 - i * 0.6) * (0.05 + 0.08 * t) + Math.sin(time * 40 - i) * 0.12 * shake, 0);
    });
  };
  root.userData.dispose = () => skin.skeleton.dispose();
  root.userData.update(0, {}, null);
  return root;
}
