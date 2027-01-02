"""Rocks, outcrops and cliffs from CC0 scans or from fractured procedural solids.

  python -m nature.rock [ids...] [--preview dir]
  python -m nature.rock --scan model.gltf --id my_rock
  python -m nature.rock --kind boulder --seed 3 --id my_rock --tex rock_grey
"""
import argparse, json, math, os, struct
import numpy as np
from scipy.spatial import cKDTree
from .common import out_path, OUT, kitpack, load, save, srgb_to_lin, lin_to_srgb, lum, smooth, resize, dilate
import kitgeo
from . import sources, noise as N
from .meshkit import nrm
from .textures import grade


# ------------------------------------------------------------------ glTF in
def read_gltf(path):
    d = os.path.dirname(path)
    if path.endswith('.glb'):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bufs = [b[28 + n:]]
    else:
        g = json.load(open(path)); bufs = [open(os.path.join(d, x['uri']), 'rb').read() for x in g['buffers']]
    CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)

    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); nc = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', dt.itemsize * nc)
        return np.ndarray((a['count'], nc), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()

    def mat(n):
        if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
        x, y, z, w = n.get('rotation', [0, 0, 0, 1])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R * n.get('scale', [1, 1, 1]); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    out = []

    def walk(i, M):
        n = g['nodes'][i]; M = M @ mat(n)
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                A = p['attributes']; P = acc(A['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]
                Nn = nrm(acc(A['NORMAL']) @ np.linalg.inv(M[:3, :3])) if 'NORMAL' in A else None
                I = acc(p['indices']).ravel().astype(np.int64) if 'indices' in p else np.arange(len(P))
                out.append(dict(name=n.get('name', ''), pos=P, nrm=Nn, uv=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(P), 2)), idx=I.reshape(-1, 3)))
        for c in n.get('children', []): walk(c, M)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    tex = {}
    if g.get('materials'):
        m = g['materials'][0]; pb = m.get('pbrMetallicRoughness', {})
        f = lambda t: os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri']) if t and 'uri' in g['images'][g['textures'][t['index']]['source']] else None
        tex = dict(color=f(pb.get('baseColorTexture')), normal=f(m.get('normalTexture')), arm=f(pb.get('metallicRoughnessTexture')))
    return out, tex


# ------------------------------------------------------------------ helpers
def vertex_ao(P, Nn, I, rays=24, reach=None):
    """Cheap point-based ambient occlusion: occupancy of nearby surface along hemisphere rays."""
    ext = np.ptp(P, 0).max(); reach = reach or ext * 0.35
    # voxelise the surface
    n = 48; lo = P.min(0) - ext * 0.05; cell = ext * 1.1 / n
    G = np.zeros((n + 2, n + 2, n + 2), np.float32)
    C = P[I].mean(1); S = np.concatenate([P, C])
    ij = ((S - lo) / cell).astype(int); G[ij[:, 0], ij[:, 1], ij[:, 2]] = 1
    i = np.arange(rays) + 0.5; y = 1 - 2 * i / rays; r = np.sqrt(1 - y * y); a = i * 2.39996
    D = np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)
    vis = np.zeros(len(P)); ws = np.zeros(len(P)); O = P + Nn * cell * 1.5
    steps = max(3, int(reach / cell))
    for d in D:
        w = np.clip(Nn @ d, 0, None); hit = np.zeros(len(P))
        for s in range(1, steps):
            q = ((O + d * cell * s) - lo) / cell; qi = q.astype(int)
            ok = np.all((qi >= 0) & (qi < n + 2), 1) & (q[:, 1] >= 0)
            h = np.zeros(len(P)); h[ok] = G[qi[ok, 0], qi[ok, 1], qi[ok, 2]]
            hit = np.maximum(hit, h * (1 - s / steps) ** 0.5)
        vis += w * (1 - hit); ws += w
    return vis / np.maximum(ws, 1e-6)


def curvature(P, Nn, radius):
    """>0 convex, <0 concave."""
    dec = P[:: max(1, len(P) // 4000)]; t2 = cKDTree(dec)
    _, nb2 = t2.query(P, k=min(32, len(dec)))
    rel = dec[nb2] - P[:, None]
    c = -(rel * Nn[:, None]).sum(2).mean(1) / (np.linalg.norm(rel, axis=2).mean(1) + 1e-9)
    return c


def seat(P, size=None, sink=0.12):
    """Centre on xz, scale the longest side to `size`, put the base slightly below y=0."""
    lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2
    P = P - [c[0], lo[1], c[2]]
    if size: P = P * (size / np.ptp(P, 0).max())
    P[:, 1] -= np.ptp(P[:, 1]) * sink
    return P


def lods(m, target, ratios=(0.3, 0.1)):
    I, _ = kitgeo.simplify(m, target, err=0.05, flags=kitgeo.PERMISSIVE)
    if len(I) > target * 1.4: I, _ = kitgeo.simplify(m, target, err=0.2, flags=kitgeo.PERMISSIVE | kitgeo.PRUNE)
    m = m.subset(np.ones(len(m.idx), bool)) if len(I) == len(m.idx) else _reindex(m, I)
    return m


def _reindex(m, I):
    u, inv = np.unique(I, return_inverse=True)
    return m.remap(u, inv.reshape(-1, 3), [len(I)])


def add_lods(m, ratios=(0.35, 0.12)):
    m.lods, m.lod_counts = [], []
    prev = m.idx
    for r in ratios:
        goal = max(40, int(len(m.idx) * r))
        I, _ = kitgeo.simplify(m, goal, prev, err=0.1, flags=kitgeo.PERMISSIVE)
        if len(I) > goal * 1.5:
            I2, _ = kitgeo.simplify(m, goal, prev, err=0.5, flags=kitgeo.PERMISSIVE | kitgeo.PRUNE)
            if len(I2) > 20: I = I2
        m.lods.append(I); m.lod_counts.append([len(I)]); prev = I
    return m


def masks(P, Nn, I):
    ext = np.ptp(P, 0).max()
    ao = vertex_ao(P, Nn, I); c = curvature(P, Nn, ext * 0.05)
    ground = 0.55 + 0.45 * smooth(-0.05, 0.3, P[:, 1] / max(np.ptp(P[:, 1]), 1e-3))
    return np.stack([np.clip(c * 4, 0, 1), np.clip(-c * 4, 0, 1), np.clip(Nn[:, 1], 0, 1) * (0.5 + 0.5 * np.clip(-c * 3 + 0.5, 0, 1)), np.clip(ao, 0.15, 1) * ground], 1)


# ------------------------------------------------------------------ procedural solids
def icosphere(sub):
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    F = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 11), (0, 11, 10), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    V = list(nrm(np.array(V, float)))
    for _ in range(sub):
        cache = {}; F2 = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: cache[k] = len(V); V.append(nrm(V[a] + V[b]))
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); F2 += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = np.array(F2)
    return np.array(V), F


KINDS = {
    'boulder': dict(scale=(1, 0.7, 0.85), cuts=14, depth=(0.55, 0.85), rough=0.05, strata=0.0, size=2.0),
    'rock_slab': dict(scale=(1.3, 0.35, 1.0), cuts=12, depth=(0.6, 0.9), rough=0.04, strata=0.5, size=3.0),
    'outcrop': dict(scale=(1.5, 0.75, 1.0), cuts=16, depth=(0.6, 0.9), rough=0.07, strata=0.8, size=10.0, blocks=1.0, box=0.5, sink=0.3),
    'cliff_face': dict(scale=(1.8, 1.0, 0.7), cuts=14, depth=(0.7, 0.95), rough=0.06, strata=1.0, size=26.0, blocks=1.3, box=0.8, sink=0.25),
    'hoodoo': dict(scale=(0.45, 1.3, 0.42), cuts=10, depth=(0.7, 0.95), rough=0.07, strata=1.0, size=14.0, taper=0.45, blocks=0.5, sink=0.1),
    'sea_stack': dict(scale=(0.7, 1.2, 0.6), cuts=14, depth=(0.6, 0.9), rough=0.1, strata=0.5, size=30.0, taper=0.5, blocks=1.2, sink=0.15),
    'crag': dict(scale=(1.2, 0.9, 1.0), cuts=22, depth=(0.5, 0.85), rough=0.1, strata=0.3, size=10.0, blocks=0.6, taper=0.35, sink=0.25),
    'ice_block': dict(scale=(1, 0.8, 0.9), cuts=16, depth=(0.5, 0.8), rough=0.03, strata=0.0, size=3.0),
}


def _h1(x, s=0.0):
    h = np.sin(x * 12.9898 + s * 78.233) * 43758.5453; return h - np.floor(h)


def generate(kind='boulder', seed=1, sub=6, **over):
    """A fractured solid: a superellipsoid clipped by planes, split by joint sets into offset blocks, bedded and weathered."""
    k = {**KINDS[kind], **over}; r = np.random.default_rng(seed)
    D, F = icosphere(sub); sc = np.array(k['scale']) * r.uniform(0.85, 1.15, 3)
    e = 2 + 5 * k.get('box', 0.3)
    rad = 1 / (np.abs(D / sc) ** e).sum(1) ** (1 / e)
    for _ in range(k['cuts']):
        n = nrm(r.normal(size=3) * [1, 0.7, 1] + [0, 0.25, 0]); ext = np.linalg.norm(n * sc)
        dist = ext * r.uniform(*k['depth']); dn = D @ n
        lim = np.where(dn > 1e-3, dist / np.maximum(dn, 1e-3), 1e9)
        s = 0.015; rad = -s * np.logaddexp(-rad / s, -lim / s)
    P = D * rad[:, None]
    if k.get('taper'): P[:, [0, 2]] *= (1 - k['taper'] * np.clip(P[:, 1] / sc[1] * 0.5 + 0.5, 0, 1) ** 1.2)[:, None]
    Nn = nrm(nrm(P / sc ** 2) * 0.6 + D * 0.4)
    off = r.uniform(0, 100, 3); Q = P + off; u = sc.min() if not k.get('taper') else sc[0] * 1.5
    warp = N.fbm_pts(Q * 1.2 / u, seed + 4, 3)
    disp = N.fbm_pts(Q * 1.3 / u, seed, 5) * k['rough'] * 2.2 + (N.ridged_pts(Q * 2.5 / u, seed + 1, 5) - 0.35) * k['rough'] * 1.2
    # bedding of uneven thickness
    tilt = np.array([r.normal() * 0.12, 1, r.normal() * 0.12])
    y = (P @ tilt) / u * 3.0 + warp * 0.5
    y = y + 0.6 * np.sin(y * 1.7 + seed)
    layer = np.floor(y); f = y - layer
    if k['strata']:
        h = _h1(layer, seed)
        disp += ((h - 0.5) * 0.16 + 0.05 * (smooth(0.0, 0.12, f) - f * 0.6)) * k['strata'] * (1 - np.abs(Nn[:, 1]) * 0.7)
    if k.get('blocks'):
        # two joint sets crossing the bedding; each block is pushed in or out
        a = r.uniform(0, 3.14); j1 = np.array([math.cos(a), 0.1, math.sin(a)]); j2 = np.array([-math.sin(a + 0.3), -0.1, math.cos(a + 0.3)])
        sh = _h1(layer, seed + 9) * 3 * (1 if k['strata'] > 0.4 else 0)
        c1 = (P @ j1) / u * 1.6 + warp * 0.6 + sh; c2 = (P @ j2) / u * 1.6 + warp * 0.6 + sh * 0.7
        i1, i2 = np.floor(c1), np.floor(c2); l2 = layer if k['strata'] > 0.4 else np.floor(y * 0.5)
        b = _h1(i1 * 7.1 + i2 * 13.7 + l2 * 3.3, seed)
        edge = np.minimum(np.minimum(c1 - i1, 1 - c1 + i1), np.minimum(c2 - i2, 1 - c2 + i2))
        disp += ((b - 0.5) * 0.16 * smooth(0, 0.06, edge) - 0.04 * (1 - smooth(0, 0.08, edge))) * k['blocks']
        c3 = (P @ nrm(j1 + j2 + [0, 0.7, 0])) / u * 5 + warp
        disp += (_h1(np.floor(c3) + i1 * 3.1, seed + 2) - 0.5) * 0.04 * k['blocks']
    P = P + Nn * (disp * u)[:, None]
    P = seat(P, k['size'], k.get('sink', 0.15))
    return P, F


# ------------------------------------------------------------------ sets
SETS = {
    # id: scans [(asset, node filter)], target size, tris, grade
    'boulder': dict(theme='temperate', scans=['rock_moss_set_01'], pick=[0, 1, 2, 4], size=[2.2, 1.6, 2.6, 1.8], tris=2400, color=(0.16, 0.155, 0.13), keep=0.6),
    'rock_slab': dict(theme='temperate', scans=['rock_moss_set_02'], pick=[0, 2, 3], size=[2.0, 1.5, 2.4], tris=2000, color=(0.16, 0.155, 0.13), keep=0.6),
    'boulder_desert': dict(theme='desert', scans=['namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'boulder_01'], size=[2.6, 2.4, 1.6, 1.8], tris=2400, color=(0.27, 0.14, 0.085), keep=0.35),
    'slab_desert': dict(theme='desert', scans=['namaqualand_boulder_02', 'namaqualand_boulder_06'], size=[3.0, 1.4], tris=2400, color=(0.27, 0.14, 0.085), keep=0.35),
    'boulder_coast': dict(theme='coast', scans=['boulder_01', 'namaqualand_boulder_04', 'rock_moss_set_02', 'namaqualand_boulder_05'], pick=[1], size=[2.4, 3.0, 2.2, 1.8], tris=2400, color=(0.13, 0.125, 0.12), keep=0.25),
    'outcrop': dict(theme='temperate', gen='crag', n=3, tex='rock_grey', tris=5000),
    'outcrop_desert': dict(theme='desert', gen='outcrop', n=3, tex='rock_layered', tris=5000),
    'cliff_desert': dict(theme='desert', gen='cliff_face', n=2, tex='rock_layered', tris=7000),
    'hoodoo': dict(theme='desert', gen='hoodoo', n=2, tex='rock_layered', tris=4000),
    'outcrop_coast': dict(theme='coast', gen='crag', n=3, tex='rock_dark', tris=5000, seed=4),
    'sea_stack': dict(theme='coast', gen='sea_stack', n=2, tex='rock_coastal', tris=6000),
}


def scan_textures(tex, res, color, keep):
    col = srgb_to_lin(load(tex['color'], res)[..., :3])
    n = load(tex['normal'], res)[..., :3] if tex.get('normal') else np.dstack([np.full((res, res), .5)] * 2 + [np.ones((res, res))])
    if tex.get('arm'):
        a = load(tex['arm'], res)
        if 'arm' in os.path.basename(tex['arm']): ao, rough = a[..., 0], a[..., 1]
        else: ao, rough = np.ones((res, res), np.float32), a[..., 1]
    else: ao, rough = np.ones((res, res), np.float32), np.full((res, res), 0.8, np.float32)
    valid = lum(col) > 0.004
    if color is not None:
        mean = col[valid].mean(0); t = np.asarray(color, np.float32)
        col = col * (t / mean) * (1 - keep) + col * (lum(t) / lum(mean)) * keep
    col = col * (0.55 + 0.45 * ao[..., None])
    return np.clip(col, 0, 1), np.dstack([n[..., :2], np.clip(rough, 0.5, 1)])


def build(id, spec=None, root=None, preview=None):
    s = spec or SETS[id]; meshes = []; files = [f'mesh/{id}.bin']; nb = 0; credits = []; deps = []
    if 'gen' in s:
        params = dict(kind='rock', tex=s['tex'], triplanar=True); deps = [s['tex']]
        for v in range(s.get('n', 3)):
            P, F = generate(s['gen'], s.get('seed', 1) * 31 + v, **s.get('over', {}))
            m = lods(kitgeo.Mesh(P, F, material='rock', params=params), s.get('tris', 4000))
            m['nrm'] = kitgeo.vertex_normals(m.pos, m.idx)
            m['mask'] = masks(m.pos.astype(float), m['nrm'].astype(float), m.idx)
            meshes.append(add_lods(m))
        avg = json.load(open(os.path.join(OUT, f"tex/{s['tex']}.json")))['avg']
    else:
        srcs = s.get('scans') or [s['file']]; G = 1 if len(srcs) == 1 else 2; res = 1024 if G == 1 else 512
        if G == 2 and len(srcs) == 2: res = 512
        A = np.zeros((res * G, res * G, 3), np.float32); Nn = np.zeros_like(A); Nn[...] = (0.5, 0.5, 0.8)
        tid = f'rk_{id}'; params = dict(kind='rock', tex=tid); k = 0
        for si, a in enumerate(srcs):
            path = a if os.path.exists(a) else sources.model(a)
            if not os.path.exists(a): credits.append(sources.credit(a))
            parts, tex = read_gltf(path)
            ox, oy = si % G, si // G
            c, n = scan_textures(tex, res, s.get('color'), s.get('keep', 0.5))
            A[oy * res:(oy + 1) * res, ox * res:(ox + 1) * res] = c; Nn[oy * res:(oy + 1) * res, ox * res:(ox + 1) * res] = n
            pick = s.get('pick') if len(parts) > 1 and s.get('pick') else range(len(parts))
            for pi in pick:
                p = parts[pi]; sizes = s.get('size') or [None]
                P = seat(p['pos'], sizes[k % len(sizes)], s.get('sink', 0.1)); k += 1
                uv = (np.clip(p['uv'], 0.002, 0.998) + [ox, oy]) / G
                m = lods(kitgeo.Mesh(P, p['idx'], nrm=p['nrm'], uv=uv, material='rock', params=params), s.get('tris', 2400))
                m['mask'] = masks(m.pos.astype(float), m['nrm'].astype(float), m.idx)
                meshes.append(add_lods(m))
        avg = [round(float(v), 4) for v in A.reshape(-1, 3)[lum(A.reshape(-1, 3)) > 0.01].mean(0)]
        fa, fn = f'tex/{tid}_a.webp', f'tex/{tid}_n.webp'
        tb = save(out_path(fa, root), lin_to_srgb(A), 82) + save(out_path(fn, root), Nn, 80)
        json.dump(dict(id=tid, kind='rocktex', theme=s.get('theme', 'rock'), sizeM=1, avg=avg, bytes=tb, files=[fa, fn], credits=credits), open(out_path(f'tex/{tid}.json', root), 'w'))
        deps = [tid]; credits = []
    pk = kitpack.Pack(kind='nature-set', v=1, id=id); vs = []
    for v, m in enumerate(meshes):
        lo, hi = m.pos[m.idx].reshape(-1, 3).min(0), m.pos.max(0)
        info = dict(heightM=round(float(hi[1]), 2), radiusM=round(float(np.abs(m.pos[:, [0, 2]]).max()), 2), tris=[len(m.idx)] + [len(l) for l in m.lods])
        m.meta['nature'] = dict(id=id, kind='rock', **info)
        info['mesh'] = kitgeo.encode(pk, m, key=f'v{v}', normal_bits=10); vs.append(info)
        if preview and v < 2:
            from . import impostor
            pm = m.copy()
            if 'uv' not in pm: pm['uv'] = pm.pos[:, [0, 1]] * [0.25, -0.25] + pm.pos[:, [2, 2]] * [0.2, 0]
            impostor.preview(pm, os.path.join(preview, f'{id}{v}.jpg'), 256)
    meta = dict(id=id, kind='rock', cls='rock' if vs[0]['radiusM'] < 4 else 'formation', file=files[0], files=files, heightM=vs[0]['heightM'], radiusM=vs[0]['radiusM'], tris=vs[0]['tris'], variants=len(vs), avg=avg, deps=deps, theme=s.get('theme', 'rock'), tags=['rock'], credits=credits)
    pk.meta['variants'] = vs; pk.meta['nature'] = {k: meta[k] for k in ('id', 'kind', 'cls', 'avg')}
    meta['bytes'] = pk.save(out_path(files[0], root)) + nb
    json.dump(meta, open(out_path(f'mesh/{id}.json', root), 'w'))
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--scan'); ap.add_argument('--kind'); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--id'); ap.add_argument('--tex', default='rock_grey'); ap.add_argument('--size', type=float); ap.add_argument('--out'); ap.add_argument('--preview')
    a = ap.parse_args()
    if a.scan: jobs = [(a.id or 'scan', dict(file=a.scan, size=[a.size]))]
    elif a.kind: jobs = [(a.id or a.kind, dict(gen=a.kind, seed=a.seed, tex=a.tex, over=dict(size=a.size) if a.size else {}))]
    else: jobs = [(i, None) for i in a.ids or SETS]
    for i, sp in jobs:
        m = build(i, sp, a.out, a.preview); print(i, m['variants'], m['tris'], m['heightM'], m['radiusM'], m['bytes'] // 1024, 'KB', flush=True)
