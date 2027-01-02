"""Faces: expressions mixed from single facial movements, turning eyes, and the shade inside a mouth."""
import os
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

# Each expression at full strength. The source movements are gentle, so several are driven past 1.
MIX = {
    'talk': {'aa': 1, 'upUp': .4},
    'oo': {'O': 1, 'funnel': .25},
    'ee': {'E': 1.0, 'stretch': .3},
    'smile': {'smile': 1.5, 'au12': .4, 'cheek': 1.1, 'squint': .8},
    'sad': {'browIn': .75, 'au1': .4, 'frown': 1.3, 'au15': .8, 'au17': .35, 'au41': .6},
    'angry': {'browDown': 1.5, 'au4': .2, 'au7': 1.5, 'frown': .8, 'sneer': .3, 'press': .3},
    'fear': {'wide': 1.2, 'browIn': .6, 'browOut': .9, 'au20': .5, 'stretch': .5},
    'brow': {'au2': .7, 'au1': .5, 'wide': .5},
}
GAZE = .3  # radians turned by the gaze shapes at full strength
FEW = ('blink', 'talk', 'oo', 'smile', 'sad', 'angry', 'fear')


def islands(key, t, n):
    """Labels each vertex with the connected piece it belongs to, joining vertices that share `key`."""
    _, w = np.unique(np.round(key), axis=0, return_inverse=True); w = w.ravel()
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); N = w.max() + 1
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (w[e[:, 0]], w[e[:, 1]])), shape=(N, N)), directed=False)
    out = np.full(n, -1); out[t.ravel()] = lab[w[t.ravel()]]
    return out


def rot(yaw, pitch):
    cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])


def prepare(d, path):
    """Adds the mixed expressions to a loaded avatar, and finds what lies inside its mouth."""
    n = len(d['v']); d['mouth'] = np.zeros(n); d['jewel'] = np.zeros(n, bool)
    if not os.path.exists(path) or 'MTongue' not in d['P']: return
    K = np.load(path)
    for m, mix in MIX.items(): d['k_' + m] = sum(K[k] * s for k, s in mix.items()).astype(np.float32)
    bones = [str(b) for b in d['bones']]
    ids = [i for i, m in enumerate(d['mats']) if str(m).endswith('_head')]
    if not ids: return
    t = d['t'][d['m'] == ids[0]]; rel = d['v'] - d['P']['MTongue']
    piece = islands(d['v'] * 20000, t, n); eyes = []
    for e in ('LEye', 'REye'):
        w = d['w'][:, bones.index('Bip01 ' + e)]
        c = np.bincount(piece[piece >= 0], w[piece >= 0]).argmax(); sel = piece == c
        if sel.sum() < 400: eyes.append((sel, d['P'][e]))
    for m, R, lid in (('lookL', rot(GAZE, 0), 'lookL'), ('lookD', rot(0, GAZE * .8), 'lookD')):
        g = K[lid].astype(float).copy()
        for sel, c in eyes:
            r = d['v'][sel] - c; g[sel] = r @ R.T - r
        d['k_' + m] = g.astype(np.float32)
    lab = islands(d['uv'] * 8000, t, n)
    for c in np.unique(lab[lab >= 0]):
        s = lab == c
        if s.sum() < 300 and np.linalg.norm(rel[s].mean(0)) < .035 and d['uv'][s, 0].mean() < .22: d['mouth'][s] = 1
    # a ring through the lip, left over from the source
    lab = piece
    for c in np.unique(lab[lab >= 0]):
        s = lab == c
        if s.sum() < 200 and np.linalg.norm(rel[s].mean(0)) < .04 and not d['mouth'][s].any(): d['jewel'][s] = True


def follow(hair, head, names):
    """Lashes and loose strands over the face move with the skin beneath them."""
    out = {}
    dist, i = cKDTree(head.v[head.mouth < .5]).query(hair.v, k=4)
    src = np.where(head.mouth < .5)[0][i]; w = 1 / (dist + .002); w /= w.sum(1, keepdims=True)
    fade = np.clip(1 - (dist[:, 0] - .006) / .012, 0, 1)[:, None]
    for m in names:
        if m in ('lookL', 'lookD') or m not in head.k: continue
        k = (head.k[m][src] * w[..., None]).sum(1) * fade
        own = hair.k.get(m)
        if own is not None and np.abs(own).max() > .004: k = own
        if np.abs(k).max() > .0015: out[m] = k
    return out


def hollow(p):
    """How deeply each vertex lies inside the mouth, where little light reaches. Normals there face outward,
    so that the teeth are lit evenly from the front."""
    m = p.mouth > .5; out = np.zeros(len(p.v))
    if not m.any(): return out
    q = p.v[m]; depth = np.clip((q[:, 2].max() - q[:, 2]) / .03, 0, 1); side = np.clip((np.abs(q[:, 0]) - .01) / .02, 0, 1)
    out[m] = np.clip(.1 + .45 * np.clip((depth - .15) / .85, 0, 1) + .2 * side, 0, .7)
    n = p.n[m] * .4 + [0, 0, 1]; p.n[m] = n / np.linalg.norm(n, axis=1, keepdims=True)
    return out
