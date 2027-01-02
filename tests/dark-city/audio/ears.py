#!/usr/bin/env python3
"""Machine listening for review: AudioSet tags (CED) and text-audio similarity (CLAP).
Used only to check renders; nothing here ships.   python3 ears.py files...
Needs the models installed by `build.sh review`."""
import os, sys, subprocess
import numpy as np

WORK = os.environ.get('DC_WORK', '/tmp/dc')
_ced, _clap = None, {}


def load(path, sr=48000, start=0, dur=0):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start)] + (['-t', str(dur)] if dur else []) + ['-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()


def resample(x, a, b):
    if a == b: return x
    from scipy.signal import resample_poly
    from math import gcd
    g = gcd(a, b); return resample_poly(x, b // g, a // g).astype(np.float32)


def tags(x, sr=48000, k=6):
    global _ced
    import sherpa_onnx as so
    if _ced is None:
        cfg = so.AudioTaggingConfig(model=so.AudioTaggingModelConfig(ced=f'{WORK}/ced/model.onnx', num_threads=4), labels=f'{WORK}/ced/class_labels_indices.csv', top_k=20)
        _ced = so.AudioTagging(cfg)
    y = resample(np.asarray(x, np.float32), sr, 16000)
    if len(y) < 32000: y = np.concatenate([y, np.zeros(32000 - len(y), np.float32)])
    acc = {}
    n = max(1, len(y) // 160000)
    for i in range(min(n, 4)):
        s = _ced.create_stream(); s.accept_waveform(16000, y[i * 160000:(i + 1) * 160000 + (160000 if i == min(n, 4) - 1 else 0)][:320000])
        for e in _ced.compute(s, 20): acc[e.name] = acc.get(e.name, 0) + e.prob / min(n, 4)
    return sorted(acc.items(), key=lambda e: -e[1])[:k]


def _mel():
    def hz2mel(f):
        f = np.asarray(f, float); m = f / (200 / 3); hi = f >= 1000
        return np.where(hi, 15 + np.log(np.maximum(f, 1) / 1000) / (np.log(6.4) / 27), m)
    def mel2hz(m):
        return np.where(m >= 15, 1000 * np.exp((np.log(6.4) / 27) * (m - 15)), m * 200 / 3)
    pts = mel2hz(np.linspace(hz2mel(50), hz2mel(14000), 66)); fr = np.linspace(0, 24000, 513)
    fb = np.zeros((513, 64))
    for i in range(64):
        l, c, r = pts[i:i + 3]
        fb[:, i] = np.maximum(0, np.minimum((fr - l) / (c - l), (r - fr) / (r - c))) * 2 / (r - l)
    return fb


class Clap:
    def __init__(s, name='clap-htsat-unfused'):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        d = f'{WORK}/{name}'
        o = ort.SessionOptions(); o.intra_op_num_threads = 4
        s.a = ort.InferenceSession(f'{d}/audio_model.onnx', o); s.t = ort.InferenceSession(f'{d}/text_model_quantized.onnx', o)
        s.tok = Tokenizer.from_file(f'{d}/tokenizer.json'); s.fb = _mel(); s.cache = {}
        s.win = np.hanning(1025)[:-1]

    def feat(s, x):
        N = 480000; x = np.asarray(x, np.float64)
        if len(x) > N: x = x[:N]
        elif len(x) < N:
            x = np.tile(x, N // len(x)); x = np.pad(x, (0, N - len(x)))
        x = np.pad(x, 512, mode='reflect')
        fr = np.lib.stride_tricks.sliding_window_view(x, 1024)[::480] * s.win
        p = np.abs(np.fft.rfft(fr, axis=1)) ** 2
        return (10 * np.log10(np.maximum(p @ s.fb, 1e-10)))[None, None].astype(np.float32)

    def audio(s, x, sr=48000):
        x = resample(np.asarray(x, np.float32), sr, 48000)
        n = max(1, min(4, len(x) // 480000)); e = 0
        for i in range(n):
            o = int(i * max(0, len(x) - 480000) / max(1, n - 1)) if n > 1 else 0
            v = s.a.run(None, {'input_features': s.feat(x[o:o + 480000])})[0][0]; e = e + v / np.linalg.norm(v)
        return e / np.linalg.norm(e)

    def text(s, t):
        if t not in s.cache:
            v = s.t.run(None, {'input_ids': np.array([s.tok.encode(t).ids], np.int64)})[0][0]; s.cache[t] = v / np.linalg.norm(v)
        return s.cache[t]


def clap(name='clap-htsat-unfused'):
    if name not in _clap: _clap[name] = Clap(name)
    return _clap[name]


def fmt(t): return ', '.join(f'{n} {p:.2f}' for n, p in t)


if __name__ == '__main__':
    for f in sys.argv[1:]:
        x = load(f, 48000, 0, 60)
        print(f'{os.path.basename(f)} ({len(x)/48000:.1f}s): {fmt(tags(x))}', flush=True)
