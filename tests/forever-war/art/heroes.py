# Hero models: the fighting suits, Taurans, the grazer, the shark of Heaven.
import math
import numpy as np
from kit import Model, R, frame, spline
from rig import BONES, PAR, B

# Reference skeleton (same proportions as the cast).
J = np.array([0, 0.8961, 0, 0, 1.0163, -0.0016, 0, 1.1693, -0.0086, 0, 1.3221, -0.0197, 0, 1.5217, -0.0122, 0, 1.5879, 0.0081,
              0.0728, 1.4603, -0.0236, 0.2104, 1.429, -0.0254, 0.4961, 1.429, -0.0303, 0.767, 1.429, -0.0256, 0.8625, 1.4293, -0.0215, 0.9005, 1.4293, -0.0233,
              -0.0728, 1.4603, -0.0236, -0.2104, 1.429, -0.0254, -0.4961, 1.429, -0.0303, -0.767, 1.429, -0.0256, -0.8625, 1.4293, -0.0215, -0.9005, 1.4293, -0.0233,
              0.0884, 0.8961, 0, 0.0884, 0.497, -0.0028, 0.0884, 0.1016, -0.0346, 0.0884, 0.0024, 0.1035,
              -0.0884, 0.8961, 0, -0.0884, 0.497, -0.0028, -0.0884, 0.1016, -0.0346, -0.0884, 0.0024, 0.1035]).reshape(-1, 3)
FLIP = {B[b]: B[b[:-1] + 'R'] for b in BONES if b.endswith('L')}


def j(n):
    return J[B[n]]


def rig(J=J):
    return {'bones': BONES, 'par': PAR, 'J': [round(float(v), 4) for v in np.ravel(J)]}


def chain_skin(chain, J=J, soft=0.06):
    """Weights along a vertical or horizontal chain of bones, blended near joints."""
    idx = [B[c] for c in chain]; pts = J[idx]
    ax = int(np.argmax(np.ptp(pts, 0)))

    def f(V):
        W = np.zeros((len(V), len(J)), np.float32)
        t = V[:, ax]; k = pts[:, ax]; sgn = 1 if k[-1] > k[0] else -1
        t = t * sgn; k = k * sgn
        for i in range(len(idx)):
            a = np.ones(len(V)) if i == 0 else np.clip((t - k[i]) / soft + 0.5, 0, 1)
            b = np.ones(len(V)) if i == len(idx) - 1 else 1 - np.clip((t - k[i + 1]) / soft + 0.5, 0, 1)
            W[:, idx[i]] = a * b
        return W / np.maximum(W.sum(1, keepdims=True), 1e-6)
    return f


def bellows(m, a, b, r, n=5, seg=12, mat='joint', sc=(1, 1)):
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a)
    prof = [(r * (0.86 if i % 2 == 0 else 1.0), L * i / (n * 2)) for i in range(n * 2 + 1)]
    return m.lathe(prof, a, seg, mat=mat, basis=frame(b - a), sc=sc)


def suit(late=False):
    m = Model('suit2' if late else 'suit', size=2048, out=1536 if not late else 1024, ao=0.25, bevel=0.006, scale=0.6, lod=0.3, flip=FLIP, rig=rig(),
              views=[(0.5, 0.15, 1), (-0.6, 0.25, -1), (1, 0.1, 0.2)], bump=0.8)
    k = 1.1 if late else 1.0
    A, A2, D = 'suit', 'suit2', 'suitdark'
    use = lambda mat, bone: m.use(mat, B[bone])
    bv = 0.006

    # ---------------- undersuit
    m.use('joint', B['spine'], smooth=80)
    p = m.shell([(0.80, 0.10, 0.08), (0.86, 0.16, 0.115), (0.95, 0.165, 0.12), (1.05, 0.15, 0.11), (1.15, 0.155, 0.115), (1.28, 0.18, 0.13), (1.40, 0.19, 0.12), (1.48, 0.13, 0.09), (1.53, 0.07, 0.07)], 14, 2.4)
    p.skin = chain_skin(['hips', 'spine', 'chest', 'chest2'])
    for sx, s in ((1, 'L'), (-1, 'R')):
        y, z = j('uaL')[1], j('uaL')[2]
        p = m.tube([(sx * 0.16, y, z), (sx * 0.3, y, z), (sx * 0.42, y, z), (sx * 0.5, y, z), (sx * 0.58, y, z), (sx * 0.77, y, z)], [0.06, 0.058, 0.052, 0.05, 0.048, 0.04], 10)
        p.skin = chain_skin(['ua' + s, 'fa' + s])
        x = sx * 0.1
        p = m.tube([(x, 0.95, 0), (x, 0.8, 0), (x, 0.62, 0), (x, 0.55, 0), (x, 0.5, -0.005), (x, 0.45, -0.008), (x, 0.3, -0.02), (x, 0.1, -0.03)], [0.085, 0.085, 0.07, 0.064, 0.062, 0.06, 0.058, 0.048], 10)
        p.skin = chain_skin(['th' + s, 'sh' + s])
    m.use(smooth=30)

    # ---------------- pelvis
    use(A2, 'hips')
    m.hull([(0.80, 0.07, 0.09, 0, 0.01), (0.86, 0.14, 0.125, 0, 0.01), (0.93, 0.185, 0.135), (1.0, 0.18, 0.13)], bev=bv, c=0.45)
    m.hull([(0.975, 0.198, 0.148), (1.035, 0.194, 0.145)], bev=bv, c=0.4, mat=D)
    m.box((0, 1.005, 0.15), (0.09, 0.065, 0.03), 0.008, mat='steel')
    m.prism([(-0.1, 0.97), (0.1, 0.97), (0.075, 0.86), (0.03, 0.79), (-0.03, 0.79), (-0.075, 0.86)], 0.1, 0.155, bev=0.012, axis='z', mat=A)
    m.prism([(-0.12, 0.97), (0.12, 0.97), (0.08, 0.84), (-0.08, 0.84)], -0.16, -0.11, bev=0.012, axis='z', mat=A)
    with m.both():
        m.box((0.215, 0.95, 0.0), (0.06, 0.14, 0.14), 0.012, mat=A2)
        m.box((0.247, 0.975, 0.0), (0.012, 0.05, 0.1), 0.004, mat=D)
        m.box((0.15, 1.0, 0.125), (0.075, 0.085, 0.05), 0.01, r=(0, 40, 0), mat='canvasG')
        m.box((0.14, 1.0, -0.13), (0.08, 0.08, 0.05), 0.01, r=(0, -40, 0), mat=A2)

    # ---------------- abdomen lames
    for i, (y, b) in enumerate(((1.065, 'spine'), (1.12, 'spine'), (1.175, 'chest'))):
        use(A2 if i % 2 else A, b)
        w = 0.168 + i * 0.01
        m.hull([(y - 0.03, w, 0.13, 0, 0.005), (y + 0.018, w + 0.012, 0.142, 0, 0.01), (y + 0.032, w, 0.13, 0, 0.005)], bev=0.004, c=0.5, front=0.85)
        with m.both():
            m.cyl((w - 0.005, y - 0.03, -0.02), (w + 0.005, y + 0.03, -0.02), 0.016, n=8, mat='steel')

    # ---------------- cuirass
    use(A, 'chest2')
    m.hull([(1.19, 0.185, 0.14, 0, 0.01), (1.25, 0.21 * k, 0.165 * k, 0, 0.015), (1.34, 0.235 * k, 0.18 * k, 0, 0.02), (1.42, 0.235 * k, 0.165 * k, 0, 0.01),
            (1.48, 0.19, 0.13, 0, 0.0), (1.515, 0.12, 0.105, 0, 0.0)], bev=0.01, seg=2, c=0.5, front=0.9)
    zf = 0.02 + 0.18 * k
    # split breastplates: the suit opens down the front like a clam
    with m.both():
        with m.at((0.012, 0, zf - 0.03), (0, 8, 0)):
            m.prism([(0.0, 1.27), (0.1, 1.25), (0.17, 1.31), (0.17, 1.41), (0.1, 1.455), (0.0, 1.44)], -0.03, 0.045, bev=0.014, seg=2, axis='z', mat=A)
            m.prism([(0.02, 1.285), (0.1, 1.27), (0.14, 1.305), (0.02, 1.315)], 0.04, 0.055, bev=0.004, axis='z', mat=A2)
        use(A2, 'chest2')
        m.box((0.14, 1.485, 0.0), (0.1, 0.05, 0.27), 0.015, r=(0, 0, -16))
        m.cyl((0.225 * k, 1.30, 0.02), (0.25 * k, 1.30, 0.02), 0.05, n=12, mat=D, bev=0.006)
        m.tube(spline([(0.16, 1.24, -0.13), (0.235, 1.235, -0.02), (0.215, 1.25, 0.11), (0.16, 1.265, 0.17)], 8), 0.015, 6, mat='rubber')
        use(A, 'chest2')
    m.box((0, 1.355, zf + 0.005), (0.03, 0.19, 0.03), 0.004, mat=D)
    # medical monitor door on the left breast
    with m.at((0.1, 1.375, zf + 0.005), (0, 8, 0)):
        m.box((0, 0, 0), (0.095, 0.08, 0.03), 0.007, mat=D)
        m.box((0, 0.01, 0.016), (0.068, 0.038, 0.006), mat='screen')
        for i in range(3):
            m.box((-0.022 + i * 0.022, -0.024, 0.016), (0.012, 0.01, 0.006), mat=['glowG', 'glowO', 'glowR'][i])
    with m.at((-0.1, 1.375, zf + 0.005), (0, -8, 0)):
        for i in range(4):
            m.box((0, -0.03 + i * 0.02, 0.008), (0.08, 0.01, 0.012), mat=D)
    use('steel', 'chest2')
    m.lathe([(0.115, 1.49), (0.128, 1.50), (0.128, 1.525), (0.11, 1.535)], n=20, sc=(1, 0.95))
    # gorget
    m.shell([(1.50, 0.16, 0.15, 0, -0.01), (1.56 if not late else 1.59, 0.175, 0.165, 0, -0.02)], 12, 2.5, mat=A2, arc=(150, 390), thick=0.025)
    use('joint', 'neck'); bellows(m, (0, 1.52, 0), (0, 1.60, 0.01), 0.085, 3, 14)

    # ---------------- powerpack and exhaust fins
    use(A2, 'chest2')
    zb = -0.16 * k
    m.hull([(1.09, 0.13, 0.06, 0, zb - 0.07), (1.13, 0.175, 0.085, 0, zb - 0.08), (1.47, 0.175, 0.085, 0, zb - 0.08), (1.52, 0.14, 0.06, 0, zb - 0.07)], bev=0.01, c=0.3)
    # the square block of exhaust fins between the shoulders
    zf2 = zb - 0.165
    m.span((-0.14, 1.29, zf2 - 0.03), (0.14, 1.51, zf2 + 0.02), 0.01, mat=A)
    m.span((-0.118, 1.31, zf2 - 0.036), (0.118, 1.49, zf2 - 0.02), mat='rubber')
    for i in range(10):
        m.box((-0.1035 + i * 0.023, 1.40, zf2 - 0.055), (0.008, 0.17, 0.05), mat='fin')
    for yy in (1.36, 1.44):
        m.box((0, yy, zf2 - 0.045), (0.22, 0.012, 0.01), mat='glowO')
    with m.both():
        m.cyl((0.125, 1.10, zf2 - 0.02), (0.125, 1.28, zf2 - 0.02), 0.042, n=14, mat='steel', bev=0.01)
        m.cyl((0.125, 1.17, zf2 - 0.02), (0.125, 1.2, zf2 - 0.02), 0.045, n=14, mat=D)
        m.tube(spline([(0.1, 1.5, zb - 0.08), (0.13, 1.57, zb - 0.02), (0.15, 1.54, -0.02), (0.15, 1.49, 0.1)], 8), 0.018, 8, mat='rubber')
        m.box((0.18, 1.33, zb - 0.08), (0.025, 0.22, 0.11), 0.006, mat=D)
        for i in range(5):
            m.box((0.194, 1.25 + i * 0.04, zb - 0.08), (0.01, 0.015, 0.09), mat='steel')
    m.box((0, 1.2, zf2 - 0.01), (0.14, 0.13, 0.04), 0.008, mat=A)
    for i in range(4):
        m.box((0, 1.16 + i * 0.026, zf2 - 0.032), (0.1, 0.011, 0.008), mat='rubber')
    m.cyl((0, 1.10, zb - 0.08), (0, 1.07, zb - 0.08), 0.038, n=12, mat=D)
    m.ball((0, 1.068, zb - 0.08), (0.028, 0.02, 0.028), 12, 6, mat='glowP')
    m.cyl((-0.14, 1.5, zb - 0.1), (-0.155, 1.82 if not late else 1.72, zb - 0.14), 0.007, 0.003, 6, mat=D)
    m.mark('pack', (0, 1.4, zf2 - 0.08)); m.mark('beacon', (0, 1.06, zb - 0.08))
    if late:
        with m.both():
            m.hull([(1.28, 0.04, 0.06, 0.225, zb - 0.09), (1.32, 0.05, 0.075, 0.225, zb - 0.09), (1.55, 0.05, 0.075, 0.225, zb - 0.09), (1.58, 0.035, 0.05, 0.225, zb - 0.09)], bev=0.006, mat=A)
            m.cyl((0.225, 1.29, zb - 0.09), (0.225, 1.22, zb - 0.09), 0.03, 0.042, 12, mat='gun')

    # ---------------- helmet
    use(A, 'head')
    hc = 0.012
    m.use(smooth=38)
    m.shell([(1.555, 0.1, 0.115, 0, hc), (1.585, 0.128, 0.15, 0, hc + 0.01), (1.65, 0.14, 0.165, 0, hc + 0.012), (1.72, 0.142, 0.165, 0, hc + 0.005),
             (1.775, 0.13, 0.152, 0, hc), (1.815, 0.1, 0.122, 0, hc - 0.008), (1.838, 0.06, 0.08, 0, hc - 0.012), (1.845, 0.02, 0.03, 0, hc - 0.012)], 20, 2.7)
    m.use(smooth=70)
    m.shell([(1.66, 0.146, 0.174, 0, hc + 0.012), (1.69, 0.15, 0.178, 0, hc + 0.01), (1.722, 0.148, 0.173, 0, hc + 0.006)], 14, 2.7, mat='visor', arc=(15, 165), thick=0.02)
    m.use(smooth=38)
    m.shell([(1.72, 0.158, 0.196, 0, hc + 0.012), (1.742, 0.156, 0.192, 0, hc + 0.01), (1.785, 0.136, 0.16, 0, hc)], 14, 2.7, mat=A, arc=(8, 172), thick=0.03)
    m.shell([(1.645, 0.152, 0.184, 0, hc + 0.012), (1.662, 0.154, 0.186, 0, hc + 0.012)], 14, 2.7, mat=D, arc=(12, 168), thick=0.02)
    # armoured jaw
    m.hull([(1.56, 0.05, 0.05, 0, 0.15), (1.59, 0.075, 0.07, 0, 0.16), (1.645, 0.085, 0.06, 0, 0.15)], bev=0.006, c=0.6, front=0.7, mat=A2)
    for i in range(3):
        m.box((0, 1.598 + i * 0.015, 0.228 - i * 0.004), (0.055, 0.007, 0.012), r=(-15, 0, 0), mat='rubber')
    m.prism([(-0.15, 1.76), (-0.1, 1.84), (0.02, 1.862), (0.12, 1.83), (0.15, 1.79), (0.0, 1.82)], -0.022, 0.022, bev=0.006, axis='x', mat=A2)
    m.hull([(1.6, 0.08, 0.03, 0, -0.15), (1.74, 0.09, 0.035, 0, -0.155), (1.78, 0.06, 0.02, 0, -0.14)], bev=0.006, mat=A2)
    with m.both():
        m.cyl((0.128, 1.685, -0.01), (0.165, 1.685, -0.01), 0.052, 0.044, 8, mat=A2, bev=0.008)
        m.cyl((0.163, 1.685, -0.01), (0.172, 1.685, -0.01), 0.022, n=10, mat='steel')
        m.cyl((0.075, 1.605, 0.16), (0.115, 1.59, 0.2), 0.026, n=10, mat=D, bev=0.005)
        m.cyl((0.113, 1.591, 0.198), (0.12, 1.588, 0.205), 0.018, n=10, mat='steel')
        m.box((0.15, 1.765, 0.06), (0.035, 0.03, 0.09), 0.006, mat=D)
        m.box((0.15, 1.765, 0.106), (0.024, 0.018, 0.006), mat='glowW')
    m.use(smooth=30)
    if late:
        m.box((0, 1.80, 0.15), (0.06, 0.035, 0.07), 0.008, r=(20, 0, 0), mat=D)
        m.box((0, 1.795, 0.186), (0.04, 0.012, 0.006), r=(20, 0, 0), mat='glowC')
    m.mark('eye', (0, 1.69, 0.19)); m.mark('lamp', (0.15, 1.765, 0.11))

    # ---------------- arms
    y, z = j('uaL')[1], j('uaL')[2]
    with m.both():
        use(A, 'uaL')
        # layered pauldron: in T-pose the outer face points +y
        m.hull([(0.16, 0.07, 0.05, z, y + 0.03), (0.2, 0.11 * k, 0.085 * k, z, y + 0.035), (0.28, 0.115 * k, 0.085 * k, z, y + 0.03), (0.31, 0.1 * k, 0.07, z, y + 0.02)], 'x', bev=0.01, seg=2, c=0.5)
        m.hull([(0.29, 0.1, 0.07, z, y + 0.015), (0.35, 0.09, 0.065, z, y + 0.01)], 'x', bev=0.006, c=0.5, mat=A2)
        m.hull([(0.2, 0.05, 0.012, z, y + 0.122 * k), (0.28, 0.05, 0.012, z, y + 0.117 * k)], 'x', bev=0.004, mat=A2)
        m.hull([(0.35, 0.066, 0.066, z, y), (0.37, 0.072, 0.072, z, y), (0.45, 0.066, 0.066, z, y), (0.465, 0.058, 0.058, z, y)], 'x', bev=0.005, c=0.55)
        m.cyl((0.36, y - 0.068, z - 0.02), (0.47, y - 0.064, z - 0.02), 0.013, n=8, mat='steel')
        use('joint', 'faL'); bellows(m, (0.46, y, z), (0.53, y, z), 0.056, 3, 10)
        use(A2, 'faL'); m.hull([(0.455, 0.02, 0.04, z - 0.06, y), (0.49, 0.035, 0.055, z - 0.065, y), (0.54, 0.02, 0.045, z - 0.06, y)], 'x', bev=0.005)
        m.cyl((0.495, y + 0.05, z), (0.495, y + 0.07, z), 0.03, n=10, mat=D, bev=0.004)
        use(A, 'faL')
        m.hull([(0.525, 0.058, 0.058, z, y), (0.55, 0.072 * k, 0.07 * k, z, y), (0.64, 0.068 * k, 0.066 * k, z, y), (0.73, 0.057, 0.055, z, y), (0.75, 0.058, 0.056, z, y)], 'x', bev=0.006, c=0.55)
        m.hull([(0.56, 0.035, 0.012, z, y + 0.07 * k), (0.7, 0.03, 0.012, z, y + 0.06 * k)], 'x', bev=0.004, mat=A2)
        m.cyl((0.54, y - 0.068, z), (0.72, y - 0.058, z), 0.012, n=8, mat='steel')
        m.hull([(0.742, 0.063, 0.061, z, y), (0.768, 0.063, 0.061, z, y)], 'x', bev=0.004, c=0.55, mat=D)
        use('joint', 'handL'); m.use(smooth=50)
        m.box((0.815, y - 0.003, z + 0.003), (0.11, 0.044, 0.1), 0.015, 2)
        m.box((0.815, y + 0.02, z + 0.003), (0.09, 0.016, 0.09), 0.006, mat=A)
        m.tube([(0.79, y - 0.01, z + 0.045), (0.82, y - 0.02, z + 0.08), (0.855, y - 0.025, z + 0.095)], [0.018, 0.016, 0.013], 8)
        for i, dz in enumerate((0.036, 0.012, -0.012, -0.035)):
            L = (0.95, 1.05, 1.0, 0.85)[i]
            use('joint', 'fingL'); m.box((0.882, y, z + dz), (0.042, 0.026, 0.022), 0.007)
            m.box((0.882, y + 0.013, z + dz), (0.03, 0.008, 0.018), 0.003, mat=A2)
            use('joint', 'fing2L'); m.box((0.9 + 0.022 * L, y, z + dz), (0.046 * L, 0.023, 0.02), 0.007)
        m.use(smooth=30)
    use(D, 'faL'); m.box((0.70, y + 0.068, z), (0.065, 0.028, 0.075), 0.006)
    m.box((0.70, y + 0.083, z), (0.04, 0.004, 0.05), mat='screenA')
    # laser emitter along the right forearm, feeding the index finger
    use('gun', 'faR'); zl = z + 0.075
    m.box((-0.63, y, zl), (0.16, 0.06, 0.04), 0.008)
    m.cyl((-0.6, y, zl + 0.02), (-0.82, y, zl + 0.012), 0.018, 0.015, 12)
    m.cyl((-0.79, y, zl + 0.013), (-0.84, y, zl + 0.011), 0.022, 0.019, 12, mat='steel')
    for i in range(4):
        m.cyl((-0.715 - i * 0.018, y, zl + 0.016), (-0.723 - i * 0.018, y, zl + 0.016), 0.026, n=12, mat='copper')
    m.ball((-0.842, y, zl + 0.011), 0.015, 10, 6, mat='glowR')
    use('steel', 'fingR'); m.box((-0.885, y + 0.02, z + 0.04), (0.05, 0.014, 0.016), 0.004)
    use('glowR', 'fing2R'); m.ball((-0.948, y, z + 0.04), 0.011, 8, 6)
    m.mark('muzzle', (-0.85, y, zl + 0.011))

    # ---------------- legs
    x = 0.102
    with m.both():
        use(A, 'thL')
        m.hull([(0.87, 0.092, 0.105, x, 0.0), (0.81, 0.104 * k, 0.118 * k, x + 0.006, 0.005), (0.68, 0.096 * k, 0.108 * k, x + 0.006, 0.005), (0.585, 0.08, 0.09, x, 0.005), (0.565, 0.07, 0.078, x, 0.0)], bev=0.008, c=0.5)
        m.hull([(0.8, 0.06, 0.015, x, 0.122 * k), (0.62, 0.05, 0.015, x, 0.1 * k)], bev=0.005, mat=A2)
        m.box((x + 0.108 * k, 0.72, 0.0), (0.04, 0.16, 0.13), 0.01, mat=A2)
        m.box((x + 0.13 * k, 0.765, 0.0), (0.01, 0.035, 0.11), 0.004, mat=D)
        m.cyl((x + 0.09, 0.63, -0.05), (x + 0.088, 0.50, -0.05), 0.014, n=8, mat='steel')
        use('joint', 'shL'); bellows(m, (x, 0.46, -0.005), (x, 0.57, 0.0), 0.068, 4, 10)
        use(A, 'shL')
        m.prism([(x + a, b) for a, b in [(-0.055, 0.435), (0.055, 0.435), (0.078, 0.51), (0.045, 0.585), (-0.045, 0.585), (-0.078, 0.51)]], 0.06, 0.125, bev=0.016, seg=2, axis='z')
        m.cyl((x + 0.06, 0.5, -0.005), (x + 0.092, 0.5, -0.005), 0.042, n=12, mat=D, bev=0.006)
        m.hull([(0.455, 0.07, 0.075, x, -0.005), (0.42, 0.082 * k, 0.092 * k, x, -0.01), (0.32, 0.08 * k, 0.09 * k, x, -0.02), (0.2, 0.066, 0.072, x, -0.025), (0.15, 0.07, 0.076, x, -0.028)], bev=0.008, c=0.5, front=0.8)
        m.hull([(0.41, 0.045, 0.015, x, 0.085 * k), (0.22, 0.038, 0.015, x, 0.052)], bev=0.005, mat=A2)
        m.cyl((x + 0.088, 0.48, -0.05), (x + 0.08, 0.26, -0.058), 0.016, n=8, mat='gun')
        m.cyl((x + 0.08, 0.3, -0.056), (x + 0.076, 0.14, -0.06), 0.01, n=8, mat='steel')
        use(A2, 'ftL')
        m.hull([(0.03, 0.074, 0.125, x, 0.015), (0.085, 0.072, 0.118, x, 0.012), (0.13, 0.066, 0.082, x, -0.02), (0.17, 0.062, 0.068, x, -0.03)], bev=0.008, c=0.4)
        m.span((x - 0.078, 0.0, -0.118), (x + 0.078, 0.036, 0.11), 0.01, mat='rubber')
        m.cyl((x + 0.062, 0.11, -0.03), (x + 0.085, 0.11, -0.03), 0.032, n=10, mat=D)
        use(A, 'toeL')
        m.hull([(0.09, 0.072, 0.045, x, 0.062), (0.16, 0.07, 0.04, x, 0.056), (0.215, 0.055, 0.028, x, 0.048), (0.232, 0.035, 0.018, x, 0.042)], 'z', bev=0.006, c=0.4)
        m.span((x - 0.076, 0.0, 0.1), (x + 0.076, 0.03, 0.228), 0.01, mat='rubber')
    return m


def suit2():
    return suit(True)


def seg_skin(segs, J, power=4.0):
    """Weights from distance to bone segments [(bone, a, b, radius)]."""
    def f(V):
        W = np.zeros((len(V), len(J)), np.float32)
        for b, a, c, r in segs:
            a, c = np.array(a, float), np.array(c, float); d = c - a
            t = np.clip(((V - a) @ d) / max(d @ d, 1e-9), 0, 1)
            dist = np.linalg.norm(V - (a + t[:, None] * d), axis=1) / r
            W[:, b] = np.maximum(W[:, b], 1 / (dist ** power + 1e-3))
        return W / W.sum(1, keepdims=True)
    return f


TJ = J.copy()
def _set(n, p, mirror=True):
    TJ[B[n]] = p
    if mirror and n.endswith('L'): TJ[B[n[:-1] + 'R']] = (-p[0], p[1], p[2])
for n, p in dict(hips=(0, 1.0, 0), spine=(0, 1.12, 0), chest=(0, 1.24, 0), chest2=(0, 1.36, 0), neck=(0, 1.56, 0.02), head=(0, 1.62, 0.04),
                 clavL=(0.1, 1.5, 0), uaL=(0.27, 1.47, 0), faL=(0.6, 1.47, 0), handL=(0.93, 1.47, 0), fingL=(1.03, 1.47, 0), fing2L=(1.09, 1.47, 0),
                 thL=(0.27, 1.0, 0), shL=(0.27, 0.56, 0), ftL=(0.27, 0.11, -0.03), toeL=(0.27, 0.0, 0.12)).items():
    _set(n, p)


def tauran(armored=False):
    m = Model('tauran2' if armored else 'tauran', size=1024, ao=0.3, bevel=0.006 if armored else 0, scale=0.7, lod=0.3, flip=FLIP, rig=rig(TJ),
              views=[(0.4, 0.1, 1), (-0.6, 0.2, -1), (1, 0.1, 0.1)], bump=1.0, angle=70)
    skin = 'tarmor2' if armored else 'hide'
    m.use(skin, 0, smooth=180)
    s0 = len(m.parts)
    # horseshoe pelvis
    arc = [(0.37 * math.cos(a), 0.9 + 0.17 * math.sin(a), 0.0) for a in np.linspace(math.radians(-30), math.radians(210), 17)]
    rad = [(0.035 + 0.06 * math.sin(math.pi * i / 16) ** 0.7, 0.05 + 0.08 * math.sin(math.pi * i / 16)) for i in range(17)]
    m.tube(arc, rad, 12)
    for sx in (1, -1):
        m.ball((sx * 0.28, 0.95, 0), (0.085, 0.1, 0.1), 12, 8)
        m.tube([(sx * 0.05, 1.2, 0.0), (sx * 0.16, 1.1, 0.0), (sx * 0.26, 1.02, 0)], [0.02, 0.018, 0.03], 6)
    # waist and great chest
    m.shell([(1.02, 0.12, 0.1), (1.1, 0.065, 0.06), (1.16, 0.055, 0.052), (1.22, 0.08, 0.07), (1.28, 0.2, 0.15), (1.36, 0.3, 0.21), (1.45, 0.32, 0.225), (1.53, 0.27, 0.2), (1.59, 0.18, 0.15, 0, 0.02), (1.62, 0.1, 0.1, 0, 0.03)], 20, 2.2)
    # head swelling out of the chest
    m.ball((0, 1.66, 0.06), (0.15, 0.16, 0.16), 16, 10)
    m.ball((0, 1.58, 0.14), (0.13, 0.12, 0.12), 14, 8)
    m.ball((0, 1.6, -0.02), (0.2, 0.12, 0.17), 14, 8)
    for i in range(4):  # ribs
        yy = 1.31 + i * 0.055; w = (0.25, 0.305, 0.322, 0.315)[i]
        m.torus((0, yy, 0), w, 0.016, 24, 6, sc=(1, 0.71), r=(6, 0, 0))
    for sx in (1, -1):
        m.ball((sx * 0.13, 1.44, 0.17), (0.12, 0.08, 0.07), 12, 8)
    m.ball((0.07, 1.74, 0.0), (0.08, 0.08, 0.09), 10, 6); m.ball((-0.06, 1.76, 0.02), (0.07, 0.07, 0.08), 10, 6)
    for sx in (1, -1):
        m.tube([(sx * 0.2, 1.47, 0), (sx * 0.32, 1.47, 0), (sx * 0.6, 1.47, 0), (sx * 0.75, 1.47, 0), (sx * 0.94, 1.47, 0)], [0.075, 0.052, 0.036, 0.04, 0.028], 10)
        m.ball((sx * 0.45, 1.48, 0.01), (0.09, 0.045, 0.045), 10, 6)
        m.ball((sx * 0.6, 1.47, 0), 0.042, 10, 6)
        m.ball((sx * 0.98, 1.47, 0), (0.07, 0.022, 0.06), 10, 6)
        m.tube([(sx * 0.27, 0.95, 0), (sx * 0.27, 0.75, 0), (sx * 0.27, 0.56, 0), (sx * 0.27, 0.3, -0.015), (sx * 0.27, 0.08, -0.03)], [0.075, 0.058, 0.045, 0.042, 0.036], 10)
        for yy in (0.7, 0.5, 0.3): m.torus((sx * 0.27, yy, -0.005), 0.05 - (0.7 - yy) * 0.03, 0.012, 12, 6)
        m.ball((sx * 0.27, 0.05, 0.03), (0.06, 0.05, 0.11), 10, 6)
    p = m.fuse(s0, 0.012, 7000 if not armored else 4500, smooth=6, disp=0.012, dscale=0.08)
    t = lambda n: TJ[B[n]]
    segs = [(B['hips'], (-0.3, 0.97, 0), (0.3, 0.97, 0), 0.16), (B['spine'], t('spine'), t('chest'), 0.07), (B['chest'], t('chest'), t('chest2'), 0.14),
            (B['chest2'], (-0.15, 1.43, 0), (0.15, 1.43, 0), 0.2), (B['head'], (0, 1.64, 0.07), (0, 1.72, 0.06), 0.13)]
    for s, sx in (('L', 1), ('R', -1)):
        segs += [(B['ua' + s], t('ua' + s) + [sx * 0.08, 0, 0], t('fa' + s), 0.05), (B['fa' + s], t('fa' + s), t('hand' + s), 0.045), (B['hand' + s], t('hand' + s), t('fing' + s), 0.05),
                 (B['th' + s], t('th' + s) - [0, 0.16, 0], t('sh' + s), 0.06), (B['sh' + s], t('sh' + s), t('ft' + s), 0.06), (B['ft' + s], t('ft' + s), t('toe' + s) + [0, 0.04, 0], 0.06)]
    p.skin = seg_skin(segs, TJ, 5)
    rng = m.rng
    with m.both():
        for i in range(6):
            dz = -0.05 + i * 0.02; L = 0.11 + 0.04 * math.sin(i * 1.3 + 0.5)
            m.use(skin, B['fingL']); m.tube([(1.02, 1.47, dz), (1.09, 1.47, dz * 1.3)], [0.011, 0.009], 6)
            m.use(skin, B['fing2L']); m.tube([(1.085, 1.47, dz * 1.3), (1.03 + L + 0.03, 1.465, dz * 1.6)], [0.009, 0.005], 6)
        m.use(skin, B['handL']); m.tube([(0.96, 1.465, 0.05), (1.0, 1.46, 0.1), (1.04, 1.455, 0.12)], [0.013, 0.01, 0.006], 6)
        m.use(skin, B['toeL'])
        for dz in (-0.04, 0, 0.04):
            m.tube([(0.27 + dz * 0.6, 0.04, 0.08), (0.27 + dz * 1.5, 0.02, 0.2)], [0.025, 0.012], 6)
    m.use(bone=B['head'])
    if not armored:
        for sx in (1, -1):
            m.ball((sx * 0.075, 1.70, 0.185), (0.055, 0.045, 0.035), 12, 8, r=(0, sx * 25, 0), mat='roe')
            for i in range(14):
                a, b = rng.uniform(-1, 1), rng.uniform(-1, 1)
                if a * a + b * b > 1: continue
                m.ball((sx * 0.078 + a * 0.045, 1.70 + b * 0.036, 0.212 - a * sx * 0.02 - (a * a + b * b) * 0.012), 0.011, 6, 4, mat='roe')
        for i in range(9):
            a = i / 9 * 6.28; o = np.array([math.cos(a) * 0.018, 1.655 + math.sin(a) * 0.012, 0.225])
            L = rng.uniform(0.06, 0.11)
            m.tube([o, o + [math.cos(a) * 0.01, -0.01, 0.03], o + [math.cos(a) * 0.02, -L * 0.6, 0.045], o + [math.cos(a) * 0.025, -L, 0.04]], [0.007, 0.007, 0.006, 0.003], 5, mat='tassel')
        m.torus((0, 1.535, 0.245), 0.035, 0.014, 14, 6, r=(80, 0, 0), mat='hide2')
        m.cyl((0, 1.535, 0.2), (0, 1.535, 0.252), 0.03, n=12, mat='maw')
        # dorsal ridges
        m.use('hide2', B['chest2'])
        for i in range(5):
            m.ball((0, 1.32 + i * 0.055, -0.2 - 0.02 * math.sin(i / 4 * 3)), (0.03, 0.03, 0.04), 8, 6)
    else:
        m.use(smooth=60)
        m.ball((0, 1.67, 0.06), (0.175, 0.185, 0.19), 18, 12, mat='tarmor')
        m.ball((0, 1.59, 0.15), (0.15, 0.13, 0.14), 14, 8, mat='tarmor')
        for sx in (1, -1):
            m.ball((sx * 0.085, 1.71, 0.215), (0.06, 0.045, 0.035), 12, 8, r=(0, sx * 25, 0), mat='visor')
            m.ball((sx * 0.09, 1.71, 0.24), (0.02, 0.015, 0.012), 8, 6, mat='glowO')
        m.cyl((0, 1.55, 0.24), (0, 1.54, 0.31), 0.05, 0.04, 12, mat='gun', bev=0.008)
        m.use('tarmor', B['chest2'])
        m.shell([(1.27, 0.2, 0.16), (1.33, 0.3, 0.225), (1.42, 0.345, 0.25), (1.5, 0.32, 0.235), (1.56, 0.24, 0.19)], 20, 2.2)
        for i in range(3):
            m.torus((0, 1.34 + i * 0.07, 0), 0.33 + 0.015 * (i == 1), 0.014, 24, 6, sc=(1, 0.73), mat='alien2')
        m.ball((0, 1.42, -0.24), (0.16, 0.16, 0.1), 14, 8, mat='alien')
        m.ball((0, 1.42, 0.25), (0.04, 0.04, 0.02), 10, 6, mat='glowO')
        m.use('alien', B['spine'])
        for i in range(3): m.torus((0, 1.12 + i * 0.045, 0), 0.065, 0.018, 14, 6)
        m.use('tarmor', B['hips'])
        m.tube(arc[3:14], [(a + 0.02, b + 0.02) for a, b in rad[3:14]], 12)
        with m.both():
            m.use('tarmor', B['uaL']); m.ball((0.33, 1.49, 0), (0.1, 0.08, 0.09), 12, 8); m.cyl((0.4, 1.47, 0), (0.56, 1.47, 0), 0.055, 0.045, 10)
            m.use('tarmor', B['faL']); m.cyl((0.64, 1.47, 0), (0.9, 1.47, 0), 0.05, 0.04, 10, bev=0.01)
            m.use('tarmor', B['thL']); m.cyl((0.27, 0.86, 0), (0.27, 0.6, 0), 0.075, 0.055, 10, bev=0.01)
            m.use('tarmor', B['shL']); m.cyl((0.27, 0.54, 0), (0.27, 0.16, -0.025), 0.055, 0.05, 10, bev=0.01)
            m.use('alien2', B['ftL']); m.ball((0.27, 0.06, 0.03), (0.075, 0.06, 0.13), 10, 6)
    m.mark('muzzle', (-1.05, 1.47, 0.05)); m.mark('eye', (0, 1.7, 0.22))
    return m


def tauran2():
    return tauran(True)


def custom(bones):
    """bones: [(name, parent, pos)]"""
    names = [b[0] for b in bones]
    Jc = np.array([b[2] for b in bones], float)
    return {'bones': names, 'par': [names.index(b[1]) if b[1] else -1 for b in bones], 'J': [round(float(v), 4) for v in Jc.ravel()]}, {n: i for i, n in enumerate(names)}, Jc


def grazer():
    """Three legs and one withered arm, shaggy dark green, no eyes, a mouth of flat black teeth."""
    R_, b, Jc = custom([('body', None, (0, 0.8, 0)), ('chest', 'body', (0, 0.9, 0.2)), ('head', 'chest', (0, 1.0, 0.5)),
                        ('legL', 'body', (0.36, 0.7, -0.25)), ('shinL', 'legL', (0.44, 0.38, -0.15)),
                        ('legR', 'body', (-0.36, 0.7, -0.25)), ('shinR', 'legR', (-0.44, 0.38, -0.15)),
                        ('legF', 'body', (0, 0.7, 0.3)), ('shinF', 'legF', (0, 0.38, 0.42)),
                        ('arm', 'chest', (0.25, 0.85, 0.5)), ('fore', 'arm', (0.3, 0.68, 0.68))])
    m = Model('grazer', size=1024, ao=0.4, bevel=0, scale=0.8, lod=0.3, rig=R_, views=[(0.6, 0.2, 1), (-0.7, 0.3, -1), (1, 0.1, 0)], bump=1.4, angle=70)
    m.use('fur', 0, smooth=180)
    m.ball((0, 0.85, -0.2), (0.58, 0.48, 0.6), 18, 12)
    m.ball((0, 0.98, 0.2), (0.52, 0.48, 0.5), 16, 10)
    m.ball((0, 1.05, 0.62), (0.3, 0.28, 0.3), 14, 10)
    m.ball((0, 0.98, 0.82), (0.19, 0.17, 0.18), 12, 8)
    segs = [(b['body'], (0, 0.85, -0.4), (0, 0.88, 0.0), 0.5), (b['chest'], (0, 0.98, 0.15), (0, 1.0, 0.35), 0.45), (b['head'], (0, 1.05, 0.68), (0, 0.98, 0.88), 0.26)]
    for n, s, e in (('legL', 'shinL', (0.46, 0.05, -0.22)), ('legR', 'shinR', (-0.46, 0.05, -0.22)), ('legF', 'shinF', (0, 0.05, 0.45))):
        a, c = Jc[b[n]], Jc[b[s]]
        m.tube([a, (a + c) / 2, c, (c + e) / 2, e], [0.24, 0.2, 0.16, 0.15, 0.16], 10)
        m.ball((e[0], 0.07, e[2] + 0.04), (0.17, 0.08, 0.2), 10, 6)
        segs += [(b[n], a + (c - a) * 0.5, c, 0.17), (b[s], c, np.array(e), 0.16)]
    p = m.fuse(0, 0.025, 4500, smooth=5, disp=0.09, dscale=0.1)
    p.skin = seg_skin(segs, Jc, 5)
    m.use('maw', b['head'])
    m.ball((0, 0.95, 0.975), (0.1, 0.06, 0.035), 14, 8)
    m.torus((0, 0.95, 0.985), 0.085, 0.02, 16, 6, r=(90, 0, 0), sc=(1.2, 0.7), mat='maw')
    for i in range(6):
        for sy in (1, -1):
            m.box((-0.06 + i * 0.024, 0.95 + sy * 0.03, 1.0), (0.02, 0.02, 0.02), 0.004, mat='teeth')
    m.use('fur2', b['arm']); m.tube([Jc[b['arm']], Jc[b['fore']]], [0.07, 0.045], 8)
    m.use('fur2', b['fore']); e = np.array([0.3, 0.52, 0.8]); m.tube([Jc[b['fore']], e], [0.045, 0.03], 8)
    for d in (-1, 0, 1): m.tube([e, e + [d * 0.04, -0.08, 0.04]], [0.016, 0.006], 5, mat='claw')
    rng = m.rng
    for i in range(150):
        a = rng.uniform(0, 6.28); h = rng.uniform(-0.5, 1.2)
        d = np.array([math.cos(a) * math.cos(h), math.sin(h), math.sin(a) * math.cos(h)])
        front = d[2] > 0.2
        c, r = (np.array([0, 0.98, 0.2]), np.array([0.5, 0.46, 0.48])) if front else (np.array([0, 0.85, -0.2]), np.array([0.56, 0.46, 0.58]))
        if front and d[2] > 0.75: continue
        o = c + d * r
        m.use('fur' if i % 3 else 'fur2', b['chest'] if front else b['body'], lod=i % 2 == 0)
        L = rng.uniform(0.14, 0.26); hd = np.array([d[0], 0, d[2]])
        m.tube([o - d * 0.06, o + hd * 0.04 - [0, L * 0.5, 0], o + hd * 0.05 - [0, L, 0]], [(0.06, 0.03), (0.045, 0.022), (0.006, 0.004)], 4, hint=tuple(hd + 1e-3))
    return m


def shark():
    """Twelve metres, razor tail, arm-length fangs, yellow eyes on stalks."""
    zs = [2.5, 1.0, -0.5, -2.0, -3.5, -5.0]
    bones = [('b0', None, (0, 0, 1.5)), ('jaw', 'b0', (0, -0.3, 3.2))] + [(f'b{i}', f'b{i - 1}', (0, 0, zs[i])) for i in range(1, 6)]
    R_, b, Jc = custom(bones)
    m = Model('shark', size=1024, ao=1.5, bevel=0, scale=4, lod=0.35, rig=R_, views=[(0.8, 0.3, 0.8), (-1, 0.2, -0.3), (0.2, 1, 0.3)], angle=70)
    m.use('shark', 0, smooth=180)
    prof = [(5.7, 0.6, 0.3, 0.4), (5.3, 1.15, 0.6, 0.45), (4.4, 1.5, 0.95, 0.4), (3.4, 1.65, 1.4, 0.1), (2.0, 1.65, 1.55, 0), (0.5, 1.45, 1.4, 0), (-1.2, 1.05, 1.1, 0), (-2.8, 0.65, 0.75, 0), (-4.2, 0.35, 0.48, 0), (-5.4, 0.16, 0.3, 0), (-6.0, 0.05, 0.15, 0)]
    m.shell([(z, rx, ry, 0, oy) for z, rx, ry, oy in prof], 20, 2.1, axis='z')
    for sx in (1, -1):
        m.tube([(sx * 1.1, -0.6, 1.6), (sx * 2.2, -1.0, 1.0), (sx * 3.2, -1.3, 0.0)], [(0.7, 0.14), (0.5, 0.09), (0.1, 0.03)], 8, hint=(0, 1, 0))
        m.tube([(sx * 0.7, -0.5, -1.6), (sx * 1.5, -0.9, -2.4)], [(0.35, 0.08), (0.08, 0.03)], 8, hint=(0, 1, 0))
        m.tube([(sx * 0.8, 0.7, 3.8), (sx * 1.5, 1.2, 4.0), (sx * 2.1, 1.5, 4.3)], [0.2, 0.13, 0.14], 8)
    m.tube([(0, 1.2, 1.0), (0, 2.2, 0.4), (0, 2.9, -0.5)], [(0.9, 0.16), (0.5, 0.1), (0.1, 0.03)], 8, hint=(1, 0, 0))
    for i in range(5):
        z = -0.8 - i * 0.8; hh = 1.1 - i * 0.14
        m.tube([(0, hh * 0.9, z), (0, hh + 0.5 - i * 0.05, z - 0.4)], [(0.3, 0.07), (0.05, 0.02)], 6, hint=(1, 0, 0))
    for sx in (1, -1):
        m.ball((sx * 0.9, 0.9, 3.9), (0.45, 0.35, 0.6), 10, 6)
        for i in range(4): m.ball((sx * 1.55, 0.1, 2.9 - i * 0.3), (0.12, 0.6, 0.1), 8, 6)
    p = m.fuse(0, 0.07, 6000, smooth=4, disp=0.08, dscale=0.6)
    skin = seg_skin([(b[f'b{i}'], (0, 0, zs[i] + (4 if i == 0 else 0)), (0, 0, zs[i + 1] if i < 5 else -7), 1.0) for i in range(6)], Jc, 3)
    def sk(V):
        Q = V.copy(); Q[:, 0] = 0; Q[:, 1] = 0
        return skin(Q)
    p.skin = sk
    # razor tail
    m.use('claw', b['b5'], smooth=30)
    m.prism([(-5.2, 0.2), (-6.3, 1.9), (-6.9, 2.3), (-6.4, 0.6), (-6.2, 0), (-6.4, -0.6), (-6.8, -1.8), (-6.2, -1.5), (-5.2, -0.2)], -0.03, 0.03, bev=0.02, axis='x')
    m.use(smooth=80)
    for sx in (1, -1):
        m.use('eyeY', 0); m.ball((sx * 2.2, 1.55, 4.35), 0.3, 14, 10)
        m.ball((sx * 2.33, 1.57, 4.58), (0.1, 0.2, 0.1), 8, 6, mat='teeth')
    # mouth
    m.use('maw', 0); m.ball((0, 0.0, 4.3), (1.2, 0.35, 1.2), 14, 8)
    m.use('shark', b['jaw'])
    m.shell([(3.0, 1.3, 0.6, 0, -0.65), (3.8, 1.35, 0.45, 0, -0.6), (4.7, 1.15, 0.33, 0, -0.5), (5.35, 0.75, 0.22, 0, -0.42), (5.6, 0.25, 0.1, 0, -0.4)], 16, 2.2, axis='z')
    m.ball((0, -0.25, 4.3), (1.1, 0.15, 1.1), 12, 6, mat='maw')
    rng = m.rng
    for i in range(22):
        a = math.radians(-100 + 200 * i / 21)
        x, z = math.sin(a) * 1.2, 4.2 + math.cos(a) * 1.3
        L = rng.uniform(0.35, 0.7) * (1.2 if i % 3 == 0 else 0.8)
        m.use('fang', 0); m.tube([(x, 0.15, z), (x * 1.02, 0.15 - L * 0.6, z + 0.03), (x * 0.98, 0.15 - L, z - 0.05)], [0.07, 0.045, 0.005], 6)
        a2 = a + 0.07; x2, z2 = math.sin(a2) * 1.12, 4.15 + math.cos(a2) * 1.25
        m.use('fang', b['jaw']); m.tube([(x2, -0.35, z2), (x2, -0.35 + L * 0.5, z2 + 0.02), (x2 * 0.97, -0.35 + L * 0.8, z2 - 0.04)], [0.06, 0.04, 0.005], 6)
    return m


def cat():
    R_, b, Jc = custom([('body', None, (0, 0.22, 0)), ('head', 'body', (0, 0.27, 0.17)), ('tail', 'body', (0, 0.24, -0.18))])
    m = Model('cat', size=256, ao=0.1, bevel=0, scale=0.5, rig=R_, cull=False)
    m.use('cat', 0, smooth=180)
    m.ball((0, 0.22, 0), (0.075, 0.08, 0.19), 12, 8)
    for sx in (1, -1):
        for z in (0.12, -0.13): m.tube([(sx * 0.04, 0.2, z), (sx * 0.04, 0.0, z + 0.01)], [0.028, 0.02], 6)
    m.tube([(0, 0.24, 0.12), (0, 0.29, 0.18)], 0.05, 8)
    m.fuse(0, 0.008, 900)
    m.use('cat', 1); s0 = len(m.parts)
    m.ball((0, 0.31, 0.21), (0.06, 0.055, 0.06), 12, 8); m.ball((0, 0.295, 0.26), (0.03, 0.022, 0.025), 8, 6)
    for sx in (1, -1): m.cyl((sx * 0.035, 0.35, 0.2), (sx * 0.045, 0.395, 0.2), 0.022, 0.003, 6)
    m.fuse(s0, 0.006, 500, smooth=2)
    for sx in (1, -1): m.ball((sx * 0.024, 0.318, 0.262), 0.009, 6, 4, mat='glowG')
    m.use('cat', 2); m.tube(spline([(0, 0.24, -0.17), (0, 0.3, -0.28), (0, 0.42, -0.3), (0.02, 0.48, -0.26)], 8), np.linspace(0.02, 0.014, 8), 6)
    return m
