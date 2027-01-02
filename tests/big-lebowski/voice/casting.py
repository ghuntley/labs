"""Designs an original synthetic voice for each character from the text in cast.json.
  python casting.py jobs QUEUE [round] [names...]   queue auditions for studio.py
  python casting.py cast QUEUE [names...]           choose the best fitting, most distinct audition"""
import glob, json, math, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
TAIL = ' Clean, dry studio recording on a close microphone. Natural, grounded delivery at conversational volume, like a professional actor in a film scene.'


def jobs(q, rnd='0', names=()):
    out = []
    for n in names or CAST:
        c = CAST[n]
        for i in range(c['n']):
            k = f'{n}.{rnd}{i}'
            out.append({'id': k, 'w': k, 'kind': 'cast', 'text': c['ref'], 'design': c['design'] + TAIL, 'seed': 4100 + int(rnd) * 1000 + i * 31 + len(n)})
    json.dump(out, open(f'{q}/jobs/a-cast{rnd}.json', 'w'))
    print(len(out), 'auditions queued')


def dot(a, b): return sum(x * y for x, y in zip(a, b))


def cast(q, names=()):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    names = list(names or CAST)
    for n in names: refs.pop(n, None)
    for n in names:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/out/a-cast*/{n}.*.json')):
            if c.get('pick') and os.path.basename(f)[:-5] != c['pick']: continue
            d = json.load(open(f))
            if 'vp' not in d: continue
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([dot(d['vp'], r['vp']) for r in refs.values()] or [0])
            rate = len(d.get('text', c['ref']).split()) / max(d['speech'], 0.5)
            s = d['mos'] * 1.2 + min(d['rng'], 11) * 0.07 - off * 0.35 - max(0, sim - 0.45) * 6 - (1 - d['acc']) * 10
            s -= max(0, d['aro'] - 0.66) * 4 + (2 if not 1.6 < rate < 4.2 else 0) + max(0, d['gap'] - 1.2)
            k = os.path.basename(f)[:-5]
            print(f"  {k:12s} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} V={d['val']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if not best or s > best[0]: best = (s, k, d, f)
        if not best: print(n, 'has no audition'); continue
        _, k, d, f = best
        shutil.copyfile(f[:-5] + '.flac', f'{R}/{n}.flac')
        refs[n] = {'text': d['heard'] if d['acc'] < 1 and d.get('heard') else d.get('text', c['ref']), 'id': k, **{x: d[x] for x in ('aro', 'val', 'f0', 'mos', 'vp')}}
        print(n, '=>', k)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


def borrow(q, other, names):
    """Add auditions designed for the same characters in another queue to the pool."""
    texts = {j['id']: j['text'] for f in glob.glob(f'{other}/jobs/*cast*.json') for j in json.load(open(f))}
    os.makedirs(f'{q}/out/a-castb', exist_ok=True)
    for f in glob.glob(f'{other}/out/*cast*/*.json'):
        k = os.path.basename(f)[:-5]
        if k.split('.')[0] not in names or k not in texts: continue
        d = json.load(open(f)); d['text'] = texts[k]
        n, i = k.split('.'); dst = f'{q}/out/a-castb/{n}.b{i}'
        json.dump(d, open(dst + '.json', 'w')); shutil.copyfile(f[:-5] + '.flac', dst + '.flac')


if __name__ == '__main__':
    if sys.argv[1] == 'borrow': borrow(sys.argv[2], sys.argv[3], sys.argv[4:]); sys.exit()
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], *sys.argv[3:4], names=sys.argv[4:])
    else: cast(sys.argv[2], sys.argv[3:])
