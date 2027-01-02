"""Packs takes into the container read by js/cast/anim/clips.js.

Each clip is a run of tracks (root, 22 rotations, hands, extras), every component delta coded over time.
Small steps are one signed byte; a step of -128 escapes to the next entry of the wide stream.
"""
import numpy as np
from motion import NB, BODY, cont
from pack import Pack

QS, PS, HS = 2047, 2000, 127


class Writer:
    def __init__(self, **meta):
        self.meta = dict(v2=1, tracks=BODY, clips={}, **meta); self.lo, self.hi = [], []; self.a = self.b = 0

    def track(self, v, scale):
        """v: (F, D). Returns the number of frames stored (1 when constant)."""
        v = np.round(np.asarray(v) * scale).astype(np.int32)
        if np.abs(v).max() > 32000: raise ValueError('value out of range')
        if (np.abs(v - v[0]).max() <= 1): v = v[:1]
        d = np.diff(v, axis=0, prepend=0).T.ravel()
        big = np.abs(d) > 127
        self.lo.append(np.where(big, -128, d).astype(np.int8)); self.hi.append(d[big].astype(np.int16))
        self.a += len(d); self.b += int(big.sum())
        return len(v)

    def add(self, name, t, loop=True, extra=None, **info):
        q = cont(t.q)
        q *= np.where(q[0, :, 3] < 0, -1., 1.)[None, :, None]
        if loop: q[-1] = q[0] * np.where((q[-1] * q[0]).sum(-1, keepdims=True) < 0, -1., 1.)
        o = [self.a, self.b]
        mask = [self.track(t.r, PS) > 1]
        for b in range(NB): mask.append(self.track(q[:, b], QS) > 1)
        for c in range(t.h.shape[1]): mask.append(self.track(t.h[:, c:c + 1], HS) > 1)
        ex = np.zeros((len(t), 2)) if extra is None else extra
        for c in range(ex.shape[1]): mask.append(self.track(ex[:, c:c + 1], HS) > 1)
        bits = ''.join('1' if m else '0' for m in mask)
        self.meta['clips'][name] = dict(o=o, n=len(t), fps=round(t.fps, 4), loop=bool(loop), m=hex(int(bits[::-1], 2))[2:], **info)

    def save(self, path):
        pk = Pack(**self.meta)
        pk.add('lo', np.concatenate(self.lo), np.int8); pk.add('hi', np.concatenate(self.hi + [np.zeros(1, np.int16)]), np.int16)
        pk.save(path)
