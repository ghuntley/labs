// Cuts usable clips out of long takes.
import { M, MA, MG, MA0, MAN, MG0, MGN, MSIZE } from '../../../../games/shrek-2/anim/motion.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { load, V, Q } from './rig.mjs';
import { SRC, JOINTS } from './source.mjs';
import * as X from './extract.mjs';
const { clamp, lerp, gauss, col, setCol, meanCol } = X;

const takes = new Map();
export async function take(src, from, to) {
  const k = `${src}|${from}|${to}`;
  if (!takes.has(k)) { if (takes.size > 12) takes.delete(takes.keys().next().value); takes.set(k, await cached(src, from, to)); }
  return takes.get(k);
}
// Canonical takes are kept on disk between runs.
async function cached(src, from, to) {
  const f = join(SRC, 'takes', `${src}_${from ?? ''}_${to ?? ''}`.replace(/[^\w.-]/g, '_') + '.bin');
  const PK = [...JOINTS, 'mid', 'sh'], QK = ['hips', 'chest', 'neck', 'head', 'footL', 'footR'], W = PK.length * 3 + QK.length * 4 + 2 * 8 + 4 * 3;
  const HK = ['armL', 'thighL', 'armR', 'thighR'];
  if (existsSync(f)) {
    const b = readFileSync(f), hl = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + hl).toString()), d = new Float32Array(b.buffer.slice(b.byteOffset + 4 + hl, b.byteOffset + b.length));
    for (const s in h.cal.clav) h.cal.clav[s] = V(...h.cal.clav[s]);
    const frames = [];
    for (let i = 0; i < h.n; i++) {
      let o = i * W; const v3 = () => { o += 3; return V().fromArray(d, o - 3); }, F = { p: {}, q: {}, hand: {}, hinge: {} };
      for (const k of PK) F.p[k] = v3();
      for (const k of QK) { F.q[k] = Q().fromArray(d, o); o += 4; }
      for (const s of 'LR') { F.hand[s] = { f: v3(), n: v3(), curl: d[o++], idx: d[o++] }; }
      for (const k of HK) { const v = v3(); F.hinge[k] = v.lengthSq() ? v : null; }
      frames.push(F);
    }
    return { ...h, frames };
  }
  const mo = await load(src, from, to), d = new Float32Array(mo.frames.length * W);
  mo.frames.forEach((F, i) => {
    let o = i * W; const v3 = v => { if (v) v.toArray(d, o); o += 3; };
    for (const k of PK) v3(F.p[k]);
    for (const k of QK) { F.q[k].toArray(d, o); o += 4; }
    for (const s of 'LR') { const h = F.hand[s]; v3(h.f); v3(h.n); d[o++] = h.curl; d[o++] = h.idx; }
    for (const k of HK) v3(F.hinge[k]);
  });
  const h = { src: mo.src, kind: mo.kind, fps: mo.fps, m: mo.m, n: mo.frames.length, cal: { stand: mo.cal.stand, ankle: mo.cal.ankle, clav: { L: mo.cal.clav.L.toArray(), R: mo.cal.clav.R.toArray() } } };
  let js = Buffer.from(JSON.stringify(h)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const pre = Buffer.alloc(4); pre.writeUInt32LE(js.length); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.concat([pre, js, Buffer.from(d.buffer)]));
  return mo;
}
export const span = (mo, a = 0, b) => mo.frames.slice(Math.round(a * mo.fps), b === undefined ? undefined : Math.round(b * mo.fps) + 1);

// ---------------------------------------------------------------- gait cycles
// Finds foot strikes and returns candidate cycles [{a, b, speed, turn}].
export function cycles(mo, frames = mo.frames, o = {}) {
  const n = frames.length, L = mo.m.leg, fps = mo.fps;
  const px = gauss(frames.map(F => F.p.mid.x), fps * 0.25), pz = gauss(frames.map(F => F.p.mid.z), fps * 0.25);
  const vel = i => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), t = (b - a) / fps; return [(px[b] - px[a]) / t, (pz[b] - pz[a]) / t]; };
  const lead = o.inplace ? null : frames.map((F, i) => { const [vx, vz] = vel(i), l = Math.hypot(vx, vz) || 1; return ((F.p.footL.x - F.p.footR.x) * vx + (F.p.footL.z - F.p.footR.z) * vz) / l / L; });
  const sig = gauss(lead || frames.map(F => F.p.footL.z - F.p.footR.z), 1.5);
  const peaks = [];
  for (let i = 4; i < n - 4; i++) {
    let top = sig[i] > 0.1; for (let j = -6; j <= 6 && top; j++) if (sig[clamp(i + j, 0, n - 1)] > sig[i] || (j < 0 && sig[clamp(i + j, 0, n - 1)] === sig[i])) top = false;
    if (top) peaks.push(i);
  }
  const out = [], per = o.per || 1;
  for (let i = 0; i + per < peaks.length; i++) {
    const a = peaks[i], b = peaks[i + per], T = (b - a) / fps;
    if (T < 0.4 * per || T > 2.6 * per) continue;
    const va = vel(a), vb = vel(b), turn = Math.abs(X.wrap(Math.atan2(vb[0], vb[1]) - Math.atan2(va[0], va[1])));
    const dist = Math.hypot(px[b] - px[a], pz[b] - pz[a]);
    const dir = Math.atan2(px[b] - px[a], pz[b] - pz[a]), off = Math.abs(X.wrap(X.bodyHeading(frames[(a + b) >> 1]) - dir - (o.face || 0)));
    out.push({ a, b, T, speed: dist / T / L, turn, dir, off });
  }
  return out;
}

function cycleFrames(mo, frames, c, o) {
  const fr = frames.slice(c.a, c.b + 1), n = fr.length;
  const p0 = fr[0].p.mid, p1 = fr[n - 1].p.mid;
  // Origin travels at constant speed; lateral offset is the cycle's mean.
  const dx = (p1.x - p0.x) / (n - 1), dz = (p1.z - p0.z) / (n - 1);
  let mx = 0, mz = 0; fr.forEach((F, i) => { mx += F.p.mid.x - (p0.x + dx * i); mz += F.p.mid.z - (p0.z + dz * i); }); mx /= n; mz /= n;
  const origin = fr.map((F, i) => [p0.x + dx * i + mx, p0.z + dz * i + mz]);
  const heading = o.inplace ? 0 : c.dir + (o.face || 0);
  return X.extract(mo, fr, { heading, origin: o.inplace ? [p0.x, p0.z] : origin, floor: o.floor ?? X.floorOf(mo, fr), root: 'none', grip: o.grip, hands: o.hands });
}

// One clean gait cycle, phase 0 at left foot strike.
export async function gait(src, o = {}) {
  const mo = await take(src, o.from, o.to);
  let fr, T, speed;
  const N = o.n || 32;
  if (o.whole) {
    // The take is exactly one cycle (or a whole number of them).
    const frames = mo.frames, n = frames.length - 1;
    const c = { a: 0, b: n, dir: Math.atan2(frames[n].p.mid.x - frames[0].p.mid.x, frames[n].p.mid.z - frames[0].p.mid.z) };
    const dist = Math.hypot(frames[n].p.mid.x - frames[0].p.mid.x, frames[n].p.mid.z - frames[0].p.mid.z);
    fr = cycleFrames(mo, frames, c, { ...o, inplace: dist < 0.2 });
    T = n / mo.fps; speed = o.speed ?? dist / T / mo.m.leg;
    if (speed === 0) { const z = fr.map(v => v[MG0 + 2]); speed = ((Math.max(...z) - Math.min(...z)) / (T * 0.5)); }
    fr = X.resample(X.closeLoop(fr), N, true);
  } else {
    const every = cycles(mo, mo.frames, o);
    let cs = every.filter(c => c.turn < (o.turn ?? 0.25) && c.speed > (o.min ?? 0.4) && c.off < 0.6);
    if (!cs.length) cs = [...every].sort((a, b) => a.turn + a.off - b.turn - b.off).slice(0, 3);
    if (!cs.length) throw new Error('no gait cycle in ' + src);
    const med = [...cs].sort((a, b) => a.speed - b.speed)[Math.floor((cs.length - 1) * (o.pick ?? 0.7))];
    cs.sort((a, b) => Math.abs(a.speed - med.speed) + a.turn * 2 - Math.abs(b.speed - med.speed) - b.turn * 2);
    const pick = cs.slice(o.skip || 0, (o.skip || 0) + (o.avg || 4));
    const all = pick.map(c => X.resample(X.closeLoop(cycleFrames(mo, mo.frames, c, o)), N, true));
    fr = all[0].map((_, i) => { const v = new Float32Array(MSIZE); for (const f of all) for (let k = 0; k < MSIZE; k++) v[k] += f[i][k] / all.length; return v; });
    T = pick.reduce((s, c) => s + c.T, 0) / pick.length; speed = pick.reduce((s, c) => s + c.speed, 0) / pick.length;
  }
  if (o.mirror) fr = fr.map(X.mirrorF);
  // Travel axis in the clip frame.
  const ax = -Math.sin(o.face || 0), az = Math.cos(o.face || 0);
  const along = (v, k) => v[MG0 + k * MGN] * ax + v[MG0 + k * MGN + 2] * az;
  // Stance runs from the furthest reach forward to the furthest reach back, trimmed where the foot is still in the air.
  const stance = k => {
    const al = fr.map(v => along(v, k)), up = fr.map(v => v[MG0 + k * MGN + 1]), low = Math.min(...up);
    let i0 = al.indexOf(Math.max(...al)), i1 = al.indexOf(Math.min(...al));
    const lim = o.lift ?? 0.1;
    for (let j = 0; j < N / 6 && up[i0] - low > lim; j++) i0 = (i0 + 1) % N;
    for (let j = 0; j < N / 6 && up[i1] - low > lim * 1.6; j++) i1 = (i1 + N - 1) % N;
    return [i0, ((i1 - i0 + N) % N) || Math.round(N / 2)];
  };
  let sL = stance(0);
  fr = fr.map((_, i) => fr[(i + sL[0]) % N]);
  sL = stance(0); const sR = stance(1);
  const duty = o.duty ?? clamp((sL[1] + sR[1]) / 2 / N, 0.25, 0.72);
  // Retime each leg so both have the same duty and are half a cycle apart.
  const src0 = fr;
  fr = fr.map(v => v.slice());
  const info = [];
  for (let k = 0; k < 2; k++) {
    const [s0, sl] = k ? sR : sL, g = MG0 + k * MGN, sd = sl / N;
    const start = o.asym ? s0 / N : k * 0.5, dd = o.asym ? sd : duty;
    const map = u => { u = (((u - start) % 1) + 1) % 1; return (s0 / N + (u < dd ? (u / dd) * sd : sd + ((u - dd) / (1 - dd)) * (1 - sd))) * N; };
    const a0 = along(X.sampleF(src0, s0, true), k), a1 = along(X.sampleF(src0, s0 + sl, true), k), mid = (a0 + a1) / 2, half = Math.max(0.05, (a0 - a1) / 2);
    info.push({ mid, half });
    const lat = src0.reduce((s, v) => s + (v[g] * az - v[g + 2] * ax), 0) / N;
    info[k].lat = lat;
    for (let i = 0; i < N; i++) {
      const u = i / N, f = X.sampleF(src0, map(u), true), w = (((u - start) % 1) + 1) % 1;
      for (let c = 0; c < MGN; c++) fr[i][g + c] = f[g + c];
      // x: lateral offset from the mean track. z: along the path in half sweeps. y: lift.
      const al = (along(f, k) - mid) / half, la = f[g] * az - f[g + 2] * ax - lat;
      fr[i][g] = la; fr[i][g + 2] = w < dd ? 1 - (2 * w) / dd : al;
      fr[i][g + MG.down] = w < dd ? 1 : 0;
    }
    // Ease the swing onto the stance ends.
    const i0 = Math.round(start * N), nS = Math.round(dd * N), nW = N - nS;
    const at = j => fr[(((i0 + j) % N) + N) % N];
    const e0 = -1 - at(nS)[g + 2], e1 = 1 - at(N - 1)[g + 2];
    for (let j = 0; j < nW; j++) { const w = (j + 0.5) / nW; at(nS + j)[g + 2] += e0 * (1 - w) ** 2 + e1 * w ** 2; }
    let low = Infinity; for (let j = 0; j < nS; j++) low = Math.min(low, at(j)[g + 1]);
    for (let i = 0; i < N; i++) fr[i][g + 1] = Math.max(0, fr[i][g + 1] - low);
    // Land softly on the floor.
    const land = at(N - 1)[g + 1];
    for (let j = 0; j < nW; j++) { const w = clamp(((j + 1) / nW - 0.6) / 0.4); at(nS + j)[g + 1] = Math.max(0, at(nS + j)[g + 1] - land * w * w); }
  }
  // Body phase follows the left leg; with symmetric retiming the shift is small.
  const width = ((info[0].lat - info[1].lat) / 2);
  const meta = { gait: 1, loop: 1, duty: +duty.toFixed(3), cycle: +T.toFixed(3), speed: +speed.toFixed(3), sweep: +((info[0].half + info[1].half)).toFixed(3), bias: +((info[0].mid + info[1].mid) / 2).toFixed(3), width: +width.toFixed(3) };
  for (const v of fr) v[M.hz] *= 0.5;
  return finish(fr, N / T, meta, o);
}

// ---------------------------------------------------------------- standing clips
function anchor(mo, frames, o) {
  const n = frames.length, hs = X.unwrap(frames.map(X.bodyHeading));
  let heading;
  if (typeof o.heading === 'number') heading = o.heading;
  else if (o.heading === 'start') heading = hs.slice(0, Math.min(n, 8)).reduce((a, b) => a + b, 0) / Math.min(n, 8);
  else if (o.heading === 'end') heading = hs.slice(-8).reduce((a, b) => a + b, 0) / Math.min(n, 8);
  else if (o.heading === 'follow') heading = gauss(hs, mo.fps * (o.follow ?? 1.5));
  else if (o.heading === 'lock') heading = gauss(hs, mo.fps * 0.15);
  else if (o.heading === 'travel') { const a = frames[0].p.mid, b = frames[n - 1].p.mid; heading = Math.atan2(b.x - a.x, b.z - a.z); }
  else if (o.heading && o.heading.at !== undefined) heading = hs[clamp(Math.round(o.heading.at * mo.fps), 0, n - 1)];
  else heading = hs.reduce((a, b) => a + b, 0) / n;
  if (o.turn) heading = typeof heading === 'number' ? heading + o.turn : heading.map(h => h + o.turn);
  const xs = frames.map(F => F.p.mid.x), zs = frames.map(F => F.p.mid.z), avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  let origin;
  if (o.origin === 'start') origin = [xs[0], zs[0]];
  else if (o.origin === 'end') origin = [xs[n - 1], zs[n - 1]];
  else if (o.origin === 'follow' || o.origin === 'lock') { const s = mo.fps * (o.origin === 'lock' ? 0.12 : o.drift ?? 1.2), a = gauss(xs, s), b = gauss(zs, s); origin = frames.map((_, i) => [a[i], b[i]]); }
  else if (o.origin === 'feet') origin = [avg(frames.map(F => (F.p.footL.x + F.p.footR.x) / 2)), avg(frames.map(F => (F.p.footL.z + F.p.footR.z) / 2))];
  else if (o.origin === 'line') origin = frames.map((_, i) => [lerp(xs[0], xs[n - 1], i / (n - 1)), lerp(zs[0], zs[n - 1], i / (n - 1))]);
  else origin = [avg(xs), avg(zs)];
  return { heading, origin };
}

// A clip cut from [from, to] seconds of a take.
export async function cut(src, from, to, o = {}) {
  const mo = await take(src);
  const frames = span(mo, from, to);
  if (frames.length < 3) throw new Error(`${src}: empty span ${from}-${to}`);
  const { heading, origin } = anchor(mo, frames, o);
  const floor = o.floor ?? X.floorOf(mo, o.floorAll ? mo.frames : frames);
  let fr = X.extract(mo, frames, { heading, origin, floor, root: o.root || (o.free ? 'full' : 'yaw'), free: o.free, grip: o.grip, hands: o.hands, lean: o.lean, rootMix: o.rootMix, even: o.evenArms });
  if (mo.kind === 'cmu' || o.smooth) X.smoothAll(fr, o.smooth ?? 1);
  const meta = {};
  let dur = (fr.length - 1) / mo.fps;
  if (o.loop) {
    if (o.exact) fr = X.closeLoop(fr);
    else { const k = Math.min(Math.round((o.fade ?? 0.6) * mo.fps), fr.length >> 2); fr = X.fadeLoop(fr, k); dur = fr.length / mo.fps; }
    meta.loop = 1;
  }
  if (o.free) meta.free = 1;
  const fps = o.fps || 20, n = Math.max(2, Math.round(dur * fps) + (o.loop ? 0 : 1));
  fr = X.resample(fr, n, !!o.loop);
  if (o.mirror) fr = fr.map(X.mirrorF);
  return finish(fr, o.loop ? n / dur : (n - 1) / dur, meta, o);
}

// ---------------------------------------------------------------- shaping
export function finish(fr, fps, meta, o = {}) {
  const body = X.bodyCh(['bend', 'twist', 'lean', 'hipTwist', 'hipTilt', 'hipPitch']), head = X.bodyCh(['nod', 'turn', 'tilt']);
  const arms = X.armCh(['x', 'y', 'z']);
  if (o.upright) for (const c of X.bodyCh(['bend', 'hipPitch'])) { const m = meanCol(fr, c); for (const v of fr) v[c] -= m * o.upright; }
  if (o.level) for (const c of head) { const m = meanCol(fr, c); for (const v of fr) v[c] -= m * o.level; }
  if (o.square) for (const c of X.bodyCh(['twist', 'lean', 'hipTwist', 'hipTilt', 'yaw'])) { const m = meanCol(fr, c); for (const v of fr) v[c] -= m * o.square; }
  if (o.amp) { X.amplify(fr, [...body, ...head], o.amp); X.amplify(fr, X.bodyCh(['hx', 'hy', 'hz']), o.amp); }
  if (o.body) X.amplify(fr, body, o.body);
  if (o.head) X.amplify(fr, head, o.head);
  if (o.bob) X.amplify(fr, [M.hy], o.bob);
  if (o.sway) X.amplify(fr, [M.hx], o.sway);
  if (o.swing) X.amplify(fr, arms, o.swing);
  if (o.reach) X.amplify(fr, X.legCh(['x', 'y', 'z']), o.reach);
  if (o.add) for (const k in o.add) for (const v of fr) v[M[k]] += o.add[k];
  if (o.scale) for (const k in o.scale) for (const v of fr) v[M[k]] *= o.scale[k];
  if (o.travel !== undefined) {
    // Compress wandering, keeping the feet under the hips.
    const k = o.travel;
    for (const v of fr) for (const [h, f] of [[M.hx, MG.x], [M.hz, MG.z]]) { const d = v[h] * (1 - k); v[h] -= d; if (!meta.free) for (let s = 0; s < 2; s++) v[MG0 + s * MGN + f] -= d; }
  }
  if (o.center) for (const [h, f] of [[M.hx, MG.x], [M.hz, MG.z]]) { const m = meanCol(fr, h); for (const v of fr) { v[h] -= m; if (!meta.free) for (let s = 0; s < 2; s++) v[MG0 + s * MGN + f] -= m; } }
  if (o.ground) { const m = o.ground === true ? Math.max(...col(fr, M.hy)) : o.ground; for (const v of fr) v[M.hy] -= m; }
  if (o.edit) fr.forEach((v, i) => o.edit(v, i / (fr.length - (meta.loop ? 0 : 1)), i));
  for (const v of fr) for (let k = 0; k < 2; k++) { const a = MA0 + k * MAN, l = Math.hypot(v[a], v[a + 1], v[a + 2]); if (l > 0.99) for (let i = 0; i < 3; i++) v[a + i] *= 0.99 / l; }
  return { fr, fps, ...meta, ...(o.meta || {}) };
}

// Speed of the hands over a clip, in arm lengths per second.
export function energy(fr, fps) {
  return fr.map((v, i) => {
    const a = fr[Math.max(0, i - 1)], b = fr[Math.min(fr.length - 1, i + 1)]; let e = 0;
    for (let k = 0; k < 2; k++) { const o = MA0 + k * MAN; e += Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1], b[o + 2] - a[o + 2]); }
    return (e * fps) / 2;
  });
}
export { X, M, MA, MG, MA0, MAN, MG0, MGN, MSIZE, V };

// ---------------------------------------------------------------- combining cycles
// Retime the legs of cycle b onto a's duty and mix the two.
export function combine(a, b, w, o = {}) {
  const N = a.fr.length, duty = o.duty ?? lerp(a.duty, b.duty, w);
  const retime = (c, i, k) => {
    const u = (((i / N - k * 0.5) % 1) + 1) % 1, d = c.duty, t = (u < duty ? (u / duty) * d : d + ((u - duty) / (1 - duty)) * (1 - d)) + k * 0.5;
    return X.sampleF(c.fr, t * c.fr.length, true);
  };
  const wa = o.arms ?? w, wb = o.body ?? w, wl = o.legs ?? w, wh = o.head ?? wb;
  const fr = [];
  for (let i = 0; i < N; i++) {
    const A = X.sampleF(a.fr, (i / N) * a.fr.length, true), B = X.sampleF(b.fr, (i / N) * b.fr.length, true), v = new Float32Array(MSIZE);
    for (let c = 0; c < MA0; c++) v[c] = lerp(A[c], B[c], c >= M.nod && c <= M.tilt ? wh : wb);
    for (let c = MA0; c < MG0; c++) v[c] = lerp(A[c], B[c], wa);
    for (let k = 0; k < 2; k++) { const p = retime(a, i, k), q = retime(b, i, k), g = MG0 + k * MGN; for (let c = 0; c < MGN; c++) v[g + c] = lerp(p[g + c], q[g + c], wl); }
    fr.push(v);
  }
  const r = x => +x.toFixed(3), cycle = lerp(a.cycle, b.cycle, o.time ?? w);
  const meta = { gait: 1, loop: 1, duty: r(duty), cycle: r(cycle), speed: r(lerp(a.speed, b.speed, o.time ?? w)), sweep: r(lerp(a.sweep, b.sweep, wl)), bias: r(lerp(a.bias, b.bias, wl)), width: r(lerp(a.width, b.width, wl)) };
  return finish(fr, N / cycle, meta, o.shape || {});
}
// Average a cycle with its mirror image half a cycle on, for an even stride.
export function even(c, k = 1) {
  const N = c.fr.length;
  c.fr = c.fr.map((v, i) => X.lerpF(v, X.mirrorF(c.fr[(i + N / 2) % N]), 0.5 * k));
  return c;
}

// Push a cycle toward cartoon appeal: bigger swing, bounce, twist and knee drive, with overlap down the chain.
export function toon(c, o = {}) {
  const { swing = 1.5, bob = 1.6, twist = 1.4, roll = 1.5, knee = 1.15, pump = 0, out = 0, lag = 0.06, nod = 0.05 } = o;
  const fr = c.fr, N = fr.length;
  X.amplify(fr, X.armCh(['y', 'z']), swing); X.amplify(fr, X.armCh(['x']), 1 + (swing - 1) * 0.5);
  X.amplify(fr, [M.hy], bob); X.amplify(fr, X.bodyCh(['twist', 'hipTwist']), twist); X.amplify(fr, X.bodyCh(['lean', 'hipTilt', 'hx']), roll);
  for (const v of fr) for (let k = 0; k < 2; k++) {
    const a = MA0 + k * MAN, g = MG0 + k * MGN, s = k ? -1 : 1;
    v[a] += s * out; v[a + 1] += pump; v[a + 2] += pump * 0.6;
    v[g + 1] *= knee;
  }
  // Head and shoulders trail the hips.
  const hy = col(fr, M.hy), m = meanCol(fr, M.hy), sh = Math.round(lag * N);
  const amp = Math.max(1e-3, ...hy.map(y => Math.abs(y - m)));
  fr.forEach((v, i) => { const d = (hy[(i - sh + N) % N] - m) / amp; v[M.nod] -= d * nod; v[M.shL] += d * 0.04; v[M.shR] += d * 0.04; });
  return finish(fr, c.fps, (({ fr, fps, ...r }) => r)(c), {});
}
