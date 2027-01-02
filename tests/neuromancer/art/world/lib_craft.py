# Craft for the courses. Nose toward -z; flying craft are centred on the origin, road craft stand on y=0.
import math, random
import numpy as np
from craftlib import *
from craftlib import mirror
from kit import piece as _piece, family as _family

DEPS = ('craftlib.py',)
def piece(**k): return _piece(**{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.5, 0.02), (0.2, 0.06)), **k})
def family(n, f, *a, **k): _family(n, f, *a, **{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.5, 0.02), (0.2, 0.06)), **k})

NEONC = '#40e0ff'   # recoloured per course at run time


def lit(e=5.0, c=NEONC): return glow(c, e)


# ------------------------------------------------------------------ icebreaker
@piece(aor=0.8)
def c_icebreaker(g):
    """The cowboy's intrusion program: a faceted dart of black glass and chrome."""
    obs = Mat('brushed', '#1c2230', 0.16, 1.0, y=0.8); shell = Mat('clean', '#c8d0dc', sc=0.35, y=0.6); dark = Mat('hull2', '#3a404c', sc=0.3); chr_ = chrome('#d0d8e4', 0.12)
    O = [(0, 1.0), (0.55, 0.62), (1.0, 0.0), (0.6, -0.55), (0, -0.8)]
    S = lambda z, w, h, y=0: sec(z, O, w, h, y)
    g.add(obs, hard([S(-1.75, 0.01, 0.01, -0.04), S(-1.1, 0.16, 0.1, -0.02), S(-0.3, 0.34, 0.2), S(0.5, 0.42, 0.24, 0.02), S(1.05, 0.3, 0.2, 0.02), S(1.25, 0.2, 0.15, 0.02)], 0.012, 1))
    # dorsal armour in overlapping scales
    P = [(0, 1.0), (0.6, 0.6), (0.75, 0.3), (0, 0.2)]
    for i, (z, w, h) in enumerate(((-1.25, 0.13, 0.1), (-0.85, 0.22, 0.15), (-0.4, 0.3, 0.2), (0.55, 0.36, 0.25), (0.9, 0.3, 0.23))):
        g.add(shell if i % 2 == 0 else dark, hard([sec(z - 0.22, P, w * 0.6, h * 0.95), sec(z + 0.05, P, w, h * 1.12), sec(z + 0.2, P, w * 0.95, h * 1.2)], 0.008, 1))
    # core crystal under a cage
    core = lathe([(0, -0.32), (0.13, -0.08), (0.13, 0.08), (0, 0.32)], 6, angle=10)
    g.add(lit(7), core, T(0, 0.2, 0.1) @ Rx(PI / 2))
    for z in (-0.12, 0.1, 0.32): g.add(chr_, torus(0.17 if z == 0.1 else 0.14, 0.014, 6, 4), T(0, 0.2, z) @ Rx(PI / 2))
    g.tube(chr_, [(0, 0.2, -0.3), (0, 0.38, 0.1), (0, 0.26, 0.5)], 0.012, 5)
    # tail fin
    g.add(obs, sidep([(0.45, 0.22), (1.05, 0.62), (1.3, 0.64), (1.15, 0.18)], 0.04, 0.012))
    g.tube(lit(4), [(0, 0.24, 0.47), (0, 0.63, 1.05), (0, 0.65, 1.3)], 0.012, 4)
    g.add(dark, sidep([(0.2, -0.15), (0.8, -0.42), (1.1, -0.42), (1.0, -0.12)], 0.05, 0.012))
    # engine
    g.add(dark, lathe([(0.2, 1.1), (0.22, 1.2), (0.19, 1.38), (0.15, 1.38), (0.13, 1.25)], 6, angle=20), T(0, 0.02, 0) @ Rx(PI / 2))
    g.add(lit(10), disc(0.14, 6), T(0, 0.02, 1.27) @ Rx(PI / 2)); g.add(lit(5), torus(0.2, 0.012, 6, 4), T(0, 0.02, 1.38) @ Rx(PI / 2))
    g.mark('eng0', 0, 0.02, 1.4, 0.16)
    with mirror(g):
        # chine light
        g.tube(lit(5), [(0.02, -0.04, -1.72), (0.165, -0.02, -1.1), (0.345, 0, -0.3), (0.425, 0.02, 0.5), (0.305, 0.02, 1.05)], 0.014, 4)
        # main wing, split into two blades with light between
        g.add(obs, wedge([(0.3, -0.35), (1.45, 0.75), (1.5, 1.05), (0.35, 0.75)], 0.1, 0.025, bev=0.03))
        g.add(shell, wedge([(0.45, -0.1), (1.2, 0.62), (1.2, 0.8), (0.45, 0.45)], 0.13, 0.05, bev=0.04))
        g.add(dark, wedge([(0.4, 0.85), (1.25, 1.08), (1.1, 1.3), (0.35, 1.15)], 0.06, 0.02, bev=0.03), T(0, -0.03, 0))
        g.tube(lit(5), [(0.32, 0, -0.35), (1.46, 0, 0.75), (1.51, 0, 1.05)], 0.016, 4)
        g.tube(lit(3), [(0.4, -0.01, 0.8), (1.3, -0.01, 1.05)], 0.014, 4)
        for i in range(4):
            x = 0.6 + i * 0.16; z = 0.2 + i * 0.14
            g.add(lit(3), flatp([(x, z), (x + 0.03, z + 0.03), (x + 0.03, z + 0.3 - i * 0.04), (x, z + 0.28 - i * 0.04)], 0.012), T(0, 0.058 - i * 0.008, 0))
        # wingtip pod and emitter
        Q = [(0, 1), (1, 0.2), (0.7, -0.8), (0, -1)]
        g.add(shell, hard([sec(0.35, Q, 0.01, 0.01, 0, 1.48), sec(0.7, Q, 0.07, 0.08, 0, 1.48), sec(1.2, Q, 0.08, 0.09, 0, 1.48), sec(1.35, Q, 0.05, 0.06, 0, 1.48)], 0.008))
        g.add(lit(8), disc(0.045, 8), T(1.48, 0, 1.355) @ Rx(PI / 2)); g.rod(chr_, (1.48, 0, 0.4), (1.48, 0, -0.1), 0.015, 6, 0.004)
        g.add(obs, sidep([(0.8, 0.05), (1.2, 0.4), (1.4, 0.4), (1.3, 0.05)], 0.025, 0.008), T(1.48, 0, 0) @ Rz(-0.35))
        g.add(obs, sidep([(0.9, -0.05), (1.25, -0.3), (1.4, -0.3), (1.3, -0.05)], 0.025, 0.008), T(1.48, 0, 0) @ Rz(0.3))
        # canards
        g.add(shell, wedge([(0.15, -1.05), (0.6, -0.7), (0.6, -0.6), (0.2, -0.75)], 0.04, 0.015, bev=0.03))
        g.tube(lit(4), [(0.17, 0, -1.05), (0.61, 0, -0.7)], 0.01, 4)
        # side intake and gun
        g.add(dark, hard([sec(-0.2, Q, 0.08, 0.1, -0.08, 0.4), sec(0.1, Q, 0.13, 0.13, -0.08, 0.45), sec(0.9, Q, 0.12, 0.12, -0.08, 0.45), sec(1.15, Q, 0.08, 0.08, -0.08, 0.45)], 0.01))
        g.add(lit(6), disc(0.07, 8), T(0.45, -0.08, 1.155) @ Rx(PI / 2))
        g.rod(chr_, (0.42, -0.08, -0.1), (0.42, -0.08, -0.95), 0.025, 8, 0.018); g.ball(lit(6), 0.42, -0.08, -0.96, 0.025, 6)
        for i in range(3): g.torus(dark, 0.42, -0.08, -0.4 - i * 0.12, 0.035, 0.01, 8, 4, axis='z')
        for i in range(5): g.cc(lit(2.5), 0.575, -0.06, 0.2 + i * 0.13, 0.012, 0.05, 0.07, 0)
    g.mark('trail0', 1.48, 0, 1.36); g.mark('trail1', -1.48, 0, 1.36); g.mark('gun0', 0.42, -0.08, -1.0); g.mark('gun1', -0.42, -0.08, -1.0)


@piece(aor=0.5)
def c_shard(g):
    """One of the loose blades that orbit the icebreaker."""
    obs = Mat('brushed', '#1c2230', 0.16, 1.0)
    Q = [(0, 1), (0.5, 0), (0, -1)]
    g.add(obs, hard([sec(-0.4, Q, 0.005, 0.005), sec(0.05, Q, 0.12, 0.05), sec(0.3, Q, 0.01, 0.01)], 0.005))
    g.tube(lit(5), [(0, 0, -0.4), (0.062, 0, 0.05), (0, 0, 0.3), (-0.062, 0, 0.05), (0, 0, -0.4)], 0.008, 4)


# ------------------------------------------------------------------ Kuang
@piece(aor=1.5)
def c_kuang(g):
    """Kuang Grade Mark Eleven's sting: an obsidian shark, ten metres long."""
    obs = Mat('brushed', '#14161e', 0.1, 1.0, sc=2, y=0.3); plate = Mat('brushed', '#262a36', 0.2, 1.0, sc=1.5, y=0.9); chr_ = chrome('#a8b4c8', 0.15)
    G = '#40ffb0'
    def shp(z, a, x, y, w, h):
        # a keel along the back and a flatter belly
        top = np.maximum(np.sin(a), 0); return x * (1 - 0.12 * top ** 4), y * (1 + 0.1 * top ** 8)
    B = Body([(-4.6, 0.02, 0.02, -0.12), (-4.3, 0.16, 0.12, -0.1), (-3.7, 0.36, 0.3, -0.06), (-2.9, 0.54, 0.5, 0), (-1.9, 0.68, 0.72, 0.05), (-0.9, 0.78, 0.9, 0.08), (0.2, 0.76, 0.9, 0.08),
              (1.3, 0.58, 0.7, 0.06), (2.4, 0.36, 0.45, 0.03), (3.4, 0.18, 0.25, 0), (4.1, 0.1, 0.16, 0), (4.5, 0.05, 0.1, 0)], 0.95, 0.85, shape=shp)
    g.add(obs, B.skin(nz=56, na=32))
    # armour scutes down the back
    zs = np.linspace(-2.6, 3.3, 13)
    for i, (a, b) in enumerate(zip(zs[:-1], zs[1:])):
        g.add(plate, B.plate(a, b + 0.06, PI / 2 - 0.75, PI / 2 + 0.75, 0.05, 5, 8, 0.2))
        for sd in (0, 1):
            a0 = 0.12 if not sd else PI - 0.62
            if 1 < i < 11: g.add(plate if i % 2 else obs, B.plate(a + 0.2, b + 0.22, a0, a0 + 0.5, 0.035, 4, 5, 0.2))
    # seams of light
    for a in (0.02, PI - 0.02): g.tube(lit(4, G), B.line(-3.6, 4.2, a, 40, 0.008), 0.016, 4, caps=False)
    for a in (-0.5, PI + 0.5): g.tube(lit(2.5, G), B.line(-1.2, 3.6, a, 30, 0.008), 0.012, 4, caps=False)
    g.tube(lit(4, G), B.line(-4.4, -2.6, PI / 2, 12, 0.008), 0.016, 4, caps=False)
    g.tube(lit(4, G), B.line(1.0, 4.3, PI / 2, 20, 0.04), 0.016, 4, caps=False)
    # gills, eyes, mouth
    for sd in (1, -1):
        A_ = lambda a: a if sd > 0 else PI - a
        for i in range(5):
            z = -2.25 + i * 0.2
            g.tube(lit(6, G), [B.p(z + 0.12 * math.cos(t * 3), A_(-0.45 + t * 0.85), 0.012) for t in np.linspace(0, 1, 7)], 0.022, 4, caps=False)
        p = B.p(-3.55, A_(0.25), 0.0); g.ball(glow('#ff2050', 8), *p, 0.07, 10, sc=(0.7, 0.8, 1.3))
        g.tube(chr_, [B.p(-3.75 + t * 0.45, A_(0.42 + 0.08 * math.sin(t * PI)), 0.01) for t in np.linspace(0, 1, 6)], 0.02, 5)
        g.tube(lit(3, G), [B.p(-4.05 + t * 0.9, A_(-1.3 + 0.75 * t ** 0.7), 0.01) for t in np.linspace(0, 1, 10)], 0.018, 4, caps=False)
        for i in range(7):
            t = 0.15 + i * 0.12; p = B.p(-4.05 + t * 0.9, A_(-1.3 + 0.75 * t ** 0.7), 0.0); g.rod(chr_, p, p + (0, -0.09, 0.02), 0.022, 4, 0.002)
    # fins
    def fin(secs, edge=True, M=None):
        g.add(obs, foil(secs, 10), M)
        if edge:
            g.add(lit(4, G), tube([(s[0], s[1], s[2] - 0.005) for s in secs], 0.018, 4, caps=False), M)
            g.add(lit(2.5, G), tube([(s[0], s[1], s[2] + s[3]) for s in secs[1:]], 0.012, 4, caps=False), M)
    fin([(0, 0.8, -1.2, 1.9, 0.22), (0, 1.3, -0.75, 1.4, 0.16), (0, 1.8, -0.2, 0.95, 0.11), (0, 2.25, 0.35, 0.55, 0.07), (0, 2.55, 0.8, 0.2, 0.03)])
    fin([(0, 0.35, 2.5, 0.55, 0.08), (0, 0.65, 2.85, 0.3, 0.05), (0, 0.9, 3.15, 0.08, 0.02)], False)
    fin([(0, -0.3, 2.6, 0.5, 0.08), (0, -0.6, 2.95, 0.28, 0.05), (0, -0.8, 3.2, 0.08, 0.02)], False)
    fin([(0, 0.0, 3.7, 0.9, 0.16), (0, 0.6, 4.15, 0.8, 0.12), (0, 1.3, 4.7, 0.62, 0.09), (0, 2.0, 5.3, 0.4, 0.06), (0, 2.6, 5.85, 0.1, 0.02)])
    fin([(0, 0.0, 3.75, 0.85, 0.15), (0, -0.5, 4.15, 0.7, 0.11), (0, -1.0, 4.6, 0.5, 0.08), (0, -1.6, 5.15, 0.12, 0.02)])
    for sd in (1, -1):
        M = Sc(sd, 1, 1)
        fin([(0.5, -0.35, -1.7, 1.5, 0.18), (1.1, -0.55, -1.3, 1.25, 0.14), (1.8, -0.8, -0.75, 0.9, 0.1), (2.4, -1.0, -0.15, 0.55, 0.06), (2.9, -1.15, 0.45, 0.15, 0.02)], True, M)
        fin([(0.3, -0.3, 1.5, 0.7, 0.09), (0.65, -0.55, 1.9, 0.45, 0.06), (0.95, -0.75, 2.3, 0.1, 0.02)], False, M)
        fin([(0.12, 0, 3.0, 0.9, 0.06), (0.4, 0, 3.6, 0.3, 0.03)], False, M)
        # spines along the flanks
        for i in range(6):
            z = -0.6 + i * 0.55; p = B.p(z, 0.75 if sd > 0 else PI - 0.75); n = B.n(z, 0.75 if sd > 0 else PI - 0.75)
            g.rod(chr_, p, p + n * 0.12 + (0, 0, 0.35), 0.04, 5, 0.003)
    # circuitry glimpsed through the belly
    g.add(Mat('circuit', '#80ffc0', e=0.8, sc=1.5), B.skin(-1.6, 1.4, -PI / 2 - 0.45, -PI / 2 + 0.45, 12, 6, 0.006))
    g.mark('eng0', 0, 0, 4.6, 0.5); g.mark('trail0', 2.9, -1.15, 0.6); g.mark('trail1', -2.9, -1.15, 0.6); g.mark('trail2', 0, 2.6, 5.9)
    g.mark('gun0', 1.2, -0.5, -1.5); g.mark('gun1', -1.2, -0.5, -1.5)


# ------------------------------------------------------------------ Nightwing
@piece(aor=1.5)
def c_nightwing(g):
    """Screaming Fist microlight: a black delta sail over a two-seat pod."""
    sail = Mat('fabric', '#2c3038', sc=2, mode='std', x=0.6, r=0.7); frame = Mat('carbon', sc=2); al = metal('#50545c', 0.4); pod = Mat('clean', '#30343a', sc=0.6, y=0.8); k = rubber()
    def W(u, v, sd=1):
        u, v = np.broadcast_arrays(A(u), A(v))
        lead = -2.6 + u * 4.0; chord = 4.3 - u * 3.5
        sc = np.sin((u * 6 % 1) * PI)   # scallops between battens
        chord = chord * (1 - 0.06 * sc * (v > 0.5))
        y = 1.25 - u * 0.35 + np.sin(v * PI) * 0.22 * (1 - u * 0.6) + sc * 0.07 * np.sin(v * PI * 0.9) + v * u * 0.25
        return np.stack([sd * u * 6.0, y, lead + v * chord], -1)
    with mirror(g):
        U_, V_ = np.meshgrid(np.linspace(0, 1, 37), np.linspace(0, 1, 9))
        m = outward(grid(W(U_, V_)), (0, -10, 0))
        m = shade(m, lambda P, N: 0.8 + 0.4 * ((np.floor(np.abs(P[:, 0]) / 1.0) % 2) * 0.5 + 0.1))
        g.add(sail, m); g.add(sail, m.flip())
        g.tube(frame, W(np.linspace(0, 1, 10), 0.0), 0.05, 8)
        for i in range(7): g.tube(al, W(np.full(8, i / 6), np.linspace(0.02, 1, 8)) + (0, 0.012, 0), 0.012, 4, caps=False)
        g.rod(frame, W(0.0, 0.0) + (0, 0, 1.2), W(0.62, 0.0), 0.035, 6)
        g.rod(frame, (0, 1.25, -0.6), (0.75, -0.75, -0.9), 0.03, 6)
        for tgt in (W(0.6, 0.0), W(0.0, 0.02), W(0.0, 0.95)): g.rod(al, (0.75, -0.75, -0.9), tgt, 0.006, 3, caps=False)
        for tgt in (W(0.6, 0.0), W(0.85, 0.0)): g.rod(al, (0, 2.3, -0.5), tgt, 0.006, 3, caps=False)
        tip = W(1.0, 0.3); g.rod(frame, tip, tip + (0.1, 0.5, 0.5), 0.015, 4)
        g.ball(glow('#ff2010', 3), *W(1.0, 0.0), 0.05, 6)
        # struts to the pod
        g.rod(frame, (0.3, 0.0, -0.9), (0.05, 1.22, -0.7), 0.035, 6); g.rod(frame, (0.3, 0.0, 0.7), (0.05, 1.22, 0.3), 0.035, 6)
        label(g, 'SF-07', 0.47, -0.3, 0.1, 0.16, '#8a8c80', E_)
        sticker(g, 'warn1', 0.455, -0.25, 0.75, 0.14, ry=E_, a=0.7)
    g.rod(frame, (0, 1.25, -2.7), (0, 1.25, 2.0), 0.05, 8); g.rod(frame, (0, 1.25, -0.5), (0, 2.3, -0.5), 0.025, 6); g.rod(al, (-0.75, -0.75, -0.9), (0.75, -0.75, -0.9), 0.03, 6)
    for z in (-2.6, 1.9): g.rod(al, (0, 2.3, -0.5), (0, 1.27, z), 0.006, 3, caps=False)
    B = Body([(-1.9, 0.03, 0.03, -0.4), (-1.6, 0.22, 0.2, -0.38), (-1.0, 0.4, 0.36, -0.33), (-0.2, 0.46, 0.42, -0.3), (0.7, 0.44, 0.4, -0.3), (1.4, 0.28, 0.28, -0.25), (1.9, 0.08, 0.12, -0.2)], 0.85)
    g.add(pod, B.skin(nz=24, na=24))
    g.add(Mat('plain', '#0a0e14', 0.06, 0.8), B.skin(-1.45, -0.5, 0.5, PI - 0.5, 10, 12, 0.01, bulge=0.12))
    for z in (-1.0, -0.5): g.tube(frame, B.hoop(z, 12, 0.02 if z == -0.5 else 0.1, 0.5, PI - 0.5), 0.02, 5)
    g.add(Mat('hull2', '#3a3e44', sc=0.5), B.plate(0.3, 1.2, 0.9, PI - 0.9, 0.05, 6, 8))
    for z in (-0.3, 0.2, 1.3): g.tube(k, B.hoop(z, 24, 0.005), 0.015, 4, caps=False)
    # the deck glowing in the rear cockpit
    g.add(Mat('plain', '#0a0e14', 0.06, 0.8), B.skin(-0.4, 0.25, 0.8, PI - 0.8, 6, 8, 0.01, bulge=0.06))
    g.add(glow('#30ff80', 2.5), B.skin(-0.3, 0.1, 1.2, PI - 1.2, 3, 4, 0.075))
    g.rod(al, (0, -0.4, -1.85), (0, -0.4, -2.5), 0.015, 5, 0.005)
    g.add(pod, sidep([(1.3, -0.1), (1.8, 0.6), (2.1, 0.6), (2.0, -0.2)], 0.05, 0.015))
    g.rod(al, (0.2, 0.05, 0.9), (0.35, 0.8, 1.5), 0.008, 4)
    with g.at(0, -0.72, 0.2, rx=PI / 2): vents(g, frame, 0, 0, 0, 0.3, 0.5, 6)
    g.mark('trail0', 6.0, 0.95, 1.8); g.mark('trail1', -6.0, 0.95, 1.8)


# ------------------------------------------------------------------ scooter
@piece(aor=0.8)
def c_scooter(g):
    """Aerol's skeletal scooter with a chemical engine and two riders."""
    f = painted('#b8a878', 0.45, 0.9); k = iron('#34363a'); st = steel('#a0a4a8'); red = enamel('#a83224'); grn = enamel('#2e7a40'); yel = enamel('#d0a020')
    with mirror(g):
        A1, A2, A3, A4, A5 = (0.42, -0.25, 1.3), (0.48, -0.25, -0.7), (0.18, 0.05, -1.6), (0.36, 0.55, 1.0), (0.4, 0.3, -0.9)
        g.tube(f, fillet([A1, A2, A3], 0.15, 3, False), 0.03, 8); g.tube(f, fillet([A1, A4, A5, A3], 0.15, 3, False), 0.028, 8)
        for a, b in ((A2, A5), ((0.45, -0.25, 0.3), A4), ((0.45, -0.25, 0.3), (0.38, 0.42, 0.05)), (A2, (0.38, 0.42, 0.05)), (A1, (0, -0.25, 1.3)), (A2, (0, -0.25, -0.7)), (A4, (0, 0.55, 1.0)), ((0.45, -0.25, 0.3), (0, -0.25, 0.3)), ((0.45, -0.25, 0.3), (0, -0.25, -0.7))):
            g.rod(f, a, b, 0.022, 6)
        for p in (A1, A2, A4, A5, (0.45, -0.25, 0.3)): g.ball(k, *p, 0.045, 8)
        tank(g, enamel('#c8c8c0'), (0.68, -0.05, 0.1), (0.68, -0.05, 1.35), 0.19, 18, k, 2)
        zlathe(g, red, [(0.193, 0.6), (0.193, 0.7)], 0.68, -0.05, 18); zlathe(g, yel, [(0.193, 0.7), (0.193, 0.78)], 0.68, -0.05, 18); zlathe(g, grn, [(0.193, 0.78), (0.193, 0.86)], 0.68, -0.05, 18)
        for z in (0.4, 1.05): g.rod(k, (0.45, -0.25, z), (0.68, -0.05, z), 0.02, 6); g.rod(k, (0.37, 0.45, z), (0.68, -0.05, z), 0.015, 5)
        g.tube(metal('#b87333'), spline([(0.68, -0.05, 1.35), (0.6, -0.1, 1.55), (0.3, 0.0, 1.5), (0.12, 0.05, 1.4)], 5), 0.025, 6)
        # attitude jets
        g.cc(k, 0.55, -0.2, -0.75, 0.12, 0.12, 0.14, 0.015)
        for d in ((1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, -1)):
            with g.at(m=align((0.55, -0.2, -0.75), A((0.55, -0.2, -0.75)) + d)): zlathe(g, st, [(0.02, 0.05), (0.045, 0.14), (0.04, 0.14), (0.015, 0.07)], n=8)
        # footrests and grips
        g.rod(st, (0.1, -0.4, -1.0), (0.4, -0.4, -1.0), 0.02); g.rod(st, (0.4, -0.4, -1.0), A2, 0.015)
        g.rod(st, (0.1, -0.42, -0.15), (0.42, -0.42, -0.15), 0.02); g.rod(st, (0.42, -0.42, -0.15), (0.46, -0.25, -0.15), 0.015)
        g.tube(st, fillet([(0.3, 0.0, -0.95), (0.28, 0.22, -0.85)], 0.05, 2, False), 0.015); g.rod(rubber(), (0.28, 0.2, -0.86), (0.27, 0.32, -0.84), 0.025)
        g.tube(st, [(0.42, 0.1, -0.1), (0.3, 0.25, -0.05)], 0.015); g.rod(rubber(), (0.3, 0.2, -0.05), (0.29, 0.32, -0.04), 0.025)
        sticker(g, 'warn0', 0.875, -0.05, 1.0, 0.12, ry=E_)
    g.rod(f, (0, -0.25, 1.3), (0, -0.25, -0.7), 0.03); g.rod(f, (0, -0.25, -0.7), (0, 0.05, -1.6), 0.03); g.rod(f, (-0.18, 0.05, -1.6), (0.18, 0.05, -1.6), 0.03)
    g.rod(f, (0, 0.05, -1.6), (0, 0.1, -2.1), 0.012, 5); g.ball(blink('#ff3020', 6, 0.4), 0, 0.1, -2.1, 0.035, 8)
    g.cyl(st, 0, -0.1, -1.5, 0.08, 0.12, 12, axis='-z'); g.add(glow('#fff0d8', 8), disc(0.065, 12), T(0, -0.1, -1.625) @ Rx(-PI / 2))
    # engine
    g.cc(Mat('hull2', '#70747a', sc=0.4), 0, 0.08, 1.2, 0.5, 0.45, 0.4, 0.03, seg=2)
    with g.at(0, 0.305, 1.2, rx=-PI / 2): vents(g, k, 0, 0, 0, 0.36, 0.28, 6)
    zlathe(g, st, [(0.1, 1.35), (0.16, 1.42), (0.16, 1.55), (0.12, 1.6)], 0, 0.08, 16)
    nozzle(g, 0, 0.08, 1.6, 0.3, 0.5, steel('#6a5a50', 0.4), '#ff9040', 10, 24, 12)
    g.mark('eng0', 0, 0.08, 2.1, 0.28)
    # seats and console
    for z in (-0.4, 0.45):
        g.add(leather('#3a2a20'), cushion(0.44, 0.1, 0.44, 0.3), T(0, -0.2, z)); g.cc(k, 0, -0.23, z, 0.4, 0.05, 0.4, 0.01)
        with g.at(0, 0.15, z + 0.27, rx=PI / 2 + 0.1): g.add(leather('#3a2a20'), cushion(0.42, 0.08, 0.55, 0.3), T(0, -0.04, 0)); g.cc(k, 0, -0.06, 0, 0.44, 0.03, 0.58, 0.01)
    with g.at(0, 0.28, -1.05, rx=-0.5):
        g.cc(k, 0, 0, 0, 0.46, 0.26, 0.08, 0.015); g.panel(art.scr('data0', 2.0), -0.06, 0.01, 0.043, 0.26, 0.18); g.panel(art.lit('leds', 2.5), 0.15, 0, 0.043, 0.08, 0.18)
    g.rod(f, (0, 0.2, -1.08), (0, -0.1, -1.2), 0.025)
    g.tube(rubber('#151515'), spline([(0.1, 0.2, -1.05), (0.3, -0.2, -0.6), (0.4, -0.3, 0.3), (0.2, -0.1, 1.05)], 6), 0.015, 5)
    # cargo lashed beneath
    g.cc(cloth('#6a5a40', 'hessian'), 0, -0.48, 0.75, 0.6, 0.35, 0.6, 0.06, seg=2)
    for z in (0.6, 0.9): g.cc(cloth('#c8a020'), 0, -0.48, z, 0.62, 0.37, 0.04, 0.01)
    with g.at(0, -0.12, -0.38): suit(g, '#b8b0a0', '#2e8a48', '#d0a040', 0.2, 0.46, False)
    with g.at(0, -0.12, 0.47): suit(g, '#8a8e96', '#c8c8c8', '#304050', 0.15, 0.48, False)
    for i, c in enumerate(('#c02020', '#e0b020', '#209040')): g.torus(cloth(c), 0, 0.66 + i * 0.025, -0.5, 0.163 - i * 0.006, 0.014, 18, 4)


# ------------------------------------------------------------------ Marcus Garvey
def _garvey(g, k=1.0):
    R = random.Random(21); r = 1.25
    base = Mat('hull', '#8a867c', sc=0.8, y=0.9); dk = Mat('hull2', '#5c5a56', sc=0.6); ir = iron('#3a3836', 0.5); st = steel('#8c8c88', 0.45)
    patches = [Mat('rpaint', sc=0.7), Mat('mplates2', sc=0.6), Mat('rust2', '#b0a8a0', sc=0.6), Mat('sheet', '#7a8088', sc=0.7), enamel('#8a3a28'), enamel('#b08a28'), enamel('#3a6a44'), Mat('corr', '#8a8478', sc=0.6), Mat('mplates', '#9a948a', sc=0.6)]
    zlathe(g, base, [(0, -4.6), (0.55, -4.6), (0.7, -4.5), (1.05, -4.1), (r, -3.6), (r, 3.9), (r * 0.92, 4.3), (0.7, 4.5), (0, 4.5)], n=40, angle=35)
    # patchwork plating
    for i in range(54):
        a = R.uniform(0, TAU); z = R.uniform(-3.5, 3.0); w = R.uniform(0.25, 0.8); L = R.uniform(0.4, 1.3); o = r + 0.008 + (i % 5) * 0.006
        zlathe(g, R.choice(patches), [(r, z), (o + 0.012, z + 0.015), (o + 0.012, z + L - 0.015), (r, z + L)], n=max(2, int(w * 7)), a0=a, a1=a + w, angle=30)
    # rasta band
    for i, c in enumerate(('#a82820', '#d0a020', '#2a7a3a')): zlathe(g, enamel(c), [(r + 0.06, -2.3 + i * 0.22), (r + 0.06, -2.08 + i * 0.22)], n=40)
    for z in (-3.55, -1.5, 0.6, 2.6, 3.85):
        zlathe(g, ir, [(r, z - 0.1), (r + 0.09, z - 0.07), (r + 0.09, z + 0.07), (r, z + 0.1)], n=40, angle=30)
    # docking collar and cockpit
    zlathe(g, st, [(0.5, -4.6), (0.62, -4.62), (0.66, -4.9), (0.5, -4.9), (0.48, -4.7), (0, -4.7)], n=28, angle=30)
    for i in range(8): a = i * TAU / 8; g.cc(ir, math.cos(a) * 0.68, math.sin(a) * 0.68, -4.8, 0.1, 0.1, 0.25, 0.02)
    for i in range(5):
        a = PI - 1.0 + i * 0.42
        zlathe(g, ir, [(1.1, -4.02), (1.24, -3.72)], n=3, a0=a - 0.02, a1=a + 0.36)
        zlathe(g, glow('#ffb860', 2.2), [(1.125, -3.99), (1.24, -3.75)], n=3, a0=a + 0.02, a1=a + 0.32)
    # name
    for sd in (1, -1):
        g.cc(enamel('#1c1c1a'), sd * (r + 0.05), 0.0, -0.45, 0.06, 0.5, 1.9, 0.02)
        label(g, 'MARCUS GARVEY', sd * (r + 0.085), 0.05, -0.45, 0.2, '#e8d8a0', sd * PI / 2, 'marker', 1.0, 0.3)
        label(g, 'ZION  PA-4471', sd * (r + 0.085), -0.14, -0.45, 0.09, '#c8c8b8', sd * PI / 2)
    # portholes
    for z, a in ((1.2, 0.5), (1.9, 0.5), (1.5, PI - 0.5), (-3.0, 0.3), (-3.0, PI - 0.3)):
        with g.at(m=align((math.cos(a) * r, math.sin(a) * r, z), (math.cos(a) * 3, math.sin(a) * 3, z))):
            zlathe(g, st, [(0.2, 0), (0.2, 0.1), (0.15, 0.12), (0.14, 0.08)], n=16, angle=30); g.add(glow('#ffc070', 2.5), disc(0.14, 16), T(0, 0, 0.09) @ Rx(PI / 2))
    # engine
    zlathe(g, dk, [(0.75, 4.45), (0.7, 4.8), (0.5, 5.0)], n=24)
    nozzle(g, 0, 0, 5.0, 0.95, 1.3, steel('#6a6058', 0.45), '#ff8030', 12, 32, 16)
    for i in range(6):
        a = i * TAU / 6; c, s_ = math.cos(a), math.sin(a); strut(g, ir, (c * 1.1, s_ * 1.1, 4.2), (c * 0.72, s_ * 0.72, 5.4), 0.05)
    g.mark('eng0', 0, 0, 6.3, 0.9)
    # outrigger tanks
    for i in range(4):
        a = i * TAU / 4 + PI / 4
        with g.at(rz=a):
            tank(g, [enamel('#b8b0a0'), Mat('rpaint', sc=0.6), enamel('#8a8478'), Mat('mplates', '#a09888', sc=0.5)][i], (1.75, 0, 1.0), (1.75, 0, 4.0), 0.36, 18, ir, 3)
            for z in (1.6, 3.4): g.beam(ir, (1.2, 0, z), (1.6, 0, z), 0.12, 0.2); g.rod(ir, (1.2, 0.4, z), (1.6, 0.1, z), 0.04, 6); g.rod(ir, (1.2, -0.4, z), (1.6, -0.1, z), 0.04, 6)
            nozzle(g, 1.75, 0, 3.95, 0.24, 0.45, ir, '#ff8030', 6, 14)
            g.tube(metal('#b87333'), spline([(1.75, 0, 1.05), (1.7, 0.1, 0.7), (1.4, 0.15, 0.75), (1.2, 0.1, 0.9)], 5), 0.04, 6)
            g.mark(f'eng{i + 1}', 1.75, 0, 4.4, 0.22)
            # thruster quad forward
            g.cc(dk, 1.35, 0, -3.1, 0.3, 0.3, 0.4, 0.03)
            for d in ((0, 1, 0), (0, -1, 0), (0, 0, -1)):
                with g.at(m=align((1.4, 0, -3.1), A((1.4, 0, -3.1)) + d)): zlathe(g, ir, [(0.04, 0.1), (0.09, 0.3), (0.08, 0.3), (0.03, 0.15)], n=8)
    # dorsal clutter: pipes, boxes, mast, dish
    for i in range(4):
        a = PI / 2 - 0.35 + i * 0.09; c, s_ = math.cos(a) * (r + 0.12), math.sin(a) * (r + 0.12)
        g.rod([metal('#b87333'), st, rubber(), enamel('#c8a020')][i], (c, s_, -3.3), (c, s_, 3.8), 0.035 + (i % 2) * 0.015, 6)
    for z in np.arange(-3, 3.8, 1.1):
        with g.at(rz=PI / 2 - 0.22): g.cc(ir, r + 0.1, 0, z, 0.16, 0.5, 0.06, 0.01)
    g.cc(dk, -0.1, r + 0.2, 1.6, 0.9, 0.5, 1.6, 0.04, seg=2)
    with g.at(-0.1, r + 0.45, 1.6, rx=-PI / 2): greeble(g, R, -0.4, -0.75, 0.4, 0.75, 14, [st, ir, enamel('#8a8478')], (0.03, 0.15), (0.1, 0.3), 0.01)
    with g.at(0.35, r + 0.2, 1.6, E_): vents(g, ir, 0, 0, 0, 1.0, 0.3, 5, 0.04)
    g.cc(Mat('foil', '#c8a050'), 0.1, r + 0.12, -0.6, 0.7, 0.3, 0.9, 0.05, seg=2)
    lattice(g, st, (0.2, r, -1.3), (0.2, r + 1.5, -1.3), 0.16, 0.015, 0.3, 3)
    g.ball(blink('#ff2010', 10, 0.3), 0.2, r + 1.55, -1.3, 0.07, 8)
    g.rod(st, (-0.3, r + 0.4, 2.1), (-0.4, r + 0.9, 2.1), 0.04)
    with g.at(-0.4, r + 0.9, 2.1, rx=-0.7, rz=0.3): dish(g, enamel('#c8c4b8'), 0.6)
    g.rod(st, (0.3, r + 0.4, 1.0), (0.8, r + 1.6, 1.6), 0.015, 4); g.rod(st, (0.2, r + 0.4, 1.1), (0.5, r + 1.2, 1.3), 0.012, 4)
    # radiator fins
    for sd in (1, -1):
        with g.at(rz=-0.0 if sd > 0 else PI):
            g.box(Mat('louver', '#8a8c90', sc=0.8), r + 0.1, -0.02, 1.0, r + 1.0, 0.02, 3.4, 0.01); g.rod(ir, (r, 0, 1.0), (r + 1.05, 0, 1.0), 0.04); g.rod(ir, (r, 0, 3.4), (r + 1.05, 0, 3.4), 0.04)
    g.ball(glow('#ff2010', 8), -r - 1.08, 0, 1.0, 0.07, 8); g.ball(glow('#20ff50', 8), r + 1.08, 0, 1.0, 0.07, 8)
    # belly grapple and cargo
    g.cc(dk, 0, -r - 0.15, -0.5, 0.8, 0.4, 2.4, 0.04)
    for z in (-1.3, 0.3):
        for sd in (-1, 1): g.tube(enamel('#c8a020'), [(sd * 0.3, -r - 0.3, z), (sd * 0.6, -r - 0.7, z), (sd * 0.3, -r - 1.0, z)], 0.06, 6, r2=0.03)
    g.cc(Mat('container', '#7a4a30', sc=0.5), 0, -r - 0.75, 2.4, 1.0, 0.8, 1.4, 0.03)
    for z in (2.0, 2.8): g.cc(ir, 0, -r - 0.75, z, 1.04, 0.84, 0.06, 0.01)
    for i in range(6):
        a = R.uniform(0, TAU); z = R.uniform(-3, 3)
        with g.at(m=align((math.cos(a) * (r + 0.07), math.sin(a) * (r + 0.07), z), (math.cos(a) * 3, math.sin(a) * 3, z))): sticker(g, R.choice(['warn0', 'warn2', 'warn3', 'scorch', 'ruststain']), 0, 0, 0, 0.3, a=0.8)
family('c_garvey', _garvey, aor=2.0)


# ------------------------------------------------------------------ Haniwa
@piece(aor=6)
def c_haniwa(g):
    """Haniwa: a sleek grey insect of a yacht, forty-five metres long."""
    sh = Mat('clean', '#8c9098', sc=2.5, r=0.3, y=0.5); sh2 = Mat('brushed', '#5a5e68', 0.28, 1.0, sc=3); dk = Mat('hull2', '#34363c', sc=1.5); chr_ = chrome('#c0c6d0', 0.15)
    win = glow('#ffd8a0', 2.5); blue = '#80b8ff'
    # abdomen in overlapping segments
    Ab = Body([(1.0, 1.3, 1.1, 0), (4, 3.0, 2.5, 0.2), (10, 4.2, 3.4, 0.4), (16, 3.6, 2.9, 0.2), (21, 1.8, 1.5, -0.2), (24, 0.5, 0.45, -0.5)], 0.9, 0.85)
    g.add(dk, Ab.skin(nz=24, na=28, off=-0.15))
    zs = [1.5, 5, 8.5, 12, 15.5, 19, 22.5]
    for a, b in zip(zs[:-1], zs[1:]):
        t, u = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 33), indexing='ij')
        g.add(sh, grid(Ab.p(a + (b - a + 0.5) * t, u * TAU, -0.12 + 0.4 * t ** 1.5 * (1 - 0.3 * (a / 20)))))
        g.add(sh2, grid(Ab.p(np.full_like(u[:2], b + 0.5), u[:2] * TAU, np.array([[0.4 * (1 - 0.3 * (a / 20))] * 33, [-0.2] * 33]))))
        g.tube(glow(blue, 3), Ab.hoop(b + 0.55, 32, -0.08), 0.05, 4, caps=False)
    nozzle(g, 0, -0.5, 23.6, 0.9, 1.6, sh2, blue, 10, 20)
    # thorax
    Th = Body([(-13.5, 1.2, 1.0, 0), (-11, 2.8, 2.2, 0.2), (-6, 3.4, 2.7, 0.3), (-1.5, 2.9, 2.3, 0.2), (1.8, 1.2, 1.0, 0)], 0.8, 0.8)
    g.add(sh, Th.skin(nz=28, na=32))
    g.add(sh2, Th.plate(-11.5, -1, PI / 2 - 0.5, PI / 2 + 0.5, 0.35, 12, 8, 0.15))
    g.add(dk, Th.plate(-10, -2, -PI / 2 - 0.6, -PI / 2 + 0.6, 0.3, 10, 8))
    for i in range(9):
        z = -10 + i * 0.95
        for a in (0.05, PI - 0.25): g.add(win, Th.skin(z, z + 0.7, a, a + 0.2, 1, 2, 0.03))
    # head
    Hd = Body([(-24, 0.15, 0.1, -0.6), (-22, 1.2, 0.8, -0.4), (-19, 2.1, 1.5, -0.1), (-15.5, 2.4, 1.9, 0.1), (-13, 1.1, 1.0, 0.1)], 0.85, 0.8)
    g.add(sh2, Hd.skin(nz=24, na=28))
    g.add(Mat('plain', '#0c1018', 0.05, 0.9), Hd.skin(-22.3, -17, 0.25, PI - 0.25, 10, 14, 0.04, bulge=0.15))
    g.add(win, Hd.skin(-21.5, -17.5, 0.05, 0.18, 8, 1, 0.04)); g.add(win, Hd.skin(-21.5, -17.5, PI - 0.18, PI - 0.05, 8, 1, 0.04))
    for z in (-20.5, -18.8): g.tube(chr_, Hd.hoop(z, 14, 0.16, 0.25, PI - 0.25), 0.06, 5)
    with mirror(g):
        # compound eye
        g.add(Mat('plain', '#1a2430', 0.08, 0.9), sphere(1.0, 20, 14), xf(1.9, 0.5, -17.5, 0.3, s=(0.7, 1.0, 1.6)))
        g.tube(chr_, spline([(0.7, 1.2, -20), (1.8, 3.2, -23.5), (3.2, 4.0, -28), (4.0, 3.8, -31)], 6), np.linspace(0.14, 0.03, 19), 6)
        g.ball(glow('#ff3020', 8), 4.0, 3.8, -31, 0.12, 8)
        g.tube(sh2, spline([(0.8, -1.0, -21.5), (1.6, -1.6, -24), (0.6, -1.8, -26.5)], 5), np.linspace(0.3, 0.05, 11), 8)
        # wings: long glassy vanes and engine booms
        g.add(sh, foil([(2.5, 1.0, 2, 7, 0.8), (6, 1.6, 7, 5.5, 0.5), (11, 1.8, 13, 4, 0.35)], 10))
        g.add(sh2, foil([(2.8, 2.2, -6, 5, 0.25), (8, 4.5, 2, 6, 0.15), (13, 6.0, 12, 5, 0.1), (15, 6.5, 20, 1.5, 0.05)], 8))
        for f in (0.25, 0.5, 0.75): g.tube(chr_, [(2.8, 2.35, -6 + 5 * f), (8, 4.6, 2 + 6 * f), (13, 6.07, 12 + 5 * f), (15, 6.53, 20 + 1.5 * f)], 0.05, 4, caps=False)
        g.tube(glow(blue, 4), [(2.5, 1.0, 1.95), (6, 1.6, 6.95), (11, 1.8, 12.95)], 0.07, 4, caps=False)
        E = Body([(9.5, 0.1, 0.1), (11, 0.9, 0.9), (14, 1.3, 1.3), (19, 1.2, 1.2), (21, 0.9, 0.9)])
        g.add(sh, E.skin(nz=16, na=20), T(11, 1.8, 0)); g.add(sh2, E.plate(13, 18, 0.6, 2.5, 0.15, 6, 6), T(11, 1.8, 0))
        g.tube(glow(blue, 4), E.hoop(12, 20, 0.03) + (11, 1.8, 0), 0.06, 4, caps=False)
        nozzle(g, 11, 1.8, 20.8, 1.0, 1.8, sh2, blue, 12, 20, 10)
        # grappling legs
        for i, z in enumerate((-10, -6.5, -3)):
            a, b, c, d = A((2.0, -1.4, z)), A((4.6, -2.6, z + (i - 1) * 1.5)), A((4.0, -6.0, z + (i - 1) * 2.2)), A((1.5, -7.6, z + (i - 1) * 2.0))
            g.ball(dk, *a, 0.6, 12); g.rod(sh, a, b, 0.4, 10, 0.3); g.ball(chr_, *b, 0.42, 12); g.rod(sh2, b, c, 0.3, 10, 0.2); g.ball(chr_, *c, 0.28, 10); g.rod(sh2, c, d, 0.2, 8, 0.05)
            strut(g, dk, a + (0.3, 0.6, 0), b + (-0.6, 0.3, 0), 0.12)
        label(g, 'HANIWA', 3.42, 1.3, -6, 0.7, '#20242a', E_, 'tech', 0.9, 0.1)
    g.add(sh2, foil([(0, 2.6, -8, 6, 0.5), (0, 4.5, -4, 3.5, 0.3), (0, 6, 0, 1, 0.1)], 8))
    # boarding tube
    P = spline([(0, -2.2, -6), (0.4, -3.6, -6.3), (0, -5.4, -6.5)], 8); g.tube(Mat('padding', '#c8c8c0', sc=1.5), P, 0.6 + 0.08 * np.sin(np.arange(len(P)) * 2.5), 12)
    g.mark('dock', 0, -7.0, -6.5); g.mark('eng0', 11, 1.8, 22.6, 1); g.mark('eng1', -11, 1.8, 22.6, 1)


# ------------------------------------------------------------------ trike
def _trike(g, c='#c01818', acc='#f0ece4', riders=False):
    body = Mat('fiberglass', c, r=0.18, y=0.3); wht = Mat('fiberglass', acc, r=0.2); k = Mat('carbon', sc=1.0); chr_ = chrome('#e4e6ea', 0.1); dk = plastic('#1c1c1e', 0.5); al = metal('#a0a4aa', 0.35)
    # chassis tub
    B = Body([(-1.45, 0.08, 0.06, 0.52), (-1.25, 0.26, 0.17, 0.55), (-0.85, 0.4, 0.26, 0.58), (-0.4, 0.46, 0.27, 0.55), (0.2, 0.5, 0.25, 0.5), (0.8, 0.52, 0.27, 0.52), (1.2, 0.44, 0.22, 0.55), (1.35, 0.3, 0.14, 0.56)], 0.7, 0.8, 0.5)
    g.add(body, B.skin(nz=32, na=32))
    g.add(k, B.skin(-1.2, 1.25, PI + 0.5, TAU - 0.5, 16, 10, 0.012))
    g.add(wht, B.skin(-1.42, -0.55, PI / 2 - 0.16, PI / 2 + 0.16, 12, 2, 0.004))
    for a in (0.1, PI - 0.22): g.add(wht, B.skin(-1.2, 1.3, a, a + 0.12, 20, 1, 0.004))
    # cockpit well and seats
    g.add(dk, B.skin(-0.55, 0.95, 0.75, PI - 0.75, 12, 10, 0.006))
    g.tube(chr_, np.vstack([B.line(-0.55, 0.95, 0.75, 12, 0.01), B.hoop(0.95, 8, 0.01, 0.75, PI - 0.75), B.line(0.95, -0.55, PI - 0.75, 12, 0.01), B.hoop(-0.55, 8, 0.01, PI - 0.75, 0.75)]), 0.015, 6, caps=False)
    lea = leather('#2a2420')
    for z, y in ((-0.15, 0.72), (0.55, 0.78)):
        g.add(lea, cushion(0.5, 0.1, 0.45, 0.3), T(0, y - 0.08, z))
        with g.at(0, y + 0.25, z + 0.3, rx=PI / 2 + 0.25): g.add(Mat('tufted', '#3a2c24', sc=0.5), cushion(0.48, 0.1, 0.55, 0.3), T(0, -0.05, 0)); g.add(body, superellipsoid(0.54, 0.08, 0.6, 0.5), T(0, -0.07, 0))
    g.mark('seat0', 0, 0.76, -0.15); g.mark('seat1', 0, 0.82, 0.55)
    # screen, bars, dash
    u, v = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 5))
    S = np.stack([u * (0.36 - v * 0.08), 0.8 + v * 0.32 - u ** 2 * 0.06, -0.85 + v * 0.35 + u ** 2 * 0.2], -1)
    g.add(glass('#8090a0', 0.25), grid(S)); g.tube(chr_, S[-1], 0.01, 5)
    g.tube(chr_, spline([(-0.36, 1.0, -0.5), (-0.2, 1.02, -0.6), (0, 0.95, -0.62), (0.2, 1.02, -0.6), (0.36, 1.0, -0.5)], 4), 0.016, 6)
    g.rod(al, (0, 0.75, -0.7), (0, 0.95, -0.62), 0.025)
    with g.at(0, 0.9, -0.7, rx=-0.7): g.cc(dk, 0, 0, 0, 0.26, 0.12, 0.04, 0.01); g.panel(art.scr('data2', 1.8), 0, 0, 0.022, 0.22, 0.09)
    # nose lamp and front wheel
    g.add(chr_, sphere(0.1, 16), xf(0, 0.55, -1.4, s=(1.3, 0.7, 0.8))); g.add(glow('#fff4e0', 5), sphere(0.085, 14), xf(0, 0.55, -1.43, s=(1.3, 0.65, 0.7)))
    wheel(g, 0, 0.31, -1.15, 0.31, 0.16, chr_, spokes=5)
    g.add(body, lathe([(0.35, -0.1), (0.37, -0.06), (0.37, 0.06), (0.35, 0.1)], 16, PI * 1.2, PI * 1.95), T(0, 0.31, -1.15) @ Rz(-PI / 2))
    g.add(body, lathe([(0.345, -0.1), (0.365, -0.06), (0.365, 0.06), (0.345, 0.1)], 16, PI * 1.2, PI * 1.95, inside=True), T(0, 0.31, -1.15) @ Rz(-PI / 2))
    with mirror(g):
        g.rod(rubber(), (0.27, 1.01, -0.55), (0.38, 1.0, -0.49), 0.022, 8)
        g.rod(chr_, (0.25, 1.02, -0.57), (0.36, 1.2, -0.6), 0.008); g.add(body, sphere(0.06, 10), xf(0.38, 1.22, -0.6, s=(1.3, 0.8, 0.5)))
        strut(g, chr_, (0.11, 0.31, -1.15), (0.11, 0.6, -1.0), 0.025)
        # rear wheel, spat and suspension
        wheel(g, 0.78, 0.33, 0.8, 0.33, 0.3, chr_, spokes=6)
        fp = [(0.37, -0.17), (0.4, -0.12), (0.41, 0), (0.4, 0.12), (0.37, 0.17)]; FM = T(0.78, 0.33, 0.8) @ Rz(-PI / 2)
        g.add(body, lathe(fp, 20, PI * 1.08, PI * 1.92), FM); g.add(dk, lathe([(a - 0.012, b) for a, b in fp], 20, PI * 1.08, PI * 1.92, inside=True), FM)
        g.add(wht, lathe([(0.414, -0.03), (0.414, 0.03)], 20, PI * 1.08, PI * 1.92), FM)
        g.rod(al, (0.7, 0.36, 0.8), (0.7, 0.72, 0.8), 0.015)
        g.rod(al, (0.4, 0.4, 0.6), (0.7, 0.33, 0.8), 0.03); g.rod(al, (0.4, 0.4, 1.0), (0.7, 0.33, 0.8), 0.03)
        spring(g, chr_, (0.45, 0.75, 0.7), (0.62, 0.4, 0.8), 0.04, 0.01, 7); g.rod(chr_, (0.45, 0.75, 0.7), (0.62, 0.4, 0.8), 0.018); g.rod(chr_, (0.4, 0.7, 0.7), (0.46, 0.76, 0.7), 0.03)
        # side intake and exhaust
        with g.at(m=B.frame(0.0, -0.15, 0.0) @ Rz(PI / 2)): vents(g, k, 0, 0, 0, 0.4, 0.12, 4, 0.03)
        zlathe(g, chr_, [(0.05, 0.9), (0.06, 1.0), (0.06, 1.45), (0.05, 1.45), (0.045, 1.3)], 0.25, 0.36, 14)
        g.cc(glow('#ff1a10', 4), 0.2, 0.6, 1.345, 0.2, 0.05, 0.03, 0.01)
        g.cc(k, 0.5, 0.36, 0.0, 0.14, 0.03, 0.7, 0.01)
        label(g, 'H2', 0.512, 0.56, 0.3, 0.08, '#f0f0f0', E_, 'wide', 1, 0)
    g.mark('exh0', 0.25, 0.36, 1.47); g.mark('exh1', -0.25, 0.36, 1.47)
    with g.at(0, 0.5, 1.33): vents(g, k, 0, 0, 0, 0.3, 0.08, 3)
    # roll hoop
    g.tube(chr_, spline([(-0.4, 0.7, 1.0), (-0.3, 1.35, 1.05), (0, 1.45, 1.07), (0.3, 1.35, 1.05), (0.4, 0.7, 1.0)], 5), 0.025, 8)
    if riders:
        with g.at(0, 0.78, -0.12): suit(g, '#e8e4dc', c, '#202830', 0.3, 0.4, False)
family('c_trike', _trike, ground=True, aor=0.8)
family('c_trike2', _trike, '#e8e8e8', '#30343a', True, ground=True, aor=0.8, lods=((0.4, 0.03), (0.15, 0.08)))


# ------------------------------------------------------------------ Straylight cart
@piece(ground=True, aor=0.8)
def c_cart(g):
    """Six-wheeled service cart of Villa Straylight."""
    body = Mat('enamel', '#8a2a20', r=0.4, y=1.0, z=1.0); k = iron('#2c2c2e', 0.55); st = steel('#8a8c90'); br = brass('#b08a48', 0.35); pad = Mat('tufted', '#4a3a2c', sc=0.6); lea = leather('#3a2c22')
    g.cc(k, 0, 0.36, 0, 1.15, 0.16, 2.3, 0.03)
    g.add(body, hard([sec(z, [(0, 0.2), (0.6, 0.2), (0.68, 0.12), (0.68, -0.1), (0, -0.1)], w, h, 0.5) for z, w, h in ((-1.25, 0.85, 0.6), (-1.15, 1, 1), (1.15, 1, 1), (1.25, 0.9, 0.8))], 0.025, 2))
    g.box(Mat('diamond', '#707478', sc=0.6), -0.58, 0.7, -0.75, 0.58, 0.715, 0.0, 0)
    # cowl
    g.add(body, hard([sec(z, [(0, 0.3), (0.55, 0.28), (0.64, 0.15), (0.64, 0), (0, 0)], w, h, 0.68) for z, w, h in ((-1.22, 0.8, 0.3), (-1.05, 1, 0.8), (-0.75, 1, 1.0))], 0.03, 2))
    with g.at(0, 0.86, -0.745): g.panel(art.M('luxpanel'), 0, 0, 0.005, 0.9, 0.16); g.panel(art.lit('leds', 2.5), -0.3, 0, 0.008, 0.2, 0.08)
    g.rod(k, (0.3, 0.85, -0.75), (0.3, 1.08, -0.5), 0.02); g.add(lea, torus(0.15, 0.018, 20, 6), xf(0.3, 1.08, -0.5, rx=0.8))
    for a in (0, 2.1, 4.2): g.add(st, tube([(0, 0, 0), (math.cos(a) * 0.15, 0, math.sin(a) * 0.15)], 0.01, 4), xf(0.3, 1.08, -0.5, rx=0.8))
    # bench
    g.cc(k, 0, 0.76, 0.25, 1.2, 0.12, 0.55, 0.02); g.add(pad, cushion(1.24, 0.14, 0.6, 0.25), T(0, 0.8, 0.25))
    with g.at(0, 1.2, 0.6, rx=PI / 2 + 0.15): g.add(pad, cushion(1.24, 0.13, 0.55, 0.25), T(0, -0.06, 0)); g.cc(k, 0, -0.09, 0, 1.26, 0.05, 0.57, 0.01)
    g.mark('seat0', 0.3, 0.93, 0.22); g.mark('seat1', -0.3, 0.93, 0.22)
    # motor housing with louvres
    g.cc(Mat('hull2', '#5a5c60', sc=0.5), 0, 0.9, 0.98, 1.2, 0.42, 0.5, 0.03, seg=2)
    with g.at(0, 0.9, 1.232): vents(g, st, 0, 0, 0, 0.9, 0.28, 6, 0.04, glow('#ff6020', 0.6))
    g.mark('spark', 0, 0.9, 1.28)
    for sx in (-1, 1): g.cc(glow('#ff2010', 4), sx * 0.56, 0.58, 1.255, 0.12, 0.08, 0.03, 0.01)
    g.cc(rubber(), 0, 0.42, 1.3, 1.3, 0.12, 0.1, 0.03); g.cc(rubber(), 0, 0.42, -1.3, 1.3, 0.12, 0.1, 0.03)
    g.box(Mat('hazard', sc=0.4), -0.5, 0.47, 1.245, 0.5, 0.56, 1.256, 0)
    # a strapped trunk of somebody's effects
    g.cc(Mat('bleather'), -0.25, 1.25, 0.98, 0.6, 0.28, 0.4, 0.03, seg=2)
    for x in (-0.42, -0.08): g.cc(lea, x, 1.25, 0.98, 0.04, 0.3, 0.42, 0.005)
    g.cyl(cloth('#6a2a24', 'carpet'), 0.1, 1.22, 1.05, 0.11, 0.5, 12, axis='x')
    with mirror(g):
        for z in (-0.85, 0, 0.85):
            wheel(g, 0.78, 0.3, z, 0.3, 0.26, st, rubber('#2a2a2a', 0.9), 6, 22, True, br)
            g.rod(k, (0.5, 0.34, z), (0.7, 0.3, z), 0.04)
        g.cc(body, 0.78, 0.66, 0, 0.32, 0.05, 2.4, 0.02); g.cc(br, 0.945, 0.66, 0, 0.015, 0.03, 2.3, 0)
        g.tube(br, fillet([(0.64, 0.7, 0.62), (0.64, 1.62, 0.66), (0.5, 1.7, 0.68)], 0.12, 4, False), 0.022, 8)
        g.tube(br, fillet([(0.66, 0.9, 0.0), (0.66, 1.12, 0.05), (0.66, 1.12, 0.5)], 0.06, 3, False), 0.018, 6)
        g.cyl(br, 0.42, 0.6, -1.22, 0.1, 0.08, 16, axis='-z'); g.add(glow('#fff0d0', 8), disc(0.08, 16), T(0.42, 0.6, -1.305) @ Rx(-PI / 2))
        label(g, 'T-A  114', 0.684, 0.55, -0.42, 0.09, '#d8c8a0', E_, 'roman', 0.9, 0.4)
        sticker(g, 'ruststain', 0.684, 0.52, 0.45, 0.3, 0.2, E_, 0.6)
    g.rod(br, (-0.5, 1.7, 0.68), (0.5, 1.7, 0.68), 0.022, 8)
    g.cyl(k, 0.45, 1.71, 0.68, 0.05, 0.04, 10); g.ball(blink('#ffa020', 6, 0.8), 0.45, 1.79, 0.68, 0.06, 10)
    g.tube(rubber(), spline([(0.5, 0.75, 1.2), (0.7, 0.6, 1.35), (0.6, 0.4, 1.3), (0.4, 0.36, 1.1)], 5), 0.02, 5)
    # the Braun, riding behind the seat
    with g.at(0.0, 1.44, 0.66, sc=1.6):
        b = Mat('plastic', '#e0ddd4', 0.5); g.ball(b, 0, 0.1, 0, 0.06, 14)
        for sx in (-1, 1):
            for i in range(3): z = -0.04 + i * 0.04; g.tube(k, [(sx * 0.04, 0.1, z), (sx * 0.11, 0.16, z * 1.5), (sx * 0.13, 0.0, z * 2)], 0.006, 4)
        g.ball(blink('#ff2010', 10, 0.6), 0, 0.12, 0.058, 0.016, 8); g.ball(blink('#ff2010', 10, 0.6), 0, 0.12, -0.058, 0.016, 8)
