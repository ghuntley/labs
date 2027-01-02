"""The waterfall bridge. The deck follows x = 6 sin(z/80) and rises 5 m between z=-110 and z=-170."""
from more import *

AO = dict(rays=8, dist=4, strength=0.6)
X = lambda z: 6 * math.sin(z / 80)
def Y(z):
    u = (-110 - z) / 60
    return 5 * math.sin(u * PI) if 0 < u < 1 else 0


def build(k):
    k.minbevel = 0.6
    W, z0, z1 = 5.4, -104, -176
    zs = np.linspace(z0, z1, 49)
    stone = '#8a8478'
    # deck slab and parapets follow the curve
    with k.use('mossy', stone, uv=1.5):
        k.sweep([(-W, -2.2), (W, -2.2), (W, -0.05), (-W, -0.05), (-W, -2.2)], [(X(z), Y(z), z) for z in zs])
        for s in (-1, 1):
            k.sweep([(s * W - 0.4, -0.3), (s * W + 0.4, -0.3), (s * W + 0.4, 1.0), (s * W - 0.4, 1.0), (s * W - 0.4, -0.3)], [(X(z), Y(z), z) for z in zs])
    with k.use('castle', '#9a9488'):
        for s in (-1, 1):
            k.sweep([(s * W - 0.5, 1.0), (s * W + 0.5, 1.0), (s * W + 0.5, 1.2), (s * W - 0.5, 1.2), (s * W - 0.5, 1.0)], [(X(z), Y(z), z) for z in zs])
            k.sweep([(s * (W + 0.1) - 0.2, -0.7), (s * (W + 0.1) + 0.2, -0.7), (s * (W + 0.1) + 0.2, -0.3), (s * (W + 0.1) - 0.2, -0.3)], [(X(z), Y(z), z) for z in zs])
            for z in zs[::6]: k.box(X(z) + s * W, Y(z) - 0.3, z, 1.1, 1.9, 1.1, b=0.05); k.ball(X(z) + s * W, Y(z) + 1.9, z, 0.4, n=8)
    with k.use('cobble', '#8a8070'):
        G = np.array([[(X(z) + u * W, Y(z) + 0.02, z) for u in (-1, 0, 1)] for z in zs]); k.grid(G)
    # great arch and piers, built in a sheared frame
    zc = -140; xc = X(zc); yaw = math.atan2(X(zc - 30) - X(zc + 30), -60)
    with k.at(xc, 0, zc, yaw + PI):  # local +x ~ world +x, local +z ~ world +z
        L = 64; R = 24
        with k.at(yaw=PI / 2):
            top = [(u, Y(zc - u) - 1.0) for u in np.linspace(L / 2, -L / 2, 25)]
            hole = [(-R, -40)] + [(px, py) for px, py in arc(0, -22, R, PI, 0, 24)] + [(R, -40)]
            with k.use('mossy', stone, uv=2): k.prism([(-L / 2, -40)] + hole + [(L / 2, -40)] + top, -W + 0.4, W - 0.4)
            with k.use('castle', '#9a9488'):
                k.frame(arc(0, -22, R, PI, 0, 24), 1.6, -W + 0.1, W - 0.1, b=0, closed=False)
                k.box(0, 1.6, 0, 2.2, 2.6, W * 2, b=0.1)
            for s in (-1, 1):
                with k.use('mossy', '#7a7468', uv=2): k.box(s * (R + 4), -40, 0, 8, 38, W * 2 + 1.5, b=0, top=(0.9, 0.9))
    # cliff behind the falls
    with k.obj('cliff', noao=True):
        for i in range(9):
            z = -185 + i * 11; x = X(z) - 50 - k.r.uniform(0, 8)
            crag(k, x, -35, z, 12, 95 + k.r.uniform(0, 25), '#7a7a80', 'rock', 12, 10, 0.25, 0.6)
        for z in (-100, -182):
            crag(k, X(z) - 22, -35, z, 10, 60, '#74747a', 'rock', 10, 8, 0.3, 0.4)
