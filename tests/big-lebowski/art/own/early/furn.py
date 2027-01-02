"""Furniture, fittings and clutter for the early sets. Everything is built in the current frame of mesh `m`,
standing on y = 0 and facing +Z. Pieces meant for a wall have their back at z = 0."""
import os, sys, math, random, contextlib
import numpy as np
sys.path.insert(0, os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')))
from setkit import *
from shared import ANCHORS, to
import arch

CHAMFER.update({'early_bamboo', 'early_terry', 'early_damask', 'early_serape'})
CUT = dict(pothos=0, fern=1, leaf=2, spider=3, frond=4, shrub=5, crack=6, splat=7, hole=8, weed=9, grille=10, mesh=11, flowers=12, fringe=13, tuft=14, solid=15)
GRID = dict(posters=(4, 2), awards=(4, 4), canvasart=(2, 2), goods=(8, 8), misc=(4, 4), cut=(4, 4), rugs=(2, 1), shop=(4, 4))
MISC = dict(page=6, news=7, keys=8, burger=9, label=10, pizza=11, stereo=12, cork=13, clock=14, map=15)


def rect(atlas, i, e=.003):
    nx, ny = GRID[atlas]; i = CUT[i] if isinstance(i, str) and atlas == 'cut' else MISC[i] if isinstance(i, str) else i
    i %= nx * ny; u, v = (i % nx) / nx, 1 - (i // nx + 1) / ny
    return (u + e, v + e, u + 1 / nx - e, v + 1 / ny - e)


def uvs(r): return [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])]


@contextlib.contextmanager
def fine(m):
    s0 = m.sub; m.sub = 0
    try: yield m
    finally: m.sub = s0


def R(m): return m.rng


def pic(m, atlas, i, x, y, w, h, z=0, tint=None):
    """An upright picture centred on (x, y)."""
    with m.use('early_' + atlas, tint): m.card(x, y - h / 2, z, w, h, rect(atlas, i))


def flatpic(m, atlas, i, x, y, z, w, d, ry=0, tint=None):
    with m.at(x, y, z, ry=ry), m.use('early_' + atlas, tint): m.quad((-w / 2, 0, d / 2), (w / 2, 0, d / 2), (w / 2, 0, -d / 2), (-w / 2, 0, -d / 2), uvs(rect(atlas, i)), sub=0)


def bx(m, x0, y0, z0, x1, y1, z1, **k): m.box(x0, y0, z0, x1, y1, z1, sub=0, **k)
def qb(m, x0, y0, z0, x1, y1, z1, skip=''): m.box(x0, y0, z0, x1, y1, z1, sub=0, bev=-1, skip=skip)  # plain, for small things
def soft(m, x0, y0, z0, x1, y1, z1, r=.04, seg=2): m.rbox(min(x0, x1), min(y0, y1), min(z0, z1), max(x0, x1), max(y0, y1), max(z0, z1), r, seg)


def solid(m, x0, z0, x1, z1, h=1.):
    if hasattr(m, 'solid'): m.solid(x0, z0, x1, z1, h)


def tlight(m, tag, x, y, z, c='#ffa850', p=1., r=6, kind='candle'):
    """A light that shines only while `tag` is on."""
    m.lights.append(dict(p=[round(float(v), 2) for v in m.w((x, y, z))], c=c, i=p, r=r, k=kind, t=tag))


def fill(m, x, y, z, p=1., r=8, ch=0): m.light(x, y, z, power=p, rng=r, kind='fill', ch=ch)


def ring(m, x, y, z, r, t, seg=16, n=5, axis='y'):
    a = np.linspace(0, 2 * PI, seg + 1)
    P = {'y': [(x + r * math.cos(q), y, z + r * math.sin(q)) for q in a], 'z': [(x + r * math.cos(q), y + r * math.sin(q), z) for q in a], 'x': [(x, y + r * math.cos(q), z + r * math.sin(q)) for q in a]}[axis]
    m.tube(P, t, n)


def disc(m, x, y, z, r, seg=16, uv=None):
    """A disc facing +Z."""
    a = np.linspace(0, 2 * PI, seg, endpoint=False); v = np.array([(x, y, z)] + [(x + r * math.cos(q), y + r * math.sin(q), z) for q in a])
    t = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    U = None
    if uv: U = [((uv[0] + uv[2]) / 2 + (p[0] - x) / r * (uv[2] - uv[0]) / 2, (uv[1] + uv[3]) / 2 + (p[1] - y) / r * (uv[3] - uv[1]) / 2) for p in v]
    m.add(v, t, np.tile([0, 0, 1.], (seg + 1, 1)), U)


# ------------------------------------------------------------------ architecture
def arch_head(w, h, rise=.3, n=10):
    """A shallow segmental head, as in Spanish bungalows."""
    sp = h - rise; return [(w / 2 * math.cos(a), sp + rise * math.sin(a) ** .8) for a in np.linspace(0, PI, n + 1)]


_opening = arch.opening
def _open2(kind, w, h):
    if kind == 'seg': return arch_head(w, h, min(.32, w * .25))
    return _opening(kind, w, h)
arch.opening = _open2


def casing(m, x, w, h, c='#e6dcc4', mat='paint', t=.08, d=.025, kind='rect', th=0):
    """Architrave round an opening in a wall at z = 0."""
    with fine(m), m.use(mat, c):
        head = arch.opening(kind, w, h); sp = head[0][1]
        for s in (-1, 1):
            bx(m, x + s * w / 2, 0, 0, x + s * (w / 2 + t), sp, d, skip='bd')
        if kind == 'rect': bx(m, x - w / 2 - t, h, 0, x + w / 2 + t, h + t, d, skip='b'); bx(m, x - w / 2 - t - .015, h + t, 0, x + w / 2 + t + .015, h + t + .025, d + .012, skip='b')
        else:
            outer = [(px * (1 + 2 * t / w), py + t * (py - sp) / max(h - sp, .01)) for px, py in head]
            for i in range(len(head) - 1):
                (ax, ay), (bx_, by) = head[i], head[i + 1]; (cx, cy), (dx, dy) = outer[i], outer[i + 1]
                m.face([(x + ax, ay, d), (x + cx, cy, d), (x + dx, dy, d), (x + bx_, by, d)], (0, 0, 1))
                m.face([(x + cx, cy, 0), (x + dx, dy, 0), (x + dx, dy, d), (x + cx, cy, d)], (cx, cy - sp, 0))
                m.face([(x + ax, ay, 0), (x + bx_, by, 0), (x + bx_, by, d), (x + ax, ay, d)], (-ax, sp - ay, 0))


def partition(m, a, b, H, ops=(), mat=('plaster', '#d8ccb0'), mat2=None, th=.14, trim='#e6dcc4', skirt=True):
    """A free-standing wall from a to b (x, z). ops: [(distance along, w, h, kind)]. `mat` faces the right of a->b (local +Z)."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
    O = [dict(x=o[0], w=o[1], h=o[2], kind=o[3] if len(o) > 3 else 'rect', y=0) for o in ops]
    with m.at(a[0], 0, a[1], ry=ang):
        m.m(*mat); wall(m, L, H, O, th, z=th / 2)
        if trim:
            for o in O:
                with m.at(0, 0, th / 2): casing(m, o['x'], o['w'], o['h'], trim, kind=o['kind'])
        cuts = sorted((o['x'] - o['w'] / 2, o['x'] + o['w'] / 2) for o in O); c = 0; runs = []
        for p, q in cuts: runs.append((c, p)); c = q
        runs.append((c, L))
        for p, q in runs:
            if q - p > .01: m.solid(p, -th / 2, q, th / 2, H)
        with fine(m):
            if skirt and trim:
                m.m('paint', trim)
                for p, q in runs:
                    if q - p > .05: bx(m, p, 0, th / 2, q, .12, th / 2 + .015, skip='bd'); bx(m, p, 0, -th / 2 - .015, q, .12, -th / 2, skip='fd')
        with m.at(L, 0, 0, ry=PI):
            O2 = [dict(o, x=L - o['x']) for o in O]
            m.m(*(mat2 or mat)); wall(m, L, H, O2, .001, z=th / 2)
            if trim:
                for o in O2:
                    with m.at(0, 0, th / 2): casing(m, o['x'], o['w'], o['h'], trim, kind=o['kind'])


class Rm(Room):
    """A room given by its corners, whose openings are placed in world coordinates."""
    def __init__(s, m, x0, z0, x1, z1, H, y=0):
        super().__init__(m, x1 - x0, z1 - z0, H, (x0 + x1) / 2, (z0 + z1) / 2, y); s.x0, s.z0, s.x1, s.z1 = x0, z0, x1, z1; s.ops = {}

    def u(s, k, c): return {'n': c - s.x0, 's': s.x1 - c, 'w': s.z1 - c, 'e': c - s.z0}[k]

    def op(s, k, c, w, h, y=0, **kw):
        o = dict(x=s.u(k, c), w=w, h=h, y=y, **kw); s.ops.setdefault(k, []).append(o); return o

    def by(s, k, c, out=0, ry=0): return s.on(k, s.u(k, c), out, ry)

    def each(s, kind=None):
        for k, O in s.ops.items():
            for o in O:
                if kind is None or o.get('t') == kind:
                    with s.side(k): yield k, o


def skirting(m, L, O, c='#e0d8c4', h=.13, mat='paint'):
    gaps = sorted((o['x'] - o['w'] / 2, o['x'] + o['w'] / 2) for o in O if o.get('y', 0) < h); c0 = 0
    with fine(m), m.use(mat, c):
        for a, b in gaps + [(L, L)]:
            if a - c0 > .02: bx(m, c0, 0, 0, a, h, .018, skip='bd'); qb(m, c0, h, 0, a, h + .015, .01, 'b')
            c0 = b


def band(m, L, O, y0, y1, mat, c=None, d=.012, cap=None):
    """A dado or wainscot along a wall, broken at openings."""
    cuts = sorted({0, L} | {min(L, max(0, o['x'] + s * o['w'] / 2)) for o in O for s in (-1, 1)})
    with fine(m):
        for a, b in zip(cuts, cuts[1:]):
            mid = (a + b) / 2; top = y1; bot = y0
            for o in O:
                if abs(mid - o['x']) < o['w'] / 2:
                    oy = o.get('y', 0)
                    if oy <= y0 + .01: bot = max(bot, oy + o['h'])
                    else: top = min(top, oy)
            if top - bot < .02 or b - a < .01: continue
            m.m(mat, c); m.quad((a, bot, d), (b, bot, d), (b, top, d), (a, top, d), sub=.8)
            if cap and top == y1: m.m(*cap); bx(m, a, y1 - .02, 0, b, y1 + .03, d + .02, skip='b')


def window(m, o, frame='#e8e2d2', cols=2, rows=1, z=-.12, glass='pane', gtint=None, sill=True, trim=True, mat='paint', light=1.2, rng=7, f=.05):
    """A casement or slider in opening `o` of the current wall."""
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; x0, x1 = x - w / 2, x + w / 2
    with fine(m):
        if glass:
            with m.use(glass, gtint): arch.fill(m, o, z)
        with m.use(mat, frame):
            kind = o.get('kind', 'rect'); head = arch.opening(kind, w, h); sp = y + head[0][1]
            bx(m, x0, y, z - .03, x1, y + f, z + .03)
            for a in (x0, x1 - f): bx(m, a, y, z - .03, a + f, sp, z + .03)
            if kind == 'rect': bx(m, x0, y + h - f, z - .03, x1, y + h, z + .03)
            else: m.tube([(x + px * .98, y + py - .02, z) for px, py in head], .035, 5)
            for i in range(1, cols):
                xx = x0 + w * i / cols; top = y + h if kind == 'rect' else y + np.interp(xx - x, [p[0] for p in head[::-1]], [p[1] for p in head[::-1]])
                qb(m, xx - .018, y, z - .02, xx + .018, top, z + .025)
            for j in range(1, rows): yy = y + (sp - y if kind != 'rect' else h) * j / rows; qb(m, x0, yy - .014, z - .015, x1, yy + .014, z + .02)
            if sill and y > .2: bx(m, x0 - .06, y - .035, z, x1 + .06, y + .005, .06, skip='b')
            if trim and kind == 'rect':
                for a in (x0 - .07, x1): bx(m, a, y, 0, a + .07, y + h + .07, .02, skip='b')
                bx(m, x0, y + h, 0, x1, y + h + .07, .02, skip='b')
    if light and hasattr(m, 'light'): fill(m, x, y + h * .55, .6, light * min(2.2, max(.5, w * h / 2.)), rng)


def blinds(m, o, drop=.6, c='#d8ccb0', tilt=.5, z=.03, slat=.05):
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; top = y + h
    with fine(m), m.use('paint', c):
        bx(m, x - w / 2 - .03, top - .04, z - .03, x + w / 2 + .03, top + .02, z + .03)
        n = int(h * drop / (slat * .9)); dy, dz = math.sin(tilt) * slat / 2, math.cos(tilt) * slat / 2
        for i in range(n):
            yy = top - .07 - i * slat * .9; q = [(x - w / 2, yy - dy, z + dz), (x + w / 2, yy - dy, z + dz), (x + w / 2, yy + dy, z - dz), (x - w / 2, yy + dy, z - dz)]
            m.quad(*q, sub=0); m.quad(*q, sub=0, flip=True)
        yb = top - .07 - n * slat * .9; bx(m, x - w / 2, yb - .02, z - .025, x + w / 2, yb + .01, z + .025)
        for s in (-.3, .3): qb(m, x + s * w - .006, yb, z + .028, x + s * w + .006, top, z + .032)


def drapes(m, o, c='#8a6a48', mat='cloth', bot=.05, over=.25, z=.1, closed=0.):
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; top = y + h + .15
    with fine(m):
        with m.use('metal', '#4a3c2c'): m.rod((x - w / 2 - over - .1, top + .02, z), (x + w / 2 + over + .1, top + .02, z), .014, 6)
        with m.use(mat, c):
            for s in (-1, 1):
                cw = .38 + closed * w / 2; e = x + s * (w / 2 + over); n = int(cw / .04) + 4
                G = [[(e - s * cw * i / n, top + (bot - top) * j / 5, z + .035 * math.sin(i * 1.3) + .02 * j / 5) for i in range(n + 1)] for j in range(6)]
                m.sheet(G, (0, 0, 1), both=True)


def slabdoor(m, w=.9, h=2.05, c='#d8d0bc', mat='paint', glass=0, knob='#b89850', panels=2):
    """A door leaf hinged at the origin, running toward +X."""
    with fine(m):
        with m.use(mat, c):
            if glass:
                g0 = h * .55; bx(m, 0, 0, -.022, w, g0, .022); bx(m, 0, h - .14, -.022, w, h, .022); bx(m, 0, g0, -.022, .13, h - .14, .022); bx(m, w - .13, g0, -.022, w, h - .14, .022)
                for i in range(1, glass): xx = .13 + (w - .26) * i / glass; qb(m, xx - .015, g0, -.015, xx + .015, h - .14, .015)
                qb(m, .13, (g0 + h - .14) / 2 - .015, -.015, w - .13, (g0 + h - .14) / 2 + .015, .015)
                with m.use('clear'): m.quad((.13, g0, 0), (w - .13, g0, 0), (w - .13, h - .14, 0), (.13, h - .14, 0))
                rows = [(.2, g0 - .12)]
            else:
                bx(m, 0, 0, -.022, w, h, .022); rows = [(.2, h * .45), (h * .52, h - .15)] if panels else []
            for a, b in rows:
                for s in (-1, 1): bx(m, .13, a, s * .022, w - .13, b, s * .032, skip='b' if s > 0 else 'f')
        with m.use('gold', knob):
            for s in (-1, 1): m.rod((w - .07, 1., s * .02), (w - .07, 1., s * .06), .012, 6); m.ball(w - .07, 1., s * .07, .03, 8)


# ------------------------------------------------------------------ seating
def cushion(m, x0, y0, z0, x1, y1, z1, r=.06): soft(m, x0, y0, z0, x1, y1, z1, r, 2)


def easychair(m, c='#7a8a5a', mat='corduroy', frame='#a88a58', w=.82):
    """A rattan-framed armchair with fat cushions. Seat at 0.45, sitter at the origin."""
    with fine(m):
        hw = w / 2
        with m.use('early_bamboo', frame):
            for s in (-1, 1):
                x = s * hw
                m.tube(spline([(x, 0, .32), (x, .3, .34), (x, .58, .3), (x, .62, .1), (x, .6, -.35), (x, .3, -.38), (x, 0, -.4)], 4), .028, 7)
                m.rod((x, .22, .33), (x, .22, -.38), .022, 6)
                for k in range(4): m.rod((x, .22, .2 - k * .14), (x, .6, .22 - k * .14), .014, 5)
            m.rod((-hw, .22, .32), (hw, .22, .32), .025, 6); m.rod((-hw, .22, -.36), (hw, .22, -.36), .025, 6)
            m.tube(spline([(-hw, .6, -.36), (-hw * .8, .95, -.46), (0, 1.0, -.5), (hw * .8, .95, -.46), (hw, .6, -.36)], 4), .026, 6)
            for k in range(-3, 4): m.rod((k * .1, .22, -.36), (k * .1, .97 - abs(k) * .02, -.48), .012, 5)
        with m.use(mat, c):
            cushion(m, -hw + .03, .26, -.34, hw - .03, .46, .36, .07)
            with m.at(0, .42, -.27, rx=-.22): cushion(m, -hw + .05, 0, -.1, hw - .05, .62, .1, .08)


def sofa(m, w=2.0, c='#8a5a3a', mat='tweed', legs='#4a3020', n=3, throw=None, d=.9):
    """Seat at 0.45; sitters near z = 0.05."""
    with fine(m):
        hw = w / 2; z0, z1 = -d / 2 - .05, d / 2 - .05
        with m.use('wood', legs):
            for sx in (-1, 1):
                for z in (z0 + .08, z1 - .08): m.cyl(sx * (hw - .08), 0, z, .02, .12, 6, .03)
        with m.use(mat, c):
            cushion(m, -hw, .1, z0, hw, .3, z1, .04)
            for s in (-1, 1): cushion(m, s * hw, .1, z0, s * (hw - .18), .62, z1, .07)
            cushion(m, -hw + .1, .25, z0, hw - .1, .85, z0 + .2, .07)
            cw = (w - .36) / n
            for i in range(n):
                a = -hw + .18 + i * cw
                cushion(m, a + .005, .29, z0 + .2, a + cw - .005, .46, z1 + .02, .06)
                with m.at(a + cw / 2, .44, z0 + .27, rx=-.2): cushion(m, -cw / 2 + .01, 0, -.09, cw / 2 - .01, .46, .09, .08)
        if throw:
            with m.use(*throw):
                G = []
                prof = [(z0 - .02, .5), (z0 - .01, .86), (z0 + .1, .9), (z0 + .3, .9), (z0 + .4, .7), (z0 + .42, .5), (z1 - .2, .48), (z1 + .04, .46), (z1 + .06, .25)]
                P = spline(prof, 3)
                for j, (zz, yy) in enumerate(P): G.append([(hw * .1 + i * .07, yy + .012 * math.sin(i * 1.7 + j * .5), zz + .01 * math.sin(i * 1.3)) for i in range(10)])
                m.sheet(G, (0, 1, .3), both=True)


def clubchair(m, c='#1c1a1a', mat='hide', w=.95):
    """A deep leather club chair."""
    with fine(m), m.use(mat, c):
        hw = w / 2
        cushion(m, -hw, .06, -.48, hw, .3, .45, .05); cushion(m, -hw + .2, .28, -.25, hw - .2, .47, .47, .07)
        for s in (-1, 1): cushion(m, s * hw, .06, -.48, s * (hw - .22), .66, .45, .09)
        cushion(m, -hw + .02, .06, -.5, hw - .02, .82, -.24, .1)
        with m.use('chrome', '#999999'):
            for sx in (-1, 1):
                for sz in (-1, 1): bx(m, sx * (hw - .08) - .03, 0, sz * .36 - .03, sx * (hw - .08) + .03, .07, sz * .36 + .03)


def woodchair(m, c='#6a4a30', seat=None, mat='wood'):
    with fine(m), m.use(mat, c):
        for sx in (-1, 1):
            bx(m, sx * .2 - .02, 0, .18, sx * .2 + .02, .44, .22); bx(m, sx * .2 - .02, 0, -.22, sx * .2 + .02, .92, -.18)
            qb(m, sx * .2 - .012, .15, -.2, sx * .2 + .012, .175, .2)
        bx(m, -.23, .42, -.23, .23, .46, .24); bx(m, -.2, .8, -.215, .2, .9, -.185)
        for k in (-1, 0, 1): qb(m, k * .1 - .02, .46, -.21, k * .1 + .02, .8, -.19)
        if seat:
            with m.use(*seat): cushion(m, -.21, .45, -.2, .21, .5, .22, .02)


def armchair_up(m, c='#d8d0c0', mat='linen', w=.8):
    """A loose-covered wing chair."""
    with fine(m), m.use(mat, c):
        hw = w / 2
        cushion(m, -hw, .02, -.42, hw, .32, .4, .03); cushion(m, -hw + .14, .3, -.22, hw - .14, .47, .42, .06)
        for s in (-1, 1): cushion(m, s * hw, .02, -.42, s * (hw - .15), .66, .4, .07); cushion(m, s * hw, .5, -.42, s * (hw - .1), 1.0, -.1, .05)
        with m.at(0, .3, -.3, rx=-.12): cushion(m, -hw + .02, 0, -.12, hw - .02, .85, .1, .08)


def stool(m, h=.75, c='#5a3a2a', mat='hide', leg=('chrome', '#aaaaaa')):
    with fine(m):
        with m.use(mat, c): m.lathe([(0, h - .08), (.17, h - .08), (.19, h - .05), (.18, h - .01), (.12, h), (0, h)], 14)
        with m.use(*leg):
            for i in range(4): a = i * PI / 2 + .78; m.rod((.2 * math.cos(a), 0, .2 * math.sin(a)), (.12 * math.cos(a), h - .08, .12 * math.sin(a)), .013, 5)
            ring(m, 0, h * .38, 0, .17, .01, 12, 4)


def lounger(m, c='#f0ece4', frame='#f4f4f0'):
    """A pool chaise for the `lounge` pose: hips at the origin, feet toward +Z."""
    with fine(m):
        with m.use('paint', frame):
            for s in (-1, 1):
                bx(m, s * .34 - .02, .2, -.75, s * .34 + .02, .25, 1.15)
                for z in (-.7, 1.05): bx(m, s * .34 - .02, 0, z - .02, s * .34 + .02, .22, z + .02)
                m.beam((s * .32, .24, -.15), (s * .32, .85, -.62), .035)
        with m.use('cloth', c):
            cushion(m, -.33, .24, -.2, .33, .34, 1.15, .04)
            with m.at(0, .28, -.18, rx=-.65): cushion(m, -.33, 0, -.05, .33, .85, .06, .04)


# ------------------------------------------------------------------ tables and storage
def table(m, w=1.2, d=.7, h=.75, mat=('wood', '#7a5a40'), top=None, t=.04, leg=.05, inset=.05):
    with fine(m):
        with m.use(*(top or mat)): bx(m, -w / 2, h - t, -d / 2, w / 2, h, d / 2)
        with m.use(*mat):
            for sx in (-1, 1):
                for sz in (-1, 1): x, z = sx * (w / 2 - inset - leg / 2), sz * (d / 2 - inset - leg / 2); bx(m, x - leg / 2, 0, z - leg / 2, x + leg / 2, h - t, z + leg / 2)
            qb(m, -w / 2 + inset, h - t - .08, -d / 2 + inset + .01, w / 2 - inset, h - t, d / 2 - inset - .01, 't')


def rtable(m, r=.4, h=.7, top=('wood', '#7a5a40'), leg=('metal', '#333333'), n=3):
    with fine(m):
        with m.use(*top): m.lathe([(0, h - .03), (r - .01, h - .03), (r, h - .015), (r - .01, h), (0, h)], 20)
        with m.use(*leg):
            for i in range(n): a = i * 2 * PI / n; m.rod((r * .8 * math.cos(a), 0, r * .8 * math.sin(a)), (r * .6 * math.cos(a), h - .03, r * .6 * math.sin(a)), .015, 5)


def cabinet(m, w=1., h=.9, d=.5, mat=('wood', '#7a5a40'), top=None, doors=2, drawers=0, knob='#b89850', y=0, open_=0):
    """Against a wall at z = 0."""
    with fine(m):
        hw = w / 2; kick = .08 if y == 0 else 0
        with m.use(*mat):
            bx(m, -hw, y + kick, 0, hw, y + h - (.03 if top else 0), d - .02, skip='b')
            if kick: qb(m, -hw + .02, 0, 0, hw - .02, kick, d - .08, 'bd')
            yt = y + h - (.04 if top else .01); yb = y + kick + .01
            dh = .16 * drawers
            for i in range(drawers):
                a = yt - (i + 1) * .16; out = open_ * (.3 if i % 2 == 0 else .12)
                if out: qb(m, -hw + .04, a + .02, d - .05, hw - .04, a + .13, d + out, 't')
                bx(m, -hw + .015, a + .008, d - .02 + out, hw - .015, a + .152, d + out, skip='b')
                with m.use('gold', knob): qb(m, -.06, a + .07, d + out, .06, a + .09, d + out + .02, 'b')
            yt -= dh
            if doors and yt - yb > .1:
                dw = w / doors
                for i in range(doors):
                    a = -hw + i * dw
                    bx(m, a + .008, yb, d - .02, a + dw - .008, yt - .008, d, skip='b'); bx(m, a + .07, yb + .07, d, a + dw - .07, yt - .08, d + .008, skip='b')
                    kx = a + (dw - .05 if i % 2 == 0 else .05); ky = yt - .1 if y == 0 else yb + .1
                    with m.use('gold', knob): m.ball(kx, ky, d + .02, .016, 6)
        if top:
            with m.use(*top): bx(m, -hw - .01, y + h - .035, 0, hw + .01, y + h, d + .025, skip='b')


def chest(m, w=1., h=1., d=.48, mat=('wood', '#7a5a40'), n=4, open_=0):
    with fine(m):
        hw = w / 2
        with m.use(*mat):
            bx(m, -hw, .08, 0, hw, h, d - .02, skip='b'); bx(m, -hw - .02, h, 0, hw + .02, h + .03, d + .02, skip='b')
            for sx in (-1, 1): bx(m, sx * (hw - .04) - .03, 0, d - .1, sx * (hw - .04) + .03, .08, d - .04)
            dh = (h - .1) / n
            for i in range(n):
                a = .09 + i * dh; out = open_ * R(m).uniform(.1, .4) if open_ else 0
                if out:
                    qb(m, -hw + .05, a + .02, d - .1, hw - .05, a + dh - .05, d + out, 't')
                    with m.use('cloth', R(m).choice(['#8a4a3a', '#5a6a7a', '#c8c0a8'])): m.ball(0, a + dh - .05, d + out * .5, .15, 8, sy=.4)
                bx(m, -hw + .02, a + .01, d - .02 + out, hw - .02, a + dh - .01, d + out, skip='b')
                with m.use('gold', '#a88848'):
                    for s in (-1, 1): m.ball(s * hw * .5, a + dh / 2, d + out + .015, .018, 6)


def shelfunit(m, w=1., h=1.8, d=.32, n=4, mat=('wood', '#7a5a40'), stuff='mixed', back=True):
    """Open shelves against z = 0, stocked."""
    r = R(m)
    with fine(m):
        hw = w / 2
        with m.use(*mat):
            for s in (-1, 1): bx(m, s * hw - .015, 0, 0, s * hw + .015, h, d)
            if back: qb(m, -hw, 0, 0, hw, h, .012, 'b')
            for i in range(n + 1): y = .06 + (h - .09) * i / n; bx(m, -hw, y, 0, hw, y + .025, d)
        if not stuff: return
        gap = (h - .09) / n
        for i in range(n):
            y = .085 + gap * i; x = -hw + .04
            while x < hw - .15:
                k = stuff if stuff != 'mixed' else r.choice(['books', 'books', 'stack', 'box', 'pot', 'gap', 'records'])
                if k == 'books':
                    L = min(r.uniform(.25, .6), hw - .04 - x); bh = min(gap - .06, r.uniform(.2, .28)); row = r.randrange(4); v0 = 1 - (row + 1) / 4; u = r.random()
                    with m.use('books'): m.quad((x, y, d - .06), (x + L, y, d - .06), (x + L, y + bh, d - .06), (x, y + bh, d - .06), [(u, v0), (u + L / 1.4, v0), (u + L / 1.4, v0 + .25), (u, v0 + .25)])
                    with m.use('matte', '#6a5a48'): qb(m, x, y, .04, x + L, y + bh - .01, d - .062, 'fd')
                    x += L + .02
                elif k == 'records':
                    L = min(r.uniform(.3, .7), hw - .04 - x); bh = min(gap - .04, .31); v0 = r.randrange(4) / 4; u = r.random()
                    with m.use('early_records'): m.quad((x, y, d - .02), (x + L, y, d - .02), (x + L, y + bh, d - .02), (x, y + bh, d - .02), [(u, v0), (u + L / 1.4, v0), (u + L / 1.4, v0 + .25), (u, v0 + .25)])
                    x += L + .01
                elif k == 'stack': bookpile(m, x + .12, y, d / 2, r.randint(2, 5)); x += .28
                elif k == 'box':
                    bw = r.uniform(.18, .3); bh = min(gap - .06, r.uniform(.12, .25))
                    with m.use('matte', r.choice(['#a88860', '#7a6a5a', '#5a6a70', '#8a4a3a'])): bx(m, x, y, .04, x + bw, y + bh, d - .03)
                    x += bw + .03
                elif k == 'pot':
                    with m.use('ceramic', r.choice(['#a85a3a', '#3a6a7a', '#c8b890', '#6a7a4a'])): m.lathe([(0, 0), (.05, 0), (.08, .08), (.05, .16), (.055, .18), (0, .17)], 10, x + .09, y, d / 2)
                    x += .2
                elif k == 'goods':
                    while x < hw - .12: goodsbox(m, x + .06, y, d / 2, .11, min(gap - .05, .2), .1); x += .13
                else: x += .2


def goodsbox(m, x, y, z, w, h, d, i=None, ry=0):
    i = R(m).randrange(64) if i is None else i; r = rect('goods', i)
    with m.at(x, y, z, ry=ry), m.use('early_goods'):
        m.card(0, 0, d / 2, w, h, r)
        e = [(r[0] + .004, r[1] + .004)] * 4
        m.quad((-w / 2, h, d / 2), (w / 2, h, d / 2), (w / 2, h, -d / 2), (-w / 2, h, -d / 2), e, sub=0)
        m.quad((w / 2, 0, d / 2), (w / 2, 0, -d / 2), (w / 2, h, -d / 2), (w / 2, h, d / 2), e, sub=0)
        m.quad((-w / 2, 0, -d / 2), (-w / 2, 0, d / 2), (-w / 2, h, d / 2), (-w / 2, h, -d / 2), e, sub=0)


def bookpile(m, x, y, z, n=3):
    r = R(m)
    for i in range(n):
        t = r.uniform(.025, .05); w, d = r.uniform(.16, .24), r.uniform(.12, .17)
        with m.at(x, y, z, ry=r.uniform(-.4, .4)), m.use('matte', r.choice(['#7a2a24', '#2a4a6a', '#c8a040', '#3a5a3a', '#d8d0c0', '#5a3a5a', '#b85a2a'])): qb(m, -w / 2, 0, -d / 2, w / 2, t, d / 2, 'd')
        y += t


def desk(m, w=1.9, d=.95, h=.77, mat=('wood', '#5a3424'), leather='#2a4a34'):
    """A partner's desk; the user sits at -Z."""
    with fine(m):
        hw, hd = w / 2, d / 2
        with m.use(*mat):
            bx(m, -hw, h - .05, -hd, hw, h, hd); bx(m, -hw + .03, h - .08, -hd + .03, hw - .03, h - .05, hd - .03)
            for s in (-1, 1):
                a, b = sorted((s * (hw - .06), s * (hw - .56)))
                bx(m, a, .08, -hd + .06, b, h - .08, hd - .06); bx(m, a - .02, 0, -hd + .04, b + .02, .08, hd - .04)
                for i in range(3):
                    y = .12 + i * .19; bx(m, a + .03, y, -hd + .045, b - .03, y + .16, -hd + .06, skip='f')
                    with m.use('gold', '#b89850'): qb(m, (a + b) / 2 - .05, y + .07, -hd + .03, (a + b) / 2 + .05, y + .09, -hd + .045)
                bx(m, a + .06, .16, hd - .06, b - .06, h - .16, hd - .045, skip='b')
            bx(m, -hw + .56, .2, hd - .12, hw - .56, h - .08, hd - .08); bx(m, -hw + .64, .28, hd - .08, hw - .64, h - .16, hd - .065, skip='b')
            bx(m, -hw + .56, h - .2, -hd + .06, hw - .56, h - .08, -hd + .1)
        with m.use('hide', leather): qb(m, -hw + .12, h, -hd + .1, hw - .12, h + .004, hd - .1, 'd')


# ------------------------------------------------------------------ lamps
def shade(m, x, y, z, r0, r1, h, c='#c8a070', on=True, seg=14):
    with m.use('lamp' if on else 'cloth', c):
        m.lathe([(r0, 0), (r1, h)], seg, x, y, z); m.lathe([(r1 * .98, h), (r0 * .98, 0)], seg, x, y, z)


def tablelamp(m, x=0, y=0, z=0, s=1., base='#8a5a3a', c='#d8b080', p=1., r=6, lc='#ffb878', light=True):
    with fine(m), m.at(x, y, z, sc=s):
        with m.use('ceramic', base): m.lathe([(0, 0), (.07, 0), (.1, .08), (.09, .16), (.03, .24), (.015, .3)], 12)
        with m.use('gold', '#a08040'): m.cyl(0, .28, 0, .01, .12, 5)
        shade(m, 0, .3, 0, .17, .11, .2, c)
    if light and hasattr(m, 'light'): m.light(x, y + .42 * s, z, lc, p, r)


def floorlamp(m, h=1.55, c='#d8b080', p=1., r=7, lc='#ffb878', kind='shade'):
    with fine(m):
        with m.use('gold', '#8a7040'): m.lathe([(0, 0), (.15, 0), (.14, .03), (.02, .05)], 12); m.cyl(0, 0, 0, .013, h - .2, 6)
        if kind == 'torch':
            with m.use('lamp', c): m.lathe([(.03, h - .25), (.2, h - .05), (.22, h)], 14); m.lathe([(.21, h), (.03, h - .24)], 14)
        else: shade(m, 0, h - .3, 0, .22, .15, .28, c)
    if p and hasattr(m, 'light'): m.light(0, h - .15 if kind != 'torch' else h + .2, 0, lc, p, r)


def desklamp(m, x, y, z, p=.8, r=5):
    """A brass lamp with two amber tulip shades."""
    with fine(m), m.at(x, y, z):
        with m.use('gold', '#b08a40'):
            m.lathe([(0, 0), (.1, 0), (.09, .03), (.03, .08), (.02, .5), (.03, .55), (0, .6)], 10)
            for s in (-1, 1): m.tube(spline([(0, .45, 0), (s * .12, .5, 0), (s * .16, .42, 0)], 4), .01, 5)
        with m.use('glow', '#c87828'):
            for s in (-1, 1): m.lathe([(.07, .3), (.06, .36), (.025, .43)], 10, s * .16, 0, 0); m.lathe([(.025, .43), (.068, .3)], 10, s * .16, 0, 0)
    if p and hasattr(m, 'light'): m.light(x, y + .3, z + .1, '#ffb060', p, r)


def dome(m, x, y, z, r=.18, c='#d8b888', p=1., rng=7, lc='#ffc890'):
    with fine(m):
        with m.use('lamp', c): m.lathe([(0, y - r * .55), (r * .6, y - r * .45), (r, y - .02)], 14, x, 0, z)
        with m.use('gold', '#8a7040'): m.cyl(x, y - .03, z, r * 1.03, .03, 14)
    if p: m.light(x, y - .35, z, lc, p, rng)


def sconce(m, x, y, c='#d8b080', p=.6, r=5, lc='#ffb878'):
    with fine(m):
        with m.use('gold', '#a08040'): bx(m, x - .05, y - .1, 0, x + .05, y + .1, .02, skip='b'); m.rod((x, y - .05, 0), (x, y - .05, .14), .012, 5); m.rod((x, y - .05, .14), (x, y + .05, .14), .012, 5)
        shade(m, x, y + .03, .14, .09, .06, .14, c, seg=10)
    if p: m.light(x, y + .1, .4, lc, p, r)


def studiolamp(m, h=2.2, tilt=.3, p=1.2, r=9, c='#fff0d8'):
    """A film light on a tripod, aimed along +Z."""
    with fine(m):
        with m.use('metal', '#2a2a2a'):
            m.cyl(0, .5, 0, .018, h - .5, 6)
            for i in range(3): a = i * 2.094; m.rod((0, .7, 0), (.5 * math.cos(a), 0, .5 * math.sin(a)), .014, 5)
        with m.at(0, h, 0, rx=tilt):
            with m.at(rx=PI / 2):
                with m.use('metal', '#3a3a3a'): m.lathe([(0, -.25), (.08, -.25), (.1, -.1), (.24, .08), (.25, .1)], 14)
                with m.use('glow', '#a09888'): m.lathe([(.23, .09), (0, -.05)], 14)
    if p and hasattr(m, 'light'): m.light(0, h - .2, .6, c, p, r)


def candle(m, x, y, z, h=.12, r=.03, c='#e8dcc0', jar=None):
    with fine(m):
        if jar:
            with m.use('dimglow', jar): m.cyl(x, y, z, r * 1.3, h, 10)
        else:
            with m.use('wax', c): m.cyl(x, y, z, r, h, 8)
        with m.use('glow', '#ffb050'): m.ball(x, y + h + .025, z, .011, 6, sy=2.)


def candelabra(m, h=1.6, n=5, p=1., r=6):
    with fine(m):
        with m.use('metal', '#2a2420'):
            m.lathe([(0, 0), (.2, 0), (.16, .05), (.04, .15), (.025, h - .3), (.05, h - .2)], 10)
            for i in range(n):
                a = i * 2 * PI / n; m.tube(spline([(0, h - .35, 0), (.15 * math.cos(a), h - .4, .15 * math.sin(a)), (.25 * math.cos(a), h - .22, .25 * math.sin(a))], 3), .012, 5)
        for i in range(n): a = i * 2 * PI / n; candle(m, .25 * math.cos(a), h - .22, .25 * math.sin(a), .2, .02)
    if p and hasattr(m, 'light'): m.light(0, h + .1, 0, '#ffa850', p, r, 'candle')


# ------------------------------------------------------------------ small things
def bottle(m, x, y, z, kind=None, s=1.):
    r = R(m); kind = r.randrange(5) if kind is None else kind
    c, lab, h = [('#3a1a0a', '#d8b040', .27), ('#b8c8c8', '#e8e8e0', .3), ('#2a4a2a', '#e0d8c0', .31), ('#7a4010', '#e8dcc0', .26), ('#6a1010', '#f0e8d8', .28)][kind]
    with fine(m), m.at(x, y, z, sc=s):
        with m.use('gloss', c):
            if kind == 3: soft(m, -.045, 0, -.03, .045, .18, .03, .012, 1); m.cyl(0, .18, 0, .016, .08, 8)
            else: m.lathe([(0, 0), (.038, 0), (.04, h * .62), (.015, h * .8), (.014, h), (0, h)], 10)
        with m.use('matte', lab):
            if kind == 3: qb(m, -.035, .05, .03, .035, .13, .032, 'b')
            else: m.cyl(0, .05, 0, .0415, .09, 10, caps=False)
        with m.use('metal', '#a08850'): m.cyl(0, h - .03 if kind != 3 else .25, 0, .017, .035, 8)


def tumbler(m, x, y, z, fillc=None, h=.1):
    with fine(m):
        with m.use('clear'): m.cyl(x, y, z, .036, h, 10, .04, caps=False)
        if fillc:
            with m.use('gloss', fillc): m.cyl(x, y + .005, z, .034, h * .6, 10, .037)


def bottlerow(m, x0, x1, y, z, n=None):
    n = n or int((x1 - x0) / .13); r = R(m)
    for i in range(n): bottle(m, x0 + (x1 - x0) * (i + .5) / n + r.uniform(-.02, .02), y, z + r.uniform(-.05, .05), s=r.uniform(.9, 1.1))


def can(m, x, y, z, c=None, lying=False):
    c = c or R(m).choice(['#b02020', '#c0c0c0', '#2050a0', '#d0a020', '#308040'])
    with fine(m), m.at(x, y + (.033 if lying else 0), z, ry=R(m).uniform(0, 6), rz=PI / 2 if lying else 0):
        with m.use('metal', c): m.cyl(0, 0, 0, .033, .12, 8)


def papers(m, x, y, z, n=6, spread=.4, kind='page'):
    r = R(m)
    for i in range(n): flatpic(m, 'misc', kind if r.random() < .8 else 'news', x + r.uniform(-spread, spread), y + .004 + i * .002, z + r.uniform(-spread, spread), .21, .28, r.uniform(0, 6.3))


def phone(m, x, y, z, c='#c8b898', ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        with m.use('plastic', c):
            m.extrude_x([(-.11, 0), (.11, 0), (.11, .05), (-.02, .1), (-.11, .1)], -.09, .09)
            soft(m, -.12, .1, -.09, .12, .14, -.03, .015, 1)
            for s in (-1, 1): soft(m, s * .1 - .035, .085, -.1, s * .1 + .035, .13, -.02, .015, 1)
        with m.at(0, .077, .045, rx=-1.2), m.use('early_misc'): m.card(0, -.05, .003, .1, .1, rect('misc', 'keys'))


def wallphone(m, x, y, c='#d8ccb0'):
    with fine(m):
        with m.use('plastic', c): bx(m, x - .06, y - .12, 0, x + .06, y + .12, .06, skip='b'); soft(m, x - .03, y - .12, .06, x + .03, y + .12, .11, .02, 1)
        with m.use('rubber', c): m.tube([(x - .08 * t + .012 * math.cos(t * 90), y - .1 - .45 * math.sin(PI * t), .07 + .012 * math.sin(t * 90)) for t in np.linspace(0, 1, 90)], .005, 4)


def answerer(m, x, y, z, ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        with m.use('plastic', '#3a3632'): m.extrude_x([(-.1, 0), (.1, 0), (.1, .04), (.02, .065), (-.1, .065)], -.12, .12)
        with m.use('gloss', '#111111'): qb(m, -.09, .065, -.08, .03, .068, -.01)
        with m.use('plastic', '#b0a898'):
            for i in range(4): qb(m, -.09 + i * .045, .045, .05, -.055 + i * .045, .062, .08)
        with m.use('glow', '#ff2010'): m.ball(.08, .068, -.05, .008, 6)


def stereo(m, x, y, z, w=.45):
    with fine(m):
        with m.use('metal', '#55555a'): bx(m, x - w / 2, y, z - .15, x + w / 2, y + .13, z + .15)
        pic(m, 'misc', 'stereo', x, y + .065, w - .02, .11, z + .152)


def speaker(m, x, y, z, h=.6, w=.34):
    with fine(m):
        with m.use('wood', '#6a4a30'): bx(m, x - w / 2, y, z - .14, x + w / 2, y + h, z + .14)
        with m.use('cloth', '#2a2622'): qb(m, x - w / 2 + .02, y + .02, z + .14, x + w / 2 - .02, y + h - .02, z + .145, 'b')


def crt(m, w=.6, c='#3a3430', screen='#1a2024', glow=False, wood=True):
    h = w * .78; d = w * .7
    with fine(m):
        with m.use('wood' if wood else 'plastic', c): soft(m, -w / 2, 0, -d / 2, w / 2, h, d / 2, .02, 1); soft(m, -w * .35, h * .12, -d / 2 - .15, w * .35, h * .85, -d / 2 + .02, .04, 1)
        with m.use('plastic', '#151515'): qb(m, -w / 2 + .03, .04, d / 2, w / 2 - .03, h - .04, d / 2 + .005, 'b')
        with m.use('dimglow' if glow else 'window', screen):
            G = [[(-w * .42 + (w * .68) * i / 6, .08 + (h - .16) * j / 5, d / 2 + .008 + .015 * math.sin(PI * i / 6) * math.sin(PI * j / 5)) for i in range(7)] for j in range(6)]
            m.sheet(G, (0, 0, 1))
        with m.use('chrome', '#999999'):
            for k in range(2): m.rod((w * .36, h * (.65 - k * .25), d / 2), (w * .36, h * (.65 - k * .25), d / 2 + .025), .025, 8)


def frame(m, atlas, i, x, y, w, h, fc='#3a2a20', mat='wood', f=.04, z=0, mount=0):
    with fine(m):
        if mount:
            with m.use('matte', '#e8e2d4'): m.card(x, y - h / 2 - mount, z + .012, w + 2 * mount, h + 2 * mount)
        pic(m, atlas, i, x, y, w, h, z + .016)
        W, H = w / 2 + mount, h / 2 + mount
        with m.use(mat, fc):
            bx(m, x - W - f, y - H - f, z, x + W + f, y - H, z + .035, skip='b'); bx(m, x - W - f, y + H, z, x + W + f, y + H + f, z + .035, skip='b')
            bx(m, x - W - f, y - H, z, x - W, y + H, z + .035, skip='b'); bx(m, x + W, y - H, z, x + W + f, y + H, z + .035, skip='b')


def canvas(m, i, x, y, w, h, z=0, d=.04):
    """An unframed stretched canvas."""
    with fine(m):
        with m.use('matte', '#d8d0c0'): qb(m, x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + d, 'bf')
        pic(m, 'canvasart', i, x, y, w, h, z + d)


def rug(m, x, z, w, d, i=0, ry=0, y=.012, fringe=True):
    with m.at(x, y, z, ry=ry), fine(m):
        r = rect('rugs', i, .004)
        with m.use('early_rugs'): m.quad((-w / 2, 0, d / 2), (w / 2, 0, d / 2), (w / 2, 0, -d / 2), (-w / 2, 0, -d / 2), uvs(r), sub=.8)
        with m.use('carpet', '#5a2a24'): qb(m, -w / 2, -y, -d / 2, w / 2, -.001, d / 2, 'td')
        if fringe:
            for s in (-1, 1):
                with m.at(0, -.006, s * d / 2, ry=0 if s < 0 else PI): flatpic(m, 'cut', 'fringe', 0, 0, -.05, w, .1)


def switch(m, x, y=1.2):
    with fine(m), m.use('plastic', '#e0d8c8'): qb(m, x - .035, y - .055, 0, x + .035, y + .055, .008, 'b'); qb(m, x - .006, y - .015, .008, x + .006, y + .015, .02, 'b')


def outlet(m, x, y=.3):
    with fine(m), m.use('plastic', '#d8d0c0'): qb(m, x - .035, y - .055, 0, x + .035, y + .055, .008, 'b')


def cable(m, pts, r=.006, c='#1a1a1a'):
    with fine(m), m.use('rubber', c): m.tube(spline(pts, 5), r, 4)


def clock(m, x, y, r=.16):
    with fine(m):
        with m.use('early_misc'): disc(m, x, y, .04, r, 20, rect('misc', 'clock'))
        with m.use('wood', '#4a3020'): ring(m, x, y, .03, r, .02, 20, 5, 'z')


# ------------------------------------------------------------------ plants
def leafcard(m, cell, base, d, L, W=None, side=None, bend=.3, n=3, tint=1., ctr=None, hang=False):
    """A bent card of foliage from `base` along d."""
    W = W or L; d = nrm(d); base = V(base); r = rect('cut', cell)
    side = nrm(np.cross(d, [0, 1, 0]) if abs(d[1]) < .95 else V(1, 0, 0)) if side is None else nrm(side)
    G, U = [], []
    for j in range(n + 1):
        t = j / n; p = base + d * L * t + V(0, -bend * L * t * t, 0)
        G.append([p - side * W / 2, p + side * W / 2]); v = r[3] - (r[3] - r[1]) * t if hang else r[1] + (r[3] - r[1]) * t
        U.append([(r[0], v), (r[2], v)])
    G = np.array(G); v = G.reshape(-1, 3); c = V(ctr) if ctr is not None else base - V(0, .3, 0)
    nn = nrm(v - c + V(0, .4, 0)); k = np.broadcast_to(np.asarray(tint, float) * np.ones(3), v.shape)
    m.add(v, gridtri(n + 1, 2), nn, np.array(U).reshape(-1, 2), k, 'early_cut')


def pot(m, r=.18, h=.3, c='#a85a3a', mat='matte'):
    with m.use(mat, c): m.lathe([(0, 0), (r * .7, 0), (r, h * .85), (r * 1.08, h * .87), (r * 1.08, h), (r * .95, h), (r * .92, h * .9)], 14)
    with m.use('matte', '#3a2a20'): m.lathe([(r * .93, h * .9), (0, h * .92)], 10)


def plant(m, kind='fern', s=1., potc='#a85a3a', potm='matte'):
    r = R(m)
    with fine(m), m.at(sc=s):
        if kind == 'fern':
            pot(m, .16, .24, potc, potm)
            for i in range(14):
                a = i * 2.4; e = r.uniform(.5, 1.3); leafcard(m, 'fern', (0, .2, 0), (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)), r.uniform(.45, .7), .3, bend=.45, tint=r.uniform(.8, 1.2))
        elif kind == 'rubber':
            pot(m, .2, .34, potc, potm)
            with m.use('bark', '#5a4a3a'): m.tube([(0, .3, 0), (.03, .8, 0), (-.02, 1.3, .02), (0, 1.6, 0)], [.025, .02, .015, .01], 5)
            for i in range(22):
                a = i * 2.4; y = .6 + i * .047; leafcard(m, 'leaf', (0, y, 0), (math.cos(a), r.uniform(.2, .8), math.sin(a)), r.uniform(.25, .36), .2, bend=.25, tint=r.uniform(.8, 1.3), ctr=(0, y - .2, 0))
        elif kind == 'palm':
            pot(m, .24, .4, potc, potm)
            for i in range(11):
                a = i * 2.4; e = r.uniform(.7, 1.35); L = r.uniform(1., 1.6); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
                st = V(0, .35, 0) + d * .5
                with m.use('matte', '#5a6a30'): m.rod((0, .35, 0), st, .012, 4)
                leafcard(m, 'frond', st, d + V(math.cos(a) * .4, 0, math.sin(a) * .4), L * .75, .6, bend=.4, n=4, tint=r.uniform(.8, 1.2), ctr=(0, .6, 0))
        elif kind == 'spider':
            pot(m, .12, .16, potc, potm)
            for i in range(4):
                a = i * PI / 4; leafcard(m, 'spider', (0, .13, 0), (0, 1, .01), .4, .5, side=(math.cos(a), 0, math.sin(a)), bend=0, n=1)
        elif kind == 'flowers':
            with m.use('ceramic', potc): m.lathe([(0, 0), (.06, 0), (.1, .12), (.05, .25), (.07, .3), (0, .28)], 12)
            for i in range(3):
                a = i * PI / 3; leafcard(m, 'flowers', (0, .22, 0), (0, 1, .01), .5, .5, side=(math.cos(a), 0, math.sin(a)), bend=0, n=1)


def hangplant(m, drop=.7, s=1.):
    """Hangs from the origin."""
    r = R(m)
    with fine(m):
        with m.use('cloth', '#c8b898'):
            for i in range(3): a = i * 2.094; m.rod((0, 0, 0), (.15 * s * math.cos(a), -drop, .15 * s * math.sin(a)), .006, 3)
        with m.at(0, -drop - .14 * s, 0): pot(m, .15 * s, .16 * s, '#c8b8a0', 'ceramic')
        for i in range(6):
            a = i * 1.047 + r.uniform(0, .5); o = V(math.cos(a), 0, math.sin(a))
            leafcard(m, 'pothos', o * .13 * s + V(0, -drop + .04, 0), o * .25 + V(0, -1, 0), r.uniform(.5, .9) * s, .45 * s, side=(-o[2], 0, o[0]), bend=0, n=2, hang=True, ctr=(0, -drop - .3, 0), tint=r.uniform(.8, 1.2))
        for i in range(3):
            a = i * 1.047; leafcard(m, 'shrub', (0, -drop - .05, 0), (0, 1, .01), .3 * s, .4 * s, side=(math.cos(a), 0, math.sin(a)), bend=0, n=1)


# ------------------------------------------------------------------ kitchen and bath
def fridge(m, c='#d8ccb0', w=.75, h=1.7, d=.7):
    with fine(m):
        with m.use('enamel', c):
            soft(m, -w / 2, .06, 0, w / 2, h, d - .06, .03, 1); soft(m, -w / 2, .1, d - .07, w / 2, h * .68, d, .025, 1); soft(m, -w / 2, h * .69, d - .07, w / 2, h, d, .025, 1)
        with m.use('chrome', '#aaaaaa'):
            bx(m, w / 2 - .1, h * .5, d, w / 2 - .07, h * .65, d + .04); bx(m, w / 2 - .1, h * .72, d, w / 2 - .07, h * .85, d + .04)
        with m.use('rubber', '#222222'): qb(m, -w / 2 + .03, 0, .05, w / 2 - .03, .08, d - .1)


def counter(m, w=2., d=.62, h=.92, mat=('paint', '#c8b890'), top=('formica', '#c8b088'), sink=None, upper=True, splash=('tile', '#d8ccb0')):
    """Kitchen run against z = 0. sink: x of a basin."""
    with fine(m):
        cabinet(m, w, h, d, mat, top, doors=max(1, round(w / .5)), drawers=1)
        if splash:
            with m.use(*splash): m.quad((-w / 2, h, .01), (w / 2, h, .01), (w / 2, h + .5, .01), (-w / 2, h + .5, .01))
        if sink is not None:
            with m.use('chrome', '#b0b0b0'):
                bx(m, sink - .4, h, .1, sink + .4, h + .008, .55)
                m.tube(spline([(sink, h, .07), (sink, h + .22, .07), (sink, h + .25, .18), (sink, h + .18, .25)], 4), .013, 6)
                for s in (-1, 1): m.cyl(sink + s * .1, h, .07, .02, .06, 8)
            with m.use('metal', '#555555'): qb(m, sink - .34, h + .008, .15, sink - .02, h + .01, .5); qb(m, sink + .02, h + .008, .15, sink + .34, h + .01, .5)
        if upper: cabinet(m, w, .7, .34, mat, None, doors=max(1, round(w / .5)), y=h + .52)


def toilet(m, c='#e8d8c8', lid=True):
    """Back to the wall at z = 0; bowl centre near z = 0.45."""
    with fine(m):
        with m.use('ceramic', c):
            with m.at(0, 0, .45):
                m.lathe([(0, 0), (.11, 0), (.1, .12), (.13, .25), (.19, .36), (.19, .39), (.15, .39), (.1, .3), (0, .26)], 18, sz=1.3)
            bx(m, -.1, .2, .12, .1, .38, .35)
            soft(m, -.24, .4, .02, .24, .78, .22, .03, 2); soft(m, -.255, .78, .01, .255, .82, .235, .015, 1)
        with m.use('gloss', '#3a7a90'):
            with m.at(0, .3, .45): m.lathe([(.11, 0), (0, 0)], 12, sz=1.3)
        with m.use('plastic', c):
            with m.at(0, .4, .46, sc=(1, 1, 1.3)): m.lathe([(.13, 0), (.19, 0), (.19, .02), (.13, .02), (.13, 0)], 18)
            if lid:
                with m.at(0, .62, .26, rx=PI / 2 - .12, sc=(1, 1, 1.25)): m.lathe([(0, 0), (.18, 0), (.18, .02), (0, .025)], 18)
        with m.use('chrome', '#bbbbbb'): qb(m, -.2, .7, .22, -.13, .72, .24)


def basin(m, c='#e8d8c8'):
    with fine(m):
        with m.use('ceramic', c):
            m.lathe([(0, 0), (.12, 0), (.08, .1), (.07, .6), (.1, .7)], 12, 0, 0, .22)
            with m.at(0, .68, .25): m.lathe([(0, 0), (.12, 0), (.26, .12), (.27, .17), (.23, .17), (.18, .08), (0, .05)], 16, sz=.85)
            bx(m, -.25, .8, 0, .25, .95, .06, skip='b')
        with m.use('chrome', '#bbbbbb'):
            m.tube(spline([(0, .85, .08), (0, .95, .1), (0, .93, .2)], 4), .013, 6)
            for s in (-1, 1): m.cyl(s * .1, .85, .09, .02, .05, 8); qb(m, s * .1 - .035, .9, .085, s * .1 + .035, .91, .095)


def mirror(m, x, y, w, h, fc='#8a7040', mat='gold', arch_=False):
    with fine(m):
        if arch_:
            o = dict(x=x, y=y - h / 2, w=w, h=h, kind='round')
            with m.use('early_mirror'): arch.fill(m, o, .02)
            with m.use(mat, fc): m.tube([(x - w / 2, y - h / 2, .02)] + [(x + px, y - h / 2 + py, .02) for px, py in arch.opening('round', w, h)[::-1]] + [(x + w / 2, y - h / 2, .02), (x - w / 2, y - h / 2, .02)], .025, 5)
            return
        with m.use('early_mirror'): m.card(x, y - h / 2, .015, w, h)
        with m.use(mat, fc):
            f = .035
            for a in ((x - w / 2 - f, y - h / 2 - f, x + w / 2 + f, y - h / 2), (x - w / 2 - f, y + h / 2, x + w / 2 + f, y + h / 2 + f), (x - w / 2 - f, y - h / 2, x - w / 2, y + h / 2), (x + w / 2, y - h / 2, x + w / 2 + f, y + h / 2)): bx(m, a[0], a[1], 0, a[2], a[3], .03, skip='b')


def towel(m, x, y, c='#8a6a50', w=.5, L=.6):
    with fine(m):
        with m.use('chrome', '#bbbbbb'):
            m.rod((x - w / 2 - .08, y, .07), (x + w / 2 + .08, y, .07), .01, 6)
            for s in (-1, 1): m.rod((x + s * (w / 2 + .08), y, 0), (x + s * (w / 2 + .08), y, .07), .01, 5)
        with m.use('early_terry', c):
            prof = [(.05, -L * .8), (.05, -.02), (.07, .015), (.09, -.02), (.1, -L * .5), (.1, -L)]
            G = [[(x - w / 2 + w * i / 8, y + py, pz + .012 * math.sin(i * 1.9)) for i in range(9)] for pz, py in prof]
            m.sheet(G, (0, 0, 1), both=True)


def tub(m, L=1.8, W=.85, H=.55, c='#e8dcc8', apron=('tile', '#d8c8b0'), water=True):
    """A built-in bath along X, centred; taps at +X."""
    with fine(m):
        hl, hw, t = L / 2, W / 2, .1
        with m.use(*apron):
            bx(m, -hl, 0, hw - t, hl, H - .04, hw, skip='d'); bx(m, -hl, 0, -hw, hl, H - .04, -hw + t, skip='d')
            for s in (-1, 1): bx(m, s * hl, 0, -hw + t, s * (hl - t), H - .04, hw - t, skip='d')
        with m.use('ceramic', c):
            for a in ((-hl, hw - t - .02, hl, hw + .02), (-hl, -hw, hl, -hw + t + .02), (-hl, -hw, -hl + t + .02, hw), (hl - t - .02, -hw, hl, hw)): soft(m, a[0], H - .06, a[1], a[2], H, a[3], .02, 1)
            i0, i1, j0, j1 = -hl + t, hl - t, -hw + t, hw - t
            m.face([(i0, .08, j0), (i1, .08, j0), (i1, .08, j1), (i0, .08, j1)], (0, 1, 0))
            m.face([(i0, .08, j0 + .005), (i1, .08, j0 + .005), (i1, H - .05, j0 + .005), (i0, H - .05, j0 + .005)], (0, 0, 1))
            m.face([(i0, .08, j1 - .005), (i1, .08, j1 - .005), (i1, H - .05, j1 - .005), (i0, H - .05, j1 - .005)], (0, 0, -1))
            m.face([(i0 + .005, .08, j0), (i0 + .005, .08, j1), (i0 + .005, H - .05, j1), (i0 + .005, H - .05, j0)], (1, 0, 0))
            m.face([(i1 - .005, .08, j0), (i1 - .005, .08, j1), (i1 - .005, H - .05, j1), (i1 - .005, H - .05, j0)], (-1, 0, 0))
        with m.use('chrome', '#bbbbbb'):
            m.rod((hl - t, H - .15, 0), (hl - t - .12, H - .17, 0), .02, 8)
            for s in (-1, 1): m.rod((hl - t, H - .1, s * .12), (hl - t - .05, H - .1, s * .12), .025, 8)
        if water:
            with m.use('gloss', '#5a6a68'): m.quad((i0, .36, j1), (i1, .36, j1), (i1, .36, j0), (i0, .36, j0))


def bed(m, w=1.5, L=2.05, h=.55, cover=('early_serape', None), sheet='#d8d0c0', head=('wood', '#5a3a28'), mess=1.):
    """Head against z = 0, running toward +Z."""
    r = R(m)
    with fine(m):
        hw = w / 2
        with m.use(*head):
            bx(m, -hw - .03, .15, .05, hw + .03, .32, L, ); bx(m, -hw - .06, 0, 0, hw + .06, 1.1, .06)
            for s in (-1, 1): bx(m, s * (hw + .04) - .04, 0, -.0, s * (hw + .04) + .04, 1.2, .08); bx(m, s * (hw) - .04, 0, L - .06, s * hw + .04, .3, L)
            for i in range(5): x = -hw + .1 + i * (w - .2) / 4; qb(m, x - .1, .65, .06, x + .1, 1.0, .075, 'b')
        with m.use('linen', sheet): soft(m, -hw, .3, .07, hw, h, L - .02, .06, 2)
        with m.use('linen', '#e8e2d6'):
            for s in ((-1, 1) if w > 1.2 else (0,)): PR.pillowform(m, s * w / 4, h + .07, .32, .62, .16, .4, rx=.15, ry=r.uniform(-.1, .1), seed=int(s + 3))
        with m.use(*cover):
            nx, nz = 22, 20; G = []
            for j in range(nz + 1):
                z = .6 + (L + .25 - .6) * j / nz; row = []
                for i in range(nx + 1):
                    x = -hw - .25 + (w + .5) * i / nx; ox = max(0, abs(x) - hw + .03); oz = max(0, z - L + .05); o = max(ox, oz)
                    f = float(PR.rumple(np.array(x), np.array(z), 4, .6)) * .035 * mess
                    y = h + .03 + f + .02 * math.sin(j * .9) * mess - o * 1.3
                    row.append((math.copysign(min(abs(x), hw + .02 + ox * .15), x), max(.12, y), min(z, L + .01 + oz * .15)))
                G.append(row)
            m.sheet(G, lambda c: c - V(0, 0, L / 2), both=True)


def clutter(m, x0, z0, x1, z1, n=20, kinds=('paper', 'can', 'book', 'cloth', 'box')):
    """Things strewn over a floor."""
    r = R(m)
    with fine(m):
        for _ in range(n):
            x, z, k = r.uniform(x0, x1), r.uniform(z0, z1), r.choice(kinds)
            if k == 'paper': flatpic(m, 'misc', r.choice(['page', 'page', 'news', 0, 1, 2]), x, r.uniform(.006, .02), z, .21, .28, r.uniform(0, 6.3))
            elif k == 'can': can(m, x, 0, z, lying=r.random() < .7)
            elif k == 'book':
                with m.at(x, 0, z, ry=r.uniform(0, 6)), m.use('matte', r.choice(['#7a2a24', '#2a4a6a', '#c8a040', '#3a5a3a', '#d8d0c0'])): qb(m, -.08, 0, -.11, .08, .035, .11, 'd')
            elif k == 'cloth':
                with m.use('cloth', r.choice(['#7a5a4a', '#5a6a7a', '#a89878', '#6a7a5a', '#8a3a3a'])): PR.heapof(m, x, .04, z, r.uniform(.3, .5), .1, r.uniform(.25, .4), ry=r.uniform(0, 3), seed=r.randrange(99))
            elif k == 'box':
                with m.at(x, 0, z, ry=r.uniform(0, 6)), m.use('matte', '#a88860'): bx(m, -.15, 0, -.12, .15, .18, .12, skip='d')
            elif k == 'record':
                with m.use('gloss', '#111111'): m.cyl(x, .005, z, .15, .004, 14)
                with m.use('matte', '#c04030'): m.cyl(x, .009, z, .05, .002, 8)


def trophy(m, x, y, z, s=1., kind=0):
    with fine(m), m.at(x, y, z, sc=s):
        with m.use('wood', '#3a2418'): bx(m, -.06, 0, -.06, .06, .07, .06)
        with m.use('gold', '#c8a040'):
            if kind == 0: m.lathe([(0, .07), (.04, .07), (.012, .12), (.012, .17), (.06, .22), (.075, .32), (.065, .32), (0, .24)], 12)
            elif kind == 1: m.lathe([(0, .07), (.03, .07), (.015, .2), (.03, .26), (.015, .3)], 8); m.ball(0, .33, 0, .03, 8)
            else: m.cyl(0, .07, 0, .015, .12, 6); m.ball(0, .25, 0, .07, 10)


def interior(name, b, H, seed=1, sub=.5, **meta):
    s = Set(name, seed); s.meta.update(bounds=list(b), H=H, vb=[[b[0], 0, b[1]], [b[2], H, b[3]]], **meta); s.sub = sub; return s


# ------------------------------------------------------------------ economy
ALIAS = dict(plastic='gloss', ceramic='gloss', enamel='gloss', rubber='matte', cloth='linen', chrome='metal', wax='matte')


def fold(s, alias=None):
    """Merges near-identical plain finishes so that a set draws with fewer materials."""
    alias = {**ALIAS, **(alias or {})}
    def go(g, sf):
        for a, b in alias.items():
            if a not in g or a == b: continue
            off = len(g.setdefault(b, []))
            for (m, i), v in list(sf.items()):
                if m == a: sf[(b, i + off)] = v; del sf[(m, i)]
            g[b] += g.pop(a)
    go(s.g, s.soft)
    for g, sf in getattr(s, 'parts', {}).values(): go(g, sf)
    return s


@contextlib.contextmanager
def variant(s, tag, keep=True):
    """Like s.part, but lights asked for inside belong to the tag and props are tagged too."""
    L0, P0 = s.light, s.prop
    s.light = lambda x, y, z, color='#ffb070', power=1.0, rng=8, kind='lamp', ch=1, bake=None: tlight(s, tag, x, y, z, color, power, rng, kind) if kind != 'fill' else None
    s.prop = lambda name, x, y, z, ry=0, sc=1, **k: P0(name, x, y, z, ry, sc, **{**k, 'tag': tag})
    n0 = len(s.cols)
    try:
        with s.part(tag): yield s
    finally:
        del s.light, s.prop
        if not keep: del s.cols[n0:]
