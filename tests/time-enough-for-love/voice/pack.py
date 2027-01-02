"""Masters the chosen takes and packs them per chapter for games/time-enough-for-love/js/audio.js.
  python pack.py lines.json TAKES_DIR [chapter...]
TAKES_DIR holds <id>.flac. Each line becomes a small mono MP3 inside assets/voice/cNN.bin;
js/voices.js maps chapter -> id -> [offset, bytes, seconds]."""
import io, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

from direct import book

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/time-enough-for-love'))
OUT = f'{GAME}/assets/voice'
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
SR, KBPS = 24000, 32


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


def shift(x, semis, formant=False):
    b = io.BytesIO(); sf.write(b, x.astype(np.float32), SR, format='WAV', subtype='FLOAT')
    af = f"rubberband=pitch={2 ** (semis / 12):.4f}:formant={'preserved' if formant else 'shifted'}"
    o = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-af', af, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], input=b.getvalue(), capture_output=True, check=True).stdout
    y = np.frombuffer(o, np.float32).astype(np.float64)
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]


def echo(x, ms, g):
    d = int(SR * ms / 1000); return x + np.concatenate([np.zeros(d), x[:-d]]) * g if len(x) > d else x


def colour(x, l):
    """A little space for thoughts, memories and the voices that have no body."""
    who, fx = l['w'], l['fx']
    if fx == 'mind': return room(x + 0.25 * filt(x, 220, 'low'), 0.35, 0.10, 3500, 0.03)
    if fx == 'radio': return room(filt(filt(x, 250), 4500, 'low'), 1.8, 0.3, 4000, 0.03)
    if who == 'gray': return room(echo(x * 0.85 + shift(x, -3, True) * 0.35, 90, 0.15), 2.5, 0.3, 3500, 0.03)
    if who in ('minerva', 'athene'): return room(echo(x, 18, 0.12), 0.7, 0.12, 6000, 0.015)
    if who == 'buck': return x + 0.3 * filt(x, 200, 'low')
    if who == 'crowd': return room(x, 0.8, 0.12, 4000)
    return x


def master(path, l):
    x, sr = sf.read(path, dtype='float64')
    if x.ndim > 1: x = x.mean(1)
    if sr != SR:
        from math import gcd
        g = gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    m = MOODS[l['m']]
    x = tighten(filt(x, 70), 1.1 if l['m'] in ('grief', 'sad', 'solemn', 'dread', 'weary') else 0.8)
    target = -19 + m['gain'] - (1.5 if l['fx'] else 0)
    x = compress(level(x, -19)); x = colour(x, l); x = level(x, target)
    peak = np.abs(x).max()
    if peak > 0.89: x = np.tanh(x / 0.95 * 1.0) * 0.95 if peak < 1.6 else x * (0.95 / peak)
    return x


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def one(args):
    src, l = args; p = os.path.join(src, l['v'] + '.flac')
    if not os.path.exists(p): return l['v'], None
    x = master(p, l)
    return l['v'], (encode(x), round(len(x) / SR, 2))


if __name__ == '__main__':
    B, src = book(sys.argv[1]), sys.argv[2]; os.makedirs(OUT, exist_ok=True)
    table_path = f'{GAME}/js/voices.js'
    table = json.loads(open(table_path).read().split('=', 1)[1].strip().rstrip(';'))
    total = size = count = 0; missing = []
    with ThreadPoolExecutor(4) as pool:
        for c in sys.argv[3:] or sorted(B, key=int):
            index, blob, name = {}, bytearray(), f'c{int(c):02d}'
            for v, r in pool.map(one, [(src, l) for l in B[c]]):
                if not r: missing.append(v); continue
                data, dur = r; index[v] = [len(blob), len(data), dur]; blob += data; total += dur; count += 1
            if not index: continue
            open(f'{OUT}/{name}.bin', 'wb').write(blob); table[name] = index
            size += len(blob); print(f'chapter {c}: {len(index)} lines, {len(blob) / 1e6:.2f} MB', flush=True)
    open(table_path, 'w').write('// Written by tests/time-enough-for-love/voice/pack.py: [offset, bytes, seconds] of each line in assets/voice/cNN.bin\nexport const VOICES = ' + json.dumps(dict(sorted(table.items())), separators=(',', ':')) + ';\n')
    print(f'{count} lines, {total / 60:.1f} minutes, {size / 1e6:.1f} MB. Missing: {len(missing)}')
