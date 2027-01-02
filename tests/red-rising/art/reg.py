import math, random
from kit import *

REG = {}
def model(ao=1.0, ground=True):
    def d(f): REG[f.__name__] = (f, ao, ground); return f
    return d

CASTLE = M('castle'); RED = M('red'); RUBBLE = M('rubble'); PALE = M('pale'); ASHLAR = M('ashlar'); SLATE = M('slate', '#8a8c94')
WOOD = M('wood'); PLANK = M('planks'); TIMBER = M('timber'); BOARDS = M('boards'); PANEL = M('panel'); RAW = M('raw')
CONC = M('concrete'); PLATE = M('metal'); IRON = M('iron'); PLASTER = M('plaster')
MARBLE = M('marble'); RUST = M('rust'); CAVE = M('cave'); REDROCK = M('redrock', '#ffb090'); MARS = M('mars')
BARK = M('bark'); ROCK = M('rock'); BASALT = M('basalt'); ICE = M('ice'); SNOW = M('snow'); CLOTH = M('wool'); HIDE = M('leather', '#6a4a34')
GOLD = metal('#d4a64a'); BRONZE = metal('#8a6238'); STEEL = metal('#9aa0a8'); DARK = metal('#2a2c30'); IRONM = metal('#3a3836'); SILVER = metal('#c8ccd4')
BLACK = plain('#0c0c0e'); EBONY = gloss('#0e0f12'); WARM = glow('#ffb060'); EMBER = glow('#ff5a18'); COLD = glow('#cfe0ff'); PANE = glass('#1a2028')


def cloth(c): return M('wool', c)
def fur(c='#8a7a68'): return M('fur', c)


def rv(r, k=1): return V((r.uniform(-k, k), r.uniform(-k, k), r.uniform(-k, k)))


def canopy(m, c, R, n, kind, r, size=1.6, sq=.7, tint='#ffffff', flat=False):
    c = V(c); mat = M('leaf', tint)
    for i in range(n):
        d = rv(r).normalized(); d.z *= sq
        p = c + d * R * r.uniform(.45, 1.0)
        a = r.uniform(0, 6.28); right = V((math.cos(a), math.sin(a), 0))
        up = V((-math.sin(a) * .6, math.cos(a) * .6, 1 if not flat else .3)).normalized()
        s = size * r.uniform(.8, 1.25); k = .55 + .45 * max(0, min(1, d.z / sq * .5 + .5))
        m.card(mat, p, right * s, up * s, LEAF[kind], c - V((0, 0, R * .4)), k * .7, k)


def grow(m, r, p, d, L, R, depth, tips, spread=.7, kids=3, mat=BARK, up=.25, n=7):
    pts = [V(p)]; d = V(d).normalized()
    for i in range(4):
        d = (d + rv(r, .22) + V((0, 0, up * .4))).normalized(); pts.append(pts[-1] + d * L / 4)
    m.tube(mat, pts, taper(5, R, R * .45 if depth else R * .1), max(4, n - (2 - depth) * 2) if depth < 3 else n, cap=False)
    if depth == 0: tips.append(pts[-1]); return
    for k in range(kids):
        t = 2 + k % 3 if k else 4
        a = k * 2.4 + r.uniform(0, 1)
        side = V((math.cos(a), math.sin(a), 0))
        grow(m, r, pts[t], d + side * spread * 1.4, L * r.uniform(.55, .75), R * .5, depth - 1, tips, spread, kids, mat, up, n)


def column(m, x, y, z, H, R=.5, mat=None, trim=None, n=16):
    """A classical column with base and capital."""
    mat = mat or MARBLE; trim = trim or GOLD
    m.box(mat, x, y, z, R * 2.8, R * 2.8, R * .5)
    m.lathe(mat, [(R * 1.3, R * .5), (R * 1.3, R * .7), (R * 1.1, R * .9), (R, R * 1.1), (R * .85, H - R * 1.2), (R * 1.05, H - R), (R * 1.4, H - R * .5), (0, H - R * .5)], x, y, z, n)
    m.cyl(trim, x, y, z + H - R * 1.5, R * .92, R * .25, n=n)
    m.box(mat, x, y, z + H - R * .5, R * 3, R * 3, R * .5)


def merlons(m, mat, x0, x1, y, z, w=1.1, h=1.1, t=.6):
    n = max(1, int((x1 - x0) / (w * 1.8)))
    for i in range(n): m.box(mat, x0 + (i + .5) * (x1 - x0) / n, y, z, w, t, h)


def ring_merlons(m, mat, x, y, z, R, n=10, h=1.1):
    for i in range(n):
        a = i * 360 / n
        with m.at(x, y, z, a): m.box(mat, 0, -R, 0, R * 3.4 / n, .6, h)


def sigil(m, x, y, z, s=1, mat=None, rz=0):
    """The pyramid of the Society, drawn in the XZ plane."""
    mat = mat or GOLD
    with m.at(x, y, z, rz, s=s):
        P = [(0, 1), (-1.1, -.7), (1.1, -.7)]
        for i in range(3): m.beam(mat, (P[i][0], 0, P[i][1]), (P[i - 1][0], 0, P[i - 1][1]), .14, .1)
        for k, w in ((.25, .45), (-.2, .75)): m.beam(mat, (-w, 0, k), (w, 0, k), .1, .1)
        m.beam(mat, (0, 0, 1), (0, 0, -.7), .08, .1)
