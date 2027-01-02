"""Bakes view-dependent impostors and quick lit previews of generated meshes."""
import json, math, os
from functools import lru_cache
import numpy as np
from .common import OUT, load, save, srgb_to_lin, lin_to_srgb, dilate, out_path, resize
from .raster import Scene, basis, downsample
from .meshkit import nrm

# frames: 8 around at a low elevation, then 8 around at a higher one
RINGS = [(8, 8.0), (8, 50.0)]
GRID = (4, 4)


def views():
    out = []
    for n, el in RINGS:
        for i in range(n):
            a = i / n * 2 * math.pi; e = math.radians(el)
            out.append(np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)]))   # toward the viewer
    return out


@lru_cache(None)
def texture(tid, kind):
    f = os.path.join(OUT, f'tex/{tid}_a.webp')
    if not os.path.exists(f): return np.array([[[0.1, 0.08, 0.06, 1, 0]]], np.float32), 1.0
    a = load(f, 1024 if kind == 'leaf' else 256)
    if a.shape[2] == 3: a = np.dstack([a, np.ones(a.shape[:2], np.float32)])
    meta = json.load(open(os.path.join(OUT, f'tex/{tid}.json')))
    tr = np.full(a.shape[:2], 1.0 if kind == 'leaf' else 0.0, np.float32)
    return np.dstack([srgb_to_lin(a[..., :3]), a[..., 3], tr]).astype(np.float32), meta.get('sizeM', 1.0)


def scene_of(m, level=0):
    S = Scene()
    col = m['col'][:, :3] / 255.0 if 'col' in m else np.ones((len(m), 3))
    ao = m['mask'][:, 3] / 255.0 if 'mask' in m else np.ones(len(m))
    for (mid, p), I in zip(m.materials, m.split(level)):
        if not len(I): continue
        kind = p.get('kind', 'rock'); tex, size = texture(p.get('tex', ''), kind)
        if 'tint' in p: tex = tex * np.array([*p['tint'], 1, 1], np.float32)
        u, inv = np.unique(I, return_inverse=True)
        uv = m['uv'][u] if 'uv' in m else np.zeros((len(u), 2))
        S.add(m.pos[u], inv.reshape(-1, 3), uv, m['nrm'][u], col[u], S.material(tex, kind != 'leaf'), np.stack([ao[u], np.full(len(u), kind == 'leaf')], 1))
    return S.freeze()


def frame_of(m):
    lo, hi = m.bounds; c = (lo + hi) / 2; c[0] = c[2] = 0
    rad = float(np.linalg.norm(m.pos - c, axis=1).max())
    # tighter than the bounding sphere: the largest projected extent over the views
    ext = 0
    for v in views():
        R = basis(-v); q = (m.pos - c) @ R.T; ext = max(ext, np.abs(q[:, :2]).max())
    return c, float(min(rad, ext) * 1.02)


def bake(m, res=128, ss=3):
    S = scene_of(m); c, half = frame_of(m); out = []
    for v in views():
        R = basis(-v); g = S.render(R, c, half, res * ss, res * ss, cut=0.4)
        n = nrm(g['n'] + 1e-6)
        alb = g['tex'][..., :3] * g['col']
        img, cov = downsample(np.dstack([alb, n, g['ex'][..., 0], g['ex'][..., 1]]), g['mask'], ss)
        out.append((img, cov))
    return dict(frames=out, center=c, half=half, res=res)


def oct_enc(n):
    """Octahedral encoding about +y."""
    n = n / np.maximum(np.abs(n).sum(-1, keepdims=True), 1e-6)
    x, z = n[..., 0], n[..., 2]
    fx = (1 - np.abs(z)) * np.where(x >= 0, 1, -1); fz = (1 - np.abs(x)) * np.where(z >= 0, 1, -1)
    lo = n[..., 1] < 0
    return np.stack([np.where(lo, fx, x), np.where(lo, fz, z)], -1) * 0.5 + 0.5


def write(id, imps, root=None):
    """All variants stacked vertically: each variant is a GRID block."""
    res = imps[0]['res']; gx, gy = GRID; nv = len(imps)
    A = np.zeros((res * gy * nv, res * gx, 4), np.float32); N = np.zeros((res * gy * nv, res * gx, 3), np.float32)
    for k, im in enumerate(imps):
        for f, (img, cov) in enumerate(im['frames']):
            y, x = (k * gy + f // gx) * res, (f % gx) * res
            msk = cov > 0.25
            alb = img[..., :3]
            n = nrm(img[..., 3:6] + 1e-6)
            A[y:y + res, x:x + res, :3] = lin_to_srgb(dilate(alb, msk)); A[y:y + res, x:x + res, 3] = np.clip(cov * 1.15, 0, 1)
            # octahedral normal in rg, occlusion in b (bark is stored darker so trunks sit in shade)
            ao = img[..., 6] * (0.55 + 0.45 * img[..., 7])
            N[y:y + res, x:x + res] = dilate(np.dstack([oct_enc(n), ao]).astype(np.float32), msk)
    fa, fn = f'imp/{id}_a.webp', f'imp/{id}_n.webp'
    b = save(out_path(fa, root), A, 85) + save(out_path(fn, root), N, 90)
    return dict(files=[fa, fn], enc='oct', grid=list(GRID), rings=[[n, e] for n, e in RINGS], res=res,
                frames=[dict(center=[round(float(v), 3) for v in im['center']], half=round(im['half'], 3)) for im in imps]), b


def shade(g, R, L=(-0.5, 0.7, 0.5)):
    L = nrm(np.array(L)); n = nrm(g['n'] + 1e-6); leaf = g['ex'][..., 1:2]
    alb = g['tex'][..., :3] * g['col']; ao = g['ex'][..., :1]
    d = (n @ L)[..., None]; diff = np.where(leaf > 0, np.clip(d * 0.6 + 0.4, 0, 1), np.clip(d, 0, 1))
    amb = (0.5 + 0.5 * n[..., 1:2]) * np.array([0.5, 0.6, 0.8]) + 0.15
    return alb * (diff * 3.2 * np.array([1, 0.95, 0.85]) * (0.4 + 0.6 * ao) + amb * ao * 1.3) / np.pi * 1.6


def preview(m, path, res=512, levels=(0,)):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    c, half = frame_of(m); tiles = []
    for lv in levels:
        S = scene_of(m, lv)
        for az in ((0.0, 2.6) if lv == 0 else (0.0,)):
            tiles.append(lit_view(S, c, half, (math.sin(az), 0.08, math.cos(az)), res))
    save(path, np.hstack(tiles))


def lit_view(S, c, half, v, res=512, L=(-0.6, 0.6, 0.5), ss=2, gain=1.0):
    """Preview with sun shadows and transmission, close to how the runtime shades foliage."""
    from scipy import ndimage
    L = nrm(np.array(L, float)); RL = basis(-L); M = 1024
    sm = S.render(RL, c, half * 1.3, M, M, cut=0.5)['z']
    R = basis(-np.asarray(v, float)); W = res * ss
    g = S.render(R, c, half, W, W, cut=0.5); m = g['mask']
    yy, xx = np.nonzero(m)
    q = np.stack([((xx + 0.5) / W - 0.5) * 2 * half, (0.5 - (yy + 0.5) / W) * 2 * half, g['z'][m]], 1)
    P = q @ R; lq = P @ RL.T
    vis = np.zeros(len(P)); deep = np.zeros(len(P))
    for ox, oy in ((0, 0), (2, 1), (-2, 1), (1, -2), (-1, -2), (3, -1), (-3, 0)):
        ix = np.clip(((lq[:, 0] / (half * 1.3) * 0.5 + 0.5) * M + ox).astype(int), 0, M - 1); iy = np.clip(((0.5 - lq[:, 1] / (half * 1.3) * 0.5) * M + oy).astype(int), 0, M - 1)
        d = lq[:, 2] - sm[iy, ix]; vis += (d < half * 0.02) / 7; deep += np.exp(-np.maximum(d, 0) / (half * 0.12)) / 7
    n = nrm(g['n'][m] + 1e-6); leaf = g['ex'][m][:, 1] > 0.5; ao = g['ex'][m][:, 0]
    alb = g['tex'][m][:, :3] * g['col'][m] * np.where(leaf, gain, 1)[:, None]
    nl = n @ L; sun = np.array([3.6, 3.3, 2.9])
    dif = np.where(leaf, np.clip((nl + 0.3) / 1.3, 0, 1), np.clip(nl, 0, 1))
    sh = np.where(leaf, vis * 0.85 + deep * 0.15, vis)
    vol = max(0.0, float(np.dot(R[2], L)))
    tr = np.where(leaf, np.clip(0.5 - nl * 0.5, 0, 1) * (0.3 + 2.0 * vol ** 4) * deep, 0)
    amb = (0.55 + 0.45 * n[:, 1:2]) * np.array([0.8, 1.0, 1.4]) + 0.1
    col = alb * (dif[:, None] * sh[:, None] * sun + tr[:, None] * sun * [1.3, 1.3, 0.5] + amb * ao[:, None]) / np.pi
    img = np.zeros((W, W, 3)); img[m] = col
    img, cov = downsample(img, m, ss)
    x = img * 1.6; x = x / (1 + x * 0.6)
    return lin_to_srgb(x / np.maximum(1e-6, 1)) * cov[..., None] + np.array([0.55, 0.68, 0.85]) * (1 - cov[..., None])
