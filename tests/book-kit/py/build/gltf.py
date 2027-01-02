"""Minimal glTF reader. Output is in game space with v running up (the toolkit convention)."""
import json, os, struct, io
import numpy as np

CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1))
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1))); M[:3, 3] = n.get('translation', (0, 0, 0)); return M

def read(path):
    root = os.path.dirname(path)
    if path.endswith('.glb'):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); o = 20 + n
        bufs = [b[o + 8:o + 8 + struct.unpack('<I', b[o:o + 4])[0]]]
    else:
        g = json.load(open(path)); bufs = [open(os.path.join(root, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); k = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', dt.itemsize * k)
        r = np.ndarray((a['count'], k), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()
        if a.get('normalized'): r = r.astype(np.float32) / np.iinfo(dt).max
        return r
    def img(t):
        if not t: return None
        im = g['images'][g['textures'][t['index']]['source']]
        if 'uri' in im: return os.path.join(root, im['uri'])
        bv = g['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0); return bufs[bv['buffer']][o:o + bv['byteLength']]
    mats = []
    cache = {}
    _img = img
    def img(t):
        if not t: return None
        if t['index'] not in cache: cache[t['index']] = _img(t)
        return cache[t['index']]
    for m in g.get('materials', [{}]):
        p = m.get('pbrMetallicRoughness', {}); ext = m.get('extensions', {})
        mats.append(dict(name=m.get('name', ''), c=img(p.get('baseColorTexture')), n=img(m.get('normalTexture')), arm=img(p.get('metallicRoughnessTexture')),
                         ao=img(m.get('occlusionTexture')), e=img(m.get('emissiveTexture')), em=m.get('emissiveFactor', [0, 0, 0]),
                         mode=m.get('alphaMode', 'OPAQUE'), col=p.get('baseColorFactor', [1, 1, 1, 1]), rough=p.get('roughnessFactor', 1.0), metal=p.get('metallicFactor', 1.0),
                         two=m.get('doubleSided', False), glass=ext.get('KHR_materials_transmission', {}).get('transmissionFactor', 0) > 0.3,
                         cutoff=m.get('alphaCutoff', 0.5), estr=ext.get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.0)))
    parts = []
    def walk(i, P, top):
        n = g['nodes'][i]; M = P @ local(n); top = top or n.get('name', '')
        if 'mesh' in n:
            for pr in g['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                at = pr['attributes']; v = acc(at['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]
                t = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(v)).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0: t = t[:, ::-1]
                if 'NORMAL' in at:
                    nr = acc(at['NORMAL']).astype(float) @ np.linalg.inv(M[:3, :3]); nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
                else:
                    from .geo import vnormals; nr = vnormals(v, t)
                uv = acc(at['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in at else np.zeros((len(v), 2)); uv[:, 1] = 1 - uv[:, 1]
                parts.append(dict(name=n.get('name', ''), top=top, mat=pr.get('material', 0), P=v, N=nr, UV=uv, I=t))
        for c in n.get('children', []): walk(c, M, top)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4), None)
    return parts, mats
