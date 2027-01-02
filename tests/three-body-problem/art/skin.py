"""What each part of a figure is made of, and how skin, hair, eyes and mouth answer light."""
import numpy as np, cv2
from scipy import sparse
import scipy.sparse.csgraph
from figure import *
import faces

CLOTH, SKIN, HAIR, EYE, MOUTH = range(5)


def islands(part):
    """Label of the island of the texture each triangle belongs to."""
    key = np.round(part.UV * 4000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    t = inv[part.T]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); m = inv.max() + 1
    _, lab = sparse.csgraph.connected_components(sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)), directed=False)
    return lab[t[:, 0]]


def pieces(f):
    """Per triangle of the head: 'skin', 'eye', 'mouth' or 'hair'."""
    if hasattr(f, '_pieces'): return f._pieces
    h = f.head; lab = islands(h); o = (f.J['eyeL'] + f.J['eyeR']) / 2
    out = np.full(len(h.T), SKIN); main = np.bincount(lab).argmax()
    for l in np.unique(lab):
        if l == main: continue
        s = lab == l; V = h.V0[np.unique(h.T[s])]; c = V.mean(0) - o; ext = np.ptp(V, 0); uv = h.UV[h.T[s]].mean((0, 1))
        if abs(c[1]) < .015 and abs(c[0]) < .05 and abs(c[2]) < .03 and ext[1] < .05 and uv[1] < .2: out[s] = EYE
        elif faces.inner(uv[0], 1 - uv[1]) and c[2] > -.09 and abs(c[0]) < .03 and -.12 < c[1] < -.03: out[s] = MOUTH
        else: out[s] = HAIR
    f._pieces = out
    return out


def raster(part, vals):
    """Per-triangle values painted into the part's texture."""
    S = part.tex.shape[0]; img = np.full((S, S), 255, np.uint8)
    uv = np.stack([part.UV[:, 0] * S, (1 - part.UV[:, 1]) * S], 1).round().astype(np.int32)
    for tri, v in zip(uv[part.T], vals): cv2.fillConvexPoly(img, tri, int(v))
    from scipy.ndimage import distance_transform_edt
    return img[tuple(distance_transform_edt(img == 255, return_distances=False, return_indices=True))]


def lashes(f):
    """Triangles of the cut-out hair that are eyelashes."""
    h = f.hair
    if h is None: return None
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; Q = h.V0[h.T].mean(1) - o
    return (np.abs(Q[:, 1]) < .02) & (np.abs(Q[:, 0]) < .06) & (np.abs(Q[:, 0]) > .012) & (Q[:, 2] > -.01)


def texel(part):
    S = part.tex.shape[0]
    return np.clip(((1 - part.UV[:, 1]) * S).astype(int), 0, S - 1), np.clip((part.UV[:, 0] * S).astype(int), 0, S - 1)


def masks(f):
    """Texel masks of the head: skin, hair, and the class of each piece."""
    h = f.head; P, N, R = h.g(); S = P.shape[0]; c = h.tex[..., :3]
    cls = raster(h, pieces(f))
    import groom
    hm = faces.hairmask(f) if hasattr(f, '_hm') else groom.scalp_mask(f)
    hm = np.where(cls == HAIR, 1., np.where(cls == SKIN, hm, 0.)).astype(np.float32)
    if getattr(f, 'bald', False): hm = hm * 0
    # cloth laid over the neck
    ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = f.skin0 / f.skin0.sum()
    like = ss(.16, .08, np.abs(ch - rc).sum(-1))
    Q = P - (f.J['eyeL'] + f.J['eyeR']) / 2
    cloth = (cls == SKIN) * ss(-.1, -.13, Q[..., 1]) * (1 - like)
    cloth = cv2.GaussianBlur(cloth.astype(np.float32), (0, 0), 1.5)
    sk = ((cls == SKIN) * (1 - hm) * (1 - cloth)).astype(np.float32)
    return sk, hm * (1 - cloth), cls


def blur(x, s): return cv2.GaussianBlur(np.asarray(x, np.float32), (0, 0), s)


def finish(f):
    """Give skin its varied sheen and fine relief, hair a matte ground, eyes a clear iris, and the mouth depth."""
    if getattr(f, 'stretch', None): return
    h = f.head; P, N, R = h.g(); S = P.shape[0]; c = h.tex[..., :3].copy()
    sk, hm, cls = masks(f); f._masks = (sk, hm, cls)
    L = lum(c) + .02
    # fine relief read out of the skin itself
    fine = np.clip(L / blur(L, max(1., S / 400)) - 1, -.2, .2)
    mid = np.clip(blur(L, max(1., S / 500)) / blur(L, S / 90) - 1, -.25, .25)
    # sheen: the source's own map, stronger on brow, nose and lips
    sp = load_tex(f.h.name, 'head', 'specular', S)
    sp = sp[..., 0] if sp is not None else np.zeros_like(L)
    ref = np.percentile(sp[sk > .5], 90) if (sk > .5).any() else .1
    sp = np.clip(sp / max(ref, .05), 0, 1.3)
    o, m = faces.rb_frame(f.J); Q = P - o; ax, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]
    g = lambda cx, cy, rx, ry: np.exp(-(((ax - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    front = ss(-.06, -.02, z)
    tzone = np.maximum.reduce([g(0, .045, .035, .018), g(0, -.025, .012, .025), g(0, m - .035, .018, .012)]) * front
    lips = ss(1.1, .7, np.hypot(ax / .024, (y - m) / .01)) * front
    old = getattr(f, 'years', 0.)
    rough = .62 - .07 * tzone - .06 * sp - .08 * lips + .04 * old + np.clip(-mid * .8, -.03, .08)
    rough = np.clip(rough, .45, .75)
    h.rough = np.where((cls == SKIN) & (h.rough < 2), rough * sk + .7 * (1 - sk), h.rough).astype(np.float32)
    h.rough = np.where((cls == SKIN) & (sk + hm < .5) & (h.rough < 2), .85, h.rough).astype(np.float32)
    h.rough[cls == HAIR] = .7
    # relief
    bump = (fine * .6 + mid * (.25 + .2 * old)) * sk
    if hasattr(f, 'worn'): bump = bump * (1 - .6 * f.worn)
    f.bump(bump, 1.0 * S / 768, h)
    # a touch of clarity and uneven warmth in the skin
    import tailor
    mott = tailor.fbm3(Q, 60, 11, 3) * sk * front
    c = c * (1 + (mid * .12 * sk))[..., None]
    c = c * (1 + np.dstack([mott * .025, -mott * .012, -mott * .01]))
    # hair: keep it from going to pure black, so that strands still read
    dark = (hm * ss(.2, .08, L))[..., None]
    c = c + dark * (np.float32([.025, .022, .02]) * (1 + 2 * np.clip(mid, -.3, .5))[..., None])
    # mouth: falloff into the throat, teeth less stark
    mo = cls == MOUTH
    if mo.any():
        zf = np.percentile(Q[mo][:, 2], 97)
        deep = ss(zf - .008, zf - .045, Q[..., 2])
        tooth = ss(.3, .45, L) * ss(.3, .18, c[..., 0] - c[..., 2])
        mc = c * 1.15 * (1 - tooth)[..., None] + (np.float32([.74, .69, .62]) * np.clip(L / .5, .7, 1.15)[..., None]) * tooth[..., None]
        mc = mc * (1 - .6 * deep)[..., None]
        c = np.where(mo[..., None], mc, c); h.rough[mo] = .4
    h.tex[..., :3] = np.clip(c, 0, 1)
    if (cls == EYE).any(): eye(f, cls == EYE)
    # hands
    b = f.body; C = f.coords(); bs = (C['hands'] * f.skinmask()).astype(np.float32)
    f._bskin = bs
    b.rough = np.where(bs > .5, .55, b.rough).astype(np.float32)


EYE_C = (.265, .932)


def eye(f, m):
    """Repaint the eyeball: a fibrous iris with a dark limbal ring and a faintly veined white."""
    h = f.head; S = h.tex.shape[0]; c = h.tex[..., :3]
    v, u = (np.mgrid[0:S, 0:S] + .5) / S
    # find the pupil
    L = lum(c); near = m & (np.hypot(u - EYE_C[0], v - EYE_C[1]) < .02)
    w = (L < np.percentile(L[near], 15)) & near
    cx, cy = u[w].mean(), v[w].mean()
    if np.hypot(cx - EYE_C[0], cy - EYE_C[1]) > .008: cx, cy = EYE_C
    f.eye_c = (cx, cy)
    r = np.hypot(u - cx, v - cy); a = np.arctan2(v - cy, u - cx)
    IR = f.eye_r = .0205 if hasattr(f, 'worn') else .022
    ring = m & (r > IR * .5) & (r < IR * .85)
    col = np.median(c[ring], 0) if ring.any() else np.array([.3, .2, .12])
    if getattr(f, 'iris', None) is not None: col = np.asarray(f.iris)
    col = col / max(lum(col), .05) * np.clip(lum(col), .17, .3)
    rng = np.random.default_rng(5)
    def fib(n, s):
        t = blur(rng.standard_normal((1, n)).astype(np.float32), s)[0]; t /= t.std() + 1e-6
        return np.interp((a / (2 * np.pi) + .5) * n, np.arange(n + 1), np.append(t, t[0]))
    q = r / IR
    fibre = fib(720, 1.5) * .6 + fib(180, 2) * .5
    iris = col * (1 + .22 * fibre)[..., None] * (.75 + .45 * np.exp(-((q - .62) / .2) ** 2))[..., None]
    iris = iris * (1 - .7 * ss(.78, 1.0, q))[..., None]
    iris = iris * (1 - ss(.42, .34, q))[..., None] + .015
    vein = np.clip(fib(400, 1.) - 1.2, 0, 1) * ss(1.3, 2.2, q)
    white = np.float32([.70, .65, .61]) * (1 - .25 * ss(1.2, 2.6, q))[..., None]
    white = white * (1 - vein[..., None] * np.float32([.02, .12, .12])) * (1 - ss(1.6, 2.8, q)[..., None] * np.float32([0, .15, .15]))
    k = ss(1.06, .94, q)[..., None]
    new = white * (1 - k) + iris * k
    keep = ss(3.2, 2.6, q)[..., None]
    h.tex[..., :3] = np.where(m[..., None], np.clip(c * (1 - keep) + new * keep, 0, 1), c)
    h.rough[m] = .1; h.nrm[m] = [.5, .5, 1]


def per_vertex(f, owner, V, W):
    """[n, 3]: skin, hair, and either thinness (skin) or a marker: 2 eye, 3 mouth."""
    out = np.zeros((len(V), 3), np.float32)
    if not hasattr(f, '_masks'): return out
    sk, hm, cls = f._masks
    if owner is f.head:
        y, x = texel(owner); k = cls[y, x]
        S = sk.shape[0]; s2, h2 = blur(sk, S / 200), blur(hm, S / 200)
        out[:, 0] = s2[y, x]; out[:, 1] = h2[y, x]
        o, m = faces.rb_frame(f.J); Q = owner.V0 - o; ax = np.abs(Q[:, 0])
        ear = ss(.058, .07, ax) * ss(.05, .03, np.abs(Q[:, 1] + .02)) * ss(.05, .03, np.abs(Q[:, 2] + .09))
        nose = np.exp(-((ax / .02) ** 2 + ((Q[:, 1] + .035) / .015) ** 2)) * ss(0, .02, Q[:, 2]) * .6
        out[:, 2] = np.maximum(ear, nose)
        out[k == EYE] = [0, 0, 2]; out[k == MOUTH] = [0, 0, 3]; out[k == HAIR] = [0, 1, 0]
    elif owner is f.body:
        y, x = texel(owner); out[:, 0] = blur(f._bskin, 2)[y, x]
    elif owner is not None and owner is f.hair:
        out[:, 1] = 1
        l = lashes(f); out[np.unique(owner.T[l]), 1] = 0; out[np.unique(owner.T[l]), 2] = 3
    return out


def pack(pk, M):
    """Two bytes a vertex: skin and hair in four bits each, then thinness or the kind of part."""
    a = (np.round(np.clip(M[:, 0], 0, 1) * 15).astype(int)) | (np.round(np.clip(M[:, 1], 0, 1) * 15).astype(int) << 4)
    b = np.where(M[:, 2] >= 2, 250 + M[:, 2].astype(int), np.round(np.clip(M[:, 2], 0, 1) * 200).astype(int))
    pk.meta['k'] = pk.add(np.stack([a, b]), 'u1')
