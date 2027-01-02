"""Sets a GNM head on the bodies of the kit: where it sits, how its neck meets the collar and how its skull
keeps close enough to the kit's for shared hair and headwear to fit."""
import functools, json, os
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import gnmhead as gnm, lids, vit, fields

CH = os.environ.get('SL_CHARS', '/tmp/chars')
CUT = 0.135  # template height below which the neck is dropped; collars cover it


@functools.lru_cache(None)
def kit(key):
    import head as hd
    h = hd.Head(key); z = np.load(f'{CH}/{key}.npz')
    v, t = z['head|v'], z['head|t']; t = t[z['head|layer'][t[:, 0]] == 0]
    _, first, inv = np.unique(np.round(v * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    V = v[first]; T = inv.ravel()[t]; W = z['head|w'][first]
    # outer skin only: not the lining of the mouth or the sockets
    import head
    uv = head.remap(z['head|uv'], z['head|t'][z['head|layer'][z['head|t'][:, 0]] == 0], True) * [head.AW, head.AH]
    inside = np.zeros(len(V), bool); inside[inv.ravel()[(uv[:, 0] > 688) & (uv[:, 1] > 1164)]] = True
    T = T[~inside[T].any(1)]
    return dict(h=h, V=V, T=T, W=W, S=Surface(V, T), J=np.array(json.load(open(f'{CH}/{key}.json'))['joints']))


def gnm_marks():
    H = gnm.head(); V = H.V; e = H.g('skin_exterior'); mid = e & (np.abs(V[:, 0]) < 0.004)
    P = V[mid]
    nose = P[P[:, 2].argmax()]
    low = P[(P[:, 1] < 0.22) & (P[:, 2] > 0.10)]
    lip = V[H.g('upper_lip', 'lower_lip')]
    ear = V[H.g('ears') & (V[:, 0] > 0)].mean(0)
    return dict(eye=H.J[2], nose=nose, mouth=np.array([0, 0.231, lip[:, 2].max()]), top=P[:, 1].max(), back=P[P[:, 1] > 0.25][:, 2].min(), chin=low[:, 1].min(), ear=ear)


@functools.lru_cache(None)
def place(key):
    """Scale and offset from template space to the body's space."""
    h = kit(key)['h']; g = gnm_marks()
    A = np.array([g['eye'], g['eye'] * [-1, 1, 1], g['nose'], g['mouth'], [0, g['top'], 0.02], [0, 0.33, g['back']]])
    B = np.array([h.eye, h.eye * [-1, 1, 1], h.nose, h.mouth, [0, h.top, h.c[2]], [0, h.eye[1] + 0.027, h.back]])
    ca, cb = A.mean(0), B.mean(0); s = ((A - ca) * (B - cb)).sum() / ((A - ca) ** 2).sum()
    o = cb - ca * s; o[0] = 0
    # eyes lead, since gaze and cameras are set by them
    o[1:] = lerp(o[1:], (h.eye - g['eye'] * s)[1:], 0.5)
    return s, o


@functools.lru_cache(None)
def zones():
    """Per template vertex: how far it gives way to the kit's skull and to its neck."""
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    hl = fields.hairline(V)
    ear = ss(0.004, 0.025, cKDTree(V[H.g('ears')]).query(V)[0])
    skull = ss(-0.012, 0.02, hl) * ear
    # the neck starts under the jaw
    th = np.arctan2(np.abs(V[:, 0]), V[:, 2] - 0.02)
    line = np.interp(th, [0, 0.6, 1.2, 1.8, 3.15], [0.178, 0.185, 0.205, 0.225, 0.225])
    neck = ss(line + 0.005, line - 0.04, V[:, 1])
    return smooth(skull * ext, A, 20), smooth(neck * H.g('skin'), A, 10)


def to_body(key, V, skull_k=1.0):
    """Template-space vertices of one head, set on body `key`."""
    s, o = place(key); K = kit(key); H = gnm.head(); A = lids.adj()
    X = V * s + o; skull, neck = zones()
    ext = H.g('skin_exterior'); T = H.T[H.faces(ext)]
    N = vnormals(X, T)
    w = np.maximum(skull * skull_k, neck) * ext
    # below the kit's neck the surface runs on downward, drawn in a little
    bottom = K['V'][:, 1].min()
    Q = X.copy(); Q[:, 1] = np.maximum(Q[:, 1], bottom + 0.02)
    ti, bw, d = K['S'].closest(Q, N, 24)
    P = K['S'].point(ti, bw); KN = norm(K['S'].interp(K['S'].N, ti, bw))
    # under hair the skull sits a little inside, so that it never shows through
    P = P - KN * (0.003 * skull * ss(0.0, 0.02, fields.hairline(H.V)))[:, None] * skull_k
    ok = (w > 0.05) & ((KN * N).sum(1) > 0.6)
    D = vit.solve(A, P - Q, ok * 1.0 + 1e-3, 20.0) * w[:, None]
    X = X + D
    X = taubin(X, A, 12, mask=np.clip(w, 0, 1) * 0.8)
    under = ss(bottom + 0.03, bottom - 0.02, X[:, 1])
    c = np.array([0, 0, K['J'][4][2]])
    X[:, [0, 2]] -= (X[:, [0, 2]] - c[[0, 2]]) * (0.12 * under)[:, None]
    return X


def weights(key, X):
    """Skin weights over the kit's bones, taken from its own head and neck."""
    K = kit(key); H = gnm.head(); _, neck = zones()
    Q = X.copy(); Q[:, 1] = np.maximum(Q[:, 1], K['V'][:, 1].min() + 0.005)
    ti, bw, _ = K['S'].closest(Q, None, 16)
    W = K['S'].interp(K['W'], ti, bw)
    rigid = np.zeros_like(W); rigid[:, 5] = 1
    k = np.clip(neck * 1.5, 0, 1)[:, None]
    W = rigid * (1 - k) + W * k
    return smooth(W, lids.adj(), 4, mask=H.g('skin').astype(float)) * H.g('skin')[:, None] + rigid * ~H.g('skin')[:, None]
