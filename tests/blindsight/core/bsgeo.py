"""Shared mesh and set writer for the overhaul. Read by games/blindsight/js/gfx/core/geo.js and set.js.
See tests/blindsight/CONTRACT.md.

    import sys; sys.path.insert(0, '<repo>/tests/blindsight/core')
    import bsgeo
"""
import os, sys, json, math, copy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'art'))
import numpy as np
from pack import Pack, OUT, WORK, save_img  # noqa: F401

ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
U8 = {'col', 'mask', 'weights'}


def load(path):
    """Reads a pack back as (meta, {name: array})."""
    import gzip, struct
    if not os.path.isabs(path) and not os.path.exists(path): path = os.path.join(OUT, path)
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]; head = json.loads(raw[8:8 + n])
    T = {'f32': '<f4', 'i16': '<i2', 'u16': '<u2', 'u8': 'u1', 'i8': 'i1', 'u32': '<u4'}
    v = {k: np.frombuffer(raw, T[t], c, 8 + n + o) for k, (t, o, c) in head['views'].items()}
    for k, s in head.get('scale', {}).items(): v[k] = v[k] * s
    return head, v


def normals(pos, idx):
    fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); n = np.zeros_like(pos, dtype=float)
    for i in range(3): np.add.at(n, idx[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


class Mesh:
    """pos (n,3), idx (m,3). Attributes by keyword: nrm, uv, uv1, tan, col (linear rgba 0..1), mask (wear, cavity, wet, ao),
    joints, weights, or any extra float attribute. `mat` gives a material index per triangle into `materials`."""
    def __init__(s, pos, idx, material='standard', params=None, mat=None, materials=None, sockets=None, meta=None, **attrs):
        s.pos = np.asarray(pos, float).reshape(-1, 3); s.idx = np.asarray(idx, np.int64).reshape(-1, 3)
        s.a = {k: np.asarray(v).reshape(len(s.pos), -1) for k, v in attrs.items() if v is not None}
        if 'nrm' not in s.a: s.a['nrm'] = normals(s.pos, s.idx)
        if materials is None: materials = [(material, params or {})]
        s.materials = [(m, {}) if isinstance(m, str) else (m[0], dict(m[1])) for m in materials]
        s.mat = np.zeros(len(s.idx), int) if mat is None else np.asarray(mat, int)
        s.sockets = dict(sockets or {}); s.meta = dict(meta or {}); s.lods = []  # [(idx, mat)] coarser levels over the same vertices

    @property
    def tris(s): return len(s.idx)
    @property
    def bounds(s): return np.concatenate([s.pos.min(0), s.pos.max(0)]) if len(s.pos) else np.zeros(6)

    def copy(s): return copy.deepcopy(s)

    def transformed(s, M):
        M = np.asarray(M, float); o = s.copy(); o.pos = s.pos @ M[:3, :3].T + M[:3, 3]
        N = np.linalg.inv(M[:3, :3]).T
        n = s.a['nrm'] @ N.T; o.a['nrm'] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        if 'tan' in s.a:
            t = s.a['tan'][:, :3] @ M[:3, :3].T; o.a['tan'] = np.concatenate([t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12), s.a['tan'][:, 3:]], 1)
        if np.linalg.det(M[:3, :3]) < 0: o.idx = o.idx[:, ::-1].copy()
        o.sockets = {k: list(M[:3, :3] @ np.asarray(v) + M[:3, 3]) for k, v in s.sockets.items()}
        return o

    def subset(s, keep):
        keep = np.asarray(keep); idx = s.idx[keep]; used, inv = np.unique(idx, return_inverse=True)
        o = Mesh(s.pos[used], inv.reshape(-1, 3), mat=s.mat[keep], materials=s.materials, meta=s.meta, **{k: v[used] for k, v in s.a.items()})
        return o


DEFAULT = {'col': [1, 1, 1, 1], 'mask': [0, 0, 0, 1]}


def merge(meshes):
    meshes = [m for m in meshes if len(m.idx)]
    mats, key, off, idx, mat = [], {}, 0, [], []
    for m in meshes:
        remap = []
        for name, p in m.materials:
            k = name + json.dumps(p, sort_keys=True)
            if k not in key: key[k] = len(mats); mats.append((name, p))
            remap.append(key[k])
        idx.append(m.idx + off); mat.append(np.array(remap)[m.mat]); off += len(m.pos)
    names = {}
    for m in meshes:
        for k, v in m.a.items(): names.setdefault(k, v.shape[1])
    A = {k: np.concatenate([m.a[k] if k in m.a else np.tile(DEFAULT.get(k, [0] * w), (len(m.pos), 1)) for m in meshes]) for k, w in names.items()}
    return Mesh(np.concatenate([m.pos for m in meshes]), np.concatenate(idx), mat=np.concatenate(mat), materials=mats, **A)


def matrix(pos=(0, 0, 0), yaw=0.0, scale=1.0):
    c, s = math.cos(yaw), math.sin(yaw); sc = np.broadcast_to(np.asarray(scale, float), (3,))
    M = np.eye(4); M[:3, :3] = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) * sc; M[:3, 3] = pos; return M


def encode(pk, m, key='m', exact=()):
    """Stores a mesh in a Pack and returns its descriptor."""
    attrs = {}
    def q(name, a, bits=16):
        a = np.asarray(a, float); lo, hi = a.min(0), a.max(0); top = 65535 if bits == 16 else 255
        st = np.maximum(hi - lo, 1e-9) / top
        pk.add(f'{key}.{name}', np.round((a - lo) / st), 'u2' if bits == 16 else 'u1'); attrs[name] = [a.shape[1], 'q', [float(x) for x in lo], [float(x) for x in st]]
    ext = float(np.ptp(m.pos, 0).max()) if len(m.pos) else 0
    if 'pos' in exact or ext > 200: pk.add(f'{key}.pos', m.pos, 'f4'); attrs['pos'] = [3, 'f']
    else: q('pos', m.pos)
    for name, a in m.a.items():
        w = a.shape[1]
        if name in exact: pk.add(f'{key}.{name}', a, 'f4'); attrs[name] = [w, 'f']
        elif name == 'nrm': pk.nrm(f'{key}.{name}', a); attrs[name] = [3, 'n']
        elif name in U8: pk.add(f'{key}.{name}', np.round(np.clip(a, 0, 1) * 255), 'u1'); attrs[name] = [w, 'n']
        elif name == 'joints': pk.add(f'{key}.{name}', a, 'u1' if a.max() < 256 else 'u2'); attrs[name] = [w, 'i']
        elif a.dtype.kind in 'ui': pk.add(f'{key}.{name}', a); attrs[name] = [w, 'i']
        else: q(name, a)
    allidx, levels, off = [], [], 0
    for idx, mat in [(m.idx, m.mat)] + list(m.lods):
        order = np.argsort(mat, kind='stable'); idx, mat = np.asarray(idx)[order], np.asarray(mat)[order]; lv = []
        for i in range(len(m.materials)):
            c = int((mat == i).sum()) * 3; lv.append([off, c]); off += c
        allidx.append(idx.ravel()); levels.append(lv)
    pk.idx(f'{key}.idx', np.concatenate(allidx))
    d = dict(key=key, n=len(m.pos), attrs=attrs, bounds=[round(float(x), 4) for x in m.bounds],
             groups=[dict(start=s, count=c, material=n, **({'params': p} if p else {})) for (s, c), (n, p) in zip(levels[0], m.materials)])
    if len(levels) > 1: d['lods'] = levels
    if m.sockets: d['sockets'] = {k: [round(float(x), 4) for x in v] for k, v in m.sockets.items()}
    if m.meta: d['meta'] = m.meta
    return d


def decode(head, v, d):
    k = d['key']; A = {}
    for name, spec in d['attrs'].items():
        a = v[f'{k}.{name}'].reshape(-1, spec[0])
        if spec[1] == 'q': a = np.array(spec[2]) + a * np.array(spec[3])
        elif spec[1] == 'n': a = np.maximum(a / (127.0 if a.dtype.kind == 'i' else 255.0), -1)
        A[name] = a
    I = v[f'{k}.idx'].astype(np.int64)
    def level(lv):
        return np.concatenate([I[s:s + c].reshape(-1, 3) for s, c in lv]), np.concatenate([np.full(c // 3, i) for i, (s, c) in enumerate(lv)])
    idx, mat = level([(g['start'], g['count']) for g in d['groups']])
    m = Mesh(A.pop('pos'), idx, mat=mat, materials=[(g['material'], g.get('params', {})) for g in d['groups']], sockets=d.get('sockets'), meta=d.get('meta'), **A)
    m.lods = [level(lv) for lv in d.get('lods', [])[1:]]
    return m


def save_models(path, models, materials=None, **meta):
    """A library of models: {name: Mesh}. `materials` maps group material names to material descriptions."""
    pk = Pack(kind='models', ver=1, materials=materials or {}, **meta)
    pk.meta['meshes'] = {n: encode(pk, m, f'k{i}') for i, (n, m) in enumerate(models.items())}
    os.makedirs(os.path.dirname(os.path.join(OUT, path)), exist_ok=True); pk.save(path)


def rgb(c):
    """'#rrggbb' or 0xrrggbb (sRGB) -> linear [r,g,b]. Lists pass through."""
    if isinstance(c, (list, tuple, np.ndarray)): return [float(x) for x in c]
    if isinstance(c, str): c = int(c.lstrip('#'), 16)
    f = lambda x: x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return [round(f(((c >> s) & 255) / 255), 5) for s in (16, 8, 0)]


class Scene:
    """A set under construction. Save it with save(); hand the same file to the baker (tests/blindsight/light)."""
    def __init__(s, id, indoor=True, bounds=None):
        s.d = dict(kind='set', ver=1, id=id, indoor=indoor, bounds=bounds, materials={}, pieces=[], lights=[], sun=None, sky=None,
                   probes=[], fx=[], marks={}, variants={}, data={}, look={}, bake={})
        s.meshes = {}

    def material(s, name, **kw):
        for k in ('color', 'emissive', 'avg'):
            if k in kw: kw[k] = rgb(kw[k])
        s.d['materials'][name] = kw; return name

    def add(s, mesh, name=None, M=None, **kw):
        """kw: tag, detail (lowest tier 0..4), lit ('auto'|'map'|'vertex'|'volume'|'none'|'occluder'), density, cast, shadow, tint."""
        name = name or f'p{len(s.meshes)}'
        if name not in s.meshes: s.meshes[name] = mesh
        p = dict(mesh=name, **kw)
        if M is not None: p['matrix'] = [round(float(x), 6) for x in np.asarray(M, float).T.ravel()]
        if 'tint' in p: p['tint'] = rgb(p['tint'])
        s.d['pieces'].append(p); return p

    def instance(s, mesh, name, matrices, **kw):
        s.meshes.setdefault(name, mesh)
        p = dict(mesh=name, matrices=[[round(float(x), 5) for x in np.asarray(M, float).T.ravel()] for M in matrices], **kw)
        s.d['pieces'].append(p); return p

    def light(s, type, pos, color=(1, 1, 1), intensity=10.0, **kw):
        """type: point | spot | area | tube. kw: dir, range, radius, angle, penumbra, size, up, to, mode, group, id, flicker, pulse, volumetric, tag."""
        L = dict(type=type, pos=[float(x) for x in pos], color=rgb(color), intensity=float(intensity), **kw)
        L.setdefault('id', f'l{len(s.d["lights"])}'); s.d['lights'].append(L); return L

    def sun(s, dir, color=(1, 1, 1), intensity=3.0, **kw): s.d['sun'] = dict(dir=[float(x) for x in dir], color=rgb(color), intensity=intensity, **kw)
    def sky(s, **kw): s.d['sky'] = kw
    def probe(s, pos, box, **kw): s.d['probes'].append(dict(pos=list(pos), box=list(box), **kw))
    def variant(s, name, **kw): s.d['variants'][name] = kw

    def save(s, path, extra=None):
        pk = Pack(**s.d)
        keys = {n: f'k{i}' for i, n in enumerate(s.meshes)}
        pk.meta['meshes'] = {n: encode(pk, m, keys[n]) for n, m in s.meshes.items()}
        if extra: extra(pk)
        full = path if os.path.isabs(path) else os.path.join(OUT, path)
        os.makedirs(os.path.dirname(full), exist_ok=True); pk.save(full); return full

    @staticmethod
    def load(path):
        head, v = load(path); s = Scene(head['id'])
        s.d = {k: x for k, x in head.items() if k not in ('views', 'scale', 'meshes')}
        s.meshes = {n: decode(head, v, d) for n, d in head['meshes'].items()}
        return s


def layout(id, dir=None):
    """The exported game layout of '<set>.<look>' (runs layout.mjs on first use)."""
    import subprocess
    dir = dir or os.environ.get('BS_LAYOUT', '/tmp/bs-layout'); f = os.path.join(dir, id + '.json')
    if not os.path.exists(f): subprocess.run(['node', os.path.join(HERE, 'layout.mjs'), dir, id], check=True, stdout=subprocess.DEVNULL)
    return json.load(open(f))
