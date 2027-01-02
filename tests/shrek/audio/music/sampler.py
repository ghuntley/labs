"""A small offline SFZ sampler. Instruments are levelled against each other and checked for octave."""
import glob, json, os, re
import numpy as np, soundfile as sf, soxr

D = os.environ.get('SND', '/tmp/snd')
SR = 32000
CACHE = D + '/cache'
NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def key(v):
    v = str(v).strip().lower()
    if re.fullmatch(r'-?\d+', v): return int(v)
    m = re.fullmatch(r'([a-g])([#b]?)(-?\d)', v)
    return 12 * (int(m.group(3)) + 1) + NOTE[m.group(1)] + {'#': 1, 'b': -1, '': 0}[m.group(2)]


def parse(path):
    txt = open(path, encoding='utf-8', errors='replace').read()
    txt = re.sub(r'//[^\n]*', '', txt)
    base = os.path.dirname(path); ctl, glob_, grp, regions, cur, scope = {}, {}, {}, [], None, None
    for tok in re.split(r'(<\w+>)', txt):
        if re.fullmatch(r'<\w+>', tok):
            scope = tok
            if tok == '<global>': glob_ = {}; cur = glob_
            elif tok == '<group>': grp = {}; cur = grp
            elif tok == '<control>': cur = ctl
            elif tok == '<region>': cur = {}; regions.append((glob_, grp, cur))
            else: cur = {}
            continue
        if cur is None: continue
        for k, v in re.findall(r'(\w+)=(.*?)(?=\s+\w+=|\s*$)', tok.replace('\r', ''), re.S | re.M): cur[k] = v.strip()
    out = []
    for g, r, c in regions:
        o = {**g, **r, **c}
        if 'sample' not in o or o.get('trigger', 'attack') != 'attack' or o['sample'].startswith('*'): continue
        if 'sw_last' in o and o.get('sw_default', o['sw_last']) != o['sw_last']: continue
        f = os.path.join(base, (ctl.get('default_path', '') + o['sample']).replace('\\', '/'))
        k = key(o['key']) if 'key' in o else None
        lo, hi = key(o.get('lokey', k if k is not None else 0)), key(o.get('hikey', k if k is not None else 127))
        lv = int(o.get('lovel', o.get('xfin_lovel', 0))); hv = int(o.get('hivel', o.get('xfout_hivel', 127)))
        out.append(dict(f=f, lo=lo, hi=hi, c=key(o.get('pitch_keycenter', k if k is not None else 60)), lv=lv, hv=hv, vol=float(o.get('volume', 0)),
                        tune=float(o.get('tune', 0)), off=int(float(o.get('offset', 0))), ls=int(o.get('loop_start', -1)), le=int(o.get('loop_end', -1)),
                        mode=o.get('loop_mode', ''), rel=float(o.get('ampeg_release', 0.3)), att=float(o.get('ampeg_attack', 0))))
    return out


_wav = {}; _held = [0]
LIMIT = float(os.environ.get('SND_CACHE_MB', 600)) * 2 ** 20


def hold(n):
    """Keeps decoded samples within LIMIT bytes."""
    _held[0] += n
    if _held[0] > LIMIT:
        _wav.clear(); _held[0] = 0
        for m in _memos: m.clear()


_memos = []


def load(f, most=12.0):
    if f in _wav: return _wav[f]
    info = sf.info(f); x, sr = sf.read(f, dtype='float32', always_2d=True, frames=int(most * info.samplerate))
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    x = x[:, :2]
    if sr != SR: x = soxr.resample(x, sr, SR).astype(np.float32)
    hold(x.nbytes); _wav[f] = (x, SR / sr); return _wav[f]


def rms(x):
    """Level of the loud part of a sample."""
    m = x.mean(1); n = SR // 20; k = max(1, len(m) // n)
    e = np.sqrt((m[:k * n].reshape(k, -1) ** 2).mean(1)) if len(m) >= n else np.array([np.sqrt((m ** 2).mean())])
    return float(np.sqrt((np.sort(e)[-max(1, min(k, 8)):] ** 2).mean())) + 1e-7


def pitch_of(x, guess):
    import parselmouth
    m = x[:SR].mean(1).astype(np.float64); hz = 440 * 2 ** ((guess - 69) / 12)
    try:
        f = parselmouth.Sound(m, SR).to_pitch_ac(pitch_floor=max(30, hz / 4.5), pitch_ceiling=min(5000, hz * 4.5)).selected_array['frequency']
    except Exception: return None
    f = f[f > 0]
    return 69 + 12 * np.log2(np.median(f) / 440) if len(f) > 3 else None


class Inst:
    """kind: 'sus' held notes, 'short' staccato/pizz, 'ring' struck or plucked, 'hit' unpitched."""
    def __init__(s, name, path, kind='sus', rel=None, att=0.0, shift=None, most=None, skip=0.0, even=0.6, layers=3, rr=2, **k):
        s.name, s.kind, s.rel, s.att, s.skip, s.opt = name, kind, rel, att, skip, k
        s.most = most or {'sus': 7, 'short': 1.5, 'ring': 5, 'hit': 5}[kind]
        cf = f'{CACHE}/{name}.json'
        if os.path.exists(cf): s.R, s.shift = json.load(open(cf))
        else:
            path = glob.glob(f'{D}/{path}')[0]; R = [r for r in parse(path) if os.path.exists(r['f'])]
            if not R: raise RuntimeError(f'no samples for {name}: {path}')
            # thin out velocity layers and round robins
            by = {}
            for r in R: by.setdefault(r['c'], {}).setdefault((r['lv'], r['hv']), []).append(r)
            keep = []
            for c, L in by.items():
                ks = sorted(L)
                if len(ks) > layers: ks = [ks[int(round(i))] for i in np.linspace(0, len(ks) - 1, layers)]
                for i, kk in enumerate(ks):
                    for r in L[kk][:rr]: keep.append(dict(r, layer=i, nl=len(ks)))
            R = keep
            for r in R:
                x, q = load(r['f'], s.most); r['lvl'] = rms(x[int(r['off'] * q):]) * 10 ** (r['vol'] / 20)
            s.shift = shift
            if shift is None:
                s.shift = 0
                if kind != 'hit':
                    cs = sorted({r['c'] for r in R}); d = []
                    for c in cs[len(cs) // 4: len(cs) * 3 // 4 + 1: max(1, len(cs) // 8)]:
                        r = [r for r in R if r['c'] == c][-1]; p = pitch_of(load(r['f'], s.most)[0][SR // 10:], c)
                        if p is not None: d.append(p - c)
                    if d: s.shift = int(round(np.median(d) / 12)) * 12
            s.R = R; os.makedirs(CACHE, exist_ok=True); json.dump([R, s.shift], open(cf, 'w'))
        # level: every instrument sits near the same loudness; velocity layers keep some of their spread
        top = {}
        for r in s.R: top.setdefault(r['c'], []).append(r['lvl'])
        allm = np.median([max(v) for v in top.values()])
        s.by = {}
        for r in s.R:
            ref = max(top[r['c']]) if kind != 'hit' else max(top[r['c']])
            norm = (allm / ref) ** even if kind != 'hit' else allm / ref
            r['g'] = 0.1 / allm * norm * 10 ** (r['vol'] / 20)
            r['g'] *= (ref / r['lvl']) ** (0.5 if kind != 'hit' else 0.3)
            s.by.setdefault(r['c'] + s.shift, []).append(r)
        s.keys = np.array(sorted(s.by)); s.n = 0; s.memo = {}; _memos.append(s.memo)

    def pick(s, p, v):
        c = int(s.keys[np.abs(s.keys - p).argmin()]); R = s.by[c]
        nl = R[0]['nl']; L = min(nl - 1, int(v * nl)); R = [r for r in R if r['layer'] == L] or R
        s.n += 1; return R[s.n % len(R)], c

    def wave(s, r, semis):
        k = (r['f'], round(semis, 2))
        if k in s.memo: return s.memo[k]
        x, q = load(r['f'], s.most if r['le'] < 0 else 30)
        a = int(r['off'] * q)
        if r['le'] > 0 and r['mode'] != 'no_loop':
            ls, le = int(r['ls'] * q), min(len(x), int(r['le'] * q))
            if le - ls > 200:
                body = x[ls:le]; x = np.concatenate([x[a:le]] + [body] * int(np.ceil(max(0, s.most * SR - le) / len(body))))
            else: x = x[a:]
        else:
            x = x[a:]
            if s.kind == 'sus' and len(x) < s.most * SR * 0.9 and len(x) > SR:   # stretch a short sustain by folding its middle back on itself
                i0, i1, f = int(len(x) * 0.35), int(len(x) * 0.8), SR // 4
                seg = x[i0:i1]; w = np.linspace(0, 1, f)[:, None] ** 0.5; parts = [x[:i1].copy()]
                tot = i1
                while tot < s.most * SR:
                    parts[-1][-f:] = parts[-1][-f:] * w[::-1] + seg[:f] * w; parts.append(seg[f:].copy()); tot += len(seg) - f
                x = np.concatenate(parts)
        if s.kind in ('short', 'hit', 'ring'):   # trim leading silence
            e = np.abs(x[:SR // 2]).max(1); on = np.argmax(e > e.max() * 0.03); x = x[max(0, on - 40):]
        ratio = 2 ** ((semis + r['tune'] / 100) / 12)
        if abs(ratio - 1) > 1e-4: x = soxr.resample(x, SR * ratio, SR, quality='MQ').astype(np.float32)
        x = x[:int(s.most * SR)]
        x = np.ascontiguousarray(x); hold(x.nbytes)
        s.memo[k] = x; return x

    def note(s, p, v, dur, legato=False, swell=0.0):
        """-> stereo samples for one note. v 0..1, dur seconds."""
        if s.kind != 'hit':
            reach = s.opt.get('reach', 5)
            while p > s.keys[-1] + reach: p -= 12
            while p < s.keys[0] - 5: p += 12
        r, c = s.pick(p, v); x = s.wave(r, p - c)
        g = r['g'] * (0.25 + 0.75 * v) ** 1.6 * 1.6
        if s.kind == 'hit':
            y = x * g; return y
        if s.kind == 'short':
            n = min(len(x), int(max(dur, 0.25) * SR + 0.25 * SR)); y = x[:n] * g
            f = min(n, int(0.12 * SR)); y[n - f:] *= np.linspace(1, 0, f)[:, None]; return y
        rel = s.rel if s.rel is not None else min(max(r['rel'], 0.08), 0.8)
        a = int((0.12 if legato else s.skip) * SR) if s.kind == 'sus' else 0
        n = min(len(x) - a, int((dur + rel) * SR)); y = x[a:a + n] * g
        att = max(s.att, 0.07 if legato else 0.004)
        na = min(n, int(att * SR)); y[:na] *= (np.linspace(0, 1, na) ** 1.5)[:, None]
        i = min(n, int(dur * SR)); m = n - i
        if m > 0: y[i:] *= np.exp(-5 * np.arange(m) / m)[:, None] * np.linspace(1, 0, m)[:, None] ** 0.3
        if swell and s.kind == 'sus':
            t = np.linspace(0, 1, n); y *= (1 + swell * (t - 0.5) if swell > 0 else 1 + swell * t)[:, None].clip(0.1, 2)
        return y
