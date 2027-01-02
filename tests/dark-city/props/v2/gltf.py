"""Reads glTF and GLB models into plain arrays in game space (Y up)."""
import os, json, struct, base64, io, hashlib, pickle, math
import numpy as np

CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def _quat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def load(path):
    """Returns dict(nodes=[{name, P, N, UV, I, mat}], mats=[...])."""
    d = os.path.dirname(path); cache = path + '.pkl'
    if os.path.exists(cache): return pickle.load(open(cache, 'rb'))
    blob = None
    if path.endswith('.glb'):
        raw = open(path, 'rb').read(); n = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + n])
        o = 20 + n
        if o < len(raw): m = struct.unpack_from('<I', raw, o)[0]; blob = raw[o + 8:o + 8 + m]
    else: J = json.load(open(path))
    if 'KHR_draco_mesh_compression' in J.get('extensionsRequired', []) or 'EXT_meshopt_compression' in J.get('extensionsRequired', []): raise RuntimeError('compressed glTF: ' + path)

    def uri(u):
        if u.startswith('data:'): return base64.b64decode(u.split(',', 1)[1])
        from urllib.parse import unquote
        return open(os.path.join(d, unquote(u)), 'rb').read()
    bufs = [blob if 'uri' not in b else uri(b['uri']) for b in J.get('buffers', [])]

    def view(i):
        v = J['bufferViews'][i]; o = v.get('byteOffset', 0); return bufs[v['buffer']][o:o + v['byteLength']], v.get('byteStride')

    def acc(i):
        a = J['accessors'][i]; dt = np.dtype(CT[a['componentType']]); nc = NC[a['type']]; cnt = a['count']
        if 'bufferView' not in a: out = np.zeros((cnt, nc), dt)
        else:
            b, st = view(a['bufferView']); o = a.get('byteOffset', 0)
            if st and st != dt.itemsize * nc: out = np.ndarray((cnt, nc), dt, b, o, (st, dt.itemsize)).copy()
            else: out = np.frombuffer(b, dt, cnt * nc, o).reshape(cnt, nc).copy()
        if 'sparse' in a:
            sp = a['sparse']; ib, _ = view(sp['indices']['bufferView']); vb, _ = view(sp['values']['bufferView'])
            idx = np.frombuffer(ib, CT[sp['indices']['componentType']], sp['count'], sp['indices'].get('byteOffset', 0))
            out[idx] = np.frombuffer(vb, dt, sp['count'] * nc, sp['values'].get('byteOffset', 0)).reshape(-1, nc)
        if a.get('normalized') and dt.kind in 'iu': out = np.maximum(out.astype(np.float32) / np.iinfo(dt).max, -1)
        return out

    imgs = {}
    def tex(t):
        if not t: return None
        T = J['textures'][t['index']]; s = T.get('source')
        if s is None:
            for e in T.get('extensions', {}).values(): s = e.get('source', s)
        if s is None: return None
        if s in imgs: return imgs[s]
        im = J['images'][s]
        if 'uri' in im and not im['uri'].startswith('data:'):
            from urllib.parse import unquote
            p = os.path.join(d, unquote(im['uri']))
        else:
            b = uri(im['uri']) if 'uri' in im else view(im['bufferView'])[0]
            ext = '.png' if b[:4] == b'\x89PNG' else '.webp' if b[8:12] == b'WEBP' else '.jpg'
            p = os.path.join(d, f'img{s}{ext}'); open(p, 'wb').write(b)
        imgs[s] = p; return p

    mats = []
    for m in J.get('materials', []):
        pb = m.get('pbrMetallicRoughness', {}); ex = m.get('extensions', {})
        e = dict(kind='scan', name=m.get('name', ''), maps={}, base=pb.get('baseColorFactor', [1, 1, 1, 1]), rough=pb.get('roughnessFactor', 1.), metal=pb.get('metallicFactor', 1.))
        e['maps'] = {k: v for k, v in (('c', tex(pb.get('baseColorTexture'))), ('orm', tex(pb.get('metallicRoughnessTexture'))), ('n', tex(m.get('normalTexture'))), ('ao', tex(m.get('occlusionTexture')))) if v}
        if e['maps'].get('ao') and e['maps']['ao'] == e['maps'].get('orm'): del e['maps']['ao']; e['orm_ao'] = True
        if 'KHR_materials_pbrSpecularGlossiness' in ex:
            sg = ex['KHR_materials_pbrSpecularGlossiness']; e['base'] = sg.get('diffuseFactor', [1, 1, 1, 1]); e['metal'] = 0.; e['rough'] = 1 - sg.get('glossinessFactor', .5) * .8
            c = tex(sg.get('diffuseTexture'))
            if c: e['maps']['c'] = c
        if m.get('normalTexture', {}).get('scale', 1) != 1: e['bump'] = m['normalTexture']['scale']
        if m.get('alphaMode') in ('MASK', 'BLEND'):
            e['alpha'] = m['alphaMode']
            import glob
            for f in glob.glob(os.path.join(d, 'alpha_*')):
                pre = os.path.basename(f)[6:].rsplit('.', 1)[0].lower().replace('alpha', '').replace('opacity', '').strip('_')
                if not pre or pre in e['name'].lower() or pre in (e['maps'].get('c') or '').lower(): e['maps']['o'] = f
        tr = ex.get('KHR_materials_transmission', {}).get('transmissionFactor', 0)
        if tr > .3 or ('glass' in e['name'].lower() and (m.get('alphaMode') == 'BLEND' or not e['maps'].get('c'))): e['glass'] = True
        if m.get('doubleSided'): e['double'] = True
        em = m.get('emissiveFactor', [0, 0, 0])
        if max(em) > 0: e['emissive'] = em
        mats.append(e)
    mats.append(dict(kind='scan', name='none', maps={}, base=[.5, .5, .5, 1], rough=.6, metal=0.))

    nodes = []
    def walk(i, W, path_):
        n = J['nodes'][i]
        if 'matrix' in n: L = np.array(n['matrix']).reshape(4, 4).T
        else:
            L = np.eye(4); L[:3, :3] = _quat(n.get('rotation', [0, 0, 0, 1])) @ np.diag(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
        W = W @ L; nm = n.get('name', str(i))
        if 'mesh' in n:
            for pr in J['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                at = pr['attributes']; P = acc(at['POSITION']).astype(np.float64)
                I = acc(pr['indices']).ravel().astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
                A = W[:3, :3]; P = P @ A.T + W[:3, 3]
                if np.linalg.det(A) < 0: I = I[:, ::-1]
                if 'NORMAL' in at: N = acc(at['NORMAL']).astype(np.float64) @ np.linalg.inv(A)
                else:
                    N = np.zeros_like(P); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
                    for k in range(3): np.add.at(N, I[:, k], f)
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
                UV = acc(at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else np.zeros((len(P), 2))
                UV = np.c_[UV[:, 0], 1 - UV[:, 1]]
                nodes.append(dict(name=nm, path='/'.join(path_ + [nm]), P=P, N=N, UV=UV, I=I, mat=pr.get('material', len(mats) - 1)))
        for c in n.get('children', []): walk(c, W, path_ + [nm])
    for i in J['scenes'][J.get('scene', 0)]['nodes']: walk(i, np.eye(4), [])
    out = dict(nodes=nodes, mats=mats)
    pickle.dump(out, open(cache, 'wb')); return out


if __name__ == '__main__':
    import sys, fetch
    for k in sys.argv[1:]:
        g = load(fetch.model(k if ':' in k else 'ph:' + k))
        A = np.concatenate([n['P'] for n in g['nodes']])
        print(k, 'size', np.ptp(A, 0).round(3), 'lo', A.min(0).round(3))
        for n in g['nodes']:
            m = g['mats'][n['mat']]
            print(f"  {n['name'][:40]:40s} {len(n['I']):7d} {m['name'][:30]:30s} {m.get('alpha', '')} {'glass' if m.get('glass') else ''} lo {n['P'].min(0).round(3)} hi {n['P'].max(0).round(3)} {''.join(sorted(m['maps']))}")
