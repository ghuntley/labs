"""Machine listening for choosing between takes. None of these models ship with the game.

words: Parakeet TDT 0.6B · identity: WeSpeaker ResNet34 · naturalness: UTMOS22
arousal, dominance, valence: audeering wav2vec2 · emotion class: emotion2vec+
age and sex: audeering wav2vec2 · pitch: Praat
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

HOME = os.environ.get('STUDIO', '/tmp/studio')
M = HOME + '/m/'
THREADS = int(os.environ.get('THREADS', os.cpu_count() or 4))
CLASSES = 'angry disgusted fearful happy neutral other sad surprised unknown'.split()
_loaded = {}


def once(name, make):
    if name not in _loaded:
        _loaded[name] = make()
    return _loaded[name]


def mono16(x, sr):
    if x.ndim > 1:
        x = x.mean(axis=1)
    if sr != 16000:
        g = math.gcd(int(sr), 16000)
        x = resample_poly(x, 16000 // g, int(sr) // g)
    return np.asarray(x, np.float32)


def read(path):
    return mono16(*sf.read(path, dtype='float32'))


def _run(name, x, every=False):
    def make():
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False; o.enable_mem_pattern = False
        return ort.InferenceSession(M + name + '.onnx', o, providers=['CPUExecutionProvider'])
    s = once(name, make)
    x = np.pad(x[:16000 * 14], (0, max(0, 16000 - len(x))))
    out = s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, dtype=np.float32)[None, :]})
    return out if every else out[-1][0]


def norm(x):
    return (x - x.mean()) / (x.std() + 1e-7)


def words(x, timed=False):
    """Transcript, and optionally (start, end) of the spoken words in seconds."""
    import sherpa_onnx
    r = once('asr', lambda: sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=M + 'asr/encoder.int8.onnx', decoder=M + 'asr/decoder.int8.onnx', joiner=M + 'asr/joiner.int8.onnx',
        tokens=M + 'asr/tokens.txt', num_threads=THREADS, model_type='nemo_transducer'))
    quiet = np.zeros(4800, np.float32)
    s = r.create_stream()
    s.accept_waveform(16000, np.concatenate([quiet, (x / (np.abs(x).max() + 1e-6) * 0.7).astype(np.float32), quiet]))
    r.decode_stream(s)
    res = s.result
    if not timed:
        return res.text.strip()
    ts, ds = list(res.timestamps), list(res.durations or [])
    span = (max(0.0, ts[0] - 0.3), ts[-1] - 0.3 + (ds[-1] if len(ds) == len(ts) else 0.1)) if ts else (0.0, 0.0)
    return res.text.strip(), span


def voiceprint(x):
    import sherpa_onnx
    e = once('print', lambda: sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + 'spk.onnx', num_threads=THREADS)))
    s = e.create_stream(); s.accept_waveform(16000, np.pad(x, (0, max(0, 16000 - len(x))))); s.input_finished()
    v = np.array(e.compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def natural(x):
    return float(_run('utmos', x))


def dims(x):
    a, d, v = _run('dim', norm(x))
    return float(a), float(d), float(v)


def classes(x):
    return {k: round(float(p), 2) for k, p in zip(CLASSES, _run('e2v', x)) if p >= 0.03}


def age_sex(x):
    """Apparent age in years and how male the voice sounds, 0..1."""
    age, g = _run('age', norm(x), True)
    g = np.ravel(g)
    return round(float(np.ravel(age)[0]) * 100, 1), round(float(g[1] / (g[0] + g[1] + 1e-9)), 2), round(float(g[2]), 2)


def pitch(x):
    """Median pitch in Hz and the 10-90% spread in semitones, refitted to the speaker's own range."""
    import parselmouth
    snd = parselmouth.Sound(x.astype(np.float64), 16000)
    f = snd.to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=600).selected_array['frequency']
    f = f[f > 0]
    if len(f) < 8:
        return 0, 0.0
    lo = max(50, np.percentile(f, 25) * 0.75)
    hi = min(800, max(lo * 2, np.percentile(f, 75) * 1.5))
    g = snd.to_pitch_ac(time_step=0.01, pitch_floor=lo, pitch_ceiling=hi).selected_array['frequency']
    g = g[g > 0]
    if len(g) >= 8:
        f = g
    return int(np.median(f)), round(float(12 * np.log2(np.percentile(f, 90) / np.percentile(f, 10))), 1)


# ------------------------------------------------------------------ comparing words
FOLD = [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bdr\b', 'doctor'), (r'\bsgt\b', 'sergeant'), (r'\blt\b', 'lieutenant'),
        (r'\bokay\b', 'ok'), (r'\balright\b', 'all right'), (r'\bgonna\b', 'going to'), (r'\bgotta\b', 'got to'), (r'\bwanna\b', 'want to'),
        (r'\bgees?\b', 'g'), (r'\b(sea|see)\b', 'c'), (r"\bkays?\b|\bk's\b", 'k'), (r'\bkelvin\b', 'k'),
        (r'\b(ha|haha|hah|ah|oh|o|uh|um|hmm|hm|mm|huh|ooh|ugh|whoa|wow)\b', ' '),
        (r'\b(and|a|an|the|one|hundred|thousand|million|billion|point|zero|dollars?|percent)\b', ' '),
        (r'grey', 'gray'), (r'our(s|ed)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing)\b', r'iz\1'),
        (r'ph', 'f'), (r'ck', 'k'), (r'c(?=[aou])', 'k'), (r'wh', 'w'), (r'(.)\1', r'\1')]


def letters(t, mode=0):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('è', 'e').replace('é', 'e').replace('%', ' percent').replace('-', ' ').replace('—', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d*):(\d\d)', lambda m: f'{m[1]}{m[2]}', t)
    t = re.sub(r'(\d*)\.(\d+)', lambda m: f' {m[1]} point ' + ' '.join(m[2]) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)

    def num(m):
        s = m[0]
        if mode == 1 and len(s) == 4:
            return ' ' + num2words(int(s[:2])) + ' ' + num2words(int(s[2:])) + ' '
        if mode == 1 and len(s) == 3:
            return ' ' + num2words(int(s[0])) + ' ' + num2words(int(s[1:])) + ' '
        if mode == 2:
            return ' ' + ' '.join(num2words(int(c)) for c in s) + ' '
        return ' ' + num2words(int(s)) + ' '
    t = re.sub(r'\d+', num, t).replace('-', ' ').replace(',', ' ')
    for a, b in FOLD:
        t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def agree(want, heard):
    """Share of letters in agreement, and the longest stretch dropped or invented."""
    a = letters(want)
    if not a:
        return 1.0, 0
    best = (0.0, 99)
    for mode in ((0, 1, 2) if re.search(r'\d{3}', heard.replace(',', '').replace(':', '')) else (0,)):
        sm = difflib.SequenceMatcher(None, a, letters(heard, mode), autojunk=False)
        r = sm.ratio()
        if r > best[0]:
            lost = 0
            for op, i1, i2, j1, j2 in sm.get_opcodes():
                if op in ('delete', 'insert'):
                    lost = max(lost, max(i2 - i1, j2 - j1))
                elif op == 'replace':
                    lost = max(lost, abs((i2 - i1) - (j2 - j1)), (i2 - i1) // 2)
            best = (r, lost)
    return best


# ------------------------------------------------------------------ shape
def shape(x):
    n = len(x) // 320
    none = dict(t0=0.0, t1=0.0, len=0.0, gap=0.0, slack=0.0, db=-90.0)
    if n < 3:
        return none
    db = 10 * np.log10((x[:n * 320].reshape(n, 320) ** 2).mean(1) + 1e-10)
    on = np.flatnonzero(db > max(db.max() - 38, -55))
    if len(on) < 3:
        return none
    gaps = (np.diff(on) - 1) * 0.02
    loud = db[on][db[on] > db.max() - 20]
    return dict(t0=round(on[0] * 0.02, 2), t1=round((on[-1] + 1) * 0.02, 2), len=round((on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(gaps.max()), 2), slack=round(float(np.clip(gaps - 0.8, 0, None).sum()), 2), db=round(float(loud.mean()), 1))


def listen(x, want, ref=None, keep=False, cast=False):
    """Everything measured about one take. `want` is the text, or several acceptable spellings."""
    o = dict(dur=round(len(x) / 16000, 2), **{k: float(v) for k, v in shape(x).items()})
    if o['len'] < 0.12:
        return dict(o, heard='', acc=0.0, lost=99, sim=0.0, mos=0.0, f0=0, span=0.0, ar=0.0, dom=0.0, val=0.0, emo={}, pre=0.0, post=0.0)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'], (w0, w1) = words(seg, True)
    acc, lost = max(agree(w, o['heard']) for w in ([want] if isinstance(want, str) else want))
    v = voiceprint(seg)
    a, d, val = dims(seg)
    f0, span = pitch(seg)
    o.update(acc=round(acc, 3), lost=lost, sim=round(float(v @ ref), 3) if ref is not None else 1.0, mos=round(natural(seg), 2),
             f0=f0, span=span, ar=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=classes(seg),
             pre=round(w0, 2), post=round(max(0.0, o['len'] - w1), 2))
    if keep:
        o['vp'] = [round(float(k), 3) for k in v]
    if cast:
        o['age'], o['male'], o['child'] = age_sex(seg)
    return o
