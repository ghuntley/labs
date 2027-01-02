"""Chooses the best take of every line, masters it and packs one file per chapter.

  python pack.py QUEUE lines.json [cache dir]

Writes games/electric-sheep-fps/assets/voice/NN.bin (see core/voice.js) and report.json beside this script.
"""
import json, os, sys, struct, subprocess, re, collections, statistics
from multiprocessing import Pool
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
OUT = os.environ.get('OUT', os.path.join(HERE, '../../../games/electric-sheep-fps/assets/voice'))
rng = np.random.default_rng(7)

def sos(kind, f, o=2): return signal.butter(o, f, kind, fs=SR, output='sos')
def filt(a, kind, f, o=2): return signal.sosfilt(sos(kind, f, o), a)

def ir(sec, damp=4000, pre=0.01):
    n = int(sec * SR); t = np.arange(n) / SR
    h = np.random.default_rng(3).standard_normal(n) * np.exp(-6.9 * t / sec)
    h = filt(h, 'low', damp); h = np.concatenate([np.zeros(int(pre * SR)), h])
    return h / np.sqrt((h ** 2).sum())
IRS = {'room': ir(0.35, 5000, 0.008), 'hall': ir(1.6, 4500, 0.02), 'vast': ir(2.4, 3500, 0.03), 'pa': ir(1.1, 3500, 0.04)}
def verb(a, k, wet):
    h = IRS[k]; w = signal.fftconvolve(a, h)
    d = np.concatenate([a, np.zeros(len(w) - len(a))])
    return d + wet * w
def delay(a, ms, g):
    n = int(ms * SR / 1000); return a + g * np.concatenate([np.zeros(n), a[:-n]])
def chorus(a, depth=0.004, rate=0.7, base=0.012, mix=0.5):
    n = np.arange(len(a)); d = (base + depth * np.sin(2 * np.pi * rate * n / SR)) * SR
    return (1 - mix) * a + mix * np.interp(n - d, n, a, left=0)
def sat(a, k=2.0): return np.tanh(a * k) / np.tanh(k)

def fx(a, kind):
    if not kind: return a
    a = a / (np.abs(a).max() + 1e-9) * 0.5
    if kind == 'phone': return sat(filt(a, 'band', [320, 3400], 3), 1.8)
    if kind == 'intercom': return verb(sat(filt(a, 'band', [400, 3200], 2), 2.2), 'room', 0.12)
    if kind == 'link': return delay(filt(a, 'band', [220, 5000], 2), 7, 0.25)
    if kind == 'static':
        b = sat(filt(a, 'band', [350, 3200], 3), 2.5); n = filt(rng.standard_normal(len(a)), 'band', [800, 4000]) * 0.012
        return b + n
    if kind == 'radio':
        b = sat(filt(a, 'band', [400, 2800], 3), 3); n = filt(rng.standard_normal(len(a)), 'band', [600, 3500]) * 0.02
        return b + n
    if kind == 'ghost':
        b = sat(filt(a, 'band', [450, 2600], 3), 3); n = filt(rng.standard_normal(len(a)), 'band', [500, 3500]) * 0.035
        return verb(b + n, 'hall', 0.25)
    if kind == 'tv': return verb(filt(a, 'band', [180, 6000], 2), 'room', 0.15)
    if kind == 'screen': return delay(filt(a, 'band', [160, 7000], 2), 5, 0.2)
    if kind == 'construct': return delay(delay(filt(a, 'high', 110), 4.5, 0.28), 11, 0.12)
    if kind == 'chip': return delay(delay(filt(a, 'band', [200, 6500], 2), 3, 0.4), 6, 0.25)
    if kind == 'lock': return delay(sat(filt(a, 'band', [350, 4000], 2), 2), 2.5, 0.5)
    if kind == 'mute':
        b = filt(a, 'band', [250, 4500], 2); t = np.arange(len(a)) / SR
        b = 0.8 * b + 0.2 * b * np.sin(2 * np.pi * 70 * t)
        return verb(chorus(delay(b, 9, 0.4), 0.005, 1.3), 'hall', 0.2)
    if kind == 'head': return verb(chorus(filt(a, 'high', 180), 0.003, 4.5, 0.008, 0.35), 'hall', 0.3)
    if kind == 'vast': return verb(chorus(a, 0.002, 0.4, 0.015, 0.25), 'vast', 0.22)
    if kind == 'pa': return verb(filt(a, 'band', [150, 7000]), 'pa', 0.3)
    if kind == 'far': return verb(filt(a, 'low', 3500), 'hall', 0.35)
    if kind == 'door': return verb(filt(a, 'low', 900, 2), 'room', 0.2)
    if kind == 'fused':
        b = chorus(chorus(delay(a, 31, 0.35), 0.006, 0.9, 0.02, 0.5), 0.008, 0.53, 0.045, 0.4)
        return verb(delay(b, 140, 0.15), 'vast', 0.3)
    if kind == 'inner': return verb(a, 'hall', 0.14)
    if kind == 'dream': return verb(a, 'vast', 0.18)
    if kind == 'matrix': return verb(delay(a, 13, 0.15), 'hall', 0.12)
    raise ValueError(kind)

def frames(a, n=441):
    m = len(a) // n; return 20 * np.log10(np.sqrt((a[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9)

def tidy(a, maxgap=1.1, keep=0.8):
    """Trim the ends and shorten dead air inside a take."""
    a = filt(a, 'high', 70)
    db = frames(a); thr = max(np.percentile(db, 95) - 38, -60)
    act = db > thr; idx = np.where(act)[0]
    if not len(idx): return a
    s, e = max(0, idx[0] - 6), min(len(db), idx[-1] + 18)
    out, i, last = [], s, s
    n = 441
    while i < e:
        if not act[i]:
            j = i
            while j < e and not act[j]: j += 1
            if (j - i) / 100 > maxgap and j < e:
                h = int(keep * 50)
                out.append(a[last * n:(i + h) * n]); last = j - h
            i = j
        else: i += 1
    out.append(a[last * n:e * n])
    y = out[0]
    for seg in out[1:]:
        f = min(441, len(y), len(seg)); r = np.linspace(0, 1, f)
        y = np.concatenate([y[:-f], y[-f:] * (1 - r) + seg[:f] * r, seg[f:]])
    y = y.copy(); f = min(220, len(y) // 4); y[:f] *= np.linspace(0, 1, f); f = min(1300, len(y) // 4); y[-f:] *= np.linspace(1, 0, f)
    return y

meter = pyln.Meter(SR)
def loud(a):
    b = a if len(a) > SR // 2 else np.tile(a, int(SR / max(len(a), 1)) + 1)
    l = meter.integrated_loudness(b)
    return l if np.isfinite(l) else -30

def comp(a, thr=-20, ratio=2.5):
    """Gentle RMS compressor."""
    env = np.sqrt(signal.lfilter([0.002], [1, -0.998], a ** 2) + 1e-12)
    db = 20 * np.log10(env); over = np.maximum(0, db - thr)
    g = -over * (1 - 1 / ratio)
    g = signal.lfilter([0.001], [1, -0.999], g)
    return a * 10 ** (g / 20)

def limit(a, ceil=0.89):
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = maximum_filter1d(np.abs(a), 441); g = np.minimum(1, ceil / (pk + 1e-9))
    g = uniform_filter1d(g, 441); g = np.minimum(g, ceil / (np.abs(a) + 1e-9))
    return a * g

def master(a, gain=0.0, kind=None):
    a = tidy(a)
    a = a * 10 ** ((-20 - loud(a)) / 20)
    a = comp(a)
    # a touch of presence
    a = a + 0.18 * filt(a, 'band', [2500, 6000], 1)
    if kind:
        a = fx(a, kind)
        db = frames(a); idx = np.where(db > db.max() - 50)[0]; a = a[:(idx[-1] + 1) * 441].copy()
        f = min(2205, len(a) // 4); a[-f:] *= np.linspace(1, 0, f)
    a = a * 10 ** ((-18 + gain - loud(a)) / 20)
    return limit(a)

def encode(a):
    pcm = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame',
                        '-b:a', os.environ.get('BR', '40k'), '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True)
    return r.stdout

def load(p):
    a, sr = sf.read(p, dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    if sr != SR: a = signal.resample_poly(a, SR, sr)
    return a

def pack(path, clips):
    head, off, body = {}, 0, []
    for k, (b, ms) in clips.items(): head[k] = [off, len(b), ms]; off += len(b); body.append(b)
    h = json.dumps(head, separators=(',', ':')).encode()
    open(path, 'wb').write(b'ESV1' + struct.pack('<I', len(h)) + h + b''.join(body))


import glob, io, zipfile

def treatment(l):
    who, note, ch = l['who'], l['note'].lower(), l['ch']
    if who == 'voices': return 'fused'
    if who == 'mercer': return 'vast'
    if l['mode'] == 'inner': return 'inner'
    if l['mode'] == 'wire':
        if 'door' in note or 'kitchen' in note or 'muffled' in note: return 'door'
        if 'distant' in note: return 'far'
        if who in ('buster', 'amanda', 'announcer', 'klugman', 'param'): return 'tv'
        if who in ('operator', 'scruggs') or 'radio' in note or ch in (0, 1): return 'radio'
        if 'speaker' in note or 'intercom' in note or ch in (5, 19): return 'pa'
        return 'screen' if who in ('rachael', 'iran', 'pilsen') else 'phone'
    return None

def read(p):
    with zipfile.ZipFile(p) as z:
        m = json.loads(z.read('meta.json')); x, sr = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float64')
    return m, x

def drift(job, t):
    """A take that passed but strays far from the speaker's own pitch, or sounds rough."""
    if job.get('whis') or job.get('words', 9) < 2: return False
    d = t.get('dst') or 0
    return d > 12.5 or d < -10 or (d > 10 and t.get('sim', 1) < 0.4) or (t.get('mos', 4) < 2.6 and job.get('words', 9) > 3)

def rank(job, t): return (t['ok'] and not drift(job, t), t['ok'], t['score'])
def best(takes, job={}): return max(range(len(takes)), key=lambda i: rank(job, takes[i]))

def render(arg):
    l, src, job, cache, pick = arg
    out = f"{cache}/{l['id']}.mp3"
    stamp = f"{src}:{os.path.getmtime(src)}:{pick}:{treatment(l)}:2"
    if os.path.exists(out + '.json'):
        c = json.load(open(out + '.json'))
        if c['stamp'] == stamp: return l, open(out, 'rb').read(), c
    m, x = read(src); i = pick if pick is not None else best(m['takes'], job); t = m['takes'][i]
    a = x[t['at']:t['at'] + t['n']]
    g = float(np.clip(job.get('db', 0) * (0.6 if l['who'] == 'n' else 1), -4, 3))
    if t.get('w1') and t['dur'] - t['w1'] > 3 and '{' not in l['say'][-12:]: a = a[:int((t['w1'] + 2.2) * SR)]
    y = master(a, g, treatment(l))
    b = encode(y); c = {'stamp': stamp, 'ms': int(len(y) / SR * 1000), 'ok': t['ok'], 'why': t['why'], 'takes': len(m['takes']), 'feel': t.get('feel', 0), 'mos': t.get('mos', 0), 'sim': t.get('sim', 0), 'cer': t.get('cer', 0), 'score': t['score']}
    open(out, 'wb').write(b); json.dump(c, open(out + '.json', 'w'))
    return l, b, c

def candidates(q):
    """id -> (zip, job), preferring a later retake when it scores better."""
    found = {}
    for f in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(f)[:-5]
        for j in json.load(open(f)):
            if j.get('kind') == 'cast': continue
            p = f"{q}/out/{ph}/{j['id']}.zip"
            if not os.path.exists(p): continue
            with zipfile.ZipFile(p) as z: T = json.loads(z.read('meta.json'))['takes']
            t = T[best(T, j)]; k = rank(j, t); k = (k[0], k[1], k[2] + j.get('bonus', 0))
            if j['id'] not in found or k > found[j['id']][2]: found[j['id']] = (p, j, k)
    return found

if __name__ == '__main__':
    q, L = sys.argv[1], json.load(open(sys.argv[2])); cache = sys.argv[3] if len(sys.argv) > 3 else '/tmp/electric-sheep-voices'
    os.makedirs(cache, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    picks = json.load(open(f'{q}/picks.json')) if os.path.exists(f'{q}/picks.json') else {}
    C = candidates(q)
    with Pool(int(os.environ.get('J', 4))) as pool: R = pool.map(render, [(l, C[l['id']][0], C[l['id']][1], cache, picks.get(l['id'])) for l in L if l['id'] in C], chunksize=4)
    ch = collections.defaultdict(dict)
    for l, b, c in R: ch[l['ch']][l['id']] = (b, c['ms'])
    for n, clips in sorted(ch.items()): pack(f'{OUT}/{n:02d}.bin', clips)
    S = [c for _, _, c in R]; med = lambda k: round(statistics.median(c[k] for c in S), 2) if S else 0
    rep = {'lines': len(L), 'voiced': len(R), 'minutes': round(sum(c['ms'] for c in S) / 60000, 1), 'megabytes': round(sum(len(b) for _, b, _ in R) / 1e6, 1),
           'passed': sum(c['ok'] for c in S), 'takes': sum(c['takes'] for c in S), 'medianMos': med('mos'), 'medianSimilarity': med('sim'), 'medianFeeling': med('feel'), 'medianCer': med('cer'),
           'voices': len({C[l['id']][1]['voice'] for l, _, _ in R}), 'weak': {l['id']: c['why'] for l, _, c in R if not c['ok']}}
    json.dump(rep, open(os.path.join(HERE, 'report.json'), 'w'), indent=1)
    print({k: v for k, v in rep.items() if k != 'weak'}, len(rep['weak']), 'weak')
