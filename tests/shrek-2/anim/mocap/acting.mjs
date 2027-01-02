// Conversation phrases and listening loops cut from long takes of people talking.
import * as P from './process.mjs';
import { custom as any } from './recipes.mjs';
const custom = (...a) => ({ ...any(...a), lib: 'acting.mjs' });
const { X, M, MA, MA0, MAN, MG0, MSIZE } = P;
const { clamp, gauss, meanCol } = X;

const cache = new Map();
// Upper-body channels for a whole take, following the body's drift.
async function whole(src) {
  if (cache.has(src)) return cache.get(src);
  const mo = await P.take(src), F = mo.frames, cmu = mo.kind !== 'rb';
  const hs = gauss(X.unwrap(F.map(X.bodyHeading)), 18), xs = gauss(F.map(f => f.p.mid.x), 15), zs = gauss(F.map(f => f.p.mid.z), 15);
  const fr = X.extract(mo, F, { heading: hs, origin: F.map((_, i) => [xs[i], zs[i]]), root: 'none', even: cmu, hands: cmu ? 'loose' : undefined });
  X.smoothAll(fr, cmu ? 1.6 : 0.8);
  for (const v of fr) for (let c = MG0; c < MSIZE; c++) v[c] = 0;
  if (cache.size > 10) cache.delete(cache.keys().next().value);
  cache.set(src, fr); return fr;
}
const handSpeed = (fr, k) => gauss(fr.map((v, i) => { const a = fr[Math.max(0, i - 1)], b = fr[Math.min(fr.length - 1, i + 1)], o = MA0 + k * MAN; return Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1], b[o + 2] - a[o + 2]) * 15; }), 2);
const hand = (v, k) => [v[MA0 + k * MAN] * (k ? -1 : 1), v[MA0 + k * MAN + 1], v[MA0 + k * MAN + 2]];

// Gesture phrases in a take: [{ a, b, hit, e, hand, up }] in frames.
function phrases(fr, o = {}) {
  const sL = handSpeed(fr, 0), sR = handSpeed(fr, 1), e = sL.map((x, i) => x + sR[i]), n = fr.length;
  const i0 = Math.round((o.from ?? 1) * 30), i1 = Math.min(n - 1, Math.round((o.to ?? 1e9) * 30));
  const peaks = [];
  for (let i = Math.max(i0, 16); i < Math.min(i1, n - 24); i++) {
    let top = e[i] > (o.min ?? 0.7); for (let j = -14; j <= 14 && top; j++) if (e[i + j] > e[i] || (j < 0 && e[i + j] === e[i])) top = false;
    if (top) peaks.push(i);
  }
  peaks.sort((a, b) => e[b] - e[a]);
  const out = [];
  for (const p of peaks) {
    if (out.some(q => Math.abs(q.p - p) < 40)) continue;
    // The stroke lands as the hand arrives.
    let hit = p; while (hit < n - 1 && hit < p + 9 && e[hit] > e[p] * 0.5) hit++;
    let a = p; while (a > 1 && p - a < 18 && (p - a < 9 || e[a] > e[p] * 0.3)) a--;
    let b = hit; while (b < n - 1 && b - hit < 48 && (b - hit < 30 || e[b] > e[p] * 0.35)) b++;
    let l = 0, r = 0; for (let i = a; i <= Math.min(b, hit + 8); i++) { l += sL[i]; r += sR[i]; }
    const L = hand(fr[hit], 0), R = hand(fr[hit], 1), up = Math.max(L[1], R[1]);
    if (up < (o.low ?? -0.68) || up > (o.high ?? 0.7)) continue;
    if (Math.abs(fr[hit][M.twist] - fr[a][M.twist]) > 0.6) continue;
    if (Math.min(L[2], R[2]) < -0.35) continue;
    if (Math.abs(fr[hit][M.turn]) > 0.9 || Math.abs(fr[hit][M.bend]) > 0.7) continue;
    const sig = [...L, ...R];
    // Prefer variety of shape.
    if (out.some(q => Math.hypot(...q.sig.map((x, i) => x - sig[i])) < 0.25)) continue;
    out.push({ p, a, b, hit, e: e[p], hand: l > r * 2.2 ? 1 : r > l * 2.2 ? -1 : 0, up, sig });
  }
  return out;
}

// Shape a phrase for cartoon appeal: a quicker stroke, a held accent, wider arcs carried up where cameras see them.
function shape(fr, hit, o) {
  const dur = (fr.length - 1) / 30;
  const k = o.big ?? 1.15, lift = o.lift ?? 0.05, floor = o.floor ?? -0.42;
  for (let s = 0; s < 2; s++) {
    const a = MA0 + s * MAN, sg = s ? -1 : 1;
    const col = i => fr.map(v => v[a + i] * (i ? 1 : sg));
    const X0 = col(0), Y0 = col(1), Z0 = col(2), mean = c => c.reduce((p, q) => p + q, 0) / c.length;
    const mx = mean(X0), my = mean(Y0), mz = mean(Z0);
    const span = Math.hypot(...[X0, Y0, Z0].map(c => Math.max(...c) - Math.min(...c)));
    const act = clamp((span - 0.12) / 0.25) ;
    // Small strokes grow more than large ones.
    const g = clamp((o.span ?? 0.75) / Math.max(0.15, span), 1, 2.2) * (0.6 + k * 0.4);
    const top = Math.max(...Y0.slice(Math.max(0, hit - 6), hit + 10));
    const raise = Math.max(0, floor - top) * act + lift * act, push = Math.max(0, 0.42 - mz) * act * 0.8 + (o.fwd || 0) * act;
    fr.forEach((v, i) => {
      let x = mx + (X0[i] - mx) * g, y = my + (Y0[i] - my) * g + raise, z = mz + (Z0[i] - mz) * g + push;
      x += ((o.out || 0) + 0.08) * act;
      // Keep the face clear: hands in front of it move aside.
      const fx = x + 0.35, near = clamp(1 - Math.hypot(fx, (y - 0.3) * 1.2) / 0.55) * clamp((z - 0.1) / 0.2);
      x += near * 0.35; y -= near * 0.1;
      v[a] = sg * x; v[a + 1] = Math.min(y, 0.85); v[a + 2] = z;
      if (o.grip !== undefined) { v[a + MA.curl] = o.grip; v[a + MA.idx] = o.idx ?? o.grip; }
      else { v[a + MA.curl] = clamp(v[a + MA.curl] * 0.8, 0.1, 0.9); v[a + MA.idx] = clamp(v[a + MA.idx] * 0.8, 0.05, 0.9); }
    });
  }
  // Time warp: speed up the approach and linger just after the accent.
  const pre = o.snap ?? 1.25, post = o.hold ?? 0.8, rate = o.rate ?? 1;
  const map = []; let t = 0; const fps = 20, H = hit / 30;
  while (t < dur) { map.push(t); const sp = t < H ? pre : t < H + 0.35 ? post : 1; t += (sp * rate) / fps; }
  map.push(dur);
  const out = map.map(t => X.sampleF(fr, t * 30));
  const hi = map.findIndex(t => t >= H);
  return { fr: out, fps, hit: Math.max(1, hi) / fps };
}

// `count` gesture phrases from a list of takes, spread across them.
export function talk(name, srcs, count, o = {}) {
  const res = {}; let plan = null;
  const getPlan = () => (plan ||= (async () => {
    const per = [];
    for (const s of srcs) { const [src, so] = Array.isArray(s) ? s : [s, {}]; const fr = await whole(src); per.push(phrases(fr, { ...o, ...so }).map(q => ({ ...q, src, fr, o: { ...o, ...so } }))); }
    const pick = []; for (let i = 0; pick.length < count && per.some(l => l[i]); i++) for (const l of per) if (l[i] && pick.length < count) pick.push(l[i]);
    return pick;
  })());
  for (let i = 0; i < count; i++) {
    const r = custom(srcs.map(s => (Array.isArray(s) ? s[0] : s)), ['talk', count, i, o], async () => {
      const q = (await getPlan())[i]; if (!q) throw new Error(`only ${(await getPlan()).length} phrases for ${name}`);
      let fr = q.fr.slice(q.a, q.b + 1).map(v => v.slice());
      const base = fr[0].slice();
      for (const v of fr) for (const c of [M.hx, M.hy, M.hz]) v[c] = clamp((v[c] - base[c]) * (q.o.weight ?? 1.6), -0.12, 0.12);
      // Remove the performer's habitual offsets but keep part of the attitude.
      for (const [c, keep] of [[M.twist, 0.3], [M.lean, 0.5], [M.turn, 0.2], [M.nod, 0.4], [M.tilt, 0.6], [M.bend, 0.6], [M.hipTwist, 0.3], [M.hipTilt, 0.5], [M.hipPitch, 0.3]]) {
        const m = meanCol(fr, c); for (const v of fr) v[c] = clamp(m * keep + (v[c] - m) * (q.o.body ?? 1.6), -0.5, 0.5);
      }
      const s = shape(fr, q.hit - q.a, q.o);
      return P.finish(s.fr, s.fps, { hit: +s.hit.toFixed(2), e: +q.e.toFixed(2), hand: q.hand, up: +q.up.toFixed(2), upper: 1, src: q.src }, q.o.shape || {});
    });
    res[`${name}${i + 1}`] = r;
  }
  return res;
}

// Upper-body loop for listening or seated life.
export const Up = (src, from, to, o = {}) => custom([src], ['Up', from, to, o], async () => {
  const all = await whole(src); let fr = all.slice(Math.round(from * 30), Math.round(to * 30)).map(v => v.slice());
  fr = X.fadeLoop(fr, 24); const dur = fr.length / 30, fps = o.fps || 12;
  fr = X.resample(fr, Math.round(dur * fps), true);
  return P.finish(fr, fr.length / dur, { loop: 1, upper: 1 }, { center: 1, level: 0.6, square: 0.6, upright: 0.5, ...o });
});
// One upper-body reaction.
export const React = (src, from, to, o = {}) => custom([src], ['React', from, to, o], async () => {
  const all = await whole(src); let fr = all.slice(Math.round(from * 30), Math.round(to * 30) + 1).map(v => v.slice());
  const base = fr[0].slice();
  for (const v of fr) for (const c of [M.hx, M.hy, M.hz, M.bend, M.twist, M.lean, M.nod, M.turn, M.tilt, M.hipPitch, M.hipTwist, M.hipTilt, M.shL, M.shR, M.fwdL, M.fwdR]) v[c] = clamp((v[c] - base[c]) * (o.gain ?? 2), -0.6, 0.6);
  const dur = (fr.length - 1) / 30; fr = X.resample(fr, Math.round(dur * 15) + 1);
  return P.finish(fr, (fr.length - 1) / dur, { upper: 1 }, o);
});
