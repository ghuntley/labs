"""Dragon. Built at a fifth of her size; her eyes rest 4 m up and 6.75 m ahead of the origin."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

RED, RED2, DARK, BELLY, HORN = '#9c3450', '#74306a', '#4a1830', '#c49a84', '#e0d6cc'
H, K = 1.8, 2.15
EYE = A(0.050, 0.0, 0.035)
O = A(0, 0.81, 1.35 - EYE[2] * K)
ND = norm((0, -0.55, -1))
NK = A(0, -0.075, -0.125)


def hide(t, f=30, amt=1.0):
    w = worley(t.P, f, 17); e = sstep(0.0, 0.22, w[:, 1] - w[:, 0])
    t.mix(RED2, np.clip(0.5 + fbm(t.P, 3, 3, 2), 0, 1) * 0.7); t.mix(DARK, (1 - e) * 0.5 * amt); t.mul(1 + (w[:, 2] - 0.5) * 0.25 * amt); t.h = t.h + np.sqrt(e) * 0.008 * amt


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone(NK + ND * 0.08, (0, -0.02, -0.03), 0.064, 0.060, k=0.03)
    c.ell((0, 0.005, -0.02), (0.072, 0.066, 0.085), k=0.03)
    c.ell((0.042, -0.04, -0.005), (0.042, 0.045, 0.06), k=0.03, sym=True)
    zloft(c, [(0.0, 0.062, 0.03, -0.092), (0.07, 0.046, 0.008, -0.090), (0.13, 0.038, -0.002, -0.086), (0.18, 0.042, 0.008, -0.082), (0.215, 0.032, -0.004, -0.070), (0.232, 0.010, -0.028, -0.050)], k=0.03)
    c.ell((0.022, -0.004, 0.195), (0.020, 0.020, 0.022), k=0.015, sym=True)
    c.cone((0, 0.03, 0.03), (0, -0.005, 0.12), 0.022, 0.016, k=0.025)
    with c.mirror(): nos = nostril(c, (0.026, -0.006, 0.218), (-0.3, 0.8, -0.5), 0.011, 0.0065, 0.006, 0.5)
    I = eye_socket(c, EYE, 0.023, (0.6, 0.05, 0.8), brow=1.1, cheek=0.8)

    def paint(t, Q, L):
        hide(t, 60, 0.5); x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        t.mix('#d07080', sstep(0.08, 0.2, z) * 0.35)
        t.mix(BELLY, sstep(-0.070, -0.085, y + np.clip(-z, 0, 1) * 0.2) * 0.85)
        t.mix('#9a38b0', np.clip(falloff(Q, I['E'](0.2, 0.8, 0.3), A(0.045, 0.03, 0.045)) * 1.2 + t['lidm'] * t['lidu'], 0, 1) * 0.85)
        t.mix('#2a0c14', nos(Q, 1.3)); t.h = t.h - nos(Q, 1.3) * 0.01
    fp = snout_face(c, I, sk, O, K, dict(cls='scale', col=RED, lip='#c01848', lipA=0.95, lipR=0.3, shadow='#4a1830', liner='#1a0810', linerA=1.0, rough=0.45, trans=0.0),
                    core=(0, -0.015, -0.01), mouth=(0, -0.050, 0.228), corner=(0.052, -0.056, 0.075), neck=tuple(NK), ndir=tuple(ND), crown=0.071, chin=-0.092, W=0.08, u=0.04,
                    hinge=(0, -0.035, -0.02), lift=0.012, nose=(0, -0.005, 0.225), cheek=(0.065, -0.04, 0.04), paint=paint, uvk=2.0,
                    mspec=dict(lip_u=0.006, lip_l=0.006, full_u=0.003, full_l=0.003, depth=0.16),
                    eye=dict(up=26, lo=20, tilt=10), lash=dict(length=0.75, col='#140810', n=20, curl=0.9, flare=0.8),
                    jaw=dict(open=24), res=0.9)
    coat_uv(fp, 1.2)
    fangs(fp, 8, 0.014, 0.0042, 0.012, s0=0.12, over=-0.1); fp.tongue(l=0.10)
    hm = M('horn', HORN, 0.4, [vary(0.1, 40), lambda t: t.mix('#9a8a80', sstep(0.4, 0.0, t['t']) * 0.6)], dens=0.5)
    sp = []
    for y, l, dy in ((-0.012, 0.10, 0.01), (-0.038, 0.12, -0.01), (-0.064, 0.10, -0.035)):
        p = fp.onto([[0.08, y, -0.02]])[0][0]
        sp.append(spike(p - A(0.01, 0, 0), p + A(l * 0.55, dy, -l), 0.010, bend=(0.01, 0, 0), seg=8, n=7))
    face_pair(fp, merge(sp), hm)
    # small horns and crest
    cm = M('scale', '#8a3050', 0.45, [vary(0.15, 30), lambda t: t.mix('#d89090', t['t'] * 0.5)], dens=0.5)
    face_pair(fp, spike((0.035, 0.05, -0.04), (0.06, 0.10, -0.16), 0.014, bend=(0, 0.02, 0.02), n=8, seg=8), cm)
    fp.add(merge([flat_fin([(0, 0.06 - i * 0.012, -0.01 - i * 0.035), (0, 0.11 - i * 0.005, -0.04 - i * 0.04), (0, 0.13, -0.08 - i * 0.045)], 0.02, 0.3) for i in range(3)]), cm)
    return fp


def build(looks):
    fp = face(Skel())
    check(fp, 'dragon')
    b = Beast(H); b.clay.k = 0.08
    nk = fp.W(NK); hd = fp.W((0, -0.03, -0.06))
    b.bone('hips', None, (0, 0.62, -0.45)); b.bone('spine', 'hips', (0, 0.64, -0.12)); b.bone('chest', 'spine', (0, 0.68, 0.20))
    NP = curve([(0, 0.72, 0.36), (0, 0.80, 0.62), nk - ND * 0.0, hd], 5)
    b.chain('neck', 'chest', NP); b.bone('head', 'neck4', hd); b.head(fp)
    TP = curve([(0, 0.62, -0.62), (0, 0.50, -1.05), (0.12, 0.26, -1.5), (0.45, 0.12, -1.9), (0.95, 0.08, -2.05), (1.35, 0.06, -1.9)], 7)
    b.chain('tail', 'hips', TP)
    FL = [(0.26, 0.64, 0.26), (0.36, 0.36, 0.16), (0.34, 0.10, 0.34), (0.34, 0.03, 0.48)]
    BL = [(0.26, 0.60, -0.48), (0.38, 0.38, -0.28), (0.36, 0.14, -0.52), (0.36, 0.03, -0.38)]
    b.chain('fleg', 'chest', FL, sym=True); b.chain('bleg', 'hips', BL, sym=True)

    b.ell('hips', (0, 0.62, -0.46), (0.30, 0.30, 0.36)); b.ell('spine', (0, 0.60, -0.12), (0.35, 0.35, 0.38)); b.ell('chest', (0, 0.68, 0.22), (0.33, 0.37, 0.34)); b.ell('chest', (0, 0.60, 0.36), (0.26, 0.30, 0.24))
    NR = [0.25, 0.20, 0.165, 0.14, 0.125]
    b.limb('neck', NR, k=0.07)
    b.clay.ref(fp.h.clay, 0, k=0.05, c=tuple(fp.o), scale=fp.k, tag='head')
    TR = [0.25, 0.20, 0.15, 0.11, 0.075, 0.05, 0.02]
    b.limb('tail', TR, k=0.05)
    b.limb('fleg', [0.14, 0.10, 0.075, 0.07], k=0.06); b.limb('bleg', [0.19, 0.13, 0.08, 0.075], k=0.07)
    b.ell('bleg1', (0.32, 0.50, -0.40), (0.16, 0.23, 0.22), (-20, 0, 0), k=0.06)
    b.ell('fleg1', (0.30, 0.56, 0.22), (0.12, 0.17, 0.14), k=0.06)
    t1 = foot(b, 'fleg3', (0.34, 0.06, 0.38), 0.10, 0.14, 0.06, 3, 0.03); t2 = foot(b, 'bleg3', (0.36, 0.06, -0.48), 0.11, 0.16, 0.065, 3, 0.03)
    b.mesh(12000, 200, soft=0.05, it=10)
    sk = b.sk; lk = Look('dragon:dragon', sk, H, scale=5.0)

    def nw(P, L):
        w = sstep(0.0, 0.08, (L - NK) @ -ND); return {'head': w, 'neck4': 1 - w}
    bm = weld_neck(b, fp, nw, gap=0.04, blend=0.12, axis=-ND, reach=0.35)
    lk.add_face(fp, nw)
    fld = spine_field(list(TP[::-1]) + [(0, 0.62, -0.45), (0, 0.62, -0.1), (0, 0.68, 0.22)] + list(NP), TR[::-1] + [0.3, 0.35, 0.33] + NR)

    def coat(t):
        s, u, d = fld(t.P); hide(t)
        under = sstep(0.25, 0.5, u) * sstep(1.5, 1.2, d)
        pl = (s * 11) % 1
        t.mix(DARK, sstep(-0.5, -0.95, u) * 0.35)
        t.mix(BELLY, under * 0.95); t.mul(1 - under * 0.35 * sstep(0.18, 0.0, pl)); t.h = lerp(t.h, pl * 0.02, under)
    body_uv(bm, 1.0); lk.add(bm, M('scale', RED, 0.45, [coat]), name='body')
    hm = M('horn', HORN, 0.4, [vary(0.1, 30), lambda t: t.mix('#8a7a70', sstep(0.4, 0.0, t['t']) * 0.6)], dens=0.5)
    lk.add(talons(t1, 0.08, 0.025), hm, 'fleg3_l', sym=True); lk.add(talons(t2, 0.09, 0.028), hm, 'bleg3_l', sym=True)
    # dorsal crest
    path = curve([NP[3], NP[2], NP[1], NP[0], (0, 0.7, 0.1), (0, 0.62, -0.45)] + list(TP[1:6]), 26)
    T = norm(np.gradient(path, axis=0)); side = norm(np.cross(A(0, 1, 0), T)); up = norm(np.cross(T, side))
    tt = b.clay.cast(path, up, 1.0, mode=1); ms = []
    for i, (p, n, d, tg) in enumerate(zip(path, up, tt, T)):
        u = i / 25; k = 0.05 + 0.09 * math.sin(math.pi * (0.1 + 0.85 * u))
        q = p + n * (d - 0.02)
        ms.append(flat_fin([q, q + n * k * 0.6 + tg * k * 0.2, q + n * k + tg * k * 0.6], k * 0.6, 0.35, up=side[i], n=6))
    sp = merge(ms); b.bind(sp, 0)
    lk.add(sp, M('scale', '#8a3050', 0.45, [vary(0.15, 30), lambda t: t.mix('#d89090', t['t'] * 0.5)], dens=0.5), name='spines')
    # wings, spread flat in the rest pose
    wb, wm = wing(b, (0.20, 0.92, 0.18), (0.80, 1.02, 0.0), (1.30, 1.08, 0.30), [(2.45, 1.05, -0.05), (2.25, 1.02, -0.75), (1.70, 1.0, -1.20), (1.05, 0.95, -1.25)], (0.22, 0.85, -0.45), 0.045)
    body_uv(wb); lk.add(wb, M('scale', RED, 0.45, [hide], dens=0.6), sym=True, name='wing')
    wm.a['duv'] = wm.a['uv'] * 0.8
    lk.add(wm, M('membrane', '#c88470', 0.5, [vary(0.12, 5, '#a04a58', 0.6), lambda t: t.mix('#7a3040', np.clip(sstep(1.2, 0.3, np.abs(t.x)) * 0.5 + sstep(0.25, 0.0, np.minimum(t['g'][:, 1], 1 - t['g'][:, 1])) * 0.5, 0, 1))], dens=0.4), sym=True, name='membrane')
    b.sockets(fp.W(fp.h.mouth_c), fp.W((0, 0.075, -0.02)), hand=(0.34, 0.06, 0.48), hand_bone='fleg3', back=(0, 1.0, -0.05))
    lk.meta.update(face_meta(fp, dict(iris='#58b040', iris2='#b8d860', size=0.72, pupil=0.45, slit=0.6, sclera='#d8dcc0', fwd=0.2), sss='#ff5040',
                             body=dict(faceSize=0.6, eyeY=0.81, hipY=0.62, backY=0.98, length=2.4), reach=1.8, dims=dict(wingTip=b.wing_tip), lodK=1.5, frame=dict(at=[0, 0.75, -0.1], ext=4.2),
                             face=dict(rest=rest(smile=0.45), gain=gain(jawOpen=1.3, smile=1.3, lipUp=1.4, lipDown=1.3))))
    emit(None, lk, None, 'dragon', 2048, ssize=1024, ao=dict(r=0.3))


if __name__ == '__main__':
    main({'dragon': build})
