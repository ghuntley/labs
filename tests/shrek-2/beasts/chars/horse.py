"""Horses: carriage horses in three coats and a barded warhorse. One body, recoloured per look."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from beast import *

WHITE, MANE, MANE2 = '#e4e0d8', '#d8d0c0', '#ece6da'
STR = strands((0, 1, 0.6), 200, 0.04, 0.0003)
MX = Axis(30, (0, -0.270, 0.235))     # mouth frame: origin at the centre of the lips
SK = 1.1
SO = A(0, 2.0 - 0.10 * SK, 0.92)
COATS = {'white': ('#ffffff', '#f4ecdc'), 'brown': ('#8a5430', '#2e2018'), 'black': ('#3a3634', '#24201e'), 'armored': ('#ffffff', '#f4ecdc')}


def head_clay():
    c = Clay(); c.k = 0.03; s = 0.9
    c.cone((0, -0.10, -0.06), (0, -0.46, -0.18), 0.092 * s, 0.118 * s, k=0.06, flat=(0.85, 1.2), up=(0, 0, 1))
    rows = [(-0.372, 0.010, 0.160, 0.130), (-0.362, 0.042, 0.195, 0.095), (-0.338, 0.062, 0.222, 0.045), (-0.308, 0.075, 0.238, -0.010),
                       (-0.272, 0.084, 0.250, -0.060), (-0.238, 0.090, 0.266, -0.095), (-0.200, 0.094, 0.270, -0.120), (-0.162, 0.100, 0.252, -0.138),
                       (-0.125, 0.108, 0.218, -0.148), (-0.088, 0.114, 0.176, -0.152), (-0.050, 0.114, 0.134, -0.152), (-0.020, 0.111, 0.102, -0.150),
                       (0.010, 0.108, 0.082, -0.145), (0.045, 0.102, 0.070, -0.134), (0.072, 0.090, 0.054, -0.114), (0.092, 0.062, 0.024, -0.086), (0.102, 0.010, -0.025, -0.045)]
    rows = [(y, w * (0.9 if y < -0.1 else 0.95), f, b) for y, w, f, b in rows]
    c.loft(silhouette(rows, 2.4), k=0.05)
    eye = A(0.058, 0.0, 0.040); er = 0.032
    edir = norm(A(0.42, 0.0, 0.9)); eR = frame(edir)
    E = lambda x, y, z: eye + eR @ A(x, y, z)
    with c.mirror():
        c.ell((0.070 * s, -0.130, 0.005), (0.078 * s, 0.115, 0.120), (-30, 0, 0), k=0.05)   # jowl
        c.ell((0.048, -0.178, 0.208), (0.046, 0.052, 0.055), k=0.035)              # nostril wing
        c.ell(E(0, 0, -0.020), (0.058, 0.054, 0.042), eR, k=0.03)                  # orbit
        c.tube([E(-0.042, 0.046, 0.016), E(0.0, 0.056, 0.020), E(0.046, 0.040, -0.002)], [0.020, 0.026, 0.019], k=0.03)   # brow
        c.ell(E(0.020, -0.068, -0.006), (0.054, 0.038, 0.044), eR, k=0.03)         # cheek under eye
    c.ell((0, 0.046, 0.040), (0.04, 0.035, 0.035), k=0.03)
    c.ell((0, -0.215, 0.198), (0.084 * s, 0.085, 0.082), (20, 0, 0), k=0.04, e=2.3)    # muzzle pad
    c.ell((0, -0.325, 0.170), (0.054, 0.046, 0.058), k=0.035)                      # chin
    with c.mirror():
        c.ell(E(0, 0, 0.053), (0.049, 0.041, 0.037), eR, k=0.018, mode='sub')
        nos = nostril(c, (0.066, -0.178, 0.258), (-0.4, 0.8, -0.45), 0.027, 0.014, 0.022, 0.6)
    I = dict(eye=eye, er=er, edir=edir, eR=eR, E=E, nos=nos)
    return c, I


def head_chart(c):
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


def coat(t):
    P, N = t.P, t.N; y, z = P[:, 1], P[:, 2]
    t.mix('#cfcac2', np.clip(0.5 + fbm(P, 4, 3, 2), 0, 1) * 0.5)
    t.mix('#b8b2aa', sstep(0.0, -0.8, N[:, 1]) * 0.35)
    w = worley(P, 14, 3); t.mix('#c8c2ba', sstep(0.1, 0.5, w[:, 0]) * 0.3 * sstep(0.9, 1.2, y) * sstep(0.6, 0.2, z))
    t.mix('#8a847e', sstep(0.6, 0.2, y) * 0.7)


def face(sk):
    c, I = head_clay(); E = I['E']; at = MX
    ch = head_chart(c)
    yaw = math.degrees(math.atan2(I['edir'][0], I['edir'][2]))
    eye = dict(c=tuple(I['eye']), r=I['er'], yaw=yaw, pitch=0, up=24, lo=22, w_in=60, w_out=62, tilt=4, thick=0.2, lid_up=42, lid_lo=28, crease=0.7, reach=(1.6, 1.7, 1.5))
    mp = [at(0.02, 0), at(0.008, 0, 0.045), at(-0.025, 0, 0.072), at(-0.065, 0.004, 0.086), at(-0.105, 0.014, 0.092)]
    mouth = dict(path=[tuple(p) for p in mp], w=0.093, lip_u=0.016, lip_l=0.016, full_u=0.003, full_l=0.005, bow=0.0, taper_u=0.5, taper_l=0.5, roll=0.007,
                 depth=0.13, open_h=0.04, reach=(1.3, 0.05, 0.045), inward=tuple(-at.d), corner_in=0.004, bagw=0.72)
    jaw = dict(hinge=(0, -0.12, -0.02), open=20, neck=((0, -0.37, 0.06), (0, 0.6, 1)), neck_w=0.06, corner=0.25, band=0.5)
    h = Head(c, ch, eye, mouth, jaw, res=0.75, chin=tuple(at(-0.09, -0.10)), mup=tuple(at.f), r_mid=16, r_ch=6, r_nk=4, c_ew=12, c_side=16, c_m=14, r_top=10, r_m=8, z0=1.0,
             level=True, even=15, col_u=0.5, c_ei=4)
    r = FaceRig(h, cheek=(0.12, -0.13, 0.10), brow=tuple(E(0, 0.055, 0.04)), nose=(0, -0.20, 0.28), smile=0.6, browA=0.8, pucker=0.6, cheek_r=1.0,
                fs=0.16, U=0.085, mframe=1, bup=(0, 1, 0), bfw=(0, 0, 1), sneerA=0.6)
    fp = FaceParts(h, r, sk, SO, dict(cls='fur', col=WHITE, lip='#8a807c', lipA=0.6, lipR=0.5, blush=WHITE, blushA=0, shadow='#8a8480', socketA=0.4, lid='#b8aea8', lidA=0.5,
                                      liner='#3a302c', linerA=0.9, rough=0.65, mottle=0.03, teeth='#e8e0c8', cavity='#3a1010', mag=1.6, sigma=0.2, uvk=1.8), SK)
    fp.I = I
    muzf = lambda L: sstep(-0.10, -0.02, at.S(L) + 0.25 * np.clip(at.F(L), -0.1, 0.15) + fbm(L, 30, 2, 3) * 0.012)

    def paint(t, Q, L):
        coat(t); muz = muzf(L); t.mask = np.ones(t.n)
        t.mix('#9a928e', muz * 0.8)
        t.mix('#6a5a58', I['nos'](Q, 1.8) * 0.5); t.mix('#2a1e1c', I['nos'](Q, 1.1) * 0.95)
        t.h = t.h - I['nos'](Q, 1.3) * 0.006
        STR(t); t.rough = lerp(t.rough, 0.55, muz)
    fur_mask(h, lambda L: 1 - 0.9 * muzf(L), 0.6)
    fp.skin(paint); coat_uv(fp)
    fp.lashes(length=0.28, col='#2a2018', n=14)
    fp.teeth(n=6, h=0.04, w=0.058, depth=0.018, arch=0.6, over=0.3, block=True, lh=0.8, gums=False)
    fp.tongue()
    return fp


def body(fp):
    J = dict(hips=(0, 1.20, -0.55), spine=(0, 1.19, -0.18), chest=(0, 1.19, 0.18), upperchest=(0, 1.23, 0.48), neck=(0, 1.36, 0.60),
             neck2=tuple(fp.W((0, -0.36, -0.15))), head=tuple(fp.W((0, -0.10, -0.07))),
             fleg1=(0.16, 1.15, 0.48), fleg2=(0.165, 0.88, 0.45), fleg3=(0.16, 0.49, 0.48), fhoof=(0.16, 0.15, 0.48),
             bleg1=(0.17, 1.20, -0.58), bleg2=(0.19, 0.90, -0.46), bleg3=(0.165, 0.55, -0.70), bhoof=(0.16, 0.15, -0.66))
    q = Quad(2.0, J)

    def trunk(c):
        c.k = 0.08
        zloft(c, [(-0.88, 0.03, 1.30, 1.20), (-0.84, 0.14, 1.41, 1.06), (-0.74, 0.22, 1.48, 0.99), (-0.57, 0.26, 1.50, 0.98), (-0.36, 0.26, 1.45, 0.97),
                  (-0.12, 0.27, 1.41, 0.93), (0.14, 0.265, 1.42, 0.91), (0.36, 0.245, 1.47, 0.92), (0.54, 0.215, 1.47, 0.97), (0.67, 0.16, 1.40, 1.03), (0.75, 0.04, 1.26, 1.15)])
        n1 = fp.W((0, -0.33, -0.137)); n0 = A(0, 1.22, 0.50)
        c.tube([n0, lerp(n0, n1, 0.4) + A(0, 0.02, -0.02), lerp(n0, n1, 0.75), n1], [0.25, 0.20, 0.165, 0.135], k=0.10, scale=(0.78, 1, 1))
        c.cone((0, 1.40, 0.36), n1 + A(0, 0.08, -0.05), 0.13, 0.08, k=0.12, flat=(0.8, 1.2), up=(0, 0, 1))   # crest
        c.ref(fp.h.clay, 0, k=0.06, c=tuple(fp.o), scale=fp.k)
        c.ell((0.085, 1.13, 0.62), (0.105, 0.15, 0.11), k=0.07, sym=True)       # breast
        c.ell((0.11, 1.32, -0.62), (0.16, 0.18, 0.23), k=0.08, sym=True)        # croup
    q.trunk(trunk)
    q.blob('fleg1', (0.17, 1.16, 0.46), (0.095, 0.25, 0.15), (20, 0, 0), k=0.08)
    q.seg('fleg1', 'fleg2', [0.115, 0.105, 0.085], k=0.06)
    q.seg('fleg2', 'fleg3', [0.082, 0.070, 0.052, 0.046], k=0.04)
    q.blob('fleg3', q['fleg3'], (0.050, 0.056, 0.054), k=0.025)
    q.seg('fleg3', 'fhoof', [0.040, 0.035, 0.035, 0.042], k=0.025)
    q.seg('fhoof', 'fhoof', [0.045, 0.041, 0.047], k=0.02, p1=q['fhoof'] + A(0, -0.07, 0.025))
    q.blob('bleg1', (0.17, 1.16, -0.58), (0.125, 0.28, 0.23), (-10, 0, 0), k=0.08)
    q.seg('bleg1', 'bleg2', [0.15, 0.135, 0.105], k=0.06)
    q.seg('bleg2', 'bleg3', [0.105, 0.085, 0.060, 0.048], k=0.05, bulge=(0, 0, -0.03))
    q.blob('bleg3', q['bleg3'] + A(0, 0.01, -0.02), (0.048, 0.058, 0.066), k=0.025)
    q.seg('bleg3', 'bhoof', [0.043, 0.037, 0.037, 0.043], k=0.025)
    q.seg('bhoof', 'bhoof', [0.046, 0.042, 0.048], k=0.02, p1=q['bhoof'] + A(0, -0.07, 0.025))
    q.mesh(0.012, 7000)
    return q


def loop(clay, c, ax, n=28, gap=0.012, up=(0, 1, 0), a0=0.0, a1=2 * np.pi, closed=True):
    """Points and normals around the clay in the plane through c normal to ax."""
    F = frame(ax, up); a = np.linspace(a0, a1, n, endpoint=not closed)
    D_ = np.outer(np.cos(a), F[:, 1]) + np.outer(np.sin(a), F[:, 0])
    t = clay.cast(np.tile(A(c), (n, 1)), D_, 1.2, mode=2); t[t < 0] = np.median(t[t > 0]) if (t > 0).any() else 0.1
    return A(c) + D_ * (t + gap)[:, None], D_


def strap_(clay, c, ax, w=0.04, th=0.01, gap=0.008, **kw):
    P, D_ = loop(clay, c, ax, gap=gap, **kw); return band(P, w, th, out=D_, closed=kw.get('closed', True))


def bridle(q, fp, lk, mat, stud):
    cl = q.clay; d = MX.d
    nose_c = fp.W(MX(-0.13, 0.07)); poll = fp.W((0, -0.06, -0.04))
    ms = [strap_(cl, nose_c, d, 0.035, 0.008), strap_(cl, fp.W((0, -0.02, -0.03)), norm(A(0, 0.3, 1)), 0.03, 0.008, a0=-1.3, a1=1.3, closed=False, n=14)]
    for s in (1, -1):
        pts = [fp.W(MX(-0.12, 0.0, s * 0.1)), fp.W((s * 0.13, -0.16, 0.04)), fp.W((s * 0.12, -0.06, -0.05)), fp.W((s * 0.07, 0.06, -0.09))]
        P = cl.project(curve(pts, 12), 0.01, 20, 0.004); N = cl.n(P, 0.005); ms.append(band(P, 0.03, 0.008, out=N, closed=False))
        lk.add(ring(P[0] + N[0] * 0.012, 0.03, 0.007, (0, 0, 90), 12, 5), stud, 'head')
    lk.add(merge(ms), mat, 'head', name='bridle')


def harness(q, fp, lk, mat, stud, pad):
    cl = q.torso; bridle(q, fp, lk, mat, stud)
    n0 = A(0, 1.30, 0.56); ax = norm(fp.W((0, -0.33, -0.137)) - A(0, 1.22, 0.50))
    P, D_ = loop(cl, n0 + ax * 0.06, ax, 32, 0.03)
    col = sweep(P, 0.05, 8, closed=True); q.bind(col, 2); lk.add(col, mat, name='collar')
    hame = sweep(P + D_ * 0.045, 0.014, 6, closed=True); q.bind(hame, 2); lk.add(hame, stud, name='hames')
    g = strap_(cl, (0, 1.18, 0.12), (0, 0, 1), 0.09, 0.012); q.bind(g, 2); lk.add(g, mat, name='girth')
    g = strap_(cl, (0, 1.18, 0.12), (0, 0, 1), 0.16, 0.03, 0.015, a0=-0.8, a1=0.8, closed=False, n=12); q.bind(g, 2); lk.add(g, pad, name='pad')
    g = strap_(cl, (0, 1.22, -0.55), (0, 0, 1), 0.06, 0.012, a0=-1.9, a1=1.9, closed=False, n=16); q.bind(g, 2); lk.add(g, mat)
    # traces running back along the flanks
    for s in (1, -1):
        zs = np.linspace(0.6, -0.85, 14); O_ = np.stack([np.full(14, s * 1.0), 1.15 - 0.05 * np.linspace(0, 1, 14), zs], 1)
        t = q.clay.cast(O_, np.tile([-s, 0, 0.], (14, 1)), 1.0); x = np.where(t > 0, 1.0 - t, 0.2); x = ndsmooth(x, 1.5)
        T = np.stack([s * (np.maximum(x, 0.24) + 0.03), O_[:, 1], zs], 1)
        m = band(T, 0.045, 0.012, out=np.tile([s, 0, 0.], (14, 1)), closed=False); q.bind(m, 3); lk.add(m, mat, name='trace')
        lk.add(blob(T[0], 0.03, 8, 5), stud, 'upperchest')
    top = q.top(0.12)[0]; lk.add(ring(top + A(0, 0.07, 0), 0.03, 0.008, (90, 0, 0), 12, 5), stud, 'chest')


def barding(q, fp, lk):
    cl = q.torso
    st = metal('#b4b8c0', 0.35, extra=[trim(GOLD, 0.03, 0, 'edge', rough=0.3), lambda t: (t.mul(0.85 + 0.15 * sstep(0, 0.1, (t.z * 8 + t.y * 3) % 1)), setattr(t, 'h', t.h + ((t.z * 8 + t.y * 3) % 1) * 0.01))])
    plainst = metal('#b4b8c0', 0.35, extra=[trim(GOLD, 0.025, 0, 'edge', rough=0.3)])
    red = fabric('#8e1c22', 'velvet', 0.8, extra=[gold_trim(0.05, 0, 'hem'), vfolds(0.006, 25, 0.1)])
    bridle(q, fp, lk, leather('#5a1a18'), metal(GOLD))
    # chanfron over the face
    G = []
    for f in np.linspace(0, 1, 10):
        c = fp.W(lerp(A(0, 0.03, -0.02), MX(-0.10, 0.06), f)); w = lerp(0.9, 1.1, f)
        P, _ = loop(q.clay, c, norm(fp.W(MX(-0.10, 0.06)) - fp.W((0, 0.03, -0.02))), 9, 0.015, up=MX.f, a0=-w, a1=w, closed=False); G.append(P)
    m = shell_from(np.array(G), False, 0.01, (True, True)); orient_out(m, fp.W((0, -0.15, 0.05)))
    lk.add(m, plainst, 'head', name='chanfron')
    tp = fp.W((0, 0.09, -0.03)); lk.add(spike(tp, tp + A(0, 0.16, 0.08), 0.025, seg=8), metal(GOLD), 'head')
    # crinet down the neck and peytral over the breast
    n0 = A(0, 1.22, 0.50); n1 = fp.W((0, -0.33, -0.137)); ax = norm(n1 - n0)
    G = np.array([loop(cl, lerp(n1, n0, f), ax, 15, 0.03, up=(0, 0.6, -1), a0=-2.2, a1=2.2, closed=False)[0] for f in np.linspace(0.05, 0.9, 9)])
    m = shell_from(G, False, 0.012, (True, True)); orient_out(m, lerp(n0, n1, 0.5)); q.bind(m, 3); lk.add(m, st, name='crinet')
    G = np.array([loop(cl, (0, y, 0.35), (0, 1, 0), 17, 0.06, up=(0, 0, 1), a0=-1.4, a1=1.4, closed=False)[0] for y in np.linspace(1.32, 1.04, 7)])
    m = shell_from(ring_fix(G, 4, False), False, 0.012, (True, True)); orient_out(m, (0, 1.2, 0.3)); q.bind(m, 6); lk.add(m, plainst, name='peytral')
    # caparison over the barrel and croup
    rows = []
    for z in np.linspace(0.42, -0.80, 14):
        P, D_ = loop(q.clay, (0, 1.22, z), (0, 0, 1), 21, 0.05, a0=-1.6, a1=1.6, closed=False)
        lo = [P[0] * A(1.15, 0, 1) + A(0, 0.72, 0), P[-1] * A(1.15, 0, 1) + A(0, 0.72, 0)]
        rows.append(np.vstack([lo[0], lerp(lo[0], P[0], 0.5), P, lerp(lo[1], P[-1], 0.5), lo[1]]))
    G = ring_fix(np.array(rows), 2, False)
    for i in range(len(G)):
        for j in (0, 1, 2, -1, -2, -3): G[i, j, 0] = np.sign(G[i, j, 0]) * max(abs(G[i, j, 0]), 0.36 + 0.012 * math.sin(i * 2.2))
    G = G.transpose(1, 0, 2)
    m = shell_from(G, False, 0.01, (True, True)); orient_out(m, (0, 1.0, -0.2))
    q.bind(m, 8); sk = q.sk
    low = sstep(1.05, 0.75, m.v[:, 1]); sk.mixw(m, 'spine', low * 0.5)
    lk.add(m, red, name='caparison')
    # saddle
    c = Clay(); y = q.top(0.05)[0][1]
    c.ell((0, y + 0.04, 0.05), (0.24, 0.06, 0.26), k=0.03); c.ell((0, y + 0.10, -0.18), (0.17, 0.09, 0.05), k=0.04); c.ell((0, y + 0.09, 0.28), (0.08, 0.08, 0.05), k=0.04)
    c.ell((0.31, y - 0.2, 0.05), (0.03, 0.2, 0.17), (0, 0, 15), k=0.06, sym=True)
    sm = c.mesh(0.012, tris=900); lk.add(sm, leather('#5a3420'), 'spine', name='saddle')
    for s in (1, -1):
        lk.add(tube([(s * 0.35, y - 0.3, 0.08), (s * 0.41, y - 0.55, 0.1)], 0.012, 4, 5), leather('#3a2418'), 'spine')
        lk.add(ring((s * 0.41, y - 0.6, 0.1), 0.05, 0.01, (90, 0, 0), 12, 5), metal(IRON), 'spine')


def build(looks):
    fp = face(Skel('quad'))
    q = body(fp); fp.sk = q.sk; fp.place(); sk = q.sk
    lk = Look('horse:base', sk, 2.0)
    ax = norm(A(0, -0.10, -0.06) - A(0, -0.46, -0.18))

    def nw(P, L):
        s = (L - A(0, -0.31, -0.13)) @ ax
        w = sstep(0.0, 0.16, s); return {'head': w, 'neck2': 1 - w}
    bm = join_neck(q, fp, nw, gap=0.06)
    lk.add_face(fp, nw)
    bm.a['p1'] = 0.6 - 0.3 * sstep(0.5, 0.15, bm.v[:, 1]); body_uv(bm)
    lk.add(bm, fur_mat(WHITE, [coat, STR], rough=0.65, mask=1.0), name='body')
    hm = M('horn', '#5a524c', 0.4, [vary(0.12, 25), lambda t: t.mix('#3a3430', sstep(0.04, 0.0, t.y) * 0.5)])
    lk.add(hoof(q, 'fhoof', 0.064, 0.095), hm, sym=True); lk.add(hoof(q, 'bhoof', 0.065, 0.095), hm, sym=True)
    base = fp.W((0.060, 0.065, -0.045)); d = norm((0.30, 0.95, 0.05))
    e, P = long_ear(base, d, 0.18, 0.045, face=(0.25, 0.1, 1), th=0.35, n=8, seg=10, bend=(-0.01, 0, 0.02), cup=0.7)
    e.a['p1'] = 0.4 * (1 - e.a['inner'])
    quad_ears(q, lk, e, P, fur_mat(WHITE, [lambda t: t.mix('#a89890', t['inner'] * 0.8)], mask=1.0), kind='ear')
    hairm = hair_mat(MANE, MANE2, root='#b0a898', rough=0.5, dens=0.5, mask=1.0); cm = card_mat(MANE, MANE2, mask=1.0)
    # flowing mane, falling to the left
    rng = np.random.default_rng(8); L, C = [], []
    C0, N0 = crest(q.clay, [fp.W((0, 0.08, -0.08)), fp.W((0, -0.05, -0.16)), fp.W((0, -0.25, -0.26)), (0, 1.58, 0.52), (0, 1.50, 0.38)], (0, -0.7, 0.7), 18)
    C0 = smooth_path(C0, 4)
    paths = []
    for i, (p, n) in enumerate(zip(C0, N0)):
        f = i / 17
        for lay in range(2):
            ln = (0.26 + 0.18 * math.sin(math.pi * min(1, f * 0.9 + 0.08))) * rng.uniform(0.85, 1.1) * (1 - 0.15 * lay)
            r0 = p - n * 0.015 + A(-0.02 + 0.03 * lay, 0, rng.normal(0, 0.01))
            Q = hang(r0, norm(n * 0.5 + A(1, 0.0, -0.15)), ln, 12, grav=1.2, stiff=0.25, avoid=[q.clay], gap=0.02 + 0.015 * lay, wave=0.015, wf=1.3, ph=f * 5 + lay, side=(1, 0, 0))
            Q = smooth_path(Q, 2); paths.append(Q)
            up = norm(q.clay.n(Q, 0.01))
            L.append(lock(Q, 0.065, 0.016, up=up, taper=(0.6, 1.0, 0.15), seed=rng.random(), seg=6))
            if i % 2 == lay: C.append(card(Q[1::2] + up[1::2] * 0.02, 0.05, up=up[1::2], seed=rng.random()))
    core = sweep(C0, 0.035, 8, capn=1); core.fill('seed', 0.3); core.fill('t', 0.1); L.append(core)
    # forelock swept to one side
    top = fp.W((0, 0.095, -0.02))
    for i in range(10):
        o = (i - 4.5) * 0.009
        r0 = q.clay.project([top + A(o, 0, -0.02)], it=10)[0] - A(0, 0.01, 0)
        sd = 1 if i % 4 else -1; ll = 0.02 * (i % 3)
        Q = curve([r0, r0 + A(sd * 0.01, 0.05, 0.05), r0 + A(sd * 0.03 + o * 0.3, 0.03, 0.11), r0 + A(sd * 0.05 + o * 0.4, -0.005 - ll * 0.5, 0.14), r0 + A(sd * 0.06 + o * 0.5, -0.04 - ll, 0.15)], 10)
        Q = clear(Q, [q.clay], 0.012 + 0.006 * (i % 3))
        up = norm(Q - fp.W((0, 0, -0.03)))
        L.append(lock(Q, 0.028, 0.012, up=up, taper=(0.6, 1, 0.15), seed=rng.random()))
        if i % 3 == 0: C.append(card(Q[1::2] + up[1::2] * 0.014, 0.03, up=up[1::2], seed=rng.random()))
    mane = groom_merge(L); q.bind(mane, 2)
    sk.mixw(mane, 'head', sstep(fp.W((0, -0.25, 0))[1], fp.W((0, -0.1, 0))[1], mane.v[:, 1]))
    # spring chains down the mane
    roots = cKDTree(C0); _, ci = roots.query(mane.v); drop = np.linalg.norm(mane.v - C0[ci], axis=1)
    W = sk.fit(mane.w).astype(float); anchors = [2, 6, 10, 14]; chs = []
    for j, ai in enumerate(anchors):
        pts = resample(paths[ai * 2], 3); par = ['head', 'neck2', 'neck', 'neck'][j]
        chs.append(sk.chain(f'mane{j}_', par, pts, k='spring', s='mane', col=0))
    W = sk.fit(W).astype(float); u = np.interp(ci, anchors, np.arange(4.)); a_ = sstep(0.05, 0.2, drop); b_ = sstep(0.2, 0.4, drop)
    isfl = (mane.v[:, 2] > top[2] - 0.03) & (mane.v[:, 1] > top[1] - 0.2)
    a_ = a_ * ~isfl
    W *= (1 - a_)[:, None]
    for j, ch in enumerate(chs):
        wj = np.clip(1 - np.abs(u - j), 0, 1) * a_
        W[:, sk.idx[ch[0]]] += wj * (1 - b_); W[:, sk.idx[ch[1]]] += wj * b_
    mane.w = W.astype(np.float32)
    sk.add('forelock', 'head', top, k='spring', s='hair', col=0, tip=[0.05, -0.04, 0.14])
    sk.mixw(mane, 'forelock', isfl * sstep(0.03, 0.12, np.linalg.norm(mane.v - top, axis=1)))
    lk.add(mane, hairm, name='mane'); lk.add(bind_to(q, cards_merge(C), mane), cm, group='body:cards')
    t0 = A(0, 1.37, -0.82); TP = curve([t0, t0 + A(0, 0.02, -0.12), t0 + A(0, -0.10, -0.24), t0 + A(0, -0.35, -0.30), t0 + A(0, -0.65, -0.30), t0 + A(0, -0.95, -0.28)], 16)
    dock = sweep(TP[:6], np.linspace(0.05, 0.035, 6), 8, capn=1)
    tf, tc = tuft(curve(TP[1:], 12), 0.10, 16, 1.0, 3, cards=8, th=0.5, prof=lambda t: pchip([(0, 0.5), (0.25, 1.0), (0.7, 0.9), (1, 0.1)], t))
    quad_tail(q, lk, [(dock, fur_mat(WHITE, mask=1.0), 'body'), (tf, hairm, 'body'), (tc, cm, 'body:cards')], TP, sway=0.10, hz=0.35, axis=[0, 0, 1])
    quad_sockets(q, fp, fp.W((0, 0.10, -0.03)), 0.05, -0.40)
    lk.meta.update(eyes=fp.eye_def(iris='#3a2414', iris2='#6a4020', size=0.68, pupil=0.4, sclera='#d8d0c4', fwd=0.15), sss='#e0a090',
                   body=dict(faceSize=0.66, hipY=1.2, eyeY=round(float(sk['eye_l'][1]), 3), backY=round(float(q.top(0)[0][1]), 3), length=1.7, girth=0.28),
                   ears=dict(down=[0.1, 0, -0.6], back=[-0.7, 0, -0.2]), jawRad=0.35, fur=dict(len=0.005, density=14, droop=0.8), reach=1.0,
                   face=dict(rest=rest(smile=0.15), gain=gain(jawOpen=1.2, lipUp=1.5, lipDown=1.4)))
    meta = share_base(None, lk, 'horse', 1024, ssize=512)
    tack = {}
    for kind, fn in (('tack', lambda l: harness(q, fp, l, leather('#4a2a1c'), metal(GOLD), fabric('#7a1c24', 'velvet', extra=[gold_trim(0.02)]))), ('barding', lambda l: barding(q, fp, l))):
        if not any((lw == 'armored') == (kind == 'barding') for lw in looks): continue
        t = Look('horse:' + kind, sk, 2.0); fn(t); tack[kind] = share_base(None, t, 'horse_' + kind, 512 if kind == 'tack' else 768, ssize=256 if kind == 'tack' else 512)['parts']
    for lw in looks:
        o = Look('horse:' + lw, sk, 2.0, meta); o.meta['parts'] = meta['parts'] + tack['barding' if lw == 'armored' else 'tack']
        o.meta['coat'], o.meta['coat2'] = COATS[lw]
        s0 = snap(sk)
        if lw == 'armored': sk.sock('saddle', 'spine', q.top(0.05)[0] + A(0, 0.09, 0))
        if not PREVIEW: o.save()
        unsnap(sk, s0)


if __name__ == '__main__':
    main({k: build for k in COATS})
