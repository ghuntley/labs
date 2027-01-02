"""The Big Bend: two glass towers joined overhead in one elongated inverted U.
Legs at x = +-36 and about 340 m tall; the game scales it up."""
from lib import *

SPAN, TOP, W, D = 36.0, 300.0, 10.0, 10.0


def centre():
    """Centreline with eased shoulders, sampled per floor."""
    pts = []
    rise = TOP - 30
    half = [V((-SPAN, rise * i / 66, 0)) for i in range(66)]
    # eased shoulders into a short level crown, resampled evenly
    raw = [V(q) for q in spline([(-SPAN, rise - 8, 0), (-SPAN, rise, 0), (-SPAN + 1.5, rise + 18, 0), (-SPAN + 8, rise + 38, 0), (-SPAN + 19, rise + 52, 0), (-8, rise + 59, 0), (0, rise + 60, 0)], 200)][33:]
    acc = [0.0]
    for a, b in zip(raw, raw[1:]):
        acc.append(acc[-1] + (b - a).length)
    K = int(acc[-1] / 4)
    k = 0
    for i in range(K + 1):
        while k < len(acc) - 2 and acc[k + 1] < acc[-1] * i / K:
            k += 1
        half.append(raw[k])
    pts = half + [V((-q.x, q.y, 0)) for q in reversed(half[:-1])]
    return pts


def build():
    R = root('bigbend')
    rng = random.Random(7)
    steel = mat('bend_steel', '#c4c8cc', 0.35, 0.9)
    dark = mat('bend_spandrel', '#3a4048', 0.4, 0.7)
    stone = mat('bend_stone', '#b8b0a2', 0.7)
    glass = [mat(f'bend_glass{i}', c, 0.08 + 0.03 * i, 0.85) for i, c in enumerate(('#6a7c90', '#70829a', '#64768a', '#78889c'))]
    lit = [mat('bend_lit_warm', '#ffcf90', 0.3, emit=2.5), mat('bend_lit_soft', '#ffe2b8', 0.3, emit=1.4), mat('bend_lit_cool', '#c8dcff', 0.3, emit=1.6)]
    crown = mat('bend_crown', '#ffe8c0', 0.3, emit=4)

    C = centre()
    n = len(C)
    F = []
    for i in range(n):
        t = (C[min(n - 1, i + 1)] - C[max(0, i - 1)]).normalized()
        o = V((-t.y, t.x, 0))  # outward
        k = min(i, n - 1 - i)
        taper = 1.15 - 0.25 * smooth(0, 75, k)
        F.append((C[i], o, W * taper, D * taper))

    # rounded-square section, sampled so each sample is one bay
    sec = []
    per = 8
    for side in range(4):
        for j in range(per):
            sec.append(sup(tau * (side * per + j) / (4 * per), 5))
    m = len(sec)

    def pt(i, j, k=1.0):
        c, o, w, d = F[i]
        a, b = sec[j % m]
        return c + o * (a * w * k) + V((0, 0, b * d * k))

    g = Part('glazing')
    s = Part('frame').use(steel)
    # runs of lit offices
    for i in range(n - 1):
        k = min(i, n - 2 - i)
        mech = k in (20, 21, 42, 43)
        top = abs(i - n / 2) < 6
        floor_on = rng.random()
        on = False
        for j in range(m):
            if rng.random() < 0.18:
                on = rng.random() < (0.4 if floor_on > 0.6 else 0.08)
            q = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]
            if mech:
                g.use(dark)
            elif top and sec[j][0] > -0.2:
                g.use(crown if rng.random() < 0.7 else lit[0])
            elif on:
                g.use(rng.choice(lit))
            else:
                g.use(rng.choice(glass))
            g.add(q, [[0, 1, 2, 3]], False)
        # floor band
        s.use(dark if mech else steel)
        c0, c1 = F[i][0], F[i + 1][0]
        t = (c1 - c0).normalized() * (1.6 if mech else 0.45)
        for j in range(m):
            a, b, a2, b2 = pt(i, j, 1.025), pt(i, j + 1, 1.025), pt(i, j, 0.99), pt(i, j + 1, 0.99)
            s.add([a, b, b + t, a + t, a2 + t, b2 + t, a2, b2], [[0, 1, 2, 3], [3, 2, 5, 4], [6, 7, 1, 0]], False)
    # vertical fins
    s.use(steel)
    for j in range(0, m, 2):
        big = j % per == per // 2
        rows = []
        for i in range(n):
            a, b = pt(i, j, 1.0), pt(i, j, 1.07 if big else 1.035)
            side = (pt(i, j + 1) - pt(i, j - 1)).normalized() * (0.7 if big else 0.22)
            rows.append([a - side, b - side, b + side, a + side])
        s.grid(rows, close_u=True, smooth=False)
    # a light seam tracing the inner curve
    e = Part('seam').use(crown)
    inner = min(range(m), key=lambda j: sec[j][0])
    for dj in (-3, 3):
        e.tube([pt(i, inner + dj, 1.05) for i in range(2, n - 2)], 0.35, 4)

    # podiums
    b = Part('podium').use(stone)
    for sd in (-1, 1):
        x = sd * SPAN
        b.use(stone).box((x, 1.0, 0), (34, 2, 32), 0.3, 1)
        b.box((x, 13, 0), (32, 2.4, 30), 0.4, 1)
        for i in range(9):
            for zz in (-14, 14):
                b.box((x - 15 + i * 3.75, 7, zz), (1.1, 11, 1.1))
        for i in range(1, 8):
            for xx in (-15, 15):
                b.box((x + xx, 7, -14 + i * 3.5), (1.1, 11, 1.1))
        b.use(lit[1]).box((x, 7, 0), (27, 10, 26))
    g.build(30, parent=R)
    s.build(30, parent=R)
    e.build(60, parent=R)
    b.build(30, parent=R)
    socket('crown', (0, TOP + 30, 0), R)
    socket('baseL', (-SPAN, 0, 0), R)
    socket('baseR', (SPAN, 0, 0), R)
    return R
