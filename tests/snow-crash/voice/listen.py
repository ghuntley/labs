"""Measures a take so that the best one can be chosen. None of these models ship.

Words: Parakeet TDT 0.6B. Speaker: CAM++. Naturalness: UTMOS22.
Arousal, dominance, valence: audeering wav2vec2. Emotion class: emotion2vec+.
Pitch: Praat.
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('STUDIO', '/tmp/studio') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
EMOTIONS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_m = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a.astype(np.float32)
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def load(path): return to16(*sf.read(path, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def onnx(name, x):
    if name not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False
        _m[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _m[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def hear(x):
    if 'asr' not in _m:
        import sherpa_onnx
        d = M + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(6000, np.float32); s = _m['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    return s.result.text.strip()


def voiceprint(x):
    if 'spk' not in _m:
        import sherpa_onnx
        _m['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=THREADS))
    s = _m['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_m['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x): return float(onnx('utmos', pad(x[:16000 * 12])))


def dims(x):
    x = pad(x[:16000 * 15])
    return [float(v) for v in onnx('dim', (x - x.mean()) / np.sqrt(x.var() + 1e-7))]


def emotion(x): return {k: round(float(v), 2) for k, v in zip(EMOTIONS, onnx('e2v', pad(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=65, pitch_ceiling=550).selected_array['frequency']
    p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


SAME = [(r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'),
        (r'\bgotta\b', 'got to'), (r'\bkinda\b', 'kind of'), (r'\balright\b', 'all right'), (r'\bhero\b', 'hiro'), (r'\bng\b', 'ing'), (r'\bkourier', 'courier'),
        (r"\bcould've\b", 'could have'), (r"\bshould've\b", 'should have'), (r"\bwould've\b", 'would have'), (r"\bcause\b", 'because'),
        (r"in'(?=\W|$)", 'ing'), (r'\b(ha|haha|hah|haw|ah|oh|uh|um|hmm|hm|mm|huh|ooh|aw|ugh|whoa|wow)\b', ' '), (r"\bem\b", 'them'), (r"\ber\b", 'her'),
        (r'\bmay\b', 'me'), (r'\bya\b', 'you'), (r'\bms\b', 'miz'),
        (r'\b(and|a|an|the|hundred|thousand|million|point|dollars?)\b', ' ')]


def letters(t, alt=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+):(\d+)', r'\1 \2', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m.group(1)))} point ' + ' '.join(num2words(int(c)) for c in m.group(2)) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)

    def num(m):
        s = m.group(); n = int(s)
        if alt and len(s) in (3, 4): return f' {num2words(int(s[:-2]))} {num2words(int(s[-2:]))} '
        if alt and len(s) > 4: return ' ' + ' '.join(num2words(int(c)) for c in s) + ' '
        return ' ' + (num2words(n, to='year') if 1100 <= n < 2100 else num2words(n)) + ' '
    t = re.sub(r'\d+', num, t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(wants, got):
    """Letter agreement, and the longest stretch dropped or invented."""
    best = (0.0, 99)
    for w in wants:
        a = letters(w)
        if not a: return 1.0, 0
        for alt in ((False, True) if re.search(r'\d{3}', got) else (False,)):
            sm = difflib.SequenceMatcher(None, a, letters(got, alt), autojunk=False); r = sm.ratio()
            if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best


def shape(x):
    n = len(x) // 320
    none = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0, lvl=-90.0)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None, keep=False):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg)
    acc, lost = match(wants, o['heard']) if wants else (1.0, 0)
    o.update(acc=round(acc, 3), lost=lost)
    v = voiceprint(seg)
    if ref is not None: o['sim'] = round(float(v @ ref), 3)
    if keep: o['vp'] = [round(float(c), 3) for c in v]
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=emotion(seg))
    return o
