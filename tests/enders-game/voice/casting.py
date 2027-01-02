"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [ROUND] [names...]   queue auditions from the descriptions in cast.json
  python casting.py cast QUEUE [names...]           choose one reference per character"""
import glob, io, json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
KID = ' Clean studio recording, close microphone. Natural, relaxed conversational delivery.'
TAIL = ' Clean, dry studio recording on a close microphone. Natural, believable and expressive, like a skilled actor in a film.'


def jobs(q, rnd='a', names=()):
    out = []
    for k in names or CAST:
        c = CAST[k]
        for i in range(c.get('n', 3)):
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            tail = KID if c['sex'] in 'cg' else TAIL
            out.append({'id': f'{k}.{i}', 'kind': 'cast', 'text': c['ref'], 'design': d + tail, 'seed': 500 + i * 31 + sum(map(ord, rnd + k)), 'g': f'{k}{i % 3}', 'r': i})
    out.sort(key=lambda j: j['r'])
    json.dump(out, open(f'{q}/jobs/{rnd}-cast.json', 'w'))
    print(len(out), 'auditions queued')


def fit(c, d):
    lo, hi = c['age']; off = max(0, lo - d['age'], d['age'] - hi) * 0.1
    f0 = d['f0'] or 100
    if c['sex'] in 'cg':  # designed child voices sit higher than the written range
        lo, hi = c['f0'][0] + 30, c['f0'][1] + 50
        return (1 - d.get('child', 0)) * 3 + max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 4 + (3 if d.get('child', 0) < 0.45 else 0)
    off += (d['male'] if c['sex'] == 'f' else 1 - d['male']) * 4
    lo, hi = c['f0']
    return off + max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 5


def cast(q, names=()):
    import numpy as np, soundfile as sf
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    names = list(names or CAST); chosen = {k: np.array(r['vp']) for k, r in refs.items() if k not in names}
    used = {r['src'] for k, r in refs.items() if k not in names}
    texts, pool = {}, {}
    for f in glob.glob(f'{q}/jobs/*-cast.json'):
        for j in json.load(open(f)): texts[os.path.basename(f)[:-5] + '/' + j['id']] = j['text']
    for f in sorted(glob.glob(f'{q}/out/*-cast/*.json')):
        src = '/'.join(f[:-5].split('/')[-2:]); d = json.load(open(f))
        if 'age' in d and src in texts: pool[src] = d
    owner = lambda src: src.split('/')[1].split('.')[0]
    pinned = {c['pick'] for c in CAST.values() if 'pick' in c}
    for k in names:
        c = CAST[k]; best = None
        for src, d in pool.items():
            o = owner(src)
            # children may borrow an unused audition of the same kind
            if o != k and not (c['sex'] in 'cg' and CAST.get(o, {}).get('sex') == c['sex'] and src not in used and src not in pinned): continue
            if src in used: continue
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(texts[src].split()) / max(d['len'], 0.5)
            s = d['mos'] * 1.5 - fit(c, d) - max(0, d['ar'] - 0.68) * 4 + min(d['span'], 10) * 0.06 - max(0, sim - 0.55) * 6 - (1 - d['acc']) * 10 - (2 if not 1.4 < rate < 4.3 else 0) - max(0, d['gap'] - 1.2) + (0.6 if o == k else 0)
            if c.get('pick') == src: s += 100
            if not best or s > best[0]: best = (s, src, d, sim)
        if not best: print(k, 'has no audition'); continue
        s, src, d, sim = best
        x, sr = sf.read(f'{q}/out/{src}.flac', dtype='float32'); x = x / max(np.abs(x).max(), 1e-4) * 0.8
        b = io.BytesIO(); sf.write(b, x, sr, format='FLAC', subtype='PCM_16'); open(f'{R}/{k}.flac', 'wb').write(b.getvalue())
        refs[k] = {'text': texts[src], 'src': src, 'aro': d['ar'], 'val': d['val'], 'f0': d['f0'], 'secs': round(len(x) / sr, 2), 'vp': d['vp']}
        chosen[k] = np.array(d['vp']); used.add(src)
        print(f"{k:9s} => {src:20s} age={d['age']:5} c={d.get('child')} f0={d['f0']} A={d['ar']:.2f} mos={d['mos']} sim={sim:.2f} -> {s:.2f}", flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], *(sys.argv[3:4] or ['a']), names=sys.argv[4:])
    else: cast(sys.argv[2], sys.argv[3:])
