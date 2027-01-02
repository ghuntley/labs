# Automatic listening for voice takes, used only to choose between them.
# Words: Parakeet TDT 0.6B. Naturalness: UTMOS. Arousal, dominance, valence:
# audeering wav2vec2 MSP-dim. Emotion class: emotion2vec+. Speaker: CAM++. Pitch: Praat.
import os, re, difflib
import numpy as np, soxr, soundfile as sf

EV = os.environ.get('EV', '/tmp/studio/ev')
THREADS = int(os.environ.get('THREADS', os.cpu_count() or 4))
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_m = {}

def session(n):
    if n not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _m[n] = ort.InferenceSession(f'{EV}/{n}.onnx', o)
    return _m[n]

def run(n, x):
    s = session(n); return s.run([s.get_outputs()[-1].name], {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[0][0]

def to16(a, sr): return (a if sr == 16000 else soxr.resample(a, sr, 16000)).astype(np.float32)
def load(p):
    a, sr = sf.read(p, dtype='float32'); return to16(a.mean(1) if a.ndim > 1 else a, sr)
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))

def hear(x):
    import sherpa_onnx
    if 'asr' not in _m:
        d = EV + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(5000, np.float32); s = _m['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    return s.result.text.strip()

def speaker(x):
    import sherpa_onnx
    if 'spk' not in _m: _m['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=f'{EV}/spk.onnx', num_threads=THREADS))
    s = _m['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_m['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)

def mos(x): return float(run('utmos', pad(x[:16000 * 10])))
def affect(x):
    x = pad(x[:16000 * 12]); return [float(v) for v in run('msp', (x - x.mean()) / (x.std() + 1e-7))]
def emotion(x): return {k: round(float(v), 2) for k, v in zip(EMO, run('e2v', pad(x[:16000 * 12]))) if v >= 0.03}

def pitch(x):
    import parselmouth
    if len(x) < 2400: return 0, 0.0
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch_ac(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    if len(p) < 8: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)

SAME = [(r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\balright\b', 'all right'),
        (r'\b(q|cue)\b', 'queue'), (r'\bgrey', 'gray'), (r'\bper cent\b', 'percent'), (r'\b(ha|haha|hah|ah|oh|uh|um|hm+|mm+|huh|ooh|er|erm)\b', ' '),
        (r'\b(and|a|an|the)\b', ' '), (r'our(s|ed|ite|ites|ing|able)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing|ation|ations)\b', r'iz\1'),
        (r'ys(e|ed|ing)\b', r'yz\1'), (r'll', 'l'), (r'ence\b', 'ense'), (r'mme\b', 'm'), (r'ogue\b', 'og'), (r'ae', 'e'), (r'oe', 'e')]

def letters(t, year=False):
    from num2words import num2words
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m.group(1)))} point ' + ' '.join(num2words(int(c)) for c in m.group(2)) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m.group()), to='year') if year and 1000 <= int(m.group()) < 3000 else num2words(int(m.group()))) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)

def match(wants, heard):
    """(agreement, longest run of letters lost or invented)"""
    best = (0.0, 99)
    for w in wants:
        a = letters(w)
        if not a: return 1.0, 0
        for y in ((False, True) if re.search(r'\d{4}', heard) else (False,)):
            sm = difflib.SequenceMatcher(None, a, letters(heard, y), autojunk=False); r = sm.ratio()
            if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best

def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -58))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(on[0] * 0.02, 2), t1=round((on[-1] + 1) * 0.02, 2), speech=round((on[-1] - on[0] + 1) * 0.02, 2), gap=round(float(g.max()), 2),
                idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))

def listen(x, wants, ref=None, full=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', like=0.0, mos=0.0, f0=0, rng=0.0, A=0.0, D=0.0, V=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg); acc, lost = match(wants, o['heard']); o.update(acc=round(acc, 3), lost=lost)
    v = speaker(seg)
    if ref is None: o['emb'] = [round(float(q), 4) for q in v]
    else: o['like'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = affect(seg); o.update(A=round(a, 3), D=round(d, 3), V=round(val, 3))
    if full: o['emo'] = emotion(seg)
    return o
