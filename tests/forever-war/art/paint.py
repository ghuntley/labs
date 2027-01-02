# Surfaces the buffers baked by bake.py and packs the result for the game.
#   python paint.py <workdir> <name>...
# models/<name>.bin, .webp (albedo), _n.webp (normal), _m.webp (occlusion, roughness, metal),
# _x.webp (emission, camouflage mask) when used.
import sys, os, json, importlib
import numpy as np, cv2
from common import Pack, out
from meshio import weld, pack_mesh, dilate, webp
from palette import MATS

rng = np.random.default_rng(7)
LAT = rng.random((64, 64, 64)).astype(np.float32)


def vnoise(p):
    i = np.floor(p).astype(np.int32); f = p - i; f = f * f * (3 - 2 * f)
    x, y, z = i[:, 0] & 63, i[:, 1] & 63, i[:, 2] & 63
    x1, y1, z1 = (x + 1) & 63, (y + 1) & 63, (z + 1) & 63
    a, b, c = f[:, 0], f[:, 1], f[:, 2]
    l = lambda u, v, t: u + (v - u) * t
    return l(l(l(LAT[x, y, z], LAT[x1, y, z], a), l(LAT[x, y1, z], LAT[x1, y1, z], a), b),
             l(l(LAT[x, y, z1], LAT[x1, y, z1], a), l(LAT[x, y1, z1], LAT[x1, y1, z1], a), b), c)


def fbm(p, o=4):
    s, a, t = 0, 0.5, 0
    for k in range(o):
        s = s + a * vnoise(p + k * 17.3); t += a; a *= 0.5; p = p * 2.03
    return s / t


def h1(v):
    v = np.asarray(v, np.float64)
    d = v @ np.array([12.9898, 78.233, 37.719]) if v.ndim == 2 else v * 12.9898
    return ((np.sin(d) * 43758.5453) % 1.0).astype(np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def cells(p):
    """Cheap Worley: distance to nearest jittered point and its id."""
    i = np.floor(p).astype(np.int32); best = np.full(len(p), 9.0, np.float32); second = best.copy(); ident = np.zeros(len(p), np.float32)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + [dx, dy, dz]; q = c & 63
                j = np.stack([LAT[q[:, 0], q[:, 1], q[:, 2]], LAT[q[:, 1], q[:, 2], q[:, 0]], LAT[q[:, 2], q[:, 0], q[:, 1]]], 1)
                d = np.linalg.norm(c + j - p, axis=1)
                closer = d < best
                second = np.where(closer, best, np.minimum(second, d)); ident = np.where(closer, j[:, 0], ident); best = np.minimum(best, d)
    return best, second, ident


def proj(P, N):
    """Dominant-axis 2D coordinates."""
    a = np.abs(N).argmax(1)
    u = np.where(a == 0, P[:, 2], P[:, 0]); v = np.where(a == 1, P[:, 2], P[:, 1])
    return u, v, a


def panels(P, N, s, width):
    u, v, a = proj(P, N)
    u = u / s + a * 3.7; v = v / (s * 0.7)
    row = np.floor(v); u = u + h1(row + a * 11) * 3
    col = np.floor(u)
    idn = h1(np.stack([col, row, a * 1.0], 1).astype(np.float32))
    fu, fv = u - col, v - row
    # subdivide some panels
    sub = idn > 0.6
    fu2 = np.where(sub, (fu * 2) % 1, fu); w = np.where(sub, 0.5, 1.0)
    du = np.minimum(fu2, 1 - fu2) * w * s; dv = np.minimum(fv, 1 - fv) * s * 0.7
    d = np.minimum(du, dv)
    line = 1 - ss(width * 0.5, width * 1.5, d)
    idn2 = np.where(sub, (idn * 7.13 + np.floor(fu * 2) * 0.37) % 1, idn)
    return line, idn2, d


def surface(m, P, N, ao, ao2, edge, S, texel):
    """S: characteristic scale in metres. Returns colour, rough, metal, height, emit."""
    n = len(P); c = np.tile(hexc(m['c']), (n, 1)); r = np.full(n, m['r'], np.float32); mt = np.full(n, m['m'], np.float32)
    h = np.zeros(n, np.float32); e = np.full(n, m.get('e', 0), np.float32)
    k = m['k']; q = P / S
    big, mid, fine = fbm(q * 3), fbm(q * 14 + 5), fbm(q * 70 + 9, 3)
    grime = m.get('grime', 1.0)
    cav = np.clip((1 - ao2) * 1.6 + (1 - ao) * 0.6, 0, 1)
    if k in ('paint', 'hazard'):
        if k == 'hazard':
            st = ((P[:, 0] + P[:, 1] + P[:, 2]) / (S * 0.12)) % 1 < 0.5
            c[st] = 0.08
        c *= (0.9 + 0.2 * big)[:, None]; r += (mid - 0.5) * 0.2
        h += (fine - 0.5) * 0.15
        if m.get('panel'):
            line, idn, d = panels(P, N, m['panel'] * S, max(texel * 1.2, S * 0.004))
            c *= (0.9 + 0.16 * idn)[:, None] * (1 - 0.55 * line)[:, None]; r += (idn - 0.5) * 0.15; h -= line * 1.5
            # rivets along some seams
            u, v, _ = proj(P, N); sp = m['panel'] * S / 10
            rv = (np.abs(d - sp * 0.35) < sp * 0.08) & ((((u + v) / sp) % 1) < 0.18) & (idn > 0.4)
            h[rv] += 1.0; c[rv] *= 0.85
        w = m.get('wear', 0.4)
        chip = ss(0.55, 0.75, edge * (0.6 + w) + (fine - 0.5) * 1.4 + (mid - 0.5) * 0.8 - 0.15) * min(1, w * 1.6)
        scr = ss(0.72, 0.8, fbm(q * [60, 4, 60] + 3, 2)) * ss(0.5, 0.65, mid) * w * 0.6
        chip = np.maximum(chip, scr)
        bare = np.array([0.42, 0.42, 0.43], np.float32) * (0.8 + 0.4 * fine)[:, None]
        c = c * (1 - chip[:, None]) + bare * chip[:, None]; mt = mt + (0.9 - mt) * chip; r = r + (0.38 - r) * chip; h -= chip * 0.5
        streak = fbm(q * [18, 1.5, 18] + 2, 3)
        dirt = np.clip(cav * 0.8 + ss(0.5, 0.8, streak) * 0.35 + ss(0.55, 0.8, big) * 0.2, 0, 1) * grime
        c = c * (1 - dirt[:, None] * 0.55) + np.array([0.05, 0.04, 0.03]) * dirt[:, None] * 0.5; r += dirt * 0.25
        m['_chip'] = chip
    elif k == 'metal':
        br = fbm(q * [4, 120, 120], 2)
        c *= (0.8 + 0.3 * big + 0.15 * (br - 0.5))[:, None]; r += (mid - 0.5) * 0.2 + (br - 0.5) * 0.1
        c *= (1 - cav * 0.5 * grime)[:, None]; r += cav * 0.2 * grime; h += (br - 0.5) * 0.2
        c += edge[:, None] * 0.12
    elif k == 'glass':
        c *= (0.9 + 0.2 * big)[:, None]; r += ss(0.6, 0.8, mid) * 0.08
    elif k == 'rib':
        u, v, _ = proj(P, N); rib = np.sin((P[:, 0] + P[:, 1]) / S * 260) * 0.5 + 0.5
        h += rib * 1.2; c *= (0.7 + 0.5 * rib + 0.3 * mid)[:, None]
    elif k == 'hide':
        # pruned, ridged hide
        w1 = fbm(q * 6, 3)
        ridge = np.abs(np.sin((P[:, 1] / S * 90 + w1 * 14))) ** 0.6
        d1, d2, idn = cells(q * 40)
        pore = ss(0.0, 0.25, d2 - d1)
        h += ridge * 1.6 + pore * 0.8 + (fine - 0.5)
        c *= (0.72 + 0.35 * ridge * 0.6 + 0.3 * pore * 0.5 + 0.4 * (big - 0.5))[:, None]
        c = c * (1 - 0.35 * ss(0.5, 0.7, mid))[:, None] + np.array([0.55, 0.25, 0.18]) * 0.35 * ss(0.5, 0.7, mid)[:, None]
        c *= (1 - cav * 0.5)[:, None]; r += (ridge - 0.5) * 0.2 - cav * 0.15
    elif k == 'roe':
        d1, d2, idn = cells(q * 160)
        b = np.sqrt(np.clip(1 - (d1 / 0.6) ** 2, 0, 1)); h += b * 3
        c = c * (0.5 + b)[:, None] + (np.array([0.25, 0.16, 0.05]) * (idn[:, None] > 0.7)) * b[:, None]
    elif k == 'flesh':
        c *= (0.75 + 0.5 * mid)[:, None] * (1 - cav * 0.5)[:, None]; h += (mid - 0.5) * 2 + (fine - 0.5)
    elif k == 'fur':
        st = fbm(q * [90, 10, 90], 3); cl = fbm(q * 18, 3)
        h += (st - 0.5) * 5 + (cl - 0.5) * 4
        c *= (0.45 + 1.1 * st * (0.6 + 0.8 * cl))[:, None] * (1 - cav * 0.6)[:, None]
    elif k == 'calico':
        a = fbm(q * 5, 3); b = fbm(q * 6 + 40, 3); st = fbm(q * [80, 20, 80], 2)
        c = np.where((a > 0.52)[:, None], hexc('#c0702a'), c); c = np.where((b > 0.56)[:, None], hexc('#2a2420'), c)
        c = c * (0.8 + 0.4 * st)[:, None]; h += (st - 0.5) * 2
    elif k == 'shark':
        d1, d2, idn = cells(q * 30)
        sc_ = ss(0, 0.3, d2 - d1); top = ss(-0.2, 0.5, N[:, 1])
        c = c * (1 - top[:, None] * 0.45) + np.array([0.1, 0.14, 0.18]) * top[:, None] * 0.45
        spots = ss(0.55, 0.62, fbm(q * 8, 3)) * top
        c *= ((0.8 + 0.25 * sc_) * (1 - 0.35 * spots) * (1 - cav * 0.6))[:, None]
        scars = ss(0.74, 0.78, fbm(q * [3, 30, 30] + 8, 2)) * ss(0.5, 0.6, big)
        c = c * (1 - scars[:, None] * 0.5) + np.array([0.6, 0.35, 0.35]) * scars[:, None] * 0.5
        h += sc_ * 0.8 + (mid - 0.5) * 2 - scars; r += (1 - sc_) * 0.15
    elif k == 'chitin':
        w1 = fbm(q * 4, 3)
        band = np.sin(P[:, 2] / S * 40 + P[:, 1] / S * 25 + w1 * 10) * 0.5 + 0.5
        d1, d2, idn = cells(q * 9)
        seam = 1 - ss(0.0, 0.06, d2 - d1)
        c *= ((0.75 + 0.35 * idn + 0.2 * band) * (1 - 0.6 * seam) * (1 - cav * 0.5))[:, None]
        c += (edge * m.get('wear', 0.3))[:, None] * 0.4
        h += band * 0.8 - seam * 2 + (fine - 0.5) * 0.5; r += (idn - 0.5) * 0.2 + seam * 0.3
    elif k == 'ceramic':
        w1 = fbm(q * 2, 3); vein = np.abs(np.sin(P[:, 1] / S * 6 + w1 * 8))
        line = 1 - ss(0.0, 0.04, vein)
        c *= ((0.95 + 0.06 * big) * (1 - 0.25 * line) * (1 - cav * 0.35))[:, None]
        low = ss(S * 1.5, 0, P[:, 1]) * ss(0.3, 0.7, mid)
        c = c * (1 - low[:, None] * 0.4) + np.array([0.3, 0.32, 0.28]) * low[:, None] * 0.4
        h -= line; r += low * 0.4 + (mid - 0.5) * 0.08
    elif k == 'tiles':
        u, v, _ = proj(P, N); s = S * 0.25; fu, fv = (u / s) % 1, (v / s) % 1
        idn = h1(np.stack([np.floor(u / s), np.floor(v / s), u * 0], 1).astype(np.float32))
        g = 1 - ss(0.0, 0.05, np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)))
        c *= ((0.7 + 0.6 * idn) * (1 - 0.5 * g) * (0.7 + 0.6 * big))[:, None]; h -= g * 1.5
    elif k == 'foil':
        cr = fbm(q * 30, 4); h += (cr - 0.5) * 8; c *= (0.7 + 0.6 * cr)[:, None]; r += (cr - 0.5) * 0.3
    elif k == 'solar':
        u, v, _ = proj(P, N); s = S * 0.2; fu, fv = (u / s) % 1, (v / s) % 1
        g = ((fu < 0.06) | (fv < 0.06)).astype(np.float32)
        c = c * (0.8 + 0.4 * mid)[:, None] * (1 - g[:, None]) + 0.6 * g[:, None]; h -= g
    elif k == 'stone':
        c *= ((0.7 + 0.6 * mid) * (0.85 + 0.3 * fine) * (1 - cav * 0.5))[:, None]; h += (mid - 0.5) * 4 + (fine - 0.5) * 3
    elif k == 'wood':
        g = fbm(q * [3, 60, 60] + fbm(q * 5, 2)[:, None] * 2, 3)
        ring = np.sin(g * 40) * 0.5 + 0.5
        c *= ((0.7 + 0.4 * g + 0.15 * ring) * (1 - cav * 0.5))[:, None]; h += ring * 0.5 + (g - 0.5) * 2
        c += edge[:, None] * 0.08
    elif k == 'cloth':
        u, v, _ = proj(P, N); f = S * 0.006
        wv = np.sin(u / f * 6.28) * np.sin(v / f * 6.28)
        fold = fbm(q * [8, 16, 8], 3)
        c *= ((0.8 + 0.35 * fold + 0.05 * wv) * (1 - cav * 0.5))[:, None]; h += (fold - 0.5) * 6 + wv * 0.3
    elif k == 'leather':
        d1, d2, _ = cells(q * 120); p_ = ss(0, 0.3, d2 - d1)
        c *= ((0.8 + 0.3 * p_ + 0.3 * (mid - 0.5)) * (1 - cav * 0.5))[:, None]; c += edge[:, None] * 0.1; h += p_ * 0.6
    elif k == 'screen':
        u, v, _ = proj(P, N); s = S * 0.02
        row = np.floor(v / s); col = np.floor(u / (s * 0.7))
        on = (h1(np.stack([np.floor(col / 4), row, row * 0], 1).astype(np.float32)) > 0.45) & ((v / s) % 1 < 0.6)
        e = np.where(on, 1.0, 0.12).astype(np.float32); c = c * np.where(on, 1.0, 0.3)[:, None]
    elif k == 'rust':
        t = ss(0.4, 0.6, mid)
        c = (np.array([0.35, 0.35, 0.36]) * (1 - t[:, None]) + c * t[:, None] * (0.6 + 0.8 * fine)[:, None]) * (1 - cav * 0.5)[:, None]
        mt = 0.8 * (1 - t); r = 0.45 + 0.45 * t; h += t * (fine - 0.3) * 3
    elif k == 'ice':
        d1, d2, _ = cells(q * 5); cr = 1 - ss(0, 0.05, d2 - d1)
        c = c * (0.8 + 0.3 * big)[:, None] + cr[:, None] * 0.3; r += cr * 0.4 + ss(0.5, 0.7, mid) * 0.3; h += (mid - 0.5) * 3 - cr
    elif k == 'bark':
        g = fbm(q * [20, 3, 20], 4); c *= ((0.5 + 1.0 * g) * (1 - cav * 0.5))[:, None]; h += (g - 0.5) * 8
    else:
        c *= ((0.9 + 0.2 * mid) * (1 - cav * 0.4 * grime))[:, None]; h += (fine - 0.5) * 0.5
    return np.clip(c, 0, 1), np.clip(r, 0.04, 1), np.clip(mt, 0, 1), h, e


def run(work, name):
    info = json.load(open(f'{work}/{name}.json')); cfg = info['cfg']
    g = np.load(f'{work}/{name}_g.npz'); mesh = np.load(f'{work}/{name}_m.npz')
    ids = np.round(g['id'][..., 0]).astype(int); mask = (ids > 0).astype(np.uint8); size = ids.shape[0]
    sel = mask > 0
    P, N = g['rp'][sel], g['rn'][sel]; N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
    blur = lambda a: cv2.GaussianBlur(dilate(a, mask), (0, 0), 1.2)[sel]
    ao, ao2 = blur(g['ao']), blur(g['ao2'])
    edge = np.clip((1 - blur(g['edge'])) * 12, 0, 1) * ss(0.6, 0.9, ao2) if 'edge' in g else np.zeros_like(ao)
    V, UV = mesh['V'], mesh['UV']
    wa = np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1).sum()
    e1, e2 = UV[:, 1] - UV[:, 0], UV[:, 2] - UV[:, 0]
    ua = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
    texel = np.sqrt(wa / ua) / size
    S = cfg.get('scale', 1.0)
    mid = ids[sel] - 1
    C = np.zeros((len(P), 3), np.float32); Rr, Mm, H, E, T = (np.zeros(len(P), np.float32) for _ in range(5))
    over = cfg.get('mats', {})
    for i, mn in enumerate(info['mats']):
        k = mid == i
        if not k.any(): continue
        m = dict(MATS[mn]); m.update(over.get(mn, {}))
        C[k], Rr[k], Mm[k], H[k], E[k] = surface(m, P[k], N[k], ao[k], ao2[k], edge[k], S, texel)
        T[k] = m.get('tint', 0) * (1 - m.get('_chip', 0))
    modname = name.split('.')[0]
    try:
        deco = importlib.import_module(modname + '_deco')
        deco.apply(name, dict(P=P, N=N, C=C, R=Rr, M=Mm, H=H, E=E, T=T, mat=np.array(info['mats'])[mid], obj=np.round(g['id'][..., 1][sel]).astype(int), objs=info['objs'], ao=ao))
    except ModuleNotFoundError as ex:
        if ex.name != modname + '_deco': raise

    def img(a):
        o = np.zeros((size, size) + a.shape[1:], np.float32); o[sel] = a; return dilate(o, mask)
    # height -> tangent normal (image rows run down, +v of the stored uv runs down too)
    Hm = img(H); strength = cfg.get('bump', 1.0)
    dx = cv2.Sobel(Hm, cv2.CV_32F, 1, 0, ksize=3) / 8; dy = cv2.Sobel(Hm, cv2.CV_32F, 0, 1, ksize=3) / 8
    inner = cv2.erode(mask, np.ones((5, 5), np.uint8)).astype(np.float32)
    nx, ny = -dx * strength * inner, dy * strength * inner  # OpenGL convention: +y up in the image
    nz = np.ones_like(nx); l = np.sqrt(nx * nx + ny * ny + 1)
    NM = np.stack([nx / l, ny / l, nz / l], -1) * 0.5 + 0.5
    mod_, _, fn_ = name.partition('.')
    base = 'models/' + (mod_ if fn_ in ('', 'build') else fn_)
    A = img(C * (0.75 + 0.25 * ao[:, None]))
    ORM = img(np.stack([np.clip(ao * 0.85 + 0.15, 0, 1) * (0.6 + 0.4 * ao2), Rr, Mm], 1))
    half = lambda a: cv2.resize(a, (size // 2, size // 2), interpolation=cv2.INTER_AREA)
    outsz = cfg.get('out', size)
    fit = (lambda a: a) if outsz == size else (lambda a: cv2.resize(a, (outsz, outsz), interpolation=cv2.INTER_AREA))
    webp(fit(A), out(base + '.webp'), 80, 0.14)
    webp(fit(NM), out(base + '_n.webp'), 75, 0.1)
    webp(half(fit(ORM)), out(base + '_m.webp'), 80, 0.2)
    hasx = bool(E.max() > 0 or T.max() > 0)
    if hasx:
        webp(half(fit(img(np.stack([E, T, np.zeros_like(E)], 1)))), out(base + '_x.webp'), 85)

    pk = Pack(); meta = {'objs': {}, 'x': hasx}
    if 'rig' in cfg: meta['rig'] = cfg['rig']
    for oi, o in enumerate(info['objs']):
        def gather(pre, Vk, Nk, Uk, Gk, Ok, Wk):
            k = mesh[Ok] == oi
            v, n, u, gg = mesh[Vk][k].reshape(-1, 3), mesh[Nk][k].reshape(-1, 3), mesh[Uk][k].reshape(-1, 2).copy(), mesh[Gk][k]
            u[:, 1] = 1 - u[:, 1]
            order = np.argsort(gg, kind='stable'); t = (order[:, None] * 3 + np.arange(3)).reshape(-1)
            cols = [v[t], n[t], u[t]] + ([mesh[Wk][k].reshape(-1, mesh[Wk].shape[-1])[t]] if Wk in mesh else [])
            cols, T_ = weld(cols, np.arange(len(t)).reshape(-1, 3))
            gs = gg[order]; groups = [[int(x), int((gs < x).sum()) * 3, int((gs == x).sum()) * 3] for x in np.unique(gs)]
            return cols, T_, groups
        cols, T1, g1 = gather('', 'V', 'N', 'UV', 'G', 'O', 'W')
        ex = {'g': g1, 'marks': o['marks']}
        for kk in ('pivots', 'meta'):
            if kk in o: ex[kk] = o[kk]
        if 'LV' in mesh:
            c2, T2, g2 = gather('L', 'LV', 'LN', 'LU', 'LG', 'LO', 'LW')
            T1 = np.concatenate([T1, T2 + len(cols[0])]); cols = [np.concatenate([a, b]) for a, b in zip(cols, c2)]
            ex['lod'] = [[a, b + sum(x[2] for x in g1), c] for a, b, c in g2]
        meta['objs'][o['name']] = pack_mesh(pk, cols[0], cols[1], cols[2], T1, cols[3] if len(cols) > 3 else None, ex)
    pk.save(out(base + '.bin'), meta)
    tot = sum(os.path.getsize(out(base + s)) for s in ('.bin', '.webp', '_n.webp', '_m.webp') + (('_x.webp',) if hasx else ()))
    print(name, len(V), 'tris', tot // 1000, 'kB')


if __name__ == '__main__':
    for n in sys.argv[2:]:
        run(sys.argv[1], n)
