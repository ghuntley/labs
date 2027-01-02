"""Sentinel. Head about 2.5 m across, faces +Z, origin at head centre. Tentacles are grown at runtime.
blender -b --python tests/the-matrix/finale/art/sentinel.py"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('sentinel', 13)
k.tex('skin', 'skin', 0.9, box=True)
k.tex('skin2', 'skin', 0.9, tint='#a8b0b8', box=True)
k.tex('rust', 'skin', 0.9, tint='#d8b098', box=True)
k.col('steel', '#5c626a', 'metal'); k.col('black', '#17191c', 'metal'); k.col('dark', '#2c3036', 'metal'); k.col('brass', '#6a5a48', 'metal')
k.glow('eye', '#ff0a14', 3.2); k.glow('laser', '#ff1050', 5)
k.bev = 0.015; k.bev_min = 0.05
k.flat_groups = ('head_lo',)

# head sections: z, halfwidth, y0, y1
HEAD = [(-1.5, 0.35, -0.3, 0.35), (-1.2, 0.75, -0.6, 0.65), (-0.7, 1.05, -0.8, 0.85), (-0.1, 1.2, -0.85, 0.9), (0.45, 1.18, -0.75, 0.82), (0.85, 0.98, -0.55, 0.62), (1.1, 0.65, -0.35, 0.4), (1.22, 0.3, -0.18, 0.2)]
HZ = np.array(HEAD)


def hp(x, y):
    """Front surface depth at (x,y) by marching back from the nose."""
    for z in np.linspace(1.25, -0.2, 200):
        w, y0, y1 = [np.interp(z, HZ[:, 0], HZ[:, i]) for i in (1, 2, 3)]
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        if (abs(x) / w) ** 2.4 + (abs(y - cy) / h) ** 2.4 <= 1: return z
    return -0.2


def eye(x, y, r):
    z = hp(x, y); e = 0.05
    n = norm(np.array([-(hp(x + e, y) - hp(x - e, y)) / (2 * e), -(hp(x, y + e) - hp(x, y - e)) / (2 * e), 1.0]))
    n = norm(n + np.array([0, 0, 0.6]))
    c = np.array([x, y, z])
    k.lathe('dark', [(r * 1.7, -r * 1.2), (r * 1.75, 0), (r * 1.5, r * 0.45), (r * 1.15, r * 0.55), (r * 1.05, r * 0.2), (0, r * 0.1)], c, n=14 if r > 0.08 else 10, axis=n)
    k.lathe('steel', [(r * 1.3, r * 0.5), (r * 1.22, r * 0.62), (r * 1.08, r * 0.55)], c, n=12, axis=n)
    k.lathe('eye', [(r, r * 0.25), (r * 0.9, r * 0.55), (r * 0.55, r * 0.8), (0, r * 0.88)], c, n=12 if r > 0.08 else 8, axis=n, hard=None)
    if r > 0.08:
        # iris ring and clamp lugs on the larger lenses
        k.lathe('black', [(r * .62, r * .74), (r * .56, r * .86), (r * .5, r * .8)], c, n=12, axis=n)
        with k.at(m=T(*c) @ align(n)):
            for i in range(6 if r > .1 else 3):
                with k.at(yaw=i * TAU / (6 if r > .1 else 3)): k.box('steel', (r * 1.55, r * .3, 0), (r * .4, r * .5, r * .3), -1, skip='y')
    eyes.append([round(float(v), 3) for v in (*(c + n * r * 0.9), r)])


eyes = []
with k.part('head'):
    zs = np.linspace(-1.5, 1.22, 14)
    k.hull('skin', [(z, *[np.interp(z, HZ[:, 0], HZ[:, i]) for i in (1, 2, 3)]) for z in zs], n=20, p=2.4, world_uv=False)
    # carapace plates over the crown
    for i in range(6):
        z = -1.25 + i * 0.36
        w, y0, y1 = [np.interp(z + 0.2, HZ[:, 0], HZ[:, j]) for j in (1, 2, 3)]
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        A = np.linspace(0.25, math.pi - 0.25, 11)
        rows = []
        for dz, g in ((-0.05, 1.1), (-0.02, 1.135), (0.05, 1.12), (0.42, 1.0)):
            rows.append([(w * g * math.cos(a), cy + h * g * math.sin(a), z + dz - 0.12 * math.sin(a)) for a in A])
        k.surf('skin2' if i % 2 else 'rust', rows, hard=50, world_uv=False)
        k.surf('dark', [[(w * 0.95 * math.cos(a), cy + h * 0.95 * math.sin(a), z - 0.05 - 0.12 * math.sin(a)) for a in A], rows[0]])
    # dorsal ridge
    k.ext('dark', [(-1.5, 0.3), (-1.0, 0.95), (-0.2, 1.08), (0.5, 0.92), (0.7, 0.7), (-1.2, 0.3)], 0.12, plane='zy', b=0.03)
    # eyes: two great lenses and a constellation of smaller ones
    E = [(0.66, 0.12, 0.15), (0.3, 0.3, 0.085), (0.3, 0.0, 0.07), (0.1, 0.14, 0.05), (0.56, 0.46, 0.06), (0.98, 0.0, 0.065), (0.46, -0.24, 0.05)]
    for x, y, r in E:
        eye(x, y, r); eye(-x, y, r)
    eye(0, 0.42, 0.055); eye(0, -0.1, 0.045)
    # underbody: ribbed thorax and laser emitter
    k.hull('dark', [(-1.1, 0.3, -0.9, -0.4), (-0.5, 0.6, -1.15, -0.5), (0.3, 0.6, -1.1, -0.5), (0.8, 0.35, -0.85, -0.4)], n=12, p=2.5)
    for i in range(7):
        z = -0.9 + i * 0.24; w = 0.62 * math.sin(min(1, (i + 1.5) / 9) * math.pi) + 0.15
        k.tube('steel', [(w * math.cos(a), -0.55 - 0.68 * math.sin(a) * (0.6 + 0.4 * w / 0.77), z + 0.1 * math.sin(a)) for a in np.linspace(0.1, math.pi - 0.1, 9)], 0.035, n=5)
    k.lathe('dark', [(0, 0), (0.26, 0), (0.24, 0.3), (0.16, 0.42), (0.14, 0.6), (0.08, 0.6), (0, 0.55)], (0, -0.95, 0.25), n=12, axis=(0, -1, 0.25))
    k.ball('laser', (0, -1.55, 0.4), 0.09, n=8)
    k.mark('laser', (0, -1.6, 0.42))
    # mandibles
    for s in k.both():
        for (x, y, z, L) in ((0.35, -0.5, 0.8, 0.7), (0.6, -0.55, 0.55, 0.55)):
            pts = spline([(x, y, z), (x * 1.2, y - 0.25, z + L * 0.5), (x * 0.8, y - 0.45, z + L), (x * 0.4, y - 0.5, z + L * 1.05)], 7)
            k.tube('dark', pts, np.linspace(0.08, 0.015, 7), n=6)
        # side gills and cabling
        for i in range(5):
            k.box('black', (1.17 - i * 0.03, -0.25 + i * 0.0, -0.2 - i * 0.16), (0.12, 0.5, 0.07), yaw=0.3)
        for i in range(3):
            k.tube('black' if i % 2 else 'brass', spline([(0.9, 0.5 - i * 0.3, 0.5), (1.28, 0.3 - i * 0.3, 0.0), (1.2, 0.0 - i * 0.25, -0.7), (0.7, -0.1 - i * 0.15, -1.3)], 10), 0.04, n=5)
        # shoulder sockets for the grabber arms
        k.ball('dark', (1.0, -0.35, 0.2), 0.24, n=10)
    # tail collar
    k.lathe('dark', [(0.9, 0), (0.95, 0.15), (0.8, 0.3), (0.7, 0.3), (0.6, 0.6), (0.3, 0.9), (0, 1.0)], (0, 0, -1.0), n=16, axis=(0, 0, -1))
    roots = []
    for ring, (cnt, rad, z, off) in enumerate(((8, 0.85, -0.95, 0.0), (6, 0.5, -1.45, 0.4))):
        for i in range(cnt):
            a = off + i * TAU / cnt
            p = np.array([math.cos(a) * rad * 1.1, math.sin(a) * rad * 0.85, z])
            d = norm(np.array([math.cos(a) * 0.6, math.sin(a) * 0.5, -1]))
            k.lathe('steel', [(0.2, -0.2), (0.22, 0.05), (0.17, 0.2), (0.12, 0.22)], p, n=10, axis=d)
            roots.append([round(float(v), 3) for v in (*(p + d * 0.15), *d)])

def hpnt(z, a, g=1.0):
    w, y0, y1 = [np.interp(z, HZ[:, 0], HZ[:, i]) for i in (1, 2, 3)]; e = 2 / 2.4; ca, sa = math.cos(a), math.sin(a)
    return np.array([w * g * math.copysign(abs(ca) ** e, ca), (y0 + y1) / 2 + (y1 - y0) / 2 * g * math.copysign(abs(sa) ** e, sa), z])


# finer fittings on the head, left out on the lowest tiers
with k.part('fittings', detail=2), k.own(14):
    # spines along the ridge and barbs on each plate
    for i in range(7):
        z = -1.3 + i * .28; y = np.interp(z, [-1.5, -1.0, -0.2, 0.5, 0.7], [.3, .95, 1.08, .92, .7])
        k.ext('steel', [(z - .1, y - .08), (z + .12, y - .08), (z - .22, y + .16 - abs(i - 3) * .02)], .03, plane='zy', b=-1)
    for i in range(6):
        z = -1.25 + i * 0.36
        w, y0, y1 = [np.interp(z + 0.2, HZ[:, 0], HZ[:, j]) for j in (1, 2, 3)]; cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        for a in (0.3, 0.9, math.pi - 0.9, math.pi - 0.3):
            p = np.array([w * 1.12 * math.cos(a), cy + h * 1.12 * math.sin(a), z - 0.12 * math.sin(a)])
            k.cyl('steel', p, p + (math.cos(a) * .08, math.sin(a) * .08, -.22), .035, .005, n=4, caps=False)
        for a in (1.2, math.pi - 1.2):
            k.tube('black', [(w * g * math.cos(a), cy + h * g * math.sin(a), z + dz - 0.12 * math.sin(a)) for dz, g in ((0.0, 1.14), (0.05, 1.13), (0.4, 1.02))], .015, n=3, caps=False)
    for s in k.both():
        # overlapping cheek scales
        for i in range(4):
            z = -.9 + i * .32
            rows = [[hpnt(z + dz, a, g) for a in np.linspace(-.75, .15, 5)] for dz, g in ((0, 1.0), (.02, 1.07), (.36, 1.01))]
            k.surf('skin2' if i % 2 else 'dark', rows, hard=50)
        # feelers and toothed mandibles
        pts = spline([(.5, .55, .6), (.8, .95, 1.0), (1.0, 1.15, 1.6), (1.05, 1.1, 2.1)], 8); k.tube('steel', pts, np.linspace(.025, .006, 8), n=4, caps=False)
        k.ball('dark', (.5, .58, .62), .06, 6)
        pts = spline([(0.35, -0.5, 0.8), (0.42, -0.75, 1.15), (0.28, -0.95, 1.5), (0.14, -1.0, 1.535)], 7)
        for j in (2, 3, 4, 5): k.cyl('steel', pts[j], pts[j] + (-.1, .03, .03), .02, .003, n=3, caps=False)
        k.ball('steel', pts[2], .07, 6)
        # brow over the great lens
        z = hp(.66, .12)
        k.tube('dark', [(.66 + .3 * math.cos(a), .12 + .3 * math.sin(a), hp(.66 + .3 * math.cos(a), .12 + .3 * math.sin(a)) + .08) for a in np.linspace(.2, 2.6, 7)], [.03, .05, .06, .06, .06, .05, .03], n=5)
        # pistons at the shoulder
        k.cyl('steel', (1.05, -.15, .1), (1.2, -.3, -.5), .03, n=5); k.cyl('black', (1.12, -.22, -.2), (1.2, -.3, -.5), .05, n=6)
        for i in range(4): k.box('brass', (1.2 - i * .04, .1, -.25 - i * .18), (.06, .08, .08), -1)
    # fins around the emitter and the collar
    for i in range(6):
        with k.at(m=T(0, -0.95, 0.25) @ align((0, -1, 0.25)) @ R(i * TAU / 6)): k.box('steel', (.2, .45, 0), (.14, .2, .02), -1)
    for i in range(10):
        a = (i + .5) * TAU / 10
        with k.at(m=T(0, 0, -1.25) @ R(roll=a)): k.box('dark', (.85, 0, -.1), (.3, .04, .4), -1, yaw=-.4)

# grabber arm segments, each along +Z from its joint
with k.part('arm0'):
    k.ball('dark', (0, 0, 0), 0.17, n=10)
    k.hull('dark', [(0.05, 0.12, -0.12, 0.12), (0.4, 0.15, -0.14, 0.16), (1.2, 0.1, -0.1, 0.11), (1.4, 0.08, -0.08, 0.08)], n=8, p=3, hard=40)
    for i in range(4): k.box('black', (0, 0.0, 0.35 + i * 0.22), (0.33 - i * 0.03, 0.34 - i * 0.03, 0.06))
    k.cyl('steel', (0, 0.17, 0.2), (0, 0.13, 1.2), 0.035, n=6)
    k.cyl('black', (0, 0.17, 0.2), (0, 0.155, 0.6), 0.055, n=6)
    for s in (-1, 1): k.tube('brass', spline([(s * .14, -.05, .15), (s * .2, -.1, .7), (s * .1, -.05, 1.3)], 5), .018, n=3, caps=False)
with k.part('arm1'):
    k.cyl('dark', (-0.14, 0, 0), (0.14, 0, 0), 0.13, n=10)
    for i in range(9):
        z = 0.15 + i * 0.13; r = 0.1 - i * 0.004
        k.lathe('steel' if i % 2 else 'dark', [(r * 0.7, z), (r, z + 0.03), (r, z + 0.09), (r * 0.7, z + 0.12)], n=8, axis=(0, 0, 1))
    k.ball('dark', (0, 0, 1.38), 0.12, n=8)
with k.part('finger'):
    pts = spline([(0, 0, 0), (0, 0.12, 0.2), (0, 0.12, 0.42), (0, -0.02, 0.62)], 6)
    k.tube('steel', pts, np.linspace(0.045, 0.008, 6), n=5)
    k.ball('dark', pts[2], .045, 5); k.cyl('dark', pts[3], pts[3] + (0, -.07, .02), .015, .003, n=3, caps=False)
# radial sensor dish
with k.part('dish'):
    k.lathe('dark', [(0, -0.15), (0.3, -0.12), (0.75, 0.05), (0.8, 0.12), (0.72, 0.12), (0.3, -0.02), (0, -0.04)], n=16, axis=(0, 0, 1))
    for i in range(10):
        a = i * TAU / 10
        k.beam('steel', (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.0), (math.cos(a) * 0.74, math.sin(a) * 0.74, 0.15), 0.04)
    for r, z in ((0.35, 0.03), (0.55, 0.09)):
        k.lathe('steel', [(r, z), (r + 0.03, z + 0.04), (r + 0.06, z + 0.01)], n=16, axis=(0, 0, 1))
    k.ball('eye', (0, 0, 0.05), 0.08, n=8)
    for i in range(10):
        a = (i + .5) * TAU / 10; k.cyl('steel', (math.cos(a) * .76, math.sin(a) * .76, .1), (math.cos(a) * .95, math.sin(a) * .95, .2), .02, .004, n=3, caps=False)
# low detail head for swarms
with k.part('head_lo', norelief=1):
    k.hull('skin', HEAD[::1], n=10, p=2.4)
    k.hull('dark', [(-1.0, 0.3, -0.9, -0.4), (-0.3, 0.6, -1.15, -0.5), (0.7, 0.35, -0.85, -0.4)], n=6, p=2.5)
    for x, y, r in E[:6]:
        for s in (1, -1):
            z = hp(x * s, y); k.lathe('eye', [(r * 1.2, -0.05), (r, 0.08), (0, r + 0.05)], (x * s, y, z), n=6, axis=norm(np.array([x * s, y, 1.2])))

bpy.context.scene['roots'] = json.dumps(roots)
bpy.context.scene['eyes'] = json.dumps(eyes)
k.export(ao=0.6, ao_groups=['head'], ao_floor=0.35)
