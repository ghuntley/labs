"""Minimal glTF and OBJ writers for exchanging fitting bodies with Blender."""
import json, struct
import numpy as np
from .geo import vnormals, submesh
from .skel import top4


def write_obj(path, V, T, groups=None):
    with open(path, 'w') as f:
        f.write(''.join(f'v {x:.5f} {y:.5f} {z:.5f}\n' for x, y, z in V))
        for name, t in (groups or {'body': T}).items():
            f.write(f'g {name}\nusemtl {name}\n'); f.write(''.join(f'f {a+1} {b+1} {c+1}\n' for a, b, c in t))


def write_glb(path, V, groups, bones, parents, J, W, extras=None):
    """groups: [(name, T, rgb)]. One skinned mesh with a primitive per group."""
    buf = bytearray(); views, accs = [], []
    def acc(a, ctype, typ, target=None, mm=False):
        a = np.ascontiguousarray(a)
        while len(buf) % 4: buf.append(0)
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes}
        if target: v['target'] = target
        views.append(v); buf.extend(a.tobytes())
        e = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(a), 'type': typ}
        if mm: e['min'] = a.min(0).tolist(); e['max'] = a.max(0).tolist()
        accs.append(e); return len(accs) - 1
    N = vnormals(V, np.concatenate([g[1] for g in groups])); ji, jw = top4(W)
    prims, mats = [], []
    for i, (name, T, rgb) in enumerate(groups):
        u, t = submesh(T)
        at = {'POSITION': acc(V[u].astype('<f4'), 5126, 'VEC3', 34962, True), 'NORMAL': acc(N[u].astype('<f4'), 5126, 'VEC3', 34962),
              'JOINTS_0': acc(ji[u].astype('u1'), 5121, 'VEC4', 34962), 'WEIGHTS_0': acc((jw[u] / 255).astype('<f4'), 5126, 'VEC4', 34962)}
        prims.append({'attributes': at, 'indices': acc(t.ravel().astype('<u4'), 5125, 'SCALAR', 34963), 'material': i})
        mats.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*map(float, rgb), 1], 'metallicFactor': 0, 'roughnessFactor': 0.8}})
    nodes = []
    for i, b in enumerate(bones):
        p = parents[i]; t = np.asarray(J[b]) - (np.asarray(J[bones[p]]) if p >= 0 else 0)
        n = {'name': b, 'translation': [float(x) for x in t]}
        ch = [k for k, q in enumerate(parents) if q == i]
        if ch: n['children'] = ch
        nodes.append(n)
    ibm = np.tile(np.eye(4, dtype='<f4'), (len(bones), 1, 1))
    for i, b in enumerate(bones): ibm[i, 3, :3] = -np.asarray(J[b])
    skin = {'joints': list(range(len(bones))), 'inverseBindMatrices': acc(ibm.reshape(-1, 16), 5126, 'MAT4')}
    nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
    doc = {'asset': {'version': '2.0', 'generator': 'book-kit cast'}, 'scene': 0, 'scenes': [{'nodes': [0, len(bones)]}], 'nodes': nodes,
           'meshes': [{'name': 'body', 'primitives': prims}], 'materials': mats, 'skins': [skin], 'accessors': accs, 'bufferViews': views,
           'buffers': [{'byteLength': len(buf)}]}
    if extras: doc['scenes'][0]['extras'] = extras
    js = json.dumps(doc).encode(); js += b' ' * (-len(js) % 4)
    while len(buf) % 4: buf.append(0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))


def export_body(body, stem):
    """<stem>.glb in T-pose and <stem>_apose.obj. A minor's covered surface is exported as clothing."""
    cov = body.masks.get('covered')
    skin = (0.55, 0.36, 0.27)
    if cov is not None:
        c = cov[body.T].max(1) > 0.5
        groups = [('skin', body.T[~c], skin), ('clothing', body.T[c], (0.08, 0.16, 0.25))]
    else:
        assert not body.meta.get('minor')
        groups = [('skin', body.T, skin)]
    write_glb(stem + '.glb', body.VT, groups, body.bones, body.parents, body.JT, body.W, {k: body.meta[k] for k in ('id', 'age', 'minor', 'sex') if k in body.meta})
    write_obj(stem + '_apose.obj', body.V, body.T, {n: t for n, t, _ in groups})
