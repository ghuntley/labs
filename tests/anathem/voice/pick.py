# Chooses one audition per character: clear, intelligible, in the right register,
# of the right apparent gender and age, and as unlike the voices already chosen
# as possible, above all those heard in the same chapters.
#   python pick.py <lines.json> <out dir> <audition dirs...> [--keep] [key=take ...]
# An audition is <key>.<n>.wav with <key>.<n>.txt, or <key>.<n>.flac with measured <key>.<n>.json.
import os, sys, json, glob, math, collections
import numpy as np, soundfile as sf
here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [here, os.path.join(here, 'kit')]
import listen as L
from design import cast

args = [a for a in sys.argv[1:] if a != '--keep']
lines, out = json.load(open(args[0])), args[1]
dirs = [a for a in args[2:] if '=' not in a]
force = dict(a.split('=') for a in args[2:] if '=' in a)
os.makedirs(out, exist_ok=True)
old = json.load(open(f'{out}/refs.json')) if '--keep' in sys.argv and os.path.exists(f'{out}/refs.json') else {}
C = cast(); text_of = {k: t for k, _, _, t in C}

# who is heard beside whom
words, together = collections.Counter(), collections.Counter()
scene = collections.defaultdict(set)
for key, segs in lines.items():
    for s in segs:
        w = 'jules' if s['who'] == 'zhvaern' else s['who']; words[w] += len(s['text'].split()); scene[key.split('.')[0]].add(w)
for ws in scene.values():
    for a in ws:
        for b in ws:
            if a != b: together[a, b] += 1

cache_f = f'{out}/../auditions.json'
cache = json.load(open(cache_f)) if os.path.exists(cache_f) else {}
takes = collections.defaultdict(list)
for d in dirs:
    for p in sorted(glob.glob(f'{d}/*.wav') + glob.glob(f'{d}/*.flac')):
        tid = os.path.basename(p).rsplit('.', 1)[0]; k = tid.split('.')[0]
        if k not in text_of: continue
        ck = os.path.abspath(p)
        if ck not in cache:
            side = p.rsplit('.', 1)[0]
            said = open(side + '.txt').read() if os.path.exists(side + '.txt') else text_of[k]
            m = json.load(open(side + '.json')) if os.path.exists(side + '.json') else L.listen(L.load(p), [said], keep=True, cast=True)
            cache[ck] = dict(m, text=said)
            if len(cache) % 20 == 0: json.dump(cache, open(cache_f, 'w'))
        if cache[ck].get('vp') and cache[ck].get('f0'): takes[k].append((tid, p, cache[ck]))
json.dump(cache, open(cache_f, 'w'))

# The age estimator pulls toward the middle; fit that on these auditions.
want = {k: float(r.split('/')[1]) for k, r, _, _ in C}
pts = [(want[k], m['age']) for k, ts in takes.items() if want[k] > 14 for _, _, m in ts]
slope, icpt = np.polyfit(*zip(*pts), 1); slope = max(slope, 0.35); icpt = np.mean([b - slope * a for a, b in pts])


def fit(k, rng, desc, m):
    r, age = rng.split('/'); age = float(age); lo, hi = map(float, r.split('-'))
    sex = 2 if age < 14 else 0 if desc.startswith('Female') else 1
    off = max(0, 12 * math.log2(lo / m['f0']), 12 * math.log2(m['f0'] / hi))
    gap = 0 if sex == 2 else abs(m['age'] - (slope * age + icpt))
    rate = len(m['text']) / max(1, m['speech'])
    s = 6 * m['g'][sex] - 0.15 * max(0, gap - 4) - 0.6 * off
    if age >= 55 and m['age'] > slope * age + icpt: s += 0.15 * max(0, gap - 4)  # an old voice may sound old
    s += 1.5 * min(m['mos'], 4.5) - 3 * max(0, 4.1 - m['mos']) - 10 * max(0, 0.97 - m['acc'])
    s += 0.08 * min(m["rng"], 13) - 0.25 * max(0, 7 - m["speech"]) - 0.3 * max(0, rate - 17) - 0.3 * max(0, (8 if age >= 55 else 10) - rate) - max(0, m['gap'] - 1.2)
    s -= 4 * max(0, m['aro'] - 0.68) + 5 * max(0, 0.36 - m['aro'])
    return s, dict(sex=round(m['g'][sex], 2), off=round(off, 1), gap=round(gap))


def trim(a, sr):
    o = L.extent(L.to16(a, sr)); a = a[max(0, int((o['t0'] - 0.06) * sr)):int((o['t1'] + 0.15) * sr)]
    return a / max(1e-3, np.abs(a).max()) * 0.8


chosen, report = {}, {}
order = sorted(C, key=lambda c: (c[0] not in old, -words[c[0]]))
for k, rng, desc, _ in order:
    if k in old and k not in force:
        report[k] = old[k]; chosen[k] = L.voiceprint(L.load(f'{out}/{k}.flac')); continue
    best = None
    for tid, p, m in takes[k]:
        s, info = fit(k, rng, desc, m); e = np.array(m['vp']); near, who = 0, ''
        pen = 0
        for o, v in chosen.items():
            sim = float(e @ v); w = 1.0 if together[k, o] or 'narrator' in (k, o) else 0.5
            pen = max(pen, w * 8 * max(0, sim - 0.5))
            if sim > near: near, who = sim, o
        s -= pen
        if k in force: s = 1e9 if tid == f'{k}.{force[k]}' else -1e9
        if best is None or s > best[0]: best = (s, tid, p, m, dict(info, near=round(near, 2), like=who))
    if not best: print('missing', k); continue
    s, tid, p, m, info = best; chosen[k] = np.array(m['vp'])
    a, sr = sf.read(p, dtype='float32'); a = trim(a, sr); sf.write(f'{out}/{k}.flac', a, sr, subtype='PCM_16')
    report[k] = dict(text=m['text'], take=tid, f0=m['f0'], mos=m['mos'], rng=m['rng'], age=round(m['age']), secs=round(len(a) / sr, 1),
                     # one clip is a shaky measure of a voice at rest, so lean on the usual level
                     aro=round(0.5 * m['aro'] + 0.5 * 0.48, 3), val=round(0.5 * m['val'] + 0.5 * 0.42, 3), dom=round(m['dom'], 3), **info,
                     vp=[round(float(x), 4) for x in L.voiceprint(L.load(f'{out}/{k}.flac'))])
    flag = '  !!' if info['sex'] < 0.8 or info['gap'] > 12 or info['off'] > 2 or m['mos'] < 3.9 or info['near'] > 0.75 else ''
    print(f"{tid:16s} f0={m['f0']:3d} [{rng}] age={m['age']:.0f} sex={info['sex']:.2f} mos={m['mos']:.2f} rng={m['rng']} aro={m['aro']:.2f} {len(a)/sr:.1f}s near={info['near']:.2f} {info['like']}{flag}", flush=True)
json.dump(report, open(f'{out}/refs.json', 'w'), indent=1)
