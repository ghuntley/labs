"""Shared architecture: bulkhead frames, hatches, panelled walls and compartment shells."""
import math, random
import numpy as np
from model import *
from parts import *

DECK = photo('p_deck', r=0.45, m=0.15, k=1.1)
HULL = photo('p_panel', r=0.55, k=0.85)
LINER = photo('p_pad', r=0.8, k=0.9)
WORKS = photo('p_works', r=0.5, k=1.3)
HEAVY = photo('p_heavy', r=0.5, k=1.4)
ARMOR = photo('p_hull', r=0.5, k=1.4)
DOOR = [(-1.25, 0), (1.25, 0), (1.25, 2.05), (0.8, 2.55), (-0.8, 2.55), (-1.25, 2.05)]


def doorway(w=1.25, h=2.55, c=0.5, y0=0.0): return [(-w, y0), (w, y0), (w, h - c), (w - c, h), (-w + c, h), (-w, h - c)]


def arch_outline(o, i, y0=-0.2):
    """An inverted U between an outer and an inner doorway."""
    O = fillet(doorway(*o, y0), [0, 0, 0.1, 0.1, 0.1, 0.1], 3); I = fillet(doorway(*i, y0), [0, 0, 0.08, 0.08, 0.08, 0.08], 3)
    return np.vstack([O[1:], O[:1], I[:1], I[1:][::-1]])


@mod(prop=False, aor=0.3)
def gate(g):
    """Pressure frame between compartments, open in the middle."""
    g.ext(SLATE, arch_outline((1.75, 3.05, 0.75), (1.25, 2.55, 0.5)), 0.4, z=-0.2, bev=0.03)
    g.ext(GRAPH, arch_outline((1.42, 2.72, 0.58), (1.25, 2.55, 0.5)), 0.52, z=-0.26, bev=0.02)
    g.ext(ALU, arch_outline((1.29, 2.59, 0.52), (1.25, 2.55, 0.5)), 0.56, z=-0.28, bev=0.01)
    g.box(Mat('tread', '#77797a', 0.45, 1, 0.2), -1.25, -0.05, -0.3, 1.25, 0.012, 0.3, bev=0.005)
    for s in (-1, 1):
        g.box(lamp('key', 4), s * 1.25 - 0.012, 0.5, -0.03, s * 1.25 + 0.012, 1.9, 0.03, bev=0)
        for f in (-1, 1):
            with g.at(ry=0 if f > 0 else PI):
                g.box(Mat('hazard', '#c79a2c', 0.5), s * 1.5 - 0.06, 0.2, 0.2, s * 1.5 + 0.06, 1.2, 0.205, bev=0)
                bolts(g, [(s * 1.6, y) for y in (1.4, 1.7, 2.0)] + [(s * 1.58, 0.1)], 0.2, 0.02)
    g.box(lamp('key', 5), -0.6, 2.535, -0.04, 0.6, 2.555, 0.04, bev=0)
    for f in (1, -1):
        with g.at(ry=0 if f > 0 else PI):
            g.cc(GRAPH, 0, 2.88, 0.21, 0.9, 0.16, 0.04); g.cc(led('#60e090', 2.5), -0.3, 2.88, 0.232, 0.12, 0.04, 0.01, bev=0); g.cc(lamp('emerg', 5), 0.3, 2.88, 0.232, 0.12, 0.04, 0.01, bev=0)


def hatch(g, r=1.0, y=1.2, ch='key', heavy=False, body=GREY):
    """A round sealed hatch on the wall plane, facing +z."""
    with g.at(0, y, 0):
        k = 1.0 if not heavy else 1.5
        g.lathe(SLATE, 0, 0, 0, [(r * 1.28, 0), (r * 1.28, 0.1 * k), (r * 1.2, 0.2 * k), (r * 1.06, 0.22 * k), (r * 1.02, 0.12 * k), (r, 0.1 * k)], 48, axis='z')
        g.lathe(body, 0, 0, 0.1 * k, [(r, 0), (r * 0.97, 0.06), (r * 0.8, 0.1), (r * 0.75, 0.08), (r * 0.3, 0.1), (r * 0.25, 0.14), (0, 0.15)], 48, axis='z')
        g.torus(lamp(ch, 1.8), 0, 0, 0.215 * k, r * 1.12, 0.012, 64, 4, axis='z')
        n = 12 if heavy else 8
        for i in range(n):
            with g.at(rz=i / n * TAU):
                g.box(body.k(0.85), r * 0.3, -0.04 * k, 0.1 * k + 0.07, r * 0.78, 0.04 * k, 0.1 * k + 0.14, bev=0.012)
                g.box(STEEL, r * 0.86, -0.05, 0.1 * k + 0.03, r * 1.04, 0.05, 0.1 * k + 0.12, bev=0.01)
                g.cyl(STEEL, r * 1.24, 0, 0.14 * k, 0.025, 0.06, n=6, axis='z')
        g.torus(YELLOW if not heavy else RED, 0, 0, 0.1 * k + 0.24, r * 0.22, 0.022, 24, 6, axis='z')
        for i in range(3):
            with g.at(rz=i / 3 * TAU): g.rod(STEEL, (0, 0, 0.1 * k + 0.24), (r * 0.22, 0, 0.1 * k + 0.24), 0.014)
        g.cyl(GRAPH, 0, 0, 0.1 * k + 0.12, 0.07, 0.14, n=12, axis='z')
        for s in (-1, 1): g.cc(GRAPH, -r * 1.25, s * r * 0.5, 0.15 * k, 0.25, 0.3, 0.3 * k, bev=0.03); g.cyl(STEEL, -r * 1.3, s * r * 0.5 - 0.2, 0.25 * k, 0.05, 0.4, n=10)


def panels(g, x0, x1, y0, y1, z=0.0, seed=0, mats=(BONE, BONE2, PALE), size=1.0, depth=0.04, busy=0.3, back=GRAPH):
    """A run of wall lining in the plane z, facing +z."""
    R = random.Random(seed); W, H = x1 - x0, y1 - y0
    if back is not None: g.quad(back, (x0, y0, z - 0.01), (W, 0, 0), (0, H, 0))
    nx = max(1, round(W / size)); ny = max(1, round(H / (size * 1.3))); w, h = W / nx, H / ny
    for i in range(nx):
        for j in range(ny):
            x, y = x0 + (i + 0.5) * w, y0 + (j + 0.5) * h; m = R.choice(mats); t = R.random()
            if t < busy * 0.4: g.panel(WORKS, x, y, z + 0.005, w - 0.02, h - 0.02, uv=None); frame(g, SLATE, x, y, z, w - 0.01, h - 0.01, 0.04, depth)
            else:
                plate(g, m, x, y, z, w - 0.015, h - 0.015, depth, c=0.03 if R.random() < 0.5 else 0)
                if t < busy: vent(g, x, y, z + depth, w * 0.6, min(0.4, h * 0.4), m.k(0.92))
                elif t < busy + 0.15: plate(g, m.k(0.93), x, y, z + depth, w * 0.6, h * 0.5, 0.012, c=0.04); latch(g, x, y - h * 0.18, z + depth + 0.012)
                elif t < busy + 0.3: decal(g, R.choice(['l0', 'l1', 'l2', 'l3', 'p_press', 'p_cool', 'p_o2']), x + w * 0.15, y + h * 0.25, z + depth, 0.18)
                if R.random() < 0.5: corners(g, x, y, z + depth, w, h)


def room(g, x0, x1, z0, z1, h, floor=DECK, wall=HULL, ceil=None, doors='ns', ch=0.6, lm=1.0, skip=''):
    """Shell of a compartment with chamfered shoulders. Doorways on the axis at either end."""
    ceil = ceil or wall
    g.floor(floor, x0, z0, x1, z1, 0, lm=lm * 1.3)
    g.ceil(ceil, x0 + ch, z0, x1 - ch, z1, h, lm=lm * 0.7)
    if 'w' not in skip: g.wallq(wall, x0, z1, x0, z0, 0, h - ch, lm=lm)
    if 'e' not in skip: g.wallq(wall, x1, z0, x1, z1, 0, h - ch, lm=lm)
    if ch:
        g.quad(ceil, (x0, h - ch, z1), (0, 0, z0 - z1), (ch, ch, 0), lm=lm * 0.7); g.quad(ceil, (x1, h - ch, z0), (0, 0, z1 - z0), (-ch, ch, 0), lm=lm * 0.7)
    out = [(x0, 0), (x1, 0), (x1, h - ch), (x1 - ch, h), (x0 + ch, h), (x0, h - ch)]
    for side, z, ry in (('n', z0, 0), ('s', z1, PI)):
        if side in skip: continue
        o = [(x, y) for x, y in out] if ry == 0 else [(-x, y) for x, y in out]
        with g.at(0, 0, z, ry):
            if side in doors: endwall(g, wall, o, lm)
            else: g.face(wall, o, lm=lm)


def endwall(g, mat, outline, lm=1.0, w=1.3, h=2.6):
    """A wall with a doorway cut up from its floor edge."""
    o = ccw(outline)
    # notch the bottom edge
    pts = []; k = len(o)
    for i in range(k):
        a, b = o[i], o[(i + 1) % k]; pts.append(tuple(a))
        if abs(a[1]) < 0.05 and abs(b[1]) < 0.05 and a[0] < -w and b[0] > w: pts += [(-w, a[1]), (-w, h - 0.5), (-w + 0.5, h), (w - 0.5, h), (w, h - 0.5), (w, b[1])]
    g.face(mat, pts, lm=lm)


def ribs(g, x0, x1, zs, h, ch=0.6, mat=SLATE, w=0.16, d=0.14):
    for z in zs:
        path = [(x0, 0, z), (x0, h - ch, z), (x0 + ch, h, z), (x1 - ch, h, z), (x1, h - ch, z), (x1, 0, z)]
        for a, b in zip(path[:-1], path[1:]):
            a, b = A(a), A(b); t = norm(b - a); n = A((t[1], -t[0], 0))   # inward for a clockwise walk
            c = (a + b) / 2 + n * d / 2; L = np.linalg.norm(b - a) + d * 0.5
            with g.at(*c, rz=math.atan2(t[1], t[0])): g.cc(mat, 0, 0, 0, L, d, w, bev=0.015)


def relief(g, x, y, z, w, h, seed=0, kind='works', d=0.18):
    """Modelled parts standing in front of a photographed panel, so that it holds up close."""
    R = random.Random(seed); x0, x1, y0, y1 = x - w / 2, x + w / 2, y - h / 2, y + h / 2
    frame(g, SLATE, x, y, z, w, h, 0.05, d * 0.6)
    if kind in ('works', 'heavy'):
        for i in range(max(1, int(h / 0.9))):
            yy = y0 + h * (i + R.uniform(0.3, 0.7)) / max(1, int(h / 0.9)); r = R.uniform(0.03, 0.07) * (1.4 if kind == 'heavy' else 1)
            run(g, R.choice([ALU, COPPER, GREY, Mat('wrap', '#a8a294', 0.8)]), [(x0 + 0.05, yy, z + d * 0.6), (x1 - 0.05, yy, z + d * 0.6)], r, 0.9)
            if R.random() < 0.6: valve(g, (R.uniform(x0 + 0.3, x1 - 0.3), yy, z + d * 0.6 + r * 0.8), r=0.08)
        for i in range(max(1, int(w * h / 1.5))):
            bw, bh = R.uniform(0.2, 0.45), R.uniform(0.2, 0.5); bx, by = R.uniform(x0 + 0.3, x1 - 0.3), R.uniform(y0 + 0.35, y1 - 0.35)
            g.cc(R.choice([GREY, SLATE, OLIVE, BONE2]), bx, by, z + d / 2, bw, bh, d, bev=0.015); leds(g, bx - bw / 3, by + bh / 4, z + d + 0.003, 3)
            g.rod(CABLES[i % 4], (bx, by - bh / 2, z + d / 2), (bx + 0.05, y0 + 0.05, z + 0.05), 0.012, caps=False)
        loom(g, [(x0 + 0.2, y1 - 0.05, z + 0.08), (x0 + 0.3, y, z + d), (x0 + 0.15, y0 + 0.05, z + 0.08)], 4, 0.012, 0.03, seed=seed, ties=0.6)
    elif kind == 'rack':
        n = max(1, round(w / 0.6))
        for i in range(1, n): g.box(ALU, x0 + i * w / n - 0.02, y0, z, x0 + i * w / n + 0.02, y1, z + 0.06, bev=0.005)
        for i in range(n):
            cx = x0 + (i + 0.5) * w / n
            for j in range(3):
                yy = y0 + h * R.uniform(0.15, 0.85); g.cc(R.choice([GRAPH, SLATE, GUN]), cx, yy, z + 0.04, w / n - 0.1, R.uniform(0.08, 0.2), 0.08, bev=0.008); leds(g, cx - 0.15, yy, z + 0.083, 4, 0.04)
            loom(g, [(cx - w / n * 0.4, y1 - 0.1, z + 0.1), (cx - w / n * 0.35, y, z + 0.12), (cx, y0 + 0.1, z + 0.1)], 3, 0.01, 0.02, seed=seed + i)
    elif kind == 'shelf':
        n = max(2, round(h / 0.55))
        for j in range(1, n): g.box(STEEL, x0, y0 + j * h / n, z, x1, y0 + j * h / n + 0.03, z + d, bev=0.005)
        for j in range(n):
            for i in range(max(1, int(w / 0.7))):
                if R.random() < 0.7:
                    g.soft(fabric(R.choice(['#d8d0c0', '#b0b4a4', '#a0a8b4', '#d0a880']), 1.3, 0.1, s_=0.5), x0 + (i + 0.5) * w / max(1, int(w / 0.7)) + R.uniform(-0.1, 0.1), y0 + j * h / n + 0.18, z + d * 0.5, 0.4, 0.3, d * 1.1, 0.35, 10, 6)
    elif kind == 'panel':
        for i in range(max(1, int(w * h / 2))):
            bw, bh = R.uniform(0.4, 0.7), R.uniform(0.4, 0.8); bx, by = R.uniform(x0 + 0.45, x1 - 0.45), R.uniform(y0 + 0.5, y1 - 0.5)
            plate(g, R.choice([BONE2, GREY, PALE]), bx, by, z, bw, bh, 0.04, c=0.05); corners(g, bx, by, z + 0.04, bw, bh)
            if R.random() < 0.5: handle(g, bx, by, z + 0.04, 0.3, R.random() < 0.5, ALU)
            else: vent(g, bx, by, z + 0.04, bw * 0.7, bh * 0.5, BONE2, 5)


def blast(g, r=1.25, y=1.75, ch='hot'):
    """The reactor's blast door: a deep collar, a dished plug, radial locking bolts on rams and a geared hub."""
    body, edge = worn('#6e6a62', 0.55, 0.8), Mat('cast', '#5a5854', 0.5, 0.8, 0.3)
    with g.at(0, y, 0):
        # stepped collar
        g.lathe(edge, 0, 0, 0, [(r * 1.42, 0), (r * 1.42, 0.25), (r * 1.36, 0.32), (r * 1.3, 0.32), (r * 1.28, 0.5), (r * 1.2, 0.58), (r * 1.08, 0.58), (r * 1.04, 0.5), (r * 1.02, 0.15)], 64, axis='z')
        g.lathe(Mat('hazard', '#b08a30', 0.55), 0, 0, 0.581, [(r * 1.19, 0), (r * 1.1, 0)], 64, axis='z')
        for i in range(32):
            a = i / 32 * TAU; g.cyl(STEEL, math.cos(a) * r * 1.33, math.sin(a) * r * 1.33, 0.32, 0.03, 0.05, n=6, axis='z')
        # heat showing in the seam
        g.torus(lamp(ch, 2.2, anim=2), 0, 0, 0.2, r * 1.01, 0.02, 64, 5, axis='z')
        # dished plug
        g.lathe(body, 0, 0, 0.18, [(r, 0), (r, 0.08), (r * 0.94, 0.14), (r * 0.8, 0.16), (r * 0.78, 0.12), (r * 0.6, 0.2), (r * 0.4, 0.28), (r * 0.3, 0.3), (0, 0.3)], 64, axis='z')
        for k in (0.5, 0.7): g.torus(edge, 0, 0, 0.18 + (0.25 if k == 0.5 else 0.17), r * k, 0.025, 48, 6, axis='z')
        for i in range(8):
            with g.at(rz=i / 8 * TAU + TAU / 16):
                g.beam(body.k(0.75), (r * 0.3, 0, 0.55), (r * 0.92, 0, 0.38), 0.08, 0.14, 0.015, up=(0, 0, 1))
                # locking bolt and its ram
                g.rod(CHROME, (r * 0.62, 0.16, 0.5), (r * 1.12, 0.16, 0.5), 0.035); g.rod(worn('#8a5a2c'), (r * 0.55, 0.16, 0.5), (r * 0.8, 0.16, 0.5), 0.06, n=12)
                g.cc(edge, r * 1.1, 0.16, 0.52, 0.16, 0.18, 0.2, bev=0.02)
                hose(g, BLACK, [(r * 0.58, 0.16, 0.55), (r * 0.45, 0.25, 0.6), (r * 0.25, 0.1, 0.55)], 0.015, 4)
        # geared hub and wheel
        g.cyl(edge, 0, 0, 0.45, r * 0.3, 0.16, n=32, axis='z', bev=0.02)
        for i in range(24):
            with g.at(rz=i / 24 * TAU): g.cc(STEEL, r * 0.31, 0, 0.55, 0.05, 0.04, 0.08, bev=0)
        g.cyl(STEEL, 0, 0, 0.6, 0.09, 0.25, n=16, axis='z')
        g.torus(worn('#8c2e24'), 0, 0, 0.82, r * 0.26, 0.03, 32, 8, axis='z')
        for i in range(5):
            with g.at(rz=i / 5 * TAU): g.rod(STEEL, (0, 0, 0.78), (r * 0.26, 0, 0.82), 0.02)
        g.cyl(lamp(ch, 2.5, anim=2), 0, 0, 0.85, 0.05, 0.01, n=12, axis='z')
        # hinge arms
        for s in (-1, 1):
            g.beam(edge, (-r * 1.55, s * r * 0.55, 0.45), (-r * 0.75, s * r * 0.45, 0.62), 0.22, 0.2, 0.03, up=(0, 0, 1))
            g.cyl(STEEL, -r * 1.55, s * r * 0.55 - 0.25, 0.45, 0.11, 0.5, n=16); g.cc(edge, -r * 1.55, s * r * 0.55, 0.2, 0.4, 0.6, 0.4, bev=0.03)
        # coolant loop around the collar
        g.tube(COPPER, [(math.cos(a) * r * 1.5, math.sin(a) * r * 1.5, 0.12) for a in np.linspace(-0.9, 1.9, 24)], 0.05, n=8)
