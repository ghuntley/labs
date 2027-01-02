"""Vehicles, aircraft, ships and spacecraft."""
from kit import *

OLIVE = S('#ffffff', .55, .25, t=1, d=1, v=.08)
DARK = S('#26282a', .6, .5, d=1)
LIGHT = S('#fff2d0', .2, e=4)
RED = S('#ff2010', .3, e=3)
FIRE = S('#ff9a40', .5, e=6)
HULLG = S('#7c838a', .55, .3, d=1, v=.08)

def wheel(m, c, r, w, sx=1, spin=True, rim=CHROME, n=16, steer=False):
    j = m.joint(c, (1, 0, 0), 1.0, 0, 1) if spin else 0
    mm = M(c, (0, 0, PI / 2))
    m.add(lathe([(r * .62, -w / 2), (r * .9, -w / 2), (r, -w * .35), (r, w * .35), (r * .9, w / 2), (r * .62, w / 2)], n, cap=False), RUBBER, mm, j=j)
    m.add(lathe([(0, -w * .3), (r * .64, -w * .45), (r * .64, w * .45), (0, w * .3)], n), DARK, mm, j=j)
    o = -sx * w * .42
    m.add(torus(r * .6, r * .05, n, 4), rim, M(c, (0, 0, PI / 2)) @ M((0, o, 0)), j=j)
    for i in range(5):
        a = i * 2 * PI / 5
        m.add(box(r * .1, w * .1, r * .6), rim, mm @ M((0, o, 0), (0, a, 0)) @ M((0, 0, r * .3)), j=j)

def racer():
    """open-wheel racer after Varoom's car"""
    m = Model('racer', finish='panel', seam=.9); P = PAINT.but(r=.22, m=.3); W_ = S('#e8e8e8', .3, d=1); C = S('#18191c', .4, .3, d=1)
    m.add(hull([(-2.0, .12, .12, .4), (-1.2, .3, .28, .5), (-.4, .36, .3, .5), (.4, .34, .24, .45), (1.2, .2, .16, .38), (2.1, .08, .07, .28), (2.3, .03, .03, .26)], 16, 2.6), P)
    m.add(hull([(-1.1, .1, .1, .75), (-.5, .16, .3, .85), (-.25, .14, .22, .88)], 12), P)
    m.add(ball(.13, 10, 6, (1, 1.1, .4)), DARK, p=(0, .98, -.24))
    for sx in (1, -1):
        m.add(hull([(-1.3, .08, .08, .3, sx * .4), (-.5, .25, .2, .4, sx * .55), (.3, .26, .2, .42, sx * .55, 3), (.45, .22, .16, .42, sx * .55, 3)], 12), P)
        m.add(box(.36, .24, .04), DARK, p=(sx * .55, .42, .46))
        m.add(box(.03, .4, .6, .01), P, p=(sx * .55, .95, -1.95)); m.add(box(.03, .2, .5), C, p=(sx * 1.0, .2, 2.0))
        for z, x in ((1.45, .85), (-1.45, .85)):
            m.add(rod((sx * .2, .45, z - .2), (sx * x, .36, z), .02, 5), C); m.add(rod((sx * .2, .3, z + .2), (sx * x, .3, z), .02, 5), C)
            wheel(m, (sx * x, .34, z), .34, .36 if z > 0 else .46, sx, rim=S('#c8a040', .3, 1))
        m.add(rod((sx * .3, .5, -1.2), (sx * .25, .55, -2.05), .05, 8), STEEL)
    m.add(box(1.5, .05, 2.8, .02), C, p=(0, .16, -.2))
    m.add(box(2.0, .04, .4, .015), W_, p=(0, .14, 2.05)); m.add(box(1.6, .03, .2), P, p=(0, .22, 1.9), r=(.3, 0, 0))
    m.add(box(1.1, .04, .4, .015), W_, p=(0, 1.05, -1.95), r=(-.2, 0, 0)); m.add(box(1.1, .04, .25), P, p=(0, .85, -1.9))
    m.add(ball(.3, 12, 8, (.8, .4, 1.3)), DARK, p=(0, .68, .15))
    m.add(ball(.15, 14, 10), S('#f0c020', .2, .2), p=(0, .86, .05)); m.add(ball(.13, 10, 6, (1, .4, 1)), GLASS, p=(0, .88, .1))
    m.add(tube([(0, .7, .62), (0, 1.02, .4), (0, 1.06, .1)], .025, 6), C)  # halo
    for sx in (1, -1):
        m.add(tube([(0, 1.06, .1), (sx * .2, 1.05, -.05), (sx * .27, .95, -.3), (sx * .26, .7, -.4)], .025, 6), C)
        m.add(rod((sx * .3, .6, .4), (sx * .5, .78, .45), .012, 4), C); m.add(box(.16, .07, .05, .015), P, p=(sx * .55, .8, .45))
        m.add(box(.02, .22, .5), C, p=(sx * .42, .3, .75), r=(0, sx * .25, 0))
        m.add(box(.8, .02, .16), P, p=(sx * .55, .27, 1.78), r=(.5, 0, 0))
        m.add(rod((sx * .12, .5, -1.7), (sx * .12, .86, -1.9), .02, 5), C)
        slats(m, (sx * .56, .6, -.5), .22, .5, 5, C, (-PI / 2 + .12, 0, 0), .03)
    m.add(extrude([(-1.9, .55), (-.7, 1.05), (-.7, .7), (-1.9, .5)], .02, 'x'), P)  # shark fin
    for i in range(5): m.add(box(.02, .16, .5), C, p=(-.5 + i * .25, .2, -1.75), r=(.3, 0, 0))
    m.add(box(.1, .06, .04), RED, p=(0, .35, -2.02))
    return m

def sedan():
    m = Model('sedan', finish='panel', seam=1.1); P = PAINT.but(r=.25, m=.5)
    m.add(hull([(-2.2, .8, .25, .65, 0, 4), (-2.0, .9, .33, .68, 0, 4), (0, .92, .34, .68, 0, 4), (1.9, .88, .28, .64, 0, 4), (2.2, .78, .2, .6, 0, 4)], 16), P)
    m.add(hull([(-1.5, .7, .05, .98, 0, 3), (-.9, .72, .3, 1.12, 0, 3), (.4, .72, .3, 1.12, 0, 3), (1.1, .75, .05, .98, 0, 3)], 16), GLASS)
    m.add(box(1.2, .05, 1.3, .02), P, p=(0, 1.42, -.25))
    for sx in (1, -1):
        for z in (1.35, -1.35): wheel(m, (sx * .82, .34, z), .34, .24, sx, n=14)
        m.add(box(.4, .12, .08, .03), LIGHT, p=(sx * .55, .72, 2.18)); m.add(box(.4, .1, .08, .02), RED, p=(sx * .58, .78, -2.2))
    m.add(box(.7, .14, .05), DARK, p=(0, .6, 2.21))
    for z in (2.2, -2.22): m.add(box(1.7, .14, .16, .04), DARK, p=(0, .45, z))
    m.add(box(.45, .12, .03), S('#d8d8c8', .5), p=(0, .68, -2.23))
    for sx in (1, -1):
        m.add(box(.2, .12, .1, .03), P, p=(sx * .98, 1.08, .55)); m.add(rod((sx * .75, 1.0, .55), (sx * .92, 1.06, .55), .02, 4), DARK)
        m.add(box(.06, .5, .1), P, p=(sx * .68, 1.2, -.25), r=(0, 0, sx * .35))
        for z in (.1, -.9): m.add(box(.03, .03, .16), CHROME, p=(sx * .925, .86, z))
        m.add(box(.05, .08, 2.0), DARK, p=(sx * .9, .4, 0))
    m.add(rod((-.5, .4, -2.0), (-.5, .4, -2.35), .04, 8), CHROME); m.add(rod((.5, 1.4, -.8), (.5, 1.9, -1.0), .008, 4), DARK)
    return m

def tank(name='tank', heavy=1.0, lowpoly=False):
    m = Model(name, finish='panel', seam=1.3); P = OLIVE; k = heavy
    m.add(extrude([(-3, .5), (2.6, .5), (3.3, 1.0), (2.4, 1.5), (-2.9, 1.5), (-3.2, 1.1)], 2.6 * k, 'x', .06), P)
    m.add(box(3.5 * k, .12, 6.0, .03), P, p=(0, 1.35, 0))
    for sx in (1, -1):
        x = sx * 1.45 * k
        m.add(extrude([(-2.6, .05), (2.5, .05), (3.2, .7), (2.9, 1.15), (-2.9, 1.15), (-3.2, .7)], .6, 'x', .08), DARK, p=(x, 0, 0))
        m.add(box(.08, .5, 5.6, .02), P, p=(x + sx * .33, 1.05, 0))
        if not lowpoly:
            for i in range(6): m.add(cyl(.36, .66, 12), S('#3a3c36', .6, .5), p=(x, .42, -2.3 + i * .92), r=(0, 0, PI / 2))
            for i in range(4): m.add(box(.1, .3, .9, .02), P.but(c='#d0d0d0'), p=(x + sx * .36, 1.1, -2 + i * 1.3))
        m.add(cyl(.08, .1, 8), LIGHT.but(e=1.5), p=(sx * 1.1, 1.5, 2.5), r=(PI / 2, 0, 0))
    for i in range(5): m.add(box(1.6, .05, .12), DARK, p=(0, 1.52, -2.7 + i * .22))
    j = m.joint((0, 1.5, -.2), (0, 1, 0), 1, 0, 3)
    m.add(hull([(1.5, 1.2 * k, 1.7, -.2, 0, 3), (1.9, 1.15 * k, 1.6, -.3, 0, 3), (2.25, .9 * k, 1.2, -.4, 0, 3)], 12, ax='y'), P, j=j, sharp=30)
    m.add(box(.8, .5, .6, .08), P, p=(0, 1.85, 1.4), j=j)
    m.add(rod((0, 1.88, 1.5), (0, 1.92, 5.2), .13, 10, .1), P, j=j); m.add(rod((0, 1.9, 2.8), (0, 1.9, 3.5), .17, 10), P, j=j); m.add(rod((0, 1.92, 5.0), (0, 1.92, 5.4), .15, 10), DARK, j=j)
    m.add(cyl(.35, .2, 12, b=.03), P, p=(.5, 2.33, -.6), j=j); m.add(box(1.8, .4, .6, .04), DARK, p=(0, 1.9, -2.1), j=j)
    m.add(rod((-.7, 2.2, -1.2), (-.7, 3.8, -1.3), .015, 4), DARK, j=j)
    m.add(rod((.5, 2.6, -.4), (.5, 2.6, .6), .04, 6), DARK, j=j)
    if not lowpoly:
        for sx in (1, -1):
            x = sx * 1.45 * k
            for i in range(3): m.add(box(.64, .16, .06), S('#2e2c2a', .8, .4, d=1), p=(x, .2 + i * .22, 2.72 + i * .22), r=(-.8, 0, 0))
            m.add(box(.5, .3, 1.1, .03), P.but(c='#c8c8c8'), p=(sx * 1.5 * k, 1.56, -1.6))
            m.add(torus(.1, .03, 8, 4), DARK, p=(sx * .8, .8, 3.1), r=(0, 0, PI / 2))
            for i in range(3): m.add(rod((sx * 1.0, 1.95, .5 - i * .16), (sx * 1.2, 2.15, .75 - i * .16), .06, 6), DARK, j=j)
            m.add(box(.3, .4, 1.0, .03), P.but(c='#c0c0c0'), p=(sx * 1.2 * k, 1.9, -.6), j=j)
            m.add(cyl(.3, 1.0, 10, b=.03), P.but(c='#b0b0b0'), p=(sx * .65, 1.3, -3.35), r=(0, 0, PI / 2))
        m.add(cyl(.3, .08, 10), P, p=(-.45, 2.28, -.3), j=j); m.add(box(.25, .2, .3, .02), DARK, p=(-.6, 2.3, .5), j=j)
        m.add(box(.12, .14, .3), DARK, p=(.5, 2.6, -.3), j=j); m.add(rod((.5, 2.4, -.3), (.5, 2.55, -.3), .03, 5), DARK, j=j)
        m.add(cyl(.22, 1.6, 10, b=.05), S('#8a8068', .95, d=4), p=(0, 2.25, -2.1), r=(0, 0, PI / 2), j=j)
        m.add(tube([(-1.2, 1.56, 1.9), (-.4, 1.56, 2.2), (.4, 1.56, 2.2), (1.2, 1.56, 1.9)], .04, 5), DARK)
    return m

def cannon():
    """BigGuns' field gun"""
    m = Model('cannon', finish='panel', seam=.8); P = S('#4e5a40', .55, .4, d=1, v=.1)
    m.add(box(1.0, .5, 1.2, .06), P, p=(0, .9, 0))
    for sx in (1, -1):
        wheel(m, (sx * 1.0, .6, 0), .6, .35, sx, False, P)
        m.add(rod((sx * .3, .8, -.4), (sx * 1.3, .15, -3.4), .14, 6, .1), P); m.add(box(.5, .3, .1), P, p=(sx * 1.3, .15, -3.45))
        m.add(box(1.0, 1.2, .05, .02), P, p=(sx * .75, 1.5, .55), r=(-.25, sx * .2, 0))
    j = m.joint((0, 1.3, 0), (-1, 0, 0), 1, 0, 3)
    m.add(box(.5, .5, 1.4, .06), P, p=(0, 1.3, -.3), j=j)
    m.add(rod((0, 1.3, 0), (0, 1.3, 4.2), .16, 12, .11), P, j=j); m.add(rod((0, 1.3, 4.1), (0, 1.3, 4.6), .19, 12), DARK, j=j)
    m.add(rod((0, 1.55, -.6), (0, 1.55, 1.6), .1, 8), STEEL, j=j)
    m.add(rod((0, 1.08, -.4), (0, 1.08, 1.2), .09, 8), P, j=j); m.add(torus(.18, .02, 12, 4), DARK, p=(.62, 1.1, -.3), r=(0, 0, PI / 2))
    m.add(box(.1, .3, .1), DARK, p=(-.4, 1.7, -.5), j=j); m.add(rod((-.9, .6, 0), (.9, .6, 0), .08, 8), DARK)
    for sx in (1, -1): m.add(box(.3, .25, .5, .03), P, p=(sx * .85, .62, -1.9))
    return m

def wing(m, sx, root, tip, c0, c1, th, surf, j=0, paint=None, n=8):
    """airfoil from root to tip (x,y,z of leading edge)"""
    def sec(t):
        p = Vector(root).lerp(Vector(tip), t); c = c0 + (c1 - c0) * t; h = th * (1 - .6 * t); out = []
        for i in range(n):
            a = 2 * PI * i / n; u = (1 - math.cos(a)) / 2; v = math.sin(a) * h * (1.15 - .7 * u)
            out.append((sx * p.x, p.y + v, p.z - u * c))
        return out
    m.add(loft([sec(t) for t in (0, .5, 1)]), surf, j=j, paint=paint)

def fin(m, root, tip, c0, c1, th, surf):
    b = []
    for t in (0, 1):
        p = Vector(root).lerp(Vector(tip), t); c = c0 + (c1 - c0) * t; h = th * (1 - .5 * t)
        b.append([(p.x + math.sin(2 * PI * i / 6) * h, p.y, p.z - (1 - math.cos(2 * PI * i / 6)) / 2 * c) for i in range(6)])
    m.add(loft(b), surf)

def warthog():
    """Titanium's twin-engine ground-attack jet"""
    m = Model('warthog', ground=False, finish='panel', seam=1.6); P = S('#8a949c', .45, .35, t=.6, d=1, v=.06); P = S('#ffffff', .45, .35, t=1, d=1, v=.06)
    m.add(hull([(-8, .3, .4, .4), (-5, .7, .7, .2), (0, .95, 1.0, 0, 0, 2.5), (4, .9, 1.0, 0, 0, 2.5), (6.5, .7, .7, -.2), (7.8, .35, .35, -.35), (8.1, .1, .1, -.4)], 16), P)
    m.add(ball(.8, 14, 10, (.75, .8, 2.0)), S('#2a2418', .05, .8, v=0), p=(0, .85, 4.6))
    m.add(rod((0, -.6, 7.5), (0, -.6, 8.8), .16, 8), DARK)
    for sx in (1, -1):
        wing(m, sx, (0.6, -.5, 2.2), (8.7, .1, 1.2), 3.2, 1.9, .22, P)
        wing(m, sx, (.3, .4, -6.2), (2.9, .4, -6.4), 1.8, 1.6, .1, P)
        fin(m, (sx * 2.9, -.4, -6.2), (sx * 2.9, 2.6, -6.9), 2.2, 1.4, .12, P)
        c = (sx * 1.75, 1.3, -3.2)
        m.add(lathe([(.55, -1.6), (.75, -1.2), (.85, .8), (.8, 1.5), (.65, 1.5), (.6, 1.0)], 16, cap=False), P, M(c, (PI / 2, 0, 0)))
        m.add(cyl(.62, .1, 14), DARK, p=(c[0], c[1], c[2] + 1.0), r=(PI / 2, 0, 0)); m.add(cyl(.55, .1, 12), DARK, p=(c[0], c[1], c[2] - 1.4), r=(PI / 2, 0, 0))
        m.add(box(1.2, .3, 1.5), P, p=(sx * 1.0, 1.0, -3.2))
        m.add(hull([(-.5, .2, .2, -.9, sx * 2.8), (1.5, .35, .4, -.9, sx * 2.8), (2.6, .1, .1, -.8, sx * 2.8)], 8), P)
        m.add(box(.15, .15, 1.2), DARK, p=(sx * 8.7, .1, .3)); m.add(ball(.12, 6, 4), RED if sx > 0 else S('#20ff60', .3, e=3), p=(sx * 8.8, .1, .9))
        m.add(torus(.72, .08, 16, 4), STEEL, p=(c[0], c[1], c[2] + 1.5), r=(PI / 2, 0, 0)); m.add(cyl(.2, .3, 8, .05), STEEL, p=(c[0], c[1], c[2] + 1.15), r=(PI / 2, 0, 0))
        m.add(box(3.5, .06, .5), P.but(c='#c8c8c8'), p=(sx * 6, .02, -.75), r=(.15, 0, sx * .07))
        for i in range(3):
            x = sx * (4 + i * 1.3); m.add(box(.1, .4, 1), DARK, p=(x, -.75 + i * .1, .6)); m.add(rod((x, -1.1 + i * .1, -.4), (x, -1.1 + i * .1, 1.8), .14, 8, .1), S('#d8d8d0', .4))
    m.add(extrude([(-1, .9), (-1.5, 1.5), (-1.7, 1.5), (-1.6, .9)], .05, 'x'), DARK); m.add(rod((.3, -.2, 7.6), (.3, -.2, 8.6), .03, 4), STEEL)
    return m

def bomber():
    """BomberGolf's flying wing"""
    m = Model('bomber', ground=False, finish='panel', seam=3.0); P = S('#ffffff', .4, .4, t=1, d=1, v=.05)
    def sec(x, le, te, h):
        return [(x, math.sin(2 * PI * i / 10) * h * (1.2 - .8 * (1 - math.cos(2 * PI * i / 10)) / 2), le - (1 - math.cos(2 * PI * i / 10)) / 2 * (le - te)) for i in range(10)]
    half = [(0, 8, -7, 1.5), (3, 6, -5, 1.2), (5, 4.6, -6.5, .9), (9, 1.9, -4.5, .6), (12, -.2, -6.5, .45), (20, -5.6, -9, .2)]
    R = [sec(-x, a, b, h) for x, a, b, h in reversed(half[1:])] + [sec(*s) for s in half]
    m.add(loft(R), P, sharp=50)
    m.add(ball(1.2, 12, 8, (1.2, .5, 1.4)), GLASS, p=(0, 1.1, 4.2))
    for sx in (1, -1):
        m.add(box(1.8, .5, 1, .2), DARK, p=(sx * 4.2, .8, 2.6)); m.add(box(1.6, .2, 1.5), S('#ff7030', .5, e=1.5), p=(sx * 4.2, .75, -3.5))
    return m

def fighter(name='fighter', prop=True):
    m = Model(name, ground=False, finish='panel', seam=1.1); P = S('#ffffff', .4, .3, t=1, d=1, v=.06); B = S('#c8ccd0', .5, .2, d=1)
    pt = lambda p, n: B if n.y < -.4 else P
    m.add(hull([(-5, .08, .25, .3), (-2.5, .4, .6, .15), (0, .65, .8, 0), (2.5, .68, .7, 0), (3.6, .6, .6, 0), (3.8, .45, .45, 0)], 14), P, paint=pt)
    m.add(ball(.5, 12, 8, (.8, .9, 2.4)), GLASS, p=(0, .7, -.2))
    for sx in (1, -1):
        wing(m, sx, (.4, -.4, 1.6), (6, .2, .8), 2.6, 1.2, .18, P, paint=pt); wing(m, sx, (.1, .3, -3.6), (2.4, .35, -4.1), 1.3, .7, .07, P)
        m.add(cyl(.5, .03, 12), S('#f0f0f0', .5), p=(sx * 4, .12, .5), r=(0, 0, sx * .1))
    fin(m, (0, .4, -3.4), (0, 2.0, -4.4), 1.6, .7, .08, P)
    m.add(rod((0, .7, -1.6), (0, 1.3, -1.8), .03, 4), DARK)
    for sx in (1, -1):
        for i in range(3): m.add(box(.1, .08, .15), DARK, p=(sx * .66, .1, 3.2 - i * .25))
        m.add(rod((sx * 2.2, -.25, 1.2), (sx * 2.2, -.25, 2.0), .04, 5), DARK)
    m.add(lathe([(.3, 0), (.2, .3), (0, .5)], 10), DARK, M((0, 0, 3.8), (PI / 2, 0, 0)))
    j = m.joint((0, 0, 4.0), (0, 0, 1), 40, 0, 1)
    for i in range(3): m.add(box(.18, 1.5, .04), DARK, M((0, 0, 4.0), (0, 0, i * 2 * PI / 3)) @ M((0, .8, 0)), j=j)
    return m

def jet():
    m = Model('jet', ground=False, finish='panel', seam=1.4); P = S('#9aa2aa', .4, .4, d=1)
    m.add(hull([(-7, .6, .5), (-3, 1.0, .7), (2, .8, .8), (5, .5, .5), (7.5, .03, .03, -.2)], 14), P)
    m.add(ball(.6, 12, 8, (.8, .8, 3)), GLASS, p=(0, .7, 3))
    for sx in (1, -1):
        wing(m, sx, (.7, 0, 1.5), (5, -.1, -2.5), 4.5, 1.2, .15, P); wing(m, sx, (.6, 0, -4.5), (3, 0, -6.3), 2.2, .8, .08, P)
        fin(m, (sx * .8, .4, -3.8), (sx * 1.4, 2.8, -6), 2.6, 1, .08, P)
    m.add(cyl(.5, .3, 12), FIRE, p=(0, 0, -7.05), r=(PI / 2, 0, 0))
    for sx in (1, -1): m.add(box(.5, .7, 2.5, .08), P, p=(sx * 1.0, -.1, .5)); m.add(rod((sx * 5, -.1, -4), (sx * 5, -.1, -1.5), .08, 6), S('#d8d8d4', .4))
    m.add(rod((0, -.2, 7.4), (0, -.2, 8.3), .03, 4), STEEL)
    return m

def missile(name='missile', L=3.0, r=.15):
    m = Model(name, ground=False); W_ = S('#d8d8d4', .4, .3, d=1)
    m.add(lathe([(r * .8, -L / 2), (r, -L / 2 + r), (r, L / 2 - r * 4), (r * .6, L / 2 - r * 1.5), (0, L / 2)], 10), W_, M(r=(PI / 2, 0, 0)))
    m.add(cyl(r * 1.02, r, 10), S('#b03020', .5), p=(0, 0, L * .2), r=(PI / 2, 0, 0))
    for i in range(4): m.add(extrude([(-L / 2, 0), (-L / 2, r * 3), (-L / 2 + r * 1.5, r * 3), (-L / 2 + r * 4, 0)], r * .15, 'x'), DARK, r=(0, 0, i * PI / 2 + PI / 4))
    m.add(cyl(r * .7, .05, 8), FIRE, p=(0, 0, -L / 2), r=(PI / 2, 0, 0))
    return m

def rocket():
    """Rocket / RocketScience, nose along +Y"""
    m = Model('rocket', ground=False, finish='panel', seam=.9); W_ = S('#e6e4de', .35, .3, d=1); R_ = S('#b8322a', .4, .3, d=1)
    m.add(lathe([(.5, 0), (.7, .6), (.77, 1.8)], 20), W_); m.add(lathe([(.77, 1.8), (.8, 2.6)], 20, cap=False), R_)
    m.add(lathe([(.8, 2.6), (.75, 4.5), (.6, 5.5)], 20, cap=False), W_); m.add(lathe([(.6, 5.5), (.45, 6.2), (.2, 6.9), (0, 7.3)], 20), R_)
    m.add(torus(.79, .04, 20, 4), DARK, p=(0, 4.2, 0)); m.add(torus(.72, .04, 20, 4), DARK, p=(0, .8, 0))
    m.add(cyl(.25, .1, 12), GLASS, p=(0, 4.8, .68), r=(PI / 2 - .1, 0, 0)); m.add(torus(.26, .05, 12, 5), BRASS, p=(0, 4.8, .72), r=(PI / 2 - .1, 0, 0))
    for i in range(4): m.add(extrude([(.5, .2), (1.7, -.5), (1.7, .4), (.7, 2.2)], .1, 'z', .03), R_, r=(0, i * PI / 2, 0))
    m.add(lathe([(.55, -.7), (.3, -.1), (.35, .1)], 14, cap=False), DARK)
    m.add(cyl(.4, .05, 12), FIRE, p=(0, -.5, 0))
    for y, r in ((1.8, .775), (2.6, .805), (3.4, .785), (5.5, .605)): m.add(torus(r, .018, 20, 4), STEEL, p=(0, y, 0))
    m.add(rod((.8, .8, 0), (.8, 4.0, 0), .04, 6), STEEL); m.add(rod((-.55, 1.0, -.55), (-.55, 3.8, -.55), .05, 6), DARK)
    m.add(rod((0, 7.2, 0), (0, 8.0, 0), .025, 5, .01), STEEL)
    for i in range(4): a = i * PI / 2 + PI / 4; m.add(box(.2, .5, .12, .02), STEEL, p=(math.sin(a) * .78, 1.3, math.cos(a) * .78), r=(0, a, 0))
    return m

def bomb():
    m = Model('bomb', ground=False)
    m.add(lathe([(0, -1), (.15, -.8), (.3, -.2), (.3, .5), (.15, .9), (0, 1)], 10), S('#4a5040', .5, .4), M(r=(PI / 2, 0, 0)))
    for i in range(4): m.add(box(.03, .4, .4), DARK, M((0, 0, -.85), (0, 0, i * PI / 2)) @ M((0, .25, 0)))
    return m

def shiphull(L, W, H, deck=0):
    """hull along z, waterline at y=0"""
    R = []
    for i in range(17):
        t = i / 16; z = (t - .5) * L
        w = W * (min(1, .75 + t * 2) if t < .5 else max(.02, 1 - ((t - .55) / .45) ** 2 if t > .55 else 1))
        top = H * (1 + .25 * max(0, t - .6)); pts = []
        for k in range(9):
            a = PI * k / 8; x = -math.cos(a) * w; y = top - (top + H * .6) * math.sin(a) ** .6
            pts.append((x, y, z + (max(0, y) * .8 * max(0, t - .8) * 5)))
        R.append(pts)
    return loft(R)

def carrier():
    m = Model('carrier', ground=False, finish='panel', seam=8); L = 120; deck = S('#3c3e40', .85, d=1, v=.1); red = S('#6a2a22', .7)
    m.add(shiphull(L, 11, 9), HULLG, paint=lambda p, n: red if p.y < .5 else HULLG, sharp=50)
    m.add(extrude([(-13, -62), (13, -62), (15, -10), (15, 10), (10, 62), (-8, 64), (-12, 20), (-20, 5), (-20, -25), (-13, -40)], 1.2, 'y', .2), deck, p=(0, 10, 0))
    wl = S('#e0e0d8', .8)
    for i in range(12): m.add(box(.5, .05, 5), wl, p=(0, 10.62, -55 + i * 10))
    m.add(box(.5, .05, 70), S('#d8b030', .8), p=(-8, 10.62, -25), r=(0, -.15, 0))
    m.add(box(5, 8, 22, .3), HULLG, p=(13, 14.5, -5)); m.add(box(6, 3, 10, .3), HULLG, p=(13, 20, -2)); m.add(box(6.2, 1, 10.2), GLASS, p=(13, 20.3, -2))
    m.add(box(3.5, 6, 6, .3), HULLG, p=(13, 21, -11)); m.add(rod((13, 21, -2), (13, 32, -2), .4, 6, .2), HULLG); m.add(box(8, .4, .4), HULLG, p=(13, 28, -2))
    j = m.joint((13, 25, 1), (0, 1, 0), 2, 0, 1); m.add(box(5, 1.5, .3), DARK, p=(13, 25, 1), j=j)
    m.add(box(15.5, .3, .5), S('#ffffff', .5, t=1), p=(1, 10.7, 58))
    for i in range(6): m.add(box(1.5, 2, 3), HULLG, p=(-12, 7, -50 + i * 18)); m.add(box(1.5, 2, 3), HULLG, p=(12, 7, -50 + i * 18))
    m.add(ball(1.6, 10, 6), S('#d0d0d0', .5), p=(13, 23, 1)); m.add(box(5, .3, .3), HULLG, p=(13, 30.5, -2)); m.add(box(3, 2, 3), DARK, p=(13, 25, -11))
    for x, z in ((-13, 50), (12, 45), (-14, -58), (14, -58)): m.add(cyl(1.2, 2, 8), HULLG, p=(x, 9.5, z)); m.add(ball(1, 8, 6), S('#d0d0d0', .5), p=(x, 11.2, z))
    for i in range(5): m.add(rod((15.2, 10, -30 + i * 14), (19, 13, -30 + i * 14), .12, 4), DARK)
    greebles(m, (13, 18.5, -5), 4, 18, 8, 1.0, [HULLG, DARK], 3)
    return m

def cruiser():
    m = Model('cruiser', ground=False, finish='panel', seam=6); L = 80; red = S('#6a2a22', .7); deck = S('#6a5a48', .8, d=3)
    m.add(shiphull(L, 7, 5), HULLG, paint=lambda p, n: red if p.y < .3 else deck if n.y > .8 else HULLG, sharp=50)
    m.add(box(8, 4, 26, .3), HULLG, p=(0, 7, -2)); m.add(box(6, 4, 10, .3), HULLG, p=(0, 11, 5)); m.add(box(7, 2.5, 5, .3), HULLG, p=(0, 14, 7)); m.add(box(7.1, .8, 5.1), GLASS, p=(0, 14.3, 7))
    m.add(cyl(2, 8, 12, 1.7), HULLG, p=(0, 12, -6)); m.add(cyl(1.75, 1, 12), DARK, p=(0, 16, -6))
    m.add(rod((0, 14, 4), (0, 26, 3), .35, 6, .15), HULLG); m.add(box(7, .3, .3), HULLG, p=(0, 22, 3.3))
    for z, d in ((24, 1), (16, 1), (-26, -1)):
        y = 6.5 if abs(z) > 20 else 8
        m.add(cyl(3, 3, 12), HULLG, p=(0, y - 1.5, z)); m.add(box(5, 2.2, 6, .4, taper=(.8, .8)), HULLG, p=(0, y + 1, z))
        for x in (-1, 1): m.add(rod((x, y + 1, z), (x, y + 1.8, z + d * 10), .3, 6), DARK)
    m.add(box(14.2, .6, 30), S('#ffffff', .5, t=1), p=(0, 3.5, -2))
    m.add(box(4, 1.2, .3), DARK, p=(0, 24, 3.2)); m.add(ball(1.1, 8, 6), S('#d0d0d0', .5), p=(0, 16.2, 7))
    for sx in (1, -1):
        m.add(hull([(-3, .3, .3), (0, 1, .7), (3, .2, .3)], 8), S('#c8c8c0', .6), p=(sx * 5.2, 6.5, -8))
        m.add(cyl(.9, 1.5, 8), HULLG, p=(sx * 5, 6, 8)); m.add(rod((sx * 5, 6.8, 8), (sx * 5, 8, 11), .15, 5), DARK)
    greebles(m, (0, 9, -12), 6, 5, 6, .9, [HULLG, DARK], 4); greebles(m, (0, 5.3, 32), 4, 5, 5, .7, [HULLG, DARK], 5)
    return m

def sailboat():
    m = Model('sailboat', ground=False); W_ = S('#e8e4dc', .4); sail = S('#f2eee4', .9, d=4)
    m.add(shiphull(9, 1.5, .9), W_, paint=lambda p, n: S('#1e3a5a', .4) if p.y < .1 else (WOOD if n.y > .8 else W_), sharp=50)
    m.add(box(1.4, .6, 2.5, .15), W_, p=(0, 1.2, -.5)); m.add(rod((0, 1, .8), (0, 12, .8), .09, 6, .06), STEEL); m.add(rod((0, 2.2, .8), (0, 2.2, -3.5), .06, 6), STEEL)
    m.add(solid(grid(6, 6, lambda u, v: (.5 * math.sin(u * PI) * (1 - v), 2.3 + v * 9.4, .7 - u * 4.1 * (1 - v * .97))), .02), sail)
    m.add(solid(grid(5, 5, lambda u, v: (.4 * math.sin(u * PI) * (1 - v), 1.6 + v * 9 + u * .5 * (1 - v), 4.3 - v * 3.3 - u * 3 * (1 - v * .97))), .02), S('#ffffff', .9, t=1, d=4))
    for sx in (1, -1): m.add(rod((sx * 1.4, .9, .5), (0, 10, .8), .015, 3), STEEL); m.add(box(.04, .25, 1.6), GLASS, p=(sx * .7, 1.25, -.5))
    m.add(rod((0, 11.8, .8), (0, 1, -4.3), .015, 3), STEEL)
    return m

def torpedo():
    m = Model('torpedo', ground=False)
    m.add(lathe([(.1, -3), (.27, -2), (.27, 2.4), (.15, 2.9), (0, 3)], 10), S('#50565c', .4, .8), M(r=(PI / 2, 0, 0)))
    for i in range(4): m.add(box(.03, .5, .5), DARK, M((0, 0, -2.7), (0, 0, i * PI / 2)) @ M((0, .25, 0)))
    return m

def starship(name='starship', foe=False):
    """X-Caliber's dart"""
    m = Model(name, ground=False, finish='panel', seam=1.2); P = S('#ffffff', .3, .6, t=1, d=1, v=.08); G = S('#8c9096', .4, .8, d=1, v=.1); glow = S('#ff5030' if foe else '#40c8ff', .3, e=5)
    m.add(hull([(-4, 1.2, .5, 0, 0, 1.3), (-1, 1.6, .8, 0, 0, 1.3), (2, .9, .55, 0, 0, 1.3), (6, .05, .05, -.1, 0, 1.3)], 8), G, sharp=25)
    m.add(hull([(-1, .5, .3, .6), (1, .5, .4, .6), (3, .1, .1, .3)], 10), GLASS)
    for sx in (1, -1):
        if foe: poly = [(1, 3), (5.5, 1), (6, -3.5), (3.5, -2.5), (1, -4)]
        else: poly = [(1, 2.5), (5, -3), (5, -4.2), (1, -3.6)]
        m.add(extrude([(sx * x, z) for x, z in poly], .3, 'y', .1), P)
        m.add(extrude([(sx * 1.8, .5), (sx * 3.8, -2.2), (sx * 1.8, -2.8)], .5, 'y', .1), G)
        m.add(lathe([(.5, -1.5), (.65, -1), (.6, 1), (.3, 1.6)], 12), G, M((sx * 1.7, 0, -3), (PI / 2, 0, 0)))
        m.add(cyl(.45, .1, 12), glow, p=(sx * 1.7, 0, -4.52), r=(PI / 2, 0, 0))
        m.add(rod((sx * 4.6, 0, -3), (sx * 4.6, 0, 1.5), .12, 6), DARK)
        m.add(box(.08, .08, 3), glow, p=(sx * 1.25, .1, 0), r=(0, -sx * .2, 0))
        fin(m, (sx * 1.2, .4, -1.5), (sx * 2.2, 2.0, -3.6), 2.2, .8, .1, P)
        m.add(torus(.5, .07, 12, 4), DARK, p=(sx * 1.7, 0, -4.5), r=(PI / 2, 0, 0)); m.add(torus(.66, .05, 12, 4), DARK, p=(sx * 1.7, 0, -3.6), r=(PI / 2, 0, 0))
        m.add(rod((sx * 3.2, .2, -2.5), (sx * 3.2, .2, 0 if foe else -1), .1, 6), DARK)
        m.add(box(.3, .12, .8, .03), G, p=(sx * 2.6, .2, -2.9)); m.add(rod((sx * .5, .3, 3.5), (sx * .5, .3, 6.4), .04, 4), STEEL)
        greebles(m, (sx * 2.3, .25, -1.8), .5, 1.2, 4, .14, [G, DARK], 7)
    for i in range(6): m.add(box(.5 + (i % 2) * .3, .2, .4, .04), DARK, p=((i % 3 - 1) * .5, .72 - i * .02, -1.5 - i * .35))
    return m

def chairlift():
    m = Model('chairlift'); Y = S('#c8a020', .5, .4, d=1)
    m.add(cyl(.5, 12, 10, .35), STEEL, p=(0, 6, 0)); m.add(box(8, .5, .6, .05), STEEL, p=(0, 12, 0))
    for sx in (1, -1):
        m.add(box(.4, .3, 4), DARK, p=(sx * 3.6, 12.3, 0))
        z = sx * 6
        m.add(rod((sx * 3.6, 12.3, z), (sx * 3.6, 9.5, z), .05, 5), STEEL); m.add(box(2.2, .1, .6, .03), Y, p=(sx * 3.6, 9.3, z)); m.add(box(2.2, .6, .08, .03), Y, p=(sx * 3.6, 9.7, z - .3))
        m.add(rod((sx * 3.6, 12.3, -40), (sx * 3.6, 12.3, 40), .04, 4), DARK)
    return m

def all_():
    return [racer(), sedan(), tank(), cannon(), warthog(), bomber(), fighter(), jet(), missile(), rocket(), bomb(), carrier(), cruiser(), sailboat(), torpedo(), starship(), starship('raider', True), chairlift()]
