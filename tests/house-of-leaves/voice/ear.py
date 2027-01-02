"""Automatic listening, used only to choose between takes. None of these models ship with the game.

Words: Parakeet TDT. Identity: WeSpeaker. Naturalness: UTMOS.
Arousal, dominance, valence: audeering wav2vec2. Emotion class: emotion2vec+. Pitch: Praat.
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('STUDIO', '/tmp/d3') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_m = {}


def to16(a, sr):
    if a.ndim > 1:
        a = a.mean(1)
    if sr == 16000:
        return a.astype(np.float32)
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def load(path):
    return to16(*sf.read(path, dtype='float32'))


def _pad(x, n=16000):
    return np.pad(x, (0, max(0, n - len(x))))


def _onnx(name, x):
    if name not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = THREADS
        o.log_severity_level = 3
        _m[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _m[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def hear(x):
    import sherpa_onnx
    if 'asr' not in _m:
        d = M + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx',
                                                                  joiner=d + 'joiner.int8.onnx', tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(5000, np.float32)
    s = _m['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    return s.result.text.strip()


def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _m:
        _m['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=THREADS))
    s = _m['spk'].create_stream()
    s.accept_waveform(16000, _pad(x))
    s.input_finished()
    v = np.array(_m['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x):
    return float(_onnx('utmos', _pad(x[:16000 * 12])))


def dims(x):
    x = _pad(x[:16000 * 15])
    return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]


def emotion(x):
    return {k: round(float(v), 3) for k, v in zip(EMO, _onnx('e2v', _pad(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    import parselmouth
    snd = parselmouth.Sound(x.astype(np.float64), 16000)
    p = snd.to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']
    v = p[p > 0]
    if len(v) < 6:
        return 0, 0.0, 0.0
    # a second, tighter pass avoids octave errors
    med = float(np.median(v))
    p = snd.to_pitch_ac(pitch_floor=max(55, med * 0.6), pitch_ceiling=min(700, med * 1.9)).selected_array['frequency']
    v = p[p > 0]
    if len(v) < 6:
        return round(med), 0.0, 0.0
    return round(float(np.median(v))), round(float(12 * np.log2(np.percentile(v, 90) / np.percentile(v, 10))), 1), round(len(v) / len(p), 2)


SAME = [(r'\bmrs\b', 'missus'), (r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bst\b', 'saint'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'),
        (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'), (r'\balright\b', 'all right'), (r'\bgrey\b', 'gray'), (r'\bmum\b', 'mom'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|ugh|whoa|woah|hey)\b', ' '),
        (r'\b(and|a|an|one|hundred|thousand|million|billion|the|number)\b', ' '),
        (r'our(s|ed|ite|ites)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing)\b', r'iz\1'), (r'll', 'l'), (r'ence\b', 'ense'),
        (r'mme\b', 'm'), (r'ae', 'e'), (r'oe', 'e'), (r'ogue\b', 'og'), (r'ou', 'o')]


def letters(t, year=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace("'", '').replace('%', ' percent').replace('&', ' and ').replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'\$(\d+)', r'\1 dollars', t)
    t = re.sub(r'(\d+):(\d\d)', r'\1 \2', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)
    t = re.sub(r'\b(1[6-9]\d0)s\b', lambda m: ' ' + num2words(int(m[1]), to='year')[:-1] + 'ies ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m[0]), to='year') if year and 1000 <= int(m[0]) < 3000 else num2words(int(m[0]))) + ' ', t).replace('-', ' ')
    for a, b in SAME:
        t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(want, got):
    """Letter agreement, the longest missing or invented run, and letters missing at either end."""
    best = (0.0, 99, 99)
    for year in ((False, True) if re.search(r'\d{4}', got + want) else (False,)):
        a, b = letters(want, year), letters(got, year)
        if not a:
            return 1.0, 0, 0
        sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
        r = sm.ratio()
        if r > best[0]:
            lost = edge = 0
            for op, i1, i2, j1, j2 in sm.get_opcodes():
                if op == 'equal':
                    continue
                lost = max(lost, i2 - i1, j2 - j1)
                if i2 == len(a) or i1 == 0:
                    edge = max(edge, (i2 - i1) - (j2 - j1))
            best = (r, lost, edge)
    return best


def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3:
        return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3:
        return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None, full=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12:
        return dict(o, acc=0.0, lost=99, edge=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, vf=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[max(0, int((o['t0'] - 0.05) * 16000)):int((o['t1'] + 0.1) * 16000)]
    o['heard'] = hear(seg)
    acc, lost, edge = max(match(w, o['heard']) for w in wants)
    o.update(acc=round(acc, 3), lost=lost, edge=edge)
    v = voiceprint(seg)
    if ref is None:
        o['vp'] = [round(float(k), 4) for k in v]
    else:
        o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2)
    o['f0'], o['rng'], o['vf'] = pitch(seg)
    a, d, val = dims(seg)
    o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    o['emo'] = emotion(seg) if full else {}
    return o
