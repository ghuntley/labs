"""Pieces for the rebuilt sets of `fall`: worn joinery, cast iron, soft clutter, damage and hand-drawn marks."""
from _south_art import *
import _south

_south._dress.SOFT.add('s_pile'); _south._dress.PLASTER.add('s_closewall'); _south.BROAD.add('s_closewall')


def mark(m, k, x, y, w, a=.9, z=.006, rot=0, h=None):
    """A mark from the s_marks sheet on the wall plane, facing +Z."""
    return pic2(m, k, x, y, w, h, z, rot, tint=a)


def flakes(m, n, x0, y0, x1, y1, seed=0, size=(.03, .09), c='#a8a48c', lift=(.5, 1.3), mat='matte'):
    """Curls of old paint lifting off the wall plane z=0."""
    r = random.Random(seed)
    with fine(m, 0):
        for i in range(n):
            w = r.uniform(*size); L = w * r.uniform(.7, 1.4); a = r.uniform(*lift); tw = r.uniform(-.4, .4)
            with m.at(r.uniform(x0, x1), r.uniform(y0, y1), 0, rz=r.uniform(0, 6.28)):
                m.m(mat, c); m.tint = m.tint * r.uniform(.75, 1.1)
                G = []; px, pz, ang = 0., .002, 0.; jag = [r.uniform(.6, 1.1) for _ in range(4)]
                for j in range(5):
                    t = j / 4; hw = w * .5 * (1 - .55 * t * t)
                    G.append([(px * (jag[q] if j else 1) + tw * L * t * u * .3, u * hw, pz * jag[q] + u * u * w * .15 * t) for q, u in enumerate((-1, -.33, .33, 1))])
                    ang += a / 4; px += math.cos(ang) * L / 4; pz += math.sin(ang) * L / 4
                m.sheet(G, (0, 0, 1), both=True)


def colrad(m, x=0, n=10, h=.7, c='#8e8c84', y=.12, z=.1, pitch=.062):
    """A cast-iron column radiator against the wall."""
    w = n * pitch
    with fine(m, 0), m.at(x, y, z):
        m.m('paint', c); t0 = m.tint.copy(); r = random.Random(n)
        for i in range(n):
            xx = -w / 2 + (i + .5) * pitch; m.tint = t0 * r.uniform(.93, 1.05)
            for dz in (-.035, .035):
                m.lathe([(.012, .02), (.02, .06), (.021, h - .06), (.012, h - .02)], 6, xx, 0, dz)
            m.box(xx - .022, .01, -.05, xx + .022, .07, .05); m.box(xx - .022, h - .07, -.05, xx + .022, h - .01, .05)
            if i in (0, n - 1): m.box(xx - .02, -y, -.04, xx + .02, .02, .04, skip='d')
        m.m('metal', '#8a6a48')
        for sg in (-1, 1):
            xx = sg * (w / 2 + .05); m.tube([(sg * w / 2, .05, 0), (xx, .05, 0), (xx, -y, 0)], .012, 6); m.cyl(xx, .06, 0, .018, .05, 8)
            m.m('matte', '#2a2622'); m.cyl(xx, .11, 0, .025, .03, 8); m.m('metal', '#8a6a48')


def paneldoor(m, w=.9, h=2.1, mat=('paint', '#3a4a40'), frame=('paint', '#8a8068'), z=0, letter=False, knob_='gold', num=None, open_=0):
    """A four-panel door in a moulded architrave, applied to the wall."""
    with fine(m), m.at(0, 0, z):
        M(m, frame)
        prof = [(0, 0), (0, .05), (.012, .055), (.03, .06), (.05, .075), (.07, .078), (.085, .07), (.09, 0)]
        with m.at(0, h / 2, 0):
            P = np.asarray(prof)
            for a, L, D in ((-H90, h / 2, w / 2), (PI, w / 2, h / 2), (H90, h / 2, w / 2)):
                with m.at(rz=a):
                    for (o0, f0), (o1, f1) in zip(P, P[1:]):
                        e0, e1 = (-L - o1, L + o1) if a == PI else ((-L, L + o1) if a > 0 else (-L - o1, L))
                        i0, i1 = (-L - o0, L + o0) if a == PI else ((-L, L + o0) if a > 0 else (-L - o0, L))
                        m.quad((e0, -D - o1, f1), (e1, -D - o1, f1), (i1, -D - o0, f0), (i0, -D - o0, f0), sub=0)
        m.m('matte', '#0c0a08'); Q(m, -w / 2, 0, w / 2, h, .004)
        with m.at(-w / 2 + .004, 0, .01, ry=-open_):
            M(m, mat); m.box(0, .01, -.03, w - .008, h - .005, .015)
            fielded(m, .02, w - .03, .08, h * .44, mat, 2, 1, .015, .1); fielded(m, .02, w - .03, h * .5, h - .04, mat, 2, 1, .015, .1)
            m.m(knob_, '#a88a50' if knob_ == 'gold' else '#8a8a88'); knob(m, w - .08, 1.02, .015, .028)
            m.box(w - .1, .9, .015, w - .06, .96, .02, bev=-1)
            if letter: m.box(w / 2 - .14, h * .455, .015, w / 2 + .14, h * .49, .025); m.m('matte', '#0a0a0a'); Q(m, w / 2 - .11, h * .465, w / 2 + .11, h * .48, .026)


def rucksack(m, c='#a8a020', seed=1):
    """A stuffed hiking pack slumped against a wall behind it."""
    with fine(m):
        m.m('cloth', c)
        taper = lambda G: G * np.stack([1 - .18 * np.maximum(G[..., 1], 0), np.ones_like(G[..., 1]), 1 - .25 * np.maximum(G[..., 1], 0)], -1)
        soft(m, 0, .34, 0, .38, .7, .26, (.35, .45), (20, 14), .09, seed, .18, -.95, taper)
        m.m('cloth', shade(c, .55)); soft(m, 0, .07, 0, .39, .16, .27, (.4, .45), (16, 6), .05, seed, .1, -.8)
        m.m('cloth', shade(c, .75)); soft(m, 0, .68, .02, .35, .13, .29, (.5, .5), (16, 8), .1, seed + 1)
        soft(m, 0, .6, .13, .3, .16, .06, .5, (12, 6), .1, seed + 4)
        m.m('cloth', shade(c, .85)); soft(m, 0, .27, .14, .27, .3, .1, (.4, .5), (14, 10), .12, seed + 2, .2)
        for sg in (-1, 1): soft(m, sg * .2, .24, 0, .09, .26, .17, .55, (10, 8), .12, seed + 3)
        m.m('matte', '#1c1c1c')
        m.tube([(-.1, .38, .185), (0, .4, .195), (.1, .38, .185)], .006, 4)
        for sg in (-1, 1):
            m.tube([(sg * .1, .66, .15), (sg * .1, .52, .15), (sg * .1, .44, .135)], .011, 4); B(m, sg * .1, .5, .155, .035, .04, .015)
            m.tube([(sg * .17, .45, -.1), (sg * .2, .45, 0), (sg * .17, .45, .1)], .01, 4)
            m.tube(spline([(sg * .08, .6, -.12), (sg * .16, .45, -.16), (sg * .25, .15, -.08), (sg * .32, .01, .12)], 4), .016, 4)


def sashwin(m, w=1.2, h=2.1, y=.7, frame='#8a8474', glass=('pane', None), d=.18, cols=2, rows=2, board=True):
    """A sash window set back in an opening of the wall."""
    with fine(m):
        M(m, glass); Q(m, -w / 2, y, w / 2, y + h, -d - .03)
        m.m('paint', frame); f = .06; z = -d
        for a in ((-w / 2, y, w / 2, y + .08), (-w / 2, y + h - f, w / 2, y + h), (-w / 2, y, -w / 2 + f, y + h), (w / 2 - f, y, w / 2, y + h), (-w / 2, y + h / 2 - .025, w / 2, y + h / 2 + .025)):
            m.box(a[0], a[1], z - .03, a[2], a[3], z + .03, skip='b')
        for i in range(1, cols): xx = -w / 2 + w * i / cols; m.box(xx - .014, y, z - .02, xx + .014, y + h, z + .01, skip='b', bev=-1)
        for j in range(1, rows):
            if j * 2 != rows: yy = y + h * j / rows; m.box(-w / 2, yy - .014, z - .02, w / 2, yy + .014, z + .01, skip='b', bev=-1)
        if board: m.box(-w / 2 - .08, y - .035, -d, w / 2 + .08, y + .005, .05, skip='b')


def bulkhead(m, x, y, z, c='#ffd8a0', k=.5, on=True):
    """A caged bulkhead lamp under a ceiling at y."""
    with fine(m, 0), m.at(x, y, z):
        m.m('metal', '#2a2a2a'); m.rbox(-.14, -.04, -.09, .14, 0, .09, .01)
        m.m('glow' if on else 'gloss', tuple(col(c) * k) if on else '#6a665c'); soft(m, 0, -.06, 0, .22, .12, .13, .6, (12, 6), 0, 0, 0)
        m.m('metal', '#1c1c1c')
        for xx in (-.07, 0, .07): m.tube([(xx, -.04, -.075), (xx, -.1, -.06), (xx, -.13, 0), (xx, -.1, .06), (xx, -.04, .075)], .006, 4)
        m.rod((-.12, -.125, 0), (.12, -.125, 0), .006, 4)


def handrail(m, a, b, out, c='#6a4a2c', mat='s_darkwood', gap=1.3):
    """A mopstick rail on brackets, from a to b along the wall. `out` points away from the wall."""
    a, b, o = V(a), V(b), V(out); L = np.linalg.norm(b - a); n = max(2, int(L / gap) + 1)
    with fine(m, 0):
        m.m(mat, c); m.tube([a + o * .07, b + o * .07], .026, 10, True)
        m.m('metal', '#2a2a2a')
        for i in range(n):
            p = a + (b - a) * (.05 + .9 * i / (n - 1)); m.tube([p - V(0, .07, 0), p + o * .05 - V(0, .07, 0), p + o * .07 - V(0, .05, 0), p + o * .07 - V(0, .02, 0)], .008, 5)


def conduit(m, pts, r=.012, c='#8a8a84', mat='metal', clips=.8):
    with fine(m, 0):
        m.m(mat, c); m.tube(pts, r, 6)
        P = np.asarray(pts, float)
        for a, b in zip(P, P[1:]):
            L = np.linalg.norm(b - a); d = (b - a) / max(L, 1e-6)
            for t in np.arange(clips / 2, L, clips): m.rod(a + d * t, a + d * (t + .02), r * 1.5, 6)


def sheetwall(m, x0, x1, y0, y1, z=0, sub=.5, fn=None):
    """A subdivided wall face whose colour is scaled by fn(x, y)."""
    nx, ny = max(1, round((x1 - x0) / sub)), max(1, round((y1 - y0) / sub))
    X, Y = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1)); G = np.stack([X, Y, np.full_like(X, z)], -1)
    k = TILE.get(m.mat, 1) or 1; c = None
    if fn: g = np.asarray(fn(X, Y)); c = m.tint * (g[..., None] if g.ndim == 2 else g)
    m.sheet(G, (0, 0, 1), np.stack([X / k, Y / k], -1), c)
