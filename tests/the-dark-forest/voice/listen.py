"""Automatic listening used only to choose between takes. None of these models ship.
Words: Parakeet. Speaker: WeSpeaker. Naturalness: UTMOS. Arousal and valence: audeering wav2vec2.
Emotion class: emotion2vec+. Pitch: Praat."""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('TTS_HOME', '/tmp/rd') + '/m'
TH = int(os.environ.get('TTS_THREADS', os.cpu_count() or 4))
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_c = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a.astype(np.float32)
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def load(p): return to16(*sf.read(p, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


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
def emotion(x): return {k: round(float(v), 3) for k, v in zip(EMO, _onnx('e2v', pad(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


SAME = [(r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\balright\b', 'all right'),
        (r'\bgrey\b', 'gray'), (r'\bgee\b', 'g'), (r'\bper cent\b', 'percent'), (r'\bkm\b', 'kilometres'), (r'\bkm/h\b', 'kilometres an hour'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh)\b', ' '), (r'\b(and|a|an|one|hundred|thousand|million|billion|point|the)\b', ' '),
        (r'our(s|ed|ite|ites)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|ing|able)\b', r'iz\1'), (r'ys(e|er|ing)\b', r'yz\1'),
        (r'll', 'l'), (r'ence\b', 'ense'), (r'mme\b', 'm'), (r'ae', 'e'), (r'oe', 'e')]


def letters(t, year=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('-', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m.group(1)))} point ' + ' '.join(num2words(int(c)) for c in m.group(2)) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m.group()), to='year') if year and 1000 <= int(m.group()) < 3000 else num2words(int(m.group()))) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


# Names the recogniser is unlikely to spell as written. A near miss on one of these is forgiven.
NAMES = set('luo lwoh ji jee ye yeh shi qiang chyahng xiaoming shyow ming zhang jahng beihai zhuang jwahng xia shyah xizi shee dzuh zhao jow xin shin xiong shyong '
            'weisi wenjie jyeh yanxu shoo yuanchao ywen qin chin mozi mwaw yue yweh xi guo gwoh taihang hahng xibaipo pwaw yuanfang fahng beifang kunpeng pung wannian wahn nyen '
            'inoue tianti tyen xiang lao miao bai rong wei yan dongfang garanin ringier yamasuki keiko kuhn sophon sophons trisolaris trisolaran trisolarans wallfacer wallfacers '
            'wallbreaker wallbreakers photoid kuiper oort fitzroy chang tang dong wen hines diaz louvre elysees da li '.split())


def forgive(want, got):
    w = re.findall(r"[a-z']+", want.lower().replace('-', ' ')); g = re.findall(r"[a-z']+", got.lower().replace('-', ' '))
    if not any(x in NAMES for x in w): return got
    out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, w, g, autojunk=False).get_opcodes():
        seg = w[i1:i2]; n = sum(x in NAMES for x in seg)
        if op == 'replace' and n and n * 2 >= len(seg) and (j2 - j1) <= len(seg) + 2 and len(''.join(g[j1:j2])) <= 2 * len(''.join(seg)) + 4: out += seg
        else: out += g[j1:j2]
    return ' '.join(out) if not re.search(r'\d', got) else got


def match(want, got):
    """Letter agreement and the longest run that went missing or was invented."""
    got = forgive(want, got)
    a = letters(want)
    if not a: return 1.0, 0
    best = (0.0, 99)
    for year in ((False, True) if re.search(r'\d{4}', got) else (False,)):
        sm = difflib.SequenceMatcher(None, a, letters(got, year), autojunk=False)
        r = sm.ratio()
        if r > best[0]:
            best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best


def shape(x):
    n = len(x) // 320
    if n < 3: return dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg)
    acc, lost = max(match(w, o['heard']) for w in wants)
    o.update(acc=round(acc, 3), lost=lost)
    v = voiceprint(seg)
    if ref is None: o['vp'] = v
    else: o['sim'] = round(float(v @ ref), 3)
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=emotion(seg))
    return o
