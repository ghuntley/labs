# Listens to a take so that nobody has to: which words were said, whose voice it is,
# how clean it sounds and what feeling it carries. Used only to choose between takes.
# All models run on ONNX Runtime from $STUDIO/m (see studio.sh).
import difflib, os, re, unicodedata
import numpy as np, soundfile as sf, soxr
from num2words import num2words
from rapidfuzz.distance import Levenshtein

M = os.environ.get('STUDIO', '/tmp/dcc-studio') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
EMOTIONS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_m = {}
SPAN = int(os.environ.get('STUDIO_SPAN', 10))   # seconds of a take the judges hear

def to16(y, sr):
    if y.ndim > 1: y = y.mean(1)
    return (soxr.resample(y, sr, 16000) if sr != 16000 else y).astype(np.float32)

def load(path): return to16(*sf.read(path, dtype='float32'))

def _pad(x, n=16000): return np.pad(x, (0, n - len(x))) if len(x) < n else x

def _run(name, x):
    if name not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False
        _m[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _m[name]
    return s.run([s.get_outputs()[-1].name], {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[0][0]

# ---------------------------------------------------------------- words
def hear(x, lead=0.3):
    """Transcript and [(word, start, end)] from Parakeet."""
    if 'asr' not in _m:
        import sherpa_onnx
        d = M + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(int(lead * 16000), np.float32)
    s = _m['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    r = s.result
    return r.text.strip(), [round(t - lead, 2) for t in r.timestamps]

SAME = [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'),
        (r'\balright\b', 'all right'), (r'\bbecause\b', 'cause'), (r'\bgod ?damn(ed)?\b', 'goddamn'), (r'\bgoddammit\b', 'goddamnit'),
        (r'\b(ha|haha|hah|ah|aah|oh|ooh|uh|um|hmm+|hm|mm+|mhm|huh|ew+|ugh|whoa|woah|hey)\b', ' '), (r'\b(and|a|the)\b', ' '),
        (r'our\b', 'or'), (r'tre\b', 'ter'), (r'is(e|ed|ing)\b', r'iz\1')]

def letters(t):
    """A rough phonetic spelling, so 'Carl' and 'Karl' agree."""
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ')
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    t = re.sub(r'(?<=\d),(?=\d{3})', '', t)
    t = re.sub(r'\d+\.\d+', lambda m: ' ' + num2words(float(m.group())) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group())) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    t = re.sub(r'[^a-z]', '', t)
    for a, b in [('ph', 'f'), ('ck', 'k'), ('gh', ''), ('wh', 'w'), ('kn', 'n'), ('wr', 'r'), ('c', 'k'), ('q', 'k'), ('x', 'ks'), ('z', 's'), ('y', 'i'), ('ou', 'o'), ('ee', 'i'), ('ea', 'i'), ('oo', 'u')]:
        t = t.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', t)

def miss(want, got):
    """(character error rate, longest missing or invented run)."""
    a, b = letters(want), letters(got)
    if not a: return 0.0, 0
    err = Levenshtein.distance(a, b) / len(a)
    if err == 0: return 0.0, 0
    ops = difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes()
    return err, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in ops if op != 'equal'] or [0])

# ---------------------------------------------------------------- voice and feeling
def speaker(x):
    v = _run('spk', _pad(x[:16000 * 20], 12000))
    return v / (np.linalg.norm(v) + 1e-9)

def natural(x): return float(_run('mos', _pad(x[:16000 * SPAN], 12000)))

def feel(x):
    """arousal, dominance, valence"""
    x = _pad(x[:16000 * (SPAN + 2)], 12000)
    return [float(v) for v in _run('dim', (x - x.mean()) / (x.std() + 1e-7))]

def emotion(x):
    p = np.maximum(_run('emo', _pad(x[:16000 * (SPAN + 2)])), 1e-12)
    return {k: round(float(v), 3) for k, v in zip(EMOTIONS, p) if v >= 0.01}

def pitch(x, lo=60, hi=600):
    """Median F0 in Hz, spread in semitones, voiced share."""
    import parselmouth
    f = parselmouth.Sound(_pad(x, 4000).astype(np.float64), 16000).to_pitch(pitch_floor=lo, pitch_ceiling=hi).selected_array['frequency']
    v = f[f > 0]
    share = float((f > 0).mean()) if len(f) else 0.0
    if len(v) < 6: return 0, 0.0, share
    return round(float(np.median(v))), round(float(12 * np.log2(np.percentile(v, 90) / np.percentile(v, 10))), 1), share

def shape(x):
    """Where speech starts and ends, the longest pause inside it and its level."""
    n = len(x) // 320
    empty = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0, lvl=-90.0)
    if n < 3: return empty
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return empty
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(on[0] * 0.02, 2), t1=round((on[-1] + 1) * 0.02, 2), speech=round((on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))

def listen(x, wants, ref=None, asr=True, limit=0.08):
    """Everything about one take. `wants` lists acceptable spellings of the line."""
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    o = {k: float(v) for k, v in o.items()}
    if o['speech'] < 0.12: return dict(o, heard='', miss=1.0, lost=99, sim=0.0, mos=0.0, f0=0, rng=0.0, voiced=0.0, A=0.0, D=0.0, V=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o.update(heard='', miss=0.0, lost=0)
    if asr:
        best = lambda h: min(miss(w, h) for w in wants)
        h, ts = hear(seg); e, lost = best(h)
        if e > limit:
            h2, ts2 = hear(x, 0.6); e2, l2 = best(h2)
            if e2 < e: h, e, lost, ts = h2, e2, l2, [t - o['t0'] for t in ts2]
        o.update(heard=h, miss=round(e, 3), lost=lost)
        if ts: o.update(w0=round(max(0, ts[0]), 2), w1=round(max(0, o['speech'] - ts[-1]), 2))
    v = speaker(seg)
    if ref is None: o['spk'] = v
    else: o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(natural(seg), 2)
    o['f0'], o['rng'], vs = pitch(seg); o['voiced'] = round(vs, 2)
    a, d, val = feel(seg); o.update(A=round(a, 3), D=round(d, 3), V=round(val, 3), emo=emotion(seg))
    return o
