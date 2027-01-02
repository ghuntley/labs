"""The habitat drum of Theseus."""
import math, random
import numpy as np
from model import *
from parts import *
from arch import *
import furnish  # noqa: F401
import gallery as G_

R_, CY, Z0, Z1 = 8.0, 7.2, -14.0, 14.0
def fl(x): a = abs(x); return 0.0 if a < 1.6 else (a - 1.6) ** 2 * 0.075


class Sec:
    def __init__(s, pts):
        s.p = A(pts)[:-1]; s.n = len(s.p)
        t = np.roll(s.p, -1, 0) - np.roll(s.p, 1, 0); t = norm(t); s.t = t; s.nr = np.c_[-t[:, 1], t[:, 0]]
        q = np.vstack([s.p, s.p[:1]]); s.arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    def at(s, a):
        """Point and inward normal at angle a (0 bottom, pi/2 at +x)."""
        f = (a / TAU % 1) * s.n; i = int(f) % s.n; j = (i + 1) % s.n; u = f - int(f)
        return s.p[i] * (1 - u) + s.p[j] * u, norm(s.nr[i] * (1 - u) + s.nr[j] * u)
    def P(s, a, z, off=0.0): p, n = s.at(a); q = p + n * off; return A((q[0], q[1], z))
    def frame(s, a, z, off=0.0, spin=0.0):
        """Frame standing on the hull: +y toward the axis, +x around the hull, +z along it."""
        p, n = s.at(a); y = A((n[0], n[1], 0)); zz = A((0, 0, 1.0)); x = np.cross(y, zz)
        m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, zz, s.P(a, z, off)
        return m @ Ry(spin) if spin else m
    def wall(s, a, z, off=0.0):
        """Frame on the hull with +z toward the axis and +y around the hull."""
        return s.frame(a, z, off) @ Rx(-PI / 2)
    def sheet(s, a0, a1, z0, z1, off=0.0, na=None, nz=1):
        na = na or max(2, int(abs(a1 - a0) / TAU * 128)); aa = np.linspace(a0, a1, na + 1); zz = np.linspace(z0, z1, nz + 1)
        P = np.array([[s.P(a, z, off) for a in aa] for z in zz])
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]
        N = np.array([[(*s.at(a)[1], 0) for a in aa]] * len(zz))
        m = grid(P, np.stack(np.meshgrid(L + a0 * R_, zz), -1), N)
        c = np.cross(P[0, 1] - P[0, 0], P[1, 0] - P[0, 0])
        return m.flip() if c @ N[0, 0] < 0 else m
    def path(s, a0, a1, z, off=0.0, n=None):
        n = n or max(4, int(abs(a1 - a0) / TAU * 96)); return np.array([s.P(a, z, off) for a in np.linspace(a0, a1, n + 1)])


def hoop(g, S, mat, a0, a1, z, w, d, n=None):
    """A structural ring following the hull."""
    path = S.path(a0, a1, z, -0.02, n)
    # profile in (inward, along z); sweep with fixed up = z puts profile x to one side
    t = norm(path[1] - path[0]); side = np.cross((0, 0, 1), t); inward = A((0 - path[0][0], CY - path[0][1], 0))
    k = 1 if side @ inward > 0 else -1
    prof = [(0, -w / 2), (d * 0.8, -w / 2), (d, -w / 2 + d * 0.2), (d, w / 2 - d * 0.2), (d * 0.8, w / 2), (0, w / 2)]
    prof = [(x * k, y) for x, y in prof]
    g.add(mat, sweep(prof, path, closed=True, up=(0, 0, 1), fixed_up=True, caps=True))


# ---- hull bay modules, built flat-ish in a wall frame: x across (along z), y around, +z inward
BW, BH = 3.5, 2.3
def _bay(g, kind, seed):
    R = random.Random(seed); w, h = BW, BH
    base = R.choice([BONE, BONE2, PALE])
    frame(g, SLATE, 0, 0, -0.12, w, h, 0.08, 0.26, c=0.12)
    if kind == 0:   # plain liner with a service hatch
        plate(g, base, -0.85, 0, -0.1, 1.6, h - 0.2, 0.2, c=0.08); plate(g, base.k(0.95), 0.85, 0.5, -0.1, 1.6, 1.05, 0.2, c=0.08); plate(g, BONE2, 0.85, -0.55, -0.1, 1.6, 0.95, 0.18, c=0.08)
        plate(g, base.k(0.9), -0.85, 0.1, 0.1, 0.9, 1.1, 0.02, c=0.1); handle(g, -0.85, -0.3, 0.12, 0.3, mat=ALU, out=0.05)
        vent(g, 0.85, -0.55, 0.08, 1.1, 0.5, BONE2, 8); decal(g, R.choice(['n03', 'n07', 'nA2', 'nC3']), 0.5, 0.7, 0.1, 0.4, '#55554f', 0.7)
        decal(g, 'p_press', 1.2, 0.3, 0.1, 0.3)
    elif kind == 1:  # open machinery
        g.panel(WORKS, 0, 0, -0.08, w - 0.1, h - 0.1, uv=None)
        for i, (y, r, m) in enumerate(((-0.7, 0.09, ALU), (-0.45, 0.06, COPPER), (0.75, 0.11, GREY), (0.5, 0.04, Mat('wrap', '#b8b0a0', 0.8)))):
            g.rod(m, (-w / 2, y, 0.08), (w / 2, y, 0.08), r, n=10, caps=False)
            for x in (-1.1, 0.3, 1.3): flange(g, (x + i * 0.1, y, 0.08), (1, 0, 0), r)
        for x in (-1.0, 0.2, 1.0):
            g.cc(R.choice([GREY, SLATE, OLIVE, BONE2]), x, 0.05, 0.1, R.uniform(0.4, 0.7), R.uniform(0.4, 0.6), 0.3, bev=0.02)
        leds(g, 0.05, 0.15, 0.255, 5); valve(g, (-0.4, -0.7, 0.15)); greebles(g, -1.6, 1.6, -1, 1, -0.08, 14, 0.12, seed=seed)
        loom(g, [(-1.7, 0.3, 0.05), (-0.5, 0.38, 0.2), (0.6, -0.25, 0.28), (1.7, -0.2, 0.05)], 5, 0.015, 0.05, seed=seed)
    elif kind == 2:  # stowage under netting
        g.panel(Mat('perf', '#55585a', 0.6, 0.5), 0, 0, -0.08, w - 0.1, h - 0.1, uv=None)
        x = -1.6
        while x < 1.3:
            bw = R.uniform(0.5, 0.8); y = -1.0
            while y < 0.6:
                bh = R.uniform(0.4, 0.7); c = R.choice(['#b8b2a2', '#c8c4b8', '#8a8c80', '#6a7278', '#a8744a'])
                if R.random() < 0.8: g.soft(cloth(c, 'fabric', w=0.1), x + bw / 2, y + bh / 2, 0.1, bw - 0.04, bh - 0.04, 0.36, 0.35, 10, 6)
                else: g.cc(worn(c), x + bw / 2, y + bh / 2, 0.08, bw - 0.05, bh - 0.05, 0.32, bev=0.02)
                y += bh
            x += bw
        net(g, -1.62, 1.62, -1.02, 1.02, 0.27, 0.4, 0.06)
    elif kind == 3:  # padded liner
        for i in range(4):
            for j in range(2): g.soft(cloth('#b5b0a4' if (i + j) % 3 else '#9a968c', 'quilt', 0.85, 0.2), -1.23 + i * 0.82, -0.52 + j * 1.04, 0.0, 0.8, 1.02, 0.22, 0.3, 10, 8)
        handle(g, 0, 0, 0.1, 0.6); handle(g, -1.23, 0.6, 0.1, 0.4, True)
    elif kind == 4:  # equipment racks
        plate(g, GRAPH, 0, 0, -0.1, w - 0.15, h - 0.15, 0.1)
        for i in range(5):
            x = -1.28 + i * 0.64; g.cc(R.choice([SLATE, GREY, BONE2]), x, 0, 0.08, 0.6, 1.9, 0.2, bev=0.015)
            if i % 2: g.panel(scr('rackface', 0.6, anim=5 if i == 1 else 0), x, 0.2, 0.183, 0.5, 1.2)
            else: vent(g, x, 0.4, 0.18, 0.44, 0.7, SLATE, 8); plate(g, GREY, x, -0.5, 0.18, 0.44, 0.5, 0.02, c=0.04); leds(g, x - 0.1, -0.4, 0.203, 4)
    elif kind == 5:  # tanks
        g.panel(WORKS.k(0.8), 0, 0, -0.08, w - 0.1, h - 0.1, uv=None)
        for i in range(3):
            y = -0.65 + i * 0.65; m = (WHITE.k(0.8), paint('#7d8a80'), ALU)[i]
            g.lathe(m, -1.4, y, 0.2, [(0, 0), (0.15, 0.03), (0.26, 0.15), (0.28, 0.3), (0.28, 2.5), (0.26, 2.65), (0.15, 2.77), (0, 2.8)], 16, axis='x')
            for x in (-0.8, 0.8): g.cyl(GRAPH, x, y, 0.2, 0.295, 0.08, n=16, axis='x', caps='')
        run(g, COPPER, [(1.4, -0.65, 0.2), (1.6, -0.65, 0.2), (1.6, 0.65, 0.2), (1.4, 0.65, 0.2)], 0.03)
for k in range(6):
    for v in range(2 if k in (0, 1, 2) else 1): family(f'bay{k}{"ab"[v]}', _bay, k, k * 7 + v, ground=False, prop=False, aor=0.4)


@mod(ground=False, prop=False, aor=0.5)
def bundle(g):
    """Seven metres of the spinal bundle along z, centred on the axis."""
    L = 7.0; R = random.Random(3); zs = np.linspace(-L / 2, L / 2, 29); u = (zs + L / 2) / L
    g.cyl(Mat('wrap', '#6e6a62', 0.7), 0, 0, -L / 2, 0.32, L, n=16, axis='z', caps='')
    # rigid mains
    for i, (a, rr, r, m) in enumerate(((0.3, 0.55, 0.13, ALU), (1.9, 0.52, 0.1, Mat('wrap', '#b0a898', 0.8)), (3.3, 0.56, 0.12, GREY), (4.6, 0.5, 0.08, COPPER), (5.5, 0.6, 0.07, paint('#8a4a30')))):
        x, y = math.cos(a) * rr, math.sin(a) * rr; g.rod(m, (x, y, -L / 2), (x, y, L / 2), r, n=12, caps=False)
        for z in (-2.2, 1.3): flange(g, (x, y, z + i * 0.2), (0, 0, 1), r)
    # wandering nerves; each returns to where it began so that lengths join
    for i in range(22):
        a0 = i / 22 * TAU; rr = R.uniform(0.62, 0.95); r = R.uniform(0.02, 0.06); ph = R.random() * 6; amp = R.uniform(0.15, 0.5); f = R.choice([1, 1, 2])
        a = a0 + amp * np.sin(u * TAU * f + ph) * np.sin(u * PI); q = rr + 0.12 * np.sin(u * TAU * 2 + ph) * np.sin(u * PI)
        P = np.c_[np.cos(a) * q, np.sin(a) * q, zs]
        m = [CABLES[0], CABLES[1], Mat('braid', '#8a8478', 0.6, 0.3), CABLES[4], Mat('ribbed', '#3a3c3e', 0.6, s_=0.6), CABLES[2], rubber('#a89a88', 0.5)][i % 7]
        g.tube(m, P, r, n=6, caps=False)
    for i in range(5):
        a0 = i / 5 * TAU + 0.4; a = a0 + 0.5 * np.sin(u * TAU + i) * np.sin(u * PI); q = 0.9 + 0.05 * np.sin(u * PI)
        g.tube(lamp('nerve', 2.2, anim=3), np.c_[np.cos(a) * q, np.sin(a) * q, zs], 0.012, n=4, caps=False)
    # collars
    for z in (-L / 2 + 0.2, 0.0):
        g.lathe(SLATE, 0, 0, z, [(0.9, -0.12), (1.08, -0.12), (1.12, -0.08), (1.12, 0.08), (1.08, 0.12), (0.9, 0.12), (0.9, -0.12)], 32, axis='z')
        for i in range(6):
            with g.at(0, 0, z, rz=i * TAU / 6): g.cc(GRAPH, 1.14, 0, 0, 0.1, 0.16, 0.3, bev=0.02); g.cc(ALU, 0.7, 0, 0, 0.45, 0.05, 0.08, bev=0)
    # opposed ladders
    for s in (-1, 1):
        x = s * 1.45
        for y in (-0.24, 0.24): g.rod(YELLOW.k(0.85), (x, y, -L / 2), (x, y, L / 2), 0.022, n=8, caps=False)
        for i in range(20): z = -L / 2 + 0.175 + i * 0.35; g.rod(ALU, (x, -0.24, z), (x, 0.24, z), 0.014, n=6, caps=False)
        for z in (-L / 2 + 0.2, 0.0):
            for y in (-0.24, 0.24): g.rod(GRAPH, (s * 1.08, y, z), (x, y, z), 0.02, n=6)


HOOP_R, HOOP_Y = 5.0, 8.4

@mod(ground=False, prop=False, aor=0.6)
def biohoop(g):
    """The BioMed ring, turning on its own bearings about z."""
    r = HOOP_R
    g.lathe(WHITE.k(0.85), 0, 0, 0, [(r, -0.5), (r - 0.25, -0.4), (r - 0.3, -0.25), (r - 0.3, 0.25), (r - 0.25, 0.4), (r, 0.5)], 96, axis='z', inside=True)
    g.lathe(GRAPH, 0, 0, 0, [(r, -0.5), (r + 0.12, -0.45), (r + 0.12, 0.45), (r, 0.5)], 96, axis='z')
    for z in (-0.18, 0.18): g.torus(lamp('bio', 1.4), 0, 0, z, r - 0.305, 0.018, 96, 4, axis='z')
    for i in range(24):
        with g.at(rz=i / 24 * TAU):
            g.cc(ALU, r - 0.3, 0, 0, 0.06, 0.12, 0.7, bev=0.01)
            if i % 4 == 0:
                g.cc(WHITE, r - 0.55, 0, 0, 0.5, 1.1, 0.8, bev=0.06, seg=2); g.cc(TEAL, r - 0.55, 0, 0, 0.52, 0.2, 0.82, bev=0.02)
                with g.at(r - 0.805, 0, 0, ry=-PI / 2): g.panel(scr('s_med', 1.2), 0, 0, 0, 0.5, 0.36)
                g.cyl(glass('#80c0c0', 0.25), r - 0.55, 0.65, 0, 0.18, 0.7, n=14); g.cyl(lamp('bio', 1.5), r - 0.55, 0.7, 0, 0.05, 0.6, n=6)
            elif i % 4 == 2: g.cc(GRAPH, r - 0.4, 0, 0, 0.2, 0.7, 0.5, bev=0.03); g.cc(led('#60e0c0', 2, 1), r - 0.505, 0, 0, 0.01, 0.3, 0.05, bev=0)


def build(S):
    sec = Sec(S.L['drum']['section']); R = random.Random(11)
    A0 = 0.98   # where the deck gives way to the hull
    HZ = -12.6  # the BioMed hoop

    with S.inz('drum'):
        # ---- deck
        def deck(x0, x1, mat, n, y=0.0):
            xx = np.linspace(x0, x1, n + 1); zz = np.linspace(Z1, Z0, 8)
            P = np.array([[(x, fl(x) + y, z) for x in xx] for z in zz]); S.grid(mat, P, UV=np.stack([P[..., 0], -P[..., 2]], -1), lm=1.2)
        deck(-1.6, 1.6, DECK, 2); deck(1.6, 7.6, DECK.k(0.92), 16); deck(-7.6, -1.6, DECK.k(0.92), 16)
        # walkway edging and guide lights
        for s in (-1, 1):
            S.box(ALU, s * 1.6 - 0.04, -0.01, Z0, s * 1.6 + 0.04, 0.008, Z1, bev=0.004)
            for z in np.arange(-13, 14, 2.0): S.box(lamp('guide', 2.0), s * 1.72 - 0.015, fl(1.72) - 0.005, z - 0.15, s * 1.72 + 0.015, fl(1.72) + 0.012, z + 0.15, bev=0)
        # kerb where deck meets hull
        G_.gallery(S, sec); G_.deckwork(S)
        # ---- hull backing
        S.add(Mat('plating', '#5e605f', 0.6, 0.2, 0.1), sec.sheet(A0 - 0.05, TAU - A0 + 0.05, Z0, Z1, -0.25, 64, 4), lm=0.5)
        # ---- frames
        zs = [-14, -11.2, -7.2, -3.2, 0.8, 4.8, 8.8, 12.8]
        for z in zs[1:]:
            hoop(S, sec, (SLATE, G_.NAVY, SLATE, G_.RUST, SLATE, G_.SAGE, SLATE)[zs.index(z) - 1], A0 - 0.02, TAU - A0 + 0.02, z, 0.36, 0.42, 72)
            hoop(S, sec, ALU, A0 + 0.05, TAU - A0 - 0.05, z, 0.1, 0.47, 72)
        # stringers
        nb = 13; da = (TAU - 2 * A0) / nb
        for i in range(1, nb):
            with S.at(m=sec.frame(A0 + i * da, 0.8)): S.box(GRAPH, -0.07, -0.25, -12, 0.07, 0.12, 12, bev=0.01)
        # bays
        kinds = ['bay0a', 'bay0b', 'bay1a', 'bay1b', 'bay2a', 'bay2b', 'bay3a', 'bay4a', 'bay5a', 'bay0a', 'bay3a']
        tints = ['#b8e0e0', '#f0dcc0', '#c8d8f0', '#f0d0b8', '#f0dcc0', '#d0e4c8']
        nooks = {(1, 3), (4, 9), (2, 7), (5, 4), (3, 11)}
        for b in range(6):
            z = zs[b + 1] + 2.0
            for i in range(nb):
                a = A0 + (i + 0.5) * da
                if (b, i) in nooks:
                    S.put('tentfar', m=sec.frame(a, z, -0.1, R.uniform(0, 6)))
                    with S.at(m=sec.frame(a, z, -0.2)): S.lathe(GRAPH, 0, 0, 0, [(1.75, 0), (1.75, 0.35), (1.6, 0.4), (1.3, 0.15)], 24)
                    continue
                k = kinds[(b * 5 + i * 3 + R.randrange(3)) % len(kinds)]
                if i in (0, nb - 1) and k == 'bay5a': k = 'bay0b'
                S.put(k, m=sec.wall(a, z, 0.0) @ Sc(1.02, da * R_ / BH * 1.08, 1), lit='volume' if 2 < i < nb - 3 else 'vertex', **({'tint': tints[b]} if (i + b) % 3 else {}))
        # aft strip and the bearing race forward
        S.add(HULL, sec.sheet(A0, TAU - A0, 12.9, 14, 0.0, 64, 1), lm=0.5)
        S.add(WORKS, sec.sheet(A0, TAU - A0, -14, -11.3, -0.1, 64, 1), lm=0.5)
        for z in (HZ - 0.75, HZ + 0.75): hoop(S, sec, GRAPH, A0 + 0.1, TAU - A0 - 0.1, z, 0.2, 0.9, 64)
        for i in range(10):
            a = 1.5 + i * (TAU - 3.0) / 9
            for z in (HZ - 0.75, HZ + 0.75):
                p = sec.P(a, z, 0.8); q = A((p[0], p[1] - HOOP_Y, 0)); q = q / np.linalg.norm(q) * (HOOP_R + 0.2) + (0, HOOP_Y, z)
                S.rod(STEEL, p, q, 0.07); S.cyl(GRAPH, q[0], q[1], z - 0.15, 0.16, 0.3, n=12, axis='z')
        for z in (HZ - 0.75, HZ + 0.75): S.torus(GRAPH, 0, HOOP_Y, z, HOOP_R + 0.2, 0.08, 72, 6, axis='z')
        S.put('biohoop', 0, HOOP_Y, HZ, tag='hoop', moves=True)
        S.data.setdefault('spin', []).append(dict(tag='hoop', at=[0, HOOP_Y, HZ], axis=[0, 0, 1]))

        # ---- long services over the frames
        for a, r, m, off in ((1.75, 0.12, ALU, 0.62), (1.80, 0.08, COPPER, 0.6), (2.75, 0.16, Mat('wrap', '#a8a294', 0.8), 0.68), (3.6, 0.1, GREY, 0.6), (4.5, 0.13, ALU, 0.62), (4.56, 0.07, paint('#8a4a30'), 0.6)):
            p, q = sec.P(a, -11.2, off), sec.P(a, 13.9, off); run(S, m, [p, q], r, 4.0)
        for a, sd in ((2.3, 1), (4.05, 2), (1.3, 3)):
            pts = [sec.P(a + 0.01 * math.sin(z), z, 0.55 if abs(((z + 11.2) / 4) - round((z + 11.2) / 4)) < 0.01 else 0.75) for z in np.arange(-11.2, 12.9, 2.0)]
            loom(S, pts, 6, 0.02, 0.07, seed=sd, k=4)

        # ---- light: bars on the frames, pools with darkness between
        for b, z in enumerate(zs[1:7]):
            for a in (1.45, 2.45, 3.83, 4.83):
                on = (b + int(a * 2)) % 2 == 0
                ch = 'key' if (b + int(a)) % 3 else 'fail'
                p0, p1 = sec.P(a - 0.09, z, 0.52), sec.P(a + 0.09, z, 0.52); n = sec.at(a)[1]
                if on and a in (1.45, 4.83): ch = (('bio', 'bio', 'key', 'aux', 'aux', 'key') if a < 2 else ('aux', 'aux', 'key', 'warm', 'warm', 'key'))[b]
                strip(S, p0, p1, ch if on else 'key2', 22 if on else 10, 0.07, 5 if on else 3, d=(n[0], n[1], 0), rng=22, key=False)
        for z, a in ((-7.2, 1.9), (0.8, 4.3), (8.8, 2.0), (-3.2, 3.9)):
            n = sec.at(a)[1]; beacon(S, sec.P(a, z, 0.47), (n[0], n[1], 0), 'emerg', 40, 20)
        for s, z in ((1, -10), (1, -2), (1, 6), (-1, -6), (-1, 2), (-1, 10)): beacon(S, (s * 5.55, 3.85, z), (-1, 0, 0), 'emerg', 30, 14)
        # red leaking in around the forward bearing
        for a in np.linspace(1.3, TAU - 1.3, 7):
            p0, p1 = sec.P(a - 0.2, -13.7, 0.15), sec.P(a + 0.2, -13.7, 0.15); S.tube(lamp('out', 4), sec.path(a - 0.2, a + 0.2, -13.75, 0.1, 6), 0.04, n=5)
            S.bar(p0 + (0, 0, 0.4), p1 + (0, 0, 0.4), 30, 'out', rng=24, rad=0.3, key=False)

        # ---- end walls
        for z, ry in ((Z0, 0), (Z1, PI)):
            with S.at(0, 0, z, ry): endcap(S, sec, ry == 0)

        # ---- spinal bundle
        for i in range(4): S.put('bundle', 0, CY, -10.5 + i * 7)
        # key light slung under the bundle
        for z, ch, i, cone in ((-4.0, 'key', 22, 60), (8.0, 'key', 40, 70), (1.5, 'key2', 30, 70), (-9.5, 'fail', 30, 70)):
            S.rod(GRAPH, (0, CY - 1.0, z), (0, CY - 1.5, z), 0.04); downlight(S, (0, CY - 1.55, z), (0, -1, 0), ch, i, 0.22, cone, 6, rng=16, key=z > 0, volumetric=1.2)
        # a warm key raking across the table from one side, and a cooler, weaker answer from the other
        for p, t, ch, i, k in (((-3.0, 3.5, -1.6), (0.4, 1.1, -4.4), 'side', 75, True), ((3.2, 3.9, -6.6), (-0.6, 1.2, -3.8), 'key2', 16, False)):
            p, t = A(p), A(t); S.pipe(GRAPH, [(p[0] * 0.25, CY - 0.9, p[2]), (p[0], p[1] + 0.6, p[2]), p + (0, 0.05, 0)], 0.035, bend=0.3)
            downlight(S, p, t - p, ch, i, 0.2, 62, 5, rng=12, key=k, inner=0.4, volumetric=1.0)

    furnish(S, sec, R)


def endcap(S, sec, fwd):
    """Bulkhead closing the drum, in a frame where +z points into the drum."""
    o = [(x * 1.04, CY + (y - CY) * 1.04) for x, y in sec.p[::2] if y > 0.3]
    o = [(-1.6, 0.0), (1.6, 0.0)] + [q for q in o if q[0] > 0] + [q for q in o if q[0] <= 0]
    endwall(S, Mat('plating', '#85857f', 0.55, 0.15, 0.2), o, 0.8, 1.3, 2.6)
    # concentric stiffeners and spokes
    for r, d in ((2.6, 0.25), (4.4, 0.18), (6.2, 0.2)):
        a0, a1 = (-PI, PI) if r < 4 else (-PI + 0.75, PI - 0.75)
        arc_ = [(math.sin(a) * r, CY + math.cos(a) * r, 0) for a in np.linspace(a0, a1, 64)]
        S.sweep(SLATE, [(-0.14, 0), (0.14, 0), (0.1, d), (-0.1, d)], arc_, closed=True, up=(0, 0, 1), fixed_up=True)
    for i in range(16):
        a = (i + 0.5) / 16 * TAU; c, s = math.cos(a), math.sin(a)
        if s < -0.8: continue
        r1 = 7.6 if s > -0.5 else 6.5
        with S.at(c * (2.6 + r1) / 2, CY + s * (2.6 + r1) / 2, 0.08, rz=a): S.cc(GRAPH, 0, 0, 0, r1 - 2.6, 0.16, 0.16, bev=0.02)
    # hub
    S.lathe(SLATE, 0, CY, 0, [(2.7, 0), (2.6, 0.4), (2.2, 0.7), (1.7, 0.8), (1.5, 1.1), (1.25, 1.2), (1.1, 1.0), (0.9, 0.9)], 48, axis='z')
    S.torus(lamp('key', 3), 0, CY, 0.76, 1.95, 0.03, 64, 4, axis='z')
    for i in range(12):
        with S.at(0, CY, 0, rz=i / 12 * TAU): S.cc(ALU, 2.35, 0, 0.62, 0.5, 0.14, 0.2, bev=0.02)
    R = random.Random(5 if fwd else 6)
    if fwd:
        # pipes plunge into the forward bulkhead around the hub
        for i in range(14):
            a = i / 14 * TAU + 0.2
            if math.sin(a) < -0.75: continue
            c, s = math.cos(a), math.sin(a); r = R.choice([0.08, 0.12, 0.16]); m = R.choice([ALU, GREY, COPPER, Mat('wrap', '#b0a898', 0.8), BONE2])
            r2 = R.uniform(3.4, 5.6); tw = R.uniform(-0.25, 0.25); c2, s2 = math.cos(a + tw), math.sin(a + tw)
            pts = [(c * 1.0, CY + s * 1.0, 2.2), (c * 1.9, CY + s * 1.9, 1.5), (c2 * r2, CY + s2 * r2, 0.9), (c2 * (r2 + 0.5), CY + s2 * (r2 + 0.5), -0.1)]
            S.tube(m, spline(pts, 6), r, n=10, caps=False)
            e = A(pts[-1]); S.lathe(GRAPH, e[0], e[1], 0, [(r * 2, 0), (r * 1.8, 0.15), (r * 1.2, 0.25)], 14, axis='z')
        S.bar((-3, CY + 4.6, 0.5), (3, CY + 4.6, 0.5), 14, 'key2', rng=14)
    else:
        for i in range(8):
            a = i / 8 * TAU + 0.4
            if math.sin(a) < -0.8: continue
            with S.at(math.cos(a) * 5.3, CY + math.sin(a) * 5.3, 0, rz=a - PI / 2):
                plate(S, R.choice([BONE2, GREY, PALE]), 0, 0, 0, 2.2, 1.3, 0.12, c=0.15); vent(S, -0.4, 0, 0.12, 0.9, 0.7, GREY, 8); greebles(S, 0.2, 0.9, -0.5, 0.5, 0.12, 5, seed=i)
    # the doorway and what flanks it
    S.put('gate', 0, 0, 0.1)
    for s in (-1, 1):
        panels(S, s * 1.8 if s > 0 else -4.2, 4.2 if s > 0 else -1.8, 0.0, 2.9, 0.02, seed=int(fwd) * 3 + s, size=1.2, busy=0.4)
        S.box(SLATE, min(s * 1.75, s * 4.3), 2.9, 0, max(s * 1.75, s * 4.3), 3.05, 0.2, bev=0.02)
    decal(S, 't_fwd' if fwd else 't_aft', 0, 3.45, 0.0, 1.6, '#c8c4b8', 0.8)
    with S.at(2.3, 1.3, 0.06): S.put('keypadbox')
    with S.at(-2.4, 0.9, 0.06): S.put('extinguisher')
    strip(S, (-1.0, 3.9, 0.3), (1.0, 3.9, 0.3), 'key', 8, 0.06, 5, d=(0, -1, 0.5), rng=9)
    S.box(GRAPH, -1.1, 3.9, 0, 1.1, 4.0, 0.35)


def furnish(S, sec, R):
    with S.inz('drum'):
        it = S.item
        S.put('table', 0, 0, -4)
        fdecal(S, 'ringmark', 0, 0, -4, 5.6, '#b8a070', 0.35)
        for c in S.items('chair'): S.put('chair', c['x'], c['y'], c['z'], c['ry'])
        S.put('mug', 0.75, 0.782, -3.55); S.put('tablet', -0.7, 0.782, -3.6, ry=2.2); S.put('bulb1', 0.5, 0.782, -4.7)
        # galley
        g_ = it('galley'); S.put('galley', g_['x'], g_['y'], g_['z'], g_['ry'])
        S.put('bistro', -2.0, 0, 6.6)
        for c in S.items('stool'): S.put('stool', c['x'], c['y'], c['z'])
        # a warm pendant over the galley table on a boom from the hull
        p = sec.P(TAU - 1.12, 6.6, 0.2); S.pipe(GRAPH, [p, (-4.5, 3.6, 6.6), (-2.0, 3.3, 6.6), (-2.0, 2.75, 6.6)], 0.03, bend=0.3)
        S.lathe(paint('#8a5a34', 0.4), -2.0, 2.55, 6.6, [(0.3, 0), (0.28, 0.03), (0.12, 0.2), (0.04, 0.24)], 24); S.lathe(BONE, -2.0, 2.55, 6.6, [(0.29, 0), (0.1, 0.19)], 24, inside=True)
        S.cyl(lamp('warm', 3.5), -2.0, 2.66, 6.6, 0.12, 0.02, n=16)
        S.spot((-2.0, 2.55, 6.6), (0, -1, 0), 5, 'warm', cone=120, rng=9, rad=0.15, key=True, near=1.0)
        S.point((-2.4, 2.6, 4.4), 5, 'warm', rng=8, rad=0.4)
        fdecal(S, 'd_spill', -2.9, fl(-2.9) + 0.03, 4.0, 0.9, '#201810', 0.4)
        # BioMed
        b = it('biobench'); S.put('biobench', b['x'], b['y'], b['z'], b['ry'])
        m = it('medbed'); S.put('medbed', m['x'], m['y'], m['z'], m['ry'])
        t = it('tank'); S.put('tank', t['x'], t['y'], t['z'], -PI / 2)
        # gantry carrying the surgical light and the serpents
        for z in (-12.9, -10.6):
            S.pipe(WHITE.k(0.8), [(5.6, fl(5.6) - 0.2, z), (5.6, 3.3, z), (4.6, 3.9, z), (2.6, 3.9, z)], 0.07, bend=0.5)
        S.box(WHITE.k(0.8), 2.5, 3.8, -13.1, 3.7, 3.95, -10.4, bev=0.04)
        for k in range(4): S.box(lamp('bio', 2.2), 2.7, 3.79, -12.85 + k * 0.58, 3.5, 3.8, -12.45 + k * 0.58, bev=0)
        S.area((3.1, 3.7, -11.75), (0.45, 0, 0), (0, 0, 1.1), 7, 'bio', d=(0, -1, 0), rng=10, key=True)
        S.aim((1.2, 4.6, -8.2), (3.2, 1.2, -9.4), 14, 'bio', cone=60, rng=10, rad=0.2, key=True)
        S.rod(GRAPH, (1.2, 4.7, -8.2), (0.6, CY - 1.0, -8.2), 0.025); downlight(S, (1.2, 4.7, -8.2), (2, -3.4, -1.2), 'bio', 0, 0.14, e=3)
        S.put('waldo', 3.3, 3.8, -11.0, ry=-PI / 2 + 0.3, tag='arm1', moves=True); S.put('waldo2', 2.8, 3.8, -12.6, ry=0.4, tag='arm2', moves=True)
        S.data.setdefault('sway', []).extend([dict(tag='arm1', at=[3.3, 3.8, -11.0], arm=1), dict(tag='arm2', at=[2.8, 3.8, -12.6], arm=1)])
        S.put('medkit', 1.9, fl(1.9), -13.2, ry=0.3); S.put('case1', 4.6, fl(4.6) - 0.03, -12.6, ry=1.4)
        # quarters
        for n in ('tent', 'tent2'):
            for c in S.items(n):
                if abs(c['z']) < 14: S.put(n, c['x'], c['y'], c['z'], c['ry'])
        for n, k in (('lockers', 'lockers'), ('console', 'console')):
            for c in S.items(n):
                if abs(c['z']) < 14: S.put(k, c['x'], c['y'], c['z'], c['ry'])
        S.put('crate0', 4.2, fl(4.2) - 0.12, 5.2, ry=0.3); S.put('case2', 4.2, fl(4.2) + 0.68, 5.2, ry=0.8)
        # three stairways into empty air
        with S.at(m=sec.frame(1.75, 2.0, 0.1, 0.15)): S.put('stairs')
        with S.at(m=sec.frame(TAU - 1.8, -6.0, 0.1, PI - 0.15)): S.put('stairs')
        with S.at(m=sec.frame(2.6, 6.8, 0.1, PI / 2)): S.put('stairs')
        ground(S)
        # clutter in clusters at the edges
        for n, x, z, r in (('duffel', 2.7, 11.7, 0.4), ('case0', -2.5, 12.4, 1.2), ('case1', 2.3, 12.9, 0.2), ('duffel', -2.6, -12.5, 2.2), ('bag2', -3.3, -12.9, 0.3), ('bag0', 3.4, 12.6, 1.0),
                           ('coil', -3.6, -1.9, 0), ('bag3', 4.9, 6.6, 1.4), ('ball', 3.3, 5.6, 0)):
            S.put(n, x, fl(x) - 0.04, z, ry=r, rz=-math.atan(0.15 * max(0, abs(x) - 1.6)) * (1 if x > 0 else -1) * 0.8)
        for x, z, n, w in ((0.4, 7, 'd_scuff', 2.4), (-0.5, -0.3, 'd_scuff', 2.2), (0.3, -9, 'd_stain', 2.5), (-0.6, 10.5, 'd_stain2', 2)): fdecal(S, n, x, 0, z, w, '#151515', 0.35, rot=x * 3)
        for z, r in ((-12.6, PI / 2), (12.6, -PI / 2)):
            fdecal(S, 'chev', 0, 0, z, 1.2, '#c8c4b8', 0.5, rot=r); fdecal(S, 'stripe', 0, 0, z * 1.065, 2.4, a=0.7)


def ground(S):
    """Footings, overhead ties and clustered stores that settle the furniture into the drum."""
    one = lambda n: [c for c in S.items(n) if abs(c['z']) < 14][0]
    for n, w, d, acc, ch, h in (('galley', 2.7, 0.72, G_.RUST, 'warm', 2.3), ('lockers', 2.0, 0.55, G_.OCHRE, 'aux', 2.0), ('console', 1.9, 0.7, G_.NAVY, 'holo', 0), ('biobench', 2.5, 0.8, TEAL, 'bio', 2.2)):
        it = one(n); G_.footing(S, it, w, d, acc, ch)
        reach = G_.EDGE - abs(it['x']) + 0.3
        with S.on(it):
            if h:   # a hood tying the top back into the gallery
                S.box(SLATE, -w / 2 - 0.1, h + 0.55, -reach, w / 2 + 0.1, h + 0.7, 0.25, bev=0.02); S.box(acc, -w / 2 - 0.1, h + 0.57, 0.25, w / 2 + 0.1, h + 0.68, 0.27, bev=0)
                S.box(lamp(ch, 2.5), -w / 2 + 0.2, h + 0.54, 0.1, w / 2 - 0.2, h + 0.55, 0.16, bev=0)
                for k in (-1, 1): S.box(SLATE, k * (w / 2 + 0.07) - 0.04, 0.3, -d / 2 - 0.08, k * (w / 2 + 0.07) + 0.04, h + 0.6, -d / 2 + 0.02, bev=0.01)
                loom(S, [(-w * 0.3, h, -0.1), (-w * 0.3, h + 0.3, -0.3), (-w * 0.2, h + 0.4, -reach)], 5, 0.016, 0.05, seed=len(n))
            else:
                for k in (-1, 1): S.beam(GRAPH, (k * 0.7, 0.9, -0.3), (k * 0.7, 1.3, -reach), 0.06, 0.1)
                loom(S, [(0, 1.0, -0.33), (0.1, 0.9, -0.7), (0.2, 1.1, -reach)], 6, 0.016, 0.06, seed=21)
    t = S.item('tank'); S.lathe(GRAPH, t['x'], t['y'] - 0.6, t['z'], [(0.62, 0), (0.62, 0.62), (0.58, 0.66), (0.4, 0.66)], 8)
    S.torus(lamp('bio', 1.6), t['x'], t['y'] - 0.02, t['z'], 0.6, 0.012, 8, 4)
    for i in range(2): run(S, (ALU, TEAL)[i], [(t['x'], t['y'] + 2.8, t['z'] + i * 0.15 - 0.07), (t['x'], 3.85, t['z'] + i * 0.15 - 0.07), (5.7, 3.85, t['z'] + i * 0.15 - 0.07)], 0.04)
    # stores gathered against the gallery and beside the furniture
    for n, x, z, r in (('stack', 4.95, -0.6, -PI / 2), ('bottles', 5.2, 0.75, -PI / 2), ('cart', 4.9, 4.15, 0.2), ('stack', 5.0, -5.3, -PI / 2 + 0.05), ('bottles', -5.2, -2.5, PI / 2),
                       ('stack', -4.95, -6.0, PI / 2), ('cart', -4.8, 2.5, 1.3), ('stack', -4.95, 7.0, PI / 2 - 0.05), ('bottles', -5.2, 8.3, PI / 2), ('stack', 4.95, 12.6, -PI / 2), ('bottles', -5.2, -13.0, PI / 2),
                       ('cart', 4.9, -2.0, 2.9)):
        S.put(n, x, fl(x) + 0.03, z, r)
    for n, x, z, r in (('bag1', 4.3, 0.6, 1.2), ('case2', 4.4, 6.1, 0.4), ('bag0', -4.3, 7.9, 0.5), ('case0', -4.4, -7.1, 1.0), ('bag2', 4.5, -4.2, 0.3), ('duffel', -4.6, 0.6, 1.5), ('bag4', -4.5, 1.4, 0.2)):
        S.put(n, x, fl(x) - 0.03, z, r, rz=G_.tilt(x) * 0.8)
