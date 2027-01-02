# Masters the chosen takes and packs them per chapter for games/hitchhikers-guide/js/voice.js.
#   python pack.py lines.json QUEUE [chapter...]
# QUEUE is the recording queue of batch.py. The best take of each line across all phases wins (see retake.py --settle).
# Each line becomes a small mono MP3 inside assets/voice/chN.bin; chN.json maps
# id -> [offset, bytes, seconds, loudness envelope for lip sync].
# PACK_CACHE names a folder that keeps mastered lines between runs.
import glob, hashlib, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import maximum_filter1d, uniform_filter1d
import record, judge, direct
from moods import MOODS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/hitchhikers-guide/assets/voice'))
CACHE = os.environ.get('PACK_CACHE')
SR, HZ, KBPS = 24000, 25, 40
BEAT = 0.5  # seconds a marked comic beat holds at least
SLOW = {'grief', 'sad', 'dread', 'weary', 'gloom', 'epic', 'awe'}


def filt(x, f, kind='high'): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x)


def frames(x, n):
    k = len(x) // n
    return np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) if k else np.zeros(1)


def beats(x, o, marks):
    """Holds each marked comic beat. Only a real gap between words is stretched."""
    cuts = []
    for f in marks:
        b = judge.beat_at(o, f)
        if b and 0 < b[1] < BEAT: cuts.append(b)
    for t, g in sorted(set(cuts), reverse=True):
        i = int(t * SR)
        if 0 < i < len(x): x = np.concatenate([x[:i], np.zeros(int((BEAT - g) * SR)), x[i:]])
    return x


def tighten(x, longest=0.9):
    """Trim the ends and shorten any pause that drags."""
    n = SR // 100; e = frames(x, n); db = 20 * np.log10(e + 1e-9)
    on = np.where(db > max(db.max() - 40, -58))[0]
    if len(on) < 2: return x
    cuts, keep = np.where(np.diff(on) > longest * 100)[0], []
    start = max(0, on[0] - 5) * n; half = int(longest * 50)
    for c in cuts:
        keep.append(x[start:(on[c] + half) * n]); start = (on[c + 1] - half) * n
    keep.append(x[start:min(len(x), (on[-1] + 14) * n)])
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


def limit(x, top=0.89):
    """Eases peaks down without dulling the rest of the line."""
    n = SR // 100; need = np.minimum(1, top / (maximum_filter1d(np.abs(x), 2 * n + 1) + 1e-9))
    return np.clip(x * np.minimum(uniform_filter1d(need, n), 1), -0.95, 0.95)


_ir = {}
def room(x, sec, wet, tone=5000, pre=0.012):
    k = (sec, tone, pre)
    if k not in _ir:
        r = np.random.default_rng(7); t = np.arange(int(SR * sec)) / SR
        ir = filt(r.standard_normal(len(t)), tone, 'low') * np.exp(-t * 6.9 / sec); ir[:int(SR * pre)] = 0
        _ir[k] = ir / np.sqrt((ir ** 2).sum())
    y = np.concatenate([x, np.zeros(int(SR * min(sec, 1.2) * 0.6))])
    w = fftconvolve(y, _ir[k])[:len(y)]; y = y + w * wet
    f = min(len(y), int(SR * 0.15)); y[-f:] *= np.linspace(1, 0, f)
    return y


def shift(x, semis, formant=1.0):
    """Moves pitch by overlap-add, which keeps the voice clean where a phase vocoder smears it."""
    import parselmouth
    from parselmouth.praat import call
    try:
        snd = parselmouth.Sound(x, SR); med = call(call(snd, 'To Pitch', 0.0, 65, 550), 'Get quantile', 0, 0, 0.5, 'Hertz')
        if not med == med: return x
        y = call(snd, 'Change gender', 65, 550, formant, med * 2 ** (semis / 12), 1.0, 1.0).values[0].astype(np.float64)
    except parselmouth.PraatError: return x
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]


def echo(x, ms, g):
    d = int(SR * ms / 1000); return x + np.concatenate([np.zeros(d), x[:-d]]) * g if len(x) > d else x


def band(x, lo, hi, drive=0.0):
    y = filt(filt(x, lo), hi, 'low')
    return np.tanh(y * (1 + drive * 8)) / (1 + drive * 8) if drive else y


def ring(x, hz, wet):
    return x * (1 - wet) + x * np.sin(2 * np.pi * hz * np.arange(len(x)) / SR) * wet


def colour(x, who, where):
    """Machines, broadcasts and creatures get a light colour of their own. The words stay clear."""
    scene = where.split(' ')[0].split('.')[-1]
    if who == 'think': return room(x + 0.25 * filt(x, 220, 'low'), 0.35, 0.10, 3500, 0.03)
    if who == 'guide': return room(echo(filt(x, 140), 9, 0.18), 0.4, 0.08, 6000)
    if who == 'marvin': return echo(echo(ring(x, 48, 0.1), 7, 0.2), 13, 0.1)
    if who in ('eddie', 'mother'): return room(echo(filt(x, 160), 11, 0.14), 0.4, 0.07, 6000)
    if who == 'door': return room(echo(filt(x, 180), 16, 0.14), 0.6, 0.09, 6000)
    if who == 'deep': return room(x * 0.9 + shift(x, -12) * 0.25 + 0.2 * filt(x, 180, 'low'), 1.8, 0.12, 4000, 0.03)
    if who == 'god': return room(x, 2.0, 0.13, 4500, 0.03)
    if who in ('jeltz', 'captain', 'guard', 'vogon'):
        x = x * 0.9 + shift(x, -4, 0.9) * 0.3
        if scene == 'end': return room(echo(band(x, 200, 5000, 0.1), 180, 0.12), 1.4, 0.12, 3500, 0.04)
        if scene == 'tannoy': return room(band(x, 260, 4200, 0.12), 0.6, 0.09, 3500)
        return room(x, 0.6, 0.08, 3500)
    if who in ('news', 'halfrunt', 'tape'): return band(x, 260, 4200, 0.12)
    if who in ('pa', 'alarm'): return room(echo(band(x, 260, 5000, 0.08), 120, 0.1), 0.8, 0.09, 4000)
    if who == 'compere': return room(echo(band(x, 140, 7000), 160, 0.08), 1.2, 0.08, 4500, 0.03)
    if who in ('cop1', 'cop2'): return echo(band(x, 220, 5000, 0.08), 6, 0.2)
    if who in ('ggrunt', 'vlhurg', 'yooden'): return band(x, 220, 5000, 0.08)
    if who in ('benji', 'frankie'): return shift(x, 2.5, 1.12)
    if who == 'whale': return room(x, 1.0, 0.12, 5000, 0.03)
    if who in ('lunkwill', 'fook', 'loon', 'phouchg', 'majik', 'vroom'): return room(x, 1.1, 0.1, 4500, 0.02)
    return x


def master(x, o, l):
    """-> audio and the seconds until the words end. An echo may ring on under the next line."""
    x = x.astype(np.float64)
    marks = direct.pauses(l)
    if marks: x = beats(x, o, marks)
    longest = 1.2 if l['m'] in SLOW or marks or '...' in l['t'] else 0.9
    x = tighten(filt(x, 70), longest); said = len(x) / SR
    target = -17 + MOODS[l['m']]['db'] - (1.5 if l['w'] == 'think' else 0)
    x = compress(level(x, -19)); x = colour(x, l['w'], l['where']); x = level(x, target)
    return limit(x), min(len(x) / SR, said + 0.1)


def envelope(x):
    e = frames(x, SR // HZ); e = np.clip(e / (np.percentile(e, 95) + 1e-6), 0, 1) ** 0.8
    return ''.join(chr(97 + int(round(v * 25))) for v in e)


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def takes_of(q):
    """id -> every recording of that line."""
    out = {}
    for pf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]
        for f in record.ls(f'{q}/out/{ph}'):
            if f.endswith('.zip'): out.setdefault(f[:-4], []).append(f'{q}/out/{ph}/{f}')
    return out


def chosen(paths):
    best = None
    for p in paths:
        m = record.read(p, False)[0]
        if m.get('best') is None: continue
        o = m['takes'][m['best']]; k = (o['ok'], o.get('final', o['score']))
        if best is None or k > best[0]: best = (k, p, m['best'], o)
    return best and best[1:]


def one(args):
    paths, l = args
    c = chosen(paths) if paths else None
    if not c: return l['v'], None
    p, i, o = c
    key = CACHE and os.path.join(CACHE, l['v'] + '-' + hashlib.sha1(f"{p}{i}{o['said']}{o['dur']}{l['say']}{l['w']}{l['m']}{l['where']}{VERSION}".encode()).hexdigest()[:8] + '.json')
    if key and os.path.exists(key):
        d, env = json.load(open(key)); return l['v'], (open(key[:-5] + '.mp3', 'rb').read(), d, env)
    x, said = master(record.read(p)[1][i], o, l)
    r = (encode(x), round(said, 2), envelope(x[:int(said * SR)]))
    if key: open(key[:-5] + '.mp3', 'wb').write(r[0]); json.dump(r[1:], open(key, 'w'))
    return l['v'], r


VERSION = hashlib.sha1(open(os.path.abspath(__file__), 'rb').read()).hexdigest()[:8]

if __name__ == '__main__':
    book, q = json.load(open(sys.argv[1])), sys.argv[2]; os.makedirs(OUT, exist_ok=True)
    if CACHE: os.makedirs(CACHE, exist_ok=True)
    have = takes_of(q); total = size = count = 0; missing = []
    with ThreadPoolExecutor(8) as pool:
        for c in sys.argv[3:] or sorted(book, key=int):
            index, blob = {}, bytearray()
            for v, r in pool.map(one, [(have.get(l['v']), l) for l in book[c]]):
                if not r: missing.append(v); continue
                data, dur, env = r; index[v] = [len(blob), len(data), dur, env]; blob += data; total += dur; count += 1
            open(f'{OUT}/ch{c}.bin', 'wb').write(blob); json.dump(index, open(f'{OUT}/ch{c}.json', 'w'), separators=(',', ':'))
            size += len(blob); print(f'chapter {c}: {len(index)}/{len(book[c])} lines, {len(blob) / 1e6:.2f} MB', flush=True)
    print(f'{count} lines, {total / 60:.1f} minutes, {size / 1e6:.1f} MB. Missing: {len(missing)}')
