# Builds the cast from the avatars in roster.py: bodies with cleaned clothing and a garment
# mask, and heads with facial shapes, eyes and a neck seam the game closes at load.
# usage: cast_pack.py <work dir from cast_fetch.py> <out dir> [names]
import sys, os, glob, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack
from roster import BODIES, HEADS
from faces import SHAPES
import cast_skin as SK


def load(work, n):
    d = dict(np.load(f'{work}/cast2/{n}.npz'))
    d['kind'] = [str(m).split('_')[-1] for m in d['mats']]
    d['src'] = n
    return d

def tex(work, n, kind, what):
    g = sorted((f for f in glob.glob(f'{work}/tx2/{n}__*_{kind}_{what}*.png') if 'glasses' not in f), key=len)
    return Image.open(g[0]) if g else None

def fine(work, n, kind, what):
    g = sorted((f for f in glob.glob(f'{work}/tx3/{n}__*_{kind}_{what}*.png') if 'glasses' not in f), key=len)
    return Image.open(g[0]) if g else tex(work, n, kind, what)

def arr(im, S, mode='RGB'): return np.asarray(im.convert(mode).resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))

def part(d, kind, keys=('P', 'N', 'UV', 'JI', 'JW', 'W')):
    if kind not in d['kind']: return None
    T = d['T'][d['M'] == d['kind'].index(kind)]
    if not len(T): return None
    u, inv = np.unique(T, return_inverse=True)
    p = {k: d[k][u].copy() for k in keys}; p['T'] = inv.reshape(-1, 3); return p

def take(p, keep):
    T = p['T'][keep]; u, inv = np.unique(T, return_inverse=True)
    q = {k: v[u] for k, v in p.items() if k != 'T'}; q['T'] = inv.reshape(-1, 3); return q

def raster(p, size, val):
    """Fill each triangle with a per-triangle value."""
    im = Image.new('L', (size, size), 0); dr = ImageDraw.Draw(im)
    uv = p['UV'] * [size, size]; uv[:, 1] = size - uv[:, 1]
    for t, v in zip(p['T'], val):
        if v: dr.polygon([tuple(uv[i]) for i in t], fill=int(v))
    return np.asarray(im)

def texels(p, size, vals):
    """Per-vertex values interpolated over the texture. -> (size, size, k), coverage"""
    vals = np.asarray(vals, np.float32).reshape(len(p['P']), -1)
    out = np.zeros((size, size, vals.shape[1]), np.float32); cov = np.zeros((size, size), bool)
    uv = p['UV'] * size; uv = np.c_[uv[:, 0], size - uv[:, 1]]
    for t in p['T']:
        a, b, c = uv[t]
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size - 1)
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + .5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w2 = 1 - w0 - w1; m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if not m.any(): continue
        v = w0[m, None] * vals[t[0]] + w1[m, None] * vals[t[1]] + w2[m, None] * vals[t[2]]
        out[y0:y1 + 1, x0:x1 + 1][m] = v; cov[y0:y1 + 1, x0:x1 + 1][m] = True
    return bleed(out, cov), cov

def bleed(a, cov):
    if not cov.any(): return a
    i = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    return a[i[0], i[1]]

def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def r4(a): return [round(float(v), 4) for v in np.ravel(a)]

def noise(S, s, seed):
    r = ndimage.gaussian_filter(np.random.default_rng(seed).standard_normal((S, S)).astype(np.float32), s, mode='wrap'); return r / (r.std() + 1e-9)

def seam(body, head):
    """Points where the head meets the body, in order around the neck, and the body vertices there."""
    T = head['W'][head['T']]; e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True); b = np.unique(u[c == 1])
    idx = np.nonzero(np.isin(head['W'], b))[0]
    _, first = np.unique(head['P'][idx].round(4), axis=0, return_index=True); idx = idx[first]
    d, bi = cKDTree(body['P']).query(head['P'][idx]); k = d < .004
    q, bi = head['P'][idx][k], bi[k]
    cz = (q[:, 2].min() + q[:, 2].max()) / 2; o = np.argsort(np.arctan2(q[:, 0], q[:, 2] - cz))
    return q[o], bi[o]

def occlude(P, T, Q, N, reach, cell=.015, rays=40):
    """Ambient visibility of points Q among the triangles, marched through a voxel grid."""
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
    lo = Q.min(0) - reach - cell * 3; hi = Q.max(0) + reach + cell * 3; dim = np.ceil((hi - lo) / cell).astype(int) + 1
    G = np.zeros(dim, bool); A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    near = ((A > lo - .1) & (A < hi + .1)).all(1); A, B, C = A[near], B[near], C[near]
    r = np.random.default_rng(1)
    n = int(np.clip((np.linalg.norm(B - A, axis=1).mean() / cell) ** 2 * 1.5, 4, 60))
    for _ in range(n):
        w = r.random((len(A), 2)); w = np.where(w.sum(1, keepdims=True) > 1, 1 - w, w)
        i = ((A + (B - A) * w[:, :1] + (C - A) * w[:, 1:] - lo) / cell).astype(int); ok = ((i >= 0) & (i < dim)).all(1); i = i[ok]; G[i[:, 0], i[:, 1], i[:, 2]] = True
    k = np.arange(rays) + .5; ph = np.arccos(1 - 2 * k / rays); th = k * 2.39996
    D = np.c_[np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)]
    O = Q + N * cell * 1.8; vis = np.zeros(len(Q)); tot = np.zeros(len(Q))
    steps = np.geomspace(cell, reach, 14)
    for d in D:
        w = np.maximum(N @ d, 0); hit = np.zeros(len(Q))
        for s in steps[::-1]:
            i = np.clip(((O + d * s - lo) / cell).astype(int), 0, dim - 1); hit = np.where(G[i[:, 0], i[:, 1], i[:, 2]], 1 - .6 * s / reach, hit)
        vis += w * (1 - hit); tot += w
    return np.clip(vis / (tot + 1e-6), 0, 1)

def geometry(pk, P, N, UV, JI, JW, T):
    pk.meta['n'] = len(P)
    pk.add('p', np.round(P / 2 * 32767).astype(np.int16))
    pk.add('nr', np.round(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9) * 127).astype(np.int8))
    pk.add('uv', np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16))
    pk.add('j', JI.astype(np.uint8))
    w = np.round(JW * 255).astype(np.int32); w[:, 0] += 255 - w.sum(1)
    pk.add('w', w.astype(np.uint8))
    pk.add('i', T.astype(np.uint16))

def build_body(work, out, name):
    body, head, o = BODIES[name]
    B = load(work, body); S = 1024
    pb, ph = part(B, 'body'), part(B, 'head')
    col = arr(tex(work, body, 'body', 'color'), S); nrm = arr(tex(work, body, 'body', 'normal'), S)
    sp = tex(work, body, 'body', 'specular'); spec = lum(arr(sp, S)) if sp else np.zeros((S, S), np.float32)
    # regions per UV island, from the dominant bone and height
    c = pb['P'][pb['T']].mean(1); jb = pb['JI'][pb['T'][:, 0], 0]
    hip = B['J'][0, 1]
    reg = np.where((jb >= 18) | ((jb == 0) & (c[:, 1] < hip + 0.06)), 2, 1)
    reg = np.where((jb == 20) | (jb == 21) | (jb == 24) | (jb == 25) | (c[:, 1] < (0.42 if o.get('tall') else 0.16)), 3, reg)
    reg = np.where(np.isin(jb, [9, 10, 11, 15, 16, 17]), 4, reg)
    # connected components over shared UVs
    key = {}; vid = np.array([key.setdefault((round(u, 4), round(v, 4)), len(key)) for u, v in pb['UV']])
    par = list(range(len(key)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in vid[pb['T']]:
        a = find(t[0]); par[find(t[1])] = a; par[find(t[2])] = a
    isl = np.array([find(t) for t in vid[pb['T'][:, 0]]])
    for k in np.unique(isl):
        sel = isl == k; cnt = np.bincount(reg[sel], minlength=5)
        top = cnt.argmax()
        if cnt[top] > 0.6 * sel.sum() and not (cnt[4] and top != 4 and cnt[4] > 0.1 * sel.sum()):
            if top == 3 or cnt[3] < 0.3 * sel.sum(): reg[sel] = top
    if o.get('tall'): reg = np.where(c[:, 1] < 0.42, 3, reg)
    if o.get('wool') or o.get('plain'):
        # these bodies have one island per garment piece
        for k in np.unique(isl):
            sel = isl == k; y = c[sel, 1]; cnt = np.bincount(jb[sel], minlength=26)
            if cnt[[9, 10, 11, 15, 16, 17]].sum() > 0.5 * sel.sum(): reg[sel] = 4
            elif y.max() < 0.2: reg[sel] = 3
            elif y.max() < 1.1: reg[sel] = 2
            else: reg[sel] = 1
    R = raster(pb, S, reg)
    cover = R > 0
    idx = ndimage.distance_transform_edt(~cover, return_distances=False, return_indices=True)
    R = R[idx[0], idx[1]]
    # skin: close in chroma to the hands
    hand = col[cover & (R == 4)]
    ref = np.median(hand, 0) if len(hand) else np.array([.8, .6, .5])
    sm = col.sum(2, keepdims=True) + 1e-3
    ch = col / sm; rch = ref / ref.sum()
    dist = np.sqrt(((ch - rch) ** 2).sum(2))
    skin = (dist < 0.035) & (lum(col) > lum(ref) * 0.55) & (lum(col) < lum(ref) * 1.35) & ((col[..., 0] - col[..., 2]) > 0.08)
    skin = ndimage.binary_opening(skin, iterations=2)
    skin = ndimage.binary_closing(skin, iterations=3)
    # only limbs and the neckline can be bare skin
    limb = raster(pb, S, (np.isin(jb, [4, 7, 8, 13, 14, 18, 19, 22, 23]) | ((c[:, 1] > B['J'][4, 1] - 0.12) & (np.abs(c[:, 0]) < 0.12))).astype(int)) > 0
    limb = limb[idx[0], idx[1]]
    skin &= limb
    hs = (R == 4) & ~skin
    if o.get('flat'): hs = (R == 4) & (lum(col) > lum(ref) * 0.5) & ((col[..., 0] - col[..., 2]) > 0.12)
    if o.get('flat') or o.get('noskin') or o.get('wool') or o.get('plain'): skin[:] = False
    if o.get('plain'):
        # a level hem just above the shoe
        Y = raster(pb, S, np.where(reg == 2, np.clip(c[:, 1] * 250, 1, 255), 0).astype(int))[idx[0], idx[1]].astype(np.float32) / 250
        w = ndimage.gaussian_filter((R == 2).astype(np.float32), 6) + 1e-4
        Y = ndimage.gaussian_filter(Y * (R == 2), 6) / w
        R = np.where((R == 2) & (Y < 0.1), 3, R)
    if o.get('arms'):
        arm = raster(pb, S, np.isin(jb, [7, 8, 13, 14]).astype(int)) > 0; arm = arm[idx[0], idx[1]]
        skin = ndimage.binary_opening(arm & ((col[..., 0] - col[..., 2]) > 0.1), iterations=2)
    mask = np.where(skin | (R == 4), 0, R)
    if o.get('flat'): mask = np.where((R == 4) & ~hs, 1, mask)
    L = lum(col)
    means = []
    for r in (1, 2, 3):
        m = (mask == r) & cover
        mean = float(np.median(L[m])) if m.any() else .5
        means.append(mean)
        if o.get('flat') and r < 3:
            # drop camouflage: shade the cloth from its folds, keep only the faintest trace of the print
            sel = mask == r
            w = ndimage.gaussian_filter(sel.astype(np.float32), 24) + 1e-4
            broad = ndimage.gaussian_filter(L * sel, 24) / w
            fine = L - ndimage.gaussian_filter(L, 1.2)
            gx, gy = -(nrm[..., 0] * 2 - 1), nrm[..., 1] * 2 - 1
            fy = np.fft.fftfreq(S)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(S)[None] * 2 * np.pi
            den = fx ** 2 + fy ** 2 + (2 * np.pi / 60) ** 2
            z = np.real(np.fft.ifft2((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den))
            z = np.clip(z / (z[sel].std() + 1e-6), -2.5, 2.5)
            nl = np.clip(0.5 + z * 0.045 + (broad - mean) * 0.35 + np.clip(fine, -.05, .05) * 0.4, 0.25, 0.75)
            col[sel] = nl[sel][:, None] * np.array([1.0, 0.95, 0.8])
            means[r - 1] = 0.47
    if o.get('plain'):
        # a plain service uniform: keep the folds, drop insignia and braid
        for r in (1, 2):
            sel = mask == r; m = sel & cover
            ref_l = max(float(np.median(L[m])), .04); chroma = col.max(2) - col.min(2)
            odd = sel & ((L > ref_l * 2.2) | (chroma > .1))
            odd = ndimage.binary_dilation(odd, iterations=3) & sel
            l2 = np.where(odd, ref_l, np.minimum(L, ref_l * 1.8))
            nl = np.clip(0.5 + (l2 - ref_l) / ref_l * 0.3, 0.3, 0.75)
            col[sel] = nl[sel][:, None] * np.array([1.0, 0.95, 0.8]); means[r - 1] = 0.47
    if o.get('wool'):
        # even out faded denim into plain wool trousers
        sel = mask == 2; w = ndimage.gaussian_filter(sel.astype(np.float32), 12) + 1e-4
        broad = ndimage.gaussian_filter(L * sel, 12) / w
        nl = np.clip(0.4 + (L - broad) / max(means[1], .1) * 0.22, 0.28, 0.52); col[sel] = nl[sel][:, None]; means[1] = 0.4
    if o.get('flat') or o.get('boots'):
        sel = mask == 3; col[sel] = np.clip(0.16 + (L[sel] - means[2]) * 0.4, 0.03, 0.4)[:, None] * np.array([1.15, 0.95, 0.8])
    # where each texel sits on the body
    F, _ = texels(pb, 512, np.c_[pb['P'], pb['N'][:, 2], np.isin(pb['JI'][:, 0], [7, 8, 9, 10, 11, 13, 14, 15, 16, 17])])
    F = np.repeat(np.repeat(F, 2, 0), 2, 1); X, Y, Z, NZ, ARM = [F[..., i] for i in range(5)]; AX = np.abs(X)
    if o.get('modest'):
        # carry the knit up over the bare chest and cover the shins
        bare_ = (mask == 0) & (AX < .3)
        knitc = np.median(col[(mask == 1) & cover & (Y > hip + .2)], 0); legc = np.median(col[(mask == 2) & cover], 0)
        sh_ = np.clip(lum(col) / (lum(ref) + 1e-3), .7, 1.2)[..., None]
        col = np.where((bare_ & (Y > hip))[..., None], knitc * sh_, col); col = np.where((bare_ & (Y <= hip))[..., None], legc * sh_, col)
        mask = np.where(bare_, np.where(Y > hip, 1, 2), mask)
    if o.get('gloves'): mask = np.where(mask == 0, 5, mask)
    bare = (mask == 0)
    skinref = np.median(col[bare & cover], 0) if (bare & cover).sum() > 50 else ref
    if o.get('shirt'):
        # shirts and ties under a jacket keep their own colour
        sel = (mask == 1) & cover
        outer = sel & ((ARM > .5) | (Z < -.02)) & (Y > hip)
        if outer.sum() > 100:
            f = ndimage.gaussian_filter(col, (2, 2, 0)); f = np.dstack([f, (f[..., 0] - f[..., 2]) * 3, (f[..., 1] - f[..., 2]) * 3])
            q = f[outer][::max(1, outer.sum() // 1500)]
            cen = [q[0]]
            for _ in range(3):
                d = np.min([((q - c_) ** 2).sum(1) for c_ in cen], 0); cen.append(q[d.argmax()])
            cen = np.array(cen)
            for _ in range(8):
                a = ((q[:, None] - cen) ** 2).sum(2).argmin(1); cen = np.array([q[a == i].mean(0) if (a == i).any() else cen[i] for i in range(4)])
            d = ndimage.gaussian_filter(np.min([np.sqrt(((f - c_) ** 2).sum(2)) for c_ in cen], 0), 2)
            keep = (mask == 1) & (AX < .12) & (Z > -.03) & (Y > hip + .1) & (ARM < .5) & (d > .16)
            cuff = (mask == 1) & (AX > B['J'][9, 0] - .05) & (d > .3)
            keep = ndimage.binary_opening(keep | cuff, iterations=2)
            if keep[sel].mean() < .4: mask = np.where(keep, 5, mask)
    if o.get('flat') or o.get('plain'):
        # a belt at the waist and boots below the shin, so a uniform is not one piece of cloth
        trunk = (ARM < .5) & ((mask == 1) | (mask == 2))
        waist = hip + .1; dw = np.abs(Y - waist)
        belt = trunk & (dw < .022)
        boots = (Y < (.26 if o.get('flat') else .13)) & (mask == 2)
        buckle = belt & (AX < .026) & (Z > .03)
        L2 = lum(col); grain = np.clip(1 + (L2 - ndimage.gaussian_filter(L2, 8)) * 2.5, .75, 1.25)[..., None]
        edge = np.where(dw > .018, .75, 1.)[..., None]
        col = np.where(belt[..., None], np.array([.24, .16, .1]) * grain * edge, col)
        col = np.where(buckle[..., None], np.array([.6, .5, .3]) * grain, col)
        col = np.where(boots[..., None], np.array([.2, .14, .1]) * grain * np.where(Y > .25, .7, 1.)[..., None], col)
        mask = np.where(belt | boots, 3, mask)
        # a placket down the front and two breast pockets
        front = (Z > .0) & (NZ > .2) & (mask == 1) & (ARM < .5)
        line = front & (np.abs(X - .012) < .0035) & (Y > waist) & (Y < B['J'][4, 1] - .04)
        btn = front & (np.hypot(X, (Y - waist - .06 + .045) % .09 - .045) < .007) & (Y > waist + .03) & (Y < B['J'][4, 1] - .06)
        px, py = AX - .095, Y - (B['J'][3, 1] + .01)
        pocket = front & (np.abs(px) < .05) & (py > -.06) & (py < .05)
        rim = pocket & ((np.abs(px) > .046) | (py < -.056) | (np.abs(py - .018) < .003))
        col = col * np.where(btn, .45, np.where(line | rim, .7, np.where(pocket, .94, 1.)))[..., None]
        col = col * np.where(trunk & (dw >= .022) & (dw < .032), .8, 1.)[..., None]
    # grime toward the hems, fading at knees and elbows
    cloth = (mask == 1) | (mask == 2)
    n1 = noise(S, 18, 20); n2 = noise(S, 3, 21)
    amt = .6 if o.get('flat') else .25
    grime = np.clip(ss(.5, .1, Y) * .6 + ss(.3, 1.5, n1) * .5, 0, 1)
    fade = np.clip((np.exp(-((Y - B['J'][19, 1]) / .07) ** 2) * (NZ > .2) + np.exp(-((AX - B['J'][8, 0]) / .06) ** 2) * (ARM > .5)) * (.6 + .4 * n2), 0, 1)
    worn = col * (1 - .3 * amt * grime)[..., None] * np.array([1, .98, .95]) + (fade * amt * .05)[..., None]
    col = np.clip(np.where(cloth[..., None], worn, col), 0, 1).astype(np.float32)
    for r in (1, 2):
        m = (mask == r) & cover
        if m.any(): means[r - 1] = float(np.median(lum(col)[m]))
    neckc = (mask == 1) & cover & (Y > B['J'][4, 1] - .25) & (AX < .15)
    topc = np.median(col[neckc], 0) if neckc.sum() > 30 else np.array([.4, .4, .4])

    R2 = 768
    img(col).resize((R2, R2), Image.LANCZOS).save(f'{out}/{name}.webp', quality=78, method=6)
    # mask: red = top, green = bottom, blue = bare skin
    mk = np.stack([mask == 1, mask == 2, mask == 0], 2).astype(np.float32)
    img(mk).resize((384, 384), Image.BILINEAR).save(f'{out}/{name}_m.webp', quality=80)
    rough = np.array([.55, .86, .84, .5, .6, .78], np.float32)[mask]
    rough = ndimage.gaussian_filter(rough, 2)
    lumA = lum(col)
    rough = np.clip(rough - (lumA - ndimage.gaussian_filter(lumA, 6)) * .6 - (spec - ndimage.gaussian_filter(spec, 30)) * .5, .3, 1)
    img(np.dstack([nrm[..., :2], rough])).resize((512, 512), Image.LANCZOS).save(f'{out}/{name}_n.webp', quality=74, method=6)

    q, bi = seam(pb, ph)
    # occlusion with the arms lowered
    def lower(p, P):
        out_ = P.copy()
        for sx, sh_, arm in ((1, 7, [7, 8, 9, 10, 11]), (-1, 13, [13, 14, 15, 16, 17])):
            w = (p['JW'] * np.isin(p['JI'], arm)).sum(1)[:, None]; a = -sx * 1.15; o_ = B['J'][sh_]
            Rm = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
            out_ += w * ((P - o_) @ Rm.T + o_ - P)
        return out_
    Q = lower(pb, pb['P']); QN = lower(pb, pb['P'] + pb['N'] * .01) - Q
    ao = occlude(np.r_[Q, ph['P']], np.r_[pb['T'], ph['T'] + len(Q)], Q, QN, .3)
    pk = Pack(J=r4(B['J']), f=o.get('f', 0), head=head, src=body, mean=[round(m, 3) for m in means[:2]], skin=r4(skinref), top=r4(topc), seam=[int(i) for i in bi])
    geometry(pk, pb['P'], pb['N'], np.c_[pb['UV'][:, 0], 1 - pb['UV'][:, 1]], pb['JI'], pb['JW'], pb['T'])
    pk.add('a', np.round(ao * 255).astype(np.uint8))
    pk.save(f'{out}/{name}.bin')
    print(name, len(pb['T']), len(q), flush=True)

def build_head(work, out, name):
    src, o = HEADS[name]
    H = load(work, src); S = 1024; hero = o.get('hero'); fem = 'Female' in src
    keys = ('P', 'N', 'UV', 'JI', 'JW', 'W', 'S', 'EW')
    pb, ph, po = part(H, 'body'), part(H, 'head', keys), part(H, 'opacity', keys)
    q, _ = seam(pb, ph)
    col = arr(tex(work, src, 'head', 'color'), S); nrm = arr(tex(work, src, 'head', 'normal'), S)
    col0, nrm0 = col.copy(), nrm.copy()
    sp = tex(work, src, 'head', 'specular'); spec = lum(arr(sp, S)) if sp else np.zeros((S, S), np.float32)
    eye, eyeR, lip, nose, jaw = H['lm']
    T = ph['T']; P = ph['P']
    iseye = ph['EW'][:, :2].sum(1)[T].mean(1) > .5
    G = sparse.coo_matrix((np.ones(T.size), (T.ravel(), np.roll(T, 1, 1).ravel())), shape=(len(P),) * 2)
    _, comp = connected_components(G, directed=False); tc = comp[T[:, 0]]
    pc = P[T].mean(1)
    main = tc[np.argmin(np.linalg.norm(pc - (eye * (0, 1, 1) + (0, -.03, .02)), axis=1))]
    mouth, extra, drop, cap, knit = (np.zeros(len(T), bool) for _ in range(5))
    for k in np.unique(tc):
        if k == main: continue
        sel = tc == k
        if iseye[sel].mean() > .5: continue
        m = pc[sel].mean(0) - lip
        if abs(m[0]) < .03 and abs(m[1]) < .04 and -.1 < m[2] < .01: mouth |= sel; continue
        e = pc[sel].mean(0) - eye; ext = np.ptp(pc[sel], 0).max()
        if o.get('cap'): cap |= sel
        elif o.get('knit'): knit |= sel
        elif (e[1] < -.1 and e[2] > -.1) or (ext < .02 and e[1] < -.02) or (o.get('crop') and e[1] < -.05): drop |= sel   # jewellery, ponytails
        elif ext >= .02: extra |= sel
    if drop.any():
        k = ~drop; ph = take(ph, k); iseye, mouth, extra, cap, knit = iseye[k], mouth[k], extra[k], cap[k], knit[k]; T = ph['T']; P = ph['P']
    # eyes turn about their own centres, on two extra bones
    eyes = [eye.copy(), eyeR.copy()]
    for i in range(2):
        v = ph['EW'][:, i] > .5
        if v.sum() > 8:
            E = P[v]; sol = np.linalg.lstsq(np.c_[2 * E, np.ones(len(E))], (E ** 2).sum(1), rcond=None)[0][:3]
            if np.linalg.norm(sol - eyes[i]) < .01: eyes[i] = sol
            ph['JI'][v] = [26 + i, 0, 0, 0]; ph['JW'][v] = [1, 0, 0, 0]; ph['S'][v] = 0
    tv = lambda t: np.isin(np.arange(len(P)), T[t]).astype(np.float32)
    cls = np.zeros(len(P), np.uint8); cls[T[extra]] = 5; cls[T[cap]] = 6; cls[T[knit]] = 6; cls[T[mouth]] = 2; cls[T[iseye]] = 1
    ph['cls'] = cls
    M = 512
    F, cov = texels(ph, M, np.c_[P, tv(iseye), tv(mouth), tv(extra), ph['EW'][:, 2], tv(cap | knit), ph['N']])
    up = lambda a: np.asarray(Image.fromarray(np.asarray(a, np.float32)).resize((S, S), Image.BILINEAR))
    down = lambda a: np.asarray(Image.fromarray(np.asarray(a, np.float32)).resize((M, M), Image.BILINEAR))
    bl = lambda a, s: ndimage.gaussian_filter(np.asarray(a, np.float32), s)
    X, Y, Z = F[..., 0], F[..., 1] - eye[1], F[..., 2] - eye[2]
    isE, isM, isX, lips, isC = F[..., 3] > .5, F[..., 4] > .5, F[..., 5] > .5, F[..., 6], F[..., 7] > .5
    inner = isE | isM; valid = cov & ~inner & ~isX & ~isC
    small = np.asarray(img(col).resize((M, M), Image.BILINEAR)).astype(np.float32) / 255
    cheek = valid & (np.abs(np.abs(X) - .04) < .012) & (np.abs(Y + .035) < .01) & (Z > -.03)
    fore = valid & (np.abs(X) < .02) & (np.abs(Y - .045) < .008) & (Z > -.02)
    skin = np.median(small[cheek], 0) if cheek.sum() > 10 else np.median(small[fore], 0)
    oval = (X / .062) ** 2 + ((Y + .02) / .075) ** 2
    front = ss(-.06, -.03, Z)
    crown = np.clip(ss(.085, .1, Y) + ss(-.13, -.15, Z) * ss(-.06, -.02, Y), 0, 1)
    sm = ndimage.gaussian_filter(small, (1.3, 1.3, 0)); c3 = sm / (sm.sum(-1, keepdims=True) + 1e-3); l0 = lum(small)
    tx_ = bl(np.abs(l0 - bl(l0, 2.5)), 5) / (bl(l0, 5) + .05)
    feat = np.dstack([c3[..., 0] * 6, c3[..., 1] * 6, np.log(lum(sm) + .03) * .8, bl(down(spec), 1.7) * 2, tx_ * 4])
    skin_s = valid & (((oval < .6) & (front > .9) & (np.abs(Y) > .012) & (lips < .1) & ((Y > -.05) | fem)) | ((Y < -.17) & (Z > -.1)))
    hair_s = cov & ~inner & ~isC & (crown > .9)
    if hair_s.sum() < 30: hair_s = cov & isX
    if o.get('knit'): hair_s = cov & isC
    def model(m):
        s_ = feat[m][::max(1, m.sum() // 3000)]; mu = np.median(s_, 0)
        return mu, np.maximum(np.percentile(np.abs(s_ - mu), 75, 0) * 1.6, [.1, .08, .2, .1, .15])
    if hair_s.sum() < 30 or o.get('bald'): hair = np.zeros_like(X); sep = 0
    else:
        (ms, sds), (mh, sdh) = model(skin_s), model(hair_s)
        ds = (((feat - ms) / sds) ** 2).sum(-1); dh = (((feat - mh) / sdh) ** 2).sum(-1)
        sep = float(np.sqrt((((ms - mh) / sds) ** 2).sum()))
        prior = ss(.05, .09, Y) * 2 + ss(-.09, -.14, Z) * ss(-.13, -.08, Y) * 2 - (1 - ss(.7, 1.5, oval)) * front * 8 - ss(-.1, -.15, Y) * 8 - ss(-.1, -.04, Z) * ss(-.03, -.06, Y) * 5
        ear = np.exp(-(((np.abs(X) - .078) / .012) ** 2 + ((Y + .012) / .03) ** 2 + ((Z + .085) / .02) ** 2))
        conf = o.get('conf', min(1, sep / 3.5))
        logit = np.clip((ds - dh) * .6, -6, 6) * conf + prior * (2 - conf) - 1.5 - ear * 6
        if o.get('beard'):
            ly = lip[1] - eye[1]
            zone = ss(ly + .04, ly + .02, Y) * ss(ly - .1, ly - .07, Y) * ss(-.1, -.07, Z)
            logit = np.maximum(logit, (np.clip((ds - dh) * .6, -6, 6) - 1) * zone - (1 - zone) * 9)
        logit = logit + o.get('bias', 0) * (1 - (1 - ss(.7, 1.2, oval)) * front) * ss(-.12, -.06, Y)
        hair = 1 / (1 + np.exp(-logit)) * (1 - ss(.3, .8, lips))
    if o.get('beard'):
        # beards are darker or greyer than the skin around them
        ly = lip[1] - eye[1]; ax = np.abs(X)
        top = np.interp(ax, [0, .012, .022, .03, .045, .058, .066, .075], [ly + .022, ly + .021, ly + .015, ly + .008, ly + .014, ly + .03, ly + .06, ly + .07])
        zone = ss(top + .006, top - .006, Y) * ss(ly - .1, ly - .07, Y) * ss(-.1, -.08, Z) * valid
        c0 = sm / (sm.sum(-1, keepdims=True) + 1e-3); rc = skin / skin.sum()
        diff = np.maximum(ss(.8, .6, lum(sm) / lum(skin)), ss(.025, .05, rc[0] - c0[..., 0]))
        hair = np.maximum(hair, diff * zone * (1 - ss(.3, .8, lips)))
    # hair painted onto the neck and chest belongs to the source's own hairstyle; take it off
    chest = valid & (Y < -.1) & ((Z > -.1) | (Y < -.17)) & (np.abs(X) < .2)
    if fem:
        c0 = small / (small.sum(-1, keepdims=True) + 1e-3); rc = skin / skin.sum()
        odd = chest & ((l0 < lum(skin) * .72) | (np.abs(c0[..., :2] - rc[:2]).sum(-1) > .07) | (hair > .3))
        odd = ndimage.binary_dilation(ndimage.binary_opening(odd, iterations=1), iterations=4) & chest
        if odd.sum() > 200:
            w = (valid & ~odd & (Y < -.06) & (hair < .3)).astype(np.float32)
            fill = np.zeros_like(small); got = np.zeros_like(w)
            for sg in (6, 16, 40):
                bw = bl(w, sg); f_ = ndimage.gaussian_filter(small * w[..., None], (sg, sg, 0)) / (bw[..., None] + 1e-5)
                a_ = np.clip(bw * 4, 0, 1) * (1 - got); fill += f_ * a_[..., None]; got += a_
            fill += skin * (1 - got)[..., None]
            mm = up(bl(odd, 2.))[..., None]
            col = col * (1 - mm) + np.dstack([up(fill[..., i]) for i in range(3)]) * (1 + noise(S, 2, 8)[..., None] * .015) * mm
            nrm = nrm * (1 - mm) + .5 * mm
        hair = np.where(chest, 0, hair)
    hair = np.where(inner | isC, 0, bl(np.maximum(hair, isX * 1.), 1.2))
    hm = (hair > .6) & cov
    hstat = np.percentile(l0[hm], [5, 50, 97]) if hm.sum() > 20 else np.array([.1, .2, .3])
    hairw = np.where(inner | isC, 0, np.maximum(hair, bl(ndimage.grey_dilation(hair, size=5), 1.5) * .7))
    # roughness: oilier over the brow, nose and lips
    tz = np.clip(np.exp(-((X / .03) ** 2 + ((Y - .045) / .015) ** 2)) + np.exp(-((X / .012) ** 2 + ((Y + .02) / .03) ** 2)), 0, 1) * front
    hr = .54 - tz * .08 - np.clip(lips, 0, 1) * .12
    hr = hr * (1 - hair) + .5 * hair
    hr = np.where(isM, .32, np.where(isE, .07, hr))
    rough = np.where(up(inner) > .5, up(hr), np.clip(up(hr) - (spec - .08) * .5 * (1 - up(hair)), .3, .85))
    # paint out chains on the neck
    zone = (Y < -.13) & (Z > -.09) & (np.abs(X) < .07) & valid & (hair < .3)
    if fem and zone.any():
        c0 = small / (small.sum(-1, keepdims=True) + 1e-3); rc = skin / skin.sum()
        mark = zone & ((l0 < ndimage.median_filter(l0, 9) - .04) | (np.abs(c0[..., :2] - rc[:2]).sum(-1) > .06))
        mark = ndimage.binary_dilation(mark, iterations=3) & zone
        w = (zone & ~mark).astype(np.float32); bw = bl(w, 7)
        fill = ndimage.gaussian_filter(small * w[..., None], (7, 7, 0)) / (bw[..., None] + 1e-4); fill = np.where((bw < .05)[..., None], skin, fill)
        fill = np.dstack([up(fill[..., i]) for i in range(3)]); mm = up(bl(mark, 1.5))[..., None]
        col = col * (1 - mm) + fill * mm; nrm = nrm * (1 - mm) + .5 * mm
    if o.get('age') and name not in SK.LOOKS:
        l = lum(col); hp = l - bl(l, 5); sk = up((1 - hair) * ~inner)[..., None]
        col = np.clip(col + hp[..., None] * o['age'] * sk, 0, 1)
        spk = (ss(1.6, 2.4, noise(S, 3.5, 51)) * o['age'] * .5)[..., None] * sk
        col = col * (1 - spk) + col * np.array([.8, .7, .62]) * spk
        nrm = np.clip(.5 + (nrm - .5) * (1 + o['age'] * .6), 0, 1)
    # the inside of the mouth sits in shadow
    deep = np.where(isM, ss(-.06, -.005, F[..., 2] - lip[2]), 1.)
    col = col * up(np.where(isM, .6 + .4 * deep, 1.))[..., None]
    col = bleed(col, ndimage.binary_dilation(up(cov) > .3, iterations=6))
    curv, cav = SK.scatter_maps(np.dstack([F[..., :3], F[..., 8:11]]), cov & ~inner, ss(-.16, -.12, Y) * ss(-.12, -.07, Z))
    if hero:
        # the leads keep the full detail of the source, with every edit made above carried over
        S2 = 2048; big = lambda a: np.asarray(Image.fromarray(np.asarray(a, np.float32)).resize((S2, S2), Image.BILINEAR))
        c2 = arr(fine(work, src, 'head', 'color'), S2); n2 = arr(fine(work, src, 'head', 'normal'), S2)
        dc = col - col0; dn = nrm - nrm0
        c2 = np.clip(c2 + np.dstack([big(dc[..., i]) for i in range(3)]), 0, 1); n2 = np.clip(n2 + np.dstack([big(dn[..., i]) for i in range(3)]), 0, 1)
        sk = big(bl((1 - hair) * valid, 1.5)); red_ = (small[..., 0] - small[..., 1]) - (skin[0] - skin[1])
        lp = big(bl(ss(.04, .1, red_) * (np.abs(Y - (lip[1] - eye[1])) < .014) * (np.abs(X) < .03) * (Z > 0) * valid, 1.))
        c2, n2, r2 = SK.complexion(name, c2, n2, big(rough), np.dstack([F[..., :3], F[..., 8:11]]), sk, lp, H['lm'], fem)
        c2 = bleed(c2, ndimage.binary_dilation(big(cov) > .3, iterations=12))

    oc = tex(work, src, 'opacity', 'color') if po is not None else None
    if oc is None: po = None
    nlash = 0
    if po is not None:
        c = po['P'][po['T']].mean(1); lash = np.linalg.norm(np.c_[np.abs(c[:, 0]), c[:, 1:]] - eye, axis=1) < .03
        if o.get('crop'):
            po = take(po, lash) if lash.any() else None
            if po is not None: lash = np.ones(len(po['T']), bool)
    parts = [ph]
    R = 1024 if hero else 640
    strip = 0
    if po is not None:
        po['cls'] = np.full(len(po['P']), 3, np.uint8); po['cls'][po['T'][lash]] = 4
        po['T'] = np.r_[po['T'][lash], po['T'][~lash]]   # lashes first, so a hat can drop the rest
        nlash = int(lash.sum()); strip = S // 2 if nlash < len(po['T']) and len(po['T']) > 500 else S // 4
    AH = S + strip
    A = np.ones((AH, S, 4), np.float32); A[:S, :, :3] = col
    D = np.full((AH, S, 3), .5, np.float32); D[:S] = np.dstack([nrm[..., :2], rough])
    K = np.zeros((AH, S), np.float32); K[:S] = up(hairw)
    K2 = np.zeros((AH, S, 2), np.float32); K2[...] = (.3, 1.); K2[:S] = np.dstack([up(curv), up(cav)])
    uv = np.clip(ph['UV'], 0, 1); ph['UV'] = np.c_[uv[:, 0], (1 - uv[:, 1]) * S / AH]
    if po is not None:
        oa = np.asarray(oc.convert('RGBA')).astype(np.float32) / 255
        lo, hi = np.clip(po['UV'].min(0) - .01, 0, 1), np.clip(po['UV'].max(0) + .01, 0, 1)
        h0, w0 = oa.shape[:2]
        crop = oa[int((1 - hi[1]) * h0):int(math.ceil((1 - lo[1]) * h0)), int(lo[0] * w0):int(math.ceil(hi[0] * w0))]
        crop = np.dstack([bleed(crop[..., :3], crop[..., 3] > .4), crop[..., 3]])
        A[S:] = np.asarray(img(crop).resize((S, strip), Image.LANCZOS)).astype(np.float32) / 255
        u = (po['UV'] - lo) / (hi - lo); po['UV'] = np.c_[u[:, 0], (S + (1 - u[:, 1]) * strip) / AH]
        if (~lash).any():
            lp = {'UV': np.c_[u[:, 0], u[:, 1]], 'T': po['T'][nlash:]}
            K[S:] = ndimage.binary_dilation(raster(lp, 256, np.ones(len(lp['T']))) > 0, iterations=3).repeat(S // 256, 1).repeat(strip // 256, 0)
        parts.append(po)
    sz = lambda k: (int(S * k), int(AH * k))
    k = R / S
    if hero:
        A2 = np.asarray(img(A).resize(sz(2), Image.LANCZOS)).astype(np.float32) / 255; A2[:S2, :, :3] = c2
        if po is not None:
            ob = np.asarray(fine(work, src, 'opacity', 'color').convert('RGBA')).astype(np.float32) / 255; h1, w1 = ob.shape[:2]
            cr = ob[int((1 - hi[1]) * h1):int(math.ceil((1 - lo[1]) * h1)), int(lo[0] * w1):int(math.ceil(hi[0] * w1))]
            A2[S2:] = np.asarray(img(np.dstack([bleed(cr[..., :3], cr[..., 3] > .4), cr[..., 3]])).resize((S2, strip * 2), Image.LANCZOS)).astype(np.float32) / 255
        img(A2 if po is not None else A2[..., :3]).resize(sz(1.5), Image.LANCZOS).save(f'{out}/h_{name}.webp', quality=82, method=6, alpha_quality=85, exact=True)
        D[:S] = np.asarray(img(np.dstack([n2[..., :2], r2])).resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
        img(D).save(f'{out}/h_{name}_n.webp', quality=82, method=6)
    else:
        img(A if po is not None else A[..., :3]).resize(sz(k), Image.LANCZOS).save(f'{out}/h_{name}.webp', quality=76, method=6, alpha_quality=80, exact=True)
        img(D).resize(sz(.375), Image.LANCZOS).save(f'{out}/h_{name}_n.webp', quality=74, method=6)
    # mask: red hair, green curvature, blue openness of creases
    img(np.dstack([K, K2])).resize(sz(.5 if hero else .25), Image.BILINEAR).save(f'{out}/h_{name}_m.webp', quality=80)

    cat = lambda k: np.concatenate([p[k] for p in parts])
    offs = np.cumsum([0] + [len(p['P']) for p in parts])
    TT = np.concatenate([p['T'] + offs[i] for i, p in enumerate(parts)])
    PP, NN, C = cat('P'), cat('N'), cat('cls')
    ao = occlude(np.r_[ph['P'], pb['P']], np.r_[ph['T'], pb['T'] + len(ph['P'])], PP, NN, .12, cell=.006)
    ao = np.where(C >= 3, .6 + .4 * ao, ao)
    # how strongly each vertex follows the seam, and which seam point
    d, j = cKDTree(q).query(PP); follow = (1 - ss(0, .08, d)) * (C == 0)
    warp = SK.sculpt(name, H['lm'])
    PP = np.where((C == 1)[:, None], PP, PP + (warp(PP) - PP) * (1 - follow[:, None])).astype(np.float32)
    lipw = warp(lip[None].astype(np.float32))[0]
    hp = ph['P'][ph['cls'] == 0]; top = hp[hp[:, 1] > eye[1] + .03]
    lo3, hi3 = np.percentile(top, 1, 0), np.percentile(top, 99.5, 0)
    pk = Pack(src=src, at=r4(H['J'][5]), eye=r4(eye), eyes=r4(eyes), lip=r4(lipw), hero=int(bool(hero)), pores=SK.LOOKS.get(name, {}).get('pores', 1.), seam=r4(q), skin=r4(skin), hair=r4(hstat),
              skull=r4((min(hi3[0], .088), hi3[1], lo3[2], hi3[2])), cap=int(bool(o.get('cap'))),
              opaque=len(ph['T']) * 3, lash=nlash * 3, f=int(fem), asp=round(AH / S, 3))
    geometry(pk, PP, NN, cat('UV'), cat('JI'), cat('JW'), TT)
    pk.add('c', C); pk.add('a', np.round(ao * 255).astype(np.uint8))
    pk.add('s', np.c_[np.round(follow * 255), j].astype(np.uint8))
    sc = .03; qd = np.clip(np.round(cat('S') / sc * 127), -127, 127).astype(np.int8)
    on = np.nonzero(np.abs(qd).max((1, 2)) > 1)[0]
    pk.meta.update(sh=list(SHAPES), sc=sc)
    pk.add('si', on.astype(np.uint16)); pk.add('sd', qd[on].transpose(1, 0, 2))
    pk.save(f'{out}/h_{name}.bin')
    print(name, len(TT), len(on), round(sep, 2), round(float(hm.mean()), 2), flush=True)

def build(work, out, name):
    if name.startswith('h:'): build_head(work, out, name[2:])
    else: build_body(work, out, name)

if __name__ == '__main__':
    work, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    from multiprocessing import Pool
    from functools import partial
    names = sys.argv[3:] or list(BODIES) + ['h:' + h for h in HEADS]
    with Pool(4) as pool: pool.map(partial(build, work, out), names, 1)
    if not sys.argv[3:]:
        keep = set(BODIES) | {'h_' + h for h in HEADS}
        for f in os.listdir(out):
            stem = f.split('.')[0]; stem = stem[:-2] if stem.endswith(('_n', '_m')) else stem
            if stem not in keep: os.remove(f'{out}/{f}')
