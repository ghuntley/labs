"""The bodies of the earlier cast, which the new heads are joined to."""
import os, io, subprocess, glob
import numpy as np
from geo import *
import pack as _pack
from rig import BONES, BI, PARENT

OLD = os.environ.get('LOOK_OLD', WORK + '/before')
BEFORE = 'f7932860'  # the cast as it stood before this pass
def source():
    if not os.path.isdir(OLD):
        os.makedirs(OLD)
        root = os.path.abspath(os.path.join(HERE, '../../../..'))
        tar = subprocess.run(['git', '-C', root, 'archive', BEFORE, 'games/trainspotting/assets/cast'], check=True, capture_output=True).stdout
        subprocess.run(['tar', '-x', '-C', OLD, '--strip-components=4'], input=tar, check=True)
    return OLD


def raw(cid): return _pack.load(f'{source()}/{cid}.bin')


def everyone(): return sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{source()}/*.bin'))


def read(cid):
    """An earlier model: meta and its parts as arrays."""
    from PIL import Image
    meta, v = raw(cid); parts = []
    for p in meta['parts']:
        k = p['k']; q = dict(p)
        q['V'] = v[k + '.p'].reshape(-1, 3) / 8000.; q['N'] = v[k + '.n'].reshape(-1, 3) / 127.
        q['uv'] = v[k + '.uv'].reshape(-1, 2) / (1000. if p['kind'] == 'cloth' else 32000.)
        q['T'] = v[k + '.i'].reshape(-1, 3).astype(int); q['j'] = v[k + '.j'].reshape(-1, 4); q['w'] = v[k + '.w'].reshape(-1, 4) / 255.
        W = np.zeros((len(q['V']), len(BONES))); np.add.at(W, (np.repeat(np.arange(len(W)), 4), q['j'].ravel()), q['w'].ravel()); q['W'] = W
        for a, b in (('c', 'col'), ('m', 'nor')):
            if k + '.' + a in v: q[b] = np.asarray(Image.open(io.BytesIO(v[k + '.' + a].tobytes())).convert('RGBA' if p['kind'] == 'hair' else 'RGB'), float) / 255
        if k + '.s' in v: q['skin'] = v[k + '.s'] / 255.
        if k + '.o' in v: q['hollow'] = v[k + '.o'] / 255.
        if k + '.col' in v: q['vc'] = v[k + '.col'].reshape(-1, 3) / 255.
        parts.append(q)
    meta['J'] = {b: np.array(j) for b, j in zip(BONES, meta['joints'])}
    return meta, parts


def rewrite(cid, meta, v):
    """A Pack holding an earlier model again, to be added to."""
    pk = _pack.Pack(**{k: x for k, x in meta.items() if k != 'views'})
    for k, a in v.items(): pk.add(k, a)
    return pk
