# Procedural texturing helpers shared by the painters.
import numpy as np, zlib, struct, json, os
from scipy import ndimage
from PIL import Image

_rng = np.random.default_rng(1234)
_LAT = _rng.random((64, 64, 64)).astype(np.float32)
_LAT2 = _rng.random(1 << 16).astype(np.float32)

def vnoise(p):
    """3D value noise in [0,1] for points (...,3)."""
    p = np.asarray(p, np.float32)
    i = np.floor(p); f = p - i; i = i.astype(np.int32)
    f = f * f * (3 - 2 * f)
    x0, y0, z0 = i[..., 0] & 63, i[..., 1] & 63, i[..., 2] & 63
    x1, y1, z1 = (x0 + 1) & 63, (y0 + 1) & 63, (z0 + 1) & 63
    fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
    L = _LAT
    a = L[x0, y0, z0] + (L[x1, y0, z0] - L[x0, y0, z0]) * fx
    b = L[x0, y1, z0] + (L[x1, y1, z0] - L[x0, y1, z0]) * fx
    c = L[x0, y0, z1] + (L[x1, y0, z1] - L[x0, y0, z1]) * fx
    d = L[x0, y1, z1] + (L[x1, y1, z1] - L[x0, y1, z1]) * fx
    a = a + (b - a) * fy; c = c + (d - c) * fy
    return a + (c - a) * fz

def fbm(p, oct=4, lac=2.03, gain=0.5):
    p = np.asarray(p, np.float32); s = 0; a = 1; t = 0
    for o in range(oct):
        s = s + a * vnoise(p + o * 17.31); t += a; a *= gain; p = p * lac
    return s / t

def h1(*ks):
    """Integer hash of several int arrays -> [0,1)."""
    h = np.uint32(0x9e3779b9)
    with np.errstate(over='ignore'):
        for k in ks:
            k = np.asarray(k).astype(np.int64).astype(np.uint32)
            h = (h ^ k) * np.uint32(0x85ebca6b); h ^= h >> np.uint32(13); h = h * np.uint32(0xc2b2ae35); h ^= h >> np.uint32(16)
    return (h & np.uint32(0xffffff)).astype(np.float32) / float(1 << 24)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def mix(a, b, t):
    a = np.asarray(a, np.float32); b = np.asarray(b, np.float32); t = np.asarray(t, np.float32)
    if t.ndim == 1 and (a.ndim == 2 or b.ndim == 2 or (a.ndim == 1 and a.shape == (3,)) or (b.ndim == 1 and b.shape == (3,))): t = t[:, None]
    return a + (b - a) * t

def panels(u, v, cu, cv, seed=0, depth=3, aspect=1.0):
    """Recursive random subdivision. Returns (dist to edge, id, lu, lv, w, h)."""
    iu = np.floor(u / cu).astype(np.int64); iv = np.floor(v / cv).astype(np.int64)
    lu = (u - iu * cu).astype(np.float32); lv = (v - iv * cv).astype(np.float32)
    w = np.full_like(lu, cu); h = np.full_like(lu, cv)
    pid = (h1(iu, iv, seed) * 1e6).astype(np.int64)
    for d in range(depth):
        r = h1(pid, d, 11); r2 = h1(pid, d, 12); r3 = h1(pid, d, 13)
        go = r < (0.92 - 0.22 * d)
        along_u = np.where(np.abs(w * aspect - h) < 0.15 * w, r3 < 0.5, w * aspect > h)
        k = 0.3 + 0.4 * r2
        k = np.round(k * 8) / 8
        su = go & along_u; sv = go & ~along_u
        cut = w * k; hi_ = lu > cut
        lu = np.where(su & hi_, lu - cut, lu); w = np.where(su, np.where(hi_, w - cut, cut), w)
        pid = np.where(su, pid * 2 % 999983 + hi_, pid)
        cut = h * k; hi_ = lv > cut
        lv = np.where(sv & hi_, lv - cut, lv); h = np.where(sv, np.where(hi_, h - cut, cut), h)
        pid = np.where(sv, pid * 2 % 999983 + hi_, pid)
    dist = np.minimum(np.minimum(lu, w - lu), np.minimum(lv, h - lv))
    return dist, pid, lu, lv, w, h

def tri(p, n):
    """Dominant-axis planar coordinates."""
    a = np.abs(n); ax = a.argmax(1)
    u = np.where(ax == 0, p[:, 2], np.where(ax == 1, p[:, 2], p[:, 0]))
    v = np.where(ax == 1, p[:, 0], p[:, 1])
    return u, v, ax


class G:
    def __init__(s, work, name):
        d = np.load(os.path.join(work, name + '_g.npz'))
        s.meta = json.load(open(os.path.join(work, name + '.json')))
        s.mats = s.meta['mats']
        ids = d['id']; s.size = ids.shape[0]
        s.mask = ids[..., 0] > 0.5
        s.p = d['pos'][s.mask]; n = d['nrm'][s.mask]; s.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        s.mid = np.round(ids[..., 0][s.mask]).astype(int) - 1; s.g = np.round(ids[..., 1][s.mask]).astype(int)
        s.small = ids[..., 2][s.mask] < 0.9
        # denoise the baked occlusion inside the mask
        wgt = s.mask.astype(np.float32)
        def blur(a, sg):
            return ndimage.gaussian_filter(a * wgt, sg) / np.maximum(ndimage.gaussian_filter(wgt, sg), 1e-4)
        s.ao = np.clip(blur(d['ao'], 1.2), 0, 1)[s.mask]
        s.ao2 = np.clip(blur(d['ao2'], 0.8), 0, 1)[s.mask]
        s.edge = np.clip(1 - blur(d['edge'], 0.8), 0, 1)[s.mask]
        # texel footprint in metres
        P = d['pos']; dx = np.linalg.norm(P[:, 1:] - P[:, :-1], axis=2); ok = s.mask[:, 1:] & s.mask[:, :-1]
        s.texel = float(np.median(dx[ok]))
        s.idx = ndimage.distance_transform_edt(~s.mask, return_distances=False, return_indices=True)
        print(name, 'coverage', round(s.mask.mean(), 3), 'texel m', round(s.texel, 4))

    def is_(s, *names):
        return np.isin(s.mid, [s.mats.index(n) for n in names if n in s.mats])

    def img(s, a):
        a = np.asarray(a, np.float32)
        out = np.zeros((s.size, s.size) + a.shape[1:], np.float32); out[s.mask] = a
        return out

    def pad(s, im):
        return im[s.idx[0], s.idx[1]]

    def normal_from(s, h, strength=1.0):
        """Tangent-space normal from a height field in metres (image rows go up in v)."""
        H = s.img(h); m = s.mask
        def d(ax):
            a = np.roll(H, -1, ax); b = np.roll(H, 1, ax); ma = np.roll(m, -1, ax); mb = np.roll(m, 1, ax)
            return np.where(ma & mb, (a - b) / 2, np.where(ma, a - H, np.where(mb, H - b, 0)))
        gx = d(1) / s.texel * strength; gy = d(0) / s.texel * strength
        gx = np.clip(gx, -3, 3); gy = np.clip(gy, -3, 3)
        n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return n


def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)

def save(path, a, q=88, size=None, lossless=False):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a[::-1] if a.ndim >= 2 else a)
    if size and size != im.size[0]: im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
    if path.endswith('.webp'): im.save(path, quality=q, method=6, lossless=lossless, exact=True)
    else: im.save(path)
    print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB')


def write_maps(g, out, name, alb, rough, metal, ao, height, paint=None, nstr=1.0, half=True):
    os.makedirs(out, exist_ok=True)
    A = g.pad(g.img(alb)); save(f'{out}/{name}_a.webp', srgb(A), 86)
    O = g.pad(g.img(np.column_stack([ao, rough, metal]))); save(f'{out}/{name}_m.webp', O, 85, g.size // 2 if half else None)
    N = g.normal_from(height, nstr)
    if paint is not None:
        N = np.concatenate([N[..., :2] * 0.5 + 0.5, g.img(paint)[..., None]], -1)
    else:
        N = N * 0.5 + 0.5
    save(f'{out}/{name}_n.webp', g.pad(N), 88, g.size // 2 if half == 2 else None)


def pack_mesh(V, N, UV, G, extra=None):
    """Index and quantise a triangle soup."""
    v = V.reshape(-1, 3).astype(np.float32); n = N.reshape(-1, 3).astype(np.float32); uv = UV.reshape(-1, 2).astype(np.float32)
    g = np.repeat(G, 3).astype(np.uint8)
    lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-6)
    qv = np.round((v - lo) / ext * 65535).astype(np.uint16)
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    qn = np.round(n * 127).astype(np.int8)
    quv = np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)
    rec = np.zeros(len(v), dtype=[('p', '<u2', 3), ('t', '<u2', 2), ('n', 'i1', 3), ('g', 'u1'), ('pad', 'u1', 2)])
    rec['p'] = qv; rec['t'] = quv; rec['n'] = qn; rec['g'] = g
    if extra is not None: rec['pad'] = extra.reshape(-1, 2)
    _, first, inv = np.unique(rec, return_index=True, return_inverse=True)
    # keep first-use order for better compression
    order = np.argsort(first); remap = np.empty_like(order); remap[order] = np.arange(len(order))
    verts = rec[first[order]]; idx = remap[inv.reshape(-1)]
    big = len(verts) > 65535
    idx = idx.astype('<u4' if big else '<u2')
    # planar layout compresses better
    body = verts['p'].T.copy().tobytes() + verts['t'].T.copy().tobytes() + verts['n'].T.copy().tobytes() + verts['g'].tobytes() + verts['pad'].T.copy().tobytes() + idx.tobytes()
    return {'nv': len(verts), 'ni': len(idx), 'lo': lo.tolist(), 'ext': ext.tolist(), 'big': big, 'len': len(body)}, body


def write_model(path, meshes, marks):
    head = {'marks': marks, 'meshes': []}; blob = b''
    for m in meshes:
        h, b = pack_mesh(*m); head['meshes'].append(h); blob += b
    js = json.dumps(head).encode()
    raw = struct.pack('<I', len(js)) + js + blob
    c = zlib.compressobj(9, zlib.DEFLATED, -15); data = c.compress(raw) + c.flush()
    open(path, 'wb').write(data); print(os.path.basename(path), len(data) // 1024, 'KB', [h['ni'] // 3 for h in head['meshes']])
