"""Kimodo's SOMA30 skeleton and the interchange files used by worker.py: float32 rows of root (3) and 30 world quaternions."""
import json, os
import numpy as np
from scipy.spatial.transform import Rotation as Rot

S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'soma.json')))
NAMES, PAR, REST = S['names'], S['par'], np.array(S['rest'])
SI = {n: i for i, n in enumerate(NAMES)}


def read(path):
    a = np.fromfile(path, '<f4').reshape(-1, 123).astype(float)
    return a[:, :3].copy(), Rot.from_quat(a[:, 3:].reshape(-1, 4)).as_matrix().reshape(-1, 30, 3, 3)


def write(path, root, G):
    q = Rot.from_matrix(G.reshape(-1, 3, 3)).as_quat().reshape(len(root), 120)
    np.concatenate([root, q], 1).astype('<f4').tofile(path)


def to_soma(root, G): return root, G
def from_soma(root, G): return root, G


def local(G):
    L = G.copy()
    for j, p in enumerate(PAR):
        if p >= 0: L[:, j] = np.swapaxes(G[:, p], -1, -2) @ G[:, j]
    return L
