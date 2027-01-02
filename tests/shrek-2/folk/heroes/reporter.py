"""The red carpet reporter: an invented, flamboyant society gossip."""
from hero import *

SKIN, HAIR, HAIR2 = '#b87c5c', '#5a2028', '#76302e'
LINE = soft_line(41, 34, 14, -42, peak=3)


def more(S):
    # high, sculpted cheekbones and a firm little chin
    S.stroke([(0.045, -0.024), (0.058, -0.018), (0.068, -0.008)], 0.012, 0.004)
    S.bump(0.0, -0.098, (0.015, 0.012, 0.03), 0.002, sym=False)


HEAD = visage(more, fem=True, W=0.073, crown=0.104, chin=-0.110, zf=0.090, zb=-0.102, neck=0.046, neckz=-0.014, neckk=0.024, cords=0.3,
              ex=0.033, er=0.0182, browy=0.025, my=-0.066, mw=0.028,
              cheekw=1.06, cheeky=0.24, midw=0.95, jaw=0.84, jawy=0.72, chinw=0.42, taper=0.74, sq=2.2, jsq=2.15, chinz=0.004, facez=0.001,
              muzzle=0.009, muzw=1.4, chinpad=0.006, crease=0.0025, cheek=0.007, bone=0.005, hollow=0.0025, brow=0.004, depth=0.6,
              nose=dict(ny=-0.038, out=0.023, nw=0.0175, tip=0.0105, bridge=0.0072, root=0.004, hump=0.001, lift=0.001),
              fold=0.35, eye=dict(up=21, lo=17, tilt=7, up_pk=0.55), lids=dict(lid=0.42, fold=0.07),
              mouth=dict(lip_u=0.0085, lip_l=0.0115, full_u=0.004, full_l=0.005, curve=0.002, bow=0.25), seed=51, uneven=0.8)

FACE = face_of(HEAD, SKIN, HAIR, HAIR2, fem=True, line=LINE, skin=dict(lip='#b01848', blushA=0.35, creaseK=0.6, lid='#7a3a6a', lidA=0.5),
               look=dict(seed=51, pores=0.8, crow=0.5, marks=[(-0.036, -0.058, 0.0015)]),
               brows=dict(w=0.0028, col='#3a1618', col2='#5a2424', pts=[(0.013, 0.023), (0.028, 0.028), (0.045, 0.032), (0.060, 0.024)], taper=(0.9, 1.0, 0.25)),
               lashes=dict(length=0.48, lower=0.12, flare=0.6, curl=0.5), ears=1.0, ear=dict(out=14),
               post=[makeup('#a87a48', 0.65, 1.05, wing=0.8, lower=0.25, rouge='#b85058', rougeA=0.25, contour=0.7, shadow2='#7a3a68', glow='#f0c8a0'), lipstick('#a01c44', 0.92, 0.25, 0.32)])


def hairdo(fp):
    """A sculpted tower of waves swept up and back, crowned with plumes."""
    zc = fp.I['zc']
    def ex(c):
        c.ell((0.03, 0.10, 0.06), (0.07, 0.05, 0.06), rot=(-15, 15, -15), k=0.04); c.ell((-0.04, 0.09, 0.05), (0.055, 0.045, 0.055), k=0.04)
    D_ = grooms.updo(fp, [(0.0, 0.065, 0.07, 0.09, zc), (0.06, 0.09, 0.10, 0.11, zc - 0.01), (0.12, 0.095, 0.095, 0.11, zc - 0.025), (0.18, 0.08, 0.075, 0.09, zc - 0.04), (0.225, 0.05, 0.045, 0.055, zc - 0.05), (0.25, 0.006, 0.006, 0.006, zc - 0.055)],
                     LINE, vol=0.012, twist=70, n=26, w=0.024, wave=0.02, extra=ex, gloss=0.65, depth=0.006)
    # one loose wave framing each temple
    for s in (1, -1):
        W = D_.W; grooms.locks(D_, [grooms.sph(W, s * 55, 34, 0.0), grooms.sph(W, s * 64, 18, 0.012), grooms.sph(W, s * 68, 0, 0.013), grooms.sph(W, s * 66, -18, 0.014)], w=0.006, th=0.002, n=2, spread=0.005, rows=10, wave=0.004, gap=0.008, core_=False, kind=('mid2', 'wisp'), top=('wisp',))
    return D_


def head(fp, o):
    drops(fp, '#20a0b0', 0.007, 0.018)
    D_ = o.hair(hairdo(fp))
    P, up = head_ring(fp, 0.10, 18, 0.010, 40, over=D_.core)
    o.head(sweep(P, np.tile([0.008, 0.003], (40, 1)), 6, up=norm(P - P.mean(0)), closed=True), metal(GOLD, 0.28, [dots('#fff0c0', 0.01, 0.3, 0.6)]), name='band')
    f = P[20] + A(0, 0.004, 0.006); o.head(gem(f, (0, 0.3, 1), 0.022, (1, 0.4, 1.2)), metal(GOLD, 0.3)); o.head(gem(f + A(0, 0.002, 0.006), (0, 0.3, 1), 0.015), M('gem', '#20a0b0'))
    for i, c in enumerate(('#d83a7a', '#e8b040', '#2aa0b0')):
        x = 0.06 + i * 0.012; z = -0.02 - i * 0.03
        o.plume([(x, 0.13, z), (x + 0.04, 0.22, z - 0.01), (x + 0.07, 0.31 - i * 0.03, z - 0.06), (x + 0.08, 0.35 - i * 0.05, z - 0.15)], 0.035, c, up=(1, 0.2, 0.5), seed=i + 1)


BODY_ = D(WOMAN, dict(H=1.62, head=0.245, hair=0.06, neck=0.09, leg=0.52, sh=0.162, chest=(0.135, 0.10, 0.09), waist=(0.108, 0.082, 0.076), hip=(0.172, 0.102, 0.115), bust=0.064, arm=0.51))


def boa(o, src, col):
    """A stole of soft feathers around the shoulders."""
    P, N = shoulder_loop(o, src, 0.12, 0.07, 0.15, 40, 0.012)
    roll_on(o, src, fur_trim(hx(rgb(col) * 0.9), p1=0.0), P, N, 0.026, 0.02, 'stole')
    C = groom.Cards(col, hx(np.clip(rgb(col) * 1.1 + 0.05, 0, 1)), root=hx(rgb(col) * 0.8), seed=4, gloss=0.15); r = C.rng; k = o.k
    for i in range(160):
        j = i % 40; T = norm(P[(j + 1) % 40] - P[j - 1]); B = np.cross(N[j], T); a = r.uniform(-1.8, 1.8); d = norm(N[j] * math.cos(a) + B * math.sin(a))
        p0 = P[j] + N[j] * 0.01 * k + d * 0.012 * k + T * r.uniform(-0.012, 0.012); L = r.uniform(0.035, 0.05) * k; s = np.linspace(0, 1, 4)[:, None]
        Q = p0 + d * L * 0.6 * np.sin(s * 1.6) + T * L * 0.9 * s + A(0, -0.3, 0) * L * s ** 2
        C.add(Q, np.tile(d, (4, 1)), 0.018 * k, ('tuftw', 'fine', 'plume'), (0.8, 1.0), 0.3, twist=r.uniform(-0.6, 0.6))
    m = bind_to(o.c, C.mesh(), src); m.meta.pop('norebind', None)
    o.lk.__dict__.setdefault('gex', {}).setdefault('groom', dict(shine=1.0, tone=0.65)); o.add(m, groom.STRAND, group='groom', name='stole')


def gown_(o):
    mag, mag2, gold = '#7a1648', '#a83870', '#c8a048'
    sh = lambda *ex: shimmer(mag, mag2, 0.35, 0.1, rough=0.5, amt=0.3, extra=list(ex))
    waist = o.vwaist(0.30, 0.04, 2)
    top = o.top(sh(princess(o, dark=0.15), plain(gold, 0.012, metal=0.6)), lambda a: waist(a) - 0.03, o.cut(0.80, 0.84, 0.09, 0.10, 'v', 'scoop'), sleeves=o.sleeve(0.96, 0.005, fold=0.001), hang=0.3)
    G, rig = o.gown(sh(vfolds(0.004, 30, 0.08), gores(8, 0.12), braid_trim(gold, '#8a6020', 0.04, 0.01, 'hem', 0.6)), waist, 0.03, prof=[(0, 0), (0.45, 0.025), (0.7, 0.06), (1, 0.2)], folds=12, famp=0.02, back=0.14)
    girdle(o, fabric(gold, 'brocade', extra=[dots('#8a6020', 0.02, 0.25, 0.6)]), G, rig, 0.03, off=0.006, knot=metal(gold, 0.3))
    boa(o, top, '#ecd0dc')
    o.cuff(fabric(gold, 'brocade', extra=[dots('#8a6020', 0.015, 0.25, 0.6)]), 0.88, 0.08, 0.012, 0.003)
    o.necklace(0.07, gold, '#20a0b0', 0.003, size=0.013)
    ring_(o, metal(gold, 0.3), 2, '#20a0b0')
    o.under('#c89a40', '#8a6a60')


def build():
    h = Hero('reporter', BODY_, FACE, dict(iris='#5a3a1c', iris2='#8a6a3a', size=0.62), yoke=(0.70, 0.02, 0.76), hand=dict(flen=1.05, fr=0.95, tip=0.72), nails=dict(nail='#b01848', nailA=1.0, veins=0.2), faceSize=0.38)
    h.head(head, dict(smileL=0.4, smileR=0.35, browUpL=0.15, browUpR=0.2))
    h.wear('gown', gown_)
    h.done()
