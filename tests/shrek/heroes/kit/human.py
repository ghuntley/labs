"""Parametric human heads. Origin sits between the eyes on the head's centre plane; a default head is about 0.23 m tall."""
import math, numpy as np
from sdf import *
from geo import *
from head import Head, Eye, Mouth
from face import Face
from features import *

# Neutral adult. Multipliers are 1 unless noted; offsets are in metres.
HEAD = dict(
    w=1.0,            # cranium width
    top=1.0,          # cranium height
    depth=1.0,
    face=1.0,         # length of the lower face
    jaw=1.0,          # jaw width
    jawsq=0.0,        # 0..1 squareness of the jaw
    chin=1.0,         # chin width
    chinf=0.0,        # chin forward offset
    chinl=1.0,        # chin length
    cleft=0.0,
    cheek=1.0,        # cheekbone width
    apple=1.0,        # cheek fullness
    jowl=0.0,         # 0..1
    dchin=0.0,        # double chin 0..1
    brow=1.0,         # brow ridge
    fore=0.0,         # forehead slope offset
    eyex=0.033, eyer=0.0150, eyez=0.0, eyew=1.02, eyetop=0.40, eyebot=0.36, tilt=0.08, lid=0.12, crease=0.6, iris=0.56, almond=0.85, peak=-0.2,
    nosel=1.0, nosew=1.0, nosep=1.0, nosetip=1.0, hook=0.0, upturn=0.0, bridge=1.0,
    mouthw=0.025, mouthy=0.0, mouthf=0.0, lipu=0.0065, lipl=0.0085, full=0.0035, smile=0.002, muzzle=1.0,
    neck=0.050, neckl=0.24, neckz=-0.018,
    browy=0.0, arch=0.003, browt=0.004,
    age=0.0,          # folds and bags
    open=0.27,
)
FEMALE = dict(w=0.98, jaw=0.9, chin=0.85, chinl=0.92, apple=1.15, brow=0.5, eyer=0.0162, eyetop=0.45, eyebot=0.38, tilt=0.14, nosel=0.93, nosew=0.85, nosep=0.88, nosetip=0.9,
              upturn=0.3, bridge=0.8, lipu=0.0078, lipl=0.0105, full=0.0045, mouthw=0.024, neck=0.045, arch=0.005, browt=0.003, browy=0.001, face=0.96)
MALE = dict(jaw=1.08, jawsq=0.5, chin=1.2, brow=1.3, nosep=1.1, nosew=1.1, neck=0.056, browt=0.005, arch=0.002, face=1.03)


def params(base=None, **kw):
    P = dict(HEAD); P.update(base or {}); P.update(kw); return P


def layout(P):
    """Key heights and depths."""
    f = P['face']; L = {}
    L['crown'] = 0.118 * P['top']
    L['nose'] = -0.040 * f * P['nosel']
    L['mouth'] = -0.064 * f * (0.5 + 0.5 * P['nosel']) + P['mouthy']
    L['chin'] = L['mouth'] - 0.043 * P['chinl'] * (0.6 + 0.4 * f)
    L['fz'] = 0.088 * P['depth']
    return L


def sculpt_head(P, extra=None, pre=None):
    L = layout(P); w, dp = P['w'], P['depth']; fz = L['fz']
    s = Sculpt(0.3, k=0.03)
    cy, my, ny = L['chin'], L['mouth'], L['nose']
    # cranium
    s.ell((0, 0.028 * P['top'], -0.008), (0.074 * w, 0.090 * P['top'], 0.094 * dp), back=0.102 * dp, low=0.08, e=2.1)
    # forehead
    s.ell((0, 0.042, 0.030 * dp + P['fore']), (0.062 * w, 0.058, 0.060 * dp), k=0.04)
    # midface
    s.ell((0, -0.020, 0.020 * dp), (0.067 * w * P['cheek'], 0.06, 0.068 * dp), back=0.07, k=0.045, e=2.1)
    # jaw mass
    jw = 0.056 * w * P['jaw']; jy = (my + cy) / 2 + 0.012
    s.ell((0, jy + 0.006, 0.022 * dp), (jw, (0.0 - cy) * 0.54, 0.062 * dp), back=0.06, k=0.04, e=2.0 + 0.6 * P['jawsq'], taper=0.2 * (1 - P['jawsq']))
    # mandible from angle to chin
    def side(_):
        ang = (jw * 0.86, my - 0.012 + 0.004 * (1 - P['jawsq']), -0.005)
        s.cone(ang, (0.012 * P['chin'], cy + 0.013, fz - 0.026 + P['chinf']), 0.014 + 0.005 * P['jawsq'], 0.013, k=0.03)
        s.cone(ang, (jw * 0.95, -0.01, -0.005), 0.014, 0.016, k=0.03)
        # cheekbone and apple
        s.ell((0.042 * w * P['cheek'], -0.020, 0.046 * dp), (0.021, 0.016, 0.024), R=(0, 25, 10), k=0.04)
        a = 0.6 + 0.4 * P['apple']
        s.ell((0.032 * w, -0.036 * P['face'], 0.052 * dp), (0.022 * a, 0.022 * a, 0.021 * a), k=0.04)
        s.ell((0.030 * w * P['jaw'], my - 0.002, 0.042 * dp), (0.022 * (0.8 + 0.2 * a), 0.026, 0.028), k=0.04)
        if P['jowl']: s.ell((jw * 0.62, my - 0.018, 0.045 * dp), (0.026 * (0.6 + 0.5 * P['jowl']), 0.028 * (0.6 + 0.5 * P['jowl']), 0.03), k=0.025)
    s.sym(side)
    # chin
    cw = 0.020 * P['chin']
    s.ell((0, cy + 0.015, fz - 0.024 + P['chinf']), (cw, 0.017 * (0.7 + 0.3 * P['chinl']), 0.021), k=0.028, e=2.0 + P['jawsq'] * 0.8)
    if P['cleft']: s.ell((0, cy + 0.010, fz + P['chinf'] + 0.002), (0.003, 0.012, 0.006 * P['cleft'] + 0.002), op='sub', k=0.006)
    if P['dchin']: s.ell((0, cy + 0.004, 0.03), (jw * 0.85, 0.022 * (0.5 + P['dchin']), 0.045), k=0.025)
    # muzzle
    mz = P['muzzle']
    s.ell((0, my + 0.006, fz - 0.030 + P['mouthf']), (P['mouthw'] * 1.45, 0.028 * mz, 0.034), k=0.035)
    # neck
    s.cone((0, -0.05, P['neckz']), (0, -P['neckl'], P['neckz'] - 0.006), P['neck'] * 0.97, P['neck'] * 1.08, k=0.03)
    if pre: pre(s, P, L)
    # brow ridge
    b = P['brow']; ex, er = P['eyex'], P['eyer']
    s.sym(lambda _: s.tube([(0.010, 0.020, fz - 0.012), (ex, 0.024 + P['browy'] * 0.5, fz - 0.014), (ex + 0.022, 0.016, fz - 0.032)], [0.007 * b + 0.002, 0.008 * b + 0.002, 0.006], k=0.03))
    # eye placement from the surface
    surf = s.front(ex, 0.0)[2]
    ez = surf - er * 0.95 + P['eyez']
    s.sym(lambda _: s.ell((ex, 0.001, ez + er * 1.8), (er * 1.35, er * 1.0, er * 1.2), op='sub', k=0.02))
    # nose
    nl, nw, npj, nt = P['nosel'], P['nosew'], P['nosep'], P['nosetip']
    base = s.front(0, ny)[2]; root = s.front(0, 0.004)[2]
    tip = A([0, ny + 0.004 * P['upturn'] - 0.004 * max(P['hook'], 0), base + 0.020 * npj])
    r0 = A([0, 0.008, root - 0.004])
    midn = mix(r0, tip, 0.5) + [0, 0.002, 0.004 * P['hook'] - 0.002 * P['upturn']]
    s.tube([r0, midn, tip - [0, -0.002, 0.006]], [0.0075 * P['bridge'], 0.0075 * (0.6 + 0.4 * nw) * (0.7 + 0.3 * P['bridge']), 0.009 * nt], k=0.012)
    s.cone((0, ny + 0.014, base - 0.010), tip - [0, 0.002, 0.007], 0.011 * nw, 0.008 * nt, k=0.014)
    s.ell(tip - [0, 0.001, 0.007], (0.0105 * nt * (0.7 + 0.3 * nw), 0.0095 * nt, 0.010 * nt), k=0.006)
    def ala(_):
        c = A([0.0115 * nw, ny - 0.003 + 0.002 * P['upturn'], base + 0.003 * npj])
        s.ell(c, (0.007 * nw ** 0.8 * (0.8 + 0.2 * nt), 0.0065 * (0.8 + 0.2 * nt), 0.009), k=0.007)
        s.ell((0.0068 * nw, ny - 0.0095 - 0.002 * (nt - 1) * 3, base + 0.010 * npj), (0.0036 * nw, 0.003, 0.005), op='sub', k=0.003)
    s.sym(ala)
    # under-lip hollow
    mz0 = s.front(0, my - 0.018)[2]
    s.ell((0, my - 0.019, mz0 + 0.008), (0.016, 0.006, 0.008), op='sub', k=0.016)
    if P['age'] > 0:
        g = P['age']
        def folds(_):
            pts = [s.front(0.021 * nw, ny - 0.002), s.front(P['mouthw'] + 0.010, my + 0.004), s.front(P['mouthw'] + 0.012, my - 0.014)]
            s.tube(pts, [0.0015, 0.0025 * g, 0.0015], op='sub', k=0.010)
            s.ell(s.front(ex, -er * 1.3) - [0, 0, 0.006], (er * 1.0, 0.004 * g + 0.003, 0.008), k=0.012)
        s.sym(folds)
    if extra: extra(s, P, L)
    s.P, s.L, s.eye = P, L, A([ex, 0.0, ez])
    return s


def build_head(s, res=1.0, lm=None, **kw):
    P, L = s.P, s.L; er = P['eyer']; ex = P['eyex']
    E = Eye(s.eye, er, fwd=(0.14, 0, 1), gaze=(0.0, 0, 1), w=P['eyew'], top=P['eyetop'], bot=P['eyebot'], tilt=P['tilt'], peak=P['peak'], bpeak=0.2,
            lid=P['lid'], reach=P.get('reach', 1.75), crease=P['crease'], iris=P['iris'], almond=P['almond'], **P.get('eyekw', {}))
    mw, my = P['mouthw'], L['mouth']
    seam = [s.front(x, my + P['smile'] * (x / mw) ** 2) for x in np.linspace(0, mw, 6)]
    under = (my - L['chin']) * 1.5
    M = Mouth(seam, (0, -0.022, -0.005), lip=(P['lipu'], P['lipl']), full=(P['full'] * 0.85, P['full']), reach3=(0.012, 0.022, 0.018), open=P['open'], under=under, corner=P.get('corner', 0.38),
              **{'cstart': 0.15, **P.get('mouthkw', {})})
    by = er * 1.3 + P['browy']
    on = lambda x, y: s.front(x, y)
    lms = dict(brow_in=on(ex - er * 1.15, by - 0.001), brow_mid=on(ex + er * 0.35, by + P['arch']), brow_out=on(ex + er * 1.5, by - 0.001),
               nose=on(0, L['nose'] + 0.004 * P['upturn']), ala=on(0.016 * P['nosew'], L['nose'] - 0.003), cheek=on(0.042 * P['w'], -0.032 * P['face']), chin=on(0, L['chin'] + 0.016))
    lms.update(lm or {})
    return Head(s, E, M, size=0.23, res=res, lm=lms, extra=[lms['nose'], lms['chin'], on(0.03, 0.05)], **kw)


def human_face(P, skin='#d9a283', res=1.0, lip=None, brow='#4a3020', lash=0.0, lashc='#1e1410', lite=False, gain=None, extra=None, pre=None, paint=None, teethkw=None, headkw=None, after=None, browkw=None, mat='skin'):
    s = sculpt_head(P, extra, pre)
    H = build_head(s, res, **(headkw or {}))
    pk = dict(lip=lip, lipw=0.7, blushw=0.3, liner='#3a241c', linerw=0.5, nose=0.15, socket=0.12, mat=mat); pk.update(paint or {})
    paint_face(H, skin, **pk)
    F = Face(H, gain=gain, lite=lite); F.build()
    tk = dict(n=6 if res > 0.7 else 4, detail=1 if res > 0.7 else 0, col='#efe6d4', gap=0.02, over=0.05); tk.update(teethkw or {})
    if tk.pop('on', True): teeth(F, **tk); tongue(F)
    if brow:
        bk = dict(w=P['browt'], th=P['browt'] * 0.4, col=brow, taper=(0.85, 1.0, 0.3), n=10 if res > 0.7 else 7); bk.update(browkw or {})
        brows(F, **bk)
    if lash: lashes(F, length=P['eyer'] * lash, col=lashc, n=22 if res > 0.7 else 10, thick=P['eyer'] * 0.04)
    if after: after(F)
    F.P = P; F.sc = s
    return F
