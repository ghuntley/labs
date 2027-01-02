"""Hero hardware for the Ares 3 mission, modelled with the Blender kit."""
import math
import numpy as np
from kit import Model, T, R, S, aim, rrect, superellipse, TAU
from mathutils import Vector


def sec(w, h, y, z, r=0.3, k=4, x=0):
    return [(a + x, b + y, z) for a, b in rrect(w, h, r, k)]


def wheel(m, r=0.62, w=0.5):
    with m.at(rz=-90):
        # carcass
        prof = [(r * .55, -w / 2), (r * .8, -w / 2 - .03), (r * .93, -w / 2 + .02), (r * .97, -w / 2 + .1), (r * .97, w / 2 - .1), (r * .93, w / 2 - .02), (r * .8, w / 2 + .03), (r * .55, w / 2)]
        m.lathe(prof, mat='tyre', n=32, smooth=60, cap=False)
        with m.detail(0.4):
            for i in range(22):
                with m.at(ry=i * 360 / 22):
                    for s in (-1, 1): m.box((0.07, w * 0.44, 0.09), (r * .975, s * w * 0.24, 0), 'tyre', bev=0, rot=(0, 0, s * 18))
        m.lathe([(r * .56, -w * .4), (r * .5, -w * .3), (r * .5, w * .3), (r * .56, w * .42), (r * .5, w * .44), (r * .3, w * .3), (r * .22, w * .36), (0, w * .38)], mat='gun', n=24, cap=False)
        m.cyl(r * .5, 0.05, (0, -w * .3, 0), 'dark', 20)
        m.cyl(r * .16, 0.1, (0, w * .4, 0), 'orange', 12, bev=0.02)
        with m.detail(0.4):
            m.ring(8, lambda i: m.box((r * .3, 0.05, 0.05), (r * .36, w * .36, 0), 'steel', 0.01, rot=(0, 0, 14)))
            m.ring(6, lambda i: m.cyl(0.02, 0.04, (r * .24, w * .36, 0), 'steel', 6))


def rover_hull(m, cut=False):
    """Pressure hull, 2.3 m wide, from z=-2.6 to z=2.9."""
    S_ = [(-2.6, 1.8, 1.6, 1.75, .3), (-2.5, 2.15, 1.85, 1.75, .3), (-2.2, 2.3, 1.95, 1.75, .3), (1.3, 2.3, 1.95, 1.75, .3),
          (1.95, 2.28, 1.9, 1.74, .3), (2.75, 2.1, 1.05, 1.45, .25), (3.0, 1.8, 0.75, 1.4, .2), (3.08, 1.6, 0.6, 1.4, .15)]
    if not cut:
        m.loft([sec(w, h, y, z, r) for z, w, h, y, r in S_], 'hull', smooth=35)
    else:
        m.loft([sec(w, h, y, z, r) for z, w, h, y, r in S_[:2]] + [sec(2.3, 1.95, 1.75, -2.2, .3)], 'hull', smooth=35)
        m.loft([sec(2.3, 1.95, 1.75, 0.4, .3)] + [sec(w, h, y, z, r) for z, w, h, y, r in S_[3:]], 'hull', smooth=35)
        m.loft([sec(2.3, 1.2, 1.375, z, .3) for z in (-2.25, 0.45)], 'hull', smooth=35)


def rover_common(m, trailer=False):
    # chassis
    m.box((1.5, 0.3, 5.0), (0, 0.72, 0.1), 'dark', 0.04)
    m.box((1.7, 0.12, 2.2), (0, 0.58, 0.1), 'gun', 0.03)
    for z in (-1.75, 1.85):
        for s in (1, -1):
            x = s * 1.42
            m.beam((s * .7, .75, z - .35), (x - s * .2, .62, z), .1, .08, 'gun'); m.beam((s * .7, .75, z + .35), (x - s * .2, .62, z), .1, .08, 'gun')
            m.beam((s * .8, 1.0, z), (x - s * .22, .8, z), .08, .08, 'steel')
            m.rod((s * .95, 1.25, z + .1), (x - s * .25, .7, z), .05, 'steel', 8); m.rod((s * .95, 1.25, z + .1), (s * 1.07, 1.0, z + .05), .075, 'orange', 10)
            m.cyl(.2, .3, (x - s * .25, .62, z), 'dark', 14, axis='x')
            # fender
            m.lathe([(0.78, -0.3), (0.8, -0.28), (0.8, 0.28), (0.78, 0.3), (0.76, 0.3), (0.76, -0.3), (0.78, -0.3)], mat='carbon', n=12, arc=130, phase=-65,
                    m=T(x, .62, z) @ R(0, 0, -90) @ R(0, 180, 0), cap=False)
            for dz in (-.3, .3): m.beam((s * 1.0, 1.3, z + dz), (x, 1.36, z + dz), .06, .05, 'gun')
    for z in ((-2.15, 0.45, 1.3) if trailer else (-2.15, -1.2, -0.3, 0.6, 1.3)):
        m.loft([sec(2.36, 2.01, 1.75, z - .05, .32), sec(2.38, 2.03, 1.75, z, .33), sec(2.36, 2.01, 1.75, z + .05, .32)], 'grey', cap=False, smooth=35)
    # side skirts and lockers
    def side(s):
        m.box((0.12, 0.5, 1.9), (1.17, 1.25, 0.05), 'grey', 0.03)
        m.box((0.06, 0.36, 0.8), (1.24, 1.25, -0.4), 'white', 0.02); m.box((0.06, 0.36, 0.8), (1.24, 1.25, 0.5), 'white', 0.02)
        m.box((0.04, 0.12, 3.4), (1.16, 2.3, -0.45), 'orange', 0.01)
        for z in (-1.0, 1.1):
            m.tube([(1.14, 1.6, z - .3), (1.24, 1.6, z - .25), (1.24, 1.6, z + .25), (1.14, 1.6, z + .3)], .02, 'yellow', 6, 3)
        m.tube([(1.16, 1.62, -2.1), (1.2, 1.6, -1.6), (1.2, 2.12, -1.5), (1.2, 2.15, 1.2), (1.16, 2.15, 1.4)], .025, 'steel', 6, 3)
        # side window
        m.prism([(-.3, -.3), (.85, -.3), (.45, .3), (-.3, .3)], .08, (1.13, 2.0, 1.72), 'dark', plane='zy', bev=.02)
        m.prism([(-.24, -.24), (.74, -.24), (.42, .24), (-.24, .24)], .1, (1.135, 2.0, 1.72), 'glass', plane='zy', bev=.01)
        m.box((.1, .5, .7), (1.17, 1.85, .15), 'white', .03); m.box((.04, .3, .5), (1.23, 1.85, .15), 'dark', .01)
        for i in range(5): m.box((.05, .025, .46), (1.25, 1.74 + i * .055, .15), 'steel', 0)
        m.cyl(.16, 1.0, (1.0, .78, .05), 'alu', 14, axis='z', bev=.06)
        m.greeble(0.7, 0.3, 3 + s, at=(1.15, 1.85, -1.75 + 0.0), rot=(0, 90, 0), n=6, depth=.05)
    m.both(side)
    # windscreen
    with m.at(0, 2.33, 2.36, rx=-48):
        m.prism(rrect(1.95, 1.0, .15), .14, (0, 0, 0), 'dark', bev=.03)
        for s in (-1, 1): m.prism(rrect(.88, .86, .1), .16, (s * .47, 0, 0.005), 'glass', bev=.01)
        m.box((2.0, .06, .3), (0, .52, .1), 'hull', .02)
    # nose
    m.box((1.9, .22, .35), (0, 1.0, 2.95), 'dark', .05)
    m.box((.5, .3, .12), (0, 1.38, 3.06), 'grey', .03); m.cyl(.09, .1, (0, 1.38, 3.13), 'yellow', 12, axis='z')
    for s in (-1, 1):
        m.box((.42, .16, .2), (s * .68, 1.3, 2.98), 'dark', .03, rot=(0, s * 15, 0)); m.box((.34, .09, .05), (s * .71, 1.3, 3.08), 'lamp', .01, rot=(0, s * 15, 0))
        m.torus(.07, .02, (s * .5, .98, 3.14), 'orange', 10, 6, axis='x')
    # rear airlock
    m.cyl(.82, .5, (0, 1.72, -2.75), 'grey', 28, axis='z', bev=.05)
    m.cyl(.7, .1, (0, 1.72, -3.02), 'white', 28, axis='z', bev=.03)
    m.torus(.72, .04, (0, 1.72, -3.0), 'steel', 28, 6, axis='z')
    m.cyl(.2, .06, (0, 1.95, -3.08), 'glass', 16, axis='z'); m.torus(.21, .03, (0, 1.95, -3.08), 'steel', 16, 6, axis='z')
    m.torus(.14, .02, (0, 1.5, -3.13), 'orange', 14, 6, axis='z'); m.box((.28, .03, .03), (0, 1.5, -3.13), 'orange', 0); m.box((.03, .28, .03), (0, 1.5, -3.13), 'orange', 0)
    m.box((1.1, .06, .5), (0, .82, -3.0), 'floor', .01); m.box((.8, .05, .3), (0, .45, -3.2), 'floor', .01)
    for s in (-1, 1):
        m.rod((s * .4, .85, -2.8), (s * .4, .42, -3.3), .025, 'steel'); m.box((.12, .3, .08), (s * .95, 1.9, -2.55), 'lampr', .02)
        m.tube([(s * .9, 1.2, -2.6), (s * .98, 1.25, -2.75), (s * .98, 2.2, -2.75), (s * .9, 2.25, -2.6)], .022, 'yellow', 6, 3)
    m.box((.3, .2, .5), (0, .7, -2.75), 'gun', .03)  # tow hitch
    m.box((.3, .2, .4), (0, .7, 2.95), 'gun', .03)
    m.mark('hitch', (0, .7, -3.0)); m.mark('tow', (0, .7, 3.15)); m.mark('door', (0, 0, -3.6)); m.mark('lampL', (.7, 1.3, 3.1)); m.mark('lampR', (-.7, 1.3, 3.1))


def wheels(m):
    for nm, x, z in (('wfl', 1.42, 1.85), ('wfr', -1.42, 1.85), ('wrl', 1.42, -1.75), ('wrr', -1.42, -1.75)):
        with m.part(nm, (x, .62, z)), m.at(x, .62, z, ry=0 if x > 0 else 180): wheel(m)


def panel_stack(m, at, n=7, w=1.9, d=1.05, rot=(0, 0, 0)):
    with m.at(*at, *rot):
        for i in range(n):
            m.box((w, .035, d), (0, .03 + i * .05, 0), 'alu', 0)
            if i == n - 1: m.box((w - .06, .01, d - .06), (0, .052 + i * .05, 0), 'solar', 0)
        for x in (-w * .3, w * .3): m.box((.06, n * .05 + .04, d + .04), (x, n * .025 + .01, 0), 'strap', 0)


def rover():
    m = Model('rover', size=2048, dust=0.55, dusth=1.6, cell=(1.1, 0.8), ao=1.0, loose=True, ghost=['kit', 'racks'])
    rover_hull(m); rover_common(m); wheels(m)
    # roof rack
    for s in (-1, 1):
        m.rod((s * .85, 2.82, -2.1), (s * .85, 2.82, 1.3), .03, 'steel')
        for z in (-2, -.9, .2, 1.2): m.rod((s * .85, 2.68, z), (s * .85, 2.82, z), .025, 'steel')
    for z in (-2, -1.2, -.4, .4, 1.2): m.rod((-.85, 2.8, z), (.85, 2.8, z), .02, 'steel', 6)
    m.box((1.3, .12, .14), (0, 2.76, 1.85), 'dark', .03)
    for i in range(4): m.box((.24, .07, .04), (-.45 + i * .3, 2.76, 1.93), 'lamp', .01)
    # mast and dish
    m.rod((-.7, 2.6, 1.5), (-.7, 3.5, 1.5), .03, 'steel'); m.box((.3, .16, .18), (-.7, 3.55, 1.5), 'white', .03); m.cyl(.05, .05, (-.7, 3.55, 1.6), 'glass', 10, axis='z')
    m.rod((.7, 2.6, -2.2), (.7, 3.9, -2.25), .012, 'dark', 5)
    with m.at(.6, 2.75, -2.25, rx=-30):
        m.cyl(.04, .3, (0, .1, 0), 'steel', 8); m.lathe([(0, .25), (.2, .28), (.38, .4), (.37, .41), (.2, .3), (0, .27)], mat='white', n=20, cap=False); m.rod((0, .27, 0), (0, .55, 0), .012, 'steel', 5)
    m.box((1.2, .18, .8), (0, 2.85, -1.5), 'canvas2', .08, seg=2)
    # expedition kit: saddlebags and panel stacks
    with m.part('kit'):
        panel_stack(m, (0, 2.84, .65)); panel_stack(m, (0, 2.84, -.5))
        m.box((.45, .7, 1.1), (1.45, 1.75, .05), 'dark', .05); m.box((.47, .1, 1.12), (1.45, 1.75, .05), 'yellow', .01)
        m.box((.5, .75, 1.1), (-1.47, 1.72, .05), 'canvas2', .18, seg=3)
        for z in (-.3, .4): m.tube([(1.69, 1.45, z), (1.69, 2.11, z), (1.25, 2.11, z), (1.17, 2.45, z), (.95, 2.76, z), (-.95, 2.76, z), (-1.17, 2.45, z), (-1.3, 2.11, z), (-1.6, 2.1, z), (-1.73, 1.9, z), (-1.73, 1.5, z)], .022, 'strap', 5, 1)
    with m.part('racks'):
        for s in (-1, 1):
            for z in (-.6, .7): m.beam((s * 1.1, 1.0, z), (s * 1.4, 1.0, z), .06, .06, 'steel'); m.beam((s * 1.4, 1.0, z), (s * 1.4, 1.2, z), .06, .06, 'steel')
            with m.at(s * 1.25, 1.62, .05, rz=-s * 84): panel_stack(m, (0, 0, 0), 2, 1.1, 1.9)
    return m


def trailer():
    m = Model('trailer', size=2048, dust=0.6, dusth=1.6, cell=(1.1, 0.8), ao=1.0, loose=True, ghost=['lid'])
    rover_hull(m, cut=True); rover_common(m); wheels(m)
    with m.part('lid'):
        m.loft([sec(2.3, 1.95, 1.75, z, .3) for z in (-2.2, 0.4)], 'hull', smooth=35)
    with m.part('balloon'):
        def f(u, v):
            a = u * TAU; e = v * math.pi / 2
            c, s = math.cos(a), math.sin(a)
            k = lambda t: math.copysign(abs(t) ** 0.6, t)
            bulge = 1 + 0.16 * math.sin(v * math.pi) ; gore = 1 + 0.025 * math.cos(a * 12)
            rr = math.cos(e) ** 0.8 * bulge * gore
            return (1.12 * k(c) * rr, 1.95 + 1.75 * math.sin(e) ** 0.9, -0.9 + 1.3 * k(s) * rr)
        m.surf(f, 48, 14, 'canvas', wrap=True, flip=True)
        for k in range(6):
            u0 = (k + .5) / 6
            m.tube([tuple(np.array(f(u0, v)) * [1.012, 1.004, 1] + [0, 0, (f(u0, v)[2] + .9) * .012]) for v in np.linspace(0, .97, 10)], .022, 'strap', 4, 1)
        m.tube([f(u, 0.02) for u in np.linspace(0, 1, 48, endpoint=False)], .05, 'grey', 6, 1, closed=True)
        m.box((.5, .4, .6), (1.45, 1.0, -0.0), 'rad', .03)  # AREC
        m.tube([(1.4, 1.2, 0), (1.45, 1.8, .1), (1.3, 2.4, 0)], .04, 'silver', 8); m.tube([(1.4, 1.2, .2), (1.5, 1.8, .3), (1.3, 2.4, .3)], .04, 'silver', 8)
        panel_stack(m, (0, 2.74, 1.0))
        for s in (-1, 1):
            with m.at(s * 1.25, 1.62, .05, rz=-s * 84):
                if s < 0: panel_stack(m, (0, 0, 0), 2, 1.1, 1.9)
    return m



# ------------------------------------------------------------------ Hab
HAB_R, HAB_H = 6.2, 4.6
LOCKS = (0, 120, 240)  # degrees about Y; 0 faces +Z


def dome_r(t):
    """Profile of the inflatable dome, t 0..1 from skirt to crown."""
    a = t * math.pi / 2
    return HAB_R * math.cos(a) ** 0.85, 0.25 + HAB_H * math.sin(a) ** 1.05


def airlock(m, door=True):
    """Phone-booth airlock along +Z, centred at origin in X, floor at y=0, from z=-1.1 to 1.1."""
    m.loft([sec(1.7, 2.3, 1.3, -1.15, .35), sec(1.9, 2.5, 1.3, -1.0, .4), sec(1.9, 2.5, 1.3, 1.0, .4), sec(1.75, 2.35, 1.3, 1.12, .35)], 'hull', smooth=40)
    for z in (-.6, 0, .6): m.loft([sec(1.98, 2.58, 1.3, z - .06, .42), sec(1.98, 2.58, 1.3, z + .06, .42)], 'grey', cap=False)
    m.prism(rrect(1.2, 2.0, .25), .1, (0, 1.25, 1.14), 'dark', bev=.02)
    m.prism(rrect(1.05, 1.85, .2), .14, (0, 1.25, 1.15), 'white', bev=.02)
    m.cyl(.17, .05, (0, 1.7, 1.23), 'glass', 16, axis='z'); m.torus(.18, .03, (0, 1.7, 1.23), 'steel', 16, 6, axis='z')
    m.torus(.15, .022, (0, 1.15, 1.3), 'orange', 16, 6, axis='z'); m.rod((0, 1.15, 1.2), (0, 1.15, 1.3), .03, 'steel')
    m.box((.3, .03, .03), (0, 1.15, 1.3), 'orange', 0); m.box((.03, .3, .03), (0, 1.15, 1.3), 'orange', 0)
    m.box((.22, .32, .08), (.78, 1.4, 1.14), 'dark', .02); m.box((.14, .1, .02), (.78, 1.47, 1.185), 'screen', 0); m.box((.06, .06, .03), (.78, 1.32, 1.185), 'lampg', 0)
    m.box((1.3, .12, .12), (0, 2.38, 1.14), 'hazard', .01)
    m.box((.5, .08, .15), (0, 2.62, 1.0), 'dark', .02); m.box((.4, .03, .1), (0, 2.575, 1.02), 'lamp', 0)
    m.box((1.5, .08, .7), (0, .12, 1.5), 'floor', .01)
    for s in (-1, 1):
        m.tube([(s * .72, .9, 1.1), (s * .72, .95, 1.25), (s * .72, 1.8, 1.25), (s * .72, 1.85, 1.1)] if s < 0 else [(s * .97, .9, .8), (s * 1.08, .95, .8), (s * 1.08, 1.9, .8), (s * .97, 1.95, .8)], .022, 'yellow', 6, 3)
        m.box((.2, .5, .7), (s * 1.0, .7, .3), 'grey', .03)
        m.cyl(.12, .9, (s * 1.05, 1.6, -.3), 'alu', 12, bev=.05)


def hab():
    m = Model('hab', size=2048, dust=0.5, dusth=1.8, scale=1.6, seam=1.3, ao=2.5, loose=True, ghost=['lock1', 'patch', 'dish'], cell=(1.0, .8))
    G = 16
    def f(u, v):
        a = u * TAU; r, y = dome_r(v * 0.97)
        puff = 1 + 0.022 * math.sin((u * G % 1) * math.pi) * (1 - v * .6)
        return (r * puff * math.sin(a), y, r * puff * math.cos(a))
    m.surf(f, G * 6, 18, 'canvas', wrap=True)
    # tension straps over the gores
    with m.detail(0.5):
        for i in range(G):
            a = (i) / G * TAU
            pts = [(dome_r(t)[0] * 1.004 * math.sin(a), dome_r(t)[1] + .01, dome_r(t)[0] * 1.004 * math.cos(a)) for t in np.linspace(0, .9, 12)]
            m.tube(pts, .035, 'strap', 4, 1)
            if i % 2: 
                r0 = HAB_R + 1.6; p0 = (dome_r(.35)[0] * math.sin(a), dome_r(.35)[1], dome_r(.35)[0] * math.cos(a))
                if all(abs(((math.degrees(a) - L + 180) % 360) - 180) > 15 for L in LOCKS):
                    m.rod(p0, (r0 * math.sin(a), 0, r0 * math.cos(a)), .012, 'strap', 4); m.cyl(.08, .3, (r0 * math.sin(a), .1, r0 * math.cos(a)), 'steel', 6)
    for t in (.02, .42):
        r, y = dome_r(t); m.torus(r + .06, .07 if t < .1 else .04, (0, y, 0), 'canvas2' if t < .1 else 'orange', 64, 6)
    m.lathe([(HAB_R + .25, -.1), (HAB_R + .12, .2), (HAB_R, .4)], mat='canvas2', n=64, cap=False)
    r, y = dome_r(.9)
    m.lathe([(r + .15, y - .08), (r + .1, y + .08), (r * .6, y + .25), (.3, y + .3), (0, y + .3)], mat='hull', n=32)
    m.rod((0, y + .3, 0), (0, y + 2.2, 0), .03, 'steel'); m.ball(.07, (0, y + 2.25, 0), 'lampr', 8)
    m.cyl(.25, .5, (.5, y + .4, .2), 'white', 12, bev=.05)
    for i, L in enumerate(LOCKS):
        with m.at(ry=L):
            m.loft([sec(2.3, 2.8, 1.35, 5.0, .5), sec(2.2, 2.75, 1.35, 6.1, .5), sec(2.0, 2.6, 1.3, 6.4, .45)], 'canvas2', smooth=50)
            m.loft([sec(2.06, 2.66, 1.3, 6.3, .46), sec(2.06, 2.66, 1.3, 6.45, .46)], 'grey', cap=False)
            m.mark(f'lock{i + 1}', (0, 0, 9.4))
            if i == 0:
                with m.part('lock1', (0, 0, 7.4)), m.at(0, 0, 7.4): airlock(m)
                with m.part('patch'):
                    m.surf(lambda u, v: ((u - .5) * 2.1, .05 + v * 2.6, 6.42 + .25 * math.sin(u * math.pi) * math.sin(v * math.pi)), 10, 10, 'canvas')
                    for k in range(5): m.box((2.1, .06, .03), (0, .4 + k * .5, 6.5 + .2 * math.sin((k * .5 + .35) / 2.6 * math.pi)), 'tape', 0)
            else:
                with m.at(0, 0, 7.4): airlock(m)
    # external plant between the locks
    with m.at(ry=60):
        with m.at(0, 0, 7.0):
            m.box((1.6, 1.1, .9), (0, .75, 0), 'white', .05); m.box((1.4, .9, .05), (0, .75, .46), 'rad', .01)
            for s in (-1, 1): m.box((.1, .3, .8), (s * .6, .12, 0), 'dark', .01); m.tube([(s * .4, 1.2, -.2), (s * .4, 1.6, -.4), (s * .4, 1.7, -1.1)], .07, 'silver', 8)
            m.cyl(.3, .06, (0, 1.32, .1), 'dark', 16)
        m.mark('arec', (0, 0, 8.4))
    with m.at(ry=180):
        for i in range(4):
            m.box((.7, 2.1, .55), (-1.2 + i * .8, 1.1, 7.0), 'inner', .05); m.box((.5, .3, .03), (-1.2 + i * .8, 1.7, 7.29), 'dark', 0); m.box((.08, .08, .03), (-1.3 + i * .8, 1.7, 7.31), 'lampg', 0)
        m.box((3.4, .1, .8), (0, .05, 7.0), 'gun', .02); m.tube([(-1.5, 2.2, 7), (0, 2.4, 6.9), (0, 2.3, 5.6)], .06, 'rubber', 6)
    with m.at(ry=300):
        for s in (-1, 1):
            m.ball(.75, (s * .9, 1.2, 7.2), 'white', 20); m.torus(.76, .04, (s * .9, 1.2, 7.2), 'blue' if s > 0 else 'red', 24, 6)
            for k in range(4): m.rod((s * .9 + .5 * math.cos(k * 1.57 + .78), 0, 7.2 + .5 * math.sin(k * 1.57 + .78)), (s * .9 + .5 * math.cos(k * 1.57 + .78), .9, 7.2 + .5 * math.sin(k * 1.57 + .78)), .04, 'steel')
            m.tube([(s * .9, 1.9, 7.2), (s * .9, 2.2, 6.8), (s * .6, 2.0, 5.7)], .05, 'steel', 6)
    # comms mast stump and (pre-storm) dish
    with m.at(ry=90), m.at(0, 0, 9):
        m.cyl(.6, .3, (0, .15, 0), 'concrete', 12); m.truss((0, .3, 0), (0, 2.2, 0), .3, 'steel', .04)
        m.tube([(0, .1, 0), (.3, .05, -1.5), (0, .3, -2.9)], .04, 'rubber', 6)
        with m.part('dish'):
            m.truss((0, 2.2, 0), (0, 4, 0), .25, 'steel', .04)
            with m.at(0, 4.2, 0, rx=50):
                m.lathe([(0, 0), (.6, .08), (1.2, .32), (1.7, .65), (1.68, .68), (1.2, .36), (.6, .12), (0, .05)], mat='white', n=32, cap=False)
                m.ring(3, lambda i: m.rod((1.5, .55, 0), (0, 1.5, 0), .02, 'steel', 5)); m.cyl(.1, .25, (0, 1.5, 0), 'grey', 10)
    return m


def habdown():
    """The collapsed Hab after the breach."""
    m = Model('habdown', size=1024, dust=0.7, dusth=1.0, scale=1.6, seam=1.3, ao=2.0)
    rng = np.random.default_rng(4); ph = rng.uniform(0, 6, 8)
    def f(u, v):
        a = u * TAU; r = (HAB_R + .8) * (1 - v)
        h = 0.15 + 1.3 * math.sin(v * math.pi * .8) ** 1.5 * (0.6 + 0.4 * math.sin(a * 3 + ph[0]))
        h += 0.25 * math.sin(a * 11 + v * 9 + ph[1]) * (1 - v) + 0.12 * math.sin(a * 23 - v * 20 + ph[2]) + 0.5 * max(0, math.sin(a * 2 + 1)) * math.sin(v * 3.1)
        rr = r * (1 + .06 * math.sin(a * 7 + ph[3]))
        return (rr * math.sin(a), max(0.02, h) if v > 0 else -0.05, rr * math.cos(a))
    m.surf(f, 96, 20, 'canvas', wrap=True)
    for i in range(10):
        u = i / 10 + .03
        m.tube([tuple(np.array(f(u, v)) + [0, .03, 0]) for v in np.linspace(0.02, .9, 16)], .04, 'strap', 4, 1)
    for L in LOCKS[1:]:
        with m.at(ry=L), m.at(0, 0, 7.4, rz=4): airlock(m)
    return m


def lockbox():
    m = Model('lockbox', size=1024, dust=0.6, dusth=1.2, ao=.8, ground=None)
    with m.at(0, -1.3, 0):
        airlock(m)
        m.prism(rrect(1.1, 1.9, .2), .1, (0, 1.25, -1.17), 'dark', bev=.02); m.prism(rrect(.5, .5, .1), .12, (0, 1.6, -1.18), 'glass', bev=.01)
        rng = np.random.default_rng(2)
        def fr(u, v):  # torn canvas collar
            a = u * TAU; c, sn = math.cos(a), math.sin(a)
            k = lambda t: math.copysign(abs(t) ** .5, t)
            L = .25 + .2 * math.sin(a * 5) + .12 * math.sin(a * 13 + 1)
            g = 1 + v * .12 + .04 * math.sin(a * 20) * v
            return (1.0 * k(c) * g, 1.3 + 1.3 * k(sn) * g - v * v * .15, -.9 - v * L)
        m.surf(fr, 64, 4, 'canvas', wrap=True, thick=.01)
    return m


# ------------------------------------------------------------------ MAV
def engine(m, at, r=0.6, h=1.2, n=20):
    with m.at(*at):
        prof = [(r, 0), (r * .93, h * .15), (r * .75, h * .45), (r * .5, h * .72), (r * .28, h * .9), (r * .3, h)]
        m.lathe(prof, mat='nozzle', n=n, cap=False, smooth=60)
        m.lathe([(a * .96, b) for a, b in prof[::-1]], mat='burnt', n=n, cap=False, smooth=60)
        m.torus(r * .78, r * .04, (0, h * .42, 0), 'steel', n, 5); m.cyl(r * .4, h * .3, (0, h * 1.1, 0), 'gun', 12)
        m.tube([(r * .3, h * 1.1, 0), (r * .7, h * .9, 0), (r * .8, h * .45, 0)], r * .06, 'copper', 6)


def mav_ascent(m, stripped=False):
    """Conical ascent vehicle sitting on y=0 (its base), 21 m tall."""
    def rad(y): return 3.3 - (3.3 - 0.9) * (max(0, y - 3) / 16.5) ** 1.6 if y > 3 else 3.3
    # first stage
    m.lathe([(2.6, 0), (3.3, .5), (3.3, 3), (rad(4.5), 4.5), (rad(6), 6), (rad(7.5), 7.5), (rad(9), 9), (rad(10), 10), (rad(11), 11)], mat='hull', n=48, smooth=40, mats=['dark', 'hull'])
    for i in range(4):
        with m.at(ry=i * 90):
            if i == 0: continue
            # strap-on tank fairings
            m.lathe([(0, .2), (.55, .6), (.7, 1.6), (.7, 5.5), (.5, 7.5), (0, 9.2)], (0, 0, 3.0), 'cream', 16, smooth=50)
            m.torus(.72, .05, (0, 3, 3.0), 'dark', 16, 5); m.torus(.72, .05, (0, 5.4, 3.0), 'dark', 16, 5)
    for y in (3, 7, 11): m.torus(rad(y) + .02, .08, (0, y, 0), 'grey', 48, 6)
    m.lathe([(rad(9.6) + .02, 9.6), (rad(10.4) + .02, 10.4)], mat='dark', n=48, cap=False)
    m.lathe([(rad(4) + .02, 4), (rad(4.5) + .02, 4.5)], mat='orange', n=48, cap=False)
    with m.detail(.6):
        for i in range(4):
            with m.at(ry=45 + i * 90):
                m.tube([(rad(y) + .1, y, 0) for y in (1, 3, 6, 9, 10.8)], .09, 'steel', 6, 2)
                m.box((.5, 1.2, .7), (3.35, 1.6, 0), 'white', .08, taper=(.6, .8))
    for i in range(5):
        a = i / 5 * TAU
        if stripped and i == 0:
            m.cyl(.5, .3, (1.9, -.1, 0), 'black', 12); continue
        engine(m, (1.9 * math.cos(a), -1.3, 1.9 * math.sin(a)), .62, 1.3)
    # interstage and crew section
    m.lathe([(rad(11), 11), (rad(11.6), 11.6)], mat='carbon', n=48, cap=False)
    if not stripped:
        m.lathe([(rad(y), y) for y in (11.6, 13, 14, 15, 16, 17, 18, 18.8, 19.5)], mat='hull', n=48, smooth=40)
        m.lathe([(rad(13.2) + .02, 13.2), (rad(13.6) + .02, 13.6)], mat='blue', n=48, cap=False)
        m.torus(rad(18) + .02, .06, (0, 18, 0), 'grey', 32, 5)
        m.lathe([(.9, 19.5), (.75, 20.3), (.7, 21), (.5, 21.2), (0, 21.25)], mat='white', n=32, mats=['hull', 'grey', 'dark', 'dark'])
        for k in (-1, 0, 1):
            with m.at(ry=k * 32):
                y = 15.6; tilt = math.degrees(math.atan((rad(15) - rad(16.2)) / 1.2))
                with m.at(0, y, rad(y), rx=-tilt):
                    m.prism(rrect(.8, .6, .15), .12, (0, 0, 0), 'dark', bev=.02); m.prism(rrect(.66, .46, .1), .15, (0, 0, 0), 'glass', bev=.01)
        for k in range(4):
            with m.at(ry=45 + k * 90), m.at(0, 17.6, rad(17.6)):
                m.box((.4, .5, .3), (0, 0, 0), 'grey', .05)
                for d in ((1, 0), (-1, 0), (0, 1), (0, -1)): m.cyl(.05, .15, (d[0] * .25, d[1] * .3, .05), 'nozzle', 8, r2=.08, axis='x' if d[0] else 'y')
    else:
        # open crew bay: back half of shell, exposed frames, one couch, canvas over the front
        m.lathe([(rad(11.6), 11.6), (rad(14), 14), (rad(16.5), 16.5), (rad(18), 18), (.9, 19.5)], mat='hull', n=28, arc=220, phase=-20, cap=False)
        m.lathe([(.88, 19.5), (rad(18) - .03, 18), (rad(16.5) - .03, 16.5), (rad(14) - .03, 14), (rad(11.6) - .03, 11.6)], mat='inner2', n=28, arc=220, phase=-20, cap=False)
        m.cyl(rad(11.6), .1, (0, 12.6, 0), 'floor', 32, r2=rad(12.6))
        for y in (13.5, 15, 16.5, 18): m.torus(rad(y) - .05, .05, (0, y, 0), 'alu', 40, 5)
        m.torus(.9, .07, (0, 19.5, 0), 'alu', 24, 6)
        for k in range(8):
            with m.at(ry=k * 45 + 22): m.tube([(0, y, rad(y) - .06) for y in (12.6, 14, 16.5, 18)] + [(0, 19.5, .9)], .045, 'alu', 5, 2)
        with m.at(0, 12.7, -.3, rx=-60):
            m.box((.7, 1.6, .15), (0, .9, 0), 'dark', .05); m.box((.6, .6, .15), (0, .2, .3), 'dark', .05, rot=(70, 0, 0)); m.box((.4, .3, .2), (0, 1.8, .05), 'clotho', .06)
        m.greeble(1.6, 1.5, 8, at=(0, 14, -1.9), n=12, depth=.3)
        with m.part('tarp'):
            def f(u, v):
                a = math.radians(-75 + 150 * u); y = 12.4 + v * 7.1; r = (rad(y) if y < 19.5 else .9) + .06
                r += .05 * math.sin(u * 30) * math.sin(v * math.pi) + .12 * math.sin(u * math.pi) * math.sin(v * math.pi * 3) ** 2
                return (r * math.sin(a), y, r * math.cos(a))
            m.surf(f, 24, 16, 'canvas')
            m.surf(lambda u, v: tuple(np.array(f(1 - u, v)) * [.985, 1, .985]), 24, 16, 'canvas2')
    # hatch and ladder on the +Z side
    y0 = 12.4 if not stripped else 6
    with m.at(0, y0, 0):
        with m.at(0, 0, rad(y0) + .02, rx=-10):
            m.prism(rrect(1.0, 1.5, .3), .14, (0, 0, 0), 'grey', bev=.03); m.prism(rrect(.84, 1.34, .25), .18, (0, 0, 0), 'white', bev=.02)
    m.mark('top', (0, 21, 0)); m.mark('bay', (0, 14, 0))


def mav_descent(m):
    m.lathe([(0, 2.6), (3.0, 2.6), (3.9, 3.0), (3.9, 4.6), (3.5, 5.0), (0, 5.0)], mat='gold', n=8, phase=22.5, smooth=20, mats=['dark', 'gold', 'gold', 'white', 'dark'])
    m.lathe([(3.95, 3.7), (3.95, 3.9)], mat='dark', n=8, phase=22.5, cap=False, smooth=20)
    for i in range(4):
        with m.at(ry=45 + i * 90):
            m.rod((0, 4.4, 3.5), (0, .5, 6.6), .16, 'white', 10); m.rod((0, 2.6, 4.95), (0, .5, 6.6), .11, 'steel', 10)
            for s in (-1, 1): m.rod((s * 1.4, 2.8, 3.2), (0, 1.2, 6.0), .08, 'steel', 8)
            m.lathe([(0, 0), (.6, 0), (.75, .15), (.7, .22), (.2, .3), (0, .5)], (0, 0, 6.6), 'alu', 16)
            m.ball(.8, (0, 3.8, 3.9), 'silver', 16)
            engine(m, (0, 1.5, 2.6), .5, 1.0, 14)
    # fuel plant
    with m.part('plant'), m.at(ry=-90):
        m.box((2.2, 1.6, 1.0), (0, 3.8, 4.0), 'white', .06); m.greeble(2, 1.3, 5, at=(0, 3.8, 4.5), n=14, depth=.15)
        for s in (-1, 1): m.cyl(.3, 1.5, (s * 1.4, 3.8, 3.9), 'alu', 14, bev=.15); m.tube([(s * 1.4, 4.5, 3.9), (s * 1.2, 4.9, 3.8), (0, 4.9, 3.6)], .05, 'copper', 6)
        m.box((1.8, .05, 1.2), (0, 5.6, 4.4), 'rad', .01, rot=(20, 0, 0)); m.rod((0, 4.6, 4.2), (0, 5.6, 4.4), .05, 'steel')
    # ladder and porch
    m.box((1.6, .1, 1.4), (0, 5.0, 4.0), 'floor', .02)
    m.ladder((0, 0, 6.4), (0, 5.0, 4.7), .6, 'alu')
    for s in (-1, 1): m.rod((s * .8, 5, 4.7), (s * .8, 6, 4.7), .03, 'yellow'); m.rod((s * .8, 6, 4.7), (s * .8, 6, 3.4), .03, 'yellow')
    m.ring(8, lambda i: m.box((.4, .5, .5), (0, 5.2, 3.2), 'gun', .04), start=22.5)
    m.mark('foot', (0, 0, 7.2))


def mav():
    m = Model('mav', size=2048, dust=0.35, dusth=5, scale=2.2, cell=(1.3, 1.0), ao=4, loose=True)
    mav_descent(m)
    with m.part('ascent', (0, 6.4, 0)), m.at(0, 6.4, 0):
        mav_ascent(m); m.ladder((0, -1.3, 3.5), (0, 3, 3.5), .5, 'alu', .4); m.ladder((0, 3, 3.5), (0, 11.6, 3.05), .5, 'alu', .4)
    return m


def mavtop():
    """Stripped ascent stage for the finale."""
    m = Model('mavtop', size=2048, dust=0.15, dusth=3, scale=2.2, cell=(1.3, 1.0), ao=4, ground=None, loose=True, ghost=['tarp'])
    mav_ascent(m, True)
    return m


# ------------------------------------------------------------------ MDV
def mdv():
    m = Model('mdv', size=2048, dust=0.6, dusth=2.5, scale=1.8, ao=3, grime=1.0)
    with m.at(0, 2.6, 0, rz=-78, ry=0):
        with m.at(0, -3.5, 0):
            m.lathe([(0, 0), (1.5, .1), (2.8, .45), (3.4, .8), (3.45, 1.0)], mat='burnt', n=40, cap=False)
            m.lathe([(3.45, 1.0), (3.3, 1.3), (3.2, 4.5), (2.6, 6.2), (1.4, 7.4), (1.0, 7.6)], mat='hull', n=40, mats=['dark', 'hull', 'hull', 'cream', 'dark'])
            for y in (1.3, 2.9, 4.5): m.torus(3.3 - (y - 1.3) * .03, .07, (0, y, 0), 'grey', 40, 6)
            m.lathe([(3.29, 3.3), (3.27, 3.8)], mat='blue', n=40, cap=False)
            m.cyl(.8, .5, (0, 7.8, 0), 'dark', 20); m.cyl(.6, .52, (0, 7.82, 0), 'black', 16)
            for k in range(4):
                with m.at(ry=k * 90 + 45):
                    m.box((.8, 1.0, .6), (0, 2.0, 3.3), 'grey', .1); engine(m, (0, 1.0, 3.5), .25, .5, 10)
                    m.rod((0, 1.5, 3.2), (.4 * (k % 2), -.6 - (k % 2), 4.6), .1, 'steel')
                    with m.at(0, 5.3, 2.93, rx=-20): m.prism(rrect(.7, .5, .12), .14, (0, 0, 0), 'glass', bev=.02)
            with m.at(ry=-90 + 180):  # faces up-ish: torn hull
                m.prism([(-.8, -.6), (-.2, -.9), (.7, -.5), (.9, .3), (.1, .8), (-.7, .4)], .1, (0, 2.6, 3.24), 'black', bev=0)
                for i in range(5): m.prism([(0, 0), (.4, 0), (.1, .5)], .03, (-.7 + i * .35, 2.0 + (i % 2) * 1.2, 3.35), 'alu', rot=(-40 + 25 * i, 20 * i, 50 * i), bev=0)
                for i in range(3): m.cyl(.22, 1.0, (-.4 + i * .4, 2.6, 3.2), 'copper' if i == 1 else 'alu', 10, bev=.1)
    # drag chute in crumpled gores
    def chute(u, v):
        x = 6.5 + u * 11; w = .6 + 3.2 * math.sin(min(1, u * 1.05) * math.pi) ** .8
        z = (v - .5) * 2 * w + 1.5 * math.sin(u * 3)
        fold = abs(math.sin(v * 22 + 2 * math.sin(u * 6))) * .35 + .25 * math.sin(u * 13 + v * 5) + .3
        return (x + .4 * math.sin(v * 9), .03 + fold * math.sin(u * math.pi) ** .7 * math.sin(v * math.pi) ** .5, z)
    for g in range(8):
        m.surf(lambda u, v, g=g: chute(u, (g + v) / 8), 36, 4, 'chute' if g % 2 else 'cloth', flip=True)
    for i in range(8): m.tube([(4.0, 3.3, 0), (5.2, 1.3, (i - 3.5) * .15), chute(.05 + .01 * i, i / 8 + .06)], .015, 'strap', 4, 4)
    return m


# ------------------------------------------------------------------ Pathfinder
def petal(m, k=1.0):
    tri = [(0, 1.2), (-.68, .03), (.68, .03)]
    m.prism([(x * k, z * k) for x, z in tri], .04, (0, 0, 0), 'alu', plane='xz', bev=.008)
    m.prism([(x * k * .84, .42 + (z - .42) * k * .84) for x, z in tri], .05, (0, .005, 0), 'solar', plane='xz', bev=0)


def lander_core(m):
    tri = [(.75 * math.sin(a), .75 * math.cos(a)) for a in (0, TAU / 3, 2 * TAU / 3)]
    m.prism(tri, .08, (0, .3, 0), 'white', plane='xz', bev=.01)
    m.prism([(x * .6, z * .6) for x, z in tri], .4, (0, .54, 0), 'gold', plane='xz', bev=.03)
    m.prism([(x * .62, z * .62) for x, z in tri], .04, (0, .76, 0), 'white', plane='xz', bev=.01)
    for x, z in tri: m.rod((x * .95, .32, z * .95), (x * .4, .78, z * .4), .02, 'white', 6); m.ball(.06, (x * .9, .3, z * .9), 'white', 8)
    m.rod((.25, .78, .1), (.25, 1.25, .1), .015, 'white', 6); m.cyl(.04, .12, (.25, 1.3, .1), 'white', 8)
    m.greeble(.4, .2, 3, at=(0, .55, -.24), rot=(0, 180, 0), n=6, depth=.05)
    # camera mast
    m.cyl(.035, .7, (-.12, 1.12, .12), 'alu', 8)
    with m.detail(.5):
        for i in range(6): m.torus(.06, .01, (-.12, .85 + i * .1, .12), 'steel', 8, 4)
    with m.part('cam', (-.12, 1.5, .12)), m.at(-.12, 1.5, .12):
        m.cyl(.07, .3, (0, .05, 0), 'white', 12, axis='x', bev=.02)
        for s in (-1, 1): m.cyl(.035, .06, (s * .08, .05, .07), 'glass', 10, axis='z')
    m.rod((.1, .78, -.12), (.1, 1.0, -.12), .025, 'alu')
    with m.part('hga', (.1, 1.02, -.12)), m.at(.1, 1.02, -.12):
        m.cyl(.2, .03, (0, .05, 0), 'white', 20, bev=.01); m.cyl(.03, .1, (0, .1, 0), 'gold', 8)


def pathfinder():
    """Lander on its petals, as found."""
    m = Model('pathfinder', size=1024, dust=0.9, dusth=.8, scale=.4, cellsz=.2, ao=.6, loose=True)
    lander_core(m)
    for i in range(3):
        with m.part(f'petal{i}'), m.at(ry=60 + i * 120), m.at(0, .3, .375):
            petal(m, 1.0)
    rng = np.random.default_rng(1)
    for i in range(9):
        a = i / 9 * TAU; m.ball(.38, (.75 * math.sin(a), .1, .75 * math.cos(a)), 'bag', 12, s=(1.3, .4 + .15 * rng.random(), 1), rot=(0, math.degrees(a), 0))
    return m


def lander():
    """The core alone, on a bench of salvaged struts."""
    m = Model('lander', size=1024, dust=0.5, dusth=1.0, scale=.4, ao=.6, loose=True)
    with m.at(0, .62, 0): lander_core(m)
    m.box((1.8, .06, 1.3), (0, .86, 0), 'alu', .01)
    for x in (-.8, .8):
        for z in (-.55, .55): m.rod((x, 0, z), (x, .85, z), .04, 'white')
        m.rod((x, .1, -.55), (x, .8, .55), .025, 'steel')
    m.rod((-.8, .2, -.55), (.8, .2, -.55), .03, 'steel'); m.rod((-.8, .2, .55), (.8, .2, .55), .03, 'steel')
    m.box((.3, .2, .25), (.7, 1.0, .4), 'dark', .02); m.tube([(.7, 1.0, .4), (.5, .95, .2), (.2, 1.1, 0)], .015, 'rubber', 5)
    m.tube([(.8, .95, .5), (1.1, .5, .7), (1.6, .03, 1.2), (3, .03, 1.5)], .02, 'rubber', 5)
    return m


def sojourner():
    m = Model('sojourner', size=512, dust=0.3, dusth=.3, scale=.2, cellsz=.4, ao=.2)
    m.box((.36, .14, .5), (0, .2, 0), 'gold', .02); m.box((.48, .02, .64), (0, .29, 0), 'alu', .005); m.box((.45, .01, .6), (0, .302, 0), 'solar', 0)
    m.rod((.15, .3, -.2), (.15, .75, -.2), .006, 'dark', 4)
    for s in (-1, 1):
        for z in (-.24, 0, .24):
            m.cyl(.065, .07, (s * .24, .065, z), 'alu', 12, axis='x', bev=.01)
            m.rod((s * .2, .065, z), (s * .19, .18, z * .5), .012, 'dark', 5)
    m.box((.2, .06, .04), (0, .2, .26), 'dark', .01)
    return m


# ------------------------------------------------------------------ field kit
def solar():
    m = Model('solar', size=512, dust=0.25, dusth=.4, scale=.6, cellsz=.25, ao=.5)
    with m.at(0, .42, 0, rx=14):
        m.box((2.0, .04, 1.1), (0, 0, 0), 'alu', .01); m.box((1.94, .01, 1.04), (0, .022, 0), 'solar', 0)
    for s in (-1, 1):
        m.rod((s * .8, 0, -.5), (s * .8, .54, -.45), .015, 'alu', 5); m.rod((s * .8, 0, .5), (s * .8, .3, .45), .015, 'alu', 5); m.rod((s * .8, .02, -.5), (s * .8, .02, .5), .015, 'alu', 5)
        m.rod((s * .8, .02, .5), (s * .8, .54, -.45), .01, 'alu', 4)
    return m


def tent():
    m = Model('tent', size=1024, dust=0.5, dusth=1.0, scale=.8, seam=1.2, ao=1)
    def f(u, v):
        a = u * TAU; e = v * math.pi / 2
        hexa = 1 / math.cos(((a % (TAU / 6)) - TAU / 12)) * .9
        k = hexa * (1 - v) + v
        r = 2.0 * k * math.cos(e) ** .7 * (1 + .02 * math.sin(a * 18))
        return (r * math.sin(a), 1.9 * math.sin(e) ** .9 - .03, r * math.cos(a))
    m.surf(f, 72, 12, 'canvas', wrap=True)
    for i in range(6): m.tube([tuple(np.array(f(i / 6, v)) * [1.01, 1.012, 1.01]) for v in np.linspace(0, .95, 10)], .025, 'orange', 4, 1)
    m.cyl(.6, .9, (0, .7, 2.0), 'canvas2', 20, axis='z', bev=.1); m.torus(.55, .06, (0, .7, 2.45), 'grey', 20, 6, axis='z'); m.cyl(.5, .05, (0, .7, 2.46), 'white', 20, axis='z')
    m.cyl(.08, .2, (1.9, .6, 0), 'steel', 8, axis='x')
    return m


def rtg():
    m = Model('rtg', size=512, dust=0.3, dusth=.4, scale=.3, ao=.3)
    m.cyl(.16, .7, (0, .45, 0), 'dark', 16, bev=.03)
    m.ring(8, lambda i: m.box((.2, .6, .015), (.25, .45, 0), 'white', 0))
    m.cyl(.12, .1, (0, .85, 0), 'gun', 12); m.cyl(.2, .06, (0, .08, 0), 'gun', 12)
    m.cyl(.165, .08, (0, .6, 0), 'hazard', 16)
    return m


def flag():
    m = Model('flag', size=256, scale=.5, ao=.3, edge=False)
    m.rod((0, 0, 0), (0, 3, 0), .025, 'alu', 6); m.rod((0, 2.95, 0), (.9, 2.95, 0), .012, 'alu', 4)
    f = lambda u, v: (u * .9, 2.95 - v * .55, .04 * math.sin(u * 9))
    m.surf(f, 8, 3, 'green'); m.surf(lambda u, v: f(1 - u, v), 8, 3, 'green')
    return m


# ------------------------------------------------------------------ Hermes
def hermes():
    m = Model('hermes', size=2048, scale=5, cell=(1.4, 1.0), ao=14, ground=None, loose=True, cellsz=.3, grime=.4, streak=0)
    # spine along Z, nose at +Z. ~120 m.
    with m.at(rx=90):  # local +Y -> +Z
        m.lathe([(0, -50), (3, -50), (4, -46), (4, -30), (3, -28), (3, 30), (5.5, 33), (6, 36), (6, 46), (4.5, 52), (2.2, 56), (1.6, 57), (1.6, 59), (0, 59)], mat='hull', n=32,
                mats=['dark', 'dark', 'grey', 'dark', 'hull', 'hull', 'white', 'hull', 'white', 'hull', 'grey', 'grey', 'dark'])
        for y in range(-26, 30, 7): m.torus(3.1, .3, (0, y, 0), 'grey', 24, 6)
        for y in (36, 41, 46): m.torus(6.05, .25, (0, y, 0), 'grey' if y != 41 else 'orange', 32, 6)
        m.lathe([(5.75, 47.2), (5.45, 48.4)], mat='glass', n=32, cap=False)
        # engine cluster
        m.lathe([(0, -54), (7, -54), (7.5, -52), (5, -49), (0, -49)], mat='gun', n=32)
        for i in range(7):
            a = i / 6 * TAU; x, z = (0, 0) if i == 6 else (4.6 * math.cos(a), 4.6 * math.sin(a))
            m.lathe([(1.9, -58), (2.1, -57.5), (1.8, -54)], (x, 0, z), 'nozzle', 20, cap=False); m.cyl(1.85, .2, (x, -57.6, z), 'ion', 20)
        # tanks
        for i in range(6):
            with m.at(ry=i * 60):
                m.ball(3.2, (7, -40, 0), 'silver' if i % 2 else 'gold', 16, s=(1, 1.5, 1)); m.rod((4, -40, 0), (5, -40, 0), .5, 'steel')
        for i in range(4):
            with m.at(ry=i * 90 + 45): m.ball(2.4, (5.2, 24, 0), 'white', 14, s=(1, 1.8, 1))
        m.cyl(4.5, 8, (0, 0, 0), 'grey', 24, bev=.5)
    m.mark('val', (0, 0, 59)); m.mark('dock', (0, 6.5, 41)); m.mark('lock2', (6.2, 0, 39)); m.mark('engines', (0, 0, -58))
    m.cyl(1.8, 2, (0, 6.5, 41), 'grey', 20, bev=.2); m.torus(1.6, .25, (0, 7.6, 41), 'steel', 20, 6)
    m.box((2, 3.4, 3.4), (6.3, 0, 39), 'white', .3); m.box((.2, 2.4, 2.4), (7.3, 0, 39), 'black', .05)
    m.greeble(8, 3, 11, at=(-5.9, 0, 41), rot=(0, -90, 0), n=14, depth=.8)
    # radiators and arrays
    def wing(s):
        m.truss((4, 0, -34), (16, 0, -34), 1.0, 'steel', .15)
        for k in range(4): m.box((5.5, .2, 14), (19 + k * 6, 0, -34), 'rad', .05)
        m.rod((16, 0, -34), (42, 0, -34), .3, 'steel')
        m.truss((3, 0, -14), (12, 0, -14), .8, 'steel', .12)
        m.rod((12, 0, -14), (52, 0, -14), .25, 'gun')
        for k in range(5):
            for d in (-1, 1):
                m.box((7.4, .15, 8), (16 + k * 8, 0, -14 + d * 4.6), 'gun', .03); m.box((7.1, .2, 7.7), (16 + k * 8, 0, -14 + d * 4.6), 'solar', 0)
        m.box((3, 3, 10), (4.2, 0, 12), 'white', .6, seg=2); m.greeble(8, 2, 20 + s, at=(5.7, 0, 12), rot=(0, 90, 0), n=10, depth=.5)
    m.both(wing)
    with m.at(0, 3, 24):
        m.rod((0, 0, 0), (0, 5, 0), .3, 'steel')
        with m.at(0, 5, 0, rx=30): m.lathe([(0, 0), (2, .3), (4, 1.4), (3.9, 1.5), (2, .45), (0, .2)], mat='white', n=24, cap=False); m.rod((0, 0, 0), (0, 3, 0), .1, 'steel')
    # gravity ring
    with m.part('ring', (0, 0, 0)):
        m.torus(26, 3.0, (0, 0, 0), 'hull', 72, 14, axis='z')
        for i in range(24):
            with m.at(rz=i * 15): m.torus(3.15, .3, (26, 0, 0), 'orange' if i % 6 == 0 else 'grey', 14, 5)
        for i in range(4):
            with m.at(rz=i * 90):
                m.rod((4, 0, 0), (24, 0, 0), 1.3, 'white', 12)
                for d in (-1, 1): m.rod((4, 0, d * 3.5), (22, 0, d * 1.5), .2, 'steel', 6)
                m.box((8, 9, 8), (26, 0, 0), 'white', 1.2, seg=2); m.box((.3, 5, 3), (30.05, 0, 0), 'glass', .1)
                m.box((6, .4, 8.3), (26, 0, 0), 'dark', .1)
    return m


def probe():
    m = Model('probe', size=1024, scale=1.2, ao=2, ground=None, cellsz=.3)
    with m.at(rx=90):
        m.lathe([(0, -3), (1.6, -3), (2, -2.5), (2, 1.5), (1.2, 2.8), (.8, 3), (.8, 3.4), (0, 3.4)], mat='hull', n=24, mats=['dark', 'gold', 'gold', 'white', 'white', 'grey', 'dark'])
        m.lathe([(2.02, -.5), (2.02, 0)], mat='red', n=24, cap=False)
        for i in range(3):
            with m.at(ry=i * 120): m.rod((.6, 3.4, 0), (0, 4.8, 0), .05, 'steel')
        m.ball(.12, (0, 4.8, 0), 'steel', 8)
        for i in range(4):
            with m.at(ry=45 + i * 90): m.box((.4, .5, .4), (2.05, 1, 0), 'grey', .05); m.box((.4, .5, .4), (2.05, -2, 0), 'grey', .05)
    with m.at(rx=90): engine(m, (0, -4.2, 0), .7, 1.2)
    for s in (-1, 1):
        m.rod((s * 2, 0, -1), (s * 3, 0, -1), .06, 'steel')
        for k in range(3): m.box((1.9, .06, 2.2), (s * (4 + k * 2), 0, -1), 'solar', .01)
    return m


def booster():
    """Heavy launcher for the Earth pad, ~60 m, with a service tower."""
    m = Model('booster', size=2048, scale=4, cell=(1.5, 1.2), ao=8, loose=True, grime=.4)
    with m.part('rocket', (0, 4, 0)), m.at(0, 4, 0):
        m.lathe([(2.5, 2), (2.6, 3), (2.6, 30), (2.6, 34), (2.6, 44), (2.9, 46), (2.9, 54), (2.4, 58), (1.4, 61.5), (.4, 63.5), (0, 63.8)], mat='white', n=32,
                mats=['dark', 'orange', 'dark', 'white', 'white', 'hull', 'hull', 'hull', 'white', 'white'])
        for s in (-1, 1):
            m.lathe([(1.3, 2), (1.5, 3), (1.5, 26), (1.1, 29), (.3, 31.5), (0, 31.8)], (s * 4.3, 0, 0), 'white', 20, mats=['dark', 'white', 'white', 'white', 'dark'])
            engine(m, (s * 4.3, 0, 0), 1.2, 2.2); m.box((.8, .6, .6), (s * 2.8, 20, 0), 'steel', .05); m.box((.8, .6, .6), (s * 2.8, 6, 0), 'steel', .05)
        engine(m, (0, 0, 0), 1.8, 2.4)
        m.tube([(0, 4, 2.7), (0, 40, 2.7)], .15, 'grey', 6)
    m.box((30, 4, 24), (0, 2, 0), 'concrete', .3); m.box((10, .2, 8), (0, 4.05, 0), 'black', 0)
    with m.at(0, 4, -11):
        for x in (-4, 4):
            for z in (-4, 4): m.box((.8, 66, .8), (x, 33, z), 'red', .05)
        with m.detail(.3):
            for k in range(11):
                y = k * 6
                for (a, b) in (((-4, -4), (4, -4)), ((4, -4), (4, 4)), ((4, 4), (-4, 4)), ((-4, 4), (-4, -4))):
                    m.beam((a[0], y + 6, a[1]), (b[0], y + 6, b[1]), .4, .4, 'grey', 0); m.beam((a[0], y, a[1]), (b[0], y + 6, b[1]), .25, .25, 'grey', 0)
                if k % 2: m.box((8.5, .3, 8.5), (0, y, 0), 'floor', 0)
        for y in (24, 40, 52): m.box((2, 1.5, 5), (0, y, 6.2), 'white', .1)
        m.rod((0, 66, 0), (0, 80, 0), .3, 'white'); m.ball(.5, (0, 80, 0), 'lampr', 8)
    return m


ALL = ['rover', 'trailer', 'hab', 'habdown', 'lockbox', 'mav', 'mavtop', 'mdv', 'pathfinder', 'lander', 'sojourner', 'solar', 'tent', 'rtg', 'flag', 'hermes', 'probe', 'booster']
