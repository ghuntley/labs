"""Draws posed figures dumped by rig.mjs, quickly and without a browser.
  python sketch.py DIR out.jpg [--only regex] [--views 0.6,1.6] [--size 256] [--cols 6] [--zoom 2.4] [--y 0.95]
Needs numpy, numba and pillow."""
import argparse, glob, json, os, re, struct
import numpy as np
from numba import njit
from PIL import Image, ImageDraw

_m = {}


def mesh(d, i):
    if i in _m: return _m[i]
    b = open(f'{d}/{i}.mesh', 'rb').read(); o = 0; P, J, W, T, K = [], [], [], [], []; base = 0
    while o < len(b):
        n, ni, k = struct.unpack_from('<3I', b, o); o += 12
        P.append(np.frombuffer(b, '<f4', n * 3, o).reshape(n, 3)); o += n * 12
        J.append(np.frombuffer(b, 'u1', n * 4, o).reshape(n, 4)); o += n * 4
        W.append(np.frombuffer(b, 'u1', n * 4, o).reshape(n, 4) / 255.); o += n * 4
        t = np.frombuffer(b, '<u4', ni, o).reshape(-1, 3).astype(np.int64); o += ni * 4
        T.append(t + base); K.append(np.full(len(t), k)); base += n
    _m[i] = (np.concatenate(P).astype(float), np.concatenate(J).astype(np.int64), np.concatenate(W), np.concatenate(T), np.concatenate(K))
    return _m[i]


def skin(d, f):
    P, J, W, T, K = mesh(d, f['id']); M = np.array(f['m']).reshape(32, 3, 4)
    J = np.minimum(J, 31); X = np.zeros_like(P)
    for c in range(4):
        m = M[J[:, c]]; X += W[:, c:c + 1] * (np.einsum('nij,nj->ni', m[:, :, :3], P) + m[:, :, 3])
    return X, T, K


@njit(cache=True)
def raster(S, T, C, img, zb):
    H, W = zb.shape
    for t in range(len(T)):
        a, b, c = S[T[t, 0]], S[T[t, 1]], S[T[t, 2]]
        x0 = max(0, int(min(a[0], b[0], c[0]))); x1 = min(W - 1, int(max(a[0], b[0], c[0])) + 1)
        y0 = max(0, int(min(a[1], b[1], c[1]))); y1 = min(H - 1, int(max(a[1], b[1], c[1])) + 1)
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den
                v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den
                w = 1 - u - v
                if u < 0 or v < 0 or w < 0: continue
                z = u * a[2] + v * b[2] + w * c[2]
                if z < zb[y, x]:
                    zb[y, x] = z; img[y, x] = C[t]


PAL = np.array([[.35, .55, .85], [.85, .45, .35], [.45, .75, .45], [.8, .7, .35], [.65, .5, .8]])


def draw(d, figs, ang, size, zoom, cy, el=0.15, centre=None):
    ss = size * 2; img = np.full((ss, ss, 3), .93); zb = np.full((ss, ss), 1e9)
    ms = [skin(d, f) for f in figs]
    allp = np.concatenate([m[0] for m in ms])
    o = np.array(centre) if centre is not None else np.array([(allp[:, 0].min() + allp[:, 0].max()) / 2, cy, (allp[:, 2].min() + allp[:, 2].max()) / 2])
    fw = np.array([np.sin(ang) * np.cos(el), np.sin(el), np.cos(ang) * np.cos(el)])
    rt = np.cross([0, 1, 0], fw); rt /= np.linalg.norm(rt); up = np.cross(fw, rt)
    R = np.stack([rt, up, -fw]); k = ss / zoom
    proj = lambda X: (lambda q: np.stack([q[:, 0] * k + ss / 2, ss / 2 - q[:, 1] * k, q[:, 2]], 1))((X - o) @ R.T)
    L = np.array([.4, .8, .5]); L = L[0] * rt + L[1] * up + L[2] * fw; L /= np.linalg.norm(L)
    # floor grid
    g = np.floor(o / .5) * .5; Q, QT = [], []
    for i in range(-6, 6):
        for j in range(-6, 6):
            x, z = g[0] + i * .5, g[2] + j * .5; n = len(Q)
            Q += [[x, 0, z], [x + .5, 0, z], [x + .5, 0, z + .5], [x, 0, z + .5]]; QT += [[n, n + 1, n + 2], [n, n + 2, n + 3]]
    QC = np.array([[.8 if (i + j) % 2 else .86] * 3 for i in range(12) for j in range(12) for _ in (0, 1)])
    raster(proj(np.array(Q, float)), np.array(QT), QC, img, zb)
    for i, (X, T, K) in enumerate(ms):
        a, b, c = X[T[:, 0]], X[T[:, 1]], X[T[:, 2]]; n = np.cross(b - a, c - a); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        n[(n @ fw) < 0] *= -1
        sh = .35 + .65 * np.clip(n @ L, 0, 1)
        col = np.where(K[:, None] == 1, np.array([.9, .72, .6]), PAL[i % 5]) * sh[:, None]
        raster(proj(X), T, col, img, zb)
    return Image.fromarray((img * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('out'); ap.add_argument('--only'); ap.add_argument('--views', default='0.6')
    ap.add_argument('--size', type=int, default=256); ap.add_argument('--cols', type=int, default=6); ap.add_argument('--zoom', type=float, default=2.4)
    ap.add_argument('--y', type=float, default=0.95); ap.add_argument('--el', type=float, default=0.15); ap.add_argument('--fixed', action='store_true')
    A = ap.parse_args()
    names = sorted(os.path.basename(f)[:-5] for f in glob.glob(A.dir + '/*.json'))
    if A.only: names = [n for n in names if re.search(A.only, n)]
    cells = []
    for n in names:
        figs = json.load(open(f'{A.dir}/{n}.json'))
        for v in A.views.split(','):
            im = draw(A.dir, figs, float(v), A.size, A.zoom, A.y, A.el, [0, A.y, 0] if A.fixed else None)
            ImageDraw.Draw(im).text((4, 3), n, fill=(0, 0, 0)); cells.append(im)
    cols = min(A.cols, len(cells)); g = Image.new('RGB', (cols * A.size, -(-len(cells) // cols) * A.size), 'white')
    for i, c in enumerate(cells): g.paste(c, (i % cols * A.size, i // cols * A.size))
    g.save(A.out, quality=88); print(A.out)
