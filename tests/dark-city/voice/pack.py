"""Masters the chosen takes and packs them per chapter for js/app/voice.js.

  python pack.py QUEUE [chapters...]
  VOICE_PARTIAL=1 packs whatever has been recorded so far.
"""
import sys, os, json, struct, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from direct import MOODS, HERE, gain, split_note
from record import script, results, jid
from say import parts

OUT = os.path.join(HERE, '../../../games/dark-city/assets/voice')
SR = 44100
HOP = 441  # 10 ms
KBPS = int(os.environ.get('VOICE_KBPS', 40))
PARTIAL = bool(os.environ.get('VOICE_PARTIAL'))
ALIEN = {'hand', 'book', 'wall', 'stranger', 'sleep', 'chorus'}


def verb(w, secs, wet, seed=3):
    """A cheap diffuse tail from decaying noise."""
    n = int(secs * SR); r = np.random.default_rng(seed)
    ir = r.standard_normal(n).astype(np.float32) * np.exp(-6.9 * np.arange(n) / n).astype(np.float32)
    ir = filt(ir, 'low', 3500); ir /= np.sqrt((ir ** 2).sum())
    from scipy.signal import fftconvolve
    x = np.concatenate([w, np.zeros(n, np.float32)])
    return (x + wet * fftconvolve(x, ir)[:len(x)]).astype(np.float32)


def shift(w, k):
    """Resamples by k, moving pitch and pace together."""
    i = np.arange(0, len(w) - 1, k)
    return np.interp(i, np.arange(len(w)), w).astype(np.float32)


def layer(parts):
    n = max(len(p) + d for p, d in parts); o = np.zeros(n, np.float32)
    for p, d in parts: o[d:d + len(p)] += p
    return o


def filt(w, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), w).astype(np.float32)


def frames(w):
    k = len(w) // HOP
    return np.sqrt((w[:k * HOP].reshape(k, HOP) ** 2).mean(1)) if k else np.array([1e-3])


def rms(w):
    f = frames(w); a = f[f > np.percentile(f, 95) * 0.15]
    return float(np.sqrt((a ** 2).mean()) + 1e-9)


def level(w, db): return w * (10 ** (db / 20) / rms(w))


def fade(w, a=0.012, b=0.05):
    w = w.copy(); i, o = min(len(w), int(a * SR)), min(len(w), int(b * SR))
    w[:i] *= np.linspace(0, 1, i); w[len(w) - o:] *= np.linspace(1, 0, o); return w


def trim(w, lead=0.06):
    """Cuts the silence around a take, keeping breaths that belong to it."""
    f = frames(w); top = np.percentile(f, 95)
    on = np.where(f > top * 0.02)[0]
    if not len(on): return w
    a, b = on[0], on[-1]
    if lead > 0.1:  # a sigh or a laugh ahead of the words is quieter than they are
        soft = np.where(f[:a] > top * 0.006)[0]
        if len(soft): a = max(soft[0], a - int(lead * 100))
    return w[max(0, a - 6) * HOP:min(len(w), (b + 14) * HOP)]


def squeeze(w, longest=1.1):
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


def run(w, af, fmt):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, *fmt, '-'],
                          input=w.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def master(takes, l, n):
    M = MOODS[l['mood']]; event = split_note(l['note'])[0]
    gap = np.zeros(int((0.25 if M.ar > 0.1 else 0.45 if M.ar < 0 or l['mood'] in ('solemn', 'grief') else 0.35) * SR), np.float32)
    seq = []
    for i, w in enumerate(takes): seq += [fade(level(squeeze(trim(filt(w, 'high', 65), 0.9 if event and not i else 0.06)), -20)), gap]
    w = np.concatenate(seq[:-1])
    chain = []; fx = l.get('fx', ''); extra = 0
    if l['role'] == 'chorus': w = layer([(w, 0), (0.7 * shift(w, 0.93), 900), (0.6 * shift(w, 1.08), 1700), (0.5 * shift(w, 0.86), 2600)])
    elif l['role'] in ALIEN: w = layer([(w, 0), (0.16 * filt(shift(w, 0.995), 'low', 900), 500)])  # a faint second presence
    if fx == 'phone': w = np.tanh(level(filt(w, 'band', [380, 3200], 3), -18) * 2) / 2; extra = -2
    elif fx == 'radio': w = np.tanh(level(filt(w, 'band', [300, 3800], 3), -18) * 2.2) / 2.2; extra = -1.5
    elif fx == 'pa': w = verb(filt(w, 'band', [320, 4000], 2), 1.4, 0.35); extra = -2
    elif fx == 'wall': w = filt(w, 'low', 2200, 2); extra = -2
    elif fx == 'far': w = verb(filt(w, 'low', 4500), 0.8, 0.3); extra = -3
    elif fx == 'echo': w = verb(layer([(w, 0), (0.3 * w, 9000), (0.15 * w, 18000)]), 2.0, 0.45); extra = -1
    elif fx == 'mind': chain.append('bass=g=1.5:f=160'); w = verb(w, 0.5, 0.12); extra = -1.5
    if l['mood'] == 'whisper': w = w - 0.35 * filt(w, 'low', 350)
    chain.append('acompressor=threshold=-22dB:ratio=2:attack=10:release=140:makeup=1.4')
    w = np.frombuffer(run(level(w, -20), ','.join(chain), ['-f', 'f32le', '-ar', str(SR), '-ac', '1']), np.float32).copy()
    w = level(w, -19 + gain(l['role'], l['mood']) + extra)
    w = np.where(np.abs(w) > 0.7, np.sign(w) * (0.7 + 0.28 * np.tanh((np.abs(w) - 0.7) / 0.28)), w).astype(np.float32)  # soft ceiling
    return fade(w, 0.005, 0.03)


def encode(w):
    return run(w, 'anull', ['-ar', '24000', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3'])


def read(f):
    w, sr = sf.read(f, dtype='float32')
    return w if sr == SR else resample_poly(w, SR, sr).astype(np.float32)


def ids(l): return [jid(l['key'], i) for i in range(len(parts(l['text'])))]


def pack(ch, R):
    def one(l):
        w = master([read(R[k][1]) for k in ids(l)], l, ch['n'])
        return l, encode(w), round(len(w) / SR * 100)
    lines = [l for l in ch['lines'] if all(k in R for k in ids(l))]
    index, blob = {}, bytearray()
    with ThreadPoolExecutor(4) as ex:
        for l, data, cs in ex.map(one, lines):
            index[l['key']] = [len(blob), len(data), cs]; blob += data
    head = json.dumps(index, separators=(',', ':')).encode()
    os.makedirs(OUT, exist_ok=True)
    open(f"{OUT}/{ch['id']}.bin", 'wb').write(b'VOX1' + struct.pack('<I', len(head)) + head + blob)
    return len(blob), sum(e[2] for e in index.values()) / 100


if __name__ == '__main__':
    q, only = sys.argv[1], {int(a) for a in sys.argv[2:]}
    R = results(q); S = [c for c in script() if not only or c['n'] in only]
    missing = [k for c in S for l in c['lines'] for k in ids(l) if k not in R]
    if missing and not PARTIAL: sys.exit(f'{len(missing)} takes missing, e.g. {missing[:5]}')
    B = T = 0
    for ch in S:
        b, t = pack(ch, R); B += b; T += t; print(ch['n'], f'{t:.0f}s {b / 1e6:.2f}MB', flush=True)
    print(f'total {T / 60:.1f} min {B / 1e6:.1f} MB')
