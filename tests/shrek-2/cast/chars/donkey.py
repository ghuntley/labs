"""Donkey and his stallion form."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from quad import *
from wardrobe import dangle, to_world, bind_to

GREY = '#7a6e62'; PALE = '#c4b4a4'; DARK = '#241d19'
STR = strands((0, 1, 0.6), 260, 0.07, 0.0004)
MX = Axis(30, (0, -0.270, 0.235))     # mouth frame: origin at the centre of the lips, d forward-down


def donkey_clay():
    c = Clay(); c.k = 0.03
    c.cone((0, -0.10, -0.06), (0, -0.46, -0.18), 0.092, 0.118, k=0.06, flat=(0.85, 1.2), up=(0, 0, 1))
    c.loft(silhouette([(-0.372, 0.010, 0.160, 0.130), (-0.362, 0.042, 0.195, 0.095), (-0.338, 0.062, 0.222, 0.045), (-0.308, 0.075, 0.238, -0.010),
                       (-0.272, 0.084, 0.250, -0.060), (-0.238, 0.090, 0.266, -0.095), (-0.200, 0.094, 0.270, -0.120), (-0.162, 0.100, 0.252, -0.138),
                       (-0.125, 0.108, 0.218, -0.148), (-0.088, 0.114, 0.176, -0.152), (-0.050, 0.114, 0.134, -0.152), (-0.020, 0.111, 0.102, -0.150),
                       (0.010, 0.108, 0.082, -0.145), (0.045, 0.102, 0.070, -0.134), (0.072, 0.090, 0.054, -0.114), (0.092, 0.062, 0.024, -0.086), (0.102, 0.010, -0.025, -0.045)], 2.4), k=0.05)
    eye = A(0.056, 0.0, 0.044); er = 0.036
    edir = norm(A(0.32, 0.0, 0.95)); eR = frame(edir)
    E = lambda x, y, z: eye + eR @ A(x, y, z)
    with c.mirror():
        c.ell((0.070, -0.130, 0.005), (0.078, 0.115, 0.120), (-30, 0, 0), k=0.05)   # jowl
        c.ell((0.048, -0.178, 0.208), (0.046, 0.052, 0.055), k=0.035)              # nostril wing
        c.ell(E(0, 0, -0.020), (0.058, 0.054, 0.042), eR, k=0.03)                  # orbit
        c.tube([E(-0.042, 0.046, 0.016), E(0.0, 0.056, 0.020), E(0.046, 0.040, -0.002)], [0.020, 0.026, 0.019], k=0.03)   # brow
        c.ell(E(0.020, -0.068, -0.006), (0.054, 0.038, 0.044), eR, k=0.03)         # cheek under eye
    c.ell((0, 0.046, 0.040), (0.04, 0.035, 0.035), k=0.03)
    c.ell((0, -0.215, 0.198), (0.084, 0.085, 0.082), (20, 0, 0), k=0.04, e=2.3)    # muzzle pad
    c.ell((0, -0.325, 0.170), (0.054, 0.046, 0.058), k=0.035)                      # chin
    with c.mirror():
        c.ell(E(0, 0, 0.053), (0.049, 0.041, 0.037), eR, k=0.018, mode='sub')
        nos = nostril(c, (0.066, -0.178, 0.258), (-0.4, 0.8, -0.45), 0.027, 0.014, 0.022, 0.6)
    I = dict(eye=eye, er=er, edir=edir, eR=eR, E=E, nos=nos)
    return c, I


def donkey_chart(c):
    m = lambda s, f, x=0.0: tuple(MX(s, f, x)[1:]) if x == 0 else tuple(MX(s, f, x))
    rows = [(0.00, (-0.385, 0.02), (0.12, -0.31, -0.13), (-0.235, -0.28)),
            (0.10, (-0.368, 0.05), (0.11, -0.295, -0.10), (-0.21, -0.27), 0.25),
            (0.18, (-0.362, 0.09), (0.11, -0.285, -0.06), (-0.185, -0.26), 0.25),
            (0.25, m(-0.09, -0.10), m(-0.20, -0.07, 0.11), (-0.155, -0.25), 0.22),
            (0.31, m(-0.02, -0.06), m(-0.15, -0.04, 0.11), (-0.12, -0.23), 0.2),
            (0.38, m(0.02, 0.0), m(-0.13, 0.0, 0.11), (-0.085, -0.21), 0.2),
            (0.46, m(0.04, 0.07), m(-0.13, 0.045, 0.11), (-0.055, -0.19), 0.2),
            (0.54, m(0.01, 0.14), m(-0.15, 0.085, 0.12), (-0.025, -0.18), 0.2),
            (0.62, (-0.115, 0.21), (0.12, -0.11, 0.08), (0.00, -0.17), 0.22),
            (0.70, (-0.06, 0.15), (0.12, -0.06, 0.035), (0.02, -0.16), 0.25),
            (0.78, (0.00, 0.09), (0.11, 0.00, 0.00), (0.04, -0.15), 0.28),
            (0.86, (0.055, 0.07), (0.10, 0.05, -0.02), (0.065, -0.13), 0.3),
            (0.93, (0.09, 0.03), (0.07, 0.085, -0.03), (0.09, -0.09), 0.3, (0, 0.03, -0.02), (0, 0.03, -0.05)),
            (1.00, (0.15, -0.034), (0.001, 0.15, -0.035), (0.15, -0.036), 0.3, (0, 0.03, -0.035), (0, 0.03, -0.0351))]
    return ring_chart(c, rows, 0.13)


def donkey_face(sk, o, k=1.0):
    c, I = donkey_clay(); E = I['E']; at = MX
    ch = donkey_chart(c)
    yaw = math.degrees(math.atan2(I['edir'][0], I['edir'][2]))
    eye = dict(c=tuple(I['eye']), r=I['er'], yaw=yaw, pitch=0, up=24, lo=22, w_in=60, w_out=62, tilt=4, thick=0.2, lid_up=42, lid_lo=28, crease=0.7, reach=(1.6, 1.7, 1.5))
    mp = [at(0.02, 0), at(0.008, 0, 0.045), at(-0.025, 0, 0.074), at(-0.065, 0.004, 0.088), at(-0.105, 0.014, 0.094)]
    mouth = dict(path=[tuple(p) for p in mp], w=0.095, lip_u=0.016, lip_l=0.016, full_u=0.003, full_l=0.005, bow=0.0, taper_u=0.5, taper_l=0.5, roll=0.007,
                 depth=0.13, open_h=0.04, reach=(1.3, 0.05, 0.045), inward=tuple(-at.d), corner_in=0.004, bagw=0.72)
    jaw = dict(hinge=(0, -0.12, -0.02), open=22, neck=((0, -0.37, 0.06), (0, 0.6, 1)), neck_w=0.06, corner=0.25, band=0.5)
    h = Head(c, ch, eye, mouth, jaw, chin=tuple(at(-0.09, -0.10)), mup=tuple(at.f), r_mid=16, r_ch=6, r_nk=4, c_ew=12, c_side=16, c_m=14, r_top=10, r_m=8, z0=1.0,
             level=True, even=15, col_u=0.5, c_ei=4)
    r = FaceRig(h, cheek=(0.12, -0.13, 0.10), brow=tuple(E(0, 0.055, 0.04)), nose=(0, -0.20, 0.28), smile=0.8, browA=1.1, pucker=0.7, cheek_r=1.0,
                fs=0.16, U=0.085, mframe=1, bup=(0, 1, 0), bfw=(0, 0, 1), sneerA=0.8)
    muzzle_smile(r)
    fp = FaceParts(h, r, sk, o, dict(cls='fur', col=GREY, lip='#9a7a72', lipA=0.35, lipR=0.5, blush=GREY, blushA=0, shadow='#4a403a', socketA=0.35, lid='#6e6258', lidA=0.5,
                                     liner='#1e1814', linerA=0.9, rough=0.8, mottle=0.06, teeth='#e8dfc4', cavity='#3a1010', brow='#5a4e44', browA=0.45, mag=1.8, sigma=0.2, uvk=2.6), k)
    fp.I = I
    muzf = lambda L: sstep(-0.14, -0.08, at.S(L) + 0.25 * np.clip(at.F(L), -0.1, 0.15) + fbm(L, 30, 2, 3) * 0.015)

    def paint(t, Q, L):
        coat(t, t.P, t.N)
        muz = muzf(L)
        t.mix(PALE, muz * 0.95); t.mix('#c9a59a', falloff(Q, A(0, -0.22, 0.28), 0.10) * 0.45)
        t.mix('#b5a898', falloff(Q, I['eye'] + I['edir'] * 0.02 + A(0, -0.01, 0), 0.075) * 0.65)
        t.mix('#5e544c', sstep(0.03, 0.10, L[:, 1]) * 0.5)
        t.mix('#6a5a54', I['nos'](Q, 1.8) * 0.5); t.mix('#2a1e1c', I['nos'](Q, 1.1) * 0.95)
        t.h = t.h - I['nos'](Q, 1.3) * 0.006
        STR(t)
        t.rough = lerp(t.rough, 0.6, muz)
    m = h.m; a = m.a
    m.a['p1'] = np.where(a['bag'] > 0, 0, (1 - 0.8 * muzf(m.v)) * np.where(a['feat'] == 2, sstep(1.0, 1.8, a['ek']), 1) * np.where(a['feat'] == 1, 1 - sstep(0.3, 0.7, a['mring']), 1)) * 1.0
    m.a['p1'] *= lerp(1.0, 0.7, sstep(-0.3, -0.15, m.v[:, 1]))
    fp.brows([(0.020, 0.050), (0.046, 0.060), (0.076, 0.060), (0.100, 0.046)], 0.006, 0.0025, col='#5a4e44', taper=(0.7, 1, 0.3), hairs=30, hairlen=1.4, sink=0.6)
    fp.skin(paint)
    sp = skin_part(fp)[0]; sp.a['duv'] = fur_uv(fp.W(sp.v))
    fp.lashes(length=0.28, col='#1a1410', n=18)
    fp.teeth(n=8, h=0.046, w=0.066, depth=0.015, arch=0.6, over=0.35, buck=0.2, block=True, lh=0.85)
    fp.tongue()
    return fp


HK = 1.15
HO = A(0, 1.45 - 0.10 * HK, 0.60)


def donkey_body(fp):
    J = dict(hips=(0, 0.80, -0.36), spine=(0, 0.80, -0.12), chest=(0, 0.80, 0.12), upperchest=(0, 0.82, 0.32), neck=(0, 0.90, 0.40),
             neck2=tuple(fp.W((0, -0.28, -0.12))), head=tuple(fp.W((0, -0.10, -0.07))),
             fleg1=(0.13, 0.76, 0.32), fleg2=(0.135, 0.56, 0.30), fleg3=(0.13, 0.31, 0.32), fhoof=(0.13, 0.10, 0.32),
             bleg1=(0.14, 0.80, -0.38), bleg2=(0.15, 0.58, -0.30), bleg3=(0.135, 0.35, -0.45), bhoof=(0.13, 0.10, -0.43))
    q = Quad(1.45, J)

    def trunk(c):
        c.k = 0.06
        zloft(c, [(-0.60, 0.02, 0.86, 0.80), (-0.575, 0.11, 0.95, 0.68), (-0.51, 0.18, 1.02, 0.60), (-0.39, 0.215, 1.05, 0.56), (-0.24, 0.23, 1.00, 0.51),
                  (-0.08, 0.245, 0.965, 0.48), (0.10, 0.235, 0.965, 0.50), (0.26, 0.20, 0.99, 0.55), (0.38, 0.165, 1.00, 0.60), (0.46, 0.12, 0.95, 0.66), (0.51, 0.03, 0.85, 0.77)])
        c.ell((0, 0.67, -0.08), (0.265, 0.225, 0.29), k=0.08)                      # belly
        c.cone((0, 0.80, 0.33), fp.W((0, -0.33, -0.137)), 0.165, 0.122, k=0.09, flat=(0.85, 1.2), up=(0, 0, 1))
        c.ref(fp.h.clay, 0, k=0.05, c=tuple(fp.o), scale=fp.k)
        c.ell((0.065, 0.73, 0.41), (0.085, 0.12, 0.085), k=0.06, sym=True)         # breast
    q.trunk(trunk)
    q.blob('fleg1', (0.14, 0.76, 0.31), (0.075, 0.17, 0.11), (15, 0, 0), k=0.06)
    q.seg('fleg1', 'fleg2', [0.09, 0.085, 0.072], k=0.05)
    q.seg('fleg2', 'fleg3', [0.070, 0.060, 0.045, 0.041], k=0.035)
    q.blob('fleg3', q['fleg3'], (0.045, 0.048, 0.047), k=0.02)
    q.seg('fleg3', 'fhoof', [0.037, 0.032, 0.032, 0.037], k=0.02)
    q.seg('fhoof', 'fhoof', [0.039, 0.037, 0.041], k=0.015, p1=q['fhoof'] + A(0, -0.05, 0.015))
    q.blob('bleg1', (0.14, 0.78, -0.38), (0.10, 0.20, 0.17), (-10, 0, 0), k=0.06)
    q.seg('bleg1', 'bleg2', [0.12, 0.11, 0.088], k=0.05)
    q.seg('bleg2', 'bleg3', [0.088, 0.072, 0.052, 0.043], k=0.04, bulge=(0, 0, -0.02))
    q.blob('bleg3', q['bleg3'] + A(0, 0.01, -0.015), (0.043, 0.05, 0.056), k=0.02)
    q.seg('bleg3', 'bhoof', [0.039, 0.033, 0.033, 0.038], k=0.02)
    q.seg('bhoof', 'bhoof', [0.040, 0.038, 0.042], k=0.015, p1=q['bhoof'] + A(0, -0.05, 0.015))
    q.mesh(0.008, 9000)
    return q


def coat(t, P, N):
    """Shared coat colouring in world space."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    n = fbm(P, 9, 3, 4) * 0.05 + fbm(P * A(1, 0.4, 1), 60, 2, 5) * 0.02
    t.mix('#6a5f54', np.clip(0.5 + fbm(P, 5, 3, 2), 0, 1) * 0.4)
    t.mix('#5f554b', sstep(0.3, 0.9, N[:, 1]) * sstep(0.8, 1.0, y) * 0.35)
    belly = sstep(0.68, 0.55, y + n) * sstep(0.1, -0.6, N[:, 1]) * sstep(0.40, 0.47, y)
    # throat and chest: in front of the neck axis
    ax = (z - 0.36) - (y - 0.80) * 0.42
    throat = sstep(0.0, 0.16, ax + n) * sstep(0.20, 0.04, x + n) * sstep(0.52, 0.70, y) * sstep(0.2, 0.4, z)
    t.mix(PALE, np.maximum(belly, throat) * 0.7)
    back = sstep(0.04, 0.012, x + n * 0.3) * sstep(0.1, 0.6, N[:, 1] - np.minimum(N[:, 2], 0) * 0.9) * sstep(0.85, 0.95, y) * sstep(0.02, -0.05, np.where(z > 0.3, ax, -1))
    cross = sstep(0.035, 0.01, np.abs(z - 0.27 - (1.0 - y) * 0.3) + n * 0.3) * sstep(0.80, 0.95, y) * sstep(1.1, 1.0, y)
    t.mix('#3a312a', np.maximum(back, cross * 0.6) * 0.8)
    t.mix(PALE, sstep(0.25, 0.13, y + n) * 0.75)
    t.mix('#5a5046', gauss(y - 0.31, 0.05) * 0.3)


def pompadour(clay, top, n=40, size=(0.05, 0.055), ln=0.13, lean=0.05, seed=5):
    """Bushy upright forelock."""
    rng = np.random.default_rng(seed); L, C = [], []
    core = sphere(top + A(0, ln * 0.25, 0.0), (size[0] * 0.95, ln * 0.42, size[1] * 0.95), 12, 8); core.fill('t', 0.2); core.fill('seed', 0.5); L.append(core)
    for i in range(n):
        a = i * 2.4; rr = math.sqrt((i + 0.5) / n); o = A(math.cos(a) * size[0] * rr, 0, math.sin(a) * size[1] * rr)
        r0 = clay.project([top + o], it=10)[0] - A(0, 0.012, 0)
        out = A(math.cos(a), 0, math.sin(a)) * rr
        dd = norm(out * 0.55 + A(rng.normal(0, 0.12), 1, lean + rng.normal(0, 0.12))); l = ln * rng.uniform(0.8, 1.15) * (1.05 - 0.25 * rr)
        Q = bez(r0, r0 + dd * l * 0.7 + out * 0.025, r0 + dd * l * 0.95 + A(0, -0.12, 0.18) * l + out * 0.03, n=6)
        upv = norm(out + A(0, 0.4, 0.3))
        L.append(lock(Q, ln * 0.17, ln * 0.10, up=upv, taper=(0.7, 1, 0.2), seed=rng.random(), seg=5))
        if i % 2: C.append(card(Q + dd * l * 0.12 + out * 0.008, ln * 0.22, up=upv, seed=rng.random()))
    return L, C


def build_donkey(looks):
    fp = donkey_face(Skel('quad'), HO, HK)
    q = donkey_body(fp); fp.sk = q.sk; fp.place(); sk = q.sk
    lk = Look('donkey:donkey', sk, 1.45)
    ax = norm(A(0, -0.10, -0.06) - A(0, -0.46, -0.18))

    def nw(P, L):
        s = (L - A(0, -0.31, -0.13)) @ ax
        w = sstep(0.0, 0.16, s); return {'head': w, 'neck2': 1 - w}
    body = join_neck(q, fp, nw)
    lk.add_face(fp, nw)
    body.a['p1'] = 1.0 - 0.5 * sstep(0.3, 0.1, body.v[:, 1]); body.a['duv'] = fur_uv(body.v)
    lk.add(body, fur_mat(GREY, [lambda t: coat(t, t.P, t.N), STR]), name='body')
    hm = M('horn', '#352c26', 0.45, [vary(0.15, 30), lambda t: t.mix('#6a5e52', sstep(0.03, 0.0, t.y) * 0.5)])
    lk.add(hoof(q, 'fhoof', 0.053, 0.07), hm, sym=True); lk.add(hoof(q, 'bhoof', 0.054, 0.07), hm, sym=True)
    # ears
    base = fp.W((0.064, 0.062, -0.045)); d = norm((0.45, 0.89, -0.05))
    e, P = long_ear(base, d, 0.38, 0.062, face=(0.2, 0.1, 1), th=0.35, n=16, seg=14, bend=(0.04, -0.01, 0.01), cup=0.7)
    e.a['p1'] = 0.4 * (1 - e.a['inner'])
    quad_ears(q, lk, e, P, fur_mat(GREY, [lambda t: (t.mix('#b0a090', t['inner'] * 0.9), t.mix('#80685e', t['inner'] * sstep(0.6, 0.0, t['ex']) * 0.6),
                                                     t.mix(DARK, np.maximum(sstep(0.75, 0.95, t['t']), sstep(0.82, 1.0, t['ex']) * 0.7 * sstep(0.2, 0.5, t['t']))))]))
    # mane and forelock
    hairm = hair_mat(DARK, '#3a3029', rough=0.6, dens=0.4); cm = card_mat(DARK, '#3a3029')
    rng = np.random.default_rng(5); L, C = [], []
    C0, N0 = crest(q.clay, [fp.W((0, 0.08, -0.08)), fp.W((0, -0.05, -0.16)), fp.W((0, -0.25, -0.26)), (0, 1.0, 0.34), (0, 1.0, 0.26)], (0, -0.6, 0.8), 30)
    for i, (p, n) in enumerate(zip(C0, N0)):
        ln = lerp(0.07, 0.025, (i / 29) ** 1.5) * rng.uniform(0.85, 1.15)
        for s in (-1, 0, 1):
            dd = norm(n + A(s * 0.3 + rng.normal(0, 0.1), 0.35, -0.3)); r0 = p - n * 0.01 + A(s * 0.008, 0, 0)
            Q = bez(r0, r0 + dd * ln * 0.6, r0 + dd * ln + A(0, -0.012, -0.02), n=4)
            L.append(lock(Q, 0.02, 0.009, up=(1, 0, 0), taper=(0.8, 1, 0.15), seed=rng.random(), seg=4))
            if i % 2 == 0 and s: C.append(card(Q + dd * 0.012, 0.025, up=(1, 0, 0), seed=rng.random()))
    top = fp.W((0, 0.095, -0.015)); l2, c2 = pompadour(q.clay, top); L += l2; C += c2
    mane = groom_merge(L); q.bind(mane, 2)
    sk.add('forelock', 'head', top, k='spring', s='hair', col=0, tip=[0, 0.12, 0.03])
    fl = sstep(top[1] - 0.01, top[1] + 0.08, mane.v[:, 1]) * sstep(top[2] - 0.12, top[2] - 0.06, mane.v[:, 2])
    sk.mixw(mane, 'head', sstep(fp.W((0, -0.25, 0))[1], fp.W((0, -0.1, 0))[1], mane.v[:, 1])); sk.mixw(mane, 'forelock', fl)
    lk.add(mane, hairm, name='mane'); lk.add(bind_to(q, cards_merge(C), mane), cm, group='body:cards')
    # tail
    t0 = A(0, 0.93, -0.54); TP = curve([t0, t0 + A(0, -0.02, -0.08), t0 + A(0, -0.14, -0.14), t0 + A(0, -0.30, -0.15), t0 + A(0, -0.44, -0.14)], 16)
    dock = sweep(TP[:11], np.linspace(0.028, 0.014, 11), 8, capn=1)
    tf, tc = tuft(curve(TP[8:], 9), 0.055, 16, 0.9, 3, cards=8, prof=lambda t: np.sin(np.pi * np.clip(t * 0.85 + 0.12, 0, 1)) ** 0.6 + 0.03)
    quad_tail(q, lk, [(dock, fur_mat('#5f554b'), 'body'), (tf, hairm, 'body'), (tc, cm, 'body:cards')], TP, sway=0.12, hz=0.4, axis=[0, 0, 1])
    quad_sockets(q, fp, fp.W((0, 0.10, -0.03)), 0.08, -0.28)
    sk.add('belly', 'spine', (0, 0.62, -0.06), k='jiggle', s='belly', amt=0.02, breath=0.012)
    bq = (body.v - A(0, 0.60, -0.06)) / A(0.25, 0.16, 0.24); sk.mixw(body, 'belly', np.exp(-(bq ** 2).sum(1) * 1.5) * 0.7)
    lk.meta.update(eyes=fp.eye_def(iris='#4a2a14', iris2='#7a4a22', size=0.62, pupil=0.35, sclera='#d8cec0', fwd=0.12), sss='#c08060',
                   body=dict(faceSize=0.66, hipY=0.8, eyeY=round(float(sk['eye_l'][1]), 3), backY=round(float(q.top(0)[0][1]), 3), length=1.15, girth=0.26),
                   ears=dict(down=[0.1, 0, -0.7], back=[-0.8, 0, -0.2]), jawRad=0.38, fur=dict(len=0.010, density=16, droop=0.8),
                   face=dict(rest=dict(smileL=0.25, smileR=0.25), gain=dict(jawOpen=1.3, lipUpL=1.8, lipUpR=1.8, lipDown=1.6)))
    emit(None, lk, None, 'donkey')


if __name__ == '__main__':
    main({'donkey': build_donkey})
