"""Casts one original synthetic voice per character from auditions designed by Qwen3-TTS VoiceDesign.
  python casting.py jobs QUEUE [ROUND] [names...]
  python casting.py cast QUEUE [names...]
Each audition is scored on naturalness, clarity, apparent age and sex (audeering wav2vec2), pitch,
liveliness and how distinct it is from voices already cast."""
import glob, json, math, os, sys, urllib.request
import numpy as np, soundfile as sf, onnxruntime as ort
import judge as J

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
AGE = 'https://huggingface.co/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx'
_s = None


def persona(x):
    global _s
    p = f'{J.M}/age.onnx'
    if not os.path.exists(p): urllib.request.urlretrieve(AGE, p)
    if _s is None: _s = ort.InferenceSession(p, providers=['CPUExecutionProvider'])
    x = x[:16000 * 15]; x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
    o = dict(zip([q.name for q in _s.get_outputs()], _s.run(None, {_s.get_inputs()[0].name: x[None]})))
    g = np.ravel(o['gender'])
    return dict(age=round(float(np.ravel(o['age'])[0]) * 100), fem=float(g[0]), male=float(g[1]), child=float(g[2]))


def jobs(q, rnd='a', names=()):
    out = []
    for i in range(12):
        for k in names or CAST:
            c = CAST[k]
            if i >= c['n']: continue
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{k}.{i}', 'kind': 'cast', 'text': c['ref'], 'design': d, 'seed': 4100 + i * 31 + (ord(rnd) - 97) * 1000, 'w': len(out)})
    json.dump(out, open(f'{q}/jobs/{rnd}-cast.json', 'w')); print(len(out), 'auditions')


def fit(c, d):
    lo, hi = c['age']; off = max(0, lo - d['age'], d['age'] - hi) * 0.1
    if c['sex'] == 'c': off += (1 - d['child']) * 3
    elif c['sex'] == 'f': off += d['male'] * 4 + (d['child'] * (1.5 if lo > 21 else 0.8))
    else: off += (1 - d['male']) * 4
    return off


def cast(q, names=()):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    names = list(names) or list(CAST)
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    cache = f'{J.M}/../persona.json'; P = json.load(open(cache)) if os.path.exists(cache) else {}
    texts = {}
    for pf in glob.glob(f'{q}/jobs/*-cast.json'):
        for j in json.load(open(pf)): texts[os.path.basename(pf)[:-5] + '/' + j['id']] = j['text']
    report = {}
    for n in names:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/out/*-cast/{n}.*.json')):
            d = json.load(open(f)); k = f.split('/out/')[1][:-5]
            if 'vp' not in d: continue
            if k not in P: P[k] = persona(J.load(f[:-5] + '.flac'))
            d.update(P[k]); d['text'] = texts.get(k, c['ref'])
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(d['text'].split()) / max(d['speech'], 0.5)
            strained = max(0, d['aro'] - (0.78 if c.get('hype') else 0.66)) * 5
            s = d['mos'] * 1.2 - strained - fit(c, d) + min(d['rng'], 10) * 0.08 - off * 0.3 - max(0, sim - 0.5) * 6 - (1 - d['acc']) * 10
            s -= (2 if not 1.4 < rate < 4.5 else 0) + max(0, d['gap'] - 1.2)
            print(f"  {k:20s} age={d['age']} f={d['fem']:.2f} m={d['male']:.2f} c={d['child']:.2f} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == k: s += 100
            if d['mos'] < 3.3: s -= 2
            if not best or s > best[0]: best = (s, k, d, f)
        if not best: print(n, 'has no audition'); continue
        _, k, d, f = best
        a, sr = sf.read(f[:-5] + '.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.wav', a, sr, subtype='PCM_16')
        report[n] = round(best[0], 2)
        refs[n] = {'text': d['text'], 'from': k, 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos']}
        chosen[n] = np.array(d['vp']); print(n, '=>', k, flush=True)
    json.dump(P, open(cache, 'w')); json.dump(refs, open(f'{R}/refs.json', 'w'))
    return report


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], *(sys.argv[3:4] or ['a']), sys.argv[4:])
    else: cast(sys.argv[2], sys.argv[3:])
