"""Builds the cast: skinned meshes, atlased textures with clothing masks, and motion clips.
   python3 cast.py RB_DIR EXTRACT_DIR"""
import sys, os, glob, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial.transform import Rotation as Rot
from multiprocessing import Pool
from pack import Pack, q16, ASSETS, GAME
from rig import HUMAN, BEAST, BIRD

RB, EX = sys.argv[1], sys.argv[2]
HB = [b[0] for b in HUMAN]
DROP = {'soldier2', 'suit3', 'casual2', 'plaid'}
LEADS = {'casual', 'suit', 'sweater', 'shirt', 'soldier', 'soldier3', 'woman3', 'beard', 'oldman'}
CLEAN = {'soldier', 'soldier3', 'beard', 'boy', 'girl'}  # flatten loud patterns so they can be recoloured


def img(k, pat):
    f = sorted(glob.glob(f'{RB}/{k}/*{pat}*'))
    return Image.open(f[0]) if f else None


def arr(im, n): return np.asarray(im.convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255


def lum(c): return c @ np.array([0.3, 0.59, 0.11], np.float32)


def weld(d, pre, uvmap, keep):
    co, w, uv, nr, tl, tv, tm = [d[pre + k] for k in ('co', 'w', 'uv', 'nr', 'tl', 'tv', 'tm')]
    sel = np.isin(tm, keep); tl, tv, tm = tl[sel], tv[sel], tm[sel]
    if not len(tl): return None
    L = tl.ravel(); V = tv.ravel(); M = np.repeat(tm, 3)
    U = uv[L].copy()
    for m in keep:
        s = M == m; U[s] = uvmap(m, np.clip(U[s], 0.002, 0.998))
    N = nr[L]
    key = np.column_stack([V, np.round(U * 4096), np.round(N * 12)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    idx = inv.reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    W = w[V[first]]
    bi = np.argsort(-W, 1)[:, :4]; bw = np.take_along_axis(W, bi, 1); bw /= np.maximum(bw.sum(1, keepdims=True), 1e-9)
    bw8 = np.round(bw * 255).astype(int); bw8[:, 0] += 255 - bw8.sum(1)
    bi[bw8 == 0] = 0
    return dict(p=co[V[first]], n=N[first], uv=U[first], bi=bi, bw=bw8, i=idx)


def put(pk, m):
    q, box = q16(m['p'])
    return dict(box=box, p=pk.add(q, 'uint16'), n=pk.add(np.round(m['n'] * 127), 'int8'), uv=pk.add(np.round(m['uv'] * 65535), 'uint16'),
                bi=pk.add(m['bi'], 'uint8'), bw=pk.add(m['bw'], 'uint8'), i=pk.add(m['i'], 'uint16'))


def raster(d, mat, n, fn):
    im = Image.new('L', (n, n), 0); dr = ImageDraw.Draw(im)
    for t, l, m in zip(d['tv'], d['tl'], d['tm']):
        if m != mat: continue
        v = fn(d['co'][t].mean(0), d['w'][t].mean(0))
        dr.polygon([(u * n, (1 - vv) * n) for u, vv in d['uv'][l]], fill=v)
    a = np.asarray(im).copy()
    ind = ndimage.distance_transform_edt(a == 0, return_distances=False, return_indices=True)
    return a[ind[0], ind[1]]


def skinlike(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    return (r > 0.35) & (r > g * 1.12) & (g > b * 1.02) & (r - b > 0.12) & (r - b < 0.5) & (g / np.maximum(r, 1e-3) > 0.55)


def flatten(c, nrm, mask, strength=1.0):
    """Replace a printed pattern with plain cloth shaded by its normal map."""
    shade = 0.5 + (nrm[..., 1] - 0.5) * 0.9 + (nrm[..., 0] - 0.5) * 0.4
    l = lum(c)
    broad = ndimage.gaussian_filter(np.where(mask, l, l[mask].mean() if mask.any() else .5), 24 * l.shape[0] / 512)
    shade = shade * (0.85 + 0.15 * broad / max(broad[mask].mean(), 1e-3)) if mask.any() else shade
    rng = np.random.default_rng(1); shade = shade + ndimage.gaussian_filter(rng.standard_normal(l.shape), 1.0) * 0.03
    out = c.copy(); out[mask] = np.clip(c[mask] * (1 - strength) + shade[mask, None] * strength, 0.05, 1)
    return out


def person(k):
    d = dict(np.load(f'{EX}/{k}.npz'))
    mats = list(d['mats'])
    body = next(i for i, m in enumerate(mats) if 'body' in m); head = next(i for i, m in enumerate(mats) if 'head' in m)
    hair = next((i for i, m in enumerate(mats) if 'opacity' in m), None)
    N = 1024 if k in LEADS else 640
    bc, hc = arr(img(k, 'body_color'), N), arr(img(k, 'head_color'), N)
    bn, hn = arr(img(k, 'body_normal'), N), arr(img(k, 'head_normal'), N)
    bi = {b: i for i, b in enumerate(HB)}
    hip = d['P'][0][1]
    grp = lambda w, *ns: sum(w[bi[n]] for n in ns)

    def region(c, w):
        if grp(w, 'handL', 'handR') > 0.5: return 4
        if grp(w, 'footL', 'footR', 'toeL', 'toeR') > 0.5 or c[1] < 0.11 * hip: return 3
        if grp(w, 'thighL', 'thighR', 'shinL', 'shinR') > 0.6 and c[1] < hip * 1.02: return 2
        if c[1] < hip * 0.98 and abs(c[0]) < 0.3: return 2
        return 1
    reg = raster(d, body, N, region)
    skin = (reg == 4) | (skinlike(bc) & (k in ('party', 'woman', 'woman2', 'woman4', 'girl')))
    if k in ('party',):
        skin = ndimage.binary_opening(skin, iterations=1) | (reg == 4)
    mask = np.where(skin, 0, reg)
    if k in CLEAN:
        bc = flatten(bc, bn, (mask == 1) | (mask == 2))
        if k == 'girl': bc = flatten(bc, bn, mask == 3)
    if k == 'officer':  # drop the gold braid; this uniform is always recoloured, so store it mid grey
        gold = (bc[..., 0] > 0.35) & (bc[..., 2] < bc[..., 0] * 0.6) & (mask > 0)
        bc[gold] = 0.12
        bc = flatten(bc, bn, (mask == 1) | (mask == 2), 0.85)
    # clothing painted on the head sheet
    yy, xx = np.mgrid[0:N, 0:N] / N
    hmask = np.zeros((N, N), np.uint8)
    hreg = raster(d, head, N, lambda c, w: 1 if (grp(w, 'head', 'jaw') < 0.5 and c[1] < d['P'][bi['head']][1] + 0.02) else 2)
    corner = (yy > 0.56) & (xx > 0.36)
    cloth = corner & (hreg == 1) & ~skinlike(hc) & (lum(hc) > 0.03)
    if k.startswith('soldier'): cloth = (yy > 0.52) & (xx > 0.3) & ~skinlike(hc) & (lum(hc) > 0.05)
    if k in ('girl', 'woman3', 'woman4', 'sweater', 'woman2', 'woman', 'party', 'nurse'): cloth = cloth & False
    if k == 'officer':
        cap = (yy > 0.6) & (xx > 0.4); hc[cap] = lum(hc[cap])[:, None] * 0.6
    if cloth.any():
        if k in CLEAN: hc = flatten(hc, hn, cloth)
        hmask[cloth] = 1
    means = []
    for r in (1, 2, 3):
        s = mask == r; means.append(round(float(np.mean(((lum(bc)[s]) ** 2.2))) if s.sum() > 50 else 0.2, 4))
    col = np.concatenate([bc, hc], 1)
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{ASSETS}/c_{k}.webp', quality=80, method=5)
    mk = np.concatenate([mask, hmask], 1).astype(np.float32) / 3
    nm = np.concatenate([bn, hn], 1); nm = np.dstack([nm[..., 0], nm[..., 1], mk])
    nm = nm.reshape(N // 2, 2, N, 2, 3)
    small = np.dstack([nm[..., 0].mean((1, 3)), nm[..., 1].mean((1, 3)), nm[:, 0, :, 0, 2]])
    Image.fromarray((np.clip(small, 0, 1) * 255).astype(np.uint8)).save(f'{ASSETS}/cn_{k}.webp', quality=85, method=5)

    uvmap = lambda m, u: np.column_stack([u[:, 0] * 0.5 + (0.5 if m == head else 0), u[:, 1]])
    pk = Pack()
    pk.head.update(m=put(pk, weld(d, '', uvmap, [body, head])), lo=put(pk, weld(d, 'lo_', uvmap, [body, head])))
    if hair is not None:
        hm = weld(d, '', lambda m, u: u, [hair])
        if hm is not None:
            pk.head['hair'] = put(pk, hm)
            img(k, 'opacity').convert('RGBA').resize((384, 384), Image.LANCZOS).save(f'{ASSETS}/ch_{k}.webp', quality=78, method=5)
    pk.head['P'] = [round(float(v), 4) for v in d['P'].ravel()]
    pk.head['Q'] = [round(float(v), 5) for v in Rot.from_matrix(d['R']).as_quat().ravel()]
    pk.write(f'c_{k}')
    co = d['co']; hw = d['w'][:, bi['head']] + d['w'][:, bi['jaw']] > 0.8
    hp = co[hw & (co[:, 1] > d['eye'][1] - 0.02)]
    tw = co[(abs(co[:, 1] - (hip + 0.12)) < 0.04) & (abs(co[:, 0]) < 0.3)]
    return k, dict(h=round(float(co[:, 1].max()), 3), eye=[round(float(v), 3) for v in d['eye']], hip=round(float(hip), 3),
                   head=[round(float(v), 3) for v in (*hp.min(0), *hp.max(0))], waist=[round(float(v), 3) for v in (tw[:, 0].max(), tw[:, 2].min(), tw[:, 2].max())],
                   lum=means, hair=hair is not None)


def beast(k):
    d = dict(np.load(f'{EX}/{k}.npz'))
    pk = Pack(); uv = lambda m, u: u
    pk.head.update(m=put(pk, weld(d, '', uv, [0])), lo=put(pk, weld(d, 'lo_', uv, [0])))
    pk.head['P'] = [round(float(v), 4) for v in d['P'].ravel()]
    pk.write(f'c_{k}')
    n = 256 if k == 'sparrow' else 768
    img(k, 'color').convert('RGB').resize((n, n), Image.LANCZOS).save(f'{ASSETS}/c_{k}.webp', quality=75, method=5)
    co = d['co']
    return k, dict(h=round(float(co[:, 1].max()), 3), len=round(float(np.ptp(co[:, 2])), 3), beast=1)


MOVING = {'walk', 'walkslow', 'limp', 'walkdrunk', 'run', 'jog', 'fwalk'}
ONESHOT = {'shrug', 'wave', 'fwave', 'knock', 'cough', 'drink', 'photo', 'laugh', 'present'}


def clips():
    ref = {'m': dict(np.load(f'{EX}/suit.npz')), 'f': dict(np.load(f'{EX}/woman.npz'))}
    pk = Pack(); meta = {}
    par = [HB.index(p) if p else -1 for _, _, p in HUMAN]
    for f in sorted(glob.glob(f'{EX}/anim_*.npz')):
        k = os.path.basename(f)[5:-4]; d = np.load(f); g = 'f' if k[0] == 'f' else 'm'
        R, P, H = d['R'], d['P'].copy(), d['H']
        n = len(R); dur = (n - 1) / 30
        speed = 0.0
        if k in MOVING:
            tr = H[-1] - H[0]; speed = float(np.linalg.norm(tr[[0, 2]]) / dur)
            P -= (H - H[0])[:, None]
            fps = 30
        else:
            fps = 15; P -= H[:, None] * [1, 0, 1]
            lim = 150 if k in ONESHOT else 120
            R, P = R[:lim + 1], P[:lim + 1]
        step = 30 // fps
        R, P = R[::step], P[::step]
        # world delta from the reference rest pose
        D = R @ np.transpose(ref[g]['R'], (0, 2, 1))[None]
        L = D.copy()
        for i, p in enumerate(par):
            if p >= 0: L[:, i] = np.transpose(D[:, p], (0, 2, 1)) @ D[:, i]
        q = Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), len(HB), 4)
        root = P[:, 0] / ref[g]['P'][0][1]
        if k not in MOVING:
            root[:, [0, 2]] -= root[:, [0, 2]].mean(0) if not k.endswith(('sit', 'sittable', 'sitthink')) else 0
            # close the loop
            m = min(12, len(q) // 4)
            for j in range(m):
                t = (j + 1) / m; t = t * t * (3 - 2 * t); i = len(q) - m + j
                b = q[0] * np.sign((q[i] * q[0]).sum(1, keepdims=True) + 1e-9)
                v = q[i] * (1 - t) + b * t; q[i] = v / np.linalg.norm(v, axis=1, keepdims=True)
                root[i] = root[i] * (1 - t) + root[0] * t
        for i in range(1, len(q)):
            q[i] *= np.where((q[i] * q[i - 1]).sum(1, keepdims=True) < 0, -1, 1)
        meta[k] = dict(n=len(q), fps=fps, g=g, v=round(speed, 3), q=pk.add(np.round(q * 4095), 'int16'), r=pk.add(np.round(root * 8000), 'int16'))
        print(k, len(q), round(speed, 2), root[0].round(2))
    pk.head = meta; pk.write('anim')


if __name__ == '__main__':
    ks = sorted(k for k in os.listdir(RB) if k != 'anim' and k not in DROP)
    beasts = ['horse', 'dog', 'beagle', 'sparrow']
    with Pool(4) as p:
        meta = dict(p.map(person, [k for k in ks if k not in beasts])); meta.update(p.map(beast, beasts))
    clips()
    rigs = {n: [[b, [x[0] for x in r].index(pa) if pa else -1] for b, _, pa in r] for n, r in (('human', HUMAN), ('beast', BEAST), ('bird', BIRD))}
    with open(f'{GAME}/js/castmeta.js', 'w') as f:
        f.write('// Generated by tests/slaughterhouse-five/art/cast.py\n')
        f.write(f'export const RIGS = {json.dumps(rigs, separators=(",", ":"))};\n')
        f.write(f'export const CAST = {json.dumps(meta, separators=(",", ":"))};\n')
