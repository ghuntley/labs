"""Master chosen takes and pack them per chapter (adapted from the Hammers' Slammers mastering in this repository).
python master.py lines.json TAKEDIR   (needs numpy, scipy, soundfile, pyloudnorm, ffmpeg)
Writes games/spaceballs/assets/voice/<chapter>.mp3 and js/lines/voice.js."""
import hashlib, json, os, re, sys, subprocess, zlib, collections, statistics
from multiprocessing import Pool
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from direct import expand, loose, core
SR = 44100
GAME = os.path.join(HERE, '../../../games/spaceballs')
OUT = os.path.join(GAME, 'assets/voice')

def sos(kind, f, o=2): return signal.butter(o, f, kind, fs=SR, output='sos')
def filt(a, kind, f, o=2): return signal.sosfilt(sos(kind, f, o), a)

def ir(sec, damp=4000, pre=0.01):
    n = int(sec * SR); t = np.arange(n) / SR
    h = np.random.default_rng(3).standard_normal(n) * np.exp(-6.9 * t / sec)
    h = filt(h, 'low', damp); h = np.concatenate([np.zeros(int(pre * SR)), h])
    return h / np.sqrt((h ** 2).sum())
IRS = {'can': ir(0.12, 3000, 0.003), 'room': ir(0.35, 5000, 0.008), 'hall': ir(1.4, 4000, 0.02), 'cave': ir(2.4, 3000, 0.03)}
def verb(a, k, wet):
    h = IRS[k]; w = signal.fftconvolve(a, h)
    d = np.concatenate([a, np.zeros(len(w) - len(a))])
    return d + wet * w
def delay(a, ms, g):
    n = int(ms * SR / 1000); return a + g * np.concatenate([np.zeros(n), a[:-n]])
def chorus(a, depth=0.004, rate=0.7, base=0.012, mix=0.5):
    n = np.arange(len(a)); d = (base + depth * np.sin(2 * np.pi * rate * n / SR)) * SR
    return (1 - mix) * a + mix * np.interp(n - d, n, a, left=0)
def sat(a, k=2.0): return np.tanh(a * k) / np.tanh(k)

def shift(a, st, keep=True):
    """Pitch shift in semitones through ffmpeg."""
    k = 2 ** (st / 12); af = f'asetrate={SR * k:.0f},aresample={SR}' + (f',atempo={1 / k:.4f}' if keep else '')
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-'], input=a.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').astype(np.float64)
def tempo(a, k):
    k = float(np.clip(k, .8, 1.25))
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'atempo={k:.4f}', '-f', 'f32le', '-'], input=a.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').astype(np.float64)
def mix(parts):
    n = max(len(p) + o for p, o, g in parts); y = np.zeros(n)
    for p, o, g in parts: y[o:o + len(p)] += p * g
    return y
def echo(a, taps):
    return mix([(a, 0, 1)] + [(filt(a, 'low', 3500), int(t * SR), g) for t, g in taps])

def fx(a, kind, seed=0):
    a = a / (np.abs(a).max() + 1e-9) * 0.5
    if kind == 'radio':
        b = sat(filt(a, 'band', [300, 4000], 2), 2.2); b = 0.85 * (b + 0.4 * filt(b, 'band', [1400, 2600], 1)) + 0.15 * a
        r = np.random.default_rng(seed); pre, post = int(.06 * SR), int(.1 * SR)
        y = np.concatenate([np.zeros(pre), b, np.zeros(post)]); n = filt(r.standard_normal(len(y)), 'band', [700, 4000]) * 0.005
        n[:pre] *= 5; n[-post:] *= 5 * np.linspace(1, 0, post); return y + n
    if kind == 'tv':  # a viewscreen speaker
        b = filt(a, 'band', [180, 6500], 2); return 0.8 * delay(b, 7, 0.18) + 0.2 * a
    if kind == 'pa': return verb(0.8 * sat(filt(a, 'band', [220, 5500], 2), 1.6) + 0.25 * a, 'hall', 0.22)
    if kind == 'horn': return verb(sat(filt(a, 'band', [500, 3500], 2), 3.5) + 0.2 * a, 'hall', 0.12)
    if kind == 'mask':  # behind a very large visor: chestier, boxy, a little ring
        b = shift(a, -1.5); b = b + 0.6 * filt(b, 'low', 260) + 0.35 * filt(b, 'band', [700, 1300], 1)
        return verb(delay(delay(b, 4, 0.35), 9, 0.2), 'can', 0.25)
    if kind == 'droid': return chorus(delay(delay(a, 3.2, 0.22), 6.1, 0.12), 0.001, 1.3, 0.008, 0.25)
    if kind == 'comp': return verb(chorus(delay(a, 6, 0.2), 0.0012, 0.8, 0.01, 0.25), 'hall', 0.12)
    if kind == 'echo': return verb(echo(a, [(.28, .35), (.56, .18), (.84, .08)]), 'cave', 0.3)
    if kind == 'boom': return verb(echo(shift(a, -3) + 0.5 * filt(shift(a, -3), 'low', 200), [(.35, .3), (.7, .15)]), 'cave', 0.4)
    if kind == 'tiny': return sat(filt(shift(a, 3), 'band', [500, 4500], 2), 1.8)
    if kind == 'deep': return shift(a, -9)
    if kind == 'dink': return shift(a, 5)
    if kind == 'crowd': return verb(a, 'hall', 0.18)
    if kind == 'room': return verb(a, 'room', 0.06)
    raise ValueError(kind)

def frames(a, n=441):
    m = len(a) // n; return 20 * np.log10(np.sqrt((a[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9)

def tidy(a, maxgap=0.9, keep=0.7):
    """Trim the ends and shorten dead air inside a take."""
    a = filt(a, 'high', 70)
    db = frames(a); thr = max(np.percentile(db, 95) - 38, -60)
    act = db > thr; idx = np.where(act)[0]
    if not len(idx): return a
    s, e = max(0, idx[0] - 6), min(len(db), idx[-1] + 18)
    out, i, last = [], s, s
    n = 441
    while i < e:
        if not act[i]:
            j = i
            while j < e and not act[j]: j += 1
            if (j - i) / 100 > maxgap and j < e:
                h = int(keep * 50)
                out.append(a[last * n:(i + h) * n]); last = j - h
            i = j
        else: i += 1
    out.append(a[last * n:e * n])
    y = out[0]
    for seg in out[1:]:
        f = min(441, len(y), len(seg)); r = np.linspace(0, 1, f)
        y = np.concatenate([y[:-f], y[-f:] * (1 - r) + seg[:f] * r, seg[f:]])
    y = y.copy(); f = min(220, len(y) // 4); y[:f] *= np.linspace(0, 1, f); f = min(1300, len(y) // 4); y[-f:] *= np.linspace(1, 0, f)
    return y

meter = pyln.Meter(SR)
def loud(a):
    b = a if len(a) > SR // 2 else np.tile(a, int(SR / max(len(a), 1)) + 1)
    l = meter.integrated_loudness(b)
    return l if np.isfinite(l) else -30

def comp(a, thr=-20, ratio=2.5):
    """Gentle RMS compressor."""
    env = np.sqrt(signal.lfilter([0.002], [1, -0.998], a ** 2) + 1e-12)
    db = 20 * np.log10(env); over = np.maximum(0, db - thr)
    g = -over * (1 - 1 / ratio)
    g = signal.lfilter([0.001], [1, -0.999], g)
    return a * 10 ** (g / 20)

def limit(a, ceil=0.89):
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = maximum_filter1d(np.abs(a), 441); g = np.minimum(1, ceil / (pk + 1e-9))
    g = uniform_filter1d(g, 441); g = np.minimum(g, ceil / (np.abs(a) + 1e-9))
    return a * g

def master(a, gain=0.0, kind=None, seed=0):
    a = tidy(a)
    a = a * 10 ** ((-20 - loud(a)) / 20)
    a = comp(a)
    # a touch of presence
    a = a + 0.18 * filt(a, 'band', [2500, 6000], 1)
    n0 = len(a) + (int(.06 * SR) if kind == 'radio' else 0)
    if kind:
        a = fx(a, kind, seed)[:n0 + int(.45 * SR)]
        db = frames(a); idx = np.where(db > db.max() - 50)[0]; a = a[:(idx[-1] + 1) * 441].copy()
        f = min(2205, len(a) // 4); a[-f:] *= np.linspace(1, 0, f)
    a = a * 10 ** ((-18 + gain - loud(a)) / 20)
    return limit(a), min(n0, len(a))

def encode(a):
    pcm = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame',
                        '-b:a', os.environ.get('BR', '40k'), '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True)
    return r.stdout

def load(p):
    a, sr = sf.read(p, dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    if sr != SR: a = signal.resample_poly(a, SR, sr)
    return a

GAIN = {'anger': 2, 'outrage': 2, 'panic': 2, 'fear': 1.5, 'triumph': 1.5, 'excite': 1.5, 'manic': 1.5, 'command': 1, 'pain': 1.5,
        'tender': -2, 'weary': -1, 'sad': -1, 'sleepy': -1.5, 'sneaky': -2.5, 'menace': -.5, 'think': -.5}

def gain_for(l, k, base):
    g = GAIN.get(l['mood'], 0) * {1: .6, 2: 1, 3: 1.3}[l['k']] * (.5 if l['voice'] == 'narrator' else 1)
    if 'whisper' in l['dir'] or 'hushed' in l['dir']: g = -3
    nat = (k.get('lvl', 0) - base.get(l['voice'], k.get('lvl', 0))) * .25
    return float(np.clip(g + np.clip(nat, -1.5, 1.5), -4, 3))

def kind_for(l):
    if l['voice'] == 'computer': return 'comp'
    if l['fx']: return l['fx']
    return {'narrator': None, 'dot': 'droid', 'dink': 'dink'}.get(l['voice'], 'room')

def level(a): a = tidy(a); return a * 10 ** ((-20 - loud(a)) / 20)

SLOW = {'sleepy', 'weary', 'sad', 'tender', 'solemn', 'menace', 'think', 'sneaky'}
def pace(l, secs):
    """Farce wants a brisk delivery: nudge dawdling takes along, by a tenth at most."""
    if l['mood'] in SLOW or l['voice'] in ('narrator', 'computer', 'valium', 'ape', 'ape2', 'pizza') or loose(l) or core(l['text']) != l['text'] or '[' in l['body']: return 1.0
    if re.search(r'sing|chant|slow|drawl|count|stall|stretch|halting|pause|beat', l['dir']) or len(l['text']) < 25: return 1.0
    want = 0.3 + len(l['text']) / (12.5 if l['voice'] in ('yogurt', 'vinnie') else 14)
    return float(np.clip(secs / want, 1.0, 1.1))

def render(arg):
    l, d, g, f0 = arg; seed = zlib.crc32(l['key'].encode()); r = np.random.default_rng(seed)
    a = load(f"{d}/{l['key']}.flac"); kind = kind_for(l)
    a = tidy(a); k = pace(l, len(a) / SR)
    if k > 1.02: a = tempo(a, k)
    others = [f"{d}/{c['key']}.flac" for c in expand([l])[1:]]
    others = [level(load(p)) for p in others if os.path.exists(p)]
    if l['voice'] == 'dink':
        a = shift(level(a), float(np.clip(12 * np.log2(460 / (f0 or 300)), 1, 5)))  # chirpy takes need less lift
        if l['who'] == 'dinks': others = [shift(a, s) for s in (-2.5, 2, 3.5)]
    if others:
        a = level(a); parts = [(a, 0, 1.0)]
        for o in others:
            o = tempo(o, len(o) / len(a)); parts.append((o, int(r.uniform(.01, .05) * SR), .75 if len(others) < 3 else .6))
        if l['who'] == 'crowd': parts += [(shift(a, s), int(r.uniform(.03, .09) * SR), .4) for s in (-2, 1.5)]
        a = mix(parts)
    if l['voice'] == 'dink': kind = l['fx'] or 'room'
    y, n = master(a, g, kind, seed)
    return l, (encode(y), round(n / SR, 2))  # the next line need not wait for the echo

if __name__ == '__main__':
    L, d = json.load(open(sys.argv[1])), sys.argv[2]
    best = json.load(open(f'{d}/best.json'))
    todo = [l for l in L if l['key'] in best]
    if len(todo) < len(L) and not os.environ.get('PARTIAL'): sys.exit(f'{len(L) - len(todo)} lines have no take')
    lv = collections.defaultdict(list)
    for l in todo: lv[l['voice']].append(best[l['key']].get('lvl', 0))
    base = {v: statistics.median(x) for v, x in lv.items()}
    uniq = list({l['key']: l for l in todo}.values())
    with Pool(int(os.environ.get('JOBS', 4))) as pool: R = {l['key']: c for l, c in pool.map(render, [(l, d, gain_for(l, best[l['key']], base), best[l['key']].get('f0')) for l in uniq], chunksize=4)}
    os.makedirs(OUT, exist_ok=True); ch = collections.defaultdict(dict)
    for l in todo: ch[l['ch']][l['key']] = R[l['key']]
    index = {}
    for n, clips in ch.items():
        head, off, body = {}, 0, b''
        for k, (b, s) in clips.items(): head[k] = [off, len(b), s]; off += len(b); body += b
        open(f'{OUT}/{n}.mp3', 'wb').write(body)
        index[n] = {'rev': hashlib.sha1(body).hexdigest()[:8], 'clips': head}
    with open(os.path.join(GAME, 'js/lines/voice.js'), 'w') as f:
        f.write('// Generated by tests/spaceballs/voice/master.py. { chapter: { rev, clips: { key: [offset, length, seconds spoken] } } }\nexport const VOICE = {\n')
        for n, v in index.items(): f.write(f'{json.dumps(n)}: {json.dumps(v, separators=(",", ":"))},\n')
        f.write('};\n')
    print(f"{len(R)} clips in {len(ch)} packs, {sum(c[1] for c in R.values()) / 60:.1f} minutes")
    if not os.environ.get('PARTIAL'):
        with open(os.path.join(HERE, 'takes.jsonl'), 'w') as f:
            done = set()
            for l in expand(todo):
                k = best.get(l['key'])
                if not k or l['key'] in done: continue
                done.add(l['key'])
                f.write(json.dumps({'ch': l['ch'], 'key': l['key'], 'voice': l['voice'], 'prompt': k['text'], 'seed': k.get('i_seed')}) + '\n')
