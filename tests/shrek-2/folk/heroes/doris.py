"""Doris, who keeps the bar at the Poisoned Apple."""
from hero import *

SKIN, HAIR, HAIR2 = '#c08664', '#2e1c14', '#44301f'
LINE = soft_line(44, 36, 16, -38)


def more(S):
    c = S.c
    # a heavy brow over deep-set eyes, a strong chin and the cords of a thick neck
    S.bump(0.056, -0.080, (0.03, 0.03, 0.05), 0.002)


HEAD = visage(more, W=0.081, crown=0.100, chin=-0.120, zf=0.091, neck=0.070, neckz=-0.006, neckk=0.03, neckd=1.05, cords=0.4, adam=0.0,
              ex=0.035, er=0.0172, browy=0.020, my=-0.070, mw=0.032,
              cheekw=1.08, cheeky=0.24, midw=1.07, jaw=1.0, jawy=0.70, chinw=0.56, taper=0.8, sq=2.35, jsq=2.45, chinz=0.012, facez=0.006, soft=0.03,
              muzzle=0.009, muzw=1.5, chinpad=0.007, chinr=1.0, chinh=1.15, chine=2.3, crease=0.003, cleft=0.5,
              cheek=0.007, cheekx=0.60, bone=0.004, hollow=0.001, jowl=0.6, dchin=0.4, brow=0.007, browr=1.15, browtilt=0.003, depth=0.9,
              nose=dict(ny=-0.040, out=0.029, nw=0.024, tip=0.0145, bridge=0.0105, root=0.007, rooty=0.010, hump=0.004, drop=0.002, wing=1.1, shape=(1.2, 0.95, 1.0), body=1.1),
              fold=0.6, foldk=dict(spread=0.002, low=0.016, r=0.008),
              eye=dict(up=20, lo=17, tilt=3, thick=0.13), lids=dict(lid=0.38, fold=0.06, hood=0.08, roll=0.05, bag=0.04),
              mouth=dict(lip_u=0.0085, lip_l=0.0115, full_u=0.0042, full_l=0.0054, curve=0.0005, bow=0.2, taper_u=0.8),
              seed=11, uneven=1.3)

FACE = face_of(HEAD, SKIN, HAIR, HAIR2, fem=True, line=LINE, skin=dict(lip='#a02a3a', lipA=0.9, blushA=0.4, socketA=0.2, creaseK=0.6, lid='#5a6aa8', lidA=0.6),
               look=dict(seed=11, pores=1.3, blotch=0.16, stubble='#5a4a48', stubbleA=0.10, zones=0.7, marks=[(0.040, -0.052, 0.0016)]),
               brows=dict(w=0.0027, kind='brow', pts=[(0.012, 0.015), (0.028, 0.023), (0.045, 0.030), (0.062, 0.020)], taper=(1.0, 0.95, 0.3), asym=(0.0015, 0), fill=0.85),
               lashes=dict(length=0.5, lower=0.15, flare=0.6), ears=1.1, ear=dict(out=16),
               post=[makeup('#6a80b8', 0.85, 1.15, wing=0.8, lower=0.3, rouge='#b85a50', rougeA=0.3, contour=0.6, shadow2='#4a5a90'), lipstick('#98283a', 0.9, 0.3)],
               teeth=dict(h=0.0105, uneven=0.03, dark=0.4))


def hairdo(fp):
    zc = fp.I['zc']
    # a smooth, rounded dome
    D_ = grooms.updo(fp, [(0.0, 0.07, 0.07, 0.09, zc), (0.05, 0.092, 0.098, 0.112, zc - 0.005), (0.09, 0.092, 0.095, 0.110, zc - 0.012), (0.118, 0.084, 0.084, 0.098, zc - 0.016), (0.138, 0.066, 0.064, 0.076, zc - 0.02), (0.150, 0.036, 0.035, 0.042, zc - 0.02), (0.154, 0.006, 0.006, 0.006, zc - 0.02)],
                     LINE, vol=0.012, twist=20, n=24, w=0.024, depth=0.004, gloss=0.6, wave=0.004, fly=3)
    core = D_.core
    # a thick plait wound around the head like a crown
    P, up = head_ring(fp, 0.056, 22, 0.0, 48, over=core); c = P.mean(0)
    D_.extra.append(grooms.braid_ring(D_.C, P, 0.016, norm(norm(P - c) + up * 0.35), closed=True))
    # a low knot at the nape
    D_.root = gear.radial(fp, [180], [-0.045], 0.01)[0]; grooms.bun(D_, 0.04, 0.7, axis=(0, -0.2, -1))
    return D_


def head(fp, o):
    hoops(fp, 0.022, 0.0017)
    o.hair(hairdo(fp))


BODY_ = D(STOUT, dict(H=1.85, head=0.30, hair=0.05, neck=0.08, leg=0.48, sh=0.235, chest=(0.215, 0.15, 0.135), waist=(0.205, 0.165, 0.13), hip=(0.245, 0.165, 0.165), waisty=0.42,
                      belly=0.03, bust=0.085, bustx=0.10, pecs=0.0, trap=0.8, butt=1.2, arm=0.58, armr=(0.066, 0.055, 0.038), legr=(0.12, 0.078, 0.05), hipx=0.13, stance=0.14,
                      hand=0.21, handw=0.105, handt=0.04, foot=0.22, slope=0.03, headz=0.02))


def dress(o):
    plum, plum2, dark = '#4a1830', '#6e2c4c', '#2c0e1e'
    pat = (plum2, 0.16, 0.85, 0.0)
    waist = o.vwaist(0.26, 0.05, 2)
    tm = braid_trim(dark, plum2, 0.016, metal=0.0, pat='plain')
    bod = o.top(cloth_(o, plum, 'velvet', amt=0.6, pat=pat, seam=dict(front=False), extra=[princess(o, 0.11, 0.2, 0.04), tm]), lambda a: waist(a) - 0.03,
                o.cut(0.72, 0.84, 0.14, 0.13, 'square', 'scoop', soft=0.09), sleeves=o.sleeve(0.95, 0.006), hang=0.4, gap=0.01)
    o.piping(bod, fabric(dark, 'velvet'), 0.006)
    o.puff(cloth_(o, plum, 'velvet', amt=0.5, pat=pat, seam=False), -0.02, 0.30, 0.035, 0.016, pleats=8)
    G, rig = o.gown(fall_(plum, 'velvet', amt=0.8, pat=pat, extra=[plain(dark, 0.04, 0.02, 'hem'), grime(0.0, 0.25, '#2a1a20', 0.35)]), waist, 0.04, 0.15, 12, 0.025, bell=1.2, gap=0.016)
    girdle(o, fabric(dark, 'velvet'), G, rig, 0.03, off=0.006)
    bangle(o, metal(GOLD, 0.3), 1.0, 0.004)
    ring_(o, metal(GOLD, 0.3), 2, '#a01830')
    o.under('#2a1a1a', '#3a2a30')


def build():
    h = Hero('doris', BODY_, FACE, dict(iris='#4a6a48', iris2='#8a8a50', size=0.58), yoke=(0.62, 0.02, 0.76), hand=dict(fr=1.06, knuckle=1.2), nails=dict(nail='#a8243a', nailA=1.0, veins=0.3), faceSize=0.40)
    h.head(head, dict(smileL=0.18, smileR=0.08, browUpR=0.2, browDnL=0.15))
    h.wear('dress', dress)
    h.done()
