"""Carriages. Origin at base centre, facing +Z. Wheels are separate parts named <id>_wheel."""
from parts import *

GOLD = '#d8a840'


def scroll(k, pts, r=0.04, n=6):
    k.tube(spline(pts, 5), lambda t: r * (1 - 0.5 * t), n)


def curl(cx, cy, R, turns=1.5, a0=0, sgn=1, n=14):
    return [(cx + sgn * R * (1 - i / n * 0.8) * math.cos(a0 + turns * TAU * i / n), cy + R * (1 - i / n * 0.8) * math.sin(a0 + turns * TAU * i / n)) for i in range(n + 1)]


def fancy_wheel(k, name, r, c=GOLD, fam='gold', spokes=8):
    with k.obj(name, solo=True, noao=True):
        with k.at(rz=PI / 2):
            k.m(fam, c); k.torus(0, 0, 0, r, r * 0.05, 32, 6); k.torus(0, 0, 0, r * 0.9, r * 0.02, 32, 4)
            k.lathe([(0, -0.12), (r * 0.12, -0.1), (r * 0.16, 0), (r * 0.12, 0.1), (0, 0.14)], n=12, hard=90)
            for i in range(spokes):
                a = i * TAU / spokes
                pts = [(math.cos(a + 0.35 * math.sin(t * PI)) * r * (0.12 + 0.8 * t), 0, math.sin(a + 0.35 * math.sin(t * PI)) * r * (0.12 + 0.8 * t)) for t in np.linspace(0, 1, 7)]
                k.tube(pts, r * 0.025, 5, cap=False)


ONION = spline([(0.75, 0.0), (1.2, 0.1), (1.45, 0.28), (1.42, 0.45), (1.1, 0.64), (0.6, 0.8), (0.22, 0.92), (0.03, 1.0)], 6)


def onion_r(t):
    return float(np.interp(t, ONION[:, 1], ONION[:, 0]))


def onion(k):
    """The onion carriage: a pale bulb on a gilded scrollwork chassis."""
    with k.obj('onion', solo=True, aodist=0.8):
        H, y0 = 2.9, 0.75
        def pt(a, t, grow=1.0):
            r = onion_r(t) * grow * (1 + 0.02 * math.cos(a * 12)); return (r * math.cos(a) * 0.95 + 0.15 * t ** 5, y0 + H * t, -r * math.sin(a) * 1.08)
        # Openings are petal shapes; the shell is built in panels between them so edges stay smooth.
        holes = [(0.0, 0.42, 0.12, 0.6), (PI, 0.42, 0.12, 0.6), (PI / 2, 0.36, 0.28, 0.62)]  # centre angle, half width, t0, t1
        half = lambda h, t: h[1] * max(0, 1 - ((t - h[2]) / (h[3] - h[2])) ** 2) ** 0.7 * min(1, (t - h[2]) / 0.06 + 0.3) if h[2] <= t <= h[3] else 0
        ts = np.unique(np.round(np.concatenate([np.linspace(0, 1, 21), np.linspace(0.1, 0.64, 19), [0.115, 0.12, 0.275, 0.28]]), 3))
        order = sorted(holes)
        for i, h in enumerate(order):
            h2 = order[(i + 1) % len(order)]; a2 = h2[0] + (TAU if i == len(order) - 1 else 0); cols = int((a2 - h[0]) / TAU * 56) + 2
            G = np.zeros((len(ts), cols, 3)); Gi = np.zeros_like(G); C = np.ones_like(G); UV = np.zeros((len(ts), cols, 2))
            for r_, t in enumerate(ts):
                lo, hi = h[0] + half(h, t), a2 - half(h2, t)
                for c_ in range(cols):
                    a = lo + (hi - lo) * c_ / (cols - 1); G[r_, c_] = pt(a, t); Gi[r_, c_] = pt(a, t, 0.965); UV[r_, c_] = (a * 1.4, t * 3)
                    rib = math.cos(a * 12) * 0.5 + 0.5; C[r_, c_] = (0.88 + 0.12 * rib) * np.array([1, 0.96 - 0.08 * (1 - t), 0.92 - 0.2 * (1 - t) ** 2])
            k.m('icing', '#f4ece6'); k.grid(G, UV, C=C); k.m('cloth', '#5e6e34'); k.grid(Gi, UV, flip=True)
        k.m('icing', '#e8dcd8')
        for h in holes:
            edge = [pt(h[0] + half(h, t), t) for t in np.linspace(h[2], h[3], 14)] + [pt(h[0] - half(h, t), t) for t in np.linspace(h[3], h[2], 14)][1:]
            k.tube(edge, 0.035, 6)
        # peeled petals curling outward above each door
        k.m('icing', '#efe4e4')
        for h in holes:
            F_ = np.zeros((10, 9, 3))
            for i in range(10):
                for j in range(9):
                    t, u = i / 9, j / 8 - 0.5; w = h[1] * 2.1 * (1 - t) ** 0.8
                    base = V(pt(h[0] + u * w, h[3] + 0.04 - t * 0.1)); out = nrm(V(base[0], 0, base[2]))
                    F_[i, j] = base + out * (0.9 * t ** 1.3) + V(0, -0.55 * t ** 1.8 + 0.1 * math.sin(t * PI) - 0.12 * (u * 2) ** 2, 0)
            k.grid(F_); k.grid(F_, flip=True)
        # seats and floor
        k.m('cloth', '#5a6a2a'); k.cushion(0, 0.85, -0.4, 1.9, 0.25, 0.7); k.cushion(0, 1.0, -0.8, 1.7, 0.7, 0.22)
        k.m('wood', '#6a5a30'); k.cyl(0, 0.78, 0, 1.0, 0.08, n=20)
        # chassis
        k.m('gold', '#b8a040')
        k.torus(0, 0.85, 0, 1.05, 0.07, 32, 6)
        for s in (-1, 1):
            x = s * 0.9
            scroll(k, [(x, 0.75, -2.0), (x, 0.6, -1.0), (x, 0.62, 0.5), (x, 0.8, 1.6), (x, 1.3, 2.1)], 0.06)
            for zc, R in ((-1.9, 0.35), (1.9, 0.3), (0, 0.25)):
                k.tube([(x * 1.15, 0.75 + py, zc + px) for px, py in curl(0, 0.1, R, 1.3)], 0.035, 5)
            for i in range(5):
                a = (i - 2) * 0.5; k.tube(spline([(s * 1.0 * math.cos(a), 0.8, 1.0 * math.sin(a)), (s * 1.45 * math.cos(a), 1.1, 1.5 * math.sin(a)), (s * 1.5 * math.cos(a), 1.5, 1.55 * math.sin(a))], 4), lambda t: 0.07 * (1 - t) + 0.01, 5)
            k.rod((s * 0.5, 0.8, 1.6), (s * 0.25, 1.1, 4.6), 0.035)
        k.rod((-1.3, 0.75, -1.3), (1.3, 0.75, -1.3), 0.05); k.rod((-1.2, 0.55, 1.4), (1.2, 0.55, 1.4), 0.05)
        # driver's box and rear perch
        k.m('cloth', '#5a7a2a'); k.cushion(0, 1.35, 1.9, 1.0, 0.18, 0.5); k.cushion(0, 1.45, 1.68, 1.0, 0.5, 0.12)
        k.m('gold', '#b8a040'); k.box(0, 0.95, 2.35, 0.9, 0.05, 0.4)
        for s in (-1, 1): scroll(k, [(s * 0.45, 0.8, 1.5), (s * 0.5, 1.3, 1.8), (s * 0.5, 1.6, 2.1), (s * 0.45, 1.0, 2.4)], 0.035)
        k.m('wood', '#7a6a3a'); k.box(0, 1.42, -1.95, 1.3, 0.08, 0.8)
        k.m('gold', '#b8a040')
        for s in (-1, 1): scroll(k, [(s * 0.6, 0.7, -1.4), (s * 0.6, 1.0, -2.1), (s * 0.6, 1.42, -2.3)], 0.04)
        k.rod((-0.9, 1.15, 4.4), (0.9, 1.15, 4.4), 0.03)
    fancy_wheel(k, 'onion_wheel', 0.75, '#b8a040')
    k.extras['onion'] = {'wheels': [[1.3, 0.75, -1.3, 1], [-1.3, 0.75, -1.3, 1], [1.2, 0.55, 1.4, 0.733], [-1.2, 0.55, 1.4, 0.733]]}


def coach_body(k, L=3.0, W=2.0, H=1.9, y0=0.9, c='#e8a0c0', trimc=GOLD, wins=2, roofc=None, inside='#8a3a5a', crown=True, wh=0.75, wy=1.3, gap=0.22):
    """Rounded cabin with window openings along both sides."""
    hl, hw = L / 2, W / 2
    side = [(-hl + 0.5, 0), (hl - 0.5, 0)] + [(hl - 0.5 + 0.5 * math.sin(t * PI / 2), 0.7 * (1 - math.cos(t * PI / 2))) for t in np.linspace(0.2, 1, 5)] + [(hl + 0.08, H - 0.15), (hl - 0.05, H), (-hl + 0.05, H), (-hl - 0.08, H - 0.15)] + [(-hl + 0.5 - 0.5 * math.sin(t * PI / 2), 0.7 * (1 - math.cos(t * PI / 2))) for t in np.linspace(1, 0.2, 5)]
    ww = (L - 0.5) / wins; holes = [rrect(ww - gap, wh, 0.12, 3, -hl + 0.25 + ww * (i + 0.5), wy) for i in range(wins)]
    for s in (1, -1):
        with k.at(s * hw, y0, 0, s * PI / 2):
            k.m('gloss', c); k.prism(side, -0.06, 0, holes, b=0.02)
            k.m('gold', trimc)
            for h in holes: k.frame(h, 0.05, -0.02, 0.03, b=0)
            k.frame(offset2(side, -0.12), 0.04, 0, 0.025, b=0)
            ey = (wy - wh / 2) * 0.54; k.shape([(px, ey + py) for px, py in circle(0.16, 12)], 0.02)
            for sg in (-1, 1): k.tube([(sg * (0.2 + px), ey + py, 0.03) for px, py in curl(0.25, 0, 0.18, 1.2, PI)], 0.02, 4)
    for s in (1, -1):
        k.m('gloss', c)
        G = np.array([[(x, y0 + y, s * (z)) for x in np.linspace(-hw, hw, 9) * (1 if s > 0 else -1)] for z, y in side[1:9]])
        G[:, :, 2] += s * 0.15 * np.sin(np.linspace(0, PI, 9))[None]
        k.grid(G); k.m('cloth', inside); k.grid(G - (0, 0, s * 0.04), flip=True)
        with k.at(0, y0, s * (hl + 0.24), 0 if s > 0 else PI):
            o = rrect(W * 0.55, 0.6, 0.15, 3, 0, 1.35); k.m('window', '#303848'); k.shape(o, 0.0); k.m('gold', trimc); k.frame(o, 0.05, -0.08, 0.03, b=0)
            k.frame(rrect(W * 0.5, 0.3, 0.1, 3, 0, 0.78), 0.03, -0.1, 0.0, b=0)
    k.m('gloss', roofc or c); k.cushion(0, y0 + H - 0.1, 0, W + 0.25, 0.45, L + 0.4, 0.35, 20)
    k.m('gold', trimc); k.sweep(moulding(0.08, 0.06, 'band'), [(-hw - 0.08, y0 + H - 0.05, -hl - 0.1), (hw + 0.08, y0 + H - 0.05, -hl - 0.1), (hw + 0.08, y0 + H - 0.05, hl + 0.1), (-hw - 0.08, y0 + H - 0.05, hl + 0.1)], closed=True)
    for sx in (-1, 1):
        for sz in (-1, 1): k.lathe([(0.06, 0), (0.08, 0.08), (0.02, 0.2), (0, 0.3)], sx * hw, y0 + H + 0.05, sz * hl, 8)
    if crown: k.lathe([(0.3, 0), (0.35, 0.15), (0.15, 0.25), (0.1, 0.4), (0, 0.55)], 0, y0 + H + 0.28, 0, 10)
    k.m('cloth', inside); k.box(0, y0, 0, W - 0.1, 0.1, L - 1.0, b=0)
    for s in (-1, 1): k.cushion(0, y0 + 0.1, s * (hl - 0.75), W - 0.2, 0.4, 0.6); k.cushion(0, y0 + 0.4, s * (hl - 0.4), W - 0.2, 0.9, 0.2)
    k.box(0, y0 + H - 0.1, 0, W - 0.1, 0.05, L - 0.1, b=0)


def chassis(k, L, W, y0, c=GOLD, fam='gold', seat='#8a3a5a', box=True, zr=None, zf=None, rr=0.7, rf=0.5):
    zr = -L * 0.38 if zr is None else zr; zf = L * 0.5 + 0.3 if zf is None else zf
    k.m(fam, c)
    for s in (-1, 1):
        scroll(k, [(s * 0.6, rr, zr - 0.5), (s * 0.6, y0 - 0.2, zr), (s * 0.6, y0 - 0.15, 0), (s * 0.6, y0 - 0.1, zf - 0.4), (s * 0.6, rf + 0.1, zf)], 0.06)
    k.rod((-W / 2 - 0.2, rr, zr), (W / 2 + 0.2, rr, zr), 0.05); k.rod((-W / 2 - 0.1, rf, zf), (W / 2 + 0.1, rf, zf), 0.05)
    if box:
        k.m(fam, c); k.box(0, y0 + 0.2, L / 2 + 0.55, 1.3, 0.35, 0.6, b=0.05)
        for s in (-1, 1): k.tube([(s * 0.68, y0 + 0.6 + py, L / 2 + 0.55 + px) for px, py in curl(0, 0, 0.3, 1.2)], 0.035, 5)
        k.box(0, y0 - 0.1, L / 2 + 1.0, 1.2, 0.06, 0.5)
        k.m('cloth', seat); k.cushion(0, y0 + 0.55, L / 2 + 0.55, 1.2, 0.15, 0.55)
    return [[W / 2 + 0.15, rr, zr, 1], [-W / 2 - 0.15, rr, zr, 1], [W / 2 + 0.05, rf, zf, rf / rr], [-W / 2 - 0.05, rf, zf, rf / rr]]


def fairy(k):
    with k.obj('fairy', solo=True, aodist=0.8):
        with k.at(0, 0, -0.3):
            coach_body(k, 3.6, 2.2, 2.2, 0.8, '#e6a8c4', GOLD, 3, '#d890b4', wh=1.25, wy=1.35, gap=0.12)
            w = chassis(k, 3.6, 2.2, 0.8, seat='#c06090')
            # exhaust pipes and a star
            k.m('metal', '#c8c8d0')
            for s in (-1, 1): k.rod((s * 0.5, 0.7, -1.2), (s * 0.6, 0.75, -2.5), 0.08, 0.14, 10, cap=False)
            k.m('gold', '#f0c850')
            star = [((0.35 if i % 2 == 0 else 0.15) * math.sin(i * PI / 5), (0.35 if i % 2 == 0 else 0.15) * math.cos(i * PI / 5)) for i in range(10)]
            with k.at(0, 3.95, 0): k.prism(star, -0.05, 0.05, b=0.02)
            for s in (-1, 1): lantern(k, s * 0.9, 2.0, 1.95, 0.8, '#ffe0a0')
    fancy_wheel(k, 'fairy_wheel', 0.7)
    k.extras['fairy'] = {'wheels': [[x, y, z - 0.3, s] for x, y, z, s in w]}


def coach(k):
    with k.obj('coach', solo=True, aodist=0.8):
        coach_body(k, 2.6, 1.8, 1.9, 0.85, '#f0ece4', '#c8a040', 2, '#d8d0c4', '#5a2a30')
        w = chassis(k, 2.6, 1.8, 0.85, '#3a3430', 'metal', '#5a2a30')
        k.m('wood', '#4a3a2a')
        for s in (-1, 1): k.rod((s * 0.5, 0.8, 1.6), (s * 0.4, 1.0, 3.6), 0.03)
    fancy_wheel(k, 'coach_wheel', 0.7, '#e8e0d0', 'paint', 10)
    k.extras['coach'] = {'wheels': w}


def limo(k):
    with k.obj('limo', solo=True, aodist=0.8):
        coach_body(k, 10, 2.0, 1.9, 0.8, '#f4f0e6', '#c8a040', 7, '#e8e0d0', '#6a2a3a', crown=False)
        w = chassis(k, 10, 2.0, 0.8, '#8a8070', 'metal', '#6a2a3a', zr=-3.8)
    k.extras['limo'] = {'wheels': w, 'wheel': 'coach_wheel'}
