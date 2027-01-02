"""Dragon. One model carries the iron collar of `chained` and the finery of `party` as optional parts."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beastkit import *
from bake import seam_split

HIDE, DARK, ROSE, BELLY, BELLY2, LIP, IVORY, HORN, WING, WING2 = '#7e3a46', '#4a2232', '#9a5258', '#c4a088', '#a47a6a', '#8e2c40', '#d6c4a6', '#4a2c30', '#6a3c42', '#8a5a50'
EYE = dict(iris='#7fa02a', iris2='#d8d848', pupil=0.36, slit=0.6, white='#b8b070', ring='#3a4a14', glow=0.12, shade=0.8)

# head space: origin between the eyes, about 3 m long at HS
O = A([0, 8.0, 6.8]); HS = 1.25
EC, ER = A([0.37, 0.06, 0.14]), 0.22
EF = unit([0.62, 0.08, 0.78])
NOS = A([0.225, -0.27, 2.0]); NOSR = (0.06, 0.12, 0.1); NOSROT = (-20, 40, -15)


def P(x, y, z): return O + A([x, y, z]) * HS
def Lh(V): return (np.asarray(V) - O) / HS


def head_sculpt(s):
    s.ell((0, 0.02, -0.3), (0.6, 0.52, 0.68), k=0.3)                                          # cranium
    s.ell((0, 0.12, 0.1), (0.36, 0.36, 0.45), k=0.25)                                         # forehead
    # snout and jaw as one tapering mass, centred near the mouth line
    s.loft([(0, -0.32, -0.1, 0.54, 0.55, 0.48), (0, -0.42, 0.5, 0.41, 0.52, 0.4), (0, -0.48, 1.0, 0.31, 0.42, 0.32),
            (0, -0.5, 1.45, 0.27, 0.36, 0.28), (0, -0.48, 1.8, 0.27, 0.34, 0.26)], front=(0, 1, 0), k=0.25, cap=(1, 0.8), e=2.3)
    s.tube([(0, 0.38, 0.15), (0, 0.2, 0.55), (0, 0.02, 1.0), (0, -0.1, 1.42), (0, -0.12, 1.72)], [0.13, 0.12, 0.11, 0.11, 0.12], k=0.16)   # bridge
    s.ell((0, -0.33, 1.8), (0.29, 0.25, 0.3), k=0.2)                                          # nose bulb
    s.ell((0, -0.67, 1.66), (0.24, 0.13, 0.34), k=0.15)                                        # chin
    def side(_):
        s.ell((0.42, -0.3, -0.15), (0.3, 0.36, 0.5), k=0.25)                                   # jaw hinge
        s.ell((0.4, -0.22, 0.22), (0.16, 0.13, 0.28), k=0.28)                                 # cheek
        s.tube([(0.1, 0.24, 0.4), (0.3, 0.38, 0.3), (0.5, 0.37, 0.08), (0.58, 0.26, -0.2)], [0.09, 0.12, 0.12, 0.1], k=0.18)   # brow
        s.ell((0.15, -0.27, 1.84), (0.15, 0.17, 0.2), k=0.14)                                  # nostril mound
    s.sym(side)
    s.sym(lambda _: s.ell(EC + EF * 0.22, (0.25, 0.22, 0.22), op='sub', k=0.12))
    s.sym(lambda _: s.ell(NOS, NOSR, R=NOSROT, op='sub', k=0.05))
    return s


NECK = spline(A([(0, 4.3, 2.3), (0, 5.0, 3.3), (0, 5.9, 4.0), (0, 6.8, 4.4), (0, 7.45, 5.0), P(0, -0.25, -0.75)]), n=8)
TAIL = spline(A([(0, 3.5, -3.4), (0, 3.0, -5.5), (0, 2.0, -8.0), (0, 1.1, -11), (0, 0.6, -14), (0, 0.35, -17.5)]), n=13)
Q = Quad(spine=[(0, 3.6, -2.3), (0, 3.65, -1.0), (0, 3.8, 0.3), (0, 4.0, 1.5)], neck=NECK[:-1], head=NECK[-1], tail=TAIL,
         front=[(1.05, 3.7, 1.6), (1.35, 2.3, 1.0), (1.3, 1.0, 1.6), (1.3, 0.35, 1.75), (1.3, 0.0, 2.3)],
         back=[(1.15, 3.4, -2.3), (1.55, 2.2, -1.2), (1.45, 1.1, -2.6), (1.45, 0.35, -2.3), (1.45, 0.0, -1.6)])
NR = np.linspace(1.05, 0.47 * HS, len(NECK))


def axis_pts():
    """Centre line from tail tip to head with radii (rx, up, down)."""
    t = np.linspace(0, 1, len(TAIL))
    tr = 1.1 * (1 - t) ** 1.15 + 0.05
    rows = [(*TAIL[i], tr[i] * 0.95, tr[i], tr[i] * 0.9) for i in range(len(TAIL) - 1, -1, -1)]
    rows += [(0, 3.55, -2.3, 1.4, 1.25, 1.4), (0, 3.5, -1.0, 1.65, 1.4, 1.8), (0, 3.65, 0.4, 1.6, 1.4, 1.8), (0, 3.95, 1.5, 1.35, 1.25, 1.5)]
    rows += [(*NECK[i], NR[i] * 0.95, NR[i], NR[i] * 1.05) for i in range(len(NECK))]
    return np.array(rows)


# toes: (spread, length) for front and back feet
TOES = {'f': [(-1.5, 0.75), (-0.5, 0.95), (0.5, 0.95), (1.5, 0.78)], 'b': [(-1, 0.95), (0, 1.15), (1, 0.95)]}


def toe(pre, i, ln):
    Lg = Q.front if pre == 'f' else Q.back; sp = 0.2 if pre == 'f' else 0.36
    a = Lg[3] + [i * sp * 0.55, -0.14, 0.25]; b = Lg[3] + [i * sp * 1.15, -0.22, ln]
    return a, b


def body_sculpt(legs=True):
    s = Sculpt(20, k=0.5)
    R = axis_pts()
    s.use('body')
    s.loft(R, front=(0, 1, -0.3), per=3)
    # shoulder blades and haunches
    s.sym(lambda _: (s.ell((0.9, 4.3, 1.3), (0.55, 0.6, 0.8), R=(-20, 0, 0), k=0.5), s.ell((0.95, 3.9, -2.2), (0.6, 0.7, 0.9), k=0.5)))
    if not legs: return s
    for S, k in (('L', 1), ('R', -1)):
        X = A([k, 1, 1]); f = Q.front * X; b = Q.back * X
        s.use('f' + S)
        s.ell(f[0] + [0, -0.1, 0], (0.55, 0.75, 0.7), k=0.5)
        s.cone(f[0], f[1], 0.5, 0.33, k=0.3, bulge=0.06); s.ell(f[1] + [0, 0, -0.1], 0.3, k=0.2)
        s.cone(f[1], f[2], 0.34, 0.22, k=0.2, bulge=0.06, pos=0.6); s.cone(f[2], f[3], 0.22, 0.22, k=0.15)
        s.ell(f[3] + [0, -0.13, 0.15], (0.34, 0.2, 0.4), k=0.18)
        for i, ln in TOES['f']:
            a, c = toe('f', i, ln); s.cone(a * X, c * X, 0.13, 0.1, k=0.06); s.ell(mix(a, c, 0.5) * X + [0, 0.03, 0], 0.125, k=0.05)
        s.use('b' + S)
        s.ell(mix(b[0], b[1], 0.4), (0.72, 1.25, 1.05), R=(-35, 0, 0), k=0.5)
        s.cone(b[1], b[2], 0.58, 0.32, k=0.3, bulge=0.08, pos=0.6); s.ell(b[2] + [0, 0, -0.08], 0.3, k=0.15); s.cone(b[2], b[3], 0.31, 0.28, k=0.15)
        s.ell(b[3] + [0, -0.12, 0.2], (0.44, 0.24, 0.55), k=0.2)
        for i, ln in TOES['b']:
            a, c = toe('b', i, ln); s.cone(a * X, c * X, 0.18, 0.13, k=0.08); s.ell(mix(a, c, 0.5) * X + [0, 0.03, 0], 0.17, k=0.06)
    return s


class Spine:
    """Dense centre line of the body, for laying out scales and plates."""
    def __init__(self):
        R = spline(axis_pts(), per=12); self.R = R; self.C = R[:, :3]
        self.T = unit(np.gradient(self.C, axis=0)); self.U = unit(np.cross(self.T, [1, 0, 0]))
        seg = np.linalg.norm(np.diff(self.C, axis=0), axis=1)
        self.L = np.concatenate([[0], np.cumsum(seg)])
        self.tree = cKDTree(self.C)
        # scale rows and plates shrink with the girth
        g = np.clip(R[1:, 3], 0.25, 2)
        self.rows = np.concatenate([[0], np.cumsum(seg / (0.55 + 0.45 * g))])
        self.plates = np.concatenate([[0], np.cumsum(seg / (0.18 + 0.3 * g))])

    def coords(self, V):
        _, i = self.tree.query(V)
        q = V - self.C[i]; along = (q * self.T[i]).sum(1); up = (q * self.U[i]).sum(1)
        r = np.where(up > 0, self.R[i, 4], self.R[i, 5])
        ang = np.arctan2(q[:, 0] / self.R[i, 3], up / r)
        return self.L[i] + along, ang, self.R[i, 3]

    def at(self, d):
        i = min(np.searchsorted(self.L, d), len(self.L) - 1); return self.C[i], self.T[i], self.U[i], self.R[i, 3:6]


def belly_edge(L):
    """Angle from the spine at which the belly plates begin."""
    return 2.05 + 0.1 * np.sin(L * 0.7)


# ------------------------------------------------------------------ face
def make_head(res=1.0):
    s = Sculpt(3.0, k=0.25); head_sculpt(s)
    nd = unit(NECK[-3] - NECK[-1]); h0 = (NECK[-1] - O) / HS
    s.cone((0, -0.15, -0.5), h0 + nd * 0.2, 0.48, 0.45, k=0.3)
    s.cone(h0 + nd * 0.2, h0 + nd * 1.0, 0.45, 0.36, k=0.1)
    E = Eye(EC, ER, fwd=EF, gaze=(0.36, 0.0, 0.93), w=1.0, top=0.46, bot=0.36, tilt=0.22, peak=-0.15, lid=0.16, reach=1.75, crease=1.0, lcrease=0.7, iris=0.78, almond=0.75, wide=1.3)
    seam = []
    for a in np.linspace(0, 1, 15):
        z = mix(1.75, 0.38, a); y = -0.55 + 0.02 * math.sin(a * 3.4) + 0.16 * sstep(0.5, 1.0, a)
        ang = min(a * 5, 1) * 1.55
        c = A([0, y, z]); d = unit([math.sin(ang), 0, math.cos(ang)])
        seam.append(s.hit(c + d * 2, -d, 2))
    seam[0][0] = 0
    M = Mouth(seam, (0, -0.3, -0.35), lip=(0.065, 0.07), full=(0.035, 0.035), reach3=(0.16, 0.17, 0.25), open=0.45, corner=0.25, cstart=0.6,
              inward=(0, 0, -1), up=(0, 1, 0), archw=0.18, archl=1.3, cavh=0.13, set=0.12, thick=0.06, under=0.6, archp=2.6, taper=3.5, unit=0.55,
              gape=(0.1, 0.15, 0.12), depth=2.0)
    lm = dict(brow_in=(0.14, 0.32, 0.5), brow_mid=(0.33, 0.46, 0.36), brow_out=(0.56, 0.38, 0.08), nose=(0, -0.3, 2.1), ala=(0.28, -0.27, 1.95), cheek=(0.58, -0.24, 0.3), chin=(0, -0.8, 1.6))
    lm = {k: s.proj(v, it=12) for k, v in lm.items()}
    lm['brow_r'] = 1.3
    return robust_head(s, E, M, size=2.6, res=res, lm=lm, margin=0.4, extra=[(0, 0.4, 0.4), (0.2, -0.1, 1.8)], front=(0, 0.4, 1), up=(0, 1, -0.6), nm=int(20 * res),
                       select=lambda V: V[:, 2] > -0.35, limit=lambda V: V[:, 2] > -0.5, cell=0.03, tris=int(7000 * res), free=True)


def ridge_w(q):
    """Half width of the plated strip down the bridge, in head units."""
    return np.interp(q, [-0.6, 0.0, 0.5, 1.2, 1.7, 2.1], [0.16, 0.14, 0.1, 0.13, 0.17, 0.12])


def jaw_line(z):
    """Height below which the underside of the jaw turns pale."""
    return np.interp(z, [-1.5, -0.5, 0.3, 1.0, 1.8], [-0.5, -0.62, -0.7, -0.71, -0.71])


def make_face(res=1.0):
    H = make_head(res)
    m = paint_face(H, HIDE, lip=LIP, lipw=1.0, blushw=0, lid='#8a3a8a', lidw=0.9, liner='#1a0a14', linerw=0.9, mat='satin', socket=0.1, var=0.05, mouth='#6a2428')
    N = H.normals()
    under = sstep(-0.3, -0.75, N[:, 1]) * (m['lip'] < 0.1) * (m['ft'] >= 0) * (H.dl < H.du)
    m.tint(BELLY, under * 0.9)
    m.tint(DARK, sstep(0.5, 1, N[:, 1]) * 0.3 * (m['ft'] >= 0) * (m['feat'] != 1))
    F = Face(H, gain=dict(smile=1.2, frown=1.3, upperUp=1.0, browUp=0.65, browDown=0.9, browIn=0.55, pucker=0.7, funnel=0.8, sneer=1.2))
    # tiled scales run back from the nose, fading round the eyes, lips, nostrils and under the jaw
    q = F.Vm; ax = np.interp(q[:, 2], [-1.5, 0, 1, 2], [-0.5, -0.25, -0.45, -0.45])
    th = np.arctan2(q[:, 0], q[:, 1] - ax); along = q[:, 2] - 0.5 * np.maximum(q[:, 0] - 0.2, 0)
    m.a['duv'] = np.stack([th * 0.55, -along], 1) * 1.6; m['auto'] = 0.0
    dn = np.linalg.norm(((q - NOS) @ rot(*NOSROT)) / NOSR, axis=1)
    rel = sstep(0.05, 0.2, H.de) * sstep(0.08, 0.2, F.dm) * sstep(1.4, 2.6, dn) * (1 - 0.85 * sstep(jaw_line(q[:, 2]) + 0.06, jaw_line(q[:, 2]) - 0.04, q[:, 1] - q[:, 0] * 0.1))
    rel = rel * (1 - 0.7 * sstep(ridge_w(q[:, 2]) + 0.04, ridge_w(q[:, 2]) - 0.02, q[:, 0]) * sstep(0.1, 0.5, N[:, 1]))
    m.a['sss'] = np.where(m['ft'] < 0, 1.0, 1 - rel * 0.7)
    m.a['mask'] = np.zeros(len(m))
    bare_teeth(F, up=0.2, down=0.1, reach=0.8, span=(0.35, 0.85), deep=(0.6, 1.0))
    broad_smile(F, 0.32, 0.14, 0.12, 1.2); broad_smile(F, -0.36, -0.05, 0.0, 1.1, 'frown')
    F.build()
    # the walls of a long mouth stretch evenly between the jaws
    wall = F.inner & (F.ft < -0.3)
    side = np.clip(0.5 - 0.5 * F.fu, 0, 1); jw0 = H.jw.copy()
    H.jw = np.where(wall, mix(jw0, side, sstep(0.3, 0.6, -F.ft) * (1 - sstep(0.6, 0.95, F.fa))), jw0)
    D = F.jaw(H.mouth.open); F.K['jawOpen'] = np.where(wall[:, None], D, F.K['jawOpen']); H.skin.k['jawOpen'] = F.K['jawOpen']
    fangs(F)
    tongue(F, col='#b04a5e', width=0.13, y=0.06)
    lashes(F, length=0.14, n=18, thick=0.011, curl=0.6, flare=0.8, col='#140a10')['mat'] = float(MAT['plain'])
    return F


def fangs(F):
    """Pointed teeth just inside the lips, with a longer canine on each side."""
    H = F.H; up = H.mup; rng = np.random.default_rng(3)
    S = H.seam3; sn = unit(H.sn - np.outer(H.sn @ up, up)); sn[0] = -H.inward
    for _ in range(4): sn[1:-1] = unit(sn[:-2] + sn[1:-1] * 2 + sn[2:])
    path = S - sn * 0.075; path[0] = S[0] + H.inward * 0.075; path[0, 0] = 0
    for _ in range(3): path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = lambda d: np.array([np.interp(d, L, path[:, c]) for c in range(3)])
    for row in (1, -1):
        parts, roots = [], []
        n = 12
        for i in range(n):
            u = (i + (0.5 if row > 0 else 1.0)) / n * 0.72; d = u * L[-1]
            p = at(d); t = unit(at(d + 0.03) - at(max(d - 0.03, 0))); o = unit(np.cross(up, t))
            if o @ (p - H.bagc) < 0: o = -o
            big = 1.5 if (row > 0 and i == 3) or (row < 0 and i == 2) else 1.0
            h = (0.1 + 0.035 * math.sin(u * 4)) * big * (1 if row > 0 else 0.75) * rng.uniform(0.9, 1.1) * (1 - 0.6 * u ** 2)
            r = 0.04 * (0.8 + 0.3 * big) * (1 - 0.3 * u)
            base = p - o * (0 if row > 0 else 0.035) + up * row * (0.07 if row > 0 else 0.05)
            tip = base - up * row * (h * 0.9 + 0.02 - 0.04 * u) - t * h * 0.15 - o * 0.01
            C = np.array([base, mix(base, tip, 0.5) + t * h * 0.05, tip])
            tm = sweep(C, [r, r * 0.7, r * 0.08], 7, caps=(False, 0.5)).paint('#ece0c4', 'teeth')
            tm.tint('#b89a70', (1 - tm['t']) * 0.6); tm.a['ao'] = (0.6 + 0.4 * tm['t']) * (1 - 0.4 * u)
            for _ in range(8):
                if H.sc.d(tm.v).max() < -0.03: break
                tm.v -= o * 0.015
            tm.v[:, 0] = np.maximum(tm.v[:, 0], 0)
            parts.append(tm); roots.append(tm.v[:7].mean(0))
        R = np.array([[0, *roots[0][1:]], *roots])
        g = sweep(R, 0.035, 6, up=up, caps=(False, True)).paint('#8a3a44', 'mouth'); g['ao'] = 0.6; parts.append(g)
        F.ride(join(parts).both(), 0.0 if row > 0 else 1.0)


def pebble(V, f, seed=0.0):
    """Rounded cellular scales: height 0..1 and a per-cell random value."""
    c = cells(V * f + seed)
    e = c[:, 1] - c[:, 0]
    return np.sqrt(np.clip(e / 0.7, 0, 1)), c[:, 2]


def face_painter(H):
    E = H.eye; Fm = E.F
    def paint(T):
        q = Lh(T.P); N = T.N; qs = q.copy(); qs[:, 0] = np.abs(qs[:, 0])
        ft, fa = T['ft'], T['fa']; de, dm = T['de'], T['dm']
        iseye, ismouth = T['iseye'] > 0.5, T['ismouth'] > 0.5
        nz = noise(q * 2.5, 3); fine = noise(q * 14, 2)
        col = np.tile(hexc(HIDE), (len(q), 1)) * (1 + 0.08 * nz)[:, None]
        def t(c, w): col[:] = col + (hexc(c) - col) * np.clip(w, 0, 1)[:, None]
        t(ROSE, sstep(0.6, 1.8, q[:, 2]) * 0.5 + 0.3 * sstep(0, 0.5, nz))
        t(DARK, sstep(0.1, 0.5, q[:, 1] + q[:, 2] * 0.25) * sstep(0.0, 0.8, N[:, 1]) * 0.45)
        # underside of the jaw, bounded by a smooth line rather than the mesh normals
        line = jaw_line(q[:, 2])
        under = sstep(line + 0.04, line - 0.06, q[:, 1] + nz * 0.03 - qs[:, 0] * 0.1) * sstep(0.06, 0.16, dm)
        t(BELLY, under * 0.95)
        # scales: fine on the snout, larger over the cheeks and crown
        big = sstep(0.35, 0.65, sstep(0.9, 0.1, q[:, 2]) + nz * 0.3)
        h1, i1 = pebble(q * [1, 1.2, 0.85], 13); h2, i2 = pebble(q * [1, 1.15, 0.8], 8, 5.0)
        h = mix(h1, h2, big); ident = np.where(big > 0.5, i2, i1)
        # plated strip down the bridge
        w = ridge_w(q[:, 2]); along = q[:, 2] - q[:, 1] * 0.6
        top = sstep(0.1, 0.5, N[:, 1]) * sstep(-0.4, -0.3, q[:, 1]) + sstep(1.85, 2.0, q[:, 2]) * sstep(-0.45, -0.35, q[:, 1])
        strip = sstep(w + 0.02, w - 0.02, qs[:, 0] + fine * 0.01) * np.clip(top, 0, 1)
        ph = (along * 6.5 + 0.25 * (qs[:, 0] / w) ** 2) % 1
        plate = sstep(0.0, 0.25, ph) * sstep(1.0, 0.85, ph) * (0.6 + 0.4 * ph) * sstep(w, w * 0.5, qs[:, 0])
        h = mix(h, 0.3 + 0.7 * plate, strip)
        t(ROSE, strip * 0.3)
        # soft folds under the chin
        fold = 0.5 + 0.5 * np.sin(q[:, 2] * 18 + qs[:, 0] * 4)
        h = mix(h, 0.55 + 0.25 * fold, under)
        # relief fades round the eyes and lips and over the smooth cheeks of the snout
        rel = sstep(0.03, 0.15, de) * sstep(0.07, 0.18, dm)
        smoothz = sstep(0.7, 1.3, q[:, 2]) * sstep(-0.15, -0.35, q[:, 1])
        rel = rel * (1 - 0.6 * smoothz * (1 - strip))
        amp = mix(0.003, 0.005, big) * (1 - strip) + 0.016 * strip
        col *= (1 + (h - 0.65) * 0.12 * rel + (ident - 0.5) * 0.08 * rel * (1 - strip))[:, None]
        t(DARK, (1 - h) ** 2.5 * (0.15 + 0.4 * strip) * rel)
        T.h += (h - 0.5) * amp * rel * HS
        T.rough += (0.5 - h) * 0.15 * rel
        # nostrils
        qn = (qs - NOS) @ rot(*NOSROT); dn = np.linalg.norm(qn / NOSR, axis=1)
        t('#2a0c14', sstep(1.35, 0.9, dn) * 0.95); T.h += 0.01 * np.exp(-((dn - 1.6) / 0.3) ** 2)
        # eyeshadow sweeping up and out
        rel_e = (qs - E.c) @ Fm; yaw = np.arctan2(rel_e[:, 0], rel_e[:, 2]); pit = np.arctan2(rel_e[:, 1], np.hypot(rel_e[:, 0], rel_e[:, 2]))
        u = np.clip(yaw / E.w, -1.3, 1.4); above = pit - E.mid(np.clip(u, -1, 1))
        near = np.linalg.norm(qs - E.c, axis=1) < E.r * 3
        sh = sstep(-0.05, 0.15, above) * (1 - sstep(0.06, 0.2 + 0.06 * np.clip(u, 0, 1), de)) * near * sstep(-1.3, -0.8, u)
        t('#7c3a86', sh * 0.8); t('#a0489a', sh * sstep(0.12, 0.03, de) * 0.4)
        T.rough -= sh * 0.1
        t(DARK, np.exp(-(de / 0.08) ** 2) * (above < 0) * near * 0.35)
        # liner with a flick at the outer corner
        ln = sstep(0.035 + 0.02 * np.clip(u, 0, 1), 0.012, de) * np.where(above > -0.05, 1.0, 0.45) * near
        flick = sstep(0.12, 0.03, np.abs(above - (u - 1) * 0.5)) * sstep(0.9, 1.0, u) * sstep(1.4, 1.15, u) * near
        t('#1a0a12', np.maximum(ln, flick) * 0.95)
        # lips
        lip = np.where(ismouth, 1 - sstep(0.7, 1.1, ft), 0) * (1 - 0.7 * sstep(0.5, 1.0, fa))
        t(LIP, lip * 0.95); t('#c04a58', lip * np.exp(-((ft - 0.5) / 0.25) ** 2) * 0.35)
        T.rough -= lip * 0.2
        t('#3a1018', sstep(0.025, 0.0, dm) * 0.7)
        T.col = col
        inner = ismouth & (ft < 0); ti = sstep(0.05, 0.35, -ft) * inner
        T.tint(hexc('#7a2a30') * (1 - 0.65 * sstep(0.4, 1.0, -ft))[:, None], ti); T.h *= 1 - ti
        T.tint('#3a1a24', (iseye & (ft < -0.1)) * 0.9)
    return paint


# ------------------------------------------------------------------ horns and spikes
def horn(path, r, col=IVORY, n=8, rows=10, root=0.7, flat=1.0, rings=0.05, mat='horn', up=(0, 1, 0)):
    C = resample(spline(A(path), per=6), rows); t = np.linspace(0, 1, rows)
    rr = r * (1 - t) ** 0.85 + r * 0.02
    m = sweep(C, rr, n, up=up, ry=rr * flat, shape=(lambda th, tt: 1 + rings * np.sin(tt * 45)) if rings else None, caps=(False, 0.5))
    m.paint(col, mat); m.tint(hexc(col) * 0.5, (1 - m['t']) ** 2.5 * root)
    m.a['ao'] = 0.6 + 0.4 * sstep(0, 0.3, m['t'])
    return m


def spike(base, d, L, r, col=IVORY, bend=(0, 0, 0), **kw):
    base, d, bend = A(base), unit(d), A(bend)
    return horn([base - d * L * 0.15, base + d * L * 0.5 + bend * 0.3, base + d * L + bend], r, col, **kw)


def head_gear(sc):
    on = lambda p: sc.proj(A(p), -0.03, it=12)
    out = []
    # dark swept horns
    b = on((0.3, 0.45, -0.3))
    out.append(horn([b - [0, 0.1, -0.05], b + [0.1, 0.22, -0.4], b + [0.22, 0.36, -0.95], b + [0.3, 0.4, -1.45], b + [0.32, 0.36, -1.85]], 0.15, HORN, n=10, rows=16, rings=0.06))
    b2 = on((0.48, 0.3, -0.45))
    out.append(horn([b2, b2 + [0.2, 0.14, -0.4], b2 + [0.36, 0.2, -0.85], b2 + [0.45, 0.18, -1.2]], 0.1, HORN, n=8, rows=12, rings=0.06))
    gear = join(out); gear.tint('#8a6a64', sstep(0.4, 1.0, gear['t']) * 0.6)
    crest = []
    for i, z in enumerate((-0.1, -0.4, -0.7)):
        c = on((0, 0.6 - i * 0.08, z)); crest.append(spike(c, (0, 0.7, -1), 0.28, 0.09, DARK, rows=6, flat=0.6, rings=0, up=(1, 0, 0)))
    # ivory spikes fanning back from the cheek
    fan = []
    for p, d, L, r in (((0.62, 0.08, -0.42), (0.6, 0.2, -1), 0.85, 0.09), ((0.68, -0.2, -0.4), (0.7, -0.1, -1), 1.05, 0.1),
                       ((0.64, -0.45, -0.3), (0.65, -0.4, -0.9), 0.9, 0.09), ((0.52, -0.62, -0.1), (0.5, -0.7, -0.8), 0.6, 0.07)):
        fan.append(spike(on(p), d, L, r, bend=(0, 0.03, -0.08), rows=8, rings=0.03))
    return join([gear.both(), *crest]), join(fan)


# ------------------------------------------------------------------ wings (left, spread in the bind pose)
W0, W1, W2 = A([0.9, 4.9, 1.0]), A([3.6, 6.3, 0.2]), A([6.6, 7.0, 1.4])
FING = [A([11.5, 7.2, 0.6]), A([10.6, 6.4, -2.6]), A([8.4, 5.6, -4.6]), A([5.6, 5.0, -5.0])]
WROOT = A([1.0, 4.6, -2.2])


def membrane(G, U, Vv):
    g = grid(G, uv=np.stack([G[..., 0], G[..., 2]], -1) * 0.5).paint(WING, 'membrane')
    if g.n[:, 1].mean() < 0: g.flip()
    u, v = U.ravel(), Vv.ravel(); mid = np.sin(np.pi * u) ** 0.7
    g.tint(WING2, mid * sstep(0.0, 0.6, v) * 0.8); g.tint(DARK, np.clip((1 - mid) ** 2 * 0.6 + (1 - sstep(0, 0.3, v)) * 0.4, 0, 1))
    g.shade(1 + 0.1 * noise(g.v * 0.8, 2))
    g.a['sss'] = 0.25 + 0.75 * mid * sstep(0.0, 0.4, v)
    g.a['ao'] = 0.7 + 0.3 * mid
    return g


def wing(M, res=1.0):
    bones, mem = [], []
    for S, k in (('L', 1), ('R', -1)):
        X = A([k, 1, 1])
        M.bone('w1' + S, W0 * X, 'chest'); M.bone('w2' + S, W1 * X, 'w1' + S); M.bone('w3' + S, W2 * X, 'w2' + S)
        for i, f in enumerate(FING):
            M.bone(f'wf{i}a{S}', W2 * X, 'w3' + S); M.bone(f'wf{i}b{S}', mix(W2, f, 0.5) * X, f'wf{i}a{S}')
    M.meta['wing'] = dict(tips=[f.tolist() for f in FING], root=WROOT.tolist())
    C = resample(spline([W0 - [0.4, 0.5, 0], W0, mix(W0, W1, 0.5), W1, mix(W1, W2, 0.5), W2], per=5), 24)
    tt = np.linspace(0, 1, 24)
    arm = sweep(C, np.interp(tt, [0, 0.15, 0.4, 0.55, 0.7, 1], [0.4, 0.36, 0.27, 0.25, 0.22, 0.15]), 12).paint(HIDE, 'scale')
    arm.a['duv'] *= 1.6; arm.tint(DARK, sstep(0, 1, arm.n[:, 1]) * 0.4)
    chain_w(arm, ['w1L', 'w2L'], [W0, W1, W2], root='chest'); bones.append(arm)
    bones.append(ball(W1, 0.27, 10).paint(HIDE, 'scale').bind({'w1L': 0.5, 'w2L': 0.5}))
    bones.append(ball(W2, 0.22, 10).paint(HIDE, 'scale').bind('w3L'))
    bones.append(horn([W2, W2 + [0.1, 0.45, 0.5], W2 + [0.0, 0.5, 1.0]], 0.12, rows=8).bind('w3L'))
    def fpath(i, t):
        f = FING[i]; mid = mix(W2, f, 0.5) + [0, 0.25, 0.2]
        t = np.asarray(t)[..., None]; return (1 - t) ** 2 * W2 + 2 * t * (1 - t) * (2 * mid - (W2 + f) / 2) + t ** 2 * f
    def fw(m, i, t, w=1.0):
        b = sstep(0.35, 0.65, t); m.w[f'wf{i}aL'] = m.w.get(f'wf{i}aL', 0) + (1 - b) * w; m.w[f'wf{i}bL'] = m.w.get(f'wf{i}bL', 0) + b * w
    for i in range(4):
        t = np.linspace(0, 1, 16); r = (0.13 * (1 - t) + 0.025) * (1 + 0.35 * np.exp(-((t - 0.5) / 0.05) ** 2))
        m = sweep(fpath(i, t), r, 7).paint(mix(hexc(HIDE), hexc(DARK), 0.5), 'scale'); m.a['duv'] *= 2.5; fw(m, i, m['t']); bones.append(m)
    nu, nv = int(10 * res) + 4, int(12 * res) + 4
    for i in range(3):
        u = np.linspace(0, 1, nu); v = np.linspace(0.02, 1, nv)
        U, Vv = np.meshgrid(u, v, indexing='ij')
        vv = Vv * (1 - 0.2 * np.sin(np.pi * U) ** 0.8)
        G = mix(fpath(i, vv), fpath(i + 1, vv), U[..., None]); G[..., 1] -= 0.35 * np.sin(np.pi * U) * Vv
        g = membrane(G, U, Vv); fw(g, i, vv.ravel(), 1 - U.ravel()); fw(g, i + 1, vv.ravel(), U.ravel()); mem.append(g)
    # inner panel from the last finger to the body, hanging off the arm
    def inner_lead(t):
        t = np.asarray(t)[..., None]
        return np.where(t < 0.5, mix(W2, W1, t * 2), mix(W1, W0, t * 2 - 1))
    u = np.linspace(0, 1, 18); v = np.linspace(0, 1, 14); U, Vv = np.meshgrid(u, v, indexing='ij')
    lead = inner_lead(U); trail = mix(FING[3], WROOT, U[..., None]); trail = mix(trail, lead, (0.2 * np.sin(np.pi * U))[..., None])
    G = mix(lead, trail, Vv[..., None]); G = np.where((U < 1e-6)[..., None], fpath(3, Vv), G); G[..., 1] -= 0.3 * np.sin(np.pi * U) * np.sin(np.pi * Vv)
    g = membrane(G, U, Vv)
    uu, vv = U.ravel(), Vv.ravel()
    f_w = (1 - sstep(0.0, 0.7, uu)) * sstep(0.0, 0.3, vv); fw(g, 3, vv, f_w)
    rest = 1 - f_w; bodyw = sstep(0.6, 1.0, uu); a2 = 1 - sstep(0.35, 0.65, uu)
    g.w['chest'] = rest * bodyw * 0.6; g.w['spine1'] = rest * bodyw * 0.4; g.w['w2L'] = rest * (1 - bodyw) * a2; g.w['w1L'] = rest * (1 - bodyw) * (1 - a2)
    mem.append(g)
    # leading web between shoulder and wrist
    u = np.linspace(0.05, 0.95, 10); v = np.linspace(0, 1, 5); U, Vv = np.meshgrid(u, v, indexing='ij')
    back = np.where((U < 0.5)[..., None], mix(W0, W1, U[..., None] * 2), mix(W1, W2, U[..., None] * 2 - 1))
    front = mix(W0, W2, U[..., None]); front = mix(front, back, 0.35 * np.sin(np.pi * U)[..., None])
    g = membrane(mix(back, front, Vv[..., None]), U, Vv * 0.6); uu = U.ravel()
    a2 = sstep(0.3, 0.7, uu); g.w['w1L'] = 1 - a2; g.w['w2L'] = a2; mem.append(g)
    return join(bones).both(), join(mem).both()


# ------------------------------------------------------------------ body paint
def body_painter(SP):
    def paint(T):
        V, N = T.P, T.N; L, ang, rad = SP.coords(V); a = np.abs(ang); limb = T['limb']
        nz = noise(V * 0.45, 3); nz2 = noise(V * 1.6 + 4, 2)
        col = np.tile(hexc(HIDE), (len(V), 1)) * (1 + 0.1 * nz + 0.05 * nz2)[:, None]
        def t(c, w): col[:] = col + (hexc(c) - col) * np.clip(w, 0, 1)[:, None]
        core = 1 - sstep(0.3, 0.7, limb)
        t(ROSE, sstep(0.8, 1.9, a) * 0.55 * core)
        t(DARK, sstep(1.1, 0.1, a + nz * 0.3) * 0.7 * core)
        # faint banding across the back and tail
        band = sstep(0.3, 0.9, np.sin(L * 2.6 + nz * 2.5)) * sstep(1.8, 0.6, a) * core
        t(DARK, band * 0.35)
        # limbs: darker outside and toward the feet, warmer inside
        sx = np.sign(V[:, 0]); inside = sstep(0.1, 0.8, -N[:, 0] * sx)
        t(DARK, (sstep(1.6, 0.2, V[:, 1]) * 0.45 + sstep(0.3, 1, N[:, 0] * sx) * 0.2) * limb)
        t(BELLY2, inside * limb * 0.45 * sstep(0.8, 2.0, V[:, 1]))
        # belly
        edge = belly_edge(L) + nz2 * 0.05
        bel = sstep(edge - 0.06, edge + 0.06, a) * core
        t(BELLY2, sstep(edge - 0.4, edge, a) * 0.5 * core)
        t(BELLY, bel)
        t(BELLY2, bel * (sstep(2.9, edge, a) * 0.6 + 0.2 * nz))
        pl = np.interp(L, SP.L, SP.plates) + 0.5 * ((math.pi - a) / 1.1) ** 2; ph = pl % 1
        prof = sstep(0.0, 0.7, ph) * sstep(1.0, 0.88, ph)
        crev = (1 - sstep(0.0, 0.3, ph)) * bel + sstep(0.9, 1.0, ph) * bel
        t('#7a5048', np.clip(crev, 0, 1) * 0.55)
        T.h += (prof - 0.5) * 0.045 * bel * np.clip(rad, 0.4, 1.5)
        # broad mottling of larger scutes along the back
        h, ident = pebble(V * [1, 1, 0.8], 3.2)
        bk = sstep(1.5, 0.5, a) * core * sstep(0.3, 0.7, rad)
        col *= (1 + (ident - 0.5) * 0.12 * bk)[:, None]
        T.h += (h - 0.5) * 0.04 * bk + nz * 0.015
        T.col = col
        T.rough += nz2 * 0.06
    return paint


def split_classes(m, uvs, mats, period):
    """Give each triangle one surface class and one continuous set of detail coordinates."""
    cls = m['cls']; fc = cls[m.f]
    k = np.where((fc[:, 0] == fc[:, 1]) | (fc[:, 0] == fc[:, 2]), fc[:, 0], fc[:, 1])
    out = []
    for c in range(len(uvs)):
        p = m.copy(); p.a['duv'] = uvs[c]; p['mat'] = float(MAT[mats[c]]); p = p.sub(k == c)
        if c == 0: p = seam_split(p, period)
        out.append(p)
    return join(out)


def build(look='plain', res=1.0):
    M = Model('dragon'); Q.rig(M)
    SP = Spine(); s = body_sculpt()
    body = s.mesh(0.075, int(26000 * res))
    body.v[:, 1] = np.maximum(body.v[:, 1], 0)
    Q.weigh(body, s, soft=0.35, it=10, head_len=1.5)
    N = s.n(body.v, 0.05); body.a['n'] = N
    L, ang, rad = SP.coords(body.v)
    limb = s.mask(body.v, 'fL', 'fR', 'bL', 'bR', soft=0.3)
    body.paint(HIDE, 'scale'); body['limb'] = limb
    body.a['ao'] = 0.4 + 0.6 * s.ao(body.v, N, 2.0)
    a = np.abs(ang)
    isl = limb >= 0.5
    body.a['sss'] = sstep(belly_edge(L) - 0.15, belly_edge(L) + 0.1, a) * (1 - sstep(0.3, 0.7, limb))
    body.a['mask'] = (sstep(1.9, 2.3, a) * (1 - limb) * sstep(0.5, 3.0, body.v[:, 2])).astype(float)
    # hide rows run from head to tail; plates are counted along the spine
    rows = np.interp(L, SP.L, SP.rows)
    around = (ang % TAU) / TAU * 8.0
    uv_h = np.stack([around, -rows], 1)
    # limbs: rows run downward
    Vm = body.v.copy(); Vm[:, 0] = np.abs(Vm[:, 0])
    uv_l = np.stack([(Vm[:, 2] + Vm[:, 0] * 0.8) * 1.1, -Vm[:, 1] * 1.2], 1)
    body['auto'] = 0.0; body['cls'] = isl * 1.0
    skin = body.copy()
    body = split_classes(body, [uv_h, uv_l], ['scale', 'scale'], 8.0)

    atlas = Atlas(2048)
    body = atlas.add(unwrap(body), body_painter(SP), 1.0, ('limb',), 'body')
    parts = []

    # dorsal spines
    sp = []; d = 1.2
    while d < SP.L[-1] - 1.0:
        c, t, u, r = SP.at(d); d += 0.35 + r[1] * 0.45
        if -1.9 < c[2] < 2.3 and c[1] < 4.5: continue           # keep the saddle clear
        h = 0.12 + r[1] * 0.36; b = s.proj(c + u * r[1], -h * 0.15, it=10)
        sp.append(horn([b, b + u * h * 0.6 - t * h * 0.25, b + u * h - t * h * 0.75], h * 0.42, '#6a2c3a', n=6, rows=6, flat=0.5, rings=0, up=(1, 0, 0)))
    tipc, t0 = SP.C[0], SP.T[0]
    sp.append(horn([tipc + t0 * 0.8, tipc, tipc - t0 * 0.9], 0.16, DARK, n=8, rows=8, flat=0.5, rings=0))
    sp = join(sp); sp.tint('#a8606a', sstep(0.5, 1, sp['t']) * 0.5)
    axial = only_bones(skin, Q.sn + Q.nn + Q.tn + ['head'])
    parts.append(weigh_like(sp, axial, 4))

    # claws
    for pre, r in (('f', 0.09), ('b', 0.12)):
        for i, ln in TOES[pre]:
            a0, c = toe(pre, i, ln); d = unit((c - a0) * [1, 0, 1])
            parts.append(horn([c - d * 0.1, c + d * r * 2.2 + [0, 0.02, 0], c + d * r * 4 + [0, -0.12, 0]], r, rows=6, rings=0).bind(f'{pre}4L').both())

    # head
    F = make_face(res); H = F.H
    sk = H.skin; n0 = len(sk)
    fm, ey, tf = mount_head(F, O, HS, None, lambda V: sstep(0.9 * HS, -0.1, (V - NECK[-1]) @ unit(NECK[-3] - NECK[-1])), EYE, 28)
    w = fm.w['head']; fm.w = {'head': w, Q.nn[-1]: (1 - w) * 0.5, Q.nn[-2]: (1 - w) * 0.5}
    isf = (fm.f < n0).all(1)
    fskin, rest = fm.sub(isf), fm.sub(~isf)
    fskin.a.update(ft=sk['ft'], fa=sk['fa'], de=np.minimum(H.de, 2.0), dm=np.minimum(F.dm, 2.0), iseye=(sk['feat'] == 1) * 1.0, ismouth=(sk['feat'] == 2) * 1.0)
    fskin = atlas.add(unwrap(fskin), face_painter(H), 3.2, ('ft', 'fa', 'de', 'dm', 'iseye', 'ismouth'), 'face')
    M.meta['atlas'] = atlas.bake(out_file('beasts', 'dragon'), q=84, nq=82)
    c = tf(H.eye.c)
    M.bone('jaw', tf(H.mouth.hinge), 'head'); M.bone('eyeL', c, 'head'); M.bone('eyeR', c * [-1, 1, 1], 'head')
    M.add(merge([fskin, rest]), 'face', 'face', lods=(0.45, 0.18), lids=F.lids); M.add(ey, 'eye', 'eyes', lods=(0.5, 0.25))
    M.meta['eye'] = EYE; M.meta['eyeR'] = H.eye.r * HS
    gear, fan = head_gear(H.sc)
    parts.append(gear.tf(None, O, HS).bind('head'))
    parts.append(add_ears(M, fan.tf(None, O, HS), np.array([P(0.55, -0.2, -0.3), P(1.2, -0.2, -0.9)]), bones=1, up=(0, 0.15, 0.1), down=(0, -0.25, -0.1), spring=False))

    wb, wm = wing(M, res); parts.append(wb)
    M.add(merge([body, *parts]), 'body', 'body')
    M.add(merge([wm]), 'body', 'wings', double=True, lods=(0.5, 0.25))

    core = body_sculpt(False)
    neck = Axis(core, NECK, up=(0, 0.5, -1), far=3.0)
    M.add(merge(chained(M, neck, axial)), 'body', 'chained', tag='chained', opt=True)
    M.add(merge(party(neck, axial, H.sc)), 'body', 'party', tag='party', opt=True)

    top = lambda z: s.hit((0, 12, z), (0, -1, 0), 12)
    M.socket('mouth', 'head', P(0, -0.55, 1.9)); M.socket('head', 'head', P(0, 0.7, -0.2))
    M.socket('seat', 'spine2', top(0.9) - [0, 0.1, 0]); M.socket('seat2', 'spine1', top(-1.0) - [0, 0.1, 0]); M.socket('back', 'spine1', top(0.0))
    M.socket('handR', 'f4R', Q.front[3] * [-1, 1, 1] + [0, -0.3, 0.5]); M.socket('handL', 'f4L', Q.front[3] + [0, -0.3, 0.5])
    M.meta.update(height=9, headR=1.5, faceR=2.4, faceAt=P(0, -0.15, 0.6), span=22, spanZ=-3, bounds=1.6, eyeMax=[0.4, 0.3])
    M.meta['look'] = dict(scatter=[1.0, 0.45, 0.45], detail=0.5, blush=[1.3, 0.6, 0.7])
    M.meta['classes'] = {
        'scale': {'layer': 'hide', 'mode': 10, 'scale': 1.0, 'bump': 0.8, 'alb': 0.25, 'rough': 0.45, 'sss': 0.35, 'sheen': 0.15},
        'satin': {'layer': 'hide', 'mode': 11, 'scale': 1.0, 'bump': 0.7, 'alb': 0.18, 'rough': 0.48, 'sss': 0.4, 'sheen': 0.15},
        'membrane': {'mode': 12, 'scale': 1.2, 'bump': 0.6, 'alb': 0.25, 'rough': 0.6},
        'horn': {'scale': 3, 'rough': 0.4}, 'metal': {'scale': 1.5, 'rough': 0.45, 'metal': 0.8},
        'teeth': {'fill': 0.4}}
    return M


# ------------------------------------------------------------------ costumes
IRON, IRON2 = '#55565c', '#7a7a80'


def link(c, d, side, L=0.5, W=0.3, r=0.06):
    """One oval chain link centred at c, long axis d."""
    d = unit(d); side = unit(side - d * (side @ d))
    a = np.linspace(0, TAU, 12, endpoint=False) + TAU / 24
    x = np.cos(a); y = np.sin(a)
    C = c + np.outer(np.sign(x) * (L - W) / 2 + x * W / 2, d) + np.outer(y * W / 2, side)
    return sweep(C, r, 5, closed=True, up=np.cross(d, side)).paint(IRON, 'metal')


def chained(M, neck, axial):
    """A riveted iron collar at the base of the neck with a length of heavy chain hanging from it."""
    s0 = 0.2; hw = 0.28 / neck.L
    G = neck.patch(s0 - hw, s0 + hw, 0, TAU, rows=5, cols=48, off=lambda t, u: 0.16 + 0.03 * np.sin(np.pi * t), closed=True, soft=2.0)
    out = [slab(sheet_mesh(G, neck.C, True, IRON, 'metal'), 0.14)]
    for e in (s0 - hw, s0 + hw):
        a = np.arange(48) / 48 * TAU; C, D = neck.point(np.full(48, e), a, 0.17); out.append(sweep(C, 0.06, 6, closed=True).paint(IRON2, 'metal'))
    a = (np.arange(16) + 0.5) / 16 * TAU; C, D = neck.point(np.full(16, s0), a, 0.2)
    for i in range(16):
        if i % 4 == 0: out.append(spike(C[i], D[i], 0.35, 0.11, IRON2, n=6, rows=4, rings=0, mat='metal'))
        else: out.append(ball(C[i], (0.08, 0.08, 0.06), 8, 4, R=look(D[i])).paint(IRON2, 'metal'))
    # shackle under the throat
    p, d = neck.point(s0, math.pi, 0.2)
    out.append(rbox(p + d * 0.05, (0.25, 0.25, 0.12), 0.04, R=look(d)).paint(IRON, 'metal'))
    ring_c = p + d * 0.35
    out.append(link(ring_c, d, A([1, 0, 0]), 0.6, 0.5, 0.08))
    collar = join(out); wear(collar, 0.2, k=4); collar.tint('#6a4030', sstep(0.1, 0.5, noise(collar.v * 3, 2)) * 0.5)
    c0 = neck.at(s0)[0]; rigid_like(collar, axial, c0 + [1.0, 0, 0])
    par = max(collar.w, key=lambda b: collar.w[b][0])
    M.socket('collar', par, ring_c)
    # hanging chain on a spring
    n = 9; pitch = 0.36; start = ring_c + [0, -0.2, 0]
    pts = np.array([start + [0, -i * pitch, 0.02 * i] for i in range(n + 1)])
    links = [link(mix(pts[i], pts[i + 1], 0.5), pts[i + 1] - pts[i], A([1, 0, 0]) if i % 2 else A([0, 0, 1])) for i in range(n)]
    names = M.chain('chain', par, pts[::3], stiff=0.04, drag=0.08, grav=1.5, limit=1.2, r=0.2, gscale=1.5)
    for i, l in enumerate(links): l.bind(names[min(i // 3, len(names) - 1)])
    M.meta['colliders'] = [dict(bone='chest', a=(0, 3.6, 1.2), b=(0, 3.4, 2.0), r=1.5)]
    return [collar, join(links)]


def party(neck, axial, hsc):
    """Wedding finery: a garland round the neck, a crown of flowers and a string of pearls."""
    rng = np.random.default_rng(5); cols = ['#f4ece0', '#f0a8b8', '#f2c850', '#d070a0', '#faf6f0', '#e88a70']
    out = []; n = 30; a = np.arange(n) / n * TAU
    ss = 0.3 - 0.12 * (0.5 - 0.5 * np.cos(a))
    C, D = neck.point(ss, a, 0.12)
    out.append(sweep(C, 0.08, 6, closed=True).paint('#3a5226', 'plain'))
    for i in range(n):
        t = unit(C[(i + 1) % n] - C[i - 1])
        out.append(flower(C[i] + D[i] * 0.12, unit(D[i] + rng.normal(0, 0.25, 3)), rng.uniform(0.4, 0.52), cols[i % 6], petals=7, seed=i))
        out.append(flower(C[i] + D[i] * 0.08 + t * 0.2 + [0, 0.22 * (1 if i % 2 else -1), 0], unit(D[i] + rng.normal(0, 0.3, 3)), 0.26, cols[(i + 3) % 6], petals=5, seed=100 + i))
        out.append(leaf(C[i], unit(t + D[i] * 0.4 + [0, -0.6, 0]), D[i], 0.7)); out.append(leaf(C[i], unit(-t + D[i] * 0.4 + [0, 0.6, 0]), D[i], 0.6, '#5a8a34'))
    # pearls higher on the neck
    k = 30; b = np.arange(k) / k * TAU; C2, D2 = neck.point(0.62 - 0.1 * (0.5 - 0.5 * np.cos(b)), b, 0.08)
    for i in range(k): out.append(ball(C2[i], 0.1, 8, 5).paint('#f2ece4', 'gloss'))
    g = weigh_like(join(out), axial, 6)
    # flower crown between the horns
    cr = []
    for i, x in enumerate(np.linspace(-0.5, 0.5, 7)):
        p = hsc.proj(A([x, 0.6, -0.05 - abs(x) * 0.5]), 0.06, it=12); nn = hsc.n(p)
        cr.append(flower(p, nn, 0.24 if i % 2 == 0 else 0.19, cols[i % 6], petals=7, seed=40 + i))
        cr.append(leaf(p, unit([x, 0.3, 1]), nn, 0.3))
    return [g, join(cr).tf(None, O, HS).bind('head')]


if __name__ == '__main__':
    if 'face' in sys.argv:
        F = make_face(); g, f = head_gear(F.H.sc)
        face_sheet(F, '/tmp/cast/out/drf.png', (0, -0.1, 0.6), 9, yaw=40, extra=[g, f.both()], eye={k: v for k, v in EYE.items() if k not in ('glow', 'shade')})
    else: run(build, 'beasts', '', ['dragon'])
