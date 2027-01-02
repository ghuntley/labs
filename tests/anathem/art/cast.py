"""Builds the cast from MakeHuman CC0 bodies, skins, eyes, hair and beards.
Garments (bolt, chord, cowl, work clothes, boots) are modelled here.
  python cast.py            writes cast_*.bin, hair.bin and skin textures
Each cast file holds parts that the game merges into one skinned mesh."""
import os, sys, glob, json, gzip, pickle
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
import fast_simplification
from mh import DATA, SYS, SRC, read_proxy, fit_proxy
from body import Body, NB, tris, normals, smooth, adjacency
from rig import BONES, BI, GAME, SKIRT, GI, GPARENT, norm, rot
from pack import Pack

OUT = os.environ.get('AN_OUT', '../../../games/anathem/assets')
B = Body()
M = 'macrodetails/'
SKIN, C1, C2, TRIM, LEATHER, EYE, METAL, DARK, SUIT = range(9)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def macro(sex='male', race=(0.6, 0.3, 0.1), old=0.0, muscle=0.2, weight=0.0, child=0.0):
    s = {}
    ages = {'young': (1 - old) * (1 - child), 'old': old * (1 - child), 'child': child}
    for age, aw in ages.items():
        if aw <= 0: continue
        for r, w in zip(('caucasian', 'asian', 'african'), race):
            if w > 0: s[f'{M}{r}-{sex}-{age}'] = w * aw
        wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
        a, b = abs(muscle), abs(weight)
        for (m, w, k) in ((mu, 'averageweight', a * (1 - b)), (mu, wt, a * b), ('averagemuscle', wt, (1 - a) * b)):
            if k > 0.01: s[f'{M}universal-{sex}-{age}-{m}-{w}'] = k * aw
    return s


SHAPES = {
    'youth': (1.78, {**macro(race=(0.6, 0.3, 0.1), muscle=0.3, weight=-0.2), 'chin/chin-width-incr': 0.2, 'head/head-oval': 0.4}),
    'stout': (1.74, {**macro(race=(0.5, 0.4, 0.1), muscle=0.0, weight=0.9), 'stomach/stomach-pregnant-incr': 0.4, 'head/head-round': 0.6, 'head/head-fat-incr': 0.5}),
    'elder': (1.76, {**macro(race=(0.5, 0.3, 0.2), old=0.65, muscle=0.0, weight=-0.2), 'cheek/*-cheek-bones-incr': 0.4, 'nose/nose-hump-incr': 0.5}),
    'broad': (1.88, {**macro(race=(0.5, 0.1, 0.4), old=0.15, muscle=0.9, weight=0.3), 'torso/measure-shoulder-dist-incr': 0.5, 'chin/chin-width-incr': 0.6, 'head/head-square': 0.5}),
    'maid': (1.68, {**macro('female', (0.5, 0.4, 0.1), muscle=0.3, weight=-0.1), 'head/head-oval': 0.4}),
    'matron': (1.66, {**macro('female', (0.5, 0.2, 0.3), old=0.6, muscle=0.2, weight=0.2)}),
    'child': (1.45, {**macro(race=(0.6, 0.3, 0.1), muscle=0, child=0.8)}),
}

# collapse finger weights into the hands
NG = len(GAME) + len(SKIRT)
def collapse(W):
    G = np.zeros((len(W), NG))
    for b in BONES:
        t = b if b in GI else 'hand' + b[-1]
        G[:, GI[t]] += W[:, BI[b]]
    return G
GW = collapse(B.W)
def gw(W, *names): return sum(W[:, GI[n]] for n in names)
def both(*n): return [x + s for x in n for s in 'LR']
HEADW = gw(GW, 'head'); NECKW = gw(GW, 'neck'); HANDW = gw(GW, *both('hand')); FOOTW = gw(GW, *both('foot', 'toe'))
ARMW = gw(GW, *both('upperArm', 'foreArm')); LEGW = gw(GW, *both('thigh', 'shin'))


def curl(v, J):
    """Relax the fingers into a loose curl."""
    v = v.copy()
    for s, sg in (('L', 1), ('R', -1)):
        for f, a1, a2 in (('index', 18, 28), ('fingers', 26, 38)):
            R1, R2 = rot([0, 0, 1], -sg * a1), rot([0, 0, 1], -sg * (a1 + a2))
            p1, p2 = J[f + s], J[f + '2' + s]; q2 = R1 @ (p2 - p1) + p1
            w1, w2 = B.W[:, BI[f + s]], B.W[:, BI[f + '2' + s]]
            d = ((v - p1) @ R1.T + p1 - v) * w1[:, None] + ((v - p2) @ R2.T + q2 - v) * w2[:, None]
            v = v + d
    return v


class Part:
    def __init__(s, v, t, uv, W, slot):
        s.v, s.t, s.uv, s.W = np.asarray(v, float), np.asarray(t, int), np.asarray(uv, float), np.asarray(W, float)
        s.slot = np.full(len(v), slot) if np.isscalar(slot) else np.asarray(slot)
        s.n = normals(s.v, s.t); s.ao = np.ones(len(v))


def merge(parts):
    o, out = 0, Part(np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros((0, 2)), np.zeros((0, NG)), 0)
    vs, ts, uvs, ws, sl, ns, ao = [], [], [], [], [], [], []
    for p in parts:
        vs.append(p.v); ts.append(p.t + o); uvs.append(p.uv); ws.append(p.W); sl.append(p.slot); ns.append(p.n); ao.append(p.ao); o += len(p.v)
    out.v, out.t, out.uv, out.W, out.slot, out.n, out.ao = map(np.concatenate, (vs, ts, uvs, ws, sl, ns, ao))
    return out


def submesh(v, quads, keep, W):
    q = quads[keep]; u, inv = np.unique(q, return_inverse=True)
    return v[u].copy(), inv.reshape(q.shape), W[u].copy(), u


def subdivide(v, q, W):
    """One Catmull-Clark-like split of a quad mesh."""
    nv = len(v); fc = v[q].mean(1); fw = W[q].mean(1)
    e = np.concatenate([q[:, [i, (i + 1) % 4]] for i in range(4)]); e.sort(1)
    ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(4, -1).T
    em = v[ue].mean(1); ew = W[ue].mean(1)
    cnt = np.bincount(inv.ravel(), minlength=len(ue))
    acc = np.zeros_like(em); np.add.at(acc, inv.ravel(), np.tile(fc, (4, 1)))
    inner = cnt == 2
    em2 = np.where(inner[:, None], (v[ue].sum(1) + acc) / 4, em)
    # vertex update
    F = np.zeros_like(v); nf = np.zeros(nv); np.add.at(F, q.ravel(), np.repeat(fc, 4, 0)); np.add.at(nf, q.ravel(), 1)
    R = np.zeros_like(v); ne = np.zeros(nv)
    for k in (0, 1): np.add.at(R, ue[:, k], em); np.add.at(ne, ue[:, k], 1)
    bnd = np.zeros(nv, bool); bnd[ue[~inner].ravel()] = True
    n = np.maximum(nf, 1)[:, None]
    v2 = (F / n + 2 * R / np.maximum(ne, 1)[:, None] + (n - 3) * v) / n
    v2[bnd | (nf < 3)] = v[bnd | (nf < 3)]
    V = np.concatenate([v2, em2, fc]); WW = np.concatenate([W, ew, fw])
    E = inv + nv; C = np.arange(len(q)) + nv + len(ue)
    Q = np.concatenate([np.stack([q[:, i], E[:, i], C, E[:, (i - 1) % 4]], 1) for i in range(4)])
    return V, Q, WW


def adj_of(q, n): return adjacency(q, n)


def boxuv(v): return np.stack([v[:, 0] + v[:, 2] * 0.7, v[:, 1] + v[:, 2] * 0.3], 1) * 3.0


def grid(P, closed=True, flip=False):
    """P[r,c,3] -> verts, tris, uv in metres."""
    r, c, _ = P.shape
    if closed: P = np.concatenate([P, P[:, :1]], 1); c += 1
    idx = np.arange(r * c).reshape(r, c)
    a, b, d, e = idx[:-1, :-1], idx[:-1, 1:], idx[1:, :-1], idx[1:, 1:]
    t = np.concatenate([np.stack([a, b, e], -1).reshape(-1, 3), np.stack([a, e, d], -1).reshape(-1, 3)])
    if flip: t = t[:, ::-1]
    du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, c)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    uv = np.stack([du.mean(0, keepdims=True).repeat(r, 0), dv.mean(1, keepdims=True).repeat(c, 1)], -1).reshape(-1, 2) * 3
    return P.reshape(-1, 3), t, uv


def orient(p, center):
    """Make faces point away from a centre (point or per-vertex)."""
    c = p.v[p.t].mean(1); fn = np.cross(p.v[p.t[:, 1]] - p.v[p.t[:, 0]], p.v[p.t[:, 2]] - p.v[p.t[:, 0]])
    ref = center[p.t].mean(1) if np.ndim(center) == 2 else center
    if ((c - ref) * fn).sum() < 0: p.t = p.t[:, ::-1]; p.n = -p.n
    return p


def weld_normals(p):
    key = np.round(p.v * 5000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    acc = np.zeros((inv.max() + 1, 3)); np.add.at(acc, inv, p.n); p.n = norm(acc[inv]); return p


def tube(path, rad, W, slot, seg=8, closed=False):
    path = np.asarray(path); n = len(path); rad = np.broadcast_to(np.asarray(rad, float), (n,))
    if closed: path = np.concatenate([path, path[:1]]); W = np.concatenate([W, W[:1]]); rad = np.append(rad, rad[0]); n += 1
    T = norm(np.gradient(path, axis=0))
    if closed: T[0] = T[-1] = norm(path[1] - path[-2])
    ref = np.array([0, 1, 0.]) if abs(T[0, 1]) < 0.8 else np.array([1, 0, 0.])
    N1 = norm(np.cross(T, ref)); N2 = np.cross(T, N1)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    P = path[:, None] + rad[:, None, None] * (np.cos(a)[None, :, None] * N1[:, None] + np.sin(a)[None, :, None] * N2[:, None])
    v, t, uv = grid(P)
    p = Part(v, t, uv, np.repeat(W, seg + 1, 0), slot)
    return weld_normals(orient(p, np.repeat(path, seg + 1, 0)))


_topo = {}
REF = None
def skin_part(v, key, keep, frac):
    """A region of the body with its texture coordinates, simplified once so every body shares the topology."""
    full_n = normals(v[:NB], tris(B.quads))
    if key not in _topo:
        q, quv = B.quads[keep], B.quv[keep]
        T, TU = tris(q), tris(quv)
        kk = T.astype(np.int64) * 100000 + TU
        uk, inv = np.unique(kk.ravel(), return_inverse=True)
        src = (uk // 100000).astype(int); uv = B.b.vt[uk % 100000]; RT = inv.reshape(-1, 3)
        if frac < 1:
            u, li = np.unique(T, return_inverse=True)
            sv, st = fast_simplification.simplify(REF[u].astype(np.float32), li.reshape(-1, 3).astype(np.int32), 1 - frac)
            _, m = cKDTree(REF[u]).query(sv); st = u[m[st]]
            st = st[(st[:, 0] != st[:, 1]) & (st[:, 1] != st[:, 2]) & (st[:, 0] != st[:, 2])]
            opts = {}
            for r, s_ in enumerate(src): opts.setdefault(s_, []).append(r)
            out = np.zeros_like(st); xs, xu = [src], [uv]; nx = len(src)
            for i, t in enumerate(st):
                c = [opts[a] for a in t]; best, bd = None, 9
                for a0 in min(c, key=len):
                    pick = [min(o, key=lambda r: np.abs(uv[r] - uv[a0]).sum()) for o in c]
                    d = np.ptp(uv[pick], 0).max()
                    if d < bd: bd, best = d, pick
                if bd > 0.12:
                    xs.append(src[best]); xu.append(np.repeat(uv[best[:1]], 3, 0)); best = [nx, nx + 1, nx + 2]; nx += 3
                out[i] = best
            RT, src, uv = out, np.concatenate(xs), np.concatenate(xu)
        used, inv = np.unique(RT, return_inverse=True)
        _topo[key] = (src[used], inv.reshape(-1, 3), uv[used])
    src, RT, uv = _topo[key]
    p = Part(v[src], RT, uv, GW[src], SKIN)
    p.n = full_n[src]; p.src = src
    return p


def proxy_part(path, P, slot, rigid=None):
    pr = read_proxy(path)
    raw = fit_proxy(pr, P['raw'])
    W = (B.W[pr['refs']] * pr['w'][:, :, None]).sum(1); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    v = P['f'](B.apply(raw, P['xf'], W))
    _, vt, faces, _ = pr['obj']
    T = np.array([[f[0], f[k], f[k + 1]] for f in faces for k in range(1, len(f) - 1)])
    key = T[..., 0].astype(np.int64) * 100000 + T[..., 1]
    uk, inv = np.unique(key.ravel(), return_inverse=True); src = (uk // 100000).astype(int)
    G = collapse(W)
    if rigid is not None: G = np.zeros_like(G); G[:, GI[rigid]] = 1
    p = Part(v[src], inv.reshape(-1, 3), vt[uk % 100000], G[src], slot)
    return weld_normals(p)


def helper(g):
    return np.array([[c[0] for c in f] for f in B.b.faces_of(g)])
TQ = helper('helper-tights')


def radial(pts, ys, cx, cz, na=48, band=0.03):
    """Outer radius of a point cloud around a vertical axis, per height and angle."""
    ang = np.arctan2(pts[:, 0] - cx, pts[:, 2] - cz); r = np.hypot(pts[:, 0] - cx, pts[:, 2] - cz)
    ai = ((ang / (2 * np.pi) + 0.5) * na).astype(int) % na
    R = np.zeros((len(ys), na))
    for i, y in enumerate(ys):
        m = np.abs(pts[:, 1] - y) < band
        np.maximum.at(R[i], ai[m], r[m])
    return R


def fill(R):
    R = R.copy()
    for i in range(len(R)):
        row = R[i]; ok = row > 0
        if ok.any() and not ok.all():
            x = np.arange(len(row)); R[i] = np.interp(x, x[ok], row[ok], period=len(row))
    return R


def angles(na): return (np.arange(na) + 0.5) / na * 2 * np.pi - np.pi


def noise1(a, seed, k=(5, 9, 14)):
    rng = np.random.default_rng(seed); out = 0
    for i, f in enumerate(k): out = out + np.sin(a * f + rng.uniform(0, 6.3)) / (1 + i * 0.6)
    return out


def build(name):
    H, spec = SHAPES[name]
    P = B.posed({k: w for k, w in spec.items() if w}, H)
    J = P['J']; v = curl(P['v'], J); S = H / 1.78
    body = v[:NB]
    parts = {}
    global REF
    if REF is None: REF = v; globals()['RJ'] = J
    qy = REF[B.quads].mean(1)
    qw = lambda w: w[B.quads].mean(1)
    neck_y = J['neck'][1]
    # ---- skin
    headk = (qw(HEADW + NECKW) > 0.3) & (qy[:, 1] > RJ['neck'][1] - 0.07)
    head = skin_part(v, 'head', headk, 0.42)
    eyes = proxy_part(f'{SYS}/eyes/low-poly/low-poly.mhclo', P, EYE, 'head')
    parts['head'] = merge([head, eyes]); parts['head'].src = np.concatenate([head.src, -np.ones(len(eyes.v), int)])
    parts['hands'] = skin_part(v, 'hands', (qw(HANDW) > 0.3) | (np.abs(qy[:, 0]) > RJ['handL'][0] - 0.07), 0.16)
    parts['feet'] = skin_part(v, 'feet', qy[:, 1] < 0.22, 0.12)

    waist = J['spine'][1] + 0.01 * S
    torso_pts = body[(ARMW[:NB] + HANDW[:NB] < 0.3)]
    cz = 0.0
    na = 48; A = angles(na)

    def shell(keep, inflate, sub=1, sm=6):
        sv, sq, sw, _ = submesh(v, TQ, keep, GW)
        if sub: sv, sq, sw = subdivide(sv, sq, sw)
        Ad = adj_of(sq, len(sv)); t = tris(sq)
        n = normals(sv, t)
        d = inflate(sv) if callable(inflate) else np.full(len(sv), inflate)
        sv = sv + n * d[:, None]
        sv = smooth(sv, Ad, sm, 0.5)
        return sv, sq, sw, Ad

    tc = REF[TQ].mean(1); tw = lambda w: w[TQ].mean(1)
    wrist = J['handL'][0]; elbow = J['foreArmL'][0]; sh = J['upperArmL']

    def push_out(sv, t, gap):
        tree = cKDTree(body); bn = normals(body, tris(B.quads))
        _, i = tree.query(sv); d = ((sv - body[i]) * bn[i]).sum(1)
        return sv + bn[i] * np.maximum(gap - d, 0)[:, None]

    # ---- the bolt: wrapped upper body
    keep = (tc[:, 1] > RJ['spine'][1] - 0.07) & (tc[:, 1] < RJ['neck'][1] + 0.02) & (np.abs(tc[:, 0]) < RJ['handL'][0] - 0.03)
    def infl(p):
        ax = np.abs(p[:, 0]); arm = sstep(sh[0], sh[0] + 0.08, ax)
        return (0.02 + 0.035 * sstep(elbow - 0.1, wrist, ax) * arm + 0.012 * (1 - arm) * sstep(sh[1], waist, p[:, 1])) * S
    sv, sq, sw, Ad = shell(keep, infl, 0, 4)
    t = tris(sq)
    # sleeves hang below the forearm in the T-pose? keep them round; add folds
    n = normals(sv, t); ax = np.abs(sv[:, 0]); arm = sstep(sh[0] + 0.02, sh[0] + 0.1, ax)
    fold_t = np.sin((sv[:, 0] * 0.8 + sv[:, 1]) * 40 / S + np.sin(sv[:, 2] * 20) * 1.5) * 0.006 * sstep(waist, waist + 0.1, sv[:, 1]) * (1 - sstep(sh[1] - 0.1, sh[1], sv[:, 1]))
    fold_a = np.sin(ax * 70 / S + np.arctan2(sv[:, 1] - sh[1], sv[:, 2] - sh[2]) * 2) * 0.006 * np.exp(-((ax - elbow) / 0.12) ** 2)
    sv = sv + n * ((fold_t * (1 - arm) + fold_a * arm) * S)[:, None]
    sv = smooth(push_out(sv, t, 0.008 * S), Ad, 2, 0.4)
    top = Part(sv, t, boxuv(sv), sw, C1)
    # cuff lining
    robe = [top]

    # ---- skirt
    rows = 16
    ys = np.linspace(waist + 0.03 * S, 0.07 * S, rows)
    R = fill(radial(torso_pts, ys, 0, cz, na, 0.04 * S))
    R = ndimage.uniform_filter1d(R, 5, axis=1, mode='wrap')
    for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1] * 0.995 + 0.004 * S)
    R = ndimage.gaussian_filter(R, (1.2, 2.0), mode=('nearest', 'wrap'))
    tt = np.linspace(0, 1, rows)[:, None]
    folds = noise1(A[None] + tt * 0.5, 3, (7, 11, 17)) * (0.004 + 0.022 * tt ** 1.2) * S
    RR = R + 0.022 * S + 0.05 * S * tt ** 1.5 + folds
    RR[0] = R[0] + 0.012 * S
    G = np.stack([np.sin(A)[None] * RR, np.broadcast_to(ys[:, None], RR.shape) + 0.01 * noise1(A, 9)[None] * tt, np.cos(A)[None] * RR + cz], -1)
    gv, gt, guv = grid(G)
    # weights: hips at the top, thighs and skirt bones below
    W = np.zeros((len(gv), NG)); k = np.repeat(tt[:, 0], na + 1); a = np.tile(np.append(A, A[0]), rows)
    side = np.sin(a); front = np.cos(a)
    down = sstep(0.0, 0.45, k)
    wl = sstep(-0.5, 0.5, side); leg = 0.62 * down
    W[:, GI['thighL']] = leg * wl; W[:, GI['thighR']] = leg * (1 - wl)
    sk = 0.38 * sstep(0.2, 1.0, k)
    for b, w in (('skirtF', front), ('skirtB', -front), ('skirtL', side), ('skirtR', -side)): W[:, GI[b]] = sk * np.maximum(w, 0) ** 2
    W[:, GI['hips']] = 1 - W.sum(1)
    skirt = weld_normals(orient(Part(gv, gt, guv, W, C1), np.stack([gv[:, 0] * 0, gv[:, 1], gv[:, 2] * 0], 1)))
    skirt.ao = 0.78 + 0.22 * np.clip(0.5 + np.concatenate([folds, folds[:, :1]], 1).ravel() / (0.02 * S), 0, 1)
    robe.append(skirt)
    # inner hem so the skirt has thickness
    Gi = G[-3:].copy(); Gi[..., [0, 2]] *= 0.97
    iv, it, iuv = grid(Gi); inner = Part(iv, it[:, ::-1] if skirt.t[0, 1] == gt[0, 1] else it, iuv, W[-(3 * (na + 1)):], C1); inner.ao[:] = 0.4
    robe.append(inner)

    # ---- chord
    ring = G[2] * [1.0, 1, 1.0]; ring[:, [0, 2]] = ring[:, [0, 2]] * 1.06 + np.stack([np.sin(A), np.cos(A)], 1) * 0.004
    ring[:, 1] = waist - 0.035 * S - 0.012 * S * np.cos(A)
    Wc = np.zeros((na, NG)); Wc[:, GI['hips']] = 0.8; Wc[:, GI['spine']] = 0.2
    robe.append(tube(ring, 0.011 * S, Wc, TRIM, 6, True))
    i0 = np.argmin(np.abs(A - 0.45))
    for j, (da, L) in enumerate(((0, 0.42), (2, 0.34))):
        ii = (i0 + da) % na; seg = np.linspace(2, 2 + L * S / (ys[0] - ys[-1]) * rows, 10)
        path = np.array([G[int(s_), ii] for s_ in seg]); path[:, 1] = np.interp(seg, np.arange(rows), ys) - 0.0
        path[:, [0, 2]] *= 1.0; path += np.array([np.sin(A[ii]), 0, np.cos(A[ii])]) * (0.03 * S)
        path[0] = ring[ii]
        Wh = np.array([W[int(s_) * (na + 1) + ii] for s_ in seg])
        robe.append(tube(path, np.linspace(0.009, 0.013, 10) * S, Wh, TRIM, 5))

    # ---- overwrap: a sash from the left shoulder across chest and back to the right hip
    tree = cKDTree(sv)
    def sash(z_sign):
        n_l, n_w = 18, 7
        u = np.linspace(0, 1, n_l)[:, None]; w = np.linspace(-1, 1, n_w)[None]
        x0, y0, x1, y1 = sh[0] * 0.62, sh[1] + 0.07 * S, -0.13 * S, waist - 0.02 * S
        cx = x0 + (x1 - x0) * u; cy = y0 + (y1 - y0) * u
        d = norm(np.array([x1 - x0, y1 - y0])); px, py = -d[1], d[0]
        width = (0.075 + 0.03 * u) * S
        X = cx + px * w * width; Y = cy + py * w * width
        sel = (sv[:, 2] * z_sign > -0.01) & (np.abs(sv[:, 0]) < sh[0] + 0.03)
        pts = sv[sel]; tr2 = cKDTree(pts[:, :2])
        dist, idx = tr2.query(np.stack([X.ravel(), Y.ravel()], 1), k=10)
        Z = (pts[idx, 2] * z_sign).max(1).reshape(X.shape)
        Z = ndimage.gaussian_filter(Z, 1.0, mode='nearest')
        lift = (0.012 + 0.012 * (1 - w ** 2) + 0.005 * np.sin(w * 7 + u * 5)) * S
        Z = (Z + lift) * z_sign
        Gp = np.stack([X, Y, Z], -1)
        gv, gt, guv = grid(Gp, False)
        _, ii = tree.query(gv)
        p = orient(Part(gv, gt, guv, sw[ii], C2), np.array([0, J['chest'][1], 0]))
        p.ao = np.broadcast_to(0.8 + 0.2 * (1 - np.abs(w)), X.shape).ravel().copy()
        return p, Gp
    f_, Gf = sash(1); b_, Gb = sash(-1)
    robe += [f_, b_]
    # bridge over the shoulder
    arc = np.linspace(0, 1, 6)[:, None, None]
    Gbri = Gf[0][None] * (1 - arc) + Gb[0][None] * arc; Gbri[..., 1] += np.sin(arc[..., 0] * np.pi) * 0.025 * S
    gv, gt, guv = grid(Gbri, False); _, ii = tree.query(gv)
    robe.append(orient(Part(gv, gt, guv, sw[ii], C2), np.array([sh[0] * 0.6, sh[1] - 0.05, 0])))

    # ---- cowl resting on the shoulders
    nk = J['neck']
    ca = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    back = (1 - np.cos(ca)) / 2
    cr = (0.1 + 0.025 * back) * S
    path = np.stack([np.sin(ca) * cr * 1.15, nk[1] - 0.05 * S + 0.035 * S * back - 0.035 * S * (1 - back) ** 3, nk[2] + 0.01 * S + np.cos(ca) * cr], 1)
    _, ii = tree.query(path)
    Wk = sw[ii] * 0.5; Wk[:, GI['upperChest']] += 0.5
    cowl = tube(path, (0.026 + 0.022 * back) * S, Wk, C2, 8, True)
    cowl.v += cowl.n * (0.004 * np.sin(cowl.v[:, 0] * 90 + cowl.v[:, 1] * 60))[:, None]
    robe.append(cowl)
    parts['robe'] = merge(robe)

    # ---- work clothes from the MakeHuman wardrobe
    suit = proxy_part(f'{SYS}/clothes/male_casualsuit05/male_casualsuit05.mhclo', P, SUIT)
    sv2 = suit.v
    kb = tc[:, 1] < 0.2
    bv, bq, bw, bA = shell(kb, 0.012 * S, 0, 2)
    bv[:, 1] = np.maximum(bv[:, 1], 0.0)
    parts['suit'] = merge([suit, Part(bv, tris(bq), boxuv(bv), bw, LEATHER)])

    # ---- extras: hood up, veil, tall hat, pack
    hv = body[HEADW[:NB] > 0.8]; hc = (hv.min(0) + hv.max(0)) / 2; hr = (hv.max(0) - hv.min(0)) / 2
    def cap(open_front, grow, drop, slot, rows=12, cols=24, low=-1.0):
        th = np.linspace(0.02, 1, rows)[:, None] * (np.pi * 0.62 if low < -0.5 else np.pi * 0.5)
        ph = np.linspace(open_front, 2 * np.pi - open_front, cols)[None]
        d = np.stack([np.sin(th) * np.sin(ph), np.cos(th) * np.ones_like(ph), np.sin(th) * np.cos(ph)], -1)
        Gp = hc + d * (hr * grow + 0.012 * S)
        lo = sstep(np.pi * 0.45, np.pi * 0.62, th)[..., None]
        Gp = Gp + lo * np.array([0, -drop, 0]) + lo * d * [0.5, 0, 0.5] * drop
        gv, gt, guv = grid(Gp, False)
        Wh = np.zeros((len(gv), NG)); kk = sstep(hc[1] - hr[1] * 1.6, hc[1] - hr[1] * 0.6, gv[:, 1]); Wh[:, GI['head']] = kk; Wh[:, GI['upperChest']] = 1 - kk
        return orient(Part(gv, gt, guv, Wh, slot), hc)
    parts['hood'] = cap(0.95, 1.12, 0.12 * S, C2)
    veil = cap(0.0, 1.1, 0.2 * S, C1, 14, 28)
    veil.v[:, 2] += 0.0; parts['veil'] = weld_normals(veil)
    # Ita stovepipe
    yy = np.linspace(0, 1, 6)[:, None]; aa = angles(20)[None]
    rr = (1.0 + 0.0 * yy) * np.where(yy < 0.01, 1.45, 1.0)
    Gh = np.stack([np.sin(aa) * hr[0] * 1.08 * rr, hc[1] + hr[1] * 0.55 + yy * 0.2 * S + 0 * aa, hc[2] + np.cos(aa) * hr[2] * 1.05 * rr], -1)
    Gh = np.concatenate([Gh, Gh[-1:] * [0.01, 1, 0] + [0, 0, hc[2]]])
    gv, gt, guv = grid(Gh); Wh = np.zeros((len(gv), NG)); Wh[:, GI['head']] = 1
    parts['hat'] = weld_normals(orient(Part(gv, gt, guv, Wh, DARK), hc + [0, 0.1, 0]))
    # backpack
    bz = sv2[(np.abs(sv2[:, 0]) < 0.1) & (np.abs(sv2[:, 1] - J['upperChest'][1]) < 0.1)][:, 2].min()
    u_, w_ = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 2 * np.pi, 16, endpoint=False), indexing='ij')
    prof = np.sqrt(np.maximum(1 - np.abs(u_) ** 4, 0.0004))
    sq_ = lambda c: np.sign(c) * np.abs(c) ** 0.5
    Gp = np.stack([sq_(np.cos(w_)) * 0.15 * S * prof, J['upperChest'][1] - 0.06 * S + u_ * 0.2 * S, bz - 0.07 * S + sq_(np.sin(w_)) * 0.08 * S * prof], -1)
    gv, gt, guv = grid(Gp); Wh = np.zeros((len(gv), NG)); Wh[:, GI['upperChest']] = 0.6; Wh[:, GI['chest']] = 0.4
    parts['pack'] = weld_normals(orient(Part(gv, gt, guv, Wh, METAL), np.array([0, J['upperChest'][1] - 0.06 * S, bz - 0.07 * S])))

    joints = [J[b] for b in GAME] + [np.array([0, waist, 0.1 * S]), np.array([0, waist, -0.1 * S]), np.array([0.15 * S, waist, 0]), np.array([-0.15 * S, waist, 0])]
    # expression: jaw open, as a delta on head vertices
    d = (B.b.shape({'jawOpen': 0.45}) - B.b.v) * P['k']
    bl = (B.b.shape({'eyeBlinkLeft': 1, 'eyeBlinkRight': 1}) - B.b.v) * P['k']
    src = parts['head'].src
    ex = lambda D: np.where(src[:, None] >= 0, D[np.maximum(src, 0)], 0)
    return dict(P=P, parts=parts, joints=np.array(joints), hc=hc, hr=hr, talk=ex(d), blink=ex(bl), H=H)


def vertex_ao(v, n, occ_pts, scale=1.0):
    rng = np.random.default_rng(1); tree = cKDTree(occ_pts)
    dirs = norm(rng.normal(size=(20, 3))); occ = np.zeros(len(v)); tot = np.zeros(len(v))
    for d in dirs:
        f = np.maximum(n @ d, 0); hit = np.zeros(len(v))
        for dist in (0.02, 0.045, 0.09, 0.16):
            dd, _ = tree.query(v + n * 0.01 + d * dist * scale, distance_upper_bound=dist * 0.5 * scale)
            hit = np.maximum(hit, (dd < 1e9) * (1.0 - dist * 3))
        occ += hit * f; tot += f
    return np.clip(1 - occ / np.maximum(tot, 1e-6) * 1.1, 0.25, 1)


def write_shared(pk, key, p):
    top = np.argsort(-p.W, 1)[:, :4]; tw = np.take_along_axis(p.W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
    wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
    pk.add(key + '.uv', np.round(p.uv * 2000), 'i2'); pk.add(key + '.j', top, 'u1'); pk.add(key + '.w', wq, 'u1')
    pk.add(key + '.a', np.stack([p.slot, np.round(np.clip(p.ao, 0, 1) * 255)], 1), 'u1'); pk.add(key + '.i', p.t, 'u2')


def write_part(pk, key, p):
    pk.add(key + '.p', np.round(p.v * 8000).T, 'i2'); pk.add(key + '.n', np.round(p.n * 127).T, 'i1')


HAIR = {'short1': 'short01', 'short2': 'short02', 'short3': 'short04', 'bob': 'bob02', 'tail': 'ponytail01', 'afro': 'afro01'}
BEARD = {'beard': f'{SRC}/bodyparts05_cc0/clothes/grinsegold_beard_sigmund_wip/grinsegold_beard_sigmund_wip.mhclo',
         'scruff': f'{SRC}/bodyparts05_cc0/clothes/wdg_scruffy_beard/wdg_scruffy_beard.mhclo'}


def diffuse(mhclo):
    d = os.path.dirname(mhclo); mat = glob.glob(d + '/*.mhmat')[0]
    for l in open(mat, errors='ignore'):
        if l.startswith('diffuseTexture'): return os.path.join(d, os.path.basename(l.split()[1]))


if __name__ == '__main__':
    only = sys.argv[1:] or list(SHAPES)
    built = {}
    shared = None
    for name in only:
        c = build(name); built[name] = c
        pr = c['parts']
        if shared is None:
            shared = Pack(kind='castshared', bones=GAME + SKIRT, parents=GPARENT, parts=list(pr))
            for k, p in pr.items():
                occ = np.concatenate([p.v, pr['robe'].v if k in ('head', 'hands', 'feet') else pr['head'].v])
                p.ao = p.ao * vertex_ao(p.v, p.n, occ)
                if k == 'head': p.ao = np.where(p.slot == EYE, 0.8, 0.5 + 0.5 * p.ao)
                write_shared(shared, k, p)
            for e in ('talk', 'blink'):
                idx = np.where(np.abs(c[e]).max(1) > 3e-4)[0]
                shared.add(e + '.i', idx, 'u2'); shared.add(e + '.d', np.round(c[e][idx] * 100000), 'i2')
            shared.save(f'{OUT}/cast.bin')
            print({k: len(p.t) for k, p in pr.items()})
        pk = Pack(kind='cast', height=c['H'], hc=c['hc'].round(4).tolist(), hr=c['hr'].round(4).tolist())
        pk.add('joints', c['joints'], 'f4')
        for k, p in pr.items():
            assert len(p.v) == len(built[only[0]]['parts'][k].v), k
            write_part(pk, k, p)
        pk.save(f'{OUT}/cast_{name}.bin')
    pickle.dump({k: {kk: (vv.v, vv.t, vv.slot) for kk, vv in c['parts'].items()} for k, c in built.items()}, open(f'{SRC}/cast.pkl', 'wb'))

    if len(sys.argv) > 1: sys.exit()
    # wardrobe texture: desaturated so the game can tint it
    d = f'{SYS}/clothes/male_casualsuit05/male_casualsuit05_'
    col = np.asarray(Image.open(d + 'diffuse.png').convert('RGB').resize((1024, 1024), Image.LANCZOS), float) / 255
    ao = np.asarray(Image.open(d + 'ao.png').convert('L').resize((1024, 1024)), float)[..., None] / 255
    g = col.mean(-1, keepdims=True); g = np.clip(0.25 + g / np.percentile(g, 90) * 0.6, 0, 1)
    Image.fromarray(((g * 0.85 + col * 0.15 / max(col.mean(), 0.1) * 0.5) * (0.5 + 0.5 * ao) * 255).clip(0, 255).astype(np.uint8)).save(f'{OUT}/suit.webp', quality=80)
    Image.open(d + 'normal.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/suit_n.webp', quality=80)
    # ---- hair atlas: greyscale strands + alpha, fitted to reference heads
    ref = {'m': built['youth'], 'f': built['maid']}
    items = [(k, f'{SYS}/hair/{h}/{h}.mhclo', 'f' if k in ('bob', 'tail', 'braid', 'long') else 'm') for k, h in HAIR.items()] + [(k, p, 'm') for k, p in BEARD.items()]
    items += [('brow', f'{SYS}/eyebrows/eyebrow001/eyebrow001.mhclo', 'm'), ('browf', f'{SYS}/eyebrows/eyebrow010/eyebrow010.mhclo', 'f')]
    cols, cell = 4, 320
    atlas = Image.new('RGBA', (cols * cell, 3 * cell))
    pk = Pack(kind='hair', items={})
    for i, (k, path, r) in enumerate(items):
        c = ref[r]; p = proxy_part(path, c['P'], 0, 'head')
        im = Image.open(diffuse(path)).convert('RGBA').resize((cell, cell), Image.LANCZOS)
        a = np.asarray(im, float) / 255; g = a[..., :3].mean(-1); m = a[..., 3] > 0.3
        g = np.clip(g / max(np.percentile(g[m], 80), 0.05) * 0.8, 0, 1) if m.any() else g
        al = a[..., 3]
        if k.startswith('brow'): al = np.clip(ndimage.maximum_filter(al, 3) * 1.8, 0, 1); g = g * 0 + 0.5
        _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True); g = g[iy, ix]
        cx, cy = i % cols, i // cols
        atlas.paste(Image.fromarray((np.dstack([g, g, g, al]) * 255).astype(np.uint8)), (cx * cell, cy * cell))
        uv = np.clip(p.uv, 0.01, 0.99); uv = np.stack([(cx + uv[:, 0]) / cols, 1 - (cy + 1 - uv[:, 1]) / 3], 1)
        # outward-ish normals for softer lighting
        n = norm(norm(p.v - c['hc']) * 0.7 + p.n * 0.3)
        pk.quant(k + '.p', p.v - c['hc'], 1 / 6000); pk.add(k + '.n', np.round(n * 127), 'i1'); pk.add(k + '.uv', np.round(uv * 8191), 'u2'); pk.add(k + '.i', p.t, 'u2')
        pk.meta['items'][k] = dict(hr=c['hr'].round(4).tolist())
    atlas.save(f'{OUT}/hair.webp', quality=82, method=6, exact=True)
    pk.save(f'{OUT}/hair.bin')

    # ---- skins
    SK = {'s0': 'young_caucasian_male', 's1': 'young_asian_male', 's2': 'young_african_male', 's3': 'middleage_caucasian_male', 's4': 'old_caucasian_male',
          's5': 'middleage_african_male', 's6': 'young_caucasian_female', 's7': 'young_asian_female', 's8': 'young_african_female', 's9': 'old_caucasian_female',
          's10': 'middleage_asian_male', 's11': 'middleage_african_female'}
    sc = json.load(gzip.open(f'{DATA}/uv_layers/scalp_solid.json.gz'))
    R = 1024; simg = Image.new('L', (R, R)); dr = ImageDraw.Draw(simg)
    for fi in sc: dr.polygon([(B.b.vt[j][0] * R, (1 - B.b.vt[j][1]) * R) for _, j in B.b.faces[int(fi)]], fill=255)
    scalp = ndimage.gaussian_filter(np.asarray(simg, float) / 255, 4)
    lips = np.asarray(Image.open(f'{DATA}/textures/mpfb_lips.jpg').convert('L').resize((R, R)), float) / 255
    Image.fromarray((np.dstack([scalp, lips, scalp * 0]) * 255).astype(np.uint8)).save(f'{OUT}/skin_m.webp', quality=85)
    for k, s in SK.items():
        f = [x for x in glob.glob(f'{SYS}/skins/{s}/*.png')][0]
        Image.open(f).convert('RGB').resize((R, R), Image.LANCZOS).save(f'{OUT}/skin_{k}.webp', quality=80, method=6)
    Image.open(f'{SYS}/eyes/materials/brown_eye.png').convert('RGB').resize((128, 128), Image.LANCZOS).save(f'{OUT}/eye.webp', quality=85)
