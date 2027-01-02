"""Quick studio previews of heads while sculpting.
  python3 tests/shrek-2/cast/headshot.py out.jpg "face:0,face:35,face:90" fiona:preview shrek:face [--size 400 --cols 3 ...]
Each module:function builds a FaceParts(sk, origin, scale)."""
import sys, os, json, importlib, subprocess, glob, multiprocessing as mp
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, 'chars'), HERE]
from char import *


def one(arg):
    i, spec, size = arg; mod, fn = spec.split(':'); m = importlib.import_module(mod)
    sk = Skel(); fp = getattr(m, fn)(sk, (0, 1.6, 0), 1.0)
    sk.set('head', (0, 1.5, 0)); fp.place(); sk.sock('mouth', 'head', fp.W(fp.h.mouth_c))
    for x, _, _ in fp.parts[1:]:
        if 'uv' in x.a and x.meta['mat'].cls != 'skin': x.meta['keep'] = True
    lk = Look(f'shrek:p{i}', sk, 1.8); lk.add_face(fp); lk.ao(r=0.05); lk.pack(f'zz{i}', size)
    E = getattr(m, 'EYES', {}); eyes = E.get(fn) or E.get(fn.replace('_preview', '')) or E.get('preview', {})
    d = dict(lk.meta); d.update(sk.export()); d['rig'] = d.pop('kind')
    d.update(height=1.8, id='shrek', look=f'p{i}', b=f'zz{i}', eyes=fp.eye_def(**eyes), body=dict(faceSize=getattr(fp, 'fs', 0.30)), sss=getattr(fp, 'sss', '#ff5a36'))
    if hasattr(fp, 'meta'): d.update(fp.meta)
    return d


if __name__ == '__main__':
    out, views_, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    for f in glob.glob(os.path.join(OUT, 'zz*')): os.remove(f)
    k = next((i for i, a in enumerate(rest) if a.startswith('--')), len(rest)); specs, extra = rest[:k], rest[k:]
    jobs = [(i, s, int(os.environ.get("TEX", 1024))) for i, s in enumerate(specs)]
    if len(jobs) == 1: ds = [one(jobs[0])]
    else:
        with mp.Pool(min(4, len(specs))) as p: ds = p.map(one, jobs)
    json.dump(ds, open(os.path.join(OUT, 'zz.json'), 'w'))
    try:
        if '--cols' not in extra: extra += ['--cols', str(len(views_.split(',')))]
        subprocess.call(['node', os.path.join(HERE, 'shoot.mjs'), ','.join(f'shrek:p{i}' for i in range(len(ds))), out, '--each', '1', '--views', views_, '--extra', '/games/shrek-2/assets/cast/zz.json', *extra])
    finally:
        if not os.environ.get('KEEP'):
            for f in glob.glob(os.path.join(OUT, 'zz*')): os.remove(f)
