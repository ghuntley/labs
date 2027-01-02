"""Finishes the chosen takes and packs them for the game.

  python master.py LINES QUEUE [--only chapter ...] [--kbps 24]

Each take is trimmed, hurried a little where the model lingered, given its comic beat, coloured for
its body and levelled. Writes games/shrek-2/assets/audio/voice/<chapter>.ogg (one stream, see ../codec.py),
<chapter>.json (lip sync) and games/shrek-2/audio/lines.js (where every line sits and how long it lasts).
"""
import concurrent.futures as cf, hashlib, json, math, os, pickle, re, subprocess, sys
import numpy as np, pyloudnorm, soundfile as sf
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit'), os.path.dirname(HERE)]
import codec, lips, record, judge, direct, review
from cast import CAST

GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-2'))
SR, VERSION, TARGET = 24000, 3, -18.0
H = SR // 100
_meter = pyloudnorm.Meter(SR, block_size=0.2)

# Per-voice hurry and colour: tempo factor, semitones (formants follow), shelf.
HURRY = {'donkey': 1.07, 'gingy': 1.05, 'elf': 1.04, 'reporter': 1.04, 'mongo': 0.94, 'treant': 0.95, 'cyclops': 0.97}
BASE_HURRY = 1.04


def db_env(x, h=H):
    n = len(x) // h
    return 10 * np.log10((x[:n * h].reshape(n, h) ** 2).mean(1) + 1e-12) if n else np.array([-120.0])


def filt(x, kind, f, o=2): return signal.sosfilt(signal.butter(o, f, kind, fs=SR, output='sos'), x).astype(np.float32)
def shelf(x, f, db, kind='low'): return x + (10 ** (db / 20) - 1) * filt(x, kind, f)


def loud(x):
    y = x if len(x) > SR else np.tile(x, SR // max(1, len(x)) + 1)
    l = _meter.integrated_loudness(y.astype(np.float64))
    return l if np.isfinite(l) else -50.0


def gain(x, target): return x * 10 ** (np.clip(target - loud(x), -24, 30) / 20)


def ff(x, af):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'],
                       input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').copy()


def fit(y, n): return np.pad(y, (0, max(0, n - len(y))))[:n]


def warp(x, tempo=1.0, semis=0.0, formant=True):
    if abs(tempo - 1) < 0.015 and not semis: return x
    if not semis: return ff(x, f'atempo={tempo:.3f}')
    return ff(x, f"rubberband=tempo={tempo:.3f}:pitch={2 ** (semis / 12):.4f}:formant={'shifted' if formant else 'preserved'}:pitchq=quality:transients=smooth")


def compress(x, thr=-22, ratio=2.4):
    h = SR // 200; e = db_env(x, h)
    if len(e) < 4: return x
    g = -np.maximum(0, e - thr) * (1 - 1 / ratio); s = np.zeros_like(g); c = 0.0
    for i, v in enumerate(g): c += (v - c) * (0.45 if v < c else 0.05); s[i] = c
    return (x * 10 ** (np.interp(np.arange(len(x)), np.arange(len(s)) * h + h / 2, s) / 20)).astype(np.float32)


def limit(x, ceil=0.89):
    """Look-ahead peak limiter."""
    a = np.abs(x)
    if a.max() <= ceil: return x
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    w = int(0.006 * SR)
    g = minimum_filter1d(np.minimum(1, ceil / (a + 1e-9)), 2 * w + 1)
    g = uniform_filter1d(g, w)
    return (x * np.minimum(g, ceil / (a + 1e-9))).astype(np.float32)


def deess(x):
    hi = filt(x, 'high', 5500); h = SR // 200; e, f = db_env(hi, h), db_env(x, h)
    g = -np.clip((e - f + 8) * 0.6, 0, 6)
    return x - hi * (1 - 10 ** (np.interp(np.arange(len(x)), np.arange(len(g)) * h, g) / 20))


_ir = {}
def verb(x, sec, wet, damp=4000, pre=0.015):
    k = (sec, damp, pre)
    if k not in _ir:
        n = int(sec * SR); ir = np.random.default_rng(7).standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
        ir = filt(filt(ir, 'low', damp), 'high', 180); ir[:int(pre * SR)] = 0; _ir[k] = ir / np.sqrt((ir ** 2).sum())
    y = np.pad(x, (0, int(min(sec, 0.8) * SR)))
    w = signal.fftconvolve(y, _ir[k])[:len(y)].astype(np.float32); f = int(0.3 * SR); w[-f:] *= np.linspace(1, 0, f)
    return y + wet * w


def echo(x, ms, g): d = int(ms * SR / 1000); return x + g * np.concatenate([np.zeros(d, np.float32), x[:-d]])


def wobble(x, ms=14, depth=3, hz=0.8, ph=0.0):
    n = np.arange(len(x)); d = (ms + depth * np.sin(2 * np.pi * hz * n / SR + ph)) * SR / 1000
    return np.interp(n - d, n, x, left=0).astype(np.float32)


def comb(x, ms, fb):
    d = int(ms * SR / 1000); a = np.zeros(d + 1); a[0] = 1; a[d] = -fb
    return signal.lfilter([1 - fb], a, x).astype(np.float32)


def am(x, hz, depth): return (x * (1 - depth * (0.5 + 0.5 * np.sin(2 * np.pi * hz * np.arange(len(x)) / SR)))).astype(np.float32)


# treatment -> semitones applied with the tempo change
SHIFT = {'tiny': 2.0, 'mouse': 4.5, 'elf': 1.5, 'pig': 0.8, 'toy': 1.5, 'giant': -3.0, 'frog': 3.0, 'dragon': -3.0, 'dove': 3.0, 'hollow': -1.0}


def treat(x, fx):
    if fx in ('tiny', 'elf'): return shelf(filt(x, 'high', 140), 2500, 1.5, 'high')
    if fx == 'mouse': return filt(x, 'high', 220)
    if fx == 'pig': return x + 0.35 * filt(x, 'band', [700, 1300])
    if fx == 'wood': return x + 0.22 * filt(comb(x, 3.1, 0.55), 'band', [300, 2500])
    if fx == 'toy': return echo(filt(x, 'high', 250), 4, 0.3) + 0.12 * filt(comb(x, 2.3, 0.6), 'high', 1500)
    if fx == 'giant': return verb(shelf(x, 160, 4) + 0.18 * filt(fit(warp(x, 1, -12, False), len(x)), 'low', 500), 1.1, 0.12, 2500)
    if fx == 'frog': return am(x + 0.3 * filt(x, 'band', [500, 1100]), 38, 0.22)
    if fx == 'hollow': return verb(echo(filt(x, 'high', 120), 9, 0.4) + 0.3 * comb(x, 11, 0.5), 1.0, 0.2, 3000)
    if fx == 'dragon': return verb(shelf(x, 180, 3) + 0.15 * filt(fit(warp(x, 1, -12, False), len(x)), 'low', 600), 1.0, 0.14, 3000)
    if fx == 'dove': return am(filt(x, 'high', 300), 22, 0.15)
    return x


class Edit:
    """Keeps word times in step with cuts and stretches."""
    def __init__(s, ws): s.ws = [[w, t] for w, t in ws]
    def cut(s, a, b):
        for w in s.ws: w[1] = w[1] - (b - a) if w[1] >= b else min(w[1], a)
    def add(s, a, d):
        for w in s.ws:
            if w[1] >= a - 0.05: w[1] += d
    def scale(s, k):
        for w in s.ws: w[1] *= k


def splice(x, a, b, f=int(0.02 * SR)):
    """Removes x[a:b] with a crossfade."""
    if a < f or b + f > len(x): return np.concatenate([x[:a], x[b:]])
    r = np.linspace(0, 1, f, dtype=np.float32)
    return np.concatenate([x[:a], x[a:a + f] * (1 - r) + x[b:b + f] * r, x[b + f:]])


def shape(x, j, t):
    """Trims the ends, tames dead air and makes room for a marked beat."""
    E = Edit(t.get('ws') or [])
    ev = j.get('event') and not t.get('dry')
    beats = [judge.beat_at(t, f) for f in j.get('pauses', [])] if E.ws else []
    beats = [b for b in beats if b]
    e = db_env(x); top = np.percentile(e, 97); on = np.where(e > max(top - 36, -58))[0]
    if not len(on): return x, E
    a, b = max(0, on[0] / 100 - 0.03), min(len(x) / SR, (on[-1] + 1) / 100 + 0.1)
    if E.ws and not ev and not j.get('noise'):
        if t.get('w0', 0) > (1.6 if j.get('airy') else 0.9): a = max(a, E.ws[0][1] - 0.35)
        if t.get('w1', 0) > 2.2: b = min(b, E.ws[-1][1] + 1.4)
    x = x[int(a * SR):int(b * SR)].copy(); E.cut(0, a); beats = [(m - a, g) for m, g in beats]
    # long silences
    most = 1.0 if j.get('beat') else 0.75
    e = db_env(x); on = np.where(e > max(top - 34, -58))[0]
    for i in np.where(np.diff(on) > most * 100)[0][::-1]:
        g0, g1 = (on[i] + 1) / 100, on[i + 1] / 100; keep = most + min(0.2, (g1 - g0 - most) * 0.15)
        c0, c1 = g0 + keep / 2, g1 - keep / 2
        if c1 - c0 < 0.05: continue
        x = splice(x, int(c0 * SR), int(c1 * SR)); E.cut(c0, c1); beats = [(m - (c1 - c0) if m > c1 else m, g) for m, g in beats]
    # a comic beat the take rushed
    if j.get('comic'):
        for m, g in sorted(beats, reverse=True):
            if g >= 0.3 or not 0.2 < m < len(x) / SR - 0.2: continue
            e = db_env(x); i0, i1 = max(0, int((m - 0.15) * 100)), min(len(e), int((m + 0.12) * 100))
            k = i0 + int(np.argmin(e[i0:i1]))
            if e[k] > top - 24: continue
            d = 0.38 - g; p = k * H; f = int(0.01 * SR)
            l, r = x[:p].copy(), x[p:].copy(); l[-f:] *= np.linspace(1, 0, f); r[:f] *= np.linspace(0, 1, f)
            x = np.concatenate([l, np.zeros(int(d * SR), np.float32), r]); E.add(p / SR, d)
    return x, E


def tempo_for(j, t):
    if j.get('noise') or j['mood'] in ('sing', 'whisper') or j.get('raw') or t['speech'] < 1.0: return 1.0
    k = HURRY.get(j['voice'], 1.0) * BASE_HURRY
    slow = 'slow' in j.get('mods', []) or j['mood'] in ('sad', 'grief', 'tender', 'weary', 'gloom', 'awe')
    if slow: k = 1 + (k - 1) * 0.4
    k *= 1 + float(np.clip(t.get('q', 0) - 0.1, 0, 0.3)) * 0.4
    return round(float(np.clip(k, 0.95, 1.2)), 3)


def finish(x, j, t):
    x = filt(np.nan_to_num(x), 'high', 60 if j.get('fx') == 'giant' else 75)
    x, E = shape(x, j, t)
    fx = j.get('fx', ''); k = tempo_for(j, t); n0 = len(x)
    x = warp(x, k, SHIFT.get(fx, 0)); E.scale(len(x) / n0)
    x = compress(gain(x, -20))
    x = deess(shelf(x, 3200, 1.5, 'high'))
    x = treat(x, fx)
    x = limit(gain(x, TARGET + j.get('db', 0) * 0.8))
    f, g = int(0.008 * SR), int(0.05 * SR); x[:f] *= np.linspace(0, 1, f); x[-g:] *= np.linspace(1, 0, g)
    lead = int(0.02 * SR); E.add(-1, 0.02)
    return np.concatenate([np.zeros(lead, np.float32), x, np.zeros(int(0.04 * SR), np.float32)]), E.ws


def group(parts, fx):
    """Several voices saying one line together."""
    (x0, w0), rest = parts[0], parts[1:]
    out = np.pad(x0, (0, int(0.3 * SR)))
    for i, (x, _) in enumerate(rest):
        k = float(np.clip(len(x) / len(x0), 0.75, 1.33)); y = warp(x, k) if abs(k - 1) > 0.03 else x
        d = int((0.025 + 0.03 * i) * SR * (1.6 if fx == 'crowd' else 1)); y = fit(y, len(out) - d)
        out[d:] += y * 0.7
    if not rest: out = out + 0.5 * wobble(out, 23, 4, 0.7) + 0.4 * wobble(fit(warp(out, 1, 3), len(out)), 35, 4, 1.1)
    out = verb(out, 0.7, 0.12) if fx == 'crowd' else verb(out, 0.5, 0.08)
    return limit(gain(out, TARGET + 1)), w0


def usable(t):
    """A take that failed a check may still serve when its words are there."""
    if 'tr' not in t: return False
    if t['ok']: return True
    return t['miss'] < 0.3 and 'cutoff' not in t['why'] and t.get('mos', 0) > 1.3


def one(arg):
    key, text, parts, fx = arg
    dst = f'{review.CACHE}/m/{key}.pkl'
    if os.path.exists(dst): return pickle.load(open(dst, 'rb'))
    done = [finish(record.read(p)[1][i], j, t) for j, t, p, i in parts]
    x, ws = group(done, fx) if fx in ('crowd', 'chorus', 'dove') else done[0]
    r = (x.astype(np.float32), lips.track(x, SR, text, ws))
    pickle.dump(r, open(dst, 'wb')); return r


def main(lines, q, only=(), kbps=24):
    os.makedirs(f'{review.CACHE}/m', exist_ok=True)
    L = direct.load_lines(lines)
    out, jobs, _ = review.gather(q)
    index = json.load(open(f'{q}/index.json'))
    todo, plan, missing = {}, {}, []
    for ch, ls in L.items():
        if only and ch not in only: continue
        for l in ls:
            ids = index.get(ch, {}).get(l['id'], [])
            parts = [(out[i]['job'], *out[i]['best']) for i in ids if i in out and out[i]['best'] and usable(out[i]['best'][0])]
            if not parts: missing.append(f"{ch}/{l['id']}"); continue
            fx = parts[0][0].get('fx', '')
            key = hashlib.sha1(json.dumps([VERSION, l['text'], [(p, i, j.get('db'), j.get('fx'), j.get('comic'), t.get('q')) for j, t, p, i in parts]]).encode()).hexdigest()[:16]
            todo[key] = (key, l['text'], parts, fx); plan.setdefault(ch, []).append((l['id'], key))
    with cf.ProcessPoolExecutor(int(os.environ.get('JOBS', 4))) as ex: res = dict(zip(todo, ex.map(one, todo.values(), chunksize=4)))
    D = f'{GAME}/assets/audio/voice'; os.makedirs(D, exist_ok=True)
    book_f = f'{GAME}/audio/lines.js'
    book = json.loads(open(book_f).read().split('LINES = ', 1)[1].strip().rstrip(';')) if os.path.exists(book_f) else {}

    def write(ch):
        keys = list(dict.fromkeys(k for _, k in plan[ch]))
        data, table = codec.pack([res[k][0] for k in keys], SR, kbps, 'voip'); at = dict(zip(keys, table))
        codec.write(f'{D}/{ch}.ogg', data)
        lip = {i: [*res[k][1][:2], [round(t * 100) for t, _ in res[k][1][2]], ' '.join(w for _, w in res[k][1][2])] for i, k in plan[ch]}
        json.dump(lip, open(f'{D}/{ch}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
        return ch, {i: list(at[k]) for i, k in plan[ch]}, len(data)
    with cf.ThreadPoolExecutor(4) as ex:
        for ch, ent, n in ex.map(write, plan): book[ch] = ent
    if not only:
        for ch in [c for c in book if c not in plan]:
            del book[ch]
            for e in ('ogg', 'json'):
                if os.path.exists(f'{D}/{ch}.{e}'): os.remove(f'{D}/{ch}.{e}')
    rows = ',\n'.join(f'{json.dumps(ch)}:' + json.dumps(book[ch], separators=(',', ':')) for ch in sorted(book))
    open(book_f, 'w').write('// Written by tests/shrek-2/audio/voice/master.py. chapter -> line -> [start, length] in 48 kHz samples of assets/audio/voice/<chapter>.ogg\nexport const LINES = {\n' + rows + '\n};\n')
    secs = sum(len(r[0]) for r in res.values()) / SR
    size = sum(os.path.getsize(f'{D}/{f}') for f in os.listdir(D))
    print(f'{sum(len(v) for v in plan.values())} lines packed, {secs / 60:.1f} min; voice folder {size / 2 ** 20:.2f} MiB; {len(missing)} without a take')
    if missing: print(' '.join(missing[:40]))


if __name__ == '__main__':
    a = sys.argv[1:]; kb = 24
    if '--kbps' in a: i = a.index('--kbps'); kb = int(a[i + 1]); del a[i:i + 2]
    only = a[a.index('--only') + 1:] if '--only' in a else []
    main(a[0], a[1], only, kb)
