// Mip chains that keep alpha-test coverage constant, so foliage does not thin out with distance.

function coverage(a, n, cut, k) { let c = 0; for (let i = 0; i < n; i++) if (a[i * 4 + 3] * k >= cut) c++; return c / n; }

// data: RGBA8, straight alpha. Returns [{ data, width, height }].
export function coverageMips(data, w, h, cut = 0.5) {
  const levels = [{ data: Uint8Array.from(data), width: w, height: h }];
  const C = cut * 255, target = coverage(data, w * h, C, 1);
  // work on unscaled alpha so errors do not accumulate
  let src = Float32Array.from(data), sw = w, sh = h;
  while (sw > 1 || sh > 1) {
    const nw = Math.max(1, sw >> 1), nh = Math.max(1, sh >> 1), dst = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0, r0 = 0, g0 = 0, b0 = 0;
      for (let j = 0; j < 4; j++) {
        const k = ((Math.min(sh - 1, y * 2 + (j >> 1))) * sw + Math.min(sw - 1, x * 2 + (j & 1))) * 4, al = src[k + 3];
        r += src[k] * al; g += src[k + 1] * al; b += src[k + 2] * al; a += al; r0 += src[k]; g0 += src[k + 1]; b0 += src[k + 2];
      }
      const o = (y * nw + x) * 4;
      if (a > 0) { dst[o] = r / a; dst[o + 1] = g / a; dst[o + 2] = b / a; } else { dst[o] = r0 / 4; dst[o + 1] = g0 / 4; dst[o + 2] = b0 / 4; }
      dst[o + 3] = a / 4;
    }
    let lo = 0.5, hi = 6;
    const n = nw * nh;
    if (target > 0 && n >= 16) for (let it = 0; it < 10; it++) { const m = (lo + hi) / 2; if (coverage(dst, n, C, m) < target) lo = m; else hi = m; }
    else lo = hi = 1;
    const k = (lo + hi) / 2, out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { out[i * 4] = dst[i * 4]; out[i * 4 + 1] = dst[i * 4 + 1]; out[i * 4 + 2] = dst[i * 4 + 2]; out[i * 4 + 3] = Math.min(255, dst[i * 4 + 3] * k); }
    levels.push({ data: out, width: nw, height: nh, raw: dst });
    src = dst; sw = nw; sh = nh;
  }
  // push colour down into transparent texels
  for (let l = levels.length - 2; l >= 0; l--) {
    const L = levels[l], U = levels[l + 1], raw = L.raw;
    for (let y = 0; y < L.height; y++) for (let x = 0; x < L.width; x++) {
      const o = (y * L.width + x) * 4, a = raw ? raw[o + 3] : L.data[o + 3];
      if (a > 8) continue;
      const u = (Math.min(U.height - 1, y >> 1) * U.width + Math.min(U.width - 1, x >> 1)) * 4;
      L.data[o] = U.data[u]; L.data[o + 1] = U.data[u + 1]; L.data[o + 2] = U.data[u + 2];
    }
  }
  for (const L of levels) delete L.raw;
  return levels;
}
