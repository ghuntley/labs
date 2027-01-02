"""Trims, levels and treats the chosen takes, then writes one pack per chapter to games/children-of-time/voice/.

  python master.py [chapter ...]

Lines with no new take keep the clip already in the chapter's pack.
"""
import json, math, os, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, lfilter, resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jobs import load, results, jid, voice_of, parse
from moods import MOODS
from cast import BRISK, spoken_text

SR = 24000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/children-of-time/voice')
TARGET = -19.0  # dBFS of active speech


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)


def level(x):
    n = SR // 50; r = np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1) + 1e-12)
    act = r[r > r.max() * 0.1]
    return 20 * np.log10(np.sqrt((act ** 2).mean()))


def trim(x):
    n = SR // 100; r = np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1) + 1e-12)
    on = np.where(r > max(r.max() * 0.02, 3e-4))[0]
    a, b = max(0, on[0] * n - int(0.06 * SR)), min(len(x), (on[-1] + 1) * n + int(0.18 * SR))
    y = x[a:b].copy(); i, o = int(0.01 * SR), int(0.06 * SR)
    y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o)
    return y


def tighten(x, keep=1.1):
    """Shortens dead air inside a take."""
    n = SR // 100; r = np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1) + 1e-12)
    quiet = r < max(r.max() * 0.015, 3e-4)
    out, at, i = [], 0, 0
    while i < len(quiet):
        if not quiet[i]:
            i += 1; continue
        j = i
        while j < len(quiet) and quiet[j]:
            j += 1
        if (j - i) / 100 > keep + 0.3:
            h = int(keep * 50); f = int(0.02 * SR)
            seg = x[at:(i + h) * n].copy(); seg[-f:] *= np.linspace(1, 0, f)
            out.append(seg); at = (j - h) * n
            x = x.copy(); x[at:at + f] *= np.linspace(0, 1, f)
        i = j
    out.append(x[at:])
    return np.concatenate(out)


def compress(x, thr=-24, ratio=2.5):
    k = 1 - math.exp(-1 / (0.0113 * SR))
    env = np.sqrt(lfilter([k], [1, k - 1], x ** 2) + 1e-10)
    over = np.maximum(0, 20 * np.log10(env) - thr)
    return x * 10 ** (-over * (1 - 1 / ratio) / 20)


def room(sec, seed=3, damp=4000):
    g = np.random.default_rng(seed); n = int(sec * SR)
    ir = g.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(ir, 'low', damp); ir[:int(0.012 * SR)] = 0
    return ir / np.sqrt((ir ** 2).sum())


ROOMS = {'small': room(0.35), 'hall': room(1.4, 5, 3000), 'mind': room(2.2, 7, 5000)}


def wet(x, name, k):
    ir = ROOMS[name]; y = np.concatenate([x, np.zeros(len(ir) - 1)])
    return y + k * fftconvolve(x, ir)[:len(y)]


def delay(x, ms, k):
    d = int(ms * SR / 1000); y = x.copy(); y[d:] += k * x[:-d]; return y


def drive(x, k):
    return np.tanh(x * k) / k


def treat(x, fx):
    if fx == 'comms':
        y = drive(filt(x, 'band', [280, 4200]), 6)
        return 0.75 * y + 0.25 * x
    if fx == 'radio':
        y = drive(filt(x, 'band', [350, 3600], 3), 9)
        hiss = filt(np.random.default_rng(1).standard_normal(len(x)), 'band', [800, 5000]) * 0.004
        return 0.8 * y + 0.2 * x + hiss
    if fx == 'machine':
        return wet(delay(delay(x, 7, 0.25), 13, 0.12), 'small', 0.12)
    if fx == 'kern':
        y = filt(x, 'high', 160); y = delay(y, 11, 0.22)
        return wet(0.8 * y + 0.2 * drive(filt(x, 'band', [400, 3500]), 6), 'small', 0.15)
    if fx == 'mind':
        return wet(delay(x, 17, 0.15), 'mind', 0.22)
    if fx == 'whisper':
        return wet(delay(filt(x, 'high', 200), 90, 0.25), 'hall', 0.3)
    if fx == 'hall':
        return wet(delay(x, 9, 0.2), 'hall', 0.2)
    if fx == 'silk':
        return wet(x + 0.12 * filt(x, 'high', 5000), 'small', 0.08)
    return x


def tempo(x, k):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'atempo={k:.3f}', '-f', 'f32le', '-'],
                         input=x.astype('float32').tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(out, 'float32').astype('float64')


def paced(x, line):
    """Eases slow narration toward an even storytelling pace, by an eighth at most."""
    x = tighten(x, 0.7)
    chars = len(spoken_text(line).replace('[pause] ', ''))
    want = 0.3 + chars / (13.2 * MOODS[line['mood']]['pace'])
    k = min(1.12, len(x) / SR / want)
    return tempo(x, k) if k > 1.02 else x


def master(src, line):
    x, sr = sf.read(src, dtype='float64')
    if sr != SR:
        g = math.gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    x = tighten(trim(filt(x, 'high', 70)))
    if voice_of(line)[0] in BRISK:
        x = paced(x, line)
    x *= 10 ** ((TARGET - level(x)) / 20)
    x = compress(x)
    x = treat(x, voice_of(line)[1])
    x = trim(x)
    db = MOODS[line['mood']]['db'] - (2.5 if 'whisper' in parse(line)['how'] else 0)
    x *= 10 ** ((TARGET + db - level(x)) / 20)
    peak = np.abs(x).max()
    if peak > 0.89:  # soft ceiling
        k = 0.6; a = np.abs(x); hi = a > k
        x[hi] = np.sign(x[hi]) * (k + 0.3 * np.tanh((a[hi] - k) / 0.3))
    return x.astype('float32')


def encode(x):  # variable bitrate, about 40 kbit/s
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '24000', '-c:a', 'libmp3lame', '-q:a', os.environ.get('QUALITY', '7'),
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.tobytes(), capture_output=True, check=True).stdout


def one(job):
    line, f = job
    if isinstance(f, tuple):
        return line, *f
    x = master(f, line)
    return line, encode(x), len(x) / SR


def shipped(ch):
    path = f"{OUT}/{ch.replace('.', '-')}.bin"
    if not os.path.exists(path):
        return {}
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]
    return {k: (b[8 + n + o:8 + n + o + size], dur) for k, (o, size, dur, _) in json.loads(b[8:8 + n]).items()}


if __name__ == '__main__':
    script, refs = load()
    R = results(script, refs)
    only = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    jobs, old = [], {}
    for l in script:
        if only and l['ch'] not in only:
            continue
        b = R.get(jid(l))
        if not b and l['ch'] not in old:
            old[l['ch']] = shipped(l['ch'])
        src = b[1] if b else old[l['ch']].get(l['key'])
        if not src:
            sys.exit(f"no take for {l['ch']} #{l['i']}")
        jobs.append((l, src))
    packs = {}
    with ThreadPoolExecutor(4) as ex:
        for l, data, dur in ex.map(one, jobs):
            packs.setdefault(l['ch'], []).append((l, data, dur))
    total = size = 0
    for ch, clips in packs.items():
        index, off = {}, 0
        for l, data, dur in clips:
            index[l['key']] = [off, len(data), round(dur, 2), MOODS[l['mood']]['code']]; off += len(data); total += dur
        head = json.dumps(index, separators=(',', ':')).encode()
        blob = b'COV1' + struct.pack('<I', len(head)) + head + b''.join(c[1] for c in clips)
        open(f"{OUT}/{ch.replace('.', '-')}.bin", 'wb').write(blob); size += len(blob)
    print(f'{len(jobs)} lines, {total / 60:.1f} min, {size / 1e6:.1f} MB')
