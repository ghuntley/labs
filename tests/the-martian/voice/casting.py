# Casts one original synthetic voice per character.
#   python casting.py audition QUEUE PHASE [takes] [who,...]   queue candidate voices for Qwen3-TTS VoiceDesign
#   python casting.py pick QUEUE PHASE                         rank the candidates, keeping voices distinct
#   python casting.py fix QUEUE who clip.wav "transcript"      adopt a clip as that character's reference
#   python casting.py settle QUEUE                             learn where each voice rests from recorded takes
#   python casting.py save QUEUE | restore QUEUE               keep the references in ./voices/
# No recording of a real person is used.
import glob, hashlib, io, json, os, sys
import numpy as np, soundfile as sf, soxr
import judge, record

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
KEEP = os.path.join(HERE, 'voices')

def write(path, obj): record.put(path, json.dumps(obj, separators=(',', ':')).encode())

def audition(q, phase, takes=2, only=None):
    jobs = []
    for n in range(int(takes)):
        for w, c in CAST.items():
            if only and w not in only.split(','): continue
            jobs.append({'id': f'{w}-{n}', 'kind': 'design', 'who': w, 'text': c['ref'], 'desc': c['design'] + ' Clean, close-miked studio recording.',
                         'seed': c.get('seed', 5000) + n * 131})
    write(f'{q}/jobs/{phase}.json', jobs)

def fit(who, o):
    """How well a candidate suits the part: clean, believable, grounded and unhurried."""
    if 'tr' not in o: return -99
    c, x, t = CAST[who], judge.axes(o), o['tr']
    s = 1.5 * (o['mos'] - 4.3) + 0.5 * x['genuine'] + 0.3 * x['esth'] - 0.6 * max(0, x['cart']) - 10 * o['miss']
    if (t['GEND'] < 3) != (c['g'] == 'f'): s -= 5
    s -= 0.8 * abs(t['AGEV'] - (1.6 + c['age'] / 30))
    s -= 6 * max(0, abs(o['A'] - (0.36 if who == 'narr' else 0.5)) - 0.08)  # leave room to move both ways
    cps = len(o['heard']) / max(1, o['speech'])
    s -= 0.3 * max(0, abs(cps - 14.5) - 2)
    if who == 'narr': s += 0.3 * t['S_NARR'] + 0.4 * x['expr']
    return s

def pick(q, phase):
    C = {}
    for f in sorted(glob.glob(f'{q}/out/{phase}/*.zip')):
        m, _, e = record.read(f, False); C.setdefault(m['job']['who'], []).append((fit(m['job']['who'], m['takes'][0]), m['id'], e[0][:192]))
    chosen = {}
    for w in CAST:
        if w not in C: continue
        near = lambda e: max([float(e @ o) for o in chosen.values()] or [0])
        ranked = sorted(C[w], key=lambda c: -(c[0] - 5 * max(0, near(c[2]) - 0.4)))
        print(w, '  '.join(f'{i}:{s:.2f}/{near(e):.2f}' for s, i, e in ranked)); chosen[w] = ranked[0][2]

def fix(q, who, clip, text, o=None, e=None):
    import listen as L
    x, sr = sf.read(clip, dtype='float32')
    if x.ndim > 1: x = x.mean(1)
    x = record.crop(x, sr, 0.05, 0.15)
    x = soxr.resample(x, sr, 24000).astype(np.float32) if sr != 24000 else x
    x = x * min(8.0, 0.7 / (np.abs(x).max() + 1e-6))
    n = 240; x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n)
    b = io.BytesIO(); sf.write(b, x, 24000, format='FLAC', subtype='PCM_16')
    if o is None: o, e = L.listen(L.to16(x, 24000), [text])
    e = np.asarray(e, np.float32); ax = judge.axes(o)
    os.makedirs(f'{q}/refs', exist_ok=True); record.put(f'{q}/refs/{who}.flac', b.getvalue())
    write(f'{q}/refs/{who}.json', {'h': hashlib.sha1(b.getvalue()).hexdigest()[:10], 'text': text, 'f0': o['f0'], 'mos': o['mos'],
          'cps': round(min(16.5, max(12.5, 0.5 * len(text) / o['speech'] + 7.5)), 2), 'spk': e[:192].round(4).tolist(), 'clap': e[192:].round(4).tolist(),
          'ref': {a: round(v, 2) for a, v in ax.items()}, 'base': {a: round(0.6 * v, 2) for a, v in ax.items()},
          **({'tol': 0.05} if CAST.get(who, {}).get('accent') else {})})

def settle(q):
    """Moves each voice's resting point toward the average of its recorded takes, net of what they were asked for.
    Voices with few takes lean on the shift that all voices share between reference and performance."""
    from moods import MOODS
    import review
    seen, refs = {}, {}
    for takes in review.gather(q).values():
        j, o, e = review.choose(takes)[:3]
        if 'tr' in o and o['speech'] > 2 and o['miss'] < 0.15: seen.setdefault(j['voice'], []).append((j, o, e))
    if not seen: return
    unit = lambda v: v / (np.linalg.norm(v) + 1e-9)
    est = {}
    for v, L in seen.items():
        r = refs[v] = json.load(open(f'{q}/refs/{v}.json'))
        r.setdefault('clap0', r['clap']); r.setdefault('spk0', r['spk']); r.setdefault('f00', r['f0'])
        X = [judge.axes(o) for _, o, _ in L]
        base = {a: np.mean([x[a] - 0.8 * MOODS[j['mood']]['feel'].get(a, 0) * j.get('k', 1) for x, (j, _, _) in zip(X, L)]) for a in r['ref']}
        st = [12 * np.log2(o['f0'] / r['f00']) - MOODS[j['mood']]['st'] * j.get('k', 1) for j, o, _ in L if o['f0']]
        est[v] = {'base': base, 'clap': np.mean([e[192:] for _, _, e in L], 0), 'spk': unit(np.mean([e[:192] for _, _, e in L], 0)),
                  'st': float(np.median(st)) if st else 0.0}
    n = {v: min(len(L), 60) for v, L in seen.items()}; tot = sum(n.values())
    avg = lambda f: sum(n[v] * f(v) for v in seen) / tot
    shift = {a: avg(lambda v: est[v]['base'][a] - 0.6 * refs[v]['ref'][a]) for a in next(iter(refs.values()))['ref']}
    dclap = avg(lambda v: est[v]['clap'] - np.array(refs[v]['clap0']))
    dst = avg(lambda v: est[v]['st'])
    for v in CAST:
        if v in seen or not os.path.exists(f'{q}/refs/{v}.json'): continue
        r = refs[v] = json.load(open(f'{q}/refs/{v}.json'))
        r.setdefault('clap0', r['clap']); r.setdefault('spk0', r['spk']); r.setdefault('f00', r['f0'])
        est[v] = {'base': r['ref'], 'clap': np.array(r['clap0']), 'spk': np.array(r['spk0']), 'st': 0.0}
    for v, E in est.items():
        r, L = refs[v], seen.get(v, []); w = len(L) / (len(L) + 8)
        r['base'] = {a: round(float((1 - w) * (0.6 * r['ref'][a] + shift[a]) + w * E['base'][a]), 2) for a in r['ref']}
        r['clap'] = unit((1 - w) * (np.array(r['clap0']) + dclap) + w * E['clap']).round(4).tolist()
        r['spk'] = unit((1 - w / 2) * np.array(r['spk0']) + w / 2 * E['spk']).round(4).tolist()
        r['f0'] = round(float(r['f00'] * 2 ** (((1 - w) * dst + w * E['st']) / 12)), 1)
        write(f'{q}/refs/{v}.json', r)
    print(f"settled {len(seen)} voices from {sum(len(L) for L in seen.values())} takes; shared pitch shift {dst:+.1f} st")

def save(q):
    os.makedirs(KEEP, exist_ok=True); meta = {}
    for w in CAST:
        x, sr = sf.read(f'{q}/refs/{w}.flac', dtype='float32'); sf.write(f'{KEEP}/{w}.ogg', x, sr, format='OGG', subtype='VORBIS')
        meta[w] = json.load(open(f'{q}/refs/{w}.json'))
    json.dump(meta, open(f'{KEEP}/voices.json', 'w'), separators=(',', ':'))

def restore(q):
    os.makedirs(f'{q}/refs', exist_ok=True)
    for w, r in json.load(open(f'{KEEP}/voices.json')).items():
        x, sr = sf.read(f'{KEEP}/{w}.ogg', dtype='float32'); sf.write(f'{q}/refs/{w}.flac', x, sr, format='FLAC', subtype='PCM_16'); write(f'{q}/refs/{w}.json', r)

if __name__ == '__main__': globals()[sys.argv[1]](*sys.argv[2:])
