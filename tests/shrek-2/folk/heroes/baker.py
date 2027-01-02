"""The Muffin Man."""
from hero import *

SKIN, HAIR, HAIR2 = '#d09a80', '#4a3426', '#5e4636'
LINE = hairline(front=48, temple=46, side=12, back=-42, burn=8)


def more(S):
    # laugh lines and full cheeks pushed up by a lifetime of grinning
    S.bump(0.040, -0.036, (0.026, 0.022, 0.04), 0.004)
    S.bump(0.0, 0.05, (0.04, 0.02, 0.04), 0.002, sym=False)


HEAD = visage(more, W=0.076, crown=0.106, chin=-0.134, zf=0.091, neck=0.060, neckz=-0.008, neckk=0.03, cords=0.5, adam=0.3,
              ex=0.034, er=0.0175, browy=0.025, my=-0.080, mw=0.034,
              cheekw=1.05, cheeky=0.25, midw=1.02, jaw=0.96, jawy=0.72, chinw=0.55, taper=0.82, sq=2.3, jsq=2.4, chinz=0.008, facez=0.005,
              muzzle=0.010, chinpad=0.007, chinh=1.2, cheek=0.008, cheekr=1.1, bone=0.003, jowl=0.6, dchin=0.5, brow=0.006, depth=0.8,
              nose=dict(ny=-0.045, out=0.033, nw=0.024, tip=0.0175, bridge=0.0095, root=0.005, hump=0.002, wing=1.05, shape=(1.12, 1.02, 1.05)),
              fold=1.0, foldk=dict(spread=0.003, low=0.016, r=0.007),
              eye=dict(up=22, lo=18, tilt=1, thick=0.12), lids=dict(lid=0.36, hood=0.06, roll=0.07, bag=0.06),
              mouth=dict(lip_u=0.0058, lip_l=0.0095, curve=0.003), seed=31)

FACE = face_of(HEAD, SKIN, HAIR, HAIR2, line=LINE, skin=dict(blushA=0.5, noseA=1.0, creaseK=0.8),
               look=dict(seed=31, age=0.45, pores=1.3, blotch=0.2, zones=0.8, stubble='#6a5048', stubbleA=0.1, oil=0.1),
               brows=dict(w=0.0048, pts=[(0.012, 0.023), (0.028, 0.029), (0.045, 0.031), (0.062, 0.023)], taper=(1.0, 1.0, 0.45), asym=(0.0015, 0)),
               paints=[wrinkles3(0.6, 0.7, 1.0, 0.8)], ears=0, teeth=dict(h=0.011, uneven=0.04, gap=0.0, dark=0.4))


def toque_(o):
    """A tall pleated toque, leaning a little."""
    H = Hat(o.fp, 0.058, 6, 0.012, 48, roll_=4); h = 0.28
    band_ = H.lathe([(0.8, 0.01), (1.0, -0.004), (1.015, 0.0), (1.02, 0.065), (1.0, 0.069)])
    white = '#dedcd6'
    o.head(band_, fabric(white, extra=[topstitch('#b8b4ac', 0.008), stains('#c8c0b0', 0.2, 12, 0.3)]), name='band')
    prof = [(1.0, 0.06)] + [(1.0 + 0.14 * math.sin(min(t * 1.3, 1) * 1.57) - 0.04 * sstep(0.7, 1, t), 0.065 + (h - 0.065) * t) for t in np.linspace(0.1, 1, 7)] + [(1.03, h + 0.016), (0.7, h + 0.03), (0.3, h + 0.036), (0.01, h + 0.036)]
    pl = lambda a: np.cos(a * 12)
    def mod(i, a, r, hh):
        f = min(1, i / 3) * (1 if i < 10 else 0.5); return r * (1 + 0.03 * pl(a) * f + 0.02 * np.sin(a * 3 + 1)), hh + 0.004 * np.sin(a * 2) * f
    m = H.lathe(prof, mod, lambda i, z: A(0.02 * (z / h) ** 2, 0, -0.015 * (z / h) ** 2))
    def slits(t):
        q = np.abs((t['ang'] / (2 * np.pi) * 12 + 0.5) % 1 - 0.5); v = (t['row'] - 1.5) / 5.0
        s = sstep(0.07, 0.03, q / np.maximum(np.sin(np.pi * np.clip(v, 0, 1)) ** 0.4, 0.05)) * (v > 0) * (v < 1)
        t.mul(1 - 0.28 * s - 0.06 * sstep(0.2, -1, pl(t['ang']))); t.h = t.h - s * 0.004
    o.head(m, fabric(white, extra=[slits, folds(0.002, 60, (0.2, 1, 0.3), 3, 4, 0.04)]), name='toque')
    return H


def head(fp, o):
    beards.moustache(fp, w=1.3, h=1.0, th=0.006, droop=0.012, point=0.45, n=9, hang_=0.002)
    beards.goatee(fp, w=0.7, th=0.006, length=0.028, point=0.85, patch_=0.45, n=18)
    specs(fp, o, 0.019, 0.017, 0.0013, '#6a5a48', y=-0.008)
    H = toque_(o)
    o.hair(grooms.beneath(fp, 0.065, 0.016, a0=62, hat=H, n=16, w=0.018, flare=0.018, wave=0.004, over=0.012, short_=0.5))


BODY_ = D(STOUT, dict(H=1.8, head=0.27, hair=0.10, neck=0.07, leg=0.47, sh=0.225, chest=(0.215, 0.155, 0.135), waist=(0.235, 0.215, 0.14), hip=(0.225, 0.17, 0.15), waisty=0.36,
                      belly=0.06, trap=1.0, arm=0.56, armr=(0.062, 0.052, 0.037), legr=(0.112, 0.074, 0.048), hipx=0.125, stance=0.14, hand=0.205, handw=0.102, handt=0.038, foot=0.22, slope=0.04))


def badge(o, x=0.12, y=0.74, r=0.035):
    """Embroidered roundel on the chest."""
    k = o.k
    def f(t):
        u, v = (t.x - x * k) / (r * k), (t.y - o.Y(y)) / (r * k); d = np.hypot(u, v); on = (t.z > 0) & (np.abs(t['part']) < 0.5)
        m = sstep(1.05, 0.95, d) * on; t.mix('#8a2a24', m); t.mix('#e8dcc8', sstep(0.08, 0.03, np.abs(d - 0.82)) * on)
        # a little muffin
        cap_ = sstep(1.05, 0.9, np.hypot(u / 0.55, (v - 0.1) / 0.38)) * (v > -0.05); cup = ((np.abs(u) < 0.38 + 0.2 * v) & (v < -0.1) & (v > -0.55)) * 1.0
        t.mix('#e8dcc8', np.maximum(cap_, cup) * on); t.h = t.h + m * 0.0015
    return f


def coat(o):
    white, red = '#dcdad4', '#8a2420'
    flour = stains('#f4f2ee', 0.5, 9, 0.3, 7); smudge = stains('#b8a890', 0.22, 7, 0.25, 3)
    cl = lambda **kw: cloth_(o, white, 'cloth', amt=1.3, thread='#b0aca4', wear=0, grain=0.025, **kw)
    top = o.top(cl(seam=dict(front=False), extra=[smudge, flour, badge(o), stitched([lambda t: np.where((t.z > 0) & (np.abs(t['part']) < 0.5), t.x + 0.10 * o.k, 9.0)], '#b0aca4')]),
                0.15, neck=o.high(0.012), sleeves=o.sleeve(0.95, 0.016, fold=0.004), gap=0.012, hang=0.6, drape=0.006)
    o.buttons(top, M('gloss', '#c8c4bc', 0.4), 0.3, 0.82, 4, 0.075, 0.012, True)
    o.cuff(fabric(white, extra=[topstitch('#b0aca4')]), 0.86, 0.1, 0.02, 0.003)
    o.hem(fall_(white, amt=1.2, wear=0, extra=[smudge, flour, stitched([lambda t: np.where(t.z > 0, t.x + 0.10, 9.0)])]), 0.2, 0.26, 0.05, gap=0.016)
    kerchief_(o, top, fabric(red, extra=[folds(0.002, 120, (0.3, 1, 0.3), 3, 1, 0.1)]), 0.13, 0.024)
    o.legs(legwear(o, '#8a8a90', extra=[plaid('#3a3a42', None, 0.04, 0.7, leg_uv(o)), stains('#f4f2ee', 0.2, 9, 0.15, 7)]), to=0.95, ease=0.016, thick=0.005)
    o.boots('#2e2826', 0.1, point=0.0)


def build():
    h = Hero('baker', BODY_, FACE, dict(iris='#4a6a8a', iris2='#8aa0a8', size=0.58), hand=dict(fr=1.08), nails=dict(extra=[stains('#f0ece4', 0.35, 30, 0.3)]), belly=True, faceSize=0.38)
    h.head(head, dict(smileL=0.35, smileR=0.3, browUpL=0.2, browUpR=0.25))
    h.wear('coat', coat)
    h.done()
