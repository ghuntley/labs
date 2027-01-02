"""Hero props of Merlin's retreat and the pirate ambush, with baked textures and CC0 scans.
blender -b --python tests/shrek-the-third/quest/build/hero_wilds.py -- [dolmen] [camp] [raid] [nature]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from qb import *
from hero import reset, S, bake, texel, scan, flow
from mathutils import Vector as V, noise
import bmesh
PI = math.pi; rnd = random.uniform


def nz(p, f=1., o=0.): return noise.noise(V((p[0] * f + o * 7.1, p[1] * f + o * 3.3, p[2] * f + o * 5.9)))


def stone(m, w, h, d, x=0, y=0, z=0, mat=None, seed=0, taper=.85, lean=(0, 0), boxy=.5, amp=.1, cuts=7, sub=4, ry=0, rx=0, rz=0, floor=None, flat=None):
    """A weathered block standing on y: a rounded mass broken by fracture planes and pitted with noise."""
    R = random.Random(seed * 17 + 3)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    planes = []
    for _ in range(cuts):
        n = V((R.uniform(-1, 1), R.uniform(-.6, 1), R.uniform(-1, 1))).normalized(); planes.append((n, R.uniform(.72, .95)))
    for v in bm.verts:
        c = v.co.copy()
        q = V([math.copysign(abs(k) ** boxy, k) for k in c])
        for n, o in planes:
            e = q.dot(n) - o
            if e > 0: q -= n * e * .85
        if flat is not None and q.z > flat: q.z = flat + (q.z - flat) * .15
        t = (q.y + 1) / 2; k = lerp(1, taper, t)
        p = V((q.x * w / 2 * k, t * h, q.z * d / 2 * k))
        s = min(w, h, d)
        big = noise.fractal(p * (1.6 / s) + V((seed * 3.1, seed, 0)), 1, 2.1, 4)
        fine = noise.ridged_multi_fractal(p * (3.5 / s) + V((0, seed * 1.7, 2)), 1, 2, 2, 1, 2) - .8
        p += c * (big * amp + fine * amp * .18) * s
        p.x += lean[0] * t * t; p.z += lean[1] * t * t
        if floor is not None and p.y < floor: p.y = floor
        v.co = p
    return m.add(bm, mat, T(x, y, z, ry, rx, rz))


def hide_back(part, keep):
    """Drop faces nobody sees (tested in model space)."""
    W = part.world
    bmesh.ops.delete(part.bm, geom=[f for f in part.bm.faces if not keep(W @ f.calc_center_median())], context='FACES'); return part


def stick(m, pts, r0, r1, mat, seg=8, n=10, wob=.12, seed=0):
    p = m.tube(pts, lambda t: lerp(r0, r1, t) * (1 + wob * math.sin(t * 13 + seed)), mat, seg=seg, n=n)
    return displace(p, r0 * .12, 6 / max(r0 * 8, .3), seed)


def log(m, a, b, r, bark, end, seg=10, r2=None):
    a, b = V(a), V(b); mid = (a + b) / 2 + V((rnd(-.02, .02), rnd(-.01, .02), rnd(-.02, .02)))
    r2 = r2 or r * .92
    m.tube([a, mid, b], lambda t: lerp(r, r2, t), bark, seg=seg, n=4, cap=False)
    for p, q, rr in ((a, mid, r), (b, mid, r2)):
        with m.along(p, p + (p - q)):
            m.lathe([(rr, 0), (rr * .9, .004), (0, .006)], mat=end, seg=seg).uv = None


def lashing(m, c, r, n=4, w=.018, mat=None, **k):
    with m.at(*c, **k):
        for i in range(n): m.torus(r, w, 0, (i - n / 2) * w * 1.9, 0, mat or S('rope'), seg=12, tube=5)


# ---------------------------------------------------------------- Merlin's doorway
def dolmen():
    reset(12)
    G = S('granite', tag='jamb', col='#857a70', moss=.36, mossCol='#5e5a2a', dirt=.6, dirtH=.7, tile=2.4, k=1.25)
    G2 = S('granite', col='#7e746a', moss=.45, mossCol='#5e5a2a', dirt=.5, tile=2.6, k=1.2)
    OAKD = S('oldwood', col='#5a3e28')
    m = Model('dolmen', sharp=65)
    # jambs lean in over the door; their inner faces stay clear of the opening
    def clear(part, s):
        W = part.world; I = W.inverted()
        for v in part.bm.verts:
            p = W @ v.co
            if p.x * s < .8 and p.z > -1.6 and p.y < 2.4: p.x = s * (.8 - (.8 - p.x * s) * .08); v.co = I @ p
        return part
    clear(stone(m, 2.0, 3.5, 1.6, -1.6, -.5, -.25, G, 1, taper=.6, lean=(.35, 0), boxy=.4, amp=.1, sub=5, floor=.1, cuts=6), -1)
    clear(stone(m, 2.1, 3.5, 1.6, 1.65, -.5, -.25, G, 2, taper=.62, lean=(-.3, 0), boxy=.4, amp=.1, sub=5, floor=.1, flat=.8, cuts=6), 1)
    lint = stone(m, 4.4, 1.05, 2.4, .1, 2.3, -.45, G, 3, taper=.85, boxy=.35, amp=.16, sub=5, rz=.04, cuts=8)
    W = lint.world; I = W.inverted()
    for v in lint.bm.verts:
        p = W @ v.co
        if abs(p.x) < 1.1 and p.y < 2.36: p.y = 2.36 - (2.36 - p.y) * .1; v.co = I @ p
    hide_back(lint, lambda p: p.z > -1.5)
    for s in (-1, 1):
        texel(hide_back(stone(m, 1.8, 3.2, 2.4, s * 2.3, -.4, -1.9, G2, 5 + s, taper=.7, lean=(-s * .4, 0), amp=.16), lambda p: p.z > -2.2), .5)
        texel(stone(m, 1.4, 1.5, 1.3, s * 2.95, -.3, .05, G2, 8 + s, taper=.55, boxy=.65, amp=.16), .8)
        stone(m, .6, .45, .5, s * 2.25, -.1, .85, G2, 11 + s, taper=.6, boxy=.7, sub=3)
    stone(m, 1.9, .2, .9, 0, -.12, .4, S('granite', col='#8a8076', tile=1.5, moss=.2), 12, boxy=.35, amp=.12, sub=4)
    # the passage behind the door
    IN = S('granite', col='#4a423a', tile=2.)
    def passage(u, v):
        a = (u * 2 - 1) * 2.2; k = 1 + nz((u * 5, v * 5, 1)) * .08; b = max(-1.5, min(1.5, a))
        return (math.sin(b) * .95 * k, .9 + math.cos(b) * 1.55 * k - (abs(a) - abs(b)) * 1.6, -.08 - v * 2.2)
    texel(m.grid(16, 8, passage, IN, out=(0, 1, -1, -1)), .3)
    texel(m.box(2.2, 2.8, .1, 0, -.1, -2.2, S('dark'), bev=0), .2)
    texel(m.box(2.0, .05, 2.2, 0, -.03, -1.1, S('char', col='#3a3028'), bev=0), .3)
    # frame of rough-hewn oak
    for s in (-1, 1): m.box(.17, 2.45, .22, s * .79, -.05, 0, OAKD, bev=.025, jit=.012, cuts=2)
    m.box(1.95, .2, .26, 0, 2.2, .01, OAKD, bev=.03, jit=.012, cuts=2)
    # the niche that holds the lantern
    with m.at(1.38, 1.6, .42):
        stone(m, .62, .16, .6, 0, -.42, .15, G2, 21, boxy=.4, amp=.1, sub=3)

    # door leaf, hinged at x = 0
    m = Model('hutdoor', ground=False, texel=1.5)
    D = S('oak', tag='door', col='#8a6238', tile=1.3, b=.01, dirt=.5, dirtH=.5, wear=.6)
    for i in range(5):
        m.box(.272, 2.19 + rnd(-.02, .01), .08, .14 + i * .28, .01, rnd(-.008, .008), D, bev=.014, jit=.005, cuts=1)
    for y in (.4, 1.7): m.box(1.3, .14, .05, .7, y, -.06, OAKD)
    m.beam((.15, .5, -.06), (1.25, 1.75, -.06), .12, .04, OAKD)
    IR = S('iron', rust=.5, tile=.5)
    for y in (.42, 1.25):
        m.extrude([(0, -.04), (.4, -.025), (.48, -.06), (.58, 0), (.48, .06), (.4, .025), (0, .04)], .02, .02, y, .05, IR, bev=.005)
        for j in range(4): m.ball(.018, .08 + j * .12, y, .062, IR, seg=6, rings=4, s=(1, 1, .6))
    # a gnarled root for a handle
    m.tube([(1.2, 1.25, .03), (1.17, 1.18, .12), (1.22, 1.05, .13), (1.19, .95, .11), (1.2, .9, .03)], lambda t: .022 + .008 * math.sin(t * 9), S('bark', col='#6a5038', tile=.5), seg=7, n=16)

    # lantern shrine of crystals
    m = Model('lightbox', ground=False, texel=2.5)
    BR = S('bronze', col='#6a5434')
    m.lathe([(0, -.26), (.2, -.26), (.22, -.23), (.2, -.2), (0, -.2)], 0, 0, .2, BR, seg=8)
    for i in range(4):
        a = i / 4 * TAU + PI / 4; m.rod((math.sin(a) * .19, -.2, .2 + math.cos(a) * .19), (math.sin(a) * .17, .14, .2 + math.cos(a) * .17), .014, mat=BR, seg=6)
    m.lathe([(0, .12), (.25, .12), (.26, .14), (.16, .2), (.07, .3), (.03, .34), (.04, .37), (0, .44)], 0, 0, .2, BR, seg=8)
    m.box(.3, .32, .02, 0, -.2, .04, S('glow', col='#c88a40', glow=.3), bev=0)
    for i, (dx, dz, h, c) in enumerate(((0, 0, .26, '#70f0c8'), (.08, .03, .17, '#60c8f0'), (-.08, .02, .19, '#90f0a0'), (.03, .09, .13, '#b0a0ff'), (-.04, .08, .12, '#70f0c8'))):
        with m.at(dx, -.21, .2 + dz, rz=-dx * 4, rx=dz * 3):
            m.lathe([(.03, 0), (.035, h * .7), (0, h)], mat=S('glow', col=c, glow=.8), seg=6)
    bake('dolmen', size=2048, out=2048, ao=1.2, bevel=.03, scale=2., deco='deco_wilds.dolmen', lod=.4, q=70, nscale=.5, nq=70)


# ---------------------------------------------------------------- camp furniture
def firepit():
    m = Model('firepit', sharp=60)
    ST = S('granite', tag='pitstone', col='#7a6e64', tile=1., b=.012, dirt=.4, dirtH=.15)
    n = 11
    for i in range(n):
        a = i / n * TAU + rnd(-.08, .08); r = .92 + rnd(-.04, .05)
        stone(m, rnd(.5, .62), rnd(.3, .42), rnd(.4, .5), math.sin(a) * r, -.08, math.cos(a) * r, ST, 30 + i, taper=.6, boxy=.7, amp=.2, sub=3, ry=a + rnd(-.3, .3), floor=.03)
    m.lathe([(.95, -.02), (.8, .03), (.5, .06), (.2, .1), (0, .11)], mat=S('ember', tag='ash'), seg=24, wob=lambda a, h, i: .05 * math.sin(a * 5 + i))
    BARK, END = S('oakbark', tag='pitlog', tile=.8, b=.012), S('oak', tag='pitlog', col='#8a6a48', tile=.5)
    for i in range(7):
        a = i / 7 * TAU + rnd(-.2, .2); r = rnd(.07, .1)
        o = (math.sin(a) * rnd(.8, 1.0), .2 + rnd(0, .08), math.cos(a) * rnd(.8, 1.0))
        b = a + rnd(-.5, .5)
        log(m, o, (math.sin(b) * .08, .1 + i * .035, math.cos(b) * .08), r, BARK, END, r2=r * .8)
    for i in range(14):
        a = rnd(0, TAU); d = rnd(0, .5)
        m.blob(rnd(.04, .08), math.sin(a) * d, .1, math.cos(a) * d, S('ember', tag='coal'), s=(1.2, .7, 1), sub=1, amp=.3)


def cauldron():
    m = Model('stewpot', sharp=55)
    IR = S('castiron', tag='pot', col='#3c3a3a')
    y0 = .38
    m.lathe([(0, y0), (.2, y0 + .02), (.36, y0 + .1), (.46, y0 + .26), (.47, y0 + .38), (.42, y0 + .52), (.38, y0 + .58), (.42, y0 + .62), (.42, y0 + .65), (.37, y0 + .65), (.36, y0 + .5)], mat=IR, seg=28)
    m.torus(.47, .015, 0, y0 + .36, 0, IR, seg=28, tube=5)
    m.cyl(.37, .01, 0, y0 + .55, 0, S('plain', tag='stew', col='#6a7a30', r=[.2, .4], glow=.12), seg=24, bev=0)
    for i in range(9):
        a = rnd(0, TAU); d = rnd(0, .3); m.ball(rnd(.02, .05), math.sin(a) * d, y0 + .56, math.cos(a) * d, S('plain', col=['#7a8a3a', '#8a6a3a', '#5a6a28'][i % 3], r=[.3, .5]), s=(1, .6, 1), seg=8, rings=5)
    for s in (-1, 1): m.torus(.06, .015, s * .44, y0 + .55, 0, IR, seg=12, tube=5, rx=PI / 2)
    m.tube([(-.45, y0 + .58, 0), (-.4, y0 + .95, 0), (0, y0 + 1.15, 0), (.4, y0 + .95, 0), (.45, y0 + .58, 0)], .014, IR, seg=6, n=16)
    for i in range(8): m.torus(.035, .009, 0, y0 + 1.2 + i * .075, 0, IR, seg=10, tube=4, rx=PI / 2, ry=(i % 2) * PI / 2, s=(1, 1, 1.4))
    POLE = S('oakbark', col='#5e4c3c', tile=1.)
    for i in range(3):
        a = i * TAU / 3 + .5
        stick(m, [(math.sin(a) * 1.15, -.1, math.cos(a) * 1.15), (math.sin(a) * .6 + .04, 1.1, math.cos(a) * .6), (math.sin(a + .6) * .06, 2.2, math.cos(a + .6) * .06), (-math.sin(a) * .18, 2.55, -math.cos(a) * .18)], .055, .035, POLE, seed=i)
    lashing(m, (0, 2.2, 0), .1, 5)
    m.tube([(.1, y0 + .5, .05), (.25, y0 + .8, .1), (.42, y0 + 1.1, .15)], .018, S('oak', col='#a08058'), seg=6)
    ST = S('granite', col='#6e645c', tile=1., b=.01)
    for i in range(9):
        a = i / 9 * TAU; stone(m, .36, .24, .3, math.sin(a) * .62, -.06, math.cos(a) * .62, ST, 60 + i, taper=.6, boxy=.7, sub=2, ry=a, floor=.02)
    m.lathe([(.6, 0), (.3, .05), (0, .07)], mat=S('ember', col='#4a403a'), seg=16)
    for i in range(4):
        a = i * 1.6; log(m, (math.sin(a) * .45, .1, math.cos(a) * .45), (math.sin(a + .4) * .05, .2, math.cos(a + .4) * .05), .06, S('char', col='#3a2c24'), S('char'))


def gong():
    m = Model('gong', sharp=55)
    W = S('oldwood', col='#6a4a30', tile=1.2)
    for s in (-1, 1):
        stick(m, [(s * .92, 0, 0), (s * .86, 1, .03), (s * .82, 2.2, 0)], .075, .055, W, seg=10, seed=s + 3)
        m.box(.14, .1, .9, s * .92, 0, 0, W, bev=.02)
        for z in (-1, 1): m.beam((s * .92, .08, z * .38), (s * .89, .55, z * .03), .06, .06, W)
        lashing(m, (s * .82, 2.1, 0), .085, 5)
    stick(m, [(-1.25, 2.22, 0), (-.6, 2.08, 0), (0, 2.04, 0), (.6, 2.08, 0), (1.25, 2.22, 0)], .06, .06, W, seg=10, n=16, seed=7)
    B = S('bronze', tag='gong', col='#a07a40', r=[.3, .55])
    m.lathe([(0, -.03), (.5, -.03), (.56, -.08), (.6, -.08), (.6, -.06), (.55, .0), (.5, .01), (.2, .015), (.15, .03), (.1, .07), (0, .085)], 0, 1.15, 0, B, seg=48, rx=PI / 2)
    for s in (-1, 1): m.tube([(s * .28, 1.66, 0), (s * .36, 1.85, .01), (s * .42, 2.06, 0)], .013, S('rope', col='#8a3a2a'), seg=6)
    # the beater hangs from one post
    m.rod((.98, .7, .05), (1.0, 1.2, .05), .015, mat=W); m.ball(.07, .98, .68, .05, S('cloth', col='#8a3a2a'))
    m.rod((1.0, 1.2, .05), (.9, 1.3, .03), .006, mat=S('rope'))


def drum():
    m = Model('framedrum', ground=False, texel=2.5)
    W = S('oak', col='#7a5434', tile=.6)
    m.lathe([(.33, -.06), (.355, -.06), (.36, .05), (.35, .065), (.33, .06), (.33, -.06)], mat=W, seg=40)
    p = m.lathe([(.362, .0), (.365, .055), (.35, .07), (.2, .072), (0, .072)], mat=S('hide', tag='drum'), seg=40); p.uv = None
    for i in range(16):
        a = i / 16 * TAU; b = a + TAU / 32
        m.rod((math.sin(a) * .363, .01, math.cos(a) * .363), (math.sin(b) * .2, -.07, math.cos(b) * .2), .006, mat=S('leather', col='#4a3020'), seg=4)
    m.torus(.2, .012, 0, -.07, 0, S('leather', col='#4a3020'), seg=20, tube=5)
    m.rod((-.33, -.04, 0), (.33, -.04, 0), .016, mat=W)


def scope():
    m = Model('scope', texel=1.5)
    W, B = S('fine', col='#6a4428'), S('brass')
    for k in range(3):
        a = k / 3 * TAU; m.rod((math.sin(a) * .45, 0, math.cos(a) * .45), (math.sin(a) * .05, 1.15, math.cos(a) * .05), .02, .03, W)
        m.rod((math.sin(a) * .45, 0, math.cos(a) * .45), (math.sin(a) * .41, .1, math.cos(a) * .41), .024, .026, B)
        m.rod((math.sin(a) * .25, .55, math.cos(a) * .25), (0, .6, 0), .008, mat=B)
    m.cyl(.08, .08, 0, 1.12, 0, B, seg=14)
    with m.at(0, 1.28, 0, rx=-.35):
        with m.at(rx=PI / 2):
            m.lathe([(0, -.4), (.065, -.4), (.07, -.38), (.1, .55), (.11, .56), (.11, .64), (.095, .64), (.09, .6), (0, .6)], mat=B, seg=20)
            m.lathe([(.08, -.15), (.094, .3)], mat=S('leather', col='#5a2a1c'), seg=20)
            for y, r in ((-.15, .082), (.3, .096), (-.38, .072)): m.torus(r, .01, 0, y, 0, B, seg=20, tube=5)
            m.lathe([(0, -.62), (.045, -.62), (.045, -.6), (.035, -.58), (.04, -.4)], mat=B, seg=14)
            m.cyl(.09, .005, 0, .605, 0, S('plain', col='#1a2430', r=[.05, .1]), seg=16, bev=0)


def chimes():
    m = Model('chimepost', sharp=60)
    B = S('oakbark', col='#6a5848', tile=1., moss=.3)
    stick(m, [(0, -.2, 0), (.08, 1.2, 0), (0, 2.6, .1), (.03, 3.1, .7), (0, 2.95, 1.35)], .12, .04, B, seg=10, n=20, seed=2)
    stick(m, [(.03, 2.2, .05), (-.3, 2.6, -.2), (-.5, 2.9, -.3)], .05, .015, B, seg=6, seed=4)
    for (z, y, k) in ((1.15, 3.0, 1.), (.65, 3.08, .7)):
        with m.at(0, y, z, s=k):
            m.rod((0, 0, 0), (0, -.3, 0), .008, mat=S('rope'))
            m.cyl(.2, .03, 0, -.33, 0, S('oak'), seg=16)
            for i in range(6):
                a = i / 6 * TAU; L = .3 + i * .06; x, zz = math.cos(a) * .15, math.sin(a) * .15
                m.rod((x, -.33, zz), (x, -.4, zz), .004, mat=S('rope'), seg=4)
                m.lathe([(.018, -.4 - L), (.022, -.4 - L), (.022, -.4), (.018, -.4), (.018, -.4 - L)], x, 0, zz, S('brass', col='#a88a58'), seg=10)
            m.rod((0, -.33, 0), (0, -1.0, 0), .005, mat=S('rope'), seg=4); m.cyl(.07, .02, 0, -.6, 0, S('oak'), seg=12)
            m.extrude([(0, 0), (.07, -.08), (0, -.2), (-.07, -.08)], .01, 0, -1.0, 0, S('paint', col='#5a7a9a'), bev=.003)


def casserole():
    m = Model('casserole', ground=False, texel=3.)
    m.lathe([(0, 0), (.18, 0), (.25, .08), (.27, .12), (.25, .125), (.22, .08), (.17, .03), (0, .03)], mat=S('clay', col='#4a6a80', r=[.25, .45]), seg=24, s=(1.3, 1, 1))
    for i in range(16):
        a = i * 2.4; r = .19 * math.sqrt(i / 16)
        m.blob(.045, math.cos(a) * r * 1.3, .09 + (.03 if i < 6 else 0), math.sin(a) * r, S('granite', col=['#8a847c', '#a09888', '#6e6860'][i % 3], tile=.4, b=.003), s=(1.2, .75, 1), sub=2, amp=.15)


def mat():
    m = Model('zenmat', sharp=70)
    m.lathe([(1.1, 0), (1.1, .025), (1.08, .035), (.6, .035), (0, .035)], mat=S('cloth', tag='rug', col='#7a3a5a', tile=.4), seg=48, wob=lambda a, h, i: .015 * math.sin(a * 7))
    m.lathe([(0, .03), (.36, .03), (.44, .08), (.45, .13), (.4, .19), (.2, .21), (0, .19)], mat=S('velvet', col='#3a5a6a'), seg=32, wob=lambda a, h, i: .02 * math.sin(a * 16))
    m.ball(.03, 0, .195, 0, S('brass'), s=(1, .5, 1))


def workbench():
    m = Model('herbal', sharp=50)
    W = S('oldwood', col='#6e5440', tile=1.2, dirt=.4)
    for i in range(4): m.box(1.8 + rnd(-.06, .06), .07, .215, rnd(-.03, .03), .78 + rnd(-.005, .005), -.33 + i * .22, W, bev=.012, jit=.006)
    for sx in (-1, 1):
        for sz in (-1, 1): stick(m, [(sx * .8, -.05, sz * .36), (sx * .74, .4, sz * .32), (sx * .72, .79, sz * .3)], .055, .05, S('oakbark', tile=.8), seed=sx * 2 + sz)
        m.beam((sx * .74, .3, -.34), (sx * .74, .3, .34), .06, .07, W)
    m.beam((-.75, .3, 0), (.75, .3, 0), .06, .08, W)
    m.box(1.5, .1, .04, 0, .68, .32, W)
    y = .85
    def book(x, y, z, w, h, d, c, ry=0):
        with m.at(x, y, z, ry=ry):
            L = S('leather', col=c, tile=.4)
            m.box(w, .012, d, 0, 0, 0, L, bev=.004); m.box(w, .012, d, 0, h - .012, 0, L, bev=.004); m.box(.02, h, d, -w / 2 + .01, 0, 0, L, bev=.006)
            m.box(w - .03, h - .024, d - .02, .005, .012, 0, S('paper', tag='pages'), bev=0)
    book(-.55, y, .05, .26, .07, .34, '#5a2a24', .2); book(-.54, y + .07, .04, .23, .06, .3, '#2e4a3a', -.1); book(-.56, y + .13, .05, .2, .05, .27, '#3a3a5a', .4)
    for i, c in enumerate(('#8a3a9a', '#3a8aa0', '#b08a30', '#4a9a60')):
        x, z, k = -.1 + i * .17, (-.2 if i % 2 else -.08), rnd(.9, 1.3)
        with m.at(x, y, z, s=k):
            G = S('plain', col=c, r=[.08, .15], glow=.25, grime=.1)
            if i % 2: m.lathe([(0, 0), (.05, 0), (.055, .1), (.02, .14), (.02, .19), (0, .19)], mat=G, seg=12)
            else: m.lathe([(0, 0), (.04, .005), (.065, .05), (.05, .1), (.02, .12), (.022, .16), (0, .16)], mat=G, seg=12)
            m.cyl(.018, .03, 0, .185 if i % 2 else .155, 0, S('oak', col='#a08058'), seg=8)
    m.lathe([(0, 0), (.07, 0), (.1, .06), (.11, .1), (.095, .1), (.08, .05), (0, .04)], .25, y, .2, S('granite', tile=.5, b=.004), seg=16)
    m.rod((.25, y + .05, .2), (.36, y + .2, .24), .02, .025, S('granite', tile=.5, b=.004))
    m.lathe([(0, 0), (.09, 0), (.13, .1), (.12, .2), (.08, .25), (.09, .28), (.07, .28), (.07, .24), (0, .24)], .65, y, -.2, S('clay', col='#9a5a3a'), seg=18)
    for i, (dx, dz, h) in enumerate(((-.15, .22, .16), (-.07, .27, .1), (-.17, .31, .07))):
        m.cyl(.03, h, dx, y, dz, S('wax'), seg=10); m.ball(.012, dx, y + h + .02, dz, S('glow', col='#ffb050'), s=(1, 1.8, 1), seg=6, rings=4)
    for i in range(3):
        with m.at(.6 + (i % 2) * .02, y + .035 + (i // 2) * .06, .12 + (i % 2) * .08, rz=PI / 2, ry=.3): m.cyl(.035, .3, 0, -.15, 0, S('paper'), seg=10)


def woodpile():
    m = Model('woodpile', sharp=50)
    B, E = S('oakbark', tile=.8, b=.012), S('oak', col='#a88860', tile=.5)
    for j in range(4):
        for i in range(6 - j):
            r = rnd(.11, .14); x = -.7 + i * .28 + j * .14; y = .13 + j * .23; L = rnd(.4, .48)
            log(m, (x, y, -L), (x + rnd(-.03, .03), y, L), r, B, E, seg=9)
    for s in (-1, 1): stick(m, [(s * .95, -.1, 0), (s * .97, .5, 0), (s * 1.0, 1.0, .02)], .04, .03, B, seg=6)


def seatstump():
    m = Model('seatstump', sharp=60)
    B = S('oakbark', tile=1., moss=.3, dirt=.4, dirtH=.2)
    m.lathe([(.62, -.1), (.46, .05), (.4, .2), (.39, .45)], mat=B, seg=24, wob=lambda a, h, i: (.25 * max(0, math.sin(a * 5 + 1)) * (1 - i / 3) ** 2) + .03 * math.sin(a * 11))
    p = m.lathe([(.39, .45), (.37, .465), (0, .46)], mat=S('oak', tag='rings', col='#a08058', tile=.6, rings=False), seg=24, wob=lambda a, h, i: .03 * math.sin(a * 11)); p.uv = None


def bundle():
    m = Model('kindling', ground=False, texel=1.5)
    for (x, y) in ((-.1, .1), (.1, .1), (0, .26)): log(m, (x, y, -.4), (x, y, .4), .1, S('oakbark', tile=.6), S('oak', col='#a88860', tile=.4), seg=9)
    for z in (-.2, .2): m.torus(.21, .015, 0, .16, z, S('rope'), seg=16, tube=5, rx=PI / 2)


def shrooms():
    for name, c, g in (('shrooms', '#b0602a', 0), ('glowshrooms', '#60c8d8', .7)):
        m = Model(name, sharp=70, texel=1.5)
        for i, (x, z, k) in enumerate(((0, 0, 1.3), (.16, .08, .9), (-.13, .1, .75), (.05, -.15, .6), (-.1, -.08, .5))):
            with m.at(x, -.02, z, ry=i * 2, rx=.15 * (i > 0), s=k):
                m.tube([(0, 0, 0), (.01, .1, 0), (0, .2, .01)], lambda t: .035 - t * .012, S('plain', col='#d8ccb0', r=[.6, .8]), seg=8, n=5)
                m.lathe([(.03, .19), (.12, .17), (.135, .185), (.12, .22), (.07, .27), (0, .285)], 0, 0, .01, S('plain', tag='cap', col=c, r=[.35, .6], glow=g), seg=16, wob=lambda a, h, j: .06 * math.sin(a * 5 + i))


def cairn():
    m = Model('cairn', sharp=70)
    y = -.05
    for i, r in enumerate([.5, .4, .33, .26, .19, .12]):
        h = r * .8
        stone(m, r * 2.3, h, r * 1.9, rnd(-.03, .03), y, rnd(-.03, .03), S('granite', col=['#8e867c', '#7a7268', '#9a8e80'][i % 3], tile=.8, b=.008, moss=.25), 80 + i, taper=.8, boxy=.85, amp=.1, cuts=3, sub=3, ry=i)
        y += h * .85


def camp():
    reset(8); firepit(); cauldron(); gong(); drum(); scope(); chimes(); casserole(); mat(); workbench(); woodpile(); seatstump(); bundle(); shrooms(); cairn()
    bake('camp', size=2048, out=1536, ao=.4, bevel=.01, scale=.8, deco='deco_wilds.camp', lod=.4, q=74, nscale=.75, nq=72)


# ---------------------------------------------------------------- the pirates' gear
def piano():
    m = Model('piano', texel=1.8)
    W, W2 = S('mahogany', col='#4e2a1c'), S('mahogany', col='#3e2016')
    m.box(1.56, 1.3, .4, 0, .06, -.1, W, bev=.015)
    m.box(1.64, .05, .46, 0, 1.36, -.1, W2, bev=.012); m.box(1.7, .05, .52, 0, 1.41, -.1, W, bev=.015)
    m.box(1.6, .08, .44, 0, 0, -.1, W2, bev=.01)
    # framed panels
    def panel(x, y, w, h, z=.1):
        for (a, b, c, d) in ((x, y, w, .04), (x, y + h - .04, w, .04), (x - w / 2 + .02, y, .04, h), (x + w / 2 - .02, y, .04, h)): m.box(c, d, .03, a, b, z + .012, W2, bev=.01)
        m.box(w - .12, h - .12, .02, x, y + .06, z + .008, W, bev=.01, taper=1)
    panel(-.36, .98, .62, .32); panel(.36, .98, .62, .32); panel(0, .14, 1.2, .42)
    # keybed, cheeks and keys
    m.box(1.5, .08, .36, 0, .64, .27, W, bev=.012)
    m.box(1.36, .05, .03, 0, .71, .445, W2, bev=.006)
    m.box(1.36, .12, .03, 0, .78, .22, W2, bev=.008, rx=-.2)
    m.box(1.36, .01, .02, 0, .775, .26, S('velvet', col='#7a1a24'), bev=0)
    n = 44; kw = 1.32 / n
    for i in range(n):
        x = -.66 + (i + .5) * kw
        texel(m.box(kw - .002, .025, .17, x, .755, .355, S('ivory'), bev=.002), 1.5)
        if i % 7 not in (2, 6) and i < n - 1: m.box(kw * .55, .018, .1, x + kw / 2, .78, .32, S('plain', col='#16120f', r=[.2, .35]), bev=.002)
    m.box(1.36, .04, .2, 0, .72, .35, W2, bev=0)
    for s in (-1, 1):
        m.extrude([(0, 0), (.38, 0), (.38, .14), (.3, .18), (.12, .2), (0, .3)], .08, s * .72, .64, .09, W2, ry=-PI / 2, bev=.012)
        m.lathe([(.04, .1), (.05, .14), (.03, .2), (.05, .32), (.03, .48), (.04, .56), (.05, .6), (.05, .64)], s * .72, 0, .38, W2, seg=12)
        m.box(.1, .1, .42, s * .72, 0, .25, W2, bev=.015)
        m.box(.035, .018, .12, s * .07, .07, .17, S('brass'), bev=.005)
    # music desk and an open score
    m.box(.8, .02, .08, 0, .9, .2, W2, bev=.005)
    with m.at(0, .91, .2, rx=-.28):
        m.box(.78, .34, .015, 0, 0, 0, W2, bev=.005)
        for s in (-1, 1): texel(m.box(.3, .32, .008, s * .152, .01, .014, S('paper', tag='score'), bev=0, ry=-s * .06), 3.)
    # bench
    with m.at(0, 0, .9):
        m.box(.9, .07, .36, 0, .44, 0, W2, bev=.012)
        m.box(.86, .05, .33, 0, .505, 0, S('leather', col='#3a2420'), bev=.02, seg=2)
        for sx in (-1, 1):
            for sz in (-1, 1): m.lathe([(.02, 0), (.025, .1), (.018, .25), (.03, .36), (.03, .44)], sx * .4, 0, sz * .13, W2, seg=8)


def cannon():
    m = Model('cannon', sharp=50, texel=1.4)
    IR = S('castiron', tag='barrel', col='#5a544e', tile=1.2, b=.003, rust=.15, r=[.4, .65], m=.6)
    prof = [(0, -1.12), (.06, -1.11), (.1, -1.06), (.1, -1.0), (.06, -.95), (.08, -.92), (.2, -.9), (.3, -.84), (.33, -.78)]
    def band(y, r, w=.07, o=.03): return [(r, y), (r + o, y + .01), (r + o, y + w - .01), (r, y + w)]
    rad = lambda y: lerp(.33, .24, (y + .78) / 1.9)
    for y in (-.76, -.4, .05, .45, .8): prof += band(y, rad(y))
    prof += [(.24, 1.05), (.29, 1.12), (.3, 1.2), (.29, 1.25), (.17, 1.25), (.16, 1.2), (.15, .6), (0, .6)]
    with m.at(0, .86, 0, rx=PI / 2 - .06):
        texel(m.lathe(prof, mat=IR, seg=32), 1.3)
    m.cyl(.08, 1.0, -.5, .84, .1, IR, rz=-PI / 2, seg=14)
    # touch hole and fuse
    m.cyl(.07, .05, 0, 1.12, -.62, IR, seg=14)
    m.tube([(0, 1.15, -.62), (.01, 1.24, -.66), (.0, 1.3, -.74), (.02, 1.28, -.8)], .016, S('rope', col='#8a7458'), seg=6, n=10)
    W, W2, F = S('oak', col='#6a4a30', tile=1.2, b=.008), S('oak', col='#4e3624', tile=1.2), S('iron', rust=.5)
    for s in (-1, 1):
        m.extrude([(-.95, .28), (.7, .28), (.7, .8), (-.15, .8), (-.15, .68), (-.55, .68), (-.55, .55), (-.95, .55)], .14, s * .42, 0, 0, W, ry=-PI / 2, bev=.02)
        m.box(.17, .05, .3, s * .42, .9, .1, F, bev=.01)
        for z in (.0, .2): m.box(.17, .14, .04, s * .42, .78, z, F, bev=.005)
        for z, y in ((.5, .6), (.5, .4), (-.35, .55), (-.35, .4), (-.75, .42)): m.ball(.03, s * .495, y, z, F, seg=8, rings=5, s=(.6, 1, 1))
        m.torus(.06, .014, s * .51, .45, -.05, F, seg=12, tube=5, rz=PI / 2)
        for z in (-.65, .45):
            with m.at(s * .6, .25, z, rz=-PI / 2):
                m.cyl(.25, .13, 0, -.065, 0, W2, seg=20, bev=.015)
                m.lathe([(.25, -.06), (.262, -.06), (.262, .06), (.25, .06)], mat=F, seg=20)
                m.cyl(.07, .2, 0, -.1, 0, F, seg=10)
    for z in (-.65, .45): m.box(1.2, .13, .14, 0, .185, z, W2, bev=.015)
    m.box(.72, .1, 1.6, 0, .3, -.12, W, bev=.015)
    m.box(.72, .3, .12, 0, .38, .55, W, bev=.015)
    m.extrude([(-.8, .4), (-.3, .4), (-.3, .5)], .3, 0, 0, 0, W2, ry=-PI / 2, bev=.01)


def balls():
    m = Model('cannonballs', texel=1.5)
    IR = S('castiron', col='#4a4644', tile=.6, rust=.15, m=.6)
    for (x, y, z) in [(-.15, .14, .09), (.15, .14, .09), (0, .14, -.17), (0, .38, 0)]: m.ball(.145, x, y, z, IR, seg=18, rings=12)
    for i in range(3):
        a = i / 3 * TAU
        m.box(.62, .06, .06, math.sin(a) * .25, 0, math.cos(a) * .25, S('oak', col='#5a3e28'), ry=a)


CW, CH, CD = 2.2, 1.0, 1.3


def chest():
    W = S('oak', col='#5e3a24', tile=1.4, b=.008, dirt=.3)
    G = S('brass', col='#9a7a4a', r=[.4, .65], tile=.8, b=.002, m=.8)
    IN = S('leather', col='#4a3428', tile=1., b=.004)
    m = Model('bigchest', texel=.75)
    for s in (-1, 1):
        for j in range(4):
            m.box(CW, CH / 4 - .006, .08, 0, j * CH / 4, s * (CD / 2 - .04), W, bev=.012)
            m.box(.08, CH / 4 - .006, CD - .16, s * (CW / 2 - .04), j * CH / 4, 0, W, bev=.012)
        m.box(CW - .16, CH - .1, .01, 0, .08, s * (CD / 2 - .085), IN, bev=0); m.box(.01, CH - .1, CD - .16, s * (CW / 2 - .085), .08, 0, IN, bev=0)
        for y in (0, CH - .1):
            m.box(CW + .04, .1, .025, 0, y, s * (CD / 2 + .01), G, bev=.008); m.box(.025, .1, CD + .04, s * (CW / 2 + .01), y, 0, G, bev=.008)
        for x in (-CW / 2 + .05, -.45, .45, CW / 2 - .05):
            m.box(.12, CH, .02, x, 0, s * (CD / 2 + .008), G, bev=.006)
            for j in range(5): m.ball(.022, x, .05 + j * .225, s * (CD / 2 + .022), G, seg=6, rings=4, s=(1, 1, .6))
        for z in (-CD / 2 + .05, CD / 2 - .05): m.box(.02, CH, .12, s * (CW / 2 + .008), 0, z, G, bev=.006)
        m.torus(.13, .022, s * (CW / 2 + .05), .55, 0, S('iron'), seg=16, tube=6, rz=PI / 2)
        m.box(.04, .1, .16, s * (CW / 2 + .02), .62, 0, G, bev=.01)
    m.box(CW - .1, .1, CD - .1, 0, 0, 0, IN, bev=0)
    m.extrude([(-.16, 0), (.16, 0), (.16, -.2), (0, -.32), (-.16, -.2)], .04, 0, CH - .02, CD / 2 + .03, G, bev=.01)
    m.box(.03, .08, .02, 0, CH - .2, CD / 2 + .05, S('dark'), bev=0)
    # a scatter of coin in the bottom
    GOLD = S('gold', tile=.3)
    texel(m.blob(.7, .3, .1, -.1, S('gold', tag='coins', tile=.4, b=.01), s=(1.1, .18, .6), amp=.2, sub=3, floor=0), .6)
    for i in range(18): m.cyl(.04, .01, rnd(-.9, .9), .1, rnd(-.5, .5), GOLD, seg=8, bev=0)

    m = Model('biglid', ground=False, texel=.75)  # hinge at origin, lid extends toward +Z
    def arcpt(t, o=0., x=0.):
        a = t * PI; return (x, max(0, math.sin(a)) ** .8 * (.5 + o), CD / 2 - math.cos(a) * (CD / 2 + o))
    N = 16
    def shell(x0, x1, o0, o1, mat, nx=1):
        secs = [[arcpt(i / N, o1, x) for i in range(N + 1)] + [arcpt(i / N, o0, x) for i in range(N, -1, -1)] for x in (x0, x1)]
        return m.loft(secs, mat)
    shell(-CW / 2, CW / 2, -.07, 0, S('plank', col='#5e3a24', tile=1.6, b=.008))
    shell(-CW / 2 + .08, CW / 2 - .08, -.08, -.07, IN)
    for x in (-CW / 2 + .05, -.45, .45, CW / 2 - .05): shell(x - .06, x + .06, -.005, .022, G)
    for s in (-1, 1):
        m.extrude([(arcpt(i / N)[2], arcpt(i / N)[1]) for i in range(N + 1)], .07, s * (CW / 2 - .035), 0, 0, W, ry=-PI / 2, bev=.01)
        m.box(CW + .04, .08, .025, 0, 0, CD / 2 + s * (CD / 2 + .01), G, bev=.008); m.box(.025, .08, CD + .04, s * (CW / 2 + .01), 0, CD / 2, G, bev=.008)
    m.box(.12, .16, .03, 0, -.1, CD + .06, G, bev=.01)


def gangplank():
    m = Model('gangplank', ground=False, texel=.5)
    W = S('oldwood', col='#7a644c', tile=1.5, b=.01)
    for i in range(3): m.box(.25, .08, 6 - rnd(0, .15), (i - 1) * .26, -.04, rnd(-.05, .05), W, bev=.012, cuts=3, jit=.004)
    for z in (-2.4, -1.2, 1.2, 2.4): m.box(.8, .05, .14, 0, -.09, z, W, bev=.01)
    for i in range(9): m.box(.6, .025, .05, 0, .04, -2.6 + i * .65, W, bev=.008)


def wreck():
    m = Model('pianowreck', texel=.5)
    W = S('mahogany', dirt=.3)
    for i in range(16):
        a = i * 2.4; d = .2 + i * .09; L = rnd(.3, 1.0); w = rnd(.08, .3)
        m.extrude([(-L / 2, -w / 2), (L / 2, -w / 2), (L / 2 - .1, 0), (L / 2 + .05, w / 2), (-L / 2 + .08, w / 2), (-L / 2 - .06, 0)], .04, math.sin(a) * d, .03 + max(0, .3 - d * .3) * rnd(.3, 1), math.cos(a) * d, W, rx=PI / 2 + rnd(-.4, .4), ry=rnd(0, 3), bev=.005)
    m.box(.9, .5, .3, .2, 0, -.2, W, rz=.25, ry=.4, jit=.05)
    m.extrude([(-.5, 0), (.5, 0), (.4, .5), (0, .6), (-.5, .3)], .04, -.3, .05, .3, S('brass', col='#a08040'), rx=-1.2, bev=.005)
    for i in range(12): m.box(.028, .022, .16, rnd(-1.3, 1.3), 0, rnd(-1.3, 1.3), S('ivory') if i % 3 else S('plain', col='#16120f'), ry=rnd(0, 3), bev=0)


def raid():
    reset(21); piano(); cannon(); balls(); chest(); gangplank(); wreck()
    bake('raid', size=2048, out=2048, ao=.5, bevel=.012, scale=1., deco='deco_wilds.raid', lod=.4, q=70, nscale=.5, nq=70)


# ---------------------------------------------------------------- scanned rocks, wood and odds and ends
def nature():
    reset(3)
    warm = dict(col='#6e645a', keep=.5, k=1.1)
    for i, n in enumerate(('01', '03', '04', '06')): scan(f'rock{i}', 'rock_moss_set_01', only='rock' + n, tris=1400, px=1024, fit=(2.4, None, None), **warm)
    for i, n in enumerate(('07', '10', '11')): scan(f'stone{i}', 'rock_moss_set_02', only='rock' + n, tris=700, px=512, fit=(1.6, None, None), **warm)
    scan('boulder', 'boulder_01', tris=2000, px=512, fit=(2.2, 1.7, None), col='#6a625a', keep=.5)
    scan('logseat', 'dead_tree_trunk', tris=1600, px=512, fit=(3.6, .58, .58), gain=1.1)
    scan('driftlog', 'dead_tree_trunk', tris=1400, px=256, fit=(3.8, .6, .6), col='#8e8272', keep=.3)
    scan('rootstump', 'tree_stump_01', tris=1800, px=512, fit=(1.5, .75, 1.5))
    for i, n in enumerate('ab'): scan(f'branch{i}', 'dry_branches_medium_01', only='01_' + n, tris=400, px=256, s=1.3)
    scan('keg', 'wine_barrel_01', tris=1400, px=256, fit=1.0)
    scan('pail', 'wooden_bucket_01', tris=800, px=256, fit=.5)
    scan('crock', 'ceramic_pot', tris=700, px=256, fit=.45)
    scan('hamper', 'wicker_basket_01', tris=900, px=256, fit=(.7, .4, .55))
    scan('crate2', 'wooden_crate_02', tris=700, px=256, fit=(1.2, .6, .7))
    scan('claypot', 'planter_pot_clay', tris=500, px=256, fit=.5)
    bake('nature', lod=.4, q=72, nscale=.5, nq=70)


if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['dolmen', 'camp', 'raid', 'nature']
    for w in want: globals()[w]()
