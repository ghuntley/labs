"""Interior fittings and hand props. Each kit packs many props into one atlas; every prop is a part."""
import math, contextlib
import numpy as np
from kit import Model, T, R, S, rrect, superellipse, TAU


class Kit(Model):
    def __init__(self, name, gap=6, **cfg):
        super().__init__(name, **cfg); self.i = 0; self.gap = gap

    @contextlib.contextmanager
    def prop(self, name):
        x, z = (self.i % 6) * self.gap, (self.i // 6) * self.gap; self.i += 1
        with self.at(x, 0, z), self.part(name): yield self


def screen(m, w, h, at, rot=(0, 0, 0), mat='screen'):
    with m.at(*at, *rot):
        m.box((w + .04, h + .04, .04), (0, 0, 0), 'dark', .01); m.box((w, h, .01), (0, 0, .02), mat, 0)


def rack(m, w, h, d, seed, body='inner', kind=0):
    rng = np.random.default_rng(seed)
    m.box((w, h, d), (0, h / 2, 0), body, .03)
    m.box((w + .02, .1, d + .02), (0, .05, 0), 'dark', .01)
    y = .15; z = d / 2
    while y < h - .25:
        u = float(rng.choice([.2, .3, .4])); u = min(u, h - .05 - y)
        if u < .12: break
        t = rng.integers(5) if kind == 0 else (kind + int(y * 10)) % 5
        c = y + u / 2
        m.box((w - .08, u - .02, .03), (0, c, z), 'inner2' if t % 2 else 'white', .008)
        if t == 0: screen(m, w * .5, u * .6, (-w * .12, c, z + .02), mat='screen' if seed % 2 else 'screen2'); [m.box((.03, .03, .02), (w * .3, c - .06 + i * .06, z + .02), ('lampg', 'lampr', 'lamp')[i], 0) for i in range(3 if u > .2 else 1)]
        elif t == 1: [m.box((w * .7, .015, .02), (0, y + .05 + i * (u - .1) / 6, z + .02), 'dark', 0) for i in range(7)]
        elif t == 2:
            for i in range(3): m.cyl(.045, .03, ((i - 1) * w * .27, c, z + .03), 'steel', 12, axis='z'); m.cyl(.035, .035, ((i - 1) * w * .27, c, z + .032), 'white' if i != 1 else 'black', 12, axis='z')
        elif t == 3: m.box((w * .4, .025, .04), (0, c, z + .04), 'steel', .005); m.box((.12, .05, .01), (-w * .3, c + u * .25, z + .02), ('yellow', 'red', 'blue', 'orange')[seed % 4], 0)
        else: m.greeble(w * .8, u * .8, seed * 7 + int(y * 100), ('steel', 'dark', 'blue', 'red'), .04, 8, (0, c, z + .015))
        y += u
    for s in (-1, 1): m.rod((s * (w / 2 - .02), .3, z + .06), (s * (w / 2 - .02), h - .3, z + .06), .012, 'steel', 6)


def habkit():
    m = Kit('habkit', size=2048, ao=.6, bevel=.012, scale=.5, cell=(1.2, .8), grime=.5, streak=.2, loose=False)
    with m.prop('oxygenator'):
        rack(m, 1.1, 2.0, .7, 3)
        for s in (-1, 1):
            m.cyl(.2, 1.5, (s * .78, .95, 0), 'alu', 18, bev=.12); m.cyl(.205, .1, (s * .78, 1.2, 0), 'blue', 18)
            m.tube([(s * .78, 1.7, 0), (s * .78, 2.15, 0), (s * .3, 2.2, 0), (s * .3, 2.0, 0)], .04, 'copper', 8)
        m.box((.8, .25, .5), (0, 2.12, -.05), 'inner2', .03)
    with m.prop('regulator'):
        rack(m, 1.3, 1.9, .7, 8, 'white')
        m.cyl(.32, .12, (0, 2.0, 0), 'dark', 20); m.cyl(.28, .5, (0, 2.3, 0), 'silver', 16)
        for i in range(5): m.tube([(-.5 + i * .25, 1.9, .2), (-.5 + i * .25, 2.3, .25), (-.2 + i * .1, 2.6, 0)], .025, 'rubber' if i % 2 else 'steel', 6)
        m.box((.5, .5, .06), (0, .55, .4), 'dark', .02)
        for i in range(8): m.box((.44, .02, .03), (0, .36 + i * .055, .44), 'steel', 0)
    with m.prop('reclaimer'):
        rack(m, .9, 1.8, .65, 5, 'inner')
        for i, c in enumerate(('blue', 'white', 'blue')):
            h = 1.1 - i * .2; x = .62 + i * .27
            m.cyl(.12, h, (x, .1 + h / 2, 0), c, 14, bev=.05)
            m.tube([(x, .1 + h, 0), (x, 1.6, 0), (.4, 1.65, 0)], .02, 'steel', 6)
        m.box((.9, .1, .5), (.85, .05, 0), 'dark', .01)
        m.cyl(.05, .2, (-.3, 1.0, .45), 'steel', 8, axis='z')
    with m.prop('console'):
        m.box((1.8, .06, .8), (0, .78, 0), 'white', .02); m.box((1.7, .7, .5), (0, .4, -.12), 'inner2', .02)
        m.box((1.8, .9, .08), (0, 1.25, -.36), 'inner', .02)
        for i in (-1, 0, 1): screen(m, .52, .34, (i * .58, 1.3, -.28 + abs(i) * .08), (0, -i * 18, 0), 'screen2' if i == 1 else 'screen')
        m.box((.5, .025, .18), (0, .825, .12), 'dark', .005); m.box((.4, .04, .25), (.6, .83, .1), 'grey', .01)
        m.greeble(.36, .2, 4, ('red', 'lampg', 'yellow', 'dark'), .02, 10, (.6, .85, .1), (-90, 0, 0))
        m.box((1.6, .03, .05), (0, 1.68, -.3), 'lampc', 0)
    with m.prop('chair'):
        m.cyl(.25, .03, (0, .03, 0), 'dark', 5); m.cyl(.03, .42, (0, .24, 0), 'steel', 8)
        m.box((.48, .08, .46), (0, .48, 0), 'clothg', .035, seg=2); m.box((.44, .55, .07), (0, .85, -.24), 'clothg', .03, seg=2, rot=(-8, 0, 0)); m.box((.06, .3, .04), (0, .6, -.25), 'dark', .01)
    with m.prop('stool'):
        m.cyl(.18, .06, (0, .62, 0), 'clotho', 16, bev=.02); m.cyl(.025, .6, (0, .3, 0), 'steel', 8); m.cyl(.18, .02, (0, .01, 0), 'steel', 16); m.torus(.14, .012, (0, .25, 0), 'steel', 16, 5)
    with m.prop('bunk'):
        for x in (-1, 1):
            for z in (-.45, .45): m.rod((x, 0, z), (x, 1.9, z), .025, 'alu')
        for k, y in enumerate((.45, 1.3)):
            m.box((2.0, .04, .9), (0, y, 0), 'alu', .01)
            m.box((1.9, .12, .82), (0, y + .08, 0), 'bag', .05, seg=2)
            m.surf(lambda u, v, y=y, k=k: (-.95 + u * 1.35, y + .16 + .03 * math.sin(u * 14 + k) * math.sin(v * 5) - .12 * max(0, v - .85) * 6, -.43 + v * .9), 16, 10, 'blanket' if k else 'clotho')
            m.box((.35, .12, .55), (.7, y + .2, 0), 'cloth', .05, seg=2)
            m.box((.3, .03, .04), (.6, y + .5, -.43), 'lamp', 0)
        m.box((2.0, 1.9, .03), (0, .95, -.47), 'canvas2', .01)
        m.ladder((-.6, 0, .5), (-.6, 1.35, .48), .35, 'alu')
    with m.prop('table'):
        m.box((1.8, .05, .9), (0, .9, 0), 'white', .015)
        for x in (-.82, .82):
            for z in (-.38, .38): m.box((.05, .9, .05), (x, .45, z), 'alu', .01)
        m.box((1.7, .03, .8), (0, .25, 0), 'inner2', .01); m.box((.5, .3, .7), (.55, .72, 0), 'inner', .01)
        for i in range(3): m.box((.2, .015, .02), (.55, .62 + i * .1, .36), 'steel', 0)
    with m.prop('med'):
        m.box((1.0, 1.9, .5), (0, .95, 0), 'white', .03)
        m.box((.9, .02, .02), (0, 1.0, .255), 'grey', 0); m.box((.02, 1.7, .02), (0, 1.0, .255), 'grey', 0)
        m.box((.3, .09, .02), (-.23, 1.5, .26), 'red', 0); m.box((.09, .3, .02), (-.23, 1.5, .26), 'red', 0)
        for s in (-1, 1): m.box((.02, .2, .04), (s * .06, 1.1, .27), 'steel', .005)
        screen(m, .3, .22, (.24, 1.45, .26))
        m.cyl(.08, .6, (.62, .4, .1), 'green', 12, bev=.05); m.cyl(.03, .1, (.62, .75, .1), 'steel', 8)
    with m.prop('galley'):
        m.box((1.6, .9, .6), (0, .45, 0), 'inner', .02); m.box((1.64, .04, .64), (0, .92, 0), 'steel', .01)
        for i in range(4): m.box((.37, .7, .02), (-.6 + i * .4, .45, .305), 'white', .008); m.box((.12, .02, .03), (-.6 + i * .4, .72, .32), 'steel', 0)
        m.box((.5, .3, .38), (-.4, 1.09, -.05), 'white', .02); m.box((.32, .2, .01), (-.46, 1.09, .142), 'glass', 0); m.box((.06, .04, .01), (-.22, 1.15, .142), 'lampg', 0)
        m.box((.3, .4, .3), (.45, 1.14, -.1), 'inner2', .02); m.cyl(.04, .1, (.45, .99, .1), 'white', 10)
        m.box((1.6, .5, .35), (0, 1.75, -.12), 'inner', .02); m.box((1.4, .02, .04), (0, 1.49, 0), 'lamp', 0)
    with m.prop('stores'):
        for x in (-.9, .9):
            for z in (-.3, .3): m.box((.04, 2, .04), (x, 1, z), 'alu', .005)
        rng = np.random.default_rng(3)
        for k in range(4):
            y = .1 + k * .5; m.box((1.84, .03, .64), (0, y, 0), 'inner2', .005)
            x = -.85
            while x < .6:
                w = float(rng.uniform(.25, .45)); h = float(rng.uniform(.2, .4))
                m.box((w - .03, h, .5), (x + w / 2, y + .015 + h / 2, 0), str(rng.choice(['bag', 'bag', 'white', 'blue', 'orange', 'grey'])), .03, seg=1)
                m.box((w * .4, .06, .01), (x + w / 2, y + h * .6, .252), 'paper' if k % 2 else 'dark', 0); x += w
    with m.prop('suitrack'):
        m.box((2.2, .05, .6), (0, 2.0, 0), 'alu', .01); m.box((2.2, 2.0, .04), (0, 1.0, -.3), 'inner2', .01)
        for i in range(3):
            x = -.7 + i * .7
            m.box((.4, .55, .26), (x, 1.3, 0), 'cloth', .1, seg=2); m.box((.36, .5, .16), (x, 1.35, -.2), 'white', .04)
            m.ball(.16, (x, 1.75, .02), 'white', 14); m.ball(.13, (x, 1.75, .08), 'visor', 12, s=(1, .8, .8))
            for s in (-1, 1): m.tube([(x + s * .22, 1.5, 0), (x + s * .28, 1.2, .03), (x + s * .27, .95, .08)], .065, 'cloth', 8); m.tube([(x + s * .1, 1.05, 0), (x + s * .11, .6, .02), (x + s * .11, .2, 0)], .085, 'cloth', 8); m.box((.13, .14, .26), (x + s * .11, .1, .05), 'grey', .04)
            m.box((.2, .12, .06), (x, 1.32, .15), 'grey', .01); m.box((.41, .05, .27), (x, 1.45, 0), ('orange', 'blue', 'red')[i], .01)
    with m.prop('tanks'):
        for s, c in ((-1, 'blue'), (1, 'green')):
            m.lathe([(0, .1), (.25, .15), (.35, .35), (.35, 1.5), (.25, 1.7), (.08, 1.78), (0, 1.78)], (s * .42, 0, 0), 'white', 20, smooth=60)
            m.cyl(.355, .15, (s * .42, 1.1, 0), c, 20); m.cyl(.04, .2, (s * .42, 1.85, 0), 'steel', 8); m.torus(.07, .015, (s * .42, 1.95, 0), 'red', 12, 5)
        m.box((1.7, .1, .8), (0, .05, 0), 'dark', .02); m.tube([(-.42, 1.85, 0), (0, 2.1, -.2), (.42, 1.85, 0)], .025, 'steel', 6)
    with m.prop('hatch'):
        m.prism(rrect(1.7, 2.4, .4), .5, (0, 1.2, 0), 'inner', bev=.04)
        m.prism(rrect(1.25, 2.05, .3), .54, (0, 1.15, 0), 'dark', bev=.02); m.prism(rrect(1.1, 1.9, .25), .58, (0, 1.15, 0), 'white', bev=.02)
        m.cyl(.16, .62, (0, 1.6, 0), 'glass', 16, axis='z'); m.torus(.15, .02, (0, 1.1, .36), 'orange', 16, 6, axis='z')
        m.box((.3, .03, .03), (0, 1.1, .36), 'orange', 0); m.box((.03, .3, .03), (0, 1.1, .36), 'orange', 0)
        m.box((.16, .24, .06), (.74, 1.4, .27), 'dark', .01); m.box((.1, .06, .02), (.74, 1.45, .305), 'lampg', 0); m.box((1.0, .08, .05), (0, 2.3, .26), 'hazard', 0)
    with m.prop('rig'):  # the water machine
        m.box((1.4, .05, .8), (0, .85, 0), 'white', .01)
        for x in (-.65, .65):
            for z in (-.35, .35): m.box((.05, .85, .05), (x, .42, z), 'alu', .01)
        m.cyl(.2, .7, (-.95, .45, 0), 'alu', 16, bev=.1); m.cyl(.205, .1, (-.95, .55, 0), 'hazard', 16)
        m.tube([(-.95, .8, 0), (-.8, 1.4, 0), (-.2, 1.35, 0), (0, 1.15, 0)], .015, 'rubber', 6)
        m.lathe([(0, .88), (.1, .9), (.16, 1.0), (.15, 1.0), (0, .92)], mat='copper', n=16, cap=False)
        for x in (-.5, .5):
            for z in (-.3, .3): m.rod((x, .87, z), (x * .3, 1.6, z * .3), .01, 'wood2', 5)
        m.tube([(0, 1.6, 0), (.05, 2.0, 0), (0, 2.5, .05)], .02, 'rubber', 6)
        m.torus(.05, .015, (0, 1.62, 0), 'tape', 10, 5)
    with m.prop('lamp'):
        m.torus(1.6, .04, (0, 0, 0), 'alu', 40, 6); m.torus(1.6, .025, (0, -.04, 0), 'lamp', 40, 5)
        m.ring(6, lambda i: (m.box((.5, .06, .14), (1.6, -.02, 0), 'white', .01, rot=(0, 90, 0)), m.box((.44, .02, .1), (1.6, -.055, 0), 'lamp', 0, rot=(0, 90, 0)), m.rod((1.6, 0, 0), (1.2, 1.2, 0), .008, 'steel', 4)))
    with m.prop('crate'):
        m.box((.8, .55, .55), (0, .275, 0), 'white', .04, seg=2); m.box((.82, .06, .57), (0, .42, 0), 'grey', .01)
        for s in (-1, 1): m.box((.08, .1, .03), (s * .25, .4, .285), 'dark', .005)
        m.box((.25, .1, .01), (0, .22, .278), 'orange', 0)
    with m.prop('bin'):
        m.lathe([(.3, 0), (.36, .7), (.38, .72), (.34, .72), (.3, .1)], mat='blue', n=20); m.cyl(.33, .05, (0, .6, 0), 'regolith', 20)
    return m


def leaf(m, base, yaw, pitch, L, W, droop, mat):
    with m.at(*base, ry=yaw):
        def f(u, v):
            # integrate along an arc
            k = 6; x = y = 0
            for i in range(k):
                aa = math.radians(pitch) - droop * (u * (i + .5) / k); x += math.cos(aa) * L * u / k; y += math.sin(aa) * L * u / k
            w = W * math.sin(math.pi * min(.999, u * .95 + .04)) ** .8
            s = (v - .5) * 2
            return (s * w, y + abs(s) * w * .35, x)
        m.surf(f, 5, 2, mat, flip=True)


def plant(m, seed, h=.55, n=7, dead=False):
    rng = np.random.default_rng(seed)
    for i in range(n):
        a = i / n * 360 + rng.uniform(-20, 20); r = math.radians(a)
        L = h * rng.uniform(.7, 1.1); lean = rng.uniform(.15, .4) * (2 if dead else 1)
        top = (math.sin(r) * L * lean, L * (.35 if dead else .9), math.cos(r) * L * lean)
        mid = (top[0] * .4, top[1] * (.9 if dead else .55), top[2] * .4)
        mt = 'deadleaf' if dead else ('leaf' if i % 2 else 'leaf2')
        m.tube([(0, 0, 0), mid, top], .008, mt, 4, 2, cap=False)
        for k in range(4):
            t = .45 + k * .18; p = tuple(np.array(mid) * (2 - 2 * t) + np.array(top) * (2 * t - 1)) if t > .5 else tuple(np.array(mid) * 2 * t)
            for s in (-1, 1): leaf(m, p, a + s * 60 + rng.uniform(-15, 15), 25 if not dead else -30, h * .3, h * .09, .9 if not dead else 1.2, mt)
        leaf(m, top, a, 30 if not dead else -40, h * .28, h * .09, .8, mt)
        if not dead and i % 3 == 0: m.ball(.018, (top[0], top[1] + .03, top[2]), 'white', 6)


def farmkit():
    m = Kit('farmkit', gap=4, size=1024, ao=.3, edge=False, grime=.2, streak=0, scale=.3, ground=None)
    with m.prop('plantA'): plant(m, 1)
    with m.prop('plantB'): plant(m, 2, .45, 6)
    with m.prop('sprout'): plant(m, 3, .16, 4)
    with m.prop('dead'): plant(m, 4, .5, 6, True)
    rng = np.random.default_rng(5)
    with m.prop('spuds'):
        for i in range(40):
            a = rng.uniform(0, TAU); r = abs(rng.normal(0, .25)); y = max(.04, .3 - r * .6) * rng.uniform(.6, 1)
            m.ball(.05, (r * math.cos(a), y, r * math.sin(a)), 'spud', 8, s=(1.3, .85, 1), rot=(0, rng.uniform(0, 180), rng.uniform(-20, 20)))
    with m.prop('sack'):
        m.ball(.3, (0, .14, 0), 'bag', 12, s=(1.2, .5, .8)); m.ball(.06, (.38, .14, 0), 'bag', 6)
    with m.prop('soilbag'):
        m.box((.5, .3, .35), (0, .15, 0), 'canvas2', .1, seg=2); m.box((.52, .04, .05), (0, .25, 0), 'strap', 0)
    return m


def tools():
    """Hand-held and small field props."""
    m = Kit('tools', gap=5, size=1024, ao=.2, bevel=.005, scale=.25, grime=.4, streak=0, ground=None, dust=0)
    with m.prop('shovel'):
        m.rod((0, -.5, 0), (0, .5, 0), .016, 'alu'); m.box((.12, .03, .03), (0, .52, 0), 'rubber', .01)
        m.prism([(-.09, 0), (.09, 0), (.08, -.18), (0, -.24), (-.08, -.18)], .01, (0, -.48, 0), 'steel', bev=.003)
    with m.prop('broom'):
        m.rod((0, -.7, 0), (0, .6, 0), .015, 'alu'); m.box((.5, .05, .07), (0, -.72, 0), 'orange', .01); m.box((.48, .08, .05), (0, -.78, 0), 'dark', .005)
    with m.prop('drill'):
        m.cyl(.07, .3, (0, .2, 0), 'yellow', 12, bev=.02); m.rod((-.22, .3, 0), (.22, .3, 0), .018, 'rubber'); m.rod((0, -.6, 0), (0, .05, 0), .015, 'steel', 6)
        m.cyl(.04, .1, (0, .02, 0), 'dark', 10)
    with m.prop('wrench'):
        m.box((.03, .25, .012), (0, 0, 0), 'steel', .004); m.torus(.03, .012, (0, .14, 0), 'steel', 10, 5, axis='z', arc=270)
    with m.prop('carry'):
        m.box((.5, .3, .36), (0, 0, 0), 'white', .03); m.box((.52, .05, .38), (0, .1, 0), 'orange', .01)
    with m.prop('canister'):
        m.cyl(.13, .5, (0, 0, 0), 'alu', 14, bev=.08); m.cyl(.133, .08, (0, .05, 0), 'red', 14); m.cyl(.03, .08, (0, .29, 0), 'steel', 8)
    with m.prop('card'):
        m.rod((0, 0, 0), (0, 1.5, 0), .012, 'alu', 5); m.box((.36, .26, .01), (0, 1.5, .015), 'paper', 0)
    with m.prop('debris'):
        rng = np.random.default_rng(9)
        for i in range(14):
            x, z = rng.uniform(-2, 2, 2); k = i % 4
            with m.at(x * .6, 0, z * .6, ry=rng.uniform(0, 360)):
                if k == 0: m.box((.4, .25, .3), (0, .12, 0), 'white', .02, rot=(0, 0, 8))
                elif k == 1: m.box((.7, .02, .4), (0, .05, 0), 'alu', 0, rot=(8, 0, 5))
                elif k == 2: m.cyl(.1, .5, (0, .1, 0), 'blue', 10, axis='x', bev=.04)
                else: m.tube([(-.4, .03, 0), (0, .05, .2), (.4, .03, -.1)], .025, 'rubber', 5)
    with m.prop('strut'):
        m.truss((0, .15, -1.2), (0, .15, 1.2), .15, 'white', .025, 5, 3)
    with m.prop('logger'):
        m.box((.25, .15, .2), (0, .075, 0), 'white', .02); m.box((.1, .05, .01), (0, .09, .1), 'screen', 0); m.rod((.1, .1, 0), (.1, .6, 0), .008, 'dark', 4); m.box((.12, .08, .005), (.16, .56, 0), 'orange', 0)
    with m.prop('cairn'):
        for i, r in enumerate((.3, .24, .18, .12)): m.ball(r, (0, .12 + i * .2 - i * i * .015, 0), 'regolith', 8, s=(1.2, .6, 1), rot=(0, i * 50, 0))
    with m.prop('antenna'):
        m.rod((0, 0, -.6), (0, 0, .6), .012, 'alu', 6, r2=.004)
    with m.prop('junk'):
        rng = np.random.default_rng(12)
        for i in range(16):
            x, z = rng.uniform(-1.3, 1.3, 2); y = .2 + max(0, 1 - math.hypot(x, z)) * .6
            with m.at(x, y, z, rx=rng.uniform(-30, 30), ry=rng.uniform(0, 360), rz=rng.uniform(-30, 30)):
                k = i % 4
                if k == 0: m.box((.6, .9, .12), (0, 0, 0), 'clothg', .04); m.box((.6, .12, .5), (0, -.4, .25), 'clothg', .04)
                elif k == 1: m.box((.8, .5, .1), (0, 0, 0), 'dark', .02); m.box((.5, .3, .02), (0, 0, .06), 'glass', 0)
                elif k == 2: m.cyl(.2, .8, (0, 0, 0), 'alu', 12, bev=.1)
                else: m.box((1.0, .05, .7), (0, 0, 0), 'hull', .01)
    return m


def officekit():
    m = Kit('officekit', size=2048, ao=.6, bevel=.01, scale=.6, grime=.3, streak=0, wear=.2)
    def monitor(at, ry=0, w=.6, mat='screen'):
        with m.at(*at, ry=ry): m.box((.2, .015, .16), (0, .008, 0), 'dark', .005); m.box((.04, .2, .03), (0, .1, -.03), 'dark', .005); screen(m, w, w * .58, (0, .3, 0), mat=mat)
    def ochair(c='leather'):
        for i in range(5):
            with m.at(ry=i * 72): m.box((.3, .03, .05), (.15, .08, 0), 'dark', .01); m.ball(.03, (.3, .03, 0), 'black', 6)
        m.cyl(.03, .35, (0, .27, 0), 'steel', 8); m.box((.52, .1, .5), (0, .47, 0), c, .04, seg=2); m.box((.48, .62, .09), (0, .88, -.26), c, .04, seg=2, rot=(-10, 0, 0))
        for s in (-1, 1): m.box((.06, .03, .3), (s * .28, .68, 0), 'dark', .01); m.box((.03, .2, .04), (s * .28, .57, -.05), 'dark', .005)
    with m.prop('desk'):
        m.box((1.9, .05, .9), (0, .75, 0), 'wood', .01)
        for s in (-1, 1): m.box((.45, .72, .8), (s * .7, .36, 0), 'wood', .01); [m.box((.14, .015, .02), (s * .7, .2 + i * .22, -.41), 'steel', 0) for i in range(3)]
        m.box((1.0, .5, .03), (0, .48, .38), 'wood', .005)
        monitor((.3, .775, .15), 180 + 10); m.box((.3, .02, .22), (-.4, .785, 0), 'blue', .005, rot=(0, 12, 0)); m.box((.22, .03, .3), (-.65, .79, .1), 'paper', 0, rot=(0, -8, 0))
        m.cyl(.04, .1, (.7, .83, -.15), 'white', 12); m.box((.4, .02, .14), (.3, .785, -.15), 'dark', .005)
    with m.prop('ochair'): ochair()
    with m.prop('gchair'): ochair('clothb')
    with m.prop('conf'):
        m.prism(rrect(4.2, 1.5, .6, 6), .06, (0, .75, 0), 'wood', plane='xz', bev=.015)
        for s in (-1, 1): m.box((.15, .72, .8), (s * 1.2, .36, 0), 'dark', .02)
        for i in range(6):
            x = -1.3 + (i % 3) * 1.3; z = .45 if i < 3 else -.45
            m.box((.3, .015, .22), (x, .79, z), 'paper' if i % 2 else 'blue', 0, rot=(0, i * 7, 0)); m.cyl(.035, .11, (x + .3, .835, z * .8), 'white', 10)
        m.cyl(.15, .04, (0, .8, 0), 'dark', 3)
    with m.prop('shelf'):
        m.box((1.6, 2.0, .04), (0, 1, -.18), 'wood', .005)
        for s in (-1, 1): m.box((.04, 2, .4), (s * .8, 1, 0), 'wood', .005)
        rng = np.random.default_rng(2)
        for k in range(5):
            y = .05 + k * .48; m.box((1.6, .03, .4), (0, y, 0), 'wood', .005)
            if k == 4: break
            x = -.75
            while x < .6:
                if rng.random() < .15: x += .2; continue
                w = rng.uniform(.03, .07); h = rng.uniform(.22, .34)
                m.box((w, h, .24), (x + w / 2, y + .015 + h / 2, .02), str(rng.choice(['red', 'blue', 'clothb', 'beige', 'dark', 'wood2', 'green'])), 0); x += w + .004
    with m.prop('sofa'):
        m.box((2.0, .25, .9), (0, .25, 0), 'leather', .06, seg=2); m.box((2.0, .5, .22), (0, .6, -.36), 'leather', .08, seg=2)
        for s in (-1, 1): m.box((.22, .4, .9), (s * .95, .45, 0), 'leather', .08, seg=2); m.box((.82, .14, .66), (s * .42, .43, .08), 'leather', .06, seg=2)
    with m.prop('station'):  # mission control console, operator at +Z
        m.box((2.2, .05, .9), (0, .74, 0), 'plastic', .01); m.box((2.2, .72, .4), (0, .36, -.25), 'inner2', .01)
        m.prism([(-.45, 0), (-.1, 0), (-.2, .25), (-.45, .3)], 2.2, (0, .76, 0), 'inner2', plane='zy')
        for i in (-1, 0, 1): monitor((i * .7, .76, -.05 + abs(i) * .05), -i * 12, .62, 'screen2' if i == 0 else 'screen')
        m.box((.45, .02, .15), (0, .775, .25), 'dark', .005); m.box((.2, .05, .15), (.6, .79, .25), 'grey', .01); m.box((.3, .02, .22), (-.6, .775, .25), 'paper', 0)
        m.box((2.2, .03, .03), (0, .7, .45), 'lampc', 0)
    with m.prop('wall'):  # video wall
        m.box((8.4, 3.6, .2), (0, 1.8, 0), 'black', .02)
        screen(m, 4.0, 2.6, (0, 1.9, .11))
        for s in (-1, 1):
            for k in range(2): screen(m, 1.8, 1.25, (s * 3.1, 1.22 + k * 1.36, .11), mat='screen2' if (k + s) % 2 else 'screen')
    with m.prop('podium'):
        m.prism([(-.35, 0), (.35, 0), (.4, 1.1), (-.4, 1.1)], .45, (0, 0, 0), 'wood', bev=.02); m.box((.9, .05, .6), (0, 1.13, 0), 'wood', .01, rot=(-10, 0, 0))
        m.cyl(.2, .03, (0, .75, .235), 'blue', 24, axis='z'); m.torus(.2, .015, (0, .75, .25), 'gold', 24, 5, axis='z')
        for s in (-1, 1): m.tube([(s * .15, 1.15, .1), (s * .15, 1.35, .05), (s * .08, 1.42, -.1)], .008, 'black', 5)
    with m.prop('flagus'):
        m.cyl(.18, .05, (0, .025, 0), 'gold', 16); m.rod((0, 0, 0), (0, 2.5, 0), .015, 'gold', 6); m.ball(.04, (0, 2.52, 0), 'gold', 8)
        m.surf(lambda u, v: (.02 + u * .5 * (.4 + .6 * v), 2.4 - v * 1.5, .06 * math.sin(u * 12)), 16, 6, 'clothb', thick=.01)
    with m.prop('crt'):  # 90s workstation
        m.box((1.6, .04, .8), (0, .74, 0), 'beige', .01)
        for s in (-1, 1): m.box((.04, .72, .7), (s * .76, .36, 0), 'grey', .005)
        for x in (-.35, .35):
            with m.at(x, .76, -.1, rx=-90): m.box((.42, .42, .38), (0, 0, .22), 'beige', .03, taper=(.7, .7))
            m.box((.34, .27, .01), (x, .99, .112), 'screen' if x < 0 else 'screen2', 0)
        m.box((.45, .03, .16), (0, .775, .25), 'beige', .005); m.box((.2, .45, .45), (.5, .23, 0), 'beige', .01)
        m.cyl(.04, .1, (.65, .81, .2), 'red', 10)
    with m.prop('wboard'):
        m.box((2.0, 1.2, .04), (0, 1.5, 0), 'white', .01); m.box((2.06, .04, .08), (0, .9, .03), 'alu', .005); m.box((2.06, .03, .05), (0, 2.11, 0), 'alu', 0)
        rng = np.random.default_rng(4)
        for i in range(18): m.box((rng.uniform(.1, .5), .015, .005), (rng.uniform(-.8, .7), rng.uniform(1.05, 2.0), .022), str(rng.choice(['blue', 'red', 'black'])), 0)
        for s in (-1, 1): m.rod((s * 1.02, 0, 0), (s * 1.02, 2.1, 0), .02, 'alu'); m.box((.05, .04, .6), (s * 1.02, .03, 0), 'alu', .01)
    with m.prop('newsdesk'):
        m.lathe([(1.3, 0), (1.4, .9), (1.5, .95), (1.5, 1.0), (.9, 1.0), (.9, .95)], mat='white', n=24, arc=120, phase=210, cap=False, mats=['blue', 'lampc', 'white', 'white', 'white'])
        m.lathe([(1.42, .3), (1.45, .7)], mat='screen', n=24, arc=100, phase=220, cap=False)
    with m.prop('tvcam'):
        m.cyl(.05, 1.2, (0, .7, 0), 'dark', 8)
        m.ring(3, lambda i: m.rod((0, .5, 0), (.45, 0, 0), .025, 'dark', 6))
        m.box((.3, .35, .6), (0, 1.5, 0), 'dark', .03); m.cyl(.11, .3, (0, 1.5, .42), 'black', 14, axis='z'); m.cyl(.09, .02, (0, 1.5, .575), 'glass', 14, axis='z'); m.box((.04, .03, .03), (0, 1.69, .2), 'lampr', 0)
    with m.prop('files'):
        m.box((.5, 1.3, .6), (0, .65, 0), 'grey', .01)
        for i in range(4): m.box((.44, .28, .02), (0, .18 + i * .31, .305), 'plastic', .005); m.box((.14, .02, .03), (0, .22 + i * .31, .32), 'steel', 0)
    with m.prop('clutter'):  # Rich Purnell's desk
        m.box((1.6, .04, .8), (0, .74, 0), 'wood2', .01)
        for s in (-1, 1): m.box((.04, .72, .7), (s * .76, .36, 0), 'grey', .005); m.box((.03, 1.4, .9), (s * .82, .7, 0), 'clothg', .01)
        m.box((1.66, 1.4, .03), (0, .7, -.42), 'clothg', .01)
        monitor((0, .76, -.2)); monitor((.55, .76, -.1), -25, .45, 'screen2')
        rng = np.random.default_rng(8)
        for i in range(14): m.box((.21, .01 + rng.uniform(0, .06), .29), (rng.uniform(-.65, .65), .78, rng.uniform(0, .25)), 'paper', 0, rot=(0, rng.uniform(0, 90), 0))
        for i in range(6): m.cyl(.04, .11, (rng.uniform(-.7, .7), .815, rng.uniform(-.1, .3)), 'white', 8)
    return m


def shipkit():
    m = Kit('shipkit', size=2048, ao=.6, bevel=.01, scale=.5, cell=(1.2, .8), grime=.35, streak=0)
    with m.prop('bay'):  # one 2.4 m wall module of the Hermes interior, facing +Z
        m.box((2.4, 2.6, .1), (0, 1.3, -.35), 'inner2', .01)
        for s in (-1, 1): m.box((.12, 2.6, .5), (s * 1.14, 1.3, -.1), 'white', .03)
        with m.at(-.55, .1, -.1): rack(m, 1.0, 2.0, .4, 21, 'white')
        with m.at(.55, .1, -.1):
            for k in range(4):
                m.box((.95, .46, .4), (0, .25 + k * .5, 0), 'bag' if k % 2 else 'inner', .05, seg=2); m.box((.97, .05, .42), (0, .25 + k * .5, 0), 'strap' if k % 2 else 'blue', .005)
        m.box((2.3, .4, .7), (0, 2.45, 0), 'inner', .03, rot=(0, 0, 0)); m.box((1.8, .03, .12), (0, 2.24, .2), 'lampc', 0)
        m.rod((-1.1, 2.15, .3), (1.1, 2.15, .3), .018, 'yellow')
        for i in range(3): m.rod((-1.2, .05, .2 + i * .06), (1.2, .05, .2 + i * .06), .025, ('steel', 'blue', 'red')[i], 6)
    with m.prop('window'):
        m.box((2.4, .8, .3), (0, .4, -.2), 'inner', .03); m.box((2.4, .6, .3), (0, 2.3, -.2), 'inner', .03)
        for s in (-1, 1): m.box((.5, 1.3, .3), (s * .95, 1.4, -.2), 'inner', .03)
        m.torus(.62, .08, (0, 1.4, -.05), 'steel', 32, 8, axis='z')
        for k in range(4):
            with m.at(0, 1.4, -.2, rz=45 + k * 90): m.box((.5, .5, .28), (.72, 0, 0), 'inner', .02)
        m.box((1.8, .03, .1), (0, 2.0, .0), 'lampc', 0)
    with m.prop('helm'):
        m.box((1.6, .7, .6), (0, .35, -.1), 'inner2', .04)
        with m.at(0, .85, 0, rx=-35):
            m.box((1.7, .6, .1), (0, 0, 0), 'white', .03)
            for i in (-1, 0, 1): screen(m, .46, .34, (i * .54, .05, .06), mat='screen2' if i == 0 else 'screen')
            m.greeble(1.5, .08, 5, ('red', 'lampg', 'yellow', 'dark', 'lampc'), .02, 24, (0, -.22, .05))
        for s in (-1, 1): screen(m, .6, .4, (s * .4, 1.5, -.3), (10, -s * 10, 0))
        m.box((.1, .6, .1), (0, 1.2, -.36), 'inner2', .01)
    with m.prop('seat'):
        m.cyl(.06, .4, (0, .2, 0), 'steel', 10); m.cyl(.25, .04, (0, .02, 0), 'dark', 16)
        m.box((.55, .12, .55), (0, .46, 0), 'clothb', .05, seg=2); m.box((.52, .8, .12), (0, .95, -.3), 'clothb', .05, seg=2, rot=(-12, 0, 0)); m.box((.3, .2, .12), (0, 1.45, -.4), 'clothb', .05, seg=2)
        for s in (-1, 1): m.box((.08, .06, .4), (s * .32, .68, 0), 'inner2', .02); m.box((.05, .6, .02), (s * .12, .95, -.23), 'strap', 0, rot=(-12, 0, 0))
    with m.prop('rectable'):
        m.cyl(.8, .05, (0, .78, 0), 'white', 32, bev=.015); m.cyl(.08, .76, (0, .38, 0), 'steel', 12); m.cyl(.4, .04, (0, .02, 0), 'steel', 20)
        m.torus(.8, .02, (0, .78, 0), 'orange', 32, 5)
        for i in range(3):
            with m.at(ry=i * 120 + 20): m.box((.25, .03, .18), (0, .82, .5), 'silver', .01); m.box((.3, .02, .22), (.3, .815, .35), 'dark', .005)
        m.ring(5, lambda i: (m.cyl(.18, .06, (0, .48, 1.15), 'clothb', 16, bev=.02), m.cyl(.03, .46, (0, .23, 1.15), 'steel', 8)))
    with m.prop('bulkhead'):
        for s in (-1, 1): m.box((1.6, 3, .3), (s * 1.6, 1.5, 0), 'inner', .04); m.box((.08, 2.2, .4), (s * .82, 1.1, 0), 'hazard', .01)
        m.box((1.7, .8, .3), (0, 2.6, 0), 'inner', .04); m.box((1.7, .08, .4), (0, 2.2, 0), 'hazard', .01)
        m.box((.5, .1, .05), (0, 2.45, .16), 'lampg', 0)
    with m.prop('spool'):
        m.cyl(.3, .5, (0, 1.2, 0), 'yellow', 20, axis='x'); [m.cyl(.4, .04, (s * .27, 1.2, 0), 'steel', 20, axis='x') for s in (-1, 1)]
        m.box((.8, .1, .5), (0, .8, 0), 'dark', .02); m.box((.1, .8, .1), (0, .4, 0), 'steel', .01)
    with m.prop('dash'):  # rover cockpit
        m.box((2.0, .5, .6), (0, .75, 0), 'inner2', .06, seg=2)
        with m.at(0, 1.08, .12, rx=-40):
            m.box((1.9, .4, .08), (0, 0, 0), 'dark', .02)
            for i in (-1, 0, 1): screen(m, .5, .3, (i * .6, 0, .045), mat='screen2' if i > 0 else 'screen')
        m.box((.3, .5, .7), (0, .45, .5), 'inner2', .03); m.rod((0, .7, .6), (0, .9, .62), .02, 'dark'); m.ball(.035, (0, .92, .62), 'rubber', 8)
        m.greeble(.25, .4, 3, ('red', 'lampg', 'yellow', 'steel'), .02, 12, (0, .7, .35), (-90, 0, 0))
    return m


ALL = ['habkit', 'farmkit', 'tools', 'officekit', 'shipkit']
