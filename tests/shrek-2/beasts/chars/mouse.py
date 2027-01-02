"""One of the three blind mice. Built ten times life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from beast import *

FUR, FUR2, PINK = '#d6d2cc', '#b8b2ac', '#d89a98'
H, K = 2.2, 3.0
O = A(0, 1.86, 0.06)
NOSE = A(0, -0.030, 0.150)
STR = strands((0, 1, 0.5), 90, 0.06, 0.002)


def coat(t):
    t.mix(FUR2, np.clip(0.4 + fbm(t.P, 3, 3, 2), 0, 1) * 0.5); t.mix(FUR2, sstep(0.2, -0.8, t.N[:, 2]) * 0.3); STR(t)


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.18, -0.03), (0, -0.03, -0.02), 0.066, 0.062, k=0.03)
    c.ell((0, 0.005, -0.015), (0.078, 0.072, 0.085), k=0.03)
    c.ell((0.04, -0.035, 0.02), (0.042, 0.04, 0.05), k=0.03, sym=True)
    c.cone((0, -0.015, 0.03), NOSE - A(0, 0, 0.012), 0.052, 0.017, k=0.03)
    c.ell((0, -0.062, 0.06), (0.03, 0.02, 0.04), k=0.02)
    I = eye_socket(c, (0.040, 0.0, 0.048), 0.016, (0.45, 0.05, 1), brow=0.5, cheek=0.6)

    def paint(t, Q, L):
        coat(t); t.mix(PINK, falloff(Q, NOSE, 0.04) * 0.6)
    path = lip_path(c, (0, -0.054, 0.12), (0.03, -0.056, 0.075), ctr=(0, -0.05, 0.04), lift=0.004)
    fp = critter(c, I, sk, O, K, dict(cls='fur', col=FUR, lip='#8a5a58', lipA=0.7, shadow='#a09a94', rough=0.8, fk=0.8),
                 chin=-0.085, crown=0.078, W=0.08, zc=-0.015, neck=-0.11, zn=-0.028, chin_at=(0, -0.082, 0.05),
                 mouth=dict(path=path, w=0.03, u=0.026, reach=(1.3, 0.010, 0.014), depth=0.05), jaw=dict(hinge=(0, -0.04, 0.0), open=22),
                 topo=dict(r_mid=10), rig=dict(fs=0.08), nose=tuple(NOSE), cheek=(0.05, -0.035, 0.06), paint=paint, fur=0.8,
                 teeth=dict(n=2, h=0.011, w=0.010, lower=False, over=0.5, block=True, gums=False, depth=0.006), res=0.7)
    n = blob(NOSE - A(0, -0.002, 0.006), (0.013, 0.011, 0.011), 12, 8)
    stick(fp, n, M('skin', '#d08088', 0.35, p1=0.4), gain=0.6, only=['sneer'])
    add_whiskers(fp, whiskers(fp, (0.02, -0.03, 0.115), 4, 0.10, 0.0012), '#f4f0ea')
    return fp


def specs(fp):
    """Round dark glasses."""
    fr = M('gloss', '#18181c', 0.3); ln = M('gloss', '#0c0e14', 0.08)
    e = fp.I['eye'] + A(0.004, 0.002, 0.036); R = frame(norm((0.4, 0, 1)))
    m = merge([ring((0, 0, 0), 0.024, 0.003, (90, 0, 0), 20, 5), tube([(0.024, 0.004, 0), (0.035, 0.006, -0.05), (0.02, 0.004, -0.10)], 0.0025, 8, 4)])
    d = turned([(1e-4, -0.0015), (0.023, -0.0015), (0.023, 0.0015), (1e-4, 0.002)], 18, rot=(90, 0, 0))
    for g, mt in ((m, fr), (d, ln)): g.xform(t=e, rot=R); face_pair(fp, g, mt)
    q = e + R @ A(-0.023, 0.004, 0); fp.add(tube([q * A(-1, 1, 1), (0, 0.022, q[2] + 0.006), q], 0.003, 8, 4), fr)


def build(looks):
    fp = face(Skel())
    b = biped(H, 0.62, 1.36, 0.22, 0.52, 1.66, 0.17, 0.10, neck=1.52, toe=0.22, stance=0.2, hz=0.0)
    b.trunk([(0.42, 0.06, 0.05, 0.05, 0), (0.48, 0.22, 0.2, 0.2, 0), (0.66, 0.34, 0.33, 0.30, 0.02), (0.88, 0.36, 0.37, 0.30, 0.03), (1.12, 0.31, 0.30, 0.27, 0.02),
             (1.32, 0.25, 0.23, 0.23, 0.0), (1.48, 0.19, 0.18, 0.18, -0.02), (1.6, 0.16, 0.15, 0.15, -0.02)], k=0.08)
    graft(b, fp, 0.06)
    limbs(b, (0.085, 0.065, 0.045), (0.13, 0.075, 0.045), k=0.06)
    b.mesh(0.014, 5000); std_helpers(b, belly=((0, 0.9, 0.25), (0.32, 0.3, 0.28), 0.02))
    fp.sk = sk = b.sk; fp.place(); specs(fp)
    ears_on(fp, (0.05, 0.045, -0.035), (0.65, 0.75, -0.1), 0.085, 0.042, ear_mat(FUR, PINK, 'skin'), trans=0.8, face=(0.45, 0.1, 1), th=0.12, n=10, seg=12, cup=0.45,
            shape=[(0, 0.45), (0.2, 0.85), (0.5, 1.0), (0.8, 0.85), (0.95, 0.5), (1, 0.1)])
    hm, hi = hand(b, L=0.20, W=0.09, T=0.04, nf=3, fr=0.9, tris=500, wrist=0.042, curl=0.2, spread=1.6, tip=0.8, knuckle=0)
    std_sockets(b, hi['grip'], fp.W((0, 0.078, -0.015)), fp.W(fp.h.mouth_c))
    lk = Look('mouse:mouse', sk, H, scale=0.1)
    nw = neck_blend(-0.115, -0.06, 0.3, 0.4)
    bm = weld_neck(b, fp, nw, gap=0.04, blend=0.15)
    lk.add_face(fp, nw)
    pinkw = lambda P: np.maximum(sstep(0.62, 0.72, np.abs(P[:, 0])), sstep(0.24, 0.14, P[:, 1]))
    bm.a['p1'] = 1 - pinkw(bm.v); body_uv(bm, 0.8)
    lk.add(bm, fur_mat(FUR, [coat, lambda t: t.mix(PINK, pinkw(t.P))]), name='body')
    pk = soft(PINK, rough=0.5)
    lk.add(hm, pk, sym=True, name='hand')
    ft = b['foot']; lk.add(foot_w(b, paw(None, ft[0], 0, ft[2], 0.32, 0.07, 0.04, 4, ank=0.048, top=0.16, tris=400)), pk, sym=True, name='foot')
    t0 = b.front(0, 0.58, -0.03, back=True)
    tm = M('skin', '#c89090', 0.5, [lambda t: (t.mul(0.96 + 0.04 * np.sin(t['t'] * 300)), setattr(t, 'h', t.h + np.sin(t['t'] * 300) * 0.002))])
    tail_on(b, lk, [t0, t0 + A(0, -0.2, -0.2), t0 + A(0.05, -0.45, -0.45), t0 + A(0.2, -0.52, -0.8), t0 + A(0.45, -0.52, -1.05), t0 + A(0.6, -0.5, -1.2)], [0.045, 0.035, 0.025, 0.012], tm, 24, 8, sway=0.08)
    lk.meta.update(face_meta(fp, dict(iris='#201818', size=0.7, pupil=0.5), sss='#ff7060', body=measure(b, faceSize=0.75), ears=dict(down=[0, 0, -0.5], back=[-0.5, 0, -0.2]),
                             fur=dict(len=0.02, density=10, droop=0.6), face=dict(rest=rest(smile=0.3), gain=gain(jawOpen=1.3, smile=1.3, frown=1.3))))
    emit(b, lk, None, 'mouse', 768, ssize=512)


if __name__ == '__main__':
    main({'mouse': build})
