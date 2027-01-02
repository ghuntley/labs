"""Loading meshes and textures from outside the kit: glTF files and CC0 Poly Haven assets."""
import hashlib, io, json, os, struct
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
        if 'ormMap' in d and not m.get('occlusionTexture'):
            d['aoInOrm'] = False
        if any(m.get('emissiveFactor', [0, 0, 0])):
            d['emissive'] = m['emissiveFactor']
            d['emissiveIntensity'] = ext.get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.0)
        mode = m.get('alphaMode', 'OPAQUE')
        if 'KHR_materials_transmission' in ext or 'glass' in d['name'].lower():
            d['kind'] = 'glass'
        elif mode == 'MASK':
            d.update(kind='cutout', alphaTest=m.get('alphaCutoff', 0.5))
        elif mode == 'BLEND':
            if 'map' in d:
                d.update(kind='cutout', alphaTest=0.5)
            else:
                d.update(kind='glass', opacity=c[3])
        if m.get('doubleSided'):
            d['doubleSide'] = True
        mats.append(d)
    parts = []

    def walk(i, P, top):
        n = g['nodes'][i]
        M = P @ _local(n)
        top = top or n.get('name', '')
        if 'mesh' in n and (only is None or only in (n.get('name'), top)):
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
