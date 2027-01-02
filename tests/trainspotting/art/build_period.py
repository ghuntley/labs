"""Period surfaces for Edinburgh and London around 1990: sandstone, harling, concrete, wallpapers, carpets, lino and the rest.
Each is laid out here and given the grain of a Poly Haven scan (sources.PERIOD).
python build_period.py SRC OUT [names] [--sheet file.jpg]"""
import os, sys, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import paintkit as K
from paintkit import C, rgb, lum, z, blur, ss, mix, span, fill, im8, arr, save, rs, noise, grain, uv, cells, normal_from, addn, cavity, scan, warp, text, font, Tile, courses

OUT = None
meta, pbr, made = {}, {}, {}
BUILD = {}


def surf(fn): BUILD[fn.__name__] = fn; return fn


# Colour size kept for each surface; the rest are 512. Fine grain is costly, so maps are held to a budget in kilobytes.
KEEP = dict(slab=1024, sandstone=1024, sootstone=1024, tenement=1024, trainpaper=1024, peeling=1024, walltile=1024, heather=1024, goods=1024, videos=1024,
            pubcarpet=768, concrete=768, wallpaper=768, wallpaper2=768, wallpaper3=768, flock=768, setts=768, astroturf=768, stockbrick=768, lino2=768, redcarpet=768)


def capped(a, path, q, kb):
    import io
    im = im8(a)
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=4)
        if b.tell() <= kb * 1000 or q <= 40: break
        q -= 8
    open(path, 'wb').write(b.getvalue())


def emit(name, col, h, rough, nor=None, k=3., N=512, M=None, metal=None, ao=None, q=76):
    S = col.shape[0]; h = np.clip(h, 0, 1).astype(np.float32); col = np.clip(col, 0, 1)
    if nor is None: nor = normal_from(h, k * S / 512)
    occ = cavity(h) if ao is None else np.minimum(ao, .4 + .6 * cavity(h))
    if metal is None: metal = np.clip(.5 + .22 * z(blur(h, S / 120) - blur(h, S / 20)), 0, 1)
    rough = np.clip(np.broadcast_to(rough, (S, S)), .04, 1).astype(np.float32)
    K_ = min(KEEP.get(name, 512), S); N = min(N, S); M = min(M or (512 if K_ >= 1024 else 256), S)
    capped(rs(col, K_), f'{OUT}/tex/{name}.webp', q, {1024: 150, 768: 85}.get(K_, 50))
    capped(np.concatenate([rs(nor, N)[..., :2], rs(rough, N)[..., None]], -1), f'{OUT}/tex/{name}_n.webp', 78, 55 if N >= 512 else 20)
    capped(np.stack([rs(h, M), rs(occ, M), rs(metal, M)], -1), f'{OUT}/tex/{name}_h.webp', 76, 50 if M >= 512 else 18)
    meta[name] = [round(float(c), 3) for c in (col.reshape(-1, 3).mean(0) ** 2.2)]
    pbr[name] = [round(float(rough.mean()), 2), round(float(h.mean()), 2)]
    made[name] = (col, nor, h, rough)
    print(name, meta[name], pbr[name], sum(os.path.getsize(f'{OUT}/tex/{name}{s}.webp') for s in ('', '_n', '_h')) // 1000, 'K', flush=True)


def per(I, n, seed, lo=0., hi=1.): return np.random.default_rng(seed).uniform(lo, hi, n).astype(np.float32)[I]
def streaks(S, seed, f=40): return noise(S, f, seed, 3, fy=2)
def tone(c, d, k=.1): return C(c) * (1 + np.clip(d, -3, 3)[..., None] * k)


# ------------------------------------------------------------ masonry
def ashlar(S, seed, soot):
    D, I, U, V, n = courses(S, [.9, 1.1, 1, .85, 1.15, 1, .95, 1.05], seed, (.2, .42))
    sc = scan('stoneface', S); rk = scan('rock', S)
    # every block takes its grain from another part of the scan
    ox, oy = per(I, n, seed + 1, 0, S), per(I, n, seed + 2, 0, S)
    det = warp(sc.det(8), ox, oy); hd = warp(sc.hdet(8), ox, oy); rd = warp(rk.det(6), oy, ox)
    chipn = noise(S, 24, seed + 3, 3); fine = noise(S, 90, seed + 4, 2)
    jw = .0022
    chip = ss(.62, .8, chipn) * .006
    face = ss(jw, jw + .006 + chip, D + (fine - .5) * .002)
    # droved tooling: fine diagonal strokes on some blocks
    x, y = uv(S); tool = np.sin((x * 1 + y * .6) * 2 * np.pi * 160) * (per(I, n, seed + 5) > .5)
    bed = noise(S, 3, seed + 6, 3, fy=60)
    lvl = per(I, n, seed + 7, .78, .95)
    tilt = (U - .5) * per(I, n, seed + 8, -.08, .08) + (V - .5) * per(I, n, seed + 9, -.08, .08)
    h = face * (lvl + tilt + hd * .025 + tool * .008 - ss(.7, .9, noise(S, 12, seed + 10)) * .08) + (1 - face) * (.1 + fine * .1)
    base = mix(fill(S, '#a89c88'), '#857d70', per(I, n, seed + 11) ** 1.5)
    base = mix(base, '#a88a68', ss(.6, 1, per(I, n, seed + 12)) * .6)
    col = base * (1 + det[..., None] * .07 + rd[..., None] * .06 + (bed[..., None] - .5) * .12 + tool[..., None] * .015)
    col *= (.86 + .24 * per(I, n, seed + 13))[..., None]
    # soot: each block blackens at its own rate, and rain washes streaks down
    st = streaks(S, seed + 14); bl = noise(S, 5, seed + 15, 5)
    s = per(I, n, seed + 16) * .4 + bl * .6 + (st - .5) * .35 + (1 - V) * .1 + rd * .06
    sm = ss(.72 - soot * .6, 1.2 - soot * .6, s)
    sm = np.clip(sm * (.5 + soot * .55) + soot * .25, 0, .95)
    col = mix(col, tone('#2c2a28', det, .25), sm)
    edge = 1 - ss(0, .012, D); col *= (1 - edge * .18)[..., None]
    mort = tone('#6e665a' if soot < .5 else '#4a4640', z(fine), .12)
    col = mix(mort, col, ss(.1, .6, face))
    rough = .82 + .05 * hd + .06 * sm
    return col, h, rough


@surf
def sandstone():
    col, h, r = ashlar(1024, 3, .2); emit('sandstone', col, h, r, k=4)


@surf
def sootstone():
    col, h, r = ashlar(1024, 21, .85); emit('sootstone', col, h, r, k=4)


@surf
def tenement():
    """Squared rubble of a Leith tenement: rock-faced blocks in broken courses."""
    S = 1024
    D, I, U, V, n = courses(S, [1.3, .7, 1, .6, 1.4, .8, 1, .6, 1.2, .9], 5, (.1, .3))
    sc = scan('stoneface', S, 2); rk = scan('rock', S)
    ox, oy = per(I, n, 1, 0, S), per(I, n, 2, 0, S)
    det = warp(sc.det(8), ox, oy); hd = warp(rk.hdet(12), ox, oy); rd = warp(rk.det(8), oy, ox)
    nz = noise(S, 30, 6, 3); lump = noise(S, 40, 7, 4)
    d2 = D + (nz - .5) * .008
    face = ss(.002, .02, d2)
    h = np.clip(face * (.55 + .25 * per(I, n, 3) + .25 * (lump - .5) + hd * .06) + .08 * nz, 0, 1)
    base = mix(fill(S, '#9c8c74'), '#6f6a62', per(I, n, 4))
    base = mix(base, '#8a6a52', ss(.7, 1, per(I, n, 5)) * .7)
    col = base * (1 + det[..., None] * .1 + rd[..., None] * .1) * (.8 + .3 * per(I, n, 6))[..., None]
    s = per(I, n, 7) * .5 + noise(S, 4, 8, 5) * .5 + (streaks(S, 9) - .5) * .3 + (lump - .5) * .3
    col = mix(col, tone('#2e2b28', det, .3), ss(.4, .85, s) * .8)
    col = mix(tone('#7d7466', z(nz), .15), col, ss(.05, .4, face))
    col *= (.6 + .4 * cavity(h))[..., None]
    emit('tenement', col, h, .86 + .05 * hd, k=5)


@surf
def stockbrick():
    S = 1024; sc = scan('brick', S)
    L = lum(sc.col); col = (L[..., None] + (sc.col - L[..., None]) * .85) * .92
    col = mix(col, col * .55, ss(.45, .8, noise(S, 4, 3, 5) + (streaks(S, 4) - .5) * .3) * .6)
    h = span(z(sc.h - blur(sc.h, S / 20)) + .8 * z(sc.ao - blur(sc.ao, S / 20)), .5, 97)
    h = h ** (math.log(.8) / math.log(float(np.clip(np.median(h), .2, .9))))
    emit('stockbrick', col * (.4 + .6 * sc.ao[..., None]), h, .85 + .06 * z(sc.rough), nor=sc.nor)


@surf
def breezeblock():
    S = 1024; D, I, U, V, n = courses(S, 8, 1, fixed=4)
    sc = scan('concrete2', S, 2); g = grain(S, 3, 1.2); pits = ss(1.6, 2.6, grain(S, 4, 1.5))
    face = ss(.003, .009, D + (noise(S, 60, 5, 2) - .5) * .003)
    h = face * (.8 + .08 * per(I, n, 6) + .03 * g - .15 * pits + .03 * sc.hdet()) + .1
    col = tone('#8d8a84', sc.det(8) * .6 + g * .5, .1) * (.9 + .18 * per(I, n, 7))[..., None] * (1 - pits[..., None] * .4)
    col = mix(col, col * .7, ss(.5, .85, noise(S, 4, 8, 5)) * .7)
    col = mix(tone('#a09c94', g, .06), col, ss(.1, .6, face))
    emit('breezeblock', col, h, .92 - .04 * g, k=3)


# ------------------------------------------------------------ render and concrete
@surf
def harling():
    """Scottish wet-dash roughcast."""
    S = 768; sc = scan('stucco', S)
    d1, d2, i = cells(S, 5000, 3); d3, _, j = cells(S, 1500, 4)
    a = np.clip(1 - d1 * 90, 0, 1) ** .7 * per(i, 5000, 5, .3, 1); b = np.clip(1 - d3 * 50, 0, 1) ** .8 * per(j, 1500, 6, .1, .8)
    lump = noise(S, 20, 7, 4)
    h = span(blur(np.maximum(a * .6, b) + lump * .9 + sc.hdet() * .25, 1.2), .5, 99.5)
    h = .25 + .75 * h
    ao = cavity(h)
    col = tone('#c9c2b4', sc.det(6), .05) * (.72 + .3 * ao)[..., None] * (.96 + .07 * per(i, 5000, 8))[..., None]
    col = mix(col, col * np.array([.72, .7, .66]), ss(.5, .9, noise(S, 3, 9, 5) + (streaks(S, 10, 24) - .5) * .4) * .6)
    emit('harling', col, h, .9 + .05 * z(lump) * .5, k=3)


@surf
def render():
    S = 768; sc = scan('render', S); st = scan('stucco', S)
    d = z(sc.L - .6 * blur(sc.L, S / 6))
    col = tone('#bdb5a6', d * .8 + st.det() * .4, .09)
    col = mix(col, col * .78, ss(.55, .9, streaks(S, 3, 20)) * .5)
    h = span(sc.hdet(8) + .6 * st.hdet() + .5 * z(noise(S, 10, 4)))
    emit('render', col, .3 + .7 * h, .88 + .05 * d, k=2.5)


@surf
def concrete():
    """Board-marked concrete wall."""
    S = 1024; sc = scan('concrete', S); x, y = uv(S)
    d = z(sc.L - .5 * blur(sc.L, S / 5))
    # shuttering boards and panel joints with tie holes
    b = (y * 16) % 1; bi = (y * 16).astype(int); board = np.random.default_rng(2).uniform(-1, 1, 16).astype(np.float32)[bi]
    wood = noise(S, 4, 5, 3, fy=160)
    lip = np.exp(-np.minimum(b, 1 - b) * 30)
    px, py = (x * 2) % 1, (y * 2) % 1; jd = np.minimum(np.minimum(px, 1 - px), np.minimum(py, 1 - py)) / 2
    joint = 1 - ss(.001, .004, jd)
    hx, hy = np.abs(px - .5) - .3, np.abs(py - .5) - .3; hole = 1 - ss(.008, .013, np.hypot(hx, hy))
    pits = ss(2.2, 3, grain(S, 6, 1.6))
    h = .7 + board * .04 + (wood - .5) * .06 + lip * .06 + sc.hdet() * .03 - joint * .5 - hole * .6 - pits * .2
    col = tone('#8e8b85', d, .13) * (1 + board * .04 + (wood - .5) * .08)[..., None]
    col = mix(col, col * np.array([.62, .6, .56]), ss(.5, .95, streaks(S, 7, 30) * .6 + noise(S, 3, 8) * .5) * .7)
    col *= (1 - .5 * joint - .6 * hole - .4 * pits)[..., None]
    emit('concrete', col, h, .86 + .05 * d, k=3)


@surf
def slab():
    """A city pavement: sawn sandstone flags in a half bond, laid level with narrow joints. One tile is 3 m."""
    S = 1024; D, I, U, V, n = courses(S, 5, 31, fixed=4)  # flags of 75 x 60 cm
    sc = scan('stoneface', S); cf = scan('concrete2', S); dt = scan('dirt', S)
    ox, oy = per(I, n, 32, 0, S), per(I, n, 33, 0, S)
    det = warp(sc.det(10), ox, oy); fine = warp(cf.det(16), oy, ox); hd = warp(cf.hdet(16), ox, oy)
    bed = warp(noise(S, 3, 34, 3, fy=40), oy, ox)
    g = grain(S, 35, 1.)
    nz = noise(S, 50, 36, 3)
    # joints about 8 mm wide, with a worn arris and the odd nick
    nick = ss(.78, .9, noise(S, 30, 37, 3)) * .0025
    d2 = D + (nz - .5) * .0008
    face = ss(.0008, .0035 + nick, d2)
    lvl = per(I, n, 38, .84, .9) + (U - .5) * per(I, n, 39, -.03, .03) + (V - .5) * per(I, n, 40, -.03, .03)
    h = .3 + face * (lvl - .3 + hd * .012 + g * .006)
    base = mix(fill(S, '#7d786f'), '#6f6c68', per(I, n, 41))
    base = mix(base, '#857a6a', ss(.7, 1, per(I, n, 42)) * .6)
    col = base * (1 + det[..., None] * .045 + fine[..., None] * .05 + (bed[..., None] - .5) * .08 + g[..., None] * .02)
    col *= (.94 + .12 * per(I, n, 43))[..., None]
    # trodden-in dirt, darker toward the joints
    stain = ss(.6, 2.2, z(dt.L) * .7 + z(noise(S, 4, 44, 5)) * .7)
    col = mix(col, col * np.array([.72, .7, .67]), stain * .7)
    col *= (1 - (1 - ss(0, .012, D)) * .1)[..., None]
    # flattened chewing gum
    d1, _, gi = cells(S, 500, 45)
    gum = (1 - ss(.0022, .0034, d1 + (nz - .5) * .0015)) * (per(gi, 500, 46) > .9) * per(gi, 500, 47, .3, .8)
    col = mix(col, col * .5, gum)
    col = mix(tone('#4c4842', g, .1), col, ss(.15, .75, face))
    rough = .78 + .04 * hd - .06 * stain + .1 * (1 - face)
    emit('slab', col, h, rough, k=1.2, ao=1 - (1 - face) * .35)


@surf
def concretefloor():
    S = 1024; sc = scan('concrete2', S); dt = scan('dirt', S); x, y = uv(S)
    d = z(sc.L - .5 * blur(sc.L, S / 5)); dd = z(dt.L)
    jd = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)); joint = 1 - ss(.001, .004, jd)
    col = tone('#7c7973', d, .14)
    stain = ss(.3, 1.8, dd + z(noise(S, 4, 3)) * .6)
    col = mix(col, col * np.array([.55, .52, .48]), stain * .8) * (1 - .5 * joint)[..., None]
    h = .6 + sc.hdet() * .08 + .1 * (noise(S, 6, 4) - .5) - joint * .5
    emit('concretefloor', col, h, .72 + .08 * d - .2 * stain, k=2.5)


# ------------------------------------------------------------ peeling paint
def flakes(S, seed, cover=.4):
    w = ((noise(S, 8, seed, 4) - .5) * .06, (noise(S, 8, seed + 1, 4) - .5) * .06)
    f = noise(S, 7, seed + 2, 6, fy=4) * .65 + noise(S, 28, seed + 3, 3) * .35
    f = warp(f, w[0] * S, w[1] * S)
    t = np.quantile(f, cover)
    return f - t


@surf
def peeling():
    """Layers of institutional paint flaking off bare plaster."""
    S = 1024; sc = scan('peel2', S); pl = scan('plaster', S)
    f1 = flakes(S, 10, .36); f2 = f1 * .6 + flakes(S, 20, .5) * .6
    top = ss(0, .004, f1); mid = ss(0, .004, f2 + .05)
    d1, d2, i = cells(S, 1400, 5, ((noise(S, 10, 6) - .5) * .05, (noise(S, 10, 7) - .5) * .05))
    craze = (1 - ss(0, .001, d2 - d1)) * ss(.5, .75, noise(S, 5, 8)) * top
    curl = np.exp(-np.maximum(f1, 0) / .012) * top; curl2 = np.exp(-np.maximum(f2 + .05, 0) / .01) * mid * (1 - top)
    g = sc.det(12)
    h = .3 + pl.hdet() * .04 + mid * .18 + top * .22 + curl * .25 + curl2 * .12 - craze * .12 + g * .01
    bare = mix(tone('#7a7062', pl.det(8), .18), tone('#5a4a3c', g, .2), ss(.5, .8, noise(S, 6, 9)) * .7)
    under = tone('#6f7f72', g, .1)
    paint = tone('#a9ad9c', g, .08) * (1 + (noise(S, 3, 11) - .5) * .2)[..., None]
    col = mix(mix(bare, under, mid), paint, top)
    # shadow thrown by the lifted lip
    sh = np.clip(blur(np.roll(np.roll(h, 5, 0), 3, 1), 2.5) - h, 0, 1)
    col *= (1 - np.clip(sh * 2.2, 0, .6))[..., None] * (1 - craze * .3)[..., None]
    col = mix(col, col * 1.15, curl * .5)
    grime = ss(.45, .9, noise(S, 4, 12, 5) * .7 + streaks(S, 13, 30) * .4)
    col = mix(col, col * np.array([.55, .52, .44]), grime * .8)
    emit('peeling', col, h, .9 - .3 * top - .15 * mid * (1 - top) + .05 * g, k=4)


# ------------------------------------------------------------ wallpapers
def paper(name, col, seed, emboss=.3, rough=.78, age=1., drops=2, N=256):
    """Ages a printed pattern into hung paper: drop seams, paste bubbles, nicotine and the tooth of the sheet."""
    S = col.shape[0]; x, y = uv(S); L = lum(col)
    g = grain(S, seed, .8); bl = noise(S, 4, seed + 1, 5)
    sx = (x * drops) % 1; seam = np.exp(-np.minimum(sx, 1 - sx) / drops * S / 1.2)
    bub = ss(.6, .9, noise(S, 6, seed + 2, 3))
    col = mix(col, lum(col)[..., None], .15) * (1 + g * .02)[..., None]
    col = mix(col, col * np.array([.86, .78, .62]), (.25 + .5 * bl) * age * .6)
    col = col * (1 - seam * .25)[..., None]
    h = .5 + (L - blur(L, 6)) * emboss + bub * .15 + g * .02 - seam * .2
    emit(name, col, h, rough + .05 * z(bl) + g * .02 - (L - L.mean()) * .2, k=2.5, N=N, q=80)


def flower(d, X, Y, r, n, petal, mid, rot=0, inner=None):
    for i in range(n):
        a = rot + i * 2 * math.pi / n; cx, cy = X + math.cos(a) * r * .55, Y + math.sin(a) * r * .55
        pts = [(cx + math.cos(a) * r * .5 * math.cos(t) - math.sin(a) * r * .3 * math.sin(t), cy + math.sin(a) * r * .5 * math.cos(t) + math.cos(a) * r * .3 * math.sin(t)) for t in np.linspace(0, 6.283, 16)]
        d.polygon(pts, fill=petal)
        if inner: d.polygon([(cx + (px - cx) * .55, cy + (py - cy) * .55) for px, py in pts], fill=inner)
    d.ellipse([X - r * .3, Y - r * .3, X + r * .3, Y + r * .3], fill=mid)


def leaf(d, X, Y, a, L, w, c, vein=None):
    ca, sa = math.cos(a), math.sin(a)
    P = lambda t, s: (X + ca * L * t - sa * w * s, Y + sa * L * t + ca * w * s)
    ts = np.linspace(0, 1, 10)
    d.polygon([P(t, math.sin(math.pi * t) ** .8) for t in ts] + [P(t, -math.sin(math.pi * t) ** .8) for t in ts[::-1]], fill=c)
    if vein: d.line([P(0, 0), P(.9, 0)], fill=vein, width=max(1, int(w * .15)))


@surf
def wallpaper():
    """1970s: big orange and brown blooms on mustard."""
    S = 768; T = Tile(S, '#c8963e'); d = T.d; N = T.N; r = random.Random(4)
    for j in range(3):
        for i in range(3):
            cx, cy = (i + .5 * (j % 2) + .25) / 3 % 1, (j + .5) / 3
            def m(X, Y, k=(i + j) % 2):
                R = N * .12
                for q in range(4): leaf(d, X, Y, q * 1.571 + .785, R * 1.75, R * .38, '#5e6a24', '#8a8a3a')
                flower(d, X, Y, R, 8, '#6a3418' if k else '#c8541a', '#e8c890', .3 * k, '#d8701e' if k else '#e89a30')
                flower(d, X, Y, R * .5, 6, '#e8c890', '#6a3418')
            T.each(cx, cy, .25, m)
            T.each((cx + 1 / 6) % 1, (cy + 1 / 6) % 1, .1, lambda X, Y: flower(d, X, Y, N * .05, 6, '#e6c48a', '#a8441a', .5))
    paper('wallpaper', T.arr(), 30, .4, .7)


@surf
def wallpaper2():
    """1970s geometric: interlocking rounded squares in brown, cream and orange."""
    S = 768; x, y = uv(S); n = 4
    u, v = (x * n) % 1 - .5, (y * n) % 1 - .5; ci = ((x * n).astype(int) + (y * n).astype(int)) % 2
    q = (np.abs(u) ** 3 + np.abs(v) ** 3) ** (1 / 3)
    u2, v2 = (x * n + .5) % 1 - .5, (y * n + .5) % 1 - .5; q2 = np.hypot(u2, v2)
    pal = ['#5a3020', '#e0cba0', '#c8642a', '#e0cba0', '#8a5a2a', '#d8a040']
    col = fill(S, pal[0])
    for k, t in enumerate((.46, .38, .3, .22, .12)):
        c = np.where(ci[..., None] == 1, C(pal[(k + 1) % 6]), C(pal[(k + 3) % 6]))
        col = mix(col, c, ss(t + .006, t - .006, q))
    col = mix(col, '#e0cba0', ss(.13, .12, q2)); col = mix(col, '#c8642a', ss(.08, .07, q2))
    paper('wallpaper2', col, 40, .4, .68)


@surf
def wallpaper3():
    """1980s: a sprig of roses between soft stripes, for front rooms and care homes."""
    S = 768; T = Tile(S, '#d9cbb4'); d = T.d; N = T.N; r = random.Random(8)
    for i in range(4):
        x0 = i * N / 4
        d.rectangle([x0, 0, x0 + N * .07, N], fill='#c9b49c'); d.rectangle([x0 + N * .08, 0, x0 + N * .086, N], fill='#a8807a'); d.rectangle([x0 - N * .016 + (N if i == 0 else 0), 0, x0 - N * .01 + (N if i == 0 else 0), N], fill='#a8807a')
    for i in range(4):
        for j in range(4):
            cx, cy = (i + .64) / 4, (j + .5 * (i % 2) + .25) / 4 % 1
            def m(X, Y):
                R = N * .028
                for q in range(6): leaf(d, X, Y, q * 1.05 + .3, R * 2.6, R * .6, '#7d8a6a', '#a0aa88')
                for ox, oy, s in ((0, 0, 1), (1.3, .9, .7), (-1.1, 1.1, .6), (.4, -1.4, .55)):
                    flower(d, X + ox * R, Y + oy * R, R * s * 1.2, 7, '#b8707a', '#8a4450', ox, '#d09a9a')
                    d.ellipse([X + ox * R - R * .2, Y + oy * R - R * .2, X + ox * R + R * .2, Y + oy * R + R * .2], fill='#e0c080')
            T.each(cx, cy, .12, m)
    paper('wallpaper3', T.arr(), 50, .3, .8, .8)


@surf
def wallpaper4():
    """Faded Regency stripe, the sort left in bedsits and cheap hotels."""
    S = 512; x, y = uv(S); u = (x * 6) % 1
    band = lambda a, b: ss(a - .004, a + .004, u) * ss(b + .004, b - .004, u)
    col = fill(S, '#c8b898')
    col = mix(col, '#7a8a78', band(.1, .5)); col = mix(col, '#9a5a48', band(.56, .6)); col = mix(col, '#9a5a48', band(0, .04))
    col = mix(col, '#c8b898', band(.28, .32) * .6)
    v = (y * 24) % 1
    col = mix(col, '#7a8a78', ss(.3, .25, np.hypot((u - .8) * 4, (v - .5))) * .8)
    col = mix(col, lum(col)[..., None] * np.array([1.05, 1, .9]), .3 + .4 * noise(S, 3, 61))
    paper('wallpaper4', col, 60, .3, .82, 1.3, 3)


def loco(kind, body, trim, W=520):
    """An original side-on steam engine for the children's wallpaper."""
    H = int(W * .42); im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im); s = W / 520
    R = lambda a, b, c, e, f, **k: d.rectangle([a * s, b * s, c * s, e * s], fill=f, **k)
    E = lambda cx, cy, r, f, o=None, w=0: d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=f, outline=o, width=int(w * s))
    P = lambda pts, f: d.polygon([(a * s, b * s) for a, b in pts], fill=f)
    Ln = lambda pts, f, w=3: d.line([(a * s, b * s) for a, b in pts], fill=f, width=max(1, int(w * s)))
    dark, lite, ink = rgb(body, .6), rgb(body, 1.5), (28, 26, 28)
    def wheel(cx, r, cy=None):
        cy = cy or 205 - r; E(cx, cy, r, ink); E(cx, cy, r * .84, trim); E(cx, cy, r * .7, (40, 36, 36))
        for i in range(10): a = i * .628; Ln([(cx, cy), (cx + math.cos(a) * r * .72, cy + math.sin(a) * r * .72)], trim, 2.5)
        E(cx, cy, r * .2, (190, 180, 160))
    def tender(x0, x1):
        P([(x0 + 8, 92), (x0 + 40, 74), (x1 - 40, 72), (x1 - 10, 92)], ink)
        R(x0, 90, x1, 150, body); R(x0 + 8, 98, x1 - 8, 142, None, outline=trim, width=int(3 * s)); R(x0 - 4, 88, x1 + 4, 94, dark)
        R(x0, 150, x1, 162, ink); R(x1, 140, x1 + 10, 150, ink)
        for i in range(3): wheel(x0 + 28 + i * (x1 - x0 - 56) / 2, 20)
    if kind == 0:  # express pacific
        R(40, 70, 270, 128, body); R(40, 76, 270, 86, lite); R(40, 116, 270, 128, dark)
        R(30, 68, 90, 130, (44, 46, 54)); R(30, 74, 90, 82, (80, 82, 92))
        for bx in (130, 180, 230): R(bx, 70, bx + 4, 128, trim)
        P([(52, 70), (56, 40), (50, 34), (78, 34), (72, 40), (76, 70)], ink); d.pieslice([160 * s, 50 * s, 200 * s, 90 * s], 180, 360, fill=body)
        R(205, 58, 215, 70, (200, 160, 60))
        R(262, 52, 340, 140, body); R(256, 44, 348, 56, dark); R(276, 66, 300, 96, (230, 214, 170)); R(306, 66, 330, 120, ink); R(268, 104, 300, 132, None, outline=trim, width=int(3 * s))
        R(20, 132, 345, 142, ink); R(14, 128, 26, 150, (170, 40, 30)); R(4, 135, 14, 143, ink); R(70, 142, 120, 170, dark)
        wheel(50, 18); wheel(92, 18)
        for cx in (150, 212, 274): wheel(cx, 32)
        wheel(325, 18); Ln([(150, 182), (274, 182)], (200, 200, 195), 6); Ln([(110, 158), (212, 182)], (170, 170, 165), 5)
        tender(352, 505)
    elif kind == 1:  # tank engine
        R(90, 80, 290, 135, body); R(80, 78, 130, 136, (44, 46, 54)); R(90, 86, 290, 94, lite)
        P([(96, 80), (100, 36), (94, 28), (122, 28), (116, 36), (120, 80)], ink); d.pieslice([180 * s, 56 * s, 224 * s, 104 * s], 180, 360, fill=(200, 160, 60))
        R(150, 96, 290, 150, body); R(158, 104, 282, 142, None, outline=trim, width=int(3 * s)); R(196, 116, 244, 130, (200, 160, 60))
        R(285, 50, 380, 150, body); d.chord([275 * s, 30 * s, 390 * s, 70 * s], 180, 360, fill=dark); E(308, 82, 13, (230, 214, 170), trim, 3); R(332, 68, 366, 140, ink)
        R(380, 100, 440, 150, body); P([(384, 100), (410, 84), (436, 100)], ink)
        R(66, 148, 452, 158, ink); R(60, 144, 72, 166, (170, 40, 30)); R(446, 144, 458, 166, (170, 40, 30))
        for cx in (160, 250, 340): wheel(cx, 28)
        Ln([(160, 186), (340, 186)], (200, 200, 195), 6)
    elif kind == 2:  # streamlined
        P([(20, 140), (24, 110), (50, 80), (100, 62), (330, 60), (340, 140)], body)
        P([(40, 100), (70, 78), (110, 70), (330, 68), (330, 78), (110, 80)], lite)
        for k in range(3): Ln([(34 + k * 8, 128 - k * 12), (330, 128 - k * 12)], trim, 3)
        P([(280, 66), (330, 66), (330, 92), (292, 92)], (230, 214, 170)); R(96, 52, 130, 64, ink)
        R(30, 140, 340, 160, dark)
        wheel(60, 17); wheel(100, 17)
        for cx in (160, 222, 284): wheel(cx, 30)
        Ln([(160, 184), (284, 184)], (200, 200, 195), 6)
        tender(350, 505)
    else:  # old single-wheeler
        R(120, 90, 300, 130, body); R(120, 95, 300, 102, lite); R(110, 88, 150, 132, (44, 46, 54))
        P([(122, 90), (126, 30), (112, 14), (150, 14), (136, 30), (140, 90)], ink); R(112, 14, 150, 22, (200, 160, 60))
        d.pieslice([190 * s, 60 * s, 230 * s, 120 * s], 180, 360, fill=(200, 160, 60))
        R(300, 60, 350, 140, body); R(294, 54, 356, 62, dark); E(322, 84, 11, (230, 214, 170), trim, 3)
        R(100, 136, 356, 146, (150, 40, 30)); d.pieslice([190 * s, 112 * s, 290 * s, 212 * s], 180, 360, fill=body)
        wheel(140, 22); wheel(240, 44); wheel(330, 22)
        tender(362, 490)
    return im


def front(body, trim, W=150):
    im = Image.new('RGBA', (W, W)); d = ImageDraw.Draw(im); s = W / 150; ink = (28, 26, 28)
    b = lambda *a: [v * s for v in a]
    d.rectangle(b(25, 30, 125, 110), fill=body); d.chord(b(18, 14, 132, 50), 180, 360, fill=rgb(body, .6))
    d.ellipse(b(32, 40, 50, 58), fill=(230, 214, 170)); d.ellipse(b(100, 40, 118, 58), fill=(230, 214, 170))
    d.rectangle(b(66, 12, 84, 50), fill=ink); d.rectangle(b(62, 8, 88, 16), fill=ink)
    d.ellipse(b(42, 44, 108, 110), fill=(44, 46, 54), outline=trim, width=int(3 * s)); d.ellipse(b(70, 72, 80, 82), fill=(190, 180, 160))
    d.rectangle(b(22, 108, 128, 124), fill=(170, 40, 30)); d.ellipse(b(30, 110, 44, 124), fill=ink); d.ellipse(b(106, 110, 120, 124), fill=ink)
    d.rectangle(b(40, 124, 52, 142), fill=ink); d.rectangle(b(98, 124, 110, 142), fill=ink)
    return im


@surf
def trainpaper():
    """Children's wallpaper crowded with steam engines."""
    S = 1024; T = Tile(S, '#d8c8a4'); N = T.N
    liv = [('#2a3f6a', '#d8b060'), ('#6e2a26', '#e0c080'), ('#2f5038', '#e0a040'), ('#33353c', '#c84a3a'), ('#3a5a78', '#f0e0c0'), ('#5a4030', '#e8d0a0')]
    r = random.Random(12); rows = 9; crop = lambda im: im.crop(im.getbbox())
    for j in range(rows):
        y = (j + .5) / rows; ims = []; k = j * 3
        kinds = [(j + i) % 4 for i in range(3)] + ([4] if j % 2 else [1])
        r.shuffle(kinds)
        for t in kinds:
            b, tr = liv[(k * 5 + j) % 6]; k += 1
            if t < 4:
                im = crop(loco(t, b, tr, 600))
                if k % 3 == 0: im = im.transpose(Image.FLIP_LEFT_RIGHT)
            else: im = crop(front(b, tr, 240))
            ims.append(im)
        gap = N * .012; sc_ = (N - gap * len(ims)) / sum(i.width for i in ims); x = r.random() * N
        for im in ims:
            w, h = int(im.width * sc_), min(int(im.height * sc_), int(N / rows * .97))
            im = im.resize((w, h), Image.LANCZOS)
            T.stamp(im, ((x + w / 2) / N) % 1, y + (N / rows * .47 - h / 2) / N); x += w + gap
    col = T.arr()
    paper('trainpaper', col, 70, .25, .72, .8, 2, 256)


@surf
def flock():
    """Pub flock: raised damask in claret on a dull gold ground."""
    S = 768; x, y = uv(S); n = 2
    # an ogee trellis, each cell holding a palmette
    u = (x * n) % 1; v = (y * n) % 1
    def ogee(u, v):
        a = np.abs(u - .5) * 2; b = v
        wdt = .5 - .5 * np.cos(b * 2 * np.pi); wdt = .12 + .88 * wdt ** .8
        return a / wdt, b
    q1, b1 = ogee(u, v); q2, b2 = ogee((u + .5) % 1, (v + .5) % 1)
    q = np.where(q1 < q2, q1, q2); b = np.where(q1 < q2, b1, b2)
    a = np.where(q1 < q2, np.abs(u - .5), np.abs((u + .5) % 1 - .5)) * 2; c = (b - .5) * 2
    line = ss(.1, .06, np.abs(q - 1)) + ss(.04, .02, np.abs(q - .84)) * .8
    r = np.hypot(a * 1.1, c * .9); th = np.arctan2(a, -c)
    pet = .42 + .1 * np.cos(th * 9) - .1 * np.cos(th)
    body = ss(pet, pet - .03, r)
    cut = ss(.12, .05, np.abs(np.sin(th * 4.5 + 1.57))) * ss(.18, .3, r)
    body = body * (1 - cut) * (1 - ss(.03, .01, np.abs(r - .2)))
    scroll = ss(.05, .02, np.abs(np.hypot(a - .42, c - .42) - .13)) + ss(.05, .02, np.abs(np.hypot(a - .3, c + .55) - .1))
    stem = ss(.04, .02, a) * ss(.95, .8, np.abs(c))
    m = np.clip(line + body + scroll + stem, 0, 1) * ss(1.12, 1.05, q)
    g = grain(S, 3, .7); vv = scan('velvet', S, 2).det()
    col = mix(tone('#8a6a3c', g, .04), tone('#5a1618', vv, .12), m)
    col = mix(col, col * .7, ss(.5, .9, noise(S, 3, 4)) * .6)
    emit('flock', col, .3 + blur(m, 1) * .5 + g * .03, .5 + .45 * m, k=3, N=512, M=256)


@surf
def woodchip():
    S = 768; r = random.Random(5); T = Tile(S, 0, 2, 'L'); d = T.d
    for _ in range(5200):
        x, y, a, L, w, v = r.random(), r.random(), r.uniform(0, 3.14), r.uniform(4, 16), r.randint(2, 6), r.randint(90, 255)
        dx, dy = math.cos(a) * L, math.sin(a) * L
        T.each(x, y, .02, lambda X, Y: d.line([(X - dx, Y - dy), (X + dx, Y + dy)], fill=v, width=w))
    h = span(blur(T.arr(), 1.3) + noise(S, 12, 3) * .25 + grain(S, 4) * .03, .5, 99.7)
    ao = cavity(h)
    col = tone('#cfc6b0', z(noise(S, 4, 6)), .04) * (.8 + .22 * ao)[..., None]
    emit('woodchip', col, .2 + .8 * h, .8 - .1 * h, k=3.5)


# ------------------------------------------------------------ floors
def pile(S, seed):
    g = grain(S, seed, .7); g2 = grain(S, seed + 1, 1.6); f = scan('fleece', S, 2 if S >= 512 else 1)
    return z(g * .6 + g2 * .5 + f.det(16) * .6)


@surf
def redcarpet():
    S = 768; p = pile(S, 3); worn = ss(.4, .85, noise(S, 3, 4, 5)); st = ss(.66, .9, noise(S, 7, 5, 5) + p * .03); nap = noise(S, 8, 6, 3)
    col = tone('#6e2422', p * (1 - worn * .5), .13) * (.85 + .3 * nap)[..., None]
    col = mix(col, tone('#8a4a40', p, .1), worn * .55)
    col = mix(col, tone('#3a1614', p, .2), st * .45)
    col *= (.9 + .2 * noise(S, 2, 7))[..., None]
    h = np.clip(.55 + p * .12 * (1 - worn * .6) - worn * .15 + (nap - .5) * .2, 0, 1)
    emit('redcarpet', col, h, .95 - .1 * worn - .1 * st, k=2.5)


@surf
def pubcarpet():
    """The loud Axminster of a British local."""
    S = 1024; x, y = uv(S)
    wx, wy = (noise(S, 3, 3, 2) - .5) * .12, (noise(S, 3, 4, 2) - .5) * .12
    u, v = (x + wx) * 4, (y + wy) * 4
    a, b = (u + v) % 1 - .5, (u - v) % 1 - .5
    q = np.abs(a) + np.abs(b); rr = np.hypot(a, b); th = np.arctan2(b, a)
    col = fill(S, '#6e1418')
    col = mix(col, '#1e2a4a', ss(.03, .02, np.abs(np.maximum(np.abs(a), np.abs(b)) - .5) - .04))
    col = mix(col, '#c08a2a', ss(.02, .012, np.abs(np.maximum(np.abs(a), np.abs(b)) - .4)))
    pet = .26 + .07 * np.cos(th * 8)
    col = mix(col, '#1f5a4a', ss(pet + .01, pet - .01, rr)); col = mix(col, '#c08a2a', ss(.015, .008, np.abs(rr - pet)))
    col = mix(col, '#b8402a', ss(.15, .14, rr + .04 * np.cos(th * 6))); col = mix(col, '#d8b870', ss(.06, .05, rr))
    c2 = np.hypot(.5 - np.abs(a), .5 - np.abs(b)); col = mix(col, '#c08a2a', ss(.14, .13, c2)); col = mix(col, '#6e1418', ss(.08, .07, c2))
    sw = np.sin((u * 3 + np.sin(v * 6.283) * .3) * 6.283); col = col * (1 + .08 * sw)[..., None]
    p = pile(S, 8); worn = ss(.5, .85, noise(S, 3, 9, 5)); st = ss(.68, .78, noise(S, 7, 10, 4))
    col = col * (1 + p * .1)[..., None]; col = mix(col, lum(col)[..., None] * 1.1 + .05, worn * .4); col *= (1 - st * .4)[..., None]
    emit('pubcarpet', col, np.clip(.5 + p * .12 + (lum(col) - .3) * .3 - worn * .1, 0, 1), .93 - .1 * st, k=3)


@surf
def lino():
    """Marbled vinyl tiles, scuffed, in two tones."""
    S = 768; D, I, U, V, n = courses(S, 6, 1, fixed=6, bond=0); x, y = uv(S)
    sc = scan('lino', S)
    chk = ((x * 6).astype(int) + (y * 6).astype(int)) % 2
    m = noise(S, 6, 3, 5, fy=18); m2 = warp(m, per(I, n, 4, 0, S), per(I, n, 5, 0, S))
    m2 = np.where(chk == 1, m2.T, m2)
    vein = ss(.55, .75, m2) * .6 + (np.abs(np.sin(m2 * 14)) ** 8) * .3
    col = np.where(chk[..., None] == 1, C('#9a9282'), C('#b8ae98')).astype(np.float32)
    col = col * (1 + (m2 - .5) * .25 - vein * .12 + sc.det() * .03)[..., None] * (.95 + .1 * per(I, n, 6))[..., None]
    seam = 1 - ss(.0008, .0025, D)
    dirt = ss(.55, 1, noise(S, 4, 7, 5)) * .7; scuff = ss(.8, .9, noise(S, 30, 8, 2, fy=6)) * ss(.5, .7, noise(S, 5, 9))
    col = mix(col, col * np.array([.7, .66, .58]), dirt * .6) * (1 - seam * .5 - scuff * .3)[..., None]
    emit('lino', col, .7 - seam * .5 + (m2 - .5) * .05 + per(I, n, 10, -.04, .04), .32 + .25 * dirt + .2 * scuff + .3 * seam + .04 * sc.det(), k=2)


@surf
def lino2():
    S = 768; sc = scan('lino2', S); L = sc.L[..., None]
    col = (L + (sc.col - L) * .7) * .85
    dirt = ss(.5, .9, noise(S, 4, 7, 5)); col = mix(col, col * np.array([.65, .6, .52]), dirt * .6)
    emit('lino2', col, .4 + .5 * span(sc.hdet(12)), .4 + .08 * z(sc.rough) + .2 * dirt, nor=addn(normal_from(sc.h, 1), sc.nor))


@surf
def walltile():
    """Grimy white 15 cm wall tiles."""
    S = 1024; n8 = 10; D, I, U, V, n = courses(S, n8, 1, fixed=n8, bond=0)
    g = grain(S, 2); face = ss(.0014, .0045, D)
    gone = (per(I, n, 3) > .985).astype(np.float32); cracked = (per(I, n, 4) > .9).astype(np.float32)
    ang = per(I, n, 5, 0, 3.14); off = per(I, n, 6, -.2, .2)
    cl = np.abs((U - .5) * np.cos(ang) + (V - .5) * np.sin(ang) - off + (noise(S, 40, 7, 2) - .5) * .12)
    crack = (1 - ss(.004, .012, cl)) * cracked * face
    pl = scan('concrete2', S, 2)
    tilt = (U - .5) * per(I, n, 8, -.1, .1) + (V - .5) * per(I, n, 9, -.1, .1)
    h = (face * (.8 + tilt + (noise(S, 30, 10, 2) - .5) * .04) + .15) * (1 - gone) + gone * (.2 + pl.hdet() * .05) - crack * .2
    col = tone('#d6d4c8', g, .01) * (.93 + .1 * per(I, n, 11))[..., None]
    col = mix(col, '#c8c0a0', ss(.7, 1, per(I, n, 12)) * .5)
    grout = tone('#5e564a', g, .2)
    col = mix(grout, col, ss(.2, .7, face)); col = mix(col, tone('#7a7266', pl.det(), .2), gone); col *= (1 - crack * .6)[..., None]
    near = (1 - ss(.002, .012, D + (noise(S, 30, 13, 3) - .5) * .012)) * (.4 + .8 * noise(S, 6, 20))
    film = ss(.5, 1.0, noise(S, 4, 14, 5) * .7 + streaks(S, 15, 36) * .45)
    drip = ss(.7, .95, streaks(S, 16, 60)) * ss(.4, .7, noise(S, 3, 17))
    dirt = np.clip(near * .55 + film * .6 + drip * .5, 0, 1)
    col = mix(col, col * np.array([.62, .56, .42]), dirt * .8)
    mould = ss(.6, .8, noise(S, 8, 18, 5)) * near * ss(-.5, 1, grain(S, 19, 1.5)); col = mix(col, '#1e2018', mould * .8)
    emit('walltile', col, h, np.where(gone > 0, .9, .12 + dirt * .45 + (1 - face) * .8 + g * .02), k=3)


@surf
def formica():
    """Speckled laminate with a faint linen print."""
    S = 512; x, y = uv(S)
    sp = ss(1.8, 2.4, grain(S, 3, .8)); sp2 = ss(2, 2.6, grain(S, 4, 1.2))
    weave = (np.sin(x * 6.283 * 128) * np.sin(y * 6.283 * 128)) * .5 + z(noise(S, 128, 5, 1, fy=8)) * .5 + z(noise(S, 8, 6, 1, fy=128)) * .5
    col = tone('#c9c2b2', weave, .025); col = mix(col, '#8a8478', sp * .6); col = mix(col, '#e8e4da', sp2 * .6)
    sm = noise(S, 4, 7, 5)
    emit('formica', col, .5 + weave * .03 + (sm - .5) * .1, .3 + .12 * (sm - .5) + .03 * weave, k=1.5, N=256)


@surf
def ceilingtile():
    S = 768; D, I, U, V, n = courses(S, 2, 1, fixed=2, bond=0)
    fis = ss(1.9, 2.6, z(noise(S, 90, 3, 2, fy=160))); pit = ss(2, 2.8, grain(S, 4, 1))
    tee = 1 - ss(.008, .011, D)
    st = noise(S, 3, 5, 4); ring = np.exp(-((st - .72) / .015) ** 2) * (I == 1); inside = ss(.72, .8, st) * (I == 1)
    col = tone('#c8c4b8', grain(S, 6), .03) * (1 - fis * .18 - pit * .2)[..., None] * (.96 + .06 * per(I, n, 7))[..., None]
    col = mix(col, col * np.array([.8, .68, .5]), np.clip(ring * .8 + inside * .4, 0, 1))
    col = mix(col, '#d8d6d0', tee)
    emit('ceilingtile', col, .5 - fis * .2 - pit * .15 + tee * .3, .92 - .5 * tee, k=3)


# ------------------------------------------------------------ outdoors
@surf
def astroturf():
    S = 1024; r = random.Random(3); T = Tile(S, '#2c5226', 1); H = Tile(S, 0, 1, 'L')
    for _ in range(40000):
        x, y, a, L = r.random(), r.random(), r.gauss(1.2, .7), r.uniform(5, 12)
        c = r.choice(('#4c8a40', '#56964a', '#447c3a', '#62a050', '#3e7436', '#74a458')); k = r.uniform(.75, 1.15); v = r.randint(120, 255)
        dx, dy = math.cos(a) * L, math.sin(a) * L
        T.each(x, y, .02, lambda X, Y: T.d.line([(X, Y), (X + dx, Y + dy)], fill=rgb(c, k), width=2))
        H.each(x, y, .02, lambda X, Y: H.d.line([(X, Y), (X + dx, Y + dy)], fill=v, width=2))
    x, y = uv(S); col = T.arr(); h = blur(H.arr(), .8)
    tuft = .5 + .5 * np.sin(x * 6.283 * 128)
    worn = ss(.5, .85, noise(S, 3, 5, 5)); seam = np.exp(-np.minimum(x, 1 - x) * S / 2)
    col = mix(col, col * np.array([1.15, 1.0, .8]) + .04, worn * .6) * (.9 + .15 * tuft)[..., None] * (1 - seam * .3)[..., None]
    col *= (.85 + .3 * noise(S, 6, 6))[..., None]
    col = mix(col, lum(col)[..., None], .3) * .9
    emit('astroturf', col, np.clip(.3 + h * (1 - worn * .4) * .6 + tuft * .1, 0, 1), .8 + .06 * (1 - h), k=2, q=72)


@surf
def heather():
    """Moorland: tussocks of grass, dark heather in flower, moss and peat."""
    S = 1024; g = scan('grass', S, 2); dg = scan('drygrass', S, 2)
    gd, dd = g.det(12), dg.det(12)
    w = ((noise(S, 6, 1) - .5) * 60, (noise(S, 6, 2) - .5) * 60)
    clump = warp(noise(S, 14, 3, 5), *w); zone = warp(noise(S, 4, 5, 5), w[1], w[0])
    sprig = z(grain(S, 6, 1.1) * .7 + grain(S, 7, 2.5) * .8)
    tuss = ss(.2, .8, clump)
    hz = ss(.45, .62, zone + sprig * .04 + (clump - .5) * .3)
    grass = mix(tone('#56662a', gd, .22), tone('#857848', dd, .2), ss(.35, .75, noise(S, 6, 8, 4)) * .75)
    heath = mix(tone('#3a2e24', sprig, .28), tone('#4a4428', sprig, .28), ss(.35, .7, noise(S, 12, 9)))
    bloom = ss(.8, 2.2, sprig + z(noise(S, 16, 10, 3)) * .9) * tuss
    heath = mix(heath, tone('#74507a', sprig, .2), bloom * .7)
    col = mix(grass, heath, hz)
    gap = ss(.3, .12, clump + gd * .03)
    col = mix(col, mix(tone('#2c221a', dd, .3), tone('#5a6428', sprig, .25), ss(.45, .6, noise(S, 6, 11))), gap * .7)
    h = np.clip(.15 + tuss * .6 + mix(gd, sprig, hz) * .07 + hz * .1, 0, 1)
    col *= (.75 + .35 * tuss)[..., None]
    emit('heather', col, h, .9 - gap * .2, k=3.5, q=74)


@surf
def wettarmac():
    S = 1024; a = scan('asphalt', S, 2); rd = scan('road', S)
    d = a.det(16); rdd = z(rd.L - blur(rd.L, S / 6))
    pool = noise(S, 4, 3, 5); pud = ss(.66, .72, pool + d * .015); damp = ss(.3, .66, pool)
    h = np.clip(.55 + d * .08 + rdd * .06 - (pool - .5) * .5, 0, 1)
    h = mix(h, np.full_like(h, .45), pud)
    col = tone('#444446', d * .8 + rdd * .5, .2) * (1 - .25 * damp - .3 * pud)[..., None]
    col = mix(col, '#1c1d20', pud * .6)
    rough = np.clip(.62 - .25 * damp + d * .06, .3, 1) * (1 - pud) + .06 * pud
    emit('wettarmac', col, h, rough, k=3)


@surf
def setts():
    """Granite setts of an old Edinburgh street."""
    S = 1024; D, I, U, V, n = courses(S, 14, 4, (.09, .16))
    rk = scan('rock', S, 2); nz = noise(S, 40, 5, 3); g = grain(S, 6, .8)
    face = ss(.002, .016, D + (nz - .5) * .006)
    dome = np.sqrt(np.clip(face, 0, 1))
    h = np.clip(dome * (.7 + .25 * per(I, n, 7)) + rk.hdet() * .04 * face + .05, 0, 1)
    col = mix(fill(S, '#6c6a68'), '#7a6a62', per(I, n, 8)) * (.75 + .45 * per(I, n, 9))[..., None] * (1 + g * .12 + rk.det() * .1)[..., None]
    col = mix(tone('#2e2a26', g, .3), col, ss(.1, .5, face))
    emit('setts', col, h, .85 - .3 * dome + .05 * g, k=4)


# ------------------------------------------------------------ cloth and finishes
@surf
def baize():
    S = 512; f = scan('fleece', S); nap = noise(S, 6, 3, 4, fy=24); g = grain(S, 4, .7)
    col = tone('#25603a', f.det(12) * .5 + g * .5, .06) * (.93 + .14 * nap)[..., None]
    chalk = ss(.8, .95, noise(S, 8, 5, 4)); col = mix(col, '#6a8a9a', chalk * .15)
    emit('baize', col, .5 + f.hdet() * .08 + g * .04, .95, k=1.5, N=256)


@surf
def vinyl():
    """Grained upholstery vinyl, near neutral so that tints take."""
    S = 512; d1, d2, i = cells(S, 1800, 3, ((noise(S, 20, 4, 2) - .5) * .02,) * 2)
    pebble = ss(0, .008, d2 - d1); crease = noise(S, 4, 5, 4); cr = np.exp(-((crease - .5) / .02) ** 2) * ss(.5, .7, noise(S, 3, 6))
    h = .4 + pebble * .3 + (crease - .5) * .3 - cr * .3
    col = fill(S, '#b4b0aa') * (.9 + .1 * pebble)[..., None] * (1 - cr * .2)[..., None]
    emit('vinyl', col, h, .38 + .15 * (1 - pebble) + .1 * (noise(S, 5, 7) - .5), k=2.5, N=512, M=256)


@surf
def moquette():
    """Bus and train seat velour."""
    S = 512; T = Tile(S, '#23305e'); d = T.d; N = T.N; r = random.Random(9)
    for _ in range(90):
        x, y, a, L, w = r.random(), r.random(), r.choice((.6, 2.2, 0, 1.57)) + r.uniform(-.2, .2), r.uniform(30, 110), r.randint(10, 26)
        c = r.choice(('#c8402a', '#e0a030', '#3a8a8a', '#7a4a9a', '#d8d0b0', '#4a6ac0'))
        dx, dy = math.cos(a) * L, math.sin(a) * L
        T.each(x, y, .15, lambda X, Y: d.line([(X - dx, Y - dy), (X + dx, Y + dy)], fill=c, width=w))
    p = pile(S, 3); x, y = uv(S); rib = np.sin(x * 6.283 * 96)
    col = T.arr() * (1 + p * .15 + rib * .06)[..., None]
    emit('moquette', col, .5 + p * .12 + rib * .08, .93, k=2.5, N=256)


@surf
def shutter():
    S = 768; sc = scan('shutter', S); L = sc.L
    col = np.repeat((.55 + (L - L.mean()) * 1.2)[..., None], 3, -1) * np.array([1, 1, 1.02], np.float32)
    rust = ss(.6, 1.0, noise(S, 4, 3, 6) * .8 + streaks(S, 4, 30) * .3 + (1 - sc.h) * .2)
    col = mix(col, tone('#5a4030', sc.det(), .3), rust * .5)
    emit('shutter', col, sc.h, .5 + .1 * z(sc.rough) + .35 * rust, nor=sc.nor, metal=.7 * (1 - rust), ao=sc.ao)


@surf
def plywood():
    S = 768; sc = scan('ply', S); x, y = uv(S)
    jd = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)); joint = 1 - ss(.001, .004, jd)
    col = mix(sc.col, sc.L[..., None], .3) * 1.25; col = mix(col, col * .7, ss(.5, .9, noise(S, 3, 3, 5)) * .6) * (1 - joint * .6)[..., None]
    emit('plywood', col, .7 + sc.hdet() * .05 - joint * .6, .75 + .06 * sc.det(), k=2)


@surf
def goods():
    """Shelves of packets, tins and boxes for shops."""
    S = 1024; im = Image.new('RGB', (S, S), (30, 28, 26)); hm = Image.new('L', (S, S), 0); rm = Image.new('L', (S, S), 230)
    d, dh, dr = ImageDraw.Draw(im), ImageDraw.Draw(hm), ImageDraw.Draw(rm); r = random.Random(21)
    pal = ['#c8281e', '#e8b020', '#1e5aa8', '#2a8a4a', '#e86a1a', '#f0ece0', '#7a2a8a', '#1a1a1a', '#d84a7a', '#20a0b0', '#8a5a2a']
    words = ['OATS', 'TEA', 'CORN', 'SOUP', 'JAM', 'FIZZ', 'MINT', 'RICE', 'SOAP', 'CHOC', 'BRAN', 'SALT', 'COLA', 'PEAS']
    rows = 4; RH = S // rows
    for j in range(rows):
        y1 = (j + 1) * RH - 6; x = 0
        while x < S - 20:
            kind = r.choice(('box', 'box', 'tin', 'jar', 'bag')); c, c2 = r.sample(pal, 2); w = {'box': r.randint(70, 120), 'tin': r.randint(44, 60), 'jar': r.randint(50, 64), 'bag': r.randint(70, 100)}[kind]
            h = {'box': r.randint(150, 230), 'tin': r.randint(70, 100), 'jar': r.randint(90, 130), 'bag': r.randint(130, 190)}[kind]; word = r.choice(words)
            for _ in range(r.randint(2, 5)):
                if x + w > S: break
                stack = 2 if kind == 'tin' and h * 2 < RH - 20 else 1
                for s in range(stack):
                    b = y1 - s * h; t = b - h
                    if kind in ('tin', 'jar'):
                        for i in range(w):
                            sh = .55 + .5 * math.sin(math.pi * (i + .5) / w); d.line([(x + i, t + (14 if kind == 'jar' else 0)), (x + i, b)], fill=rgb(c, sh)); dh.line([(x + i, t), (x + i, b)], fill=int(100 + 150 * sh / 1.05))
                            d.line([(x + i, t + h * .35), (x + i, t + h * .7)], fill=rgb(c2, sh))
                            if kind == 'jar': d.line([(x + i, t), (x + i, t + 14)], fill=rgb('#c0a040', sh))
                            else: d.line([(x + i, t), (x + i, t + 4)], fill=rgb('#b0b0b0', sh)); d.line([(x + i, b - 4), (x + i, b)], fill=rgb('#b0b0b0', sh))
                        dr.rectangle([x, t, x + w, b], fill=70)
                    else:
                        (d.rounded_rectangle if kind == 'bag' else d.rectangle)([x + 1, t, x + w - 2, b], fill=c, **({'radius': 18} if kind == 'bag' else {}))
                        dh.rectangle([x + 2, t, x + w - 3, b], fill=200 if kind == 'box' else 170); dr.rectangle([x, t, x + w, b], fill=150 if kind == 'box' else 60)
                        d.rectangle([x + 1, t + h * .12, x + w - 2, t + h * .36], fill=c2) if kind == 'box' else d.ellipse([x + 8, t + h * .15, x + w - 8, t + h * .5], fill=c2)
                        text(d, (x + w / 2, t + h * (.24 if kind == 'box' else .32)), word, 'archivo', 26, c, w - 16)
                        d.ellipse([x + w * .2, t + h * .52, x + w * .8, t + h * .52 + w * .6], fill=rgb(c2, .9), outline=rgb(c, .6), width=3)
                        d.line([(x + 2, t), (x + 2, b)], fill=rgb(c, .6), width=2)
                x += w + 2
            x += r.choice((0, 4, 10))
    col = arr(im); col = mix(col, lum(col)[..., None], .2) * .9; h = blur(arr(hm), 1.2)
    yy = (np.arange(S) % RH) / RH; col *= (.55 + .45 * ss(0, .5, yy))[:, None, None]
    emit('goods', col, h, arr(rm), k=3, q=78)


@surf
def videos():
    """Rows of rental video spines."""
    S = 1024; im = Image.new('RGB', (S, S), (14, 14, 14)); hm = Image.new('L', (S, S), 0); d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hm); r = random.Random(5)
    pal = ['#b02020', '#e0c020', '#2050a0', '#f0f0f0', '#e06020', '#208050', '#802080', '#202020', '#30a0c0']
    A = ['NIGHT', 'IRON', 'LAST', 'RED', 'COLD', 'WILD', 'DARK', 'HIGH', 'LOST', 'FINAL', 'DEAD', 'BLUE']; B = ['RUN', 'FURY', 'ROAD', 'CHASE', 'HOUR', 'CITY', 'STRIKE', 'HUNT', 'ZONE', 'GOALS']
    rows = 5; RH = S / rows
    for j in range(rows):
        n = 32; w = S / n
        for i in range(n):
            x0 = i * w; y1 = (j + 1) * RH - 4; y0 = y1 - RH * r.uniform(.86, .92); c = r.choice(pal); c2 = r.choice(pal)
            d.rectangle([x0 + 1, y0, x0 + w - 2, y1], fill=(24, 24, 26)); d.rectangle([x0 + 4, y0 + 10, x0 + w - 5, y1 - 10], fill=c)
            d.rectangle([x0 + 4, y1 - 40, x0 + w - 5, y1 - 10], fill=c2); dh.rectangle([x0 + 2, y0, x0 + w - 3, y1], fill=r.randint(190, 255))
            lab = Image.new('RGBA', (130, 24)); text(ImageDraw.Draw(lab), (65, 12), f'{r.choice(A)} {r.choice(B)}', 'bebas', 22, 'black' if lum(C(c)) > .5 else 'white', 124)
            lab = lab.rotate(90, expand=True); im.paste(lab, (int(x0 + 4), int(y0 + 14)), lab)
    emit('videos', arr(im), blur(arr(hm), 1), .35, k=3, N=256, q=78)


def sheet(path):
    names = list(made); c = 6; t = 300; o = Image.new('RGB', (c * t, ((len(names) + c - 1) // c) * t)); d = ImageDraw.Draw(o)
    for i, n in enumerate(names):
        col, nor, h, r = made[n]; nn = nor * 2 - 1; L = np.array([-.5, .5, .7]); L /= np.linalg.norm(L)
        lit = col * (.35 + .9 * np.clip(nn @ L, 0, 1))[..., None]
        o.paste(im8(lit).resize((t, t), Image.LANCZOS), (i % c * t, i // c * t)); d.rectangle([i % c * t, i // c * t, i % c * t + 90, i // c * t + 12], fill='black'); d.text((i % c * t + 2, i // c * t), n, fill='white')
    o.save(path, quality=88)


if __name__ == '__main__':
    K.SRC, OUT = sys.argv[1], sys.argv[2]; args = sys.argv[3:]; sh = None
    if '--sheet' in args: i = args.index('--sheet'); sh = args[i + 1]; del args[i:i + 2]
    for n, fn in BUILD.items():
        if not args or n in args: fn(); K._scans.clear()
    mp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/trainspotting/js/gfx/meta.js')
    old = json.loads(open(mp).read().split('=', 1)[1].rstrip().rstrip(';'))
    old['tex'].update(meta); old['pbr'].update(pbr)
    open(mp, 'w').write('// Generated by tests/trainspotting/art/build_tex.py\nexport const META = ' + json.dumps(old, separators=(',', ':')) + ';\n')
    if sh: sheet(sh)
