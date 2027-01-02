"""Masters the rendered takes and packs them one file per chapter.

  python pack.py <work dir> lines.json

Each take is levelled, given its treatment (mindspeech, radio) and encoded on its own,
so the game decodes only the line it is about to play.
Writes games/left-hand-of-darkness/assets/voice/cNN.bin and js/voices.js.
"""
import sys, os, json, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cast import EMO

WORK, LINES = sys.argv[1:3]
GAME = os.path.normpath(os.path.join(HERE, '../../../games/left-hand-of-darkness'))
KBPS = os.environ.get('KBPS', '32')
OUT = f'{GAME}/assets/voice'; os.makedirs(OUT, exist_ok=True); os.makedirs(f'{WORK}/mp3', exist_ok=True)
filt = lambda x, kind, f, sr: sosfilt(butter(2, f, kind, fs=sr, output='sos'), x)


def reverb(x, sr, sec, wet):
    r = np.random.default_rng(1); n = int(sr * sec); t = np.arange(n) / sr
    ir = filt(r.standard_normal(n), 'low', 4000, sr) * np.exp(-t * 6.9 / sec); ir /= np.sqrt((ir ** 2).sum())
    y = np.concatenate([x, np.zeros(n)]); return y + fftconvolve(y, ir)[:len(y)] * wet


def treat(x, sr, l):
    x = filt(x, 'high', 70, sr)
    x = x + .15 * filt(x, 'band', [2500, 6000], sr)
    # level by the loud parts, then the direction's own offset
    h = sr // 20; e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)) if len(x) >= h else np.array([np.sqrt((x ** 2).mean())])
    lvl = np.sqrt((np.sort(e)[len(e) // 2:] ** 2).mean()) + 1e-6
    x = x / lvl * .16 * 10 ** (EMO[l['e']][2] / 20)
    fx = l.get('fx')
    if fx == 'mind':
        d = int(sr * .11); y = np.concatenate([x, np.zeros(d * 3)])
        for k, g in ((1, .35), (2, .18), (3, .08)): y[d * k:d * k + len(x)] += x * g
        x = reverb(y, sr, 1.6, .45)[:len(x) + sr]
    elif fx == 'radio':
        x = np.tanh(filt(x, 'band', [350, 3200], sr) * 3) * .4
        x = x + filt(np.random.default_rng(2).standard_normal(len(x)), 'band', [1000, 4000], sr) * .006
    elif l['w'] in ('myth', 'tuhulme', 'tree', 'dead', 'hode'):
        x = reverb(x, sr, 1.4, .25)[:len(x) + sr // 2]
    x = np.tanh(x * 1.1) / 1.1
    f = min(len(x) // 4, sr // 100); x[:f] *= np.linspace(0, 1, f); g = min(len(x) // 4, sr // 20); x[-g:] *= np.linspace(1, 0, g)
    return x


def enc(l):
    src, dst = f"{WORK}/takes/{l['id']}.flac", f"{WORK}/mp3/{l['id']}.mp3"
    if not os.path.exists(src): return l['id'], None
    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
        x, sr = sf.read(src); x = treat(x, sr, l)
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            sf.write(t.name, x, sr)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', KBPS + 'k', '-write_xing', '0', '-id3v2_version', '0', dst], check=True)
        open(dst + '.d', 'w').write(str(round(len(x) / sr, 2)))
    return l['id'], (open(dst, 'rb').read(), float(open(dst + '.d').read()))


lines = json.load(open(LINES))
with ThreadPoolExecutor(4) as ex: done = dict(ex.map(enc, {l['id']: l for l in lines}.values()))
index, total, secs, missing = {}, 0, 0, 0
for ch in sorted({l['ch'] for l in lines}):
    f = f'c{ch:02d}'; blob = bytearray(); tab = {}
    for l in lines:
        if l['ch'] != ch or l['id'] in tab: continue
        if not done[l['id']]: missing += 1; continue
        b, d = done[l['id']]; tab[l['id']] = [len(blob), len(b), d]; blob += b; secs += d
    open(f'{OUT}/{f}.bin', 'wb').write(blob); index[f] = tab; total += len(blob)
open(f'{GAME}/js/voices.js', 'w').write('// Written by tests/left-hand-of-darkness/voice/pack.py: [offset, bytes, seconds] of each line in assets/voice/cNN.bin\nexport const VOICES = ' + json.dumps(index, separators=(',', ':')) + ';\n')
print(f'{sum(len(t) for t in index.values())} lines, {secs / 60:.1f} min, {total / 1e6:.1f} MB, {missing} missing')
