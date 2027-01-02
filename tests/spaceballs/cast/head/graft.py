# Seats a new head on an existing body: places it, draws its neck onto the body's neck, borrows the body's
# skin weights at the join, and lists the triangles of the old head to leave out.
import numpy as np
from scipy import ndimage
from hk import *
import gnmh as gnm, lids, topo, yoke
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


def fan_of(g):
    return yoke.Fan(g.get('zc', -.085), g['seam'] + .02, g.get('pivot', -.25))


def dropped(f, g): return [f.xb[b] for b in g.get('drop', []) if b in f.xb]


def graft(V, J, bodies, g):
    """V, J: the face in GNM space. g: placement. Returns positions in body space and a yoke for every body."""
    H = gnm.head(); A = lids.adj(); T = lids.skin_tris(); t = topo.topo()
    f = bodies[0]
    E = f.eye * [0, 1, 1]; s = g.get('scale', 1.0)
    mid = (J[2] + J[3]) / 2 * [0, 1, 1]
    off = np.array([0, g.get('dy', 0), g.get('dz', 0)])
    place = lambda X: (X - mid) * s + off
    W = place(V); W0 = W.copy()
    zc = g.get('zc', -.085); seam = g['seam']; band = g.get('band', .04)
    skin = H.g('skin'); ext = H.g('skin_exterior')
    c = topo.cutline(H.V)
    ang = lambda P: np.arctan2(P[:, 0], P[:, 2] - zc)
    th = ang(W)
    # 1. stretch the lower neck so that its edge lands on the seam
    edge = t['edge']; th_e = ang(W[edge]); o = np.argsort(th_e)
    ye = smooth(np.interp(th, th_e[o], W[edge, 1][o], period=2 * np.pi), A, 10)
    k = ss(g.get('top', .05), 0.0, c) * skin
    W[:, 1] += (seam - ye) * k
    W[edge, 1] = seam
    h = W[:, 1] - seam
    # 2. the neck takes a girth between its own and the body's, and stays inside every collar
    fan = fan_of(g)
    Rs, Ls = [], []
    for b in bodies:
        S = yoke.survey(b, E, fan, dropped(b, g)); R, L = yoke.surface(S, 2.5)
        if (S['rs'] > 0).sum() > 200: Rs.append(R)
        Ls.append(L)
    R = Rs[0]; L = np.min(Ls, 0)
    GT = T[(c[T] > -.01).all(1) & ext[T].all(1)]
    GP, _, _ = scatter(W, GT)
    new = Profile(GP, zc, seam - .01, seam + band + .03)
    _, r = new.polar(W)
    _, sf, _ = fan.coords(W)
    want = yoke.look(R, fan, th, np.maximum(sf, 0))
    own_r = new.at(W)
    goal = lerp(own_r * g.get('slim', 1.0), want, g.get('fit', .5))
    lim = yoke.look(np.minimum(yoke.gblur(np.minimum(L, .4), 1.), .4), fan, th, np.maximum(sf, 0))
    goal = np.minimum(goal, lim - .002)
    jaw = np.clip(smooth(ss(.0, .02, c - g.get('hold', .07)) + H.g('chin_region'), A, 8), 0, 1)
    wgt = ss(band, 0., h) * skin * (1 - jaw)
    ratio = smooth(np.clip(goal / np.maximum(own_r, .01), .6, 1.5), A, 8)
    fac = lerp(np.ones(len(W)), ratio, wgt)
    d = W[:, [0, 2]] - [0, zc]
    W[:, [0, 2]] = [0, zc] + d * fac[:, None]
    W = np.where(skin[:, None], W, W0)
    W = smooth(W, A, 8, .5, mask=ss(band * 1.2, band * .5, h) * skin * (1 - jaw))
    W[edge, 1] = seam
    # an even ring
    for _ in range(3):
        q = W[edge]; W[edge] = q * .5 + (np.roll(q, 1, 0) + np.roll(q, -1, 0)) * .25
    # 3. weights: the head's own above, shared with the neck below
    headw = H.W[:, 1] + H.W[:, 2] + H.W[:, 3]
    own = np.zeros((len(W), 26)); own[:, 5] = headw; own[:, 4] = 1 - headw
    own[~skin] = 0; own[~skin, 5] = 1
    B = f.P - E; sk = old_skin(f); BT = f.T[sk[f.T].all(1) & (np.abs(B[f.T][..., 1] - seam) < .05).all(1) & (np.abs(B[f.T][..., 0]) < .15).all(1)]
    BP, bi, bb = scatter(B, BT, 20000); DW = dense_w(f, np.arange(len(f.P)))
    near = np.where(skin & (h < band * 1.5))[0]
    _, nn = cKDTree(BP).query(W[near], 16)
    bw = own.copy(); bw[near] = np.einsum('nkc,nkcb->nb', bb[nn], DW[BT[bi[nn]]]) / 16
    jw = ss(band * 1.3, 0., h) * skin
    Wt = smooth(lerp(own, bw, jw[:, None]), A, 6, .5, mask=skin * (h < band * 1.5))
    N = vnormals(W, T)
    G = dict(W=W + E, J=place(J) + E, D=W - W0, place=place, unplace=lambda X: (X - off) / s + mid, s=s, E=E, join=jw, Wt=Wt, h=h, zc=zc, g=g, fan=fan, yokes={})
    for b in bodies:
        G['yokes'][b.name] = yoke.build(b, E, fan, W[edge], N[edge], Wt[edge], g, dropped(b, g), dense_w=dense_w)
    return G


CUT_RANGE = .25     # metres either side of the cut that the stored value spans


def hide(f, g, G):
    """What the new head and yoke replace on an old body: a signed distance per vertex, in metres inside the cut."""
    B = f.P - G['E']; cl = f.mt[:, 1]; on = f.onhead(); Y = G['yokes'][f.name]
    bones = dropped(f, g)
    keepb = [f.xb[b] for b in g.get('keep', ['hat']) if b in f.xb]
    near = (np.abs(B[:, 0]) < .3) & (B[:, 1] > -.5)
    hw = f.weight([5] + bones)
    th, s, r = G['fan'].coords(B)
    inside = Y['end'](th) - g.get('lapcut', .02) - s
    # under clothes none of the old skin is wanted
    if g.get('all'): inside = np.where(r < g['all'], np.maximum(inside, .05), inside)
    # skin well away from the yoke, such as a raised hand, is left alone
    dist, _ = cKDTree(Y['P']).query(B)
    upper = B[:, 1] > g['seam'] - .005
    headish = near & (((on | old_skin(f) | (hw > .5)) & upper & (r < .2)) | (np.isin(cl, yoke.SKINC) & (r < .3)))
    inside = np.where(upper, np.maximum(inside, B[:, 1] - g['seam']), np.where((dist > .06) & (not g.get('all')), np.minimum(inside, -.1), inside))
    gone = (cl == 7) & near & (B[:, 1] > -.45)
    if bones: gone |= f.weight(bones) > .5
    for c in g.get('dropc', []): gone |= (cl == c) & (hw > .5)
    kept = f.weight(keepb) > .5 if keepb else np.zeros(len(B), bool)
    cut = np.where(headish & ~kept, inside, -1.0)
    return np.where(gone & ~kept, 1.0, cut)


def mend(f, g, G, cut):
    """Where the yoke ends on bare skin, the body's skin beyond takes up its normals and occlusion, and what lies
    beneath the yoke sinks out of sight."""
    Y = G['yokes'][f.name]; B = f.P - G['E']
    idx = np.where(old_skin(f) & (cut > -.2) & (cut < 1))[0]
    if not len(idx): return idx, np.zeros((0, 3)), np.zeros(0), np.zeros((0, 3))
    last = np.where(Y['u'] > .8)[0]; last = last[Y['u'][last] < 1]
    d, j = cKDTree(Y['P'][last]).query(B[idx], 6)
    n0 = norm(f.N[idx]); n1 = norm(Y['N'][last][j].mean(1))
    k = ss(.08, .01, d[:, 0]) * ss(-.2, .4, (n0 * n1).sum(1))
    N = norm(lerp(n0, n1, k[:, None])); ao = lerp(f.mt[idx, 3] / 255., Y['ao'][last][j].mean(1), k)
    th, s, r = G['fan'].coords(B[idx]); _, D = G['fan'].ray(th, s)
    sink = ss(-.022, -.004, cut[idx]) * .008
    m = (k > .02) | (sink > 0)
    return idx[m], N[m], ao[m], (-D * sink[:, None])[m]
