"""Automatic listening, used only to choose between takes. Nothing here ships.
Words heard: Parakeet TDT 0.6B. Speaker: WeSpeaker ResNet34. Naturalness: UTMOS22.
Arousal, dominance and valence, age and sex: audeering wav2vec2. Emotion: emotion2vec+ large. Pitch: Praat."""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words

MODELS = os.environ.get('STUDIO', '/tmp/dr') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
CLASSES = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']
_loaded = {}


def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr != 16000:
        g = math.gcd(sr, 16000); a = resample_poly(a, 16000 // g, sr // g)
    return a.astype(np.float32)


def load(path): return to16(*sf.read(path, dtype='float32'))
def atleast(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def to(a, sr, rate):
    if sr == rate: return a.astype(np.float32)
    g = math.gcd(sr, rate); return resample_poly(a, rate // g, sr // g).astype(np.float32)


def _norm(x): return (x - x.mean()) / np.sqrt(x.var() + 1e-7)


def _run(name, x, every=False):
    if name not in _loaded:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _loaded[name] = ort.InferenceSession(f'{MODELS}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _loaded[name]
    out = s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})
    return dict(zip([o.name for o in s.get_outputs()], out)) if every else out[-1][0]


def forget(*names):
    for n in names: _loaded.pop(n, None)


def hear(x, timed=False):
    if 'asr' not in _loaded:
        import sherpa_onnx
        d = MODELS + '/asr/'
        _loaded['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx',
            joiner=d + 'joiner.int8.onnx', tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    quiet = np.zeros(6000, np.float32); s = _loaded['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([quiet, x / (np.abs(x).max() + 1e-6) * 0.7, quiet]).astype(np.float32))
    _loaded['asr'].decode_stream(s)
    if not timed: return s.result.text.strip()
    r = s.result; at = [max(0.0, t - 0.375) for t, k in zip(r.timestamps, r.tokens) if re.search(r'\w', k)]
    return r.text.strip(), (at[0], at[-1]) if at else None


def voiceprint(x):
    if 'spk' not in _loaded:
        import sherpa_onnx
        _loaded['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=MODELS + '/spk.onnx', num_threads=THREADS))
    s = _loaded['spk'].create_stream(); s.accept_waveform(16000, atleast(x)); s.input_finished()
    v = np.array(_loaded['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def naturalness(x): return float(_run('utmos', atleast(x[:16000 * 10])))


def feeling(x):
    return [float(v) for v in _run('dim', _norm(atleast(x[:16000 * 12])))]


def who(x):
    """Apparent age in years and the odds of female, male and child."""
    o = _run('age', _norm(atleast(x[:16000 * 15])), True)
    return round(float(np.ravel(o['age'])[0]) * 100, 1), [round(float(v), 3) for v in np.ravel(o['gender'])]


def emotion(x): return {k: round(float(v), 2) for k, v in zip(CLASSES, _run('e2v', atleast(x[:16000 * 12]))) if v >= 0.03}


def pitch(x):
    """Median pitch, its spread in semitones, and the share of frames that are voiced."""
    import parselmouth
    snd = parselmouth.Sound(x.astype(np.float64), 16000)
    f = snd.to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=550).selected_array['frequency']
    share = round(float((f > 0).mean()), 2) if len(f) else 0.0
    f = f[f > 0]
    if len(f) < 8: return 0, 0.0, share
    lo, hi = np.percentile(f, 25) * 0.75, np.percentile(f, 75) * 1.5
    g = snd.to_pitch_ac(time_step=0.01, pitch_floor=max(50, lo), pitch_ceiling=min(800, max(hi, lo * 2))).selected_array['frequency']
    if (g > 0).sum() >= 8: f = g[g > 0]
    return round(float(np.median(f))), round(float(12 * np.log2(np.percentile(f, 90) / np.percentile(f, 10))), 1), share


# Scots forms and the English ones a recogniser tends to write in their place.
SCOTS = {
    'cannot': "can't cannae canna canny cannie canae", 'donot': "don't dinnae dinna dinny dinnie dinnae' dont", 'didnot': "didn't didnae didna didny didnie",
    'wasnot': "wasn't wisnae wasnae wisna wasna wisny wizny wuzny wasny", 'isnot': "isn't isnae isna isny izny int in't", 'arenot': "aren't arenae arnae arny",
    'willnot': "won't willnae winnae willna winna willny winny wullnae", 'wouldnot': "wouldn't wouldnae widnae wouldna wouldny widny",
    'couldnot': "couldn't couldnae couldna couldny cudnae", 'shouldnot': "shouldn't shouldnae shouldna shouldny", 'hasnot': "hasn't hasnae hasna hasny hazny",
    'havenot': "haven't havenae huvnae hinnae hinny havny havnae", 'hadnot': "hadn't hadnae hadna hadny", 'doesnot': "doesn't doesnae disnae daesnae disny dizny doesna",
    'werenot': "weren't werenae wurnae wurny", 'no': 'nae naw nay nah nope', 'not': 'nae', 'nothing': 'nothin nuthin naethin naething nowt nuthing nothin',
    'nobody': 'naebody', 'anything': 'anythin onything', 'something': 'somethin summat somethink', 'everything': 'everythin', 'yes': 'aye yeah yea yep yup ya yah',
    'to': 'tae ti ta too two', 'into': 'intae inty', 'onto': 'ontae', 'out': 'oot', 'about': 'aboot abou', 'down': 'doon doun', 'house': 'hoose', 'round': 'roond aroond around',
    'town': 'toon', 'now': 'noo', 'with': 'wi', 'all': 'aw a\'', 'going': 'goin gaun gawn gonnae gonna gonny gaunnae goingto', 'want': 'wanna wannae wanny wantto',
    'give': 'gie ghee gimme', 'gives': "gies ghee's gheez", 'have': 'hae huv hiv', 'do': 'dae', 'doing': 'daein doin dayin daen', 'from': 'fae frae fay', 'so': 'sae',
    'who': 'whae wha', 'what': 'whit wit wot', 'where': 'whaur', 'one': 'yin wan', 'once': 'yince', 'more': 'mair', 'own': 'ain', 'know': 'ken no', 'knows': 'kens', 'knew': 'kent',
    'head': 'heid heed', 'dead': 'deid deed', 'old': 'auld awld', 'cold': 'cauld cawld', 'hold': 'haud hawd', 'good': 'guid gid', 'away': 'awa awah', 'home': 'hame',
    'was': 'wis wiz wuz', 'were': 'wir wur', 'our': 'oor', 'my': 'ma muh', 'your': "yer yir you're youre", 'you': 'ya ye youse yous yooz yuh', 'for': 'fir fer four', 'them': "'em em",
    'because': "cause 'cause cos coz cuz", 'got': 'gotta', 'of': "o' uh", 'i': 'ah', "i'm": "ah'm ahm im", "i'll": "ah'll ahl", "i've": "ah've ahv", "i'd": "ah'd ahd",
    'myself': 'masel mysel maself', 'yourself': 'yersel yirsel yerself', 'himself': 'hissel hisself', 'football': 'fitba fitbaw', 'police': 'polis pollis',
    'idiot': 'eejit eejut', 'ok': 'okay o.k.', 'alright': 'awright awrite', 'mister': 'mr', 'missus': 'mrs misses missis', 'doctor': 'dr', 'saint': 'st',
    'mother': 'maw mum mam', 'father': 'da dad', 'little': 'wee', 'girl': 'lass lassie', 'boy': 'lad laddie', 'child': 'bairn wean wain', 'children': 'bairns weans wains',
    'edinburgh': 'edinburra edinboro edinburg edinborough', 'leith': 'leeth leigh', 'loch': 'lock lough', 'begbie': 'begby begbee', 'swanney': 'swanny swanny swannie swanee',
    'renton': 'renten rentin', 'mikey': 'mikie miky', 'lizzy': 'lizzie lizzi', 'gav': 'gaff gaf', 'forrester': 'forrester forester', 'andreas': 'andreus andrias',
    'pounds': 'pound quid', 'p': 'pence pee', 'percent': 'per cent', 'gray': 'grey', 'jail': 'gaol', 'draft': 'draught',
}
_SCOTS = {}
for k, v in SCOTS.items():
    for w in v.split():
        _SCOTS.setdefault(w, k)
    _SCOTS.setdefault(k, k)
_SCOTS.update({"can't": 'cannot', 'nae': 'no', 'no': 'no', 'ken': 'know', 'wee': 'wee', 'little': 'little', 'lass': 'lass', 'lassie': 'lass', 'girl': 'girl', 'lad': 'lad',
               'laddie': 'lad', 'boy': 'boy', 'bairn': 'bairn', 'child': 'child', 'children': 'children', 'bairns': 'bairns', 'mum': 'mum', 'maw': 'mum', 'mam': 'mum', 'mother': 'mother',
               'da': 'dad', 'dad': 'dad', 'father': 'father', 'quid': 'quid', 'gimme': 'giveme', 'gonna': 'goingto', 'gonnae': 'goingto', 'gonny': 'goingto', 'gaunnae': 'goingto',
               'wanna': 'wantto', 'wannae': 'wantto', 'wanny': 'wantto', 'gotta': 'gotto', 'ta': 'ta', 'em': 'them', 'i': 'i', 'ah': 'i', 'ya': 'you', 'not': 'not', 'uh': 'of'})
_PHRASE = [(r'\bgoing to\b', 'goingto'), (r'\bwant to\b', 'wantto'), (r'\bgot to\b', 'gotto'), (r'\bgive me\b', 'giveme'), (r'\ball right\b', 'alright'), (r'\bper cent\b', 'percent'),
           (r'\b(can|do|did|was|is|are|will|would|could|should|has|have|had|does|were) ?not\b', r'\1not'), (r"\bo\.k\.", 'ok'), (r'\bsick boy\b', 'sickboy'), (r'\bsick-boy\b', 'sickboy')]


def scots(t):
    for a, b in _PHRASE: t = re.sub(a, b, t)
    t = re.sub(r"\b([a-z]{2,}in)(?:'|g)?\b", lambda m: m[1] if m[1] not in ('in', 'thin', 'skin', 'chin', 'spin', 'grin', 'twin', 'begin', 'within', 'martin', 'dublin', 'kevin', 'colin', 'robin', 'origin', 'cousin', 'cabin', 'virgin', 'berlin', 'austin', 'justin', 'benjamin') else m[0], t)
    return re.sub(r"'?[a-z]+(?:'[a-z]+)?'?", lambda m: _SCOTS.get(m[0], _SCOTS.get(m[0].strip("'"), m[0])), t)


_SAME = [(r"\b(ha|haha|hah|hahaha|heh|hehe|aah|oh+|uh+|um+|uhm|hmm+|hm+|mm+|mhm|huh|ooh+|hmph|umph|ahem|och|ock|och|eh|ach|a+r*gh+|r+a+r*gh+|ugh|shh+|mmf|mmph|aw+|aww+|sh+|psst|tsk|phew|whew|whoa|woah|oi|oy)\b", ' '),
         (r'\by+e+s+\b', 'yes'), (r'\b(and|a|an|the|hundred|thousand|million|billion|point|pounds|pound)\b', ' '),
         (r'our(s|ed)?\b', r'or\1'), (r'is(e|ed|es|ing|ation)\b', r'iz\1'), (r'tre\b', 'ter'),
         # names and dialect come back spelled by ear
         (r'ae|oe', 'e'), (r'ph', 'f'), (r'ck|kh', 'k'), (r'c(?=[aoukrlt])', 'k'), (r'y', 'i'), (r'([a-z])\1', r'\1')]


def letters(t, pairs=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('£', ' ')
    t = re.sub(r'(\d)p\b', r'\1 p', t)
    t = t.translate(str.maketrans('üöä', 'uoa'))
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m[1]))} ' + ' '.join(num2words(int(c)) for c in m[2]) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m[1]), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m[0]), to='year' if pairs and len(m[0]) == 4 else 'cardinal') + ' ', t).replace('-', ' ')
    t = scots(t)
    for a, b in _SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)


def compare(wants, heard):
    """Agreement of letters 0..1, the longest run dropped or made up, and how much is missing at either end."""
    best = (0.0, 99, 99)
    for pairs in ((False, True) if re.search(r'\d{4}', heard) else (False,)):
        b = letters(heard, pairs)
        for w in wants:
            a = letters(w)
            if not a: return 1.0, 0, 0
            sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
            r = sm.ratio()
            if r <= best[0]: continue
            lost = edge = 0
            for op, i1, i2, j1, j2 in sm.get_opcodes():
                if op == 'equal': continue
                d, e = i2 - i1, j2 - j1
                lost = max(lost, max(d, e) if op != 'replace' else max(abs(d - e), d // 2))
                if i1 == 0 or i2 == len(a): edge = max(edge, d - e)
            best = (r, lost, edge)
    return best


def extent(x):
    """Where sound starts and ends, the longest pause, and time lost to long pauses."""
    n = len(x) // 320; none = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0, lvl=-90.0)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    gaps = (np.diff(on) - 1) * 0.02
    return dict(t0=round(on[0] * 0.02, 2), t1=round((on[-1] + 1) * 0.02, 2), speech=round((on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(gaps.max()), 2), idle=round(float(np.maximum(0, gaps - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))


def listen(x, wants=None, ref=None, keep=False, cast=False, emo=True):
    o = dict(dur=round(len(x) / 16000, 2), **extent(x))
    if o['speech'] < 0.12: return dict(o, acc=0.0, lost=99, edge=99, heard='', sim=0.0, mos=0.0, f0=0, rng=0.0, vf=0.0, aro=0.0, dom=0.0, val=0.0, emo={}, lead=0.0, tail=0.0)
    seg = x[max(0, int((o['t0'] - 0.05) * 16000)):int((o['t1'] + 0.1) * 16000)]
    o['heard'], at = hear(seg, True)
    # sound before the first word and after the last
    o['lead'], o['tail'] = (round(at[0], 2), round(max(0.0, o['speech'] - at[1] - 0.4), 2)) if at else (0.0, 0.0)
    acc, lost, edge = compare(wants, o['heard']) if wants else (1.0, 0, 0)
    o.update(acc=round(acc, 3), lost=lost, edge=edge)
    v = voiceprint(seg)
    if ref is not None: o['sim'] = round(float(v @ ref), 3)
    if keep: o['vp'] = [round(float(c), 3) for c in v]
    o['mos'] = round(naturalness(seg), 2); o['f0'], o['rng'], o['vf'] = pitch(seg)
    a, d, val = feeling(seg)
    o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=emotion(seg) if emo and not cast else {})
    if cast: o['age'], o['g'] = who(seg)
    return o
