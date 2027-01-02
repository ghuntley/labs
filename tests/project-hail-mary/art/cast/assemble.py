# Writes the runtime cast files, moving heads onto other bodies where roster.py asks.  python3 assemble.py <work> <out> [ids]
import sys, os, json, pickle, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack
from roster import CAST

def part(r, k):
    for n, s, c in r['meta']['parts']:
        if n == k: return r['idx'][s:s + c]
    return np.zeros(0, int)

def graft(H, D):
    """Head, hair and face shapes of H on the body and skeleton of D."""
    hm, dm = H['meta'], D['meta']
    hr, dr = np.array(hm['rest']), np.array(dm['rest'])
    off = dr[5, :3] - hr[5, :3]
    out = {k: [] for k in ('X', 'N', 'uv', 'bi', 'bw', 'mask')}; idx = []; parts = []; n = 0; remap = {}
    for src, k in ((D, 'body'), (H, 'head'), (H, 'hair')):
        t = part(src, k)
        if not len(t): continue
        u, inv = np.unique(t, return_inverse=True)
        for a in out:
            v = src[a][u].copy()
            if a == 'X' and src is H: v = v + off
            if a == 'bi' and src is H: v = np.where(v > 5, 3, v)  # stray clavicle weights go to the chest
            out[a].append(v)
        if src is H: remap.update({int(o): n + i for i, o in enumerate(u)})
        parts.append([k, sum(len(i) for i in idx), len(t)]); idx.append(inv + n); n += len(u)
    r = {a: np.concatenate(v) for a, v in out.items()}; r['idx'] = np.concatenate(idx)
    mi, md, mn, shapes = [], [], [], []
    for name, s, c in hm['shapes']:
        keep = [j for j in range(s, s + c) if int(H['mi'][j]) in remap]
        shapes.append([name, len(mi), len(keep)])
        mi += [remap[int(H['mi'][j])] for j in keep]; md += list(H['md'][keep]); mn += list(H['mn'][keep])
    r.update(mi=np.array(mi), md=np.array(md), mn=np.array(mn))
    r['meta'] = dict(dm, parts=parts, shapes=shapes, eyes=[[*(np.array(e[:3]) + off).round(5).tolist(), e[3]] for e in hm['eyes']],
                     lm={k: (np.array(v) + off).round(4).tolist() for k, v in hm['lm'].items()})
    return r

def save(r, path, **extra):
    X = r['X']; lo, hi = X.min(0), X.max(0)
    pk = Pack(**{**r['meta'], 'lo': lo.tolist(), 'hi': hi.tolist(), **extra})
    pk.add('idx', r['idx'], '<u2'); pk.add('pos', np.round((X - lo) / (hi - lo) * 65535), '<u2')
    pk.add('nrm', np.round(r['N'] * 127), 'i1'); pk.add('uv', np.round(np.clip(r['uv'], 0, 1) * 65535), '<u2')
    pk.add('bi', r['bi'], 'u1'); pk.add('bw', np.round(r['bw'] * 255), 'u1'); pk.add('mask', np.round(r['mask'] * 255), 'u1')
    pk.add('mi', r['mi'], '<u2'); pk.add('md', np.round(r['md'] * 400000), '<i2'); pk.add('mn', np.round(np.clip(r['mn'], -1, 1) * 127), 'i1')
    pk.save(path)

if __name__ == '__main__':
    work, out = sys.argv[1:3]
    ld = lambda c: pickle.load(open(f'{work}/{c}.pkl', 'rb'))
    for cid in sys.argv[3:] or CAST:
        spec = CAST[cid]; extra = {}
        if 'share' in spec: extra['head'] = spec['share']
        if 'body' in spec:
            r = graft(ld(spec['src']), ld(spec['body']))
            if spec.get('suit'): extra['body'] = 'suit_' + r['meta']['sex']; extra['suit'] = 1
            # texture inputs: head data from one, body data from the other
            h, d = dict(np.load(f"{work}/{spec['src']}.npz")), dict(np.load(f"{work}/{spec['body']}.npz"))
            np.savez(f'{work}/{cid}.npz', **h, bP=d['P'], bT=d['body'], bUV=d['bodyuv'], bW=d['W'])
            hi, di = json.load(open(f"{work}/{spec['src']}.json")), json.load(open(f"{work}/{spec['body']}.json"))
            json.dump({**hi, 'bdir': di['dir'], 'bprefix': di['prefix'], 'parts': [p[0] for p in r['meta']['parts']]}, open(f'{work}/{cid}.json', 'w'))
        else: r = ld(cid)
        save(r, f'{out}/{cid}.bin', **extra)
