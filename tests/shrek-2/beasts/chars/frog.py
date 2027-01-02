"""King Harold as a frog, and a lady frog. Built ten times life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

GREEN, GREEN2, DARK, CREAM = '#8a9a28', '#6a7a20', '#4e5a18', '#e6d8a0'
H, K = 1.8, 6.6
EYE = A(0.052, 0.0, 0.040)
O = A(0, 1.30, 0.36 - EYE[2] * K)


def skin(t):
    t.mix(GREEN2, np.clip(0.5 + fbm(t.P, 2.5, 3, 2), 0, 1) * 0.7)
    w = worley(t.P, 9, 5); t.mix(DARK, sstep(0.35, 0.15, w[:, 0]) * (w[:, 2] > 0.5) * 0.45)
    w2 = worley(t.P, 40, 7); t.h = t.h + sstep(0.5, 0.0, w2[:, 0]) * 0.004; t.mul(1 + 0.06 * fbm(t.P, 25, 2, 3))


def belly(P):
    """Cream underside, shared by head and body."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    return sstep(0.46, 0.34, x) * sstep(0.0, 0.2, z + (0.9 - y) * 0.6) * sstep(0.95, 0.90, y)


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.14, -0.05), (0, -0.06, -0.02), 0.08, 0.085, k=0.04)
    c.ell((0, -0.042, 0.0), (0.115, 0.056, 0.10), k=0.03)
    c.ell((0, -0.035, 0.045), (0.085, 0.045, 0.065), k=0.03)
    c.ell((0, -0.008, -0.01), (0.07, 0.038, 0.07), k=0.03); c.ball(EYE - A(0.004, 0.004, 0.008), 0.03, k=0.02, sym=True)
    c.ell((0, -0.075, 0.04), (0.06, 0.03, 0.05), k=0.03)      # throat
    c.ell((0, -0.082, 0.08), (0.013, 0.014, 0.013), k=0.012)   # Harold's little chin
    I = eye_socket(c, EYE, 0.021, (0.35, 0.12, 1), brow=0.7, cheek=0.6, orbit=1.05)

    def paint(t, Q, L):
        skin(t); b = np.maximum(belly(L * K + O), sstep(-0.058, -0.066, Q[:, 1]) * sstep(-0.02, 0.03, Q[:, 2]) * sstep(0.09, 0.06, Q[:, 0]))
        t.mix(CREAM, b * 0.95); t.h = t.h * (1 - b * 0.7)
        t.mix('#2a2a10', falloff(Q, A(0.014, -0.018, 0.098), 0.006))
    path = lip_path(c, (0, -0.052, 0.11), (0.085, -0.050, 0.045), ctr=(0, -0.05, 0.0), lift=0.006)

    def pre(h, r): muzzle_smile(r, 0.006, 0.004, 0.003, 0.035)
    fp = critter(c, I, sk, O, K, dict(cls='wet', col=GREEN, lip='#c8c080', lipA=0.6, lipR=0.35, seamA=1.0, shadow='#4a5018', socketA=0.3, liner='#3a3a14', linerA=0.8, rough=0.38, mottle=0.04, dk=0.6, trans=0.2, tongue='#d07078'),
                 chin=-0.10, crown=0.035, W=0.11, zc=-0.005, neck=-0.105, chart=dome_chart(c, -0.105, 0.04, 0.11, zc=-0.005, zn=-0.035, low=-0.065), chin_at=(0, -0.092, 0.07),
                 eye=dict(up=34, lo=28, w_in=60, w_out=62, tilt=0, thick=0.16, up_pw=0.6, lo_pw=0.65, reach=(1.5, 1.5, 1.3)),
                 mouth=dict(path=path, w=0.085, u=0.04, reach=(1.2, 0.012, 0.016), lip_u=0.004, lip_l=0.006, full_u=0.001, full_l=0.002, roll=0.003, depth=0.09, open_h=0.03, bagw=0.8, taper_u=0.4, taper_l=0.4),
                 jaw=dict(hinge=(0, -0.04, -0.03), open=22, neck=((0, -0.105, 0.0), (0, 1, 0.5)), neck_w=0.015, corner=0.3),
                 topo=dict(r_mid=8, r_nk=2, r_ch=4, c_m=14, c_ei=4), rig=dict(fs=0.09, smile=0.6, browA=1.0, sneerA=0.5, pucker=0.5),
                 nose=(0, -0.02, 0.10), cheek=(0.08, -0.035, 0.06), paint=paint, pre=pre, res=0.85, uvk=1.3)
    fp.teeth_at = (fp.h.mouth_c + A(0, 0, -0.015), 0.05, 0.012); fp.tongue(l=0.06)
    return fp


def digits(c, d, n, L, r, spread=1.0, web=0.0):
    """Splayed fingers with round pads, lying flat."""
    c, d = A(c), norm(d); s = norm(np.cross(d, (0, 1, 0))); ms = [blob(c, (r * 2.6, r * 1.3, r * 2.6), 10, 6)]; ends = []
    for i in range(n):
        o = (i - (n - 1) / 2) / ((n - 1) / 2); dd = norm(d + s * o * spread); l = L * (1 - 0.25 * abs(o))
        e = c + dd * l; e[1] = r; ends.append(e)
        ms.append(tube([c, lerp(c, e, 0.5) + A(0, r * 0.4, 0), e], [r * 1.1, r * 0.8, r * 0.8], 5, 6)); ms.append(blob(e, (r * 1.4, r, r * 1.4), 8, 5))
    if web:
        for a, b in zip(ends[:-1], ends[1:]):
            G = np.array([[lerp(c, lerp(a, b, u), v * (web - 0.2 * math.sin(math.pi * u))) for u in np.linspace(0, 1, 4)] for v in (0.05, 0.5, 1.0)])
            ms.append(sheet(G))
    return merge(ms)


def build(looks):
    fp = face(Skel())
    check(fp, 'frog')
    b = Beast(H); b.clay.k = 0.12
    b.bone('hips', None, (0, 0.45, -0.35)); b.bone('spine', 'hips', (0, 0.58, -0.18)); b.bone('chest', 'spine', (0, 0.68, 0.0)); b.bone('head', 'chest', (0, 0.80, 0.05)); b.head(fp)
    b.bone('sac', 'chest', (0, 0.55, 0.25))
    FL = [(0.42, 0.52, 0.15), (0.72, 0.32, 0.15), (0.62, 0.09, 0.45), (0.66, 0.03, 0.62)]
    BL = [(0.35, 0.40, -0.60), (0.95, 0.55, -0.15), (0.75, 0.14, -0.80), (1.05, 0.03, -0.20)]
    b.chain('fleg', 'chest', FL, sym=True); b.chain('bleg', 'hips', BL, sym=True)
    b.ell('hips', (0, 0.42, -0.50), (0.48, 0.34, 0.45)); b.ell('spine', (0, 0.55, -0.35), (0.55, 0.40, 0.50)); b.ell('chest', (0, 0.58, -0.08), (0.54, 0.36, 0.52))
    b.clay.ref(fp.h.clay, 0, k=0.1, c=tuple(fp.o), scale=fp.k, tag='head')
    arm = b.part('fleg', [0.17, 0.13, 0.09, 0.06], 700, extra=lambda c: c.cone(A(FL[0]) - A(0.2, -0.05, 0.05), FL[0], 0.17, 0.17, tag='fleg1_l'))
    leg = b.part('bleg', [0.26, 0.18, 0.11, 0.06], 1000, extra=lambda c: c.cone((0.2, 0.42, -0.6), BL[0], 0.24, 0.26, tag='bleg1_l'))
    b.mesh(6000, 150, soft=0.05, it=8)
    sk = b.sk; base = Look('frog:base', sk, H, scale=0.1)

    def nw(P, L):
        w = sstep(-0.11, -0.065, L[:, 1]); return {'head': w, 'chest': 1 - w}
    bm = weld_neck(b, fp, nw, gap=0.08, rows=4, blend=0.25); bm.v[:, 1] = np.maximum(bm.v[:, 1], 0.02)
    base.add_face(fp, nw)
    sk.mixw(bm, 'sac', falloff(bm.v, A(0, 0.55, 0.5), A(0.45, 0.3, 0.4)) * sstep(0.6, 0.45, bm.v[:, 1]) * 0.9)
    bm.fill('p1', 0.2); body_uv(bm, 0.6)

    def coat(t):
        skin(t); bb = belly(t.P); t.mix(CREAM, bb * 0.95); t.h = t.h * (1 - bb * 0.7)
        t.mul(1 - 0.15 * sstep(0.3, 0.8, np.sin(np.abs(t.x) * 22 + t.z * 8)) * sstep(0.55, 0.65, np.abs(t.x)))
    mat = M('wet', GREEN, 0.38, [coat], p1=0.2)
    base.add(bm, mat, name='body')
    for g in (arm, leg): g.fill('p1', 0.2); body_uv(g, 0.6); base.add(g, mat, sym=True, name='limb')
    dm = M('wet', GREEN, 0.38, [skin, lambda t: t.mix('#c8b060', 0.35)], p1=0.3, dens=0.6)
    base.add(digits((0.63, 0.06, 0.50), (0.3, 0, 1), 4, 0.32, 0.038, 0.8), dm, 'fleg3_l', sym=True, name='hand')
    base.add(digits((0.80, 0.07, -0.70), (0.45, 0, 1), 4, 0.65, 0.042, 0.55, web=0.8), dm, 'bleg3_l', sym=True, name='foot')
    b.sockets(fp.W(fp.h.mouth_c), fp.W((0, 0.035, -0.01)), hand=(0.66, 0.06, 0.6), hand_bone='fleg3', back=(0, 1.1, -0.4))
    base.meta.update(face_meta(fp, dict(iris='#c06a18', iris2='#e8a040', size=0.7, pupil=0.45, sclera='#e8dcc0', fwd=0.15), sss='#c8a040',
                               body=dict(faceSize=1.5, eyeY=1.3, hipY=0.45), dims=dict(foot=BL[3]), reach=1.5, lodK=1.3, frame=dict(at=[0, 0.85, 0], ext=3.0),
                               face=dict(rest=rest(smile=0.1), gain=gain(jawOpen=1.3, smile=1.2, frown=1.3, browUp=1.2, browDn=1.2, browIn=1.3))))
    meta = share_base(None, base, 'frog', 1024, ssize=512)
    for lw in looks:
        lk = Look('frog:' + lw, sk, H, meta, scale=0.1)
        top = fp.W((0, 0.022, -0.012))
        if lw == 'king':
            a = np.linspace(-np.pi, np.pi, 40, endpoint=False); P = np.stack([np.sin(a) * 0.2, 0 * a, np.cos(a) * 0.2], 1)
            m, J = crown(P, 0.17, 7, 0.018, 0.10, 'points', flare=0.3)
            g = merge([gem(p, n, 0.025) for p, n in J[::2]])
            for x in (m, g): x.xform(t=top, rot=(-8, 0, 6))
            lk.add(m, metal(GOLD, 0.3), 'head', name='crown'); lk.add(g, M('gem', '#b01830', 0.1), 'head')
        else:
            lk.add(bow(top + A(0.05, 0.08, 0), (0.2, 0.3, 1), 0.24, 0.6), fabric('#d8508a', 'silk'), 'head', name='bow')
            # lashes
            for s in (1, -1):
                e = fp.W(EYE) * A(s, 1, 1); d = norm((0.35 * s, 0.12, 1)); R = frame(d)
                ms = [spike(e + R @ A(x * 0.12, 0.10, 0.09), e + R @ A(x * 0.19, 0.2, 0.18), 0.014, bend=(0, 0.02, 0.02), seg=4, n=4) for x in (-0.6, -0.2, 0.2, 0.6)]
                lk.add(merge(ms), M('lash', '#1a1014', 0.6), 'head')
            lk.meta['tint'] = '#d8f0e0'; lk.meta['face'] = dict(meta['face'], rest=rest(smile=0.4))
        emit(None, lk, base, 'frog_' + lw, 256)


if __name__ == '__main__':
    main({'king': build, 'lady': build})
