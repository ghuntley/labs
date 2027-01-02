"""Shared pieces of vehicles: wheels, lamps, seats, cabins, glazing."""
import math
import numpy as np
from hull import *

HEAD, TAIL, REV, AMBER, SA, SB, SC, SD, ALWAYS, SCREEN = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10
GAP = Mat('#0c0c0c', .8)
UNDER = Mat('#161616', .9)


def mx(p, sd): p = np.array(p, float); p[..., 0] *= sd; return p


# ------------------------------------------------------------------ wheels
def wheel(p, r=.33, w=.2, style='alloy', rim=.62, spokes=5, seg=32, white=False, cap='#c8cacc', tyre=True):
    """A wheel centred on the origin, axle along X, outer face toward +X."""
    h = w / 2; R = r * rim; seg = p.seg(seg, 10); lo = p.q < .6
    with p.at(R=rotZ(-PI / 2)):  # lathe +Y -> +X
        if tyre:
            sh = min(.05, (r - R) * .45)
            prof = [(R * .98, -h * .85), (r - sh, -h), (r - sh * .3, -h * .93), (r, -h * .7), (r, h * .7), (r - sh * .3, h * .93), (r - sh, h), (R * .98, h * .85)]
            if lo: prof = [(R, -h * .9), (r, -h * .8), (r, h * .8), (R, h * .9)]
            p.m('tyre' if not lo else 'rubber')
            if lo: p.lathe(prof, seg)
            else:
                p.m('rubber', '#1d1d1e'); p.lathe(prof[:4], seg, sharp=70); p.lathe(prof[4:], seg, sharp=70)
                p.m('tyre'); p.lathe(prof[3:5], seg)
            if white and not lo:
                p.m('rubber', '#d8d4c8'); p.lathe([(R + (r - R) * .42, h * .985), (R + (r - R) * .12, h * .93)], seg)
        face = h * .8
        # barrel and brake disc
        p.m('dark', '#202022'); p.lathe([(R, face), (R * .97, -h * .8)], seg)
        p.lathe([(0, -h * .6), (R * .97, -h * .6)][::-1], max(8, seg // 2))
        if not lo: p.m('steel', '#6a6a6a', r=.45); p.lathe([(R * .8, -h * .1), (R * .3, -h * .1)], seg // 2)
        if style == 'classic':
            p.m('paint', cap, r=.35); p.lathe([(R * 1.02, face), (R * .98, face + .005), (R * .9, face - .02), (R * .7, face - .015)], seg)
            p.m('chrome'); p.lathe([(R * .74, face - .015), (R * .72, face + .005), (R * .6, face + .02), (R * .35, face + .035), (R * .3, face + .03), (R * .26, face + .04), (0, face + .045)], seg, sharp=40)
            if not lo:
                p.m('dark')
                for i in range(12):
                    a = i / 12 * 2 * PI
                    with p.at(math.cos(a) * R * .82, face - .016, math.sin(a) * R * .82, ry=-a): p.box((0, 0, 0), (.018, .006, .04), 0)
        elif style == 'steel':
            p.m('paint', cap if cap != '#c8cacc' else '#1a1a1c', r=.45)
            p.lathe([(R * 1.02, face), (R, face + .008), (R * .93, face - .01), (R * .85, face - .05), (R * .7, face - .04), (R * .55, face - .01), (R * .3, face - .01), (R * .25, face - .03)], seg)
            p.m('chrome'); p.lathe([(R * .3, face - .02), (R * .27, face + .01), (R * .15, face + .025), (0, face + .028)], seg // 2)
            if not lo:
                p.m(GAP)
                for i in range(8):
                    a = i / 8 * 2 * PI
                    with p.at(math.cos(a) * R * .76, face - .04, math.sin(a) * R * .76, ry=-a): p.box((0, 0, 0), (.03, .012, .05), 0)
        elif style == 'truck':
            p.m('alu', cap); p.lathe([(R * 1.02, face), (R, face + .01), (R * .9, face - .08), (R * .5, face - .06), (R * .4, face), (R * .2, face + .06), (0, face + .07)], seg)
        else:
            cm = M['alu'](cap, r=.28) if style != 'chrome' else M['chrome']
            p.m(cm); p.lathe([(R * 1.03, face - .01), (R * 1.02, face + .01), (R * .95, face + .012), (R * .92, face - .01)], seg)
            p.lathe([(R * .3, face - .03), (R * .28, face - .005), (R * .12, face + .005), (0, face + .005)], max(8, seg // 2))
            if lo:
                p.m('alu', '#77797c'); p.lathe([(R * .95, face - .02), (0, face - .02)], seg)
            else:
                n = spokes
                for i in range(n):
                    a = i / n * 2 * PI
                    for o in ((-.09, .09) if style == 'twin' else (0,)):
                        with p.at(ry=a + o):
                            sw = R * (.07 if style == 'twin' else .16 if n <= 5 else .09)
                            G = []
                            for k, (rr, ww, yy) in enumerate(((R * .22, sw * 1.2, face - .012), (R * .6, sw * .8, face - .02), (R * .95, sw * 1.1, face))):
                                G.append([(rr, yy, -ww), (rr, yy + .008, 0), (rr, yy, ww), (rr, yy - .03, ww * .8), (rr, yy - .03, -ww * .8)])
                            G = np.array(G); Wd = np.concatenate([G, G[:, :1]], 1); t = gridtri(*Wd.shape[:2]); v = Wd.reshape(-1, 3)
                            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
                            if (fn * (v[t].mean(1) - [R * .6, face - .03, 0])).sum() < 0: t = t[:, ::-1]
                            p.mesh(v, t, 50)
                p.m('dark')
                for i in range(5):
                    a = i / 5 * 2 * PI; p.cyl((math.cos(a) * R * .19, face - .005, math.sin(a) * R * .19), (math.cos(a) * R * .19, face + .006, math.sin(a) * R * .19), R * .035, seg=6)


# ------------------------------------------------------------------ lamps
def round_lamp(p, c, r, d=(0, 0, 1), ch=HEAD, col='#c9c6bc', bezel='chrome', depth=.03, seg=20):
    """Round lamp facing d."""
    with p.at(c, R=basis(d)):
        p.m(bezel); p.lathe([(r * 1.18, -depth * 2), (r * 1.2, 0), (r * 1.12, depth * .6), (r * 1.0, depth * .5), (r * .97, 0)], seg)
        p.m('chrome', '#d0d0d0', r=.2); p.lathe([(r, 0), (r * .8, -depth * .6), (r * .4, -depth), (0, -depth * 1.05)], seg)
        p.m(Mat(col, .08, .5, 'none', 0, 'kit', ch)); p.lathe([(r * .99, depth * .05), (r * .7, depth * .3), (r * .3, depth * .42), (0, depth * .45)], seg)


def lens(p, G, out, ch, col, thick=.012, mat=None):
    """A lamp lens over grid G, with a skirt."""
    S = sheet(G, out); S.put(p, mat or lamp(col, ch, .12)); S.rim(p, thick, mat or lamp(col, ch, .12)); return S


# ------------------------------------------------------------------ cabin furniture
def seat(p, x, y, z, w=.52, col='#3a3a3c', mat='cloth', back=.62, rake=.28, head=True, pleats=0, depth=.5, bolster=.04, legs=True):
    """Seat whose cushion top is at height y under the pelvis at z."""
    m = M[mat](col); lo = p.q < .6; n = 6 if lo else 10
    p.m(m)
    def cush(G):
        G = G.copy(); ax = np.abs(G[..., 0]) / (w / 2)
        G[..., 1] += bolster * ss(.55, .85, ax) * (G[..., 1] > 0)
        if pleats and not lo: G[..., 1] -= .008 * (np.abs(np.sin(G[..., 0] / w * PI * pleats)) < .25) * (ax < .6) * (G[..., 1] > 0)
        return G
    p.pillow((x, y - .06, z + .12), (w, .13, depth), n=n, e=.3, warp=cush)
    if legs: p.m('black'); p.box((x, y - .17, z + .1), (w * .8, .12, depth * .7), .01)
    p.m(m)
    with p.at(x, y - .04, z - .16, rx=-rake):
        def bk(G):
            G = G.copy(); ax = np.abs(G[..., 0]) / (w / 2); t = G[..., 1] / back + .5
            G[..., 2] += bolster * 1.3 * ss(.55, .85, ax) * (G[..., 2] > 0) * (1 - t * .6)
            G[..., 0] *= 1 - .12 * ss(.5, 1, t)
            return G
        p.pillow((0, back / 2, -.03), (w, back, .12), n=n, e=.3, warp=bk)
        if pleats and not lo:
            p.m(m(np.asarray(m.c) * .55))
            for i in range(1, pleats):
                px = (i / pleats - .5) * w * .62; p.box((px, back * .48, .031), (.006, back * .8, .006), 0)
            p.m(m)
        if head:
            p.pillow((0, back + .1, -.03), (.26, .17, .1), n=6, e=.45)
            if not lo:
                p.m('chrome')
                for s in (-1, 1): p.cyl((s * .07, back - .03, -.03), (s * .07, back + .04, -.03), .007, seg=6)


def bench(p, y, z, w=1.3, col='#3a3a3c', mat='cloth', back=.6, rake=.3, depth=.5, pleats=0, heads=()):
    m = M[mat](col); lo = p.q < .6
    p.m(m); p.pillow((0, y - .07, z + .12), (w, .15, depth), n=8, e=.25)
    p.box((0, y - .2, z + .12), (w * .96, .16, depth * .9), .01)
    with p.at(0, y - .04, z - .16, rx=-rake):
        p.pillow((0, back / 2, -.03), (w, back, .13), n=8, e=.25)
        if pleats and not lo:
            p.m(m(np.asarray(m.c) * .55))
            for i in range(1, pleats): p.box(((i / pleats - .5) * w * .9, back * .5, .036), (.007, back * .82, .006), 0)
            p.m(m)
        for hx in heads: p.pillow((hx, back + .06, -.03), (.24, .13, .09), n=6, e=.45)


def steering(p, r=.19, col='#1c1c1c', style='modern', spokes=3):
    """Steering wheel in the local XY plane, driver toward -Z... built facing +Z then turned by the caller."""
    with p.at(R=rotX(PI / 2)):
        p.m('leather' if style != 'classic' else 'gloss', col); p.torus(r, .016 if style != 'classic' else .012, 36, 8)
        if style == 'classic':
            p.m('chrome')
            with p.at(0, -.03, 0): p.torus(r * .62, .005, 32, 5)
            for a in (0, PI):
                with p.at(ry=a): p.beam((.03, -.04, 0), (r, 0, 0), .03, .008, .002); p.beam((.03, -.06, 0), (r * .62, -.03, 0), .012, .006, 0)
            p.m('gloss', col); p.lathe([(0, -.09), (.035, -.09), (.05, -.04), (.055, -.02), (.04, -.005), (0, 0)], 20)
            p.m('chrome'); p.lathe([(.03, -.004), (.028, .002), (0, .004)], 16)
        else:
            p.m('plastic', col); p.pillow((0, -.02, 0), (.15, .06, .12), n=6, e=.5)
            angs = (0, PI, PI * 1.5) if spokes == 3 else (.2, PI - .2, PI * 1.25, PI * 1.75)
            for a in angs:
                with p.at(ry=a): p.beam((.05, -.025, 0), (r, 0, 0), .045, .018, .006)


def add_steering(model, c, tilt=.4, **kw):
    """c: centre of the wheel. The column runs forward and down."""
    p = model.part('steer', c, 'body', tilt=tilt, rigid=1)
    # local +Z of the wheel faces the driver (-Z of the car) and up
    with p.at(c, R=look((0, math.sin(tilt), -math.cos(tilt)))): steering(p, **kw)
    b = model.part('body'); d = V(0, -math.sin(tilt), math.cos(tilt))
    b.m('black'); b.cyl(V(c) + d * .06, V(c) + d * .4, .035, .05, 10)
    return p


# ------------------------------------------------------------------ glazing and cabin shell
class Cabin:
    """Greenhouse over a hull.
    zb, zt: base and top of the windscreen (z at the centre); rb, rt: base and top of the rear window.
    yb: belt height; yt: roof height. wb, wt: half widths at belt and roof."""
    def __init__(s, zb, zt, rt, rb, yb, yt, wb, wt, bow=.12, rbow=.08, crown=.04, bulge=.02, ybr=None, drop=0.):
        s.__dict__.update(locals()); del s.__dict__['s']; s.ybr = yb if ybr is None else ybr

    def width(s, y):
        t = np.clip((np.asarray(y) - s.yb) / (s.yt - s.yb), 0, 1.2); return lerp(s.wb, s.wt, t) + s.bulge * np.sin(np.clip(t, 0, 1) * PI)

    def base(s, z): return lerp(s.yb, s.ybr, np.clip((s.zb - z) / (s.zb - s.rb), 0, 1))

    def roofy(s, x, z):
        t = np.clip((s.zt - z) / (s.zt - s.rt), 0, 1)
        return s.yt + s.crown * (1 - (np.asarray(x) / s.wt) ** 2) + s.drop * np.sin(t * PI) - 0 * t

    def edge(s, front, t, u):
        """Point on the windscreen (front) or rear window. t 0 base..1 top, u -1..1 across."""
        t, u = np.asarray(t, float), np.asarray(u, float)
        z0, z1, bw, sg = (s.zb, s.zt, s.bow, 1) if front else (s.rb, s.rt, s.rbow, -1)
        y0 = s.yb if front else s.ybr
        zc = lerp(z0, z1, t); w = s.width(lerp(s.yb, s.yt, t))
        x = u * w
        y = lerp(y0, s.yt, t) + s.crown * (1 - u ** 2) * (.4 + .6 * t)
        z = zc + sg * bw * (1 - u ** 2) * (1 - .4 * t)
        return np.stack(np.broadcast_arrays(x, y, z), -1)

    def screen(s, front=True, n=10, m=6, inset_=0.):
        t, u = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(-1, 1, n + 1), indexing='ij'); return s.edge(front, t, u)

    def roof(s, n=10, m=8, over=0.):
        v, u = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(-1, 1, n + 1), indexing='ij')
        a, b = s.edge(True, 1, u), s.edge(False, 1, u); G = lerp(a, b, v[..., None])
        G[..., 1] += s.drop * np.sin(v * PI); return G

    def sidep(s, z, y, off=0.):
        z, y = np.asarray(z, float), np.asarray(y, float); return np.stack(np.broadcast_arrays(s.width(y) + off, y, z), -1)

    def zat(s, front, y):
        """z of the pillar line at height y."""
        y0 = s.yb if front else s.ybr; t = np.clip((np.asarray(y) - y0) / (s.yt - y0), 0, 1)
        return lerp(s.zb if front else s.rb, s.zt if front else s.rt, t)

    def sidegrid(s, n=16, m=6):
        """Full side of the greenhouse between the pillars (+X)."""
        t, k = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(0, 1, n + 1), indexing='ij')
        a, b = s.edge(True, t, 1.), s.edge(False, t, 1.)
        G = lerp(a, b, k[..., None]); G[..., 1] += s.drop * np.sin(k * PI) * t
        G[..., 0] = s.width(lerp(s.yb, s.yt, t)); return G




_atlas = {}
def rect(key, atlas='cars'):
    if atlas not in _atlas: _atlas[atlas] = json.load(open(os.path.join(HERE, atlas + '.json')))
    return _atlas[atlas][key]


def subrect(r, u0, v0, u1, v1):
    return (lerp(r[0], r[2], u0), lerp(r[1], r[3], v0), lerp(r[0], r[2], u1), lerp(r[1], r[3], v1))


def sticker(p, key, c, w, h, d=(0, 0, 1), up=(0, 1, 0), rough=.5, ch=0, col='#ffffff', metal=0., atlas='cars'):
    """Flat label centred at c facing d."""
    with p.at(c, R=look(d, up)): return p.decal(rect(key, atlas), w, h, mat=Mat(col, rough, metal, g='decal', x=ch))


def draped(p, probe, key, view, a0, a1, b0, b1, sd=1, n=6, off=.004, rough=.4, ch=0, col='#ffffff'):
    """Label laid on the skin. For 'side', a is z; text reads correctly from outside on either side."""
    r = rect(key); U_, W_ = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, max(2, n // 2) + 1))
    if view == 'side': A_ = lerp(a1, a0, U_) if sd > 0 else lerp(a0, a1, U_)   # seen from +X, +Z is on the left
    elif view == 'back': A_ = lerp(a1, a0, U_)
    else: A_ = lerp(a0, a1, U_)
    B_ = lerp(b0, b1, W_)
    G = np.array([[probe.on(view, (a, b), off) for a, b in zip(ra, rb)] for ra, rb in zip(A_, B_)])
    uv = np.stack([lerp(r[0], r[2], U_), lerp(r[3], r[1], W_)], -1)
    N = {'side': (sd, 0, 0), 'top': (0, 1, 0), 'front': (0, 0, 1), 'back': (0, 0, -1)}[view]
    return p.grid(mx(G, sd), out=N, uv=uv, mat=Mat(col, rough, 0, g='decal', x=ch))


def plate(p, key, c, d=(0, 0, 1)):
    with p.at(c, R=look(d)):
        p.m('black'); p.box((0, 0, -.006), (.32, .165, .012), .004)
        p.decal(rect(key), .305, .152, z=.002, mat=Mat('#ffffff', .35, .2, g='decal'))


def cushion(p, w, l, t, pleats=0, bolster=0., r=.04, n=None, taper=0., depth=.012, along='z', crown=.01):
    """Upholstered pad in local space: width along X, length along Z, top at y=0, centred. Pleats run along Z."""
    lo = p.q < .6
    if p.q < .8: pleats = 0
    nx = n or (8 if lo else max(10, pleats * 4)); nz = 5 if lo or not pleats else 10
    # top surface plus rolled sides, as rings shrinking downward
    u = np.linspace(-1, 1, nx + 1); v = np.linspace(-1, 1, nz + 1)
    Uu, Vv = np.meshgrid(u, v)
    def outline(a, b):
        # squircle-ish rectangle
        x, z = a * w / 2, b * l / 2
        cx, cz = np.maximum(np.abs(x) - (w / 2 - r), 0), np.maximum(np.abs(z) - (l / 2 - r), 0)
        d = np.hypot(cx, cz); k = np.where(d > r, r / np.maximum(d, 1e-9), 1)
        x = np.where(d > r, np.sign(x) * (w / 2 - r + cx * k), x); z = np.where(d > r, np.sign(z) * (l / 2 - r + cz * k), z)
        return x * (1 - taper * (b * .5 + .5)), z
    x, z = outline(Uu * .97, Vv * .97)
    y = crown * (1 - Uu ** 2) * (1 - Vv ** 2) - crown
    inner = 1 - ss(.62, .72, np.abs(Uu)) if bolster else np.ones_like(Uu)
    y = y + bolster * np.exp(-((np.abs(Uu) - .84) / .13) ** 2) * (1 - .5 * np.abs(Vv) ** 4)
    col = np.ones(Uu.shape)
    if pleats and not lo:
        span_ = .66 if bolster else .94
        ph = (Uu / span_ * .5 + .5) * pleats; g = np.abs(np.sin(ph * PI)) ** .5
        fade = (np.abs(Uu) < span_) * (1 - ss(.8, .97, np.abs(Vv)))
        y = y - depth * (1 - g) * fade; col = 1 - .45 * (1 - g) * fade
    edge = np.maximum(np.abs(Uu), np.abs(Vv)); y = y - .012 * ss(.85, 1, edge)
    G = np.stack([x, y, z], -1)
    base = p.mat.c
    p.grid(G, out=(0, 1, 0), c=base * col[..., None])
    # skirt
    ring = np.concatenate([G[0, :-1], G[:-1, -1], G[-1, :0:-1], G[:0:-1, 0]])
    out = nrm(ring * [1 / w, 0, 1 / l])
    rings = [ring, ring + out * .012 - [0, t * .25, 0], ring + out * .012 - [0, t * .7, 0], ring - out * .01 - [0, t, 0] + [0, 0, 0]]
    rings[-1][:, 1] = -t; rings[2][:, 1] = np.minimum(rings[2][:, 1], -t * .6)
    p.grid(np.array(rings), wrap=True, out=lambda q: q * [1, 0, 1])
    p.fan(rings[-1], (0, -1, 0))


def seat2(p, x, y, z, w=.52, col='#3a3a3c', mat='cloth', back=.62, rake=.26, head=True, pleats=6, depth=.5, bolster=.035, piping=None, insert=None):
    """Tailored seat. Cushion top at y under the pelvis at z."""
    m = M[mat](col); lo = p.q < .6
    p.m(m)
    with p.at(x, y + .005, z + .13, rx=-.06): cushion(p, w, depth, .13, pleats, bolster)
    p.m('black'); p.box((x, y - .17, z + .12), (w * .78, .12, depth * .7), .01 if not lo else 0)
    p.m(m)
    with p.at(x, y - .03, z - .17, rx=-rake):
        with p.at(0, back / 2, .03, R=rotX(PI / 2)): cushion(p, w, back, .12, pleats, bolster * 1.2)
        if head == 'low':
            with p.at(0, back + .07, .0, R=rotX(PI / 2)): cushion(p, .24, .13, .09, 0, 0, .04, n=8)
        elif head:
            p.pillow((0, back + .11, -.03), (.25, .17, .1), n=6, e=.5)
        if head and not lo:
            p.m('chrome')
            for s_ in (-1, 1): p.cyl((s_ * .07, back - .03, -.04), (s_ * .07, back + .05, -.04), .007, seg=6)


def bench2(p, y, z, w=1.3, col='#3a3a3c', mat='cloth', back=.58, rake=.28, depth=.5, pleats=12, bolster=.02):
    p.m(M[mat](col))
    with p.at(0, y + .005, z + .13, rx=-.06): cushion(p, w, depth, .2, pleats, bolster)
    with p.at(0, y - .03, z - .17, rx=-rake):
        with p.at(0, back / 2, .03, R=rotX(PI / 2)): cushion(p, w, back, .12, pleats, bolster)
