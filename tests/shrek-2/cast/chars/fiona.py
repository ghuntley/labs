"""Fiona: ogre and human."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from people import *
from hair import *
from wardrobe import *
from costume import *
from gowns import *
import hairdos as hd

OG = '#98a23a'
AUBURN = '#5e2410'


def ogre_face(sk, o, k):
    p = dict(W=0.084, crown=0.100, chin=-0.104, zf=0.092, zb=-0.110, sq=2.1, cheekw=1.05, jaw=0.90, chinw=0.46, jawy=-0.072,
             cheek=1.5, cheeky=-0.034, cheekx=0.58, jowl=0.6, chinr=1.05, chinh=1.05, chinz=0.003, dchin=0.7,
             neck=0.066, neckz=-0.004, necklen=0.07, neckk=0.03, temple=0.0,
             ex=0.037, er=0.0185, brow=0.8, browy=0.024, socket=0.9,
             ny=-0.032, nz=0.021, nw=0.022, ntip=0.013, nbridge=0.010, nroot=0.002, nup=0.003, nbump=-0.002, nwing=1.15,
             my=-0.063, mw=0.032, muzzle=1.4, muzw=1.15, fold=0.35,
             eye=dict(up=21, lo=17, tilt=6, w_in=58, w_out=64, up_pk=0.5),
             mouth=dict(lip_u=0.0095, lip_l=0.012, full_u=0.004, full_l=0.005, curve=0.002, bow=0.18),
             jawd=dict(open=16, neck=((0, -0.118, 0.0), (0, 1, 0.6))))
    skin = dict(col=OG, col2='#8e9c38', col2A=0.4, lip='#a05a48', lipA=0.8, lipR=0.32, blush='#b88a3a', blushA=0.5, shadow='#5a5a20', socketA=0.4,
                lid='#7a6a3a', lidA=0.5, liner='#2a1a10', linerA=1.0, rough=0.48, nostril='#3a3010', browA=0.4, seamA=0.9)
    fp = make_face(p, sk, o, k, skin, brows=dict(w=0.0028, col='#6a2e14', arch=0.004, y=-0.001, taper=(0.9, 1.0, 0.3)),
                   lashes=dict(length=0.45, col='#24140c'))
    S, line = ogre_scalp(fp); fp.extra_paint.append(scalp_paint(S, line, '#5a2a14', 0.9, 5))
    base = fp.I['ear'] + A(-0.004, 0.004, 0.004); d = norm((1, 0.30, 0.15))
    e = trumpet_ear(base, d, 0.058, 0.017, 0.011, 0.019, bend=(0, 0.008, 0.02))
    e.a['p1'] = 0.2 + 0.4 * e.a['t']
    fp.ears(e, base, base + d * 0.05, M('skin', OG, 0.5, lambda t: (t.mix('#a8943c', t['t'] * 0.3), t.mix('#5a4a1c', t['inner'] * 0.85))))
    return fp


def ogre_scalp(fp):
    return Scalp(fp.h.clay, (0, 0.0, -0.012), 0.1), hairline(front=40, temple=30, side=12, back=-48, burn=10)


def ogre_hair(fp, avoid=(), braid_len=0.36, tie=True):
    """Centre-parted, swept back over the ears into a braid."""
    S, line = ogre_scalp(fp)
    A_ = lambda a: np.abs((np.asarray(a) + 180) % 360 - 180)
    vol = lambda a, el: (0.030 + 0.012 * gauss(A_(a) - 50, 35) * gauss(el - 35, 30)) * (0.55 + 0.45 * sstep(80, 55, el)) * (1 - 0.55 * sstep(120, 180, A_(a)) * sstep(0, -40, el))
    g = Groom(S, line, vol, 4)
    g.shell(flow=lambda P: np.stack([P[:, 1] * 0.8 + P[:, 2] * 0.5, np.abs(P[:, 0]) - P[:, 2] * 0.7], 1))
    N = 15
    for s in (1, -1):
        for i in range(N):
            f = i / (N - 1); a0, e0 = part_pt(s, f, 41, -10)
            via = [(s * lerp(38, 172, f ** 0.8) + g.jit(3), lerp(36, 10, f) + 16 * math.sin(f * 3.1)), (s * lerp(95, 174, f ** 0.8) + g.jit(3), lerp(8, -15, f))]
            keys = slerp_keys(a0, e0, s * 176, -36 + g.jit(3), via, 5)
            lay = 0.92 + 0.12 * ((i * 0.618) % 1)
            P = g.path(keys, 14, lay, sink=(0.3, 0.7))
            g.lock(P, 0.024 + g.jit(0.004), 0.0075, taper=(0.55, 1.0, 0.4))
            if i % 2 == 0: g.card(g.path(keys, 10, lay + 0.08, 0.006, sink=(0.7, 0.9)), 0.022)
        # face-framing sweep
        for i in range(5):
            f = i / 4
            keys = slerp_keys(s * (4 + i * 7), 41 - i * 1.5, s * (120 + i * 5), -22 - i * 2, [(s * (40 + i * 4), 32 - i * 2), (s * (72 + i * 3), 14 - i * 3)], 4)
            P = g.path(keys, 13, 1.08 + 0.05 * i, 0.004, sink=(0.2, 0.5))
            g.lock(P, 0.017, 0.006, taper=(0.5, 1, 0.2))
            g.card(g.path(keys, 10, 1.15 + 0.04 * i, 0.008, sink=(0.6, 0.8)), 0.016)
        # wisp before the ear
        for i in range(2):
            P = over(S, [(s * 62, 22, 0.012), (s * 70, 8, 0.016), (s * (72 + i * 4), -8 - i * 6, 0.012)], 8); g.card(P, 0.008)
    for i in range(6):
        o = (i - 2.5) * 16
        g.lock(g.path([(180 + o * 1.5, 70), (180 + o * 1.3, 35), (180 + o, 0), (180 + o * 0.3, -36)], 12, 1.05 + 0.04 * (i % 2), sink=(0.5, 0.7)), 0.024, 0.007, taper=(0.5, 1, 0.4))
    for s in (1, -1): g.lock(g.path(slerp_keys(s * 1, 38, s * 60, 30, [(s * 25, 40)], 3), 8, 0.8, sink=(0.0, 0.6)), 0.016, 0.005)
    H = g.mesh(0.6)
    root = S.at(180, -36, 0.012)
    path = hang(root, (0, -0.5, -1), braid_len, 24, grav=1.0, stiff=0.25, avoid=[fp.h.clay, *avoid], gap=0.03)
    path = smooth_path(path, 4)
    br = braid(path, 0.036, taper=0.55, tuft=0.16); br = groom_merge([br])
    d = norm(path[4] - path[1]); tm = sweep([path[2] - d * 0.004, path[2] + d * 0.008, path[2] + d * 0.022], [0.030, 0.034, 0.030], 14, capn=1)
    e = path[int(len(path) * 0.82)]; d2 = norm(path[-3] - path[-6]); tm2 = sweep([e - d2 * 0.008, e + d2 * 0.008], 0.022, 10, capn=1)
    return H, br, path, merge([tm, tm2]), g.cardmesh()


def tiara(fp, off=0.030, el=60):
    S, _ = ogre_scalp(fp)
    a = np.linspace(-50, 50, 30); P = S.at(a, el - 16 * (np.abs(a) / 50) ** 1.5, off)
    P = P + A(0, 0.004, 0)
    m, J = crown(P, h=lambda j: [0.018, 0.028, 0.040, 0.028, 0.018][j], points=5, r=0.0028, band_h=0.006, style='arch', closed=False, flare=0.25)
    return m


def ogre_preview(sk, o, k):
    fp = ogre_face(sk, o, k); H, br, path, tm, _ = ogre_hair(fp)
    fp.add(H, hair_mat(AUBURN)); fp.add(br, hair_mat(AUBURN)); fp.add(tm, M('cloth', '#c8c0d8')); fp.add(tiara(fp), metal())
    return fp


OGRE_BODY = dict(H=2.0, head=0.35, hair=0.05, neck=0.075, leg=0.465, sh=0.255, chest=(0.24, 0.165, 0.155), waist=(0.225, 0.185, 0.145), hip=(0.28, 0.195, 0.195),
                 waisty=0.40, belly=0.04, bust=0.125, bustx=0.11, butt=1.1, trap=1.0, arm=0.60, armr=(0.074, 0.064, 0.048), legr=(0.14, 0.09, 0.06), hipx=0.15, stance=0.16,
                 neckr=0.11, hand=0.23, handw=0.125, handt=0.05, foot=0.24, slope=0.05, headz=0.04, nf=3)


def dress_hair(c, lk, crown_=True, tie='#b8b0c8'):
    H, br, path, tm, cd = ogre_hair(c.fp, [local_clay(c, 0.01)])
    hm = hair_mat(AUBURN, '#84381a', dens=0.8)
    wear_head(c, lk, H, hm, name='hair'); wear_head(c, lk, cd, card_mat(AUBURN, '#84381a'), name='wisps', group='body:cards')
    W = c.fp.W(path); pts = resample(W, 5)
    m = to_world(c.fp, br); ch = dangle(c, m, pts, 'head', 'braid', 'braid', col=1, rad=0.04); lk.add(m, hm, name='braid')
    t = bind_to(c, to_world(c.fp, tm), m); lk.add(t, fabric(tie, 'silk'), name='tie')
    lk.meta.setdefault('colliders', leg_colliders(c.b, 1.05))
    if crown_: wear_head(c, lk, tiara(c.fp), metal(GOLD, 0.25), name='tiara')


def medieval(c, lk, col, col2, trimc, trim2, cls='velvet', belt_c='#6a4a2a', neck_drop=0.0):
    b = c.b; Y = b.Y; sy = b.sy
    cutb = cutout(None, Y(0.50), 0.165, 0.16, 'v', 'v', soft=sy - Y(0.50) + 0.06); cutf = cutout(Y(0.72) - neck_drop, None, 0.165, 0.15, 'square', soft=0.025)
    cut = lambda P: np.minimum(cutf(P), cutb(P))
    waist = lambda a: Y(0.22) - 0.07 * np.maximum(np.cos(a), 0) ** 3
    tr = trim(trimc, 0.028, 0, 'edge', rough=0.5, metal=0.3, pattern=p_both(p_diamond(0.04), p_lines()), col2=trim2)
    bod = bodice(c, lambda a: waist(a) - 0.03, cut, sleeves=dict(to=0.98, ease=0.006, bell=0.012, rows=14, fold=0.002), gap=0.008, hang=0.6)
    mat = fabric(col, cls, extra=[vary(0.06, 6, col2, 0.4), damask(col2, 0.10, 0.35), folds(0.002, 40, (0.3, 1, 0.2), 3, 1, 0.05), tr])
    dress(c, lk, bod, mat)
    G = skirt_grid(c, waist, 0.03, flare=0.15, n=72, rows=16, folds=11, famp=0.03, gap=0.012, bell=1.1)
    smat = fabric(col, cls, extra=[vary(0.06, 5, col2, 0.4), damask(col2, 0.12, 0.35), vfolds(0.004, 30, 0.08), trim(trimc, 0.06, 0.02, 'hem', rough=0.5, metal=0.3, pattern=p_both(p_scroll(0.09), p_lines()), col2=trim2)])
    o = Outfit(c, lk); rig = gown_rig(o, G); skirt(c, lk, G, smat, rig=rig, inner=0.25)
    # girdle with a hanging end
    gm = metal('#b08a48', 0.35) if belt_c is None else leather(belt_c, 0.45)
    bl = belt(c, lambda a: waist(a) + 0.005, 0.022, 0.022, 0.008); lk.add(bl, gm, name='girdle')
    p0 = c.T.at(np.array([0.0]), np.array([Y(0.22) - 0.065]), 0.035)[0]
    lk.add(gem(p0, (0, 0, 1), 0.03, (1, 0.5, 1.2)), metal(GOLD), 'hips')
    lk.add(gem(p0 + A(0, 0, 0.012), (0, 0, 1), 0.016, (1, 0.6, 1.2)), M('gem', '#a01828'), 'hips')
    col_i = G.shape[1] // 2; P = G[1:9, col_i] + A(0, 0, 0.015)
    tail = sweep(P, np.stack([np.full(len(P), 0.012), np.full(len(P), 0.004)], 1), 6, up=(0, 0, 1), capn=1); rig(tail); lk.add(tail, gm)
    end = sphere(P[-1] - A(0, 0.02, 0), (0.018, 0.03, 0.012), 8, 6); rig(end); lk.add(end, metal(GOLD))
    # arm bands
    armband(o, M('metal', '#b08a48', 0.4), 0.24, 0.04)
    return bod, G, rig


def under(c, lk, col='#3a2a20', hose='#4a4038'):
    lk.add(shoes(c, 0.09, tris=400), leather(col, 0.5), sym=True, name='shoe')
    lk.add(legs(c, frm=0.15, to=0.97, gap=0.0, n=10, rows=9), fabric(hose, dens=0.3), sym=True, name='hose'); lk.meta['tuck'] = 1


def build_ogre(looks):
    c = Char('fiona', OGRE_BODY, ogre_face, (-0.104, 0.100), skin=OG, nail='#c8c090', hand_kw=dict(fr=1.0, tip=0.85, spread=1.5),
             eyes=dict(iris='#3e6a98', iris2='#7a98a8', size=0.58, pupil=0.32, sclera='#dcd4c8'), sss='#e0a040', ears=dict(down=[0, 0, -0.3], back=[0, 0.4, -0.1]))
    b = c.b
    S, line = ogre_scalp(c.fp)
    c.finish(yoke=(b.Y(0.60), b.sy - 0.06, b.Y(0.42)))
    c.share('hair', lambda lk: dress_hair(c, lk, False), 512)
    c.share('tiara', lambda lk: wear_head(c, lk, tiara(c.fp), metal(GOLD, 0.25), name='tiara'), 128)
    for lw in looks:
        lk = c.look(lw)
        if lw == 'ogre':
            medieval(c, lk, '#2c4a2a', '#3a5a30', '#8a8a78', '#4a5a48', belt_c='#5a4630')
            ch, p, n = necklace(c, 0.17, r=0.005, y=b.sy + 0.075); lk.add(ch, M('leather', '#5a3020', 0.5, dots('#c09040', 0.02, 0.4)))
            lk.add(gem(p - A(0, 0.015, 0), n, 0.022, (1, 0.5, 1.2)), M('gem', '#902020'), 'upperchest')
            under(c, lk); c.use(lk, 'hair'); c.use(lk, 'tiara')
        else:
            o = Outfit(c, lk); c.use(lk, 'hair')
            if lw != 'nightgown': c.use(lk, 'tiara')
            dict(white=white, gown=golden, nightgown=nightgown)[lw](o)
        c.emit(lk)


def ogre_cut(o, drop=0.0):
    Y, sy = o.Y, o.sy
    cutb = cutout(None, Y(0.50), 0.165, 0.16, 'v', 'v', soft=sy - Y(0.50) + 0.06); cutf = cutout(Y(0.72) - drop, None, 0.165, 0.15, 'square', soft=0.025)
    return lambda P: np.minimum(cutf(P), cutb(P))


def ogre_top(o, mat, cut, waist, sleeves=None, **kw):
    bod = bodice(o.c, lambda a: waist(a) - 0.03, cut, sleeves=sleeves or dict(to=0.98, ease=0.006, bell=0.012, rows=14, fold=0.002), gap=0.008, hang=0.6, **kw)
    dress(o.c, o.lk, bod, mat); return bod


def white(o):
    """The pale travelling dress with olive-gold trim."""
    col, col2, tr, tr2 = '#d6ccbc', '#c8bcae', '#7c7a3c', '#a89850'
    waist = o.vwaist(0.24, 0.065)
    band_ = chain_(trim(tr, 0.03, 0, 'edge', rough=0.5, metal=0.25, pattern=p_both(p_diamond(0.045), p_lines()), col2=tr2, soft=0.003), plain('#5a5a2c', 0.005, 0.032))
    bod = ogre_top(o, fabric(col, 'cloth', 0.7, 0.04, extra=[vary(0.04, 6, col2, 0.4), damask('#c4b8a4', 0.11, 0.3), folds(0.002, 40, (0.3, 1, 0.2), 3, 1, 0.04), band_]), ogre_cut(o), waist)
    G, rig = gown(o, drape_mat(col, 'cloth', col2, 0.6, rough=0.7, v=0.04, extra=[damask('#c4b8a4', 0.13, 0.3), grime(0.0, 0.25, '#a89880', 0.25),
                  trim(tr, 0.07, 0.03, 'hem', rough=0.5, metal=0.25, pattern=p_both(p_scroll(0.1), p_lines()), col2=tr2), plain('#5a5a2c', 0.006, 0.105, 'hem')]),
                  waist, 0.03, 0.15, 11, 0.027, bell=1.1, gap=0.012)
    gm = fabric(tr, 'silk', 0.5, extra=[dots(tr2, 0.03, 0.3, 0.8, metal=0.4)])
    girdle(o, gm, G, rig, 0.024, tail=0.45, end=metal(GOLD), knot=metal(BRASS))
    armband(o, gm, 0.24, 0.04, 0.016)
    under(o.c, o.lk, '#6a5040', '#8a7c6c')


def golden(o):
    """The conjured golden gown, glittering all over."""
    col, col2 = '#c08a14', '#f4c040'
    waist = o.vwaist(0.26, 0.06)
    sh = lambda *ex: shimmer(col, col2, 1.0, 0.35, extra=[*ex])
    bod = ogre_top(o, sh(folds(0.002, 40, (0.3, 1, 0.2), 3, 1, 0.05), plain('#e8b840', 0.02, metal=0.7)), ogre_cut(o), waist,
                   dict(to=0.9, ease=0.008, bell=0.03, rows=14, fold=0.003))
    o.bare_arms(0.8)
    G, rig = gown(o, sh(vfolds(0.005, 30, 0.1), plain('#e8b840', 0.04, 0.0, 'hem', 0.7)), waist, 0.03, 0.24, 13, 0.03, bell=1.3, back=0.10, gap=0.012)
    girdle(o, metal(GOLD, 0.3), G, rig, 0.022, knot=M('gem', '#e8e0c0'))
    beads(o, 0.16, 0.011, y=o.sy + 0.075, n=34)
    under(o.c, o.lk, '#c8a040', '#a88a50')


def nightgown(o):
    """A loose linen nightgown."""
    col, col2, tr = '#b4b0c4', '#a8a4bc', '#d8d4e0'
    k = o.k
    cut = cutout(o.Y(0.80), o.Y(0.62), 0.17, 0.17, 'scoop', 'scoop')
    waist = lambda a: o.Y(0.42) + 0 * a
    bod = bodice(o.c, o.Y(0.36), cut, sleeves=dict(to=0.82, ease=0.02, bell=0.025, rows=14, fold=0.005), gap=0.012, hang=0.9)
    dress(o.c, o.lk, bod, garb(o.c, col, 'cloth', col2, 1.4, extra=[motif('#c8c4d8', 0.08, 0.5, kind='flower', coord=body_uv(o.c)), plain(tr, 0.025), plain('#8a84a8', 0.006, 0.028)]))
    o.bare_arms(0.7)
    frill(o, bod, fabric(tr), 0.02, cuffs=True)
    G, rig = gown(o, drape_mat(col, 'cloth', col2, 1.3, extra=[gathers(44, 0.1), motif('#c8c4d8', 0.1, 0.5, kind='flower'), plain(tr, 0.04, 0.0, 'hem'), plain('#8a84a8', 0.008, 0.05, 'hem')]),
                  waist, 0.10, 0.14, 14, 0.03, gap=0.02, bell=1.2)
    girdle(o, fabric('#8a84a8', 'silk'), G, rig, 0.018, t=0.02, off=0.004, th=0.005)
    p = sample(G, 0.0, 0.02) + A(0, 0, 0.02); o.on(bow(p, (0, 0, 1), 0.05, 1.2), rig, fabric('#8a84a8', 'silk'))
    slippers(o, '#8a84a8')


# ====================================================================== human
SKIN = '#d8a086'
HAIR, HAIR2 = '#6a2a12', '#9a4822'
LINE = hd.soft_line(38, 28, 0, -45)
HEAD = dict(W=0.074, crown=0.104, chin=-0.106, sq=2.15, jsq=2.1, cheekw=1.05, jaw=0.86, chinw=0.42, jawy=-0.078, taper=0.78,
            chinz=0.005, chinr=1.05, neck=0.045,
            ex=0.034, er=0.0185, brow=0.7, browy=0.024, cheek=1.6, cheeky=-0.030, cheekx=0.60, hollow=0.2,
            ny=-0.040, nz=0.021, nw=0.017, ntip=0.0108, nbridge=0.008, nroot=0.004, nup=0.0025, nbump=-0.001,
            my=-0.066, mw=0.028, muzzle=1.2, fold=0.15,
            eye=dict(up=22, lo=18, tilt=5),
            mouth=dict(lip_u=0.0078, lip_l=0.0105, full_u=0.0036, full_l=0.0046, curve=0.0012, bow=0.2))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, True, skin=dict(lip='#b4605a', lipA=0.7), brows=dict(col='#6a2e14', w=0.0026), ears=0,
                 paints=[lambda fp: freckles(fp, '#a05a38', 0.45)], hairline_=(LINE, '#5a2a14'))


def curtains(fp, s=1.0, line=LINE, drop=-0.095, gather=-0.062, open_=58):
    """Fiona's full, centre-parted hair framing her face before it gathers into a braid."""
    w0 = fp.I['W']
    def build(c, W):
        c.loft([(-0.13, w0 - 0.01, 0.08, 0.09, -0.03), (-0.09, w0 + 0.026 * s, 0.10, 0.10, -0.02), (-0.05, w0 + 0.046 * s, 0.11, 0.112, -0.015),
                (-0.005, w0 + 0.044 * s, 0.11, 0.116, -0.015), (0.045, w0 + 0.030 * s, 0.095, 0.108, -0.015), (0.09, 0.06, 0.07, 0.07, -0.02)], k=0.035)
        c.ell((0.036, 0.084, 0.050), (0.054, 0.042, 0.064), rot=(-8, 20, -20), k=0.04, sym=True)
        c.ell((0, 0.088, 0.02), (0.06, 0.036, 0.08), k=0.04)
    W, root, ps = hd.framed(fp, build, line, vol=0.016, open_=open_, drop=drop, gather=gather, pull=1.0)
    return W, root


def preview(sk, o, k):
    fp = face(sk, o, k); W, r = curtains(fp); fp.add(W.mesh(), hd.wig_mat(HAIR, HAIR2, skin=SKIN)); fp.fs = 0.33; return fp


EYES = dict(preview=dict(iris='#3e6a98', iris2='#7a98a8', size=0.6))


BODY = dict(H=1.68, head=0.262, hair=0.035, neck=0.078, sh=0.16, chest=(0.132, 0.098, 0.088), waist=(0.102, 0.078, 0.074), hip=(0.162, 0.098, 0.11), bust=0.066)


def human_hair(lk):
    W, r = curtains(c.fp)
    c.hairmesh = W.mesh()
    wear_hair(c, lk, W, HAIR, HAIR2, (0.0, -0.10, 'hair', 2.2))
    plait(c, lk, r + A(0, 0, -0.005), 0.40, 0.031, HAIR, HAIR2, ties=((3, 1.05, 0.034), (20, 0.62, 0.022)), tiemat=metal('#b8bcc4', 0.35), gap=0.018)


def human_look(o):
    """Deep green velvet with a lighter skirt panel and a low girdle."""
    c.use(o.lk, 'hair')
    col, col2, pale, tr, tr2 = '#1c4436', '#28584a', '#5c7068', '#8c8c7c', '#4c5a50'
    waist = o.vwaist(0.24, 0.07)
    tm = braid_trim(tr, tr2, 0.02, metal=0.3, pat='diamond')
    bod = o.top(garb(o.c, col, 'velvet', col2, 0.6, pat=(col2, 0.08, 0.5), extra=[princess(o), tm]), lambda a: waist(a) - 0.03, o.cut(0.75, 0.80, 0.10, 0.10, 'square', 'scoop', soft=0.035),
                sleeves=o.sleeve(0.98, 0.005, bell=0.008), hang=0.3)
    half = lambda y: 0.03 + 0.11 * np.clip((o.Y(0.2) - y) / 0.9, 0, 1)
    G, rig = gown(o, drape_mat(col, 'velvet', col2, 0.8, pat=(col2, 0.11, 0.5), extra=[inset(pale, half, edge=tr, ew=0.008, metal=0.3, pat=damask('#6c8078', 0.1, 0.5)),
                  braid_trim(tr, tr2, 0.04, 0.015, 'hem', 0.3)]), waist, 0.03, 0.15, 12, 0.02, bell=1.15, back=0.05)
    gm = leather('#5a3a28', 0.45, extra=[dots('#a08050', 0.03, 0.3, 0.8, metal=0.5)])
    girdle(o, gm, G, rig, 0.022, tail=0.4, end=metal(BRASS), knot=metal(BRASS))
    armband(o, gm, 0.26, 0.035, 0.013)
    o.necklace(0.12, '#8a6a40', '#802028', 0.0035, size=0.011)
    o.under('#4a3428', '#4a5048')


def ball(o):
    """Silver-white beaded ball gown with a tiara."""
    c.use(o.lk, 'hair'); o.lk.H = 1.70
    col, col2 = '#c8c6c4', '#e4e2e0'
    waist = o.vwaist(0.32, 0.03, 2)
    sh = lambda *ex: shimmer(col, col2, 0.7, 0.2, rough=0.45, amt=0.5, extra=[*ex])
    o.top(sh(princess(o, dark=0.1), plain('#dcdcdc', 0.012, metal=0.5)), lambda a: waist(a) - 0.03, o.cut(0.76, 0.74, 0.105, 0.10, 'square', 'scoop', soft=0.03),
          sleeves=o.sleeve(0.98, 0.004), hang=0.3)
    G, rig = gown(o, sh(vfolds(0.004, 30, 0.06), plain('#dcdcdc', 0.02, 0.0, 'hem', 0.5)), waist, 0.025, prof=[(0, 0), (0.2, 0.01), (0.5, 0.06), (1, 0.2)], folds=13, famp=0.022, back=0.10)
    beads(o, 0.11, 0.0045, metal(SILVER, 0.2), n=40, stone='#d8e4f0', size=0.011, chain=metal(SILVER, 0.3))
    diadem(c, o.lk, c.hairmesh, SILVER, '#d8e4f0', z=0.05, w=0.058, h=0.036, points=5, r=0.0026, tilt=22)
    o.under('#b8b8bc', '#a8a4a0')


def build_human(looks):
    global c
    c = lead('fiona', FEMALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.62, 0.0, 0.66), pack='fiona_h')
    c.meta['body']['faceSize'] = 0.34
    c.ready()
    c.share('hair', human_hair)
    run(c, looks, dict(human=human_look, ball=ball))


if __name__ == '__main__':
    main({'ogre': build_ogre, 'white': build_ogre, 'gown': build_ogre, 'nightgown': build_ogre, 'human': build_human, 'ball': build_human})
