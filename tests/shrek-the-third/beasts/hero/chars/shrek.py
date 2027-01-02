"""Shrek: ogre and human."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from costume import *
from hair import *
from styles import roll
import hairdos as hd

GREEN = '#8a9a2c'


def ogre_head():
    c = Clay(); c.k = 0.03
    # y=0 eye line; crown +0.165; chin -0.255.
    c.loft(silhouette([(-0.50, 0.235, 0.120, -0.330), (-0.40, 0.230, 0.125, -0.320), (-0.33, 0.222, 0.135, -0.305),
                       (-0.27, 0.200, 0.150, -0.285), (-0.22, 0.180, 0.190, -0.265), (-0.170, 0.174, 0.212, -0.245),
                       (-0.120, 0.174, 0.215, -0.230), (-0.070, 0.168, 0.205, -0.220), (-0.02, 0.158, 0.180, -0.212),
                       (0.02, 0.150, 0.172, -0.205), (0.065, 0.141, 0.156, -0.192), (0.105, 0.125, 0.128, -0.170),
                       (0.135, 0.100, 0.093, -0.140), (0.155, 0.066, 0.050, -0.102), (0.165, 0.030, 0.008, -0.060), (0.168, 0.004, -0.022, -0.030)], 2.3))
    c.ell((0, 0.112, -0.024), (0.112, 0.057, 0.128), k=0.02)   # closes the crown, where rays would slip through the loft's tip
    with c.mirror():
        c.ell((0.092, -0.085, 0.150), (0.066, 0.060, 0.062), k=0.045)        # cheek apple
        c.ell((0.112, -0.160, 0.105), (0.060, 0.072, 0.100), k=0.05)         # jowl
        c.tube([(0.020, 0.040, 0.164), (0.064, 0.048, 0.162), (0.110, 0.044, 0.126)], [0.019, 0.024, 0.017], k=0.028)   # brow ridge
        c.ell((0.067, -0.006, 0.200), (0.042, 0.028, 0.040), k=0.024, mode='sub')   # socket
        c.ell((0.070, -0.040, 0.162), (0.036, 0.014, 0.02), k=0.02)
    c.ell((0, 0.030, 0.164), (0.03, 0.03, 0.02), k=0.03)
    c.ell((0, -0.210, 0.190), (0.092, 0.056, 0.068), k=0.04)                # chin
    c.ell((0, -0.140, 0.190), (0.112, 0.062, 0.075), k=0.04)                 # muzzle
    c.ell((0, -0.182, 0.268), (0.055, 0.007, 0.02), k=0.018, mode='sub')
    c.cone((0, 0.030, 0.170), (0, -0.042, 0.230), 0.025, 0.037, k=0.03)     # nose
    c.ell((0, -0.056, 0.247), (0.050, 0.036, 0.041), k=0.018)
    with c.mirror():
        c.ell((0.048, -0.068, 0.228), (0.028, 0.024, 0.031), k=0.010)
        c.ell((0.026, -0.090, 0.254), (0.014, 0.011, 0.015), k=0.008, mode='sub')
        c.tube([(0.078, -0.066, 0.226), (0.104, -0.108, 0.230), (0.116, -0.155, 0.222), (0.110, -0.195, 0.212)], [0.006, 0.010, 0.008, 0.003], k=0.018, mode='sub')
    return c


def ogre_face(sk, origin, res=1.0, scale=1.0):
    c = ogre_head()
    ch = std_chart(c, -0.262, 0.168, 0.18, zc=0.0, neck=-0.33, tilt=22)
    eye = dict(c=(0.067, -0.004, 0.146), r=0.028, yaw=5, up=18, lo=17, w_in=60, w_out=62, tilt=3, thick=0.25, lid_up=44, lid_lo=30, crease=0.8, up_pk=0.45, lo_pk=0.55)
    mouth = dict(y=-0.146, w=0.092, curve=0.006, lip_u=0.009, lip_l=0.020, full_u=0.005, full_l=0.012, reach=(1.35, 0.036, 0.052), depth=0.10, open_h=0.045, roll=0.007, bow=0.05, taper_l=0.6)
    jaw = dict(hinge=(0, -0.06, 0.0), open=16, neck=((0, -0.30, 0.05), (0, 1, 0.5)), neck_w=0.07, corner=0.3)
    h = Head(c, ch, eye, mouth, jaw, res=res, chin=(0, -0.268, 0.17), r_mid=10, c_ew=12, c_side=14, r_top=12)
    r = FaceRig(h, cheek=(0.100, -0.082, 0.200), brow=(0.066, 0.050, 0.182), nose=(0, -0.058, 0.275), browA=1.0, smile=1.0)
    fp = FaceParts(h, r, sk, origin, dict(col=GREEN, col2='#80a02c', col2A=0.5, lip='#85703a', lipA=0.5, blush='#a07a28', blushA=0.5, shadow='#4a4616', socketA=0.32,
                                         lid='#76682a', lidA=0.45, brow='#3e3018', browA=0.6, teeth='#d8cba0', rough=0.52, mottle=0.07, liner='#3a2c14', linerA=0.6), scale)

    def paint(t, Q, L):
        t.mix('#6c7a26', sstep(-0.05, -0.18, L[:, 2]) * 0.4)
        t.mix('#a09a34', falloff(Q, A(0, 0.11, 0.10), 0.12) * 0.3)
        for yy in (0.086, 0.108):
            cr = np.exp(-((L[:, 1] - yy - 0.01 * np.cos(L[:, 0] * 30)) / 0.004) ** 2) * sstep(0.09, 0.03, Q[:, 0]) * (L[:, 2] > 0.05)
            t.h = t.h - cr * 0.0012; t.mul(1 - cr * 0.10)
        t.mix('#2a240c', falloff(Q, A(0.026, -0.088, 0.254), A(0.019, 0.014, 0.024)) * 0.95)
        w = worley(L, 45, 3); t.mix('#64621f', (w[:, 2] > 0.88) * sstep(0.16, 0.05, w[:, 0]) * 0.4)
    fp.brows([(0.020, 0.040), (0.046, 0.047), (0.080, 0.052), (0.114, 0.048)], 0.010, 0.0055, col='#45351a', taper=(0.95, 1.0, 0.55), hairs=40, hairlen=1.2)
    fp.skin(paint)
    fp.teeth(n=10, h=0.021, w=0.066, uneven=0.12, gap=0.02, over=0.25)
    fp.tongue()
    return fp


HK = 1.28
HO = A(0, 2.15 - 0.168 * HK, 0.12)   # head origin


def ogre_ears(fp):
    base = A(0.136, 0.036, -0.03); d = norm((1, 0.28, 0.05))
    e = trumpet_ear(base, d, 0.105, 0.032, 0.019, 0.038, bend=(0, 0.016, 0.04))
    e.a['p1'] = 0.2 + 0.4 * e.a['t']
    fp.ears(e, base, base + d * 0.10, M('skin', GREEN, 0.5, lambda t: (t.mix('#a08a40', t['t'] * 0.4), t.mix('#5a4a1c', t['inner'] * 0.85))))


def neck_weights(y0, y1):
    def f(P, L):
        w = sstep(y0, y1, L[:, 1] + 0.25 * np.clip(L[:, 2], -0.2, 0.3)); return {'head': w, 'neck': (1 - w) * 0.5, 'upperchest': (1 - w) * 0.5}
    return f


def ogre_body():
    J = dict(hips=(0, 0.88, 0), spine=(0, 1.02, 0), chest=(0, 1.22, -0.01), upperchest=(0, 1.40, -0.03), neck=(0, 1.60, -0.02), head=HO + A(0, -0.20, -0.06),
             clavicle=(0.08, 1.58, -0.04), upperarm=(0.42, 1.52, -0.05), forearm=(0.77, 1.52, -0.05), hand=(1.08, 1.52, -0.05),
             thigh=(0.20, 0.82, 0), shin=(0.215, 0.46, 0.02), foot=(0.22, 0.12, -0.02), toe=(0.23, 0.04, 0.14))
    b = Body(2.15, J)
    #        y     rx    front back  cz
    b.trunk([(0.64, 0.10, 0.10, 0.10, 0.0), (0.69, 0.27, 0.22, 0.22, 0.0), (0.80, 0.37, 0.31, 0.28, 0.02), (0.94, 0.42, 0.40, 0.30, 0.03),
             (1.08, 0.44, 0.44, 0.31, 0.03), (1.22, 0.43, 0.41, 0.31, 0.02), (1.36, 0.41, 0.34, 0.30, 0.0), (1.46, 0.395, 0.30, 0.29, -0.02),
             (1.54, 0.365, 0.275, 0.275, -0.02), (1.61, 0.315, 0.25, 0.26, 0.0), (1.67, 0.26, 0.22, 0.23, 0.02), (1.74, 0.18, 0.16, 0.17, 0.03), (1.80, 0.08, 0.08, 0.08, 0.03)])
    b.blob((0.17, 1.36, 0.17), (0.17, 0.12, 0.12), sym=True, k=0.08)
    b.blob((0.16, 0.82, -0.17), (0.17, 0.16, 0.13), sym=True, k=0.08)
    b.blob((0.26, 1.60, -0.08), (0.18, 0.10, 0.16), sym=True, k=0.08, rot=(0, 0, -30))
    neck_graft(b, ogre_head(), HO, HK, top=-0.12, inset=0.006, blend=0.10)
    ua, fa, ha = b['upperarm'], b['forearm'], b['hand']
    b.clay.ell(ua + A(0.05, -0.03, 0), (0.14, 0.11, 0.125), k=0.08, tag='upperarm_l', sym=True)
    b.limb(ua, fa, [0.125, 0.135, 0.125, 0.11], 'upperarm', k=0.05)
    b.limb(fa, ha + A(-0.02, 0, 0), [0.11, 0.122, 0.108, 0.088], 'forearm', k=0.03)
    th, sh, ft = b['thigh'], b['shin'], b['foot']
    b.limb(th + A(0, 0.02, 0), sh, [0.18, 0.16, 0.125], 'thigh', k=0.06)
    b.limb(sh, ft + A(0, 0.02, 0), [0.12, 0.118, 0.092, 0.082], 'shin', k=0.03)
    b.mesh(0.016, 5000)
    std_helpers(b, belly=((0, 1.04, 0.22), (0.36, 0.30, 0.30), 0.035))
    return b


def skin_mat(): return glove_or_skin(GREEN, nail='#b9b48a', palm='#9a9a48', blush='#8a7a28', nailA=0.8)
def body_skin(): return M('skin', GREEN, 0.52, [vary(0.06, 8, '#80a02c', 0.4)], p1=0.1)


def fray(t): t.mix('#a89c80', sstep(0.025, 0.0, t.get('edge', 1)) * 0.5)


def tunic_mat(extra=()):
    return fabric('#cfc6ae', 'cloth', 0.9, v=0.06, extra=[
        vary(0.05, 18, '#bfb391', 0.5, 3),
        folds(0.004, 38, (0.25, 1, 0.1), 4, 1, 0.07, where=lambda t: sstep(0.5, 0.42, np.abs(t.x))),
        folds(0.005, 50, (1, 0.25, 0.2), 4, 2, 0.09, where=lambda t: sstep(0.45, 0.6, np.abs(t.x))),
        stains('#9a8868', 0.30, 5, 0.22, 5), stains('#7a6848', 0.30, 14, 0.10, 8),
        grime(0.55, 0.85, '#7a6648', 0.45),
        seams([lambda t: np.where((t.z > 0.1) & (t.y < 1.45) & (t.y > 0.95), t.x - 0.01, 1.0)], 0.004, 0.002, 0.18, stitch='#a89878'),
        fray, *extra])


def vest_mat():
    return M('croc', '#43301f', 0.6, [vary(0.2, 7, '#2e2117', 0.6, 2), edge_wear('#5e4630', 0.02, 0.5), stains('#241a10', 0.35, 10, 0.3)])


NECK = (1.53, 1.68, 1.71, 0.6)
belt_y = lambda a: 0.915 - 0.075 * np.maximum(np.cos(a), 0) ** 1.5


def tear(P):
    q = np.hypot((P[:, 0] - 0.03) / 0.19, (P[:, 1] - 1.17) / 0.16); a = np.arctan2(P[:, 1] - 1.17, P[:, 0] - 0.03)
    r = 1 + 0.25 * np.abs(np.sin(a * 4.5)) + 0.15 * np.sin(a * 11 + 1)
    return np.where(P[:, 2] > 0.1, (q - r) * 0.16, 1.0)


def ogre_outfit(b, lk, torn=False):
    T = Tailor(b, cz=0.0)
    neck = T.neckline(*NECK)
    tm = tunic_mat()
    tun = garment(b, lambda a: belt_y(a) - 0.02, neck, n=44, rows=(12, 6, 6), tailor=T, gap=lambda t, a: 0.014 - 0.004 * sstep(0.85, 1, t), hang=0.5, thick=0 if torn else 0.008,
                  sleeves=dict(to=0.95, ease=lambda t: 0.006 + 0.022 * t ** 1.5, rows=14, fold=0.005))
    if torn:
                # refine around the tear for a ragged edge
        near = tear(tun.centers()) < 0.06; fine = subdivide(tun.sub(near), 1); rest = tun.sub(~near)
        fine = clip(fine, tear(fine.v)); fine.a['edge'] = np.minimum(fine.a['edge'], np.maximum(tear(fine.v), 0))
        tun = merge([rest, fine]); tun = add_rim(tun, 0.006)
        wound = garment(b, 0.95, 1.42, n=32, rows=(8, 2, 2), tailor=T, gap=0.0, armhole=False, thick=0, hang=0, relax=0)
        wound = clip(wound, 0.08 - tear(wound.v)); wound.fill('p1', 0.1)
        lk.add(wound, body_skin().but(paint=[vary(0.06, 8), lambda t: t.mix('#4a4a18', falloff(t.P, b.front(0.0, 1.07), A(0.02, 0.025, 0.05)))]), name='belly')
    lk.add(tun, tm, name='tunic')
    # skirt of the tunic
    n = 48; a = np.linspace(-np.pi, np.pi, n, endpoint=False); rows = 8; G = np.zeros((rows, n, 3)); prev = 0
    hem = 0.63 - 0.035 * np.maximum(np.cos(a), 0) + 0.010 * np.sin(a * 5 + 1) + 0.006 * np.sin(a * 11)
    for i, t in enumerate(np.linspace(0, 1, rows)):
        y = lerp(belt_y(a) + 0.02, hem, t); rad, C, Dd = T.radius(a, y); rad = np.maximum(rad, prev - 0.004); prev = rad
        rr = rad + 0.016 + 0.03 * t ** 1.3 + (0.010 * np.sin(a * 9 + 0.5) + 0.006 * np.sin(a * 14)) * t
        G[i] = C + Dd * rr[:, None]
    skm = cloth(ring_fix(G, 1), True, 0.008); b.bind(skm, 0); skirt_blend(b, skm, 0.88, 0.62, 0.5)
    lk.add(skm, tm, name='skirt')
    # vest
    vest = garment(b, lambda a: 1.27 - 0.03 * sstep(0, -1, np.cos(a)) + 0.015 * np.cos(a * 2), lambda a: neck(a) - 0.03, n=44, rows=(5, 6, 5), tailor=T, gap=0.032, hang=0.6, thick=0.014,
                   opening=lambda t: 0.10 + 0.16 * sstep(0.40, 0.0, t) + 0.30 * sstep(0.45, 1.0, t), armhole=3)
    vest.a['duv'] = np.stack([np.arctan2(vest.v[:, 0], vest.v[:, 2]) * 0.36, vest.v[:, 1] + vest.v[:, 2] * 0.3], 1) + 0.03 * fbm(vest.v, 5, 2)[:, None]
    if torn: vest = clip(vest, tear(vest.v) + 0.02)
    lk.add(vest, vest_mat(), name='vest')
    lace = M('leather', '#2e2016', 0.6, dens=0.5)
    c0 = b.front(0, 1.40) + A(0, 0, 0.055)
    L = [sphere(c0, 0.014, 8, 4)]
    for s in (1, -1):
        L.append(sweep(curve([c0 + A(s * 0.07, 0.012, -0.02), c0 + A(s * 0.03, 0, 0.0), c0], 5), 0.007, 5, capn=1))
        L.append(sweep(curve([c0, c0 + A(s * 0.05, 0.02, 0.012), c0 + A(s * 0.055, -0.02, 0.014), c0], 9), 0.006, 5, capn=1))
        L.append(sweep(curve([c0, c0 + A(s * 0.02, -0.05, 0.02), c0 + A(s * 0.035, -0.10, 0.04)], 6), 0.006, 5, capn=1))
    lk.add(merge(L), lace, 'upperchest')
    # belt
    R = T.at(a, belt_y(a), 0.024); belt = band(R, 0.064, 0.018); b.bind(belt, 6); skirt_blend(b, belt, 0.88, 0.62, 0.5)
    lk.add(belt, leather('#5c3a22', 0.55), name='belt')
    # legs and boots
    th, sh, ft = b['thigh'], b['shin'], b['foot']
    path = np.array([lerp(th + A(0, -0.02, 0), sh, t) for t in np.linspace(0, 1, 7)] + [lerp(sh, ft, t) for t in np.linspace(0.15, 0.85, 6)])
    G = limb_grid(b.clay, path, 16, 0.008, 0.3, up=(0, 0, 1), cap_r=0.2, rfun=lambda t, an, r: r + 0.004 * np.sin(t * 40 + an * 2) * np.exp(-((t - 0.55) / 0.15) ** 2))
    leg = limb_mesh(G, 0); b.bind(leg, 2)
    lk.add(leg, fabric('#5e4630', 'cloth', 0.9, extra=[plaid('#3a2a1c', '#6e5a40', 0.06, 0.35), folds(0.004, 60, (0, 1, 0.3), 3, 3, 0.12, where=lambda t: gauss(t.y - 0.45, 0.12) + gauss(t.y - 0.27, 0.06)), grime(0.15, 0.4, '#3a2c1c', 0.5)]), sym=True, name='legs')
    bt = boot(b, top=0.21, toe=0.25, w=0.10, h=0.10, shaft=0.112, gap=0.018, tris=700, sole=0.02)
    lk.add(bt, leather('#3e2c20', 0.6, extra=[lambda t: t.mix('#1c140e', t['sole']), folds(0.003, 90, (0, 1, 0.5), 3, 1, 0.1), grime(0.0, 0.12, '#6a5a44', 0.4)]), sym=True, name='boot')


def build_ogre(looks):
    b = ogre_body(); sk = b.sk
    fp = ogre_face(sk, HO, scale=HK).place(); ogre_ears(fp)
    hm, hi = hand(b, L=0.33, W=0.235, T=0.11, nf=3, flen=0.85, fr=1.02, tip=0.95, spread=1.8, tris=1300, wrist=0.08, curl=0.12, thumb=1.05)
    std_sockets(b, hi['grip'], fp.W((0, 0.168, -0.02)), fp.W(fp.h.mouth_c))
    base = Look('shrek:base', sk, 2.15); nw = neck_weights(-0.34, -0.17)
    T = Tailor(b, cz=0.0); nk = T.neckline(*NECK)
    yk = neck_skin(b, fp, lambda a: nk(a) - 0.08, T.neckline(1.62, 1.76, 1.76), nw, 10, 40, T, 0.03)
    base.add_face(fp, nw); base.add(yk, body_skin(), name='yoke'); base.add(hm, skin_mat(), sym=True, name='hand')
    emit_base(base, 'shrek')
    meta = dict(parts=base.meta['parts'], eyes=fp.eye_def(iris='#5a2c16', iris2='#8a5426', size=0.56, pupil=0.3, sclera='#d6ccb8'), sss='#d8a040',
                body=measure(b, faceSize=0.62, armDown=68), ears=dict(down=[0, 0, -0.35], back=[0, 0.5, -0.1]), jawRad=0.28)
    for lw in looks:
        lk = Look('shrek:' + lw, sk, 2.15, meta)
        if lw == 'hazmat':
            lk.meta['parts'] = lk.meta['parts'] + ['shrek_ogre/body']; hazmat(b, lk, fp, sk)
            emit(b, lk, base, 'shrek_' + lw, 512, **lk.ex); continue
        ogre_outfit(b, lk, torn=lw == 'torn')
        emit(b, lk, base, 'shrek_' + lw)


# ====================================================================== hazmat
def hazmat(b, lk, fp, sk):
    """A worker's tiny white suit stretched over Shrek's head, its legs dangling down his chest."""
    cl = Clay(); cl.k = 0.05
    cl.loft(silhouette([(-0.42, 0.25, 0.36, -0.36, 2.6), (-0.30, 0.245, 0.34, -0.33, 2.6), (-0.18, 0.225, 0.325, -0.30, 2.6), (-0.06, 0.215, 0.325, -0.27, 2.6),
                        (0.05, 0.205, 0.25, -0.25, 2.8), (0.13, 0.19, 0.19, -0.21, 3.0), (0.185, 0.16, 0.13, -0.16, 3.0), (0.205, 0.10, 0.06, -0.10, 2.6), (0.21, 0.01, -0.01, -0.03, 2.0)]), k=0.03)
    cl.ell((0, -0.06, 0.27), (0.09, 0.07, 0.07), k=0.06)
    cl.folds(0.006, 40, (0.3, 1, 0.2), 3, 6)
    # window: an octagon over the eyes
    wy, ww, wh = -0.005, 0.135, 0.062
    oct_ = lambda s: np.array([(ww, wh * 0.45), (ww * 0.7, wh), (-ww * 0.7, wh), (-ww, wh * 0.45), (-ww, -wh * 0.45), (-ww * 0.7, -wh), (ww * 0.7, -wh), (ww, -wh * 0.45)]) * s
    O = oct_(1.0)
    m = cl.mesh(0.008, tris=5000)
    def inside(P):
        q = np.abs(P[:, :2] - A(0, wy)); return np.maximum(np.maximum(q[:, 0] - ww, q[:, 1] - wh), (q[:, 0] - ww * 0.7) * (wh * 0.55) / (ww * 0.3) + q[:, 1] - wh) * 1.0
    f = np.where(m.v[:, 2] > 0.05, inside(m.v), 1.0)
    m = clip(m, np.minimum(f, m.v[:, 1] + 0.40))
    m = add_rim(m, 0.008)
    suit = fabric('#d6d2c6', 'cloth', 0.7, extra=[folds(0.006, 50, (0.4, 1, 0.3), 4, 2, 0.08), stains('#a8a090', 0.3, 6, 0.3), seams([lambda t: t['lp'][:, 0]], 0.004, 0.002, 0.15)])
    def front(Q, off=0.0):
        P = cl.hit(np.c_[Q[:, 0], Q[:, 1] + wy, np.full(len(Q), 1.0)], np.tile([0, 0, -1.], (len(Q), 1)), 2); return P + A(0, 0, off)
    ring = resample(np.vstack([O, O[:1]]), 41)[:-1]
    frame_ = band(front(ring, 0.004), 0.026, 0.012, out=norm(np.c_[ring * 1.5, np.full(len(ring), 0.3)]))
    rivets = merge([sphere(p, 0.006, 6, 4) for p in front(oct_(1.08), 0.016)])
    G = np.array([front(ring * s, 0.004 + 0.02 * (1 - s)) for s in (0.02, 0.4, 0.75, 1.0)])
    lens = grid(G, close_u=True); lens.a['g'] = np.clip((lens.v[:, :2] - A(-ww, wy - wh)) / A(2 * ww, 2 * wh), 0, 1)
    if lens.n[:, 2].mean() < 0: lens.flip()
    W_ = lambda x: to_world(fp, x)
    def weigh(x):
        L = x.a['lp']; w = sstep(-0.42, -0.22, L[:, 1]); sk.blend(x, {'head': w, 'upperchest': 1 - w}); x.meta['nohelp'] = True; return x
    lk.add(weigh(W_(m)), suit, name='suit')
    lk.add(W_(merge([frame_, rivets])), metal('#5a5c58', 0.4), 'head', name='visor')
    clear_part(lk, W_(lens), 'glass', 'head', color='#58c040', opacity=0.45)
    # empty blue sleeves sticking out sideways, empty legs down the chest
    blue = fabric('#2c4a8a', 'cloth', 0.6, extra=[folds(0.004, 80, (1, 0.3, 0.2), 3, 1, 0.12)])
    for s in (1, -1):
        X = A(s, 1, 1); P = curve(np.array([(0.17, 0.08, 0.0), (0.27, 0.07, 0.02), (0.36, 0.0, 0.05), (0.42, -0.10, 0.08)]) * X, 10)
        t = np.linspace(0, 1, 10); sl = sweep(P, np.stack([0.05 - 0.012 * t, 0.035 - 0.012 * t], 1) * (1 + 0.08 * np.sin(t * 20))[:, None], 10, capn=1)
        gl = sphere(P[-1] + norm(P[-1] - P[-3]) * 0.03, (0.035, 0.05, 0.022), 10, 6)
        a_, g_ = W_(sl), W_(gl); dangle(b, a_, fp.W(P[[1, 5, 9]]), 'head', 'cloth', f'hz{s}_'.replace('-', 'm'), col=0, stiff=1.3)
        lk.add(a_, blue); lk.add(bind_to(b, g_, a_), blue)
        Q = curve(np.array([(0.09, -0.36, 0.33), (0.10, -0.48, 0.36), (0.11, -0.62, 0.40), (0.11, -0.72, 0.42)]) * X, 10)
        Qw = push_out(b.torso, fp.W(Q), 0.05); Qw = smooth_path(Qw, 3)
        leg = sweep(Qw, np.stack([0.075 - 0.02 * t, 0.03 - 0.005 * t], 1), 10, up=(0, 0.3, 1), capn=1)
        boot_ = sphere(Qw[-1] + A(0, -0.04, 0.02), (0.055, 0.07, 0.04), 10, 6)
        dangle(b, leg, Qw[[0, 5, 9]], 'upperchest', 'cloth', f'hl{s}_'.replace('-', 'm'), col=0, stiff=1.5)
        lk.add(leg, fabric('#d6d2c6', 'cloth', 0.7, extra=[folds(0.005, 60, (0.3, 1, 0.2), 3, 3, 0.1)])); lk.add(bind_to(b, boot_, leg), blue)
    lk.meta['ears'] = dict(down=[0, 0, -0.35], back=[0, 0.5, -0.1], tuck=[0, 0.6, -0.3, 0.6])


# ====================================================================== human
SKIN = '#c48a6a'
HAIR, HAIR2 = '#3a2416', '#5c3a24'
LINE = hairline(front=40, temple=37, side=10, back=-42, burn=10)
HEAD = dict(W=0.080, crown=0.100, chin=-0.122, sq=2.5, jsq=2.8, cheekw=1.06, jaw=1.06, chinw=0.60, jawy=-0.094, taper=0.9,
            chinz=0.012, chinr=1.2, chinh=1.3, cleft=1.1, neck=0.072, neckz=-0.004, neckk=0.035, jowl=0.5,
            ex=0.036, er=0.0168, brow=1.7, browy=0.021, cheek=1.4, cheeky=-0.030, cheekx=0.62, hollow=0.2, bone=1.2,
            ny=-0.042, nz=0.023, nw=0.025, ntip=0.015, nbridge=0.012, nroot=0.007, nwing=1.2, nbump=0.001,
            my=-0.073, mw=0.036, muzzle=1.3, muzw=1.15, fold=0.8,
            eye=dict(up=20, lo=17, thick=0.15, tilt=2),
            mouth=dict(lip_u=0.0055, lip_l=0.0095, full_u=0.0025, full_l=0.0045, curve=0.002))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, skin=dict(stubble='#6a4a3a', stubbleA=0.12), brows=dict(w=0.0048, col='#3a2214', arch=0.003), ears=1.1, ear_out=22, hairline_=(LINE, '#3a2416'))


def crop_(fp):
    def build(c, W):
        c.ell((0.0, 0.085, 0.045), (0.07, 0.035, 0.06), k=0.04)
        c.ell((0, 0.07, -0.03), (0.075, 0.05, 0.08), k=0.04)
    W, p = hd.tousled(fp, build, LINE, vol=0.012, n=80, w=0.014, th=0.005, wave=0.025, lift=0.007, keep=0.5, swirl=8)
    # the forelock
    r0 = W.surf(4, W.h_of(52), -0.004)
    for i, dx in enumerate((-0.012, 0.0, 0.012)):
        keys = [r0 + A(dx, 0, -0.02), r0 + A(dx + 0.004, 0.012, 0.02), r0 + A(dx * 1.2 + 0.012, -0.012, 0.045), r0 + A(dx * 0.8 + 0.022, -0.040 + i * 0.004, 0.040)]
        P = clear(curve(keys, 10), [fp.h.clay], 0.006)
        W.lock(P, norm(P - W.S.c), 0.012, 0.005, (0.7, 1.0, 0.15), 6, (0.4, 1.0))
    return W


def powdered(fp):
    def build(c, W):
        c.ell((0, 0.085, 0.0), (0.105, 0.075, 0.125), rot=(-12, 0, 0), k=0.04)
        c.ell((0, 0.10, 0.05), (0.08, 0.06, 0.07), k=0.04)
        c.ell((0.085, 0.03, -0.01), (0.035, 0.06, 0.07), k=0.03, sym=True)
    W, r, _ = hd.swept(fp, build, hd.soft_line(40, 30, 12, -40), vol=0.02, target=(180, -22), plen=0.0, bow=0.0, ramp=6, n=14, w=0.02, th=0.004, clumps=14, amp=0.003, keep=0.8)
    ex = []
    for s in (1, -1):
        for j, (y, x) in enumerate(((0.0, 0.108), (-0.035, 0.104))):
            P = curve([(s * (x - 0.012), y, 0.045), (s * x, y, 0.0), (s * (x - 0.01), y, -0.05), (s * (x - 0.04), y, -0.09)], 12)
            ex.append(roll(P, 0.021, (s, 0, 0), 6, j + s + 1))
    return W, r, ex


def preview(sk, o, k):
    fp = face(sk, o, k); fp.add(crop_(fp).mesh(), hd.wig_mat(HAIR, HAIR2, skin=SKIN)); return fp


def preview_wig(sk, o, k):
    fp = face(sk, o, k); W, r, ex = powdered(fp); fp.add(groom_merge([W.mesh(), *ex]), hd.wig_mat('#c8c8cc', '#e4e4e8')); fp.fs = 0.4; return fp


EYES = dict(preview=dict(iris='#5a2c16', iris2='#8a5426', size=0.6)); EYES['preview_wig'] = EYES['preview']
BODY = dict(H=1.88, head=0.275, hair=0.025, neck=0.085, leg=0.50, sh=0.235, chest=(0.205, 0.145, 0.125), waist=(0.165, 0.12, 0.105), hip=(0.18, 0.12, 0.125),
            pecs=0.015, trap=1.3, arm=0.60, armr=(0.062, 0.052, 0.036), legr=(0.10, 0.066, 0.044), hipx=0.105, stance=0.125, hand=0.215, handw=0.105, handt=0.038, foot=0.22)


def noble_look(o):
    c.use(o.lk, 'hair')
    noble(o, '#6a6a2c', '#7c7a36', '#c8a048', '#d8ccb0', '#5a5a30', '#5a4028', pat=damask('#a89040', 0.07, 0.55, 0.3, coord=body_uv(o.c)))


def baggy(o):
    """Oversized ogre clothes hanging off a human frame."""
    c.use(o.lk, 'hair'); k = o.k; b = o.b
    cream = [vary(0.05, 14, '#bfb391', 0.5, 3), stains('#9a8868', 0.30, 5, 0.22, 5), stains('#7a6848', 0.25, 14, 0.10, 8), fray]
    gath = lambda t: (t.mul(1 - 0.10 * np.sin(np.arctan2(t.x, t.z) * 22 + fbm(t.P, 6) * 3)), setattr(t, 'h', t.h + 0.004 * np.sin(np.arctan2(t.x, t.z) * 22 + fbm(t.P, 6) * 3)))
    nk = o.neck(0.10, -0.01, -0.01)
    o.top(garb(o.c, '#cfc6ae', amt=1.8, extra=[torso_only(gath)] + cream), 0.15, neck=nk, gap=0.02, hang=0.9,
          shape=lambda t, a: (0.035 * np.sin(np.pi * np.clip(t * 1.6, 0, 1)) + 0.008 * np.sin(a * 14) * (1 - t)) * k,
          sleeves=o.sleeve(0.93, lambda t: (0.012 + 0.03 * t + 0.012 * np.sin(t * 18) * (t > 0.4)) * k, fold=0.006, rows=16))
    o.hem(drape_mat('#cfc6ae', amt=1.6, extra=cream + [grime(0.6, 0.85, '#7a6648', 0.4)]), 0.22, 0.42, 0.10, folds=13, famp=0.025, gap=0.03, follow=0.5, n=64, rows=9)
    croc = M('croc', '#43301f', 0.6, [vary(0.2, 7, '#2e2117', 0.6, 2), edge_wear('#5e4630', 0.02, 0.5)])
    v = o.vest(croc, 0.55, neck=o.neck(0.12, -0.02, -0.02), gap=0.035, thick=0.012, opening=lambda t: 0.25 + 0.3 * sstep(0.3, 1.0, t) + 0.15 * sstep(0.4, 0, t), hang=0.8)
    v.a['duv'] = np.stack([np.arctan2(v.v[:, 0], v.v[:, 2]) * 0.3, v.v[:, 1] + v.v[:, 2] * 0.3], 1)
    c0 = b.front(0, o.Y(0.72)) + A(0, 0, 0.06)
    L = [sphere(c0, 0.012, 8, 4)]
    for s in (1, -1):
        L += [sweep(curve([c0 + A(s * 0.08, 0.02, -0.01), c0], 4), 0.006, 5, capn=1), sweep(curve([c0, c0 + A(s * 0.02, -0.06, 0.02), c0 + A(s * 0.03, -0.12, 0.03)], 6), 0.006, 5, capn=1)]
    o.add(merge(L), M('leather', '#2e2016', 0.6), 'upperchest')
    o.belt(leather('#5c3a22', 0.55), 0.2, 0.05, 0.045, tilt=0.03, buckle_=None, th=0.012)
    p = o.T.at(np.array([0.3]), np.array([o.Y(0.2) - 0.03]), 0.065)[0]
    tl = sweep(curve([p, p + A(0.02, -0.12, 0.04), p + A(0.03, -0.26, 0.06)], 8), np.tile([0.022, 0.006], (8, 1)), 6, up=(0, 0, 1), capn=1)
    dangle(o.c, tl, [p, p + A(0.02, -0.12, 0.04), p + A(0.03, -0.26, 0.06)], 'hips', 'cloth', col=0); o.add(tl, leather('#5c3a22', 0.55))
    o.legs(fabric('#6a5230', 'cloth', 0.9, extra=[plaid('#3a2a1c', '#8a7040', 0.09, 0.45), folds(0.006, 40, (0.2, 1, 0.3), 3, 3, 0.12), grime(0.1, 0.4, '#3a2c1c', 0.5)]),
           to=0.93, gap=0.01, ease=lambda t: 0.02 + 0.05 * t, fold=0.006, thick=0.006, rows=16, n=20)
    o.boots('#3e2c20', 0.25, w=0.075, gap=0.03, h=0.10, toe=0.27)


def finery(o):
    """Ill-fitting borrowed finery and a powdered wig."""
    W, r, ex = powdered(c.fp)
    wear_hair(c, o.lk, W, '#c4c4ca', '#e6e6ea', extra=ex, skin=None, depth=0.2)
    path = drape_path(c, r, (0, -0.3, -1), 0.16, 0.03)
    tm, tc = hd.tail(path, 0.028, 10, taper=0.5)
    hair_tail(c, o.lk, path, tm, tc, '#c4c4ca', '#e6e6ea', 'hair', 'queue', ties=[hd.tie(path, 4, 0.026)], tiemat=fabric('#a01820', 'silk'), segs=3)
    o.head(bow(r + A(0, 0.03, -0.03), (0, 0.2, -1), 0.06, 0.8), fabric('#a01820', 'silk'))
    red, gold, cream = '#8a1a1c', '#b08a30', '#d8ccb0'
    uv = body_uv(o.c)
    o.top(garb(o.c, gold, 'silk', '#c09a40', rough=0.5, extra=[braid_trim(cream, '#a89878', 0.014, metal=0, pat='dots')]), 0.1, neck=o.high(), sleeves=o.sleeve(0.78, 0.004))
    o.bare_arms(0.7)
    o.collar(fabric(cream, extra=[dots('#a89878', 0.012, 0.3)]), 0.018, 0.006)
    o.hem(drape_mat(gold, 'silk', rough=0.5), 0.14, 0.12, 0.02, famp=0.005)
    top = o.vest(garb(o.c, red, 'velvet', '#9a2424', 0.8, extra=[braid_trim('#c8a048', w=0.012)]), 0.12, neck=o.neck(0.0), gap=0.016, cut=o.cut(0.93, None, 0.07, shape='scoop'))
    o.hem(drape_mat(red, 'velvet', '#9a2424', extra=[braid_trim('#c8a048', w=0.014, key='hem')]), 0.14, 0.10, 0.03, gap=0.022, famp=0.006)
    o.puff(fabric(red, 'velvet', extra=[stripes(gold, 0.05, 0.3, 0)]), 0.0, 0.26, 0.03, 0.012, pleats=8, n=24)
    o.buttons(top, metal(GOLD), 0.3, 0.8, 5, x=0.05, r=0.011)
    o.legs(fabric('#7a1c1c', 'velvet', extra=[folds(0.003, 50, (0, 1, 0.3), 3, 3, 0.1)]), to=0.55, ease=lambda t: 0.03 * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)), thick=0.005)
    o.legs(fabric('#d8ccb0', 'knit'), frm=0.5, to=0.97, gap=0.002, seat=False, rows=8)
    o.boots('#2a2020', 0.0, point=0.3)


def build_human(looks):
    global c
    c = lead('shrek', MALE, BODY, face, HEAD, SKIN, EYES['preview'], yoke=(0.70, 0.02, 0.85), pack='shrek_h', hand_kw=dict(fr=1.08))
    c.meta['face'] = dict(rest=dict(smileL=0.12, smileR=0.12))
    c.ready()
    if any(l != 'human_wig' for l in looks): c.share('hair', lambda lk: wear_hair(c, lk, crop_(c.fp), HAIR, HAIR2))
    run(c, looks, dict(human=noble_look, human_baggy=baggy, human_wig=finery))


if __name__ == '__main__':
    main({'tunic': build_ogre})
