"""Tileable procedural surfaces for library materials that have no suitable scan.
Each generator returns dict(color (sRGB), height, rough) in 0..1."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree


def rng(seed):
    return np.random.default_rng(seed)


def noise(n, cells, seed=0, aniso=(1, 1)):
    """Tileable band-limited noise, zero mean, unit deviation. cells = features across the tile."""
    r = rng(seed)
    w = np.fft.fft2(r.standard_normal((n, n)))
    f = np.fft.fftfreq(n) * n
    fx, fy = f[None, :] / aniso[0], f[:, None] / aniso[1]
    rad = np.sqrt(fx ** 2 + fy ** 2)
    w *= np.exp(-((rad - cells) ** 2) / (2 * (cells * .5 + .5) ** 2))
    a = np.real(np.fft.ifft2(w))
    return (a - a.mean()) / (a.std() + 1e-9)


def fbm(n, cells=4, octaves=5, seed=0, gain=.5, aniso=(1, 1)):
    a, s, t = 1., 0., 0.
    for i in range(octaves):
        c = cells * 2 ** i
        if c > n / 2:
            break
        s = s + a * noise(n, c, seed + i * 17, aniso)
        t += a * a
        a *= gain
    return s / np.sqrt(t)


def grid(n):
    y, x = np.mgrid[0:n, 0:n] / n
    return x, y


def cells(n, count, seed=0, warp=0., jitter=None):
    """Tileable Voronoi: (d1, d2, id) in tile units."""
    r = rng(seed)
    pts = r.random((count, 2)) if jitter is None else jitter
    tree = cKDTree(pts % 1, boxsize=1)
    x, y = grid(n)
    if warp:
        x = x + fbm(n, 6, 3, seed + 1) * warp
        y = y + fbm(n, 6, 3, seed + 2) * warp
    q = np.stack([x.ravel() % 1, y.ravel() % 1], 1)
    q = np.minimum(q, 1 - 1e-9)
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), i[:, 0].reshape(n, n)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def col(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def norm(a):
    lo, hi = np.percentile(a, [1, 99])
    return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)


def strokes(n, count, length, width, seed, angle=None, spread=.3, bend=.2):
    """Many short tapered strands (straw, fibres). Returns height and per-strand id value."""
    import cv2
    r = rng(seed)
    H = np.zeros((n, n), np.float32)
    I = np.zeros((n, n), np.float32)
    for k in range(count):
        x, y = r.random(2) * n
        a = r.random() * np.pi if angle is None else angle + r.normal() * spread
        L = length * n * r.uniform(.5, 1.3)
        w = max(1, int(width * n * r.uniform(.7, 1.3)))
        v = r.uniform(.35, 1.)
        c = r.random()
        b = r.normal() * bend
        ts = np.linspace(-.5, .5, 6)
        px = x + np.cos(a) * L * ts - np.sin(a) * b * L * (ts ** 2 - .1)
        py = y + np.sin(a) * L * ts + np.cos(a) * b * L * (ts ** 2 - .1)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if px.max() + ox < -w or px.min() + ox > n + w or py.max() + oy < -w or py.min() + oy > n + w:
                    continue
                p = np.stack([px + ox, py + oy], 1).astype(np.int32)
                cv2.polylines(H, [p], False, float(v * .6), w + 2, cv2.LINE_AA)
                cv2.polylines(H, [p], False, float(v), w, cv2.LINE_AA)
                cv2.polylines(I, [p], False, float(c), w, cv2.LINE_8)
    return H, I


def straw(n=1024):
    H, I = strokes(n, 2200, .3, .009, 3, angle=1.57, spread=.25, bend=.1)
    H = ndimage.gaussian_filter(H, .8, mode='wrap')
    c = mix(col('#9c7a3c'), col('#e2c47a'), I * .7 + .3 * norm(fbm(n, 5, 3, 4)))
    c = c * (.55 + .55 * H[..., None])
    return dict(color=c, height=H, rough=.75 + .2 * (1 - H))


def hay(n=1024):
    H, I = strokes(n, 3000, .14, .007, 8, angle=1.2, spread=1.2, bend=.4)
    H = ndimage.gaussian_filter(H, .8, mode='wrap')
    c = mix(col('#7d6a34'), col('#cdb56a'), I)
    c = mix(c, col('#8a8a48'), ss(.8, .95, I) * .6)
    c = c * (.5 + .6 * H[..., None])
    return dict(color=c, height=H, rough=.85 + .1 * (1 - H))


def parchment(n=512):
    a, b, f = fbm(n, 3, 5, 11), fbm(n, 8, 4, 12), fbm(n, 40, 3, 13, aniso=(1, 3))
    c = mix(col('#e8d6ac'), col('#c9a874'), np.clip(.35 + a * .15 + b * .08, 0, 1))
    c = c * (1 + f[..., None] * .025)
    return dict(color=c, height=norm(b * .6 + f * .5), rough=.7 + .1 * norm(a))


def wax(n=512):
    a = fbm(n, 4, 4, 21, aniso=(3, .6))
    d = ss(.2, 1.4, a)
    c = mix(col('#efe2c0'), col('#dcc79a'), norm(fbm(n, 5, 3, 22)) * .7)
    return dict(color=c, height=ndimage.gaussian_filter(d, 3, mode='wrap'), rough=.35 + .1 * norm(a))


def bone(n=512):
    a, f = fbm(n, 4, 5, 31), fbm(n, 30, 3, 32, aniso=(4, .7))
    d1, d2, i = cells(n, 14, 33, warp=.03)
    crack = (1 - ss(0, .004, d2 - d1)) * ss(.2, .8, fbm(n, 4, 2, 34))
    c = mix(col('#e6dcc2'), col('#b8a47e'), np.clip(.3 + a * .15, 0, 1)) * (1 + f[..., None] * .04)
    c = c * (1 - crack[..., None] * .5)
    return dict(color=c, height=norm(a * .5 + f * .5 - crack * 3), rough=.55 + .2 * norm(a))


def ceramic(n=512):
    x, y = grid(n)
    a = fbm(n, 4, 4, 41)
    rings = np.sin(y * 2 * np.pi * 24 + a * .6)
    d1, d2, i = cells(n, 90, 42, warp=.01)
    cr = 1 - ss(0, .003, d2 - d1)
    c = mix(col('#e9e2d2'), col('#cfc4ac'), np.clip(.3 + a * .12, 0, 1)) * (1 - cr[..., None] * .12)
    return dict(color=c, height=norm(rings * .6 + a * .5 - cr), rough=.18 + .1 * norm(a) + cr * .2)


def terracotta(n=512):
    x, y = grid(n)
    a, f = fbm(n, 4, 5, 51), fbm(n, 60, 2, 52)
    rings = np.sin(y * 2 * np.pi * 18 + a * .8) * .5 + np.sin(y * 2 * np.pi * 47 + a) * .2
    c = mix(col('#b5653c'), col('#8e4a2c'), np.clip(.4 + a * .15, 0, 1)) * (1 + f[..., None] * .05)
    return dict(color=c, height=norm(rings + f * .3 + a * .4), rough=.75 + .15 * norm(f))


def hammered(n, base, dark, seed, count=160, rough=.3):
    d1, d2, i = cells(n, count, seed, warp=.004)
    r = rng(seed).random(count)[i]
    dent = np.clip(d1 * np.sqrt(count), 0, 1.2) ** 2
    a = fbm(n, 5, 5, seed + 1)
    f = fbm(n, 50, 2, seed + 2, aniso=(.3, 3))
    t = np.clip(.3 + a * .07 + (1 - dent) * .12, 0, 1)
    c = mix(col(base), col(dark), t) * (1 + (r[..., None] - .5) * .04 + f[..., None] * .02)
    return dict(color=c, height=norm(dent + a * .2 + f * .05), rough=rough + .12 * t + .03 * f)


def gold(n=512): return hammered(n, '#f2c45a', '#b07a28', 61, 220, .22)
def brass(n=512): return hammered(n, '#d8b060', '#7a6030', 62, 120, .32)
def copper(n=512): return hammered(n, '#d88a60', '#7a4a30', 63, 140, .3)
def iron(n=512): return hammered(n, '#6e6c6a', '#3c3a3a', 64, 180, .45)


def glass(n=512):
    a = fbm(n, 5, 3, 71)
    d1, d2, i = cells(n, 40, 72)
    bub = (1 - ss(.002, .005, d1)) * (rng(3).random(40)[i] > .6)
    return dict(color=np.ones((n, n, 3)) * col('#e4f0ec'), height=norm(a + bub * 2), rough=.06 + .05 * norm(a))


def stained_glass(n=1024):
    r = rng(81)
    k = 9
    pts = np.array([[(i + .5 + r.uniform(-.35, .35)) / k, (j + .5 + r.uniform(-.35, .35)) / k] for i in range(k) for j in range(k)])
    d1, d2, i = cells(n, len(pts), 81, warp=.006, jitter=pts)
    pal = np.array([col(h) for h in ['#b3202a', '#1f4fa8', '#e0a020', '#2a8a4a', '#7a2a90', '#d8602a', '#3a8ac0', '#c8b890']])
    pick = r.choice(len(pal), len(pts), p=[.2, .24, .16, .12, .08, .08, .08, .04])
    a = fbm(n, 12, 4, 82)
    lead = 1 - ss(.004, .008, d2 - d1)
    edge = ss(.0, .03, d2 - d1)
    c = pal[pick][i] * (.75 + .35 * edge[..., None]) * (1 + a[..., None] * .12)
    c = mix(c * .85 + c.mean(-1, keepdims=True) * .15, col('#1c1a1a'), lead)
    return dict(color=c, height=np.clip(lead * .8 + .1 + a * .03, 0, 1), rough=.15 + lead * .5 + a * .03)


def leaf_sheet(n, count, L, W, pal, seed, bg='#1e3010'):
    import cv2
    r = rng(seed)
    C = np.zeros((n, n, 3), np.float32); C[:] = col(bg)
    H = np.zeros((n, n), np.float32)
    t = np.linspace(0, 1, 9)
    prof = np.sin(np.pi * t) ** .8
    for k in range(count):
        x, y = r.random(2) * n
        a = r.random() * 2 * np.pi
        l, w = L * n * r.uniform(.7, 1.3), W * n * r.uniform(.8, 1.2)
        ca, sa = np.cos(a), np.sin(a)
        u = (t - .5) * l
        v = prof * w
        P = np.concatenate([np.stack([u, v], 1), np.stack([u[::-1], -v[::-1]], 1)])
        P = P @ np.array([[ca, sa], [-sa, ca]])
        depth = k / count
        c = pal[r.integers(len(pal))] * (.45 + .7 * depth) * r.uniform(.85, 1.15)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                q = P + [x + ox, y + oy]
                if q.max() < 0 or q[:, 0].min() > n or q[:, 1].min() > n or q.max(0).min() < 0:
                    continue
                qi = q.astype(np.int32)
                cv2.fillPoly(C, [qi], tuple(float(z) for z in c), cv2.LINE_AA)
                cv2.fillPoly(H, [qi], float(.2 + .8 * depth), cv2.LINE_AA)
                half = qi[:9]
                cv2.fillPoly(C, [half], tuple(float(z) for z in c * .85), cv2.LINE_AA)
                cv2.line(C, tuple(qi[0]), tuple(qi[8]), tuple(float(z) for z in np.minimum(c * 1.25, 1)), 1, cv2.LINE_AA)
    return C, ndimage.gaussian_filter(H, 1.2, mode='wrap')


def foliage(n=1024):
    pal = [col(h) for h in ['#4f7a24', '#5d8a2a', '#3f6a20', '#6a8f30', '#46702a']]
    C, H = leaf_sheet(n, 1400, .09, .022, pal, 91)
    return dict(color=C, height=H, rough=.6 + .3 * (1 - H))


def birch_bark(n=1024):
    a = fbm(n, 4, 5, 101, aniso=(.5, 2))
    lent = ss(1.3, 1.8, fbm(n, 14, 2, 102, aniso=(.25, 4)))
    patch = ss(1.0, 1.5, fbm(n, 5, 5, 103, aniso=(.7, 1.6)))
    c = mix(col('#e4e0d6'), col('#b8b0a4'), np.clip(.3 + a * .3, 0, 1))
    c = mix(c, col('#c8a890'), ss(.8, 1.6, fbm(n, 6, 3, 104, aniso=(.4, 2))) * .4)
    dark = np.maximum(lent, patch)
    c = mix(c, col('#2e2a28') * (1 + .3 * fbm(n, 40, 2, 105)[..., None]), dark)
    return dict(color=c, height=norm(a * .3 - lent * 1.5 + patch * fbm(n, 30, 2, 106) - patch * .5), rough=.6 + .3 * dark)


def wicker(n=1024):
    x, y = grid(n)
    k, m = 12, 36
    u, v = x * k, y * m
    ci = np.floor(u)
    over = np.sin(np.pi * u + np.floor(v) * np.pi)
    strand = np.sin(np.pi * (v % 1)) ** .6
    r = rng(111).random(m)[np.floor(v).astype(int) % m]
    f = fbm(n, 30, 2, 112, aniso=(.2, 3))
    H = np.clip(strand * (.55 + .45 * over) + f * .03, 0, 1)
    c = mix(col('#a87840'), col('#c89a58'), r) * (.35 + .75 * H[..., None]) * (1 + f[..., None] * .05)
    return dict(color=c, height=H, rough=.6 + .2 * (1 - H))


def rope(n=512):
    x, y = grid(n)
    s = (x * 4 + y * 4) % 1
    strand = np.sin(np.pi * s) ** .7
    fib = np.sin((x * 4 - y * 8) * 2 * np.pi * 5) * .5 + .5
    f = fbm(n, 20, 3, 121)
    H = np.clip(strand * (.85 + .15 * fib), 0, 1)
    c = mix(col('#8a6c44'), col('#c0a070'), np.clip(.5 + f * .3, 0, 1)) * (.5 + .6 * H[..., None])
    return dict(color=c, height=H, rough=.9 + 0 * H)


def lava_crust(n=1024):
    d1, d2, i = cells(n, 40, 131, warp=.04)
    e1, e2, j = cells(n, 160, 132, warp=.015)
    a = fbm(n, 8, 5, 133)
    crack = np.maximum(1 - ss(0, .02, d2 - d1), (1 - ss(0, .006, e2 - e1)) * .6)
    H = np.clip(ss(0, .05, d2 - d1) * .7 + a * .12 + .15 - crack * .3, 0, 1)
    c = mix(col('#2a2422'), col('#4a403c'), norm(a)) * (.5 + .6 * H[..., None])
    return dict(color=c, height=H, rough=.85 + .1 * norm(a))


def cloth(n=512):
    x, y = grid(n)
    k = 64
    u, v = x * k, y * k
    chk = (np.floor(u) + np.floor(v)) % 2
    w = np.where(chk > 0, np.sin(np.pi * (u % 1)), np.sin(np.pi * (v % 1)))
    a = fbm(n, 4, 4, 141)
    slub = fbm(n, 20, 2, 142, aniso=(.2, 3))
    H = np.clip(w * .7 + .15 + slub * .08 + a * .05, 0, 1)
    c = np.ones((n, n, 3)) * col('#d8d0c4') * (.78 + .25 * H[..., None]) * (1 + a[..., None] * .04)
    return dict(color=c, height=H, rough=.9 + 0 * H)


def planks(n, count, seed, base, dark, gap=.012, rough=.7, along=True):
    """Hand-cut boards running along V."""
    r = rng(seed)
    x, y = grid(n)
    u = x * count
    i = np.floor(u).astype(int) % count
    f = u % 1
    off = r.random(count)[i]
    tone = r.uniform(-1, 1, count)[i]
    grain = fbm(n, 24, 4, seed + 1, aniso=(4, .15))
    broad = fbm(n, 5, 4, seed + 2, aniso=(3, .3))
    g2 = np.zeros_like(grain)
    for k in range(count):
        m = i == k
        g2[m] = np.roll(grain, int(off[m][0] * n), 0)[m]
    edge = np.minimum(f, 1 - f) / count
    wob = fbm(n, 6, 2, seed + 3) * .0015
    seam = ss(gap * .2, gap, edge + wob)
    joint = ss(.002, .008, np.abs(((y + off) % 1) - .5) )
    seam = np.minimum(seam, joint)
    cup = np.sin(np.pi * f) * .15
    H = np.clip(seam * (.75 + cup + g2 * .06 + broad * .05 + tone * .05), 0, 1)
    c = mix(col(base), col(dark), np.clip(.4 + g2 * .22 + broad * .2 + tone * .2, 0, 1))
    c = c * (.3 + .7 * seam[..., None])
    return dict(color=c, height=H, rough=rough + g2 * .06 + (1 - seam) * .2)


def wood_painted(n=1024):
    p = planks(n, 8, 151, '#e8e4dc', '#cfc8bc', rough=.5)
    wear = ss(1.9, 2.3, fbm(n, 10, 4, 152, aniso=(3, .6)) + (1 - p['height']) * .8)
    bare = mix(col('#8a6a4a'), col('#5e4630'), norm(fbm(n, 24, 3, 153, aniso=(4, .2))))
    return dict(color=mix(p['color'], bare * (.4 + .6 * p['height'][..., None]), wear), height=p['height'] - wear * .04, rough=p['rough'] + wear * .3)


def ashlar(n=1024, rows=4, seed=161, base='#e2d8c4', dark='#c4b69c'):
    r = rng(seed)
    x, y = grid(n)
    v = y * rows
    j = np.floor(v).astype(int) % rows
    H = np.zeros((n, n)); T = np.zeros((n, n)); E = np.zeros((n, n))
    for k in range(rows):
        m = j == k
        cuts = np.cumsum(r.uniform(.7, 1.3, 3)); cuts /= cuts[-1]
        o = r.random()
        xx = (x[m] + o) % 1
        idx = np.searchsorted(cuts, xx)
        lo = np.concatenate([[0], cuts[:-1]])[idx]; hi = cuts[idx]
        f = v[m] % 1
        E[m] = np.minimum(np.minimum(xx - lo, hi - xx), np.minimum(f, 1 - f) / rows)
        T[m] = r.uniform(-1, 1, 3)[idx]
    a, fine = fbm(n, 8, 5, seed + 1), fbm(n, 50, 2, seed + 2)
    seam = ss(.002, .012, E + a * .002)
    H = np.clip(seam * (.8 + a * .05 + fine * .02 + T * .06), 0, 1)
    c = mix(col(base), col(dark), np.clip(.4 + a * .25 + T * .25, 0, 1)) * (1 + fine[..., None] * .03)
    c = mix(col('#a89c88'), c, seam)
    return dict(color=c, height=H, rough=.75 + a * .05 + (1 - seam) * .15)
