# Measures each voice's resting delivery from the takes recorded so far, and rescores them.
#   python calibrate.py QUEUE [--dry] [--refs]     (--refs leaves recorded takes as they are)
#
# A reference clip is read more evenly than performed lines are, so feeling is judged against
# how the same voice usually sounds in performance, less what each line asked for.
import glob, io, json, math, os, re, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import record, judge
from moods import MOODS, TEMPER

# Typical drift from a reference clip to performed lines, before any takes are in.
DRIFT = {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', 'aro.7 dom.8 soft-.7 warm-.7 hes-.8 anger.6 irrit.4 contempt.6 disgust.8 bitter.5 pride.6 elation.4 '
                                             'content-.6 affect-.3 confus-.6 doubt-.6 focus-1.5 think-1 interest-1 auth.8 tens.8 dflu-1 hush-.4 genuine-.5 esth-.3 cart.8 conv-.5')}
PRIOR = 8  # weight of the shared drift, in takes


_seen = {}
def gather(q):
    want = []
    for pf in sorted(glob.glob(f'{q}/jobs/*.json')):
        if os.path.basename(pf)[0] == 't': continue
        ph = os.path.basename(pf)[:-5]; have = record.ls(f'{q}/out/{ph}')
        if have: want += [(f"{q}/out/{ph}/{j['id']}.zip", j) for j in json.load(open(pf)) if j['id'] + '.zip' in have]
    new = [f for f, _ in want if f not in _seen]
    with ThreadPoolExecutor(16) as ex:
        for f, (m, _, e) in zip(new, ex.map(lambda f: record.read(f, False), new)): _seen[f] = (m, e)
    return [(f, j, *_seen[f]) for f, j in want]


def rescore(path, meta):
    with zipfile.ZipFile(io.BytesIO(record.get(path))) as z: parts = [(n, z.read(n)) for n in z.namelist() if n != 'meta.json']
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, d in parts: z.writestr(n, d)
        z.writestr('meta.json', json.dumps(meta, separators=(',', ':')))
    record.put(path, b.getvalue())


def unit(v): return v / (np.linalg.norm(v) + 1e-9)


def calibrate(q, dry=False, only_refs=False):
    refs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{q}/refs/*.json')}
    for r in refs.values():
        r.setdefault('clap0', r['clap']); r.setdefault('spk0', r['spk']); r.setdefault('f00', r['f0'])
    data = gather(q); seen = {}
    for _, j, m, e in data:
        r = refs.get(j['voice']); feel = j.get('feel') or MOODS[j['mood']]['feel']
        if r is None or j.get('wild') or (m.get('ref') and m['ref'] != r.get('h')): continue
        for i, t in enumerate(m['takes']):
            if 'tr' not in t or t['speech'] < 1.4 or t['miss'] > 0.2: continue
            x = judge.axes(t)
            seen.setdefault(j['voice'], []).append({
                'd': {a: x[a] - 0.6 * r['ref'][a] - 0.6 * feel.get(a, 0) * j['k'] for a in x},
                'c': e[i][192:] - np.array(r['clap0'], np.float32), 's': e[i][:192],
                'st': 12 * math.log2(t['f0'] / r['f00']) - 1.4 * j.get('st', MOODS[j['mood']]['st'] * j['k']) if t['f0'] else None,
                'q': math.log(max(0.1, t['speech'] - t['idle']) / j['exp']) if j['words'] > 4 else None})
    every = [s for v in seen.values() for s in v]; n = len(every)
    axes = list(next(iter(refs.values()))['ref'])
    G = {a: (sum(s['d'][a] for s in every) + 60 * DRIFT.get(a, 0)) / (n + 60) for a in axes}
    C = sum((s['c'] for s in every), np.zeros(768, np.float32)) / (n + 20)
    mean = lambda v: sum(v) / len(v) if v else 0.0
    gq = mean([s['q'] for s in every if s['q'] is not None])
    heat = {}
    for _, j, m, _ in data:
        if j['mood'] in TEMPER: heat.setdefault(j['voice'], []).extend(t['A'] - 0.72 + 0.4 * (1 - t.get('mix', 1)) for t in m['takes'] if 'A' in t)
    for v, r in refs.items():
        S = seen.get(v, []); k = len(S)
        r['base'] = {a: round(0.6 * r['ref'][a] + (sum(s['d'][a] for s in S) + PRIOR * G[a]) / (k + PRIOR), 2) for a in axes}
        c = (sum((s['c'] for s in S), np.zeros(768, np.float32)) + PRIOR * C) / (k + PRIOR)
        r['clap'] = [round(float(x), 5) for x in unit(np.array(r['clap0'], np.float32) + c)]
        st = [s['st'] for s in S if s['st'] is not None]
        r['f0'] = round(r['f00'] * 2 ** (max(-3, min(3, sum(st) / (len(st) + PRIOR) + 1.0 * PRIOR / (len(st) + PRIOR))) / 12), 1)
        qs = [s['q'] for s in S if s['q'] is not None]
        r['q'] = round((sum(qs) + PRIOR * gq) / (len(qs) + PRIOR), 3)
        if k >= 6:  # the voice as performed, anchored to its reference
            r['spk'] = [round(float(x), 5) for x in unit(np.array(r['spk0'], np.float32) + 0.5 * min(1, k / 20) * unit(np.mean([s['s'] for s in S], 0)))]
        # how hot this voice runs in heated moods, beyond what its tempering allows for
        hot = heat.get(v, [])
        r['cool'] = round(max(-0.25, min(0.25, -2.0 * sum(hot) / (len(hot) + 3))), 2)
        r['n'] = k

    if not dry:
        with ThreadPoolExecutor(16) as ex: list(ex.map(lambda v: record.put(f'{q}/refs/{v}.json', json.dumps(refs[v]).encode()), refs))
    print(f'{n} takes from {len(seen)} voices; pace drift {gq:+.2f}')
    print(' '.join(f'{a}{G[a]:+.1f}' for a in sorted(axes, key=lambda a: -abs(G[a]))[:16]))
    if only_refs: return refs, data
    for f, j, m, e in data:
        if j['voice'] not in refs: continue
        for i, t in enumerate(m['takes']):
            if 'tr' in t: judge.rate(j, t, e[i], refs[j['voice']])
        m['best'] = judge.best(m['takes'])
    if not dry:
        with ThreadPoolExecutor(16) as ex: list(ex.map(lambda d: rescore(d[0], d[2]), data))
    return refs, data


if __name__ == '__main__': calibrate(sys.argv[1], '--dry' in sys.argv, '--refs' in sys.argv)
