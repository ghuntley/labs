"""Casts the voices.
  python audition.py queue QUEUE [ROUND] [names...]   ask for auditions of each part
  python audition.py choose QUEUE [names...]          keep the audition that best fits each part
PICK=name=take,... forces a choice, which may be another part's unused audition."""
import glob, json, math, os, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST

TAIL = ' Speaking in a relaxed, conversational tone at a natural pitch, without shouting. Clean studio recording, close microphone, like a professional voice actor.'


def queue(q, rnd='a', *names):
    jobs = []
    for n in names or CAST:
        sex, _, _, k, desc, ref = CAST[n]
        for i in range(k if rnd == 'a' else int(os.environ.get('N', 2))):
            jobs.append((i, {'id': f'{n}.{rnd}{i}', 'text': ref, 'design': ('Male voice. ' if sex == 'm' else 'Female voice. ') + desc + TAIL,
                             'seed': zlib.crc32(f'{n}{rnd}{i}'.encode()) % 100000}))
    jobs.sort(key=lambda j: j[0])
    json.dump([j for _, j in jobs], open(f'{q}/cast/{rnd}.json', 'w'))
    print(len(jobs), 'auditions queued')


def choose(q, *names):
    import numpy as np, soundfile as sf
    path = f'{q}/refs/refs.json'
    refs = json.load(open(path)) if os.path.exists(path) else {}
    names = list(names or CAST)
    taken = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    force = dict(a.split('=') for a in os.environ.get('PICK', '').split(',') if a)
    for n in names:
        sex, (a0, a1), (f0, f1), *_ = CAST[n]
        best = None
        for f in sorted(glob.glob(f'{q}/castout/{n}.*.json')) + ([f'{q}/castout/{force[n]}.json'] if n in force and not force[n].startswith(n + '.') else []):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'g' not in d or not d['f0']: continue
            wrong = 1 - d['g'][1 if sex == 'm' else 0]
            off = max(0, a0 - d['age'], d['age'] - a1) * 0.06 + max(0, math.log2(f0 / d['f0']), math.log2(d['f0'] / f1)) * 12 * 0.3
            like, sim = max(((m, float(np.dot(d['vp'], v))) for m, v in taken.items()), key=lambda x: x[1], default=('', 0))
            rate = len(d['text'].split()) / max(d['speech'], 0.5)
            s = d['mos'] * 1.2 - wrong * 5 - off - max(0, d['aro'] - 0.68) * 4 + min(d['rng'], 12) * 0.06 - max(0, sim - 0.45) * 7
            s -= (1 - d['acc']) * 12 + (2 if not 1.6 < rate < 4.2 else 0) + max(0, d['gap'] - 1.2) + max(0, d['speech'] - 12) * 0.5
            if force.get(n) == k: s += 100
            print(f"  {k:14s} age {d['age']:4.0f} f0 {d['f0']:3d} rng {d['rng']:4.1f} aro {d['aro']:.2f} mos {d['mos']:.2f} acc {d['acc']:.2f} {d['speech']:.1f}s like {like}:{sim:.2f} -> {s:.2f}")
            if not best or s > best[0]: best = (s, k, d, sim, like)
        if not best: print(n, 'has no audition'); continue
        _, k, d, sim, like = best
        a, sr = sf.read(f'{q}/castout/{k}.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]
        sf.write(f'/tmp/{n}.flac', a / max(np.abs(a).max(), 1e-4) * 0.8, sr)
        open(f'{q}/refs/{n}.flac', 'wb').write(open(f'/tmp/{n}.flac', 'rb').read())
        if os.path.exists(f'{q}/refs/{n}.codes'): os.remove(f'{q}/refs/{n}.codes')
        refs[n] = {'text': d['text'], 'take': k, 'f0': d['f0'], 'mos': d['mos'], 'rng': d['rng'], 'age': d['age'], 'secs': round(len(a) / sr, 1),
                   'aro': d['aro'], 'val': d['val'], 'near': round(sim, 2), 'like': like, 'vp': d['vp']}
        taken[n] = np.array(d['vp'])
        print(n, '=>', k)
    json.dump(refs, open(path, 'w'))


if __name__ == '__main__':
    {'queue': queue, 'choose': choose}[sys.argv[1]](*sys.argv[2:])
