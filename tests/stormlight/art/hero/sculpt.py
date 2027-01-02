"""Small corrections to a fitted head: semantic measures of the face, sex, and evening out lumps."""
import functools
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import gnmhead as gnm, lids


def gauss(V, c, r):
    return np.exp(-(((V - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))


NF = 120


@functools.lru_cache(None)
def face_measures():
    H = gnm.head(); V = H.V; n = len(V)
    a = np.loadtxt(f'{SRC}/gnm/gnm/shape/data/landmarks/head_sparse_68.txt')
    li, lw = a[:, 0::2].astype(int), a[:, 1::2]
    M = {}
    ext = H.g('skin_exterior')

    def lm(w, ids, vec):
        ids = np.atleast_1d(ids)
        for i in ids:
            for j, c in zip(li[i], lw[i]): w[j] += np.asarray(vec) * c / len(ids)

    def grp(w, mask, vec):
        k = np.where(mask)[0]; w[k] += np.asarray(vec) / len(k)

    def new(name): M[name] = np.zeros((n, 3)); return M[name]
    X, Y, Z = np.eye(3)
    eyes = [36, 39, 42, 45]
    w = new('width'); lm(w, [16, 15], X); lm(w, [0, 1], -X)
    w = new('jaw'); lm(w, [12, 13], X); lm(w, [4, 3], -X)
    w = new('chinw'); lm(w, [10], X); lm(w, [6], -X)
    w = new('length'); lm(w, eyes, Y); lm(w, [8], -Y)
    w = new('chin'); lm(w, [57], Y); lm(w, [8], -Y)
    w = new('chinout'); lm(w, [8], Z); lm(w, [33], -Z)
    w = new('nosel'); lm(w, [27], Y); lm(w, [33], -Y)
    w = new('nosew'); lm(w, [35], X); lm(w, [31], -X)
    w = new('noseout'); lm(w, [30], Z); lm(w, [31, 35], -Z)
    w = new('bridge'); lm(w, [28], Z); lm(w, [39, 42], -Z)
    w = new('hump'); lm(w, [28], Z); lm(w, [27], -Z * 0.5); lm(w, [30], -Z * 0.5)
    w = new('tipup'); lm(w, [30], Y); lm(w, [33], -Y)
    w = new('mouthw'); lm(w, [54], X); lm(w, [48], -X)
    w = new('lips'); lm(w, [51], Y); lm(w, [62], -Y); lm(w, [66], Y); lm(w, [57], -Y)
    w = new('lipout'); lm(w, [51, 57], Z); lm(w, [8], -Z * 0.5); lm(w, [33], -Z * 0.5)
    w = new('philtrum'); lm(w, [33], Y); lm(w, [51], -Y)
    w = new('eyew'); lm(w, [45], X); lm(w, [42], -X); lm(w, [39], X); lm(w, [36], -X)
    w = new('eyeh'); lm(w, [37, 38, 43, 44], Y); lm(w, [40, 41, 46, 47], -Y)
    w = new('eyegap'); lm(w, [42], X); lm(w, [39], -X)
    w = new('tilt'); lm(w, [36, 45], Y); lm(w, [39, 42], -Y)
    w = new('browh'); lm(w, [18, 19, 20, 23, 24, 25], Y); lm(w, eyes, -Y)
    w = new('browout'); lm(w, [19, 20, 23, 24], Z); lm(w, [39, 42], -Z)
    w = new('depth'); lm(w, [30], Z); lm(w, [0, 16], -Z)
    w = new('corner'); lm(w, [48, 54], Y); lm(w, [62, 66], -Y)
    for name, g, vec in [('cheekb', 'zygomatic_region', (0.7, 0.2, 0.7)), ('cheek', 'cheek_region', (0.8, 0, 0.6)), ('jowl', 'parotid_region', (1, -0.3, 0.2))]:
        w = new(name); grp(w, H.g('left_' + g), vec); grp(w, H.g('right_' + g), np.array(vec) * [-1, 1, 1])
        lm(w, [0, 16, 27], (0, -2 * vec[1], -2 * vec[2]))
    w = new('skullw'); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] > 0.06), X); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] < -0.06), -X)
    w = new('skullh'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, eyes, -Y)
    w = new('forehead'); grp(w, ext & (np.abs(V[:, 0]) < 0.02) & (np.abs(V[:, 1] - 0.36) < 0.01) & (V[:, 2] > 0.08), Z); lm(w, [27], -Z)
    w = new('ears'); grp(w, H.g('ears') & (V[:, 0] > 0.085), X); grp(w, H.g('ears') & (V[:, 0] < -0.085), -X)
    w = new('neckw'); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] > 0.045), X); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] < -0.045), -X)
    w = new('dblchin'); grp(w, ext & (np.abs(V[:, 0]) < 0.015) & (np.abs(V[:, 2] - 0.085) < 0.01) & (V[:, 1] < 0.2), (0, -0.7, 0.7)); lm(w, [8], (0, 0.7, -0.7))
    w = new('size'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, [8], -Y); lm(w, [16], X); lm(w, [0], -X)
    return M


@functools.lru_cache(None)
def face_jac():
    H = gnm.head(); M = face_measures(); names = list(M)
    F = np.stack([M[k].ravel() for k in names], 1).astype(np.float32)
    Jm = (H._IBf[:NF] @ F).T.astype(float)
    return names, Jm, np.linalg.norm(Jm, axis=1)



def adjust(c, adj, k=1.5, reg=0.15):
    """Moves identity coefficients along named measures, in standard deviations."""
    names, Jm, sd = face_jac(); rows = [names.index(n) for n in adj]
    A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float) * k
    c = c.copy(); c[:NF] += np.linalg.solve(A.T @ A + reg * np.eye(NF), A.T @ y); return c


@functools.lru_cache(None)
def mean(male, eth): return gnm.mean_identity(male, dict(eth))


def sexed(c, fem, eth, k):
    """Pushes along the axis between the mean faces of men and women."""
    eth = tuple(sorted(eth.items())); d = mean(0.0, eth) - mean(1.0, eth)
    return c + (d if fem else -d) * k

@functools.lru_cache(None)
def calm_mask():
    """Under the eyes and down the sides of the nose, clear of the lids and the nostrils."""
    H = gnm.head(); T = H.V.copy(); T[:, 0] = np.abs(T[:, 0])
    m = np.maximum(gauss(T, [0.032, 0.286, 0.112], [0.018, 0.010, 0.03]), gauss(T, [0.016, 0.284, 0.12], [0.009, 0.018, 0.03]))
    m = m * ss(0.004, 0.010, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.262, 0.272, T[:, 1]) * H.g('skin_exterior')
    return np.clip(smooth(m, lids.adj(), 3) * 1.3, 0, 1)


def calm(V, k):
    """Ease the bags and creases some statistical faces carry around the eyes."""
    A = lids.adj(); m = calm_mask()
    S = smooth(V, A, 30, 0.6, mask=m)
    return V + (S - V) * k


@functools.lru_cache(None)
def even_mask():
    """Broad skin of forehead, cheeks and skull, clear of lids, lips, nostrils and ears."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    T = V.copy(); T[:, 0] = np.abs(T[:, 0])
    nose = np.clip(1.6 * gauss(T, [0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), A, 6)) * ext
    return smooth(m, A, 4) * ext


def shading_normals(V, k=0.6):
    """Normals of the full head with the small lumps of the statistical shape evened out, which would break up highlights."""
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


