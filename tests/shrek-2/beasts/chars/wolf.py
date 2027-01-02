"""The Big Bad Wolf in granny's nightgown and mob cap."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from beast import *

GREY, DARK, PALE, TAN = '#7c7064', '#4e463e', '#cfc4b4', '#9a8068'
GOWN, GOWN2 = '#dca4b4', '#b8708a'
H, K = 1.9, 2.05
O = A(0, 1.69, 0.05)
NOSE = A(0, -0.022, 0.165)
STR = strands((0, 1, 0.6), 300, 0.12, 0.0006)


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.20, -0.03), (0, -0.04, -0.02), 0.058, 0.058, k=0.03)
    c.ell((0, 0.012, -0.015), (0.082, 0.072, 0.085), k=0.03)
    c.ell((0.058, -0.045, -0.005), (0.05, 0.05, 0.055), k=0.035, sym=True)     # ruff
    c.ell((0, -0.045, 0.01), (0.075, 0.055, 0.07), k=0.03)
    zloft(c, [(0.02, 0.05, 0.02, -0.085), (0.07, 0.040, 0.004, -0.082), (0.12, 0.031, -0.004, -0.076), (0.155, 0.024, -0.010, -0.066), (0.172, 0.010, -0.022, -0.045)], k=0.03)
    c.cone((0, 0.02, 0.05), (0, -0.012, 0.10), 0.02, 0.016, k=0.025)
    I = eye_socket(c, (0.038, 0.0, 0.050), 0.0175, (0.28, 0.0, 1), brow=1.0, cheek=0.8)

    def paint(t, Q, L):
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]; n = fbm(L * A(1, 1, 0.5), 120, 2, 3) * 0.01
        t.mix(TAN, np.clip(0.5 + fbm(L, 30, 3, 1), 0, 1) * 0.4)
        t.mix(DARK, sstep(0.02, 0.07, y + n) * 0.6 + sstep(0.02, 0.0, x + n) * sstep(0.0, 0.05, z) * 0.3)
        pale = sstep(-0.022, -0.04, y + n - np.clip(x - 0.04, 0, 1) * 0.2) + sstep(0.07, 0.10, x + n) * sstep(0.0, -0.03, y)
        t.mix(PALE, np.clip(pale, 0, 1) * 0.85)
        t.mix(PALE, falloff(Q, I['E'](0.1, 1.5, 0.8), 0.014) * 0.6)
        t.mix(DARK, falloff(Q, I['eye'], 0.03) * 0.4)
        STR(t)
    fp = snout_face(c, I, sk, O, K, dict(cls='fur', col=GREY, lip='#2a2220', lipA=0.9, shadow='#3a322c', rough=0.8),
                    core=(0, -0.01, -0.01), mouth=(0, -0.052, 0.165), corner=(0.04, -0.056, 0.075), neck=(0, -0.13, -0.028), crown=0.084, chin=-0.10, W=0.09, u=0.03,
                    hinge=(0, -0.04, 0.0), lift=0.004, nose=tuple(NOSE), cheek=(0.06, -0.04, 0.05), paint=paint, fur=lambda V: 1 - 0.6 * sstep(0.08, 0.15, V[:, 2]),
                    eye=dict(up=22, lo=20, tilt=8), brows={'3d': 1, 'col': DARK, 'w': 0.004, 'th': 0.002},
                    teeth=dict(n=10, h=0.008, w=0.020, fangs=0.8, over=0.1, arch=0.9, depth=0.014, lh=0.8), res=0.8)
    n = blob(NOSE + A(0, 0.002, -0.004), (0.017, 0.013, 0.013), 12, 8)
    stick(fp, n, M('gloss', '#1e1a18', 0.3), gain=0.5, only=['sneer'])
    ruff(fp, [(0.10, -0.04, 0.0), (0.10, -0.065, 0.0), (0.08, -0.085, 0.01)], (0.3, -0.8, -0.5), 0.035, 0.016, fur_mat(mixc(GREY, PALE, 0.5), [vary(0.1, 60)], p1=0.5), n=4, jit=0.15)
    return fp


def cap():
    """Mob cap in head space."""
    c = Clay(); c.ell((0, 0.07, -0.03), (0.085, 0.05, 0.085), k=0.02)
    rng = np.random.default_rng(4)
    for i in range(10):
        a = i / 10 * 2 * np.pi; c.ball((math.cos(a) * 0.06, 0.075 + rng.uniform(-0.005, 0.01), -0.03 + math.sin(a) * 0.06), 0.035, k=0.02)
    m = c.mesh(0.005, tris=900)
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False); G = []
    for f in (0, 0.5, 1):
        r = 0.08 + 0.022 * f + 0.006 * np.sin(a * 16) * f
        G.append(np.stack([np.sin(a) * r, 0.06 - 0.018 * f + 0.004 * np.cos(a * 16) * f, -0.03 + np.cos(a) * r], 1))
    fr = sheet(np.array(G), 0.003, True)
    for g in (m, fr): g.xform(t=(0, 0.022, -0.03), rot=(-22, 0, 0), s=(0.75, 0.75, 0.78))
    return m, fr


def gown_mat():
    return fabric(GOWN, 'cloth', 0.85, v=0.05, extra=[dots(GOWN2, 0.045, 0.12, 0.7, coord=lambda t: cyl(t, r=0.25)), vfolds(0.004, 40, 0.08), trim('#f0e4e8', 0.03, 0, 'hem', pattern=p_dots(0.02), col2=GOWN2)])


def build(looks):
    fp = face(Skel())
    if os.environ.get('BEAST_HEAD'): check(fp, 'wolf')
    b = biped(H, 0.92, 1.38, 0.22, 0.56, 1.56, 0.11, 0.10, neck=1.46, toe=0.14, stance=0.13, hz=0.0)
    b.trunk([(0.80, 0.05, 0.04, 0.04, 0), (0.84, 0.14, 0.11, 0.11, 0), (0.95, 0.19, 0.15, 0.14, 0), (1.08, 0.20, 0.19, 0.14, 0.01), (1.22, 0.20, 0.17, 0.14, 0.0),
             (1.31, 0.21, 0.15, 0.14, 0), (1.38, 0.20, 0.12, 0.12, 0), (1.43, 0.13, 0.11, 0.11, -0.005), (1.50, 0.10, 0.10, 0.10, -0.01)], k=0.05)
    neck_graft(b, fp.h.clay, fp.o, fp.k, top=-0.08, inset=0.004, blend=0.04)
    limbs(b, (0.065, 0.052, 0.042), (0.10, 0.065, 0.045))
    b.mesh(0.009, 6000); std_helpers(b, belly=((0, 1.08, 0.12), (0.2, 0.18, 0.16), 0.012))
    fp.sk = sk = b.sk; fp.place()
    ears_on(fp, (0.062, 0.045, -0.005), (0.55, 0.83, 0.05), 0.08, 0.032, ear_mat(GREY, '#b8a898', tip=DARK), face=(0.3, 0, 1), th=0.25, n=8, seg=10, cup=0.6,
            shape=[(0, 0.9), (0.2, 1.0), (0.55, 0.7), (0.85, 0.35), (1, 0.06)])
    hm, hi = hand(b, L=0.23, W=0.12, T=0.05, nf=3, fr=1.05, tris=800, wrist=0.042, curl=0.25, spread=1.3, tip=0.9, knuckle=0.3, web=1.4)
    std_sockets(b, hi['grip'], fp.W((0, 0.09, -0.015)), fp.W(fp.h.mouth_c))
    lk = Look('wolf:nightgown', sk, H)
    nw = neck_blend(-0.135, -0.08, 0.3, 0.4)
    P, N, W = fp.neck_ring(nw)
    lk.add_face(fp, nw)
    fur = fur_mat(GREY, [vary(0.12, 15, TAN, 0.4), STR])
    T = Tailor(b)
    yk = neck_yoke(b, P, N, T.neckline(1.36, 1.40, 1.40), 6, T, W); yk.fill('p1', 1.0); body_uv(yk)
    lk.add(yk, fur_mat(GREY, [lambda t: t.mix(PALE, sstep(0.0, 0.6, t.N[:, 2]) * 0.8), STR]), name='neck')

    gm = gown_mat(); lace = fabric('#f0e6ea', 'cloth', 0.85, v=0.04)
    neck = (1.41, 1.45, 1.45)
    bod = top(b, 1.15, neck, sleeves=dict(to=0.88, ease=0.012, puff=0.012, rows=12, fold=0.004), gap=0.012, n=40)
    lk.add(bod, fabric(GOWN, 'cloth', 0.85, v=0.05, fold=0.003, extra=[dots(GOWN2, 0.045, 0.12, 0.7, coord=lambda t: (t.x + t.z * 0.7, t.y))]), name='bodice')
    cl = collar(b, neck, h=0.02, flare=0.025, fold=0.5, gap=0.014); lk.add(cl, lace, name='collar')
    lk.add(arm(b, 0.84, 0.92, gap=0.02, thick=0.006, rows=3, lip=(True, True)), lace, sym=True, name='cuff')
    G = skirt_grid(b, 1.19, 0.36, flare=0.12, n=56, rows=16, gap=0.02, folds=11, famp=0.025, prof=[(0, 0), (0.2, 0.015), (1, 0.10)])
    skirt(b, lk, G, gm, chains=8, segs=3, follow=0.75, inner=0.4)
    lk.add(belt(b, 1.185, 0.035, 0.03, 0.008), fabric(GOWN2, 'silk'), name='sash')
    p = b.front(0, 1.40, 0.035); lk.add(bow(p, (0, 0.2, 1), 0.045, 1.0), fabric(GOWN2, 'silk'), 'upperchest', name='bow')

    lk.add(hm, fur_mat(DARK, [vary(0.12, 40)], p1=0.5), sym=True, name='hand')
    lk.add(bind_to(b, claws(hi['tips'], 0.02, 0.007), hm), M('horn', '#2a2420', 0.4), sym=True, name='claws')
    lg = legs(b, frm=0.45, to=1.0, gap=0.0, rows=8); lg.fill('p1', 0.8); body_uv(lg); lk.add(lg, fur, sym=True, name='leg')
    ft = b['foot']; lk.add(foot_w(b, paw(None, ft[0], 0, ft[2], 0.22, 0.07, 0.045, 4, ank=0.048, top=0.16)), fur_mat(DARK, [vary(0.12, 40)], p1=0.5), sym=True, name='foot')
    # bushy tail peeking out under the hem
    t0 = A(0, 0.85, -0.12); TP = curve([t0, (0, 0.6, -0.25), (0, 0.38, -0.36), (0.03, 0.24, -0.52), (0.06, 0.22, -0.68)], 14)
    tf, _ = tuft(TP, 0.07, 12, 1.0, 3, th=0.6); core = sweep(TP, np.interp(np.linspace(0, 1, 14), [0, 0.5, 1], [0.03, 0.06, 0.01]), 8, capn=1); core.fill('seed', 0.5)
    quad_tail(b, lk, [(groom_merge([tf, core]), hair_mat(GREY, TAN, tip=PALE, rough=0.7, dens=0.5), 'body')], TP, sway=0.06, hz=0.4, axis=[0, 1, 0])

    m, fr = cap()
    lk.add(to_world(fp, m), fabric(GOWN, 'cloth', 0.85, fold=0.004, ffreq=60, extra=[dots(GOWN2, 0.04, 0.12, 0.7, coord=lambda t: (t.x, t.z))]), 'head', name='cap')
    lk.add(to_world(fp, fr), lace, 'head', name='frill')
    lk.meta.update(face_meta(fp, dict(iris='#b08a20', iris2='#e0c050', size=0.62, pupil=0.4, sclera='#e0d8c8', fwd=0.1), sss='#d08060', body=measure(b, faceSize=0.52, armDown=62),
                             ears=dict(down=[0, 0, -0.5], back=[-0.5, 0, -0.3]), fur=dict(len=0.012, density=14, droop=0.8),
                             face=dict(rest=dict(blinkL=0.25, blinkR=0.25), gain=gain(jawOpen=1.4, lipUp=1.5, lipDown=1.4, smile=1.2, frown=1.2))))
    emit(b, lk, None, 'wolf', 1024, ssize=512)


if __name__ == '__main__':
    main({'nightgown': build})
