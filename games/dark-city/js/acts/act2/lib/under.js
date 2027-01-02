// The Strangers' world: their palette, their assembled ranks, the great clock and the machine.
import * as THREE from '../../../vendor/three.js';
import { T } from './tuning.js';
import { seg, inOut, lin } from './scene.js';
import { SEC, girder, bar, blade, q3, c3, polar, gear, pipe, truss, railing, chain, cable, circle, cog, ringPath, arc2, TAU, PI } from './parts.js';
import { clamp, damp, smooth, rng } from '../../../core/util.js';

export const CYAN = 0x58e6e0, PALE = 0xa8fff4;

export async function underPalette(S) {
  S.palette({
    rock: ['rock', 0x2c3436, { scale: 3 }],
    iron: ['iron', 0x4a5254, { scale: 2.5, rough: 0.45 }],
    carved: ['alienStone', 0x3c4446, { scale: 2 }],
    dark: ['iron', 0x262b2d, { scale: 2 }],
    bronze: ['brass', 0x7a6440, { scale: 2, rough: 0.42 }],
    steel: ['steel', 0x5c6668, { scale: 1.5 }],
    black: ['matte', 0x080a0a],
    copper: 'copper',
  });
  await S.surfaces({ stone: ['sinew', 7, { alt: 'alienStone', color: 0xc8d0d0 }], plate: ['hull', 5, { kind: 'metal', alt: 'alienMetal' }] });
}

// ---------------------------------------------------------------- the ranks
// One Stranger for the crowd: long coat, high collar, pale skull. Vertex colour carries the two tones.
function stranger(b, far) {
  const n = far ? 5 : 8, coat = [0.035, 0.04, 0.045], skin = [0.6, 0.63, 0.6];
  b.use('crowd');
  b.col = coat;
  if (far) {
    b.lathe(0, 0, 0, [[0.27, 0.05], [0.2, 1.0], [0.25, 1.42], [0.1, 1.56]], { n, sz: 0.65, crease: 1.5 });
    b.col = skin; b.lathe(0, 1.53, 0, [[0.05, 0, 0.5], [0.095, 0.14, 0.9], [0.08, 0.25], [0, 0.29]], { n, sz: 1.15, crease: 1.5 });
    return;
  }
  b.lathe(0, 0, 0, [[0.3, 0.04, 1.6], [0.25, 0.5, 1.2], [0.19, 1.0], [0.2, 1.2], [0.25, 1.4], [0.22, 1.47], [0.1, 1.53]], { n, sz: 0.62, crease: 1.2 });
  b.lathe(0, 1.46, -0.01, [[0.12, 0], [0.15, 0.17], [0.13, 0.17]], { n, a0: 0.7, a1: TAU - 0.7 }); // collar
  for (const s of [-1, 1]) { b.tube([[s * 0.24, 1.42, 0], [s * 0.29, 1.12, 0.02], [s * 0.2, 0.98, 0.16]], 0.055, { n: 5 }); b.col = skin.map(v => v * 0.6); b.ball(s * 0.17, 0.97, 0.19, 0.04, { rows: 2, n: 4 }); b.col = coat; }
  b.col = [0.09, 0.1, 0.1]; b.box(0, 1.0, 0.13, 0.5, 0.05, 0.02, { c: true, rz: 0.7, bev: 0 });
  b.col = skin;
  b.lathe(0, 1.5, 0.01, [[0.05, 0, 0.6], [0.055, 0.05, 0.7], [0.085, 0.09, 0.9], [0.1, 0.17], [0.1, 0.24], [0.075, 0.3], [0, 0.33]], { n, sz: 1.18, crease: 1.5 });
  b.col = [0.05, 0.05, 0.05];
  for (const s of [-1, 1]) b.face(s * 0.038, 1.685, 0.128, 0.035, 0.02);
}

// Hundreds of Strangers standing in ranks. list: [[x, y, z, yaw], ...]. Returns { bow(k), show(on) }.
export function ranks(S, list, o = {}) {
  if (!T.on.crowd || !list.length) return { bow() {}, show() {}, u: { value: 0 } };
  const own = S.c.cast?.ranks?.(list, { glow: o.glow ?? CYAN, k: o.k ?? 0.5, scene: S }); if (own) return own;
  const u = { uBow: { value: 0 }, uGlow: { value: new THREE.Color(o.glow ?? CYAN).multiplyScalar(o.k ?? 0.5) }, uSway: { value: T.crowdSwayRad * S.motion } };
  const base = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.1, vertexColors: true });
  const m = S.ext(base, 'crowd', {
    u, vp: 'uniform float uBow; uniform float uSway; varying float vH; varying float vSkin; varying float vVar;',
    v: `{ vec3 ip = instanceMatrix[3].xyz; float ph = dot(ip, vec3(1.7, 0.3, 2.3)); vH = position.y; vSkin = color.r; vVar = 0.35 + 0.9 * fract(sin(ph * 12.9898) * 43758.5453) * (0.6 + 0.4 * sin(ip.x * 0.4 + ip.z * 0.3));
      float k = position.y / 1.8; float sw = sin(uT2 * ${(T.crowdSwayHz * TAU).toFixed(3)} + ph) * uSway;
      float bw = clamp(uBow * 1.6 - fract(ph * 0.37) * 0.6, 0.0, 1.0) * smoothstep(0.9, 1.8, position.y);
      transformed.x += sw * k * k * 2.0; transformed.z += cos(uT2 * 0.9 + ph * 1.3) * uSway * k + bw * 0.42; transformed.y -= bw * 0.22; }`,
    fp: 'uniform vec3 uGlow; varying float vH; varying float vSkin; varying float vVar;',
    // light rising from the floor catches coats and the undersides of faces
    emit: `{ float up = exp(-vH * 1.3); float under = clamp(0.6 - gWN.y, 0.0, 1.0);
      totalEmissiveRadiance += uGlow * (diffuseColor.rgb * (0.25 + 0.75 * under) * (vSkin > 0.2 ? 0.55 * vVar : 0.5) + vec3(0.02, 0.03, 0.03) * up * 3.0); }`,
  }, { own: true, shadow: false });
  S.def('crowd', m);
  const r = rng(5), near = [], far = [];
  const keep = S.tier(0.15, 0.45, 0.8, 1, 1);
  for (const p of list) { if (r() > keep) continue; if (p[4] && r() < 0.12) continue; (p[4] ? far : near).push([p[0] + (r() - 0.5) * 0.15, p[1], p[2] + (r() - 0.5) * 0.15, p[3] + (r() - 0.5) * 0.5, 0.93 + r() * 0.14]); }
  const ms = [...(near.length ? S.many(b => stranger(b, S.lv < 1), near) : []), ...(far.length ? S.many(b => stranger(b, true), far) : [])];
  for (const x of ms) x.userData.noBake = true;
  return { u: u.uBow, glow: u.uGlow, show: on => ms.forEach(x => (x.visible = on)) };
}

// ---------------------------------------------------------------- the great clock
// One half of the iron face, from the baked relief.
function halfFace(b, H, side, K, step) {
  const { w, h, box } = H, Z = H.v.z, D = H.v.d, mid = (w - 1) / 2;
  const cols = Math.floor(mid / step), rows = Math.floor((h - 1) / step);
  const at = (i, j) => { const c = mid + side * i * step, r = (rows - j) * step; return r * w + c; };
  const X = i => side * (i * step) / (w - 1) * (box[2] - box[0]), Y = j => box[3] - ((rows - j) * step) / (h - 1) * (box[3] - box[1]);
  b.use('face');
  b.grid(cols, rows, (u, v, i, j) => {
    const k = at(i, j), x = X(i), y = Y(j), d = D[k] / 1e4;
    return [x * K, y * K, (d < 0 ? Math.min(Z[k] / 1e4, 0) - 0.02 : Z[k] / 1e4) * K, 1, (x - box[0]) / (box[2] - box[0]), (y - box[1]) / (box[3] - box[1])];
  }, { flip: side < 0, skip: (u, v) => { const i = Math.floor(u * cols), j = Math.floor(v * rows); return Math.max(D[at(i, j)], D[at(i + 1, j)], D[at(i, j + 1)], D[at(i + 1, j + 1)]) < 0; } });
  // the cut face along the split, and a backing
  b.use('dark');
  for (let j = 0; j < rows; j++) {
    const a = at(0, j), c = at(0, j + 1); if (D[a] < 0 || D[c] < 0) continue;
    const p = [[0, Y(j) * K, Z[a] / 1e4 * K], [0, Y(j + 1) * K, Z[c] / 1e4 * K], [0, Y(j + 1) * K, -0.6], [0, Y(j) * K, -0.6]];
    b.quad(p[0], p[1], p[2], p[3], { n: [-side, 0, 0] });
  }
}

function handShape(L, w, ornate) {
  // right half from tail to tip, mirrored
  const R = [[0, -L * 0.28], [w * 1.6, -L * 0.2], [w * 0.6, -L * 0.12], [w * 0.7, 0], [w * 0.5, L * 0.18]];
  if (ornate) R.push([w * 2.6, L * 0.3], [w * 1.2, L * 0.36], [w * 2.0, L * 0.46], [w * 0.6, L * 0.55], [w * 0.45, L * 0.7], [w * 1.9, L * 0.8], [w * 0.5, L * 0.9]);
  else R.push([w * 1.8, L * 0.55], [w * 2.4, L * 0.68], [w * 0.8, L * 0.82]);
  R.push([0, L]);
  return [...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
}

// The clock behind the split face. Drawn around `node`, facing +z. Returns { set(v) }.
export function greatClock(S, node, R, A, o = {}) {
  const g = S.group([0, 0, 0], node);
  const dialMat = A.dial ? S.glowMat(0xffffff, o.k ?? 1.5, { map: A.dial }) : S.glowMat(CYAN, 1);
  const dial = S.mesh(new THREE.CircleGeometry(R, 64), dialMat, [0, 0, 0], g);
  const base = dialMat.color.clone();
  S.mat('hands', 'iron', { color: 0x0c0d0d, rough: 0.6, metal: 0.3 });
  // bezel and housing
  S.part(b => {
    b.push(0, 0, 0, 0, PI / 2);
    b.use('bronze'); b.lathe(0, 0, 0, [[R * 1.12, -0.4], [R * 1.12, 0.25], [R * 1.06, 0.5], [R * 1.0, 0.45], [R * 0.985, 0.0]], { n: 72 });
    b.use('iron'); b.lathe(0, 0, 0, [[R * 1.5, -2.5], [R * 1.5, -0.6], [R * 1.42, -0.2], [R * 1.3, -0.1], [R * 1.26, 0.3], [R * 1.16, 0.3], [R * 1.1, -0.3]], { n: 64 });
    b.pop();
    for (let i = 0; i < 36; i++) b.at(0, 0, 0, 0, () => { b.use(i % 3 ? 'dark' : 'bronze'); b.box(0, R * 1.28, -0.2, R * (i % 3 ? 0.03 : 0.06), R * (i % 3 ? 0.16 : 0.26), 0.5, { bev: 0 }); }, 0, i / 36 * TAU);
    b.use('hands'); b.push(0, 0, 0, 0, PI / 2); b.lathe(0, 0, 0, [[R * 0.09, 0], [R * 0.09, 0.5], [R * 0.05, 0.75], [0, 0.85]], { n: 16 }); b.pop();
  }, { parent: g });
  // a slow wheel of tracery turning behind the glass reads as shadow on it
  const hand = (L, w, z, ornate) => S.part(b => {
    b.use('hands');
    const holes = ornate ? [[[0, L * 0.27], [w * 1.1, L * 0.31], [0, L * 0.36], [-w * 1.1, L * 0.31]], circle(w * 0.6, 8, 0, L * 0.8)] : [circle(w * 1.1, 10, 0, L * 0.67)];
    b.extrude(handShape(L, w, ornate), 0.12, 0, { holes, bev: 0.03 });
    b.use('bronze'); b.box(0, L * 0.02, 0.13, w * 0.2, L * 0.2, 0.04);
  }, { parent: g, at: [0, 0, z] });
  const hh = hand(R * 0.58, R * 0.035, 0.2, false), mh = hand(R * 0.9, R * 0.03, 0.38, true);
  hh.rotation.z = 0.03;
  // the face
  const halves = [];
  if (A.head && A.head_c) {
    const fm = S.paint(A.head_c, { normal: A.head_n, orm: A.head_m, lit: T.eyeGlow, litMap: A.head_e, vc: false, rough: A.head_m ? 1 : 0.5, metal: A.head_m ? 1 : 0.7, kind: 'gilt', finish: { grime: 0.5, wear: 0.3 } });
    S.def('face', fm);
    const K = R * 1.22, step = S.tier(4, 2, 1, 1, 1);
    for (const s of [-1, 1]) {
      const piv = S.group([0, 0, 0.9], g);
      S.part(b => {
        halfFace(b, A.head, s, K, step);
        // shell behind and the carriage that draws it aside
        b.use('dark');
        b.push(0, 0, -0.6, 0, PI / 2); b.lathe(0, 0, 0, [[R * 1.02, 0], [R * 1.02, 0.5], [R * 0.9, 0.7]], { a0: s > 0 ? 0 : PI, a1: s > 0 ? PI : TAU, n: 24, sx: 1, sz: 1.3 }); b.pop();
        // sinews of the neck and the flanges at the temple travel with each half
        b.use('bronze');
        for (let i = 0; i < 4; i++) { const x = s * (0.12 + i * 0.13) * K; blade(b, q3([x, -K * (0.95 - i * 0.12), K * (0.25 - i * 0.07)], [x * 1.1, -K * 1.25, K * 0.1], [x * 1.5 + s * 0.5, -K * 1.5, -0.4], 8), 0.5, 0.7, { up: [s * 0.3, 0, 1], scale: [1, 0.5] }); }
        b.use('iron');
        for (let i = 0; i < 5; i++) { const y = K * (0.75 - i * 0.3), x = s * K * (0.72 - Math.abs(i - 1.5) * 0.04); blade(b, q3([x, y, 0], [x + s * 1.6, y + 0.4, -0.2], [x + s * (2.6 - Math.abs(i - 2) * 0.4), y + 1.6 - i * 0.5, -0.8], 8), 0.5, 1.1, { up: [0, 1, 0.3], scale: [1, 0.1] }); }
        b.use('iron');
        for (const y of [-0.55, 0.55]) { bar(b, [[s * R * 0.5, y * R, -0.3], [s * R * 1.9, y * R, -0.3]], 0.5, 0.7); b.box(s * R * 0.9, y * R - 0.6, -0.2, 1.2, 1.2, 0.9); }
      }, { parent: piv });
      halves.push({ piv, s });
    }
  }
  let open = 0, tick = 0, lit = 1;
  const api = {
    g, dial, mat: dialMat,
    set(v) {
      open = v;
      const slide = inOut(lin(v, 0, 0.8)), swing = inOut(lin(v, 0.25, 1));
      for (const h of halves) { h.piv.position.x = h.s * slide * R * 1.2; h.piv.position.z = 0.9 + swing * 1.6; h.piv.rotation.y = -h.s * swing * 0.2; }
      dial.visible = v > 0.002 || !halves.length;
    },
    light(k) { lit = k; },
    get open() { return open; },
  };
  S.on((dt, t) => {
    if (!S.g.frozen) tick += dt;
    const n = Math.floor(tick / T.clockTickSec), f = (tick / T.clockTickSec - n) * T.clockTickSec / T.clockSettleSec;
    const e = f >= 1 ? 1 : 1 - Math.cos(f * 9) * Math.exp(-f * 5) * (1 + T.clockOvershoot) ;
    const stepA = TAU / 60;
    mh.rotation.z = stepA * (8 - ((n + e) % 8)) ;
    dialMat.color.copy(base).multiplyScalar(lit * (0.35 + 0.65 * smooth(open * 1.5)) * (1 + 0.03 * Math.sin(t * 1.3) * S.motion));
  });
  return api;
}

// ---------------------------------------------------------------- the machine
// A column of counter-turning rings wound about a core, crowned by a tilted armillary.
export function engine(S, node, R, H, o = {}) {
  const g = S.group([0, 0, 0], node), spin = [];
  const coreMat = S.glowMat(CYAN, 1.5); S.def('core', coreMat);
  const core0 = coreMat.color.clone();
  // fixed core and buttresses
  S.part(b => {
    b.use('dark'); b.cyl(0, -12, 0, R * 0.22, H + 12, { r2: R * 0.14, n: 16 });
    b.use('core'); for (let i = 0; i < 6; i++) b.ring(i / 6 * TAU, 0, 0, () => b.quad([-0.06, -10, R * 0.225], [0.06, -10, R * 0.225], [0.04, H * 0.6, R * 0.17], [-0.04, H * 0.6, R * 0.17]));
    b.use('iron');
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + 0.3;
      blade(b, c3(polar(a, R * 1.35, 0.5), polar(a, R * 1.6, H * 0.1), polar(a, R * 1.1, H * 0.22), polar(a, R * 0.95, H * 0.34)), R * 0.22, R * 0.5, { up: (j, p) => [p[0], 0, p[2]], scale: t => 1.3 - t * 1.2 });
    }
  }, { parent: g });
  const n = S.tier(4, 6, 8, 9);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), y = 2 + u * H * 0.62, r = R * (1 - u * 0.5) * (i % 2 ? 0.82 : 1), th = R * (0.1 + (i % 3) * 0.04);
    const p = S.part(b => {
      b.use(i % 2 ? 'bronze' : 'iron');
      b.lathe(0, 0, 0, [[r * 0.86, -th], [r, -th * 0.7], [r * 1.03, 0], [r, th * 0.7], [r * 0.86, th], [r * 0.82, 0], [r * 0.86, -th]], { n: S.tier(20, 32, 48), crease: 0.6 });
      b.use('dark');
      const k = 6 + (i % 3) * 2;
      for (let j = 0; j < k; j++) b.ring(j / k * TAU, 0, 0, () => {
        b.box(0, -th * 0.3, r * 0.5, th * 0.5, th * 0.6, r * 0.75, { bev: 0 });
        b.box(0, -th * 1.5, r * 1.02, th * 0.9, th * 3, th * 0.8, { bev: 0.03 });
        if (j % 2 === 0) { b.use('core'); b.box(0, -th * 0.5, r * 1.02 + th * 0.42, th * 0.4, th, 0.05, { bev: 0 }); b.use('dark'); }
      });
      if (i % 3 === 1 && S.hi) { b.use('steel'); b.prism(cog(r * 0.8, 40, r * 0.06), -0.08, 0.16, { holes: [circle(r * 0.68, 32)], back: true }); }
    }, { parent: g, at: [0, y, 0] });
    spin.push({ p, axis: 'y', s: (i % 2 ? -1 : 1) * (0.6 + (i % 4) * 0.25) });
  }
  // twin helices
  const hel = S.part(b => {
    for (let k = 0; k < 2; k++) {
      const pts = [], m = S.tier(40, 80, 140);
      for (let i = 0; i <= m; i++) { const u = i / m, a = u * 13 + k * PI, r = R * (0.62 - u * 0.3); pts.push(polar(a, r, -6 + u * H * 0.8)); }
      b.use('bronze'); b.tube(pts, R * 0.045, { n: 6 });
      if (S.hi) { b.use('dark'); for (let i = 0; i < m; i += 6) { const p = pts[i]; b.beam(p, [-p[0], p[1], -p[2]], 0.08, 0.08, { bev: 0 }); } }
    }
  }, { parent: g });
  spin.push({ p: hel, axis: 'y', s: -0.5 });
  // armillary crown
  const crown = S.group([0, H * 0.72, 0], g); crown.rotation.z = 0.35;
  for (let i = 0; i < 3; i++) {
    const r = R * (1.5 - i * 0.3), hold = S.group([0, 0, 0], crown); hold.rotation.set(i * 1.1, i * 0.7, 0);
    const p = S.part(b => {
      b.use(i === 1 ? 'bronze' : 'iron');
      b.lathe(0, 0, 0, [[r, -0.5], [r + 0.25, -0.4], [r + 0.25, 0.4], [r, 0.5], [r, -0.5]], { n: S.tier(24, 40, 64) });
      b.use('dark'); for (let j = 0; j < 24; j++) b.ring(j / 24 * TAU, r + 0.3, 0, () => b.box(0, -0.15, 0, 0.2, 0.3, j % 6 ? 0.3 : 0.9, { bev: 0 }));
    }, { parent: hold });
    spin.push({ p, axis: i % 2 ? 'x' : 'z', s: 0.5 - i * 0.1 });
  }
  const orb = S.mesh(new THREE.SphereGeometry(R * 0.32, 24, 16), coreMat, [0, 0, 0], crown);
  let sp = o.v ?? 0.6;
  const th = o.thing;
  S.on((dt, t) => {
    const want = (th ? th.v : 1) * (S.g.frozen && !(th && th.v > 1) ? 0 : 1);
    sp = dt === 0 ? want : damp(sp, want, T.engineSpinUpPerSec, dt);
    for (const q of spin) q.p.rotation[q.axis] += q.s * sp * T.engineTurnRadSec * dt * 2;
    const k = 0.12 + Math.min(2.2, sp) * 1.1;
    coreMat.color.copy(core0).multiplyScalar(k * (1 + 0.12 * Math.sin(t * 3) * Math.min(1, sp) * S.motion));
    orb.scale.setScalar(0.8 + 0.2 * Math.min(1.5, sp));
    api.speed = sp;
  });
  const api = { g, speed: sp, crown };
  return api;
}

// A vast tilted drum of machinery hanging in the dark.
export function drum(S, at, R, L, tilt, o = {}) {
  const hold = S.group(at); hold.rotation.set(tilt[0], tilt[1], tilt[2], 'YXZ');
  const body = S.part(b => {
    const n = S.tier(16, 24, 40);
    b.use('dark');
    b.lathe(0, -L / 2, 0, [[R * 0.55, 0], [R * 0.9, L * 0.05], [R, L * 0.15], [R, L * 0.85], [R * 0.9, L * 0.95], [R * 0.55, L], [R * 0.5, L * 0.9], [R * 0.5, L * 0.1], [R * 0.55, 0]], { n });
    b.use('iron');
    for (let i = 0; i < 5; i++) { const y = -L * 0.34 + i * L * 0.17; b.lathe(0, y, 0, [[R, -0.8], [R * 1.06, -0.5], [R * 1.06, 0.5], [R, 0.8]], { n }); }
    const k = S.tier(8, 12, 20);
    for (let i = 0; i < k; i++) b.ring(i / k * TAU, R * 1.02, 0, () => { b.use(i % 4 ? 'plate' : 'bronze'); b.box(0, -L * 0.36, 0, R * 0.12, L * 0.72, R * 0.1, { bev: 0 }); });
    // inner works
    b.use('steel');
    for (let i = 0; i < 12; i++) b.ring(i / 12 * TAU, 0, 0, () => b.box(0, -L * 0.3, R * 0.36, R * 0.03, L * 0.6, R * 0.3, { bev: 0, yaw: 0.5 }));
    b.glow(CYAN, o.k ?? 1.2); b.lathe(0, -L * 0.2, 0, [[R * 0.2, 0], [R * 0.2, L * 0.4]], { n: 16 });
    for (let i = 0; i < 10; i++) b.ring(i / 10 * TAU + 0.15, R * 1.065, 0, () => b.box(0, -L * 0.17 - 0.2, 0, R * 0.2, 0.4, 0.1, { bev: 0 }));
  }, { parent: hold, shadow: false });
  return { hold, body };
}

// A rib of the cavern: a tapering blade that leans in as it climbs.
export function rib(b, a, r0, r1, y0, y1, w, d, o = {}) {
  const cx = o.cx || 0, cz = o.cz || 0, P = (r, y, da = 0) => polar(a + da, r, y, cx, cz), h = y1 - y0, tw = o.twist || 0;
  const path = c3(P(r0, y0), P(r0 + (o.belly ?? 2), y0 + h * 0.45, tw * 0.3), P(r0 + (r1 - r0) * 0.3, y0 + h * 0.85, tw * 0.7), P(r1, y1, tw), o.n || b.seg(16, 6));
  blade(b, path, w, d, { up: (i, p) => [cx - p[0], 0.2, cz - p[2]], scale: t => [1 - t * (o.taper ?? 0.6), 1 - t * 0.5] });
  return path;
}
