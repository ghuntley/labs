"""Laying one head over another: matched landmarks, then a smooth settling of surface on surface."""
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from common import *
from mesh import *
import ghead as gnm

KEYS = ['inL', 'outL', 'upL', 'dnL', 'inR', 'outR', 'upR', 'dnR', 'mL', 'mR', 'mC', 'nose', 'chin']


def similarity(A, B, turn=True):
    ca, cb = A.mean(0), B.mean(0); a, b = A - ca, B - cb
    U, S, Vt = np.linalg.svd(a.T @ b); D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = (U @ D @ Vt).T if turn else np.eye(3); s = (S * np.diag(D)).sum() / (a ** 2).sum() if turn else (a * b).sum() / (a * a).sum()
    return (lambda X: (X - ca) @ R.T * s + cb), s


def seen_eyes(V, T, ET, c, ext=.12, n=1000):
    """Corners and lids of both eyes, from where the eyeballs (triangles ET) show through the skin."""
    P = np.stack([((V[:, 0] - c[0]) / ext + .5) * n, (.5 - (V[:, 1] - c[1]) / ext) * n, -V[:, 2]], 1)
    _, _, zb = raster_id(P, T, n, n); _, _, ze = raster_id(P, ET, n, n)
    g = ((np.arange(n) + .5) / n - .5) * ext; x, y = np.meshgrid(g + c[0], -g + c[1]); m = {}; z = -ze
    for nm, sg in (('L', 1), ('R', -1)):
        vis = np.isfinite(ze) & (ze < zb) & ((x - c[0]) * sg > 0)
        q = np.stack([x[vis], y[vis], z[vis]], 1)
        m['in' + nm] = q[np.argmin(q[:, 0] * sg)]; m['out' + nm] = q[np.argmax(q[:, 0] * sg)]
        mid = q[np.abs(q[:, 0] - (q[:, 0].min() + q[:, 0].max()) / 2) < .001]; m['up' + nm] = mid[mid[:, 1].argmax()]; m['dn' + nm] = mid[mid[:, 1].argmin()]
    return m


def profile(V, T, m, ey):
    """Nose tip and chin along the midline."""
    c = V[np.unique(T)]; c = c[np.abs(c[:, 0]) < .003]
    nz = c[(c[:, 1] < ey) & (c[:, 1] > m['mC'][1])]; m['nose'] = nz[nz[:, 2].argmax()]
    k = (ey - m['mC'][1]) / .07; ch = c[(c[:, 1] < m['mC'][1] - .02 * k) & (c[:, 1] > m['mC'][1] - .065 * k)]; m['chin'] = ch[(ch[:, 2] - ch[:, 1]).argmax()]
    return m


def gnm_marks(V=None, J=None):
    import gkit
    H = gnm.head(); V = H.V if V is None else V; J = H.J if J is None else J
    m = gkit.marks(V); m.update(seen_eyes(V, gnm.skin_tris(), H.T[H.faces(H.g('eye_exteriors'))], (J[2] + J[3]) / 2)); return m


def lip_outline(Q, n=9):
    """Points along the upper and lower borders of the lips, given points Q that lie on them."""
    hw = np.abs(Q[:, 0]).max(); out = []
    for x in np.linspace(-.8, .8, n) * hw:
        s = Q[np.abs(Q[:, 0] - x) < hw * .08]; s = s[np.argsort(s[:, 1])]
        out += [s[int(len(s) * .04)], s[int(len(s) * .96)]]
    return np.array(out)


def gnm_lips(V=None):
    from raster import dense
    H = gnm.head(); V = H.V if V is None else V; T = H.T[H.faces(H.g('upper_lip', 'lower_lip') & H.g('skin_exterior'))]
    return lip_outline(dense(V, T, 4)[0])


def onto(S, sm, V=None, J=None, extra=(), reach=.03, stiff=(30, 12, 5, 2), pin_r=.01, trust=None):
    """For every vertex of the GNM head, the matching point on surface S (in S's own space), and the similarity that took S into GNM space."""
    H = gnm.head(); V = H.V if V is None else V; gm = gnm_marks(V, J)
    A = np.array([sm[k] for k in KEYS] + [e[0] for e in extra]); B = np.array([gm[k] for k in KEYS] + [e[1] for e in extra])
    sim, s = similarity(A, B)
    S2 = Surface(sim(S.V), S.T); A1 = sim(A)
    rbf = RBFInterpolator(B, A1 - B, kernel='thin_plate_spline', smoothing=1e-7)
    ext = H.g('skin_exterior'); idx = np.where(ext)[0]
    D = np.zeros_like(V); D[idx] = rbf(V[idx]); D = gnm.diffuse(D, ext * 1., 1e-4, 5)
    pin = np.exp(-(cKDTree(B).query(V)[0] / pin_r) ** 2)
    tw = np.ones(len(V)) if trust is None else trust
    for it in stiff:
        Q = V + D; N = normals(Q, gnm.skin_tris()); ti, bw, d = S2.closest(Q[idx], N[idx], 24); tgt = S2.point(ti, bw)
        step = np.zeros_like(V); w = np.zeros(len(V))
        step[idx] = D[idx] + (tgt - Q[idx]) * (1 - .7 * pin[idx, None]); w[idx] = (d < reach) * tw[idx] + .02
        D = gnm.diffuse(step, w, 1e-3, it)
    Q = V + D; N = normals(Q, gnm.skin_tris()); ti, bw, d = S2.closest(Q, N, 24)
    return dict(ti=ti, bw=bw, d=d, Q=Q, sim=sim, s=s, S=S2)
