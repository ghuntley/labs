"""Minimal glTF reader for the scanned models (game space, Y up)."""
import json, os
import numpy as np

CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', (0, 0, 0, 1))
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1))); M[:3, 3] = n.get('translation', (0, 0, 0)); return M


def read(path):
    """Returns (parts, materials). part: {name, mat, v, n, uv, t}; uv has v up."""
    g = json.load(open(path)); root = os.path.dirname(path)
    bufs = [open(os.path.join(root, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); k = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', dt.itemsize * k)
        return np.ndarray((a['count'], k), dt, bufs[bv['buffer']], off, (st, dt.itemsize)).copy()
    def img(t): return os.path.join(root, g['images'][g['textures'][t['index']]['source']]['uri']) if t else None
    mats = []
    for m in g['materials']:
        p = m.get('pbrMetallicRoughness', {})
        mats.append(dict(name=m.get('name', ''), a=img(p.get('baseColorTexture')), n=img(m.get('normalTexture')), arm=img(p.get('metallicRoughnessTexture')),
                         mode=m.get('alphaMode', 'OPAQUE'), col=p.get('baseColorFactor', [1, 1, 1, 1]), glass='KHR_materials_transmission' in m.get('extensions', {})))
    parts = []
    def walk(i, P):
        n = g['nodes'][i]; M = P @ local(n)
        if 'mesh' in n:
            for pr in g['meshes'][n['mesh']]['primitives']:
                at = pr['attributes']; v = acc(at['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]
                nr = acc(at['NORMAL']).astype(float) @ np.linalg.inv(M[:3, :3]); nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
                uv = acc(at['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in at else np.zeros((len(v), 2)); uv[:, 1] = 1 - uv[:, 1]
                t = acc(pr['indices']).astype(np.int64).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0: t = t[:, ::-1]
                parts.append(dict(name=n.get('name', ''), mat=pr.get('material', 0), v=v, n=nr, uv=uv, t=t))
        for c in n.get('children', []): walk(c, M)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    return parts, mats
