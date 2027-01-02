# Craft for the courses. Nose toward -z; flying craft are centred on the origin, road craft stand on y=0.
import math, random
import numpy as np
from courseskit import *
from craftlib import mirror
from kit import piece as _piece, family as _family

DEPS = ('craftlib.py', 'courseskit.py')
def piece(**k): return _piece(**{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.5, 0.02), (0.2, 0.06)), **k})
def family(n, f, *a, **k): _family(n, f, *a, **{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.5, 0.02), (0.2, 0.06)), **k})

NEONC = '#40e0ff'   # recoloured per course at run time


def lit(e=5.0, c=NEONC): return glow(c, e)


# ------------------------------------------------------------------ icebreaker
@piece(aor=0.6)
def c_icebreaker(g):
    """The cowboy's intrusion program: a long-nosed interceptor of ceramic plate over a dark machined core."""
    cer = skin('#aeb4bc', 0.28, sc=0.9, y=0.3); gun = skin('#3c424c', 0.35, 0.6, sc=0.7); core = mech('#4a505c', 0.6)
    obs = Mat('brushed', '#20242c', 0.14, 1.0, y=0.4); chr_ = chrome('#c8d0dc', 0.15); acc = skin('#8a3a24', 0.35, sc=0.7)
    # machined core
    C = Shell([(-1.9, 0.01, -0.03, -0.05), (-1.3, 0.12, 0.06, -0.1), (-0.5, 0.26, 0.16, -0.16), (0.3, 0.34, 0.2, -0.18), (1.0, 0.28, 0.17, -0.15), (1.2, 0.2, 0.13, -0.12)], 0.75)
    g.add(core, C.skin(nz=28, na=20))
    # ceramic armour laid over it in separate plates
    for z0, z1 in ((-1.85, -1.25), (-1.22, -0.62)):
        for a0, a1 in both(0.08, 1.5): g.add(cer, C.plate(z0, z1, a0, a1, 0.025, 6, 6))
    for z0, z1 in ((-0.6, -0.1), (-0.07, 0.5), (0.53, 1.1)):
        for a0, a1 in both(0.1, 0.85): g.add(cer if z0 < 0.5 else gun, C.plate(z0, z1, a0, a1, 0.035, 5, 5, skew=0.08))
        for a0, a1 in both(-1.3, -0.12): g.add(gun, C.plate(z0, z1, a0, a1, 0.03, 5, 5))
    for a0, a1 in both(0.9, 1.25): g.add(acc, C.plate(0.55, 1.05, a0, a1, 0.04, 4, 3))
    # canopy of black glass over the core light
    K = Shell([(-0.75, 0.02, 0.15, 0.12), (-0.4, 0.13, 0.27, 0.14, 0.16), (0.05, 0.17, 0.33, 0.16, 0.19), (0.5, 0.1, 0.26, 0.16, 0.18), (0.7, 0.02, 0.2, 0.16)], 0.8)
    g.add(obs, K.skin(nz=16, na=16, a0=-0.2, a1=PI + 0.2))
    for z in (-0.35, 0.05, 0.4): g.tube(chr_, K.hoop(z, 10, 0.006, 0, PI), 0.01, 4)
    g.tube(lit(4), K.line(-0.6, 0.55, PI / 2, 12, 0.006), 0.008, 4, caps=False)
    # dorsal spine
    for i in range(6): g.cc(gun, 0, 0.21 - i * 0.006, 0.62 + i * 0.09, 0.12, 0.05, 0.05, 0.01)
    g.tube(lit(4), C.line(-1.85, -0.7, PI / 2, 10, 0.02), 0.008, 4, caps=False)
    # main engine
    zlathe(g, gun, [(0.24, 0.95), (0.25, 1.1), (0.22, 1.22)], 0, 0.0, 20, angle=40)
    jet(g, 0, 0.0, 1.15, 0.2, 0.28, metal('#5a5c62', 0.35), NEONC, 8, 18, 12)
    g.mark('eng0', 0, 0.0, 1.4, 0.15)
    g.add(gun, sidep([(-0.2, -0.15), (0.7, -0.36), (1.05, -0.36), (1.0, -0.12)], 0.04, 0.01))
    with mirror(g):
        g.tube(lit(4), C.line(-1.8, 1.05, 0.0, 24, 0.012), 0.009, 4, caps=False)
        # engine nacelle
        N = Shell([(-0.55, 0.09, 0.04, -0.14, -0.05, 0.5), (-0.3, 0.15, 0.1, -0.19, -0.05, 0.52), (0.6, 0.16, 0.11, -0.19, -0.05, 0.52), (1.05, 0.12, 0.07, -0.16, -0.05, 0.52)], 0.6)
        g.add(gun, N.skin(nz=14, na=16))
        g.add(cer, N.plate(-0.45, 0.3, 0.3, 2.6, 0.025, 6, 8)); g.add(cer, N.plate(0.34, 0.95, 0.3, 2.6, 0.025, 5, 8))
        g.add(paint('#08080a', 0.6), N.skin(-0.56, -0.55, nz=1, na=16, caps=True))
        g.tube(chr_, N.hoop(-0.55, 16, 0.005), 0.012, 4, caps=False)
        g.add(lit(2), disc(0.06, 12), T(0.5, -0.05, -0.565) @ Rx(-PI / 2))
        with g.at(m=N.frame(0.6, 0.0, 0.0) @ Rz(PI / 2)): vents(g, core, 0, 0, 0, 0.3, 0.1, 5, 0.02)
        jet(g, 0.52, -0.05, 1.02, 0.11, 0.18, metal('#5a5c62', 0.35), NEONC, 6, 14, 8)
        # main wing with separate flap and leading edge
        W = [(0.6, -0.04, -0.25, 1.15, 0.1), (1.0, -0.07, 0.2, 0.85, 0.07), (1.5, -0.14, 0.72, 0.5, 0.04)]
        g.add(gun, wing(W, 8, c0=0.0, c1=0.74)); g.add(cer, wing(W, 6, c0=0.12, c1=0.6, grow=1.25)); g.add(cer, wing(W, 4, c0=0.78, c1=1.0, grow=1.3))
        g.tube(lit(4), along(W, 0.0), 0.01, 4, caps=False); g.tube(lit(2.5), along(W, 0.76), 0.008, 4, caps=False)
        g.add(acc, wing([(1.2, -0.098, 0.408, 0.71, 0.058), (1.28, -0.109, 0.49, 0.654, 0.053)], 6, c0=0.12, c1=0.6, grow=1.35))
        # wingtip lance
        P = Shell([(0.1, 0.005, -0.135, -0.145, -0.14, 1.52), (0.5, 0.05, -0.09, -0.19, -0.14, 1.52), (1.2, 0.06, -0.08, -0.2, -0.14, 1.52), (1.4, 0.035, -0.105, -0.175, -0.14, 1.52)], 0.8)
        g.add(cer, P.skin(nz=12, na=12)); g.add(lit(6), disc(0.03, 10), T(1.52, -0.14, 1.405) @ Rx(PI / 2))
        g.add(gun, wing([(0, 0, 0.75, 0.55, 0.03), (0.32, 0, 1.15, 0.25, 0.015)], 5), T(1.52, -0.12, 0) @ Rz(1.2))
        g.add(gun, wing([(0, 0, 0.9, 0.4, 0.03), (0.22, 0, 1.2, 0.18, 0.015)], 5), T(1.52, -0.16, 0) @ Rz(-1.3))
        # canted tail
        Tl = [(0, 0, 0.55, 0.6, 0.05), (0.3, 0, 0.85, 0.4, 0.035), (0.55, 0, 1.15, 0.22, 0.02)]
        Mt = T(0.5, 0.08, 0) @ Rz(1.15)
        g.add(cer, wing(Tl, 6), Mt); g.add(lit(3.5), tube(along(Tl, 0.0), 0.008, 4, caps=False), Mt)
        # canard and gun
        g.add(cer, wing([(0.15, 0.0, -1.15, 0.35, 0.035), (0.55, -0.03, -0.85, 0.14, 0.015)], 5))
        g.rod(gun, (0.36, -0.14, -0.2), (0.36, -0.14, -0.7), 0.035, 8); g.rod(chr_, (0.36, -0.14, -0.7), (0.36, -0.14, -1.15), 0.016, 6)
        for i in range(4): g.torus(gun, 0.36, -0.14, -0.76 - i * 0.07, 0.026, 0.007, 8, 4, axis='z')
        g.ball(lit(5), 0.36, -0.14, -1.16, 0.018, 6)
        tag(g, 'OS-7', 0.685, -0.05, 0.0, 0.06, '#d0d4da', E_, 'tech', 0)
    g.mark('trail0', 1.52, -0.14, 1.42); g.mark('trail1', -1.52, -0.14, 1.42); g.mark('gun0', 0.36, -0.14, -1.2); g.mark('gun1', -0.36, -0.14, -1.2)


@piece(aor=0.4)
def c_shard(g):
    """One of the loose blades that orbit the icebreaker."""
    S = Shell([(-0.32, 0.004, 0.004, -0.004), (0.05, 0.05, 0.025, -0.025), (0.22, 0.02, 0.012, -0.012)], 1.0)
    g.add(skin('#a8acb4', 0.3, sc=0.5), S.skin(nz=6, na=8))
    g.add(lit(4), disc(0.012, 6), T(0, 0, 0.225) @ Rx(PI / 2))
    for a in (0, PI): g.tube(lit(3), S.line(-0.2, 0.2, a, 6, 0.003), 0.005, 3, caps=False)


# ------------------------------------------------------------------ Kuang
@piece(aor=1.2)
def c_kuang(g):
    """Kuang Grade Mark Eleven's sting: an obsidian shark of overlapping armour, ten metres long."""
    hide = scales('#262a34', sc=0.8, y=0.3); plate = Mat('brushed', '#3e4452', 0.22, 1.0, sc=1.5, y=0.6); glassb = Mat('plain', '#1c1f28', 0.1, 0.9, y=0.2)
    edge = chrome('#8a94a8', 0.2); G = '#40ffb0'; inner = mech('#30343c', 1.2)
    def shp(z, a, x, y, w, h):
        top = np.maximum(np.sin(a), 0); return x * (1 - 0.15 * top ** 4), y * (1 + 0.12 * top ** 8)
    B = Body([(-4.8, 0.02, 0.02, -0.15), (-4.4, 0.18, 0.12, -0.12), (-3.7, 0.4, 0.3, -0.07), (-2.9, 0.6, 0.52, 0), (-1.9, 0.76, 0.76, 0.05), (-0.9, 0.86, 0.94, 0.08), (0.2, 0.82, 0.92, 0.08),
              (1.3, 0.62, 0.72, 0.06), (2.4, 0.38, 0.46, 0.03), (3.4, 0.19, 0.26, 0), (4.1, 0.11, 0.17, 0), (4.5, 0.05, 0.1, 0)], 0.95, 0.82, shape=shp)
    g.add(hide, B.skin(nz=60, na=32))
    # skull shield
    g.add(glassb, B.plate(-4.7, -2.5, 0.35, PI - 0.35, 0.05, 12, 12, 0.1))
    g.add(plate, B.plate(-4.3, -2.7, PI / 2 - 0.18, PI / 2 + 0.18, 0.06, 8, 3, 0.2, lift=0.03))
    # vertebral armour, each scute overlapping the next and carrying a swept spine
    zs = np.linspace(-2.5, 3.9, 17)
    for i, (a, b) in enumerate(zip(zs[:-1], zs[1:])):
        k = float(B.f(a)[1]) / 0.94
        g.add(plate if i % 3 else glassb, B.plate(a, b + 0.08, PI / 2 - 0.62, PI / 2 + 0.62, 0.07 * k + 0.015, 4, 8, 0.2))
        if not (-1.3 < a < 0.8) and i < 14:
            p = B.p(a + 0.15, PI / 2, 0.04); L = 0.5 * k + 0.1
            g.add(glassb, sidep([(p[2] - 0.1, p[1] - 0.03), (p[2] + L * 0.9, p[1] + L * 0.55), (p[2] + 0.25, p[1] - 0.03)], 0.05 * k + 0.02, 0.01))
        if 3 < i < 14:
            for a0, a1 in both(0.1, 0.82):
                g.add(glassb if i % 2 else plate, B.plate(a + 0.12, b + 0.14, a0, a1, 0.05 * k + 0.012, 4, 5, 0.2))
            for a0, a1 in both(-0.75, -0.12):
                if i < 12: g.add(plate, B.plate(a + 0.05, b + 0.05, a0, a1, 0.035 * k + 0.01, 3, 4, 0.2))
    # light leaking between the plates
    for a in (0.0, PI): g.tube(lit(4, G), B.line(-1.3, 4.2, a, 36, 0.01), 0.018, 4, caps=False)
    for a in (PI / 2 - 0.68, PI / 2 + 0.68): g.tube(lit(2.5, G), B.line(-2.4, 3.8, a, 36, 0.012), 0.013, 4, caps=False)
    g.add(Mat('circuit', '#80ffc0', e=0.7, sc=1.5), B.skin(-1.6, 1.6, -PI / 2 - 0.5, -PI / 2 + 0.5, 12, 6, 0.008))
    for sd in (1, -1):
        A_ = lambda a: a if sd > 0 else PI - a
        # gill slits under raised louvres
        a0, a1 = (-0.55, 0.5) if sd > 0 else (PI - 0.5, PI + 0.55)
        g.add(inner, B.skin(-2.45, -1.35, a0, a1, 6, 6, 0.01))
        for i in range(5):
            z = -2.4 + i * 0.21
            pts = [B.p(z + 0.14 * math.cos(t * 3), A_(-0.5 + t), 0.03) for t in np.linspace(0, 1, 8)]
            g.tube(lit(6, G), pts, 0.02, 4, caps=False)
            g.tube(plate, [q + (sd * 0.03, 0, 0.07) for q in pts], 0.035, 5)
        # eyes: a cluster of sensors under a brow
        for j, (z, a, r) in enumerate(((-3.6, 0.22, 0.075), (-3.85, 0.18, 0.04), (-3.38, 0.2, 0.035))):
            p = B.p(z, A_(a), 0.01); g.ball(glow('#ff2050', 8), *p, r, 10, sc=(0.7, 0.8, 1.4))
        g.tube(edge, [B.p(-4.0 + t * 0.8, A_(0.36 + 0.1 * math.sin(t * PI)), 0.04) for t in np.linspace(0, 1, 8)], 0.025, 5)
        # jaw
        jaw = [B.p(-4.2 + t * 1.2, A_(-1.35 + 0.95 * t ** 0.7), 0.012) for t in np.linspace(0, 1, 12)]
        g.tube(lit(3, G), jaw, 0.02, 4, caps=False)
        for i in range(1, 11):
            p = jaw[i]; g.rod(edge, p, p + (0, -0.12 + i * 0.005, 0.03), 0.025, 4, 0.002)
        # flank spines
        for i in range(7):
            z = -0.8 + i * 0.5; p = B.p(z, A_(0.86)); n = B.n(z, A_(0.86)); k = 1 - i * 0.09
            g.rod(edge, p, p + n * 0.16 * k + (0, 0, 0.45 * k), 0.045 * k, 5, 0.003)
    def fin(secs, M=None, ribs=3):
        g.add(hide, foil(secs, 10), M)
        g.add(glassb, wing(secs[:-1] if len(secs) > 2 else secs, 6, c0=0.0, c1=0.3, grow=1.15), M)
        g.add(lit(4, G), tube(along(secs, 0.0), 0.018, 4, caps=False), M)
        g.add(lit(2.5, G), tube(along(secs[1:] if len(secs) > 2 else secs, 1.0), 0.012, 4, caps=False), M)
        for j in range(ribs):
            f = 0.4 + j * 0.18
            for sg in (1, -1):
                S = A(secs[:-1]); span = norm(np.gradient(S[:, :3], axis=0)); up = norm(np.cross((0, 0, 1.0), span))
                pts = S[:, :3] + A((0, 0, 1.0)) * (S[:, 3:4] * f) + up * S[:, 4:5] * 0.42 * sg * (1.1 - f * 0.6)
                g.add(plate, tube(pts, 0.02, 4, caps=False), M)
    fin([(0, 0.85, -1.3, 2.1, 0.26), (0, 1.4, -0.85, 1.55, 0.19), (0, 1.95, -0.25, 1.05, 0.13), (0, 2.45, 0.35, 0.6, 0.08), (0, 2.8, 0.9, 0.15, 0.03)])
    fin([(0, 0.38, 2.4, 0.6, 0.09), (0, 0.7, 2.8, 0.32, 0.05), (0, 0.95, 3.15, 0.08, 0.02)], ribs=0)
    fin([(0, -0.32, 2.5, 0.55, 0.09), (0, -0.62, 2.9, 0.3, 0.05), (0, -0.85, 3.2, 0.08, 0.02)], ribs=0)
    fin([(0, 0.0, 3.7, 1.0, 0.18), (0, 0.7, 4.15, 0.88, 0.14), (0, 1.4, 4.7, 0.68, 0.1), (0, 2.1, 5.3, 0.44, 0.07), (0, 2.8, 5.95, 0.1, 0.02)], ribs=2)
    fin([(0, 0.0, 3.75, 0.95, 0.17), (0, -0.55, 4.15, 0.76, 0.12), (0, -1.1, 4.6, 0.54, 0.09), (0, -1.75, 5.2, 0.12, 0.02)], ribs=2)
    for sd in (1, -1):
        M = Sc(sd, 1, 1)
        fin([(0.55, -0.35, -1.7, 1.7, 0.22), (1.2, -0.5, -1.3, 1.4, 0.17), (2.0, -0.7, -0.7, 1.0, 0.12), (2.7, -0.88, -0.05, 0.6, 0.07), (3.3, -1.0, 0.6, 0.15, 0.02)], M)
        fin([(0.35, -0.3, 1.4, 0.8, 0.1), (0.75, -0.55, 1.85, 0.5, 0.07), (1.1, -0.75, 2.3, 0.1, 0.02)], M, 0)
        fin([(0.12, 0, 2.9, 1.0, 0.07), (0.5, 0, 3.6, 0.3, 0.03)], M, 0)
    g.mark('eng0', 0, 0, 4.6, 0.5); g.mark('trail0', 3.3, -1.0, 0.75); g.mark('trail1', -3.3, -1.0, 0.75); g.mark('trail2', 0, 2.8, 6.0)
    g.mark('gun0', 1.2, -0.5, -1.5); g.mark('gun1', -1.2, -0.5, -1.5)


# ------------------------------------------------------------------ Nightwing
@piece(aor=1.2)
def c_nightwing(g):
    """Screaming Fist microlight: a battened delta sail over a tandem pod carrying pilot and deck."""
    cl = sail('#4a505c', sc=1.2, x=0.5); cl2 = sail('#3a3f4a', sc=1.2, x=0.5); frame = Mat('carbon', sc=2); al = metal('#6a6e76', 0.35)
    pod = skin('#4c525c', 0.4, sc=1.2, y=0.6); k = rubber(); dark = skin('#2e3238', 0.45, sc=1.2)
    NB = 8
    def W(u, v, sd=1, lift=0.0):
        u, v = np.broadcast_arrays(A(u), A(v))
        lead = -2.7 + u * 4.1 + 0.25 * u ** 3; chord = 4.4 - u * 3.5
        sc = np.sin((u * NB % 1) * PI)
        chord = chord * (1 - 0.07 * sc * np.clip(v * 2 - 1, 0, 1))
        y = 1.3 - u * 0.3 + np.sin(v * PI) ** 0.8 * 0.26 * (1 - u * 0.6) + sc * 0.06 * np.sin(v * PI * 0.9) + v * u * 0.3
        return np.stack([sd * u * 6.0, y + lift, lead + v * chord], -1)
    with mirror(g):
        for i in range(NB):
            U_, V_ = np.meshgrid(np.linspace(i / NB, (i + 1) / NB, 6), np.linspace(0, 1, 11))
            m = outward(grid(W(U_, V_)), (0, -10, 0)); mt = cl if i % 2 else cl2
            g.add(mt, m); g.add(mt, m.flip())
        # reinforced leading-edge pocket
        U_, V_ = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 0.14, 4))
        m = outward(grid(W(U_, V_, lift=0.012)), (0, -10, 0)); g.add(dark, m)
        g.add(dark, outward(grid(W(U_, V_, lift=-0.05) + np.stack([0 * U_, -0.06 * np.sin(V_ / 0.14 * PI), 0 * U_], -1)), (0, 10, 0)))
        g.tube(frame, W(np.linspace(0, 1, 14), 0.0), np.linspace(0.06, 0.035, 14), 8)
        for i in range(1, NB + 1): g.tube(al, W(np.full(10, i / NB), np.linspace(0.03, 1.01, 10), lift=0.012), 0.013, 4, caps=False)
        g.tube(k, W(np.linspace(0, 1, 49), 1.0), 0.012, 4, caps=False)
        # crossbar, A-frame and rigging
        g.rod(frame, (0, 1.3, -0.9), W(0.6, 0.0), 0.04, 8); g.ball(al, *W(0.6, 0.0), 0.07, 8)
        g.rod(frame, (0, 1.28, -0.6), (0.8, -0.8, -0.9), 0.035, 8)
        for tgt in (W(0.6, 0.0), (0, 1.28, -2.6), (0, 1.28, 1.8)): g.rod(al, (0.8, -0.8, -0.9), tgt, 0.007, 3, caps=False)
        for tgt in (W(0.6, 0.0), W(0.85, 0.0)): g.rod(al, (0, 2.4, -0.5), tgt, 0.007, 3, caps=False)
        for u in (0.3, 0.45, 0.75): g.rod(al, (0, 2.4, -0.5), W(u, 0.95), 0.004, 3, caps=False)
        # winglet and nav light
        tip = W(1.0, 0.0)
        g.add(dark, wing([(0, 0, 0, 0.85, 0.05), (0.6, 0, 0.5, 0.4, 0.03)], 5), T(*tip) @ Rz(1.35))
        g.ball(glow('#ff2010', 4), *(tip + (0.03, 0, 0.05)), 0.05, 6)
        # struts to the pod with fairings
        for a, b in (((0.32, 0.0, -0.9), (0.06, 1.27, -0.7)), ((0.32, 0.0, 0.7), (0.06, 1.27, 0.3))):
            g.rod(frame, a, b, 0.04, 8); g.ball(al, *a, 0.06, 8)
        # stores under the wing root: launch-capsule lugs and an aerial pod
        p = W(0.3, 0.35)
        tank(g, dark, p + (0, -0.25, -0.7), p + (0, -0.25, 0.6), 0.09, 10, al, 2); g.cc(frame, p[0], p[1] - 0.12, p[2], 0.04, 0.2, 0.5, 0.01)
        # landing skid
        g.tube(al, spline([(0.25, -0.55, -1.0), (0.5, -0.95, -0.8), (0.5, -0.98, 0.6), (0.25, -0.55, 0.9)], 5), 0.025, 6)
        g.rod(al, (0.5, -1.0, -1.2), (0.5, -1.0, 1.0), 0.03, 6)
    g.rod(frame, (0, 1.3, -2.8), (0, 1.3, 2.0), 0.055, 8); g.rod(frame, (0, 1.3, -0.5), (0, 2.4, -0.5), 0.03, 6); g.rod(al, (-0.8, -0.8, -0.9), (0.8, -0.8, -0.9), 0.03, 6)
    g.add(dark, Body([(-3.0, 0.02, 0.02, 1.3), (-2.7, 0.14, 0.1, 1.3), (-2.2, 0.2, 0.08, 1.32)], 0.8).skin(nz=6, na=12))
    for z in (-2.7, 1.9): g.rod(al, (0, 2.4, -0.5), (0, 1.32, z), 0.007, 3, caps=False)
    g.ball(blink('#ffffff', 5, 0.5), 0, 2.43, -0.5, 0.04, 6)
    B = Shell([(-2.1, 0.03, -0.38, -0.44), (-1.7, 0.24, -0.18, -0.6, -0.4), (-1.0, 0.42, 0.02, -0.72, -0.36), (-0.2, 0.48, 0.1, -0.76, -0.33), (0.7, 0.46, 0.1, -0.72, -0.32), (1.4, 0.3, 0.02, -0.55, -0.27), (2.0, 0.08, -0.1, -0.32)], 0.85, 0.7)
    g.add(pod, B.skin(nz=28, na=24))
    g.add(dark, B.skin(-1.8, 1.8, PI + 0.35, TAU - 0.35, 16, 10, 0.008))
    for z0, z1 in ((-1.95, -1.6), (0.75, 1.3), (1.33, 1.8)):
        for a0, a1 in both(-0.3, 0.6): g.add(dark if z0 > 1 else pod, B.plate(z0, z1, a0, a1, 0.02, 4, 4))
    # tandem canopy
    Cn = Shell([(-1.6, 0.05, -0.12, -0.2), (-1.2, 0.3, 0.22, -0.2, -0.1), (-0.6, 0.38, 0.42, -0.15, -0.05), (0.2, 0.38, 0.45, -0.1, 0.0), (0.8, 0.25, 0.25, -0.05, 0.02), (1.1, 0.05, 0.1, 0.0)], 0.9)
    g.add(Mat('plain', '#101820', 0.06, 0.9), Cn.skin(nz=18, na=16, a0=-0.1, a1=PI + 0.1))
    for z in (-1.15, -0.55, 0.15, 0.7): g.tube(frame, Cn.hoop(z, 12, 0.01, 0, PI), 0.022, 5)
    for a in (0.05, PI - 0.05): g.tube(frame, Cn.line(-1.5, 1.0, a, 14, 0.01), 0.025, 5)
    g.add(glow('#30ff80', 1.6), Cn.skin(-0.1, 0.1, 1.1, PI - 1.1, 2, 6, 0.006))   # the deck's glow
    g.rod(al, (0, -0.41, -2.05), (0, -0.41, -2.8), 0.015, 5, 0.005)
    # tail
    g.add(pod, wing([(0, 0, 1.2, 0.8, 0.07), (0.75, 0, 1.75, 0.4, 0.04)], 6), T(0, -0.05, 0) @ Rz(PI / 2))
    with mirror(g):
        g.add(pod, wing([(0.15, -0.25, 1.3, 0.6, 0.06), (1.1, -0.2, 1.7, 0.3, 0.03)], 6))
        tag(g, 'SF-07', 0.487, -0.33, -0.2, 0.16, '#a0a498', E_, 'stencil', 0.4)
        sticker(g, 'warn1', 0.465, -0.3, 0.7, 0.14, ry=E_, a=0.7)
        with g.at(m=B.frame(1.0, 0.2, 0.02) @ Rz(PI / 2)): vents(g, frame, 0, 0, 0, 0.3, 0.12, 4)
    g.rod(al, (0.2, 0.05, 1.0), (0.4, 0.9, 1.6), 0.008, 4)
    g.mark('trail0', 6.0, 1.1, 2.2); g.mark('trail1', -6.0, 1.1, 2.2)


# ------------------------------------------------------------------ scooter
def _rider(g, c, acc, visor, lean=0.2, reach=0.45):
    """A pressure-suited rider with harness, hoses and jointed limbs."""
    suit(g, c, acc, visor, lean, reach, True)
    up = A((0, math.cos(lean), -math.sin(lean))); hip = A((0, 0.1, 0)); web = cloth('#2a2a2c'); st = steel('#a0a0a0')
    with g.at(*hip, rx=-lean):
        for s in (-1, 1):
            g.tube(web, [(s * 0.1, 0.12, -0.14), (s * 0.11, 0.4, -0.165), (s * 0.12, 0.55, -0.05), (s * 0.11, 0.5, 0.12)], 0.018, 4)
            hose(g, rubber('#303034'), [(s * 0.15, 0.25, 0.2), (s * 0.24, 0.2, 0.05), (s * 0.1, 0.3, -0.17)], 0.018)
        g.cc(st, 0, 0.2, -0.15, 0.07, 0.06, 0.03, 0.01)
    hd = hip + up * 0.73
    for s in (-1, 1):
        g.cyl(st, hd[0] + s * 0.15, hd[1], hd[2], 0.05, 0.03, 10, axis='x' if s > 0 else '-x')
        g.cc(glow('#fff0d0', 4), hd[0] + s * 0.17, hd[1] + 0.07, hd[2] - 0.05, 0.03, 0.03, 0.06, 0.005)
        sh = hip + up * 0.5 + (s * 0.22, 0, 0); el = sh + (s * 0.08, -0.24, -reach * 0.4)
        g.ball(Mat('fiberglass', acc, r=0.4), *el, 0.06, 8)
        for t in (0.3, 0.6): g.torus(rubber('#3a3a3c'), *(sh + (el - sh) * t), 0.064, 0.008, 10, 4)


@piece(aor=0.6)
def c_scooter(g):
    """Aerol's skeletal scooter: welded tube frame, strapped tanks and a chemical engine, with two riders."""
    f = painted('#a89a70', 0.45, 0.9); k = iron('#34363a'); st = steel('#a0a4a8'); cu = metal('#b87333', 0.35)
    red, yel, grn = enamel('#a83224'), enamel('#d0a020'), enamel('#2e7a40'); foilm = Mat('foil', '#c8a050', sc=0.5); wht = worn('#c8c6bc', 0.8)
    with mirror(g):
        A1, A2, A3, A4, A5, A6 = (0.42, -0.25, 1.3), (0.48, -0.25, -0.7), (0.18, 0.05, -1.6), (0.36, 0.55, 1.0), (0.4, 0.3, -0.9), (0.45, -0.25, 0.3)
        M1 = (0.38, 0.42, 0.05)
        g.tube(f, fillet([A1, A2, A3], 0.15, 3, False), 0.03, 8); g.tube(f, fillet([A1, A4, A5, A3], 0.15, 3, False), 0.028, 8)
        for a, b in ((A2, A5), (A6, A4), (A6, M1), (A2, M1), (A1, (0, -0.25, 1.3)), (A2, (0, -0.25, -0.7)), (A4, (0, 0.55, 1.0)), (A6, (0, -0.25, 0.3)), (A6, (0, -0.25, -0.7)), (A6, (0, -0.25, 1.3)), (A1, (0.37, 0.5, 0.6))):
            g.rod(f, a, b, 0.02, 6)
        for p in (A1, A2, A4, A5, A6, M1): g.cc(k, *p, 0.07, 0.07, 0.07, 0.012)
        # propellant tank in a cradle
        tank(g, wht, (0.7, -0.05, 0.05), (0.7, -0.05, 1.35), 0.19, 20, k, 3)
        for i, m in enumerate((red, yel, grn)): zlathe(g, m, [(0.193, 0.5 + i * 0.07), (0.193, 0.57 + i * 0.07)], 0.7, -0.05, 20)
        zlathe(g, foilm, [(0.0, 0.04), (0.1, 0.06), (0.17, 0.13), (0.195, 0.22), (0.195, 0.3)], 0.7, -0.05, 20)
        for z in (0.375, 1.025):
            g.rod(k, (0.44, -0.25, z), (0.7, -0.05, z), 0.022, 6); g.rod(k, (0.37, 0.47, min(z, 1.0)), (0.7, -0.05, z), 0.016, 6)
        g.cyl(st, 0.7, 0.13, 0.85, 0.04, 0.06, 10); g.torus(red, 0.7, 0.2, 0.85, 0.05, 0.01, 10, 4)
        hose(g, cu, [(0.7, -0.05, 1.35), (0.62, -0.1, 1.55), (0.3, 0.0, 1.52), (0.12, 0.05, 1.42)], 0.025)
        hose(g, rubber('#202022'), [(0.7, 0.1, 0.4), (0.5, 0.3, 0.6), (0.37, 0.5, 0.95), (0.2, 0.3, 1.15)], 0.015)
        tank(g, st, (0.62, -0.36, 0.3), (0.62, -0.36, 1.0), 0.07, 12, k, 2)
        # attitude jets on outriggers
        for q in ((0.62, -0.2, -0.75), (0.55, 0.55, 1.05)):
            g.cc(k, *q, 0.12, 0.12, 0.14, 0.015)
            for d in ((1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, -1)):
                with g.at(m=align(q, A(q) + d)): zlathe(g, st, [(0.02, 0.05), (0.045, 0.14), (0.04, 0.14), (0.015, 0.07)], n=8)
        g.rod(f, A2, (0.62, -0.2, -0.75), 0.02); g.rod(f, A4, (0.55, 0.55, 1.05), 0.02)
        # footrests and grips
        for z, y in ((-1.0, -0.4), (-0.15, -0.42)):
            g.cc(Mat('diamond', '#707478', sc=0.4), 0.22, y - 0.06, z, 0.2, 0.02, 0.3, 0.005); g.rod(st, (0.3, y - 0.06, z), (0.46, -0.25, max(z, -0.7)), 0.015)
        g.tube(st, fillet([(0.3, 0.0, -0.95), (0.28, 0.22, -0.85)], 0.05, 2, False), 0.015); g.rod(rubber(), (0.28, 0.2, -0.86), (0.27, 0.32, -0.84), 0.025)
        g.tube(st, [(0.42, 0.1, -0.1), (0.3, 0.25, -0.05)], 0.015); g.rod(rubber(), (0.3, 0.2, -0.05), (0.29, 0.32, -0.04), 0.025)
        sticker(g, 'warn0', 0.895, -0.05, 1.15, 0.1, ry=E_)
        # gimbal actuators
        strut(g, k, (0.3, 0.3, 1.25), (0.2, 0.2, 1.75), 0.02)
    g.rod(f, (0, -0.25, 1.3), (0, -0.25, -0.7), 0.03); g.rod(f, (0, -0.25, -0.7), (0, 0.05, -1.6), 0.03); g.rod(f, (-0.18, 0.05, -1.6), (0.18, 0.05, -1.6), 0.03)
    g.rod(f, (0, 0.05, -1.6), (0, 0.1, -2.1), 0.012, 5); g.ball(blink('#ff3020', 6, 0.4), 0, 0.1, -2.1, 0.035, 8)
    lamp(g, 0, -0.1, -1.5, 0.07, e=8, rim=st, d=0.12)
    with g.at(0.3, 0.75, 1.0, rx=0.6): dish(g, wht, 0.16, n=14)
    g.rod(st, (0.3, 0.55, 1.0), (0.3, 0.75, 1.0), 0.012)
    # engine: pump housing, turbopumps, thrust chamber and a ribbed bell
    g.cc(mech('#80848a', 0.6), 0, 0.08, 1.2, 0.5, 0.45, 0.36, 0.03, seg=2)
    g.cc(foilm, 0, 0.08, 1.0, 0.56, 0.5, 0.04, 0.01)
    with g.at(0, 0.305, 1.2, rx=-PI / 2): vents(g, k, 0, 0, 0, 0.36, 0.26, 6)
    for s in (-1, 1):
        g.cyl(st, s * 0.3, 0.0, 1.3, 0.08, 0.25, 12, bev=0.01); g.ball(cu, s * 0.3, 0.27, 1.3, 0.07, 10)
        hose(g, cu, [(s * 0.3, 0.3, 1.3), (s * 0.25, 0.38, 1.45), (s * 0.08, 0.2, 1.5)], 0.02)
    zlathe(g, st, [(0.1, 1.36), (0.17, 1.42), (0.17, 1.56), (0.13, 1.62)], 0, 0.08, 18)
    for z in (1.45, 1.5, 1.55): g.torus(k, 0, 0.08, z, 0.172, 0.01, 18, 4, axis='z')
    nozzle(g, 0, 0.08, 1.62, 0.32, 0.55, steel('#6a5a50', 0.4), '#ff9040', 10, 28, 20)
    g.mark('eng0', 0, 0.08, 2.17, 0.28)
    tag(g, 'ZION', 0, 0.2, 1.385, 0.07, '#e0c040', 0, 'stencil', 0.5)
    for z in (-0.4, 0.45):
        g.add(leather('#3a2a20'), cushion(0.44, 0.1, 0.44, 0.3), T(0, -0.2, z)); g.cc(k, 0, -0.23, z, 0.4, 0.05, 0.4, 0.01)
    with g.at(0, 0.28, -1.05, rx=-0.5):
        g.cc(k, 0, 0, 0, 0.46, 0.26, 0.08, 0.015); g.panel(art.scr('data0', 2.0), -0.06, 0.01, 0.043, 0.26, 0.18); g.panel(art.lit('leds', 2.5), 0.15, 0, 0.043, 0.08, 0.18)
    g.rod(f, (0, 0.2, -1.08), (0, -0.1, -1.2), 0.025)
    hose(g, rubber('#151515'), [(0.1, 0.2, -1.05), (0.3, -0.2, -0.6), (0.4, -0.3, 0.3), (0.2, -0.1, 1.05)], 0.015)
    # cargo lashed beneath
    g.cc(worn('#5a6a50', 0.6), 0, -0.5, 0.6, 0.6, 0.36, 0.7, 0.03, seg=2)
    for z in (0.4, 0.8): g.cc(cloth('#c8a020'), 0, -0.5, z, 0.62, 0.38, 0.04, 0.01)
    g.add(cloth('#6a5a40', 'hessian'), superellipsoid(0.5, 0.3, 0.45, 0.6, n=12, m=8), T(0, -0.45, -0.35))
    with g.at(0, -0.12, -0.38): _rider(g, '#b8b0a0', '#2e8a48', '#d0a040', 0.2, 0.46)
    with g.at(0, -0.12, 0.47): _rider(g, '#8a8e96', '#c8c8c8', '#304050', 0.15, 0.48)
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
def _trike(g, c='#a8141a', acc='#e6e2da', riders=False):
    """Bruce's hydrogen trike: a sculpted fibreglass tub on chromed shocks, tandem seats, exposed rear drive."""
    body = gel(c, sc=1.0, y=0.2); wht = gel(acc, y=0.2); k = Mat('carbon', sc=1.0); chr_ = chrome('#e4e6ea', 0.1); dk = plastic('#1c1c1e', 0.55)
    al = metal('#a0a4aa', 0.32); gm = metal('#4a4e54', 0.35); lea = leather('#2a2420'); q = 0.6 if riders else 1.0
    N = lambda n: max(4, int(n * q))
    # main tub: low pointed nose, raised scuttle, open cockpit, tapering tail
    B = Shell([(-1.62, 0.05, 0.6, 0.54, 0.57), (-1.45, 0.2, 0.72, 0.5, 0.6), (-1.1, 0.33, 0.86, 0.46, 0.64), (-0.75, 0.42, 0.93, 0.36, 0.62), (-0.4, 0.46, 0.86, 0.3, 0.58),
               (0.2, 0.47, 0.84, 0.3, 0.56), (0.7, 0.46, 0.9, 0.32, 0.6), (1.05, 0.4, 0.92, 0.38, 0.64), (1.35, 0.28, 0.84, 0.5, 0.68), (1.45, 0.2, 0.78, 0.58, 0.69)], 0.75, 0.55)
    well = lambda P: (P[:, 2] > -0.62) & (P[:, 2] < 0.92) & (np.abs(P[:, 0]) < 0.33) & (P[:, 1] > 0.6)
    g.add(body, B.skin(nz=N(48), na=N(40), hole=well))
    g.add(dk, B.skin(-0.7, 1.0, 0.3, PI - 0.3, N(16), N(16), -0.01).flip())
    g.box(dk, -0.36, 0.5, -0.66, 0.36, 0.52, 0.96, 0)
    for s in (-1, 1): g.box(dk, s * 0.34, 0.5, -0.66, s * 0.36, 0.8, 0.96, 0)
    g.box(dk, -0.36, 0.5, -0.68, 0.36, 0.86, -0.64, 0); g.box(dk, -0.36, 0.5, 0.94, 0.36, 0.86, 0.98, 0)
    # cockpit coaming
    ring = []
    for t in np.linspace(0, TAU, 49):
        cz, cx = math.cos(t), math.sin(t); z = 0.15 + 0.8 * np.sign(cz) * abs(cz) ** 0.5; x = 0.35 * np.sign(cx) * abs(cx) ** 0.5
        w, top, _, mid, _ = B.f(z); y = mid + (top - mid) * max(0, 1 - (abs(x) / w) ** (2 / 0.75)) ** (0.75 / 2)
        ring.append((x, y + 0.005, z))
    g.tube(lea, ring, 0.03, 8, caps=False)
    # lower carbon pan, livery and shut lines
    g.add(k, B.skin(-1.5, 1.4, PI + 0.45, TAU - 0.45, N(20), 10, 0.008))
    for a0, a1 in ((PI / 2 - 0.2, PI / 2 - 0.06), (PI / 2 + 0.06, PI / 2 + 0.2)):
        g.add(wht, B.skin(-1.6, -0.72, a0, a1, 12, 1, 0.004)); g.add(wht, B.skin(1.0, 1.44, a0, a1, 6, 1, 0.004))
    for a0, a1 in both(-0.12, -0.02): g.add(wht, B.skin(-1.4, 1.4, a0, a1, N(24), 1, 0.004))
    for a0, a1 in both(-0.75, -0.3): g.add(k, B.plate(-0.5, 0.5, a0, a1, 0.03, 8, 4))
    # seats
    with g.at(0, 0.74, -0.15): bucket(g, lea, k, 0.46, 0.44, 0.52, 0.22, cloth(c), True) if not riders else g.add(lea, cushion(0.46, 0.1, 0.44), T(0, -0.1, 0))
    with g.at(0, 0.8, 0.55): bucket(g, lea, k, 0.46, 0.44, 0.55, 0.22, cloth(c), True) if not riders else g.add(lea, cushion(0.46, 0.1, 0.44), T(0, -0.1, 0))
    g.box(dk, -0.2, 0.5, -0.3, 0.2, 0.62, 0.0, 0); g.box(dk, -0.2, 0.5, 0.4, 0.2, 0.68, 0.7, 0)
    if riders:
        for z, y in ((0.12, 0.95), (0.82, 1.02)): g.cc(lea, 0, y, z, 0.44, 0.5, 0.1, 0.03)
    g.mark('seat0', 0, 0.76, -0.15); g.mark('seat1', 0, 0.82, 0.55)
    # screen, bars, dash
    u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, 1, 6))
    S = np.stack([u * (0.36 - v * 0.1), 0.86 + v * 0.3 * (1 - 0.4 * u ** 2) - u ** 2 * 0.07, -0.98 + v * 0.36 + u ** 2 * 0.28], -1)
    g.add(glass('#40505c', 0.35), grid(S)); g.tube(dk, S[0], 0.015, 5); g.tube(dk, S[-1], 0.006, 4)
    g.tube(gm, spline([(-0.36, 1.02, -0.5), (-0.2, 1.03, -0.58), (0, 0.97, -0.6), (0.2, 1.03, -0.58), (0.36, 1.02, -0.5)], 4), 0.015, 6)
    g.rod(al, (0, 0.7, -0.68), (0, 0.97, -0.6), 0.025)
    with g.at(0, 0.95, -0.7, rx=-0.8): g.cc(dk, 0, 0, 0, 0.28, 0.13, 0.05, 0.012); g.panel(art.scr('data2', 1.8), 0, 0, 0.027, 0.24, 0.1)
    # nose: twin lamps in a dark visor
    g.add(Mat('plain', '#0c0e12', 0.1, 0.8), B.skin(-1.6, -1.3, -0.5, PI + 0.5, 6, 16, 0.006))
    for a0, a1 in both(0.0, 0.7): g.add(glow('#fff4e0', 6), B.skin(-1.56, -1.36, a0 + 0.1, a1 - 0.2, 4, 3, 0.012))
    # front wheel and fork
    tyre(g, 0, 0.31, -1.15, 0.31, 0.16, al, spokes=5, n=N(32), kind='twin', both_sides=True, cap=chr_)
    fender(g, body, dk, 0, 0.31, -1.15, 0.36, 0.2, -1.1, 0.9, N(14))
    # tail: light bar, diffuser, fairing behind the passenger
    g.add(Mat('plain', '#0c0e12', 0.1, 0.8), B.skin(1.33, 1.45, -0.3, 0.5, 3, 8, 0.006)); g.add(Mat('plain', '#0c0e12', 0.1, 0.8), B.skin(1.33, 1.45, PI - 0.5, PI + 0.3, 3, 8, 0.006))
    for a0, a1 in both(-0.05, 0.25): g.add(glow('#ff1a10', 5), B.skin(1.35, 1.45, a0, a1, 3, 3, 0.012))
    for s in (-1, 1): g.cc(glow('#ff1a10', 5), s * 0.12, 0.745, 1.452, 0.12, 0.025, 0.01, 0)
    g.add(k, B.skin(1.2, 1.45, PI, TAU, 4, 12, 0.01))
    for i in range(-2, 3): g.cc(k, i * 0.08, 0.44, 1.18, 0.012, 0.08, 0.2, 0)
    tag(g, 'FS 2291', 0, 0.66, 1.456, 0.06, '#202020', 0, 'cond', 0, '#e8e4d8')
    # rear drive unit between the wheels
    g.cc(mech('#70747a', 0.5), 0, 0.36, 0.8, 0.5, 0.22, 0.5, 0.03, seg=2)
    g.rod(gm, (-0.62, 0.33, 0.8), (0.62, 0.33, 0.8), 0.035, 10)
    # aero hoops behind the seats
    for s in (-1, 1):
        g.add(body, Shell([(0.95, 0.07, 1.02, 0.8, 0.88, s * 0.2), (1.05, 0.08, 1.04, 0.8, 0.88, s * 0.2), (1.32, 0.03, 0.86, 0.75, 0.8, s * 0.14)], 0.8).skin(nz=N(10), na=N(12)))
    with mirror(g):
        g.rod(rubber(), (0.27, 1.025, -0.54), (0.38, 1.02, -0.49), 0.021, 8)
        g.rod(al, (0.26, 1.02, -0.6), (0.37, 1.01, -0.56), 0.006, 4)
        g.rod(gm, (0.3, 0.86, -0.8), (0.46, 1.02, -0.78), 0.01); g.add(body, superellipsoid(0.13, 0.07, 0.06, 0.6, n=10, m=6), T(0.5, 1.04, -0.78)); g.cc(chr_, 0.5, 1.04, -0.748, 0.1, 0.05, 0.005, 0)
        # fork legs
        g.rod(gm, (0.115, 0.31, -1.15), (0.115, 0.48, -1.08), 0.028, 10); g.rod(chr_, (0.115, 0.46, -1.09), (0.115, 0.62, -1.02), 0.02, 10)
        g.cc(paint('#c8a020', 0.4), 0.1, 0.4, -1.02, 0.03, 0.1, 0.06, 0.01)
        # rear wheel, cycle wing, wishbones and coil-over
        tyre(g, 0.78, 0.33, 0.8, 0.33, 0.3, al, spokes=5, n=N(32), kind='twin', ri=0.66, cap=chr_, caliper=paint(c, 0.4))
        fender(g, body, dk, 0.78, 0.33, 0.8, 0.385, 0.36, -1.25, 1.35, N(18), 0.05, 0.08)
        g.rod(gm, (0.6, 0.36, 0.8), (0.6, 0.62, 0.8), 0.018); g.rod(gm, (0.6, 0.62, 0.8), (0.66, 0.68, 0.8), 0.015)
        for y in (0.27, 0.42):
            for dz in (-0.28, 0.25): g.rod(gm, (0.3, y + 0.05, 0.8 + dz), (0.6, y, 0.8), 0.018, 6)
        g.cc(gm, 0.6, 0.34, 0.8, 0.04, 0.22, 0.1, 0.01)
        coil(g, (0.36, 0.72, 0.95), (0.57, 0.32, 0.86), 0.04, chr_, chr_ if riders else paint('#d8a020', 0.35))
        # side pod intake
        with g.at(m=B.frame(-0.15, 0.12, 0.0) @ Rz(PI / 2)): vents(g, k, 0, 0, 0, 0.36, 0.1, 4, 0.03)
        g.add(k, flatp([(0.4, -0.6), (0.6, -0.4), (0.6, 0.35), (0.4, 0.45)], 0.025, 0.008), T(0, 0.33, 0))
        # hydrogen exhaust
        zlathe(g, chr_, [(0.04, 1.0), (0.045, 1.1), (0.045, 1.36), (0.038, 1.36), (0.036, 1.25)], 0.2, 0.4, 14)
        g.cc(glow('#ff2010', 3), 0.78, 0.47, 1.165, 0.12, 0.02, 0.02, 0)
        if not riders: tag(g, 'H2 CELL', 0.474, 0.66, 0.3, 0.05, '#f0f0f0', E_, 'tech', 0)
    g.mark('exh0', 0.2, 0.4, 1.38); g.mark('exh1', -0.2, 0.4, 1.38)
    if riders:
        with g.at(0, 0.76, -0.12): suit(g, '#d8d4cc', c, '#202830', 0.3, 0.4, False)
family('c_trike', _trike, ground=True, aor=0.6)
family('c_trike2', _trike, '#e8e8e8', '#30343a', True, ground=True, aor=0.8, lods=((0.4, 0.03), (0.15, 0.08)))


# ------------------------------------------------------------------ Straylight cart
@piece(ground=True, aor=0.6)
def c_cart(g):
    """Riderless six-wheeled service cart of Villa Straylight, with a low padded bench and the Braun clinging behind it."""
    body = worn('#7e2a20', 1.0, y=0.8, z=1.0); cream = worn('#b8ae98', 1.0, y=0.8, z=1.0); k = iron('#2c2c2e', 0.55); st = steel('#8a8c90'); br = brass('#b08a48', 0.35)
    pad = Mat('tufted', '#4a3428', sc=0.6); lea = leather('#3a2a20'); rub = rubber('#4a4a4c', 0.9)
    # ladder chassis
    for s in (-1, 1): g.cc(k, s * 0.4, 0.36, 0, 0.08, 0.12, 2.4, 0.01)
    for z in (-1.1, -0.4, 0.4, 1.1): g.cc(k, 0, 0.36, z, 0.9, 0.08, 0.08, 0.01)
    g.cc(mech('#5a5c60', 0.6), 0, 0.33, 0.3, 0.7, 0.16, 1.0, 0.02)
    # pressed body tub
    B = Shell([(-1.3, 0.5, 0.62, 0.44, 0.52), (-1.22, 0.62, 0.7, 0.4, 0.55), (-1.0, 0.66, 0.72, 0.4, 0.56), (1.1, 0.66, 0.72, 0.4, 0.56), (1.25, 0.62, 0.7, 0.42, 0.56), (1.3, 0.56, 0.66, 0.46, 0.56)], 0.35, 0.4)
    g.add(body, B.skin(nz=20, na=32))
    g.box(Mat('diamond', '#707478', sc=0.6), -0.56, 0.715, -0.72, 0.56, 0.73, -0.05, 0)
    for a in (0.0, PI): g.tube(br, B.line(-1.25, 1.27, a, 16, 0.006), 0.012, 5)
    # rounded cowl
    Cw = Shell([(-1.28, 0.4, 0.7, 0.6, 0.64), (-1.15, 0.58, 0.86, 0.62, 0.7), (-0.9, 0.63, 0.98, 0.64, 0.74), (-0.72, 0.63, 1.0, 0.66, 0.76)], 0.5)
    g.add(cream, Cw.skin(nz=12, na=28))
    g.add(k, Cw.skin(-1.285, -1.2, -0.6, PI + 0.6, 3, 16, 0.006))
    with g.at(0, 0.86, -0.715): g.panel(art.M('luxpanel'), 0, 0, 0.005, 0.9, 0.16); g.panel(art.lit('leds', 2.5), -0.3, 0, 0.008, 0.2, 0.08)
    # sensor head: the cart drives itself
    g.cyl(k, 0, 0.97, -0.95, 0.07, 0.06, 12); g.ball(Mat('plain', '#101418', 0.08, 0.9), 0, 1.05, -0.95, 0.08, 14, sy=0.8); g.torus(glow('#40c0ff', 3), 0, 1.05, -0.95, 0.08, 0.008, 16, 4)
    g.rod(k, (0.3, 0.85, -0.75), (0.3, 1.08, -0.5), 0.02); g.add(lea, torus(0.15, 0.018, 20, 6), xf(0.3, 1.08, -0.5, rx=0.8))
    for a in (0, 2.1, 4.2): g.add(st, tube([(0, 0, 0), (math.cos(a) * 0.15, 0, math.sin(a) * 0.15)], 0.01, 4), xf(0.3, 1.08, -0.5, rx=0.8))
    # low padded bench
    g.cc(k, 0, 0.76, 0.25, 1.16, 0.1, 0.5, 0.02)
    for s in (-1, 1):
        g.add(pad, cushion(0.6, 0.14, 0.58, 0.35), T(s * 0.31, 0.8, 0.25))
        with g.at(s * 0.31, 1.17, 0.6, rx=PI / 2 + 0.15): g.add(pad, cushion(0.6, 0.12, 0.46, 0.35), T(0, -0.06, 0))
    with g.at(0, 1.17, 0.6, rx=PI / 2 + 0.15): g.cc(body, 0, -0.09, 0, 1.24, 0.05, 0.48, 0.015, seg=2)
    g.mark('seat0', 0.3, 0.93, 0.22); g.mark('seat1', -0.3, 0.93, 0.22)
    # motor housing with the louvred panel that throws sparks
    H = Shell([(0.7, 0.6, 1.08, 0.68, 0.8), (0.76, 0.62, 1.12, 0.68, 0.8), (1.2, 0.62, 1.12, 0.68, 0.8), (1.27, 0.58, 1.08, 0.68, 0.8)], 0.3)
    g.add(worn('#55585c', 0.8, y=0.8, z=1.0), H.skin(nz=8, na=28))
    with g.at(0, 0.9, 1.272):
        g.cc(k, 0, 0, 0, 0.96, 0.32, 0.02, 0.008); vents(g, st, 0, 0, 0.012, 0.86, 0.25, 7, 0.04, glow('#3a80ff', 0.25))
        bolts(g, st, [(x, y, 0.01) for x in (-0.46, 0.46) for y in (-0.14, 0.14)], 0.012, 'z')
    g.mark('spark', 0, 0.9, 1.3)
    for s in (-1, 1):
        lamp(g, s * 0.48, 0.57, 1.28, 0.045, '#ff2010', 4, 'z', br, 0.03)
        tank(g, st, (s * 0.5, 1.2, 0.8), (s * 0.5, 1.2, 1.2), 0.07, 12, k, 2)
    g.tube(rubber(), spline([(-0.7, 0.45, 1.2), (-0.6, 0.45, 1.36), (0.6, 0.45, 1.36), (0.7, 0.45, 1.2)], 5), 0.05, 8)
    g.tube(rubber(), spline([(-0.7, 0.47, -1.15), (-0.55, 0.47, -1.37), (0.55, 0.47, -1.37), (0.7, 0.47, -1.15)], 5), 0.05, 8)
    g.box(Mat('hazard', sc=0.4), -0.36, 0.52, 1.298, 0.36, 0.6, 1.306, 0)
    # cargo: a strapped case and a rolled rug
    g.cc(Mat('bleather'), -0.12, 1.25, 1.0, 0.56, 0.26, 0.38, 0.03, seg=2)
    for x in (-0.28, 0.04): g.cc(lea, x, 1.25, 1.0, 0.04, 0.275, 0.395, 0.005); g.cc(br, x, 1.27, 1.2, 0.05, 0.05, 0.01, 0)
    for x in (-0.39, 0.15):
        for y in (1.13, 1.37): g.cc(br, x, y, 1.18, 0.04, 0.04, 0.04, 0.005)
    g.cyl(cloth('#6a2a24', 'carpet'), -0.38, 1.47, 1.02, 0.09, 0.7, 14, axis='x')
    for x in (-0.25, 0.15): g.torus(lea, x, 1.47, 1.02, 0.092, 0.01, 14, 4, axis='x')
    with mirror(g):
        for z in (-0.85, 0, 0.85):
            tyre(g, 0.78, 0.3, z, 0.3, 0.26, st, rub, 6, 26, 0.55, 'disc', br)
            fender(g, k, k, 0.78, 0.3, z, 0.345, 0.3, -1.1, 1.1, 12, 0.03, 0.02)
            g.rod(k, (0.42, 0.36, z), (0.64, 0.3, z), 0.035); g.rod(k, (0.42, 0.36, z - 0.2), (0.64, 0.3, z), 0.02)
            g.cc(k, 0.66, 0.62, z, 0.06, 0.06, 0.2, 0.01)
        g.tube(br, fillet([(0.64, 0.7, 0.64), (0.64, 1.5, 0.68), (0.52, 1.58, 0.7)], 0.1, 4, False), 0.02, 8)
        g.tube(br, fillet([(0.66, 0.72, -0.05), (0.66, 1.1, 0.02), (0.66, 1.1, 0.5), (0.66, 0.72, 0.56)], 0.06, 3, False), 0.017, 6)
        lamp(g, 0.4, 0.56, -1.27, 0.075, '#fff0d0', 8, '-z', br, 0.08)
        g.cc(Mat('diamond', '#707478', sc=0.5), 0.7, 0.42, -0.42, 0.1, 0.02, 0.2, 0.005)
        tag(g, 'T-A 114', 0.664, 0.62, -0.42, 0.07, '#d8c8a0', E_, 'roman', 0.4)
        sticker(g, 'ruststain', 0.664, 0.56, 0.42, 0.22, 0.16, E_, 0.6)
        with g.at(0.625, 0.92, 1.0, ry=E_): vents(g, st, 0, 0, 0, 0.3, 0.16, 5, 0.02)
    g.rod(br, (-0.52, 1.58, 0.7), (0.52, 1.58, 0.7), 0.02, 8)
    g.cyl(k, 0.45, 1.59, 0.7, 0.045, 0.04, 10); g.ball(blink('#ffa020', 6, 0.8), 0.45, 1.67, 0.7, 0.05, 10)
    hose(g, rubber(), [(0.55, 0.75, 1.2), (0.7, 0.62, 1.36), (0.6, 0.4, 1.32), (0.4, 0.36, 1.1)], 0.02)
    hose(g, rubber('#5a1a14'), [(-0.55, 0.75, 1.22), (-0.68, 0.6, 1.34), (-0.5, 0.38, 1.25), (-0.4, 0.36, 1.0)], 0.015)
    grime(g, 0, 0.0, 0.7, 0.6)
    # the Braun, clinging behind the seat
    with g.at(-0.15, 1.6, 0.7, sc=1.7):
        b = Mat('plastic', '#e0ddd4', 0.4); g.ball(b, 0, 0.1, 0, 0.06, 16); g.torus(k, 0, 0.1, 0, 0.06, 0.006, 16, 4)
        for sx in (-1, 1):
            for i in range(3):
                z = -0.04 + i * 0.04; g.tube(k, [(sx * 0.04, 0.1, z), (sx * 0.11, 0.16, z * 1.5), (sx * 0.13, 0.0, z * 2)], 0.006, 4); g.ball(st, sx * 0.11, 0.16, z * 1.5, 0.01, 6)
        g.ball(blink('#ff2010', 10, 0.6), 0, 0.12, 0.056, 0.016, 8); g.ball(blink('#ff2010', 10, 0.6), 0, 0.12, -0.056, 0.016, 8)
