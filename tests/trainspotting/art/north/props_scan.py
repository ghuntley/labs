"""Scanned props listed in models.py, as `n_<name>`."""
import numpy as np
import models as MD


def arrays(atlas, k):
    L, W, H = MD.layout(atlas); x, y, n = L[k]; D = np.load(MD.cache(k))
    u, v = D['uv'][:, 0], D['uv'][:, 1]
    uv = np.stack([(x + 1 + u * (n - 2)) / W, 1 - (y + 1 + (1 - v) * (n - 2)) / H], 1)
    return {atlas: (D['v'], D['n'], uv, np.ones_like(D['v']), D['t'])}


RAW = {'n_' + k: (lambda a=a, k=k: arrays(a, k)) for a, k, _ in MD.every()}
