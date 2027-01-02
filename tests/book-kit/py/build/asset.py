"""A finished prop: geometry with LODs, texture sets and catalogue facts. Saves and loads the prop file format."""
import os, io, json, math, shutil
import numpy as np
import kitgeo, kitpack
from .common import save_img, load_img, srgb2lin, lin2srgb, r3, jclean, u8

TEXKEYS = ('map', 'normalMap', 'ormMap', 'emissiveMap')


class TexSet:
    """albedo: sRGB HxWx3(4). normal: GL xyz -1..1. orm: occlusion, roughness, metal. emit: sRGB or None."""
    def __init__(s, albedo, normal=None, orm=None, emit=None, name=''):
        s.albedo, s.normal, s.orm, s.emit, s.name = albedo, normal, orm, emit, name
        s.files = {}

    @property
    def res(s): return max(s.albedo.shape[:2])

    def avg(s):
        a = s.albedo[::4, ::4]; c = srgb2lin(a[..., :3])
        if a.shape[2] == 4:
            w = a[..., 3:4]; return (c * w).sum((0, 1)) / max(w.sum(), 1e-3)
        return c.reshape(-1, 3).mean(0)

    def resized(s, res):
        import cv2
        if s.res <= res: return s
        k = res / s.res; size = (max(4, int(s.albedo.shape[1] * k)), max(4, int(s.albedo.shape[0] * k)))
        f = lambda a: None if a is None else cv2.resize(a, size, interpolation=cv2.INTER_AREA)
        n = f(s.normal)
        if n is not None: n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        return TexSet(f(s.albedo), n, f(s.orm), f(s.emit), s.name)

    def save(s, folder, stem, q=84):
        out = {}
        def w(key, suf, a, qq, **k):
            fn = f'{stem}_{suf}.webp'; save_img(a, os.path.join(folder, fn), qq, **k); out[key] = fn
        w('map', 'a', s.albedo, q)
        if s.normal is not None: w('normalMap', 'n', s.normal * 0.5 + 0.5, min(95, q + 4))
        if s.orm is not None:
            o = s.orm
            if max(o.shape[:2]) >= 1024:   # occlusion, roughness and metal carry less fine detail
                import cv2; o = cv2.resize(o, (o.shape[1] // 2, o.shape[0] // 2), interpolation=cv2.INTER_AREA)
            w('ormMap', 'o', o, q)
        if s.emit is not None: w('emissiveMap', 'e', s.emit, q)
        s.files = out; return out

    @staticmethod
    def load(folder, p):
        g = lambda k: os.path.join(folder, p[k]) if p.get(k) else None
        from PIL import Image
        im = Image.open(g('map')); a = load_img(g('map'), 'RGBA' if im.mode == 'RGBA' else 'RGB')
        n = load_img(g('normalMap')) * 2 - 1 if g('normalMap') else None
        o = load_img(g('ormMap')) if g('ormMap') else None
        e = load_img(g('emissiveMap')) if g('emissiveMap') else None
        t = TexSet(a, n, o, e); t.files = {k: p[k] for k in TEXKEYS if p.get(k)}; return t


class Model:
    """mesh: kitgeo.Mesh in glTF UV orientation. tex: {key: TexSet}; a group's params['tex'] names its set until saved."""
    def __init__(s, id, mesh, tex=None, info=None):
        s.id, s.mesh, s.tex, s.info = id, mesh, dict(tex or {}), dict(info or {})
        s.path = None

    @property
    def bounds(s): return s.mesh.bounds
    @property
    def size(s): lo, hi = s.mesh.bounds; return hi - lo

    def lod_tris(s): return [len(s.mesh.idx)] + [len(l) for l in s.mesh.lods]

    def save(s, folder, q=84):
        """Writes <folder>/<id>.bin and its textures. Returns total bytes."""
        os.makedirs(folder, exist_ok=True)
        total = 0; files = {}
        for i, (k, t) in enumerate(s.tex.items()):
            files[k] = t.save(folder, s.id if len(s.tex) == 1 else f'{s.id}{i}', q)
            total += sum(os.path.getsize(os.path.join(folder, f)) for f in files[k].values())
        m = s.mesh.copy()
        mats = []
        for mid, p in m.materials:
            p = dict(p); k = p.pop('tex', None)
            if k is not None:
                p.update(files[k]); p.setdefault('avg', r3(s.tex[k].avg(), 3))
            mats.append((mid, p))
        m.materials = mats
        lo, hi = m.bounds
        info = dict(s.info, id=s.id, size=r3(hi - lo, 3), bounds=r3([*lo, *hi], 4), tris=s.lod_tris(), tex=max([t.res for t in s.tex.values()] or [0]))
        info.setdefault('sockets', {}); m.sockets = dict(info['sockets'])
        m.meta['prop'] = jclean(info)
        path = os.path.join(folder, f'{s.id}.bin')
        n = kitgeo.save(m, path)
        info['bytes'] = total + n
        m.meta['prop'] = jclean(info); kitgeo.save(m, path)
        s.info = info; s.path = path
        return info['bytes']

    @staticmethod
    def load(path, textures=True):
        m = kitgeo.load(path); info = m.meta.get('prop', {}); folder = os.path.dirname(path)
        tex = {}
        if textures:
            for mid, p in m.materials:
                if p.get('map') and p['map'] not in tex: tex[p['map']] = TexSet.load(folder, p)
        o = Model(info.get('id', os.path.basename(path)[:-4]), m, tex, info); o.path = path; return o


def prop_params(tex=None, color=(1, 1, 1), rough=1.0, metal=1.0, kind='opaque', **k):
    p = dict(color=r3(color, 3), roughness=round(float(rough), 3), metalness=round(float(metal), 3))
    if tex is not None: p['tex'] = tex
    if kind != 'opaque': p['kind'] = kind
    p.update({a: b for a, b in k.items() if b is not None})
    return ('prop', p)


def make_lods(mesh, ratios=(0.4, 0.14)):
    if len(mesh.idx) < 200: return mesh
    kitgeo.make_lods(mesh, ratios=ratios, err=(0.02, 0.08), min_tris=80, sloppy=False)
    return mesh


# ------------------------------------------------------------------ analysis: tops, colliders, seats
def _caster(mesh):
    from . import trace
    keep = np.array([p.get('kind') not in ('glass',) for _, p in mesh.materials])[mesh.tri_mat()] if len(mesh.materials) else np.ones(len(mesh.idx), bool)
    I = mesh.idx[keep] if keep.any() else mesh.idx
    return trace.plain(mesh.pos, I, mesh.nrm)


def _largest_rect(M):
    """Largest all-true rectangle in a boolean grid -> (r0, c0, r1, c1)."""
    R, C = M.shape; h = np.zeros(C, int); best = (0, (0, 0, 0, 0))
    for r in range(R):
        h = np.where(M[r], h + 1, 0); st = []
        for c in range(C + 1):
            cur = h[c] if c < C else 0; s0 = c
            while st and st[-1][1] >= cur:
                s0, hh = st.pop(); a = hh * (c - s0)
                if a > best[0]: best = (a, (r - hh + 1, s0, r + 1, c))
            st.append((s0, cur))
    return best[1]


def find_tops(mesh, min_side=0.12, min_clear=0.12, maxn=8):
    """Flat upward areas with headroom, found by casting rays down through the model."""
    lo, hi = (np.asarray(v, float) for v in mesh.bounds); ext = hi - lo
    if ext[0] < min_side or ext[2] < min_side: return []
    B = _caster(mesh)
    cell = max(0.02, max(ext[0], ext[2]) / 48)
    nx, nz = max(2, int(ext[0] / cell)), max(2, int(ext[2] / cell))
    xs = lo[0] + (np.arange(nx) + 0.5) * ext[0] / nx; zs = lo[2] + (np.arange(nz) + 0.5) * ext[2] / nz
    X, Z = np.meshgrid(xs, zs); n = X.size
    O = np.c_[X.ravel(), np.full(n, hi[1] + 0.05), Z.ravel()]; D = np.tile([0, -1.0, 0], (n, 1))
    above = np.full(n, 1e9); hits = []
    alive = np.ones(n, bool)
    for _ in range(24):
        idx = np.nonzero(alive)[0]
        if not len(idx): break
        h = B.cast(O[idx], D[idx], 50)
        miss = h[:, 1] < 0; alive[idx[miss]] = False
        idx, h = idx[~miss], h[~miss]
        y = O[idx, 1] - h[:, 0]; up = h[:, 3] > 0.95
        clear = above[idx] - y
        for j, yy, c in zip(idx[up], y[up], clear[up]):
            if c >= min_clear and yy > lo[1] + 0.04: hits.append((j, yy, c))
        above[idx] = y; O[idx, 1] = y - 0.002
    if not hits: return []
    H = np.array(hits); H = H[np.argsort(-H[:, 1])]
    tops = []; used = np.zeros(len(H), bool)
    for i in range(len(H)):
        if used[i]: continue
        grp = (~used) & (np.abs(H[:, 1] - H[i, 1]) < 0.012); used |= grp
        if grp.sum() * cell * cell < min_side ** 2: continue
        G = np.zeros(n, bool); G[H[grp, 0].astype(int)] = True; G = G.reshape(nz, nx)
        C = np.zeros(n); C[H[grp, 0].astype(int)] = H[grp, 2]; C = C.reshape(nz, nx)
        r0, c0, r1, c1 = _largest_rect(G)
        w, d = (c1 - c0) * ext[0] / nx, (r1 - r0) * ext[2] / nz
        if min(w, d) < min_side: continue
        clear = float(np.percentile(C[r0:r1, c0:c1], 20))
        tops.append(dict(y=round(float(np.median(H[grp, 1])), 3), rect=r3([lo[0] + c0 * ext[0] / nx, lo[2] + r0 * ext[2] / nz, lo[0] + c1 * ext[0] / nx, lo[2] + r1 * ext[2] / nz], 3),
                         clear=round(min(clear, 9.0), 2)))
    tops.sort(key=lambda t: -(t['rect'][2] - t['rect'][0]) * (t['rect'][3] - t['rect'][1]))
    return sorted(tops[:maxn], key=lambda t: -t['y'])


def find_seat(mesh):
    """Seat point: the upward surface a little in front of the centre, between 0.25 and 0.9 m."""
    lo, hi = (np.asarray(v, float) for v in mesh.bounds); B = _caster(mesh)
    z = lo[2] + (hi[2] - lo[2]) * 0.58; x = (lo[0] + hi[0]) / 2
    h = B.cast([[x, min(hi[1] + 0.05, 1.0), z]], [[0, -1, 0]], 5)[0]
    y = (min(hi[1] + 0.05, 1.0) - h[0]) if h[1] >= 0 else 0.45
    return [round(x, 3), round(float(y), 3), round(z, 3)]


def colliders(mesh, role=''):
    """One box, or a top slab plus a core for tables, or seat and back for seating."""
    lo, hi = (np.asarray(v, float) for v in mesh.bounds); c, h = (lo + hi) / 2, (hi - lo) / 2
    box = lambda a, b: dict(type='box', c=r3((np.asarray(a) + b) / 2, 3), h=r3((np.asarray(b) - a) / 2, 3))
    if role in ('seat', 'sofa', 'bench'):
        s = find_seat(mesh)
        if hi[1] - s[1] > 0.15:
            return [box(lo, [hi[0], s[1], hi[2]]), box([lo[0], s[1], lo[2]], [hi[0], hi[1], lo[2] + (hi[2] - lo[2]) * 0.25])]
    if role in ('container', 'vessel', 'lamp_floor') and abs(h[0] - h[2]) < 0.1 * max(h[0], h[2]):
        P = mesh.pos; r = np.hypot(P[:, 0] - c[0], P[:, 2] - c[2]).max()
        if r < max(h[0], h[2]) * 1.12: return [dict(type='cyl', c=r3(c, 3), r=round(float(max(h[0], h[2])), 3), h=round(float(h[1] * 2), 3))]
    return [box(lo, hi)]
