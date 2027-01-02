"""Offline setup of secondary motion: coarse particle grids over hanging cloth and hair."""
import numpy as np
from scipy import ndimage
from .geo import *
from .rig import *

# Defaults per kind, read by runtime/attire/motion.js.
KINDS = {
    'skirt': dict(stiff=0.06, drag=3.0, slack=0.25, grav=1.0, collide=['th', 'sh', 'hips'], guide=1),
    'coat': dict(stiff=0.06, drag=3.0, slack=0.3, grav=1.0, collide=['th', 'sh', 'hips'], guide=1),
    'cape': dict(stiff=0.012, drag=1.6, slack=1.2, grav=1.0, collide=['th', 'sh', 'hips', 'spine', 'chest', 'ua', 'fa'], wind=1.3),
    'tabard': dict(stiff=0.03, drag=2.5, slack=0.5, grav=1.0, collide=['th', 'sh', 'hips'], guide=1),
    'sleeve': dict(stiff=0.05, drag=3.0, slack=0.12, grav=1.0, collide=['fa', 'ua', 'spine', 'hips']),
    'cord': dict(stiff=0.02, drag=2.5, slack=0.35, grav=1.0, collide=['th', 'sh', 'hips']),
    'hair': dict(stiff=0.08, drag=4.0, slack=0.12, grav=0.6, collide=['head', 'neck', 'chest', 'ua'], wind=0.8),
    'tail': dict(stiff=0.03, drag=3.0, slack=0.3, grav=1.0, collide=['head', 'neck', 'chest']),
}


def grid_weights(u, v, R, C, closed):
    """Bilinear binding of (u,v) in 0..1 to grid nodes. Returns idx [n,4], w [n,4]."""
    fr = np.clip(v, 0, 1) * (R - 1); r0 = np.minimum(fr.astype(int), R - 2) if R > 1 else np.zeros_like(fr, int); tr = fr - r0
    if C == 1:
        i = np.stack([r0, r0, np.minimum(r0 + 1, R - 1), np.minimum(r0 + 1, R - 1)], 1); w = np.stack([1 - tr, 0 * tr, tr, 0 * tr], 1); return i, w
    if closed:
        fc = (u % 1.0) * C; c0 = np.floor(fc).astype(int) % C; tc = fc - np.floor(fc); c1 = (c0 + 1) % C
    else:
        fc = np.clip(u, 0, 1) * (C - 1); c0 = np.minimum(fc.astype(int), C - 2); tc = fc - c0; c1 = c0 + 1
    r1 = np.minimum(r0 + 1, R - 1)
    i = np.stack([r0 * C + c0, r0 * C + c1, r1 * C + c0, r1 * C + c1], 1)
    w = np.stack([(1 - tr) * (1 - tc), (1 - tr) * tc, tr * (1 - tc), tr * tc], 1)
    return i, w


def make_sim(gm, g, kind='skirt', rows=6, cols=12, pin=1, anchor=None, blend=0.15, free=None, P=None, **kw):
    """Attach simulation to grid piece g (needs va gu, gv and meta grid/shape).
    anchor: weights [n,nb] or bone name for the pinned edge. P: explicit node grid [rows,cols,3]."""
    F = gm.F
    R0, C0, closed = g.meta.get('grid') or g.meta['shape']
    if P is None:
        X = g.V[:R0 * C0].reshape(R0, C0, 3)
        # smooth away folds so nodes ride the mid surface
        mode = ('nearest', 'wrap' if closed else 'nearest', 'nearest')
        Xs = ndimage.gaussian_filter(X, (max(R0 / rows / 3, 0.5), max(C0 / cols / 3, 0.5), 0), mode=mode)
        Xs[0] = X[0]
        ri = np.linspace(0, R0 - 1, rows); ci = np.linspace(0, C0, cols, endpoint=False) if closed else np.linspace(0, C0 - 1, cols)
        Xe = np.concatenate([Xs, Xs[:, :1]], 1) if closed else Xs
        rr, cc = np.meshgrid(ri, ci, indexing='ij')
        P = np.stack([ndimage.map_coordinates(Xe[..., k], [rr, cc], order=1, mode='nearest') for k in range(3)], -1)
        if KINDS[kind].get('guide') and 'pad' not in kw:
            # folds dip inside the mid surface; keep their valleys clear of the legs too
            dip = np.percentile(np.linalg.norm(X - Xs, axis=2)[R0 // 4:], 90)
            kw['pad'] = round(float(np.clip(0.035 + dip / F.s, 0.035, 0.07)), 3)
    rows, cols = P.shape[:2]
    Q = P.reshape(-1, 3)
    if anchor is None: W = F.weights(Q, ['torso', 'neck'] if kind in ('cape',) else None)
    elif isinstance(anchor, str): W = onehot(anchor, len(Q), F.nb)
    elif callable(anchor): W = anchor(Q)
    else: W = anchor
    if kind in ('skirt', 'coat', 'tabard') and anchor is None: W = onehot('hips', len(Q), F.nb)
    if kind == 'cape' and anchor is None:
        W = mixw({'chest2': 1.0}, len(Q), F.nb)
    if free is None:
        free = np.clip((np.arange(rows) - pin + 1) / max(1, (rows - pin) * 0.7), 0, 1); free[:pin] = 0; free = np.repeat(free[:, None], cols, 1)
    ride = kw.pop('ride', None)
    s = dict(kind=kind, rows=rows, cols=cols, closed=bool(closed), P=Q, W=W, free=np.asarray(free, float).ravel(), **{**KINDS[kind], **kw})
    if ride is not None: s['_ride'] = ride
    bind(g, s, len(gm.sims), g.va['gu'], g.va['gv'], blend)
    return s


def bind(g, s, sid, u, v, blend=0.15, weight=None):
    i, w = grid_weights(np.asarray(u), np.asarray(v), s['rows'], s['cols'], s['closed'])
    k = ss(0.0, blend, v) if weight is None else weight
    if blend <= 0 and weight is None: k = np.ones(len(v))
    g.va['sim'] = np.full(len(v), float(sid)); g.va['simw'] = np.asarray(k, float) * np.ones(len(v))
    g.va['simi'] = i.astype(float); g.va['simk'] = w


def colliders(F, layers=None):
    """Capsules [bone, a, b, r0, r1] in bind space around the dressed body."""
    from .block import limb_radius
    out = []; J = lambda n: F.joints[B[n]]
    def rad(name, t):
        f = layers.limb_r(name) if layers else limb_radius(F, name)
        return float(f(t))
    for s in 'LR':
        out.append(['th' + s, J('th' + s) + (J('sh' + s) - J('th' + s)) * 0.12, J('sh' + s), rad('leg' + s, 0.45), rad('leg' + s, 1.0)])
        out.append(['sh' + s, J('sh' + s), J('ft' + s), rad('leg' + s, 1.05), rad('leg' + s, 1.9)])
        out.append(['ua' + s, J('ua' + s), J('fa' + s), rad('arm' + s, 0.4), rad('arm' + s, 1.0)])
        out.append(['fa' + s, J('fa' + s), J('hand' + s), rad('arm' + s, 1.1), rad('arm' + s, 1.9)])
    tb = layers.tube if layers else F.torso
    for bone, y in (('hips', F.J['thL'][1] + 0.0), ('spine', F.y_waist), ('chest', F.y_chest), ('chest2', F.J['uaL'][1] - 0.07 * F.s)):
        wx = float(tb.r(y, np.pi / 2)); zf = float(tb.r(y, 0.0)); zb = float(tb.r(y, np.pi))
        r = (zf + zb) / 2; zc = F.zc + (zf - zb) / 2; e = max(wx - r, 0.01)
        if bone == 'chest2': r *= 0.85; e = max(min(wx, F.J['uaL'][0]) - r, 0.01)
        out.append([bone, [-e, y, zc], [e, y, zc], r, r])
    c = F.L['headCenter']; out.append(['head', c - [0, 0.01, -0.0], c + [0, 0.015, -0.005], 0.088 * F.hs, 0.088 * F.hs])
    out.append(['neck', F.nk['c'] - [0, 0.03, 0], F.nk['c'] + [0, 0.06 * F.s, 0.01], F.nk['rx'] * 1.05, F.nk['rx']])
    return [[b, *r4(a, 4), *r4(e, 4), round(float(r0), 4), round(float(r1), 4)] for b, a, e, r0, r1 in out]
