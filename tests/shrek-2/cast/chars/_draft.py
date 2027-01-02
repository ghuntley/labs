import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from people import *
from hair import *
from styles import *

HS = dict(W=0.080, crown=0.100, chin=-0.122, sq=2.5, jsq=2.8, cheekw=1.08, jaw=1.08, chinw=0.62, jawy=-0.094, taper=0.9,
          chinz=0.010, chinr=1.2, chinh=1.3, cleft=1.2, neck=0.074, neckz=-0.004, neckk=0.035, jowl=0.6,
          ex=0.036, er=0.0165, brow=1.8, browy=0.021, cheek=1.5, cheeky=-0.030, cheekx=0.64, hollow=0.3, bone=1.3,
          ny=-0.042, nz=0.022, nw=0.025, ntip=0.015, nbridge=0.012, nroot=0.006, nwing=1.2, nbump=0.001,
          my=-0.072, mw=0.036, muzzle=1.4, muzw=1.15, fold=0.9,
          eye=dict(up=21, lo=18, thick=0.16, tilt=2),
          mouth=dict(lip_u=0.0055, lip_l=0.0095, full_u=0.0025, full_l=0.0045, curve=0.002))
def hs(sk,o,k):
    fp = human(HS, sk, o, k, '#c98c6c', skin=dict(stubble='#7a5a48', stubbleA=0.10), brows=dict(w=0.0048, col='#3e2414'), ears=1.1, ear_out=22, hairline_=(line_short(), '#3a2416'))
    return fp
def hs_preview(sk,o,k):
    fp=hs(sk,o,k); H,_=wavy_crop(fp, vol=0.016, fore=0.018); fp.add(H,hair_mat('#3e2616','#5e3a22')); return fp

CH = dict(W=0.073, crown=0.106, chin=-0.128, sq=2.4, jsq=2.7, cheekw=1.04, jaw=0.98, chinw=0.52, jawy=-0.094, taper=0.82,
          chinz=0.012, chinr=1.15, chinh=1.35, cleft=1.2, neck=0.058,
          ex=0.034, er=0.0175, brow=1.3, browy=0.023, cheek=1.2, cheeky=-0.027, cheekx=0.66, hollow=1.0, bone=1.5,
          ny=-0.045, nz=0.026, nw=0.017, ntip=0.010, nbridge=0.0095, nroot=0.009,
          my=-0.074, mw=0.031, muzzle=1.1, fold=0.6,
          eye=dict(up=21, lo=18, tilt=3),
          mouth=dict(lip_u=0.007, lip_l=0.010, full_u=0.0035, full_l=0.0048, curve=0.003, bow=0.2))
def ch(sk,o,k):
    return human(CH, sk, o, k, '#d09878', brows=dict(w=0.0036, col='#7a5a2a', arch=0.004), ears=0, hairline_=(line_long(), '#7a5a2a'))
def ch_preview(sk,o,k):
    fp=ch(sk,o,k); H,_=mane_bob(fp, L=0.15, vol=0.022, flip=0.022, wave=0.010, lift=0.016); fp.add(H,hair_mat('#a8823e','#d0aa60')); return fp

HF = dict(W=0.074, crown=0.104, chin=-0.104, sq=2.1, jsq=2.0, cheekw=1.05, jaw=0.84, chinw=0.38, jawy=-0.076, taper=0.75,
          chinz=0.004, chinr=1.0, neck=0.045,
          ex=0.034, er=0.0185, brow=0.6, browy=0.024, cheek=1.6, cheeky=-0.029, cheekx=0.60, hollow=0.2,
          ny=-0.039, nz=0.020, nw=0.0155, ntip=0.0095, nbridge=0.0075, nroot=0.004, nup=0.003, nbump=-0.0015,
          my=-0.065, mw=0.028, muzzle=1.2, fold=0.15,
          eye=dict(up=22, lo=18, tilt=5),
          mouth=dict(lip_u=0.0075, lip_l=0.010, full_u=0.0035, full_l=0.0045, curve=0.0015, bow=0.2))
def hf(sk,o,k):
    return human(HF, sk, o, k, '#d8a288', True, brows=dict(col='#6a2e14'), ears=0, paints=[lambda fp: freckles(fp, '#a0603c', 0.3)], hairline_=(line_long(), '#5a2a14'))
def hf_preview(sk,o,k):
    fp=hf(sk,o,k); H,_,r=pulled_back(fp, vol=0.022, puff=0.016, side=0.01, target=(180,-30), frame_=0.04, drop=0.075); fp.add(H,hair_mat('#6a2a12','#9a4420')); return fp

GM = dict(W=0.076, crown=0.104, chin=-0.102, sq=2.1, cheekw=1.08, jaw=0.90, chinw=0.38, jawy=-0.075, taper=0.75,
          chinz=0.002, neck=0.048, dchin=0.4,
          ex=0.034, er=0.0175, brow=0.7, browy=0.025, cheek=2.0, cheeky=-0.030, cheekx=0.60, jowl=0.5, bags=0.5,
          ny=-0.039, nz=0.021, nw=0.016, ntip=0.0095, nbridge=0.008, nroot=0.005, nup=0.002,
          my=-0.064, mw=0.028, muzzle=1.1, fold=0.6,
          eye=dict(up=21, lo=18, tilt=6),
          mouth=dict(lip_u=0.007, lip_l=0.0095, full_u=0.0035, full_l=0.0042, curve=0.003, bow=0.22))
def gm(sk,o,k):
    return human(GM, sk, o, k, '#d6a292', True, skin=dict(lip='#b04a60', lipA=0.9, blush='#d87088', blushA=0.45, liner='#2a2038', lid='#7a78c0', lidA=0.7), brows=dict(col='#7a7080', arch=0.007, y=0.002), lash=0.5, ears=0.95, age=0.5, hairline_=(line_long(front=40, temple=32, side=10, back=-40, burn=6), '#8a8694'))
def gm_preview(sk,o,k):
    fp=gm(sk,o,k); H,_=updo(fp,(0,0.105,-0.03),(0.078,0.085,0.09), lean=-15); fp.add(H,hair_mat('#a8a4b4','#d0ccdc')); fp.fs=0.4; return fp

HK = dict(W=0.076, crown=0.104, chin=-0.112, sq=2.2, cheekw=1.08, jaw=1.0, chinw=0.52, jawy=-0.086, taper=0.85,
          chinz=0.004, chinr=1.1, neck=0.056, dchin=1.2,
          ex=0.034, er=0.0165, brow=1.3, browy=0.022, cheek=1.2, cheeky=-0.032, cheekx=0.62, jowl=1.8, bags=1.5, hollow=0.2,
          ny=-0.046, nz=0.029, nw=0.021, ntip=0.0145, nbridge=0.0095, nroot=0.006, nup=-0.004, nbump=0.004, nwing=1.1,
          my=-0.074, mw=0.033, muzzle=1.0, fold=1.6,
          eye=dict(up=21, lo=20, tilt=-3, thick=0.18, crease=0.8),
          mouth=dict(lip_u=0.0045, lip_l=0.0075, full_u=0.002, full_l=0.0035, curve=-0.002))
def hk(sk,o,k):
    return human(HK, sk, o, k, '#c88e74', skin=dict(blush='#c86050', blushA=0.45, noseA=1.4, mottle=0.06), brows=dict(w=0.0045, col='#cfcac4', arch=0.004, hairs=24, hairlen=1.5, th=0.003), ears=1.25, ear_out=28, age=1.2)
def hk_preview(sk,o,k):
    fp=hk(sk,o,k); H,_=tonsure(fp); fp.add(H,hair_mat('#b8b4b0','#e0dcd8')); return fp

QL = dict(W=0.072, crown=0.106, chin=-0.112, sq=2.2, cheekw=1.04, jaw=0.82, chinw=0.40, jawy=-0.080,
          chinz=0.004, neck=0.046,
          ex=0.034, er=0.0175, brow=0.8, browy=0.024, cheek=1.4, cheeky=-0.028, cheekx=0.64, hollow=0.5, bags=0.4, bone=1.3,
          ny=-0.042, nz=0.024, nw=0.016, ntip=0.010, nbridge=0.0085, nroot=0.007, nbump=0.001,
          my=-0.069, mw=0.029, muzzle=1.1, fold=0.5,
          eye=dict(up=21, lo=18, tilt=4),
          mouth=dict(lip_u=0.007, lip_l=0.0095, full_u=0.0033, full_l=0.0042, curve=0.002, bow=0.2))
def ql(sk,o,k):
    return human(QL, sk, o, k, '#d29c82', True, brows=dict(col='#6e5030', arch=0.006), ears=0, age=0.5, hairline_=(line_long(), '#7a5a30'))
def ql_preview(sk,o,k):
    fp=ql(sk,o,k); H,_,r=pulled_back(fp, vol=0.018, puff=0.02, side=0.004, target=(180,-25), part=8, rise=18); m=hair_mat('#9a7440','#c8a060'); fp.add(H,m); fp.add(bun(r,(0,-0.3,-1),0.05),m); return fp
EYES=dict(hs=dict(iris='#5a2c16', iris2='#8a5426', size=0.58), ch=dict(iris='#4a78a8', iris2='#90b0c0', size=0.58), hf=dict(iris='#3e6a98', iris2='#7a98a8', size=0.58),
          gm=dict(iris='#4a6aa0', size=0.58), hk=dict(iris='#5a6a50', size=0.58), ql=dict(iris='#4a6a80', size=0.58))
