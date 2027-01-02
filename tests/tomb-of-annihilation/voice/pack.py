"""Chooses the best take of each line from the render queue, masters it and packs one file per chapter
for games/tomb-of-annihilation/js/voice.js.
  python pack.py lines.json QUEUE [chapter...]
QUEUE/done/*.tar hold log.jsonl and <id>.<take>.flac. Each line becomes a small mono MP3 inside
assets/voice/<chapter>.bin; <chapter>.json maps id -> [offset, bytes, seconds, loudness envelope]."""
import glob, io, json, os, subprocess, sys, tarfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/tomb-of-annihilation/assets/voice'))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
SR, HZ, KBPS = 24000, 25, 32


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


def colour(x, who):
    """A little space and weight for the voices that are not human."""
    fx = CAST[who].get('fx')
    if fx == 'spirit': return room(echo(x + 0.12 * shift(x, 12, True), 90, 0.12), 1.6, 0.2, 6000, 0.025)
    if fx == 'lich': return room(x * 0.9 + shift(x, -5, True) * 0.3 + shift(x, -12, True) * 0.18, 2.2, 0.24, 3500, 0.03)
    if fx == 'giant': return room(shift(x, -2.5) * 0.95 + 0.3 * filt(x, 200, 'low'), 1.2, 0.16, 3000, 0.02)
    if fx == 'big': return room(x + 0.3 * filt(x, 220, 'low') + 0.15 * shift(x, -12, True), 1.6, 0.2, 3500, 0.025)
    if fx == 'small': return shift(x, 1.5)
    if fx == 'croak':
        t = np.arange(len(x)) / SR; return x * (0.88 + 0.12 * np.sin(2 * np.pi * 38 * t))
    if fx == 'hag': return room(echo(x, 23, 0.18) + 0.12 * shift(x, -4, True), 0.8, 0.12, 4000)
    if fx == 'hall': return room(x, 1.8, 0.18, 5000, 0.025)
    return x


def master(path, l):
    x, sr = sf.read(path, dtype='float64')
    if x.ndim > 1: x = x.mean(1)
    if sr != SR:
        from math import gcd
        g = gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    m = MOODS[l['m']]
    x = tighten(filt(x, 70), 1.1 if l['m'] in ('grief', 'sad', 'solemn', 'dread', 'weary') else 0.8)
    target = -19 + m.get('gain', 0)
    x = compress(level(x, -19)); x = colour(x, l['w']); x = level(x, target)
    peak = np.abs(x).max()
    if peak > 0.89: x = np.tanh(x / 0.95 * 1.0) * 0.95 if peak < 1.6 else x * (0.95 / peak)
    return x


def envelope(x):
    e = frames(x, SR // HZ); e = np.clip(e / (np.percentile(e, 95) + 1e-6), 0, 1) ** 0.8
    return ''.join(chr(97 + int(round(v * 25))) for v in e)


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def gather(q):
    """id -> (rank, audio bytes, take) for the best stored take."""
    best = {}
    for f in sorted(glob.glob(f'{q}/done/*.tar')):
        with tarfile.open(f) as t:
            names = set(t.getnames()); b = os.path.basename(f).split('.')[0]
            for row in list(t.extractfile(f'{b}/log.jsonl'))[1:]:
                r = json.loads(row)
                for k in r['takes']:
                    n = f"{b}/{r['id']}.{k['i']}.flac"
                    if n not in names: continue
                    rank = (bool(k['ok']), k['score'])
                    if r['id'] not in best or rank > best[r['id']][0]: best[r['id']] = (rank, t.extractfile(n).read(), k)
    return best


def one(args):
    best, l = args
    if l['v'] not in best: return l['v'], None
    x = master(io.BytesIO(best[l['v']][1]), l)
    return l['v'], (encode(x), round(len(x) / SR, 2), envelope(x))


if __name__ == '__main__':
    book, best = json.load(open(sys.argv[1])), gather(sys.argv[2]); os.makedirs(OUT, exist_ok=True)
    total = size = count = 0; missing = []
    with ThreadPoolExecutor(4) as pool:
        for c in sys.argv[3:] or list(book):
            index, blob = {}, bytearray()
            for v, r in pool.map(one, [(best, l) for l in book[c]]):
                if not r: missing.append(v); continue
                data, dur, env = r; index[v] = [len(blob), len(data), dur, env]; blob += data; total += dur; count += 1
            open(f'{OUT}/{c}.bin', 'wb').write(blob); json.dump(index, open(f'{OUT}/{c}.json', 'w'), separators=(',', ':'))
            size += len(blob); print(f'{c}: {len(index)} lines, {len(blob) / 1e6:.2f} MB', flush=True)
    weak = [(v, k['why'], k.get('acc')) for v, (_, _, k) in best.items() if not k['ok']]
    print('below the bar:', len(weak), weak[:20])
    print(f'{count} lines, {total / 60:.1f} minutes, {size / 1e6:.1f} MB. Missing: {len(missing)}')
