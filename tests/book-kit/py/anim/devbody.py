"""Development bodies: Rocketbox avatars fitted to the canonical rig, for reviewing animation
before (or without) cast bodies. Output goes to /tmp/kit/lib/anim/dev and is not committed.

  python devbody.py [name=Avatar ...]
"""
import os, sys, re, json, glob, subprocess
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import kitrig, kitpack, sources, retarget as rt

OUT = os.environ.get('ANIM_DEV', '/tmp/kit/lib/anim/dev')
C3 = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
KB = kitrig.B
FN = ['thumb', 'idx', 'fing', 'ring', 'pinky']


def owner(n):
    n = re.sub(r'^Bip0\d ?', '', n)
    core = {'Pelvis': 'hips', 'Spine': 'spine', 'Spine1': 'chest', 'Spine2': 'chest2', 'Neck': 'neck', 'Head': 'head', '': 'hips', 'Bip01': 'hips'}
    if n in core: return core[n]
    m = re.match(r'([LR]) (.*)', n)
    if m:
        s, k = m.groups()
        limb = {'Clavicle': 'clav', 'UpperArm': 'ua', 'Forearm': 'fa', 'Hand': 'hand', 'Thigh': 'th', 'Calf': 'sh', 'Foot': 'ft', 'Toe0': 'toe'}
        if k in limb: return limb[k] + s
        f = re.match(r'Finger(\d)(\d?)', k)
        if f: return FN[int(f[1])] + (str(int(f[2]) + 1) if f[2] else '') + s
        return 'head'
    return 'head'


def build(name, avatar, sex, age=30, size=1024):
    src = f'{sources.SRC}/av/{avatar}'
    raw = f'{sources.WORK}/dev/{avatar}.npz'; os.makedirs(os.path.dirname(raw), exist_ok=True); os.makedirs(OUT, exist_ok=True)
    if not os.path.exists(raw):
        subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'devbody_dump.py'), '--', raw, f'{src}/{avatar}.fbx'], check=True, capture_output=True)
    d = np.load(raw); meta = json.loads(str(d['meta']))
    M = d['M']; R = C3 @ (M[:, :3, :3] / np.linalg.norm(M[:, :3, :3], axis=1, keepdims=True)); S = M[:, :3, 3] @ C3.T
    V = d['P'] @ C3.T; N = d['N'] @ C3.T
    take = sources.Take(meta['bones'], meta['par'], R[None], S[None], 30, R, S)
    mp, fg = rt.PRESETS['biped']
    smp = [sources.read_npz(f'{sources.SRC}/rbd/{sex}_{x}.npz') for x in ('run_neutral', 'walk_neutral', 'gestic_talk_neutral_01', 'sit_chair_idle_neutral_01')]
    cal = rt.calibrate(take, smp, rt.PRESETS['biped'])
    nb = len(kitrig.BONES)
    srcJ = np.zeros((nb, 3)); G = np.tile(np.eye(3), (nb, 1, 1))   # G: rotation from source bind to T-pose
    for k, v in mp.items():
        i = take.idx[v]; srcJ[KB[k]] = S[i]; G[KB[k]] = (R[i] @ cal.C[k]).T
    for s, g in (('L', 1), ('R', -1)):
        for fi, ch in enumerate(fg[s]):
            for j, v in enumerate(ch):
                b = KB[FN[fi] + (str(j + 1) if j else '') + s]; srcJ[b] = S[take.idx[v]]; G[b] = G[KB['hand' + s]]
        for fi in range(1, 5):   # straighten fingers along x
            bs = [KB[FN[fi] + (str(j + 1) if j else '') + s] for j in range(3)]
            for j in range(2):
                G[bs[j]] = swing(G[KB['hand' + s]] @ (srcJ[bs[j + 1]] - srcJ[bs[j]]), [g, 0, 0.]) @ G[KB['hand' + s]]
            G[bs[2]] = G[bs[1]]
        srcJ[KB['eye' + s]] = S[take.idx[f'Bip01 {s}Eye']]
    srcJ[KB['jaw']] = S[take.idx['Bip01 MJaw']]
    # T-pose joints
    TJ = np.zeros((nb, 3))
    tw = {'twist': ('fa', 'hand', 0.6), 'uatwist': ('ua', 'fa', 0.3), 'thtwist': ('th', 'sh', 0.3)}
    for i, n in enumerate(kitrig.BONES):
        p = kitrig.PARENTS[i]
        if n[:-1] in tw:
            a, b, t = tw[n[:-1]]; a, b = KB[a + n[-1]], KB[b + n[-1]]
            srcJ[i] = srcJ[a] + (srcJ[b] - srcJ[a]) * t; G[i] = G[a]
        TJ[i] = srcJ[i] if p < 0 else TJ[p] + G[p] @ (srcJ[i] - srcJ[p])
    W = np.zeros((len(V), nb))
    for i, n in enumerate(meta['bones']): W[:, KB[owner(n)]] += d['W'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    V2 = np.zeros_like(V); N2 = np.zeros_like(V)
    for i in range(nb):
        w = W[:, i]; sel = w > 0
        if not sel.any(): continue
        V2[sel] += w[sel, None] * ((V[sel] - srcJ[i]) @ G[i].T + TJ[i]); N2[sel] += w[sel, None] * (N[sel] @ G[i].T)
    N2 = norm(N2)
    lift = -V2[:, 1].min(); V2[:, 1] += lift; TJ[:, 1] += lift
    for s in 'LR':   # share forearm roll with the twist bone
        a, b, t = KB['fa' + s], KB['hand' + s], KB['twist' + s]
        ax = TJ[b] - TJ[a]; u = np.clip(((V2 - TJ[a]) @ ax) / (ax @ ax), 0, 1)
        k = sstep(0.1, 0.9, u) * W[:, a]; W[:, t] += k; W[:, a] -= k
    # split vertices on uv seams
    I, UV, TM = d['I'], d['UV'], d['TM']
    key = np.concatenate([I.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 8192)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    vi = I.reshape(-1)[first]; uv = UV.reshape(-1, 2)[first].copy(); uv[:, 1] = 1 - uv[:, 1]
    idx = inv.reshape(-1, 3)
    order = np.argsort(TM, kind='stable'); idx = idx[order]; TM = TM[order]
    top = np.argsort(-W[vi], 1)[:, :4]; wt = np.take_along_axis(W[vi], top, 1); wt /= wt.sum(1, keepdims=True)
    q = np.round(wt * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    groups = []
    for mi, mn in enumerate(meta['mats']):
        sel = np.where(TM == mi)[0]
        if not len(sel): continue
        kind = 'opacity' if 'opacity' in mn else 'head' if 'head' in mn else 'body'
        g = {'start': int(sel[0] * 3), 'count': int(len(sel) * 3), 'kind': kind}
        for ch in ('color', 'normal'):
            f = glob.glob(f'{src}/*_{kind}_{ch}*.tga')
            if not f: continue
            im = Image.open(f[0]); im = im.convert('RGBA' if kind == 'opacity' else 'RGB')
            im.thumbnail((size, size), Image.LANCZOS)
            fn = f'{name}_{kind}_{ch[0]}.webp'; im.save(f'{OUT}/{fn}', quality=85); g[ch] = fn
        groups.append(g)
    pk = kitpack.Pack(kind='devbody', id=name, sex=sex, age=age, height=float(V2[:, 1].max()), groups=groups)
    pk.add('joints', TJ, 'float32'); pk.add('pos', V2[vi], 'float32'); pk.add('nrm', N2[vi], 'float32'); pk.add('uv', uv, 'float32')
    pk.add('joints4', top, 'uint8'); pk.add('weights', q, 'uint8'); pk.add('idx', idx.reshape(-1), 'uint16')
    print(name, pk.save(f'{OUT}/{name}.bin') // 1024, 'K', 'height', round(V2[:, 1].max(), 2), 'tris', len(idx))
    return TJ


if __name__ == '__main__':
    for n, a, s, age in [x for x in (('m1', 'Male_Adult_12', 'm', 30), ('m2', 'Male_Adult_20', 'm', 40), ('f1', 'Female_Adult_07', 'f', 30), ('c1', 'Male_Child_01', 'm', 9)) if len(sys.argv) < 2 or x[0] in sys.argv[1:]]:
        build(n, a, s, age)
