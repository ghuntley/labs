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
    eyes.append([round(float(v), 3) for v in (*(c + n * r * 0.9), r)])


eyes = []
with k.part('head'):
    zs = np.linspace(-1.5, 1.22, 14)
    k.hull('skin', [(z, *[np.interp(z, HZ[:, 0], HZ[:, i]) for i in (1, 2, 3)]) for z in zs], n=20, p=2.4)
    # carapace plates over the crown
    for i in range(6):
        z = -1.25 + i * 0.36
        w, y0, y1 = [np.interp(z + 0.2, HZ[:, 0], HZ[:, j]) for j in (1, 2, 3)]
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        A = np.linspace(0.25, math.pi - 0.25, 11)
        rows = []
        for dz, g in ((-0.05, 1.13), (0.05, 1.12), (0.42, 1.0)):
            rows.append([(w * g * math.cos(a), cy + h * g * math.sin(a), z + dz - 0.12 * math.sin(a)) for a in A])
        k.surf('skin2' if i % 2 else 'rust', rows, hard=50)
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

# grabber arm segments, each along +Z from its joint
with k.part('arm0'):
    k.ball('dark', (0, 0, 0), 0.17, n=10)
    k.hull('dark', [(0.05, 0.12, -0.12, 0.12), (0.4, 0.15, -0.14, 0.16), (1.2, 0.1, -0.1, 0.11), (1.4, 0.08, -0.08, 0.08)], n=8, p=3, hard=40)
    for i in range(4): k.box('black', (0, 0.0, 0.35 + i * 0.22), (0.33 - i * 0.03, 0.34 - i * 0.03, 0.06))
    k.cyl('steel', (0, 0.17, 0.2), (0, 0.13, 1.2), 0.035, n=6)
with k.part('arm1'):
    k.cyl('dark', (-0.14, 0, 0), (0.14, 0, 0), 0.13, n=10)
    for i in range(9):
        z = 0.15 + i * 0.13; r = 0.1 - i * 0.004
        k.lathe('steel' if i % 2 else 'dark', [(r * 0.7, z), (r, z + 0.03), (r, z + 0.09), (r * 0.7, z + 0.12)], n=8, axis=(0, 0, 1))
    k.ball('dark', (0, 0, 1.38), 0.12, n=8)
with k.part('finger'):
    pts = spline([(0, 0, 0), (0, 0.12, 0.2), (0, 0.12, 0.42), (0, -0.02, 0.62)], 6)
    k.tube('steel', pts, np.linspace(0.045, 0.008, 6), n=5)
# radial sensor dish
with k.part('dish'):
    k.lathe('dark', [(0, -0.15), (0.3, -0.12), (0.75, 0.05), (0.8, 0.12), (0.72, 0.12), (0.3, -0.02), (0, -0.04)], n=16, axis=(0, 0, 1))
    for i in range(10):
        a = i * TAU / 10
        k.beam('steel', (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.0), (math.cos(a) * 0.74, math.sin(a) * 0.74, 0.15), 0.04)
    for r, z in ((0.35, 0.03), (0.55, 0.09)):
        k.lathe('steel', [(r, z), (r + 0.03, z + 0.04), (r + 0.06, z + 0.01)], n=16, axis=(0, 0, 1))
    k.ball('eye', (0, 0, 0.05), 0.08, n=8)
# low detail head for swarms
with k.part('head_lo'):
    k.hull('skin', HEAD[::1], n=10, p=2.4)
    k.hull('dark', [(-1.0, 0.3, -0.9, -0.4), (-0.3, 0.6, -1.15, -0.5), (0.7, 0.35, -0.85, -0.4)], n=6, p=2.5)
    for x, y, r in E[:6]:
        for s in (1, -1):
            z = hp(x * s, y); k.lathe('eye', [(r * 1.2, -0.05), (r, 0.08), (0, r + 0.05)], (x * s, y, z), n=6, axis=norm(np.array([x * s, y, 1.2])))

bpy.context.scene['roots'] = json.dumps(roots)
bpy.context.scene['eyes'] = json.dumps(eyes)
k.export(ao=0.6, ao_groups=['head'], ao_floor=0.35)
