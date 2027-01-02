"""Automatic listening for recorded takes: words heard (Parakeet), speaker identity (WeSpeaker),
naturalness (UTMOS), arousal and valence (audeering wav2vec2), emotion class (emotion2vec+) and pitch (Praat).
These models only help choose between takes. None of them ship with the game."""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

M = os.environ.get('DIA_HOME', '/tmp/dv') + '/m'
TH = int(os.environ.get('DIA_THREADS', os.cpu_count() or 4))
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_c = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a.astype(np.float32)
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def load(p): return to16(*sf.read(p, dtype='float32'))


def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def hear(x):
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=TH, model_type='nemo_transducer')
    z = np.zeros(5000, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s)
    return s.result.text.strip()


def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x): return float(_onnx('utmos', pad(x[:16000 * 12])))
def dims(x):
    x = pad(x[:16000 * 15]); return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]
def emotion(x): return {k: round(float(v), 3) for k, v in zip(EMO, _onnx('e2v', pad(x[:16000 * 15])))}


def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=65, pitch_ceiling=650).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


SAME = [(r'\bmrs\b', 'missus'), (r'\bmr\b', 'mister'), (r'\bok\b', 'okay'), (r'\bgrey\b', 'gray'), (r'\balright\b', 'all right'), (r'\bmum\b', 'mom'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|whoa|woah)\b', ' '), (r'\b(and|hundred|thousand|million|billion)\b', ' '), (r'our\b', 'or')]


def letters(t):
    from num2words import num2words
    t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group())) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(want, got):
    """Letter-level agreement, forgiving of invented names."""
    a, b = letters(want), letters(got)
    if not a: return 1.0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


def shape(x):
    """Where the speech is, how long it runs and its longest pause."""
    n = len(x) // 320
    if n < 3: return dict(t0=0, t1=0, speech=0, gap=0, lvl=-90)
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return dict(t0=0, t1=0, speech=0, gap=0, lvl=-90)
    gap = (np.diff(on).max() - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2), gap=round(float(gap), 2), idle=round(float(np.maximum(0, (np.diff(on) - 1) * 0.02 - 0.8).sum()), 2),
                lvl=round(float(db[on].mean()), 1))


def judge(x, wants, ref=None, full=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg); o['acc'] = round(max(match(w, o['heard']) for w in wants), 3)
    v = voiceprint(seg)
    if ref is None: o['vp'] = [round(float(k), 4) for k in v]
    else: o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    if full: o['emo'] = {k: p for k, p in emotion(seg).items() if p >= 0.03}
    return o


def feeling(o, f):
    """How well a take lands on the intended arousal, valence and emotion, roughly -1..1."""
    if not f: return 0.0
    s = 0.0
    def off(k, mid):  # falling short of the intended feeling costs more than going past it
        d = o[k] - f[k]; over = (d > 0) == (f[k] > mid)
        return abs(d) * (0.5 if over else 1)
    if 'aro' in f: s -= min(1, off('aro', 0.48) * 3)
    if 'val' in f: s -= min(1, off('val', 0.42) * 2.5) * 0.6
    emo = o.get('emo', {})
    if f.get('emo'): s += min(1, sum(emo.get(e, 0) for e in f['emo'])) * 0.8
    if f.get('avoid'): s -= min(1, sum(emo.get(e, 0) for e in f['avoid'])) * 0.4
    if f.get('live'): s += min(o['rng'], 12) / 12 * 0.3
    return s


def climb(o, j):
    """Semitones above the voice's resting pitch. Deep voices are allowed to climb a little further."""
    if j.get('hush') or not (o.get('f0') and j.get('f0')): return 0.0
    st = 12 * math.log2(o['f0'] / j['f0'])
    return st - min(st, max(0.0, 12 * math.log2(140 / j['f0'])) * 0.6) if st > 0 else st


def ceiling(j):
    """The arousal past which this line starts to sound overplayed."""
    if j.get('who') == 'n': return 0.76
    return min(0.95, max(0.9 if j.get('hot') else 0.83, j.get('rest', 0.48) + 0.14))


def excess(o, j):
    """How far a take overshoots, in semitones past what the mood allows. Zero or less is comfortable."""
    if o.get('speech', 0) < 1.2 or j.get('hush'): return -9.0
    return max(climb(o, j) - room(j), (o['aro'] - ceiling(j)) * 50)


def room(j): return min(11, 6 + j.get('rise', 5 if j.get('hot') else 0))


def drag(o, j):
    """What overplaying costs a take. Well past an octave a voice stops sounding like its owner."""
    if o.get('speech', 0) < 1.2 or j.get('hush'): return 0.0
    st = climb(o, j); over = max(0, st - room(j))
    return 0.2 * over + 0.25 * max(0, over - 3) + 0.1 * max(0, -st - 7) + 8 * max(0, o['aro'] - ceiling(j))


def overdone(o, j):
    if 'aro' not in o: return False
    return excess(o, j) > (4 if o.get('sim', 0) > 0.62 and o.get('mos', 0) > 3.8 else 2)


def flat(o, j):
    f = (j.get('feel') or {}).get('aro')
    return bool(f) and 'aro' in o and o['speech'] >= 1.2 and o['aro'] < f - 0.13


def score(o, j):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.85)
    ratio = (sp - o.get('idle', max(0, o['gap'] - 0.8))) / j['exp']
    tiny = sp < 1.6
    simmin = j.get('simmin', 0.0 if tiny else 0.25 if sp < 3 else 0.35)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.3 if sp < 3 else 2.7)
    leak = re.match(r'\W*directions?\b', o.get('heard', ''), re.I) and not any(re.match(r'\W*direction', x, re.I) for x in j.get('want', []))
    # a take that still sounds clean and like its owner may go further
    wild = not tiny and excess(o, j) > 5 and not (o['sim'] > 0.62 and o['mos'] > 3.8)
    why = [n for n, bad in (('words', o['acc'] < need or leak), ('length', not 0.45 <= ratio <= (3.2 if w <= 3 else 2.3)), ('pause', o['gap'] > 6),
                            ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped')),
                            ('overdone', wild)) if bad]
    o['feel'] = round(feeling(o, j.get('feel')), 3); o['st'] = round(climb(o, j), 1); o['drag'] = round(drag(o, j), 3)
    s = 8 * o['acc'] + 0.5 * o['mos'] + 2.0 * min(o['sim'], 0.75) + j.get('fw', 1) * o['feel'] - o['drag']
    s -= max(0, ratio - 1.6) * 2 + max(0, 0.6 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.5 + (3 if o.get('capped') else 0)
    return round(s, 3), not why, ','.join(why)


# Choosing what to record next.

def temper(seen, j):
    """The rung to start from for this voice, learned from how its earlier heated takes came out.
    `seen` holds (rung, lean) pairs, counted from the plain reading, where lean is +1 for an overplayed take and -1 for a flat one."""
    zero = j.get('zero', 0); at = j.get('start', 0) - zero + 0.5
    for rung, how in seen:
        if not how: at += (rung - at) * 0.2
        elif how > 0: at += max(0.15 if rung >= at - 2 else 0, (rung + 2 - at) * 0.4)
        else: at -= max(0.1 if rung <= at + 2 else 0, (at - rung + 2) * 0.4)
        at = max(-zero, min(3.4, at))
    return max(0, min(2 + zero, int(at + zero)))


def lean(o, j): return 1 if overdone(o, j) or (not o.get('ok') and excess(o, j) > 0) else -1 if flat(o, j) else 0


def upcoming(j, takes):
    have = {t['i'] for t in takes}; left = [i for i in range(len(j['takes'])) if i not in have]
    least = min(j.get('min', 1), len(j['takes']))
    if len(takes) < least: return left[:least - len(takes)]
    if not left: return []
    good = [t for t in takes if t['ok']]
    if not good: return left[:2]
    fixes = [i for i in left if j['takes'][i].get('step') == 'fix']
    if fixes:
        tried = [t['rung'] for t in takes if 'rung' in t]
        if tried and all(lean(t, j) > 0 for t in good) and max(tried) < len(j['rungs']) - 1: return fixes[:1]
        if tried and len(takes) == least and all(lean(t, j) for t in good): return fixes[:1]  # flat, or straddling the mark
    if len(takes) > least: return []
    if all(overdone(t, j) for t in good) and j['takes'][left[0]].get('mild'): return left[:1]
    return [] if max(t['feel'] for t in good) >= j.get('floor', -9) else left[:1]


def wording(j, i, takes, seen=()):
    """The text for take i, and its rung on the ladder when the line has one."""
    t = j['takes'][i]; good = [x for x in takes if x['ok']]
    if 'step' in t and j.get('rungs'):
        last = len(j['rungs']) - 1; tried = sorted(x['rung'] for x in takes if 'rung' in x)
        if t['step'] != 'fix':
            # with little known about a voice, spread the two readings further apart
            at = temper(seen, j); gap = 2 if len(seen) < 4 and at - j.get('zero', 0) < 2 else 1
            rung = min(last, at + gap * t['step'])
        elif not tried: rung = temper(seen, j)
        else:
            leans = [lean(x, j) for x in (good or takes)]
            if all(x > 0 for x in leans) or (not good and any(x > 0 for x in leans)) or (not good and any(w in x.get('why', '') for x in takes for w in ('voice', 'quality'))):
                rung = min(last, tried[-1] + 1 + (0 if good else i - 2))
            elif good and any(x > 0 for x in leans):  # one too strong and one too weak: go between, or try the stronger again
                rung = (tried[0] + tried[-1]) // 2
            elif good: rung = max(0, tried[0] - 1)
            else: rung = tried[min(len(tried) - 1, i - 2)]
        return j['rungs'][rung], rung
    hot = any(overdone(x, j) for x in takes) and (not good or all(overdone(x, j) for x in good)) or not good and any(w in x.get('why', '') for x in takes for w in ('voice', 'quality', 'overdone'))
    return (t['mild'] if hot and t.get('mild') else t['more'] if good and t.get('more') else t['text']), None
