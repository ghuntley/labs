"""Inside the onion carriage, larger than life."""
from more import *

AO = dict(rays=12, dist=1.5, strength=0.6)
CZ, RX_, RZ_, H = 0.4, 2.7, 3.0, 4.6


def pt(a, t, g=1.0):
    r = (0.75 + 0.25 * math.sin(min(1, t / 0.35) * PI / 2)) * (1 - max(0, (t - 0.35) / 0.65) ** 1.8) * g
    r *= 1 + 0.012 * math.cos(a * 16)
    return (r * RX_ * math.cos(a), -0.3 + H * t, CZ - r * RZ_ * math.sin(a))


def build(k):
    holes = [(0.0, 0.38, 0.3, 0.68), (PI / 2, 0.75, 0.26, 0.76), (PI, 0.38, 0.3, 0.68)]
    half = lambda h, t: h[1] * max(0, 1 - ((t - h[2]) / (h[3] - h[2])) ** 2.2) ** 0.6 * min(1, (t - h[2]) / 0.05 + 0.4) if h[2] <= t <= h[3] else 0
    ts = np.unique(np.round(np.concatenate([np.linspace(0, 1, 31), np.linspace(0.24, 0.78, 28), [0.255, 0.26, 0.295, 0.3]]), 3))
    for i, h in enumerate(holes):
        h2 = holes[(i + 1) % 3]; a2 = h2[0] + (TAU if i == 2 else 0); cols = int((a2 - h[0]) / TAU * 96) + 2
        G = np.zeros((len(ts), cols, 3)); C = np.ones_like(G); UV = np.zeros((len(ts), cols, 2))
        for r_, t in enumerate(ts):
            lo, hi = h[0] + half(h, t), a2 - half(h2, t)
            for c_ in range(cols):
                a = lo + (hi - lo) * c_ / (cols - 1); G[r_, c_] = pt(a, t); UV[r_, c_] = (a * 2.7, t * 4.6)
                rib = math.cos(a * 16) * 0.5 + 0.5; C[r_, c_] = (0.82 + 0.18 * rib) * np.array([1, 0.95 + 0.05 * t, 0.97])
        k.m('paint', '#f4e8ee'); k.grid(G, UV, C=C, flip=True)
    k.m('paint', '#e8d4e0')
    for h in holes:
        edge = [pt(h[0] + half(h, t), t) for t in np.linspace(h[2], h[3], 20)] + [pt(h[0] - half(h, t), t) for t in np.linspace(h[3], h[2], 20)][1:]
        k.tube(edge, 0.07, 8)
    k.m('planks', '#8a7048'); k.poly([(2.3 * math.cos(a), 0, CZ - 2.6 * math.sin(a)) for a in np.linspace(0, TAU, 33)[:-1]])
    # two tufted seats with a gap between for Donkey
    for s in (-1, 1):
        x = s * 1.15
        k.m('cloth', '#5e7a2e'); k.cushion(x, 0.1, -0.95, 1.5, 0.42, 1.0, 0.3, 16)
        with k.at(x, 0.4, -1.5, rx=-0.12):
            k.cushion(0, 0, 0, 1.5, 0.95, 0.3, 0.35, 16)
            k.m('cloth', '#3e5a1e')
            for i in range(4):
                for j in range(2): k.ball(-0.5 + i * 0.33 + (j % 2) * 0.1 - 0.05, 0.35 + j * 0.3, 0.15, 0.035, n=6)
        k.m('cloth', '#5e7a2e'); k.cushion(s * 1.95, 0.3, -1.0, 0.25, 0.5, 1.0, 0.5)
        k.m('gold', '#c8a848'); k.tube([(x - 0.72, 0.5, -0.46), (x, 0.52, -0.44), (x + 0.72, 0.5, -0.46)], 0.02, 5)
    k.m('wood', '#7a6a3a'); k.box(0, 0, -1.9, 1.2, 0.45, 1.2, b=0.03)
    rug(k, 0, 0.4, 2.6, 1.6, c='#c8d0a0')
