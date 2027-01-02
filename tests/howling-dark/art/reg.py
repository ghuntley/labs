import math, random
from kit import *

REG = {}
def model(ao=1.0, ground=True):
    def d(f): REG[f.__name__] = (f, ao, ground); return f
    return d

OLD = M('old'); CASTLE = M('castle'); MARBLE = M('marble'); ONYX = M('onyx'); WOOD = M('wood'); PANEL = M('panelwood')
CONC = M('concrete'); HULL = M('hull'); PLATE = M('metal'); RUST = M('rust'); IRON = M('iron'); BARK = M('bark'); ROCK = M('rock')
CLOTH = M('cloth'); VELVET = M('velvet', '#a01820'); LEATHER = M('leather', '#806050'); GRANITE = M('granite')
GOLD = metal('#d4a64a'); BRASS = metal('#b08a48'); BRONZE = metal('#8a6238'); STEEL = metal('#9aa0a8'); DARK = metal('#2a2c30'); IRONM = metal('#3a3836')
CHROME = M('chrome', '#e8ecf0'); BLACK = plain('#0c0c0e'); EBONY = gloss('#0e0f12'); BONE = gloss('#d8d0c0'); WARM = glow('#ffb060'); RED = glow('#ff2010')
BLUE = glow('#50a0ff'); CYAN = glow('#60e0ff'); WHITE = glow('#fff0e0'); GREEN = glow('#50ff90'); VIOLET = glow('#a060ff')
DIM = lambda c: glow(c)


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
