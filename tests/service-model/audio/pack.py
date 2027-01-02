# Finishes the takes chosen by perform.py and packs one file per chapter.
# python pack.py <script.json> <queue> <assets/audio/v> <js/voices.js>
# Later phases in <queue>/out replace earlier takes of the same line.
import sys, os, json, subprocess, zlib, glob, re
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, soxr
from scipy.signal import butter, sosfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST, ALIAS, CHANNEL, MOODS, ACT
from direct import directions

SCRIPT, QUEUE, OUT, INDEX = sys.argv[1:5]
SR, KBPS = 24000, 32
os.makedirs(OUT, exist_ok=True)

def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def level(x):
    w = 480; n = len(x) // w
    if not n: return 1e-3
    e = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)); e = e[e > e.max() * 0.15]
    return float(np.sqrt((e ** 2).mean())) + 1e-9
def ir(sec, lo=200, hi=5000, pre=0.012, seed=1):
    r = np.random.default_rng(seed); n = int(SR * sec); t = np.arange(n) / SR
    h = filt(r.standard_normal(n), 'band', [lo, hi]) * np.exp(-t * 6.9 / sec); h[:int(pre * SR)] = 0
    return h / np.sqrt((h ** 2).sum())
ROOM, HALL, VAST, CAVE = ir(0.35), ir(1.3, seed=2), ir(2.4, 150, 4000, 0.03, 3), ir(0.8, 300, 3000, 0.02, 4)
def verb(x, h, wet):
    y = fftconvolve(x, h)[:len(x) + min(len(h), int(SR * 0.9))]
    o = np.zeros(len(y)); o[:len(x)] = x; o += y * wet
    f = min(len(y) - len(x), SR // 3)
    if f > 0: o[-f:] *= np.linspace(1, 0, f)
    return o
def comb(x, ms, g):
    d = int(SR * ms / 1000); y = x.copy(); y[d:] += x[:-d] * g; return y
def ring(x, f, mix): t = np.arange(len(x)) / SR; return x * (1 - mix) + x * np.sin(2 * np.pi * f * t) * mix
def shift(x, k):
    """Resample so pitch and formants move together; k < 1 is bigger and slower."""
    return soxr.resample(x, SR * k, SR)
def echo(x, ms, g, n=2):
    d = int(SR * ms / 1000); o = np.zeros(len(x) + d * n); o[:len(x)] = x
    for i in range(1, n + 1): o[d * i:d * i + len(x)] += x * g ** i
    return o
def shelf(x, f, g, kind='low'): return x + filt(x, kind, f) * g
def crackle(x, g, seed):
    r = np.random.default_rng(seed); n = np.zeros(len(x)); i = r.integers(0, len(x), max(1, len(x) // 1500)); n[i] = r.standard_normal(len(i))
    return x + filt(n, 'high', 1500) * g + filt(r.standard_normal(len(x)), 'band', [2000, 6000]) * g * 0.01
def wobble(x, hz, depth):
    i = np.arange(len(x)); return np.interp(i + np.sin(2 * np.pi * hz * i / SR) * depth * SR, i, x)
def comp(x, thr=0.2, ratio=3):
    env = filt(np.abs(x), 'low', 12); env = np.maximum(env, 1e-5)
    g = np.where(env > thr, (thr * (env / thr) ** (1 / ratio)) / env, 1.0); return x * g

# Machines get only a light colour, so the acting stays in front.
def finish(x, fx, seed):
    x = filt(x, 'high', 70); x = x / level(x) * 0.12
    if fx == 'narr': x = shelf(x, 180, 0.25); x = verb(x, ROOM, 0.05)
    elif fx == 'human': x = verb(x, ROOM, 0.07)
    elif fx == 'inner': x = shelf(x, 200, 0.35); x = filt(x, 'low', 7000); x = echo(x, 70, 0.08, 1)
    elif fx == 'valet': x = comb(x, 1.6, 0.12); x = verb(x, ROOM, 0.07)
    elif fx == 'bot': x = ring(comb(x, 3.2, 0.28), 70, 0.08); x = verb(x, ROOM, 0.07)
    elif fx == 'small': x = ring(comb(filt(x, 'high', 220), 2.2, 0.35), 110, 0.12)
    elif fx == 'heavy': x = shift(x, 0.93); x = ring(comb(shelf(x, 160, 0.5), 6, 0.3), 45, 0.12); x = verb(x, ROOM, 0.1)
    elif fx == 'war': x = np.tanh(comb(filt(x, 'high', 140), 4, 0.3) * 3) / 3; x = ring(x, 55, 0.12); x = verb(x, ROOM, 0.1)
    elif fx == 'worn': x = crackle(comb(filt(wobble(x, 5.5, 0.0004), 'band', [180, 6000]), 3.5, 0.25), 0.25, seed); x = verb(x, ROOM, 0.08)
    elif fx == 'japes': x = shift(x, 0.82); x = crackle(comb(wobble(x, 1.3, 0.004), 5, 0.3), 0.3, seed); x = verb(x, CAVE, 0.12)
    elif fx == 'toy': x = comb(filt(x, 'band', [200, 6500]), 2.5, 0.3)
    elif fx == 'sys': x = comb(filt(x, 'high', 120), 4.5, 0.18); x = verb(x, ROOM, 0.14)
    elif fx == 'pa': x = echo(filt(x, 'band', [220, 6000]), 110, 0.18, 2); x = verb(x, HALL, 0.12)
    elif fx == 'film': x = crackle(filt(wobble(x, 0.8, 0.0006), 'band', [250, 4500]), 0.3, seed); x = verb(x, ROOM, 0.15)
    elif fx == 'phone': x = np.tanh(filt(x, 'band', [350, 3200], 3) * 4) / 4
    elif fx == 'radio': x = crackle(np.tanh(filt(x, 'band', [300, 3800], 3) * 3) / 3, 0.3, seed)
    elif fx == 'signal': x = crackle(filt(x, 'band', [500, 3000], 3), 0.8, seed); x = verb(x, HALL, 0.3)
    elif fx == 'ghost': x = verb(echo(filt(x, 'high', 200), 90, 0.2, 2), HALL, 0.25)
    elif fx == 'hall': x = comb(x, 3.5, 0.15); x = verb(x, HALL, 0.16)
    elif fx == 'god': x = shelf(x, 150, 0.4); x = verb(comb(x, 11, 0.15), HALL, 0.2)
    elif fx == 'godfar': x = shelf(x, 150, 0.4); x = verb(comb(x, 11, 0.2), VAST, 0.28)
    elif fx == 'giant':
        x = shift(x, 0.86)
        x = shelf(x, 140, 0.7); x = np.tanh(comb(x, 9, 0.3) * 2.5) / 2.5; x = verb(x, HALL, 0.2)
    elif fx == 'crowd':
        o = np.zeros(int(len(x) * 1.15) + SR // 5)
        for k, d in ((1.0, 0), (0.92, 0.03), (1.07, 0.05), (0.96, 0.07)):
            y = shift(x, k); i = int(d * SR); o[i:i + len(y)] += y[:len(o) - i]
        x = verb(comb(o, 4, 0.3), HALL, 0.15)
    return x

def glitch(x, seed):
    r = np.random.default_rng(seed); x = x.copy(); n = int(SR * 0.06)
    for _ in range(2):
        if len(x) > n * 8:
            i = int(r.integers(n, len(x) - n * 3)); seg = x[i:i + n] * np.hanning(n); x[i + n:i + 2 * n] = x[i + n:i + 2 * n] * 0.4 + seg
    return x

def tighten(x, keep=1.0):
    """Trim the edges and shorten any silence inside a take that runs past `keep` seconds."""
    w = SR // 50; n = len(x) // w
    if n < 5: return x
    db = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 40, -60))[0]
    if not len(on): return x
    out, at, f = [], max(0, on[0] * w - SR // 20), SR // 50
    for i, j in zip(on[:-1], on[1:]):
        gap = (j - i - 1) / 50
        if gap <= keep: continue
        half = int((keep + (gap - keep) * 0.15) / 2 * SR)
        a, b = (i + 1) * w + half, j * w - half
        seg = x[at:a].copy(); seg[-f:] *= np.linspace(1, 0, f); out.append(seg)
        at = b; x = x.copy(); x[b:b + f] *= np.linspace(0, 1, f)
    out.append(x[at:min(len(x), (on[-1] + 1) * w + SR // 8)])
    return np.concatenate(out)

def limit(x, top=0.8):
    """Look-ahead peak limiter."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    w = SR // 100
    g = np.minimum(1, top / (np.abs(x) + 1e-9))
    g = uniform_filter1d(minimum_filter1d(g, 2 * w + 1), w)
    return np.clip(x * g, -top, top)

def one(j):
    a, sr = sf.read(j['f'], dtype='float32')
    x = soxr.resample(a, sr, SR).astype(np.float64)
    x = tighten(x, 1.3 if j['mood'] in ('sad', 'grief', 'grave', 'hesitant', 'tired') else 1.0)
    who, fx = ALIAS.get(j['cast'], (j['cast'], None)); fx = CHANNEL.get(j['who']) or fx or CAST[who]['fx']
    seed = zlib.crc32(j['key'].encode())
    x = finish(x, fx, seed)
    if j['mood'] == 'glitch': x = glitch(x, seed)
    x = comp(x / level(x) * 0.12)
    target = 0.16 * 10 ** (MOODS[j['mood']]['db'] * 0.7 / 20) * (0.9 if fx == 'inner' else 1)
    x = limit(x / level(x) * target)
    f = int(SR * 0.01); x[:f] *= np.linspace(0, 1, f); x[-f * 3:] *= np.linspace(1, 0, f * 3)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True).stdout
    return j['key'], mp3, int(len(x) / SR * 1000), ACT[j['mood']]

takes = {}
for d in sorted(glob.glob(QUEUE + '/out/*')):
    if 'cast' in os.path.basename(d): continue
    for f in os.listdir(d):
        if f.endswith('.flac'): takes[f[:-5]] = f'{d}/{f}'
D = directions()
index, total, count, missing = {}, 0, 0, 0
with ThreadPoolExecutor(4) as pool:
    for c in json.load(open(SCRIPT)):
        jobs = []
        for l in c['lines']:
            if not re.search('[A-Za-z]', l['text']): continue
            f = takes.get(f"{c['id']}_{l['key']}")
            if not f: missing += 1; continue
            jobs.append(dict(l, f=f, mood=D[(c['id'], l['key'])][0]))
        if not jobs: continue
        blob, ix = bytearray(), {}
        for key, mp3, ms, act in pool.map(one, jobs):
            ix[key] = [len(blob), len(mp3), ms, act]; blob += mp3; total += ms; count += 1
        open(f"{OUT}/{c['id']}.bin", 'wb').write(blob); index[c['id']] = {'l': ix}
with open(INDEX, 'w') as f:
    f.write('// Generated by tests/service-model/audio/pack.py: per chapter, line -> [byte offset, bytes, milliseconds, bearing].\nexport const VOICE = {\n')
    for k, v in index.items(): f.write(f'{k}: {json.dumps(v, separators=(",", ":"))},\n')
    f.write('};\n')
print(f'{count} lines, {total / 60000:.1f} minutes, {missing} missing')
