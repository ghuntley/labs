"""Procedural hair: layered strand cards grown over the scalp of the template head."""
import functools, os
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
from geo import *
import gnm, faces
from skin import hairline

# atlas tiles: (u0, v0, u1, v1), v up; strands run from v1 (root) down to v0 (tip)
TILES = {'dense': (0.0, 0.5, 0.25, 1.0), 'mid': (0.25, 0.5, 0.5, 1.0), 'wispy': (0.5, 0.5, 0.75, 1.0), 'clump': (0.75, 0.5, 1.0, 1.0),
         'solid': (0.0, 0.0, 0.5, 0.5), 'curl': (0.5, 0.25, 0.75, 0.5), 'short': (0.75, 0.25, 1.0, 0.5), 'wave': (0.5, 0.0, 0.75, 0.25), 'fuzz': (0.75, 0.0, 1.0, 0.25)}


def atlas(n=1024):
    rng = np.random.default_rng(5); S = 2; M = n * S
    A = np.zeros((M, M), np.float32); I = np.zeros((M, M), np.float32); D = np.zeros((M, M), np.float32); R = np.zeros((M, M), np.float32)

    def box(t):
        u0, v0, u1, v1 = TILES[t]; return int(u0 * M), int((1 - v1) * M), int((u1 - u0) * M), int((v1 - v0) * M)

    def strands(t, count, width, spread=1.0, wave=0.0, freq=3, clump=0.0, nclump=6, taper=0.3, lenvar=0.3, alpha=1.0, curl=0.0, root=0.18):
        x0, y0, w, h = box(t); pad = 6 * S
        a = np.zeros((h, w), np.float32); inten = np.zeros((h, w), np.float32); dep = np.zeros((h, w), np.float32); rr = np.zeros((h, w), np.float32)
        centers = rng.uniform(0.15, 0.85, nclump)
        for i in range(count):
            depth = i / count
            u = 0.5 + (rng.random() - 0.5) * spread * 0.92
            u = 0.5 + (u - 0.5) * (0.75 + 0.25 * rng.random()) if rng.random() < 0.5 else u
            c = centers[np.argmin(np.abs(centers - u))]
            L = 1 - lenvar * rng.random() ** 1.5
            s0 = rng.random() ** 2 * root; s = np.linspace(s0, L, 40)
            ph = rng.uniform(0, 6.28) if clump < 0.5 else c * 20 + rng.normal(0, 0.3)
            xx = u + (c - u) * clump * s ** 1.2
            xx = xx + wave * np.sin(s * freq * 6.28 + ph) * (0.3 + s) + rng.normal(0, 0.004)
            yy = s.copy()
            if curl: xx = xx + curl * np.cos(s * freq * 6.28 + ph); yy = yy + curl * 0.5 * np.sin(s * freq * 6.28 + ph)
            px = pad + np.clip(xx, 0, 1) * (w - 2 * pad); py = pad + yy * (h - 2 * pad)
            val = rng.uniform(0.25, 1.0); rv = rng.random(); wd = width * S * rng.uniform(0.7, 1.3)
            for k in range(39):
                q = s[k] / L; ww = max(1, int(round(wd * (1 - taper * 2 * max(0, q - 0.5)))))
                p, p2 = (int(px[k]), int(py[k])), (int(px[k + 1]), int(py[k + 1]))
                al = alpha * (1 - ss(0.75, 1.0, q) * 0.8) * (0.35 + 0.65 * ss(0.0, 0.12, s[k] - s0))
                cv2.line(a, p, p2, float(max(al, 0.05)), ww, cv2.LINE_AA)
                cv2.line(inten, p, p2, float(val), ww); cv2.line(dep, p, p2, float(depth), ww); cv2.line(rr, p, p2, float(rv), ww)
        sl = (slice(y0, y0 + h), slice(x0, x0 + w))
        A[sl] = np.maximum(A[sl], a); cov = inten > 0
        for dst, src in ((I, inten), (D, dep), (R, rr)): dst[sl] = dilate(src, cov) if cov.any() else 0.5

    strands('dense', 420, 2.2, clump=0.25, lenvar=0.25, wave=0.006)
    strands('mid', 200, 2.0, clump=0.45, lenvar=0.35, wave=0.01)
    strands('wispy', 60, 1.6, clump=0.3, lenvar=0.5, wave=0.02, alpha=0.9)
    strands('clump', 260, 2.0, clump=0.8, nclump=4, lenvar=0.3, wave=0.012)
    strands('curl', 160, 2.2, clump=0.6, nclump=7, curl=0.035, freq=7, lenvar=0.3)
    strands('short', 220, 2.4, clump=0.5, nclump=8, lenvar=0.5, taper=0.45)
    strands('wave', 200, 2.0, clump=0.6, nclump=5, wave=0.05, freq=1.5, lenvar=0.3)
    strands('fuzz', 120, 1.5, clump=0.0, wave=0.05, freq=4, lenvar=0.6, alpha=0.8)
    # solid underlayer: opaque with streaky variation and a ragged lower edge
    x0, y0, w, h = box('solid')
    st = ndimage.gaussian_filter(rng.random((h, w)), (40, 1.5)); st = (st - st.mean()) / st.std()
    st2 = ndimage.gaussian_filter(rng.random((h, w)), (80, 8)); st2 = (st2 - st2.mean()) / st2.std()
    edge = ndimage.gaussian_filter1d(rng.random(w), 2); edge = (edge - edge.min()) / np.ptp(edge)
    v = np.linspace(0, 1, h)[:, None]
    A[y0:y0 + h, x0:x0 + w] = (v < 0.8 + 0.2 * edge[None]).astype(np.float32)
    I[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.18 * st + 0.12 * st2, 0, 1); D[y0:y0 + h, x0:x0 + w] = 0.5 + 0.3 * np.clip(st2, -1, 1); R[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.3 * st, 0, 1)
    img = np.stack([I, D, R, A], -1)
    img = cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA)
    from PIL import Image
    import os
    os.makedirs(f'{OUT}/hair', exist_ok=True)
    # boost alpha slightly so mips keep coverage
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/hair/strands.webp', quality=90, alpha_quality=100, exact=True, method=6)


# ------------------------------------------------------------------ scalp
class Scalp:
    def __init__(self):
        H = self.H = gnm.head(); self.V = H.V
        k = H.g('skin_exterior') & ~H.g('ears')
        T = H.T[k[H.T].all(1)]
        # collision proxy without ears, extended by a crude neck and shoulders
        self.T = T; self.N = vnormals(H.V, H.T[H.faces(H.g('skin'))])
        Vs = H.V.copy(); ear = H.g('ears')
        A = faces.head_adj(); Vs = Vs + (smooth(Vs, A, 60, 0.7) - Vs) * ear[:, None]
        self.S = Surface(Vs, H.T[H.faces(H.g('skin_exterior'))])
        self.c = np.array([0, 0.30, 0.015])
        # dense samples
        rng = np.random.default_rng(1); a, b, c = (H.V[T[:, i]] for i in range(3))
        area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        ti = rng.choice(len(T), 60000, p=area / area.sum()); r1, r2 = np.sqrt(rng.random(60000)), rng.random(60000)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
        self.P = (H.V[T[ti]] * bw[..., None]).sum(1); self.PN = norm((self.N[T[ti]] * bw[..., None]).sum(1))

    def roots(self, n, rng, recede=0.0, low=0.0, inset=0.0, where=None):
        f = hairline(self.P, recede, low) - inset
        ok = f > 0
        if where is not None: ok &= where(self.P)
        idx = np.where(ok)[0]
        # blue-noise-ish selection
        pick = rng.choice(idx, min(len(idx), n * 3), replace=False)
        return self.P[pick[:n]], self.PN[pick[:n]], f[pick[:n]]

    def push(self, P, gap):
        return self.S.push_out(P, gap)


@functools.lru_cache(None)
def scalp(): return Scalp()


class HairMesh:
    """Cards are kept as centre lines; cast/wardrobe.js expands them into ribbons."""
    def __init__(self): self.cards = []; self.shells = []; self.lods = None; self.scalp = None

    def add(self, path, width, nrm, tile='mid', rnd=0.0, tint=0.0, fade=0.0, cols=2, bend=0.0, along0=0.0, layer=0):
        """path [K,3], width scalar or [K], nrm [K,3] outward. fade: how transparent the root is."""
        K = len(path); f = lambda v: np.broadcast_to(np.asarray(v, float), (K,)).copy()
        self.cards.append(dict(p=np.asarray(path, float), w=f(width), n=np.asarray(nrm, float), tile=tile, rnd=float(rnd), t=f(tint), fade=float(fade),
                               cols=cols, bend=bend, a0=along0, layer=layer))

    def shell(self, V, T, UV, tan, nrm, along=0.1, alpha=1.0, tint=0.0):
        m = len(V); b = lambda v: np.broadcast_to(v, (m,))
        self.shells.append((V, T, UV, tan, nrm, np.stack([b(along), np.full(m, 0.3), b(tint), b(alpha)], 1)))

    def done(self):
        import types
        sh = None
        if self.shells:
            off = np.cumsum([0] + [len(s[0]) for s in self.shells])
            sh = tuple(np.concatenate([s[i] + (off[j] if i == 1 else 0) for j, s in enumerate(self.shells)]) for i in range(6))
        return types.SimpleNamespace(cards=self.cards, shells=sh, lods=self.lods, scalp=self.scalp)


def grow(S, P, N, flow, length, K=6, lift=0.004, vol=None, grav=0.0, stiff=0.5, rng=None, jitter=0.1, gap=0.003, collide=None, curl=0.0, hug=0.0):
    """Trace strands. flow(P, N, s)->dir. vol(s, P)->min distance from scalp. Returns [n,K,3]."""
    n = len(P); L = np.broadcast_to(np.asarray(length, float), (n,)); step = L / (K - 1)
    out = np.zeros((n, K, 3)); p = P + N * 0.0005; out[:, 0] = p
    jit = rng.normal(0, jitter, (n, 3)) if rng is not None else 0
    d = norm(flow(p, N, 0.0) + jit)
    d = norm(d + N * lift * 60)
    ph = rng.uniform(0, 6.28, n) if rng is not None else np.zeros(n)
    for k in range(1, K):
        s = k / (K - 1)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        want = norm(flow(p, nn, s) + jit) + np.array([0, -1, 0]) * grav * s
        if curl:
            side = norm(np.cross(nn, d)); want = want + side * (np.sin(ph + s * 12) * curl)[:, None] + nn * (np.cos(ph + s * 12) * curl * 0.5)[:, None]
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step[:, None]
        g = gap + (vol(s, p) if vol is not None else 0)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        sd = ((p - q) * nn).sum(1)
        g = np.broadcast_to(g, (n,))
        near = dist < 0.08
        p = p + nn * (np.maximum(g - sd, 0) * near)[:, None]
        if hug: p = p - nn * (np.maximum(sd - g, 0) * hug * near)[:, None]
        if collide is not None: p = collide(p)
        d = norm(p - out[:, k - 1]); out[:, k] = p
    return out


def outward(S, paths):
    c = S.c; r = paths - c
    flat = paths.reshape(-1, 3); ti, bw, d = S.S.closest(flat); nn = norm(S.S.interp(S.S.N, ti, bw)).reshape(paths.shape)
    r = r.copy(); r[..., 1] = np.maximum(r[..., 1], 0) * 0.8 + 0.01
    rad = norm(r)
    w = ss(0.02, 0.06, d).reshape(paths.shape[:2] + (1,))
    return norm(lerp(nn, rad, w) * 0.6 + rad * 0.4)


def cap(S, hm, thick, recede=0.0, low=0.0, flow=None, inset=0.004, where=None):
    """Opaque underlayer hugging the scalp."""
    from garment import G, cut, smooth_boundary
    H = S.H; f = hairline(H.V, recede, low) - inset
    ok = H.g('skin_exterior') & ~H.g('ears')
    if where is not None: f = np.where(where(H.V), f, -0.01)
    T = H.T[ok[H.T].all(1)]
    g = cut(G(H.V, T), f + 0.002)
    T = simplify(g.V, g.T, 1000)
    vid, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3)
    V = smooth_boundary(g.V, T, 4); ff = hairline(V, recede, low) - inset
    ti, bw, _ = S.S.closest(V); N = norm(S.S.interp(S.S.N, ti, bw))
    be = np.unique(boundary_edges(T)); ff = np.minimum(ff, cKDTree(V[be]).query(V)[0] - 0.002)
    th = thick(V) if callable(thick) else np.full(len(V), thick)
    V2 = V + N * (0.0005 + 0.0025 * ss(-0.002, 0.006, ff) + th * ss(0.0, 0.025, ff))[:, None]
    r = V - S.c; u0, v0, u1, v1 = TILES['solid']
    uv = np.stack([u0 + 0.02 + np.clip(0.5 + r[:, 0] * 5, 0.02, 0.98) * (u1 - u0 - 0.04), v1 - 0.02 - np.clip((0.14 - r[:, 2] - r[:, 1] * 0.5) / 0.3, 0, 1) * 0.36], 1)
    tan = norm(flow(V2, N, 0.3)) if flow else np.tile([0, 0, -1.0], (len(V), 1))
    hm.shell(V2, T, uv, tan, N, 0.25 + 0.2 * ss(0, 0.03, ff), 0.45 + 0.55 * ss(-0.002, 0.006, ff))


_scalp = scalp


def imported(name, src, tris=5000, n=512, gap=0.003, scale=None, edit=None, contrast=1.0, flow=None, alpha_gain=1.0, cap_=False, cut=None, scalp=True):
    """A MakeHuman hairstyle with its own neutral texture."""
    from garment import mh_on_head, coherent_out, cut as gcut
    from PIL import Image
    S = _scalp(); g = mh_on_head(src); cred = g.meta['credit']
    g.UV = np.clip(g.UV, 0, 1)
    if cut: g = gcut(g, cut(g.V))
    if edit: g.V = edit(g.V.copy())
    g.V = coherent_out(g, S.S, gap, 3, 0.012)
    g = g.decimate(tris)
    im = load_img(g.meta['tex']['diffuse'], 'RGBA', n).astype(float)
    l = im[..., 0] * 0.3 + im[..., 1] * 0.59 + im[..., 2] * 0.11; a = np.clip(im[..., 3] * alpha_gain, 0, 1)
    ref = np.median(l[a > 0.5]) if (a > 0.5).any() else 0.5
    I = np.clip(0.5 + (l / max(ref, 0.04) - 1) * 0.5 * contrast, 0, 1)
    cov = a > 0.1
    if cov.any(): I = dilate(I, cov)
    D = np.clip(0.6 + (ndimage.gaussian_filter(I, 6) - 0.5), 0, 1)
    R = np.clip(0.5 + (I - ndimage.gaussian_filter(I, 3)) * 2, 0, 1)
    from groom import save_hair
    save_hair(np.stack([I, D, R, a], -1), name)
    src_, uv, T = split_uv(g.T, g.UV)
    V = g.V[src_]
    ti, bw, d = S.S.closest(g.V); nn = norm(S.S.interp(S.S.N, ti, bw))
    r = g.V - S.c; r[:, 1] = np.maximum(r[:, 1], 0) * 0.8 + 0.01; rad = norm(r)
    gn = g.N; gn = np.where(((gn * rad).sum(1) < 0)[:, None], -gn, gn)
    N = norm(gn * 0.5 + lerp(nn, rad, ss(0.02, 0.06, d)[:, None]) * 0.5)
    # strand direction: along decreasing v where the texture runs that way, else down and back
    P3 = g.V[g.T]; e1, e2 = P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]; t1, t2 = g.UV[:, 1] - g.UV[:, 0], g.UV[:, 2] - g.UV[:, 0]
    det = t1[:, 0] * t2[:, 1] - t2[:, 0] * t1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    Bt = (e2 * t1[:, :1] - e1 * t2[:, :1]) / det[:, None]
    tan = np.zeros_like(g.V)
    for i in range(3): np.add.at(tan, g.T[:, i], norm(Bt))
    down = norm(np.array([0, -1, -0.3]) - N * (N @ np.array([0, -1, -0.3]))[:, None])
    tan = norm(tan) if flow is None else flow(g.V, N)
    tan = np.where((np.linalg.norm(tan, axis=1) < 0.5)[:, None], down, tan)
    along = np.clip(0.35 + d / 0.03 * 0.4 + ss(0.3, 0.1, g.V[:, 1]) * 0.25, 0, 1)
    hm = HairMesh(); hm.shell(V, T, uv, tan[src_], N[src_], along[src_])
    if scalp:
        import topo
        HV = gnm.head().V[topo.head_topo().vid]
        # coverage of the scalp under the imported shell
        C = g.V[g.T].mean(1); cuv = g.UV.mean(1); ca = sample(a, cuv)
        pts = np.concatenate([C[ca > 0.5], g.V[src_][sample(a, uv) > 0.5]])
        dd, _ = cKDTree(pts).query(HV)
        hm.scalp = ss(0.022, 0.008, dd) * ss(0.2, 0.24, HV[:, 1]) * ~gnm.head().g('ears')[topo.head_topo().vid] * ss(-0.01, 0.01, hairline(HV, 0, 0.01))
    if len(T) > 600: hm.lods = [simplify(V, T, max(200, int(len(T) * f)), uv, [0.3, 0.3], flags=['Permissive']) for f in (0.45, 0.18)]
    return hm, dict(tex=f'hair/{name}.webp', credit=cred)
