"""Queues auditions and casts one reference voice per part.
  python castjobs.py queue QUEUE [names...]
  python castjobs.py pick QUEUE [names...]"""
import glob, json, math, os, sys, zlib
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.environ.get('KIT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit')))
from cast import CAST
TAIL = ' Professional voice actor with natural, expressive delivery at a normal speaking volume. Clean, dry, close-miked studio recording.'

def queue(q, names, tag='0'):
    out = []
    for n in names:
        sex, _, k, desc, text = CAST[n]
        for i in range(k):
            out.append({'id': f'{n}_{tag}{i}', 'kind': 'cast', 'who': n, 'grp': n, 'text': text, 'desc': desc + TAIL, 'seed': zlib.crc32(f'{n}{tag}{i}'.encode()) % 100000})
    json.dump(out, open(f'{q}/jobs/a{tag}-cast.json', 'w'))
    print(len(out), 'auditions')

def pick(q, names):
    import studio
    R = f'{q}/refs/refs.json'
    refs = json.load(open(R)) if os.path.exists(R) else {}
    chosen = {n: np.array(r['spk']) for n, r in refs.items() if n not in names}
    for n in names:
        sex, (lo, hi), _, _, text = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/out/*-cast/{n}_*.zip')):
            m, takes, e = studio.read(f); t = m['takes'][0]
            if t.get('silent') or m['job']['text'] != text: continue
            a = t['attr']; f0 = t['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(e[0][:192] @ v) for v in chosen.values()] or [0])
            rate = len(text) / max(t['dur'], 1)
            g = a['v_GEND']; wrong = max(0, 4 - g) if sex == 'm' else max(0, g - 2.5)
            s = t['mos'] * 1.5 - max(0, 4.1 - t['mos']) * 4 + 0.5 * min(a['genuine'], 3) + a['Authenticity'] - 0.5 * max(0, a['v_S_CART'] - 3) + 0.1 * min(t['sd'], 4.5)
            s -= off * 0.5 + max(0, sim - 0.45) * 8 + t['cer'] * 15 + wrong + (2 if not 9 < rate < 21 else 0) + max(0, t['gap'] - 1.2)
            print(f"  {m['id']:14} f0={f0:5.0f} sd={t['sd']} mos={t['mos']} cer={t['cer']} g={g} gen={a['genuine']} cart={a['v_S_CART']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if not best or s > best[0]: best = (s, m, t, takes[0], e[0])
        if not best: print('NONE', n); continue
        _, m, t, x, e = best; sr = m['sr']
        x = x[int(max(0, t['lead'] - 0.08) * sr):len(x) - int(max(0, t['tail'] - 0.15) * sr)]
        sf.write(f'{q}/refs/{n}.flac', x / max(np.abs(x).max(), 1e-4) * 0.8, sr)
        refs[n] = {'id': m['id'], 'text': m['job']['text'], 'f0': t['f0'], 'mos': t['mos'], 'voiced': t['voiced'], 'attr': t['attr'], 'rate': round(len(text) / t['dur'], 2),
                   'spk': [round(float(v), 4) for v in e[:192]], 'cmean': [round(float(v), 4) for v in e[192:]]}
        chosen[n] = e[:192]; print(n, '=>', m['id'])
    # delivery is compared against the average of every audition
    allc = [studio.read(f, False)[2][0][192:] for f in glob.glob(f'{q}/out/*-cast/*.zip')]
    mean = [round(float(v), 4) for v in np.mean(allc, 0)]
    for r in refs.values(): r['cmean'] = mean
    json.dump(refs, open(R + '.tmp', 'w')); os.replace(R + '.tmp', R)

if __name__ == '__main__':
    cmd, q, *names = sys.argv[1:]
    {'queue': queue, 'pick': pick}[cmd](q, names or list(CAST))
