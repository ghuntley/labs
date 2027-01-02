"""Development bodies from MakeHuman (CC0), fitted to the canonical rig.
They stand in for cast bodies while those are unavailable and serve as reference forms."""
import glob, os, functools
import numpy as np
from .geo import *
from .rig import *
from . import mh
import kitpack

MAP = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'chest2': 'spine_03', 'neck': 'neck_01', 'head': 'head'}
JNT = {'hips': 'pelvis', 'spine': 'spine-4', 'chest': 'spine-3', 'chest2': 'spine-2', 'neck': 'neck', 'head': 'head', 'jaw': 'jaw'}
for s in 'LR':
    m = s.lower()
    for c, w, j in [('clav', 'clavicle', 'clavicle'), ('ua', 'upperarm', 'shoulder'), ('fa', 'lowerarm', 'elbow'), ('hand', 'hand', 'hand'),
                    ('th', 'thigh', 'upper-leg'), ('sh', 'calf', 'knee'), ('ft', 'foot', 'ankle'), ('toe', 'ball', 'foot-1'), ('eye', None, 'eye')]:
        JNT[c + s] = f'{m}-{j}'
        if w: MAP[c + s] = f'{w}_{m}'
    for i, (f, w) in enumerate(zip(FINGERS, ['thumb', 'index', 'middle', 'ring', 'pinky'])):
        for k, n in enumerate(('', '2', '3')):
            MAP[f + n + s] = f'{w}_0{k+1}_{m}'; JNT[f + n + s] = f'{m}-finger-{i+1}-{k+1}'

BODIES = {
    'm': dict(sex=1, age=32, height=1.80, skin='young_caucasian_male', brow='eyebrow001', eye='brownlight',
              shape=mh.macro(1, muscle=0.45, weight=0.05, ideal=0.6), extra={'chin/chin-width-incr': 0.3, 'chin/chin-prominent-incr': 0.3, 'head/head-square': 0.3}),
    'f': dict(sex=0, age=28, height=1.68, skin='young_caucasian_female', brow='eyebrow010', eye='green',
              shape=mh.macro(0, muscle=0.15, weight=-0.1, ideal=0.8, cup=0.0), extra={'head/head-oval': 0.4, 'cheek/*-cheek-bones-incr': 0.3}),
    'm2': dict(sex=1, age=40, height=1.83, skin='young_african_male', brow='eyebrow002', eye='brown',
               shape=mh.macro(1, muscle=0.6, weight=0.2, age=0.2, race=(0, 0, 1), ideal=0.5), extra={}),
    'f2': dict(sex=0, age=30, height=1.64, skin='young_asian_female', brow='eyebrow010', eye='brown',
               shape=mh.macro(0, muscle=0.1, weight=-0.05, race=(0.2, 0.8, 0), ideal=0.7), extra={}),
    'old': dict(sex=1, age=65, height=1.74, skin='old_caucasian_male', brow='eyebrow001', eye='grey',
                shape=mh.macro(1, muscle=0.1, weight=0.25, age=0.7), extra={}),
}


@functools.lru_cache(None)
def base():
    M = mh.base(); W = np.zeros((len(M.v), NB))
    for c, g in MAP.items():
        a = np.array(M.weights[g]); W[a[:, 0].astype(int), B[c]] += a[:, 1]
    a = np.array(M.weights.get('Root', [])).reshape(-1, 2)
    if len(a): W[a[:, 0].astype(int), 0] += a[:, 1]
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    vuv = np.zeros((len(M.v), 2)); vuv[M.Q.ravel()] = M.vt[M.QU.ravel()]
    masks = {}
    for k, f in (('ears', 'ears'), ('lips', 'lips'), ('face', 'face'), ('mouthin', 'inside-mouth')):
        img = load_img(f'{mh.DATA}/textures/mpfb_{f}.jpg', 'L', 1024)
        masks[k] = sample(img, vuv)
    return M, W, masks


def to_t(M, v):
    J = {c: M.joint(v, j) for c, j in JNT.items()}
    R = {b: np.eye(3) for b in BONES}
    for s, g in (('L', 1), ('R', -1)):
        out, fwd, up = np.array([g, 0, 0.]), np.array([0, 0, 1.]), np.array([0, 1, 0.])
        tip = lambda i: M.joint(v, f'{s.lower()}-finger-{i+1}-4')
        ua, fa, ha = J['ua' + s], J['fa' + s], J['hand' + s]
        across = norm(J['idx' + s] - J['pinky' + s])
        R['hand' + s] = align(J['fing' + s] - ha, across, out, fwd)
        hinge = norm(np.cross(fa - ua, ha - fa))
        R['ua' + s] = align(fa - ua, hinge, out, -up * g)
        R['fa' + s] = align(ha - fa, across, out, fwd)
        for i, f in enumerate(FINGERS):
            ch = [J[f + s], J[f + '2' + s], J[f + '3' + s], tip(i)]
            for k, n in enumerate(('', '2', '3')):
                d = ch[k + 1] - ch[k]
                if f == 'thumb': R[f + n + s] = R['hand' + s]
                else:
                    spread = (R['hand' + s] @ (ch[3] - ch[0])); spread = norm([spread[0], 0, spread[2] * 0.6])
                    R[f + n + s] = align(d, across, spread, fwd)
        R['th' + s] = swing(J['sh' + s] - J['th' + s], -up)
        R['sh' + s] = swing(J['ft' + s] - J['sh' + s], np.array([0, -1, -0.06]))
        d0 = J['toe' + s] - J['ft' + s]; R['ft' + s] = rot([0, 1, 0], -np.arctan2(d0[0], d0[2]) * 0.7)
    D = {}
    for i, b in enumerate(BONES):
        if b not in J: continue
        p = PARENTS[i]
        while p >= 0 and BONES[p] not in J: p = PARENTS[p]
        D[b] = J[b].copy() if p < 0 else D[BONES[p]] + R[BONES[p]] @ (J[b] - J[BONES[p]])
        if b.startswith(('eye', 'jaw', 'toe')): R[b] = R[BONES[p]]
    return R, J, D


def apply(v, xf, W):
    R, S, D = xf; out = np.zeros_like(v)
    for b in S:
        w = W[:, B[b]]; m = w > 0
        if m.any(): out[m] += ((v[m] - S[b]) @ R[b].T + D[b]) * w[m, None]
    return out


def make(name):
    spec = BODIES[name]; M, W, masks = base()
    raw = M.shape({**spec['shape'], **spec['extra']})
    xf = to_t(M, raw)
    P = apply(raw[:mh.NB], xf, W[:mh.NB])
    lo, hi = P[:, 1].min(), P[:, 1].max(); k = spec['height'] / (hi - lo)
    off = np.array([0, lo, xf[2]['hips'][2]]); f = lambda q: (q - off) * k
    V = f(P); D = {b: f(q) for b, q in xf[2].items()}
    for s in 'LR':
        D['uatwist' + s] = (D['ua' + s] + D['fa' + s]) / 2; D['twist' + s] = (D['fa' + s] + D['hand' + s]) / 2; D['thtwist' + s] = (D['th' + s] + D['sh' + s]) / 2
    e = (D['eyeL'] + D['eyeR']) / 2; hs = spec['height'] / 1.8
    D['jaw'] = e + np.array([0, -0.035, -0.085]) * hs
    joints = np.array([D[b] for b in BONES])
    Wb = W[:mh.NB].copy()
    # jaw weight from the mouth-open target
    race = 'caucasian'
    i, d = mh.target(f'expression/units/{race}/mouth-open'); op = np.zeros_like(raw); op[i] = d; op = op[:mh.NB] * k
    mag = np.linalg.norm(op, axis=1); jw = np.clip(mag / (mag.max() * 0.6), 0, 1)
    Wb[:, B['jaw']] = Wb[:, B['head']] * jw; Wb[:, B['head']] *= 1 - jw
    i, d = mh.target(f'expression/units/{race}/mouth-corner-puller'); sm = np.zeros_like(raw); sm[i] = d; sm = sm[:mh.NB] * k
    extras = {}
    for key, src in (('eyes', 'high-poly'), ('brows', spec['brow']), ('lashes', 'eyelashes01')):
        p = mh.proxy(src); extras[key] = dict(V=f(mh.fit(p, raw)), T=p['T'], UV=p['TUV'], tex=p['tex'].get('diffuse'))
    extras['eyes']['tex'] = f"{mh.SYS}/eyes/materials/{spec['eye']}_eye.png"
    skin = glob.glob(f"{mh.SYS}/skins/{spec['skin']}/*.png")[0]
    return dict(id='dev_' + name, V=V, T=M.T.copy(), UV=M.TUV.copy(), W=Wb, joints=joints, sex=spec['sex'], age=spec['age'], height=spec['height'],
                masks={k2: v[:mh.NB] for k2, v in masks.items()}, shapes={'jawOpen': op, 'aa': op * 0.8, 'mouthSmileL': sm * (V[:, :1] > 0), 'mouthSmileR': sm * (V[:, :1] < 0)},
                extras=extras, skin=skin)


def get(name='m'):
    return cached(f'dev_{name}_{digest(BODIES[name], 3)}', lambda: make(name))


def export(name, out=None):
    """Writes a stand-in figure for harness/attire*.js."""
    out = out or f'{HOME}/lib/attire-dev'
    b = get(name); pk = kitpack.Pack(kind='devbody', id=b['id'], height=b['height'], sex=b['sex'], age=b['age'])
    pk.add('rig', b['joints'], 'f4')
    src, uv, T = split_uv(b['T'], b['UV'])
    pk.add('pos', b['V'][src], 'f4'); pk.add('nrm', vnormals(b['V'], b['T'])[src], 'f4')
    pk.add('uv', np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'f4'); pk.add('idx', T.ravel(), 'u4'); pk.add('src', src, 'u4')
    j, w = top4(b['W'][src]); pk.add('joints', j); pk.add('weights', w)
    pk.add('bpos', b['V'], 'f4'); pk.add('bidx', b['T'].ravel(), 'u4')
    j, w = top4(b['W']); pk.add('bj', j); pk.add('bw', w)
    pk.add('open', b['shapes']['jawOpen'][src], 'f4')
    tex = f"skin_{os.path.basename(b['skin'])[:-4]}.webp"
    if not os.path.exists(f'{out}/{tex}'): save_img(load_img(b['skin'], 'RGB', 2048), f'{out}/{tex}', 88)
    pk.meta['map'] = tex; pk.meta['extras'] = []
    for key, e in b['extras'].items():
        s2, uv2, T2 = split_uv(e['T'], e['UV'])
        pk.add(key + '_pos', e['V'][s2], 'f4'); pk.add(key + '_nrm', vnormals(e['V'], e['T'])[s2], 'f4')
        pk.add(key + '_uv', np.stack([uv2[:, 0], 1 - uv2[:, 1]], 1), 'f4'); pk.add(key + '_idx', T2.ravel(), 'u4')
        t = f"{key}_{os.path.basename(e['tex'])[:-4]}.webp"
        if not os.path.exists(f'{out}/{t}'):
            im = load_img(e['tex'], 'RGBA', 512)
            if key != 'eyes': im[..., :3] = np.array([0.16, 0.11, 0.08]) * (0.6 + 0.8 * im[..., :1])
            save_img(im, f'{out}/{t}', 90)
        pk.meta['extras'].append(dict(name=key, map=t))
    pk.save(f'{out}/{name}.bin')
    return b




def export_env(name, out=None):
    """Equirect HDR lighting for the harness, as half floats."""
    import cv2
    from . import sources
    out = out or f'{HOME}/lib/attire-dev'
    im = cv2.imread(sources.hdri(name), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    im = cv2.resize(im, (1024, 512), interpolation=cv2.INTER_AREA)
    pk = kitpack.Pack(kind='env', w=1024, h=512); pk.add('rgb', im.astype(np.float16).view(np.uint16).reshape(512, -1)); pk.save(f'{out}/{name}.bin')


if __name__ == '__main__':
    import sys
    from .sources import HDRI
    for n in sys.argv[1:] or ['m', 'f']: export(n); print(n)
    for n in HDRI: export_env(n)
