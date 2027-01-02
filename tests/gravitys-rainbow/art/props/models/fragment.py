# A torn scrap of matte black casing. No markings, no fittings.
from _common import *
def make():
    p = Prop('fragment', 512, scale=0.4, lods=(0.5, 0.2)); p.cls('body')
    def f(X, o):
        n = fbm(X.P, 40, 5, 2); sc = fbm(X.P * (1, 8, 1), 60, 3, 5); rim = X.X[:, 0]
        c = C('#121214') * (0.7 + 0.8 * n)[:, None]
        o.set(c=c, r=0.42 + (n - 0.5) * 0.3, m=0.3, h=(n - 0.5) * 0.0015 + ss(0.6, 0.8, sc) * 0.0004)
        o.over(ss(0.62, 0.8, sc) * 0.5, c=C('#3a3a3e'), r=0.3, m=0.8)
        o.over(ss(0.5, 0.9, rim + (n - 0.5)), c=C('#55504c') * (0.6 + 0.8 * fbm(X.P, 200, 2, 1))[:, None], r=0.5, m=0.9)
        o.over(ss(0.5, 0.7, fbm(X.P, 15, 4, 9)) * 0.6, c=C('#4a4038'), r=0.95, m=0.0)
    n = 40; a = np.linspace(0, TAU, n, endpoint=False)
    rad = 0.13 * (1 + 0.35 * np.sin(a * 2 + 1) + 0.5 * (fbm(np.c_[np.cos(a) * 2, np.sin(a) * 2, a * 0], 1.5, 4, 3) - 0.5) * 2)
    rad *= 1 + 0.12 * np.random.default_rng(2).standard_normal(n) * 0.6
    def surf(u, v, off):   # u, v on a bent sheet
        R = 0.22; th = u / R; bend = 0.05 * ss(0.0, 0.15, v + u * 0.5) ** 2
        return np.stack([np.sin(th) * (R + off), (np.cos(th) - 1) * R + off + bend + 0.01 * np.sin(v * 30 + u * 12), v], -1)
    K = 8; t = np.linspace(0, 1, K + 1)[:, None]
    U = np.cos(a)[None] * rad[None] * t * 1.2; V = np.sin(a)[None] * rad[None] * t * 0.8
    m = Surf('custom', f=f, noedge=True)
    for off, sg in ((0.006, 1), (-0.006, -1)):
        P = surf(U, V, off); P = np.concatenate([P, P[:, :1]], 1); g = grid(P)
        if g.N[:, 1].mean() * sg < 0: g = g.flip()
        X = np.zeros((K + 1, n + 1, 4)); X[..., 0] = ss(0.8, 1.0, t) + 0 * U[:, :1]; p.add(m, g, X=X.reshape(-1, 4))
    P = np.stack([surf(U[-1], V[-1], -0.006), surf(U[-1] * 1.01, V[-1] * 1.01, 0), surf(U[-1], V[-1], 0.006)]); P = np.concatenate([P, P[:, :1]], 1)
    p.add(m, outward(grid(P)), X=(1, 0, 0, 0))
    return p
