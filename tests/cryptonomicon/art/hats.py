# Headgear, fitted to a skull 0.17 m wide and 0.2 m deep whose crown is 0.09 m above the
# origin at brow height. Facing +z.
import math, bmesh
from mathutils import Vector, noise
from kit import *

W, D = .085, .1
def shell(m, mat, f, nu=40, nv=12, thick=.004, a0=0., a1=math.tau, inner=None):
    """A closed shell around the head. f(a, v) -> (r, y): r scales the skull's oval, a = 0 faces forward."""
    full = a1 - a0 > 6.28; cols = nu if full else nu + 1
    G = []
    for j in range(nv + 1):
        row = []
        for i in range(cols):
            a = a0 + (a1 - a0) * i / nu; r, y = f(a, j / nv); row.append(Vector((math.sin(a) * r * W, y, math.cos(a) * r * D)))
        G.append(row)
    def nrm(j, i):
        i0, i1 = ((i - 1) % cols, (i + 1) % cols) if full else (max(i - 1, 0), min(i + 1, cols - 1))
        du = G[j][i1] - G[j][i0]; dv = G[min(j + 1, nv)][i] - G[max(j - 1, 0)][i]
        n = du.cross(dv); return n.normalized() if n.length > 1e-10 else Vector((0, 1, 0))
    H = [[G[j][i] - nrm(j, i) * thick for i in range(cols)] for j in range(nv + 1)]
    def skin(S, rev, mt, rims=False):
        bm = bmesh.new(); V = [[bm.verts.new(p) for p in row] for row in S]
        def quad(q):
            q = q[::-1] if rev else q
            try: bm.faces.new(q)
            except ValueError: pass
        for j in range(nv):
            for i in range(nu):
                k = (i + 1) % cols; quad((V[j][i], V[j][k], V[j + 1][k], V[j + 1][i]))
        if rims:
            for j, rev2 in ((0, True), (nv, False)):
                R = [bm.verts.new(p) for p in H[j]]
                for i in range(nu):
                    k = (i + 1) % cols; q = (V[j][i], V[j][k], R[k], R[i]); quad(q[::-1] if rev2 else q)
            if not full:
                for i, rev2 in ((0, False), (cols - 1, True)):
                    R = [bm.verts.new(H[j][i]) for j in range(nv + 1)]
                    for j in range(nv):
                        q = (V[j][i], V[j + 1][i], R[j + 1], R[j]); quad(q[::-1] if rev2 else q)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        m.add(bm, mt)
    skin(G, False, mat, True); skin(H, True, inner or mat.tint(.6))

def prof(pts):
    """Smooth profile through (r, y) points."""
    P = [Vector(p) for p in pts]; n = len(P) - 1
    def at(v):
        x = min(max(v, 0), 1) * n; i = min(int(x), n - 1); t = x - i
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n)]
        q = .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
        return max(q.x, .0), q.y
    return at
def lin(pts):
    n = len(pts) - 1
    def at(v):
        x = min(max(v, 0), 1) * n; i = min(int(x), n - 1); t = x - i
        return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t
    return at
def dome(r, y0, h, k=2.3):
    def at(v):
        t = v * math.pi / 2; c, s = math.cos(t), math.sin(t)
        return r * abs(c) ** (2 / k), y0 + h * abs(s) ** (2 / k)
    return at
def visor(m, mat, r, y, reach, drop, span=1.15, thick=.004):
    def f(a, v):
        e = math.cos(a / span * math.pi / 2) ** .7
        return r + reach * e * v, y - drop * e * v ** 1.3 - .004 * (1 - e)
    shell(m, mat, lambda a, v: f(a, 1 - v), 20, 5, thick, -span, span)
def band(m, mat, r, y0, y1, r1=None, tilt=0.):
    shell(m, mat, lambda a, v: (r + ((r1 or r) - r) * v + .012 * math.sin(v * math.pi), y0 + (y1 - y0) * v + tilt * math.cos(a)), 40, 3, .004)
def ring(m, mat, r, y, t, tilt=0.):
    m.tube(mat, [(math.sin(a) * r * W, y + tilt * math.cos(a), math.cos(a) * r * D) for a in [i / 40 * math.tau for i in range(41)]], t, n=6, cap=False)

def register(model):
    LEATHER = M('#3a2616', .45); BRASS = M('#b8924a', .35, 1, METAL)
    @model(.06, 60)
    def helmet(m):
        m.push(y=-.004); c = M('#4f5238', .85, .1, PAINT); d = dome(1.3, -.012, .128, 2.2)
        def f(a, v):
            fr = math.cos(a)
            if v < .15: k = 1 - v / .15; return 1.3 + (.16 * max(fr, 0) + .06) * k, -.012 - .012 * k + .012 * max(fr, 0) * k - .012 * max(-fr, 0)
            r, y = d((v - .15) / .85); return r, y - .012 * max(-fr, 0) * (1 - v)
        shell(m, c, f, 40, 14, .005, inner=M('#3a3a2a', .9))
        band(m, M('#6a6448', .95, 0, CLOTH), 1.305, .012, .03, 1.29)
    @model(.06, 60)
    def brodie(m):
        m.push(y=-.015); c = M('#55573e', .85, .1, PAINT); p = prof([(2.0, .012), (1.6, .022), (1.28, .035), (1.2, .07), (.95, .105), (.5, .128), (0, .133)])
        shell(m, c, lambda a, v: p(v), 40, 14, .004); ring(m, c.tint(.8), 2.0, .011, .004); m.ball(c.tint(.8), .008, 0, .133, 0)
    @model(.06, 60)
    def fieldcap(m):
        c = M('#7a6c48', .95, 0, CLOTH); p = prof([(1.1, -.005), (1.13, .03), (1.12, .07), (1.02, .098), (.6, .108), (0, .108)])
        shell(m, c, lambda a, v: (lambda r, y: (r * (1 + .02 * noise.noise(Vector((a * 2, v * 3, 0)))), y - .012 * v * (1 - math.cos(a)) * .5))(*p(v)), 36, 10, .004)
        band(m, c.tint(.92), 1.135, -.004, .012); visor(m, c.tint(.9), 1.1, .0, .6, .022)
        m.ball(M('#c8a030', .6, 0, CLOTH), .011, 0, .06, .116, s=(1, 1, .4))
        # neck flaps
        for a0 in (1.25, 2.55, 3.75):
            shell(m, c.tint(.95), lambda a, v, a0=a0: (1.12 + .25 * (1 - v) + .03 * math.sin(a * 14), -.13 + .135 * v), 10, 6, .003, a0, a0 + 1.28)
    def cap(m, c, bandc, top=None):
        band(m, bandc, 1.1, -.008, .03)
        p = lin([(1.1, .028), (1.25, .055), (1.5, .085), (1.48, .092), (1.0, .1), (.5, .106), (0, .108)])
        def f(a, v):
            r, y = p(v); fr = math.cos(a); k = min(1, v * 2.5)
            return r * (1 + .06 * abs(math.sin(a)) * k), y + (.035 * max(fr, 0) - .012 * max(-fr, 0)) * k
        shell(m, top or c, f, 40, 12, .004)
        visor(m, M('#1e1610', .25), 1.1, -.004, .62, .028)
        shell(m, BRASS, lambda a, v: (1.14, .004 + .008 * v), 16, 1, .004, -1.3, 1.3)
        m.mirror(lambda: m.ball(BRASS, .007, math.sin(1.3) * 1.15 * W, .008, math.cos(1.3) * 1.15 * D, n=8, m=6))
        m.ball(BRASS, .016, 0, .088, .134, s=(1, 1.1, .35), rx=30, n=12, m=8)
    @model(.06, 50)
    def peaked(m): cap(m, M('#85764f', .9, 0, CLOTH), M('#5a4c30', .9, 0, CLOTH))
    @model(.06, 50)
    def navycap(m): cap(m, M('#23283a', .9, 0, CLOTH), M('#15171f', .8, 0, CLOTH), M('#d8d4c8', .9, 0, CLOTH))
    @model(.06, 60)
    def fedora(m):
        c = M('#5c5248', .95, 0, CLOTH)
        def brim(a, v):
            s, fr = abs(math.sin(a)), math.cos(a)
            return 1.85 - .75 * v, .004 + (1 - v) ** 2 * (.022 * s - .018 * max(fr, 0) + .01 * max(-fr, 0))
        shell(m, c, brim, 40, 5, .005)
        p = prof([(1.1, 0), (1.1, .04), (1.04, .09), (.9, .118), (.5, .112), (0, .1)])
        def crown(a, v):
            r, y = p(v); fr = math.cos(a); pinch = math.exp(-((abs(math.atan2(math.sin(a), fr)) - .7) / .35) ** 2) * min(1, max(0, (v - .25) * 2.5))
            x = abs(math.sin(a)) * r; dent = .03 * math.exp(-(x / .3) ** 2) * max(0, v - .6) * 2.5
            return r * (1 - .16 * pinch), y - dent
        shell(m, c, crown, 48, 14, .004); band(m, M('#231e1a', .6, 0, CLOTH), 1.125, .006, .034, 1.12)
    @model(.06, 60)
    def hardhat(m):
        c = M('#d8b030', .4, 0, PAINT); d = dome(1.22, 0, .125, 2.3)
        def f(a, v):
            if v < .15: k = 1 - v / .15; return 1.22 + (.5 * max(math.cos(a), 0) ** 2 + .15) * k, -.01 * k
            r, y = d((v - .15) / .85); x = abs(math.sin(a)) * r
            return r, y + .008 * math.exp(-(x / .15) ** 2) * min(1, v * 2)
        shell(m, c, f, 48, 14, .005)
        m.cyl(M('#2a2a2a', .5), .026, .03, 0, .06, .125, axis='z', rx=-15); m.cyl(M('#ffe2a8', .3, 0, GLOW), .02, .005, 0, .064, .141, axis='z', rx=-15)
    @model(.06, 60)
    def bushhat(m):
        c = M('#85764f', .95, 0, CLOTH)
        def brim(a, v):
            k = 1 - v; up = max(0, math.sin(a)) ** 3   # pinned up on the left
            return 1.1 + (1.0 - .75 * up) * k, .0 + (-.015 * k + .09 * up * k) + .006 * math.sin(a * 3) * k
        shell(m, c, brim, 44, 6, .005)
        p = prof([(1.1, -.005), (1.12, .04), (1.05, .09), (.8, .118), (0, .125)])
        shell(m, c, lambda a, v: p(v), 40, 10, .004); band(m, c.tint(1.15), 1.14, .004, .04, 1.14)
        m.ball(BRASS, .016, .118, .05, 0, s=(.3, 1, 1))
    @model(.06, 60)
    def salakot(m):
        c = M('#b09a68', .95, 0, CLOTH); m.push(y=.02); p = prof([(2.4, -.01), (1.9, .04), (1.3, .1), (.6, .145), (0, .16)])
        shell(m, c, lambda a, v: (lambda r, y: (r, y + .003 * math.sin(v * 40)))(*p(v)), 40, 16, .006, inner=c.tint(.7))
        ring(m, c.tint(.7), 2.4, -.011, .007); m.ball(c.tint(.6), .015, 0, .168, 0)
        band(m, c.tint(.7), 1.12, 0, .1)
    @model(.06, 60)
    def sailorcap(m):
        c = M('#dcd8cc', .95, 0, CLOTH)
        shell(m, c, lambda a, v: (lambda r, y: (r, y))(*prof([(1.1, 0), (1.12, .05), (.9, .1), (0, .11)])(v)), 36, 8, .004)
        shell(m, c.tint(.97), lambda a, v: (1.14 + .3 * v, -.005 + .06 * v), 36, 4, .006)
    @model(.06, 60)
    def veil(m):
        c = M('#d8d4cc', .95, 0, CLOTH); w = M('#e6e2da', .95, 0, CLOTH)
        cap = lambda y: math.sqrt(max(0, 1 - max(0, y / .115) ** 2.4))
        def f(a, v):
            # from the shoulders up over the crown, open at the face
            y = -.26 + .375 * v
            r = (1.3 + 1.2 * max(0, -y - .08) / .18) * cap(y)
            return r + .25 * math.sin(a * 11) * max(0, -y), y
        shell(m, c, f, 44, 18, .005, 1.0, math.tau - 1.0)
        shell(m, c, lambda a, v: (1.3 * cap(.025 + .09 * v), .025 + .09 * v), 12, 8, .005, -1.05, 1.05)
        # wimple framing the face
        shell(m, w, lambda a, v: (1.12 + .2 * v, .012 + .03 * v), 12, 3, .006, -1.1, 1.1)
        shell(m, w, lambda a, v: (1.0 + .32 * v + .02, -.2 + .24 * v), 8, 8, .006, .85, 1.3)
        shell(m, w, lambda a, v: (1.0 + .32 * v + .02, -.2 + .24 * v), 8, 8, .006, -1.3, -.85)
        shell(m, w, lambda a, v: (1.9 - .9 * v ** .7, -.27 + .1 * v + .0), 32, 6, .006)
