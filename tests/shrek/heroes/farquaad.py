"""Lord Farquaad: royal, groom, crowned and nightshirt."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from hero import *
from tailor import *
from groom import *
from scipy import ndimage
from scipy.spatial import cKDTree

SKIN, HAIR, RED, GOLD = '#c69072', '#161418', '#8a1216', '#c4a04a'
EYE = dict(iris='#56707e', iris2='#8a9aa0', pupil=0.4, white='#e2d8c8')
BROW = '#1e1816'

SHAPE = '''
head/head-rectangular 0.8, head/head-square 0.6, head/head-scale-vert 0.2, head/head-age 0.2,
chin/chin-width 1.0, chin/chin-height 0.5, chin/chin-prominent 0.9, chin/chin-prognathism 0.4, chin/chin-bones 0.4, chin/chin-cleft 0.3,
cheek/*-cheek-bones 0.6, cheek/*-cheek-volume -0.1,
nose/nose-scale-vert 0.6, nose/nose-scale-depth 0.35, nose/nose-scale-horiz 0.2, nose/nose-hump 0.2, nose/nose-greek 0.7, nose/nose-width1 0.4, nose/nose-volume 0.2, nose/nose-point-down 0.3,
mouth/mouth-scale-horiz 0.5, mouth/mouth-upperlip-volume -0.5, mouth/mouth-lowerlip-volume -0.1, mouth/mouth-laugh-lines-in 1.0, mouth/mouth-angles-up 0.4,
eyes/*-eye-scale 1.0, eyes/*-eye-height2 0.3, eyes/*-eye-bag 0.5, eyes/*-eye-eyefold-down 0.3,
eyebrows/eyebrows-trans-forward 0.6, eyebrows/eyebrows-trans-down 0.2, eyebrows/eyebrows-angle-down 0.3,
neck/measure-neck-circ 0.8
'''


def layout():
    return Body(h=1.12, k=1.0, hip=0.40, knee=0.22, ankle=0.06, shoulder=0.71, neck=0.755, headj=0.83, sw=0.15, hw=0.07, ua=0.185, fa=0.165, hand=0.75,
                pelvis=(0.12, 0.085, 0.085), belly=(0.115, 0.09, 0.08), waist=(0.11, 0.085, 0.078), chest=(0.138, 0.10, 0.09), top=(0.138, 0.072, 0.078),
                neckr=0.058, neckz=-0.01, delt=0.05, uar=(0.042, 0.034), far=(0.035, 0.027), thr=(0.06, 0.042), shr=(0.041, 0.029), calf=0.008,
                foot=(0.19, 0.075), pec=0.01, trap=0.025, blend=0.8)


def person(*a):
    B = layout()
    P = Person({**mh.macro(1, muscle=0.4, ideal=0.5), **mh.spec(SHAPE)}, h=1.75)
    tidy_ears(P)
    retarget(P, B, eye=A([0, 0.95, 0.11]), head=1.3, hand=0.78, foot=(0.72, 0.78, 0.7))
    conform_body(P, B.sculpt(feet=False), amt=0.6, neck=0.0, far=0.1)
    k = P.hk; L = lambda n: (P.lm(n) - P.o) / k
    b0 = P.v.copy(); W = P.head_warp()
    shape_profile(W, [(0.13, 1.0, 1, 1, -0.006, 0), (0.05, 1.02), (0.0, 1.03), (-0.04, 1.05, 1, 1, -0.001, 0), (-0.08, 1.1, 1.03, 1, -0.003, 0.002),
                      (-0.11, 1.12, 1.06, 1, -0.004, 0.003), (-0.14, 1.10, 1.06, 1, -0.004, 0.003), (-0.2, 1.05)], below=(-0.15, -0.24))
    head_only(P, W); rigid_eyes(P, b0)
    W = P.head_warp()
    ch = L('chin')
    W.scale(ch + [0, -0.004, -0.015], (0.06, 0.04, 0.06), (1.15, 1.12, 1.08))
    W.move(ch + [0, -0.006, -0.01], (0.05, 0.035, 0.06), (0, -0.004, 0.006))
    W.move(L('jawang'), (0.05, 0.05, 0.06), (0.007, -0.006, 0.0))
    W.move(L('nose'), (0.025, 0.03, 0.035), (0, -0.002, 0.002))
    W.move(L('browmid'), (0.035, 0.018, 0.03), (0, -0.001, 0.003))
    W.move(L('cheekbone'), (0.03, 0.025, 0.035), (0.003, 0.002, 0.002))
    b1 = P.v.copy(); head_only(P, W); rigid_eyes(P, b1, 1.2, 2.0)
    soften_face(P, 0.8, 10)
    settle_rig(P, B)
    soft_frames(P)
    set_rest(P, {'mouthSmile%': 0.1, 'browDown%': 0.12, 'eyeBlink%': 0.12})
    P.hinge = P.o + A([0, -0.035, -0.075]) * P.hk
    express(P, extra=lambda n, D, P: jaw_open(P, P.hinge, 0.24, (0, -0.002, 0.004)) if n == 'jawOpen' else D,
            gain=dict(smile=1.1, browUp=1.3, browDown=1.3, browIn=1.2, wide=1.0, sneer=1.0))
    return P, B


def lines(T, q, g, L):
    """Cleft chin, smile folds and a furrowed brow."""
    head = T['head']; qs = q.copy(); qs[:, 0] = np.abs(qs[:, 0]); k = 1.3
    ch = L('chin'); cl = np.exp(-((q[:, 0] / 0.004) ** 2 + ((q[:, 1] - ch[1] + 0.004) / 0.014) ** 2)) * (q[:, 2] > ch[2] - 0.03)
    T.h -= cl * 0.0015 * head; T.shade(1 - 0.12 * cl * head)
    su = L('sulcus'); cr = np.exp(-((q[:, 0] / 0.016) ** 2 + ((q[:, 1] - su[1] + 0.004 + 8 * q[:, 0] ** 2) / 0.004) ** 2)) * (q[:, 2] > su[2] - 0.03) * head
    T.h -= cr * 0.0015; T.shade(1 - 0.15 * cr)
    a, b = L('ala') + [0.006, 0.004, -0.004], L('corner') + [0.012, -0.012, -0.006]
    d, s = line_dist(qs[:, :2], spline(np.array([a[:2], mix(a, b, 0.5)[:2] + [0.006, 0], b[:2]]), n=10))
    f = np.exp(-(d / 0.003) ** 2) * np.sin(np.pi * np.clip(s, 0.02, 0.98)) * (q[:, 2] > -0.02) * head
    T.h -= f * 0.002; T.shade(1 - 0.18 * f)
    # forehead lines
    fy = L('browmid')[1] + 0.016
    for i in range(2):
        w = np.exp(-((q[:, 1] - fy - i * 0.011 - 0.004 * np.cos(q[:, 0] * 60)) / 0.0018) ** 2) * sstep(0.045, 0.02, np.abs(q[:, 0])) * (q[:, 2] > 0) * head
        T.h -= w * 0.0005; T.shade(1 - 0.05 * w)


def skin(P, scalp=None):
    return Skin(P, SKIN, tex='middleage_caucasian_male', detail=0.55, chroma=0.4, warm=0.4, lip='#a8685a', lipw=0.5, blush='#c8705a', blushw=0.25,
                lid='#a07868', lidw=0.3, liner='#2a1a14', linerw=0.5, lowliner=0.2, socket=0.15, stubble=0.12, stubc='#6a5a58', browc=BROW, broww=0.95, extra=lines, scalp=scalp)


FACE = dict(eye=EYE, iris=0.5, look=dict(scatter=[1.0, 0.45, 0.32], accent=GOLD),
            teeth=dict(n=7, col='#ece4d0', size=1.05, square=0.5, width=1.08),
            lash=dict(length=0.3, col='#1a1210', lower=0.0, liner=0.6, curl=0.3),
            brow=dict(pts=[(-0.023, 0.015), (-0.008, 0.021), (0.01, 0.024), (0.025, 0.019)], w=0.003, col=BROW, taper=(1.0, 0.9, 0.35), count=0, bushy=0.1, length=2.0, wild=0.1, cw=0.3, hairs=600, angle=0.25))

CLASSES = {'satin': {'scale': 8, 'rough': 0.46, 'bump': 0.3, 'alb': 0.2}, 'hair': {'rough': 0.5}, 'gold': {'rough': 0.38, 'metal': 0.85}}


# ------------------------------------------------------------------ hair and headwear
def hair(P, hat=False):
    """A glossy bob parted in the middle: strands leave the parting sideways, fall in a bell and turn under at the jaw."""
    S = HeadSpace(P)
    g = Groom(S, HAIR, '#2a262c', '#0a090b', seed=5, c=(0, 0.01, 0.0), mat='satin')
    sc = g.scalp; c = g.c
    seam = g.L('seam')[1]
    th0 = 0.009 if hat else 0.014
    # envelope: radius about a vertical spine capped by a dome. v = 0 at the top, 1 at the equator, >1 hanging (in units of R)
    R = 0.1; na, nv = 96, 80
    AZ = np.arange(na) / na * TAU; VV = np.linspace(0, 1 + 0.2 / R, nv)
    def frame_(az, v):
        az, v = np.broadcast_arrays(az, v); el = np.maximum(1 - v, 0) * math.pi / 2
        D = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)
        O = np.stack([0 * az + c[0], c[1] - np.maximum(v - 1, 0) * R, 0 * az + c[2]], -1); return O, D
    A2, V2 = np.meshgrid(AZ, VV); O, D = frame_(A2, V2)
    r = sc.sc.ray(O + D * 0.3, -D, 0.3); r = np.where(r < 0, 0.04, 0.3 - r)
    md = ('nearest', 'wrap')
    # keep the nose and chin from pushing the bell out
    a2 = np.minimum(A2, TAU - A2)
    r = np.where(a2 < 0.7, np.minimum(r, 0.105), r)
    rs = ndimage.gaussian_filter(ndimage.maximum_filter(r, (3, 7), mode=md), (2, 3), mode=md)
    hang = np.maximum.accumulate(rs, axis=0)
    hang = mix(rs, hang, sstep(0.7, 1.0, V2))
    hang = ndimage.gaussian_filter(hang, (2, 4), mode=md)
    fall = np.maximum(V2 - 1, 0)
    side = 0.75 + 0.25 * np.sin(A2) ** 2
    env = hang + th0 * (0.8 + 0.5 * sstep(0.2, 1.0, V2)) + 0.036 * side * sstep(0.0, 1.1, fall) ** 1.2
    def look_(tab, az, v):
        fa = (np.asarray(az) % TAU) / TAU * na; fv = np.clip(np.asarray(v) / VV[-1] * (nv - 1), 0, nv - 1)
        return ndimage.map_coordinates(tab, [fv, fa], order=1, mode='grid-wrap')
    def at(az, v, off=0.0, tab=env):
        O, D = frame_(az, v); return O + D * (look_(tab, az, v) + off)[..., None]
    # strands for the left half; s 0 at the face edge, 1 at the back
    half, rows = 36, 28
    s = np.linspace(0, 1, half + 1)
    v_front = 1 - 0.42 / (math.pi / 2)          # hairline at the centre
    v_end = lambda a: 1 + (c[1] - (seam - 0.024 - 0.012 * sstep(1.2, 3.0, a) + 0.012 * sstep(1.2, 0.95, a))) / R
    # guide curves in a space where the dome is a unit sphere and the hanging part a cylinder
    def G3(az, v):
        el = np.maximum(1 - v, 0) * math.pi / 2
        return np.stack([np.sin(az) * np.cos(el), np.sin(el) - np.maximum(v - 1, 0), np.cos(az) * np.cos(el)], -1)
    def unG3(Q):
        az = np.arctan2(Q[..., 0], Q[..., 2]); rr = np.hypot(Q[..., 0], Q[..., 2])
        v = np.where(Q[..., 1] >= 0, 1 - np.arctan2(Q[..., 1], rr) / (math.pi / 2), 1 - Q[..., 1]); return az, v
    a0 = 0.98
    ahem = a0 + (math.pi - a0) * s ** 0.95
    # roots run back along the parting to the crown
    pr = np.clip(s / 0.55, 0, 1)
    ang = (v_front + 0.0) * math.pi / 2 * (1 - pr) - 0.25 * pr       # angle from vertical toward the front
    root = np.stack([0.0 * s, np.cos(ang), np.sin(ang)], 1)
    # the edge framing the face
    edge = A([(0.0, v_front), (0.3, v_front + 0.005), (0.55, v_front + 0.05), (0.72, 0.92), (0.82, 1.2), (0.9, 1.65), (a0, v_end(a0))])
    E = spline(G3(edge[:, 0], edge[:, 1]), n=60)
    Q = np.zeros((60, half + 1, 3))
    for j in range(half + 1):
        a = ahem[j]; ve = v_end(a)
        mid = G3(a - 0.12 * (1 - s[j]), 1.0)
        # leave the parting sideways
        out = unit(root[j] + A([0.45, -0.05, -0.1]) * (1 - sstep(0.3, 0.7, s[j])) + (unit(mid) - root[j]) * 0.5)
        C = np.array([root[j], out, mid, G3(a, 1.5), G3(a, ve)])
        C = spline(C, n=60)
        up = C[:, 1] > 0; C[up] = unit(C[up])
        C = resample(C, 60); Ee = resample(E, 60)
        Q[:, j] = mix(Ee, C, np.maximum(sstep(0.0, 0.3, s[j]), 1 - sstep(0.0, 0.25, np.linspace(0, 1, 60)))[:, None])
    # resample evenly
    for j in range(half + 1): Q[:, j] = resample(Q[:, j], 60)
    Q = ndimage.gaussian_filter(Q, (1.5, 1.2, 0), mode='nearest')
    Q[:, -1, 0] = 0; Q[0, :, 0] = 0
    az, v = unG3(Q)
    az = np.where(az < 0, 0, az)
    t = np.linspace(0, 1, 60)[:, None] * np.ones(half + 1); SS = s[None] * np.ones((60, 1))
    # thickness grows from the parting and from the face edge
    grow = sstep(0.0, 0.16, t) * 0.5 + 0.5
    grow = mix(grow, 1.0, sstep(0.45, 0.7, SS))
    lip = sstep(0.0, 0.10, SS)
    base = look_(rs, az, v); full = look_(env, az, v)
    # near the forehead the edge lies on the skin
    near = (1 - sstep(1.0, 1.4, v)) * (1 - lip)
    raw = look_(r, az, v)
    rr = base + (full - base) * grow * (0.3 + 0.7 * lip)
    rr = np.maximum(rr, raw + 0.004)
    rr = mix(rr, raw + 0.0015, near * (1 - lip) ** 2)
    # turn under
    rr = rr - 0.026 * sstep(0.8, 1.0, t) ** 2
    O, D = frame_(az, v); H = O + D * rr[..., None]
    H = np.stack([resample(H[:, j], rows) for j in range(half + 1)], 1)
    H[0, :, 0] = 0; H[:, -1, 0] = 0
    H = ndimage.gaussian_filter(H, (0.8, 0.8, 0), mode='nearest'); H[0, :, 0] = 0; H[:, -1, 0] = 0
    G = np.concatenate([H, H[:, -2::-1] * [-1, 1, 1]], 1)
    n = G.shape[1]; t = np.linspace(0, 1, rows); T = t[:, None] * np.ones(n)
    S2 = np.concatenate([s, s[-2::-1]])[None] * np.ones((rows, 1))
    N = grid_normals(G, False, c)
    col = np.arange(n)[None] * np.ones((rows, 1))
    w = np.sin(col * 0.9 + 1.2 * np.sin(col * 0.23)) * 0.6 + 0.4 * np.sin(col * 0.41 + 1)
    G = G + N * (0.0007 * w * sstep(0.15, 0.5, T))[..., None]
    ao = 1 - 0.06 * np.clip(-w, 0, 1) - 0.35 * (1 - sstep(0, 0.08, T)) * (1 - sstep(0.4, 0.6, S2)) - 0.12 * sstep(0.9, 1, T)
    g.mass(G, closed=False, var=0.22, f=700, root=0.2, sheen=0.0, clump=16, ao=ao, depth=0.35)
    # inner wall and rolled edges, so the mass reads as solid
    N = grid_normals(G, False, c)
    thick = (0.008 + 0.014 * sstep(0.3, 0.8, T)) * (0.7 + 0.3 * sstep(0, 0.08, S2))
    I = G - N * thick[..., None]
    idx = list(range(6, rows, 3)); idx = idx if idx[-1] == rows - 1 else idx + [rows - 1]
    down = unit(G[-1] - G[-2])
    E2 = np.concatenate([G[-1:], (G[-1:] + I[-1:]) / 2 + down[None] * 0.004, I[idx[::-1]]])
    im = grid(E2[:, ::2])
    if (im.fnormals()[-40:] * ((im.centers()[-40:] - c) * [1, 0, 1])).sum() > 0: im.flip()
    parts = [im]
    for j, k in ((0, 1), (n - 1, n - 2)):
        o = unit(G[:, j] - G[:, k])
        W_ = np.stack([G[:, j], (G[:, j] + I[:, j]) / 2 + o * 0.003, I[:, j]], 1)
        wm = grid(W_)
        cen = wm.centers(); fn = wm.fnormals(); _, ii = cKDTree(G[:, j]).query(cen)
        if (fn * o[ii]).sum() < 0: wm.flip()
        parts.append(wm)
    im = join(parts); im.paint('#0e0d10', 'satin'); im.a['ao'] = np.full(len(im), 0.55)
    g.solid.append(im)
    g.layer(24, w=0.008, span=(0.6, 1.0), jitter=(0.1, 0.0), lift=0.0012, over=0.025, tile='wisp', rows=8, cols=(1, n - 2), tone=1.1, ao=(0.9, 1), soft=True)
    g.top = G[..., 1].max()
    # the hairline, for hiding and shading the scalp
    g.edge = resample(np.concatenate([G[::-1, 0], G[1:, -1]]), 400)
    return g


def under_hair(g):
    """Signed distance in head space behind the hairline (positive under the hair)."""
    E = g.edge[g.edge[:, 0] >= 0]; E = E[np.argsort(E[:, 1])]
    def f(Q):
        q = np.abs(Q[:, 0]); ex = np.interp(Q[:, 1], E[:, 1], E[:, 0]); ez = np.interp(Q[:, 1], E[:, 1], E[:, 2])
        return np.maximum.reduce([ez - Q[:, 2], q - ex, Q[:, 1] - E[-1, 1]])
    return f


def scalp(g):
    f = under_hair(g); S = g.S
    def paint(T):
        i = np.where(T['head'] > 0.3)[0]
        if not len(i): return
        d = f(S.L(T.P[i])); w = sstep(-0.006, 0.004, d + 0.002 * noise(T.P[i] * 500, 1)) * 0.9
        T.col[i] = mix(T.col[i], hexc(HAIR), w[:, None])
    return paint


def seat(g, h):
    """Where a hat sits on the hair: centre, half width and depth ratio."""
    y = g.c[1] + h; X = g.G.reshape(-1, 3); sel = X[np.abs(X[:, 1] - y) < 0.012]
    z0, z1 = sel[:, 2].min(), sel[:, 2].max(); rx = np.abs(sel[:, 0]).max() + 0.003
    rz = (z1 - z0) / 2 + 0.003; rx = max(rx, rz / 1.15)
    return A([0, y, (z0 + z1) / 2]), rx, rz / rx


def hat(g):
    """A broad, soft velvet cap worn at a tilt. Returns [(mesh, col, mat, paint)]."""
    R = rot(8, 0, -12); at, rx, sz = seat(g, 0.045)
    s = rx / 0.09
    prof = A([(0.07, 0.012), (0.088, 0.0), (0.093, 0.006), (0.094, 0.026), (0.1, 0.038), (0.114, 0.054), (0.124, 0.07), (0.126, 0.084), (0.119, 0.098), (0.1, 0.109), (0.06, 0.116), (0.0, 0.118)]) * s
    def paint(X):
        Cloth(RED, var=0.06, pattern=embroider('#a01c20', 'fleur', 0.07, 0.7, depth=0.0006, rough=-0.1))(X)
        y = X['g'] / s; u = X['duv'][:, 0]
        for y0, w in ((0.005, 0.008), (0.019, 0.005)):
            c, v = band_field(y - y0, w, 0.001); gilt(X, c, GOLD, v, u, w, 'cord')
        c, v = band_field(y - 0.078, 0.012, 0.001); gilt(X, c, GOLD, v, u, 0.012, 'cord')
    out = [(revolve(prof, 48, sz, 3, at=at, R=R, shape=lambda a, t: 1 + 0.01 * np.sin(a * 12) * sstep(0.4, 0.6, t)), RED, 'velvet', paint)]
    th = np.arange(96) / 96 * TAU
    ring = np.stack([np.sin(th) * 0.1265 * s, (0.084 + 0.0008 * np.sin(th * 48)) * s, np.cos(th) * 0.1305 * s * sz], 1)
    out.append((sweep(ring, 0.0042 * s, 5, closed=True).tf(R, at), GOLD, 'gold', None))
    return out


def crown(g):
    """A tall royal crown: ermine band, jewelled circlet, arches over a velvet cap."""
    R = rot(4, 0, -5); at, r, sz = seat(g, 0.055)
    out = []
    def ermine(X):
        Cloth('#e8e2d6', var=0.05)(X)
        u, v = X['duv'][:, 0] / 0.03, X['duv'][:, 1] / 0.02
        row = np.floor(v); fx = ((u + 0.5 * (row % 2)) % 1) - 0.5; fy = (v % 1) - 0.5
        X.tint('#151515', sstep(0.16, 0.1, np.hypot(fx * 1.6, fy * 0.6)))
    out.append((revolve([(r - 0.01, 0.0), (r + 0.004, -0.012), (r + 0.014, -0.004), (r + 0.015, 0.01), (r + 0.006, 0.02), (r - 0.01, 0.016)], 40, sz, 2, at=at, R=R), '#e8e2d6', 'fur', ermine))
    parts, gems = [], []
    parts.append(lathe([(r, 0.016), (r + 0.006, 0.018), (r + 0.006, 0.05), (r + 0.009, 0.053), (r + 0.004, 0.056), (r - 0.004, 0.05)], 40, sz=sz))
    P_ = lambda a, rr, y: A([math.sin(a) * rr, y, math.cos(a) * rr * sz])
    na = 8; hgt = 0.165
    for i in range(na):
        a = i / na * TAU
        C = spline(np.array([P_(a, r + 0.004, 0.05), P_(a, r + 0.022, 0.085), P_(a, r + 0.025, 0.112), P_(a, r * 0.8, hgt - 0.01), P_(a, r * 0.3, hgt - 0.005), P_(a, 0.004, hgt - 0.012)]), per=4)
        N = unit(C - [0, 0.07, 0])
        parts.append(sweep(C, 0.011, 6, up=N, ry=0.004))
        for j in range(3, len(C) - 4, 5): gems.append(ball(C[j] + N[j] * 0.005, 0.0045, 6, 4).paint('#f0ece4' if j % 2 else '#2a8a4a', 'gloss'))
        gems.append(ball(P_(a + TAU / na / 2, r + 0.008, 0.034), (0.009, 0.009, 0.005), 8, 5, R=look(unit(P_(a + TAU / na / 2, 1, 0)))).paint('#2a8a4a' if i % 2 else '#a01828', 'gloss'))
    parts.append(ball((0, hgt, 0), 0.016, 12, 8)); parts.append(rbox((0, hgt + 0.03, 0), (0.004, 0.018, 0.004), 0.002, 1)); parts.append(rbox((0, hgt + 0.034, 0), (0.012, 0.004, 0.004), 0.002, 1))
    out.append((join(parts).tf(R, at), GOLD, 'gold', None)); out.append((join(gems).tf(R, at), None, None, None))
    cap = revolve([(r - 0.004, 0.03), (r + 0.012, 0.085), (r + 0.014, 0.11), (r * 0.75, hgt - 0.02), (r * 0.3, hgt - 0.016), (0, hgt - 0.022)], 48, sz, 3, at=at, R=R,
                  shape=lambda a, t: 1 + 0.06 * (0.5 - 0.5 * np.cos(a * na)) * np.sin(np.pi * t))
    out.append((cap, '#6a1030', 'velvet', Cloth('#6a1030', var=0.08)))
    return out


def make_bust(form='a'):
    P, B = person()
    g = hair(P, form != 'a')
    for m, col, mat, _ in (hat(g) if form == 'h' else crown(g) if form == 'c' else []): g.solid.append(m.paint(col, mat))
    kw = g.place()
    bust(P, 't' + form[0], skin(P, scalp(g)), faceR=0.19 * P.hk, classes=CLASSES, **kw, **FACE)


# ------------------------------------------------------------------ clothes
K = 0.8


def flecks(c2, s=0.03, amt=0.8):
    """Small repeated lozenges woven into the cloth."""
    def p(X):
        u, v = (X['duv'][:, 0], X['duv'][:, 1]) if 'duv' in X.A and np.ptp(X['duv']) > 0 else cyl_uv(X, 0.12, period=s)
        y = v / s; x = u / s + 0.5 * (np.floor(y) % 2); a, b = np.abs(x % 1 - 0.5), np.abs(y % 1 - 0.5)
        d = sstep(0.2, 0.14, a + b) * (1 - 0.6 * sstep(0.07, 0.04, a + b))
        X.tint(c2, d * amt); X.h += d * 0.0005; X.rough -= d * 0.2
    return p


def doublet(H, look):
    T, F, P, M = H.T, H.F, H.P, H.M; y = T.y; wed = look != 'royal'
    col, col2 = ('#ddd5c2', '#b8922e') if wed else (RED, '#a3201f')
    sleeve, glove, hose = ('#d8d0bc', '#e2dccb', '#d0c8b4') if wed else ('#2e2c33', '#9a2c16', '#2c2a30')
    puffc, slash = ('#b8962e', '#e6e0d0') if wed else (RED, '#cfc8bc')
    mat = 'silk' if wed else 'velvet'
    pat = flecks(col2, 0.028, 1.0) if wed else embroider(col2, 'fleur', 0.08, 0.6, depth=0.0006, rough=-0.1, r=0.12)
    ar, el = F.J['arm'], F.J['fore']; zc = F.J['neck'][2]
    # V neckline
    yv = y(0.88); ytop = F.shoulder + 0.04; slope = 1.5
    def neck(V):
        x = np.abs(V[:, 0]); fr = sstep(zc - 0.03, zc + 0.03, V[:, 2])
        lim = mix(ytop, yv + x * slope, fr)
        return np.maximum(lim - V[:, 1], x - 0.064 - np.maximum(0, V[:, 1] - ytop) * 0.5)
    # undershirt, kept only where it shows
    x1 = T.x(1.8); T.hide(lambda V: np.minimum(V[:, 1] - y(0.2), x1 - np.abs(V[:, 0])))
    T.cut(lambda V: np.minimum.reduce([V[:, 1] - y(0.2), x1 - np.abs(V[:, 0]), neck_cut(T, 0.062, y=F.neck + 0.01)(V), np.maximum(np.abs(V[:, 0]) - F.sw * 0.8, 0.03 - neck(V))]), off=0.005, col=sleeve, mat='cloth', th=0.003, fine=False,
          disp=lambda V, N: wrinkles(V, (1, 0.3, 0.2), 26, 0.0025) * np.exp(-((np.abs(V[:, 0]) - el[0]) / 0.06) ** 2),
          paint=Cloth(sleeve, var=0.06, k=K, extra=creases(el, (0.06, 0.08, 0.08), (1, 0.3, 0.3), 140, 0.002)), density=0.6)
    yb = y(0.34); tw = 0.024
    E = {}
    def body_paint(X):
        d, l = E['n'](X.P); c, v = band_field(d + 0.002, tw)
        # in front the braid carries on below the opening as a sharp V
        x = np.abs(X.x); fr = sstep(zc, zc + 0.04, X.z); k_ = math.hypot(1, slope)
        dv = (yv + x * slope - X.y) / k_
        c2, v2 = band_field(dv + 0.01, tw + 0.016); c2 = c2 * fr * sstep(ytop + 0.01, ytop - 0.01, X.y)
        l2 = (x + (X.y - yv) * slope) / k_
        on = c2 > 0.5
        c, v, l = np.maximum(c, c2), np.where(on, v2, v), np.where(on, l2, l)
        gilt(X, c, GOLD, v, l, tw, 'dots')
        if not wed: X.tint('#c8b890', c * sstep(0.6, 0.4, np.abs(v)) * 0.45)
    field = lambda V: np.minimum.reduce([V[:, 1] - (yb - 0.03), F.sw * 1.02 - np.abs(V[:, 0]), neck(V)])
    top = T.cut(field, off=0.012, col=col, mat=mat, th=0.005, lip=0, drape=10, relax=12, paint=Cloth(col, var=0.05, k=K, pattern=pat, extra=body_paint), density=1.4)
    isn = lambda Q: Q[:, 1].mean() > y(0.7) and abs(Q[:, 0].mean()) < 0.04
    E['n'] = edge_curve(T, top, isn)
    T.piping(top, 0.0025, GOLD, 'gold', pick=isn, n=4, step=0.012)
    # skirt of the doublet with a crenellated hem
    y0, y1 = yb + 0.01, F.hip - 0.075
    def hem(X):
        h = X.y - y1; u = X['duv'][:, 0]; per = X.m.meta['period']; nrep = round(per / 0.05); ph = (u / per * nrep) % 1
        cren = np.where(np.abs(ph - 0.5) < 0.25, 0.034, 0.02) if not wed else np.full(X.n, 0.022)
        c = sstep(cren + 0.001, cren - 0.001, h); gilt(X, c, GOLD, np.clip(h / 0.02 * 2 - 1, -1, 1), u, 0.02, 'cord')
    sk = T.hang(y0, y1, rows=12, n=64, off=lambda t: 0.012 + 0.012 * t, flare=0.022, hang=0.2, col=col, mat=mat, fold=0.005, nf=12, th=0.005, lining=0.5,
                paint=Cloth(col, var=0.05, k=K, pattern=pat, extra=hem), density=1.0)
    leg_skirt(sk, F, F.hip + 0.05, F.hip - 0.1, 0.5)
    bc = '#b8962e' if wed else '#26222a'
    belt = T.ring(yb, 0.03, off=0.0, th=0.007, col=bc, mat='gold' if wed else 'leather', over=[sk, top], n=64, paint=Cloth(bc, var=0.08, stitch=0.005, stitchc='#8a7a60' if not wed else None, k=K))
    c = belt.meta['at'](0.0, 0.002)
    fr = extrude(np.array([(-0.022, -0.02), (0.022, -0.02), (0.022, 0.02), (-0.022, 0.02)]), 0.008, 0.003, holes=[np.array([(-0.014, -0.012), (0.014, -0.012), (0.014, 0.012), (-0.014, 0.012)])])
    T.stick(join([fr, rbox((0, 0, 0.002), (0.016, 0.003, 0.003), 0.002, 1)]).tf(None, c), belt, GOLD, 'gold', rigid=True)
    # slashed shoulder puffs
    p0, p1 = F.sw - 0.035, T.x(0.62); ns = 7
    def slits(ang, t):
        ph = np.abs(((ang / TAU * ns) % 1) - 0.5) * 2; ln = np.sin(np.pi * np.clip((t - 0.15) / 0.7, 0, 1))
        return ph - 0.5 * ln ** 0.8
    def pshape(m):
        rad = unit((m.v - [0, ar[1], ar[2]]) * [0, 1, 1]); d = slits(m['ang'], m['t'])
        m.v = m.v - rad * (0.006 * sstep(0.1, -0.15, d))[:, None]
    def ppaint(X):
        Cloth(puffc, var=0.06, k=K)(X); d = slits(X['ang'], X['t'])
        ins = sstep(0.04, -0.04, d); X.tint(slash, ins); X.shade(1 - 0.35 * sstep(-0.3, 0, d) * ins); X.h -= ins * 0.003
        X.rough -= ins * 0.2
        gilt(X, sstep(0.12, 0.06, np.abs(d - 0.06)) * (X['t'] > 0.15) * (X['t'] < 0.85), GOLD if not wed else '#8a6a20')
        c, v = band_field((1 - X['t']) * (p1 - p0) + 0.002, 0.012); gilt(X, c, GOLD, v, X['duv'][:, 0], 0.012, 'cord')
    pf = T.tube(p0, p1, rows=12, n=ns * 6, off=lambda t: 0.004 + 0.012 * sstep(0, 0.3, t), puff=0.03, col=puffc, mat=mat, th=0.004, shape=pshape, paint=ppaint, density=1.3)
    pf.blend('clavL', 0.5 * sstep(0.4, 0.0, pf['t']))
    # gauntlets
    g0, g1 = T.x(1.5), T.x(2.03)
    def gpaint(X):
        Cloth(glove, var=0.08, k=K, edgewear=0.3)(X); c, v = band_field(X['t'] * (g1 - g0) - 0.004, 0.014); gilt(X, c, GOLD, v, X['duv'][:, 0], 0.014, 'dots')
    T.tube(g0, g1, rows=8, n=24, off=lambda t: 0.024 - 0.018 * t ** 0.8, col=glove, mat='leather', th=0.004, paint=gpaint, density=1.0)
    H.gloves = (glove, 'leather')
    # hose and boots
    T.cut(lambda V: np.minimum.reduce([yb - V[:, 1], V[:, 1] - 0.12, 0.3 - np.abs(V[:, 0])]), off=0.004, col=hose, mat='cloth', th=0, fine=False,
          paint=Cloth(hose, var=0.06, k=K, extra=creases(F.J['shin'], (0.08, 0.05, 0.08), (0, 1, 0.3), 160, 0.0015)), density=0.6)
    btc = '#cfc6b0' if wed else '#1e1a1c'
    shoe(T, btc, top=0.19, grow=0.008, cuff=0.006, point=0.01, length=0.82, toe=0.95, tris=800)
    if not wed: cape(H, '#74101a', '#4a0c12')


def cape(H, col, inner):
    T, F, M = H.T, H.F, H.M
    rows, cols = 24, 32; t = np.linspace(0, 1, rows); u = np.linspace(-1, 1, cols); TT, UU = np.meshgrid(t, u, indexing='ij')
    ytop = F.shoulder + 0.04; ybot = 0.07
    Y = ytop + (ybot - ytop) * TT
    arc = 2.3 + 0.9 * (1 - TT) ** 5
    A_ = math.pi + UU * arc / 2
    D = np.stack([np.sin(A_), 0 * A_, np.cos(A_)], -1); O = np.stack([0 * A_, Y, 0 * A_], -1)
    r = T.torso_sc().ray(O + D, -D, 1.0); r = np.where(r < 0, 0.05, 1 - r)
    r = ndimage.gaussian_filter(r, (1, 2), mode='nearest')
    R = r + 0.022 + 0.015 * TT
    R = np.maximum.accumulate(R, axis=0) + 0.10 * TT ** 1.3
    w = np.sin(UU * 11 + TT * 1.5) * 0.7 + 0.3 * np.sin(UU * 19)
    G = O + D * (R + 0.02 * w * TT ** 0.8)[..., None]
    G[..., 0] *= 1 + 0.35 * TT
    G[0] = G[0] * [0.85, 1, 0.85]; G[1] = G[1] * [0.95, 1, 0.95]
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    uv = np.stack([UU * 0.3, np.broadcast_to(L[:, None], TT.shape)], -1)
    m = grid(G, uv=uv).outward(A([0, 0.4, 0.2])); m.a['g'] = UU.ravel(); m.a['ao'] = (1 - 0.25 * np.clip(-w, 0, 1) * TT).ravel()
    weigh = hang_sheet(M, G, 'cape', 'chest2', chains=3, segs=4, start=0.08, stiff=0.07, drag=0.12, grav=1.0, r=0.025, limit=1.3, fall=0.85)
    weigh(m)
    def paint(X):
        Cloth(col, var=0.06, k=K, pattern=embroider('#8a1820', 'fleur', 0.12, 0.5, depth=0.0005, rough=-0.1))(X)
        e = np.minimum((1 - np.abs(X['g'])) * 0.3, (1 - X['t']) * L[-1]); c, v = band_field(e + 0.002, 0.022); gilt(X, c, GOLD, v, X['duv'].sum(1), 0.022, 'cord')
    T.piece(m, col, 'velvet', paint=paint, density=0.6, uv='grid', grid=True)
    b = m.copy().flip(); b.v = b.v - m.n * 0.004; b.paint(inner, 'silk'); b.a['ao'] = b['ao'] * 0.7; T.piece(b)
    M.meta['colliders'] = [dict(bone='chest', a=[0, F.hip, 0], b=[0, F.shoulder - 0.06, 0], r=0.1),
                           dict(bone='thighL', a=F.J['thigh'], b=F.J['shin'], r=0.065), dict(bone='thighR', a=F.J['thigh'] * [-1, 1, 1], b=F.J['shin'] * [-1, 1, 1], r=0.065)]


def nightshirt(H):
    T, F, P, M = H.T, H.F, H.P, H.M; y = T.y; col, tc = '#d6ccb4', '#7a1a24'
    el = F.J['fore']; x1 = T.x(1.85)
    nc = neck_cut(T, 0.07, y=F.neck, v=0.07)
    def trim_(X):
        c, v = band_field(X['edge'] + 0.002, 0.012); c = c * (X.y > y(0.6)); gilt(X, c, tc, v, X['along'] * X['elen'], 0.012, 'cord')
    cl = lambda extra: Cloth(col, var=0.05, k=K, folds=0.002, foldf=14, folddir=(1, 0.3, 1), extra=chain(extra, trim_))
    top = T.cut(lambda V: np.minimum.reduce([V[:, 1] - y(0.3), x1 - np.abs(V[:, 0]), nc(V)]), off=lambda V: 0.01 + 0.016 * sstep(F.sw, x1, np.abs(V[:, 0])) + 0.008 * sstep(y(0.8), y(0.4), V[:, 1]),
                col=col, mat='linen', th=0.004, lip=0.006, drape=14, relax=10, disp=lambda V, N: 0.003 * noise(V * 12, 2) + wrinkles(V, (1, 0.3, 0.2), 22, 0.003) * np.exp(-((np.abs(V[:, 0]) - el[0]) / 0.07) ** 2),
                paint=cl(extra=creases(el, (0.07, 0.08, 0.08), (1, 0.3, 0.3), 120, 0.0025)), density=1.0)
    sk = skirt2(T, M, y(0.5), 0.13, col, 'linen', flare=lambda t: 0.06 * t ** 1.2, off=0.014, fold=0.01, nf=11, rows=18, n=64, lining=0.4,
                paint=Cloth(col, var=0.05, k=K, folds=0.002, foldf=14, folddir=(1, 0.3, 1), extra=lambda X: gilt(X, *band_field(X.y - 0.13 - 0.012, 0.012)[:1], tc, band_field(X.y - 0.142, 0.012)[1], X['duv'][:, 0], 0.012, 'cord')),
                density=0.8, sim=dict(follow=0.8, stiff=0.12))
    # slippers
    shoe(T, tc, 'velvet', top=F.ankle + 0.012, grow=0.014, toe=1.1, length=0.95, tris=700, paint=Cloth(tc, var=0.08, k=K, hem=0.012, hemc=GOLD))
    T.hide_where((P.v[:NB, 1] < y(0.5)) & (P.v[:NB, 1] > F.hip - 0.12) & (np.abs(P.v[:NB, 0]) < 0.25))


def build(look='royal'):
    P, B = person()
    F = Frame(P, B, k=K)
    H = Hero('farquaad_' + look, P, F); H.skin_density = (2.2, 0.7)
    if look == 'nightshirt': nightshirt(H)
    else: doublet(H, look)
    g = hair(P, look in ('royal', 'crowned'))
    wear = hat(g) if look == 'royal' else crown(g) if look == 'crowned' else []
    S = g.S; Q = S.L(P.v[:NB]); H.T.hidden |= (under_hair(g)(Q) > 0.035) & (P.w('head')[:NB] > 0.9) & (Q[:, 1] > -0.06)
    top = S.W([0, g.top, 0])[1]
    g.place(H)
    for m, col, mat, paint in wear:
        per = m.meta.get('period'); m = S.out(m)
        top = max(top, m.v[:, 1].max())
        if paint: turned(H.T, m, col, mat, paint, 1.0, period=per * S.s)
        else: H.T.piece(m, col, mat)
    cl = dict(CLASSES); cl['silk'] = {'rough': 0.55}
    return H.build(skin(P, scalp(g)), girth=0.4, style='short', headR=0.16, faceR=0.2, height=1.12, top=(0, top, P.J['head'][2]), classes=cl, **FACE)


if __name__ == '__main__':
    drive(build, 'heroes', 'farquaad', ['royal', 'groom', 'crowned', 'nightshirt'], make_bust)
