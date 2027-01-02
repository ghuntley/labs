// Screen-space light transport built on the Frame's G-buffer: subsurface diffusion for skin and
// near-field global illumination with visibility bitmasks.
import * as THREE from '../three.gpu.js';
import { If, Loop, float, int, uint, vec2, vec3, vec4, mix, max, min, dot, abs, exp, sqrt, cos, sin, fract, smoothstep, select, texture, countOneBits } from '../tsl.js';
import { slot } from './gfx.js';
import { ign } from './tsl-kit.js';
import { TUNE } from './tuning.js';

const C = n => n.toConst();

// Burley normalised diffusion: share of energy inside radius r for shape d.
export const burleyCDF = (r, d) => 1 - 0.25 * Math.exp(-r / d) - 0.75 * Math.exp(-r / (3 * d));
function invert(u) { let lo = 0, hi = 40; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (burleyCDF(m, 1) < u) lo = m; else hi = m; } return (lo + hi) / 2; }
export const burleyRadius = (u, d) => invert(u) * d;
const pdf = (r, d) => (Math.exp(-r / d) + Math.exp(-r / (3 * d))) / d;   // radial density, shared constants cancel

// Sample radii (in units of the widest d) and per-channel weights.
export function diffusionKernel(n, mfp = TUNE.skinMfpMm) {
  const dmax = Math.max(...mfp), out = [], cut = 0.97;
  for (let i = 0; i < n; i++) {
    const r = invert(((i + 0.5) / n) * cut) * dmax, p = pdf(r, dmax);
    out.push({ r: r / dmax, w: mfp.map(d => pdf(r, d) / p) });
  }
  const sum = [0, 1, 2].map(c => out.reduce((s, k) => s + k.w[c], 0));
  for (const k of out) k.w = k.w.map((w, c) => w / sum[c]);
  return out;
}

// Depth-aware upsample of the gathered light.
export function upsampleGI(fr, st, z) {
  const px = vec2(1 / fr.giW, 1 / fr.giH), q = C(st.div(px).sub(0.5)), f = C(fract(q)), base = C(q.floor().add(0.5).mul(px)), acc = vec4(0).toVar(), ws = float(0).toVar();
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const p = C(base.add(px.mul(vec2(x, y)))), s = C(fr.tGI.sample(p).level(0));
    const w = C((x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.02).div(abs(fr.zAt(p).sub(z)).div(z).mul(20).add(0.02)));
    acc.addAssign(s.mul(w)); ws.addAssign(w);
  }
  return acc.div(ws);
}

// ---------- subsurface diffusion ----------
export function buildSSS(fr) {
  const n = fr.F.sss | 0, u = fr.u, K = diffusionKernel(n), dmax = Math.max(...TUNE.skinMfpMm) / 1000 * TUNE.sssRadius;
  fr.sssRT = fr.T(fr.w, fr.h, { name: 'sss', filter: THREE.NearestFilter });
  fr.pSSS = fr.P('sss', st => {
    const res = vec4(0).toVar(), D = C(fr.tAlb.sample(st).level(0));
    If(D.w.greaterThan(0.004), () => {
      const z = C(fr.zAt(st)), E0 = C(fr.tS.sample(st).level(0).rgb);
      const R = C(D.w.mul(2 * dmax));   // metres per kernel unit
      const pxPerM = C(u.nf.w.mul(0.5).mul(u.size.y).div(z)), ext = C(R.mul(pxPerM).mul(8));
      const scale = C(min(float(1), float(TUNE.sssMaxPx).div(max(ext, 1e-3))));
      const out = vec3(E0).toVar();
      If(ext.greaterThan(1.5), () => {
        const ang = C(fr.noise().mul(6.2832)), toUv = C(R.mul(scale).mul(pxPerM).mul(u.size.zw));
        const acc = vec3(0).toVar();
        K.forEach((k, i) => {
          const a = ang.add(i * 2.39996), q = C(st.add(vec2(cos(a), sin(a)).mul(k.r).mul(toUv)));
          const Dq = fr.tAlb.sample(q).level(0).w, dz = abs(fr.zAt(q).sub(z));
          // samples off the surface or across a depth gap fall back to the centre
          const ok = C(smoothstep(R.mul(6), R.mul(14), dz).oneMinus().mul(select(Dq.greaterThan(0.004), float(1), float(0))));
          acc.addAssign(mix(E0, fr.tS.sample(q).level(0).rgb, ok).mul(vec3(...k.w)));
        });
        out.assign(acc);
      });
      res.assign(vec4(out, 1));
    });
    return res;
  });
  fr.tSSS = texture(fr.sssRT.texture);
}

// ---------- global illumination ----------
// After Therrien, Levesque, Gilet: "Screen Space Indirect Lighting with Visibility Bitmask" (2023).
// Output rgb = irradiance / pi gathered from visible surfaces, a = visibility.
export function buildGI(fr) {
  const [slices, steps] = Array.isArray(fr.F.ssgi) ? fr.F.ssgi : [2, 6], u = fr.u, sc = 0.5;
  fr.giW = Math.max(1, Math.round(fr.w * sc)); fr.giH = Math.max(1, Math.round(fr.h * sc));
  fr.giRT = fr.T(fr.giW, fr.giH, { name: 'gi' }); fr.giHist = [fr.T(fr.giW, fr.giH, { name: 'gi0' }), fr.T(fr.giW, fr.giH, { name: 'gi1' })];
  fr.giOut = fr.T(fr.giW, fr.giH, { name: 'giOut' }); fr.giIdx = 0;
  const px = vec2(1 / fr.giW, 1 / fr.giH);
  fr.pGI = fr.P('gi', st => {
    const z = C(fr.zAt(st)), res = vec4(0, 0, 0, 1).toVar();
    If(z.lessThan(80), () => {
      const P = C(fr.viewPos(st, z)), N = C(fr.nView(st)), V = C(P.negate().normalize());
      const n0 = C(fr.noise()), n1 = C(ign(st.mul(vec2(fr.giW, fr.giH)).yx.add(23).add(u.frame.mul(7.31))));
      // radius follows the framing, from a face to a room
      const R0 = C(z.mul(0.6).clamp(0.25, TUNE.giRadiusM)), r0 = C(R0.mul(u.nf.w).mul(0.5).div(z)), rpx = C(min(r0, 0.3)), R = C(R0.mul(rpx.div(max(r0, 1e-6))));
      const thick = C(R.mul(TUNE.giThicknessM / TUNE.giRadiusM * 1.5));
      const acc = vec3(0).toVar(), vis = float(0).toVar();
      const lim = C(float(6).div(max(u.exposure, 1e-3)));
      for (let s = 0; s < slices; s++) {
        const phi = n0.add(s).div(slices).mul(Math.PI), dir = C(vec2(cos(phi), sin(phi)));
        const d3 = vec3(dir.x, dir.y.negate(), 0), ortho = C(d3.sub(V.mul(dot(d3, V)))), axis = C(nrm(ortho.cross(V)));
        const pn = C(N.sub(axis.mul(dot(N, axis)))), pl = C(max(pn.length(), 1e-4));
        const nA = C(dot(ortho, pn).sign().mul(dot(pn, V).div(pl).saturate().acos()));
        const mask = uint(0).toVar();
        for (const side of [-1, 1]) {
          Loop({ start: int(0), end: int(steps), name: 'gi' }, ({ gi }) => {
            const t = C(n1.add(float(gi)).div(steps)), off = dir.mul(t.mul(t).mul(rpx).add(px.y.mul(1.5)).mul(side)).mul(vec2(u.size.y.div(u.size.x), 1));
            const q = C(st.add(off));
            If(q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)), () => {
              const zq = C(fr.zAt(q)), Q = C(fr.viewPos(q, zq)), dF = C(Q.sub(P)), dB = C(dF.add(Q.normalize().mul(thick)));
              const ang = d => acosFast(dot(nrm(d), V)).mul(side);
              const a0 = C(ang(dF).sub(nA).div(Math.PI).add(0.5).saturate()), a1 = C(ang(dB).sub(nA).div(Math.PI).add(0.5).saturate());
              const lo = C(min(a0, a1)), hi = C(max(a0, a1));
              const start = C(uint(lo.mul(32))), cnt = C(uint(hi.sub(lo).mul(32).ceil()));
              const bits = C(select(cnt.greaterThanEqual(uint(32)), uint(0xffffffff), uint(1).shiftLeft(min(cnt, uint(31))).sub(uint(1))).shiftLeft(min(start, uint(31))));
              const fresh = C(float(countOneBits(bits.bitAnd(mask.bitNot()))).div(32));
              mask.assign(mask.bitOr(bits));
              If(fresh.greaterThan(0), () => {
                const L = C(nrm(dF)), c = C(fr.tC.sample(q).level(0).rgb);
                const facing = dot(fr.nView(q), L).negate().mul(4).add(0.5).saturate();
                const fall = smoothstep(R, R.mul(2), dF.length()).oneMinus();
                acc.addAssign(min(c, vec3(lim)).mul(fresh.mul(facing).mul(fall).mul(dot(N, L).saturate().mul(1.57))));
              });
            });
          });
        }
        vis.addAssign(float(countOneBits(mask)).div(32).oneMinus());
      }
      res.assign(vec4(acc.div(slices), vis.div(slices)));
    });
    return res;
  });
  const raw = texture(fr.giRT.texture);
  fr.giPrev = slot(fr.giHist[1].texture);
  // temporal accumulation with reprojection
  fr.pGIT = fr.P('gi temporal', st => {
    const c = C(raw.sample(st).level(0)), out = vec4(c).toVar();
    if (fr.F.aa === 'taa') {
      const m1 = vec4(c).toVar(), m2 = vec4(c.mul(c)).toVar();
      for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const s = C(raw.sample(st.add(px.mul(vec2(x, y)))).level(0)); m1.addAssign(s); m2.addAssign(s.mul(s)); }
      const mean = C(m1.div(5)), sd = C(sqrt(max(m2.div(5).sub(mean.mul(mean)), vec4(0))));
      const vel = fr.tV.sample(st).level(0).xy.mul(vec2(0.5, -0.5)), h = C(st.sub(vel));
      If(u.reset.lessThan(0.5).and(h.x.greaterThan(0)).and(h.x.lessThan(1)).and(h.y.greaterThan(0)).and(h.y.lessThan(1)), () => {
        const ext = sd.mul(u.still.mul(4).add(2)).add(vec4(vec3(0.01), 0.05)), hist = fr.giPrev.sample(h).level(0).clamp(mean.sub(ext), mean.add(ext));
        out.assign(mix(hist, c, max(float(TUNE.giTemporal), u.taaK.mul(select(u.still.greaterThan(0.5), float(1), float(0))))));
      });
    }
    return out;
  });
  fr.giCur = slot(fr.giHist[0].texture);
  fr.pGIB = fr.P('gi blur', st => {
    const z = C(fr.zAt(st)), N = C(fr.nView(st)), acc = vec4(0).toVar(), ws = float(1e-5).toVar();
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      if ((x + y) & 1) continue;
      const q = C(st.add(px.mul(vec2(x * 1.5, y * 1.5))));
      const w = C(exp(abs(fr.zAt(q).sub(z)).div(z.mul(0.02).add(0.005)).negate()).mul(max(dot(N, fr.nView(q)), 0).pow(8)).mul(1 / (1 + 0.3 * (x * x + y * y))).add(x || y ? 0 : 1e-3));
      acc.addAssign(fr.giCur.sample(q).level(0).mul(w)); ws.addAssign(w);
    }
    return acc.div(ws);
  });
  fr.tGI = texture(fr.giOut.texture);
}
function nrm(v) { return v.mul(max(dot(v, v), 1e-12).inverseSqrt()); }
const acosFast = x => { const a = C(abs(x).min(1)), r = C(a.mul(-0.156583).add(1.570796).mul(sqrt(a.oneMinus()))); return select(x.greaterThanEqual(0), r, r.negate().add(Math.PI)); };

export function renderGI(fr, r) {
  fr.pGI.render(r, fr.giRT);
  const a = fr.giHist[fr.giIdx], b = fr.giHist[1 - fr.giIdx];
  fr.giPrev.value = b.texture; fr.pGIT.render(r, a); fr.giCur.value = a.texture; fr.giIdx = 1 - fr.giIdx;
  fr.pGIB.render(r, fr.giOut);
}
