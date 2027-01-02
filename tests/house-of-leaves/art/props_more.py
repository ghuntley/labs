# Later additions: birds in flight, a steel arch bridge, a lone wall, a garden seat.
import math
from bkit import prop, M, T, X
from props_home import WAL, OAK, PINE, DARKW, WHITE, CREAM, BLACK, BRASS, IRON, legs


def raptor(p, body, covert, flight, head, tail, beak, span=1.0, chord=0.42, fingers=6):
    """A soaring bird, nose toward +z, wings along x."""
    p.ground = False; p.aodist = 0.25
    B, C, F, H, Tl, K = (M(c, rough=0.75) for c in (body, covert, flight, head, tail, beak))
    # body
    p.tube(B, [(0, 0, -0.3), (0, -0.005, -0.2), (0, -0.01, -0.05), (0, 0, 0.1), (0, 0.015, 0.2), (0, 0.03, 0.25)], [0.03, 0.06, 0.1, 0.105, 0.085, 0.065], seg=12)
    p.tube(H, [(0, 0.022, 0.2), (0, 0.035, 0.27), (0, 0.045, 0.33), (0, 0.045, 0.38), (0, 0.04, 0.405)], [0.088, 0.07, 0.062, 0.05, 0.03], seg=12)
    p.tube(K, [(0, 0.045, 0.39), (0, 0.045, 0.44), (0, 0.035, 0.475), (0, 0.01, 0.485)], [0.03, 0.024, 0.014, 0.004], seg=8)
    for s in (-1, 1):
        p.ball(BLACK, s * 0.047, 0.06, 0.365, 0.011, sub=1)
        p.ball(K, s * 0.05, -0.1, -0.12, 0.025, sc=(1, 0.8, 1.6), sub=1)
    # tail fan
    for i in range(9):
        a = (i - 4) * 0.11
        p.push(0, 0.005 + (4 - abs(i - 4)) * 0.002, -0.24, ry=180 + math.degrees(a))
        p.prism(Tl, [(-0.02, 0), (0.02, 0), (0.04, 0.24), (0.02, 0.3), (-0.02, 0.3), (-0.04, 0.24)], 0.008, rx=90); p.pop()

    def wing(s, u0, u1, c0, c1, mat, lift=0.0, nu=8):
        def at(u, v):
            x = 0.06 + u * span; lead = 0.13 + 0.07 * math.sin(min(1, u / 0.8) * 2.6) - 0.12 * max(0, u - 0.75) * 4
            ch = chord * (0.85 + 0.25 * math.sin(min(1, u / 0.7) * 2.2)) * (1 - 0.45 * max(0, u - 0.6) / 0.4)
            c = c0 + (c1 - c0) * v; y = 0.04 + 0.1 * u * u + 0.03 * u + 0.045 * math.sin(math.pi * min(1, c * 1.3)) * (1 - u * 0.6) + lift
            return (s * x, y, lead - c * ch)
        p.sheet(mat, lambda a, b: at(u0 + (u1 - u0) * a, b if s > 0 else 1 - b), nu, 3, thick=0.018)
        return at
    for s in (-1, 1):
        end = 0.78 if fingers else 1.0
        at = wing(s, 0, end, 0, 0.55, C); wing(s, 0, end, 0.5, 0.85, F, -0.006)
        n = 14
        for i in range(n):  # trailing feathers
            x, y, z = at((i + 0.5) / n * end, 0.8)
            p.push(x, y, z, ry=180 - s * (4 + i * 1.5))
            w = span * end / n * 0.62
            p.prism(F, [(-w, -0.03), (w, -0.03), (w * 0.9, 0.07), (0, 0.11), (-w * 0.9, 0.07)], 0.008, rx=90); p.pop()
        for i in range(fingers):  # splayed primaries
            x, y, z = at(end - 0.04, 0.12 + i * 0.13)
            L = span * (0.3 - abs(i - 2) * 0.025)
            p.push(x, y, z, ry=s * (90 + 8 + i * 9), rx=-6 + i)
            p.prism(F, [(-0.035, 0), (0.035, 0), (0.03, L * 0.7), (0.012, L), (-0.012, L * 0.97), (-0.03, L * 0.7)], 0.008, rx=90); p.pop()


@prop('eagle', hang=1)
def _(p): raptor(p, '#3a2a1e', '#4a3626', '#2a201a', '#d8d4c8', '#d8d4c8', '#d8a020')
@prop('bird', hang=1)
def _(p): raptor(p, '#c8c8c4', '#8a9098', '#5a6068', '#d0d0cc', '#c8c8c4', '#c8a040', span=0.62, chord=0.2, fingers=0)


@prop('archbridge', hang=1)
def _(p):
    """A green steel cantilever arch, deck at y=0 running along x."""
    p.ground = False; p.aodist = 0
    G = M('#3e5a4a', rough=0.55, metal=0.4); Cn = T('concrete', '#7a7872')
    L, n = 70, 28
    p.box(Cn, 0, 0, 0, 2 * L + 30, 0.8, 9, bev=0)
    low = lambda x: -3 - 19 * (abs(x) / L) ** 1.8
    for z in (-4, 4):
        p.box(G, 0, -1.2, z, 2 * L, 1.2, 0.6, bev=0)
        xs = [-L + 2 * L * i / n for i in range(n + 1)]
        for a, b in zip(xs, xs[1:]):
            p.beam(G, (a, low(a), z), (b, low(b), z), 0.9, 0.7, bev=0)
            p.beam(G, (a, low(a), z) if a < 0 else (a, -1, z), (b, -1, z) if a < 0 else (b, low(b), z), 0.4, 0.4, bev=0)
        for x in xs: p.beam(G, (x, low(x), z), (x, -1, z), 0.4, 0.4, bev=0)
        p.box(G, 0, 2.0, z * 1.1, 2 * L + 30, 0.15, 0.15, bev=0)
        for x in range(-L - 10, L + 11, 5): p.box(G, x, 0.8, z * 1.1, 0.15, 1.2, 0.15, bev=0)
    for i in range(0, n + 1, 2):
        x = -L + 2 * L * i / n; p.beam(G, (x, low(x), -4), (x, low(x), 4), 0.5, 0.5, bev=0)
    for s in (-1, 1):
        p.box(Cn, s * (L + 1), -34, 0, 5, 34, 11, bev=0.2)
        p.ball(T('rock', '#5a5650', scale=6), s * (L + 22), -26, 0, 24, sc=(1.2, 1.15, 1.4), sub=3, rough=0.18, freq=1.5)


@prop('lonewall')
def _(p):
    """A length of plastered wall with a door in it, standing by itself."""
    S = T('stucco', '#b8a888'); p.aodist = 0.8
    p.box(S, 0, 0, 0, 5, 3.4, 0.4, bev=0.03); p.box(T('rock', '#8a8478'), 0, 0, 0, 5.1, 0.5, 0.46, bev=0.02); p.box(CREAM, 0, 3.4, 0, 5.3, 0.16, 0.6, bev=0.03)
    p.box(T('wood', '#2e4a3e'), -1.1, 0, 0.21, 1.1, 2.3, 0.06, bev=0.01)
    for y in (0.25, 1.25):
        for x in (-1.35, -0.85): p.box(T('wood', '#27402f'), x, y, 0.25, 0.36, 0.8, 0.03, bev=0.01)
    p.ball(BRASS, -0.68, 1.1, 0.29, 0.04, sub=1)
    for x in (-1.72, -0.48): p.box(CREAM, x, 0, 0.22, 0.14, 2.44, 0.1)
    p.box(CREAM, -1.1, 2.3, 0.23, 1.5, 0.18, 0.14)
    p.box(M('#1c2428', rough=0.1, metal=0.3), 1.4, 1.1, 0.205, 0.8, 1.2, 0.02, bev=0)
    for x in (0.78, 2.02): p.box(T('wood', '#2e4a3e'), x, 1.1, 0.23, 0.4, 1.2, 0.04)
    p.box(CREAM, 1.4, 1.1, 0.22, 0.04, 1.2, 0.03, bev=0); p.box(CREAM, 1.4, 1.7, 0.22, 0.8, 0.04, 0.03, bev=0)
    p.box(CREAM, 1.4, 1.02, 0.25, 1.0, 0.08, 0.14); p.box(CREAM, 1.4, 2.3, 0.23, 1.0, 0.1, 0.1)


@prop('gardenbench')
def _(p):
    for i in range(5): p.box(OAK, 0, 0.42, -0.2 + i * 0.1, 1.7, 0.035, 0.085, bev=0.008)
    for i in range(4): p.box(OAK, 0, 0.55 + i * 0.11, -0.25 - i * 0.02, 1.7, 0.085, 0.03, bev=0.008)
    for s in (-1, 1):
        x = s * 0.8
        p.beam(IRON, (x, 0, 0.22), (x, 0.66, 0.2), 0.04); p.beam(IRON, (x, 0, -0.26), (x, 0.42, -0.2), 0.04); p.beam(IRON, (x, 0.42, -0.22), (x, 0.98, -0.34), 0.04)
        p.beam(IRON, (x, 0.4, -0.24), (x, 0.4, 0.24), 0.04); p.beam(IRON, (x, 0.66, -0.28), (x, 0.66, 0.26), 0.04)


@prop('displayboard')
def _(p):
    """A freestanding board to pin things on."""
    p.box(T('wood', '#6a5040'), 0, 0, 0, 2.5, 1.3, 0.05, bev=0.01)
    for s in (-1, 1): p.box(DARKW, s * 1.0, -1.2, -0.05, 0.07, 2.4, 0.06); p.box(DARKW, s * 1.0, -1.2, -0.05, 0.08, 0.06, 0.7)


# ------------------------------------------------------------------ kitchen and cinema
from props_home import CHROME, STEEL, GLASS, DYEV

CAB = M('#c8c0a8', rough=0.5); TOP = T('marble', '#8a8478', rough=0.3)


def carcass(p, w):
    p.box(CAB, 0, 0.1, 0, w, 0.78, 0.6); p.box(BLACK, 0, 0, -0.03, w, 0.1, 0.52, bev=0); p.box(TOP, 0, 0.88, 0.01, w, 0.04, 0.64, bev=0.006)
    p.box(T('tile', '#b8b0a0', scale=0.8), 0, 0.92, -0.3, w, 0.3, 0.02, bev=0)


@prop('cupboard')
def _(p):
    """A short run of worktop with cupboards below."""
    carcass(p, 1.2)
    for x in (-0.3, 0.3):
        p.box(CAB, x, 0.14, 0.305, 0.56, 0.54, 0.02); p.box(CAB, x, 0.71, 0.305, 0.56, 0.14, 0.02)
        p.box(CHROME, x, 0.77, 0.325, 0.12, 0.015, 0.02, bev=0); p.box(CHROME, x - math.copysign(0.2, x), 0.52, 0.325, 0.015, 0.12, 0.02, bev=0)


@prop('range')
def _(p):
    """A cooker with its hood and a pot on the hob."""
    E = M('#d6d0c0', rough=0.35)
    p.box(E, 0, 0.04, 0, 0.78, 0.86, 0.62, bev=0.02); p.box(BLACK, 0, 0, -0.02, 0.74, 0.05, 0.56, bev=0); p.box(E, 0, 0.9, 0.01, 0.8, 0.03, 0.64, bev=0.008)
    p.box(E, 0, 0.93, -0.27, 0.8, 0.2, 0.08, bev=0.015)
    for i in range(4): p.cyl(BLACK, -0.27 + i * 0.18, 1.03, -0.23, 0.025, 0.03, seg=8, rx=90)
    for sx in (-0.19, 0.19):
        for sz in (-0.1, 0.17): p.cyl(IRON, sx, 0.93, sz, 0.09, 0.012, seg=12)
    p.box(E, 0, 0.14, 0.32, 0.7, 0.62, 0.03, bev=0.015); p.box(GLASS, 0, 0.28, 0.337, 0.46, 0.3, 0.01, bev=0); p.box(CHROME, 0, 0.68, 0.37, 0.56, 0.025, 0.025)
    p.box(T('tile', '#b8b0a0', scale=0.8), 0, 1.1, -0.3, 0.8, 0.6, 0.02, bev=0)
    p.box(STEEL, 0, 1.7, -0.06, 0.8, 0.1, 0.5, bev=0.01); p.box(STEEL, 0, 1.8, -0.16, 0.4, 0.45, 0.3, bev=0.01)
    p.lathe(M('#7a2a22', rough=0.3), [(0.1, 0), (0.12, 0.02), (0.12, 0.14), (0.125, 0.15), (0.1, 0.17), (0.02, 0.19)], -0.19, 0.94, 0.17, seg=14)


@prop('fruitbowl')
def _(p):
    p.lathe(M('#e0dccf', rough=0.25), [(0.06, 0), (0.12, 0.03), (0.17, 0.09), (0.16, 0.09), (0.1, 0.04), (0, 0.03)], seg=16)
    for i, c in enumerate(('#a8281c', '#d8801c', '#8aa030', '#b83020', '#d8a020')):
        a = i * 1.57; r = 0.07 if i < 4 else 0
        p.ball(M(c, rough=0.35), math.cos(a) * r, 0.09 if i < 4 else 0.15, math.sin(a) * r, 0.045, sub=2)


@prop('seats')
def _(p):
    """A row of cinema seats."""
    for i in range(5):
        x = (i - 2) * 0.58
        p.soft(DYEV, x, 0.38, 0.02, 0.5, 0.12, 0.46, r=0.04, puff=0.01, cuts=1); p.soft(DYEV, x, 0.42, -0.26, 0.5, 0.62, 0.12, r=0.05, puff=0.01, cuts=1, rx=-10)
        p.box(BLACK, x, 0.3, 0, 0.4, 0.08, 0.36, bev=0)
    for i in range(6):
        x = (i - 2.5) * 0.58; p.box(IRON, x, 0, -0.05, 0.05, 0.62, 0.4, bev=0); p.box(DARKW, x, 0.62, 0, 0.07, 0.04, 0.46, bev=0.01)
