"""Writes a plain glb from numpy arrays and compresses it with pack.mjs."""
import json, os, struct, subprocess, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
ASSETS = os.path.join(REPO, 'games', 'the-hangover', 'assets')


def write(path, nodes, extras=None, compress=True):
    """nodes: [{ name, extras, parts: [{ mat, p, n, uv, c?, i }] }] in game space."""
    buf = bytearray(); views, accs, meshes, gnodes, mats, mi = [], [], [], [], [], {}

    def acc(a, kind, target, mm=False):
        a = np.ascontiguousarray(a)
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}); buf.extend(a.tobytes())
        ct = {np.float32: 5126, np.uint32: 5125, np.uint16: 5123, np.uint8: 5121}[a.dtype.type]
        e = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': kind}
        if a.dtype == np.uint8: e['normalized'] = True
        if mm: e['min'] = a.min(0).tolist(); e['max'] = a.max(0).tolist()
        accs.append(e); return len(accs) - 1

    for nd in nodes:
        prims = []
        for q in nd['parts']:
            if not len(q['i']): continue
            m = q['mat']
            if m not in mi: mi[m] = len(mats); mats.append({'name': m, **({'extras': q['mx']} if q.get('mx') else {})})
            at = {'POSITION': acc(np.asarray(q['p'], np.float32), 'VEC3', 34962, True), 'NORMAL': acc(np.asarray(q['n'], np.float32), 'VEC3', 34962),
                  'TEXCOORD_0': acc(np.asarray(q['uv'], np.float32), 'VEC2', 34962)}
            if q.get('c') is not None:
                c = np.asarray(q['c'], np.float32)
                if c.shape[1] == 3: c = np.concatenate([c, np.ones((len(c), 1), np.float32)], 1)
                at['COLOR_0'] = acc((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8), 'VEC4', 34962)
            idx = np.asarray(q['i']).reshape(-1)
            prims.append({'attributes': at, 'indices': acc(idx.astype(np.uint16 if len(q['p']) < 65535 else np.uint32), 'SCALAR', 34963), 'material': mi[m]})
        meshes.append({'name': nd['name'], 'primitives': prims})
        gnodes.append({'name': nd['name'], 'mesh': len(meshes) - 1, **({'extras': nd['extras']} if nd.get('extras') else {})})
    while len(buf) % 4: buf.append(0)
    J = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(gnodes))), **({'extras': extras} if extras else {})}],
         'nodes': gnodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    data = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf)
    if not os.path.isabs(path): path = os.path.join(ASSETS, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if compress:
        tmp = tempfile.mktemp(suffix='.glb'); open(tmp, 'wb').write(data)
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), tmp, path], check=True); os.remove(tmp)
    else: open(path, 'wb').write(data)
    tris = sum(len(q['i']) * (3 if np.asarray(q['i']).ndim == 2 else 1) // 3 for nd in nodes for q in nd['parts'])
    print(f'wrote {path}: {len(nodes)} pieces, {tris} tris, {os.path.getsize(path) // 1024} KB')
    return path


def weld(p, n, uv, c=None, q=1e4):
    """Indexed mesh from a triangle soup."""
    cols = [np.round(p * q), np.round(n * 500), np.round(uv * 2e4)]
    if c is not None: cols.append(np.round(c * 255))
    key = np.concatenate(cols, 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return {'p': p[first], 'n': n[first], 'uv': uv[first], 'c': None if c is None else c[first], 'i': inv.reshape(-1).astype(np.uint32)}
