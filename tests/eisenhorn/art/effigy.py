"""Poses costumed figures from the shared rig and freezes them into static meshes,
for statues and distant crowds. Reads the packs written by cast.py, anims.py, garb.py and arms.py."""
import math
import numpy as np
from pack import read, OUT, VDT

_cache = {}


def _pack(n):
    if n not in _cache: _cache[n] = read(f'{OUT}/{n}')
    return _cache[n]


def qmat(q):
    x, y, z, w = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def axis(ax, deg):
    a = np.array(ax, float); a /= np.linalg.norm(a); t = math.radians(deg); c, s = math.cos(t), math.sin(t); x, y, z = a
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def model(pack, name):
    meta, get = _pack(pack); e = meta['m'][name]; n = e['n']
    P = get(e['p'], '<u2').reshape(3, n).T / 65535 * np.array(e['ext']) + np.array(e['lo'])
    N = get(e['nr'], 'i1').reshape(3, n).T / 127
    C = get(e['c'], np.uint8).reshape(3, n).T / 255; A = get(e['a'], np.uint8).reshape(4, n).T / 255
    I = get(e['i'], '<u4' if e.get('big') else '<u2').astype(int).reshape(-1, 3)
    o = dict(P=P, N=N, C=C, A=A, K=get(e['k'], np.uint8).astype(int), I=I, marks=e.get('marks', {}))
    if 'j' in e: o['j'] = get(e['j'], np.uint8).reshape(4, n).T.astype(int); o['w'] = get(e['w'], np.uint8).reshape(4, n).T / 255
    return o


def body(name, lod=True, keep=None):
    m, get = _pack(f'cast/{name}.bin'); v = get(m['v'], np.uint8).view(VDT); idx = get(m['i'], '<u2').astype(int); r = m['r']
    I = (idx[r[0] + r[1]:r[0] + r[1] + r[2]] if lod else idx[:r[0]]).reshape(-1, 3)
    j, w = v['j'].astype(int), v['w'] / 255
    if keep is not None:
        dom = j[np.arange(len(j)), w.argmax(1)]; I = I[np.isin(dom[I], keep).all(1)]
    return dict(P=v['p'][:, :3] / 32767 * m['sc'], N=v['n'][:, :3] / 127, j=j, w=w, I=I, J=np.array(m['J']).reshape(-1, 3))


def pose(clip, t=0.0):
    meta, get = _pack('anim.bin'); c = meta['clips'][clip]
    f = c['o'] + min(c['n'] - 1, int(round(t / c['d'] * (c['n'] - 1))))
    q = get(meta['q'], '<i2')[f * 104:(f + 1) * 104].reshape(26, 4) / 32767
    return [qmat(x) for x in q], get(meta['h'], '<i2')[f * 3:f * 3 + 3] / 32767 * 4


class Figure:
    def __init__(self, who='m1', clip='idle', t=0.0):
        meta, _ = _pack('anim.bin'); self.names, self.par = meta['bones'], meta['par']; self.B = {n: i for i, n in enumerate(self.names)}
        self.who = who; self.J = body(who)['J']; self.L, self.h = pose(clip, t); self.parts = []

    def mix(self, clip, t, bones):
        L, _ = pose(clip, t)
        for b in bones: self.L[self.B[b]] = L[self.B[b]]
        return self

    def rot(self, b, ax, deg):
        i = self.B[b]; self.L[i] = self.L[i] @ axis(ax, deg); return self

    def solve(self):
        R = np.zeros((32, 3, 3)); T = np.zeros((32, 3)); J = self.J
        for i in range(26):
            if i == 0: R[i] = self.L[i]; T[i] = self.h * J[0, 1] + [0, 0, J[0, 2]]
            else: p = self.par[i]; R[i] = R[p] @ self.L[i]; T[i] = T[p] + R[p] @ (J[i] - J[p])
        for i in range(26, 32):
            p = 0 if i < 29 else 3; R[i] = R[p]; T[i] = T[p]
        self.R, self.T = R, T; self.JJ = np.vstack([J, np.array([J[0]] * 3 + [J[3]] * 3)])
        return self

    def at(self, b): return self.T[self.B[b]]

    def skin(self, g, tag):
        out, nrm = np.zeros_like(g['P']), np.zeros_like(g['P'])
        for k in range(4):
            j = g['j'][:, k]; w = g['w'][:, k:k + 1]
            out += w * (np.einsum('nij,nj->ni', self.R[j], g['P'] - self.JJ[j]) + self.T[j]); nrm += w * np.einsum('nij,nj->ni', self.R[j], g['N'])
        self.parts.append(dict(g, P=out, N=nrm, tag=tag)); return self

    def wear(self, *names, keep=None, lod=True):
        self.solve()
        if keep != []: self.skin(body(self.who, lod, keep), 'body')
        for n in names: self.skin(model('garb.bin', n), n)
        return self

    def hold(self, name, R, T, s=1.0):
        g = model('arms.bin', name); self.parts.append(dict(g, P=(g['P'] * s) @ R.T + T, N=g['N'] @ R.T, tag=name)); return self

    def grip(self, name, s=1.0):
        c, sn = math.cos(.45), math.sin(.45); G = np.array([[0, 1, 0], [-c, 0, -sn], [-sn, 0, c]]).T; i = self.B['handR']
        return self.hold(name, self.R[i] @ G, self.T[i] + self.R[i] @ np.array([-.085, -.03, 0]), s)

    def mesh(self, tags=None, skip=()):
        P, N, I, o = [], [], [], 0
        for g in self.parts:
            if (tags and g['tag'] not in tags) or g['tag'] in skip: continue
            used, inv = np.unique(g['I'], return_inverse=True)
            P.append(g['P'][used]); N.append(g['N'][used]); I.append(inv.reshape(-1, 3) + o); o += len(used)
        return np.vstack(P), np.vstack(N), np.vstack(I)

def _between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-6 else axis(v, math.degrees(math.atan2(s, a @ b)))


def reach(f, side, target, pole=None):
    """Two-bone reach: put the wrist of arm `side` on `target`."""
    f.solve(); s = 1 if side == 'L' else -1
    ua, fa, ha = (f.B[n + side] for n in ('ua', 'fa', 'hand'))
    S = f.T[ua]; l1 = np.linalg.norm(f.J[fa] - f.J[ua]); l2 = np.linalg.norm(f.J[ha] - f.J[fa])
    d = np.array(target, float) - S; L = min(np.linalg.norm(d), (l1 + l2) * .995); d /= np.linalg.norm(d)
    pole = np.array(pole if pole is not None else (s, -.8, -.3), float); pole -= d * (pole @ d); pole /= np.linalg.norm(pole)
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); E = S + d * x + pole * math.sqrt(max(0, l1 * l1 - x * x)); W = S + d * L
    R1 = _between(f.J[fa] - f.J[ua], E - S); R2 = _between(f.J[ha] - f.J[fa], W - E)
    f.L[ua] = f.R[f.par[ua]].T @ R1; f.L[fa] = R1.T @ R2; f.L[ha] = np.eye(3)
    return f
