"""Automatic listening, used only to choose between recorded takes. None of these models ship with the game.

Words heard: Parakeet TDT 0.6B. Speaker identity: WeSpeaker ResNet34. Naturalness: UTMOS22.
Arousal, dominance and valence: audeering wav2vec2 (MSP-Podcast). Emotion class: emotion2vec+. Pitch: Praat.
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('STUDIO', '/tmp/dr') + '/m'
TH = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
EMO = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_c = {}


def rs(a, sr, to=16000):
    if a.ndim > 1: a = a.mean(1)
    if sr == to: return a.astype(np.float32)
    g = math.gcd(sr, to)
    return resample_poly(a, to // g, sr // g).astype(np.float32)


def load(p): return rs(*sf.read(p, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def hear(x, times=False):
    """Transcript, and optionally [(word, start, end)] in seconds."""
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=TH, model_type='nemo_transducer')
    z = np.zeros(4800, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s)
    r = s.result
    if not times: return r.text.strip()
    words, durs = [], list(getattr(r, 'durations', []) or [])
    for i, (tok, t) in enumerate(zip(r.tokens, r.timestamps)):
        t -= 0.3; e = t + (durs[i] if i < len(durs) else 0.08)
        if tok[:1] in (' ', '▁') or not words: words.append([tok.strip(' ▁'), max(0, t), e])
        else: words[-1][0] += tok; words[-1][2] = e
    return r.text.strip(), [tuple(w) for w in words if w[0]]


def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def mos(x): return float(_onnx('utmos', pad(x[:16000 * 12])))


def dims(x):
    x = pad(x[:16000 * 15]); return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]


def emotion(x): return {k: round(float(v), 2) for k, v in zip(EMO, _onnx('e2v', pad(x[:16000 * 15]))) if v >= 0.03}


def pitch(x):
    """Median F0 and the 10-90% spread in semitones, using a range fitted to the speaker."""
    import parselmouth
    snd = parselmouth.Sound(x.astype(np.float64), 16000)
    p = snd.to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=650).selected_array['frequency']; p = p[p > 0]
    if len(p) < 8: return 0, 0.0
    lo, hi = np.percentile(p, 25) * 0.75, np.percentile(p, 75) * 1.5
    q = snd.to_pitch_ac(time_step=0.01, pitch_floor=max(50, lo), pitch_ceiling=min(800, max(hi, lo * 2))).selected_array['frequency']; q = q[q > 0]
    if len(q) >= 8: p = q
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


SAME = [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bokay\b', 'ok'), (r'\balright\b', 'all right'), (r'\bgrey\b', 'gray'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|oops|whoops|whoa|woah|whoo|woo|woohoo|ow|ouch|aw|aww|ugh|shh+|sh|nah|er|eh)\b', ' '),
        (r"\b(gonna)\b", 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'), (r'\bdunno\b', "don't know"), (r"in'\B|in'(?=\s|$)", 'ing'), (r"'em\b", 'them'), (r'\bfella', 'fellow'), (r'\bya\b', 'you'), (r'\b(and|a|an|one|hundred|thousand|million|billion|point|the)\b', ' '),
        (r'our(s|ed|ite|ites|able)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|es|ing|ation)\b', r'iz\1'), (r'ys(e|ed|ing)\b', r'yz\1'),
        (r'll', 'l'), (r'ence\b', 'ense'), (r'ae', 'e'), (r'oe', 'e'), (r'ph', 'f'), (r'ck', 'k'), (r'c(?=[aou])', 'k'), (r'gh', 'g'), (r'wh', 'w')]


def letters(t, alt=False):
    t = re.sub(r'<\|phoneme_start\|>.*?<\|phoneme_end\|>', ' ', t)
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('ä', 'a').replace('é', 'e').replace('-', ' ').replace('—', ' ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m[1]))} point ' + ' '.join(num2words(int(c)) for c in m[2]) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)

    def num(m):
        n = m[0]
        if alt: return ' ' + ' '.join('zero' if c == '0' else num2words(int(c)) for c in n) + ' '
        return ' ' + num2words(int(n)) + ' '
    t = re.sub(r'\d+', num, t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def match(wants, got):
    """Letter agreement with the closest accepted spelling, and the longest run dropped or invented."""
    best = (0.0, 99)
    for alt in ((False, True) if re.search(r'\d{3}', got) else (False,)):
        g = letters(got, alt)
        for w in wants:
            a = letters(w)
            if not a: return 1.0, 0
            sm = difflib.SequenceMatcher(None, a, g, autojunk=False); r = sm.ratio()
            if r > best[0]:
                lost = 0
                for op, i1, i2, j1, j2 in sm.get_opcodes():
                    if op in ('delete', 'insert'): lost = max(lost, max(i2 - i1, j2 - j1))
                    elif op == 'replace': lost = max(lost, abs((i2 - i1) - (j2 - j1)), (i2 - i1) // 2)
                best = (r, lost)
    return best


def shape(x):
    """Where the sound is, its longest pause and the time lost to long pauses."""
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants, ref=None, keep=False, feel=True):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    o['heard'] = hear(seg)
    acc, lost = match(wants, o['heard']); o.update(acc=round(acc, 3), lost=lost)
    v = voiceprint(seg)
    if ref is not None: o['sim'] = round(float(v @ ref), 3)
    if keep: o['vp'] = [round(float(k), 3) for k in v]
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    o['emo'] = emotion(seg) if feel else {}
    return o
