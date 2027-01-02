"""Garment generators: tops, trousers, skirts. Each returns a shell in the fitting pose with panel UVs in metres."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .block import *
from .field import SDF, Rays, sample_surface
from .form import Tube, wrap, TAU
from .sim import drape


def neck_frame(F, P):
    nk = F.nk; r = np.asarray(P) - nk['c']
    return r @ nk['up'], r[..., 0], r @ nk['f']


def neck_seam(F):
    """Height and radius, per angle in the neck frame, where the neck flares into the shoulders."""
    def make():
        nk = F.nk; s = F.s; n = 48; A = np.arange(n) / n * TAU; hs = np.linspace(0.04, -0.08, 61) * s
        D = np.sin(A)[:, None] * [1, 0, 0] + np.cos(A)[:, None] * nk['f']
        O = nk['c'] + nk['up'] * hs[:, None]
        OO = np.repeat(O[:, None], n, 1); DD = np.repeat(D[None], len(hs), 0)
        d, t, _ = F.rays.hit(OO.reshape(-1, 3), DD.reshape(-1, 3)); d = np.where(t < 0, 0.3, d).reshape(len(hs), n)
        r0 = np.minimum(d[5:20].min(0), 0.09 * s)
        flare = d > r0 + 0.012 * s
        i = np.where(flare.any(0), flare.argmax(0), len(hs) - 1)
        H = np.clip(hs[i], -0.025 * s, 0.02 * s); R = r0 + 0.012 * s
        # keep only the low harmonics so the seam is a fair curve
        # one tilted ring: the back sits a little higher than the front in the world, never dipping behind
        H = np.clip(H, -0.02 * s, 0.015 * s)
        M = np.stack([np.ones(n), np.cos(A)], 1)
        fit = lambda y: M @ np.linalg.lstsq(M, y, rcond=None)[0]
        c = np.linalg.lstsq(M, H, rcond=None)[0]; c[1] = np.clip(c[1], -0.012 * s, 0.0)
        return M @ c, fit(R)
    return F.memo('seam', make)


def neckline(F, P, width=0.012, front=0.015, back=0.0, rise=0.0, v=0.0, vw=None, scoop=1.0, ring=False):
    """Field > 0 on the garment side of the neck opening. The opening is the inside of a tilted,
    flaring cylinder around the neck whose floor dips at the front."""
    nk = F.nk; s = F.s; h, x, z = neck_frame(F, P)
    rx = nk['rx'] + width * s; rz = nk['rz'] + width * s
    fr = ss(-0.04 * s, 0.05 * s, z)
    q = np.clip(np.abs(x) / (rx * 1.1), 0, 1)
    drop = lerp(back, front, fr) * s * np.sqrt(np.maximum(1 - q ** 2, 0)) ** scoop
    c = rise * s - drop
    # the wall leans outward going up, so nothing of the jaw or head survives
    lean = np.maximum(h - c, 0) * 0.35 + np.maximum(h - 0.04 * s, 0) * 1.5
    e = (np.sqrt((x / rx) ** 2 + (z / rz) ** 2) - 1) * rx - lean
    k = 0.012 * s
    f = smax(c - h, e, k)
    if ring:
        # collared: follow the measured seam round the base of the neck
        H, R = neck_seam(F); a = np.arctan2(x, z); r = np.hypot(x, z)
        ang = np.linspace(0, TAU, len(H), endpoint=False)
        hs_ = np.interp(a, ang, H, period=TAU) + rise * s - lerp(back, front, fr) * s
        rs_ = np.interp(a, ang, R, period=TAU) + width * s
        e = r - rs_ - np.maximum(h - hs_ - 0.03 * s, 0) * 1.2
        f = smax(hs_ - h, e, 0.015 * s)
    if v > 0:
        w = (vw * s) if vw else rx; d = v * s
        vf = (np.abs(x) - w * np.maximum((h + d) / d, 0)) * 0.8
        vf = np.maximum(vf, -(h + d))
        f = np.minimum(f, np.maximum(vf, -z - 0.0))
    return f


def torso_block(F, ease=0.012, fall=0.25, fit=0.0, top=None, bottom=0.5, flare=0.0, hem=0.9, square=0.0, chest=0.0, smooth_=2.0, under=None, boxy=0.0, span=0.0):
    """Tube describing a tailored torso. ease: metres or curve over reference height.
    fall: how quickly cloth tucks back in below the chest (m per m). fit: 0 hangs straight .. 1 follows the waist."""
    tb = F.torso; t = tb.t; R = tb.R.copy(); s = F.s
    sh = F.J['uaL'][1]; top = top or sh - 0.10 * s
    yr = F.yref(t); e = curve(ease, yr) * s
    if F.minor:
        # loose, unshaped clothing for figures under 18
        e = np.maximum(e, 0.012 * s); fit = min(fit, 0.3); chest = 0.0; smooth_ = max(smooth_, 4.0)
    # remove small anatomy
    R = ndimage.gaussian_filter(R, (smooth_, smooth_ * 0.8), mode=('nearest', 'wrap'))
    R = np.maximum(R, tb.R - 0.004)
    if F.sex < 0.5 and not F.minor and (boxy or fit < 0.5):
        # heavier cloth spans the bust and falls from it instead of following each curve
        band = np.exp(-((t - F.y_chest) / (0.09 * s)) ** 2)[:, None] * np.maximum(np.cos(tb.ang), 0)[None] ** 0.5
        wide = ndimage.gaussian_filter(ndimage.maximum_filter(R, (7, 9), mode=('nearest', 'wrap')), (4, 4), mode=('nearest', 'wrap'))
        R = lerp(R, np.maximum(R, wide), np.clip(band * 1.3, 0, 1))
        fall = fall * 0.6
    H = R + e[:, None]; dy = t[1] - t[0]; i0 = np.searchsorted(t, top)
    if under is not None:
        # ease is measured from the body; inner layers only push the shell out where they need room
        U = np.maximum(under.R - tb.R, 0)
        H = np.maximum(H + 0.2 * U, under.R + np.where(U > 0.002, np.minimum(e[:, None], 0.006), 0))
        R = np.maximum(R, under.R)
    fl = (1 - fit) ; rate = fall + fit * 1.5
    for i in range(i0, 0, -1):
        H[i] = np.maximum(H[i], H[i + 1] - rate * dy)
    # cloth also bridges upward hollows a little (under the seat, above the belly)
    for i in range(np.searchsorted(t, F.L['crotch'][1]), i0): H[i] = np.maximum(H[i], H[i - 1] - (0.5 + fit) * dy)
    if span:
        # loose cloth spans the hollow of the waist: draw each meridian toward the taut line from chest to hip
        a_, b_ = np.searchsorted(t, F.y(hem) - 0.03 * s), i0
        if b_ - a_ > 4:
            seg = H[a_:b_ + 1]; u = np.linspace(0, 1, len(seg))[:, None]
            taut = seg.copy()
            for j in range(seg.shape[1]):
                hull = [0]
                for i in range(1, len(seg)):
                    while len(hull) > 1 and (seg[hull[-1], j] - seg[hull[-2], j]) * (i - hull[-1]) <= (seg[i, j] - seg[hull[-1], j]) * (hull[-1] - hull[-2]): hull.pop()
                    hull.append(i)
                taut[:, j] = np.interp(np.arange(len(seg)), hull, seg[hull, j])
            H[a_:b_ + 1] = lerp(seg, taut, span)
    if boxy:
        # a straight cut: the section between chest and hem approaches the widest it has anywhere
        k = (t > F.y(hem) - 0.05) & (np.arange(len(t)) <= i0)
        if k.any():
            wide = H[k].max(0)
            H[k] = lerp(H[k], wide[None], boxy)
            lo_ = t <= F.y(hem) - 0.05; H[lo_] = np.maximum(H[lo_], lerp(H[lo_], wide[None], boxy))
    if flare:
        H = H + (flare * s * np.clip((F.y(1.08) - t) / max(F.y(1.08) - F.y(hem), 0.05), 0, 1.5) ** 1.2)[:, None]
    if chest: H = H + chest * s * np.exp(-((t - F.y_chest) / (0.08 * s)) ** 2)[:, None] * np.maximum(np.cos(tb.ang), 0)[None]
    if square:
        # boxier section: blend toward a superellipse
        a = tb.ang; wx = (H[:, 18] + H[:, 54]) / 2; zf = H[:, 0]; zb = H[:, 36]
        ca, sa = np.cos(a)[None], np.sin(a)[None]; dz = np.where(ca > 0, zf[:, None], zb[:, None]); p = 2.8
        se = (np.abs(sa / wx[:, None]) ** p + np.abs(ca / dz) ** p) ** (-1 / p)
        H = np.maximum(lerp(H, se, square), R + np.minimum(e[:, None] * 0.5, 0.006))
    # above the chest the block draws back inside the shoulders
    up = np.clip((t - top) / (0.10 * s), 0, 1.5)[:, None]
    H = H - up ** 1.5 * 0.09 * s
    H = ndimage.gaussian_filter(H, (2.0, 1.5), mode=('nearest', 'wrap'))
    return tb.copy(H)


def shell_from(F, vol, field, edge=0.012, relax=4, keep=1):
    """Extract the surface of a volume, trim it by field(P)>0 and remesh evenly."""
    S = vol.sdf if isinstance(vol, Block) else vol
    # trim coarsely in the volume to save work, keeping a margin
    V, T = vol.mesh() if isinstance(vol, Block) else vol.mesh()
    g = G(V, T); f = field(g.V)
    g = g.sub((f[g.T] > -0.04).any(1))
    g = largest(g, keep)
    g = cut(g, field(g.V)); g = largest(g, keep)
    V, T = remesh(g.V, g.T, edge * max(F.s, 0.75))
    g = G(V, T); g = largest(g, keep)
    bnd = np.zeros(len(g.V), bool); bnd[np.unique(boundary_edges(g.T))] = True
    V = g.V.copy(); inner = (~bnd).astype(float)
    for _ in range(relax):
        V = smooth(V, g.A, 1, 0.5, inner); V = np.where(bnd[:, None], V, S.project(V, 0, 1))
    g.V = V
    g.V = settle_boundary(g, field, S)
    return g


def settle_boundary(g, field, S=None, it=6):
    """Slide boundary vertices onto the zero line of the trim field and even them out."""
    V = g.V.copy(); eps = 0.002
    for l in loops(g.T):
        if len(l) < 5: continue
        P = V[l]
        for _ in range(it):
            P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
            f0 = field(P); gr = np.stack([(field(P + d) - f0) / eps for d in np.eye(3) * eps], 1)
            n2 = (gr ** 2).sum(1) + 1e-9
            P = P - gr * np.clip(f0 / n2, -0.01, 0.01)[:, None]
            if S is not None: P = S.project(P, 0, 1)
        V[l] = P
    return V


# ------------------------------------------------------------------ tops
def top(F, hem=0.92, sleeve=1.95, ease=0.014, fall=0.25, fit=0.2, flare=0.0, square=0.2, neck=None, sleeve_ease=0.012, sleeve_r=None,
        sleeve_fit=0.5, shoulder=0.0, pad=0.0, chest=0.0, edge=0.013, hem_curve=None, open_front=None, under=None, extra=None, drop=0.0,
        panels='shirt', armhole=0.0, blend=0.03, yoke=None, body_ease=None, min_gap=None, cuff=None, structure=0.0, boxy=0.0, cinch=None, sleeve_drop=0.0, span=0.0):
    """Upper-body garment. sleeve: end along the arm (0 shoulder, 1 elbow, 2 wrist), or None for sleeveless.
    sleeve_r: radius curve over t in reference metres. open_front: half width of a front opening (number or curve over yr)."""
    s = F.s; neck = neck or {}
    sh = F.J['uaL'][1]
    if F.minor:
        hem = min(hem, 1.0) if hem < 1.05 else hem; sleeve_ease = max(sleeve_ease, 0.010); sleeve_fit = min(sleeve_fit, 0.6)
        if body_ease is not None: body_ease = max(body_ease, 0.008)
        neck = {k: (min(v, 0.04) if k in ('front', 'v') else v) for k, v in neck.items()}
    under = under if under else None
    tb = torso_block(F, ease, fall, fit, flare=flare, hem=hem, square=square, chest=chest, under=under.tube if under else None, boxy=boxy, span=span)
    if cinch:   # (height, depth, width): a drawcord pulls the shell in
        cy_, cd, cw_ = cinch; k_ = np.exp(-((tb.t - F.y(cy_)) / (cw_ * s)) ** 2)[:, None]
        floor_ = (under.tube.R if under else F.torso.R) + 0.006
        tb = tb.copy(np.maximum(tb.R - cd * s * k_, np.minimum(tb.R, floor_)))
    B_ = Block(F)
    e0 = float(np.mean(curve(ease, np.array([1.3, 1.4])))) * s if body_ease is None else body_ease * s
    D = soft_dummy(F, sleeve is not None)
    base = D.G - e0
    if under: base = np.minimum(base, under.sdf(sleeve is not None).G - (min_gap or 0.006))
    ytop = sh - 0.10 * s
    env = B_.tube(tb, F.y(hem) - 0.08, ytop + 0.14 * s)
    vol = smin(base, env, 0.04 * s)
    if pad or shoulder or structure:
        # a tailored shoulder: a flatter line from the neck to a defined shoulder point
        k = max(structure, 1.0 if (pad or shoulder) else 0)
        for g_ in (1, -1):
            j = F.J['uaL'] * [g_, 1, 1]
            # top of the shoulder measured on the body
            def top_at(x, z):
                d, _, q = F.rays.hit(np.array([[x, j[1] + 0.3, z]]), [0, -1, 0]); return q[0, 1]
            r = 0.03 * s
            x0, x1 = g_ * (F.nk['rx'] + 0.05 * s), j[0] + g_ * (0.005 + shoulder) * s
            y0 = top_at(x0, j[2]) + e0 * 0.5; y1 = top_at(j[0], j[2]) + e0 + (0.006 * k + pad) * s
            root = np.array([x0, y0 - r - 0.008, j[2]]); tip = np.array([x1, y1 - r, j[2]])
            vol = smin(vol, B_.cone(root, tip, r, r), 0.025 * s)
            vol = smin(vol, B_.ellipsoid(tip - [g_ * 0.035 * s, 0.0, 0], np.array([0.065 * s, r, 0.06 * s + e0 * 0.5])), 0.035 * s)
    if sleeve is not None:
        for sd in 'LR':
            ro = limb_outer(F, 'arm' + sd); rm = limb_radius(F, 'arm' + sd)
            if under: ro = (lambda t, a=ro, b=under.limb_r('arm' + sd, True): a(t) + np.maximum(b(t) - a(t) - sleeve_ease * s * 0.6, 0))
            def rad(t, ro=ro, rm=rm):
                if sleeve_r is not None: return np.maximum(curve(sleeve_r, t) * s, ro(t) + 0.004)
                r_fit = ro(t) + sleeve_ease * s
                r_hang = np.interp(t, [0.2, 1.0, 2.0], [ro(0.35), ro(0.35) * 0.86, ro(0.35) * 0.72]) + sleeve_ease * s
                r = np.maximum(lerp(r_hang, r_fit, sleeve_fit), r_fit)
                if cuff is not None and sleeve > 1.5: r = lerp(r, np.maximum(ro(t) + cuff * s, 0), ss(sleeve - 0.45, sleeve - 0.12, t))
                return r
            sh_ = limb_offset(F, 'arm' + sd)
            if sleeve_drop:
                # wide sleeves rest on top of the arm and hang below it
                tb_ = F.limb('arm' + sd)
                sh_ = (lambda t, a=sh_, rad=rad, ro=ro, tb_=tb_: a(t) - tb_.dir(t, np.pi / 2) * (np.maximum(rad(t) - ro(t) - 0.006, 0) * sleeve_drop * ss(0.2, 0.8, t))[..., None])
            vol = smin(vol, B_.limb('arm' + sd, 0.15, sleeve + 0.15, rad, n=10, shift=sh_), blend * s)
    if extra is not None: vol = extra(B_, vol)
    B_.G = ndimage.gaussian_filter(vol.astype(np.float32), 1.2)

    def field(P):
        C_arm = arm_side(F, P, drop)
        f = neckline(F, P, **neck)
        onarm = np.zeros(len(P), bool)
        for sd, g_ in (('L', 1), ('R', -1)):
            m = P[:, 0] * g_ > 0
            t, _ = F.limb_t('arm' + sd, P[m]); d = np.linalg.norm(P[m] - F.limb('arm' + sd).centre(t), axis=1)
            oa = (C_arm[m] > -0.02) & (d < 0.2 * s) & (t > -0.1)
            oa &= ~((P[m][:, 1] < sh - 0.2 * s) & (t < 0.5))
            if sleeve is not None and sleeve < 1.2:
                # short sleeves: the flank below the armpit belongs to the body
                side = np.abs(P[m][:, 0]) - tb.r(P[m][:, 1], F.theta(P[m]))
                oa &= ~((P[m][:, 1] < sh - 0.1 * s) & (side < 0.025 * s) & (d > 0.07 * s))
            onarm[m] = oa
            if sleeve is not None:
                fm = f[m]; f[m] = np.where(oa, np.minimum(fm, (sleeve - t) * 0.27 * s), fm)
        if sleeve is None: f = np.minimum(f, -arm_side(F, P, -armhole * s) + np.maximum(sh - 0.16 * s - P[:, 1], 0) * 3)
        yh = F.y(hem) + (hem_curve(F.theta(P)) * s if hem_curve is not None else 0)
        f = np.where(onarm & (sleeve is not None), f, np.minimum(f, P[:, 1] - yh))
        if open_front is not None:
            w = curve(open_front, F.yref(P[:, 1])) * s
            f = smin(f, np.maximum(np.abs(P[:, 0]) - w, F.zc - P[:, 2]), 0.008 * s)
        return f
    g = shell_from(F, B_, field, edge)
    g.meta.update(kind='top', block=B_, tube=tb, field=field, hem=hem, sleeve=sleeve, open=open_front, neck=neck)
    g.W = F.weights(g.V, k=10, sigma=0.02)
    g.W = smooth(g.W, g.A, 8)
    hold_shoulders(F, g, max(structure, 1.0 if (pad or shoulder) else 0.0))
    if panels: panel_top(F, g, panels, drop, yoke)
    return g


def hold_shoulders(F, g, k):
    """A structured shoulder stays with the collarbone instead of rolling down with the arm."""
    if k <= 0: return
    s = F.s; x0, y0 = shoulder_point(F); sh = F.J['uaL']
    own = np.array(F.owner)
    for sd, sg in (('L', 1), ('R', -1)):
        cols = np.where(np.isin(own, ix(ARM[sd])))[0]
        P = g.V * [sg, 1, 1]
        m = ss(x0 + 0.05 * s, x0 - 0.01 * s, P[:, 0]) * ss(sh[1] - 0.02 * s, sh[1] + 0.04 * s, P[:, 1]) * 0.6 * min(k, 1.0)
        take = g.W[:, cols] * m[:, None]
        g.W[:, cols] -= take; g.W[:, B['clav' + sd]] += take.sum(1)
    g.W = smooth(g.W, g.A, 4)


def panel_top(F, g, style='shirt', drop=0.0, yoke=None):
    """Cut UV panels along tailoring seams: fronts, back, sleeves, optional yoke.
    yoke: reference height of a seam across front and back, or ('back', height)."""
    s = F.s; has_sl = g.meta.get('sleeve') is not None
    zc = F.J['uaL'][2]; sh = F.J['uaL'][1]
    back_only = isinstance(yoke, (tuple, list))
    if back_only: yoke = yoke[1]
    side = lambda P: P[:, 2] - zc
    armf = lambda P: _armf(F, P, drop)
    # seams are painted from these fields; UV panels follow them loosely
    # the side seam runs from the armpit down the middle of the flank
    tb = g.meta.get('tube') or F.torso
    mid = tb.C[:, 2] + (tb.R[:, 0] - tb.R[:, tb.n // 2]) / 2
    mid = lerp(ndimage.gaussian_filter1d(mid, 4, mode='nearest'), zc, ss(sh - 0.35 * s, sh - 0.12 * s, tb.t))
    body = lambda P: armf(P) < 0.0
    seams = [('side', lambda P: P[:, 2] - np.interp(P[:, 1], tb.t, mid), lambda P: (P[:, 1] < sh - 0.04 * s) & body(P))]
    if has_sl:
        seams.append(('armhole', armf))
        d = norm(F.J['faL'] - F.J['uaL']); upn = np.array([-d[1], d[0], 0.0])
        if upn[1] < 0: upn = -upn
        rel = lambda P: P * [-1, 1, 1] * (P[:, :1] < 0) + P * (P[:, :1] >= 0) - F.J['uaL']
        seams.append(('sleeve', lambda P: rel(P)[:, 2], lambda P: (rel(P) @ upn < 0) & (armf(P) > 0)))   # underarm seam
    if style in ('shirt', 'jacket', 'coat', 'tee'):
        # shoulder seam from the neck to the shoulder point, a little behind the ridge
        def shoulder(P):
            x0, y0 = shoulder_point(F); k = np.clip((np.abs(P[:, 0]) - F.nk['rx']) / (x0 - F.nk['rx']), 0, 1)
            return P[:, 2] - lerp(F.nk['c'][2] - 0.012 * s, zc, k)
        seams.append(('shoulder', shoulder, lambda P: (P[:, 1] > sh - 0.02 * s) & body(P)))
    if style in ('shirt', 'jacket'): seams.append(('centre', lambda P: P[:, 0] + 0 * P[:, 1], lambda P: (P[:, 2] > zc) & body(P)))
    if style == 'coat': seams.append(('centre', lambda P: P[:, 0] + 0 * P[:, 1]))
    if yoke is not None:
        seams.append(('yoke', lambda P: P[:, 1] - F.y(yoke), lambda P: body(P) & ((P[:, 2] < zc) | (not back_only))))
    g.meta['seams'] = seams
    C = g.V[g.T].mean(1)
    arm = (armf(C) > 0) & has_sl
    front = side(C) > 0; left = C[:, 0] > 0
    lab = np.where(front, 0, 2)
    if style in ('shirt', 'jacket'): lab = np.where(front, np.where(left, 0, 1), 2)
    if style == 'coat': lab = np.where(front, 0, 2) + np.where(left, 0, 1)
    if yoke is not None: lab = lab + np.where((C[:, 1] > F.y(yoke)) & (~front | (not back_only)), 10, 0)
    lab = np.where(arm, np.where(left, 4, 6) + np.where(front, 0, 1), lab)
    up = {i: [0, 1, 0] for i in range(20)}
    for sd, i in (('L', 4), ('R', 6)):
        d = norm(F.J['ua' + sd] - F.J['hand' + sd]); up[i] = d; up[i + 1] = d
    unwrap(g, lab, up); g.meta['panel'] = lab
    return g


def _armf(F, P, drop=0.0):
    """> 0 on the sleeve side of the armhole."""
    return scye(F, P, drop)


def _adopt(g, o):
    g.V, g.T, g.UV, g.slot, g.W, g.va = o.V, o.T, o.UV, o.slot, o.W, o.va


# ------------------------------------------------------------------ trousers
def fork(F, drop=0.015):
    """The parting between trouser legs. Returns (apex height, half width of the cut as f(y), distance field over a grid)."""
    s = F.s; top_ = F.L['crotch'][1] - drop * s; zc = F.J['thL'][2] + 0.005 * s
    w0 = max(0.011 * s, 1.8 * F.sdf.h)
    half = lambda y: w0 + 0.05 * np.maximum(top_ - y, 0)
    def cut_(X, Y, Z, grow=0.0):
        # the rise climbs away from the fork toward front and back
        dz = Z - zc; lift = np.minimum(np.where(dz > 0, 5.0, 3.0) / s * dz ** 2, 0.08 * s)
        r = w0 + grow; c = top_ + lift - r; up = np.maximum(Y - c, 0)
        return np.sqrt(X ** 2 + up ** 2) - r - 0.05 * np.maximum(c - Y, 0)
    return top_, half, cut_


def trousers(F, waist=1.04, length=1.92, ease=0.010, leg_ease=0.012, leg_r=None, fit=0.4, rise=0.0, edge=0.013, under=None, extra=None,
             crotch_drop=0.015, taper=None, front_dip=0.01, panels=True, seat=0.0):
    """Trousers. length along the leg (1 knee, 2 ankle). leg_r: radius curve over t in reference metres."""
    s = F.s; cy = F.L['crotch'][1]; hy = F.J['thL'][1]
    if F.minor: ease = max(ease, 0.010); leg_ease = max(leg_ease, 0.012); fit = min(fit, 0.35); seat = 0.0; length = max(length, 0.8)
    under = under if under else None
    tb = torso_block(F, ease, fall=0.6, fit=0.6, top=F.y(waist) + 0.02, smooth_=3.0, under=under.tube if under else None)
    # below the widest hip the pelvis block tapers into the legs
    R = tb.R.copy(); t = tb.t
    for i in np.where(t < hy)[0]:
        k = ss(hy, cy - 0.02 * s, t[i]); R[i] = R[i] * (1 - 0.35 * k) 
        R[i] -= 0.03 * s * k * np.abs(np.cos(tb.ang)) ** 4
    tb = tb.copy(R)
    B_ = Block(F)
    D = leg_dummy(F)
    vol = D.G - lerp(min(ease, leg_ease) * 0.5, ease * 0.8, ss(cy - 0.1 * s, cy + 0.08 * s, B_.Y)).astype(np.float32) * s
    if under: vol = np.minimum(vol, under.sdf(False).G - 0.006)
    vol = smin(vol, B_.tube(tb, cy - 0.03 * s, F.y(waist) + 0.08), 0.03 * s)
    vol = np.maximum(vol, B_.Y - (F.y(waist) + 0.08))
    for sd, g_ in (('L', 1), ('R', -1)):
        rm = limb_radius(F, 'leg' + sd); r5 = float(rm(0.5)); lt = F.limb('leg' + sd)
        if under: rm = (lambda t, a=rm, b=under.limb_r('leg' + sd): a(t) + np.maximum(b(t) - a(t) - leg_ease * s * 0.5, 0))
        def rad(t, rm=rm, r5=r5):
            base = rm(t) + leg_ease * s
            if leg_r is not None: return np.maximum(curve(leg_r, t) * s, base)
            straight = np.interp(t, [0.15, 0.5, 1.0, 2.0], [r5 * 1.12, r5 * 1.04, r5 * 0.86, r5 * (taper or 0.80)]) + leg_ease * s
            return np.maximum(lerp(straight, base, fit), base)
        # a straight hang line from mid-thigh to ankle, centred on the flesh
        off = limb_offset(F, 'leg' + sd)
        pa, pb = lt.centre(0.5) + off(0.5), lt.centre(1.9) + off(1.9) * [1, 0, 0.6]
        pa = pa + [g_ * 0.004 * s, 0, 0]; pb = pb + [g_ * 0.006 * s, 0, 0]
        line = lambda t, pa=pa, pb=pb, lt=lt: (pa + (pb - pa) * ((np.asarray(t) - 0.5) / 1.4)[..., None]) - lt.centre(t)
        vol = smin(vol, B_.limb('leg' + sd, 0.15, length + 0.12, rad, n=12, shift=line), 0.03 * s)
    if crotch_drop > 0:
        c = np.array([0, cy - crotch_drop * s + 0.05 * s, F.zc - 0.01 * s])
        dep = (F.torso.r(cy + 0.06 * s, 0) + F.torso.r(cy + 0.06 * s, np.pi)) / 2
        c[2] = F.zc + (F.torso.r(cy + 0.06 * s, 0) - F.torso.r(cy + 0.06 * s, np.pi)) / 2
        vol = smin(vol, B_.ellipsoid(c, np.array([F.J['thL'][0], 0.055 * s, dep * 0.75])), 0.035 * s)
    if seat: vol = smin(vol, B_.ellipsoid([0, hy - 0.03 * s, F.zc - 0.05 * s], np.array([0.14, 0.1, 0.07 + seat]) * s), 0.04)
    if extra is not None: vol = extra(B_, vol)
    # part the legs at the fork, however close the thighs stand
    apex, half, cut_ = fork(F, max(crotch_drop, 0.005))
    vol = smax(vol, -cut_(B_.X, B_.Y, B_.Z), 0.03 * s)
    B_.G = vol.astype(np.float32)

    def field(P):
        th = F.theta(P)
        f = F.y(waist) - front_dip * s * np.cos(th) - P[:, 1]
        for sd, g_ in (('L', 1), ('R', -1)):
            m = P[:, 0] * g_ >= 0; t, _ = F.limb_t('leg' + sd, P[m]); f[m] = np.minimum(f[m], (length - t) * 0.44 * s)
        return f
    g = shell_from(F, B_, field, edge)
    # draw the inseams back in, so the thighs nearly meet as they do in worn trousers
    V = g.V.copy(); ax = np.abs(V[:, 0]); w = half(V[:, 1]); reach = F.J['thL'][0]
    k = ss(apex + 0.05 * s, apex - 0.03 * s, V[:, 1])
    pull = (w - 0.0035 * s) * k * np.clip((reach - ax) / (reach - w), 0, 1) ** 1.5
    V[:, 0] -= np.sign(V[:, 0]) * pull
    g.V = V
    g.meta.update(kind='legs', block=B_, tube=tb, field=field, length=length, waist=waist, fork=(apex, cut_))
    # each leg takes its weights from its own side
    W = F.weights(g.V, ['torso', 'legL', 'legR', 'footL', 'footR'], k=10, sigma=0.02)
    own = ss(apex + 0.02 * s, apex - 0.06 * s, g.V[:, 1])[:, None]
    for sd, sg in (('L', 1), ('R', -1)):
        m = g.V[:, 0] * sg > 0
        W[m] = lerp(W[m], F.weights(g.V[m], ['torso', 'leg' + sd, 'foot' + sd], k=10, sigma=0.02), own[m])
    g.W = smooth(W, g.A, 8)
    if panels:
        zc = F.J['thL'][2] - 0.005
        zline = lambda P: P[:, 2] - np.interp(P[:, 1], [F.J['ftL'][1], F.J['shL'][1], F.J['thL'][1]], [F.J['ftL'][2], F.J['shL'][2], zc])
        g.meta['seams'] = [('side', zline), ('centre', lambda P: P[:, 0] + 0 * P[:, 1])]
        C = g.V[g.T].mean(1); lab = np.where(zline(C) > 0, 0, 2) + np.where(C[:, 0] > 0, 0, 1)
        unwrap(g, lab, [0, 1, 0]); g.meta['panel'] = lab
    return g


# ------------------------------------------------------------------ skirts, coat tails, capes
def hang_rings(F, y0, y1, rows, ease=0.02, flare=0.1, fall=0.0, under=None, nth=72, power=1.2):
    """Radii of cloth hanging from y0 down to y1 (metres)."""
    ys = np.linspace(y0, y1, rows); ang = np.arange(nth) / nth * TAU
    tb = F.torso if under is None else under
    R = tb.r(ys[:, None] + 0 * ang, ang[None] + 0 * ys[:, None]) + ease
    for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1] - fall * abs(ys[i] - ys[i - 1]))
    v = np.linspace(0, 1, rows)[:, None]
    return ys, ang, R, v


def gores(g, n):
    """Split the UVs of a wide grid into n side-by-side islands so that they pack well."""
    if n < 2: return
    R, C, closed = g.meta['shape']; cc = C if closed else C - 1
    col = np.tile(np.tile(np.arange(cc), R - 1), 2)
    g.UV = g.UV + np.stack([(col * n // cc) * 20.0, 0 * col], 1)[:, None]


def skirt(F, top=1.08, bottom=0.4, ease=0.015, flare=0.15, gap=0.0, gap_top=0.0, arc=None, edge=0.014, under=None, start=None,
          folds=10, famp=0.0, seed=0, sim=True, bend=0.3, stiff=0.08, hem_curve=None, shape=None, gather=0.0, steps=160, collide=None,
          cols=None, rows=None, power=1.2, pleat=0.0, sdf=None, thick_top=0.0, wave=None, taut=0.0, **kw):
    """Hanging skirt built as a flared grid and draped under gravity.
    gap: half angle of a front opening at the hem. arc: (a0, a1) for a partial skirt or cape.
    start: optional ring of points (function ang->points) the top row is sewn to."""
    s = F.s; y0, y1 = float(F.y(top)), float(F.y(bottom))
    L = y0 - y1; rows = rows or max(6, int(L / (edge * s)))
    closed = gap <= 0 and gap_top <= 0 and arc is None
    tb = under if under is not None else F.torso
    circ = tb.girth(y0) + TAU * flare * s
    span = TAU if closed else ((arc[1] - arc[0]) if arc else TAU - gap - gap_top)
    cols = cols or max(8, int(circ * span / TAU / (edge * s)))
    v = np.linspace(0, 1, rows); u = np.linspace(0, 1, cols, endpoint=not closed)
    U, Vv = np.meshgrid(u, v)
    if arc is not None:
        a0, a1 = (arc if not callable(arc) else (None, None))
        A = arc(U, Vv) if callable(arc) else lerp(a0, a1, U)
    elif closed: A = U * TAU + np.pi   # seam at the back
    else:
        gp = lerp(gap_top, gap, Vv ** 0.8); A = gp + U * (TAU - 2 * gp)
    ys = lerp(y0, y1, Vv)
    # body envelope, never tucking in
    prof_y = np.linspace(y0, y1, 40); pa = np.arange(72) / 72 * TAU
    R = tb.r(prof_y[:, None] + 0 * pa, pa[None] + 0 * prof_y[:, None]) + ease * s
    for i in range(1, 40): R[i] = np.maximum(R[i], R[i - 1])
    if taut:
        # heavy cloth runs straight from the waist over the hips instead of tracing them
        dy = (y0 - y1) / 39; T2 = R.copy()
        for i in range(38, 0, -1): T2[i] = np.maximum(T2[i], T2[i + 1] - taut * dy)
        T2 = np.minimum(T2, R[0] + taut * 1.5 * dy * np.arange(40)[:, None])
        R = np.maximum(R, ndimage.gaussian_filter(T2, (1.5, 3), mode=('nearest', 'wrap')))
    env = Tube(prof_y[::-1], tb.centre(prof_y[::-1]), tb.F[:40], tb.S[:40], R[::-1])
    r_env = env.r(ys, A); r0 = env.r(y0 + 0 * A, A)
    k = shape(A, Vv) if shape is not None else 1.0
    r = np.maximum(r0 + flare * s * Vv ** power * k + gather * s * ss(0, 0.15, Vv), r_env + 0.004)
    r = np.maximum(r, r_env + flare * s * 0.5 * Vv * k)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 4)
    wav = np.sin(A * folds + ph[0]) * 0.6 + np.sin(A * round(folds * 1.7) + ph[1]) * 0.4 + np.sin(A * 3 + ph[2]) * 0.5
    amp = (famp if famp else 0.01) * s
    rr = r + amp * wav * Vv ** 0.8 * (1 if not sim else 0.6)
    if wave is not None:
        # authored folds that the solver only relaxes
        fd = amp * (wave(A, Vv) + 0.5) * (0.35 + 0.65 * Vv ** 0.7) * ss(0, 0.08, Vv)
        rr = np.maximum(r + fd, r_env + 0.004)
    if pleat: rr = rr + pleat * s * np.sin(A * folds) * ss(0, 0.3, Vv)
    # keep meridian length roughly constant when flaring
    yy = ys + (hem_curve(A) * s * Vv if hem_curve is not None else 0)
    P = np.stack([rr * np.sin(A), yy, F.zc + rr * np.cos(A)], -1)
    if start is not None:
        S0 = start(A[0]); d = S0 - P[0]
        P = P + d[None] * (1 - ss(0, 0.2 if taut else 0.35, Vv))[..., None]
    # uv in metres on the flat pattern
    du = np.concatenate([np.zeros((rows, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    uv = np.stack([du - du[:, -1:] / 2, -Vv * L], -1)
    g = grid(P, closed, uv=uv)
    gores(g, max(1, int(round(du[-1, -1] / max(L, 0.3)))))
    g = orient(g, np.stack([0 * g.V[:, 0], g.V[:, 1], 0 * g.V[:, 0] + F.zc], 1))
    g.va['ang'] = A.ravel().copy()
    if wave is not None: g.va['fold'] = fd.ravel().copy()
    if sim:
        pin = (Vv.ravel() == 0).astype(float)
        col = sdf if sdf is not None else torso_dummy(F)
        g.meta['rest'] = g.V.copy()
        if wave is not None: kw = {**dict(att=12.0, maxd=0.04, damp=4), **kw}
        else: kw.setdefault('damp', 2.5)
        g.V = drape(g.V, g.T, col, pin=pin, bend=bend, stiff=stiff, steps=steps, gap=max(ease * s * 0.7, 0.008), seed=seed, **kw)
    g.meta.update(kind='skirt', grid=(rows, cols, closed), y0=y0, y1=y1)
    g.W = onehot('hips', len(g.V), F.nb)
    return g
