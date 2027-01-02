# Objective checks on generated takes: transcript match (Parakeet), speaker identity (CAM++),
# perceived emotion (emotion2vec+ large, MSP-dim arousal/valence), naturalness (UTMOS22) and prosody (Praat).
# Needs sherpa-onnx, onnxruntime, numpy, scipy, soundfile, praat-parselmouth.
import os, re, json, difflib
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

D = os.environ.get('ES_EVAL', '/tmp/w/tts/eval')
NT = int(os.environ.get('ES_NT', '4'))
_m = {}

def load(p):
    a, sr = sf.read(p, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    return a, sr

def to16(a, sr):
    from math import gcd
    g = gcd(16000, sr)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32) if sr != 16000 else a

def asr(a16):
    import sherpa_onnx as so
    if 'asr' not in _m:
        d = f'{D}/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/'
        _m['asr'] = so.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                         tokens=d + 'tokens.txt', num_threads=NT, model_type='nemo_transducer')
    s = _m['asr'].create_stream(); s.accept_waveform(16000, np.concatenate([np.zeros(4800, np.float32), a16 / (np.abs(a16).max() + 1e-6) * 0.7, np.zeros(4800, np.float32)]).astype(np.float32))
    _m['asr'].decode_stream(s); return s.result.text

def spk(a16):
    import sherpa_onnx as so
    if 'spk' not in _m:
        _m['spk'] = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(model=f'{D}/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx', num_threads=NT))
    s = _m['spk'].create_stream(); s.accept_waveform(16000, a16); s.input_finished()
    e = np.array(_m['spk'].compute(s), np.float32); return e / (np.linalg.norm(e) + 1e-9)

def _sess(name):
    import onnxruntime as ort
    if name not in _m:
        o = ort.SessionOptions(); o.intra_op_num_threads = NT; o.log_severity_level = 3
        _m[name] = ort.InferenceSession(f'{D}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    return _m[name]

def _pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x)))).astype(np.float32)

LABELS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
def emo(a16):
    p = _sess('e2vl').run(None, {'audio': _pad(a16)[None]})[0][0]
    return {l: float(v) for l, v in zip(LABELS, p)}

def adv(a16):
    """arousal, dominance, valence in 0..1 (wav2vec2 MSP-Podcast dimensional model)"""
    x = _pad(a16)[:320000]; x = (x - x.mean()) / (x.std() + 1e-7)
    return [float(v) for v in _sess('msp').run(['1790'], {'input': x[None].astype(np.float32)})[0][0]]

def mos(a16):
    return float(_sess('utmos').run(None, {'wave': _pad(a16)[:160000][None]})[0][0])

def prosody(x):
    """median f0 and the 10-90% pitch range in semitones of 16 kHz audio"""
    import parselmouth
    try:
        p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    except Exception: p = []
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)

def frames(a, sr, per=100):
    n = sr // per; m = len(a) // n
    return 20 * np.log10(np.sqrt((a[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9)

def shape(a, sr):
    """Where speech starts and ends, its longest pause and its level."""
    db = frames(a, sr)
    if len(db) < 5: return dict(t0=0, t1=0, dur=0, gap=0, idle=0, lvl=-90)
    on = np.where(db > max(np.percentile(db, 99) - 36, -55))[0]
    if len(on) < 5: return dict(t0=0, t1=0, dur=0, gap=0, idle=0, lvl=-90)
    g = (np.diff(on) - 1) / 100
    return dict(t0=on[0] / 100, t1=(on[-1] + 1) / 100, dur=round((on[-1] - on[0] + 1) / 100, 2), gap=round(float(g.max()), 2),
                idle=round(float(np.maximum(0, g - 0.7).sum()), 2), lvl=round(float(db[on].mean()), 1))

def trim(a, sr, lead=0.05, tail=0.15):
    s = shape(a, sr)
    return a[int(max(0, s['t0'] - lead) * sr):int(min(len(a) / sr, s['t1'] + tail) * sr)] if s['dur'] else a

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def words(n):
    n = int(n)
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else ' ' + ONES[n % 10])
    if n < 1000: return ONES[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + words(n % 100))
    if n < 1000000: return words(n // 1000) + ' thousand' + ('' if n % 1000 == 0 else ' ' + words(n % 1000))
    return ' '.join(ONES[int(c)] for c in str(n))

ORD = {'one': 'first', 'two': 'second', 'three': 'third', 'five': 'fifth', 'eight': 'eighth', 'nine': 'ninth', 'twelve': 'twelfth'}
def ordinal(n):
    w = words(n).split(); l = w[-1]
    w[-1] = ORD.get(l) or (l[:-1] + 'ieth' if l.endswith('y') else l + 'th'); return ' '.join(w)

def heard(t):
    """Ways a transcript's digits may have been said."""
    t = t.lower().replace('%', ' percent')
    for k, v in (('mr', 'mister'), ('mrs', 'missus'), ('ms', 'miz'), ('dr', 'doctor'), ('st', 'saint')): t = re.sub(rf'\b{k}\.', v, t)
    t = re.sub(r'\$(\d[\d,]*)', r'\1 dollars', t); t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ordinal(m.group(1)), t)
    t = re.sub(r'(\d)[:.](\d)', r'\1 \2', t)
    if not re.search(r'\d', t): return [t]
    def pair(m):
        s = m.group(); n = int(s)
        if len(s) == 3: return f' {ONES[n // 100]} ' + ('hundred' if n % 100 == 0 else ('oh ' + ONES[n % 10]) if n % 100 < 10 else words(n % 100)) + ' '
        if len(s) == 4 and n % 100: return f' {words(n // 100)} {words(n % 100)} '
        return ' ' + words(n) + ' '
    return [re.sub(r'\d+', lambda m: ' ' + words(m.group()) + ' ', t), re.sub(r'\d+', pair, t), re.sub(r'\d', lambda m: ' ' + ONES[int(m.group())] + ' ', t)]

FILL = {'and', 'uh', 'um', 'oh', 'ah', 'aah', 'aaah', 'hm', 'hmm', 'mm', 'ha', 'huh', 'ugh', 'ahem', 'ho', 'duh', 'cuh', 'guh', 'wuh', 'thuh', 'muh', 'luh'}
SAME = [(r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'), (r'\balright\b', 'all right'), (r'\bgrey', 'gray'),
        (r'our(s|ed|ite|ites|hood)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|ing|ation)\b', r'iz\1'), (r'll', 'l'), (r'ogue\b', 'og'), (r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'),
        (r'\b(ha)+h?\b|\b(he)+h?\b(?= he)|\b(ooh+|aw+|er|eh|mm+|hm+|uh+|um+|ah+|oh+)\b', ' ')]
def norm(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'")
    t = re.sub(r'\b([a-z]{1,2})-(?=\1)', '', t)  # written stutters
    t = re.sub(r"[^a-z' ]", ' ', t.replace('-', ' '))
    for a, b in SAME: t = re.sub(a, b, t)
    return [w.strip("'") for w in t.split() if w.strip("'") and w not in FILL]

def wer(ref, hyp):
    r, h = norm(ref), norm(hyp)
    if not r: return 0.0
    d = list(range(len(h) + 1))
    for i, a in enumerate(r, 1):
        p, d[0] = d[0], i
        for j, b in enumerate(h, 1):
            # forgive near-miss spellings of names
            c = 0 if a == b or (len(a) > 3 and difflib.SequenceMatcher(None, a, b).ratio() > 0.7) else 1
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + c)
    return d[-1] / len(r)

def _ratio(a, b): return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()

def cer(ref, hyp):
    r = ''.join(norm(ref))
    return min(1 - _ratio(r, ''.join(norm(h))) for h in heard(hyp)) if r else 0.0

def clipped(ref, hyp):
    """True when the opening or closing words are missing or invented."""
    r = ''.join(norm(ref))
    if len(r) < 16: return False
    h = max((''.join(norm(x)) for x in heard(hyp)), key=lambda x: _ratio(r, x))
    if _ratio(r[-9:], h[-9:]) < 0.5 or _ratio(r[:9], h[:9]) < 0.5: return True
    ops = [o for o in difflib.SequenceMatcher(None, r, h, autojunk=False).get_opcodes() if o[0] != 'equal']
    for op, i1, i2, j1, j2 in ops:
        lost = (i2 - i1) - (j2 - j1)
        if i2 >= len(r) - 1 and lost >= 2: return True   # the end was swallowed
        if i1 == 0 and lost >= 3: return True
        if max(i2 - i1, j2 - j1) >= 12 and abs(lost) >= 8: return True
    return False

def top(e): return ' '.join(f'{k[:4]}{v:.2f}' for k, v in sorted(e.items(), key=lambda kv: -kv[1])[:2])
