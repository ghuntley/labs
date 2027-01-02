"""Reader for the MakeHuman / MPFB2 base mesh, targets and proxies (CC0). Used for development bodies."""
import gzip, json, os, re, glob, functools
import numpy as np
from .geo import SRC, q2t

DATA = f'{SRC}/mpfb2/src/mpfb/data'
SYS = f'{SRC}/makehuman_system_assets'
NB = 13380


def read_obj(path):
    v, vt, faces, groups, g = [], [], [], [], ''
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '): v.append(line.split()[1:4])
        elif line.startswith('vt '): vt.append(line.split()[1:3])
        elif line.startswith(('g ', 'o ', 'usemtl ')): g = line.split(None, 1)[1].strip() if len(line.split()) > 1 else ''
        elif line.startswith('f '):
            f = []
            for tok in line.split()[1:]:
                p = tok.split('/')
                f.append((int(p[0]) - 1, int(p[1]) - 1 if len(p) > 1 and p[1] else 0))
            faces.append(f); groups.append(g)
    return np.array(v, float), np.array(vt, float) if vt else np.zeros((1, 2)), faces, groups


def triangulate(faces):
    T, TU, src = [], [], []
    for i, f in enumerate(faces):
        for k in range(1, len(f) - 1):
            c = (f[0], f[k], f[k + 1]); T.append([a for a, _ in c]); TU.append([b for _, b in c]); src.append(i)
    return np.array(T), np.array(TU), np.array(src)


@functools.lru_cache(None)
def target(name):
    for p in [f'{DATA}/targets/{name}.target.gz'] + glob.glob(f'{SRC}/*/targets/**/{name}.target', recursive=True) if '/' not in name else [f'{DATA}/targets/{name}.target.gz']:
        if os.path.exists(p):
            txt = (gzip.open(p, 'rt') if p.endswith('.gz') else open(p)).read(); break
    else: raise FileNotFoundError(name)
    a = np.array([l.split() for l in txt.splitlines() if l.strip() and not l.startswith('#')], float).reshape(-1, 4)
    return a[:, 0].astype(int), a[:, 1:]


class Base:
    def __init__(self):
        self.v, self.vt, self.faces, self.fg = read_obj(f'{DATA}/3dobjs/base.obj')
        g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
        self.groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}
        self.weights = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']
        body = [f for f, g in zip(self.faces, self.fg) if g == 'body']
        self.Q = np.array([[c[0] for c in f] for f in body]); self.QU = np.array([[c[1] for c in f] for f in body])
        self.T = q2t(self.Q); self.TUV = self.vt[q2t(self.QU)]

    def shape(self, spec):
        v = self.v.copy()
        for name, w in spec.items():
            if not w: continue
            for n in ([name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]):
                i, d = target(n); v[i] += d * w
        return v

    def joint(self, v, name): return v[self.groups['joint-' + name]].mean(0)

    def tris(self, group):
        return triangulate([f for f, g in zip(self.faces, self.fg) if g == group])[0]


@functools.lru_cache(None)
def base(): return Base()


def macro(male=1.0, muscle=0.0, weight=0.0, age=0.0, child=0.0, race=(1, 0, 0), height=0.0, ideal=0.0, cup=0.0):
    """MakeHuman macro targets. muscle, weight, height in -1..1; age 0 young..1 old."""
    M = 'macrodetails/'; s = {}
    def add(k, w):
        if w > 1e-3 and os.path.exists(f'{DATA}/targets/{k}.target.gz'): s[k] = s.get(k, 0) + w
    mu = 'maxmuscle' if muscle > 0 else 'minmuscle'; wt = 'maxweight' if weight > 0 else 'minweight'
    a, b = abs(muscle), abs(weight)
    combos = [('averagemuscle', 'averageweight', (1 - a) * (1 - b)), (mu, 'averageweight', a * (1 - b)), ('averagemuscle', wt, (1 - a) * b), (mu, wt, a * b)]
    for sex, sw in (('male', male), ('female', 1 - male)):
        for ag, aw in (('young', (1 - age) * (1 - child)), ('old', age * (1 - child)), ('child', child)):
            k = sw * aw
            if k < 1e-3: continue
            for r, rw in zip(('caucasian', 'asian', 'african'), race): add(f'{M}{r}-{sex}-{ag}', k * rw / sum(race))
            for m, w, cw in combos:
                add(f'{M}universal-{sex}-{ag}-{m}-{w}', k * cw)
                if height: add(f'{M}height/{sex}-{ag}-{m}-{w}-{"max" if height > 0 else "min"}height', k * cw * abs(height))
                if ideal: add(f'{M}proportions/{sex}-{ag}-{m}-{w}-idealproportions', k * cw * ideal)
                if cup and sex == 'female': add(f'breast/{sex}-{ag}-{m}-{w}-{"max" if cup > 0 else "min"}cup-averagefirmness', k * cw * abs(cup))
    return s


def find(name):
    hits = glob.glob(f'{SRC}/*/*/{name}/*.mhclo') + glob.glob(f'{SRC}/*/*/*/{name}/*.mhclo')
    if not hits: raise FileNotFoundError(name)
    return hits[0]


@functools.lru_cache(None)
def proxy(name):
    path = find(name); d = os.path.dirname(path)
    refs, ws, offs, scale, obj, mat, dele, meta = [], [], [], {}, None, None, [], {}
    mode = None
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t: continue
        if t[0].startswith('#'):
            m = re.match(r'#\s*(author|license)\s*:?\s*(.*)', line.strip(), re.I)
            if m: meta[m.group(1).lower()] = m.group(2).strip()
            continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3])); continue
        if t[0] == 'obj_file': obj = line.split(None, 1)[1].strip(); continue
        if t[0] == 'material': mat = line.split(None, 1)[1].strip(); continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if not re.match(r'^-?[\d.]', t[0]):
            if mode == 'v' and refs: mode = None
            continue
        if mode == 'v':
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9: refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
        elif mode == 'd':
            i = 0
            while i < len(t):
                if i + 2 < len(t) and t[i + 1] == '-': dele += list(range(int(t[i]), int(t[i + 2]) + 1)); i += 3
                else: dele.append(int(t[i])); i += 1
    v, vt, faces, groups = read_obj(os.path.join(d, obj))
    T, TU, fsrc = triangulate(faces)
    tex = {}
    if mat and os.path.exists(os.path.join(d, mat)):
        for line in open(os.path.join(d, mat), encoding='utf8', errors='ignore'):
            t = line.split(None, 1)
            if len(t) == 2 and t[0].lower().endswith('texture'):
                p = os.path.join(d, os.path.basename(t[1].strip()))
                if os.path.exists(p): tex[t[0].lower().replace('texture', '')] = p
    return dict(name=name, dir=d, V=v, T=T, TUV=vt[TU], faces=faces, groups=np.array(groups)[fsrc] if groups else None, refs=np.array(refs),
                w=np.array(ws, float), off=np.array(offs, float), scale=scale, delete=np.array(dele, int), tex=tex, meta=meta)


def fit(p, v):
    s = np.ones(3)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return (v[p['refs']] * p['w'][:, :, None]).sum(1) + p['off'] * s
