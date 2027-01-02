"""Neutral detail surfaces for vertex-coloured geometry. Each averages DETAIL in linear light; the runtime
multiplies that back out, so the palette colour survives and gains grain, relief and uneven roughness.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_detail.py [names...]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
import tex_world as W

DETAIL = 0.8   # keep in step with view/surface.js
N = 512


def srgb(l): return np.where(l <= 0.0031308, l * 12.92, 1.055 * np.maximum(l, 0) ** (1 / 2.4) - 0.055)


def neutral(v, amt):
    """Grey modulation around DETAIL with roughly `amt` of spread."""
    v = (v - v.mean()) / (v.std() + 1e-6); l = np.clip(DETAIL * (1 + amt * v), 0.3, 1.0)
    l = np.clip(l * DETAIL / l.mean(), 0, 1); return np.repeat(srgb(l)[..., None], 3, 2)


def scan(pid, n=N):
    f = W.scan(pid); c = W.lum(W.load(f['c'], n)); nm = W.load(f['n'], n); o = W.load(f['o'], n)
    c = c / np.maximum(blur(c, n / 6), .03); return c, nm, o


def z(v): return (v - v.mean()) / (v.std() + 1e-6)


def scratches(n, count, seed, L=(20, 120), ang=None, spread=3.2):
    R = rng(seed); im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = R.random(2) * n; a = (R.random() * 6.3) if ang is None else ang + R.normal(0, spread); l = R.uniform(*L); v = int(R.uniform(80, 255))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([x + ox, y + oy, x + ox + math.cos(a) * l, y + oy + math.sin(a) * l], fill=v, width=1)
    return blur(arr(im), .6)


def bump(h, k):
    """Slope of a height field scaled to an RMS tilt of k (0.05 is about three degrees)."""
    return even(slope(h, 1.0), k)


def even(xy, k): return xy * (k / (np.sqrt((xy ** 2).mean()) + 1e-9))


def out(name, col, xy, rough, metal=0.0, ao=None, amt=.1, size=N, pom=None):
    if ao is None: ao = np.ones_like(col)
    save(name + '_c', neutral(col, amt), 80, size)
    if pom is None: save(name + '_n', normals(xy), 90, size)
    else: pack(name, normals(xy), pom, size, 90)
    save(name + '_o', np.clip(np.dstack([ao, np.broadcast_to(rough, col.shape), np.broadcast_to(metal, col.shape)]), 0, 1), 82, 256)


# These lie under many unrelated objects, so they stay restrained: grain and uneven sheen, no blotches.

def dmatte():
    """Chalky render, stone and unglazed surfaces."""
    c, nm, o = scan('grey_plaster'); f = fbm(N, 12, 5, 3); fine = fbm(N, 96, 2, 4)
    out('dmatte', z(c) + .4 * z(f) + .4 * z(fine), even(tilt(nm), .05) + bump(fine + f, .035), .85 + .05 * z(o[..., 1]) + .04 * z(f), ao=.7 + .3 * o[..., 0], amt=.06)


def dpaint():
    """Brushed paint over timber and metal: faint stroke marks, orange peel, scuffs."""
    c, nm, o = scan('painted_plaster_wall')
    stroke = fbm(N, (4, 128), 2, 5); peel = fbm(N, 96, 2, 6); scuff = sstep(.6, .9, fbm(N, 8, 5, 7)); sc = scratches(N, 40, 8)
    chip = sstep(.8, .84, fbm(N, 32, 4, 9)) * sstep(.45, .65, fbm(N, 5, 3, 10))
    xy = even(tilt(nm), .02) + bump(stroke, .015) + bump(peel, .025) + slope(blur(-chip - sc * .5, .8), .5)
    out('dpaint', z(c) * .5 + z(stroke) * .3 + z(peel) * .3 - scuff * .8 - chip * 2 - sc * 1.5, xy, .52 + .03 * z(stroke) + .12 * scuff + .15 * chip + .1 * sc, ao=1 - .15 * chip, amt=.045)


def dgloss():
    """Enamel and moulded plastic: smudges and fine scratches in the sheen, a trace of waviness."""
    smudge = sstep(.45, .85, fbm(N, 6, 6, 11)); wave = fbm(N, 4, 2, 12); peel = fbm(N, 48, 2, 35); sc = scratches(N, 60, 13, (10, 70))
    out('dgloss', -z(smudge) + sc * 1.5, bump(wave, .008) + bump(peel, .012) + slope(-sc, .06), .24 + .08 * smudge + .12 * sc, amt=.02, size=256)


def dsack():
    """Crumpled plastic sheeting."""
    a = 1 - np.abs(fbm(N, (4, 7), 5, 14) * 2 - 1); b = 1 - np.abs(fbm(N, (11, 6), 4, 15) * 2 - 1); c = fbm(N, 16, 3, 16); big = fbm(N, 3, 3, 34)
    h = blur(a ** 6 + .6 * b ** 6 + .3 * c + 1.5 * big, 1.5)
    out('dsack', z(h), bump(h, .16), .34 + .05 * z(c) + .06 * (1 - a), ao=.85 + .15 * level(h), amt=.07)


def dmetal():
    """Brushed sheet metal: fine horizontal brushing, fingerprints and hairline scratches."""
    br = fbm(N, (192, 4), 2, 17); br2 = fbm(N, (96, 10), 2, 18); smudge = sstep(.5, .9, fbm(N, 8, 5, 19)); sc = scratches(N, 30, 20, (30, 140))
    out('dmetal', z(br) * .7 + z(br2) * .5 - smudge * .6, bump(br * .6 + br2 * .4, .025) + slope(-sc, .08), .38 + .025 * z(br) + .07 * smudge + .06 * sc, 1.0 - .08 * smudge, amt=.035)


def diron():
    """Cast and weathered iron: pitting, scale and small patches of oxide."""
    c, nm, o = scan('rusty_metal_02'); c = c - blur(c, N / 24); f = fbm(N, 24, 4, 21); pit = fbm(N, 128, 2, 36); ox = sstep(.62, .9, fbm(N, 20, 5, 22))
    out('diron', z(c) * .7 + z(f) * .3 + z(pit) * .5 - ox * .5, even(tilt(nm), .04) + bump(pit + f * .5, .04), .58 + .1 * ox + .03 * z(f), .75 - .3 * ox, ao=.7 + .3 * o[..., 0], amt=.06)


def dgrain():
    """Straight-grained timber for joinery and furniture."""
    c, nm, o = scan('oak_veneer_01'); f = fbm(N, (4, 16), 4, 23); worn = sstep(.55, .85, fbm(N, 4, 4, 24))
    out('dgrain', z(c) + .4 * z(f), even(tilt(nm), .04), .55 + .06 * z(c) - .1 * worn, ao=.7 + .3 * o[..., 0], amt=.14)


def dcard():
    """Corrugated cardboard."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    rib = np.sin(x * math.tau * 48) * .5 + .5; fib = fbm(N, 96, 2, 25); blot = fbm(N, 4, 5, 26); crease = sstep(.97, 1, 1 - np.abs(fbm(N, 3, 3, 27) * 2 - 1))
    out('dcard', z(blot) + .5 * z(fib) + .3 * z(rib) - crease, bump(rib, .03) + bump(fib, .04) + bump(blot, .03) + slope(-crease, .5), .88 + .05 * z(fib), amt=.08, size=256)


def dsheet():
    """Riveted and seamed sheet metal for ducts, cabinets and vehicle bodies."""
    j, var, fx, fy = W.joints(N, 2, 2, 0, .006, 28)
    br = fbm(N, (128, 4), 2, 29); smudge = sstep(.5, .85, fbm(N, 6, 5, 30)); dent = fbm(N, 5, 3, 31)
    # rivets along each seam
    rx = (np.minimum(fx, 1 - fx) - .05); ry = ((fy * 12) % 1 - .5) / 12
    rivet = np.clip(1 - np.hypot(rx, ry) / .012, 0, 1) ** .5
    h = np.clip(.8 + dent * .1 - j * .8 + rivet * .12, 0, 1)
    xy = slope(blur(rivet * .3 - j, 1), 2.5) + bump(dent, .015) + bump(br, .015)
    out('dsheet', z(br) * .4 + z(var) * .4 - j * 3 - smudge * .6, xy, .42 + .03 * z(br) + .08 * smudge + .25 * j, 1 - .1 * smudge - .4 * j, ao=1 - .5 * j, amt=.07, pom=h)


def dcanvas():
    """Heavy woven cloth."""
    wv = W.weave(N, 64); f = fbm(N, 6, 5, 32); fold = fbm(N, (3, 8), 4, 33)
    out('dcanvas', z(f) + .5 * z(wv), bump(wv, .1) + bump(fold, .08), .86 + .08 * wv + .03 * z(f), amt=.07, size=256)


ALL = [dmatte, dpaint, dgloss, dsack, dmetal, diron, dgrain, dcard, dsheet, dcanvas]
if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
    manifest()
