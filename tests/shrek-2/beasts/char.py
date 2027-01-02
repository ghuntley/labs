"""Shared plumbing for character scripts: look registry, previews, posing, export."""
import os, sys, json, math, pickle, glob
import numpy as np
from kit import *
from surf import *
from rig import *
from head import *
from face import FaceParts
from body import *

LOOKDIR = os.path.join(WORK, 'looks'); os.makedirs(LOOKDIR, exist_ok=True)


class Look:
    """Collects the pieces of one look."""

    def __init__(self, ref, skel, height, base=None, scale=1.0):
        """height in working units; `scale` converts working units to metres on export."""
        self.ref, self.sk, self.H, self.S = ref, skel, height, scale
        self.items = []      # (group, mesh, morphs)
        self.meta = dict(base or {})
        self.meta.update(parts=list(self.meta.get('parts', [])))

    def add(self, m, mat=None, bone=None, group='body', w=None, morphs=None, sym=False, name=None):
        if isinstance(m, (list, tuple)):
            return [self.add(x, mat, bone, group, w, morphs, sym, name) for x in m]
        if mat is not None: shade(m, mat)
        if m.n is None: m.normals()
        if name: m.meta['name'] = name
        if bone is not None:
            if isinstance(bone, str): self.sk.rigid(m, bone)
            elif isinstance(bone, dict): self.sk.blend(m, bone)
            elif callable(bone): bone(m)
        if w is not None: m.w = w
        if 'duv' not in m.a and 'uv' in m.a: m.a['duv'] = m.a['uv'].copy()
        ms = self.sk.both(m) if sym else [m]
        for x in ms: self.items.append((group, x, morphs or {}))
        return m

    def add_face(self, fp, neck_w=None, group='face'):
        for m, mo in fp.finish(neck_w): self.items.append((group, m, mo))
        self.face_eyes = fp.eye_guard()

    def meshes(self, group=None): return [m for g, m, _ in self.items if group is None or g == group]

    def ao(self, extra=(), r=None, rays=20, strength=1.0, skip=()):
        """Bake ambient occlusion per vertex over the whole look."""
        ms = [m for g, m, _ in self.items if g not in skip and not m.meta.get('noocc')]
        occ = merge([Mesh(m.v, m.f, m.n) for m in list(ms) + list(extra)])
        b = occ.bvh(); r = r or self.H * 0.12
        for g, m, _ in self.items:
            if g in skip or m.meta.get('noao'): continue
            o = b.ao(m.v + m.n * r * 0.01, m.n, rays, r, r * 0.01)
            o = m.smoothed(1, 0.5, 0, None, o)
            o = 1 - (1 - o) * strength * 0.85
            m.a['ao'] = np.minimum(m.a['ao'], o) if 'ao' in m.a else o
        return self

    def pack(self, name, size=1024, groups=None, ssize=None, lods=((0.45, 0.01), (0.15, 0.05)), q=86, **ex):
        """Export the listed groups as one pack; returns nothing, records parts in meta."""
        P = Pack(name, size, ssize); P.scale = self.S; groups = groups or sorted({g for g, _, _ in self.items})
        for g in groups:
            it = [(m, mo) for gg, m, mo in self.items if gg == g]
            if not it: continue
            kind, _, tag = g.partition(':')
            e = dict(ex.get(g, {}))
            if tag: e['group'] = tag
            if kind == 'face': e['eyes'] = getattr(self, 'face_eyes', [])
            if tag.endswith('cards'): e.setdefault('lods', ()); e.setdefault('maxLod', 1)
            if kind in ('card', 'glass', 'wing'):
                for m, _ in it: m.meta['notex'] = True; m.a.setdefault('kuv', m.a.get('uv'))
            P.part(g.replace(':', '_'), [m for m, _ in it], self.sk, kind, [mo for _, mo in it], lods=e.pop('lods', lods), **e)
            self.meta['parts'].append(f'{name}/{g.replace(":", "_")}')
        P.extras.update(ex.get('_pack', {}))
        P.build(q, debug=bool(os.environ.get('CAST_DEBUG')))
        return P

    def save(self, **kw):
        self.meta.update(kw)
        d = dict(self.meta); d.update(self.sk.export()); d['rig'] = d.pop('kind'); d['height'] = self.H
        if self.S != 1: d = rescale(json.loads(json.dumps(d)), self.S)
        d['id'], d['look'] = self.ref.split(':')
        used = set()
        json.dump(d, open(os.path.join(LOOKDIR, self.ref.replace(':', '.') + '.json'), 'w'), separators=(',', ':'))
        return d

    def tris(self): return sum(len(m.f) for _, m, _ in self.items)


def rescale(d, S):
    """Convert every length in a look definition from working units to metres."""
    f = lambda v: [f(x) for x in v] if isinstance(v, (list, tuple)) else (round(v * S, 5) if isinstance(v, (int, float)) else v)
    d['height'] = round(d['height'] * S, 4)
    d['bones'] = [[n, p, *f(q)] for n, p, *q in d['bones']]
    for h in d.get('helpers', {}).values():
        for k in ('tip', 'amt', 'rad', 'at', 'arc'):
            if k in h: h[k] = f(h[k])
    for s in d.get('sockets', {}).values(): s['pos'] = f(s['pos'])
    if d.get('eyes'): d['eyes']['r'] = f(d['eyes']['r'])
    if d.get('fur'): d['fur']['len'] = f(d['fur']['len'])
    for c in d.get('colliders', []): c[2] = f(c[2])
    b = d.get('body', {})
    for k in list(b):
        if k not in ('armDown',): b[k] = f(b[k])
    if 'frame' in d: d['frame'] = {k: f(v) for k, v in d['frame'].items()}
    if 'dims' in d: d['dims'] = {k: f(v) for k, v in d['dims'].items()}
    return d


# ------------------------------------------------------------------ offline posing for previews
def fk(sk, rot):
    """rot: {bone: (rx,ry,rz) degrees}. Returns {bone: 4x4}."""
    Wm = {}
    for n in sk.names:
        p = sk.parent[n]; L = np.eye(4); L[:3, 3] = sk.pos[n] - (sk.pos[p] if p else 0)
        if n in rot: L[:3, :3] = rotm(*rot[n])
        h = sk.helpers.get(n)
        if h and h.get('k') == 'half' and h['src'] in rot: L[:3, :3] = rotm(*[x * h.get('f', 0.5) for x in rot[h['src']]])
        Wm[n] = (Wm[p] @ L) if p else L
    return Wm


def posed(sk, ms, rot):
    Wm = fk(sk, rot); S = np.array([Wm[n] @ np.array([[1, 0, 0, -sk.pos[n][0]], [0, 1, 0, -sk.pos[n][1]], [0, 0, 1, -sk.pos[n][2]], [0, 0, 0, 1.]]) for n in sk.names])
    out = []
    for m in ms:
        o = m.copy()
        if m.w is not None:
            W = sk.fit(m.w); T = np.einsum('vb,bij->vij', W, S)
            o.v = np.einsum('vij,vj->vi', T[:, :3, :3], m.v) + T[:, :3, 3]; o.n = norm(np.einsum('vij,vj->vi', T[:, :3, :3], m.n))
        out.append(o)
    return out


def rest_pose(down=68, extra=None):
    r = {'upperarm_l': (0, 0, -down), 'upperarm_r': (0, 0, down), 'forearm_l': (0, -12, 0), 'forearm_r': (0, 12, 0)}
    r.update(extra or {}); return r


def preview_cols(ms):
    """Evaluate paint at vertices for quick previews."""
    out = []
    for m in ms:
        o = m.copy(); mat = m.meta.get('mat')
        if mat is not None and len(m.v):
            try: o.a['col'] = np.clip(eval_paint(mat, m.v, m.n, {k: v for k, v in m.a.items() if v.dtype.kind == 'f'}).col, 0, 1)
            except Exception as e: print('paint failed', m.meta.get('name'), e); raise
        o.a.setdefault('ao', np.ones(len(o.v)))
        out.append(o)
    return out


def read_manifest(path):
    """Looks already published, so that rebuilding one character keeps the others."""
    if not os.path.exists(path): return {}
    sk, out, cur = {}, {}, None
    for ln in open(path):
        ln = ln.strip().rstrip(',')
        if ln.startswith('export const SKELS'): cur = 's'; continue
        if ln.startswith('export const LOOKS'): cur = 'l'; continue
        if not cur or ln.startswith('}'): continue
        if cur == 's': k, v = ln.split(':', 1); sk[k] = json.loads(v)
        else:
            k, v = ln.split('":', 1); d = json.loads(v); d['bones'] = sk[d.pop('b')]; out[k[1:]] = d
    return out


def write_manifest():
    path = os.environ.get('CAST_MANIFEST', os.path.join(GAME, 'beasts/looks.js'))
    looks = read_manifest(path)
    for f in sorted(glob.glob(os.path.join(LOOKDIR, '*.json'))):
        d = json.load(open(f)); looks[f"{d['id']}:{d['look']}"] = d
    looks = dict(sorted(looks.items()))
    # share identical skeletons
    skels, out = {}, {}
    for k, d in looks.items():
        b = json.dumps(d.pop('bones'), separators=(',', ':')); sid = skels.setdefault(b, f'b{len(skels)}'); d['b'] = sid; out[k] = d
    js = '// Generated by tests/shrek-2/beasts/build.py. Skeletons, sockets and part lists for every look.\n'
    js += 'export const SKELS = {\n' + ''.join(f'{v}:{k},\n' for k, v in skels.items()) + '};\n'
    js += 'export const LOOKS = {\n' + ''.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))},\n' for k, v in out.items()) + '};\n'
    open(path, 'w').write(js)
    return out


PREVIEW = 'preview' in sys.argv


def emit_base(base, name, size=1024, **kw):
    if PREVIEW: base.meta['parts'] = [name + '/x']; return
    base.pack(name, size, **kw)


POST_AO = []


def emit(b, lk, base, name, size=1024, **kw):
    if b is not None:
        for m in lk.meshes(): apply_helpers(b, m)
        if getattr(b, 'rebind', 0.8) and b.sk.kind == 'biped':
            dn = lk.meta.get('body', {}).get('armDown', 65) * 0.8
            rebind(b.sk, lk.meshes(), {'upperarm_l': (0, 0, -dn), 'upperarm_r': (0, 0, dn)}, shoulder_region(b), amount=getattr(b, 'rebind', 0.8))
    extra = (base.meshes() if base is not None else []) + getattr(lk, 'borrowed', [])
    lk.ao(extra=extra, **kw.pop('ao', {}))
    for fn in POST_AO: fn(lk)
    if PREVIEW or os.environ.get('CAST_PREVIEW'):
        ms = preview_cols([m for g, m, _ in lk.items if not g.endswith('cards')] + extra)
        if lk.sk.kind == 'biped': ms = posed(lk.sk, ms, rest_pose(lk.meta.get('body', {}).get('armDown', 65)))
        print(lk.ref, sum(len(m.f) for m in ms), 'tris ->', views(ms, f'/tmp/bz/p_{lk.ref.replace(":", "_")}.jpg', yaws=(0, 35, 90, 180), size=512))
    if PREVIEW: return
    lk.pack(name, size, **kw); lk.save()


def main(table):
    """table: {look: builder(list_of_looks)}"""
    want = [a for a in sys.argv[1:] if a != 'preview'] or list(table)
    todo = {}
    for w in want: todo.setdefault(table[w], []).append(w)
    for fn, ls in todo.items(): fn(ls)
    if not PREVIEW and not os.environ.get('CAST_NOMANIFEST'): write_manifest()


def skin_mats(sk, rot):
    Wm = fk(sk, rot); out = []
    for n in sk.names:
        Ti = np.eye(4); Ti[:3, 3] = -sk.pos[n]; out.append(Wm[n] @ Ti)
    return np.array(out)


def rebind(sk, ms, rot, region, it=12, lam=0.5, amount=1.0):
    """Corrective bind: pose the meshes, relax deformation in `region(P)->w`, and solve back to rest
    so that the relaxed shape appears in that pose (and near it)."""
    S = skin_mats(sk, rot)
    for m in ms:
        if m.w is None or m.meta.get('norebind'): continue
        w = np.clip(region(m.v), 0, 1) * amount
        if w.max() < 0.01: continue
        W = sk.fit(m.w).astype(float); T = (W @ S[:, :3, :].reshape(len(S), 12)).reshape(-1, 3, 4)
        P = np.einsum('vij,vj->vi', T[:, :, :3], m.v) + T[:, :, 3]
        # work on welded topology so seams stay shut
        q = np.round(m.v * 2e4).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        wm = Mesh(P[first], inv[m.f]); ww = w[first].copy()
        ww[np.unique(wm.boundary())] *= 0.3
        # delta mush: smooth both rest and posed, restore rest detail
        R0 = Mesh(m.v[first], inv[m.f]).normals(); Rs = R0.smoothed(it, lam, 0, ww)
        Ps = wm.smoothed(it, lam, 0, ww)
        det = np.einsum('vij,vj->vi', T[first][:, :, :3], R0.v - Rs)
        target = Ps + det
        # partial: blend toward mushed result
        Pn = lerp(wm.v, target, np.minimum(1, ww * 1.5)[:, None])[inv]
        A_ = T[:, :, :3] + np.eye(3) * 1e-6
        newv = np.linalg.solve(A_, (Pn - T[:, :, 3])[..., None])[..., 0]
        mv = w > 0.01; m.v[mv] = newv[mv]
        old = m.n.copy(); m.normals(); 
        # keep authored normals outside the region; weld inside
        acc = np.zeros((len(first), 3)); np.add.at(acc, inv, m.n); nn = norm(acc)[inv]
        m.n = norm(lerp(old, nn, np.minimum(1, w * 3)[:, None]))
    return ms


def shoulder_region(b, k=1.0):
    ua = b['upperarm']; r = float(b.limbs['upperarm'][2][0]) * 2.2 * k; cap_ = getattr(b, 'seam_y', None)
    def f(P):
        q = P * A(1, 1, 1); q[:, 0] = np.abs(q[:, 0]); w = np.exp(-(np.linalg.norm(q - ua, axis=1) / r) ** 2 * 1.5) * 1.3
        return w if cap_ is None else w * sstep(cap_ - r * 0.1, cap_ - r * 0.6, q[:, 1])
    return f


# ------------------------------------------------------------------ quick head previews
def fake_eyes(fp, iris='#5a3a20', size=0.5):
    out = []
    for s in (1, -1):
        c, R = fp.h.eye_frame(s); r = fp.h.E['r']
        e = sphere((0, 0, 0), 1, 32, 24, rot=(90, 0, 0)); z = e.v[:, 2]; q = np.hypot(e.v[:, 0], e.v[:, 1])
        col = np.tile(rgb('#e0d8cc'), (len(e.v), 1)); col[(q < size) & (z > 0)] = rgb(iris); col[(q < size * 0.4) & (z > 0)] = 0.03
        e.a['col'] = col; e.xform(t=c, rot=R, s=r); out.append(e)
    return out


def head_meshes(fp, pose=None, extra=()):
    ms = []
    for m, mo, _ in fp.parts:
        o = preview_cols([m])[0]
        for k, w in (pose or {}).items():
            if k in mo: o.v = o.v + mo[k] * w
        if pose: o.normals()
        ms.append(o)
    return ms + fake_eyes(fp) + list(extra)


def show_head(fp, path='/tmp/bz/head.jpg', ref=None, yaws=(0, 35, 90), size=480, extra=(), at=None, dist=None):
    ms = head_meshes(fp, None, extra)
    return views(ms, path, at=at, dist=dist, yaws=yaws, size=size, ref=ref)


def show_expr(fp, path='/tmp/bz/hex.jpg', at=None, dist=None, size=300, yaw=15):
    from PIL import Image
    B = lambda n, v=1: {n + 'L': v, n + 'R': v}
    poses = [{}, {'jawOpen': 1}, {**B('smile'), **B('cheek', .6)}, {**B('frown'), **B('browIn')}, {**B('browDn'), **B('lipUp', .6), 'sneer': 1}, {**B('blink')}, {'pucker': 1}, {'funnel': 1, 'jawOpen': .4}, {**B('browUp'), 'eyeWide': 1, 'jawOpen': .5}, {'wide': 1, 'jawOpen': .3, **B('smile', .5)}]
    lo, hi = fp.h.m.v.min(0), fp.h.m.v.max(0); at = (lo + hi) / 2 if at is None else A(at); dist = dist or (hi - lo).max() * 2.6
    a = math.radians(yaw); eye = at + dist * A(math.sin(a), 0.05, math.cos(a))
    out = Image.new('RGB', (size * 5, size * 2))
    for i, p in enumerate(poses): out.paste(render(head_meshes(fp, p), eye, at, 25, size, size), ((i % 5) * size, (i // 5) * size))
    out.save(path); return path
