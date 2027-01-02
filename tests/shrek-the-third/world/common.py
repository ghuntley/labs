"""Shared palette and composite parts for the kit models."""
from mk import *

OAK = 'wood_fine'; DARK = 'wood_fine:#4a2a18'; PINE = 'wood_light'; ROUGH = 'timber'; PLANK = 'planks'; WORN = 'planks_worn'
IRON = 'iron'; BLACK = 'iron:#2a2a2e'; GOLD = 'gold'; BRASS = 'brass'; STEEL = 'steel'
RED = '#9a1c28'; BLUE = '#2a4a8a'; GREEN = '#3a6a34'; PURPLE = '#6a3a8a'; CREAM = '#efe4cc'; YELLOW = '#e0b030'
STONE = 'castle_stone'; TRIM = 'stone_trim'; CLAY = 'matte:#b8603a'


def legs4(M, w, d, h, r=.03, m=OAK, inset=.05, style='turn', y=0):
    for sx in (-1, 1):
        for sz in (-1, 1): leg(M, sx * (w / 2 - inset), y, sz * (d / 2 - inset), h, r, m, style)

def leg(M, x, y, z, h, r=.03, m=OAK, style='turn'):
    if style == 'square': return M.box(r * 2, h, r * 2, x, y, z, m)
    if style == 'taper':
        with M.at(x, y + h, z, rx=PI): return M.box(r * 2, h, r * 2, 0, 0, 0, m, taper=.6)
    if style == 'post': return M.cyl(r, h, x, y, z, m, n=8)
    k = r
    prof = [(0, 0), (k * .7, 0), (k * .8, h * .05), (k * .6, h * .12), (k * 1.15, h * .45), (k * .7, h * .7), (k * 1.0, h * .74), (k * .7, h * .78), (k * .9, h * .82), (0, h * .82)]
    M.lathe(prof, x, y, z, m, n=8); M.box(k * 2.1, h * .2, k * 2.1, x, y + h * .8, z, m)

def panel(M, w, h, x, y, z, m=OAK, d=.03, fr=.06, ry=0, inner=None):
    """Framed panel facing +Z, bottom centre at x,y,z."""
    with M.at(x, y, z, ry=ry):
        M.box(w, h, d * .5, 0, 0, 0, inner or m, b=0)
        if M.lod: return
        for sx in (-1, 1): M.box(fr, h, d, sx * (w / 2 - fr / 2), 0, d * .3, m)
        for yy in (0, h - fr): M.box(w - fr * 2, fr, d, 0, yy, d * .3, m)
        M.box(w - fr * 2.6, h - fr * 2.6, d * .5, 0, fr * 1.3, d * .3, inner or m, b=min(.015, fr * .3))

def knob(M, x, y, z, r=.018, m=BRASS):
    if M.hi: M.ball(r, x, y, z + r * .6, m, n=8)

def planks(M, w, h, d, n, x=0, y=0, z=0, m=PLANK, vertical=True, gap=.006, jitter=0.):
    """A run of separate boards filling w x h."""
    if M.lod: return M.box(w, h, d, x, y, z, m)
    for i in range(n):
        j = M.rnd(-jitter, jitter) if jitter else 0
        if vertical: bw = w / n; M.box(bw - gap, h + j, d, x - w / 2 + bw * (i + .5), y, z + M.rnd(-.002, .002), m, b=min(.008, d * .3))
        else: bh = h / n; M.box(w + j, bh - gap, d, x, y + bh * i, z + M.rnd(-.002, .002), m, b=min(.008, d * .3))

def wheel(M, R, x, y, z, w=.07, m=OAK, spokes=10, tyre=IRON):
    """Spoked wheel in the YZ plane (axle along X)."""
    with M.at(x, y, z, rz=PI / 2):
        t = R * .12
        M.lathe([(R - t, -w / 2), (R, -w / 2), (R, w / 2), (R - t, w / 2), (R - t, -w / 2)], m=m, n=20, crease=30)
        if tyre and M.hi: M.lathe([(R, -w * .55), (R + .012, -w * .55), (R + .012, w * .55), (R, w * .55)], m=tyre, n=20, crease=30)
        M.cyl(R * .16, w * 2.2, 0, -w * 1.1, 0, m, n=10)
        if M.hi: M.cyl(R * .08, w * 2.8, 0, -w * 1.4, 0, tyre or m, n=8)
        k = spokes if M.hi else 4
        for i in range(k):
            a = i / k * TAU; M.beam((math.cos(a) * R * .1, 0, math.sin(a) * R * .1), (math.cos(a) * (R - t * .8), 0, math.sin(a) * (R - t * .8)), w * .5, w * .6, m, b=0)

def candle(M, x, y, z, h=.16, r=.018, lit=True, m='wax'):
    M.cyl(r, h, x, y, z, m, n=8, b=.004)
    if M.hi: M.cyl(.002, .015, x, y + h, z, 'matte:#201810', n=4)
    if lit: M.mark('candle', x, y + h + .012, z)

def rivets(M, a, b, n, r=.012, m=IRON):
    if M.lod: return
    for i in range(n):
        p = V(a).lerp(V(b), (i + .5) / n); M.ball(r, p.x, p.y, p.z, m, n=6)

def hoop(M, r, y, h=.04, t=.008, m=IRON, x=0, z=0, n=16):
    return M.lathe([(r - t, y), (r + t, y), (r + t, y + h), (r - t, y + h)], x, 0, z, m, n=n, crease=30)

def scroll(M, x, y, z, s, r=.012, m=IRON, flip=1, ry=0):
    """Wrought iron curl in the XY plane."""
    pts = []
    for i in range(14):
        t = i / 13; a = t * 7.5; rr = s * (1 - t * .8); pts.append((flip * math.cos(a) * rr, math.sin(a) * rr, 0))
    with M.at(x, y, z, ry=ry): M.tube(pts, r, m, n=5)

def fruit(M, x, y, z, r=.045, c='#c0201a', kind='apple'):
    if kind == 'apple':
        M.ball(r, x, y + r * .9, z, 'flesh:' + c, sq=(1, .9, 1), n=8)
        if M.hi: M.cyl(r * .08, r * .5, x, y + r * 1.6, z, 'matte:#4a3020', n=4)
    elif kind == 'pear': M.lathe([(0, 0), (r * .8, r * .2), (r, r * .8), (r * .55, r * 1.7), (r * .3, r * 2.3), (0, r * 2.4)], x, y, z, 'flesh:' + c, n=8)
    elif kind == 'grapes':
        for i in range(9 if M.hi else 3):
            a = i * 2.4; k = i / 9; M.ball(r * .4, x + math.cos(a) * r * (1 - k) * .7, y + r * .4 + k * r * 1.6 * .4, z + (k - .5) * r * 2.2 + math.sin(a) * r * .4, 'flesh:' + c, n=6)
    else: M.ball(r, x, y + r, z, 'flesh:' + c, n=8)

def loaf(M, x, y, z, s=1, ry=0):
    with M.at(x, y, z, ry=ry):
        M.ball(.1 * s, 0, .05 * s, 0, 'flesh:#b8742e:m', sq=(1.5, .7, 1), n=10)
        if M.hi:
            for i in (-1, 0, 1): M.box(.015 * s, .01 * s, .1 * s, i * .06 * s, .115 * s - abs(i) * .012 * s, 0, 'matte:#e8c088', ry=.5, b=0)

def bottle(M, x, y, z, h=.3, c='#2e6a3a', kind=0):
    r = h * .14; m = 'gloss:' + c
    if kind == 0: prof = [(0, 0), (r, 0), (r, h * .6), (r * .8, h * .7), (r * .35, h * .78), (r * .35, h * .97), (r * .42, h), (0, h)]
    elif kind == 1: prof = [(0, 0), (r * 1.1, 0), (r * 1.5, h * .25), (r * 1.2, h * .5), (r * .4, h * .7), (r * .35, h), (0, h)]
    else: prof = [(0, 0), (r * 1.2, 0), (r * 1.2, h * .5), (r * .5, h * .62), (r * .45, h * .75), (0, h * .75)]; h *= .75
    M.lathe(prof, x, y, z, m, n=10)
    M.cyl(r * .3, h * .08, x, y + h * .98, z, 'matte:#a07a50', n=6)
    if kind == 0 and M.hi: M.lathe([(r * 1.03, h * .2), (r * 1.03, h * .45)], x, y, z, 'matte:#e8dcc0', n=10)

def mug(M, x, y, z, s=1, m=OAK, ry=0, foam=True):
    with M.at(x, y, z, ry=ry, sc=s):
        M.lathe([(0, 0), (.045, 0), (.042, .13), (.036, .13), (.036, .11), (0, .11)], m=m, n=10)
        if M.hi:
            hoop(M, .045, .02, .012, .003, IRON, n=10); hoop(M, .043, .1, .012, .003, IRON, n=10)
        M.tube([(.04, .105, 0), (.075, .1, 0), (.078, .05, 0), (.042, .035, 0)], .009, m, n=5, res=6)
        if foam: M.ball(.04, 0, .125, 0, 'matte:#fff6e0', sq=(1, .45, 1), n=8)

def plate(M, x, y, z, r=.13, m='ceramic'):
    M.lathe([(0, 0), (r * .6, 0), (r, .018), (r * .97, .022), (r * .6, .008), (0, .008)], x, y, z, m, n=14)

def bowl(M, x, y, z, r=.1, h=.06, m='ceramic'):
    M.lathe([(0, 0), (r * .45, 0), (r * .8, h * .4), (r, h), (r * .93, h), (r * .72, h * .45), (0, h * .2)], x, y, z, m, n=14)

def goblet(M, x, y, z, s=1, m=GOLD):
    with M.at(x, y, z, sc=s): M.lathe([(0, 0), (.04, 0), (.04, .008), (.01, .03), (.008, .07), (.014, .08), (.01, .09), (.035, .11), (.045, .17), (.041, .17), (.03, .115), (0, .105)], m=m, n=12)

def book(M, x, y, z, w=.16, h=.04, d=.22, c='#7a1e24', ry=0, rx=0, rz=0):
    """A closed book lying flat, spine toward -X."""
    with M.at(x, y, z, ry=ry, rx=rx, rz=rz):
        m = 'leather:' + c
        if M.lod: return M.box(w, h, d, 0, 0, 0, m)
        t = max(.004, h * .12)
        M.box(w, t, d, 0, 0, 0, m, b=.002); M.box(w, t, d, 0, h - t, 0, m, b=.002); M.box(t * 1.5, h, d, -w / 2 + t * .75, 0, 0, m, b=.003)
        M.box(w - .012, h - t * 2, d - .012, .002, t, 0, 'matte:#e8dcc0', b=0)
        for k in (-.3, .3): M.box(t * 1.8, h + .002, .012, -w / 2 + t * .75, -.001, k * d, GOLD, b=0)

def sack(M, x=0, y=0, z=0, s=1, m='canvas', ry=0, lying=False):
    with M.at(x, y, z, ry=ry, sc=s):
        if lying: M.blob(.3, 0, .17, 0, m, sq=(1.3, .62, .9), amp=.08, sub=3, floor=-.17); return
        ph = M.rnd(0, 6)
        prof = [(0, 0), (.2, 0), (.27, .08), (.28, .25), (.22, .45), (.1, .56), (.06, .6), (.11, .68), (.08, .72), (0, .68)]
        M.lathe(prof, m=m, n=12, wob=lambda a, h, r: r * (1 + .07 * math.sin(a * 3 + ph + h * 5) + .04 * math.sin(a * 7 + h * 9)), sc=(1, 1, .85), crease=120)
        if M.hi: M.ring(.07, .015, 0, .59, 0, 'rope', n=10, k=4)

def crate(M, w, h, d, x=0, y=0, z=0, m=PLANK, fr=None, fm=None, ry=0, diag=True):
    fr = fr or min(w, h, d) * .11; fm = fm or 'wood_light:#a87a48'
    with M.at(x, y, z, ry=ry):
        t = fr * .35
        M.box(w - t * 2, h - t * 2, d - t * 2, 0, t, 0, m, b=0)
        if M.lod:
            M.box(w, h, d, 0, 0, 0, m); return
        for sx in (-1, 1):
            for sz in (-1, 1): M.box(fr, h, fr, sx * (w / 2 - fr / 2), 0, sz * (d / 2 - fr / 2), fm, b=.01)
        for yy in (0, h - fr):
            for s in (-1, 1):
                M.box(w - fr * 2, fr, fr, 0, yy, s * (d / 2 - fr / 2), fm, b=.01); M.box(fr, fr, d - fr * 2, s * (w / 2 - fr / 2), yy, 0, fm, b=.01)
        if diag:
            for s in (-1, 1):
                zz = s * (d / 2 - t * .6)
                with M.at(0, h / 2, zz, rz=math.atan2(h - fr * 2, w - fr * 2) * s): M.box(math.hypot(w - fr * 2, h - fr * 2) * .95, fr * .8, t, 0, 0, 0, fm, c=True, b=.006)
                xx = s * (w / 2 - t * .6)
                with M.at(xx, h / 2, 0, ry=PI / 2):
                    with M.at(rz=math.atan2(h - fr * 2, d - fr * 2)): M.box(math.hypot(d - fr * 2, h - fr * 2) * .95, fr * .8, t, 0, 0, 0, fm, c=True, b=.006)

def barrel(M, x=0, y=0, z=0, r=.35, h=1., m='wood_fine:#8a5a34', n=16, lying=False, ry=0, cheap=False):
    T = xform(x, y + (r if lying else 0), z, ry=ry) @ (xform(0, 0, -h / 2, rx=PI / 2) if lying else Matrix.Identity(4))
    with M.at(M=T):
        R = lambda t: r * (.82 + .18 * math.sin(PI * t))
        prof = [(0, .04 * h), (R(0) * .93, .04 * h), (R(0) * .93, 0)] + [(R(i / 6), h * i / 6) for i in range(7)] + [(R(1) * .93, h), (R(1) * .93, h * .96), (0, h * .96)]
        fine = M.hi and not cheap
        M.lathe(prof, m=m, n=28 if fine else n, wob=(lambda a, hh, rr: rr * (1 - .025 * (round(a / TAU * 28) % 2))) if fine else None, crease=50)
        for t in (.1, .27, .69, .86) if fine else (.15, .8):
            y0 = h * t; M.lathe([(R(t) - .005, y0), (R(t) + .01, y0), (R(t + .045) + .01, y0 + .045 * h), (R(t + .045) - .005, y0 + .045 * h)], m=IRON, n=n, crease=30)

def rope_coil(M, x, y, z, R=.3, r=.025, turns=4):
    pts = []; n = turns * 14
    for i in range(n + 1):
        t = i / n; a = t * turns * TAU; rr = R * (1 - .25 * ((t * 2) % 1)) ; pts.append((x + math.cos(a) * rr, y + r + t * turns * r * 1.1, z + math.sin(a) * rr))
    M.tube(pts, r, 'rope', n=6)

def flower(M, x, y, z, h=.3, c='#e83a5a', s=.05, lean=(0, 0)):
    top = (x + lean[0], y + h, z + lean[1])
    M.tube([(x, y, z), top], .006, 'matte:#3e6a24:w0.3', n=3, caps=False, noao=True)
    blossom(M, *top, s, c)

def blossom(M, x, y, z, s=.05, c='#e83a5a', n=5, up=(0, 1, 0), w=.4):
    """Five-petal flower head facing `up`."""
    m = f'satin:{c}:t:w{w}'
    with M.at(M=Matrix.Translation((x, y, z)) @ look(up)):
        if M.lod: return M.lathe([(0, -s * .2), (s, 0), (0, s * .3)], m=m, n=5)
        v, f = [], []
        for i in range(n):
            a = i / n * TAU; o = len(v); d = V((math.cos(a), 0, math.sin(a))); t = V((-d.z, 0, d.x))
            v += [d * s * .1, d * s * .6 + t * s * .38 + V((0, s * .12, 0)), d * s + V((0, s * .3, 0)), d * s * .6 - t * s * .38 + V((0, s * .12, 0))]
            f.append((o, o + 1, o + 2, o + 3))
        M.add(v, f, m, two=True, noao=True)
        M.lathe([(s * .28, 0), (0, s * .3)], m=f'satin:#f0b020:w{w}', n=5, noao=True)
