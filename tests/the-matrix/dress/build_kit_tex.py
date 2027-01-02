"""Build the shared surface atlas for the clutter kit.

    PYTHONPATH=/tmp/py python3 tests/the-matrix/dress/build_kit_tex.py [--preview file.jpg]

An 8 x 8 grid of cells. The first SURF_N cells are tileable surfaces stored as detail around a
mean (colour / mean / 4, roughness - mean + 0.5); the vertex colour and roughness of each prop
supply the mean. The remaining cells are printed labels with absolute values.
  kit_c.webp  colour (sRGB)
  kit_n.webp  R,G normal x,y (OpenGL), B height
  kit_o.webp  R occlusion, G roughness, B metalness
Writes kit_cells.json (read by the Blender scripts) and games/the-matrix/dress/kitcells.js.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
from decals_hard import Plate

GRID, CELL, GUT = 8, 256, 16
N = CELL - 2 * GUT
SURF, LABELS = [], []


def seamless(a, n=N, crop=0.5, off=(0, 0)):
    """A tileable n x n crop of a larger scan."""
    if a is None:
        return None
    S = a.shape[0]; k = int(S * crop)
    if crop >= 1:
        return resize(a, n, n)
    y0, x0 = int(off[1] * S) % (S - k), int(off[0] * S) % (S - k)
    t = resize(a[y0:y0 + k, x0:x0 + k], n, n)
    r = np.roll(t, (n // 2, n // 2), (0, 1))
    x, y = grid(n)
    w = sstep(0.0, 0.3, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))
    w = sstep(0.3, 0.7, w + (fbm(n, n, 5, 6, 4) - 0.5) * 0.5 * (1 - np.abs(w * 2 - 1)))
    return mix(r, t, w)


def surf(name, size, c, n, r, ao=None, h=None, contrast=1.0, chroma=0.3, bump=1.0, rvar=1.0, lib_=None, flat=0.5, spread=None, aok=1.0):
    """Register a tiling surface. size: metres per repeat."""
    c = resize(c, N); n = resize(n, N) if n is not None else flatn(N, N); r = resize(np.broadcast_to(r, (N, N)) if np.ndim(r) == 0 else r, N)
    l = to_lin(c)
    if flat:
        low = blur(l, N / 6, True); l = l * (l.mean((0, 1)) / np.maximum(low, 1e-4)) ** flat
    m = np.maximum(l.mean((0, 1)), 1e-4)
    rel = l / m; y = luma(l)[..., None] / max(float(luma(m)), 1e-4)
    rel = y + (rel - y) * chroma
    rel = np.maximum(rel, 0.02) ** contrast
    if spread:  # hold the variation to a set strength whatever the scan
        lg = np.log(rel); lg -= lg.mean((0, 1)); rel = np.exp(np.clip(lg * (spread / max(float(lg.std()), 1e-3)), -1.2, 0.9))
    rel /= rel.mean((0, 1))
    h = norm01(resize(h, N)) if h is not None else norm01(luma(l))
    ao = resize(ao, N) if ao is not None else cavity(h, 3, 1.5, True)
    ao = 1 - (1 - np.clip(ao / max(np.percentile(ao, 95), 0.3), 0, 1)) * aok
    rv = np.clip(0.5 + (r - r.mean()) * rvar, 0, 1)
    SURF.append(dict(name=name, size=size, c=to_srgb(np.clip(rel / 4, 0, 1)), n=nscale(n, bump), h=h, o=np.dstack([ao, rv, np.ones_like(rv)]), lib=lib_, mean=to_srgb(m)))


def from_scan(name, s, size, crop=0.5, off=(0.1, 0.2), **kw):
    t = src(s); f = lambda k: seamless(t[k], N, crop, off)
    surf(name, size, f('c'), f('n'), f('r') if t['r'] is not None else 0.7, f('ao'), f('h'), **kw)


def grey(v):
    return np.dstack([v, v, v])


def surfaces():
    x, y = grid(N)
    g = fbm(N, N, 1, 4, 6, 0.6); f = fbm(N, N, 2, 32, 3)
    # 0 plain: faint mottling for painted and moulded things
    surf('plain', 0.5, grey(0.6 + 0.025 * g + 0.015 * f), nrm(f * 0.4 + g * 0.5, 0.5, True), 0.5 + 0.08 * g, np.ones_like(g), g, lib_='plastic')
    from_scan('paint', 'lib:metal_painted', 0.8, 0.6, contrast=0.8, bump=1.2, rvar=1.0, aok=0.7, lib_='metal_painted')
    from_scan('steel', 'lib:metal_dark', 0.8, 0.5, contrast=0.8, bump=1.5, lib_='metal_dark')
    from_scan('brushed', 'lib:metal_brushed', 0.5, 1.0, contrast=1.0, bump=2, rvar=1.5, lib_='metal_brushed')
    from_scan('rust', 'lib:metal_rust', 0.6, 0.5, spread=0.3, chroma=0.5, bump=1.2, aok=0.6, flat=0.8, lib_='metal_rust')
    from_scan('galv', 'acg:Metal032', 0.6, 0.6, contrast=1.0, bump=1.5, rvar=1.5, lib_='metal_brushed')
    from_scan('card', 'lib:cardboard', 0.5, 1.0, contrast=1.4, bump=4, lib_='cardboard')
    from_scan('wood', 'ph:rough_wood', 0.9, 0.8, spread=0.24, chroma=0.3, bump=0.9, aok=0.5, flat=0.9, lib_='wood_worn')
    from_scan('ply', 'ph:plywood', 0.8, 0.8, contrast=1.2, chroma=0.5, bump=2, lib_='wood_light')
    from_scan('veneer', 'lib:wood_dark', 0.6, 0.6, contrast=1.0, chroma=0.5, bump=1.5, lib_='wood_dark')
    from_scan('concrete', 'lib:concrete_rough', 0.8, 0.4, spread=0.16, bump=1.2, aok=0.6, flat=0.8, lib_='concrete_rough')
    from_scan('plaster', 'lib:plaster_dirty', 0.8, 0.4, contrast=0.7, bump=1.5, lib_='plaster_dirty')
    from_scan('fabric', 'lib:fabric', 0.25, 0.6, contrast=1.2, bump=3, lib_='fabric')
    from_scan('leather', 'lib:leather', 0.3, 0.6, contrast=1.2, bump=2, lib_='leather_black')
    # crumpled plastic film
    w1 = fbm(N, N, 11, 3, 5, 0.6); w2 = fbm(N, N, 12, 5, 4, 0.6, aniso=(1, 2.5))
    cr = 1 - np.abs(w1 * 2 - 1); cr2 = 1 - np.abs(w2 * 2 - 1)
    hh = cr ** 3 * 0.7 + cr2 ** 4 * 0.5
    surf('film', 0.5, grey(0.5 + 0.06 * hh), nrm(blur(hh, 2.5, True), 5, True), 0.4 + 0.15 * (1 - hh), cavity(hh, 6, 0.6, True), 0.3 + 0.4 * hh, lib_='plastic', flat=0)
    # paper fibre
    fib = fbm(N, N, 13, 40, 3); surf('paper', 0.3, grey(0.7 + 0.05 * fib + 0.06 * g), nrm(fib + g * 2, 0.8, True), 0.8 + 0.1 * fib, np.ones_like(g), fib, lib_='cardboard')
    # brick clay
    from_scan('clay', 'lib:concrete', 0.3, 0.2, contrast=1.8, bump=5, lib_='concrete')
    from_scan('rubber', 'lib:rubber', 0.3, 1.0, contrast=0.8, bump=2, lib_='rubber')
    # louvres / ribs running along x
    rib = (y * 12) % 1; hh = sstep(0, 0.7, rib) * (1 - sstep(0.8, 1, rib))
    surf('ribs', 0.4, grey(0.25 + 0.5 * hh + 0.05 * g), nrm(blur(hh, 0.8, True), 8, True), 0.5 + 0.2 * (1 - hh), 0.3 + 0.7 * sstep(0, 0.5, hh), hh, lib_='corrugated', flat=0)
    # perforated / mesh grille
    cx, cy = (x * 16) % 1 - 0.5, (y * 16) % 1 - 0.5; hole = sstep(0.36, 0.28, np.hypot(cx, cy))
    surf('mesh', 0.25, grey(0.7 - 0.6 * hole + 0.05 * g), nrm(blur(1 - hole, 0.8, True), 3, True), 0.5 + 0.4 * hole, 1 - 0.8 * hole, 1 - hole, lib_='metal_grate', flat=0)
    from_scan('tread', 'lib:metal_diamond', 0.5, 1.0, contrast=1.0, bump=1.2, lib_='metal_diamond', flat=0)
    # chipped paint over metal
    from_scan('worn', 'ph:rusty_painted_metal', 0.8, 0.6, spread=0.22, chroma=0.25, bump=0.8, aok=0.6, flat=0.8, lib_='metal_painted')
    # foliage mass
    from_scan('leafy', 'lib:foliage', 0.5, 0.5, contrast=1.0, chroma=0.6, bump=1.5, lib_='foliage')
    # soil / dirt
    from_scan('dirt', 'lib:dirt', 0.6, 0.3, contrast=1.0, chroma=0.5, bump=1.5, lib_='dirt')


# ------------------------------------------------------------------ labels
def label(name, c, r=0.6, m=0.0, h=None, bump=2.0, cells=(1, 1), grime=0.15, n=None):
    cw, ch = cells; W, H = cw * CELL - 2 * GUT, ch * CELL - 2 * GUT
    c = resize(c, H, W)
    seed = len(LABELS) + 50
    g = fbm(H, W, seed, 2, 7, 0.75)
    if grime:
        c = c * (1 - grime * 0.6 * sstep(0.2, 1.0, g))[..., None] * (1 - grime * 0.25 * fbm(H, W, seed + 1, 40, 2))[..., None]
    full = lambda v: np.broadcast_to(np.asarray(v, np.float32), (H, W)) if np.ndim(v) == 0 else resize(v, H, W)
    r, m = full(r), full(m)
    hh = full(h) if h is not None else g * 0.2
    nn = nrm(hh, bump) if n is None else resize(n, H, W)
    ao = cavity(hh, 3, 1.0) if h is not None else np.ones((H, W), np.float32)
    LABELS.append(dict(name=name, cells=cells, c=np.clip(c, 0, 0.92), n=nn, h=np.clip(hh, 0, 1), o=np.dstack([ao, np.clip(r + (g - 0.5) * 0.1, 0.03, 1), m])))


def crumple(seed, k=1.0, n=N):
    a = fbm(n, n, seed, 3, 5, 0.6); b = fbm(n, n, seed + 1, 6, 3)
    return ((1 - np.abs(a * 2 - 1)) ** 2 + 0.4 * (1 - np.abs(b * 2 - 1)) ** 3) * k


def photo(cv, x0, y0, x1, y1, rng, dark='#3a3a3a', light='#9a9a94'):
    cv.rect(x0, y0, x1, y1, light)
    w, h = x1 - x0, y1 - y0
    cv.rect(x0, y0 + h * 0.65, x1, y1, '#6a6a66')
    for _ in range(5):
        bx = x0 + rng.uniform(0, w * 0.85); cv.rect(bx, y0 + h * rng.uniform(0.2, 0.6), min(x1, bx + w * rng.uniform(0.1, 0.25)), y0 + h * 0.7, '#55554f')
    for _ in range(2):
        px = x0 + w * rng.uniform(0.25, 0.75); s = h * 0.3
        cv.ell(px, y1 - s * 1.5, s * 0.3, s * 0.36, dark); cv.ell(px, y1 - s * 0.2, s * 0.7, s * 0.8, dark)



def clipped(w, h, bg, fn):
    cv = Canvas(w, h, bg); fn(cv); return cv


def paste(dst, src_, x, y):
    dst.im.paste(src_.im, (int(x * dst.ss), int(y * dst.ss)))


def labels():
    rng = np.random.default_rng(7); S = N
    # newsprint
    for i, head in enumerate(['THE MERIDIAN POST', 'CITY LEDGER']):
        cv = Canvas(S, S, '#b3ad9e')
        if i == 0:
            cv.text(S / 2, 20, head, 26, '#26262a', 'slab', fit=204); cv.rect(10, 36, 214, 38, '#26262a')
            cv.text(S / 2, 54, 'Transit strike enters week two', 17, '#26262a', 'serifb', fit=204)
            paste(cv, clipped(110, 76, '#999999', lambda c: photo(c, 0, 0, 110, 76, rng)), 10, 70)
            greek(cv, 128, 70, 214, 146, '#5a5854', rng, 4, 2, 5); greek(cv, 10, 154, 214, 216, '#5a5854', rng, 4, 4, 6)
        else:
            cv.text(10, 16, 'MARKETS SLIDE AGAIN', 15, '#26262a', 'serifb', 'lm', fit=150)
            greek(cv, 10, 30, 214, 110, '#5a5854', rng, 4, 4, 6)
            paste(cv, clipped(100, 90, '#999999', lambda c: photo(c, 0, 0, 100, 90, rng)), 114, 120)
            greek(cv, 10, 120, 106, 214, '#5a5854', rng, 4, 2, 6)
        label(f'news{i + 1}', cv.out(), 0.85, h=crumple(20 + i, 0.6), bump=5, grime=0.25)
    # typed sheet, lined note
    cv = Canvas(S, S, '#c9c7bf'); cv.rect(24, 20, 110, 30, '#3a3f48'); greek(cv, 24, 46, 200, 200, '#6c6c6c', rng, 7)
    label('doc', cv.out(), 0.85, h=crumple(23, 0.25), bump=4, grime=0.08)
    cv = Canvas(S, S, '#c8c2a0')
    for yy in range(30, S, 14):
        cv.rect(0, yy, S, yy + 1, '#8a9aa8')
        if rng.random() < 0.8:
            xx = 30
            while xx < rng.uniform(120, 200):
                L = rng.uniform(10, 30); cv.line([(xx + t, yy - 4 + 3 * math.sin(t * 1.3 + yy)) for t in range(int(L))], '#2c3550', 1.3); xx += L + 8
    cv.rect(22, 0, 23, S, '#b07070')
    label('note', cv.out(), 0.85, h=crumple(24, 0.3), bump=4, grime=0.1)
    # magazine
    cv = Canvas(S, S, '#7a2e28'); cv.rect(0, 60, S, S, '#3d5560'); cv.ell(140, 150, 60, 80, '#c09a78'); cv.ell(140, 100, 66, 50, '#2a201c'); cv.ell(140, 150, 44, 56, '#c09a78')
    cv.text(S / 2, 32, 'CIRCUIT', 54, '#e0d8c8', 'heavy', fit=200); cv.text(14, 90, 'NIGHT', 22, '#e0c060', 'bold', 'lm'); cv.text(14, 114, 'CITY', 22, '#e0d8c8', 'bold', 'lm')
    greek(cv, 14, 180, 90, 214, '#e0d8c8', rng, 6)
    label('magazine', desat(cv.out(), 0.3), 0.4, grime=0.1)

    # drinks cans and labels wrap around: draw the design twice
    def wrap(name, bg, fn, r=0.35, m=0.3, rims=True):
        cv = Canvas(S * 2, S, bg)
        for o in (0, S):
            sub = Canvas(S, S, bg); fn(sub); paste(cv, sub, o, 0)
        if rims:
            cv.rect(0, 0, S * 2, 12, '#a8aaac'); cv.rect(0, S - 12, S * 2, S, '#a8aaac')
        c = resize(cv.out(), S, S)
        mm = np.full((S, S), m, np.float32)
        if rims:
            mm[:12] = mm[-12:] = 1
        label(name, desat(c, 0.25), r, mm, grime=0.15)


    def cola(c):
        c.poly(spline([(0, 150), (70, 120), (150, 160), (224, 130)], 8) + [(224, 160), (150, 185), (70, 150), (0, 180)], '#d8d2c4'); c.text(112, 90, 'Kola', 80, '#e0d8c8', 'serifi', fit=190)
    wrap('can1', '#8e2420', cola)
    def lime(c):
        c.ell(112, 112, 70, c='#c8c040'); c.ell(112, 112, 58, c='#7aa040'); c.text(112, 112, 'ZEST', 60, '#f0f0e0', 'heavy', fit=200)
    wrap('can2', '#2c6a48', lime)
    def beer(c):
        c.rect(0, 50, S, 60, '#b89a50'); c.rect(0, 164, S, 174, '#b89a50'); c.text(112, 100, 'Harbor', 60, '#e4dccb', 'slab', fit=200); c.text(112, 142, 'LAGER', 26, '#b89a50', 'bold', track=6)
    wrap('can3', '#27406a', beer)
    def energy(c):
        c.poly([(130, 30), (70, 125), (110, 125), (90, 200), (160, 95), (120, 95)], '#a8c040'); c.text(112, 112, 'VOLT', 64, '#d0d0d0', 'italic', fit=200)
    wrap('can4', '#1e2024', energy)
    def water(c):
        c.rect(0, 60, S, 170, '#3a6a9a'); c.poly([(40, 150), (100, 90), (130, 120), (150, 100), (200, 150)], '#d0dce4'); c.text(112, 78, 'CLEAR SPRING', 22, '#f0f0f0', 'bold', fit=200)
    wrap('waterlabel', '#8fa4ac', water, 0.15, 0.0, False)
    def bottle(c):
        c.rect(20, 50, 204, 180, '#c8b890', r=20); c.rect(28, 58, 196, 172, None, r=14, outline='#6a2a20', width=4); c.text(112, 105, 'Old Mill', 44, '#6a2a20', 'serifi', fit=150); c.text(112, 145, 'RESERVE', 18, '#3a2a20', 'serifb', track=4)
    wrap('bottlelabel', '#3a2410', bottle, 0.2, 0.0, False)
    def tin(c):
        for yy in range(0, S, 10):
            c.rect(0, yy, S, yy + 3, '#8a8c8c')
        c.rect(0, 40, S, 184, '#b8862e'); c.ell(112, 120, 44, c='#9a2c20'); c.text(112, 62, 'SOUP', 34, '#f0e8d8', 'heavy')
    wrap('tinlabel', '#a0a2a2', tin, 0.4, 0.2, False)
    def cup(c):
        c.rect(0, 70, S, 160, '#5a4030'); c.text(112, 108, 'Bean & Co', 40, '#e0d4bc', 'serifi', fit=190); c.text(112, 142, 'COFFEE', 16, '#c8b090', 'bold', track=5)
    wrap('cup', '#cfcabd', cup, 0.6, 0.0, False)
    def soda(c):
        for k in range(0, S, 56):
            c.poly([(k, 0), (k + 28, 0), (k + 60, S), (k + 32, S)], '#a02a28')
        c.ell(112, 112, 50, c='#e8e4d8'); c.text(112, 112, 'POP', 44, '#a02a28', 'heavy', fit=84)
    wrap('cup2', '#d8d4c8', soda, 0.5, 0.0, False)

    # can lid
    P = Plate(S, S, '#a4a6a8', 0.35); c0 = S / 2
    P.set(P.circ(c0, c0, 110), 4, 4); P.set(P.circ(c0, c0, 96), 1, 4); P.groove(np.abs(P.circ(c0, c0, 90)) - 1.5, 2)
    P.hole(P.circ(c0, c0 + 48, 24), 5); P.set(P.box(c0 - 14, c0 - 40, c0 + 14, c0 + 22, 12), 4, 2); P.hole(P.circ(c0, c0 - 20, 8), 3, '#555555')
    d = P.finish(3, grime=0.2, wear=0.2, shadow=0, tex='lib:metal_brushed')
    label('canlid', d.c, d.r, 1 - P.void, n=d.n, grime=0)

    # takeaway and packaging
    cv = Canvas(S, S, '#cfcabd'); cv.rect(92, 90, 132, 150, None, outline='#9a2c24', width=5); cv.poly([(70, 92), (112, 60), (154, 92)], '#9a2c24'); cv.poly([(80, 66), (112, 44), (144, 66)], '#9a2c24'); cv.text(112, 180, 'Thank You', 26, '#9a2c24', 'serifi')
    label('takeaway', cv.out(), 0.6, h=crumple(30, 0.2), bump=4, grime=0.25)
    cv = Canvas(S, S, '#b8a888'); cv.rect(12, 12, 212, 212, None, outline='#8a2c24', width=6); cv.ell(112, 100, 56, outline='#8a2c24', width=6)
    cv.text(112, 100, 'PIZZA', 34, '#8a2c24', 'heavy', fit=96); cv.text(112, 184, "SAL'S  ·  HOT & FRESH", 18, '#2f5a3a', 'bold', fit=180)
    c = cv.out(); gr = sstep(0.55, 0.8, fbm(S, S, 31, 4, 5)); label('pizza', c * (1 - 0.3 * gr)[..., None], 0.85 - 0.3 * gr, grime=0.2)
    cv = Canvas(S, S, '#b08a2a'); cv.ell(112, 120, 80, 60, '#8a2a20'); cv.text(112, 112, 'CRUNCH', 50, '#f0e0b0', 'heavy', fit=190); cv.text(112, 160, 'corn chips', 20, '#f0e0b0', 'italic')
    label('chips', desat(cv.out(), 0.25), 0.3, 0.4, h=crumple(32, 1), bump=8)
    cv = Canvas(S, S, '#3a5a8a'); cv.rect(0, 0, S, 70, '#c8a040'); cv.text(112, 38, 'OATIES', 50, '#6a2a20', 'heavy', fit=200); cv.ell(112, 150, 70, 40, '#e0dcd0'); cv.ell(112, 138, 66, 18, '#c8a060')
    label('cereal', desat(cv.out(), 0.3), 0.6)

    # cardboard box faces
    card = lib('cardboard'); cc = recolor(resize(card['c'], S), '#8f7050', 0.5, 1.3)
    def boxface(name, fn, tape=False):
        cv = Canvas(S, S, '#ffffff'); fn(cv); ink = cv.out()
        c = cc * ink
        hh = np.zeros((S, S), np.float32) + fbm(S, S, 40, 4, 4) * 0.3; r = np.full((S, S), 0.88, np.float32)
        if tape:
            x, y = grid(S); t = (np.abs(x - 0.5) < 0.09).astype(np.float32)
            c = mix(c, c * np.array([1.12, 1.05, 0.95]) + 0.03, t); r = mix(r, 0.35, t); hh = hh + t * 0.2 - (np.abs(x - 0.5) < 0.006) * 0.5
        label(name, c, r, h=hh, bump=3, grime=0.25)
    def arrows(cv):
        for ox in (40, 80):
            cv.poly([(ox, 130), (ox + 16, 150), (ox + 6, 150), (ox + 6, 185), (ox - 6, 185), (ox - 6, 150), (ox - 16, 150)], '#555555')
        cv.rect(20, 192, 100, 197, '#555555'); cv.text(150, 50, 'FRAGILE', 34, '#c06058', 'heavy', fit=120)
        cv.rect(120, 130, 204, 196, '#ffffff'); cv.rect(120, 130, 204, 196, None, outline='#999999', width=2)
        for k in range(22):
            cv.rect(128 + k * 3.2, 168, 128 + k * 3.2 + rng.uniform(0.8, 2.4), 190, '#333333')
        greek(cv, 128, 138, 198, 164, '#777777', rng, 6)
    boxface('box1', arrows)
    boxface('box2', lambda cv: (cv.text(60, 190, 'THIS WAY UP', 14, '#666666', 'bold', fit=90)), True)
    def moving(cv):
        cv.text(112, 60, 'ALLIED FREIGHT', 26, '#5a6a8a', 'heavy', fit=190); cv.rect(20, 80, 204, 84, '#5a6a8a'); cv.text(112, 130, '24 x 500', 40, '#666666', 'monob'); cv.text(112, 180, 'HANDLE WITH CARE', 16, '#666666', 'bold')
    boxface('box3', moving)

    # books: a row of spines, and page edges
    cv = Canvas(S, S, '#222222'); xx = 0; hh = np.zeros((S, S), np.float32)
    pal = ['#5a2a24', '#2a3a4a', '#3a4a34', '#7a6a48', '#2a2a2c', '#8a8474', '#4a3a50', '#6a4a2a']
    while xx < S:
        w = int(rng.uniform(16, 34)); col = pal[rng.integers(len(pal))]
        cv.rect(xx, 0, xx + w, S, col); cv.rect(xx + 3, 30, xx + w - 3, 34, '#b0a070'); cv.rect(xx + 3, 180, xx + w - 3, 183, '#b0a070'); cv.rect(xx + w / 2 - 2, 60, xx + w / 2 + 2, 60 + rng.uniform(40, 100), '#c8c0a8')
        seg = np.arange(min(w, S - xx)); hh[:, xx:xx + len(seg)] = np.sin(seg / w * math.pi)[None]
        xx += w
    label('spines', cv.out(), 0.6, h=hh, bump=6)
    x, y = grid(S); pg = 0.75 + 0.1 * noise1(S, 110, 3)[:, None] * np.ones((1, S))
    label('pages', np.dstack([pg, pg * 0.97, pg * 0.88]), 0.9, h=pg, bump=2)

    # electronics
    cv = Canvas(S, S, '#a8a294'); 
    for j in range(5):
        for i in range(14):
            y0 = 12 + j * 41
            if j == 4 and 3 < i < 10:
                if i == 4:
                    cv.rect(8 + 4 * 15, y0, 8 + 10 * 15 - 3, y0 + 34, '#c4beae', r=2)
                continue
            cv.rect(8 + i * 15, y0, 20 + i * 15, y0 + 34, '#c4beae' if (i + j) % 7 else '#8a867c', r=2)
    c = cv.out(); label('keyboard', c, 0.5, h=blur(sstep(0.6, 0.75, luma(c)), 1), bump=3, grime=0.1)
    cv = Canvas(S, S, '#1e4a34')
    for _ in range(60):
        a, b = rng.uniform(0, S, 2); L = rng.uniform(20, 80); cv.line([(a, b), (a + L, b), (a + L + 20, b + 20)], '#4a7a50', 1.5); cv.ell(a, b, 2.5, c='#b0a060')
    for _ in range(9):
        a, b = rng.uniform(10, 170, 2); w, h = rng.uniform(18, 44, 2); cv.rect(a, b, a + w, b + h, '#1a1a1c')
    for _ in range(8):
        a, b = rng.uniform(10, 210, 2); cv.ell(a, b, 6, c='#3a4a7a')
    c = cv.out(); label('pcb', c, 0.45, h=(luma(c) < 0.13).astype(np.float32), bump=3)
    cv = Canvas(S, S, '#26282a'); cv.rect(50, 0, 174, 90, '#9a9c9e'); cv.rect(130, 14, 160, 76, '#26282a'); cv.rect(30, 120, 194, 220, '#c8c4b8'); greek(cv, 44, 140, 180, 210, '#3a4a7a', rng, 14)
    label('floppy', cv.out(), 0.45)
    # screens off / static displays
    cv = Canvas(S, S, '#101614'); greek(cv, 16, 20, 200, 200, '#3f8a5a', rng, 10); label('screen', cv.out(), 0.15, grime=0.05)

    # industrial panels
    def panel(name, P, metal=0.5, **kw):
        d = P.finish(len(LABELS), shadow=0, tex='lib:metal_painted', **kw); label(name, d.c, d.r, metal * (1 - P.void), n=d.n, h=norm01(P.z), grime=0)
    P = Plate(S, S, '#6e726e', 0.5); P.z[:] = 4
    P.groove(np.abs(P.box(10, 10, S - 10, S - 10, 4)) - 1.5, 4, 0.7)
    for sx in (22, S - 22):
        for sy in (22, S - 22):
            P.screw(sx, sy, 5, kind=1)
    P.set(P.box(S - 50, 90, S - 36, 134, 4), 9, 3, '#8a8a88'); P.set(P.box(50, 40, 130, 70, 2), 5, 1, '#b8a040', 0.6)
    panel('elecdoor', P, 0.2, grime=0.6)
    P = Plate(S, S, '#4e5458', 0.5); P.z[:] = 3
    for j in range(4):
        for i in range(3):
            x0, y0 = 12 + i * 68, 12 + j * 51
            if (i + j) % 3 == 0:
                for k in range(5):
                    P.hole(P.box(x0 + 6, y0 + 6 + k * 8, x0 + 58, y0 + 10 + k * 8, 2), 5)
            elif (i + j) % 3 == 1:
                P.set(P.box(x0 + 2, y0 + 2, x0 + 62, y0 + 44, 4), 7, 4, '#5c6266'); P.screw(x0 + 10, y0 + 10, 3); P.screw(x0 + 54, y0 + 36, 3)
            else:
                P.set(P.box(x0 + 2, y0 + 2, x0 + 62, y0 + 44, 3), 1, 2, '#2a2c2e')
                for k in range(4):
                    P.set(P.circ(x0 + 12 + k * 13, y0 + 16, 4.5), 6, 2, ['#8a3028', '#a08a30', '#3a6a48', '#888888'][k])
                P.set(P.box(x0 + 10, y0 + 28, x0 + 54, y0 + 38, 2), 5, 2, '#777a7a')
    panel('greeble', P, 0.5, grime=0.6)
    P = Plate(S, S, '#3c4044', 0.5); P.z[:] = 2
    for j in range(6):
        y0 = 8 + j * 35; P.set(P.box(8, y0, S - 8, y0 + 31, 2), 5, 2, '#55595c' if j % 2 else '#484c50')
        for k in range(10):
            P.hole(P.box(24 + k * 12, y0 + 10, 32 + k * 12, y0 + 20, 1), 4)
        for k in range(3):
            P.paint(P.m(P.circ(160 + k * 12, y0 + 15, 3)), ['#50c070', '#d0a030', '#50c070'][(k + j) % 3], 0.3)
        P.screw(14, y0 + 15, 3); P.screw(S - 14, y0 + 15, 3)
    panel('rack', P, 0.4, grime=0.4)
    # gauges
    cv = Canvas(S, S, '#4a4e50')
    for gx in (60, 164):
        cv.ell(gx, 70, 44, c='#1c1c1c'); cv.ell(gx, 70, 37, c='#c8c4b4')
        for k in range(11):
            a = math.radians(135 + k * 27); cv.line([(gx + math.cos(a) * 28, 70 + math.sin(a) * 28), (gx + math.cos(a) * 34, 70 + math.sin(a) * 34)], '#222222', 2)
        a = math.radians(rng.uniform(160, 330)); cv.line([(gx, 70), (gx + math.cos(a) * 30, 70 + math.sin(a) * 30)], '#a02a20', 3); cv.ell(gx, 70, 5, c='#222222')
    for k in range(5):
        cv.rect(24 + k * 38, 140, 48 + k * 38, 190, '#1e1e1e', r=3); cv.rect(31 + k * 38, 146 + (k % 2) * 18, 41 + k * 38, 166 + (k % 2) * 18, '#b0b0a8', r=2)
    c = cv.out(); label('gauges', c, np.where(luma(c) > 0.6, 0.15, 0.5), 0.2, h=blur(luma(c), 2), bump=3)
    # AC condenser fan
    P = Plate(S, S, '#9a988e', 0.55); P.z[:] = 4; c0 = S / 2
    P.hole(P.circ(c0, c0, 92), 8, '#151515'); rr = np.hypot(P.x - c0, P.y - c0); ang = np.arctan2(P.y - c0, P.x - c0)
    P.c = mix(P.c, hexc('#3a3a3a'), blur(((np.sin(ang * 3 + rr * 0.025) > 0) & (rr < 88)).astype(np.float32), 1.5))
    g = np.maximum(np.minimum(np.abs((rr % 12) - 6) - 1.3, np.minimum(np.abs(P.x - c0), np.abs(P.y - c0)) - 2), rr - 94); g = np.minimum(g, P.circ(c0, c0, 16))
    P.set(g, 6, 1, '#8a8880', 0.5); P.void *= 1 - P.m(g)
    for sx in (14, S - 14):
        for sy in (14, S - 14):
            P.screw(sx, sy, 4)
    panel('acfan', P, 0.2, grime=0.7, wear=0.3)
    P = Plate(S, S, '#8e8c84', 0.55); P.z[:] = 4
    inner = P.box(16, 16, S - 16, S - 16, 3); P.hole(inner, 8)
    f = ((P.y - 16) / 16) % 1; sl = sstep(0, 0.1, f) * (1 - sstep(0.75, 0.85, f)) * P.m(inner)
    P.z += sl * (3 + 7 * f); P.c = mix(P.c, (0.5 + 0.5 * f)[..., None] * hexc('#8e8c84'), sl); P.void *= 1 - sl; P.r = mix(P.r, 0.55, sl)
    panel('louvre', P, 0.2, grime=0.7, wear=0.3)
    # hazard and stencil plates
    x, y = grid(S); s = ((x + y) * 4 % 1 < 0.5).astype(np.float32)
    label('hazard', mix(hexc('#1e1d1b'), hexc('#b08a2a'), blur(s, 0.7)), 0.6, grime=0.35)
    cv = Canvas(S, S, '#5a6050'); cv.text(112, 70, 'No. 34', 60, '#c8c4b0', 'heavy', fit=190); cv.text(112, 130, 'SPARES', 36, '#c8c4b0', 'monob', fit=190); cv.text(112, 175, 'LOT 2207-B', 22, '#c8c4b0', 'mono', fit=190)
    label('mil', cv.out(), 0.6, 0.1, grime=0.35)
    cv = Canvas(S, S, '#c8a030'); cv.poly([(112, 30), (200, 180), (24, 180)], '#1c1c1c'); cv.poly([(112, 56), (178, 168), (46, 168)], '#c8a030'); cv.rect(105, 90, 119, 135, '#1c1c1c'); cv.ell(112, 152, 8, c='#1c1c1c')
    label('warn', cv.out(), 0.5, grime=0.3)
    # wood crate face with stencil
    wd = src('ph:rough_wood'); wc = recolor(resize(wd['c'], S), '#7d6448', 0.5)
    planks = ((y * 4) % 1); gap = sstep(0.0, 0.04, planks) * sstep(0.0, 0.04, 1 - planks)
    cv = Canvas(S, S, '#ffffff'); cv.text(112, 84, 'FRAGILE', 40, '#555555', 'heavy', fit=170); cv.text(112, 140, 'KEEP DRY', 28, '#555555', 'heavy')
    label('crate', wc * cv.out() * (0.3 + 0.7 * gap)[..., None], 0.85, h=gap, bump=4, grime=0.25)
    # dry leaves cluster on dark ground is not cut out, so single leaf colours
    lf = acg('LeafSet011'); (y0, x0, y1, x1), m = islands(lf['a'], 2000, 0.3, 1)[0]
    lc = lf['c'][y0:y1, x0:x1]; la = lf['a'][y0:y1, x0:x1]
    # fill the cell with leaf surface; geometry gives the outline
    lc = dilate(lc, la, 0.5); label('leaf', recolor(lc, '#8a6238', 0.4, 0.8), 0.7, n=nscale(lf['n'][y0:y1, x0:x1], 0.5), grime=0.1)
    # framed print: a muted landscape behind a mount
    x, y = grid(S); u, v = (x - 0.12) / 0.76, (y - 0.12) / 0.76
    n1 = fbm(S, S, 71, 3, 6); n2 = fbm(S, S, 72, 6, 5, aniso=(3, 1)); n3 = fbm(S, S, 73, 24, 3)
    sky = mix(hexc('#5d6a6c'), hexc('#b8a888'), np.clip(v * 1.7, 0, 1))
    sky = mix(sky, hexc('#8c8478'), sstep(0.45, 0.75, n2) * 0.6)
    pic = sky
    for k, (base, amp, col) in enumerate(((0.42, 0.16, '#7c8078'), (0.52, 0.14, '#5c6458'), (0.66, 0.12, '#3e4638'), (0.82, 0.1, '#2c3028'))):
        ridge = base + amp * (noise1(S, 3 + 2 * k, 80 + k) - 0.5) * 1.6 + (noise1(S, 24, 90 + k) - 0.5) * 0.25
        m = sstep(-0.01, 0.01, v - ridge[None, :])
        pic = mix(pic, hexc(col) * (0.8 + 0.4 * n1)[..., None], m)
    water = sstep(0.70, 0.71, v) * sstep(0.80, 0.78, v) * sstep(0.25, 0.4, u + (n1 - 0.5) * 0.3)
    pic = mix(pic, hexc('#9a9484') * (0.85 + 0.3 * n2)[..., None], water * 0.8)
    pic = blur(pic * (0.9 + 0.2 * n3)[..., None], 0.8)
    inside = ((u > 0) & (u < 1) & (v > 0) & (v < 1)).astype(np.float32)
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    mount = hexc('#a8a294') * (0.75 + 0.25 * sstep(0.0, -0.03, edge))[..., None]
    label('picture', mix(mount, pic, inside), 0.35, grime=0.12)


def main():
    surfaces(); labels()
    A = GRID * CELL
    C = np.zeros((A, A, 3), np.float32); Nn = np.zeros((A, A, 3), np.float32); O = np.zeros((A, A, 3), np.float32)
    Nn[..., :2] = 0.5; O[..., 0] = 1; O[..., 1] = 0.5
    table = []
    assert len(SURF) + len(LABELS) <= GRID * GRID, (len(SURF), len(LABELS))
    for i, t in enumerate(SURF + LABELS):
        gx, gy = (i % GRID) * CELL, (i // GRID) * CELL
        mode = 'wrap' if i < len(SURF) else 'edge'
        n3 = np.dstack([t['n'][..., 0] * 0.5 + 0.5, t['n'][..., 1] * 0.5 + 0.5, t['h']])
        for dst, s in ((C, t['c']), (Nn, n3), (O, t['o'])):
            dst[gy:gy + CELL, gx:gx + CELL] = np.pad(s, ((GUT, GUT), (GUT, GUT), (0, 0)), mode=mode)
        e = dict(i=i, name=t['name'])
        if i < len(SURF):
            e.update(size=t['size'], lib=t['lib'])
        table.append(e)
    tot = save(C, 'kit_c.webp', 86) + save(resize(Nn, 1024), 'kit_n.webp', 88) + save(resize(O, 1024), 'kit_o.webp', 85)
    print(f'kit atlas: {len(SURF)} surfaces, {len(LABELS)} labels, {tot // 1024} KiB')
    json.dump(dict(grid=GRID, gutter=GUT / CELL, surf=len(SURF), cells=table), open(os.path.join(HERE, 'kit_cells.json'), 'w'), indent=0)
    with open(os.path.join(GAME, 'dress/kitcells.js'), 'w') as f:
        f.write('// Generated by tests/the-matrix/dress/build_kit_tex.py. Do not edit.\n')
        f.write(f'export const KIT = {{ grid: {GRID}, gutter: {GUT / CELL}, surf: {len(SURF)} }};\n')
        f.write('// name: [cell, metres per repeat, nearest library material]\nexport const CELLS = {\n')
        for e in table:
            f.write(f"  {e['name']}: {json.dumps([e['i'], e['size'], e['lib']] if 'size' in e else [e['i']])},\n")
        f.write('};\n')
    record_sources('kit')
    if '--preview' in sys.argv:
        P = C.copy()
        for i, t in enumerate(SURF):
            gx, gy = (i % GRID) * CELL, (i // GRID) * CELL
            P[gy:gy + CELL, gx:gx + CELL] = to_srgb(to_lin(C[gy:gy + CELL, gx:gx + CELL]) * 4 * to_lin(t['mean']))
        Image.fromarray(to8(resize(P, 1200))).save(sys.argv[sys.argv.index('--preview') + 1], quality=88)


if __name__ == '__main__':
    main()
