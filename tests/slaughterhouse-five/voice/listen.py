"""Automatic listening, used only to choose between takes. None of these models ship.

Words: NVIDIA Parakeet. Speaker identity: WeSpeaker. Naturalness: UTMOS.
Arousal, dominance and valence: audeering wav2vec2. Emotion class: emotion2vec+. Pitch: Praat."""
import difflib, math, os, re, unicodedata
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('S5_VOICE', '/tmp/s5v') + '/m'
THREADS = int(os.environ.get('S5_THREADS', os.cpu_count() or 4))
EMOTIONS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_models = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr != 16000:
        g = math.gcd(sr, 16000); a = resample_poly(a, 16000 // g, sr // g)
    return np.asarray(a, np.float32)


def load(path): return to16(*sf.read(path, dtype='float32'))
def padded(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def _run(name, x):
    if name not in _models:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False; o.enable_mem_pattern = False
        _models[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _models[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def hear(x):
    """Transcript and the times of its first and last words."""
    if 'asr' not in _models:
        import sherpa_onnx
        d = M + '/asr/'
        _models['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx',
                                                                       joiner=d + 'joiner.int8.onnx', tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(4800, np.float32); s = _models['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _models['asr'].decode_stream(s); r = s.result
    ts = [t - 0.3 for tok, t in zip(r.tokens, r.timestamps) if re.search(r'\w', tok)]
    return r.text.strip(), ((max(0, ts[0]), ts[-1]) if ts else (0, 0))


def voiceprint(x):
    if 'spk' not in _models:
        import sherpa_onnx
        _models['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=THREADS))
    s = _models['spk'].create_stream(); s.accept_waveform(16000, padded(x)); s.input_finished()
    v = np.array(_models['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x): return float(_run('utmos', padded(x[:16000 * 12])))


def dims(x):
    x = padded(x[:16000 * 15]); return [float(v) for v in _run('dim', (x - x.mean()) / (x.std() + 1e-7))]


def emotion(x): return {k: round(float(v), 3) for k, v in zip(EMOTIONS, _run('e2v', padded(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=650).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


SAME = [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bdr\b', 'doctor'), (r'\bst\b', 'saint'), (r'\bjr\b', 'junior'), (r'\bok\b', 'okay'),
        (r'\bgonna\b', 'going to'), (r'\balright\b', 'all right'), (r'\bgrey\b', 'gray'), (r'\baye\b', 'i'), (r'\bbye bye\b', 'byebye'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|mmm|huh|ooh)\b', ' '), (r'\b(and|a|an|one|hundred|thousand|million|the|dollars?|cents?)\b', ' '),
        (r'our\b', 'or'), (r'tre\b', 'ter'), (r'll(er|ers|ing|ed)\b', r'l\1'), (r'ence\b', 'ense'), (r'ae', 'e'), (r'oe', 'e')]


def letters(t, years=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'")
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    t = re.sub(r'(?<=\d),(?=\d)', '', t).replace('-', ' ')
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m.group()), to='year') if years and 100 <= int(m.group()) < 3000 else num2words(int(m.group()))) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(want, got):
    """Agreement of the letters, and the longest stretch dropped or invented."""
    a = letters(want)
    if not a: return 1.0, 0
    best = (0.0, 99)
    for years in ((False, True) if re.search(r'\d{3}', got) else (False,)):
        sm = difflib.SequenceMatcher(None, a, letters(got, years), autojunk=False); r = sm.ratio()
        if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best


def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90, tail=0)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    # How loud the very end of the file still is: a high value means the take was cut mid-word.
    tail = float(db[-3:].mean() - np.percentile(db[on], 80))
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.9).sum()), 2), lvl=round(float(db[on].mean()), 1), tail=round(tail, 1))


def listen(x, wants, ref=None, full=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={}, pre=0, post=0)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'], (w0, w1) = hear(seg)
    acc, lost = max(match(w, o['heard']) for w in wants)
    o.update(acc=round(acc, 3), lost=lost, pre=round(w0, 2), post=round(max(0, o['speech'] - w1), 2) if o['heard'] else 0)
    v = voiceprint(seg)
    if ref is None: o['vp'] = [round(float(k), 4) for k in v]
    else: o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    o['emo'] = emotion(seg) if full else {}
    return o
