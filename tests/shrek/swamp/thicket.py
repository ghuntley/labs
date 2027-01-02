"""The yard on the night the mob comes: gnarled trees close in round the place they gather,
with a screen of stakes and reeds on the west side for Shrek to creep behind."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from homely import *

CROWN = M('flora', var=0, sway='tree', shadow=0, k=.5)
REED = M('flora', var=0, sway='plant', k=.6)
TRUNK = lit('bark', (1.5, 1.5, 1.6), var=.04, uv=.6, moss=.3, pom=1.4, wet=.25, macro=.6)
TURF = lit('moss', (1.0, 1.05, .8), var=0, uv=.8, sss=.3)
FUNGUS = lit('bone', (.9, .7, .5), var=.15, rough=.7)
CATTAIL = lit('burlap', (.6, .4, .25), var=.15, uv=4)
COL = mossy((.85, .85, .85), amt=.7)


def tree(s, G, o, inward, r=1.0, h=11, reach=5.0, low=3.0, near=True):
    """A leaning swamp tree with buttress roots and a limb reaching over the clearing."""
    o = V(o); d = V(inward).normalized(); side = d.cross(UP).normalized()
    col = COL
    pts = [o - UP * .6, o + UP * 1.5 + side * jit(.2), o + UP * h * .4 + d * .5 + side * jit(.6), o + UP * h * .7 + d * 1.0 + side * jit(.8), o + UP * h + d * 1.6]
    P = gnarl(s, TRUNK, pts, r, r * .45, n=28 if near else 9, step=.4 if near else 1.4, flutes=7, depth=.22, twist=.35, knots=.16, flare=.7, col=col)
    s.post(o.x, o.y - 1, o.z, r * 1.05, 8)
    # buttress roots
    for i in range(6 if near else 3):
        a = i / 6 * TAU + jit(.3); e = ring(a)
        L = r * rnd(2.2, 3.4); q = o + e * L; q.y = G(q.x, q.z) - .25
        m1 = o + e * L * .45 + UP * r * .45; m2 = o + e * L * .75 + UP * r * .12
        rootlet(s, TRUNK, [o + e * r * .5 + UP * r * 1.5, m1, m2, q], r * .38, r * .08, forks=1 if near else 0, n=12 if near else 5, step=.35 if near else .6, col=col)
        if near and i % 2 == 0:
            c = m1.lerp(m2, .4) + UP * r * .2; s.blob(TURF, c.x, c.y, c.z, r * .3, (1.3, .45, 1.1), sub=2, rough=.3)
    # the limb over the clearing
    for k, (y0, off, ln) in enumerate(((h * .48, jit(.3), reach), (h * .62, .9, reach * .8), (h * .7, -.9, reach * .8))):
        if not near and k: break
        a = math.atan2(d.x, d.z) + off; e = ring(a)
        st = o + UP * y0 + d * .5
        end = st + e * ln + UP * rnd(.6, 1.6)
        Q = gnarl(s, TRUNK, [st, st + e * ln * .35 + UP * .9, st + e * ln * .7 + UP * 1.0 + side * jit(.5), end], r * .45, .08, n=12 if near else 6, step=.5 if near else .8, depth=.14, col=col)
        N = len(Q)
        for i in range(max(1, N // 4), N):
            p = Q[i]
            if i % 2 == 0 and R.random() < .8:
                ln2 = min(rnd(1.4, 3.0), p.y - o.y - low)
                if ln2 > .8: beard(s, p - UP * .1, ln2, ln2 * rnd(.5, .75), (.8, .85, .75), n=3)
            if i > N * .4 and i % 3 == 0:
                leafy(s, p + UP * .7 + rv(.6), rnd(1.5, 2.2), 10, 1.1, ('oak', 'oak2', 'canopy'), (.8, .85, .75), CROWN, sway=.3)
        leafy(s, end + UP * .5, 2.2, 12, 1.2, ('oak', 'oak2', 'canopy'), (.8, .85, .75), CROWN, sway=.3)
        # a crooked twig or two
        if near:
            for _ in range(2):
                p = Q[int(N * rnd(.3, .7))]; f = (e + side * pick((-1, 1)) + UP * rnd(-.2, .5)).normalized()
                gnarl(s, TRUNK, [p, p + f * 1.0 + UP * .3, p + f * 2.0 + rv(.4)], .12, .03, n=5, step=.6, depth=.1, col=col)
    leafy(s, P[-1], 3.2, 14, 1.8, ('canopy', 'canopy2', 'oak'), (.7, .75, .7), CROWN, sway=.3)
    # ferns and ivy at the foot
    if near:
        for i in range(3):
            q = o + (d + side * jit(1.4)).normalized() * (r * 1.7); q.y = G(q.x, q.z)
            fern(s, q, rnd(1.0, 1.5), 7, (.8, .9, .75))
        # a creeper winding up the trunk, and bracket fungus
        a0 = math.atan2(d.x, d.z) - 1.2
        Q = [P[min(len(P) - 1, int(t * len(P) * .45))] + ring(a0 + t * 3.5) * r * (1.12 - t * .3) for t in [i / 14 for i in range(15)]]
        s.tube(TRUNK, Q, [.07 - .04 * i / 14 for i in range(15)], 5)
        for i in range(1, 14):
            fn = (Q[i] - P[min(len(P) - 1, int(i / 14 * len(P) * .45))]); fn.y = 0; fn.normalize()
            sprig(s, Q[i] + fn * .08 + rv(.1), fn.cross(UP).normalized() * .35, UP * .4, cell('ivy'), (.8, .9, .7), STILL, fn, sway=0, occ=.8)
        f0 = math.atan2(d.x, d.z) + .5
        for i in range(4):
            fn = ring(f0 + jit(.3)); c = o + fn * r * 1.02 + UP * (1.3 + i * .28 + jit(.08))
            s.lathe(FUNGUS, [(0, -.03), (.2, -.01), (.24, .02), (.15, .06), (0, .07)], c.x, c.y, c.z, n=10, arc=PI, a0=math.atan2(fn.x, fn.z) - PI / 2, s=rnd(.7, 1.3))


def reeds(s, p, h=2.0, n=7, spread=.35):
    p = V(p)
    blades(s, p, n, h, .04, '#2c3c18', '#7a8a40', lean=.3, seg=4, spread=spread, m=REED)
    for _ in range(2):
        tussock(s, p + V((jit(spread), 0, jit(spread))), h * rnd(.7, 1.0), 2, (.8, .85, .7), pick(('reeds', 'cattail', 'grass2')), lean=.15, m=REED, seg=3)
    for _ in range(n // 3):
        o = p + V((jit(spread), 0, jit(spread))); top = o + V((jit(.25), h * rnd(.95, 1.25), jit(.25)))
        stalk(s, [o, o.lerp(top, .5), top], .013, '#4a5a24', REED)
        d = (top - o).normalized()
        s.tube(CATTAIL, [top - d * .4, top - d * .38, top - d * .14, top - d * .12], [.02, .042, .042, .02], 5)


def spike(s, x, z, y, h=1.3, r=.09, lean=(0, 0)):
    with s.at(x, y, z, rx=lean[0] + jit(.12), rz=lean[1] + jit(.12)):
        sd = rnd(0, 9)
        prof = [(r * 1.1, -.3), (r, h * .4), (r * .95, h * .75), (r * .8, h), (r * .4, h + r * 2.2), (0, h + r * 4)]
        s.lathe(DARKWOOD, prof, n=7, sharp=50, rfn=lambda a, yy, rr: rr * (1 + .18 * nz(math.cos(a) * 2 + sd, yy * 2, math.sin(a) * 2)),
                cols=[.6, .8, .9, 1, 1, 1])


def palisade(s, G, pts, gap=.32, h=(1.0, 1.7), skip=.15):
    P = [V((x, 0, z)) for x, z in pts]
    for a, b in zip(P, P[1:]):
        n = max(1, int((b - a).length / gap))
        for i in range(n):
            if R.random() < skip: continue
            q = a.lerp(b, (i + rnd(0, .6)) / n) + V((jit(.1), 0, jit(.1)))
            spike(s, q.x, q.z, G(q.x, q.z), rnd(*h), rnd(.06, .11))


def build():
    G = Ground('swamp-home', -40, -30, 40, 50, 1); N = G.L['night']
    s = Scene('thicket', ao=.8, reach=2.0)
    cx, cz = N['at']; C = V((cx, 0, cz))
    on = lambda x, z, dy=0: V((x, G(x, z) + dy, z))
    with s.only('night'):
        for (x, z, r) in N['trees']:
            o = on(x, z); d = C - o; d.y = 0
            tree(s, G, o, d, r, rnd(10, 13), min(d.length * .55, 5.5), low=3.2)
        for i, (x, z, r) in enumerate(N['far']):
            grow(s, 'swamp_tree' if i % 3 else 'cypress', on(x, z), r * .75)
        # undergrowth between the trunks
        for (x, z, r) in N['bushes']:
            grow(s, 'bush', on(x, z), r * 1.1)
            grow(s, 'fern', on(x + (cx - x) * .12, z + (cz - z) * .12), 1.4)
            for _ in range(3):
                q = on(x + jit(r * 1.3), z + jit(r * 1.3)); tussock(s, q, rnd(.7, 1.2), 3, (.8, .85, .7), pick(('grass', 'grass2', 'reeds')), m=REED)
        # cover along Shrek's way round
        for line in N['screens']:
            palisade(s, G, line, .38, (.7, 1.5), .3)
            P = [V((x, 0, z)) for x, z in line]
            for a, b in zip(P, P[1:]):
                n = max(1, int((b - a).length / .8))
                for i in range(n):
                    q = a.lerp(b, (i + .5) / n) + V((jit(.25), 0, jit(.25)))
                    reeds(s, on(q.x, q.z, -.05), rnd(1.5, 2.2), 6)
        for (x, z, h) in N['reeds']: reeds(s, on(x, z, -.05), h, 8, .5)
        for line in N['stakes']: palisade(s, G, line, .3, (.8, 1.6), .2)
        # a fallen trunk behind the clearing
        a, b = [on(*p, .35) for p in N['log']]
        gnarl(s, TRUNK, [a, a.lerp(b, .5) + UP * .15, b], .55, .4, n=12, step=.6, col=mossy(amt=1), jag=1.0)
        gnarl(s, TRUNK, [a.lerp(b, .4), a.lerp(b, .45) + V((.3, 1.2, -.2)), a.lerp(b, .5) + V((.6, 1.8, -.3))], .16, .05, n=6, step=.5, col=COL)
        for i in range(6):
            q = a.lerp(b, i / 5) + V((0, 0, -.7)); fern(s, on(q.x, q.z), rnd(.9, 1.3), 6, (.8, .9, .75))
        # old stumps and stones at the edge
        for (x, z) in N['stumps']:
            with s.at(x, G(x, z), z): stump(s, rnd(.3, .45), rnd(.5, .9), m=TRUNK, roots=4)
            s.post(x, G(x, z), z, .4, 1, nocam=True)
        for _ in range(18):
            a = rnd(-2.0, 2.0); d = rnd(5.5, 8); q = C + ring(a) * d
            stone(s, ROCK, q.x, G(q.x, q.z), q.z, rnd(.15, .4), moss=.8, sub=1)
    s.export('assets/swamp/thicket.glb', rays=8)


if __name__ == '__main__':
    run({'thicket': build})
