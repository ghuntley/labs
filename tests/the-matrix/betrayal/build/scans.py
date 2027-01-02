"""Scanned CC0 props from Poly Haven, simplified and packed into one texture atlas per set or kit.

    A = scans.Atlas(G, 'oracle_props', px=2048)
    tv = A.get('Television_01', px=384, tris=2500, lo=700)
    tv.put(1, 0, 2, ry=0.4)
    A.get('potted_plant_02').put(0, 0, 0, h=0.8)

Props stand on y = 0 centred over the origin and face +Z, like the builders in props.py.
Browse what exists with `python3 scans.py list [regex]` and `python3 scans.py sheet out.jpg id id ...`.
"""
import io, json, math, os, re, shutil, struct, subprocess, sys, tempfile, hashlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('PH_CACHE', '/tmp/ph')
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/betrayal/tex'))
USED = {}


def fetch(u, o):
    if not os.path.exists(o):
        os.makedirs(os.path.dirname(o), exist_ok=True); tmp = f'{o}.{os.getpid()}'
        subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'matrix-build/1.0', u, '-o', tmp], check=True); os.replace(tmp, o)
    return o


def catalogue(): return json.load(open(fetch('https://api.polyhaven.com/assets?t=models', f'{CACHE}/models.json')))


def source(ident, res='1k'):
    d = f'{CACHE}/m/{ident}'; F = json.load(open(fetch(f'https://api.polyhaven.com/files/{ident}', f'{d}/files.json')))
    e = F['gltf'][res]['gltf']; p = fetch(e['url'], f'{d}/{ident}_{res}.gltf')
    for rel, f in e['include'].items(): fetch(f['url'], f'{d}/{rel}')
    return p, F


# ---------------------------------------------------------------- glTF reading
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read(path):
    """Returns (json, [buffers])."""
    if path.endswith('.glb'):
        b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; J = json.loads(b[20:20 + n])
        m = struct.unpack_from('<I', b, 20 + n)[0]; return J, [b[28 + n:28 + n + m]]
    J = json.load(open(path)); d = os.path.dirname(path)
    return J, [open(os.path.join(d, b['uri']), 'rb').read() for b in J['buffers']]


def acc(J, B, i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize * n)
    x = np.ndarray((a['count'], n), t, B[v['buffer']], off, (st, t.itemsize)).astype(np.float64 if t.kind == 'f' or a.get('normalized') else np.int64)
    if a.get('normalized'): x = np.maximum(x / np.iinfo(t).max, -1)
    return x


def local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1)); M = np.eye(4)
    M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', (1, 1, 1)))
    M[:3, 3] = n.get('translation', (0, 0, 0)); return M


def prims(path):
    """Every primitive in scene space: dict(node, mat, V, N, UV (v up), F)."""
    J, B = read(path); out = []
    def walk(i, P, trail):
        n = J['nodes'][i]; M = P @ local(n); name = trail + '/' + n.get('name', str(i))
        if 'mesh' in n:
            for p in J['meshes'][n['mesh']]['primitives']:
                if p.get('mode', 4) != 4: continue
                A = p['attributes']; V = acc(J, B, A['POSITION']); F = acc(J, B, p['indices']).reshape(-1, 3) if 'indices' in p else np.arange(len(V)).reshape(-1, 3)
                N = acc(J, B, A['NORMAL']) if 'NORMAL' in A else vnormals(V, F)
                UV = acc(J, B, A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(V), 2))
                N = N @ np.linalg.inv(M[:3, :3]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
                if np.linalg.det(M[:3, :3]) < 0: F = F[:, ::-1]
                out.append(dict(node=name[1:], mat=p.get('material', -1), V=V @ M[:3, :3].T + M[:3, 3], N=N, UV=np.stack([UV[:, 0], 1 - UV[:, 1]], 1), F=F))
        for c in n.get('children', ()): walk(c, M, name)
    for i in J['scenes'][J.get('scene', 0)]['nodes']: walk(i, np.eye(4), '')
    return J, out


def vnormals(V, F):
    N = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for i in range(3): np.add.at(N, F[:, i], f)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def glb(path, parts):
    """Write a plain GLB of [{V,N,UV,F}], one named material per part."""
    blob = bytearray(); views, accs, pr = [], [], []
    def put(a, t, ct, target):
        a = np.ascontiguousarray(a); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes())
        d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=t)
        if t == 'VEC3': d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        accs.append(d); return len(accs) - 1
    for i, p in enumerate(parts):
        uv = np.stack([p['UV'][:, 0], 1 - p['UV'][:, 1]], 1)
        pr.append(dict(attributes=dict(POSITION=put(p['V'].astype(np.float32), 'VEC3', 5126, 34962), NORMAL=put(p['N'].astype(np.float32), 'VEC3', 5126, 34962), TEXCOORD_0=put(uv.astype(np.float32), 'VEC2', 5126, 34962)),
                       indices=put(p['F'].astype(np.uint32).ravel(), 'SCALAR', 5125, 34963), material=i))
    J = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], meshes=[dict(primitives=pr)], materials=[dict(name=f'm{i}') for i in range(len(parts))],
                        accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode()
    J += b' ' * (-len(J) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(J) + len(blob)) + struct.pack('<II', len(J), 0x4E4F534A) + J + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def simplify(parts, target, err=0.03):
    """Reduce a list of parts to about `target` triangles with meshoptimizer, keeping UV seams where it can."""
    n = sum(len(p['F']) for p in parts)
    if not target or n <= target * 1.1: return parts
    h = hashlib.md5(b''.join(p['V'].astype(np.float32).tobytes() + p['F'].astype(np.int32).tobytes() for p in parts) + f'{target}/{err}'.encode()).hexdigest()[:16]
    o = f'{CACHE}/lod/{h}.glb'
    if not os.path.exists(o):
        os.makedirs(os.path.dirname(o), exist_ok=True); d = tempfile.mkdtemp(); glb(f'{d}/a.glb', parts)
        pack = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/pw/node_modules/.bin/gltfpack'
        base = [pack, '-i', f'{d}/a.glb', '-o', f'{d}/b.glb', '-noq', '-km', '-kv', '-si', f'{target / n:.4f}']
        for extra in (['-se', str(err)], ['-se', str(err * 2), '-sp'], ['-se', '0.2', '-sp']):
            subprocess.run(base + extra, check=True, stdout=subprocess.DEVNULL)
            if sum(len(p['F']) for p in prims(f'{d}/b.glb')[1]) <= target * 1.35: break
        shutil.move(f'{d}/b.glb', o); shutil.rmtree(d)
    J, out = prims(o); res = []
    for p in out:
        i = int(J['materials'][p['mat']]['name'][1:]); res.append({**parts[i], 'V': p['V'], 'N': p['N'], 'UV': p['UV'], 'F': p['F']})
    return res


# ---------------------------------------------------------------- materials of a source model
def _image(J, d, ref):
    if not ref: return None
    t = J['textures'][ref['index']]; im = J['images'][t['source']]
    return os.path.join(d, im['uri']) if 'uri' in im else None


def _find(F, ident, stem, kinds):
    """A side map (alpha, ao) that the glTF left out."""
    low = {k.lower(): k for k in F}
    for k in kinds:
        for c in ((f'{stem}_{k}',) if stem else (k,)):
            if c in low:
                e = F[low[c]]['1k']; e = e.get('png') or e.get('jpg')
                return fetch(e['url'], f'{CACHE}/m/{ident}/x_{low[c]}' + os.path.splitext(e['url'])[1])
    return None


def materials(ident, J, F, d):
    out = []
    for i, m in enumerate(J.get('materials', [])):
        p = m.get('pbrMetallicRoughness', {}); name = m.get('name', f'm{i}')
        diff, mr, nor = _image(J, d, p.get('baseColorTexture')), _image(J, d, p.get('metallicRoughnessTexture')), _image(J, d, m.get('normalTexture'))
        stem = ''
        if diff:
            b = os.path.basename(diff); mm = re.match(re.escape(ident) + r'_(?:(.+)_)?(?:diff|diffuse|col)[^/]*$', b, re.I)
            stem = (mm.group(1) or '').lower() if mm else ''
        mode = m.get('alphaMode', 'OPAQUE'); ext = m.get('extensions', {})
        kind = 'cut' if mode == 'MASK' else 'glass' if (mode == 'BLEND' and 'glass' in name.lower()) or 'KHR_materials_transmission' in ext else 'cut' if mode == 'BLEND' else 'std'
        alpha = _find(F, ident, stem, ('alpha', 'opacity', 'mask')) if kind == 'cut' else None
        if kind == 'cut' and not alpha and not (diff and diff.endswith('.png')): kind = 'glass' if mode == 'BLEND' else 'std'
        if 'flame' in name.lower(): kind = 'skip'
        ao = _image(J, d, m.get('occlusionTexture')) or (_find(F, ident, stem, ('ao',)) if mr and '_arm' not in mr else None)
        out.append(dict(name=name, kind=kind, diff=diff, mr=mr, nor=nor, alpha=alpha, ao=ao, base=p.get('baseColorFactor', [1, 1, 1, 1])[:3],
                        rough=p.get('roughnessFactor', 1.0), metal=p.get('metallicFactor', 1.0), emit=m.get('emissiveFactor')))
    return out


_models = {}
def model(ident):
    if ident not in _models:
        p, F = source(ident); J, P = prims(p); _models[ident] = (materials(ident, J, F, os.path.dirname(p)), P)
    return _models[ident]


# ---------------------------------------------------------------- atlas
class Atlas:
    """One shared texture set for the scanned props of a build. `px` is the largest side; cells shrink to fit.
    kind: finish kind for the whole atlas. `npx`, `opx`: size of the normal and surface maps."""
    def __init__(s, G, name, px=2048, npx=None, opx=None, kind='wood', finish=None, q=72, cap=1024, bump=1.0):
        import mats
        s.G, s.name, s.px, s.npx, s.opx, s.q = G, name, px, npx or px // 2, opx or px // 2, q
        s.cells, s.props, s.used = {}, {}, set()
        fin = {'wear': 0.15, 'imperfect': 0.3, 'weather': 0.3, **(finish or {})}
        s.mat = mats.surf(name, kind, 0, metal=True, bump=bump, finish=fin, cap=cap, nobevel=True)
        s.cut = mats.surf(name + '_cut', 'organic', 0, tex=name, metal=True, bump=bump, cut=0.5, finish={'sss': 0.5, 'wear': 0, 'weather': 0.1}, cap=cap)
        s.keys = {mats.key(s.mat): 'std', mats.key(s.cut): 'cut'}
        G.done.append(s.finish)

    def get(s, ident, px=256, tris=3000, lo=None, part=None, drop=None, turn=0.0, grade=None, tag='', glass='glass', swap=None, origin='base', rough=None, metal=1.0, res='1k', err=0.03):
        """A prop. px: side of its atlas cell. tris: budget on high tiers; lo: budget elsewhere (omit to share one mesh).
        part / drop: regex on node names to keep or leave out. turn: yaw in radians that brings its front to +Z.
        grade: dict(gain, sat, con, tint, mean) as in texlib.grade, adjusting its colour. swap: {regex on material name: builder material}.
        origin: 'base', 'centre', 'top' or 'keep'. rough: (lo, hi) range to remap roughness into."""
        if (grade or rough or metal != 1.0) and not tag: tag = json.dumps([grade, rough, metal], sort_keys=True)
        k = (ident, part, drop, turn, tag, tris, lo, origin)
        if k not in s.props: s.props[k] = Prop(s, ident, px, tris, lo, part, drop, turn, grade, tag, glass, swap or {}, origin, rough, metal, err)
        return s.props[k]

    def cell(s, ident, m, px, tag, grade, rough, metal):
        k = (ident, m['diff'] or m['name'], m['mr'], tag)
        if k not in s.cells: s.cells[k] = dict(i=len(s.cells), m=m, px=px, grade=grade, rough=rough, metal=metal, ident=ident)
        else: s.cells[k]['px'] = max(s.cells[k]['px'], px)
        return s.cells[k]

    def finish(s, S):
        live = [c for c in s.cells.values() if c['i'] in s.used]
        if not live: return
        # Largest cells first on shelves; shrink everything until it fits.
        k = 1.0
        while True:
            size = lambda c: max(16, int(c['px'] * k) // 8 * 8)
            area = sum(size(c) ** 2 for c in live); W = 256
            while W < s.px and W * W < area: W *= 2
            x = y = row = 0; at = {}; ok = True
            for c in sorted(live, key=lambda c: (-size(c), c['i'])):
                n = size(c)
                if x + n > W: x = 0; y += row; row = 0
                if y + n > W: ok = False; break
                at[c['i']] = (x, y, n); x += n; row = max(row, n)
            if ok: break
            k *= 0.93
        H = W
        while H // 2 >= y + row and H > 256: H //= 2
        pad = 4; d = tempfile.mkdtemp(); job = []
        for c in live:
            USED.setdefault(s.name, set()).add(('Poly Haven', c['ident'], 'CC0 1.0', f'https://polyhaven.com/a/{c["ident"]}'))
            job.append(dict(at=at[c['i']], m=c['m'], grade=c['grade'], rough=c['rough'], metal=c['metal']))
        # Blender's Python has no imaging library, so the maps are composed outside it.
        json.dump(dict(name=s.name, W=W, H=H, pad=pad, k=k, q=s.q, npx=s.npx, opx=s.opx, cells=job), open(f'{d}/job.json', 'w'))
        r = subprocess.run([os.environ.get('PYTHON', 'python3'), os.path.abspath(__file__), 'compose', f'{d}/job.json'], capture_output=True, text=True, env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
        shutil.rmtree(d); print(r.stdout, end='')
        if r.returncode: raise RuntimeError(r.stderr)
        # Cell index rides in u until now.
        T = np.zeros((len(s.cells), 3))
        for i, v in at.items(): T[i] = v
        for ms in S.values():
            for key in s.keys:
                if key not in ms: continue
                uv = ms[key]['uv']; i = np.floor(uv[:, 0] / 4).astype(int); u = uv[:, 0] - i * 4 - 1; t = T[i]
                ms[key]['uv'] = np.stack([(t[:, 0] + pad + u * (t[:, 2] - 2 * pad)) / W, 1 - (t[:, 1] + pad + (1 - uv[:, 1]) * (t[:, 2] - 2 * pad)) / H], 1)


def compose(path):
    sys.path.insert(0, HERE)
    from PIL import Image
    import texlib
    J = json.load(open(path)); W, H, pad, name, q = J['W'], J['H'], J['pad'], J['name'], J['q']
    col = np.full((H, W, 4), 0.5, np.float32); col[..., 3] = 1; nor = np.zeros((H, W, 3), np.float32) + [0.5, 0.5, 1]; orm = np.zeros((H, W, 3), np.float32) + [1, 0.7, 0]
    def ld(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    cut = False
    for c in J['cells']:
        X, Y, n = c['at']; m = c['m']; e = n - 2 * pad
        base = np.array(m['base'], np.float32) ** (1 / 2.2)
        a = (ld(m['diff'], e) if m['diff'] else np.ones((e, e, 3), np.float32)) * base
        if c['grade']: a = texlib.grade(a, **c['grade'])
        al = np.ones((e, e), np.float32)
        if m['kind'] == 'cut':
            cut = True; al = ld(m['alpha'], e, 'L') if m['alpha'] else ld(m['diff'], e, 'RGBA')[..., 3]; a = texlib.bleed(a, al)
        o = ld(m['mr'], e) if m['mr'] else np.ones((e, e, 3), np.float32)
        if m['ao']: o[..., 0] = ld(m['ao'], e, 'L')
        elif not (m['mr'] and 'arm' in os.path.basename(m['mr'])): o[..., 0] = 1
        o[..., 1] *= m['rough']; o[..., 2] *= m['metal'] * c['metal']
        if c['rough']: o[..., 1] = c['rough'][0] + (c['rough'][1] - c['rough'][0]) * o[..., 1]
        o[..., 1] = np.clip(o[..., 1], 0.08, 1)
        nm = ld(m['nor'], e) if m['nor'] else np.zeros((e, e, 3), np.float32) + [0.5, 0.5, 1]
        P = lambda v: np.pad(v, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
        col[Y:Y + n, X:X + n] = P(np.dstack([a, al])); nor[Y:Y + n, X:X + n] = P(nm); orm[Y:Y + n, X:X + n] = P(o)
    texlib.save(col if cut else col[..., :3], name, q)
    sc = lambda v, t: texlib.fit(v, min(t, max(W, H)))
    texlib.save(sc(nor, J['npx']), name + '_n', q); texlib.save(sc(orm, J['opx']), name + '_o', q)
    print(f'ATLAS {name}: {len(J["cells"])} cells in {W}x{H} at {J["k"]:.2f}, {sum(os.path.getsize(f"{OUT}/{name}{t}.webp") for t in ("", "_n", "_o")) // 1024} KiB')


class Prop:
    def __init__(s, A, ident, px, tris, lo, part, drop, turn, grade, tag, glass, swap, origin, rough, metal, err):
        from geo import rotm
        s.A, s.id = A, ident; M, P = model(ident); parts = []
        for p in P:
            if part and not re.search(part, p['node']): continue
            if drop and re.search(drop, p['node']): continue
            m = M[p['mat']] if p['mat'] >= 0 else dict(name='none', kind='std', diff=None, mr=None, nor=None, alpha=None, ao=None, base=[0.5] * 3, rough=0.6, metal=0)
            over = next((v for r, v in swap.items() if re.search(r, m['name'])), None)
            if over is None and m['kind'] == 'skip': continue
            if over is None and m['kind'] == 'glass': over = glass or 'skip'
            if over == 'skip': continue
            q = dict(p)
            if over: q['to'] = over; q['cell'] = None
            else:
                c = A.cell(ident, m, px, tag, grade, rough, metal); q['cell'] = c['i']; q['to'] = A.cut if m['kind'] == 'cut' else A.mat
                uv = p['UV']
                if uv.min() < -0.02 or uv.max() > 1.02: print(f'WARN {ident}: UVs outside 0..1 in {m["name"]}, clamped')
                q['UV'] = np.clip(uv, 0, 1)
            parts.append(q)
        if not parts: raise ValueError(f'{ident}: nothing matches; nodes are {sorted({p["node"] for p in P})}')
        # merge parts that share a target
        merged = {}
        for q in parts: merged.setdefault((q['to'], q['cell']), []).append(q)
        parts = []
        for (to, c), L in merged.items():
            o = np.cumsum([0] + [len(q['V']) for q in L])
            parts.append(dict(to=to, cell=c, V=np.concatenate([q['V'] for q in L]), N=np.concatenate([q['N'] for q in L]), UV=np.concatenate([q['UV'] for q in L]), F=np.concatenate([q['F'] + o[i] for i, q in enumerate(L)])))
        R = rotm(ry=turn)
        for q in parts: q['V'] = q['V'] @ R.T; q['N'] = q['N'] @ R.T
        V = np.concatenate([q['V'] for q in parts]); a, b = V.min(0), V.max(0); c = (a + b) / 2
        off = {'base': [c[0], a[1], c[2]], 'centre': c, 'top': [c[0], b[1], c[2]], 'back': [c[0], a[1], a[2]], 'wall': [c[0], c[1], a[2]], 'keep': [0, 0, 0]}[origin]
        for q in parts: q['V'] = q['V'] - off
        s.size = tuple(float(v) for v in b - a); s.w, s.h, s.d = s.size; s.lo_, s.hi_ = a - off, b - off
        enc = lambda L: [{**q, 'UV': np.stack([q['UV'][:, 0] + 1 + 4 * q['cell'], q['UV'][:, 1]], 1) if q['cell'] is not None else q['UV']} for q in L]
        s.hi = enc(simplify(parts, tris, err)); s.lo = enc(simplify(parts, lo, err * 2)) if lo else None
        s.tris = sum(len(q['F']) for q in s.hi)

    def put(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, h=None, fit=None, stretch=False, col=None, only=None, G=None, inst=False):
        """Place the prop. h scales it to a height; fit=(w,h,d) scales it to fit inside (or fills it with stretch).
        only='hi' or 'lo' restricts it to one class of device. inst=True shares one mesh between many copies
        (see craft.instance). Returns the scale used."""
        G = G or s.A.G
        if h: sc = h / s.h
        if fit:
            r = [f / max(v, 1e-6) for f, v in zip(fit, s.size) if f] if not stretch else None
            sc = tuple((f / max(v, 1e-6)) if f else 1.0 for f, v in zip(fit, s.size)) if stretch else min(r)
        def emit(L):
            for q in L:
                if q['cell'] is not None: s.A.used.add(q['cell'])
                G.add(q['to'], q['V'], q['N'], q['UV'], q['F'], col)
        if inst:
            import craft
            with G.at(x, y, z, ry=ry, rx=rx, rz=rz, sc=sc), G.tier(only or G.tier_):
                craft.instance(G, f'{s.A.name}{list(s.A.props.values()).index(s)}{only or G.tier_}', lambda g: s.put(G=g, only=only or G.tier_ or None), col)
            return sc
        with G.at(x, y, z, ry=ry, rx=rx, rz=rz, sc=sc):
            if only or G.tier_ or not s.lo:
                with G.tier(only or G.tier_): emit(s.lo if (only or G.tier_) == 'lo' and s.lo else s.hi)
            else:
                with G.tier('hi'): emit(s.hi)
                with G.tier('lo'): emit(s.lo)
        return sc

    def item(s, *names, stretch=False, **kw):
        """Register as the builder of layout items of these kinds."""
        from props import P
        for n in names: P[n] = lambda G, w, h, d, o: s.put(fit=(w, h, d), stretch=stretch, G=G, **kw)
        return s


def nodes(ident):
    """Node names of a model with their bounds, to choose `part`."""
    M, P = model(ident); out = {}
    for p in P:
        a, b = p['V'].min(0), p['V'].max(0); o = out.get(p['node'])
        out[p['node']] = (np.minimum(o[0], a), np.maximum(o[1], b), o[2] + len(p['F'])) if o else (a, b, len(p['F']))
    return out


if __name__ == '__main__':
    cmd, *rest = sys.argv[1:]
    if cmd == 'compose': compose(rest[0]); sys.exit()
    C = catalogue()
    if cmd == 'list':
        r = re.compile(rest[0] if rest else '.', re.I)
        for k, v in sorted(C.items()):
            t = ' '.join([k, *v.get('categories', []), *v.get('tags', [])])
            if r.search(t): print(f"{k:40s} {v.get('polycount', 0):7d}  {'x'.join(f'{d / 1000:.2f}' for d in v.get('dimensions', []))}  {','.join(v.get('categories', []))}")
    elif cmd == 'info':
        for k in rest:
            M, P = model(k); print(k, [(m['name'], m['kind']) for m in M])
            for n, (a, b, t) in nodes(k).items(): print(f'  {n:50s} {t:7d}  {np.round(a, 3)} {np.round(b, 3)}')
    elif cmd == 'sheet':
        from PIL import Image, ImageDraw
        from concurrent.futures import ThreadPoolExecutor
        out, ids = rest[0], rest[1:]
        C = {**C, **json.load(open(fetch('https://api.polyhaven.com/assets?t=textures', f'{CACHE}/textures.json')))}
        if len(ids) == 1 and ids[0].startswith('/'): ids = [k for k, v in sorted(C.items()) if re.search(ids[0][1:], ' '.join([k, *v.get('categories', []), *v.get('tags', [])]), re.I)]
        get = lambda k: fetch(C[k].get('thumbnail_url') or f'https://cdn.polyhaven.com/asset_img/thumbs/{k}.png?width=256&height=256', f'{CACHE}/th/{k}.png')
        with ThreadPoolExecutor(12) as ex: fs = list(ex.map(get, ids))
        n = 8; S = Image.new('RGB', (n * 200, (len(ids) + n - 1) // n * 214), (60, 60, 60)); d = ImageDraw.Draw(S)
        for i, (k, f) in enumerate(zip(ids, fs)):
            im = Image.open(f).convert('RGBA').resize((200, 200)); x, y = i % n * 200, i // n * 214; S.paste(im, (x, y), im); d.text((x + 2, y + 200), k[:32], fill=(255, 255, 0))
        S.save(out, quality=85); print(out, len(ids))
