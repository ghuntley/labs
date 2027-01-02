#!/usr/bin/env python3
"""Writes one pack of MP3 clips per chapter and games/the-hangover/js/sound/voices.js.

  pack.py script.json PARTS_DIR

Clip entry: [offset, bytes, seconds, mouth, check]. `mouth` holds 25 frames a second, one character each:
openness in six steps times three mouth shapes. `check` is a hash of the text, so stale recordings are caught.
Lip sync tracks from align.py are gathered into assets/sound/lips/<chapter>.json.
"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
OUT = os.path.join(ROOT, 'games/the-hangover/assets/sound/voice')
RATE, KBPS, FPS = 24000, 40, 25
ALPHA = 'ABCDEFGHIJKLMNOPQR'

def check(s):
    h = 0x811c9dc5
    b = s.encode('utf-16-le')
    for i in range(0, len(b), 2): h = ((h ^ (b[i] | b[i + 1] << 8)) * 0x01000193) & 0xffffffff
    return h & 0xffffff

def encode(a):
    with tempfile.NamedTemporaryFile(suffix='.mp3') as f:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k',
                        '-write_xing', '0', '-id3v2_version', '0', f.name], input=a.astype('<f4').tobytes(), check=True)
        return open(f.name, 'rb').read()

def mouth(a):
    n = RATE // FPS; m = max(1, len(a) // n); fr = a[:m * n].reshape(m, n) if len(a) >= n else np.zeros((1, n), np.float32)
    db = 10 * np.log10((fr ** 2).mean(1) + 1e-10); top = np.percentile(db, 95)
    o = np.clip((db - (top - 26)) / 24, 0, 1)
    sp = np.abs(np.fft.rfft(fr * np.hanning(n), axis=1)); f = np.fft.rfftfreq(n, 1 / RATE)
    band = lambda lo, hi: sp[:, (f >= lo) & (f < hi)].sum(1) + 1e-6
    tilt = np.log(band(1400, 3200) / band(250, 900))   # bright vowels spread the lips, dark ones round them
    mid = np.median(tilt[o > 0.3]) if (o > 0.3).any() else 0
    out, v = [], 0.0
    for x, t in zip(o, tilt):
        v += (x - v) * (0.75 if x > v else 0.5)
        q = int(round(v * 5)); shape = 0 if q == 0 else 1 if t < mid - 0.6 else 2 if t > mid + 0.6 else 0
        out.append(ALPHA[shape * 6 + q])
    return ''.join(out)

def clip(path):
    a, sr = sf.read(path, dtype='float32'); assert sr == RATE
    return encode(a), round(len(a) / RATE, 2), mouth(a)

def main(script, src):
    S = [l for l in json.load(open(script)) if os.path.exists(os.path.join(src, l['id'] + '_0.wav'))]
    ids = sorted({l['id'] for l in S})
    with ThreadPoolExecutor(4) as ex: C = dict(zip(ids, ex.map(lambda i: clip(os.path.join(src, i + '_0.wav')), ids)))
    os.makedirs(OUT, exist_ok=True); packs = {}
    for l in S:
        data, dur, mo = C[l['id']]; pk = packs.setdefault(l['ch'], {'data': bytearray(), 'clips': {}, 'at': {}})
        if l['id'] not in pk['at']: pk['at'][l['id']] = len(pk['data']); pk['data'] += data
        pk['clips'][l['line']] = [pk['at'][l['id']], len(data), dur, mo, check(l['text'])]
        lf = os.path.join(src, l['id'] + '.lips.json')
        if os.path.exists(lf): pk.setdefault('lips', {})[l['line']] = json.load(open(lf))
    rows, total, secs = [], 0, 0
    for ch, pk in packs.items():
        if pk.get('lips'):
            ld = os.path.join(OUT, '..', 'lips'); os.makedirs(ld, exist_ok=True)
            open(os.path.join(ld, ch + '.json'), 'w').write('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))}' for k, v in pk['lips'].items()) + '\n}\n')
        open(os.path.join(OUT, ch + '.mp3'), 'wb').write(pk['data']); total += len(pk['data']); secs += sum(c[2] for c in pk['clips'].values())
        rows.append(f'{json.dumps(ch)}:{{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))}' for k, v in pk['clips'].items()) + '}')
    open(os.path.join(ROOT, 'games/the-hangover/js/sound/voices.js'), 'w').write(
        '// Written by tests/the-hangover/sound/voice/pack.py.\n// [offset, bytes, seconds, mouth, check] into assets/sound/voice/<chapter>.mp3\nexport const VOICED = {\n' + ',\n'.join(rows) + '\n};\n')
    print(f'{len(S)} clips in {len(packs)} chapters, {secs / 60:.1f} min, {total / 1e6:.1f} MB')

if __name__ == '__main__': main(*sys.argv[1:3])
