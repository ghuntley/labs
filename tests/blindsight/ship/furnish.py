"""The furnishings of Theseus. Each faces +z and stands on y=0."""
import math, random
import numpy as np
from model import *
from parts import *


def ring_pts(r, n, y=0, a0=0): return [(math.sin(a0 + i / n * TAU) * r, y, math.cos(a0 + i / n * TAU) * r) for i in range(n)]
def disc_uv(r, n=48, y=0.0):
    """A disc facing up with 0..1 uvs, image top toward -z."""
    m = disc(r, n).copy(); m.P = m.P + (0, y, 0); m.UV = np.c_[m.P[:, 0] / r * 0.5 + 0.5, 0.5 - m.P[:, 2] / r * 0.5]; return m


# ------------------------------------------------------------------ Commons
@mod(aor=0.4)
def table(g):
    """The Commons table: a moulded rim around dark glass, a projector well and a ribbed pedestal."""
    top = 0.80
    g.lathe(GRAPH, 0, 0, 0, [(0.62, 0), (0.62, 0.03), (0.58, 0.05), (0.36, 0.08), (0.26, 0.16), (0.22, 0.5), (0.3, 0.62), (0.7, 0.70), (0, 0.70)], 40)
    g.lathe(ALU, 0, 0, 0, [(0.63, 0.0), (0.63, 0.012), (0.6, 0.02)], 40)
    for i in range(10):
        with g.at(ry=i / 10 * TAU):
            g.ext(ALU, [(0.2, 0.1), (0.5, 0.04), (0.5, 0.07), (0.3, 0.2), (0.27, 0.48), (0.36, 0.6), (0.75, 0.69), (0.75, 0.71), (0.2, 0.66)], 0.025, z=-0.0125, bev=0.005)
    g.torus(lamp('holo', 2.5), 0, 0.33, 0, 0.245, 0.012, 32, 6)
    for y in (0.26, 0.4): g.torus(STEEL, 0, y, 0, 0.25, 0.02, 32, 6)
    # rim
    g.lathe(worn('#a8a49a', 0.45, 0.3), 0, 0, 0, [(0.6, 0.69), (1.12, 0.70), (1.2, 0.725), (1.235, 0.755), (1.24, 0.775), (1.225, top - 0.005), (1.2, top), (1.06, top), (1.04, top - 0.012)], 64, angle=50)
    g.lathe(GRAPH, 0, 0, 0, [(1.04, top - 0.012), (1.03, top - 0.02), (0, top - 0.02)], 64)
    g.torus(rubber('#2a2b2c'), 0, 0.765, 0, 1.238, 0.012, 64, 6)
    g.add(scr('tabletop', 1.3, 'holo', 0), disc_uv(1.03, 64, top - 0.018))
    g.torus(lamp('holo', 1.5), 0, 0.695, 0, 1.08, 0.008, 64, 4)
    # projector well
    g.lathe(ALU, 0, top - 0.02, 0, [(0.3, 0), (0.29, 0.015), (0.24, 0.03), (0.2, 0.03), (0.18, 0.012), (0.12, 0.012)], 40)
    g.lathe(lamp('holo', 4), 0, top - 0.02, 0, [(0.12, 0.012), (0.06, 0.03), (0, 0.035)], 24)
    g.torus(lamp('holo', 3), 0, top + 0.011, 0, 0.22, 0.006, 40, 4)
    for i in range(12):
        with g.at(ry=i / 12 * TAU): g.cb(GRAPH, 0, top - 0.02, 0.33, 0.03, 0.012, 0.06, bev=0.003)
    # seams and touch strips at each place
    for a in (0, 1.25, -1.25, 2.5, -2.5):
        with g.at(ry=a):
            g.cb(GRAPH, 0, top - 0.002, 1.13, 0.3, 0.006, 0.07, bev=0.002)
            for k in range(4): g.cb(led('#70c8e0' if k else '#f0a040', 1.2), -0.1 + k * 0.066, top + 0.003, 1.13, 0.04, 0.003, 0.03, bev=0)
        with g.at(ry=a + 0.62): g.cb(GRAPH, 0, top - 0.004, 1.13, 0.006, 0.006, 0.14, bev=0)
    g.point((0, 1.25, 0), 1.2, 'holo', rng=5, rad=0.3, shadow=False, key=False)


def shell_seat(g, mat, w=0.5, d=0.48, back=0.55, lean=0.16, wrap=0.06, t=0.03, n=10):
    """A one-piece curved seat shell; the sitting surface is at y=0."""
    prof = spline([(d / 2, -0.03), (d / 2 - 0.06, 0), (0, -0.01), (-d / 2 + 0.08, -0.01), (-d / 2, 0.06), (-d / 2 - lean * 0.4, back * 0.45), (-d / 2 - lean, back)], 4)
    u = np.linspace(-1, 1, n + 1); P = np.zeros((len(prof), n + 1, 3))
    tg = norm(np.gradient(prof, axis=0)); nn = np.c_[tg[:, 1], -tg[:, 0]]
    if nn[2, 1] < 0: nn = -nn
    for i, ((z, y), (nz, ny)) in enumerate(zip(prof, nn)):
        s = i / (len(prof) - 1); ww = w / 2 * (1 - 0.18 * max(0, s - 0.6) / 0.4) * (0.92 + 0.08 * math.sin(min(1, s * 3) * PI / 2))
        k = wrap * u ** 2 * (0.6 + 0.8 * s)
        P[i, :, 0] = u * ww; P[i, :, 1] = y + ny * k; P[i, :, 2] = z + nz * k
    m = grid(P)
    if m.N[len(m.N) // 8][1] < 0: m = m.flip()
    g.add(mat, m)
    Q = P.reshape(-1, 3) - m.N * t; b = grid(Q.reshape(P.shape)); b = b.flip() if (b.N * m.N).sum() > 0 else b; g.add(mat, b)
    edge = np.concatenate([P[0], P[1:, -1], P[-1, -2::-1], P[-2:0:-1, 0]]); g.tube(mat, edge - 0, t * 0.6, n=5, loop=True)
    return P


@mod(aor=0.25)
def chair(g):
    """Commons chair, seat at 0.48 m."""
    g.lathe(GRAPH, 0, 0, 0, [(0.24, 0), (0.24, 0.015), (0.2, 0.03), (0.06, 0.06), (0.035, 0.1)], 24)
    g.cyl(CHROME, 0, 0.08, 0, 0.028, 0.3, n=12); g.cyl(GRAPH, 0, 0.1, 0, 0.04, 0.12, n=12, bev=0.005)
    g.lathe(ALU, 0, 0.36, 0, [(0.03, 0), (0.12, 0.03), (0.16, 0.06), (0, 0.06)], 20)
    for i in range(4):
        a = i * TAU / 4 + 0.78; g.cyl(STEEL, math.sin(a) * 0.19, 0.02, math.cos(a) * 0.19, 0.012, 0.012, n=6)
    with g.at(0, 0.445, 0.0):
        shell_seat(g, BONE, 0.52, 0.5, 0.62, 0.14, 0.07, 0.025)
    fab = cloth('#4b5257', 'fabric', w=0.1)
    g.cushion(fab, 0, 0.425, 0.03, 0.42, 0.055, 0.4, 0.25)
    with g.at(0, 0.56, -0.235, rx=-0.24):
        with g.at(rx=PI / 2): g.cushion(fab, 0, -0.01, -0.24, 0.38, 0.05, 0.4, 0.3)
    for s in (-1, 1):
        g.tube(ALU, spline([(s * 0.2, 0.42, -0.12), (s * 0.28, 0.5, -0.12), (s * 0.29, 0.63, -0.08), (s * 0.29, 0.65, 0.12)], 4), 0.014)
        g.cc(rubber('#2c2d2e'), s * 0.29, 0.665, 0.04, 0.05, 0.025, 0.24, bev=0.01)


@mod(aor=0.2)
def stool(g):
    g.lathe(GRAPH, 0, -0.1, 0, [(0.2, 0), (0.2, 0.11), (0.17, 0.13), (0.05, 0.16), (0.03, 0.2)], 20)
    g.cyl(CHROME, 0, 0.08, 0, 0.026, 0.36, n=12); g.torus(ALU, 0, 0.2, 0, 0.16, 0.011, 24, 6)
    for i in range(3): a = i * TAU / 3; g.rod(ALU, (0, 0.24, 0), (math.sin(a) * 0.16, 0.2, math.cos(a) * 0.16), 0.009, n=5)
    g.lathe(BONE, 0, 0.41, 0, [(0.03, 0), (0.17, 0.02), (0.2, 0.04), (0.19, 0.05)], 24)
    g.lathe(cloth('#5a4a3e', 'leather', 0.55, 0.05), 0, 0.455, 0, [(0.19, 0), (0.205, 0.015), (0.2, 0.035), (0.17, 0.047), (0, 0.045)], 24, angle=70)


@mod(aor=0.3)
def bistro(g):
    """The galley's standing table, top at 0.79 m."""
    g.lathe(GRAPH, 0, -0.05, 0, [(0.28, 0), (0.28, 0.07), (0.08, 0.12), (0.045, 0.2)], 24); g.cyl(ALU, 0, 0.1, 0, 0.04, 0.62, n=14)
    g.lathe(GRAPH, 0, 0.66, 0, [(0.04, 0), (0.3, 0.08), (0.5, 0.09)], 32)
    g.lathe(comp('#6e6256', 0.6, 0.3), 0, 0.745, 0, [(0.3, 0), (0.53, 0.005), (0.55, 0.02), (0.55, 0.035), (0.54, 0.045), (0, 0.045)], 48)
    g.torus(ALU, 0, 0.772, 0, 0.551, 0.006, 48, 4)
    g.put('mug', 0.15, 0.79, -0.12); g.put('bulb0', -0.1, 0.79, -0.2); g.put('bulb1', -0.02, 0.79, -0.27); g.put('brick0', 0.22, 0.79, 0.12, ry=0.5)


# ------------------------------------------------------------------ galley
@mod(aor=0.35)
def galley(g):
    """Food bricks, squeezebulbs and coffee from a wall of dispensers. 2.7 m wide."""
    W, D = 2.7, 0.72
    g.box(GRAPH, -W / 2, -0.5, -D / 2, W / 2, 0.1, D / 2 - 0.08, bev=0.01)
    g.box(paint('#8a4a2c'), -W / 2, 0.1, -D / 2, W / 2, 0.9, D / 2 - 0.03, bev=0.015)
    for i in range(4):
        x = -W / 2 + 0.34 + i * 0.675
        if i == 1:
            for j in range(3): plate(g, BONE, x, 0.24 + j * 0.25, D / 2 - 0.03, 0.64, 0.23, 0.025, c=0.02); g.cc(GRAPH, x, 0.31 + j * 0.25, D / 2, 0.24, 0.025, 0.02)
        else:
            plate(g, paint('#a8603a') if i != 2 else BONE, x, 0.5, D / 2 - 0.03, 0.64, 0.74, 0.025, c=0.04); g.cc(GRAPH, x + 0.24, 0.62, D / 2, 0.025, 0.2, 0.02)
            if i == 3: vent(g, x - 0.05, 0.35, D / 2 - 0.005, 0.36, 0.24, BONE2)
    decal(g, 'p_h2o', -1.01, 0.7, D / 2 - 0.005, 0.22); decal(g, 't_galley', 0.34, 0.72, D / 2 - 0.005, 0.4, '#4a4a48', 0.8)
    # worktop
    g.box(Mat('brushed', '#a9aaa6', 0.32, 1.0, 0.1), -W / 2 - 0.02, 0.9, -D / 2, W / 2 + 0.02, 0.95, D / 2 + 0.04, bev=0.012)
    g.box(ALU, -W / 2, 0.95, D / 2 + 0.02, W / 2, 0.965, D / 2 + 0.035, bev=0.004)
    # back and upper housing
    g.box(Mat('clean', '#8f8d86', 0.4, 0.3, 0.1), -W / 2, 0.95, -D / 2, W / 2, 1.6, -D / 2 + 0.06, bev=0)
    g.box(BONE, -W / 2, 1.62, -D / 2, W / 2, 2.3, 0.12, bev=0.03)
    for s in (-1, 1): g.box(BONE2, s * W / 2 - (0.06 if s > 0 else 0), 0.95, -D / 2, s * W / 2 + (0.06 if s < 0 else 0), 1.64, 0.05, bev=0.015)
    # brick magazines behind glass
    for i in range(6):
        x = -1.15 + i * 0.17
        g.box(GRAPH, x - 0.075, 1.7, 0.12, x + 0.075, 2.2, 0.125, bev=0)
        for j in range(g.rng.randint(4, 10)): g.cb(comp(('#a8552a', '#4c6e58', '#3d5878', '#b89a50', '#7a4a6a', '#8a8a80')[i], 0.5, 0), x, 1.72 + j * 0.045, 0.14, 0.12, 0.036, 0.03, bev=0.005)
        g.panel(glass('#a0b0b0', 0.12), x, 1.95, 0.165, 0.15, 0.5)
        g.box(BONE2, x + 0.075, 1.68, 0.12, x + 0.095, 2.22, 0.17, bev=0.004)
    g.box(BONE2, -1.25, 1.68, 0.12, -1.225, 2.22, 0.17, bev=0.004)
    # dispenser
    g.box(ALU, -1.1, 0.95, -0.3, -0.45, 1.6, -0.02, bev=0.02); g.box(BLACK, -1.0, 1.0, -0.03, -0.55, 1.28, -0.01, bev=0.005)
    g.box(STEEL, -1.02, 0.99, -0.03, -0.53, 1.01, 0.12, bev=0.005); g.box(lamp('warm', 3), -0.95, 1.26, -0.02, -0.6, 1.27, 0.0, bev=0)
    g.panel(scr('s_b', 1.4), -0.775, 1.44, -0.017, 0.36, 0.22); g.put('brick1', -0.8, 1.01, 0.05, ry=0.2); g.put('brick2', -0.68, 1.01, 0.04, ry=-0.3)
    # coffee
    g.box(GRAPH, -0.3, 0.95, -0.3, 0.15, 1.45, -0.05, bev=0.02); g.box(ALU, -0.3, 1.25, -0.06, 0.15, 1.45, 0.12, bev=0.02)
    for x in (-0.17, 0.02): g.cyl(CHROME, x, 1.19, 0.04, 0.025, 0.06, n=10); g.cyl(led('#f0a040', 2), x, 1.35, 0.12, 0.012, 0.005, n=8, axis='z')
    g.box(Mat('grate', '#777777', 0.4, 1, 0), -0.28, 0.95, -0.05, 0.13, 0.97, 0.14, bev=0); g.put('mug', -0.17, 0.97, 0.04)
    # rack of squeezebulbs
    g.box(GRAPH, 0.3, 1.0, -0.3, 1.25, 1.58, -0.26, bev=0.01)
    for j in range(2):
        y = 1.04 + j * 0.27; g.box(ALU, 0.32, y, -0.27, 1.23, y + 0.015, -0.12, bev=0.003); g.rod(ALU, (0.32, y + 0.1, -0.13), (1.23, y + 0.1, -0.13), 0.006)
        for i in range(8):
            if g.rng.random() < 0.85: g.put(f'bulb{(i // 3 + j * 2) % 5}', 0.38 + i * 0.113, y + 0.015, -0.19)
    # upper doors and a status screen
    screen(g, 's_list', 0.2, 1.96, 0.12, 0.6, 0.4, 1.1)
    for i in range(2): plate(g, BONE2, 0.78 + i * 0.0, 1.83 + i * 0.27, 0.12, 0.4, 0.24, 0.02, c=0.02); g.cc(GRAPH, 0.78, 1.76 + i * 0.27, 0.145, 0.16, 0.02, 0.015)
    vent(g, 1.16, 1.96, 0.12, 0.24, 0.44, BONE2)
    strip(g, (-1.2, 1.615, 0.0), (1.2, 1.615, 0.0), 'warm', 3.0, 0.04, 5, rng=6)
    g.put('tablet', 0.55, 0.95, 0.15, ry=0.3); g.put('bulb3', 0.95, 0.95, 0.12); g.put('brick0', 0.3, 0.95, 0.2, ry=1.0)
    # services over the top
    for i, x in enumerate((-0.9, -0.75, 0.9)): run(g, (ALU, COPPER, GREY)[i], [(x, 2.3, -0.2), (x, 2.7, -0.2), (x, 2.9, -0.9)], 0.04, 0)


# ------------------------------------------------------------------ BioMed
@mod(aor=0.35)
def biobench(g):
    """Laboratory bench with analyser, centrifuge and sample racks. 2.5 m wide."""
    W, D = 2.5, 0.8
    g.box(GRAPH, -W / 2, -0.6, -D / 2, W / 2, 0.1, D / 2 - 0.08)
    g.box(WHITE.k(0.85), -W / 2, 0.1, -D / 2, W / 2, 0.88, D / 2 - 0.04, bev=0.015)
    for i in range(4):
        x = -0.93 + i * 0.62
        for j in range(3 if i % 2 == 0 else 1):
            hh = 0.24 if i % 2 == 0 else 0.72; y = 0.24 + j * 0.25 if i % 2 == 0 else 0.49
            plate(g, WHITE, x, y, D / 2 - 0.04, 0.59, hh, 0.02, c=0.015); g.cc(TEAL, x, y + hh / 2 - 0.06, D / 2 - 0.015, 0.3, 0.02, 0.02)
    g.box(gloss('#2a3034', 0.25), -W / 2 - 0.02, 0.88, -D / 2, W / 2 + 0.02, 0.92, D / 2 + 0.02, bev=0.01)
    g.box(GRAPH, -W / 2, 0.92, -D / 2, W / 2, 2.1, -D / 2 + 0.03, bev=0)
    for i in range(2): g.skin(photo('p_lab', k=0.95), -0.625 + i * 1.25, 1.51, -D / 2 + 0.035, 1.25, 1.18, (0, 0.35, 1, 1) if i else (1, 0.35, 0, 1))
    for s in (-1, 1): g.box(ALU, s * W / 2 - 0.03, 0.92, -D / 2, s * W / 2 + 0.03, 2.15, -D / 2 + 0.08)
    g.box(WHITE, -W / 2, 1.62, -D / 2, -0.1, 1.65, -0.08, bev=0.008)
    g.box(WHITE, -W / 2 - 0.03, 2.1, -D / 2, W / 2 + 0.03, 2.2, 0.0, bev=0.02)
    strip(g, (-1.15, 2.095, -0.1), (1.15, 2.095, -0.1), 'bio', 2.0, 0.05, 2.2, rng=6)
    # reagent bottles
    for i in range(9):
        x = -1.15 + i * 0.12; c = ('#c8d8d8', '#8a5a2a', '#d8d8d0', '#4a7a8a')[i % 4]; h = g.rng.uniform(0.12, 0.22)
        g.lathe(gloss(c, 0.2), x, 1.65, -0.22, [(0, 0), (0.04, 0), (0.042, h * 0.7), (0.018, h * 0.9), (0.018, h)], 10); g.cyl(comp(('#c04030', '#3060a0', '#e0e0e0')[i % 3]), x, 1.65 + h, -0.22, 0.022, 0.03, n=8)
    # analyser
    g.cb(WHITE, -0.85, 0.92, -0.1, 0.6, 0.42, 0.45, bev=0.04, seg=2); g.cc(SCREENBG, -0.85, 1.16, 0.126, 0.44, 0.24, 0.01)
    g.panel(scr('s_c', 1.5), -0.92, 1.17, 0.133, 0.24, 0.16); leds(g, -0.74, 1.2, 0.133, 3); g.cc(GRAPH, -0.85, 0.99, 0.13, 0.3, 0.05, 0.03)
    # centrifuge
    g.lathe(WHITE, -0.2, 0.92, -0.05, [(0.2, 0), (0.22, 0.03), (0.22, 0.2), (0.19, 0.24), (0.15, 0.25)], 28); g.lathe(gloss('#30404a', 0.1), -0.2, 1.17, -0.05, [(0.15, 0), (0.1, 0.03), (0, 0.04)], 24)
    g.torus(led('#60e0c0', 2), -0.2, 1.165, -0.05, 0.165, 0.006, 28, 4)
    # sample rack
    g.cb(ALU, 0.3, 0.92, 0.05, 0.36, 0.05, 0.14, bev=0.005)
    for i in range(8):
        for j in range(2):
            x, z = 0.16 + i * 0.04, 0.02 + j * 0.06; g.cyl(gloss(('#7a1a18', '#c8a040', '#6a9aa0')[(i + j) % 3], 0.15), x, 0.95, z, 0.011, 0.1, n=6); g.cyl(WHITE, x, 1.05, z, 0.013, 0.02, n=6)
    # microscope
    g.cb(GRAPH, 0.85, 0.92, -0.05, 0.22, 0.05, 0.3, bev=0.01); g.beam(WHITE, (0.85, 0.95, -0.17), (0.85, 1.3, -0.12), 0.07, 0.08, 0.01)
    g.beam(WHITE, (0.85, 1.3, -0.14), (0.85, 1.28, 0.05), 0.08, 0.07, 0.01); g.cyl(GRAPH, 0.85, 1.16, 0.02, 0.03, 0.1, n=10); g.cb(GRAPH, 0.85, 1.08, 0.0, 0.16, 0.015, 0.14)
    g.rod(GRAPH, (0.85, 1.3, 0.03), (0.85, 1.4, 0.14), 0.025)
    screen(g, 's_spec', 0.3, 1.72, -0.36, 0.62, 0.41, 1.5, light=1.5); screen(g, 's_med', 0.95, 1.72, -0.36, 0.5, 0.36, 1.5)
    g.put('tablet', 0.55, 0.92, 0.25, ry=-0.2)
    decal(g, 'p_med', -0.31, 0.6, D / 2 - 0.02, 0.24)
    loom(g, [(-0.6, 1.0, -0.3), (-0.4, 0.95, -0.33), (0.0, 0.95, -0.33), (0.2, 1.5, -0.34)], 3, 0.008, 0.02, seed=2)


@mod(aor=0.3)
def medbed(g):
    """Examination couch, long axis along z."""
    g.cb(GRAPH, 0, -0.1, 0, 0.6, 0.16, 1.3, bev=0.02); g.cb(ALU, 0, 0.06, 0, 0.3, 0.5, 0.5, bev=0.03)
    for i in range(5): g.cb(GRAPH, 0, 0.12 + i * 0.08, 0, 0.32, 0.03, 0.52, bev=0.005)
    g.cb(WHITE, 0, 0.56, 0, 0.78, 0.1, 2.0, bev=0.04, seg=2)
    pad = cloth('#4f6f78', 'leather', 0.5, 0.05)
    g.cushion(pad, 0, 0.66, 0.35, 0.68, 0.09, 1.2, 0.2)
    with g.at(0, 0.68, -0.28, rx=0.3): g.cushion(pad, 0, -0.02, -0.36, 0.68, 0.09, 0.72, 0.2); g.cushion(cloth('#c8ccc8'), 0, 0.07, -0.55, 0.4, 0.07, 0.24, 0.5)
    for s in (-1, 1):
        g.pipe(CHROME, [(s * 0.39, 0.6, -0.3), (s * 0.45, 0.6, -0.3), (s * 0.45, 0.6, 0.8), (s * 0.39, 0.6, 0.8)], 0.012)
        g.box(lamp('bio', 2), s * 0.39 - 0.005, 0.58, -0.8, s * 0.39 + 0.005, 0.6, 0.8, bev=0)
    for z in (0.2, 0.7): g.strap(WEB, [(-0.36, 0.66, z), (-0.33, 0.765, z), (0.33, 0.765, z), (0.36, 0.66, z)], 0.05)
    # scanner arch over the foot
    arch = [(math.cos(a) * 0.62, 0.6 + math.sin(a) * 0.75, 0.75) for a in np.linspace(0, PI, 17)]
    g.sweep(WHITE, rrect(0.16, 0.1, 0.03, 2), arch, closed=True, up=(0, 0, 1))
    g.tube(lamp('bio', 3), [(math.cos(a) * 0.55, 0.6 + math.sin(a) * 0.68, 0.75) for a in np.linspace(0.3, PI - 0.3, 12)], 0.012, n=5)
    # monitor on an arm
    g.rod(ALU, (0.3, 0.6, -0.9), (0.55, 1.5, -0.95), 0.02)
    with g.at(0.55, 1.6, -0.95, ry=0.9): screen(g, 's_med', 0, 0, 0, 0.45, 0.3, 1.6)


def _tank(g, c='#3a8a80', ch='bio'):
    g.lathe(GRAPH, 0, -0.4, 0, [(0.46, 0), (0.46, 0.7), (0.42, 0.78), (0.36, 0.8)], 28)
    g.lathe(WHITE, 0, 0.05, 0, [(0.47, 0), (0.48, 0.02), (0.48, 0.2), (0.46, 0.24)], 28)
    g.lathe(WHITE, 0, 1.95, 0, [(0.36, 0), (0.44, 0.03), (0.46, 0.1), (0.44, 0.25), (0.3, 0.35), (0.1, 0.4), (0.1, 0.9)], 28)
    g.cyl(glass(c, 0.22), 0, 0.4, 0, 0.37, 1.56, n=28, caps='')
    g.cyl(Mat('plain', c, 0.2, cls=GLASS, a=0.35, cast=False), 0, 0.42, 0, 0.34, 1.35, n=24, caps='t')
    for y in (0.41, 1.94): g.torus(lamp(ch, 4), 0, y, 0, 0.3, 0.015, 28, 5)
    g.cyl(lamp(ch, 1.2, anim=2), 0, 0.42, 0, 0.03, 1.5, n=8)
    for i in range(7):
        y = 0.6 + i * 0.18; g.torus(ALU, 0, y, 0, 0.16, 0.008, 16, 4); g.cyl(gloss('#b8c8c0', 0.3), 0.1 * math.cos(i * 2), y, 0.1 * math.sin(i * 2), 0.03, 0.1, n=8)
    for i in range(3):
        a = i * TAU / 3 + 0.5; g.rod(ALU, (math.sin(a) * 0.42, 0.3, math.cos(a) * 0.42), (math.sin(a) * 0.42, 2.0, math.cos(a) * 0.42), 0.025)
    g.panel(scr('s_c', 1.4), 0, 0.17, 0.485, 0.2, 0.13)
    g.point((0, 1.2, 0.6), 1.0, ch, c=c, rng=4, shadow=False, key=False)
family('tank', _tank); family('tank2', _tank, '#a85a30', 'hot')


def serpent(g, pts, r0=0.07, r1=0.03, n=40, mat=WHITE, joint=GRAPH, ch='bio', tool=True):
    """A prehensile teleoperator: vertebra-like segments over a dark core."""
    path = spline(pts, 10); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    s = np.linspace(0, L[-1], n + 1); P = np.stack([np.interp(s, L, path[:, k]) for k in range(3)], 1); R = np.linspace(r0, r1, n + 1)
    g.tube(joint, P, R * 0.7, n=8, caps=False)
    for i in range(n):
        a, b = P[i], P[i + 1]; d = b - a; l = np.linalg.norm(d)
        with g.at(m=align(a, b)):
            r = R[i]; g.lathe(mat if i % 6 else ALU, 0, 0, 0, [(r * 0.75, l * 0.08), (r, l * 0.25), (r * 0.97, l * 0.75), (r * 0.75, l * 0.92)], 10, axis='z', angle=60)
            if i % 6 == 3: g.cyl(lamp(ch, 2.5, anim=3), 0, 0, l * 0.9, r * 0.8, l * 0.15, n=8, axis='z', caps='')
    if tool:
        with g.at(m=align(P[-1], P[-1] + (P[-1] - P[-2]))):
            g.lathe(ALU, 0, 0, 0, [(r1, 0), (r1 * 1.5, 0.03), (r1 * 1.4, 0.09), (r1 * 0.8, 0.12)], 12, axis='z')
            g.cyl(lamp(ch, 5), 0, 0, 0.12, r1 * 0.6, 0.005, n=10, axis='z')
            for k in range(3):
                with g.at(rz=k * TAU / 3): g.tube(CHROME, [(r1, 0, 0.1), (r1 * 1.8, 0, 0.17), (r1 * 1.2, 0, 0.25), (r1 * 0.3, 0, 0.29)], 0.006, n=4, r2=0.002)


@mod(ground=False, aor=0.3)
def waldo(g):
    """Hangs from its mount at the origin."""
    g.lathe(GRAPH, 0, -0.2, 0, [(0.08, 0), (0.16, 0.06), (0.2, 0.14), (0.2, 0.2), (0, 0.2)], 20)
    serpent(g, [(0, -0.18, 0), (0.1, -0.6, 0.1), (0.5, -0.9, 0.4), (0.6, -1.2, 0.9), (0.3, -1.45, 1.2), (0.1, -1.7, 1.25)], 0.075, 0.035, 34)
@mod(ground=False, aor=0.3)
def waldo2(g):
    g.lathe(GRAPH, 0, -0.2, 0, [(0.08, 0), (0.16, 0.06), (0.2, 0.14), (0.2, 0.2), (0, 0.2)], 20)
    serpent(g, [(0, -0.18, 0), (-0.2, -0.5, 0.0), (-0.6, -0.6, 0.3), (-0.7, -1.0, 0.7), (-0.4, -1.2, 0.9)], 0.06, 0.03, 26)


# ------------------------------------------------------------------ stowage and consoles
@mod(aor=0.3)
def lockers(g):
    W, H, D = 2.0, 2.0, 0.55
    g.box(GRAPH, -W / 2, -0.7, -D / 2, W / 2, H, D / 2 - 0.03, bev=0.01)
    for i in range(4):
        x = -0.75 + i * 0.5; m = (paint('#b08a3c', w=0.5), BONE, paint('#5a7090', w=0.5), paint('#6f8a68', w=0.5))[i]
        plate(g, m, x, 1.02, D / 2 - 0.03, 0.47, 1.86, 0.03, c=0.03)
        vent(g, x, 1.7, D / 2, 0.3, 0.2, m, 5); g.cc(GRAPH, x + 0.16, 1.05, D / 2 + 0.005, 0.04, 0.18, 0.02)
        g.cc(led('#60e090' if i != 2 else '#f0a040', 2), x + 0.16, 1.2, D / 2 + 0.003, 0.02, 0.02, 0.008, bev=0)
        decal(g, f'n{i + 1:02d}', x - 0.08, 1.4, D / 2, 0.16, '#3a3a3a', 0.8); decal(g, f'l{i}', x - 0.05, 0.5, D / 2, 0.16)
    g.box(ALU, -W / 2, H, -D / 2, W / 2, H + 0.04, D / 2)
    g.put('bag1', -0.4, H + 0.04, 0); g.put('bag4', 0.5, H + 0.04, 0.02, ry=0.2)


def _console(g, a='s_sys', b='s_wave', c='k1', body=BONE2):
    """Standing workstation, 1.9 m wide."""
    W = 1.9
    side = [(0.35, -0.5), (0.35, 0.8), (0.1, 1.0), (-0.42, 1.0), (-0.3, 0.75), (-0.2, 0.6), (-0.2, -0.5)]   # in (-z, y)
    for s in (-1, 1): g.ext(GRAPH, fillet(side, 0.04, 2), 0.06, x=s * (W / 2 - 0.03) - 0.03, axis='x', bev=0.01)
    g.box(body, -W / 2 + 0.06, -0.5, -0.35, W / 2 - 0.06, 0.8, 0.18, bev=0.01)
    for i in range(3): plate(g, body.k(0.9), -0.58 + i * 0.58, 0.42, 0.18, 0.54, 0.6, 0.015, c=0.03)
    vent(g, 0, 0.4, 0.195, 0.4, 0.3, body.k(0.9))
    with g.at(0, 0.93, 0.12, rx=0.32):
        g.cc(GRAPH, 0, 0, 0, W - 0.1, 0.06, 0.62, bev=0.015)
        with g.at(0, 0.033, 0, rx=-PI / 2): g.skin(photo('p_ctrl', k=1.6), -0.4, -0.08, 0, 0.8, 0.36, (0, 0, 1, 0.45)); g.skin(photo('p_ctrl', k=1.6), 0.45, 0, 0, 0.7, 0.5, (0, 0.3, 1, 1))
        g.top(scr('s_d', 1.2), -0.3, 0.032, -0.18, 0.3, 0.18)
    g.rod(ALU, (-W / 2, 0.86, 0.46), (W / 2, 0.86, 0.46), 0.02)
    g.box(GRAPH, -0.1, 0.9, -0.33, 0.1, 1.3, -0.25)
    with g.at(0, 1.45, -0.28, rx=-0.12):
        screen(g, a, -0.42, 0, 0, 0.78, 0.52, 1.6, light=2.0)
        with g.at(0.45, 0, 0.06, ry=-0.25): screen(g, b, 0, 0, 0, 0.7, 0.47, 1.6)
    g.box(lamp('key', 2), -0.8, 0.8, 0.19, 0.8, 0.815, 0.2, bev=0)
family('console', _console); family('console2', _console, 's_warn', 's_tac', 'k2', SLATE); family('console3', _console, 's_nav', 's_orbit', 'k2', SLATE)


@mod(aor=0.3)
def rack(g):
    W, H, D = 1.2, 2.1, 0.8
    g.box(GRAPH, -W / 2, 0, -D / 2, W / 2, H, D / 2 - 0.05, bev=0.015)
    for s in (-1, 1):
        g.skin(photo('p_avion', k=1.5), s * 0.28, 1.05, D / 2 - 0.045, 0.52, 1.95, (0.5 + 0.5 * min(s, 0), 0, 1 + 0.5 * min(s, 0), 1)); leds(g, s * 0.28 - 0.1, 1.6, D / 2 - 0.04, 5, 0.05)
        g.box(ALU, s * W / 2 - 0.03, 0, D / 2 - 0.06, s * W / 2 + 0.03, H, D / 2)
    g.box(ALU, -0.02, 0, D / 2 - 0.06, 0.02, H, D / 2 - 0.01)
    for y in (0.05, 1.07, 2.05): g.box(SLATE, -W / 2, y, D / 2 - 0.06, W / 2, y + 0.05, D / 2)
    loom(g, [(-0.5, 2.0, D / 2), (-0.52, 1.2, D / 2 + 0.04), (-0.45, 0.4, D / 2 + 0.03), (-0.3, 0.1, D / 2)], 4, 0.01, 0.025, seed=5, ties=0.4)
    loom(g, [(0, H, 0), (0.1, H + 0.4, -0.1), (0.3, H + 0.9, -0.3)], 5, 0.015, 0.05, seed=6)


# ------------------------------------------------------------------ crew tents
def blister(g, R=1.45, H=1.85, gores=10, c='#c4a57a', c2='#a0602c', ch='tent', seed=0, n=60, m=14, door=True):
    """An inflated dome with gores swelling between seams."""
    a = np.linspace(0, TAU, n + 1); t = np.linspace(0, 1, m + 1); Aa, Tt = np.meshgrid(a, t)
    el = Tt * PI / 2; sw = np.abs(np.sin(Aa * gores / 2)) ** 0.7
    k = 1 + 0.045 * sw * (1 - Tt * 0.7) - 0.01
    prof_r = np.cos(el) ** 0.8; prof_y = np.sin(el) ** 1.1
    r = R * prof_r * k; y = 0.12 + (H - 0.12) * prof_y
    P = np.stack([np.sin(Aa) * r, y, np.cos(Aa) * r], -1)
    P = P + (fbm(P * 2.5, 2, seed)[..., None] - 0.5) * 0.03
    g.grid(cloth(c, 'ripstop', 0.8, 0.6), P, UV=np.stack([Aa * R, Tt * H * 1.3], -1))
    for i in range(gores):
        j = int(i * n / gores); q = P[:, j] * [1.005, 1.0, 1.005]
        g.tube(cloth(c2, 'webbing', w=0.1), q[:-1], 0.018, n=4, caps=False)
    g.lathe(rubber('#3a3b3a'), 0, -0.5, 0, [(R * 1.0, 0), (R * 1.02, 0.55), (R * 1.03, 0.62), (R * 0.99, 0.68)], n)
    g.torus(cloth(c2, 'ripstop', w=0.3), 0, 0.2, 0, R * 1.0, 0.07, n, 8)
    g.lathe(GRAPH, 0, H - 0.04, 0, [(0.3, 0), (0.28, 0.06), (0.15, 0.1), (0, 0.1)], 16)
    if door:
        # an oval hatch with a rolled flap
        def on(u, v, o=0.0):
            el_ = v; rr = R * math.cos(el_) ** 0.8 * 1.04 + o; return (math.sin(u) * rr, 0.12 + (H - 0.12) * math.sin(el_) ** 1.1, math.cos(u) * rr)
        ring = [on(0.36 * math.cos(q), 0.62 + 0.42 * math.sin(q), 0.01) for q in np.linspace(0, TAU, 28, endpoint=False)]
        g.tube(GRAPH, ring, 0.035, n=6, loop=True)
        cen = A(on(0, 0.62, 0.0)); V = np.array([cen] + [on(0.35 * math.cos(q), 0.62 + 0.41 * math.sin(q), 0.0) for q in np.linspace(0, TAU, 28, endpoint=False)])
        I = np.array([(0, 1 + i, 1 + (i + 1) % 28) for i in range(28)]); mm = Mesh(V, vnormals(V, I), V[:, :2], I)
        if mm.N[1, 2] < 0: mm = mm.flip()
        g.add(glow('#ffd8b0', 0.35, ch, 0, layer='ripstop'), mm)
        g.tube(cloth(c2, 'ripstop', w=0.3), [on(u, 1.08 + 0.03 * math.cos(u * 4), 0.06) for u in np.linspace(-0.4, 0.4, 8)], 0.06, n=8)
        g.point(on(0, 0.6, 0.35), 0.8, ch, rng=4, rad=0.3, shadow=False, key=False)
    # guy straps and a vent hose
    for i in range(5):
        q = (i + 0.5) / 5 * TAU + 0.6; d = A((math.sin(q), 0, math.cos(q)))
        g.strap(WEB, [d * R * 0.86 + (0, 1.0, 0), d * (R + 0.12) + (0, 0.1, 0)], 0.04, up=d)
        g.cc(ALU, *(d * (R + 0.12) + (0, 0.08, 0)), 0.08, 0.06, 0.08)
    hose(g, rubber('#6a6c6a'), [(R * 0.7, 0.5, -R * 0.7), (R * 0.95, 0.4, -R * 0.95), (R * 1.0, 0.1, -R * 1.3)], 0.07)
family('tent', blister, aor=0.4); family('tent2', lambda g: blister(g, c='#8fa0a8', c2='#3f6a80', seed=4, gores=12), aor=0.4)
family('tent3', lambda g: blister(g, c='#4a4446', c2='#2a2628', ch='red', seed=8), aor=0.4)
family('tentfar', lambda g: blister(g, 1.3, 1.6, 8, '#a8a294', '#77736a', 'tent', 2, 32, 8), aor=0.4, lit='volume')


# ------------------------------------------------------------------ stairway into the air
@mod(aor=0.4)
def stairs(g):
    """A steep narrow flight that climbs five metres and stops in empty air. Rises toward -z."""
    n, rise, run_, w = 20, 0.25, 0.2, 0.7
    L = n * run_; Hh = n * rise
    for s in (-1, 1):
        x = s * w / 2
        g.ext(ALU, [(-0.2, -0.4), (0.3, -0.4), (L + 0.5, Hh - 0.2), (L + 0.5, Hh), (L, Hh), (-0.2, 0.05)], 0.04, x=x - 0.02 + s * 0.02, axis='x', bev=0.008)
        # rail
        g.tube(YELLOW.k(0.9), fillet([(x + s * 0.03, 0.0, 0.1), (x + s * 0.03, 0.95, 0.1), (x + s * 0.03, Hh + 0.9, -L + 0.1), (x + s * 0.03, Hh + 0.9, -L - 0.45), (x + s * 0.03, Hh, -L - 0.45)], 0.12, 4, False), 0.018, n=8)
        for f in (0.33, 0.66):
            g.rod(ALU, (x + s * 0.03, Hh * f, -L * f + 0.1), (x + s * 0.03, Hh * f + 0.93, -L * f + 0.1), 0.014)
        g.rod(ALU, (x + s * 0.03, 0.5, 0.1), (x + s * 0.03, Hh + 0.45, -L + 0.1), 0.008, n=4)
    tr = Mat('tread', '#8a8c8c', 0.45, 1.0, 0.3)
    for i in range(n):
        y, z = (i + 1) * rise, -i * run_
        g.box(tr, -w / 2, y - 0.03, z - run_ - 0.03, w / 2, y, z + 0.02, bev=0.006)
        g.box(GRAPH, -w / 2, y - 0.07, z, w / 2, y - 0.03, z + 0.02, bev=0)
        if i % 4 == 1: g.box(lamp('guide', 2.5), -0.1, y - 0.06, z + 0.02, 0.1, y - 0.045, z + 0.025, bev=0)
    g.box(tr, -w / 2, Hh - 0.04, -L - 0.5, w / 2, Hh, -L, bev=0.008)
    g.box(Mat('hazard', '#c79a2c', 0.5), -w / 2, Hh - 0.1, -L - 0.52, w / 2, Hh, -L - 0.5, bev=0)
    # a strut back to the deck
    for s in (-1, 1): g.rod(GRAPH, (s * 0.3, Hh * 0.55 - 0.2, -L * 0.55), (s * 0.45, -0.6, -L * 0.75), 0.035)
