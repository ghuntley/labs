"""Automatic listening for recorded takes: words heard (Parakeet), speaker identity (WeSpeaker),
naturalness (UTMOS), arousal and valence (audeering wav2vec2), emotion class (emotion2vec+) and pitch (Praat).
These models only help choose between takes. None of them ship with the game."""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

M = os.environ.get('P1_HOME', '/tmp/wv') + '/m'
TH = int(os.environ.get('P1_THREADS', os.cpu_count() or 4))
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
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3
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


SAME = [(r'\bmrs\b', 'missus'), (r'\bdr\b', 'doctor'), (r'\bcentre', 'center'), (r'\bmr\b', 'mister'), (r'\bok\b', 'okay'), (r'\bgrey\b', 'gray'), (r'\balright\b', 'all right'), (r'\bmum\b', 'mom'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|whoa|woah)\b', ' '), (r'\b(and|hundred|thousand|million|billion)\b', ' '), (r'our\b', 'or')]


def letters(t):
    from num2words import num2words
    t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t).replace('%', ' percent').replace('$', '').replace('&', ' and ')
    t = re.sub(r'(\d+):(\d+)', r'\1 \2', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\b(1[1-9]\d\d)\b', lambda m: ' ' + num2words(int(m.group()), to='year') + ' ', t)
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
