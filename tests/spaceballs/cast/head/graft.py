# Seats a new head on an existing body: places it, draws its neck onto the body's neck, borrows the body's
# skin weights at the join, and lists the triangles of the old head to leave out.
import numpy as np
from scipy import ndimage
from hk import *
import gnmh as gnm, lids, topo
from figio import Fig

SKINC = (6, 11, 12)
NT = 48


def scatter(V, T, n=60000, seed=0):
    """Points spread over a surface, with the triangle and weights of each."""
    rng = np.random.default_rng(seed); A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    ar = np.linalg.norm(np.cross(B - A, C - A), axis=1); i = rng.choice(len(T), n, p=ar / ar.sum())
    u = rng.random((n, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
    b = np.c_[1 - u.sum(1), u]
    return (V[T[i]] * b[..., None]).sum(1), i, b


class Profile:
    """Radius of a neck about a vertical axis, by angle and height."""
    def __init__(self, P, zc, y0, y1, ny=40, outer=True):
        self.zc, self.y0, self.y1, self.ny = zc, y0, y1, ny
        th, r = self.polar(P)
        i = ((th + np.pi) / (2 * np.pi) * NT).astype(int) % NT; j = np.clip(((P[:, 1] - y0) / (y1 - y0) * ny).astype(int), 0, ny - 1)
        ok = (P[:, 1] >= y0) & (P[:, 1] < y1) & (r < 0.16)
        R = np.full((ny, NT), np.nan); acc = np.zeros((ny, NT)); cnt = np.zeros((ny, NT))
        np.add.at(acc, (j[ok], i[ok]), r[ok]); np.add.at(cnt, (j[ok], i[ok]), 1)
        has = cnt > 0; R[has] = acc[has] / cnt[has]
        self.has = has
        if not has.all():
            # fill around the ring first, then along the height
            for jj in range(ny):
                h = has[jj]
                if h.sum() >= 6:
                    x = np.arange(NT); R[jj] = np.interp(x, x[h], R[jj][h], period=NT)
            rows = np.where(~np.isnan(R[:, 0]))[0]
            for jj in range(ny):
                if np.isnan(R[jj, 0]): R[jj] = R[rows[np.abs(rows - jj).argmin()]]
        self.R = ndimage.gaussian_filter(R, (1.0, 1.2), mode=('nearest', 'wrap'))

    def polar(self, P):
        d = P[:, [0, 2]] - [0, self.zc]; return np.arctan2(d[:, 0], d[:, 1]), np.hypot(d[:, 0], d[:, 1])

    def at(self, P):
        th, r = self.polar(P)
        i = (th + np.pi) / (2 * np.pi) * NT - .5; j = np.clip((P[:, 1] - self.y0) / (self.y1 - self.y0) * self.ny - .5, 0, self.ny - 1)
        R = np.c_[self.R[:, -1], self.R, self.R[:, 0]]
        return ndimage.map_coordinates(R, [j, i + 1], order=1, mode='nearest')


def old_skin(f):
    return np.isin(f.mt[:, 1], SKINC)


def dense_w(f, idx):
    W = np.zeros((len(idx), 26)); j, w = f.j[idx], f.w[idx]
    for c in range(4):
        ok = j[:, c] < 26; np.add.at(W, (np.where(ok)[0], j[ok, c]), w[ok, c])
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6)


def graft(V, J, f, g):
    """V, J: the face in GNM space. g: placement. Returns positions in body space and what the join needs."""
    H = gnm.head(); A = lids.adj(); T = lids.skin_tris(); t = topo.topo()
    E = f.eye * [0, 1, 1]; s = g.get('scale', 1.0)
    mid = (J[2] + J[3]) / 2 * [0, 1, 1]
    off = np.array([0, g.get('dy', 0), g.get('dz', 0)])
    place = lambda X: (X - mid) * s + off
    W = place(V); W0 = W.copy()
    B = f.P - E
    sk = old_skin(f); BT = f.T[sk[f.T].all(1)]
    BT = BT[(np.abs(B[BT][..., 0]) < .2).all(1) & (B[BT][..., 1] > -.35).all(1)]
    BT = BT[np.linalg.norm(np.cross(B[BT[:, 1]] - B[BT[:, 0]], B[BT[:, 2]] - B[BT[:, 0]]), axis=1) > 1e-8]
    seam, band = g['seam'], g.get('band', .035)
    zc = g.get('zc', -.085)
    BP, bi, bb = scatter(B, BT)
    old = Profile(BP, zc, seam - .03, seam + band + .03)

    skin = H.g('skin'); ext = H.g('skin_exterior')
    # how far each vertex is above the cut, measured on the template so that every face shares the layout
    c = topo.cutline(H.V)
    # 1. stretch the lower neck so that the cut lands on the seam
    top = g.get('top', .05)                       # template height above the cut where stretching starts
    edge = t['edge']
    th_e = np.arctan2(W[edge, 0], W[edge, 2] - zc); o = np.argsort(th_e)
    th = np.arctan2(W[:, 0], W[:, 2] - zc)
    ye = np.interp(th, th_e[o], W[edge, 1][o], period=2 * np.pi)
    ye = smooth(ye, A, 10)
    target = seam + g.get('tilt', 0) * (W[:, 2] - zc)
    k = ss(top, 0.0, c) * skin
    W[:, 1] += (target - ye) * k
    # 2. draw the neck onto the body's
    h = W[:, 1] - target
    GT = T[(c[T] > -.01).all(1) & ext[T].all(1)]
    GP, _, _ = scatter(W, GT)
    new = Profile(GP, zc, seam - .03, seam + band + .03)
    _, r = new.polar(W)
    ratio = np.clip(old.at(W) / np.maximum(new.at(W), .01), .5, 1.6)
    # the jaw keeps its shape
    jaw = smooth(ss(.0, .02, topo.cutline(H.V) - g.get('hold', .07)) + H.g('chin_region'), A, 8)
    wgt = ss(band, g.get('lap', .012), h) * skin * (1 - np.clip(jaw, 0, 1))
    slim = g.get('slim', 1.0)
    fac = lerp(np.ones(len(W)), ratio, wgt)
    fac = smooth(fac, A, 6); fac = lerp(fac, ratio, ss(g.get('lap', .012), .004, h) * skin)
    if slim != 1.0: fac = fac * lerp(1, slim, ss(.09, .04, c) * (1 - wgt) * skin)
    d = W[:, [0, 2]] - [0, zc]
    rr = r * fac
    W[:, [0, 2]] = [0, zc] + d / np.maximum(r, 1e-6)[:, None] * rr[:, None]
    W = np.where(skin[:, None], W, W0)
    # relax the transition
    W = smooth(W, A, 6, .5, mask=(wgt * (1 - wgt) * 4).clip(0, 1) * skin)
    # lay the lowest band exactly on the body's surface, standing a hair proud of it and tucking under at the edge
    S = Surface(B, BT); lap = g.get('lap', .016)
    sel = np.where(skin & (h < band) & (c > -.02))[0]
    ti, b2, dist = S.closest(W[sel], None, 32)
    Q = S.point(ti, b2); QN = norm(S.interp(norm(f.N), ti, b2))
    lift = lerp(-.002, g.get('proud', .001), ss(0.0, .005, h[sel]))
    k = ss(lap * 2.2, lap, h[sel]) * ss(.03, .015, dist)
    W[sel] = lerp(W[sel], Q + QN * lift[:, None], k[:, None])
    W = smooth(W, A, 3, .5, mask=ss(lap * 3, lap * 1.8, h) * ss(lap * .8, lap * 1.4, h) * skin)

    # 3. weights and normals from the body at the join
    tree = cKDTree(BP); _, nn = tree.query(W, 8)
    DW = dense_w(f, np.arange(len(f.P)))
    tri = BT[bi[nn]]
    bw = np.einsum('nkc,nkcb->nb', bb[bi[nn]], DW[tri]) / 8
    bn = norm(np.einsum('nkc,nkcd->nd', bb[bi[nn]], f.N[tri]))
    bao = np.einsum('nkc,nkc->n', bb[bi[nn]], f.mt[tri, 3] / 255.) / 8
    # colour of the body's skin just below the join
    low = np.where((BP[:, 1] < seam + .01) & (BP[:, 1] > seam - .04))[0]
    if len(low) < 50: low = np.arange(len(BP))
    _, nl = cKDTree(BP[low]).query(W, 24); li = low[nl]
    buv = np.einsum('nkc,nkcd->nkd', bb[bi[li]], f.UV[BT[bi[li]]])
    bcol = np.median(sample(f.tex, buv.reshape(-1, 2)).reshape(len(W), 24, 3), 1)
    bcol = smooth(bcol, A, 10)
    headw = H.W[:, 1] + H.W[:, 2] + H.W[:, 3]
    own = np.zeros((len(W), 26)); own[:, 5] = headw; own[:, 4] = 1 - headw
    own[~skin] = 0; own[~skin, 5] = 1
    jw = ss(band * 1.3, g.get('lap', .012), h) * skin
    jw = np.maximum(jw, g.get('follow', 0) * (1 - headw) * skin)
    Wt = lerp(own, bw, jw[:, None]); Wt = smooth(Wt, A, 4, .5, mask=skin * (h > .004))
    return dict(W=W + E, J=place(J) + E, D=W - W0, place=place, unplace=lambda X: (X - off) / s + mid, s=s, E=E, join=jw, bn=bn, bao=bao, Wt=Wt, h=h, bcol=bcol, zc=zc, seam=seam, old=old)


def hide(f, g, G):
    """What the new head replaces on an old body. Returns a signed height per vertex (above 0 is cut away in the
    shader) and, for each index list, the triangles that can go altogether."""
    B = f.P - G['E']; cl = f.mt[:, 1]; on = f.onhead()
    bones = [f.xb[b] for b in g.get('drop', []) if b in f.xb]
    keepb = [f.xb[b] for b in g.get('keep', ['hat']) if b in f.xb]
    near = (np.abs(B[:, 0]) < .3) & (B[:, 1] > -.4)
    hw = f.weight([5] + bones)
    target = G['seam'] + g.get('tilt', 0) * (B[:, 2] - G['zc'])
    r = np.hypot(B[:, 0], B[:, 2] - G['zc'])
    headish = (on | old_skin(f) | (hw > .5)) & near & (r < .2)
    gone = (cl == 7) & near
    if bones: gone |= f.weight(bones) > .5
    for c in g.get('dropc', []): gone |= (cl == c) & (hw > .5)
    kept = f.weight(keepb) > .5 if keepb else np.zeros(len(B), bool)
    cut = np.where(headish & ~kept, B[:, 1] - target - g.get('lapcut', .009), -1.0)
    cut = np.where(gone & ~kept, 1.0, cut)
    pick = lambda T: np.zeros(0, bool) if T is None or not len(T) else (cut[T] > 0).all(1) | (gone[T] & ~kept[T]).any(1)
    return cut, pick(f.T), pick(f.A), pick(f.L)
