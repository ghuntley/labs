"""Loading meshes and textures from outside the kit: glTF files and CC0 Poly Haven assets."""
import hashlib, json, os, re, struct
import numpy as np
from .util import SRC, WORK, fetch, fetch_json, log
import kitgeo

CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def ph_files(i):
    return fetch_json(f'https://api.polyhaven.com/files/{i}')


def ph_info(i):
    return fetch_json(f'https://api.polyhaven.com/info/{i}')


def ph_model(i, res='1k'):
    g = ph_files(i)['gltf'][res]['gltf']
    d = f'{SRC}/models/{i}_{res}'
    for p, v in g.get('include', {}).items():
        fetch(v['url'], f'{d}/{p}')
    return fetch(g['url'], f'{d}/{i}.gltf')


def ph_texture(i, res='1k'):
    """Material fields for a Poly Haven texture set."""
    f, d, out = ph_files(i), f'{SRC}/tex/{i}_{res}', {}

    def get(*names):
        for n in names:
            if n in f and res in f[n]:
                e = f[n][res]
                fmt = 'jpg' if 'jpg' in e else 'png'
                return fetch(e[fmt]['url'], f'{d}/{n}.{fmt}')
    out['map'] = get('Diffuse', 'diff', 'Color', 'col_1') or get(*[k for k in f if 'diff' in k.lower()])
    out['normalMap'] = get('nor_gl')
    out['ormMap'] = get('arm')
    if not out['ormMap']:
        out['roughnessMap'] = get('Rough', 'rough')
    dim = ph_info(i).get('dimensions')
    out['sizeM'] = round(dim[0] / 1000, 3) if dim else 2.0
    out['credit'] = f'polyhaven:{i}'
    return {k: v for k, v in out.items() if v is not None}


def _local(n):
    if 'matrix' in n:
        return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1))
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4)
    M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1)))
    M[:3, 3] = n.get('translation', (0, 0, 0))
    return M


def load_gltf(path, only=None):
    """glTF or GLB -> kitgeo.Mesh whose groups carry material params with absolute texture paths."""
    root = os.path.dirname(os.path.abspath(path))
    if path.endswith('.glb'):
        b = open(path, 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        g, o = json.loads(b[20:20 + n]), 20 + n
        bufs = [b[o + 8:o + 8 + struct.unpack('<I', b[o:o + 4])[0]]]
    else:
        g = json.load(open(path))
        bufs = [open(os.path.join(root, b['uri']), 'rb').read() for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        bv = g['bufferViews'][a['bufferView']]
        dt, k = np.dtype(CT[a['componentType']]), NC[a['type']]
        off, st = bv.get('byteOffset', 0) + a.get('byteOffset', 0), bv.get('byteStride', dt.itemsize * k)
        r = np.ndarray((a['count'], k), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()
        return r.astype(np.float32) / np.iinfo(dt).max if a.get('normalized') else r

    def img(t):
        if not t:
            return None
        im = g['images'][g['textures'][t['index']]['source']]
        if 'uri' in im:
            return os.path.normpath(os.path.join(root, im['uri']))
        bv = g['bufferViews'][im['bufferView']]
        o = bv.get('byteOffset', 0)
        data = bufs[bv['buffer']][o:o + bv['byteLength']]
        f = os.path.join(WORK, 'gltf', hashlib.md5(data).hexdigest() + ('.png' if 'png' in im.get('mimeType', '') else '.jpg'))
        if not os.path.exists(f):
            os.makedirs(os.path.dirname(f), exist_ok=True)
            open(f, 'wb').write(data)
        return f

    mats = []
    for m in g.get('materials', [{}]):
        p, ext = m.get('pbrMetallicRoughness', {}), m.get('extensions', {})
        c = p.get('baseColorFactor', [1, 1, 1, 1])
        d = dict(color=c[:3], roughness=p.get('roughnessFactor', 1.0), metalness=p.get('metallicFactor', 1.0), name=m.get('name', ''))
        for k, t in (('map', p.get('baseColorTexture')), ('normalMap', m.get('normalTexture')), ('ormMap', p.get('metallicRoughnessTexture')),
                     ('emissiveMap', m.get('emissiveTexture'))):
            if t:
                d[k] = img(t)
        if 'ormMap' in d and not m.get('occlusionTexture') and '_arm' not in os.path.basename(d['ormMap']):
            d['aoInOrm'] = False
        if any(m.get('emissiveFactor', [0, 0, 0])):
            d['emissive'] = m['emissiveFactor']
            d['emissiveIntensity'] = ext.get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.0)
        mode, low = m.get('alphaMode', 'OPAQUE'), d['name'].lower()
        if ext.get('KHR_materials_transmission', {}).get('transmissionFactor', 0) > 0.3 or re.search(r'(^|[_ .])(glass|lens|lense)', low):
            d['kind'] = 'glass'
        elif mode == 'MASK':
            d.update(kind='cutout', alphaTest=m.get('alphaCutoff', 0.5))
        elif mode == 'BLEND':
            if 'map' in d:
                d.update(kind='cutout', alphaTest=0.5)
            else:
                d.update(kind='glass', opacity=c[3])
        if d.get('kind') == 'cutout' and re.search('lea(f|ves)|foliage|plant|fern|grass|branch|twig', low):
            d['kind'] = 'foliage'
        if m.get('doubleSided'):
            d['doubleSide'] = True
        mats.append(d)
    parts = []

    def walk(i, P, top):
        n = g['nodes'][i]
        M = P @ _local(n)
        top = top or n.get('name', '')
        if 'mesh' in n and (only is None or re.search(only, n.get('name', '')) or re.search(only, top or '')):
            for pr in g['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4:
                    continue
                at = pr['attributes']
                v = acc(at['POSITION']).astype(np.float32)
                t = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else None
                kw = {}
                if 'COLOR_0' in at:
                    kw['col'] = acc(at['COLOR_0']).astype(np.float32)
                mesh = kitgeo.Mesh(v, t, acc(at['NORMAL']).astype(np.float32) if 'NORMAL' in at else None,
                                   acc(at['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in at else np.zeros((len(v), 2)),
                                   material='standard', params=mats[pr.get('material', 0)] if mats else {}, **kw)
                parts.append(mesh.transformed(M))
        for c in n.get('children', []):
            walk(c, M, top)
    for i in g['scenes'][g.get('scene', 0)]['nodes']:
        walk(i, np.eye(4), None)
    if not parts:
        raise ValueError(f'{path}: no meshes' + (f' named {only}' if only else ''))
    return kitgeo.merge(parts)


def _with_alpha(src, cpath, res='1k'):
    """Poly Haven keeps opacity in a separate map; merge it into the colour map's alpha."""
    from PIL import Image
    out = os.path.splitext(cpath)[0] + '_rgba.png'
    if os.path.exists(out):
        return out
    f = ph_files(src)
    cands = [k for k in f if re.search(r'alpha|opacity|mask', k, re.I)]
    if not cands:
        return None
    stem = re.sub(r'_(diff|diffuse|col|basecolor)[^/]*$', '', os.path.basename(cpath), flags=re.I)
    pre = stem[len(src):].strip('_') if stem.startswith(src) else ''
    pick = [k for k in cands if pre and pre.lower() in k.lower()] or [k for k in cands if k.lower() in ('alpha', 'opacity', 'mask')] or cands
    e = f[pick[0]].get(res) or next(iter(f[pick[0]].values()))
    fmt = 'png' if 'png' in e else 'jpg'
    a = Image.open(fetch(e[fmt]['url'], os.path.join(os.path.dirname(cpath), f'{pick[0]}.{fmt}'))).convert('L')
    c = Image.open(cpath).convert('RGB')
    c.putalpha(a.resize(c.size))
    c.save(out)
    return out


_scans = {}


def _plausible(p, lo=0.035, hi=0.8):
    """Some scans carry albedo darker than charcoal or brighter than fresh paint. Ease the mean back into range."""
    from .util import load_img, srgb2lin, LUM
    t = srgb2lin(load_img(p['map'], 64)[..., :3]).reshape(-1, 3)
    t = t[t.max(1) > 0.002] if (t.max(1) > 0.002).mean() > 0.2 else t   # unused atlas space
    c = np.asarray(p.get('color', [1, 1, 1]), np.float32)
    l = float((t.mean(0) * c) @ LUM)
    if l <= 1e-4 or lo <= l <= hi:
        return p
    if p.get('ormMap') and float(load_img(p['ormMap'], 32)[..., 2].mean()) * p.get('metalness', 1) > 0.5:
        return p
    k = min(lo / l, 4.0) if l < lo else hi / l
    return {**p, 'color': [round(float(v * k), 4) for v in c]}


def scan(src, tris=None, tex=None, only=None, origin=None, res='1k', edit=None, drop=None, plausible=True):
    """A Poly Haven model (or a glTF path) ready to place.
    tris: triangle budget. tex: shipped texture size. only/drop: regex on node names.
    origin: 'base' | 'top' | 'wall' | 'center' re-centres the model. edit(name, params) may change or replace materials (return False to drop)."""
    key = (src, tris, tex, only, origin, res, drop, plausible)
    if key in _scans and edit is None:
        return _scans[key]
    ph = not os.path.exists(src)
    m = load_gltf(ph_model(src, res) if ph else src, only)
    if drop:
        m = load_gltf(ph_model(src, res) if ph else src, f'^(?!.*({drop}))')
    keep = np.ones(m.tris, bool)
    tm = m.tri_mat()
    mats = []
    for i, (mid, p) in enumerate(m.materials):
        p = dict(p)
        if p.get('kind') in ('cutout', 'foliage') and ph and p.get('map', '').endswith('.jpg'):
            a = _with_alpha(src, p['map'], res)
            if a:
                p['map'] = a
            else:
                p.pop('kind'); p.pop('alphaTest', None)
        if p.get('doubleSide') and p.get('kind') is None:
            p['bakeTwoSided'] = False   # scans flag everything double sided; closed shells should still read as solid
        if tex:
            p['texSize'] = tex
        if ph and plausible and p.get('map') and p.get('kind') is None:
            p = _plausible(p)
        if edit:
            q = edit(p.get('name', ''), p)
            if q is False:
                keep[tm == i] = False
            elif q:
                p = q
        mats.append((mid, p))
    m.materials = mats
    if not keep.all():
        m = m.subset(keep)
    if tris and m.tris > tris * 1.1:
        from .compile import reduce
        m = reduce(m, tris)
    if origin:
        lo, hi = m.bounds
        c = (lo + hi) / 2
        o = {'base': [c[0], lo[1], c[2]], 'top': [c[0], hi[1], c[2]], 'wall': [c[0], c[1], lo[2]], 'center': c}[origin]
        m = m.copy()
        m['pos'] = m.pos - np.asarray(o, np.float32)
    m.meta['credit'] = 'polyhaven:' + src if ph else m.meta.get('credit', '')
    if not m.meta['credit']:
        m.meta.pop('credit')
    if edit is None:
        _scans[key] = m
    return m


def adjust(d):
    """Bake colour and roughness corrections into copies of a material's textures.
    recolor: target mean albedo. saturation, contrast: 1 keeps. rough: target mean roughness.
    even: 0..1 removes broad blotches and keeps fine grain, for painted walls."""
    from PIL import Image
    from .util import color, srgb2lin, lin2srgb, u8, LUM, digest
    d = dict(d)
    rec, sat, con, rough, even = (d.pop(k, None) for k in ('recolor', 'saturation', 'contrast', 'rough', 'even'))
    os.makedirs(os.path.join(WORK, 'adj'), exist_ok=True)
    if d.get('map') and any(v is not None for v in (rec, sat, con, even)):
        out = os.path.join(WORK, 'adj', digest([d['map'], rec, sat, con, even]) + '.png')
        if not os.path.exists(out):
            im = Image.open(d['map']); alpha = im.mode in ('RGBA', 'LA')
            a = np.asarray(im.convert('RGBA'), np.float32) / 255
            c = srgb2lin(a[..., :3])
            if even:
                import cv2
                n = c.shape[0] // 4; t = np.tile(c, (3, 3, 1))[c.shape[0] - n:2 * c.shape[0] + n, c.shape[1] - n:2 * c.shape[1] + n]
                lo = cv2.GaussianBlur(t, (0, 0), c.shape[0] / 40)[n:-n, n:-n]
                c = c * (c.reshape(-1, 3).mean(0) / np.maximum(lo, 1e-4)) ** even
            l = (c @ LUM)[..., None]; mean = c.reshape(-1, 3).mean(0); ml = max(float(mean @ LUM), 1e-4)
            if rec is not None:
                c = color(rec) * (l / ml) ** (con if con is not None else 1.0)
            else:
                if sat is not None:
                    c = l + (c - l) * sat
                if con is not None:
                    c = c * ((l / ml + 1e-4) ** (con - 1))
            o = u8(lin2srgb(np.clip(c, 0, 1)))
            Image.fromarray(np.dstack([o, u8(a[..., 3])]) if alpha else o).save(out, compress_level=1)
        d['map'] = out
    elif rec is not None:
        d['color'] = [float(x) for x in color(rec)]
    if rough is not None:
        if d.get('ormMap'):
            out = os.path.join(WORK, 'adj', digest([d['ormMap'], rough]) + '.png')
            if not os.path.exists(out):
                a = np.asarray(Image.open(d['ormMap']).convert('RGB'), np.float32) / 255
                g = a[..., 1]
                a = a.copy(); a[..., 1] = np.clip(rough + (g - g.mean()) * 0.8, 0.04, 1)
                Image.fromarray(u8(a)).save(out, compress_level=1)
            d['ormMap'] = out; d['roughness'] = 1.0
        else:
            d['roughness'] = rough
    return d
