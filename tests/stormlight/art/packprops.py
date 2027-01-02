"""Packs the Blender-built props and creatures into props.slk."""
import sys, os, json, glob
import numpy as np
from pack import Pack
OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
SRC = os.environ.get('SL_PROPS', '/tmp/props')
idx = {'rigs': {}}
for f in sorted(glob.glob(f'{SRC}/index_*.json'), key=os.path.getmtime):
    j = json.load(open(f)); idx.update(mats=j['mats'], names=j['names']); idx['rigs'].update(j['rigs'])
pk = Pack(kind='props', mats=idx['mats'], rigs=idx['rigs'], models={})
cols = {k: [] for k in 'pncmti'}; vo = io = 0
for n in idx['names']:
    z = np.load(f'{SRC}/{n}.npz'); v, t = z['v'], z['t']
    lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-4)
    order = np.lexsort((z['mat'][t[:, 0]], z['part'][t[:, 0]])); t = t[order]
    pk.meta['models'][n] = [vo, len(v), io, t.size] + [round(float(x), 4) for x in (*lo, *ext)]
    cols['p'].append(np.round((v - lo) / ext * 65535)); cols['n'].append(np.round(z['n'] * 127))
    cols['c'].append(np.round(np.clip(z['col'], 0, 1) * 255)); cols['m'].append(z['mat']); cols['t'].append(z['part']); cols['i'].append(t)
    assert len(v) < 65536, n
    vo += len(v); io += t.size
for k, name, dt in (('p', 'pos', 'u2'), ('n', 'nrm', 'i1'), ('c', 'col', 'u1'), ('m', 'mat', 'u1'), ('t', 'part', 'u1'), ('i', 'idx', 'u2')):
    pk.add(name, np.concatenate(cols[k]), dt)
pk.save(f'{OUT}/props.slk')
