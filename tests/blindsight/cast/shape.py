"""Semantic control of GNM heads. Adapted from tests/the-matrix/cast/build."""
import functools
import numpy as np
from geo import *
import gnmh


def gauss(V, c, r):
    return np.exp(-(((V - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))


# ------------------------------------------------------------------ faces
NF = 120


@functools.lru_cache(None)
def face_measures():
    H = gnmh.head(); V = H.V; n = len(V)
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
    H = gnmh.head(); M = face_measures(); names = list(M)
    F = np.stack([M[k].ravel() for k in names], 1).astype(np.float32)
    Jm = (H._IBf[:NF] @ F).T.astype(float)
    return names, Jm, np.linalg.norm(Jm, axis=1)


ADJ, VAR = 1.5, 1.35


def face_coef(male=1.0, eth=None, seed=0, var=0.8, gain=1.3, reg=0.15, **adj):
    """Identity coefficients: class mean pushed out by `gain`, a seeded individual, and semantic adjustments in sd."""
    mean = _mean(round(male, 2), tuple(sorted((eth or {'wh': 1}).items())))
    ind = gnmh.identity(male, eth, seed) - mean
    c = mean * gain + ind * var * VAR
    c[170:] *= 0.3
    if adj:
        names, Jm, sd = face_jac(); rows = [names.index(k) for k in adj]
        A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float) * ADJ
        c[:NF] += np.linalg.solve(A.T @ A + reg * np.eye(NF), A.T @ y)
    return c


@functools.lru_cache(None)
def _mean(male, eth): return gnmh.mean_identity(male, dict(eth))


