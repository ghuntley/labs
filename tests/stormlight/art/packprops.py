"""Packs the Blender-built props and creatures into props.slk.

  python packprops.py [OUT_DIR]                     adds or replaces the models built in $SL_PROPS
  python packprops.py --merge BASE OURS THEIRS OUT  three-way merge of two packs, model by model

Models that were not rebuilt are kept from the pack already in OUT_DIR.
"""
import sys, os, json, glob
import numpy as np
from pack import Pack, read

COLS = (('pos', 'u2', 3), ('nrm', 'i1', 3), ('col', 'u1', 4), ('mat', 'u1', 1), ('part', 'u1', 1))


def load(path):
    """-> (mats, {name: model}) with each model holding its own arrays."""
    if not os.path.exists(path): return [], {}
    meta, V = read(path); out = {}
    for n, (v0, nv, i0, ni, *box) in meta['models'].items():
        m = {k: V[k].reshape(-1, w)[v0:v0 + nv] for k, _, w in COLS}
        m.update(idx=V['idx'][i0:i0 + ni], box=box, rig=meta['rigs'].get(n)); out[n] = m
    return meta['mats'], out


def save(path, mats, models):
    pk = Pack(kind='props', mats=mats, rigs={n: m['rig'] for n, m in models.items() if m['rig']}, models={}); vo = io = 0
    for n, m in models.items():
        nv, ni = len(m['pos']), len(m['idx']); pk.meta['models'][n] = [vo, nv, io, ni] + m['box']; vo += nv; io += ni
    for k, dt, _ in COLS: pk.add(k, np.concatenate([m[k] for m in models.values()]), dt)
    pk.add('idx', np.concatenate([m['idx'] for m in models.values()]), 'u2')
    pk.save(path)


def built(f, rig):
    z = np.load(f); v, t = z['v'], z['t']
    lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-4)
    t = t[np.lexsort((z['mat'][t[:, 0]], z['part'][t[:, 0]]))]
    assert len(v) < 65536, f
    return dict(pos=np.round((v - lo) / ext * 65535).astype('u2'), nrm=np.round(z['n'] * 127).astype('i1'), col=np.round(np.clip(z['col'], 0, 1) * 255).astype('u1'),
                mat=z['mat'].astype('u1').reshape(-1, 1), part=z['part'].astype('u1').reshape(-1, 1), idx=t.reshape(-1).astype('u2'), box=[round(float(x), 4) for x in (*lo, *ext)], rig=rig)


def same(a, b):
    if a is None or b is None: return a is b
    return a['box'] == b['box'] and a['rig'] == b['rig'] and all(np.array_equal(a[k], b[k]) for k in ('pos', 'nrm', 'col', 'mat', 'part', 'idx'))


if __name__ == '__main__':
    if sys.argv[1:2] == ['--merge']:
        (_, base), (mats, ours), (tm, theirs) = (load(p) for p in sys.argv[2:5])
        assert mats[:len(tm)] == tm[:len(mats)]
        took = []
        for n, m in theirs.items():
            if same(m, base.get(n)) or same(m, ours.get(n)): continue
            if not same(ours.get(n), base.get(n)): print('both changed', n, '- taking theirs')
            ours[n] = m; took.append(n)
        save(sys.argv[5], mats if len(mats) >= len(tm) else tm, ours); print('merged', ' '.join(took))
    else:
        OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
        SRC = os.environ.get('SL_PROPS', '/tmp/props')
        mats, models = load(f'{OUT}/props.slk'); rigs = {}; names = []
        for f in sorted(glob.glob(f'{SRC}/index_*.json'), key=os.path.getmtime):
            j = json.load(open(f)); mats = j['mats']; names = j['names']; rigs.update(j['rigs'])
        for n in names:
            if os.path.exists(f'{SRC}/{n}.npz'): models[n] = built(f'{SRC}/{n}.npz', rigs.get(n))
        save(f'{OUT}/props.slk', mats, models)
