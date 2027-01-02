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
def tri_panels(S, n):
    """Triangular lattice: distance to edge in px, cell id, barycentric-ish coords."""
    y, x = (np.mgrid[0:S, 0:S] + .5) / S
    rows = n; cols = n
    v = y * rows; r = np.floor(v); fv = v - r
    u = x * cols + (r % 2) * .5; c = np.floor(u); fu = u - c
    # each cell holds an up triangle in the middle and halves of down triangles
    half = np.abs(fu - .5) * 2; up = half < fv
    side = np.where(up, 0, np.where(fu < .5, 0, 1))
    cid = ((r % rows) * 1000 + ((c + side) % cols) * 2 + up).astype(int)
    cw, ch = S / cols, S / rows
    k = ch / math.hypot(cw / 2, ch)
    dslant = np.abs(half - fv) * cw / 2 * k
    dbase = np.where(up, (1 - fv) * ch, fv * ch)
    return np.minimum(dslant, dbase).astype(f32), cid, fu, fv


def alloy():
    """Triangular plates of brushed alloy with inset lines; mask in B carries light seams."""
    S = 1024; d, cid, fu, fv = tri_panels(S, 4)
    rng = np.random.default_rng(3); R = rng.random(5000).astype(f32)[cid]; R2 = rng.random(5000).astype(f32)[cid]
    bev = ss(1.5, 9, d)
    inner = (1 - ss(1, 3.5, np.abs(d - 26))) * (R > .45)
    y, x = np.mgrid[0:S, 0:S]
    ribs = (np.sin(y * math.pi / 6) * .5 + .5) * (R < .2) * ss(18, 24, d)
    h = np.clip(bev * (.85 + R2 * .1) - inner * .35 - ribs * .2, 0, 1).astype(f32)
    brush = streak(S, 301, 1.5, 60) * .025
    c = (.56 + (R2 - .5) * .12 + brush - (R < .2) * .12) * (.35 + .65 * bev) * (1 - inner * .4) * (1 - ribs * .3)
    c = c[..., None] * np.float32([.96, 1, 1.05])
    seam = (1 - ss(1, 4, np.abs(d - 26))) * (R > .88)
    pack('alloy', c, nrm(blur(h, 1), 4), np.clip(.32 + R2 * .18 + brush * 3 + (1 - bev) * .3, 0, 1), h, cav(h), seam.astype(f32))


def deck():
    """Dark polished floor of long chevron slabs."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S
    u = x * 4; v = y * 8 + np.abs((u % 2) - 1) * 1.0
    fu, fv = u % 1, v % 1
    d = np.minimum(np.minimum(fu, 1 - fu) * S / 4, np.minimum(fv, 1 - fv) * S / 8 * .9)
    cid = (np.floor(u) * 8 + np.floor(v) % 8).astype(int); R = np.random.default_rng(9).random(64).astype(f32)[cid]
    bev = ss(1, 5, d); grain = fbm(S, 311, 1.6, 20) * .02 + fbm(S, 312, 2.4, 2) * .03
    c = ((.44 + R * .06 + grain) * (.6 + .4 * bev))[..., None] * np.float32([.95, 1, 1.06])
    h = (bev * .9 + .05).astype(f32)
    pack('deck', c, nrm(blur(h, 1), 2), np.clip(.3 + R * .12 + grain * 3 + (1 - bev) * .4, 0, 1), h, cav(h))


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


def banners():
    """Four hanging cloths side by side, 1024 x 1024: black and gold, crimson, ochre, indigo."""
    K = 2; im = Image.new('RGB', (1024 * K, 1024 * K)); d = ImageDraw.Draw(im)
    sets = [((22, 20, 22), (176, 132, 52), (130, 24, 20)), ((112, 20, 18), (206, 160, 70), (30, 20, 18)), ((150, 104, 50), (60, 30, 20), (120, 30, 20)), ((28, 40, 84), (200, 180, 130), (150, 30, 30))]
    for i, (bg, fg, ac) in enumerate(sets):
        x0 = i * 256 * K; w = 256 * K; H = 1024 * K; cx = x0 + w // 2
        d.rectangle([x0, 0, x0 + w, H], bg)
        for o, t, col in ((14, 8, fg), (32, 3, fg)):
            d.rectangle([x0 + o * K, o * K, x0 + w - o * K, H - o * K], outline=col, width=t * K)
        d.rectangle([x0 + 22 * K, 22 * K, x0 + w - 22 * K, 90 * K], ac)
        for k in range(5): fret(d, x0 + (30 + k * 40) * K, 38 * K, 32 * K, 4 * K, fg)
        cy = 330 * K
        if i == 0:  # a coiled water dragon suggested by rings and waves
            d.ellipse([cx - 80 * K, cy - 80 * K, cx + 80 * K, cy + 80 * K], outline=fg, width=8 * K)
            for k in range(3):
                a = k * 2.094 - 1.57; ox, oy = cx + math.cos(a) * 34 * K, cy + math.sin(a) * 34 * K; d.ellipse([ox - 22 * K, oy - 22 * K, ox + 22 * K, oy + 22 * K], ac if k else fg)
            for r in range(6):
                for k in range(4): d.arc([x0 + (48 + k * 40) * K, (700 + r * 36) * K, x0 + (88 + k * 40) * K, (740 + r * 36) * K], 180, 360, fg, 4 * K)
        elif i == 1:
            for k in range(16):
                a = k / 16 * math.tau; d.polygon([(cx + math.cos(a - .12) * 50 * K, cy + math.sin(a - .12) * 50 * K), (cx + math.cos(a) * (92 if k % 2 else 74) * K, cy + math.sin(a) * (92 if k % 2 else 74) * K), (cx + math.cos(a + .12) * 50 * K, cy + math.sin(a + .12) * 50 * K)], fg)
            d.ellipse([cx - 46 * K, cy - 46 * K, cx + 46 * K, cy + 46 * K], fg); d.ellipse([cx - 30 * K, cy - 30 * K, cx + 30 * K, cy + 30 * K], ac)
        elif i == 2:
            for b in range(6):
                y = (200 + b * 50) * K
                if (45 >> b) & 1: d.rectangle([cx - 70 * K, y, cx + 70 * K, y + 28 * K], fg)
                else: d.rectangle([cx - 70 * K, y, cx - 14 * K, y + 28 * K], fg); d.rectangle([cx + 14 * K, y, cx + 70 * K, y + 28 * K], fg)
        else:
            d.polygon([(cx, cy - 100 * K), (cx + 80 * K, cy + 60 * K), (cx - 80 * K, cy + 60 * K)], outline=fg, width=8 * K)
            d.ellipse([cx - 26 * K, cy - 10 * K, cx + 26 * K, cy + 42 * K], ac, fg, 5 * K)
            for k in range(3): d.ellipse([cx - 90 * K + k * 70 * K, 560 * K, cx - 50 * K + k * 70 * K, 600 * K], fg)
        if i != 2:
            for b in range(3):
                y = (470 + b * 26) * K if i != 3 else (660 + b * 30) * K
                d.rectangle([cx - 50 * K, y, cx + 50 * K, y + 10 * K], fg)
    a = np.asarray(im.resize((1024, 1024), Image.LANCZOS)).astype(f32) / 255
    y, x = np.mgrid[0:1024, 0:1024]
    weave = (np.sin(x * 1.6) * np.sin(y * 1.6)) * .05 + fbm(1024, 811, 2.2, 3) * .08
    savew(a * (1 + weave[..., None]) * (1 - .25 * ss(.6, 1, y / 1024))[..., None], 'banners')


def screens():
    """Four instrument displays in a 2x2 atlas: waveform, spectrum, star chart, orbits."""
    K = 2; W, H = 512 * K, 320 * K; im = Image.new('RGB', (W * 2, H * 2), (2, 6, 10)); d = ImageDraw.Draw(im); rng = np.random.default_rng(21)
    cy, dim, am, wh = (90, 200, 230), (20, 60, 75), (240, 160, 70), (200, 225, 235)
    for q in range(4):
        X, Y = (q % 2) * W, (q // 2) * H; P = lambda x, y: (X + x * K, Y + y * K)
        d.line([P(8, 30), P(8, 8), P(60, 8)], cy, 2 * K); d.line([P(504, 290), P(504, 312), P(452, 312)], cy, 2 * K)
        for i in range(14): d.rectangle([P(70 + i * 12, 12), P(78 + i * 12, 16)], cy if rng.random() < .6 else dim)
        for i in range(10):  # side readouts in an invented script of strokes
            y = 44 + i * 24; d.line([P(400, y), P(400 + rng.integers(30, 95), y)], wh if i % 4 == 0 else cy, 2 * K); d.line([P(400, y + 8), P(400 + rng.integers(10, 60), y + 8)], dim, 4 * K)
        for i in range(0, 361, 30): d.line([P(24 + i, 40), P(24 + i, 290)], (8, 26, 34), K)
        for j in range(0, 251, 25): d.line([P(24, 40 + j), P(384, 40 + j)], (8, 26, 34), K)
        if q == 0:
            for r, col in ((0, cy), (1, (50, 130, 170)), (2, am)):
                n = np.cumsum(rng.normal(0, 1, 360)); n = n - np.convolve(n, np.ones(41) / 41, 'same'); n = n / n.std()
                d.line([P(24 + i, 85 + r * 80 + n[i] * 9 + rng.normal(0, 3)) for i in range(360)], col, 2 * K)
        elif q == 1:
            for r in range(18):
                base = 280 - r * 11; xs = np.arange(0, 360, 4); ys = sum(rng.uniform(5, 40) * np.exp(-((xs - rng.uniform(20, 340)) / rng.uniform(6, 30)) ** 2) for _ in range(5))
                pts = [P(24 + x, base - y) for x, y in zip(xs, ys)]; d.polygon(pts + [P(380, base), P(24, base)], (2, 8, 12)); d.line(pts, tuple(int(c * (.35 + r / 28)) for c in cy), 2 * K)
        elif q == 2:
            c = (204, 165)
            for r in (40, 80, 120): d.ellipse([P(c[0] - r, c[1] - r), P(c[0] + r, c[1] + r)], outline=dim, width=2 * K)
            for k in range(12): a = k * math.pi / 6; d.line([P(*c), P(c[0] + math.cos(a) * 120, c[1] + math.sin(a) * 120)], dim, K)
            st = [(c[0] + rng.normal(0, 55), c[1] + rng.normal(0, 55)) for _ in range(90)]
            for i, (x, y) in enumerate(st): s = rng.uniform(1, 3); d.ellipse([P(x - s, y - s), P(x + s, y + s)], wh)
            for i in range(8): d.line([P(*st[i]), P(*st[i + 1])], cy, K)
            d.ellipse([P(250, 110), P(274, 134)], outline=am, width=3 * K); d.line([P(274, 122), P(390, 60)], am, K)
        else:
            c = (204, 165)
            for k, col in enumerate((cy, am, wh)):
                ph = k * 2.1; pts = [P(c[0] + 130 * math.sin(t + ph) * (.6 + .4 * math.sin(t * .37 + k)), c[1] + 95 * math.sin(t * 1.31 + ph * 2) * (.7 + .3 * math.cos(t * .21))) for t in np.linspace(0, 14, 500)]
                d.line(pts, tuple(int(v * .7) for v in col), K); x, y = pts[-1]; d.ellipse([x - 7 * K, y - 7 * K, x + 7 * K, y + 7 * K], col)
    a = np.asarray(im.resize((1024, 640), Image.LANCZOS)).astype(f32) / 255
    a = a + cv2.GaussianBlur(a, (0, 0), 4) * .6
    savew(a, 'screens')


def ensigns():
    """Sixteen invented flags, 4 x 4."""
    S = 1024; im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im); rng = np.random.default_rng(4)
    pal = [(150, 40, 40), (40, 70, 130), (210, 170, 70), (50, 110, 80), (220, 215, 200), (40, 40, 48), (200, 110, 50), (90, 140, 170)]
    for i in range(16):
        x, y = (i % 4) * 256, (i // 4) * 256; a, b, c = [pal[j] for j in rng.choice(8, 3, replace=False)]
        d.rectangle([x, y, x + 256, y + 256], a); k = i % 5
        if k == 0: d.rectangle([x, y + 85, x + 256, y + 170], b); d.rectangle([x, y + 170, x + 256, y + 256], c)
        elif k == 1: d.rectangle([x + 85, y, x + 170, y + 256], b); d.rectangle([x + 170, y, x + 256, y + 256], c)
        elif k == 2: d.polygon([(x, y), (x + 130, y + 128), (x, y + 256)], b); d.rectangle([x + 130, y + 110, x + 256, y + 146], c)
        elif k == 3: d.ellipse([x + 78, y + 58, x + 178, y + 198], b); d.rectangle([x, y + 220, x + 256, y + 256], c)
        else: d.polygon([(x, y + 256), (x + 256, y), (x + 256, y + 256)], b); d.polygon([(x + 60, y + 40), (x + 90, y + 90), (x + 30, y + 90)], c)
    savew(np.asarray(im).astype(f32) / 255 * .9, 'ensigns')


JOBS = dict(screens=screens, ensigns=ensigns, glass=glass, wheel=wheel, banners=banners, land=land, ashlar=ashlar, slabs=flags_, checker=checker, frieze=frieze, glyphs=glyphs, alloy=alloy, deck=deck, moon=moon, skyfx=skyfx, clouds=clouds, smoke=smoke, flame=flame)
if __name__ == '__main__':
    for j in sys.argv[1:] or JOBS: JOBS[j](); print(j, flush=True)
