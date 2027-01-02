"""Theseus seen from outside. Bow to stern: ramscoop torus, dome, bridge, crypt, drum with its BioMed hoop,
extensible spine under the carapace, the two shuttles, Fab and the telematter drive."""
from lib import *

BONE = '#b7b2a6'; BONE2 = '#9c988e'; SLATE = '#4b4e52'; SLATE2 = '#5d5f61'; RUST = '#a8582c'; WARM = '#ffc890'; COOL = '#a8c8ff'


def theseus():
    g = G(7, bev=0.06); R = g.rng
    H = hullm(BONE, sc=2.2); H2 = hullm(BONE2, sc=2.2); C1 = hullm(SLATE, 0.55, 0.3, sc=2.6); C2 = hullm(SLATE2, 0.5, 0.35, sc=2.6)
    W = works('#6e7072', sc=2.0); ST = alloy('#8e9194', 0.38, sc=3); DK = dark('#2e3033', sc=3); AC = pnt(RUST, 0.5, sc=3); PW = pnt(BONE, 0.45, sc=3)
    bits = [DK, ST, H2, W, PW]

    # ---- observation dome and clamshell
    g.add(lens('#1a2028', 0.06), sphere(2.3, 32, 12, t0=0), T(0, 0, 23.6) @ Rx(PI / 2))
    for i in range(8):
        with g.at(0, 0, 23.6, rz=i * TAU / 8):
            g.tube(DK, [(0, 2.33 * math.cos(t), 2.33 * math.sin(t)) for t in np.linspace(0, 1.45, 8)], 0.05, 5, caps=False)
    for t in (0.5, 1.0): g.torus(DK, 0, 0, 23.6 + 2.33 * math.sin(t), 2.33 * math.cos(t), 0.05, 32, 4, axis='z')
    for s in (-1, 1):  # eyelids drawn back
        u, v = np.meshgrid(np.linspace(0.05, 1.0, 8), np.linspace(-1.35, 1.35, 14), indexing='ij')
        r = 2.75; P = np.stack([r * np.sin(v), s * r * np.cos(v) * np.cos(u * 1.3), 23.2 + r * np.cos(v) * np.sin(u * 1.3) * 0.9], -1)
        g.add(C2, shell(P, 0.18, out=(0, 0, 23)))
    band(g, ST, 23.5, 2.4, 0.7, 0.35, n=40)

    # ---- bridge, crypt, forward lock
    zl(g, H, [(3.3, 12), (3.5, 12.6), (3.5, 18.5), (3.2, 19.2), (3.2, 21.5), (2.5, 23.4)], n=40, angle=30)
    for z in (14.2, 16.4, 18.4, 21.4): band(g, DK, z, 3.5 if z < 19 else 3.2, 0.35, 0.14, n=40)
    band(g, AC, 20.3, 3.2, 0.5, 0.04, n=40)
    def fwd(i):
        if i % 2 == 0:
            g.cc(H2, 0, 3.6, 16.3, 1.3, 0.5, 3.6, 0.12); g.cc(W, 0, 3.86, 16.3, 0.8, 0.06, 2.6, 0)
        else:
            for dx in (-0.25, 0.25): g.rod(ST, (dx, 3.62, 12.6), (dx, 3.62, 18.6), 0.1, 6, caps=False)
            with g.at(0, 3.45, 13.4, rx=-PI / 2): greeble(g, R, bits, -0.8, -0.6, 0.8, 0.6, 5, (0.1, 0.3), (0.3, 0.7))
        with g.at(0, 3.15, 20.9, rx=-PI / 2):
            if i % 4 == 1: rcs(g, DK, 0.28)
    ring_of(g, 8, fwd)
    # sensor masts
    with g.at(rz=0.4):
        truss(g, ST, (0, 3.4, 17.5), (0, 7.5, 17.5), 0.5, 0.05)
        with g.at(0, 7.5, 17.5, rx=0.7): dish(g, PW, 1.3, n=20)
    with g.at(rz=3.6):
        g.rod(ST, (0, 3.4, 15), (0, 8, 14), 0.07, 6, 0.02); g.cc(DK, 0, 6, 14.6, 1.6, 0.08, 0.08, 0)

    # ---- ramscoop torus
    zt, rt, tt = 27.5, 10.6, 1.55
    prof = [(rt + tt * 1.15 * math.cos(a), zt + tt * 1.5 * math.sin(a)) for a in np.linspace(-PI, PI, 21)]
    zl(g, H, prof, n=96, angle=60)
    zl(g, foilm('#b08a48', 0.32, sc=2.5), [(rt - tt * 1.17 * math.cos(a), zt - tt * 1.52 * math.sin(a)) for a in np.linspace(0.75, -0.75, 7)], n=96, angle=60)
    g.torus(lit('#6f9cff', 2.5), 0, 0, zt, rt - tt * 1.2, 0.09, 96, 5, axis='z')
    for dz in (-0.9, 0.9): g.torus(ST, 0, 0, zt + dz, rt - tt * 1.1, 0.14, 96, 6, axis='z')
    def coil(i):
        with g.at(0, rt, zt):
            pr = [(1.62 * 1.15 * math.cos(a), 1.62 * 1.5 * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]]
            g.add(C1 if i % 3 else AC, prism(pr, 0.55 if i % 3 else 0.8, 0.08).xf(Ry(PI / 2)))
            if i % 3 == 0:
                g.cc(DK, 0, 2.1, 0, 0.9, 0.7, 1.6, 0.1); g.cc(lit(COOL, 5, blink=1 + i / 24), 0, 2.5, 0, 0.25, 0.15, 0.25, 0)
                lamp(g, 'blink', (0, 2.7, 0), '#bcd4ff', 2.2)
    ring_of(g, 24, coil, TAU / 48)
    def pylon(i):
        a, b = A((0, 3.3, 20.5)), A((0, rt - 1.6, zt - 0.6))
        g.beam(H2, a, b, 0.7, 1.1, 0.1, up=(1, 0, 0))
        g.rod(ST, a + (0.55, 0, -0.6), b + (0.55, 0.2, -0.8), 0.14, 6, caps=False)
        truss(g, ST, (0, 3.4, 15.5), (0, rt - 1.5, zt - 1.4), 0.6, 0.07, 1.4, 3)
        g.cc(C1, 0, rt - 1.9, zt - 0.7, 1.4, 1.0, 2.2, 0.15)
    ring_of(g, 4, pylon, PI / 4)

    # ---- drum
    zl(g, H, [(3.0, -1.5), (7.6, -0.3), (8.4, 0.6), (8.4, 8.6), (7.8, 9.2)], n=72, angle=30)
    zl(g, W, [(7.8, 9.2), (7.8, 11.6)], n=72)
    zl(g, H2, [(7.8, 11.6), (7.4, 12.2), (3.3, 13.2)], n=72, angle=30)
    for z in (0.8, 4.6, 8.4): band(g, DK, z, 8.4, 0.45, 0.18, n=72)
    # BioMed hoop on its own bearings
    zl(g, pnt('#c4c2ba', 0.4, sc=3), [(7.9, 9.5), (8.9, 9.6), (9.1, 9.8), (9.1, 11.0), (8.9, 11.2), (7.9, 11.3)], n=72, angle=30)
    band(g, lit('#9fe8ff', 1.6), 10.4, 9.1, 0.12, 0.03, n=72)
    def drum(i):
        with g.at(0, 8.38, 0, rx=-PI / 2):  # local y = -z
            for zc_, k in ((2.7, 0), (6.5, 1)):
                t = (i * 7 + k * 3) % 11
                if t < 4: g.box(H2 if t < 2 else C2, -0.85, -zc_ - 1.4, -0.1, 0.85, -zc_ + 1.4, 0.22, 0.08)
                elif t < 6: g.box(W, -0.8, -zc_ - 1.3, -0.1, 0.8, -zc_ + 1.3, 0.08, 0); greeble(g, R, bits, -0.7, -zc_ - 1.2, 0.7, -zc_ + 1.2, 5, (0.1, 0.35), (0.3, 0.8), z=0.05)
                elif t < 8:
                    for j in range(4): g.box(lit(WARM, 2.2), -0.5 + (j % 2) * 0.7, -zc_ - 1 + (j // 2) * 1.4, -0.05, -0.25 + (j % 2) * 0.7, -zc_ - 0.4 + (j // 2) * 1.4, 0.06, 0)
                    g.box(DK, -0.75, -zc_ - 1.3, -0.1, 0.75, -zc_ + 1.3, 0.03, 0)
                elif t < 9: g.box(AC, -0.9, -zc_ - 0.3, -0.1, 0.9, -zc_ + 0.3, 0.1, 0)
                else: g.box(ribs('#8c8780', sc=2), -0.8, -zc_ - 1.4, -0.1, 0.8, -zc_ + 1.4, 0.15, 0.03)
            g.box(DK, -0.3, -11.1, 0.6, 0.3, -9.7, 0.85, 0.05)
    ring_of(g, 24, drum)
    def face(i):
        g.beam(DK, (0, 3.4, 13.2), (0, 7.5, 12.25), 0.4, 0.3, 0.05); g.beam(DK, (0, 2.5, -1.7), (0, 7.6, -0.35), 0.4, 0.3, 0.05)
    ring_of(g, 12, face)

    # ---- extensible spine
    prof = []
    for k in range(40):
        z = -23 + k * 0.55; prof += [(1.7, z), (1.95, z + 0.15), (1.95, z + 0.3), (1.7, z + 0.45)]
    zl(g, alloy('#7d7f80', 0.45, sc=3), prof, n=24, angle=50)
    def longeron(i):
        g.rod(ST, (0, 2.5, -23), (0, 2.5, -1), 0.22, 8, caps=False); g.rod(AC if i == 1 else DK, (0.5, 2.3, -23), (0.5, 2.3, -1), 0.12, 6, caps=False)
        for z in range(-22, -1, 4): g.cc(DK, 0, 2.2, z, 0.5, 0.8, 0.4, 0)
    ring_of(g, 4, longeron, PI / 4)
    for z in (-5, -11.5):
        band(g, H2, z, 2.0, 1.6, 1.0, n=32)
        def tanks(i):
            tank(g, PW if i % 2 else foilm('#b9b4a8', 0.35, sc=2), (0, 4.6, z - 2.6), (0, 4.6, z + 2.6), 1.25, 18, DK, 2)
            g.cc(DK, 0, 3.2, z, 0.8, 1.0, 1.0, 0.05)
        ring_of(g, 6, tanks, 0.5 if z < -8 else 0)
    # shuttles on their tubes
    with mirror(g):
        g.cyl(H2, 1.5, 0, -18, 1.0, 3.2, 16, axis='x'); g.cyl(DK, 3.0, 0, -18, 1.2, 0.4, 16, axis='x')
        with g.at(5.6, 0, -18, rz=-PI / 2):
            b = Body([(-3.2, 1.2, 0.8), (-2.4, 1.6, 1.1), (1.2, 1.55, 1.05), (2.8, 1.0, 0.6, -0.1), (3.8, 0.3, 0.2, -0.2)], 0.6)
            g.add(hullm('#c2beb4', sc=1.2), b.skin(nz=12, na=20)); g.add(lens(), b.plate(1.8, 3.0, 0.9, 2.24, 0.06))
            g.add(AC, b.plate(-1.5, -1.0, 0.3, 2.84, 0.04, 2, 10))
            with mirror(g):
                g.add(H2, flatp([(1.2, 0.5), (3.0, -2.2), (3.0, -3.0), (1.2, -2.8)], 0.18, 0.05), T(0, -0.3, 0))
                zc(g, DK, -3.8, -3.0, 0.5, 0.8, 0, 12, 0.4)

    # ---- carapace: overlapping armoured scales on spars
    def scale_r(v): return 9.6 + 3.0 * np.sin(np.minimum(v * 1.25, 1) * PI * 0.62) - v * 4.2
    def carapace(i):
        for k in range(5):
            v0, v1 = k * 0.19, k * 0.19 + 0.25
            v, u = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1, 1, 9), indexing='ij')
            vv = v0 + (v1 - v0) * v; half = 0.40 * (1 - 0.45 * vv) * (0.82 + 0.18 * np.sin(v * PI * 0.8 + 0.3))
            a = u * half; r = scale_r(vv) + 0.9 * v - 1.3 * u ** 2 + 0.25 * (1 - np.abs(u))
            z = 9.5 - vv * 33 - 1.2 * np.abs(u) * v
            P = np.stack([r * np.sin(a), r * np.cos(a), z], -1)
            g.add(C1 if (k + i) % 2 else C2, shell(P, 0.35))
            # keel and edge trim
            keel = P[:, 4] * [1.012, 1.012, 1]
            g.add(DK, sweep(chamfer_rect(0.8, 0.45, 0.12), keel, closed=True, up=(0, 1, 0)))
            if k == 0: g.tube(AC, P[0] * [1.005, 1.005, 1], 0.16, 6)
            with g.mode(lod=1):
                for j in (2, 6): g.tube(DK, P[1:-1, j] * [1.006, 1.006, 1], 0.1, 4, caps=False)
        for z in (-4, -12, -19):
            vv = (9.5 - z) / 33; r = float(scale_r(vv))
            truss(g, ST, (0, 2.0, z), (0, r - 0.3, z - 1.5), 0.8, 0.09, 1.6)
            ram(g, DK, (0, 2.2, z + 3), (0, r * 0.7, z - 1.0), 0.18)
        lamp(g, 'red' if i % 2 else 'white', (0, float(scale_r(0.3)) + 1.3, 9.5 - 0.3 * 33), '#ff3020' if i % 2 else '#fff0e0', 2.5)
    ring_of(g, 6, carapace, PI / 6)

    # ---- Fab and drive
    zl(g, H2, [(2.6, -32.5), (4.6, -30.5), (4.8, -29.5), (4.8, -25), (3.6, -23.2), (1.8, -22.5)], n=48, angle=30)
    for z in (-29.4, -27.2, -25.1): band(g, DK, z, 4.8, 0.5, 0.2, n=48)
    def fab(i):
        with g.at(0, 4.75, -27.2, rx=-PI / 2):
            g.box(W, -1.2, -1.8, -0.2, 1.2, 1.8, 0.3, 0.05); greeble(g, R, bits, -1.1, -1.7, 1.1, 1.7, 8, (0.15, 0.5), (0.4, 1.0), z=0.3, lights=[lit('#ffa040', 3)])
    ring_of(g, 8, fab, PI / 8)
    def radiator(i):
        # swept radiator wings, warm at the root
        for k in range(3):
            r0 = 5.2 + k * 2.7; r1 = r0 + 2.5; s0 = k * 0.9
            pts = [(-24.5 - s0, r0), (-30.5 - s0 * 0.6, r0), (-31.0 - s0 * 0.6, r1), (-25.4 - s0, r1)]
            m = sidep(pts, 0.14, 0.03); m = m.copy(); m.UV = np.c_[m.P[:, 2], m.P[:, 1]]
            g.add(hot(['#c8643c', '#a85a40', '#8a6a60'][k], [1.6, 0.7, 0.2][k], sc=2.2), m)
            g.rod(ST, (0, r1 + 0.1, -25.4 - s0), (0, r1 + 0.1, -31.2 - s0 * 0.6), 0.1, 6)
        g.rod(ST, (0, 4.5, -24.3), (0, 13.4, -27.2), 0.2, 8); g.rod(ST, (0, 4.5, -30.6), (0, 13.4, -32.4), 0.14, 8)
        g.cc(lit('#ff4020', 6, blink=1.3), 0, 13.5, -27.2, 0.3, 0.3, 0.3, 0)
    ring_of(g, 4, radiator, 0)
    # magnetic nozzle
    zl(g, DK, [(1.6, -34), (2.2, -33.4), (2.8, -32.2)], n=32)
    for k, (z, r) in enumerate(((-34.2, 2.6), (-35.4, 3.3), (-36.6, 4.0))):
        g.torus(alloy('#9a7a58', 0.35), 0, 0, z, r, 0.32, 48, 8, axis='z')
        g.torus(lit('#7fa0ff', 3), 0, 0, z, r - 0.33, 0.07, 48, 4, axis='z')
    ring_of(g, 6, lambda i: g.rod(ST, (0, 2.4, -32.3), (0, 4.2, -36.8), 0.13, 6))
    g.add(lit('#a0b8ff', 10), disc(1.7, 32), T(0, 0, -34.05) @ Rx(-PI / 2))
    g.mark('drive', 0, 0, -36); g.mark('scoop', 0, 0, zt); g.mark('fan', 0, 0, -24)
    # antenna fan roots
    ring_of(g, 8, lambda i: g.rod(ST, (0, 4.0, -23.8), (0, 7.5, -22.5), 0.12, 6, 0.05), PI / 8)
    return g
