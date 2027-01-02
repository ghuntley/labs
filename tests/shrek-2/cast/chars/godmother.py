"""The Fairy Godmother."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from costume import *
from gowns import *
import hairdos as hd

SKIN = '#d8a48e'
HAIR, HAIR2 = '#9c98b0', '#c8c4d8'
LINE = hd.soft_line(40, 30, 14, -40, peak=5)

HEAD = dict(W=0.075, crown=0.104, chin=-0.106, sq=2.15, jsq=2.1, cheekw=1.08, jaw=0.96, chinw=0.40, jawy=-0.076, taper=0.82,
            chinz=0.004, chinr=1.05, neck=0.048, dchin=0.8,
            ex=0.034, er=0.0175, brow=0.7, browy=0.025, cheek=2.3, cheeky=-0.032, cheekx=0.60, jowl=0.9, bags=0.4,
            ny=-0.040, nz=0.022, nw=0.017, ntip=0.0105, nbridge=0.008, nroot=0.005, nup=0.002,
            my=-0.066, mw=0.029, muzzle=1.1, fold=0.6,
            eye=dict(up=21, lo=18, tilt=6),
            mouth=dict(lip_u=0.0072, lip_l=0.0098, full_u=0.0035, full_l=0.0043, curve=0.0025, bow=0.22))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, True, skin=dict(lip='#b4505c', lipA=0.85, blush='#dc7488', blushA=0.45, liner='#2a2038', lid='#8480c0', lidA=0.65),
                 brows=dict(col='#7a7088', arch=0.006, y=0.002), lash=0.48, ears=0.95, age=0.4, hairline_=(LINE, '#8a8698'))


def updo(fp):
    """Tall swept-up bouffant finished with a curled knot."""
    secs = [(0.00, 0.070, 0.07, 0.09, -0.02), (0.06, 0.088, 0.085, 0.108, -0.014), (0.105, 0.088, 0.092, 0.104, -0.012),
            (0.150, 0.072, 0.076, 0.084, -0.018), (0.180, 0.046, 0.048, 0.052, -0.024), (0.196, 0.008, 0.008, 0.008, -0.026)]
    W, p = hd.bouffant(fp, secs, LINE, vol=0.008, twist=35, n=18, w=0.02, th=0.0022, clumps=24, amp=0.0022, pole=(0, 0.125, -0.02))
    # the knot curls forward over the top
    hd.knot((0.0, 0.188, -0.030), (0.1, 1, -0.2), 0.038, 0.95, 1.4, W=W, amp=0.002)
    a = np.linspace(-0.3, 1.25 * np.pi, 7); rr = 0.030 * (1 - a / 8)
    keys = np.stack([0.006 + 0.012 * a / 4, 0.196 + np.sin(a) * rr, -0.026 - np.cos(a) * rr], 1)
    hd.swath(W, keys, 0.026, 0.014, 5, 16, up=norm(curve(keys, 16) - A(0, 0.192, -0.026)), prof=((0, 0.8), (0.3, 1.0), (0.7, 0.85), (1, 0.4)), clear_=0, t01=(0.5, 0.9))
    return W


def star(c, n, r=0.008, th=0.003):
    a = np.linspace(0, 2 * np.pi, 11)[:-1] + np.pi / 2; rr = np.where(np.arange(10) % 2 == 0, r, r * 0.45)
    rim = np.stack([np.cos(a) * rr, np.sin(a) * rr, 0 * a], 1)
    V = np.vstack([rim, [[0, 0, th], [0, 0, -th]]]); i = np.arange(10); j = (i + 1) % 10
    F = np.vstack([np.stack([i, j, 0 * i + 10], 1), np.stack([j, i, 0 * i + 11], 1)])
    return Mesh(V, F).normals().xform(t=c, rot=frame(n))


def studs(fp):
    e = fp.I['ear'] + A(0.010, -0.030, -0.004)
    return both(star(e, (0.8, 0, 0.6), 0.009))


def specs(fp):
    return spectacles(fp, w=0.023, h=0.0125, wing=0.011, r=0.0013, fwd=0.010, y=-0.006, half=True)


def preview(sk, o, k):
    fp = face(sk, o, k); fp.add(updo(fp).mesh(), hd.wig_mat(HAIR, HAIR2, skin=SKIN)); fp.add(specs(fp)[0], M('gloss', '#4a6ab0')); fp.add(studs(fp), M('gem', '#8040d0'))
    fp.fs = 0.40; return fp


EYES = dict(preview=dict(iris='#4a7a78', iris2='#8aa8a0', size=0.6))

BODY = dict(H=1.6, head=0.24, hair=0.10, neck=0.065, leg=0.47, sh=0.175, chest=(0.165, 0.13, 0.115), waist=(0.14, 0.118, 0.105), hip=(0.198, 0.135, 0.14),
            waisty=0.45, belly=0.02, bust=0.088, bustx=0.082, butt=1.0, trap=0.8, arm=0.47, armr=(0.052, 0.043, 0.028), legr=(0.10, 0.06, 0.038), hipx=0.105, stance=0.105,
            hand=0.165, handw=0.078, handt=0.028, foot=0.16, slope=0.035)


def finery(lk):
    """Hair, glasses and earrings shared by every look."""
    W = updo(c.fp); c.hairmesh = W.mesh(); wear_hair(c, lk, W, HAIR, HAIR2, depth=0.2)
    fr, lens = specs(c.fp)
    wear_head(c, lk, fr, M('gloss', '#4a6ab0', 0.25), name='glasses')
    clear_part(lk, to_world(c.fp, lens), 'glass', 'head', color='#c8d8f0', opacity=0.10)
    wear_head(c, lk, studs(c.fp), M('gem', '#8040d0'), name='earrings')


def wings(o, **kw): fairy_wings(c, o.lk, **{**dict(L=0.58, W=0.20, color='#a8d0f8', color2='#d8c0f8', opacity=0.30, glow=0.35, y=0.80, x=0.06), **kw})


def neckline(o, f=0.70, w=0.10, pw=0.9):
    """Deep rounded V."""
    y0 = o.Y(f); top = o.neck_r()[3]; hw = w * o.k; yb = o.Y(0.86)
    def fn(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        s = np.clip((y - y0) / (top - y0), 0, 1.2)
        front = np.maximum(x - hw * s ** pw - 0.004, y0 - y)
        front = np.where(y < y0, np.hypot(x, y0 - y), front)
        back = np.maximum(x - hw * 0.9, yb - y)
        return np.where(z > 0, front, back)
    return fn


def blue(o, inner=False):
    """Powder-blue brocade gown with a pointed overskirt."""
    col, col2, pale = '#54769f', '#8aa8cc', '#6888b0'
    uv = body_uv(c); waist = o.vwaist(0.30, 0.05)
    tm = plain('#9cb4d4', 0.012, metal=0.3)
    bod = o.top(garb(c, col, 'brocade', '#6488b4', 0.5, rough=0.5, p1=0.35, extra=[damask(col2, 0.07, 0.35, 0.4, coord=uv), princess(o, 0.09), tm]), lambda a: waist(a) - 0.03, neckline(o, 0.70, 0.085, 1.0),
                sleeves=o.sleeve(0.97, 0.005, bell=0.006) if not inner else None, hang=0.4)
    G, rig = gown(o, drape_mat(pale, 'silk', '#7898bc', 0.8, rough=0.5, p1=0.2, extra=[damask(col2, 0.1, 0.25, 0.3)]), waist, 0.08 if inner else 0.03, 0.10 if inner else 0.17, 12, 0.018, bell=1.2)
    if not inner:
        petals(o, drape_mat(col, 'brocade', '#6488b4', 0.6, rough=0.5, p1=0.35, extra=[damask(col2, 0.09, 0.35, 0.4), plain('#9cb4d4', 0.016, metal=0.3)]), G, rig, 6, 0.62, flare=0.035, width=1.2)
        girdle(o, metal('#c0a060', 0.35), G, rig, 0.014, off=0.016, th=0.005)
        frill(o, bod, fabric('#a8c0dc'), 0.016, out_=0.3)
    o.under('#5a6c90', '#a89890')
    return bod, G, rig


def blue_look(o):
    c.use(o.lk, 'hair'); blue(o); wings(o)


def red(o):
    """Figure-hugging red sequinned performance gown."""
    c.use(o.lk, 'hair')
    col, col2 = '#8e1018', '#d83a30'
    sh = lambda *ex: shimmer(col, col2, 1.0, 0.35, rough=0.35, amt=0.8, extra=[*ex])
    o.top(sh(princess(o, 0.09, 0.12)), 0.36, neckline(o, 0.70, 0.10, 0.55), sleeves=o.sleeve(0.97, 0.004), hang=0.3)
    G, rig = gown(o, sh(vfolds(0.003, 30, 0.06)), 0.42, 0.03, prof=[(0, 0), (0.35, 0.0), (0.62, 0.0), (0.85, 0.05), (1, 0.14)], folds=12, famp=0.016, back=0.12, gap=0.012)
    girdle(o, sh(), G, rig, 0.035, off=0.004, th=0.006, knot=M('gem', '#f0c8c0'))
    o.under('#701018', '#a89890')
    wings(o)


def cloak(o):
    """Hooded mauve cloak thrown over the blue gown."""
    c.use(o.lk, 'hair'); bod, G0, rig = blue(o, True)
    col, col2, lin_ = '#64445e', '#72526c', '#3e2840'
    cowl(o, fabric(col, 'velvet', extra=[vary(0.05, 8, col2, 0.5), folds(0.003, 50, (0.3, 1, 0.4), 3, 2, 0.06), lining(lin_)]), vol=0.05, top=0.09, open_=56, brow=0.065, fwd=0.05, over=c.hairmesh, drop=0.09, spread=0.06, peak=0.04)
    G, r = mantle_cloak(o, drape_mat(col, 'velvet', col2, 1.2, extra=[plain('#9a7890', 0.015), lining(lin_)]), 0.03, 0.10, 0.04, 0.02, 0.08, over=G0, famp=0.035, rig=rig)
    p = (G[3, 0] + G[3, -1]) / 2 + A(0, 0, 0.012)
    o.on(gem(p, (0, 0.3, 1), 0.022, (1, 0.5, 1)), r, metal(SILVER)); o.on(gem(p + A(0, 0.003, 0.01), (0, 0.3, 1), 0.013), r, M('gem', '#8040d0'))


def build(looks):
    global c
    c = lead('godmother', FEMALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.60, 0.0, 0.72), nail='#c05060')
    c.meta['body']['faceSize'] = 0.40
    c.meta['face'] = dict(rest=dict(smileL=0.15, smileR=0.15))
    c.ready()
    c.share('hair', finery)
    run(c, looks, dict(blue=blue_look, red=red, cloak=cloak))


if __name__ == '__main__':
    main({l: build for l in 'blue red cloak'.split()})
