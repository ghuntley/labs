"""The baby: a MakeHuman infant (CC0) reshaped into a soft, round-cheeked little one with short plump limbs,
dressed in a footed onesie and a knotted knit cap. Facial expressions are morph targets.
blender -b --python baby.py"""
import os, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mh import *
from PIL import Image

EX = 'expression/units/caucasian/'
SHAPE = {
    'macrodetails/asian-male-baby': .3, 'macrodetails/caucasian-male-baby': .7,
    'macrodetails/universal-male-baby-averagemuscle-averageweight': .4, 'macrodetails/universal-male-baby-averagemuscle-maxweight': .6,
    'eyes/*-eye-height2-incr': .7, 'eyes/*-eye-height1-incr': .35, 'eyes/*-eye-height3-incr': .35, 'eyes/*-eye-trans-out': .45, 'eyes/*-eye-bag-decr': 1.,
    'mouth/mouth-lowerlip-volume-decr': .5, 'mouth/mouth-upperlip-volume-decr': .4, 'mouth/mouth-scale-horiz-decr': .3, 'mouth/mouth-angles-up': .4,
    'nose/nose-scale-depth-decr': .4, 'nose/nose-flaring-decr': .8, 'nose/nose-nostrils-width-decr': .6,
    'ears/*-ear-scale-decr': .6, 'ears/*-ear-wing-decr': 1.,
}
MORPHS = {
    'blink': {'eye-*-closure': .9},
    'smile': {'mouth-corner-puller': .12, 'eye-*-slit': .2},
}
HEADK = 1.24
EYEK = 1.24
SIZEK = 1.12
SKIN = rgb('#eeb394'); SUIT = rgb('#a9cbe6'); TRIMC = rgb('#f6f1e6'); CAP = rgb('#f4eee2')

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


def eyeball_of(h, sd, v=None):
    E = (h.v if v is None else v)[h.groups[f'helper-{sd}-eye']]
    return (E.min(0) + E.max(0)) / 2, np.ptp(E, 0)[:2].mean() / 2


def soften(h):
    """Replaces the creased skin of the base face with one smooth shell, then adds full cheeks, a small
    button nose and larger eyes. Returns a scale for expression offsets and masks of what was kept."""
    e = h.joint('l-eye'); v = h.v.copy(); o = V(0, e[1], e[2]); q = v - o
    isb = np.zeros(len(v), bool); isb[h.groups['body']] = True
    lips, ins, ears = [vmask(h, n) for n in ('lips', 'inside-mouth', 'ears')]
    hw = np.clip(h.w('head') + .5 * h.w('neck_01'), 0, 1)
    ax = np.abs(q[:, 0]); qm = np.c_[ax, q[:, 1:]]
    my = q[lips > .5][:, 1].mean()
    ec, er = eyeball_of(h, 'l'); ec = ec - o
    deye = np.linalg.norm(qm - ec, axis=1)
    rim = (deye < er * 1.1) & isb & (q[:, 2] > .002)
    dr = cKDTree(qm[rim]).query(qm)[0]
    dl = cKDTree(q[lips > .5]).query(q)[0]
    de = cKDTree(q[ears > .5]).query(q)[0]

    # the shell: a low-order fit of radius over direction from the middle of the head
    C = V(0, -.005, -.045); d = q - C; r = np.linalg.norm(d, axis=1); u = d / np.maximum(r, 1e-9)[:, None]
    a, b = np.abs(np.arctan2(u[:, 0], u[:, 2])), np.arcsin(np.clip(u[:, 1], -1, 1))
    X = np.stack([np.ones_like(a), a**2, a**4, b, b**2, b**3, b**4, a**2 * b, a**2 * b**2, a**2 * b**3, a**4 * b], 1)
    nz = (ax < .013) & (q[:, 1] < -.004) & (q[:, 1] > my + .006)
    outw = (vnormals(v, h.t) * u).sum(1)
    fit = isb & (hw > .5) & (ins < .1) & (dr > .006) & (dl > .006) & (de > .006) & ~nz & (a < 1.5) & (b > -.9) & (b < 1.0) & (outw > .5)
    rs = X @ np.linalg.lstsq(X[fit], r[fit], rcond=None)[0]
    K = .95
    face = (1 - ss(1.0, 1.5, a)) * ss(-1.0, -.7, b) * (1 - ss(.8, 1.1, b)) * hw * isb
    inner = isb & ((ins > .1) | ((r < rs - .012) & (face > .1)) | ((deye < er * .97) & (q[:, 2] < .004)))
    # eyes and mouth ride along whole
    eshift = np.median((rs - r)[isb & ~inner & (dr > .002) & (dr < .008)]) * .5
    mshift = np.median((rs - r)[isb & ~inner & (dl > .001) & (dl < .006)]) * K - .0015
    ke = 1 - ss(.001, .016, dr); km = (1 - ss(0, .01, dl)) * .5; kr = 1 - ss(0, .01, de)
    push = (rs - r) * face * K
    push = (push * (1 - km) + mshift * km) * (1 - kr)
    disp = u * (push * (1 - ke))[:, None] + np.array([0, 0, eshift]) * ke[:, None]
    outer = isb & ~inner & (hw > .3)
    disp[inner] = transfer(q[outer], disp[outer], q[inner], 6)
    disp = smooth(disp, h.t, 8)
    disp = disp + (smooth(disp, h.t, 40) - disp) * ((1 - ke) * (1 - km))[:, None]
    v = v + disp
    # iron the nostrils flat; a soft button takes their place
    nzw = (1 - ss(.009, .017, ax)) * ss(my + .005, my + .01, q[:, 1]) * (1 - ss(-.012, -.004, q[:, 1])) * (q[:, 2] > 0) * isb
    d = v - o - C; r1 = np.linalg.norm(d, axis=1)
    v = v + u * ((rs - r1) * nzw)[:, None]
    v = v + (smooth(v, h.t, 40) - v) * nzw[:, None]
    # even out the jaw and the skin around the mouth
    free = hw * isb * ~inner * ss(.002, .012, dr) * ss(.002, .012, dl) * (1 - kr) * ss(-.1, -.07, q[:, 1])
    v = v + (relax(v, h.t, 80) - v) * free[:, None]

    q = v - o; ax = np.abs(q[:, 0])
    front = ss(-.035, -.005, q[:, 2]) * hw
    g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((q[:, 1] - cy) / sy) ** 2) * front
    ch = g(.031, my + .008, .018, .017) * (1 - ke) * .005
    ns = (g(0, my + .018, .007, .0065) + .3 * g(0, my + .027, .006, .01)) * .005
    chin = g(0, my - .014, .013, .009) * .0025
    v = v + np.c_[np.sign(q[:, 0]) * .6 * ch, -.1 * ch, ch + ns + chin]
    # keep the mouth cavity behind the skin
    d = v - o - C; r2 = np.linalg.norm(d, axis=1); lim = rs + push - .006
    cav = inner & (dl > .004) & (deye > er * 1.2) & (r2 > lim) & (face > .1)
    v[cav] = o + C + u[cav] * lim[cav, None]
    # a smaller, softer mouth with the lips gently closed
    lw = (1 - ss(.002, .01, dl)) * isb
    v = v + (smooth(v, h.t, 6) - v) * lw[:, None]
    q = v - o; mk = (1 - ss(.008, .028, np.hypot(q[:, 0] * .8, q[:, 1] - my))) * ss(-.02, .005, q[:, 2])
    v[:, 0] -= q[:, 0] * .15 * mk; v[:, 1] -= (q[:, 1] - my) * .2 * mk
    jaw = np.clip(-h.delta(EX + 'mouth-open')[:, 1] / .025, 0, 1)
    q = v - o; mw = np.abs(q[lips > .5][:, 0]).max(); seam = q[lips > .5][:, 1].mean()
    shut = np.exp(-((q[:, 1] - seam) / .006) ** 2) * (1 - ss(mw * .5, mw * 1.1, np.abs(q[:, 0]))) * ss(-.01, .01, q[:, 2])
    v[:, 1] += (jaw - .3) * .0016 * shut; v[:, 2] += jaw * .001 * shut
    # a shallow mouth, so that it reads rosy and not as a black hole
    q = v - o; lz = q[lips > .5][:, 2].max()
    cav = isb & (ins > .1) & (lips < .5)
    depth = np.maximum(lz - .004 - q[cav, 2], 0); v[cav, 2] += depth - .006 * (1 - np.exp(-depth / .006))
    # a shorter lower face
    q = v - o; v[:, 1] -= np.minimum(q[:, 1] + .008, 0) * .1 * hw * ss(-.09, -.06, q[:, 1])
    for sd in 'lr':
        for gname in (f'helper-{sd}-eye', f'joint-{sd}-eye'): v[h.groups[gname]] += [0, 0, eshift]
    scale = np.ones(len(v))
    for sd in 'lr':
        c, r_ = eyeball_of(h, sd, v); piv = c + [0, 0, r_ * .8]; d = v - piv
        k = 1 - ss(.013, .034, np.linalg.norm((v - c) * [1, 1.2, 1], axis=1)); k[h.groups[f'helper-{sd}-eye']] = 1; k[h.groups[f'joint-{sd}-eye']] = 1
        scale += (EYEK - 1) * k; v = v + d * ((EYEK - 1) * k)[:, None]
    h.v = v
    return scale, dict(eye=1 - ss(.0, .004, dr), lip=1 - ss(0, .004, dl), ear=kr, nose=g(0, my + .018, .008, .007), face=face, inner=inner)


def expressions(h, scale, M):
    """Gentle offsets for each expression. Smiles and frowns are drawn by hand so that they stay soft."""
    D = {k: sum(h.delta(EX + n) * w for n, w in d.items()) * scale[:, None] for k, d in MORPHS.items()}
    e = h.joint('l-eye'); q = h.v - V(0, e[1], e[2]); ax = np.abs(q[:, 0]); sg = np.sign(q[:, 0])
    lips = vmask(h, 'lips') > .5; my = q[lips][:, 1].mean(); mw = ax[lips].max()
    front = ss(-.03, 0, q[:, 2]) * np.clip(h.w('head'), 0, 1)
    g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((q[:, 1] - cy) / sy) ** 2) * front
    # a smile lifts the corners of the mouth and bunches the cheeks
    corner = g(mw, my, .011, .01); ch = g(.03, my + .012, .016, .013) * (1 - M['eye'])
    D['smile'] = smooth(D['smile'], h.t, 6) + np.c_[sg * (.0012 * corner + .001 * ch), .0042 * corner + .0025 * ch, .002 * ch - .001 * corner]
    brow = g(.012, .016, .012, .01) * (1 - .6 * M['eye'])
    D['frown'] = np.c_[0 * ax, -.0035 * corner + .003 * brow, 0 * ax]
    # the mouth opens rounder in the middle
    jaw = np.clip(-h.delta(EX + 'mouth-open')[:, 1] / .025, 0, 1)
    gape = (1 - ss(mw * .25, mw * 1.1, ax)) * np.exp(-(np.minimum(q[:, 1] - my, 0) / .02) ** 2) * front
    D['open'] = np.c_[0 * ax, (.001 - .0055 * jaw) * gape, -.001 * jaw * gape]
    # closed lids lie flatter than the eyeball they cover
    flat = np.zeros(len(q))
    for sd in 'lr':
        c, r = eyeball_of(h, sd); d = h.v + D['blink'] - c; rr = np.hypot(d[:, 0] / 1.2, d[:, 1]) / r
        flat -= .004 * (1 - ss(.3, 1.7, rr)) * ss(-.5 * r, .3 * r, d[:, 2])
    D['blink'][:, 2] += smooth(flat, h.t, 6)
    return D


def build():
    h = Human(SHAPE)
    ek, M = soften(h)
    D = expressions(h, ek, M)
    h.v = h.v * SIZEK; h.k *= SIZEK
    # short limbs and small, chubby hands
    limbs = {}
    for sd in 'lr':
        limbs['upperarm_' + sd] = (.82, 1.05); limbs['hand_' + sd] = (.82 / .82, 1.08 / 1.05)
        limbs['thigh_' + sd] = (.74, 1.05)
        for f in ('index', 'middle', 'ring', 'pinky'): limbs[f'{f}_01_{sd}'] = (.8, 1.15)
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
            for i in (1, 2, 3): curl[f'{f}_0{i}_{s}'] = axis_angle(ax, -.5)
    D = {k: d * (grow * SIZEK)[:, None] for k, d in D.items()}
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
    detail = np.maximum.reduce([M['eye'] * .35, M['lip'] * .4, M['ear'], M['nose'] * .5])
    soft = (np.clip(W[:, rig.i('head')] + W[:, rig.i('neck')], 0, 1) * (1 - detail))[:, None]
    # normals of a smooth dome, so that no crease survives in the shading
    dome = lambda p: nrm((p - (eye * [0, 1, 1] + [0, -.01, -.06])) * [1, .9, 1])
    sn = nrm(nrm(smooth(n0, T, 30)) + dome(V_) * .8 * M['face'][:, None])
    n0 = nrm(n0 + (sn - n0) * soft * .9)
    # lips and the inside of the mouth take the light as the face around them does
    lit = np.maximum.reduce([M['inner'] * 1., M['lip'] * .7, M['eye'] * .7])[:, None]
    n0 = nrm(n0 + (nrm(dome(V_) + [0, .25, .4]) - n0) * lit)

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
    F = Field.from_mesh(np.vstack(cverts), np.vstack([Tc, *caps]), .003, pad=.07, band=.02)
    redistance(F, far=.06)
    hips = rig['hips']
    tree_b = cKDTree(V_[used])
    def pad(P, Dd):
        q = P.reshape(-1, 3); _, i = tree_b.query(q); hem = bare[used[i]]
        seat = np.exp(-(((q - (hips + [0, -.02, -.01])) / [.1, .07, .09]) ** 2).sum(1))
        tummy = np.exp(-(((q - (hips + [0, .06, .06])) / [.08, .07, .08]) ** 2).sum(1))
        th = .003 + (.008 + .014 * seat + .002 * tummy) * ss(0, -.02, hem)
        return (Dd.ravel() - th).reshape(Dd.shape)
    F.edit(pad)
    F.D = ndimage.gaussian_filter(F.D, 1.6)
    sc = Sculpt()
    sc.ball(hips + [0, .05, .025], (.088, .085, .075), .03)      # a round tummy
    sc.ball(hips + [0, -.005, .005], (.085, .06, .07), .03)      # padded seat
    for S_, sd in (('L', 'l'), ('R', 'r')):
        sh, el, wr = rig['arm' + S_], rig['fore' + S_], rig['hand' + S_]
        sc.chain([sh, (sh + el) / 2, el, el + (wr - el) * .4, wr - nrm(wr - el) * .02], [.031, .032, .029, .028, .021], .015, n=3)
        hp, kn, an = rig['thigh' + S_], rig['shin' + S_], rig['foot' + S_]
        out = V(.008 if S_ == 'L' else -.008, 0, 0)
        sc.chain([hp + out, hp + (kn - hp) * .45 + out, kn + out * .5, kn + (an - kn) * .4 + out * .5, an], [.043, .043, .035, .034, .026], .02, n=3)
        toe = h.joint(f'{sd}-foot-2') + off
        sc.limb(an + (toe - an) * .15 + [0, -.006, 0], an + (toe - an) * .8 + [0, .0, 0], .026, .025, .015)
    F.apply(sc)
    dv, TC = F.mesh(); dv, TC = largest(dv, TC); dv = relax(dv, TC, 4)
    dv, TC = reduce(dv, TC, 7000, sym=False)
    dn = vnormals(dv, TC)
    cw = smooth(transfer(V_[body_i], W[body_i], dv, 8), TC, 14)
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
    ao[:len(srcS)] = .7 + .3 * smooth(ao[:len(srcS)], TS, 8)
    # lash line: skin touching the eyeball
    lash = np.zeros(len(V_)); eyes = []
    for sg, s in ((1, 'l'), (-1, 'r')):
        c, r = eyeball_of(h, s, V_); eyes.append((sg, c, r))
        d = V_ - c; dist = np.linalg.norm(d, axis=1) - r
        lash = np.maximum(lash, (1 - ss(.001, .0045, dist)) * ss(.2, .6, d[:, 2] / r) * np.where(d[:, 1] > -.001, 1., .15))
    # where the lips meet
    jaw = np.clip(-h.delta(EX + 'mouth-open')[:, 1] / (.025 * SIZEK), 0, 1); js = smooth(jaw, T, 2)
    meet = (1 - np.abs(js * 2 - 1)) * (vmask(h, 'lips') > .3) * (1 - vmask(h, 'inside-mouth'))
    A = np.vstack([np.c_[V_[srcS], n0[srcS], np.zeros(len(srcS)), bare[srcS], uvS, lash[srcS], meet[srcS]],
                   np.c_[cvd, cnd, np.ones(len(srcC)), chem, uvC, cfeet, np.zeros(len(srcC))],
                   np.c_[capV, capN, np.full(len(capV), 2.), ii.ravel(), jj.ravel(), ii.ravel(), np.zeros((len(capV), 2))]])
    UV = np.vstack([UVS, UVC, capUV])
    # reference skin tone from the cheek
    ref = np.median(skin_img.reshape(-1, 3), 0)
    mask = lambda n: np.asarray(Image.open(os.path.join(DATA, f'textures/mpfb_{n}.jpg')).convert('L').resize((1024, 1024)), float)[..., None] / 255
    LIPS, INSIDE, LIDS = mask('lips'), mask('inside-mouth'), mask('eyelids')
    LIPS = ndimage.gaussian_filter(LIPS, (3, 3, 0))
    lp = V_[vmask(h, 'lips') > .5]; my = lp[:, 1].mean() - eye[1]; mw = np.abs(lp[:, 0]).max()
    ny = V_[np.argmax(M['nose'])][1] - eye[1]

    def spot(q):
        ax = np.abs(q[:, 0]); y = q[:, 1] - eye[1]; face = ss(eye[2] - .04, eye[2], q[:, 2]) * (q[:, 1] > neck[1] - .02)
        return ax, lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((y - cy) / sy) ** 2) * face

    def flush(c, q):
        ax, g = spot(q)
        cheek = g(.043, my + .014, .022, .018); nose = g(0, ny, .01, .009); chin = g(0, my - .02, .014, .008)
        c = mixc(c, '#ee8a78', np.clip(cheek * .55 + nose * .25 + chin * .15, 0, 1))
        bx = ax - eye[0] - .002
        return mixc(c, '#9a6a50', g(eye[0] + .002, .021 - bx ** 2 * 14, .013, .0028) * .35)

    def paint(a):
        p, n, kind, hem, uv = a[:, :3], a[:, 3:6], a[:, 6], a[:, 7], a[:, 8:10]
        col = np.zeros((len(a), 3)); rough = np.full(len(a), .5); H = np.zeros(len(a))
        m = kind < .5
        if m.any():
            q = p[m]; tex = sample(skin_img, uv[m]); L = tex.mean(1); rel = np.clip(L / ref.mean(), .7, 1.15)
            ax = np.abs(q[:, 0]); y = q[:, 1] - eye[1]; face = ss(eye[2] - .04, eye[2], q[:, 2]) * (q[:, 1] > neck[1] - .02)
            g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((y - cy) / sy) ** 2) * face
            c = flush(SKIN * (.94 + .06 * rel)[:, None], q)
            # faint nostrils under the button
            c = mixc(c, '#b06a58', g(.0045, ny - .0075, .0022, .0016) * .45)
            # a small painted mouth, narrower than the modelled lips
            lip = sample(LIPS, uv[m])[:, 0] * (1 - ss(mw * .55, mw, ax))
            c = mixc(c, '#d8706a', np.clip(lip * 1.5, 0, 1) * .7)
            c = mixc(c, '#8a4038', ss(.15, .6, a[m, 11]) * (1 - ss(mw * .6, mw, ax)) * .55)
            c = c * (1 - .04 * sample(LIDS, uv[m]))
            c = mixc(c, '#5e382a', ss(.25, .85, a[m, 10]) * .7)
            c = mixc(c, '#b85a58', sample(INSIDE, uv[m])[:, 0])
            c *= (1 + (fbm(q, 300, 2, 3) - .5) * .03)[:, None]
            col[m] = c; rough[m] = .6 - .15 * lip; H[m] = fbm(q, 900, 2, 4) * .06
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
    for e_ in eb: e_['morph'] = {'blink': np.tile([0, 0, -.012], (len(e_['v']), 1))}
    r3 = lambda p: [round(float(x), 4) for x in p]
    palm = {}
    for s, S_ in (('l', 'L'), ('r', 'R')):
        a, b, w = h.joint(f'{s}-finger-2-1'), h.joint(f'{s}-finger-5-1'), h.joint(f'{s}-hand')
        nn = nrm(np.cross(b - w, a - w)) * (1 if s == 'l' else -1); palm[S_] = r3(nn)
    body.extra = dict(eye=r3((0, eye[1], eye[2])), top=round(float(top), 3), palm=palm, toe=r3(h.joint('l-foot-2') + off - rig['footL']))
    print('eye', eye, 'top', top, 'palm', palm)
    body.save('baby.glb')


if __name__ == '__main__': build()
