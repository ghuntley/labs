"""The General Assembly hall: gilded wall, ribbed timber flanks, coffered ceiling around a dome,
green marble rostrum and delegates' desks. Built in place; the rostrum stands at -z.
  blender -b --python hall.py -- [preview]"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from craft import *

kit.SCALE.update(rooms_leaf=4.0, rooms_verde=2.5, rooms_slats=2.4, rooms_teak=1.6, rooms_walnut=1.6, rooms_carpet=2.0, rooms_gilt=1)
kit.SHARP |= {'rooms_slats'}
GOLD, CEIL = '#e0b860', '#b8ab98'
H = 15.0


def setup(A):
    A.surface('rooms_gilt', kind='custom', tile=True); A.surface('rooms_hallscreen', kind='custom')
    A.surface('rooms_emblem', map='emblem.webp', nrm='emblem_n.webp', orm='emblem_o.webp', emit='emblem.webp', emitK=0.25, alpha=0.5)
    A.surface('rooms_insignia', map='insignia.webp', nrm='insignia_n.webp', orm='insignia_o.webp', emit='insignia.webp', emitK=0.35, alpha=0.5)


def wall_z(x, y):
    """The gilded wall bows gently and leans out over the rostrum."""
    return -18.6 + 0.012 * x * x + 0.10 * y


def flank(s, t):
    """Plan of one side wall, from beside the gilded wall (t=0) to the back corner (t=1)."""
    pts = np.array([(7.5, -18.2), (11, -17.6), (14.5, -14.5), (16.6, -9), (17.6, 0), (17.8, 10), (17.8, 19.8)])
    p = geo.spline(pts, 200); i = t * 199; k = min(int(i), 198); q = p[k] + (p[k + 1] - p[k]) * (i - k)
    return np.array([s * q[0], q[1]])


@model('hall')
def rooms_hall(m):
    m.bake = dict(ground=False, dist=4, rays=10)
    C = (0, 6, 2)
    # floor
    face(m, (-18, 0, 20), (18, 0, 20), (18, 0, -20), (-18, 0, -20), 'rooms_carpet', '#56685e', (12, 12), toward=(0, 5, 0))
    face(m, (-1.3, .012, 20), (1.3, .012, 20), (1.3, .012, -11), (-1.3, .012, -11), 'rooms_carpet', '#6e3a30', (1, 10), toward=(0, 5, 0))
    for s in (-1, 1): face(m, (s * 1.3, .014, 20), (s * 1.42, .014, 20), (s * 1.42, .014, -11), (s * 1.3, .014, -11), 'rooms_carpet', '#b89a58', (1, 10), toward=(0, 5, 0))

    # gilded wall, narrowing as it rises
    u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(0, 1, 17), indexing='ij')
    y = v * (H + .5); x = u * (8.2 - 1.6 * v)
    sheet(m, np.stack([x, y, wall_z(x, y)], -1), 'rooms_leaf', '#ffffff', C)
    for s in (-1, 1):  # its bronze edges
        pts = [(s * (8.2 - 1.6 * t), t * (H + .5), wall_z(8.2 - 1.6 * t, t * (H + .5)) + .05) for t in np.linspace(0, 1, 12)]
        m.tube(pts, .16, 'rooms_gilt', GOLD, 8)
    # mount for the emblem
    ez = wall_z(0, 9.2)
    with m((0, 9.2, ez + .12), (math.degrees(math.atan(.1)), 0, 0)):
        m.lathe([(3.25, -.3), (3.25, .05), (3.15, .14), (3.0, .14), (2.95, .08)], mat='rooms_gilt', col=GOLD, seg=64, rot=(90, 0, 0))

    for s in (-1, 1):
        N = 60; ts = np.linspace(0, 1, N + 1); path = [flank(s, t) for t in ts]
        if s < 0: path = path[::-1]
        # travelling from the front to the back on +x, (-dz, dx) points to -x: inward
        extrude(m, path, [(0, 0), (0, H + .5)], 'rooms_slats', '#c8a888')
        extrude(m, path, [(.12, 0), (.12, 1.1), (.16, 1.15), (.16, 1.25), (0, 1.3)], 'rooms_walnut', '#c0a890')
        # gallery of interpreters' booths
        g = [flank(s, t) for t in np.linspace(.42, 1, 31)]
        if s < 0: g = g[::-1]
        extrude(m, g, [(0, 5.2), (1.0, 5.6), (1.1, 5.7), (1.1, 6.6), (1.0, 6.7), (.5, 6.7)], 'rooms_walnut', '#d0b8a0')
        extrude(m, g, [(.5, 6.7), (.75, 8.6)], 'gloss', '#1c2024')
        extrude(m, g, [(.75, 8.6), (1.1, 8.6), (1.1, 9.0), (0, 9.4)], 'rooms_walnut', '#d0b8a0')
        extrude(m, g, [(1.11, 5.75), (1.11, 5.82)], 'rooms_gilt', GOLD)
        extrude(m, g, [(.6, 5.43), (.9, 5.55)], 'glow', '#806040')
        for i in range(0, 30, 2):
            a, b = np.array(g[i]), np.array(g[i + 1]); d = norm(b - a); o = np.array([-d[1], d[0]])
            p, q = a + o * .5, a + o * .77; m.tube([(p[0], 6.7, p[1]), (q[0], 8.6, q[1])], .05, 'rooms_walnut', '#806050', 4, caps=False)
            if i % 4 == 0:
                c, e = np.array(g[i]) + d * .3, np.array(g[i + 2]) - d * .3; at = lambda p, k, y: (p[0] + o[0] * k, y, p[1] + o[1] * k)
                face(m, at(c, .68, 7.9), at(e, .68, 7.9), at(e, .73, 8.3), at(c, .73, 8.3), 'glow', '#3a2c20', toward=C)
        # tall fins fanning out beside the gilded wall
        for i in range(16):
            t = .01 + i * .026; a = flank(s, t); b = flank(s, t + .005); d = norm(b - a); o = np.array([-d[1], d[0]]) * s
            ang = math.degrees(math.atan2(o[0], o[1])); dep = 1.3 - i * .05
            c = a + o * dep / 2
            m.box((c[0], H / 2, c[1]), (.22, H, dep), 'rooms_teak', '#e0c0a0', .03, rot=(0, ang, 0))
            if i % 3 == 1:
                c2 = flank(s, t + .013) + o * .08; m.box((c2[0], 7.5, c2[1]), (.12, 11, .08), 'glow', '#a07848', rot=(0, ang, 0))
        # pilasters along the rear walls
        for i in range(8):
            t = .45 + i * .075; a = flank(s, min(t, .99)); b = flank(s, min(t, .99) + .005); d = norm(b - a); o = np.array([-d[1], d[0]]) * s
            ang = math.degrees(math.atan2(o[0], o[1]))
            for y0, y1 in ((0, 5.4), (9.2, H)):
                c = a + o * .25; m.box((c[0], (y0 + y1) / 2, c[1]), (.7, y1 - y0, .5), 'rooms_walnut', '#d8c0a8', .04, rot=(0, ang, 0))
            c = a + o * .53; m.box((c[0], 3.2, c[1]), (.14, 1.6, .08), 'glow', '#c09060', rot=(0, ang, 0))

    # rear wall with doors and an upper gallery
    face(m, (18, 0, 19.8), (-18, 0, 19.8), (-18, H, 19.8), (18, H, 19.8), 'rooms_slats', '#b09878', (8, 4), toward=C)
    m.box((0, 7, 18.6), (35, 1.4, 2.6), 'rooms_walnut', '#c0a890', .05)
    m.box((0, 7.6, 17.28), (35, .08, .06), 'rooms_gilt', GOLD)
    for x in (-10, 0, 10):
        with m((x, 0, 19.75), (0, 180, 0)):
            frame(m, (0, 1.8, 0), 3.2, 3.6, mould(.3, .2, 'step'), 'rooms_gilt', GOLD)
            for s in (-1, 1): panelled(m, (s * .8, 1.8, .02), 1.6, 3.6, 1, 3, .15, .04, 'rooms_walnut', '#e0c8b0')

    # ceiling: a field of coffers around the opening of the dome
    R0, cz = 9.5, 1.0
    def outer(a):
        dx, dz = math.sin(a), math.cos(a); k = min(18 / max(abs(dx), 1e-6), (20 - cz if dz > 0 else 20 + cz) / max(abs(dz), 1e-6)); return k
    A_ = np.linspace(0, 2 * np.pi, 97)
    rings = np.linspace(0, 1, 7)
    P = np.zeros((97, 7, 3))
    for i, a in enumerate(A_):
        k = outer(a)
        for j, t in enumerate(rings):
            r = R0 + (k - R0) * t; P[i, j] = (math.sin(a) * r, H - 1.2 * t * t, cz + math.cos(a) * r)
    sheet(m, P, 'plaster', CEIL, (0, 0, cz))
    for j in range(1, 6):  # concentric beams
        m.tube([tuple(P[i, j] - [0, .15, 0]) for i in range(97)], .22, 'plaster', '#cfc4b0', 6, caps=False)
    for i in range(0, 96, 4):
        m.tube([tuple(P[i, j] - [0, .15, 0]) for j in range(7)], .18, 'plaster', '#cfc4b0', 6, caps=False)
    for i in range(2, 96, 4):
        for j in range(0, 5):
            c = (P[i, j] + P[i, j + 1]) / 2
            m.cyl((c[0], c[1] - .08, c[2]), .28, .1, 'glow', '#a08868', 10)
    # the drum and lip of the dome
    m.lathe([(R0 + .6, H - .5), (R0 + .1, H - .5), (R0 - .1, H - .3), (R0 - .1, H + .6), (R0 + .4, H + .6)][::-1], (0, 0, cz), 'plaster', '#d8ccb8', 64)
    m.lathe([(R0 - .12, H - .1), (R0 - .12, H + .15)][::-1], (0, 0, cz), 'glow', '#c8a070', 64)
    ring(m, (0, H - .52, cz), R0 + .35, .08, 'rooms_gilt', GOLD, 64, 6)

    # rostrum
    G = 'rooms_verde'
    m.slab(-7, 0, -19, 7, 1.0, -11.5, G, '#ffffff', .03)
    m.slab(-7.05, .9, -11.56, 7.05, 1.02, -11.44, 'rooms_gilt', GOLD, .02)
    m.slab(-6.9, 0, -11.52, 6.9, .12, -11.46, 'plain', '#101010')
    for i in range(1, 7):
        m.box((-7 + i * 2, .5, -11.495), (.03, .7, .02), 'rooms_gilt', GOLD)
    for s in (-1, 1):
        for k in range(4):
            x0 = 7 + k * .36; m.slab(s * x0, 0, -13.6, s * (x0 + .36), .8 - k * .2, -11.6, G, '#e8e8e8', .015)
        m.tube([(s * 7, 1.95, -13.55), (s * 8.5, 1.15, -13.55)], .03, 'rooms_gilt', GOLD, 6)
        for xx, yy in ((7.05, 1.0), (8.4, .2)): m.tube([(s * xx, yy, -13.55), (s * xx, yy + .95, -13.55)], .025, 'rooms_gilt', GOLD, 6)
    # the presiding desk
    m.slab(-4.2, 1.0, -15.6, 4.2, 2.15, -14.6, G, '#ffffff', .03)
    m.slab(-4.35, 2.15, -15.7, 4.35, 2.25, -14.5, 'rooms_walnut', '#ffffff', .02)
    m.slab(-4.22, 1.95, -14.62, 4.22, 2.0, -14.58, 'rooms_gilt', GOLD)
    m.slab(-4.0, 1.0, -14.62, 4.0, 1.1, -14.55, 'plain', '#141414')
    for x in (-2.6, 0, 2.6):
        with m((x, 1.0, -16.3)):
            soft(m, (0, .5, 0), (.7, .14, .6), 'leather', '#3a4a44', .05, .02); soft(m, (0, 1.05, -.3), (.7, 1.1, .14), 'leather', '#3a4a44', .06, .03)
            m.cyl((0, 0, 0), .05, .45, 'steel', '#888888', 8)
        m.tube([(x, 2.25, -15.2), (x, 2.45, -15.3), (x, 2.5, -15.45)], .012, 'plain', '#151515', 5)
    # screens flanking the wall
    for s in (-1, 1):
        with m((s * 11.3, 8.2, -15.6), (0, -s * 32, 0)):
            m.box((0, 0, 0), (5.4, 3.3, .3), 'plain', '#18181a', .05)
            m.quad((0, 0, .16), 5.0, 2.9, 'rooms_hallscreen')


@model('hall')
def rooms_emblem(m):
    m.bake = dict(ground=False, rays=1)
    with m((0, 9.2, wall_z(0, 9.2) + .12), (math.degrees(math.atan(.1)), 0, 0)): disc(m, (0, 0, .1), 3.0, 'rooms_emblem', n=64)


@model('hall')
def rooms_insignia(m):
    m.bake = dict(ground=False, rays=1)
    with m((0, 9.2, wall_z(0, 9.2) + .12), (math.degrees(math.atan(.1)), 0, 0)): disc(m, (0, 0, .1), 3.0, 'rooms_insignia', n=64)


@model('hall')
def lectern(m):
    G = 'rooms_verde'
    m.box((0, .05, 0), (.9, .1, .6), 'plain', '#141414')
    m.prism([(-.36, .1), (.36, .1), (.5, 1.08), (-.5, 1.08)], .5, G, '#ffffff', bev=.02)
    m.box((0, 1.12, -.02), (1.1, .07, .66), 'rooms_walnut', '#ffffff', .02, rot=(-8, 0, 0))
    m.box((0, 1.0, .255), (.96, .04, .02), 'rooms_gilt', GOLD)
    disc(m, (0, .62, .256), .2, 'rooms_emblem', n=32); ring(m, (0, .62, .26), .21, .015, 'rooms_gilt', GOLD, 32, 6, (90, 0, 0))
    for s in (-1, 1): m.tube([(s * .2, 1.15, .15), (s * .2, 1.4, .12), (s * .14, 1.48, -.05)], .01, 'plain', '#151515', 5, n=6); m.ball((s * .14, 1.48, -.06), .02, 'plain', '#151515', 6)


def desk_row(m, lite=False):
    """A curved row of six delegates' desks, 8 m wide, facing -z."""
    R = 12; a0, a1 = -.36, .36
    path = arc(0, -R, R, a0, a1, 12 if lite else 18)  # travelling +x, out = +z (toward the sitter)
    extrude(m, path, [(-.25, 0), (-.25, .74), (-.28, .76), (-.28, .8), (.3, .8), (.32, .78), (.3, .75), (-.15, .75), (-.15, 0)], 'rooms_teak', '#f0dcc8')
    extrude(m, path, [(.0, .802), (.26, .802)][::-1], 'leather', '#4a5a50')
    extrude(m, path, [(-.255, 0), (-.255, .1)], 'plain', '#1a1a1a')
    for a, sg in ((a0, -1), (a1, 1)):
        with m((math.sin(a) * R, 0, math.cos(a) * R - R), (0, math.degrees(a), 0)): m.box((0, .4, .02), (.05, .8, .58), 'rooms_walnut', '#ffffff')
    for i in range(6):
        a = (i - 2.5) * .12
        with m((math.sin(a) * R, 0, math.cos(a) * R - R), (0, math.degrees(a), 0)):
            m.box((0, .86, -.18), (.5, .12, .03), 'plain', '#e8e4d8', rot=(-10, 0, 0))
            if not lite:
                m.box((.4, .82, .1), (.16, .04, .12), 'plain', '#222428')
                m.tube([(.4, .83, .08), (.4, 1.0, .1), (.36, 1.06, .25)], .008, 'plain', '#151515', 4, caps=False)
                m.box((-.3, .806, .12), (.21, .008, .29), 'plain', '#f0f0ea', rot=(0, 8, 0))
                if i < 5: m.box((.72, .45, -.26), (.03, .6, .03), 'rooms_walnut', '#ffffff')
            with m((0, 0, .8), (0, 180, 0)):
                if lite:
                    m.box((0, .45, 0), (.52, .1, .5), 'leather', '#b89a78'); m.box((0, .82, -.26), (.5, .62, .1), 'leather', '#b89a78'); m.box((0, .2, 0), (.08, .4, .08), 'steel', '#555555')
                else:
                    m.box((0, .45, 0), (.54, .12, .52), 'leather', '#a89480', .04, seg=2)
                    m.box((0, .84, -.27), (.52, .66, .11), 'leather', '#a89480', .04, rot=(-8, 0, 0), seg=2)
                    for s in (-1, 1): m.box((s * .29, .64, -.02), (.06, .05, .4), 'rooms_walnut', '#ffffff'); m.box((s * .29, .54, .1), (.03, .18, .03), 'steel', '#777777')
                    m.cyl((0, .05, 0), .03, .36, 'steel', '#888888', 6, caps=False)
                    for k in range(4):
                        b = k * 1.5708 + .78; m.tube([(0, .08, 0), (math.cos(b) * .28, .03, math.sin(b) * .28)], .02, 'steel', '#777777', 4, caps=False)


@model('hall')
def seats(m): m.lod = 'rooms_seats_lo'; m.bake = dict(dist=.6); desk_row(m)


@model('hall')
def rooms_seats_lo(m): m.bake = dict(dist=.6, rays=6); desk_row(m, True)


build('rooms', setup)
