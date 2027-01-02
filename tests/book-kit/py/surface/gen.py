"""Authored surfaces. Each generator returns c (linear), n, r, m, ao, h and optionally e, o."""
import numpy as np
from .hard import Sheet, Mat, box, circ, hexd, split, scan_grain, lin
from .texlib import *

G, USES = {}, {}


def gen(name, uses=('acg:Metal032',)):
    def deco(f):
        G[name] = f
        USES[name] = list(uses)
        return f
    return deco


def load_all():
    from . import soft  # noqa: registers more generators


def make(name, n):
    load_all()
    return G[name](n)


DARK = Mat('#1c1d1f', 0.7, 0.0, 0.0)
STEEL = Mat('#a9abad', 0.36, 1.0)
GUN = Mat('#6c6f73', 0.42, 1.0)
RUBBER = Mat('#262626', 0.8, 0.0, 0.0)


def frame(S, x0, y0, x1, y1, top, mat, w):
    """Structural beam with a channel down its middle."""
    cx, cy, hw, hh = S.plate(x0, y0, x1, y1, top, mat, gap=0.002, bev=0.006, var=0.02)
    if hw > hh:
        S.inset(cx, cy, hw + 0.01, hh * 0.3, 0.004, 0.003)
    else:
        S.inset(cx, cy, hw * 0.3, hh + 0.01, 0.004, 0.003)
    return cx, cy, hw, hh


@gen('scifi_wall')
def scifi_wall(n, seed=11, wear=0.35, grime=0.35):
    """Interior bulkhead, 2.4 m: two bays between structural ribs, a service channel and a kick plate."""
    Z, D = 2.4, 0.035
    S = Sheet(n, Z, D, DARK, seed)
    rng = S.rng
    A, B, C = Mat('#9a9d9c', 0.44), Mat('#83888a', 0.48), Mat('#4f5458', 0.5, 0, 0.55)
    ACC, MARK, LAB = Mat('#b06a2c', 0.5), Mat('#c9a23a', 0.55, 0, 0.6), Mat('#d8d8d0', 0.6, 0, 0.3)
    top = 0.026
    # y runs down the image: 0 is the top of the wall section
    for x in (0.0, 1.2):
        frame(S, x - 0.05, -0.2, x + 0.05, Z + 0.2, D, C, 0.1)
    for x in (0.0, 1.2):
        for y in np.arange(0.15, Z, 0.3):
            S.bolt(x - 0.032, y, 0.006, STEEL); S.bolt(x + 0.032, y, 0.006, STEEL)

    def bay(x0, x1, style):
        # upper service strip
        cx, cy, hw, hh = S.plate(x0, 0.0, x1, 0.42, top, B)
        S.bolts(cx, cy, hw, hh, 0.025, 0.006, STEEL, 'slot')
        if style == 0:
            S.inset(cx, cy, hw - 0.07, hh - 0.06, 0.012, 0.006, ch=0.03, mat=C)
            S.louvres(cx - 0.18, cy, 0.24, hh - 0.085, 0.028, 0.012, GUN, DARK)
            S.add(cx + 0.27, cy, 0.14, hh - 0.09, lambda x, y: box(x, y, 0.14, hh - 0.09, 0.01), 0.008, 0.005, A, mode='rel')
            S.text(cx + 0.27, cy - 0.03, 'VENT', 0.036, C, 0.7)
            for i in range(3):
                S.paint(cx + 0.2 + i * 0.05, cy + 0.05, 0.018, 0.006, lambda x, y: box(x, y, 0.018, 0.006), ACC if i == 0 else C)
        else:
            S.groove(cx, cy, hw - 0.06, hh - 0.06, ch=0.04)
            S.ribs(cx, cy, hw - 0.12, hh - 0.1, 0.04, 0.005, None, True)
        # main field
        if style == 0:
            cx, cy, hw, hh = S.plate(x0, 0.42, x1, 1.62, top, A, ch=0.0)
            S.inset(cx, cy - 0.05, hw - 0.09, hh - 0.16, 0.007, 0.014, ch=0.09)
            S.add(cx, cy - 0.12, hw - 0.2, hh - 0.36, lambda x, y: box(x, y, hw - 0.2, hh - 0.36, 0.01, 0.06), 0.006, 0.008, A, 0.03, mode='rel')
            S.groove(cx, cy - 0.12, hw - 0.24, hh - 0.40, 0.0018, 0.002, ch=0.045)
            S.bolts(cx, cy, hw, hh, 0.035, 0.008, STEEL, 'hex', every=0.36)
            S.slots(cx, cy + hh - 0.36, 4, 0.026, 0.16, 0.006, 0.008, DARK)
            # latch
            S.inset(cx + hw - 0.15, cy + 0.1, 0.028, 0.08, 0.012, 0.004, r=0.012, mat=DARK)
            S.add(cx + hw - 0.15, cy + 0.1, 0.01, 0.06, lambda x, y: box(x, y, 0.009, 0.06, 0.008), top - 0.002, 0.004, ACC)
            S.paint(cx - 0.22, cy - 0.3, 0.06, 0.008, lambda x, y: box(x, y, 0.06, 0.008), ACC)
            S.text(cx - 0.22, cy - 0.26, 'ACCESS', 0.024, C, 0.7)
            for i in range(4):
                S.paint(cx - 0.25 + 0.01 * (i % 2), cy + 0.02 + i * 0.018, 0.06 - 0.01 * i, 0.004, lambda x, y, w=0.06 - 0.01 * i: box(x, y, w, 0.004), C, 0.7)
        else:
            cx, cy, hw, hh = S.plate(x0, 0.42, x0 + 0.62, 1.62, top, A)
            S.groove(cx, cy, hw - 0.05, hh - 0.05, ch=0.05)
            S.inset(cx, cy - 0.22, hw - 0.1, 0.24, 0.016, 0.008, ch=0.03, mat=C)
            S.perf(cx, cy - 0.22, hw - 0.12, 0.22, 0.022, 0.008, DARK)
            S.add(cx, cy + 0.27, hw - 0.1, 0.17, lambda x, y: box(x, y, hw - 0.1, 0.17, 0.012), 0.006, 0.006, B, mode='rel')
            S.bolts(cx, cy + 0.27, hw - 0.1, 0.17, 0.022, 0.006, STEEL, 'slot')
            S.hazard(cx, cy + 0.37, hw - 0.16, 0.012, 0.04, MARK, 0.75)
            S.text(cx, cy + 0.22, 'POWER', 0.03, LAB, 0.7)
            S.bolts(cx, cy, hw, hh, 0.025, 0.007, STEEL)
            # conduit chase
            px0, px1 = x0 + 0.62, x1
            S.plate(px0, 0.42, px1, 1.62, 0.012, C, bev=0.008)
            for y in np.arange(0.5, 1.6, 0.12):
                S.add((px0 + px1) / 2, y, (px1 - px0) / 2 - 0.01, 0.012, lambda x, y, w=(px1 - px0) / 2 - 0.01: box(x, y, w, 0.012), 0.002, 0.004, GUN, mode='rel')
            S.pipe(px0 + 0.09, 0.425, px0 + 0.09, 1.615, 0.02, 0.012, STEEL, GUN, 0.4)
            S.pipe(px0 + 0.16, 0.425, px0 + 0.16, 1.615, 0.014, 0.016, Mat('#b07a58', 0.35, 1.0), GUN, 0.4)
            for i, col in enumerate(('#2a2a2a', '#3a3d42', '#7a3a22', '#2a2a2a')):
                S.pipe(px0 + 0.23 + i * 0.026, 0.425, px0 + 0.23 + i * 0.026, 1.615, 0.011, 0.014 + 0.003 * (i % 2), Mat(col, 0.6, 0, 0), None)
            S.pipe(px0 + 0.40, 0.425, px0 + 0.40, 1.615, 0.022, 0.011, B, GUN, 0.6)
            for y in (0.72, 1.32):
                S.add((px0 + px1) / 2, y, (px1 - px0) / 2, 0.03, lambda x, y, w=(px1 - px0) / 2: box(x, y, w, 0.03, 0.004), D - 0.003, 0.012, C)
                S.bolt(px0 + 0.03, y, 0.007, STEEL); S.bolt(px1 - 0.03, y, 0.007, STEEL)
        # waist rail
        cx, cy, hw, hh = S.plate(x0, 1.62, x1, 1.74, D - 0.003, GUN, bev=0.008, var=0.02)
        S.inset(cx, cy, hw - 0.04, 0.012, 0.006, 0.004, mat=DARK)
        # lower panels
        k = 2 if style == 0 else 3
        for i in range(k):
            a, b = x0 + (x1 - x0) * i / k, x0 + (x1 - x0) * (i + 1) / k
            cx, cy, hw, hh = S.plate(a, 1.74, b, 2.22, top - 0.003, B if (i + style) % 2 else A)
            S.bolts(cx, cy, hw, hh, 0.025, 0.006, STEEL, 'slot')
            if (i + style) % 2 == 0:
                S.louvres(cx, cy, hw - 0.07, hh - 0.08, 0.03, 0.014, GUN, DARK, ch=0.02)
            else:
                S.inset(cx, cy, hw - 0.06, hh - 0.06, 0.005, 0.01, ch=0.04)
                S.inset(cx, cy - hh + 0.1, 0.06, 0.015, 0.01, 0.004, r=0.012, mat=DARK)
        # kick plate
        cx, cy, hw, hh = S.plate(x0, 2.22, x1, 2.4, top + 0.004, C, bev=0.008)
        S.ribs(cx, cy, hw - 0.03, hh - 0.03, 0.05, 0.003, GUN, True)

    bay(0.05, 1.15, 0)
    bay(1.25, 2.35, 1)
    # hands and trolleys scuff the waist, boots and mop water soil the foot
    _, v = grid(n)
    y = v * Z
    S.wear = (0.35 + 0.9 * np.exp(-((y - 1.5) / 0.35) ** 2) + 0.9 * sstep(1.9, 2.3, y)).astype(np.float32)
    S.soil = (0.5 * sstep(1.8, 2.4, y)).astype(np.float32)
    return S.finish(wear=wear, grime=grime, streak=0.2)


@gen('hull')
def hull(n, seed=5, base='#8d9092', wear=0.3, grime=0.4):
    """Exterior hull plating, 4 m, in staggered courses with hatches, vents and doubler plates."""
    Z, D = 4.0, 0.04
    S = Sheet(n, Z, D, DARK, seed)
    rng = S.rng
    b = lin(base)
    tones = [Mat(b * k, 0.48 + 0.05 * i) for i, k in enumerate((1.0, 0.9, 1.08, 0.78))]
    tones.append(Mat(b * np.array([1.05, 0.98, 0.9], np.float32), 0.5))
    ACC, MARK = Mat('#8e3b2a', 0.5), Mat('#c8c8c0', 0.55, 0, 0.5)
    y = 0.0
    rows = [1.0, 0.6, 1.4, 1.0]
    for ri, rh in enumerate(rows):
        off = rng.uniform(0, 1)
        x = off
        while x < off + Z - 1e-6:
            w = float(rng.choice([0.8, 1.0, 1.2, 1.6, 2.0]))
            if off + Z - (x + w) < 0.8:
                w = off + Z - x
            for (x0, y0, x1, y1) in split(rng, x, y, x + w, y + rh, 0.4, 1.3, 0.1, bias=0.8):
                mat = tones[rng.choice(5, p=[0.4, 0.22, 0.18, 0.1, 0.1])]
                top = 0.026 + rng.choice([0, 0, 0.003, 0.006])
                cx, cy, hw, hh = S.plate(x0, y0, x1, y1, top, mat, gap=0.005, bev=0.007, r=0.006, ch=0.03 if rng.random() < 0.3 else 0)
                S.bolts(cx, cy, hw, hh, 0.03, 0.007, GUN, 'rivet', every=0.16)
                t = rng.random()
                iw, ih = hw - 0.09, hh - 0.09
                if min(iw, ih) < 0.08:
                    continue
                if t < 0.22:      # hatch
                    a, c = min(iw, 0.35) * rng.uniform(0.7, 1), min(ih, 0.3) * rng.uniform(0.7, 1)
                    S.groove(cx, cy, a, c, 0.004, 0.008, ch=0.05)
                    S.add(cx, cy, a - 0.03, c - 0.03, lambda u, v: box(u, v, a - 0.03, c - 0.03, 0.005, 0.04), 0.004, 0.008, mat, 0.05, mode='rel')
                    S.inset(cx + a * 0.6, cy, 0.015, 0.05, 0.01, 0.004, r=0.01, mat=DARK)
                    S.paint(cx - a * 0.5, cy - c * 0.6, 0.05, 0.012, lambda u, v: box(u, v, 0.05, 0.012), ACC)
                elif t < 0.36:    # vent
                    a, c = min(iw, 0.4), min(ih, 0.22)
                    S.inset(cx, cy, a + 0.02, c + 0.02, 0.006, 0.006, ch=0.03, mat=tones[3])
                    S.louvres(cx, cy, a, c, 0.04, 0.018, GUN, DARK, vertical=rng.random() < 0.3)
                elif t < 0.56:    # doubler plates
                    for _ in range(rng.integers(1, 4)):
                        a, c = iw * rng.uniform(0.25, 0.6), ih * rng.uniform(0.25, 0.6)
                        ox, oy = cx + rng.uniform(-1, 1) * (iw - a), cy + rng.uniform(-1, 1) * (ih - c)
                        S.add(ox, oy, a, c, lambda u, v: box(u, v, a, c, 0.004, min(a, c) * 0.3), rng.uniform(0.003, 0.007), 0.006,
                              tones[rng.integers(0, 5)], mode='rel')
                        if min(a, c) > 0.06:
                            S.bolts(ox, oy, a, c, 0.025, 0.006, GUN, 'rivet')
                elif t < 0.68:    # pressed recess
                    S.inset(cx, cy, iw, ih, 0.008, 0.02, ch=min(iw, ih) * 0.4)
                    S.ribs(cx, cy, iw * 0.7, ih * 0.6, 0.08, 0.005, None, iw > ih)
                elif t < 0.78:    # port cluster
                    k = int(min(4, iw * 2 / 0.16))
                    for i in range(max(k, 1)):
                        ox = cx + (i - (k - 1) / 2) * 0.16
                        S.add(ox, cy, 0.06, 0.06, lambda u, v: circ(u, v, 0.06), 0.006, 0.008, GUN, mode='rel')
                        S.cut(ox, cy, 0.04, 0.04, lambda u, v: circ(u, v, 0.04), 0.02, 0.006, DARK)
                elif t < 0.86:
                    S.paint(cx, cy, hw, min(0.06, ih), lambda u, v: box(u, v, hw, min(0.06, ih)), ACC, 0.9)
                    S.text(cx, cy - min(ih, 0.2) * 0.7 if ih > 0.15 else cy, f'{rng.integers(10, 99)}', 0.09, MARK, 0.8)
                else:
                    S.groove(cx, cy, iw, ih, 0.003, 0.004, ch=0.06)
            x += w
        y += rh
    return S.finish(wear=wear, grime=grime, streak=0.2, micro=0.8, grain=scan_grain(n, Z, tile=2.0))


load_all()
