# Burst custard pie lying in the xz plane, facing +y.
from _common import *
import _common

def paint(X, o):
    P = X.P; n = fbm(P, 14, 4, 3); f = fbm(P, 90, 2, 4); th = X.X[:, 0]
    c = mix(C('#d8a850'), C('#ecca78'), ss(0.0, 0.5, th + (n - 0.5) * 0.5))
    c = mix(c, C('#f1e6cc'), ss(0.4, 0.7, fbm(P, 9, 4, 8) + (th - 0.5) * 0.35) * 0.85)   # whipped cream folded through the custard
    s1, _, sid = cells(P, 60, 4); crumb = ss(0.35, 0.2, s1) * (sid > 0.9)
    c = mix(c, C('#9a5a20'), crumb * 0.8)
    o.set(c=c, r=0.22 + 0.15 * n + crumb * 0.4, h=(n * 0.004 + f * 0.0006 + crumb * 0.002))

def make():
    p = Prop('splat', 512, scale=1.0, cull=False, ao=0.12, cav=0.03, lods=(0.4, 0.15)); p.cls('body', sss=[0xffb060, 0.5, 0.3])
    R = np.random.default_rng(7)
    # lobes of thick custard thrown outward, each ending in a rounded bead
    lobes = [(i * TAU / 11 + R.uniform(-0.25, 0.25), R.uniform(0.24, 0.42), R.uniform(0.03, 0.055)) for i in range(11)]
    blobs = [(R.normal(0, 0.1), R.normal(0, 0.1), R.uniform(0.06, 0.12), R.uniform(0.04, 0.075)) for _ in range(10)]
    drops = []
    for a, L, w in lobes:
        for _ in range(2):
            b = a + R.normal(0, 0.12); d = L + R.uniform(0.06, 0.2); drops.append((math.cos(b) * d, math.sin(b) * d, R.uniform(0.012, 0.026), b))
    def f(P):
        Q = P * (1, 2.4, 1)
        d = sd_ell(Q, (0, 0, 0), (0.23, 0.09, 0.21))
        for a, L, w in lobes:
            e = (math.cos(a) * L, 0, math.sin(a) * L)
            d = smin(d, sd_cap(Q, (e[0] * 0.3, 0, e[2] * 0.3), e, w * 2.0, w * 0.6), 0.08)
            d = smin(d, sd_sph(Q, e, w * 0.85), 0.03)
        for x, z, r, b in drops: d = np.minimum(d, sd_cap(Q, (x, 0, z), (x + math.cos(b) * r, 0, z + math.sin(b) * r), r, r * 0.7))
        d = d / 2.4 * 1.5 + (fbm(P, 8, 3, 2) - 0.5) * 0.014
        for x, z, r, h in blobs: d = smin(d, sd_ell(P, (x, 0.0, z), (r, h, r * 0.9)), 0.04)
        return np.maximum(d, -P[:, 1] - 0.004)
    lo, hi = sculpt(f, (-0.72, -0.01, -0.72), (0.72, 0.08, 0.72), 0.006, 4000)
    keep = lo.N[lo.I].mean(1)[:, 1] > -0.5; lo = Mesh(lo.P, lo.N, lo.UV, lo.I[keep])
    X = np.zeros((len(lo.P), 4)); X[:, 0] = np.clip(lo.P[:, 1] / 0.06, 0, 1)
    p.add(Surf('custom', f=paint, noedge=True), lo, hi=hi, X=X)
    crust = Surf('custom', f=_common._crust, noedge=True, k=1.5)
    for i in range(12):
        b = R.uniform(0, TAU); d = R.uniform(0.03, 0.36); s = R.uniform(0.025, 0.06)
        pts = [(math.cos(t) * s * R.uniform(0.6, 1.3), math.sin(t) * s * R.uniform(0.5, 1.0)) for t in np.linspace(0, TAU, 7)[:-1]]
        g = roughen(subdivide(flatp(pts, 0.012, 0.004), 0.02), 0.004, 50, i)
        y = 0.015 + 0.045 * max(0, 1 - d / 0.25)
        p.add(crust, g, xf(math.cos(b) * d, y, math.sin(b) * d, R.uniform(0, 6), R.uniform(-0.4, 0.4), R.uniform(-0.4, 0.4)), L=g.P / 1.5 + i)
    return p
