"""Master chosen takes and pack them per chapter (adapted from the Neuromancer mastering in this repository).
python master.py lines.json TAKEDIR   (needs numpy, scipy, soundfile, pyloudnorm, ffmpeg)"""
import json, os, sys, struct, subprocess, zlib, collections, statistics
from multiprocessing import Pool
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
OUT = os.environ.get('OUT', os.path.join(HERE, '../../../games/hammers-slammers/assets/voice'))

def sos(kind, f, o=2): return signal.butter(o, f, kind, fs=SR, output='sos')
def filt(a, kind, f, o=2): return signal.sosfilt(sos(kind, f, o), a)

def ir(sec, damp=4000, pre=0.01):
    n = int(sec * SR); t = np.arange(n) / SR
    h = np.random.default_rng(3).standard_normal(n) * np.exp(-6.9 * t / sec)
    h = filt(h, 'low', damp); h = np.concatenate([np.zeros(int(pre * SR)), h])
    return h / np.sqrt((h ** 2).sum())
IRS = {'hull': ir(0.18, 3500, 0.004), 'room': ir(0.4, 5000, 0.008)}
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

def fx(a, kind, seed=0):
    a = a / (np.abs(a).max() + 1e-9) * 0.5
    if kind == 'radio':  # regiment net: band-limited and lightly driven, kept intelligible
        b = sat(filt(a, 'band', [280, 4200], 2), 2.2)
        b = b + 0.5 * filt(b, 'band', [1400, 2600], 1)
        b = 0.85 * b + 0.15 * a
        r = np.random.default_rng(seed); pre, post = int(.07 * SR), int(.12 * SR)
        y = np.concatenate([np.zeros(pre), b, np.zeros(post)])
        n = filt(r.standard_normal(len(y)), 'band', [700, 4000]) * 0.006
        n[:pre] *= 5; n[-post:] *= 6 * np.linspace(1, 0, post)
        return y + n
    if kind == 'ai':  # the tank's own mind
        b = filt(a, 'high', 140)
        return chorus(delay(delay(b, 5.5, 0.3), 11, 0.12), 0.0015, 0.9, 0.01, 0.3)
    if kind == 'hull': return verb(a, 'hull', 0.1)
    if kind == 'room': return verb(a, 'room', 0.07)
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

def master(a, gain=0.0, kind=None, seed=0):
    a = tidy(a)
    a = a * 10 ** ((-20 - loud(a)) / 20)
    a = comp(a)
    # a touch of presence
    a = a + 0.18 * filt(a, 'band', [2500, 6000], 1)
    if kind:
        a = fx(a, kind, seed)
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
    open(path, 'wb').write(b'HSV1' + struct.pack('<I', len(h)) + h + b''.join(body))

GAIN = {'anger': 2, 'alarm': 2, 'fear': 1.5, 'triumph': 1.5, 'excite': 1.5, 'urgent': 1, 'command': 1, 'pain': 1,
        'tender': -2, 'grief': -1.5, 'weary': -1, 'sad': -1, 'dread': -1, 'menace': -1, 'think': -.5}
CREW = {'rook', 'drummond'}

def gain_for(l, k, base):
    g = GAIN.get(l['mood'], 0) * (.5 if l['voice'] == 'narr' else 1)
    if 'whisper' in (l.get('dir') or ''): g = -3.5
    nat = (k.get('lvl', 0) - base.get(l['voice'], k.get('lvl', 0))) * .25
    return float(np.clip(g + np.clip(nat, -1.5, 1.5), -4, 3))

def kind_for(l):
    if l['fx']: return l['fx']
    if l['voice'] == 'narr': return None
    return 'hull' if l['voice'] in CREW else 'room'

def render(arg):
    l, d, g = arg
    y = master(load(f"{d}/{l['key']}.flac"), g, kind_for(l), zlib.crc32(l['key'].encode()))
    return l, (encode(y), int(len(y) / SR * 1000))

if __name__ == '__main__':
    L, d = json.load(open(sys.argv[1])), sys.argv[2]
    best = json.load(open(f'{d}/best.json'))
    todo = [l for l in L if l['key'] in best]
    if len(todo) < len(L) and not os.environ.get('PARTIAL'): sys.exit(f'{len(L) - len(todo)} lines have no take')
    lv = collections.defaultdict(list)
    for l in todo: lv[l['voice']].append(best[l['key']].get('lvl', 0))
    base = {v: statistics.median(x) for v, x in lv.items()}
    with Pool(int(os.environ.get('JOBS', 4))) as pool: R = pool.map(render, [(l, d, gain_for(l, best[l['key']], base)) for l in todo], chunksize=4)
    os.makedirs(OUT, exist_ok=True); ch = collections.defaultdict(dict)
    for l, clip in R: ch[l['ch']][l['key']] = clip
    for n, clips in ch.items(): pack(f'{OUT}/{n}.bin', clips)
    print(f"{len(R)} clips in {len(ch)} packs, {sum(c[1] for _, c in R) / 60000:.1f} minutes")
