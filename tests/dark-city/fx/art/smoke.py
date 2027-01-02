"""Builds smoke.webp, four simulated flipbooks of 16 frames each, lit from five sides.
   VFX_WORK=/tmp/vfx python3 smoke.py
Layout: 8 x 8 tiles in the upper half (light from +x, +y, front) and the same in the lower half (-x, -y, alpha).
  0..15  a burst of dense billows          16..31  a rolling, heavier mass
  32..47 thin curling smoke                48..63  torn drifting wisps
"""
import os, sys
import numpy as np, cv2
from scipy import ndimage
from vfx import *

N, RES, COLS = 16, 160, 8
yy, xx = np.mgrid[0:RES, 0:RES] / (RES - 1) * 2 - 1
MASK = sstep(1.0, 0.82, np.sqrt(xx ** 2 + yy ** 2) * 0.85 + 0.15 * np.maximum(abs(xx), abs(yy)))


def track(A, follow=1.0, grow=1.0, fill=0.8):
    """A framing per frame that follows the body and takes out `grow` of its expansion."""
    C, R = [], []
    for a in A:
        ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]; t = a.sum() + 1e-6
        cx, cy = (xs * a).sum() / t, (ys * a).sum() / t
        C.append((cx, cy)); R.append(np.sqrt((((xs - cx) ** 2 + (ys - cy) ** 2) * a).sum() / t))
    C = ndimage.gaussian_filter1d(np.array(C), 2, axis=0, mode='nearest'); R = ndimage.gaussian_filter1d(np.array(R), 2, mode='nearest')
    C = C.mean(0) + (C - C.mean(0)) * follow
    R = R.max() + (R - R.max()) * grow
    return [(c[0], c[1], r * 2.1 / fill * 0.95) for c, r in zip(C, R)]


def depth(a): return -np.log(1 - np.minimum(a, 0.97))


def through(od, dx, dy, k=1.0):
    """Light arriving from direction (dx, dy) in image space through the thickness field."""
    acc = np.zeros_like(od); s = 1.5; H, W = od.shape
    for i in range(12):
        M = np.float32([[1, 0, -dx * s], [0, 1, -dy * s]])
        acc += cv2.warpAffine(od, M, (W, H), flags=cv2.INTER_LINEAR) * (s * 0.3)
        s *= 1.3
    acc *= k * 0.06 * 192 / RES
    return 0.55 * np.exp(-acc) + 0.45 * np.exp(-acc * 0.25)


def relight(a, l, src, k=1.0, keep=0.8):
    """Five light maps from one lit render. The broad shading of the source light is taken out
    and its fine relief kept, turned over for the opposite side."""
    od = depth(a); odb = blur(od, 1.5)
    w = (a > 0.08).astype(np.float32) * a
    v = l[a > 0.3] if (a > 0.3).sum() > 50 else l[a > 0.05]
    lo, hi = np.percentile(v, [3, 97]) if v.size > 10 else (0, 1)
    L = np.clip((l - lo) / (hi - lo + 1e-6), 0, 1.2)
    sig = RES / 14
    broad = blur(L * w, sig) / (blur(w, sig) + 1e-3)
    fine = (L - broad) * sstep(0.02, 0.3, a)
    # a height field from thickness, for the lie of each lobe
    hgt = blur(od, RES / 60) + blur(od, RES / 20)
    gy, gx = np.gradient(hgt); g = RES / 12
    out = []
    for dx, dy in ((1, 0), (-1, 0), (0, -1), (0, 1)):
        t = through(odb, dx, dy, k)
        slope = np.clip(-(gx * dx + gy * dy) * g, -1, 1)
        agree = dx * src[0] + dy * src[1]
        det = fine * (0.35 + 0.65 * agree) * keep
        out.append(np.clip(0.15 + 0.7 * t + 0.25 * slope + det, 0, 1.2))
    cav = np.clip(0.75 + (hgt - blur(hgt, RES / 16)) * 0.5 + fine * 0.5 * keep, 0, 1)
    out.append(cav)
    return np.dstack(out).astype(np.float32)


def source_dir(frames):
    """Which way the light of a sequence came from."""
    s = np.zeros(2)
    for a, l in frames[::4]:
        od = blur(depth(a), 6); gy, gx = np.gradient(od); m = a > 0.3
        if m.sum() < 50: continue
        L = l[m] - l[m].mean()
        s += [-(gx[m] * L).sum(), -(gy[m] * L).sum()]
    return s / (np.linalg.norm(s) + 1e-9)


def from_exr(name, idx, follow=1.0, grow=0.8, fill=0.8, gain=1.0, k=1.0, keep=0.8, even=0.5, chan=1):
    raw = []
    for i in idx:
        c, a = unbg(exr(name, i)); raw.append((c[..., chan], a))
    T = track([a for _, a in raw], follow, grow, fill)
    fr = []
    for (c, a), (cx, cy, r) in zip(raw, T):
        o = crop(np.dstack([c, a]), cx, cy, r, r, RES, RES)
        fr.append((o[..., 1], o[..., 0] / np.maximum(o[..., 1], 0.04)))
    src = source_dir(fr); print(name, 'light from', src.round(2))
    mass = np.array([a.mean() for a, _ in fr]); ref = np.median(mass)
    out = []
    for (a, l), m in zip(fr, mass):
        g = gain * (ref / max(m, 1e-3)) ** even
        L = relight(a, l, src, k, keep)
        a2 = (1 - (1 - np.minimum(a, 0.995)) ** g) * MASK
        out.append((L, a2))
    return out


def span(a, b, curve=1.0): return [int(round(a + (b - a) * (i / (N - 1)) ** curve)) for i in range(N)]


def main():
    seqs = [
        from_exr('Explosion01-light-nofire', span(14, 82, 1.1), grow=0.85, gain=1.1),
        from_exr('Explosion02', span(50, 95), grow=0.85, gain=1.0, chan=2),
        from_exr('WispySmoke03', span(40, 100), grow=0.6, gain=1.5, k=0.7, keep=1.0),
        from_exr('WispySmoke01', span(90, 150), grow=0.6, gain=1.7, k=0.6, keep=1.0),
    ]
    A, B, P = [], [], []
    for s in seqs:
        # one exposure for the whole sequence
        allv = np.concatenate([L[a > 0.3][:, :4].ravel() for L, a in s])
        lo, hi = np.percentile(allv, [2, 98])
        for L, a in s:
            L = L.copy(); L[..., :4] = np.clip((L[..., :4] - lo) / (hi - lo), 0, 1) * 0.92 + 0.06
            L = bleed(L, a)
            A.append(L[..., [0, 2, 4]]); B.append(np.dstack([L[..., 1], L[..., 3], a]))
            P.append(np.clip((L[..., 2] * 0.7 + L[..., 0] * 0.4) * a + 0.12 * (1 - a), 0, 1))
    save('smoke', np.concatenate([atlas(A, COLS), atlas(B, COLS)], 0), 86)
    if os.environ.get('PREVIEW'):
        from PIL import Image
        Image.fromarray((atlas(P, COLS) * 255).astype(np.uint8)).save(os.path.join(WORK, 'smoke.jpg'))


main()
