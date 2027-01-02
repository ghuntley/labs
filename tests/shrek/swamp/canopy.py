"""The roof of the swamp: great limbs reaching in from the giants round the clearing, hung with moss."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from craft import *
from house import BARK

ROOF = M('flora', var=0, sway='tree', shadow=0, k=.5)
MOSS = M('flora', var=0, sway='hang', shadow=0, k=.6)
GIANTS = [(-24, -22), (19, -21), (-9, -33), (8, -34), (-28, -8), (-26, 10), (-21, 25), (-13, 36), (15, 39), (24, 40), (30, -15)]
C = V((0, 0, 6))


def mass(s, c, r, n=10, size=None, dark=.7):
    """A broad clump of leaves seen mostly from below."""
    c = V(c); size = size or r * .55
    for i in range(n):
        a = i * 2.4 + rnd(); d = math.sqrt((i + .5) / n)
        q = V((math.cos(a) * d, rnd(-.25, .3) - d * .2, math.sin(a) * d))
        p = c + q * r
        fn = (UP * 1.0 + q * .9 + rv(.6)).normalized(); t1 = perp(fn); t1 = (t1 + rv(.5)); t1 = (t1 - fn * t1.dot(fn)).normalized(); t2 = fn.cross(t1)
        z = size * rnd(.8, 1.25); k = dark * rnd(.75, 1.1)
        kind = pick(('canopy', 'canopy2', 'oak', 'oak2'))
        sprig(s, p, t1 * z, t2 * z, cell(kind), (min(1, k * 1.05), min(1, k), min(1, k * .85)), ROOF, (q * .8 + V((0, -.5, 0))).normalized(), sway=.25, occ=clamp(.3 + .4 * d + rnd(0, .2)))


def limb(s, a, b, r=.7, hang=1.0, low=8.5):
    a, b = V(a), V(b); d = b - a; L = d.length; side = d.cross(UP).normalized()
    pts = [a, a + d * .3 + UP * 2.2 + side * jit(1.5), a + d * .65 + UP * 2.6 + side * jit(2), b + UP * 1.2]
    P = gnarl(s, BARK, pts, r, r * .18, n=8, step=1.6, depth=.14, col=mossy((.7, .7, .7), amt=.7))
    N = len(P)
    for i in range(int(N * .35), N, max(1, N // 6)):
        p = P[i]
        mass(s, p + UP * 1.2, rnd(3.2, 4.6), 9)
        if R.random() < .8 * hang:
            ln = min(rnd(2.5, 5.5), p.y - low)
            if ln > 1: dangle(s, p, ln, ln * .7, 'moss', (.8, .85, .7), n=2, m=MOSS)
    for k in range(3):
        i = int(N * rnd(.3, .8)); p = P[i]; sg = 1 if k % 2 else -1
        e = p + (d.normalized() * .6 + side * sg).normalized() * rnd(4, 7) + UP * rnd(-.5, 1.5)
        Q = gnarl(s, BARK, [p, p.lerp(e, .5) + UP * .8, e], r * .4, .06, n=6, step=1.5, col=mossy((.7, .7, .7), amt=.6))
        mass(s, e + UP * .6, rnd(3, 4), 8)
        ln = min(rnd(2, 4.5), e.y - low)
        if ln > 1 and R.random() < hang: dangle(s, Q[len(Q) // 2], ln, ln * .7, pick(('moss', 'moss', 'vine')), (.8, .85, .7), n=2, m=MOSS)
    mass(s, P[-1] + UP * .8, 4.5, 12)


def build():
    G = Ground('swamp-home', -60, -60, 60, 70, 2)
    s = Scene('canopy', ao=0)
    slide = [V(p) for p in G.L['slide']]
    near_slide = lambda p: min((V((p.x - q.x, 0, p.z - q.z)).length for q in slide))
    for i, (x, z) in enumerate(GIANTS):
        o = V((x, G(x, z), z)); to = V((C.x - x, 0, C.z - z)); D = to.length; to.normalize()
        for k, off in enumerate((-.55, .05, .6)):
            a = math.atan2(to.x, to.z) + off + jit(.15); d = ring(a)
            reach = min(D * .62, rnd(11, 16))
            y0 = rnd(11, 14)
            e = o + d * reach; e.y = o.y + y0 + rnd(1, 3)
            # keep the stump's crown and the slide clear
            if (V((e.x, 0, e.z + 15))).length < 9: e.y = max(e.y, 19)
            if near_slide(e) < 8: continue
            st = o + d * .6; st.y = o.y + y0 - 1.5
            limb(s, st, e, rnd(.6, .85), low=10.5)
    # a high vault over the middle, leaving gaps for the sun
    for i in range(46):
        a = i * 2.4; d = math.sqrt((i + .5) / 46)
        x, z = math.sin(a) * d * 26, 4 + math.cos(a) * d * 36
        if math.hypot(x - 2, z + 6) < 8 or math.hypot(x + 12, z - 2) < 5 or math.hypot(x + 12, z - 16) < 5 or math.hypot(x - 12, z - 20) < 5: continue
        if near_slide(V((x, 0, z))) < 8: continue
        mass(s, (x, 21 + 3 * nz(x * .05, z * .05) - d * 3, z), 6.5, 8, 4.2, .6)
    # a dark wall of crowns behind the house
    for i in range(26):
        a = lerp(1.7, 4.6, i / 25) + jit(.05); d = ring(a) * rnd(30, 38)
        p = V((d.x, rnd(14, 24), -8 + d.z))
        mass(s, p, 7, 8, 4.5, .6)
    s.export('assets/swamp/canopy.glb', meta=False)


if __name__ == '__main__':
    run({'canopy': build})
