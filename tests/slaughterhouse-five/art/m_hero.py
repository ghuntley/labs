"""Hero props modelled in Blender: the saucer, Tralfamadorians, vehicles, aircraft and trains."""
import math, random
from mathutils import Vector, noise
from kit import *


def wheel(m, x, y, z, r, w, hub='#c8c8c8', white=False, n=20):
    with m.at(x, y, z, rz=90 if x > 0 else -90):
        m.lathe([(r * .62, -w / 2), (r * .9, -w / 2), (r, -w * .3), (r, w * .3), (r * .9, w / 2), (r * .62, w / 2)], col='#1c1c1c', kind='rubber', n=n, smooth=70)
        if white: m.lathe([(r * .82, w / 2 + .003), (r * .66, w / 2 + .006)], col='#d8d4c8', kind='rubber', n=n)
        m.lathe([(r * .64, w * .4), (r * .55, w * .48), (r * .3, w * .55), (r * .15, w * .68), (0, w * .72)], col=hub, kind='chrome', n=n, smooth=60)
        m.lathe([(0, -w * .4), (r * .63, -w * .4)], col='#222222', n=n)


def spokes(m, x, y, z, r, col='#5a4030', n=12, w=0.07):
    with m.at(x, y, z, rz=90):
        m.torus(r, 0.035, col=col, kind='wood', n=24, m=6)
        m.torus(r + 0.03, 0.018, col='#2a2a2a', kind='iron', n=24, m=4)
        m.cyl(0.09, 0.22, col=col, kind='wood', n=10)
        m.cyl(0.05, 0.26, col='#2a2a2a', kind='iron', n=8)
        for i in range(n):
            a = 2 * math.pi * i / n
            m.rod((math.cos(a) * .08, 0, math.sin(a) * .08), (math.cos(a) * r, 0, math.sin(a) * r), 0.022, col, 'wood', 5)


# ------------------------------------------------------------------ Tralfamadore
@model(ground=False, ao=3.0)
def saucer(m):
    R = 15
    hull = '#9a9ca8'
    m.lathe([(0, -2.6), (3, -2.6), (3.2, -2.4), (5, -2.3), (9, -1.5), (13, -0.6), (R, -0.15), (R + .1, 0), (R, 0.15), (13, 0.7), (9, 1.7), (6, 2.4), (5.2, 2.6)],
            col=hull, kind='steel', n=64, smooth=50)
    m.lathe([(5.2, 2.6), (5, 3.2), (4.2, 4.2), (2.8, 5.0), (1.2, 5.4), (0, 5.5)], col='#3a2a55', kind='glass', n=48, smooth=70)
    m.torus(5.25, 0.18, y=2.65, col='#c8c8d0', kind='chrome', n=48)
    for r, y in ((9, 1.72), (11.5, 1.1), (7.2, 2.14)): m.torus(r, 0.06, y=y, col='#55555e', kind='iron', n=64, m=4)
    for r, y in ((6.5, -2.02), (10.5, -1.18)): m.torus(r, 0.08, y=y, col='#55555e', kind='iron', n=64, m=4)
    m.cyl(2.9, 0.1, y=-2.62, col='#b070ff', kind='glow', n=32)
    m.torus(3.05, 0.15, y=-2.62, col='#c8c8d0', kind='chrome', n=32)
    m.torus(8.2, 0.12, y=-1.68, col='#9a50ff', kind='glow', n=64, m=4)
    for i in range(32):
        a = 360 * i / 32
        with m.at(ry=a):
            m.ball(0.42, 0, 0.62, 13.3, '#c080ff', 'glow', s=(1, 0.7, 0.5), n=10)
            m.torus(0.46, 0.07, 0, 0.62, 13.3, '#d0d0d8', 'chrome', n=12, m=4, rx=75)
            m.box(0.08, 0.06, 6.5, 0, 1.62, 9.4, '#6a6a74', 'iron', rx=14)
            if i % 4 == 0: m.ball(0.3, 0, -1.0, 11.5, '#a060ff', 'glow', n=8)
    for i in range(3):
        with m.at(ry=120 * i + 20): m.ball(0.9, 0, -2.2, 5.2, '#77777f', 'steel', s=(1, .6, 1.4))


@model(ao=0.25)
def tralf(m):
    g, d = '#4f9a48', '#2f6a34'
    m.lathe([(0, 0.0), (0.1, 0.0), (0.11, 0.01), (0.095, 0.05), (0.06, 0.09), (0.025, 0.115), (0.018, 0.14)], col=d, kind='skin', n=16, smooth=70)
    m.group = 1
    pts = spline([(0, 0.12, 0), (0.01, 0.25, -0.01), (-0.012, 0.36, 0.0), (0, 0.46, 0.01)], 4)
    m.tube(pts, [0.02 - 0.006 * i / len(pts) for i in range(len(pts))], g, 'skin', 8)
    m.group = 2
    with m.at(0, 0.5, 0.01):
        m.ball(0.055, 0, 0, 0, g, 'skin', s=(1, 1.1, 0.45), n=14)
        for i, (a, L) in enumerate(((-38, .07), (-13, .085), (12, .085), (36, .068))):
            r = math.radians(a); dx, dy = math.sin(r), math.cos(r)
            m.tube([(dx * .035, dy * .035, 0), (dx * (.04 + L * .6), dy * (.04 + L * .6), .008), (dx * (.04 + L), dy * (.04 + L), .02)], [.013, .012, .008], g, 'skin', 6)
        m.tube([(0.04, -0.02, 0), (0.075, 0.0, .01), (0.09, 0.03, .02)], [.014, .012, .008], g, 'skin', 6)
        m.ball(0.026, 0, 0.003, 0.014, '#e8f0d0', 'gloss', s=(1.2, 0.9, 0.6), n=12)
        m.ball(0.016, 0, 0.003, 0.026, '#40ff70', 'glow', s=(1, 1, 0.4), n=10)
        m.ball(0.007, 0, 0.003, 0.032, '#050805', 'gloss', s=(0.6, 1.3, 0.4), n=8)
    m.mark('neck', 0, 0.13, 0); m.mark('wrist', 0, 0.46, 0.01)


@model(ao=0)
def tralf_lo(m):
    g = '#4f9a48'
    m.lathe([(0.11, 0), (0.08, 0.07), (0.02, 0.13), (0.015, 0.45)], col='#3a7a3a', kind='skin', n=6)
    m.ball(0.06, 0, 0.52, 0, g, 'skin', s=(1, 1.3, 0.4), n=6)
    m.ball(0.025, 0, 0.51, 0.02, '#60ff80', 'glow', n=5)


# ------------------------------------------------------------------ cars
def car_body(m, L, W, prof, col, cabin, glass='#1a2028', chrome='#d0d0d4', kind='carpaint'):
    """prof: [(t along length 0..1 rear->front, half width k, bottom, top)]"""
    secs = []
    for t, k, b, tp in prof:
        z = (t - .5) * L; w = W / 2 * k; h = (tp - b) / 2
        secs.append(ring(w, h, b + h, z, n=20, p=5))
    m.loft(secs, col, kind, smooth=55)
    (z0, z1, z2, z3, y0, y1, cw) = cabin
    def cab(sc, c, kd):
        S = []
        for z, y, k in ((z0, y0, 1), (lerp(z0, z1, .5), lerp(y0, y1, .62), .93), (z1, y1, .86), (z2, y1, .86), (lerp(z2, z3, .5), lerp(y1, y0, .45), .93), (z3, y0, 1)):
            w = cw * k * sc; wb = cw * sc
            S.append([(-wb, y0 - .05, z), (wb, y0 - .05, z), (w, y - .04, z), (w * .8, y, z), (-w * .8, y, z), (-w, y - .04, z)])
        m.loft(S, c, kd, smooth=50)
    cab(0.97, glass, 'glass')
    # roof and pillars
    w = cw * .86
    m.loft([ring(w * 1.0, .035, y1, z1 - .02, n=12, p=4), ring(w * 1.02, .05, y1 + .01, (z1 + z2) / 2, n=12, p=4), ring(w, .035, y1, z2 + .02, n=12, p=4)], col, kind)
    for s in (1, -1):
        m.rod((s * cw * .97, y0, z3 - .03), (s * w, y1 - .02, z2), .03, col, kind)
        m.rod((s * cw * .97, y0, z0 + .05), (s * w, y1 - .02, z1), .07, col, kind)
        m.rod((s * cw * .98, y0, (z1 + z2) / 2), (s * w, y1 - .02, (z1 + z2) / 2), .035, col, kind)
        m.rod((s * cw, y0 + .01, z0), (s * cw, y0 + .01, z3), .015, chrome, 'chrome', 4)


@model
def cadillac(m):
    L, W, col = 5.6, 2.0, '#7a1c22'
    car_body(m, L, W, [(0, .9, .42, .86), (.02, .96, .36, .92), (.1, 1, .33, .95), (.5, 1, .32, .95), (.9, 1, .33, .93), (.98, .97, .36, .9), (1, .92, .42, .84)], col,
             (-1.55, -0.95, 0.35, 0.95, 0.93, 1.38, 0.86))
    for s in (1, -1):
        m.extrude([(-2.8, .9), (-1.6, .93), (-2.75, 1.08)], .08, s * .93, 0, 0, col, 'carpaint', axis='x', b=.02)
        m.box(.07, .3, .05, s * .93, .75, -2.8, '#ff2010', 'glow')
        m.box(.012, .025, 5.0, s * 1.005, .62, 0, '#d0d0d4', 'chrome')
        for dz in (0, .22): m.cyl(.09, .06, s * (.62 + dz), .72, 2.79, '#fff4d8', 'glow', n=12, rx=90)
        for z in (1.65, -1.6): wheel(m, s * .9, .36, z, .36, .24, white=True); m.cyl(.42, .02, s * 1.0, .4, z, '#0a0a0a', 'matte', rz=90, n=16)
        m.box(.04, .08, .12, s * 1.02, 1.0, .8, '#d0d0d4', 'chrome')
    m.box(1.0, .2, .06, 0, .7, 2.79, '#b8b8c0', 'chrome', b=.02)
    for i in range(9): m.box(.02, .18, .07, -.44 + i * .11, .7, 2.8, '#333333', 'iron')
    for z in (2.8, -2.8): m.box(2.02, .16, .22, 0, .45, z, '#d0d0d4', 'chrome', b=.05, seg=2)
    m.box(.32, .16, .02, 0, .62, -2.82, '#d8b040', 'paint')
    for i, c in enumerate(('#e8e8e0', '#3050a0', '#c03020')): m.box(.3, .08, .02, -.7 + i * .7 if i != 1 else .0, .45, -2.915, c, 'paint')
    m.mark('seat', .4, .55, -.1)


@model
def sedan(m):
    L, W, col = 4.6, 1.8, '#b8b8b8'
    car_body(m, L, W, [(0, .85, .4, .8), (.04, .95, .34, .9), (.3, 1, .32, .95), (.7, 1, .32, .95), (.96, .95, .35, .88), (1, .85, .42, .78)], col,
             (-1.4, -.9, .3, .8, .93, 1.42, .8))
    for s in (1, -1):
        m.cyl(.1, .06, s * .62, .7, 2.29, '#e8e4d0', 'glass', n=10, rx=90)
        m.box(.25, .1, .05, s * .6, .72, -2.3, '#a01810', 'gloss')
        for z in (1.4, -1.35): wheel(m, s * .81, .33, z, .33, .22, n=14); m.cyl(.38, .02, s * .9, .37, z, '#0a0a0a', 'matte', rz=90, n=12)
        m.box(.012, .02, 4.0, s * .905, .7, 0, '#d0d0d4', 'chrome')
    m.box(.9, .16, .05, 0, .68, 2.3, '#909098', 'chrome')
    for z in (2.3, -2.3): m.box(1.75, .13, .18, 0, .42, z, '#c8c8cc', 'chrome', b=.04)


@model
def oldcar(m):  # 1930s tourer
    col = '#2c3a30'
    m.loft([ring(w, h, y, z, n=16, p=3.5) for z, w, h, y in ((-2.0, .5, .3, .85), (-1.8, .7, .55, 1.1), (-1.3, .75, .7, 1.2), (.3, .72, .68, 1.2), (.6, .6, .4, .95), (1.7, .42, .33, .92), (1.9, .36, .3, .9))], col, 'carpaint')
    for s in (1, -1):
        m.box(.03, .35, .6, s * .735, 1.5, -.1, '#1a2028', 'glass'); m.box(.03, .35, .55, s * .74, 1.5, -.85, '#1a2028', 'glass')
        for z in (1.35, -1.3):
            wheel(m, s * .78, .4, z, .4, .16, hub='#8a8070', n=16)
            pts = [(s * .78, .4 + math.sin(a) * .5, z + math.cos(a) * .5) for a in [math.radians(d) for d in range(10, 175, 20)]]
            m.tube(pts, [(.16, .05)] * len(pts), '#151515', 'carpaint', 8)
        m.box(.3, .04, 1.7, s * .8, .42, 0, '#151515', 'paint')
        m.ball(.13, s * .55, 1.05, 1.75, '#e0e0e0', 'chrome')
    m.box(1.0, .35, .05, 0, 1.5, .52, '#1a2028', 'glass', rx=-20)
    m.box(.6, .55, .06, 0, .92, 1.92, '#c0c0c0', 'chrome', b=.03)
    m.box(1.6, .08, .08, 0, .5, 2.15, '#c0c0c0', 'chrome')
    m.cyl(.38, .18, 0, .95, -2.1, '#1c1c1c', 'rubber', rx=90, n=16)


def army_wheel(m, x, z, r=.5, w=.3): wheel(m, x, r, z, r, w, hub='#4a4a3a', n=14)


@model
def truck(m):  # 1940s cargo truck
    c, cv = '#55543c', '#6e6a52'
    m.box(1.0, .25, 6.0, 0, .8, 0, '#2a2a24', 'iron')
    m.box(2.2, .15, 3.8, 0, 1.25, -1.2, c, 'paint', b=.02)
    for s in (1, -1):
        m.box(.06, .5, 3.8, s * 1.08, 1.55, -1.2, c, 'wood')
        m.box(.5, .08, 1.3, s * .9, 1.12, 2.2, c, 'paint', b=.03)
        army_wheel(m, s * .95, 2.2); army_wheel(m, s * .95, -.9); army_wheel(m, s * .95, -2.1)
        m.cyl(.11, .1, s * .75, 1.3, 2.8, '#d8d8c8', 'glass', rx=90)
    m.box(2.2, .5, .06, 0, 1.55, -3.08, c, 'wood')
    arch = [(math.cos(a) * 1.1, 1.8 + 0.7 + math.sin(a) * .45) for a in [math.pi * i / 8 for i in range(9)]]
    secs = [[(1.12, 1.75, z)] + [(x, y + random.uniform(-.03, .03), z) for x, y in arch] + [(-1.12, 1.75, z)] for z in [-3.1 + i * .475 for i in range(9)]]
    m.loft(secs, cv, 'cloth', cap=False, closed=False)
    m.extrude([(1.1, 1.75)] + arch + [(-1.1, 1.75)], .04, 0, 0, .7, cv, 'cloth')
    m.extrude([(1.08, 1.3)] + arch + [(-1.08, 1.3)], .04, 0, 0, -2.6, '#151410', 'matte')
    m.box(1.9, 1.3, 1.3, 0, 1.75, 1.4, c, 'paint', b=.1, seg=2)
    m.box(1.6, .45, .05, 0, 2.05, 2.06, '#1a2028', 'glass')
    for s in (1, -1): m.box(.05, .4, .6, s * .95, 2.05, 1.5, '#1a2028', 'glass')
    m.box(1.2, .75, 1.2, 0, 1.35, 2.6, c, 'paint', b=.12, seg=2)
    m.box(1.0, .6, .05, 0, 1.3, 3.21, '#222222', 'iron')
    m.box(2.2, .2, .15, 0, .8, 3.3, c, 'iron')


@model
def tank(m):  # generic heavy tank silhouette for the roadside
    c = '#6a6450'
    m.box(2.2, .9, 5.6, 0, 1.0, 0, c, 'paint', b=.05)
    m.box(3.3, .7, 5.4, 0, 1.65, 0, c, 'paint', b=.06)
    for s in (1, -1):
        m.extrude(rrect(5.8, 1.15, .5, 4, 0, .6), .7, s * 1.4, 0, 0, '#2a2826', 'iron', axis='x')
        for i in range(8): m.cyl(.4, .08, s * 1.77, .45, -2.2 + i * .63, '#4a4638', 'iron', rz=90, n=14)
        for i in range(8): m.cyl(.12, .12, s * 1.8, .45, -2.2 + i * .63, '#2a2826', 'iron', rz=90, n=8)
    m.extrude([(math.cos(a) * 1.25, math.sin(a) * 1.5 - .2) for a in [math.pi * (1 + i / 10) for i in range(11)]] + [(1.1, 1.2), (-1.1, 1.2)], .85, 0, 2.42, 0, c, 'paint', axis='y', b=.06)
    m.box(1.5, .6, .3, 0, 2.42, 1.3, c, 'paint', b=.08)
    m.cyl(.11, 4.2, 0, 2.45, 3.4, c, 'iron', rx=90, r2=.08)
    m.cyl(.16, .4, 0, 2.45, 5.5, c, 'iron', rx=90)
    m.cyl(.38, .35, .5, 3.0, -.6, c, 'paint', n=14)
    m.box(1.4, .5, .5, 0, 2.4, -1.9, '#5a5444', 'iron')


@model
def wagon(m):  # green coffin-shaped wagon
    g, w = '#3f5a3c', '#4a3a2a'
    outline = [(-.55, -1.6), (.55, -1.6), (.85, .6), (.6, 1.6), (-.6, 1.6), (-.85, .6)]
    m.extrude(outline, .1, 0, .95, 0, w, 'plank', axis='y')
    for i in range(6):
        (x0, z0), (x1, z1) = outline[i], outline[(i + 1) % 6]
        L = math.hypot(x1 - x0, z1 - z0); a = math.degrees(math.atan2(x1 - x0, z1 - z0))
        with m.at((x0 + x1) / 2, 1.25, (z0 + z1) / 2, ry=a):
            for k in range(3): m.box(.06, .19, L, 0, -.18 + k * .2, 0, mix(g, '#2c3a2a', random.random() * .5), 'plank', b=.01)
            for e in (-.45, .45): m.box(.09, .66, .08, 0, .02, e * L, '#2c3a2a', 'wood')
    m.box(1.2, .06, .35, 0, 1.75, 1.25, w, 'wood'); m.box(1.2, .3, .05, 0, 1.95, 1.08, g, 'plank')
    for s in (1, -1):
        spokes(m, s * .95, .62, -1.0, .6); spokes(m, s * .9, .5, 1.1, .48)
        m.box(.08, .5, .08, s * .5, 1.5, 1.25, w, 'wood')
    for z, y in ((-1.0, .62), (1.1, .5)): m.rod((-.95, y, z), (.95, y, z), .05, '#2a2a2a', 'iron'); m.box(.8, .9 - y, .2, 0, (y + .9) / 2, z, w, 'wood')
    m.rod((0, .6, 1.2), (0, .9, 4.6), .05, w, 'wood', r2=.035)
    m.rod((-.9, .7, 1.9), (.9, .7, 1.9), .04, w, 'wood')
    m.mark('seat', 0, 1.0, -.6)


@model
def cart(m):
    w = '#6a5238'
    m.box(1.1, .06, 1.5, 0, .7, 0, w, 'plank')
    for s in (1, -1):
        m.box(.05, .4, 1.5, s * .55, .92, 0, w, 'plank'); m.box(1.1, .4, .05, 0, .92, s * .75, w, 'plank')
        spokes(m, s * .68, .5, 0, .48, w, 10)
        m.rod((s * .45, .7, .6), (s * .35, .95, 2.0), .03, w, 'wood')
    m.rod((-.7, .5, 0), (.7, .5, 0), .03, '#2a2a2a', 'iron')


@model
def wheelbarrow(m):
    m.box(.6, .3, .8, 0, .55, 0, '#5a6a5a', 'iron', taper=(1.3, 1.3))
    m.cyl(.2, .08, 0, .2, .5, '#222222', 'rubber', rz=90)
    for s in (1, -1):
        m.rod((s * .08, .2, .5), (s * .3, .6, -1.0), .025, '#6a5238', 'wood'); m.rod((s * .25, 0, -.3), (s * .25, .45, -.3), .02, '#333333', 'iron')


@model
def pram(m):
    m.ball(.4, 0, .75, 0, '#2a2c34', 'leather', s=(.7, .6, 1.1))
    m.lathe([(.3, 0), (.28, .15), (.15, .27), (0, .3)], 0, .85, -.2, '#3a3c44', 'cloth', rx=-60, arc=180, s=(1, 1, 1))
    for s in (1, -1):
        for z in (.3, -.3): m.torus(.17, .015, s * .28, .18, z, '#222222', 'iron', rz=90, n=14, m=4)
        m.rod((s * .25, .3, .3), (s * .25, 1.05, -.65), .012, '#aaaaaa', 'chrome')
    m.rod((-.25, 1.05, -.65), (.25, 1.05, -.65), .015, '#222222')
    m.cyl(.12, .15, 0, 1.0, .1, '#888888', 'steel')


@model
def bicycle(m):
    for z in (.55, -.55):
        m.torus(.33, .02, 0, .35, z, '#1c1c1c', 'rubber', rz=90, n=20, m=4)
        for i in range(6):
            a = i * math.pi / 3; m.rod((0, .35, z), (0, .35 + math.sin(a) * .32, z + math.cos(a) * .32), .004, '#aaaaaa', 'steel', 3)
    c = '#8a2020'
    for a, b in (((0, .35, -.55), (0, .35, 0)), ((0, .35, 0), (0, .85, -.15)), ((0, .35, -.55), (0, .8, -.15)), ((0, .8, -.15), (0, .82, .4)), ((0, .35, 0), (0, .78, .4)), ((0, .35, .55), (0, 1.0, .38))):
        m.rod(a, b, .018, c, 'carpaint')
    m.rod((-.28, 1.0, .36), (.28, 1.0, .36), .015, '#aaaaaa', 'chrome'); m.box(.14, .05, .24, 0, .9, -.17, '#2a1a10', 'leather', b=.02)


@model
def motorcycle(m):
    for z in (.7, -.7): m.torus(.28, .06, 0, .34, z, '#1c1c1c', 'rubber', rz=90, n=16)
    m.box(.3, .35, .5, 0, .5, 0, '#555555', 'steel', b=.05); m.ball(.2, 0, .85, .2, '#4a5038', 'paint', s=(.8, .7, 1.5))
    m.box(.25, .08, .5, 0, .82, -.3, '#2a1a10', 'leather', b=.03)
    m.rod((0, .34, .7), (0, 1.0, .45), .03, '#333333', 'iron'); m.rod((-.35, 1.02, .42), (.35, 1.02, .42), .02, '#333333', 'iron')
    m.rod((0, .34, -.7), (0, .7, -.2), .03, '#333333', 'iron'); m.ball(.1, 0, .95, .58, '#ddddcc', 'glass')


@model
def toboggan(m):
    w = '#a07a50'
    m.box(.5, .03, 1.8, 0, .03, 0, w, 'wood')
    pts = [(0, .03 + .2 - math.cos(a) * .2, .9 + math.sin(a) * .2) for a in [i * .5 for i in range(9)]]
    m.grid(1, 8, lambda u, v: ((u - .5) * .5, .03 + .2 - math.cos(v * 4) * .2, .9 + math.sin(v * 4) * .2), w, 'wood', two=True)
    m.box(.42, .08, 1.5, 0, .08, -.1, '#8a2a20', 'cloth', b=.03)
    for s in (1, -1): m.rod((s * .25, .15, -.9), (s * .25, .15, .9), .012, '#c8b890', 'cloth')


@model
def tram(m):
    cr, rd = '#d8ccaa', '#7a2a22'
    m.box(2.2, 1.2, 10, 0, 1.2, 0, cr, 'paint', b=.25, seg=3)
    m.box(2.22, .25, 9.6, 0, .85, 0, rd, 'paint')
    m.box(2.0, 1.0, 9.4, 0, 2.3, 0, '#20262c', 'glass', b=.2, seg=2)
    for i in range(9):
        for s in (1, -1): m.box(.1, 1.05, .14, s * 1.03, 2.3, -4 + i, cr, 'paint')
    m.loft([ring(1.12, .3, 2.85, z, n=16, p=3) for z in (-4.9, -4.5, 4.5, 4.9)], '#8a8478', 'paint')
    m.box(1.6, .5, 6, 0, .4, 0, '#222222', 'iron')
    for z in (-2.5, 2.5):
        for s in (1, -1): m.cyl(.35, .1, s * .75, .35, z, '#333333', 'iron', rz=90)
    m.rod((0, 3.1, -1), (0, 4.2, 0), .03, '#222222', 'iron'); m.rod((0, 4.2, 0), (0, 5.3, -.6), .03, '#222222', 'iron'); m.rod((-.8, 5.3, -.6), (.8, 5.3, -.6), .03, '#222222', 'iron')
    for z in (5, -5): m.cyl(.15, .1, 0, 1.3, z, '#fff0c0', 'glow', rx=90); m.box(1.0, .25, .1, 0, 2.95, z * .98, '#e8d8a0', 'glow')


# ------------------------------------------------------------------ trains
@model
def boxcar(m):
    c = '#5e3428'
    L, W = 8.0, 2.8
    m.box(W - .1, 2.6, L - .1, 0, 2.6, 0, '#3a2018', 'plank')
    for s in (1, -1):
        for i in range(13):
            m.box(.05, .19, L, s * W / 2, 1.4 + i * .2, 0, mix(c, '#3e2a22', random.random() * .6), 'plank')
        for z in (-4, -2.6, -1.1, 1.1, 2.6, 4): m.box(.1, 2.7, .12, s * (W / 2 + .03), 2.6, z, '#3a2a24', 'iron')
        m.rod((s * (W / 2 + .05), 1.4, -3.9), (s * (W / 2 + .05), 3.8, -2.7), .04, '#3a2a24', 'iron', 4)
        m.rod((s * (W / 2 + .05), 1.4, 3.9), (s * (W / 2 + .05), 3.8, 2.7), .04, '#3a2a24', 'iron', 4)
        m.box(.1, 2.4, 2.1, s * (W / 2 + .1), 2.5, 0, '#553026', 'plank', b=.02)
        m.box(.08, .08, 4.4, s * (W / 2 + .12), 3.78, 1.0, '#2a2a2a', 'iron')
        m.box(.14, .06, .5, s * (W / 2 + .16), 2.3, -1.0, '#222222', 'iron')
        for z in (-3.3, 3.3):
            m.box(.06, .3, .8, s * (W / 2 + .02), 3.5, z, '#0c0c0c', 'matte')
            for k in range(3): m.box(.08, .03, .8, s * (W / 2 + .03), 3.4 + k * .1, z, '#2a2a2a', 'iron')
        m.box(.3, .04, .6, s * (W / 2 + .1), .9, 0, '#2a2a2a', 'iron')
        for z in (-2.4, 2.4):
            m.cyl(.5, .12, s * .75, .5, z, '#2a2826', 'iron', rz=90, n=16); m.box(.15, .3, 1.4, s * 1.0, .75, z, '#222222', 'iron')
        m.box(W, 2.6, .06, 0, 2.6, s * L / 2, c, 'plank')
        for x in (.85, -.85): m.cyl(.08, .5, x, 1.05, s * 4.3, '#222222', 'iron', rx=90); m.cyl(.2, .05, x, 1.05, s * 4.55, '#222222', 'iron', rx=90)
    m.box(2.4, .3, 8.2, 0, 1.12, 0, '#222222', 'iron')
    m.loft([[(math.cos(a) * 1.55, 3.9 + math.sin(a) * .35, z) for a in [math.pi * i / 10 for i in range(11)]] for z in (-4.1, 4.1)], '#4a4846', 'iron')
    m.mark('chalk', W / 2 + .16, 2.6, 1.9)


@model
def loco(m):
    k, r = '#1e1e20', '#7a1e18'
    m.cyl(.95, 8, 0, 2.6, 1.5, k, 'iron', rx=90, n=24)
    m.cyl(.98, 1.6, 0, 2.6, 5.2, '#2a2a2c', 'iron', rx=90, n=24)
    m.cyl(.8, .1, 0, 2.6, 6.02, '#2a2a2c', 'iron', rx=90, n=20)
    m.cyl(.35, 1.0, 0, 3.9, 5.2, k, 'iron', n=14, r2=.4)
    for z in (3, .8): m.lathe([(.45, 0), (.42, .4), (.25, .6), (0, .65)], 0, 3.4, z, k, 'iron')
    for z in (4, 2, 0, -1.8): m.torus(.96, .03, 0, 2.6, z, '#8a7a50', 'brass', rx=90, n=24, m=4)
    m.box(3.0, 2.6, 2.6, 0, 2.9, -3.8, k, 'iron', b=.05)
    m.box(3.2, .15, 3.0, 0, 4.25, -3.8, k, 'iron', b=.05)
    for s in (1, -1):
        m.box(.05, .7, 1.0, s * 1.5, 3.5, -3.6, '#ffb060', 'glow')
        m.box(.5, .06, 8.5, s * 1.2, 1.9, 1.6, k, 'iron')
        m.box(.05, 1.8, 1.4, s * 1.35, 2.8, 5.3, k, 'iron')
        for i in range(5):
            z = -1.8 + i * 1.5
            m.cyl(.7, .14, s * .78, .7, z, r, 'paint', rz=90, n=20); m.torus(.7, .05, s * .8, .7, z, '#555555', 'steel', rz=90, n=20, m=4)
        m.box(.06, .12, 6.2, s * .92, .5, 1.2, '#888888', 'steel')
        m.cyl(.4, 1.0, s * 1.1, 1.0, 5.0, k, 'iron', rx=90)
        m.cyl(.42, .12, s * .78, .42, 5.6, r, 'paint', rz=90)
        m.cyl(.15, .2, s * .9, 1.6, 6.4, '#fff0c0', 'glow', rx=90)
    m.box(1.3, .8, 11, 0, 1.3, .6, '#3a1a16', 'iron')
    m.box(3.0, .4, .2, 0, 1.2, 6.4, r, 'paint')
    m.box(2.9, 2.4, 6, 0, 2.4, -8.6, k, 'iron', b=.05)  # tender
    m.rock(1.5, 0, 3.6, -8.0, '#151515', 'stone', s=(.9, .3, 1.5))
    for z in (-10.8, -9.4, -7.8, -6.4):
        for s in (1, -1): m.cyl(.5, .12, s * .78, .5, z, r, 'paint', rz=90, n=14)
    m.mark('stack', 0, 4.5, 5.2)


@model
def coach(m):
    c = '#2e4a3a'
    m.box(2.9, 2.8, 18, 0, 2.6, 0, c, 'paint', b=.1)
    m.loft([[(math.cos(a) * 1.5, 3.95 + math.sin(a) * .5, z) for a in [math.pi * i / 10 for i in range(11)]] for z in (-9, 9)], '#3a3a3a', 'iron')
    for s in (1, -1):
        for i in range(10): m.box(.05, .8, 1.1, s * 1.45, 3.0, -7 + i * 1.55, '#e8c890', 'lit'); m.box(.07, .05, 1.1, s * 1.45, 3.15, -7 + i * 1.55, c, 'paint')
        m.box(.06, 2.0, .8, s * 1.45, 2.4, 8.3, '#243a2e', 'paint'); m.box(.06, 2.0, .8, s * 1.45, 2.4, -8.3, '#243a2e', 'paint')
        m.box(.04, .08, 18, s * 1.46, 2.4, 0, '#c8a850', 'brass')
        for z in (-7, -5, 5, 7): m.cyl(.45, .12, s * .75, .45, z, '#222222', 'iron', rz=90)
    m.box(2.4, .4, 17, 0, 1.0, 0, '#222222', 'iron')


@model
def flatcar(m):
    m.box(2.6, .25, 8, 0, 1.1, 0, '#5a4a3a', 'plank')
    for z in (-2.8, -1.8, 1.8, 2.8):
        for s in (1, -1): m.cyl(.45, .12, s * .75, .45, z, '#222222', 'iron', rz=90)
    for i in range(8): m.box(2.0, .04, .04, 0, 1.4 + i * .25, -.5, '#777777', 'steel')
    for i in range(7): m.box(.04, 2.0, .04, -.9 + i * .3, 2.3, -.5, '#777777', 'steel')
    m.ball(.28, 0, 2.9, -.2, '#888888', 'steel', n=16)
    m.cyl(.05, 1.8, .9, 2.9, -.2, '#888888', 'steel', rz=90)
    m.rod((1.6, 2.9, -.2), (1.6, 1.2, .3), .03, '#555555', 'steel'); m.rod((1.6, 2.9, -.2), (1.6, 1.2, -.7), .03, '#555555', 'steel')


# ------------------------------------------------------------------ aircraft
def wing(m, span, root, tip, y, z, col, kind='steel', sweep=0, dih=0, th=.12, x0=0):
    for s in (1, -1):
        S = []
        for i in range(6):
            t = i / 5; c = lerp(root, tip, t); x = s * (x0 + span * t); zz = z - sweep * t; yy = y + dih * t
            if i == 5: c *= .7
            S.append([(x, yy + math.sin(a) * c * th * .5 * (1 + .4 * math.cos(a)), zz + math.cos(a) * c * .5) for a in [2 * math.pi * k / 10 for k in range(10)]])
        m.loft(S, col, kind)


def fuselage(m, prof, col, kind='steel', n=16, **kw):
    m.loft([ring(w, h, y, z, n=n) for z, w, h, y in prof], col, kind, **kw)


@model(ground=False, ao=2)
def bomber(m):
    c = '#6a6c58'
    fuselage(m, [(-11, .3, .5, .6), (-8, .7, .9, .4), (-3, 1.2, 1.4, .1), (3, 1.3, 1.5, 0), (7, 1.1, 1.2, -.1), (9.5, .7, .8, -.3), (10.5, .2, .2, -.3)], c)
    m.ball(.8, 0, -.3, 9.6, '#202830', 'glass', s=(1, 1, 1.4))
    m.ball(.9, 0, 1.1, 5.5, '#202830', 'glass', s=(.9, .6, 1.6))
    m.ball(.6, 0, 1.5, 3.5, '#303840', 'glass'); m.ball(.6, 0, -1.5, -1, '#404040', 'steel')
    wing(m, 15, 5.5, 2.2, -.4, 2.5, c, 'paint', sweep=1.0, dih=1.0)
    wing(m, 6.5, 3, 1.4, .6, -9.3, c, 'paint', sweep=.6)
    m.extrude([(-11, .8), (-5, 1.2), (-9.5, 5.2), (-11, 5.0)], .25, 0, 0, 0, c, 'paint', axis='x', b=.08)
    for s in (1, -1):
        for x in (3.6, 7.2):
            with m.at(s * x, -.3 + x * .06, 4.2 - x * .06):
                fuselage(m, [(-3.5, .1, .1, 0), (-1, .6, .7, 0), (1.5, .7, .7, 0), (1.9, .6, .6, 0)], c, 'paint', 12)
                m.cyl(.55, .05, 0, 0, 1.92, '#151515', 'iron', rx=90)
                m.cyl(1.7, .02, 0, 0, 2.1, '#3a3a3a', 'glass', rx=90, n=16)
        m.cyl(1.0, .03, s * 11, .75, 1.8, '#2a3a6a', 'paint', n=14)


@model(ground=False, ao=1)
def fighter(m):
    c = '#8a8e94'
    fuselage(m, [(-5, .15, .3, .3), (-2, .5, .7, .1), (1, .6, .8, 0), (3.5, .5, .6, 0), (4.6, .1, .1, 0)], c)
    m.ball(.45, 0, .75, .3, '#202830', 'glass', s=(.9, .8, 2))
    wing(m, 5.6, 2.4, 1.1, -.4, .8, c, sweep=.3, dih=.5); wing(m, 2, 1.2, .6, .3, -4.3, c)
    m.extrude([(-5, .4), (-3.4, .5), (-4.5, 2.0), (-5, 2.0)], .12, 0, 0, 0, c, 'steel', axis='x')
    m.box(.6, .4, 1.6, 0, -.8, -.6, c, 'steel', b=.15)
    m.cyl(1.6, .02, 0, 0, 4.5, '#3a3a3a', 'glass', rx=90, n=16)


@model(ao=2)
def airliner(m):  # twin-prop charter plane
    c = '#c4c6c8'
    with m.at(0, 2.6, 0):
        fuselage(m, [(-11, .2, .3, .9), (-7, .8, .9, .5), (-2, 1.3, 1.4, .1), (6, 1.3, 1.4, 0), (8.5, 1.0, 1.0, -.3), (10, .4, .4, -.5), (10.3, .1, .1, -.5)], c, n=20)
        m.ball(1.0, 0, .55, 7.6, '#1a2028', 'glass', s=(1, .6, 1.2))
        for s in (1, -1):
            for i in range(10): m.box(.05, .35, .3, s * 1.29, .35, -3 + i * .9, '#1a2028', 'glass')
            m.box(.04, .15, 12, s * 1.3, -.15, 1.5, '#2a4a8a', 'paint')
            with m.at(s * 3.2, -.7, 3.5):
                fuselage(m, [(-3, .2, .2, 0), (0, .8, .8, 0), (1.6, .75, .75, 0)], c, n=14)
                m.cyl(.65, .05, 0, 0, 1.62, '#151515', 'iron', rx=90)
                for k in range(3):
                    with m.at(0, 0, 1.8, rz=k * 120): m.box(.2, 1.7, .04, 0, .85, 0, '#222222', 'iron')
        wing(m, 14, 4.5, 1.6, -.9, 2.5, c, sweep=1.2, dih=1.2); wing(m, 4.5, 2.4, 1.0, .8, -9.5, c, sweep=.5)
        m.extrude([(-11, 1), (-7, 1.2), (-10, 4.2), (-11.2, 4.2)], .2, 0, 0, 0, '#2a4a8a', 'paint', axis='x', b=.06)
    for s in (1, -1):
        m.rod((s * 3.2, .5, 3.5), (s * 3.2, 1.8, 3.5), .08, '#555555', 'steel'); wheel(m, s * 3.2, .55, 3.5, .55, .35, n=14)
    wheel(m, .01, .25, -9, .25, .15, n=10)


@model(ao=2)
def wreck(m):
    c = '#b0b2b4'
    with m.at(0, 1.0, 0, rz=18, rx=6):
        fuselage(m, [(-3, 1.3, 1.4, .1), (4, 1.3, 1.4, 0), (6.5, 1.0, 1.0, -.3), (7.6, .5, .4, -.6)], c, n=18,
                 colfn=lambda v, n: mix(c, '#2a2624', max(0, min(1, noise.noise(Vector(v) * .5) + .3 + (-v[2]) * .15))))
        m.cyl(1.2, .05, 0, .1, -3.0, '#111111', 'matte', rx=90, n=16)
        m.ball(1.0, 0, .55, 5.6, '#1a2028', 'glass', s=(1, .6, 1.2))
        for i in range(6): m.box(.05, .35, .3, 1.29, .35, -2 + i * .9, '#111111', 'glass')
    with m.at(-7, .8, -6, ry=50, rx=-10, rz=-25):
        fuselage(m, [(-5, .2, .3, .9), (-1, .8, .9, .5), (2, 1.2, 1.3, .2)], c, n=14)
        m.extrude([(-5, 1), (-1.5, 1.2), (-4, 4), (-5.2, 4)], .2, 0, 0, 0, '#2a4a8a', 'paint', axis='x')
        wing(m, 4, 2.2, 1.0, .8, -3.8, c)
    with m.at(7, .3, 1, ry=-30, rz=8): wing(m, 6, 3.5, 1.6, 0, 0, '#9a9c9e', sweep=.6)
    for i in range(14):
        m.box(random.uniform(.3, 1.4), .05, random.uniform(.3, 1.2), random.uniform(-8, 8), .08, random.uniform(-8, 8), random.choice([c, '#555555', '#2a4a8a']), 'steel',
              rx=random.uniform(-20, 20), ry=random.uniform(0, 180), rz=random.uniform(-20, 20))


@model(ground=False, ao=0)
def bomb(m):
    m.lathe([(0, -.8), (.12, -.7), (.22, -.4), (.24, .3), (.12, .7), (.08, .9), (0, .9)], col='#4a4e40', kind='iron', n=10)
    for a in (0, 90): m.box(.5, .35, .02, 0, .85, 0, '#4a4e40', 'iron', ry=a)


# ------------------------------------------------------------------ boats
@model(ground=False)
def dragger(m):
    def hull(col, y0, y1):
        S = []
        for i in range(11):
            t = i / 10; z = lerp(-7, 8, t); w = 2.4 * (math.sin(min(1, t * 1.3 + .35) * math.pi * .5) if t < .5 else math.cos((t - .5) * math.pi) ** .8) + .05
            sh = y1 + max(0, t - .6) * 2.5
            S.append([(-w, sh, z), (-w * .9, y0 + .4, z), (0, y0 - .3, z), (w * .9, y0 + .4, z), (w, sh, z)])
        m.loft(S, col, 'paint')
    hull('#2e5a3a', -.8, 1.4)
    m.box(4.2, .1, 11, 0, 1.42, -.5, '#6a5a48', 'plank')
    m.box(2.6, 2.2, 3, 0, 2.5, 2.5, '#c86a2a', 'paint', b=.08); m.box(2.65, .7, 2.4, 0, 3.0, 2.6, '#ffcf80', 'glow'); m.box(3, .15, 3.4, 0, 3.65, 2.5, '#d8d0c0', 'paint')
    m.rod((0, 1.4, -1), (0, 9, -1), .12, '#5a4a3a', 'wood')
    for s in (1, -1): m.rod((s * 2, 1.4, -4), (0, 6, -4), .08, '#5a4a3a', 'wood'); m.rod((0, 8.5, -1), (s * 2, 1.5, 5), .02, '#222222', 'iron', 3)
    m.ball(.15, 0, 9.1, -1, '#ffffff', 'glow'); m.ball(.15, 1.4, 3.8, 2.5, '#20ff40', 'glow'); m.ball(.15, -1.4, 3.8, 2.5, '#ff2010', 'glow')
    m.cyl(.6, 1.5, 0, 2.1, -4, '#4a4a3a', 'cloth', rz=90)


@model(ground=False)
def yacht(m):
    S = []
    for i in range(13):
        t = i / 12; z = lerp(-14, 15, t); w = 3.2 * (1 if t < .55 else math.cos((t - .55) / .45 * math.pi / 2) ** .9) * (.9 + .1 * min(1, t * 4)) + .05
        S.append([(-w, 2.6 + t, z), (-w * .95, .5, z), (0, -.8, z), (w * .95, .5, z), (w, 2.6 + t, z)])
    m.loft(S, '#e8e6e0', 'gloss')
    m.box(5.4, .1, 20, 0, 3.0, -2, '#8a6a48', 'wood')
    m.box(4.6, 2.4, 13, 0, 4.3, 1, '#ecebe6', 'gloss', b=.3, seg=2); m.box(3.6, 2.0, 6, 0, 6.5, 2, '#ecebe6', 'gloss', b=.3, seg=2)
    for s in (1, -1):
        for i in range(8): m.box(.06, .8, 1.0, s * 2.31, 4.6, -4 + i * 1.4, '#ffd890', 'glow')
        for i in range(12): m.cyl(.2, .1, s * 3.18, 1.8, -10 + i * 1.6, '#ffd890', 'glow', rz=90, n=8)
        m.box(.06, .7, 4.5, s * 1.81, 6.8, 2, '#ffd890', 'glow')
        m.rod((s * 2.8, 4.1, -13.5), (s * 2.8, 4.1, -5), .04, '#cccccc', 'chrome')
        for i in range(6): m.rod((s * 2.8, 3, -13.5 + i * 1.7), (s * 2.8, 4.1, -13.5 + i * 1.7), .03, '#cccccc', 'chrome')
    m.rod((-2.8, 4.1, -13.5), (2.8, 4.1, -13.5), .04, '#cccccc', 'chrome')
    m.cyl(.9, 2.5, 0, 8.5, -.5, '#d8b060', 'paint', rx=-10); m.rod((0, 7, 4), (0, 13, 4), .1, '#dddddd')
    for i in range(20):
        t = i / 19; z = lerp(-13.5, 13, t); y = 13 - 9 * abs(z - 4) / (17.5 if z < 4 else 9)
        m.ball(.12, 0, y - math.sin(t * 30) * .1, z, '#ffe0a0', 'glow', n=6)
    m.mark('rail', 0, 3.05, -12.5)


@model(ground=False, ao=3)
def freighter(m):
    S = []
    for i in range(13):
        t = i / 12; z = lerp(-50, 55, t); w = 8 * min(1, .5 + t * 3) * (1 if t < .7 else math.cos((t - .7) / .3 * math.pi / 2)) + .1
        S.append([(-w, 8 + max(0, t - .7) * 8, z), (-w * .95, 0, z), (0, -4, z), (w * .95, 0, z), (w, 8 + max(0, t - .7) * 8, z)])
    m.loft(S, '#5a6068', 'paint')
    m.box(12, 8, 16, 0, 12, 0, '#8a8e90', 'paint'); m.box(14, 3, 5, 0, 17.5, 5, '#9a9ea0', 'paint')
    m.cyl(2.5, 8, 0, 20, -3, '#333333', 'iron')
    for z in (-30, 25, 38):
        m.rod((0, 8, z), (0, 28, z), .4, '#444444', 'iron'); m.rod((0, 10, z), (0, 20, z + 10), .25, '#444444', 'iron')
        m.box(8, 1.5, 8, 0, 8.7, z - 7, '#4a4e52', 'iron')
