"""Writes the hero heads the game streams (js/hero.js).

  python build.py [kit] [name ...]

assets/hero/kit.slk      topology, shared face shapes, skin weights, teeth colours
assets/hero/<name>.slk   one person's shape, blink and the warp that fits shared hair to it
assets/hero/<name>.webp  albedo; _n normal and cavity; _m occlusion, roughness, hair
"""
import functools, os, sys
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import gnmhead as gnm, lids, lashes, graft, morphs, teeth, vit, fields, portrait
from roster import CAST
from pack import Pack

UNIT = 4000.0  # int8 offsets in quarter millimetres
GRID = 12


@functools.lru_cache(None)
def topo():
    H = gnm.head(); V = H.V
    k = H.faces(H.g('skin'))
    ST, SUV = H.T[k], gnm.head_uv()
    keep = (V[ST][:, :, 1] > graft.CUT).any(1); ST, SUV = ST[keep], SUV[keep]
    s1, uv1, t1 = split_uv(ST, SUV)
    MT = H.T[H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue'))]
    s2, t2 = submesh(MT)
    src = np.concatenate([s1, s2]); T = np.concatenate([t1, t2 + len(s1)])
    uv = np.concatenate([np.c_[uv1[:, 0], 1 - uv1[:, 1]], np.zeros((len(s2), 2))])
    used, inv = np.unique(src, return_inverse=True)
    return dict(src=src, T=T, uv=uv, used=used, inv=inv.ravel(), nskin=len(s1), ST=ST, MT=MT)


def mouth_colors():
    """Colour per vertex of teeth, gums and tongue, in sRGB."""
    H = gnm.head(); V = H.V; tp = topo(); T = tp['MT']; A = adjacency(T, len(V))
    ist = H.G['teeth'] > 0.5
    N = vnormals(V, T); idx = np.unique(T)
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], N[idx], V, T, 32, 0.01, 512, 0.0004); ao = smooth(ao, A, 2)
    across, crown, tone = np.zeros(len(V)), np.full(len(V), 0.5), np.ones(len(V)); rng = np.random.default_rng(7)
    for i, o, out, tan, up in teeth.each_tooth():
        P = V[i]; a = (P - o) @ tan; across[i] = a / max(np.abs(a).max(), 1e-4)
        h = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4); crown[i] = 1 - h if up else h; tone[i] = rng.uniform(0.96, 1.03)
    en = lerp(np.array([0.72, 0.62, 0.50]), np.array([0.80, 0.74, 0.64]), ss(0.1, 0.6, crown)[:, None])
    en = lerp(en, np.array([0.74, 0.72, 0.68]), (ss(0.75, 1.0, crown) * 0.6)[:, None]) * (tone * (1 - 0.08 * np.abs(across) ** 2.5))[:, None]
    col = lerp(np.array([0.55, 0.27, 0.25]), en, ss(0.25, 0.75, smooth(ist.astype(float), A, 1))[:, None])
    tg = H.g('tongue'); col[tg] = [0.50, 0.24, 0.22]
    low = H.g('lower_teeth_and_gums')
    depth = ss(0.085, 0.122, V[:, 2]); side = 1 - 0.4 * ss(0.010, 0.028, np.abs(V[:, 0]))
    lip = np.where(low, 0.78 * (0.85 + 0.15 * ss(0.0, 0.7, crown)), 0.82 + 0.18 * ss(0.1, 0.8, crown)); lip = np.where(tg, 0.6, lip)
    return col * ((0.88 + 0.12 * ao) * (0.3 + 0.65 * depth) * side * lip)[:, None]


def sparse(pk, name, D, eps=0.0003):
    """D: (shapes, n, 3) in metres."""
    keep = np.where(np.abs(D).max((0, 2)) > eps)[0]
    pk.add(name + '.i', keep, 'u2'); pk.add(name + '.d', np.clip(np.round(D[:, keep] * UNIT), -127, 127), 'i1')


@functools.lru_cache(None)
def base(key):
    return graft.to_body(key, gnm.head().V)


@functools.lru_cache(None)
def corr(key):
    """For each vertex of the kit's head, the place on the GNM head that matches it."""
    def make():
        H = gnm.head(); K = graft.kit(key); h = K['h']; X = base(key)
        ext = H.g('skin_exterior'); T = H.T[H.faces(ext)]
        S = Surface(X, T)
        fa = vit.features(K['V'], K['T'], h.eye); fb = vit.features(X, T, X[H.g('left_eye')].mean(0))
        # anchors: nose, crown, back, ears, and the rings of eyes and mouth
        ai, at = list(fa[:3]), list(X[fb[:3]])
        KV = K['V']
        for sg, j in ((1, 2), (-1, 3)):
            u, l = lids.margins(sg); ring = X[np.r_[u, l[::-1]]]; c = ring.mean(0)
            e = h.eye * [sg, 1, 1]; rel = KV - e; cand = np.where((np.linalg.norm(rel, axis=1) < 0.024) & (rel[:, 2] > 0))[0]; rel = KV[cand] - e
            ang = np.arctan2(rel[:, 1], rel[:, 0]); g = np.arctan2(ring[:, 1] - c[1], ring[:, 0] - c[0])
            for a in np.linspace(-np.pi, np.pi, 16, endpoint=False):
                sel = np.where(np.abs(np.angle(np.exp(1j * (ang - a)))) < 0.2)[0]
                if not len(sel): continue
                i = sel[np.argmin(np.hypot(rel[sel, 0], rel[sel, 1]))]
                ai.append(cand[i]); at.append(ring[np.argmin(np.abs(np.angle(np.exp(1j * (g - a)))))])
        import head as hd
        lip = KV[hd.vmask(h, 'lips')[h.src_of(KV)[0]] > 0.5]; ids = np.where(hd.vmask(h, 'lips')[h.src_of(KV)[0]] > 0.5)[0]
        gl = X[H.g('upper_lip', 'lower_lip')]
        for f in (lambda P: P[:, 0].argmax(), lambda P: P[:, 0].argmin(), lambda P: P[:, 1].argmax(), lambda P: P[:, 1].argmin()):
            ai.append(ids[f(lip)]); at.append(gl[f(gl)])
        R = vit.register(KV, K['T'], S, (np.array(ai), np.array(at), 6.0))
        ti, bw, d = S.closest(R, vnormals(R, K['T']), 16)
        return T[ti], bw, d
    return cached(f'corr2_{key}', make)


def grid_box(key):
    h = graft.kit(key)['h']; c = np.array([0, h.eye[1] - 0.03 * h.u, h.c[2] + 0.01]); r = 0.17 * h.u
    return c - r, c + r


def warp(key, X):
    """Offsets on a lattice that carry what was fitted to the kit's head onto this one."""
    K = graft.kit(key); tri, bw, d = corr(key)
    D = (X[tri] * bw[..., None]).sum(1) - K['V']
    used = np.unique(K['T']); used = used[d[used] < 0.02]
    A = adjacency(K['T'], len(K['V'])); D = smooth(D, A, 6)
    lo, hi = grid_box(key); g = np.stack(np.meshgrid(*[np.linspace(lo[i], hi[i], GRID) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    dd, j = cKDTree(K['V'][used]).query(g, 24); w = 1 / (dd + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    F = (D[used[j]] * w[..., None]).sum(1) * ss(0.14, 0.04, dd[:, 0])[:, None]
    return F


def lash_delta(V, J, D, scale, shut=0.0):
    return lashes.place(V + D, J, scale, shut) - lashes.place(V, J, scale)


def build_kit():
    H = gnm.head(); tp = topo(); used, src = tp['used'], tp['src']
    M = morphs.morphs()
    pk = Pack(kind='herokit', shapes=list(morphs.SHAPES), unit=UNIT, nskin=tp['nskin'], n=len(used), grid=GRID, bodies={}, eyeR=lids.EYE_R)
    pk.add('src', tp['inv'], 'u2'); pk.add('uv', np.round(tp['uv'] * 65535), 'u2'); pk.add('idx', tp['T'], 'u2')
    sparse(pk, 'm', M[:, used])
    col = mouth_colors()[src[tp['nskin']:]]
    pk.add('col', np.round(np.clip(col, 0, 1) * 255), 'u1')
    # how thinly flesh covers each vertex
    g = portrait.G(1024); thin = sample(g['thin'], fields.vuv())
    pk.add('thin', np.round(np.clip(thin[src[:tp['nskin']]], 0, 1) * 255), 'u1')
    anc, _, luv, LT, _ = lashes.build()
    pk.add('luv', np.round(np.c_[luv[:, 0], 1 - luv[:, 1]] * 65535), 'u2'); pk.add('lidx', LT, 'u2')
    sparse(pk, 'l', np.array([lash_delta(H.V, H.J, d, 1.0) if i != 3 else d[:len(anc)] * 0 for i, d in enumerate(M)]))
    for key in 'mf':
        s, o = graft.place(key); W = graft.weights(key, base(key))[src]
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        pk.add(key + '.j', top, 'u1'); pk.add(key + '.w', wq, 'u1')
        lo, hi = grid_box(key); pk.meta['bodies'][key] = dict(s=round(float(s), 5), lo=r4(lo), hi=r4(hi))
    pk.save(f'{OUT}/kit.slk')
    a = lashes.texture(); save_img(np.stack([a, a, a], -1), 'lash.webp', 85)


def opening(V, c, sg, n=200, ext=0.036):
    """Lid edges over one eyeball seen from the front: x from inner to outer, top and bottom, in eyeball radii."""
    T = lids.skin_tris(); T = T[(np.abs(V[T] - c) < ext).all(2).any(1)]
    P = np.stack([(sg * (V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    _, _, zb = raster(P, T, n, n)
    g = ((np.arange(n) + 0.5) / n - 0.5) * ext; x, y = np.meshgrid(g, -g); rr = np.hypot(x, y)
    vis = (rr < lids.EYE_R) & (-zb < np.sqrt(np.maximum(lids.EYE_R ** 2 - rr ** 2, 0)))
    cols = np.where(vis.sum(0) > 1)[0]
    xs = g[cols]; top = np.array([y[vis[:, i], 0].max() for i in cols]); bot = np.array([y[vis[:, i], 0].min() for i in cols])
    return xs / lids.EYE_R, top / lids.EYE_R, bot / lids.EYE_R


def shape(name):
    """(template-space V, J, body-space X, eyes in body space)."""
    o = CAST[name]; key = o['body']; V, J = portrait.head_shape(name); V = teeth.seat(V + teeth.tidy())
    s, off = graft.place(key); X = graft.to_body(key, V, o.get('skull', 0.5 if o.get('bald') else 1.0))
    return V, J, X, J[2:4] * s + off


def build(name, fresh=False):
    o = CAST[name]; key = o['body']; tp = topo(); used = tp['used']; s, _ = graft.place(key)
    M = portrait.maps(name, fresh)
    V, J, X, E = shape(name)
    scale = o.get('lash', 1.1 if o['fem'] else 0.85)
    B = morphs.blink(V, J)
    eyes = []
    for sg, j in ((1, 2), (-1, 3)):
        xs, top, bot = opening(V, J[j], sg); q = np.linspace(xs[0], xs[-1], 9)
        eyes.append(dict(x=r4([xs[0], xs[-1]], 3), top=r4(np.interp(q, xs, top), 3), bot=r4(np.interp(q, xs, bot), 3)))
    c = X[used].mean(0)
    pk = Pack(kind='hero', body=key, c=r4(c, 5), eyes=[r4(e, 5) for e in E], open=eyes, tone=o['tone'], lash=scale, age=o['age'], **({'marks': o['marks']} if 'marks' in o else {}))
    pk.add('pos', np.round((X[used] - c) * 100000), 'i2')
    sparse(pk, 'b', B[None, used] * s)
    L0 = lashes.place(V, J, scale); _, off = graft.place(key)
    pk.add('lpos', np.round((L0 * s + off - c) * 100000), 'i2')
    sparse(pk, 'lb', lash_delta(V, J, B, scale, 1.0)[None] * s)
    pk.add('warp', np.clip(np.round(warp(key, X) * 3000), -127, 127), 'i1')
    pk.save(f'{OUT}/{name}.slk')
    write_maps(name, M)


def write_maps(name, M):
    o = CAST[name]; big = o.get('size', 2048)
    a = save_img(M['alb'], f'{name}.webp', o.get('q', 90), big)
    b = save_img(np.stack([M['nrm'][..., 0], M['nrm'][..., 1], M['cav']], -1), f'{name}_n.webp', 72, o.get('nsize', big))
    c = save_img(np.stack([M['ao'], M['rough'], M['hair']], -1), f'{name}_m.webp', 82, 512)
    print(f'{name}: {(a + b + c) / 1e3:.0f} kB ({a / 1e3:.0f} {b / 1e3:.0f} {c / 1e3:.0f})', flush=True)


if __name__ == '__main__':
    args = sys.argv[1:] or ['kit', *CAST]
    for a in args:
        if a == 'kit': build_kit()
        elif a in CAST: build(a, 'fresh' in args)
