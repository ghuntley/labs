# Grace's bedsheet toga, draped over a bare body and skinned to the same rig.
#   python3 toga.py <work> <out>
# Writes gracetoga.bin and its textures. The garment is a third skinned part, 'cloth'.
import sys, os, json, glob, pickle
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from assemble import part, graft, save
from casttex import rd, rs, save as img, lum, ss, raster, dilate

work, out = sys.argv[1:3]
HEAD, BODY, CID = 'Male_Adult_06', 'Sports_Male_01', 'gracetoga'
ld = lambda c: pickle.load(open(f'{work}/{c}.pkl', 'rb'))
H, D = ld(HEAD), ld(BODY)
NB = 22


def dense(r):
    W = np.zeros((len(r['X']), NB)); np.add.at(W, (np.repeat(np.arange(len(W)), 4), r['bi'].ravel()), r['bw'].ravel()); return W


def sparse(W):
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); return o, w


def vnorm(X, T):
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def samples(X, T, W, n=8):
    """Points scattered over the triangles, with weights."""
    rng = np.random.default_rng(2); a, b = rng.random((2, len(T), n)); s = a + b > 1; a[s], b[s] = 1 - a[s], 1 - b[s]
    L = np.stack([1 - a - b, a, b], -1)
    return np.einsum('tnk,tkc->tnc', L, X[T]).reshape(-1, 3), np.einsum('tnk,tkc->tnc', L, W[T]).reshape(-1, NB)


# ------------------------------------------------------------------ bridge the gap between the borrowed neck and the body
def rim(r, k, sel):
    """The open edge of a part, as vertex indices ordered by angle round the neck."""
    t = part(r, k).reshape(-1, 3); X = r['X']; key = {}
    w = np.array([key.setdefault(tuple(np.round(p, 4)), i) for i, p in enumerate(X)])
    E = {}
    for tri in w[t]:
        for i in range(3):
            e = tuple(sorted((tri[i], tri[(i + 1) % 3]))); E[e] = E.get(e, 0) + 1
    vs = np.array(sorted({v for e, n in E.items() if n == 1 for v in e}))
    vs = vs[sel(X[vs])]
    return vs[np.argsort(np.arctan2(X[vs, 0], X[vs, 2]))]

DX, DW, HW = D['X'], dense(D), dense(H)
ra = rim(H, 'head', lambda X: (X[:, 1] < 1.57) & (np.abs(X[:, 0]) < 0.12))
rb = rim(D, 'body', lambda X: (X[:, 1] > 1.3) & (np.abs(X[:, 0]) < 0.2))
def ring(X, N, W, vs, n):
    A = np.arctan2(X[vs, 0], X[vs, 2]); q = np.linspace(-np.pi, np.pi, n, endpoint=False)
    f = lambda M: np.stack([np.interp(q, A, M[vs, c], period=2 * np.pi) for c in range(M.shape[1])], 1)
    return f(X), f(N), f(W)
NR, MR = 64, 10
pa, na, wa = ring(H['X'], H['N'], HW, ra, NR); pb, nb, wb = ring(DX, D['N'], DW, rb, NR)
cX, cN, cW, cUV = [], [], [], []
for j in range(MR + 1):
    t = j / MR
    # a gentle curve between the rims, tucked under the upper one
    p = pa * (1 - t) + pb * t; n = na * (1 - t) + nb * t; n /= np.linalg.norm(n, axis=1, keepdims=True)
    p = p + n * (0.004 * np.sin(np.pi * t)) - n * 0.003 * (1 - t) ** 6
    if j == 0: p = p + [0, 0.015, 0]
    if j == MR: p = p + (pb - pa) / (np.linalg.norm(pb - pa, axis=1, keepdims=True) + 1e-6) * 0.02 - n * 0.003
    cX.append(p); cN.append(n); cW.append(wa * (1 - t) + wb * t); cUV.append(np.c_[np.linspace(0, 1, NR, endpoint=False), np.full(NR, t)])
cX, cN, cW, cUV = map(np.concatenate, (cX, cN, cW, cUV))
k = np.arange((MR + 1) * NR).reshape(MR + 1, NR); k2 = np.roll(k, -1, 1)
cT = np.r_[np.stack([k[:-1], k[1:], k2[1:]], -1).reshape(-1, 3), np.stack([k[:-1], k2[1:], k2[:-1]], -1).reshape(-1, 3)]
if (vnorm(cX, cT) * cN).sum() < 0: cT = cT[:, ::-1]
cM = np.c_[np.zeros(len(cX)), np.full(len(cX), 0.95)]

# ------------------------------------------------------------------ the drape
bt = part(D, 'body').reshape(-1, 3)
S, SW = samples(DX, bt, DW, 12); S2, SW2 = samples(cX, cT, cW, 4); S, SW = np.r_[S, S2], np.r_[SW, SW2]
limb = SW[:, [8, 9, 12, 13]].sum(1) + SW[:, [7, 11]].sum(1) * (np.abs(S[:, 0]) > 0.2)
core = (limb < 0.5) & (np.abs(S[:, 0]) < 0.215) & (S[:, 1] < 1.56)
Q, QW = S[core], SW[core]
tree = cKDTree(Q)

NA, NV = 112, 80
ang = np.linspace(0, 2 * np.pi, NA, endpoint=False)  # 0 at the front, +pi/2 on the figure's left
zc = 0.015
dx, dz = np.sin(ang), np.cos(ang)
wrap = lambda g, f: f(np.concatenate([g[:, -24:], g, g[:, :24]], 1))[:, 24:-24]

# radius of the body at each (angle, height)
GY = np.linspace(0.4, 1.6, 121)
qa = np.arctan2(Q[:, 0], Q[:, 2] - zc) % (2 * np.pi); qr = np.hypot(Q[:, 0], Q[:, 2] - zc)
grid = np.zeros((len(GY), NA))
np.maximum.at(grid, (np.clip(((Q[:, 1] - 0.4) * 100).round().astype(int), 0, 120), (qa / (2 * np.pi) * NA).round().astype(int) % NA), qr)
grid = wrap(grid, lambda g: ndimage.maximum_filter(g, (5, 11)))
# cloth falls from the widest point above, drawing in slowly toward the waist and flaring below the hips
hang = grid.copy()
start = np.searchsorted(GY, 1.36)
for i in range(start, -1, -1):
    fall = 0.0022 if GY[i] > 1.02 else 0.0004 if GY[i] > 0.9 else -0.0005
    hang[i] = np.maximum(grid[i], hang[i + 1] - fall)
hang = wrap(hang, lambda g: ndimage.gaussian_filter(g, (2.5, 3)))
hang = np.maximum(hang, wrap(grid, lambda g: ndimage.gaussian_filter(g, 1.2)))
hang[:, np.sin(ang) < -0.5] = np.minimum(hang[:, np.sin(ang) < -0.5], np.where(GY[:, None] > 1.2, 0.175, 9))

# the upper edge runs from under the right arm up over the left shoulder
over = ss(0.1, 0.75, np.sin(ang))
edge = 1.31 + 0.13 * ss(-1, 0.6, np.sin(ang))
edge = edge + over * 0.06
hem = 0.52 + 0.04 * np.sin(ang + 0.8) + 0.015 * np.sin(3 * ang)
v = np.linspace(0, 1, NV)[:, None]
Y = hem[None] + (edge[None] - hem[None]) * v
R = ndimage.map_coordinates(hang, [(Y - 0.4) * 100, np.broadcast_to(np.arange(NA), Y.shape).astype(float)], order=1, mode='nearest')
rng = np.random.default_rng(7)
A = np.broadcast_to(ang, Y.shape)
up = ss(0.98, 1.18, Y)
# folds fan out from the knot on the left shoulder; below the hips they hang
fan = np.arctan2(Y - 1.45, (np.cos(A) * 0.1 + 0.12 - np.sin(A) * 0.12) + 0.02)
diag = np.sin(fan * 11 + np.sin(A * 2) * 0.8) * 0.8 + np.sin(fan * 17 + 1.3) * 0.2
fallf = np.sin(A * 12 + np.sin(A * 2 + Y * 3) * 1.3) * 0.7 + np.sin(A * 19 + 2 + Y * 2) * 0.3
fold = diag * up * 0.007 * ss(0.0, 0.25, np.hypot(Y - 1.45, (np.sin(A) - 0.8) * 0.15)) + fallf * (1 - up) * (0.005 + 0.02 * ss(1.0, 0.52, Y))
dist_top = edge[None] - Y
roll = np.exp(-(dist_top / 0.015) ** 2) * 0.006
lapY = 1.0 + 0.1 * np.sin(ang + 2.2)
lap = ss(lapY[None] - 0.006, lapY[None] + 0.006, Y) * 0.008
R2 = R + 0.008 + 0.008 * ss(0.0, 0.08, dist_top) + 0.014 * ss(1.0, 0.6, Y) + fold * ss(0.0, 0.06, dist_top) + roll + lap
G = np.stack([dx[None] * R2, Y, zc + dz[None] * R2], -1)
# over the left shoulder the cloth turns in and lies across the trapezius
cap = over[None] * ss(0.9, 1.0, v)
inner = np.stack([np.full(NA, 0.075) + 0.01 * np.abs(dz), np.full(NA, 1.515) - 0.03 * np.abs(dz), zc + dz * 0.085], -1)
G = G * (1 - cap[..., None]) + inner[None] * cap[..., None]
G[..., 1] += np.sin(cap * np.pi) * 0.02
sm = np.stack([wrap(G[..., c], lambda g: ndimage.gaussian_filter(g, (1.5, 1.5), mode='nearest')) for c in range(3)], -1)
m = ss(0.0, 0.3, cap)[..., None]; G = G * (1 - m) + sm * m
P = G.reshape(-1, 3)

# weights from the nearest body points, smoothed; the skirt follows the legs
_, ii = tree.query(P, 16); GW = QW[ii].mean(1)
GW[:, [7, 8, 9, 11, 12, 13]] *= 0.3
GW /= np.maximum(GW.sum(1, keepdims=True), 1e-6)
side = ss(-0.07, 0.07, P[:, 0]); drop = ss(0.97, 0.78, P[:, 1])
LW = np.zeros_like(GW); LW[:, 0] = 1 - drop; LW[:, 14] = drop * side; LW[:, 18] = drop * (1 - side)
mixk = ss(1.02, 0.94, P[:, 1])[:, None]
GW = GW * (1 - mixk) + LW * mixk
GW = np.stack([wrap(GW[:, b].reshape(NV, NA), lambda g: ndimage.gaussian_filter(g, (2.5, 2), mode='nearest')).ravel() for b in range(NB)], 1)
GW /= GW.sum(1, keepdims=True)

idx = np.arange(NV * NA).reshape(NV, NA)
def quads(k, closed):
    k2 = np.roll(k, -1, 1) if closed else k[:, 1:]; k1 = k if closed else k[:, :-1]
    return np.r_[np.stack([k1[:-1], k2[:-1], k2[1:]], -1).reshape(-1, 3), np.stack([k1[:-1], k2[1:], k1[1:]], -1).reshape(-1, 3)]
T0 = quads(idx, True); GN = vnorm(P, T0)
flip = (GN[:, 0] * P[:, 0]).mean() < 0
if flip: GN = -GN
src = idx[:, np.r_[np.arange(NA), 0]].ravel()
gX, gN, gW = P[src], GN[src], GW[src]
gUV = np.stack([np.broadcast_to(np.arange(NA + 1) / NA, (NV, NA + 1)), np.broadcast_to(v, (NV, NA + 1)) * 0.8], -1).reshape(-1, 2)
gT = quads(np.arange(NV * (NA + 1)).reshape(NV, NA + 1), False)
if flip: gT = gT[:, ::-1]
gAO = np.clip(0.9 + fold.ravel()[src] * 6, 0.7, 1)

# body hidden well inside the drape is dropped so that it cannot poke through
def hidden(X):
    a = np.arctan2(X[:, 0], X[:, 2] - zc) % (2 * np.pi); i = (a / (2 * np.pi) * NA).round().astype(int) % NA
    return (X[:, 1] > hem[i] + 0.12) & (X[:, 1] < np.minimum(edge[i], 1.40) - 0.06) & (np.abs(X[:, 0]) < 0.2)

# the knot on the shoulder and its two loose ends
def blob(c, r, n=14, m=10, squash=None):
    u, w = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0.05, np.pi - 0.05, m))
    s = np.stack([np.sin(w) * np.cos(u), np.cos(w), np.sin(w) * np.sin(u)], -1)
    bump = 1 + 0.15 * np.sin(u * 3 + w * 6)
    X = c + s * r * bump[..., None]
    k = np.arange(m * (n + 1)).reshape(m, n + 1)
    T = np.r_[np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)]
    X = X.reshape(-1, 3); N = vnorm(X, T)
    if (N * (X - c)).sum() < 0: T = T[:, ::-1]; N = -N
    return X, N, T, np.stack([u / (2 * np.pi) * 0.3, 0.85 + w / np.pi * 0.12], -1).reshape(-1, 2)

def tail(path, w0, w1, n=8):
    path = np.array(path); t = np.linspace(0, 1, 16)
    pts = np.stack([np.interp(t, np.linspace(0, 1, len(path)), path[:, k]) for k in range(3)], 1)
    pts = ndimage.gaussian_filter1d(pts, 1.5, axis=0, mode='nearest')
    rows = []
    for i, p in enumerate(pts):
        tg = pts[min(i + 1, 15)] - pts[max(i - 1, 0)]; tg /= np.linalg.norm(tg)
        sd = np.cross(tg, [0, 0, 1.0]); sd /= np.linalg.norm(sd); nm = np.cross(sd, tg)
        w = w0 + (w1 - w0) * t[i]
        for s in np.linspace(-1, 1, n): rows.append(p + sd * s * w + nm * 0.006 * np.sin(s * 5 + i * 0.4))
    X = np.array(rows); k = np.arange(16 * n).reshape(16, n)
    T = np.r_[np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)]
    N = vnorm(X, T)
    if N[:, 2].mean() < 0: T = T[:, ::-1]; N = -N
    uu, vv = np.meshgrid(np.linspace(0.4, 0.6, n), np.linspace(0.84, 0.98, 16))
    return X, N, T, np.stack([uu, vv], -1).reshape(-1, 2)

front = P[(P[:, 2] > 0.03) & (np.abs(P[:, 0] - 0.11) < 0.02) & (np.abs(P[:, 1] - 1.40) < 0.02)]
kc = front[np.argmax(front[:, 2])] + [0, 0, 0.008] if len(front) else np.array([0.11, 1.44, 0.12])
kw = GW[np.argmin(np.linalg.norm(P - kc, axis=1))]
def onfront(x, y, off=0.02):
    s = P[(np.abs(P[:, 0] - x) < 0.02) & (np.abs(P[:, 1] - y) < 0.02)]
    return [x, y, (s[:, 2].max() if len(s) else kc[2]) + off]
for X, N, T, U in (blob(kc, np.array([0.03, 0.024, 0.022])),
                   tail([kc, onfront(kc[0] + 0.02, kc[1] - 0.07, 0.015), onfront(kc[0] + 0.025, kc[1] - 0.17, 0.015)], 0.014, 0.04),
                   tail([kc, onfront(kc[0] - 0.03, kc[1] - 0.06, 0.02), onfront(kc[0] - 0.05, kc[1] - 0.13, 0.02)], 0.014, 0.035)):
    gT = np.r_[gT, T + len(gX)]; gX = np.r_[gX, X]; gN = np.r_[gN, N]; gUV = np.r_[gUV, U]; gW = np.r_[gW, GW[cKDTree(P).query(X)[1]]]; gAO = np.r_[gAO, np.full(len(X), 0.9)]

# ------------------------------------------------------------------ assemble
r = graft(H, D)
_, s0, n0 = r['meta']['parts'][0]
tri = r['idx'][s0:s0 + n0].reshape(-1, 3); vis = tri[~hidden(r['X'])[tri].all(1)].ravel(); cut = n0 - len(vis)
r['idx'] = np.r_[vis, r['idx'][n0:]]
r['meta']['parts'] = [[k, s - cut if s else 0, c if s else len(vis)] for k, s, c in r['meta']['parts']]
def add(name, X, N, U, W, T, mask):
    bi, bw = sparse(W); n = len(r['X'])
    r['meta']['parts'] = r['meta']['parts'] + [[name, len(r['idx']), T.size]]
    r['idx'] = np.r_[r['idx'], T.ravel() + n]
    for k, val in (('X', X), ('N', N), ('uv', U), ('bi', bi), ('bw', bw), ('mask', mask)): r[k] = np.r_[r[k], val]
r['mask'] = r['mask'].copy(); low_ = r['X'][:, 1] < 1.56; r['mask'][low_ & (np.arange(len(low_)) >= len(np.unique(part(D, 'body')))), 1] = np.maximum(r['mask'][low_ & (np.arange(len(low_)) >= len(np.unique(part(D, 'body')))), 1], 0.95)
add('chest', cX, cN, cUV, cW, cT[~hidden(cX)[cT].all(1)], cM)
add('cloth', gX, gN, gUV, gW, gT, np.c_[np.zeros(len(gX)), gAO])
save(r, f'{out}/{CID}.bin', head='grace', drape=1)

# ------------------------------------------------------------------ textures
def tex(c, k):
    i = json.load(open(f'{work}/{c}.json')); return glob.glob(f"{i['dir']}/{i['prefix']}_{k}*.tga")[0]
g = np.load(f'{work}/{HEAD}.npz')
face = rs(rd(tex(HEAD, 'head_color')), 512)
pos, _ = raster(g['P'], g['head'], g['headuv'], 512, g['P'].astype(np.float32)); e = g['eyeL']
chk = (np.abs(np.abs(pos[..., 0]) - 0.035) < 0.01) & (np.abs(pos[..., 2] - (e[2] - 0.03)) < 0.01) & (pos[..., 1] < e[1] + 0.03)
tone = np.median(face[chk], 0)

B = 1024
bc, bn = rs(rd(tex(BODY, 'body_color')), B), rs(rd(tex(BODY, 'body_normal')), B)
gb = np.load(f'{work}/{BODY}.npz')
bp, cov = raster(gb['P'], gb['body'], gb['bodyuv'], 512, gb['P'].astype(np.float32)); bp = cv2.resize(dilate(bp, cov, 8), (B, B)); cov = cv2.resize(cov, (B, B))
l = lum(bc); skin = (cov > 0.5) & (bc[..., 0] - bc[..., 2] > 0.08)
shipped = rs(rd(os.path.join(out, 'grace_h.webp')), 512)
def at_rim(im, uv):
    n = im.shape[0]; return np.median(im[np.clip(((1 - uv[:, 1]) * n).astype(int), 0, n - 1), np.clip((uv[:, 0] * n).astype(int), 0, n - 1)], 0)
hu = np.unique(part(H, 'head')); hu = hu[H['X'][hu, 1] < H['X'][ra, 1].min() + 0.03]
bu = np.unique(bt); bu = bu[(DX[bu, 1] > 1.33) & (DX[bu, 1] < 1.42) & (np.abs(DX[bu, 0]) < 0.1) & (DX[bu, 2] > 0.05)]
t0 = at_rim(shipped, H['uv'][hu])
bc = bc * ((t0 * 0.5 + tone * 0.45) / at_rim(bc, D['uv'][bu]))
# plain grey undershorts in place of the printed trunks
shorts = ((cov > 0.3) & ~skin & (bp[..., 2] > 0.5) & (bp[..., 2] < 1.1)).astype(np.float32)
shorts = cv2.GaussianBlur(cv2.morphologyEx(shorts, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)), (0, 0), 1.5)
grey = (0.16 + 0.1 * np.clip(cv2.GaussianBlur(l, (0, 0), 6) * 3, 0, 1))[..., None] * np.array([0.9, 0.95, 1.05])
bc = bc * (1 - shorts[..., None]) + grey * shorts[..., None]
img(bc, f'{out}/{CID}_b.webp', 84)
img(np.dstack([bn[..., :2], 0.55 + 0.3 * shorts]), f'{out}/{CID}_bn.webp', 82)

# the bridge runs from the tone at the foot of the neck to the tone of the chest
t1 = at_rim(bc, D['uv'][bu])
print('tones', tone, t0, t1)
tt = np.linspace(1, 0, 64)[:, None, None]
img(np.broadcast_to(t0 * (1 - tt) + t1 * tt, (64, 64, 3)), f'{out}/{CID}_k.webp', 90)
img(np.broadcast_to(np.array([0.5, 0.5, 0.58]), (16, 16, 3)), f'{out}/{CID}_kn.webp', 90)

# linen: fine creases and a hem, in the garment's own uvs
W_, H_ = 1024, 1024
yy, xx = np.mgrid[0:H_, 0:W_] / W_; vv = (1 - yy) / 0.8
def nz(s, sx=None):
    n = ndimage.gaussian_filter(rng.normal(size=(H_, W_)), (s, sx or s), mode='wrap'); return n / n.std()
warp = nz(60)
upm = ss(0.45, 0.75, vv)
crease = (np.sin((xx * 14 - vv * 5 + warp * 0.3) * 2 * np.pi) * upm + np.sin((xx * 18 + warp * 0.3) * 2 * np.pi) * (1 - upm)) * (0.5 + 0.5 * np.tanh(nz(50)))
hgt = (crease * 0.5 + nz(20, 8) * 0.2).astype(np.float32)
hemm = ((np.abs(vv - 0.03) < 0.003) | (np.abs(vv - 0.97) < 0.003)).astype(np.float32)
hgt = hgt - cv2.GaussianBlur(hemm, (0, 0), 1.5) * 2
gx, gy = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, ksize=5) / 12, cv2.Sobel(hgt, cv2.CV_32F, 0, 1, ksize=5) / 12
img(np.dstack([np.clip(0.5 - gx * 0.6, 0, 1), np.clip(0.5 + gy * 0.6, 0, 1), np.full_like(hgt, 0.92)]), f'{out}/{CID}_gn.webp', 84)
alb = (0.80 + 0.025 * hgt + 0.012 * nz(60))[..., None] * np.array([1.0, 0.985, 0.95])
img(alb, f'{out}/{CID}_g.webp', 84)
print('toga', len(gX), 'verts')
