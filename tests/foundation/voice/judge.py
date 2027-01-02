"""Measures a take: the words heard, naturalness, feeling, speaker identity, pitch and pace.
These ONNX models only help choose between takes. None of them ships with the game.
Words: Parakeet TDT 0.6B. Speaker: WeSpeaker. Naturalness: UTMOS22. Arousal, dominance
and valence: audeering wav2vec2. Emotion class: emotion2vec+. Age and sex: audeering."""
import os, re, difflib, glob, math
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

H = os.environ.get('TTS_HOME', '/tmp/fvo')
TH = os.cpu_count() or 4
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_c = {}

def load(p):
    y, sr = sf.read(p, dtype='float32', always_2d=True)
    return y.mean(1), sr

def rs(y, sr, to=16000):
    if sr == to: return y.astype(np.float32)
    g = math.gcd(sr, to)
    return resample_poly(y, to // g, sr // g).astype(np.float32)

def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))

def ort(name):
    if name not in _c:
        import onnxruntime as o
        s = o.SessionOptions(); s.intra_op_num_threads = TH; s.log_severity_level = 3
        s.enable_cpu_mem_arena = False
        _c[name] = o.InferenceSession(f'{H}/m/{name}.onnx', s, providers=['CPUExecutionProvider'])
    return _c[name]

def run(name, x):
    s = ort(name)
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})

def norm(x): return (x - x.mean()) / np.sqrt(x.var() + 1e-7)

def hear(x):
    if 'asr' not in _c:
        import sherpa_onnx as so
        d = f'{H}/m/asr'; f = lambda k: glob.glob(f'{d}/{k}*.onnx')[0]
        _c['asr'] = so.OfflineRecognizer.from_transducer(encoder=f('encoder'), decoder=f('decoder'), joiner=f('joiner'), tokens=f'{d}/tokens.txt', num_threads=TH, model_type='nemo_transducer')
    s = _c['asr'].create_stream()
    z = np.zeros(5000, np.float32)
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s)
    return s.result.text.strip()

def speaker(x):
    if 'spk' not in _c:
        import sherpa_onnx as so
        _c['spk'] = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(model=f'{H}/m/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    e = np.array(_c['spk'].compute(s), np.float32)
    return e / (np.linalg.norm(e) + 1e-9)

def mos(x): return float(np.ravel(run('mos', pad(x[:16000 * 12]))[0])[0])
def dim(x): return [float(v) for v in np.ravel(run('dim', norm(pad(x[:16000 * 15])))[-1])]
def emotion(x): return {k: round(float(v), 3) for k, v in zip(EMO, np.ravel(run('emo', pad(x[:16000 * 15]))[-1])) if v >= 0.02}
def age_sex(x):
    s = ort('age'); o = dict(zip([o.name for o in s.get_outputs()], run('age', norm(pad(x)))))
    g = np.ravel(o['gender'])
    return round(float(np.ravel(o['age'])[0]) * 100, 1), round(float(g[1] / (g[0] + g[1] + 1e-9)), 2)

def pitch(x):
    import parselmouth
    f = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']
    f = f[f > 0]
    if len(f) < 8: return 0, 0.0
    return round(float(np.median(f))), round(float(12 * np.log2(np.percentile(f, 90) / np.percentile(f, 10))), 1)

def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.9).sum()), 2), lvl=round(float(db[on].mean()), 1))

SAME = [(r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bokay\b', 'ok'), (r'\balright\b', 'all right'), (r'\bgrey\b', 'gray'),
        (r'\bper cent\b', 'percent'), (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|ahem)\b', ' '),
        (r'\b(and|a|an|one|hundred|thousand|million|billion|point|the)\b', ' '),
        (r'our(s|ed|ite|ites)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing|ation|able)\b', r'iz\1'), (r'ys(e|ed|ing)\b', r'yz\1'),
        (r'll', 'l'), (r'ence\b', 'ense'), (r'mme\b', 'm'), (r'ae', 'e'), (r'oe', 'e'), (r'dgement', 'dgment'), (r'ogue\b', 'og')]

def letters(t, year=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m[1]))} point ' + ' '.join(num2words(int(c)) for c in m[2]) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m[0]), to='year') if year and 1000 <= int(m[0]) < 3000 else num2words(int(m[0]))) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)

def sound(s):
    """A rough sound-alike spelling, so that 'cue size' passes for 'queue sighs'."""
    for a, b in (('queue', 'ku'), ('qu', 'kw'), ('ph', 'f'), ('ck', 'k'), ('gh', ''), ('kn', 'n'), ('wr', 'r'), ('c', 'k'), ('q', 'k'), ('z', 's'), ('x', 'ks'), ('y', 'i'), ('d', 't')):
        s = s.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', re.sub(r'[aeiou]', 'a', re.sub(r'[hw]', '', s)))


def match(want, got):
    """Agreement between the letters meant and heard, and the longest stretch lost or invented."""
    a = letters(want)
    if not a: return 1.0, 0
    best = (0.0, 99)
    for year in ((False, True) if re.search(r'\d{4}', got) else (False,)):
        sm = difflib.SequenceMatcher(None, a, letters(got, year), autojunk=False)
        r = sm.ratio()
        if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    if best[0] < 0.9 and len(a) < 60:
        p, q = sound(a), sound(letters(got))
        if len(p) >= 4 and q: best = max(best, (0.92 * difflib.SequenceMatcher(None, p, q, autojunk=False).ratio(), best[1] if best[1] < 99 else 0))
    return best

def measure(x, wants, ref=None, feel=True, who=False):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg)
    acc, lost = max(match(w, o['heard']) for w in wants)
    o.update(acc=round(acc, 3), lost=lost)
    e = speaker(seg)
    if ref is None: o['emb'] = [round(float(v), 4) for v in e]
    else: o['sim'] = round(float(e @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    if feel:
        a, d, v = dim(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(v, 3), emo=emotion(seg))
    if who: o['age'], o['male'] = age_sex(seg)
    return o
