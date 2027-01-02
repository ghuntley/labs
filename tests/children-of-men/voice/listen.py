"""Automatic listening, used only to choose between recorded takes.

Words heard (Parakeet), speaker identity (WeSpeaker), naturalness (UTMOS22),
arousal and valence (wav2vec2 MSP-dim) and pitch
(Praat). All run on 16 kHz mono without PyTorch, so they fit beside the voice
model. None of them ship with the game.
"""
import os, re, math, difflib
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.path.join(os.environ.get('STUDIO', '/tmp/dr'), 'm')
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
SR = 16000
_c = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == SR: return np.asarray(a, np.float32)
    g = math.gcd(sr, SR)
    return resample_poly(a, SR // g, sr // g).astype(np.float32)


def load(p): return to16(*sf.read(p, dtype='float32'))


def _pad(x, n=SR): return np.pad(x, (0, max(0, n - len(x))))


def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def release():
    _c.clear()
    import gc; gc.collect()


def hear(x):
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(5000, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(SR, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s)
    return s.result.text.strip()


def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=THREADS))
    s = _c['spk'].create_stream(); s.accept_waveform(SR, _pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x): return float(_onnx('utmos', _pad(x[:SR * 10])))


def dims(x):
    x = _pad(x[:SR * 10])
    return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]


def pitch(x):
    """Median pitch, range in semitones (10th to 90th centile) and voiced share."""
    import parselmouth
    s = parselmouth.Sound(x.astype(np.float64), SR)
    p = s.to_pitch_ac(pitch_floor=60, pitch_ceiling=600, octave_jump_cost=0.6).selected_array['frequency']
    v = p[p > 0]
    if len(v) >= 6:  # a second pass around the speaker's own range avoids octave errors
        c = float(np.median(v))
        p = s.to_pitch_ac(pitch_floor=max(50, c * 0.55), pitch_ceiling=min(800, c * 2.2), octave_jump_cost=0.6).selected_array['frequency']
        v = p[p > 0]
    if len(v) < 6: return 0, 0.0, round(len(v) / max(1, len(p)), 2)
    return round(float(np.median(v))), round(float(12 * np.log2(np.percentile(v, 90) / np.percentile(v, 10))), 1), round(len(v) / len(p), 2)


SAME = [(r'\bmrs\b', 'missus'), (r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bst\b', 'saint'), (r'\bokay\b', 'ok'), (r'\balright\b', 'all right'),
        (r'\bgrey\b', 'gray'), (r'\bper cent\b', 'percent'), (r'\b(ha|haha|hah|heh|ah|aah|oh|ooh|uh|um|hmm|hm|mm|huh)\b', ' '),
        (r'\b(and|a|an|one|hundred|thousand|million|the|of)\b', ' '),
        (r'our(s|ed|ite|ites|ing)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing|ation)\b', r'iz\1'), (r'ys(e|ed|ing)\b', r'yz\1'),
        (r'gaol', 'jail'), (r'plough', 'plow'), (r'\bstorey', 'story'), (r'\btyre', 'tire'), (r'\bprogramme', 'program'),
        (r'll', 'l'), (r'ence\b', 'ense'), (r'mme\b', 'm'), (r'ae', 'e'), (r'oe', 'e')]


def letters(t, year=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('£', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m[0]), to='year') if year and 1000 <= int(m[0]) < 3000 else num2words(int(m[0]))) + ' ', t)
    t = re.sub(r'[-–—]', ' ', t)
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(want, got):
    """Letter agreement, and the longest run of letters lost or invented."""
    a = letters(want)
    if not a: return 1.0, 0
    best = (0.0, 99)
    for year in ((False, True) if re.search(r'\d{4}', got) else (False,)):
        sm = difflib.SequenceMatcher(None, a, letters(got, year), autojunk=False)
        r = sm.ratio()
        if r > best[0]:
            lost = 0
            for op, i1, i2, j1, j2 in sm.get_opcodes():
                if op == 'equal': continue
                edge = i1 == 0 or i2 == len(a)  # a dropped opening or ending is the usual failure
                lost = max(lost, abs((i2 - i1) - (j2 - j1)) * (1.5 if edge else 1), (i2 - i1) * 0.6)
            best = (r, round(lost))
    return best


def shape(x):
    """Where the speech lies, its longest pause and its level."""
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    n = len(x) // 320
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(np.percentile(db, 98) - 36, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None, feel=True):
    o = dict(dur=round(len(x) / SR, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, voiced=0.0, aro=0.0, dom=0.0, val=0.0)
    seg = x[int(o['t0'] * SR):int(o['t1'] * SR)]
    o['heard'] = hear(seg)
    acc, lost = max(match(w, o['heard']) for w in wants)
    o.update(acc=round(acc, 3), lost=lost)
    v = voiceprint(seg)
    if ref is None: o['vp'] = v
    else: o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'], o['voiced'] = pitch(seg)
    if feel:
        a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    return o
