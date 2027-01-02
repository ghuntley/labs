"""Surfaces, skies and effects for the worlds of Three Body. Writes games/three-body-problem/assets/trisolaris/.
<name>.webp albedo; <name>_n.webp normal X/Y + roughness; <name>_h.webp height, occlusion, mask.
Ground, rock and clouds come from CC0 Poly Haven scans and panoramas, neutralised so that each set can colour them.
Masonry, carvings, alien panelling, the moon, smoke and flame are made here.
  $PY tests/three-body-problem/art/trisolaris_tex.py [name ...]"""
import json, os, sys, math
from urllib import request
import numpy as np, cv2
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

SRC = os.environ.get('AM_PH', '/tmp/am/ph')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets/trisolaris')
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
f32 = np.float32


def get(url, path):
    if not os.path.exists(path):
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=90).read()
        open(path, 'wb').write(b)
    return path


def scan(pid, S=1024):
    files = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
    def fetch(*keys):
        for k in keys:
            if k in files:
                f = files[k]['1k']; f = f.get('jpg') or f.get('png')
                im = Image.open(get(f['url'], f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]))
                a = np.asarray(im).astype(f32)
                a /= 65535 if a.max() > 255 else 255
                return cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)
    g = lambda a: a if a is None or a.ndim == 2 else a[..., 0]
    return dict(c=fetch('Diffuse', 'diff')[..., :3], n=fetch('nor_gl')[..., :3] * 2 - 1, r=g(fetch('Rough', 'rough')), h=g(fetch('Displacement')), ao=g(fetch('AO')))


def save(a, name, q=80, size=None):
    a = np.clip(a, 0, 1).astype(f32)
    if size and size != a.shape[0]: a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)
    Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)


def blur(x, s):
    p = int(s * 3) + 1; x = x.astype(f32)
    pad = ((p, p), (p, p)) + ((0, 0),) * (x.ndim - 2)
    return cv2.GaussianBlur(np.pad(x, pad, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def nrm(h, k=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def fbm(S, seed, beta=1.8, lo=2, hi=1e9):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0; amp[r > hi] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return ((z - z.mean()) / z.std()).astype(f32)


def streak(S, seed, sx, sy):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f)
    amp = 1 / (1 + (fx / sx) ** 2 + (fy / sy) ** 2) ** 1.1; amp[0, 0] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return (z / z.std()).astype(f32)


def cells(S, n, seed, warp=None):
    rng = np.random.default_rng(seed); p = rng.random((n, 2)) * S
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    if warp is not None: x, y = (x + warp[0]) % S, (y + warp[1]) % S
    d, i = cKDTree(p, boxsize=S).query(np.stack([x.ravel(), y.ravel()], 1) % S, 2)
    k = S / np.sqrt(n)
    return (d[:, 0].reshape(S, S) / k).astype(f32), ((d[:, 1] - d[:, 0]).reshape(S, S) / k).astype(f32), i[:, 0].reshape(S, S)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c @ np.float32([.3, .59, .11])
def norm01(h, lo=1, hi=97): a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a), 0, 1).astype(f32)
def cav(h, k=1.6): S = h.shape[0]; return np.clip(1 - np.maximum(blur(h, S / 50) - h, 0) * k - (1 - h) * .2, 0, 1)
def mixn(a, b, k=1.0):
    n = a.copy(); n[..., :2] += b[..., :2] * k; return n / np.linalg.norm(n, axis=-1, keepdims=True)


def pack(name, c, n, r, h, ao=None, mask=None, s2=512):
    ao = cav(h) if ao is None else ao
    save(c, name, 78)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, r]), name + '_n', 78, s2)
    save(np.dstack([h, ao, np.ones_like(h) if mask is None else mask]), name + '_h', 78, s2)


def neutral(c, mean=.6, keep=.25, contrast=1.0):
    l = lum(c); m = l.mean()
    out = l[..., None] + (c - l[..., None]) * keep
    out = out - out.mean((0, 1)) + m
    return np.clip(mean + (out - m) / m * mean * contrast, 0, 1)


# ---------------------------------------------------------------- land
def land():
    """Three natural layers. Each: <n> = albedo (neutral), <n>_n = normal + height in B."""
    for name, pid, con in (('crust', 'mud_cracked_dry_03', 1.0), ('strata', 'marble_cliff_03', 1.0), ('scree', 'rock_boulder_cracked', 1.0)):
        s = scan(pid); c = neutral(s['c'], .62, .35, con)
        h = norm01(s['h'] - blur(s['h'], 90) * .6)
        if s['ao'] is not None: c = c * (.7 + .3 * s['ao'][..., None] / np.percentile(s['ao'], 95))
        save(c, name, 76)
        save(np.dstack([s['n'][..., 0] * .5 + .5, s['n'][..., 1] * .5 + .5, h]), name + '_n', 80, 512)
    # wind-rippled sand over scanned grit
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S
    s = scan('aerial_ground_rock', S); g = lum(s['c']); g = g / g.mean()
    w = fbm(S, 130, 2.6, 1); ph = (y * 14 + x * 3 + w * .5) % 1
    rip = np.where(ph < .7, ph / .7, (1 - ph) / .3); rip = blur(rip, 3) * (.4 + .6 * ss(-1, 1, fbm(S, 131, 2.4, 2)))
    h = norm01(rip + fbm(S, 132, 1.2, 60) * .04 + (g - 1) * .3)
    c = (.64 + (rip - .5) * .1 + (g - 1) * .25 + fbm(S, 133, 1, 80) * .015)[..., None] * np.ones(3, f32)
    n = mixn(nrm(h, 5), s['n'], .3)
    save(c, 'dune', 76); save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h]), 'dune_n', 80, 512)
    # broad variation: R fbm, G ridged, B cell edges
    S = 512
    a = fbm(S, 101, 2.4, 2); w = (fbm(S, 102, 2.2, 3) * 14, fbm(S, 103, 2.2, 3) * 14)
    rid = np.zeros((S, S), f32)
    for i, (lo, k) in enumerate(((3, 1), (7, .5), (15, .25), (31, .12))): rid += k * (1 - np.abs(fbm(S, 110 + i, 2, lo, lo * 3)))
    _, e, _ = cells(S, 70, 120, w)
    save(np.dstack([a * .18 + .5, norm01(rid), ss(0, .12, e)]), 'macro', 82)


# ---------------------------------------------------------------- masonry
def courses(S, rows, seed, wmin=.16, wmax=.34, vary=.25):
    """Tileable ashlar: returns distance to joint (px), block id, and per-block randoms."""
    rng = np.random.default_rng(seed)
    hs = 1 + rng.uniform(-vary, vary, rows); hs = np.round(hs / hs.sum() * S).astype(int); hs[-1] += S - hs.sum()
    D = np.zeros((S, S), f32); I = np.zeros((S, S), int); U = np.zeros((S, S), f32); V = np.zeros((S, S), f32)
    y0 = 0; k = 0
    for h in hs:
        ws = []
        while sum(ws) < S: ws.append(int(rng.uniform(wmin, wmax) * S))
        ws = np.array(ws) * S / sum(ws); edges = np.round(np.concatenate([[0], np.cumsum(ws)])).astype(int)
        off = int(rng.uniform(0, S))
        yy = np.arange(h)[:, None] + .5
        for a, b in zip(edges[:-1], edges[1:]):
            w = b - a; xx = np.arange(w)[None] + .5
            cols = (np.arange(a, b) + off) % S
            D[y0:y0 + h, cols] = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy))
            I[y0:y0 + h, cols] = k; U[y0:y0 + h, cols] = xx / w; V[y0:y0 + h, cols] = yy / h; k += 1
        y0 += h
    return D, I, U, V, rng.random((k, 6)).astype(f32)


def detail(pid, S, I, R):
    """Scan detail shifted per block so that no two blocks match."""
    s = scan(pid, S); y, x = np.mgrid[0:S, 0:S]
    ox = (R[I, 0] * S).astype(int); oy = (R[I, 1] * S).astype(int)
    yy, xx = (y + oy) % S, (x + ox) % S
    return lum(s['c'])[yy, xx], s['n'][yy, xx], s['h'][yy, xx]


def ashlar():
    """Great hewn blocks of the pyramids: 6 m tile, six courses."""
    S = 1024
    D, I, U, V, R = courses(S, 6, 7, .2, .42)
    l, n, h0 = detail('rock_face', S, I, R)
    chip = fbm(S, 201, 1.8, 8) * 5 + fbm(S, 202, 2.4, 3) * 4
    d = D + chip
    bev = ss(2, 16 + R[I, 2] * 14, d)
    # each face bulges and tilts a little
    tilt = (U - .5) * (R[I, 3] - .5) * .25 + (V - .5) * (R[I, 4] - .5) * .25
    face = .72 + R[I, 5] * .16 + tilt + (norm01(h0) - .5) * .14
    h = np.clip(bev * face, 0, 1).astype(f32); h = blur(h, 1.0)
    N = mixn(nrm(h, 9), n, .7)
    tone = .82 + R[I, 1] * .3
    warm = (R[I, 3] - .5)[..., None] * np.float32([.08, 0, -.08])
    grain = (l / l.mean()) ** .8
    st = ss(.8, 2.6, streak(S, 203, 8, 1.5))
    c = (.6 * tone * grain * (.45 + .55 * ss(0, 10, d)) * (1 - st * .1))[..., None] * (1 + warm)
    c = c + (ss(14, 6, d) * ss(2, 6, d) * .05)[..., None]
    pack('ashlar', c, N, np.clip(.82 + (grain - 1) * .3 + (1 - bev) * .1, 0, 1), h, cav(h, 2.2))


def flags_():
    """Worn flagstones."""
    S = 1024
    D, I, U, V, R = courses(S, 4, 11, .2, .36, .15)
    l, n, h0 = detail('rock_face', S, I, R)
    d = D + fbm(S, 211, 1.8, 10) * 2.5
    bev = ss(1.5, 10, d)
    _, e, _ = cells(S, 14, 212, (fbm(S, 213, 2, 4) * 20, fbm(S, 214, 2, 4) * 20))
    crack = (1 - ss(0, .02, e)) * (R[I, 2] > .55)
    h = np.clip(bev * (.8 + R[I, 5] * .12 + (norm01(h0) - .5) * .08) - crack * .3, 0, 1).astype(f32)
    grain = (l / l.mean()) ** .6
    wear = ss(-.5, 1.5, fbm(S, 215, 2.4, 2))
    c = (.58 * (.85 + R[I, 1] * .25) * grain * (.5 + .5 * bev) * (1 - crack * .4) * (1 + wear * .08))[..., None] * (1 + (R[I, 3] - .5)[..., None] * np.float32([.06, 0, -.06]))
    pack('slabs', c, mixn(nrm(blur(h, 1), 6), n, .45), np.clip(.62 - wear * .12 + (1 - bev) * .2, 0, 1), h, cav(h, 2))


def checker():
    """Cathedral and palace floor: polished slabs of two stones."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S * 4
    u, v = (x + y), (x - y)
    i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * S / 4 / 1.41
    dark = ((i + j) % 2).astype(f32)
    w = fbm(S, 221, 2.2, 2)
    vein = 1 - ss(0, .08, np.abs(np.sin((x * .5 + y * .25 + w * .35) * math.pi * 2)))
    vein2 = 1 - ss(0, .05, np.abs(fbm(S, 222, 2.4, 4)))
    cloud = fbm(S, 223, 2.2, 3) * .06
    light = .56 + cloud - vein * .12 - vein2 * .06
    deep = .36 + cloud * .6 + vein * .1 + vein2 * .05
    bev = ss(1, 5, d)
    c = (light * (1 - dark) + deep * dark) * (.5 + .5 * bev)
    c = c[..., None] * np.where(dark[..., None] > 0, np.float32([.95, 1, 1.08]), np.float32([1.04, 1, .94]))
    h = (bev * .9 + .1 * (1 - vein2 * .3)).astype(f32)
    wear = ss(-.5, 1.5, fbm(S, 224, 2.4, 2))
    pack('checker', c, nrm(blur(h, 1), 2.5), np.clip(.4 + wear * .25 + (1 - bev) * .4, 0, 1), h, cav(h))


def canvas(S, bg=0):
    im = Image.new('L', (S, S), bg); return im, ImageDraw.Draw(im)


def arr(im): return np.asarray(im).astype(f32) / 255


def fret(d, x, y, s, w, fill=255):
    """A squared thunder spiral (leiwen)."""
    p = [(0, 1), (0, 0), (1, 0), (1, .8), (.25, .8), (.25, .25), (.75, .25), (.75, .55), (.5, .55), (.5, .45)]
    d.line([(x + a * s, y + b * s) for a, b in p], fill=fill, width=w, joint='curve')


def frieze():
    """Carved bands, 1024 square in four rows: thunder fret, taotie masks, trigrams, dentils and scales."""
    S = 1024; im, d = canvas(S, 60)
    # row 0: fret
    d.rectangle([0, 0, S, 22], 230); d.rectangle([0, 234, S, 256], 230)
    for i in range(8):
        x = i * 128; fret(d, x + 14, 78, 100, 14, 220)
        for k in range(4): d.ellipse([x + 10 + k * 32, 40, x + 26 + k * 32, 56], 220); d.ellipse([x + 10 + k * 32, 200, x + 26 + k * 32, 216], 220)
    # row 1: taotie masks
    y = 256; d.rectangle([0, y, S, y + 16], 230); d.rectangle([0, y + 240, S, y + 256], 230)
    for m in range(2):
        cx = m * 512 + 256
        d.rectangle([cx - 9, y + 30, cx + 9, y + 226], 245)
        for s in (1, -1):
            P = lambda a, b: (cx + s * a, y + b)
            d.polygon([P(20, 60), P(150, 70), P(190, 120), P(170, 200), P(90, 215), P(60, 180), P(20, 190)], 150)
            ex, ey = P(85, 135); d.ellipse([ex - 34, ey - 24, ex + 34, ey + 24], 235); d.ellipse([ex - 13, ey - 13, ex + 13, ey + 13], 90)
            d.line([P(40, 100), P(90, 92), P(140, 108)], 230, 12)
            d.line([P(60, 62), P(70, 36), P(170, 34), P(215, 60), P(215, 110), P(200, 110)], 215, 14, joint='curve')
            d.line([P(30, 205), P(60, 225), P(150, 228)], 210, 10)
            d.line([P(200, 140), P(240, 140), P(240, 220), P(205, 220), P(205, 170), P(222, 170)], 200, 9)
            d.line([P(120, 170), P(150, 160), P(150, 190), P(125, 190)], 215, 8)
    # row 2: trigrams in roundels between suns
    y = 512; d.rectangle([0, y, S, y + 18], 230); d.rectangle([0, y + 238, S, y + 256], 230)
    for i in range(4):
        cx, cy = i * 256 + 128, y + 128
        d.ellipse([cx - 100, cy - 100, cx + 100, cy + 100], 220); d.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], 70)
        code = [7, 2, 5, 0][i]
        for b in range(3):
            by = cy - 48 + b * 38
            if code >> b & 1: d.rectangle([cx - 52, by, cx + 52, by + 22], 235)
            else: d.rectangle([cx - 52, by, cx - 10, by + 22], 235); d.rectangle([cx + 10, by, cx + 52, by + 22], 235)
        for o in (-S, 0, S):
            bx = i * 256 + o
            d.polygon([(bx, cy - 70), (bx + 24, cy), (bx, cy + 70), (bx - 24, cy)], 200)
    # row 3: dentils over scales
    y = 768; d.rectangle([0, y, S, y + 20], 240)
    for i in range(16): d.rectangle([i * 64 + 10, y + 30, i * 64 + 50, y + 90], 225)
    d.rectangle([0, y + 100, S, y + 116], 240)
    for r in range(3):
        for i in range(-1, 17):
            cx, cy = i * 64 + (r % 2) * 32, y + 130 + r * 36
            d.pieslice([cx - 32, cy - 40, cx + 32, cy + 40], 0, 180, 200 - r * 10); d.pieslice([cx - 22, cy - 30, cx + 22, cy + 30], 0, 180, 120)
    d.rectangle([0, y + 240, S, S], 240)
    h = arr(im); s = scan('rock_face', S)
    wear = fbm(S, 231, 2.0, 6)
    h = np.clip(blur(h, 2.2) - np.maximum(wear - 1.2, 0) * .25 + (norm01(s['h']) - .5) * .1, 0, 1)
    l = lum(s['c']); grain = (l / l.mean()) ** .6
    c = (.62 * grain * (.45 + .55 * ss(.2, .9, h)))[..., None] * np.ones(3, f32)
    pack('frieze', c, mixn(nrm(blur(h, 1.2), 8), s['n'], .35), np.clip(.85 - h * .15, 0, 1), h, cav(h, 2))


def glyphs():
    """Columns of small invented seal-script signs incised in a slab."""
    S = 1024; im, d = canvas(S, 255); rng = np.random.default_rng(5); C = 64
    for col in range(16):
        x0 = col * C; d.line([(x0, 0), (x0, S)], 150, 2)
        for row in range(16):
            cx, cy = x0 + 32, row * C + 32; kind = rng.integers(0, 6); w = 4
            if kind == 0: d.ellipse([cx - 13, cy - 15, cx + 13, cy + 11], outline=0, width=w); d.ellipse([cx - 3, cy - 5, cx + 3, cy + 1], 0)
            elif kind == 1: d.arc([cx - 17, cy - 14, cx + 17, cy + 20], 180, 360, 0, w); d.line([(cx - 17, cy + 3), (cx + 17, cy + 3)], 0, w)
            elif kind == 2: d.line([(cx, cy - 19), (cx, cy + 19)], 0, w); d.arc([cx - 14, cy - 30, cx + 14, cy], 0, 180, 0, w)
            elif kind == 3: d.rounded_rectangle([cx - 12, cy - 16, cx + 12, cy + 15], 6, outline=0, width=w)
            elif kind == 4:
                for k in (-1, 0, 1): d.line([(cx - 16 + t * 4, cy + k * 10 + 4 * math.sin(t)) for t in range(9)], 0, 3)
            else: d.polygon([(cx, cy - 18), (cx + 15, cy + 12), (cx - 15, cy + 12)], outline=0, width=w)
            for _ in range(2):
                a = (cx + int(rng.integers(-2, 3)) * 7, cy + int(rng.integers(-2, 3)) * 8); L = int(rng.choice([-1, 1])) * 12
                d.line([a, (a[0] + L, a[1]) if rng.random() < .5 else (a[0], a[1] + L)], 0, 3)
    s = scan('rock_face', S); l = lum(s['c'])
    h = np.clip(blur(arr(im), 1.2) * .5 + .4 + (norm01(s['h']) - .5) * .15, 0, 1)
    c = (.6 * (l / l.mean()) ** .6 * (.62 + .38 * ss(.45, .85, h)))[..., None] * np.ones(3, f32)
    pack('glyphs', c, mixn(nrm(h, 5), s['n'], .4), np.full_like(h, .8), h, cav(h, 1.5))


# ---------------------------------------------------------------- Trisolaris
def _splits(S, seed, depth=5, lo=.12):
    """Irregular machined panels: distance to the nearest seam in px, panel id, and coords within the panel."""
    rng = np.random.default_rng(seed); rects = []
    def cut(x, y, w, h, k):
        if k == 0 or (max(w, h) < lo * 2 and rng.random() < .7) or max(w, h) < lo * 1.2: rects.append((x, y, w, h)); return
        t = rng.uniform(.3, .7)
        if w > h * rng.uniform(.7, 1.4): cut(x, y, w * t, h, k - 1); cut(x + w * t, y, w * (1 - t), h, k - 1)
        else: cut(x, y, w, h * t, k - 1); cut(x, y + h * t, w, h * (1 - t), k - 1)
    cut(0, 0, 1, 1, depth)
    D = np.zeros((S, S), f32); I = np.zeros((S, S), int); U = np.zeros((S, S), f32); V = np.zeros((S, S), f32); A = []
    for i, (x, y, w, h) in enumerate(rects):
        x0, y0, x1, y1 = [int(round(q * S)) for q in (x, y, x + w, y + h)]
        yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0].astype(f32) + .5; W, H = x1 - x0, y1 - y0
        D[y0:y1, x0:x1] = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); I[y0:y1, x0:x1] = i
        U[y0:y1, x0:x1] = xx; V[y0:y1, x0:x1] = yy; A.append((W, H))
    A = np.float32(A)
    return D, I, U, V, A[I, 0], A[I, 1], rng.random((len(rects), 6)).astype(f32)[I]


def _scratches(S, seed, n=160):
    rng = np.random.default_rng(seed); im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y, a, L = rng.uniform(0, S), rng.uniform(0, S), rng.normal(.3, .5), rng.uniform(10, 90)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): d.line([(x + ox, y + oy), (x + ox + math.cos(a) * L, y + oy + math.sin(a) * L)], fill=int(rng.uniform(60, 255)))
    return np.asarray(im).astype(f32) / 255


def _grime(seed, S):
    l = fbm(S, seed, 2.0, 6) * .7 + fbm(S, seed + 1, 1.2, 40) * .4; return (l / l.std()).astype(f32)


def alloy():
    """Hull plating of Trisolaris: fitted panels of brushed alloy with chamfered seams, vents, fasteners and a few lit slits."""
    S = 1024; D, I, U, V, W, H, R = _splits(S, 31, 5, .16)
    bev = ss(1, 6, D); kind = R[..., 0]
    inset = (1 - ss(1, 3, np.abs(D - 16))) * (kind > .55)
    vent = ((kind < .16) & (D > 22)).astype(f32); slats = (np.sin(V * math.pi / 5) * .5 + .5)
    cx, cy = np.minimum(U, W - U) - 10, np.minimum(V, H - V) - 10; bolt = 1 - ss(2, 4, np.hypot(cx, cy))
    ribs = ((kind > .3) & (kind < .42) & (D > 14)) * (np.sin((U + V) * math.pi / 9) * .5 + .5)
    h = bev * (.8 + R[..., 1] * .15) - inset * .25 - vent * (.5 - slats * .3) - ribs * .12 + bolt * .1
    h = np.clip(h, 0, 1).astype(f32)
    brush = streak(S, 301, 1.5, 80) * .02; g = _grime(330, S); sc = _scratches(S, 302)
    wear = (1 - ss(4, 14, D)) * ss(2, 5, D) * ss(-.2, 1.2, fbm(S, 303, 1.6, 12))
    c = (.5 + (R[..., 1] - .5) * .14 + brush + g * .025) * (.3 + .7 * bev) * (1 - inset * .4) * (1 - vent * .6) * (1 - ribs * .2)
    c = c + wear * .12 + sc * .05 + bolt * .1
    c = c[..., None] * np.float32([.97, 1, 1.04])
    slit = ((R[..., 2] > .8) & (np.abs(V - H / 2) < 2.5) & (D > 30)).astype(f32)
    dots = ((R[..., 2] < .08) & (np.hypot((U % 14) - 7, V - 30) < 3) & (U > 24) & (U < 90)).astype(f32)
    pack('alloy', c, nrm(blur(h, .8), 4), np.clip(.34 + R[..., 3] * .2 + brush * 3 + g * .05 + (1 - bev) * .3 - wear * .1, 0, 1), h, cav(h), np.maximum(slit, dots))


def deck():
    """Floor of large fitted plates: some smooth and scuffed, some finely ribbed for grip."""
    S = 1024; D, I, U, V, W, H, R = _splits(S, 41, 4, .25)
    bev = ss(1, 5, D); grip = ((R[..., 0] < .3) & (D > 26)).astype(f32)
    tread = grip * ((np.sin((U + V) * .7) * np.sin((U - V) * .7)) * .5 + .5)
    g = _grime(340, S); sc = _scratches(S, 311, 300); smudge = fbm(S, 312, 2.2, 3)
    cx, cy = np.minimum(U, W - U) - 14, np.minimum(V, H - V) - 14; bolt = 1 - ss(3, 5, np.hypot(cx, cy))
    h = np.clip(bev * .85 - grip * .1 + tread * .12 + bolt * .08, 0, 1).astype(f32)
    c = ((.42 + R[..., 1] * .07 + g * .025 + smudge * .015) * (.45 + .55 * bev) * (1 - grip * .15) + sc * .04 + bolt * .08)[..., None] * np.float32([.97, 1, 1.04])
    pack('deck', c, nrm(blur(h, .8), 2.5), np.clip(.36 + R[..., 3] * .12 + smudge * .06 + g * .04 + grip * .2 - sc * .1 + (1 - bev) * .3, 0, 1), h, cav(h))


def machined():
    """Fine-grained machined metal for fittings: brushed, faintly mottled, with hairline scratches."""
    S = 512; brush = streak(S, 321, 1.2, 60); g = _grime(350, S); sc = _scratches(S, 322, 80); mot = fbm(S, 323, 2.4, 2)
    h = np.clip(.5 + brush * .02 + g * .03 - sc * .2, 0, 1).astype(f32)
    c = (.62 + brush * .012 + g * .015 + mot * .02 + sc * .05)[..., None] * np.ones(3, f32)
    pack('machined', c, nrm(h, 2), np.clip(.36 + brush * .04 + g * .06 + mot * .06 - sc * .12, 0, 1), h, np.ones_like(h))


# ---------------------------------------------------------------- sky
def moon():
    """The torn companion of Trisolaris: R albedo, G/B slope. Folded ranges like wood grain, a great rift."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1
    w1, w2 = fbm(S, 401, 2.6, 1), fbm(S, 402, 2.6, 1)
    flow = x * 1.3 + y * .6 + w1 * .45 + w2 * .2
    grain = np.zeros_like(x)
    for k, a in ((5, 1), (11, .6), (23, .35), (47, .2)): grain += a * (1 - np.abs(np.sin(flow * k + fbm(S, 410 + k, 2, 3) * .5))) ** 3
    land_ = ss(-.6, .5, fbm(S, 403, 2.6, 1))
    rid = np.zeros_like(x)
    for i, (lo, a) in enumerate(((4, 1), (9, .55), (19, .3), (40, .16), (80, .08))): rid += a * (1 - np.abs(fbm(S, 420 + i, 2, lo, lo * 2.5)))
    h = (grain * .5 + rid * .5) * (.25 + land_ * .9)
    # rift
    rift = np.abs(y - .25 * np.sin(x * 2.2) - .15 - x * .35 + fbm(S, 404, 2, 4) * .03)
    h -= (1 - ss(0, .05, rift)) * 1.2
    rng = np.random.default_rng(8)
    for _ in range(90):
        cx, cy = rng.uniform(-1, 1, 2); r = .012 + rng.random() ** 4 * .12
        q = np.hypot(x - cx, y - cy) / r
        h += (np.where(q < 1, (q * q - 1) * .8, 0) + np.exp(-((q - 1) / .18) ** 2) * .35) * min(1, r * 25)
    h = h.astype(f32)
    alb = .5 + land_ * .22 + (h - h.mean()) * .12 + fbm(S, 405, 1.8, 8) * .04 - (1 - ss(0, .04, rift)) * .25
    n = nrm(cv2.GaussianBlur(h, (0, 0), 1.0), 5)
    save(np.dstack([alb, n[..., 0] * .5 + .5, n[..., 1] * .5 + .5]), 'moon', 85)


def skyfx():
    """R billows, G wisps, B granulation."""
    S = 512
    w = (fbm(S, 501, 2.2, 2) * 30, fbm(S, 502, 2.2, 2) * 30)
    b = np.zeros((S, S), f32)
    for i, (n, a) in enumerate(((24, 1), (90, .55), (360, .3), (1400, .15))):
        c, _, _ = cells(S, n, 510 + i, (w[0] * a, w[1] * a)); b += a * (1 - np.clip(c, 0, 1.2))
    b = b / b.std() * .6 + fbm(S, 503, 2.6, 2) * .8; b = (b - b.mean()) / b.std()
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    wisp = cv2.remap(np.tile(streak(S, 504, 1.5, 10), (1, 1)), (x + w[0] * 1.5) % S, (y + w[1] * 1.5) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    wisp = wisp + fbm(S, 505, 2, 6) * .5
    c, e, _ = cells(S, 500, 506, (fbm(S, 507, 2, 8) * 4, fbm(S, 508, 2, 8) * 4))
    g = ss(0, .35, e) * (.7 + .3 * (1 - c)) + fbm(S, 509, 2, 4) * .15
    save(np.dstack([b * .17 + .5, wisp / wisp.std() * .17 + .5, g]), 'skyfx', 85)


CLOUDS = ('kloofendal_48d_partly_cloudy_puresky', 'farm_field_puresky')


def wblur(x, s):
    p = int(s * 3) + 1
    return cv2.GaussianBlur(np.pad(x.astype(f32), ((0, 0), (p, p)), mode='wrap'), (0, 0), s, borderType=cv2.BORDER_REFLECT)[:, p:-p]


def cloud_layer(pid, heavy=False, W=4096):
    """One photographed sky above the horizon, its sun at u = .5: R cover, G shading, B broad mass."""
    files = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
    a = cv2.imread(get(files['hdri']['4k']['hdr']['url'], f'{SRC}/{pid}_4k.hdr'), cv2.IMREAD_UNCHANGED)[..., ::-1]
    a = cv2.resize(a[:a.shape[0] // 2], (W, W // 4), interpolation=cv2.INTER_AREA).astype(f32)
    H = W // 4; LUM = np.float32([.2126, .7152, .0722])
    L = a @ LUM; med = np.median(L)
    a = a * np.minimum(1, med * 12 / np.maximum(L, 1e-6))[..., None]
    sy, sx = np.unravel_index(cv2.GaussianBlur(np.minimum(L, med * 2000), (0, 0), 4).argmax(), L.shape)
    a = np.roll(a, W // 2 - sx, 1); L = a @ LUM
    # cloud is greyer than the clear sky around it
    q = a[..., 0] / np.maximum(a[..., 2], 1e-6)
    small = cv2.resize(q, (512, 128), interpolation=cv2.INTER_AREA)
    from scipy.ndimage import percentile_filter
    clear = percentile_filter(np.pad(small, ((0, 0), (60, 60)), mode='wrap'), 8, size=(9, 121), mode='nearest')[:, 60:-60]
    clear = cv2.GaussianBlur(np.pad(clear, ((0, 0), (60, 60)), mode='wrap'), (0, 0), 12)[:, 60:-60]
    clear = np.minimum(clear, np.percentile(small, 30, axis=1, keepdims=True) + .05)
    clear = cv2.resize(clear, (W, H), interpolation=cv2.INTER_CUBIC)
    full = max(np.percentile(q, 97), .8)
    if heavy:  # too little open sky to measure it nearby
        clear = np.minimum(clear, np.percentile(q, 3) + .04 + .12 * ss(.6, 1, np.linspace(0, 1, H))[:, None])
    cover = np.clip((q - clear - .03) / np.maximum(full - clear - .03, .08), 0, 1)
    cover = ss(.02, .55 if heavy else .8, cover)
    # the glare about the sun is no cloud
    el = (1 - (np.arange(H) + .5) / H)[:, None] * math.pi / 2; az = ((np.arange(W) + .5) / W - .5)[None] * math.tau
    se = (1 - (sy + .5) / H) * math.pi / 2
    ang = np.arccos(np.clip(np.sin(el) * math.sin(se) + np.cos(el) * math.cos(se) * np.cos(az), -1, 1))
    cover = cover * (1 if heavy else ss(.06, .3, ang)) * ss(0, .05, el)
    # shading with the broad falloff of the light taken out
    lg = np.log2(np.maximum(L, 1e-4)); w = cover + 1e-3
    broad = wblur(lg * w, W / 40) / wblur(w, W / 40)
    rel = lg - .75 * broad - .25 * np.average(lg, weights=w)
    sel = cover > .5; lo, hi = np.percentile(rel[sel], (2, 98))
    shade = np.clip((rel - lo) / (hi - lo), 0, 1)
    fill = wblur(shade * w, 24) / wblur(w, 24)
    shade = shade * ss(.1, .5, cover) + fill * (1 - ss(.1, .5, cover))
    mass = wblur(cover, W / 160) * .6 + wblur(cover, W / 50) * .4
    mass = np.clip(mass / np.percentile(mass, 99), 0, 1)
    return np.dstack([cover, shade, mass]).astype(f32)


def clouds():
    """Two photographed cloud decks stacked, scattered above heavy."""
    save(np.vstack([cloud_layer(p, i == 1) for i, p in enumerate(CLOUDS)]), 'clouds', 88)


# ---------------------------------------------------------------- effects
def smoke():
    """2x2 billowing puffs: R density, G/B the way the surface leans, for lighting in the shader."""
    P = 256; out = np.zeros((P * 2, P * 2, 3), f32)
    y, x = (np.mgrid[0:P, 0:P] + .5) / P * 2 - 1
    for i in range(4):
        rng = np.random.default_rng(600 + i); H = np.zeros((P, P), f32)
        for k in range(46):
            a = rng.uniform(0, 6.283); r = rng.uniform(0, .55) ** 1.0 if k else 0
            s = (.42 if k == 0 else rng.uniform(.12, .3)) * (1 - r * .5)
            cx, cy = math.cos(a) * r, math.sin(a) * r
            q = np.clip(1 - ((x - cx) ** 2 + (y - cy) ** 2) / s ** 2, 0, 1)
            H = np.maximum(H, np.sqrt(q) * s * (1.6 - r))
        w1, w2 = fbm(P, 610 + i, 1.8, 3), fbm(P, 620 + i, 1.8, 3)
        yy, xx = np.mgrid[0:P, 0:P].astype(f32)
        H = cv2.remap(H, xx + w1 * 7, yy + w2 * 7, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
        H = np.clip(H / H.max() + fbm(P, 630 + i, 1.6, 8) * .05 * (H > .02), 0, 1)
        rad = np.hypot(x, y)
        dens = ss(0, .8, cv2.GaussianBlur(H, (0, 0), 2.5)) * ss(1, .75, rad)
        gy, gx = np.gradient(cv2.GaussianBlur(H, (0, 0), 5))
        nx, ny = np.clip(-gx * 25 + x * .6, -1, 1), np.clip(-gy * 25 + y * .6, -1, 1)
        out[(i // 2) * P:(i // 2 + 1) * P, (i % 2) * P:(i % 2 + 1) * P] = np.dstack([dens, nx * .5 + .5, ny * .5 + .5])
    save(out, 'smoke', 85)


def flame():
    """Tileable turbulence for fire: R licking tongues, G fine licks, B broad sway."""
    S = 256
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    w1, w2 = fbm(S, 701, 2.6, 2, 12), fbm(S, 702, 2.6, 2, 12)
    def lick(seed, sx, sy, k, hi):
        t = streak(S, seed, sx, sy); t = blur(t, hi); t /= t.std()
        t = cv2.remap(t, (x + w1 * k) % S, (y + w2 * k) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        return (t - t.mean()) / t.std()
    a = lick(703, 5, 1.6, 9, 3.0) * .8 + fbm(S, 704, 2.6, 3, 24) * .5
    b = lick(705, 11, 4, 6, 1.6) * .8 + fbm(S, 706, 2.4, 8, 48) * .4
    a /= a.std(); b /= b.std()
    save(np.dstack([a * .18 + .5, b * .18 + .5, w1 * .18 + .5]), 'flame', 88)


def savew(a, name, q=82):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)


def glass():
    """Stained glass: two lancets on the left, a rose on the right. 1024 x 512."""
    K = 2; W, H = 1024 * K, 512 * K; im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im); rng = np.random.default_rng(12)
    pal = [(150, 28, 30), (30, 52, 140), (196, 140, 40), (34, 100, 70), (90, 40, 120), (200, 190, 160), (40, 110, 150)]
    jit = lambda c, k=1: tuple(int(np.clip(v * k * rng.uniform(.75, 1.15), 0, 255)) for v in c)
    lead = (12, 10, 10)
    for L in range(2):
        x0 = L * 256 * K; w = 256 * K; main, alt = (pal[1], pal[0]) if L == 0 else (pal[0], pal[1])
        s = 32 * K
        for j in range(-1, 18):
            for i in range(-1, 10):
                cx, cy = x0 + i * s + (j % 2) * s // 2, j * s
                d.polygon([(cx, cy - s), (cx + s // 2, cy), (cx, cy + s), (cx - s // 2, cy)], jit(main, .7), lead, 3 * K)
        d.rectangle([x0, 0, x0 + w, H], outline=None)
        for j in range(16):
            for xx in (x0, x0 + w - 22 * K): d.rectangle([xx, j * 32 * K, xx + 22 * K, j * 32 * K + 32 * K], jit(pal[2] if j % 2 else alt), lead, 3 * K)
        cx = x0 + w // 2
        for m, cy in enumerate((150 * K, 290 * K, 425 * K)):
            r = 78 * K
            for k in range(12): d.pieslice([cx - r, cy - r, cx + r, cy + r], k * 30, k * 30 + 30, jit(alt if k % 2 else pal[2], .9), lead, 3 * K)
            r2 = 52 * K; d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], jit(pal[5], .8), lead, 4 * K)
            if (m + L) % 3 == 0:
                for k in range(3):
                    a = k * 2.094 - 1.57; ox, oy = cx + math.cos(a) * 24 * K, cy + math.sin(a) * 24 * K
                    d.ellipse([ox - 17 * K, oy - 17 * K, ox + 17 * K, oy + 17 * K], jit([pal[2], pal[0], (220, 110, 30)][k]), lead, 3 * K)
            elif (m + L) % 3 == 1:
                d.polygon([(cx, cy - 40 * K), (cx + 38 * K, cy + 28 * K), (cx - 38 * K, cy + 28 * K)], jit(pal[2]), lead, 3 * K); d.line([(cx, cy - 40 * K), (cx + 10 * K, cy + 28 * K)], lead, 3 * K)
            else:
                d.ellipse([cx - 30 * K, cy - 30 * K, cx + 30 * K, cy + 30 * K], jit(pal[6]), lead, 3 * K); d.ellipse([cx - 14 * K, cy - 32 * K, cx + 38 * K, cy + 24 * K], jit(pal[5], .8), lead, 3 * K)
        for j in range(1, 8): d.line([(x0, j * 64 * K + 20 * K), (x0 + w, j * 64 * K + 20 * K)], lead, 4 * K)
    cx, cy = 768 * K, 256 * K
    def ring(r0, r1, n, cols, off=0):
        for k in range(n):
            a0, a1 = (k + off) / n * math.tau, (k + 1 + off) / n * math.tau
            pts = [(cx + math.cos(a0 + (a1 - a0) * t / 4) * r1, cy + math.sin(a0 + (a1 - a0) * t / 4) * r1) for t in range(5)] + [(cx + math.cos(a1 - (a1 - a0) * t / 4) * r0, cy + math.sin(a1 - (a1 - a0) * t / 4) * r0) for t in range(5)]
            d.polygon(pts, jit(cols[k % len(cols)]), lead, 3 * K)
    ring(0, 60 * K, 12, [pal[2], (220, 120, 30)]); ring(60 * K, 110 * K, 12, [pal[0], pal[1]], .5); ring(110 * K, 150 * K, 24, [pal[1], pal[6], pal[1], pal[4]])
    ring(150 * K, 205 * K, 24, [pal[0], pal[1]]); ring(205 * K, 256 * K, 48, [pal[1], pal[2], pal[3], pal[2]])
    for k in range(12):
        a = k / 12 * math.tau; ox, oy = cx + math.cos(a) * 178 * K, cy + math.sin(a) * 178 * K
        d.ellipse([ox - 22 * K, oy - 22 * K, ox + 22 * K, oy + 22 * K], jit(pal[5], .85), lead, 3 * K); d.ellipse([ox - 10 * K, oy - 10 * K, ox + 10 * K, oy + 10 * K], jit(pal[k % 3]), lead, 2 * K)
    for k in range(3):
        a = k * 2.094 - 1.57; ox, oy = cx + math.cos(a) * 26 * K, cy + math.sin(a) * 26 * K; d.ellipse([ox - 18 * K, oy - 18 * K, ox + 18 * K, oy + 18 * K], (250, 220, 150), lead, 3 * K)
    a = np.asarray(im.resize((1024, 512), Image.LANCZOS)).astype(f32) / 255
    n = np.tile(fbm(512, 801, 1.8, 6), (1, 2)); g = np.tile(fbm(512, 802, 2.6, 2), (1, 2))
    savew(a * np.clip(.85 + n[..., None] * .12 + g[..., None] * .12, .4, 1.3), 'glass')


def wheel():
    """King Wen's calendar wheel: yin and yang inside the sixty-four hexagrams. Cut lines in a height field."""
    S = 1024; K = 2; im = Image.new('L', (S * K, S * K), 0); d = ImageDraw.Draw(im); c = S * K / 2
    P = lambda r, a: (c + math.cos(a) * r * K, c + math.sin(a) * r * K)
    for r, w in ((500, 8), (470, 4), (300, 6), (285, 3), (170, 6)): d.ellipse([c - r * K, c - r * K, c + r * K, c + r * K], outline=255, width=w * K)
    for i in range(64):
        a = i / 64 * math.tau; code = (i * 37 + 11) % 64
        for b in range(6):
            r = 318 + b * 24; hw = .036
            segs = [(-hw, hw)] if code >> b & 1 else [(-hw, -.008), (.008, hw)]
            for s0, s1 in segs: d.polygon([P(r, a + s0), P(r, a + s1), P(r + 13, a + s1), P(r + 13, a + s0)], 255)
        d.line([P(474, a), P(496 if i % 8 == 0 else 484, a)], 255, 3 * K)
    for i in range(8):
        a = i / 8 * math.tau
        for b in range(3):
            r = 195 + b * 28; hw = .2
            for s0, s1 in ([(-hw, hw)] if (i >> b) & 1 else [(-hw, -.04), (.04, hw)]): d.polygon([P(r, a + s0), P(r, a + s1), P(r + 16, a + s1), P(r + 16, a + s0)], 255)
    R = 150 * K
    d.pieslice([c - R, c - R, c + R, c + R], 90, 270, 255); d.ellipse([c - R / 2, c - R, c + R / 2, c], 255); d.ellipse([c - R / 2, c, c + R / 2, c + R], 0)
    d.ellipse([c - R / 7, c - R / 2 - R / 7, c + R / 7, c - R / 2 + R / 7], 0); d.ellipse([c - R / 7, c + R / 2 - R / 7, c + R / 7, c + R / 2 + R / 7], 255)
    d.ellipse([c - R, c - R, c + R, c + R], outline=255, width=5 * K)
    m = arr(im.resize((S, S), Image.LANCZOS))
    s = scan('rock_face', S); l = lum(s['c']); g = (l / l.mean()) ** .6
    h = np.clip(.8 - blur(m, 1.5) * .6 + (norm01(s['h']) - .5) * .12, 0, 1)
    col = (.5 * g)[..., None] * (1 - m[..., None]) + m[..., None] * np.float32([.78, .6, .32]) * (.8 + .2 * g[..., None])
    pack('wheel', col, mixn(nrm(h, 5), s['n'], .3), .8 - m * .45, h, cav(h), m)


def _taper(d, pts, w0, w1, fill=255):
    """A brush stroke along pts, thinning from w0 to w1."""
    pts = np.asarray(pts, float); n = len(pts)
    for i in range(n - 1):
        w = w0 + (w1 - w0) * i / max(n - 2, 1)
        d.line([tuple(pts[i]), tuple(pts[i + 1])], fill=fill, width=max(1, int(w)))
        x, y = pts[i + 1]; d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=fill)


def _curl(cx, cy, r, a0=0, turns=1.6, s=1, n=60):
    t = np.linspace(0, 1, n); a = a0 + s * t * turns * math.tau; rr = r * (1 - t * .88)
    return np.stack([cx + np.cos(a) * rr, cy + np.sin(a) * rr], 1)


def _cloud(d, cx, cy, r, s=1, fill=255):
    """An auspicious cloud: three curls on a trailing tail."""
    for ox, oy, k, sg in ((0, 0, 1, 1), (-1.1, .45, .65, -1), (1.05, .5, .6, 1)):
        _taper(d, _curl(cx + ox * r * s, cy + oy * r, r * k, math.pi / 2, 1.5, sg * s), r * .3 * k, r * .08, fill)
    t = np.linspace(0, 1, 30)
    _taper(d, np.stack([cx + s * t * r * 3.2, cy + r + np.sin(t * 5) * r * .18], 1), r * .28, r * .04, fill)


def _dragon(d, e, cx, cy, R):
    """A coiled dragon in a roundel; d gold thread, e cut lines."""
    t = np.linspace(0, 1, 160); a = -1.2 + t * 5.0; rr = R * (.78 - .5 * t) + np.sin(t * 18) * R * .05
    P = np.stack([cx + np.cos(a) * rr, cy + np.sin(a) * rr], 1)
    _taper(d, P, R * .3, R * .04)
    for i in range(6, 130, 5):  # scales and dorsal spines
        (x, y), (x2, y2) = P[i], P[i + 1]; w = R * (.3 - .26 * i / 160)
        nx, ny = (y2 - y), -(x2 - x); l = math.hypot(nx, ny) or 1; nx, ny = nx / l, ny / l
        e.arc([x - w * .35, y - w * .35, x + w * .35, y + w * .35], 0, 200, fill=255, width=max(2, int(R * .018)))
        d.polygon([(x - nx * w * .4, y - ny * w * .4), (x2 - nx * w * .4 + (x2 - x) * 3, y2 - ny * w * .4 + (y2 - y) * 3), (x - nx * w * .85, y - ny * w * .85)], fill=255)
    for i in (30, 70, 105):  # legs and claws
        x, y = P[i]; ox, oy = x - cx, y - cy; l = math.hypot(ox, oy); ox, oy = ox / l, oy / l
        k = (x + ox * R * .22 - oy * R * .1, y + oy * R * .22 + ox * R * .1); f = (x + ox * R * .3 + oy * R * .12, y + oy * R * .3 - ox * R * .12)
        _taper(d, [(x, y), k, f], R * .12, R * .06)
        for c in (-1, 0, 1): _taper(d, [f, (f[0] + (ox + oy * c) * R * .09, f[1] + (oy - ox * c) * R * .09)], R * .04, R * .01)
    x, y = P[0]; hx, hy = x - R * .12, y + R * .02  # head
    d.ellipse([hx - R * .2, hy - R * .17, hx + R * .2, hy + R * .17], fill=255)
    d.polygon([(hx, hy - R * .12), (hx - R * .45, hy - R * .02), (hx - R * .42, hy + R * .06), (hx - R * .1, hy + R * .08)], fill=255)
    d.polygon([(hx, hy + R * .08), (hx - R * .36, hy + R * .2), (hx - R * .05, hy + R * .18)], fill=255)
    e.ellipse([hx - R * .1, hy - R * .09, hx - R * .02, hy - R * .02], fill=255)
    for c in (0, 1): _taper(d, [(hx + R * .05, hy - R * .12), (hx + R * (.2 + c * .1), hy - R * (.3 - c * .08)), (hx + R * (.35 + c * .05), hy - R * (.34 - c * .14))], R * .06, R * .015)
    _taper(d, _curl(hx - R * .42, hy + R * .12, R * .14, -1.6, 1.1, -1), R * .03, R * .01)


def banners():
    """Four embroidered hangings side by side: black and gold dragon, crimson sun, ochre hexagram, indigo heavens."""
    W, H, K = 384, 1536, 2; w, h = W * K, H * K
    sets = [((44, 40, 44), (214, 168, 80), (140, 34, 28)), ((112, 28, 24), (204, 160, 78), (52, 30, 26)), ((150, 112, 66), (62, 36, 24), (122, 40, 26)), ((34, 44, 72), (196, 176, 130), (128, 44, 38))]
    col = np.zeros((H, W * 4, 3), f32); hgt = np.zeros((H, W * 4), f32); met = np.zeros((H, W * 4), f32)
    rng = np.random.default_rng(81)
    for i, (bg, fg, ac) in enumerate(sets):
        L = [Image.new('L', (w, h)) for _ in range(4)]; G, A, E, Dm = [ImageDraw.Draw(l) for l in L]
        u = w / 100; cx = w / 2
        # damask ground
        for r in range(40):
            for c in range(12):
                x, y = (c + (r % 2) * .5) * 10 * u, r * 10 * u
                Dm.polygon([(x, y - 4 * u), (x + 4 * u, y), (x, y + 4 * u), (x - 4 * u, y)], outline=255, width=int(u * .6))
                Dm.ellipse([x - u, y - u, x + u, y + u], fill=255)
        # borders
        A.rectangle([0, 0, w, h], outline=255, width=int(9 * u))
        for o, t in ((10.5, 1.4), (13.5, .6)): G.rectangle([o * u, o * u, w - o * u, h - o * u], outline=255, width=int(t * u))
        for k in range(0, 400, 10):
            for x in (1.5, 91.5): fret(G, x * u, (k + 2) * u, 6.5 * u, int(.9 * u))
        for k in range(10, 90, 10):
            for y in (1.5, 391.5): fret(G, (k + 2) * u, y * u, 6.5 * u, int(.9 * u))
        cy = 120 * u
        if i == 0:
            G.ellipse([cx - 33 * u, cy - 33 * u, cx + 33 * u, cy + 33 * u], outline=255, width=int(1.6 * u))
            A.ellipse([cx - 30 * u, cy - 30 * u, cx + 30 * u, cy + 30 * u], fill=255)
            _dragon(G, E, cx, cy, 29 * u)
            for k, y in enumerate((60, 185, 215, 245)): _cloud(G, cx + (-8 if k % 2 else 8) * u, y * u, 7 * u, 1 if k % 2 else -1)
            for r in range(7):  # standing water
                for c in range(7 - r % 2):
                    x, y = (23 + c * 9 + (r % 2) * 4.5) * u, (300 + r * 9) * u
                    for q in (7, 5, 3): G.arc([x - q * u, y - q * u, x + q * u, y + q * u], 180, 360, fill=255, width=int(.9 * u))
        elif i == 1:
            for k in range(24):  # flame rays
                a = k / 24 * math.tau; t = np.linspace(0, 1, 20); rr = (17 + t * (16 if k % 2 else 11)) * u; aa = a + np.sin(t * 6) * .07
                _taper(G, np.stack([cx + np.cos(aa) * rr, cy + np.sin(aa) * rr], 1), 4 * u, .5 * u)
            G.ellipse([cx - 16 * u, cy - 16 * u, cx + 16 * u, cy + 16 * u], fill=255)
            E.ellipse([cx - 12 * u, cy - 12 * u, cx + 12 * u, cy + 12 * u], outline=255, width=int(u))
            # the crow in the sun
            E.polygon([(cx + a * u, cy + b * u) for a, b in ((-9, -3), (-3, -1), (0, -6), (3, -1), (9, -3), (5, 3), (1.5, 4), (2, 9), (-2, 9), (-1.5, 4), (-5, 3))], fill=255)
            for k in range(4):
                y = (185 + k * 42) * u; s = 1 if k % 2 else -1
                _cloud(G, cx - s * 10 * u, y, 8 * u, s); _cloud(G, cx + s * 12 * u, y + 18 * u, 4.5 * u, -s)
            for k in range(3): _cloud(G, (26 + k * 22) * u, (50 + (k % 2) * 10) * u, 4.5 * u, 1)
        elif i == 2:
            G.rectangle([cx - 30 * u, 60 * u, cx + 30 * u, 190 * u], outline=255, width=int(1.2 * u))
            for b in range(6):
                y = (72 + b * 19) * u
                for x0, x1 in (((-24, 24),) if (45 >> b) & 1 else ((-24, -5), (5, 24))):
                    t = np.linspace(0, 1, 24); _taper(G, np.stack([cx + (x0 + (x1 - x0) * t) * u, y + np.sin(t * 3 + b) * .6 * u], 1), 10 * u, 8 * u)
            for c in range(3):  # columns of seal script, invented
                for r in range(9):
                    x, y = (30 + c * 20) * u, (212 + r * 17) * u; D_ = A if (r + c) % 7 == 0 else G
                    st = [[(0, -6), (0, 6)]] if rng.random() < .7 else []
                    for q in range(3):
                        yy_ = -5 + q * 4.5; hw = rng.uniform(2.5, 5); dn = rng.choice([-2, 0, 2.5])
                        st.append([(-hw, yy_ + dn), (-hw * .6, yy_), (hw * .6, yy_), (hw, yy_ + dn)])
                    for s_ in st: _taper(D_, [(x + p[0] * u, y + p[1] * u) for p in s_], 1.5 * u, 1.2 * u)
        else:
            for r, t in ((33, 1.4), (29, .6), (18, .8)): G.ellipse([cx - r * u, cy - r * u, cx + r * u, cy + r * u], outline=255, width=int(t * u))
            for k in range(48):
                a = k / 48 * math.tau; r0 = 29 if k % 4 else 26
                G.line([(cx + math.cos(a) * r0 * u, cy + math.sin(a) * r0 * u), (cx + math.cos(a) * 32 * u, cy + math.sin(a) * 32 * u)], fill=255, width=int(.7 * u))
            G.polygon([(cx + math.cos(a) * 27 * u, cy + math.sin(a) * 27 * u) for a in (-math.pi / 2 + k * math.tau / 3 for k in range(3))], outline=255, width=int(1.2 * u))
            for k in range(3):
                a = -math.pi / 2 + k * math.tau / 3; x, y = cx + math.cos(a) * 18 * u, cy + math.sin(a) * 18 * u
                A.ellipse([x - 5 * u, y - 5 * u, x + 5 * u, y + 5 * u], fill=255); G.ellipse([x - 5 * u, y - 5 * u, x + 5 * u, y + 5 * u], outline=255, width=int(u))
            def star(x, y, r):
                G.polygon([(x + math.cos(k * math.pi / 8) * (r if k % 2 == 0 else r * .35), y + math.sin(k * math.pi / 8) * (r if k % 2 == 0 else r * .35)) for k in range(16)], fill=255)
            star(cx, cy, 8 * u); star(cx, 55 * u, 10 * u)
            for k in range(4):
                y = (190 + k * 45) * u; star(cx, y, (11 - k) * u)
                for s in (-1, 1): _taper(G, _curl(cx + s * 20 * u, y + 8 * u, 8 * u, math.pi if s > 0 else 0, 1.4, s), 2.4 * u, .5 * u)
                A.ellipse([cx - 3 * u, y + 19 * u, cx + 3 * u, y + 25 * u], fill=255)
        g, a, e, dm = [np.asarray(l.resize((W, H), Image.LANCZOS)).astype(f32) / 255 for l in L]
        g = g * (1 - e * .85)
        yy, xx = np.mgrid[0:H, 0:W].astype(f32)
        nz = lambda s, b=2.2, lo=2: np.tile(fbm(512, s + i * 20, b, lo), (3, 1))[:, :W]
        slub = np.tile(streak(512, 900 + i, 2, 90), (3, 1))[:, :W] * .6 + np.tile(streak(512, 910 + i, 90, 2), (3, 1))[:, :W] * .4
        stitch = (np.sin((xx + yy) * 1.9) * .5 + .5) * .6 + (np.sin((xx - yy) * 1.1) * .5 + .5) * .4
        wear = ss(.6, 2.2, nz(920, 1.8, 6) + (yy / H - .5) * 1.2)
        g2 = g * (1 - wear * .6)
        c = np.ones((H, W, 3), f32) * np.float32(bg) / 255
        c *= (1 + dm * .16 + slub * .05 + nz(930) * .08)[..., None]
        c = c * (1 - a[..., None]) + np.float32(ac) / 255 * (.85 + .25 * stitch)[..., None] * a[..., None]
        c = c * (1 - g2[..., None]) + np.float32(fg) / 255 * (.7 + .45 * stitch)[..., None] * g2[..., None]
        # grime toward the hem and sun fading
        grime = ss(.55, 1, yy / H + nz(940) * .08)
        c = c * (1 - grime * .35)[..., None] + np.float32([.2, .16, .12]) * (grime * .12)[..., None]
        col[:, i * W:(i + 1) * W] = c
        hgt[:, i * W:(i + 1) * W] = cv2.GaussianBlur(g2, (0, 0), 1.2) * (.7 + .3 * stitch) + a * .25 + dm * .08 + slub * .04 + nz(950, 2.6, 2) * .25
        met[:, i * W:(i + 1) * W] = g2 * (0 if i == 2 else 1)
    savew(col, 'banners', 84)
    n = nrm(hgt, 3.0)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, met]), 'banners_n', 75, 1024)


def _script(d, P, x, y, n, col, rng, s=1., K=2):
    """A line of invented glyphs built from strokes on a triangular lattice."""
    L = [(0, 0), (4, 0), (8, 0), (2, 4), (6, 4), (0, 8), (4, 8), (8, 8)]
    for i in range(n):
        if rng.random() < .15: continue
        g = np.random.default_rng(int(rng.integers(40)))
        for _ in range(3):
            a, b = L[g.integers(8)], L[g.integers(8)]
            d.line([P(x + (i * 12 + a[0]) * s, y + a[1] * s), P(x + (i * 12 + b[0]) * s, y + b[1] * s)], col, max(1, int(K * s)))


def screens():
    """Eight instrument displays in a 2x4 atlas."""
    K = 2; W, H = 512 * K, 320 * K; im = Image.new('RGB', (W * 2, H * 4), (3, 7, 11)); d = ImageDraw.Draw(im); rng = np.random.default_rng(21)
    cy, dim, am, wh, rd, gr = (110, 190, 215), (28, 62, 76), (235, 165, 80), (205, 222, 228), (230, 80, 60), (120, 200, 160)
    f = lambda c, k: tuple(int(v * k) for v in c)
    for q in range(8):
        X, Y = (q % 2) * W, (q // 2) * H; P = lambda x, y: (X + x * K, Y + y * K)
        circ = lambda x, y, r, **k: d.ellipse([P(x - r, y - r), P(x + r, y + r)], **k)
        acc = [cy, cy, cy, cy, gr, am, cy, gr][q]
        d.rectangle([P(0, 0), P(512, 24)], f(acc, .12)); _script(d, P, 12, 8, 12, wh, rng)
        for i in range(10): d.rectangle([P(380 + i * 12, 10), P(388 + i * 12, 14)], acc if rng.random() < .6 else dim)
        d.line([P(392, 32), P(392, 308)], dim, K)
        for i in range(9):
            y = 40 + i * 30; _script(d, P, 402, y, int(rng.integers(4, 8)), wh if i % 3 == 0 else f(acc, .8), rng, .9)
            d.rectangle([P(402, y + 14), P(500, y + 17)], f(dim, .7)); d.rectangle([P(402, y + 14), P(402 + rng.integers(15, 98), y + 17)], am if i == 4 else acc)
        for i in range(0, 361, 20): d.line([P(20 + i, 40), P(20 + i, 300)], (8, 20, 27), 1)
        for j in range(0, 261, 20): d.line([P(20, 40 + j), P(380, 40 + j)], (8, 20, 27), 1)
        for i in range(0, 361, 5): d.line([P(20 + i, 300), P(20 + i, 306 if i % 20 == 0 else 303)], dim, 1)
        c = (200, 170)
        if q == 0:
            for r, col in ((0, cy), (1, f(cy, .7)), (2, am)):
                n = np.cumsum(rng.normal(0, 1, 720)); n = n - np.convolve(n, np.ones(61) / 61, 'same'); n = n / n.std()
                d.line([P(20 + i / 2, 85 + r * 85 + n[i] * 8 + rng.normal(0, 4)) for i in range(720)], col, K)
                _script(d, P, 24, 50 + r * 85, 6, f(col, .8), rng, .8)
        elif q == 1:
            xs = np.arange(0, 360, 3); pk = [(rng.uniform(20, 340), rng.uniform(5, 25), rng.uniform(10, 50)) for _ in range(6)]
            for r in range(26):
                base = 296 - r * 8; ys = sum(a * np.exp(-((xs - m - r * 1.5) / w) ** 2) * (.6 + .4 * math.sin(r * .5 + m)) for m, w, a in pk) + rng.uniform(0, 3, len(xs))
                pts = [P(20 + x, base - y) for x, y in zip(xs, ys)]; d.polygon(pts + [P(377, base), P(20, base)], (3, 8, 12)); d.line(pts, f(cy, .3 + (26 - r) / 36), K)
        elif q == 2:
            for r in (30, 60, 90, 120): circ(*c, r, outline=dim, width=K)
            for k in range(72): a = k * math.tau / 72; r0 = 112 if k % 6 == 0 else 117; d.line([P(c[0] + math.cos(a) * r0, c[1] + math.sin(a) * r0), P(c[0] + math.cos(a) * 120, c[1] + math.sin(a) * 120)], cy if k % 6 == 0 else dim, K)
            for k in range(6): a = k * math.pi / 3; d.line([P(*c), P(c[0] + math.cos(a) * 120, c[1] + math.sin(a) * 120)], f(dim, .7), 1)
            for _ in range(400):
                a, r = rng.uniform(0, 6.3), 115 * math.sqrt(rng.random()); s = rng.uniform(.4, 1.6) ** 1.5; circ(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, s, fill=f(wh, rng.uniform(.3, 1)))
            d.pieslice([P(c[0] - 120, c[1] - 120), P(c[0] + 120, c[1] + 120)], -60, -35, outline=f(cy, .6), width=K)
            circ(255, 120, 10, outline=am, width=2 * K); d.line([P(262, 113), P(300, 70), P(370, 70)], am, K); _script(d, P, 302, 58, 5, am, rng)
        elif q == 3:
            for k, col in enumerate((cy, am, wh)):
                ph = k * 2.1; pts = [P(c[0] + 140 * math.sin(t + ph) * (.6 + .4 * math.sin(t * .37 + k)), c[1] + 100 * math.sin(t * 1.31 + ph * 2) * (.7 + .3 * math.cos(t * .21))) for t in np.linspace(0, 16, 900)]
                for i in range(0, 899, 30): d.line(pts[i:i + 31], f(col, .15 + .8 * i / 900), K)
                x, y = pts[-1]; d.ellipse([x - 5 * K, y - 5 * K, x + 5 * K, y + 5 * K], fill=col)
        elif q == 4:  # wire globe
            for k in range(12):
                a = k * math.pi / 12; d.line([P(c[0] + 110 * math.sin(t) * math.cos(a), c[1] + 110 * math.cos(t) * .95 + 30 * math.sin(t) * math.sin(a)) for t in np.linspace(0, math.tau, 80)], f(gr, .6), K)
            for la in np.linspace(-1.2, 1.2, 9):
                r = 110 * math.cos(la); y = c[1] + 104 * math.sin(la); d.ellipse([P(c[0] - r, y - r * .28), P(c[0] + r, y + r * .28)], outline=f(gr, .6), width=K)
            circ(*c, 124, outline=gr, width=K)
            for _ in range(14): a, r = rng.uniform(0, 6.3), rng.uniform(10, 100); circ(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, 2.5, fill=am)
        elif q == 5:  # matrix of states
            for i in range(24):
                for j in range(16):
                    v = rng.random() ** 2; x, y = 24 + i * 15, 46 + j * 15.5
                    d.rectangle([P(x, y), P(x + 11, y + 11)], f(rd if v > .93 else am if v > .6 else cy, .15 + .85 * v))
        elif q == 6:  # gauges
            for k in range(6):
                x, y = 80 + (k % 3) * 120, 105 + (k // 3) * 130; v = rng.uniform(.2, .95)
                d.arc([P(x - 46, y - 46), P(x + 46, y + 46)], 135, 405, dim, 6 * K); d.arc([P(x - 46, y - 46), P(x + 46, y + 46)], 135, 135 + 270 * v, am if v > .8 else cy, 6 * K)
                for t in range(28): a = math.radians(135 + t * 10); d.line([P(x + math.cos(a) * 34, y + math.sin(a) * 34), P(x + math.cos(a) * (28 if t % 3 == 0 else 31), y + math.sin(a) * (28 if t % 3 == 0 else 31))], f(wh, .6), K)
                _script(d, P, x - 16, y - 5, 3, wh, rng)
        else:  # schematic
            nodes = [(50 + i * 75 + rng.uniform(-10, 10), 70 + j * 65 + rng.uniform(-8, 8)) for i in range(5) for j in range(4)]
            for i, (x, y) in enumerate(nodes):
                for o in (1, 4, 5):
                    if i + o < 20 and rng.random() < .6:
                        x2, y2 = nodes[i + o]; d.line([P(x, y), P((x + x2) / 2, y), P((x + x2) / 2, y2), P(x2, y2)], f(gr, .55), K)
            for x, y in nodes:
                col = am if rng.random() < .15 else gr; d.polygon([P(x, y - 11), P(x + 10, y + 7), P(x - 10, y + 7)], fill=(5, 20, 16), outline=col, width=2 * K); circ(x, y + 1, 2.5, fill=col)
    a = np.asarray(im.resize((1024, 1280), Image.LANCZOS)).astype(f32) / 255
    yy, xx = np.mgrid[0:1280, 0:1024]; u, v = (xx % 512) / 512 - .5, (yy % 320) / 320 - .5
    a = a + cv2.GaussianBlur(a, (0, 0), 3) * .5 + np.float32([.01, .025, .035]) * (1 - (u * u + v * v) * 2)[..., None]
    savew(a * (.93 + .07 * (yy % 2))[..., None], 'screens', 85)


def ensigns():
    """Sixteen invented national flags, 4 x 4, sewn from panels of weathered bunting."""
    W, H, K = 384, 256, 3; w, h = W * K, H * K
    R_, B_, Y_, G_, Wt, K_, O_, S_, M_, T_ = (150, 32, 38), (28, 52, 112), (222, 172, 52), (34, 104, 66), (226, 222, 210), (30, 30, 34), (204, 104, 40), (86, 140, 190), (112, 26, 44), (30, 110, 120)
    out = np.zeros((H * 4, W * 4, 3), f32); hgt = np.zeros((H * 4, W * 4), f32)
    def star(d, x, y, r, c, n=5, k=.4, rot=-math.pi / 2):
        d.polygon([(x + math.cos(rot + i * math.pi / n) * (r if i % 2 == 0 else r * k), y + math.sin(rot + i * math.pi / n) * (r if i % 2 == 0 else r * k)) for i in range(n * 2)], fill=c)
    def disc(d, x, y, r, c): d.ellipse([x - r, y - r, x + r, y + r], fill=c)
    def sun(d, x, y, r, c): star(d, x, y, r, c, 16, .62); disc(d, x, y, r * .55, c)
    def moon(d, x, y, r, c, bg): disc(d, x, y, r, c); disc(d, x + r * .35, y - r * .1, r * .85, bg)
    def hs(d, cs):
        for i, c in enumerate(cs): d.rectangle([0, i * h / len(cs), w, (i + 1) * h / len(cs)], fill=c)
    def vs(d, cs):
        for i, c in enumerate(cs): d.rectangle([i * w / len(cs), 0, (i + 1) * w / len(cs), h], fill=c)
    def cross(d, c, t, x=.36): d.rectangle([0, h / 2 - t, w, h / 2 + t], fill=c); d.rectangle([w * x - t, 0, w * x + t, h], fill=c)
    def wreath(d, x, y, r, c):
        for s in (-1, 1):
            for i in range(9):
                a = math.pi / 2 + s * (.3 + i * .28); px, py = x + math.cos(a) * r, y + math.sin(a) * r
                d.ellipse([px - r * .1, py - r * .16, px + r * .1, py + r * .16], fill=c)
    def shield(d, x, y, r, c, c2):
        d.polygon([(x - r, y - r), (x + r, y - r), (x + r, y + r * .2), (x, y + r * 1.3), (x - r, y + r * .2)], fill=c)
        d.polygon([(x - r * .8, y - r * .8), (x, y - r * .8), (x, y + r), (x - r * .8, y + r * .1)], fill=c2)
    def mount(d, x, y, r, c): d.polygon([(x - r, y), (x - r * .3, y - r * .9), (x, y - r * .5), (x + r * .35, y - r * 1.1), (x + r, y)], fill=c)
    X, Yc, u = w / 2, h / 2, h / 10
    def f0(d): hs(d, [B_, Wt, R_]); star(d, X, Yc, u * 1.3, Y_)
    def f1(d): vs(d, [G_, Wt, O_]); sun(d, X, Yc, u * 2, O_)
    def f2(d): hs(d, [T_]); cross(d, Wt, u * 1.2); cross(d, M_, u * .65)
    def f3(d): hs(d, [G_, G_, Y_]); moon(d, X - u, Yc - u * 1.5, u * 2.2, Y_, G_); [star(d, X + u * a, Yc - u * b, u * .6, Y_) for a, b in ((1.3, 2.4), (2.4, 1.2), (1.2, .6))]
    def f4(d): hs(d, [R_, Wt] * 3 + [R_]); d.rectangle([0, 0, w * .42, h * 4 / 7], fill=B_); [star(d, w * .21 + math.cos(i * .785) * u * 1.8, h * 2 / 7 + math.sin(i * .785) * u * 1.8, u * .5, Wt) for i in range(8)]
    def f5(d): hs(d, [G_, Y_, R_]); d.polygon([(0, 0), (w * .4, Yc), (0, h)], fill=K_); star(d, w * .14, Yc, u * 1.2, Wt)
    def f6(d): hs(d, [Wt]); d.rectangle([0, h * .8, w, h], fill=B_); d.rectangle([0, 0, w, h * .2], fill=B_); sun(d, X, Yc, u * 2.6, R_)
    def f7(d): hs(d, [M_, Wt, M_]); wreath(d, X, Yc, u * 1.3, G_); disc(d, X, Yc, u * .6, Y_)
    def f8(d): hs(d, [B_]); d.line([(0, 0), (w, h)], fill=Wt, width=int(u * 2.2)); d.line([(0, h), (w, 0)], fill=Wt, width=int(u * 2.2)); d.line([(0, 0), (w, h)], fill=R_, width=int(u * .8)); d.line([(0, h), (w, 0)], fill=R_, width=int(u * .8))
    def f9(d): hs(d, [K_, S_, Y_]); shield(d, X, Yc - u * .2, u * 1.5, Wt, K_)
    def f10(d): hs(d, [Y_]); d.polygon([(0, h), (w, 0), (w, h)], fill=T_); mount(d, X + u * 3, h - u, u * 2.6, Wt); disc(d, w * .22, h * .28, u * 1.2, R_)
    def f11(d): hs(d, [B_]); d.rectangle([0, 0, w * .25, h], fill=Wt); [d.polygon([(w * .25, i * h / 5), (w * .36, (i + .5) * h / 5), (w * .25, (i + 1) * h / 5)], fill=Wt) for i in range(5)]
    def f12(d): hs(d, [B_, Y_, B_]); d.polygon([(X, Yc - u * 3), (X + u * 4.5, Yc), (X, Yc + u * 3), (X - u * 4.5, Yc)], fill=Wt); disc(d, X, Yc, u * 1.6, B_)
    def f13(d): hs(d, [G_, Wt, K_]); d.ellipse([X - u * 1.3, Yc - u * 1.3, X + u * 1.3, Yc + u * 1.3], outline=B_, width=int(u * .25)); star(d, X, Yc, u * 1.2, B_, 12, .2)
    def f14(d): hs(d, [M_]); d.rectangle([0, 0, w * .5, h * .5], fill=Y_); sun(d, w * .25, h * .25, u * 1.8, M_); [star(d, w * a, h * b, u * .7, Wt, 7) for a, b in ((.75, .2), (.65, .45), (.85, .4), (.75, .75), (.25, .75))]
    def f15(d): vs(d, [R_, Wt, Wt, R_]); star(d, X, Yc, u * 2.6, R_, 8, .5); disc(d, X, Yc, u * .7, Wt)
    yy, xx = np.mgrid[0:H, 0:W].astype(f32)
    for i, f in enumerate((f0, f1, f2, f3, f4, f5, f6, f7, f8, f9, f10, f11, f12, f13, f14, f15)):
        im = Image.new('RGB', (w, h)); f(ImageDraw.Draw(im))
        a = np.asarray(im.resize((W, H), Image.LANCZOS)).astype(f32) / 255
        edge = cv2.Canny((a * 255).astype(np.uint8), 40, 100).astype(f32) / 255
        seam = cv2.GaussianBlur(cv2.dilate(edge, np.ones((3, 3))), (0, 0), 1.2)
        n1, n2 = fbm(512, 1000 + i, 2.4, 2)[:H, :W], fbm(512, 1100 + i, 1.8, 8)[:H, :W]
        weave = np.sin(xx * 2.1) * np.sin(yy * 2.1)
        l = a.mean(-1, keepdims=True); a = l + (a - l) * .85
        a = a * (.95 + n1 * .03 + weave * .03)[..., None] * (1 - seam * .5)[..., None]
        hoist = (xx < 9).astype(f32); a = a * (1 - hoist[..., None]) + np.float32([.8, .78, .72]) * hoist[..., None]
        hem = ((xx > W - 5) | (yy < 4) | (yy > H - 5)).astype(f32)
        a = a * (1 - .1 * ss(.6, 1, xx / W) * (.7 + .3 * n2))[..., None]
        r, c = divmod(i, 4)
        out[r * H:(r + 1) * H, c * W:(c + 1) * W] = a
        hgt[r * H:(r + 1) * H, c * W:(c + 1) * W] = seam * 2 + hoist + hem * .5 + weave * .05 + n1 * .6
    savew(out, 'ensigns', 84)
    n = nrm(hgt, 1.5); save(cv2.resize(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.zeros_like(hgt)]).astype(f32), (768, 512), interpolation=cv2.INTER_AREA), 'ensigns_n', 70)


# ---------------------------------------------------------------- the army
def _capsule(P, a, b, r0, r1=None):
    a, b = np.float32(a), np.float32(b); r1 = r0 if r1 is None else r1; ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (r0 + (r1 - r0) * t)


def _ell(P, c, r):
    q = (P - np.float32(c)) / np.float32(r); return (np.linalg.norm(q, axis=-1) - 1) * min(r)


def _smin(a, b, k=.04):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def soldier(rng):
    """A Qin infantryman in lamellar armour holding up a signal flag. Returns f(P) -> (distance, flag, albedo)."""
    j = lambda s=.03: rng.normal(0, s)
    lean, turn, tall = j(.03), j(.15), 1 + j(.025)
    fx, fz, top = .30 + j(.03), .12 + j(.04), 2.85 + j(.08)
    fw, fh, ph, yaw = 1.0 + j(.06), .8 + j(.05), rng.uniform(0, 6), j(.2) + .25
    step = j(.06); skin = rng.uniform(.8, 1.1); cloth_ = rng.uniform(.8, 1.15)
    cy, sy = math.cos(yaw), math.sin(yaw)

    def f(P):
        Q = P / tall
        Q = Q + np.stack([-lean * Q[..., 1], 0 * Q[..., 1], 0 * Q[..., 1]], -1)
        x, y, z = Q[..., 0], Q[..., 1], Q[..., 2]
        legs = np.minimum(_capsule(Q, (-.11, .95, 0), (-.13, .08, step), .085, .055), _capsule(Q, (.11, .95, 0), (.13, .08, -step), .085, .055))
        feet = np.minimum(_ell(Q, (-.13, .05, step + .05), (.06, .05, .13)), _ell(Q, (.13, .05, .05 - step), (.06, .05, .13)))
        # robe and skirt
        rr = np.interp(y, [.5, .95, 1.2, 1.42, 1.5], [.25, .17, .18, .2, .08])
        robe = np.maximum((np.hypot(x, z * 1.45) - rr) * .8, np.maximum(.5 - y, y - 1.5))
        robe = robe + .006 * np.sin(np.arctan2(z, x) * 14) * (y < .9)
        sh = np.minimum(_ell(Q, (-.2, 1.38, 0), (.1, .08, .11)), _ell(Q, (.2, 1.38, 0), (.1, .08, .11)))
        armL = np.minimum(_capsule(Q, (-.22, 1.38, 0), (-.27, 1.1, .02), .06, .05), _capsule(Q, (-.27, 1.1, .02), (-.24, .88, .1), .05, .04))
        armR = np.minimum(_capsule(Q, (.22, 1.38, 0), (.3, 1.12, .05), .06, .05), _capsule(Q, (.3, 1.12, .05), (fx, 1.2, fz), .05, .04))
        body = _smin(_smin(robe, sh), np.minimum(armL, armR))
        body = np.minimum(body, np.minimum(legs, feet))
        head = _smin(_ell(Q, (0, 1.63, .01), (.085, .11, .1)), _capsule(Q, (0, 1.48, 0), (0, 1.58, 0), .05), .02)
        knot = _ell(Q, (.05, 1.75, -.01), (.045, .05, .045))
        hand = _ell(Q, (fx, 1.2, fz), (.045, .05, .045))
        pole = _capsule(Q, (fx, .5, fz), (fx, top, fz), .022)
        # the flag, rippling off the pole
        u = (x - fx) * cy + (z - fz) * sy; w = -(x - fx) * sy + (z - fz) * cy
        v = top - .03 - y - u * .1
        w = w - .06 * np.sin(u * 8 + ph + y * 2) * np.clip(u / fw, 0, 1) - v * .7
        flag = np.maximum(np.abs(w) - .015, np.maximum(np.maximum(-u, u - fw), np.maximum(-v, v - fh))) * .8
        d = np.minimum.reduce([body, head, knot, hand, pole, flag])
        isf = (flag <= d + 1e-4).astype(f32)
        lam = .75 + .25 * (np.sin(y * 90) * .5 + .5) * (np.sin(np.arctan2(z, x) * 22) * .5 + .5)
        alb = np.where(y > .62, np.where(y < 1.45, .55 * lam, .6), .45) * cloth_
        alb = np.where((y > .95) & (y < 1.0), .3, alb)
        alb = np.where(y < .5, .5, alb)
        alb = np.where(head <= d + 1e-4, np.where((y > 1.68) | (z < -.02), .22, .95 * skin), alb)
        alb = np.where(knot <= d + 1e-4, .25, alb); alb = np.where(hand <= d + 1e-4, .9, alb)
        alb = np.where(pole <= d + 1e-4, .4, alb); alb = np.where(isf > 0, .95, alb)
        return d * tall, isf, alb
    return f


def march(f, O, D, tmax, L, steps=90):
    t = np.zeros(O.shape[:-1], f32); hit = np.zeros(t.shape, bool); act = np.ones(t.shape, bool)
    for _ in range(steps):
        idx = np.nonzero(act)
        if not len(idx[0]): break
        P = O[idx] + D * t[idx][:, None]; d = f(P)[0]
        t[idx] += np.maximum(d, .004)
        h = d < .006; hit[idx] |= h; act[idx] = ~h & (t[idx] < tmax)
    P = O + D * t[..., None]; _, isf, alb = f(P)
    e = .01; n = np.stack([f(P + np.float32(o))[0] - f(P - np.float32(o))[0] for o in ((e, 0, 0), (0, e, 0), (0, 0, e))], -1)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    ao = np.clip(f(P + n * .12)[0] / .12, 0, 1) * .5 + .5
    lam = np.clip(n @ np.float32(L), 0, 1); lam = np.where(isf > 0, np.abs(n @ np.float32(L)) * .7 + .3, lam)
    return hit.astype(f32), isf * hit, (alb * (.35 + .75 * lam) * ao).astype(f32)


def army():
    """ranks: sixteen soldiers abreast seen from the front, two variants. host: eight by eight seen from above.
    R body, G flag, B shading."""
    rng = np.random.default_rng(221); men = [soldier(rng) for _ in range(10)]
    L = np.float32([-.5, .7, .5]); L /= np.linalg.norm(L)
    # front: cell 1.25 m wide, 3.4 m tall
    cw, ch = 64, 160; N = 16; out = np.zeros((ch * 2, cw * N, 3), f32)
    cache = []
    for f in men:
        yy, xx = np.mgrid[0:ch, 0:cw * 2].astype(f32)
        O = np.stack([(xx + .5) / cw * 1.25 - 1.1, (1 - (yy + .5) / ch) * 3.0, np.full_like(xx, 1.5)], -1)
        cache.append(march(f, O, np.float32([0, 0, -1]), 3, L))
    for r in range(2):
        for i in range(N):
            hit, fl, sh = cache[rng.integers(len(men))]
            xs = (np.arange(cw * 2) + i * cw - int(cw * .4) + rng.integers(-4, 5)) % (cw * N)
            blk = out[r * ch:(r + 1) * ch][:, xs]
            blk = np.where(hit[..., None] > 0, np.dstack([hit - fl, fl, sh]), blk)
            out[r * ch:(r + 1) * ch, xs] = blk
    _fill(out, 'ranks')
    # above, a little from the front: 8 x 8 cells of 1.25 x 1.25 m
    c = 64; M = 8; out = np.zeros((c * M, c * M, 3), f32); cache = []
    D = np.float32([0, -.9, -.44]); D /= np.linalg.norm(D)
    for f in men:
        yy, xx = np.mgrid[0:c * 2, 0:c * 2].astype(f32)
        G = np.stack([(xx + .5) / c * 1.25 - 1.1, np.full_like(xx, 1.8), (yy + .5) / c * 1.25 - 1.25], -1)
        cache.append(march(f, G - D * 2.2, D, 4.4, L))
    for j in range(M):
        for i in range(M):
            hit, fl, sh = cache[rng.integers(len(men))]
            ys = (np.arange(c * 2) + j * c - c // 2 + rng.integers(-3, 4)) % (c * M); xs = (np.arange(c * 2) + i * c - int(c * .4) + rng.integers(-5, 6)) % (c * M)
            blk = out[np.ix_(ys, xs)]
            out[np.ix_(ys, xs)] = np.where(hit[..., None] > 0, np.dstack([hit - fl, fl, sh]), blk)
    _fill(out, 'host')


def _fill(a, name):
    m = np.clip(a[..., 0] + a[..., 1], 0, 1); mean = (a[..., 2] * m).sum() / m.sum()
    s = blur(a[..., 2] * m, 6) / np.maximum(blur(m, 6), 1e-3); wgt = np.clip(blur(m, 6) * 5, 0, 1)
    a[..., 2] = np.where(m > 0, a[..., 2], s * wgt + mean * (1 - wgt))
    print(name, a.reshape(-1, 3).mean(0))
    save(a, name, 90)



def boulders():
    """Atlas for the scanned rocks of trisolaris_scans.py: neutral albedo, and normal with occlusion in B."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from trisolaris_scans import ROCKS, maps
    S = 512; C = np.zeros((S * 2, S * 4, 3), f32); N = np.zeros_like(C)
    rd = lambda f: cv2.resize(np.asarray(Image.open(f).convert('RGB')).astype(f32) / 255, (S, S), interpolation=cv2.INTER_AREA)
    for i, (pid, *_) in enumerate(ROCKS.values()):
        d, n, a = map(rd, maps(pid)); y, x = i // 4 * S, i % 4 * S
        C[y:y + S, x:x + S] = neutral(d, .6, .3, 1.0) * (.6 + .4 * a[..., :1])
        N[y:y + S, x:x + S] = np.dstack([n[..., 0], n[..., 1], a[..., 0]])
    save(C, 'boulders', 72); save(N, 'boulders_n', 70)


JOBS = dict(boulders=boulders, army=army, screens=screens, ensigns=ensigns, glass=glass, wheel=wheel, banners=banners, land=land, ashlar=ashlar, slabs=flags_, checker=checker, frieze=frieze, glyphs=glyphs, alloy=alloy, machined=machined, deck=deck, moon=moon, skyfx=skyfx, clouds=clouds, smoke=smoke, flame=flame)
if __name__ == '__main__':
    for j in sys.argv[1:] or JOBS: JOBS[j](); print(j, flush=True)
