# A stack of stores blocking one track, about 2.2 m wide.
from _common import *
def drum(p, mat, x, y, z, r=0.29, h=0.88, seed=0):
    pr = [(0, 0.01), (r - 0.01, 0.0), (r, 0.01), (r, 0.03), (r - 0.008, 0.04)]
    for k in (0.33, 0.66): pr += [(r - 0.008, h * k - 0.03), (r + 0.012, h * k - 0.01), (r + 0.012, h * k + 0.01), (r - 0.008, h * k + 0.03)]
    pr += [(r - 0.008, h - 0.04), (r, h - 0.03), (r, h), (r - 0.015, h), (r - 0.015, h - 0.015), (0, h - 0.015)]
    g = lathe(pr, 24, angle=50); g = deform(g, lambda P: P * (1 - 0.05 * ss(0.6, 0.8, fbm(P, 3, 2, seed)))[:, None] * (1, 0, 1) + P * (0, 1, 0))
    p.add(mat, g, T(x, y, z)); p.cyl(IRON(), x + r * 0.6, y + h - 0.015, z, 0.035, 0.02, 8)
def make():
    p = Prop('crates', 1024, scale=3, ground=0.0, dust=0.3, mud=(0.35, 0.5), lods=(0.4, 0.12)); p.meta['blob'] = 0.55
    w1 = W('#8a7050', 'raw', 0.8, size=1.2, worn=0.6, dirt=0.6, grey=0.3, bump=0.003); w2 = W('#6a5a48', 'old', 0.85, size=1.2, worn=0.6, dirt=0.6, grey=0.4, bump=0.003)
    w3 = W('#5c6048', 'raw', 0.8, size=1.2, worn=0.8, dirt=0.6, bump=0.003, keep=0.1); fe = IRON(rust=0.5)
    # pallet
    for i in range(7): p.box(w2, -1.05 + i * 0.3, 0.1, -0.6, -1.05 + i * 0.3 + 0.26, 0.13, 0.6, 0.005)
    for z in (-0.5, 0, 0.5): p.box(w2, -1.05, 0, z - 0.06, 1.01, 0.1, z + 0.06, 0.005)
    with p.at(-0.5, 0.13, 0.0, ry=0.04):
        crate(p, 1.05, 0.85, 0.95, w1, w2, 0.025, 0.11, metal=fe)
    p.decal(text('Nr. 4471\nGERÄT  B', 'stencil'), (-0.5, 0.62, 0.45), (0, 0, 1), w=0.55, depth=0.08, c='#1a1612', wear=0.4)
    with p.at(0.55, 0.13, 0.05, ry=-0.06): crate(p, 0.95, 0.6, 0.9, w3, w3, 0.025, 0.1, diag=False, metal=fe)
    p.decal(text('OBEN', 'stencil'), (0.55, 0.45, 0.48), (0, 0, 1), w=0.45, depth=0.1, c='#d8d0b0', wear=0.4)
    with p.at(-0.42, 0.98, -0.05, ry=0.2): crate(p, 0.8, 0.6, 0.7, w2, w1, 0.022, 0.09)
    p.decal(text('HALT', 'cond'), (-0.36, 1.28, 0.3), (0.2, 0, 0.98), w=0.3, depth=0.1, c='#1a1612', wear=0.4)
    with p.at(0.5, 0.73, 0.0, ry=-0.25): crate(p, 0.7, 0.45, 0.55, w1, w1, 0.02, 0.08, diag=False)
    hess = CL('#85724f', src='hessian_230', size=0.35, fold=0.015, dirt=0.5)
    with p.at(0.52, 1.18, 0.02, ry=0.3): sack(p, hess, 0.7, 0.26, 0.45, 1, 10)
    with p.at(0.5, 1.36, 0.0, ry=-0.2): sack(p, hess, 0.62, 0.24, 0.42, 2, 10)
    drum(p, PM('#3e4a44', 0.5, worn=0.7, rust=0.6, chip=0.35, size=1.2), 0.78, 0.0, 0.92, 0.27, 0.85, 3)
    # lashing
    rp = ROPE('#8a7650', 0.014)
    p.rope(rp, fillet([(-0.75, 0.1, 0.52), (-0.72, 1.0, 0.52), (-0.62, 1.6, 0.36), (-0.75, 1.6, -0.3), (-0.75, 1.0, -0.52), (-0.75, 0.1, -0.52)], 0.05, 3, closed=False), 0.014, 6)
    return p
