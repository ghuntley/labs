"""Puss in Boots."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from people import *
from quad import *
from hair import *
from wardrobe import *

GINGER = '#c46a26'; RUST = '#93461a'; CREAM = '#e6cfae'; STRAW = '#d8965a'


def cat_clay():
    c = Clay(); c.k = 0.02
    c.cone((0, -0.17, -0.018), (0, -0.03, -0.016), 0.058, 0.056, k=0.03, flat=(1.0, 1.05), up=(0, 0, 1))
    c.ell((0, 0.010, -0.016), (0.084, 0.064, 0.078), k=0.03, e=2.15)         # cranium
    c.ell((0, -0.030, 0.002), (0.084, 0.050, 0.066), k=0.03)                 # cheeks mass
    c.ell((0, -0.034, 0.040), (0.040, 0.034, 0.036), k=0.03)                 # muzzle
    c.cone((0, 0.010, 0.054), (0, -0.024, 0.080), 0.013, 0.012, k=0.018)     # bridge
    c.ell((0, -0.028, 0.085), (0.011, 0.008, 0.008), k=0.007)                # nose
    c.ell((0, -0.066, 0.056), (0.019, 0.012, 0.018), k=0.014)                # chin
    eye = A(0.036, 0.0, 0.044); er = 0.0215
    edir = norm(A(0.22, 0.0, 1)); eR = frame(edir); E = lambda x, y, z: eye + eR @ A(x, y, z)
    with c.mirror():
        c.ell((0.056, -0.034, 0.010), (0.036, 0.034, 0.044), k=0.03)         # ruff
        c.ell((0.016, -0.045, 0.074), (0.018, 0.014, 0.016), k=0.010)        # whisker pad
        c.ell(E(0, 0, -0.010), (0.032, 0.030, 0.026), eR, k=0.02)            # orbit
        c.tube([E(-0.018, 0.026, 0.008), E(0.004, 0.030, 0.010), E(0.026, 0.022, -0.002)], [0.010, 0.012, 0.009], k=0.018)
        c.ell(E(0.010, -0.030, -0.002), (0.026, 0.016, 0.022), eR, k=0.018)
    with c.mirror():
        c.ell(E(0, 0, 0.034), (0.027, 0.024, 0.022), eR, k=0.012, mode='sub')
    return c, dict(eye=eye, er=er, edir=edir, eR=eR, E=E)


def tabby(u, v, f=60, w=0.35, seed=0):
    """Broken tabby stripes across coordinate v."""
    P = np.stack([u, v, np.zeros_like(u)], 1)
    n = fbm(P, f * 0.3, 2, seed); n2 = fbm(P * A(1, 3, 1), f * 1.2, 2, seed + 3)
    s = np.sin((v + n * 0.6 / f) * f * 2 * np.pi)
    return sstep(1 - w * 2 - 0.45, 1 - w * 2 + 0.45, s + n2 * 0.6)


def big_eyes(r, grow=0.30, open_u=1.5, open_l=1.6):
    """Swell both sockets about the eyeball centres and open the lids wide."""
    h, V, a = r.h, r.V, r.m.a; er = r.er
    d = r.lid_deform(1, -open_u, -open_l) + r.lid_deform(-1, -open_u, -open_l)
    for s in (1, -1):
        c, R = h.eye_frame(s); q = (V + d) - c; l = np.linalg.norm(q, axis=1) / er
        w = (1 - sstep(1.25, 2.6, l)) * sstep(-0.2, 0.9, V[:, 0] * s / er) * (a['bag'] == 0)
        w = np.where((a['feat'] == 2) & (a['eside'] == s), np.maximum(w, 1 - sstep(1.0, 1.8, a['ek'])), w)
        w = np.where(a['feat'] == 1, w * (1 - sstep(0.2, 0.7, a['mring'])), w)
        d = d + q * (grow * w)[:, None]
    r.add('bigeyes', d)


def whiskers(fp, root, n=6, L=0.075, r=0.0006):
    rng = np.random.default_rng(4); ms = []
    for i in range(n):
        f = i / (n - 1); p = A(root) + A(0.004 * (i % 2) + 0.006 * f, -0.010 * f, -0.003 * f)
        p = fp.onto(p[None], -0.001)[0][0]
        d = norm(A(1, lerp(0.18, -0.35, f) + rng.normal(0, 0.05), lerp(0.35, -0.05, (i * 0.618) % 1)))
        l = L * (0.75 + 0.3 * math.sin(f * 2.6 + 0.3))
        P = bez(p, p + d * l * 0.5 + A(0, 0.006, 0.004), p + d * l + A(0, -0.014, -0.012), n=6)
        ms.append(sweep(P, np.linspace(r, r * 0.3, 6), 3, cap=(False, False)))
    return merge(ms)


def cat_face(sk, o, k=1.0):
    c, I = cat_clay(); E = I['E']; er = I['er']
    ch = neck_chart(c, -0.078, 0.074, 0.09, zc=-0.012, neck=-0.098, zn=-0.018, tilt=26)
    yaw = math.degrees(math.atan2(I['edir'][0], I['edir'][2]))
    eye = dict(c=tuple(I['eye']), r=er, yaw=yaw, up=23, lo=22, w_in=60, w_out=66, tilt=12, thick=0.12, lid_up=36, lid_lo=24, crease=0.4, bulge=0.5, up_pk=0.42, lo_pk=0.58, up_pw=0.8, lo_pw=0.8, reach=(1.6, 1.55, 1.3))
    my = -0.0545
    mouth = dict(y=my, w=0.027, curve=0.001, curve2=-0.004, lip_u=0.0025, lip_l=0.0035, full_u=0.001, full_l=0.002, bow=0.0, roll=0.003, gap=0.0002,
                 depth=0.045, open_h=0.02, reach=(1.4, 0.012, 0.014), corner_in=0.0015)
    jaw = dict(hinge=(0, -0.035, 0.0), open=20, neck=((0, -0.088, 0.0), (0, 1, 0.7)), neck_w=0.025, corner=0.35)
    h = Head(c, ch, eye, mouth, jaw, chin=(0, -0.078, 0.04), r_mid=10, c_ew=12, c_side=14, r_top=10, r_nk=4, r_ch=4, c_m=12)
    r = FaceRig(h, cheek=(0.052, -0.036, 0.058), brow=tuple(E(0, 0.030, 0.02)), nose=(0, -0.028, 0.094), smile=1.1, browA=0.8, fs=0.075, U=0.028, cheek_r=0.9)
    big_eyes(r)
    fp = FaceParts(h, r, sk, o, dict(cls='fur', col=GINGER, lip='#4a2a24', lipA=0.8, lipR=0.5, blush=GINGER, blushA=0, shadow='#7a3a14', socketA=0.2, lid='#b87040', lidA=0.6,
                                     liner='#2a1810', linerA=1.0, rough=0.8, mottle=0.06, teeth='#f0e8d8', cavity='#3a1010', gum='#b05058', tongue='#c86070', brow='#a85a24', browA=0.3, mag=2.0, seamA=0.7, uvk=1.6), k)
    I.update(crown=0.074, chin=-0.078, W=0.084, zc=-0.016, p=dict(necklen=0.04)); fp.I = I
    ec = I['eye']; eR = I['eR']

    def paint(t, Q, L):
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        n = fbm(L, 60, 2, 3) * 0.006 + fbm(L * A(1, 1, 0.4), 300, 2, 8) * 0.003
        t.mix(STRAW, np.clip(0.4 + fbm(L, 25, 3, 1), 0, 1) * 0.35)
        # forehead stripes fanning back over the crown
        ang = np.arctan2(y - 0.0, z + 0.01)
        fan = x * (1 - 0.35 * sstep(0.02, 0.07, y)) + 0.004 * np.sin(ang * 5)
        st = tabby(ang * 0.08, fan, 62, 0.28, 2) * sstep(0.030, 0.048, y + n) * sstep(0.06, 0.035, x)
        st = np.maximum(st, tabby(ang * 0.08, x * 0.8 + 0.01, 45, 0.3, 5) * sstep(0.0, -0.05, z) * 0.8)
        # cheek stripes sweeping back from the eye
        cs = tabby(z + x, y + (x - 0.05) * 0.4 + z * 0.3, 55, 0.25, 7) * sstep(0.055, 0.075, x + n) * sstep(0.0, -0.015, y) * sstep(-0.06, -0.04, y)
        t.mix(RUST, np.maximum(st, cs) * 0.72)
        # pale rings around the eyes and brows
        q = (Q - ec) @ eR; d = np.hypot(q[:, 0] / 1.15, q[:, 1]) / er
        ring = sstep(1.65, 1.2, d + n * 40) * sstep(-0.5, 0.5, q[:, 2] / er) * sstep(0.1, 0.6, np.abs(q[:, 1]) / er)
        t.mix(CREAM, ring * np.where(q[:, 1] > 0, 0.6, 0.45) * (1 - t['lidm'] * 0.7))
        t.mix('#3a2014', sstep(1.05, 0.9, d) * 0.35)
        # muzzle and chin
        muz = falloff(Q, A(0.016, -0.047, 0.082), A(0.030, 0.022, 0.04)) * 1.6 + falloff(Q, A(0, -0.066, 0.065), A(0.032, 0.022, 0.05)) * 1.6
        muz = np.clip(muz + n * 60, 0, 1) * sstep(0.03, 0.05, z)
        throat = sstep(-0.07, -0.10, y + n) * sstep(0.05, 0.02, x + n) * sstep(-0.01, 0.02, z)
        t.mix(CREAM, np.maximum(sstep(0.2, 0.8, muz), throat * 0.8) * 0.92)
        # whisker spots
        w = worley(L, 260, 4); t.mix('#a07050', sstep(0.25, 0.1, w[:, 0]) * falloff(Q, A(0.02, -0.045, 0.088), 0.016) * 0.8)
        # philtrum
        t.mix('#4a2a20', sstep(0.0016, 0.0006, x) * sstep(-0.034, -0.037, y) * sstep(my - 0.002, my + 0.001, y) * (z > 0.06))
        # nose leather
        ny = y + 0.027; nw = 0.010 * np.clip((ny + 0.010) / 0.014, 0, 1) + 0.001
        nose = sstep(0.0012, -0.0008, np.maximum(x - nw, ny - 0.0055)) * sstep(0.078, 0.084, z)
        t.mix('#6a3028', sstep(0.002, 0.0005, np.maximum(x - nw, ny - 0.0055)) * sstep(0.078, 0.084, z) * 0.8)
        t.mix('#b0605a', nose); t.rough = lerp(t.rough, 0.35, nose)
        t.mix('#3a1814', falloff(Q, A(0.006, -0.030, 0.093), A(0.004, 0.002, 0.008)) * 0.9)
        lo = sstep(-0.075, -0.10, y)
        if lo.max() > 0:
            keep = t.col.copy(); t.col = np.tile(rgb(GINGER), (t.n, 1)); coat(t); t.col = lerp(keep, t.col, lo[:, None])
        STR(t)
    m = h.m; a = m.a; V = m.v
    p1 = np.where(a['bag'] > 0, 0, 1.0) * np.where(a['feat'] == 2, sstep(1.0, 1.9, a['ek']), 1) * np.where(a['feat'] == 1, 1 - sstep(0.2, 0.6, a['mring']), 1)
    p1 = p1 * (1 - falloff(V, A(0, -0.028, 0.09), 0.02)) * lerp(0.55, 1.0, sstep(0.03, 0.07, np.abs(V[:, 0])) )
    m.a['p1'] = np.maximum(p1, (V[:, 2] < 0.0) * 1.0 * (a['bag'] == 0))
    fp.brows([(0.016, 0.026), (0.030, 0.033), (0.046, 0.034), (0.060, 0.027)], 0.003, 0.0008, col='#b8703a', taper=(0.8, 1, 0.3), hairs=12, hairlen=1.5, sink=0.8)
    fp.skin(paint)
    sp = skin_part(fp)[0]; sp.a['duv'] = fur_uv(fp.W(sp.v)) * 1.5
    fp.lashes(length=0.12, col='#2a1810', n=14, clump=0)
    fp.teeth(n=8, h=0.006, w=0.020, fangs=1.3, over=0.2)
    fp.tongue()
    wm = M('gloss', '#f2ece0', 0.4, dens=0.2)
    wk = whiskers(fp, (0.020, -0.041, 0.088))
    for g in (wk, wk.mirrored()):
        g.fill('ao', 1.0); fp.add(g, wm, follow=0.8, only=[s for s in fp.names if s.startswith(('smile', 'frown', 'sneer', 'cheek', 'lipUp', 'puff', 'wide'))])
    return fp


STR = strands((0.3, 1, 0.8), 500, 0.10, 0.0003)


def cat_ears(fp):
    base = A(0.056, 0.046, -0.012); d = norm((0.55, 0.83, 0.05))
    e, P = long_ear(base, d, 0.062, 0.030, face=(0.35, 0.0, 1), th=0.22, n=10, seg=12, cup=0.55, shape=[(0, 0.9), (0.2, 1.0), (0.55, 0.72), (0.85, 0.35), (1, 0.06)])
    e.a['p1'] = 0.5 * (1 - e.a['inner'])
    fp.ears(e, base, P[-1], fur_mat(GINGER, [lambda t: (t.mix('#c88a80', t['inner'] * 0.9), t.mix(CREAM, t['inner'] * sstep(0.3, 0.8, t['ex']) * 0.7), t.mix(RUST, sstep(0.6, 1, t['t']) * (1 - t['inner']) * 0.5))]))


def face_preview(sk, o, k):
    fp = cat_face(sk, o, k); cat_ears(fp); fp.fs = 0.24; return fp


EYES = dict(face=dict(iris='#5a7a3a', iris2='#a8a850', size=0.72, pupil=0.45, slit=0.25, sclera='#d8d0c0', fwd=0.12, big=0.30))


HK = 1.22
HO = A(0, 0.70 - 0.074 * HK, 0.015)


def cat_body(fp):
    sy = 0.455
    J = dict(hips=(0, 0.25, 0), spine=(0, 0.30, 0), chest=(0, 0.36, 0), upperchest=(0, 0.415, -0.005), neck=(0, 0.48, -0.005), head=tuple(fp.W((0, -0.06, -0.015))),
             clavicle=(0.02, sy, -0.005), upperarm=(0.088, sy, -0.008), forearm=(0.185, sy, -0.008), hand=(0.272, sy, -0.008),
             thigh=(0.055, 0.235, 0), shin=(0.062, 0.135, 0.008), foot=(0.064, 0.04, -0.01), toe=(0.066, 0.012, 0.045))
    b = Body(0.72, J)
    b.trunk([(0.180, 0.02, 0.02, 0.02, 0), (0.195, 0.07, 0.065, 0.06, 0), (0.235, 0.100, 0.092, 0.078, 0.005), (0.29, 0.110, 0.108, 0.082, 0.008),
             (0.345, 0.106, 0.104, 0.080, 0.006), (0.40, 0.097, 0.090, 0.075, 0.0), (0.44, 0.092, 0.080, 0.072, -0.005), (0.47, 0.082, 0.070, 0.068, -0.006),
             (0.50, 0.064, 0.062, 0.062, -0.006), (0.53, 0.05, 0.05, 0.05, -0.006)])
    b.blob((0, 0.28, 0.045), (0.092, 0.09, 0.08), k=0.04)
    for c in (b.clay, b.torso): c.ref(fp.h.clay, 0, k=0.03, c=tuple(fp.o), scale=fp.k)
    ua, fa, ha = b['upperarm'], b['forearm'], b['hand']
    b.clay.ell(ua + A(0.005, -0.005, 0), (0.036, 0.034, 0.036), k=0.02, tag='upperarm_l', sym=True)
    b.limb(ua, fa, [0.033, 0.032, 0.028, 0.026], 'upperarm', k=0.015)
    b.limb(fa, ha, [0.026, 0.026, 0.023, 0.021], 'forearm', k=0.01)
    th, sh, ft = b['thigh'], b['shin'], b['foot']
    b.limb(th + A(0, 0.01, 0), sh, [0.050, 0.045, 0.034], 'thigh', k=0.025)
    b.limb(sh, ft, [0.033, 0.030, 0.025, 0.023], 'shin', k=0.012)
    b.mesh(0.004, 8000)
    std_helpers(b, belly=((0, 0.29, 0.05), (0.1, 0.09, 0.09), 0.008))
    return b


def coat(t):
    P, N = t.P, t.N; x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    n = fbm(P, 40, 2, 3) * 0.012 + fbm(P * A(1, 0.3, 1), 200, 2, 8) * 0.006
    t.mix(STRAW, np.clip(0.4 + fbm(P, 18, 3, 1), 0, 1) * 0.35)
    armw = sstep(0.10, 0.13, x) * sstep(0.40, 0.42, y)
    legw = sstep(0.23, 0.19, y)
    # flank stripes curving down from the spine
    u = np.arctan2(x, -z) * 0.09
    st = tabby(u, y + u * 0.6, 20, 0.25, 3) * (1 - armw) * (1 - legw) * (0.5 + 0.5 * sstep(-0.3, 0.3, fbm(P, 15, 2, 9)))
    st = np.maximum(st, sstep(0.016, 0.006, x + n * 0.5) * (z < -0.02) * 0.8)
    st = np.maximum(st, tabby(z + y, x, 28, 0.25, 4) * armw * sstep(-0.6, 0.2, N[:, 1]))
    st = np.maximum(st, tabby(z + x, y, 30, 0.25, 5) * legw)
    t.mix(RUST, st * 0.5)
    # cream bib and belly
    wdt = interp([(0.17, 0.03), (0.24, 0.065), (0.31, 0.062), (0.40, 0.045), (0.47, 0.045), (0.52, 0.045)], y)
    bib = sstep(0.025, -0.02, x - wdt + n * 1.5) * sstep(0.0, 0.04, z) * (1 - armw)
    t.mix('#dcb48a', bib * 0.6); t.mix(CREAM, sstep(0.5, 1, bib) * 0.55)
    t.mix(CREAM, sstep(0.22, 0.28, x + n) * armw * 0.8)
    t.mix(CREAM, sstep(0.08, 0.03, y + n) * 0.8)


def paw(b):
    m, hi = hand(b, L=0.068, W=0.056, T=0.032, nf=4, flen=0.62, fr=1.12, thumb=0.75, spread=1.3, tris=700, wrist=0.021, curl=0.25, tip=1.0, knuckle=0.5, web=1.6)
    return m, hi


def paw_mat():
    def P(t):
        t.mix('#c88a84', sstep(0.6, 0.9, t['palm']) * 0.8); t.mul(1 + 0.06 * t.noise(200, 2))
    return fur_mat(CREAM, [P], p1=0.5)


def hind_paw(b):
    ft = b['foot']; c = Clay(); x = ft[0]
    c.ell((x, 0.018, 0.022), (0.027, 0.020, 0.040), k=0.01)
    c.cone((x, 0.02, -0.008), (x, 0.07, -0.006), 0.022, 0.022, k=0.012)
    for i in range(4):
        o = (i - 1.5) * 0.0135; c.ell((x + o, 0.014, 0.058 - abs(o) * 0.4), (0.0085, 0.013, 0.013), k=0.004)
    c.plane((x, 0, 0), (0, -1, 0), k=0.003)
    m = c.mesh(0.002, tris=500)
    tz = sstep(0.03, 0.055, m.v[:, 2]); sz = sstep(0.03, 0.065, m.v[:, 1])
    b.sk.blend(m, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz})
    return m


def cat_boot(b):
    ft = b['foot']; x = ft[0]; c = Clay()
    c.ell((x, 0.026, 0.030), (0.036, 0.028, 0.055), k=0.012, e=2.4)
    c.ell((x, 0.022, 0.070), (0.034, 0.022, 0.032), k=0.015)
    c.ell((x, 0.03, -0.015), (0.032, 0.032, 0.034), k=0.012)
    c.cone((x, 0.03, -0.008), (x, 0.16, 0.004), 0.035, 0.046, k=0.015)
    c.folds(0.0025, 260, (0, 1, 0.3), 3, 20, c=(x, 0.07, 0), r=(0.06, 0.04, 0.06))
    c.plane((x, 0.0, 0), (0, -1, 0), k=0.003)
    c.plane((x, 0.175, 0), (0, 1, 0), k=0.003)
    m = c.mesh(0.0025, tris=800)
    m.a['sole'] = sstep(0.014, 0.008, m.v[:, 1])
    # flared cuff folded over
    a = np.linspace(0, 2 * np.pi, 20, endpoint=False); G = []
    for yy, r in ((0.185, 0.036), (0.19, 0.050), (0.178, 0.056), (0.150, 0.060), (0.125, 0.064), (0.123, 0.060), (0.15, 0.040)):
        wob = 1 + 0.05 * np.sin(a * 3 + 1)
        G.append(np.stack([x + np.sin(a) * r * wob, yy + 0.012 * np.cos(a) * (r > 0.05) * 0.8 + 0 * a, 0.004 + np.cos(a) * r * wob], 1))
    cf = grid(np.array(G), close_u=True, flip=True)
    cf.a['hem'] = np.abs(cf.a['along'] if 'along' in cf.a else cf.a['g'][:, 1] - 0.62) * 0.2
    for q in (m, cf):
        tz = sstep(0.03, 0.07, q.v[:, 2]) * sstep(0.07, 0.04, q.v[:, 1]); sz = sstep(0.035, 0.08, q.v[:, 1]); kz = sstep(0.13, 0.19, q.v[:, 1]) * 0.4
        b.sk.blend(q, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz * (1 - kz), 'thigh_l': sz * kz})
    return m, cf


def cavalier():
    """Hat in head space: crown, wide brim cocked up on the left, band. Returns (felt, band, plume path)."""
    n = 48; a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    rx, rz = 0.088, 0.090
    # cocked side: left-back
    cock = np.exp(-(((a - 1.9 + np.pi) % (2 * np.pi) - np.pi) / 0.75) ** 2)
    wave = 0.006 * np.sin(a * 2 + 0.5) + 0.004 * np.sin(a * 3 + 2)
    prof = [(0.0, 0.088), (0.35, 0.087), (0.62, 0.080), (0.82, 0.064), (0.93, 0.040), (0.98, 0.018), (1.0, 0.0)]
    G = []
    for r, y in prof:
        dent = -0.010 * np.exp(-((a - 0.0) / 0.8) ** 2) * (y > 0.03) * (r < 0.9) - 0.006 * (1 - r)
        pinch = 1 - 0.10 * np.exp(-((np.abs(a) - 0.6) / 0.3) ** 2) * sstep(0.01, 0.06, y)
        G.append(np.stack([np.sin(a) * rx * max(r, 0.02) * pinch, y + dent + 0 * a, np.cos(a) * rz * max(r, 0.02) * pinch], 1))
    brim = 0.068
    def bring(f, dy=0.0):
        R = brim * f
        ang = cock * 1.35 * max(f, 0) ** 0.8                      # fold upward
        out = R * np.cos(ang); up = R * np.sin(ang) - 0.014 * max(f, 0) ** 1.5 * (1 - cock) + wave * f
        return np.stack([np.sin(a) * (rx + out), up + dy, np.cos(a) * (rz + out)], 1)
    for f in (0.0, 0.25, 0.5, 0.75, 1.0): G.append(bring(f, 0.003))
    G.append(bring(1.03, 0.0)); G.append(bring(1.0, -0.003))
    for f in (0.7, 0.4, 0.1, -0.3): G.append(bring(f, -0.003))
    G.append(np.stack([np.sin(a) * rx * 0.6, 0.03 + 0 * a, np.cos(a) * rz * 0.6], 1))
    G = np.array(G)
    m = grid(G, close_u=True, flip=True)
    bd = band(np.stack([np.sin(a) * rx * 0.985, 0.014 + 0 * a, np.cos(a) * rz * 0.985], 1), 0.016, 0.004)
    return m, bd


def plume(P, w=0.035, n=7, seed=2):
    """Fluffy ostrich plume: crossed feather cards plus a soft core."""
    rng = np.random.default_rng(seed); P = np.asarray(P, float); T, B, N = frames_along(P, (1, 0, 0)); t = np.linspace(0, 1, len(P))
    C = []
    for i in range(n):
        an = i / n * np.pi + rng.uniform(-0.2, 0.2); up = B * math.cos(an) + N * math.sin(an)
        off = (B * math.sin(an) - N * math.cos(an)) * rng.uniform(-0.2, 0.2) * w
        C.append(card(P + off * np.sin(np.pi * t)[:, None], w * rng.uniform(0.8, 1.1), up=up, seed=rng.random(), taper=(0.8, 1.0, 0.9), cols=3, bend=0.3))
    core = sweep(P, w * 0.55 * np.sin(np.pi * np.clip(t, 0.03, 0.97) ** 0.7) + 0.002, 8, capn=1)
    return core, cards_merge(C)


def build(looks):
    fp = cat_face(Skel(), HO, HK); b = cat_body(fp); fp.sk = sk = b.sk; fp.place(); cat_ears(fp)
    hm, hi = paw(b)
    std_sockets(b, hi['grip'], fp.W((0, 0.074, -0.015)), fp.W(fp.h.mouth_c))
    base = Look('puss:base', sk, 0.72)

    def nw(P, L):
        w = sstep(-0.105, -0.065, L[:, 1] + 0.3 * np.clip(L[:, 2], -0.1, 0.1)); return {'head': w, 'neck': (1 - w) * 0.6, 'upperchest': (1 - w) * 0.4}
    body = join_neck(b, fp, nw, gap=0.012, rows=3, blend=0.03)
    base.add_face(fp, nw)
    body.a['p1'] = np.ones(len(body.v)) * (1 - 0.4 * sstep(0.2, 0.28, np.abs(body.v[:, 0]))); body.a['duv'] = fur_uv(body.v) * 1.5
    fm = fur_mat(GINGER, [coat, STR])
    base.add(body, fm, name='body')
    base.add(hm, paw_mat(), sym=True, name='paw')
    # tail
    t0 = A(0, 0.235, -0.065)
    TP = curve([t0, t0 + A(0, -0.04, -0.06), t0 + A(0, -0.09, -0.13), t0 + A(0.01, -0.11, -0.21), t0 + A(0.03, -0.09, -0.27), t0 + A(0.05, -0.05, -0.30)], 20)
    tt = np.linspace(0, 1, 20); tail = sweep(TP, 0.026 - 0.007 * tt, 10, capn=3)
    tail.a['duv'] = tail.a['uv'] * 1.5
    tm = fur_mat(GINGER, [vary(0.06, 30), lambda t: t.mix(RUST, sstep(0.2, 0.7, np.sin(t['t'] * 44)) * 0.7), lambda t: t.mix('#6a3010', sstep(0.88, 0.95, t['t']))])
    quad_tail(b, base, [(tail, tm, 'body')], TP, sway=0.10, hz=0.35, axis=[0, 1, 0])
    # the hat rides on its own helper so it can come off
    sk.add('hat', 'head', fp.W((0, 0.03, -0.012)), k='hat', on='chest', at=[0.0, -0.06, 0.14], rot=[1.25, -2.2, 0], arc=0.12)
    for m in base.meshes('body'): apply_helpers(b, m)
    base.ao()
    emit_base(base, 'puss')
    meta = dict(parts=base.meta['parts'], eyes=fp.eye_def(**EYES['face'], bigIris=0.25, bigPupil=0.75, range=0.7), sss='#e08050',
                body=measure(b, faceSize=0.30, armDown=70), ears=dict(down=[0, 0, -0.5], back=[-0.5, 0.3, -0.5]), jawRad=0.35,
                fur=dict(len=0.007, density=34, droop=0.6),
                face=dict(bigWide=0.0, rest=dict(smileL=0.15, smileR=0.15), gain=dict(jawOpen=1.3, browDnL=1.4, browDnR=1.4, browUpL=1.3, browUpR=1.3, frownL=1.4, frownR=1.4, eyeWide=1.3),
                          expressions=dict(pleading=dict(bigeyes=1.0, browInL=0.8, browInR=0.8, frownL=0.4, frownR=0.4, pupil=1.0, tears=0.4, gazeY=0.08))))
    for lw in looks:
        lk = Look('puss:' + lw, sk, 0.72, meta)
        if lw != 'noboots': lk.meta['ears'] = dict(meta['ears'], tuck=[-0.4, 0, -0.6, 0.35])
        if lw == 'noboots':
            lk.add(hind_paw(b), fur_mat(CREAM, [vary(0.06, 60)], p1=0.6), sym=True, name='foot')
        else:
            outfit(b, fp, lk)
            if lw == 'cape': cloak(b, lk)
        emit(b, lk, base, 'puss_' + lw, 256 if lw == 'noboots' else 512)


def outfit(b, fp, lk):
    sk = b.sk
    blk = '#2c2826'
    up, cf = cat_boot(b)
    lm = leather(blk, 0.42, '#5a504a', extra=[lambda t: t.mix('#141210', t['sole']), folds(0.0012, 220, (0, 1, 0.4), 3, 1, 0.12), grime(0.0, 0.06, '#5a4a3a', 0.35, 40)])
    lk.add(up, lm, sym=True, name='boot')
    lk.add(cf, leather('#332d2a', 0.45, '#5a504a', extra=[trim('#7a1c18', 0.012, 0, 'hem', rough=0.5)]), sym=True, name='cuff')
    # belt
    T = Tailor(b); a = np.linspace(-np.pi, np.pi, 40, endpoint=False)
    yb = 0.29 - 0.012 * np.cos(a) + 0.008 * np.sin(a)
    R = T.at(a, yb, 0.006); bl = band(R, 0.022, 0.006); b.bind(bl, 4)
    lk.add(bl, leather('#3a2a20', 0.45, extra=[dots('#a0a0a0', 0.03, 0.2, 0.8, metal=1, coord=lambda t: (np.arctan2(t.x, t.z) * 0.1, t.y - 0.275))]), name='belt')
    i = np.argmin(np.abs(a + 0.25)); n = norm((R[i] - A(0, R[i][1], 0)))
    lk.add(buckle(R[i] + n * 0.008, n, 0.03, 0.03, 0.0035), metal(SILVER, 0.3), 'spine')
    # hat
    felt, bd = cavalier()
    M4 = np.eye(4); M4[:3, :3] = rotm(-3, 0, 5) * 0.94; M4[:3, 3] = (0, 0.030, -0.012)
    hatm = M('felt', '#2a2624', 0.85, [vary(0.12, 40), stains('#4a4038', 0.3, 30, 0.3)])
    for m, mt in ((felt, hatm), (bd, leather('#5a1a16', 0.5))):
        m.xform(M4); lk.add(to_world(fp, m), mt, 'hat', group='body:hat', name='hat')
    P = curve([(0.07, 0.015, -0.03), (0.105, 0.06, -0.03), (0.115, 0.12, -0.05), (0.095, 0.165, -0.09), (0.05, 0.175, -0.14), (0.01, 0.15, -0.17)], 14)
    P = P @ M4[:3, :3].T + M4[:3, 3]
    core, cd = plume(P, 0.05, 10)
    core, cd = to_world(fp, core), to_world(fp, cd)
    pts = fp.W(resample(P, 4)); ch = dangle(b, core, pts, 'hat', 'plume', 'plume', col=0)
    bind_to(b, cd, core)
    lk.add(core, M('feather', '#b88010', 0.7, [vary(0.15, 80)]), group='body:hat', name='plume')
    lk.add(cd, M('plume', '#c08810', 0.7, [lambda t: t.mix('#d8a820', t['t'] * 0.4)], dens=0.5), group='body:hatcards', name='plume')


def cloak(b, lk):
    mat = fabric('#2a2624', 'cloth', 0.85, extra=[vfolds(0.002, 90, 0.1), lining('#3a1a18'), grime(0.15, 0.3, '#4a3c30', 0.4, 30)])
    cape(b, lk, mat, length=0.85, width=1.1, spread=1.7, y0=0.50, n=24, rows=14, folds=5, famp=0.03, chains=4, segs=3, gap=0.03, flare=0.2)
    T = Tailor(b); a = np.linspace(0.6, 2 * np.pi - 0.6, 24)
    P = T.at(a, np.full(24, 0.495), 0.008); cl = sweep(P, 0.010, 8, capn=2); b.bind(cl, 2); lk.add(cl, mat.but(paint=[vary(0.08, 30)]))
    for s in (1, -1):
        p = T.at(np.array([s * 0.6]), np.array([0.495]), 0.02)[0]; lk.add(gem(p, (s * 0.5, 0, 1), 0.008), metal(SILVER, 0.3), 'upperchest')


if __name__ == '__main__':
    main({'boots': build, 'cape': build, 'noboots': build})
