"""Masters the chosen takes and packs them per chapter for js/audio/voice.js.

  python pack.py QUEUE [chapter ...]     VOICE_PARTIAL=1 packs unfinished chapters too

assets/voice/<chapter>.bin: 'VOX1', u32 index length, JSON {key: [offset, length, centiseconds]}, then mono MP3 clips.
js/audio/voiced.js lists the finished chapters.
"""
import glob, io, json, os, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import maximum_filter1d, uniform_filter1d
import direct as D, record as Rec
from say import parts, seconds

GAME = os.path.normpath(os.path.join(D.HERE, '../../../games/trainspotting'))
OUT = os.environ.get('VOICE_OUT', f'{GAME}/assets/voice')
SR, HOP = 24000, 240
BUDGET = 25e6


def filt(w, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), w).astype(np.float32)


def frames(w):
    k = len(w) // HOP
    return np.sqrt((w[:k * HOP].reshape(k, HOP) ** 2).mean(1)) if k else np.array([1e-3])


def rms(w):
    f = frames(w); a = f[f > np.percentile(f, 95) * 0.15]
    return float(np.sqrt((a ** 2).mean()) + 1e-9) if len(a) else 1e-3


def level(w, db): return w * (10 ** (db / 20) / rms(w))


def fade(w, a=0.01, b=0.05):
    w = w.copy(); i, o = min(len(w), int(a * SR)), min(len(w), int(b * SR))
    w[:i] *= np.linspace(0, 1, i); w[len(w) - o:] *= np.linspace(1, 0, o); return w


def trim(w, soft=False):
    f = frames(w); top = np.percentile(f, 95)
    on = np.where(f > top * (0.012 if soft else 0.025))[0]
    if not len(on): return w
    return w[max(0, on[0] - 5) * HOP:min(len(w), (on[-1] + 14) * HOP)]


def squeeze(w, longest=1.0):
    """Shortens any overlong silence inside a take."""
    f = frames(w)
    if len(f) < 20: return w
    quiet = f < np.percentile(f, 95) * 0.03
    keep, i, lim, start = [], 0, int(longest * 100), 0
    while i < len(f):
        if not quiet[i]: i += 1; continue
        j = i
        while j < len(f) and quiet[j]: j += 1
        if j - i > lim and i > 0 and j < len(f): keep.append(w[start:(i + lim // 2) * HOP]); start = (j - lim // 2) * HOP
        i = j
    keep.append(w[start:]); return np.concatenate(keep)


def ff(w, af, fmt):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, *fmt, '-'],
                          input=w.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def hall(w, sec, wet):
    n = int(sec * SR); t = np.arange(n) / SR
    h = filt(np.random.default_rng(5).standard_normal(n), 'low', 3500) * np.exp(-6.9 * t / sec); h /= np.sqrt((h ** 2).sum())
    y = fftconvolve(w, h)[:len(w) + n // 2]
    return (np.concatenate([w, np.zeros(len(y) - len(w))]) + wet * y).astype(np.float32)


def limit(w, ceil=0.93):
    g = np.minimum(1, ceil / (maximum_filter1d(np.abs(w), 240) + 1e-9))
    g = np.minimum(uniform_filter1d(g, 240), ceil / (np.abs(w) + 1e-9))
    return (w * g).astype(np.float32)


def tempo(k, j):
    """Drawn-out takes are hurried a little; this model tends to dawdle."""
    if j.get('sing') or j['mood'] in ('dazed', 'drunk', 'grief', 'solemn', 'whisper') or j['voice'] == 'tommyill' or k['speech'] < 2: return 1.0
    r = (k['speech'] - k['idle'] - min(j.get('extra', 0), k.get('lead', 0))) / j['exp']
    if j.get('rush'): return round(min(1.2, max(1.06, r)), 3)
    return round(min(1.12, 1 + max(0, r - 1.15) * 0.6), 3)


def master(l, J, K):
    m = D.MOODS.get(l['mood'], D.MOODS['calm']); kind = D.kind_of(l)
    gap = np.zeros(int((0.2 if m.aro > 0.1 else 0.4 if m.aro < 0 else 0.3) * SR), np.float32)
    seq = []
    for j in J:
        k = K[j['id']]; w, sr = sf.read(io.BytesIO(Rec.audio(k)), dtype='float32'); assert sr == SR
        w = trim(filt(w, 'high', 70), bool(j.get('extra') or j.get('soft')))
        if kind != 'sing': w = squeeze(w, 0.3 if j.get('rush') else 1.3 if m.pace > 1.05 else 0.9)
        s = tempo(k, j)
        if s > 1.01: w = np.frombuffer(ff(w, f'atempo={s}', ['-f', 'f32le']), np.float32).copy()
        seq += [fade(level(w, -20)), gap]
    w = np.concatenate(seq[:-1])
    chain = ['acompressor=threshold=-22dB:ratio=2.2:attack=8:release=140:makeup=1.3']
    if kind == 'phone': w = np.tanh(level(filt(w, 'band', [320, 3400], 3), -18) * 2) / 2
    elif kind == 'pa': w = hall(filt(w, 'band', [220, 5000], 2), 1.2, 0.22)
    elif kind == 'tv': w = np.tanh(level(filt(w, 'band', [260, 4200], 2), -18) * 1.6) / 1.6
    elif kind == 'echo': w = hall(filt(w, 'band', [180, 4500], 1), 1.8, 0.5)
    elif kind == 'afar': w = hall(filt(w, 'band', [160, 2600], 2), 0.7, 0.45)
    elif D.narrates(l): chain = ['bass=g=2:f=160:w=0.7', 'equalizer=f=3200:t=q:w=1:g=1.2', 'acompressor=threshold=-24dB:ratio=3:attack=6:release=120:makeup=1.5']  # closer, drier
    elif l['mood'] == 'whisper': w = w - 0.35 * filt(w, 'low', 350)
    else: chain.insert(0, 'equalizer=f=3000:t=q:w=1.2:g=1')
    w = np.frombuffer(ff(level(w, -20), ','.join(chain), ['-f', 'f32le']), np.float32).copy()
    w = limit(level(w, -19 + D.gain(l) + (0.5 if D.narrates(l) else 0) - {'phone': 1.5, 'pa': 1.5, 'tv': 2.5, 'echo': 2.5, 'afar': 2.5}.get(kind, 0)))
    return fade(w, 0.005, 0.04)


def halves(w, share):
    """Cuts a couplet at the quietest moment near where the first line should end."""
    f = uniform_filter1d(frames(w), 15); n = len(f); mid = int(n * share); lo, hi = max(1, mid - n // 5), min(n - 1, mid + n // 5)
    cost = f[lo:hi] / (f.max() + 1e-9) + 0.15 * np.abs(np.arange(lo, hi) - mid) / n
    c = (lo + int(np.argmin(cost))) * HOP
    return [fade(w[:c], 0.005, 0.06), fade(w[c:], 0.03, 0.04)]


# (average kbps, LAME setting). Variable rate keeps more of the voice for the same size.
RATES = [(48, ['-b:a', '48k']), (37, ['-q:a', '7']), (35, ['-q:a', '8']), (30.5, ['-q:a', '9']), (24.5, ['-b:a', '24k'])]


def encode(w, rate):
    return ff(w, 'anull', ['-ar', str(SR), '-c:a', 'libmp3lame', *rate, '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3'])


def bitrate():
    """The best rate that keeps the whole game near its budget."""
    if os.environ.get('VOICE_KBPS'): return int(os.environ['VOICE_KBPS']), ['-b:a', os.environ['VOICE_KBPS'] + 'k']
    S = Rec.script()
    est = 0.88 * sum(seconds(p) for L in S.values() for l in L for p, _ in parts(l['text']))  # mastered length against the estimate
    total = est / max(1, len(S)) * max(20, len(S)) if len(S) >= 4 else 7000
    return next((r for r in RATES if total * r[0] * 125 < BUDGET * 1.1), RATES[-1])


def read(path):
    b = open(path, 'rb').read(); assert b[:4] == b'VOX1'
    n = struct.unpack('<I', b[4:8])[0]; return json.loads(b[8:8 + n]), b[8 + n:]


def pack(ch, L, K, kbps):
    def one(x):
        l, J = x; w = master(l, J, K)
        clips = zip(l['keys'], halves(w, J[0]['split'])) if l.get('keys') else [(l['key'], w)]
        return [(k, encode(c, kbps), round(len(c) / SR * 100)) for k, c in clips]
    index, blob = {}, bytearray()
    with ThreadPoolExecutor(4) as ex:
        for got in ex.map(one, [(l, J) for l, J in L if all(j['id'] in K for j in J)]):
            for key, data, cs in got: index[key] = [len(blob), len(data), cs]; blob += data
    head = json.dumps(index, separators=(',', ':')).encode()
    os.makedirs(OUT, exist_ok=True)
    open(f'{OUT}/{ch}.part', 'wb').write(b'VOX1' + struct.pack('<I', len(head)) + head + blob); os.replace(f'{OUT}/{ch}.part', f'{OUT}/{ch}.bin')
    return len(index), len(blob), sum(e[2] for e in index.values()) / 100


def manifest():
    have = {os.path.basename(f)[:-4] for f in glob.glob(f'{OUT}/*.bin')}
    ids = [c for c in Rec.CHAPTERS if c in have] + sorted(have - set(Rec.CHAPTERS))
    open(f'{GAME}/js/audio/voiced.js', 'w').write('// Chapters with a recorded voice pack. Written by the voice build.\nexport const VOICED = [' + ', '.join(f"'{c}'" for c in ids) + '];\n')


if __name__ == '__main__':
    q, only = sys.argv[1], sys.argv[2:]
    K = Rec.best(q); kbps, rate = bitrate(); print(kbps, 'kbps')
    for ch, L in Rec.plan(q, only).items():
        missing = [j['id'] for _, J in L for j in J if j['id'] not in K]
        if missing and not os.environ.get('VOICE_PARTIAL'): print(ch, 'skipped,', len(missing), 'takes missing'); continue
        n, b, t = pack(ch, L, K, rate); print(f'{ch}: {n} lines {t:.0f}s {b / 1e6:.2f}MB', flush=True)
    manifest()
    print(f"total {sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.bin')) / 1e6:.1f} MB")
