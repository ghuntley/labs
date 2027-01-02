# Listens to a take so that nobody has to: which words were said, whose voice it
# is, how clean it sounds and what feeling it carries. Used only to choose takes.
#
#   words     Parakeet TDT 0.6B v2 (CC-BY-4.0)
#   identity  ReDimNet2+ (Apache-2.0)
#   quality   UTMOS22 (MIT)
#   energy    wav2vec2 MSP arousal, dominance and valence
#   feeling   VoiceCLAP-commercial with its attribute, VoiceNet and genuineness heads
import difflib, glob, os, re, unicodedata, warnings
warnings.filterwarnings('ignore')
import numpy as np, soundfile as sf, soxr
from num2words import num2words
from rapidfuzz.distance import Levenshtein

M = os.environ.get('STUDIO', '/tmp/studio') + '/m'
THREADS = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
SR = 16000
_m = {}

def to16(y, sr):
    if y.ndim > 1: y = y.mean(1)
    return np.ascontiguousarray(soxr.resample(y, sr, SR) if sr != SR else y, dtype=np.float32)

def load(path): return to16(*sf.read(path, dtype='float32'))

def stretch(x, n):
    """Repeats a very short clip, with small gaps, up to n samples."""
    if len(x) >= n: return x
    one = np.concatenate([x, np.zeros(2400, np.float32)])
    return np.tile(one, n // len(one) + 1)[:max(n, len(one))]

def _run(name, x):
    if name not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
        o.enable_cpu_mem_arena = False; o.add_session_config_entry('session.intra_op.allow_spinning', '0')
        _m[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _m[name]
    return s.run([s.get_outputs()[-1].name], {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[0][0]

# ------------------------------------------------------------------ words
def hear(x, lead=0.4):
    """Transcript and [(word, start in seconds)]."""
    if 'asr' not in _m:
        import sherpa_onnx
        d = M + '/asr/'
        _m['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx',
                                                                  joiner=d + 'joiner.int8.onnx', tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(int(lead * SR), np.float32)
    s = _m['asr'].create_stream()
    s.accept_waveform(SR, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _m['asr'].decode_stream(s)
    r = s.result; out = []
    for tok, t in zip(r.tokens, r.timestamps):
        if tok.startswith((' ', '▁')) or not out: out.append([tok.strip(' ▁'), round(max(0.0, t - lead), 2)])
        else: out[-1][0] += tok
    return r.text.strip(), [w for w in out if w[0]]

SAME = {'ok': 'okay', 'mr': 'mister', 'mrs': 'missus', 'dr': 'doctor', 'alright': 'all right', 'gonna': 'going to', 'wanna': 'want to', 'gotta': 'got to',
        'red': 'read', 'yeah': 'yes', 'yep': 'yes', 'nope': 'no', 'dunno': 'do not know', 'ol': 'old', 'em': 'them', 'cos': 'because',
        'cause': 'because', 'till': 'until', 'til': 'until', 'cannot': 'can not', 'oh': '', 'o': '', 'zero': '', 'hundred': '', 'thousand': '', 'shh': '', 'sh': '', 'shhh': '', 'hush': '',
        'mum': 'mom', 'mummy': 'mommy', 'ja': 'yes', 'yah': '', 'und': 'and', 'ze': 'the', 'zis': 'this', 'zat': 'that', 'senor': 'senior', 'senorita': 'seniorita',
        'fella': 'fellow', 'fellas': 'fellows', 'missis': 'missus', 'missus': 'missus', 'ms': 'miss', 'tv': 't v', 'wee': 'we', 'aye': 'i', 'gimme': 'give me', 'lemme': 'let me',
        'kinda': 'kind of', 'outta': 'out of', 'yall': 'you all', 'alright': 'all right', 'toward': 'towards', 'afterwards': 'afterward', 'grey': 'gray', 'theatre': 'theater', 'centre': 'center'}
NOISE = {'and', 'a', 'uh', 'um', 'umm', 'uhh', 'ah', 'aah', 'ahh', 'hmm', 'hm', 'mm', 'mmm', 'mhm', 'huh', 'ugh', 'oof', 'uff', 'oomph', 'unh', 'arg', 'ooh', 'ha', 'haha', 'hah',
         'heh', 'eh', 'er', 'argh', 'agh', 'aargh', 'arr', 'arrr', 'whoa', 'woah', 'phew', 'ow', 'ouch', 'aw', 'aww', 'gah', 'whoosh', 'erm', 'err', 'urgh', 'ownd', 'mmmh', 'woohoo',
         'hmph', 'humph', 'mmph', 'ahem', 'psst', 'pst', 'tsk', 'pfft', 'pff', 'eek', 'eep', 'ew', 'eww', 'yuck', 'bleh', 'blah', 'grr', 'grrr', 'rawr', 'rahh', 'rah',
         'woo', 'wooo', 'yay', 'whoo', 'whew', 'oops', 'whoops', 'oho', 'aha', 'awww', 'oooh', 'mmmm', 'hmmm', 'hahaha', 'hehe', 'hee', 'tee', 'ho',
         'la', 'tra', 'yah', 'hiyah', 'hyah', 'haw', 'yee', 'whee', 'brr', 'brrr', 'gulp', 'sniff', 'snort', 'ack', 'eugh', 'yech', 'meh', 'bah', 'pshaw', 'tut', 'oi', 'oy', 'ay', 'aye', 'yeehaw', 'hrk', 'hrrk', 'hurk', 'mmf', 'mmff', 'mff', 'yeeowch', 'yeowch', 'youch', 'yeeouch', 'yeouch', 'yowch', 'yeow', 'yow', 'oww', 'owch', 'urk', 'meow', 'mew', 'ribbit', 'oink', 'neigh'}

def _num(m):
    s = m.group(0)
    try:
        if re.fullmatch(r'\d+(st|nd|rd|th)', s): return ' ' + num2words(int(s[:-2]), to='ordinal') + ' '
        if '.' in s:
            a, b = s.split('.'); return ' ' + num2words(int(a)) + ' point ' + ' '.join(num2words(int(d)) for d in b) + ' '
        return ' ' + num2words(int(s)) + ' '
    except Exception: return ' ' + s + ' '

def words(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).replace('’', "'").lower()
    t = t.replace('%', ' percent ').replace('&', ' and ').replace('°c', ' degrees ').replace('°', ' degrees ').replace('km/h', ' kilometers per hour ')
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    t = re.sub(r'(?<=\d),(?=\d{3})', '', t)
    t = re.sub(r'\d+(\.\d+)?(st|nd|rd|th)?', _num, t)
    t = t.replace("can't", 'can not').replace("won't", 'will not').replace("n't", ' not').replace("'", '')
    out = []
    for w in re.findall(r'[a-z]+', t):
        if re.search(r'(.)\1\1', w):  # drawn-out cries: 'noooo', 'aaaah'
            w2 = re.sub(r'(.)\1{2,}', r'\1\1', w); w = re.sub(r'(.)\1{2,}', r'\1', w)
            if re.search(r'(oo|ee)', w2) and not re.fullmatch(r'[aeiouhwm]+|[a-z]?[aeiou]+h*|[a-z]{0,2}[aeiou]+(gh|rgh)|[hwy][aeiou]*f+', w): w = w2
            if (re.fullmatch(r'[aeiouhwm]+|[a-z]?[aeiou]+h*|[grh]+|[a-z]{0,2}[aeiou]+(gh|rgh)|[hwy][aeiou]*f+|y?[aeiou]+w*t?ch', w)
                    and w not in ('no', 'so', 'go', 'why', 'me', 'you', 'we', 'my', 'hi', 'how', 'who', 'way', 'away', 'home', 'him', 'am', 'i', 'he', 'wow', 'high', 'sigh', 'nigh', 'though', 'tough', 'rough', 'cough', 'dough', 'if', 'of', 'each', 'ouch')): continue
        if re.fullmatch(r'(ha)+h?|(he){2,}h?|(ho)+|a+h+|o+h+|u+h+|u+m+|h?m+|m+h?m+|o+|a+r+g*h*|w+a+h*|y+a+h+|e+k+|a+w+|w+o+h*o*|h+m+p*h*|g+r+|o+a+', w): continue
        for v in SAME.get(w, w).split():
            if v not in NOISE: out.append(v)
    return out

def sound(t):
    """A rough phonetic spelling, so that 'Johanssen' and 'Johansen' agree."""
    t = ''.join(words(t))
    for a, b in [('tres', 'ters'), ('tre', 'ter'), ('our', 'or'), ('ph', 'f'), ('ck', 'k'), ('gh', ''), ('wh', 'w'), ('kn', 'n'), ('wr', 'r'), ('c', 'k'),
                 ('q', 'k'), ('x', 'ks'), ('z', 's'), ('y', 'i'), ('ou', 'o'), ('ee', 'i'), ('ea', 'i'), ('oo', 'u')]:
        t = t.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', t)

def miss(want, got):
    """(error rate, longest missing or invented run, characters lost at either end)."""
    a, b = sound(want), sound(got)
    if not a: return (0.0 if len(b) < 8 else 1.0), (0 if len(b) < 8 else len(b)), 0
    err = Levenshtein.distance(a, b) / len(a)
    if err == 0: return 0.0, 0, 0
    ops = [o for o in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes()]
    lost = max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in ops if op != 'equal'] or [0])
    edge = 0
    for op, i1, i2, j1, j2 in (ops[0], ops[-1]):
        if op != 'equal': edge = max(edge, (i2 - i1) - (j2 - j1), (j2 - j1) - (i2 - i1))
    return err, lost, edge

def compare(wants, got): return min(miss(w, got) for w in wants)

# ------------------------------------------------------------------ shape
def frames(x, hop=160):
    n = len(x) // hop
    return 10 * np.log10((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10) if n else np.array([-100.0])

def shape(x):
    """Where speech starts and ends, its longest pause and its level."""
    d = frames(x); top = float(np.percentile(d, 97))
    on = np.where(d > max(top - 38, -58))[0]
    if len(on) < 8 or top < -55: return dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0, lvl=-90.0, head=-99.0, tail=-99.0)
    g = (np.diff(on) - 1) * 0.01 if len(on) > 1 else np.array([0.0])
    return dict(t0=round(on[0] * 0.01, 2), t1=round((on[-1] + 1) * 0.01, 2), speech=round((on[-1] - on[0] + 1) * 0.01, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.7).sum()), 2), lvl=round(float(d[on].mean()), 1),
                head=round(float(d[:2].mean()) - top, 1), tail=round(float(d[-3:].mean()) - top, 1))

def gaps(x, least=0.08):
    """Silences inside the speech: [[start, length]]."""
    d = frames(x); top = float(np.percentile(d, 97))
    on = np.where(d > max(top - 30, -55))[0]
    return [[round((on[i] + 1) * 0.01, 2), round((on[i + 1] - on[i] - 1) * 0.01, 2)] for i in np.where(np.diff(on) > least * 100)[0]]

def pitch(x, lo=60, hi=600):
    """Median F0 in Hz, its 10-90% spread in semitones and the voiced share."""
    import parselmouth
    if len(x) < 3200: x = np.pad(x, (0, 3200 - len(x)))
    f = parselmouth.Sound(x.astype(np.float64), SR).to_pitch_ac(time_step=0.01, pitch_floor=lo, pitch_ceiling=hi).selected_array['frequency']
    v = f[f > 0]; share = float(len(v) / max(1, len(f)))
    if len(v) < 8: return 0.0, 0.0, round(share, 2)
    st = 12 * np.log2(v / np.median(v))
    return round(float(np.median(v)), 1), round(float(np.percentile(st, 90) - np.percentile(st, 10)), 1), round(share, 2)

# ------------------------------------------------------------------ voice and feeling
def voiceprint(x):
    v = _run('spk', stretch(x[:SR * 15], SR * 2))
    return v / (np.linalg.norm(v) + 1e-9)

def natural(x): return float(_run('mos', stretch(x[:SR * 10], SR)))

def energy(x):
    """Arousal, dominance and valence, about 0..1."""
    x = stretch(x[:SR * 10], SR)
    return [round(float(v), 3) for v in _run('dim', (x - x.mean()) / (x.std() + 1e-7))]

def _clap():
    if 'clap' not in _m:
        import torch
        from transformers import AutoModel
        torch.set_num_threads(THREADS)
        net = AutoModel.from_pretrained(f'{M}/clap', trust_remote_code=True).eval()
        get = lambda p: torch.load(p, map_location='cpu', weights_only=False)
        vec = lambda a: torch.tensor(np.asarray(a), dtype=torch.float32).reshape(-1)
        b = get(f'{M}/heads.pt')
        heads = [(k, b['emb_mu'].float(), b['emb_sd'].float(), s) for k, s in b['heads'].items()]
        g = get(f'{M}/genuine.pt'); heads.append(('genuine', vec(g['mu']), vec(g['sd']), g['state_dict']))
        for p in sorted(glob.glob(f'{M}/vnet/*.pt')):
            c = get(p); heads.append((os.path.basename(p)[:-3], vec(c['mu']), vec(c['sd']), c['state_dict']))
        _m['clap'] = (torch, net, heads)
    return _m['clap']

def embed(x):
    torch, net, _ = _clap()
    with torch.inference_mode(), torch.autocast('cpu', dtype=torch.bfloat16, enabled='avx512_bf16' in open('/proc/cpuinfo').read()):
        return net.encode_waveform(torch.from_numpy(np.ascontiguousarray(stretch(x, SR * 2)[:SR * 30]))).reshape(-1).float().numpy()

def describe(texts):
    """Embeddings of descriptions such as 'a person speaking with quiet pride'."""
    torch, net, _ = _clap()
    if 'tok' not in _m:
        from transformers import AutoTokenizer
        _m['tok'] = AutoTokenizer.from_pretrained(f'{M}/clap', trust_remote_code=True)
    t = _m['tok'](list(texts), padding=True, truncation=True, max_length=128, return_tensors='pt')
    with torch.inference_mode(): return net.encode_text(t['input_ids'], attention_mask=t['attention_mask']).float().numpy()

def traits(e):
    torch, _, heads = _clap(); F = torch.nn.functional; e = torch.from_numpy(np.asarray(e, np.float32)); out = {}
    with torch.inference_mode():
        for k, mu, sd, s in heads:
            h = F.linear((e - mu) / sd, s['f1.weight'], s['f1.bias'])
            if 'f3.weight' in s:
                h = F.gelu(F.layer_norm(h, h.shape[-1:], s['ln.weight'], s['ln.bias']))
                h = F.linear(F.gelu(F.linear(h, s['f2.weight'], s['f2.bias'])), s['f3.weight'], s['f3.bias'])
            else: h = F.linear(F.gelu(h), s['f2.weight'], s['f2.bias'])
            out[k] = round(float(h[0]), 2)
    return out

def listen(x, wants, f0=0):
    """Everything about one take. -> (measurements, embedding of 192 + 768 values)."""
    o = dict(dur=round(len(x) / SR, 2), **{k: float(v) for k, v in shape(x).items()})
    if o['speech'] < 0.12: return dict(o, heard='', miss=1.0, lost=99, edge=99), np.zeros(960, np.float32)
    seg = x[max(0, int((o['t0'] - 0.05) * SR)):int((o['t1'] + 0.1) * SR)]
    h, ws = hear(seg); e = compare(wants, h)
    if e[0] > 0.06 or e[1] > 8:  # a second opinion with more lead-in
        h2, ws2 = hear(seg, 1.0); e2 = compare(wants, h2)
        if e2 < e: h, ws, e = h2, ws2, e2
    o.update(heard=h, miss=round(e[0], 3), lost=e[1], edge=e[2])
    if ws:
        o.update(w0=ws[0][1], w1=round(max(0.0, len(seg) / SR - ws[-1][1]), 2))
        off = max(0, int((o['t0'] - 0.05) * SR)) / SR
        o['ws'] = [[w, round(t + off, 2)] for w, t in ws]; o['gaps'] = gaps(x)
    lo, hi = (max(55, f0 * 0.5), min(800, f0 * 3.2)) if f0 else (60, 600)
    o['f0'], o['rng'], o['voiced'] = pitch(seg, lo, hi)
    o['mos'] = round(natural(seg), 2)
    o['A'], o['D'], o['V'] = energy(seg)
    c = embed(seg); o['tr'] = traits(c)
    return o, np.concatenate([voiceprint(seg), c]).astype(np.float32)
