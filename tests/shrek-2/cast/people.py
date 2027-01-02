"""Parametric heads and bodies for the human and ogre cast. Heads are sculpted in a canonical
size (about 0.23 m from chin to crown, eyes at y=0) and scaled into place."""
import math
import numpy as np
from char import *
from parts import *
from paints import *

HEAD = dict(
    W=0.074,        # half width of the cranium
    crown=0.112, chin=-0.118,
    zf=0.092, zb=-0.105,   # forehead front, back of skull
    sq=2.3,         # squareness of cross-section
    cheekw=1.0, jaw=0.84, chinw=0.40,   # widths relative to W at cheekbone, jaw angle, chin
    jawy=-0.082,    # height of the jaw angle
    face=0.0,       # forward push of the lower face
    chinz=0.0, chinr=1.0, chinh=1.0, cleft=0.0,
    neck=0.052, neckz=-0.012, necklen=0.09, dchin=0.0,
    ex=0.032, er=0.0145, esink=0.0, socket=1.0,
    brow=1.0, browy=0.020,
    cheek=1.0, cheeky=-0.030, cheekx=0.60, hollow=0.0, jowl=0.0,
    ny=-0.040, nz=0.024, nw=0.017, ntip=0.0105, nbridge=0.0085, nroot=0.006, nup=0.0, nbump=0.0, nwing=1.0,
    my=-0.068, mw=0.026, muzzle=1.0, muzw=1.0,
    fold=0.3, bags=0.0, temple=0.5,
    eye={}, mouth={}, jawd={}, rig={}, topo={},
)


def head_clay(p):
    p = D(HEAD, p); g = p.get
    W, cr, ch, zf, zb = g('W'), g('crown'), g('chin'), g('zf'), g('zb')
    c = Clay(); c.k = 0.015
    L = -ch                      # lower face length
    fz = zf + g('face')
    jw, cw = W * g('jaw'), W * g('chinw'); jy = g('jawy')
    zc = (zf + zb) / 2 - 0.01
    # skull + face mass
    cz_ = g('chinz')
    rows = [(ch - 0.002, cw * 0.5, fz - 0.022 + cz_, fz - 0.07, 2.0),
            (ch + 0.006, cw * 1.0, fz - 0.008 + cz_, fz - 0.10, 2.1),
            (lerp(ch, jy, 0.5), lerp(cw, jw, 0.70), fz - 0.002 + cz_ * 0.7, zc - 0.015, 2.2),
            (jy, jw, fz + 0.004 + cz_ * 0.3, zb + 0.05, g('sq')),
            (lerp(jy, g('cheeky'), 0.5), lerp(jw, W * g('cheekw'), 0.65), fz + 0.008, zb + 0.025, g('sq')),
            (g('cheeky'), W * g('cheekw'), fz + 0.006, zb + 0.008, g('sq')),
            (0.0, W * 0.99, zf - 0.002, zb, g('sq')),
            (cr * 0.30, W, zf, zb, 2.2),
            (cr * 0.58, W * 0.93, zf - 0.012, zb + 0.008, 2.1),
            (cr * 0.80, W * 0.76, lerp(zc, zf, 0.72), lerp(zc, zb, 0.76), 2.0),
            (cr * 0.94, W * 0.46, lerp(zc, zf, 0.42), lerp(zc, zb, 0.46), 2.0),
            (cr, 0.004, zc + 0.004, zc - 0.004, 2.0)]
    rows = sorted(rows)
    c.loft(silhouette(rows), k=0.01)
    # neck
    nr, nz_ = g('neck'), g('neckz')
    c.cone((0, ch - g('necklen') - 0.04, nz_ - 0.012), (0, -0.03, nz_ - 0.01), nr * 1.06, nr * 0.95, k=g('neckk', 0.022), flat=(1.0, g('neckd', 1.0)), up=(0, 0, 1))
    if g('dchin'): c.ell((0, ch + 0.004, fz - 0.06), (jw * 0.8, 0.02 * g('dchin') + 0.01, 0.05), k=0.025)
    ex, er = g('ex'), g('er')
    F = lambda x, y: c.surf(x, y, 0.5)[2]
    # muzzle and chin
    my, mw = g('my'), g('mw')
    c.ell((0, my + 0.004, fz - 0.030 + 0.004 * g('muzzle')), (mw * 1.4 * g('muzw'), 0.030, 0.038), k=0.025)
    cr_ = g('chinr'); chy = lerp(ch, my, 0.30)
    c.ell((0, chy + 0.004, fz - 0.022 + g('chinz')), (max(cw * 0.9, 0.018) * cr_, 0.019 * g('chinh'), 0.024), k=0.018)
    if g('cleft'): c.ell((0, chy, fz + g('chinz') + 0.006), (0.003, 0.012, 0.008), k=0.006 * 1, mode='sub')
    # mentolabial crease
    c.ell((0, lerp(my, chy, 0.55), F(0, lerp(my, chy, 0.55)) + 0.008), (mw * 0.6, 0.004, 0.009), k=0.014, mode='sub')
    with c.mirror():
        # cheekbone and cheek apple
        ck = g('cheek'); cx = W * g('cheekx'); cy = g('cheeky')
        z0 = F(cx, cy)
        c.ell((cx, cy, z0 - 0.030 + 0.005 * ck), (0.028 * (0.8 + 0.2 * ck), 0.024 * (0.8 + 0.2 * ck), 0.030), k=0.03)
        if g('jowl'):
            j = g('jowl'); jx = jw * 0.62; jyy = lerp(my, jy, 0.6)
            c.ell((jx, jyy, F(jx, jyy) - 0.030 + 0.006 * j), (0.026 * (0.7 + 0.3 * j), 0.030 * (0.7 + 0.3 * j), 0.034), k=0.022)
        if g('hollow'):
            hx = W * 0.72; hy = lerp(cy, my, 0.8); c.ell((hx + 0.012, hy, F(hx, hy) + 0.012), (0.02, 0.022, 0.02), k=0.02 * g('hollow') + 0.005, mode='sub')
        if g('temple'): c.ell((W + 0.034 - 0.004 * g('temple'), 0.02, 0.045), (0.03, 0.03, 0.03), k=0.025, mode='sub')
        # brow ridge
        b = g('brow'); by = g('browy')
        if b > 0:
            pts = [(x, by + dy, F(x, by + dy) - 0.010 + 0.004 * b) for x, dy in ((ex * 0.4, -0.002), (ex, 0.003), (ex + er * 1.3, 0.0))]
            c.tube(pts, [0.009, 0.011, 0.008], k=0.016)
    z_eye_s = F(ex, 0.0)
    ez = z_eye_s - er * 0.95 - g('esink')
    with c.mirror():
        s = g('socket')
        # flesh around the orbit so lids blend into brow and cheek
        c.ell((ex + er * 0.1, -er * 0.1, ez - er * 0.25), (er * 1.75, er * 1.55, er * 1.05), k=0.016)
        c.ell((ex, 0.001, ez + er * 1.45 + 0.01 * (1 - s)), (er * 1.35, er * 0.95, er * 1.0), k=0.012, mode='sub')
        if g('bags'): c.ell((ex, -er * 1.25, ez + er * 0.55), (er * 1.2, er * 0.45, er * 0.6 * g('bags') + 0.002), k=0.01)
    # nose
    ny, nz, nw, nt = g('ny'), g('nz'), g('nw'), g('ntip')
    zr = F(0, 0.004); zt = F(0, ny)
    root = A(0, 0.006, zr - 0.006 + g('nroot')); tip = A(0, ny + g('nup'), zt + nz - nt)
    mid = lerp(root, tip, 0.5) + A(0, 0, g('nbump'))
    c.tube([root, mid, tip], [g('nbridge'), lerp(g('nbridge'), nt, 0.5) * 0.92, nt], k=0.016)
    c.cone(lerp(root, tip, 0.25) - A(0, 0.004, 0.010), tip - A(0, 0.006, 0.014), g('nbridge') * 1.1, nt * 1.35, k=0.014)
    c.ball(tip, nt * 1.02, k=0.006)
    wg = g('nwing'); wr = nt * 0.72 * wg
    nos = A(nw * 0.42, tip[1] - nt * 1.0, tip[2] - nt * 0.35)
    with c.mirror():
        c.ell((nw - wr * 0.9, ny - nt * 0.35, tip[2] - nt * 0.9), (wr, wr * 0.9, wr * 1.25), k=0.005)
        c.ell(nos, (nt * 0.32, nt * 0.26, nt * 0.45), k=0.004, mode='sub')
        if g('fold'):
            f = g('fold'); pts = []
            for x, y in ((nw + 0.004, ny), (mw + 0.008, lerp(ny, my, 0.6)), (mw + 0.012, my - 0.008)): pts.append((x, y, F(x, y) + 0.004))
            c.tube(pts, [0.004 * f + 0.001, 0.005 * f + 0.001, 0.002], k=0.012, mode='sub')
    if 'extra' in p: p['extra'](c, p)
    info = dict(p=p, eye=A(ex, 0, ez), er=er, tip=tip + A(0, 0, nt), nos=nos, cheek=A(W * g('cheekx'), g('cheeky'), F(W * g('cheekx'), g('cheeky'))),
                brow=A(ex, g('browy') + 0.002, F(ex, g('browy'))), crown=cr, chin=ch, W=W, zc=zc, ear=A(c.hit([[0.5, -0.01, -0.005]], [[-1, 0, 0]], 1)[0][0], -0.012, -0.008))
    info['F'] = F
    return c, info


NECK_HINT = {}


def make_face(p, sk, origin, scale, skin, brows=None, paint=None, lashes=None, teeth=None, res=1.0):
    if 'y' in NECK_HINT and 'neckfix' not in p:
        q = D(HEAD, p); p = dict(p); p['necklen'] = float(np.clip(q['chin'] - (NECK_HINT['y'] - origin[1]) / scale, 0.03, 0.12))
    c, I = head_clay(p); p = I['p']; g = p.get
    er, mw, my = I['er'], g('mw'), g('my')
    ch = neck_chart(c, g('chin'), g('crown'), g('W') * 1.15, zc=I['zc'] + 0.01, neck=g('chin') - g('necklen'), zn=g('neckz'), tilt=g('tilt', 30))
    eye = D(dict(c=tuple(I['eye']), r=er, yaw=4, up=24, lo=20, w_in=56, w_out=60, tilt=3, thick=0.12, lid_up=36, lid_lo=18, crease=0.4, bulge=0.6, reach=(1.7, 1.75, 1.5)), g('eye'))
    gapn = (g('ny') - g('ntip')) - my
    mouth = D(dict(y=my, w=mw, curve=0.0015, lip_u=0.0065, lip_l=0.0085, full_u=0.003, full_l=0.0038, bow=0.12, roll=0.0025, gap=0.0001, depth=0.045, open_h=0.022,
                   reach=(1.4, min(0.016, gapn * 0.75), min(0.022, (my - g('chin')) * 0.5)), corner_in=0.0015), g('mouth'))
    jaw = D(dict(hinge=(0, -0.03, -0.005), open=17, neck=((0, g('chin') - 0.012, 0.0), (0, 1, 0.7)), neck_w=0.03, corner=0.35), g('jawd'))
    topo = D(dict(r_mid=10, c_ew=12, c_side=12, r_top=10, r_nk=6, r_ch=6, c_m=12), g('topo'))
    h = Head(c, ch, eye, mouth, jaw, res=res, chin=(0, g('chin') - 0.002, g('zf') - 0.04), **topo)
    r = FaceRig(h, **D(dict(cheek=tuple(I['cheek']), brow=tuple(I['brow']), nose=tuple(I['tip'])), g('rig')))
    fp = FaceParts(h, r, sk, origin, {'seamA': 0.6, **skin}, scale); fp.I = I

    def pt(t, Q, L):
        t.mix(skin.get('nostril', '#3a1a14'), falloff(Q, I['nos'] + A(0, 0.002, 0), A(g('ntip') * 0.45, g('ntip') * 0.35, g('ntip') * 0.7)) * 0.8)
        if paint: paint(t, Q, L)
    if brows is not None:
        b = D(dict(w=0.0028, col='#3a2418', arch=0.004, y=0.0, x0=0.55, x1=1.55, tilt=0.0, taper=(0.8, 1.0, 0.3), hairs=0, th=None), brows)
        ex = g('ex'); by = g('browy') + 0.002 + b['y']
        pts = b.get('pts') or [(ex - er * b['x0'] * 1.6, by - 0.002 - b['tilt']), (ex - er * 0.2, by + b['arch'] * 0.6), (ex + er * 0.7, by + b['arch']), (ex + er * b['x1'], by - 0.003 + b['tilt'])]
        fp.brows(pts, b['w'], b['th'], col=b['col'], taper=b['taper'], hairs=b['hairs'], hairlen=b.get('hairlen', 1.0))
        if fp.S.get('brow') is None: fp.S['brow'] = b['col']
    fp.skin(pt)
    if lashes is not None: fp.lashes(**lashes)
    fp.teeth(**D(dict(n=10, h=mw * 0.30, w=mw * 0.78), teeth)); fp.tongue()
    return fp


def add_ears(fp, col, size=1.0, out=18, tilt=-12, point=0.0, off=(0, 0, 0)):
    I = fp.I; e = human_ear(I['ear'] + A(off) + A(-0.004, 0, 0), size, out, tilt, point)
    e.fill('p1', 0.7); e.fill('t', 1.0)
    fp.ears(e, I['ear'], I['ear'] + A(0.02, 0, 0), M('skin', col, 0.5, lambda t: (t.mix('#c06050', 0.25 + 0 * t.x), t.mix('#7a3a30', t['inner'] * 0.45)), dens=0.5), spring=None)


def neck_w(fp, y0=None, y1=None):
    """Weights blending the head's neck into the neck and chest bones."""
    I = fp.I; ch = I['chin']; nl = I['p']['necklen']
    y0 = ch - nl * 0.95 if y0 is None else y0; y1 = ch + 0.01 if y1 is None else y1
    def f(P, L):
        w = sstep(y0, y1, L[:, 1] + 0.35 * np.clip(L[:, 2], -0.1, 0.12)); lo = sstep(y0 + (y1 - y0) * 0.4, y0 - 0.01, L[:, 1])
        return {'head': w, 'neck': (1 - w) * (1 - lo * 0.7), 'upperchest': (1 - w) * lo * 0.7}
    return f


def wrinkles(fp, amt=1.0, forehead=3, crow=1.0, bags=1.0):
    I = fp.I; ex, er = I['eye'][0], I['er']; by = I['brow'][1]
    def f(t, Q, L):
        h = np.zeros(t.n)
        for i in range(forehead):
            yy = by + 0.016 + i * 0.011 + 0.004 * np.cos(L[:, 0] * 40 + i)
            h += np.exp(-((L[:, 1] - yy) / 0.0016) ** 2) * sstep(0.05, 0.02, Q[:, 0]) * (L[:, 2] > 0.03)
        if crow:
            q = Q[:, :2] - A(ex + er * 1.1, 0); a = np.arctan2(q[:, 1], q[:, 0]); d = np.hypot(q[:, 0], q[:, 1])
            h += crow * (np.maximum(np.sin(a * 14), 0) ** 6) * sstep(0.002, 0.008, d) * sstep(0.022, 0.012, d) * (q[:, 0] > 0)
        if bags:
            q = (Q[:, :2] - A(ex, 0.002)) / A(er * 1.5, er * 1.35); d = np.hypot(q[:, 0], q[:, 1])
            h += bags * np.exp(-((d - 1) / 0.07) ** 2) * (q[:, 1] < -0.3) * (L[:, 2] > 0.03)
        t.h = t.h - h * 0.0006 * amt; t.mul(1 - np.clip(h, 0, 1) * 0.12 * amt)
    return f


def freckles(fp, col='#8a4a2a', amt=0.5, scale=260):
    I = fp.I; c = A(0.03, -0.022, I['cheek'][2])
    def f(t, Q, L):
        w = worley(L, scale, 5); m = (w[:, 2] > 0.55) * sstep(0.28, 0.12, w[:, 0]) * falloff(Q, c, A(0.05, 0.025, 0.06))
        t.mix(col, m * amt)
    return f


def chain_paint(*fs):
    def f(t, Q, L):
        for g in fs:
            if g: g(t, Q, L)
    return f


# ====================================================================== bodies
BODY = dict(
    H=1.8, head=0.235,        # total height, head height (chin to crown, under hair)
    hair=0.015,               # allowance above the crown
    neck=0.075,               # visible neck between shoulders and chin
    leg=0.52,                 # hip joint height / H
    sh=0.185,                 # half shoulder width (joint x)
    chest=(0.165, 0.115, 0.105), waist=(0.140, 0.100, 0.090), hip=(0.165, 0.105, 0.110),   # half width, front, back
    waisty=0.42,              # 0 at hips .. 1 at shoulders
    belly=0.0, bust=0.0, bustx=0.085, pecs=0.0, butt=1.0, trap=1.0,
    arm=0.56, armr=(0.050, 0.040, 0.028), legr=(0.085, 0.055, 0.036), hipx=0.095, stance=0.105,
    neckr=0.055, hand=0.185, handw=0.085, handt=0.030, foot=0.19, lean=0.0, slope=0.03, headz=0.02,
    nf=4, fem=0.0,
)


def make_body(p, **kw):
    p = D(D(BODY, p), kw); g = p.get; H = g('H')
    top = H - g('hair'); chin = top - g('head'); sy = chin - g('neck') - 0.02 * H / 1.8
    hy = g('leg') * H; T = sy - hy; k = H / 1.8
    Y = lambda f: hy + T * f
    sh = g('sh'); ua = g('arm') * 0.52; fa = g('arm') * 0.48; ln = g('lean')
    ank = 0.085 * k if 'ankle' not in p else p['ankle']
    J = dict(hips=(0, Y(0.06), 0), spine=(0, Y(0.25), 0), chest=(0, Y(0.52), 0), upperchest=(0, Y(0.78), -0.005), neck=(0, sy + g('slope') + 0.01, -0.01 + ln),
             head=(0, chin + g('head') * 0.18, g('headz') * 0.5 - 0.01 + ln),
             clavicle=(0.03 * k, sy, -0.01), upperarm=(sh, sy, -0.015), forearm=(sh + ua, sy, -0.015), hand=(sh + ua + fa, sy, -0.015),
             thigh=(g('hipx'), hy, 0), shin=(lerp(g('hipx'), g('stance'), 0.6), lerp(ank, hy, 0.5), 0.01), foot=(g('stance'), ank, -0.02), toe=(g('stance') * 1.05, 0.025 * k, g('foot') * 0.55))
    b = Body(H, J); b.p = p; b.Y = Y; b.top = top; b.chin = chin; b.sy = sy; b.hy = hy
    C, Wa, Hp = g('chest'), g('waist'), g('hip'); wy = g('waisty'); nr = g('neckr'); sl = g('slope'); nd = g('neckd', 1.0); nzc = g('neckzc', -0.01 + ln)
    mix = lambda a, c, t: tuple(lerp(np.array(a), np.array(c), t))
    bel = g('belly')
    secs = [(Y(-0.20), Hp[0] * 0.35, Hp[1] * 0.4, Hp[2] * 0.4, 0), (Y(-0.12), Hp[0] * 0.80, Hp[1] * 0.8, Hp[2] * 0.85, 0), (Y(0.02), *Hp, 0),
            (Y(wy * 0.55), *mix(Hp, Wa, 0.6), 0), (Y(wy), *Wa, 0), (Y(lerp(wy, 0.74, 0.55)), *mix(Wa, C, 0.65), 0), (Y(0.74), *C, 0),
            (Y(0.90), max(C[0], sh * 0.92), C[1] * 0.88, C[2] * 0.95, -0.005), (sy + 0.0, max(C[0] * 0.9, sh * 0.88), C[1] * 0.66, C[2] * 0.72, -0.01),
            (sy + sl * 0.8 + 0.008 * k, lerp(nr, sh, 0.38), nr * nd * 1.12, nr * nd * 1.15, nzc),
            (sy + sl + 0.03 * k, nr, nr * nd, nr * nd, nzc), (max(chin, sy + sl + 0.05 * k) + 0.02, nr * 0.85, nr * nd * 0.8, nr * nd * 0.8, nzc)]
    if bel: secs = [(y, rx + bel * 0.25 * gauss(y - Y(wy * 0.8), T * 0.25), f + bel * gauss(y - Y(wy * 0.8), T * 0.25), bk, cz) for y, rx, f, bk, cz in secs]
    secs = sorted(secs); clean = [secs[0]]
    for s in secs[1:]:
        if s[0] > clean[-1][0] + 0.004: clean.append(s)
    b.trunk(clean, e=g('sq', 2.2))
    if g('bust'):
        r = g('bust'); b.blob((g('bustx'), Y(0.70), C[1] - r * 0.45), (r * 1.05, r * 0.95, r), sym=True, k=r * 0.7)
        b.blob((0, Y(0.70), C[1] - r * 0.75), (g('bustx'), r * 0.8, r * 0.8), k=r * 0.6)
    if g('pecs'):
        r = g('pecs'); b.blob((C[0] * 0.48, Y(0.76), C[1] - 0.03 * k), (C[0] * 0.5, 0.07 * k, 0.03 * k + r), sym=True, k=0.04 * k)
    if g('butt'): b.blob((Hp[0] * 0.45, Y(-0.04), -Hp[2] * 0.55), (Hp[0] * 0.52, 0.10 * k, Hp[2] * 0.55 * g('butt') + 0.01), sym=True, k=0.05 * k)
    if g('trap'): b.blob((sh * 0.5, sy + sl * 0.6, -0.03 * k), (sh * 0.5, 0.035 * k * g('trap'), 0.06 * k), sym=True, k=0.04 * k, rot=(0, 0, -18))
    for bl in g('blobs', []): b.blob(*bl[:2], **(bl[2] if len(bl) > 2 else {}))
    a0, a1, a2 = g('armr'); u, f, h = b['upperarm'], b['forearm'], b['hand']
    b.clay.ell(u + A(a0 * 0.35, -a0 * 0.15, 0), (a0 * 1.15, a0 * 0.92, a0 * 1.0), k=a0 * 0.6, tag='upperarm_l', sym=True)
    b.limb(u, f, [a0, a0 * 1.02, lerp(a0, a1, 0.6), a1], 'upperarm', k=a0 * 0.4)
    b.limb(f, h + A(-0.01 * k, 0, 0), [a1, a1 * 1.08, lerp(a1, a2, 0.6), a2], 'forearm', k=a0 * 0.3)
    l0, l1, l2 = g('legr'); th, s_, ft = b['thigh'], b['shin'], b['foot']
    b.limb(th + A(0, 0.02, 0), s_, [l0, l0 * 0.95, lerp(l0, l1, 0.6), l1], 'thigh', k=l0 * 0.4)
    b.limb(s_, ft + A(0, 0.01, 0), [l1, l1 * 1.08, lerp(l1, l2, 0.55), l2], 'shin', k=l0 * 0.25)
    return b


class Char:
    """One body with its head, shared by several looks."""

    def __init__(self, name, body, face, head_h, pack=None, mesh=6000, hand_kw=None, skin='#d8a888', eyes=None, sss='#ff5a36', nail='#e8c0b0', belly=None, res=None, graft=True, **meta):
        """face(sk, origin, scale)->FaceParts. head_h: (chin, crown) in head-local units."""
        self.name = name; self.packname = pack or name
        b = body if isinstance(body, Body) else make_body(body); p = b.p
        self.sk = b.sk
        k = self.k = p['head'] / (head_h[1] - head_h[0])
        o = self.o = A(0, b.top - head_h[1] * k, p['headz'] + p['lean'])
        NECK_HINT['y'] = b.sy + p['slope'] + 0.03 * b.H / 1.8
        try: self.fp = fp = face(b.sk, o, k)
        finally: NECK_HINT.clear()
        if not isinstance(body, Body):
            R = fp.W(fp.h.m.v[fp.h.bottom]); q = dict(body); q['neckr'] = float(np.abs(R[:, 0]).max()) * 0.97; q['neckzc'] = float((R[:, 2].max() + R[:, 2].min()) / 2)
            q['neckd'] = float(np.ptp(R[:, 2]) / 2 / q['neckr'])
            b = make_body(q); self.sk = b.sk
            # carry over helper bones the face created
            for n, spec in fp.sk.helpers.items(): b.sk.add(n, fp.sk.parent[n], fp.sk.pos[n], **spec)
            for n in ('ear_l',): b.sk.set(n, fp.sk[n])
            fp.sk = b.sk
        self.b = b; fp.place()
        self.skin = skin
        if graft: neck_graft(b, fp.h.clay, o, k, top=fp.I['chin'] + 0.03, inset=0.002, blend=0.03 * b.H / 1.8)
        b.mesh(b.H / 220, mesh)
        std_helpers(b, belly=belly)
        hk = dict(L=p['hand'], W=p['handw'], T=p['handt'], nf=p['nf'], tris=1100, wrist=p['armr'][2] * 0.95, curl=0.15, spread=1.2); hk.update(hand_kw or {})
        self.hand, self.hi = hand(b, **hk)
        std_sockets(b, self.hi['grip'], fp.W((0, fp.I['crown'], fp.I['zc'])), fp.W(fp.h.mouth_c))
        self.T = Tailor(b)
        self.nw = neck_w(fp)
        self.handmat = glove_or_skin(skin, nail=nail)
        self.skinmat = M('skin', skin, fp.S['rough'], [vary(0.03, 10, fp.S.get('col2'), fp.S.get('col2A', 0.3) * 0.8)], p1=0.12)
        self.base = Look(name + ':base', b.sk, b.H)
        self.meta = dict(eyes=fp.eye_def(**(eyes or {})), sss=sss, body=measure(b, faceSize=round(p['head'] * 1.25, 3)), jawRad=round(math.radians(fp.h.J.get('open', 16)), 3))
        self.meta.update(meta)
        self.emitted = False

    def finish(self, yoke=None, hands=True, size=1024, extra=None):
        """yoke: lowest exposed skin height (front) or (front, side, back)."""
        b, fp = self.b, self.fp
        self.base.add_face(fp, self.nw)
        if yoke is not None:
            yk = self.yoke(yoke); self.base.add(yk, self.skinmat, name='yoke')
        if hands: self.base.add(self.hand.copy(), self.handmat, sym=True, name='hand')
        if extra: extra(self.base)
        emit_base(self.base, self.packname, size)
        self.meta['parts'] = list(self.base.meta['parts']); self.emitted = True
        return self

    def yoke(self, y, n=40, rows=12):
        b, T = self.b, self.T
        f, s, bk = (y, y, y) if np.isscalar(y) else y
        low = T.neckline(f, s, bk)
        hi_y = b.chin + 0.01
        # top ring tucks inside the head's neck
        P, N, W = self.fp.neck_ring(self.nw)
        m = neck_yoke(b, P, N, low, rows, T, W)
        # match the head's shading at the seam
        ao0 = self.fp.h.m.a['ao'][self.fp.h.bottom]; k = len(P); R = rows + 1
        t = np.linspace(0, 1, R); A0 = np.concatenate([np.tile(ao0, R), np.full(R, ao0[0])]); tt = np.concatenate([np.repeat(t, k), t])
        m.a['ao'] = lerp(A0, 0.95, sstep(0, 0.5, tt)); m.fill('p1', 0.12)
        return m

    def share(self, name, fn, size=512, **kw):
        """Build a pack shared by several looks (hair, crown...). fn(look) fills it. Returns part names."""
        lk = Look(f'{self.name}:{name}', self.sk, self.b.H, dict(self.meta)); lk.meta['parts'] = []
        fn(lk)
        for m in lk.meshes(): apply_helpers(self.b, m)
        lk.ao(extra=self.base.meshes())
        self.__dict__.setdefault('shared', {})
        if not PREVIEW: lk.pack(f'{self.packname}_{name}', size, **kw)
        self.shared[name] = (lk.meta['parts'], lk.items, lk.meta.get('colliders'))
        return name

    def use(self, lk, name):
        parts, items, cols = self.shared[name]; lk.meta['parts'] += parts; lk.__dict__.setdefault('borrowed', []).extend(m for _, m, _ in items)
        if cols: lk.meta['colliders'] = lk.meta.get('colliders', []) + [c for c in cols if c not in lk.meta.get('colliders', [])]

    def look(self, lw, **kw):
        import copy
        self._snap = (list(self.sk.names), dict(self.sk.helpers), dict(self.sk.sockets))
        m = dict(self.meta); m.update(kw)
        return Look(f'{self.name}:{lw}', self.sk, self.b.H, m)

    def emit(self, lk, size=1024, **kw):
        emit(self.b, lk, self.base, f"{self.name}_{lk.ref.split(':')[1]}", size, **kw)
        # drop per-look helper bones
        names, hp, so = self._snap; sk = self.sk
        for n in sk.names[len(names):]: del sk.idx[n]; del sk.pos[n]; del sk.parent[n]
        sk.names = names; sk.helpers = hp; sk.sockets = so
