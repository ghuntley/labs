"""Queen Lillian."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from costume import *
from gowns import *
import hairdos as hd

SKIN = '#d4a088'
HAIR, HAIR2 = '#9a7a48', '#c8aa70'
LINE = hd.soft_line(37, 28, 4, -42)

HEAD = dict(W=0.072, crown=0.106, chin=-0.114, sq=2.2, cheekw=1.05, jaw=0.84, chinw=0.42, jawy=-0.082, taper=0.74,
            chinz=0.005, neck=0.045,
            ex=0.034, er=0.0175, brow=0.8, browy=0.024, cheek=1.3, cheeky=-0.028, cheekx=0.64, hollow=0.6, bags=0.4, bone=1.4,
            ny=-0.043, nz=0.025, nw=0.016, ntip=0.010, nbridge=0.0085, nroot=0.007, nbump=0.001,
            my=-0.070, mw=0.029, muzzle=1.1, fold=0.6,
            eye=dict(up=21, lo=18, tilt=4),
            mouth=dict(lip_u=0.007, lip_l=0.0095, full_u=0.0033, full_l=0.0042, curve=0.0015, bow=0.2))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, True, brows=dict(col='#7a5c34', arch=0.006), ears=0, age=0.5, hairline_=(LINE, '#7a5a30'))


def coif(fp):
    """Pompadour swept back into a netted snood."""
    def build(c, W):
        c.ell((0.036, 0.080, 0.040), (0.058, 0.042, 0.062), rot=(-5, 15, -18), k=0.04, sym=True)
        c.ell((0, 0.085, 0.0), (0.075, 0.045, 0.10), k=0.04)
        c.ell((0.068, 0.035, -0.01), (0.036, 0.055, 0.07), k=0.04, sym=True)
        c.ell((0, 0.0, -0.07), (0.08, 0.07, 0.06), k=0.04)
    W, r, _ = hd.swept(fp, build, LINE, vol=0.014, target=(180, -20), plen=0.35, bow=0.5, ramp=10, keep=0.45, n=12, w=0.02, th=0.003, clumps=10, amp=0.003, groove=0.12)
    return W, r


def snood(fp):
    """The gathered mass behind the head and the net over it."""
    c = A(0, -0.060, -0.072); r = A(0.090, 0.074, 0.066)
    a = np.linspace(-np.pi, np.pi, 32, endpoint=False); t = np.linspace(0.0, 1.0, 12)[:, None]
    def at(pol, a, k=1.0):
        d = np.stack([np.sin(pol) * np.sin(a), np.sin(pol) * np.cos(a), -np.cos(pol) + 0 * a], -1)
        q = d * r * k; low = np.clip(-d[..., 1], 0, 1); q[..., 0] *= 0.9 + 0.3 * sstep(0.6, -0.6, d[..., 1]); q[..., 1] *= 1 + 0.1 * low
        return c + q
    G = at(0.03 + t * 2.4, a[None])
    W = hd.Wig(fp, LINE); W.sheet(G[::-1], True, sink=(0, 0), clumps=16, amp=0.0015, t01=(0.4, 0.7), out=c)
    net = []
    s = np.linspace(0.3, 2.0, 10)
    for i in range(10):
        for d in (1, -1):
            P = at(s, i / 10 * 2 * np.pi + d * (s - 0.3) * 1.0, 1.04); net.append(sweep(P, 0.0016, 4, cap=(False, False)))
    net.append(sweep(at(np.full(24, 0.3), np.linspace(0, 6.283, 24, endpoint=False), 1.04), 0.002, 4, closed=True))
    return W.mesh(), merge(net)


def preview(sk, o, k):
    fp = face(sk, o, k); W, r = coif(fp); m = hd.wig_mat(HAIR, HAIR2, skin=SKIN); fp.add(W.mesh(), m)
    s, net = snood(fp); fp.add(s, m); fp.add(net, metal(GOLD)); fp.fs = 0.34; return fp


EYES = dict(preview=dict(iris='#4a6a80', iris2='#88a0a8', size=0.6))

BODY = dict(H=1.74, head=0.258, hair=0.04, neck=0.085, leg=0.51, sh=0.168, chest=(0.14, 0.105, 0.095), waist=(0.115, 0.088, 0.082), hip=(0.172, 0.105, 0.118),
            bust=0.072, bustx=0.07, arm=0.54, armr=(0.042, 0.035, 0.025), hand=0.178)


def hair_(lk):
    W, r = coif(c.fp); s, net = snood(c.fp); c.hairmesh = W.mesh()
    wear_hair(c, lk, W, HAIR, HAIR2, extra=[s])
    wear_head(c, lk, net, metal(GOLD, 0.35), name='snood')


def crown_(lk):
    diadem(c, lk, c.hairmesh, GOLD, '#b01828', z=0.045, w=0.06, h=0.04, points=5, r=0.0032, tilt=20)


def chemise(o, edge, col='#c8b490', col2='#a88c60'):
    """Pale high-necked under-bodice showing above the gown's neckline `edge`, painted into the same garment."""
    uv = body_uv(c); d = lambda t: np.where(np.abs(t['part']) < 0.5, edge(t.P), 1.0); inside = lambda t: sstep(0.002, -0.002, d(t))
    def fill(t):
        m = inside(t); t.mix(col, m); t.mask = t.mask * (1 - m); t.rough = lerp(t.rough, 0.55, m); t.h = t.h * (1 - m) - 0.0015 * m
        t.a = dict(t.a); t.a['neckline'] = np.where(d(t) > -0.002, np.maximum(d(t), 0), 1.0); t.a['u'] = np.arctan2(t.x, t.z) * 0.12
    return chain_(fill, masked(damask(col2, 0.05, 0.4, coord=uv), inside), masked(plain(col2, 0.008), inside))


def wide_neck(o, f=0.82, w=0.125, b=0.88):
    """Broad, shallow neckline."""
    y0, yb, hw = o.Y(f), o.Y(b), w * o.k
    def one(x, y, y0):
        q = np.clip(x / hw, 0, 1.5); return np.maximum((y0 + 0.035 * o.k * q ** 3 - 0.012 * o.k * np.exp(-(x / (0.02 * o.k)) ** 2)) - y, x - hw * 1.1)
    return lambda P: np.where(P[:, 2] > 0, one(np.abs(P[:, 0]), P[:, 1], y0), one(np.abs(P[:, 0]), P[:, 1], yb))


def royal(o):
    """Rose gown with a gold brocade panel and puffed shoulders."""
    c.use(o.lk, 'hair'); c.use(o.lk, 'crown')
    col, col2, gold, gold2 = '#9a4648', '#a85654', '#a8704a', '#c89458'
    uv = body_uv(c); waist = o.vwaist(0.32, 0.05)
    half = lambda y: 0.028 + 0.03 * np.clip((y - o.Y(0.3)) / 0.25, 0, 1)
    o.top(garb(c, col, 'silk', col2, 0.5, rough=0.5, pat=(col2, 0.08, 0.6), extra=[inset(gold, half, edge='#d8b068', ew=0.005, metal=0.5, pat=damask(gold2, 0.05, 0.8, 0.5, coord=uv)),
          sleeves_only(braid_trim('#c8a060', '#8a6030', 0.016)), chemise(o, wide_neck(o)), braid_trim('#c8a060', '#8a6030', 0.016, 0.001, 'neckline')]),
          lambda a: waist(a) - 0.03, o.cut(0.90, None, 0.05, shape='v'), o.high(0.01), sleeves=o.sleeve(0.98, 0.005), gap=0.008, hang=0.3)
    o.puff(fabric(col, 'silk', 0.5, extra=[damask(col2, 0.06, 0.6), plain('#c8a060', 0.008, metal=0.5)]), 0.0, 0.25, 0.024, 0.012, pleats=12, n=24)
    shalf = lambda y: 0.028 + 0.06 * np.clip((o.Y(0.3) - y) / 1.0, 0, 1)
    G, rig = gown(o, drape_mat(col, 'silk', col2, 0.8, rough=0.5, pat=(col2, 0.11, 0.6), extra=[gores(8, 0.12), inset(gold, shalf, edge='#d8b068', ew=0.007, metal=0.5, pat=damask(gold2, 0.07, 0.8, 0.5)),
                  braid_trim('#c8a060', '#8a6030', 0.03, 0.0, 'hem')]), waist, 0.03, 0.17, 12, 0.02, bell=1.15, back=0.08, gap=0.014)
    o.under('#7a3a38', '#a89080')


def ball(o):
    """Gold brocade ball gown opening over a pleated underskirt."""
    c.use(o.lk, 'hair'); c.use(o.lk, 'crown')
    col, col2, sage, cream = '#98722e', '#c8a050', '#6e7c5c', '#c8a880'
    uv = body_uv(c); waist = o.vwaist(0.32, 0.06)
    tm = lambda w=0.016, key='edge': braid_trim(sage, '#c8b070', w, 0.0, key, 0.3, 'diamond')
    o.top(garb(c, col, 'brocade', '#b08a3c', 0.5, mask=0.5, p1=0.2, extra=[damask(col2, 0.07, 0.7, 0.7, coord=uv), princess(o), tm()]), lambda a: waist(a) - 0.03,
          o.cut(0.76, 0.80, 0.11, 0.10, 'square', 'scoop', soft=0.02), sleeves=o.sleeve(0.98, 0.005), hang=0.3)
    o.puff(fabric(col, 'brocade', mask=0.5, extra=[damask(col2, 0.06, 0.7, 0.7), plain(sage, 0.01)]), 0.0, 0.25, 0.026, 0.012, pleats=12, n=24)
    pleat = lambda t: (t.mul(0.9 + 0.1 * np.sin(np.arctan2(t.x, t.z) * 90)), setattr(t, 'h', t.h + 0.003 * np.sin(np.arctan2(t.x, t.z) * 90)))
    G, rig = gown(o, drape_mat(cream, 'silk', '#c0a480', 0.6, rough=0.5, extra=[pleat]), waist, 0.03, 0.17, 24, 0.008, n=96, bell=1.15, back=0.06)
    overskirt(o, drape_mat(col, 'brocade', '#b08a3c', 0.8, mask=0.5, p1=0.2, extra=[damask(col2, 0.1, 0.7, 0.7), tm(0.04), lining('#8a6a30')]), G, rig, 0.05, 0.5, off=0.014, flare=0.04, pw=1.1)
    armband(o, pearl(), 0.62, 0.02, 0.012)
    beads(o, 0.10, 0.0045, n=36, stone='#d8e4f0', setting=GOLD, size=0.01, chain=metal(GOLD, 0.3))
    o.under('#a08040', '#a89080')


def nightgown(o):
    """Cream nightgown with puffed shoulders and gold embroidery."""
    c.use(o.lk, 'hair'); k = o.k
    col, col2, gold = '#d4c4a8', '#c8b494', '#b89450'
    uv = body_uv(c)
    half = lambda y: 0.01 + 0.07 * np.clip((y - o.Y(0.5)) / 0.15, 0, 1)
    bod = o.top(garb(c, col, 'silk', col2, 1.2, rough=0.55, extra=[masked(damask(gold, 0.04, 0.9, 0.4, coord=uv), lambda t: sstep(0.004, -0.004, np.abs(t.x) - half(t.y)) * (t.z > 0) * (t.y > o.Y(0.5))),
                braid_trim(gold, '#8a6a34', 0.014, metal=0.4)]), 0.30, o.cut(0.80, 0.84, 0.12, 0.11, 'scoop', 'scoop'), gap=0.01, hang=0.5,
                sleeves=o.sleeve(0.93, lambda t: (0.008 + 0.012 * np.sin(np.pi * t)) * k, fold=0.003, rows=14))
    o.puff(fabric(col, 'silk', 0.55, extra=[folds(0.003, 80, (0, 1, 1), 2, 1, 0.06)]), 0.0, 0.28, 0.026, 0.016, pleats=10, n=24)
    o.bare_arms(0.85)
    frill(o, bod, fabric('#e0d4bc'), 0.02, cuffs=True, neck=False)
    G, rig = gown(o, drape_mat(col, 'silk', col2, 1.3, rough=0.55, extra=[gathers(48, 0.1), braid_trim(gold, '#8a6a34', 0.03, 0.02, 'hem', 0.4)]), 0.36, 0.05, 0.15, 15, 0.028, gap=0.016, bell=1.2)
    girdle(o, fabric(gold, 'silk'), G, rig, 0.022, t=0.005, off=0.006, th=0.006)
    slippers(o, '#b89450')


def build(looks):
    global c
    c = lead('lillian', FEMALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.66, 0.0, 0.72))
    c.meta['body']['faceSize'] = 0.35
    c.meta['face'] = dict(rest=dict(smileL=0.1, smileR=0.1))
    c.ready()
    c.share('hair', hair_)
    if any(l != 'nightgown' for l in looks): c.share('crown', crown_, 128)
    run(c, looks, dict(royal=royal, nightgown=nightgown, ball=ball))


if __name__ == '__main__':
    main({l: build for l in 'royal nightgown ball'.split()})
