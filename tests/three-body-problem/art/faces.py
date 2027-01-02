"""Gives a handful of source heads more variety. Faces are unrolled into a shared cylindrical frame
aligned on the eyes and mouth, so that one head's features, or the lines of an older MakeHuman skin,
can be laid over another. MakeHuman's shape targets (CC0) move the same way onto the head mesh."""
import glob, os, pickle
import numpy as np, cv2
from PIL import Image
from scipy.spatial import cKDTree
from scipy import sparse
import scipy.sparse.csgraph
import mh
from figure import Src, Part, load_tex, lum, ss, norm, REGOF, vnormals

W, H = 512, 384          # unrolled frame
SPAN = 1.7               # radians either side of the nose
TOP, BOT = .11, -.17     # metres above and below the eyes
AXIS = .09               # the axis sits this far behind the eyes
MOUTH = -.07             # every mouth is brought to this height in the frame
CACHE = os.path.join(mh.SRC, 'cache')


def frame(P, o, mouth):
    """Head-space points -> (u, v, radius) in the shared frame. o is midway between the eyes."""
    Q = P - o
    y = Q[..., 1]
    y = np.where(y < 0, np.where(y > mouth, y * MOUTH / mouth, MOUTH + (y - mouth)), y)
    a = np.arctan2(Q[..., 0], Q[..., 2] + AXIS)
    return (a / SPAN * .5 + .5) * W, (TOP - y) / (TOP - BOT) * H, np.hypot(Q[..., 0], Q[..., 2] + AXIS)


def unframe(y, mouth):
    return np.where(y < 0, np.where(y > MOUTH, y * mouth / MOUTH, mouth + (y - MOUTH)), y)


def unroll(V, T, UV, o, mouth):
    """Rasterise the outermost surface into the frame. Returns uv and depth maps."""
    u, v, r = frame(V, o, mouth)
    out = np.full((H, W, 2), -1, np.float32); Z = np.zeros((H, W), np.float32)
    S = np.stack([u, v], 1)
    for t in T:
        a, b, c = S[t]
        if max(a[0], b[0], c[0]) - min(a[0], b[0], c[0]) > W / 2: continue
        x0, y0 = max(int(min(a[0], b[0], c[0])) - 1, 0), max(int(min(a[1], b[1], c[1])) - 1, 0)
        x1, y1 = min(int(max(a[0], b[0], c[0])) + 2, W - 1), min(int(max(a[1], b[1], c[1])) + 2, H - 1)
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + .5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w2 = 1 - w0 - w1
        z = w0 * r[t[0]] + w1 * r[t[1]] + w2 * r[t[2]]
        sub = Z[y0:y1 + 1, x0:x1 + 1]
        m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02) & (z > sub)
        if not m.any(): continue
        sub[m] = z[m]
        out[y0:y1 + 1, x0:x1 + 1][m] = np.stack([w0[m], w1[m], w2[m]], 1) @ UV[t]
    return out, Z


def sample(img, uv):
    S = img.shape[0]
    return cv2.remap(img, (uv[..., 0] * S - .5).astype(np.float32), ((1 - uv[..., 1]) * S - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def cached(key, f):
    p = f'{CACHE}/{key}.pkl'
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    os.makedirs(CACHE, exist_ok=True); r = f()
    tmp = f'{p}.{os.getpid()}'; pickle.dump(r, open(tmp, 'wb')); os.replace(tmp, p)
    return r


def rb_frame(J):
    o = (J['eyeL'] + J['eyeR']) / 2
    return o, J['lip'][1] - o[1] - .006


def rb_outer(UV, T):
    """Triangles of the skin, leaving out mouth interior and eyeballs."""
    c = UV[T].mean(1)
    return T[~inner(c[:, 0], 1 - c[:, 1])]


def inner(u, v):
    """Mouth and eyeball in the lower left of every Rocketbox head atlas."""
    return ((u < .17) & (v > .62)) | ((u < .36) & (v > .84))


def main_island(f):
    """Texels of the one connected piece of the atlas that holds the face and neck."""
    if hasattr(f, '_isl'): return f._isl
    h = f.head; S = h.tex.shape[0]; o, _ = rb_frame(f.J)
    # weld by uv instead, so that separate islands stay separate
    key = np.round(h.UV * 4000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    t = inv[h.T]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); m = inv.max() + 1
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)).tocsr()
    n, lab = sparse.csgraph.connected_components(A, directed=False)
    big = np.bincount(lab[t[:, 0]]).argmax()
    img = np.zeros((S, S), np.uint8); other = img.copy()
    uv = np.stack([h.UV[:, 0] * S, (1 - h.UV[:, 1]) * S], 1).round().astype(np.int32)
    for tri, l in zip(uv[h.T], lab[t[:, 0]]): cv2.fillConvexPoly(img if l == big else other, tri, 1)
    from scipy.ndimage import distance_transform_edt
    f._isl = distance_transform_edt(img == 0) <= distance_transform_edt(other == 0)
    return f._isl


def largest(V, T):
    """The biggest connected piece of a mesh: a head without the cap it wears."""
    key = np.round(V * 5000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    t = inv[T]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); m = inv.max() + 1
    _, lab = sparse.csgraph.connected_components(sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)), directed=False)
    l = lab[t[:, 0]]; return T[l == np.bincount(l).argmax()]


def rb_face(name, bare=False):
    def make():
        s = Src(name); o, m = rb_frame(s.J)
        T = rb_outer(s.UV, s.parts['head'])
        if bare: T = largest(s.V, T)
        uv, Z = unroll(s.V, T, s.UV, o, m)
        col = sample(load_tex(name, 'head', 'color', 1024)[..., :3], uv)
        n = load_tex(name, 'head', 'normal', 1024)
        nrm = sample(n[..., :3], uv) if n is not None else np.tile(np.float32([.5, .5, 1]), (H, W, 1))
        return col, nrm, Z
    return cached(('rbb-' if bare else 'rb-') + name, make)


_base = None
def base():
    global _base
    if _base is None: _base = mh.Base()
    return _base


def mh_shape(sex, race='asian', age='young'):
    return base().shape({f'macrodetails/{race}-{sex}-{age}': 1})


def mh_frame(v):
    """Scale and origin taking MakeHuman decimetres into head space."""
    b = base()
    eL, eR = b.joint(v, 'joint-l-eye'), b.joint(v, 'joint-r-eye')
    o = (eL + eR) / 2
    up, lo = v[b.groups['helper-upper-teeth']], v[b.groups['helper-lower-teeth']]
    my = (up[:, 1].min() + lo[:, 1].max()) / 2
    k = .1 * .031 / ((eL[0] - eR[0]) / 2 * .1) * .97
    return o, k, (my - o[1]) * k


def mh_mesh(v):
    b = base(); o, k, m = mh_frame(v)
    fs = [f for f, g in zip(b.faces, b.fgroups) if g == 'body' and v[f[0][0], 1] > o[1] - 2.2]
    q = np.array([[c[0] for c in f] for f in fs]); t = np.array([[c[1] for c in f] for f in fs])
    key = q.ravel() * 100000 + t.ravel(); u, inv = np.unique(key, return_inverse=True); inv = inv.reshape(-1, 4)
    vi, ti = u // 100000, u % 100000
    T = np.concatenate([inv[:, [0, 1, 2]], inv[:, [0, 2, 3]]])
    return (v[vi] - o) * k, T, b.vt[ti], vi, (o, k, m)


def mh_skin(name, sex):
    def make():
        V, T, UV, _, (o, k, m) = mh_mesh(mh_shape(sex))
        uv, Z = cached('mh-uv-' + sex, lambda: unroll(V, T, UV, np.zeros(3), m))
        f = [p for p in glob.glob(f'{mh.SRC}/*/skins/{name}/*.png') if 'normal' not in p and 'bump' not in p][0]
        img = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255
        return sample(img, uv)
    return cached('mh-' + name, make)


# frame coordinates of every pixel
_yy, _xx = np.mgrid[0:H, 0:W] + .5
FA = (_xx / W - .5) * 2 * SPAN
FY = TOP - _yy / H * (TOP - BOT)
FX = FA * .11  # roughly metres around the face


def skin_zone(eyes=True, lips=True):
    """Where borrowed skin may show: below the hairline, inside the ears, above the neck."""
    z = ss(.075, .055, FY) * ss(-.135, -.115, FY) * ss(1.25, 1.0, np.abs(FA))
    if eyes: z = z * ss(.8, 1.3, np.hypot((np.abs(FX) - .034) / .02, FY / .011))
    if lips: z = z * ss(.8, 1.3, np.hypot(FX / .03, (FY - MOUTH) / .014))
    return z.astype(np.float32)


def lookup(f):
    """For each texel of this head, where it falls in the frame."""
    if hasattr(f, '_look'): return f._look
    P, N, R = f.head.g(); o, m = rb_frame(f.J)
    u, v, r = frame(P, o, m)
    _, _, Z = rb_face(f.h.name)
    z = cv2.remap(Z, u.astype(np.float32), v.astype(np.float32), cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    S = P.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
    ok = (R >= 0) & ~inner(uu, vv) & (r > z - .008)
    f._look = (u.astype(np.float32), v.astype(np.float32), ok.astype(np.float32))
    return f._look


def lay(f, img):
    u, v, ok = lookup(f)
    out = cv2.remap(np.asarray(img, np.float32), u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return out, ok


def blur(img, s): return cv2.GaussianBlur(img, (0, 0), s)


def mix(f, other, amt=.5, flip=False, zone=None):
    """Borrow another head's features, keeping this one's overall tone."""
    mine, mn, _ = rb_face(f.h.name); col, nrm, _ = rb_face(other)
    if flip: col, nrm = col[:, ::-1].copy(), nrm[:, ::-1].copy(); nrm[..., 0] = 1 - nrm[..., 0]
    z = skin_zone(False, False) if zone is None else zone
    z = (z * ss(.95, .65, np.abs(FA)) * ss(.06, .04, FY) * ss(-.125, -.1, FY)).astype(np.float32)
    sel = (z > .9) & (np.abs(FA) < .5) & (FY < -.02) & (FY > -.05)
    col = col * (np.median(mine[sel], 0) / np.median(col[sel], 0))
    # hair over either face stays out of it
    feat = (np.hypot((np.abs(FX) - .034) / .03, (FY - .008) / .025) < 1) | (np.hypot(FX / .035, (FY + .055) / .03) < 1)
    L0 = lum(np.median(mine[sel], 0))
    hair = ((lum(col) < L0 * .6) | (lum(mine) < L0 * .6)) & ~feat
    hair = cv2.dilate(hair.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    z = z * blur((~hair).astype(np.float32), 5) * amt
    c, ok = lay(f, col); n, _ = lay(f, nrm); w, _ = lay(f, z); w = (w * ok)[..., None]
    f.head.tex[..., :3] = np.clip(f.head.tex[..., :3] * (1 - w) + c * w, 0, 1)
    f.head.nrm = f.head.nrm * (1 - w) + n * w


def age(f, amt=1.0, race='asian', alt=False):
    """Lines, hollows and mottling of an older skin."""
    sex = 'female' if f.female else 'male'
    young = mh_skin(f'young_{race}_{sex}', sex)
    old = mh_skin(f'onlytheghosts_old_eurasian_{sex}' if alt else f'old_{race}_{sex}', sex)
    L0, L1 = lum(young) + .05, lum(old) + .05
    band = lambda L, a, b: blur(L, a) / blur(L, b)
    z = skin_zone()
    z = z * ss(.068, .05, FY) * ss(1.05, .8, np.abs(FA))
    # creases: what the old skin has that the young one lacks, without its grain
    crease = np.log(band(L1, 1.3, 8)) - .6 * np.log(band(L0, 1.3, 8))
    hollow = np.log(band(L1, 8, 28)) - np.log(band(L0, 8, 28))
    g = np.exp((np.clip(crease, -.3, .2) * 1.4 + np.clip(hollow, -.2, .15) * .5) * amt * z)
    # warmth drains a little and gathers in patches
    tint = (old / (L1[..., None])) / (young / (L0[..., None]))
    tint = blur(tint, 8); tint /= np.median(tint[z > .9], 0)
    tint = 1 + (np.clip(tint, .92, 1.08) - 1) * (z * amt * .6)[..., None]
    out, ok = lay(f, g[..., None] * tint); w, _ = lay(f, z); w = w * ok
    f.head.tex[..., :3] = np.clip(f.head.tex[..., :3] * np.where(w[..., None] > 0, out, 1), 0, 1)
    h, _ = lay(f, (g - 1).astype(np.float32))
    f.bump(h * ok, 2.5, f.head)


def hairmask(f):
    """Soft mask of dark hair on the head texture."""
    if hasattr(f, '_hm'): return f._hm
    P, N, R = f.head.g(); c = f.head.tex[..., :3]; S = c.shape[0]
    o, m = rb_frame(f.J); Q = P - o
    vv, uu = np.mgrid[0:S, 0:S] / S
    L, L0 = lum(c), lum(f.skin0)
    ax, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]
    dark = ss(L0 * .85, L0 * .55, L)
    # keep clear of brows, eyes, nostrils and mouth
    face = ss(.066, .058, ax) * ss(.05, .04, y) * ss(-.075, -.06, z) * ss(-.16, -.14, y)
    feat = ss(.05, .042, ax) * ss(.036, .03, y) * ss(-.05, -.04, z) * ss(-.14, -.12, y)
    if f.female: feat = ss(.05, .042, ax) * ss(.03, .026, y) * ss(-.05, -.04, z) * ss(-.14, -.12, y)
    neck = ss(-.1, -.13, y) * ss(-.1, -.07, z) + ss(-.1, -.12, y) * (1 if not f.female else .0) + ss(-.12, -.15, y)
    low = ss(-.02, -.05, y) * ss(-.09, -.07, z)
    zone = np.clip(1 - np.maximum.reduce([feat, np.clip(neck, 0, 1), low]), 0, 1)
    # inside the face and down the neck only very dark texels count
    face = np.maximum(face, ss(-.03, -.07, y))
    dark = dark * (1 - face) + ss(L0 * .55, L0 * .35, L) * face
    import skin
    cls = skin.raster(f.head, skin.pieces(f))
    # separate pieces of hair are hair throughout, highlights and all
    m = np.where(cls == skin.HAIR, 1.0, dark * zone * (cls == skin.SKIN)).astype(np.float32)
    # close the gaps left by painted highlights inside the hair
    k = max(3, S // 100) | 1
    solid = blur(cv2.morphologyEx((m > .5).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))).astype(np.float32), k / 3)
    ear = (ax > .055) & (y < .03) & (y > -.07) & (z < -.06) & (z > -.13)
    solid = ss(.6, .95, solid) * (cls == skin.SKIN) * (zone > .5) * ~ear * ss(L0 * 1.0, L0 * .7, L)
    m = m * np.where(ear, ss(L0 * .5, L0 * .3, L), 1)
    f._hm = np.maximum(m, solid).astype(np.float32)
    return f._hm


def untie(f):
    """Take the bright band off a bun."""
    P, N, R = f.head.g(); c = f.head.tex[..., :3]; S = c.shape[0]
    vv, uu = np.mgrid[0:S, 0:S] / S
    m = (vv < .12) & (c[..., 0] > .3) & (c[..., 2] < c[..., 0] * .55) & (c[..., 1] > c[..., 0] * .65)
    m = cv2.dilate(m.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    m &= vv < .13
    if m.any():
        L = lum(c); f.head.tex[m, :3] = np.float32([.1, .085, .08]) * (L[m] / (L[m].mean() + 1e-3))[:, None]
        f._hm = np.maximum(hairmask(f), m.astype(np.float32))


def strands_on(f):
    """Fine strands over the head, running back from the brow toward the nape or the bun."""
    import tailor
    P = f.head.g()[0]; o, _ = rb_frame(f.J); Q = P - o
    # polar coordinates about an axis from the brow to the back of the head
    ax = norm(np.array([0, .25 if f.female else -.5, -1.])); c = np.array([0, .02, -.09])
    u = np.array([1., 0, 0]); v = np.cross(ax, u)
    D = Q - c; t = D @ ax; a = D @ u; b = D @ v
    r = np.hypot(a, b) + 1e-5
    # stretched along the flow
    F = np.stack([a / r * .1, b / r * .1, t * .06], -1).astype(np.float32)
    return (tailor.vnoise(F, 1600, 21) * .7 + tailor.vnoise(F, 700, 22) * .5 + tailor.vnoise(F * [1, 1, 3], 160, 23) * .25).astype(np.float32)


def hair(f, col, amt=1.0, grey=0.0):
    """Recolour dark hair, keeping its strands. `grey` salts it unevenly, strand by strand."""
    from figure import hexc
    import skin
    col = hexc(col)
    def recolour(c, m, n, cover=None):
        L = lum(c); sel = m > .5
        if not sel.any(): return c
        S = L.shape[0]; w = sel.astype(np.float32)
        mean = blur(L * w, S / 40) / (blur(w, S / 40) + 1e-3)
        med = np.median(L[sel]) + .02
        # strands from the source, without its broad painted shine
        rel = np.clip((L + .03) / (mean + .03), .6, 1.6) ** .5 * np.clip((mean + .03) / (med + .01), .7, 1.4) ** .3
        tone_ = rel * (1 + .1 * n)
        a = np.clip(amt * (1 - grey * .35) - grey * .2 * n, 0, 1)[..., None]
        new = col * tone_[..., None]
        if cover is None: a = a * m[..., None]; return np.clip(c * (1 - a) + new * a, 0, 1)
        # along the hairline each texel mixes hair and skin: swap only the hair's share
        base = np.minimum(c, np.median(c[sel], 0) * 1.3)
        return np.clip(c + (new - base) * a * cover[..., None], 0, 1)
    m = hairmask(f); n = strands_on(f)
    S = m.shape[0]; k = max(3, S // 100) | 1
    c = f.head.tex[..., :3]; L = lum(c); L0 = lum(f.skin0) * .85
    if (m > .5).any():
        Lh = np.median(L[m > .5])
        share = np.clip((L0 - L) / max(L0 - Lh * 1.6, .05), 0, 1) ** 1.5
        near = blur(cv2.dilate(m, np.ones((k, k), np.uint8)), k / 3)
        deep = blur(cv2.erode((m > .5).astype(np.uint8), np.ones((k, k), np.uint8)).astype(np.float32), k / 2)
        cls = skin.raster(f.head, skin.pieces(f))
        cover = np.where(cls == skin.HAIR, 1., np.where(cls == skin.SKIN, np.maximum(share * near, deep), 0.)).astype(np.float32)
        # grey hair thins toward its edge
        cover = cover * (.7 + .3 * blur(deep, k * 1.5))
        f.head.tex[..., :3] = recolour(c, m, n, cover)
    f.bump(n * m * .3, .8, f.head)
    if f.hair is not None:
        t = f.hair.tex; S = t.shape[0]
        lash = skin.raster(f.hair, skin.lashes(f).astype(int)) > 0
        rng = np.random.default_rng(3); k = blur(rng.standard_normal((S, S)).astype(np.float32), 1.); k /= k.std()
        t[..., :3] = recolour(t[..., :3], ((t[..., 3] > .05) & ~lash).astype(np.float32), k * .5)


def tone(f, gain=(1, 1, 1), sat=1.0):
    """Weather or pale the skin of face and hands."""
    gain = np.array(gain, np.float32)
    for part in (f.head, f.body):
        c = part.tex[..., :3]; L = lum(c)[..., None]
        ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = f.skin0 / f.skin0.sum()
        if part is f.body:
            m = ss(.13, .07, np.abs(ch - rc).sum(-1)) * ss(.12, .25, L[..., 0]) * (f.skinmask() > .3)
        else:
            S = c.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S; m = (~inner(uu, vv)) * (1 - hairmask(f) * .8)
        new = (L + (c - L) * sat) * gain
        part.tex[..., :3] = np.clip(c * (1 - m[..., None]) + new * m[..., None], 0, 1)
    f.skin0 = f.skin0 * gain


# ---------------------------------------------------------------- shape
PAIRS = {
    'wide': ('head/head-scale-horiz',), 'long': ('head/head-scale-vert',), 'fat': ('head/head-fat',), 'old': ('head/head-age',),
    'jaw': ('chin/chin-width',), 'chin': ('chin/chin-prominent',), 'chinh': ('chin/chin-height',), 'bones': ('chin/chin-bones',),
    'cheek': ('cheek/*-cheek-bones',), 'full': ('cheek/*-cheek-volume',),
    'nose': ('nose/nose-scale-horiz',), 'nosel': ('nose/nose-scale-vert',), 'nosed': ('nose/nose-scale-depth',), 'hump': ('nose/nose-hump',), 'flare': ('nose/nose-flaring',),
    'mouth': ('mouth/mouth-scale-horiz',), 'lips': ('mouth/mouth-upperlip-volume', 'mouth/mouth-lowerlip-volume'),
    'eyes': ('eyes/*-eye-scale',), 'bags': ('eyes/*-eye-bag',), 'open': ('eyes/*-eye-height2',), 'brow': ('forehead/forehead-nubian',),
    'ears': ('ears/*-ear-scale',), 'jowl': ('neck/neck-double',),
}
ONE = {'square': 'head/head-square', 'round': 'head/head-round', 'oval': 'head/head-oval', 'rect': 'head/head-rectangular', 'tri': 'head/head-triangular',
       'diamond': 'head/head-diamond', 'inv': 'head/head-invertedtriangular'}
TWO = {'smile': ('mouth/mouth-angles-up', 'mouth/mouth-angles-down'), 'browup': ('eyebrows/eyebrows-trans-up', 'eyebrows/eyebrows-trans-down'),
       'tilt': ('eyes/*-eye-eyefold-angle-up', 'eyes/*-eye-eyefold-angle-down'), 'browtilt': ('eyebrows/eyebrows-angle-up', 'eyebrows/eyebrows-angle-down'),
       'tip': ('nose/nose-point-up', 'nose/nose-point-down')}


def targets(spec):
    out = {}
    for k, w in spec.items():
        if not w: continue
        if k in ONE: out[ONE[k]] = w
        elif k in TWO: out[TWO[k][0 if w > 0 else 1]] = abs(w)
        elif '/' in k: out[k] = w
        else:
            for t in PAIRS[k]: out[t + ('-incr' if w > 0 else '-decr')] = abs(w)
    return out


def random_face(seed, amt=.6):
    r = np.random.default_rng(seed)
    s = {k: float(r.uniform(-1, 1) * amt) for k in ('wide', 'long', 'fat', 'jaw', 'chin', 'chinh', 'bones', 'cheek', 'full', 'nose', 'nosel', 'nosed', 'mouth', 'lips', 'eyes', 'brow', 'browup', 'tilt', 'ears')}
    s['wide'] *= .6; s['long'] *= .6; s['eyes'] *= .6; s['fat'] *= .7
    s[str(r.choice(list(ONE)))] = float(r.uniform(.3, .9) * amt)
    return s


def adjacency(V, T):
    key = np.round(V * 5000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    t = inv[T]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); n = inv.max() + 1
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A = ((A + A.T) > 0).astype(float)
    return inv, sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def shape(f, spec=None, years=0.0, race='asian', **kw):
    """Move the head by MakeHuman targets. `years` adds the change from a young face to an old one."""
    spec = {**(spec or {}), **kw}
    sex = 'female' if f.female else 'male'
    b = base(); v0 = mh_shape(sex, race)
    d = b.shape({f'macrodetails/{race}-{sex}-young': 1, **targets(spec)}) - v0
    if years: d = d + (mh_shape(sex, race, 'old') - v0) * years
    V, T, UV, vi, (o, k, m) = mh_mesh(v0)
    D = d[vi] * k
    D -= d[b.groups['joint-l-eye']].mean(0) * k * .5 + d[b.groups['joint-r-eye']].mean(0) * k * .5
    # bring MakeHuman's mouth to the height of this head's
    ro, rm = rb_frame(f.J)
    y = V[:, 1]; fy = np.where(y < 0, np.where(y > m, y * MOUTH / m, MOUTH + (y - m)), y)
    V = V.copy(); V[:, 1] = unframe(fy, rm)
    tree = cKDTree(V)
    def field(P):
        Q = P - ro; dist, i = tree.query(Q, 12); w = 1 / (dist + .004) ** 2; w /= w.sum(1, keepdims=True)
        out = (D[i] * w[..., None]).sum(1)
        return out * (ss(-.2, -.13, Q[:, 1]) * ss(.08, .03, dist[:, 0]))[:, None]
    h = f.head; inv, A = adjacency(h.V0, h.T)
    n = A.shape[0]; U = np.zeros((n, 3)); U[inv] = h.V0
    F = field(U)
    for _ in range(3): F = .5 * F + .5 * (A @ F)
    F = F[inv]
    t = inv[h.T]
    def wn(P):
        fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros((n, 3))
        for j in range(3): np.add.at(N, t[:, j], fn)
        return norm(N)
    h.N = norm(h.N + (wn(U + F_u(F, inv, n)) - wn(U))[inv])
    h.V = h.V + F
    if f.hair is not None: f.hair.V = f.hair.V + field(f.hair.V0)


def F_u(F, inv, n):
    U = np.zeros((n, 3)); U[inv] = F; return U


def move(f, F):
    """Shift the head's vertices by F, carrying the normals along."""
    h = f.head; inv, A = adjacency(h.V0, h.T); n = A.shape[0]; t = inv[h.T]
    U = F_u(h.V, inv, n); D = F_u(F, inv, n)
    def wn(P):
        fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros((n, 3))
        for j in range(3): np.add.at(N, t[:, j], fn)
        return norm(N)
    h.N = norm(h.N + (wn(U + D) - wn(U))[inv]); h.V = h.V + F


def graft(f, other, amt=1.0, flip=False, top=.04, brows=None):
    """Take on another head's face, in shape as well as in skin, keeping this head's hair.
    Lets faces that came under a cap be worn bareheaded."""
    mine, mn, Z0 = rb_face(f.h.name); col, nrm, Z1 = rb_face(other, True)
    if flip: col, nrm, Z1 = col[:, ::-1].copy(), nrm[:, ::-1].copy(), Z1[:, ::-1].copy(); nrm[..., 0] = 1 - nrm[..., 0]
    z = (ss(.95, .7, np.abs(FA)) * ss(top + .012, top - .008, FY) * ss(-.125, -.105, FY) * (Z0 > 0) * (Z1 > 0)).astype(np.float32)
    sel = (z > .9) & (np.abs(FA) < .5) & (FY < -.02) & (FY > -.05)
    m0, m1 = np.median(mine[sel], 0), np.median(col[sel], 0)
    # the rest of this head takes the borrowed tone
    gain = 1 + (m1 / m0 - 1) * amt
    S = f.head.tex.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
    keep = ((~inner(uu, vv)) * (1 - hairmask(f)))[..., None]
    f.head.tex[..., :3] = np.clip(f.head.tex[..., :3] * (1 + (gain - 1) * keep), 0, 1)
    bm = f.skinmask()[..., None]; f.body.tex[..., :3] = np.clip(f.body.tex[..., :3] * (1 + (gain - 1) * bm), 0, 1)
    f.skin0 = f.skin0 * gain
    L0 = lum(m0); feat = (np.hypot((np.abs(FX) - .034) / .03, (FY - .008) / .025) < 1) | (np.hypot(FX / .035, (FY + .055) / .03) < 1)
    hairm = cv2.dilate((((lum(mine) < L0 * .6) | (lum(col) < lum(m1) * .55)) & ~feat).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    w = z * blur((~hairm).astype(np.float32), 5) * amt
    # heavy brows borrowed from under a cap's shadow are thinned
    brows = (.55 if other == 'Pilot_Male_01' else 0.) if brows is None else brows
    if brows:
        bz = ss(1.3, .8, np.hypot((np.abs(FX) - .036) / .03, (FY - .02) / .012))
        thin = cv2.dilate(col, np.ones((5, 3), np.uint8))
        thin = thin + (m1 - thin) * .3
        col = col * (1 - (bz * brows)[..., None]) + thin * (bz * brows)[..., None]
    c, ok = lay(f, col); n, _ = lay(f, nrm); ww, _ = lay(f, w); ww = (ww * ok)[..., None]
    f.head.tex[..., :3] = np.clip(f.head.tex[..., :3] * (1 - ww) + c * ww, 0, 1)
    f.head.nrm = f.head.nrm * (1 - ww) + n * ww
    # shape: push the surface out or in to meet the other face, gently around the eyes
    ok2 = ((Z0 > 0) & (Z1 > 0)).astype(np.float32)
    d = np.clip(Z1 - Z0, -.012, .012) * ok2
    d = blur(d, 5) / (blur(ok2, 5) + 1e-3)
    eye = ss(.7, 1.6, np.hypot((np.abs(FX) - .034) / .022, FY / .013))
    d = (d * blur(z, 6) * (.35 + .65 * eye) * amt).astype(np.float32)
    o, m = rb_frame(f.J); h = f.head
    u, v, r = frame(h.V0, o, m)
    at = lambda img: cv2.remap(img, u.astype(np.float32)[None], v.astype(np.float32)[None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)[0]
    Q = h.V0 - o; rad = np.stack([Q[:, 0], 0 * Q[:, 0], Q[:, 2] + AXIS], 1); rad = norm(rad)
    F = rad * (at(d) * ss(.03, .012, at(Z0) - r))[:, None]
    inv, A = adjacency(h.V0, h.T); D = F_u(F, inv, A.shape[0])
    for _ in range(4): D = .5 * D + .5 * (A @ D)
    move(f, D[inv])


def lineage(f, frm='caucasian', to='asian', amt=1.0, age_='child'):
    """Move a face from one ancestry's average shape toward another's, and take on its colouring."""
    sex = 'female' if f.female else 'male'; b = base()
    v0, v1 = mh_shape(sex, frm, age_), mh_shape(sex, to, age_)
    V, T, UV, vi, (o, k, m) = mh_mesh(v0)
    d = v1 - v0; mid = (d[b.groups['joint-l-eye']].mean(0) + d[b.groups['joint-r-eye']].mean(0)) / 2
    D = (d[vi] - mid) * k * amt
    ro, rm = rb_frame(f.J)
    y = V[:, 1]; fy = np.where(y < 0, np.where(y > m, y * MOUTH / m, MOUTH + (y - m)), y)
    V = V.copy(); V[:, 1] = unframe(fy, rm)
    tree = cKDTree(V); h = f.head; inv, A = adjacency(h.V0, h.T); U = F_u(h.V0, inv, A.shape[0])
    Q = U - ro; dist, i = tree.query(Q, 12); w = 1 / (dist + .004) ** 2; w /= w.sum(1, keepdims=True)
    F = (D[i] * w[..., None]).sum(1) * (ss(-.2, -.13, Q[:, 1]) * ss(.08, .03, dist[:, 0]))[:, None]
    for _ in range(3): F = .5 * F + .5 * (A @ F)
    move(f, F[inv])
    a, c = mh_skin(f'young_{frm}_{sex}', sex), mh_skin(f'young_{to}_{sex}', sex)
    z = skin_zone(False, True) * ss(.06, .04, FY) * ss(1.0, .7, np.abs(FA))
    sel = z > .9
    # the broad colouring of the other skin, and its brows
    gain = np.median(c[sel], 0) / np.median(a[sel], 0)
    rel = blur(c, 3) / (blur(a, 3) + .03) / gain
    rel = 1 + (np.clip(rel, .7, 1.3) - 1) * (z * amt)[..., None]
    out, ok = lay(f, rel.astype(np.float32)); out = 1 + (out - 1) * ok[..., None]
    h.tex[..., :3] = np.clip(h.tex[..., :3] * out, 0, 1)
    g = 1 + (gain - 1) * amt
    S = h.tex.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
    keep = ((~inner(uu, vv)) * (1 - hairmask(f)))[..., None]
    h.tex[..., :3] = np.clip(h.tex[..., :3] * (1 + (g - 1) * keep), 0, 1)
    bm = f.skinmask()[..., None]; f.body.tex[..., :3] = np.clip(f.body.tex[..., :3] * (1 + (g - 1) * bm), 0, 1)
    f.skin0 = f.skin0 * g
