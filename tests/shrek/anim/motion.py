"""More motion sources (generated takes, Project Motion) and the tools that fit them to the game's clips.
Names: 'gen:point.3' a generated sample, 'pm:cmu-111-25' a Project Motion clip, 'rb:m_wave_01' Rocketbox,
'ual:Idle_Loop' Quaternius, 'cmu:140_08' an original CMU take,
'ff:cross' an ACCAD strike already trimmed for Freeflow. A leading '~' mirrors; '@a:b' trims in seconds."""
import csv, glob, json, os, re, subprocess, sys, zlib
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d, uniform_filter1d, maximum_filter1d
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.append(HERE + '/gen')
from sources import *
import soma

CACHE = os.environ.get('MOCAP', '/tmp/mocap')
T = lambda m: np.swapaxes(m, -1, -2)
rv = lambda v: Rot.from_rotvec(v).as_matrix()
vec = lambda M: Rot.from_matrix(M).as_rotvec()
ry = lambda a: Rot.from_euler('y', np.asarray(a, float).reshape(-1, 1)).as_matrix()
rx = lambda a: Rot.from_euler('x', np.asarray(a, float).reshape(-1, 1)).as_matrix()
rz = lambda a: Rot.from_euler('z', np.asarray(a, float).reshape(-1, 1)).as_matrix()
mean_rot = lambda M: Rot.from_matrix(np.asarray(M).reshape(-1, 3, 3)).mean().as_matrix()
ARM = {s: [b + s for b in ('clav', 'arm', 'fore', 'hand')] for s in 'LR'}
LEG = {s: [b + s for b in ('thigh', 'shin', 'foot', 'toe')] for s in 'LR'}
TRUNK = ['spine', 'chest', 'chest2']; HEAD = ['neck', 'head']
ARMS = ARM['L'] + ARM['R']; LEGS = LEG['L'] + LEG['R']; UPPER = TRUNK + HEAD + ARMS


def slerp(A, B, t):
    t = np.asarray(t, float)
    return mat(nlerp(quat(A), quat(B), t[..., None] if t.ndim else t))


def basis(d, r):
    x = norm(d); r = np.asarray(r, float); y = norm(r - x * (r * x).sum(-1, keepdims=True))
    return np.stack([x, y, np.cross(x, y)], -1)


def smoothq(M, sig):
    q = quat(M); s = np.cumprod(np.where((q[1:] * q[:-1]).sum(1) < 0, -1., 1.)); q[1:] *= s[:, None]
    return mat(norm(gaussian_filter1d(q, sig, axis=0, mode='nearest')))


def make(W, root, fps=30, grip=None): return Clip(W, np.asarray(root, float), fk(W, np.asarray(root, float)), fps, grip)
def refit(c, W=None, root=None): return make(W or c.W, c.root if root is None else root, c.fps, c.grip)


# ------------------------------------------------------------------ generated takes
SMAP = {'hips': 'Hips', 'spine': 'Spine1', 'chest': 'Spine2', 'chest2': 'Chest', 'neck': 'Neck1', 'head': 'Head'}
for _s, _w in (('L', 'Left'), ('R', 'Right')):
    for _a, _b in zip(('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'Leg', 'Shin', 'Foot', 'ToeBase')): SMAP[_a + _s] = _w + _b
# SOMA's resting posture against ours.
SCAL = {b: np.eye(3) for b in BONES}
for _b, _v in {'chest': (.1, 0, 0), 'neck': (-.14, 0, 0), 'head': (.06, 0, 0), 'clavL': (-.3, .2, .14), 'clavR': (-.3, -.2, -.14), 'handL': (.2, 0, 0), 'handR': (.2, 0, 0)}.items(): SCAL[_b] = rv(_v)
SK = .889 / .855   # SOMA metres to hip heights


def soma_fk(r, G):
    P = np.zeros((len(r), 30, 3)); P[:, 0] = r
    for j, p in enumerate(soma.PAR):
        if p >= 0: P[:, j] = P[:, p] + G[:, p] @ (soma.REST[j] - soma.REST[p])
    return P


def from_soma(r, G):
    P = soma_fk(r, G); W = {b: G[:, soma.SI[s]] @ SCAL[b] for b, s in SMAP.items()}
    W['chest'] = slerp(W['spine'], W['chest2'], .5); W['neck'] = slerp(W['chest2'], W['head'], .5)
    mid = (P[:, 22] + P[:, 26]) / 2
    root = (mid - [0, .06, 0]) * SK + [0, .11, 0]
    return make(W, root)


def to_soma(c):
    """For guides: our clip onto SOMA."""
    G = np.tile(np.eye(3), (len(c), 30, 1, 1))
    for b, s in SMAP.items(): G[:, soma.SI[s]] = c.W[b] @ SCAL[b].T
    G[:, soma.SI['Neck2']] = slerp(G[:, 4], G[:, 6], .5)
    for j, p in enumerate(soma.PAR):
        if soma.NAMES[j] in ('Jaw', 'LeftEye', 'RightEye') or soma.NAMES[j].endswith('End'): G[:, j] = G[:, p]
    mid = (c.root - [0, .11, 0]) / SK + [0, .06, 0]
    return mid - G[:, 0] @ ((soma.REST[22] + soma.REST[26]) / 2), G


# ------------------------------------------------------------------ Project Motion
PMAP = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Chest', 'chest2': 'Chest', 'neck': 'Neck', 'head': 'Head'}
for _s, _w in (('L', 'Left'), ('R', 'Right')):
    for _a, _b in zip(('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes')): PMAP[_a + _s] = _w + _b
PMURL = 'https://huggingface.co/datasets/jakewv/project-motion/resolve/main/'
_cat = None


def catalog():
    global _cat
    if _cat is None:
        f = CACHE + '/pm/catalog.csv'; os.makedirs(CACHE + '/pm', exist_ok=True)
        if not os.path.exists(f): subprocess.run(['curl', '-sfL', '--retry', '4', '-o', f, PMURL + 'catalog.csv'], check=True)
        _cat = {r['id']: r for r in csv.DictReader(open(f))}
    return _cat


def pm_file(i):
    p = catalog()[i]['path']; f = f'{CACHE}/pm/{p}'
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True)
        subprocess.run(['curl', '-sfL', '--retry', '4', '-o', f + '.part', PMURL + 'bvh/' + p], check=True); os.replace(f + '.part', f)
    return f


def pm_fetch(ids):
    from concurrent.futures import ThreadPoolExecutor
    catalog()
    with ThreadPoolExecutor(8) as ex: list(ex.map(pm_file, ids))


def read_bvh(path, fps=30, M=PMAP, first=0):
    head, mot = open(path).read().split('MOTION'); lines = mot.strip().splitlines()
    dt = float(lines[1].split()[-1]); step = max(1, round(1 / fps / dt))
    rows = lines[2:2 + first] + [l for l in lines[2 + first::step] if l.strip()]
    D = np.array(' '.join(rows).split(), float).reshape(len(rows), -1)
    names, par, off, ch, stack, end = [], [], [], [], [], False
    for t in re.finditer(r'(ROOT|JOINT)\s+(\S+)|(End)\s+Site|OFFSET\s+(\S+)\s+(\S+)\s+(\S+)|CHANNELS\s+\d+([^\n]*)|(\{)|(\})', head):
        if t[2]: names.append(t[2]); par.append(stack[-1] if stack else -1); end = False; cur = len(names) - 1
        elif t[3]: end = True; cur = -1
        elif t[4] and not end: off.append([float(t[4]), float(t[5]), float(t[6])])
        elif t[7] is not None: ch.append(t[7].split())
        elif t[8]: stack.append(cur)
        elif t[9]: stack.pop()
    G, P, k = {}, {}, 0
    for j, n in enumerate(names):
        c = ch[j]; d = D[:, k:k + len(c)]; k += len(c)
        rot = [i for i, x in enumerate(c) if x.endswith('rotation')]; pos = [i for i, x in enumerate(c) if x.endswith('position')]
        L = Rot.from_euler(''.join(c[i][0] for i in rot), d[:, rot], degrees=True).as_matrix()
        if par[j] < 0: G[n] = L; P[n] = d[:, pos] + off[j]
        else: p = names[par[j]]; G[n] = G[p] @ L; P[n] = P[p] + G[p] @ np.array(off[j])
    return {b: G[M[b]] for b in BONES}, {b: P[M[b]] for b in BONES}, 1 / dt / step


def hinge(s, kind): return np.array([0, -1. if s == 'L' else 1., 0]) if kind == 'arm' else np.array([1., 0, 0])
def cdir(s, kind): return np.array([1. if s == 'L' else -1., 0, 0]) if kind == 'arm' else np.array([0, -1., 0])


def pm_group(i):
    """Clips sharing a calibration: a CMU subject, or a whole set."""
    m = re.match(r'cmu-(\d+)-', i)
    if m: return 'cmu' + m[1]
    m = re.match(r'(accad-\w+?)-', i)
    return m[1] if m else catalog()[i]['path'].split('/')[0]


_cal = {}
def pm_cal(i):
    g = pm_group(i)
    if g in _cal: return _cal[g]
    f = f'{HERE}/cal/{g}.json'
    if os.path.exists(f):
        _cal[g] = {b: rv(v) for b, v in json.load(open(f)).items()}; return _cal[g]
    ids = [k for k in catalog() if pm_group(k) == g]
    ids = [k for k in ids if float(catalog()[k]['seconds']) < 60] or ids
    pick = [ids[int(x)] for x in np.linspace(0, len(ids) - 1, min(8, len(ids)))]
    pm_fetch(pick)
    S = [read_bvh(pm_file(k), 10) for k in pick]
    G = {b: np.concatenate([s[0][b] for s in S]) for b in BONES}; P = {b: np.concatenate([s[1][b] for s in S]) for b in BONES}
    C = {b: np.eye(3) for b in BONES}
    for s in 'LR':
        for kind, (u, l, e) in (('arm', ARM[s][1:]), ('leg', LEG[s][:3])):
            du, dl = norm(P[l] - P[u]), norm(P[e] - P[l]); h = np.cross(du, dl); sel = np.linalg.norm(h, axis=1) > .45
            lu = norm(np.einsum('fji,fj->fi', G[u], du).mean(0)); ll = norm(np.einsum('fji,fj->fi', G[l], dl).mean(0))
            hu = hl = hinge(s, kind)
            if sel.sum() > 20:
                mu = np.einsum('fji,fj->fi', G[u][sel], h[sel]).mean(0); ml = np.einsum('fji,fj->fi', G[l][sel], h[sel]).mean(0)
                if np.linalg.norm(mu) > .4: hu = norm(mu)
                if np.linalg.norm(ml) > .4: hl = norm(ml)
            F = basis(cdir(s, kind), hinge(s, kind)).T
            C[u] = basis(lu, hu) @ F; C[l] = basis(ll, hl) @ F
        C['hand' + s] = mean_rot(T(G['fore' + s]) @ G['hand' + s]).T @ C['fore' + s]
    # Level the trunk and head over upright frames.
    up = norm(P['neck'] - P['hips']); left = norm(P['thighL'] - P['thighR']); fwd = norm(np.cross(left, [0, 1., 0]))
    sel = (up[:, 1] > .93) & (P['hips'][:, 1] > np.percentile(P['hips'][:, 1], 60) - .08)
    if sel.sum() > 30:
        body = np.stack([np.cross([0, 1., 0], fwd), np.tile([0, 1., 0], (len(fwd), 1)), fwd], -1)
        for b in ('hips', 'spine', 'chest2', 'head'):
            v = vec(mean_rot(T(body[sel]) @ G[b][sel])); v[1:] = 0   # pitch only
            C[b] = rv(-np.clip(v, -.5, .5))
    os.makedirs(HERE + '/cal', exist_ok=True)
    json.dump({b: [round(float(x), 4) for x in vec(C[b])] for b in BONES}, open(f, 'w'))
    _cal[g] = C; return C


def from_pm(i):
    G, P, fps = read_bvh(pm_file(i)); st = catalog()[i]['path'].split('/')[0]; C = pm_cal(i)
    W = {b: G[b] @ C[b] for b in BONES}
    if st != 'anim':
        W['spine'] = slerp(W['hips'], W['chest2'], .4) if np.abs(G['chest2'] - G['spine']).max() < 1e-3 else W['spine']
        for s in 'LR':
            if st not in ('work', 'loong'): W['hand' + s] = W['fore' + s].copy()
            W['toe' + s] = W['foot' + s].copy()
            if np.abs(G['clav' + s] - G['chest2']).max() < 1e-3: W['clav' + s] = W['chest2'].copy()
        W = {b: smoothq(v, .7) for b, v in W.items()}
    W['chest'] = slerp(W['spine'], W['chest2'], .5); W['neck'] = slerp(W['chest2'], W['head'], .5)
    leg = np.linalg.norm(P['shinL'][0] - P['thighL'][0]) + np.linalg.norm(P['footL'][0] - P['shinL'][0])
    k = .889 / leg
    fl = np.percentile(np.minimum(P['footL'][:, 1], P['footR'][:, 1]), 5)
    fl = min(fl, .1) if fl > .15 else fl
    root = (P['hips'] - [0, fl, 0]) * k + [0, .11, 0]
    return make(W, root, fps)


# ------------------------------------------------------------------ original CMU takes, for those Project Motion lacks
CMAP = {'hips': 'Hips', 'spine': 'LowerBack', 'chest': 'Spine', 'chest2': 'Spine1', 'neck': 'Neck1', 'head': 'Head'}
for _s, _w in (('L', 'Left'), ('R', 'Right')):
    for _a, _b in zip(('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')): CMAP[_a + _s] = _w + _b


def from_cmu(i):
    f = f'{CACHE}/cmu/{i}.bvh'
    if not os.path.exists(f):
        os.makedirs(CACHE + '/cmu', exist_ok=True)
        subprocess.run(['curl', '-sfL', '--retry', '4', '-o', f + '.part', f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{int(i.split("_")[0]):03d}/{i}.bvh'], check=True); os.replace(f + '.part', f)
    G, P, fps = read_bvh(f, 30, CMAP, 1)   # the first frame is a T-pose
    C = {b: G[b][0].T.copy() for b in BONES}
    for s in 'LR':
        d = norm((P['toe' + s][0] - P['foot' + s][0]) * [1, 0, 1]); C['foot' + s] = G['foot' + s][0].T @ np.stack([np.cross([0, 1., 0], d), [0, 1., 0], d], 1)
        for kind, (u, l, e) in (('arm', ARM[s][1:]), ('leg', LEG[s][:3])):
            F = basis(cdir(s, kind), hinge(s, kind)).T
            for a, b in ((u, l), (l, e)): C[a] = basis(G[a][0].T @ (P[b][0] - P[a][0]), G[a][0].T @ hinge(s, kind)) @ F
    leg = np.linalg.norm(P['shinL'][0] - P['thighL'][0]) + np.linalg.norm(P['footL'][0] - P['shinL'][0])
    W = {b: G[b][1:] @ C[b] for b in BONES}
    W['spine'] = slerp(W['hips'], W['chest'], .5); W['neck'] = slerp(W['chest2'], W['head'], .5)
    for s in 'LR': W['hand' + s] = W['fore' + s]; W['toe' + s] = W['foot' + s]; W['clav' + s] = slerp(W['chest2'], W['clav' + s], .6)
    W = {b: smoothq(v, .8) for b, v in W.items()}
    fl = np.percentile(np.minimum(P['footL'][1:, 1], P['footR'][1:, 1]), 10)
    return make(W, ((P['thighL'][1:] + P['thighR'][1:]) / 2 - [0, fl, 0]) * (.889 / leg) + [0, .11, 0], fps)


# ------------------------------------------------------------------ loading
_src, _mem = {}, {}
def load(name):
    if name in _mem: return _mem[name]
    n, flip, span = name, name.startswith('~'), None
    if flip: n = n[1:]
    if '@' in n: n, span = n.split('@')
    if flip or span:
        c = load(n)
        if span: a, b = span.split(':'); c = c.sec(float(a or 0), float(b) if b else None)
        if flip: c = c.mirror()
    else:
        kind, i = n.split(':')
        if kind == 'gen': c = from_soma(*soma.read(f'{CACHE}/gen/out/{i}.bin'))
        elif kind == 'pm': c = from_pm(i)
        elif kind == 'cmu': c = from_cmu(i)
        elif kind == 'ff':
            if 'ff' not in _src: _src['ff'] = Freeflow()
            c, h = _src['ff'].clip(i); c.hit = h
        elif kind == 'rb':
            if 'rb' not in _src: _src['rb'] = Rocket(CACHE + '/npz')
            c = _src['rb'].clip(i); c = refit(c)
        elif kind == 'ual':
            if 'u' not in _src: _src['u'] = [Ual(f'{CACHE}/UAL{k}_Standard.glb') for k in (1, 2)]
            c = refit(next(u for u in _src['u'] if i in u.anims).clip(i))
        else: raise KeyError(name)
    _mem[name] = c; return c


def takes(pool):
    """[(score, 'gen:pool.i')] best first."""
    j = json.load(open(f'{CACHE}/gen/out/{pool}.json'))
    return sorted(((s, f'gen:{pool}.{i}') for i, s in enumerate(j['score'])), reverse=True)


# ------------------------------------------------------------------ editing
def rel(c, b, o='hips'): return c.P[b] - c.P[o]
def speed(c, b): return np.linalg.norm(np.gradient(c.P[b] - c.P['hips'], axis=0), axis=1) * c.fps
def energy(c, bones=('handL', 'handR', 'head', 'footL', 'footR')):
    return gaussian_filter1d(sum(speed(c, b) for b in bones) + np.linalg.norm(np.gradient(c.root, axis=0), axis=1) * c.fps * 2, 2)
def heading(c, b='hips'):
    d = c.W[b] @ [1., 0, 0]; return np.unwrap(np.arctan2(-d[:, 2], d[:, 0]))
def pitch(c, b='chest2'):
    u = c.W[b] @ [0, 1., 0]; return np.arctan2(u[:, 2], u[:, 1])


def face(c, f=0):
    """Turn so the body faces +Z at frame f (None: on average)."""
    h = heading(c); return c.yaw(-(h.mean() if f is None else h[f]))


def place(c, f=0, keep=1., most=None):
    """Put the hips over the origin at frame f (None: on average), scaling travel."""
    r = c.root.copy(); o = (r.mean(0) if f is None else r[f]) * [1, 0, 1]; r = (r - o) * [keep, 1, keep]
    if most: r[:, [0, 2]] = most * np.tanh(r[:, [0, 2]] / most)
    return refit(c, root=r)


def drift(c, keep=.3):
    """Remove slow wandering, keeping quick shifts."""
    r = c.root.copy(); slow = gaussian_filter1d(r, c.fps * .8, axis=0, mode='nearest')
    r[:, [0, 2]] = (r - slow)[:, [0, 2]] + (slow - slow[0])[:, [0, 2]] * keep
    return refit(c, root=r)


def ground(c):
    lo = np.minimum(c.P['footL'][:, 1], c.P['footR'][:, 1]); d = np.percentile(lo, 10) - .09 / .96
    return refit(c, root=c.root - [0, d, 0])


def window(c, th=.18, pre=.1, post=.15, least=.6):
    """Seconds spanning the active part."""
    e = energy(c); on = np.where(e > max(th * e.max(), .25))[0]
    if not len(on): return 0, c.dur
    a, b = max(0, on[0] / c.fps - pre), min(c.dur, on[-1] / c.fps + post)
    if b - a < least: b = min(c.dur, a + least); a = max(0, b - least)
    return a, b


def warp(c, keys, fps=30):
    """Retime through [(out_t, src_t), ...]."""
    o, s = np.array(keys, float).T; n = max(2, int(round(o[-1] * fps)) + 1)
    return c.at(np.interp(np.linspace(0, o[-1], n), o, s) * c.fps, (n - 1) / o[-1])


def fit(c, dur, fps=30): return warp(c, [(0, 0), (dur, c.dur)], fps)


def smooth(c, sig=1.): return refit(c, {b: smoothq(v, sig) for b, v in c.W.items()}, gaussian_filter1d(c.root, sig, axis=0, mode='nearest'))


def local(c): return {b: c.W[b] if PAR[b] is None else T(c.W[PAR[b]]) @ c.W[b] for b in BONES}
def world(L):
    W = {}
    for b in BONES: W[b] = L[b] if PAR[b] is None else W[PAR[b]] @ L[b]
    return W


def blend(a, b, w, bones=None, root=True):
    """Mix b into a in local space. w: scalar, per frame, or {bone: w}."""
    A, B = local(a), local(b); L = {}
    for k in BONES:
        x = w.get(k, 0) if isinstance(w, dict) else (w if bones is None or k in bones else 0)
        L[k] = A[k] if np.isscalar(x) and x == 0 else slerp(A[k], B[k], np.broadcast_to(x, len(a)))
    rw = (w.get('hips', 0) if isinstance(w, dict) else w) if root else 0
    rw = np.asarray(rw, float); rw = rw[:, None] if rw.ndim else rw
    return make(world(L), a.root * (1 - rw) + b.root * rw, a.fps, a.grip * (1 - rw) + b.grip * rw)


def still(c, f=0, n=None):
    n = n or len(c); return c.map(lambda v: np.repeat(v[f:f + 1] if f >= 0 else v[f:], n, 0))


def amp(c, k, bones=UPPER, ref=None, root=None):
    """Scale motion about a reference (the mean, or a frame)."""
    L = local(c)
    for b in bones:
        kk = k.get(b, 1) if isinstance(k, dict) else k
        if kk == 1: continue
        M = mean_rot(L[b]) if ref is None else L[b][ref]
        L[b] = M @ rv(vec(M.T @ L[b]) * kk)
    r = c.root
    if root is not None:
        m = r.mean(0) if ref is None else r[ref]; r = m + (r - m) * root
    return make(world(L), r, c.fps, c.grip)


def add(c, b, R):
    """Rotate a bone further in its parent's frame."""
    L = local(c); L[b] = R @ L[b]; return refit(c, world(L))


def spine(c, p=0, y=0, r=0):
    L = local(c); n = len(c); v = np.stack([np.broadcast_to(x, n) for x in (p, y, r)], 1) / 3
    R = Rot.from_euler('YXZ', v[:, [1, 0, 2]]).as_matrix()
    for b in TRUNK: L[b] = R @ L[b]
    return refit(c, world(L))


def look(c, p=0, y=0, r=0):
    L = local(c); n = len(c); v = np.stack([np.broadcast_to(x, n) for x in (p, y, r)], 1) / 2
    R = Rot.from_euler('YXZ', v[:, [1, 0, 2]]).as_matrix()
    for b in HEAD: L[b] = R @ L[b]
    return refit(c, world(L))


def ramp(c, a, b): t = np.clip((np.arange(len(c)) / c.fps - a) / max(b - a, 1e-6), 0, 1); return t * t * (3 - 2 * t)
def envl(c, i=.2, o=.25): return ramp(c, 0, i) * (1 - ramp(c, c.dur - o, c.dur))


def grip(c, L=None, R=None):
    """Finger curl per hand: a number, per-frame values, or (index, rest)."""
    g = c.grip.copy()
    for k, v in ((0, L), (2, R)):
        if v is None: continue
        i, o = v if isinstance(v, tuple) else (v, v)
        g[:, k] = i; g[:, k + 1] = o
    return Clip(c.W, c.root, c.P, c.fps, g)


def settle(c, i=.15, o=.25, to=None):
    """Ease in from and out to a pose (default: the first frame)."""
    base = still(to or c, 0, len(c)); return blend(base, c, envl(c, i, o))


def cycle(c, sec=None, fade=.5, search=True):
    """A seamless loop of about `sec` seconds, cut where the ends match best."""
    sec = min(sec or c.dur - fade, c.dur - fade); n, k = int(sec * c.fps), max(2, int(fade * c.fps))
    a = 0
    if search and len(c) > n + k + 2:
        F = np.concatenate([c.P[b] - c.P['hips'] * [1, 0, 1] for b in ('handL', 'handR', 'head', 'footL', 'footR', 'hips')], 1)
        best = 1e9
        for i in range(0, len(c) - n - k, 2):
            for m in range(int(n * .85), n + 1, 2):
                d = np.abs(F[i] - F[i + m]).sum()
                if d < best: best, a, nn = d, i, m
        n = nn
    return refit(c.cut(a, a + n + k).loop(k))


def join(a, b, fade=.2):
    k = max(1, int(fade * a.fps)); w = np.linspace(0, 1, k + 2)[1:-1]
    mid = blend(a.cut(len(a) - k), b.cut(0, k), w)
    cat = lambda *x: np.concatenate(x)
    A, B = a.cut(0, len(a) - k), b.cut(k)
    return make({q: cat(A.W[q], mid.W[q], B.W[q]) for q in BONES}, cat(A.root, mid.root, B.root), a.fps, cat(A.grip, mid.grip, B.grip))


def hold(c, sec, f=-1):
    s = still(c, f if f >= 0 else len(c) + f, int(sec * c.fps) + 1); return c.then(s)


def ik(c, limb, target, w=1., keep=True, pole=None):
    """Two-bone reach for 'armL' 'legR' ... toward (F,3) targets, preserving twist.
    With a pole direction the limb is rebuilt bending that way."""
    kind, s = limb[:3], limb[3]; u, l, e = (ARM[s][1:] if kind == 'arm' else LEG[s][:3])
    A, M, E = c.P[u], c.P[l], c.P[e]
    l1, l2 = np.linalg.norm(M - A, axis=1), np.linalg.norm(E - M, axis=1)
    tg = np.broadcast_to(target, E.shape); w = np.broadcast_to(w, (len(c),))[:, None]; tg = E + (tg - E) * w
    D = tg - A; d = np.linalg.norm(D, axis=1); D = D / np.maximum(d, 1e-6)[:, None]
    d = np.clip(d, np.abs(l1 - l2) + .05, (l1 + l2) * .999)
    N = M - A if pole is None else np.broadcast_to(np.asarray(pole, float), A.shape); N = N - D * (N * D).sum(1, keepdims=True)
    fb = c.W[u] @ (np.array([0, 0, -1.]) if kind == 'arm' else np.array([0, 0, 1.]))
    fb = fb - D * (fb * D).sum(1, keepdims=True); N = norm(N + fb * .01)
    al = (l1 ** 2 - l2 ** 2 + d ** 2) / (2 * d); up = np.sqrt(np.maximum(0, l1 ** 2 - al ** 2))
    M2 = A + D * al[:, None] + N * up[:, None]; E2 = A + D * d[:, None]
    W = dict(c.W)
    if pole is None: W[u] = swings(M - A, M2 - A) @ c.W[u]; W[l] = swings(E - M, E2 - M2) @ c.W[l]
    else:
        H = np.cross(N, D); F = basis(cdir(s, kind), hinge(s, kind)).T
        W[u] = slerp(c.W[u], basis(M2 - A, H) @ F, w[:, 0]); W[l] = slerp(c.W[l], basis(E2 - M2, H) @ F, w[:, 0])
    if not keep:
        R = W[l] @ T(c.W[l]); W[e] = R @ c.W[e]
        if kind == 'leg': W['toe' + s] = R @ c.W['toe' + s]
    return refit(c, W)


def swings(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); s = np.linalg.norm(v, axis=1); co = (a * b).sum(1)
    return rv(v / np.maximum(s, 1e-9)[:, None] * np.arctan2(s, co)[:, None])


def plant(c, th=.05, vmax=.6):
    """Pin feet while they rest on the floor."""
    for s in 'LR':
        F = c.P['foot' + s]; v = np.linalg.norm(np.gradient(F, axis=0), axis=1) * c.fps
        on = (F[:, 1] < F[:, 1].min() + th) & (gaussian_filter1d(v, 1.5) < vmax)
        tg = F.copy(); w = np.zeros(len(c)); i = 0
        while i < len(c):
            if not on[i]: i += 1; continue
            j = i
            while j < len(c) and on[j]: j += 1
            if j - i > 3: tg[i:j] = np.median(F[i:j], 0); w[i:j] = 1
            i = j
        off = gaussian_filter1d((tg - F) * w[:, None], 2, axis=0)
        c = ik(c, 'leg' + s, F + off)
    return c


def lead(c):
    """The busier hand."""
    return 'R' if speed(c, 'handR').sum() + (c.P['handR'][:, 1] - c.root[:, 1]).clip(0).sum() / c.fps >= speed(c, 'handL').sum() + (c.P['handL'][:, 1] - c.root[:, 1]).clip(0).sum() / c.fps else 'L'


def right(c): return c.mirror() if lead(c) == 'L' else c


def peak(c, f): return int(np.argmax(f)) / c.fps


# ------------------------------------------------------------------ review
def sheet(path, items, n=8, S=120, cols=2, yaw=-35):
    """Stick-figure strips. items: [(label, clip[, mark_seconds])]."""
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (cols * n * S, -(-len(items) // cols) * S), 'white'); d = ImageDraw.Draw(im)
    V = Rot.from_euler('yx', [yaw, 10], degrees=True).as_matrix(); k = S * .36
    for q, it in enumerate(items):
        lab, c = it[0], it[1]; ox, oy = (q % cols) * n * S, (q // cols) * S
        o = c.root[0] * [1, 0, 1]
        for i in range(n):
            f = int(round(i * (len(c) - 1) / (n - 1)))
            pr = lambda p: (lambda v: (ox + i * S + S / 2 + v[0] * k, oy + S - 12 - v[1] * k))(V @ (p - o))
            d.line([pr(o + [0, 0, -.3]), pr(o + [0, 0, .5])], fill='green', width=2)
            for b in BONES[1:]:
                a = 'neck' if b.startswith('clav') else PAR[b]
                d.line([pr(c.P[a][f]), pr(c.P[b][f])], fill=(40, 90, 230) if b.endswith('L') else (220, 40, 40) if b.endswith('R') else 'black', width=3)
            for s, col in (('L', (40, 90, 230)), ('R', (220, 40, 40))):
                h = c.P['hand' + s][f]; d.line([pr(h), pr(h + c.W['hand' + s][f] @ [.14 if s == 'L' else -.14, 0, 0])], fill=col, width=5)
            h = c.P['head'][f] + c.W['head'][f] @ [0, .1, 0]; x, y = pr(h); r = S / 16
            d.ellipse([x - r, y - r, x + r, y + r], outline='black', width=2); d.line([(x, y), pr(h + c.W['head'][f] @ [0, 0, .28])], fill='orange', width=3)
            d.text((ox + i * S + 2, oy + S - 11), f'{f / c.fps:.1f}', fill='gray')
        d.rectangle([ox, oy, ox + n * S - 1, oy + S - 1], outline=(200, 200, 200)); d.text((ox + 3, oy + 2), lab, fill='black')
    im.save(path)


# ------------------------------------------------------------------ packs
def pack(path, out, prec=4096):
    """Write {name: (clip, meta)} in the format of clips.bin."""
    import struct
    qs, hs, gs, meta, off = [], [], [], {}, 0
    for n, (c, m) in out.items():
        q = c.local()
        for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
        assert np.isfinite(q).all() and np.isfinite(c.root).all(), n
        meta[n] = {'o': off, 'n': len(q), 'd': round(float(c.dur), 4), 'l': 0, **m}; off += len(q)
        qs.append(q); hs.append(c.root); gs.append(c.grip)
    delta = lambda a: np.diff(a.astype(np.int32), axis=0, prepend=0).astype('<i2').T.tobytes()
    q = np.round(np.concatenate(qs).reshape(off, -1) * prec); h = np.round(np.concatenate(hs) * 4096)
    g = np.round(np.clip(np.concatenate(gs), 0, 1) * 255).astype('u1')
    j = json.dumps({'bones': BONES, 'frames': off, 'k': prec, 'clips': meta}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(zlib.compress(b'SHA1' + struct.pack('<I', len(j)) + j + delta(q) + delta(h) + g.tobytes(), 9))
    print(os.path.basename(path), len(meta), 'clips', off, 'frames', os.path.getsize(path) // 1024, 'K')
