"""Masters the chosen takes and packs them per chapter for js/voice.js.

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

OUT = os.path.join(HERE, '../../../games/children-of-men/assets/voice')
SR = 44100
HOP = 441  # 10 ms
KBPS = int(os.environ.get('VOICE_KBPS', 40))
PARTIAL = bool(os.environ.get('VOICE_PARTIAL'))
# Lines heard down a telephone or televiewer: (chapter, role, set)
PHONE = {(7, 'jasper', 'sitting'), (11, 'guard', 'sitting'), (20, 'helena', 'sitting')}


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
    chain = []
    if l['role'] == 'radio': w = np.tanh(level(filt(w, 'band', [260, 4500], 3), -16) * 2.5) / 2.5
    elif (n, l['role'], l.get('set')) in PHONE: w = filt(w, 'band', [340, 3400], 3)
    elif l['mood'] == 'whisper': w = w - 0.35 * filt(w, 'low', 350)
    elif l['role'] == 'narr': chain.append('bass=g=1.2:f=150')
    chain.append('acompressor=threshold=-22dB:ratio=2:attack=10:release=140:makeup=1.4')
    w = np.frombuffer(run(level(w, -20), ','.join(chain), ['-f', 'f32le', '-ar', str(SR), '-ac', '1']), np.float32).copy()
    w = level(w, -19 + gain(l['role'], l['mood']))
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
            index[l['key']] = [len(blob), len(data), cs, l['mood']]; blob += data
    head = json.dumps(index, separators=(',', ':')).encode()
    os.makedirs(OUT, exist_ok=True)
    open(f"{OUT}/{ch['n']:02d}.bin", 'wb').write(b'VOX1' + struct.pack('<I', len(head)) + head + blob)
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
