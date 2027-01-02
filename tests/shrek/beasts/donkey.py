"""Donkey. One model carries the wedding finery of the `party` costume as optional parts."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beastkit import *
from face import gauss

COAT, PALE, DARK, MANE, MANE2, MUZ = '#58504a', '#a39a90', '#3a3430', '#1c1715', '#332b27', '#9a8e8a'
O = A([0, 1.25, 0.50]); K = 1.22      # head origin between the eyes, and head scale


def P(x, y, z): return O + A([x, y, z]) * K
def Lh(V): return (np.asarray(V) - O) / K

EYE_C, EYE_R = A([0.05, 0.006, 0.036]), 0.0355
EYE_F = unit([0.5, 0.03, 0.86])
NOS = A([0.046, -0.122, 0.262])       # nostril
# a comma: a round opening low and inward, curling up and out into a slit
NOSTRIL = A([(0.039, -0.134, 0.27), (0.048, -0.134, 0.265), (0.055, -0.127, 0.258), (0.057, -0.117, 0.251), (0.055, -0.108, 0.244)])
NOSTRIL_R = A([0.0062, 0.0058, 0.0045, 0.0032, 0.002])
AX = unit([0, -0.62, 0.78])           # down the face


def head_sculpt(s):
    with s.at(O, s=K):
        s.ell((0, 0.008, -0.035), (0.092, 0.094, 0.1), k=0.04)                                 # cranium
        s.ell((0, 0.032, 0.02), (0.074, 0.062, 0.062), k=0.04)                                 # forehead
        s.loft([(0, 0.0, -0.01, 0.082, 0.07, 0.08), (0, -0.05, 0.075, 0.066, 0.064, 0.09), (0, -0.095, 0.145, 0.062, 0.066, 0.09), (0, -0.128, 0.2, 0.068, 0.066, 0.08)], front=(0, 1, 0.7), k=0.04)
        s.ell((0, -0.134, 0.212), (0.073, 0.068, 0.072), R=(25, 0, 0), k=0.04)                 # muzzle
        s.ell((0, -0.176, 0.208), (0.066, 0.04, 0.064), R=(20, 0, 0), k=0.03)                  # upper lip
        s.ell((0, -0.222, 0.18), (0.056, 0.036, 0.06), R=(20, 0, 0), k=0.03)                 # chin
        s.cone((0, -0.208, 0.155), (0, -0.14, 0.0), 0.044, 0.066, k=0.04)
        def side(_):
            s.ell((0.046, -0.09, -0.015), (0.054, 0.085, 0.085), k=0.04)                       # jowl
            s.ell((0.06, -0.078, 0.062), (0.032, 0.036, 0.042), k=0.03)                        # cheek
            s.tube([(0.02, 0.048, 0.074), (0.05, 0.056, 0.062), (0.082, 0.044, 0.022)], [0.015, 0.019, 0.014], k=0.028)   # brow
            s.ell(NOS + [0.0, 0.0, -0.012], (0.024, 0.03, 0.028), R=(-30, 0, 0), k=0.022)      # nostril wing
        s.sym(side)
        s.sym(lambda _: s.ell(EYE_C + EYE_F * 0.034, (0.037, 0.035, 0.034), op='sub', k=0.02))
        s.sym(lambda _: s.tube(NOSTRIL + [0.004, 0.002, 0.01], NOSTRIL_R * 1.2, op='sub', k=0.008))


Q = Quad(spine=[(0, 0.76, -0.30), (0, 0.75, -0.11), (0, 0.745, 0.07), (0, 0.77, 0.23)],
         neck=[(0, 0.86, 0.33), (0, 0.97, 0.385), (0, 1.07, 0.415)], head=P(0, -0.06, -0.06),
         tail=[(0, 0.84, -0.44), (0, 0.78, -0.53), (0, 0.67, -0.575), (0, 0.55, -0.59), (0, 0.43, -0.59)],
         front=[(0.12, 0.71, 0.23), (0.125, 0.53, 0.21), (0.12, 0.30, 0.23), (0.12, 0.10, 0.23), (0.12, 0.0, 0.27)],
         back=[(0.13, 0.73, -0.30), (0.14, 0.53, -0.22), (0.13, 0.33, -0.36), (0.125, 0.10, -0.335), (0.125, 0.0, -0.295)])

BARREL = [(0, 0.78, -0.41, 0.10, 0.10, 0.10), (0, 0.755, -0.31, 0.185, 0.17, 0.19), (0, 0.715, -0.10, 0.225, 0.19, 0.265), (0, 0.72, 0.10, 0.21, 0.195, 0.25),
          (0, 0.755, 0.24, 0.168, 0.18, 0.21), (0, 0.785, 0.33, 0.105, 0.125, 0.135)]
NECK = [(0, 0.79, 0.24, 0.15, 0.16, 0.16), (0, 0.93, 0.355, 0.122, 0.13, 0.13), (0, 1.05, 0.405, 0.102, 0.115, 0.105), (*P(0, -0.05, -0.06), 0.088, 0.095, 0.085)]


def body_sculpt(legs=True, head=True):
    s = Sculpt(1.6, k=0.06)
    s.use('body'); s.loft(BARREL, front=(0, 1, 0), per=5)
    s.use('neck'); s.loft(NECK, front=(0, 0.3, -1), k=0.07)
    if legs:
        for S, k in (('L', 1), ('R', -1)):
            f = Q.front * [k, 1, 1]; b = Q.back * [k, 1, 1]
            s.use('f' + S)
            s.ell(f[0] + [0, -0.03, 0], (0.075, 0.14, 0.105), R=(-15, 0, 0), k=0.06)
            s.cone(f[0], f[1], 0.08, 0.064, k=0.04); s.cone(f[1], f[2], 0.064, 0.043, k=0.03, bulge=0.006); s.ell(f[2], (0.045, 0.048, 0.047), k=0.025)
            s.cone(f[2], f[3], 0.038, 0.036, k=0.02); s.ell(f[3], 0.042, k=0.02); s.cone(f[3], f[3] + [0, -0.05, 0.015], 0.034, 0.039, k=0.01)
            s.use('b' + S)
            s.ell(mix(b[0], b[1], 0.35) + [0, 0, -0.03], (0.09, 0.17, 0.15), R=(-15, 0, 0), k=0.07)
            s.cone(b[1], b[2], 0.092, 0.047, k=0.04); s.ell(b[2] + [0, 0, -0.01], (0.043, 0.052, 0.052), k=0.025)
            s.cone(b[2], b[3], 0.04, 0.037, k=0.02); s.ell(b[3], 0.043, k=0.02); s.cone(b[3], b[3] + [0, -0.05, 0.015], 0.034, 0.04, k=0.01)
    if head: s.use('head'); head_sculpt(s)
    return s


# ------------------------------------------------------------------ coat
def along(V):
    """Distance down the face from the eyes, in head units."""
    return Lh(V) @ AX


def headness(V):
    q = Lh(V); return sstep(-0.2, -0.1, q[:, 2]) * sstep(-0.34, -0.27, q[:, 1] - np.maximum(q[:, 2], 0) * -0.3) * (V[:, 1] > 0.85)


def muzzle(V):
    q = Lh(V); a = along(V)
    # the pale runs further up the bridge than along the cheeks
    bridge = sstep(0.06, 0.015, np.abs(q[:, 0])) * sstep(-0.12, -0.04, q[:, 1] + q[:, 2] * 0.5)
    return sstep(0.13, 0.25, a + 0.25 * np.maximum(-(q[:, 1] + 0.2), 0) + 0.05 * bridge) * headness(V)


def coat(V, N):
    """Base colour of the coat at points V."""
    col = np.tile(hexc(COAT), (len(V), 1)) * (1 + 0.04 * noise(V * 6, 3) + 0.02 * noise(V * 20, 2))[:, None]
    t = lambda c, w: col.__iadd__((hexc(c) - col) * np.clip(w, 0, 1)[:, None])
    wob = 0.035 * noise(V * 14 + 3, 2)
    hd = headness(V)
    t(DARK, sstep(0.2, 1.0, N[:, 1] + wob) * sstep(0.8, 0.92, V[:, 1]) * 0.55 * (1 - hd * 0.5))
    # dorsal stripe and shoulder cross
    t(DARK, sstep(0.05, 0.015, np.abs(V[:, 0]) + wob * 0.2) * sstep(0.84, 0.9, V[:, 1]) * (V[:, 2] < 0.32) * 0.6)
    t(DARK, sstep(0.05, 0.02, np.abs(V[:, 2] - 0.2) + wob * 0.3) * sstep(0.72, 0.86, V[:, 1]) * 0.35)
    belly = sstep(-0.1, -0.75, N[:, 1] + wob * 2) * sstep(0.40, 0.5, V[:, 1]) * sstep(0.5, 0.35, np.abs(V[:, 2]))
    chest = sstep(0.2, 0.85, N[:, 2]) * sstep(0.12, 0.03, np.abs(V[:, 0]) + wob * 0.4) * sstep(0.55, 0.7, V[:, 1]) * sstep(1.1, 0.98, V[:, 1]) * (V[:, 2] > 0.2)
    inner = sstep(0.2, 0.8, -N[:, 0] * np.sign(V[:, 0])) * sstep(0.6, 0.45, V[:, 1]) * 0.55
    t(PALE, (belly + chest * 0.9 + inner) * 0.85)
    t(DARK, sstep(0.32, 0.1, V[:, 1] + wob) * 0.4)
    # faint leg bars
    t(DARK, (0.5 + 0.5 * np.sin(V[:, 1] * 90 + wob * 30)) * sstep(0.2, 0.28, V[:, 1]) * sstep(0.45, 0.36, V[:, 1]) * 0.12)
    return col


def make_head(s, base, res=1.0):
    E = Eye(P(*EYE_C), EYE_R * K, fwd=EYE_F, gaze=(0.3, 0, 0.95), w=1.0, top=0.5, bot=0.46, tilt=0.08, peak=-0.2, lid=0.14, reach=1.7, crease=0.9, iris=0.6, almond=0.7, wide=1.3)
    c = A([0, -0.186, 0.162]); seam = []
    for a in np.linspace(0, 1.65, 9):
        u = a / 1.65
        d = unit([math.sin(a), -0.22 + 0.3 * u ** 1.8, math.cos(a)])
        o = c + A([0, 0.006 * u, -0.035 * a])
        seam.append(s.hit(P(*o) + d * 0.35, -d, 0.35))
    seam[0][0] = 0
    M = Mouth(seam, P(0, -0.085, -0.03), lip=(0.011 * K, 0.011 * K), full=(0.003 * K, 0.002 * K), reach3=(0.05 * K, 0.045 * K, 0.055 * K), open=0.48, corner=0.3, cstart=0.45,
              inward=(0, 0.3, -1), archw=0.05 * K, archl=0.12 * K, cavh=0.04 * K, set=0.011 * K, thick=0.01 * K, under=0.14, archp=2.8, unit=0.085 * K)
    lm = dict(brow_in=P(0.022, 0.046, 0.08), brow_mid=P(0.052, 0.058, 0.066), brow_out=P(0.086, 0.046, 0.026), nose=P(0, -0.1, 0.27), ala=P(*NOS),
              cheek=P(0.078, -0.092, 0.072), chin=P(0, -0.245, 0.185))
    lm = {k: s.proj(v, it=12) for k, v in lm.items()}
    return robust_head(s, E, M, size=0.46, res=res, base=base, lm=lm, margin=0.075, extra=[P(0, 0.08, 0.05), P(0, -0.255, 0.145), P(0.03, -0.12, 0.27)], front=(0, 0.35, 1), up=(0, 1, -0.6),
                       limit=lambda V: (V[:, 2] > O[2] - 0.08) & (V[:, 1] > O[1] - 0.37))


def brow_curve(H):
    lm = H.lm; return H.sc.proj(resample(spline(np.array([lm['brow_in'], lm['brow_mid'], lm['brow_out']]), per=8), 16), it=10)


def painter(H):
    B = brow_curve(H); E = H.eye
    NC = H.sc.proj(resample(spline(NOSTRIL * K + O, per=6), 24), it=12)
    def paint(T):
        V, N = T.P, T.N; q = Lh(V); qs = q.copy(); qs[:, 0] = np.abs(qs[:, 0])
        hd = headness(V); muz = muzzle(V)
        # fur streaks: down the legs and neck, back along the barrel, back along the face
        f = min(260, 0.4 / T.texel)
        vert = noise(V * [f, f * 0.12, f], 2); horiz = noise(V * [f, f * 0.8, f * 0.12] + 9, 2)
        qa = np.stack([q[:, 0], q @ np.cross([1, 0, 0], AX), q @ AX], 1) * K
        face_s = noise(qa * [f, f, f * 0.15] + 4, 2)
        w_h = sstep(0.45, 0.6, V[:, 1]) * sstep(0.35, 0.2, V[:, 2])
        st = mix(mix(vert, horiz, w_h), face_s, hd)
        clump = noise(V * 45 + 2, 2)
        col = coat(V, N)
        def t(c, w): col[:] = col + (hexc(c) - col) * np.clip(w, 0, 1)[:, None]
        mz = np.clip(muz + st * 0.25 * (muz > 0.02) * (muz < 0.98), 0, 1)
        t(MUZ, mz * 0.88)
        # warmer, darker toward the nose tip
        t('#80706e', sstep(0.25, 0.33, along(V)) * hd * 0.5)
        de = T['de'] / K
        t(PALE, np.exp(-(de / 0.024) ** 2) * 0.7 * (1 + st * 0.3))
        t('#5e524e', np.exp(-(de / 0.008) ** 2) * 0.6)
        t('#241c1a', sstep(0.005, 0.0005, de) * np.where(T['fu'] > 0, 0.95, 0.5))
        # nostrils
        dn = np.full(len(V), 9.0); Qs = V.copy(); Qs[:, 0] = np.abs(Qs[:, 0])
        nn = np.where(np.linalg.norm(Qs - NC[10], axis=1) < 0.07)[0]
        if len(nn):
            d, u = line_dist(Qs[nn], NC); dn[nn] = d / (np.interp(u, np.linspace(0, 1, 5), NOSTRIL_R) * K)
        t('#6e5e5c', sstep(3.0, 1.2, dn) * 0.4)
        t('#3a2e2e', sstep(1.4, 0.7, dn) * 0.88)
        # freckles on the muzzle
        cl = cells(V * 160); t('#7a6460', sstep(0.25, 0.12, cl[:, 0]) * (cl[:, 2] > 0.6) * mz * 0.35)
        # lips
        dm = T['dm'] / K
        t('#5a4846', sstep(0.012, 0.0, dm) * 0.6)
        # soft dark brows
        near = np.where(np.linalg.norm(Qs - B[8], axis=1) < 0.08)[0]
        if len(near):
            d, u = line_dist(Qs[near], B); w = 0.012 * K * np.interp(u, [0, 0.3, 1], [1.1, 1.0, 0.45])
            bw = sstep(w * 1.8, w * 0.2, d + st[near] * 0.004) * 0.55 * sstep(1.0, 0.7, u)
            col[near] += (hexc('#2e2826') - col[near]) * bw[:, None]
        # dark under the mane
        fur = 1 - mz * 0.75
        T.col = col * (1 + (0.1 * st + 0.03 * clump) * fur)[:, None]
        T.h += (st * 0.001 + clump * 0.0005) * fur
        T.h += noise(V * 300, 1) * 0.00015 * mz
        T.h += 0.0025 * np.exp(-((dn - 2.0) / 0.7) ** 2) - 0.004 * sstep(1.6, 0.4, dn)
        T.rough += -0.22 * mz - 0.2 * sstep(1.5, 0.8, dn)
        # inside the mouth and lids
        ft = T['ft']; inner = (T['ismouth'] > 0.5) & (ft < 0)
        ti = sstep(0.05, 0.4, -ft) * inner
        T.tint(hexc('#5a2626') * (1 - 0.6 * sstep(0.4, 1.0, -ft))[:, None], ti); T.h *= 1 - ti
        T.tint('#4a3a36', ((T['iseye'] > 0.5) & (ft < -0.1)) * 0.8)
    return paint


def build_face(res=1.0):
    s = body_sculpt()
    base = s.mesh(0.007, int(16000 * res))
    H = make_head(s, (base.v, base.f), res)
    m = H.skin; N = H.normals()
    paint_face(H, COAT, lip=COAT, lipw=0, blushw=0, liner='#2a201c', linerw=0.8, mat='fur', socket=0.1, var=0)
    inner = (m['feat'] == 2) & (m['ft'] < -0.3)
    mz = muzzle(m.v)
    m.a['col'] = np.where(inner[:, None], m.a['col'], mix(coat(m.v, N), hexc(MUZ), mz[:, None]))
    # fur length for the shells
    hd = headness(m.v)
    q = Lh(m.v); chin = sstep(-0.225, -0.25, q[:, 1]) * sstep(0.08, 0.14, q[:, 2]) * hd
    fl = np.maximum(1 - sstep(0.1, 0.6, mz), chin * 2.2) * sstep(0.008, 0.03, H.de) * sstep(0.01, 0.04, np.minimum(H.du, H.dl)) * (m['ft'] >= 0)
    fl = fl * (1 - 0.6 * hd * (1 - chin)) * (0.45 + 0.55 * sstep(0.1, 0.4, m.v[:, 1]))
    fl = fl * (1 + 0.3 * sstep(0, -0.8, N[:, 1]) * (m.v[:, 1] > 0.4))
    m.a['sss'] = np.clip(fl * 0.6, 0, 1)
    m.a['duv'] = np.stack([m.v[:, 0] + 0.6 * m.v[:, 1] * 0.5, -m.v[:, 2] - m.v[:, 1]], 1); m['auto'] = 0.0
    F = Face(H, gain=dict(smile=1.1, pucker=0.55, funnel=0.6, roll=0.6, frown=1.0, browUp=1.0, browDown=1.1, browIn=1.15, upperUp=1.0, lowerDown=1.0, stretch=1.0, cheek=1.0, squint=1.0, sneer=1.2, mouthL=1.4))
    bare_teeth(F, up=0.28, down=0.15, span=(0.35, 0.85)); broad_smile(F, 0.24, 0.16, 0.1); broad_smile(F, -0.42, -0.06, 0.0, 1.1, 'frown')
    F.build()
    chompers(F, np.array([0.026, 0.024, 0.021, 0.019, 0.018, 0.017]) * K, 0.03 * K, 0.014 * K, drop=0.25, lower=0.75, lback=0.006 * K, clear=0.002 * K, col='#e6dcc2', gap=0.1, gum='#7a3c3e')
    # when the lips gather, the teeth draw back behind them
    for p in F.parts[:2]:
        for k in ('pucker', 'funnel'): p.k[k] = np.tile(H.inward * 0.012 * K, (len(p), 1))
    tongue(F, col='#8a4850', y=H.cavh * 0.85, back=F.u * 0.5)
    return s, H, F


def hoof(p, r=0.05):
    m = lathe([(0, 0), (r, 0), (r * 1.03, 0.008), (r * 0.88, 0.05), (r * 0.82, 0.064), (0, 0.068)], 16, sz=1.1)
    m.v[:, 2] -= m.v[:, 1] * 0.2
    m.paint('#3a332e', 'horn'); m.shade(0.8 + 0.4 * sstep(0, 0.06, m.v[:, 1]))
    return m.tf(t=p)


def ear_mesh():
    base = P(0.048, 0.06, -0.06); d = unit((0.36, 1, -0.1)); L_, W = 0.31, 0.056; face = (0.4, 0, 1)
    prof = lambda t: (0.5 + 0.5 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.75) ** 0.6) * (1 - 0.75 * t ** 5)
    ear, C = leaf_ear(base, d, L_, W, COAT, '#857870', n=16, rows=14, face=face, cup=0.6, th=0.013, mat='fur', prof=prof, bend=(0.025, 0, -0.01))
    f = unit(A(face) - d * (A(face) @ d)); x = np.cross(d, f)
    a = np.linspace(0, TAU, 16, endpoint=False); cx, cy = np.cos(a), np.sin(a)
    rim = np.concatenate([np.tile(sstep(0.7, 0.98, np.abs(cx)), 14), [1.0]])
    ear.tint(DARK, np.clip(rim * 0.6 * sstep(0.2, 0.6, ear['t']) + sstep(0.75, 1.0, ear['t']) * 0.8, 0, 1))
    front = np.concatenate([np.tile(sstep(0.0, 0.6, cy) * (1 - sstep(0.6, 0.95, np.abs(cx))), 14), [0]])
    ear.a['sss'] = 0.3 * (1 - front)
    return ear, C


def build(look='plain', res=1.1):
    M = Model('donkey'); Q.rig(M)
    s, H, F = build_face(res)
    skin = H.skin
    Q.weigh(skin, s, soft=0.035, it=8, head_dir=(0, -0.4, 1))
    # soft brows of fur cards riding the skin
    B = brow_curve(H); BN = s.n(B, 0.006); rng = np.random.default_rng(4); paths, ups = [], []
    for i in range(30):
        u = rng.uniform(0, 0.85); j = min(int(u * 15), 14); T_ = unit(B[j + 1] - B[j]); S_ = unit(np.cross(BN[j], T_))
        if S_[1] < 0: S_ = -S_
        p = B[j] + S_ * rng.uniform(-0.008, 0.005); d = unit(T_ + S_ * (0.35 - 0.4 * u + rng.uniform(-0.15, 0.15)))
        l = rng.uniform(0.014, 0.022)
        paths.append([s.proj(p, 0.001), s.proj(p + d * l * 0.5, 0.004), s.proj(p + d * l, 0.004)]); ups.append(BN[j])
    bc = tufts(paths, 0.006, '#3a3330', '#463e3a', 'brow', ups, rows=3, ao=(0.9, 1)).both()
    F.follow(bc, k=4); F.parts.pop(); bc.bind('head')

    body = split_face(M, F, dict(iris='#4e3c30', iris2='#80684e', pupil=0.48, white='#e8e0d6'), rigid=lambda V: sstep(O[2] - 0.03, O[2] + 0.06, V[:, 2]) * (V[:, 1] > 0.88), n_eye=28)
    atlas = Atlas(2048)
    fskin, rest, body = bake_face(atlas, M, F, body, painter(H), 2.2, 1.0)
    finish_bake(atlas, M, out_file('beasts', 'donkey'), fskin, rest, q=82, nq=80, nsize=1024)
    parts = [body]; cards = []

    ear, C = ear_mesh()
    parts.append(add_ears(M, ear, C, bones=3, up=(0.1, 0, 0.25), down=(-0.75, 0, -0.6), stiff=0.3))

    core = body_sculpt(legs=False, head=False)
    neck = Axis(core, [r[:3] for r in NECK], up=(0, 0.3, -1), far=0.4)
    axial = only_bones(skin, Q.sn + Q.nn + ['head'])

    # mane: a short scruffy crest from between the ears down the neck
    top = [s.hit(P(0, 0.0, z) + [0, 0.4, 0], (0, -1, 0), 0.5) for z in (0.0, -0.04, -0.08)]
    crest = [top[0], top[1], top[2]] + [neck.point(u, 0.0)[0] for u in np.linspace(0.95, 0.15, 12)]
    crest = resample(spline(np.array(crest), per=4), 40); CN = s.n(crest, 0.01); CT = unit(np.gradient(crest, axis=0))
    solid, paths, ups = [], [], []
    for i in range(260):
        u = rng.uniform(0, 1) ** 1.2; j = min(int(u * 39), 39); p = crest[j] + [rng.normal(0, 0.012), 0, 0]; n = CN[j]
        l = (0.075 - 0.03 * u) * rng.uniform(0.8, 1.2)
        d = unit(n + CT[j] * (0.5 + 0.4 * u) + [rng.normal(0, 0.25), 0.2, 0])
        pth = [p - n * 0.01, p + d * l * 0.55, p + d * l + CT[j] * l * 0.4 + [rng.normal(0, 0.01), -0.008, 0]]
        if i % 6 == 0: solid.append(lock([pth[0], mix(pth[0], pth[1], 0.8), mix(pth[1], pth[2], 0.3)], 0.012, 0.6, n=5, rows=5, col=hexc(MANE) * rng.uniform(0.9, 1.3), up=(1, 0, 0), taper=(1, 0.9, 0.1)))
        paths.append(pth); ups.append(unit([1, rng.normal(0, 0.5), rng.normal(0, 0.6)]))
    # forelock tumbling over the forehead
    for i in range(130):
        x = rng.normal(0, 0.014); r0 = s.hit(P(x, 0.0, rng.uniform(-0.06, -0.005)) + [0, 0.4, 0], (0, -1, 0), 0.5)
        tipp = s.proj(P(x * 1.2 + rng.normal(0, 0.008), 0.075, 0.035 + rng.uniform(0.0, 0.035)), rng.uniform(0.006, 0.016))
        mid = mix(r0, tipp, 0.45) + [rng.normal(0, 0.008), 0.028 + rng.uniform(0, 0.025), 0.005]
        pth = [r0 - [0, 0.005, 0], mid, tipp]
        if i % 20 == 0: solid.append(lock([pth[0], mid - [0, 0.02, 0], mix(mid, tipp, 0.4) - [0, 0.015, 0]], 0.012, 0.6, n=5, rows=5, col=MANE, up=(0, 1, 0.5), taper=(1, 0.9, 0.1)))
        paths.append(pth); ups.append(unit([rng.normal(0, 0.7), 1, 0.6]))
    parts.append(weigh_like(join(solid), axial, 4))
    cards.append(weigh_like(tufts(paths, 0.015, MANE, MANE2, 'lock', ups, rows=5, seed=5, ao=(0.8, 1), taper=(0.9, 1.0, 0.45)), axial, 4))

    # tail with a dark switch
    T = resample(spline(Q.tail, per=5), 14); tt = np.linspace(0, 1, 14)
    tail = sweep(T, 0.03 - 0.016 * tt, 8).paint(COAT, 'fur'); tail['sss'] = 0.6; tl = [tail]; paths, ups = [], []
    for i in range(36):
        a = rng.uniform(0, TAU); st = T[rng.integers(7, 12)]; d = A([math.cos(a), 0, math.sin(a)])
        pth = [st, st + d * 0.03 + [0, -0.1, 0], st + d * 0.035 + [0, -0.2 - rng.uniform(0, 0.07), 0]]
        if i % 3 == 0: tl.append(lock(pth, 0.018, 0.6, n=5, rows=6, col=MANE, up=d))
        paths.append(pth); ups.append(d)
    tl = join(tl); chain_w(tl, Q.tn, Q.tail, root='hips'); parts.append(tl)
    tc = tufts(paths, 0.02, MANE, MANE2, 'lock', ups, rows=6, seed=8); chain_w(tc, Q.tn, Q.tail, root='hips'); cards.append(tc)

    for pre, L_ in (('f', Q.front), ('b', Q.back)):
        h = hoof(A([L_[4][0], 0, L_[3][2] + 0.02])); h.bind(f'{pre}4L'); parts.append(h.both())

    M.add(merge(parts), 'body', 'body', lock=True)
    M.add(merge(cards), 'cards', 'cards', lods=(0.5, 0.25))
    M.add(merge([bc]), 'soft', 'brows', lods=(), near=True)
    M.add(merge(party(s, neck, axial)), 'body', 'party', tag='party', opt=True)
    M.socket('mouth', 'head', H.seam3[0] + [0, -0.01, -0.02]); M.socket('head', 'head', P(0, 0.11, -0.02))
    M.socket('seat', 'spine1', (0, 0.91, -0.06)); M.socket('seat2', 'hips', (0, 0.92, -0.28)); M.socket('back', 'spine2', (0, 0.92, 0.05))
    M.meta.update(height=1.45, headR=0.2, faceR=0.28, faceAt=P(0, -0.07, 0.08), span=1.9, eyeMax=[0.4, 0.3], mouthGain=1.1)
    M.meta['fur'] = dict(len=0.016, density=520, parts=['body', 'face'], lod=1)
    M.meta['look'] = dict(scatter=[1.0, 0.6, 0.5])
    M.meta['classes'] = {'fur': {'scale': 8, 'bump': 0.5, 'alb': 0.12, 'rough': 0.82, 'sheen': 0.7}, 'hair': {'rough': 0.7}, 'teeth': {'rough': 0.35, 'fill': 0.5}}
    return M


def party(s, neck, axial):
    """Wedding finery: a garland of flowers round the neck, a bow tie and a blossom behind one ear."""
    rng = np.random.default_rng(11); out = []
    cols = ['#f2e6d8', '#e8a0b0', '#f0c040', '#c86a9a', '#f4f0e8']
    n = 28; a = np.arange(n) / n * TAU
    ss = 0.36 - 0.14 * (0.5 - 0.5 * np.cos(a))
    C, D = neck.point(ss, a, 0.02)
    out.append(sweep(C, 0.009, 6, closed=True).paint('#3a5226', 'plain'))
    for i in range(n):
        t = unit(C[(i + 1) % n] - C[i - 1])
        out.append(flower(C[i] + D[i] * 0.012, unit(D[i] + rng.normal(0, 0.25, 3)), rng.uniform(0.026, 0.036), cols[i % 5], petals=6, seed=i))
        out.append(leaf(C[i], unit(t + D[i] * 0.4 + [0, -0.5, 0]), D[i], 0.06)); out.append(leaf(C[i], unit(-t + D[i] * 0.4 + [0, 0.5, 0]), D[i], 0.05, '#5a8a34'))
    g = weigh_like(join(out), axial, 6)
    # bow tie
    p, d = neck.point(0.5, math.pi, 0.014); d = unit(d * [0, 0.3, 1])
    bt = [ball((0, 0, 0.01), (0.014, 0.016, 0.012), 10, 6)]
    for sg in (1, -1):
        Cc = np.array([[0, 0, 0.008], [sg * 0.025, 0, 0.012], [sg * 0.05, 0, 0.008], [sg * 0.058, 0, 0.004]])
        bt.append(sweep(Cc, [0.01, 0.022, 0.03, 0.026], 10, up=(0, 0, 1), ry=[0.008, 0.01, 0.01, 0.006]))
    bt = join(bt).tf(look(d), p, 1.4).paint('#8a1c2a', 'silk')
    rigid_like(bt, axial, p)
    # blossom behind the left ear
    e = s.proj(P(0.07, 0.06, -0.03), 0.01); en = s.n(e)
    bl = join([flower(e, en, 0.04, '#f4f0e8', petals=8), flower(e + [0.0, -0.03, -0.03], en, 0.028, '#e8a0b0', seed=3), leaf(e, (0.3, 0.5, -1), en, 0.07)]).bind('head')
    return [g, bt, bl]


if __name__ == '__main__':
    if 'clay' in sys.argv: body_sculpt().sheet('/tmp/cast/out/dk.png', (0, 0.75, 0.1), 5, views=((0, 5), (40, 8), (90, 0)), fov=0.2, size=450)
    elif 'face' in sys.argv: face_sheet(build_face()[2], '/tmp/cast/out/dkf.png', P(0, -0.09, 0.08), 1.4, yaw=25)
    else: run(build, 'beasts', '', ['donkey'])
