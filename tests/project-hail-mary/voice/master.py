"""Tidies and masters each chosen take."""
import math, os, subprocess, tempfile
import numpy as np, soundfile as sf, pyloudnorm
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 44100
TARGET = -18.0


def ff(a, chain):
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/i.wav', a, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', d + '/i.wav', '-af', chain, '-ar', str(SR), '-ac', '1', '-c:a', 'pcm_f32le', d + '/o.wav'], check=True)
        return sf.read(d + '/o.wav', dtype='float32')[0]


def filt(a, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), a).astype('float32')


def tidy(a, sr, cut=False, longest=1.1):
    """Bring to the working rate, trim the edges and shorten any overlong pause."""
    if sr != SR: g = math.gcd(sr, SR); a = resample_poly(a, SR // g, sr // g)
    a = a.astype('float32'); n = SR // 100; fr = len(a) // n
    if fr < 5: return a
    db = 20 * np.log10(np.sqrt((a[:fr * n].reshape(fr, n) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 42, -60))[0]
    if not len(on): return a
    s, t = max(0, on[0] - 5) * n, min(len(a), (on[-1] + (4 if cut else 15)) * n)
    parts, at, keep = [], s, int(longest * 100)
    for i, j in zip(on[:-1], on[1:]):
        if j - i > keep + 20:
            h = keep // 2 * n
            parts.append(a[at:i * n + h]); at = j * n - h
    parts.append(a[at:t])
    x = int(SR * 0.02); out = parts[0]
    for p in parts[1:]:
        r = np.linspace(0, 1, x, dtype='float32')
        out = np.concatenate([out[:-x], out[-x:] * (1 - r) + p[:x] * r, p[x:]])
    return out


def room(a, secs, wet, seed=1, damp=5000):
    rng = np.random.default_rng(seed); n = int(SR * secs)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(ir, 'low', damp); ir[:int(SR * 0.012)] = 0; ir /= np.sqrt((ir ** 2).sum())
    tail = fftconvolve(a, ir)[:len(a) + n]
    out = np.zeros(len(tail), 'float32'); out[:len(a)] = a
    return out + wet * tail.astype('float32')


def comb(a, ms, g):
    d = int(SR * ms / 1000); o = a.copy(); o[d:] += g * a[:-d]; return o


TONES = [57, 60, 62, 64, 67, 71]
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
LOW = {'sad', 'despair', 'guilt', 'wistful', 'weary', 'grief', 'plead'}
HIGH = {'joy', 'excite', 'eager', 'panic', 'surprise'}


def env(a, ms=25):
    return uniform_filter1d(np.abs(a), max(1, int(SR * ms / 1000)))


def tone(f, n, harm=(1, .45, .2, .08)):
    """A soft, breathy organ-like voice following the frequency track f."""
    ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(g * np.sin(ph * (k + 1)) for k, g in enumerate(harm))


def contour(a):
    import parselmouth
    x = resample_poly(a, 160, 441).astype('float64')
    p = parselmouth.Sound(x, 16000).to_pitch_ac(time_step=0.02, pitch_floor=70, pitch_ceiling=600)
    f = p.selected_array['frequency']; t = p.xs()
    ok = f > 0
    if ok.sum() < 3: return np.full(len(a), 160.0), np.zeros(len(a))
    m = 69 + 12 * np.log2(f[ok] / 440)
    scale = np.array([n + 12 * o for o in range(-2, 4) for n in TONES])
    q = scale[np.abs(m[:, None] - scale[None]).argmin(1)].astype(float)
    from scipy.ndimage import median_filter
    q = median_filter(q, 7, mode='nearest')
    tt = np.arange(len(a)) / SR
    track = uniform_filter1d(np.interp(tt, t[ok], q), int(SR * 0.06))
    voiced = uniform_filter1d(np.interp(tt, t, ok.astype(float)), int(SR * 0.04))
    return hz(track), voiced


def eridian(a, extras, key):
    """Rocky's translated voice: the speech stays clear, with the chords he actually sang humming beneath it."""
    import zlib
    seed = zlib.crc32((key or 'x').encode()); rng = np.random.default_rng(seed)
    mood = extras[-1] if extras else ''
    shift = 0.5 if mood in LOW else 2.0 if mood in HIGH else 1.0
    f, v = contour(a)
    e = env(a, 40); e = e / (np.percentile(e, 98) + 1e-9)
    n = len(a); t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t)
    base = f * (2 if np.median(f) < 200 else 1) * (0.5 if shift < 1 else 1)
    third = 1.5 if seed % 2 else 1.25
    pad = tone(base * vib, n) * 0.6 + tone(base * third * vib, n) * 0.4 + tone(base * 2 * vib, n) * (0.35 if shift > 1 else 0.15)
    pad = filt((pad * np.minimum(1.2, e) * v).astype('float32'), 'low', 3200)
    rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-9
    voice = comb(ff(a, 'highpass=f=110,equalizer=f=1800:t=q:w=1.2:g=1.5'), 4.3, 0.10)
    out = voice + pad * (rms(voice) / rms(pad)) * 0.16
    # a brief sung chord opens the line
    L = int(SR * 0.26); tt = np.arange(L) / SR
    notes = rng.choice(TONES, 3 if seed % 3 else 2, replace=False) + (-12 if shift < 1 else 12 if shift > 1 else 0)
    shape = np.minimum(1, tt / 0.03) * np.exp(-tt * 9)
    lead = sum(tone(np.full(L, hz(m + 12)) * (1 + 0.02 * np.exp(-tt * 30)), L) for m in notes) * shape
    lead = lead / (np.abs(lead).max() + 1e-9) * np.abs(voice).max() * 0.32
    off = int(SR * 0.17)
    y = np.zeros(n + off, 'float32'); y[:L] += lead[:len(y)]; y[off:] += out
    return y


def colour(a, fx, extras=(), key=''):
    if fx == 'narr': return ff(a, 'equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3500:t=q:w=1.2:g=1')
    if fx == 'rocky': return eridian(a, list(extras), key)
    if fx == 'comp': return room(comb(ff(a, 'highpass=f=140,equalizer=f=2500:t=q:w=1:g=1.5'), 6, 0.14), 0.35, 0.08)
    if fx == 'tv': return room(np.tanh(filt(filt(a, 'high', 220), 'low', 5200) * 1.8).astype('float32'), 0.3, 0.08)
    return a


def treat(a, extras):
    if 'radio' in extras: a = comb(filt(filt(a, 'high', 280, 2), 'low', 4800, 2), 6, 0.1)
    if 'suit' in extras: a = comb(ff(a, 'highpass=f=150,equalizer=f=900:t=q:w=1.5:g=2.5,lowpass=f=7000'), 2.3, 0.22)
    if 'muffle' in extras: a = room(filt(a, 'low', 1800), 0.5, 0.2)
    return a


def loudness(a):
    m = pyloudnorm.Meter(SR, block_size=0.2)
    x = a if len(a) > SR * 0.5 else np.tile(a, int(np.ceil(SR * 0.5 / max(1, len(a)))))
    return m.integrated_loudness(x.astype('float64'))


def limit(a, ceil=0.7):
    """Look-ahead peak limiting, so the soft ceiling after it has little left to do."""
    w = int(SR * 0.012); g = np.minimum(1, ceil / np.maximum(np.abs(a), 1e-6))
    return a * uniform_filter1d(minimum_filter1d(g, 2 * w + 1), w)


def master(a, fx, extras, db, key=''):
    a = filt(a, 'high', 70)
    a = a / (np.abs(a).max() + 1e-9) * 0.5
    a = treat(colour(a, fx, extras, key), extras)
    a = ff(a, 'deesser=i=0.3,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1')
    g = 10 ** ((TARGET + db - loudness(a)) / 20)
    a = limit(a * min(g, 16)).astype('float32')
    # soft ceiling at -1.5 dBFS
    c = 0.84; k = 0.6; o = np.abs(a) > k
    a[o] = np.sign(a[o]) * (k + (c - k) * np.tanh((np.abs(a[o]) - k) / (c - k)))
    fi, fo = int(SR * 0.008), int(SR * (0.015 if 'cut' in extras else 0.06))
    a[:fi] *= np.linspace(0, 1, fi); a[-fo:] *= np.linspace(1, 0, fo)
    return np.concatenate([np.zeros(int(SR * 0.03), 'float32'), a, np.zeros(int(SR * 0.05), 'float32')]).astype('float32')


def mp3(a, kbps=48):
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/i.wav', a, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', d + '/i.wav', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                        '-write_xing', '0', '-id3v2_version', '0', d + '/o.mp3'], check=True)
        return open(d + '/o.mp3', 'rb').read()
