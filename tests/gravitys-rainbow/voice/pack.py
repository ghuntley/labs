"""Masters the chosen takes and packs them per chapter for games/gravitys-rainbow/js/app/voice.js.
  python pack.py lines.json TAKES_DIR [chapter...]
TAKES_DIR holds <id>.flac. Each line becomes a small mono MP3 inside assets/voice/chN.bin;
js/story/vN.js maps id -> [offset, bytes, seconds, loudness envelope]. lines.jsonl lists every line."""
import io, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/gravitys-rainbow/assets/voice'))
IDX = os.path.normpath(os.path.join(HERE, '../../../games/gravitys-rainbow/js/story'))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
SR, HZ, KBPS = 24000, 25, 40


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


def band(x, lo, hi): return filt(filt(x, lo), hi, 'low')


def colour(x, l):
    """Where the voice comes from: a telephone, a radio, a tunnel, a hall, the other side."""
    fx = l.get('fx')
    if MOODS[l['m']].get('sing'): return room(x, 1.8 if l['m'] == 'hymn' else 0.9, 0.22 if l['m'] == 'hymn' else 0.12, 4500, 0.02)
    if fx == 'ghost': return room(echo(echo(band(x, 140, 5000), 140, 0.3), 230, 0.2), 2.6, 0.4, 3000, 0.04)
    if fx == 'hall': return room(x, 1.6, 0.16, 4000, 0.03)
    if fx == 'tunnel': return room(echo(x, 110, 0.14), 1.3, 0.16, 3000, 0.025)
    if fx == 'phone': return 0.75 * np.tanh(band(x, 280, 3600) * 2.2) + 0.25 * x  # kept gentle so feeling carries
    if fx == 'tv': return room(0.8 * band(x, 220, 4500) + 0.2 * x, 0.4, 0.12, 4000)
    if fx == 'radio':
        y = np.tanh(band(x, 350, 3200) * 3) * 0.8 + 0.2 * x
        return y + band(np.random.default_rng(3).standard_normal(len(y)), 800, 3000) * 0.004
    if fx == 'memory': return room(echo(x, 180, 0.18), 2.0, 0.3, 3500, 0.03)
    if fx == 'muffled': return room(filt(x, 1100, 'low'), 0.5, 0.2, 2000)
    if fx == 'letter': return room(x, 0.6, 0.1, 4000, 0.02)
    if l['w'] == 'N': return x + 0.12 * filt(x, 200, 'low')
    return room(x, 0.3, 0.05, 5000)


def master(path, l):
    x, sr = sf.read(path, dtype='float64')
    if x.ndim > 1: x = x.mean(1)
    if sr != SR:
        from math import gcd
        g = gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    m = MOODS[l['m']]
    x = tighten(filt(x, 70), 1.4 if m.get('sing') else 1.1 if l['m'] in ('grief', 'sad', 'grave', 'dread', 'weary', 'eerie') else 0.8)
    target = -19 + m['gain'] - (1.5 if l.get('fx') in ('phone', 'tv', 'muffled') else 0)
    x = compress(level(x, -19)); x = colour(x, l); x = level(x, target)
    peak = np.abs(x).max()
    if peak > 0.89: x = np.tanh(x / 0.95 * 1.0) * 0.95 if peak < 1.6 else x * (0.95 / peak)
    return x


def envelope(x):
    e = frames(x, SR // HZ); e = np.clip(e / (np.percentile(e, 95) + 1e-6), 0, 1) ** 0.8
    return ''.join(chr(97 + int(round(v * 25))) for v in e)


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def one(args):
    src, l = args; p = os.path.join(src, l['v'] + '.flac')
    if not os.path.exists(p): return l['v'], None
    x = master(p, l)
    return l['v'], (encode(x), round(len(x) / SR, 2), envelope(x))


if __name__ == '__main__':
    book, src = json.load(open(sys.argv[1])), sys.argv[2]; os.makedirs(OUT, exist_ok=True)
    total = size = count = 0; missing = []; rows = []
    with ThreadPoolExecutor(4) as pool:
        for c in sys.argv[3:] or sorted(book, key=int):
            index, blob = {}, bytearray()
            for l, (v, r) in zip(book[c], pool.map(one, [(src, l) for l in book[c]])):
                if not r: missing.append(v); continue
                data, dur, env = r
                rows.append({'id': v, 'file': f'games/gravitys-rainbow/assets/voice/ch{c}.bin', 'byteOffset': len(blob), 'byteLength': len(data), 'offset': 0, 'duration': dur, 'text': l['t'], 'speaker': l['w'], 'direction': ', '.join(q for q in (l['m'], l['note']) if q)})
                index[v] = [len(blob), len(data), dur, env]; blob += data; total += dur; count += 1
            open(f'{OUT}/ch{c}.bin', 'wb').write(blob); open(f'{IDX}/v{c}.js', 'w').write('// Generated by tests/gravitys-rainbow/voice/pack.py\nexport default ' + json.dumps(index, separators=(',', ':')) + ';\n')
            size += len(blob); print(f'chapter {c}: {len(index)} lines, {len(blob) / 1e6:.2f} MB', flush=True)
    if len(sys.argv) <= 3: open(os.path.join(HERE, 'lines.jsonl'), 'w').write(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows))
    print(f'{count} lines, {total / 60:.1f} minutes, {size / 1e6:.1f} MB. Missing: {len(missing)}')
