"""MakeHuman (CC0) bodies, targets and fitted proxies, posed onto the shared skeleton."""
import glob, gzip, json, os, pickle, re
import numpy as np
from lib import *

MH = f'{SRC}/mh'; DATA = f'{MH}/mpfb2/src/mpfb/data'; SYS = f'{MH}/sys'
NBODY = 13380


def read_obj(path):
    cache = f'{WORK}/obj/' + re.sub(r'[^\w.]', '_', os.path.relpath(path, MH)) + '.pkl'
    if os.path.exists(cache): return pickle.load(open(cache, 'rb'))
    v, vt, T, U, G, Q = [], [], [], [], [], []; groups = ['']
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g ') or line.startswith('usemtl '):
            g = line.split(None, 1)[1].strip()
            if line[0] == 'g' or groups[-1] == '' or True: groups.append(g)
        elif line.startswith('f '):
            f = [t.split('/') for t in line.split()[1:]]
            a = [int(c[0]) - 1 for c in f]; b = [int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in f]
            for k in range(1, len(a) - 1): T.append((a[0], a[k], a[k + 1])); U.append((b[0], b[k], b[k + 1])); G.append(len(groups) - 1)
            Q.append(len(a) - 2)
    r = (np.array(v), np.array(vt) if vt else np.zeros((1, 2)), np.array(T), np.array(U), np.array(G), groups, np.array(Q))
    os.makedirs(os.path.dirname(cache), exist_ok=True); tmp = f'{cache}.{os.getpid()}'; pickle.dump(r, open(tmp, 'wb')); os.replace(tmp, cache)
    return r


_t = {}
def target(name):
    if name in _t: return _t[name]
    for p in (f'{DATA}/targets/{name}.target.gz', f'{MH}/faceunits01/targets/faceunits/{name}.target', f'{MH}/visemes02/targets/visemes/{name}.target'):
        if os.path.exists(p): txt = (gzip.open(p, 'rt') if p.endswith('.gz') else open(p)).read(); break
    else: raise FileNotFoundError(name)
    a = np.array([l.split() for l in txt.splitlines() if l.strip() and l[0] not in '#"'], float).reshape(-1, 4)
    _t[name] = (a[:, 0].astype(int), a[:, 1:]); return _t[name]


def has(name):
    try: target(name); return True
    except FileNotFoundError: return False


_index = None
def find_target(short):
    """'nose-hump' -> 'nose/nose-hump', 'cheek-volume' -> 'cheek/*-cheek-volume'."""
    global _index
    if _index is None:
        _index = {}
        for f in glob.glob(f'{DATA}/targets/*/*.target.gz'):
            d, n = f.split('/')[-2:]; n = n[:-10]
            if n.startswith('r-'): continue
            full = f'{d}/' + ('*-' + n[2:] if n.startswith('l-') else n); key = n[2:] if n.startswith('l-') else n
            _index[key] = full
            for suf in ('-incr', '-decr'):
                if key.endswith(suf): _index[key[:-len(suf)]] = full[:-len(suf)] + '±'
            for a, b in (('-up', '-down'), ('-in', '-out'), ('-forward', '-backward'), ('-convex', '-concave')):
                if key.endswith(a): _index.setdefault(key[:-len(a)], (full, full[:-len(a)] + b))
    return _index[short]


def shape(**kw):
    """Signed sliders: shape(nose_hump=.5, chin_width=-.3, head_oval=.4)."""
    out = {}
    for k, w in kw.items():
        if not w: continue
        k = k.replace('_', '-')
        if '/' in k: out[k] = w; continue
        t = find_target(k)
        if isinstance(t, tuple): out[t[0] if w > 0 else t[1]] = abs(w)
        elif t.endswith('±'): out[t[:-1] + ('-incr' if w > 0 else '-decr')] = abs(w)
        else: out[t] = w
    return out


def macro(sex='male', age=30, race=(1, 0, 0), weight=0., muscle=0., ideal=0.):
    """age in years; race weights for caucasian, asian, african."""
    if age >= 25: o = min(1, (age - 25) / 65); ages = {'young': 1 - o, 'old': o}
    elif age >= 11: y = (age - 11) / 14; ages = {'child': 1 - y, 'young': y}
    else: c = max(0, (age - 1) / 10); ages = {'baby': 1 - c, 'child': c}
    s = {}; M = 'macrodetails/'; race = np.array(race, float) / sum(race)
    wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
    a, b = min(abs(muscle), 1), min(abs(weight), 1)
    for ag, k in ages.items():
        if k <= 0: continue
        for r, w in zip(('caucasian', 'asian', 'african'), race):
            if w > 0: s[f'{M}{r}-{"male" if sex == "male" else "female"}-{ag}'] = w * k
        for m, w, q in ((mu, 'averageweight', a * (1 - b)), (mu, wt, a * b), ('averagemuscle', wt, (1 - a) * b), ('averagemuscle', 'averageweight', (1 - a) * (1 - b))):
            if q * k > .01:
                s[f'{M}universal-{sex}-{ag}-{m}-{w}'] = q * k
                if ideal and has(f'{M}proportions/{sex}-{ag}-{m}-{w}-idealproportions'): s[f'{M}proportions/{sex}-{ag}-{m}-{w}-idealproportions'] = q * k * ideal
    return s


MAP = {'pelvis': 'hips', 'Root': 'hips', 'spine_01': 'spine', 'spine_02': 'chest', 'spine_03': 'upperChest', 'neck_01': 'neck', 'head': 'head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MAP.update({f'clavicle_{m}': 'shoulder' + s, f'upperarm_{m}': 'upperArm' + s, f'lowerarm_{m}': 'foreArm' + s, f'hand_{m}': 'hand' + s,
                f'thigh_{m}': 'thigh' + s, f'calf_{m}': 'shin' + s, f'foot_{m}': 'foot' + s, f'ball_{m}': 'toe' + s})
    for f, g in (('thumb', 'thumb'), ('index', 'index'), ('middle', 'middle'), ('ring', 'middle'), ('pinky', 'pinky')):
        MAP[f'{f}_01_{m}'] = g + s; MAP[f'{f}_02_{m}'] = g + '2' + s; MAP[f'{f}_03_{m}'] = g + '2' + s


class Base:
    def __init__(s):
        s.v, s.vt, T, U, G, groups, Q = read_obj(f'{DATA}/3dobjs/base.obj')
        g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
        s.groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}
        s.allT, s.allU, s.G, s.gnames = T, U, G, groups
        s.face = np.repeat(np.arange(len(Q)), Q)
        s.T, s.U = s.part('body'); s.bface = s.face[G == groups.index('body')]
        W = np.zeros((len(s.v), NB), np.float32)
        for k, l in json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights'].items():
            if l: a = np.array(l); W[a[:, 0].astype(int), BI[MAP[k]]] += a[:, 1]
        tot = W.sum(1, keepdims=True); s.W = W / np.maximum(tot, 1e-9)
        s.A = adjacency(NBODY, s.T)
        s.N0 = vnorm(s.v, s.T)

    def part(s, g):
        m = s.G == s.gnames.index(g); return s.allT[m], s.allU[m]

    def delta(s, spec):
        d = np.zeros_like(s.v)
        for name, w in spec.items():
            if not w: continue
            for n in ([name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]):
                i, x = target(n); d[i] += x * w
        return d

    def joint(s, v, n): return v[s.groups[n if n.startswith(('joint', 'helper')) else 'joint-' + n]].mean(0)

    def region(s, name):
        """Body vertices under one of MPFB's masks."""
        k = '_r' + name
        if not hasattr(s, k):
            im = load(f'{DATA}/textures/mpfb_{name}.jpg', 1024, 'L'); val = sample(im, s.vt[s.U.ravel()])
            out = np.zeros(len(s.v)); np.maximum.at(out, s.T.ravel(), val); setattr(s, k, out)
        return getattr(s, k)

    def layer(s, name):
        f = set(int(i) for i in json.load(gzip.open(f'{DATA}/uv_layers/{name}.json.gz')))
        out = np.zeros(len(s.v)); out[s.T[np.isin(s.bface, list(f))].ravel()] = 1; return out


_base = None
def base():
    global _base
    if _base is None: _base = Base()
    return _base


def joints(v):
    B = base(); J = lambda n: B.joint(v, n)
    j = {'hips': J('pelvis'), 'spine': J('spine-4'), 'chest': J('spine-3'), 'upperChest': J('spine-2'), 'neck': J('neck'), 'head': J('head')}
    lo, hi = j['spine'][1], j['neck'][1]
    for n, t in (('chest', .3), ('upperChest', .6)): j[n] = np.array([0, lo + (hi - lo) * t, j[n][2]])
    j['belly'] = j['spine'] + [0, .6, .6]
    j['eyeL'], j['eyeR'] = J('l-eye'), J('r-eye'); j['hair'] = j['head'] + [0, .9, -.6]
    tip = {}
    for s, m in (('L', 'l'), ('R', 'r')):
        F = lambda f, k: J(f'{m}-finger-{f}-{k}')
        j['shoulder' + s] = J(f'{m}-clavicle'); j['upperArm' + s] = J(f'{m}-shoulder'); j['foreArm' + s] = J(f'{m}-elbow'); j['hand' + s] = J(f'{m}-hand')
        j['twist' + s] = mix(j['foreArm' + s], j['hand' + s], .5)
        for f, ids in (('thumb', [1]), ('index', [2]), ('middle', [3, 4]), ('pinky', [5])):
            A = lambda k: np.mean([F(i, k) for i in ids], 0)
            j[f + s], j[f + '2' + s], tip[f + s] = A(1), A(2), A(4)
        tip['mid' + s] = F(3, 1); tip['ring' + s] = F(4, 1); tip['ring2' + s] = F(4, 2)
        j['thigh' + s] = J(f'{m}-upper-leg'); j['shin' + s] = J(f'{m}-knee'); j['foot' + s] = J(f'{m}-ankle'); j['toe' + s] = J(f'{m}-foot-1')
    return j, tip


def tpose(j, tip):
    R = {b: np.eye(3) for b in BONES}; fwd, up = np.array([0, 0, 1.]), np.array([0, 1, 0.])
    for s, sg in (('L', 1), ('R', -1)):
        out = np.array([sg, 0, 0.]); ua, fa, ha = j['upperArm' + s], j['foreArm' + s], j['hand' + s]
        across = norm(j['index' + s] - j['pinky' + s])
        R['hand' + s] = align(tip['mid' + s] - ha, across, out, fwd)
        R['foreArm' + s] = R['twist' + s] = align(ha - fa, across, out, fwd)
        R['upperArm' + s] = align(fa - ua, norm(np.cross(fa - ua, ha - fa)), out, -up * sg)
        for f in ('index', 'middle', 'pinky'):
            R[f + s] = align(j[f + '2' + s] - j[f + s], across, out, fwd); R[f + '2' + s] = align(tip[f + s] - j[f + '2' + s], across, out, fwd)
        Rh = R['hand' + s]; td = norm([sg * .75, -.25, .6])
        R['thumb' + s] = swing(Rh @ (j['thumb2' + s] - j['thumb' + s]), td) @ Rh
        R['thumb2' + s] = swing(Rh @ (tip['thumb' + s] - j['thumb2' + s]), td) @ Rh
        R['thigh' + s] = swing(j['shin' + s] - j['thigh' + s], [0, -1, 0]); R['shin' + s] = swing(j['foot' + s] - j['shin' + s], [0, -1, 0])
    T = {}
    for b in BONES:
        p = PARENT[b]; T[b] = j[b].copy() if p is None else T[p] + R[p] @ (j[b] - j[p])
    return R, T


class Body:
    """One shaped body in the T-pose, feet on the floor, `height` metres tall."""
    def __init__(s, spec, height, warp=None):
        B = s.B = base(); s.spec = spec
        s.raw = B.v + B.delta(spec)
        if warp: s.raw = warp(s.raw)
        j, tip = joints(s.raw); R, T = tpose(j, tip)
        s.R, s.src, s.dst = R, j, T
        p = s.pose(s.raw, B.W)
        lo, hi = p[:NBODY, 1].min(), p[:NBODY, 1].max(); s.k = height / (hi - lo); s.off = np.array([0, lo, T['hips'][2]])
        s.v = s.f(p); s.J = {b: s.f(q) for b, q in T.items()}; s.tip = {n: s.f(T['hand' + n[-1]] + R['hand' + n[-1]] @ (q - j['hand' + n[-1]])) for n, q in tip.items()}
        s.h = height; s.u = height / 1.8
        s.n = vnorm(s.v, B.T)
        # the forearm shares its twist with the wrist
        W = s.W = B.W.copy()
        for sd in 'LR':
            a, b = s.J['foreArm' + sd], s.J['hand' + sd]; t = ss(.1, .95, (s.v[:, 0] - a[0]) / (b[0] - a[0]))
            w = W[:, BI['foreArm' + sd]] * t; W[:, BI['foreArm' + sd]] -= w; W[:, BI['twist' + sd]] += w
        s.eye = (s.J['eyeL'] + s.J['eyeR']) / 2
        el = s.v[B.groups['helper-l-eye']]; s.eyeR = np.ptp(el[:, 1]) / 2
        up, dn = s.v[B.groups['helper-upper-teeth']], s.v[B.groups['helper-lower-teeth']]
        lips = s.v[:NBODY][B.region('lips')[:NBODY] > .6]
        s.mouth = np.array([0, np.median(lips[:, 1]), lips[:, 2].max()]); s.mouthW = np.abs(lips[:, 0]).max()
        s.hs = (s.eye[1] - s.mouth[1]) / .068
        hv = s.v[:NBODY][(wsum(W[:NBODY], ['head']) > .6)]
        mid = hv[np.abs(hv[:, 0]) < .01]
        s.nose = mid[mid[:, 2].argmax()]
        chin = mid[(mid[:, 1] < s.mouth[1]) & (mid[:, 2] > s.mouth[2] - .03 * s.hs)]; s.chin = chin[chin[:, 1].argmin()]
        band = hv[np.abs(hv[:, 1] - (s.eye[1] + .05 * s.hs)) < .012 * s.hs]
        s.skull = np.array([0, s.eye[1] + .02 * s.hs, (band[:, 2].min() + band[:, 2].max()) / 2])
        s.skullR = np.array([np.abs(band[:, 0]).max() * 1.02, hi * 0 + s.v[:NBODY, 1].max() - s.skull[1], np.ptp(band[:, 2]) / 2 * 1.04])

    def f(s, q): return (q - s.off) * s.k
    def pose(s, v, W):
        out = np.zeros_like(v, dtype=float)
        for b in BONES:
            w = W[:, BI[b]]; m = w > 0
            if m.any(): out[m] += ((v[m] - s.src[b]) @ s.R[b].T + s.dst[b]) * w[m, None]
        return out
    def at(s, name): return s.f(s.B.joint(s.raw, name))
    def w(s, *names): return wsum(s.W, names)


def bulk_warp(k=1., belly=1., limbs=1., chest=0., girth=0., spread=.35):
    """Adds girth beyond what the sliders reach: a rounder trunk, a belly and thicker limbs. Works in base-mesh units."""
    def w(v):
        B = base(); v = v.copy(); W = B.W; J = lambda n: B.joint(v, n)
        hip, nk = J('pelvis'), J('neck'); H = nk[1] - hip[1]; t = (v[:, 1] - hip[1]) / H
        tor = relax(wsum(W, TORSO + ['thighL', 'thighR']), adjacency(len(v), B.allT), 6, .5)
        cz = hip[2] + .2; prof = ss(-.45, .0, t) * ss(1.05, .7, t); g = np.exp(-((t - .25) / spread) ** 2) * (ss(1.05, .8, t) if spread > .35 else 1)
        sx = 1 + .13 * k * prof * tor; front = ss(-.3, .8, v[:, 2] - cz)
        v[:, 0] *= sx
        v[:, 2] += (v[:, 2] - cz) * (.12 * k * prof + .45 * belly * k * g * front) * tor
        v[:, 1] -= .25 * belly * k * g * front * tor * ss(.4, 0, t)
        if chest or girth:
            # a fuller chest and flanks, carried up toward the shoulders
            c = np.exp(-((t - .6) / .22) ** 2) * ss(1.02, .82, t); w = np.exp(-((t - .3) / .45) ** 2) * ss(-.4, -.05, t) * ss(1., .7, t)
            v[:, 2] += (v[:, 2] - cz) * (.22 * chest * c * (.4 + .6 * front) + .1 * girth * w) * tor
            v[:, 0] *= 1 + (.07 * chest * c + .12 * girth * w) * tor
        # arms move out with the shoulders and thicken
        A = adjacency(len(v), B.allT)
        for s, sg in (('L', 1), ('R', -1)):
            arm = relax(wsum(W, [b for b in ARMS + HANDS if b.endswith(s)]), A, 4, .5)
            sh, el = J(s.lower() + '-shoulder'), J(s.lower() + '-elbow')
            v[:, 0] += sg * abs(sh[0]) * (.1 * k + .06 * chest) * arm
            for a, b, names, amt in ((sh, el, ['upperArm' + s], .18), (el, J(s.lower() + '-hand'), ['foreArm' + s], .1), (J(s.lower() + '-upper-leg'), J(s.lower() + '-knee'), ['thigh' + s], .16), (J(s.lower() + '-knee'), J(s.lower() + '-ankle'), ['shin' + s], .08)):
                d = norm(b - a); q = v - a; rad = q - (q @ d)[:, None] * d; ww = relax(wsum(W, names), A, 4, .5)
                v += rad * (amt * limbs * k * ww)[:, None]
        return v
    return w


# ------------------------------------------------------------------ proxies
_found = None
def find(name, ext='mhclo'):
    global _found
    if _found is None:
        _found = {}
        for root, _, files in os.walk(MH):
            if '/mpfb2' in root: continue
            for f in files:
                stem, e = os.path.splitext(f)
                if e in ('.mhclo', '.proxy', '.mhmat'):
                    _found.setdefault((e[1:], stem), f'{root}/{f}'); _found.setdefault((e[1:], os.path.basename(root)), f'{root}/{f}')
    return _found[(ext, name)]


def material(path):
    txt = open(path, errors='ignore').read(); d = os.path.dirname(path); out = {}
    for k, v in re.findall(r'^\s*(\w+Texture)\s+(.+?)\s*$', txt, re.M):
        for c in (os.path.join(d, v), os.path.join(d, os.path.basename(v))):
            if os.path.exists(c): out[k.replace('Texture', '')] = c; break
    m = re.search(r'^diffuseColor\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)', txt, re.M)
    if m: out['color'] = np.array([float(x) for x in m.groups()], np.float32)
    return out


_px = {}
def proxy(name):
    if name in _px: return _px[name]
    path = find(name); d = os.path.dirname(path); txt = open(path, errors='ignore').read()
    refs, ws, offs, scale, obj, mat, mode = [], [], [], {}, None, None, None
    for line in txt.splitlines():
        t = line.split()
        if not t or t[0][0] == '#': continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3])); continue
        if t[0] == 'obj_file': obj = line.split(None, 1)[1].strip(); continue
        if t[0] == 'material': mat = line.split(None, 1)[1].strip(); continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v':
            if not re.match(r'^-?\d', t[0]): continue
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9: refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
    dele = set()
    if 'delete_verts' in txt:
        toks = txt.split('delete_verts')[1].split(); i = 0
        while i < len(toks):
            if i + 2 < len(toks) and toks[i + 1] == '-': dele.update(range(int(toks[i]), int(toks[i + 2]) + 1)); i += 3
            else:
                if toks[i].isdigit(): dele.add(int(toks[i]))
                i += 1
    mp = os.path.join(d, mat) if mat else None
    if not mp or not os.path.exists(mp): mp = (sorted(glob.glob(glob.escape(d) + '/*.mhmat')) or [None])[0]
    v, vt, T, U, G, groups, _ = read_obj(os.path.join(d, obj))
    lic = re.search(r'license\s+(.+)', txt, re.I); au = re.search(r'author\s+(.+)', txt, re.I)
    p = _px[name] = dict(name=name, dir=d, refs=np.array(refs), w=np.array(ws, float), off=np.array(offs, float), scale=scale, delete=np.array(sorted(dele), int),
                         v=v, vt=vt, T=T, U=U, G=G, groups=groups, tex=material(mp) if mp else {}, lic=lic[1].strip() if lic else '', author=au[1].strip() if au else '')
    return p


def fit(p, v):
    s = np.ones(3)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return (v[p['refs']] * p['w'][:, :, None]).sum(1) + p['off'] * s
def carry(p, vals): return (vals[p['refs']] * p['w'][:, :, None]).sum(1)


def split(T, U, vt):
    """Vertices unique in position and uv."""
    key = T.astype(np.int64) * 4000000 + U; uk, inv = np.unique(key.ravel(), return_inverse=True)
    return (uk // 4000000).astype(int), vt[uk % 4000000].copy(), inv.reshape(-1, 3)


def credit(name):
    """Author and licence of a community asset, from its pack's index."""
    for f in glob.glob(f'{MH}/*/packs/*.json'):
        try: d = json.load(open(f))
        except Exception: continue
        if name in d: return d[name]
    return None


def layout():
    """Triangles of the base mesh given over to the grafted head and neck (`head`), and the body's share."""
    B = base()
    if not hasattr(B, '_lay'):
        lab = islands(len(B.vt), B.U)[B.U[:, 0]]; own = np.zeros(len(lab), bool); face = np.zeros(len(lab), bool)
        for l in np.unique(lab):
            m = lab == l; c = B.v[B.T[m]].mean((0, 1))
            if c[1] > 5: own |= m; face |= m & (m.sum() > 3000)
        e = B.joint(B.v, 'l-eye'); c = B.v[B.T].mean(1) - [0, e[1], e[2]]
        # a slanted cut around the base of the neck, lower in front
        cut = own | ((c[:, 1] > -1.62 + .3 * np.clip(-c[:, 2] - .5, 0, 1.2)) & (np.abs(c[:, 0]) < 1.0) & (wsum(B.W, ['neck', 'head'])[B.T].mean(1) > .1))
        rim = np.intersect1d(np.unique(B.T[cut]), np.unique(B.T[~cut]))
        B._lay = dict(head=cut, face=face, body=~cut, rim=rim)
    return B._lay
