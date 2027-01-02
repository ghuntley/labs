"""Fiona in every costume."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from props import *
from hair import *
import hairdos as hd
import skin as skinlib
import groom

ADAPTED = True
OG = '#9a9a3a'
AUBURN = '#703c24'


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
    e = trumpet_ear(base, d, 0.064, 0.017, 0.011, 0.020, bend=(0, 0.008, 0.02))
    e.a['p1'] = 0.2 + 0.4 * e.a['t']
    fp.ears(e, base, base + d * 0.05, skinlib.ear(OG, '#b08a3c', '#5a4a1c', 0.4, 0.85))
    return fp


def ogre_scalp(fp):
    return hd.scalp_of(fp), hd.soft_line(41, 32, 10, -48)


def auburn(seed): return groom.Groom(AUBURN, '#96563a', root='#482618', tip='#9a6442', seed=seed, center=(0, 0.0, -0.02))


def ogre_hair(fp, avoid=(), braid_len=0.34):
    """A full rounded mass parted in the middle, a loose plait before each ear, gathered low into a braid."""
    S, line = ogre_scalp(fp); W = hd.Sculpt(fp, line, 0.016, 5, S); c = W.c
    c.ell((0, 0.010, -0.040), (0.112, 0.106, 0.112), k=0.04)
    c.ell((0.058, -0.015, -0.025), (0.056, 0.075, 0.088), k=0.04, sym=True)
    c.ell((0.028, 0.082, 0.042), (0.050, 0.030, 0.056), rot=(-8, 20, -10), k=0.04, sym=True)
    c.ell((0, 0.086, 0.015), (0.07, 0.030, 0.08), k=0.04)
    root = A(0, -0.050, -0.128)
    g = auburn(5)
    def course(f):
        a1 = lerp(26, 176, f); a2 = lerp(54, 179, f ** 1.05); a3 = lerp(70, 180, f ** 1.1); a4 = lerp(115, 180, f)
        return [(a1, pchip([(0, 0.095), (0.5, 0.105), (1, 0.055)], f)), (a2, lerp(0.03, 0.01, f)), (a3, lerp(-0.025, -0.030, f)), (a4, lerp(-0.072, -0.055, f))]
    def gather(s):
        def fn(u, t, G):
            ang = lerp(np.pi * 0.95, 0.05, u[0]); tgt = root + np.stack([s * np.sin(ang) * 0.024, np.cos(ang) * 0.022, 0.004 + 0 * ang], 1)
            k = sstep(0.70, 1.0, t) ** 1.4; G = groom.hug(W, G, u, t, 0.22, 0.45, 0.010)
            return lerp(G, tgt[None], k[..., None]) + groom.radial(W, G) * (0.012 * np.sin(np.pi * k))[..., None]
        return fn
    bound = ('bound', 'bound2', 'bound2', 'clump')
    FS = []
    for s in (1, -1):
        F = groom.bend(W, groom.parted(W, s, course, e1=45, groove=0.15, ramp=0.05, tuck=0.6, tuck_w=0.10, lift=0.008, spring=1.0), gather(s), 2); FS.append(F)
        groom.shell(W, F, 0.004, u=(0.01, 1.0), sidelip=(0.01, 0.0), t01=(0, 0.85))
        groom.fill(g, W, F, 0.3, (0.15, 0.95), tiles=bound, t01=(0.1, 0.8))
        g.clumps(F, 12, 4, bulge=0.008, lift=0.002, rows=16, rag=0.02, gather=0.3, overlap=1.8, wave=0.35, wf=1.3, swell=0.002, tiles=bound, loose=0.1, fly=8, end_sink=0.006, t01=(0.0, 0.85), u=(0.0, 1.02))
        # a lock laid across the others over the back
        q = np.linspace(0, 1, 16)
        uu, tt = np.meshgrid(np.linspace(-1, 1, 9), q); X = groom.Flow(F.at(lerp(0.28, 0.60, tt) + uu * 0.07 * (0.6 + 0.4 * np.sin(np.pi * tt)), lerp(0.10, 0.97, tt), 0.004 + 0.008 * np.sin(np.pi * tt) * (1 - uu ** 2))[0], out=W.S.c)
        g.clumps(X, 3, 3, bulge=0.005, lift=0.002, rows=14, rag=0.02, gather=0.4, tiles=bound, loose=0.1, fly=2, end_sink=0.01, sink=0.012, root=0.3, t01=(0.15, 0.85), rank=0.1, wisp=0.6)
        # loose plait before the ear, half sunk into the mass
        q = np.linspace(0, 1, 14)
        P, N = F.at(lerp(0.06, 0.05, q), lerp(0.30, 0.90, q), 0.008 + 0.008 * np.sin(np.pi * q) - 0.012 * (1 - sstep(0, 0.25, q)))
        g.plait(P, 0.014, up=norm(N + A(0, 0, 0.4)), taper=0.85, tuft=0.0, turns=2.4, per=3, flat=0.75, grow=0.6, shrink=0.5, seg=6, t01=(0.25, 0.7), loose=3)
        g.edge(F, 0, 8, (0.0, 0.35), 0.008, W=W)
    groom.backing(W, 0.016, 4)
    g.hairline(W, 50, (-65, 65), flow=lambda a: (np.sign(a) * 9, 5))
    core = g.core(*W.shells)
    path = smooth_path(hang(root + A(0, 0.004, 0.012), (0, -0.6, -1), braid_len, 24, grav=1.0, stiff=0.25, avoid=[fp.h.clay, *avoid], gap=0.03), 4)
    b = auburn(6); b.plait(path, 0.033, taper=0.55, tuft=0.16, per=4, loose=6, grow=0.15, seg=6, res=8)
    ties = [groom.cuff(path, 2, 0.031, 0.036, 0.004), groom.cuff(path, int(len(path) * 0.82), 0.017, 0.014, 0.003, 12)]
    return dict(g=g, core=core, W=W, b=b, path=path, ties=ties)


def seat(over, w, z, bow=0.03, n=31, sink=0.012, lift=0.002):
    """An arc resting across the top of a hair mesh, bridging the parting with its ends tucked in."""
    bv = over.bvh(); xs = np.linspace(-w, w, n); u = xs / w
    O = np.stack([xs, np.full(n, 0.5), z - bow * u ** 2], 1); t, i, _ = bv.cast(O, np.tile([0, -1., 0], (n, 1)), 1)
    P = O - A(0, 1, 0) * t[:, None]
    top = np.percentile(P[:, 1], 90); P[:, 1] = np.maximum(ndsmooth(P[:, 1], 4), top - 0.5 * w * u ** 2) + lift - sink * u ** 4
    return P


def tiara(fp, over):
    """A small open tiara of gold wire: a tall central loop between two scrolls on each side."""
    P = seat(over, 0.042, 0.030, 0.028, lift=0.001, sink=0.010); up = norm((0, 1, 0.3)); r = 0.0021; ms = [sweep(P, r * 1.3, 6, capn=1)]
    at = lambda f: P[int(round((f + 1) / 2 * 30))]
    def loop(f0, f1, h, lean=0.0):
        a, b = at(f0), at(f1); m = (a + b) / 2; d = b - a; tip = m + up * h + d * lean
        Q = curve([a, a + up * h * 0.45 - d * 0.12, lerp(a, tip, 0.8) - d * 0.05, tip, lerp(b, tip, 0.8) + d * 0.05, b + up * h * 0.45 + d * 0.12, b], 16)
        ms.append(sweep(Q, r, 5, capn=1)); return tip
    tip = loop(-0.3, 0.3, 0.034); loop(-0.14, 0.14, 0.018)
    ms.append(sphere(tip + up * 0.002, r * 1.8, 8, 5))
    for s in (1, -1):
        loop(s * 0.3, s * 0.68, 0.023, 0.25); loop(s * 0.68, s * 0.95, 0.014, 0.3)
        ms.append(sphere(at(s * 0.3) + up * 0.006, r * 1.6, 6, 4))
    return merge(ms)


OGRE_BODY = dict(H=1.95, head=0.35, hair=0.05, neck=0.075, leg=0.465, sh=0.255, chest=(0.24, 0.165, 0.155), waist=(0.225, 0.185, 0.145), hip=(0.28, 0.195, 0.195),
                 waisty=0.40, belly=0.04, bust=0.125, bustx=0.11, butt=1.1, trap=1.0, arm=0.60, armr=(0.074, 0.064, 0.048), legr=(0.14, 0.09, 0.06), hipx=0.15, stance=0.16,
                 neckr=0.11, hand=0.23, handw=0.125, handt=0.05, foot=0.24, slope=0.05, headz=0.04, nf=3)


def dress_hair(c, lk, tie='#3e5a58'):
    h = ogre_hair(c.fp, [local_clay(c, 0.01)]); c.wig = h['core']
    groom.wear(c, lk, h['g'], h['core'])
    groom.tail(c, lk, h['b'], h['path'], h['ties'], fabric(tie, 'cloth', extra=[folds(0.001, 200, (0, 1, 0), 2, 1, 0.1)]), name='braid')
    lk.meta.setdefault('colliders', leg_colliders(c.b, 1.05))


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
    c.share('hair', lambda lk: dress_hair(c, lk), 512)
    c.share('tiara', lambda lk: wear_head(c, lk, tiara(c.fp, c.wig), metal(GOLD, 0.25), name='tiara'), 128)
    run(c, looks, TABLE)


if __name__ == '__main__':
    main({k: build_ogre for k in TABLE})
