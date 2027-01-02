"""Cast the voices.
  python casting.py jobs QUEUE PHASE who:n,...   queue n more candidates per role for the workers
  python casting.py collect QUEUE                pull finished candidates into $MXA_WORK/audition
  python casting.py show [who,...]               rank candidates
  python casting.py pick [who[=n|other_n] ...]   choose a voice per role -> voices/<who>.ogg, voices/cast.json
"""
import glob, json, os, re, subprocess, sys
import numpy as np, soundfile as sf
from cast import CAST, MORE
import judge as J

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(J.WORK, 'audition')
OUT = os.path.join(HERE, 'voices')
SUFFIX = ' Natural, realistic film dialogue. Clean, close studio recording.'


def num(f): return int(os.path.basename(f).split('.')[0].rsplit('_', 1)[1])
def cands(w): return sorted(glob.glob(f'{D}/{w}_*.wav.json'), key=num)


def fit(c, r):
    if r.get('silent') or 'attr' not in r: return -99
    a = r['attr']; lo, hi = c['f0']; f0 = r['f0'] or 1
    off = 0 if lo <= f0 <= hi else 12 * abs(np.log2(f0 / (lo if f0 < lo else hi)))
    s = -0.6 * off - 0.7 * abs(a['v_AGEV'] - c['age'])
    g = a['v_GEND']
    if c['g'] == 'm': s -= 1.5 * max(0, 3.8 - g)
    if c['g'] == 'f': s -= 1.5 * max(0, g - 2.4)
    s += 1.5 * (min(r['mos'], 4.4) - 4) + 0.4 * (a['v_RCQL'] - 4) + 1.5 * (a['score_content_enjoyment'] - 4.8)
    s += 0.5 * min(a['genuine'], 2.5)
    s -= (0.3 if c['g'] == 'c' else 0.6) * max(0, a['v_S_CART'] - 2.5) + 8 * r['cer']
    s -= 2 * max(0, abs(np.log(max(5, r['cps']) / c['rate'])) - 0.2)
    for k, w in c.get('want', {}).items():
        s += 0.5 * w * (a[k] - (2.5 if k.startswith('v_') else 1.0))
    return float(s)


def ranked(w, taken=()):
    out = []
    for f in cands(w):
        r = json.load(open(f)); e = np.load(f[:-5] + '.npy')
        near = max([J.cos(e[:192], t) for t in taken] or [0])
        out.append((fit(CAST[w], r) - 8 * max(0, near - 0.4), f[:-5], r, e, near))
    return sorted(out, key=lambda t: -t[0])


def show(who):
    for w in who:
        c = CAST[w]
        for s, f, r, e, _ in ranked(w):
            if 'attr' not in r: continue
            a = r['attr']
            print(f"{os.path.basename(f)[:-4]:14s} s{s:6.2f} f0 {r['f0']:4.0f} {c['f0']} age {a['v_AGEV']:.1f}/{c['age']} g{a['v_GEND']:.1f} mos{r['mos']:.1f} "
                  f"cer{r['cer']:.2f} d{r['dur']:.1f} cps{r['cps']:.0f} aro{a['Arousal']:.1f} cart{a['v_S_CART']:.1f} gen{a['genuine']:.1f} ex{a['Monotone_vs._Expressive']:.1f} rg{a['v_ROUG']:.1f}")


def jobs(q, phase, spec):
    out = []
    for item in spec.split(','):
        w, n = item.split(':'); c = CAST[w]; descs = MORE.get(w, []) + [c['desc']]
        start = max([9] + [num(f) for f in cands(w)]) + 1
        for i in range(int(n)):
            k = start + i
            out.append({'id': f'{w}_{k}', 'kind': 'cast', 'who': w, 'text': c['text'], 'desc': descs[i % len(descs)] + SUFFIX,
                        'seed': 5000 + 101 * k + len(w), 'grp': f'{w}_{k}', 'o': i})
    out.sort(key=lambda j: j['o'])
    json.dump(out, open(f'{q}/jobs/{phase}.json', 'w'))
    print(len(out), 'candidates queued')


def collect(q):
    import worker
    os.makedirs(D, exist_ok=True); n = 0
    for f in glob.glob(f'{q}/out/*cast*/*.zip'):
        dst = f'{D}/{os.path.basename(f)[:-4]}.wav'
        if os.path.exists(dst + '.json'): continue
        m, t, e = worker.read(f)
        sf.write(dst, t[0], m['sr']); np.save(dst + '.npy', e[0]); json.dump(m['takes'][0], open(dst + '.json', 'w')); n += 1
    print(n, 'collected')


def clip(f, text, j=None, limit=9.0):
    """Trim a candidate. Long clips end at a sentence break so the reference stays near eight seconds."""
    x, sr = J.load(f); a, b, _, _ = J.speech_bounds(x, sr)
    a = max(0, a - int(0.05 * sr)); b = min(len(x), b + int(0.12 * sr))
    if (b - a) / sr > limit and j:
        w = j.asr(J.resample(x, sr, 16000), True)
        best = None
        norm = lambda s: re.sub(r"[^a-z']", '', s.lower())
        for e in [m.end() for m in re.finditer(r'[.?!](?=\s)', text)]:
            n0 = len(text[:e].split()); lastw = norm(text[:e].split()[-1])
            near = [n for n in range(max(1, n0 - 2), min(len(w), n0 + 4)) if norm(w[n - 1][0]) == lastw and w[n - 1][0][-1:] in '.?!']
            n = min(near, key=lambda n: abs(n - n0)) if near else 0
            if n and 5.5 < w[n][1] - a / sr < limit + 1:
                d = J.frame_db(x, sr); i0, i1 = int((w[n - 1][1] + 0.15) * 100), int((w[n][1] + 0.1) * 100)
                if i1 > i0 + 5: best = (e, (i0 + int(np.argmin(d[i0:i1]))) / 100)
        if best: text, b = text[:best[0]], int(best[1] * sr)
    y = x[a:b].copy(); y = y / (np.abs(y).max() + 1e-9) * 0.7
    k = int(0.01 * sr); y[:k] *= np.linspace(0, 1, k); y[-k:] *= np.linspace(1, 0, k)
    return y, sr, text


def store(path, y, sr):
    """Keep a reference clip as 56 kbps Opus: under a third the size of FLAC, with speaker similarity above 0.99."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '56k', '-application', 'audio',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', path], input=np.asarray(y, np.float32).tobytes(), check=True)


def pick(args):
    import worker
    os.makedirs(OUT, exist_ok=True)
    mp = os.path.join(OUT, 'cast.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    force = dict(a.split('=') for a in args if '=' in a)
    who = [a.split('=')[0] for a in args] or [w for w in CAST if w not in meta]
    j = J.Judge()
    for w in who:
        c = CAST[w]
        taken = [np.array(m['spk']) for k, m in meta.items() if k != w]
        R = ranked(w, taken)
        if w in force and '_' not in force[w]: R = [t for t in R if num(t[1]) == int(force[w])]
        src = c['text']
        if w in force and '_' in force[w]:   # borrow a candidate designed for another role
            o = force[w].rsplit('_', 1)[0]; src = CAST[o]['text']; f = f'{D}/{force[w]}.wav'
            r, e = json.load(open(f + '.json')), np.load(f + '.npy')
            near = max([J.cos(e[:192], t) for t in taken] or [0]); R = [(fit(c, r), f, r, e, near)]
        s, f, r, e, near = R[0]
        y, sr, text = clip(f, src, j)
        store(f'{OUT}/{w}.ogg', y, sr)
        if text == src: m = dict(r)   # only trimmed: the stored measurements hold
        else: m, e = worker.measure(j, y, sr, text)
        m.pop('words', None)
        meta[w] = {**m, 'text': text, 'pick': os.path.basename(f)[:-4], 'spk': [round(float(v), 4) for v in e[:192]]}
        print(f"{w}: {meta[w]['pick']} s{s:.2f} f0 {m['f0']} mos {m['mos']} near {near:.2f} {m['dur']}s", flush=True)
        json.dump(meta, open(mp, 'w'), separators=(',', ':'))


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'jobs': jobs(*args)
    elif cmd == 'collect': collect(*args)
    elif cmd == 'show': show(args[0].split(',') if args else list(CAST))
    elif cmd == 'pick': pick(args)
