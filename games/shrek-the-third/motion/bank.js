// The captured motion bank: decoding, sampling and fitting onto a body.
import { C, N, SIDE, newPose } from '../beasts/rt/pose.js';

export const BANK = { clips: {}, data: null, ch: [], idx: null, ready: false, meta: null };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

async function gunzip(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return u;
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Format: gzip('S3M1' | u32 json length | json | per clip, per stored channel: n int16 deltas as low bytes then high bytes).
export async function decode(buf) {
  const u = await gunzip(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'S3M1') throw new Error('not a motion bank');
  const jl = dv.getUint32(4, true), M = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + jl)));
  const nc = M.ch.length, data = new Float32Array(M.frames * nc);
  let p = 8 + jl;
  const clips = {};
  for (const [name, m] of Object.entries(M.clips)) {
    const { o, n, _c, _v } = m, mean = new Float32Array(nc), o0 = o * nc;
    for (let c = 0; c < nc; c++) {
      const q = M.q[c]; let acc = _c[c], j = o0 + c;
      if (!_v[c]) { const v = acc * q; mean[c] = v; if (v !== 0) for (let f = 0; f < n; f++, j += nc) data[j] = v; continue; }
      let sum = 0; const hi = p + n;
      for (let f = 0; f < n; f++, j += nc) { acc += ((u[p + f] | (u[hi + f] << 8)) << 16) >> 16; const v = acc * q; data[j] = v; sum += v; }
      mean[c] = sum / n; p += n * 2;
    }
    delete m._c; delete m._v;
    clips[name] = Object.assign(m, { name, mean, fps: (n - 1) / m.d });
  }
  return { M, data, clips };
}

export function install(bank) {
  const { M, data, clips } = bank;
  BANK.M = M; BANK.data = data; BANK.clips = clips; BANK.ch = M.ch; BANK.nc = M.ch.length;
  BANK.K = Object.fromEntries(M.ch.map((n, i) => [n, i]));
  BANK.map = Int16Array.from(M.ch.map(n => (C[n] ?? -1)));
  BANK.S = {};
  for (const s of 'LR') { const o = BANK.S[s] = {}; for (const n of M.ch) if (n.endsWith(s)) o[n.slice(0, -1)] = BANK.K[n]; }
  BANK.ready = true;
}

export const clip = n => BANK.clips[n];
export const frame = () => new Float32Array(BANK.nc);

// Sample clip c at time t into out (bank channels). Loops wrap, one-shots clamp.
export function sample(c, t, out) {
  const nc = BANK.nc, D = BANK.data, last = c.n - 1;
  let x = c.l ? (((t % c.d) + c.d) % c.d) * c.fps : clamp(t, 0, c.d) * c.fps;
  let i = Math.floor(x); if (i >= last) { i = last - 1; x = last; } if (i < 0) { i = 0; x = 0; }
  const f = x - i, a = (c.o + i) * nc, b = a + nc;
  for (let k = 0; k < nc; k++) out[k] = D[a + k] + (D[b + k] - D[a + k]) * f;
  return out;
}

const NEG = ['gx', 'gry', 'grz', 'hx', 'hry', 'hrz', 'sy', 'sz', 'cy', 'cz', 'ny', 'nz'];
export function mirrorF(F) {
  const L = BANK.S.L, R = BANK.S.R;
  for (const k in L) { const a = L[k], b = R[k], t = F[a]; F[a] = F[b]; F[b] = t; }
  for (const n of NEG) F[BANK.K[n]] = -F[BANK.K[n]];
  return F;
}

// Per-body fitting constants.
export function fitOf(R) {
  if (R._fit) return R._fit;
  const I = R.I, A = R.A, f = R.faceC, hr = R.headR, hl = (I.handLen || A * 0.33);
  const legK = R.L / R.H; // 0.45 for people, 0.2 for pigs
  const fit = R._fit = {
    mid: -R.midX / 0.36, deep: Math.max(0, R.chestZ - 0.22), wide: R.wide,
    // short legs and broad bodies take smaller excursions
    stub: clamp((0.42 - legK) / 0.22), hr, hl,
    fx: f.x, fy: f.y, fz: f.z,
    // the head of a stubby body sits differently over the shoulders
    headK: clamp(hr / A / 0.26, 0.8, 4),
    odd: clamp(Math.max(R.wide * 0.8, (hr / A - 0.3) * 2.5, (0.4 - legK) * 3)),
  };
  return fit;
}

const tmp = [0, 0, 0];
// Write one arm of frame F into pose P, fitted to rig R.
export function fitArm(P, F, R, s, o) {
  const K = BANK.S[s], S = SIDE[s], fit = fitOf(R);
  let x = F[K.ax], y = F[K.ay], z = F[K.az];
  if (x < 0) x *= fit.mid;
  if (fit.deep > 0) {
    // keep hands that work in front of the torso outside a deeper chest
    const front = clamp((z + 0.05) * 3) * clamp((0.35 - x) * 2.5) * clamp((0.35 - y) * 3) * clamp((y + 1.3) * 3);
    z += fit.deep * 0.85 * front;
    if (z < -0.1 && x < 0.3) z -= fit.deep * 0.4 * clamp((-z - 0.1) * 4);
    if (y < -0.2 && x > -0.05) x += fit.wide * 0.12 * clamp((-y - 0.2) * 2);
  }
  let aw = o?.aw ?? 0;
  const hw = F[K.hw] * (o?.head ?? 1);
  if (hw > 0.01) {
    const k = s === 'L' ? 1 : -1, r = fit.hr, pad = fit.hl * 0.25;
    let qx = F[K.qx], qy = F[K.qy], qz = F[K.qz];
    const l = Math.hypot(qx, qy, qz) || 1, min = 1.05 + pad / r;
    if (l < min) { const m = min / l; qx *= m; qy *= m; qz *= m; }
    // big heads: don't fling the hand out of reach
    const rr = r * (fit.headK > 1.3 ? 1.3 / fit.headK * 0.5 + 0.5 : 1);
    R.toArm(s, k * qx * rr, fit.fy + qy * rr, fit.fz + qz * rr, tmp);
    x += (tmp[0] - x) * hw; y += (tmp[1] - y) * hw; z += (tmp[2] - z) * hw;
    aw = Math.max(aw, hw);
  }
  P[S.ax] = x; P[S.ay] = y; P[S.az] = z; P[S.aw] = aw;
  P[S.ex] = F[K.ex]; P[S.ey] = F[K.ey]; P[S.ez] = F[K.ez];
  P[S.wb] = F[K.wb]; P[S.wt] = F[K.wt]; P[S.wd] = F[K.wd];
  const cu = F[K.cu]; P[S.cu] = cu; P[S.pt] = F[K.pt]; P[S.th] = cu * 0.75;
  P[S.shrug] = F[K.shrug]; P[S.fwd] = F[K.fwd];
}

const BODYN = 21;
// Write a whole frame into pose P.
export function fit(P, F, R, o) {
  const map = BANK.map, K = BANK.K, ft = fitOf(R);
  for (let i = 0; i < BODYN; i++) P[map[i]] = F[i];
  fitArm(P, F, R, 'L', o); fitArm(P, F, R, 'R', o);
  const air = F[K.air];
  for (let j = 0; j < 2; j++) {
    const s = j ? 'R' : 'L', k = BANK.S[s], S = SIDE[s];
    P[S.fx] = F[k.fx] + ft.wide * 0.05; P[S.fy] = F[k.fy]; P[S.fz] = F[k.fz]; P[S.fp] = F[k.fp]; P[S.fw] = F[k.fw]; P[S.fr] = F[k.fr]; P[S.kn] = F[k.kn] + ft.wide * 0.2;
  }
  P[C.air] = air; P[C.plant] = 1 - air;
  if (air > 0.5) {
    // lying bodies rest on their own thickness
    const tilt = clamp(1 - Math.cos(P[C.grx]) * Math.cos(P[C.grz]));
    const low = clamp((-P[C.gy] - 0.5) * 3);
    const th = (Math.sin(P[C.grx]) > 0 ? R.depth * 0.8 : (R.I.backD || R.H * 0.07) * 0.95) / R.L;
    P[C.gy] += Math.max(0, th - 0.13) * tilt * low;
  }
  if (ft.stub > 0) { P[C.hx] *= 1 - ft.stub * 0.3; }
  return P;
}
export const poseOf = (c, t, R, F = frame(), P = newPose()) => fit(P, sample(c, t, F), R);
export { N };
