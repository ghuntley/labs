"""Gowns, robes and court dress built on the Outfit builder: layered skirts that sit and walk,
girdles, frills, bead necklaces, hoods and full cloaks."""
import math
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter1d, gaussian_filter1d
from costume import *
from hair import braid, groom_merge


# ====================================================================== paints
def masked(fn, where_):
    """Apply a paint only where where_(t) is high."""
    def f(t):
        keep = (t.col.copy(), t.rough.copy(), t.h.copy(), t.mask.copy()); fn(t); m = np.clip(where_(t), 0, 1) * np.ones(t.n)
        t.col = lerp(keep[0], t.col, m[:, None]); t.rough = lerp(keep[1], t.rough, m); t.h = lerp(keep[2], t.h, m); t.mask = lerp(keep[3], t.mask, m)
    return f


def chain_(*fs):
    def f(t):
        for g in fs: g(t)
    return f


def flecks(col, scale=70, amt=0.6, cover=0.75, metal=0.3):
    """Sparse bright flecks, coarse enough to survive in the atlas."""
    def f(t):
        w = worley(t.P, scale, 7); m = (w[:, 2] > cover) * sstep(0.45, 0.2, w[:, 0])
        t.mix(col, m * amt); t.mask = np.maximum(t.mask, m * metal)
    return f


def shimmer(col, col2=None, glitter=0.6, metal=0.25, cls='silk', rough=0.4, extra=(), amt=0.6, v=0.05):
    """Glittering or sequinned cloth. The sparkle itself is in the shader."""
    def f(t):
        t.mask = np.maximum(t.mask, metal + 0 * t.x)
        w = worley(t.P, 90, 3); t.mul(0.93 + 0.14 * w[:, 2])
    ps = [vary(v, 5, col2, 0.5, 3), f, flecks(col2 if col2 is not None else shade_of(col, 1.4), 60, amt, 0.7, min(1, metal + 0.3))]
    return M(cls, col, rough, ps + list(extra), p1=glitter)


def princess(o, x=0.07, dark=0.18, spread=0.03):
    """Curved seams shaping a bodice."""
    k = o.k; y0, y1 = o.Y(0.3), o.Y(0.8)
    def ln(t):
        s = np.clip((t.y - y0) / (y1 - y0), 0, 1.3); xx = (x + spread * (s - 0.3) ** 2 * 2) * k
        return np.where(np.abs(t['part']) < 0.5, np.abs(t.x) - xx, 9.0)
    return seams([ln], 0.003, 0.0012, dark)


def gores(n=8, dark=0.15, r=0.3):
    """Vertical panel seams on a skirt."""
    return seams([lambda t: ((((np.arctan2(t.x, t.z) / (2 * np.pi) * n) + 0.5) % 1) - 0.5) * 2 * np.pi * r / n], 0.004, 0.0015, dark)


def gathers(n=40, amt=0.08, depth=0.25):
    """Fine gathers below a waistband."""
    def f(t):
        a = np.arctan2(t.x, t.z); s = np.sin(a * n + fbm(t.P, 8, 2) * 2); w = sstep(depth, 0.0, t['along'])
        t.mul(1 - amt * (0.5 - 0.5 * s) * w); t.h = t.h + s * w * 0.002
    return f


def weave(amt=0.08, size=0.012):
    """Coarse homespun weave."""
    def f(t):
        u, v = (t.u, t.v) if 'uv' in t.a else cyl(t, r=0.2)
        s = np.sin(u / size * 6.283) * np.sin(v / size * 6.283); t.mul(1 + amt * s); t.h = t.h + s * 0.0008
    return f


def inset(col, half, y0=-9, y1=9, edge=None, ew=0.008, metal=0.0, pat=None, back=False):
    """A contrasting panel down the front, optionally patterned and piped. half: f(y) or metres."""
    hw = half if callable(half) else (lambda y: half + 0 * y)
    def d(t):
        side = (t.z < 0) if back else (t.z > 0)
        return np.where(side & (np.abs(t['part']) < 0.5) & (t.y > y0) & (t.y < y1), np.abs(t.x) - hw(t.y), 9.0)
    fs = [where(lambda t: sstep(0.003, -0.003, d(t)), col)]
    if pat is not None: fs.append(masked(pat, lambda t: sstep(0.003, -0.003, d(t))))
    if edge is not None: fs.append(where(lambda t: sstep(ew + 0.002, ew - 0.002, np.abs(d(t))), edge, 1, metal, 0.4 if metal else None, 0.0015))
    return chain_(*fs)


def plain(col, w=0.012, at=0.0, key='edge', metal=0.0): return trim(col, w, at, key, rough=0.4 if metal else 0.6, metal=metal, soft=0.0025)


def pearl(col='#e8e0d4'): return M('gloss', col, 0.22)


# ====================================================================== skirts
def _ang(G, zc=0.0): return np.arctan2(G[..., 0], G[..., 2] - zc)


def gown_rig(o, G, follow=1.0, stiff=1.0, kind='skirt', n=8, back=0.35, knee=0.85, closed=True):
    """Chains around a long skirt. Front panels ride the thighs and bend at the knee, so the skirt
    drapes over a lap when seated. Above the hip joints the cloth moves with the spine."""
    b, sk = o.b, o.sk; k = o.k; R, C = G.shape[:2]
    zc = float(G[0, :, 2].mean()) if closed else 0.0
    ys = G[:, :, 1].mean(1)
    hip = b['thigh'][1]; kn = b['shin'][1]; hem = ys[-1]
    y_top = min(ys[0] - 0.02 * k, hip + 0.04 * k)
    long_ = hem < kn - 0.12 * k
    knots_y = [y_top, kn, hem] if long_ else [y_top, lerp(y_top, hem, 0.5), hem]
    name = f'gw{len(sk.names)}_'
    angs, chains = [], []
    col_a = _ang(G[R // 2], zc)
    for i in range(n):
        th = -np.pi + 2 * np.pi * i / n if closed else None
        ci = int(np.argmin(np.abs((col_a - th + np.pi) % (2 * np.pi) - np.pi))) if closed else int(round(i * (C - 1) / (n - 1)))
        th = col_a[ci]; angs.append(th)
        colm = G[:, ci]; order = np.argsort(colm[:, 1])
        pts = np.array([[np.interp(y, colm[order, 1], colm[order, j]) if j != 1 else y for j in range(3)] for y in knots_y])
        pts[:, [0, 2]] = (pts[:, [0, 2]] - [0, zc]) * 0.95 + [0, zc]
        sx, fw = math.sin(th), math.cos(th)
        wl = float(np.clip(0.5 + sx * 1.5, 0, 1))
        f = follow * float(np.interp(fw, [-1, -0.7, 0, 0.7, 1], [back, back + 0.1, lerp(back, 1, 0.7), 1, 1]))
        fol = [[nm, round(f * w, 3)] for nm, w in (('thigh_l', wl), ('thigh_r', 1 - wl)) if w > 0.05]
        ch = sk.chain(f'{name}{i}_', 'hips', pts, k='spring', s=kind, stiff=stiff, follow=fol, rad=0.03)
        if long_ and knee:
            tr = [[nm.replace('thigh', 'shin'), round(w * knee, 3)] for nm, w in fol]
            sk.helpers[ch[1]] = dict(sk.helpers[ch[1]], track=tr)
        chains.append(ch)
    angs = np.array(angs); segs = len(knots_y) - 1
    # each joint blends over a short span, so the cloth wraps the knee instead of cutting across it
    span = (y_top - knots_y[1]); bw = min(0.09 * k, span * 0.3, (knots_y[1] - hem) * 0.4)
    kn_ = np.array([y_top + 0.03 * k, y_top - span * 0.3, knots_y[1] + bw, knots_y[1] - bw]); kv_ = np.array([0.0, 1.0, 1.0, 2.0])

    def bind(m):
        P = m.v; th = _ang(P, zc); W = sk.zeros(len(P)).astype(float)
        d = np.abs((th[:, None] - angs[None] + np.pi) % (2 * np.pi) - np.pi); od = np.argsort(d, 1)[:, :2]
        d0, d1 = d[np.arange(len(P)), od[:, 0]], d[np.arange(len(P)), od[:, 1]]; f1 = sstep(0, 1, d0 / np.maximum(d0 + d1, 1e-9))
        t = np.interp(-P[:, 1], -kn_, kv_)
        k0 = np.minimum(t.astype(int), segs - 1); fr = sstep(0, 1, t - k0); r = np.arange(len(P))
        ids = np.array([[sk.idx['hips']] + [sk.idx[c] for c in ch] for ch in chains])
        for ci, w in ((od[:, 0], 1 - f1), (od[:, 1], f1)):
            np.add.at(W, (r, ids[ci, k0]), w * (1 - fr)); np.add.at(W, (r, ids[ci, k0 + 1]), w * fr)
        # waist rides with the spine
        names, SW = b.spine_w(P[:, 1]); up = sstep(hip, hip + 0.12 * k, P[:, 1])[:, None]
        S = np.zeros_like(W)
        for j, nm in enumerate(names): S[:, sk.idx[nm]] = SW[:, j]
        m.w = (W * (1 - up) + S * up).astype(np.float32); m.meta['nohelp'] = True; return m
    bind.chains = chains; bind.zc = zc
    return bind


def clear_arms(o, G, margin=0.03):
    """Hold the arms out far enough that the hands rest beside a full skirt."""
    body = dict(o.lk.meta.get('body') or o.c.meta['body']); ua = o.ua; ln = body['armLen'] + 0.06 * o.k
    side = G[:, np.argmax(G[len(G) // 2, :, 0])]; ys, xs = side[::-1, 1], side[::-1, 0]
    best = body['armDown']
    for ang in range(int(best), 50, -1):
        a = math.radians(ang); ok = True
        for f in (0.6, 0.85, 1.05):
            p = ua + A(math.cos(a), -math.sin(a), 0) * ln * f
            if ys[0] < p[1] < ys[-1] and p[0] < np.interp(p[1], ys, xs) + margin * o.k: ok = False; break
        best = ang
        if ok: break
    o.lk.meta['body'] = dict(o.lk.meta.get('body') or {}, armDown=best)


def gown(o, mat, y0=0.3, y1=0.03, flare=0.16, folds=12, famp=0.02, n=56, rows=14, gap=0.014, prof=None, back=0.0, follow=1.0, stiff=1.0, inner=0.25, arms=True, rig=None, name='skirt', **kw):
    """A long skirt. prof: [(t, extra radius)] in scaled metres."""
    k = o.k; ya = o.Y(y0) if np.isscalar(y0) else y0
    if prof is not None: prof = [(t, r * k) for t, r in prof]
    G = skirt_grid(o.c, ya, y1, flare * k, n, rows, gap, folds, famp * k, prof=prof, back=back * k, **kw)
    # never dip into the floor
    G[..., 1] = np.maximum(G[..., 1], 0.012)
    if rig is None:
        rig = gown_rig(o, G, follow, stiff); o.lk.meta['gown'] = 1
        o.lk.meta['colliders'] = o.lk.meta.get('colliders') or leg_colliders(o.b, 1.0)
    skirt(o.c, o.lk, G, mat, 0.006, rig=rig, name=name, inner=inner)
    o.G, o.rig = G, rig
    if arms: clear_arms(o, G)
    return G, rig


def sample(G, ang, t, zc=None):
    """Points on a closed skirt grid built over angles -pi..pi."""
    R, C = G.shape[:2]; ang, t = np.broadcast_arrays(np.asarray(ang, float), np.asarray(t, float))
    fj = ((ang + np.pi) / (2 * np.pi) % 1) * C; j = fj.astype(int) % C; j2 = (j + 1) % C; bj = (fj - np.floor(fj))[..., None]
    fi = np.clip(t, 0, 1) * (R - 1); i = np.minimum(fi.astype(int), R - 2); bi = (fi - i)[..., None]
    return lerp(lerp(G[i, j], G[i, j2], bj), lerp(G[i + 1, j], G[i + 1, j2], bj), bi)


def outward(P, zc=0.0): return norm((P - A(0, 0, zc)) * A(1, 0, 1))


def overskirt(o, mat, G, rig, open0=0.05, open1=0.6, t1=1.0, off=0.012, flare=0.03, pw=1.3, n=40, rows=12, famp=0.012, folds=11, inner=0.3, hem=None, name='overskirt', t0=0.0):
    """An open-fronted layer riding on skirt G. hem(a)->extra t at the hem."""
    k = o.k; zc = getattr(rig, 'zc', 0.0); u = np.linspace(0, 1, n)[None]; s = np.linspace(0, 1, rows)[:, None]
    op = lerp(open0, open1, s ** pw); a = op + (2 * np.pi - 2 * op) * u
    end = t1 + (hem(a) if hem is not None else 0 * a)
    t = lerp(t0, end, s); P = sample(G, a, np.minimum(t, 1.0))
    f = (np.sin(a * folds + 1.3) * 0.6 + np.sin(a * (folds * 2 + 1)) * 0.3 + 0.9) * famp * k * s
    P = P + outward(P, zc) * (off * k * (0.4 + 0.6 * sstep(0, 0.15, s)) + flare * k * s ** 1.3 + f)[..., None]
    skirt(o.c, o.lk, P, mat, 0.005, rig=rig, closed=False, name=name, inner=inner)
    clear_arms(o, P)
    return P


def petals(o, mat, G, rig, count=5, length=0.6, off=0.014, flare=0.05, phase=0.0, width=1.15, rows=10, cols=11, point=1.0, famp=0.01, name='petal', t0=0.0, skip_front=False):
    """Overlapping pointed panels over a skirt."""
    k = o.k; zc = getattr(rig, 'zc', 0.0); ms = []
    u = np.linspace(-1, 1, cols)[None]; s = np.linspace(0, 1, rows)[:, None]; span = np.pi / count * width
    for i in range(count):
        c = phase + 2 * np.pi * i / count
        if skip_front and math.cos(c) > 0.9: continue
        end = length * (1 - 0.45 * np.abs(u) ** (1.5 * point))
        a = c + u * span * (1 - 0.35 * s ** 2); t = lerp(t0, end, s)
        P = sample(G, a, t)
        lift = off * k + flare * k * s ** 1.4 + famp * k * np.cos(u * 6 + i) * s + (0.006 * k if i % 2 else 0)
        P = P + outward(P, zc) * lift[..., None]
        m = cloth(P, False, 0.004 * k, (False, True)); m.a['u'] = m.a['uv'][:, 0]; ms.append(m)
    m = merge(ms); rig(m); o.add(m, mat, name=name); return m


def girdle(o, mat, G, rig, w=0.025, t=0.0, off=0.008, th=0.007, tail=0.0, end=None, knot=None, at=0.0, dy=0.0):
    """A belt lying on the top of a skirt, with an optional hanging end."""
    k = o.k; zc = getattr(rig, 'zc', 0.0); a = np.linspace(-np.pi, np.pi, 40, endpoint=False)
    P = sample(G, a, t + 0 * a); P = P + outward(P, zc) * off * k + A(0, dy * k, 0)
    m = band(P, w * k, th * k); rig(m); o.add(m, mat, name='girdle')
    p0 = sample(G, at, t) + outward(sample(G, at, t), zc) * (off + th) * k + A(0, dy * k, 0)
    if knot is not None: o.on(gem(p0, outward(p0, zc), w * 1.1 * k, (1, 0.5, 1.1)), rig, knot)
    if tail:
        ts = np.linspace(t + 0.01, t + tail, 10); Q = sample(G, at + 0 * ts, ts); N = outward(Q, zc); Q = Q + N * (off + 0.012) * k
        tl = sweep(Q, np.stack([np.full(10, w * 0.45 * k), np.full(10, 0.004 * k)], 1), 6, up=N, capn=1); o.on(tl, rig, mat)
        if end is not None: o.on(sphere(Q[-1] - A(0, 0.015 * k, 0), (0.014 * k, 0.026 * k, 0.01 * k), 8, 6), rig, end)
    return m, p0


# ====================================================================== trimmings on garments
def edges_of(src):
    """Boundary loops of a garment as (points, normals), without its folded rim."""
    raw = src.sub(src.a['lining'][src.f].max(1) < 0.5) if 'lining' in src.a else src
    w = raw.weld(1e-5); out = []
    for L in loops(w):
        if len(L) < 8: continue
        P = w.v[L].copy(); N = w.n[L].copy()
        for _ in range(3): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25; N = norm(N + np.roll(N, 1, 0) + np.roll(N, -1, 0))
        out.append((P, N))
    return out


def neck_edge(o, src):
    E = [e for e in edges_of(src) if abs(e[0][:, 0].mean()) < 0.05 * o.k]
    return max(E, key=lambda e: e[0][:, 1].mean())


def cuff_edges(o, src): return [e for e in edges_of(src) if abs(e[0][:, 0].mean()) > o.ua[0] * 0.8]


def frill(o, src, mat, w=0.025, out_=0.5, amp=0.005, lace=True, cuffs=False, neck=True, lift=0.004, inward=1.0):
    """Lace or ruffle along the neckline and cuffs of a garment. inward>0 lets it spill into the opening."""
    k = o.k
    if lace and mat.cls != 'lace': mat = M('lace', mat.col, 0.8, dens=0.3)
    for P, N in ([neck_edge(o, src)] if neck else []) + (cuff_edges(o, src) if cuffs else []):
        c = P.mean(0)
        if abs(c[0]) > o.ua[0] * 0.8: D = np.tile(A(np.sign(c[0]), 0, 0), (len(P), 1))
        else:
            # direction across the edge, away from the cloth
            T = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)); D = norm(np.cross(N, T))
            probe = P + D * 0.02 * k; _, _, dist = src.bvh().closest(probe); _, _, d2 = src.bvh().closest(P - D * 0.02 * k)
            if (dist - d2).mean() < 0: D = -D
            D = D * inward
        o.ruffle(P + N * lift * k - D * 0.004 * k, N, norm(D + N * out_), mat, w=w, amp=amp, closed=True, lace=lace, src=src)


def beads(o, drop=0.1, r=0.006, mat=None, n=None, y=None, gap=0.004, stone=None, setting=SILVER, size=0.012, chain=None):
    """A strand of beads or pearls around the neck, with an optional pendant."""
    k = o.k; y = min(o.ny + 0.025 * k if y is None else y, o.neck_r()[3] - 0.012 * k)
    ch, p, nn = necklace(o.c, drop * k, r=0.0025 * k, y=y, gap=(gap + r) * k)
    R, C = ch.meta['shape']; P = ch.v[:R * C].reshape(R, C, 3).mean(1)
    L = np.linalg.norm(np.diff(np.vstack([P, P[:1]]), axis=0), axis=1).sum(); n = n or int(L / (r * 2.3 * k))
    Q = resample(np.vstack([P, P[:1]]), n + 1)[:-1]
    m = merge([sphere(q, r * k, 6, 3) for q in Q]); bind_to(o.c, m, ch); o.add(m, mat or pearl(), name='beads')
    if chain is not None: o.add(ch, chain, name='chain')
    if stone:
        q = p - A(0, size * 1.2 * k, -0.006 * k)
        o.on(gem(q, nn, size * 1.35 * k, (1, 0.4, 1.3)), ch, metal(setting, 0.25)); o.on(gem(q + nn * size * 0.4 * k, nn, size * k, (1, 0.5, 1.3)), ch, M('gem', stone))
    return m


def armband(o, mat, at=0.3, w=0.035, gap=0.014, lift=0.004):
    """A band fitted over the sleeve beneath it."""
    b, k = o.b, o.k; u, h = b['upperarm'], b['hand']; x0, x1 = lerp(u, h, at)[0], lerp(u, h, at + w)[0]
    def covers(m):
        near = (np.abs(m.v[:, 0] - (x0 + x1) / 2) < 0.04) & (np.abs(m.v[:, 1] - u[1]) < 0.12); return m.w is not None and near.sum() > 8
    under_ = [m for m in o.lk.meshes('body') if m.meta.get('name') in ('top', 'bodice') and covers(m)]
    if not under_: return o.arm(mat, at, at + w, gap, rows=3, thick=0.004, lip=(True, True))
    src = under_[-1]
    if 'lining' in src.a: src = src.sub(src.a['lining'][src.f].max(1) < 0.5)
    path = np.array([lerp(u, h, t) for t in np.linspace(at, at + w, 3)]); a0 = b.limbs['upperarm'][2][0]
    G = limb_grid(b.clay, path, 16, 0.0, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3)
    D = norm(G - path[:, None]); O = np.repeat(path[:, None], 16, 1).reshape(-1, 3); far = a0 * 3
    t, i, _ = src.bvh().cast(O + D.reshape(-1, 3) * far, -D.reshape(-1, 3), far)
    r = np.where(i >= 0, far - t, np.linalg.norm(G - path[:, None], axis=2).ravel() + gap * k).reshape(3, 16)
    r = gaussian_filter1d(np.maximum(r, r.mean(0, keepdims=True)), 0.8, axis=1, mode='wrap') + lift * k
    m = limb_mesh(path[:, None] + D * r[..., None], 0.005 * k, (True, True)); bind_to(o.c, m, src)
    return o.both(m, mat, name='arm')


def slippers(o, col='#c8b8a8', hose=None):
    o.both(shoes(o.c, 0.09, tris=360, gap=0.006 * o.k), fabric(col, 'felt', dens=0.4, extra=[sole(shade_of(col, 0.6))]), name='shoe')
    m = legs(o.c, frm=0.15, to=0.99, gap=0.0, n=10, rows=9); o.lk.meta['tuck'] = 1
    if hose is None: o.both(m, o.c.skinmat.but(dens=0.3), name='legs')
    else: o.both(m, fabric(hose, dens=0.3), name='hose')


def plait(c, lk, root, L=0.40, w=0.03, col='#6a2a12', col2='#9a4822', ties=((3, 1.0, 0.03), (20, 0.62, 0.018)), tiemat=None, gap=0.03):
    """A swinging braid from a head-space root."""
    path = drape_path(c, root, (0, -1, -0.6), L, gap, stiff=0.12)
    br = groom_merge([braid(path, w, taper=0.55, tuft=0.16)]); br.a['t'] = 0.3 + 0.6 * br.a['t']
    T = [hd_tie(path, i, w * r, ww) for i, r, ww in ties]
    return hair_tail(c, lk, path, br, None, col, col2, 'braid', 'braid', ties=T, tiemat=tiemat or fabric('#b8b0c8', 'silk'))


def hd_tie(path, i, r, w):
    from hairdos import tie
    return tie(path, i, r, w)


def diadem(o_or, lk, over, col=GOLD, stone='#a01828', **kw):
    c = o_or; m, J = tiara_(over, c.fp, **kw); wear_head(c, lk, m, metal(col, 0.25), name='tiara')
    if stone and J: wear_head(c, lk, jewels(J, 1.0), M('gem', stone), name='jewels')


# ====================================================================== hoods and cloaks
def cowl(o, mat, vol=0.035, top=0.0, open_=62, brow=0.062, fwd=0.035, peak=0.02, drop=0.05, spread=0.07, over=None, n=30, rows=16, rim=0.012, rim_mat=None, folds_=0.006, lean=0.0):
    """A hood built from rings stacked from the crown down onto the shoulders.
    top: extra height for tall hair. open_: half angle of the face opening in degrees. over: hair mesh to enclose."""
    c = o.c; fp = c.fp; I = fp.I; zc = I['zc']; crown_, chin = I['crown'], I['chin']
    ytop = crown_ + vol + top; ybot = chin - drop
    bv = over.bvh() if over is not None else None
    # rows from the crown down
    s = np.linspace(0, 1, rows); ys = lerp(ytop - 0.004, ybot, s ** 1.15)
    # opening half angle per height: shut above the brow, widest at the eyes, narrowing under the chin
    def opening(y):
        return np.radians(open_) * sstep(brow + 0.035, brow - 0.005, y) ** 0.7 * (1 - 0.55 * sstep(chin + 0.03, chin - 0.03, y)) + 0.002
    u = np.linspace(0, 1, n)
    W0 = I['W'] + vol; F0 = 0.10 + vol; B0 = 0.10 + vol
    G = np.zeros((rows, n, 3)); prev = None
    for i, y in enumerate(ys):
        op = float(opening(y)); a = op + (2 * np.pi - 2 * op) * u
        d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        # dome profile
        h = np.clip((y - 0.0) / ytop, 0, 1); dome_ = np.sqrt(max(1 - h ** (2.6 + top * 4), 0.0)) if y > 0 else 1.0
        low = float(sstep(-0.04, ybot, y))
        rx = W0 * dome_ * (1 - 0.15 * sstep(0, chin, y)) + spread * low ** 2
        rf = F0 * dome_ * (1 - 0.30 * sstep(-0.05, ybot, y)) + spread * 0.3 * low ** 2
        rb = B0 * dome_ * (1 - 0.15 * sstep(0, chin, y)) + spread * 0.5 * low ** 2 + peak * math.exp(-((y - ytop * 0.6) / 0.06) ** 2)
        rz = np.where(d[:, 2] > 0, rf, rb)
        r = 1 / np.sqrt((d[:, 0] / max(rx, 1e-3)) ** 2 + (d[:, 2] / np.maximum(rz, 1e-3)) ** 2)
        cz = zc - lean * h
        O = np.tile(A(0, y, cz), (n, 1))
        if chin < y < crown_:
            rh = fp.h.clay.cast(O, d, 0.4, mode=2); r = np.maximum(r, np.minimum(rh, 0.13) + vol * 0.6)
        if bv is not None:
            t, hit, _ = bv.cast(O + d * 0.4, -d, 0.4); r = np.maximum(r, np.where(hit >= 0, 0.4 - t + 0.015, 0))
        G[i] = O + d * r[:, None]
        # brim juts forward over the brow
        G[i] += A(0, 0, fwd) * (np.maximum(d[:, 2], 0) ** 2 * math.exp(-((y - brow - 0.01) / 0.06) ** 2))[:, None]
        edge = np.minimum(u, 1 - u)
        G[i] += d * (folds_ * np.sin(a * 9 + y * 20) * sstep(0.05, ybot, y) * sstep(0, 0.1, edge))[:, None]
    G = ring_fix(G, 4, False)
    shut = np.array([opening(y) < 0.01 for y in ys]); mid = (G[:, 0] + G[:, -1]) / 2; mid[:, 0] = 0
    G[shut, 0] = mid[shut]; G[shut, -1] = mid[shut]
    G[0] = lerp(G[0], G[0].mean(0), 0.85)
    m = cloth(G, False, 0.0, (False, False))
    inn = grid(G, flip=False); inn.v = inn.v + inn.n * 0.006; inn.fill('lining', 1.0)
    for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key].copy()
    both_ = merge([m, inn]); both_.a['u'] = both_.a['uv'][:, 0]
    # rolled brim around the face
    idx = [i for i in range(rows) if opening(ys[i]) > 0.05]
    i0 = max(idx[0] - 1, 0); P = np.vstack([G[i0:, 0][::-1], G[i0:, -1]]); P = smooth_path(resample(P, 40), 3)
    tt = np.linspace(0, 1, 40); rr = rim * (0.6 + 0.6 * np.sin(np.pi * tt) ** 0.5)
    lipm = sweep(P, np.stack([rr, rr * 0.8], 1), 6, capn=1); lipm.fill('edge', 0.0)

    def wear(x, mt, name):
        w = to_world(fp, x); L = w.a['lp']; hw = sstep(chin - drop, chin + 0.04, L[:, 1])
        c.sk.blend(w, {'head': hw, 'neck': (1 - hw) * 0.3, 'upperchest': (1 - hw) * 0.7}); w.meta['nohelp'] = True; w.meta['norebind'] = True
        return o.add(w, mt, name=name)
    wear(both_, mat, 'hood'); wear(lipm, rim_mat or mat.but(paint=[p for p in (mat.paint or [])][:2]), 'brim')
    return G


def mantle_cloak(o, mat, y1=0.06, flare=0.16, gap=0.035, open0=0.03, open1=0.25, folds=13, famp=0.03, n=44, rows=20, width=1.0, over=None, pw=1.5, follow=0.8, neck=None, top_gap=0.015, back=0.04, close_to=0.0, rig=None, cap=1.3, rise=0.0):
    """A full cloak hanging from the neck all round the body, enclosing the hanging arms.
    over: skirt grid it must clear."""
    b, T, k = o.b, o.T, o.k; a0 = float(b.limbs['upperarm'][2][0])
    tp = T.neckline(*(neck or o.high(0.02)))
    u = np.linspace(0, 1, n); zc = -0.01
    bd = {**o.c.meta['body'], **o.lk.meta.get('body', {})}; down = math.radians(bd.get('armDown', 75)); ln = bd['armLen']
    ysh = o.sy - 0.07 * k
    ntop = 8; G = []; prev = np.zeros(n); dep = (o.b.p['chest'][1] + 0.07 * k) / k
    ys_top = float(np.mean(T.at(np.array([0, 1.57, 3.1]), tp(np.array([0, 1.57, 3.1])))[:, 1]))
    total = ys_top - y1
    def op_at(t): return open0 + (open1 - open0) * np.clip((t - close_to) / (1 - close_to), 0, 1) ** pw
    # shoulder cap: rings from the neck out over the shoulders
    cap_r = None
    for i in range(rows):
        if i < ntop:
            s = i / ntop; t = (ys_top - ysh) / total * s
        else:
            s = 1.0; t = lerp((ys_top - ysh) / total, 1.0, (i - ntop) / (rows - 1 - ntop))
        op = op_at(t); a = op + (2 * np.pi - 2 * op) * u; d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        side = np.abs(np.sin(a))
        if i < ntop:
            v = lerp(tp(a), ysh, s); P = T.at(a, v, lerp(top_gap, gap, s) * k)
            if i == 0: P0 = P
            rel = (P - A(0, 0, zc)) * A(1, 0, 1); r = np.linalg.norm(rel, axis=1); r0 = np.linalg.norm((P0 - A(0, 0, zc)) * A(1, 0, 1), axis=1)
            ext = (o.ua[0] + a0 * cap) * width
            # elliptical shoulder outline, sloping over the deltoids
            e = 1 / np.sqrt((d[:, 0] / ext) ** 2 + (d[:, 2] / (dep * k)) ** 2)
            r = np.maximum(r, lerp(r0, np.maximum(r, e), math.sin(s * np.pi / 2) ** 1.3)); r = np.maximum(r, prev); prev = r
            y = lerp(P0[:, 1], ysh, s ** 1.5) + rise * k * side ** 2 * math.sin(s * np.pi)
            G.append(A(0, 0, zc) + d * r[:, None] + A(0, 1, 0) * y[:, None]); continue
        q = (i - ntop) / (rows - 1 - ntop); y = lerp(ysh, y1, q ** 1.1)
        O = np.tile(A(0, max(y, b.secs[0][0] + 0.06), zc), (n, 1)); r = np.maximum(b.torso.cast(O, d, b.H, mode=2), 0.03) + gap * k
        # room for hanging arms
        dy = min(max(o.ua[1] - y, 0), ln * math.sin(down)); ax = o.ua[0] + dy / math.tan(down) * 0.6 + a0 * cap
        ext = ax * width; e = 1 / np.sqrt((d[:, 0] / ext) ** 2 + (d[:, 2] / (dep * k)) ** 2)
        r = np.maximum(r, e)
        if over is not None:
            Q = over.reshape(-1, 3); sel = np.abs(Q[:, 1] - y) < 0.08
            if sel.any():
                qa = np.arctan2(Q[sel, 0], Q[sel, 2] - zc) % (2 * np.pi); qr = np.hypot(Q[sel, 0], Q[sel, 2] - zc); od = np.argsort(qa)
                r = np.maximum(r, maximum_filter1d(np.interp(a, qa[od], qr[od], period=2 * np.pi), 5) + 0.03 * k)
        r = np.maximum(r, prev); prev = r
        f = (np.sin(a * folds + 1) * 0.6 + np.sin(a * (folds * 2 + 1) + 2) * 0.25 + np.sin(a * 5 + 0.5) * 0.35 + 0.5) * famp * k * q ** 0.8
        rr = r + flare * k * q ** 1.2 + f + back * k * np.maximum(-d[:, 2], 0) * q
        yy = y + 0 * side
        G.append(A(0, 0, zc) + d * rr[:, None] + A(0, 1, 0) * yy[:, None])
    G = ring_fix(np.array(G), 3, False)
    m = cloth(G, False, 0.0, (False, True))
    inn = grid(G, flip=False); inn.v = inn.v + inn.n * 0.005; inn.fill('lining', 1.0)
    for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key].copy()
    m = merge([m, inn]); m.a['u'] = m.a['uv'][:, 0]
    low = rig or gown_rig(o, G[ntop + 4:], follow, 1.0, 'skirt', 8, back=0.3, closed=False); o.lk.meta['gown'] = 1

    def rig(x):
        low(x); sk = o.sk; W = sk.fit(x.w).astype(float); P = x.v
        names, SW = b.spine_w(P[:, 1]); S = np.zeros_like(W)
        for j, nm in enumerate(names[:5]): S[:, sk.idx[nm]] = SW[:, j]
        S[:, sk.idx['upperchest']] += SW[:, 5]
        up = sstep(b['thigh'][1] + (0.0 if rig else -0.05) * k, b['thigh'][1] + (0.12 if rig else 0.1) * k, P[:, 1])[:, None]
        W = W * (1 - up) + S * up
        x.w = W.astype(np.float32); x.meta['nohelp'] = True; x.meta['norebind'] = True; return x
    rig(m)
    o.lk.meta['colliders'] = o.lk.meta.get('colliders') or leg_colliders(b, 1.05)
    o.add(m, mat, name='cloak')
    return G, rig


def ermine_mat(col='#e2ddd2', size=0.05, **kw):
    def f(t):
        u, v = t.u, t.v; j = np.floor(v / size); x = ((u / (size * 0.7) + 0.5 * (j % 2)) % 1 - 0.5) * size * 0.7; y = ((v / size) % 1 - 0.5) * size
        m = sstep(0.002, -0.001, np.abs(x) - 0.005 * np.clip((0.012 - y) / 0.024, 0, 1)) * (np.abs(y) < 0.012)
        t.mix('#1e1a18', m * 0.9)
    return M('fur', col, 0.85, [vary(0.06, 20), f], p1=kw.pop('p1', 0.7), **kw)


def shoulder_loop(o, src, drop=0.10, bdrop=0.05, w=0.13, n=48, gap=0.0, pw=1.5):
    """A U-shaped loop around the neck lying on garment `src`."""
    k = o.k; T = o.T; zc, rx, rz, y0 = o.neck_r(); a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    ca = np.cos(a)
    vf = T.v_of(o.b.front(0, y0 - drop * k))[1]; vb = T.v_of(o.b.front(0, y0 - bdrop * k, back=True))[1]
    vs_ = np.linspace(T.piv, T.piv + T.reach * 1.4, 100); X = T.at(np.full(100, np.pi / 2), vs_)[:, 0]
    vs = vs_[np.argmin(np.abs(X - w * k))]
    v = vs + (vf - vs) * np.maximum(ca, 0) ** pw + (vb - vs) * np.maximum(-ca, 0) ** pw
    C, D = T.rays(a, v)
    raw = src.sub(src.a['lining'][src.f].max(1) < 0.5) if 'lining' in src.a else src
    if 'part' in raw.a: raw = raw.sub(np.abs(raw.a['part'][raw.f]).max(1) < 0.5)
    bv = raw.bvh(); t, i, uv = bv.cast(C + D * 1.0, -D, 1.0); ok = i >= 0
    P = np.where(ok[:, None], C + D * (1.0 - t)[:, None], T.at(a, v, 0.01))
    N = D.copy(); N[ok] = norm(bv.sample(raw.n, i[ok], uv[ok]))
    for _ in range(10): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25; N = norm(N + np.roll(N, 1, 0) + np.roll(N, -1, 0))
    return P + N * gap, N


def roll_on(o, src, mat, P, N, w=0.03, th=0.016, name='fur'):
    k = o.k; s = np.arange(len(P)); ww = w * k * (1 + 0.04 * np.sin(s * 1.7))
    m = sweep(P + N * th * 0.5 * k, np.stack([ww, np.full(len(P), th * k)], 1), 8, up=N, closed=True)
    return o.on(m, src, mat, name=name)


def capelet(o, mat, drop=0.22, front=0.04, gap=0.03, opening=0.08, n=40, rows=8, famp=0.012, folds=12, width=1.0, follow=0.6):
    """Short shoulder cape shaped around the hanging arms; its sides ride partway with the upper arms."""
    b, T, k = o.b, o.T, o.k; a0 = float(b.limbs['upperarm'][2][0]); down = {**o.c.meta['body'], **o.lk.meta.get('body', {})}.get('armDown', 75)
    tp = T.neckline(*o.high(0.02)); zc = -0.01
    u = np.linspace(0, 1, n); a = opening + (2 * np.pi - 2 * opening) * u; d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    P0 = T.at(a, tp(a), 0.015 * k); r0 = np.linalg.norm((P0 - A(0, 0, zc)) * A(1, 0, 1), axis=1)
    y1 = o.sy - drop * k - front * k * np.maximum(np.cos(a), 0) ** 2
    O = np.stack([0 * a, y1, np.full(n, zc)], 1); rb = np.maximum(b.torso.cast(O, d, b.H, mode=2), 0.05) + gap * k
    ext = (o.ua[0] + drop * k / math.tan(math.radians(down)) + a0 * 1.5) * width
    dep = float(rb.max()) + 0.02 * k
    r1 = np.maximum(rb, 1 / np.sqrt((d[:, 0] / ext) ** 2 + (d[:, 2] / dep) ** 2))
    G = []
    for s in np.linspace(0, 1, rows):
        r = lerp(r0, r1, math.sin(s * np.pi / 2) ** 0.9) + famp * k * s * np.sin(a * folds)
        y = lerp(P0[:, 1], y1, (1 - math.cos(s * np.pi / 2)) * 0.6 + 0.4 * s)
        G.append(A(0, 0, zc) + d * r[:, None] + A(0, 1, 0) * y[:, None])
    G = np.array(G)
    m = cloth(G, False, 0.0, (False, True)); inn = grid(G, flip=False); inn.v = inn.v + inn.n * 0.005; inn.fill('lining', 1.0)
    for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key].copy()
    m = merge([m, inn]); m.a['u'] = m.a['uv'][:, 0]
    # carry the sides back toward the T-pose by the share of rotation they will follow
    share = 0.5; sk = o.sk; P = m.v.copy(); W = {}
    th = _ang(P, zc); f = follow * np.abs(np.sin(th)) ** 3 * sstep(0.1, 0.8, m.a['along'])
    for s_, sf in ((1, '_l'), (-1, '_r')):
        hn = sk.add('cp' + sf, 'clavicle' + sf, o.ua * A(s_, 1, 1), k='half', src='upperarm' + sf, f=share)
        sel = P[:, 0] * s_ > 0; W[hn] = f * sel
        piv = o.ua * A(s_, 1, 1); ang = np.radians(down * share * s_) * f[sel]
        P[sel] = rot_about(P[sel], piv, (0, 0, 1), ang); m.n[sel] = rot_about(m.n[sel], A(0, 0, 0), (0, 0, 1), ang)
    m.v = P; W['upperchest'] = 1 - f; sk.blend(m, W); m.meta.update(nohelp=True, norebind=True)
    return o.add(m, mat, name='capelet')
