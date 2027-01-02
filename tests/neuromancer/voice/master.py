"""Master rendered takes and pack them per chapter.

python master.py <takes dir>   reads script.jsonl and <takes dir>/<id>.flac (or .wav)
"""
import json, os, sys, struct, subprocess, re, collections, statistics
from multiprocessing import Pool
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
OUT = os.environ.get('OUT', os.path.join(HERE, '../../../games/neuromancer/assets/voice'))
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
                        '-b:a', os.environ.get('BR', '48k'), '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True)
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
    open(path, 'wb').write(b'NMV1' + struct.pack('<I', len(h)) + h + b''.join(body))

TAILS = ('vast', 'head', 'mute', 'far', 'dream', 'pa', 'ghost', 'inner', 'matrix')

def gain_for(p, base):
    """Level offset in dB: the direction's intent plus a little of the take's own dynamics."""
    g = p.get('gain', 0.0); t = ' '.join(re.findall(r'\[[^\]]*\]|<[^>]*>', p['prompt'].lower()))
    lead = (re.match(r'\s*((?:\[[^\]]*\]|<[^>]*>|\s)*)', p['prompt'].lower()) or [''])[0]
    if re.search(r'whisper|barely audible', lead): g = min(g, -3.5)
    elif re.search(r'\[(shout|scream|roar|furious|yell)', t): g = max(g, 2.5)
    elif re.search(r'\[(soft|quiet|hush)', lead): g = min(g, -2)
    if p['voice'] == 'narr': g *= 0.6
    nat = (p.get('lvl', 0) - base.get(p['voice'], p.get('lvl', 0))) * 0.25
    return float(np.clip(g + np.clip(nat, -1.5, 1.5), -4.5, 3))

def find(d, i):
    for ext in ('.flac', '.wav'):
        if os.path.exists(f'{d}/{i}{ext}'): return f'{d}/{i}{ext}'
    raise FileNotFoundError(f'{d}/{i}')

def render(arg):
    line, d, base = arg; y, prev = np.zeros(0), None
    for p in line['parts']:
        kind = p.get('fx'); a = master(load(find(d, p['id'])), gain_for(p, base), kind)
        if len(y):
            at = max(0, len(y) - (SR // 2 if prev in TAILS else 0)) + int(0.3 * SR)
            z = np.zeros(max(len(y), at + len(a))); z[:len(y)] += y; z[at:at + len(a)] += a; y = z
        else: y = a
        prev = kind
    y = limit(y)
    return line, (encode(y), int(len(y) / SR * 1000))

def lines(): return [json.loads(l) for l in open(os.path.join(HERE, 'script.jsonl'))]

if __name__ == '__main__':
    d = sys.argv[1]; L = lines()
    for l in L:
        for p in l['parts']:
            meta = f"{d}/{p['id']}.json"
            if os.path.exists(meta): p['lvl'] = json.load(open(meta)).get('lvl', 0)
    lv = collections.defaultdict(list)
    for l in L:
        for p in l['parts']:
            if 'lvl' in p: lv[p['voice']].append(p['lvl'])
    base = {v: statistics.median(x) for v, x in lv.items()}
    with Pool() as pool: R = pool.map(render, [(l, d, base) for l in L], chunksize=4)
    os.makedirs(OUT, exist_ok=True); ch = collections.defaultdict(dict)
    for l, clip in R: ch[l['ch']][l['key']] = clip
    for n, clips in sorted(ch.items()): pack(f'{OUT}/{n:02d}.bin', clips)
    print(f"{len(R)} clips, {sum(c[1] for _, c in R) / 60000:.1f} minutes")
