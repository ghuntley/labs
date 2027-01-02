# Hero vehicles, aircraft and ships for land_bake.py. Same frames and sizes as the models
# they replace: x right, y up, z forward.
import math, random
import bmesh
from mathutils import Vector, noise
from kit import *

def S(c, r=.6, m=0.0, k=PAINT, **rec):
    """A material with a painting recipe."""
    key = repr((c, r, m, k, sorted(rec.items()))); S.seen = getattr(S, 'seen', {})
    if key not in S.seen:
        mt = M(c, r + len(S.seen) * 1e-5, m, k); mt.rec = rec; S.seen[key] = mt
    return S.seen[key]
def hx(c): return list(hexc(c))

def decal(m, t, c, u, v, s, **k): m.decals.append(dict(t=t, c=list(c), u=list(u), v=list(v), s=s, **k))
def sides(m, t, x, y, z, s, **k):
    """The same marking on both flanks."""
    decal(m, t, (x, y, z), (0, 0, -1), (0, 1, 0), s, **k); decal(m, t, (-x, y, z), (0, 0, 1), (0, 1, 0), s, **k)

def spline(st, n=4):
    """Catmull-Rom through a list of tuples."""
    out = []; L = len(st)
    for i in range(L - 1):
        p0, p1, p2, p3 = st[max(0, i - 1)], st[i], st[i + 1], st[min(L - 1, i + 2)]
        for j in range(n):
            t = j / n; out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return out + [tuple(st[-1])]

def body(m, mat, st, n=24, sq=3.0, sub=3, taper=1.0, cap=True):
    """Smooth hull. st: (z, halfwidth, y0, y1[, xoff]). taper narrows the top."""
    secs = []
    for s in spline(st, sub):
        z, w, y0, y1 = s[:4]; xo = s[4] if len(s) > 4 else 0; w = max(w, .005); cy, hh = (y0 + y1) / 2, max((y1 - y0) / 2, .005); ring = []
        for i in range(n):
            a = 2 * math.pi * i / n; c, q = math.cos(a), math.sin(a); e = 2 / sq
            X = math.copysign(abs(c) ** e, c); Y = math.copysign(abs(q) ** e, q)
            ring.append((xo + w * X * (1 - (1 - taper) * max(0, Y)), cy + hh * Y, z))
        secs.append(ring)
    return m.loft(mat, secs, cap)

def shell(m, mat, f, nu, nv, th=.02):
    """A sheet with thickness."""
    P = [[Vector(f(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    def nrm(i, j):
        a = P[j][min(nu, i + 1)] - P[j][max(0, i - 1)]; b = P[min(nv, j + 1)][i] - P[max(0, j - 1)][i]; return a.cross(b).normalized()
    bm = bmesh.new()
    A = [[bm.verts.new(P[j][i]) for i in range(nu + 1)] for j in range(nv + 1)]
    B = [[bm.verts.new(P[j][i] - nrm(i, j) * th) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((A[j][i], A[j][i + 1], A[j + 1][i + 1], A[j + 1][i])); bm.faces.new((B[j][i], B[j + 1][i], B[j + 1][i + 1], B[j][i + 1]))
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for (i, j), (k, l) in zip(rim, rim[1:] + rim[:1]): bm.faces.new((A[j][i], B[j][i], B[l][k], A[l][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return m.add(bm, mat)

RUB = lambda: S('#232221', .9, 0, MATTE, kind='rubber')
IRON = lambda: S('#2e2e2e', .6, .6, METAL, kind='metal', wear=.6)
CHROME = lambda: S('#c4c8cc', .15, 1, METAL, kind='chrome')
GLASS_ = lambda: S('#141c22', .06, .2, GLASS, kind='glass')
LAMP_ = lambda: S('#d8d4c4', .15, .5, GLOW, kind='lamp')
TAIL = lambda: S('#8a1008', .2, 0, GLOW, kind='lamp', glow=.6)
DARK = lambda: S('#121212', .8, 0, MATTE, kind='matte', dirt=0)

def wheel(m, x, y, z, r, w, hub, n=24, lugs=True, style='mil', cap=None):
    s = 1 if x >= 0 else -1; rub = RUB()
    with m.at(x, y, z, rz=-90 * s):
        m.lathe(rub, [(r * .58, -w / 2), (r * .82, -w * .52), (r * .95, -w * .45), (r * .985, -w * .3), (r * .985, w * .3), (r * .95, w * .45), (r * .82, w * .52), (r * .58, w / 2)], n=n)
        if lugs:
            k = 16 if r > .4 else 14
            for i in range(k):
                a = i / k * 360
                with m.at(ry=-a):
                    for sd in (-1, 1): m.box(rub, .03, w * .42, r * .13, r * .985, sd * w * .2, 0, rx=sd * 25)
        if style == 'white': m.lathe(S('#cfcabd', .7, 0, MATTE, kind='rubber'), [(r * .8, w * .525), (r * .64, w * .515)], n=n)
        if style == 'alloy':
            m.lathe(DARK(), [(r * .62, w * .3), (0, w * .3)], n=n); m.lathe(hub, [(r * .64, w * .46), (r * .6, w * .47), (r * .57, w * .3)], n=n)
            for i in range(6):
                with m.at(ry=i * 60): m.box(hub, r * .5, .03, r * .13, r * .33, w * .4, 0)
            m.cyl(hub, r * .16, .05, 0, w * .42, 0, n=10)
        else:
            m.lathe(hub, [(r * .62, w * .44), (r * .58, w * .46), (r * .52, w * .36), (r * .42, w * .18), (r * .3, w * .2), (r * .2, w * .3), (r * .14, w * .5), (0, w * .52)], n=n)
            if cap: m.lathe(cap, [(r * .4, w * .22), (r * .36, w * .4), (r * .2, w * .52), (0, w * .56)], n=n)
            else:
                for i in range(5): a = i * 1.2566; m.cyl(hub, r * .035, .04, r * .27 * math.cos(a), w * .26, r * .27 * math.sin(a), n=4)
        m.lathe(DARK(), [(0, -w * .3), (r * .6, -w * .3)], n=12)

def fender(m, mat, x, y, z, r, w, a0=0, a1=180, drop=.12, nu=14):
    s = 1 if x >= 0 else -1
    def f(u, v):
        a = math.radians(a0 + (a1 - a0) * u); q = v if s > 0 else 1 - v
        rr = r - drop * max(0, (q - .55) / .45) ** 2
        return (x + s * (q - .5) * w, y + rr * math.sin(a), z + rr * math.cos(a))
    shell(m, mat, f, nu, 5, .025)

def lamp(m, x, y, z, r, rim, lens=None, d=1):
    m.cyl(rim, r * 1.12, r * .9, x, y, z, axis='z', n=16); m.cyl(lens or LAMP_(), r * .92, .02, x, y, z + d * r * .46, axis='z', n=16)

def jerrycan(m, mat, x, y, z, ry=0):
    with m.at(x, y, z, ry=ry):
        m.box(mat, .34, .42, .16, 0, .21, 0, b=.02); m.box(mat, .2, .04, .1, -.04, .45, 0); m.cyl(mat, .03, .06, .12, .44, 0, n=8, rz=-30)

OLIVE = '#565a3c'

# ---------------------------------------------------------------- truck
def truck(m, burnt=False, us=False):
    b = S('#2e2a26' if burnt else OLIVE, .6, .1, PAINT, rust=1.8 if burnt else .4, wear=2.0 if burnt else .8, tint=not burnt)
    b2 = S('#2a2622' if burnt else '#4c5036', .65, .1, PAINT, rust=1.8 if burnt else .4, wear=2.0 if burnt else .8, tint=not burnt, marks=False)
    ir, gl, cv = IRON(), (DARK() if burnt else GLASS_()), S('#6f6a4c', .95, 0, CLOTH, kind='cloth', stitch=.7)
    wd = S('#3a3028' if burnt else '#5a5a40', .8, 0, WOOD, kind='wood', tex='b_plank')
    for s in (-1, 1): m.box(ir, .1, .22, 5.9, s * .45, .78, -.1)
    for z in (-2.8, -1.8, -.6, .6, 1.8, 2.7): m.box(ir, .9, .12, .1, 0, .78, z)
    for z in (2.05, -1.25, -2.4):
        m.cyl(ir, .07, 1.9, 0, .52, z, axis='x', n=8); m.ball(ir, .17, .1, .52, z, n=10, m=6)
        for s in (-1, 1):
            wheel(m, s * 1.02, .52, z, .52, .3, b2, n=18)
            if z < 0: m.cyl(RUB(), .51, .28, s * .7, .52, z, axis='x', n=14)
            m.box(ir, .08, .08, 1.1, s * .5, .66, z)
    m.rod(ir, (0, .7, .8), (.1, .55, -1.25), .04)
    # bonnet and wings
    body(m, b, [(1.35, .66, .95, 1.78), (1.8, .62, .98, 1.78), (2.6, .56, 1.0, 1.74), (2.9, .52, 1.02, 1.68), (2.98, .46, 1.06, 1.6)], n=24, sq=4.5)
    m.box(DARK(), .78, .52, .04, 0, 1.33, 2.985)
    for i in range(9): m.box(b2, .025, .52, .03, -.36 + i * .09, 1.33, 3.01)
    for s in (-1, 1):
        for i in range(8): m.box(b2, .02, .26, .035, s * (.625 - i * .006), 1.42, 1.6 + i * .09, ry=s * 20)
        fender(m, b, s * .93, .56, 2.05, .7, .62, 5, 178, .16)
        m.box(b, .5, .04, .95, s * .98, .72, .88); m.box(b2, .04, .3, .5, s * .74, .95, 1.4)
        lamp(m, s * .78, 1.42, 2.72, .11, b2); m.rod(b2, (s * .78, 1.2, 2.7), (s * .78, 1.35, 2.7), .03)
        m.tube(ir, [(s * .62, 1.25, 2.95), (s * .64, 1.6, 2.95), (s * .95, 1.6, 2.9), (s * .98, 1.2, 2.85)], .015, n=5)
        m.cyl(LAMP_(), .04, .05, s * 1.0, 1.3, 2.3, axis='z', n=8)
    m.tube(ir, [(-.6, 1.0, 3.08), (-.55, 1.68, 3.06), (.55, 1.68, 3.06), (.6, 1.0, 3.08)], .025, n=6)
    for y in (1.2, 1.45): m.rod(ir, (-.58, y, 3.08), (.58, y, 3.08), .018, n=5)
    m.box(b2, 2.3, .2, .16, 0, .82, 3.12, b=.02)
    for s in (-1, 1): m.torus(ir, .06, .018, s * .5, .82, 3.2, rz=90, n=10, m=5)
    # cab
    m.box(b, 1.9, .95, 1.35, 0, 1.33, .72, b=.06, seg=2)
    m.box(b, 1.84, .12, 1.3, 0, 2.42, .68, b=.05, seg=2); m.box(b2, 1.7, .03, .22, 0, 2.37, 1.4, rx=12)
    m.box(b, 1.84, .62, .08, 0, 2.08, .1, b=.02); m.box(gl, .7, .3, .02, 0, 2.12, .055)
    for s in (-1, 1):
        m.box(gl, .78, .52, .02, s * .42, 2.09, 1.33, rx=-10); m.box(b, .07, .64, .08, s * .88, 2.09, 1.33, rx=-10)
        m.box(gl, .02, .5, .95, s * .925, 2.08, .75); m.box(b, .06, .6, .2, s * .91, 2.08, .2)
        m.box(b2, .02, .03, 1.0, s * .955, 1.78, .75); m.box(DARK(), .012, .8, .012, s * .952, 1.35, .25); m.box(DARK(), .012, .8, .012, s * .952, 1.35, 1.25)
        m.box(ir, .03, .03, .14, s * .965, 1.68, .4)
        m.tube(ir, [(s * .93, 1.85, 1.3), (s * 1.18, 1.95, 1.35), (s * 1.18, 2.2, 1.35)], .012, n=4); m.box(ir, .03, .24, .15, s * 1.2, 2.15, 1.35)
        m.rod(ir, (s * .4, 2.34, 1.31), (s * .55, 2.05, 1.37), .008, n=4)
    m.box(b, .06, .6, .06, 0, 2.09, 1.34, rx=-10)
    m.cyl(b2, .22, .7, .78, .72, .0 - .05, axis='z', n=14); m.box(b2, .4, .35, .6, -.78, .72, -.05)
    with m.at(.0, 1.75, -.12, ry=90): wheel(m, .01, 0, 0, .5, .26, b2, n=18, lugs=False)
    # cargo bed
    z0, z1 = -3.2, -.28; zc, L = (z0 + z1) / 2, z1 - z0
    m.box(wd, 2.36, .1, L, 0, 1.2, zc); m.box(b2, 2.4, .14, L + .04, 0, 1.1, zc)
    for i in range(6): m.box(ir, 2.2, .14, .08, 0, .97, z0 + .2 + i * .5)
    for s in (-1, 1):
        for j in range(3): m.box(wd, .04, .15, L, s * 1.17, 1.34 + j * .17, zc)
        for i in range(6): m.box(b2, .06, .62, .07, s * 1.2, 1.45, z0 + .05 + i * (L - .1) / 5)
        m.box(RUB(), .5, .45, .02, s * .95, .72, -3.1); m.box(TAIL(), .1, .07, .04, s * .7, 1.0, -3.23)
    for j in range(3): m.box(wd, 2.34, .15, .04, 0, 1.34 + j * .17, z0); m.box(wd, 2.34, .15, .04, 0, 1.34 + j * .17, z1)
    for i in range(5): m.box(b2, .07, .55, .05, -1.1 + i * .55, 1.45, z0 - .03)
    def hoop(t, k=1.0):  # cross-section of the tilt, t 0..1 from left to right
        a = t * math.pi; c, q = -math.cos(a), math.sin(a)
        return (1.19 * k * math.copysign(abs(c) ** .45, c), 1.72 + 1.2 * k * abs(q) ** .5 if q > 0 else 1.72)
    bows = [z0 + .05 + i * (L - .1) / 4 for i in range(5)]
    if burnt:
        for z in bows: m.tube(ir, [(*hoop(i / 12), z) for i in range(13)], .025, n=5)
    else:
        def tilt(u, v):
            z = z0 + v * L; ph = ((z - bows[0]) / ((L - .1) / 4)) % 1; sag = math.sin(ph * math.pi)
            x, y = hoop(u); k = 1 - .035 * sag - .012 * noise.noise(Vector((u * 9, v * 14, 0)))
            return (x * k, 1.62 + (y - 1.62 + .1 * (1 if 0 < u < 1 else 0)) * (1 - .05 * sag), z)
        shell(m, cv, lambda u, v: tilt(u, v), 16, 24, .02)
        m.prism(cv, [(hoop(i / 16)[0], hoop(i / 16)[1] + .08) for i in range(17)], .02, z=z1 - .02)
        # rear: dark interior, side flaps and a rolled curtain
        m.prism(S('#1a1814', 1, 0, MATTE, kind='matte', dirt=0), [(hoop(i / 16)[0] * .97, hoop(i / 16)[1] + .02) for i in range(17)], .02, z=z0 + .5)
        for s in (-1, 1): shell(m, cv, lambda u, v, s=s: (s * (1.17 - u * (.25 + .25 * v)), 1.75 + v * 1.0, z0 + .02 + .03 * math.sin(u * 12)), 6, 4, .02)
        m.cyl(cv, .09, 1.7, 0, 2.72, z0 + .02, axis='x', n=10)
        rope = S('#8a7c5c', .9, 0, CLOTH, kind='cloth')
        for s in (-1, 1):
            for i in range(8): m.rod(rope, (s * 1.2, 1.66, z0 + .2 + i * .36), (s * 1.22, 1.3, z0 + .3 + i * .36), .01, n=4)
        for i in range(3): m.box(wd, .6, .4, .5, -.6 + i * .62, 1.45 + (i % 2) * .02, z0 + .3)
    m.rod(ir, (.7, 2.45, .3), (.72, 2.92, .2), .01, n=4)
    if us:
        sides(m, 'star', .955, 1.35, .75, .24, ring=True, d=.05)
        decal(m, 'star', (0, 1.77, 2.2), (1, 0, 0), (0, 0, -1), .36, d=.1)
        decal(m, 'U.S.A. 4158327', (-.6, 1.55, 2.2), (0, 0, 1), (0, 1, 0), .05, d=.1); decal(m, 'U.S.A. 4158327', (.6, 1.55, 2.2), (0, 0, -1), (0, 1, 0), .05, d=.1)
        decal(m, '2701  HQ-12', (0, .82, 3.2), (1, 0, 0), (0, 1, 0), .05, d=.05)

def truckburnt(m): truck(m, True)
def truckus(m): truck(m, us=True)

# ---------------------------------------------------------------- jeep
def jeep(m):
    b = S(OLIVE, .6, .1, rust=.4, wear=.8); b2 = S('#4c5036', .65, .1, rust=.4, wear=.8, marks=False); ir, gl = IRON(), GLASS_(); cv = S('#6f6a4c', .95, 0, CLOTH, kind='cloth')
    for z in (1.05, -1.0):
        m.cyl(ir, .05, 1.3, 0, .38, z, axis='x', n=8); m.ball(ir, .12, .15, .38, z, n=8, m=6)
        for s in (-1, 1): wheel(m, s * .67, .38, z, .38, .2, b2, n=20); m.box(ir, .06, .05, .9, s * .4, .48, z)
    for s in (-1, 1): m.box(ir, .07, .12, 3.1, s * .4, .52, 0)
    # tub
    m.box(b, 1.36, .05, 1.95, 0, .6, -.52)
    for s in (-1, 1):
        m.prism(b, [(.45, .58), (.45, 1.02), (.25, 1.02), (.1, .78), (-.35, .78), (-.5, 1.0), (-1.5, 1.0), (-1.5, .58), (-1.45, .58), (-1.3, .84), (-.7, .84), (-.55, .58)], .04, x=s * .68, plane='zy')
        m.box(b, .3, .26, .95, s * .53, .86, -1.02); m.box(b2, .06, .03, 1.0, s * .69, 1.01, -1.0)
        # front wing
        shell(m, b, lambda u, v, s=s: (s * (.48 + v * .32), .93 - .1 * max(0, u - .7) * 3 - .05 * max(0, v - .8) * 5 * .5, .45 + u * 1.2), 8, 3, .02)
        m.box(b, .02, .3, .5, s * .5, .78, .7)
        m.box(ir, .03, .08, .04, s * .515, .98, .75); m.box(ir, .03, .08, .04, s * .49, .98, 1.35)
        m.tube(b2, [(s * .7, .9, -1.2), (s * .75, .9, -1.18), (s * .75, .9, -.98), (s * .7, .9, -.96)], .012, n=4)
    m.box(b, 1.4, .44, .04, 0, .8, -1.5)
    # bonnet and grille
    body(m, b, [(.42, .52, .72, 1.17), (1.0, .5, .74, 1.16), (1.55, .47, .74, 1.13), (1.6, .46, .74, 1.12)], n=20, sq=7)
    m.box(b, .98, .5, .04, 0, .87, 1.61, b=.015)
    for i in range(9): m.box(DARK(), .045, .3, .02, -.28 + i * .07, .86, 1.625)
    for s in (-1, 1): lamp(m, s * .39, 1.0, 1.62, .085, b2); m.cyl(LAMP_(), .03, .03, s * .39, .82, 1.635, axis='z', n=8)
    m.cyl(b2, .05, .1, .62, 1.0, 1.3, axis='z', n=10)
    m.box(b2, 1.5, .13, .1, 0, .6, 1.75, b=.01)
    # screen
    with m.at(0, 1.14, .45, rx=-8):
        for y in (.03, .52): m.box(b, 1.42, .05, .05, 0, y, 0)
        for x in (-.69, 0, .69): m.box(b, .05, .52, .05, x, .27, 0)
        m.box(gl, 1.34, .46, .015, 0, .27, 0)
        m.rod(ir, (.72, .2, 0), (.86, .3, 0), .01, n=4); m.cyl(ir, .07, .02, .88, .32, 0, axis='z', n=12)
    # seats and controls
    m.box(b2, 1.3, .25, .1, 0, .98, .38)
    for s in (-1, 1):
        m.box(cv, .48, .1, .48, s * .35, .98, -.2, b=.04, seg=2); m.box(cv, .48, .42, .09, s * .35, 1.24, -.47, b=.04, seg=2, rx=-10)
        m.tube(b2, [(s * .35 - .22, .62, 0), (s * .35 - .22, .94, 0), (s * .35 - .22, .94, -.42), (s * .35 - .22, 1.3, -.52)], .015, n=5); m.tube(b2, [(s * .35 + .22, .62, 0), (s * .35 + .22, .94, 0), (s * .35 + .22, .94, -.42), (s * .35 + .22, 1.3, -.52)], .015, n=5)
    m.box(cv, 1.0, .1, .4, 0, .95, -1.15, b=.04, seg=2); m.box(cv, 1.0, .32, .08, 0, 1.15, -1.38, b=.03, seg=2, rx=-8)
    m.torus(DARK(), .19, .016, .35, 1.2, .12, rx=55, n=18, m=5); m.rod(ir, (.35, .8, .4), (.35, 1.2, .12), .02)
    for a in (0, 120, 240):
        with m.at(.35, 1.2, .12, rx=55):
            with m.at(ry=a): m.rod(ir, (0, 0, 0), (.18, 0, 0), .008, n=4)
    m.rod(ir, (0, .62, 0), (.03, .95, -.05), .01, n=4)
    m.cyl(cv, .1, 1.3, 0, 1.08, -1.5, axis='x', n=10)
    with m.at(-.36, .92, -1.64, ry=90): wheel(m, .01, 0, 0, .36, .2, b2, n=18, lugs=False)
    jerrycan(m, b2, .4, .68, -1.62)
    for s in (-1, 1): m.box(TAIL(), .08, .06, .03, s * .6, .9, -1.53); m.box(b2, .2, .08, .15, s * .5, .55, -1.58)
    wd = S('#7a5a3a', .7, 0, WOOD, kind='wood', tex='b_fine')
    m.rod(wd, (-.72, .9, -1.3), (-.72, .9, -.45), .02); m.box(ir, .02, .18, .24, -.73, .9, -1.38, b=.01)
    m.mark('seat', .35, .6, -.2)
    decal(m, 'star', (0, 1.165, 1.02), (1, 0, 0), (0, 0, -1), .3, ring=True, d=.08)
    decal(m, 'U S A  20314476', (.5, 1.02, 1.0), (0, 0, -1), (0, 1, 0), .035, d=.06); decal(m, 'U S A  20314476', (-.5, 1.02, 1.0), (0, 0, 1), (0, 1, 0), .035, d=.06)
    decal(m, '1st DIV  HQ-4', (0, .6, 1.8), (1, 0, 0), (0, 1, 0), .035, d=.04)

def pane(pts, view='side', **k): return dict(pts=[list(q) for q in pts], view=view, **k)
def line(pts, view='side', **k): return dict(line=[list(q) for q in pts], view=view, **k)
def both_x(pts): return [pts, [(-x, y) for x, y in pts]]
CH_T = dict(trim=(.75, .76, .78), tr=.2, tm=1.0, tw=.022)

def cutbody(m, mat, st, arches, n=32, sq=5, sub=6, tuck=.04, inner=.62):
    """Lower body with wheel arches cut away. arches: (z, radius, top)."""
    full = spline(st, sub); zs = sorted(set([round(s[0], 3) for s in full] + [round(c + r * math.cos(math.pi * i / 10), 3) for c, r, _ in arches for i in range(11)]))
    import numpy as np
    A = np.array(full); secs = []
    for z in zs:
        w, y0, y1 = (float(np.interp(z, A[:, 0], A[:, k])) for k in (1, 2, 3)); yb = y0
        for c, r, top in arches:
            if abs(z - c) < r: yb = max(yb, y0 + (top - y0) * math.sqrt(1 - ((z - c) / r) ** 2))
        ring = []
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n; c, q = math.cos(a), math.sin(a); e = 2 / sq; X = math.copysign(abs(c) ** e, c); Y = math.copysign(abs(q) ** e, q)
            yy = (y0 + y1) / 2 + (y1 - y0) / 2 * Y
            if abs(X) > inner: yy = max(yy, yb)
            ring.append((w * X * (1 - tuck * max(0, Y)), yy, z))
        secs.append(ring)
    return m.loft(mat, secs)

def arch(m, mat, x, y, z, r, w=.04, a0=0, a1=180):
    m.tube(mat, [(x, y + r * math.sin(math.radians(a)), z + r * math.cos(math.radians(a))) for a in [a0 + (a1 - a0) * i / 12 for i in range(13)]], w, n=6)

# ---------------------------------------------------------------- 1940s saloon
def car40(m):
    zf, zr = 1.45, -1.4
    panes = [pane([(-1.5, 1.2), (-.66, 1.2), (-.66, 1.54), (-1.1, 1.53), (-1.38, 1.42)], **CH_T), pane([(-.56, 1.2), (.5, 1.2), (.2, 1.53), (-.56, 1.54)], **CH_T)]
    panes += [pane(q, 'front', zr=(0, 1), **CH_T) for q in both_x([(.03, 1.2), (.52, 1.2), (.46, 1.52), (.03, 1.54)])]
    panes += [pane([(-.36, 1.27), (.36, 1.27), (.3, 1.46), (-.3, 1.46)], 'back', zr=(-2.2, -1), **CH_T)]
    panes += [line([(z, 1.16), (z, .5)]) for z in (-.61, .55, -1.35)] + [line([(-1.35, .5), (.55, .5)])]
    panes += [line([(-1.9, .98), (.6, 1.0), (2.1, .97)], w=.014, col=(.75, .76, .78), r=.2, m=1, bump=-1)]
    panes += [line([(1.1 + i * .07, .72), (1.14 + i * .07, .9)], w=.012) for i in range(8)]
    p = S('#808080', .2, .3, PAINT, kind='gloss', tint=True, panes=panes); ch, gl = CHROME(), GLASS_()
    for z in (zf, zr):
        for s in (-1, 1): wheel(m, s * .78, .37, z, .37, .19, p, n=24, lugs=False, style='white', cap=ch)
    m.box(DARK(), 1.3, .15, 3.8, 0, .42, 0)
    body(m, p, [(-2.38, .45, .5, .72), (-2.2, .66, .42, .98), (-1.7, .74, .4, 1.1), (-.6, .76, .4, 1.12), (.5, .72, .42, 1.13), (1.0, .52, .5, 1.13), (1.9, .4, .55, 1.1), (2.25, .33, .58, 1.02), (2.36, .2, .62, .9)], n=28, sq=3.2, sub=4)
    body(m, p, [(-2.1, .5, .9, 1.0), (-1.8, .62, .9, 1.36), (-1.25, .69, .9, 1.63), (-.4, .7, .9, 1.68), (.15, .68, .9, 1.64), (.45, .65, .9, 1.4), (.7, .6, .9, 1.1)], n=28, sq=3.4, sub=4, taper=.86)
    for s in (-1, 1):
        for z in (-.75, -.48): m.box(ch, .03, .025, .13, s * .765, 1.07, z)
        # flowing wings, open over the wheels
        for zc, st in ((zf, [(zf - 1.05, .1, .36, .44), (zf - .55, .19, .36, .72), (zf - .1, .21, .36, .93), (zf + .4, .2, .4, .86), (zf + .78, .1, .46, .64)]),
                       (zr, [(zr - .9, .1, .44, .55), (zr - .45, .2, .4, .86), (zr + .05, .21, .4, .95), (zr + .5, .18, .36, .7), (zr + .85, .1, .36, .45)])):
            with m.at(s * .77, 0, 0): cutbody(m, p, st, [(zc, .4, .7 if zc > 0 else .6)], n=20, sq=2.6, sub=4, tuck=0, inner=-2)
        m.box(RUB(), .26, .04, 1.3, s * .82, .4, .05)
        m.ball(p, .13, s * .7, .9, 1.95, s=(1, 1, 1.5), n=14, m=8); m.cyl(ch, .115, .04, s * .7, .9, 2.11, axis='z', n=16); m.cyl(LAMP_(), .095, .03, s * .7, .9, 2.125, axis='z', n=16)
        m.ball(TAIL(), .05, s * .77, .8, -1.98, s=(1, 1.4, 1), n=8, m=6)
        m.rod(ch, (s * .7, 1.1, .5), (s * .86, 1.22, .5), .012, n=4); m.cyl(ch, .06, .02, s * .88, 1.24, .5, axis='z', n=12)
    # grille and brightwork
    body(m, DARK(), [(2.15, .31, .55, 1.0), (2.34, .25, .56, .95), (2.41, .1, .6, .88)], n=16, sq=3)
    for i in range(8):
        y = .6 + i * .05; k = 1 - abs(i - 3) * .05
        m.tube(ch, [(-.33 * k, y, 2.12), (-.26 * k, y, 2.35), (0, y, 2.44), (.26 * k, y, 2.35), (.33 * k, y, 2.12)], .012, n=4)
    m.tube(ch, [(0, .58, 2.44), (0, .95, 2.38), (0, 1.1, 2.0), (0, 1.135, 1.5), (0, 1.135, .75)], .014, n=4)
    for d in (1, -1):
        m.tube(ch, [(-.92, .45, d * 2.22), (-.75, .45, d * 2.4), (0, .45, d * 2.47), (.75, .45, d * 2.4), (.92, .45, d * 2.22)], .05, n=8)
        for s in (-1, 1): m.box(ch, .06, .22, .08, s * .4, .5, d * 2.47, b=.02)
    m.box(S('#c8b880', .5, 0, MATTE, kind='matte'), .34, .15, .02, 0, .68, -2.4)

# ---------------------------------------------------------------- 1990s saloon
def car90(m):
    zf, zr = 1.38, -1.32
    panes = [pane([(-.95, 1.02), (-.34, 1.02), (-.34, 1.32), (-.78, 1.31)]), pane([(-.26, 1.02), (.78, 1.0), (.22, 1.32), (-.26, 1.32)]), pane([(-1.25, 1.03), (-1.02, 1.02), (-.86, 1.3)], tw=.015)]
    panes += [pane([(-.66, 1.0), (.66, 1.0), (.54, 1.33), (-.54, 1.33)], 'front', zr=(0, 1.2), f=.2), pane([(-.64, 1.04), (.64, 1.04), (.54, 1.33), (-.54, 1.33)], 'back', zr=(-1.8, -.5), f=.2)]
    panes += [line([(z, .98), (z, .36)]) for z in (-.3, .88)] + [line([(-1.0, .98), (-1.0, .75), (-.88, .6), (-.88, .36)]), line([(-.88, .36), (.88, .36)])]
    panes += [line([(-.7, 1.05), (-.68, 2.2)], 'top'), line([(.7, 1.05), (.68, 2.2)], 'top'), line([(-.7, -1.6), (-.68, -2.25)], 'top'), line([(.7, -1.6), (.68, -2.25)], 'top')]
    panes += [line([(-2.3, .56), (2.3, .5)], w=.022, col=(.1, .1, .1), r=.6, bump=-1)]
    panes += [pane(q, 'front', zr=(1.8, 3), col=(.72, .72, .7), r=.12, m=.6, f=.2, tw=.015) for q in both_x([(.3, .6), (.8, .6), (.8, .72), (.3, .71)])]
    panes += [pane(q, 'front', zr=(1.8, 3), col=(.8, .45, .08), r=.15, m=.2, f=.2, tw=0) for q in both_x([(.7, .6), (.82, .6), (.82, .72), (.7, .72)])]
    panes += [pane([(-.27, .62), (.27, .62), (.27, .7), (-.27, .7)], 'front', zr=(1.8, 3), col=(.06, .06, .06), r=.5, m=.3, tw=.01, **{k: v for k, v in CH_T.items() if k != 'tw'})]
    panes += [pane([(-.5, .36), (.5, .36), (.45, .45), (-.45, .45)], 'front', zr=(1.8, 3), col=(.04, .04, .04), r=.8, m=0, tw=0)]
    panes += [pane(q, 'back', zr=(-3, -1.8), col=(.55, .05, .04), r=.15, m=.1, f=.2, tw=.012) for q in both_x([(.28, .74), (.84, .74), (.84, .9), (.28, .9)])]
    panes += [pane(q, 'back', zr=(-3, -1.8), col=(.8, .8, .78), r=.15, m=.3, f=.2, tw=0) for q in both_x([(.3, .76), (.42, .76), (.42, .82), (.3, .82)])]
    p = S('#808080', .25, .35, PAINT, kind='gloss', tint=True, panes=panes); ch = CHROME(); tr = S('#2a2a2c', .6, 0, MATTE, kind='matte')
    al = S('#a8acb0', .35, .9, METAL, kind='chrome')
    for z in (zf, zr):
        for s in (-1, 1): wheel(m, s * .76, .32, z, .32, .21, al, n=22, lugs=False, style='alloy')
    cutbody(m, p, [(-2.3, .72, .44, .86), (-2.24, .83, .33, .96), (-1.6, .88, .28, .99), (0, .89, .27, .97), (1.2, .88, .27, .91), (2.0, .85, .28, .8), (2.25, .78, .32, .73), (2.32, .66, .4, .64)], [(zf, .38, .7), (zr, .38, .7)])
    m.box(DARK(), 1.2, .4, 3.6, 0, .5, 0)
    body(m, p, [(-1.62, .76, .9, .97), (-1.25, .75, .9, 1.2), (-.92, .74, .9, 1.38), (-.4, .74, .9, 1.41), (.2, .74, .9, 1.39), (.6, .76, .88, 1.16), (1.02, .78, .86, .92)], n=28, sq=5, sub=4, taper=.82)
    for s in (-1, 1):
        for z in (-.15, -.85): m.box(tr, .03, .03, .13, s * .885, .86, z)
        m.box(p, .16, .1, .1, s * .92, 1.02, .7, b=.03); m.box(tr, .1, .04, .06, s * .84, .99, .7)
        for z in (zf, zr): arch(m, p, s * .885, .3, z, .39, .018, 5, 175)
    pl = S('#d8d8d0', .5, 0, MATTE, kind='matte'); m.box(pl, .4, .13, .02, 0, .66, -2.315); m.box(pl, .4, .11, .02, 0, .53, 2.33)
    m.cyl(ch, .035, .2, .5, .28, -2.25, axis='z', n=8)

# ---------------------------------------------------------------- 1990s cab-over lorry
def lorry(m, pigs=False):
    panes = [pane([(-1.0, 1.75), (1.0, 1.75), (.95, 2.5), (-.95, 2.5)], 'front', zr=(2.5, 4), tw=.04), pane([(2.05, 1.8), (2.95, 1.8), (2.88, 2.45), (2.05, 2.45)], tw=.03),
             line([(1.95, 2.55), (1.95, 1.15), (3.0, 1.15), (3.0, 1.7)]), pane([(-.6, 1.25), (.6, 1.25), (.6, 1.55), (-.6, 1.55)], 'front', zr=(2.5, 4), col=(.08, .08, .08), r=.6, m=.2, tw=.02)]
    panes += [line([(-.6, 1.3 + i * .07), (.6, 1.3 + i * .07)], 'front', zr=(2.5, 4), w=.012, col=(.6, .6, .6), r=.3, m=.8) for i in range(4)]
    panes += [pane(q, 'front', zr=(2.5, 4), col=(.75, .75, .72), r=.12, m=.6, tw=.02) for q in both_x([(.68, 1.22), (1.02, 1.22), (1.02, 1.4), (.68, 1.4)])]
    panes += [line([(-1.2, 1.66), (1.2, 1.66)], 'front', zr=(2.5, 4), w=.03, col=(.6, .15, .1), r=.4), line([(1.6, 1.66), (3.2, 1.66)], w=.03, col=(.6, .15, .1), r=.4)]
    p = S('#808080', .4, .15, PAINT, tint=True, panes=panes, rust=.6 if pigs else .15, wear=.8 if pigs else .4); ir = IRON(); tr = S('#3a3a3c', .6, .2, PAINT, marks=False)
    for s in (-1, 1): m.box(ir, .1, .24, 6.0, s * .45, .85, 0)
    for z in (2.2, -1.9):
        m.cyl(ir, .07, 1.9, 0, .5, z, axis='x', n=8)
        for s in (-1, 1):
            wheel(m, s * 1.02, .5, z, .5, .3, tr, n=20, lugs=False)
            if z < 0: m.cyl(RUB(), .49, .28, s * .7, .5, z, axis='x', n=14)
    cutbody(m, p, [(1.55, 1.1, .75, 2.75), (1.65, 1.15, .7, 2.8), (3.0, 1.15, .7, 2.78), (3.12, 1.12, .72, 2.72), (3.17, 1.06, .78, 2.62)], [(2.2, .58, 1.1)], sq=10, sub=3, tuck=.03)
    m.box(tr, 2.3, .3, .2, 0, .72, 3.1, b=.04)
    for s in (-1, 1):
        m.tube(ir, [(s * 1.13, 2.4, 2.95), (s * 1.3, 2.4, 3.1), (s * 1.3, 1.8, 3.1), (s * 1.13, 1.8, 3.0)], .015, n=4); m.box(tr, .05, .35, .18, s * 1.31, 2.1, 3.1)
        m.box(tr, .3, .04, .5, s * 1.05, .5, 1.45); m.box(TAIL(), .3, .12, .04, s * .85, .95, -3.22); m.box(RUB(), .5, .5, .02, s * .95, .6, -2.6)
    m.cyl(S('#9a9c9e', .4, .8, METAL, kind='metal', marks=False), .28, 1.0, .85, .75, .6, axis='z', n=14); m.box(tr, .5, .45, .8, -.85, .75, .6)
    m.box(tr, 2.0, .12, .1, 0, .55, -3.1); m.box(ir, 2.4, .16, 4.6, 0, 1.12, -.9)
    if not pigs:
        bx = S('#a8a8a2', .55, .3, METAL, kind='metal', seam=(1.15, 3), sw=.01, rust=.4, wear=.8, amt=.15)
        m.box(bx, 2.44, 2.0, 4.6, 0, 2.2, -.9, b=.03)
        for s in (-1, 1):
            for y in (1.22, 3.18): m.box(tr, .06, .06, 4.64, s * 1.22, y, -.9)
            for z in (-3.2, 1.4): m.box(tr, .06, 2.0, .06, s * 1.22, 2.2, z)
            for x in (.3, .8): m.rod(CHROME(), (s * x, 1.25, -3.23), (s * x, 3.15, -3.23), .015, n=5)
        m.box(DARK(), .015, 1.95, .02, 0, 2.2, -3.205)
        sides(m, 'HARBOR FREIGHT', 1.22, 2.45, -.9, .2, col=(.15, .25, .45), d=.05); sides(m, 'rect', 1.22, 1.9, -.9, 2.2, h=.03, col=(.7, .3, .1), d=.05)
    else:
        wd = S('#7a6448', .85, 0, WOOD, kind='wood', tex='b_wood'); dk = S('#5a4632', .85, 0, WOOD, kind='wood', tex='b_fine')
        m.box(wd, 2.4, .06, 4.6, 0, 1.23, -.9); m.box(wd, 2.3, .05, 4.5, 0, 2.15, -.9)
        for s in (-1, 1):
            for i in range(6): m.box(dk, .07, 2.0, .08, s * 1.2, 2.2, -3.15 + i * .9)
            for j in range(8): m.box(wd, .03, .13, 4.6, s * 1.18, 1.36 + j * .24, -.9)
        for z in (-3.18, 1.38):
            for j in range(8): m.box(wd, 2.36, .13, .03, 0, 1.36 + j * .24, z)
            for x in (-.4, .4): m.box(dk, .08, 2.0, .06, x, 2.2, z - .02)
        skin = [S('#c89a8a', .6, 0, MATTE, kind='matte', dirt=1.2), S('#6a5048', .6, 0, MATTE, kind='matte'), S('#b08a78', .6, 0, MATTE, kind='matte')]
        rnd = random.Random(5)
        for lvl in (1.26, 2.18):
            for i in range(6):
                for j in (-1, 1):
                    with m.at(j * .55 + rnd.uniform(-.05, .05), lvl + .42, -2.75 + i * .72, ry=90 * j + rnd.uniform(-12, 12)):
                        sk = rnd.choice(skin); body(m, sk, [(-.6, .1, -.12, .12), (-.45, .27, -.27, .27), (.2, .28, -.27, .26), (.45, .2, -.2, .18), (.68, .08, -.14, .0)], n=8, sq=2.2, sub=1)
                        for a in (-1, 1): m.box(sk, .1, .12, .03, a * .12, .22, .42, rz=-a * 25, rx=30)
                        m.box(sk, .3, .2, .7, 0, -.3, -.05)
        tarp = S('#3d5a78', .7, 0, CLOTH, kind='cloth')
        shell(m, tarp, lambda u, v: ((u - .5) * 2.6, 3.22 + .12 * math.sin(u * math.pi) - .25 * max(0, abs(u - .5) - .42) * 12 + .04 * math.sin(v * 20), -3.25 + v * 4.7), 10, 14, .03)

# ---------------------------------------------------------------- jeepney
def jeepney(m):
    panes = [line([(-2.4, .95), (.9, .95)], w=.05, col=(.7, .12, .08), r=.35), line([(-2.4, .82), (.9, .82)], w=.025, col=(.9, .65, .1), r=.35), line([(-2.4, .74), (.9, .74)], w=.02, col=(.1, .3, .6), r=.35)]
    st = S('#b4b8bc', .38, .8, METAL, kind='metal', panes=panes, amt=.04, wear=.3, rust=0, dirt=.6); ch, ir, gl = CHROME(), IRON(), GLASS_()
    red = S('#9a2018', .35, .1, PAINT, wear=.6, rust=.2); yel = S('#d0a020', .35, .1, PAINT, wear=.6, rust=.2); seat = S('#5a1e18', .5, 0, CLOTH, kind='leather')
    for z in (1.45, -1.35):
        m.cyl(ir, .05, 1.4, 0, .38, z, axis='x', n=8)
        for s in (-1, 1): wheel(m, s * .75, .38, z, .38, .22, ch, n=20, lugs=False, cap=ch)
    for s in (-1, 1): m.box(ir, .08, .14, 4.2, s * .42, .5, -.2)
    m.box(st, 1.7, .06, 3.3, 0, .62, -.7)
    for s in (-1, 1):
        m.prism(st, [(.95, .6), (.95, 1.25), (.75, 1.25), (.65, .8), (.25, .8), (.15, 1.25), (-2.35, 1.25), (-2.35, .6), (-1.85, .6), (-1.75, .82), (-.95, .82), (-.85, .6)], .04, x=s * .86, plane='zy')
        m.box(red, .05, .06, 2.5, s * .87, 1.27, -1.1)
        for z in (.15, -.5, -1.1, -1.7, -2.32): m.box(st, .05, .7, .08, s * .86, 1.6, z)
        m.box(st, .05, .14, 2.55, s * .86, 1.9, -1.1); m.rod(ch, (s * .86, 1.55, .15), (s * .86, 1.55, -2.3), .015, n=5)
        m.box(seat, .36, .1, 2.3, s * .64, 1.0, -1.1, b=.03); m.box(seat, .08, .3, 2.3, s * .8, 1.2, -1.1, b=.03); m.box(ir, .3, .35, 2.2, s * .66, .8, -1.1)
        m.box(seat, .6, .12, .5, s * .4, .95, .35, b=.04); m.box(seat, .6, .5, .1, s * .4, 1.25, .12, b=.04, rx=-8)
        shell(m, st, lambda u, v, s=s: (s * (.55 + v * .36), 1.0 - .25 * max(0, u - .6) * 2.5 - .06 * max(0, v - .75) * 4, .95 + u * 1.15), 8, 3, .025)
        m.rod(st, (s * .84, 1.25, .95), (s * .8, 1.95, .82), .035, n=6)
        m.box(red, .04, .5, .4, s * .64, .4, -2.4) ; m.box(TAIL(), .12, .1, .04, s * .7, .75, -2.38)
        m.rod(ch, (s * .85, 1.4, .9), (s * 1.02, 1.5, .95), .012, n=4); m.box(ch, .03, .18, .12, s * 1.03, 1.55, .95)
        m.rod(ch, (s * .4, .7, -2.4), (s * .4, 1.9, -2.4), .02, n=6); m.box(st, .48, .65, .04, s * .63, .93, -2.35)
        m.tube(ch, [(s * .8, 2.2, .6), (s * .8, 2.2, -2.3)], .02, n=5)
        for z in (.5, -.4, -1.3, -2.2): m.rod(ch, (s * .8, 2.05, z), (s * .8, 2.2, z), .015, n=4)
    m.box(st, 1.75, .65, .06, 0, .93, .95)
    body(m, st, [(.95, .6, .75, 1.3), (1.5, .57, .78, 1.27), (2.05, .54, .78, 1.22), (2.1, .52, .78, 1.2)], n=20, sq=7)
    m.box(ch, 1.1, .55, .05, 0, .95, 2.11, b=.015)
    for i in range(9): m.box(DARK(), .05, .32, .02, -.3 + i * .075, .93, 2.13)
    for s in (-1, 1): lamp(m, s * .44, 1.08, 2.13, .09, ch); m.cyl(S('#d08010', .2, 0, GLOW, kind='lamp'), .035, .03, s * .44, .85, 2.14, axis='z', n=8)
    for i in range(3): m.ball(ch, .05, -.25 + i * .25, 1.3, 1.9, s=(.6, 1.2, 1.8), n=8, m=6)
    m.box(ch, 1.8, .16, .12, 0, .6, 2.25, b=.02)
    m.box(gl, 1.6, .66, .015, 0, 1.6, .89, rx=-10); m.box(st, .04, .7, .04, 0, 1.6, .9, rx=-10)
    body(m, st, [(-2.5, .9, 1.95, 2.08), (-2.3, .93, 1.95, 2.12), (.9, .93, 1.95, 2.12), (1.25, .88, 1.93, 2.04)], n=20, sq=6, sub=2)
    m.box(red, 1.6, .2, .04, 0, 2.2, 1.0); m.box(yel, 1.7, .16, .04, 0, 1.88, -2.42)
    m.box(st, .9, .04, .3, 0, .38, -2.5); m.torus(DARK(), .19, .016, .4, 1.35, .62, rx=55, n=16, m=5)
    m.mark('seat', .4, .65, .35)
    decal(m, 'THE GRACE OF GOD', (0, 2.2, 1.02), (1, 0, 0), (0, 1, 0), .07, d=.03, col=(.95, .85, .4)); decal(m, 'GOD BLESS OUR TRIP', (0, 1.88, -2.44), (-1, 0, 0), (0, 1, 0), .055, d=.03, col=(.5, .08, .06))

# ---------------------------------------------------------------- utility 4x4
def humvee(m):
    b = S('#4a4f36', .7, .05, PAINT, camo=[hx('#5a4a34'), hx('#2c2d28')], cs=.8, wear=.7, rust=.2); b2 = S('#3e4230', .7, .1, wear=.7, rust=.2); ir, gl = IRON(), GLASS_()
    for z in (1.62, -1.62):
        for s in (-1, 1): wheel(m, s * .93, .47, z, .47, .34, b2, n=22); m.rod(ir, (s * .4, .5, z), (s * .85, .47, z), .05)
    m.box(ir, 1.2, .3, 4.2, 0, .6, 0); m.box(b2, 2.0, .45, .2, 0, .85, 2.12); m.box(ir, 1.4, .3, 4.0, 0, .88, 0)
    m.prism(b, [(-2.25, .62), (-2.2, .62), (-2.1, 1.02), (-1.15, 1.02), (-1.05, .55), (1.05, .55), (1.15, 1.02), (2.1, 1.02), (2.25, .9), (2.25, 1.08), (1.9, 1.2), (.75, 1.28), (-2.25, 1.28)], 2.16, plane='zy', b=.03)
    m.prism(b, [(-1.5, 1.27), (.75, 1.27), (.62, 1.84), (-1.5, 1.86)], 2.08, plane='zy', b=.03)
    m.prism(S('#55573e', .95, 0, CLOTH, kind='cloth'), [(-2.25, 1.27), (-1.5, 1.27), (-1.5, 1.84), (-2.25, 1.4)], 2.06, plane='zy', b=.03)
    for s in (-1, 1):
        m.box(gl, .9, .42, .03, s * .5, 1.56, .705, rx=-13)
        for z in (.15, -.9):
            m.box(gl, .03, .38, .7, s * 1.04, 1.55, z); m.box(b2, .02, .02, .95, s * 1.085, 1.27, z)
            for dz in (-.48, .48): m.box(DARK(), .012, .6, .012, s * 1.083, .95, z + dz); m.box(DARK(), .012, .5, .012, s * 1.043, 1.55, z + dz)
            m.box(ir, .04, .03, .14, s * 1.1, 1.18, z - .3); m.rod(b2, (s * 1.09, .7, z - .4), (s * 1.09, 1.2, z + .4), .012, n=4)
        lamp(m, s * .78, .98, 2.25, .1, b2); m.box(TAIL(), .12, .1, .04, s * .9, 1.1, -2.27)
        m.tube(ir, [(s * 1.04, 1.4, .65), (s * 1.16, 1.45, .7), (s * 1.16, 1.6, .7)], .012, n=4); m.box(ir, .04, .24, .16, s * 1.17, 1.62, .7)
        m.torus(ir, .06, .02, s * .5, .72, 2.33, rz=90, n=10, m=5)
    for i in range(7): m.box(DARK(), .09, .2, .03, -.42 + i * .14, .98, 2.255)
    for i in range(8): m.box(DARK(), .9, .02, .05, 0, 1.262 - i * .006, 1.0 + i * .09, rx=4)
    m.box(b2, 2.1, .16, .16, 0, .72, 2.24, b=.02); m.tube(ir, [(-.6, .75, 2.3), (-.6, 1.15, 2.32), (.6, 1.15, 2.32), (.6, .75, 2.3)], .025, n=6)
    m.cyl(b2, .5, .06, 0, 1.88, -.5, n=18); m.cyl(ir, .12, .5, .95, 1.5, .85, n=10); m.cyl(ir, .15, .12, .95, 1.8, .85, n=10)
    m.rod(ir, (-.9, 1.3, -2.1), (-.92, 1.9, -2.2), .015, n=4)

# ---------------------------------------------------------------- hand cart
def cart(m):
    wd = S('#8a6a48', .85, 0, WOOD, kind='wood', tex='b_wood'); dk = S('#5e4630', .85, 0, WOOD, kind='wood', tex='b_fine'); ir = IRON(); hs = S('#9a8460', .95, 0, CLOTH, kind='cloth', tex='b_hess')
    for i in range(7): m.box(wd, .18, .05, 2.0, -.57 + i * .19, .8, 0)
    for z in (-.8, 0, .8): m.box(dk, 1.36, .08, .08, 0, .74, z)
    m.cyl(ir, .035, 1.7, 0, .58, 0, axis='x', n=8)
    for s in (-1, 1):
        for j in range(2): m.box(wd, .04, .14, 2.0, s * .66, .93 + j * .17, 0)
        for z in (-.95, 0, .95): m.box(dk, .06, .5, .06, s * .69, 1.0, z)
        m.torus(dk, .54, .04, s * .8, .58, 0, rz=90, n=28, m=6); m.torus(ir, .575, .012, s * .8, .58, 0, rz=90, n=28, m=4, s=(1, 3, 1))
        m.cyl(dk, .09, .18, s * .8, .58, 0, axis='x', n=12)
        for i in range(12): a = i * math.pi / 6; m.rod(dk, (s * .8, .58, 0), (s * .8, .58 + .52 * math.sin(a), .52 * math.cos(a)), .02, n=5)
        m.tube(dk, [(s * .5, .76, .6), (s * .48, .76, 1.6), (s * .42, .72, 2.6)], [.04, .035, .028], n=8)
        m.box(dk, .06, .2, .1, s * .5, .66, 0)
    for j in range(2): m.box(wd, 1.3, .14, .04, 0, .93 + j * .17, -.98)
    rnd = random.Random(3)
    for i, (x, y, z) in enumerate([(-.3, .97, -.5), (.3, .97, -.45), (-.3, .97, .3), (.3, .97, .35), (0, 1.2, -.1)]): m.ball(hs, .3, x, y, z, s=(1, .55, 1.35), n=12, m=8, jit=.12, seed=i, ry=rnd.uniform(-15, 15))

# ---------------------------------------------------------------- aircraft
def airfoil(m, mat, st, n=14, vertical=False):
    """st: (span, chord, zle, y, thick). Leading edge at zle, trailing toward -z."""
    secs = []
    for sp, c, zl, y, th in st:
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n; t = (1 - math.cos(a)) / 2
            yt = 5 * th * (.2969 * math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1036 * t ** 4) * (1 if math.sin(a) >= 0 else -1)
            camber = 0 if vertical else .02 * math.sin(t * math.pi)
            off = (yt + camber) * c
            ring.append((y + off, sp, zl - t * c) if vertical else (sp, y + off, zl - t * c))
        secs.append(ring)
    return m.loft(mat, secs)

def prop(m, x, y, z, r, hub, blades=3, spin=True):
    bl = S('#1c1c1c', .5, .2, PAINT, wear=.5); tip = S('#c8a020', .5)
    if spin: body(m, hub, [(z - .1, r * .17, y - r * .17, y + r * .17, x), (z + r * .15, r * .13, y - r * .13, y + r * .13, x), (z + r * .32, .01, y - .01, y + .01, x)], n=14, sq=2)
    else: m.cyl(hub, r * .1, r * .2, x, y, z, axis='z', n=10)
    for i in range(blades):
        with m.at(x, y, z, rz=i * 360 / blades + 20):
            secs = []
            for t, c in ((.08, .07), (.3, .13), (.6, .14), (.85, .1), (.9, .09)):
                tw = math.radians(50 - 35 * t); secs.append([(math.cos(a) * c * r * .5 * math.cos(tw) - math.sin(a) * .015 * r * math.sin(tw), t * r, math.cos(a) * c * r * .5 * math.sin(tw) + math.sin(a) * .015 * r * math.cos(tw)) for a in [k / 6 * 6.283 for k in range(6)]])
            m.loft(bl, secs); m.box(tip, r * .08, r * .1, .02 * r, 0, r * .94, 0, ry=-18)

def gear(m, x, y0, y1, z, r, w=.25):
    ir = IRON(); m.rod(ir, (x, y0, z), (x, y1, z), r * .16, n=8); m.rod(ir, (x, y0, z - r * 1.6), (x, (y0 + y1) / 2, z), r * .08)
    wheel(m, x + (.001 if x >= 0 else -.001), y1, z, r, w, S('#8a8c8e', .4, .7, METAL, kind='metal', marks=False), n=18, lugs=False)

def dakota(m, parked=False):
    panes = [pane([(z, .3), (z + .45, .3), (z + .45, .7), (z, .7)], tw=.03, f=.6) for z in [-2.6 + i for i in range(7)]]
    panes += [pane([(6.25, .75), (6.6, .75), (6.6, 1.1), (6.35, 1.1)], tw=.03), pane([(6.7, .75), (7.1, .75), (6.95, 1.0), (6.7, 1.1)], tw=.03)]
    panes += [pane(q, 'front', zr=(6, 8), f=.15, tw=.03) for q in both_x([(.05, .8), (.75, .78), (.6, 1.12), (.05, 1.15)])]
    panes += [line([(-4.0, -.2), (-4.0, .9), (-3.2, .9), (-3.2, -.3), (-4.0, -.2)], w=.015)]
    b = S('#5c5f48', .6, .15, PAINT, seam=(1.6, 1.1), rivet=.12, sw=.012, under=(hx('#7d8083'), None), wear=.6, rust=0, bare=(.6, .6, .62), panes=panes)
    gl, ir = GLASS_(), IRON()
    body(m, b, [(-10.2, .08, .75, 1.05), (-8, .45, .3, 1.2), (-4, 1.0, -.55, 1.35), (0, 1.22, -1.0, 1.42), (4, 1.24, -1.05, 1.42), (6.2, 1.15, -1.0, 1.36), (7.0, 1.05, -.95, 1.0), (7.6, .95, -.9, .72), (8.8, .62, -.7, .45), (9.5, .25, -.45, .05), (9.65, .05, -.25, -.15)], n=28, sq=2.3, sub=3)
    for s in (-1, 1):
        w = [(0, 5.2, 2.6, -.75, .16), (3.5, 5.0, 2.5, -.72, .15), (8, 3.6, 1.4, -.25, .13), (12.5, 2.2, .2, .25, .11), (13.6, 1.6, -.2, .38, .1), (14, .8, -.6, .42, .08)]
        airfoil(m, b, [(s * a, *r_) for a, *r_ in w])
        airfoil(m, b, [(s * a, *r_) for a, *r_ in [(0, 2.8, -7.3, .85, .1), (3.5, 1.6, -8.3, .9, .09), (4.2, .8, -8.9, .92, .08)]])
        x = s * 2.8
        body(m, b, [(-2.2, .05, -.8, -.7, x), (-.5, .5, -1.15, -.4, x), (1.5, .78, -1.25, .25, x), (3.2, .8, -1.1, .45, x), (4.1, .78, -1.05, .5, x), (4.35, .68, -.95, .4, x)], n=20, sq=2.1)
        m.cyl(DARK(), .6, .05, x, -.27, 4.36, axis='z', n=16)
        for i in range(9): a = i * .698; m.rod(ir, (x + .2 * math.cos(a), -.27 + .2 * math.sin(a), 4.4), (x + .52 * math.cos(a), -.27 + .52 * math.sin(a), 4.4), .08, n=6)
        prop(m, x, -.27, 4.6, 1.75, CHROME(), spin=False)
        m.rod(ir, (x + s * .75, -.5, 3.2), (x + s * .85, -.7, 2.0), .08)
        if parked: gear(m, x, -1.0, -2.05, 2.3, .6, .36)
        else: m.cyl(RUB(), .5, .32, x, -.85, 2.2, axis='x', n=16)
        decal(m, 'star', (s * 9, 0, -.6), (1, 0, 0), (0, 0, -1) if s > 0 else (0, 0, 1), .7, bars=True, d=1.0)
    airfoil(m, b, [(.9, 4.5, -5.6, 0, .08), (1.6, 3.2, -7.0, 0, .1), (3.2, 1.9, -8.3, 0, .1), (3.75, 1.2, -8.8, 0, .08), (3.8, .6, -9.2, 0, .06)], vertical=True)
    m.cyl(RUB(), .25, .15, 0, -.05, -8.6, axis='x', n=12); m.rod(ir, (0, .5, -8.5), (0, -.05, -8.6), .06)
    m.rod(ir, (0, 1.4, 4.5), (0, 2.1, 4.3), .04); m.rod(ir, (0, 2.1, 4.3), (0, 3.7, -8.9), .012, n=3)
    m.ball(gl, .25, 0, 1.42, 3.5, n=10, m=6)
    sides(m, 'star', .85, .5, -5.4, .45, bars=True, d=.5); sides(m, '315', .1, 2.4, -8.9, .3, d=.3, col=(.8, .7, .3))

def p38(m, parked=False):
    b = S('#9a9ea2', .38, .75, METAL, kind='metal', seam=(1.2, .8), rivet=.1, sw=.008, wear=.5, rust=0, amt=.15)
    gl, ir = GLASS_(), IRON()
    body(m, b, [(-2.3, .05, 0, .15), (-1.2, .4, -.3, .5), (0, .62, -.5, .62), (1.5, .6, -.5, .58), (2.8, .48, -.42, .45), (3.7, .25, -.22, .22), (4.0, .04, -.04, .04)], n=20, sq=2.2)
    body(m, gl, [(-1.3, .2, .3, .5), (-.4, .45, .3, .95), (.5, .48, .3, 1.05), (1.2, .4, .3, .85), (1.7, .2, .3, .55)], n=16, sq=2.2)
    for z, rr, hh in ((-.4, .46, .42), (.5, .49, .52), (1.2, .41, .33)): m.tube(b, [(rr * math.cos(a), .55 + hh * math.sin(a), z) for a in [i * math.pi / 10 for i in range(11)]], .025, n=4)
    if parked: gear(m, 0, -.4, -1.25, 2.6, .35, .2)
    for i, (x, y) in enumerate([(-.15, .1), (.15, .1), (-.08, .25), (.08, .25), (0, -.05)]): m.rod(ir, (x, y, 3.4), (x, y, 4.0 - abs(x)), .025, n=6)
    for s in (-1, 1):
        x = s * 2.5
        body(m, b, [(-7.5, .06, .15, .45, x), (-6, .22, 0, .5, x), (-3, .38, -.25, .5, x), (-.5, .55, -.55, .6, x), (1.5, .6, -.65, .62, x), (2.8, .48, -.5, .5, x), (3.1, .4, -.4, .4, x)], n=18, sq=2.3)
        for d in (-1, 1): body(m, b, [(-4.6, .03, .05, .2, x + d * .3), (-3.8, .22, -.15, .4, x + d * .42), (-2.6, .24, -.18, .42, x + d * .45), (-2.4, .18, -.12, .36, x + d * .45)], n=12, sq=2.4, sub=2)
        m.cyl(ir, .25, .15, x, .62, -.6, n=12); m.box(DARK(), .5, .15, .1, x, -.45, 2.75)
        if parked: gear(m, x, -.5, -1.15, -.6, .45, .26)
        prop(m, x, 0, 3.2, 1.7, S('#8a1c18', .4))
        airfoil(m, b, [(s * a, *r_) for a, *r_ in [(0, 3.0, 1.9, 0, .15), (2.5, 2.8, 1.8, .05, .15), (6, 1.8, 1.2, .4, .12), (7.6, 1.2, .8, .55, .1), (8, .6, .5, .58, .08)]])
        airfoil(m, b, [(-.6, .9, -6.6, x, .08), (-.2, 1.5, -6.1, x, .1), (.6, 1.6, -6.0, x, .1), (1.3, 1.1, -6.3, x, .08), (1.6, .5, -6.7, x, .06)], vertical=True)
        decal(m, 'star', (s * 2.8, .2, -5.3), (0, 0, -s), (0, 1, 0), .2, bars=True, d=.2)
    airfoil(m, b, [(-3.4, .7, -6.6, .35, .08), (-2.5, 1.3, -6.2, .35, .1), (2.5, 1.3, -6.2, .35, .1), (3.4, .7, -6.6, .35, .08)])
    decal(m, 'star', (5.5, .4, .3), (1, 0, 0), (0, 0, -1), .5, bars=True, d=.6)
    decal(m, 'band', (0, .5, 2.4), (1, 0, 0), (0, 0, -1), .22, h=1.0, col=(.28, .3, .2), d=.4)

def zero(m):
    b = S('#a8ab98', .55, .2, PAINT, seam=(1.1, .8), rivet=.1, sw=.008, wear=.7, rust=0, bare=(.6, .6, .62), camo=[hx('#3e4a36')], cs=.5, under=(hx('#a8ab98'), None))
    gl = GLASS_(); bk = S('#1e1e20', .5, .3, PAINT, marks=False)
    body(m, b, [(-5, .05, .05, .3), (-2.5, .4, -.35, .5), (0, .62, -.6, .65), (1.5, .65, -.65, .65), (2.8, .6, -.6, .6)], n=20, sq=2.2)
    body(m, bk, [(2.8, .62, -.62, .62), (3.4, .62, -.62, .62), (3.65, .5, -.5, .5)], n=20, sq=2)
    m.cyl(DARK(), .42, .04, 0, 0, 3.66, axis='z', n=14); prop(m, 0, 0, 3.75, 1.5, S('#8a8c8e', .4, .7, METAL, kind='metal', marks=False))
    body(m, gl, [(-1.6, .15, .4, .6), (-.5, .38, .4, 1.0), (.6, .4, .4, 1.05), (1.4, .25, .4, .62)], n=14, sq=2.2)
    for z, rr, hh in ((-.5, .39, .42), (.1, .41, .47), (.6, .41, .47)): m.tube(b, [(rr * math.cos(a), .6 + hh * math.sin(a), z) for a in [i * math.pi / 8 for i in range(9)]], .02, n=4)
    for s in (-1, 1):
        airfoil(m, b, [(s * a, *r_) for a, *r_ in [(0, 2.6, 1.8, -.4, .15), (3, 2.0, 1.5, -.1, .13), (5.3, 1.3, 1.0, .15, .11), (6, .6, .6, .22, .08)]])
        airfoil(m, b, [(s * a, *r_) for a, *r_ in [(0, 1.4, -3.6, .2, .1), (2, .8, -4.0, .2, .08), (2.3, .4, -4.3, .2, .06)]])
        decal(m, 'disc', (s * 3.8, 0, .5), (1, 0, 0), (0, 0, -1), .5, col=(.6, .1, .08), d=.6); decal(m, 'disc', (s * 3.8, 0, .5), (1, 0, 0), (0, 0, 1), .5, col=(.6, .1, .08), d=.6)
    airfoil(m, b, [(.3, 1.6, -3.5, 0, .1), (1.2, 1.0, -4.1, 0, .09), (1.6, .5, -4.5, 0, .07)], vertical=True)
    sides(m, 'disc', .42, .08, -2.4, .32, col=(.6, .1, .08), d=.3)

AIR = dict(ao=3, mud=0, scale=3, dust=.3, sharp=50, under=True)
TR = dict(ao=1.2, mud=.55, mudh=.95)
PACKS = {
    'motors': {
        'truck': (truck, 1024, 8, TR),
        'jeep': (jeep, 1024, 8, dict(ao=.8, mud=.55, mudh=.7)),
        'car40': (car40, 1024, 8, dict(ao=1.0, mud=.2, mudh=.5, age=.5, dust=.4, sharp=50)),
        'cart': (cart, 512, 4, dict(ao=.6, mud=.4, mudh=.5)),
        'truckburnt': (truckburnt, 512, 4, dict(ao=1.2, mud=.6, mudh=3.5, mudc=(.08, .075, .07), age=1.2, dust=.5)),
        'truckus': (truckus, 1024, 8, dict(TR, same='truck')),
    },
    'motors90': {
        'car90': (car90, 1024, 8, dict(ao=1.0, mud=.15, mudh=.45, age=.4, dust=.3, sharp=50)),
        'humvee': (humvee, 768, 6, dict(ao=1.0, mud=.5, mudh=.8)),
        'jeepney': (jeepney, 1024, 8, dict(ao=.9, mud=.4, mudh=.6, age=.7, dust=.3)),
        'lorry': (lorry, 768, 6, dict(ao=1.2, mud=.5, mudh=1.0, age=.9, dust=.6)),
        'pigtruck': (lambda m: lorry(m, True), 768, 6, dict(ao=1.2, mud=.8, mudh=1.4)),
    },
    'planes': {
        'dakota': (dakota, 1024, 8, AIR),
        'dakotap': (lambda m: dakota(m, True), 1024, 8, AIR),
        'p38p': (lambda m: p38(m, True), 1024, 8, dict(AIR, ao=2, scale=2.5)),
        'zero': (zero, 512, 4, dict(AIR, ao=2, scale=2)),
    },
}
