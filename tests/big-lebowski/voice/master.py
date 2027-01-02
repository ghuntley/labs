"""Tidies and masters each chosen take."""
import math, os, subprocess, tempfile
import numpy as np, soundfile as sf, pyloudnorm
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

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
    s, t = max(0, on[0] - 4) * n, min(len(a), (on[-1] + (4 if cut else 10)) * n)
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


def room(a, secs, wet, seed=1, damp=5000, tail=0.2):
    rng = np.random.default_rng(seed); n = int(SR * secs)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(ir, 'low', damp); ir[:int(SR * 0.012)] = 0; ir /= np.sqrt((ir ** 2).sum())
    rv = fftconvolve(a, ir)[:len(a) + min(n, int(SR * tail))]
    out = np.zeros(len(rv), 'float32'); out[:len(a)] = a
    return out + wet * rv.astype('float32')


def comb(a, ms, g):
    d = int(SR * ms / 1000); o = a.copy(); o[d:] += g * a[:-d]; return o


def sat(a, k): return (np.tanh(a * k) / k).astype('float32')


def hiss(a, db, lo=2000, hi=8000):
    n = filt(np.random.default_rng(7).standard_normal(len(a)), 'band', [lo, hi])
    return a + (n / (np.sqrt((n ** 2).mean()) + 1e-9) * 10 ** (db / 20)).astype('float32')


def colour(a, fx):
    """The filters a line can ask for in the script."""
    if fx == 'narr': return ff(a, 'equalizer=f=160:t=q:w=1:g=1.8,equalizer=f=3200:t=q:w=1.2:g=1')
    if fx == 'phone': return hiss(sat(filt(filt(a, 'high', 380, 3), 'low', 3200, 3), 4), -62, 800, 3000)
    if fx == 'tv': return room(comb(sat(filt(filt(a, 'high', 300, 2), 'low', 4200, 2), 2.5), 2.5, 0.25), 0.35, 0.12)
    if fx == 'radio': return room(sat(ff(filt(filt(a, 'high', 180, 2), 'low', 5500, 2), 'equalizer=f=1800:t=q:w=1:g=3'), 3), 0.25, 0.08)
    if fx == 'door': return room(filt(a, 'low', 1100, 3), 0.6, 0.25)
    if fx == 'echo':
        b = np.concatenate([a, np.zeros(int(SR * 0.9), 'float32')])
        for d, g in ((0.28, 0.35), (0.56, 0.18)):
            k = int(SR * d); b[k:k + len(a)] += g * filt(a, 'low', 3000)
        return room(b, 2.2, 0.35, tail=0.5)
    if fx == 'tape': return hiss(sat(ff(filt(filt(a, 'high', 250, 2), 'low', 3800, 2), 'vibrato=f=3:d=0.02'), 3), -58, 1500, 6000)
    return a


def treat(a, extras): return a


def loudness(a):
    m = pyloudnorm.Meter(SR, block_size=0.2)
    x = a if len(a) > SR * 0.5 else np.tile(a, int(np.ceil(SR * 0.5 / max(1, len(a)))))
    return m.integrated_loudness(x.astype('float64'))


def master(a, fx, extras, db):
    a = filt(a, 'high', 70)
    a = a / (np.abs(a).max() + 1e-9) * 0.5
    a = treat(colour(a, fx), extras)
    a = ff(a, 'deesser=i=0.3,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1')
    g = 10 ** ((TARGET + db - loudness(a)) / 20)
    a = a * min(g, 16)
    # soft ceiling at -1.5 dBFS
    c = 0.84; k = 0.6; o = np.abs(a) > k
    a[o] = np.sign(a[o]) * (k + (c - k) * np.tanh((np.abs(a[o]) - k) / (c - k)))
    fi, fo = int(SR * 0.008), int(SR * (0.015 if 'cut' in extras else 0.06))
    a[:fi] *= np.linspace(0, 1, fi); a[-fo:] *= np.linspace(1, 0, fo)
    return np.concatenate([np.zeros(int(SR * 0.02), 'float32'), a, np.zeros(int(SR * 0.03), 'float32')]).astype('float32')


def mp3(a, kbps=40):
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/i.wav', a, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', d + '/i.wav', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                        '-write_xing', '0', '-id3v2_version', '0', d + '/o.mp3'], check=True)
        return open(d + '/o.mp3', 'rb').read()
