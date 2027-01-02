"""Geometry codec shared by every kit module. Decoded at runtime by runtime/core/geo.js.

    import kitgeo
    m = kitgeo.Mesh(pos, idx, nrm=nrm, uv=uv, material='brick_red')
    kitgeo.save(m, 'wall.bin', lods=3)          # quantised, meshopt-compressed, with LODs
    m = kitgeo.load('wall.bin')                 # reads compressed and plain interchange packs

    m = kitgeo.merge([a, b.transformed(M)])     # one mesh, one group per material
    desc = kitgeo.encode(pack, m, key='wall')   # several meshes inside one kitpack.Pack

Attributes follow CONTRACT.md: pos, nrm, uv, uv1, col, tan, mask, joints, weights.
Any other per-vertex array passed as a keyword is carried through under its own name.

Conventions: metres, +y up, counter-clockwise front faces, UVs with v = 0 at the top of the image.
`col` is linear RGBA. `tan` follows glTF: bitangent = cross(nrm, tan.xyz) * tan.w points up the image (-v).
`mask` is r edge wear, g cavity, b wetness or moss, a occlusion (255 = unoccluded).

meshoptimizer 1.3 is fetched and built once under $KIT_HOME/native on first use. Without a compiler
the codec falls back to a simpler delta encoding that both decoders read.
"""
import ctypes as C
import glob
import io
import json
import math
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import warnings

import numpy as np

if os.path.dirname(os.path.abspath(__file__)) not in sys.path:
    sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import kitpack  # noqa: E402

HOME = os.environ.get('KIT_HOME', '/tmp/kit')
MESHOPT_VERSION = '1.3'

KNOWN = {'pos': 3, 'nrm': 3, 'uv': 2, 'uv1': 2, 'col': 4, 'tan': 4, 'mask': 4, 'joints': 4, 'weights': 4}
BYTES = ('col', 'mask', 'joints', 'weights')
DEFAULTS = {'uv': (0, 0), 'uv1': (0, 0), 'col': (255, 255, 255, 255), 'tan': (1, 0, 0, 1), 'mask': (0, 0, 0, 255),
            'joints': (0, 0, 0, 0), 'weights': (255, 0, 0, 0), 'nrm': (0, 1, 0)}
RESERVED = {'kind', 'v', 'groups', 'lods', 'lodGroups', 'lodErr', 'bounds', 'sockets', 'codec', 'morphs', 'side'}

# simplification flags
LOCK_BORDER, SPARSE, ABSOLUTE, PRUNE, REGULARIZE, PERMISSIVE = 1, 2, 4, 8, 16, 32


# ------------------------------------------------------------------ native meshoptimizer
_lib = None
_tried = False


def _build_lib(out):
    cxx = shutil.which('g++') or shutil.which('c++') or shutil.which('clang++')
    if not cxx:
        raise RuntimeError('no C++ compiler')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with tempfile.TemporaryDirectory(dir=os.path.dirname(out)) as tmp:
        url = f'https://github.com/zeux/meshoptimizer/archive/refs/tags/v{MESHOPT_VERSION}.tar.gz'
        data = urllib.request.urlopen(url, timeout=120).read()
        with tarfile.open(fileobj=io.BytesIO(data)) as t:
            for mem in t.getmembers():
                parts = mem.name.split('/')
                if mem.isfile() and len(parts) == 3 and parts[1] == 'src' and parts[2].endswith(('.cpp', '.h')):
                    with open(os.path.join(tmp, parts[2]), 'wb') as f:
                        f.write(t.extractfile(mem).read())
        so = os.path.join(tmp, 'lib.so')
        subprocess.run([cxx, '-O2', '-shared', '-fPIC', *sorted(glob.glob(os.path.join(tmp, '*.cpp'))), '-o', so], check=True)
        os.replace(so, out)


def lib():
    """The meshoptimizer shared library, or None when it cannot be built."""
    global _lib, _tried
    if _tried:
        return _lib
    _tried = True
    if os.environ.get('KITGEO_NO_NATIVE'):
        return None
    out = os.path.join(HOME, 'native', f'libmeshopt-{MESHOPT_VERSION}.so')
    try:
        if not os.path.exists(out):
            _build_lib(out)
        L = C.CDLL(out)
    except Exception as e:  # noqa: BLE001
        warnings.warn(f'kitgeo: meshoptimizer unavailable ({e}); using the fallback encoding')
        return None
    P, S, F, U, I = C.c_void_p, C.c_size_t, C.c_float, C.c_uint, C.c_int
    sig = {
        'optimizeVertexCache': (None, [P, P, S, S]),
        'optimizeVertexFetchRemap': (S, [P, P, S, S]),
        'encodeIndexBuffer': (S, [P, S, P, S]), 'encodeIndexBufferBound': (S, [S, S]),
        'decodeIndexBuffer': (I, [P, S, S, P, S]),
        'encodeIndexSequence': (S, [P, S, P, S]), 'encodeIndexSequenceBound': (S, [S, S]),
        'decodeIndexSequence': (I, [P, S, S, P, S]),
        'encodeVertexBufferLevel': (S, [P, S, P, S, S, I, I]), 'encodeVertexBufferBound': (S, [S, S]),
        'decodeVertexBuffer': (I, [P, S, S, P, S]),
        'simplifyWithAttributes': (S, [P, P, S, P, S, S, P, S, P, S, P, S, F, U, P]),
        'simplifySloppy': (S, [P, P, S, P, S, S, P, S, F, P]),
        'simplifyScale': (F, [P, S, S]),
        'generateTangents': (None, [P, P, S, P, S, S, P, S, P, S, U]),
    }
    for k, (r, a) in sig.items():
        f = getattr(L, 'meshopt_' + k)
        f.restype, f.argtypes = r, a
    _lib = L
    return L


def _p(a):
    return None if a is None else a.ctypes.data


def _f32(a):
    return np.ascontiguousarray(a, np.float32)


def _u32(a):
    return np.ascontiguousarray(a, np.uint32)


# ------------------------------------------------------------------ helpers
def normalize(v):
    v = np.asarray(v, np.float64)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    out = v / np.maximum(n, 1e-20)
    return np.where(n > 1e-20, out, np.array([0., 1., 0.]) if v.shape[-1] == 3 else out)


def vertex_normals(pos, idx):
    """Area-weighted smooth normals."""
    pos = np.asarray(pos, np.float64)
    idx = np.asarray(idx, np.int64).reshape(-1, 3)
    a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
    fn = np.cross(b - a, c - a)
    n = np.zeros_like(pos)
    for k in range(3):
        for j in range(3):
            n[:, j] += np.bincount(idx[:, k], fn[:, j], len(pos))
    return normalize(n).astype(np.float32)


def _jsonable(o):
    if isinstance(o, dict):
        return {str(k): _jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_jsonable(v) for v in o]
    if isinstance(o, np.ndarray):
        return _jsonable(o.tolist())
    if isinstance(o, np.generic):
        return o.item()
    return o


def _material(m, params=None):
    """Normalise a material spec to (id, params)."""
    if m is None:
        return 'standard', dict(params or {})
    if isinstance(m, str):
        return m, dict(params or {})
    if isinstance(m, dict):
        d = dict(m)
        mid = d.pop('material', None) or d.pop('id', None) or d.pop('family', None) or 'standard'
        p = dict(d.pop('params', {}) or {})
        for k in ('start', 'count', 'lod'):
            d.pop(k, None)
        p.update(d)
        p.update(params or {})
        return mid, p
    mid, p = m[0], (m[1] if len(m) > 1 else {})
    return mid, {**(p or {}), **(params or {})}


def _mkey(mid, params):
    return mid + '|' + json.dumps(_jsonable(params), sort_keys=True)


def _attr(name, a, n):
    a = np.asarray(a)
    if name in KNOWN:
        k = KNOWN[name]
        if a.ndim == 1:
            a = a.reshape(n, -1) if n else a.reshape(0, k)
        if name == 'col' and a.shape[1] == 3:
            one = 255 if a.dtype.kind in 'ui' else 1.0
            a = np.c_[a, np.full(n, one, a.dtype)]
        if a.shape[1] != k:
            raise ValueError(f'{name}: expected {k} components, got {a.shape[1]}')
        if name in BYTES:
            if a.dtype.kind == 'f':
                if name == 'joints':
                    a = np.round(a)
                else:
                    if name == 'weights':
                        a = a / np.maximum(a.sum(1, keepdims=True), 1e-9)
                    a = np.round(np.clip(a, 0, 1) * 255)
                    if name == 'weights' and n:
                        # keep each vertex summing to exactly 255
                        j = a.argmax(1)
                        a[np.arange(n), j] += 255 - a.sum(1)
            if name == 'joints' and n and a.max() > 255:
                a = a.astype(np.uint16)
            else:
                a = np.clip(a, 0, 255).astype(np.uint8)
        else:
            a = a.astype(np.float32)
    else:
        if a.dtype == np.float64:
            a = a.astype(np.float32)
        elif a.dtype == bool:
            a = a.astype(np.uint8)
        elif a.dtype == np.int64:
            a = a.astype(np.int32)
        if a.ndim > 2:
            a = a.reshape(n, -1)
    if len(a) != n:
        raise ValueError(f'{name}: {len(a)} values for {n} vertices')
    return np.ascontiguousarray(a)


class Mesh:
    """An indexed triangle mesh.

    pos (n,3), idx (m,3) or flat (None = consecutive triangles), nrm (n,3) (computed when missing), uv (n,2).
    Materials, any of:
      material='brick_red', params={...}                 one material
      groups=[{'start','count','material','params'}]     ranges in idx (index units, as in the contract)
      mat=(m,) per-triangle index, materials=[id | (id, params) | {'material','params'}]
    lods: lower-detail index arrays over the same vertices. With several groups give lod_groups too,
          or let make_lods() / save(lods=N) build them.
    morphs: {name: (n,3) position deltas | {'pos': deltas, 'nrm': deltas}}
    Other keywords are extra per-vertex attributes.
    """

    def __init__(self, pos, idx=None, nrm=None, uv=None, *, material=None, params=None, groups=None, mat=None,
                 materials=None, lods=None, lod_groups=None, lod_err=None, sockets=None, meta=None, morphs=None,
                 extra=None, attrs=None, **more):
        pos = np.asarray(pos, np.float32).reshape(-1, 3)
        n = len(pos)
        self.a = {'pos': np.ascontiguousarray(pos)}
        idx = np.arange(n - n % 3) if idx is None else idx
        self.idx = np.asarray(idx, np.int64).reshape(-1, 3)
        if len(self.idx) and (self.idx.max() >= n or self.idx.min() < 0):
            raise ValueError('index out of range')
        self.a['nrm'] = vertex_normals(pos, self.idx) if nrm is None else _attr('nrm', nrm, n)
        if uv is not None:
            self.a['uv'] = _attr('uv', uv, n)
        for k, v in {**(extra or {}), **(attrs or {}), **more}.items():
            if v is not None:
                self.a[k] = _attr(k, v, n)
        self.sockets = dict(sockets or {})
        self.meta = dict(meta or {})
        self.morphs = {}
        for k, v in (morphs or {}).items():
            v = v if isinstance(v, dict) else {'pos': v}
            self.morphs[k] = {c: np.asarray(d, np.float32).reshape(n, 3) for c, d in v.items() if d is not None}
        # groups are kept as (material, params, triangle count) in order
        self.materials, self.counts = [], []
        if mat is not None:
            mat = np.asarray(mat, np.int64).ravel()
            order = np.argsort(mat, kind='stable')
            self.idx = self.idx[order]
            cnt = np.bincount(mat, minlength=len(materials))
            for i, c in enumerate(cnt):
                if c:
                    self.materials.append(_material(materials[i]))
                    self.counts.append(int(c))
        elif groups and any('lod' in g for g in groups):
            groups, ranges, lg = split_lods({'groups': groups}, self.idx.size)
            flat = self.idx.ravel()
            lods = [np.concatenate([flat[s:s + c] for s, c in row]) for row in lg[1:]]
            lod_groups = [[c // 3 for _, c in row] for row in lg[1:]]
        if mat is None and groups:
            parts = []
            for g in groups:
                s, c = int(g['start']) // 3, int(g['count']) // 3
                parts.append(self.idx[s:s + c])
                self.materials.append(_material(g))
                self.counts.append(c)
            self.idx = np.concatenate(parts) if parts else self.idx[:0]
        elif mat is None:
            self.materials, self.counts = [_material(material, params)], [len(self.idx)]
        self.lods, self.lod_counts, self.lod_err = [], [], list(lod_err or [])
        for i, l in enumerate(lods or []):
            l = np.asarray(l, np.int64).reshape(-1, 3)
            self.lods.append(l)
            if lod_groups is not None:
                self.lod_counts.append([int(c) for c in lod_groups[i]])
            elif len(self.counts) == 1:
                self.lod_counts.append([len(l)])
            else:
                self.lod_counts.append(self._infer(l))

    def _infer(self, l):
        """Assign lower-LOD triangles to groups by the vertices they use; reorders l in place."""
        owner = np.full(len(self), -1)
        for g, t in enumerate(self.split()):
            owner[t.ravel()] = g
        o = np.maximum(owner[l].max(1), 0) if len(l) else np.zeros(0, int)
        l[:] = l[np.argsort(o, kind='stable')]
        return [int(c) for c in np.bincount(o, minlength=len(self.counts))]

    # attribute access: m.pos, m.uv, m['wind']
    def __getattr__(self, k):
        a = self.__dict__.get('a')
        if a is not None and k in a:
            return a[k]
        if k in KNOWN:
            return None
        raise AttributeError(k)

    def __setattr__(self, k, v):
        a = self.__dict__.get('a')
        if a is not None and (k in KNOWN or k in a):
            if v is None:
                a.pop(k, None)
            else:
                a[k] = _attr(k, v, len(a['pos']) if k != 'pos' else len(np.asarray(v).reshape(-1, 3)))
        else:
            object.__setattr__(self, k, v)

    def __getitem__(self, k):
        return self.a[k]

    def __setitem__(self, k, v):
        self.a[k] = _attr(k, v, len(self))

    def __contains__(self, k):
        return k in self.a

    def __len__(self):
        return len(self.a['pos'])

    def __repr__(self):
        return f'<Mesh {len(self)} verts {len(self.idx)} tris {[m for m, _ in self.materials]} {list(self.a)}>'

    @property
    def tris(self):
        return len(self.idx)

    @property
    def bounds(self):
        p = self.a['pos']
        return (p.min(0), p.max(0)) if len(p) else (np.zeros(3), np.zeros(3))

    @property
    def groups(self):
        out, s = [], 0
        for (mid, p), c in zip(self.materials, self.counts):
            out.append({'start': s * 3, 'count': c * 3, 'material': mid, 'params': p})
            s += c
        return out

    def tri_mat(self):
        return np.repeat(np.arange(len(self.counts)), self.counts)

    def split(self, level=0):
        """Index array per group."""
        idx, cnt = (self.idx, self.counts) if level == 0 else (self.lods[level - 1], self.lod_counts[level - 1])
        return np.split(idx, np.cumsum(cnt)[:-1]) if cnt else []

    def areas(self):
        p = self.pos[self.idx].astype(np.float64)
        return 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)

    def copy(self):
        m = Mesh.__new__(Mesh)
        m.a = {k: v.copy() for k, v in self.a.items()}
        m.idx = self.idx.copy()
        m.materials = [(i, dict(p)) for i, p in self.materials]
        m.counts = list(self.counts)
        m.lods = [l.copy() for l in self.lods]
        m.lod_counts = [list(c) for c in self.lod_counts]
        m.lod_err = list(self.lod_err)
        m.sockets, m.meta = dict(self.sockets), dict(self.meta)
        m.morphs = {k: {c: d.copy() for c, d in v.items()} for k, v in self.morphs.items()}
        return m

    def remap(self, order, idx=None, counts=None):
        """Copy with vertices taken in `order`. idx defaults to the remapped original indices."""
        order = np.asarray(order, np.int64)
        m = self.copy()
        m.a = {k: v[order] for k, v in self.a.items()}
        m.morphs = {k: {c: d[order] for c, d in v.items()} for k, v in self.morphs.items()}
        inv = np.full(len(self), -1, np.int64)
        inv[order[::-1]] = np.arange(len(order))[::-1]
        m.idx = inv[self.idx] if idx is None else np.asarray(idx, np.int64).reshape(-1, 3)
        m.lods = [inv[l] for l in self.lods]
        if counts is not None:
            m.counts = list(counts)
            m.lods, m.lod_counts, m.lod_err = [], [], []
        return m

    def subset(self, keep):
        """Copy holding only the selected triangles (bool mask or indices), compacted, without LODs."""
        keep = np.asarray(keep)
        if keep.dtype != bool:
            b = np.zeros(len(self.idx), bool)
            b[keep] = True
            keep = b
        tm = self.tri_mat()[keep]
        idx = self.idx[keep]
        u, inv = np.unique(idx, return_inverse=True)
        cnt = np.bincount(tm, minlength=len(self.counts))
        m = self.remap(u, inv.reshape(-1, 3), [int(c) for c in cnt if c])
        m.materials = [mt for mt, c in zip(m.materials, cnt) if c]
        return m

    def transformed(self, M):
        """Copy moved by a 4x4 matrix (column vectors: M @ [x,y,z,1])."""
        M = np.asarray(M, np.float64)
        R, t = M[:3, :3], M[:3, 3]
        m = self.copy()
        m.a['pos'] = (self.pos @ R.T + t).astype(np.float32)
        N = np.linalg.inv(R)
        m.a['nrm'] = normalize(self.nrm @ N).astype(np.float32)
        flip = np.linalg.det(R) < 0
        if 'tan' in self.a:
            tg = self.tan.astype(np.float64)
            m.a['tan'] = np.c_[normalize(tg[:, :3] @ R.T), -tg[:, 3] if flip else tg[:, 3]].astype(np.float32)
        for v in m.morphs.values():
            if 'pos' in v:
                v['pos'] = (v['pos'] @ R.T).astype(np.float32)
            if 'nrm' in v:
                v['nrm'] = (v['nrm'] @ N).astype(np.float32)
        if flip:
            m.idx = m.idx[:, ::-1].copy()
            m.lods = [l[:, ::-1].copy() for l in m.lods]
        for k, s in self.sockets.items():
            if isinstance(s, dict) and 'pos' in s:
                m.sockets[k] = {**s, 'pos': (R @ np.asarray(s['pos'], float) + t).tolist()}
            elif not isinstance(s, dict):
                m.sockets[k] = (R @ np.asarray(s[:3], float) + t).tolist() + list(s[3:])
        return m


def as_mesh(m):
    if isinstance(m, Mesh):
        return m
    if isinstance(m, dict):
        return Mesh(**m)
    if isinstance(m, (list, tuple)):
        return merge(m)
    raise TypeError(f'not a mesh: {type(m)}')


def merge(meshes, weld_groups=True):
    """Concatenate meshes. Groups with the same material and params join. Missing attributes get defaults."""
    meshes = [as_mesh(m) for m in meshes]
    meshes = [m for m in meshes if len(m.idx)]
    if not meshes:
        return Mesh(np.zeros((0, 3)))
    names = []
    for m in meshes:
        names += [k for k in m.a if k not in names]
    out = Mesh.__new__(Mesh)
    out.a = {}
    for k in names:
        ref = next(m.a[k] for m in meshes if k in m.a)
        fill = np.asarray(DEFAULTS.get(k, np.zeros(ref.shape[1:])), ref.dtype)
        out.a[k] = np.concatenate([m.a[k] if k in m.a else np.broadcast_to(fill, (len(m),) + ref.shape[1:]) for m in meshes])
    out.morphs = {}
    for name in dict.fromkeys(k for m in meshes for k in m.morphs):
        chans = dict.fromkeys(c for m in meshes for c in m.morphs.get(name, {}))
        out.morphs[name] = {c: np.concatenate([m.morphs.get(name, {}).get(c, np.zeros((len(m), 3), np.float32)) for m in meshes]) for c in chans}
    table, buckets = {}, []
    off = 0
    nlev = min(len(m.lods) for m in meshes)
    for m in meshes:
        for g, (mid, p) in enumerate(m.materials):
            key = _mkey(mid, p) if weld_groups else len(buckets)
            if key not in table:
                table[key] = len(buckets)
                buckets.append(((mid, dict(p)), [[] for _ in range(nlev + 1)]))
            for lev in range(nlev + 1):
                buckets[table[key]][1][lev].append(m.split(lev)[g] + off)
        off += len(m)
    out.materials = [b[0] for b in buckets]
    lev = [[np.concatenate(b[1][i]) for b in buckets] for i in range(nlev + 1)]
    out.idx, out.counts = np.concatenate(lev[0]), [len(x) for x in lev[0]]
    out.lods = [np.concatenate(l) for l in lev[1:]]
    out.lod_counts = [[len(x) for x in l] for l in lev[1:]]
    out.lod_err = [max(m.lod_err[i] for m in meshes) for i in range(nlev)] if all(len(m.lod_err) >= nlev for m in meshes) else []
    out.sockets = {k: v for m in meshes for k, v in m.sockets.items()}
    out.meta = dict(meshes[0].meta)
    return out


# ------------------------------------------------------------------ processing
def weld(mesh, tol=0.0):
    """Merge vertices whose attributes are identical (positions within tol when given)."""
    cols = []
    for k, v in mesh.a.items():
        v = v.reshape(len(mesh), -1)
        if v.dtype.kind == 'f':
            q = tol if (k == 'pos' and tol) else (1e-5 if not tol else max(tol, 1e-4))
            v = np.round(v.astype(np.float64) / q).astype(np.int64)
        cols.append(v.astype(np.int64))
    for mo in mesh.morphs.values():
        cols += [np.round(d * 1e5).astype(np.int64) for d in mo.values()]
    key = np.ascontiguousarray(np.concatenate(cols, 1))
    _, first, inv = np.unique(key.view([('', key.dtype)] * key.shape[1]).ravel(), return_index=True, return_inverse=True)
    inv = inv.ravel()
    m = mesh.remap(first, inv[mesh.idx])
    m.lods = [inv[l] for l in mesh.lods]
    return m


def tangents(mesh):
    """Adds glTF-style tangents (bitangent up the image). Returns the same mesh."""
    if mesh.uv is None or not len(mesh.idx):
        return mesh
    P, N, UV, I = _f32(mesh.pos), _f32(normalize(mesh.nrm)), _f32(mesh.uv), _u32(mesh.idx)
    UV2 = _f32(np.c_[UV[:, 0], -UV[:, 1]])
    T = np.zeros((len(P), 4), np.float32)
    L = lib()
    if L:
        out = np.zeros((I.size, 4), np.float32)
        L.meshopt_generateTangents(_p(out), _p(I), I.size, _p(P), len(P), 12, _p(N), 12, _p(UV2), 8, 1)
        T[I.ravel()] = out
    else:
        a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
        d1, d2 = UV2[I[:, 1]] - UV2[I[:, 0]], UV2[I[:, 2]] - UV2[I[:, 0]]
        det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
        s = np.where(det < 0, -1., 1.)[:, None]
        t = ((b - a) * d2[:, 1:] - (c - a) * d1[:, 1:]) * s
        bt = ((c - a) * d1[:, :1] - (b - a) * d2[:, :1]) * s
        acc, accb = np.zeros_like(P), np.zeros_like(P)
        for k in range(3):
            np.add.at(acc, I[:, k], t)
            np.add.at(accb, I[:, k], bt)
        acc = normalize(acc - N * (acc * N).sum(1, keepdims=True))
        T[:, :3] = acc
        T[:, 3] = np.where((np.cross(N, acc) * accb).sum(1) < 0, -1, 1)
    T[T[:, 3] == 0] = (1, 0, 0, 1)
    mesh.a['tan'] = T
    return mesh


def simplify(mesh, target, idx=None, err=0.05, flags=0, lock=None, weights=None):
    """Reduce to about `target` triangles. Returns (idx, absolute error in metres).
    err is relative to the mesh size unless flags & ABSOLUTE. lock: bool per vertex to pin."""
    idx = mesh.idx if idx is None else idx
    I = _u32(idx).ravel()
    if len(I) // 3 <= target:
        return I.reshape(-1, 3).astype(np.int64), 0.0
    L = lib()
    if not L:
        return _cluster(mesh.pos, I.reshape(-1, 3), target)
    P = _f32(mesh.pos)
    w = {'nrm': 0.5, 'uv': 1.0, 'uv1': 4.0, 'col': 0.5, **(weights or {})}
    cols, ws = [], []
    for k, wt in w.items():
        if k in mesh.a and wt > 0:
            v = mesh.a[k].reshape(len(mesh), -1).astype(np.float32)
            if mesh.a[k].dtype == np.uint8:
                v = v / 255
            cols.append(v)
            ws += [wt] * v.shape[1]
    A = _f32(np.concatenate(cols, 1)) if cols else np.zeros((len(P), 1), np.float32)
    W = _f32(ws or [0.0])
    lk = None if lock is None else np.ascontiguousarray(lock, np.uint8)
    out, e = np.zeros_like(I), C.c_float()
    n = L.meshopt_simplifyWithAttributes(_p(out), _p(I), len(I), _p(P), len(P), 12, _p(A), A.shape[1] * 4, _p(W), A.shape[1],
                                         _p(lk), max(1, int(target)) * 3, err, flags, C.byref(e))
    scale = 1.0 if flags & ABSOLUTE else L.meshopt_simplifyScale(_p(P), len(P), 12)
    return out[:n].reshape(-1, 3).astype(np.int64), e.value * scale


def simplify_sloppy(mesh, target, idx=None, err=0.2):
    I = _u32(mesh.idx if idx is None else idx).ravel()
    L = lib()
    if not L:
        return _cluster(mesh.pos, I.reshape(-1, 3), target)
    P = _f32(mesh.pos)
    out, e = np.zeros_like(I), C.c_float()
    n = L.meshopt_simplifySloppy(_p(out), _p(I), len(I), _p(P), len(P), 12, None, max(1, int(target)) * 3, err, C.byref(e))
    return out[:n].reshape(-1, 3).astype(np.int64), e.value * L.meshopt_simplifyScale(_p(P), len(P), 12)


def _cluster(pos, I, target):
    """Vertex clustering, used only without meshoptimizer."""
    lo, hi = pos.min(0), pos.max(0)
    size = float((hi - lo).max()) or 1.0
    cells = max(2, int(math.sqrt(target) * 1.5))
    while True:
        q = np.floor((pos - lo) / size * cells).astype(np.int64)
        _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
        J = first[inv.ravel()][I]
        J = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2])]
        if len(J) <= target * 1.2 or cells <= 2:
            return J.astype(np.int64), size / cells
        cells = int(cells * 0.8)


def make_lods(mesh, ratios=(0.5, 0.25, 0.1), err=(0.02, 0.05, 0.12), min_tris=64, flags=0, sloppy=False):
    """Fill mesh.lods with simplified index arrays that share vertices. Stops when a level saves under 15%."""
    if isinstance(ratios, int):
        ratios = [0.5 ** (i + 1) for i in range(ratios)]
    errs = [err] * len(ratios) if np.isscalar(err) else list(err) + [err[-1] * 2 ** (i + 1) for i in range(len(ratios))]
    mesh.lods, mesh.lod_counts, mesh.lod_err = [], [], []
    base = mesh.split()
    prev, last = base, len(mesh.idx)
    # pin vertices shared between groups so seams between materials stay closed
    lock = None
    if len(base) > 1:
        seen = np.zeros(len(mesh), np.int32)
        for t in base:
            seen[np.unique(t)] += 1
        lock = (seen > 1).astype(np.uint8) if (seen > 1).any() else None
    for r, e in zip(ratios, errs):
        if last <= min_tris:
            break
        parts, worst = [], 0.0
        for t0, t in zip(base, prev):
            goal = max(4, int(len(t0) * r))
            if len(t) <= max(goal, 12):
                parts.append(t)
                continue
            s, se = simplify(mesh, goal, t, e, flags | (PRUNE if r <= 0.25 else 0), lock)
            if len(s) > goal * 1.5:
                s2, se2 = simplify(mesh, goal, t, e, flags | PERMISSIVE | PRUNE, lock)
                if 0 < len(s2) < len(s):
                    s, se = s2, se2
            if sloppy and len(s) > goal * 1.5:
                s2, se2 = simplify_sloppy(mesh, goal, t0, e * 2)
                if 0 < len(s2) < len(s):
                    s, se = s2, se2
            parts.append(s if len(s) else t)
            worst = max(worst, se)
        total = sum(len(p) for p in parts)
        if total > last * 0.85:
            continue
        mesh.lods.append(np.concatenate(parts))
        mesh.lod_counts.append([len(p) for p in parts])
        mesh.lod_err.append(float(f'{worst:.4g}'))
        prev, last = parts, total
    return mesh


def optimize(mesh):
    """Reorder triangles and vertices for the GPU cache and for compression. Returns (mesh, order)."""
    L = lib()
    n = len(mesh)
    levels = []
    for lev in range(len(mesh.lods) + 1):
        parts = []
        for t in mesh.split(lev):
            I = _u32(t).ravel()
            if L and len(I):
                o = np.zeros_like(I)
                L.meshopt_optimizeVertexCache(_p(o), _p(I), len(I), n)
                I = o
            parts.append(I.reshape(-1, 3))
        levels.append(np.concatenate(parts) if parts else np.zeros((0, 3), np.uint32))
    allidx = _u32(np.concatenate(levels)).ravel()
    if L and len(allidx):
        rm = np.zeros(n, np.uint32)
        k = L.meshopt_optimizeVertexFetchRemap(_p(rm), _p(allidx), len(allidx), n)
        order = np.zeros(k, np.int64)
        ok = rm != 0xffffffff
        order[rm[ok]] = np.nonzero(ok)[0]
    else:
        _, first = np.unique(allidx, return_index=True)
        order = allidx[np.sort(first)].astype(np.int64)
    inv = np.zeros(n, np.int64)
    inv[order] = np.arange(len(order))
    m = mesh.remap(order, inv[levels[0]])
    m.lods = [inv[l] for l in levels[1:]]
    return m, order


# ------------------------------------------------------------------ streams
_T = {'u8': np.uint8, 'i8': np.int8, 'u16': np.uint16, 'i16': np.int16, 'u32': np.uint32, 'i32': np.int32, 'f32': np.float32}
_TN = {np.dtype(v).name: k for k, v in _T.items()}


def _delta_enc(q):
    """Planar zigzag deltas: for each component, each byte plane in turn."""
    n, k = q.shape
    size = q.dtype.itemsize
    ut = {1: np.uint8, 2: np.uint16, 4: np.uint32}[size]
    u = np.ascontiguousarray(q).view(ut).astype(np.int64)
    d = np.diff(u, axis=0, prepend=np.zeros((1, k), np.int64))
    bits = size * 8
    d = ((d + (1 << (bits - 1))) % (1 << bits)) - (1 << (bits - 1))
    z = (((d << 1) ^ (d >> 63)) & ((1 << bits) - 1)).astype(ut)
    return np.ascontiguousarray(z.T).view(np.uint8).reshape(k, n, size).transpose(0, 2, 1).tobytes()


def _delta_dec(b, n, k, dt):
    size = np.dtype(dt).itemsize
    ut = {1: np.uint8, 2: np.uint16, 4: np.uint32}[size]
    z = np.frombuffer(b, np.uint8).reshape(k, size, n).transpose(0, 2, 1).copy().view(ut).reshape(k, n).astype(np.int64)
    d = (z >> 1) ^ -(z & 1)
    u = (np.cumsum(d, axis=1) % (1 << (size * 8))).astype(ut)
    return np.ascontiguousarray(u.T).view(dt).reshape(n, k)


class _Buf:
    def __init__(self):
        self.b = bytearray()

    def put(self, data):
        o = len(self.b)
        self.b += data
        return o, len(data)

    def verts(self, q):
        """Store an (n,k) array of a pack type. Returns a stream descriptor."""
        q = np.ascontiguousarray(q)
        n, k = q.shape
        d = {'k': k, 't': _TN[q.dtype.name]}
        if n and (q == q[0]).all():
            d.update(e='c', c=[v.item() for v in q[0]])
            return d
        size = q.dtype.itemsize * k
        stride = (size + 3) // 4 * 4
        L = lib()
        if n == 0:
            d.update(e='r', o=len(self.b), l=0)
        elif L and stride <= 256:
            raw = np.zeros((n, stride), np.uint8)
            raw[:, :size] = q.view(np.uint8).reshape(n, size)
            out = np.zeros(L.meshopt_encodeVertexBufferBound(n, stride), np.uint8)
            ln = L.meshopt_encodeVertexBufferLevel(_p(out), len(out), _p(raw), n, stride, 3, 1)
            o, l = self.put(out[:ln].tobytes())
            d.update(e='m', o=o, l=l)
        else:
            o, l = self.put(_delta_enc(q))
            d.update(e='d', o=o, l=l)
        return d

    def index(self, I, nv, exact=False):
        I = _u32(I).ravel()
        L = lib()
        if not len(I):
            return {'e': 'r', 'o': len(self.b), 'l': 0}
        if L:
            enc, bound, e = (L.meshopt_encodeIndexSequence, L.meshopt_encodeIndexSequenceBound, 's') if exact else \
                (L.meshopt_encodeIndexBuffer, L.meshopt_encodeIndexBufferBound, 't')
            out = np.zeros(bound(len(I), max(nv, int(I.max()) + 1)), np.uint8)
            ln = enc(_p(out), len(out), _p(I), len(I))
            o, l = self.put(out[:ln].tobytes())
            return {'e': e, 'o': o, 'l': l}
        o, l = self.put(_delta_enc(I.reshape(-1, 1)))
        return {'e': 'd', 'o': o, 'l': l}


def _read_verts(buf, d, n):
    dt, k = _T[d['t']], d['k']
    if d['e'] == 'c':
        return np.tile(np.array(d['c'], dt), (n, 1))
    b = buf[d['o']:d['o'] + d['l']]
    if d['e'] == 'r':
        return np.frombuffer(b, dt).reshape(n, k).copy()
    if d['e'] == 'd':
        return _delta_dec(b, n, k, dt)
    L = lib()
    if not L:
        raise RuntimeError('kitgeo: reading this mesh needs meshoptimizer (a C++ compiler and network on first use)')
    size = np.dtype(dt).itemsize * k
    stride = (size + 3) // 4 * 4
    src, out = np.frombuffer(b, np.uint8).copy(), np.zeros((n, stride), np.uint8)
    if L.meshopt_decodeVertexBuffer(_p(out), n, stride, _p(src), len(src)):
        raise ValueError('corrupt vertex stream')
    return np.ascontiguousarray(out[:, :size]).view(dt).reshape(n, k)


def _read_index(buf, d, n):
    b = buf[d['o']:d['o'] + d['l']]
    if d['e'] == 'r':
        return np.frombuffer(b, np.uint32).astype(np.int64)
    if d['e'] == 'd':
        return _delta_dec(b, n, 1, np.uint32).ravel().astype(np.int64)
    L = lib()
    if not L:
        raise RuntimeError('kitgeo: reading this mesh needs meshoptimizer')
    src, out = np.frombuffer(b, np.uint8).copy(), np.zeros(n, np.uint32)
    f = L.meshopt_decodeIndexBuffer if d['e'] == 't' else L.meshopt_decodeIndexSequence
    if f(_p(out), n, 4, _p(src), len(src)):
        raise ValueError('corrupt index stream')
    return out.astype(np.int64)


# ------------------------------------------------------------------ quantisation
def _oct(v, one):
    v = np.asarray(v, np.float64)
    v = v / np.maximum(np.abs(v).sum(1, keepdims=True), 1e-20)
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    ox = np.where(z < 0, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    oy = np.where(z < 0, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.round(np.c_[ox, oy] * one).astype(np.int16)


def _unoct(q, one):
    x, y = q[:, 0] / one, q[:, 1] / one
    z = 1 - np.abs(x) - np.abs(y)
    t = np.maximum(-z, 0)
    x = x - np.where(x >= 0, t, -t)
    y = y - np.where(y >= 0, t, -t)
    return normalize(np.c_[x, y, z]).astype(np.float32)


def _grid(v, step):
    """Snap to a global grid of `step`, so that separately encoded meshes meet without cracks."""
    v = np.asarray(v, np.float64)
    q = np.round(v / step).astype(np.int64)
    lo = q.min(0) if len(q) else np.zeros(v.shape[1], np.int64)
    q = q - lo
    top = q.max() if len(q) else 0
    dt = np.uint16 if top <= 65535 else np.uint32
    return q.astype(dt), {'b': [float(x * step) for x in lo], 's': float(step)}


def _range(v, bits=16):
    v = np.asarray(v, np.float64)
    if not len(v):
        return np.zeros(v.shape, np.uint16), {'b': [0.0] * v.shape[1], 's': [1.0] * v.shape[1]}
    lo, hi = v.min(0), v.max(0)
    top = (1 << bits) - 1
    s = np.where(hi > lo, (hi - lo) / top, 1.0)
    q = np.round((v - lo) / s)
    return q.astype(np.uint8 if bits <= 8 else np.uint16 if bits <= 16 else np.uint32), {'b': lo.tolist(), 's': s.tolist()}


def _pow2(x):
    return 2.0 ** math.ceil(math.log2(max(x, 1e-12)))


def _quant(name, v, o):
    """-> (stored array, descriptor extras)"""
    n = len(v)
    v2 = v.reshape(n, -1) if n else v.reshape(0, v.shape[1] if v.ndim > 1 else 1)
    if name in o['exact'] or o['lossless']:
        return v2, {}
    if name == 'pos':
        ext = float(np.ptp(v2, 0).max()) if n else 1.0
        step = o['precision']
        if step is None:
            # 14 bits across the mesh, between 1/64 mm and 1/2 mm; larger meshes keep 1/2 mm in 32 bits
            step = min(max(_pow2(ext / 16384), 2.0 ** -16), 2.0 ** -11)
        return _grid(v2, step)
    if name == 'nrm':
        one = (1 << (o['nbits'] - 1)) - 1
        return _oct(v2, one), {'f': 'oct', 's': one}
    if name == 'tan':
        one = (1 << (min(o['nbits'], 10) - 1)) - 1
        return np.c_[_oct(v2[:, :3], one), np.where(v2[:, 3] < 0, -1, 1)].astype(np.int16), {'f': 'tan', 's': one}
    if name == 'uv1':
        return _range(v2, 16)
    if name == 'uv':
        if not n:
            return _range(v2)
        lo, hi = v2.min(0), v2.max(0)
        if lo.min() >= -1e-4 and hi.max() <= 1 + 1e-4:
            return np.round(np.clip(v2, 0, 1) * 65535).astype(np.uint16), {'b': 0.0, 's': 1 / 65535}
        # tiled or metric UVs: 1/2048 of a unit, coarser only for enormous ranges
        return _grid(v2, o['uv_step'] or max(2.0 ** -11, _pow2(float((hi - lo).max()) / 2 ** 22)))
    if v2.dtype.kind == 'f':
        return _range(v2, o['bits'].get(name, 16))
    return v2, {}


def _dequant(q, d):
    f = d.get('f')
    if f == 'oct':
        return _unoct(q.astype(np.float64), d['s'])
    if f == 'tan':
        return np.c_[_unoct(q[:, :2].astype(np.float64), d['s']), q[:, 2]].astype(np.float32)
    if 's' in d:
        return (np.asarray(d['b']) + q.astype(np.float64) * np.asarray(d['s'])).astype(np.float32)
    return q


# ------------------------------------------------------------------ encode / decode
def _layout(mesh):
    """Index buffer holding every level, and the ranges that describe it."""
    idx = [mesh.idx] + mesh.lods
    lods, lg, s = [], [], 0
    for I, cnt in zip(idx, [mesh.counts] + mesh.lod_counts):
        lods.append([s, len(I) * 3])
        r, t = [], s
        for c in cnt:
            r.append([t, c * 3])
            t += c * 3
        lg.append(r)
        s += len(I) * 3
    lo, hi = mesh.bounds
    meta = dict(mesh.meta)
    meta.update(kind='mesh', v=2, groups=mesh.groups, lods=lods, bounds=[float(f'{x:.6g}') for x in (*lo, *hi)])
    if mesh.lods and len(mesh.counts) > 1:
        meta['lodGroups'] = lg
    if mesh.lod_err:
        meta['lodErr'] = [0.0] + list(mesh.lod_err)
    if mesh.sockets:
        meta['sockets'] = mesh.sockets
    return _jsonable(meta), np.concatenate(idx)


def _prepare(mesh, lods):
    mesh = as_mesh(mesh)
    if lods and not mesh.lods:
        mesh = make_lods(mesh.copy(), lods)
    return mesh


def encode(pack, mesh, key=None, *, lods=None, precision=None, uv_step=None, normal_bits=12, keep_order=False,
           exact=(), bits=None, lossless=False, normalized=(), info=None):
    """Write `mesh` into a kitpack.Pack and return its descriptor.

    key=None stores the descriptor in pack.meta. With a key, the caller stores the returned dict
    anywhere in pack.meta and the runtime reads it with loadGeometry(pack, {mesh: desc}).
    lods: int or ratios, generated when the mesh has none. precision: position step in metres.
    keep_order: leave vertex and index order untouched. exact: attributes kept as float32.
    bits: {attr: n} for extra float attributes. lossless: no quantisation at all.
    normalized: extra integer attributes the runtime should expose as 0..1 (or -1..1).
    info: optional dict that receives 'order' (new vertex i came from order[i]).
    """
    mesh = _prepare(mesh, lods)
    order = np.arange(len(mesh))
    if not keep_order and len(mesh.idx):
        mesh, order = optimize(mesh)
    if info is not None:
        info['order'], info['mesh'] = order, mesh
    meta, idx = _layout(mesh)
    o = dict(precision=precision, uv_step=uv_step, nbits=normal_bits, exact=set(exact), bits=bits or {}, lossless=lossless)
    buf = _Buf()
    attrs = {}
    for k, v in mesh.a.items():
        q, extra = _quant(k, v, o)
        d = buf.verts(q)
        d.update(extra)
        if v.ndim == 1:
            d['one'] = 1
        if k in normalized:
            d['nz'] = 1
        attrs[k] = d
    codec = {'n': len(mesh), 'ni': int(idx.size), 'buf': 'codec' if key is None else f'codec.{key}', 'a': attrs,
             'i': buf.index(idx, len(mesh), exact=keep_order)}
    if mesh.morphs:
        codec['m'] = []
        for name, ch in mesh.morphs.items():
            mag = np.zeros(len(mesh))
            for c, dlt in ch.items():
                mag = np.maximum(mag, np.abs(dlt).max(1) * (1 if c == 'pos' else 0.01))
            peak = mag.max() if len(mag) else 0
            sel = np.nonzero(mag > max(peak / 2000, 1e-7))[0]
            rec = {'name': name, 'n': len(sel)}
            if len(sel) < len(mesh):
                rec['i'] = buf.index(sel, len(mesh), exact=True)
            for c, dlt in ch.items():
                q, extra = _range(dlt[sel], 12 if c == 'pos' else 8)
                rec[c] = {**buf.verts(q), **extra}
            codec['m'].append(rec)
    pack.add(codec['buf'], np.frombuffer(bytes(buf.b), np.uint8))
    meta['codec'] = codec
    if key is None:
        pack.meta.update(meta)
    return meta


def encode_raw(pack, mesh, lods=None):
    """The plain interchange layout from CONTRACT.md."""
    mesh = _prepare(mesh, lods)
    meta, idx = _layout(mesh)
    meta['v'] = 1
    for k, v in mesh.a.items():
        pack.add(k, v)
    pack.add('idx', idx.ravel().astype(np.uint32))
    if mesh.morphs:
        meta['morphs'] = list(mesh.morphs)
        for name, ch in mesh.morphs.items():
            for c, d in ch.items():
                pack.add(f'morph.{c}.{name}', d.astype(np.float32))
    pack.meta.update(meta)
    return meta


def save(mesh, path, *, raw=False, arrays=None, **opts):
    """Save one mesh to a .bin and return its size in bytes. Arguments may come in either order.
    raw=True writes the plain interchange layout. arrays: extra side arrays {name: ndarray} (use keep_order=True
    if they are per vertex). Other options go to encode()."""
    if isinstance(mesh, (str, os.PathLike)):
        mesh, path = path, mesh
    pack = kitpack.Pack()
    if raw:
        encode_raw(pack, mesh, opts.get('lods'))
        if arrays:
            pack.meta['side'] = list(arrays)
    else:
        encode(pack, mesh, **opts)
    for k, v in (arrays or {}).items():
        pack.add(k, v)
    return pack.save(str(path))


def decode(meta, arrays, desc=None):
    """Rebuild a Mesh from a loaded pack. desc selects a mesh embedded with encode(key=...)."""
    d = meta if desc is None else (meta['meshes'][desc] if isinstance(desc, str) else desc)
    morphs = {}
    if 'codec' in d:
        c = d['codec']
        buf = arrays[c['buf']].tobytes()
        attrs = {}
        for k, s in c['a'].items():
            v = _dequant(_read_verts(buf, s, c['n']), s)
            attrs[k] = v.ravel() if s.get('one') else v
        idx = _read_index(buf, c['i'], c['ni'])
        for r in c.get('m', []):
            sel = _read_index(buf, r['i'], r['n']) if 'i' in r else np.arange(c['n'])
            morphs[r['name']] = {}
            for ch in ('pos', 'nrm'):
                if ch in r:
                    full = np.zeros((c['n'], 3), np.float32)
                    full[sel] = _dequant(_read_verts(buf, r[ch], r['n']), r[ch])
                    morphs[r['name']][ch] = full
    else:
        attrs = {k: v for k, v in arrays.items() if k != 'idx' and not k.startswith('morph.')}
        n = len(attrs['pos']) // (3 if attrs['pos'].ndim == 1 else 1)
        attrs = {k: v for k, v in attrs.items() if k in KNOWN or (len(v) == n and (v.ndim == 1 or v.shape[1] <= 4) and k not in d.get('side', ()))}
        idx = arrays['idx'].astype(np.int64) if 'idx' in arrays else np.arange(n)
        for name in d.get('morphs', []):
            morphs[name] = {ch: arrays[f'morph.{ch}.{name}'] for ch in ('pos', 'nrm') if f'morph.{ch}.{name}' in arrays}
    groups, lods, lg = split_lods(d, len(idx))
    pos = attrs.pop('pos')
    m = Mesh(pos, idx, groups=groups, sockets=d.get('sockets'), morphs=morphs,
             meta={k: v for k, v in d.items() if k not in RESERVED}, extra=attrs,
             lods=[idx[s:s + c] for s, c in lods[1:]],
             lod_groups=[[c // 3 for _, c in g] for g in lg[1:]] if lg else None,
             lod_err=(d.get('lodErr') or [])[1:])
    if lg and len(lods) > 1:
        m.lods = [np.concatenate([idx[s:s + c] for s, c in g]).reshape(-1, 3) for g in lg[1:]]
    return m


def split_lods(d, total):
    """Normalise groups and lods so that lods[0] is full detail."""
    groups = [dict(g) for g in d.get('groups') or []]
    lods = [list(l) for l in d.get('lods') or []]
    if any('lod' in g for g in groups) or (len(lods) > 1 and lods[0][0] == 0 and not d.get('lodGroups')
                                           and any(g['start'] >= lods[0][1] for g in groups)):
        # groups tagged per level (build, beasts): fold them onto the materials of level 0
        def level(g):
            if 'lod' in g:
                return int(g['lod'])
            return next((i for i, (s, c) in enumerate(lods) if s <= g['start'] < s + c), 0)
        nlev = max([len(lods)] + [level(g) + 1 for g in groups])
        base = [g for g in groups if level(g) == 0]
        keys = [_mkey(*_material(g)) for g in base]
        lg, out = [[[g['start'], g['count']] for g in base]], []
        for i in range(nlev):
            gs = [g for g in groups if level(g) == i]
            if i < len(lods):
                out.append(lods[i])
            else:
                s0 = min((g['start'] for g in gs), default=0)
                out.append([s0, max((g['start'] + g['count'] for g in gs), default=s0) - s0])
            if i:
                row, used = [[out[i][0], 0] for _ in base], set()
                for j, g in enumerate(gs):
                    k = _mkey(*_material(g))
                    slot = next((q for q, kk in enumerate(keys) if kk == k and q not in used), j if j < len(base) and j not in used else None)
                    if slot is not None:
                        used.add(slot)
                        row[slot] = [g['start'], g['count']]
                lg.append(row)
        return base, out, lg
    end = max((g['start'] + g['count'] for g in groups), default=0)
    if not lods:
        lods = [[0, end or total]]
    elif groups and lods[0][0] >= end and end > 0:
        lods.insert(0, [0, end])   # a list that holds only the lower levels
    if not groups:
        groups = [{'start': lods[0][0], 'count': lods[0][1], 'material': 'standard', 'params': {}}]
    lg = d.get('lodGroups')
    if lg and len(lg) == len(lods) - 1:
        lg = [[[g['start'], g['count']] for g in groups]] + list(lg)
    return groups, lods, lg


def load(path, desc=None):
    meta, arrays = kitpack.load(str(path))
    return decode(meta, arrays, desc)


if __name__ == '__main__':
    # python kitgeo.py in.bin [out.bin] [lods]   inspect or recompress
    if len(sys.argv) < 2:
        print(lib() is not None and 'meshoptimizer ready' or 'fallback codec')
        sys.exit(0)
    src = load(sys.argv[1])
    print(src, 'lods', [len(l) for l in src.lods], 'bounds', [b.round(3).tolist() for b in src.bounds])
    if len(sys.argv) > 2:
        print(save(src, sys.argv[2], lods=int(sys.argv[3]) if len(sys.argv) > 3 else None), 'bytes')
