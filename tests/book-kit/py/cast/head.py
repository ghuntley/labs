"""Head identities: GNM statistics, semantic sliders, age and asymmetry."""
import functools
import numpy as np
from scipy.spatial import cKDTree
from .geo import *
from . import gnm, shape, faces, mh, lids

@functools.lru_cache(None)
def _mh_head_delta(kind, male):
    """Shape change of a MakeHuman age macro on GNM head vertices, with global scale and shift removed."""
    from .model import model as body, from_mh
    b = body(); H = gnm.head()
    base = b.M.shape(mh.macro(male)) * 0.1
    alt = b.M.shape(mh.macro(male, **({'child': 1.0} if kind == 'child' else {'age': 1.0}))) * 0.1
    A, B = from_mh(base)[b.hm], from_mh(alt)[b.hm]
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.2)
    ca, cb = A[k].mean(0), B[k].mean(0)
    s = np.sqrt(((A[k] - ca) ** 2).sum() / ((B[k] - cb) ** 2).sum())
    D = (B - cb) * s - (A - ca)
    D = D * ss(0.14, 0.22, H.V[:, 1])[:, None]
    D[~H.g('skin_exterior')] = 0
    return smooth(D, faces.head_adj(), 25)


def spread(D):
    """Carry a skin displacement field to the teeth, tongue, inner mouth and eyes."""
    from scipy.spatial import cKDTree
    H = gnm.head(); ext = np.where(H.g('skin_exterior'))[0]
    tree = cKDTree(H.V[ext]); out = D.copy()
    other = np.where(~H.g('skin_exterior'))[0]
    d, i = tree.query(H.V[other], k=24); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    out[other] = (D[ext[i]] * w[..., None]).sum(1)
    return out


def warp(D, V, J):
    """Apply a displacement field defined on the template skin."""
    from scipy.spatial import cKDTree
    H = gnm.head(); D = spread(D); ext = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(H.V[ext])
    J = J.copy()
    for j, side_ in ((2, 'left_eye'), (3, 'right_eye')):
        d, i = tree.query(H.J[j], k=60); m = D[ext[i]].mean(0)
        D[H.g(side_)] = m; J[j] += m
    return V + D, J


def aged(k=1.0, male=1.0):
    """Sagging lower face and hollow temples of an older person."""
    def f(V, J):
        H = gnm.head(); T = H.V; D = _mh_head_delta('old', male) * 0.8
        for sg in (1, -1):
            D = D + shape.gauss(T, [sg * 0.045, 0.215, 0.09], [0.02, 0.02, 0.03])[:, None] * [sg * 0.002, -0.003, 0.001]
            D = D + shape.gauss(T, [sg * 0.07, 0.325, 0.06], [0.015, 0.02, 0.02])[:, None] * [-sg * 0.002, 0, 0]
            D = D + shape.gauss(T, [sg * 0.032, 0.285, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0008, 0.0018]
            D = D + shape.gauss(T, [sg * 0.04, 0.31, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0015, 0.001]
        D = D + shape.gauss(T, [0, 0.265, 0.145], [0.012, 0.012, 0.02])[:, None] * [0, -0.002, 0.001]
        return warp(D * k, V, J)
    return f


def young(k=1.0):
    """Child proportions: short lower face, small nose and chin, full cheeks, rounder cranium."""
    def f(V, J):
        H = gnm.head(); T = H.V; x, y, z = T.T; G = shape.gauss
        D = _mh_head_delta('child', 0.5) * 0.7
        # the face below the eyes shortens evenly, most of all at the chin
        front = ss(-0.02, 0.06, z)
        below = np.maximum(0.292 - y, 0)
        lift = (0.12 * np.minimum(below, 0.045) + 0.04 * np.clip(below - 0.045, 0, 0.03) + 0.16 * np.maximum(below - 0.075, 0)) * ss(0.13, 0.185, y) * front
        low = ss(0.29, 0.20, y) * ss(0.13, 0.19, y) * front
        D = D + np.stack([-x * 0.05 * low, lift, -(z - 0.03) * 0.07 * low], 1)
        # a smaller nose, scaled about its root so that it keeps its form
        root = np.array([0, 0.262, 0.118]); w = np.clip(1.5 * G(T, [0, 0.272, 0.135], [0.022, 0.024, 0.03]), 0, 1)
        D = D - (T - root) * [0.16, 0.10, 0.22] * w[:, None]
        D = D + G(T, [0, 0.266, 0.145], [0.01, 0.01, 0.02])[:, None] * [0, 0.0015, 0]
        D = D + G(T, [0, 0.302, 0.125], [0.012, 0.012, 0.02])[:, None] * [0, 0, -0.002]
        # narrower mouth
        D = D - (T - [0, 0.231, 0.118]) * [0.04, 0.0, 0.10] * np.clip(1.4 * G(T, [0, 0.231, 0.125], [0.035, 0.016, 0.03]), 0, 1)[:, None]
        # rounder forehead and cranium
        D = D + G(T, [0, 0.365, 0.11], [0.05, 0.03, 0.04])[:, None] * [0, 0.001, 0.004]
        D = D + np.stack([-x * 0.03, (y - 0.3) * 0.04, -(z - 0.02) * 0.03], 1) * ss(0.31, 0.37, y)[:, None]
        for sg in (1, -1):
            D = D + G(T, [sg * 0.040, 0.258, 0.100], [0.024, 0.022, 0.035])[:, None] * [sg * 0.002, 0, 0.0035]
            D = D + G(T, [sg * 0.035, 0.322, 0.115], [0.025, 0.012, 0.03])[:, None] * [0, 0.001, -0.002]
        D = D * H.g('skin_exterior')[:, None]
        return warp(D * k, V, J)
    return f


def sculpt(*bumps):
    """Direct soft edits: (centre on the left side, radius, displacement), mirrored."""
    def f(V, J):
        T = gnm.head().V; D = np.zeros_like(T)
        for c, r, d in bumps:
            for sg in ((1, -1) if c[0] else (1,)):
                m = np.array([sg, 1, 1.0]); D += shape.gauss(T, np.array(c) * m, r)[:, None] * np.array(d) * m
        return warp(D, V, J)
    return f


def chainf(*fs):
    def f(V, J):
        for g in fs: V, J = g(V, J)
        return V, J
    return f


def open_eyes(V, J, k=1.0):
    """The statistical mean has narrow eyes; widen the opening a little."""
    H = gnm.head(); T = H.V; D = np.zeros_like(T)
    for sg, j in ((1, 2), (-1, 3)):
        c = H.J[j] + [0.001 * sg, -0.001, 0.012]; r = T - c
        w = np.exp(-((r / [0.02, 0.014, 0.03]) ** 2).sum(1)) * (sg * T[:, 0] > 0) * H.g('skin')
        d = r * [0.16 * k, 0.04 * k, 0] * w[:, None]
        # keep the lids on the eyeball
        P = V + d - J[j]; r0 = np.linalg.norm(V - J[j], axis=1); r1 = np.linalg.norm(P, axis=1)
        near = ss(0.022, 0.016, r0)
        d -= norm(P) * ((r1 - r0) * near)[:, None]
        D += d
    return V + D


@functools.lru_cache(None)
def calm_mask():
    """Under the eyes and down the sides of the nose, clear of the lids and the nostrils."""
    H = gnm.head(); T = H.V.copy(); T[:, 0] = np.abs(T[:, 0])
    m = np.maximum(shape.gauss(T, [0.032, 0.286, 0.112], [0.018, 0.010, 0.03]), shape.gauss(T, [0.016, 0.284, 0.12], [0.009, 0.018, 0.03]))
    m = m * ss(0.004, 0.010, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.262, 0.272, T[:, 1]) * H.g('skin_exterior')
    return np.clip(smooth(m, faces.head_adj(), 3) * 1.3, 0, 1)


def calm(V, k):
    """Ease the bags and creases some statistical faces carry around the eyes."""
    A = faces.head_adj(); m = calm_mask()
    S = smooth(V, A, 30, 0.6, mask=m)
    return V + (S - V) * k


def tuck(V, k):
    """Lay the ears a little closer to the head."""
    H = gnm.head(); A = faces.head_adj(); D = np.zeros_like(V)
    for sg in (1, -1):
        e = H.g('ears') & (H.V[:, 0] * sg > 0)
        root = np.array([sg * 0.070, 0.272, 0.030])
        w = smooth(e.astype(float), A, 4)
        r = V - root; out = np.maximum(r[:, 0] * sg, 0)
        D[:, 0] -= sg * out * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


@functools.lru_cache(None)
def even_mask():
    """Broad skin of forehead, cheeks and skull, clear of lids, lips, nostrils and ears."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    T = V.copy(); T[:, 0] = np.abs(T[:, 0])
    nose = np.clip(1.6 * shape.gauss(T, [0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), A, 6)) * ext
    return smooth(m, A, 4) * ext


def shading_normals(V, k=0.6):
    """Normals of the full head with the small lumps of the statistical shape evened out, which would break up highlights."""
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


# recipe slider -> internal measurement
SLIDERS = {'width': 'width', 'length': 'length', 'jaw': 'jaw', 'chin': 'chin', 'chinWidth': 'chinw', 'chinOut': 'chinout',
           'cheekbones': 'cheekb', 'cheeks': 'cheek', 'jowls': 'jowl', 'doubleChin': 'dblchin', 'noseLength': 'nosel', 'noseWidth': 'nosew',
           'noseOut': 'noseout', 'noseBridge': 'bridge', 'noseHump': 'hump', 'noseTip': 'tipup', 'mouthWidth': 'mouthw', 'lips': 'lips',
           'lipOut': 'lipout', 'philtrum': 'philtrum', 'mouthCorner': 'corner', 'eyeSize': 'eyew', 'eyeSpacing': 'eyegap', 'eyeTilt': 'tilt',
           'browHeight': 'browh', 'browRidge': 'browout', 'forehead': 'forehead', 'skull': 'skullh', 'skullWidth': 'skullw', 'ears': 'ears',
           'neckWidth': 'neckw', 'depth': 'depth'}

# ancestry -> GNM classes and slider offsets
ANCESTRY = {
    'african': ({'bl': 1}, {}), 'european': ({'wh': 1}, {}), 'east_asian': ({'as': 1}, {}), 'mena': ({'me': 1}, {}),
    'south_asian': ({'me': 0.55, 'as': 0.15, 'bl': 0.15, 'wh': 0.15}, {'eyeSize': 0.2, 'lips': 0.2}),
    'latino': ({'wh': 0.45, 'me': 0.3, 'as': 0.15, 'bl': 0.1}, {'cheekbones': 0.3}),
    'indigenous': ({'as': 0.5, 'me': 0.3, 'wh': 0.2}, {'cheekbones': 0.5, 'noseHump': 0.3, 'width': 0.2}),
    'pacific': ({'as': 0.45, 'bl': 0.35, 'me': 0.2}, {'width': 0.4, 'jaw': 0.3, 'noseWidth': 0.3}),
    'arctic': ({'as': 0.75, 'wh': 0.15, 'me': 0.1}, {'width': 0.5, 'cheekbones': 0.6, 'cheeks': 0.3, 'noseBridge': -0.3}),
    'southeast_asian': ({'as': 0.8, 'me': 0.1, 'bl': 0.1}, {'noseWidth': 0.3, 'lips': 0.2, 'width': 0.1}),
}


def ancestry(mix):
    eth, adj = {}, {}
    tot = sum(mix.values()) or 1
    for k, w in mix.items():
        e, a = ANCESTRY[k]
        for c, v in e.items(): eth[c] = eth.get(c, 0) + v * w / tot
        for c, v in a.items(): adj[c] = adj.get(c, 0) + v * w / tot
    return eth, adj


def asym(seed, k):
    """Small one-sided differences: brow height, mouth corner, nose lean, cheek fullness."""
    r = np.random.default_rng(seed + 991)
    g = r.normal(0, 1, 8) * k
    def f(V, J):
        T = gnm.head().V; D = np.zeros_like(T); G = shape.gauss
        D += G(T, [0.035, 0.325, 0.115], [0.02, 0.012, 0.03])[:, None] * [0, 0.0012 * g[0], 0]
        D += G(T, [-0.035, 0.325, 0.115], [0.02, 0.012, 0.03])[:, None] * [0, -0.0008 * g[0], 0]
        D += G(T, [0.025, 0.231, 0.12], [0.012, 0.01, 0.02])[:, None] * [0, 0.0009 * g[1], 0]
        D += G(T, [-0.025, 0.231, 0.12], [0.012, 0.01, 0.02])[:, None] * [0, -0.0009 * g[1], 0]
        D += G(T, [0, 0.268, 0.14], [0.014, 0.016, 0.02])[:, None] * [0.0011 * g[2], 0, 0]
        D += G(T, [0.045, 0.255, 0.1], [0.02, 0.02, 0.03])[:, None] * [0.0012 * g[3], 0, 0.0008 * g[3]]
        D += G(T, [0, 0.2, 0.12], [0.025, 0.02, 0.03])[:, None] * [0.0012 * g[4], 0, 0]
        D += G(T, [-0.055, 0.215, 0.06], [0.02, 0.02, 0.03])[:, None] * [-0.0012 * g[5], 0, 0]
        return warp(D, V, J)
    return f


def age_k(age):
    """(child, old) weights for an age in years."""
    # full child form up to about 8, easing through the teens; a trace remains until 18
    return float(np.interp(age, [4, 5, 8, 11, 14, 16, 18, 20], [1.2, 1.15, 1.0, 0.8, 0.5, 0.3, 0.12, 0.0])), float(np.clip((age - 38) / 38, 0, 1.25))


def make_head(male=1.0, anc=None, seed=0, age=30, face=None, coef=None, post=(), rest=None, fat=0.0):
    H = gnm.head(); face = dict(face or {})
    eth, adj = ancestry(anc or {'european': 1})
    for k, v in face.items():
        if k in SLIDERS: adj[k] = adj.get(k, 0) + v
    kid, old = age_k(age)
    for k, v in (('cheeks', 0.8), ('jowls', 0.7), ('doubleChin', 0.8), ('neckWidth', 0.8), ('jaw', 0.3)):
        if fat: adj[k] = adj.get(k, 0) + v * fat
    if old:
        for k, v in (('jowls', 0.5), ('ears', 0.5), ('noseOut', 0.3), ('lips', -0.6), ('cheeks', -0.3)): adj[k] = adj.get(k, 0) + v * old
    if kid:
        for k, v in (('browRidge', -0.5), ('noseTip', 0.2), ('jowls', -0.3), ('doubleChin', -0.4), ('lipOut', -0.2), ('mouthCorner', 0.3), ('eyeTilt', 0.3)): adj[k] = adj.get(k, 0) + v * kid
    var = face.get('variation', 1.0) * (1 - 0.5 * kid)
    c = shape.face_coef(lerp(male, 0.35, 0.7 * min(kid, 1)), eth, seed, 0.85 * var, 1.25 - 0.25 * min(kid, 1), **{SLIDERS[k]: v for k, v in adj.items() if abs(v) > 1e-3}) if coef is None else np.asarray(coef)
    V = H.shape(c); J = H.joints(c)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if kid > 0.01: V, J = young(kid)(V, J); V = calm(V, 0.8 * min(kid, 1))
    if old > 0.01: V, J = aged(old, 1.0 if male > 0.5 else 0.0)(V, J)
    a = face.get('asymmetry', 0.5)
    if a: V, J = asym(seed, a * 1.6)(V, J)
    for p in post: V, J = p(V, J)
    fem = 1 - male
    V = tuck(V, 0.5 * (1 - max(face.get('ears', 0), 0)))
    V = open_eyes(V, J, lerp(0.6, 0.8, fem))
    V = lids.socket(V, J, lerp(0.5, 0.4, fem) * (1 - 0.6 * min(kid, 1)))
    if rest: V = V + gnm.xr().xr(rest)
    V, J = settle_eyes(V, J, fem, old, min(kid, 1), face.get('eyeOpen', 0), 0.6 + 0.3 * min(kid, 1))
    return dict(V=V, J=J, coef=c, N=shading_normals(V, 0.35 + 0.4 * min(kid, 1)), eye=EYE_GROW + 0.12 * kid)


def fitted_head(name, male=1.0, seed=0, age=30, face=None, fat=0.0):
    """Head of a portrait identity. Sliders, extra years and weight still apply on top."""
    from . import portrait
    H = gnm.head(); face = dict(face or {}); I = portrait.info(name)
    c, e = portrait.coefs(name)
    adj = {k: v for k, v in face.items() if k in SLIDERS}
    for k, v in (('cheeks', 0.8), ('jowls', 0.7), ('doubleChin', 0.8), ('neckWidth', 0.8), ('jaw', 0.3)):
        if fat: adj[k] = adj.get(k, 0) + v * fat * 0.7
    more = max(age_k(age)[1] - age_k(I['age'])[1], 0)
    if more:
        for k, v in (('jowls', 0.5), ('ears', 0.5), ('noseOut', 0.3), ('lips', -0.6), ('cheeks', -0.3)): adj[k] = adj.get(k, 0) + v * more
    adj = {SLIDERS[k]: v for k, v in adj.items() if abs(v) > 1e-3}
    if adj:
        names, Jm, sd = shape.face_jac(); rows = [names.index(k) for k in adj]
        A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float) * shape.ADJ
        c[:shape.NF] += np.linalg.solve(A.T @ A + 0.15 * np.eye(shape.NF), A.T @ y)
    V, J = portrait.neutral(c, e)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if more > 0.01: V, J = aged(more, 1.0 if male > 0.5 else 0.0)(V, J)
    a = face.get('asymmetry', 0.3)
    if a: V, J = asym(seed, a * 1.6)(V, J)
    fem = 1 - male; old = age_k(age)[1]
    V = tuck(V, 0.6)
    V = lids.socket(V, J, 0.35)
    V, J = settle_eyes(V, J, fem, old, 0.0, face.get('eyeOpen', 0), 0.55)
    return dict(V=V, J=J, coef=c, N=shading_normals(V, 0.35), identity=name, eye=EYE_GROW)


EYE_GROW = 1.05   # the model's fissures are short for the face


def settle_eyes(V, J, fem, old, kid, more, k):
    """Give the eyes a natural resting shape: a fissure wide enough for its caruncle, the iris centred in it,
    a relaxed upper lid over the top of the iris and the lower lid at its bottom edge."""
    V = lids.shelf(lids.widen(V, J, 0.0020, 0.0012))
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    # centre the globe so that the iris sits where photographs show it
    dy = np.clip(((own[2] + own[3]) / 2 + 0.06) * lids.EYE_R, -0.0015, 0.0005)
    V, J = lids.seat(V, J, [0.0006, dy, 0])
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    want = np.array([lerp(0.22, 0.25, fem) + 0.05 * kid - 0.02 * old, -0.355 - 0.03 * kid])
    top, bot = lerp(own[2:], want, k); top = float(np.clip(top, 0.19, 0.27 + 0.05 * kid)) + 0.08 * more; bot = float(np.clip(bot, -0.38 - 0.03 * kid, -0.32))
    V = lids.fit_opening(V, J, top, bot, 0.003 + 0.002 * kid, 1.0 - 0.4 * kid)
    tp, bt = lids.profile(top, bot)
    for _ in range(2): V = lids.shape(V, J, tp, bt, 0.5)
    return V, J


def enlarge_eyes(P, J, k):
    """Magnify each eye, lids included, about its centre. Applied last, so lids and lashes stay fitted to the eyeball."""
    if abs(k - 1) < 1e-3: return P
    out = P.copy()
    for j in (2, 3):
        r = P - J[j]; d = np.linalg.norm(r * [0.85, 1.0, 1.0], axis=1)
        out += r * ((k - 1) * ss(0.034, 0.017, d))[:, None]
    return out
