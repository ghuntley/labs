import math, random
from kit import *

REG = {}
def model(ao=1.0, ground=True):
    def d(f): REG[f.__name__] = (f, ao, ground); return f
    return d

WOOD = M('wood'); OAK = M('oak'); PLY = M('ply'); PLANK = M('planks'); RAW = M('raw'); DARKW = M('wood', '#6a5040')
CONC = M('concrete'); STONE = M('stone'); MARBLE = M('marble'); BRICK = M('brick'); PLATE = M('metal'); IRON = M('iron')
BARK = M('bark'); ROCK = M('rock'); CLIFF = M('cliff')
GOLD = metal('#d4a64a'); BRASS = metal('#b08a48'); CHROME = metal('#d0d4da'); STEEL = metal('#9aa0a8'); DARK = metal('#2a2c30'); IRONM = metal('#26282a')
BLACK = plain('#141416'); WHITE = plain('#e8e6e0'); CREAM = plain('#d8ccb0'); RUBBER = plain('#1a1a1c'); PORC = gloss('#eeeeea')
WARM = glow('#ffb870'); COLD = glow('#d8e8ff'); PANE = glass('#1c242c'); RED = plain('#a02020')


def cloth(c): return M('cloth', c)
def paint(c): return M('plaster', c)
def hide(c): return M('leather', c)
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


def legs4(m, mat, w, d, h, t=.05, inset=.05, z=0):
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(mat, sx * (w / 2 - inset), sy * (d / 2 - inset), z, t, t, h)


def quad(m, mat, x, y, z, w, h, uvr=(0, 0, 1, 1)):
    """An upright picture facing the front (-y), base centred at x, y, z."""
    m.sheet(mat, lambda u, v: (x + (u - .5) * w, y, z + v * h), 1, 1, two=False, uvr=uvr, smooth=False)
