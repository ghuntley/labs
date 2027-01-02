"""A dronkey: donkey head and ears on a little dragon. Built twice life size; each one gets its own coat."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

# Neutral base; the runtime tints masked areas per dronkey.
COAT, PALE, DARK, WING = '#d8d0c8', '#e4dcd0', '#8a8078', '#c04850'
H, K = 1.4, 2.5
EYE = A(0.046, 0.0, 0.045)
O = A(0, 1.06, 0.30 - EYE[2] * K)
STR = strands((0, 1, 0.5), 120, 0.08, 0.002)


def coat(t, m=1.0):
    t.mix('#b8b0a8', np.clip(0.5 + fbm(t.P, 5, 3, 2), 0, 1) * 0.6)
    w = worley(t.P, 40, 17); e = sstep(0.0, 0.2, w[:, 1] - w[:, 0]); t.mul(1 - (1 - e) * 0.2); t.h = t.h + e * 0.004
    t.mask = np.ones(t.n) * m


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.20, -0.05), (0, -0.04, -0.02), 0.055, 0.058, k=0.03)
    c.ell((0, 0.01, -0.015), (0.078, 0.075, 0.08), k=0.03)
    c.ell((0.045, -0.05, 0.0), (0.045, 0.05, 0.055), k=0.03, sym=True)
    zloft(c, [(0.02, 0.055, 0.02, -0.10), (0.08, 0.046, -0.005, -0.105), (0.13, 0.046, -0.012, -0.105), (0.165, 0.038, -0.025, -0.095), (0.185, 0.012, -0.05, -0.07)], k=0.03)
    c.ell((0, -0.045, 0.14), (0.05, 0.04, 0.045), k=0.02)
    with c.mirror(): nos = nostril(c, (0.028, -0.035, 0.178), (-0.3, 0.8, -0.5), 0.010, 0.006, 0.005, 0.5)
    I = eye_socket(c, EYE, 0.024, (0.4, 0.03, 1), brow=0.8, cheek=0.7)

    def paint(t, Q, L):
        coat(t); x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        pale = np.clip(sstep(0.08, 0.14, z) + falloff(Q, I['eye'], 0.04) * 0.6, 0, 1)
        t.mix(PALE, pale * 0.9); t.mask = 1 - pale * 0.7
        t.mix('#2a1c1a', nos(Q, 1.3)); STR(t)
    fp = snout_face(c, I, sk, O, K, dict(cls='fur', col=COAT, lip='#6a5850', lipA=0.7, shadow='#6a605a', rough=0.7, fk=0.8),
                    core=(0, -0.015, -0.01), mouth=(0, -0.072, 0.18), corner=(0.045, -0.074, 0.10), neck=(0, -0.14, -0.04), ndir=(0, -1, -0.25), crown=0.085, chin=-0.108, W=0.08, u=0.035,
                    hinge=(0, -0.05, 0.0), lift=0.010, nose=(0, -0.04, 0.185), cheek=(0.065, -0.05, 0.05), paint=paint, fur=0.6,
                    eye=dict(up=30, lo=24, tilt=2, up_pw=0.65), lash=0.35,
                    teeth=dict(n=4, h=0.014, w=0.024, block=True, over=0.2, arch=0.6, depth=0.012, gums=False, lh=0.7), res=0.65, uvk=1.2)
    return fp


def build(looks):
    fp = face(Skel())
    check(fp, 'dronkey')
    b = Beast(H); b.clay.k = 0.07
    nk = fp.W((0, -0.14, -0.04)); hd = fp.W((0, -0.08, -0.03))
    b.bone('hips', None, (0, 0.45, -0.25)); b.bone('spine', 'hips', (0, 0.47, -0.08)); b.bone('chest', 'spine', (0, 0.50, 0.08))
    NP = np.array([(0, 0.55, 0.14), lerp(A(0, 0.55, 0.14), hd, 0.5), hd])
    b.chain('neck', 'chest', NP); b.bone('head', 'neck2', hd); b.head(fp)
    ears_on(fp, (0.045, 0.06, -0.03), (0.6, 0.8, -0.2), 0.19, 0.042, ear_mat(COAT, '#c8a8a0', tip=DARK, mask=0.8), spring='longEar', fur=0.4, face=(0.3, 0, 1), th=0.3, n=10, seg=10, cup=0.6)
    TP = curve([(0, 0.45, -0.40), (0, 0.36, -0.65), (0, 0.22, -0.9), (0.05, 0.14, -1.15), (0.1, 0.14, -1.35)], 5)
    b.chain('tail', 'hips', TP)
    FL = [(0.15, 0.45, 0.12), (0.18, 0.27, 0.10), (0.18, 0.10, 0.14), (0.18, 0.04, 0.17)]
    BL = [(0.16, 0.44, -0.28), (0.21, 0.28, -0.18), (0.20, 0.11, -0.30), (0.20, 0.04, -0.27)]
    b.chain('fleg', 'chest', FL, sym=True); b.chain('bleg', 'hips', BL, sym=True)
    b.ell('hips', (0, 0.45, -0.27), (0.21, 0.21, 0.23)); b.ell('spine', (0, 0.44, -0.09), (0.25, 0.24, 0.25)); b.ell('chest', (0, 0.48, 0.08), (0.22, 0.22, 0.21))
    b.limb('neck', [0.16, 0.14, 0.13], k=0.06)
    b.clay.ref(fp.h.clay, 0, k=0.05, c=tuple(fp.o), scale=fp.k, tag='head')
    TR = [0.14, 0.10, 0.07, 0.045, 0.02]; b.limb('tail', TR, k=0.04)
    b.limb('fleg', [0.09, 0.07, 0.06, 0.055], k=0.05); b.limb('bleg', [0.13, 0.09, 0.06, 0.055], k=0.05)
    b.mesh(4000, 130, soft=0.04, it=8)
    sk = b.sk; lk = Look('dronkey:dronkey', sk, H, scale=0.5)

    def nw(P, L):
        w = sstep(-0.15, -0.09, L[:, 1]); return {'head': w, 'neck2': 1 - w}
    bm = weld_neck(b, fp, nw, gap=0.04, blend=0.1, reach=0.3)
    lk.add_face(fp, nw)
    fld = spine_field(list(TP[::-1]) + [(0, 0.45, -0.25), (0, 0.46, -0.08), (0, 0.50, 0.08)] + list(NP), TR[::-1] + [0.21, 0.23, 0.21, 0.16, 0.14, 0.13])

    def body(t):
        s, u, d = fld(t.P); coat(t); under = sstep(0.5, 0.75, u) * sstep(1.4, 1.15, d) * sstep(0.68, 0.55, t.y)
        t.mix(PALE, under * 0.9); t.mask = 1 - under * 0.6; t.mul(1 - under * 0.2 * sstep(0.2, 0.0, (s * 14) % 1))
    bm.fill('p1', 0.5); body_uv(bm, 0.8); lk.add(bm, M('fur', COAT, 0.7, [body]), name='body')
    hm = M('horn', '#4a403a', 0.4, [vary(0.1, 30)], dens=0.5)
    for n, p in (('fleg3_l', FL[2]), ('bleg3_l', BL[2])):
        h = turned([(0.001, 0), (0.075, 0), (0.08, 0.02), (0.065, 0.10), (0.001, 0.11)], 12, (p[0], 0, p[2] + 0.02)); lk.add(h, hm, n, sym=True)
    sp = spines(b.clay, [(0, 0.8, 0.05), (0, 0.7, -0.1), (0, 0.65, -0.35), (0, 0.4, -0.7), (0.05, 0.2, -1.1)], 11, 0.10, 0.04, flat=0.5)
    b.bind(sp, 0); lk.add(sp, M('scale', '#a03840', 0.5, [vary(0.1, 20)], dens=0.5), name='spines')
    # mane tuft
    tf = merge([spike((0.012 * ((i % 3) - 1), 0.075 - 0.006 * i, 0.03 - 0.018 * i), (0.02 * ((i % 3) - 1), 0.125 - 0.008 * i, 0.02 - 0.024 * i), 0.016, bend=(0, 0, 0.01), flat=0.6, up=(1, 0, 0)) for i in range(7)]); tf.fill('seed', 0.5)
    lk.add(to_world(fp, tf), hair_mat('#6a4a40', '#4a3430', rough=0.7, dens=0.5), 'head', name='mane')
    wb, wm = wing(b, (0.12, 0.66, 0.02), (0.45, 0.72, -0.08), (0.72, 0.75, 0.08), [(1.25, 0.74, -0.1), (1.12, 0.72, -0.45), (0.80, 0.70, -0.65)], (0.14, 0.62, -0.30), 0.03, n=4)
    lk.add(wb, M('scale', '#a03840', 0.5, [vary(0.1, 20)], dens=0.5), sym=True, name='wing')
    lk.add(wm, M('membrane', WING, 0.5, [vary(0.12, 8, '#8a2030', 0.5)], dens=0.5), sym=True, name='membrane')
    b.sockets(fp.W(fp.h.mouth_c), fp.W((0, 0.085, -0.015)), back=(0, 0.70, -0.1))
    lk.meta.update(face_meta(fp, dict(iris='#5a3a20', iris2='#8a6030', size=0.66, pupil=0.5, sclera='#ece4d8', fwd=0.15), sss='#ff6050',
                             body=dict(faceSize=0.6, eyeY=1.06, hipY=0.45, backY=0.7, length=1.0), reach=1.4, dims=dict(wingTip=b.wing_tip), frame=dict(at=[0, 0.75, -0.1], ext=2.3),
                             ears=dict(down=[0, 0, -0.6], back=[-0.6, 0, -0.3]),
                             face=dict(rest=rest(smile=0.6), gain=gain(jawOpen=1.1, smile=1.2, lipUp=1.4, lipDown=1.3))))
    emit(None, lk, None, 'dronkey', 768, ssize=512, ao=dict(r=0.2))


if __name__ == '__main__':
    main({'dronkey': build})
