"""Shared build steps: caching bakes, exporting levels of detail, baking distant shells."""
import os, pickle, math
import numpy as np
import bake, surf
from bake import log, F
from kit import Mesh, norm, merge, circle, grid, onto


def cached(name, k, size, fn):
    """With MX_CACHE=1 the last bake of this model is reused. Only valid while its geometry is unchanged."""
    path = os.path.join(bake.WORK, f'{name}-{size}.pkl')
    if os.environ.get('MX_CACHE') and os.path.exists(path):
        d, los = pickle.load(open(path, 'rb')); B = bake.Baked(); B.__dict__.update(d); B.k = k
        for p, lo in zip(k.parts, los): p.lo = lo
        log('reusing', path); return B
    B = fn()
    os.makedirs(bake.WORK, exist_ok=True)
    pickle.dump(({a: getattr(B, a) for a in ('size', 'texel', 'col', 'orm', 'nrm', 'aux')}, [p.lo for p in k.parts]), open(path, 'wb'))
    return B


def export(k, out, spec, default=None, groups=None):
    """Each group at full detail as `<g>` and reduced as `<g>_1`."""
    for g in groups or [g for g in k.groups if not g.startswith('@')]:
        sp = {**(default or {}), **spec.get(g, {})}
        full = bake.group_mesh(k, g)
        if full is None: continue
        ex = {kk: v for kk, v in k.groups[g].items() if kk not in ('iso', 'nocull')}
        out.add(g, *full, **ex)
        if sp.get('mid') is None: continue
        red = bake.group_mesh(k, g, keep=lambda p, m: p.kind != 'surf' or (p.lod < 1 and bake.psize(m) >= sp['mid']))
        sim = {'error': sp.get('error', 0.05)}
        if 'tris' in sp: sim['tris'] = sp['tris']
        else: sim['ratio'] = sp.get('ratio', 0.5)
        out.add(g + '_1', *red, simplify=sim, **ex)


def sample(img, uv):
    H, W = img.shape[:2]; x = np.clip((uv[:, 0] * W).astype(int), 0, W - 1); y = np.clip((uv[:, 1] * H).astype(int), 0, H - 1); return img[y, x]


def source(k, groups):
    """The finished surface of some groups, for transfer onto a coarser mesh."""
    ms = [bake.group_mesh(k, g) for g in groups]; ms = [m for m in ms if m is not None]
    o = 0; V, N, U, Fc, X = [], [], [], [], []
    for v, n, u, f, x in ms: V.append(v); N.append(n); U.append(u); Fc.append(f + o); X.append(x); o += len(v)
    return np.vstack(V), np.vstack(N), np.vstack(U), np.vstack(Fc), np.vstack(X)


def transfer(B, src, m, size, reach=(0.2, 0.4), glow_fill=(0.02, 0.01, 0.01), ss_=2):
    """Bake the textured surface `src` onto the unwrapped mesh m. Returns colour, orm, normal(+glow) images."""
    v, n, uv, f, aux = src; sc = bake.Scene(v, f)
    S2 = size * ss_
    tid, bary = bake.raster(S2, S2, m.uv[m.f]); on = np.nonzero(tid >= 0)[0]; t = tid[on]; b = bary[on]
    P = bake.gather(m.v, m.f, t, b); N = norm(bake.gather(m.n, m.f, t, b))
    ht, hb, _ = sc.project(P, N, None, reach)
    miss = ht < 0
    if miss.any():  # look further, from any side
        t2, b2, _ = sc.cast(P[miss] + N[miss] * reach[0] * 3, -N[miss], reach[0] * 3 + reach[1] * 3); ht[miss] = t2; hb[miss] = b2
    ok = ht >= 0; log(f'transfer hit {ok.mean():.1%}')
    ht = np.maximum(ht, 0)
    U = bake.gather(uv, f, ht, hb); SN = norm(bake.gather(n, f, ht, hb)); kind = aux[f[ht, 0], 0] // 16
    col = surf.unlin(sample(B.col, U)); orm = sample(B.orm, U).copy()
    # carry the fine normal over as well
    tn = sample(B.nrm, U)[:, :2] * 2 - 1; du, dv = bake.tangent_frames(v, n, uv, f)
    T_ = norm(du[ht] - SN * (du[ht] * SN).sum(1)[:, None]); Bt = np.cross(SN, T_); Bt *= np.where((Bt * dv[ht]).sum(1) < 0, -1.0, 1.0)[:, None]
    tz = np.sqrt(np.clip(1 - (tn ** 2).sum(1), 0, 1))
    WN = norm(T_ * tn[:, :1] - Bt * tn[:, 1:] + SN * tz[:, None])
    glow = (kind > 0).astype(F)
    col[kind > 0] = glow_fill; orm[kind > 0] = (1, 0.3, 0); WN[kind > 0] = SN[kind > 0]
    col[~ok] = np.median(col[ok], 0); orm[~ok] = (0.5, 0.5, 0.8); WN[~ok] = N[~ok]
    WN = norm(WN + N * 0.35)
    d = (WN * N).sum(1); WN[d < 0.2] = norm(WN[d < 0.2] + N[d < 0.2] * 1.5)
    # occlusion of the coarse form is already in the source; soften it
    du2, dv2 = bake.tangent_frames(m.v, m.n, m.uv, m.f); tn2 = bake.to_tangent(WN, N, du2[t], dv2[t])
    def img(a):
        o = np.zeros((S2 * S2, a.shape[1]), F); o[on] = a; return o.reshape(size, ss_, size, ss_, -1)
    cnt = np.zeros(S2 * S2, F); cnt[on] = 1; cnt = cnt.reshape(size, ss_, size, ss_).sum((1, 3))
    down = lambda a: img(a).sum((1, 3)) / np.maximum(cnt, 1)[..., None]
    mask = cnt > 0
    def full(a, fill):
        im, mm = bake.dilate(down(a), mask, 8); im[mm == 0] = fill; return im
    nn = norm(down(tn2)); g = down(glow[:, None])
    nimg, mm = bake.dilate(np.concatenate([nn[..., :2] * 0.5 + 0.5, g], -1), mask, 8); nimg[mm == 0] = (0.5, 0.5, 0)
    return full(surf.srgb(col), (0.15, 0.15, 0.15)), full(orm, (0.6, 0.5, 0.8)), nimg


def far_lod(k, B, out, groups, name, voxel, tris, size, tex, reach=(0.2, 0.4), coarser=(), glow_fill=(0.02, 0.01, 0.01)):
    """A remeshed envelope of `groups` carrying their baked surface. Glow goes in the normal map's blue.
    coarser: [(name, ratio)] further reductions sharing the maps."""
    import bl
    src = source(k, [groups] if isinstance(groups, str) else groups)
    m = bl.shell(src[0], src[3], voxel, tris, margin=0.012)
    c, o, n = transfer(B, src, m, size, reach, glow_fill)
    bake.save(f'{bake.OUT}/{tex}_c.webp', c, 88); bake.save(f'{bake.OUT}/{tex}_o.webp', o, 85, size // 2); bake.save(f'{bake.OUT}/{tex}_n.webp', n, 90)
    aux = np.zeros((len(m.v), 4), np.uint8); aux[:, 0] = bake.KIND['glowmap'] * 16
    out.add(name, m.v, m.n, m.uv, m.f, aux)
    for nm, r in coarser: out.add(nm, m.v, m.n, m.uv, m.f, aux, simplify={'ratio': r, 'error': 0.3, 'flags': ['Permissive', 'Prune']})
    return m, (c, o, n)


def args(size=2048, views='a,b,c,d'):
    import argparse, sys
    ap = argparse.ArgumentParser(); ap.add_argument('--draft', action='store_true'); ap.add_argument('--preview'); ap.add_argument('--size', type=int, default=size)
    ap.add_argument('--views', default=views); ap.add_argument('--hi', action='store_true')
    return ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])


def draft(A, k, mats, views, centre, dist, groups=None, place=None, **kw):
    """With --draft, render clay previews and stop."""
    import sys
    print({g: k.tris(g) for g in k.groups})
    if not A.draft: return
    import bl
    bl.reset(); bl.show(k, mats, groups=groups, place=place, hi=A.hi, **kw)
    bl.preview(A.preview or f'/tmp/{k.name}', {v: views[v] for v in A.views.split(',')}, centre, dist, samples=12)
    sys.exit(0)


def r3(v, n=3): return [round(float(x), n) for x in v]
