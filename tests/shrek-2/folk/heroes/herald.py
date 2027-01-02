"""The royal messenger who reads out the invitation."""
from hero import *

SKIN, HAIR, HAIR2 = '#c8926e', '#2e2018', '#4a3426'
LINE = soft_line(36, 30, 6, -44)


def more(S):
    # soft, well-fed cheeks over a receding chin
    S.bump(0.045, -0.05, (0.03, 0.03, 0.04), 0.004)
    S.bump(0.0, -0.03, (0.02, 0.02, 0.04), 0.002, sym=False)


HEAD = visage(more, W=0.077, crown=0.104, chin=-0.120, zf=0.091, neck=0.062, neckz=-0.006, neckk=0.034, cords=0.2,
              ex=0.034, er=0.017, browy=0.024, my=-0.073, mw=0.027,
              cheekw=1.07, cheeky=0.26, midw=1.08, jaw=1.02, jawy=0.72, chinw=0.56, taper=0.86, sq=2.2, jsq=2.2, chinz=0.0, facez=0.006, soft=0.03,
              muzzle=0.010, chinpad=0.006, chinr=0.9, crease=0.003, cheek=0.008, cheekr=1.15, bone=0.002, jowl=1.0, dchin=1.0, brow=0.005, depth=0.7,
              nose=dict(ny=-0.042, out=0.028, nw=0.020, tip=0.013, bridge=0.0085, root=0.006, hump=0.003, drop=0.002, shape=(1.1, 1.0, 1.05)),
              fold=0.7, eye=dict(up=20, lo=18, tilt=-2, thick=0.13), lids=dict(lid=0.40, hood=0.08, bag=0.06),
              mouth=dict(lip_u=0.006, lip_l=0.0095, full_l=0.0045, curve=0.0), seed=41)

FACE = face_of(HEAD, SKIN, HAIR, HAIR2, line=LINE, skin=dict(blushA=0.4, noseA=0.8, creaseK=0.8),
               look=dict(seed=41, age=0.25, pores=1.2, blotch=0.16, moles=2, stubble='#5a4840', stubbleA=0.12),
               brows=dict(w=0.0042, pts=[(0.012, 0.024), (0.028, 0.028), (0.045, 0.029), (0.061, 0.022)], taper=(1.0, 1.0, 0.4), asym=(0.002, 0)),
               ears=0)


def cap(o):
    """Tall flared cap of maroon felt with dark slots around the crown."""
    H = Hat(o.fp, 0.052, 8, 0.016, 48); h, fl = 0.125, 1.30; col, dark = '#6e2a22', '#2a1210'
    prof = [(0.8, 0.012), (1.0, -0.004), (1.02, 0.02), (1.09, h * 0.4), (1.20, h * 0.72), (fl, h), (fl * 0.98, h + 0.008), (fl * 0.8, h + 0.016), (fl * 0.4, h + 0.022), (0.01, h + 0.024)]
    m = H.lathe(prof, lambda i, a, r, hh: (r * (1 + (0.012 * np.cos(a * 8) if 2 < i < 7 else 0)), hh))
    def slash(t):
        q = ((t['ang'] / (2 * np.pi) * 8 + 0.5) % 1 - 0.5) * 0.09; v = (t['row'] - 2.7) / 2.0 * 0.07
        d = np.hypot(q, np.minimum(v, 0) ) - 0.007; on = (t['row'] < 5.3) * 1.0
        s = sstep(0.001, -0.001, d) * on; rim = sstep(0.002, 0.0005, np.abs(d - 0.003)) * on
        t.mix(dark, s); t.mix('#8a4030', rim * 0.7); t.h = t.h - s * 0.004 + rim * 0.0015
    o.head(m, fabric(col, 'felt', extra=[twill(0.05, 0.016), slash, hatrow('#4a1c18', 0.5, 1.8), worn(None, 0.2)]), name='cap')
    return H


def head(fp, o):
    beards.moustache(fp, w=1.35, h=1.0, th=0.006, droop=0.012, point=0.5, n=9, hang_=0.002)
    H = cap(o)
    o.hair(grooms.beneath(fp, 0.09, 0.022, a0=62, hat=H, n=28, w=0.02, flare=0.012, curl_in=0.012, blunt=True, over=0.004, fringe=0.05))


BODY_ = D(MAN, dict(H=1.75, head=0.265, hair=0.06, neck=0.075, leg=0.50, sh=0.20, chest=(0.18, 0.13, 0.112), waist=(0.165, 0.13, 0.10), hip=(0.168, 0.115, 0.115), belly=0.025,
                    armr=(0.054, 0.044, 0.031)))


def livery(o):
    red, red2, dark, white = '#7a2a20', '#8e3a2a', '#4a1a18', '#d8d0c0'
    rib = lambda: twill(0.05, 0.02, body_uv(o.c))
    # a darker V let into the chest, edged with braid
    a, b = o.Y(0.55), o.neck_r()[3]; hw = lambda y: 0.085 * o.k * np.clip((y - a) / (b - a), 0, 1.3)
    top = o.top(cloth_(o, red, 'cloth', red2, 0.9, seam=dict(front=False), extra=[rib(), below(o, 0.2, chain_(all_(white, 0), *creases(o, 1.4, seed=9))),
                inset(dark, hw, a, edge='#5a201c', ew=0.008, pat=quilt(0.03, 0.5, body_uv(o.c))), plain(dark, 0.01)]),
                0.15, neck=o.high(0.02), sleeves=o.sleeve(0.97, 0.008, puff=0.006, fold=0.004), gap=0.01, hang=0.4, drape=0.004)
    for s in (1, -1): o.cord(top, fabric('#5e201c', 'velvet'), [(s * 0.004, 0.56), (s * 0.04, 0.8), (s * 0.075, 1.02)], 0.006)
    o.collar(fabric(dark, 'velvet'), 0.022, 0.004)
    o.puff(cloth_(o, red, 'velvet', amt=0.6, seam=False, extra=[stripes(dark, 0.06, 0.18, 0, 0.8)]), -0.03, 0.36, 0.04, 0.018, pleats=8)
    o.cuff(fabric(white), 0.9, 0.08, 0.016, 0.002)
    o.hem(fall_(red, 'cloth', red2, extra=[twill(0.05, 0.02), plain(dark, 0.025, 0.01, 'hem'), inset(dark, 0.012)]), 0.22, 0.34, 0.06, gap=0.014)
    o.belt(hide('#3e2a20', 0.45, '#a08060'), 0.2, 0.035, 0.02, buckle_=BRASS)
    o.legs(legwear(o, '#d4ccb8', 'knit', 0.6), to=0.7, gap=0.003, fold=0)
    o.boots('#5a3a26', 0.8, cuff=0.05)


def build():
    h = Hero('herald', BODY_, FACE, dict(iris='#5a3a20', iris2='#8a5a30', size=0.58), faceSize=0.40)
    h.head(head, dict(smileL=0.15, browUpR=0.3, browUpL=0.1, lid=0.1))
    h.wear('livery', livery)
    h.done()
