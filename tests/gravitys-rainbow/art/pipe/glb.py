# Minimal glTF reading and writing. Coordinates and UVs stay in glTF convention (+y up, v down).
import json, os, struct, io, urllib.parse
import numpy as np

CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
TC = {'i1': 5120, 'u1': 5121, 'i2': 5122, 'u2': 5123, 'u4': 5125, 'f4': 5126}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
CN = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


def local(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1))
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1))); M[:3, 3] = n.get('translation', (0, 0, 0)); return M


def vnormals(P, I):
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, I[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def read(path):
    """-> parts [{name, mesh, M, mat, P, N, UV, C, I, extras}] in local space, materials."""
    root = os.path.dirname(os.path.abspath(path)); b = open(path, 'rb').read()
    if b[:4] == b'glTF':
        n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); o = 20 + n
        bufs = [b[o + 8:o + 8 + struct.unpack('<I', b[o:o + 4])[0]]] if o < len(b) else [b'']
    else:
        g = json.loads(b); bufs = [open(os.path.join(root, urllib.parse.unquote(x['uri'])), 'rb').read() for x in g['buffers']]

    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); k = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', dt.itemsize * k)
        r = np.ndarray((a['count'], k), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()
        if a.get('normalized'): r = np.maximum(r.astype(np.float32) / np.iinfo(dt).max, -1)
        return r

    def img(t):
        if not t: return None
        tx = g['textures'][t['index']]; src = tx.get('source', tx.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        im = g['images'][src]
        if 'uri' in im: return os.path.join(root, urllib.parse.unquote(im['uri']))
        bv = g['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0); return bytes(bufs[bv['buffer']][o:o + bv['byteLength']])

    mats = []
    for m in g.get('materials', []) + [{}]:
        p = m.get('pbrMetallicRoughness', {}); ext = m.get('extensions', {})
        es = ext.get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1)
        mats.append(dict(name=m.get('name', ''), c=img(p.get('baseColorTexture')), n=img(m.get('normalTexture')), arm=img(p.get('metallicRoughnessTexture')),
                         ao=img(m.get('occlusionTexture')), e=img(m.get('emissiveTexture')), em=[v * es for v in m.get('emissiveFactor', [0, 0, 0])],
                         mode=m.get('alphaMode', 'OPAQUE'), cutoff=m.get('alphaCutoff', 0.5), col=list(p.get('baseColorFactor', [1, 1, 1, 1])),
                         rough=p.get('roughnessFactor', 1.0), metal=p.get('metallicFactor', 1.0), ns=(m.get('normalTexture') or {}).get('scale', 1),
                         two=m.get('doubleSided', False), glass='KHR_materials_transmission' in ext, x=dict(m.get('extras', {}))))
    parts, cache = [], {}

    def walk(i, P, inh):
        n = g['nodes'][i]; M = P @ local(n); x = {**inh, **n.get('extras', {})}
        if 'mesh' in n:
            for j, pr in enumerate(g['meshes'][n['mesh']]['primitives']):
                if pr.get('mode', 4) != 4: continue
                key = (n['mesh'], j)
                if key not in cache:
                    at = pr['attributes']; v = acc(at['POSITION']).astype(np.float64)
                    t = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(v)).reshape(-1, 3)
                    nr = acc(at['NORMAL']).astype(np.float64) if 'NORMAL' in at else vnormals(v, t)
                    uv = acc(at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else np.zeros((len(v), 2))
                    c = acc(at['COLOR_0']).astype(np.float64) if 'COLOR_0' in at else None
                    if c is not None and c.shape[1] == 3: c = np.c_[c, np.ones(len(c))]
                    cache[key] = dict(P=v, N=nr, UV=uv, C=c, I=t)
                parts.append(dict(name=n.get('name', ''), key=key, M=M, mat=pr.get('material', len(mats) - 1), x=x, **cache[key]))
        for c in n.get('children', []): walk(c, M, {k: v for k, v in x.items() if k in ('bake', 'tag', 'density', 'cast', 'lod', 'inst', 'detail', 'tris')})
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4), {})
    return parts, mats


class Writer:
    def __init__(s):
        s.g = {'asset': {'version': '2.0', 'generator': 'gr-pipe'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': []}
        s.buf = bytearray()

    def view(s, data, target=None):
        while len(s.buf) % 4: s.buf.append(0)
        v = {'buffer': 0, 'byteOffset': len(s.buf), 'byteLength': len(data)}
        if target: v['target'] = target
        s.buf += data; s.g['bufferViews'].append(v); return len(s.g['bufferViews']) - 1

    def acc(s, a, target=34962, norm=False, mm=False):
        a = np.ascontiguousarray(a); a2 = a.reshape(len(a), -1)
        d = {'bufferView': s.view(a2.tobytes(), target), 'componentType': TC[a.dtype.str[1:]], 'count': len(a), 'type': CN[a2.shape[1]]}
        if norm: d['normalized'] = True
        if mm: d['min'] = a2.min(0).tolist(); d['max'] = a2.max(0).tolist()
        s.g['accessors'].append(d); return len(s.g['accessors']) - 1

    def material(s, m): s.g['materials'].append(m); return len(s.g['materials']) - 1

    def mesh(s, name, attrs, I, mat=None, extras=None, M=None):
        A = {}
        for k, v in attrs.items():
            norm = False
            if isinstance(v, tuple): v, norm = v
            A[k] = s.acc(v, norm=norm, mm=k == 'POSITION')
        I = np.asarray(I).ravel(); nv = len(attrs['POSITION'])
        pr = {'attributes': A, 'indices': s.acc(I.astype(np.uint16 if nv < 65536 else np.uint32), 34963)}
        if mat is not None: pr['material'] = mat
        s.g['meshes'].append({'name': name, 'primitives': [pr]})
        return s.node(name, len(s.g['meshes']) - 1, extras, M)

    def node(s, name, mesh, extras=None, M=None):
        n = {'name': name, 'mesh': mesh}
        if extras: n['extras'] = extras
        if M is not None: n['matrix'] = np.asarray(M).T.ravel().tolist()
        s.g['nodes'].append(n); s.g['scenes'][0]['nodes'].append(len(s.g['nodes']) - 1); return len(s.g['nodes']) - 1

    def save(s, path):
        while len(s.buf) % 4: s.buf.append(0)
        s.g['buffers'] = [{'byteLength': len(s.buf)}]
        if not s.g['materials']: del s.g['materials']
        h = json.dumps(s.g, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(h) + len(s.buf)) + struct.pack('<I', len(h)) + b'JSON' + h + struct.pack('<I', len(s.buf)) + b'BIN\0' + bytes(s.buf))
