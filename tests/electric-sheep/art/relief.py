# Height fields for parallax occlusion mapping on the live models.
# Each texel's place on the body is recovered from the mesh, so that the relief runs
# unbroken across the seams of the atlas. 1 lies on the outer shell of the mesh.
import gzip, json, struct
import numpy as np, cv2
from scipy import ndimage

def mesh(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    m = json.loads(raw[8:8 + n]); base = 8 + n
    get = lambda k: np.frombuffer(raw, '<' + m['bufs'][k][2], m['bufs'][k][1], base + m['bufs'][k][0])
    lo, hi = np.array(m['lo']), np.array(m['hi'])
    P = lo + get('pos').reshape(-1, 3) / 65535 * (hi - lo)
    return m, P, get('uv').reshape(-1, 2) / 65535., get('idx').reshape(-1, 3).astype(int), get('w').reshape(-1, 2) / 255.

def raster(A, uv, T, S):
    """Per-texel attributes of the surface under each texel, and the coverage."""
    out = np.zeros((S, S, A.shape[1]), np.float32); cov = np.zeros((S, S), bool)
    Q = np.c_[uv[:, 0] * S - .5, (1 - uv[:, 1]) * S - .5]
    for t in T:
        (x0, y0), (x1, y1), (x2, y2) = Q[t]
        i0, i1 = max(0, int(np.floor(min(x0, x1, x2)))), min(S - 1, int(np.ceil(max(x0, x1, x2))))
        j0, j1 = max(0, int(np.floor(min(y0, y1, y2)))), min(S - 1, int(np.ceil(max(y0, y1, y2))))
        if i1 < i0 or j1 < j0: continue
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1))
        a = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / den; b = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / den; c = 1 - a - b
        k = (a >= -.02) & (b >= -.02) & (c >= -.02)
        if not k.any(): continue
        out[Y[k], X[k]] = a[k, None] * A[t[0]] + b[k, None] * A[t[1]] + c[k, None] * A[t[2]]; cov[Y[k], X[k]] = True
    return out, cov

def fill(a, cov):
    """Carry the edge of every island outward."""
    idx = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    return a[idx[0], idx[1]]

def _h(i, j, k, s=0):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.

def vnoise(p, s=0):
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); x, y, z = i.T + 1000
    L = lambda a, b, t: a + (b - a) * t
    c = lambda dz: L(L(_h(x, y, z + dz, s), _h(x + 1, y, z + dz, s), f[:, 0]), L(_h(x, y + 1, z + dz, s), _h(x + 1, y + 1, z + dz, s), f[:, 0]), f[:, 1])
    return L(c(0), c(1), f[:, 2])

def cells(p, s=0):
    """Distance to the nearest scattered point, and that point's own random number."""
    i = np.floor(p).astype(np.int64); best = np.full(len(p), 9.); r = np.zeros(len(p))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                q = i + [dx, dy, dz]; x, y, z = q.T + 1000
                o = np.c_[_h(x, y, z, s), _h(x, y, z, s + 1), _h(x, y, z, s + 2)]
                d = np.linalg.norm(q + o - p, axis=1); k = d < best
                best[k] = d[k]; r[k] = _h(x[k], y[k], z[k], s + 3)
    return best, r

def coat(kind, p):
    """p in units of the animal's height. Returns relief in 0..1."""
    if kind == 'wool':
        d, r = cells(p * 16); d2, _ = cells(p * 38, 7)
        return np.clip(1.15 - d * 1.3, 0, 1) * (.7 + .3 * r) * .75 + np.clip(1 - d2 * 1.3, 0, 1) * .25
    if kind == 'wart':
        d, r = cells(p * 13); d2, _ = cells(p * 30, 5)
        big = np.exp(-(d / (.25 + .2 * r)) ** 2); small = np.exp(-(d2 / .3) ** 2)
        return .45 + .5 * big + .2 * small + .3 * (vnoise(p * 7) - .5)
    if kind == 'feather':
        q = p * [14, 11, 14]; q = q + (vnoise(p * 5)[:, None] - .5) * 1.5
        d, r = cells(q); return np.clip(1.1 - d * 1.2, 0, 1) * (.6 + .4 * r) * .7 + vnoise(p * [60, 20, 60], 3) * .3
    if kind == 'cloth':
        return vnoise(p * [9, 2.5, 9]) * .7 + vnoise(p * [24, 8, 24], 2) * .3
    if kind == 'chitin':
        return vnoise(p * 30) * .6 + vnoise(p * 70, 2) * .4
    # fur lies back along the body and down the legs
    s = 1.6 if kind == 'short' else 1.
    return vnoise(p * np.array([55, 30, 14]) * s) * .55 + vnoise(p * np.array([22, 12, 7]) * s, 4) * .45

KIND = {'sheep': 'wool', 'toad': 'wart', 'owl': 'feather', 'chicken': 'feather', 'ostrich': 'feather', 'mercer': 'cloth', 'spider': 'chitin',
        'horse': 'short', 'donkey': 'short', 'goat': 'fur'}

def mblur(a, m, s):
    return cv2.GaussianBlur(a * m, (0, 0), s) / np.maximum(cv2.GaussianBlur(m, (0, 0), s), 1e-3)

def animal(name, path, S, normal, lum):
    m, P, uv, T, W = mesh(path); H = m.get('h', m['hi'][1])
    A, cov = raster(np.c_[P / H, W[:, 0]], uv, T, S)
    A = fill(A, cov); near = cv2.dilate(cov.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    kind = KIND.get(name, 'fur')
    proc = np.zeros((S, S), np.float32); proc[near] = coat(kind, A[near][:, :3].astype(np.float64))
    # detail the artist painted or sculpted, measured inside the islands only
    g = normal * 2 - 1; mk = cv2.erode(cov.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    gx = (-g[..., 0] / np.maximum(g[..., 2], .3)) * mk; gy = (g[..., 1] / np.maximum(g[..., 2], .3)) * mk
    f = np.fft.fftfreq(S) * 2 * np.pi; X, Y = np.meshgrid(f, f); den = X ** 2 + Y ** 2; den[0, 0] = 1
    det = np.fft.ifft2((-1j * X * np.fft.fft2(gx) - 1j * Y * np.fft.fft2(gy)) / den).real.astype(np.float32)
    det = det - mblur(det, mk, S / 60)
    d = lum - mblur(lum, mk, S / 80)
    z = lambda a: np.clip(a / (a[mk > 0].std() + 1e-6), -3, 3) if (mk > 0).any() else a * 0
    det = (z(det) * .8 + z(d) * .35) * cv2.GaussianBlur(mk, (0, 0), 2)
    pr = (proc - proc[cov].mean()) / (proc[cov].std() + 1e-6)
    w = {'wart': .85, 'wool': .6, 'feather': .45, 'cloth': .5, 'chitin': .6}.get(kind, .6)
    h = pr * w + det * (1 - w) * 1.3
    lo, hi = np.percentile(h[cov], [2, 97]); h = np.clip((h - lo) / max(hi - lo, 1e-5), 0, 1)
    h = h ** (.6 if kind == 'wart' else .75)
    # faces keep their shape
    keep = A[..., 3] * (.9 if name == 'mercer' else .6)
    h = h + (1 - h) * keep
    return cv2.GaussianBlur(fill(h.astype(np.float32), near), (0, 0), max(.8, S / 400))

def prop(name, path, S, ao, lum):
    m, P, uv, T, W = mesh(path)
    A, cov = raster(P, uv, T, S); A = fill(A, cov)
    mk = cv2.erode(cov.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    cav = np.clip((ao - mblur(ao, mk, S / 40)) * 4, -1, 1)
    d = np.clip((lum - mblur(lum, mk, S / 80)) * 6, -1, 1)
    sc = {'vk': 900., 'laser': 1500.}.get(name, 60.)
    near = cv2.dilate(cov.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    n = np.full((S, S), .5, np.float32); n[near] = vnoise(A[near].astype(np.float64) * sc)
    h = .75 + .25 * cav * mk + .15 * d * mk + (.3 if name == 'vk' else .1) * (n - .5)
    return cv2.GaussianBlur(fill(np.clip(h, 0, 1).astype(np.float32), near), (0, 0), .8)
