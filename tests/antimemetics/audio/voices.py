"""Masters rendered voice takes and packs them per chapter.

  node tests/antimemetics/compile.mjs --lines /tmp/lines.json
  python tests/antimemetics/audio/voices.py QUEUE /tmp/lines.json

QUEUE/out/<phase>/<id>.zip holds meta.json and takes.flac; QUEUE/jobs/<phase>.json the jobs.
Each chapter becomes assets/voice/<chapter>.bin: one small mono MP3 per line, end to end,
so the game fetches a chapter at once and decodes only the lines it is about to play.
js/voices.js maps line id -> [byte offset, byte length, seconds].
"""
import glob, io, json, os, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/antimemetics')
SR = 44100
CACHE = os.environ.get('VOICE_CACHE', '/tmp/am-voice-cache2')


def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)


def loud(x):
    """Level of the voiced part, in dBFS."""
    n = SR // 20; fr = x[:len(x) // n * n].reshape(-1, n)
    if not len(fr): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
    e = np.sqrt((fr ** 2).mean(1)); e = e[e > e.max() * 0.15]
    return 20 * np.log10(np.sqrt(np.mean(e ** 2)) + 1e-9)


def trim(x):
    n = SR // 100; fr = x[:len(x) // n * n].reshape(-1, n)
    e = np.sqrt((fr ** 2).mean(1)); on = np.where(e > max(e.max() * 0.012, 3e-4))[0]
    if not len(on): return x
    return x[max(0, (on[0] - 6) * n):(on[-1] + 18) * n]


def tighten(x, keep=1.3):
    """Shorten silences inside a line that outstay a dramatic pause."""
    n = SR // 100; e = np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1))
    if not len(e): return x
    quiet = e < e.max() * 0.03; out, last, i = [], 0, 0
    while i < len(quiet):
        if not quiet[i]: i += 1; continue
        j = i
        while j < len(quiet) and quiet[j]: j += 1
        if i > 0 and j < len(quiet) and (j - i) / 100 > keep:
            h = int(keep * 50); out.append(x[last:(i + h) * n]); last = (j - h) * n
        i = j
    return np.concatenate(out + [x[last:]]) if out else x


def room(x, wet, t60, seed=1):
    r = np.random.default_rng(seed); n = int(SR * t60)
    ir = r.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n); ir = filt(ir, 'low', 4000); ir /= np.sqrt((ir ** 2).sum())
    m = len(x) + n; k = 1 << (m - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, k) * np.fft.rfft(ir, k), k)[:m]
    return np.concatenate([x, np.zeros(n)]) + wet * y


def lower(x, st):
    """Pitch down by resampling, then keep the length by overlapping grains."""
    f = 2 ** (st / 12); hop, win = 1024, 4096; w = np.hanning(win)
    out = np.zeros(len(x) + win); src = int(win * f); pos = np.linspace(0, src - 1, win)
    for i in range(0, len(x) - src, hop): out[i:i + win] += np.interp(pos, np.arange(src), x[i:i + src]) * w
    return out[:len(x)] / 2


def treat(x, who):
    if who == 'rec':  # a recording played back in a small room
        x = filt(filt(x, 'high', 220), 'low', 5200); return room(np.tanh(x * 1.8) / 1.8, 0.12, 0.4)
    if who == 'operator':
        t = np.arange(len(x)) / SR; x = filt(filt(x, 'high', 300), 'low', 4000)
        return room(x * (0.8 + 0.2 * np.sin(2 * np.pi * 70 * t)), 0.2, 0.8)
    if who == 'entity':
        return room(x + 0.7 * lower(x, -7) + 0.25 * lower(x, -12), 0.35, 1.8)
    if who in ('hollow', 'hollowf'):
        d = int(SR * 0.09); y = np.concatenate([x, np.zeros(d)]); y[d:] += 0.35 * lower(x, -3)
        return room(y, 0.3, 1.4)
    if who == 'victim':
        return room(filt(x, 'high', 180), 0.25, 1.0)
    return x


def master(x, who, gain):
    x = tighten(trim(filt(x.astype(np.float64), 'high', 70)))
    x = x * 10 ** ((-19 + 0.6 * gain - loud(x)) / 20)
    x = treat(x, who)
    x = x * 10 ** ((-19 + 0.6 * gain - loud(x)) / 20)
    x = trim(x) if who in ('rec', 'operator', 'entity', 'hollow', 'hollowf', 'victim') else x
    # soft knee above -4 dBFS
    k = 0.63; a = np.abs(x); over = a > k
    x[over] = np.sign(x[over]) * (k + (0.95 - k) * np.tanh((a[over] - k) / (0.95 - k)))
    f = int(SR * 0.012); x[:f] *= np.linspace(0, 1, f); f = int(SR * 0.06); x[-f:] *= np.linspace(1, 0, f)
    return np.concatenate([np.zeros(SR // 50), x, np.zeros(SR // 25)])


def encode(x):
    y = resample_poly(x, 160, 147).astype('<f4')  # 48 kHz
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k',
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=y.tobytes(), capture_output=True, check=True).stdout


def main(q, lines):
    L = json.load(open(lines)); jobs = {}
    for f in glob.glob(f'{q}/jobs/*.json'):
        for j in json.load(open(f)): jobs[j['id']] = j
    best = {}
    # optional list of takes chosen by hand over the automatic ranking
    prefer = set(json.load(open(f'{q}/prefer.json'))) if os.path.exists(f'{q}/prefer.json') else set()
    for f in sorted(glob.glob(f'{q}/out/[b-z]*/*.zip')):
        m = json.loads(zipfile.ZipFile(f).read('meta.json')); t = m['takes'][0]
        if t.get('silent'): continue
        key = (os.path.relpath(f, q) in prefer, t.get('ok', False), t.get('score', -99))
        if m['id'] not in best or key > best[m['id']][0]: best[m['id']] = (key, f, t)
    os.makedirs(CACHE, exist_ok=True); os.makedirs(f'{GAME}/assets/voice', exist_ok=True)

    def one(l):
        _, f, t = best[l['id']]; c = f"{CACHE}/{l['id']}-{os.path.basename(os.path.dirname(f))}-{l['who']}"
        if not os.path.exists(c + '.json'):
            x, sr = sf.read(io.BytesIO(zipfile.ZipFile(f).read('takes.flac')), dtype='float32'); assert sr == SR
            y = master(x[t['at']:t['at'] + t['n']], l['who'], jobs.get(l['id'], {}).get('gain', 0))
            open(c + '.mp3', 'wb').write(encode(y)); json.dump(round(len(y) / SR, 2), open(c + '.json', 'w'))
        return open(c + '.mp3', 'rb').read(), json.load(open(c + '.json'))

    todo, seen = [], set()
    for l in L:
        k = (l['ch'], l['id'])
        if l['id'] in best and k not in seen: seen.add(k); todo.append(l)
    with ThreadPoolExecutor(4) as ex: done = list(ex.map(one, todo))
    packs = {}
    for l, (b, d) in zip(todo, done):
        p = packs.setdefault(l['ch'], [bytearray(), {}]); p[1][l['id']] = [len(p[0]), len(b), d]; p[0] += b
    for f in glob.glob(f'{GAME}/assets/voice/*.bin'): os.remove(f)
    out = ['// Generated by tests/antimemetics/audio/voices.py. Chapter -> line -> [offset, bytes, seconds].', 'export const VOICES = {']
    for ch, (b, idx) in packs.items():
        open(f'{GAME}/assets/voice/{ch}.bin', 'wb').write(b); out.append(f'{ch}:{json.dumps(idx, separators=(",", ":"))},')
    open(f'{GAME}/js/voices.js', 'w').write('\n'.join(out) + '\n};\n')
    ids = {l['id'] for l in L}; miss = ids - set(best)
    print(f'{len(ids) - len(miss)}/{len(ids)} lines, {sum(d for _, d in done) / 60:.1f} min, {sum(len(p[0]) for p in packs.values()) / 1e6:.1f} MB')


if __name__ == '__main__': main(*sys.argv[1:3])
