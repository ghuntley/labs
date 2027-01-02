# Chooses one reference clip per cast member from the designed candidates and writes
# them to QUEUE/refs for studio.py.
#
#   python pick.py CANDIDATES QUEUE [--ages ages.json] [--work WORK] [--keep] [--only a,b] [name=k ...]
#
# CANDIDATES holds <name>_<k>.wav or .flac. A candidate wins on clean sound, the right
# words, pitch and age near the brief, lively delivery, and distance from voices already cast.
import argparse, glob, json, math, os, sys
import numpy as np, soundfile as sf
from cast import CAST
import listen as L

ODD = ('goblin', 'fairy', 'giant', 'goblinlite')
FLAT = ('herald', 'mexx', 'chris', 'imani', 'mukta')
LOUD = ('sys', 'host', 'agatha', 'maestro', 'caroline', 'max', 'hoarder', 'producer')

def measure(path, name, cache):
    key = os.path.basename(path).rsplit('.', 1)[0]
    if key not in cache:
        c = CAST[name]; x = L.load(path)
        side = path.rsplit('.', 1)[0] + '.txt'   # a transcript of its own, when the clip says something else
        text = open(side).read().strip() if os.path.exists(side) else c['ref']
        o = L.listen(x, [text], asr=c['lang'] == 'en'); o['text'] = text
        o['spk'] = [round(float(v), 4) for v in o.get('spk', np.zeros(192))]
        seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
        if len(seg) > 4000:
            o['f0'], o['rng'], vs = L.pitch(seg, *((60, 400) if c['sex'] == 'm' else (120, 600)))
            o['voiced'] = round(vs, 2)
        a, _ = sf.read(path, dtype='float32')
        o['clip'] = round(float((np.abs(a) > 0.99).mean()), 4)
        o['cps'] = round(len(text) / max(0.5, o['speech']), 1)
        cache[key] = o
    return cache[key]

def fit(name, o, age=None):
    c = CAST[name]; odd = c['fx'] in ODD
    if o['speech'] < 3: return -99
    s = min(o['mos'], 4.6) * 1.5 - o['miss'] * 12 - (3 if o['miss'] > 0.12 else 0)
    s -= max(0, o['gap'] - 1.2) * 1.5 + max(0, o['speech'] - 16) * 0.3 + (2 if o['clip'] > 0.002 else 0)
    s -= max(0, 9 - o['cps']) * 0.4 + max(0, o['cps'] - 17) * 0.4
    f = o['f0'] or c['f0']
    s -= max(0, abs(12 * math.log2(f / c['f0'])) - 1.5) * 0.3
    if not odd and ((c['sex'] == 'm' and f > 200) or (c['sex'] == 'f' and f < 145)): s -= 3
    if name in FLAT: s -= max(0, o['rng'] - 8) * 0.15
    else: s += min(o['rng'], 12) * 0.1
    if name in LOUD: s += (o['A'] - 0.5) * 3
    elif not odd: s -= max(0, o['A'] - 0.68) * 6
    if age:
        yrs, fem, child = age
        if not odd: s -= max(0, abs(yrs - (30 + (c['age'] - 30) * 0.5)) - 5) * 0.08   # the estimator reads synthetic voices young
        if c['fx'] != 'fairy': s -= max(0, (fem if c['sex'] == 'm' else 1 - fem) - 0.2) * 6
        if child > 0.3 and name != 'yvette': s -= 1.5
    if c['mood'] not in ('fear', 'despair', 'panic', 'tense', 'cold', 'menace'):
        s -= o.get('emo', {}).get('sad', 0) * 0.8 + max(0, 0.36 - o['A']) * 5
    return s

def together(work):
    """How much each pair of voices shares scenes."""
    import perform as P
    from collections import Counter, defaultdict
    per = defaultdict(Counter)
    for c in P.plan(work): per[c['pack']][c['who']] += 1
    T = Counter()
    for cnt in per.values():
        for a in cnt:
            for b in cnt:
                if a != b: T[a, b] += min(cnt[a], cnt[b])
    return T

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cands'); ap.add_argument('queue'); 
    ap.add_argument('--ages'); ap.add_argument('--work', help='folder with script.json, to keep voices that share scenes apart')
    ap.add_argument('--keep', action='store_true', help='leave voices already in QUEUE/refs alone')
    ap.add_argument('--only', help='cast just these voices'); ap.add_argument('--dry', action='store_true')
    a, rest = ap.parse_known_args()
    force = dict(f.split('=') for f in rest)
    ages = json.load(open(a.ages)) if a.ages and os.path.exists(a.ages) else {}
    T = together(a.work) if a.work else {}
    cp = os.path.join(a.cands, 'heard.json'); cache = json.load(open(cp)) if os.path.exists(cp) else {}
    cands = {}
    for f in sorted(glob.glob(f'{a.cands}/*_*.wav') + glob.glob(f'{a.cands}/*_*.flac')):
        key = os.path.basename(f).rsplit('.', 1)[0]; name, k = key.rsplit('_', 1)
        if name not in CAST: continue
        new = key not in cache
        o = measure(f, name, cache)
        if new: json.dump(cache, open(cp, 'w'))
        cands.setdefault(name, []).append({'k': k, 'f': f, 'o': o, 'e': np.array(o['spk']), 'fit': fit(name, o, ages.get(key))})
    rd = f'{a.queue}/refs'; os.makedirs(rd, exist_ok=True)
    refs = json.load(open(f'{rd}/refs.json')) if a.keep and os.path.exists(f'{rd}/refs.json') else {}
    fixed = {n: np.array(r['spk']) for n, r in refs.items() if 'spk' in r and n not in force}
    todo = [n for n in CAST if n in cands and n not in fixed and (not a.only or n in a.only.split(','))]
    weight = lambda x, y: (0.1 + min(1.0, T.get((x, y), 0) / 15)) if T else 1.0

    def clash(n, m, chosen):
        return sum(weight(n, o) * max(0, float(m['e'] @ e) - 0.45) ** 1.5 * 10 for o, e in chosen.items() if o != n)
    def best(n, chosen):
        mine = cands[n]
        return next((m for m in mine if m['k'] == force.get(n)), None) or max(mine, key=lambda m: m['fit'] - clash(n, m, chosen))
    pick = {}
    for _ in range(4):   # settle on a cast that sounds unlike itself
        for n in todo: pick[n] = best(n, {**fixed, **{o: m['e'] for o, m in pick.items()}})
    chosen = {**fixed, **{o: m['e'] for o, m in pick.items()}}
    for name in todo:
        c = CAST[name]
        for m in cands[name]:
            k, o = m['k'], m['o']; ag = ages.get(f'{name}_{k}')
            s, n = max([(float(m['e'] @ e), o2) for o2, e in chosen.items() if o2 != name and weight(name, o2) > 0.5] or [(0.0, '')])
            print(f"{'*' if m is pick[name] else ' '} {name:10s}{k:>3} f0={o['f0']:3d}/{c['f0']} rng={o['rng']:4.1f} A={o['A']:.2f} V={o['V']:.2f} mos={o['mos']:.2f} "
                  f"{o['speech']:4.1f}s cps={o['cps']:4.1f} miss={o['miss']:.2f} " + (f"age={ag[0]:.0f} fem={ag[1]:.2f} " if ag else '') +
                  f"near={n}:{s:.2f} fit={m['fit']:.2f}-{clash(name, m, chosen):.2f}" + (f"  [{o['heard']}]" if o['miss'] > 0.06 else ''))
        if a.dry: continue
        m = pick[name]; o = m['o']
        y, sr = sf.read(m['f'], dtype='float32')
        if y.ndim > 1: y = y.mean(1)
        y = y[int(max(0, o['t0'] - 0.1) * sr):int((o['t1'] + 0.2) * sr)]
        y = y * min(4.0, 0.7 / (np.abs(y).max() + 1e-6))
        n = int(0.01 * sr); y[:n] *= np.linspace(0, 1, n); y[-n:] *= np.linspace(1, 0, n)
        sf.write(f'{rd}/{name}.wav', y, sr, subtype='PCM_16')
        refs[name] = {'text': o.get('text', c['ref']), 'take': m['k'], **{q: o[q] for q in ('A', 'V', 'f0', 'mos', 'rng', 'spk')}}
    if not a.dry:
        json.dump(refs, open(f'{rd}/.refs', 'w')); os.replace(f'{rd}/.refs', f'{rd}/refs.json')
    missing = [n for n in CAST if n not in chosen]
    if missing: print('not cast:', ' '.join(missing), file=sys.stderr)

if __name__ == '__main__': main()
