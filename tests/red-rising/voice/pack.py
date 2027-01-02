"""Chooses the best take of every line, masters it and packs one file per chapter.

  python pack.py QUEUE lines.json

QUEUE holds batch/*.json and done/<batch>.<n>.tar as written by the recording workers.
Each line is trimmed, levelled, given its treatment (inner voice, comm, broadcast) and
encoded on its own, so the game decodes only the line it is about to play.
Writes games/red-rising/assets/voice/cNN.bin and js/voices.js.
"""
import glob, io, json, math, os, subprocess, sys, tarfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from direct import M, job

GAME = os.path.normpath(os.path.join(HERE, '../../../games/red-rising'))
SR, KBPS = 24000, os.environ.get('KBPS', '32')
SLOW = {'grief', 'sad', 'grave', 'dread', 'weary', 'sing', 'tender'}


def gather(q):
    """Every kept take of every line, across all batches."""
    takes = {}
    for f in sorted(glob.glob(f'{q}/done/*.tar')):
        b = os.path.basename(f).split('.')[0]
        with tarfile.open(f) as t:
            rows = [json.loads(l) for l in t.extractfile(f'{b}/log.jsonl')][1:]
            names = set(t.getnames())
            for r in rows:
                for x in r['takes']:
                    n = f"{b}/{r['id']}.{x['i']}.flac"
                    if n in names and x.get('speech', 0) > .15: takes.setdefault(r['id'], []).append({**x, 'flac': t.extractfile(n).read()})
    return takes


def worth(x, j, ref):
    """Ranks takes of one line. Clear words come first, then a voice that stays itself."""
    st = 12 * math.log2(x['f0'] / ref['f0']) if x.get('f0') and ref.get('f0') else 0
    hot, soft = j.get('hot'), j.get('soft')
    s = 8 * min(x['acc'], .97) + (.25 if soft else .9) * min(x['mos'], 4.2) + (0 if soft else 2.5) * min(x['sim'], .7) + 1.2 * max(-1.5, x.get('feel', 0))
    s -= 8 * max(0, x['aro'] - j['top']) + (0 if soft else .2 * max(0, st - (12 if hot else 10)))
    if not soft: s -= 1.5 * max(0, 2.8 - x['mos'])
    s -= .8 * min(1, sum(x.get('emo', {}).get(k, 0) for k in j['aim'].get('avoid', [])))
    if soft and 'inner' in j['takes'][0]['text']: s += 1.5 * x.get('vf', 0)  # thoughts are murmured, not whispered
    if j['mood'] == 'sing': s += .25 * min(x.get('rng', 0), 10)  # a song should move
    s -= 3 * bool(x.get('capped')) + .5 * max(0, x['gap'] - 1.5) + .05 * x.get('lost', 0)
    return s + (1 if x['ok'] else 0)


def filt(x, f, kind='high'): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x)


def frames(x, n):
    k = len(x) // n
    return np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) if k else np.array([np.sqrt((x ** 2).mean()) if len(x) else 0])


def tighten(x, longest):
    """Trim the ends and shorten any pause that drags."""
    n = SR // 100; db = 20 * np.log10(frames(x, n) + 1e-9)
    on = np.where(db > max(db.max() - 40, -58))[0]
    if len(on) < 2: return x
    keep, start, half = [], max(0, on[0] - 6) * n, int(longest * 50)
    for c in np.where(np.diff(on) > longest * 100)[0]:
        keep.append(x[start:(on[c] + half) * n]); start = (on[c + 1] - half) * n
    keep.append(x[start:min(len(x), (on[-1] + 16) * n)])
    f, out = int(.01 * SR), keep[0]
    for k in keep[1:]:
        r = np.linspace(0, 1, f); out = np.concatenate([out[:-f], out[-f:] * (1 - r) + k[:f] * r, k[f:]])
    out = out.copy(); a, b = min(len(out) // 4, int(.012 * SR)), min(len(out) // 4, int(.05 * SR))
    if a: out[:a] *= np.linspace(0, 1, a)
    if b: out[-b:] *= np.linspace(1, 0, b)
    return out


def level(x, db):
    e = frames(x, SR // 50); act = e[e > e.max() * .1]
    return x * (10 ** (db / 20) / (np.sqrt((act ** 2).mean()) + 1e-9)) if len(act) else x


def compress(x, thr=-20, ratio=2.5):
    n = SR // 200; g = -np.maximum(0, 20 * np.log10(frames(x, n) + 1e-9) - thr) * (1 - 1 / ratio); s = np.zeros_like(g); v = 0.
    for i, t in enumerate(g): v += (t - v) * (.5 if t < v else .04); s[i] = v
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(len(s)) * n + n / 2, s) / 20)


_ir = {}
def room(x, sec, wet, tone=4500, pre=.015):
    if (sec, tone) not in _ir:
        t = np.arange(int(SR * sec)) / SR; ir = filt(np.random.default_rng(7).standard_normal(len(t)), tone, 'low') * np.exp(-t * 6.9 / sec)
        ir[:int(SR * pre)] = 0; _ir[(sec, tone)] = ir / np.sqrt((ir ** 2).sum())
    y = np.concatenate([x, np.zeros(int(SR * min(sec, 1.4) * .6))]); y = y + fftconvolve(y, _ir[(sec, tone)])[:len(y)] * wet
    f = int(SR * .15); y[-f:] *= np.linspace(1, 0, f)
    return y


def echo(x, ms, g):
    d = int(SR * ms / 1000); y = np.concatenate([x, np.zeros(d)]); y[d:] += x * g; return y


def treat(x, l):
    fx, who = l.get('fx'), l['w']
    if fx == 'radio':
        x = np.tanh(filt(x, [320, 3400], 'band') * 2.5) * .4
        return x + filt(np.random.default_rng(2).standard_normal(len(x)), [1000, 4000], 'band') * .004
    if fx == 'holo': return room(echo(filt(x, [180, 6000], 'band'), 90, .18), 1.2, .2)
    if l.get('n'): return room(x + .2 * filt(x, 220, 'low'), .3, .07, 3500, .025)
    if l['e'] == 'sing': return room(x, 1.8, .22, 5000, .03)
    if l.get('as') in ('voice', 'lure'): return room(filt(x, 200), 1.6, .3)
    if who in ('apollo', 'jupiter', 'mercury', 'ceres') and l['ch'] >= 20: return room(x, 1.1, .14)
    if who == 'augustus' and l['ch'] in (1, 5, 16): return room(echo(x, 110, .12), 1.6, .18)
    return x


def master(flac, l, whisper=False):
    x, sr = sf.read(io.BytesIO(flac), dtype='float64')
    if x.ndim > 1: x = x.mean(1)
    assert sr == SR
    x = tighten(filt(x, 70), 1.2 if l['e'] in SLOW else .85)
    gain = M[l['e']][9] - (1 if l.get('n') else 0) - (1 if l.get('fx') == 'radio' else 0)
    if whisper:
        # a true whisper carries its energy high up, where the ear is keenest
        x = x - .4 * filt(x, 5000); gain -= 3
    x = treat(compress(level(x, -19)), l)
    x = level(x, -19 + gain)
    peak = np.abs(x).max()
    if peak > 1.8: x = x * (1.8 / peak)
    return np.where(np.abs(x) > .7, np.sign(x) * (.7 + .25 * np.tanh((np.abs(x) - .7) / .25)), x)


def encode(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', KBPS + 'k',
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


if __name__ == '__main__':
    q, lines = sys.argv[1], json.load(open(sys.argv[2]))
    refs = json.load(open(f'{q}/refs/refs.json')); takes = gather(q)
    uniq = {l['id']: l for l in lines}

    def one(l):
        if l['id'] not in takes: return l['id'], None
        j = job(l, ref=refs[l['w']]); best = max(takes[l['id']], key=lambda x: worth(x, j, refs[l['w']]))
        x = master(best['flac'], l, l['e'] == 'hushed' and best.get('vf', 1) < .3)
        return l['id'], (encode(x), round(len(x) / SR, 2), best)

    with ThreadPoolExecutor(4) as ex: done = dict(ex.map(one, uniq.values()))
    os.makedirs(f'{GAME}/assets/voice', exist_ok=True)
    index, size, secs, missing = {}, 0, 0, []
    for ch in sorted({l['ch'] for l in lines}):
        f, blob, tab = f'c{ch:02d}', bytearray(), {}
        for l in lines:
            if l['ch'] != ch or l['id'] in tab: continue
            if not done[l['id']]: missing.append(l['id']); continue
            b, d, _ = done[l['id']]; tab[l['id']] = [len(blob), len(b), d]; blob += b; secs += d
        if tab: open(f'{GAME}/assets/voice/{f}.bin', 'wb').write(blob); index[f] = tab; size += len(blob)
    open(f'{GAME}/js/voices.js', 'w').write('// Written by tests/red-rising/voice/pack.py: [offset, bytes, seconds] of each line in assets/voice/cNN.bin\nexport const VOICES = ' + json.dumps(index, separators=(',', ':')) + ';\n')
    chosen = [d[2] for d in done.values() if d]
    avg = lambda k: sum(c[k] for c in chosen) / max(1, len(chosen))
    print(f'{len(chosen)}/{len(uniq)} lines, {secs / 60:.1f} min, {size / 1e6:.1f} MB, {len(missing)} missing; words {avg("acc"):.3f}, naturalness {avg("mos"):.2f}, likeness {avg("sim"):.2f}')
    if os.environ.get('REPORT'): json.dump({i: {k: v for k, v in d[2].items() if k != 'flac'} for i, d in done.items() if d}, open(os.environ['REPORT'], 'w'))
