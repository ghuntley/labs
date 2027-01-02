# blender -b --python models.py [-- name ...]
# Hero assets modelled in Blender for Recursion.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import Model, Mat, save_pack, ROOT

pi, sin, cos, tau = math.pi, math.sin, math.cos, math.tau
REG = {}
def model(f): REG[f.__name__] = f; return f

STEEL = Mat('#8a8e94', .35, 1); CHROME = Mat('#d8dce2', .12, 1); DARK = Mat('#1c1d20', .5, .3); BLACK = Mat('#0e0e10', .6)
BRASS = Mat('#b08a48', .3, 1); GOLD = Mat('#d4a94a', .22, 1); BRONZE = Mat('#8a6038', .38, 1); WHITE = Mat('#d8d8d4', .4)
RUBBER = Mat('#151515', .85); GUN = Mat('#3a3d42', .4, .8)

@model
def banklamp():
    m = Model('banklamp')
    m.mat(BRASS).cyl(0, .015, 0, .09, .03, 14, bev=.01).rod((0, 0, -.05), (0, .36, -.05), .012).rod((0, .36, -.05), (0, .38, 0), .012)
    m.mat('#1a6a3a', .15, 0, .5).lathe([(.08, -.14), (.08, .14)], 12, (0, .36, 0), 'x', a0=-pi / 2, a1=pi / 2)
    m.mat('#ffe0a0', .3, 0, 6).box(0, .355, 0, .22, .01, .1)
    return m.finish(ao=.3)

@model
def bookshelf():
    m = Model('bookshelf', 4)
    m.mat('#c8c8c4', .5, .4)
    for s in (-1, 1): m.box(s * 1.0, 1.3, 0, .04, 2.6, .4)
    m.box(0, 1.3, -.19, 2, 2.6, .02)
    for i in range(7):
        m.mat('#c8c8c4', .5, .4).box(0, .05 + i * .42, 0, 2, .03, .4)
        if i == 6: break
        x = -.96
        while x < .9:
            t = m.rng.uniform(.04, .12); h = m.rng.uniform(.24, .36)
            m.mat(m.rng.choice(['#5a2420', '#3a3028', '#2a3440', '#6a5a40', '#34402c', '#7a6a58', '#4a3a2a']), .8).box(x + t / 2, .065 + i * .42 + h / 2, .02, t - .004, h, .26); x += t
    return m.finish(dist=.25, rays=6)

@model
def umbrella():
    m = Model('umbrella')
    m.mat('#d8d0c0', .5).rod((0, 0, 0), (0, 2.5, 0), .025)
    for i in range(10):
        a, b = i / 10 * tau, (i + 1) / 10 * tau
        V = [(0, 2.55, 0), (cos(a) * 1.4, 2.1, sin(a) * 1.4), (cos(b) * 1.4, 2.1, sin(b) * 1.4)]
        m.mat('#b8b0a0' if i % 2 else '#d8d0c0', .8).sheet(V, [(0, 1, 2)])
    return m.finish(ao=0)

@model
def brolly():
    m = Model('brolly')
    m.mat(DARK).rod((0, -.1, 0), (0, 1.1, 0), .01)
    m.mat('#1c2030', .3, .2).lathe([(.58, .85), (.45, 1.0), (.25, 1.1), (0, 1.14)], 10, cap=False)
    m.lathe([(0, 1.13), (.25, 1.09), (.45, .99), (.58, .845)], 10, cap=False)
    return m.finish(ao=0)

@model
def poolchair():
    m = Model('poolchair'); w = Mat('#e8e8e4', .3, .2)
    for s in (-1, 1): m.mat(w).tube([(s * .3, 0, .3), (s * .3, .6, .25), (s * .3, .6, -.25), (s * .3, 0, -.3)], .015).rod((s * .28, .4, .28), (s * .28, .4, -.28), .012)
    m.box(0, .42, 0, .56, .04, .55, .015)
    m.push(0, .42, -.27, rx=-.2).box(0, .28, 0, .56, .56, .04, .015).pop()
    return m.finish(ao=.4)

@model
def worktable():
    m = Model('worktable')
    m.mat('#b8b4aa', .5).box(0, .76, 0, 2.4, .05, .9, .01)
    for x in (-1.1, 1.1):
        for z in (-.38, .38): m.mat(GUN).box(x, .37, z, .05, .74, .05)
        m.box(x, .2, 0, .04, .04, .76)
    return m.finish(ao=.5)

@model
def officechair():
    m = Model('officechair')
    for i in range(5): a = i / 5 * tau; m.mat(DARK).rod((0, .08, 0), (cos(a) * .3, .05, sin(a) * .3), .02); m.ball(cos(a) * .3, .03, sin(a) * .3, .03, 6)
    m.mat(CHROME).cyl(0, .25, 0, .025, .35, 8)
    m.mat('#2a2c30', .8).box(0, .46, 0, .5, .08, .48, .03, 2).box(0, .8, -.25, .46, .55, .07, .03, 2)
    return m.finish(ao=.5)

@model
def bartable():
    m = Model('bartable')
    m.mat('#4a2e1e', .4).cyl(0, .75, 0, .45, .04, 20, bev=.01)
    m.mat(DARK).cyl(0, .37, 0, .04, .74, 8).cyl(0, .02, 0, .25, .04, 14)
    for i in range(2):
        x, z = cos(i * 2.5) * .2, sin(i * 2.5) * .2
        m.mat('#d89020', .1, 0, .4).cyl(x, .84, z, .04, .14, 10); m.mat('#f0e8d8', .6).cyl(x, .92, z, .041, .025, 10)
    return m.finish(ao=.5)

@model
def dintable():
    m = Model('dintable')
    m.mat('#e8e4dc', .9).lathe([(.75, .2), (.7, .74), (.68, .77), (0, .77)], 24)
    m.mat('#f0e8d0', .6).cyl(0, .84, 0, .025, .14, 8); m.mat('#ffb040', .3, 0, 8).ball(0, .94, 0, .018, 6, (1, 1.6, 1))
    for i in range(3):
        a = i / 3 * tau; x, z = cos(a) * .45, sin(a) * .45
        m.mat('#f4f4f0', .2).cyl(x, .78, z, .14, .015, 14)
        m.mat('#a0b0b8', .05, .9).lathe([(.03, 0), (.005, .02), (.005, .1), (.04, .14), (.035, .2)], 8, (x * .7 - z * .3, .77, z * .7 + x * .3))
    return m.finish(ao=.5)

@model
@model
def gull():
    m = Model('gull')
    m.mat('#e8e8e8', .7).ball(0, 0, 0, .1, 8, (.8, .8, 2.5))
    for s in (-1, 1):
        V = [(0, 0, .1), (s * .35, .1, .08), (s * .7, .02, -.1), (s * .3, .08, -.08), (0, 0, -.1)]
        m.mat('#b8bcc0', .7).sheet(V, [(0, 1, 3, 4), (1, 2, 3)])
    return m.finish(ao=0)

# ------------------------------------------------------------------ spacecraft and flight
GLOW = Mat('#60c8ff', .2, 0, 5); WARM = Mat('#ffc070', .2, 0, 5); SHELL = Mat('#e6e8ea', .22, .1); GLASS = Mat('#0a0e12', .05, .9)

def curve(P, n=16):
    """Catmull-Rom through points."""
    P = [Vector(p) for p in P]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(n + 1):
        t = i / n * (len(P) - 3); k = min(int(t), len(P) - 4); u = t - k; a, b, c, d = P[k:k + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3))
    return out

def sweep(m, P, widths, thick, n=20, k=14, power=3.0, lift=0.0, cup=0.0):
    """A padded ribbon swept along a path in the yz plane. P: [(z,y)]."""
    C = curve([(0, y, z) for z, y in P], n); W = curve([(w, 0, 0) for w in widths], n); T = curve([(t, 0, 0) for t in thick], n)
    V, F = [], []
    for i, c in enumerate(C):
        t = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized(); up = Vector((0, t.z, -t.y))
        if up.y < 0 and abs(t.y) < .95: up = -up
        for j in range(k):
            a = j / k * tau; ca, sa = cos(a), sin(a)
            x = W[i].x * math.copysign(abs(ca) ** (2 / power), ca); h = T[i].x * math.copysign(abs(sa) ** (2 / power), sa)
            V.append(c + Vector((x, 0, 0)) + up * (h + lift + cup * (x / max(W[i].x, 1e-3)) ** 2))
    for i in range(n):
        for j in range(k): F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    F.append(tuple(range(k))); F.append(tuple(range(n * k, n * k + k)))
    m.mesh(V, F, True); return C

# The line of a body reclining: head, shoulders, hips, knees, feet.
BODY = [(-.72, 1.22), (-.6, 1.0), (-.42, .74), (-.18, .56), (.1, .53), (.4, .58), (.65, .47), (.92, .36)]
WID = [.17, .2, .3, .3, .3, .26, .22, .18]

def _chair(name, shell, pad, glow, trim):
    m = Model(name, 5)
    m.mat(shell); C = sweep(m, BODY, WID, [.05] * 8, 28, 18, 3, -.06, .07)
    m.mat(pad); sweep(m, BODY[1:], [w * .85 for w in WID[1:]], [.035] * 7, 24, 14, 3, .0, .04)
    # seams in the upholstery
    m.mat(trim)
    for i in (8, 13, 19):
        c = C[i]; m.box(0, c.y + .035, c.z, .4, .012, .015)
    # sculpted pedestal
    m.mat(shell).lathe([(.62, 0), (.62, .04), (.5, .08), (.22, .16), (.14, .3), (.2, .42), (.3, .47)], 32, (0, 0, .05), sz=1.3)
    m.mat(glow).torus(0, .05, .05, .6, .012, 40, 4)
    m.mat(trim).lathe([(.66, 0), (.66, .02), (0, .02)], 40, (0, 0, .05), sz=1.3)
    # armrests
    for s in (-1, 1):
        m.mat(shell).tube(curve([(s * .26, .5, -.2), (s * .36, .62, -.2), (s * .36, .76, -.12), (s * .34, .78, .1), (s * .3, .76, .25), (s * .26, .55, .2)]), .035, 10)
        m.mat(pad).box(s * .33, .81, .02, .1, .04, .34, .018, 2)
        m.mat(glow).tube([(s * .3, c.y - .05, c.z) for c in C[10:24]], .008, 4)
    # the halo of sensors around the head
    m.push(0, 1.2, -.5, rx=-.55)
    m.mat(shell).torus(0, .02, 0, .3, .045, 40, 10, 'y', pi * .95, pi * 2.05)
    m.mat(shell).torus(0, .2, -.02, .24, .03, 32, 8, 'y', pi * 1.0, pi * 2.0)
    m.mat(glow).torus(0, .02, 0, .255, .01, 40, 4, 'y', pi, pi * 2)
    for i in range(13):
        a = pi + (i + .5) / 13 * pi
        m.mat(trim).rod((cos(a) * .27, .02, sin(a) * .27), (cos(a) * .17, .04, sin(a) * .17), .012, 6)
        m.mat(glow).ball(cos(a) * .165, .04, sin(a) * .165, .016, 6)
        if i % 3 == 0: m.mat(shell).rod((cos(a) * .3, .02, sin(a) * .3), (cos(a) * .24, .2, sin(a) * .24 - .02), .018, 6)
    m.pop()
    # spine and cables
    m.mat(shell).tube(curve([(0, .3, -.1), (0, .5, -.45), (0, .85, -.75), (0, 1.1, -.78)]), .06, 10, r2=.04)
    for i in range(5):
        x = (i - 2) * .05
        m.mat(RUBBER if i % 2 else trim).tube(curve([(x, 1.0, -.8), (x * 2, .6, -1.0), (x * 3, .1, -1.1), (x * 5, .02, -1.6), (x * 7, .02, -2.2)], 14), .018, 5)
    m.mark('head', 0, 1.2, -.5)
    return m.finish(dist=.5, angle=60)

@model
def memchair(): return _chair('memchair', SHELL, Mat('#8a8e94', .6), GLOW, CHROME)
@model
def darkchair(): return _chair('darkchair', Mat('#2a2a2e', .3, .7), Mat('#141416', .45), Mat('#ffb050', .2, 0, 5), BRASS)

@model
def protochair():
    """A half-built chair: bare frame, loose wiring."""
    m = Model('protochair', 9); C = curve([(0, y, z) for z, y in BODY], 20)
    for s in (-1, 1): m.mat(STEEL).tube([(s * .26, c.y - .05, c.z) for c in C], .02, 6)
    for i in range(0, 21, 3): m.mat(STEEL).rod((-.26, C[i].y - .05, C[i].z), (.26, C[i].y - .05, C[i].z), .015, 6)
    m.mat('#6a4a34', .6); sweep(m, BODY[2:6], [.24] * 4, [.03] * 4, 12, 10)
    for x in (-.25, .25):
        for z in (-.3, .5): m.mat(GUN).rod((x, 0, z), (x, .6, z), .025)
    m.push(0, 1.2, -.5, rx=-.55); m.mat(STEEL).torus(0, 0, 0, .3, .02, 32, 6, 'y', pi, tau)
    for i in range(7): a = pi + (i + .5) / 7 * pi; m.mat(BRASS).rod((cos(a) * .3, 0, sin(a) * .3), (cos(a) * .2, .03, sin(a) * .2), .012)
    m.pop()
    for i in range(8):
        c = m.rng.choice(['#a02020', '#2040a0', '#c0a020', '#202020']); x = m.rng.uniform(-.2, .2)
        m.mat(c, .6).tube(curve([(x, 1.05, -.75), (x * 2, .5, -1), (x * 4, .02, -1.2), (x * 6 + .3, .02, -1.8)], 10), .01, 4)
    m.mat(GUN).box(.7, .2, -.3, .4, .4, .5, .02); m.mat(GLOW).box(.7, .3, -.045, .2, .03, .01)
    return m.finish(dist=.3)

@model
def pod():
    """Egg-shaped isolation pod."""
    m = Model('pod')
    prof = [(0, 0), (.5, .06), (.85, .3), (1.05, .7), (1.1, 1.15), (1.02, 1.6), (.82, 2.05), (.52, 2.4), (.2, 2.58), (0, 2.6)]
    P = [(max(0, v.x), v.y) for v in curve([(r, h, 0) for r, h in prof], 24)]
    m.mat(SHELL).lathe(P, 40, (0, .25, 0), cap=False)
    m.mat(GLOW).torus(0, 1.4, 0, 1.1, .015, 48, 4)
    m.mat(DARK).torus(0, 1.44, 0, 1.098, .012, 48, 4)
    # hatch seam
    for a in (1.2, 1.95):
        m.mat(DARK).tube([(cos(a) * (r + .004), h + .25, sin(a) * (r + .004)) for r, h in P[5:18]], .012, 4)
    m.mat(GLOW).box(0, 1.6, 1.07, .12, .2, .03, .01)
    m.mat(GUN).lathe([(1.0, 0), (1.0, .08), (.8, .12), (.5, .3), (0, .32)], 40)
    m.mat(GLOW).torus(0, .09, 0, .95, .012, 40, 4)
    for i in range(6):
        a = pi + i / 5 * pi; m.mat(RUBBER).tube(curve([(cos(a) * .6, .3, sin(a) * .6), (cos(a) * 1.2, .05, sin(a) * 1.2), (cos(a) * 2, .03, sin(a) * 2)], 8), .035, 6)
    return m.finish(dist=.6, angle=70)

@model
def server():
    m = Model('server', 3)
    m.mat(DARK).box(0, 1.05, 0, .65, 2.1, 1.0, .01)
    for i in range(14):
        y = .2 + i * .13; m.mat('#2c2e32', .4, .6).box(0, y, .505, .56, .11, .02)
        for j in range(4):
            if m.rng.random() < .7: m.mat(m.rng.choice(['#40ff80', '#40c0ff', '#40c0ff', '#ffb040']), .3, 0, 4).box(-.22 + j * .05, y, .518, .02, .015, .005)
        m.mat(BLACK).box(.1, y, .517, .25, .05, .005)
    return m.finish(dist=.2, rays=6)

@model
def quantum():
    """A gold chandelier of a quantum processor in a glass-less frame."""
    m = Model('quantum')
    m.mat(DARK).cyl(0, .15, 0, .6, .3, 24, bev=.03).cyl(0, 2.5, 0, .6, .3, 24, bev=.03)
    for i in range(4): a = i / 4 * tau + .78; m.mat(STEEL).rod((cos(a) * .55, .3, sin(a) * .55), (cos(a) * .55, 2.4, sin(a) * .55), .02)
    for i in range(5):
        y = 2.2 - i * .3; r = .42 - i * .06; m.mat(GOLD).cyl(0, y, 0, r, .025, 24)
        for j in range(6):
            a = j / 6 * tau + i * .5
            m.mat(BRASS).rod((cos(a) * r * .8, y, sin(a) * r * .8), (cos(a) * r * .8, y - .3, sin(a) * r * .8), .008, 4)
            m.mat(CHROME).tube([(cos(a + .4) * r * .6 + cos(t) * .02, y - t * .03, sin(a + .4) * r * .6 + sin(t) * .02) for t in range(10)], .005, 3)
    m.mat(GLOW).cyl(0, .75, 0, .08, .3, 12).torus(0, .31, 0, .5, .012, 32, 4)
    return m.finish(dist=.3, rays=6)

@model
def station():
    """Control desk. Screens face +z; their faces are left for the game to fill."""
    m = Model('station')
    m.mat('#c8ccd0', .4, .2).box(0, .78, 0, 1.5, .05, .8, .015)
    for s in (-1, 1): m.mat(GUN).box(s * .7, .38, 0, .05, .76, .7)
    m.mat(GUN).box(0, .5, -.33, 1.4, .5, .03)
    m.mat(DARK).box(0, .815, .15, .5, .02, .16, .005).rod((0, .8, -.25), (0, 1.2, -.25), .02)
    for i, a in enumerate((-.35, .35)):
        m.push((i - .5) * .66, 1.18, -.2, ry=-a); m.mat(DARK).box(0, 0, 0, .64, .4, .03, .008); m.mark(f's{i}', 0, 0, .02); m.pop()
    m.mat(GLOW).box(0, .75, .4, 1.4, .01, .01)
    return m.finish(dist=.3)

@model
def flat():
    m = Model('flat'); m.mat(DARK).box(0, .3, 0, .6, .36, .025, .006).box(0, .08, -.03, .05, .16, .03).box(0, .01, 0, .22, .02, .16, .005)
    m.mark('s', 0, .3, .016); return m.finish(ao=.3)

@model
def files():
    m = Model('files'); m.mat('#7c8086', .45, .5).box(0, .66, 0, .46, 1.32, .65, .008)
    for i in range(4): m.mat('#868a90', .45, .5).box(0, .18 + i * .32, .33, .42, .29, .02, .005); m.mat(CHROME).box(0, .2 + i * .32, .35, .14, .025, .02); m.mat(WHITE).box(0, .27 + i * .32, .342, .1, .04, .004)
    return m.finish(dist=.2)

@model
def fridge():
    m = Model('fridge'); m.mat('#d8d6d0', .3, .2).box(0, .9, 0, .75, 1.8, .7, .03, 2)
    m.mat(DARK).box(0, 1.25, .351, .74, .01, .005); m.mat(CHROME).box(-.3, 1.45, .37, .025, .25, .03).box(-.3, .95, .37, .025, .4, .03)
    return m.finish(dist=.3)

@model
def recliner():
    m = Model('recliner'); L = Mat('#6a4630', .55)
    m.mat(L).box(0, .25, 0, .9, .3, .85, .05, 2).box(0, .44, .05, .6, .12, .7, .05, 2)
    for s in (-1, 1): m.box(s * .4, .5, 0, .2, .36, .85, .07, 3)
    m.push(0, .45, -.38, rx=-.2).box(0, .35, 0, .8, .75, .22, .08, 3).box(0, .6, .08, .5, .25, .12, .05, 2).pop()
    return m.finish(dist=.3, angle=60)

@model
def couch():
    m = Model('couch'); F = Mat('#8a8478', .9)
    m.mat(F).box(0, .25, 0, 2.1, .26, .9, .04, 2).box(0, .62, -.36, 2.1, .55, .2, .07, 2)
    for s in (-1, 1): m.box(s * .98, .45, 0, .18, .4, .9, .06, 2)
    for i in range(3): m.box((i - 1) * .59, .43, .07, .58, .14, .7, .05, 2); m.push((i - 1) * .59, .68, -.2, rx=-.15).box(0, 0, 0, .57, .42, .16, .06, 2).pop()
    for x in (-.95, .95):
        for z in (-.38, .38): m.mat('#3a2a1e', .5).cyl(x, .06, z, .03, .12, 8)
    return m.finish(dist=.3, angle=60)

@model
def bigbed():
    m = Model('bigbed')
    m.mat('#5a4030', .6).box(0, .15, 0, 1.7, .3, 2.1, .03).box(0, .6, -1.05, 1.8, 1.2, .1, .03)
    m.mat('#dcd8d0', .95).box(0, .42, 0, 1.6, .26, 2.0, .08, 3).box(-.4, .6, -.72, .65, .14, .4, .06, 2).box(.4, .6, -.72, .65, .14, .4, .06, 2)
    m.mat('#7a8088', .95).box(0, .5, .3, 1.66, .16, 1.45, .06, 2)
    return m.finish(dist=.3)

@model
def floorlamp():
    m = Model('floorlamp'); m.mat(DARK).cyl(0, .015, 0, .15, .03, 16).rod((0, 0, 0), (0, 1.4, 0), .012)
    m.mat('#ffd8a0', .8, 0, 1.6).lathe([(.22, 1.3), (.15, 1.6)], 20, cap=False); m.lathe([(.148, 1.6), (.218, 1.3)], 20, cap=False)
    return m.finish(ao=0)

@model
def tablelamp():
    m = Model('tablelamp'); m.mat('#6a7a80', .2).lathe([(.07, 0), (.1, .1), (.08, .2), (.02, .28), (.015, .35)], 14)
    m.mat('#ffd8a0', .8, 0, 1.6).lathe([(.17, .3), (.11, .52)], 18, cap=False); m.lathe([(.108, .52), (.168, .3)], 18, cap=False)
    return m.finish(ao=0)

@model
def bike():
    m = Model('bike')
    for z in (-.52, .52):
        m.mat(RUBBER).torus(0, .34, z, .33, .018, 28, 5, 'x'); m.mat(CHROME).torus(0, .34, z, .31, .008, 28, 3, 'x')
        for i in range(8): a = i / 8 * pi; m.rod((0, .34 + cos(a) * .31, z + sin(a) * .31), (0, .34 - cos(a) * .31, z - sin(a) * .31), .003, 3)
    F = Mat('#2a7a8a', .3, .5); bb, st, ht, hb = (0, .3, -.08), (0, .8, -.2), (0, .82, .36), (0, .68, .4)
    m.mat(F)
    for a, b in ((bb, st), (st, ht), (bb, hb), (ht, hb), (bb, (0, .34, -.52)), (st, (0, .34, -.52)), (hb, (0, .34, .52))): m.rod(a, b, .016)
    m.mat(BLACK).box(0, .92, -.23, .14, .05, .26, .02).rod((-.25, .95, .34), (.25, .95, .34), .012); m.mat(CHROME).rod(st, (0, .9, -.22), .012).rod(ht, (0, .95, .34), .012)
    return m.finish(ao=0)

@model
def butterfly():
    m = Model('butterfly'); m.mat(BLACK).rod((0, 0, -.02), (0, 0, .02), .003, 4)
    for s in (-1, 1):
        V = [(0, 0, .01), (s * .05, .02, .04), (s * .06, .024, 0), (s * .04, .016, -.035), (0, 0, -.015)]
        m.mat('#f08a20', .6, 0, .6).sheet(V, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], .002)
    return m.finish(ao=0)

@model
def shark():
    m = Model('shark'); m.mat('#6a7a86', .4)
    m.loft([(-.6, .02, .04), (-.3, .07, .09), (0, .12, .14), (.3, .11, .12), (.5, .06, .06), (.62, .01, .01)], 12)
    m.prism([(-.1, .1), (.12, .1), (-.12, .32)], .02, 'x').prism([(-.55, 0), (-.8, .28), (-.68, 0), (-.78, -.2)], .02, 'x')
    for s in (-1, 1): m.prism([(s * .08, .2), (s * .35, -.05), (s * .08, .02)], .015, 'y', (0, -.08, 0))
    return m.finish(ao=0, angle=80)

@model
def fireplace():
    m = Model('fireplace'); S = Mat('#8a847a', .9)
    m.mat(S).box(-.8, .6, 0, .5, 1.2, .5, .02).box(.8, .6, 0, .5, 1.2, .5, .02).box(0, 1.05, 0, 1.1, .3, .5, .02).box(0, .05, .2, 2.4, .1, .9, .02)
    m.mat('#4a3020', .5).box(0, 1.25, .05, 2.3, .1, .65, .02)
    m.mat(BLACK).box(0, .5, -.2, 1.1, .8, .05)
    m.mat('#ff5010', .5, 0, 6).box(0, .13, 0, .8, .06, .3)
    for i in range(3): m.mat('#2a1a10', .9).rod((-.35, .2 + i * .04, -.1 + i * .1), (.35, .22, .1 - i * .1), .05)
    return m.finish(dist=.4)

@model
def phone():
    m = Model('phone'); m.mat(DARK).box(0, 0, 0, .012, .15, .072, .005); m.mat('#80b0ff', .2, 0, 1).box(.0065, 0, 0, .002, .135, .064); return m.finish(ao=0)

@model
def specs():
    m = Model('specs')
    for s in (-1, 1): m.mat('#1a1410', .4).torus(s * .032, 0, .02, .021, .0028, 16, 4, 'z').rod((s * .053, .005, .018), (s * .076, .01, -.09), .002, 3)
    m.rod((-.011, .004, .022), (.011, .004, .022), .0025, 3); return m.finish(ao=0)

@model
def cap():
    m = Model('cap'); m.mat('#2a3040', .9).lathe([(.094, .03), (.096, .07), (.085, .11), (.055, .14), (0, .15)], 24, (0, 0, -.085), sz=1.15)
    m.mat('#232838', .9).lathe([(.098, .025), (.1, .06), (.096, .065)], 24, (0, 0, -.085), cap=False, sz=1.15)
    return m.finish(ao=0)

@model
def mug():
    m = Model('mug'); m.mat('#e8e4dc', .2).lathe([(.035, 0), (.042, .1), (.038, .1), (.03, .01)], 14).torus(.045, .05, 0, .025, .006, 10, 4, 'z')
    m.mat('#2a1408', .1).cyl(0, .085, 0, .037, .005, 12); return m.finish(ao=0)

@model
def bottle():
    m = Model('bottle'); m.mat('#3a5a2a', .1, .3).lathe([(.035, 0), (.038, .18), (.015, .24), (.013, .3), (0, .3)], 10)
    m.mat('#d8ccb0', .8).cyl(0, .1, 0, .039, .08, 10); return m.finish(ao=0)

@model
def tumbler():
    m = Model('tumbler'); m.mat('#c87a20', .1, .2, .3).cyl(0, .03, 0, .036, .05, 12); m.mat('#a8b0b8', .05, .8).lathe([(.038, 0), (.042, .1)], 12, cap=False)
    return m.finish(ao=0)

# ------------------------------------------------------------------ vehicles (facing +z)
def wheels(m, x, zs, r=.34, w=.24):
    for s in (-1, 1):
        for z in zs:
            m.mat(RUBBER).cyl(s * x, r, z, r, w, 20, 'x', bev=.06); m.mat(CHROME).cyl(s * (x + .01), r, z, r * .6, w, 14, 'x')
            for i in range(5): a = i / 5 * tau; m.mat(DARK).cyl(s * (x + .015), r + cos(a) * r * .38, z + sin(a) * r * .38, r * .12, w, 6, 'x')

def lamps(m, L, y, x=.6):
    for s in (-1, 1):
        m.mat('#fff4e0', .1, 0, 5).box(s * x, y, L - .02, .34, .13, .08, .02); m.mat('#ff1a10', .2, 0, 3).box(s * x, y + .06, -L + .02, .36, .12, .08, .02)

def _car(name, col, kind='sedan'):
    m = Model(name); B = Mat(col, .22, .5)
    if kind == 'sedan':
        m.mat(B).loft([(-2.35, .7, .18, .68), (-2.28, .86, .27, .7), (-1.8, .92, .32, .7), (0, .93, .32, .68), (1.6, .91, .28, .65), (2.2, .85, .22, .6), (2.35, .7, .15, .58)], 24, power=4.5)
        m.mat(GLASS).loft([(-1.55, .8, .04, .98), (-.95, .74, .27, 1.13), (-.2, .73, .3, 1.15), (.35, .74, .27, 1.13), (1.05, .8, .04, .94)], 20, power=4)
        m.mat(B).loft([(-.95, .62, .03, 1.39), (-.2, .63, .04, 1.44), (.35, .62, .03, 1.39)], 12, power=4)
        for s in (-1, 1):
            m.mat(B).rod((s * .8, .95, 1.0), (s * .62, 1.38, .35), .03).rod((s * .8, .98, -1.5), (s * .62, 1.38, -.95), .05).box(s * .74, 1.18, -.25, .04, .45, .1)
            m.box(s * 1.0, 1.02, .8, .16, .1, .1, .03)
            m.mat(DARK).box(s * .935, .7, -.25, .01, .5, .01).box(s * .935, .7, .85, .01, .45, .01)
        m.mat(DARK).box(0, .58, 2.34, .7, .14, .06).box(0, .4, 0, 1.7, .08, 4.3); m.mat('#d8d8d0', .5).box(0, .62, -2.36, .32, .15, .02)
        lamps(m, 2.33, .68); wheels(m, .82, (-1.45, 1.45))
    elif kind == 'jeep':
        m.mat(B).box(0, .85, 0, 1.8, .6, 4.2, .08, 2).box(0, 1.45, -.55, 1.7, .65, 2.9, .06, 2)
        m.mat(GLASS).box(0, 1.45, .9, 1.5, .5, .04).box(0, 1.45, -2.0, 1.4, .45, .04)
        for s in (-1, 1):
            for z in (.4, -.55, -1.5): m.mat(GLASS).box(s * .855, 1.47, z, .03, .45, .8)
            m.mat(DARK).box(s * .93, 1.0, 1.35, .14, .1, 1.0, .03).box(s * .93, 1.0, -1.35, .14, .1, 1.0, .03).box(s * .7, 1.83, -.55, .05, .06, 2.6)
        m.mat(DARK).box(0, .6, 2.12, 1.9, .2, .2, .03).box(0, .6, -2.12, 1.9, .2, .2, .03)
        for i in range(7): m.box(-.3 + i * .1, .92, 2.105, .05, .25, .02)
        m.mat(RUBBER).cyl(0, 1.1, -2.2, .38, .25, 18, 'z', bev=.05)
        lamps(m, 2.13, .92, .65); wheels(m, .85, (-1.35, 1.35), .42, .3)
    elif kind == 'truck':
        W2 = Mat('#e4e0d4', .35, .2)
        m.mat(B).box(0, .85, 1.75, 1.9, .6, 1.5, .06, 2).box(0, .85, .45, 1.9, .6, 1.2, .05).box(0, .62, -1.3, 1.9, .2, 2.3)
        for s in (-1, 1): m.mat(B).box(s * .9, .9, -1.3, .1, .55, 2.3, .03); m.mat(W2).box(s * .955, .95, 0, .02, .18, 4.9)
        m.mat(B).box(0, .9, -2.42, 1.9, .55, .1, .03)
        m.mat(W2).box(0, 1.45, .4, 1.8, .65, 1.15, .08, 2)
        m.mat(GLASS).box(0, 1.47, .98, 1.6, .5, .04).box(0, 1.47, -.18, 1.4, .42, .04)
        for s in (-1, 1): m.box(s * .905, 1.47, .45, .03, .45, .8)
        m.mat(CHROME).box(0, .85, 2.51, 1.2, .3, .04).box(0, .55, 2.55, 2.0, .18, .15, .03).box(0, .55, -2.52, 2.0, .15, .15, .03)
        m.mat(DARK).box(0, .73, -1.3, 1.7, .02, 2.2)
        lamps(m, 2.53, .88, .75); wheels(m, .85, (-1.6, 1.7), .4, .28)
    elif kind == 'van':
        m.mat(B).box(0, 1.35, -.3, 2.0, 1.9, 4.6, .12, 2).box(0, .9, 2.2, 1.95, .9, .8, .12, 2)
        m.mat(GLASS).box(0, 1.75, 2.0, 1.8, .7, .05)
        for s in (-1, 1): m.box(s * 1.0, 1.75, 1.4, .03, .6, .9)
        m.mat(DARK).box(0, .5, 2.6, 2.0, .2, .15)
        lamps(m, 2.62, 1.0, .7); wheels(m, .9, (-1.6, 1.7), .38, .28)
    return m

@model
def sedan(): return _car('sedan', '#b8bcc0').finish(dist=.6, angle=50)
@model
def taxi():
    m = _car('taxi', '#e8a810'); m.mat('#fff0c0', .3, 0, 2).box(0, 1.55, -.2, .6, .18, .25, .03)
    for s in (-1, 1): m.mat(BLACK).box(s * .935, .8, 0, .01, .08, 3.6)
    return m.finish(dist=.6, angle=50)
@model
def cruiser():
    m = _car('cruiser', '#e8e8ea')
    m.mat(DARK).box(0, 1.5, -.2, 1.2, .06, .3)
    m.mat('#ff1010', .2, 0, 6).box(-.32, 1.57, -.2, .5, .1, .26, .02); m.mat('#1040ff', .2, 0, 6).box(.32, 1.57, -.2, .5, .1, .26, .02)
    for s in (-1, 1): m.mat('#1a3a8a', .3, .3).box(s * .936, .72, 0, .012, .14, 3.8)
    m.mat(DARK).box(0, .6, 2.45, .9, .4, .06)
    return m.finish(dist=.6, angle=50)
@model
def jeep(): return _car('jeep', '#3a4a3a', 'jeep').finish(dist=.6)
@model
def suv(): return _car('suv', '#16181c', 'jeep').finish(dist=.6)
@model
def truck(): return _car('truck', '#3a6aa8', 'truck').finish(dist=.6)
@model
def van(): return _car('van', '#d8d8d4', 'van').finish(dist=.6)
@model
def firetruck():
    m = Model('firetruck'); R = Mat('#a81810', .3, .3)
    m.mat(R).box(0, 1.6, 3.0, 2.4, 2.2, 2.2, .1, 2).box(0, 1.6, -1.3, 2.4, 2.0, 6.2, .06)
    m.mat(GLASS).box(0, 2.1, 4.11, 2.1, .8, .04)
    for s in (-1, 1):
        m.mat(GLASS).box(s * 1.21, 2.1, 3.3, .03, .7, 1.0); m.mat(WHITE).box(s * 1.215, 1.3, -.2, .02, .15, 8.4)
        for z in (-3.3, -1.3, .7): m.mat(STEEL).box(s * 1.215, 1.95, z, .03, 1.0, 1.7)
        m.mat('#ff1010', .2, 0, 6).box(s * .8, 2.8, 3.6, .5, .2, .3)
        m.mat(CHROME).box(s * .4, 2.9, -1, .08, .2, 6.5)
    for i in range(16): m.mat(CHROME).box(0, 2.9, -4 + i * .4, .8, .05, .05)
    lamps(m, 4.25, 1.1, .85); wheels(m, 1.05, (-2.8, 2.9), .52, .35)
    return m.finish(dist=.8)

@model
def heli():
    m = Model('heli'); B = Mat('#d8dce0', .25, .3); A = Mat('#c84a18', .3, .3)
    m.mat(B).loft([(-2.2, .3, .35, 1.6), (-1.2, .8, .8, 1.45), (0, 1.0, .95, 1.4), (1.2, .95, .85, 1.35), (2.2, .6, .5, 1.15), (2.7, .15, .15, 1.05)], 20, power=2.6)
    m.mat(GLASS).loft([(.6, .99, .6, 1.6), (1.3, .96, .7, 1.5), (2.15, .64, .45, 1.3), (2.5, .3, .2, 1.2)], 20, power=2.6)
    m.mat(A).loft([(-1.0, .86, .12, 1.0), (0, 1.02, .14, 1.0), (1.2, .97, .12, 1.0)], 20, power=2.6)
    m.mat(B).loft([(-7, .12, .15, 1.9), (-2, .35, .4, 1.65)], 10).box(0, 2.45, -.5, 1.0, .5, 2.0, .2, 2)
    m.mat(A).prism([(-6.6, 1.9), (-7.4, 3.2), (-7.8, 3.2), (-7.3, 1.8)], .1, 'x').box(0, 1.85, -5.8, 2.2, .06, .5)
    m.mat(DARK).cyl(0, 2.9, -.2, .1, .6, 10).cyl(.15, 2.6, -7.5, .7, .03, 16, 'x')
    for s in (-1, 1):
        m.mat(GUN).tube([(s * 1.1, .08, -1.6), (s * 1.1, .08, 1.6), (s * 1.1, .3, 2.0)], .05)
        for z in (-.8, .9): m.rod((s * 1.1, .08, z), (s * .6, .7, z), .04)
        m.mat(GLASS).box(s * 1.0, 1.65, -.2, .04, .6, 1.0)
    m.mat('#ff2010', .2, 0, 6).ball(0, 3.25, -7.6, .08, 6); m.mat('#fff4e0', .2, 0, 6).ball(0, .75, 2.0, .12, 8)
    m.mark('rotor', 0, 3.2, -.2)
    return m.finish(dist=1, angle=60)
@model
def rotor():
    m = Model('rotor'); m.mat(DARK).cyl(0, 0, 0, .25, .2, 10)
    for i in range(4): m.push(ry=i / 4 * tau).box(2.8, 0, 0, 5.4, .04, .32).pop()
    return m.finish(ao=0)

@model
def kayak():
    m = Model('kayak')
    m.mat('#d8501a', .3).loft([(-2.4, .01, .02, .12), (-1.6, .2, .13, .05), (-.5, .31, .17, .05), (.5, .31, .17, .05), (1.6, .2, .14, .08), (2.5, .01, .02, .18)], 16)
    m.mat(BLACK).torus(0, .21, -.1, .24, .025, 20, 5); m.lathe([(.22, .2), (0, .21)], 16, (0, 0, -.1), sz=1.5)
    for z in (1.0, -1.2): m.rod((-.2, .18, z - .2), (.2, .18, z + .2), .008, 4).rod((.2, .18, z - .2), (-.2, .18, z + .2), .008, 4)
    return m.finish(ao=.3, angle=70)
@model
def paddle():
    m = Model('paddle'); m.mat(DARK).rod((-1, 0, 0), (1, 0, 0), .015)
    for s in (-1, 1): m.mat('#e8c020', .4).ball(s * 1.1, 0, 0, .1, 10, (2.4, 1, .15))
    return m.finish(ao=0)

# ------------------------------------------------------------------ outdoors
@model
def saguaro():
    m = Model('saguaro', 4); G = Mat('#5c6a48', .85)
    def rib(P, r):
        C = curve(P, 12); m.mat(G).tube(C, r, 12, radii=[r * (1 if i < 11 else .8 if i == 11 else .3) for i in range(13)])
        return C
    rib([(0, 0, 0), (0, 2.5, 0), (.05, 5.5, 0)], .3)
    for a, y, L, u in ((0, 2.0, 1.0, 2.2), (2.6, 2.6, .9, 1.6), (4.3, 3.0, .8, 1.2)):
        c, s = cos(a), sin(a); rib([(0, y, 0), (c * L * .8, y + .1, s * L * .8), (c * L, y + .6, s * L), (c * L, y + u, s * L)], .2)
    return m.finish(dist=1, angle=80)
@model
def cactus():
    m = Model('cactus'); m.mat('#66704c', .85).lathe([(.25, 0), (.35, .3), (.3, .6), (.1, .75), (0, .76)], 12); return m.finish(ao=.5)

@model
def pine():
    """A conifer with real volume for close passes."""
    m = Model('pine', 7); m.mat('#4a3628', .9).cyl(0, 2, 0, .25, 4, 7, r2=.15)
    for i in range(10):
        y = 1.6 + i * .9; r = 2.5 - i * .23; n = 16
        V = [(0, y + 1.9, 0)] + [(cos((j + i * .5) / n * tau) * r * (1 if j % 2 else .6) * m.rng.uniform(.8, 1.15), y - (.45 if j % 2 else 0) * m.rng.uniform(.5, 1.3), sin((j + i * .5) / n * tau) * r * (1 if j % 2 else .6) * m.rng.uniform(.8, 1.15)) for j in range(n)] + [(0, y + .5, 0)]
        m.mat(['#34442e', '#3a4a32', '#2e3e2c'][i % 3], .9).mesh(V, [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)] + [(n + 1, 1 + (j + 1) % n, 1 + j) for j in range(n)], True)
    return m.finish(dist=2, rays=6, angle=80)

@model
def broadleaf():
    m = Model('broadleaf', 3); m.mat('#4e4034', .9).tube([(0, 0, 0), (.1, 1.5, 0), (0, 3.2, .1)], .3, 8, r2=.2)
    for i in range(4): a = i * 1.7; m.rod((0, 2.8, 0), (cos(a) * 1.6, 4.6, sin(a) * 1.6), .14, 6, .06)
    for i in range(16):
        a = m.rng.uniform(0, tau); d = m.rng.uniform(0, 2.2); r = m.rng.uniform(.9, 1.6)
        m.mat(m.rng.choice(['#c8c8c8', '#b0b0b0', '#e0e0e0', '#a0a0a0']), .9).ball(cos(a) * d, 5.2 + m.rng.uniform(-.8, 1.4) - d * .3, sin(a) * d, r, 8, (1, .8, 1))
    return m.finish(dist=2.5, rays=8, angle=80)

@model
def lamppost():
    m = Model('lamppost'); m.mat('#3a3e44', .5, .7).cyl(0, .4, 0, .14, .8, 10, r2=.1).tube([(0, .8, 0), (0, 6.5, 0), (0, 7.1, .4), (0, 7.2, 1.8)], .07, 8, r2=.05)
    m.box(0, 7.2, 2.0, .3, .12, .7, .04); m.mat('#ffd8a0', .2, 0, 8).box(0, 7.13, 2.0, .22, .03, .55); m.mark('l', 0, 7.0, 2.0)
    return m.finish(ao=0)
@model
def signal():
    m = Model('signal'); m.mat('#3a3e44', .5, .7).rod((0, 0, 0), (0, 6, 0), .1, 8).rod((0, 5.8, 0), (0, 5.8, 5), .07, 6)
    for z in (2.5, 4.5):
        m.mat('#c8a020', .5).box(0, 5.2, z, .3, 1.0, .35, .03)
        for i, c in enumerate(('#ff2010', '#402a00', '#003018')): m.mat(c, .2, 0, 5 if i == 0 else 0).cyl(.16, 5.5 - i * .3, z, .1, .03, 10, 'x').cyl(-.16, 5.5 - i * .3, z, .1, .03, 10, 'x')
    return m.finish(ao=0)
@model
def cone():
    m = Model('cone'); m.mat('#e85a10', .5).cyl(0, .38, 0, .17, .7, 12, r2=.03); m.mat('#eeeeee', .4).cyl(0, .42, 0, .105, .12, 12, r2=.08); m.mat(DARK).box(0, .02, 0, .4, .04, .4); return m.finish(ao=0)
@model
def watertower():
    m = Model('watertower'); m.mat('#6a5444', .9).cyl(0, 5, 0, 2.2, 4, 16).cyl(0, 7.6, 0, 2.4, 1.2, 16, r2=.1)
    for i in range(4): a = i / 4 * tau + .7; m.mat(DARK).rod((cos(a) * 1.8, 0, sin(a) * 1.8), (cos(a) * 1.8, 3, sin(a) * 1.8), .1)
    for y in (3.6, 4.6, 5.6, 6.5): m.mat(DARK).torus(0, y, 0, 2.21, .04, 16, 3)
    return m.finish(ao=.5)
@model
def mailbox():
    m = Model('mailbox'); m.mat('#5a4030', .9).box(0, .55, 0, .1, 1.1, .1); m.mat('#2a3a5a', .4, .5).box(0, 1.2, 0, .2, .2, .5, .06, 2); m.mat('#c02020').box(.11, 1.3, 0, .01, .2, .04); return m.finish(ao=0)
@model
def marker():
    """Carved oak marker."""
    m = Model('marker'); m.mat('#8a6a48', .8).prism([(-.25, 0), (.25, 0), (.25, 1.0), (.15, 1.15), (0, 1.2), (-.15, 1.15), (-.25, 1.0)], .08, 'z', bev=.015)
    m.mat('#3a2a1a', .9)
    for i in range(4): m.box(0, .95 - i * .1, .042, .32 - (i % 2) * .1, .025, .005)
    for i in range(9): a = i / 9 * tau; m.mat('#5a5e64', .9).ball(cos(a) * .45, .05, sin(a) * .35, .14, 6, (1.2, .7, 1))
    return m.finish(dist=.3)
@model
def buoyf():
    m = Model('buoyf'); m.mat('#c83a20', .5).lathe([(0, -.3), (.5, -.2), (.55, .2), (.3, .5), (.1, 1.6), (0, 1.7)], 12); m.mat(WHITE).cyl(0, .3, 0, .52, .12, 12, r2=.46); m.mat('#ffd080', .2, 0, 5).ball(0, 1.75, 0, .1, 8); return m.finish(ao=.3)
@model
def penguin():
    m = Model('penguin'); m.mat('#1a1c20', .5).ball(0, .5, 0, .25, 12, (1, 1.9, .9)).ball(0, 1.0, 0, .14, 10)
    m.mat('#e8e8e4', .6).ball(0, .48, .07, .22, 12, (.9, 1.8, .8)); m.mat('#e8a030', .5).ball(0, .88, .1, .08, 8).rod((0, 1.0, .12), (0, .97, .26), .025, 6, .005)
    return m.finish(ao=.3)
@model
def sheep():
    m = Model('sheep'); m.mat('#d8d4c8', .95).ball(0, .65, 0, .35, 10, (1, .9, 1.5)); m.mat('#2a2624', .8).ball(0, .8, .55, .14, 8, (1, 1, 1.4))
    for x in (-.15, .15):
        for z in (-.3, .3): m.rod((x, 0, z), (x, .5, z), .04)
    return m.finish(ao=.5)

# ------------------------------------------------------------------ landmarks
@model
def bigbend():
    """Amor's impossible tower: a hairpin over Billionaires' Row."""
    m = Model('bigbend', 2); R, H, w = 30, 300, 11
    path = [(-R, y) for y in range(0, H, 10)] + [(-cos(a) * R, H + sin(a) * R) for a in [i / 16 * pi for i in range(17)]] + [(R, y) for y in range(H - 10, -1, -10)]
    for i in range(len(path) - 1):
        (x0, y0), (x1, y1) = path[i], path[i + 1]; a = math.atan2(x1 - x0, y1 - y0); L = math.hypot(x1 - x0, y1 - y0)
        m.push((x0 + x1) / 2, (y0 + y1) / 2, 0, rz=-a)
        m.mat('#5a6a7c', .12, .9).box(0, 0, 0, w * 2, L + .6, w * 2)
        m.mat('#c8ccd0', .4, .6).box(0, L / 2, 0, w * 2 + .8, .8, w * 2 + .8)
        for k in range(4):
            for j in range(2):
                if m.rng.random() < .45: m.mat(m.rng.choice(['#ffd8a0', '#ffe8c8', '#c8dcff']), .3, 0, 1.5).box(-w + 3 + k * 5.3, (j - .5) * L / 2, 0, 3.6, L / 2 - 2, w * 2 + .2)
                if m.rng.random() < .45: m.mat('#ffd8a0', .3, 0, 1.3).box(0, (j - .5) * L / 2, -w + 3 + k * 5.3, w * 2 + .2, L / 2 - 2, 3.6)
        m.pop()
    for x in (-R - w, -R + w, R - w, R + w):
        for z in (-w, w): m.mat('#d0d4d8', .4, .6).box(x, H / 2, z, 1.2, H, 1.2)
    return m.finish(ao=0)
@model
def chrysler():
    m = Model('chrysler', 1); S = Mat('#8a8a88', .7)
    m.mat(S).box(0, 40, 0, 60, 80, 60).box(0, 130, 0, 34, 100, 34)
    for i in range(7): r = 17 - i * 2.2; m.mat(CHROME).cyl(0, 186 + i * 11, 0, r, 12, 8, r2=r - 2.2); m.mat('#fff0d0', .3, 0, 3).cyl(0, 184 + i * 11, 0, r + .2, 2.5, 8)
    m.mat(CHROME).cyl(0, 290, 0, 2, 60, 8, r2=.1)
    for i in range(40): m.mat('#ffd8a0', .3, 0, 1.2).box(m.rng.uniform(-15, 15), m.rng.uniform(85, 175), 0, 2, 3, 34.4); m.box(0, m.rng.uniform(85, 175), m.rng.uniform(-15, 15), 34.4, 3, 2)
    return m.finish(ao=0)
@model
def bridge():
    """Suspension bridge along x, deck at y=40."""
    m = Model('bridge'); S = Mat('#6a7480', .6, .5); L = 500
    m.mat('#4a4e54', .7).box(0, 40, 0, L * 2, 4, 24)
    for x in (-250, 250):
        for z in (-14, 14): m.mat(S).box(x, 60, z, 8, 140, 6)
        for y in (70, 100, 126): m.box(x, y, 0, 6, 6, 30)
    for z in (-13, 13):
        P = [(-L, 42, z)] + [(-250 + i * 25, 46 + 84 * ((i - 10) / 10) ** 2, z) for i in range(21)] + [(L, 42, z)]
        m.mat(S).tube(P, 1.0, 5)
        for p in P[2:-2]: m.rod(p, (p[0], 42, z), .3, 3); m.mat(WARM).box(p[0], p[1], z, 2, 2, 2); m.mat(S)
    return m.finish(ao=0)
@model
def hoop():
    m = Model('hoop'); m.mat(GUN).rod((0, 0, -1), (0, 3.4, -1), .08).rod((0, 3.4, -1), (0, 3.4, 0), .06); m.mat(WHITE).box(0, 3.4, 0, 1.8, 1.05, .04); m.mat('#e85a10', .4, .5).torus(0, 3.05, .3, .23, .015, 16, 4); return m.finish(ao=0)
@model
def derrick():
    """Deck crane of the rig."""
    m = Model('derrick'); Y = Mat('#c89a20', .5, .3)
    m.mat(Y).cyl(0, 4, 0, 1.2, 8, 12).box(0, 9.5, 0, 4, 3, 5, .1)
    m.push(0, 10, 2, rx=-.5)
    for x in (-.8, .8):
        for y in (-.8, .8): m.rod((x, y, 0), (x * .3, y * .3, 30), .12)
    for i in range(10): z = i * 3; k = 1 - .7 * z / 30; k2 = 1 - .7 * (z + 3) / 30; m.rod((-.8 * k, -.8 * k, z), (.8 * k2, .8 * k2, z + 3), .06).rod((.8 * k, -.8 * k, z), (-.8 * k2, .8 * k2, z + 3), .06)
    m.pop(); m.mat(DARK).rod((0, 24.3, 28.3), (0, 8, 28.3), .04); m.mat('#ff2010', .2, 0, 6).ball(0, 24.8, 28.3, .25, 6)
    return m.finish(ao=0)
@model
def hatch():
    m = Model('hatch'); m.mat(GUN).box(0, 1.2, 0, 1.6, 2.4, .2, .05); m.mat(STEEL).box(0, 1.15, .1, 1.2, 2.1, .1, .04).torus(0, 1.15, .22, .25, .025, 20, 6, 'z')
    for i in range(3): a = i / 3 * pi; m.rod((cos(a) * .25, 1.15 + sin(a) * .25, .22), (-cos(a) * .25, 1.15 - sin(a) * .25, .22), .015)
    for i in range(10): m.mat('#d0a020', .5).box(-.7 + (i % 2) * 1.4, .3 + (i // 2) * .45, .11, .1, .1, .04)
    return m.finish(dist=.3)
@model
def polar():
    """Antarctic station on stilts."""
    m = Model('polar'); R = Mat('#b03a24', .5, .2)
    for i in (-1, 0, 1):
        x = i * 16; m.mat(R if i else Mat('#2a4a7a', .5, .2)).box(x, 7, 0, 13, 5, 9, .8, 2)
        for dx in (-5, 5):
            for z in (-3, 3): m.mat(GUN).rod((x + dx, -1, z), (x + dx, 5, z), .3)
        for k in range(6): m.mat(WARM).box(x - 5 + k * 2, 7.3, 4.52, 1.2, .8, .05).box(x - 5 + k * 2, 7.3, -4.52, 1.2, .8, .05)
        if i < 1: m.mat(GUN).box(x + 8, 6.5, 0, 3.5, 2.5, 2.5)
    m.mat(WHITE).ball(0, 11, 0, 2, 12); m.mat(GUN).rod((16, 9, 0), (16, 20, 0), .15); m.mat('#ff2010', .2, 0, 8).ball(16, 20, 0, .4, 6)
    m.mat(GUN).box(0, 2.3, 6, 2, .3, 6); m.mat(WARM).box(0, 6, 4.55, 1.4, 2.2, .05)
    return m.finish(ao=.5)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = []
    for k, f in REG.items():
        if only and k not in only: continue
        try: out.append(f())
        except Exception:
            import traceback; traceback.print_exc(); print('FAIL', k)
    save_pack(f'{ROOT}/models/hero.bin' if not only else '/tmp/hero_test.bin', out)
