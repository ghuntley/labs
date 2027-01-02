"""The baby: a MakeHuman infant (CC0) with a rounder head, fuller cheeks and larger eyes, dressed in a
footed onesie and a knotted knit cap. Facial expressions are morph targets.
blender -b --python baby.py"""
import os, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mh import *
from PIL import Image

EX = 'expression/units/caucasian/'
SHAPE = {
    'macrodetails/asian-male-baby': .4, 'macrodetails/caucasian-male-baby': .6,
    'macrodetails/universal-male-baby-averagemuscle-averageweight': .6, 'macrodetails/universal-male-baby-averagemuscle-maxweight': .4,
    'eyes/*-eye-height2-incr': .45, 'eyes/*-eye-bag-decr': .8,
    'mouth/mouth-lowerlip-volume-decr': .7, 'mouth/mouth-upperlip-volume-decr': .3, 'mouth/mouth-scale-horiz-decr': .2, 'mouth/mouth-angles-up': .4,
    'nose/nose-scale-depth-decr': .3, 'nose/nose-nostrils-width-decr': .3,
    'ears/*-ear-scale-decr': .5, 'ears/*-ear-wing-decr': 1.,
    'stomach/stomach-pregnant-incr': .2,
}
MORPHS = {
    'blink': {'eye-*-closure': .8},
    'smile': {'mouth-corner-puller': .4, 'eye-*-slit': .3},
    'open': {'mouth-open': .2},
    'frown': {'eyebrows-*-inner-up': .9, 'mouth-depression': .6},
}
HEADK = 1.2
EYEK = 1.16
SIZEK = 1.12
SKIN = rgb('#e6b8a0'); SUIT = rgb('#a6c8e4'); TRIMC = rgb('#f4f1ea'); CAP = rgb('#f1efe9')

BONES = [('hips', 'pelvis', 'root'), ('spine', 'spine_01', 'hips'), ('chest', 'spine_03', 'spine'), ('neck', 'neck_01', 'chest'), ('head', 'head', 'neck')]
for s, S in (('l', 'L'), ('r', 'R')):
    BONES += [('arm' + S, 'upperarm_' + s, 'chest'), ('fore' + S, 'lowerarm_' + s, 'arm' + S), ('hand' + S, 'hand_' + s, 'fore' + S), ('fing' + S, 'middle_01_' + s, 'hand' + S),
              ('thigh' + S, 'thigh_' + s, 'hips'), ('shin' + S, 'calf_' + s, 'thigh' + S), ('foot' + S, 'foot_' + s, 'shin' + S)]


def owner(b):
    m = {src: n for n, src, _ in BONES}
    if b in m: return m[b]
    S = b[-1].upper()
    if b == 'Root': return 'hips'
    if b == 'spine_02': return 'spine'
    if b.startswith('clavicle'): return 'chest'
    if b.startswith('ball'): return 'foot' + S
    if b.startswith('thumb'): return 'hand' + S
    return 'fing' + S


def soften(h):
    """Irons out the creases of the base face, fills the cheeks and enlarges the eyes. Returns a warp for offsets."""
    e = h.joint('l-eye'); v = h.v.copy(); o = V(0, e[1], e[2]); q = v - o
    ax = np.abs(q[:, 0]); de = np.linalg.norm(np.c_[ax - e[0], q[:, 1], q[:, 2]], axis=1)
    keep = np.clip(smooth(np.maximum.reduce([vmask(h, n) for n in ('lips', 'inside-mouth', 'eyelids', 'ears')]), h.t, 2) * 2, 0, 1)
    keep = np.maximum(keep, 1 - ss(.012, .018, de))
    nose = (1 - ss(.007, .013, ax)) * ss(-.027, -.022, q[:, 1]) * (1 - ss(-.008, 0, q[:, 1])) * ss(.005, .015, q[:, 2])
    keep = np.maximum(keep, nose * .7)
    hw = np.clip(h.w('head') + .5 * h.w('neck_01'), 0, 1)
    sm = smooth(relax(v, h.t, 60), h.t, 8)
    v = v + (sm - v) * (hw * (1 - keep))[:, None]
    q = v - o; ax = np.abs(q[:, 0])
    g = np.exp(-((ax - .03) / .017) ** 2 - ((q[:, 1] + .03) / .017) ** 2) * ss(-.03, 0, q[:, 2]) * hw
    v = v + np.c_[np.sign(q[:, 0]) * .5 * g, 0 * g, g] * .004
    scale = np.ones(len(v))
    for sg, sd in ((1, 'l'), (-1, 'r')):
        c = V(sg * e[0], e[1], e[2]); d = v - c; r = np.linalg.norm(d * [1, 1.25, 1], axis=1)
        k = 1 - ss(.013, .036, r); k[h.groups[f'helper-{sd}-eye']] = 1; k[h.groups[f'joint-{sd}-eye']] = 1; scale += (EYEK - 1) * k
        v = v + d * ((EYEK - 1) * k)[:, None] + V(0, 0, .002) * k[:, None]
    h.v = v
    return scale


def build():
    h = Human(SHAPE)
    ek = soften(h)
    h.v = h.v * SIZEK; h.k *= SIZEK
    # shorter limbs and smaller, chubbier hands
    limbs = {}
    for sd in 'lr':
        limbs['upperarm_' + sd] = (.88, 1.05); limbs['hand_' + sd] = (.8 / .88, 1.0 / 1.05)
        limbs['thigh_' + sd] = (.88, 1.05)
        for f in ('index', 'middle', 'ring', 'pinky'): limbs[f'{f}_01_{sd}'] = (.85, 1.1)
    reshape(h, limbs)
    # a larger head
    hw = np.clip(h.w('head') * 1.6 + .5 * h.w('neck_01'), 0, 1); hc = h.head('head')
    grow = 1 + (HEADK - 1) * hw
    # helpers without weights follow the nearest body vertex
    body_i = h.groups['body']; tree = cKDTree(h.v[body_i])
    z = h.W.sum(1) < .5; grow[z] = grow[body_i[tree.query(h.v[z])[1]]]
    for sd in 'lr': grow[h.groups[f'helper-{sd}-eye']] = HEADK; grow[h.groups[f'joint-{sd}-eye']] = HEADK
    v0 = h.v.copy(); h.v = hc + (v0 - hc) * grow[:, None]
    # curl the fingers a little
    curl = {}
    for s, sg in (('l', 1), ('r', -1)):
        a = h.joint(f'{s}-finger-2-1'); b = h.joint(f'{s}-finger-5-1'); ax = nrm(b - a) * sg
        for f in ('index', 'middle', 'ring', 'pinky'):
            for i in (1, 2, 3): curl[f'{f}_0{i}_{s}'] = axis_angle(ax, -.45)
    D = {k: sum(h.delta(EX + n) * w for n, w in d.items()) * (grow * ek)[:, None] for k, d in MORPHS.items()}
    for k in ('smile', 'frown'): D[k] = smooth(D[k], h.t, 4)
    # closed lids lie flatter than the eyeball they cover
    for sd in 'lr':
        c = h.joint(f'{sd}-eye'); shut = h.v + D['blink']; d = shut - c; moved = ss(.001, .004, np.linalg.norm(D['blink'], axis=1))
        D['blink'] = D['blink'] - np.c_[0 * moved, 0 * moved, np.maximum(d[:, 2], 0) * .18 * moved]
    posed = h.pose(curl)
    off = -np.array([0, h.head('pelvis')[1] - .07, h.head('pelvis')[2]])
    V_ = posed + off

    rig = Rig(); rig.add('root', None, (0, 0, 0))
    for n, src, par in BONES: rig.add(n, par, h.posed(src, h.head(src)) + off)
    W = np.zeros((len(V_), len(rig.names)))
    for i, b in enumerate(h.bones): W[:, rig.i(owner(b))] += h.W[:, i]

    # ---- regions
    eye = h.joint('l-eye') + off
    neck = rig['neck']
    # where the onesie ends: below the collar and before the wrists
    collar = (smooth(h.w('head') + .75 * h.w('neck_01'), h.t, 6) - .5) * .05
    collar = np.where(V_[:, 1] < neck[1] - .06, -1, collar)
    cuff = np.full(len(V_), -1.)
    for S in 'LR':
        a, b = rig['fore' + S], rig['hand' + S]; d = nrm(b - a); on = W[:, [rig.i(k + S) for k in ('fore', 'hand', 'fing')]].sum(1) > .5
        cuff = np.where(on, (V_ - b) @ d + .004, cuff)
    bare = np.maximum(collar, cuff)          # > 0 on bare skin

    T, TU = h.t, h.tu
    n0 = vnormals(V_, T)
    # soft shading over the cheeks and brow
    detail = np.clip(smooth(np.maximum.reduce([vmask(h, n) for n in ('lips', 'inside-mouth', 'eyelids', 'ears')]), T, 2) * 2, 0, 1)
    soft = (W[:, rig.i('head')] * (1 - detail))[:, None]
    n0 = nrm(n0 + (nrm(smooth(n0, T, 12)) - n0) * soft * .8)

    # ---- onesie: the covered body remeshed as one soft, plump garment with rounded booties
    feet = np.clip(W[:, rig.i('footL')] + W[:, rig.i('footR')], 0, 1)
    cov = (bare[T] < .006).all(1) & (feet[T] < .5).all(1); Tc = T[cov]
    used = np.unique(Tc)
    # close the openings so the field has an inside
    E = np.concatenate([Tc[:, [0, 1]], Tc[:, [1, 2]], Tc[:, [2, 0]]]); Es = np.sort(E, 1)
    _, inv, cnt = np.unique(Es, axis=0, return_inverse=True, return_counts=True); rimE = E[cnt[inv.ravel()] == 1]
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    _, lab = cg.connected_components(sp.coo_matrix((np.ones(len(rimE)), (rimE[:, 0], rimE[:, 1])), (len(V_), len(V_))), directed=False)
    cverts = [V_]; caps = []; nxt = len(V_)
    for L_ in np.unique(lab[rimE[:, 0]]):
        e_ = rimE[lab[rimE[:, 0]] == L_]; cverts.append(V_[np.unique(e_)].mean(0, keepdims=True)); caps.append(np.c_[e_[:, 1], e_[:, 0], np.full(len(e_), nxt)]); nxt += 1
    F = Field.from_mesh(np.vstack(cverts), np.vstack([Tc, *caps]), .003, pad=.04, band=.02)
    redistance(F, far=.06)
    hips = rig['hips']
    tree_b = cKDTree(V_[used])
    def pad(P, Dd):
        q = P.reshape(-1, 3); _, i = tree_b.query(q); hem = bare[used[i]]
        seat = np.exp(-(((q - (hips + [0, -.02, -.01])) / [.1, .07, .09]) ** 2).sum(1))
        tummy = np.exp(-(((q - (hips + [0, .06, .06])) / [.08, .07, .08]) ** 2).sum(1))
        th = .003 + (.007 + .014 * seat + .008 * tummy) * ss(0, -.02, hem)
        return (Dd.ravel() - th).reshape(Dd.shape)
    F.edit(pad)
    F.D = ndimage.gaussian_filter(F.D, 1.6)
    sc = Sculpt()
    for S_, sd in (('L', 'l'), ('R', 'r')):
        an, toe = rig['foot' + S_], h.joint(f'{sd}-foot-2') + off
        sc.limb(an + (toe - an) * .15 + [0, -.004, 0], an + (toe - an) * .9 + [0, .004, 0], .025, .024, .015)
    F.apply(sc)
    dv, TC = F.mesh(); dv, TC = largest(dv, TC); dv = relax(dv, TC, 4)
    dv, TC = reduce(dv, TC, 7000, sym=False)
    dn = vnormals(dv, TC)
    cw = smooth(transfer(V_[body_i], W[body_i], dv, 8), TC, 6)
    srcC, TC, uvC = unwrap(dv, TC, 70, .01); cvd, cnd = dv[srcC], dn[srcC]
    _, near = tree_b.query(cvd); srcC_ = used[near]
    cfeet = np.clip(cw[srcC, rig.i('footL')] + cw[srcC, rig.i('footR')], 0, 1)
    chem = np.where(cfeet > .3, -.05, bare[srcC_])

    # ---- cap
    hv = V_[(W[:, rig.i('head')] > .9)]; hv = hv[np.isin(np.nonzero(W[:, rig.i('head')] > .9)[0], body_i)]
    top = hv[:, 1].max(); ctr = V(0, eye[1] + .012, (hv[:, 2].min() + hv[:, 2].max()) / 2 - .008)
    ear = smooth(vmask(h, 'ears'), T, 3)
    htree = bvh(V_, T[((W[T, rig.i('head')] > .5) & (ear[T] < .05)).all(1)])
    NA, NB = 40, 16; G = np.zeros((NB + 1, NA, 3)); G0 = np.zeros_like(G)
    tilt = rotX(-.32)
    for j in range(NA):
        a = j / NA * 2 * PI
        for i in range(NB + 1):
            t = i / NB; el = lerp(.02, PI / 2 - .02, t)
            d = tilt @ V(math.sin(a) * math.cos(el), math.sin(el), math.cos(a) * math.cos(el))
            hit = htree.ray_cast((ctr + d * .3).tolist(), (-d).tolist())
            r = .3 - hit[3] if hit[0] is not None else np.nan
            G[i, j] = d * r; G0[i, j] = d
    R_ = np.linalg.norm(G, axis=2); dirs = nrm(G0)
    bad = np.isnan(R_)
    if bad.any(): idx = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True); R_ = R_[idx[0], idx[1]]
    R0 = R_.copy(); R_ = ndimage.gaussian_filter(R_, (1.5, 2.5), mode=('nearest', 'wrap')); R_ = ndimage.gaussian_filter(np.maximum(R_, R0), (1, 1.5), mode=('nearest', 'wrap'))
    t = np.linspace(0, 1, NB + 1)[:, None]
    thick = .004 + .0035 * (1 - ss(.18, .22, t)) + .006 * ss(.75, 1, t) ** 2
    G = ctr + dirs * (R_ + thick)[..., None]
    apex = G[-1].mean(0); up = tilt @ V(0, 1, 0)
    knot = Part(); knot.m(Mat(CAP * .97, .9, 0, 'knit'))
    with knot.at(apex - up * .004, R=basis(up)):
        knot.lathe([(.014, -.004), (.007, .004), (.006, .008), (.012, .016), (.01, .023), (0, .026)], 14, smooth=3)

    # ---- texture layout: the base UVs serve skin and cloth; the cap gets a strip below
    keepS = (bare[T] > -.012).any(1)
    srcS, TS, uvS = split_uv(T[keepS], TU[keepS], h.uv)
    skin_img = np.asarray(Image.open(glob.glob(os.path.join(SYS, 'skins/young_asian_female/*.png'))[0]).convert('RGB').resize((1024, 1024), Image.LANCZOS), float) / 255

    S = 1024

    # bake attributes: position, normal, kind (0 skin, 1 cloth, 2 cap), hem distance, base uv
    Gw = np.concatenate([G, G[:, :1]], 1); capT = gridtri(NB + 1, NA + 1); capV = Gw.reshape(-1, 3)
    fn = np.cross(capV[capT[:, 1]] - capV[capT[:, 0]], capV[capT[:, 2]] - capV[capT[:, 0]])
    if (fn * (capV[capT].mean(1) - ctr)).sum() < 0: capT = capT[:, ::-1]
    capN = weld_normals(capV, capT)
    ii, jj = np.meshgrid(np.linspace(0, 1, NB + 1), np.linspace(0, 1, NA + 1), indexing='ij')
    # inner lip of the cap
    lipV = np.vstack([Gw[0], ctr + (Gw[0] - ctr) * .93]); lipT = gridtri(2, NA + 1)
    fnl = np.cross(lipV[lipT[:, 1]] - lipV[lipT[:, 0]], lipV[lipT[:, 2]] - lipV[lipT[:, 0]])
    if (fnl @ up).sum() > 0: lipT = lipT[:, ::-1]

    # atlas: the face gets its own large corner; hands, ears and cloth share the rest; the cap runs along the bottom
    nI, isl = cg.connected_components(sp.coo_matrix((np.ones(len(TS) * 2), (np.r_[TS[:, 0], TS[:, 1]], np.r_[TS[:, 1], TS[:, 2]])), (len(srcS), len(srcS))), directed=False)
    def place(uv_, m, box):
        lo, hi = uv_[m].min(0), uv_[m].max(0); k_ = min((box[2] - box[0]) / (hi - lo)[0], (box[3] - box[1]) / (hi - lo)[1])
        return np.array(box[:2]) + (uv_ - lo) * k_
    order = sorted(range(nI), key=lambda i: -(np.ptp(uvS[isl == i], 0).prod()))
    UVS = uvS.copy(); slot = 0
    for r_, i in enumerate(order):
        m = isl == i
        if r_ == 0: box = (.005, .005, .5, .875)
        else:
            cx, cy = .51 + (slot % 3) * .165, .005 + (slot // 3) * .165; box = (cx, cy, cx + .155, cy + .155); slot += 1
        UVS[m] = place(uvS, m, box)[m]
    rows = (slot + 2) // 3
    UVC = place(uvC, np.ones(len(uvC), bool), (.51, .01 + rows * .165, .995, .875))
    capUV = np.c_[.01 + jj.ravel() * .98, .885 + ii.ravel() * .105]
    lipUV = np.c_[np.r_[jj[0], jj[0]] * .98 + .01, np.full(2 * (NA + 1), .89)]

    allV = np.vstack([V_[srcS], cvd, capV]); allT = np.vstack([TS, TC + len(srcS), capT + len(srcS) + len(srcC)])
    allN = np.vstack([n0[srcS], cnd, capN])
    occT = bvh(allV, allT)
    ao = ao_rays(allV, allN, occT, 16, .06, .001)
    ao[:len(srcS)] = .55 + .45 * smooth(ao[:len(srcS)], TS, 4)
    # lash line: skin touching the eyeball
    lash = np.zeros(len(V_)); eyes = []
    for sg, s in ((1, 'l'), (-1, 'r')):
        e = V_[h.groups[f'helper-{s}-eye']]; c = (e.min(0) + e.max(0)) / 2; r = np.ptp(e, 0)[:2].mean() / 2; eyes.append((sg, c, r))
        d = V_ - c; dist = np.linalg.norm(d, axis=1) - r
        lash = np.maximum(lash, (1 - ss(.0005, .0035, dist)) * ss(.2, .6, d[:, 2] / r) * np.where(d[:, 1] > -.001, 1., .3))
    A = np.vstack([np.c_[V_[srcS], n0[srcS], np.zeros(len(srcS)), bare[srcS], uvS, lash[srcS]],
                   np.c_[cvd, cnd, np.ones(len(srcC)), chem, uvC, cfeet],
                   np.c_[capV, capN, np.full(len(capV), 2.), ii.ravel(), jj.ravel(), ii.ravel(), np.zeros(len(capV))]])
    UV = np.vstack([UVS, UVC, capUV])
    # reference skin tone from the cheek
    ref = np.median(skin_img.reshape(-1, 3), 0)
    mask = lambda n: np.asarray(Image.open(os.path.join(DATA, f'textures/mpfb_{n}.jpg')).convert('L').resize((1024, 1024)), float)[..., None] / 255
    LIPS, INSIDE, LIDS = mask('lips'), mask('inside-mouth'), mask('eyelids')

    def paint(a):
        p, n, kind, hem, uv = a[:, :3], a[:, 3:6], a[:, 6], a[:, 7], a[:, 8:10]
        col = np.zeros((len(a), 3)); rough = np.full(len(a), .5); H = np.zeros(len(a))
        m = kind < .5
        if m.any():
            q = p[m]; tex = sample(skin_img, uv[m]); L = tex.mean(1); rel = np.clip(L / ref.mean(), .7, 1.15)
            ax = np.abs(q[:, 0]); face = ss(eye[2] - .03, eye[2], q[:, 2]) * (q[:, 1] > neck[1] - .02)
            g = lambda cx, cy, sx, sy: np.exp(-((ax - cx * SIZEK) / (sx * SIZEK)) ** 2 - ((q[:, 1] - eye[1] - (cy - eye[1]) * SIZEK) / (sy * SIZEK)) ** 2) * face
            cheek = g(.034, eye[1] - .026, .018, .014); nose = g(0, eye[1] - .02, .008, .008)
            c = SKIN * (.9 + .1 * rel)[:, None]
            c = c * (1 + (cheek * .7 + nose * .3)[:, None] * [.01, -.09, -.08])
            lip = sample(LIPS, uv[m])[:, 0]
            c = mixc(c, '#cf8078', lip * .5)
            brow = g(eye[0] / SIZEK + .002, eye[1] + .018 - (ax - eye[0]) ** 2 * 10, .014, .003)
            c = mixc(c, '#7a5a48', brow * .4)
            c = c * (1 - .06 * sample(LIDS, uv[m]))
            c = mixc(c, '#4a3028', ss(.3, .9, a[m, 10]) * .75)
            c = mixc(c, '#9a4a48', sample(INSIDE, uv[m])[:, 0])
            c *= (1 + (fbm(q, 300, 2, 3) - .5) * .05)[:, None]
            col[m] = c; rough[m] = .55 - .15 * lip; H[m] = fbm(q, 900, 2, 4) * .1
        m = (kind > .5) & (kind < 1.5)
        if m.any():
            q, nn, hm = p[m], n[m], hem[m]
            # small scattered stars
            cell = .035; g3 = q / cell; ci = np.floor(g3); f = g3 - ci - .5
            hsh = np.sin(ci @ [12.9898, 78.233, 37.719]) * 43758.5453; hsh -= np.floor(hsh)
            f2 = f - (np.c_[hsh, (hsh * 7) % 1, (hsh * 13) % 1] - .5) * .4
            dot = 1 - ss(.12, .15, np.linalg.norm(f2, axis=1))
            c = mixc(SUIT, TRIMC, dot * .8)
            trim = ss(-.014, -.011, hm); c = mixc(c, TRIMC, trim)
            # placket with snaps down the front
            front = ss(.3, .6, nn[:, 2]) * (q[:, 1] > hips[1] - .03) * (q[:, 1] < neck[1])
            pl = (1 - ss(.007, .009, np.abs(q[:, 0]))) * front; c = mixc(c, SUIT * .93, pl)
            sy = ((q[:, 1] - hips[1]) / .04) % 1 - .5; snap = (1 - ss(.003, .004, np.hypot(q[:, 0], sy * .04))) * front
            c = mixc(c, '#f8f8f8', snap)
            seam = np.exp(-((np.abs(q[:, 0]) - .008) / .0012) ** 2) * front
            c *= (1 - .15 * seam)[:, None]
            knit = np.sin(q[:, 0] * 2500 + q[:, 2] * 2500) * np.sin(q[:, 1] * 2500)
            fold = fbm(q * [1, 2.5, 1], 40, 3, 8)
            c *= (.97 + .06 * fold)[:, None]
            col[m] = c; rough[m] = .9 - .5 * snap; H[m] = fold * 2 + knit * .08 - seam + snap + trim * .5
        m = kind > 1.5
        if m.any():
            u, w = uv[m, 0], uv[m, 1]; rib = np.sin(u * 2 * PI * 90) * .5 + .5; st = np.sin(w * 2 * PI * 40 + rib * 2) * .5 + .5
            band = 1 - ss(.19, .22, w); c = CAP * (.93 + .07 * rib * (.4 + .6 * band))[:, None]
            c = mixc(c, SUIT, (ss(.06, .07, w) * (1 - ss(.1, .11, w))) * .8)
            col[m] = c; rough[m] = .95; H[m] = rib * (.5 + band) + st * .3 + band
        return np.clip(col, 0, 1), rough, H

    bake_maps('baby', UV, allT, A, paint, S, 1.5, 88)

    body = Body('baby', rig)
    aoc = lambda a: np.c_[np.ones((len(a), 3)), .35 + .65 * a]
    i0, i1 = len(srcS), len(srcS) + len(srcC)
    one = lambda n, k: np.c_[np.full(n, k), np.zeros((n, 3))]
    body.add('coat', V_[srcS], n0[srcS], TS, W[srcS], UVS, aoc(ao[:i0]), one(i0, 1.), {k: d[srcS] for k, d in D.items()})
    body.add('coat', cvd, cnd, TC, cw[srcC], UVC, aoc(ao[i0:i1]), one(i1 - i0, 0.))
    body.add('coat', capV, capN, capT, rig.rigid(len(capV), 'head'), capUV, aoc(ao[i1:]), one(len(capV), 0.))
    body.add('coat', lipV, np.tile(-up, (len(lipV), 1)), lipT, rig.rigid(len(lipV), 'head'), lipUV, aoc(np.full(len(lipV), .7)), one(len(lipV), 0.))
    body.part('hard', knot, 'head')
    for sg, c, r in eyes:
        eyeball(body, rig, c, V(0, 0, 1), r * .95, sg)
    eb = body.g['eye']
    for e_ in eb: e_['morph'] = {'blink': np.tile([0, 0, -.006], (len(e_['v']), 1))}
    r3 = lambda p: [round(float(x), 4) for x in p]
    palm = {}
    for s, S_ in (('l', 'L'), ('r', 'R')):
        a, b, w = h.joint(f'{s}-finger-2-1'), h.joint(f'{s}-finger-5-1'), h.joint(f'{s}-hand')
        nn = nrm(np.cross(b - w, a - w)) * (1 if s == 'l' else -1); palm[S_] = r3(nn)
    body.extra = dict(eye=r3((0, eye[1], eye[2])), top=round(float(top), 3), palm=palm, toe=r3(h.joint('l-foot-2') + off - rig['footL']))
    print('eye', eye, 'top', top, 'palm', palm)
    body.save('baby.glb')


if __name__ == '__main__': build()
