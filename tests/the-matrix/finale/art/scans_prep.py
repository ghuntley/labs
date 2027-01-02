"""Fetch CC0 models from Poly Haven, reduce them and pack their textures into one atlas per set.
Run by scans.py from inside a build script; needs numpy, Pillow, scipy and meshoptimizer.
  python3 scans_prep.py job.json
  python3 scans_prep.py --list <id>     show the parts of a model
Downloads are cached in $PH_CACHE/models (default /tmp/ph/dl/models)."""
import os, sys, json, re, subprocess, tempfile, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *

CACHE = os.path.join(os.environ.get('PH_CACHE', '/tmp/ph/dl'), 'models'); os.makedirs(CACHE, exist_ok=True)
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for i in range(4):
            try:
                data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-finale-build'}), timeout=180).read(); break
            except Exception:
                if i == 3: raise
        open(path + '.part', 'wb').write(data); os.replace(path + '.part', path)
    return path


def fetch(pid, res='1k'):
    d = os.path.join(CACHE, pid)
    info = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{d}/files.json')))
    g = info['gltf'][res]['gltf']; root = f'{d}/{res}'
    main = get(g['url'], f'{root}/{pid}.gltf')
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda kv: get(kv[1]['url'], f'{root}/{kv[0]}'), g.get('include', {}).items()))
    get(f'https://api.polyhaven.com/info/{pid}', f'{d}/info.json')
    return main, root, info


class Gltf:
    def __init__(self, path, root):
        self.J = json.load(open(path)); self.root = root
        self.buf = [open(os.path.join(root, urllib.parse.unquote(b['uri'])), 'rb').read() for b in self.J['buffers']]

    def acc(self, i):
        a = self.J['accessors'][i]; v = self.J['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
        out = np.ndarray((a['count'], n), dt, self.buf[v['buffer']], off, (stride, dt.itemsize)).astype(np.float64 if dt.kind == 'f' else np.int64)
        if a.get('normalized'): out = out / float(np.iinfo(dt).max)
        return out

    def image(self, t):
        if t is None: return None
        src = self.J['textures'][t['index']].get('source')
        return None if src is None else os.path.join(self.root, urllib.parse.unquote(self.J['images'][src]['uri']))

    def nodes(self):
        def walk(i, M, path):
            n = self.J['nodes'][i]
            if 'matrix' in n: L = np.array(n['matrix']).reshape(4, 4).T
            else:
                x, y, z, w = n.get('rotation', (0, 0, 0, 1)); L = np.eye(4)
                L[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * n.get('scale', (1, 1, 1))
                L[:3, 3] = n.get('translation', (0, 0, 0))
            W = M @ L; name = n.get('name', str(i))
            if 'mesh' in n: yield name, W, self.J['meshes'][n['mesh']]
            for c in n.get('children', []): yield from walk(c, W, path + [name])
        for i in self.J['scenes'][self.J.get('scene', 0)]['nodes']: yield from walk(i, np.eye(4), [])

    def parts(self, pick=None, drop=None):
        """[(node, material index, verts (n, 8), faces)] in model space."""
        out = []
        for name, W, mesh in self.nodes():
            if pick and not re.search(pick, name): continue
            if drop and re.search(drop, name): continue
            for p in mesh['primitives']:
                if p.get('mode', 4) != 4: continue
                at = p['attributes']; P = self.acc(at['POSITION']); N = self.acc(at['NORMAL']) if 'NORMAL' in at else np.tile([0, 1., 0], (len(P), 1))
                U = self.acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.full((len(P), 2), .5)
                F = (self.acc(p['indices']) if 'indices' in p else np.arange(len(P))).reshape(-1, 3)
                P = P @ W[:3, :3].T + W[:3, 3]; N = N @ np.linalg.inv(W[:3, :3]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
                if np.linalg.det(W[:3, :3]) < 0: F = F[:, ::-1]
                out.append((name, p.get('material', -1), np.c_[P, N, U], F))
        return out


def material(G, i, info):
    if i < 0: return dict(c=None, n=None, o=None, base=[.5, .5, .5, 1], rough=.7, metal=0, alpha=False)
    m = G.J['materials'][i]; p = m.get('pbrMetallicRoughness', {})
    c, o = G.image(p.get('baseColorTexture')), G.image(p.get('metallicRoughnessTexture'))
    alpha = m.get('alphaMode', 'OPAQUE') != 'OPAQUE'
    glass = 'KHR_materials_transmission' in m.get('extensions', {}) or (alpha and c is None)
    amap = None
    if alpha:
        for k, v in info.items():
            if k.lower().endswith(('alpha', 'opacity', 'mask')) and '1k' in v:
                f = v['1k'].get('png') or v['1k'].get('jpg'); amap = get(f['url'], os.path.join(G.root, 'alpha_' + k + os.path.splitext(f['url'])[1])); break
    return dict(c=c, n=G.image(m.get('normalTexture')), o=o, ao=bool(o and 'arm' in o.lower()) or 'occlusionTexture' in m, base=p.get('baseColorFactor', [1, 1, 1, 1]),
                rough=p.get('roughnessFactor', 1), metal=p.get('metallicFactor', 1), alpha=alpha and not glass, amap=amap, glass=glass, name=m.get('name', ''))


def layout(sizes, W):
    """Shelf packing of squares, largest first. Returns positions and the height used."""
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i]); pos = [None] * len(sizes); x = y = row = 0
    for i in order:
        s = sizes[i]
        if x + s > W: x = 0; y += row; row = 0
        pos[i] = (x, y); x += s; row = max(row, s)
    return pos, y + row


def tile(path, s, fill):
    if not path: return np.ones((s, s, 3), np.float32) * np.array(fill, np.float32)
    return arr(Image.open(path).convert('RGB').resize((s, s), Image.LANCZOS))


def grade(c, o):
    l = (c @ np.array([.3, .59, .11], np.float32))[..., None]
    c = l + (c - l) * o.get('sat', 1)
    if o.get('con', 1) != 1: m = l.mean(); c = m + (c - m) * o['con']
    if o.get('tint'): c = c * hexc(o['tint'])
    if o.get('mean'): c = c * (o['mean'] / max(float(l.mean()), 1e-3))
    return np.clip(c * o.get('gain', 1), 0, 1)


def prep(job):
    name, W, items = job['name'], job['size'], job['items']
    ids = sorted({(it['id'], it.get('res', '1k')) for it in items})
    with ThreadPoolExecutor(4) as ex: src = dict(zip(ids, ex.map(lambda k: fetch(*k), ids)))
    G = {k: Gltf(v[0], v[1]) for k, v in src.items()}
    cells, meshes, alpha = {}, {}, False
    for it in items:
        k = (it['id'], it.get('res', '1k')); parts = G[k].parts(it.get('pick'), it.get('drop'))
        if not parts: raise SystemExit(f"{it['id']}: no parts match {it.get('pick')}")
        by = {}
        for _, mi, V, F in parts:
            m = material(G[k], mi, src[k][2])
            if m.get('glass') and not it.get('glass'): continue
            g = {q: it[q] for q in ('sat', 'con', 'tint', 'mean', 'gain', 'rough', 'metal') if q in it}
            key = json.dumps([m['c'], m['n'], m['o'], m['base'], m['rough'], m['metal'], g], sort_keys=True)
            c = cells.setdefault(key, dict(m=m, g=g, px=0, lo=np.array([9., 9.]), hi=np.array([-9., -9.])))
            c['px'] = max(c['px'], it.get('px', 256))
            # bring whole-tile offsets back into 0..1
            U = V[:, 6:8]; U -= np.floor(U.min(0) + 1e-3)
            c['lo'] = np.minimum(c['lo'], U.min(0)); c['hi'] = np.maximum(c['hi'], U.max(0))
            alpha |= m['alpha']
            by.setdefault(key, []).append((V, F))
        meshes[it['key']] = {key: (np.vstack([v for v, _ in L]), np.vstack([f + o for (_, f), o in zip(L, np.cumsum([0] + [len(v) for v, _ in L]))])) for key, L in by.items()}

    # reduce
    tmp = tempfile.mkdtemp(prefix='scans_'); jobs = []
    for it in items:
        M = meshes[it['key']]; total = sum(len(F) for _, F in M.values()); want = it.get('tris', 1500)
        if total <= want * 1.1: continue
        for key, (V, F) in M.items():
            t = max(12, int(want * len(F) / total))
            if t >= len(F): continue
            f = f'{tmp}/{len(jobs)}'; open(f, 'wb').write(V.astype('<f4').tobytes() + F.astype('<u4').tobytes())
            jobs.append({'in': f, 'out': f + '.o', 'verts': len(V), 'tris': len(F), 'target': t, 'at': (it['key'], key)})
    if jobs:
        json.dump(jobs, open(f'{tmp}/job.json', 'w')); subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), f'{tmp}/job.json'], check=True)
        for j in jobs:
            V, _ = meshes[j['at'][0]][j['at'][1]]; F = np.fromfile(j['out'], '<u4').astype(np.int64).reshape(-1, 3)
            u, inv = np.unique(F, return_inverse=True); meshes[j['at'][0]][j['at'][1]] = (V[u], inv.reshape(-1, 3))

    # atlas
    keys = list(cells); H = job.get('height', W); k = 1.0
    while True:
        sizes = [max(32, int(cells[q]['px'] * k) // 8 * 8) for q in keys]; pos, used = layout(sizes, W)
        if used <= H: break
        k *= .93
    if k < 1: print(f'[{name}] atlas scaled to {k:.2f}')
    if not job.get('height') and used <= W // 2: H = W // 2
    C = np.zeros((H, W, 4), np.float32); C[..., 3] = 1; C[..., :3] = .3
    N = np.zeros((H, W, 3), np.float32); N[...] = (.5, .5, 1); O = np.zeros((H, W, 3), np.float32); O[...] = (1, .7, 0)
    pad = 4
    for q, s, (x, y) in zip(keys, sizes, pos):
        c = cells[q]; m, g = c['m'], c['g']; i = s - 2 * pad
        base = np.array(m['base'], np.float32)
        col = tile(m['c'], i, (1, 1, 1)) * base[:3] ** (1 / 2.2); col = grade(col, g)
        a = np.ones((i, i), np.float32)
        if m['alpha']:
            im = Image.open(m['amap'] or m['c'])
            if m['amap']: a = arr(im.convert('L').resize((i, i), Image.LANCZOS))
            elif im.mode in ('RGBA', 'LA'): a = arr(im.getchannel('A').resize((i, i), Image.LANCZOS))
        nrm = tile(m['n'], i, (.5, .5, 1))
        orm = tile(m['o'], i, (1, 1, 1)).copy()
        if not m.get('ao'): orm[..., 0] = 1
        orm[..., 0] = .35 + .65 * orm[..., 0]
        orm[..., 1] = np.clip(orm[..., 1] * m['rough'] * g.get('rough', 1), .04, 1); orm[..., 2] = np.clip(orm[..., 2] * m['metal'] * g.get('metal', 1), 0, 1)
        P = lambda t: np.pad(t, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
        C[y:y + s, x:x + s] = P(np.dstack([col, a])); N[y:y + s, x:x + s] = P(nrm); O[y:y + s, x:x + s] = P(orm)
        c['rect'] = ((x + pad) / W, (y + pad) / H, i / W, i / H)
    q = job.get('q', 72)
    save(name + '_c', C if alpha else C[..., :3], q)
    save(name + '_n', N, 80, W if job.get('fulln') else W // 2)
    save(name + '_o', O, 75, W // 2)
    manifest()

    out = {}
    for it in items:
        Vs, Fs, o = [], [], 0
        for key, (V, F) in meshes[it['key']].items():
            u0, v0, du, dv = cells[key]['rect']; V = V.copy(); U = np.clip(V[:, 6:8], 0, 1)
            V[:, 6] = u0 + U[:, 0] * du; V[:, 7] = 1 - (v0 + U[:, 1] * dv)   # kit UVs run upward
            Vs.append(V); Fs.append(F + o); o += len(V)
        V = np.vstack(Vs); F = np.vstack(Fs)
        out[it['key'] + '.v'] = V.astype('f4'); out[it['key'] + '.f'] = F.astype('i4')
        print(f"   {it['key']:16s} {it['id']:28s} {len(F):6d} tris  size {np.round(np.ptp(V[:, :3], 0), 2)}")
    np.savez(job['out'], **out, alpha=np.array([alpha]))
    credits = {pid: json.load(open(f'{CACHE}/{pid}/info.json')) for pid, _ in ids}
    d = os.path.join(HERE, 'extra'); os.makedirs(d, exist_ok=True)
    json.dump({pid: {'name': c['name'], 'authors': sorted(c.get('authors', {}))} for pid, c in credits.items()}, open(os.path.join(d, f'{name}.scans.json'), 'w'), indent=0, sort_keys=True)


if __name__ == '__main__':
    if sys.argv[1] == '--list':
        for pid in sys.argv[2:]:
            p, r, info = fetch(pid); G = Gltf(p, r)
            for n, mi, V, F in G.parts():
                m = material(G, mi, info); print(f"{pid}: {n:40s} {len(F):6d} lo {np.round(V[:, :3].min(0), 2)} hi {np.round(V[:, :3].max(0), 2)} mat {m.get('name')}{' alpha' if m['alpha'] else ''}{' glass' if m.get('glass') else ''} uv {np.round(V[:, 6:].min(0), 2)}..{np.round(V[:, 6:].max(0), 2)}")
    else: prep(json.load(open(sys.argv[1])))
