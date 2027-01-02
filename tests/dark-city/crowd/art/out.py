"""Writes a crowd pack: meshes and motion in one container, and the shared atlas beside it."""
import numpy as np
from scipy.spatial.transform import Rotation
from geo import *


def quat(M):
    q = Rotation.from_matrix(M[..., :3, :3].reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))
    return q * np.where(q[..., 3:4] < 0, -1, 1)


class Writer:
    def __init__(self, name, bones, cols, rows, tile):
        self.name, self.bones, self.cols, self.rows, self.tile = name, list(bones), cols, rows, tile
        self.W, self.H = cols * tile, rows * tile
        self.C = np.zeros((self.H, self.W, 3), np.float32); self.Nm = np.zeros((self.H, self.W, 3), np.float32); self.Nm[..., :2] = .5; self.Nm[..., 2] = .7
        self.Mk = np.zeros((self.H, self.W, 3), np.float32); self.Mk[..., 0] = 1
        self.pk = Pack(v=1, bones=self.bones, figs=[], size=[self.W, self.H]); self.frames = []; self.nf = 0; self.n = 0

    def figure(self, f, clips, meta=None, third='sheen', infl=4):
        """clips: [(name, mats[n, nb, 4, 4], info)]"""
        i = self.n; self.n += 1; x, y = (i % self.cols) * self.tile, (i // self.cols) * self.tile; t = self.tile
        c = f.maps.c
        self.C[y:y + t, x:x + t] = srgb(c['col'])
        self.Nm[y:y + t, x:x + t] = np.dstack([c['xy'] * .5 + .5, c['rough']])
        th = c[third] / 1.5 if third == 'sheen' else c[third]
        self.Mk[y:y + t, x:x + t] = np.dstack([c['ao'], c['skin'], th])
        F = dict(name=f.S.meta['name'], id=f.S.meta['id'], h=round(float(f.S.meta['height']), 3), scale=round(float(f.S.meta['scale']), 4), sex=f.S.meta['sex'], lods=[], clips={}, **(meta or {}))
        from figure import top
        for l, m in enumerate(f.lods):
            if m is None: F['lods'].append(None); continue
            k = f'{i}.{l}.'
            uv = (m['uv'] * t + [x, y]) / [self.W, self.H]
            self.pk.add(k + 'p', delta(np.round(m.V * 8000)))
            self.pk.add(k + 'n', np.round(norm(m.N) * 127).T, 'i1')
            self.pk.add(k + 'uv', delta(np.round(np.clip(uv, 0, 1) * 65535)))
            j, w = top(m['W'], infl)
            self.pk.add(k + 'j', j.T, 'u1'); self.pk.add(k + 'w', w[:, :infl - 1].T, 'u1')   # the last weight is what remains
            self.pk.add(k + 'c', to8(m['cls'][:, 1:4]).T, 'u1')
            self.pk.add(k + 'i', np.diff(m.T.ravel(), prepend=0).astype(np.int16))
            F['lods'].append(dict(nv=len(m.V), ni=int(m.T.size), k=infl, **({'fixed': 1} if getattr(m, 'fixed', False) else {})))
        for name, M, info in clips:
            F['clips'][name] = dict(s=self.nf, n=len(M), **info); self.frames.append(M); self.nf += len(M)
        self.pk.meta['figs'].append(F)
        return F

    def save(self, q=(84, 82, 80), half=(1, 1, 2), **meta):
        self.pk.meta.update(meta); self.pk.meta['frames'] = self.nf; self.pk.meta['third'] = meta.get('third', 'sheen')
        M = np.concatenate(self.frames)   # n, nb, 4, 4
        Q = quat(M)
        for i in range(1, len(Q)): Q[i] *= np.where((Q[i] * Q[i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
        A = np.concatenate([np.round(Q * 16383), np.round(M[..., :3, 3] * 8000)], -1).astype(np.int64)   # n nb 7
        d = np.diff(A, axis=0, prepend=0).transpose(1, 2, 0)
        assert np.abs(d).max() < 32768
        self.pk.add('anim', d, 'i2')
        self.pk.save(f'{OUT}/{self.name}.bin')
        tot = os.path.getsize(f'{OUT}/{self.name}.bin')
        for img, s, qq, h in zip((self.C, self.Nm, self.Mk), 'cnm', q, half):
            tot += save(down(img, h) if h > 1 else img, f'{OUT}/{self.name}_{s}.webp', qq)
        print(f'{self.name}: {tot / 1e6:.2f} MB')
        return tot
