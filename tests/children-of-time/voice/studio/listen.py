"""Listens back to a recorded take so the best one can be kept. None of these models ship with the game.

words: Parakeet TDT 0.6B v2        speaker: WeSpeaker ResNet34        naturalness: UTMOS22
arousal, dominance, valence: audeering wav2vec2        emotion class: emotion2vec+ large        pitch: Praat
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

MODELS = os.environ.get('STUDIO', '/tmp/studio') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
EMOTIONS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_m = {}


def to16(a, sr):
    if a.ndim > 1:
        a = a.mean(1)
    if sr != 16000:
        g = math.gcd(sr, 16000)
        a = resample_poly(a, 16000 // g, sr // g)
    return a.astype(np.float32)


def load(path):
    return to16(*sf.read(path, dtype='float32'))


def at_least(x, n=16000):
    return np.pad(x, (0, max(0, n - len(x))))


def _onnx(name, x):
    if name not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = THREADS; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _m[name] = ort.InferenceSession(f'{MODELS}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _m[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def words(x):
    """What was said, as [(word, start seconds)]."""
    if 'asr' not in _m:
        import sherpa_onnx
        d = MODELS + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(
            encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
            tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(6000, np.float32)
    s = _m['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    out = []
    for t, at in zip(s.result.tokens, s.result.timestamps):
        if t.startswith((' ', '\u2581')) or not out:
            out.append([t.strip(' \u2581'), max(0.0, at - 0.375)])
        else:
            out[-1][0] += t
    return s.result.text.strip(), out


def voiceprint(x):
    if 'spk' not in _m:
        import sherpa_onnx
        _m['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=MODELS + '/spk.onnx', num_threads=THREADS))
    s = _m['spk'].create_stream(); s.accept_waveform(16000, at_least(x)); s.input_finished()
    v = np.array(_m['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def naturalness(x):
    return float(_onnx('utmos', at_least(x[:16000 * 12])))


def dims(x):
    x = at_least(x[:16000 * 15])
    return [float(v) for v in _onnx('dim', (x - x.mean()) / np.sqrt(x.var() + 1e-7))]


def emotion(x):
    return {k: round(float(v), 2) for k, v in zip(EMOTIONS, _onnx('e2v', at_least(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    """Median pitch in Hz, spread in semitones, and the share of frames that are voiced."""
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=65, pitch_ceiling=600).selected_array['frequency']
    v = p[p > 0]
    if len(v) < 6:
        return 0, 0.0, 0.0
    return round(float(np.median(v))), round(float(12 * np.log2(np.percentile(v, 90) / np.percentile(v, 10))), 1), round(len(v) / len(p), 2)


SAME = [(r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bdrs\b', 'doctors'), (r'\bok\b', 'okay'), (r'\bgrey\b', 'gray'), (r'\balright\b', 'all right'),
        (r'\btowards\b', 'toward'), (r'\bper cent\b', 'percent'), (r'\bsea\b', 'see'), (r'\bgee\b', 'g'), (r'\bvee\b', 'v'),
        (r'\b(ha|haha|hah|heh|ah|oh|uh|um|hmm|hm|mm|huh|ooh|ugh|eh)\b', ' '), (r'\b(and|hundred|thousand|million|billion)\b', ' ')]
SPELL = [('our', 'or'), ('ise', 'ize'), ('isa', 'iza'), ('yse', 'yze'), ('tre', 'ter'), ('ae', 'e'), ('ll', 'l'), ('ph', 'f'), ('ck', 'k')]


def letters(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('é', 'e')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    for a, b in [('mm', 'millimetres'), ('km', 'kilometres'), ('cm', 'centimetres'), ('°', 'degrees')]:
        t = re.sub(rf'(\d)\s?{a}(?![a-z])', rf'\1 {b}', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group())) + ' ', t).replace('-', ' ').replace('—', ' ')
    for a, b in SAME:
        t = re.sub(a, b, t)
    t = re.sub(r'[^a-z]', '', t)
    for a, b in SPELL:
        t = t.replace(a, b)
    return t


def match(wants, got):
    """Agreement between the letters wanted and heard, and the longest stretch dropped or invented."""
    b, best = letters(got), (0.0, 99)
    for w in wants:
        a = letters(w)
        if not a:
            return 1.0, 0
        sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
        r = sm.ratio()
        if r > best[0]:
            best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best


def shape(x):
    """Where the sound is, its longest pause, and how much of it is dead air."""
    n = len(x) // 320
    none = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0, lvl=-90.0)
    if n < 3:
        return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3:
        return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None, keep=False):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12:
        return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, voiced=0.0, aro=0.0, dom=0.0, val=0.0, emo={}, lead=0.0, tail=0.0)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'], ws = words(seg)
    acc, lost = match(wants, o['heard']) if wants else (1.0, 0)
    o.update(acc=round(acc, 3), lost=lost)
    # sound before the first word and after the last: breaths and laughs, or babble
    o['lead'] = round(ws[0][1], 2) if ws else 0.0
    o['tail'] = round(max(0.0, o['speech'] - ws[-1][1] - 0.08 * len(ws[-1][0]) - 0.3), 2) if ws else 0.0
    v = voiceprint(seg)
    if ref is not None:
        o['sim'] = round(float(v @ ref), 3)
    if keep:
        o['vp'] = [round(float(c), 3) for c in v]
    o['mos'] = round(naturalness(seg), 2)
    o['f0'], o['rng'], o['voiced'] = pitch(seg)
    a, d, val = dims(seg)
    o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=emotion(seg))
    return o
