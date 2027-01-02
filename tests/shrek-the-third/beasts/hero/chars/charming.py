"""Prince Charming."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from costume import *
import hairdos as hd

SKIN = '#d09a7a'
HAIR, HAIR2 = '#a47c3c', '#d8b46a'
LINE = hd.soft_line(40, 32, 8, -45)

HEAD = dict(W=0.074, crown=0.106, chin=-0.128, sq=2.4, jsq=2.7, cheekw=1.02, jaw=0.97, chinw=0.52, jawy=-0.094, taper=0.82,
            chinz=0.012, chinr=1.1, chinh=1.3, cleft=1.2, neck=0.058,
            ex=0.034, er=0.0175, brow=1.3, browy=0.022, cheek=1.0, cheeky=-0.027, cheekx=0.64, hollow=0.8, bone=1.3,
            ny=-0.046, nz=0.026, nw=0.017, ntip=0.010, nbridge=0.0095, nroot=0.009,
            my=-0.075, mw=0.031, muzzle=1.0, fold=0.5,
            eye=dict(up=19, lo=17, tilt=3),
            mouth=dict(lip_u=0.0065, lip_l=0.009, full_u=0.003, full_l=0.0042, curve=0.0025, bow=0.2))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, brows=dict(w=0.0036, col='#7a5a2a', arch=0.004), ears=0, hairline_=(LINE, '#7a5a2a'))


def mane(fp):
    def build(c, W):
        c.loft([(-0.2, 0.135, 0.09, 0.135, -0.02), (-0.13, 0.122, 0.09, 0.125, -0.02), (-0.095, 0.102, 0.085, 0.110, -0.02), (-0.05, 0.106, 0.09, 0.118, -0.02),
                (0.0, 0.106, 0.095, 0.122, -0.02), (0.05, 0.094, 0.09, 0.108, -0.02), (0.09, 0.06, 0.07, 0.07, -0.02)], k=0.035)
        # the two swept waves rising off the forehead
        c.ell((0.036, 0.088, 0.062), (0.052, 0.040, 0.062), rot=(-10, 20, -20), k=0.035, sym=True)
        c.ell((0, 0.088, 0.03), (0.05, 0.03, 0.07), k=0.04)
    def wave(s, u, t, G, W):
        rad = norm((G - W.S.c) * A(1, 0, 1))
        return G + rad * (0.006 * np.sin(t * 12 + u * 5) * sstep(0.4, 0.7, t))[..., None]
    W, ps = hd.sculpt_falling(fp, build, lambda u: -0.125 + 0.03 * (1 - u) ** 2, LINE, vol=0.016, open_=lambda t: 52 + 22 * t, shape=wave, n=16, w=0.022, th=0.004, over=0.02, amp=0.004)
    return W


def preview(sk, o, k):
    fp = face(sk, o, k); fp.add(mane(fp).mesh(), hd.wig_mat(HAIR, HAIR2, skin=SKIN)); return fp


EYES = dict(preview=dict(iris='#4a78a8', iris2='#8aa8b8', size=0.6))
BODY = dict(H=1.88, head=0.27, hair=0.03, sh=0.215, chest=(0.18, 0.13, 0.11), waist=(0.135, 0.098, 0.088), pecs=0.008)


# ---------------------------------------------------------------- outfits
def quilt_in(hw, size=0.035):
    q = quilt(size, 1.0)
    def f(t):
        m = (np.abs(t.x) < hw) * (t.z > 0) * 1.0; col = t.col.copy(); h = t.h.copy(); q(t); t.col = lerp(col, t.col, m[:, None]); t.h = lerp(h, t.h, m)
    return f


def royal(o):
    c.use(o.lk, 'hair')
    blue, pale, gold = '#4a5aa0', '#a8b0cc', '#b89048'
    uv = body_uv(o.c)
    front = lambda t: sstep(0.004, -0.004, np.abs(t.x) - (0.07 + 0.05 * np.clip((t.y - o.Y(0.3)) / 0.3, 0, 1))) * (t.z > 0) * (np.abs(t['part']) < 0.5)
    edge = lambda t: sstep(0.008, 0.005, np.abs(np.abs(t.x) - (0.07 + 0.05 * np.clip((t.y - o.Y(0.3)) / 0.3, 0, 1)))) * (t.z > 0) * (np.abs(t['part']) < 0.5)
    def pan(t):
        m = front(t); t.mix(pale, m); q = quilt(0.035, 1.0, uv); col = t.col.copy(); h = t.h.copy(); q(t); t.col = lerp(col, t.col, m[:, None]); t.h = lerp(h, t.h, m)
    top = o.top(garb(o.c, blue, 'cloth', '#5666ac', rough=0.6, extra=[pan, where(edge, gold, 1, 0.6, 0.4, 0.0015), vstripe(blue, 0, 0.008), braid_trim(gold, w=0.014, metal=0.5)]), 0.2, neck=o.high())
    o.collar(garb(o.c, pale, 'silk', amt=0, extra=[braid_trim(gold, w=0.008, metal=0.5, pat='plain')]), 0.03, 0.004)
    o.buttons(top, metal(gold), 0.3, 0.9, 7, r=0.007)
    G, rig = o.hem(drape_mat(blue, 'cloth', '#5666ac', rough=0.6, extra=[panel(pale, lambda y: 0.07 + 0 * y), quilt_in(0.07), vstripe(gold, 0.07, 0.006, both_=True, metal=0.6), vstripe(blue, 0, 0.008), braid_trim(gold, w=0.02, key='hem', metal=0.5)]), 0.22, 0.30, 0.06)
    o.belt(leather('#c8c0b0', 0.4), 0.2, 0.035, 0.022)
    o.cuff(garb(o.c, pale, 'silk', amt=0, extra=[braid_trim(gold, w=0.01, metal=0.5, pat='plain')]), 0.88, 0.1, 0.016, 0.008)
    o.legs(fabric('#3a4060', 'cloth', extra=[folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.08)]))
    o.boots('#2a2420', 0.85, cuff=0.06)


def disguise(o):
    c.use(o.lk, 'hair'); noble(o)


def ball(o):
    c.use(o.lk, 'hair')
    white, gold, mustard = '#d8d0bc', '#b88a34', '#9a7c34'
    top = o.top(garb(o.c, white, 'silk', amt=0.6, extra=[sleeves_only(where(lambda t: np.ones(t.n), mustard, rough=0.6)), torso_only(scales(0.025, 0.8, body_uv(o.c))),
                                                         vstripe(gold, 0, 0.008, back=True, metal=0.8, rough=0.35), braid_trim(gold, w=0.016)]), 0.15, neck=o.high())
    o.collar(garb(o.c, gold, 'silk', amt=0, mask=0.5), 0.03, 0.004, opening=0.25)
    o.hem(drape_mat(white, 'silk', amt=0.6, extra=[vstripe(gold, 0, 0.008, back=True, metal=0.8), braid_trim(gold, w=0.03, key='hem', pat='diamond')]), 0.18, 0.2, 0.04, famp=0.005)
    o.belt(M('metal', gold, 0.35, dots('#8a6020', 0.03, 0.3)), 0.18, 0.025, 0.02, buckle_=None)
    o.cuff(garb(o.c, white, 'silk', amt=0, extra=[braid_trim(gold, w=0.01)]), 0.88, 0.1, 0.016, 0.006)
    o.legs(fabric('#d8ccb0', 'cloth', extra=[folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.06)]))
    o.boots('#a8843c', 0.95, cuff=0.05, cuffc='#c8a048')


def plate(o):
    st = steel('#c4c8d0', 0.26, [trim('#e0e4ea', 0.01, 0, 'edge', rough=0.2)])
    ml = mail_mat('#7c7e84')
    o.top(ml, 0.1, neck=o.neck(0.0), sleeves=o.sleeve(0.97, 0.004))
    o.legs(ml, gap=0.004, fold=0)
    cuirass(o, st, 0.98, 0.25, 0.028, 0.016, 0.07, trim_=st, belly=0.01)
    lames(o, st, 0.27, o.hip - 0.10, 3, 0.03, 0.04)
    gorget(o, st, 0.022, 0.06)
    pauldron(o, st, 1.05, 3)
    limb_plate(o, st, 'arm', 0.2, 0.46, 0.014); limb_plate(o, st, 'arm', 0.58, 0.93, 0.014, flare=0.004)
    limb_plate(o, st, 'arm', 0.92, 1.04, 0.03, flare=-0.012, rows=4)
    cop(o, st, 'forearm', 0.05)
    limb_plate(o, st, 'leg', 0.15, 0.45, 0.016, arc_=(0, 2.0)); limb_plate(o, st, 'leg', 0.56, 0.95, 0.016, bulge=0.006)
    cop(o, st, 'shin', 0.06, (0, 0, 1))
    o.boots(top=0.15, mat=steel('#b0b4bc', 0.3, [folds(0.002, 160, (0, 0.3, 1), 0.5, 1, 0.2, sharp=True)]), point=0.5)


def armor(o):
    c.use(o.lk, 'hair'); plate(o)


def helm(fp):
    """Closed helm with a pointed visor and an eye slit, in head space."""
    cl = Clay(); cl.k = 0.03
    cl.loft(silhouette([(-0.19, 0.122, 0.140, -0.160, 2.2), (-0.15, 0.104, 0.150, -0.130, 2.2), (-0.10, 0.104, 0.168, -0.130, 2.0), (-0.05, 0.108, 0.180, -0.138, 1.9),
                        (0.0, 0.110, 0.160, -0.142, 2.0), (0.05, 0.106, 0.136, -0.138, 2.0), (0.095, 0.086, 0.100, -0.115, 2.0), (0.125, 0.052, 0.052, -0.072, 2.0), (0.140, 0.006, -0.004, -0.016, 2.0)]), k=0.02)
    cl.cone((0, 0.03, 0.12), (0, -0.06, 0.165), 0.03, 0.022, k=0.05, flat=(0.8, 1.2), up=(0, 1, 0))
    cl.cone((0, -0.06, 0.165), (0, -0.15, 0.145), 0.022, 0.02, k=0.05, flat=(0.8, 1.2), up=(0, 1, 0))
    cl.plane((0, -0.175, 0), (0, -1, 0.12), k=0.006)
    outer = Clay(); outer.ref(cl, 0, k=0)
    cl.box((0, 0.004, 0.17), (0.085, 0.008, 0.09), r=0.005, k=0.004, mode='sub')
    m = cl.mesh(0.004, tris=3000)
    P = outer.hit(np.array([[0, 0.0, 0.0]] * 14), np.array([[0, math.sin(a), math.cos(a)] for a in np.linspace(0.75, 2.9, 14)]), 0.5, mode=2)
    crest = sweep(P, np.stack([np.full(14, 0.005), 0.012 * np.sin(np.linspace(0.3, 2.9, 14)) + 0.002], 1), 6, up=norm(P), capn=1)
    return m, crest


def helmet(o):
    plate(o)
    m, crest = helm(o.c.fp)
    def slits(t):
        L = t['lp']; x = np.abs(L[:, 0])
        v = (sstep(0.003, 0.0015, np.abs(((x - 0.02) / 0.012) % 1 - 0.5) * 0.012) * (x > 0.02) * (x < 0.07) * (np.abs(L[:, 1] + 0.075) < 0.02) * (L[:, 2] > 0.08))
        inner = sstep(0.018, 0.012, np.abs(L[:, 1] - 0.004)) * (x < 0.095) * (L[:, 2] > 0.06) * sstep(0.9, 0.6, t.N[:, 2] + (L[:, 2] < 0.1) * -1.0)
        v = np.maximum(v, inner); t.mix('#101012', v); t.mask = np.maximum(t.mask, v)
        seam = np.exp(-((L[:, 1] + 0.03 + x * 0.3) / 0.003) ** 2) * (L[:, 2] > 0.0); t.h = t.h - seam * 0.002; t.mul(1 - 0.3 * seam)
    o.head(m, steel('#b8bcc4', 0.32, [slits]), group='body:hat', name='helm'); o.head(crest, steel('#c8ccd4', 0.25), group='body:hat')
    o.cape(drape_mat('#8a1820', 'velvet', extra=[lining('#5a1018'), braid_trim(GOLD, w=0.03)]), 1.15, spread=1.3, gap=0.05, width=1.0, flare=0.14)
    o.clasp(gap=0.06, y=0.9)


def build(looks):
    global c
    c = lead('charming', MALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.85, 0.0, 0.9))
    c.meta['face'] = dict(rest=dict(smileL=0.25, smileR=0.1, browUpL=0.15))
    c.ready()
    if any(l != 'helmet' for l in looks): c.share('hair', lambda lk: wear_hair(c, lk, mane(c.fp), HAIR, HAIR2, (0.0, -0.13, 'hair', 1.4)))
    run(c, looks, dict(royal=royal, armor=armor, helmet=helmet, disguise=disguise, ball=ball))


if __name__ == '__main__':
    main({l: build for l in 'royal armor helmet disguise ball'.split()})
