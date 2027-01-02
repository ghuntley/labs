"""Packs models, surfaces and light for one area of the game (see ../tools/README.md).

  import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
  import area
  A = area.Area('rooms')
  A.surface('rooms_chair', map='chair.webp', nrm='chair_n.webp', orm='chair_o.webp')
  m = A.mesh('rooms_chair'); m.add('rooms_chair', pos, nrm, uv, tri); A.export('hall', [m])
  A.manifest()
"""
import glob, gzip, json, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, OUT, HERE, save_img

JS = os.path.normpath(os.path.join(HERE, '../../../games/the-dark-forest/js'))
DT = {'f32': 'f4', 'i16': 'i2', 'u16': 'u2', 'u8': 'u1', 'i8': 'i1', 'u32': 'u4'}


def read(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    h = json.loads(raw[8:8 + n])
    return h, {k: np.frombuffer(raw, '<' + DT[t], c, 8 + n + o) for k, (t, o, c) in h['views'].items()}


def load(name):
    """An existing model as {surface: (pos, nrm, uv, col, tri)}, for remodelling or measuring."""
    for f in sorted(glob.glob(f'{OUT}/kit/*.bin')) + sorted(glob.glob(f'{OUT}/*/kit/*.bin')):
        h, v = read(f)
        if name in h['models']: break
    else: raise KeyError(name)
    m = h['models'][name]; P = v['pos'].reshape(-1, 3) * h.get('scale', {}).get('pos', 1); N = v['nrm'].reshape(-1, 3) / 127.
    U = v['uv'].reshape(-1, 2).astype(float); C = v['col'].reshape(-1, 4) / 255.; out = {}
    for mn, s, c in m['g']:
        t = v['tri'][s:s + c].astype(np.int64); u, inv = np.unique(t, return_inverse=True)
        fine = mn.startswith('scan') or (mn in h.get('mats', {}) and not h['mats'][mn].get('tile'))
        out[mn] = (P[u], N[u], U[u] / (32000 if fine else 128), C[u], inv.reshape(-1, 3))
    return out


class Mesh:
    """Indexed triangles in game space (y up, facing +z), grouped by surface."""
    def __init__(s, name, lod=None, **meta): s.name, s.parts, s.marks, s.lod, s.meta = name, {}, {}, lod, meta
    def add(s, surf, pos, nrm, uv, tri, col=None, ao=None, **attrs):
        pos = np.asarray(pos, float); n = len(pos)
        c = np.ones((n, 4))
        if col is not None:
            col = np.asarray(col, float); c[:, :col.shape[-1]] = col
        if ao is not None: c[:, 3] = ao
        s.parts.setdefault(surf, []).append(dict(pos=pos, nrm=np.asarray(nrm, float), uv=np.asarray(uv, float) if uv is not None else np.zeros((n, 2)),
                                                 col=c, tri=np.asarray(tri, np.int64).reshape(-1, 3), attrs={k: np.asarray(v, float).reshape(n, -1) for k, v in attrs.items()}))
        return s
    def mark(s, k, at): s.marks[k] = [round(float(x), 3) for x in at]; return s


class Area:
    def __init__(s, name):
        s.name = name; s.dir = f'{OUT}/{name}'; s.mats = {}
        os.makedirs(f'{s.dir}/kit', exist_ok=True)

    def path(s, f):
        """'a.webp' means assets/<area>/a.webp; '/tex/a.webp' means assets/tex/a.webp."""
        return f[1:] if f.startswith('/') else f if f.startswith(s.name + '/') else f'{s.name}/{f}'
    def img(s, a, f, q=82, size=None, lossless=False):
        p = f'{s.name}/{f}'; os.makedirs(os.path.dirname(f'{OUT}/{p}'), exist_ok=True); save_img(a, p, q, size, lossless); return p

    def surface(s, name, **spec):
        """A surface with its own maps. Texture names are relative to assets/<area>/. kind="custom" marks one built in code."""
        for k in ('map', 'nrm', 'orm', 'emit'):
            if spec.get(k): spec[k] = s.path(spec[k])
        s.mats[name] = spec; return name

    def maps(s, name, albedo, normal=None, rough=None, metal=None, ao=None, emit=None, q=82, nsize=None, **spec):
        """Writes the maps of a baked surface from float arrays (rows top to bottom) and declares it."""
        from PIL import Image
        def fit(a, shape):
            a = np.asarray(a, np.float32)
            if a.ndim == 0: return np.full(shape, float(a), np.float32)
            if a.shape[:2] == shape: return a
            return np.asarray(Image.fromarray(a).resize(shape[::-1], Image.BILINEAR))
        albedo = np.asarray(albedo, np.float32); spec['map'] = s.img(albedo, f'{name}.webp', q)
        shape = albedo.shape[:2]
        if normal is not None:
            r = fit(0.6 if rough is None else rough, normal.shape[:2])
            spec['nrm'] = s.img(np.dstack([normal[..., 0], normal[..., 1], r]), f'{name}_n.webp', max(q, 85), nsize)
        if metal is not None or ao is not None or (rough is not None and normal is None):
            sh = next((np.shape(x)[:2] for x in (ao, metal, rough) if x is not None and np.ndim(x) == 2), shape)
            spec['orm'] = s.img(np.dstack([fit(1. if ao is None else ao, sh), fit(0.6 if rough is None else rough, sh), fit(0. if metal is None else metal, sh)]), f'{name}_o.webp', max(q, 85), nsize)
        elif rough is not None and np.ndim(rough) == 0 and normal is None: spec['rough'] = float(rough)
        if emit is not None: spec['emit'] = s.img(emit, f'{name}_e.webp', q)
        return s.surface(name, **spec)

    def tile(s, name, albedo, nmap, rmap, height=None, ao=None, mmap=None, size=1024, nsize=512, **spec):
        """A tiling surface for the shared relief shader. Returns the entry for `surfaces` in data.js."""
        from PIL import Image
        a = np.asarray(albedo, np.float32)[..., :3]; s.img(a, f'{name}.webp', 82, size)
        sh = np.shape(nmap)[:2]; f = lambda x, d: np.full(sh, d, np.float32) if x is None else np.broadcast_to(np.asarray(x, np.float32), sh)
        s.img(np.dstack([nmap[..., 0], nmap[..., 1], f(rmap, .7)]), f'{name}_n.webp', 85, nsize)
        if height is not None: s.img(np.dstack([f(height, .5), f(ao, 1.), f(mmap, 0.)]), f'{name}_h.webp', 86, nsize)
        lin = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
        return dict(kind='tile', dir=s.name, albedo=[round(float(x), 3) for x in lin], h=height is not None, **spec)

    def mesh(s, name, **kw): return Mesh(name, **kw)

    def from_kit(s, m, rays=12, **kw):
        """Turns a kit.Model (the helpers in common.py) into a Mesh with baked occlusion."""
        import kit, bpy
        ob, d = kit.to_object(m); kit.bake(m, d, **{'rays': rays, **kw, **getattr(m, 'bake', {})}); bpy.data.objects.remove(ob)
        out = Mesh(m.name, **getattr(m, 'meta', {})); out.marks = dict(m.marks); out.lod = getattr(m, 'lod', None)
        P, N, U, C, ao = d['P'], d['N'], d['U'], d['C'], d['ao']
        for i, mt in enumerate(d['mats']):
            sel = np.repeat(d['mi'] == i, 3); p, n, u, c = P[sel], N[sel], U[sel], np.concatenate([C[sel], ao[sel, None]], 1)
            key = np.concatenate([np.round(p * 4000), np.round(n * 100), np.round(u * 2048), np.round(c * 255)], 1).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            out.add(mt, p[first], n[first], u[first], inv.ravel(), c[first])
        return out

    def from_blender(s, ob, name=None, surf=None, col='Col', **kw):
        """A Mesh from a Blender object, one part per material slot. `surf` maps slot names to surfaces."""
        import bl
        attrs = [col] if col and col in ob.data.attributes else []
        e = bl.extract(ob, attrs=attrs); out = Mesh(name or ob.name, **kw)
        slots = [sl.material.name if sl.material else 'plain' for sl in ob.material_slots] or ['plain']
        for i, sl in enumerate(slots):
            t = e['tri'][e['mat'] == i]
            if not len(t): continue
            u, inv = np.unique(t, return_inverse=True)
            c = None
            if attrs: c = e[col][u].copy(); c[:, :3] = np.where(c[:, :3] <= .0031308, c[:, :3] * 12.92, 1.055 * np.maximum(c[:, :3], 0) ** (1 / 2.4) - .055)
            out.add((surf or {}).get(sl, sl), e['pos'][u], e['nrm'][u], e['uv'][u] if 'uv' in e else None, inv.reshape(-1, 3), c)
        return out

    def export(s, group, meshes):
        pk = Pack(kind='kit', uvq=32000, models={}, mats={}); P, N, U, C, T, X = [], [], [], [], [], {}; vo = io = 0
        sizes = {k: v.shape[1] for m in meshes for ps in m.parts.values() for p in ps for k, v in p['attrs'].items()}
        if sizes: pk.meta['attrs'] = sizes
        for m in meshes:
            g = []; lo = np.full(3, 1e9); hi = -lo; v0 = vo
            for mt, ps in m.parts.items():
                spec = s.mats.get(mt)
                if spec: pk.meta['mats'][mt] = spec
                fine = mt.startswith('scan') or (spec is not None and spec.get('kind') != 'tile' and not spec.get('tile'))
                start = io
                for p in ps:
                    n = len(p['pos']); P.append(p['pos']); N.append(p['nrm']); C.append(p['col'])
                    U.append(np.round(np.clip(p['uv'], -1, 1) * 32000) if fine else np.round(np.clip(p['uv'], -250, 250) * 128))
                    for k, z in sizes.items(): X.setdefault(k, []).append(p['attrs'].get(k, np.zeros((n, z))))
                    T.append(p['tri'].ravel() + vo); vo += n; io += p['tri'].size
                    lo = np.minimum(lo, p['pos'].min(0)); hi = np.maximum(hi, p['pos'].max(0))
                g.append([mt, start, io - start])
            e = dict(g=g, lo=[round(float(x), 3) for x in lo], hi=[round(float(x), 3) for x in hi], v=[v0, vo - v0])
            if m.marks: e['marks'] = m.marks
            if m.lod: e['lod'] = m.lod
            if m.meta: e['meta'] = m.meta
            pk.meta['models'][m.name] = e
            print(f'  {m.name}: {sum(c for _, _, c in g) // 3} tris', flush=True)
        P = np.concatenate(P)
        if np.abs(P).max() < 300: pk.quant('pos', P)
        else: pk.add('pos', P, 'f4')
        N = np.concatenate(N); pk.nrm('nrm', N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9))
        pk.add('uv', np.concatenate(U), 'i2'); pk.add('col', np.round(np.clip(np.concatenate(C), 0, 1) * 255), 'u1'); pk.idx('tri', np.concatenate(T))
        for k, v in X.items(): pk.add('x.' + k, np.concatenate(v), 'f4')
        pk.save(f'{s.name}/kit/{group}.bin')

    def field(s, name, lo, hi, c0, cx, cy, cz, sun=None, open_=None, lamp=None):
        """An offline light field. Arrays are [nz, ny, nx, 3] in three's irradiance units; see js/gfx/light.js."""
        nz, ny, nx, _ = c0.shape; R = float(max(np.percentile(c0, 99.9), 1e-3)); d = np.zeros((nz, ny, nx, 16))
        d[..., :3] = np.sqrt(np.clip(c0 / R, 0, 1))
        for i, c in enumerate((cx, cy, cz)): d[..., 3 + i * 3:6 + i * 3] = np.clip(c / np.maximum(c0, 1e-5) / 2, -1, 1) * .5 + .5
        for i, c in enumerate((sun, open_, lamp, None)): d[..., 12 + i] = 1. if c is None else c
        pk = Pack(kind='field', n=[nx, ny, nz], lo=list(map(float, lo)), hi=list(map(float, hi)), range=R)
        pk.add('d', np.round(np.clip(d, 0, 1) * 255), 'u1'); pk.save(f'{s.name}/{name}.bin'); return f'{s.name}/{name}.bin'

    def manifest(s, bodies=None):
        out = {}
        for f in sorted(glob.glob(f'{s.dir}/kit/*.bin')):
            k = f'{s.name}/kit/' + os.path.basename(f)[:-4]
            for n, m in read(f)[0]['models'].items():
                assert n not in out, n
                out[n] = [k] + [round(x, 2) for x in (*m['lo'], *m['hi'])] + ([m['lod']] if m.get('lod') else [])
        if bodies is None and s.name == 'cast':
            bodies = {os.path.basename(f)[:-4]: read(f)[0]['height'] for f in sorted(glob.glob(f'{s.dir}/*.bin')) if 'height' in read(f)[0]}
        open(f'{JS}/areas/{s.name}/models.js', 'w').write('// Written by tests/the-dark-forest/art/area.py.\nexport const MODELS = {\n' +
            ''.join(f'  {json.dumps(n)}: {json.dumps(v, separators=(",", ":"))},\n' for n, v in out.items()) + f'}};\nexport const BODIES = {json.dumps(bodies or {}, separators=(",", ":"))};\n')
        print(len(out), 'models in', s.name)


if __name__ == '__main__':
    for a in sys.argv[1:]: Area(a).manifest()
