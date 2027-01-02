"""Surfaces and fittings of the wet wall and bathroom 608."""
import math
import numpy as np
import mats, craft, scans, decay
from mats import surf, M, E
from craft import lod_item, lods, rrect, circle, spline, fillet
from props import P, item, pi
from geo import hexc

surf('cavity_tile', 'tile', 1.8, '#c8c8b8', k='g', pom=0.006, shadow=0.5)
surf('cavity_floor', 'tile', 2.4, '#b0ac9c', k='s', pom=0.008, shadow=0.5)
surf('cavity_lath', 'wood', 1.6, '#c8c0b0', k='m', pom=0.015)
surf('cavity_timber', 'wood', 1.2, '#e0d8c8', k='m')
surf('cavity_iron', 'metal', 1.0, '#d0c8c0', k='r', metal=True)
surf('cavity_china', 'tile', 0.8, '#e0dcc8', k='g')
surf('hotel_rubble', 'concrete', 1.2, k='m')
surf('hotel_wall', 'plaster', 2.6, '#8a8a7c', k='m', pom=0.01)
surf('hotel_join', 'painted', 1.4, '#a8a894')
# Craters shared with view/wreck.js, for damage that was there before the fight.
surf('damage', 'plaster', 0, k='m', blend=True, ao=False, bump=1.2)
M('cwood', 'wood', 1.2, '#4a3426', 's'); M('cwood2', 'wood', 1.2, '#6a4a34', 's'); M('cbead', 'hotel_join', 1.4, '#9a9c88', 's'); M('cstud', 'cavity_timber', 1.2, '#ffffff')
M('cbrick', 'brickold', 2.2, '#c0a898'); M('cshard', 'cavity_china', 0.8, '#b8b49c', 'g')
M('cchrome', None, tint='#8a8a80', k='x')
E('cbulb', '#ffe8c0', 2.2); E('csky', '#eef0e0', 1.5)

K = {}


def stock(G):
    A = scans.Atlas(G, 'walls_props', px=1024, kind='metal'); K.clear()
    g = lambda n, i, px=192, tris=1200, **kw: K.__setitem__(n, A.get(i, px=px, tris=tris, lo=tris // 3, **kw))
    g('plunger', 'plunger', 96, 500, grade=dict(sat=0.5, gain=0.7))
    g('bucket', 'wooden_bucket_01', 160, 900, grade=dict(sat=0.4, gain=0.7))
    g('round', 'hanging_picture_frame_03', 256, 1200, origin='wall', glass=None, grade=dict(sat=0.45, gain=0.8))
    g('mirror', 'ornate_mirror_01', 256, 1000, origin='wall', grade=dict(sat=0.4, gain=0.8))
    g('lamp', 'industrial_wall_lamp', 128, 800, origin='wall', grade=dict(sat=0.5, gain=0.8))
    g('jug', 'metal_jug', 128, 600, grade=dict(sat=0.4, gain=0.7))
    g('stool', 'metal_stool_01', 128, 700, grade=dict(sat=0.4, gain=0.7))
    g('valve', 'modular_industrial_pipes_01', 192, 900, part='pipe08', origin='centre', grade=dict(sat=0.5, gain=0.8))
    return A


def put(n, x=0, y=0, z=0, **kw): return K[n].put(x, y, z, **kw)


def oval(rx, rz, y, cz=0.0, n=24, p=2.0, cx=0.0):
    c = circle(rx, n, rz, p); return np.column_stack([c[:, 0] + cx, np.full(n, y), -c[:, 1] + cz])


def grimed(G, y1=0.5, k=0.5): return craft.paint(G, craft.grime(0, y1, k, (0.55, 0.5, 0.4), 0.15, 3))


def tap(G, x, y, z):
    n = G.q(12, 6)
    G.lathe('cchrome', x, y, z, [(0.025, 0), (0.022, 0.015), (0.014, 0.03), (0.014, 0.07), (0.018, 0.08)], n=n)
    for a in (0, pi / 2):
        with G.at(x, y + 0.09, z, ry=a + 0.4): G.rod('cchrome', (-0.03, 0, 0), (0.03, 0, 0), 0.007, n=5)
    G.tube('cchrome', spline([(x, y + 0.04, z), (x, y + 0.05, z + 0.07), (x, y + 0.02, z + 0.1)], 4), 0.011, n=G.q(8, 5))


def basin(G, w=0.65, h=0.9, d=0.5):
    """Wall-hung basin on a pedestal, with pillar taps and a splashback."""
    n = G.q(24, 12); top = h - 0.05
    with grimed(G, 0.6, 0.6):
        G.loft('cavity_china', [oval(0.12, 0.1, 0, -0.08, n, 3), oval(0.11, 0.09, 0.05, -0.08, n, 3), oval(0.075, 0.065, 0.2, -0.08, n, 2.5), oval(0.07, 0.06, top - 0.3, -0.08, n, 2.5), oval(0.11, 0.09, top - 0.17, -0.06, n, 2.5)])
        R = lambda k, y, cz=0.0: oval(w / 2 * k, d / 2 * k, y, cz, n, 3.2)
        G.loft('cavity_china', [R(0.35, top - 0.2, -0.04), R(0.7, top - 0.15, -0.02), R(0.95, top - 0.07), R(1.0, top - 0.03), R(0.99, top), R(0.8, top, 0.03), R(0.74, top - 0.02, 0.03), R(0.6, top - 0.11, 0.03), R(0.3, top - 0.15, 0.03), R(0.05, top - 0.155, 0.03)])
        G.bx('cavity_china', 0, top - 0.04, -d / 2 + 0.02, w * 0.9, 0.16, 0.04, r=0.015)
    G.cyl('void', 0, top - 0.153, 0.03, 0.025, 0.002, n=10)
    for s in (-1, 1):
        tap(G, s * 0.13, top - 0.005, -d / 2 + 0.09)
        G.tube('cchrome', fillet([(s * 0.13, top - 0.12, -0.15), (s * 0.13, 0.45, -0.15), (s * 0.13, 0.45, -d / 2)], 0.04), 0.01, n=6)
    G.tube('cchrome', fillet([(0, top - 0.18, 0.0), (0, top - 0.35, 0.0), (0, top - 0.35, -d / 2)], 0.06), 0.02, n=8)


def closet(G, lid=1.0):
    """An old water closet with a high cistern, flush pipe and raised seat."""
    n = G.q(22, 10)
    with grimed(G, 0.45, 0.7):
        R = lambda a, b, y, cz=0.08: oval(a, b, y, cz, n, 2.2)
        G.loft('cavity_china', [R(0.13, 0.2, 0, 0.02), R(0.12, 0.19, 0.03, 0.02), R(0.09, 0.14, 0.12, 0.03), R(0.1, 0.15, 0.22, 0.05), R(0.16, 0.21, 0.32), R(0.185, 0.235, 0.38), R(0.185, 0.235, 0.41), R(0.15, 0.2, 0.41), R(0.12, 0.16, 0.33), R(0.06, 0.08, 0.24), R(0.01, 0.01, 0.22)])
        G.bx('cavity_china', 0, 0.25, -0.2, 0.2, 0.16, 0.2, r=0.03)
        G.tube('cavity_china', spline([(0, 0.25, -0.05), (0, 0.2, -0.2), (0, 0.08, -0.22), (0, 0, -0.22)], 4), 0.055, n=G.q(12, 6))
    G.loft('water', [R(0.09, 0.12, 0.285), R(0.01, 0.01, 0.285)])
    # seat and lid, hinged at the back
    with G.at(0, 0.42, -0.14, rx=-1.75 * lid):
        G.loft('cwood2', [R(0.19, 0.23, 0, 0.23), R(0.19, 0.23, 0.025, 0.23), R(0.13, 0.17, 0.025, 0.24), R(0.13, 0.17, 0, 0.24), R(0.19, 0.23, 0, 0.23)])
    with G.at(0, 0.43, -0.17, rx=-1.8 * lid):
        G.loft('cwood2', [R(0.01, 0.01, 0, 0.25), R(0.19, 0.23, 0, 0.25), R(0.19, 0.23, 0.02, 0.25), R(0.01, 0.01, 0.025, 0.25)])
    # high cistern
    G.tube('cchrome', fillet([(0, 0.38, -0.22), (0, 0.6, -0.27), (0, 1.75, -0.27)], 0.08), 0.022, n=G.q(10, 6))
    G.bx('cavity_iron', 0, 1.75, -0.2, 0.5, 0.3, 0.24, r=0.02); G.bx('cavity_iron', 0, 2.05, -0.2, 0.54, 0.03, 0.27, r=0.01)
    for s in (-1, 1): G.rod('cavity_iron', (s * 0.18, 1.75, -0.1), (s * 0.18, 1.55, -0.32), 0.012, n=5)
    G.rod('cchrome', (0.2, 2.0, -0.15), (0.36, 2.02, -0.12), 0.008, n=5); G.rod('cchrome', (0.36, 2.02, -0.12), (0.36, 1.3, -0.12), 0.004, n=4)
    G.lathe('cavity_china', 0.36, 1.2, -0.12, [(0.012, 0), (0.02, 0.03), (0.01, 0.1)], n=8)


def bath(G, w=1.8, h=0.6, d=0.8):
    """Roll-top cast iron bath on claw feet, full of fallen plaster."""
    n = G.q(32, 14); R = lambda k, y: oval(w / 2 * k, d / 2 * k, y, 0, n, 3.0)
    with grimed(G, 0.5, 0.6):
        G.loft('cavity_iron', [R(0.05, 0.12), R(0.6, 0.12), R(0.8, 0.16), R(0.92, 0.3), R(0.98, h - 0.05)])
        G.loft('cavity_china', [R(0.98, h - 0.05), R(1.02, h - 0.04), R(1.03, h), R(1.0, h + 0.02), R(0.95, h), R(0.9, h - 0.1), R(0.82, 0.25), R(0.7, 0.17), R(0.05, 0.16)])
    for sx in (-1, 1):
        for sz in (-1, 1):
            G.tube('cavity_iron', spline([(sx * w * 0.3, 0.2, sz * d * 0.25), (sx * w * 0.34, 0.1, sz * d * 0.3), (sx * w * 0.35, 0.03, sz * d * 0.3)], 4), 0.03, n=6)
            G.ball('cavity_iron', sx * w * 0.35, 0.035, sz * d * 0.3, 0.04, n=8)
    with G.at(-w / 2 + 0.06, h, 0, ry=pi / 2):
        for s in (-1, 1): tap(G, s * 0.1, 0, 0)
    with G.at(0.1, 0.17, 0): decay.heap(G, w * 0.6, 0.2, d * 0.55, m='hotel_rubble', n=20, laths=3, seed=4)


def flake(G, m, x, y, z, r, g, col, t=0.008):
    """A flat chip of tile lying on the floor: a tilted top and one lit edge."""
    a0 = g.uniform(0, 6.3); a = a0 + np.array([0, 1.7, 3.3, 4.8]) + g.uniform(-0.5, 0.5, 4); q = r * g.uniform(0.6, 1.3, 4)
    P = np.stack([x + np.cos(a) * q, y + t + g.uniform(0, r * 0.25) * (np.arange(4) < 2), z - np.sin(a) * q], 1)
    n = craft.unit(np.cross(P[1] - P[0], P[2] - P[0]))
    if not G.hi: G.add(m, P, np.tile(n, (4, 1)), P[:, [0, 2]], [[0, 1, 2], [0, 2, 3]], col); return
    B = P.copy(); B[:, 1] = y - 0.002; V = [P]; N = [np.tile(n, (4, 1))]; F = [[0, 1, 2], [0, 2, 3]]
    for i in range(4):
        j = (i + 1) % 4; k = 4 * (i + 1); s = craft.unit(np.cross(P[i] - B[i], B[j] - B[i]) * -1)
        V.append(np.array([B[i], B[j], P[j], P[i]])); N.append(np.tile(s, (4, 1))); F += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    V = np.concatenate(V); G.add(m, V, np.concatenate(N), V[:, [0, 2]], F, col)


def shards(G, w, d, n, seed=0, big=1.0):
    """Broken tile and plaster strewn over the floor."""
    g = np.random.default_rng(seed)
    for i in range(G.q(n, n // 3)):
        x, z = g.uniform(-w / 2, w / 2), g.uniform(-d / 2, d / 2); r = g.uniform(0.02, 0.07) * big * (1.6 if g.random() < 0.1 else 1)
        if g.random() < 0.75: flake(G, 'cshard', x, 0, z, r, g, g.uniform(0.5, 0.95))
        else:
            with G.at(x, 0.004, z, ry=g.uniform(0, 6)): decay.lump(G, 'rubble', r * 0.7, g.uniform(0.5, 0.9), 0.5, i)


def pier(G, x0, y0, z0, x1, y1, z1, bare=None, seed=0):
    """A tiled pier with a timber corner bead. `bare` names the face ('e', 'w', 'n', 's') stripped to brick."""
    faces = {'s': ((x0, z1), (x1, z1)), 'n': ((x1, z0), (x0, z0)), 'e': ((x1, z1), (x1, z0)), 'w': ((x0, z0), (x0, z1))}
    for f, ((ax, az), (bx, bz)) in faces.items():
        G.quad('cbrick' if f == bare else 'cavity_tile', (ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az), sub=0.6)
        L = math.hypot(bx - ax, bz - az)
        with G.at(ax, y0, az, ry=math.atan2(-(bz - az), bx - ax)):
            G.ext('cwood', 0, 0, 0, L, 0.18, 0.02, skip='nb')
            if f == bare:
                # ragged tile left clinging at the edges
                g = np.random.default_rng(seed)
                nx = max(1, round(L / 0.15)); t = L / nx
                for j in range(int((y1 - y0 - 0.2) / 0.15)):
                    for i in range(nx):
                        e = min(i, nx - 1 - i) / nx
                        if g.random() < 0.75 - e * 4 - (0.3 if 5 < j < 15 else -0.6):
                            with G.sharp(): G.box('cshard', i * t + t / 2, 0.2 + j * 0.15, 0.006, t - 0.006, 0.144, 0.012, g.uniform(0.6, 0.9), skip='n' if G.hi else 'nbt')
    for x in (x0, x1):
        for z in (z0, z1): G.box('cbead', x, y0, z, 0.06, y1 - y0, 0.06, skip='tb', bev=0.012)


def scar(G, x, y, s, kind=2, row=None, z=0.012, rot=0.0, col=0.8):
    """Old damage on the wall plane of the current frame. kind 0 plaster, 1 wood, 2 tile; row 2 is a scatter of rounds."""
    row = G.rng.randrange(3) if row is None else row; e = 0.004
    uv = (kind / 3 + e, 1 - (row + 1) / 3 + e, (kind + 1) / 3 - e, 1 - row / 3 - e)
    with G.at(x, y, z, rz=rot): G.panel('damage', 0, 0, 0, s, s, col, uv)


def stripped(G, w, h, seed=0, back='cbrick'):
    """A patch where the tiles have come away along their joints, leaving the wall behind bare."""
    g = np.random.default_rng(seed); t = 0.15; nx, ny = int(w / t), int(h / t); ph = g.random(3) * 6
    on = np.zeros((nx, ny), bool)
    for i in range(nx):
        for j in range(ny):
            u, v = (i + .5) / nx * 2 - 1, (j + .5) / ny * 2 - 1; a = math.atan2(v, u)
            on[i, j] = math.hypot(u, v) < 0.8 + 0.15 * math.sin(3 * a + ph[0]) + g.uniform(-0.18, 0.18)
    X = lambda i: (i - nx / 2) * t; Y = lambda j: (j - ny / 2) * t; d = 0.014
    at = lambda i, j: 0 <= i < nx and 0 <= j < ny and on[i, j]
    for i in range(nx):
        for j in range(ny):
            if not on[i, j]: continue
            a, b, c, e = X(i), X(i + 1), Y(j), Y(j + 1)
            G.quad(back, (a, c, 0.004), (b, c, 0.004), (b, e, 0.004), (a, e, 0.004), 0.8)
            if not G.hi: continue
            # the broken edges of the tiles left standing
            if not at(i - 1, j): G.quad('cshard', (a, c, 0.004), (a, c, d), (a, e, d), (a, e, 0.004), 0.6)
            if not at(i + 1, j): G.quad('cshard', (b, c, d), (b, c, 0.004), (b, e, 0.004), (b, e, d), 0.6)
            if not at(i, j - 1): G.quad('cshard', (a, c, 0.004), (b, c, 0.004), (b, c, d), (a, c, d), 0.6)
            if not at(i, j + 1): G.quad('cshard', (a, e, d), (b, e, d), (b, e, 0.004), (a, e, 0.004), 0.6)
            if g.random() < 0.3 and not (at(i - 1, j) and at(i + 1, j) and at(i, j - 1) and at(i, j + 1)):
                k = g.uniform(0.4, 0.9) * t; cx, cy = (a, 1) if not at(i - 1, j) else (b, -1); sx, sy = (c, 1) if not at(i, j - 1) else (e, -1)
                G.slab2d('cshard', [(cx, sx), (cx + cy * k, sx), (cx, sx + sy * k * g.uniform(0.6, 1.1))], 0.004, d, g.uniform(0.6, 0.9))


def towelrail(G, w=0.6, towel=True):
    for s in (-1, 1): G.tube('cchrome', fillet([(s * w / 2, 0, 0), (s * w / 2, 0, 0.08), (0, 0, 0.08)], 0.03), 0.011, n=6)
    if towel:
        with G.at(0.05, 0, 0): G.drape('cloth2', 0.36, [(0.06, -0.4), (0.065, -0.02), (0.08, 0.015), (0.1, -0.02), (0.11, -0.5)], '#8a8674', folds=4, depth=0.015, nu=G.q(16, 8), nv=G.q(12, 6), seed=3)


def shelf(G, w=0.6):
    G.bx('cwood2', 0, 0, 0.1, w, 0.03, 0.2)
    for s in (-1, 1): G.rod('cavity_iron', (s * w * 0.35, -0.15, 0), (s * w * 0.35, 0, 0.15), 0.008, n=4)


def window608(G, g, t, trim):
    """A grimy sash window with wired glass, one pane gone."""
    import arch
    w, h, y0 = g['w'], g['h'], g['sill']; zf = -t * 0.6
    arch.reveal(G, 'cavity_tile', w, h, y0, t)
    G.panel('csky', 0, (y0 + h) / 2, -t - 0.05, w + 0.2, h - y0 + 0.2)
    for sx in (-1, 0, 1): G.box('cwood', sx * (w / 2 - 0.04), y0, zf, 0.08, h - y0, 0.08)
    for k in range(4): G.box('cwood', 0, y0 + (h - y0 - 0.08) * k / 3, zf, w, 0.08 if k in (0, 3) else 0.04, 0.07)
    G.bx('cwood2', 0, y0 - 0.05, 0.02, w + 0.2, 0.05, 0.14, r=0.01)
    for i in range(1, 12): G.rod('cavity_iron', (-w / 2 + w * i / 12, y0, zf + 0.06), (-w / 2 + w * i / 12, h, zf + 0.06), 0.006, n=4, cap=False)
    for k in (0.3, 0.7): G.box('cavity_iron', 0, y0 + (h - y0) * k, zf + 0.06, w, 0.025, 0.015)


def bulkhead(G):
    """Caged bulkhead lamp on a wall."""
    with G.at(rx=pi / 2):
        G.cyl('cavity_iron', 0, 0, 0, 0.1, 0.04, n=G.q(16, 8)); G.lathe('cbulb', 0, 0.04, 0, [(0.07, 0), (0.07, 0.06), (0.04, 0.1), (0, 0.11)], n=G.q(12, 6), cap=False)
        for a in range(4):
            with G.at(ry=a * pi / 4): G.tube('cavity_iron', [(-0.085, 0.04, 0), (-0.085, 0.1, 0), (0, 0.17, 0), (0.085, 0.1, 0), (0.085, 0.04, 0)], 0.005, n=4, cap=False)


def mirror(G, w=0.7, h=0.9):
    G.frame2d('cwood', rrect(w, h, 0.03, 3, 0, h / 2), rrect(w - 0.12, h - 0.12, 0.01, 3, 0, h / 2), 0.04)
    G.panel('mirror', 0, h / 2, 0.015, w - 0.1, h - 0.1, '#8a8a80')
    G.box('cwood', 0, -0.12, 0.06, w, 0.025, 0.12)


def grille(G, w=0.4, h=0.25):
    G.panel('void', 0, 0, 0.005, w, h)
    G.frame2d('cavity_iron', rrect(w + 0.06, h + 0.06, 0.01, 1), rrect(w, h, 0.005, 1), 0.02)
    for i in range(1, 8): G.box('cavity_iron', -w / 2 + i * w / 8, -h / 2, 0.01, 0.015, h, 0.015)


def pipe(G, pts, r=0.04, m='cavity_iron', col=None, every=1.5, bend=0.1):
    """A run of pipe with couplings."""
    P_ = fillet(pts, bend, G.q(4, 2)) if len(pts) > 2 else np.array(pts, float); n = G.q(12, 6)
    G.tube(m, P_, r, col, n=n, cap=False)
    pts = np.array(pts, float)
    for a, b in zip(pts, pts[1:]):
        L = np.linalg.norm(b - a); d = (b - a) / L
        for t in np.arange(min(0.3, L / 2), L - 0.1, every):
            c = a + d * t; G.tube(m, [c - d * 0.04, c + d * 0.04], r * 1.3, 0.8, n=n)


def flange(G, x, y, z, r, m='cavity_iron'):
    n = G.q(16, 8); G.cyl(m, x, y, z, r * 1.45, 0.03, 0.8, n=n); G.cyl(m, x, y + 0.035, z, r * 1.45, 0.03, 0.7, n=n)
    G.cyl(m, x, y - 0.06, z, r * 1.12, 0.19, 0.9, n=n, cap=False)
    if G.hi:
        for i in range(8): a = i * pi / 4; G.cyl(m, x + math.cos(a) * r * 1.28, y - 0.015, z + math.sin(a) * r * 1.28, 0.009, 0.095, 0.6, n=5)


def handwheel(G, r=0.09):
    with G.at(rx=pi / 2):
        G.torus('satin', 0, 0.1, 0, r, 0.012, '#6a2a1e', n=G.q(16, 8), k=5); G.rod('cavity_iron', (0, -0.05, 0), (0, 0.11, 0), 0.014, n=6)
        for i in range(3): a = i * 2.09; G.rod('satin', (0, 0.1, 0), (math.cos(a) * r, 0.1, math.sin(a) * r), 0.008, '#6a2a1e', n=4)


def keys(G, x, y, z, rz, ry, depth=0.03, col=0.6, seed=0):
    """Curls of plaster squeezed out between laths, bulging toward -X."""
    g = np.random.default_rng(seed); rows = int(ry / 0.05) + 1
    for i in range(rows):
        yy = y + i * 0.05 - ry / 2; k = 1 - abs((yy - y) / (ry / 2 + 0.05))
        if g.random() > 0.4 + k: continue
        L = rz * (0.3 + 0.9 * k) * g.uniform(.5, 1.2); zz = z + g.uniform(-.4, .4) * rz; d = depth * g.uniform(.5, 1.3) * (0.5 + k); ph = g.uniform(0, 50)
        def f(u, v, yy=yy, L=L, zz=zz, d=d, ph=ph):
            e = np.sin(pi * u) ** 0.6; nz = craft.noise3(np.stack([u * L * 30, v * 2, u * 0 + ph], -1), seed)
            a = (v - 0.5) * pi
            return x + 0.005 - d * e * np.cos(a) * (1 + 0.6 * nz), yy + np.sin(a) * 0.022 * (0.4 + e) - 0.012 * e * np.cos(a), zz + (u - 0.5) * 2 * L
        G.surf('rubble', f, G.q(max(4, int(L * 36)), 4), G.q(3, 2), col * g.uniform(.8, 1.15))


@lod_item('pedsink')
def _(G, w, h, d, o): basin(G, w, h, d)


@lod_item('tub')
def _(G, w, h, d, o): bath(G, w, h, d)


@lod_item('rubble')
def _(G, w, h, d, o):
    decay.heap(G, w, h, d, n=int(12 + w * d * 14), bricks=0.15, laths=3, seed=G.rng.randrange(99)); shards(G, w * 1.4, d * 1.4, 30, G.rng.randrange(99))


@lod_item('debrisfield')
def _(G, w, h, d, o):
    g = np.random.default_rng(7)
    for i in range(14):
        # thickest along the walls
        s = i % 4; t = g.uniform(-0.45, 0.45); e = g.uniform(0.36, 0.47)
        x, z = [(t, e), (t, -e), (e, t), (-e, t)][s] if i < 10 else (g.uniform(-.3, .3), g.uniform(-.3, .3))
        with G.at(x * w, 0, z * d): shards(G, 1.4, 1.2, 26 if i < 10 else 10, i)


@lod_item('stall')
def _(G, w, h, d, o):
    """Timber cubicle, half its boards kicked out."""
    g = np.random.default_rng(4); n = 9
    for s in (-1, 1):
        for i in range(n):
            z = -d / 2 + (i + .5) * d / n; top = h if g.random() < 0.6 else g.uniform(0.7, 1.5); bot = 0.2 if g.random() < 0.8 else 0.5
            if g.random() < 0.2: continue
            G.box('cwood2', s * w / 2, bot, z, 0.03, top - bot, d / n - 0.006, g.uniform(0.7, 1.0))
        G.bx('cwood2', s * w / 2, 0, d / 2, 0.08, h + 0.1, 0.08)
        G.box('cwood', s * (w / 2 - 0.03), 0.7, 0, 0.03, 0.08, d)
    G.bx('cwood2', 0, h + 0.05, d / 2, w + 0.1, 0.08, 0.08)
    with G.at(-w / 2 + 0.05, 0.25, d / 2, ry=1.3), G.at(rz=-0.06):
        import arch; arch.doorleaf(G, 'cwood', 0.7, h - 0.35, panels=(1, 2))
    with G.at(0, 0, -d / 2 + 0.35): closet(G)
