"""King Harold."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from costume import *
from gowns import *
import hairdos as hd

SKIN = '#c88c70'
HAIR, HAIR2 = '#a8a6a4', '#d4d2d0'
LINE = hd.hairline(front=75, temple=62, side=14, back=-40, burn=12)

HEAD = dict(W=0.075, crown=0.106, chin=-0.120, sq=2.3, jsq=2.4, cheekw=1.06, jaw=0.97, chinw=0.52, jawy=-0.090, taper=0.85,
            chinz=0.006, chinr=1.1, chinh=1.15, neck=0.056, dchin=1.0,
            ex=0.034, er=0.0165, brow=1.4, browy=0.022, cheek=1.1, cheeky=-0.032, cheekx=0.62, jowl=1.2, bags=1.2, hollow=0.4, bone=1.2,
            ny=-0.048, nz=0.029, nw=0.021, ntip=0.0135, nbridge=0.010, nroot=0.008, nup=-0.004, nbump=0.003, nwing=1.1,
            my=-0.077, mw=0.033, muzzle=1.0, fold=1.3,
            eye=dict(up=20, lo=19, tilt=-3, thick=0.16, crease=0.8),
            mouth=dict(lip_u=0.0045, lip_l=0.0075, full_u=0.002, full_l=0.0035, curve=-0.0015))


def goatee(fp):
    """The little grey tuft on his chin."""
    I = fp.I; y = lerp(I['chin'], I['p']['my'], 0.48)
    rng = np.random.default_rng(3); ms = []
    for i in range(9):
        a = i / 9 * 6.28; rr = 1.0 if i % 2 else 0.5; o = A(math.cos(a) * 0.006 * rr, math.sin(a) * 0.004 * rr, 0)
        q, nn = fp.on(o[0], y + 0.004 + o[1]); L = 0.011 + rng.uniform(-0.002, 0.002)
        mid, mn = fp.on(o[0] * 0.7, y + 0.004 - L * 0.5); tip, tn = fp.on(o[0] * 0.3, y + 0.004 - L)
        P = curve([q - nn * 0.002, mid + mn * 0.0018, tip + tn * 0.0012], 6)
        ms.append(hd.lock(P, 0.004, 0.0018, up=nn, taper=(0.8, 1.0, 0.2), seed=rng.random()))
    m = merge(ms)
    fp.add(m, M('brow', '#a8a6a4', 0.7, lambda t: t.mul(0.8 + 0.3 * fbm(t.P * A(1, 0.3, 1), 500, 2))), follow=1.0, rigid=True)


def chin_patch(fp):
    I = fp.I; y = lerp(I['chin'], I['p']['my'], 0.46); p, _ = fp.on(0.0, y)
    def f(t, Q, L): t.mix('#a09c98', falloff(L, p, A(0.012, 0.013, 0.03)) * 0.8)
    return f


def face(sk, o, k):
    fp = human(HEAD, sk, o, k, SKIN, skin=dict(blush='#c86050', blushA=0.32, noseA=1.3, mottle=0.05, nostril='#8a5044'), brows=dict(w=0.0042, col='#b8b6b4', arch=0.003, hairs=20, hairlen=1.4, th=0.0026, tilt=-0.002),
               ears=1.1, ear_out=20, age=1.1, paints=[chin_patch])
    goatee(fp); return fp


def fringe_(fp):
    W, p = hd.fluff(fp, LINE, vol=0.020, a0=60, top=36)
    return W


def preview(sk, o, k):
    fp = face(sk, o, k); fp.add(fringe_(fp).mesh(), hd.wig_mat(HAIR, HAIR2, skin=SKIN)); return fp


EYES = dict(preview=dict(iris='#5a3a22', iris2='#8a6a40', size=0.6))

BODY = dict(H=1.78, head=0.27, hair=0.03, neck=0.07, leg=0.47, sh=0.205, chest=(0.195, 0.15, 0.125), waist=(0.195, 0.165, 0.125), hip=(0.19, 0.145, 0.135),
            waisty=0.36, belly=0.055, pecs=0.0, trap=1.0, arm=0.55, armr=(0.058, 0.048, 0.034), legr=(0.098, 0.062, 0.042), hipx=0.11, stance=0.125,
            hand=0.195, handw=0.095, handt=0.034, foot=0.21, slope=0.04, butt=1.1)

TEAL, TEAL2, STRIPE, GILT = '#1e4a66', '#24546e', '#3e6c94', '#c09a48'


def crown_(lk):
    fp = c.fp; P, up = head_ring(fp, 0.062, 6, 0.006, 80, over=c.hairmesh)
    m, J = royal_crown(P, up, 0.075, 0.03, 8, 0.22, 'king', 0.0045)
    wear_head(c, lk, m, metal(GOLD, 0.28), name='crown')
    wear_head(c, lk, jewels(J[0::4], 1.2), M('gem', '#a01828'), name='rubies'); wear_head(c, lk, jewels(J[2::4], 1.2), M('gem', '#1c7a50'), name='emeralds')
    wear_head(c, lk, jewels(J[1::2], 1.0), pearl(), name='pearls')


def hair_(lk):
    W = fringe_(c.fp); c.hairmesh = W.mesh(); wear_hair(c, lk, W, HAIR, HAIR2, depth=0.2)


def fleur(coord=None, size=0.075): return motif(GILT, size, 1.0, 0.5, 'fleur', coord, 0.001, 0.45)


def stripe(hw=0.04): return inset(STRIPE, hw, edge=GILT, ew=0.005, metal=0.5)


def tunic(o, sleeves=True, trim_=True):
    """Teal velvet tunic strewn with gold fleurs, a paler stripe down the front."""
    uv = body_uv(c)
    top = o.top(garb(c, TEAL, 'velvet', TEAL2, 0.8, extra=[fleur(uv), stripe(), plain(GILT, 0.01, metal=0.5)]), 0.12, neck=o.high(),
                sleeves=o.sleeve(0.96, 0.008, fold=0.002) if sleeves else None, hang=0.7)
    G, rig = o.hem(drape_mat(TEAL, 'velvet', TEAL2, 0.8, extra=[fleur(None, 0.085), stripe(), plain(GILT, 0.014, 0.0, 'hem', 0.5)]), 0.18, 0.40, 0.06, 12, 0.012, gap=0.016, n=64, rows=9)
    if trim_:
        o.collar(fabric('#d8d2c4', 'cloth', extra=[ermine]), 0.03, 0.006)
        roll_on(o, top, ermine_mat(), *shoulder_loop(o, top, 0.16, 0.10, 0.16), 0.036, 0.018)
        o.belt(leather('#5a2c20', 0.45, extra=[dots(GILT, 0.05, 0.25, 1.0, metal=0.7, h=0.001)]), 0.17, 0.04, 0.03, tilt=0.02, buckle_=GOLD)
    if sleeves and trim_: armband(o, fabric(STRIPE, 'velvet', extra=[plain(GILT, 0.008, metal=0.5)]), 0.27, 0.07, 0.02)
    if sleeves:
        o.cuff(fabric('#d8d2c4'), 0.93, 0.06, 0.012, 0.004)
    return top, G, rig


def hose(o, col='#8a94a8'):
    o.legs(fabric(col, 'knit', extra=[stripes(shade_of(col, 0.8), 0.03, 0.4, 0, 0.6), folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.06)]), gap=0.003, fold=0)


def royal(o):
    c.use(o.lk, 'hair'); c.use(o.lk, 'crown'); o.lk.meta['fur'] = dict(len=0.008, density=30, droop=0.5)
    tunic(o); hose(o); o.boots('#2e4468', 0.0, point=0.6)


def cloak(o):
    """Hooded mustard travelling cloak over the royal tunic."""
    c.use(o.lk, 'hair')
    # only the front of the tunic shows through the opening
    uv = body_uv(c)
    o.top(garb(c, TEAL, 'velvet', TEAL2, 0.5, extra=[fleur(uv), stripe()], dens=0.6), 0.12, neck=o.high(), sleeves=None, hang=0.7, n=32)
    o.hem(drape_mat(TEAL, 'velvet', TEAL2, 0.5, extra=[fleur(None, 0.085), stripe(), plain(GILT, 0.014, 0.0, 'hem', 0.5)], dens=0.6), 0.18, 0.40, 0.05, 0, 0.0, gap=0.016, n=32, rows=6)
    o.collar(fabric('#d8d2c4', 'cloth', extra=[ermine]), 0.03, 0.006)
    o.legs(fabric('#8a94a8', 'knit', dens=0.4), frm=0.3, to=0.6, gap=0.003, seat=False, rows=5, n=12); o.boots('#3a2a1e', 0.9)
    col, col2, lin_ = '#7a5a26', '#6a4c20', '#4a3418'
    rough_ = [weave(0.04, 0.02), stains('#4a3a20', 0.25, 6, 0.3)]
    cowl(o, fabric(col, 'felt', 0.9, extra=[vary(0.08, 8, col2, 0.5), folds(0.004, 45, (0.3, 1, 0.4), 3, 2, 0.08), weave(0.04, 0.02), lining(lin_)]),
         vol=0.055, top=0.015, open_=62, brow=0.06, fwd=0.07, peak=0.06, drop=0.09, spread=0.08, rim=0.011, folds_=0.01)
    mat = drape_mat(col, 'felt', col2, 1.3, rough=0.9, extra=rough_ + [grime(0.1, 0.5, '#3a2c1c', 0.5), edge_wear('#9a7a44', 0.02, 0.5), lining(lin_)])
    coat = fabric(col, 'felt', 0.9, extra=[vary(0.08, 6, col2, 0.5), folds(0.004, 40, (1, 0.2, 0.4), 3, 2, 0.1), sleeves_only(folds(0.004, 50, (1, 0.3, 0.25), 3, 2, 0.1)),
                                           weave(0.04, 0.02), edge_wear('#9a7a44', 0.02, 0.5), torso_only(vstripe(shade_of(col, 0.6), 0.07, 0.004, both_=True))])
    k = o.k
    o.top(coat, 0.1, neck=o.high(0.02), gap=0.024, opening=lambda t: 0.24, hang=1.0, thick=0.008, hem=True, name='coat',
          sleeves=o.sleeve(0.95, lambda t: (0.004 + 0.03 * t ** 2) * k, fold=0.004, rows=12))
    Gc = skirt_grid(c, o.Y(0.36), 0.14, 0.16, 48, 16, 0.045, 11, 0.03, back=0.05)
    Gc = Gc - outward(Gc, float(Gc[0, :, 2].mean())) * (0.03 * sstep(0.25, 0.0, np.linspace(0, 1, 16)))[:, None, None]
    r = gown_rig(o, Gc, 0.9, 0.8, 'skirt', 8, back=0.3); o.lk.meta['colliders'] = leg_colliders(o.b, 1.05)
    overskirt(o, mat, Gc, r, 0.22, 0.55, off=0.0, flare=0.03, pw=1.0, famp=0.02, inner=0.6, name='cloak')
    capelet(o, mat, 0.20, 0.03, 0.07, 0.12)
    o.clasp(metal(BRASS, 0.4), spread=0.05, y=0.97, gap=0.07)


def nightshirt(o):
    """Loose striped nightshirt and a tasselled nightcap."""
    c.use(o.lk, 'hair'); k = o.k
    col, st = '#c8ccd4', '#6a84b0'
    uv = body_uv(c)
    top = o.top(garb(c, col, 'cloth', amt=1.5, extra=[stripes(st, 0.05, 0.3, 0, 0.8, coord=lambda t: uv(t)[0]), vstripe('#e0e0e0', 0, 0.012, y0=o.Y(0.6)), plain('#e0e0e0', 0.015)]),
                0.2, neck=o.high(0.03), gap=0.016, hang=1.0, sleeves=o.sleeve(0.93, lambda t: (0.012 + 0.015 * t) * k, fold=0.004, rows=14))
    o.buttons(top, pearl('#e8e4dc'), 0.65, 0.95, 4, r=0.008)
    G, rig = gown(o, drape_mat(col, 'cloth', amt=1.4, extra=[stripes(st, 0.06, 0.3, 0, 0.8), plain('#e0e0e0', 0.03, 0.0, 'hem')]), 0.26, o.knee - 0.16, 0.10, 13, 0.02, gap=0.024, inner=0.5, rows=12)
    girdle(o, fabric(st, 'silk'), G, rig, 0.02, off=0.004, tail=0.3)
    o.both(legs(c, frm=0.4, to=0.99, gap=0.0, n=12, rows=8), c.skinmat.but(dens=0.4), name='legs')
    o.boots(top=0.0, mat=fabric('#3e5a8a', 'felt', extra=[sole('#2a2a30')]), gap=0.008)
    nightcap(o, col, st)


def nightcap(o, col, st):
    fp = c.fp; P, up = head_ring(fp, 0.06, 10, 0.008, 40, over=c.hairmesh); cen = P.mean(0)
    keys = [cen, cen + A(0, 0.055, -0.01), cen + A(0.02, 0.095, -0.04), cen + A(0.07, 0.10, -0.08), cen + A(0.125, 0.05, -0.10), cen + A(0.145, -0.04, -0.10)]
    Q = curve(keys, 16); t = np.linspace(0, 1, 16); T, B, N = frames_along(Q, (0, 0, 1))
    R0 = P - cen; r0 = np.linalg.norm(R0, axis=1).mean()
    # carry the ring along the path, shrinking to a point
    G = []
    for i in range(16):
        s = (1 - t[i]) ** 1.1 * 0.97 + 0.03; s *= 1 + 0.08 * math.sin(min(t[i] * 3, 1) * math.pi)
        Rm = axis_angle(np.cross(up, T[i]) + 1e-9, math.acos(np.clip(up @ T[i], -1, 1))) if i else np.eye(3)
        G.append(Q[i] + (R0 @ Rm.T) * s)
    G = np.array(G)[::-1]
    m = cloth(G, True, 0.0); m.a['u'] = m.a['uv'][:, 0]
    mat = fabric(col, 'cloth', extra=[stripes(st, 0.04, 0.3, 0, 0.8), folds(0.003, 60, (0.3, 1, 0.3), 3, 1, 0.06)])
    cuffm = sweep(P + up * 0.012, np.tile([0.013, 0.007], (len(P), 1)), 8, up=norm(R0), closed=True)
    w = to_world(fp, m); pts = fp.W(Q[[5, 10, 15]]); dangle(c, w, pts, 'head', 'hat', 'cap', col=0)
    o.add(w, mat, name='nightcap'); o.head(cuffm, fabric('#e0e0e0', 'knit'), name='capband')
    o.add(bind_to(c, to_world(fp, sphere(Q[-1], 0.022, 10, 6)), w), fur_trim('#e0e0e0', p1=0.0), name='pompom')


def engraving(o, col='#6a6458'):
    """Scrollwork chased into the breastplate."""
    k = o.k; y0, y1 = o.Y(0.2), o.Y(0.95)
    def f(t):
        x = np.abs(t.x) / k; y = (t.y - y0) / (y1 - y0); fr = t.z > 0
        m = np.zeros(t.n)
        for cx, cy, r in ((0.12, 0.70, 0.035), (0.13, 0.25, 0.03), (0.035, 0.10, 0.028)):
            q = np.stack([x - cx, (y - cy) * (y1 - y0)], 1); d = np.hypot(q[:, 0], q[:, 1]); a = np.arctan2(q[:, 1], q[:, 0])
            sp = ((d / r * 1.6 - a / 6.283) % 1 - 0.5)
            m = np.maximum(m, sstep(0.16, 0.08, np.abs(sp)) * sstep(r, r * 0.85, d))
        vine = sstep(0.005, 0.002, np.abs(x - (0.15 + 0.012 * np.sin(y * 12)))) * (y > 0.15) * (y < 0.8)
        m = np.maximum(m, vine) * fr
        t.mix(col, m * 0.6); t.h = t.h + m * 0.002; t.rough = t.rough + m * 0.15
    return f


def armor(o):
    """Ceremonial breastplate over mail and a quilted blue coat."""
    c.use(o.lk, 'hair'); c.use(o.lk, 'crown'); k = o.k
    uv = body_uv(c); blue, blue2 = '#2e4460', '#3a5270'
    st = steel('#b4b2ae', 0.32, [engraving(o), trim('#c8c4bc', 0.012, 0, 'edge', rough=0.25)])
    top = o.top(garb(c, blue, 'cloth', blue2, 0.6, extra=[quilt(0.04, 0.8, uv), plain(GILT, 0.01, metal=0.4)]), 0.12, neck=o.high(), sleeves=o.sleeve(0.96, 0.008), hang=0.7)
    G, rig = o.hem(drape_mat(blue, 'cloth', blue2, 0.8, extra=[quilt(0.05, 0.8), plain(GILT, 0.016, 0.0, 'hem', 0.4)]), 0.18, 0.38, 0.06, 12, 0.01, gap=0.016, n=56, rows=9)
    o.collar(fabric(blue2), 0.03, 0.004)
    cuirass(o, st, 0.95, 0.16, 0.03, 0.014, 0.06, trim_=steel('#c4c0b8', 0.28), belly=0.015, rigid=0.6)
    ml = mail_mat('#6c6e72')
    roll_on(o, top, ml, *shoulder_loop(o, top, 0.13, 0.08, 0.16, gap=0.012), 0.05, 0.03, 'mailcollar')
    o.puff(ml, 0.0, 0.36, 0.018, 0.016, n=20)
    o.cape(drape_mat('#24385a', 'velvet', '#2c4468', extra=[lining('#5a1c24'), braid_trim(GILT, w=0.03)]), 1.15, spread=1.2, gap=0.07, width=1.0, flare=0.14)
    o.legs(fabric('#2a3448', 'cloth', extra=[folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.08)]))
    o.boots('#3a2c24', 0.85, cuff=0.05)


def build(looks):
    global c
    c = lead('harold', MALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.85, 0.0, 0.9), belly=((0, 1.0, 0.14), (0.2, 0.18, 0.18), 0.015))
    c.meta['face'] = dict(rest=dict(browInL=0.15, browInR=0.15))
    c.ready()
    c.share('hair', hair_)
    if any(l in ('royal', 'armor') for l in looks): c.share('crown', crown_, 256)
    run(c, looks, dict(royal=royal, cloak=cloak, nightshirt=nightshirt, armor=armor))


if __name__ == '__main__':
    main({l: build for l in 'royal cloak nightshirt armor'.split()})
