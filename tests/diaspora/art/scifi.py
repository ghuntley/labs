# Machines, stations and the built scapes of Carter-Zimmerman.
from reg import *
import itertools


def truss(m, mat, a, b, w, n=10, t=.08):
    a, b = V(a), V(b); d = (b - a); L = d.length; d = d.normalized()
    u = d.orthogonal().normalized() * w; v = d.cross(u)
    cs = [u + v, u - v, -u - v, -u + v]
    for c in cs: m.rod(mat, a + c, b + c, t, n=4, cap=False)
    for i in range(n):
        p, q = a + d * L * i / n, a + d * L * (i + 1) / n
        for k in range(4): m.rod(mat, p + cs[k], q + cs[(k + 1) % 4], t * .6, n=3, cap=False)


def geodesic(R, sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=R)
    E = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges]; P = [v.co.copy() for v in bm.verts]; bm.free()
    return P, E


# ------------------------------------------------------------------ the Moon
@model(1)
def shack(m):
    """Karpal's instrument shack, open to the vacuum."""
    H = hull('#c8ccd0')
    m.box(M('plate'), 0, 0, -.3, 8, 6, .5)
    m.box(H, 0, 3, .2, 8, .4, 3.6, .05); m.box(H, -4, 0, .2, .4, 6, 3.6, .05); m.box(H, 4, 0, .2, .4, 6, 3.6, .05)
    m.box(H, 0, 0, 3.8, 9, 7.5, .5, .1); m.box(M('regolith'), 0, 0, 4.25, 8, 6.5, .5, top=.8)
    r = random.Random(2)
    for i in range(7):
        x = -3 + i
        m.box(DARK, x, 2.4, .2, .85, .7, 2.4, .02)
        for k in range(8):
            m.box(STEEL, x, 2.04, .4 + k * .27, .7, .03, .2)
            for j in range(3):
                if r.random() < .6: m.box(glow(r.choice(['#40ff80', '#40c0ff', '#ffa040'])), x - .25 + j * .12, 2.02, .48 + k * .27, .05, .02, .03)
    for i in range(3):
        m.box(DARK, -3.4, -1.5 + i * 1.2, .2, .7, 1, 2, .02); m.box(glow('#2050a0'), -3.04, -1.5 + i * 1.2, 1.3, .02, .7, .5)
    m.box(STEEL, 3.2, 0, .2, 1, 3, .9, .03)
    for i in range(5): m.box(metal('#c08030'), 3.2, -1.2 + i * .6, 1.1, .3, .4, .15, .02)
    m.box(COLD, 0, 0, 3.72, 4, .3, .06)
    m.rod(STEEL, (3, 2, 4), (3, 2, 9), .06); m.ball(glow('#ff3020'), 3, 2, 9, .12)


@model(1)
def laser(m):
    m.cyl(hull('#b0b4b8'), 0, 0, -.5, 3, 2.5, 2.5, 12)
    m.ball(hull('#d0d4d8'), 0, 0, 2, 2.2, sub=3, flat=0)
    for a in (0, 90):
        with m.at(rz=a):
            m.cyl(STEEL, 0, -2, 1, .5, 3, n=12, rx=90); m.cyl(glow('#ff4030'), 0, -5, 1, .35, .05, n=12, rx=90)
            for i in range(12):
                y = -8 - i * 12; m.cyl(hull('#909498'), 0, y, 1, .3, 11, n=8, rx=90); m.box(DARK, 0, y - 5, -1, .8, .8, 1.8)


# ------------------------------------------------------------------ stations
@model(1, False)
def station(m):
    """The way station above the wounded Earth: a ring deck open to space."""
    H = hull('#a8acb4')
    m.lathe(H, [(0, -1.2), (10, -.8), (14, -.3), (14, 0), (0, 0)], n=64)
    m.cyl(M('plate', '#808890'), 0, 0, 0, 13.8, .02, n=64)
    for R in (4, 9, 13.6): m.torus(glow('#8090b0'), 0, 0, .03, R, .03, 64, 4)
    for i in range(8):
        a = i / 8 * TAU
        m.tube(H, curve([pol(14, a, -.2), pol(15.5, a, 4), pol(12, a, 9), pol(5, a, 11.5), pol(1, a, 12)], 5), taper(21, .5, .2), 8)
        m.tube(STEEL, [pol(14, a + .02, 1.1), pol(14, a + TAU / 16, 1.1), pol(14, a + TAU / 8, 1.1)], .04, 5)
    m.torus(H, 0, 0, 9, 12, .25, 64, 6); m.torus(H, 0, 0, 11.5, 5, .3, 32, 6)
    m.ball(COLD, 0, 0, 11.6, .6)
    for i in range(6):  # empty couches where refugees woke
        a = 2 + i * .5; p = pol(10.5, a)
        with m.at(p.x, p.y, 0, rz=math.degrees(a)):
            m.box(DARK, 0, 0, 0, 1.6, .5, .4); m.box(plain('#c8c8c0'), 0, 0, .4, 2, .8, .15, .05); m.box(plain('#c8c8c0'), .9, 0, .5, .15, .8, .6, .05, ry=30)


@model(1, False)
def pinatubo(m):
    """Satellite Pinatubo: a deck on one edge of a vast geodesic frame."""
    G = metal('#8a9098')
    m.prism(M('plate', '#9aa0a8'), ngon(13, 6), .4, z=-.4)
    for i in range(6):
        a, b = pol(13, i / 6 * TAU), pol(13, (i + 1) / 6 * TAU)
        truss(m, G, a - V((0, 0, .6)), b - V((0, 0, .6)), .5, 10, .07)
        m.rod(glow('#60a0ff'), a, b, .04, n=4)
        m.rod(G, (0, 0, -.6), a - V((0, 0, .6)), .2, n=6)
        m.ball(G, *a, .7, sub=2)
    P, E = geodesic(90, 2)
    low = min(P, key=lambda p: p.z); q = low.rotation_difference(V((0, 0, -1)))
    off = V((0, 0, 90 - 1.5))
    for a, b in E:
        a, b = q @ a + off, q @ b + off
        if min(a.z, b.z) < 0:
            far = b if (a.z > b.z) else a
            truss(m, G, V((far.x, far.y, 0)).normalized() * 13 - V((0, 0, .6)), far, .6, 16, .12); continue
        m.rod(G, a, b, .7, n=6, cap=False)
    for p in P:
        p = q @ p + off
        if p.z > 5: m.ball(DARK, *p, 1.8, sub=1); m.ball(WARM, *p, 2.0, (1, 1, .15), 1)


@model(1, False)
def dodeca(m):
    """Paolo's twelve-sided homescape."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    bm.faces.ensure_lookup_table()
    C = {f.index: f.calc_center_median().normalized() for f in bm.faces}
    faces = []
    for v in bm.verts:
        n = v.co.normalized(); cs = [C[f.index] for f in v.link_faces]
        u = n.orthogonal().normalized(); w = n.cross(u)
        cs.sort(key=lambda c: math.atan2(c.dot(w), c.dot(u))); faces.append((n, cs))
    bm.free()
    q = faces[0][0].rotation_difference(V((0, 0, -1))); R = 11
    h = (C[0].dot(faces[0][0])) * R
    for i, (n, cs) in enumerate(faces):
        n = q @ n; P = [(q @ c) * R + V((0, 0, h)) for c in cs]; c = sum(P, V()) / 5
        for k in range(5): m.rod(GOLD, P[k], P[(k + 1) % 5], .18, n=6)
        m.ball(GOLD, *P[0], .35)
        inner = [c + (p - c) * .8 for p in P]
        for k in range(5):
            k2 = (k + 1) % 5
            m.sheet(M('wood', '#c0a080'), lambda u, v: P[k].lerp(P[k2], u).lerp(inner[k].lerp(inner[k2], u), v), 1, 1, uvr=(0, 0, 6, 1), smooth=False)
        if n.z < -.9 or i % 3 == 0:
            b2 = bmesh.new(); b2.faces.new([b2.verts.new(p) for p in inner]); b2.faces.new([b2.verts.new(p) for p in inner[::-1]])
            m.add(b2, M('marble', '#504840') if n.z < -.9 else M('wood', '#806050'), keep=True)
        else:
            for k in range(5): m.rod(BRONZE, inner[k], inner[(k + 1) % 5], .06, n=4)


@model(1, False)
def heart(m):
    """The Heart: a vast muscular chamber."""
    F = M('flesh', '#7a1c24'); F2 = M('flesh', '#a03038')
    m.cyl(M('flesh', '#4a1018'), 0, 0, -.5, 30, .5, n=48)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=20, radius=1)
    for v in bm.verts:
        d = v.co.copy(); a = math.atan2(d.y, d.x)
        k = 1 + .06 * math.sin(a * 12) + .08 * noise.noise(d * 3)
        v.co = V((d.x * 30 * k, d.y * 26 * k, d.z * 20 * k - 2))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -6], context='VERTS')
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    m.add(bm, F, True, keep=True, sharp=180)
    r = random.Random(3)
    for i in range(14):
        a = i / 14 * TAU
        pts = [V((math.cos(a + t * .02) * 27 * math.cos(t / 10 * 1.5), math.sin(a + t * .02) * 23.5 * math.cos(t / 10 * 1.5), -1 + 18 * math.sin(t / 10 * 1.5))) for t in range(11)]
        m.tube(F2, pts, [1.6 - t * .1 for t in range(11)], 8, jit=.2)
        m.tube(pulse('#ff4060' if i % 2 else '#c040ff'), [p * .93 + V((0, 0, .5)) for p in pts], .08, 4)
    for i in range(10):  # chordae
        p = pol(r.uniform(14, 22), r.uniform(0, TAU)); m.tube(M('flesh', '#d0a090'), [p, p * .9 + V((0, 0, 6)), p * .7 + V((0, 0, 13))], [.5, .15, .4], 6)
    for i in range(5):
        p = pol(9, i * 1.26 + .3); m.lathe(F2, [(1.6, -.2), (1.4, .5), (1.2, .6), (0, .55)], p.x, p.y, 0, n=16); m.torus(pulse('#ff6080'), p.x, p.y, .6, 1.25, .04, 24, 4)


@model(1, False)
def starship(m):
    """A polis of the Diaspora, carved from an asteroid. Nose toward -Y."""
    m.loft(M('asteroid', '#a0a0a8'), [(-30, .5, .5, 0), (-24, 5, 5, 0), (-12, 9, 8.5, 0), (5, 10, 9.5, 0), (18, 8, 8, 0), (24, 5, 5, 0)], 20)
    for y, R in ((-14, 9.2), (0, 10.6), (14, 9.4)): m.torus(hull('#c0c8d0'), 0, y, 0, R, .8, 32, 6, rx=90)
    for i in range(6):
        a = i / 6 * TAU; c, s = math.cos(a), math.sin(a)
        m.tube(pulse('#80c0ff'), [(c * 5.2, -24, s * 5.2), (c * 9.3, -12, s * 8.8), (c * 10.3, 5, s * 9.8), (c * 8.3, 18, s * 8.3)], .15, 4)
        m.tube(hull('#707880'), [(c * 9, 10, s * 9), (c * 14, 22, s * 14), (c * 15, 30, s * 15)], [1, .6, .1], 5, flat=.3)
    m.lathe(DARK, [(5, 0), (4, 3), (6, 8), (5.5, 8), (3, 3)], 0, 23, 0, rx=-90, n=20)
    m.cyl(glow('#a0c8ff'), 0, 27, 0, 4, .3, n=20, rx=-90)


@model(1, False)
def bighull(m):
    """The imaginary Hull the Star Puppies patrol. Deck at z=0, bow toward +Y."""
    C = M('concrete', '#d8d4cc', 2)
    secs = []
    for i in range(25):
        t = i / 24; y = -80 + 200 * t
        w = 16 * (1 if t < .6 else math.sqrt(max(0, 1 - ((t - .6) / .4) ** 2)) * .98 + .02) * (min(1, .7 + t * 3))
        ring_ = []
        for k in range(24):
            a = k / 24 * TAU; c, s = math.cos(a), math.sin(a)
            ring_.append((c * w * 1.25, y, (min(0, s) * w * .9 if s < 0 else s * w * .12) - 1.9 * (w / 16) + (0 if t < .6 else -(t - .6) * 10)))
        secs.append(ring_)
    m.loft(C, secs, sharp=70)
    for i in range(14):
        y = -70 + i * 8
        m.box(hull('#808890'), 0, y, -.05, 3, 6, .12)
        for s in (-1, 1): m.box(glow('#ffb060'), s * 1.7, y, -.02, .15, 1, .08)
    for s in (-1, 1):
        for i in range(6):
            y = -60 + i * 16
            m.box(hull('#b0b0b0'), s * 11, y, -1.2, 3, 6, 2.2, .2); m.cyl(DARK, s * 11, y, 1, .8, .5, n=12)
        m.tube(STEEL, [(s * 8, -75, -.2), (s * 8, 40, -.2)], .25, 8)
    for i in range(3): m.rod(STEEL, (0, -50 + i * 30, 0), (0, -50 + i * 30, 14 - i * 3), .3, .1); m.ball(glow('#ff4030'), 0, -50 + i * 30, 14 - i * 3, .3)
    m.lathe(hull('#606870'), [(0, 0), (11, 0), (12, 6), (10, 6), (8, 2)], 0, -80, -6, rx=90, n=24)


@model(.6, False)
def paser(m):
    """One crystal of the Forge on its sail of light."""
    for i in range(6):
        a = i / 6 * TAU
        with m.at(rx=90):
            shard(m, gem('#60c0ff'), pol(6, a, -3), pol(6, a, 4), .7)
            m.rod(GOLD, pol(6, a), pol(6, a + TAU / 6), .12, n=4)
            m.rod(GOLD, pol(6, a), pol(16, a), .06, n=3)
    with m.at(rx=90):
        m.torus(pulse('#a0e0ff'), 0, 0, 0, 5, .08, 48, 4)
        for i in range(6):
            a0 = i / 6 * TAU
            m.sheet(M('chrome', '#e0c890'), lambda u, v: pol(9 + v * 8, a0 + .08 + u * (TAU / 6 - .16), math.sin(u * 3.14) * .6 * v), 4, 2)


@model(1, False)
def chamber(m):
    """The observation chamber at the end of the Forge."""
    H = hull('#70788a')
    m.lathe(H, [(0, -2), (12, -1), (16, 0), (0, 0)], n=48)
    m.cyl(M('plate'), 0, 0, 0, 15.5, .02, n=48)
    m.lathe(DARK, [(3, 0), (2.5, .6), (1, 1), (.6, 2.5), (1.2, 3), (0, 3)], n=24)
    for k in range(5):
        z = 4 + k * 2.2; R = 7 - abs(k - 2) * .8
        m.torus(H, 0, 0, z, R, .25, 48, 6)
        for i in range(16):
            a = (i + k * .5) / 16 * TAU; p = pol(R, a, z); d = (V((0, 0, 8.4)) - p).normalized()
            m.rod(COPPER, p, p + d * 1.6, .35, .2, 8); m.ball(glow('#a080ff'), *(p + d * 1.65), .12, sub=1)
    for i in range(4):
        a = i / 4 * TAU + .78; m.tube(H, curve([pol(14, a, 0), pol(13, a, 8), pol(8, a, 15), pol(0, a, 17)], 5), .5, 8)
    for k in range(4):  # galleries for the crowd
        m.lathe(H, [(20 + k * 4, 6 + k * 4), (24 + k * 4, 6 + k * 4), (24 + k * 4, 5.5 + k * 4), (20 + k * 4, 5.5 + k * 4), (20 + k * 4, 6 + k * 4)], n=64, smooth=False)
        m.torus(glow('#6080ff'), 0, 0, 6.1 + k * 4, 20 + k * 4, .06, 64, 4)
    m.mark('core', 0, 0, 8.4)


# ------------------------------------------------------------------ Swift and beyond
@model(.8, False)
def car(m):
    """A sleek finned probe, nose toward -Y."""
    B = gloss('#d8d8e0')
    m.loft(B, [(-1.6, .05, .04, 0), (-1.3, .35, .16, 0), (-.6, .6, .26, .02), (.3, .65, .28, .03), (1.1, .55, .22, .05), (1.5, .4, .14, .06)], 20)
    m.loft(glass('#101820'), [(-.7, .05, .02, .22), (-.4, .3, .16, .24), (.1, .36, .2, .26), (.6, .2, .1, .26), (.8, .03, .02, .26)], 14)
    for s in (-1, 1):
        m.side(B, [(.2, .1), (1.5, .1), (1.75, .75), (1.3, .7)], .05, s * .5, 0, 0, .01)
        m.tube(CHROME, [(s * .3, -1.3, 0), (s * .62, -.6, 0), (s * .67, .3, .02), (s * .56, 1.1, .05)], .025, 5)
        m.cyl(DARK, s * .22, 1.3, .05, .13, .3, n=12, rx=-90); m.cyl(glow('#ffb070'), s * .22, 1.6, .05, .1, .02, n=12, rx=-90)
        m.ball(COLD, s * .3, -1.25, .03, .06, sub=1)
    m.box(glow('#ff3020'), 0, 1.5, .12, .5, .03, .03)


@model(.5, False)
def capsule(m):
    m.lathe(gloss('#e8e0d0'), [(0, -1)] + [(math.sin(t / 12 * math.pi) * (1 - t / 16) * .8, -1 + t / 12 * 2.6) for t in range(1, 13)], n=20)
    m.torus(glow('#ff8040'), 0, 0, -.5, .62, .04, 24, 4)


@model(1)
def cabin(m):
    W = M('planks', '#c0a080')
    m.box(M('rock'), 0, 0, -.4, 7.4, 6.4, .8)
    m.box(W, 0, 3, .4, 7, .2, 3); m.box(W, -3.5, 0, .4, .2, 6, 3); m.box(W, 3.5, 0, .4, .2, 6, 3)
    m.box(W, -2.1, -3, .4, 2.8, .2, 3); m.box(W, 2.1, -3, .4, 2.8, .2, 3); m.box(W, 0, -3, 2.6, 1.4, .2, .8)
    m.box(WOOD, 0, -3.05, .4, 1.3, .1, 2.2)
    m.gable(M('timber', '#605048'), 0, 0, 3.4, 6.4, 7.4, 2, .6, .2, W, rz=90)
    for x in (-2.1, 2.1):
        m.box(WARM, x, -3.11, 1.4, 1.1, .04, 1); m.box(TIMBER, x, -3.14, 1.4, .06, .06, 1); m.box(TIMBER, x, -3.14, 1.88, 1.1, .06, .06)
    m.box(WARM, 3.61, 0, 1.4, .04, 1.2, 1)
    m.box(BOARDS, 0, -4.2, .2, 7.4, 2.4, .2)
    for x in (-3.5, 3.5): m.box(TIMBER, x, -5.2, .4, .15, .15, 2.6)
    m.box(M('timber', '#605048'), 0, -4.2, 3, 7.8, 2.8, .12, rx=8)
    m.box(M('rock'), 2.2, 1.5, 3, .9, .9, 3.2)
    m.ball(WARM, 1, -3.3, 2.4, .1)


@model(1, False)
def cabinroom(m):
    W = M('planks', '#a08060')
    m.box(BOARDS, 0, 0, -.2, 9, 8, .2)
    m.box(W, 0, 4, 0, 9, .2, 3.4); m.box(W, -4.5, 0, 0, .2, 8, 3.4); m.box(W, 4.5, 0, 0, .2, 8, 3.4); m.box(W, 0, -4, 0, 9, .2, 3.4)
    for i in range(6): m.box(TIMBER, -4 + i * 1.6, 0, 3.3, .2, 8, .25)
    m.box(W, 0, 0, 3.55, 9, 8, .1)
    m.box(WOOD, -3, 2, 0, 2, 3, .4); m.box(M('cloth', '#8a4030'), -3, 2, .4, 1.9, 2.9, .25, .08); m.box(M('cloth', '#e0d8c8'), -3, 3.1, .62, 1.2, .5, .15, .06)
    m.box(WOOD, 2.5, 3.3, .75, 2.4, .9, .06)
    for x in (1.4, 3.6): m.box(WOOD, x, 3.3, 0, .08, .8, .75)
    m.lathe(BRONZE, [(.1, 0), (.03, .05), (.03, .35), (0, .35)], 3.2, 3.4, .81, n=10); m.ball(WARM, 3.2, 3.4, 1.25, .12)
    m.box(glow('#101830'), 0, 3.88, 1.2, 1.6, .04, 1.2); m.box(TIMBER, 0, 3.85, 1.2, .06, .06, 1.2)
    m.box(WOOD, 4.2, -1, 0, .4, 2.5, 2.2)
    r = random.Random(1)
    for k in range(4):
        for i in range(14): m.box(plain(r.choice(['#6a2a20', '#2a4a3a', '#3a3a5a', '#8a6a40'])), 4.0, -2.1 + i * .16, .2 + k * .5, .1, .12, r.uniform(.25, .38))
    m.cyl(M('cloth', '#6a5a40'), 0, 0, 0, 2, .02, n=24)


@model(1, False)
def lab(m):
    """Lilliput Base: a dome of instruments around the path of a single neutron."""
    m.cyl(M('floor', '#9098a0'), 0, 0, -.3, 10.5, .3, n=48)
    P, E = geodesic(10.5, 3)
    for a, b in E:
        if a.z > -.1 and b.z > -.1: m.rod(STEEL, a, b, .06, n=4, cap=False)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=10.6)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0], context='FACES')
    m.add(bm, M('clear', '#ffd0c0'), keep=True)
    m.lathe(hull('#c0c4c8'), [(10.3, 0), (10.3, .8), (10.8, .8), (10.8, -.3)], n=48, smooth=False)
    # the analyser along the back
    y = 4.5
    m.box(DARK, 0, y, 0, 12, 1, .9, .05)
    for i in range(13):
        x = -5.4 + i * .9
        m.torus(COPPER, x, y, 1.7, .55 if i % 4 else .8, .14, 24, 8, ry=90); m.box(STEEL, x, y, .9, .2, .3, .3)
    m.rod(pulse('#80c0ff'), (-6, y, 1.7), (6, y, 1.7), .03, n=5)
    for s in (-1, 1):
        m.box(hull('#d0d4d8'), s * 6.6, y, 0, 1.4, 1.6, 2.6, .08); m.box(glow('#40c0ff'), s * 6.6, y - .81, 1.6, .9, .02, .5)
    r = random.Random(8)
    for i in range(7):
        a = 3.3 + i * .47
        if i == 3: continue
        p = pol(8.6, a)
        with m.at(p.x, p.y, 0, rz=math.degrees(a) - 90):
            m.box(hull('#a0a8b0'), 0, 0, 0, 2.2, 1, 1 + (i % 3) * .5, .05)
            m.box(glow(r.choice(['#2060a0', '#208060', '#6040a0'])), 0, .52, .9, 1.4, .02, .6, rx=-15)
            m.cyl(STEEL, .6, -.1, 1, .2, 1.5, n=10)
    for i in range(6): m.tube(DARK, curve([pol(8, 3.4 + i * .5, .05), pol(6, 3.6 + i * .5, .05), (r.uniform(-4, 4), y - .5, .05)], 6), .04, 4)


@model(1, False)
def exhibit(m):
    """The Great Macrosphere Exhibition: a long hall of iron and glass."""
    I = metal('#2c3a3a'); L, W, H = 60, 12, 8
    m.box(M('tiles', '#c8b8a0'), 0, 0, -.3, W * 2 + 2, L + 2, .3)
    m.box(M('marble', '#806050'), 0, 0, 0, 5, L, .01)
    for i in range(11):
        y = -L / 2 + i * 6
        for s in (-1, 1):
            m.cyl(I, s * W, y, 0, .22, H, .16, 10); m.cyl(I, s * W, y, 0, .4, .6, .3, 10); m.cyl(GOLD, s * W, y, H - .3, .3, .3, n=10)
        arc = [(W * math.cos(k / 20 * math.pi), y, H + W * .7 * math.sin(k / 20 * math.pi)) for k in range(21)]
        m.tube(I, arc, .14, 6)
        m.tube(I, [(x * .93, y, H + (z - H) * .9) for x, _, z in arc], .06, 4)
        for k in range(0, 20, 1): m.rod(I, arc[k], (arc[k + 1][0] * .93, y, H + (arc[k + 1][2] - H) * .9), .03, n=3, cap=False)
        if i < 10:
            for s in (-1, 1):
                m.arch(I, s * W, y + 3, H - 3, 5.6, 0, .12, .12, 10, rz=90)
                m.box(M('pale'), s * W, y + 3, 0, .5, 6, 1.2)
                for k in (1, 2): m.rod(I, (s * W, y + k * 2, 1.2), (s * W, y + k * 2, H), .04, n=4)
    for k in range(21):
        a = k / 20 * math.pi; m.rod(I, (W * math.cos(a), -L / 2, H + W * .7 * math.sin(a)), (W * math.cos(a), L / 2, H + W * .7 * math.sin(a)), .05 if k % 5 else .12, n=4, cap=False)
    m.sheet(M('clear', '#d0e8ff'), lambda u, v: (W * math.cos(u * math.pi), -L / 2 + L * v, H + W * .7 * math.sin(u * math.pi)), 20, 1, two=False)
    for s in (-1, 1):
        m.sheet(M('clear', '#d0e8ff'), lambda u, v: (s * W, -L / 2 + L * u, 1.2 + (H - 1.2) * v), 1, 1, two=False)
        for k in range(11):
            a = k / 10 * math.pi; m.rod(I, (0, s * L / 2, H), (W * math.cos(a), s * L / 2, H + W * .7 * math.sin(a)), .06, n=4)
        m.rod(I, (-W, s * L / 2, H), (W, s * L / 2, H), .15, n=6)
        for x in (-8, -4, 4, 8): m.cyl(I, x, s * L / 2, 0, .15, H, n=8)
    for i in range(5):
        y = -24 + i * 12; m.rod(I, (0, y, H + 8), (0, y, H + 3), .03, n=3); m.ball(WARM, 0, y, H + 3, .4)


@model(1)
def plinth(m):
    m.lathe(M('marble', '#e0dcd4'), [(0, 0), (1.6, 0), (1.6, .15), (1.2, .25), (1.0, .8), (1.7, .95), (1.7, 1.05), (1.55, 1.05), (1.55, 1.0), (0, 1.0)], n=40)
    m.torus(BRONZE, 0, 0, 1.05, 1.7, .05, 48, 6)
    m.cyl(EBONY, 0, 0, 1.0, 1.55, .02, n=40)


@model(.6)
def sign(m):
    """The sign marked U*."""
    m.box(DARK, 0, 0, 0, .15, .15, 1.6); m.box(EBONY, 0, 0, 1.5, 2.6, .15, 1.8, .05)
    G = glow('#ffd080'); y = -.1
    m.tube(G, [(-.8, y, 2.9), (-.8, y, 2.2)] + [(-.45 - .35 * math.cos(k / 8 * math.pi), y, 2.2 - .35 * math.sin(k / 8 * math.pi)) for k in range(9)] + [(-.1, y, 2.9)], .06, 6)
    for k in range(3):
        a = k / 3 * math.pi + math.pi / 2; d = V((math.cos(a), 0, math.sin(a))) * .28; c = V((.55, y, 2.75))
        m.rod(G, c - d, c + d, .045, n=5)


@model(1, False)
def deck(m):
    """The Penteract Flight Deck: nested frames of a hypercube, one wall given to the view."""
    H = hull('#5a6480')
    m.box(M('plate', '#707888'), 0, 0, -.4, 24, 24, .4)
    for i in range(-5, 6):
        m.box(glow('#304878'), i * 2, 0, 0, .03, 22, .01); m.box(glow('#304878'), 0, i * 2, 0, 22, .03, .01)
    def cube(s, z, mat, t, rot=0):
        c, sn = math.cos(rot), math.sin(rot)
        P = [V(((x * c - y * sn) * s, (x * sn + y * c) * s, z + w * s * .5)) for x, y, w in itertools.product((-1, 1), repeat=3)]
        for a, b in itertools.combinations(range(8), 2):
            if bin(a ^ b).count('1') == 1: m.rod(mat, P[a], P[b], t, n=6)
        return P
    A = cube(12, 6, H, .35); B = cube(8, 6, metal('#a0a8c0'), .15, .0); C = cube(17, 6, pulse('#8060ff'), .12, .3)
    for a, b, c in zip(A, B, C):
        if a.z > 1: m.rod(H, a, b, .15, n=6); m.rod(pulse('#ff6040'), a, c, .08, n=4)
        m.ball(gem('#c080ff'), *b, .4, sub=1, smooth=False)
    for i in range(6):
        a = i / 6 * TAU + .5
        if math.sin(a) > .6: continue
        p = pol(9, a)
        with m.at(p.x, p.y, 0, rz=math.degrees(a) + 90):
            m.box(H, 0, 0, 0, 2.4, .8, 1, .1, top=.8); m.box(holo('#60c0ff'), 0, 0, 1.2, 2.2, .05, 1.2)


@model(1, False)
def facility(m):
    """The Long Nucleon Facility, its plumbing squashed into one crowded cube."""
    r = random.Random(17); S = 14
    m.box(M('plate', '#808890'), 0, 0, -.4, S * 2, S * 2, .4)
    mats = [COPPER, STEEL, hull('#a0a8b0'), metal('#607080'), DARK, gloss('#b04030')]
    for i in range(90):
        side = i % 4; t = r.uniform(.02, .3); mat = r.choice(mats)
        u = r.uniform(-S, S); w = S - r.uniform(0, 3.5); z0 = r.uniform(0, 16); z1 = r.uniform(0, 16); u2 = r.uniform(-S, S)
        pts = [V((u, w, 0 if i % 2 else z0)), V((u, w, z1)), V((u2, w, z1)), V((u2, w - r.uniform(0, 2), 18))]
        out = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            k = min(.8, (a - b).length / 2, (c - b).length / 2)
            if k < .01: continue
            p, q = b + (a - b).normalized() * k, b + (c - b).normalized() * k
            out += [p, (p + q) / 2 + (b - (p + q) / 2) * .5, q]
        out.append(pts[3])
        with m.at(rz=side * 90): m.tube(mat, out, t, 6 if t > .1 else 4, cap=False)
    for i in range(30):
        a = V((r.uniform(-S, S), r.uniform(-S, S), 18)); b = V((r.uniform(-S, S), r.uniform(-S, S), 18))
        m.tube(r.choice([DARK, DARK, pulse('#40c0ff'), COPPER]), [a.lerp(b, k / 8) - V((0, 0, math.sin(k / 8 * math.pi) * (2 + i % 4))) for k in range(9)], .05 if i % 3 else .15, 4, cap=False)
    for i in range(8):
        p = pol(11, i / 8 * TAU + .4)
        m.lathe(hull('#909aa8'), [(0, 0), (1.3, 0), (1.5, .5), (1.5, 4), (1, 5), (.3, 5.2), (.3, 18)], p.x, p.y, 0, n=16)
        m.torus(glow('#40c0ff'), p.x, p.y, 2.5, 1.52, .05, 24, 4)


@model(.8, False)
def gate(m):
    """A doorway between universes."""
    with m.at(0, 0, 5, rx=90):
        m.torus(M('quartz', '#e0e0e8'), 0, 0, 0, 4.5, .5, 64, 10)
        m.torus(pulse('#a0c0ff'), 0, 0, 0, 3.95, .08, 64, 6)
        m.torus(GOLD, 0, 0, 0, 5.3, .08, 64, 6)
        for i in range(12):
            a = i / 12 * TAU; shard(m, gem('#a0c0ff'), pol(4.8, a), pol(6.5 + (i % 2), a), .3)


@model(1)
def slab(m):
    m.box(M('quartz', '#f0ece4'), 0, 0, -.5, 8, 1.6, 12, .1)
    r = random.Random(5)
    for i in range(120):
        a = r.uniform(0, 12); d = .3 + a * .25
        m.ball(glow('#ffe0b0'), math.cos(a * 1.3 + (i % 2) * 3.14) * d, -.81, 6 + math.sin(a * 1.3 + (i % 2) * 3.14) * d, .04, sub=1)


@model(1, False)
def causeway(m):
    """A span of the ancient roads girdling a dead star, running along Y."""
    S = M('pale', '#a89888', 3); r = random.Random(4)
    m.box(S, 0, 0, 0, 14, 80, 2)
    for s in (-1, 1):
        for i in range(20):
            if r.random() < .8: m.box(S, s * 6.6, -38 + i * 4, 2, .8, 3.9, r.uniform(.6, 1.6))
    for i in range(4):
        y = -30 + i * 20
        m.arch(S, 0, y, -30, 15, 20, 5, 12, 10, rz=90, fill=30)
    for i in range(10): m.rock(M('crag', '#a09080'), r.uniform(-5, 5), r.uniform(-38, 38), 2, r.uniform(.5, 1.5), seed=i, sub=1)


@model(1)
def tower(m):
    """A tower of Hashim's rising and falling cities."""
    S = M('pale', '#e0d0c0')
    z = 0
    for i, (w, h) in enumerate(((8, 14), (6.5, 12), (5, 10), (3.5, 8))):
        m.box(S, 0, 0, z, w, w, h, .1)
        for k in range(int(h / 3)):
            for s in range(4):
                with m.at(rz=s * 90): m.box(glow('#806040') if (k + i + s) % 3 else DARK, 0, -w / 2, z + 1 + k * 3, w * .7, .1, 1.2)
        z += h; m.box(GOLD, 0, 0, z - .3, w + .5, w + .5, .5)
    m.cyl(GOLD, 0, 0, z, 2, 10, 0, 4, rz=45)


@model(.8, False)
def frame(m):
    """A floating window of the Konishi library."""
    m.box(GOLD, 0, 0, -1.6, 4.4, .15, .12); m.box(GOLD, 0, 0, 1.48, 4.4, .15, .12)
    for s in (-1, 1): m.box(GOLD, s * 2.14, 0, -1.6, .12, .15, 3.2); m.ball(gem('#80c0ff'), s * 2.14, 0, 1.54, .14, sub=1, smooth=False); m.ball(gem('#80c0ff'), s * 2.14, 0, -1.54, .14, sub=1, smooth=False)
