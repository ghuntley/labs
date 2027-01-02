# The skin between a new head and the clothes of each body it is worn on. Old bodies patch that region together
# from overlapping pieces; here one clean surface runs from the head's neck down to where clothing covers it.
import numpy as np
from numba import njit, prange
from scipy import ndimage
from hk import *

NT, NS = 72, 48


@njit(cache=True, parallel=True)
def _cast(O, D, V, T, cls, maxr):
    """Along each ray: the outermost skin hit and its triangle, and the innermost and outermost cloth hits."""
    n = len(O); rs = np.full(n, -1.); rc = np.full(n, 9.); rx = np.full(n, -1.); ti = np.full(n, -1); bw = np.zeros((n, 3))
    for k in prange(n):
        ox, oy, oz = O[k]; dx, dy, dz = D[k]
        for t in range(len(T)):
            a = V[T[t, 0]]; b = V[T[t, 1]]; c = V[T[t, 2]]
            e1x, e1y, e1z = b[0] - a[0], b[1] - a[1], b[2] - a[2]; e2x, e2y, e2z = c[0] - a[0], c[1] - a[1], c[2] - a[2]
            px, py, pz = dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x
            det = e1x * px + e1y * py + e1z * pz
            if abs(det) < 1e-14: continue
            inv = 1 / det; sx, sy, sz = ox - a[0], oy - a[1], oz - a[2]
            u = (sx * px + sy * py + sz * pz) * inv
            if u < 0 or u > 1: continue
            qx, qy, qz = sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x
            v = (dx * qx + dy * qy + dz * qz) * inv
            if v < 0 or u + v > 1: continue
            r = (e2x * qx + e2y * qy + e2z * qz) * inv
            if r <= 0 or r > maxr[k]: continue
            if cls[t] == 1:
                if r > rs[k]: rs[k] = r; ti[k] = t; bw[k, 0] = 1 - u - v; bw[k, 1] = u; bw[k, 2] = v
            elif cls[t] == 2:
                if r < rc[k]: rc[k] = r
                if r > rx[k]: rx[k] = r
    return rs, rc, rx, ti, bw


class Fan:
    """Rays leaving the core of the neck and chest: level along the neck, then swinging down from inside the chest."""
    def __init__(self, zc, top, pivot, low=-1.1):
        self.zc, self.top, self.pivot, self.low = zc, top, pivot, low
        self.a = top - pivot; self.b = -low * .12          # lengths of the two stretches, roughly in metres
        self.th = np.linspace(-np.pi, np.pi, NT, endpoint=False); self.s = np.linspace(0, self.a + self.b, NS)

    def ray(self, th, s):
        th, s = np.broadcast_arrays(th, s)
        y = self.top - np.minimum(s, self.a); el = -np.maximum(s - self.a, 0) / .12
        O = np.stack([np.zeros_like(y), y, np.full_like(y, self.zc)], -1)
        D = np.stack([np.sin(th) * np.cos(el), np.sin(el), np.cos(th) * np.cos(el)], -1)
        return O, D

    def coords(self, P):
        """(th, s, r) of points."""
        th = np.arctan2(P[..., 0], P[..., 2] - self.zc); h = np.hypot(P[..., 0], P[..., 2] - self.zc)
        dy = P[..., 1] - self.pivot
        up = dy >= 0
        s = np.where(up, self.top - P[..., 1], self.a - np.arctan2(dy, h) * .12)
        r = np.where(up, h, np.hypot(h, dy))
        return th, s, r


def fillgrid(R, ok):
    """Fill unknown cells of a (NS, NT) grid that wraps around."""
    if ok.all(): return R
    big = np.concatenate([R, R, R], 1); m = np.concatenate([ok, ok, ok], 1)
    _, (i, j) = ndimage.distance_transform_edt(~m, return_indices=True)
    F = big[i, j]
    for _ in range(40):
        F = np.where(m, big, ndimage.uniform_filter(F, 5, mode='nearest'))
    return F[:, NT:2 * NT]


def gblur(R, s): return ndimage.gaussian_filter(R, s, mode=('nearest', 'wrap') + ((0,) if R.ndim == 3 else ()))


def look(R, fan, th, s):
    j = (np.asarray(s) - fan.s[0]) / (fan.s[1] - fan.s[0]); i = (np.asarray(th) + np.pi) / (2 * np.pi) * NT
    W = np.concatenate([R[:, -1:], R, R[:, :1]], 1)
    j = np.clip(j, 0, NS - 1); i = i % NT + 1
    if R.ndim == 2: return ndimage.map_coordinates(W, [j, i], order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(W[..., c], [j, i], order=1, mode='nearest') for c in range(R.shape[2])], -1)


SKINC = (6,)
TRIM = (0, 4, 8, 18, 20, 24, 25)       # jewellery and the like lie on the skin without clothing it


def survey(f, E, fan, drop=()):
    """Skin and cloth of one body as the fan sees them."""
    B = f.P - E; c = B[f.T].mean(1); cl = f.mt[f.T[:, 0], 1]
    m = (c[:, 1] < fan.top + .04) & (c[:, 1] > fan.pivot - .35) & (np.abs(c[:, 0]) < .32) & (cl != 7)
    if len(drop): m &= f.weight(list(drop))[f.T[:, 0]] < .5
    T = f.T[m]; cl = cl[m]
    cls = np.where(np.isin(cl, SKINC), 1, np.where(np.isin(cl, TRIM), 0, 2)).astype(np.int64)
    th, s = np.meshgrid(fan.th, fan.s); O, D = fan.ray(th, s)
    rs, rc, rx, ti, bw = _cast(O.reshape(-1, 3), D.reshape(-1, 3), B, T, cls, np.full(th.size, .32))
    sh = lambda a: a.reshape(th.shape + a.shape[1:])
    # chains and the like rest on the skin
    rj = np.full(th.size, 9.)
    jm = np.isin(cl, (4, 18, 25))
    if jm.any(): rj = _cast(O.reshape(-1, 3), D.reshape(-1, 3), B, T, np.where(jm, 2, 0).astype(np.int64), np.full(th.size, .32))[1]
    return dict(T=T, cls=cls, rs=sh(rs), rc=sh(rc), rx=sh(rx), rj=sh(rj), ti=sh(ti), bw=sh(bw), O=O, D=D, B=B)


def surface(S, sigma=1.6):
    """A smooth outer skin over the whole fan, carried on under the clothes."""
    rs, rc = S['rs'], S['rc']; ok = rs > 0
    if ok.sum() < 20: ok = rc < 9; rs = np.where(ok, rc - .006, -1)
    R = fillgrid(np.where(ok, rs, 0), ok)
    R = ndimage.median_filter(np.pad(R, ((0, 0), (2, 2)), mode='wrap'), (3, 3), mode='nearest')[:, 2:-2]
    R = gblur(R, sigma)
    # never outside the clothes that cover it
    under = (rc < R + .05) & ~((rs > 0) & ((S['rx'] < rs) | (rc > rs + .004)))
    lim = np.where(under, rc - .004, 9.)
    lim = ndimage.minimum_filter(lim, 3, mode='wrap')
    rj = np.where((S['rj'] > R - .02) & (S['rj'] < R + .02), S['rj'] - .004, 9.)
    rj = ndimage.minimum_filter(rj, 5, mode='wrap')
    return R, np.minimum(lim, rj)


def reach(S, fan, R, most, least, tuck=.03, close=.02):
    """How far down each meridian the new skin runs, and whether clothing hides its end."""
    rs, rx = S['rs'], S['rx']
    # a collar or sleeve standing off the skin leaves it in sight
    rx = np.where((S['rc'] > R + close) & (rs > 0), -1, rx)
    bare = (rs > 0) & (rx < rs + .002)
    cloth = (rx > 0) & ~bare
    # a strap counts as cover; a pinhole does not
    bare = ndimage.binary_closing(np.concatenate([bare] * 3, 1), np.ones((3, 3)))[:, NT:2 * NT] & ~(cloth & (rx > rs + .004))
    cloth = (rx > 0) & ~bare
    end = np.zeros(NT); hid = np.zeros(NT, bool)
    for i in range(NT):
        j = 0; run = 0
        while j < NS - 1 and fan.s[j] < most:
            run = run + 1 if cloth[j, i] else 0
            if run >= 2: hid[i] = True; j -= 1; break
            j += 1
        end[i] = fan.s[j]
    e = np.where(hid, end + tuck, end)
    e = np.maximum(e, least)
    # no sudden steps from one meridian to the next
    e2 = ndimage.minimum_filter1d(e, 3, mode='wrap'); e2 = ndimage.gaussian_filter1d(e2, 1.5, mode='wrap')
    e2 = np.where(hid, np.maximum(e2, end + tuck * .5), e2); e2 = ndimage.gaussian_filter1d(e2, 1., mode='wrap')
    return np.minimum(np.maximum(e2, e * 0 + least), fan.s[-1]), hid


def build(f, E, fan, ring, ringN, ringW, g, drop=(), rows=18, dense_w=None):
    """The yoke for one body. ring: positions around the head's lower edge, in order. Returns a mesh in body space."""
    S = survey(f, E, fan, drop); R, lim = surface(S, g.get('soften', 1.6))
    th0, s0, r0 = fan.coords(ring)
    most = g.get('most', .30); least = s0.max() + g.get('least', .04)
    end, hid = reach(S, fan, R, most, least, g.get('tuck', .03), g.get('close', .02))
    # order the ring by angle
    o = np.argsort(th0); ring, ringN, ringW, th0, s0, r0 = ring[o], ringN[o], ringW[o], th0[o], s0[o], r0[o]
    n = len(ring)
    per = lambda a: np.interp(th0, fan.th, a, period=2 * np.pi)
    e = np.maximum(per(end), s0 + .01); h = per(hid.astype(float))
    u = np.linspace(0, 1, rows + 1)[:, None]
    s = s0[None] + (e - s0)[None] * u
    th = np.broadcast_to(th0, s.shape)
    Rb = look(R, fan, th, s)
    # leave the head's edge along its own slope and settle onto the body
    along = s - s0[None]
    k = ss(0, g.get('settle', .05), along)
    r = lerp(r0[None] + (Rb - Rb[:1]) * .5, Rb, k)
    L = look(np.minimum(lim, .5), fan, th, s)
    r = np.where(u > 0, lerp(r, np.minimum(r, L), ss(.0, .02, along)), r)
    # tuck the last row under whatever lies there
    r[-1] -= np.where(h > .5, .004, .002); r[-2] -= np.where(h > .5, .002, -.001)
    for _ in range(6):
        sm = ndimage.gaussian_filter(r, (.8, 1.2), mode=('nearest', 'wrap')); r[1:-1] = sm[1:-1]
    O, D = fan.ray(th, s); P = O + D * r[..., None]; P[0] = ring
    # relax in space, holding both ends
    for _ in range(4):
        Q = (np.roll(P, 1, 1) + np.roll(P, -1, 1)) / 2
        P[1:-1] = P[1:-1] * .6 + (Q[1:-1] + (P[:-2] + P[2:]) / 2) * .2
    # collarbones and the hollow between them
    relief = np.zeros(P.shape[:2])
    if g.get('bones', 1):
        x, y = np.abs(P[..., 0]), P[..., 1] - (g['seam'] - g.get('notch', .065))
        fr = ss(.0, .04, P[..., 2] - fan.zc)
        line = y - (.004 + .16 * x + .006 * np.sin(x * 30))
        on = ss(.012, .03, x) * ss(.16, .11, x)
        relief = (np.exp(-(line / .007) ** 2) * on - .8 * np.exp(-((line - .018) / .01) ** 2) * on - 1.2 * np.exp(-((x / .014) ** 2 + (y / .014) ** 2))) * fr * g.get('bones', 1)
        relief *= ss(.01, .04, along) * ss(1, .8, u)
        P = P + D * (relief * .0025)[..., None]
    # normals
    du = np.gradient(P, axis=0); dv = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    N = norm(np.cross(dv, du)); N *= np.sign((N * D).sum())
    N = norm(ndimage.gaussian_filter(N, (.7, 1., 0), mode=('nearest', 'wrap', 'nearest')))
    N = norm(lerp(ringN[None], N, ss(0, .025, along)[..., None]))
    # weights from the nearest skin of the body, or its cloth where there is none
    T = S['T']; B = S['B']
    use = T[S['cls'] == 1] if (S['cls'] == 1).sum() > 50 else T[S['cls'] > 0]
    from graft import scatter
    BP, bi, bb = scatter(B, use, 30000)
    DW = dense_w(f, np.arange(len(f.P)))
    flat = P.reshape(-1, 3); _, nn = cKDTree(BP).query(flat, 16)
    W = np.einsum('nkc,nkcb->nb', bb[nn], DW[use[bi[nn]]]) / 16
    W = W.reshape(rows + 1, n, -1)
    W = ndimage.gaussian_filter(W, (1.5, 2., 0), mode=('nearest', 'wrap', 'nearest'))
    W = lerp(ringW[None], W, ss(0, .04, along)[..., None])
    ao = np.einsum('nkc,nkc->n', bb[nn], f.mt[use[bi[nn]], 3] / 255.) / 16
    idx = np.arange((rows + 1) * n).reshape(rows + 1, n)
    a, b, c, d = idx[:-1], np.roll(idx, -1, 1)[:-1], idx[1:], np.roll(idx, -1, 1)[1:]
    I = np.r_[np.c_[a.ravel(), c.ravel(), b.ravel()], np.c_[b.ravel(), c.ravel(), d.ravel()]]
    if (fnormals(flat, I) * N.reshape(-1, 3)[I[:, 0]]).sum() < 0: I = I[:, ::-1]
    return dict(P=flat, N=N.reshape(-1, 3), W=W.reshape(-1, W.shape[-1]), I=I, ao=ao, relief=relief.ravel(), along=along.ravel(), u=np.broadcast_to(u, s.shape).ravel(),
                end=lambda t: np.interp(t, th0, e, period=2 * np.pi), open=lambda t: np.interp(t, th0, 1 - h, period=2 * np.pi), S=S, fan=fan, rows=rows, n=n)
