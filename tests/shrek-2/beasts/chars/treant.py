"""The tree that drinks at the Poison Apple."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

BARK, DARK, MOSS, LEAF = '#6e5440', '#33251a', '#56682a', '#4e6a2a'
H, K = 2.4, 2.6
O = A(0, 1.86, 0.0)
BK = bark(BARK, DARK, 14, h=0.012)
MOSSY = bark(BARK, DARK, 14, h=0.012, extra=[lambda t: t.mix(MOSS, sstep(0.25, 0.5, fbm(t.P, 4, 4, 12) + t.N[:, 1] * 0.2) * 0.7)])


def face(sk):
    c = Clay(); c.k = 0.03
    c.cone((0, -0.20, 0), (0, 0.06, 0), 0.095, 0.085, k=0.03)
    c.ell((0, 0.07, 0), (0.085, 0.06, 0.085), k=0.03)
    c.cone((0, 0.0, 0.08), (0, -0.045, 0.125), 0.012, 0.016, k=0.015)      # knotty nose
    c.ell((0.05, -0.05, 0.065), (0.03, 0.025, 0.025), k=0.02, sym=True)
    I = eye_socket(c, (0.042, 0.0, 0.074), 0.021, (0.25, 0, 1), brow=1.3, cheek=0.8)

    def paint(t, Q, L):
        BK.paint[0](t); t.mix('#1e140c', falloff(Q, I['eye'], 0.035) * 0.6)
    fp = critter(c, I, sk, O, K, dict(cls='bark', col=BARK, lip='#3a2a1c', lipA=0.8, shadow='#1e140c', socketA=0.6, liner='#120c08', rough=0.9, cavity='#120a06', gum='#3a2414', tongue='#4a3020', teeth='#b8a078', trans=0.0, dk=0.6),
                 chin=-0.13, crown=0.13, W=0.095, zc=0.0, neck=-0.14, chart=dome_chart(c, -0.14, 0.13, 0.1, low=-0.09), chin_at=(0, -0.12, 0.09),
                 mouth=dict(y=-0.085, w=0.045, u=0.04, curve=-0.006, depth=0.06), jaw=dict(hinge=(0, -0.06, 0.0), open=16, neck=((0, -0.14, 0), (0, 1, 0.4)), neck_w=0.02),
                 topo=dict(r_mid=10, r_nk=2), rig=dict(fs=0.09, browA=1.0), nose=(0, -0.045, 0.13), cheek=(0.05, -0.05, 0.09), paint=paint,
                 eye=dict(up=26, lo=20, tilt=6), brows=dict(col=MOSS, w=0.008, th=0.006, y=1.7, tilt=0.5), teeth=dict(n=6, h=0.01, w=0.03, uneven=0.4, gums=False, lower=False), res=0.7)
    coat_uv(fp, 1.0)
    return fp


def clump(c, r, rng, n=40):
    """A mass of leaves: a lumpy core and leaf cards."""
    cl = Clay(); c = A(c); cl.ball(c, r * 0.6, k=r * 0.3)
    for i in range(6): cl.ball(c + norm(rng.normal(size=3)) * r * 0.45, r * rng.uniform(0.35, 0.5), k=r * 0.2)
    core = cl.mesh(r / 8, tris=300); cards = []
    for i in range(n):
        d = norm(rng.normal(size=3)); p = c + d * r * rng.uniform(0.6, 0.8); e = p + norm(d + rng.normal(0, 0.6, 3)) * r * 0.6
        cards.append(leaf(p, e, r * 0.22, up=norm(d + A(0, 0.8, 0)), n=3, seed=rng.random()))
    cm = cards_merge(cards); cm.n = norm(cm.v - c); return core, cm


def build(looks):
    fp = face(Skel())
    check(fp, 'treant')
    b = biped(H, 0.75, 1.30, 0.30, 0.80, 1.66, 0.15, 0.14, neck=1.52, toe=0.2, stance=0.2)
    b.trunk([(0.60, 0.08, 0.08, 0.08, 0), (0.66, 0.24, 0.22, 0.22, 0), (0.85, 0.29, 0.27, 0.26, 0), (1.10, 0.28, 0.26, 0.26, 0), (1.30, 0.28, 0.26, 0.26, 0), (1.48, 0.25, 0.25, 0.25, 0), (1.62, 0.23, 0.23, 0.23, 0)], k=0.08)
    graft(b, fp, 0.06)
    limbs(b, (0.11, 0.08, 0.055), (0.16, 0.13, 0.13), k=0.08)
    rng = np.random.default_rng(5)
    for i in range(8):
        a = rng.uniform(0.8, 5.5); y = rng.uniform(0.8, 1.3); b.blob((math.sin(a) * 0.27, y, math.cos(a) * 0.25), (0.07, 0.09, 0.07), k=0.05)
    b.clay.noise(0.015, 6, 2, 2)
    b.mesh(0.014, 6000); std_helpers(b); b.rebind = 0.5
    fp.sk = sk = b.sk; fp.place()
    hm, hi = hand(b, L=0.36, W=0.14, T=0.06, nf=3, fr=0.8, flen=1.3, tris=600, wrist=0.055, curl=0.2, spread=1.8, tip=0.4, knuckle=0.5, nails=False)
    std_sockets(b, hi['grip'], fp.W((0, 0.13, 0)), fp.W(fp.h.mouth_c))
    lk = Look('treant:tree', sk, H)
    nw = neck_blend(-0.145, -0.09, 0.2, 0.4)
    bm = weld_neck(b, fp, nw, gap=0.03, blend=0.08)
    lk.add_face(fp, nw)
    body_uv(bm); lk.add(bm, MOSSY, name='body')
    twig = bark(BARK, DARK, 30, axis=(1, 0, 0), h=0.004)
    lk.add(hm, twig, sym=True, name='hand')
    # root feet
    ft = b['foot']; roots = []
    for a in (-0.9, -0.3, 0.3, 0.9, 2.0, 3.1):
        d = A(math.sin(a), 0, math.cos(a)); l = 0.30 if abs(a) < 1.5 else 0.2
        roots.append(tube([ft + A(0, 0.08, 0), ft * A(1, 0, 1) + d * l * 0.5 + A(0, 0.07, 0), ft * A(1, 0, 1) + d * l + A(0, 0.02, 0)], [0.09, 0.06, 0.02], 6, 8))
    lk.add(foot_w(b, merge(roots)), BK, sym=True, name='roots')
    # crown of branches and leaves, and twigs off the arms
    core_m = M('foliage', '#3a5220', 0.7, [vary(0.2, 20, '#5a6a28', 0.6), lambda t: setattr(t, 'h', t.h + worley(t.P, 30, 2)[:, 0] * 0.02)], dens=0.5)
    leaf_m = M('leaf', LEAF, 0.6, [vary(0.25, 15, '#8a7a2a', 0.5)], dens=0.3)
    top = fp.W((0, 0.08, 0)); br = []
    for i, (a, l, up) in enumerate(((1.0, 0.45, 0.22), (2.2, 0.5, 0.18), (3.3, 0.4, 0.3), (4.3, 0.5, 0.16), (5.3, 0.42, 0.25), (0, 0.05, 0.36))):
        d = A(math.sin(a), 0, math.cos(a)); s0 = top + d * 0.12; e = top + d * l + A(0, up, 0)
        br.append(tube([s0, lerp(s0, e, 0.5) + A(0, 0.08, 0) + rng.normal(0, 0.04, 3), e], [0.07, 0.045, 0.02], 8, 7))
        core, cm = clump(e, 0.26, rng, 40); lk.add(core, core_m, 'head'); lk.add(cm, leaf_m, 'head', 'body:cards')
    lk.add(merge(br), BK, 'head', name='branches')
    fa = b['forearm']; e = fa + A(0.1, 0.22, -0.12)
    lk.add(tube([fa, lerp(fa, e, 0.5) + A(0.03, 0, 0), e], [0.035, 0.025, 0.01], 6, 6), twig, 'forearm_l', sym=True)
    core, cm = clump(e, 0.12, rng, 16); lk.add(core, core_m, 'forearm_l', sym=True); lk.add(cm, leaf_m, 'forearm_l', 'body:cards', sym=True)
    # mossy beard
    bd = merge([spike(fp.W((x, -0.115, 0.085 - abs(x) * 0.5)), fp.W((x * 1.1, -0.115 - 0.10 * (1 - abs(x) * 8), 0.11 - abs(x) * 0.4)), 0.035, bend=(0, 0, 0.03), flat=0.6, up=(0, 0, 1)) for x in np.linspace(-0.06, 0.06, 9)])
    lk.add(bd, M('foliage', MOSS, 0.9, [vary(0.25, 40)]), 'head', name='beard')
    lk.meta.update(face_meta(fp, dict(iris='#c89020', iris2='#f0c850', size=0.7, pupil=0.4, sclera='#c8b890', fwd=0.1), sss='#806040', body=measure(b, faceSize=0.6),
                             face=dict(rest=rest(browDn=0.4, frown=0.3), gain=gain(jawOpen=1.3))))
    emit(b, lk, None, 'treant', 1024, ssize=512)


if __name__ == '__main__':
    main({'tree': build})
