"""Donkey."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *
from quad import Quad

COAT, PALE, DARK, MANE, MUZ = '#857a70', '#cbbfb4', '#675d55', '#231c18', '#cbb8b0'
O = A([0, 1.24, 0.47]); K = 1.18      # head origin between the eyes, and head scale


def P(x, y, z): return O + A([x, y, z]) * K


def head_sculpt(s):
    with s.at(O, s=K):
        s.ell((0, 0.0, -0.03), (0.09, 0.095, 0.1), k=0.04)                                  # cranium
        s.sym(lambda _: s.ell((0.046, -0.085, -0.01), (0.052, 0.08, 0.08), k=0.04))         # jowls
        s.loft([(0, 0.02, 0.0, 0.074, 0.068, 0.07), (0, -0.035, 0.08, 0.062, 0.056, 0.085), (0, -0.08, 0.145, 0.064, 0.06, 0.085), (0, -0.105, 0.185, 0.07, 0.064, 0.075)], front=(0, 1, 0.6), k=0.04)
        s.ell((0, -0.108, 0.195), (0.078, 0.068, 0.07), k=0.03)                             # muzzle
        s.ell((0, -0.158, 0.185), (0.064, 0.042, 0.066), R=(15, 0, 0), k=0.03)              # lips
        s.ell((0, -0.198, 0.155), (0.046, 0.032, 0.052), k=0.03)                            # chin
        s.cone((0, -0.185, 0.14), (0, -0.13, 0.0), 0.04, 0.062, k=0.04)
        s.sym(lambda _: s.ell((0.042, 0.045, 0.045), (0.036, 0.02, 0.034), k=0.025))        # brow
        s.sym(lambda _: s.ell((0.058, 0.004, 0.07), (0.031, 0.029, 0.03), op='sub', k=0.02))
        s.sym(lambda _: s.ell((0.037, -0.1, 0.258), (0.011, 0.019, 0.016), R=(0, 0, -25), op='sub', k=0.01))


Q = Quad(spine=[(0, 0.78, -0.32), (0, 0.77, -0.12), (0, 0.765, 0.07), (0, 0.79, 0.24)],
         neck=[(0, 0.87, 0.33), (0, 0.98, 0.375), (0, 1.08, 0.40)], head=P(0, -0.05, -0.055),
         tail=[(0, 0.85, -0.45), (0, 0.79, -0.53), (0, 0.68, -0.57), (0, 0.56, -0.585), (0, 0.44, -0.585)],
         front=[(0.115, 0.73, 0.24), (0.12, 0.55, 0.22), (0.115, 0.31, 0.24), (0.115, 0.10, 0.24), (0.115, 0.0, 0.28)],
         back=[(0.125, 0.75, -0.32), (0.135, 0.55, -0.24), (0.125, 0.34, -0.38), (0.12, 0.10, -0.355), (0.12, 0.0, -0.315)])


def body_sculpt():
    s = Sculpt(1.6, k=0.06)
    s.use('body')
    s.loft([(0, 0.79, -0.42, 0.10, 0.10, 0.10), (0, 0.77, -0.32, 0.18, 0.165, 0.19), (0, 0.735, -0.10, 0.215, 0.185, 0.255), (0, 0.74, 0.10, 0.2, 0.19, 0.24),
            (0, 0.775, 0.25, 0.16, 0.175, 0.2), (0, 0.80, 0.34, 0.10, 0.12, 0.13)], front=(0, 1, 0), per=5)
    s.use('neck')
    s.loft([(0, 0.80, 0.25, 0.14, 0.15, 0.15), (0, 0.94, 0.35, 0.105, 0.12, 0.115), (0, 1.06, 0.395, 0.085, 0.105, 0.09), (0, 1.19, 0.415, 0.075, 0.085, 0.075)], front=(0, 0.3, -1), k=0.07)
    for S, k in (('L', 1), ('R', -1)):
        f = Q.front * [k, 1, 1]; b = Q.back * [k, 1, 1]
        s.use('f' + S)
        s.ell(f[0] + [0, -0.04, 0], (0.07, 0.13, 0.1), k=0.06)
        s.cone(f[0], f[1], 0.075, 0.06, k=0.04); s.cone(f[1], f[2], 0.056, 0.035, k=0.03); s.ell(f[2], (0.038, 0.042, 0.04), k=0.025)
        s.cone(f[2], f[3], 0.03, 0.029, k=0.02); s.ell(f[3], 0.035, k=0.02); s.cone(f[3], f[3] + [0, -0.05, 0.015], 0.03, 0.034, k=0.01)
        s.use('b' + S)
        s.ell(mix(b[0], b[1], 0.35) + [0, 0, -0.03], (0.085, 0.165, 0.145), R=(-15, 0, 0), k=0.07)
        s.cone(b[1], b[2], 0.085, 0.04, k=0.04); s.ell(b[2] + [0, 0, -0.01], (0.039, 0.048, 0.048), k=0.025)
        s.cone(b[2], b[3], 0.032, 0.03, k=0.02); s.ell(b[3], 0.036, k=0.02); s.cone(b[3], b[3] + [0, -0.05, 0.015], 0.03, 0.035, k=0.01)
    s.use('head'); head_sculpt(s)
    return s


def coat(V, N):
    L = V - O
    col = np.tile(hexc(COAT), (len(V), 1)) * (1 + 0.07 * noise(V * 8, 3))[:, None]
    t = lambda c, w: col.__iadd__((hexc(c) - col) * np.clip(w, 0, 1)[:, None])
    t(DARK, sstep(0.3, 1.0, N[:, 1]) * sstep(0.85, 0.95, V[:, 1]) * 0.5 * sstep(0.0, -0.15, L[:, 2]))
    t(DARK, sstep(0.05, 0.0, np.abs(V[:, 0])) * sstep(0.85, 0.92, V[:, 1]) * (V[:, 2] < 0.3) * 0.5)
    belly = sstep(-0.2, -0.8, N[:, 1]) * sstep(0.42, 0.55, V[:, 1]) * sstep(0.5, 0.35, np.abs(V[:, 2]))
    chest = sstep(0.3, 0.9, N[:, 2]) * sstep(0.13, 0.03, np.abs(V[:, 0])) * sstep(0.55, 0.7, V[:, 1]) * sstep(1.12, 0.98, V[:, 1])
    inner = sstep(0.2, 0.8, -N[:, 0] * np.sign(V[:, 0])) * sstep(0.6, 0.45, V[:, 1]) * 0.6
    t(PALE, (belly + chest + inner) * 0.85)
    t(DARK, sstep(0.3, 0.12, V[:, 1]) * 0.5)
    return col


def make_head(s, base, res=1.0):
    E = Eye(P(0.05, 0.004, 0.043), 0.028 * K, fwd=(0.5, 0.02, 0.86), gaze=(0.3, 0, 0.95), w=0.95, top=0.56, bot=0.42, tilt=0.1, lid=0.14, reach=1.7, crease=0.6, iris=0.56)
    c = P(0, -0.158, 0.15); seam = []
    for a in np.linspace(0, 1.7, 8):
        d = unit([math.sin(a), -0.14 + 0.26 * (a / 1.7) ** 2, math.cos(a)])
        o = c + A([0, 0.0, -0.03 * a]) * K
        seam.append(s.hit(o + d * 0.35, -d, 0.35))
    seam[0][0] = 0
    M = Mouth(seam, P(0, -0.075, -0.03), lip=(0.013 * K, 0.015 * K), full=(0.005 * K, 0.006 * K), reach3=(0.035 * K, 0.04 * K, 0.05 * K), open=0.40, corner=0.35,
              inward=(0, 0.25, -1), archw=0.042 * K, archl=0.10 * K, cavh=0.034 * K, set=0.017 * K, thick=0.012 * K, under=0.13, archp=2.6)
    lm = dict(brow_in=P(0.022, 0.048, 0.078), brow_mid=P(0.05, 0.057, 0.066), brow_out=P(0.08, 0.045, 0.035), nose=P(0, -0.085, 0.26), ala=P(0.04, -0.1, 0.25),
              cheek=P(0.075, -0.085, 0.07), chin=P(0, -0.215, 0.175))
    lm = {k: s.proj(v, it=12) for k, v in lm.items()}
    return Head(s, E, M, size=0.45, res=res, base=base, lm=lm, margin=0.075, extra=[P(0, 0.07, 0.06), P(0, -0.23, 0.14), P(0.03, -0.1, 0.25)], front=(0, 0.3, 1), up=(0, 1, -0.5),
                limit=lambda V: (V[:, 2] > O[2] - 0.07) & (V[:, 1] > O[1] - 0.33))


def build_face(res=1.0):
    s = body_sculpt()
    base = s.mesh(0.008, int(15000 * res))
    H = make_head(s, (base.v, base.f), res)
    m = H.skin; N = H.normals()
    pre = coat(m.v, N)
    L = (m.v - O) / K; Lm = L.copy(); Lm[:, 0] = np.abs(Lm[:, 0])
    paint_face(H, COAT, lip=COAT, lipw=0, blushw=0, liner='#2a201c', linerw=0.8, mat='fur', socket=0.1, var=0)
    muz = sstep(0.10, 0.165, L[:, 2] - 0.35 * np.minimum(L[:, 1] + 0.12, 0)) * sstep(-0.3, -0.26, L[:, 1])
    ring = np.exp(-(H.de / 0.02) ** 2)
    col = mix(pre, hexc(MUZ), muz[:, None]); col = mix(col, hexc(PALE), (ring * 0.75)[:, None])
    col = mix(col, hexc('#9c8079'), (np.exp(-(np.linalg.norm(Lm - [0.037, -0.1, 0.255], axis=1) / 0.028) ** 2) * 0.8)[:, None])
    shade = np.clip((m.a['col'] / hexc(COAT)).mean(1, keepdims=True), 0.25, 1.2)
    out = mix(col * shade, hexc('#6e5652'), (m['lip'] * 0.55 * sstep(0.2, 0.9, 1 - np.clip(m['ft'], 0, 1) + 0.3))[:, None])
    inner = (m['feat'] == 2) & (m['ft'] < -0.3)
    m.a['col'] = np.where(inner[:, None], m.a['col'], out)
    m.a['mat'] = np.where((muz > 0.6) & ~inner, MAT['skin'], m.a['mat']).astype(float)
    F = Face(H, gain=dict(smile=1.0, pucker=0.7, funnel=0.8, frown=1.2)); F.build()
    teeth(F, n=4, h=0.03 * K, sizes=[1.7, 1.35, 1, 0.9], span=0.5, col='#f0e6c8', lscale=0.7, over=0.3, gap=0.04)
    tongue(F)
    brows(F, w=0.009 * K, th=0.005 * K, col='#2e2622', hairs=16, taper=(1.0, 1.0, 0.5))
    return s, H, F


def hoof(p, r=0.045):
    m = lathe([(0, 0), (r, 0), (r * 1.02, 0.008), (r * 0.86, 0.05), (r * 0.8, 0.062), (0, 0.066)], 14, sz=1.1).tf(t=p)
    return m.paint('#3a332e', 'horn')


def build(look='plain', res=1.0):
    M = Model('donkey_' + look); Q.rig(M)
    s, H, F = build_face(res)
    skin = H.skin
    Q.weigh(skin, s, soft=0.035, it=8, head_dir=(0, -0.4, 1))
    body = split_face(M, F, dict(iris='#5d6f86', iris2='#93a3b5', pupil=0.45), rigid=lambda V: sstep(O[2] - 0.02, O[2] + 0.06, V[:, 2]) * (V[:, 1] > 0.9))
    parts = [body]
    # ears
    ear, C = leaf_ear(P(0.05, 0.06, -0.06), (0.38, 1, -0.12), 0.30, 0.052, COAT, '#c9b3aa', n=12, rows=12, face=(0.35, 0, 1), cup=0.55, th=0.012, mat='fur',
                      prof=lambda t: 0.45 + 0.55 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.8) ** 0.7 - 0.4 * t ** 6, tip='#4a423c', bend=(0.02, 0, 0.0))
    parts.append(add_ears(M, ear, C, bones=3, up=(0.1, 0, 0.25), down=(-0.5, 0, -1.0), stiff=0.3))
    # mane
    rng = np.random.default_rng(4); mane = []
    crest = [s.hit(A([0, y, z]) + unit([0, 0.5, -1]) * 0.4, -unit([0, 0.5, -1]), 0.5) for y, z in zip(np.linspace(1.27, 0.93, 16), np.linspace(0.42, 0.27, 16))]
    crest = [s.hit(P(0, 0.02, 0.03) + [0, 0.4, 0], (0, -1, 0), 0.5), s.hit(P(0, 0.02, -0.02) + [0, 0.4, 0], (0, -1, 0), 0.5), s.hit(P(0, 0.02, -0.07) + [0, 0.4, 0], (0, -1, 0), 0.5)] + crest
    crest = resample(np.array(crest), 34)
    for i, p in enumerate(crest):
        n = s.n(p); tpar = i / 33; L = (0.085 if i < 8 else 0.075) * (1 - 0.5 * tpar ** 2) * rng.uniform(0.8, 1.2)
        for j in range(2):
            o = p + [rng.uniform(-0.012, 0.012), -0.01, 0]; d = unit(n + [rng.uniform(-0.35, 0.35), 0.5, 0.25 if i < 6 else -0.1])
            mane.append(lock([o, o + d * L * 0.5, o + d * L + [rng.uniform(-0.02, 0.02), -0.005, rng.uniform(-0.02, 0.02)]], 0.016, 0.6, n=5, rows=5, col=MANE, up=(1, 0, 0), taper=(0.8, 1, 0.1)))
    mm = join(mane); mm.transfer(skin, 4, what=('w',)); parts.append(mm)
    # tail
    T = resample(spline(Q.tail, per=5), 14); tt = np.linspace(0, 1, 14)
    tail = sweep(T, 0.028 - 0.014 * tt, 8).paint(COAT, 'fur'); tl = [tail]
    for i in range(14):
        a = i / 14 * TAU; st = T[7 + i % 4]; d = A([math.cos(a) * 0.03, 0, math.sin(a) * 0.03])
        tl.append(lock([st, st + d + [0, -0.1, 0], st + d * 1.3 + [0, -0.2 - rng.uniform(0, 0.06), 0]], 0.022, 0.6, n=5, rows=6, col=MANE, up=d + [0, 0, 1e-3]))
    tl = join(tl); chain_w(tl, Q.tn, Q.tail, root='hips'); parts.append(tl)
    for pre, L_ in (('f', Q.front), ('b', Q.back)):
        h = hoof(A([L_[4][0], 0, L_[3][2] + 0.018])); h.bind(f'{pre}4L'); parts.append(h.both())
    if look == 'party': parts += party(s, skin)
    M.add(merge(parts), 'body', 'body')
    M.socket('mouth', 'head', H.seam3[0] + [0, -0.01, -0.02]); M.socket('head', 'head', P(0, 0.11, -0.02))
    M.socket('seat', 'spine1', (0, 0.93, -0.06)); M.socket('seat2', 'hips', (0, 0.93, -0.3)); M.socket('back', 'spine2', (0, 0.93, 0.05))
    M.meta.update(height=1.45, headR=0.2, faceR=0.27, faceAt=P(0, -0.06, 0.08), span=1.9, eyeMax=[0.4, 0.3])
    M.meta['look'] = dict(scatter=[1.0, 0.6, 0.5])
    M.meta['classes'] = {'fur': {'scale': 6}}
    return M


def party(s, skin):
    return []


if __name__ == '__main__':
    if 'clay' in sys.argv: body_sculpt().sheet('/tmp/cast/out/dk.png', (0, 0.75, 0.1), 5, views=((0, 5), (40, 8), (90, 0)), fov=0.2, size=450)
    elif 'face' in sys.argv: face_sheet(build_face()[2], '/tmp/cast/out/dkf.png', P(0, -0.08, 0.08), 1.3, yaw=25)
    else: run(build, 'beasts', 'donkey', ['plain'])
