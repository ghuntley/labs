"""Landscape-scale cliff walls: jointed blocks, bedding, ledges and runoff stains over scanned rock.

  python -m nature.cliffs [ids...] [--preview dir]

Each texture covers tens to hundreds of metres of vertical rock and is stored like a ground layer.
The image's up axis is up the wall.
"""
import argparse, json, os
import numpy as np
import cv2
from numba import njit, prange
from scipy import ndimage
from .common import save, srgb_to_lin, lin_to_srgb, lum, blur_wrap, resize, out_path, smooth, normal_from_height
from . import sources
from .textures import read_set, grade


def tnoise(n, cx, cy, seed, octaves=5, gain=0.5):
    """Tileable anisotropic fractal noise, zero mean, unit deviation."""
    r = np.random.default_rng(seed); acc = np.zeros((n, n), np.float32); amp = 1.0
    for _ in range(octaves):
        if cx > n // 2 or cy > n // 2: break
        g = r.standard_normal((cy, cx)).astype(np.float32)
        pad = np.pad(g, 4, mode='wrap')
        # upsample with wrap
        sx, sy = n / cx, n / cy
        big = cv2.resize(pad, (int(round((cx + 8) * sx)), int(round((cy + 8) * sy))), interpolation=cv2.INTER_CUBIC)
        ox, oy = int(round(4 * sx)), int(round(4 * sy))
        acc += big[oy:oy + n, ox:ox + n] * amp; amp *= gain; cx *= 2; cy *= 2
    return (acc - acc.mean()) / (acc.std() + 1e-6)


@njit(cache=True, parallel=True)
def _cells(U, V, pts, aspect, shear):
    """Tileable Voronoi over [0,1). -> id, edge distance, offset from the seed."""
    n = U.shape[0]; m = pts.shape[0]
    ident = np.zeros((n, n), np.int32); edge = np.zeros((n, n), np.float32); off = np.zeros((n, n, 2), np.float32)
    for j in prange(n):
        for i in range(n):
            u = U[j, i]; v = V[j, i]
            b1 = 1e9; k1 = 0; x1 = 0.0; y1 = 0.0
            for k in range(m):
                dx = u - pts[k, 0]; dy = v - pts[k, 1]
                dx -= np.floor(dx + 0.5); dy -= np.floor(dy + 0.5)
                ex = dx + dy * shear; ey = dy * aspect
                d = ex * ex + ey * ey
                if d < b1: b1 = d; k1 = k; x1 = ex; y1 = ey
            e = 1e9
            for k in range(m):
                if k == k1: continue
                dx = u - pts[k, 0]; dy = v - pts[k, 1]
                dx -= np.floor(dx + 0.5); dy -= np.floor(dy + 0.5)
                ex = dx + dy * shear; ey = dy * aspect
                wx = ex - x1; wy = ey - y1; l = np.sqrt(wx * wx + wy * wy)
                if l > 0.6 or l < 1e-6: continue
                q = ((x1 + ex) * 0.5 * wx + (y1 + ey) * 0.5 * wy) / l
                if q < e: e = q
            ident[j, i] = k1; edge[j, i] = e; off[j, i, 0] = x1; off[j, i, 1] = y1
    return ident, edge, off


def blocks(n, count, aspect, seed, warp=0.02, shear=0.0, tilt=1.0, res=512):
    """Jointed blocks: per-block height offset plus a tilted facet. -> height, edge distance, per-block random"""
    r = np.random.default_rng(seed)
    pts = r.random((count, 2)).astype(np.float32)
    v, u = (np.mgrid[0:res, 0:res] + 0.5) / res
    U = (u + tnoise(res, 4, 4, seed + 1, 5) * warp).astype(np.float32); V = (v + tnoise(res, 4, 4, seed + 2, 5) * warp).astype(np.float32)
    ident, edge, off = _cells(U, V, pts, aspect, shear)
    h0 = r.uniform(-1, 1, count); tx = r.normal(size=count) * tilt; ty = r.normal(size=count) * tilt; rnd = r.random(count)
    s = np.sqrt(count)
    h = h0[ident] * 0.6 + (off[..., 0] * tx[ident] + off[..., 1] * ty[ident]) * s
    up = lambda a: cv2.resize(a.astype(np.float32), (n, n), interpolation=cv2.INTER_LINEAR)
    return up(h), up(edge * s), up(rnd[ident])


@njit(cache=True)
def _streaks(src, decay, drift):
    """Carries stain downward (increasing row) with decay and sideways drift."""
    n, m = src.shape; out = np.zeros_like(src); cur = np.zeros(m, np.float32); nxt = np.zeros(m, np.float32)
    for rep in range(2):
        for j in range(n):
            for i in range(m):
                d = drift[j, i]; a = (i - 1) % m; b = (i + 1) % m
                c = cur[i] * 0.8 + cur[a] * (0.1 + d) + cur[b] * (0.1 - d)
                c = c * decay[j, i]
                nxt[i] = max(c, src[j, i])
            for i in range(m): cur[i] = nxt[i]; out[j, i] = nxt[i]
    return out


def scan(src, n, rx, ry=None):
    ry = ry or rx
    col, nr, rough, ao, h = read_set(src, 1024)
    w, hh = n // rx, n // ry
    t = lambda a: np.tile(resize(a.astype(np.float32), (w, hh)), (ry, rx, 1) if a.ndim == 3 else (ry, rx))
    lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    return t(col), t(h), t(ao if ao is not None else np.ones_like(h))


KINDS = {
    # granite: tall exfoliation sheets, long joints, dark water stains
    'cliff_granite': dict(seed=3, sizeM=160, depthM=7, scans=[('marble_cliff_05', 2, 2, 1.0), ('marble_cliff_04', 2, 2, 0.7)],
                          albedo=(0.27, 0.265, 0.255), keep=0.12, big=(30, 0.3, 0.7), mid=(160, 0.45, 0.3), joints=16, beds=0, stain=0.6, stainc=(0.4, 0.4, 0.42), warm=(1.05, 1.0, 0.94), shear=0.12),
    # sandstone: massive beds split by vertical joints, varnish streaks
    'cliff_sandstone': dict(seed=8, sizeM=140, depthM=8, scans=[('marble_cliff_04', 2, 2, 1.0), ('cliff_side', 2, 2, 0.6)],
                            albedo=(0.36, 0.19, 0.115), keep=0.25, big=(40, 0.3, 0.7), mid=(200, 0.6, 0.25), joints=22, beds=6, stain=0.85, stainc=(0.36, 0.28, 0.26), warm=(1.08, 0.98, 0.92), shear=0.04),
    # sea cliff: broken, craggy
    'cliff_coast': dict(seed=5, sizeM=60, depthM=6, scans=[('marble_rock_03', 2, 2, 1.0), ('marble_cliff_06', 2, 2, 0.6)],
                        albedo=(0.16, 0.145, 0.125), keep=0.4, big=(40, 0.7, 0.9), mid=(180, 0.8, 0.45), joints=6, beds=0, stain=0.4, stainc=(0.55, 0.55, 0.55), warm=(1.1, 1.0, 0.88), shear=0.5),
}


def joints(n, count, seed, lean=0.1):
    """Long, mostly vertical fractures of limited length. -> groove, step"""
    r = np.random.default_rng(seed); g = np.zeros((n, n), np.float32); step = np.zeros((n, n), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, n, 2); L = r.uniform(0.12, 0.6) * n; ang = r.normal() * lean + (r.choice([-1, 1]) * r.uniform(0.4, 1.2) if r.random() < 0.08 else 0)
        w = r.uniform(1.5, 4.0); amp = r.uniform(0.4, 1.0); side = r.choice([-1, 1]); pts = []
        d = ang
        for t in np.arange(0, L, 6):
            d = ang + (d - ang) * 0.8 + r.normal() * 0.2
            x += np.sin(d) * 6; y += np.cos(d) * 6; pts.append((x, y, np.sin(np.pi * t / L) ** 0.5))
        for (x0, y0, e0), (x1, y1, e1) in zip(pts, pts[1:]):
            for ox in (-n, 0, n):
                for oy in (-n, 0, n):
                    a = (int(x0 % n + ox), int(y0 % n + oy)); b = (a[0] + int(round(x1 - x0)), a[1] + int(round(y1 - y0)))
                    if -40 < a[0] < n + 40 and -40 < a[1] < n + 40:
                        cv2.line(g, a, b, float(amp * e0), max(1, int(round(w * (0.5 + e0)))))
                        o = int(side * 10); cv2.line(step, (a[0] + o, a[1]), (b[0] + o, b[1]), float(amp * e0), 16)
    return blur_wrap(g, 1.2), blur_wrap(step, 7)


def build(id, root=None, n=1024, preview=None):
    k = KINDS[id]; s = k['seed']; r = np.random.default_rng(s)
    v, u = (np.mgrid[0:n, 0:n] + 0.5) / n
    # scanned detail
    for i, (src, rx, ry, w) in enumerate(k['scans']):
        c, h, a = scan(src, n, rx, ry)
        c = c / c.reshape(-1, 3).mean(0)
        if i:
            m = smooth(-0.6, 0.6, tnoise(n, 4, 4, s + 40 + i, 4))[..., None] * w
            col = col * (1 - m) + c * m; det = det * (1 - m[..., 0]) + h * m[..., 0]; ao_s = ao_s * (1 - m[..., 0]) + a * m[..., 0]
        else: col, det, ao_s = c, h, a
    c1, a1, w1 = k['big']; c2, a2, w2 = k['mid']
    hb, eb, rb = blocks(n, c1, a1, s + 10, 0.02, k['shear'], 0.8)
    hm, em, rm = blocks(n, c2, a2, s + 20, 0.01, k['shear'] * 0.6, 0.8)
    # the rock is broken in some places and massive in others
    open_b = smooth(-0.6, 1.0, tnoise(n, 3, 3, s + 30, 4)); open_m = smooth(0.0, 1.4, tnoise(n, 5, 5, s + 31, 4))
    broad = tnoise(n, 4, 2, s + 32, 6, 0.55)
    jg, js = joints(n, k['joints'], s + 33, 0.08 + k['shear'] * 0.6)
    H = broad * 0.6 + blur_wrap(hb, 3) * w1 * (0.3 + 0.7 * open_b) + blur_wrap(hm, 1.5) * w2 * open_m
    crack = np.clip((1 - smooth(0.0, 0.04, eb)) * open_b * 0.5 + jg * 0.9 * smooth(-1, 1, tnoise(n, 16, 16, s + 34, 3)), 0, 1)
    H = H - crack * 0.3 + js * 0.6
    tone = (rb - 0.5) * 0.16 * (0.3 + 0.7 * open_b) + (rm - 0.5) * 0.1 * open_m + broad * 0.06
    hue = (rb - 0.5)
    if k['beds']:
        nb = k['beds']; th = r.uniform(0.4, 2.2, nb); edges = np.r_[0, np.cumsum(th)] / th.sum()
        y = (v + tnoise(n, 2, 2, s + 50, 4) * 0.015) % 1.0
        bi = np.clip(np.searchsorted(edges, y) - 1, 0, nb - 1); f = (y - edges[bi]) / (edges[bi + 1] - edges[bi])
        off = r.uniform(-1, 1, nb); hard = r.uniform(0.3, 1, nb); bt = r.uniform(-1, 1, nb); bh = r.uniform(-1, 1, nb)
        # each bed juts out at its foot and weathers back toward its top
        prof = (off[bi] * 0.4 + (f - 0.5) * 0.6 * hard[bi]) * smooth(0, 0.08, f) * (1 - smooth(0.96, 1.0, f))
        vary = 0.4 + 0.6 * smooth(-1, 1, tnoise(n, 4, 4, s + 52, 3))
        H = H * (0.6 + 0.5 * hard[bi]) + prof * 0.7 * vary
        lam = tnoise(n, 4, 128, s + 51, 2)
        H += lam * 0.03
        tone = tone + bt[bi] * 0.1 + lam * 0.025; hue = hue * 0.5 + bh[bi] * 0.5
    H = H + (det - 0.5) * 1.0
    H = blur_wrap(H.astype(np.float32), 0.8)
    lo, hi = np.percentile(H, [0.5, 99.5]); Hn = np.clip((H - lo) / (hi - lo), 0, 1).astype(np.float32)

    depth_px = k['depthM'] / k['sizeM'] * n
    nrm = normal_from_height(Hn * depth_px, 1.0)
    cav = np.clip((blur_wrap(Hn, 6) - Hn) * 8, 0, 1); cav2 = np.clip((blur_wrap(Hn, 28) - Hn) * 4, 0, 1)
    ridge = np.clip((Hn - blur_wrap(Hn, 10)) * 6, 0, 1)
    ao = np.clip(1 - cav * 0.5 - cav2 * 0.6 - crack * 0.25, 0.25, 1) * (0.7 + 0.3 * ao_s)

    # runoff stains start under ledges and run down the face
    ledge = smooth(0.25, 0.6, nrm[..., 1])
    srcm = (ledge * smooth(0.0, 1.2, tnoise(n, 32, 6, s + 60, 3))).astype(np.float32)
    srcm = np.maximum(srcm, smooth(1.3, 2.2, tnoise(n, 40, 4, s + 61, 3)).astype(np.float32) * 0.9)
    decay = (0.99 + 0.008 * smooth(-1, 1.5, tnoise(n, 32, 4, s + 62, 3))).astype(np.float32)
    drift = (tnoise(n, 16, 16, s + 63, 3) * 0.04).astype(np.float32)
    st = _streaks(blur_wrap(srcm, 2.5).astype(np.float32), decay, drift)
    fine = tnoise(n, 160, 8, s + 64, 3)
    stain = np.clip(st * (0.75 + 0.35 * fine), 0, 1) * k['stain']
    stain = np.maximum(stain, smooth(0.8, 2.2, tnoise(n, 16, 2, s + 65, 5)) * 0.45 * k['stain'])

    base = np.asarray(k['albedo'], np.float32)
    c = grade(col, base, k['keep'])
    c = c * (1 + tone)[..., None]
    warm = np.asarray(k['warm'], np.float32)
    wk = smooth(-0.6, 1.2, tnoise(n, 3, 3, s + 70, 5) + hue)[..., None]
    c = c * (1 + (warm - 1) * (wk * 2 - 0.7) * 1.5)
    c = c * (1 - stain[..., None] * (1 - np.asarray(k['stainc'], np.float32)))
    c = c * (1 + ridge[..., None] * 0.12) * (0.62 + 0.38 * ao[..., None]) * (1 - crack[..., None] * 0.2)
    c = np.clip(c * (base / c.reshape(-1, 3).mean(0)), 0.01, 0.9).astype(np.float32)
    rough = np.clip(0.85 - stain * 0.1, 0, 1).astype(np.float32)

    b = save(out_path(f'tex/{id}_a.webp', root), lin_to_srgb(c), 82)
    b += save(out_path(f'tex/{id}_n.webp', root), np.dstack([nrm[..., 0] * .5 + .5, nrm[..., 1] * .5 + .5, rough]).astype(np.float32), 80)
    b += save(out_path(f'tex/{id}_h.webp', root), resize(np.dstack([Hn, ao, np.clip(ledge, 0, 1)]).astype(np.float32), 512), 85)
    meta = dict(id=id, kind='ground', sizeM=k['sizeM'], depthM=k['depthM'], avg=[round(float(x), 4) for x in c.reshape(-1, 3).mean(0)], rough=0.85,
                surface='rock', res=n, tile='shift', aux='ledge', cliff=True, bytes=b, files=[f'tex/{id}_{q}.webp' for q in 'anh'],
                credits=[sources.credit(q[0]) for q in k['scans']])
    json.dump(meta, open(out_path(f'tex/{id}.json', root), 'w'))
    if preview:
        L = np.array([-0.6, 0.5, 0.6]); L /= np.linalg.norm(L)
        lit = c * (np.clip(nrm @ L, 0, 1)[..., None] * 1.6 + 0.35 * ao[..., None]) * (0.2 / lum(base))
        save(os.path.join(preview, id + '.jpg'), lin_to_srgb(lit))
    return meta


def crowns(id='crowns_aerial', root=None, n=1024, preview=None, seed=4):
    """Tree and shrub crowns seen from above, for ground beyond the reach of real plants.
    Albedo is a neutral modulation; height channel a holds coverage order: each crown carries a rank, so
    thresholding it thins whole crowns instead of shrinking them."""
    r = np.random.default_rng(seed)
    H = np.zeros((n, n), np.float32); rank = np.ones((n, n), np.float32); tone = np.zeros((n, n), np.float32); hue = np.zeros((n, n), np.float32)
    fine = tnoise(n, 64, 64, seed + 1, 3); mid = tnoise(n, 24, 24, seed + 2, 3); clump = tnoise(n, 4, 4, seed + 3, 3)
    count = 1500
    for i in range(count):
        cx, cy = r.uniform(0, n, 2); R = r.uniform(11, 26) * (1.4 if r.random() < 0.1 else 1); ph = r.uniform(0, 6); arms = r.integers(5, 9)
        e = int(R * 1.5); ys, xs = np.mgrid[-e:e + 1, -e:e + 1]
        Y = (ys + int(cy)) % n; X = (xs + int(cx)) % n
        d = np.hypot(xs, ys) / R * (1 + 0.12 * np.sin(np.arctan2(ys, xs) * arms + ph)) + mid[Y, X] * 0.12 + fine[Y, X] * 0.1
        h = np.clip(1 - d, 0, 1) ** 0.7 * (0.6 + R / 50) + (fine[Y, X] * 0.12 + mid[Y, X] * 0.06) * (d < 1)
        h = np.where(d < 1, np.maximum(h, 0.02), 0)
        k = np.clip(r.random() * 0.75 + 0.125 + clump[int(cy), int(cx)] * 0.12, 0.02, 0.97)
        m = h > H[Y, X]
        H[Y, X] = np.where(m, h, H[Y, X]); tone[Y, X] = np.where(m, r.normal() * 0.18, tone[Y, X]); hue[Y, X] = np.where(m, r.normal(), hue[Y, X])
        rank[Y, X] = np.minimum(rank[Y, X], np.where(d < 1, k, 1))
    Hn = np.clip(H / 1.3, 0, 1)
    nrm = normal_from_height(blur_wrap(Hn, 1.0) * 30, 1.0)
    ao = np.clip(0.35 + 0.75 * Hn - np.clip((blur_wrap(Hn, 8) - Hn) * 2, 0, 0.4), 0.2, 1)
    v = np.exp(tone + fine * 0.15) * (0.55 + 0.6 * Hn)
    col = np.dstack([v * (1 + hue * 0.07), v, v * (1 - hue * 0.08)]) * 0.1
    col = np.where((H > 0)[..., None], col, 0.06).astype(np.float32)
    avg = col[H > 0].mean(0)
    b = save(out_path(f'tex/{id}_a.webp', root), lin_to_srgb(col), 80)
    b += save(out_path(f'tex/{id}_n.webp', root), np.dstack([nrm[..., 0] * .5 + .5, nrm[..., 1] * .5 + .5, np.full_like(Hn, 0.9)]), 75)
    b += save(out_path(f'tex/{id}_h.webp', root), resize(np.dstack([rank, ao, Hn]).astype(np.float32), 512), 90)
    meta = dict(id=id, kind='ground', sizeM=160, depthM=6, avg=[round(float(x), 4) for x in avg], rough=0.9, surface='leaves', res=n, tile='shift', aux='crowns',
                bytes=b, files=[f'tex/{id}_{q}.webp' for q in 'anh'], credits=[])
    json.dump(meta, open(out_path(f'tex/{id}.json', root), 'w'))
    if preview:
        L = np.array([-0.6, 0.5, 0.6]); L /= np.linalg.norm(L)
        save(os.path.join(preview, id + '.jpg'), lin_to_srgb(col * 2 * (np.clip(nrm @ L, 0, 1)[..., None] * 1.5 + 0.3) * np.array([0.7, 1, 0.4])))
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--preview'); ap.add_argument('--out')
    a = ap.parse_args()
    for i in a.ids or [*KINDS, 'crowns_aerial']:
        m = (crowns if i == 'crowns_aerial' else build)(i, a.out, preview=a.preview); print(i, m['avg'], m['bytes'] // 1024, 'KB')
