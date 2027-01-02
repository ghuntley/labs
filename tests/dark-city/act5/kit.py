"""Hero pieces of act 5's sets, modelled in Blender with occlusion traced per vertex.
   blender -b --python kit.py [-- preview] [names...]
Writes assets/act5/kit.bin, read by js/acts/act5/lib/kit.js. Y up, fronts toward +Z, walls at z = 0.
The modelling helpers are those of ../act6/bl.py."""
import os, sys, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../act6'))
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector, noise as mnoise
from src import Meshes, WORK
from bl import *

SLOTS = ['main', 'iron', 'glow', 'bulb', 'brass', 'wood', 'cloth', 'glass', 'cap', 'label', 'dark', 'trim']
M = Meshes(); OBJS = {}; SIZE = {}
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
only = [a for a in args if a != 'preview']
PIECES = []


def piece(dist=.3, ground=None, wall=False, sharp=40, rays=20, low=True):
    def deco(fn): PIECES.append((fn, dict(dist=dist, ground=ground, wall=wall, sharp=sharp, rays=rays, low=low))); return fn
    return deco


def S(hi, a, b): return a if hi else b


def ring(m, R, r, seg=24, k=6, y=0.):
    a = np.linspace(-PI / 2, 1.5 * PI, k + 1); m.lathe(np.c_[R + r * np.cos(a), y + r * np.sin(a)], seg)


def bolt(m, p, n, r=.012, hi=True):
    if not hi: return
    with m.at(frame(p, n)): m.lathe([(r * 1.3, 0), (r * 1.3, r * .2), (r, r * .2), (r, r * .8), (r * .8, r), (0, r)], 6)


def flange(m, p, n, r, hi, bolts=8, t=None):
    """A pair of bolted flanges on a pipe of radius r."""
    t = t or r * .28; R = r * 1.55; k = S(hi, 24, 10)
    with m.at(frame(p, n)):
        m.lathe([(r, -t * 2.2), (r * 1.12, -t), (R * .97, -t), (R, -t * .8), (R, -t * .15), (R * .96, 0), (R, t * .15), (R, t * .8), (R * .97, t), (r * 1.12, t), (r, t * 2.2)] if hi else [(r, -t), (R, -t), (R, t), (r, t)], k)
        for i in range(bolts):
            a = (i + .5) / bolts * TAU; q = (r + R) / 2 + r * .04
            for s in (-1, 1): bolt(m, (q * math.cos(a), s * t, q * math.sin(a)), (0, s, 0), r * .11, hi)


def rrect(w, h, r, n=4):
    """Rounded rectangle centred on the origin."""
    out = []
    for cx, cy, a in ((w / 2 - r, -h / 2 + r, -PI / 2), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2), (-w / 2 + r, -h / 2 + r, PI)):
        out += list(arc(cx, cy, r, a, a + PI / 2, n))
    return np.array(out)


def moulding(m, w, h, prof, z=0., c=(0, 0)):
    """A mitred frame round a w by h rectangle. prof: [(inward, out)] from the outside in."""
    P = np.asarray(prof, float); G = []
    for d, o in P:
        x, y = w / 2 - d, h / 2 - d
        G.append([(c[0] + sx * x, c[1] + sy * y, z + o) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))])
    m.grid(np.array(G))


def quad(m, x0, y0, x1, y1, z=0., uv=None):
    uv = np.array(uv if uv is not None else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    m.add([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], uv)


def nz(p, f=1., seed=0): return mnoise.noise(Vector((p[0] * f + seed * 7.1, p[1] * f + seed * 3.3, p[2] * f)))


# ---------------------------------------------------------------- lamps
def shade_profile(R=.3, n=10):
    """An industrial reflector: a narrow neck swelling into a broad bell."""
    t = np.linspace(0, 1, n)
    r = R * (1 - .78 * t ** .85); h = R * (.62 * (1 - (1 - t) ** 1.9))
    return np.c_[r, h]


@piece(.15)
def shade(m, hi):
    """Spun-steel enamelled shade, radius .3, rim at y = 0, top of the gallery at y = .3."""
    k = S(hi, 32, 14); P = shade_profile(.3, S(hi, 10, 5)); top = P[-1]
    m.use('main'); m.lathe(P, k)
    if hi: ring(m, .3, .006, k, 6, .002)
    m.use('glow'); m.lathe((P - [.004, .004])[::-1], k)
    m.use('iron')
    r, y = top
    m.lathe([(r * 1.05, y - .01), (r * 1.12, y), (r * 1.12, y + .03), (r * .9, y + .045), (r * .85, y + .07), (r * .5, y + .09), (.024, y + .095), (.024, .3), (0, .3)] if hi else [(r, y), (r, y + .06), (.024, .3)], S(hi, 20, 8))
    if hi:
        for i in range(3):
            a = i / 3 * TAU; bolt(m, (r * 1.1 * math.cos(a), y + .015, r * 1.1 * math.sin(a)), (math.cos(a), 0, math.sin(a)), .007)
    m.use('bulb')
    b = spline([(.0, -.03), (.03, -.022), (.05, .005), (.052, .035), (.036, .075), (.02, .1), (.018, .13)], S(hi, 3, 1))
    m.lathe(np.c_[np.maximum(b[:, 0], 0), b[:, 1]], S(hi, 16, 8))
    m.use('brass'); m.lathe([(.02, .125), (.026, .13), (.026, .19)], 8)


@piece(.2, wall=True)
def neck(m, hi):
    """Gooseneck bracket: from a rose on the wall to the top of a shade .7 out and .3 above the rim."""
    m.use('iron'); k = S(hi, 12, 6)
    with m.at(move(0, .42, 0)):
        m.lathe([(.075, 0), (.075, .012), (.06, .02), (.035, .035), (.03, .06), (.02, .065)], S(hi, 20, 8), axis='z')
        for i in range(4): a = i / 4 * TAU + .78; bolt(m, (.058 * math.cos(a), .058 * math.sin(a), .018), (0, 0, 1), .007, hi)
    path = spline([(0, .42, .05), (0, .5, .16), (0, .62, .36), (0, .63, .55), (0, .52, .68), (0, .3, .7)], S(hi, 6, 2))
    m.tube(path, .017, k)
    # a stay beneath, from a second fixing on the wall
    m.tube(spline([(0, .2, 0), (0, .24, .14), (0, .38, .26), (0, .6, .36)], S(hi, 4, 1)), .009, 6)
    with m.at(move(0, .2, 0)): m.lathe([(.035, 0), (.035, .01), (.012, .02)], 10, axis='z')
    if hi:
        with m.at(move(0, .33, .7)): m.lathe([(.017, -.03), (.026, -.02), (.026, .02), (.017, .03)], 10)


@piece(.15)
def lantern(m, hi):
    """Six-sided carriage lantern, .95 tall, light at y = .35."""
    H6 = lambda r, y: np.array([(r * math.sin(i / 6 * TAU), y, r * math.cos(i / 6 * TAU)) for i in range(7)])
    m.use('iron')
    m.lathe([(0, -.06), (.02, -.04), (.03, 0), (.05, .03), (.04, .05), (.1, .1), (.15, .13), (.15, .16), (.13, .16)], 6)
    m.lathe([(.19, .55), (.25, .55), (.25, .575), (.22, .59), (.2, .62), (.13, .68), (.08, .72), (.07, .78), (.09, .79), (.09, .81), (.04, .84), (.05, .87), (.03, .9), (0, .97)] if hi else [(.25, .55), (.1, .72), (0, .95)], 6)
    lo, up = H6(.14, .15), H6(.205, .56)
    for i in range(6):
        m.beam(lo[i], up[i], .018, .018, c=.004 if hi else 0)
        if hi:
            a, b = lerp(lo[i], up[i], .72), lerp(lo[i + 1], up[i + 1], .72); m.beam(a, b, .01, .012)
    m.use('glow')
    rows = S(hi, 6, 1)
    G = np.array([H6(lerp(.135, .2, t), lerp(.16, .55, t)) for t in np.linspace(0, 1, rows + 1)])
    m.grid(G)


@piece(.15, wall=True)
def bracket(m, hi):
    """Scrolled wall bracket reaching .3 out at y = 0."""
    m.use('iron')
    m.prism(rrect(.09, .26, .04) + [0, -.06], 0, .015, bev=.004 if hi else 0)
    m.beam((0, 0, .01), (0, 0, .32), .025, .03, c=.005)
    m.bar(np.array([(0, -.17 + .16 * math.sin(a), .25 - .24 * math.cos(a)) for a in np.linspace(0, PI / 2, S(hi, 10, 3))]), .018, .01, up=(1, 0, 0))
    if hi: m.bar(np.array([(0, y, z) for z, y in scroll(.075, -.06, .045, PI / 2, 1.4, 1, 20)]), .012, .008, up=(1, 0, 0))


@piece(.1, wall=True)
def bulkhead(m, hi):
    """Caged oval bulkhead lamp."""
    m.use('iron'); o = rrect(.2, .32, .1, S(hi, 6, 3))
    m.prism(o, 0, .04, bev=.008 if hi else 0)
    for y in (-.08, 0, .08):
        w = .085 if y == 0 else .075
        m.tube(np.array([(w * math.cos(a), y, .04 + .1 * math.sin(a)) for a in np.linspace(0, PI, S(hi, 10, 5))]), .006, 5)
    m.tube(np.array([(0, .14 * math.cos(a), .04 + .105 * math.sin(a)) for a in np.linspace(0, PI, S(hi, 12, 5))]), .006, 5)
    m.use('glow'); m.ball((0, 0, .04), .08, S(hi, 16, 8), (1, 1.7, 1.1))


# ---------------------------------------------------------------- pipework
@piece(.3, ground=0, wall=True)
def standpipe(m, hi):
    """Cast-iron riser turning into the wall: h 1.25, out .3, r .085."""
    r, h, out = .085, 1.25, .3; k = S(hi, 24, 10); b = .16
    m.use('main')
    path = [(0, -.05, out), (0, .5, out)] + [(0, h - b + b * math.sin(a), out - b + b * math.cos(a)) for a in np.linspace(0, PI / 2, S(hi, 10, 4))] + [(0, h, -.05)]
    m.tube(path, r, k, caps=False)
    flange(m, (0, h - b - .06, out), (0, 1, 0), r, hi)
    flange(m, (0, .12, out), (0, 1, 0), r, hi)
    with m.at(move(0, h, 0)): m.lathe([(r * 1.9, 0), (r * 1.9, .025), (r * 1.8, .035), (r * 1.2, .04), (r, .08)], k, axis='z')
    for i in range(6): a = i / 6 * TAU; bolt(m, (r * 1.55 * math.cos(a), h + r * 1.55 * math.sin(a), .035), (0, 0, 1), .011, hi)
    m.use('iron')
    with m.at(move(0, .62, out)): m.lathe([(r, -.03), (r + .01, -.03), (r + .01, .03), (r, .03)], k)
    m.beam((0, .62, 0), (0, .62, out - r), .012, .05)
    m.box((-.07, .57, 0), (.07, .67, .012), .003)
    if hi:
        for s in (-1, 1): bolt(m, (s * .05, .62, .012), (0, 0, 1), .01)
        # a drain cock
        with m.at(move(0, .38, out + r - .01)):
            m.use('brass'); m.lathe([(.022, 0), (.022, .03), (.016, .035), (.016, .08), (0, .085)], 10, axis='z')
            m.cyl((0, 0, .06), (0, .05, .06), .006, 6); m.beam((-.04, .05, .06), (.04, .05, .06), .012, .012)


@piece(.2)
def valve(m, hi):
    """Hand wheel of radius .16 facing +Z on a bonnet reaching back .2."""
    k = S(hi, 32, 12)
    m.use('main')
    with m.at(rot('x', PI / 2)):
        ring(m, .16, .016, k, S(hi, 8, 4))
        m.lathe([(0, -.03), (.03, -.03), (.035, 0), (.03, .025), (0, .025)], 12)
        for i in range(5):
            a = i / 5 * TAU; c, s = math.cos(a), math.sin(a)
            m.tube(spline([(c * .03, -.01, s * .03), (c * .09, -.02, s * .09), (c * .155, 0, s * .155)], 3), .011, S(hi, 6, 4))
        bolt(m, (0, .025, 0), (0, 1, 0), .016, hi)
    m.use('iron')
    m.lathe([(.07, -.2), (.07, -.17), (.05, -.16), (.04, -.1), (.02, -.08), (.012, -.08), (.012, -.02)], S(hi, 16, 8), axis='z')


@piece(.4)
def collar(m, hi):
    """Flanged joint for a pipe of radius 1 along Y."""
    m.use('main'); flange(m, (0, 0, 0), (0, 1, 0), 1., hi, 12, .16)


@piece(.15, wall=True)
def fusebox(m, hi):
    """Cast switch box with a lever, centred on the wall."""
    m.use('main'); m.box((-.2, -.26, 0), (.2, .26, .15), .015 if hi else 0, seg=2)
    m.box((-.17, -.23, .15), (.17, .23, .17), .008 if hi else 0)
    m.use('iron')
    for y in (-.15, .15): m.cyl((-.185, y - .04, .16), (-.185, y + .04, .16), .012, 8)
    m.cyl((.2, 0, .08), (.24, 0, .08), .03, 10); m.beam((.235, 0, .08), (.235, .2, .16), .015, .025)
    m.use('dark'); m.cyl((.235, .2, .16), (.31, .2, .16), .016, 8)
    m.use('brass'); m.box((-.07, .08, .17), (.07, .14, .174))
    m.use('iron'); m.box((.11, -.05, .17), (.14, .05, .19), .004)
    for x in (-.1, 0, .1): m.cyl((x, .26, .07), (x, .31, .07), .025, 8)


# ---------------------------------------------------------------- timber
def hewn(m, w, d, L, hi, seed=1):
    """A hand-hewn baulk along +Y, its arrises knocked about."""
    rng = np.random.default_rng(seed); c = min(w, d) * .08
    x, z = w / 2, d / 2
    sec = np.array([(-x + c, z), (x - c, z), (x, z - c), (x, -z + c), (x - c, -z), (-x + c, -z), (-x, -z + c), (-x, z - c)])
    if hi:  # split the broad faces
        pts = []
        for i in range(8):
            a, b = sec[i], sec[(i + 1) % 8]; n = 4 if i % 2 == 0 else 1
            pts += [lerp(a, b, t) for t in np.arange(n) / n]
        sec = np.array(pts)
    sec = np.vstack([sec, sec[:1]])
    rows = max(2, int(L / S(hi, .12, 1.)))
    G = np.zeros((rows + 1, len(sec), 3)); ph = rng.random(3) * 6
    for j in range(rows + 1):
        y = L * j / rows
        for i, (px, pz) in enumerate(sec):
            p = (px, y, pz); n = nz(p, 3, seed) * .006 + nz(p, 11, seed) * .0025
            edge = min(abs(abs(px) - x), 1) + abs(abs(pz) - z)
            chip = max(0, nz(p, 5, seed + 9) - .25) * .05 if edge < c * 1.5 else 0
            q = np.array([px, pz]); l = np.linalg.norm(q); q = q * (1 + (n - chip) / l)
            G[j, i] = (q[0] + .004 * math.sin(y * 1.3 + ph[0]), y, q[1])
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sec, axis=0), axis=1))] + ph[1]
    uv = np.stack(np.meshgrid(u, np.linspace(0, L, rows + 1) + ph[2]), -1)
    m.grid(G, uv)
    for j, rev in ((0, True), (rows, False)):
        f = list(range(len(sec) - 1)); m.add(G[j, :-1], [f[::-1] if rev else f], G[j, :-1][:, [0, 2]])


@piece(.3, ground=0)
def post(m, hi):
    """The timber John watches from: .3 by .2, 4.1 tall, strapped with iron."""
    m.use('wood')
    with m.at(move(0, -.1, 0)): hewn(m, .3, .2, 4.2, hi, 3)
    m.use('iron')
    for y in (.5, 2.6):
        o = rrect(.312, .212, .015, 2)
        G = np.array([[(px, y + dy, -pz) for px, pz in np.vstack([o, o[:1]])] for dy in (0, .07)])
        m.grid(G)
        for s in (-1, 1): bolt(m, (s * .08, y + .035, .106), (0, 0, 1), .014, hi); bolt(m, (s * .08, y + .035, -.106), (0, 0, -1), .014, hi)
    for y, x in ((1.0, .05), (2.2, -.06)):
        m.box((x - .035, y - .035, .098), (x + .035, y + .035, .106)); bolt(m, (x, y, .106), (0, 0, 1), .018, hi)
        m.box((x - .035, y - .035, -.106), (x + .035, y + .035, -.098)); bolt(m, (x, y, -.106), (0, 0, -1), .018, hi)
    if hi:  # an old hook
        m.tube(spline([(-.15, 1.9, 0), (-.2, 1.9, 0), (-.23, 1.93, 0), (-.23, 1.98, 0)], 3), .008, 6)


@piece(.2, low=False)
def baulk(m, hi):
    """A hewn timber .2 square and 2 long, for stretching."""
    m.use('wood'); hewn(m, .2, .2, 2., hi, 5)


def case(m, hi, seed, w=.8, h=.7, d=.62):
    """Packing case of separate boards, battened and braced."""
    rng = np.random.default_rng(seed); t, b = .018, .075
    def board(lo, hi_, along):
        lo, hi_ = np.array(lo, float), np.array(hi_, float); n0 = len(m.f)
        m.slab(lo, hi_, .004 if hi else 0, axis=along)
        off = rng.random(2) * 3
        for i in range(n0, len(m.uv)): m.uv[i] = [(u + off[0], v + off[1]) for u, v in m.uv[i]]
    m.use('dark'); m.slab((-w / 2 + t * 2, .01, -d / 2 + t * 2), (w / 2 - t * 2, h - t * 2, d / 2 - t * 2))
    m.use('wood')
    for q in range(4):
        W, D = (w, d) if q % 2 == 0 else (d, w)
        with m.at(rot('y', q * PI / 2)):
            zf = D / 2 - t; n = 5
            if hi:
                for i in range(n):
                    y0 = h * i / n; board((-W / 2 + t, y0 + .003, zf - t), (W / 2 - t, y0 + h / n - .003, zf + rng.uniform(-.002, .002)), 0)
            else: board((-W / 2 + t, 0, zf - t), (W / 2 - t, h, zf), 0)
            for s in (-1, 1): board((s * (W / 2 - t) - (b if s > 0 else 0), 0, zf), (s * (W / 2 - t) + (b if s < 0 else 0), h, zf + t), 1)
            for y in (0, h - b): board((-W / 2 + t + b, y, zf), (W / 2 - t - b, y + b, zf + t), 0)
            if hi: m.bar([(-W / 2 + t + b, b, zf + t / 2), (W / 2 - t - b, h - b, zf + t / 2)], b * .9, t, up=(0, 0, 1))
            m.use('iron')
            for s in (-1, 1):
                for y in (.04, h / 2, h - .04):
                    if hi: m.stud((s * (W / 2 - t - b / 2), y, zf + t), (0, 0, 1), .007)
            m.use('wood')
    n = 4 if hi else 1
    for i in range(n): z0 = -d / 2 + t + (d - 2 * t) * i / n; board((-w / 2 + t, h - 2 * t, z0 + .002), (w / 2 - t, h - t, z0 + (d - 2 * t) / n - .002), 0)
    for s in (-1, 1): board((s * (w / 2 - .12) - b / 2, h - t, -d / 2 + .03), (s * (w / 2 - .12) + b / 2, h, d / 2 - .03), 2)


piece(.2, ground=0)(lambda m, hi: case(m, hi, 1)); PIECES[-1][0].__name__ = 'case'
piece(.2, ground=0)(lambda m, hi: case(m, hi, 2)); PIECES[-1][0].__name__ = 'case2'


# ---------------------------------------------------------------- joinery
def leaf(m, hi, w, h, rows, cols=2, stile=.13, knob=1):
    """A door leaf centred on x, face at z = 0, with fielded panels inside moulded frames."""
    m.use('main'); rec = .022
    m.box((-w / 2, 0, -.06), (w / 2, h, -rec), 0)
    bev = .004 if hi else 0
    # stiles and rails
    m.box((-w / 2, 0, -rec), (-w / 2 + stile, h, 0), bev); m.box((w / 2 - stile, 0, -rec), (w / 2, h, 0), bev)
    inner = w - 2 * stile; munt = stile * .8; pw = (inner - munt * (cols - 1)) / cols
    for c in range(1, cols): x = -w / 2 + stile + c * (pw + munt) - munt; m.box((x, 0, -rec), (x + munt, h, 0), bev)
    rails = [(.0, rows[0][0] * h)] + [(rows[i][1] * h, rows[i + 1][0] * h) for i in range(len(rows) - 1)] + [(rows[-1][1] * h, h)]
    for a, b in rails: m.box((-w / 2 + stile - .002, a, -rec), (w / 2 - stile + .002, b, -.001), bev)
    for a, b in rows:
        for c in range(cols):
            cx = -w / 2 + stile + c * (pw + munt) + pw / 2; cy = (a + b) / 2 * h; ph = (b - a) * h
            if hi:
                moulding(m, pw + .01, ph + .01, [(0, .0), (.008, .012), (.02, .014), (.03, .004), (.036, .006), (.045, -.004), (.05, -rec)], 0, (cx, cy))
                moulding(m, pw - .08, ph - .08, [(0, -rec), (.012, -rec), (.06, -.006), (.07, -.004), (.075, -.004)], 0, (cx, cy))
                quad(m, cx - pw / 2 + .115, cy - ph / 2 + .115, cx + pw / 2 - .115, cy + ph / 2 - .115, -.004)
            else: m.box((cx - pw / 2 + .05, cy - ph / 2 + .05, -rec), (cx + pw / 2 - .05, cy + ph / 2 - .05, -.004), .02)
    if knob:
        m.use('brass'); x = knob * (w / 2 - stile / 2); y = min(1.02, h * .45)
        with m.at(move(x, y, 0)):
            m.prism(rrect(.06, .24, .025, 3), 0, .008, bev=.003 if hi else 0)
            m.lathe([(.025, .008), (.012, .02), (.011, .04), (.028, .055), (.032, .068), (.024, .082), (0, .086)] if hi else [(.012, 0), (.03, .06), (0, .085)], S(hi, 16, 6), axis='z')
            m.use('dark'); quad(m, -.006, -.09, .006, -.065, .0085)


piece(.15)(lambda m, hi: leaf(m, hi, 1.0, 2.4, [(.1, .38), (.46, .74), (.8, .94)])); PIECES[-1][0].__name__ = 'leaf'
piece(.2)(lambda m, hi: leaf(m, hi, 1.5, 3.4, [(.07, .27), (.33, .53), (.58, .76), (.81, .95)], stile=.17)); PIECES[-1][0].__name__ = 'gate'


@piece(.15)
def crosslight(m, hi):
    """A low half-glazed door 1.6 by 2.0: a margined light crossed in its middle pane over a fielded panel. Face at z = 0."""
    w, h, st, t = 1.6, 2.0, .14, .06; y0, y1 = .62, h - st; bev = .005 if hi else 0
    m.use('main')
    for s in (-1, 1): m.box((s * w / 2, 0, -t), (s * (w / 2 - st), h, 0), bev)
    m.box((-w / 2 + st, y1, -t), (w / 2 - st, h, 0), bev); m.box((-w / 2 + st, y0 - .16, -t), (w / 2 - st, y0, 0), bev)
    m.box((-w / 2 + st, 0, -t), (w / 2 - st, .1, 0), bev)
    pw, ph, cy = w - 2 * st, y0 - .16 - .1, (.1 + y0 - .16) / 2
    m.box((-pw / 2, .1, -t), (pw / 2, y0 - .16, -.03))
    moulding(m, pw + .01, ph + .01, [(0, 0), (.01, .014), (.025, .016), (.04, 0), (.055, -.03)], 0, (0, cy))
    moulding(m, pw - .1, ph - .1, [(0, -.03), (.015, -.03), (.06, -.008), (.07, -.006)], 0, (0, cy))
    quad(m, -pw / 2 + .12, cy - ph / 2 + .12, pw / 2 - .12, cy + ph / 2 - .12, -.006)
    gh = y1 - y0; gy = (y0 + y1) / 2
    moulding(m, pw + .01, gh + .01, [(0, 0), (.012, .01), (.03, -.01), (.04, -.035)], 0, (0, gy))
    sec = [(-.03, -.04), (-.03, -.015), (-.014, 0), (.014, 0), (.03, -.015), (.03, -.04)]
    def bar(a, b, k=1.):
        a, b = np.array([*a, 0.]), np.array([*b, 0.])
        if hi: m.sweep([a, b], [(z, x * k) for x, z in sec], up=(0, 0, 1))
        else: m.beam(a + [0, 0, -.02], b + [0, 0, -.02], .055 * k, .04, up=(0, 0, 1))
    mx, my = .24, .2; X, A, B = pw / 2 - mx, y0 + my, y1 - my
    for s in (-1, 1): bar((s * X, y0), (s * X, y1))
    for y in (A, B): bar((-pw / 2, y), (pw / 2, y))
    bar((-X, A), (X, B), .9); bar((X, A), (-X, B), .9)
    m.use('glass'); quad(m, -pw / 2, y0, pw / 2, y1, -.035, [(0, 0), (1, 0), (1, 1), (0, 1)])
    m.use('brass')
    with m.at(move(w / 2 - st / 2, .55, 0)):
        m.prism(rrect(.06, .24, .025, 3), 0, .008)
        m.lathe([(.025, .008), (.012, .02), (.011, .04), (.028, .055), (.032, .068), (.024, .082), (0, .086)], S(hi, 14, 6), axis='z')


@piece(.2, wall=True)
def corbel(m, hi):
    """Scrolled console .2 wide, .5 tall, .4 deep."""
    w, h, d = .2, .5, .4
    m.use('main')
    front = spline([(d * .2, 0), (d * .32, h * .12), (d * .3, h * .3), (d * .45, h * .5), (d * .75, h * .62), (d * .95, h * .72), (d, h * .86)], S(hi, 4, 1))
    out = [(0, 0), *map(tuple, front), (d, h), (0, h)]
    with m.at(chain(move(w / 2, 0, 0), rot('y', -PI / 2))): m.prism(out, 0, w, bev=.012 if hi else 0)
    m.box((-w * .62, h * .86, 0), (w * .62, h, d * 1.06), .01 if hi else 0)
    if hi:
        for s in (-1, 1):
            for cz, cy, r, dr in ((d * .78, h * .74, .05, 1), (d * .18, h * .14, .04, -1)):
                p = np.array([(s * w / 2, y, z) for z, y in scroll(cz, cy, r, PI / 2, 1.6, dr, 22)])
                m.tube(p, lambda t: .012 * (1 - .5 * t), 5)
        # a leaf down the face
        p = np.array([(0, y, z) for z, y in front[2:-6]])
        m.tube(p, lambda t: .05 * math.sin(PI * (.1 + .8 * t)), 8, flat=.35, up=(1, 0, 0))


@piece(.25, ground=0)
def urn(m, hi):
    """Gadrooned stone urn .84 tall."""
    m.use('main'); k = S(hi, 48, 12)
    m.box((-.15, 0, -.15), (.15, .08, .15), .01 if hi else 0)
    m.lathe([(.12, .08), (.12, .1), (.08, .12), (.06, .16), (.075, .18), (.06, .2), (.08, .22)], S(hi, 20, 8))
    body = spline([(.08, .22), (.17, .27), (.215, .36), (.22, .42)], S(hi, 3, 1))
    m.lathe(body, k, mod=(lambda R, H, a: R * (1 + .05 * np.abs(np.cos(a * 8)) * np.sin(np.clip((H - .22) / .2, 0, 1) * PI))) if hi else None)
    m.lathe([(.22, .42), (.235, .43), (.235, .45), (.21, .46), (.17, .52), (.16, .56), (.2, .59), (.205, .62), (.17, .63), (.12, .66), (.06, .72), (.05, .76), (.065, .79), (0, .84)], S(hi, 28, 10))


@piece(.4, ground=0)
def column(m, hi):
    """Fluted Ionic column, radius .24, 3.33 tall."""
    r, h = .24, 3.33; m.use('main'); k = S(hi, 32, 12)
    m.box((-.33, 0, -.33), (.33, .14, .33), .01 if hi else 0)
    m.lathe([(.31, .14), (.325, .17), (.31, .21), (.27, .23), (.265, .27), (.29, .29), (.285, .32), (r, .35)], k)
    y0, y1 = .35, h - .42
    ys = np.linspace(y0, y1, S(hi, 8, 2)); prof = [(r * (1 - .14 * ((y - y0) / (y1 - y0)) ** 1.5), y) for y in ys]
    if hi:
        prof = [(r, y0), (r, y0 + .08), (r * .999, y0 + .1)] + prof[1:-1] + [(r * .862, y1 - .1), (r * .86, y1 - .08), (r * .86, y1)]
        m.lathe(prof, 80, mod=lambda R, H, a: R * (1 - .07 * np.sqrt(np.maximum(np.cos(a * 20), 0)) * ((H > y0 + .09) & (H < y1 - .09))))
    else: m.lathe(prof, k)
    q = r * .86
    m.lathe([(q, y1), (q * 1.1, y1 + .02), (q * 1.1, y1 + .05), (q, y1 + .07), (q * 1.3, y1 + .16), (q * 1.35, y1 + .22)], k)
    m.box((-.3, h - .2, -.2), (.3, h - .08, .2), .01 if hi else 0)
    m.box((-.34, h - .08, -.3), (.34, h, .3), .01 if hi else 0)
    for s in (-1, 1):
        with m.at(move(s * .27, h - .22, 0)):
            m.lathe([(0, -.21), (.1, -.21), (.1, .21), (0, .21)], S(hi, 20, 8), axis='z')
            if hi:
                for f in (-1, 1): m.tube(xy(scroll(0, 0, .095, PI / 2, 2.2, -s * 1, 36), f * .21), lambda t: .014 * (1 - .6 * t), 5)


@piece(.15)
def baluster(m, hi):
    m.use('main')
    m.box((-.08, 0, -.08), (.08, .06, .08))
    p = spline([(.07, .06), (.075, .09), (.05, .12), (.09, .2), (.095, .27), (.06, .4), (.04, .5), (.05, .53), (.065, .55), (.05, .58)], S(hi, 2, 1))
    m.lathe(p, S(hi, 12, 6)); m.box((-.07, .58, -.07), (.07, .64, .07))


@piece(.1)
def finial(m, hi):
    """Spear head and collar for a railing bar."""
    m.use('iron')
    m.lathe([(.012, 0), (.022, .01), (.022, .025), (.012, .035), (.03, .07), (0, .17)], 4)


@piece(.1)
def newel(m, hi):
    """Cast newel post 1.15 tall."""
    m.use('iron'); k = S(hi, 12, 6)
    m.lathe([(.05, 0), (.05, .08), (.04, .1), (.032, .3), (.04, .32), (.03, .35), (.026, .95), (.04, .97), (.04, 1.0), (.02, 1.03)], k)
    m.ball((0, 1.08, 0), .05, S(hi, 14, 6))


@piece(.1)
def tread(m, hi):
    """One worn stone step, 1 wide, .18 high, .32 deep, its nosing toward +Z at z = .32."""
    m.use('main')
    prof = [(0, 0), (.3, 0), (.3, .13), (.325, .14), (.335, .16), (.325, .178), (.3, .18), (0, .18)]
    n = S(hi, 10, 1); G = []; UV = []
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(prof[1:]), axis=0), axis=1))]
    for i in range(n + 1):
        x = -.5 + i / n; wear = .012 * math.exp(-(x / .25) ** 2)
        G.append([(x, y - (wear if y > .12 else 0) * (z / .33), z) for z, y in prof[1:]]); UV.append([(x, r) for r in run])
    m.grid(np.array(G), np.array(UV), flip=True)
    for s in (-1, 1):
        f = list(range(len(prof))); m.add([(s * .5, y, z) for z, y in prof], [f if s > 0 else f[::-1]])


# ---------------------------------------------------------------- the barber's
def bottle(m, hi, kind):
    k = S(hi, 14, 7)
    if kind == 0: body, lab, cap = [(.0, 0), (.03, 0), (.034, .006), (.034, .13), (.03, .15), (.014, .175), (.012, .21), (.015, .215)], (.0345, .04, .11), (.016, .21, .245)
    elif kind == 1: body, lab, cap = [(.0, 0), (.04, 0), (.045, .01), (.045, .08), (.036, .11), (.016, .125), (.015, .16), (.018, .165)], (.0455, .025, .075), (.019, .16, .19)
    elif kind == 2: body, lab, cap = [(.0, 0), (.026, 0), (.03, .01), (.036, .1), (.03, .16), (.012, .22), (.011, .26), (.014, .265)], (.0365, .07, .12), (.015, .26, .29)
    else: body, lab, cap = [(.0, 0), (.042, 0), (.046, .006), (.046, .05), (.04, .056)], (.0465, .012, .045), (.048, .054, .075)
    m.use('glass'); m.lathe(body, k if kind != 1 or not hi else 8)
    r, a, b = lab; m.use('label')
    if kind == 2: m.lathe([(r * .96, a), (r * 1.01, (a + b) / 2), (r * .985, b)], k, -1.6 + PI * 1.5, 1.6 + PI * 1.5, uvrect=(0, 0, 1, 1))
    else: m.lathe([(r, a), (r, b)], k if kind != 1 or not hi else 8, -1.8 + PI * 1.5, 1.8 + PI * 1.5, uvrect=(0, 0, 1, 1))
    r, a, b = cap; m.use('cap'); m.lathe([(r * .9, a), (r, a + .003), (r, b - .004), (r * .85, b), (0, b)], k)


for i in range(4):
    f = (lambda i: lambda m, hi: bottle(m, hi, i))(i); f.__name__ = f'bottle{i}'; piece(.05, ground=0, rays=8)(f)


@piece(.08, wall=True)
def clock(m, hi):
    """Schoolroom clock, dial radius .23 at z = .05."""
    k = S(hi, 48, 16); m.use('main')
    m.lathe([(.27, 0), (.275, .02), (.27, .06), (.255, .075), (.235, .07), (.23, .05)], k, axis='z')
    m.use('brass')
    with m.at(chain(move(0, 0, .07), rot('x', PI / 2))): ring(m, .238, .008, k, 6)
    m.use('glass')
    a = np.linspace(0, TAU, k + 1)[:-1]; P = np.c_[.232 * np.cos(a), .232 * np.sin(a), np.full(k, .05)]
    m.add(P, [list(range(k))], P[:, :2] / .464 + .5)
    m.use('dark')
    m.prism([(-.012, -.04), (.012, -.04), (.006, .19), (0, .2), (-.006, .19)], .058, .062)
    with m.at(move(.012, 0, 0)): m.prism([(-.016, -.03), (.016, -.03), (.02, .08), (0, .14), (-.02, .08)], .064, .068)
    m.use('brass'); m.lathe([(.015, .05), (.015, .072), (0, .076)], 10, axis='z')


@piece(.1)
def strip(m, hi):
    """Twin fluorescent batten 1.3 long, tubes at y = 0."""
    m.use('main')
    with m.at(move(0, .03, -.65)): m.section([(-.1, 0), (.1, 0), (.1, .01), (.05, .06), (-.05, .06), (-.1, .01)], 1.3)
    for s in (-1, 1):
        m.use('bulb'); m.cyl((s * .04, 0, -.6), (s * .04, 0, .6), .019, S(hi, 10, 5))
        m.use('main')
        for e in (-1, 1): m.box((s * .04 - .02, -.02, e * .6), (s * .04 + .02, .035, e * .63))


@piece(.1)
def basin(m, hi):
    m.use('main'); k = S(hi, 28, 10)
    m.lathe([(.12, 0), (.2, .05), (.22, .08), (.21, .09), (.19, .08), (.1, .03), (0, .02)], k)
    m.use('brass'); m.tube(spline([(0, 0, -.24), (0, .16, -.24), (0, .2, -.18), (0, .17, -.1)], S(hi, 4, 1)), .012, 8)
    for s in (-1, 1):
        with m.at(move(s * .1, 0, -.24)): m.lathe([(.02, 0), (.012, .05), (.01, .07), (0, .07)], 8); m.beam((-.03, .07, 0), (.03, .07, 0), .012)


@piece(.05, wall=True)
def hook(m, hi):
    m.use('brass'); m.lathe([(.03, 0), (.03, .01), (.01, .02)], 10, axis='z')
    m.tube(spline([(0, 0, .01), (0, -.01, .06), (0, .02, .1), (0, .06, .11)], 3), .008, 6); m.ball((0, .065, .11), .014, 8)


def frame_(m, hi, w=.6, h=.75):
    m.use('main'); moulding(m, w + .08, h + .08, [(0, 0), (0, .025), (.01, .035), (.025, .03), (.035, .018), (.04, .02), (.04, .01)])
    m.use('glass'); quad(m, -w / 2, -h / 2, w / 2, h / 2, .01, [(0, 0), (1, 0), (1, 1), (0, 1)])
piece(.05, wall=True)(lambda m, hi: frame_(m, hi)); PIECES[-1][0].__name__ = 'frame'


@piece(.1)
def pole(m, hi):
    """Fittings of a barber's pole: the turning drum runs from y 0 to .9 at z = .25, radius .1."""
    k = S(hi, 28, 10)
    with m.at(move(0, 0, .25)):
        m.use('brass')
        m.lathe([(0, -.2), (.03, -.18), (.05, -.14), (.1, -.1), (.13, -.05), (.135, -.01), (.12, 0), (.1, 0)], k)
        m.lathe([(.1, .9), (.12, .9), (.135, .91), (.13, .95), (.1, 1.0), (.07, 1.03), (.08, 1.06)], k)
        m.use('bulb'); m.ball((0, 1.16, .0), .11, S(hi, 20, 8))
    m.use('iron')
    for y in (-.04, .94):
        m.beam((0, y, 0), (0, y, .14), .03, .04, c=.006)
        with m.at(move(0, y, 0)): m.lathe([(.06, 0), (.06, .015), (.03, .03)], 12, axis='z')


# ---------------------------------------------------------------- the cab
@piece(.02, ground=0, sharp=70)
def globe(m, hi):
    """A snow globe of radius .052, its dome centred at y = .04 and stretched 1.15 upward. 'glass' lines the back."""
    R = .052; k = S(hi, 64, 20)
    m.use('main')
    prof = spline([(R * 1.1, 0), (R * 1.17, .0015), (R * 1.18, .004), (R * 1.14, .0065), (R * 1.12, .009), (R * 1.1, .016), (R * 1.07, .0195), (R * 1.0, .0215), (R * .93, .021)], S(hi, 3, 1))
    m.lathe(np.r_[[(0, 0)], prof], k)
    # sand, heaped a little toward the front and shelving away behind
    def bed(x, z):
        rr = min(1, math.hypot(x, z) / (R * .96))
        return .0205 + (.007 + .003 * (z / R) + .0012 * math.sin(x * 110 + z * 70)) * (1 - rr ** 3)
    m.use('wood'); n = S(hi, 20, 6); G = np.zeros((n + 1, n + 1, 3)); uv = np.zeros((n + 1, n + 1, 2))
    for j in range(n + 1):
        for i in range(n + 1):
            a, b = i / n * 2 - 1, j / n * 2 - 1; rr = max(abs(a), abs(b)); l = math.hypot(a, b) or 1
            x, z = a / l * rr * R * .96, b / l * rr * R * .96
            G[j, i] = (x, bed(x, z), z); uv[j, i] = (x, z)
    m.grid(G, uv, flip=True)
    # scallop shells heaped in a row across the front
    m.use('trim'); rng = np.random.default_rng(4); N = S(hi, 7, 5)
    for i in range(N):
        x = (i / (N - 1) - .5) * R * 1.05 + rng.uniform(-.001, .001); z = R * .5 - abs(x) * .45 + (i % 2) * .003; s = rng.uniform(.008, .0105)
        with m.at(chain(move(x, bed(x, z) - .001, z + s * .4), rot('y', rng.uniform(-.35, .35) - x * 12), rot('x', rng.uniform(.75, 1.0)))):
            rows, cols = S(hi, 5, 3), S(hi, 22, 9); G = np.zeros((rows, cols, 3))
            for j, t in enumerate(np.linspace(.08, 1, rows)):
                for q, b in enumerate(np.linspace(-1.25, 1.25, cols)):
                    rib = math.cos(b / 2.5 * 7 * TAU); e = t * (1 + .04 * rib * t)
                    G[j, q] = (math.sin(b) * s * e, math.sin(t * PI * .75) * s * .38 * math.cos(b * .8) + .06 * s * rib * t, -math.cos(b) * s * e)
            m.grid(G)
    # the printed lining, its picture thrown straight on from the front
    m.use('glass'); nu, nv = S(hi, 28, 12), S(hi, 16, 8); G = np.zeros((nv + 1, nu + 1, 3)); uv = np.zeros((nv + 1, nu + 1, 2)); rr = R * .965
    for j, e in enumerate(np.linspace(-.36, PI / 2 - .01, nv + 1)):
        for i, a in enumerate(np.linspace(-1.75, 1.75, nu + 1)):
            x, y, z = math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)
            G[j, i] = (x * rr, .04 + y * rr * 1.15, z * rr); uv[j, i] = (.5 + x * .5, (y + .36) / 1.36)
    m.grid(G, np.clip(uv, 0, 1))


@piece(.03, ground=0)
def meter(m, hi):
    """Taximeter .2 wide; its window, .15 by .075, is centred at y = .065, z = .062."""
    m.use('main'); m.box((-.1, 0, -.06), (.1, .13, .058), .014 if hi else .006, seg=3)
    m.use('brass'); moulding(m, .17, .095, [(0, .056), (0, .064), (.006, .067), (.01, .062)], 0, (0, .065))
    m.cyl((.1, .07, 0), (.125, .07, 0), .008, 8); m.beam((.125, .07, 0), (.125, .19, .02), .006, .012)
    m.use('trim'); m.box((.122, .17, .02), (.128, .215, .1), .002)


@piece(.01)
def coin(m, hi):
    m.use('brass'); m.lathe([(.0105, 0), (.011, .0005), (.011, .002), (.0105, .0025), (.0095, .0025), (.009, .002), (0, .002)], S(hi, 20, 8))


@piece(.02)
def specs(m, hi):
    """Round wire spectacles lying on the ground."""
    m.use('brass')
    for s in (-1, 1):
        with m.at(chain(move(s * .033, .006, 0), rot('x', .15))): ring(m, .024, .0018, S(hi, 28, 10), 4)
        m.tube(spline([(s * .057, .008, 0), (s * .062, .012, -.06), (s * .06, .02, -.12), (s * .058, .012, -.14)], 3), .0015, 4)
    m.tube(spline([(-.01, .008, .004), (0, .014, .008), (.01, .008, .004)], 3), .0016, 4)
    m.use('glass')
    for s in (-1, 1):
        with m.at(chain(move(s * .033, .006, 0), rot('x', .15))): m.lathe([(.023, 0), (0, .002)], 16)


# ---------------------------------------------------------------- cloth
def drape(name, build, frames=110, stiff=.3, mass=.25, colliders=()):
    """Simulates a hanging cloth in Blender's frame and returns it in the game's."""
    sc = bpy.context.scene
    bm, pins, uvs = build()
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = link(bpy.data.objects.new(name, me))
    g = ob.vertex_groups.new(name='pin'); g.add(pins, 1., 'REPLACE')
    cols = []
    for c in colliders:
        o = c.obj('col', weld=1e-4); o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .01; cols.append(o)
    c = ob.modifiers.new('cloth', 'CLOTH'); st = c.settings
    st.vertex_group_mass = 'pin'; st.quality = 8; st.mass = mass; st.bending_stiffness = stiff; st.air_damping = 2
    cc = c.collision_settings; cc.use_self_collision = True; cc.distance_min = .006; cc.self_distance_min = .005; cc.collision_quality = 3
    c.point_cache.frame_start = 1; c.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    apply(ob); sc.frame_set(1)
    for o in cols: bpy.data.objects.remove(o)
    ob.data.transform(Matrix.Rotation(-PI / 2, 4, 'X'))
    return ob


def sheet(G, UV, pinned):
    """G[r][c] in Blender's frame."""
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); R, C = G.shape[:2]
    vs = [[bm.verts.new(G[r, c]) for c in range(C)] for r in range(R)]
    bm.verts.index_update(); at = {}
    for r in range(R):
        for c in range(C): at[vs[r][c]] = UV[r, c]
    for r in range(R - 1):
        for c in range(C - 1):
            f = bm.faces.new((vs[r][c], vs[r][c + 1], vs[r + 1][c + 1], vs[r + 1][c]))
            for l in f.loops: l[uvl].uv = at[l.vert]
    return bm, [vs[r][c].index for r, c in pinned], None


def cape():
    N, R = 56, 30; G = np.zeros((R + 1, N + 1, 3)); UV = np.zeros((R + 1, N + 1, 2))
    for j in range(R + 1):
        r = .07 + 1.3 * j / R
        for i in range(N + 1):
            a = -2.7 + 5.4 * i / N
            # gathered at the neck and thrown forward off the hook
            G[j, i] = (.03 * math.sin(a) * (1 + r * 6) + r * .5 * math.sin(a), -.1 - r * .55 * (.6 + .4 * math.cos(a)) - .01 * math.sin(i), -r * .6)
            UV[j, i] = (r * math.sin(a), r * math.cos(a))
    return sheet(G, UV, [(0, i) for i in range(N + 1)])


def towel():
    N, R = 16, 30; G = np.zeros((R + 1, N + 1, 3)); UV = np.zeros((R + 1, N + 1, 2))
    for j in range(R + 1):
        for i in range(N + 1):
            u, v = i / N, j / R
            G[j, i] = ((u - .5) * .45 * (.3 + .7 * min(1, v * 2)), -.08 - .3 * v - .04 * math.sin(u * 9), -v * .7)
            UV[j, i] = (u * .45, v * .8)
    return sheet(G, UV, [(0, i) for i in range(N + 1)])


def tarp():
    N = 40; G = np.zeros((N + 1, N + 1, 3)); UV = np.zeros((N + 1, N + 1, 2))
    for j in range(N + 1):
        for i in range(N + 1):
            u, v = i / N - .5, j / N - .5
            G[j, i] = (u * 3.4, v * 3.4, 1.2 + .03 * math.sin(u * 20 + v * 13)); UV[j, i] = (u * 3.4, v * 3.4)
    return sheet(G, UV, [])


CLOTH = [
    ('cape', cape, dict(frames=120, stiff=.4), lambda: [Mesh().box((-2, .0, -3), (2, .3, 1))]),
    ('towel', towel, dict(frames=90, stiff=1.5, mass=.4), lambda: [Mesh().box((-2, .0, -3), (2, .3, 1))]),
    ('tarp', tarp, dict(frames=90, stiff=2., mass=.8), lambda: [Mesh().box((-.45, -.55, 0), (.45, .55, .7)), Mesh().box((-.35, -.4, .7), (.3, .2, 1.1)), Mesh().box((-4, -4, -1), (4, 4, 0))]),
]


# ---------------------------------------------------------------- build
def shade_of(name, slot, P, N):
    """Per-vertex brightness for glowing parts."""
    if slot == 'glow' and name == 'shade':
        r = np.hypot(P[:, 0], P[:, 2]) / .3; return np.clip(1.15 - r * .85, .25, 1)
    if slot == 'trim' and name == 'globe': return np.clip(.75 + .25 * np.sin(P[:, 0] * 330), .5, 1)
    if slot == 'glow' and name == 'lantern': return np.clip(1.1 - np.abs(P[:, 1] - .33) * 3.2, .3, 1)
    return None


def emit(name, ob, slots, o, hi):
    occ = [ob]
    if o.get('ground') is not None: occ.append(Mesh().slab((-20, o['ground'] - 1, -20), (20, o['ground'], 20)).obj('g'))
    if o.get('wall'): occ.append(Mesh().slab((-20, -20, -1), (20, 20, -.002)).obj('w'))
    tree = bvh(occ); suffix = '' if hi else '~'
    v = verts(ob); SIZE.setdefault(name, [round(float(q), 4) for q in v.max(0) - v.min(0)])
    for j, slot in enumerate(slots):
        e = extract(ob, j)
        if not len(e['t']): continue
        P, N, uv, t = e['p'], e['n'], e['uv'], e['t']
        bare = np.all(uv == 0, 1)
        if bare.any() and slot not in ('glass', 'label'):
            ax = np.abs(N).argmax(1); pr = np.where(ax[:, None] == 0, P[:, [2, 1]], np.where(ax[:, None] == 1, P[:, [0, 2]], P[:, [0, 1]]))
            uv = np.where(bare[:, None], pr, uv)
        lit = slot in ('glow', 'bulb')
        ao = None if lit else occlusion(tree, P, N, o['dist'], o['rays'] if hi else 8)
        if slot == 'cloth': ao = np.maximum(ao, occlusion(tree, P, -N, o['dist'], 8))  # seen from either side
        if ao is not None and slot != 'cloth':
            # corners of broad faces sit in creases; let each share the light of the faces it bounds
            C = P[t].mean(1); FN = unit(N[t].mean(1)); fa = occlusion(tree, C, FN, o['dist'], 8)
            acc = np.zeros(len(P)); cnt = np.zeros(len(P))
            for k in range(3): np.add.at(acc, t[:, k], fa); np.add.at(cnt, t[:, k], 1)
            ao = np.maximum(ao, .75 * acc / np.maximum(cnt, 1))
        k = shade_of(name, slot, P, N)
        M.add(f'{name}/{slot}{suffix}', P, N, t, uv, c=None if k is None else np.repeat(k[:, None], 3, 1), ao=ao)
    for q in occ[1:]: bpy.data.objects.remove(q)
    print(f'  {name}{suffix}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} tris', flush=True)


def main():
    reset()
    for fn, o in PIECES:
        name = fn.__name__
        if only and name not in only: continue
        for hi in ((True, False) if o['low'] else (True,)):
            m = Mesh(); m.use = lambda slot, m=m: setattr(m, 'mat', SLOTS.index(slot)); fn(m, hi)
            ob = m.obj(name + ('' if hi else '~'), weld=1e-6, sharp=o['sharp'])
            emit(name, ob, SLOTS, o, hi)
            if hi: OBJS[name] = ob
            else: bpy.data.objects.remove(ob)
    for name, build, kw, cols in CLOTH:
        if only and name not in only: continue
        ob = drape(name, build, colliders=cols(), **kw)
        if name == 'tarp':
            v = verts(ob); v[:, 1] -= v[:, 1].min(); set_verts(ob, v)
        smooth(ob, None)
        o = dict(dist=.3, rays=16, wall=name != 'tarp', ground=0 if name == 'tarp' else None)
        emit(name, ob, ['cloth'], o, True)
        lo = decimate(copy(ob), 500); smooth(lo, None); emit(name, lo, ['cloth'], o, False); bpy.data.objects.remove(lo)
        OBJS[name] = ob
    if not only:
        M.pk.meta['size'] = SIZE; M.save('kit')
    if 'preview' in args:
        os.makedirs(f'{WORK}/prev', exist_ok=True)
        for o in OBJS.values(): o.hide_render = True
        for name, ob in OBJS.items():
            ob.hide_render = False; v = verts(ob); c = (v.min(0) + v.max(0)) / 2; r = np.linalg.norm(v.max(0) - v.min(0)) / 2
            d = unit(V(.6, -.35 if name == 'shade' else .35, 1))
            preview(f'{WORK}/prev/{name}.png', tuple(c + d * r * 3.4), tuple(c), 50, (320, 320), 8)
            ob.hide_render = True


main()
