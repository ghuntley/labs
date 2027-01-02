"""Scanned CC0 props from Poly Haven, fitted into the shared surface shader.

    from scan import prop, prop_size
    prop(m, 'boombox', (x, y, z), yaw=30, tris=1500, res=256)

Each prop keeps its own albedo, normal and roughness maps. All props used by one model are packed into
that model's atlas (<name>_sa.webp albedo, <name>_sn.webp normal x, normal y, roughness) when it is exported.
Metalness and the mean colour travel per vertex. Runs inside Blender; image work is handed to a Python with Pillow.
"""
import os, sys, json, re, io, math, struct, subprocess, hashlib, urllib.request, time, shutil, pickle
import numpy as np

CACHE = os.environ.get('SB_SRC', '/tmp/spaceballs-src')
HERE_SCAN = os.path.dirname(os.path.abspath(__file__))
UVK = 8.0  # atlas coordinates are stored scaled up, for precision


def _get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return path
    for i in range(4):
        try: data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'spaceballs-build/1.0'}), timeout=120).read(); break
        except Exception:
            if i == 3: raise
            time.sleep(2)
    if not path: return json.loads(data)
    os.makedirs(os.path.dirname(path), exist_ok=True); tmp = f'{path}.{os.getpid()}'; open(tmp, 'wb').write(data); os.replace(tmp, path)
    return path


def files(src): return json.load(open(_get(f'https://api.polyhaven.com/files/{src}', f'{CACHE}/models/{src}/files.json')))


def fetch(src):
    g = files(src)['gltf']['1k']['gltf']; d = f'{CACHE}/models/{src}'
    for p, v in g['include'].items(): _get(v['url'], f'{d}/{p}')
    return _get(g['url'], f'{d}/{src}.gltf')


def python():
    for p in (os.environ.get('SB_PY'), '/tmp/py/bin/python', shutil.which('python3')):
        if p and os.path.exists(p) and subprocess.run([p, '-c', 'import PIL, numpy'], capture_output=True).returncode == 0: return p
    raise RuntimeError('set SB_PY to a Python with Pillow and numpy')


_py = None
def _helper(cmd, arg):
    global _py
    _py = _py or python()
    tmp = f'/tmp/sbscan-{os.getpid()}.pkl'; pickle.dump(arg, open(tmp, 'wb'))
    subprocess.run([_py, os.path.abspath(__file__), cmd, tmp], check=True)
    out = pickle.load(open(tmp + '.out', 'rb')); os.remove(tmp); os.remove(tmp + '.out'); return out


# ------------------------------------------------------------------ glTF
CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def _local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1))
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1))); M[:3, 3] = n.get('translation', (0, 0, 0)); return M


def read_gltf(path):
    root = os.path.dirname(path); g = json.load(open(path))
    bufs = [open(os.path.join(root, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); k = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', dt.itemsize * k)
        r = np.ndarray((a['count'], k), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()
        return r.astype(np.float32) / np.iinfo(dt).max if a.get('normalized') else r
    def img(t): return os.path.join(root, g['images'][g['textures'][t['index']]['source']]['uri']) if t else None
    mats = []
    for m in g.get('materials', [{}]):
        p = m.get('pbrMetallicRoughness', {})
        mats.append(dict(name=m.get('name', ''), c=img(p.get('baseColorTexture')), n=img(m.get('normalTexture')), arm=img(p.get('metallicRoughnessTexture')),
                         mode=m.get('alphaMode', 'OPAQUE'), col=p.get('baseColorFactor', [1, 1, 1, 1]), rough=p.get('roughnessFactor', 1.0), metal=p.get('metallicFactor', 1.0),
                         two=m.get('doubleSided', False), glass='KHR_materials_transmission' in m.get('extensions', {})))
    parts = []
    def walk(i, P, top):
        n = g['nodes'][i]; M = P @ _local(n); top = top or n.get('name', '')
        if 'mesh' in n:
            for pr in g['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                at = pr['attributes']; v = acc(at['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]
                t = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(v)).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0: t = t[:, ::-1]
                nr = acc(at['NORMAL']).astype(float) @ np.linalg.inv(M[:3, :3]); nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
                uv = acc(at['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in at else np.zeros((len(v), 2)); uv[:, 1] = 1 - uv[:, 1]
                parts.append(dict(name=n.get('name', ''), top=top, mat=pr.get('material', 0), P=v, N=nr, UV=uv, I=t))
        for c in n.get('children', []): walk(c, M, top)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4), None)
    return parts, mats


def parts_of(src):
    """Names and bounds of the pieces in a scanned set."""
    parts, _ = read_gltf(fetch(src))
    return [(p['name'], len(p['I']), p['P'].min(0).round(3).tolist(), p['P'].max(0).round(3).tolist()) for p in parts]


# ------------------------------------------------------------------ decimation that keeps UVs
def decimate(P, N, UV, I, target):
    if len(I) <= target * 1.1: return P, N, UV, I
    import bpy, bmesh
    ext = np.ptp(P, 0).max()
    _, first, inv = np.unique(np.round(P / (ext * 2e-5)).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    W = P[first]; F = inv[I]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, I = F[ok], I[ok]
    _, u = np.unique(np.sort(F, 1), axis=0, return_index=True); u.sort(); F, I = F[u], I[u]
    me = bpy.data.meshes.new('scan'); me.from_pydata(W.tolist(), [], F.tolist())
    uvl = me.uv_layers.new(name='uv')
    if len(me.loops) == F.size: uvl.data.foreach_set('uv', UV[I.ravel()].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.update()
    ob = bpy.data.objects.new('scan', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = max(.005, target / len(F)); md.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); o = ev.to_mesh(); o.calc_loop_triangles()
    nv, nt, nl = len(o.vertices), len(o.loop_triangles), len(o.loops)
    V = np.zeros(nv * 3, np.float32); o.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float)
    TL = np.zeros(nt * 3, np.int32); o.loop_triangles.foreach_get('loops', TL)
    LV = np.zeros(nl, np.int32); o.loops.foreach_get('vertex_index', LV)
    U = np.zeros(nl * 2, np.float32); o.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2).astype(float)
    ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    T3 = LV[TL].reshape(-1, 3).astype(np.int64)
    # smooth normals, split at hard creases
    fn = np.cross(V[T3[:, 1]] - V[T3[:, 0]], V[T3[:, 2]] - V[T3[:, 0]]); fu = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    order = np.argsort(T3.ravel(), kind='stable'); st = np.searchsorted(T3.ravel()[order], np.arange(nv + 1)); CN = np.zeros((nt * 3, 3))
    for v in range(nv):
        cs = order[st[v]:st[v + 1]]
        if len(cs): f = cs // 3; CN[cs] = ((fu[f] @ fu[f].T) > .5) @ fn[f]
    CN /= np.maximum(np.linalg.norm(CN, axis=1, keepdims=True), 1e-20)
    CU = U[TL]
    key = np.column_stack([T3.ravel(), np.round(CU * 4096), np.round(CN * 60)]).astype(np.int64)
    _, fi, iv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return V[T3.ravel()[fi]], CN[fi], CU[fi], iv.ravel().reshape(-1, 3)


def thin(P, N, UV, I, target, grow=1.6, seed=1):
    """Lighten foliage by dropping whole leaves and cards and enlarging those kept."""
    if len(I) <= target * 1.1: return P, N, UV, I
    ext = np.ptp(P, 0).max()
    _, inv = np.unique(np.round(P / (ext * 1e-5)).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); F = inv[I]
    lab = np.arange(inv.max() + 1)
    while True:
        m = lab[F].min(1); new = lab.copy(); np.minimum.at(new, lab[F].ravel(), np.repeat(m, 3)); new = new[new]
        if np.array_equal(new, lab): break
        lab = new
    _, isl, cnt = np.unique(lab[F[:, 0]], return_inverse=True, return_counts=True); isl = isl.ravel()
    if len(cnt) < 8: return decimate(P, N, UV, I, target)
    r = np.random.default_rng(seed); order = r.permutation(len(cnt))
    keep = np.zeros(len(cnt), bool); keep[order[np.cumsum(cnt[order]) <= target]] = True
    if not keep.any(): keep[order[0]] = True
    k = min(grow, (len(I) / cnt[keep].sum()) ** .4)
    sel = keep[isl]; T3 = I[sel]; vi, nv = np.unique(T3, return_inverse=True); vi_isl = np.zeros(len(P), np.int64); vi_isl[T3.ravel()] = np.repeat(isl[sel], 3)
    Q = P[vi].copy(); L_ = vi_isl[vi]; c = np.zeros((len(cnt), 3)); w = np.bincount(L_, minlength=len(cnt))[:, None]
    np.add.at(c, L_, Q); c /= np.maximum(w, 1)
    return c[L_] + (Q - c[L_]) * k, N[vi], UV[vi], nv.reshape(-1, 3)


# ------------------------------------------------------------------ props
_mem = {}


def _alpha(src, cpath):
    f = files(src); cands = [k for k in f if re.search(r'alpha|opacity|mask', k, re.I)]
    if not cands: return None
    stem = re.sub(r'_(diff|diffuse|col|basecolor)[^/]*$', '', os.path.basename(cpath), flags=re.I)
    pre = stem[len(src):].strip('_') if stem.startswith(src) else ''
    pick = [k for k in cands if pre and pre.lower() in k.lower()] or [k for k in cands if k.lower() in ('alpha', 'opacity', 'mask')] or cands
    e = f[pick[0]].get('1k') or next(iter(f[pick[0]].values())); fmt = 'png' if 'png' in e else 'jpg'
    return _get(e[fmt]['url'], f'{CACHE}/models/{src}/textures/{pick[0]}.{fmt}')


def load(src, tris=1200, only=None, drop=None, ry=0, origin='base', glass=False, cut=None, leaves=False):
    """-> list of pieces {P, N, UV, I, C, metal, tex} in metres, standing on y=0."""
    key = hashlib.md5(repr((src, tris, only, drop, ry, origin, glass, cut, 3) + (('leaves2',) if leaves else ())).encode()).hexdigest()[:12]
    if key in _mem: return _mem[key]
    cp = f'{CACHE}/models/{src}/lod-{key}.pkl'
    if os.path.exists(cp): _mem[key] = pickle.load(open(cp, 'rb')); return _mem[key]
    parts, mats = read_gltf(fetch(src))
    if only: parts = [p for p in parts if re.search(only, p['name']) or re.search(only, p['top'] or '')]
    if drop: parts = [p for p in parts if not re.search(drop, p['name'])]
    isg = lambda m: m['glass'] or 'glass' in m['name'].lower()
    if not glass: parts = [p for p in parts if not isg(mats[p['mat']])] or parts
    if not parts: raise ValueError(f'{src}: nothing selected')
    total = sum(len(p['I']) for p in parts); by = {}
    for p in parts: by.setdefault(p['mat'], []).append(p)
    out = []
    for mi, ps in by.items():
        m = mats[mi]; off = np.cumsum([0] + [len(p['P']) for p in ps[:-1]])
        P, N, UV = (np.concatenate([p[k] for p in ps]) for k in 'P N UV'.split()); I = np.concatenate([p['I'] + o for p, o in zip(ps, off)])
        UV = UV - np.floor(UV.min(0) + .02)
        goal = max(24, int(tris * len(I) / total))
        if leaves and m['mode'] != 'OPAQUE': P, N, UV, I = thin(P, N, UV, I, goal)
        elif leaves: P, N, UV, I = decimate(*thin(P, N, UV, I, goal * 3, 1.2), goal)
        else: P, N, UV, I = decimate(P, N, UV, I, goal)
        if not len(I): continue
        tex = dict(src=src, c=m['c'], n=m['n'], arm=m['arm'], col=m['col'][:3], rough=m['rough'], metal=m['metal'], a=None)
        if m['c'] and (cut or (cut is None and m['mode'] != 'OPAQUE')) and not isg(m): tex['a'] = _alpha(src, m['c'])
        s = _helper('sample', (tex, UV))
        out.append(dict(P=P, N=N, UV=np.clip(UV, .003, .997), I=I, C=s['c'], metal=s['m'], tex=tex, glass=isg(m), two=bool(m['two'] or tex['a'])))
    a = math.radians(ry); c, s_ = math.cos(a), math.sin(a); Rm = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]])
    for o in out: o['P'] = o['P'] @ Rm.T; o['N'] = o['N'] @ Rm.T
    A = np.concatenate([o['P'] for o in out]); lo, hi = A.min(0), A.max(0); mid = (lo + hi) / 2
    sh = {'base': (mid[0], lo[1], mid[2]), 'top': (mid[0], hi[1], mid[2]), 'wall': (mid[0], mid[1], lo[2]), 'wallbase': (mid[0], lo[1], lo[2]), 'mid': mid, 'none': (0, 0, 0)}[origin]
    for o in out: o['P'] = o['P'] - np.array(sh)
    pickle.dump(out, open(cp, 'wb')); _mem[key] = out
    return out


def prop_size(src, **k):
    A = np.concatenate([o['P'] for o in load(src, **{a: b for a, b in k.items() if a in ('tris', 'only', 'drop', 'ry', 'origin', 'glass', 'cut', 'leaves')})])
    return A.max(0) - A.min(0)


def prop(m, src, p=(0, 0, 0), yaw=0, s=1, tris=1200, res=256, tint='#ffffff', fit=None, h=None, rot=None, lo=.3, metal=None, sat=1., gain=1., warp=None, tone=None, **k):
    """Place a scanned prop. `fit` scales its longest side, `h` its height, to that many metres.
    `sat` and `gain` adjust the scanned colour. `tone` recolours it so its mean matches that colour. `leaves` thins foliage card by card. `warp(P)` reshapes it before placing. Returns the placed size."""
    import mk
    pieces = load(src, tris if m.hi else max(40, int(tris * lo)), **k)
    A = np.concatenate([o['P'] for o in pieces]); size = A.max(0) - A.min(0)
    if fit: s = fit / size.max()
    if h: s = h / size[1]
    M = mk.X(p, rot or (0, yaw, 0), s)
    reg = m.scans if hasattr(m, 'scans') else None
    if reg is None: reg = m.scans = {}
    for o in pieces:
        P, N = o['P'], o['N']
        if warp is not None:
            e = max(np.ptp(P, 0).max() * 1e-3, 1e-5); Q = warp(P.copy())
            J = np.stack([(warp(P + d) - Q) / e for d in np.eye(3) * e], 2) + np.eye(3) * 1e-4
            N = mk.unit(np.einsum('nji,nj->ni', np.linalg.inv(J), N)); P = Q
        if o['glass']:
            m.add(mk.G(P, N, o['UV'], o['I']), mk.glass('#20262a'), M); continue
        t = dict(o['tex'], res=res, sat=sat, gain=gain, col=[float(a * b) for a, b in zip(o['tex']['col'], mk.rgb(tint) ** 2.2)])
        tk = repr((t['c'], t['arm'], t['n'], tuple(t['col']), sat, gain, t['a']))
        if tone: t['tone'] = [float(v) for v in mk.rgb(tone) ** 2.2]; tk += tone
        if tk not in reg: reg[tk] = t
        else: reg[tk]['res'] = max(reg[tk]['res'], res)
        mt = mk.Mat('paint', tint, .5, 0, wear=0, grime=.1, tile=1, kind='cut' if t['a'] else 'scan'); mt.scan = tk
        C = np.ones((len(o['P']), 4)); C[:, :3] = mk.rgb(tone) if tone else np.clip(o['C'] * gain ** .45, 0, 1)  # only a light baker reads this
        g = mk.G(P, N, o['UV'], o['I'], None, C)
        if o['two'] and t['a']:
            if k.get('leaves'):
                # foliage shades as one soft mass: normals lean outward from its heart on both faces
                ctr = (A.min(0) + A.max(0)) / 2 - (0, size[1] * .25, 0); out = mk.unit(o['P'] - ctr + (0, size[1] * .3, 0))
                Nf = mk.unit(N * .35 + out); g = mk.cat([mk.G(P, Nf, o['UV'], o['I'], None, C), mk.G(P, Nf, o['UV'], o['I'][:, ::-1], None, C)])
            else: g = g.two()
        w = m.add(g, mt, M, uvoff=(0, 0))
        if w is not None and len(w.P):
            w.UV = o['UV'].copy() if len(w.P) == len(o['UV']) else np.concatenate([o['UV'], o['UV']])
            mv = o['metal'] if metal is None else np.full(len(o['P']), metal)
            mt.vmetal = mv if len(w.P) == len(mv) else np.concatenate([mv, mv])
    if hasattr(m, 'clutter'): m.clutter += 1
    return size * (s if np.isscalar(s) else np.array(s))


def baked(m, g, key, c, n=None, arm=None, mean='#808080', metal=0., res=512, src=None, M=None, cut=None, grime=.1):
    """Add geometry carrying its own baked maps, packed into the model's atlas beside the scanned props.
    g.UV runs 0..1 over the maps. `c`, `n` (OpenGL normal) and `arm` are image paths."""
    import mk
    reg = m.scans if hasattr(m, 'scans') else None
    if reg is None: reg = m.scans = {}
    tk = 'baked:' + key
    reg[tk] = dict(src=src, c=c, n=n, arm=arm, col=[1, 1, 1], rough=1., metal=1., a=cut, res=max(res, reg.get(tk, {}).get('res', 0)), sat=1., gain=1.)
    mt = mk.Mat('paint', mean, .5, metal, wear=0, grime=grime, tile=1, kind='cut' if cut else 'scan'); mt.scan = tk
    uv = np.clip(g.UV, .003, .997)
    w = m.add(g, mt, M, uvoff=(0, 0))
    if w is not None and len(w.P): w.UV = uv.copy()
    return w


class Atlas:
    """Shared by every level of detail and instanced piece of one export."""
    def __init__(self, cap=2048): self.tex = {}; self.cap = cap; self.rect = None

    def collect(self, m):
        for k, t in getattr(m, 'scans', {}).items():
            if k in self.tex: self.tex[k]['res'] = max(self.tex[k]['res'], t['res'])
            else: self.tex[k] = dict(t)

    def layout(self):
        if not self.tex: return
        keys = sorted(self.tex, key=lambda k: (-self.tex[k]['res'], k)); area = sum(self.tex[k]['res'] ** 2 for k in keys)
        sc = 1.
        while area * sc * sc > self.cap * self.cap * .95: sc /= 2
        W = 256
        while W * W < area * sc * sc: W *= 2
        while True:
            x = y = row = 0; R = {}
            for k in keys:
                r = max(32, int(self.tex[k]['res'] * sc))
                if x + r > W: x = 0; y += row; row = 0
                R[k] = (x, y, r); x += r; row = max(row, r)
            H = 1 << max(5, math.ceil(math.log2(y + row)))
            if H <= W: break
            W *= 2
        self.rect, self.W, self.H = R, W, H

    def remap(self, d):
        """Move the UVs of scanned vertices in a merged mesh into the atlas."""
        S_ = d.pop('S', None)
        if S_ is None: return d
        for i, k in enumerate(d.pop('SK')):
            x, y, r = self.rect[k]; w = S_ == i; uv = d['UV'][w]
            # image rows run down; v runs up
            d['UV'][w] = np.column_stack([(x + uv[:, 0] * r) / self.W, 1 - (y + (1 - uv[:, 1]) * r) / self.H]) * UVK
        return d

    def write(self, path):
        if not self.tex: return None
        _helper('pack', (path, self.W, self.H, [(self.tex[k], self.rect[k]) for k in self.tex]))
        return {'w': self.W, 'h': self.H, 'src': sorted({t['src'] for t in self.tex.values() if t['src']}), 'cut': any(t['a'] for t in self.tex.values())}


# ------------------------------------------------------------------ image side (Pillow)
def _maps(t, res):
    from PIL import Image
    def im(p, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((res, res), Image.LANCZOS), np.float32) / 255
    col = np.array(t['col'], np.float32)
    c = (im(t['c']) ** 2.2 if t['c'] else np.ones((res, res, 3), np.float32)) * col
    if t['arm']:
        a = im(t['arm']); r = a[..., 1] * t['rough']; mt = a[..., 2] * t['metal']
        if '_arm' in t['arm']: c = c * (.5 + .5 * a[..., :1])
    else: r = np.full((res, res), t['rough'], np.float32); mt = np.full((res, res), t['metal'], np.float32)
    n = im(t['n'])[..., :2] if t['n'] else np.full((res, res, 2), .5, np.float32)
    al = im(t['a'], 'L') if t.get('a') else None
    g = (c * [.3, .6, .1]).sum(-1, keepdims=True); c = g + (c - g) * t.get('sat', 1)
    if t.get('tone'):
        w = (al > .5) if al is not None and (al > .5).any() else np.ones(c.shape[:2], bool)
        c = c * (np.array(t['tone'], np.float32) / np.maximum(c[w].mean(0), 1e-4))
    c = np.clip(c * t.get('gain', 1), 0, 1)
    if al is not None:
        # carry colour out under the cut edge so that smaller mips do not darken
        from scipy import ndimage
        w = (al > .4).astype(np.float32)
        if 0 < w.mean() < 1:
            idx = ndimage.distance_transform_edt(w < .5, return_distances=False, return_indices=True); c = c[idx[0], idx[1]]
        al = np.clip(al * 1.25, 0, 1)
    return c, n, r, mt, al


if __name__ == '__main__':
    cmd, f = sys.argv[1], sys.argv[2]; arg = pickle.load(open(f, 'rb'))
    if cmd == 'sample':
        t, UV = arg; c, n, r, mt, al = _maps(t, 64)
        x = np.clip((UV[:, 0] * 64).astype(int), 0, 63); y = np.clip(((1 - UV[:, 1]) * 64).astype(int), 0, 63)
        cc = c[y, x]; cc = cc * .6 + c.reshape(-1, 3).mean(0) * .4
        out = {'c': np.clip(cc, 0, 1) ** (1 / 2.2), 'm': np.round(mt[y, x] * 4) / 4}
    else:
        from PIL import Image
        path, W, H, L = arg; cut = any(t['a'] for t, _ in L)
        A = np.zeros((H, W, 4 if cut else 3), np.uint8); B = np.zeros((H, W, 3), np.uint8); B[...] = 128
        q = lambda v: (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)
        for t, (x, y, r) in L:
            c, n, ro, mt, al = _maps(t, r)
            A[y:y + r, x:x + r, :3] = q(np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055))
            if cut: A[y:y + r, x:x + r, 3] = 255 if al is None else q(al)
            B[y:y + r, x:x + r] = q(np.dstack([n, np.clip(ro, .05, 1)]))
        Image.fromarray(A).save(path + '_sa.webp', quality=80, method=6)
        Image.fromarray(B).save(path + '_sn.webp', quality=70, method=6)
        out = [os.path.getsize(path + s) // 1024 for s in ('_sa.webp', '_sn.webp')]; print('ATLAS', os.path.basename(path), W, H, out, 'K')
    pickle.dump(out, open(f + '.out', 'wb'))
