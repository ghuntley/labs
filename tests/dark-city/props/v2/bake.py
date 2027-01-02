"""Turns a modelled source into a game mesh with its own baked textures and lighter levels of detail.
  py bake.py [names...]        bakes $PROPS_SRC/v2/src/<name>.pkl into $PROPS_SRC/v2/out/<name>/

A source holds: key, parts {name: motion}, meta, mats [..], hi (mesh), lo (mesh or None), keep [legacy pieces], decals, opts.
A mesh is a dict of arrays: P N UV C per vertex; I per triangle; mat, part, piece per triangle."""
import os, sys, pickle, json, time, zlib, math, glob, traceback
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import native as nv
import xatlas
from mats import MATS, CLASSES, lin, srgb, lum, ss
import compose
from compose import G, nrm

SRCD, OUTD = f'{nv.WORK}/src', f'{nv.WORK}/out'
os.makedirs(SRCD, exist_ok=True); os.makedirs(OUTD, exist_ok=True)
VK, TK = ('P', 'N', 'UV', 'C', 'UV0'), ('I', 'mat', 'part', 'piece', 'grp', 'dens', 'bg', 'cg')


def fname(key): return key.replace(':', '~')


# ------------------------------------------------------------------ mesh helpers
def take(M, sel):
    """The triangles selected, with unused vertices dropped."""
    I = M['I'][sel]; used, inv = np.unique(I, return_inverse=True)
    o = {k: M[k][used] for k in VK if M.get(k) is not None}
    o.update({k: M[k][sel] for k in TK if k != 'I' and M.get(k) is not None}); o['I'] = inv.reshape(-1, 3).astype(np.uint32)
    return o


def cat(L):
    L = [m for m in L if m is not None and len(m['I'])]
    off = np.cumsum([0] + [len(m['P']) for m in L])
    o = {k: np.concatenate([m[k] for m in L]) for k in L[0] if k != 'I' and all(k in m for m in L)}
    o['I'] = np.concatenate([m['I'] + s for m, s in zip(L, off)]).astype(np.uint32); return o


def tri_geo(M):
    a, b, c = (M['P'][M['I'][:, i]] for i in range(3)); f = np.cross(b - a, c - a); ar = np.linalg.norm(f, axis=1)
    return (a + b + c) / 3, f / np.maximum(ar, 1e-20)[:, None], ar / 2


def weld(P, q):
    _, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True); return inv.ravel()


def islands(I, nv_):
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv_, nv_)), directed=False)[1]


def cls_of(M):
    if M['kind'] in ('scan', 'pic'): return M.get('cls', 'plain')
    return M.get('cls', MATS[M['kind']]['cls'])


def frames(M):
    """Per-triangle directions of +u and +v in space, and uv units per metre."""
    P, UV, I = M['P'].astype(np.float64), M['UV'].astype(np.float64), M['I']
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; s, t, u = UV[I[:, 0]], UV[I[:, 1]], UV[I[:, 2]]
    e1, e2, d1, d2 = b - a, c - a, t - s, u - s
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; ok = np.abs(det) > 1e-14; det = np.where(ok, det, 1)
    T = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det[:, None]; B = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / det[:, None]
    return T, B, ok


def interp(A, I, tri, bc):
    w = np.c_[1 - bc[:, 0] - bc[:, 1], bc].astype(np.float32)
    t = I[tri]
    if A.ndim == 1: return (A[t] * w).sum(1)
    return (A[t] * w[..., None]).sum(1)


# ------------------------------------------------------------------ reduction
def reduce(M, target, err=.02, keep_uv=False, prune=False):
    """Simplifies each part and material on its own so that borders between them hold."""
    n = len(M['I'])
    if n <= target: return M
    ratio = target / n
    out = []
    key = M['part'].astype(np.int64) * 100000 + (M['grp'] if 'grp' in M else M['mat'])
    if 'bg' in M and not keep_uv: key = key * 1000000 + np.unique(M['bg'], return_inverse=True)[1].ravel()
    for k in np.unique(key):
        S = take(M, key == k); m = len(S['I']); want = max(int(m * ratio), min(m, 12))
        if want >= m: out.append(S); continue
        A = np.c_[S['N'], S['UV']] if keep_uv else S['N']; W = [.5, .5, .5] + ([4., 4.] if keep_uv else [])
        opt = (nv.PRUNE if prune else 0)
        I2, _, _ = nv.simplify(S['P'], S['I'], want, A, W, err, opt)
        if len(I2) > want * 1.5 and not keep_uv:
            I2, _, _ = nv.simplify(S['P'], S['I'], want, A, W, err * 2, opt | nv.PERMISSIVE)
        if len(I2) > want * 1.4 and keep_uv:
            I2, _, _ = nv.simplify(S['P'], S['I'], want, A, W, err * 4, opt)
            if len(I2) > want * 1.6 and prune: I2, _, _ = nv.simplify(S['P'], S['I'], want, A, W, err * 2, opt | nv.PERMISSIVE)
        if len(I2) < 2: I2 = S['I'] if m < 40 else I2
        if len(I2) == 0: continue
        used, inv = np.unique(I2, return_inverse=True)
        R = {q: S[q][used] for q in VK if q in S}; R['I'] = inv.reshape(-1, 3).astype(np.uint32)
        for q in ('mat', 'part', 'piece', 'grp', 'bg', 'cg'):
            if q in S: R[q] = np.full(len(R['I']), S[q][0], S[q].dtype)
        out.append(R)
    return cat(out)


# ------------------------------------------------------------------ unwrapping
def unwrap(M, res, weight):
    """Lays out unique UVs. `weight` scales the texel density of each triangle."""
    # split by weight class so that each can be scaled on its own
    cls = np.digitize(weight, [.4, .7, 1.3, 1.8]); scales = [.3, .55, 1., 1.5, 2.2]
    at = xatlas.Atlas(); subs = []
    _, _, ar = tri_geo(M)
    total = sum(float(ar[cls == c].sum()) * scales[c] ** 2 for c in range(5))
    for c in range(5):
        sel = np.nonzero(cls == c)[0]
        if not len(sel): continue
        S = take(M, sel); S['src'] = sel
        # keep parts and groups apart
        at.add_mesh(nv.f32(S['P'] * scales[c]), nv.u32(S['I']), nv.f32(S['N']))
        subs.append(S)
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_seam_weight = 4
    po = xatlas.PackOptions(); po.resolution = res; po.padding = max(2, res // 256); po.bilinear = True; po.bruteForce = res <= 512
    po.texels_per_unit = math.sqrt(res * res * .62 / max(total, 1e-9))
    at.generate(co, po)
    for _ in range(6):
        if at.atlas_count == 1: break
        po.texels_per_unit *= .85; at.generate(co, po)
    out = []; tpu = at.texels_per_unit
    for i, S in enumerate(subs):
        vm, I, uv = at[i]
        R = {q: S[q][vm] for q in VK if q in S}; R['UV0'] = S['UV'][vm]; R['UV'] = uv.astype(np.float32); R['I'] = I.astype(np.uint32)
        for q in ('mat', 'part', 'piece', 'grp', 'bg', 'cg'):
            if q in S: R[q] = S[q]
        R['dens'] = np.full(len(I), scales[cls[S['src'][0]]], np.float32)
        out.append(R)
    return cat(out), tpu


# ------------------------------------------------------------------ the bake
def bake(S, quick=False):
    t0 = time.time(); key = S['key']; O = S.get('opts', {}); mats = S['mats']; parts = list(S['parts'])
    hi = S['hi']; lo = S.get('lo')
    res = O.get('res', 512)
    if quick: res = min(res, 512)
    allP = np.concatenate([hi['P']] + [k['P'] for k in S.get('keep', [])])
    aside = [i for i, p in enumerate(parts) if S['parts'][p].get('aside')]
    if aside: allP = hi['P'][np.unique(hi['I'][~np.isin(hi['part'], aside)])]
    blo, bhi = allP.min(0), allP.max(0)
    if S.get('bounds') is not None: blo, bhi = np.minimum(blo, S['bounds'][0]), np.maximum(bhi, S['bounds'][1])
    dim = float(np.linalg.norm(bhi - blo))
    mount = S['meta'].get('mount', 'floor')
    plane = {'floor': 1, 'wall': 2, 'hang': 3}.get(mount, 0) if O.get('ground', True) and not O.get('under') else 0

    # runtime group of each material: class, tint, cutout
    gkeys = []; gm = []
    for m in mats:
        c = cls_of(m); k = (c, bool(m.get('tint')))
        if k not in gkeys: gkeys.append(k)
        gm.append(gkeys.index(k))
    gm = np.array(gm, np.int32)

    # who shades whom
    ng = len(parts); assert ng <= 32, key
    def moves(p): d = S['parts'][p]; return bool(p) and any(q in d for q in ('rot', 'turn', 'move', 'scale', 'show', 'spin', 'orbit'))
    occ = []
    for i, p in enumerate(parts):
        d = S['parts'][p]; mask = 1 << i
        if not d.get('solo') and not d.get('show'):
            for j, q in enumerate(parts):
                e = S['parts'][q]
                if e.get('show') or e.get('solo'): continue
                if not moves(q) or e.get('shade') or (q == d.get('up')): mask |= 1 << j
                elif not moves(p) and O.get('mutual'): mask |= 1 << j
        occ.append(mask)

    hi = dict(hi); hi['grp'] = gm[hi['mat']]
    _, _, ar = tri_geo(hi); hi = take(hi, ar > 1e-12)
    same = lo is None
    target = O.get('tris', 6000)
    if same:
        lo = hi
        if len(hi['I']) > target * 1.15:
            lo = reduce(hi, target, O.get('err', .01)); same = False
    else: lo = dict(lo); lo['grp'] = gm[lo['mat']]
    if len(lo['I']) > target * 1.3 and not same and S.get('lo') is not None:
        lo = reduce(lo, target, O.get('err', .01))
        if 'cg' in lo: lo['cg'] = np.where(lo['cg'] < 0, dim * .006, lo['cg']).astype(np.float32)

    # drop what can never be seen, and spend fewer texels underneath and behind
    cen, fn, ar = tri_geo(lo)
    eps = max(dim * 2e-4, 2e-5)
    if O.get('cull', True):
        vis = np.zeros(len(cen), np.float32)
        for w in ((1 / 3, 1 / 3, 1 / 3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8)):
            p = sum(lo['P'][lo['I'][:, i]] * w[i] for i in range(3)) + fn * eps * 4
            vis = np.maximum(vis, nv.visible(lo['P'], lo['I'], lo['part'], occ, p, fn, lo['part'], dim * 1.5, 12, plane if mount == 'floor' and not O.get('under') else 0))
        cut = np.array([gkeys[g][0] == 'cut' for g in range(len(gkeys))])[lo['grp']]
        keep = (vis > 0) | cut
        lo = take(lo, keep); cen, fn, ar, vis = cen[keep], fn[keep], ar[keep], vis[keep]
    else: vis = np.ones(len(cen), np.float32)
    w = np.ones(len(cen), np.float32)
    if mount == 'floor':
        if not O.get('under'): w[fn[:, 1] < -.7] = .3
        if O.get('back', .5) != 1: w[fn[:, 2] < -.7] = O.get('back', .5)
        w[fn[:, 2] > .7] = O.get('front', 1.)
    w[vis < .2] = np.minimum(w[vis < .2], .5)
    # what only shows once a door or drawer is opened
    shut = [i for i, p in enumerate(parts) if moves(p) and not S['parts'][p].get('show') and not S['parts'][p].get('aside') and S['parts'][p].get('by', 'open') == 'open']
    if shut and O.get('cull', True) and not O.get('inside'):
        full = [(1 << ng) - 1 for _ in parts]
        for i, p in enumerate(parts):
            if S['parts'][p].get('show'): full = [f & ~(1 << i) for f in full]
        v2 = np.zeros(len(cen), np.float32)
        for w_ in ((1 / 3, 1 / 3, 1 / 3), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7)):
            p = sum(lo['P'][lo['I'][:, i]] * w_[i] for i in range(3)) + fn * eps * 4
            v2 = np.maximum(v2, nv.visible(lo['P'], lo['I'], lo['part'], full, p, fn, lo['part'], dim * 1.5, 12, plane if mount == 'floor' and not O.get('under') else 0))
        w[v2 == 0] = .3
    mw = np.array([m.get('dens', 1.) for m in mats], np.float32); w = w * mw[lo['mat']]
    # one weight per connected shell, or charts would shatter
    wid = weld(lo['P'], dim * 1e-5); comp = islands(wid[lo['I']], wid.max() + 1)[wid[lo['I'][:, 0]]]
    # ...but large flat sides of a shell may differ, so only unify small shells
    carea = np.bincount(comp, ar); small = carea[comp] < ar.sum() * .08
    cw = np.bincount(comp, w * ar) / np.maximum(carea, 1e-12); w = np.where(small, cw[comp], w)

    U, tpu = unwrap2(lo, res, w)
    texel = 1 / tpu

    # ---- G-buffer
    tri, bc = nv.raster(res, res, U['UV'], U['I'])
    idx = np.nonzero(tri.ravel() >= 0)[0]; T_ = tri.ravel()[idx]; BC = bc.reshape(-1, 2)[idx]
    if same: H = dict(P=U['P'], N=U['N'], UV=U['UV0'], I=U['I'], mat=U['mat'], part=U['part'], piece=U['piece'], C=U.get('C'))
    else: H = hi
    hard = np.array([1. if cls_of(m) in ('wood', 'polish', 'raw', 'paint', 'gloss', 'glaze', 'metal', 'iron', 'stone', 'matte', 'leather') and m['kind'] not in ('scan', 'pic') else 0. for m in mats], np.float32)
    bev = O.get('bevel', float(np.clip(max(dim * .003, texel * 1.8), .0004, .006)))
    mb = np.array([m.get('bevel', bev) for m in mats], np.float32) * hard
    er = O.get('edge', float(np.clip(dim * .008, .0015, .012)))
    me = np.array([m.get('edge', er) for m in mats], np.float32)
    cage = O.get('cage', dim * .012)
    rays = (12, 8, 8, 6) if quick else O.get('rays', (40, 20, 20, 12))
    aod = O.get('ao', float(np.clip(dim * .3, .03, .7)))
    ex = {}
    if not same and 'bg' in U:
        ex = dict(lcage=np.where(U['cg'] > 0, U['cg'], np.where(U['cg'] < 0, max(eps * 6, 2e-4), cage)), lm=U['bg'], hm=np.abs(H['bg']))
    B = nv.bake(T_, BC, dict(P=U['P'], N=U['N'], I=U['I'], G=U['part']), dict(P=H['P'], N=H['N'], I=H['I'], G=H['part']),
                mb[H['mat']], me[H['mat']], occ, [-1. if same else cage] * ng, aod, O.get('cav', float(np.clip(dim * .04, .004, .06))), eps, rays, plane, float(bhi[1]), **ex)
    tb = time.time() - t0
    ht = B['tri'].copy(); miss = ht < 0
    if miss.any():
        from scipy.spatial import cKDTree
        hc, _, _ = tri_geo(H); _, j = cKDTree(hc).query(B['P'][miss]); ht[miss] = j; B['bc'][miss] = 1 / 3

    # denoise traced channels within charts
    chart = islands(U['I'].astype(np.int64), len(U['P']))[U['I'][T_, 0]]
    def img(v, fill=0.):
        a = np.full(res * res, fill, np.float32); a[idx] = v; return a.reshape(res, res)
    cimg = np.full(res * res, -1, np.int32); cimg[idx] = chart; cimg = cimg.reshape(res, res)
    def smooth(v, r=2):
        a = img(v); acc = a.copy(); ws = np.ones_like(a)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if not dx and not dy: continue
                k = math.exp(-(dx * dx + dy * dy) / (r * r * .8))
                sa = np.roll(a, (dy, dx), (0, 1)); sc = np.roll(cimg, (dy, dx), (0, 1))
                ww = (sc == cimg) * k * np.exp(-((sa - a) ** 2) / .08)
                acc += sa * ww; ws += ww
        return (acc / ws).ravel()[idx]
    ao, cav, edge = smooth(B['ao'], 2), smooth(B['cav'], 1), smooth(B['edge'], 1)

    # ---- compose
    hT, hB, hok = frames(H)
    mat = H['mat'][ht]
    P, N, Gm = B['P'], B['N'], B['G']
    UV = interp(H['UV'], H['I'], ht, B['bc']).astype(np.float32)
    T = hT[ht].astype(np.float32); Bt = hB[ht].astype(np.float32)
    tl = np.linalg.norm(T, axis=1)
    # where the source has no usable mapping, project along the dominant axis
    ax = np.abs(Gm).argmax(1)
    W2 = np.where(ax[:, None] == 0, P[:, [2, 1]], np.where(ax[:, None] == 1, P[:, [0, 2]], P[:, [0, 1]])).astype(np.float32)
    bad = ~hok[ht] | (tl < 1e-9)
    boxT = np.array([[0, 0, 1], [1, 0, 0], [1, 0, 0]], np.float32)[ax]; boxB = np.array([[0, 1, 0], [0, 0, 1], [0, 1, 0]], np.float32)[ax]
    proj = np.array([bool(m.get('box') or m.get('grain')) for m in mats])[mat] | bad
    gr = np.array(['xyz'.index(m['grain']) if m.get('grain') else -1 for m in mats])[mat]
    # grain runs along the named axis wherever that axis lies in the face
    sw = (gr >= 0) & (gr != ax) & (((ax == 0) & (gr == 1)) | ((ax == 1) & (gr == 2)) | ((ax == 2) & (gr == 1)))
    W2[sw] = W2[sw][:, ::-1]; boxT[sw], boxB[sw] = boxB[sw].copy(), boxT[sw].copy()
    UV[proj] = W2[proj] + (H['piece'][ht][proj] % 17)[:, None] * .37; T[proj] = boxT[proj]; Bt[proj] = boxB[proj]
    T = nrm(T - N * (T * N).sum(1, keepdims=True)); Bt = nrm(Bt - N * (Bt * N).sum(1, keepdims=True))
    C = interp(H['C'], H['I'], ht, B['bc']).astype(np.float32) if H.get('C') is not None else None
    seed = zlib.crc32(key.encode()) % 10000
    W2 = W2 + np.float32(seed % 97) * .173

    rub = np.zeros(len(idx), np.float32)
    for r_ in O.get('rub', []):
        c_, rad = np.array(r_[:3], np.float32), r_[3]; k_ = r_[4] if len(r_) > 4 else 1.
        rub = np.maximum(rub, ss(1., .2, np.linalg.norm(P - c_, axis=1) / rad) * k_)
    for s_ in S['meta'].get('seats', []):
        q = (P - np.array(s_[:3], np.float32)) / np.array([.28, .12, .28], np.float32); rub = np.maximum(rub, ss(1.2, .3, np.linalg.norm(q, axis=1)) * .5)

    agek = O.get('age', {'poor': 1.5, 'grand': .55}.get(key.split('.')[-1], 1.))
    g = G(n=len(idx), P=P, N=N, G=Gm, UV=UV, T=T, B=Bt, W=W2, C=C, ao=ao, cav=cav, edge=edge, piece=H['piece'][ht].astype(np.int64), rub=rub,
          texel=texel, dim=dim, seed=seed, age=agek, dust=O.get('dust', 1. if mount == 'floor' else .4), floor=0. if mount == 'floor' else None, uvk=0., mat=mat, part=H['part'][ht])
    out = dict(c=np.zeros((g.n, 3), np.float32), r=np.full(g.n, .5, np.float32), m=np.zeros(g.n, np.float32), N=N.copy(), a=np.ones(g.n, np.float32))
    dens = U['dens'][T_]
    Rs = {}
    for mi in np.unique(mat):
        sel = np.nonzero(mat == mi)[0]; s = g.sub(sel); s.texel = texel / float(np.median(dens[sel]))
        s.uvk = s.texel / max(float(np.median(tl[sel])), 1e-9)
        o, R = compose.finish(s, mats[mi]); Rs[mi] = (sel, s, o, R)
    def gather():
        for mi, (sel, s, o, R) in Rs.items():
            for k in out: out[k][sel] = o[k]
    def scatter():
        for mi, (sel, s, o, R) in Rs.items():
            for k in ('c', 'r', 'm', 'N'): o[k] = out[k][sel].copy()
    def decals(late):
        for d in S.get('decals', []):
            if bool(d.get('late')) != late: continue
            sel = np.ones(g.n, bool)
            if 'on' in d:
                on = [d['on']] if isinstance(d['on'], str) else d['on']
                sel &= np.array([m.get('tag') in on or m['kind'] in on for m in mats])[mat]
            if 'part' in d: sel &= g.part == parts.index(d['part'])
            compose.decal(g, out, d, sel)
    gather(); decals(False); scatter()
    for mi, (sel, s, o, R) in Rs.items(): compose.age(s, o, R, mats[mi])
    gather(); decals(True)
    for mi, (sel, s, o, R) in Rs.items():
        if 'ao' in o: ao[sel] = ao[sel] * (.5 + .5 * o['ao'])

    # ---- into the tangent frame the runtime derives
    lT, lB, _ = frames(U)
    lN = nrm(interp(U['N'], U['I'], T_, BC))
    # gradients of u and v over the surface, as the shader computes them
    a_, b_, c_ = (U['P'][U['I'][:, i]].astype(np.float64) for i in range(3)); s_, t_, u_ = (U['UV'][U['I'][:, i]].astype(np.float64) for i in range(3))
    e1, e2, d1, d2 = b_ - a_, c_ - a_, t_ - s_, u_ - s_
    fnn = np.cross(e1, e2); det = (fnn * fnn).sum(1, keepdims=True) + 1e-30
    gu = (np.cross(e2, fnn) * d1[:, :1] + np.cross(fnn, e1) * d2[:, :1]) / det; gv = (np.cross(e2, fnn) * d1[:, 1:] + np.cross(fnn, e1) * d2[:, 1:]) / det
    gu, gv = gu[T_], gv[T_]
    tT = nrm(gu - lN * (gu * lN).sum(1, keepdims=True)); tB = nrm(gv - lN * (gv * lN).sum(1, keepdims=True))
    Nf = nrm(out['N'])
    x = (Nf * tT).sum(1); y = (Nf * tB).sum(1); z = (Nf * lN).sum(1)
    z = np.maximum(z, .25); l = np.sqrt(x * x + y * y + z * z); x /= l; y /= l

    col = np.clip(out['c'], 0, 1); rough = np.clip(out['r'], .04, 1); metal = np.clip(out['m'], 0, 1)
    iscut = np.array([gkeys[q][0] == 'cut' for q in range(len(gkeys))])[U['grp'][T_]]
    metal = np.where(iscut, np.clip(out['a'], 0, 1), metal)
    aof = np.clip(ao * (.7 + .3 * cav), 0, 1) ** O.get('aok', 1.15)

    texs = {R.get('src') for _, _, _, R in Rs.values()} | {MATS[mats[mi]['under']]['src'] for mi in Rs if mats[mi].get('under')}
    texs.discard(None)

    # per group averages, for recolouring and for the untextured tier
    ginfo = []
    tg = U['grp'][T_]
    for gi, (c, t) in enumerate(gkeys):
        k = tg == gi
        mean = col[k].mean(0) if k.any() else np.array([.2, .2, .2])
        ginfo.append(dict(cls=c, tint=t, mean=[float(v) for v in mean]))

    # ---- images, bled outward
    full = np.zeros((res * res, 8), np.float32)
    x, y = smooth(x, 1), smooth(y, 1)
    full[idx] = np.c_[srgb(col), rough, x * .5 + .5, y * .5 + .5, aof, metal]
    full = full.reshape(res, res, 8)
    near = ndimage.distance_transform_edt(cimg < 0, return_distances=False, return_indices=True)
    full = full[near[0], near[1]]

    # ---- levels of detail
    lods = [U]
    n0 = len(U['I'])
    for nm, ratio, err in (('midn', O.get('mid', .5), .012), ('lown', O.get('low', .22), .04)):
        want = min(O.get(nm, int(n0 * ratio)), int(n0 * (.6 if nm == 'midn' else .3)))
        lods.append(reduce(U, max(want, min(n0, 150)), err, keep_uv=True, prune=len(lods) == 2) if n0 > 300 else U)

    d = f'{OUTD}/{fname(key)}'; os.makedirs(d, exist_ok=True)
    np.save(f'{d}/tex.npy', (np.clip(full, 0, 1) * 255 + .5).astype(np.uint8))
    # vertex colours for the untextured tier
    for L in lods[-1:]:
        # average over the triangles round each vertex
        cuv = L['UV'][L['I']].mean(1); qx = np.clip((cuv[:, 0] * res).astype(int), 0, res - 1); qy = np.clip(((1 - cuv[:, 1]) * res).astype(int), 0, res - 1)
        tc = lin(full[qy, qx, :3]) * (.45 + .55 * full[qy, qx, 6:7]); acc = np.zeros((len(L['P']), 3)); cnt = np.zeros(len(L['P']))
        for i in range(3): np.add.at(acc, L['I'][:, i], tc); np.add.at(cnt, L['I'][:, i], 1)
        L['flat'] = (acc / np.maximum(cnt, 1)[:, None]).astype(np.float32)
    rec = dict(key=key, parts=S['parts'], meta=S['meta'], groups=ginfo, lods=[{k: L[k] for k in ('P', 'N', 'UV', 'I', 'part', 'grp', 'flat') if k in L} for L in lods],
               keep=S.get('keep', []), lo=blo, hi=bhi, res=res, texel=texel, opts={**{k: v for k, v in O.items() if k in ('q', 'share', 'pack', 'alias', 'credit')}, 'texs': sorted(texs)})
    pickle.dump(rec, open(f'{d}/mesh.pkl', 'wb'))
    print(f'{key:22s} {res:4d}px {texel * 1000:5.2f}mm  tris {len(hi["I"]):6d} > {"/".join(str(len(L["I"])) for L in lods)}  miss {miss.mean():.1%}  {tb:.0f}+{time.time() - t0 - tb:.0f}s', flush=True)
    return rec


def unwrap2(lo, res, w):
    """Unwraps with vertices split between groups and weight classes."""
    cls = np.digitize(w, [.4, .7, 1.3, 1.8])
    key = (lo['part'].astype(np.int64) * 100000 + lo['grp']) * 8 + cls
    order = np.argsort(key, kind='stable'); ks = key[order]
    cuts = np.r_[0, np.nonzero(np.diff(ks))[0] + 1, len(ks)]
    subs, ws = [], []
    for a, b in zip(cuts[:-1], cuts[1:]):
        sel = order[a:b]; subs.append(take(lo, sel)); ws.append(np.full(len(sel), [.3, .55, 1., 1.5, 2.2][cls[sel[0]]], np.float32))
    return unwrap(cat(subs), res, np.concatenate(ws))


def main(args):
    quick = '-q' in args; names = [a for a in args if not a.startswith('-')]
    files = sorted(glob.glob(f'{SRCD}/*.pkl'))
    if names: files = [f for f in files if any(os.path.basename(f)[:-4] == fname(n) or os.path.basename(f).startswith(fname(n) + '.') for n in names)]
    elif '-a' not in args: files = [f for f in files if not os.path.exists(f'{OUTD}/{os.path.basename(f)[:-4]}/mesh.pkl') or os.path.getmtime(f'{OUTD}/{os.path.basename(f)[:-4]}/mesh.pkl') < os.path.getmtime(f)]
    bad = 0
    for f in files:
        try: bake(pickle.load(open(f, 'rb')), quick)
        except Exception: traceback.print_exc(); print('FAIL', f); bad += 1
    sys.exit(1 if bad else 0)


if __name__ == '__main__': main(sys.argv[1:])
