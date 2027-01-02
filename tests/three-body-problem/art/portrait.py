"""Gives a head the face of an invented person from a frontal portrait (src/faces/<name>.webp).
Landmarks (found once by landmarks.py with MediaPipe, Apache-2.0) tie the portrait to the head. The head's
features move partway toward the portrait's proportions, and the portrait's skin, with its lighting taken out,
is laid over the head's own."""
import os, json, subprocess
import numpy as np, cv2
from PIL import Image
from scipy.interpolate import RBFInterpolator, LinearNDInterpolator
from scipy import ndimage
from figure import *
import faces, skin

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, 'src', 'faces')
N, SPAN, DROP = 768, .26, .03  # the frontal view: N pixels across SPAN metres, centred DROP below the eyes
PX = SPAN / N

OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]   # on the left of the picture
EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]
LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
SEAM = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
BROW_R = [46, 53, 52, 65, 55, 107, 66, 105, 63, 70]
BROW_L = [276, 283, 282, 295, 285, 336, 296, 334, 293, 300]
NOSE = [168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 97, 326, 327, 294, 278, 48, 64, 129, 358, 49, 279]
IRIS = [468, 473]


def blur(x, s): return cv2.GaussianBlur(np.asarray(x, np.float32), (0, 0), max(s, .3))


def fill(img, w, s):
    """Blur of img weighted by w, spreading into the gaps."""
    w = np.asarray(w, np.float32); num = blur(img * (w[..., None] if img.ndim == 3 else w), s); den = blur(w, s) + 1e-5
    return num / (den[..., None] if img.ndim == 3 else den)


def spread(img, w):
    """img where w is set, carried smoothly outward everywhere else."""
    out = np.zeros_like(img); have = np.zeros(w.shape, np.float32)
    for s in (3, 8, 20, 50, 120):
        den = blur(w, s); v = fill(img, w, s)
        k = np.clip(den * 4, 0, 1) * (1 - have); out += v * k[..., None]; have += k
    mean = (img * w[..., None]).sum((0, 1)) / max(w.sum(), 1)
    return out + mean * (1 - have)[..., None]


def poly(pts, shape, grow=0):
    m = np.zeros(shape[:2], np.uint8); cv2.fillPoly(m, [np.round(pts[:, :2] * 4).astype(np.int32)], 1, shift=2)
    if grow:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (abs(grow) * 2 + 1,) * 2); m = cv2.dilate(m, k) if grow > 0 else cv2.erode(m, k)
    return m.astype(np.float32)


# ---------------------------------------------------------------- landmarks
def detect(img):
    """478 landmarks in pixels (x, y, depth) for an RGB float image."""
    py = os.environ.get('MP_PY', '/tmp/mp/env/bin/python'); tmp = f'/tmp/lm-{os.getpid()}'
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(tmp + '.png')
    subprocess.run([py, os.path.join(HERE, 'landmarks.py'), tmp + '.png', tmp + '.npy'], check=True, capture_output=True)
    L = np.load(tmp + '.npy'); os.remove(tmp + '.png'); os.remove(tmp + '.npy')
    return L.astype(float)


_store = None
def known(key, make):
    """Landmarks kept in src/faces/landmarks.json, so that rebuilding needs no detector."""
    global _store
    p = os.path.join(DIR, 'landmarks.json')
    if _store is None: _store = json.load(open(p)) if os.path.exists(p) else {}
    if key not in _store:
        _store[key] = np.round(detect(make()), 1).tolist()
        cur = json.load(open(p)) if os.path.exists(p) else {}
        cur[key] = _store[key]; tmp = f'{p}.{os.getpid()}'
        json.dump(cur, open(tmp, 'w'), separators=(',', ':'), sort_keys=True); os.replace(tmp, p)
    return np.array(_store[key])


# ---------------------------------------------------------------- the head seen from the front
def to_px(Q): return np.stack([Q[..., 0] / PX + N / 2, N / 2 - (Q[..., 1] + DROP) / PX], -1)
def to_m(p): return np.stack([(p[..., 0] - N / 2) * PX, (N / 2 - p[..., 1]) * PX - DROP], -1)


def front(f):
    """Depth, uv and kind of surface behind each pixel of a frontal view of the unshaped head."""
    return faces.cached(f'front-{f.h.name}-{len(f.head.T)}', lambda: _front(f))


def _front(f):
    h = f.head; o = (f.J['eyeL'] + f.J['eyeR']) / 2; V = h.V0 - o; S = to_px(V); kinds = skin.pieces(f)
    Z = np.full((N, N), -9., np.float32); UV = np.zeros((N, N, 2), np.float32); NR = np.zeros((N, N, 3), np.float32); K = np.zeros((N, N), np.uint8)
    for t, kind in zip(h.T, kinds):
        a, b, c = S[t]
        x0, y0 = max(int(min(a[0], b[0], c[0])) - 1, 0), max(int(min(a[1], b[1], c[1])) - 1, 0)
        x1, y1 = min(int(max(a[0], b[0], c[0])) + 2, N - 1), min(int(max(a[1], b[1], c[1])) + 2, N - 1)
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + .5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w = np.stack([w0, w1, 1 - w0 - w1], -1); z = w @ V[t, 2]; sub = Z[y0:y1 + 1, x0:x1 + 1]
        m = (w.min(-1) > -.01) & (z > sub)
        if not m.any(): continue
        sub[m] = z[m]; UV[y0:y1 + 1, x0:x1 + 1][m] = w[m] @ h.UV[t]; NR[y0:y1 + 1, x0:x1 + 1][m] = w[m] @ h.N[t]; K[y0:y1 + 1, x0:x1 + 1][m] = kind
    return Z, UV, norm(NR).astype(np.float32), K


def picture(f, view, lit=True):
    Z, UV, NR, K = view
    col = faces.sample(np.ascontiguousarray(f.head.tex[..., :3]), UV)
    if lit: col = col * (.55 + .5 * np.clip(NR @ norm(np.array([.2, .3, 1.])), 0, 1))[..., None]
    col[Z < -8] = .45
    return np.clip(col, 0, 1).astype(np.float32)


def seam(f):
    """Where the lips part, in metres from between the eyes: points at which the upper and lower lip touch."""
    import express
    from scipy.spatial import cKDTree
    src = express.source(f.h.name)
    if src is None: return None
    h = f.head; o = (f.J['eyeL'] + f.J['eyeR']) / 2; Q = h.V0 - o
    d, i = src[0].query(h.V0 / f.h.grow); dy = src[1][i, 0, 1]
    lip = f.J['lip'][1] - o[1]
    s = np.nonzero((Q[:, 2] > .0) & (np.abs(Q[:, 1] - lip) < .025) & (np.abs(Q[:, 0]) < .04))[0]
    pr = cKDTree(Q[s]).query_pairs(.0012, output_type='ndarray')
    if not len(pr): return None
    a, b = s[pr[:, 0]], s[pr[:, 1]]; j = np.abs(dy[a] - dy[b])
    pts = ((Q[a] + Q[b]) / 2)[j > max(.004, j.max() * .4)]
    return pts if len(pts) > 4 else None


def head_marks(f, view):
    """The head's landmarks, with lids and the parting of the lips set on the mesh itself."""
    Z, UV, NR, K = view
    A = known('head:' + f.h.name, lambda: picture(f, view)).copy()
    # lids: fit each ring of landmarks to the opening through which the eyeball shows
    for ring in (EYE_R, EYE_L):
        c = A[ring, :2].mean(0); yy, xx = np.nonzero(K == skin.EYE)
        s = np.hypot(xx - c[0], yy - c[1]) < 70
        if s.sum() < 50: continue
        xx, yy = xx[s] + .5, yy[s] + .5
        # the corners of an eye are skin on the mesh, so keep the width found and set only the lids
        R = A[ring, :2].copy()
        for k in range(1, 16):
            if k == 8: continue
            col = np.abs(xx - R[k, 0]) < 3
            if col.sum() < 3: continue
            ny = yy[col].max() + .5 if k < 8 else yy[col].min() - .5
            A[ring[k], 1] = R[k, 1] + np.clip(ny - R[k, 1], -6, 6) * .8
    sm = seam(f)
    if sm is not None:
        c = sm[np.abs(sm[:, 0]) < .006]
        if len(c):
            dy = np.clip(to_px(c)[:, 1].mean() - (A[13, 1] + A[14, 1]) / 2, -8, 8)
            A[LIPS + SEAM, 1] += dy
    return A


# ---------------------------------------------------------------- the portrait
def load(name):
    """A portrait with its light taken out, its landmarks, and the width across its eyes."""
    p = os.path.join(DIR, name + '.webp')
    img = np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
    L = known(name, lambda: img).copy()
    flat, e = faces.cached(f'lit-{name}-{os.path.getsize(p)}', lambda: delight(img, L))
    return flat, L, e


def similarity(src, dst, w=None):
    """Scale, turn and shift taking src onto dst."""
    w = np.ones(len(src)) if w is None else w; w = w / w.sum()
    a, b = (src * w[:, None]).sum(0), (dst * w[:, None]).sum(0); X, Y = src - a, dst - b
    U, S, Vt = np.linalg.svd((X * w[:, None]).T @ Y); R = (U @ Vt).T
    k = S.sum() / ((X ** 2).sum(1) * w).sum()
    return lambda p: (p - a) @ R.T * k + b, k


def mirror_pairs(A):
    """For each landmark, its fellow across the face."""
    from scipy.spatial import cKDTree
    M = A[:, :2] * [-1, 1] + [N, 0]
    return cKDTree(A[:468, :2]).query(M[:468])[1]


def normals_of(L, shape):
    """Rough surface normals of a face from the depth of its landmarks."""
    s = 4; hh, ww = shape[0] // s, shape[1] // s
    yy, xx = np.mgrid[0:hh, 0:ww] * s
    z = LinearNDInterpolator(L[:468, :2], L[:468, 2])(xx, yy); ok = ~np.isnan(z)
    z = np.where(ok, z, np.nanmax(z)); z = blur(z, 1.5)
    gy, gx = np.gradient(z / s)
    n = norm(np.dstack([gx, gy, np.ones_like(z)]))  # depth grows away from the viewer
    return cv2.resize(n.astype(np.float32), (shape[1], shape[0])), cv2.resize(ok.astype(np.float32), (shape[1], shape[0]))


def skin_of(img, L):
    """Pixels of plain skin in a portrait: inside the face, clear of eyes, brows and lips."""
    e = np.linalg.norm(L[33, :2] - L[263, :2])
    m = poly(L[OVAL], img.shape, -int(e * .04))
    for r, g in ((EYE_R, .08), (EYE_L, .08), (BROW_R, .06), (BROW_L, .06), (LIPS, .05)): m *= 1 - poly(L[r], img.shape, int(e * g))
    return m, e


def delight(img, L, amt=.8):
    """Take the broad light and shade out of a portrait, leaving its colouring and fine relief."""
    m, e = skin_of(img, L)
    n, ok = normals_of(L, img.shape)
    lin = img ** 2.2; Y = lum(lin) + 1e-3
    # leave out beard and stubble: anything much darker than the cheeks
    cheek = np.concatenate([Y[int(L[k, 1]) - 5:int(L[k, 1]) + 5, int(L[k, 0]) - 5:int(L[k, 0]) + 5].ravel() for k in (50, 280, 151)])
    ref = np.median(cheek)
    w = m * ok * ss(ref * .45, ref * .7, Y)
    x, y, z = n[..., 0], n[..., 1], n[..., 2]
    yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]].astype(np.float32)
    u, v = (xx - L[1, 0]) / e, (yy - L[1, 1]) / e
    B = np.dstack([np.ones_like(x), x, y, z, x * y, x * z, y * z, x * x - y * y, 3 * z * z - 1, u, v])
    sel = np.nonzero((w > .5).ravel())[0][::7]
    Bm = B.reshape(-1, B.shape[-1]); t = np.log(Y.ravel()[sel])
    reg = np.eye(B.shape[-1]) * len(sel) * .002; reg[0, 0] = 0
    co = np.linalg.solve(Bm[sel].T @ Bm[sel] + reg, Bm[sel].T @ t)
    sh = (Bm @ co).reshape(Y.shape); sh -= np.median(sh.ravel()[sel])
    sh = blur(np.clip(sh, -.7, .5), e * .03)
    # and some of what is left of the broad falloff, such as shade under the brow and chin
    g = np.exp(-sh * amt)
    Y2 = Y * g
    low = np.log(fill(Y2, w, e * .12) + 1e-3); low -= np.median(low[w > .5])
    g = g * np.exp(-np.clip(low, -.5, .4) * .5 * amt)
    # carry the correction smoothly past the outline
    q = 8; sm = lambda a: cv2.resize(a.astype(np.float32), (a.shape[1] // q, a.shape[0] // q), interpolation=cv2.INTER_AREA)
    lg = spread(sm(np.log(g))[..., None].repeat(3, 2), (sm(ok * m) > .9).astype(np.float32))[..., 0]
    lg = cv2.resize(blur(lg, 2), (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)
    g = np.exp(lg)
    out = np.clip(lin * g[..., None], 0, 1) ** (1 / 2.2)
    return out.astype(np.float32), e


# ---------------------------------------------------------------- fitting
def field(src, dst, smooth=1., step=8):
    """A smooth map over the frontal view from points src to points dst."""
    rbf = RBFInterpolator(src, dst - src, kernel='thin_plate_spline', smoothing=smooth)
    g = np.arange(0, N + step, step, dtype=float); yy, xx = np.meshgrid(g, g, indexing='ij')
    D = rbf(np.stack([xx.ravel(), yy.ravel()], 1)).reshape(len(g), len(g), 2)
    D = cv2.resize(D.astype(np.float32), (len(g) * step, len(g) * step), interpolation=cv2.INTER_CUBIC)
    o = step // 2
    return D[o:o + N, o:o + N]


def at(img, p, border=cv2.BORDER_REPLICATE):
    p = np.asarray(p, np.float32); sh = p.shape[:-1]
    q = p.reshape(-1, 2) - .5; out = []
    for i in range(0, len(q), 30000):
        c = q[i:i + 30000]; out.append(cv2.remap(img, c[:, 0][None], c[:, 1][None], cv2.INTER_LINEAR, borderMode=border)[0])
    out = np.concatenate(out)
    return out.reshape(sh + out.shape[1:])


def thin(idx, pts, gap):
    keep = []
    for i in idx:
        if all(np.hypot(*(pts[i] - pts[j])) > gap for j in keep): keep.append(i)
    return keep


def wear(f, name, shape=.9, tone=.6, depth=.5, flip=False, amt=1., relief=1., clear=False):
    """Put the face in portrait `name` on this head. `shape` is how far the head takes its proportions,
    `tone` how far the skin takes its colouring. `clear` lets it cover the head's own hairline."""
    h = f.head; o = (f.J['eyeL'] + f.J['eyeR']) / 2
    view = front(f); Z, UV, NR, K = view
    A = head_marks(f, view)
    img, B, e = load(name)
    pairs = mirror_pairs(A)
    if flip:
        img = img[:, ::-1].copy(); B[:, 0] = img.shape[1] - B[:, 0]
        B = np.concatenate([B[pairs], B[[473, 474, 475, 476, 477, 468, 469, 470, 471, 472]]])
    # the colour of the iris, before the eyes are painted over
    r = max(2, int(np.linalg.norm(B[469, :2] - B[471, :2]) * .4)); cx, cy = B[468, :2].astype(int)
    patch = img[cy - r:cy + r, cx - r:cx + r].reshape(-1, 3); Lp = lum(patch)
    iris = np.median(patch[(Lp > np.percentile(Lp, 30)) & (Lp < np.percentile(Lp, 75))], 0)
    # photographs dull the iris; give back its warmth
    f.iris = iris * .4 + np.float32([.30, .19, .12]) * .6 if iris[0] >= iris[2] * .95 and iris[1] < iris[0] * 1.02 else iris

    # ---- bring the portrait over the head
    key = EYE_R + EYE_L + LIPS + NOSE + OVAL
    wts = np.array([4.] * 32 + [1.5] * 20 + [1.5] * len(NOSE) + [.12] * len(OVAL))
    T, k = similarity(B[key, :2], A[key, :2], wts)
    Bp = T(B[:, :2])
    # hold the eyes where they are
    ea = (A[EYE_R, :2].mean(0) + A[EYE_L, :2].mean(0)) / 2; eb = (Bp[EYE_R].mean(0) + Bp[EYE_L].mean(0)) / 2
    Bp = Bp + (ea - eb)
    # faces are nearly even; halve any lean left in the portrait
    M = Bp[pairs] * [-1, 1] + [N, 0]; even = (Bp[:468] + M) / 2
    G = Bp.copy(); G[:468] = even * .7 + Bp[:468] * .3

    # ---- shape
    D = (G[:468] - A[:468, :2]) * shape
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) + .5
    eyes = np.maximum(poly(A[EYE_R], (N, N)), poly(A[EYE_L], (N, N)))
    de = ndimage.distance_transform_edt(eyes < .5) * PX
    D *= ss(.004, .03, at(de.astype(np.float32), A[:468, :2]))[:, None]
    mag = np.linalg.norm(D, axis=1, keepdims=True) * PX; D *= np.minimum(1, .016 / (mag + 1e-9))
    # depth, relative to the plane of the eyes
    za = A[:468, 2] * PX; zb = B[:468, 2] * k * PX
    ref = EYE_R + EYE_L; dz = -((zb - zb[ref].mean()) - (za - za[ref].mean()))
    dz = (dz + dz[pairs]) / 2; dz = np.clip(dz * depth, -.006, .006) * ss(.004, .03, at(de.astype(np.float32), A[:468, :2]))
    dz[OVAL] *= .3
    use = thin(OVAL + LIPS[::2] + NOSE + EYE_R[::4] + EYE_L[::4] + list(range(468)), A[:, :2], 14)
    ring = np.array([[N / 2 + np.cos(a) * N * .75, N / 2 + np.sin(a) * N * .75] for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)])
    src = np.concatenate([A[use, :2], ring]); val = np.concatenate([np.column_stack([D[use], dz[use]]), np.zeros((len(ring), 3))])
    F3 = field(src, src + val[:, :2], 400.); Fz = field(src, np.column_stack([src[:, 0] + val[:, 2] / PX, src[:, 1]]), 800.)[..., 0]
    F3 = blur(F3, 6); Fz = blur(Fz, 14)

    # ---- carry the portrait into the frontal view of the unshaped head
    # lids and lips exactly; the rest loosely, so that brows and creases keep their own form
    exact = EYE_R + EYE_L + SEAM[::2] + [61, 291, 0, 17]
    loose = [i for i in thin(OVAL + NOSE + LIPS + list(range(468)), A[:, :2], 22) if i not in exact]
    # brows travel with the skin around them
    brow = np.maximum(poly(A[BROW_R], (N, N), 12), poly(A[BROW_L], (N, N), 12))
    loose = [i for i in loose if at(brow, A[i:i + 1, :2])[0] < .5 or i in OVAL]
    # inverse of the similarity, to sample the portrait
    Ti, _ = similarity(Bp, B[:, :2])
    idx = exact + loose
    # outside the face carry on with the overall fit
    far = np.array([[N / 2 + np.cos(a) * N * .6, N / 2 + np.sin(a) * N * .6] for a in np.linspace(0, 2 * np.pi, 12, endpoint=False)])
    W2 = field(np.concatenate([A[idx, :2], far]), np.concatenate([Bp[idx], far]), 30.)
    # correct the last pixels at lids and lips
    res = Bp[exact] - (A[exact, :2] + at(W2, A[exact, :2]))
    hold = [i for i in loose if at(de.astype(np.float32), A[i:i + 1, :2])[0] > .012]
    W2 = W2 + field(np.concatenate([A[exact, :2], A[hold, :2]]), np.concatenate([A[exact, :2] + res, A[hold, :2]]), 5.)
    S2 = Ti(np.dstack([xx, yy]) + W2).astype(np.float32)

    # paint over the eyeballs and any gap between the lips
    hole = np.maximum(poly(B[EYE_R], img.shape), poly(B[EYE_L], img.shape))
    hole = np.maximum(hole, poly(B[SEAM], img.shape, 1))
    near = cv2.dilate(hole, np.ones((int(e * .08) | 1,) * 2, np.uint8)) - hole
    filled = fill(img, near, e * .02)
    src_img = img * (1 - hole[..., None]) + filled * hole[..., None]
    # beyond the face carry its edge outward, so that ears and backdrop never reach the head
    inside = poly(B[OVAL], img.shape, -int(e * .03))
    ref = np.median(np.concatenate([img[int(B[c, 1]) - 6:int(B[c, 1]) + 6, int(B[c, 0]) - 6:int(B[c, 0]) + 6].reshape(-1, 3) for c in (50, 280, 205, 425)]), 0)
    chn = img / (img.sum(-1, keepdims=True) + 1e-3)
    plain = ((lum(img) > lum(ref) * .6) & (lum(img) < lum(ref) * 1.5) & (np.abs(chn - ref / ref.sum()).sum(-1) < .09)).astype(np.uint8)
    plain = cv2.erode(cv2.morphologyEx(plain, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)), np.ones((int(e * .03) | 1,) * 2, np.uint8)).astype(np.float32)
    by, bx = np.mgrid[0:img.shape[0], 0:img.shape[1]]
    top = ((by < B[9, 1]) & (np.abs(bx - B[9, 0]) < e * .4)).astype(np.float32)
    core = poly(B[OVAL], img.shape, -int(e * .12))
    # near the outline above the mouth, only plain skin
    rimz = (inside - core) * (by < B[2, 1])
    inside = inside * (1 - rimz * (1 - plain))
    inside = np.maximum(inside, poly(B[OVAL], img.shape, int(e * (.3 if clear else .12))) * top * plain)
    q = 4; small = cv2.resize(src_img, None, fx=1 / q, fy=1 / q, interpolation=cv2.INTER_AREA); ws = cv2.resize(inside, (small.shape[1], small.shape[0]))
    ws = (ws > .99).astype(np.float32)
    outer = cv2.resize(spread(small, ws), (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)
    ins = blur(cv2.erode(inside, np.ones((int(e * .03) | 1,) * 2, np.uint8)), e * .012)[..., None]
    src_img = (src_img * ins + outer * (1 - ins)).astype(np.float32)
    C = cv2.remap(src_img, S2[..., 0] - .5, S2[..., 1] - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 1)

    # ---- where it may show
    mine = picture(f, view, False)
    hm = faces.hairmask(f) if hasattr(f, '_hm') else __import__('groom').scalp_mask(f)
    if clear: hm = np.where(skin.raster(h, skin.pieces(f)) == skin.SKIN, 0, hm).astype(np.float32)
    myhair = faces.sample(hm, UV) * (Z > -8); myhair[K != skin.SKIN] = np.where(K[K != skin.SKIN] == skin.HAIR, 1, 0)
    myhair[Z < -8] = 1
    eA = np.linalg.norm(A[33, :2] - A[263, :2])
    oval = poly(A[OVAL], (N, N))
    # reach a little past the outline onto forehead and temples
    dist = (ndimage.distance_transform_edt(oval < .5) - ndimage.distance_transform_edt(oval > .5)) / eA
    feat = np.zeros((N, N), np.float32)
    for rr, g in ((EYE_R, .16), (EYE_L, .16), (BROW_R, .1), (BROW_L, .1), (LIPS, .1)): feat = np.maximum(feat, poly(A[rr], (N, N), int(eA * g)))
    cheeks = np.zeros((N, N), np.float32)
    for c in (50, 280, 205, 425, 101, 330): cv2.circle(cheeks, tuple(A[c, :2].astype(int)), int(eA * .08), 1, -1)
    cheeks = ((cheeks > 0) & (myhair < .2)) if ((cheeks > 0) & (myhair < .2)).sum() > 50 else cheeks > 0
    c1, c0 = np.median(C[cheeks], 0), np.median(mine[cheeks], 0)
    # hair or backdrop in the portrait
    Lc = lum(C); ch = C / (C.sum(-1, keepdims=True) + 1e-3); rc = c1 / c1.sum()
    odd = np.maximum(ss(.62, .45, Lc / lum(c1)), ss(.07, .12, np.abs(ch - rc).sum(-1)))
    upper = ss(A[1, 1], A[168, 1], yy)  # below the nose, darkness is beard
    theirs = blur(odd * upper * (1 - feat), 3)
    theirs = cv2.dilate(theirs, np.ones((9, 9), np.uint8))
    # below the chin the portrait shows neck
    below = ss(A[152, 1] - eA * .35, A[152, 1] - eA * .1, yy)
    side = ss(eA * .2, eA * .45, np.abs(xx - N / 2))
    reach = (.3 if clear else .1) - .14 * below
    reach = reach + (-.03 - reach) * side
    mask = ss(reach, reach - .14 - .08 * side, dist)
    mask = mask * (1 - blur(cv2.dilate(myhair, np.ones((7, 7), np.uint8)), 5)) * (1 - blur(theirs, 6))
    mask = np.maximum(mask, feat * (1 - myhair) * ss(.1, 0, dist))
    mask = (blur(mask, 4) * amt).astype(np.float32)

    # ---- colour
    goal = c0 + (c1 - c0) * tone
    goal = goal * (np.clip(lum(goal), .3, .72) / lum(goal))
    C = np.clip(C * (goal / c1), 0, 1)
    gain = goal / np.maximum(c0, .05)
    S = h.tex.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
    cls = skin.raster(h, skin.pieces(f))
    keep = ((cls == skin.SKIN) * (1 - hm))[..., None]
    h.tex[..., :3] = np.clip(h.tex[..., :3] * (1 + (gain - 1) * keep), 0, 1)
    bm = f.skinmask()[..., None]; f.body.tex[..., :3] = np.clip(f.body.tex[..., :3] * (1 + (gain - 1) * bm), 0, 1)
    f.skin0 = (f.skin0 * gain).astype(np.float32)
    mine = np.clip(mine * gain, 0, 1)
    # carry the difference in broad colour out past the edge, so that no seam shows
    inner = (mask > .8) * (1 - feat) * (K == skin.SKIN) * ss(-.35, -.15, dist) * (lum(mine) > lum(goal) * .6) * (lum(C) > lum(goal) * .7)
    ratio = np.log((C + .03) / (mine + .03))
    ratio = np.clip(ratio, -.5, .5).astype(np.float32)
    ratio = spread(cv2.resize(ratio, (N // 4, N // 4), interpolation=cv2.INTER_AREA), (cv2.resize(inner.astype(np.float32), (N // 4, N // 4)) > .99).astype(np.float32))
    ratio = cv2.resize(blur(ratio, 5), (N, N), interpolation=cv2.INTER_CUBIC)
    ratio = np.clip(ratio, -.25, .25) * ss(.6, .1, dist)[..., None]

    # ---- onto the texels
    P, Nt, R = h.g(); Q = P - o; p = to_px(Q)
    zf = at(cv2.erode(Z, np.ones((5, 5), np.uint8)), p)
    vis = ss(.012, .004, zf - Q[..., 2])
    # inside the lids and lips the surface turns away; let it take the colour at the rim
    rim = np.maximum(poly(A[EYE_R], (N, N), 6), poly(A[EYE_L], (N, N), 6)); rim = np.maximum(rim, poly(A[LIPS], (N, N), 4))
    rimt = at(rim, p)
    vis = np.maximum(vis, rimt * ss(.02, .012, zf - Q[..., 2]))
    face_on = np.maximum(ss(.15, .55, norm(Nt)[..., 2]), rimt)
    onskin = (cls == skin.SKIN).astype(np.float32)
    w = at(mask, p, cv2.BORDER_CONSTANT) * vis * face_on * onskin * (1 - hm)
    w = blur(w, .7) * onskin
    col = at(C, p)
    adj = np.exp(at(ratio.astype(np.float32), p) * (ss(-.12, -.05, Q[..., 2]) * onskin * (1 - hm))[..., None])
    base = np.clip(h.tex[..., :3] * adj, 0, 1)
    # the grain of this skin, and any beard, carried on round the jaw and temples
    import tailor
    rest = (onskin * (1 - hm) * (1 - w)).astype(np.float32)
    Lc2 = lum(C) + .05; grain = np.log(Lc2 / blur(Lc2, 6))
    g_amp = float(np.clip(grain[cheeks].std(), .01, .04))
    nz = tailor.vnoise(Q, 2200, 31) * .7 + tailor.vnoise(Q, 700, 32) * .3
    base = base * (1 + (nz * g_amp * .7 * rest)[..., None])
    jaw = np.zeros((N, N), np.float32)
    for c in (172, 397, 136, 365, 150, 379, 58, 288): cv2.circle(jaw, tuple(A[c, :2].astype(int)), int(eA * .07), 1, -1)
    jaw = (jaw > 0) & (mask > .3)
    f.stubble = 0.
    if jaw.sum() > 50 and not f.female:
        cj = np.median(C[jaw], 0); bj = np.log((cj + .03) / (goal + .03))
        f.stubble = float(np.clip((-bj.mean() - .06) * 4, 0, 1))
        if f.stubble > .05:
            my = to_m(A[13, :2])[1]; ax, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]
            line = my + .005 + ss(.03, .075, ax) * .035
            zone = ss(line + .015, line - .015, y) * ss(my - .07, my - .045, y) * ss(-.085, -.06, z)
            st = np.clip(1 + .5 * tailor.vnoise(Q, 1400, 33), .3, 1.8)
            Lb = lum(base) + .03; det = np.clip(Lb / (fill(Lb, onskin, S / 100) + 1e-3), .8, 1.2)
            want = cj * (det * (1 + .12 * (st - 1)))[..., None]
            kk = (zone * onskin * (1 - hm) * min(.85, f.stubble * 1.3))[..., None]
            base = base * (1 - kk) + np.minimum(want, base * 1.05) * kk
    h.tex[..., :3] = base * (1 - w[..., None]) + col * w[..., None]

    # ---- relief: drop the old face's creases and raise the new one's
    L = lum(C) + .05
    hgt = np.log(blur(L, 1.6) / blur(L, 12))
    hgt = hgt / max(1., float(hgt[mask > .8].std()) / .05) if (mask > .8).any() else hgt
    hgt = np.clip(hgt, -.25, .2) * (1 - .6 * f.stubble * ss(A[2, 1], A[0, 1], yy))
    quiet = 1 - .8 * np.maximum.reduce([poly(A[r_], (N, N), int(eA * .05)) for r_ in (BROW_R, BROW_L, EYE_R, EYE_L)])
    quiet = quiet * (1 - .6 * poly(A[LIPS], (N, N), 3))
    hgt = (hgt * blur(quiet, 4)).astype(np.float32)
    flat = (w * .6)[..., None]
    h.nrm = h.nrm * (1 - flat) + np.float32([.5, .5, 1]) * flat
    f.bump(at(hgt.astype(np.float32), p) * w, 1.3 * relief * S / 768, h)
    f.worn = w

    # ---- move the head
    def shift(V):
        Qv = V - o; pv = to_px(Qv)
        d = at(F3, pv); d = np.stack([d[:, 0], -d[:, 1]], 1) * PX
        dzv = at(Fz, pv) * PX
        back = ss(-.13, -.05, Qv[:, 2]) * ss(-.2, -.14, Qv[:, 1])
        front_ = ss(-.06, -.01, Qv[:, 2])
        return np.column_stack([d * back[:, None], dzv * front_])
    inv, Adj = faces.adjacency(h.V0, h.T); n = Adj.shape[0]
    U = faces.F_u(h.V0, inv, n); Dm = shift(U)
    for _ in range(2): Dm = .5 * Dm + .5 * (Adj @ Dm)
    # eyeballs stay put
    ev = np.unique(inv[h.T[skin.pieces(f) == skin.EYE].ravel()]); Dm[ev] = 0
    faces.move(f, Dm[inv])
    if f.hair is not None: f.hair.V = f.hair.V + shift(f.hair.V0)
    f.portrait = name
    # how far the mouth moved, for whatever is grown around it
    f.lipdy = float(-at(F3, A[13:14, :2])[0, 1] * PX)
    if os.environ.get('PORTRAIT_DEBUG'):
        dbg = np.hstack([picture(f, view, False), C, np.dstack([mask] * 3)])
        Image.fromarray((dbg * 255).astype(np.uint8)).save(f"{os.environ['PORTRAIT_DEBUG']}/{name}_dbg.jpg")
    return f
