"""Masters the chosen takes and writes one pack per chapter.

  python pack.py QUEUE lines.json ../../../games/house-of-leaves/assets/v [partial]
"""
import json, math, os, re, struct, subprocess, sys, zlib
from collections import defaultdict
from multiprocessing import Pool
import numpy as np, soundfile as sf
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt
from moods import MOODS
from produce import recorded
import spoken

SR, KBPS, LOUD = 44100, 40, -18.0
HOP = SR // 100


def filt(y, kind, f, o=2):
    return sosfilt(butter(o, f, kind, fs=SR, output='sos'), y)


def frames(y):
    n = len(y) // HOP
    return 10 * np.log10((y[:n * HOP].reshape(n, HOP) ** 2).mean(1) + 1e-12)


def loudness(y):
    """Gated loudness in LUFS, after ITU-R BS.1770."""
    if len(y) < SR:
        y = np.tile(y, SR // max(1, len(y)) + 1)
    k = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], y)
    k = lfilter([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621], k)
    c = np.concatenate([[0], np.cumsum(k * k)])
    w, h = int(0.4 * SR), int(0.1 * SR)
    e = np.array([(c[i + w] - c[i]) / w for i in range(0, len(k) - w + 1, h)])
    db = lambda v: -0.691 + 10 * np.log10(v + 1e-12)
    e = e[db(e) > -70]
    if not len(e):
        return -40.0
    e = e[db(e) > db(e.mean()) - 10]
    return float(db(e.mean()))


def fade(y, a=0.008, b=0.04):
    y = y.copy()
    i, j = min(int(a * SR), len(y) // 4), min(int(b * SR), len(y) // 4)
    y[:i] *= np.linspace(0, 1, i)
    y[len(y) - j:] *= np.linspace(1, 0, j)
    return y


def tidy(y, longest=1.5, keep=1.1):
    """Trim silence at both ends and shorten dead air, leaving room for breaths."""
    y = filt(y, 'highpass', 65)
    db = frames(y)
    on = db > max(np.percentile(db, 95) - 40, -62)
    idx = np.where(on)[0]
    if not len(idx):
        return y
    s, e = max(0, idx[0] - 5), min(len(db), idx[-1] + 14)
    cuts, i = [s], idx[0]
    while i < idx[-1]:
        j = i
        while not on[j]:
            j += 1
        if (j - i) / 100 > longest:
            cuts += [i + int(keep * 50), j - int(keep * 50)]
        i = j + 1
    cuts.append(e)
    parts = [y[a * HOP:b * HOP] for a, b in zip(cuts[::2], cuts[1::2])]
    out = parts[0]
    for p in parts[1:]:
        f = min(HOP * 3, len(out), len(p))
        r = np.linspace(0, 1, f)
        out = np.concatenate([out[:-f], out[-f:] * (1 - r) + p[:f] * r, p[f:]])
    return fade(out)


def compress(y, thr=-18, ratio=1.8):
    h = HOP // 2
    n = len(y) // h + 1
    e = 10 * np.log10((np.pad(y, (0, n * h - len(y))).reshape(n, h) ** 2).mean(1) + 1e-12)
    g = -np.maximum(0, e - thr) * (1 - 1 / ratio)
    s, c = np.zeros(n), 0.0
    for i in range(n):
        c += (g[i] - c) * (0.5 if g[i] < c else 0.035)
        s[i] = c
    return y * 10 ** (np.interp(np.arange(len(y)), np.arange(n) * h + h / 2, s) / 20)


def limit(y, ceil=0.84):
    w = HOP * 2 + 1
    g = np.minimum(1, ceil / (maximum_filter1d(np.abs(y), w) + 1e-9))
    g = np.minimum(uniform_filter1d(g, w), ceil / (np.abs(y) + 1e-9))
    return y * g


def room(sec, damp, pre=0.015):
    n = int(sec * SR)
    h = np.random.default_rng(11).standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    h = np.concatenate([np.zeros(int(pre * SR)), filt(filt(h, 'lowpass', damp), 'highpass', 200)])
    return h / np.sqrt((h ** 2).sum())


ROOMS = {'small': room(0.3, 5000, 0.006), 'hall': room(1.3, 3800, 0.025), 'vast': room(2.0, 3200, 0.04)}


def verb(y, k, wet):
    w = fftconvolve(y, ROOMS[k])
    return np.pad(y, (0, len(w) - len(y))) + wet * w


def drive(y, k):
    return np.tanh(y / (np.abs(y).max() + 1e-9) * k) / np.tanh(k)


def hiss(n, rng, lo, hi, g):
    return fade(filt(rng.standard_normal(n), 'bandpass', [lo, hi]) * g, 0.03, 0.08)


def effect(y, l, rng):
    """How the voice reaches the listener. Returns the sound and a level offset."""
    fx = l['fx']
    if fx == 'radio':
        y = np.pad(drive(filt(y, 'bandpass', [350, 3300], 3), 2.0) * 0.5, (int(0.08 * SR), int(0.1 * SR)))
        if 'break' in l['dir']:  # a failing signal, never so far gone that words are lost
            t = np.arange(len(y)) / SR
            dip = np.clip(np.sin(t * 5.1 + rng.random() * 6) * np.sin(t * 2.3) * 1.6 - 0.6, 0, 0.6)
            y = y * (1 - dip) + hiss(len(y), rng, 700, 3500, 0.05) * dip
        click = hiss(int(0.06 * SR), rng, 900, 4000, 0.12)
        y = y + hiss(len(y), rng, 700, 3500, 0.012)
        y[:len(click)] += click
        y[-len(click):] += click
        return y, -1.0
    if fx == 'phone':
        return drive(filt(y, 'bandpass', [300, 3500], 3), 1.6), -1.0
    if fx == 'tape':
        y = verb(drive(filt(y, 'bandpass', [140, 6500]), 1.3) * 0.5, 'small', 0.1)
        return y + hiss(len(y), rng, 2000, 8000, 0.003), -0.5
    if fx == 'far':
        return verb(filt(y, 'bandpass', [180, 4200]), 'hall', 0.3), -2.5
    if fx in ('echo', 'mind'):
        out = np.pad(y, (0, int(0.8 * SR)))
        soft = filt(y, 'lowpass', 3000)
        for d, g in ((0.24, 0.3), (0.48, 0.16), (0.72, 0.08)):
            i = int(d * SR)
            out[i:i + len(y)] += soft * g
        return verb(out, 'vast', 0.25), -1.0
    if fx:
        raise ValueError(fx)
    return y, 0.0


def gain(l, take, rest):
    """The mood sets the level; a little of the take's own dynamics survives."""
    g = MOODS[l['mood']]['gain']
    if spoken.soft(l):
        g = min(g, -2.5 if re.search(r'whisper|hush|barely', l['dir'], re.I) else -1.2)
    if l['kind'] in ('note', 'ask'):
        g *= 0.6
    return float(np.clip(g + np.clip((take['lvl'] - rest) * 0.2, -1.2, 1.2), -4, 3))


def master(y, l, g):
    rng = np.random.default_rng(zlib.crc32(l['id'].encode()))
    y = tidy(y)
    y = compress(y * 10 ** ((-20 - loudness(y)) / 20))
    y = y + 0.1 * filt(y, 'bandpass', [2500, 6000], 1)
    y, off = effect(y, l, rng)
    if l['fx']:
        db = frames(y)
        y = fade(y[:(np.where(db > db.max() - 48)[0][-1] + 1) * HOP], 0.005, 0.08)
    return limit(y * 10 ** ((LOUD + g + off - loudness(y)) / 20)).astype(np.float32)


def encode(y):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '24000', '-c:a', 'libmp3lame',
                           '-b:a', f'{KBPS}k', '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=y.tobytes(), capture_output=True, check=True).stdout


def one(a):
    l, path, g = a
    y, sr = sf.read(path + '.flac', dtype='float64')
    if sr != SR:
        d = math.gcd(sr, SR)
        y = resample_poly(y, SR // d, sr // d)
    y = master(y, l, g)
    return l['ch'], l['id'], encode(y), int(len(y) / SR * 1000)


def main():
    q, lines, out = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    have = recorded(q)
    lost = [l for l in lines if l['id'] not in have]
    if lost and 'partial' not in sys.argv:
        sys.exit(f"{len(lost)} lines are not recorded, e.g. {lost[0]['id']}: {lost[0]['text']}")
    lines = [l for l in lines if l['id'] in have]
    lv = defaultdict(list)
    for l in lines:
        lv[l['voice']].append(have[l['id']][1]['lvl'])
    rest = {v: float(np.median(x)) for v, x in lv.items()}
    with Pool() as p:
        done = p.map(one, [(l, have[l['id']][0], gain(l, have[l['id']][1], rest[l['voice']])) for l in lines], chunksize=8)
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith('.bin'):
            os.remove(os.path.join(out, f))
    size = 0
    for ch in sorted({d[0] for d in done}):
        idx, blob, at = {}, [], 0
        for c, i, b, ms in done:
            if c == ch:
                idx[i] = [at, len(b), ms]
                blob.append(b)
                at += len(b)
        head = json.dumps(idx, separators=(',', ':')).encode()
        data = b'HOLV' + struct.pack('<I', len(head)) + head + b''.join(blob)
        open(f'{out}/{ch:02d}.bin', 'wb').write(data)
        size += len(data)
    print(f'{len(done)} clips, {sum(d[3] for d in done) / 60000:.1f} min, {size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
