"""Masters the chosen takes and packs them per episode for games/feed/js/audio.js.
  python pack.py lines.json TAKES_DIR [CACHE_DIR]
TAKES_DIR holds <id>.flac. Each line becomes a small mono MP3 inside assets/voice/cNN.bin;
js/voices.js maps id -> [offset, bytes, seconds]."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/feed')); OUT = f'{GAME}/assets/voice'
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
SR, KBPS = 24000, int(os.environ.get('KBPS', 40))


def filt(x, f, kind='high'): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x)


def frames(x, n):
    k = len(x) // n
    return np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) if k else np.zeros(1)


def tighten(x, longest=0.85):
    """Trim the ends and shorten any pause that drags."""
    n = SR // 100; e = frames(x, n); db = 20 * np.log10(e + 1e-9)
    on = np.where(db > max(db.max() - 40, -58))[0]
    if len(on) < 2: return x
    cuts, keep = np.where(np.diff(on) > longest * 100)[0], []
    start = max(0, on[0] - 6) * n; half = int(longest * 50)
    for c in cuts:
        keep.append(x[start:(on[c] + half) * n]); start = (on[c + 1] - half) * n
    keep.append(x[start:min(len(x), (on[-1] + 16) * n)])
    f = int(0.01 * SR); out = keep[0]
    for k in keep[1:]:
        r = np.linspace(0, 1, f); out = np.concatenate([out[:-f], out[-f:] * (1 - r) + k[:f] * r, k[f:]])
    out = out.copy(); a, b = min(len(out), int(0.012 * SR)), min(len(out), int(0.05 * SR))
    out[:a] *= np.linspace(0, 1, a); out[-b:] *= np.linspace(1, 0, b)
    return out


def level(x, target):
    e = frames(x, SR // 50); act = e[e > e.max() * 0.1]
    return x * (10 ** (target / 20) / (np.sqrt((act ** 2).mean()) + 1e-9))


def compress(x, thr=-20, ratio=2.5):
    n = SR // 200; e = frames(x, n); db = 20 * np.log10(e + 1e-9)
    g = -np.maximum(0, db - thr) * (1 - 1 / ratio); s = np.zeros_like(g); v = 0.0
    for i, t in enumerate(g): v += (t - v) * (0.5 if t < v else 0.04); s[i] = v
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(len(s)) * n + n / 2, s) / 20)


_ir = {}
def room(x, sec, wet, tone=5000, pre=0.012):
    k = (sec, tone)
    if k not in _ir:
        r = np.random.default_rng(7); t = np.arange(int(SR * sec)) / SR
        ir = filt(r.standard_normal(len(t)), tone, 'low') * np.exp(-t * 6.9 / sec); ir[:int(SR * pre)] = 0
        _ir[k] = ir / np.sqrt((ir ** 2).sum())
    y = np.concatenate([x, np.zeros(int(SR * min(sec, 1.2) * 0.7))])
    w = fftconvolve(y, _ir[k])[:len(y)]; y = y + w * wet
    f = int(SR * 0.15); y[-f:] *= np.linspace(1, 0, f)
    return y


def echo(x, ms, g):
    d = int(SR * ms / 1000); return x + np.concatenate([np.zeros(d), x[:-d]]) * g if len(x) > d else x


def colour(x, l):
    """Each channel of the feed has its own small signature."""
    who, fx = l['w'], l['fx']
    if who == 'nudge': return room(echo(x + 0.2 * filt(x, 220, 'low'), 90, 0.18), 1.8, 0.25, 4000, 0.03)
    if who == 'old': return filt(filt(x, 220), 3800, 'low') * 1.2
    if who == 'nina': return room(echo(x + 0.2 * filt(x, [3000, 7000], 'band'), 9, 0.25), 0.3, 0.08, 6000)
    if fx == 'chat':  # heard inside the head: close, with a faint shimmer
        return room(echo(x + 0.2 * filt(x, 220, 'low'), 60, 0.12), 0.5, 0.12, 5000, 0.03)
    if fx == 'mem': return room(echo(filt(x, 120), 140, 0.14), 1.4, 0.2, 3500, 0.03)
    if fx == 'feed':  # broadcast polish
        x = compress(level(filt(x, 110) + 0.3 * filt(x, [2500, 6500], 'band'), -19), -24, 4)
        return room(x, 0.25, 0.07, 6000)
    if fx == 'n': return x + 0.12 * filt(x, 200, 'low')
    return x


def master(path, l):
    x, sr = sf.read(path, dtype='float64')
    if x.ndim > 1: x = x.mean(1)
    if sr != SR:
        from math import gcd
        g = gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    m = MOODS[l['m']]
    x = tighten(filt(x, 70), 1.1 if l['m'] in ('grief', 'sad', 'grave', 'dread', 'weary', 'hurt') else 0.8)
    target = -19 + m['gain']
    x = compress(level(x, -19)); x = colour(x, l); x = level(x, target)
    peak = np.abs(x).max()
    if peak > 0.89: x = np.tanh(x / 0.95 * 1.0) * 0.95 if peak < 1.6 else x * (0.95 / peak)
    return x


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def one(args):
    src, cache, l = args; p = os.path.join(src, l['v'] + '.flac')
    if not os.path.exists(p): return l['v'], None
    c = os.path.join(cache, l['v'] + '.mp3')
    if not os.path.exists(c + '.d') or os.path.getmtime(c) < os.path.getmtime(p):
        x = master(p, l); open(c, 'wb').write(encode(x)); open(c + '.d', 'w').write(str(round(len(x) / SR, 2)))
    return l['v'], (open(c, 'rb').read(), float(open(c + '.d').read()))


if __name__ == '__main__':
    book, src = json.load(open(sys.argv[1])), sys.argv[2]; cache = sys.argv[3] if len(sys.argv) > 3 else src.rstrip('/') + '-mp3'
    os.makedirs(OUT, exist_ok=True); os.makedirs(cache, exist_ok=True)
    total = size = count = missing = 0; index = {}
    with ThreadPoolExecutor(4) as pool:
        for c in sorted(book, key=int):
            f = f'c{int(c):02d}'; tab, blob = {}, bytearray()
            for v, r in pool.map(one, [(src, cache, l) for l in book[c]]):
                if not r: missing += 1; continue
                data, dur = r; tab[v] = [len(blob), len(data), dur]; blob += data; total += dur; count += 1
            if tab: open(f'{OUT}/{f}.bin', 'wb').write(blob); index[f] = tab
            size += len(blob)
    open(f'{GAME}/js/voices.js', 'w').write('// Written by tests/feed/voice/pack.py: [offset, bytes, seconds] of each line in assets/voice/cNN.bin\nexport const VOICES = ' + json.dumps(index, separators=(',', ':')) + ';\n')
    print(f'{count} lines, {total / 60:.1f} minutes, {size / 1e6:.1f} MB. Missing: {missing}')
