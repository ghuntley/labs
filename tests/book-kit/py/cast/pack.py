"""Writes figure packs read by runtime/cast/pack.js."""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kitpack
from .skel import top4


def _planes(q, bits):
    """Delta along rows, zigzag, then byte planes: compresses well under zlib."""
    q = np.asarray(q, np.int64); q = q.reshape(len(q), -1)
    d = np.diff(q, axis=0, prepend=0)
    d = ((d + (1 << (bits - 1))) % (1 << bits)) - (1 << (bits - 1))
    z = ((d << 1) ^ (d >> 63)) & ((1 << bits) - 1)
    a = z.astype('<u2' if bits == 16 else '<u4').view(np.uint8).reshape(len(q), q.shape[1], bits // 8)
    return np.ascontiguousarray(a.transpose(2, 1, 0)).ravel()


def clean(o):
    return json.loads(json.dumps(o, default=lambda v: v.tolist() if hasattr(v, 'tolist') else float(v)))


class Writer:
    def __init__(self, **meta):
        self.pk = kitpack.Pack(kind='figure', v=1, parts=[], **meta)

    def q(self, name, a, bits=16, lo=None, hi=None, levels=None):
        a = np.asarray(a, float).reshape(len(a), -1)
        lo = a.min(0) if lo is None else np.broadcast_to(lo, a.shape[1:]).astype(float)
        hi = a.max(0) if hi is None else np.broadcast_to(hi, a.shape[1:]).astype(float)
        n = levels or (1 << bits) - 1; st = np.maximum(hi - lo, 1e-9) / n
        self.pk.add(name, _planes(np.round((np.clip(a, lo, hi) - lo) / st), bits))
        return dict(e='q', b=bits, k=a.shape[1], n=len(a), o=[float(x) for x in lo], s=[float(x) for x in st])

    def part(self, name, V, N, uv, T_lods, W, family='standard', params=None, attrs=None, morphs=None, regions=None, **extra):
        """T_lods: triangle lists. uv in glTF convention. attrs: {name: (n,k) in 0..1}.
        morphs: {name: (dpos, dnrm|None)}. regions: per-LOD list of [[region, start, count], ...] in indices."""
        p = name + '.'; nv = len(V); A = {}
        A['position'] = self.q(p + 'position', V)
        A['normal'] = self.q(p + 'normal', N, 16, -1, 1, 2046)
        if uv is not None: A['uv'] = self.q(p + 'uv', uv)
        i, w = top4(W); self.pk.add(p + 'skinIndex', i); self.pk.add(p + 'skinWeight', w)
        A['skinIndex'] = dict(e='raw'); A['skinWeight'] = dict(e='raw', norm=1)
        for k, a in (attrs or {}).items():
            a = np.asarray(a, float).reshape(nv, -1)
            if k in ('tangent',): A[k] = self.q(p + k, a, 16, -1, 1, 1022)
            else:
                self.pk.add(p + k, np.round(np.clip(a, 0, 1) * 255), 'u1'); A[k] = dict(e='raw', norm=1)
        idx = np.concatenate([t.ravel() for t in T_lods]).astype(np.int64)
        self.pk.add(p + 'index', _planes(idx, 32)); A['index'] = dict(e='i', n=len(idx))
        lods, o = [], 0
        for t in T_lods: lods.append([o, int(t.size)]); o += int(t.size)
        e = dict(name=name, family=family, params=params or {}, nv=nv, lods=lods, attrs=A, **extra)
        if regions is not None: e['regions'] = regions
        if morphs: e['morphs'] = self.morphs(p, morphs)
        self.pk.meta['parts'].append(e)
        return e

    def morphs(self, p, morphs, eps=1.5e-4, nq=127):
        names, table, I, D, Nn = [], [], [], [], []
        o = 0; hasn = any(n is not None for _, n in morphs.values())
        for k, (d, n) in morphs.items():
            idx = np.where(np.linalg.norm(d, axis=1) > eps)[0]
            if not len(idx): continue
            s = float(max(np.abs(d[idx]).max() / 127, 1e-5))
            I.append(idx); D.append(np.round(d[idx] / s))
            if hasn: Nn.append(np.round(np.round(np.clip(n[idx] if n is not None else np.zeros((len(idx), 3)), -1, 1) * nq) * 127 / nq))
            names.append(k); table.append([o, len(idx), s]); o += len(idx)
        if not names: return None
        self.pk.add(p + 'mi', _planes(np.concatenate(I), 32))
        self.pk.add(p + 'md', np.concatenate(D), 'i1')
        if hasn: self.pk.add(p + 'mn', np.concatenate(Nn), 'i1')
        return dict(names=names, table=table, n=o, normals=hasn)

    def save(self, path):
        self.pk.meta = clean(self.pk.meta)
        return self.pk.save(path)

    def bits(self, name, mask):
        self.pk.add(name, np.packbits(np.asarray(mask, bool), bitorder='little'), 'u1')

    def ref_part(self, name, V, N, ref, family, params, cut=None, keep=None, attrs=None, morphs=None, step=0.00012, **extra):
        """A part whose topology, weights and most morphs live in a shared rig pack.
        keep: mask over the rig's vertex prefix; cut: mask of removed triangles over the rig's triangles from ref['lod'] on."""
        p = name + '.'; nv = len(V); A = {}
        span = float(np.ptp(V, 0).max()) if nv else 1
        A['position'] = self.q(p + 'position', V, 16, levels=int(min(65535, max(255, span / step))))
        A['normal'] = self.q(p + 'normal', N, 16, -1, 1, 510)
        for k, a in (attrs or {}).items():
            self.pk.add(p + k, np.round(np.clip(np.asarray(a, float).reshape(nv, -1), 0, 1) * 255), 'u1'); A[k] = dict(e='raw', norm=1)
        ref = dict(ref)
        if cut is not None and cut.any():
            self.bits(p + 'cut', cut); self.bits(p + 'keep', keep); ref['cut'] = True
        e = dict(name=name, family=family, params=params or {}, nv=nv, attrs=A, ref=ref, **extra)
        if morphs: e['morphs'] = self.morphs(p, morphs)
        self.pk.meta['parts'].append(e)
        return e
