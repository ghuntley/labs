"""Builds the tileable surface layers and the shared grime map.
layers_c.webp  colour, normalised so that its mean is MID in linear light
layers_n.webp  normal x, normal y, height
layers_r.webp  roughness (centred on .5), cavity occlusion, wear mask
grime.webp     R smudges, G scratches, B chips
python3 tex.py"""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from img import *
from surfaces import LAYERS

S = 512
yy, xx = (np.mgrid[0:S, 0:S].astype(np.float32) + .5) / S
TAU = 2 * np.pi


def grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, -1)
def nxy(k, **kw): return scan(k, 'nor', S, **kw)[..., :2] * 2 - 1
def rough(k, **kw): return scan(k, 'arm', S, **kw)[..., 1]
def detail(a, s=S / 8): return z(a - blur(a, s))


def scanned(k, rot=0, ns=.08, chroma=.5, contrast=1., flat=.6, crop=None, hmix=0.):
    kw = dict(rot=rot, crop=crop)
    c = scan(k, 'diff', S, **kw); h = scan(k, 'disp', S, **kw); r = rough(k, **kw); ao = scan(k, 'arm', S, **kw)[..., 0]
    c = c * (.5 + .5 * ao[..., None])
    L = lum(c)
    if flat: c = c / (1 + flat * (blur(L, S / 6)[..., None] / L.mean() - 1))
    L = lum(c)[..., None]; c = L + (c - L) * chroma
    mu = c.mean((0, 1)); c = mu * np.clip(c / mu, .05, 6) ** contrast
    hh = span(z(h - .7 * blur(h, S / 8)) + hmix * detail(L[..., 0], S / 16))
    if crop: c, hh, r = tileable(c), tileable(hh), tileable(r)
    n = strength(nxy(k, **kw), ns)
    if crop: n = strength(normal_from(hh, 4), ns)
    return dict(c=c, n=n, h=hh, r=z(r))


def made(c, h, r, ns=.1, k=6):
    h = h.astype(np.float32)
    return dict(c=c if c.ndim == 3 else grey(c), n=strength(normal_from(h, k), ns), h=h, r=z(r) if np.std(r) > 1e-5 else np.zeros_like(h))


def canvas(v=0, k=2): im = Image.new('L', (S * k, S * k), v); return im, ImageDraw.Draw(im)
def down(im): return A(im.resize((S, S), Image.LANCZOS))


def wrapped(fn):
    """Calls fn(dx, dy) for the nine offsets so that drawing wraps."""
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): fn(i * S * 2, j * S * 2)


def spiral(cx, cy, R, turns=3, n=120, a0=0, d=1, r0=0):
    return [(cx + (r0 + (R - r0) * t) * math.cos(a0 + d * t * turns * TAU), cy + (r0 + (R - r0) * t) * math.sin(a0 + d * t * turns * TAU)) for t in np.linspace(0, 1, n)]


def walnut(): return scanned('walnut', ns=.035, chroma=.7, contrast=.75, hmix=1)
def oak(): return scanned('oak', rot=1, ns=.05, chroma=.7, contrast=1.3, hmix=1)
def worn():
    d = scanned('worn', ns=.07, chroma=.35, contrast=.6, flat=.5, hmix=.4)
    c = d['c']; mu = c.mean((0, 1)); d['c'] = mu * (1 + .6 * np.tanh((c / mu - 1) / .6)); return d
def planks():
    d = scanned('planks', rot=1, ns=.16, chroma=.6, contrast=.9, flat=.3, hmix=.3)
    d['h'] = span(d['h'], 1, 90) ** .6; return d


def peel():
    c = scan('peel', 'diff', S); L = lum(c); sat = c.max(-1) - c.min(-1)
    bare = ss(.13, .2, blur(sat, 1.5)) * ss(.35, .6, noise(S, 4, 31, 3))  # where the timber shows
    g = detail(L, 6)
    # paint takes the tint; bare timber stays brown and darker
    paint = grey(.62 + .04 * g); wood = C('#6a4a30') * (.75 + .25 * g[..., None])
    col = mix(paint, wood * 1.3, bare[..., None] * .85)
    h = blur(1 - bare, 1.2) * .8 + .1 * g
    d = made(col, h, bare + .3 * g, .12); d['h'] = span(h); d['w'] = bare
    return d


def leather(): return scanned('leather', ns=.1, chroma=.5, contrast=1.5, hmix=.5)
def velvet(): return scanned('velvet', ns=.07, chroma=0, contrast=2.2, flat=.2)
def linen(): return scanned('linen', ns=.08, chroma=0, contrast=2.5)
def tweed(): return scanned('tweed', ns=.12, chroma=0, contrast=2.2)
def fur(): return scanned('fur', ns=.16, chroma=.3, contrast=2.0)


def weave(k='linen', rep=2):
    return np.tile(detail(scan(k, 'disp', S // rep), 20), (rep, rep))


def damask():
    a = lum(A(art('damask', (.08, .08, .92, .92)).resize((S // 2, S // 2), Image.LANCZOS)))
    t = np.concatenate([a, a[:, ::-1]], 1); t = np.concatenate([t, t[::-1]], 0)
    p = span(blur(t, .8) - .5 * blur(t, 40), 5, 95); w = weave()
    return made(.5 + .2 * p + .03 * w, p * .8 + .08 * w, -p + .2 * w, .08)


def quilt():
    a = A(art('quilt', (.3, .3, .7, .7)).resize((S // 2, S // 2), Image.LANCZOS))
    t = np.concatenate([a, a[:, ::-1]], 1); t = np.concatenate([t, t[::-1]], 0)
    L = lum(t)[..., None]; t = L + (t - L) * .45; t = t.mean((0, 1)) + (t - t.mean((0, 1))) * .55
    u, v = (xx + yy) * 6, (xx - yy) * 6
    puff = np.minimum(np.abs((u % 1) - .5), np.abs((v % 1) - .5)); puff = np.minimum(np.abs(np.sin(u * np.pi)), np.abs(np.sin(v * np.pi))) ** .5
    w = weave()
    return made(t * (.75 + .25 * puff[..., None]), puff * .9 + .06 * w, w, .16)


def scuff():
    sc = detail(lum(scan('scuff', 'diff', S)), S / 10); sm = detail(lum(scan('smear', 'diff', S)), S / 6)
    h = blur(.6 * detail(scan('scuff', 'disp', S), S / 16) + .4 * z(noise(S, 32, 51, 2)), 1.5)
    r = blur(detail(rough('flake'), S / 8), 2) + sm
    return made(.6 + .025 * np.clip(z(blur(sc, 1.5)), -2.5, 2) + .02 * sm, span(h), r, .04)


def tooth():
    th = detail(lum(scan('tooth', 'diff', S)), S / 12); g = z(noise(S, 64, 52, 2))
    h = span(.6 * z(scan('tooth', 'disp', S)) + .5 * g + .4 * th)
    return made(.6 + .04 * th + .02 * g, h, .6 * th - .6 * z(h), .1)


def brushed():
    r = np.random.default_rng(3)
    s = z(ndimage.gaussian_filter(r.random((S, S)).astype(np.float32), (.6, 40), mode='wrap'))
    s2 = z(ndimage.gaussian_filter(r.random((S, S)).astype(np.float32), (3, 80), mode='wrap'))
    sm = detail(lum(scan('smear', 'diff', S)), S / 6)
    return made(.6 + .03 * s + .03 * s2 + .03 * sm, span(s + s2), .5 * s + s2 + sm, .05)


def rust():
    d = scanned('rust', ns=.12, chroma=.7, contrast=1.3, flat=.3, hmix=.5); return d


def hammered():
    r = np.random.default_rng(5); pts = r.random((260, 2))
    from scipy.spatial import cKDTree
    P = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); idx = np.tile(np.arange(len(pts)), 9)
    dist, ii = cKDTree(P).query(np.c_[xx.ravel(), yy.ravel()], k=2)
    cell = r.random(len(pts))[idx[ii[:, 0]]].reshape(S, S).astype(np.float32)
    dent = (dist[:, 0].reshape(S, S) * 16).astype(np.float32)
    edge = ss(0, .006, (dist[:, 1] - dist[:, 0]).reshape(S, S))
    g = detail(lum(scan('flake', 'diff', S)), S / 10)
    h = span(blur(dent ** 2, 2) + .25 * g)
    return made(.55 + .07 * (cell - .5) + .035 * g - .03 * (1 - edge), h, cell + .5 * g, .08)


def alien():
    """Machined plates: seams, rivet rows, turned rings and engraved spirals."""
    im, d = canvas(170); rim, dr = canvas(128); N = S * 2
    def plate(x0, y0, x1, y1, v):
        d.rectangle([x0 + 5, y0 + 5, x1 - 5, y1 - 5], fill=v); d.rectangle([x0 + 5, y0 + 5, x1 - 5, y1 - 5], outline=v + 25, width=6)
    d.rectangle([0, 0, N, N], fill=40)
    P = [(0, 0, 512, 512), (512, 0, 1024, 320), (512, 320, 1024, 512), (0, 512, 320, 1024), (320, 512, 1024, 1024)]
    for i, p in enumerate(P): plate(*p, 150 + (i * 23) % 40)
    def rivets(x0, y0, x1, y1, step=48):
        for x in np.arange(x0 + 26, x1 - 20, step):
            for y in (y0 + 26, y1 - 26): d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=235)
        for y in np.arange(y0 + 26 + step, y1 - 40, step):
            for x in (x0 + 26, x1 - 26): d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=235)
    for p in P: rivets(*p)
    # great spiral boss
    cx, cy = 256, 256
    for R, v in ((200, 90), (190, 200), (160, 120), (150, 175)): d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=v)
    d.line(spiral(cx, cy, 140, 4, 300), fill=70, width=12)
    for i in range(24):
        a = i / 24 * TAU; d.line([(cx + 165 * math.cos(a), cy + 165 * math.sin(a)), (cx + 186 * math.cos(a), cy + 186 * math.sin(a))], fill=100, width=5)
    # louvres
    for y in range(70, 260, 26): d.rectangle([580, y, 956, y + 12], fill=60)
    for x in range(70, 260, 30): d.rectangle([x, 580, x + 14, 956], fill=80)
    # conduit run
    for y in (380, 416, 452): d.line([(560, y), (976, y)], fill=215, width=20)
    for x in (640, 768, 896): d.rectangle([x - 10, 360, x + 10, 472], fill=240)
    # nested arcs and a second spiral
    cx, cy = 672, 768
    d.rectangle([380, 572, 964, 964], outline=90, width=8)
    for R in range(60, 190, 32): d.arc([cx - R, cy - R, cx + R, cy + R], 200, 520 - R, fill=80, width=10)
    d.line(spiral(cx, cy, 50, 2.5, 100, d=-1), fill=230, width=9)
    for sx in (-1, 1):
        d.line(spiral(cx + sx * 225, cy, 48, 2.5, 100, d=sx), fill=80, width=8)
        d.line(spiral(cx + sx * 225, cy - 120, 30, 2, 80, d=-sx), fill=80, width=6); d.line(spiral(cx + sx * 225, cy + 120, 30, 2, 80, d=-sx), fill=80, width=6)
    h = blur(down(im), 1.3)
    g = detail(lum(scan('flake', 'diff', S)), S / 12); turn = np.sin(np.hypot(xx - .25, yy - .25) * 900) * .5
    cav = cavity(h)
    col = (.62 + .06 * g) * (.45 + .55 * cav) * (.8 + .3 * h)
    col = np.dstack([col * .95, col, col * 1.03]) * mix(np.array([1, 1, 1.]), np.array([.8, 1., .95]), (1 - cav)[..., None])
    o = made(col, h + .02 * g, (1 - h) + .5 * g + .1 * turn, .2); o['h'] = span(h, .5, 99.5)
    return o


def alienstone():
    base = scanned('stone', ns=.1)
    im, d = canvas(0)
    # carved interlocking spirals and ribbed bands, like a fossil bed
    def draw(dx, dy):
        for (cx, cy, R, s) in ((260, 260, 220, 1), (770, 300, 180, -1), (300, 770, 190, -1), (760, 780, 230, 1), (520, 520, 90, 1), (0, 520, 110, -1), (520, 0, 100, 1)):
            d.line(spiral(cx + dx, cy + dy, R, 4.5, 300, a0=cx, d=s), fill=255, width=int(R / 14))
            d.ellipse([cx + dx - R - 14, cy + dy - R - 14, cx + dx + R + 14, cy + dy + R + 14], outline=160, width=10)
    wrapped(draw)
    cut = blur(down(im), 1.8)
    warp = (noise(S, 4, 8) - .5) * 24
    cut = ndimage.map_coordinates(cut, [yy * S + warp, xx * S + warp.T], order=1, mode='wrap')
    ribs = .5 + .5 * np.sin((xx * 48 + noise(S, 3, 9) * 4) * TAU)
    erode = ss(.3, .7, noise(S, 6, 10, 4))
    h = span(.7 - cut * (.35 + .3 * erode) + .45 * (base['h'] - .5) + .12 * ribs * (1 - cut) * erode)
    cav = cavity(h); L = lum(base['c']); L = L / L.mean()
    col = .6 * (.5 + .5 * L) * (.55 + .45 * cav) * (.8 + .3 * h)
    return made(col, h, -h + .3 * z(L), .22)


def marble():
    n1 = noise(S, 3, 21, 6); n2 = noise(S, 5, 22, 5); n3 = noise(S, 8, 23, 4)
    v1 = np.abs(np.sin((xx * 2 + yy + n1 * 2.2) * np.pi)); v2 = np.abs(np.sin((xx - yy * 2 + n2 * 2.6) * np.pi))
    vein = np.exp(-v1 * 14) * .8 + np.exp(-v2 * 30) * .5 * ss(.4, .6, n3) + np.exp(-v1 * 3) * .15
    col = .85 - .3 * np.clip(vein, 0, 1) + .06 * (n3 - .5)
    return made(np.dstack([col, col * .99, col * .97]), span(-vein + .2 * n3), vein + .3 * n3, .02)


def stone(): return scanned('stone', ns=.12, chroma=.4, contrast=1.6, hmix=.5)


def brick():
    d = scanned('brick', ns=.18, chroma=.9, contrast=1., flat=.3)
    d['h'] = span(d['h'], 2, 85) ** .7; return d


def tuft():
    n = 4; u, v = (xx + yy) * n, (xx - yy) * n
    fu, fv = u % 1 - .5, v % 1 - .5
    puff = np.maximum(np.cos(fu * np.pi) * np.cos(fv * np.pi), 0) ** .6
    # buttons at the crossings
    bu, bv = (u + .5) % 1 - .5, (v + .5) % 1 - .5; br = np.hypot(bu, bv)
    ang = np.arctan2(bv, bu); crease = np.exp(-br * 4) * (.5 + .5 * np.cos(ang * 8))
    btn = ss(.09, .06, br)
    g = np.tile(detail(scan('leather', 'disp', S // 2), 16), (2, 2))
    h = np.clip(puff - .25 * crease - .3 * np.exp(-br * 6) + .35, 0, 1.2); h = mix(h, .45, btn) + .02 * g
    h = span(h, .2, 99.8)
    return made(.5 + .2 * h + .02 * g - .15 * btn, h, -h + .3 * g, .2)


def ornament():
    """Carved running scroll with leaves, for mouldings and friezes. Two bands per tile."""
    im, d = canvas(50)
    def stroke(pts, w0, w1, v=220):
        n = len(pts)
        for i, (x, y) in enumerate(pts):
            w = (w0 + (w1 - w0) * i / n) / 2; d.ellipse([x - w, y - w, x + w, y + w], fill=v)
    def leaf(x, y, a, L, W, v=190):
        ca, sa = math.cos(a), math.sin(a); P = []
        for t in np.linspace(0, 1, 14): P.append((t * L, W * math.sin(t * math.pi) ** .8 * (1 + .25 * math.sin(t * 20))))
        P = P + [(u, -w) for u, w in P[::-1]]
        d.polygon([(x + u * ca - w * sa, y + u * sa + w * ca) for u, w in P], fill=v)
        d.line([(x, y), (x + L * .9 * ca, y + L * .9 * sa)], fill=v - 70, width=5)
    def draw(dx, dy):
        for row in range(2):
            cy = 256 + row * 512 + dy
            for o, w, v in ((-256, 22, 230), (-228, 10, 150), (218, 10, 150), (234, 22, 230)): d.rectangle([dx, cy + o, dx + 1024, cy + o + w], fill=v)
            for i in range(32): d.ellipse([dx + i * 32 + 6, cy - 214, dx + i * 32 + 26, cy - 196], fill=200); d.ellipse([dx + i * 32 + 6, cy + 196, dx + i * 32 + 26, cy + 214], fill=200)
            f = lambda x: cy + 110 * math.sin(x / 1024 * TAU * 2)
            d.line([(dx + x, f(x)) for x in range(-10, 1040, 6)], fill=215, width=24)
            for i in range(4):
                cx = dx + 128 + i * 256; s = 1 if i % 2 == 0 else -1
                sp = spiral(cx, cy - s * 20, 125, 2.3, 400, a0=s * math.pi / 2, d=s, r0=8)[::-1]
                stroke(sp, 30, 10)
                d.ellipse([cx - 16, cy - s * 20 - 16, cx + 16, cy - s * 20 + 16], fill=250)
                for k in (-1, 0, 1): leaf(cx + k * 20, cy + s * 118, s * math.pi / 2 + k * .9, 75, 16)
                leaf(cx - 128, cy, -s * .9, 110, 20, 170); leaf(cx - 128, cy, math.pi + s * .9, 110, 20, 170)
    wrapped(draw)
    m = down(im); h = blur(m, 2.5) * .6 + blur(m, 1) * .4
    g = detail(lum(scan('walnut', 'diff', S)), 10)
    h = span(h + .015 * g)
    return made(.4 + .35 * h + .03 * g, h, -h + .3 * g, .25)


def build():
    cols, nors, rs_ = [], [], []
    for name in LAYERS:
        d = globals()[name]()
        c = np.clip(d['c'], .01, 4) ** 2.2
        mu = c.reshape(-1, 3).mean(0)
        c = c / (lum(mu) if name in ('peel', 'rust', 'brick', 'quilt') else mu) * .25
        c = np.where(c > .8, .8 + .2 * (1 - np.exp(-(c - .8) / .2)), c) ** (1 / 2.2)
        h = np.clip(d['h'], 0, 1)
        r = np.clip(.5 + .18 * d['r'], 0, 1)
        ao = cavity(h)
        w = d.get('w', np.clip(.5 + .22 * z(blur(h, S / 200) - blur(h, S / 20)), 0, 1))
        cols.append(c); nors.append(np.dstack([d['n'] * .5 + .5, h])); rs_.append(np.dstack([r, ao, w]))
        print(name, end=' ', flush=True)
    print()
    def sheet(L): return np.concatenate([np.concatenate(L[i:i + 6], 1) for i in range(0, len(L), 6)], 0)
    save(sheet(cols), 'layers_c.webp', 74); save(sheet(nors), 'layers_n.webp', 72)
    save(sheet([rs(a, 256) for a in rs_]), 'layers_r.webp', 70)
    I(sheet(cols)).resize((1536, 1024)).save('/tmp/layers_c.jpg'); I(sheet(nors)).resize((1536, 1024)).save('/tmp/layers_n.jpg')


def grime():
    N = 1024; R = np.random.default_rng(77)
    smudge = span(.6 * z(noise(N, 5, 60, 5)) + .5 * z(scan('smear', 'arm', N)[..., 1]))
    Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
    prints = np.zeros((N, N), np.float32)
    for _ in range(24):
        cx, cy, a, rad = R.uniform(0, N), R.uniform(0, N), R.uniform(0, 3.14), R.uniform(14, 30)
        dx = (X - cx + N / 2) % N - N / 2; dy = (Y - cy + N / 2) % N - N / 2
        q = np.hypot((dx * np.cos(a) + dy * np.sin(a)) / rad, (-dx * np.sin(a) + dy * np.cos(a)) / (rad * 1.4))
        prints = np.maximum(prints, np.clip(1 - q, 0, 1) ** .5 * (.6 + .4 * np.sin(q * 40)))
    smudge = np.clip(smudge * .8 + prints * .35, 0, 1)
    im = Image.new('L', (N * 3, N * 3), 0); dr = ImageDraw.Draw(im); rr = random.Random(4)
    for _ in range(260):
        x, y, a, L = rr.uniform(N, 2 * N), rr.uniform(N, 2 * N), rr.gauss(.3, .5) if rr.random() < .7 else rr.uniform(0, 3.14), rr.uniform(15, 160)
        bend = rr.gauss(0, .004); v = rr.randint(60, 255); pts = [(x, y)]
        for _ in range(8): a += bend * 10; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): dr.line([(px + ox, py + oy) for px, py in pts], fill=v, width=1)
    scr = A(im.crop((N, N, 2 * N, 2 * N)))
    fl = lum(scan('flake', 'diff', N))
    chip = span(.6 * z(fl - blur(fl, 60)) + .5 * z(noise(N, 24, 61, 4)))
    save(np.dstack([smudge, scr, chip]), 'grime.webp', 82)


if __name__ == '__main__':
    build()
    if 'nogrime' not in sys.argv: grime()
