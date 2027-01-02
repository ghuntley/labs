"""Close-up feet in strappy sandals, and the footwell they are filmed in."""
import math
import numpy as np
from lk import bx, cb, soft

PI = math.pi
SKIN = '#d49a7c'


def loft(m, secs, n=20, caps=True):
    """secs: [(centre, right, up, half width, half height, flat)] rings joined into a smooth skin.
    `flat` squashes the underside."""
    G = []
    for ctr, rt, up, w, h, fl in secs:
        ctr, rt, up = map(np.asarray, (ctr, rt, up)); row = []
        for a in np.linspace(0, 2 * PI, n + 1):
            ca, sa = math.cos(a), math.sin(a)
            row.append(ctr + rt * w * math.copysign(abs(ca) ** .85, ca) + up * h * (sa if sa > 0 else sa * fl))
        G.append(row)
    G = np.array(G); C = np.array([s[0] for s in secs], float)
    if caps:
        d0 = C[0] - C[1]; d1 = C[-1] - C[-2]
        G = np.concatenate([np.tile(C[0] + d0 * .3, (n + 1, 1))[None], G, np.tile(C[-1] + d1 * .3, (n + 1, 1))[None]])
        C = np.concatenate([[C[0]], C, [C[-1]]])
    def out(q):
        i = np.argmin(((q[:, None] - C[None]) ** 2).sum(-1), 1); return q - C[i]
    m.sheet(G, out)


def interp(keys, k=4):
    """Smooths a table of sections."""
    K = np.asarray(keys, float); t = np.arange(len(K)); u = np.linspace(0, len(K) - 1, (len(K) - 1) * k + 1)
    out = []
    for j in range(K.shape[1]):
        y = K[:, j]; i = np.minimum(u.astype(int), len(K) - 2); f = u - i
        p0, p1, p2, p3 = y[np.maximum(i - 1, 0)], y[i], y[i + 1], y[np.minimum(i + 2, len(K) - 1)]
        out.append(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return np.array(out).T


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def foot(m, sx, bandage=False):
    """Sole down at y=0, toes toward +Z. sx=1 is a left foot (big toe toward -X)."""
    o = .014  # sole thickness
    # z, centre x (toward the little toe), half width, top height
    body = [(-.118, 0, .008, .03), (-.11, 0, .022, .05), (-.09, 0, .03, .07), (-.06, .002, .031, .085), (-.03, .006, .032, .08), (0, .008, .035, .066),
            (.03, .006, .041, .052), (.06, .002, .046, .04), (.085, -.002, .047, .033), (.1, -.008, .042, .028), (.108, -.014, .03, .022)]
    S = interp(body)
    secs = [((sx * cx, o + h * .4, z), X, Y, w, h * .6, .66) for z, cx, w, h in S]
    if bandage:
        m.m('linen', '#ece6da')
        loft(m, [((0, .05, z), X, Y, w, h, .8) for z, w, h in interp([(-.14, .01, .01), (-.12, .045, .05), (-.06, .058, .065), (.02, .062, .058), (.1, .064, .05), (.15, .05, .04), (.17, .01, .01)])])
        loft(m, [((0, y, -.07), X, Z, r, r, 1) for y, r in [(.05, .055), (.12, .052), (.2, .056), (.3, .062), (.36, .05)]])
        m.m('linen', '#d8d0c0')
        for i in range(9):
            z = -.1 + i * .028
            with m.at(0, .05, z, rx=.25 * (1 if i % 2 else -1)): m.tube([(.064 * math.cos(a), .058 * math.sin(a) - .004 * i * .3, 0) for a in np.linspace(0, 2 * PI, 21)], .005, 5)
        for i in range(6):
            with m.at(0, .1 + i * .04, -.07, rz=.2 * (1 if i % 2 else -1)): m.tube([((.055 + i * .0015) * math.cos(a), 0, (.055 + i * .0015) * math.sin(a)) for a in np.linspace(0, 2 * PI, 21)], .005, 5)
        return
    m.m('skin', SKIN); loft(m, secs, 24)
    # ankle and lower leg, leaning back as from a pedal
    leg = [(0, o + .03, -.065, .03, .036), (0, o + .07, -.068, .029, .034), (0, o + .11, -.08, .027, .031), (0, o + .17, -.12, .032, .036), (0, o + .24, -.19, .042, .046), (0, o + .31, -.28, .048, .05), (0, o + .38, -.4, .05, .052)]
    L = interp(leg); ls = []
    for i, (x, y, z, w, h) in enumerate(L):
        d = L[min(i + 1, len(L) - 1), :3] - L[max(i - 1, 0), :3]; d /= np.linalg.norm(d); up = np.cross(d, X)
        ls.append(((x, y, z), X, up, w, h, 1))
    loft(m, ls, 20)
    for s in (-1, 1): m.ball(s * .027, o + .075, -.07, .012, 10, sx=.6)
    # toes: x (toward little toe), root z, length, radius, splay
    toes = [(-.031, .095, .058, .0125, .0), (-.008, .098, .06, .0088, .04), (.01, .092, .054, .0085, .1), (.026, .082, .047, .0082, .16), (.039, .068, .038, .0078, .24)]
    for i, (x, z, ln, r, sp) in enumerate(toes):
        d = np.array([sx * math.sin(sp), 0, math.cos(sp)]); rt = np.array([d[2], 0, -d[0]]); root = np.array([sx * x, o + r * .95, z])
        prof = interp([(-.4, .9, 0), (0, 1.0, .1), (.35, .9, .35), (.6, .92, .25), (.8, 1.0, .05), (.93, .8, 0), (1.0, .35, 0)], 3)
        loft(m, [(root + d * ln * u + np.array([0, r * lift, 0]), rt, Y, r * k, r * k * .92, .9) for u, k, lift in prof], 14)
        tip = root + d * ln * .8 + np.array([0, r * .86, 0])
        with m.at(*tip, ry=sx * sp, rx=.12), m.use('gloss', '#0c9a50'):
            m.ball(0, 0, 0, r * .68, 12, sy=.28, sz=1.25)
    # the sandal
    red = '#a8141c'
    out = [(-.118, .01), (-.11, .026), (-.08, .034), (-.03, .034), (.03, .045), (.08, .052), (.12, .05), (.15, .04), (.165, .02), (.168, .004)]
    O = interp(out, 3); sh = lambda z: -sx * max(0, z - .06) * .25
    pts = [(sh(z) + w, z - (.008 if z < 0 else 0)) for z, w in O] + [(sh(z) - w, z - (.008 if z < 0 else 0)) for z, w in O[::-1]]
    m.m('leather', red); m.prism(pts, 0, o, smooth=True)
    def strap(z, w, h, cx, wd=.016, skew=0):
        G = [[(sx * cx + w * math.cos(a), o + h * math.sin(a) ** .8, z + skew * math.cos(a) * sx + e) for e in (-wd / 2, wd / 2)] for a in np.linspace(0, PI, 17)]
        G = np.array(G); G2 = G * [1.04, 1.0, 1] + [0, .004, 0]
        m.sheet(G2, lambda q: q - np.c_[np.full(len(q), sx * cx), np.full(len(q), o), q[:, 2]], both=True)
        m.tube(G2[:, 0], .0025, 4); m.tube(G2[:, 1], .0025, 4)
    strap(.055, .049, .047, .002, .018, .012); strap(.0, .04, .072, .007, .014, -.01)
    # ankle strap and buckle
    with m.at(0, o + .1, -.076, rx=-.25):
        G = [[(.031 * math.cos(a), e, .036 * math.sin(a)) for e in (-.007, .007)] for a in np.linspace(0, 2 * PI, 25)]
        m.sheet(G, lambda q: q * [1, 0, 1], both=True)
        cb(m, 'gold', '#c8a040', sx * .033, -.009, 0, .004, .018, .016)
    m.m('leather', red)
    for s in (-1, 1): m.tube([(s * .03, o, -.07), (s * .033, o + .05, -.075), (s * .031, o + .1, -.076)], .005, 5)


def footwell(m):
    """A close-up set: carpet, pedals and the underside of a dash, seen from behind (-Z)."""
    c = '#4a4038'
    bx(m, 'carpet', c, -.6, -.03, -1.2, .6, 0, .2)
    with m.at(0, 0, .15, rx=-.75):
        bx(m, 'carpet', c, -.6, -.03, -.05, .6, 0, 1.2)
        bx(m, 'rubber', '#1a1a1a', -.22, 0, -.25, .22, .006, .45)
        for i in range(14): bx(m, 'rubber', '#262626', -.2, .006, -.22 + i * .048, .2, .01, -.2 + i * .048)
    bx(m, 'rubber', '#1a1a1a', -.22, 0, -.6, .22, .006, .1)
    for sg in (-1, 1): bx(m, 'carpet', '#3a322c', sg * .45, -.05, -1.2, sg * .6, 1.2, 1.0)
    bx(m, 'vinyl', '#1c1a1a', -.6, .85, -1.2, .6, 1.0, 1.0)
    for x, w, h in ((.09, .09, .07), (-.08, .055, .16)):
        with m.at(x, .16, .2, rx=-.75):
            m.m('rubber', '#151515'); soft(m, 0, .0, 0, w, .015, h, .005, 1)
            m.m('metal', '#8a8a8a'); m.rod((0, 0, 0), (0, -.1, .05), .01, 6)
