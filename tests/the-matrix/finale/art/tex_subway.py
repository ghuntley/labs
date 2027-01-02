"""Surfaces, decals and signage for Wells Street station, built from scanned CC0 sources.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_subway.py [names...]"""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scanlib import *

O = 'subway'
S = Src(O)
F = lambda kind: (lambda px: webfont(O, kind, px))
TEAL, RED, PALE, DARK = '#3a98a4', '#8a2c24', '#b8bcb0', '#1a1a18'


def tags():
    return cells(S('acg:GraffitiSet001', 2048), 4, 4)


def leakmask(sid, w, h):
    m = S('acg:' + sid, w, h); return m.a, m


def worn(a, seed, amt=.5, w=None):
    """Break up paint with the grain of a scanned surface."""
    h, w = a.shape; g = tiled(level(lum(S('acg:Concrete036', 512).c), 2, 98, flat=.1), w, h, seed * 97, seed * 31)
    return a * np.clip(1 - amt * sstep(.55, .15, g), 0, 1)


# ------------------------------------------------------------------ walls
class WallSheet:
    """A stretch of painted wall composed from scans: colour, relief and roughness together."""
    def __init__(self, w, h, sid='acg:PaintedPlaster011', px=900, mean=.5, tint='#b4b49c', sat=.6, con=1.0, off=(0, 0)):
        self.w, self.h = w, h; m = S(sid, px)
        T = lambda a: tiled(a, w, h, *off)
        self.c = T(grade(m.c, sat * .6, mean, tint, con)).copy()
        self.xy = T(tilt(m.n, 1.3)).copy(); self.z = T(level(m.h, 1, 99, flat=.1)) * .25 + .7
        self.r = T(rerange(m.r, .62, .85)).copy(); self.ao = T(m.ao).copy()
        self.y, self.x = np.mgrid[0:h, 0:w].astype(np.float32) / np.array([h, w], np.float32)[:, None, None]
        self.detail = level(lum(S('acg:PaintedPlaster014', 700).c), 2, 98, flat=.08)

    def bare(self, mask, sid='concrete_wall_003', px=800, mean=.4, tint='#b0a08c', sat=.5, con=1.3, off=(0, 0), depth=.4, lip=.5):
        """Where the painted skim has come away."""
        m = S(sid, px); T = lambda a: tiled(a, self.w, self.h, *off)
        c = T(grade(m.c, sat, mean, tint, con))
        b = ndimage.gaussian_filter(mask, 3)
        inner = np.clip(mask - ndimage.shift(ndimage.gaussian_filter(mask, 5), (7, 4), order=1, mode='nearest'), 0, 1)
        rim = np.clip(ndimage.gaussian_filter(mask, 2.5) - mask, 0, 1) * 2
        self.c = mix(self.c, c * (1 - .55 * inner)[..., None], mask)
        self.c = self.c * (1 + .18 * lip * rim)[..., None]
        self.xy = mix(self.xy, T(tilt(m.n, 1.5)), mask)
        self.z = self.z - depth * b + mask * (T(level(m.h, 2, 98, flat=.05)) - .5) * .3
        self.xy = self.xy + slope(ndimage.gaussian_filter(-mask * depth, 1.5), 9)
        self.r = self.r * (1 - mask) + .92 * mask; self.ao = self.ao * (1 - .5 * inner)

    def stain(self, sid, x, y, w, h, col='#3a2a1a', k=.8, flip=False, wet=.15, own=0.0):
        """Lay a scanned leak or stain, its top-left at (x, y) in 0..1."""
        W, H = int(w * self.w), int(h * self.h)
        if sid == 'Leaking006':
            # a narrow seep: a slice of a wider scanned leak, drawn out downward
            W = int(W * 1.6); x -= w * .3; a = runs(S, W, H, 'acg:Leaking004', int(x * 3000), 1.3) * edgefade(W, H, .1, 't'); c = hexc(col) * np.ones((H, W, 3), np.float32); k *= .8
        else:
            m = S('acg:' + sid, W, H); a = m.a * edgefade(W, H, .1, 'lrb' if y <= 0 else 'lrtb'); c = mix(hexc(col) * np.ones((H, W, 3), np.float32), m.c, own)
        if flip: a, c = a[:, ::-1], c[:, ::-1]
        self.lay(c, a * k, x * self.w, y * self.h, wet)

    def lay(self, c, a, x0, y0, wet=0.0, wrap=True):
        H, W = a.shape; x0, y0 = int(x0), int(y0)
        ys = np.arange(y0, y0 + H); xs = np.arange(x0, x0 + W); ky = (ys >= 0) & (ys < self.h)
        kx = np.ones(W, bool) if wrap else (xs >= 0) & (xs < self.w)
        Y, X = np.ix_(ys[ky], xs[kx] % self.w); A = a[ky][:, kx]; C = np.broadcast_to(c, (H, W, 3))[ky][:, kx]
        self.c[Y, X] = self.c[Y, X] * (1 - A[..., None]) + C * A[..., None]; self.r[Y, X] = self.r[Y, X] - wet * A

    def tag(self, p, x, y, w, col, k=.85, rot=0, flip=False, seed=0):
        W = int(w * self.w); H = int(W * p.a.shape[0] / p.a.shape[1])
        a = fit(p.a, W, H); c = fit(ink(p, col), W, H)
        if flip: a, c = a[:, ::-1], c[:, ::-1]
        if rot: a = ndimage.rotate(a, rot, order=1); c = ndimage.rotate(c, rot, axes=(1, 0), order=1, mode='nearest')
        a = worn(np.clip(a, 0, 1), seed, .6) * k
        self.lay(c, a, x * self.w - a.shape[1] / 2, y * self.h - a.shape[0] / 2, .1)

    def age(self, top=.35, foot=.5, seed=0):
        """Soot under the girder and damp along the floor, from scanned leaks."""
        a, _ = leakmask('Leaking001', self.w // 2, int(self.h * .45)); a = np.hstack([a, a[:, ::-1]])
        a = fit(a, self.w, a.shape[0]); self.lay(hexc('#1c1812'), a * top, 0, 0)
        b, _ = leakmask('Leaking008', self.w // 2, int(self.h * .4)); b = fit(np.hstack([b, b[:, ::-1]]), self.w, b.shape[0])
        self.lay(hexc('#1a160e'), np.clip(b * 1.6, 0, 1) * foot, 0, self.h - b.shape[0], .1)
        g = sstep(.75, 1, self.y) * .25 + sstep(.25, 0, self.y) * .2
        self.c = self.c * (1 - g)[..., None]

    def maps(self):
        return np.clip(self.c, 0, 1), self.xy, np.clip(self.z, 0, 1), np.clip(self.r, .3, 1), np.clip(self.ao, 0, 1)


def wall():
    """The long walls: 8 m by 4 m, repeating along their length only."""
    W = WallSheet(2048, 1024, 'acg:PaintedPlaster011', 1024, .5, '#b0b49c', .55, 1.15)
    # a second scan breaks the repeat
    m2 = S('acg:PaintedPlaster009', 1024); sel = sstep(.4, .6, fbm(1024, (2, 4), 4, 5, m=2048))
    W.c = mix(W.c, tiled(grade(m2.c, .55, .5, '#b0b49c', 1.1), 2048, 1024, 300), sel * .8)
    W.xy = mix(W.xy, tiled(tilt(m2.n, 1.3), 2048, 1024, 300), sel * .8)
    W.bare(blob(2048, 1024, [(.08, 1.1), (.1, .72), (.16, .66), (.22, .7), (.27, .62), (.31, .75), (.33, 1.1)], 90, W.detail, 3), mean=.36)
    W.bare(blob(2048, 1024, [(.6, 1.1), (.62, .86), (.7, .8), (.76, .84), (.8, 1.1)], 80, W.detail, 4), mean=.38, off=(200, 100))
    W.stain('Leaking006', .12, .55, .1, .5, '#4a3220', .8); W.stain('Leaking006', .2, .6, .08, .45, '#40301f', .7, True)
    W.stain('Leaking006', .45, .05, .09, .6, '#4a3020', .6); W.stain('Leaking004', .7, .02, .3, .5, '#2a241a', .5)
    W.stain('Leaking006', .84, .05, .1, .7, '#4a3220', .5, True)
    W.age(.5, .8)
    c, xy, h, r, ao = W.maps()
    S.write('swall', c, xy, h, r, 0, ao, 'plaster', .008, 8.0, q=70, nsize=1024, budget=170, osize=768, weather=.5, imperfect=.5)


def hero():
    """The sleeper's corner, painted for that place alone. Left half: the side wall (8 m). Right half: the end wall (4.8 m) over the back of the arch."""
    T = tags()
    # side wall, 8 m x 4 m; the corner is at its right end
    A = WallSheet(1536, 768, 'acg:PaintedPlaster012', 700, .5, '#a8b8a4', .5, 1.2, (100, 50))
    m2 = S('acg:PaintedPlaster011', 700); sel = sstep(.35, .65, fbm(768, (2, 4), 4, 15, m=1536))
    A.c = mix(A.c, tiled(grade(m2.c, .5, .5, '#a8b8a4', 1.2), 1536, 768), sel * .7)
    edge = [(-.1, 1.1), (-.1, .6), (.2, .62), (.38, .6), (.5, .64), (.58, .68), (.64, .66), (.69, .6), (.73, .62), (.77, .55), (.8, .5), (.83, .56), (.82, .7), (.86, .8), (.92, .78), (.95, .6), (.97, .4), (1.1, .35), (1.1, 1.1)]
    A.bare(blob(1536, 768, edge, 60, A.detail, 21), 'concrete_wall_003', 700, .33, '#a89c8c', .6, 1.3, depth=.5, lip=1)
    for i, x in enumerate((.45, .52, .58, .64, .7, .76)):
        A.stain('Leaking006', x, .6 - max(0, x - .66) * .7, .09, .5, '#4a2e1a', .85, i % 2 == 1)
    A.stain('Leaking004', .3, .55, .4, .4, '#4a2a14', .55)
    A.stain('Leaking003', .55, 0, .45, .5, '#2a241a', .45)
    A.tag(T[12], .84, .55, .1, TEAL, .8, 4, seed=1); A.tag(T[13], .7, .5, .1, TEAL, .7, -6, seed=2); A.tag(T[9], .9, .62, .06, DARK, .6, seed=3)
    A.tag(T[6], .6, .55, .08, TEAL, .6, seed=4); A.tag(T[4], .93, .3, .06, RED, .6, seed=5); A.tag(T[3], .3, .4, .1, DARK, .5, seed=6)
    A.age(.45, .8)
    # end wall, 4.8 m x 4 m. The arch spans x .2-.72, the slot .78-.84
    B = WallSheet(1024, 854, 'acg:PaintedPlaster011', 760, .48, '#b0b49a', .55, 1.2, (300, 200))
    B.bare(blob(1024, 854, [(-.1, -.1), (.2, -.1), (.24, .2), (.17, .35), (.22, .55), (.12, .7), (.18, 1.1), (-.1, 1.1)], 70, B.detail, 31), 'concrete_wall_003', 700, .3, '#a89880', .8, 1.3, depth=.5, lip=1)
    B.bare(blob(1024, 854, [(.7, -.1), (.86, -.1), (.84, .12), (.76, .2)], 50, B.detail, 32), mean=.32)
    B.stain('Leaking006', .02, .1, .16, .8, '#3a2818', .8); B.stain('Leaking006', .7, .15, .1, .6, '#40301f', .6, True)
    B.stain('Leaking001', 0, 0, 1, .45, '#1c1812', .5)
    for i, (t, x, y, w, col) in enumerate(((2, .1, .42, .16, TEAL), (7, .1, .55, .14, RED), (13, .08, .3, .12, DARK), (5, .92, .55, .15, TEAL), (10, .91, .63, .1, TEAL), (14, .9, .4, .1, DARK), (0, .75, .5, .07, TEAL), (11, .5, .1, .2, RED))):
        B.tag(T[t], x, y, w, col, .85, (i * 7) % 11 - 5, seed=10 + i)
    B.age(.4, .8)
    # back of the arch, 2.5 m x 3.3 m
    C = WallSheet(512, 682, 'acg:PaintedPlaster009', 700, .46, '#b4b098', .6, 1.2, (50, 400))
    C.bare(blob(512, 682, [(-.1, .1), (.3, .05), (.4, .3), (.25, .5), (-.1, .6)], 50, C.detail, 41), mean=.3)
    C.stain('Leaking006', .5, 0, .3, .8, '#40301f', .7); C.stain('Leaking004', 0, 0, 1, .5, '#1c1812', .5)
    for i, (t, x, y, w, col) in enumerate(((10, .55, .42, .5, RED), (13, .4, .36, .4, TEAL), (9, .3, .5, .3, DARK), (12, .7, .52, .25, TEAL), (4, .62, .3, .25, RED))):
        C.tag(T[t], x, y, w, col, .75, (i * 5) % 9 - 4, seed=20 + i)
    C.age(.3, .8)
    # the same wall carried round inside the arch
    D = WallSheet(512, 682, 'acg:PaintedPlaster011', 700, .44, '#b0b098', .6, 1.2, (400, 100))
    D.stain('Leaking006', .3, .05, .3, .8, '#40301f', .7)
    for i, (t, x, y, w, col) in enumerate(((9, .3, .7, .3, TEAL), (14, .7, .75, .25, DARK))): D.tag(T[t], x, y, w, col, .6, seed=30 + i)
    D.age(.4, .8)
    At = Atlas(O, 'shero', 2048, 2048, pad=8, fill=(90, 90, 80))
    for n, W, w, h in (('sh_side', A, 2032, 1016), ('sh_end', B, 1190, 992), ('sh_back', C, 405, 992), ('sh_in', D, 405, 992)):
        c, xy, z_, r, ao = W.maps()
        At.add(n, fit(c, w, h), n=normals(fit(xy, w, h)), o=fit(orm(ao, r), w, h))
    c, more = At.done()
    save('shero_c', c, 74); save('shero_n', more['n'], 70, 1024); save('shero_o', more['o'], 78, 512)
    declare(O, 'shero', 'plaster', 0, None, S.take(), atlas=True, weather=.4, imperfect=.4, wear=.3)


def skim(n=1024):
    """Plainer painted panels, as beside the crater."""
    m = S('acg:PaintedPlaster012', n); m2 = S('plaster_grey_04', n)
    c = grade(flatten(m.c, .5), .45, .52, '#b4b49a', 1.0)
    c = c * (.9 + .2 * level(lum(m2.c), 2, 98))[..., None]
    j = np.zeros((n, n))
    H = level(m.h, 2, 98, flat=.05); hh = np.clip(.65 + .35 * H - j * .6, 0, 1)
    xy = tilt(m.n, 1.4) + tilt(m2.n, .8) + slope(blur(j, 1.2) * -1, 2)
    S.write('sskim', c, xy, hh, rerange(m.r, .6, .8), 0, m.ao * (1 - .5 * j), 'plaster', .005, 3.0, q=68, nsize=768, budget=110, osize=384, shadow=.5, weather=.5)


def conc(n=1024):
    """Cast concrete of the piers and girders, streaked by years of water."""
    m = S('concrete_wall_006', n); m2 = S('acg:Concrete028', n)
    c = grade(flatten(m.c, .4), .45, .47, '#aaa894', 1.25)
    c = c * (.85 + .3 * level(lum(m2.c), 2, 98))[..., None]
    H = level(height_from(m.n), 1.5, 98, flat=.05)
    xy = tilt(m.n, 1.1) + tilt(m2.n, .6)
    S.write('spier', c, xy, H, np.clip(rerange(m2.r, .8, .95) + (H - .5) * .06, 0, 1), 0, .5 + .5 * m.ao, 'concrete', .006, 2.6, q=70, nsize=768, budget=120, osize=384, shadow=.5, weather=.4, imperfect=.2, wear=.15)


def floor(n=1024):
    """Worn screed, polished along the walking line."""
    m = S('damaged_concrete_floor', n); m2 = S('hangar_concrete_floor', n)
    c = grade(flatten(m.c, .6), .4, .38, '#aaa894', .9)
    c = c * (.85 + .3 * level(lum(m2.c), 2, 98))[..., None]
    g = S('acg:ChewingGum001', n, rep=2); gum = g.a * .35
    c = mix(c, c * .5, gum)
    j, var, fx, fy = joints(n, 1, 1, 0, .0012, 7)
    c = c * (1 - .25 * j)[..., None]
    H = level(height_from(m.n), 2, 98, flat=.03); hh = np.clip(.7 + .3 * H - j * .7, 0, 1)
    xy = tilt(m.n, 1.2) + tilt(m2.n, .8) + slope(blur(j, 1) * -1, 1.5)
    wear = level(blur(lum(m2.c), 20), 5, 95)
    r = np.clip(.42 + .35 * wear + (rerange(m.r, 0, 1) - .5) * .2 + j, .3, 1)
    S.write('sfloor', c, xy, hh, r, 0, (1 - .5 * j) * m2.ao, 'concrete', .005, 4.0, q=70, nsize=768, budget=100, osize=512, shadow=.5, weather=.6)


def tile(n=1024):
    """Square glazed tile, crazed and grimy."""
    m = S('acg:Tiles133C', n)
    c = grade(m.c, .5, .6, '#c8c8a8', 1.15)
    d = S('acg:SurfaceImperfections003', n); dirt = np.clip(d.a * 2.5, 0, 1)
    g = level(lum(S('acg:Concrete036', n).c), 2, 98)
    c = mix(c, c * hexc('#8a8068') * 1.1, np.clip(dirt * .5 + sstep(.5, 1, 1 - g) * .35, 0, 1))
    H = level(m.h, 1, 99)
    r = np.clip(rerange(m.r, .14, .85) + dirt * .3, 0, 1)
    S.write('stile', c, tilt(m.n, 1.2), H, r, 0, .6 + .4 * H, 'tile', .006, 2.4, q=72, nsize=768, budget=110, osize=512, shadow=.4, weather=.6)


def steel(n=512):
    """Fluted stainless cladding of the train, brushed along its length."""
    m = S('acg:CorrugatedSteel005', n); b = S('acg:Metal009', n)
    rot = lambda a: np.ascontiguousarray(np.rot90(a))
    H = level(rot(m.h), 1, 99); c = grade(rot(m.c), .3, .62, None, .8)
    c = c * (.9 + .2 * level(lum(b.c), 2, 98))[..., None]
    sm = S('acg:Smear004', n); g = level(lum(sm.c), 5, 99)
    c = mix(c, c * .6, g * .4)
    xy = slope(blur(H, 1.2), 5) + tilt(b.n, .6)
    r = np.clip(.22 + .2 * rerange(rot(m.r), 0, 1) + .25 * g, 0, 1)
    S.write('sflute', c, xy, H, r, 1 - .3 * g, .6 + .4 * H, 'metal', .012, 1.0, q=75, nsize=512, budget=60, osize=256, mid=.7, weather=.4)


def wool(n=1024):
    """One whole army blanket: coarse wool, two faded bands at each end, ground-in dirt."""
    m = S('acg:Fabric031', n, rep=4); m2 = S('poly_wool_herringbone', n, rep=2)
    c = grade(m.c, .15, .4, '#a09c90', 1.5) * (.85 + .3 * level(lum(m2.c), 2, 98))[..., None]
    y, x = np.mgrid[0:n, 0:n] / n; e = np.minimum(y, 1 - y)
    band = ((np.abs(e - .1) < .008) | (np.abs(e - .13) < .008)).astype(np.float32)
    c = mix(c, c * .7, blur(band, 1.5) * .7)
    d = S('acg:Concrete036', n); g = level(lum(d.c), 2, 98)
    c = c * (.85 + .25 * blur(g, 6))[..., None]
    hem = 1 - sstep(.005, .015, np.minimum.reduce([x, y, 1 - x, 1 - y]))
    c = c * (1 - .35 * hem)[..., None]
    # creases too fine for the cloth mesh
    R = rng(7); cr = np.zeros((n, n), np.float32); im = Image.new('L', (n, n)); dr = ImageDraw.Draw(im)
    for _ in range(46):
        px, py, a, L = R.uniform(0, n), R.uniform(0, n), R.uniform(0, 3.14), R.uniform(80, 300)
        pts = [(px, py)]
        for _ in range(6): a += R.uniform(-.3, .3); px += math.cos(a) * L / 6; py += math.sin(a) * L / 6; pts.append((px, py))
        dr.line(pts, fill=int(R.uniform(80, 255)), width=int(R.uniform(4, 10)))
    cr = ndimage.gaussian_filter(arr(im), 14)
    xy = tilt(m.n, 1.5) + tilt(m2.n, 1.0) + slope(cr, 40)
    c = c * (1 - .12 * np.clip(cr - ndimage.shift(cr, 12), 0, 1))[..., None]
    S.write('swool', c, xy, cr, .95, 0, m.ao, 'fabric', 0, 1.6, q=72, nsize=768, osize=256, wear=0, weather=.3)


# ------------------------------------------------------------------ prop surfaces
def props():
    """Scanned surfaces for the things the camera comes close to, in one sheet."""
    A = Atlas(O, 'sprop', 2048, 2048, pad=8, fill=(60, 60, 60))

    def add(name, c, xy=None, r=.7, m=0.0, ao=1.0):
        sh = c.shape[:2]
        if xy is None: xy = np.zeros(sh + (2,), np.float32)
        A.add('sp_' + name, np.clip(c, 0, 1), n=normals(xy), o=orm(ao, np.broadcast_to(np.asarray(r, np.float32), sh), m))

    # pleated vinyl of a car bench
    w, h = 640, 400; L = S('fabric_leather_02', 400); T = lambda a: tiled(a, w, h)
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    L2 = S('acg:Leather033C', 400); T2 = lambda a: tiled(a, w, h, 90, 40)
    wr = level(lum(T2(L2.c)), 2, 98)
    pl = (x * 14 + .08 * (blur(wr, 8) - .5)) % 1; inner = sstep(.42, .40, np.abs(x - .5)) * sstep(.36, .33, np.abs(y - .52))
    puff = mix(np.full((h, w, 1), .85, np.float32), (np.sin(pl * np.pi) ** .35)[..., None], inner)[..., 0]
    tear = blob(w, h, [(.30, .28), (.33, .26), (.345, .4), (.325, .62), (.305, .5)], 22, level(lum(T(L.c)), 2, 98), 3)
    scuff = level(lum(tiled(S('acg:Concrete036', 500).c, w, h)), 2, 98)
    c = paint(T(L.c), '#3c2e28', 1.4) * (.8 + .2 * puff)[..., None] * (.75 + .45 * scuff)[..., None] * (.8 + .4 * wr)[..., None]
    c = mix(c, hexc('#6a5c44') * (.5 + .6 * scuff)[..., None], tear)
    add('seat', c, T(tilt(L.n, 1.5)) + T2(tilt(L2.n, 1.5)) + slope(blur(puff - tear * .5, 3), 2.2), np.where(tear > .5, .95, .5 + .3 * scuff), 0, .8 + .2 * puff)
    # scuffed hide of a holdall
    L = S('brown_leather', 400); L2 = S('acg:Leather033C', 400); w = h = 400; y, x = np.mgrid[0:h, 0:w] / h
    c = paint(L.c, '#4a2e24', 1.6) * (.7 + .6 * level(lum(L2.c), 2, 98))[..., None]
    st = ((np.abs(x - .28) < .03) | (np.abs(x - .72) < .03) | (np.abs(y - .5) < .006)).astype(np.float32)
    add('hide', c * (1 - .45 * st)[..., None], tilt(L.n, 1.8) + slope(blur(st, 2), 6), rerange(L.r, .35, .7))
    # flattened cartons
    K = S('acg:Cardboard004', 512); K2 = S('acg:Cardboard002', 512)
    for i, k in enumerate((K, K2)):
        w, h = 480, 400; c = grade(k.c[:h, :w], .55, .33, None, 1.4); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
        fold = np.exp(-((x - .5) / .008) ** 2) + np.exp(-((y - .3) / .008) ** 2)
        im = img(c); d = ImageDraw.Draw(im)
        if i == 0: text(d, (50, 200, 210, 240), 'THIS WAY UP', 'bold', (60, 50, 40)); d.rectangle([290, 180, 410, 290], outline=(60, 50, 40), width=4); text(d, (300, 220, 400, 250), 'FRAGILE', 'bold', (70, 50, 40))
        else: d.rectangle([228, 0, 252, h], fill=(110, 92, 66)); text(d, (40, 200, 200, 260), '48 x 330ml', 'bold', (60, 50, 40))
        c = mix(c, arr(im), .55); g = level(lum(S('acg:Concrete036', 512).c), 2, 98)[:h, :w]
        lk = S('acg:Leaking004', w, h).a
        c = c * (.75 + .35 * blur(g, 4))[..., None] * (1 - .35 * np.clip(fold, 0, 1))[..., None] * (1 - .4 * lk)[..., None]
        add(f'card{i}', c, tilt(k.n, 1.5)[:h, :w] + slope(blur(-fold, 2), 5), .9)
    # painted steel doors: worn paint, chipped toward the edges
    D = S('acg:PaintedMetal012', 768); D2 = S('acg:Metal024', 768); D3 = S('acg:PaintedMetal006', 768)
    for i, col in enumerate(('#4e2420', '#36423e')):
        w, h = 384, 768; sl = (slice(0, h), slice(i * 384, i * 384 + w)); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
        src = D.c[sl]; e = np.minimum.reduce([x, 1 - x, y * 2, (1 - y) * 2]); kick = sstep(.9, .905, y)
        chip = sstep(.1, .25, D3.c[sl][..., 0] - D3.c[sl][..., 1]) * np.clip(sstep(.12, 0, e) + sstep(.7, 1, y) * .8, 0, 1)
        c = paint(src, col, .8); lk = S('acg:Leaking003', w, h).a
        c = c * (1 - .35 * lk)[..., None]
        c = mix(c, paint(D3.c[sl], '#3a261a', 1.2), chip * .8)
        c = mix(c, grade(D2.c[sl], .4, .32), kick * .85)
        c = c * (1 - .35 * sstep(.7, 1, y))[..., None]
        add(f'door{i}', c, tilt(D.n, 1.0)[sl] + slope(blur(kick - chip * .3, 1.5), 4), .45 + .3 * chip - .1 * kick, kick * .7)
    # dark enamel of the booth, scuffed
    E = S('acg:PaintedMetal012', 512); E2 = S('acg:PaintedMetal006', 512); chip = sstep(.15, .3, E2.c[..., 0] - E2.c[..., 1]) * .5
    c = mix(paint(E.c, '#3a3e38', .7), paint(E2.c, '#2e241c', 1.2), chip)
    q_ = (slice(0, 384), slice(0, 384))
    add('enamel', c[q_], tilt(E.n, 1.0)[q_], (rerange(E.r, .35, .55) + chip * .4)[q_], .1)
    # brushed steel of the payphone
    M = S('acg:Metal009', 512); sm = level(lum(S('acg:Smear001', 512).c), 5, 99.5)
    add('steel', (grade(M.c, .2, .6, None, 1.5) * (1 - .2 * sm)[..., None])[q_], tilt(M.n, 1.0)[q_], (.25 + .3 * sm + .1 * rerange(M.r, 0, 1))[q_], 1.0)
    # broken plaster inside the crater
    P = S('rough_plaster_broken', 384); add('core', grade(P.c, .3, .5, '#b0ac98', 1.3), tilt(P.n, 1.8), .95, 0, P.ao)
    # old timber, rust and a roller shutter
    Wd = S('old_wood_floor', 384); add('wood', grade(Wd.c, .7, .2, None, 1.2), tilt(Wd.n, 1.3), rerange(Wd.r, .45, .8), 0, Wd.ao)
    Ru = S('rusty_metal_02', 256); add('rust', grade(Ru.c, .5, .22, None, 1.0), tilt(Ru.n, 1.3), .7, .4)
    Sh = S('painted_metal_shutter', 384); add('shutter', grade(Sh.c, .3, .32, None, 1.3), tilt(Sh.n, 1.5), rerange(Sh.r, .4, .7), .5, Sh.ao)
    # vending machine: a dark front with a column of buttons, and the badge on its flank
    g = level(lum(S('acg:Concrete036', 800).c), 2, 98); T_ = tags(); Pm = tiled(paint(D.c, '#2a2624', .8), 400, 760)
    w, h = 400, 760; im = img(Pm); d = ImageDraw.Draw(im)
    d.rectangle([200, 50, 370, 520], fill=(92, 30, 26))
    d.ellipse([225, 170, 345, 290], fill=(170, 164, 150)); d.pieslice([225, 170, 345, 290], 180, 360, fill=(150, 44, 36))
    text(d, (235, 215, 335, 245), 'COLA', 'heavy', (30, 40, 80))
    for i in range(7):
        col = [(100, 40, 34), (44, 70, 96), (120, 100, 44), (50, 86, 56), (96, 56, 80), (80, 80, 80), (110, 70, 40)][i]
        d.rounded_rectangle([50, 140 + i * 52, 160, 178 + i * 52], 4, fill=(14, 14, 14)); d.rounded_rectangle([56, 146 + i * 52, 154, 172 + i * 52], 3, fill=col)
    d.rectangle([50, 60, 160, 110], fill=(16, 22, 20)); text(d, (58, 74, 152, 96), 'OUT OF ORDER', 'mono', (190, 60, 40))
    d.rectangle([70, 620, 330, 700], fill=(6, 6, 6)); d.rectangle([90, 520, 130, 580], fill=(110, 110, 110))
    c = arr(im.filter(ImageFilter.GaussianBlur(.8))) * (.6 + .5 * g[:h, :w])[..., None]
    Ly = Layer(w, h, c); Ly.put(ink(T_[6], TEAL), T_[6].a, 160, 450, 200, k=.6, rot=8); Ly.put('#1a140e', S('acg:Leaking003', w, h).a, w / 2, h / 2, k=.5)
    add('vend', Ly.c, slope(blur(lum(c), 2), 2), .3 + .3 * g[:h, :w])
    # transit map
    w, h = 480, 360; im = Image.new('RGB', (w, h), (190, 186, 170)); d = ImageDraw.Draw(im); R = random.Random(5)
    d.rectangle([0, 0, w, 44], fill=(30, 60, 70)); text(d, (16, 10, 260, 34), 'CITY TRANSIT', 'bold', (220, 220, 210), align='l')
    for col in ((170, 40, 40), (40, 90, 160), (40, 130, 70), (200, 140, 30), (120, 60, 130)):
        cx, cy, rx, ry = R.uniform(180, 300), R.uniform(170, 230), R.uniform(80, 200), R.uniform(50, 120)
        pts = [(cx + rx * math.cos(a) * R.uniform(.8, 1.1), cy + ry * math.sin(a) * R.uniform(.8, 1.1)) for a in np.linspace(0, 6.28, 9)[:-1]]
        d.line(pts + pts[:1], fill=col, width=6, joint='curve')
        for px, py in pts: d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(240, 240, 230), outline=(30, 30, 30), width=2)
    P3 = S('acg:Paper003', 480); c = arr(im) * grade(P3.c[:h], 0, .8, None, 3)
    c = c * (.7 + .3 * level(lum(D2.c[:h, :w]), 2, 98))[..., None]; add('map', grade(c, .6, .4), tilt(P3.n, 1)[:h], .25)
    # newsprint
    w, h = 320, 400; im = Image.new('RGB', (w, h), (200, 196, 182)); d = ImageDraw.Draw(im)
    text(d, (14, 10, w - 14, 50), 'THE DAILY LEDGER', 'serifb', (30, 30, 30)); d.rectangle([14, 56, w - 14, 59], fill=(30, 30, 30))
    text(d, (14, 66, w - 14, 100), 'MARKETS HOLD STEADY', 'heavy', (40, 40, 40))
    S.used.append('fish_hoek_beach'); ph = grade(photo('fish_hoek_beach', 120, 180, 110, 60), 0, .45, None, 1.4); im.paste(img(ph), (14, 110))
    for col in range(4):
        for row in range(40):
            yy = 110 + row * 7; xx = 14 + col * 75
            if xx < 190 and yy < 225: continue
            d.rectangle([xx, yy, xx + R.randint(50, 68), yy + 2], fill=(110, 108, 100))
    add('news', arr(im) * grade(P3.c[:h, :w], .5, .62, None, 3) * (.7 + .4 * level(lum(D2.c[:h, :w]), 2, 98))[..., None], tilt(P3.n, 2)[:h, :w], .85)
    # payphone face plate
    w, h = 256, 512; c = grade(tiled(M.c, w, h), .2, .55, None, 1.5); im = img(c); d = ImageDraw.Draw(im)
    d.rectangle([24, 24, w - 24, 130], fill=(205, 205, 195)); d.rectangle([24, 24, w - 24, 58], fill=(30, 70, 120)); text(d, (32, 30, w - 32, 52), 'PUBLIC TELEPHONE', 'bold', (240, 240, 240))
    text(d, (32, 66, w - 32, 90), 'LOCAL CALLS 35c', 'bold', (30, 30, 40))
    for i in range(4): d.rectangle([36, 98 + i * 7, w - 40 - (i * 23) % 60, 100 + i * 7], fill=(90, 90, 90))
    d.rectangle([60, 170, w - 60, 370], fill=(35, 36, 38))
    for i in range(12):
        x0, y0 = 74 + (i % 3) * 38, 184 + (i // 3) * 45; text(d, (x0 + 8, y0 + 10, x0 + 26, y0 + 30), '123456789*0#'[i], 'bold', (220, 220, 220))
    text(d, (150, 140, 230, 158), 'COINS', 'bold', (30, 30, 30)); text(d, (60, 400, 196, 420), 'COIN RETURN', 'bold', (30, 30, 30))
    c = arr(im) * (1 - .3 * tiled(sm, w, h))[..., None]
    add('phone', c, tiled(tilt(M.n, 1), w, h), .35 + .2 * tiled(sm, w, h), .6)
    # number plate on the piers
    w, h = 160, 220; im = Image.new('RGB', (w, h), (70, 90, 96)); d = ImageDraw.Draw(im); text(d, (30, 30, 130, 190), '3', 'heavy', (170, 180, 175))
    add('plate', arr(im) * (.6 + .5 * level(lum(D2.c[:h, :w]), 2, 98))[..., None], tilt(D2.n, 1)[:h, :w], .5, .3)
    # warning plate
    w, h = 256, 160; im = Image.new('RGB', (w, h), (190, 160, 40)); d = ImageDraw.Draw(im); d.rectangle([0, 0, w, 60], fill=(20, 20, 20))
    text(d, (20, 12, w - 20, 50), 'DANGER', 'heavy', (220, 190, 50)); text(d, (20, 75, w - 20, 145), 'HIGH VOLTAGE\nKEEP OUT', 'bold', (20, 20, 20))
    add('danger', arr(im) * (.55 + .5 * level(lum(D2.c[:h, :w]), 2, 98))[..., None], None, .5)
    # louvre
    w = h = 192; y = (np.mgrid[0:h, 0:w][0] / h * 8) % 1; add('vent', np.dstack([.05 + .25 * y] * 3) * (.7 + .5 * level(lum(D2.c[:h, :w]), 2, 98))[..., None], slope(y, 20), .5, .6)
    # kiosk shelves: rows of packets in the half dark
    w, h = 512, 256; im = Image.new('RGB', (w, h), (22, 19, 16)); d = ImageDraw.Draw(im)
    for row in range(4):
        xx = 6
        while xx < w - 20:
            bw, bh = R.randint(12, 30), R.randint(24, 46); col = tuple(int(v * .5) for v in R.choice([(150, 60, 50), (70, 90, 120), (160, 140, 100), (90, 110, 80), (150, 150, 140)]))
            for _ in range(R.randint(2, 5)):
                if xx > w - 30: break
                d.rectangle([xx, row * 64 + 58 - bh, xx + bw, row * 64 + 58], fill=col); d.rectangle([xx + 2, row * 64 + 58 - bh * .6, xx + bw - 2, row * 64 + 58 - bh * .35], fill=tuple(min(255, int(v * 1.5)) for v in col)); xx += bw + 2
            xx += R.randint(4, 20)
        d.rectangle([0, row * 64 + 58, w, row * 64 + 64], fill=(60, 48, 36))
    y = (np.mgrid[0:h, 0:w][0] % 64) / 64
    add('shelf', arr(im.filter(ImageFilter.GaussianBlur(1.5))) * (.5 + .6 * y)[..., None], None, .7)
    c, more = A.done()
    save('sprop_c', c, 76); save('sprop_n', more['n'], 80, 1024); save('sprop_o', more['o'], 78, 1024)
    declare(O, 'sprop', 'plastic', 0, None, S.take(), atlas=True, weather=.3, imperfect=.3, wear=.2)


# ------------------------------------------------------------------ decals
def tagwall(T, seed, w, h, inks, n=7, big=None):
    R = random.Random(seed); L = Layer(w, h)
    for i in range(n):
        p = R.choice(T); gx, gy = i % 3, (i // 3) % 3; s = w * R.uniform(.2, .34)
        L.put(ink(p, R.choice(inks)), p.a, w * (.2 + gx * .3 + R.uniform(-.08, .08)), h * (.25 + gy * .25 + R.uniform(-.08, .08)), s, k=R.uniform(.55, .9), rot=R.uniform(-10, 10))
    if big:
        p = T[big[0]]; L.put(ink(p, big[1]), p.a, w * .5, h * .48, w * .62, k=.9, rot=R.uniform(-5, 5))
    L.a = worn(L.a, seed, .6)
    return L.done()


def decals():
    A = Atlas(O, 'sdec', 2048, 2048)
    T = tags()
    A.add('sd_tags0', tagwall(T, 1, 640, 420, [TEAL, TEAL, DARK, PALE], 6, (1, TEAL)))
    A.add('sd_tags1', tagwall(T, 2, 640, 420, [RED, DARK, RED, PALE], 6, (3, RED)))
    A.add('sd_tags2', tagwall(T, 3, 420, 420, [TEAL, DARK, PALE], 5))
    for i, (t, c) in enumerate(((2, TEAL), (6, PALE), (10, RED), (12, TEAL), (9, DARK), (13, TEAL))):
        L = Layer(300, 220); L.put(ink(T[t], c), T[t].a, 150, 110, 270, k=.9); L.a = worn(L.a, i, .5); A.add(f'sd_tag{i}', L.done())
    L = Layer(300, 300); L.put(ink(T[8], PALE), T[8].a, 150, 120, 280); L.put(ink(T[14], PALE), T[14].a, 140, 210, 250, k=.8); A.add('sd_scrawl', L.done())
    # leaks
    def leak(sid, w, h, col, k, own=0.0, crop=None, sides='lrb'):
        m = S('acg:' + sid, 1024 if crop else w, 0 if crop else h)
        a, c = m.a, m.c
        if crop: x0 = int(crop * 1024); a, c = fit(a[:, x0:x0 + 300], w, h), fit(c[:, x0:x0 + 300], w, h)
        return rgba(bleed(mix(hexc(col) * np.ones((h, w, 3), np.float32), c, own), a), np.clip(a * k, 0, 1) * edgefade(w, h, .15, sides) * edgefade(w, h, .03, 't'))
    A.add('sd_rust0', leak('Leaking002', 256, 512, '#4a3220', 1.1, 0, .05)); A.add('sd_rust1', leak('Leaking004', 256, 512, '#4a2a14', .9, 0, .2))
    A.add('sd_soot0', leak('Leaking001', 256, 512, '#16130e', 1.0, 0, .5)); A.add('sd_lime', leak('Leaking005', 256, 512, '#b8b4a0', .5, 0, .4))
    A.add('sd_weep', leak('Leaking003', 640, 320, '#1e1a12', .8))
    m = S('acg:Leaking008', 1000, 250); A.add('sd_foot', rgba('#1a160e', np.clip(m.a * 2.2, 0, .85) * edgefade(1000, 250, .3, 'lr')))
    # damp on the floor, shaped by a scan
    g = level(lum(S('acg:Concrete019', 768).c), 2, 98)
    for i in range(2):
        n = 320; y, x = np.mgrid[0:n, 0:n] / n - .5; f = g[i * 384:i * 384 + n, i * 300:i * 300 + n]
        mm = (1 - np.hypot(x, y) * 2.1) + (f - .5) * 1.2 - .2
        A.add(f'sd_damp{i}', rgba('#1e1a12', sstep(0, .4, mm) * .5 * edgefade(n, n)))
    # broken patches
    for i, p in enumerate(pieces(S('acg:AsphaltDamageSet002', 1024), 4)[:2]):
        c = grade(p.c, .35, .34, '#a89c88', 1.2); a = p.a
        A.add(f'sd_spall{i}', rgba(bleed(fit(c, 300, 300), fit(a, 300, 300)), fit(a, 300, 300) * .9))
    cr = pieces(S('acg:AsphaltDamageSet001', 1024), 6)
    p = cr[0]; c = grade(p.c, .3, .3, '#a8a090', 1.3); A.add('sd_crack', rgba(bleed(fit(c, 700, 180), fit(p.a, 700, 180)), fit(p.a, 700, 180) * .85))
    # cracks running out from an impact
    n = 512; im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(7)
    def br(px, py, a, L, wd):
        for _ in range(int(L / 8)):
            a += R.uniform(-.4, .4); qx, qy = px + math.cos(a) * 8, py + math.sin(a) * 8; d.line([px, py, qx, qy], fill=255, width=max(1, round(wd))); px, py = qx, qy; wd *= .96
            if R.random() < .08 and wd > 1.5: br(px, py, a + R.choice([-1, 1]) * .9, L * .35, wd * .7)
    for i in range(7): a = i / 7 * 6.283 + R.uniform(-.3, .3); br(n / 2 + math.cos(a) * 70, n / 2 + math.sin(a) * 95, a, R.uniform(60, 150), 3)
    m = ndimage.gaussian_filter(arr(im), .6); yy, xx = np.mgrid[0:n, 0:n] / n - .5
    dust = sstep(.5, .1, np.hypot(xx * 1.3, yy)) * g[:n, :n]
    A.add('sd_cracks', rgba(mix(hexc('#a8a494') * np.ones((n, n, 1)), hexc('#14120e'), np.clip(m * 1.5, 0, 1)), np.maximum(m * .75, dust * .25) * edgefade(n, n)))
    # smudged glass
    n = 320; s1 = level(lum(S('acg:Smear001', n).c), 5, 99.5); fp = S('acg:Fingerprints002', n).a
    yy, xx = np.mgrid[0:n, 0:n] / n; e = 1 - sstep(0, .18, np.minimum.reduce([xx, yy, 1 - xx, 1 - yy]))
    A.add('sd_smudge', rgba('#8a9488', .05 + .25 * s1 + .2 * fp + .35 * e * g[:n, :n]))
    # gum, bullet holes, litter and the painted warning at the edge
    gm = S('acg:ChewingGum001', 768); A.add('sd_gum', rgba('#2a2620', gm.a[:300, :300] * .7 * edgefade(300, 300)))
    n = 320; L = Layer(n, n); R = random.Random(3); yy, xx = np.mgrid[-24:24, -24:24] / 24
    for _ in range(9):
        r_ = np.hypot(xx, yy) + (g[R.randrange(400):, :][:48, R.randrange(400):][:, :48] - .5) * .8
        a = sstep(.8, .6, r_); c = mix(hexc('#8a8678') * np.ones((48, 48, 3)), hexc('#0a0a0a'), sstep(.35, .25, r_))
        L.put(c, a, R.gauss(n / 2, 55), R.gauss(n / 2, 55))
    A.add('sd_holes', L.done())
    L = Layer(320, 320); R = random.Random(8); bits = pieces(S('acg:CardboardSet001', 1024), 6)
    for i in range(26):
        p = R.choice(bits); c = grade(p.c, .5, R.uniform(.25, .45)) if i % 2 else paint(p.c, R.choice(['#8a8678', '#6e6a60', '#7a7060']), 1.5)
        L.put(c, p.a, R.gauss(160, 60), R.gauss(160, 60), R.randint(10, 34), k=.95, rot=R.uniform(0, 360))
    A.add('sd_litter', L.done())
    t = np.pad(textmask('STAND CLEAR', 'heavy', 70), 10); t = worn(t, 4, .9)
    A.add('sd_clear', rgba('#a08a40', t * .75))
    save('sdec_c', A.done(), 55, aq=35)
    S.credit('sdec')


# ------------------------------------------------------------------ signage and lit panels
def hoarding(T, seed, pic, word, w=1000, h=400):
    """A weathered advertising hoarding lit from below."""
    R = random.Random(seed); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    S.used.append(pic[0]) if pic[0] not in S.used else None
    c = grade(photo(pic[0], pic[1], w, h, 75, pic[2]), .8, .5, None, 1.1)
    im = img(c); d = ImageDraw.Draw(im)
    text(d, (w * .06, h * .12, w * .55, h * .3), word, 'heavy', (240, 236, 225), align='l')
    text(d, (w * .06, h * .34, w * .4, h * .4), R.choice(['Book your escape today', 'The new collection', 'See the world differently']), 'sans', (235, 230, 220), align='l')
    c = arr(im).copy()
    P = tiled(S('acg:Paper003', 500).c, w, h); c = c * grade(P, 0, .9, None, 3)
    # sheets torn away to the board beneath
    det = level(lum(S('acg:PaintedPlaster016', 600).c), 2, 98, flat=.1); f = tiled(blur(det, 3), w, h, seed * 100, seed * 50)
    t = np.percentile(f, 18); gone = sstep(t + .01, t - .01, f)
    board = tiled(grade(S('acg:Concrete036', 500).c, .3, .45), w, h)
    c = mix(c, board, gone * .9); c = mix(c, hexc('#c8c4b8'), np.clip(blur(gone, 2) - gone, 0, 1) * 1.5)
    L = Layer(w, h, c)
    for _ in range(9):
        p = R.choice(T); L.put(ink(p, R.choice([DARK, DARK, '#c0c8c8', '#34487a', RED])), p.a, R.uniform(0, w), R.uniform(h * .3, h * .9), R.uniform(120, 260), k=.8, rot=R.uniform(-10, 10))
    p = T[seed * 3 % 16]; L.put(ink(p, RED if seed != 2 else DARK), p.a, w * .55, h * .55, 420, k=.85)
    lk = S('acg:Leaking001', w, h); L.put('#2a241a', lk.a, w / 2, h / 2, k=.6)
    c = L.c; seams = (np.abs(((x * 6) % 1) - .5) > .497); c = c * (1 - .3 * seams)[..., None]
    l = c.mean(-1, keepdims=True); c = l + (c - l) * .7
    lamps = .7 + .3 * np.cos(x * 6.283 * 5)
    glow = (.4 + 1.0 * np.exp(-(1 - y) * 2.2) * lamps)
    return np.clip(c * glow[..., None] * 1.2, 0, 1)


def cabin(seed, w=500, h=300):
    """The lit inside of a carriage seen through its window, drawn in perspective."""
    R = random.Random(seed); im = Image.new('RGB', (w, h), (40, 70, 66)); d = ImageDraw.Draw(im)
    vx = w * (.5 + (seed % 3 - 1) * .25); vy = h * .45
    def P(x, y, z):  # x across, y up, z depth 0..1
        s = 1 / (1 + z * 1.6); return (vx + (x * w - vx) * s, vy + ((1 - y) * h - vy) * s)
    quad = lambda pts, col: d.polygon([P(*p) for p in pts], fill=col)
    quad([(-2, 1.3, 0), (3, 1.3, 0), (3, 1.3, 1), (-2, 1.3, 1)], (150, 190, 180))       # ceiling
    quad([(-2, -.6, 0), (3, -.6, 0), (3, -.6, 1), (-2, -.6, 1)], (50, 70, 66))          # floor
    quad([(-2, -.6, 1), (3, -.6, 1), (3, 1.3, 1), (-2, 1.3, 1)], (120, 165, 155))       # far wall
    for z in (.25, .75): quad([(-2, 1.29, z), (3, 1.29, z), (3, 1.29, z + .06), (-2, 1.29, z + .06)], (240, 255, 250))
    for i in range(-3, 6):
        x0 = i * .75 + .1
        a, b = P(x0, .85, 1), P(x0 + .55, .3, 1); d.rounded_rectangle([a, b], 8, fill=(14, 26, 26), outline=(70, 100, 96), width=3)
        a, b = P(x0, 1.15, 1), P(x0 + .55, .95, 1); d.rectangle([a, b], fill=R.choice([(150, 140, 110), (90, 130, 140), (150, 110, 100)]))
    quad([(-2, .25, .98), (3, .25, .98), (3, -.1, .95), (-2, -.1, .95)], (50, 100, 90)); quad([(-2, -.1, .95), (3, -.1, .95), (3, -.1, .8), (-2, -.1, .8)], (70, 125, 112))
    for x in (.2 + R.random() * .2, .9, -.4):
        for z in (.3, .7):
            a, b = P(x, 1.3, z), P(x, -.6, z); wd = 7 / (1 + z * 1.6); d.line([a, b], fill=(150, 190, 180), width=int(wd) + 1); d.line([(a[0] - wd / 3, a[1]), (b[0] - wd / 3, b[1])], fill=(235, 255, 250), width=2)
    d.line([P(-2, 1.0, .3), P(3, 1.0, .3)], fill=(170, 205, 195), width=4)
    c = arr(im.filter(ImageFilter.GaussianBlur(2.2)))
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    e = np.minimum.reduce([x, y, 1 - x, 1 - y]); sm = level(lum(tiled(S('acg:Smear004', 500).c, w, h)), 5, 99)
    return c * (.45 + .55 * sstep(0, .2, e))[..., None] * (.85 + .2 * sm)[..., None]


def signs():
    A = Atlas(O, 'ssign', 2048, 1536, fill=(20, 20, 20)); T = tags()
    A.add('ss_hoard0', hoarding(T, 1, ('fish_hoek_beach', 10, 4), 'ESCAPE'))
    A.add('ss_hoard1', hoarding(T, 2, ('venice_sunset', 5, 6), 'DREAM ON'))
    A.add('ss_hoard2', hoarding(T, 3, ('kiara_1_dawn', 0, 6), 'WIDE OPEN'))
    for i in range(2): A.add(f'ss_cabin{i}', cabin(10 + i))
    A.add('ss_cabin2', cabin(12, 500, 300)[:, 170:320].copy())
    grime = level(lum(S('acg:Concrete036', 512).c), 2, 98)
    def plate(name, w, h, bg, fg, s, kind='bold', seed=0, pad=.18, glow=False):
        im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im); text(d, (w * .07, h * pad, w * .93, h * (1 - pad)), s, kind, fg)
        c = arr(im)
        if glow: c = np.clip(c + ndimage.gaussian_filter(c, (5, 5, 0)) * .6, 0, 1)
        A.add(name, c * (.75 + .3 * tiled(grime, w, h, seed * 50))[..., None])
    plate('ss_exit', 480, 110, (6, 14, 10), (90, 255, 150), 'CITY EXIT', seed=1, glow=True)
    plate('ss_station', 480, 110, (28, 52, 44), (190, 200, 185), 'Wells Street', 'serifb', 2)
    plate('ss_dest', 400, 90, (8, 8, 8), (255, 170, 60), 'LOOP  4', 'mono', 3)
    plate('ss_tickets', 400, 90, (40, 30, 24), (170, 160, 130), 'TICKETS', 'serifb', 4)
    plate('ss_tel', 400, 90, (16, 30, 26), (150, 190, 175), 'TELEPHONE', 'bold', 5)
    # daylight at the head of the stairs: an overexposed street
    S.used.append('canary_wharf'); c = photo('canary_wharf', 240, 480, 320, 70, 12)
    c = ndimage.gaussian_filter(grade(c, .3, .75, '#d8f0e8', .8), (3, 3, 0)); A.add('ss_day', np.clip(c * 1.25, 0, 1))
    # the side of the train: lettering
    w, h = 480, 120; im = Image.new('RGB', (w, h), (0, 0, 0)); d = ImageDraw.Draw(im); text(d, (10, 15, w - 10, h - 15), 'metro', 'sans', (150, 160, 160))
    A.add('ss_rail', arr(im))
    for n, c in (('red', '#ff2010'), ('green', '#20ff60'), ('white', '#fff0d0'), ('cool', '#b8fff0'), ('warm', '#ffd8a0'), ('blue', '#40a0ff')):
        A.add('ss_' + n, hexc(c) * np.ones((24, 24, 3)))
    # advert cards above the seats
    cards = []
    for i, (hid, yaw, s) in enumerate((('fish_hoek_beach', 120, 'GET AWAY'), ('kiara_1_dawn', 120, 'GO FURTHER'), ('venice_sunset', 0, 'SUMMER SALE'))):
        im = img(photo(hid, yaw, 160, 80, 70)); d = ImageDraw.Draw(im); d.rectangle([0, 52, 160, 80], fill=(20, 30, 40)); text(d, (8, 57, 152, 75), s, 'bold', (230, 230, 220)); d.rectangle([156, 0, 160, 80], fill=(60, 70, 70)); cards.append(arr(im))
    A.add('ss_cards', np.hstack(cards) * .85)
    save('ssign_c', A.done(), 76)
    S.credit('ssign')


JOBS = {'swall': wall, 'shero': hero, 'sskim': skim, 'spier': conc, 'sfloor': floor, 'stile': tile, 'sflute': steel, 'swool': wool, 'sprop': props, 'sdec': decals, 'ssign': signs}
if __name__ == '__main__':
    want = sys.argv[1:] or list(JOBS)
    for k in want: JOBS[k]()
    manifest()
