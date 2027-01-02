"""Heads for the character kit: the skin atlas layout, eyeballs and lashes.

Shared by the packer, the texture baker (skin.py), the hair fitter (hair.py)
and the face shapes (faces.py).
"""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import M, norm, sstep, vnormals, grid, join
from mh import SYS, read_proxy, fit_proxy
from body import Body, NB, tris
from arch import ARCH

# ------------------------------------------------------------------ atlas
# Only the head, neck, arms and hands are ever bare, so those islands of the
# MakeHuman layout are repacked to give the face most of the texels.
AW, AH = 1024, 1280
# (src x0, y0, x1, y1), (dst x, y), texels per unit of source uv
HEAD = 7
ISLES = [
    ((0.000, 0.095, 0.275, 0.288), (690, 4), 1180),    # arm 325 x 228
    ((0.488, 0.095, 0.758, 0.288), (690, 244), 1180),  # arm
    ((0.355, 0.798, 0.562, 0.995), (690, 484), 1300),  # hand 269 x 256
    ((0.565, 0.798, 0.770, 0.995), (690, 752), 1300),  # hand
    ((0.258, 0.020, 0.503, 0.133), (690, 1020), 1200), # neck 294 x 136
    ((0.752, 0.858, 0.930, 0.994), (690, 1166), 800),  # inside the mouth 142 x 109
    ((0.006, 0.361, 0.157, 0.459), (846, 1166), 1000), # eye sockets
    ((0.636, 0.177, 0.999, 0.856), (4, 4), 1860),      # head 675 x 1263, last: an arm overlaps its box
]


def isle_rect(i):
    (x0, y0, x1, y1), (dx, dy), s = ISLES[i]
    return dx, dy, int(round((x1 - x0) * s)), int(round((y1 - y0) * s))


def islands(t, n):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([t[:, :2], t[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]


def remap(uv, t, head=False):
    """Moves each connected island of uv into its place in the atlas."""
    out = np.zeros_like(uv); lab = islands(t, len(uv))
    for l in np.unique(lab):
        m = lab == l; lo, hi = uv[m].min(0), uv[m].max(0)
        fits = [i for i, ((x0, y0, x1, y1), _, _) in enumerate(ISLES) if lo[0] >= x0 and lo[1] >= y0 and hi[0] <= x1 and hi[1] <= y1]
        assert fits, (lo, hi)
        i = HEAD if head and HEAD in fits else fits[0]
        (x0, y0, x1, y1), _, _ = ISLES[i]; dx, dy, w, h = isle_rect(i)
        out[m, 0] = (dx + (uv[m, 0] - x0) / (x1 - x0) * w) / AW
        out[m, 1] = (dy + (uv[m, 1] - y0) / (y1 - y0) * h) / AH
    return out


# ------------------------------------------------------------------ head
_B = None
def body():
    global _B
    if _B is None: _B = Body()
    return _B


def proxy_tris(pr):
    return np.array([[f[0], f[k], f[k + 1]] for f in pr['obj'][2] for k in range(1, len(f) - 1)])


class Head:
    def __init__(s, key):
        B = s.B = body(); s.key = key; s.H, spec = ARCH[key]
        P = s.P = B.posed({k: w for k, w in spec.items() if w}, s.H)
        s.raw, s.k = P['raw'], P['k']; s.all = P['f'](s.raw); s.v = s.all[:NB]
        s.T = tris(B.quads); s.TUV = tris(B.quv)
        s.n = vnormals(s.v, s.T)
        g = lambda n: s.all[B.b.groups[n]]
        s.eye = g('joint-l-eye').mean(0)
        hv = g('helper-l-eye'); s.eye_r = np.linalg.norm(hv - s.eye, axis=1).mean() * 0.955
        # lid opening from the lash roots
        lo, up = g('helper-l-eyelashes-1'), g('helper-l-eyelashes-2')
        s.lash_lo, s.lash_up = lo, up
        both = np.concatenate([lo, up]) - s.eye
        s.open_x = (both[:, 0].min(), both[:, 0].max())
        uv = B.b.vt[s.TUV].mean(1); uv[:, 1] = 1 - uv[:, 1]
        lab = islands(s.TUV, len(B.b.vt))[s.TUV[:, 0]]; s.face_t = lab == lab[np.argmin(np.hypot(uv[:, 0] - 0.9, uv[:, 1] - 0.45))]
        s.face_i = np.unique(s.T[s.face_t])
        fv = s.v[s.face_i]
        s.top = fv[:, 1].max(); s.back = fv[fv[:, 1] > s.eye[1] - 0.05][:, 2].min()
        mid = fv[np.abs(fv[:, 0]) < 0.004]
        s.nose = mid[np.argmax(mid[:, 2])]
        # lips from the lip mask in uv space
        lip = (np.abs(uv[:, 0] - 0.912) < 0.012) & (np.abs(uv[:, 1] - 0.518) < 0.03)
        lv = s.v[np.unique(s.T[lip])]; s.mouth = np.array([0, lv[:, 1].mean(), lv[:, 2].max()]); s.mouth_w = lv[:, 0].max()
        below = mid[(mid[:, 1] < s.mouth[1]) & (mid[:, 2] > s.mouth[2] - 0.03 * s.eye_r / 0.016)]
        s.chin = below[:, 1].min()
        ear = (np.abs(uv[:, 0] - 0.85) < 0.02) & (np.abs(uv[:, 1] - 0.37) < 0.025)
        ev = s.v[np.unique(s.T[ear])]; ev = ev[ev[:, 0] > 0]; s.ear = ev.mean(0); s.ear_i = np.unique(s.T[ear])
        s.u = (s.eye[1] - s.chin) / 0.115  # head scale
        s.c = np.array([0, s.eye[1] + 0.012 * s.u, (s.back + s.eye[2] + 0.02 * s.u) / 2])
        s.tree = cKDTree(s.v[s.face_i])

    def fit(s, pr): return s.P['f'](fit_proxy(pr, s.raw))

    def src_of(s, v):
        """Base-mesh vertex under each point, and how far away it is."""
        d, i = cKDTree(s.v).query(v); return i, d


def raster(xy, t, attr, W, H, depth=None):
    """Fills attr[v] over triangles given in pixel space. Returns (image, mask)."""
    attr = np.asarray(attr, float).reshape(len(xy), -1); img = np.zeros((H, W, attr.shape[1])); zb = np.full((H, W), -1e9); hit = np.zeros((H, W), bool)
    for a, b, c in t:
        p = xy[[a, b, c]]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), [W - 1, H - 1])
        if x1 < x0 or y1 < y0: continue
        e1, e2 = p[1] - p[0], p[2] - p[0]; den = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(den) < 1e-12: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5 - p[0, 0], np.arange(y0, y1 + 1) + 0.5 - p[0, 1])
        w1 = (X * e2[1] - Y * e2[0]) / den; w2 = (e1[0] * Y - e1[1] * X) / den; w0 = 1 - w1 - w2
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        if depth is not None:
            z = w0 * depth[a] + w1 * depth[b] + w2 * depth[c]; sub = zb[y0:y1 + 1, x0:x1 + 1]; m &= z > sub; sub[m] = z[m]
        val = w0[m, None] * attr[a] + w1[m, None] * attr[b] + w2[m, None] * attr[c]
        img[y0:y1 + 1, x0:x1 + 1][m] = val; hit[y0:y1 + 1, x0:x1 + 1] |= m
    return img, hit


# ------------------------------------------------------------------ eyes
def opening(h):
    """Where the left eyeball shows through the lids, seen from the front."""
    r = h.eye_r; N = 160; S = 2.4 * r
    q = h.v - h.eye; near = (np.abs(q[:, :2]) < S).all(1) & (q[:, 2] > -0.01)
    t = h.T[near[h.T].all(1)]
    img, hit = raster((q[:, :2] / S * 0.5 + 0.5) * N, t, q[:, 2], N, N, q[:, 2])
    g = ((np.arange(N) + 0.5) / N - 0.5) * 2 * S; X, Y = np.meshgrid(g, g)
    R2 = r * r - X * X - Y * Y; Z = np.sqrt(np.maximum(R2, 0))
    vis = (R2 > 0) & (~hit | (img[..., 0] < Z))
    cols = np.where(vis.any(0))[0]
    xs = g[cols]; top = np.array([g[vis[:, c]].max() for c in cols]); bot = np.array([g[vis[:, c]].min() for c in cols])
    return xs, top, bot


def eyes(h):
    """Two eyeballs. uv holds the direction from the centre of the eye, shifted so the
    iris sits in the middle of the opening. `ao` is the shade the lids cast."""
    out = []; r = h.eye_r
    xs, top, bot = opening(h)
    gap = top - bot; cx = (xs * gap).sum() / gap.sum(); cy = (((top + bot) / 2) * gap).sum() / gap.sum()
    h.gaze0 = np.array([cx * 0.6 / r, cy / r + 0.06]); h.open = (xs[0], xs[-1], cx, cy, gap.max())
    rings = np.array([0, 0.12, 0.25, 0.36, 0.45, 0.55, 0.7, 0.9, 1.15, 1.45, 1.8])
    seg = 20; ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    P = np.array([[[math.sin(a) * math.cos(t), math.sin(a) * math.sin(t), math.cos(a)] for t in ang] for a in rings])
    for sg in (1, -1):
        m = grid(P * r, close=True); m.outward([0, 0, 0]); m.n = norm(m.v)
        q = m.v.copy()
        hi = np.interp(q[:, 0], xs, top); lo = np.interp(q[:, 0], xs, bot)
        t = (q[:, 1] - lo) / np.maximum(hi - lo, 0.002)
        side = np.abs((q[:, 0] - cx) / ((xs[-1] - xs[0]) / 2))
        ao = 1 - 0.55 * sstep(0.5, 1.1, t) - 0.15 * sstep(0.25, -0.1, t)
        ao *= 1 - 0.4 * sstep(0.5, 1.05, side)
        m.a['ao'] = np.clip(ao, 0.15, 1)
        d = m.n[:, :2] - h.gaze0
        m.v = m.v * [sg, 1, 1]; m.n = m.n * [sg, 1, 1]
        if sg < 0: m.t = m.t[:, ::-1].copy()
        d = d * [sg, 1]
        m.a['uv'] = np.clip(d * 0.5 + 0.5, 0, 1)
        m.v = m.v + h.eye * [sg, 1, 1]
        out.append(m)
    return join(out)


def lashes(h, cell):
    name = 'eyelashes01' if h.key == 'm' else 'eyelashes02'
    pr = read_proxy(f'{SYS}/eyelashes/{name}/{name}.mhclo'); m = proxy(h, pr, cell)
    # lower lashes are finer than cards can show
    c = m.v[m.t].mean(1); low = c[:, 1] < h.eye[1] - 0.002
    m = m.sub(~low)
    return m, pr


def proxy(h, pr, rect):
    """Mesh of a fitted proxy with its uv placed in rect (x, y, w, h) of an atlas."""
    v = h.fit(pr); vt = pr['obj'][1]; T = proxy_tris(pr)
    key = T[..., 0].astype(np.int64) * 1000000 + T[..., 1]
    uk, inv = np.unique(key.ravel(), return_inverse=True)
    src = (uk // 1000000).astype(int); uv = vt[(uk % 1000000).astype(int)].copy(); uv[:, 1] = 1 - uv[:, 1]
    uv = np.clip(uv, 0.004, 0.996) * rect[2:] + rect[:2]
    n = vnormals(v, T[..., 0])
    return M(v[src], inv.reshape(-1, 3), n[src], uv=uv, src=src.astype(float))


def sph(h, p):
    """Azimuth (0 ahead, pi behind) and height of points around the head, in head units."""
    q = (np.asarray(p) - [0, h.eye[1], h.c[2]]) / h.u
    return np.arctan2(q[..., 0], q[..., 2]), q


# hairline height above the eyes for each azimuth from the front
LINE_A = np.array([0, 0.35, 0.6, 0.85, 1.05, 1.2, 1.3, 1.38, 1.46, 1.6, 1.8, 2.0, 2.3, 3.15])
LINE_Y = np.array([0.062, 0.061, 0.059, 0.05, 0.034, 0.016, 0.006, 0.004, 0.016, 0.02, 0.01, -0.022, -0.045, -0.052])


def hairline(h, p):
    """Signed height above the hairline, in head units."""
    az, q = sph(h, p)
    ear = np.arctan2(h.ear[0], h.ear[2] - h.c[2])
    a = np.abs(az); a = np.where(a < ear, a / ear * 1.6, 1.6 + (a - ear) / (math.pi - ear) * (math.pi - 1.6))
    return q[..., 1] - np.interp(a, LINE_A, LINE_Y)


_masks = {}
def vmask(h, name):
    """One of MPFB's region masks, read at each vertex of the base mesh."""
    if name not in _masks:
        from PIL import Image
        from mh import DATA
        a = np.asarray(Image.open(f'{DATA}/textures/mpfb_{name}.jpg').convert('L'), float) / 255; H, W = a.shape
        uv = h.B.b.vt[h.TUV.ravel()]; val = a[((1 - uv[:, 1]) * (H - 1)).astype(int), (uv[:, 0] * (W - 1)).astype(int)]
        out = np.zeros(NB); np.maximum.at(out, h.T.ravel(), val); _masks[name] = out
    return _masks[name]


def lips_of(h):
    """Half width, top and bottom of the lips in head units about the mouth."""
    v = h.v[vmask(h, 'lips') > 0.5] - h.mouth
    return np.abs(v[:, 0]).max() / h.u, v[:, 1].max() / h.u, v[:, 1].min() / h.u


def beard_field(h, p, soft=1.0):
    """How thickly a beard grows at each point of the face, 0 to 1. Shared by the painted shadow and the grown beard."""
    az, q = sph(h, p); my = (h.mouth[1] - h.eye[1]) / h.u; cy = (h.chin - h.eye[1]) / h.u
    w, top_l, bot_l = lips_of(h)
    a = np.abs(az) / math.atan2(h.ear[0], h.ear[2] - h.c[2])
    # the upper edge runs from the sideburn down across the cheek and up to the moustache
    top = np.interp(a, [0, 0.12, 0.22, 0.3, 0.42, 0.6, 0.75, 0.86, 0.95], [my + 0.0235, my + 0.022, my + 0.017, my + 0.015, my + 0.019, my + 0.03, -0.026, -0.006, 0.0])
    f = sstep(0.003 * soft, -0.006 - 0.02 * soft * sstep(0.25, 0.5, a), q[..., 1] - top) * sstep(0.9, 0.85, a)
    f = f * sstep(cy - 0.04, cy - 0.012, q[..., 1])
    x, dy = np.abs(q[..., 0]) / w, q[..., 1] - my
    # the moustache overhangs the upper lip a little; the lower lip stays clear
    taper = np.sqrt(np.clip(1 - x ** 2.5, 0, 1))
    hi, lo = top_l * 0.7 * taper, -bot_l * 0.95 * taper
    gap = np.where(dy > 0, dy - hi, -dy - lo)
    gap = np.where(x > 1, (x - 1) * w, gap)
    return f * np.where(q[..., 2] > 0.05, sstep(-0.0005, 0.004, gap), 1)
