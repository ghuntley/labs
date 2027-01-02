"""Horses: Farquaad's white steed in plate barding, and a brown escort horse in leather tack."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beastkit import *

LOOKS = {
    'white': dict(coat='#c9c6c0', dark='#8e8c8c', muz='#6e6464', mane='#5a5654', mane2='#8a8682', hoof='#4a4440', cloth='#1e2c5a', trim='#c8a040', saddle='#8a1c1c', strap='#1c1a1c', armour=True),
    'brown': dict(coat='#5e3822', dark='#241812', muz='#3a2a24', mane='#1a1310', mane2='#2c201a', hoof='#2e2622', cloth='#7a1c1c', trim='#c8a040', saddle='#4a2c1a', strap='#2a1a12', armour=False),
}

# head space: origin between the eyes, +Z down the face to the muzzle, +Y out of the forehead
O = A([0, 1.90, 1.0]); HR = rot(48, 0, 0); HK = 1.12


def P(x, y, z): return O + HR @ A([x, y, z]) * HK
def D(x, y, z): return HR @ A([x, y, z])
def L(V): return (np.asarray(V) - O) @ HR / HK


def head_sculpt(s):
    with s.at(O, HR, HK):
        s.ell((0, -0.02, -0.05), (0.105, 0.1, 0.13), k=0.05)
        s.loft([(0, -0.03, -0.08, 0.1, 0.1, 0.12), (0, -0.03, 0.05, 0.095, 0.085, 0.15), (0, -0.02, 0.18, 0.066, 0.07, 0.11), (0, -0.02, 0.32, 0.056, 0.062, 0.085), (0, -0.025, 0.42, 0.062, 0.064, 0.08)], front=(0, 1, 0), k=0.05)
        s.ell((0, -0.02, 0.45), (0.066, 0.066, 0.07), k=0.03)                       # muzzle
        s.ell((0, -0.095, 0.41), (0.042, 0.035, 0.06), k=0.03)                      # chin
        def side(_):
            s.ell((0.06, -0.13, 0.0), (0.05, 0.12, 0.13), k=0.05)                   # jowl
            s.ell((0.085, 0.035, -0.01), (0.04, 0.025, 0.05), k=0.03)               # brow
            s.cone((0.08, -0.06, 0.06), (0.055, -0.05, 0.2), 0.02, 0.012, k=0.02)   # cheek ridge
            s.ell((0.04, 0.0, 0.48), (0.03, 0.035, 0.035), k=0.02)
        s.sym(side)
        s.sym(lambda _: s.ell((0.118, 0.0, 0.012), (0.03, 0.03, 0.035), op='sub', k=0.02))
        s.sym(lambda _: s.ell((0.045, 0.005, 0.515), (0.014, 0.026, 0.02), R=(0, 30, -20), op='sub', k=0.01))


Q = Quad(spine=[(0, 1.28, -0.55), (0, 1.25, -0.2), (0, 1.25, 0.15), (0, 1.28, 0.48)],
         neck=[(0, 1.40, 0.62), (0, 1.56, 0.74), (0, 1.72, 0.84)], head=P(0, -0.06, -0.12),
         tail=[(0, 1.42, -0.78), (0, 1.38, -0.96), (0, 1.15, -1.06), (0, 0.9, -1.08), (0, 0.65, -1.08), (0, 0.42, -1.08)],
         front=[(0.17, 1.2, 0.5), (0.17, 0.92, 0.44), (0.165, 0.52, 0.48), (0.165, 0.17, 0.48), (0.165, 0.0, 0.55)],
         back=[(0.19, 1.25, -0.55), (0.21, 0.95, -0.40), (0.18, 0.58, -0.66), (0.175, 0.17, -0.62), (0.175, 0.0, -0.55)])

BARREL = [(0, 1.32, -0.78, 0.14, 0.12, 0.14), (0, 1.28, -0.58, 0.27, 0.25, 0.26), (0, 1.24, -0.25, 0.29, 0.25, 0.30), (0, 1.22, 0.1, 0.30, 0.27, 0.34),
          (0, 1.25, 0.42, 0.25, 0.31, 0.34), (0, 1.27, 0.64, 0.17, 0.2, 0.24)]
NECK = [(0, 1.32, 0.5, 0.21, 0.26, 0.27), (0, 1.50, 0.68, 0.165, 0.23, 0.2), (0, 1.68, 0.81, 0.13, 0.18, 0.14), (*P(0, -0.07, -0.1), 0.1, 0.13, 0.11)]


def body_sculpt(legs=True, head=True):
    s = Sculpt(2.4, k=0.08)
    s.use('body')
    s.loft(BARREL, front=(0, 1, 0), per=5)
    s.ell((0, 1.50, 0.40), (0.08, 0.1, 0.2), k=0.1)                                 # withers
    s.use('neck')
    s.loft(NECK, front=(0, 0.6, -0.8), k=0.1)
    if legs:
        for S, k in (('L', 1), ('R', -1)):
            f = Q.front * [k, 1, 1]; b = Q.back * [k, 1, 1]
            s.use('f' + S)
            s.ell(f[0] + [0, 0.0, 0.0], (0.1, 0.24, 0.16), R=(-25, 0, 0), k=0.1)    # shoulder
            s.cone(f[0], f[1], 0.11, 0.09, k=0.06)
            s.cone(f[1], f[2], 0.095, 0.056, k=0.05, bulge=0.012, pos=0.6)
            s.ell(f[2], (0.06, 0.065, 0.063), k=0.03)
            s.cone(f[2], f[3], 0.045, 0.043, sq=(0.9, 1.15), k=0.03)
            s.ell(f[3] - [0, 0, 0.01], (0.05, 0.055, 0.058), k=0.03)
            s.cone(f[3], f[3] + [0, -0.09, 0.04], 0.04, 0.05, k=0.02)
            s.use('b' + S)
            s.ell(mix(b[0], b[1], 0.3) + [0, 0.02, -0.06], (0.13, 0.3, 0.25), R=(-15, 0, 0), k=0.1)
            s.cone(b[1], b[2], 0.13, 0.055, k=0.06)
            s.cone(b[0] + [0, -0.1, -0.15], b[2] + [0, 0.05, -0.02], 0.1, 0.04, k=0.06)
            s.ell(b[2] + [0, 0.01, -0.02], (0.052, 0.07, 0.075), k=0.03)
            s.cone(b[2], b[3], 0.047, 0.044, sq=(0.9, 1.2), k=0.03)
            s.ell(b[3] - [0, 0, 0.01], (0.052, 0.055, 0.06), k=0.03)
            s.cone(b[3], b[3] + [0, -0.09, 0.04], 0.042, 0.052, k=0.02)
    if head: s.use('head'); head_sculpt(s)
    return s


def coat(V, N, C):
    col = np.tile(hexc(C['coat']), (len(V), 1)) * (1 + 0.06 * noise(V * 5, 3))[:, None]
    q = L(V); onhead = sstep(-0.2, -0.05, q[:, 2]) * sstep(0.4, 0.3, np.linalg.norm(q[:, :2], axis=1)) * (V[:, 1] > 1.3)
    t = lambda c, w: col.__iadd__((hexc(c) - col) * np.clip(w, 0, 1)[:, None])
    if C['armour']:
        cl = cells(V * 14); t(C['dark'], sstep(0.35, 0.7, cl[:, 0]) * 0.35 * sstep(1.5, 1.0, V[:, 1]))
        t(C['dark'], sstep(0.7, 0.2, V[:, 1]) * 0.6)
    else:
        t(C['dark'], sstep(0.62, 0.45, V[:, 1] + 0.04 * noise(V * 10, 2)))
        t(C['dark'], sstep(0.5, 1, N[:, 1]) * sstep(1.4, 1.5, V[:, 1]) * 0.4)
        # white blaze and socks
        t('#d8d0c4', onhead * sstep(0.025, 0.012, np.abs(q[:, 0]) - 0.012 * sstep(0.3, 0.45, q[:, 2])) * sstep(0.0, 0.03, q[:, 1]) * sstep(-0.08, -0.02, q[:, 2]))
        t('#e6e0d6', sstep(0.3, 0.26, V[:, 1]) * (V[:, 2] < 0) * (V[:, 0] > 0))
    t(C['muz'], onhead * sstep(0.36, 0.46, q[:, 2]) * 0.85)
    return col


def make_head(s, base):
    E = Eye(P(0.088, 0.0, 0.01), 0.034, fwd=D(0.92, 0.25, 0.3), up=D(0, 0.8, -0.6), gaze=D(0.85, 0.2, 0.45), w=0.95, top=0.5, bot=0.4, lid=0.15, reach=1.7, crease=0.5, iris=0.78)
    seam = []
    for a in np.linspace(0, 1, 7):
        ang = a * 1.75; c = A([0, -0.062 + 0.01 * a * a, 0.43 - 0.06 * a])
        d = unit([math.sin(ang), 0.1 * a ** 3, math.cos(ang)])
        seam.append(s.hit(P(*c) + HR @ d * 0.3, -(HR @ d), 0.3))
    seam[0][0] = 0
    M = Mouth(seam, P(0, -0.08, -0.05), lip=(0.012, 0.014), full=(0.004, 0.005), reach3=(0.03, 0.03, 0.04), open=0.16, corner=0.3, inward=D(0, 0, -1), up=D(0, 1, 0),
              archw=0.035, archl=0.12, cavh=0.025, set=0.02, thick=0.012, under=0.12, unit=0.05)
    lm = dict(nose=P(0, 0.03, 0.5), ala=P(0.05, 0.0, 0.5), cheek=P(0.08, -0.08, 0.15), chin=P(0, -0.12, 0.42))
    lm = {k: s.proj(v, it=12) for k, v in lm.items()}
    return robust_head(s, E, M, size=0.6, res=0.7, base=base, lm=lm, margin=0.08, extra=[P(0, 0.08, -0.05), P(0, -0.13, 0.36)], front=D(0, 1, 0.3), up=D(0, 0, -1),
                limit=lambda V: (L(V)[:, 2] > -0.12) & (L(V)[:, 1] > -0.24))


def hoof(p, col):
    m = lathe([(0, 0), (0.072, 0), (0.074, 0.012), (0.06, 0.085), (0.055, 0.1), (0, 0.105)], 14, sz=1.08)
    m.v[:, 2] -= m.v[:, 1] * 0.25
    return m.tf(t=p).paint(col, 'horn')


def build(look='white'):
    C = LOOKS[look]; M = Model('horse_' + look); Q.rig(M)
    s = body_sculpt(); core = body_sculpt(legs=False, head=False)
    hs = Sculpt(2.4, k=0.08); head_sculpt(hs)
    base = s.mesh(0.012, 12000)
    H = make_head(s, (base.v, base.f)); m = H.skin
    pre = coat(m.v, H.normals(), C)
    paint_face(H, C['coat'], lip=C['coat'], lipw=0, blushw=0, liner='#1a1412', linerw=0.9, mat='fur', socket=0.15, var=0)
    shade = np.clip((m.a['col'] / hexc(C['coat'])).mean(1, keepdims=True), 0.2, 1.2)
    inner = (m['feat'] == 2) & (m['ft'] < -0.3)
    out = mix(pre * shade, hexc('#2a2220'), (np.exp(-(H.de / 0.012) ** 2) * 0.7)[:, None])
    m.a['col'] = np.where(inner[:, None], m.a['col'], out)
    F = Face(H, lite=True, amp=0.6); F.build(only=['blinkL', 'blinkR', 'wideL', 'wideR', 'jawOpen', 'browUpL', 'browUpR', 'browDownL', 'browDownR', 'smileL', 'smileR', 'frownL', 'frownR'])
    teeth(F, n=3, h=0.02, detail=0, span=0.5, gums=False, col='#e0d4b0')
    Q.weigh(m, s, soft=0.05, it=8, head_dir=D(0, 0, 1), head_len=0.5)
    body = split_face(M, F, dict(iris='#2a1a10', iris2='#4a3020', pupil=0.6, white='#8a7a70'), rigid=lambda V: sstep(-0.14, -0.04, L(V)[:, 2]) * (V[:, 1] > 1.3), n_eye=16)
    parts = [body]; cards = []
    rng = np.random.default_rng(7)

    # ears
    ear, EC = leaf_ear(P(0.06, 0.03, -0.13), D(0.3, 0.55, -0.8), 0.17, 0.04, C['coat'], '#8a7470' if C['armour'] else '#3a2a24', n=10, rows=8, face=D(0.4, 0.8, 0.4), cup=0.6, th=0.01, mat='fur', point=0.6, tip=C['dark'])
    parts.append(add_ears(M, ear, EC, bones=2, up=(0.15, 0, 0.1), down=(-0.9, 0, -0.3), stiff=0.4))

    for pre_, Lg in (('f', Q.front), ('b', Q.back)):
        h = hoof(A([Lg[4][0], 0, Lg[3][2] + 0.05]), C['hoof']); h.bind(f'{pre_}4L'); parts.append(h.both())

    trunk = Axis(core, [(0, 1.25, -0.75), (0, 1.25, 0.6)], far=0.6)
    neck = Axis(core, [r[:3] for r in NECK], up=(0, 0.6, -0.8), far=0.5)
    head = Axis(hs, [P(0, -0.06, -0.14), P(0, -0.05, 0.1), P(0, -0.03, 0.45)], up=D(0, 1, 0), far=0.4)
    axial = only_bones(m, Q.sn + Q.nn + ['head'])
    zs = lambda z: (z + 0.75) / 1.35

    # tail
    T = resample(spline(Q.tail, per=5), 16); tt = np.linspace(0, 1, 16)
    r = np.interp(tt, [0, 0.15, 0.4, 0.8, 1], [0.05, 0.07, 0.1, 0.09, 0.03])
    tl = [sweep(T, r * 0.8, 10, shape=lambda a, t: 1 + 0.15 * np.sin(a * 5 + t * 3)).paint(C['mane'], 'hair')]
    tl[0]['ao'] = 0.7
    paths, ups = [], []
    for i in range(46):
        a = rng.uniform(0, TAU); d = A([math.cos(a), 0, math.sin(a)]); i0 = rng.integers(1, 7); i1 = rng.integers(12, 16)
        idx = np.arange(i0, i1); Pp = T[idx] + d * (r[idx] * 0.95)[:, None]
        Pp = np.concatenate([Pp, [Pp[-1] + d * 0.02 + [0, -rng.uniform(0.05, 0.18), 0]]])
        if i % 3 == 0: tl.append(lock(Pp[::3].tolist() + [Pp[-1]], 0.035, 0.5, n=5, rows=7, col=hexc(C['mane']) * rng.uniform(0.8, 1.2), up=d, taper=(0.6, 1, 0.1)))
        paths.append(Pp[::2].tolist() + [Pp[-1] + d * 0.01]); ups.append(d)
    tl = join(tl); chain_w(tl, Q.tn, Q.tail, root='hips'); parts.append(tl)
    tc = tufts(paths, 0.04, hexc(C['mane']) * 0.8, C['mane'], 'lock', ups, rows=7); chain_w(tc, Q.tn, Q.tail, root='hips'); cards.append(tc)

    # mane falls to the right
    mane, paths, ups = [], [], []
    if not C['armour']:
        G = neck.patch(0.12, 1.0, 0.15, lambda t: -(1.3 + 0.12 * np.sin(t * 31)) * (0.55 + 0.45 * np.sin(np.pi * np.clip(t * 0.85 + 0.1, 0, 1))), rows=28, cols=9,
                       off=lambda t, u: 0.015 + 0.03 * np.sin(np.pi * np.clip(u * 1.1, 0, 1)) ** 0.7 + 0.005 * np.sin(t * 40), soft=2)
        G = G.transpose(1, 0, 2)                     # strands run along rows
        mm = sheet_mesh(G, neck.C, col=C['mane'], mat='hair'); mm.tint(C['mane2'], 0.5 + 0.5 * np.sin(mm['g'] * 60)); mm.a['ao'] = 0.6 + 0.4 * mm['t']
        mane.append(slab(mm, 0.02))
        for j in range(0, 28):
            Pp = G[1:, j] + [-0.012, 0.008, 0]; Pp = np.concatenate([Pp, [Pp[-1] + (Pp[-1] - Pp[-2]) * rng.uniform(0.5, 1.5)]])
            paths.append(Pp[::2].tolist() + [Pp[-1]]); ups.append((-1, 0.6, -0.2))
    # forelock
    for i in range(7):
        x = (i - 3) * 0.012; lift = 0.035 if C['armour'] else 0.012; z1 = (-0.04 if C['armour'] else 0.05) + rng.uniform(0, 0.04)
        a0 = hs.proj(P(x, 0.1, -0.16), 0.0); a1 = hs.proj(P(x * 1.3, 0.12, -0.1), lift + 0.02); a2 = hs.proj(P(x + 0.01, 0.12, z1), lift)
        paths.append([a0, a1, a2]); ups.append(D(0, 1, 0))
        if i % 2: mane.append(lock([a0, a1, a2], 0.022, 0.4, n=5, rows=6, col=C['mane'], up=D(0, 1, 0)))
    parts.append(weigh_like(join(mane), axial, 6)); cards.append(weigh_like(tufts(paths, 0.03, hexc(C['mane']) * 0.8, C['mane'], 'lock', ups, rows=7, seed=3), axial, 4))

    # ---- tack
    tack = []
    # saddle cloth
    G = trunk.patch(zs(-0.36), zs(0.30), -1.75, 1.75, rows=12, cols=28, off=lambda t, u: 0.012 + 0.01 * np.abs(u - 0.5) * 2, soft=1.5)
    G[..., 1] -= 0.06 * sstep(0.3, 0.5, np.abs(np.linspace(-0.5, 0.5, 28)))[None]
    cl = sheet_mesh(G, trunk.C, col=C['cloth'], mat='velvet')
    e = np.minimum(np.minimum(cl['t'], 1 - cl['t']) * 0.66, np.minimum(cl['g'], 1 - cl['g']) * 1.1)
    cl.tint(C['trim'], sstep(0.05, 0.03, e)); tack.append(slab(cl, 0.012, C['cloth']))
    edge = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2:0:-1, 0]])
    tack.append(sweep(edge, 0.008, 5, closed=True).paint(C['trim'], 'gold'))
    # saddle
    rise = lambda t, u: (0.07 * sstep(0.3, 0.0, t) ** 1.5 + 0.05 * sstep(0.75, 1.0, t) ** 1.5) * (1 - sstep(0.15, 0.45, np.abs(u - 0.5)))
    G = trunk.patch(zs(-0.26), zs(0.24), -1.25, 1.25, rows=14, cols=20, off=lambda t, u: 0.03 + 0.02 * (1 - np.abs(u - 0.5) * 2), soft=2, shape=rise)
    sd = sheet_mesh(G, trunk.C, col=C['saddle'], mat='velvet' if C['armour'] else 'leather'); tack.append(slab(sd, 0.04, '#2a1a12'))
    edge = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2:0:-1, 0]])
    tack.append(sweep(edge, 0.014, 5, closed=True).paint(C['trim'] if C['armour'] else '#2a1a12', 'gold' if C['armour'] else 'leather'))
    seat = G[7, 10] * [0, 1, 1]
    tack.append(ring_strap(trunk, zs(0.14), 0.08, C['strap'], off=0.006, th=0.01))
    # stirrups
    st = []
    a, _ = trunk.point(zs(0.08), 1.1, 0.05); b = A([0.34, 0.86, 0.1])
    st.append(strap(np.array([a, mix(a, b, 0.5) + [0.03, 0, 0], b]), np.tile([1.0, 0, 0], (3, 1)), 0.035, C['strap'], th=0.008))
    th = np.linspace(0, TAU, 16, endpoint=False); ringp = b + np.stack([0 * th, -0.07 + 0.07 * np.cos(th), 0.065 * np.sin(th) * (1 - 0.3 * np.cos(th))], 1)
    st.append(sweep(ringp, 0.01, 5, closed=True).paint('#9a9a9a', 'metal'))
    tack.append(join(st).both())
    parts.append(weigh_like(join(tack), axial, 6, 4))

    # bridle
    br = []
    hz = lambda z: (z + 0.14) / 0.59
    br.append(ring_strap(head, hz(0.30), 0.035, C['strap'], off=0.004, th=0.008, n=24))
    # headstall over the poll and browband across the forehead
    for a0, a1, z, bend in ((-1.5, 1.5, -0.1, 0.0), (-1.4, 1.4, -0.07, 0.03)):
        aa = np.linspace(a0, a1, 16); Cc, Nn = head.point(hz(z - bend * (aa / 1.4) ** 2), aa, 0.006); br.append(strap(Cc, Nn, 0.032, C['strap'], th=0.008))
    Cc, Nn = on_skin(hs, [P(0.1, -0.05, -0.1), P(0.12, -0.09, 0.1), P(0.08, -0.06, 0.3), P(0.07, -0.06, 0.37)], 0.006, 14)
    br.append(strap(Cc, Nn, 0.03, C['strap'], th=0.008).both())
    bit = hs.proj(P(0.08, -0.065, 0.37), 0.012)
    th = np.arange(12) / 12 * TAU
    br.append(sweep(bit + np.stack([0 * th, 0.03 * np.cos(th), 0.03 * np.sin(th)], 1), 0.006, 5, closed=True).paint('#b0a080', 'metal').both())
    br = join(br).bind('head'); parts.append(br)
    # reins
    end = seat + [0.12, 0.1, 0.3]
    mid1, _ = neck.point(0.55, 2.0, 0.05); mid2, _ = neck.point(0.2, 1.3, 0.07 if C['armour'] else 0.04)
    RC = spline(np.array([bit, mid1, mid2, end]), n=20)
    rein = strap(RC, np.tile([1.0, 0, 0], (20, 1)), 0.022, C['strap'], th=0.006)
    weigh_like(rein, axial, 8); rein.blend('head', sstep(0.3, 0.0, rein['t'])); rein.blend('spine2', sstep(0.7, 1.0, rein['t']))
    parts.append(rein.both())

    if C['armour']: parts += barding(s, hs, trunk, neck, head, axial, zs, hz, C)
    else:
        # breast collar
        a = np.linspace(-1.75, 1.75, 24)
        pts = np.array([s.hit(A([math.sin(q) * 1.2, 1.2 + 0.1 * abs(q), 0.3 + math.cos(q) * 1.2]), -unit([math.sin(q), 0, math.cos(q)]), 1.2) for q in a])
        Cc, Nn = on_skin(s, pts[::2], 0.01, 30)
        bc = join([strap(Cc, Nn, 0.06, C['strap'], th=0.01), ball(Cc[15] + Nn[15] * 0.015, (0.04, 0.04, 0.015), 10, 5).paint(C['trim'], 'gold')])
        parts.append(weigh_like(bc, axial, 6, 4))

    occlude(parts[1:], 0.3, 8, strength=0.7, floor=0.4, occluders=parts)
    M.add(merge(parts), 'body', 'body')
    M.add(merge(cards), 'cards', 'cards', lods=(0.5,))
    M.socket('mouth', 'head', H.seam3[0]); M.socket('head', 'head', P(0, 0.1, -0.12))
    M.socket('seat', 'spine1', seat - [0, 0.0, 0.02]); M.socket('seat2', 'hips', (0, 1.54, -0.5)); M.socket('back', 'spine2', seat)
    M.meta.update(height=2.0, headR=0.25, faceR=0.36, faceAt=P(0, -0.06, 0.15), span=2.9, spanZ=0.15, eyeMax=[0.25, 0.2])
    M.meta['classes'] = {'fur': {'scale': 5, 'bump': 0.5, 'alb': 0.15, 'rough': 0.6, 'sheen': 0.6}, 'metal': {'rough': 0.32, 'scale': 2.5}, 'hair': {'rough': 0.6, 'sheen': 0.1}}
    M.meta['look'] = dict(scatter=[1.0, 0.6, 0.5], accent=C['trim'])
    return M


STEEL, BLUE = '#a4a8ae', '#1e2c5a'


def plate(G, c, th=0.012, panels=(0, 0), col=STEEL):
    """A steel plate over grid G with rolled edges and inset blue panels."""
    m = sheet_mesh(G, c, col=col, mat='metal')
    t, g = m['t'], m['g']
    e = np.minimum(np.minimum(t, 1 - t), np.minimum(g, 1 - g))
    m.shade(0.8 + 0.25 * sstep(0, 0.15, e) + 0.06 * noise(m.v * 8, 2))
    out = [slab(m, th, '#3a3a40')]
    edge = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2:0:-1, 0]])
    out.append(sweep(edge, th * 0.9, 5, closed=True).paint(hexc(col) * 1.1, 'metal'))
    R, K = G.shape[:2]
    if panels[0]:
        from groom import sample_grid, grid_normals
        N = grid_normals(G, False, np.asarray(c).reshape(-1, 3).mean(0))
        for i in range(panels[0]):
            for j in range(panels[1]):
                u0, u1 = (i + 0.3) / panels[0], (i + 0.7) / panels[0]; v0, v1 = (j + 0.3) / panels[1], (j + 0.7) / panels[1]
                uu, vv = np.meshgrid(np.linspace(u0, u1, 3), np.linspace(v0, v1, 3) * (K - 1), indexing='ij')
                Q_ = sample_grid(G, uu, vv, False) + unit(sample_grid(N, uu, vv, False)) * 0.006
                out.append(sheet_mesh(Q_, c, col=BLUE, mat='gloss'))
    return join(out)


def barding(core, hs, trunk, neck, head, axial, zs, hz, C):
    out = []
    # chanfron over the face, cut round the eyes
    wid = lambda t: np.interp(t, [0, 0.15, 0.3, 0.5, 0.8, 1], [0.5, 0.95, 0.62, 1.25, 1.35, 0.9])
    G = head.patch(hz(-0.12), hz(0.40), lambda t: -wid(t), wid, rows=18, cols=14, off=0.018, soft=1.5, shape=lambda t, u: 0.012 * np.exp(-((u - 0.5) / 0.08) ** 2))
    ch = [plate(G, head.C, 0.01, (0, 0))]
    from groom import sample_grid, grid_normals
    N = grid_normals(G, False, head.C.mean(0))
    for u0, v0 in ((0.55, 0.2), (0.55, 0.62), (0.75, 0.2), (0.75, 0.62)):
        uu, vv = np.meshgrid(np.linspace(u0, u0 + 0.13, 3), np.linspace(v0, v0 + 0.18, 3) * 13, indexing='ij')
        ch.append(sheet_mesh(sample_grid(G, uu, vv, False) + unit(sample_grid(N, uu, vv, False)) * 0.006, head.C, col=BLUE, mat='gloss'))
    # spike and eye guards
    p, n = head.point(hz(0.02), 0.0, 0.02)
    ch.append(lathe([(0.03, 0), (0.026, 0.012), (0.012, 0.025), (0.0, 0.08)], 10).tf(frame(n), p).paint('#c8a040', 'gold'))
    e = P(0.1, 0.0, 0.01); f = unit(D(0.92, 0.25, 0.3)); Fm = look(f)
    th = np.linspace(-0.3, math.pi + 0.3, 12)
    up = unit(D(0, 0.8, -0.6) - f * (D(0, 0.8, -0.6) @ f)); sd = np.cross(up, f)
    guard = e + (np.outer(np.cos(th), sd) + np.outer(np.sin(th), up)) * 0.05 + f * 0.015
    ch.append(sweep(guard, 0.012, 6, up=f, ry=0.016).paint(STEEL, 'metal').both())
    out.append(join(ch).bind('head'))
    # crinet: overlapping lames down the crest
    cr = []
    for i in range(5):
        s1 = 0.95 - i * 0.16; s0 = s1 - 0.19
        G = neck.patch(s0, s1, -1.25, 1.25, rows=5, cols=16, off=lambda t, u: 0.045 - 0.02 * t, soft=1.5)
        cr.append(plate(G, neck.C, 0.01, (1, 2)))
    out.append(weigh_like(join(cr), axial, 6, 3))
    # peytral round the chest and crupper over the rump
    def wrap(z0, sgn, y0, y1, arc, rows, cols, flare, panels, dome=0.0):
        t = np.linspace(0, 1, rows); a = np.linspace(-arc, arc, cols); TT, AA = np.meshgrid(t, a, indexing='ij')
        Y = y1 + (y0 - y1) * TT + 0.06 * (np.abs(AA) / arc) ** 2 * TT
        el = dome * (1 - sstep(0, 0.5, TT))
        Dd = np.stack([np.sin(AA) * np.cos(el), np.sin(el), sgn * np.cos(AA) * np.cos(el)], -1); Oc = np.stack([0 * AA, np.minimum(Y, 1.3) if dome else Y, 0 * AA + z0], -1)
        r = core.ray(Oc + Dd * 0.9, -Dd, 0.9); r = np.where(r < 0, 0.2, 0.9 - r)
        r = ndimage.gaussian_filter(ndimage.maximum_filter(r, 3, mode='nearest'), 1.5, mode='nearest')
        if not dome: r = np.maximum.accumulate(r, axis=0)
        G = Oc + Dd * (r + 0.04 + flare * TT ** 2)[..., None]
        return plate(G, A([0, (y0 + y1) / 2, z0]), 0.014, panels)
    out.append(weigh_like(wrap(0.36, 1, 1.02, 1.38, 1.7, 8, 24, 0.05, (1, 7)), axial, 6, 6))
    out.append(weigh_like(wrap(-0.45, -1, 1.04, 1.6, 1.75, 10, 24, 0.04, (2, 6), dome=1.1), axial, 6, 6))
    # flanchards
    G = trunk.patch(zs(-0.40), zs(0.36), 1.55, 2.1, rows=12, cols=5, off=lambda t, u: 0.06 + 0.03 * u, soft=1.5)
    fl = weigh_like(plate(G, trunk.C, 0.012, (3, 1)), axial, 6, 4); out.append(fl.both())
    return out


if __name__ == '__main__':
    if 'clay' in sys.argv: body_sculpt().sheet('/tmp/cast/out/hc.png', (0, 1.05, 0.2), 8, views=((0, 5), (40, 8), (90, 0)), fov=0.2, size=450)
    else: run(build, 'beasts', 'horse', ['white', 'brown'])
