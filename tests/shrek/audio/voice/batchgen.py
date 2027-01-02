"""Runs a handful of Drama 3 takes on the batch engine, for auditions and experiments.
  batchgen.run(refs={name: (wav, text) or None}, items=[{out, ref, text, seed, max}]) writes <out>.wav"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
import studio


def run(refs, items, **cfg):
    E = studio.Engine(); need, use = {}, {}
    for k, r in refs.items():
        if r is None: use[k] = []; continue
        wav, text = r; c = wav + '.codes'
        if not os.path.exists(c): need[k] = {'text': 'x', 'wav': wav, 'codes': c}
        use[k] = [{'text': text, 'codes': c}]
    try:
        if need: E.call('dec', {'refs': need})
        items = sorted(items, key=lambda i: i['ref'])
        E.call('gen', {'lanes': min(20, len(items)), 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, **cfg,
                       'nowav': True, 'keepcache': True, 'cache': studio.B + '/snap', 'refs': use, 'items': items})
        print(E.tail().strip().splitlines()[-1], flush=True)
        E.call('dec', {'decode': [{'codes': i['out'] + '.codes', 'out': i['out'] + '.wav'} for i in items if os.path.exists(i['out'] + '.codes')]})
    finally: E.stop()
