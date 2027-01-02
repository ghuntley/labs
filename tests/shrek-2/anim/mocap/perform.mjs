// Whole-body performances: reactions, dances, falls and get-ups.
import * as P from './process.mjs';
import { yawQ } from './rig.mjs';
import { custom as any } from './recipes.mjs';
const custom = (...a) => ({ ...any(...a), lib: 'perform.mjs' });
const { X, M, MA, MG, MA0, MAN, MG0, MGN, MSIZE } = P;
const { clamp, lerp, gauss, col, meanCol, wrap } = X;
const r3 = x => +x.toFixed(3);
const rough = mo => mo.kind === 'cmu' || mo.kind === 'accad';
const style = mo => (rough(mo) ? { even: true, hands: 'loose' } : {});

// Activity of a take per frame: hands, head and hips.
const memo = new Map();
async function scan(src) {
  if (memo.has(src)) return memo.get(src);
  const mo = await P.take(src), F = mo.frames, A = mo.m.arm, L = mo.m.leg, n = F.length;
  const e = new Float64Array(n), up = new Float64Array(n), hy = new Float64Array(n);
  const floor = X.floorOf(mo);
  for (let i = 0; i < n; i++) {
    const b = F[i], a = F[Math.max(0, i - 1)];
    let d = 0;
    for (const k of ['handL', 'handR', 'head']) d += b.p[k].clone().sub(b.p.mid).distanceTo(a.p[k].clone().sub(a.p.mid)) / A;
    d += b.p.mid.distanceTo(a.p.mid) / L;
    e[i] = d * 30; up[i] = (Math.max(b.p.handL.y, b.p.handR.y) - b.p.sh.y) / A; hy[i] = (b.p.mid.y - floor) / L;
  }
  const s = { mo, F, n, e: gauss(e, 3), up, hy, hs: X.unwrap(F.map(X.bodyHeading)), floor };
  if (memo.size > 8) memo.delete(memo.keys().next().value);
  memo.set(src, s); return s;
}
const avg = (a, i, j) => { let s = 0; for (let k = i; k < j; k++) s += a[k]; return s / Math.max(1, j - i); };

// The best windows of `len` seconds by a score.
function windows(s, len, count, o = {}) {
  const w = Math.min(s.n - 1, Math.round(len * 30)), i0 = Math.round((o.from ?? 0.3) * 30), i1 = Math.min(s.n - 1, Math.round((o.to ?? 1e9) * 30)) - w;
  const cand = [];
  for (let i = i0; i <= Math.max(i0, i1); i += 6) {
    const j = Math.min(s.n - 1, i + w);
    let turn = 0, low = 9; for (let k = i; k < j; k += 3) { turn = Math.max(turn, Math.abs(s.hs[k] - s.hs[i])); low = Math.min(low, s.hy[k]); }
    if (turn > (o.maxTurn ?? 1.2) || low < (o.minHy ?? 0.6)) continue;
    const far = Math.hypot(s.F[j].p.mid.x - s.F[i].p.mid.x, s.F[j].p.mid.z - s.F[i].p.mid.z) / s.mo.m.leg;
    cand.push({ i, j, score: avg(s.e, i, j) + avg(s.up, i, j) * (o.high ?? 0) - far * 0.5 - turn * 0.5 });
  }
  cand.sort((a, b) => b.score - a.score);
  const out = [];
  for (const c of cand) { if (out.length >= count) break; if (!out.some(q => Math.abs(q.i - c.i) < w)) out.push(c); }
  if (!out.length) out.push({ i: Math.min(i0, s.n - 1 - w), j: Math.min(s.n - 1, i0 + w) });
  return out.sort((a, b) => a.i - b.i);
}

// Standing channels for frames [i, j], anchored on the spot.
function standing(s, i, j, o = {}) {
  const fr = s.F.slice(i, j + 1), hs = Array.from(s.hs.slice(i, j + 1));
  const xs = fr.map(F => F.p.mid.x), zs = fr.map(F => F.p.mid.z), mean = a => a.reduce((p, q) => p + q, 0) / a.length;
  let heading = o.heading === 'start' ? hs[0] : o.heading === 'end' ? hs[hs.length - 1] : mean(hs);
  if (o.follow) heading = gauss(hs, o.follow * 30);
  if (o.turn) heading = typeof heading === 'number' ? heading + o.turn : heading.map(h => h + o.turn);
  let origin = o.origin === 'start' ? [xs[0], zs[0]] : o.origin === 'end' ? [xs.at(-1), zs.at(-1)] : [mean(xs), mean(zs)];
  if (o.drift) { const a = gauss(xs, o.drift * 30), b = gauss(zs, o.drift * 30); origin = fr.map((_, k) => [a[k], b[k]]); }
  const out = X.extract(s.mo, fr, { heading, origin, floor: o.floorAll ? s.floor : X.floorOf(s.mo, fr), root: o.root || 'yaw', lean: o.lean, grip: o.grip, ...style(s.mo), ...(o.hands ? { hands: o.hands } : {}) });
  X.smoothAll(out, o.smooth ?? (rough(s.mo) ? 1.3 : 0.6));
  return out;
}

// Ease values into [lo, hi] instead of clipping them.
const soft = (x, lo, hi) => (x < 0 ? lo * Math.tanh(x / lo) : hi * Math.tanh(x / hi));
const RANGE = { bend: [-0.35, 0.7], twist: [-0.7, 0.7], lean: [-0.4, 0.4], nod: [-0.45, 0.5], turn: [-0.9, 0.9], tilt: [-0.4, 0.4], hipTwist: [-0.5, 0.5], hipTilt: [-0.25, 0.25], hipPitch: [-0.3, 0.3] };
// Tidy and push a standing clip.
function polish(fr, o = {}) {
  // Habitual offsets go; the attitude of the moment stays.
  const keep = { twist: 0.4, lean: 0.5, turn: 0.4, nod: 0.5, tilt: 0.6, bend: 0.7, hipTwist: 0.4, hipTilt: 0.5, hipPitch: 0.4, ...(o.keep || {}) };
  for (const k in keep) {
    const c = M[k], m = o.zero ? fr[0][c] : meanCol(fr, c), g = /nod|turn|tilt/.test(k) && !/hip/.test(k) ? o.head ?? 1.2 : o.body ?? 1.25;
    const [lo, hi] = (o.range && o.range[k]) || (o.keep?.[k] >= 1 ? [-0.6, 1.6] : RANGE[k]) || [-0.3, 0.3];
    for (const v of fr) v[c] = soft(m * keep[k] + (v[c] - m) * g, lo, hi);
  }
  // Turn less far from the audience, carrying the feet round with the hips.
  const yk = o.yaw ?? 1, ymax = o.maxYaw ?? 1.2;
  for (const v of fr) {
    const want = ymax * Math.tanh((v[M.yaw] * yk) / ymax), d = want - v[M.yaw];
    if (Math.abs(d) < 1e-4) continue;
    const c = Math.cos(d), s = Math.sin(d); v[M.yaw] = want;
    for (let k = 0; k < 2; k++) {
      const g = MG0 + k * MGN, hx = (k ? -0.12 : 0.12), x = v[g] + hx - v[M.hx], z = v[g + 2] - v[M.hz];
      v[g] = x * c + z * s + v[M.hx] - hx; v[g + 2] = -x * s + z * c + v[M.hz];
      const kx = v[g + 3], kz = v[g + 5]; v[g + 3] = kx * c + kz * s; v[g + 5] = -kx * s + kz * c; v[g + MG.yaw] += d;
    }
  }
  for (const c of [M.shL, M.shR, M.fwdL, M.fwdR]) { const m = meanCol(fr, c); for (const v of fr) v[c] = clamp(m * 0.5 + (v[c] - m) * (o.body ?? 1.25), -0.3, 0.4); }
  // Arms.
  const g = o.swing ?? 1.15;
  for (let k = 0; k < 2; k++) {
    const a = MA0 + k * MAN, sg = k ? -1 : 1;
    X.amplify(fr, [a, a + 1, a + 2], g);
    for (const v of fr) {
      v[a] += sg * (o.out || 0); v[a + 1] += o.lift || 0; v[a + 2] += o.fwd || 0;
      // Raised arms reach higher, for a clearer silhouette.
      if (o.raise) { const w = clamp((v[a + 1] + 0.7) / 0.6); v[a + 1] += o.raise * w; v[a] += sg * o.raise * 0.4 * w; }
      if (o.grip !== undefined) { v[a + MA.curl] = o.grip; v[a + MA.idx] = o.idx ?? o.grip; }
    }
  }
  // Recentre both hands on a working spot [out, up, forward], keeping their motion.
  if (o.anchor) for (let k = 0; k < 2; k++) {
    const a = MA0 + k * MAN, sg = k ? -1 : 1, to = [o.anchor[0] * sg, o.anchor[1], o.anchor[2]];
    const mu = [0, 1, 2].map(c => meanCol(fr, a + c));
    let e = 0; for (const v of fr) for (let c = 0; c < 3; c++) e += (v[a + c] - mu[c]) ** 2;
    // Every take works at a readable size.
    const g = o.size ? clamp(o.size / (Math.sqrt(e / fr.length) || 1), 0.5, 3) : 1, r = (o.size || 0.15) * 2.2;
    for (let c = 0; c < 3; c++) for (const v of fr) v[a + c] = to[c] + r * Math.tanh(((v[a + c] - mu[c]) * g) / r);
  }
  // Hips and feet.
  const top = Math.max(...col(fr, M.hy));
  const base = o.ground ?? Math.min(0, top);
  for (const v of fr) v[M.hy] -= base;
  if (o.bob) X.amplify(fr, [M.hy], o.bob);
  if (o.low) for (const v of fr) v[M.hy] = soft(v[M.hy], -o.low, 0.3);
  if (o.sway) X.amplify(fr, [M.hx, M.hz], o.sway);
  const tr = o.travel ?? 1, lim = o.lim ?? 0.5;
  for (const v of fr) for (const [h, f] of [[M.hx, MG.x], [M.hz, MG.z]]) {
    const want = lim * Math.tanh((v[h] * tr) / lim), d = want - v[h]; v[h] = want;
    for (let k = 0; k < 2; k++) v[MG0 + k * MGN + f] += d;
  }
  // No foot strays further than a leg can go.
  const far = o.far ?? 0.75;
  for (const v of fr) for (let k = 0; k < 2; k++) {
    const gI = MG0 + k * MGN, x = v[gI] - v[M.hx], z = v[gI + 2] - v[M.hz], d = Math.hypot(x, z), knee = far * 0.7;
    if (d > knee) { const s = (knee + (far - knee) * Math.tanh((d - knee) / (far - knee))) / d; v[gI] = v[M.hx] + x * s; v[gI + 2] = v[M.hz] + z * s; }
  }
  if (o.reach) for (let k = 0; k < 2; k++) { const gI = MG0 + k * MGN; X.amplify(fr, [gI, gI + 2], o.reach); for (const v of fr) v[gI + 1] *= o.reach; }
  ground(fr);
  for (const v of fr) for (let k = 0; k < 2; k++) { const gI = MG0 + k * MGN; v[gI + 1] = Math.max(0, v[gI + 1]); v[gI + MG.pitch] = clamp(v[gI + MG.pitch], -0.8, 1.3); }
  if (o.lock !== 0 && !o.upper) lockFeet(fr, o.lock ?? 1);
  if (o.upper) for (const v of fr) for (let c = MG0; c < MSIZE; c++) v[c] = 0;
  return fr;
}
// Put the lowest foot of the clip on the floor.
function ground(fr) {
  const lows = fr.map(v => Math.min(v[MG0 + 1], v[MG0 + MGN + 1])).sort((a, b) => a - b), d = lows[Math.floor(lows.length * 0.1)];
  if (Math.abs(d) < 0.005 || Math.abs(d) > 0.3) return;
  for (const v of fr) { v[M.hy] -= d; v[MG0 + 1] = Math.max(0, v[MG0 + 1] - d); v[MG0 + MGN + 1] = Math.max(0, v[MG0 + MGN + 1] - d); }
}
// Hold each planted foot still for the length of its contact, easing in and out.
function lockFeet(fr, k) {
  const n = fr.length;
  for (let s = 0; s < 2; s++) {
    const g = MG0 + s * MGN, dx = new Float64Array(n), dz = new Float64Array(n), w = new Float64Array(n);
    for (let i = 0; i < n;) {
      if (fr[i][g + MG.down] < 0.5) { i++; continue; }
      let j = i; while (j < n && fr[j][g + MG.down] >= 0.5) j++;
      if (j - i >= 4) {
        let mx = 0, mz = 0; for (let q = i; q < j; q++) { mx += fr[q][g]; mz += fr[q][g + 2]; } mx /= j - i; mz /= j - i;
        for (let q = i; q < j; q++) { dx[q] = clamp(mx - fr[q][g], -0.12, 0.12); dz[q] = clamp(mz - fr[q][g + 2], -0.12, 0.12); w[q] = 1; }
      }
      i = j;
    }
    // Carry the correction across the swing so nothing pops.
    let last = -1;
    for (let i = 0; i <= n; i++) {
      if (i < n && !w[i]) continue;
      for (let q = last + 1; q < i; q++) {
        const a = last >= 0 ? last : i, b = i < n ? i : last; if (a < 0 || a >= n) break;
        const t = last < 0 ? 1 : i >= n ? 0 : (q - last) / (i - last);
        dx[q] = lerp(dx[a], dx[b], t); dz[q] = lerp(dz[a], dz[b], t);
      }
      last = i;
    }
    const sx = gauss(dx, 1.5), sz = gauss(dz, 1.5);
    for (let i = 0; i < n; i++) { fr[i][g] += sx[i] * k; fr[i][g + 2] += sz[i] * k; }
  }
}
const handOf = fr => {
  let l = 0, r = 0, hl = 0, hr = 0;
  for (let i = 1; i < fr.length; i++) {
    const d = k => Math.hypot(fr[i][MA0 + k * MAN] - fr[i - 1][MA0 + k * MAN], fr[i][MA0 + k * MAN + 1] - fr[i - 1][MA0 + k * MAN + 1], fr[i][MA0 + k * MAN + 2] - fr[i - 1][MA0 + k * MAN + 2]);
    l += d(0); r += d(1); hl += fr[i][MA0 + 1]; hr += fr[i][MA0 + MAN + 1];
  }
  const n = fr.length; hl /= n; hr /= n;
  return hl - hr > 0.35 || l > r * 2.5 ? 1 : hr - hl > 0.35 || r > l * 2.5 ? -1 : 0;
};
// The moment of greatest departure from the first frame.
function peakOf(fr) {
  let best = 0, at = fr.length >> 1;
  fr.forEach((v, i) => { let d = Math.abs(v[M.bend] - fr[0][M.bend]) + Math.abs(v[M.hy] - fr[0][M.hy]) * 2; for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) d += Math.abs(v[MA0 + k * MAN + c] - fr[0][MA0 + k * MAN + c]) * 0.5; if (d > best) { best = d; at = i; } });
  return clamp(at / (fr.length - 1), 0.2, 0.8);
}
function done(fr, dur, meta, o) {
  const fps = o.fps || 20, n = Math.max(3, Math.round(dur * fps) + (meta.loop ? 0 : 1));
  fr = X.resample(fr, n, !!meta.loop);
  if (o.mirror) fr = fr.map(X.mirrorF);
  if (o.upper) meta = { ...meta, upper: 1 };
  return P.finish(fr, meta.loop ? n / dur : (n - 1) / dur, { ...meta, ...(o.meta || {}) }, { add: o.add, scale: o.scale, edit: o.edit });
}

// A one-shot from [from, to], or the liveliest `len` seconds of the take.
export const Shot = (src, from, to, o = {}) => custom([src], ['Shot', from, to, o], async () => {
  const s = await scan(src);
  let i, j;
  if (from === null) ({ i, j } = windows(s, to, (o.nth || 0) + 1, o)[o.nth || 0] || windows(s, to, 1, o)[0]);
  else { i = Math.round(from * 30); j = Math.min(s.n - 1, Math.round(to * 30)); }
  let fr = polish(standing(s, i, j, { origin: 'start', ...o }), { zero: o.zero ?? true, ...o });
  if (o.back) fr.reverse();
  if (o.warp) { const n = fr.length; fr = fr.map((_, k) => X.sampleF(fr, (k / (n - 1)) ** o.warp * (n - 1))); }
  if (o.right && handOf(fr) === 1) fr = fr.map(X.mirrorF);
  if (o.mirror) fr = fr.map(X.mirrorF);
  const hand = handOf(fr), peak = o.peak ?? peakOf(fr);
  return done(fr, o.dur || (j - i) / 30 / (o.rate || 1), { hand, peak: r3(peak) }, { ...o, mirror: 0 });
});

// A loop from [from, to], or the liveliest `len` seconds.
export const Loop = (src, from, to, o = {}) => custom([src], ['Loop', from, to, o], async () => {
  const s = await scan(src);
  let i, j;
  if (from === null) ({ i, j } = windows(s, to, (o.nth || 0) + 1, o)[o.nth || 0] || windows(s, to, 1, o)[0]);
  else { i = Math.round(from * 30); j = Math.min(s.n - 1, Math.round(to * 30)); }
  let fr = polish(standing(s, i, j, { drift: 1.5, follow: 1.5, ...o }), o);
  fr = X.fadeLoop(fr, Math.min(Math.round((o.fade ?? 0.7) * 30), fr.length >> 2));
  return done(fr, fr.length / 30 / (o.rate || 1), { loop: 1 }, { fps: 15, ...o });
});

// ---------------------------------------------------------------- dances
// Beat period in frames, from the autocorrelation of the body's bounce and sway.
function tempo(s, i, j) {
  const sig = [];
  for (let k = i; k < j; k++) sig.push(s.hy[k] * 4 + s.up[k] * 0.5);
  const slow = gauss(sig, 15), d = sig.map((x, k) => x - slow[k]);
  let best = -Infinity, per = 16;
  const ac = [];
  for (let L = 10; L <= 26; L++) { let c = 0, n0 = 0; for (let k = 0; k + L < d.length; k++) { c += d[k] * d[k + L]; n0 += d[k] * d[k]; } ac[L] = c / (n0 || 1); }
  for (let L = 11; L < 26; L++) if (ac[L] >= ac[L - 1] && ac[L] >= ac[L + 1]) { const sc = ac[L] - Math.abs(L - 16) * 0.01; if (sc > best) { best = sc; per = L; } }
  return per;
}
const poseDist = (a, b) => { let d = 0; for (const c of [M.hx, M.hy, M.hz, M.yaw, M.bend, M.twist, M.lean, MA0, MA0 + 1, MA0 + 2, MA0 + MAN, MA0 + MAN + 1, MA0 + MAN + 2, MG0, MG0 + 1, MG0 + 2, MG0 + MGN, MG0 + MGN + 1, MG0 + MGN + 2]) d += (a[c] - b[c]) ** 2; return d; };

// `count` eight-beat phrases from a take, each a seamless loop that starts on a beat.
export function dance(name, src, count, o = {}) {
  const res = {}; let plan = null;
  const getPlan = () => (plan ||= (async () => {
    const s = await scan(src), beats = o.beats || 8, out = [];
    const from = Math.round((o.from ?? 1) * 30), to = Math.min(s.n - 1, Math.round((o.to ?? 1e9) * 30));
    const per0 = o.per || tempo(s, from, to);
    const seg = (to - from) / count;
    for (let q = 0; q < count; q++) {
      const a = (from + seg * q) / 30, b = Math.min(to, from + seg * (q + 1) + per0 * beats * 0.5) / 30;
      const len = (per0 * beats + 20) / 30;
      const [w] = windows(s, len, 1, { maxTurn: 2.2, minHy: 0.7, high: 1.5, ...o, from: a, to: Math.max(b, a + len) });
      const per = o.per || tempo(s, Math.max(0, w.i - 60), Math.min(s.n - 1, w.j + 60));
      const i0 = Math.max(0, Math.min(w.i, s.n - 2 - per * beats - 30)), i1 = Math.min(s.n - 1, i0 + Math.round(per * beats * 1.15) + 30);
      const fr = standing(s, i0, i1, { drift: 1.2, follow: o.follow ?? 0.8, ...o });
      // Start on a low point of the bounce and end where the pose comes round again.
      let st = 0; for (let k = 0; k < Math.min(per, fr.length - 2); k++) if (fr[k][M.hy] < fr[st][M.hy]) st = k;
      let en = Math.min(fr.length - 1, st + per * beats), bd = Infinity;
      for (let k = st + Math.round(per * beats * 0.88); k <= Math.min(fr.length - 1, st + Math.round(per * beats * 1.12)); k++) { const d = poseDist(fr[st], fr[k]) + Math.abs(k - st - per * beats) * 0.002; if (d < bd) { bd = d; en = k; } }
      out.push({ fr: fr.slice(st, en + 1), beats });
    }
    return out;
  })());
  for (let q = 0; q < count; q++) res[`${name}${q + 1}`] = custom([src], ['dance', count, q, o], async () => {
    const { fr: f0, beats } = (await getPlan())[q];
    let fr = polish(f0.map(v => v.slice()), { body: 1.3, head: 1, swing: 1.25, bob: 1.5, sway: 1.2, lim: 0.3, reach: 1.1, maxYaw: 0.7, low: 0.35, keep: { bend: 0.4, twist: 0.2, lean: 0.3, turn: 0.15, nod: 0.3 },
      range: { bend: [-0.3, 0.5], lean: [-0.4, 0.4], twist: [-0.7, 0.7], turn: [-0.7, 0.7], nod: [-0.4, 0.4] }, ...o });
    const dur = (f0.length - 1) / 30;
    // Ease the last beat round to the first, leaving the rest untouched.
    const n0 = fr.length - 1, tail = Math.round(n0 / beats * 1.5);
    for (let c = 0; c < MSIZE; c++) { const d = fr[n0][c] - fr[0][c]; for (let i = n0 - tail; i < n0; i++) { const w = (i - (n0 - tail)) / tail; fr[i][c] -= d * w * w * (3 - 2 * w); } }
    fr = fr.slice(0, n0);
    for (const v of fr) for (let k = 0; k < 2; k++) v[MG0 + k * MGN + 1] = Math.max(0, v[MG0 + k * MGN + 1]);
    const n = beats * 10;
    fr = X.resample(fr, n, true);
    if (o.mirror) fr = fr.map(X.mirrorF);
    return P.finish(fr, n / dur, { loop: 1, beats }, { add: o.add, edit: o.edit });
  });
  return res;
}

// ---------------------------------------------------------------- falls and get-ups
// Heading that lays the body along Z: head toward −Z on the back, toward +Z face down.
function lyingHeading(F, front) {
  const d = F.p.sh.clone().sub(F.p.mid), h = Math.atan2(d.x, d.z);
  return front ? h : h + Math.PI;
}
// The body's frame as [pitch, yaw, roll], with pitch free to pass the vertical so that lying down stays one smooth turn.
function frameOf(F, heading) {
  const W = yawQ(-heading), up = F.p.sh.clone().sub(F.p.mid).normalize().applyQuaternion(W);
  const left = F.p.thighL.clone().sub(F.p.thighR).add(F.p.armL.clone().sub(F.p.armR)).normalize().applyQuaternion(W);
  // Yaw from the left axis, which stays level whether standing or lying.
  const yaw = Math.atan2(-left.z, left.x), inv = yawQ(-yaw);
  const u = up.clone().applyQuaternion(inv), pitch = Math.atan2(u.z, u.y);
  const l = left.clone().applyQuaternion(inv).applyQuaternion(X.fromEul(-pitch, 0, 0));
  return [pitch, yaw, -Math.atan2(l.y, l.x)];
}
// Whole-body channels with the body frame kept continuous and close to the authored convention.
function whole(s, i, j, o) {
  const fr = s.F.slice(i, j + 1), n = fr.length;
  const lie = o.rise ? fr[0] : fr[n - 1], stand = o.rise ? fr[n - 1] : fr[0];
  const hL = lyingHeading(lie, o.front), hS = hL + wrap(X.bodyHeading(stand) - hL);
  // Blend the heading so the standing end faces forward and the lying end lies true.
  const ys = fr.map(F => F.p.mid.y), lo = Math.min(...ys), hi = Math.max(...ys);
  let k = Array.from(ys, y => clamp((y - lo) / (hi - lo || 1)));
  // Progress only one way.
  if (o.rise) for (let q = 1; q < n; q++) k[q] = Math.max(k[q], k[q - 1]); else for (let q = n - 2; q >= 0; q--) k[q] = Math.max(k[q], k[q + 1]);
  k = gauss(k, 6);
  const heading = Array.from(k, u => hL + (hS - hL) * u * (o.square ?? 1) + (o.turn || 0));
  const floor = o.floor ?? X.floorOf(s.mo, o.rise ? fr.slice(-20) : fr.slice(0, 15));
  const oS = [stand.p.mid.x, stand.p.mid.z], oL = [lie.p.mid.x, lie.p.mid.z];
  const origin = Array.from(k, u => [lerp(oL[0], oS[0], u), lerp(oL[1], oS[1], u)]);
  const raw = fr.map((F, q) => frameOf(F, heading[q]));
  const E3 = [0, 1, 2].map(c => gauss(X.unwrap(raw.map(e => e[c])), 1.5));
  // Standing upright, the frame carries only part of the lean.
  const ym = o.maxYaw ?? 0.5;
  const euls = fr.map((_, q) => { const u = k[q], w = lerp(1, o.share ?? 0.5, u); return [E3[0][q] * w, ym * Math.tanh(E3[1][q] / ym), E3[2][q] * w]; });
  const out = X.extract(s.mo, fr, { heading, origin, floor, roots: euls.map(e => X.fromEul(...e)), euls, free: true, grip: o.grip ?? 0.3, ...style(s.mo) });
  X.smoothAll(out, o.smooth ?? (rough(s.mo) ? 1.2 : 0.5));
  const tr = o.travel ?? 0.5;
  for (const v of out) {
    v[M.hx] *= tr; v[M.hz] *= tr;
    for (const c of [M.nod, M.turn, M.tilt]) v[c] = clamp(v[c], -0.8, 0.8);
    v[M.bend] = clamp(v[M.bend], -0.6, 1.1); v[M.twist] = soft(v[M.twist], -0.5, 0.5); v[M.lean] = soft(v[M.lean], -0.5, 0.5);
    for (const c of [M.shL, M.shR, M.fwdL, M.fwdR]) v[c] = clamp(v[c] * 0.6, -0.25, 0.3);
    for (let q = 0; q < 2; q++) v[MG0 + q * MGN + MG.pitch] = clamp(v[MG0 + q * MGN + MG.pitch], -0.8, 1.4);
  }
  return out;
}
// A fall from standing to lying. `hit` marks when the body meets the floor.
export const Fall = (src, from, to, o = {}) => custom([src], ['Fall', from, to, o], async () => {
  const s = await scan(src), i = Math.round(from * 30), j = Math.min(s.n - 1, Math.round(to * 30));
  // With `back`, a get-up run backwards and gathering speed.
  let fr = o.back ? whole(s, i, j, { ...o, rise: true }).reverse() : whole(s, i, j, o);
  // Drop the standing lead-in.
  const y0 = col(fr, M.hy), l0 = Math.min(...y0), go = Math.max(0, y0.findIndex((y, q) => y < y0[0] - (y0[0] - l0) * 0.08 || Math.abs(fr[q][M.pitch] - fr[0][M.pitch]) > 0.15) - Math.round((o.pre ?? 0.25) * 30));
  if (o.trim) fr = fr.slice(go);
  if (o.warp) { const n = fr.length; fr = fr.map((_, k) => X.sampleF(fr, (k / (n - 1)) ** o.warp * (n - 1))); }
  const ys = col(fr, M.hy), lo = Math.min(...ys), hi = ys[0];
  // Down means low and lying.
  let hit = ys.findIndex((y, q) => y < lo + (hi - lo) * 0.15 && Math.abs(fr[q][M.pitch]) > 1.1); if (hit < 0) hit = ys.findIndex(y => y < lo + (hi - lo) * 0.12); if (hit < 0) hit = fr.length >> 1;
  return done(fr, o.dur || (fr.length - 1) / 30, { free: 1, hit: r3(hit / (fr.length - 1)) }, { fps: 24, ...o });
});
export const Rise = (src, from, to, o = {}) => custom([src], ['Rise', from, to, o], async () => {
  const s = await scan(src), i = Math.round(from * 30), j = Math.min(s.n - 1, Math.round(to * 30));
  return done(whole(s, i, j, { ...o, rise: true }), o.dur || (j - i) / 30, { free: 1 }, { fps: 20, ...o });
});
