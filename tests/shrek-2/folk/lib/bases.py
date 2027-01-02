"""The handful of bodies and the face vocabulary every supporting character is built from."""
from gear import *

# ------------------------------------------------------------------ bodies
MAN = D(MALE, dict(H=1.78, head=0.27, hair=0.02, neck=0.085, leg=0.51, sh=0.195, chest=(0.172, 0.122, 0.108), waist=(0.145, 0.105, 0.092), hip=(0.16, 0.105, 0.11),
                   arm=0.56, armr=(0.052, 0.043, 0.030), legr=(0.088, 0.058, 0.038), hand=0.195, handw=0.092, handt=0.033, foot=0.20))
WOMAN = D(FEMALE, dict(H=1.66, head=0.25, hair=0.025, neck=0.09, leg=0.52, sh=0.162, chest=(0.135, 0.10, 0.09), waist=(0.108, 0.082, 0.076), hip=(0.165, 0.10, 0.11),
                       bust=0.062, arm=0.52, hand=0.172))
STOUT = D(MALE, dict(H=1.78, head=0.29, hair=0.02, neck=0.06, leg=0.46, sh=0.25, chest=(0.245, 0.175, 0.15), waist=(0.26, 0.22, 0.15), hip=(0.25, 0.18, 0.16), waisty=0.38,
                     belly=0.05, pecs=0.0, trap=1.3, arm=0.56, armr=(0.072, 0.06, 0.042), legr=(0.125, 0.082, 0.052), hipx=0.135, stance=0.15, hand=0.215, handw=0.115, handt=0.045, foot=0.23, slope=0.045, headz=0.03))
DWARF = dict(H=1.15, head=0.27, hair=0.02, neck=0.035, leg=0.36, sh=0.185, chest=(0.175, 0.135, 0.115), waist=(0.175, 0.15, 0.11), hip=(0.165, 0.125, 0.115), waisty=0.4,
             belly=0.02, arm=0.36, armr=(0.055, 0.048, 0.036), legr=(0.085, 0.062, 0.045), hipx=0.095, stance=0.105, hand=0.16, handw=0.095, handt=0.04, foot=0.17, slope=0.03, headz=0.02, ankle=0.07)
SMALL = dict(H=1.25, head=0.25, hair=0.02, neck=0.05, leg=0.46, sh=0.135, chest=(0.125, 0.09, 0.08), waist=(0.115, 0.088, 0.075), hip=(0.122, 0.088, 0.085), waisty=0.42,
             arm=0.37, armr=(0.037, 0.031, 0.023), legr=(0.064, 0.043, 0.03), hipx=0.07, stance=0.078, hand=0.135, handw=0.068, handt=0.025, foot=0.15, slope=0.02, headz=0.015, trap=0.6)

# ------------------------------------------------------------------ crania
MH = dict(W=0.075, crown=0.106, chin=-0.124, sq=2.35, jsq=2.4, cheekw=1.03, jaw=0.92, chinw=0.48, jawy=-0.090, taper=0.78, chinz=0.006, chinr=1.05, chinh=1.1, neck=0.056,
          ex=0.034, er=0.0172, brow=1.2, browy=0.022, cheek=1.1, cheeky=-0.029, cheekx=0.63, hollow=0.4, bone=1.1,
          ny=-0.045, nz=0.026, nw=0.018, ntip=0.0115, nbridge=0.0095, nroot=0.007, my=-0.074, mw=0.031, muzzle=1.0, fold=0.5,
          eye=dict(up=21, lo=18, tilt=2), mouth=dict(lip_u=0.006, lip_l=0.009, full_u=0.003, full_l=0.0042, curve=0.002, bow=0.15))
FH = dict(W=0.074, crown=0.105, chin=-0.108, sq=2.15, jsq=2.05, cheekw=1.05, jaw=0.84, chinw=0.39, jawy=-0.078, taper=0.74, chinz=0.004, neck=0.046,
          ex=0.034, er=0.0182, brow=0.65, browy=0.024, cheek=1.5, cheeky=-0.029, cheekx=0.61, hollow=0.25,
          ny=-0.040, nz=0.021, nw=0.0158, ntip=0.0098, nbridge=0.0078, nroot=0.005, nup=0.002, my=-0.066, mw=0.028, muzzle=1.1, fold=0.2,
          eye=dict(up=22, lo=18, tilt=4), mouth=dict(lip_u=0.0072, lip_l=0.0098, full_u=0.0034, full_l=0.0044, curve=0.002, bow=0.2))
SH = D(MH, dict(W=0.080, crown=0.102, chin=-0.122, sq=2.4, jsq=2.6, cheekw=1.08, jaw=1.06, chinw=0.58, jawy=-0.094, taper=0.88, neck=0.072, neckz=-0.006, neckk=0.035, jowl=1.0, dchin=0.8,
                ex=0.036, er=0.0168, brow=1.5, cheek=1.6, hollow=0.0, ny=-0.043, nz=0.025, nw=0.024, ntip=0.015, nbridge=0.011, nwing=1.15, my=-0.074, mw=0.035, muzzle=1.2, muzw=1.12, fold=0.9,
                eye=dict(up=21, lo=18, thick=0.15)))
DH = D(SH, dict(W=0.082, crown=0.104, chin=-0.118, cheekw=1.08, jaw=1.02, chinw=0.55, jawy=-0.09, neck=0.07, dchin=0.3, jowl=0.6, ex=0.037, er=0.0175, brow=1.9, browy=0.023, cheek=1.9,
                ny=-0.042, nz=0.032, nw=0.027, ntip=0.019, nbridge=0.012, nwing=1.1, nbump=0.002, my=-0.076, mw=0.034, fold=1.0, bags=0.6))
KH = dict(W=0.080, crown=0.112, chin=-0.100, sq=2.1, jsq=2.0, cheekw=1.04, jaw=0.86, chinw=0.40, jawy=-0.074, taper=0.75, chinz=0.0, neck=0.044, fore=0.004,
          ex=0.036, er=0.0195, brow=0.5, browy=0.026, cheek=1.8, cheeky=-0.030, cheekx=0.60, hollow=0.0, bone=0.6,
          ny=-0.037, nz=0.017, nw=0.0155, ntip=0.0105, nbridge=0.0075, nroot=0.003, nup=0.004, nbump=-0.002, my=-0.062, mw=0.026, muzzle=1.0, fold=0.05,
          eye=dict(up=24, lo=20, tilt=2), mouth=dict(lip_u=0.006, lip_l=0.0085, full_u=0.003, full_l=0.004, curve=0.002, bow=0.15))

# ------------------------------------------------------------------ face variations (offsets over a cranium)
FACES_M = dict(
    plain=dict(),
    square=dict(jaw=1.02, chinw=0.60, jsq=2.9, taper=0.9, chin=-0.128, chinz=0.012, chinr=1.2, chinh=1.3, cleft=0.8, brow=1.6, nz=0.024, nw=0.021, ntip=0.013, nbridge=0.011, mw=0.033, eye=dict(up=19, lo=17)),
    long=dict(jaw=0.82, chinw=0.40, chin=-0.136, jawy=-0.098, chinz=0.008, hollow=1.1, bone=1.5, cheek=0.8, ny=-0.052, nz=0.034, nw=0.017, ntip=0.011, nbump=0.005, nroot=0.009, my=-0.082, mw=0.029, fold=0.7, eye=dict(up=19, lo=18, tilt=-2)),
    round=dict(cheekw=1.08, jaw=1.0, chinw=0.46, jsq=2.1, chin=-0.116, cheek=2.0, hollow=0.0, bone=0.6, jowl=0.8, dchin=0.5, ny=-0.041, nz=0.022, nw=0.021, ntip=0.015, nup=0.004, nbump=-0.002, my=-0.070, mw=0.030, chinz=0.0, eye=dict(up=23, lo=19)),
    sharp=dict(jaw=0.86, chinw=0.34, taper=0.66, chin=-0.128, chinz=0.012, hollow=0.9, bone=1.6, ny=-0.047, nz=0.032, nw=0.016, ntip=0.0095, nbridge=0.009, nup=-0.003, nbump=0.003, my=-0.076, mw=0.030, eye=dict(up=20, lo=17, tilt=6)),
    broad=dict(cheekw=1.07, jaw=1.0, chinw=0.55, chin=-0.120, cheek=1.5, hollow=0.1, ny=-0.043, nz=0.022, nw=0.024, ntip=0.0145, nbridge=0.011, nwing=1.2, nroot=0.005, my=-0.073, mw=0.034, muzzle=1.3, mouth=dict(lip_u=0.0075, lip_l=0.0105, full_u=0.004, full_l=0.005)),
    old=dict(jaw=0.94, chinw=0.48, jowl=1.4, bags=1.4, hollow=0.7, dchin=0.6, ny=-0.048, nz=0.031, nw=0.021, ntip=0.0145, nup=-0.004, nbump=0.004, my=-0.077, mw=0.032, fold=1.5, eye=dict(up=19, lo=19, tilt=-3, thick=0.17, crease=0.8), mouth=dict(lip_u=0.0045, lip_l=0.0075, curve=-0.001)),
    brute=dict(cheekw=1.06, jaw=1.06, chinw=0.62, jsq=3.0, taper=0.92, chin=-0.130, chinz=0.016, chinh=1.4, brow=2.0, browy=0.020, ny=-0.043, nz=0.022, nw=0.024, ntip=0.014, nbridge=0.012, nbump=0.004, my=-0.075, mw=0.035, fold=0.9, eye=dict(up=18, lo=16, tilt=-1, thick=0.16)),
)
FACES_F = dict(
    plain=dict(),
    round=dict(cheekw=1.09, jaw=0.93, chinw=0.42, chin=-0.104, cheek=2.1, hollow=0.0, ny=-0.038, nz=0.019, nw=0.017, ntip=0.0115, nup=0.004, nbump=-0.002, my=-0.064, mw=0.028, eye=dict(up=23, lo=19, tilt=2)),
    long=dict(cheekw=1.02, jaw=0.80, chinw=0.38, chin=-0.118, jawy=-0.084, hollow=0.8, bone=1.5, cheek=1.0, ny=-0.045, nz=0.026, nw=0.0155, nbump=0.002, nup=0.0, nroot=0.007, my=-0.072, mw=0.028, fold=0.4, eye=dict(up=20, lo=17, tilt=5)),
    heart=dict(cheekw=1.07, jaw=0.80, chinw=0.33, taper=0.66, chin=-0.110, chinz=0.006, cheek=1.7, bone=1.3, ny=-0.040, nz=0.021, ntip=0.009, nup=0.003, eye=dict(up=22, lo=18, tilt=7)),
    full=dict(cheekw=1.06, jaw=0.88, chinw=0.44, cheek=1.7, ny=-0.040, nz=0.020, nw=0.019, ntip=0.0115, nwing=1.15, nroot=0.004, my=-0.067, mw=0.031, muzzle=1.3, mouth=dict(lip_u=0.0085, lip_l=0.0115, full_u=0.0045, full_l=0.0055)),
    old=dict(cheekw=1.06, jaw=0.92, chinw=0.42, chin=-0.110, jowl=1.2, bags=1.2, dchin=0.6, cheek=1.6, ny=-0.044, nz=0.026, nw=0.018, ntip=0.012, nup=-0.003, nbump=0.003, my=-0.070, mw=0.029, fold=1.3, eye=dict(up=20, lo=19, tilt=-1), mouth=dict(lip_u=0.0055, lip_l=0.008, curve=0.0)),
)


def man(**kw): return Base('man', MAN, MH, **kw)
def woman(**kw): return Base('woman', WOMAN, FH, fem=True, yoke=(0.70, 0.02, 0.78), **kw)
def stout(**kw): return Base('stout', STOUT, SH, hand_kw=dict(fr=1.08), **kw)
def dwarf(**kw): return Base('dwarf', DWARF, DH, hand_kw=dict(fr=1.05, spread=1.4), **kw)
def small(**kw): return Base('small', SMALL, KH, **kw)
