# Masters recorded clips and encodes them for the web.
#   python master.py <lines.json> <out dir> <take dirs...>     later directories win
import os, sys, json, glob, subprocess, collections
from multiprocessing import Pool
import numpy as np, soundfile as sf, pyloudnorm
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jobs import parts, MOODS, PACE

SR = 24000
TARGET = -17.5
# Voices heard through something.
FX = {'zhvaern': 'lowpass=f=3800,highpass=f=140,equalizer=f=900:t=q:w=1:g=3', 'matarrhite': 'lowpass=f=4500,highpass=f=120',
      'radio': 'highpass=f=350,lowpass=f=3200,acompressor=threshold=-24dB:ratio=6,equalizer=f=1800:t=q:w=1:g=5'}
ROOM = {'cnous': 0.22, 'hylaea': 0.22, 'thelenes': 0.18, 'amnectrus': 0.2, 'hierarch': 0.16, 'choir': 0.14, 'crowd': 0.16, 'sark': 0.1}


def room(w, amt):
    r = np.random.default_rng(7); n = int(SR * 0.9); t = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-t * 7); ir[:int(SR * 0.012)] = 0
    ir = signal.sosfilt(signal.butter(2, 3500, 'low', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum())
    x = np.concatenate([w, np.zeros(n // 2)])
    return x + amt * signal.fftconvolve(x, ir)[:len(x)]


def level(w):
    x = w if len(w) > SR else np.tile(w, int(np.ceil(SR * 1.2 / len(w))))
    return pyloudnorm.Meter(SR).integrated_loudness(x)


def tighten(w, most=1.1):
    """Trim the ends and shorten any pause that drags."""
    n = SR // 50; m = len(w) // n
    db = 20 * np.log10(np.sqrt((w[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9)
    on = db > max(db.max() - 40, -60)
    idx = np.where(on)[0]
    if not len(idx): return w
    keep, a = [], max(0, idx[0] - 3)
    for i, j in zip(idx[:-1], idx[1:]):
        if (j - i) * 0.02 > most:
            h = int(most / 0.02 / 2); keep.append(w[a * n:(i + h) * n]); a = j - h
    keep.append(w[a * n:min(len(w), (idx[-1] + 9) * n)])
    out = keep[0]
    f = n * 2; ramp = np.linspace(0, 1, f)
    for k in keep[1:]: out = np.concatenate([out[:-f], out[-f:] * (1 - ramp) + k[:f] * ramp, k[f:]])
    return out.copy()


def compress(w, thr=-24.0, ratio=2.5):
    """Gentle leveling, so quiet words carry and peaks stay clear of the limiter."""
    n = SR // 200; m = len(w) // n
    if m < 4: return w
    db = 10 * np.log10((w[:m * n].reshape(m, n) ** 2).mean(1) + 1e-10)
    want = -np.maximum(0, db - thr) * (1 - 1 / ratio); g = np.zeros(m); c = 0.0
    for i, v in enumerate(want):
        c += (v - c) * (0.5 if v < c else 0.04); g[i] = c
    return w * 10 ** (np.interp(np.arange(len(w)), np.arange(m) * n + n / 2, g) / 20)


def limit(w, top=0.8):
    """Look-ahead peak limiting: ease the gain down around each peak."""
    need = np.minimum(1, top / np.maximum(np.abs(w), 1e-6))
    if need.min() >= 1: return w
    n = int(SR * 0.012)
    g = minimum_filter1d(need, 2 * n + 1)
    g = uniform_filter1d(uniform_filter1d(g, n), n)
    return w * np.minimum(g, 1)


def load(p):
    w, sr = sf.read(p, dtype='float64')
    if w.ndim > 1: w = w.mean(1)
    if sr != SR: w = signal.resample_poly(w, SR, sr)
    return tighten(w)


def expected(s):
    """Seconds a passage should take at an easy storytelling pace."""
    return sum(len(p[1]) for p in parts(s)) / 12.5 * MOODS[s['mood']].get('pace', 1) * PACE.get(s['who'], 1)


def measure(a):
    s, files = a
    return s['id'], sum(len(load(p)) for p in files) / SR


def tempos(todo, took):
    """The performer leans slow. Each voice gets one gentle lift, and a take that drags a little more."""
    by = collections.defaultdict(lambda: [0.0, 0.0])
    for s, files, _ in todo: by[s['who']][0] += took[s['id']]; by[s['who']][1] += expected(s)
    out = {}
    for s, files, _ in todo:
        have, want = by[s['who']]; w = want / (want + 20)
        voice = w * have / want + (1 - w) * 1.06
        own = took[s['id']] / expected(s) if expected(s) > 2.5 else voice
        out[s['id']] = float(np.clip(voice + 0.4 * max(0, own - voice - 0.1), 1.0, 1.1 if own > voice + 0.1 else 1.08))
    return out


def quicken(w, tempo):
    if tempo < 1.015: return w
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'atempo={tempo:.3f}', '-f', 'f32le', '-'],
                       input=w.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').astype(np.float64)


def one(a):
    s, files, out, *tempo = a
    pieces = []
    for i, p in enumerate(files):
        w = load(p)
        if len(files) > 1:
            l = level(w); w = w * 10 ** (np.clip(TARGET - l, -20, 24) / 20) if np.isfinite(l) else w
            if i: pieces.append(np.zeros(int(SR * 0.3)))
        pieces.append(w)
    w = signal.sosfilt(signal.butter(2, 70, 'high', fs=SR, output='sos'), quicken(np.concatenate(pieces), tempo[0] if tempo else 1.0))
    l = level(w)
    if np.isfinite(l): w = compress(w * 10 ** (np.clip(-20 - l, -20, 30) / 20))
    if s['who'] in ROOM: w = room(w, ROOM[s['who']])
    l = level(w)
    if np.isfinite(l): w = w * 10 ** (np.clip(TARGET + MOODS[s['mood']]['gain'] - l, -20, 24) / 20)
    w = limit(w)
    f = int(SR * 0.008); w[:f] *= np.linspace(0, 1, f); f = int(SR * 0.05); w[-f:] *= np.linspace(1, 0, f)
    af = ['-af', FX[s['who']] + ',volume=1.3'] if s['who'] in FX else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *af, '-ar', str(SR), '-ac', '1',
                    '-c:a', 'libmp3lame', '-b:a', os.environ.get('RATE', '32k'), '-write_xing', '0', '-id3v2_version', '0', f"{out}/{s['id']}.mp3"],
                   input=w.astype('<f4').tobytes(), check=True)
    return s['id'], len(w) / SR


if __name__ == '__main__':
    lines, out = json.load(open(sys.argv[1])), sys.argv[2]
    os.makedirs(out, exist_ok=True)
    have = {}
    for d in sys.argv[3:]:
        for p in glob.glob(f'{d}/**/*.flac', recursive=True): have[os.path.basename(p)[:-5]] = p
    segs = {s['id']: s for v in lines.values() for s in v}
    todo = []
    for s in segs.values():
        ids = [p[0] for p in parts(s)]
        if all(i in have for i in ids): todo.append((s, [have[i] for i in ids], out))
    with Pool(4) as p:
        k = tempos(todo, dict(p.map(measure, [t[:2] for t in todo], chunksize=32)))
        d = dict(p.map(one, [(*t, k[t[0]['id']]) for t in todo], chunksize=16))
    json.dump(d, open(f'{out}/durations.json', 'w'))
    print(len(d), 'of', len(segs), 'clips,', round(sum(d.values()) / 60, 1), 'min')
