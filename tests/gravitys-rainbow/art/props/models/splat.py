# Burst custard pie lying in the xz plane, facing +y.
from _common import *
import _common

def make():
    p = Prop('splat', 512, scale=1.0, cull=False, ao=0.1, lods=(0.4, 0.15)); p.cls('body', sss=[0xffc080, 0.5, 0.3, 0.15])
    R = np.random.default_rng(7); na, nr = 120, 14
    a = np.linspace(0, TAU, na, endpoint=False); ring = np.c_[np.cos(a), np.sin(a), a * 0]
    rad = 0.26 + (fbm(ring, 1.6, 3, 2) - 0.5) * 0.25
    arms = R.uniform(0, TAU, 14)
    for c in arms:
        d = np.abs((a - c + PI) % TAU - PI); rad = rad + R.uniform(0.08, 0.26) * np.exp(-(d / R.uniform(0.05, 0.12)) ** 2)
    t = np.linspace(0, 1, nr + 1)[:, None]; r = rad[None] * t
    x, z = np.cos(a)[None] * r, np.sin(a)[None] * r; Q = np.stack([x, x * 0, z], -1)
    hgt = (0.012 + 0.05 * (1 - t) ** 1.5) * np.sqrt(np.clip(1 - t ** 6, 0, 1)) + 0.012 * np.exp(-((t - 0.86) / 0.07) ** 2)
    hgt = hgt * (0.6 + 0.8 * fbm(Q, 9, 3, 5)) + (ridge(Q, 16, 3, 4) - 0.6) * 0.02 * (1 - t)
    P = np.stack([x, np.maximum(hgt, 0), z], -1); P = np.concatenate([P, P[:, :1]], 1)
    g = grid(P); g = g.flip() if g.N[:, 1].mean() < 0 else g
    cream = Surf('custom', f=_common._cream, noedge=True)
    X = np.zeros((len(g.P), 4)); X[:, 0] = 0.2; X[:, 1] = np.clip(g.P[:, 1] / 0.04 - 0.4, -1, 1); p.add(cream, g, X=X)
    for c in arms:
        for _ in range(2):
            b = c + R.normal(0, 0.08); d = R.uniform(0.5, 0.72); s = R.uniform(0.012, 0.03)
            p.add(cream, sphere(s, 8, 4, t0=0).xf(Sc(1.5, 0.45, 1)), xf(math.cos(b) * d, 0, math.sin(b) * d, -b), X=(0.2, 0, 0, 0))
    crust = Surf('custom', f=_common._crust, noedge=True)
    for i in range(10):
        b = R.uniform(0, TAU); d = R.uniform(0.02, 0.3); s = R.uniform(0.03, 0.065)
        g = roughen(superellipsoid(s * 1.6, s * 0.45, s, 0.5, n=10, m=6), s * 0.15, 40, i)
        p.add(crust, g, xf(math.cos(b) * d, 0.05 * (1 - d / 0.4) + 0.008, math.sin(b) * d, R.uniform(0, 6), R.uniform(-0.5, 0.5), R.uniform(-0.5, 0.5)))
    return p
