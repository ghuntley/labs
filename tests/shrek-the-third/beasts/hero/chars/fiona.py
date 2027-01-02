"""Fiona in every costume."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from props import *
from hair import *
import hairdos as hd
import skin as skinlib

ADAPTED = True
OG = '#9a9a3a'
AUBURN = '#5e2410'


def ogre_face(sk, o, k):
    p = dict(W=0.084, crown=0.100, chin=-0.104, zf=0.092, zb=-0.110, sq=2.1, cheekw=1.05, jaw=0.90, chinw=0.46, jawy=-0.072,
             cheek=1.5, cheeky=-0.034, cheekx=0.58, jowl=0.6, chinr=1.05, chinh=1.05, chinz=0.003, dchin=0.7,
             neck=0.066, neckz=-0.004, necklen=0.07, neckk=0.03, temple=0.0,
             ex=0.037, er=0.0185, brow=0.8, browy=0.024, socket=0.9,
             ny=-0.032, nz=0.021, nw=0.022, ntip=0.013, nbridge=0.010, nroot=0.002, nup=0.003, nbump=-0.002, nwing=1.15,
             my=-0.063, mw=0.032, muzzle=1.4, muzw=1.15, fold=0.35,
             eye=dict(up=22, lo=18, tilt=5, w_in=58, w_out=64, up_pk=0.5, thick=0.13), seed=6, asym=0.8,
             mouth=dict(lip_u=0.0095, lip_l=0.012, full_u=0.004, full_l=0.005, curve=0.002, bow=0.18),
             jawd=dict(open=16, neck=((0, -0.118, 0.0), (0, 1, 0.6))))
    skin = dict(col=OG, col2='#92a03a', col2A=0.4, lip='#9a5c48', lipA=0.7, lipR=0.34, blush='#b8863e', blushA=0.4, shadow='#5e5222', socketA=0.25,
                lid='#7e6a3c', lidA=0.45, liner='#2a1a10', linerA=0.9, linerLo=0.25, rough=0.48, nostril='#3a3010', browA=0.35, seamA=0.8, mottle=0.04, aoF=0.35,
                kind='ogre', look=dict(age=0.1, pores=0.8, spots=0.0, var=0.9, crease=0.6, freckle=0.2, freckleC=(0.82, 0.76, 0.66)), cavity='#2a0c0a', teeth='#e2d8c0')
    fp = make_face(p, sk, o, k, skin, brows=dict(w=0.0030, col='#70361a', arch=0.004, y=-0.001, taper=(0.9, 1.0, 0.35), style='brow_fine', asym=0.3),
                   lashes=dict(length=0.5, col='#24140c', lower=0.16, flare=0.5))
    S, line = ogre_scalp(fp); fp.extra_paint.append(scalp_paint(S, line, '#5a2a14', 0.9, 5))
    base = fp.I['ear'] + A(-0.004, 0.004, 0.004); d = norm((1, 0.30, 0.15))
    e = trumpet_ear(base, d, 0.058, 0.017, 0.011, 0.019, bend=(0, 0.008, 0.02))
    e.a['p1'] = 0.2 + 0.4 * e.a['t']
    fp.ears(e, base, base + d * 0.05, skinlib.ear(OG, '#b08a3c', '#5a4a1c', 0.4, 0.85))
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


OGRE_BODY = dict(H=1.95, head=0.35, hair=0.05, neck=0.075, leg=0.465, sh=0.255, chest=(0.24, 0.165, 0.155), waist=(0.225, 0.185, 0.145), hip=(0.28, 0.195, 0.195),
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


def ogre_cut(o, drop=0.0):
    Y, sy = o.Y, o.sy
    cutb = cutout(None, Y(0.50), 0.165, 0.16, 'v', 'v', soft=sy - Y(0.50) + 0.06); cutf = cutout(Y(0.72) - drop, None, 0.165, 0.15, 'square', soft=0.025)
    return lambda P: np.minimum(cutf(P), cutb(P))


def ogre_top(o, mat, cut, waist, sleeves=None, **kw):
    bod = bodice(o.c, lambda a: waist(a) - 0.03, cut, sleeves=sleeves or dict(to=0.98, ease=0.006, bell=0.012, rows=14, fold=0.002), gap=0.008, hang=0.6, **kw)
    dress(o.c, o.lk, bod, mat); return bod



def green(o):
    """Deep green velvet with a sage damask panel."""
    c, lk = o.c, o.lk
    col, col2, sage, tr, tr2 = '#24482a', '#32583a', '#6e7a58', '#8a7c60', '#4a4a38'
    waist = o.vwaist(0.24, 0.06)
    tm = braid_trim(tr, tr2, 0.026, metal=0.3, pat='diamond')
    y0, y1 = o.Y(0.2), o.Y(0.75)
    half = lambda y: 0.07 + 0.06 * np.clip((y - y0) / (y1 - y0), 0, 1)
    o.top(garb(c, col, 'velvet', col2, 0.6, extra=[inset(sage, half, edge=tr, ew=0.012, metal=0.3, pat=damask('#8e946e', 0.09, 0.6, coord=body_uv(c))), tm]),
          lambda a: waist(a) - 0.03, ogre_cut(o), sleeves=o.sleeve(0.97, lambda t: 0.006 + 0.02 * np.sin(np.pi * np.clip(t / 0.4, 0, 1)), bell=0.008), hang=0.5)
    sh = lambda y: 0.08 + 0.12 * np.clip((y0 - y) / 1.0, 0, 1)
    G, rig = gown(o, drape_mat(col, 'velvet', col2, 0.8, extra=[inset(sage, sh, edge=tr, ew=0.014, metal=0.3, pat=damask('#8e946e', 0.12, 0.6)), braid_trim(tr, tr2, 0.04, 0.01, 'hem', 0.3)]),
                  waist, 0.03, 0.15, 11, 0.025, bell=1.1, gap=0.012)
    gm = fabric(tr, 'brocade', 0.5, mask=0.3)
    girdle(o, gm, G, rig, 0.03, knot=metal(BRASS))
    armband(o, gm, 0.40, 0.04)
    beads(o, 0.15, 0.007, metal(SILVER, 0.3), n=40, y=o.sy + 0.07, stone='#1a9a6a', size=0.018, chain=metal(SILVER, 0.3))
    under(c, lk)
    c.use(lk, 'hair'); c.use(lk, 'tiara')


TABLE = dict(dress=green)


def build_ogre(looks):
    c = Char('fiona', OGRE_BODY, ogre_face, (-0.104, 0.100), skin=OG, nail='#c8c090', hand_kw=dict(fr=1.0, tip=0.85, spread=1.5),
             eyes=dict(iris='#36649c', iris2='#7898a8', size=0.6, pupil=0.32, sclera='#d8d0c4'), sss='#e0a040', ears=dict(down=[0, 0, -0.3], back=[0, 0.4, -0.1]), draft=True)
    b = c.b
    c.finish(yoke=(b.Y(0.60), b.sy - 0.06, b.Y(0.42)))
    c.share('hair', lambda lk: dress_hair(c, lk, False), 512)
    c.share('tiara', lambda lk: wear_head(c, lk, tiara(c.fp), metal(GOLD, 0.25), name='tiara'), 128)
    run(c, looks, TABLE)


if __name__ == '__main__':
    main({k: build_ogre for k in TABLE})
