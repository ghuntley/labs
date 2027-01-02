"""Automatic listening for choosing takes. None of these models ship with the game.
Words: Parakeet TDT 0.6B. Voice: WeSpeaker ResNet34. Naturalness: UTMOS22.
Arousal/valence: audeering wav2vec2. Pitch: Praat."""
import difflib, math, os, re, subprocess
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

M = os.environ.get('EAR', '/tmp/st/m'); TH = int(os.environ.get('EAR_THREADS', os.cpu_count() or 4))
_c = {}

def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a.astype(np.float32)
    g = math.gcd(sr, 16000); return resample_poly(a, 16000 // g, sr // g).astype(np.float32)
def load(p):
    if p.endswith('.ogg'): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ar', '16000', '-ac', '1', '-'], capture_output=True).stdout, np.float32).copy()
    return to16(*sf.read(p, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))

def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]; return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]

def hear(x, stamps=False):
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=TH, model_type='nemo_transducer')
    z = np.zeros(4800, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32)); _c['asr'].decode_stream(s)
    r = s.result
    return (r.text.strip(), list(r.tokens), [t - 0.3 for t in r.timestamps]) if stamps else r.text.strip()

def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32); return v / (np.linalg.norm(v) + 1e-9)

def mos(x): return float(_onnx('utmos', pad(x[:16000 * 10])))
def dims(x):
    x = pad(x[:16000 * 12]); return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]
def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)

FILL = re.compile(r"\b(ha|haha|hah|heh|ah|aah|oh|uh|um|er|hm+|m+|huh|hmph|o+h|ow|bah|shh+|tch|tsk|ugh|eh)\b")
def letters(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    if re.search(r'\d', t):
        from num2words import num2words
        t = re.sub(r'(?<=\d),(?=\d)', '', t)
        t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)
        t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m[0])) + ' ', t)
    t = FILL.sub(' ', t)
    t = re.sub(r'[^a-z]', '', t)
    for a, b in (('ph', 'f'), ('ck', 'k'), ('c', 'k'), ('q', 'k'), ('z', 's'), ('y', 'i'), ('h', '')): t = t.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', t)

def match(want, got):
    """Agreement of letters, and the longest stretch dropped or invented."""
    a = letters(want)
    if not a: return 1.0, 0
    sm = difflib.SequenceMatcher(None, a, letters(got), autojunk=False)
    return sm.ratio(), max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0])

def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))

def listen(x, wants, ref=None, full=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg); acc, lost = max(match(w, o['heard']) for w in wants); o.update(acc=round(acc, 3), lost=lost)
    v = voiceprint(seg)
    if ref is None: o['vp'] = v
    else: o['sim'] = round(float(v @ ref), 3)
    o['f0'], o['rng'] = pitch(seg)
    if full:
        o['mos'] = round(mos(seg), 2); a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    return o
