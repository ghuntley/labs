"""Imports scanned or authored glTF models as props."""
import os, re, math
import numpy as np, cv2
import kitgeo
from . import gltf, sources, uvmap, geo
from .common import load_img, srgb2lin, lin2srgb, lin, r3
from .asset import Model, TexSet, prop_params, make_lods


def _alpha_for(src, cpath):
    """Poly Haven keeps opacity in a separate map."""
    if not src or not isinstance(cpath, str): return None
    f = sources.ph_files(src); base = os.path.basename(cpath)
    stem = re.sub(r'_(diff|diffuse|col|basecolor)[^/]*$', '', base, flags=re.I)
    cands = [k for k in f if re.search(r'alpha|opacity|mask', k, re.I)]
    if not cands: return None
    pre = stem[len(src):].strip('_') if stem.startswith(src) else ''
    pick = [k for k in cands if pre and pre.lower() in k.lower()] or [k for k in cands if k.lower() in ('alpha', 'opacity', 'mask')] or cands
    e = f[pick[0]].get('1k') or next(iter(f[pick[0]].values())); fmt = 'png' if 'png' in e else 'jpg'
    return sources.save(e[fmt]['url'], os.path.join(os.path.dirname(cpath), f'{pick[0]}.{fmt}'))


def _bleed(c, a):
    m = a > 0.4
    return uvmap.fill(c, m) if m.any() and not m.all() else c


def grade(c, sat=1.0, gain=1.0, tint=None, lo=0.02, hi=0.85):
    """Keep albedo plausible and apply optional regrading. c is sRGB."""
    l = srgb2lin(c); L = (l @ np.float32([0.2126, 0.7152, 0.0722]))[..., None]
    l = (L + (l - L) * sat) * gain
    if tint is not None: l = l * lin(tint)
    return lin2srgb(np.clip(l, lo * 0.5, hi))


def _dye(c, color, lo=0.35, hi=1.0):
    """Re-dye the texels whose brightness lies in lo..hi (upholstery, say), keeping their weave and shading."""
    l = c @ np.float32([0.3, 0.59, 0.11]); w = np.clip((l - lo) / 0.08, 0, 1) * np.clip((hi - l) / 0.08, 0, 1) if hi < 1 else np.clip((l - lo) / 0.08, 0, 1)
    if w.sum() < 10: return c
    L = srgb2lin(c); lum = L @ np.float32([0.2126, 0.7152, 0.0722]); mu = float((lum * w).sum() / w.sum())
    d = lin2srgb(np.clip(lin(color) * (lum / max(mu, 1e-3))[..., None], 0, 0.9))
    return (c * (1 - w[..., None]) + d * w[..., None]).astype(np.float32)


def load(id, src, tris=4000, res=1024, only=None, drop=None, yaw=0.0, scale=1.0, mount='floor', height=None, glass=True, emit=None,
         tint=None, sat=1.0, gain=1.0, rough=None, metal=None, foliage=False, pitch=0.0, roll=0.0, origin=None, swap=None, flames=None, arrange=None, dye=None, glow=None, **_):
    ph = None
    if src.startswith(('polyhaven:', 'ph:')):
        ph = src.split(':', 1)[1]; path = sources.ph_model(ph, '2k' if res > 1024 else '1k')
    else: path = src
    parts, mats = gltf.read(path)
    if only: parts = [p for p in parts if re.search(only, p['name']) or re.search(only, p['top'] or '')]
    if drop: parts = [p for p in parts if not (re.search(drop, p['name']) or re.search(drop, mats[p['mat']]['name']))]
    if arrange:
        # compose a group from separate pieces of one source: [(pattern, x, y, z, yaw degrees)]
        made = []
        for pat, x, y, z, a in arrange:
            ps = [p for p in parts if re.search(pat, p['name'])]
            Q = np.concatenate([p['P'] for p in ps]); lo_, hi_ = Q.min(0), Q.max(0)
            F = geo.xf(x, y, z, math.radians(a)) @ geo.T(-(lo_[0] + hi_[0]) / 2, -lo_[1], -(lo_[2] + hi_[2]) / 2)
            made += [dict(p, P=geo.tp(F, p['P']), N=geo.td(F, p['N'])) for p in ps]
        parts = made
    if not parts: raise ValueError(f'{id}: nothing selected in {src}')
    total = sum(len(p['I']) for p in parts)
    if foliage: total = max(1, sum(len(p['I']) for p in parts if mats[p['mat']]['mode'] != 'OPAQUE'))
    by = {}
    for p in parts: by.setdefault(p['mat'], []).append(p)
    groups = []
    for mi, ps in by.items():
        m = mats[mi]; mn = m['name'].lower()
        off = np.cumsum([0] + [len(p['P']) for p in ps[:-1]])
        P = np.concatenate([p['P'] for p in ps]); N = np.concatenate([p['N'] for p in ps]); UV = np.concatenate([p['UV'] for p in ps]) * [1, -1] + [0, 1]
        I = np.concatenate([p['I'] + o for p, o in zip(ps, off)])
        km = kitgeo.Mesh(P, I, nrm=N, uv=UV)
        target = max(24, int(tris * len(I) / total))
        if foliage and m['mode'] == 'OPAQUE': target = min(target, max(600, tris // 4))
        if len(I) > target * 1.15:
            J, _ = kitgeo.simplify(km, target, err=0.01)
            if len(J) > target * 1.3: J, _ = kitgeo.simplify(km, target, err=0.05, flags=kitgeo.PERMISSIVE)
            if len(J) > target * 1.6: J, _ = kitgeo.simplify(km, target, err=0.2, flags=kitgeo.PERMISSIVE | kitgeo.PRUNE)
            u, inv = np.unique(J, return_inverse=True); km = km.remap(u, inv.reshape(-1, 3), [len(J)])
        groups.append([km, m, mn])

    # transform and origin
    R = geo.xf(0, 0, 0, math.radians(yaw), math.radians(pitch), math.radians(roll), scale)
    allP = np.concatenate([geo.tp(R, g[0].pos) for g in groups]); lo, hi = allP.min(0), allP.max(0)
    if height: k = height / (hi[1] - lo[1]); R = geo.Sc(k) @ R; lo, hi = lo * k, hi * k
    c = (lo + hi) / 2
    o = {'floor': [c[0], lo[1], c[2]], 'surface': [c[0], lo[1], c[2]], 'wall': [c[0], c[1], lo[2]], 'ceiling': [c[0], hi[1], c[2]], 'hand': list(c)}[mount]
    if origin == 'keep': o = [0, 0, 0]
    elif origin == 'wallbase': o = [c[0], lo[1], lo[2]]
    elif origin is not None: o = origin
    M = geo.T(*(-np.asarray(o, float))) @ R

    tex, meshes, found = {}, [], []
    ntex = sum(1 for g in groups if g[1]['c'])
    sets = []
    for gi, (km, m, mn) in enumerate(groups):
        km = km.transformed(M)
        if flames and re.search(flames[0], mn):
            # each separate flame becomes an fx socket; the group shares one light
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components
            _, wid = geo.weld(km.pos, 2e-3); W = wid[km.idx]; n = len(km)
            _, comp = connected_components(coo_matrix((np.ones(len(W) * 2), (np.r_[W[:, 0], W[:, 1]], np.r_[W[:, 1], W[:, 2]])), shape=(n, n)), directed=False)
            pts = []
            for c in np.unique(comp[W[:, 0]]):
                q = km.pos[np.unique(km.idx[comp[W[:, 0]] == c])]; ctr = q.mean(0); ctr[1] = q[:, 1].min()
                if all(np.linalg.norm(ctr - o) > 0.03 for o in pts): pts.append(ctr)
            found.extend(r3(q, 3) for q in pts)
            col = r3(lin('#ffb050'), 3); km.materials = [prop_params(None, col, 0.5, 0, 'emissive', emissive=col, emissiveIntensity=12, emit=False, cast=False, flame=True, doubleSide=True)]
            meshes.append(km); continue
        isglass = m['glass'] or ('glass' in mn and not m['c']) or (m['mode'] == 'BLEND' and 'glass' in mn)
        if isglass:
            if not glass: continue
            km.materials = [prop_params(None, (0.6, 0.65, 0.65), 0.05, 0, 'glass', opacity=0.15, cast=False, avg=[0.5, 0.5, 0.5])]; meshes.append(km); continue
        if emit and re.search(emit[0], mn):
            col = r3(lin(emit[1]), 3); km.materials = [prop_params(None, col, 0.5, 0, 'emissive', emissive=col, emissiveIntensity=emit[2], emit=False, cast=False)]; meshes.append(km); continue
        if not m['c']:
            col = r3(m['col'][:3], 3)
            km.materials = [prop_params(None, col, m['rough'], m['metal'], avg=col)]; meshes.append(km); continue
        S = res
        c4 = load_img(m['c'], 'RGBA', S); c = c4[..., :3] * lin2srgb(m['col'][:3])
        n = load_img(m['n'], 'RGB', S) * 2 - 1 if m['n'] else np.dstack([np.zeros((S, S, 2)), np.ones((S, S))]).astype(np.float32)
        if m['arm']:
            orm = load_img(m['arm'], 'RGB', S).copy(); orm[..., 1] *= m['rough']; orm[..., 2] *= m['metal']
            if m['ao'] is None and not (isinstance(m['arm'], str) and '_arm' in m['arm']): orm[..., 0] = 1
            elif m['ao'] is not None and m['ao'] != m['arm']: orm[..., 0] = load_img(m['ao'], 'RGB', S)[..., 0]
        else:
            orm = np.dstack([np.ones((S, S)), np.full((S, S), m['rough']), np.full((S, S), m['metal'])]).astype(np.float32)
            if m['ao'] is not None: orm[..., 0] = load_img(m['ao'], 'RGB', S)[..., 0]
        if rough is not None: orm[..., 1] = np.clip(orm[..., 1] - orm[..., 1].mean() + rough, 0.05, 1)
        if metal is not None: orm[..., 2] = metal
        orm[..., 1] = np.clip(orm[..., 1], 0.05, 1)
        a = None
        if m['mode'] != 'OPAQUE':
            a = c4[..., 3]
            if a.min() > 0.99:
                ap = _alpha_for(ph, m['c']); a = load_img(ap, 'L', S) if ap else None
            if a is not None and a.min() > 0.9: a = None
        e = load_img(m['e'], 'RGB', S) if m['e'] else None
        c = grade(c, sat, gain, tint)
        if dye: c = _dye(c, *dye)
        if glow:
            # pale, matte texels (lampshades) glow from within
            l = c.mean(2); k = np.clip((l - glow[2]) / 0.15, 0, 1) * (orm[..., 2] < 0.3)
            e = (lin2srgb(lin(glow[0])) * k[..., None]).astype(np.float32)
        if swap and re.search(swap[0], mn):
            from .bake import _image
            im = _image(swap[1]); c = cv2.resize(lin2srgb(im['c']), (S, S)); n = np.dstack([np.zeros((S, S, 2)), np.ones((S, S))]).astype(np.float32); orm[:] = (1, 0.6, 0)
        uv = km.uv.copy()
        if uv.min() < -0.01 or uv.max() > 1.01:
            sh = np.floor(uv.min(0) + 0.01)
            if (uv - sh).max() <= 1.01: uv -= sh
        tiled = uv.min() < -0.01 or uv.max() > 1.01
        km.uv = uv if tiled else np.clip(uv, 0, 1)
        sets.append(dict(km=km, c=c, n=n, orm=orm, a=a, e=e, tiled=tiled, two=m['two'], es=glow[1] if glow else max(m['em']) * m.get('estr', 1) if e is not None else 0))

    # several opaque sets of one model share an atlas, so the prop stays one draw call
    packs = []
    for cut in (False, True):
        grp = [s for s in sets if (s['a'] is not None) == cut and not s['tiled']]
        if len(grp) > 1: packs.append(_atlas(grp, res))
        else: packs += grp
    packs += [s for s in sets if s['tiled']]
    for i, s in enumerate(packs):
        key = f't{i}'; c = s['c']
        if s['a'] is not None: c = np.dstack([_bleed(c, s['a']), s['a']])
        tex[key] = TexSet(c.astype(np.float32), s['n'].astype(np.float32), s['orm'].astype(np.float32), s['e'])
        extra = {}
        kind = 'opaque'
        if s['a'] is not None: kind = 'foliage' if foliage else 'cutout'; extra.update(alphaTest=0.5, doubleSide=True)
        elif s['two']: extra['doubleSide'] = True
        if s['e'] is not None: extra.update(emissive=[1, 1, 1], emissiveIntensity=round(max(s['es'], 1.0), 2))
        if s['tiled']: extra['sizeM'] = 1
        for km in s.get('kms', [s.get('km')]):
            km.materials = [prop_params(key, kind=kind, **extra)]; meshes.append(km)
    mesh = kitgeo.merge(meshes) if len(meshes) > 1 else meshes[0]
    if not foliage: make_lods(mesh)
    else: _thin_lods(mesh)
    mdl = Model(id, mesh, tex); mdl.found = found; return mdl


def _atlas(grp, res):
    k = len(grp); cols = math.ceil(math.sqrt(k)); rows = math.ceil(k / cols)
    cell = res // cols if k > 2 else res // 2
    if k == 2: cols, rows, cell = 2, 1, res // 2 if res > 512 else res // 2
    W, H = cols * cell, rows * cell
    out = dict(c=np.zeros((H, W, 3), np.float32), n=np.zeros((H, W, 3), np.float32), orm=np.zeros((H, W, 3), np.float32),
               a=np.zeros((H, W), np.float32) if grp[0]['a'] is not None else None, e=np.zeros((H, W, 3), np.float32) if any(g['e'] is not None for g in grp) else None,
               tiled=False, two=any(g['two'] for g in grp), es=max(g['es'] for g in grp), kms=[])
    out['n'][..., 2] = 1
    for i, g in enumerate(grp):
        x, y = (i % cols) * cell, (i // cols) * cell
        for ch in 'c', 'n', 'orm', 'a', 'e':
            if out[ch] is not None and g[ch] is not None: out[ch][y:y + cell, x:x + cell] = cv2.resize(g[ch], (cell, cell), interpolation=cv2.INTER_AREA)
        uv = np.clip(g['km'].uv, 0.002, 0.998); g['km'].uv = (uv * cell + [x, y]) / [W, H]; out['kms'].append(g['km'])
    return out


def _thin_lods(mesh):
    """Foliage LODs drop whole leaf cards instead of collapsing them."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    parts = mesh.split(); levels = [[], []]
    for (mid, p), I in zip(mesh.materials, parts):
        if p.get('kind') == 'foliage':
            n = len(mesh); G = coo_matrix((np.ones(len(I) * 2), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 2]])), shape=(n, n))
            _, comp = connected_components(G, directed=False); tc = comp[I[:, 0]]
            if len(np.unique(tc)) > 20:
                h = (tc.astype(np.int64) * 2654435761 % 1000) / 1000
                levels[0].append(I[h < 0.6]); levels[1].append(I[h < 0.3]); continue
        for l, f in ((0, 0.5), (1, 0.25)): levels[l].append(kitgeo.simplify(mesh, int(len(I) * f), I, 0.1, kitgeo.PERMISSIVE)[0])
    mesh.lods = [np.concatenate(l) for l in levels]; mesh.lod_counts = [[len(x) for x in l] for l in levels]; mesh.lod_err = [0.01, 0.03]
