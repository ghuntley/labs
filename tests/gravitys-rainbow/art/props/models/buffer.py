# Rail-built buffer stop, 2.2 m wide, facing +z (toward the oncoming cart).
from _common import *
def rail(p, mat, a, b, up=(0, 1, 0)):
    pr = [(-0.06, 0), (0.06, 0), (0.06, 0.015), (0.012, 0.03), (0.012, 0.09), (0.035, 0.1), (0.035, 0.135), (-0.035, 0.135), (-0.035, 0.1), (-0.012, 0.09), (-0.012, 0.03), (-0.06, 0.015)]
    p.sweep(mat, pr, [a, b], closed=True, up=up)
def make():
    p = Prop('buffer', 1024, scale=3, ground=0.0, dust=0.3, soot=0.2, mud=(0.5, 0.6), lods=(0.4, 0.12)); p.cls('body', glow=6); p.meta['blob'] = 0.5
    rust = IRON(c='#5a4a40', rust=0.75, size=1.0); wood = W('#5e4c3a', 'old', 0.85, size=1.5, worn=0.6, dirt=0.6, grey=0.5, bump=0.004)
    def hz(X, o):
        s = ((X.P[:, 0] + X.P[:, 1]) / 0.22) % 1 < 0.5; face = np.abs(X.N[:, 2]) > 0.6
        n = fbm(X.P, 14, 5, 3); k = face * (1 - ss(0.55, 0.7, n + X.edge * 0.4)) * 0.92
        o.over(k, c=np.where(s[:, None], C('#a8231a'), C('#cfc8b4')) * (0.7 + 0.5 * fbm(X.P, 40, 3, 1))[:, None], r=0.6)
    beam = W('#5e4c3a', 'old', 0.85, size=1.5, worn=0.3, dirt=0.5, bump=0.003, fn=hz)
    for s in (-1, 1):
        x = s * 0.5
        rail(p, rust, (x, 0, 0.9), (x, 0, -1.3))
        rail(p, rust, (x, 0.1, 0.0), (x, 1.25, -0.05), up=(0, 0, 1))
        rail(p, rust, (x, 1.15, -0.1), (x, 0.1, -1.2), up=(0, 1, 0))
        rail(p, rust, (x, 0.1, 0.6), (x, 0.75, 0.0), up=(0, 1, 0))
        p.add(rust, sidep([(-0.25, 0.1), (0.2, 0.1), (0.05, 0.5), (-0.1, 0.5)], 0.02, 0.004), T(x + 0.07, 0, 0))
        for y, z in ((0.2, 0.05), (0.2, -0.12), (0.4, -0.02), (0.95, 0.2), (1.15, 0.2)): p.bolt(rust, (x, y, 0.2) if y > 0.9 else (x + 0.08, y, z), (0, 0, 1) if y > 0.9 else (1, 0, 0), 0.025)
        # sprung buffer head
        p.cyl(rust, x, 1.05, 0.2, 0.09, 0.16, 14, axis='z', bev=0.01); p.cyl(STEEL(rust=0.3), x, 1.05, 0.36, 0.05, 0.1, 10, axis='z')
        p.lathe(rust, x, 1.05, 0.45, [(0.05, 0), (0.19, 0.02), (0.2, 0.05), (0.15, 0.075), (0, 0.085)], 20, axis='z')
    for z in (0.7, 0.2, -0.4, -1.1): p.box(wood, -1.0, -0.02, z - 0.11, 1.0, 0.06, z + 0.11, 0.01)
    p.box(beam, -1.1, 0.88, -0.05, 1.1, 1.22, 0.2, 0.015)
    p.box(wood, -0.75, 0.45, 0.08, 0.75, 0.62, 0.2, 0.012)
    for s in (-1, 1): p.box(rust, s * 1.1 - 0.03, 0.87, -0.06, s * 1.1 + 0.03, 1.23, 0.21, 0.005)
    # red lamp
    p.rod(rust, (0, 1.22, 0.07), (0, 1.42, 0.07), 0.025)
    with p.at(0, 1.55, 0.07):
        blk = PM('#1c1c1c', 0.5, worn=0.6, rust=0.4)
        p.rb(blk, 0, 0, 0, 0.24, 0.28, 0.2, 0.02); p.lathe(blk, 0, 0.14, 0, [(0.1, 0), (0.06, 0.06), (0.06, 0.1), (0.09, 0.11), (0, 0.14)], 12)
        p.torus(blk, 0, 0, 0.1, 0.095, 0.018, 20, 6, axis='z'); p.add(GLOW('#ff2a10'), sphere(0.085, 16, 8, t0=0).xf(Sc(1, 0.5, 1)), T(0, 0, 0.1) @ Rx(PI / 2))
    p.mark('lamp', 0, 1.55, 0.25)
    # ballast heap and sandbags behind
    g = roughen(superellipsoid(2.0, 0.7, 1.2, 0.8, n=20, m=10), 0.08, 3, 2)
    p.add(Surf('scan', src='rubble', size=1.5, bump=0.03, noedge=True), g, T(0, 0.0, -0.95))
    hess = CL('#7a6a50', src='hessian_230', size=0.35, fold=0.015, dirt=0.6)
    for i, (x, y, z) in enumerate(((-0.85, 0, 0.45), (0.85, 0.0, 0.5), (0.0, 0.05, -0.45), (-0.8, 0.0, -0.3))):
        with p.at(x, y, z, ry=1.3 + i * 0.5): sack(p, hess, 0.6, 0.24, 0.38, i, 8)
    return p
