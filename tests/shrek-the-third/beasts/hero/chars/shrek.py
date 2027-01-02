"""Shrek in every costume."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from props import *
import skin as skinlib

ADAPTED = True
GREEN = '#8f9434'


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
        c.ell((0.067, -0.006, 0.204), (0.042, 0.028, 0.040), k=0.024, mode='sub')   # socket
        c.ell((0.070, -0.040, 0.162), (0.036, 0.014, 0.02), k=0.02)
        c.ell((0.030, 0.052, 0.170), (0.020, 0.026, 0.018), rot=(0, 0, -15), k=0.02)   # corrugator
        c.bump((0.150, 0.030, 0.060), (0.04, 0.05, 0.06), -0.006)                     # temple
    c.ell((0, 0.030, 0.164), (0.03, 0.03, 0.02), k=0.03)
    c.ell((0, -0.210, 0.190), (0.092, 0.056, 0.068), k=0.04)                # chin
    c.ell((0, -0.140, 0.190), (0.112, 0.062, 0.075), k=0.04)                 # muzzle
    c.ell((0, -0.186, 0.268), (0.055, 0.008, 0.02), k=0.02, mode='sub')
    c.cone((0, 0.030, 0.170), (0, -0.042, 0.230), 0.025, 0.037, k=0.03)     # nose
    c.ell((0, -0.056, 0.247), (0.050, 0.036, 0.041), k=0.018)
    with c.mirror():
        c.ell((0.048, -0.068, 0.228), (0.028, 0.024, 0.031), k=0.010)
        c.ell((0.026, -0.090, 0.254), (0.014, 0.011, 0.015), k=0.008, mode='sub')
        c.tube([(0.078, -0.066, 0.226), (0.104, -0.108, 0.230), (0.116, -0.155, 0.222), (0.110, -0.195, 0.212)], [0.005, 0.008, 0.006, 0.003], k=0.02, mode='sub')
    return c


def ogre_face(sk, origin, res=1.0, scale=1.0, makeup=None):
    c = ogre_head()
    ch = std_chart(c, -0.262, 0.168, 0.18, zc=0.0, neck=-0.33, tilt=22)
    eye = dict(c=(0.067, -0.004, 0.148), r=0.029, yaw=5, up=19, lo=17, w_in=60, w_out=62, tilt=3, thick=0.22, lid_up=44, lid_lo=30, crease=0.8, up_pk=0.45, lo_pk=0.55)
    mouth = dict(y=-0.146, w=0.092, curve=0.006, lip_u=0.011, lip_l=0.020, full_u=0.006, full_l=0.011, reach=(1.35, 0.036, 0.052), depth=0.10, open_h=0.045, roll=0.007, bow=0.08, taper_l=0.6)
    jaw = dict(hinge=(0, -0.06, 0.0), open=16, neck=((0, -0.30, 0.05), (0, 1, 0.5)), neck_w=0.07, corner=0.3)
    h = Head(c, ch, eye, mouth, jaw, res=res, chin=(0, -0.268, 0.17), r_mid=10, c_ew=12, c_side=14, r_top=12, post=asym(4, 1.2))
    r = FaceRig(h, cheek=(0.100, -0.082, 0.200), brow=(0.066, 0.050, 0.182), nose=(0, -0.058, 0.275), browA=1.0, smile=1.0)
    fp = FaceParts(h, r, sk, origin, dict(col=GREEN, col2='#849a32', col2A=0.5, lip='#8c7040', lipA=0.5, lipR=0.42, blush='#a87c30', blushA=0.4, shadow='#54461a', socketA=0.22,
                                         lid='#7c6a2c', lidA=0.4, brow='#4a3a1a', browA=0.45, teeth='#d6c8a0', rough=0.5, mottle=0.07, liner='#3a2c14', linerA=0.5, linerLo=0.2,
                                         kind='ogre', look=dict(seed=4, age=0.6, pores=1.1, spots=0.5), uvk=1.0, cavity='#2a0c0a', gum='#9a4a44', tongue='#a8504e', aoF=0.35,
                                         marks=dict(nos=(0.026, -0.090, 0.254), nw=0.072, nt=0.030, chin=-0.26, crown=0.168, W=0.16, fold=0.5)), scale)
    fp.S.update(makeup or {})

    def paint(t, Q, L):
        t.mix('#70782a', sstep(-0.05, -0.18, L[:, 2]) * 0.4)
        t.mix('#a29438', falloff(Q, A(0, 0.11, 0.10), 0.12) * 0.3)
        t.mix('#2a240c', falloff(Q, A(0.026, -0.088, 0.254), A(0.019, 0.014, 0.024)) * 0.95)
    fp.brows([(0.018, 0.038), (0.046, 0.047), (0.080, 0.052), (0.116, 0.047)], 0.010, 0.005, col='#4e3e20', tip='#64502a', taper=(0.95, 1.0, 0.6), style='brow_bushy', tufts=12, hairlen=1.1, asym=0.25)
    fp.skin(paint)
    fp.lashes(length=0.16, col='#2e2412', alpha=0.8)
    fp.teeth(n=12, h=0.024, w=0.070, uneven=0.14, gap=0.03, over=0.25, even=0.6, block=True, stain=0.6, seed=8, low_tip=0.3)
    fp.tongue()
    return fp


HK = 1.28
HO = A(0, 2.15 - 0.168 * HK, 0.12)   # head origin


def ogre_ears(fp):
    base = A(0.136, 0.036, -0.03); d = norm((1, 0.28, 0.05))
    e = trumpet_ear(base, d, 0.105, 0.032, 0.019, 0.038, bend=(0, 0.016, 0.04))
    e.a['p1'] = 0.2 + 0.4 * e.a['t']
    fp.ears(e, base, base + d * 0.10, skinlib.ear(GREEN, '#a8843c', '#5a4a1c', 0.45, 0.85))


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
def body_skin(extra=()): return skinlib.body(GREEN, '#849a32', 1.0, 0.52, 'ogre', 1.5, extra, p1=0.1)


def fray(t): t.mix('#a89c80', sstep(0.025, 0.0, t.get('edge', 1)) * 0.5)


def tunic_mat(extra=()):
    return fabric('#cfc6ae', 'cloth', 0.9, v=0.06, extra=[
        vary(0.05, 18, '#bfb391', 0.5, 3),
        folds(0.004, 38, (0.25, 1, 0.1), 4, 1, 0.07, where=lambda t: sstep(0.5, 0.42, np.abs(t.x))),
        folds(0.005, 50, (1, 0.25, 0.2), 4, 2, 0.09, where=lambda t: sstep(0.45, 0.6, np.abs(t.x))),
        stains('#9a8868', 0.30, 5, 0.22, 5), stains('#7a6848', 0.30, 14, 0.10, 8),
        grime(0.55, 0.85, '#7a6648', 0.45),
        seams([lambda t: np.where((t.z > 0.1) & (t.y < 1.45) & (t.y > 0.95), t.x - 0.01, 1.0)], 0.004, 0.002, 0.18, stitch='#a89878'),
        fray])


def vest_mat():
    return M('croc', '#43301f', 0.6, [vary(0.2, 7, '#2e2117', 0.6, 2), edge_wear('#5e4630', 0.02, 0.5), stains('#241a10', 0.35, 10, 0.3)])


NECK = (1.53, 1.68, 1.71, 0.6)
belt_y = lambda a: 0.915 - 0.075 * np.maximum(np.cos(a), 0) ** 1.5


def ogre_outfit(b, lk):
    T = Tailor(b, cz=0.0)
    neck = T.neckline(*NECK)
    tm = tunic_mat()
    tun = garment(b, lambda a: belt_y(a) - 0.02, neck, n=44, rows=(12, 6, 6), tailor=T, gap=lambda t, a: 0.014 - 0.004 * sstep(0.85, 1, t), hang=0.5, thick=0.008,
                  sleeves=dict(to=0.95, ease=lambda t: 0.006 + 0.022 * t ** 1.5, rows=14, fold=0.005))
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


def reuse(c, lk, name):
    """Wear another look's pack unchanged."""
    parts = c.packs.get(name)
    if parts is None:
        other = c.look(name); TABLE[name](Outfit(c, other)); c.emit(other, **getattr(other, 'ex', {}))
        parts = c.packs[name]
    lk.meta['parts'] += parts[0]; lk.__dict__.setdefault('borrowed', []).extend(parts[1])


def remember(c, name, o):
    c.packs[name] = ([p for p in o.lk.meta['parts'] if p not in c.meta['parts']] or [f'shrek_{name}/body'], o.lk.meshes())


def tunic(o):
    ogre_outfit(o.b, o.lk); remember(o.c, 'tunic', o)


def muddy(o):
    """After the mud slide; the mud itself is the shader layer the costume carries."""
    reuse(o.c, o.lk, 'tunic')


def chained(o):
    reuse(o.c, o.lk, 'tunic'); b, sk = o.b, o.sk; ir = iron()
    fa, ha, sh, ft = b['forearm'], b['hand'], b['shin'], b['foot']
    for s, sf in ((1, '_l'), (-1, '_r')):
        X = A(s, 1, 1); put = lambda m: m if s > 0 else m.mirrored()
        w = lerp(fa, ha, 0.84); cuff, hook = shackle(w, (1, 0, 0), 0.118, (0, 0.5, 0.85))
        o.add(put(cuff), ir, 'forearm' + sf, name='shackle')
        g = norm((0.92, -0.3, 0.1)); P = curve([hook, hook + g * 0.18 + A(0, 0, 0.02), hook + g * 0.36], 8)
        o.add(hang_chain(sk, P * X, 'forearm' + sf, 'ch' + sf + '_'), ir, name='chain')
        f = lerp(sh, ft, 0.62); cuff, hook = shackle(f, (0, 1, 0), 0.122, (1, 0, 0.5))
        o.add(put(cuff), ir, 'shin' + sf, name='shackle')
        P = curve([hook, hook + A(0.06, -0.10, 0.04), A(hook[0] + 0.12, 0.04, hook[2] + 0.12), A(hook[0] + 0.18, 0.03, hook[2] + 0.26)], 10)
        ch = put(chain(P, 0.06)); dangle(sk, ch, P[[0, 4, 9]] * X, 'shin' + sf, 'stiff', 'fc' + sf + '_', col=0); o.add(ch, ir, name='chain')
    # a chain slung round the chest
    a = np.linspace(-np.pi, np.pi, 48, endpoint=False)
    v = 1.58 - 0.14 * np.maximum(np.cos(a), 0) ** 1.5 - 0.06 * np.maximum(-np.cos(a), 0)
    P = o.T.at(a, v, 0.075); ch = chain(P, 0.065, True); b.bind(ch, 0); sk.mixw(ch, 'upperchest', np.full(len(ch.v), 0.6)); ch.meta['norebind'] = True
    o.add(ch, ir, name='chain')
    return dict(size=512)


def feet(o):
    o.both(bare_foot(o.b, 0.25, 0.21), skin_mat(), name='foot')


def bare_legs(o, frm=0.0):
    m = legs(o.c, frm=frm, to=0.99, gap=0.0, n=16, rows=12); m.fill('p1', 0.1); o.both(m, body_skin(), name='legs')


def nightshirt(o):
    c, b, T = o.c, o.b, o.T
    neck = neck_shape(c, 1.27, 1.68, 1.71, wf=0.75, wb=1.2, vfront=1.0)
    # chest showing in the V
    sk_ = neck_skin(b, c.fp, lambda a: np.minimum(neck(a), T.neckline(*NECK)(a)) - 0.08, T.neckline(1.62, 1.76, 1.76), c.nw, 10, 40, T, 0.03)
    o.add(sk_, body_skin(), name='skin')
    uv = body_uv(c); st = lambda co: stripes('#b4a48c', 0.09, 0.45, 0, 0.8, co and (lambda t: co(t)[0]))
    tr = lambda key: braid_trim('#8a6a50', '#5a4030', 0.03, key=key, metal=0, pat='zig')
    mat = garb(c, '#d8ccb4', amt=1.8, rough=0.9, extra=[st(uv), stains('#a89878', 0.2, 5, 0.2, 4), tr('edge')])
    o.top(mat, 0.1, neck=neck, gap=0.012, hang=0.6, thick=0.007, sleeves=o.sleeve(0.80, lambda t: 0.012 + 0.03 * t ** 1.5, fold=0.005, rows=12))
    # worn in bed, so the hem simply follows the legs
    G = skirt_grid(c, o.Y(0.2), 0.36, 0.06, 64, 12, 0.016, 11, 0.02)
    def follow(m):
        b.bind(m, 2); skirt_blend(b, m, 0.92, 0.45, 0.75); m.meta['nohelp'] = True; return m
    skirt(c, o.lk, G, drape_mat('#d8ccb4', amt=1.6, rough=0.9, extra=[st(None), stains('#a89878', 0.2, 5, 0.2, 4), tr('hem')]), rig=follow, inner=0.5)
    # laces across the V
    L = []
    for y, w in ((1.31, 0.05), (1.36, 0.10)):
        p0, p1 = b.front(-w, y, 0.028), b.front(w, y + 0.03, 0.028); mid = b.front(0, y + 0.01, 0.03)
        L += [sweep(curve([p0, mid, p1], 7), 0.006, 5, capn=1), sweep(curve([p0 * A(-1, 1, 1), mid, p1 * A(-1, 1, 1)], 7), 0.006, 5, capn=1)]
    o.add(merge(L), M('leather', '#6a4a30', 0.6), 'upperchest', name='laces')
    bare_legs(o, 0.15); feet(o)


def graduate(o):
    c, b, T, sk = o.c, o.b, o.T, o.sk
    def flesh(t):
        t.mix('#70782a', sstep(0.0, -0.3, t.z) * 0.35); t.mix('#a29438', falloff(t.P, A(0, 1.05, 0.45), A(0.4, 0.35, 0.3)) * 0.35)
        nav = b.front(0, 0.98); d = np.linalg.norm((t.P - nav) / A(0.022, 0.028, 0.08), axis=1); t.mix('#4a4a18', sstep(1.2, 0.4, d)); t.h = t.h - sstep(1.5, 0.3, d) * 0.006
        for s in (1, -1):
            q = b.front(s * 0.2, 1.33); d = np.linalg.norm((t.P - q) / A(0.025, 0.02, 0.08), axis=1); t.mix('#6e6a28', sstep(1.2, 0.6, d) * 0.7); t.h = t.h + sstep(1.0, 0.2, d) * 0.003
        # crease under the chest
        cr = np.exp(-((t.y - (1.25 + 0.25 * (np.abs(t.x) - 0.18) ** 2 * 4)) / 0.012) ** 2) * sstep(0.34, 0.2, np.abs(t.x)) * (t.z > 0.1)
        t.mul(1 - 0.12 * cr); t.h = t.h - cr * 0.003
    skin = body_skin([flesh])
    hi = T.neckline(1.62, 1.76, 1.76)
    body = garment(b, 0.86, hi, n=48, rows=(14, 8, 8), tailor=T, gap=lambda t, a: 0.004 - 0.03 * sstep(0.85, 1, t), hang=0, thick=0, sleeves=dict(to=1.0, ease=0.0, rows=14))
    tmp = Mesh(body.v, np.zeros((0, 3))); sk.blend(tmp, c.nw(body.v, c.fp.L(body.v))); f = (sstep(0.75, 1.0, body.a['along']) * (body.a['part'] == 0))[:, None]
    body.w = (sk.fit(body.w) * (1 - f) + sk.fit(tmp.w) * f).astype(np.float32)
    o.add(body, skin, name='skin')
    # boxers
    co = lambda t: cyl(t, 0, 0, 0.4)
    box_ = fabric('#e8e4dc', 'cloth', 0.85, extra=[hearts('#c03040', 0.09, co), folds(0.004, 50, (0.3, 1, 0.2), 3, 3, 0.08)])
    seat = fitted(b, lambda P: np.minimum(0.93 - 0.04 * sstep(0.1, 0.4, P[:, 2]) - P[:, 1], P[:, 1] - 0.62), 0.012, thick=0, rim=False, smooth=2)
    o.add(seat, box_, name='seat')
    o.both(legs(c, to=0.36, gap=0.014, ease=lambda t: 0.01 + 0.02 * t, thick=0.006, rows=8, n=20), box_, name='shorts')
    a = np.linspace(-np.pi, np.pi, 48, endpoint=False); wb = band(T.at(a, 0.925 - 0.04 * np.maximum(np.cos(a), 0), 0.014), 0.05, 0.012); b.bind(wb, 4)
    o.add(wb, fabric('#4060a0', 'knit'), name='waistband')
    bare_legs(o, 0.25); feet(o)
    # medal on a striped ribbon
    nk = T.neckline(1.36, 1.66, 1.70, 0.8); P = T.at(a, nk(a), 0.012)
    for _ in range(8): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25; P = b.torso.project(P, 0.012, 6, 0.005)
    N = b.torso.n(P, 0.02)
    for _ in range(6): N = norm(N + np.roll(N, 1, 0) + np.roll(N, -1, 0))
    rib = band(P, 0.045, 0.008, out=N); b.bind(rib, 4)
    o.add(rib, fabric('#b02a2a', 'silk', extra=[where(lambda t: sstep(0.05, 0.03, np.abs(t['g'][:, 0] - 0.42)), '#e8e4dc'), where(lambda t: sstep(0.40, 0.38, t['g'][:, 0]), '#2c4aa0')]), name='ribbon')
    i = np.argmin(np.abs(a)); r = 0.075; q = b.front(0, P[i][1] - r * 1.2, 0.02); n = norm(b.torso.n(q[None], 0.02)[0] * A(0, 1, 1) + A(0, 0.1, 0))
    o.on(one('medal', q, r, frame(n)), rib, metal(GOLD, 0.3), name='medal')
    S = Scalp(c.fp.h.clay, (0, 0.0, -0.02), 0.18)
    mortarboard(c, o.lk, S, hairline(34, 32, 30, 24), 0.16)


def royal(o):
    c, b, T = o.c, o.b, o.T
    fp = ogre_face(c.sk, HO, scale=HK, makeup=dict(lip='#9a4040', lipA=0.6, lid='#7a5a8a', lidA=0.6, blush='#b86a58', blushA=0.4))
    o.lk.meta['parts'] = c.reface('court', fp)
    o.lk.__dict__.setdefault('borrowed', []).extend(c.faces['court'].meshes())
    m, bows, hm = court_wig(c.fp, 0.17, -0.05, -0.24, 0.09, 0.44, open_=0.90, rows=11, bows=8, wide=1.12, deep=1.2)
    o.head(m, hm, name='wig'); o.head(bows, fabric('#c8503a', 'silk'), name='bows')
    ruff(c, o.lk, 1.585, 0.10, (0.22, 0.24), (0.58, 0.52), 0.085, 60, tilt=0.06, lift=0.05)

    pur, pur2, lil, gilt = '#4e3a5c', '#7a6684', '#5e4870', '#a88a58'
    uv = body_uv(c); ang = [-1.15, -0.5, 0.5, 1.15, 2.4, -2.4]
    gold = fabric(gilt, 'brocade', 0.45, extra=[quilt(0.025, 0.6)], mask=0.5)
    tr = lambda key='edge', w=0.04: braid_trim(gilt, '#7a5a24', w, key=key, metal=0.6)
    ua = b['upperarm']
    neck = T.neckline(1.56, 1.66, 1.70)
    top_ = o.top(garb(c, pur, 'brocade', '#5a4668', 0.6, pat=(pur2, 0.14, 0.6, 0.2), extra=[bands(gilt, ang, 0.028), sleeves_only(chain_(where(lambda t: 1 + 0 * t.x, lil, 0.8), slashes(gilt, 8, ua, 0.12)))]),
                 0.22, neck=neck, gap=0.014, hang=0.5, sleeves=o.sleeve(0.90, lambda t: 0.01 + 0.07 * np.sin(np.pi * np.clip(t / 0.6, 0, 1)) ** 0.8 + 0.02 * sstep(0.7, 1, t), rows=16, fold=0.003))
    armband(o, gold, 0.60, 0.05, lift=0.006)
    o.cuff(gold, 0.84, 0.10, 0.035, 0.05)
    G, rig = o.hem(drape_mat(pur, 'brocade', '#5a4668', 0.5, pat=(pur2, 0.14, 0.6, 0.2), extra=[bands(gilt, ang, 0.028), tr('edge', 0.05), lining('#3a2648')]), 0.26, 0.36, 0.10, 10, 0.006, 0.6, 56,
                   gap=0.02, a=(0.03, 2 * np.pi - 0.03), closed=False, inner=0.6, rows=9)
    bl = o.belt(gold, 0.25, 0.06, 0.03, buckle_=None, th=0.012)
    p = T.at(np.array([0.0]), np.array([o.Y(0.25)]), 0.06)[0]; g1, g2 = prop('brooch', p, 0.06)
    o.on(g1, bl, metal(GOLD, 0.3)); o.on(g2, bl, M('gem', '#a01828'))
    sh = b['shin']
    o.legs(fabric('#54406a', 'silk', 0.5, extra=[slashes(gilt, 8, sh, 0.14, 'y')]), to=0.52, ease=lambda t: 0.05 * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)), thick=0.006, n=20)
    o.both(legs(c, frm=0.49, to=0.55, gap=0.012, rows=3, thick=0.006), gold, name='garter')
    o.legs(fabric('#c8c0c4', 'knit'), frm=0.5, to=0.97, gap=0.003, seat=False, rows=8)
    ft = b['foot']; o.both(boot(b, top=0.08, toe=0.25, w=0.10, h=0.085, gap=0.012, tris=500, sole=0.02, point=0.2), leather('#3a2448', 0.4, extra=[sole()]), name='shoe')
    o.both(one('buckle', (ft[0], 0.125, ft[2] + 0.15), 0.035, rotm(-50, 0, 0)), metal(GOLD, 0.3), 'foot_l', name='buckle')


TABLE = dict(tunic=tunic, royal=royal, nightshirt=nightshirt, graduate=graduate, chained=chained, muddy=muddy)


def build_ogre(looks):
    b = ogre_body(); sk = b.sk
    fp = ogre_face(sk, HO, scale=HK).place(); ogre_ears(fp)
    hm, hi = hand(b, L=0.33, W=0.235, T=0.11, nf=3, flen=0.85, fr=1.02, tip=0.95, spread=1.8, tris=1300, wrist=0.08, curl=0.12, thumb=1.05)
    std_sockets(b, hi['grip'], fp.W((0, 0.168, -0.02)), fp.W(fp.h.mouth_c))
    base = Look('shrek:base', sk, 2.15); nw = neck_weights(-0.34, -0.17)
    T = Tailor(b, cz=0.0); nk = T.neckline(*NECK)
    yk = neck_skin(b, fp, lambda a: nk(a) - 0.08, T.neckline(1.62, 1.76, 1.76), nw, 10, 40, T, 0.03)
    base.add_face(fp, nw); base.add(yk, body_skin(), name='yoke'); base.add(hm, skin_mat(), sym=True, name='hand')
    emit_base(base, 'shrek', 2048)
    meta = dict(parts=base.meta['parts'], eyes=fp.eye_def(iris='#5c3018', iris2='#94602c', size=0.6, pupil=0.3, sclera='#d4cab6'), sss='#e0a040', skin=skin_params(fp),
                body=measure(b, faceSize=0.62, armDown=68), ears=dict(down=[0, 0, -0.35], back=[0, 0.5, -0.1]), jawRad=0.28)
    c = Dressed('shrek', b, fp, T, base, meta, hm, GREEN, body_skin(), skin_mat(), dict(chest=(0.42, 0.38, 0.30), foot=0.25), fp.W((0, -0.26, 0))[1], 2.15, nw)
    c.packs = {}
    run(c, sorted(looks, key=list(TABLE).index), TABLE)


if __name__ == '__main__':
    main({k: build_ogre for k in TABLE})
