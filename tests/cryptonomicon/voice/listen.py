# Automatic listening for recorded takes. These models only help choose between takes; none ship with the game.
#   words heard (Parakeet), speaker identity (WeSpeaker), naturalness (UTMOS),
#   arousal and valence (audeering wav2vec2), how well the delivery fits its mood (VoiceCLAP), pitch (Praat),
#   and, for casting, apparent age and sex (audeering wav2vec2).
import difflib, json, math, os, re, unicodedata
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

M = os.environ.get('CN_HOME', '/tmp/cn') + '/m'
TH = int(os.environ.get('CN_THREADS', os.cpu_count() or 4))
_c = {}

def rs(a, sr, to=16000):
    if a.ndim > 1: a = a.mean(1)
    if sr == to: return a.astype(np.float32)
    g = math.gcd(sr, to); return resample_poly(a, to // g, sr // g).astype(np.float32)
def load(p): return rs(*sf.read(p, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))

def _sess(name):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        o.add_session_config_entry('session.intra_op.allow_spinning', '0')
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    return _c[name]
def _onnx(name, x):
    s = _sess(name)
    return np.asarray(s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1]).ravel()

def hear(x, gap=4000, times=False):
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=TH, model_type='nemo_transducer')
    z = np.zeros(gap, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s)
    if times: return s.result.text.strip(), [(t, round(ts - gap / 16000, 2)) for t, ts in zip(s.result.tokens, s.result.timestamps)]
    return s.result.text.strip()

def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32); return v / (np.linalg.norm(v) + 1e-9)

def mos(x): return float(_onnx('utmos', pad(x[:16000 * 12]))[0])
def dims(x):
    x = pad(x[:16000 * 15]); return [float(v) for v in _onnx('dim', (x - x.mean()) / (x.std() + 1e-7))]
def _ears():
    if 'ears' not in _c:
        z = np.load(f'{M}/clap.npz'); cal = json.load(open(f'{M}/ears.json'))
        names, moods = [str(n) for n in z['names']], [str(n) for n in z['moods']]
        _c['ears'] = dict(mel=z['mel'], caps=z['caps'], ix={n: i for i, n in enumerate(names)}, mood={n: i for i, n in enumerate(moods)},
                          mu=np.array([cal['attr'][n][0] for n in names]), sd=np.array([cal['attr'][n][1] for n in names]),
                          off=np.array([cal['cap'][n] for n in moods]), hear=[s.split() for s in z['hear'].tolist()], win=(.5 - .5 * np.cos(2 * np.pi * np.arange(400) / 400)).astype(np.float32))
    return _c['ears']

def ears(x):
    """VoiceCLAP embedding and attributes of a clip."""
    E = _ears(); x = np.pad(x[:480000], (0, max(0, 480000 - len(x)))).astype(np.float32)
    fr = np.lib.stride_tricks.sliding_window_view(np.pad(x, 200, mode='reflect'), 400)[::160][:3000] * E['win']
    l = np.log10(np.maximum(E['mel'] @ (np.abs(np.fft.rfft(fr, axis=1)) ** 2).T, 1e-10))
    e, a = _sess('clap').run(None, {'mel': ((np.maximum(l, l.max() - 8) + 4) / 4).astype(np.float32)[None]})
    return e[0], a[0]

def attrs(a, names): E = _ears(); return {n: round(float(a[E['ix'][n]]), 2) for n in names}

CASTING = ['GEND', 'AGEV', 'AROU', 'REGS', 'ROUG', 'FULL', 'WARM', 'ESTH', 'S_NARR', 'S_STRY', 'S_CART', 'S_CONV', 'S_DRAM', 'METL', 'R_NASL']
def fits(e, a, mood):
    """How well a clip fits `mood` against every other mood, in standard deviations."""
    E = _ears(); std = lambda v: (v - v.mean()) / (v.std() + 1e-6)
    q = std(E['caps'] @ e - E['off']); z = np.clip((a - E['mu']) / E['sd'], -3, 3)
    h = np.array([np.mean([-z[E['ix'][s[1:]]] if s[0] == '-' else z[E['ix'][s]] for s in t]) for t in E['hear']])
    return float((q + std(h))[E['mood'][mood]] / 2)

def agesex(x):
    if not os.path.exists(f'{M}/age.onnx'): return {}
    s = _sess('age'); x = pad(x[:16000 * 12]); x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)[None]
    o = dict(zip([k.name for k in s.get_outputs()], s.run(None, {s.get_inputs()[0].name: x})))
    g = np.ravel(o['gender'])
    return dict(age=round(float(np.ravel(o['age'])[0]) * 100), male=round(float(g[1] / (g[0] + g[1] + 1e-9)), 2))

def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)

SAME = [(r'\bmrs\b', 'missus'), (r'\bmr\b', 'mister'), (r'\bdr\b', 'doctor'), (r'\bst\b', 'saint'), (r'\blt\b', 'lieutenant'), (r'\bok\b', 'okay'),
        (r'\bgrey\b', 'gray'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'), (r'\balright\b', 'all right'),
        (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|hm|mm|huh|ooh|whoa|woah|ow|ugh|zero|o)\b', ' '), (r'\b(and|hundred|thousand|million|billion|dollars?)\b', ' '),
        (r'our\b', 'or'), (r'ise\b', 'ize'), (r'tre\b', 'ter')]

def letters(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t)
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower().replace('-', ' ').replace('&', ' and ')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\b(1[1-9]\d\d|27\d\d)\b', lambda m: ' ' + num2words(int(m.group()), to='year') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()[:12])) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)

def match(want, got):
    """(agreement, longest unmatched run). Letter-level, so respelled names cost little and dropped phrases cost a lot."""
    a, b = letters(want), letters(got)
    if not a: return 1.0, 0
    if not b: return 0.0, len(a)
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    worst = max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0])
    return sm.ratio(), worst

def shape(x):
    """Where speech starts and ends, and the longest pause inside it."""
    n = len(x) // 320
    none = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, lvl=-90.0)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(np.percentile(db, 98) - 36, -55))[0]
    if len(on) < 4: return none
    a, b = int(on[0]), int(on[-1]) + 1
    g = (np.diff(on) - 1) * .02
    return dict(t0=round(a * .02, 2), t1=round(b * .02, 2), speech=round((b - a) * .02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 1.0).sum()), 2), lvl=round(float(db[on].mean()), 1))

def judge(x, wants, ref=None, feel=True, who=False, keep=False, mood=None):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.15: return dict(o, acc=0.0, miss=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    best = lambda h: max(match(w, h) for w in wants)
    o['heard'], tk = hear(seg, times=True); acc, miss = best(o['heard'])
    tk = [t for w, t in tk if re.search(r'\w', w)]
    if tk: o['lead'], o['tail'] = round(max(0, tk[0]), 2), round(max(0, o['speech'] - tk[-1]), 2)
    if acc < 0.9:  # give the recognizer a second listen with more room
        h2 = hear(x, 9000); a2, m2 = best(h2)
        if a2 > acc: o['heard'], acc, miss = h2, a2, m2
    o['acc'], o['miss'] = round(acc, 3), miss
    v = voiceprint(seg)
    if ref is None or keep: o['vp'] = [round(float(k), 3) for k in v]
    if ref is not None: o['sim'] = round(float(v @ ref), 3)
    if who: o.update(agesex(seg))
    o['mos'] = round(mos(seg), 2); o['f0'], o['rng'] = pitch(seg)
    if feel:
        a, d, val = dims(seg); o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3))
    if (mood or who) and os.path.exists(f'{M}/clap.onnx'):
        e, at = ears(seg)
        o['attr'] = attrs(at, ['genuine', 'Monotone_vs._Expressive', 'score_overall_quality'] + (CASTING if who else []))
        if mood:  # the first mood named is the likeliest; related ones may stand in for it
            o['fit'] = round(max(fits(e, at, m) - (.3 if i else 0) for i, m in enumerate(mood.split(','))), 2)
    return o
