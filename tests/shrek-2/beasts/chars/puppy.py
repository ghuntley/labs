"""A fluffy white lapdog with a pink bow. Built four times life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

WHITE, SHADE, PINK = '#ece6dc', '#cfc4b4', '#e070a0'
H, K = 1.4, 3.4
O = A(0, 1.06, 0.36)
NOSE = A(0, -0.030, 0.125)


def fluff(t):
    t.mix(SHADE, np.clip(0.4 + fbm(t.P, 5, 3, 2), 0, 1) * 0.5); t.mix(SHADE, sstep(0.2, -0.8, t.N[:, 1]) * 0.4)
    w = worley(t.P, 30, 4); t.h = t.h + (1 - w[:, 0]) * 0.006; t.mul(0.94 + 0.08 * (1 - w[:, 0]))


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.16, -0.05), (0, -0.04, -0.02), 0.065, 0.068, k=0.03)
    c.ell((0, 0.01, -0.015), (0.095, 0.09, 0.09), k=0.03)
    c.ell((0.055, -0.045, 0.02), (0.06, 0.055, 0.06), k=0.03, sym=True)
    c.ell((0, -0.04, 0.075), (0.045, 0.04, 0.05), k=0.03)
    I = eye_socket(c, (0.040, 0.0, 0.062), 0.019, (0.25, 0.03, 1), brow=0.6, cheek=0.6)

    def paint(t, Q, L):
        fluff(t); t.mix('#b8a898', falloff(Q, I['eye'], 0.03) * 0.4)
    path = lip_path(c, (0, -0.062, 0.115), (0.03, -0.064, 0.085), ctr=(0, -0.06, 0.05), lift=0.004)
    fp = critter(c, I, sk, O, K, dict(cls='fur', col=WHITE, lip='#3a2a28', lipA=0.9, shadow='#a89c90', rough=0.85, fk=0.8),
                 chin=-0.095, crown=0.10, W=0.095, zc=-0.015, neck=-0.108, zn=-0.04, chin_at=(0, -0.085, 0.06),
                 mouth=dict(path=path, w=0.03, u=0.026, reach=(1.3, 0.010, 0.014), depth=0.05), jaw=dict(hinge=(0, -0.045, 0.0), open=24),
                 topo=dict(r_mid=8), rig=dict(fs=0.09), nose=tuple(NOSE), cheek=(0.06, -0.04, 0.07), paint=paint, fur=1.0,
                 eye=dict(up=32, lo=28, tilt=0, up_pw=0.6, lo_pw=0.6), teeth=dict(n=4, h=0.006, w=0.016, lower=False, gums=False, depth=0.01), res=0.65)
    stick(fp, blob(NOSE, (0.017, 0.013, 0.013), 12, 8), M('gloss', '#1a1614', 0.3), gain=0.5, only=['sneer'])
    return fp


def build(looks):
    fp = face(Skel('quad'))
    check(fp, 'puppy')
    J = dict(hips=(0, 0.54, -0.32), spine=(0, 0.55, -0.12), chest=(0, 0.56, 0.06), upperchest=(0, 0.58, 0.22), neck=(0, 0.66, 0.26),
             neck2=tuple(fp.W((0, -0.115, -0.04))), head=tuple(fp.W((0, -0.06, -0.025))),
             fleg1=(0.14, 0.52, 0.22), fleg2=(0.14, 0.39, 0.21), fleg3=(0.14, 0.23, 0.23), fhoof=(0.14, 0.09, 0.23),
             bleg1=(0.14, 0.52, -0.34), bleg2=(0.15, 0.39, -0.29), bleg3=(0.14, 0.24, -0.39), bhoof=(0.14, 0.09, -0.37))
    q = Quad(H, J)

    def trunk(c):
        c.k = 0.08
        c.ell((0, 0.50, -0.30), (0.25, 0.24, 0.26)); c.ell((0, 0.50, -0.08), (0.26, 0.24, 0.28)); c.ell((0, 0.52, 0.14), (0.25, 0.25, 0.24))
        c.cone((0, 0.60, 0.22), fp.W((0, -0.10, -0.04)), 0.23, 0.21)
        c.ref(fp.h.clay, 0, k=0.06, c=tuple(fp.o), scale=fp.k)
    q.trunk(trunk)
    for p in 'fb':
        q.seg(p + 'leg1', p + 'leg2', [0.15, 0.14], k=0.07); q.seg(p + 'leg2', p + 'leg3', [0.14, 0.13], k=0.05); q.seg(p + 'leg3', p + 'hoof', [0.13, 0.13], k=0.05)
        q.blob(p + 'hoof', q[p + 'hoof'] + A(0, -0.01, 0.03), (0.13, 0.09, 0.145), k=0.03)
    q.clay.noise(0.012, 9, 2, 3)
    q.mesh(0.014, 5000, soft=0.05)
    fp.sk = sk = q.sk; fp.place()
    lk = Look('puppy:puppy', sk, H, scale=0.25)

    def nw(P, L):
        w = sstep(-0.115, -0.07, L[:, 1]); return {'head': w, 'neck2': 1 - w}
    bm = weld_neck(q, fp, nw, gap=0.04, blend=0.12, axis=(0, 1, 0.6), reach=0.36)
    lk.add_face(fp, nw)
    fur = fur_mat(WHITE, [fluff], p1=1.0, rough=0.85)
    bm.fill('p1', 1.0); body_uv(bm, 0.8); lk.add(bm, fur, name='body')
    # floppy ears
    base = fp.W((0.08, 0.03, -0.02))
    e, P = long_ear(base, (0.3, -0.95, 0.0), 0.40, 0.15, face=(-1, 0, 0.3), th=0.7, n=8, seg=10, bend=(0.05, 0, 0), cup=0.2, shape=[(0, 0.6), (0.4, 1.0), (0.8, 0.95), (1, 0.3)])
    e.fill('p1', 1.0); body_uv(e, 0.8); quad_ears(q, lk, e, P, fur, kind='longEar')
    # pom tail
    t0 = A(0, 0.62, -0.48); TP = curve([t0, t0 + A(0, 0.12, -0.10), t0 + A(0, 0.26, -0.10), t0 + A(0, 0.34, 0.0)], 10)
    tm = sweep(TP, np.interp(np.linspace(0, 1, 10), [0, 0.5, 1], [0.07, 0.13, 0.09]), 10, capn=3); tm.fill('p1', 1.0); body_uv(tm, 0.8)
    quad_tail(q, lk, [(tm, fur, 'body')], TP, sway=0.35, hz=2.5, axis=[0, 0, 1])
    lk.add(bow(fp.W((0, 0.098, 0.0)), (0, 0.5, 1), 0.11, 0.5), fabric(PINK, 'silk'), 'head', name='bow')
    quad_sockets(q, fp, fp.W((0, 0.10, -0.015)), -0.12, -0.32)
    lk.meta.update(face_meta(fp, dict(iris='#2a1a10', iris2='#4a2a18', size=0.8, pupil=0.6, sclera='#d8d0c4', fwd=0.1), sss='#e0a090',
                             body=dict(faceSize=0.72, hipY=0.54, eyeY=1.06, backY=0.74, length=0.95, girth=0.26),
                             ears=dict(down=[0, 0, 0.1], back=[-0.4, 0, 0]), fur=dict(len=0.07, density=10, droop=0.6), reach=1.1,
                             face=dict(rest=rest(smile=0.4), gain=gain(jawOpen=1.3, smile=1.3))))
    emit(None, lk, None, 'puppy', 512, ssize=256)


if __name__ == '__main__':
    main({'puppy': build})
