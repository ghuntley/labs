"""A rigged model: skeleton, parts, sockets and metadata, written as a meshopt-compressed .glb."""
import os, sys, json, struct, subprocess, math, tempfile
import numpy as np
from sdf import A, unit, hexc, WORK, HERE
import geo
from geo import Mesh, join, vnormals, MAT, MATS

GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek'))

PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'chest2': 'chest', 'neck': 'chest2', 'head': 'neck', 'jaw': 'head'}
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
for s in 'LR':
    PARENT.update({'eye' + s: 'head', 'clav' + s: 'chest2', 'arm' + s: 'clav' + s, 'fore' + s: 'arm' + s, 'hand' + s: 'fore' + s})
    for f in FINGERS:
        PARENT.update({f'{f}1{s}': 'hand' + s, f'{f}2{s}': f'{f}1{s}', f'{f}3{s}': f'{f}2{s}'})
    PARENT.update({'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s})


def r5(x):
    if isinstance(x, dict): return {k: r5(v) for k, v in x.items()}
    if isinstance(x, (list, tuple, np.ndarray)): return [r5(v) for v in x]
    if isinstance(x, (float, np.floating)): return float(f'{float(x):.6g}') if abs(x) < 1 else round(float(x), 5)
    if isinstance(x, np.integer): return int(x)
    return x


class Model:
    def __init__(self, name):
        self.name = name; self.bones = []; self.J = {}; self.par = {}
        self.parts = []; self.meta = {'sockets': {}, 'springs': [], 'jiggle': [], 'helpers': []}

    # -- skeleton
    def bone(self, name, pos, parent='auto'):
        if parent == 'auto': parent = PARENT[name]
        assert parent is None or parent in self.J, f'{name}: parent {parent} missing'
        if name not in self.J: self.bones.append(name)
        self.J[name] = A(pos); self.par[name] = parent; return self.J[name]

    def pair(self, name, pos, parent='auto', suffix=True):
        """Add nameL and nameR. For fingers pass e.g. pair('index1', ...)."""
        p = A(pos)
        for s, k in (('L', 1), ('R', -1)):
            par = parent if parent == 'auto' or parent is None else (parent + s if parent + s in self.J else parent)
            self.bone(name + s, p * [k, 1, 1], par)

    def biped(self, J):
        """J: centre bones and left-side bones without suffix ('arm', 'index1', ...)."""
        for n in ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'jaw']:
            if n in J: self.bone(n, J[n])
        order = ['eye', 'clav', 'arm', 'fore', 'hand'] + [f'{f}{i}' for f in FINGERS for i in (1, 2, 3)] + ['thigh', 'shin', 'foot', 'toe']
        for s, k in (('L', 1), ('R', -1)):
            for n in order:
                if n in J: self.bone(n + s, A(J[n]) * [k, 1, 1])
        return self

    def socket(self, name, bone, pos, **kw):
        """pos in model space."""
        self.meta['sockets'][name] = dict(bone=bone, at=A(pos) - self.J[bone], **kw)

    def chain(self, prefix, parent, pts, side=None, **spring):
        """A chain of bones through pts (the last point is the tip). Returns bone names."""
        names = []; par = parent
        for i, p in enumerate(pts[:-1]):
            n = f'{prefix}{i + 1}{side or ""}'; self.bone(n, p, par); names.append(n); par = n
        if spring is not None and spring.get('on', True):
            spring.pop('on', None)
            self.meta['springs'].append(dict(bones=names, tip=A(pts[-1]) - A(pts[-2]), **spring))
        return names

    def jiggle(self, name, parent, pos, **kw):
        self.bone(name, pos, parent); self.meta['jiggle'].append(dict(bone=name, **kw)); return name

    def helper(self, name, parent, src, share=0.5, pos=None, **kw):
        """Bone that takes a share of src's rotation (volume preservation at joints)."""
        self.bone(name, self.J[src] if pos is None else pos, parent)
        self.meta['helpers'].append(dict(bone=name, src=src, k=share, **kw)); return name

    # -- geometry
    def add(self, mesh, kind='body', name=None, lods=(0.4, 0.15), **kw):
        if mesh is None or not len(mesh.f): return None
        p = dict(mesh=mesh, kind=kind, name=name or f'{kind}{len(self.parts)}', lods=lods, **kw)
        self.parts.append(p); return p

    def rescale(self, s, shift=(0, 0, 0)):
        """Scale a finished model (and shift it) so tiny or huge characters can be authored at a convenient size."""
        sh = A(shift); P = lambda v: A(v) * s + sh; D = lambda v: A(v) * s
        self.J = {b: P(v) for b, v in self.J.items()}
        for p in self.parts:
            p['mesh'].tf(None, sh, s)
            if 'lids' in p: p['lids'] = [[*P(l[:3]), l[3] * s] for l in p['lids']]
        M = self.meta
        for v in M.get('sockets', {}).values(): v['at'] = D(v['at'])
        for c in M.get('springs', []):
            c['tip'] = D(c['tip'])
            if 'r' in c: c['r'] *= s
        for c in M.get('jiggle', []):
            if 'max' in c: c['max'] *= s
        for c in M.get('colliders', []): c['a'], c['b'], c['r'] = P(c['a']), P(c['b']), c['r'] * s
        if 'skirt' in M:
            k = M['skirt']; k['tips'] = [D(t) for t in k['tips']]; k['legR'] *= s; k['r'] = k.get('r', 0.02) * s
        for k in ('height', 'eyeR', 'faceR', 'headR', 'span'):
            if k in M: M[k] *= s
        if 'faceAt' in M: M['faceAt'] = P(M['faceAt'])
        if 'body' in M:
            b = M['body']; b['belly'] = list(D(b['belly'])); b['head'] *= s; b['mouth'] = D(b['mouth'])
        look = M.setdefault('look', {}); look['detail'] = look.get('detail', 1) / s
        return self

    # -- export
    def save(self, path, extras=None):
        out = path if os.path.isabs(path) else os.path.join(GAME, path)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        G = Glb()
        bi = {b: i for i, b in enumerate(self.bones)}
        nodes = []
        for b in self.bones:
            p = self.par[b]; t = self.J[b] - (self.J[p] if p else 0)
            nodes.append({'name': b, 'translation': r5(t)})
        for b in self.bones:
            if self.par[b]: nodes[bi[self.par[b]]].setdefault('children', []).append(bi[b])
        roots = [bi[b] for b in self.bones if not self.par[b]]
        if self.bones:
            ibm = np.tile(np.eye(4, dtype=np.float32), (len(self.bones), 1, 1))
            for b in self.bones: ibm[bi[b], 3, :3] = -self.J[b]
            G.j['skins'] = [{'joints': list(range(len(self.bones))), 'inverseBindMatrices': G.acc(ibm.reshape(-1, 16), 'MAT4')}]
        G.j['meshes'] = []; G.j['materials'] = []
        allv = np.concatenate([p['mesh'].v for p in self.parts]); lo, hi = allv.min(0), allv.max(0)
        ext = float(max((hi - lo).max(), 1e-6))
        info = []
        for p in self.parts:
            info.append(self._part(G, p, bi, lo, ext))
            mi = len(G.j['materials']); G.j['materials'].append({'name': p['kind'], 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.6}})
            G.j['meshes'][-1]['primitives'][0]['material'] = mi
            n = {'name': p['name'], 'mesh': len(G.j['meshes']) - 1}
            if self.bones and not p.get('static'): n['skin'] = 0
            roots.append(len(nodes)); nodes.append(n)
        G.j['nodes'] = nodes; G.j['scenes'] = [{'nodes': roots}]; G.j['scene'] = 0
        meta = {k: v for k, v in self.meta.items() if not (v is None or (isinstance(v, (list, dict)) and not v))}
        meta.update(extras or {})
        G.j['extras'] = {'cast': r5(dict(meta, name=self.name, lo=lo, ext=ext, parts=info, v=1))}
        G.j['extensionsUsed'] = ['KHR_mesh_quantization']
        tmp = os.path.join(WORK, f'tmp-{os.getpid()}-{self.name}.glb')
        G.write(tmp)
        r = subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), tmp, out], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(r.stderr)
        os.remove(tmp)
        print(f'{os.path.relpath(out, GAME)}: {r.stdout.strip()}', flush=True)
        return out

    def _part(self, G, p, bi, lo, ext):
        m = p['mesh']
        # morphing vertices first
        keys = [k for k, d in m.k.items() if np.abs(d).max() > ext * 2e-5]
        nv = len(m.v)
        if keys:
            mag = np.max([np.linalg.norm(m.k[k], axis=1) for k in keys], 0); mov = mag > ext * 2e-5
            order = np.concatenate([np.where(mov)[0], np.where(~mov)[0]]); inv = np.empty(nv, int); inv[order] = np.arange(nv)
            m = m.take(order, inv[m.f]); nmov = int(mov.sum())
        else: nmov = 0
        n = m.n
        bits = getattr(self, 'bits', 16); st = 1 << (16 - bits)
        q = np.zeros((nv, 4), np.uint16); q[:, :3] = np.minimum(np.round((m.v - lo) / ext * 65535 / st) * st, 65535)
        at = {'POSITION': G.acc(q, 'VEC3', count3=True, minmax=True, norm=True)}
        nq = np.zeros((nv, 4), np.int8); nq[:, :3] = np.round(unit(n) * 127); at['NORMAL'] = G.acc(nq, 'VEC3', count3=True, norm=True)
        col = np.concatenate([np.clip(m.get('col', (0.6, 0.6, 0.6)), 0, 1), np.clip(m.get('ao', 1.0), 0, 1)[:, None]], 1)
        at['COLOR_0'] = G.acc(np.round(col * 255).astype(np.uint8), 'VEC4', norm=True)
        uv = m.a.get('uv', m.a.get('duv'))
        auto = m.get('auto', 1.0 if uv is None else 0.0) > 0.5
        if uv is None: uv = np.zeros((nv, 2))
        if bits < 16: uv = np.where(auto[:, None], 0, uv)
        at['TEXCOORD_0'] = G.acc(uv.astype(np.float32), 'VEC2', exp=14 if bits == 16 else 11)
        if 'uv1' in m.a: at['TEXCOORD_1'] = G.acc(np.round(np.clip(m.a['uv1'], 0, 1) * 65535).astype(np.uint16), 'VEC2', norm=True)
        surf = np.stack([m.get('mat', float(MAT['plain'])) + 64 * auto + 128 * (m.get('baked', 0.0) > 0.5), np.clip(m.get('sss', 0.0), 0, 1) * 255, np.clip(m.get('mask', m.get('blush', 0.0)), 0, 1) * 255, m.get('slot', 0.0)], 1)
        at['_SURF'] = G.acc(np.round(surf).astype(np.uint8), 'VEC4')
        if self.bones and not p.get('static'):
            names = [b for b in m.w if b in bi]
            missing = [b for b in m.w if b not in bi and np.max(m.w[b]) > 0.01]
            assert not missing, f'{self.name}/{p["name"]}: unknown bones {missing}'
            W = np.stack([m.w[b] for b in names], 1) if names else np.ones((nv, 1))
            ids = np.array([bi[b] for b in names] or [0])
            if W.shape[1] < 4: W = np.concatenate([W, np.zeros((nv, 4 - W.shape[1]))], 1); ids = np.concatenate([ids, np.zeros(4 - len(ids), int)])
            top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1)
            s = tw.sum(1, keepdims=True); tw = np.where(s > 1e-6, tw / np.maximum(s, 1e-6), [1, 0, 0, 0])
            tw[tw < 0.02] = 0; tw /= tw.sum(1, keepdims=True)
            wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
            jq = ids[top]; jq[wq == 0] = 0
            assert len(self.bones) < 256
            at['JOINTS_0'] = G.acc(jq.astype(np.uint8), 'VEC4'); at['WEIGHTS_0'] = G.acc(wq.astype(np.uint8), 'VEC4', norm=True)
        idx = m.f.astype(np.uint32 if nv > 65535 else np.uint16).ravel()
        G.j['meshes'].append({'name': p['name'], 'primitives': [{'attributes': at, 'indices': G.acc(idx, 'SCALAR', index=True)}]})
        d = {k: v for k, v in p.items() if k not in ('mesh', 'levels')}
        if p.get('levels'):
            # hand-made lower levels over the same vertices
            d['levels'] = [G.acc(np.asarray(l).astype(idx.dtype).ravel(), 'SCALAR', index=True) for l in p['levels']]
        d['nv'] = nv
        if keys:
            mx = max(np.abs(m.k[k]).max() for k in keys); shapes = []; I = []; D = []
            for k in keys:
                D_ = m.k[k][:nmov]; sc = np.abs(D_).max(); sel = np.where(np.linalg.norm(D_, axis=1) > max(sc * 0.01, ext * 2e-5))[0]
                if not len(sel): continue
                qq = np.zeros((len(sel), 4), np.int16); qq[:, :3] = np.round(D_[sel] / sc * 2047)
                qq[:, 3] = np.diff(sel, prepend=0).astype(np.int16) if nv < 32767 else 0
                assert nv < 32767
                shapes.append([k, len(sel), float(sc / 2047)]); D.append(qq)
            d['morph'] = G.view(np.concatenate(D), 8); d['shapes'] = shapes; d['nmov'] = nmov
        return d


CT = {np.dtype('float32'): 5126, np.dtype('uint16'): 5123, np.dtype('int16'): 5122, np.dtype('uint8'): 5121, np.dtype('int8'): 5120, np.dtype('uint32'): 5125}


class Glb:
    def __init__(self): self.j = {'asset': {'version': '2.0', 'generator': 'shrek cast kit'}, 'bufferViews': [], 'accessors': []}; self.buf = bytearray()

    def view(self, a, stride=None, mode='ATTRIBUTES', filt=None):
        while len(self.buf) % 4: self.buf.append(0)
        b = np.ascontiguousarray(a).tobytes()
        v = {'buffer': 0, 'byteOffset': len(self.buf), 'byteLength': len(b), 'extras': {'mode': mode, 'stride': stride}}
        if filt: v['extras'].update(filt)
        self.buf += b; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, a, typ, norm=False, count3=False, minmax=False, index=False, exp=None):
        a = np.ascontiguousarray(a)
        if index: vi = self.view(a, a.itemsize, 'TRIANGLES'); self.j['bufferViews'][vi]['target'] = 34963
        else:
            stride = a.itemsize * a.shape[1]
            vi = self.view(a, stride, 'ATTRIBUTES', {'exp': exp} if exp else None)
            if typ != 'MAT4': self.j['bufferViews'][vi].update(byteStride=stride, target=34962)
        acc = {'bufferView': vi, 'componentType': CT[a.dtype], 'count': len(a), 'type': typ}
        if norm: acc['normalized'] = True
        if minmax: acc['min'] = a[:, :3].min(0).tolist(); acc['max'] = a[:, :3].max(0).tolist()
        self.j['accessors'].append(acc); return len(self.j['accessors']) - 1

    def write(self, path):
        while len(self.buf) % 4: self.buf.append(0)
        self.j['buffers'] = [{'byteLength': len(self.buf)}]
        js = json.dumps(self.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(self.buf)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(self.buf), 0x004E4942)); f.write(self.buf)
