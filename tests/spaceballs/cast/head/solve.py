# Fits one GNM identity to the dense landmarks of one or more views of a neutral face.
import numpy as np, cv2
from hk import *
import gnmh as gnm

NI = 170
# expression components allowed to take up what a "neutral" portrait still shows
EI = np.r_[0:30, 100:130, 200:240]


PORTRAITS = os.path.join(HERE, 'portraits')
def find(name, ext, sub):
    p = f'{PORTRAITS}/{name}.{ext}'
    return p if os.path.exists(p) else f'{SRC}/{sub}/{name}.{ext}'
def load(name): return dict(np.load(find(name, 'npz', 'fit')))
def portrait(name): return load_img(find(name, 'jpg', 'portraits')).astype(float)


def proj(X, R, t, K):
    C = X @ R.T + t
    return C[:, :2] / C[:, 2:] * K[[0, 1], [0, 1]] + K[:2, 2], C


def solve(views, prior=None, reg=0.3, calm=3.0, iters=12, weights=None, fixed=None):
    """views: list of detections. Returns identity and per-view (R, t, K, expression)."""
    H = gnm.head(); idx = views[0]['idx'][:663]
    g0 = np.mean([v['ident'] for v in views], 0).astype(float)
    rms = np.sqrt((g0[:NI] ** 2).mean()); g0[:NI] *= min(1, 1.5 / rms)
    p0 = g0 if prior is None else (g0 + prior) / 2
    p0 = np.array(p0 if fixed is None else fixed, float); p0[NI:] = 0
    if fixed is not None: reg = 1e6
    IB = H.IB[:NI][:, idx].astype(float)                      # I L 3
    EB = H.EB[EI][:, idx].astype(float)
    X0 = H.V[idx]
    # the neck and the back of the skull say little about a face
    keep = ss(0.15, 0.19, X0[:, 1]) * ss(-0.02, 0.03, X0[:, 2]) * 0.95 + 0.05
    good = (keep > 0.5)
    a = p0[:NI].copy(); E = np.zeros((len(views), len(EI)))
    shape = lambda a, e: X0 + np.tensordot(a, IB, 1) + np.tensordot(e, EB, 1)
    pose = []
    for v in views:
        K = v['K'].astype(float); P = v['pts'][:663].astype(float)
        ok, rv, tv = cv2.solvePnP(shape(a, E[0])[good], P[good], K, None, flags=cv2.SOLVEPNP_EPNP)
        pose.append([rv, tv])
    ne = len(EI); n = NI + ne * len(views)
    for it in range(iters):
        M = np.zeros((n, n)); b = np.zeros(n)
        M[:NI, :NI] += np.eye(NI) * reg; b[:NI] += reg * p0[:NI]
        for k, v in enumerate(views):
            K = v['K'].astype(float); P = v['pts'][:663].astype(float)
            X = shape(a, E[k])
            _, rv, tv = cv2.solvePnP(X[good], P[good], K, None, pose[k][0].copy(), pose[k][1].copy(), True, cv2.SOLVEPNP_ITERATIVE); pose[k] = [rv, tv]
            R = cv2.Rodrigues(rv)[0]; t = tv.ravel()
            q, C = proj(X, R, t, K); z = C[:, 2]; f = K[0, 0]
            # jacobian of projection w.r.t. model-space offsets
            Jp = np.zeros((len(X), 2, 3)); Jp[:, 0, 0] = f / z; Jp[:, 1, 1] = f / z; Jp[:, :, 2] = -f * C[:, :2] / z[:, None] ** 2
            Jm = Jp @ R
            sig = np.maximum(v['sig'][:663], 1.0) * 1.0
            res = P - q; err = np.linalg.norm(res, axis=1)
            w = 1 / sig ** 2 * np.minimum(1, 3 * sig / (err + 1e-6)) * 0.1 * keep * (weights[k] if weights else 1)
            sw = np.sqrt(w)[:, None]
            A = (np.einsum('lij,nlj->lin', Jm, IB) * sw[:, :, None]).reshape(-1, NI)
            B = (np.einsum('lij,nlj->lin', Jm, EB) * sw[:, :, None]).reshape(-1, ne)
            r = ((res + np.einsum('lij,lj->li', Jm, X - X0)) * sw).ravel()
            s = slice(NI + k * ne, NI + (k + 1) * ne)
            M[:NI, :NI] += A.T @ A; M[s, s] += B.T @ B + np.eye(ne) * calm
            AB = A.T @ B; M[:NI, s] += AB; M[s, :NI] += AB.T
            b[:NI] += A.T @ r; b[s] += B.T @ r
        x = np.linalg.solve(M, b); a = x[:NI]; E = x[NI:].reshape(len(views), ne)
    ident = np.zeros(len(H.IB)); ident[:NI] = a
    out = []
    for k, v in enumerate(views):
        e = np.zeros(len(H.EB)); e[EI] = E[k]
        R = cv2.Rodrigues(pose[k][0])[0]; t = pose[k][1].ravel()
        q, _ = proj(shape(a, E[k]), R, t, v['K'])
        out.append(dict(R=R, t=t, K=v['K'].astype(float), expr=e, err=np.median(np.linalg.norm(q - v['pts'][:663], axis=1)[good])))
    return ident, out
