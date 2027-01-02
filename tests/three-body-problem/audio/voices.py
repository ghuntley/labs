"""Masters rendered voice takes and packs them per chapter.

  node tests/three-body-problem/compile.mjs --lines /tmp/lines.json
  python tests/three-body-problem/audio/voices.py QUEUE /tmp/lines.json

QUEUE/out/<phase>/<id>.zip holds meta.json and takes.flac; QUEUE/jobs/<phase>.json the jobs.
Each chapter becomes assets/voice/<chapter>.bin: one small mono MP3 per line, end to end,
so the game fetches a chapter at once and decodes only the lines it is about to play.
js/voices.js maps line id -> [byte offset, byte length, seconds].
assets/lips/<chapter>.bin holds the mouth shapes of the lines spoken on screen (see lips.py),
and ../voice-lines.jsonl lists every line for other tools.
"""
import glob, io, json, os, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import struct, zlib
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lips

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem')
SR = 44100
CACHE = os.environ.get('VOICE_CACHE', '/tmp/tb-voice-cache')


def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)


def loud(x):
    """Level of the voiced part, in dBFS."""
    n = SR // 20; fr = x[:len(x) // n * n].reshape(-1, n)
    if not len(fr): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
    e = np.sqrt((fr ** 2).mean(1)); e = e[e > e.max() * 0.15]
    return 20 * np.log10(np.sqrt(np.mean(e ** 2)) + 1e-9)


def bounds(x):
    n = SR // 100; fr = x[:len(x) // n * n].reshape(-1, n)
    e = np.sqrt((fr ** 2).mean(1)); on = np.where(e > max(e.max() * 0.012, 3e-4))[0]
    if not len(on): return 0, len(x)
    return max(0, (on[0] - 6) * n), (on[-1] + 18) * n


def trim(x):
    a, b = bounds(x); return x[a:b]


def tighten(x, keep=1.3, cuts=None):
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
            if cuts is not None: cuts.append(((i + h) * n, last))
        i = j
    return np.concatenate(out + [x[last:]]) if out else x


def mouth(x, t, text):
    """Mouth shapes on the timeline of the mastered clip. The recogniser's clock starts just before speech."""
    x = filt(x.astype(np.float64), 'high', 70); a, b = bounds(x); cuts = []
    y = tighten(x[a:b], cuts=cuts); lead = max(0, t.get('lead', 0) - 0.05)
    def at(s):
        i = (s + lead) * SR - a
        return max(0, (i - sum(min(max(i - c0, 0), c1 - c0) for c0, c1 in cuts)) / SR) + 0.02
    words = [(w, at(s)) for w, s in t.get('words') or []] if t.get('cer', 1) < 0.25 else []
    return lips.track(np.concatenate([np.zeros(SR // 50), y, np.zeros(SR // 25)]), SR, text, words)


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


def late(x, s):
    d = int(SR * s); return np.concatenate([np.zeros(d), x])


def add(*xs):
    y = np.zeros(max(len(x) for x in xs))
    for x in xs: y[:len(x)] += x
    return y


def band(x, lo, hi, drive=1.5): return np.tanh(filt(filt(x, 'high', lo), 'low', hi) * drive) / drive


def kind(l):
    who, d = l['who'], l.get('dir', '')
    if who in ('dingphone', 'shenphone', 'admin') or l['text'] == 'Come over.': return 'phone'
    if who in ('control', 'radio'): return 'radio'
    if 'static' in d: return 'far'
    if d == 'remembered': return 'memory'
    if who == 'crowd': return 'crowd'
    if who == 'game': return 'game'
    if who == 'sophon': return 'machine'
    if who == 'warn': return 'signal'
    if who == 'princeps': return 'ruler'
    if who in ('listener', 'consul', 'consul2', 'warlord'): return 'alien'
    return ''


def treat(x, k):
    t = np.arange(len(x)) / SR
    if k == 'phone': return band(x, 320, 3600, 1.6)
    if k == 'radio': return room(band(x, 380, 3200, 2.2), 0.08, 0.3)
    if k == 'far':
        hiss = filt(np.random.default_rng(3).standard_normal(len(x)), 'band', [800, 4000]) * 0.012
        return room(band(x, 350, 3000) + hiss, 0.2, 0.8)
    if k == 'memory': return room(filt(x, 'high', 180), 0.3, 1.3)
    if k == 'crowd': return room(add(x, 0.5 * late(lower(x, -2.5), 0.03), 0.4 * late(lower(x, -5), 0.055), 0.3 * late(x, 0.08)), 0.3, 1.4)
    if k == 'game': return room(x + 0.25 * lower(x, -12), 0.22, 1.4)
    if k == 'machine': return room(add(x * (0.85 + 0.15 * np.sin(2 * np.pi * 55 * t)), 0.3 * late(x, 0.012)), 0.12, 0.6)
    if k == 'signal': return room(add(filt(x, 'high', 160), 0.25 * late(x, 0.018)), 0.25, 1.2)
    if k == 'ruler': return room(x + 0.35 * lower(x, -7), 0.2, 1.2)
    if k == 'alien': return room(add(x, 0.18 * late(x * np.sin(2 * np.pi * 40 * t), 0.008)), 0.12, 0.7)
    return x


def master(x, k, gain):
    x = tighten(trim(filt(x.astype(np.float64), 'high', 70)))
    x = x * 10 ** ((-19 + 0.6 * gain - loud(x)) / 20)
    x = treat(x, k)
    x = x * 10 ** ((-19 + 0.6 * gain - loud(x)) / 20)
    x = trim(x) if k else x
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
        _, f, t = best[l['id']]; c = f"{CACHE}/{l['id']}-{os.path.basename(os.path.dirname(f))}-{kind(l)}"
        if not os.path.exists(c + '.json'):
            x, sr = sf.read(io.BytesIO(zipfile.ZipFile(f).read('takes.flac')), dtype='float32'); assert sr == SR
            y = master(x[t['at']:t['at'] + t['n']], kind(l), jobs.get(l['id'], {}).get('gain', 0))
            open(c + '.mp3', 'wb').write(encode(y)); json.dump(round(len(y) / SR, 2), open(c + '.json', 'w'))
        seen = not kind(l) and l['who'] != 'narr' and not l.get('dir', '').startswith('thinking')
        if seen and not os.path.exists(c + '.lips'):
            x, sr = sf.read(io.BytesIO(zipfile.ZipFile(f).read('takes.flac')), dtype='float32')
            open(c + '.lips', 'wb').write(mouth(x[t['at']:t['at'] + t['n']], t, l['text']))
        return open(c + '.mp3', 'rb').read(), json.load(open(c + '.json')), open(c + '.lips', 'rb').read() if seen else b''

    todo, seen = [], set()
    for l in L:
        k = (l['ch'], l['id'])
        if l['id'] in best and k not in seen: seen.add(k); todo.append(l)
    with ThreadPoolExecutor(4) as ex: done = list(ex.map(one, todo))
    packs, mouths, manifest = {}, {}, []
    for l, (b, d, m) in zip(todo, done):
        p = packs.setdefault(l['ch'], [bytearray(), {}]); p[1][l['id']] = [len(p[0]), len(b), d]
        manifest.append({'id': l['id'], 'file': f"assets/voice/{l['ch']}.bin", 'offset': 0, 'duration': d, 'byteOffset': len(p[0]), 'byteLength': len(b),
                         'text': l['text'], 'speaker': l['who'], 'voice': l['voice'], 'direction': ', '.join(q for q in (l['emo'], l.get('dir')) if q)})
        p[0] += b
        q = mouths.setdefault(l['ch'], [bytearray(), {}])
        if m: q[1][l['id']] = [len(q[0]), len(m)]; q[0] += m
    os.makedirs(f'{GAME}/assets/lips', exist_ok=True)
    for f in glob.glob(f'{GAME}/assets/lips/*.bin'): os.remove(f)
    for ch, (b, idx) in mouths.items():
        h = json.dumps({'hz': lips.HZ, 'lines': idx}, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        open(f'{GAME}/assets/lips/{ch}.bin', 'wb').write(zlib.compress(b'SNC1' + struct.pack('<I', len(h)) + h + bytes(b), 9))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../voice-lines.jsonl'), 'w') as f:
        for r in manifest: f.write(json.dumps(r, ensure_ascii=False) + '\n')
    for f in glob.glob(f'{GAME}/assets/voice/*.bin'): os.remove(f)
    out = ['// Generated by tests/three-body-problem/audio/voices.py. Chapter -> line -> [offset, bytes, seconds].', 'export const VOICES = {']
    for ch, (b, idx) in packs.items():
        open(f'{GAME}/assets/voice/{ch}.bin', 'wb').write(b); out.append(f'{ch}:{json.dumps(idx, separators=(",", ":"))},')
    open(f'{GAME}/js/voices.js', 'w').write('\n'.join(out) + '\n};\n')
    ids = {l['id'] for l in L}; miss = ids - set(best)
    print(f'{len(ids) - len(miss)}/{len(ids)} lines, {sum(r[1] for r in done) / 60:.1f} min, {sum(len(p[0]) for p in packs.values()) / 1e6:.1f} MB')


if __name__ == '__main__': main(*sys.argv[1:3])
