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


def swirl(col, size=0.09, amt=0.5, metal=0.0, coord=None, h=0.0006):
    """Flowing scrollwork."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.18))
        x, y = u / size, v / size
        q = np.stack([x, y, np.zeros_like(x)], 1); w = fbm(q, 0.7, 2, 3)
        s = np.sin((x + 0.6 * np.sin(y * 2.1) + w * 1.6) * 3.0) * np.sin((y + 0.5 * np.sin(x * 2.7) - w * 1.2) * 3.0)
        m = sstep(0.22, 0.08, np.abs(s - 0.15))
        t.mix(col, m * amt); t.h = t.h + m * h
        if metal: t.mask = np.maximum(t.mask, m * metal)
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
    mids = [(knots_y[i] + knots_y[i + 1]) / 2 for i in range(segs)]
    kn_ = np.array([y_top + 0.02 * k] + mids)

    def bind(m):
        P = m.v; th = _ang(P, zc); W = sk.zeros(len(P)).astype(float)
        d = np.abs((th[:, None] - angs[None] + np.pi) % (2 * np.pi) - np.pi); od = np.argsort(d, 1)[:, :2]
        d0, d1 = d[np.arange(len(P)), od[:, 0]], d[np.arange(len(P)), od[:, 1]]; f1 = sstep(0, 1, d0 / np.maximum(d0 + d1, 1e-9))
        t = np.interp(-P[:, 1], -kn_, np.arange(len(kn_), dtype=float))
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
    body = dict(o.lk.meta['body']); ua = o.ua; ln = body['armLen'] + 0.06 * o.k
    side = G[:, np.argmax(G[len(G) // 2, :, 0])]; ys, xs = side[::-1, 1], side[::-1, 0]
    best = body['armDown']
    for ang in range(int(best), 50, -1):
        a = math.radians(ang); ok = True
        for f in (0.6, 0.85, 1.05):
            p = ua + A(math.cos(a), -math.sin(a), 0) * ln * f
            if ys[0] < p[1] < ys[-1] and p[0] < np.interp(p[1], ys, xs) + margin * o.k: ok = False; break
        best = ang
        if ok: break
    body['armDown'] = best; o.lk.meta['body'] = body


def gown(o, mat, y0=0.3, y1=0.03, flare=0.16, folds=12, famp=0.02, n=72, rows=18, gap=0.014, prof=None, back=0.0, follow=1.0, stiff=1.0, inner=0.25, arms=True, rig=None, name='skirt', **kw):
    """A long skirt. prof: [(t, extra radius)] in scaled metres."""
    k = o.k; ya = o.Y(y0) if np.isscalar(y0) else y0
    if prof is not None: prof = [(t, r * k) for t, r in prof]
    G = skirt_grid(o.c, ya, y1, flare * k, n, rows, gap, folds, famp * k, prof=prof, back=back * k, **kw)
    # never dip into the floor
    G[..., 1] = np.maximum(G[..., 1], 0.012)
    if rig is None:
        rig = gown_rig(o, G, follow, stiff)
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


def overskirt(o, mat, G, rig, open0=0.05, open1=0.6, t1=1.0, off=0.012, flare=0.03, pw=1.3, n=56, rows=16, famp=0.012, folds=11, inner=0.3, hem=None, name='overskirt', t0=0.0):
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
    k = o.k; zc = getattr(rig, 'zc', 0.0); a = np.linspace(-np.pi, np.pi, 56, endpoint=False)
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


def pipe(o, src, mat, r=0.005, cuffs=True):
    E = [neck_edge(o, src)] + (cuff_edges(o, src) if cuffs else [])
    return o.on(merge([sweep(resample(np.vstack([P, P[:1]]), 64 if len(P) > 60 else 28)[:-1], r * o.k, 5, closed=True) for P, _ in E]), src, mat)


def beads(o, drop=0.1, r=0.006, mat=None, n=None, y=None, gap=0.004, stone=None, setting=SILVER, size=0.012, chain=None):
    """A strand of beads or pearls around the neck, with an optional pendant."""
    k = o.k; y = o.ny + 0.025 * k if y is None else y
    ch, p, nn = necklace(o.c, drop * k, r=0.0025 * k, y=y, gap=(gap + r) * k)
    R, C = ch.meta['shape']; P = ch.v[:R * C].reshape(R, C, 3).mean(1)
    L = np.linalg.norm(np.diff(np.vstack([P, P[:1]]), axis=0), axis=1).sum(); n = n or int(L / (r * 2.3 * k))
    Q = resample(np.vstack([P, P[:1]]), n + 1)[:-1]
    m = merge([sphere(q, r * k, 6, 4) for q in Q]); bind_to(o.c, m, ch); o.add(m, mat or pearl(), name='beads')
    if chain is not None: o.add(ch, chain, name='chain')
    if stone:
        q = p - A(0, size * 1.2 * k, -0.006 * k)
        o.on(gem(q, nn, size * 1.35 * k, (1, 0.4, 1.3)), ch, metal(setting, 0.25)); o.on(gem(q + nn * size * 0.4 * k, nn, size * k, (1, 0.5, 1.3)), ch, M('gem', stone))
    return m


def armband(o, mat, at=0.3, w=0.035, gap=0.014): return o.arm(mat, at, at + w, gap, rows=3, thick=0.004, lip=(True, True))


def lacing(o, src, mat, y0, y1, w=0.025, n=5, r=0.003, back=False):
    return o.on(laces(src, o.Y(y0), o.Y(y1), w * o.k, n, r * o.k, d=(0, 0, 1 if back else -1)), src, mat)


def slippers(o, col='#c8b8a8', hose=None):
    o.both(shoes(o.c, 0.09, tris=360, gap=0.006 * o.k), fabric(col, 'felt', dens=0.4, extra=[sole(shade_of(col, 0.6))]), name='shoe')
    if hose is None: o.both(legs(o.c, frm=0.4, to=0.99, gap=0.0, n=10, rows=6), o.c.skinmat.but(dens=0.3), name='legs')
    else: o.both(legs(o.c, frm=0.4, to=0.97, gap=0.0, n=10, rows=6), fabric(hose, dens=0.3), name='hose')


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
