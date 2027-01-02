"""The shared strand atlas every hairstyle and beard samples.
Channels: R coverage, G depth within the lock, B flow deviation across the card. Kept in RGB so that it compresses well;
the shader derives strand ids from position across the card.
Strands run from the top of each tile (root) to the bottom (tip).   python -m attire.strands"""
import numpy as np, cv2
from numba import njit
from scipy import ndimage
from .geo import *

N = 2048
# name: (x, y, w, h) in 1/16 of the atlas
TILES = {
    'dense': (0, 0, 2, 8), 'lock': (2, 0, 2, 8), 'lock2': (4, 0, 2, 8), 'wisp': (6, 0, 2, 8),
    'wave': (8, 0, 2, 8), 'wave2': (10, 0, 2, 8), 'curl': (12, 0, 2, 8), 'solid': (14, 0, 2, 8),
    'short': (0, 8, 2, 4), 'short2': (2, 8, 2, 4), 'shortw': (4, 8, 2, 4), 'shortd': (6, 8, 2, 4),
    'coil': (8, 8, 2, 4), 'coil2': (10, 8, 2, 4), 'fly': (12, 8, 2, 4), 'edge': (14, 8, 2, 4),
    'beard': (0, 12, 2, 4), 'beard2': (2, 12, 2, 4), 'stubble': (4, 12, 2, 4), 'cap': (6, 12, 4, 4),
    'braid': (10, 12, 2, 4), 'loc': (12, 12, 2, 4), 'fuzz': (14, 12, 2, 4),
}
TILE_IDS = list(TILES)


def tile_rect(name, pad=6):
    """(u0, v0, u1, v1) in glTF convention."""
    x, y, w, h = [v * N // 16 for v in TILES[name]]
    return [(x + pad) / N, (y + pad) / N, (x + w - pad) / N, (y + h - pad) / N]


@njit(cache=True)
def _splat(paths, wid, dep, rid, alpha, fade0, fade1, img, acc):
    H, W = acc.shape; K = paths.shape[1]
    for s in range(paths.shape[0]):
        for i in range(K - 1):
            x0, y0, x1, y1 = paths[s, i, 0], paths[s, i, 1], paths[s, i + 1, 0], paths[s, i + 1, 1]
            dx, dy = x1 - x0, y1 - y0; seg = np.sqrt(dx * dx + dy * dy) + 1e-9
            fl = 0.5 + 0.5 * max(-1.0, min(1.0, dx / seg * 1.5))
            steps = int(seg / 0.6) + 1
            for k in range(steps):
                f = k / steps; x = x0 + dx * f; y = y0 + dy * f; t = (i + f) / (K - 1)
                ww = wid[s] * (1.0 - 0.6 * t * t)
                a = alpha[s]
                if fade0 > 0 and t < fade0: a *= t / fade0
                if t > fade1: a *= max(0.0, (1 - t) / (1 - fade1)) * 0.8 + 0.2 * (1 - t) / (1 - fade1)
                R = int(ww + 1.5)
                for yy in range(max(int(y) - R, 0), min(int(y) + R + 1, H)):
                    for xx in range(max(int(x) - R, 0), min(int(x) + R + 1, W)):
                        d = np.sqrt((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2)
                        c = min(1.0, ww + 0.5 - d)
                        if c <= 0: continue
                        c *= a * 0.6
                        prev = acc[yy, xx]; m = c if prev > 0.05 else 1.0
                        img[yy, xx, 0] += (dep[s] - img[yy, xx, 0]) * m
                        img[yy, xx, 1] += (rid[s] - img[yy, xx, 1]) * m
                        img[yy, xx, 2] += (fl - img[yy, xx, 2]) * m
                        acc[yy, xx] = prev + (1 - prev) * c


def lock(w, h, rng, count, clumps=6, clump=0.5, drift=0.01, wave=0.0, freq=2.0, length=(0.75, 1.0), edge=0.1, width=0.9, alpha=0.9, margin=0.06,
         root=0.08, fade0=0.12, fade1=0.8, curl=0.0, scatter=False, slen=(0.1, 0.2), spread_ang=0.0, core=0.0, S=2, K=48):
    W, H = w * S, h * S; t = np.linspace(0, 1, K)[None]
    cx = np.sort(rng.uniform(margin + 0.08, 1 - margin - 0.08, clumps)); cph = rng.uniform(0, 6.28, clumps); cend = rng.uniform(*length, clumps); cdep = rng.random(clumps)
    x0 = rng.uniform(margin, 1 - margin, count)
    ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, 0.5 / clumps, (count, clumps)), 1)
    off = np.abs(x0 - 0.5) / 0.5
    if scatter:
        y0 = rng.uniform(0.0, 1 - slen[1], count); y1 = y0 + rng.uniform(*slen, count)
        x0 = np.clip(rng.normal(0.5, 0.2, count), 0.05, 0.95)
    else:
        y0 = rng.random(count) ** 2 * root
        y1 = np.clip(lerp(rng.uniform(*length, count), cend[ci], 0.5) - edge * off ** 3, 0.3, 0.995)
    y = y0[:, None] + (y1 - y0)[:, None] * t
    pull = np.clip(clump * ss(0.15, 1.0, t) * rng.uniform(0.6, 1.3, (count, 1)), 0, 0.95)
    x = lerp(x0[:, None], cx[ci][:, None], pull)
    ph = cph[ci][:, None] + rng.normal(0, 0.25, (count, 1))
    x = x + wave * np.sin(y * 6.283 * freq + ph) * (0.3 + 0.7 * t)
    x = x + drift * np.sin(y * 6.283 * rng.uniform(0.8, 2.5, (count, 1)) + rng.uniform(0, 6.28, (count, 1))) * (0.4 + t)
    x = x + rng.normal(0, drift, (count, 1)) * t
    if spread_ang: x = x + rng.normal(0, spread_ang, (count, 1)) * (y - y0[:, None]) * h / w
    if curl:
        cp = ph + rng.normal(0, 0.6, (count, 1)); cr = curl * rng.uniform(0.7, 1.3, (count, 1))
        x = x + cr * np.cos(y * 6.283 * freq + cp); y = y + cr * (w / h) * np.sin(y * 6.283 * freq + cp)
    x = np.clip(x, 0.02, 0.98); y = np.clip(y, 0.0, 1.0)
    dep = np.clip(cdep[ci] * 0.45 + rng.random(count) * 0.55, 0, 1); o = np.argsort(dep)
    P = np.stack([x * W, 6 * S + y * (H - 12 * S)], -1)
    img = np.zeros((H, W, 3)); img[..., 0] = 0.3; img[..., 1:] = 0.5; acc = np.zeros((H, W))
    if core:
        yy, xx = np.mgrid[0:H, 0:W].astype(float); yy /= H; xx /= W
        st = ndimage.gaussian_filter(rng.standard_normal(W), 3); st /= st.std()
        c = ss(0.5, 0.5 - 0.25, np.abs(xx - 0.5) + 0.5 - core * 0.5) * ss(0.0, 0.12, yy) * ss(0.85, 0.6, yy + 0.06 * st[None])
        acc[:] = c; img[..., 0] = 0.15 + 0.1 * np.clip(st[None], -1, 1); img[..., 1] = np.clip(0.5 + 0.25 * st[None], 0, 1)
    _splat(P[o], (width * S * rng.uniform(0.7, 1.3, count))[o], dep[o], rng.random(count), alpha * rng.uniform(0.7, 1.0, count), fade0, fade1, img, acc)
    out = np.dstack([img, acc]).astype(np.float32)
    out = cv2.resize(out, (w, h), interpolation=cv2.INTER_AREA).astype(float)
    known = out[..., 3] > 0.15
    if known.any(): out[..., :3] = dilate(out[..., :3], known)
    return out


def braid(w, h, rng):
    yy, xx = np.mgrid[0:h, 0:w].astype(float); yy /= h; xx /= w; u = xx * 2 - 1
    k = 6; ph = yy * k * 2 * np.pi
    # three interleaved plaits
    best = np.full((h, w), -9.0); tone = np.zeros((h, w)); fl = np.zeros((h, w))
    for i in range(3):
        p = ph + i * 2.094; c = 0.5 * np.sin(p); z = np.cos(2 * p)
        d = (u - c) / 0.42; inside = np.abs(d) < 1
        zz = z + np.sqrt(np.clip(1 - d * d, 0, 1))
        m = inside & (zz > best); best[m] = zz[m]; tone[m] = np.sqrt(np.clip(1 - d * d, 0, 1))[m]; fl[m] = (np.cos(p) * 0.5)[m]
    st = ndimage.gaussian_filter(rng.standard_normal((h, w)), (6, 1)); st /= st.std()
    a = (best > -9).astype(float)
    return np.dstack([np.clip(tone * 0.8 + 0.1 * st, 0, 1), np.clip(0.5 + 0.2 * st, 0, 1), 0.5 + fl * 0.6, ndimage.gaussian_filter(a, 1)])


def cap(w, h, rng):
    """Seamless field of short overlapping strands for the underlayer."""
    S = 2; W, Hh = w * S, h * S; n = 5000; K = 8
    x0 = rng.uniform(0, W, n); y0 = rng.uniform(0, Hh, n); L = rng.uniform(0.12, 0.3, n) * Hh; ang = rng.normal(0, 0.12, n)
    t = np.linspace(0, 1, K)[None]
    x = x0[:, None] + np.sin(ang)[:, None] * L[:, None] * t + 3 * S * np.sin(t * 3 + x0[:, None]); y = y0[:, None] + L[:, None] * t
    dep = rng.random(n); o = np.argsort(dep); P = np.stack([x, y], -1)[o]
    P = np.concatenate([P + [dx, dy] for dx in (-W, 0, W) for dy in (-Hh, 0)]); keep = (P[..., 0].max(1) > 0) & (P[..., 0].min(1) < W) & (P[..., 1].max(1) > 0) & (P[..., 1].min(1) < Hh)
    d = np.tile(dep[o], 6); order = np.argsort(d, kind='stable'); order = order[keep[order]]
    img = np.zeros((Hh, W, 3)); img[..., 0] = 0.2; img[..., 1:] = 0.5; acc = np.zeros((Hh, W))
    m = len(order); _splat(P[order], np.full(m, 1.1 * S), d[order], np.zeros(m), np.full(m, 0.9), 0.2, 0.7, img, acc)
    out = cv2.resize(img.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA).astype(float)
    band = fbm2(w, 6, 3, 5); out[..., 0] = np.clip(0.5 + (out[..., 0] - out[..., 0].mean()) * 1.3 + (band - 0.5) * 0.5, 0, 1)
    return np.dstack([out, np.ones((h, w))])


def build(out=None):
    rng = np.random.default_rng(11); A = np.zeros((N, N, 4)); A[..., 1:3] = 0.5
    spec = {
        'dense': dict(count=900, clumps=8, clump=0.35, drift=0.008, length=(0.85, 1.0), edge=0.08, core=0.8, width=1.1),
        'lock': dict(count=600, core=0.45, clumps=5, clump=0.6, drift=0.012, length=(0.75, 1.0), edge=0.15, margin=0.08),
        'lock2': dict(count=300, clumps=4, clump=0.75, drift=0.015, length=(0.7, 1.0), edge=0.2, margin=0.1),
        'wisp': dict(count=90, clumps=4, clump=0.5, drift=0.025, length=(0.6, 1.0), edge=0.2, margin=0.12, alpha=0.8),
        'wave': dict(count=500, clumps=5, clump=0.55, drift=0.01, wave=0.05, freq=3.5, length=(0.8, 1.0), margin=0.14, K=80),
        'wave2': dict(count=300, clumps=4, clump=0.65, drift=0.015, wave=0.06, freq=4.0, length=(0.7, 1.0), margin=0.16, K=80),
        'curl': dict(count=260, clumps=5, clump=0.7, drift=0.01, curl=0.06, freq=9, length=(0.75, 0.98), margin=0.14, K=160),
        'solid': dict(count=1200, clumps=10, clump=0.2, drift=0.006, length=(0.9, 1.0), edge=0.03, core=1.0, width=1.3, margin=0.02, root=0.02),
        'short': dict(count=320, clumps=5, clump=0.6, drift=0.02, length=(0.6, 1.0), edge=0.2, margin=0.08, width=1.2, root=0.15),
        'short2': dict(count=200, clumps=4, clump=0.75, drift=0.025, wave=0.03, freq=1.2, length=(0.55, 1.0), edge=0.25, margin=0.1, width=1.2, root=0.15),
        'shortw': dict(count=80, clumps=4, clump=0.5, drift=0.04, length=(0.5, 1.0), edge=0.2, margin=0.12, width=1.1, alpha=0.8, root=0.2),
        'shortd': dict(count=600, clumps=7, clump=0.4, drift=0.015, length=(0.7, 1.0), edge=0.15, core=0.8, width=1.3),
        'coil': dict(count=220, clumps=8, clump=0.5, drift=0.02, curl=0.05, freq=10, length=(0.6, 0.95), margin=0.12, width=1.2, K=160),
        'coil2': dict(count=300, clumps=10, clump=0.3, drift=0.04, curl=0.07, freq=7, length=(0.6, 0.95), margin=0.14, width=1.2, K=140, core=0.6),
        'fly': dict(count=14, clumps=3, clump=0.2, drift=0.08, wave=0.05, freq=1.0, length=(0.6, 1.0), margin=0.2, width=0.9, alpha=0.8),
        'edge': dict(count=120, clumps=6, clump=0.3, drift=0.04, length=(0.4, 1.0), edge=0.3, margin=0.1, width=1.0, alpha=0.75, root=0.4, fade0=0.3),
        'beard': dict(count=260, clumps=8, clump=0.45, drift=0.03, wave=0.02, freq=1.5, length=(0.5, 1.0), edge=0.25, margin=0.1, width=1.4, root=0.3, fade0=0.2),
        'beard2': dict(count=140, clumps=6, clump=0.4, drift=0.06, wave=0.04, freq=2.5, length=(0.45, 1.0), edge=0.25, margin=0.12, width=1.3, root=0.35, fade0=0.25, alpha=0.85),
        'stubble': dict(count=700, scatter=True, slen=(0.04, 0.09), clump=0, drift=0.005, spread_ang=0.4, width=1.3, alpha=0.8, fade0=0.2, K=6),
        'loc': dict(count=500, clumps=3, clump=0.9, drift=0.05, curl=0.03, freq=12, length=(0.9, 1.0), margin=0.3, width=1.4, K=120, core=0.5),
        'fuzz': dict(count=200, clumps=8, clump=0.1, drift=0.08, curl=0.04, freq=6, length=(0.5, 1.0), margin=0.15, width=1.0, alpha=0.7, K=100, root=0.3),
    }
    for name, (x, y, w, h) in TILES.items():
        x, y, w, h = [v * N // 16 for v in (x, y, w, h)]
        t = braid(w, h, rng) if name == 'braid' else cap(w, h, rng) if name == 'cap' else lock(w, h, rng, **spec[name])
        if name not in ('cap', 'braid'):
            # centre the depth and bring out the relief between clumps
            k = t[..., 3] > 0.3; d = t[..., 0]
            rel = ndimage.gaussian_filter(d, (8, 3)) - ndimage.gaussian_filter(d, (30, 14))
            t[..., 0] = np.clip(0.5 + (d - d[k].mean()) * 1.1 + rel * 1.2, 0, 1)
        A[y:y + h, x:x + w] = t
    A[..., 3] = np.clip(A[..., 3] * 1.15, 0, 1)
    print('hair', save_img(A[..., [3, 0, 2]], f'{out or OUT}/hair/strands.webp', 78))
    return A


if __name__ == '__main__':
    build()
