"""Automatic listening for generated takes.

Measures, per clip:
  - transcription and word error rate (Parakeet TDT 0.6B v2, CC-BY-4.0)
  - speaker embedding (ReDimNet2+, Apache-2.0)
  - predicted naturalness (UTMOS22, MIT)
  - pitch, pitch range, voicing, loudness, pace, pauses, spectral tilt
  - emotion, voice attributes and genuineness (VoiceCLAP-commercial + heads, CC-BY-4.0 / Apache-2.0)
"""
import glob, json, os, re, subprocess, unicodedata
import numpy as np
import soundfile as sf

WORK = os.environ.get('MXA_WORK', '/tmp/a')
EV = os.path.join(WORK, 'ev')
SR = 16000


def load(path, sr=None):
    try:
        x, r = sf.read(path, dtype='float32', always_2d=True)
        x = x.mean(1)
    except Exception:
        r = sr or 44100
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(r), '-'],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).copy()
    if sr and r != sr:
        x = resample(x, r, sr); r = sr
    return x, r


def resample(x, a, b):
    if a == b: return x
    import soxr
    return soxr.resample(x, a, b).astype(np.float32)


# ------------------------------------------------------------------ text comparison
ALIASES = {'okay': 'ok', 'mister': 'mr', 'missus': 'mrs', 'doctor': 'dr', 'gonna': 'going to', 'wanna': 'want to',
           'gotta': 'got to', 'alright': 'all right', 'cannot': 'can not', "can't": 'can not', "won't": 'will not',
           "'em": 'them', 'em': 'them', 'yeah': 'yes', 'yep': 'yes', 'nope': 'no', 'cause': 'because', "'cause": 'because',
           'till': 'until', "'til": 'until', 'til': 'until', 'kinda': 'kind of', 'outta': 'out of', 'lemme': 'let me',
           'gimme': 'give me', 'dunno': 'do not know', 'cypher': 'cipher', 'apoc': 'apoc', 'mom': 'mom', 'mum': 'mom'}
FILLERS = {'uh', 'um', 'uhm', 'ah', 'oh', 'hmm', 'hm', 'mm', 'mhm', 'huh', 'ha', 'haha', 'hahaha', 'heh', 'eh', 'er',
           'aah', 'ahh', 'ooh', 'ugh', 'whoa', 'woah', 'wow', 'hey', 'shh', 'sh', 'psst', 'ow', 'ouch', 'argh', 'aargh',
           'hah', 'hee', 'mmm', 'mmhm', 'uhh', 'umm', 'ahh', 'ooh', 'aw', 'aww', 'tsk', 'pfft', 'gah', 'ahem', 'whoo', 'woo'}


def _num(m):
    from num2words import num2words
    s = m.group(0).replace(',', '')
    try:
        if re.fullmatch(r'\d+(st|nd|rd|th)', s): return ' ' + num2words(int(s[:-2]), to='ordinal') + ' '
        if re.fullmatch(r'(19|20)\d\d', s): return ' ' + num2words(int(s), to='year') + ' '
        if '.' in s: return ' ' + num2words(float(s)) + ' '
        return ' ' + num2words(int(s)) + ' '
    except Exception:
        return ' ' + s + ' '


def words(t):
    t = unicodedata.normalize('NFKD', t)
    t = ''.join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r'\[[^\]]*\]|<[^>]*>|[\ue000-\uf8ff]', ' ', t)
    t = t.replace('’', "'").replace('‘', "'").lower()
    t = t.replace('%', ' percent').replace('&', ' and ')
    t = re.sub(r'\$(\d[\d,]*)', r'\1 dollars', t)
    t = re.sub(r'\d[\d,]*(\.\d+)?(st|nd|rd|th)?', _num, t)
    t = re.sub(r'[-–—_/]', ' ', t)
    t = re.sub(r"[^a-z' ]", ' ', t)
    out = []
    for w in t.split():
        w = ALIASES.get(w, w).strip("'")
        w = ALIASES.get(w, w)
        w = re.sub(r"n't$", ' not', w)
        w = re.sub(r"'(re)$", ' are', w); w = re.sub(r"'ve$", ' have', w); w = re.sub(r"'ll$", ' will', w)
        w = re.sub(r"'m$", ' am', w); w = re.sub(r"'d$", ' would', w)
        w = w.replace("'", '')
        out += [x for x in w.split() if x not in FILLERS]
    return out


def _lev(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    if not r: return 0.0 if len(h) <= 1 else 1.0
    return _lev(r, h) / len(r)


def cer(ref, hyp):
    r, h = ''.join(words(ref)), ''.join(words(hyp))
    if not r: return 0.0 if len(h) <= 4 else 1.0
    return _lev(r, h) / len(r)


# ------------------------------------------------------------------ acoustics
def frame_db(x, sr, hop=0.01, win=0.03):
    h, w = int(sr * hop), int(sr * win)
    if len(x) < w: x = np.pad(x, (0, w - len(x)))
    n = 1 + (len(x) - w) // h
    idx = np.arange(w)[None] + h * np.arange(n)[:, None]
    return 10 * np.log10((x[idx] ** 2).mean(1) + 1e-10)


def speech_bounds(x, sr, rel=38, floor=-60):
    d = frame_db(x, sr)
    thr = max(floor, np.percentile(d, 98) - rel)
    on = np.where(d > thr)[0]
    if not len(on): return 0, len(x), d, thr
    return int(on[0] * 0.01 * sr), min(len(x), int((on[-1] * 0.01 + 0.03) * sr)), d, thr


def acoustics(x, sr=SR, text=None):
    import parselmouth
    a, b, d, thr = speech_bounds(x, sr)
    y = x[a:b]
    dur = len(y) / sr
    out = {'dur': round(dur, 3), 'lead': round(a / sr, 3), 'tail': round((len(x) - b) / sr, 3)}
    if dur < 0.15:
        return {**out, 'f0': 0, 'f0sd': 0, 'f0rng': 0, 'voiced': 0, 'db': -90, 'dbsd': 0, 'pause': 0, 'tilt': 0, 'cent': 0, 'cps': 0}
    dy = frame_db(y, sr)
    act = dy > thr
    out['db'] = round(float(10 * np.log10((y ** 2).mean() + 1e-10)), 2)
    out['peak'] = round(float(20 * np.log10(np.abs(y).max() + 1e-9)), 2)
    out['dbsd'] = round(float(dy[act].std()) if act.any() else 0, 2)
    # longest internal pause
    run = best = tot = 0
    for v in act:
        if v:
            if run >= 20: tot += run
            run = 0
        else:
            run += 1; best = max(best, run)
    out['pause'] = round(best * 0.01, 2); out['pauses'] = round(tot * 0.01, 2)
    snd = parselmouth.Sound(y.astype(np.float64), sr)
    p = snd.to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=600)
    f = p.selected_array['frequency']
    v = f[f > 0]
    out['voiced'] = round(float(len(v) / max(1, act.sum())), 3)
    if len(v) > 5:
        med = float(np.median(v))
        st = 12 * np.log2(v / med)
        st = st[np.abs(st) < 14]
        out['f0'] = round(med, 1)
        out['f0sd'] = round(float(st.std()), 2)
        out['f0rng'] = round(float(np.percentile(st, 95) - np.percentile(st, 5)), 2)
    else:
        out.update(f0=0, f0sd=0, f0rng=0)
    # spectrum of active frames
    w = 512
    n = max(1, (len(y) - w) // 256)
    fr = np.stack([y[i * 256:i * 256 + w] for i in range(n)]) if len(y) >= w else np.pad(y, (0, w))[None, :w]
    S = (np.abs(np.fft.rfft(fr * np.hanning(w), axis=1)) ** 2)
    e = S.sum(1)
    S = S[e > e.max() * 1e-3].mean(0) + 1e-12
    fq = np.fft.rfftfreq(w, 1 / sr)
    lo = S[(fq > 80) & (fq < 1000)].sum(); hi = S[(fq >= 1000) & (fq < 5000)].sum()
    out['tilt'] = round(float(10 * np.log10(hi / lo)), 2)
    out['cent'] = round(float((S * fq).sum() / S.sum()), 0)
    if text:
        nch = len(re.sub(r'\[[^\]]*\]', '', text).strip())
        out['cps'] = round(nch / dur, 2)
    return out


# ------------------------------------------------------------------ models
class Judge:
    def __init__(self, threads=4, mos=True):
        import torch
        torch.set_num_threads(threads)
        self.torch = torch
        self.threads = threads
        self._asr = self._spk = self._mos = self._clap = self._tok = None
        self.use_mos = mos

    def asr(self, x, words_out=False):
        """-> text, or [(word, start_sec)] with words_out."""
        if self._asr is None:
            import sherpa_onnx
            d = os.path.join(EV, 'parakeet')
            self._asr = sherpa_onnx.OfflineRecognizer.from_transducer(
                encoder=f'{d}/encoder.int8.onnx', decoder=f'{d}/decoder.int8.onnx', joiner=f'{d}/joiner.int8.onnx',
                tokens=f'{d}/tokens.txt', num_threads=self.threads, model_type='nemo_transducer')
        pad = np.zeros(int(0.4 * SR), np.float32)
        st = self._asr.create_stream()
        st.accept_waveform(SR, np.concatenate([pad, x, pad]))
        self._asr.decode_stream(st)
        r = st.result
        if not words_out: return r.text.strip()
        out = []
        for tok, t in zip(r.tokens, r.timestamps):
            if tok.startswith((' ', '\u2581')) or not out: out.append([tok.strip(' \u2581'), t - 0.4])
            else: out[-1][0] += tok
        return out

    def spk(self, x):
        if self._spk is None:
            import onnxruntime as ort
            o = ort.SessionOptions(); o.intra_op_num_threads = self.threads; o.enable_cpu_mem_arena = False
            self._spk = ort.InferenceSession(os.path.join(EV, 'spk/speaker/redimnet2_plus_fp32.onnx'), o,
                                             providers=['CPUExecutionProvider'])
        x = x[:SR * 15]
        if len(x) < SR: x = np.tile(x, int(np.ceil(SR / max(1, len(x)))))[:SR]
        e = self._spk.run(None, {'waveform': x[None].astype(np.float32)})[0][0]
        return e / (np.linalg.norm(e) + 1e-9)

    def mos(self, x):
        if self._mos is None:
            from transformers import AutoModel
            try: import torchaudio  # noqa: F401
            except ImportError:  # only used to resample, and input is already 16 kHz
                import sys, types
                ta, af = types.ModuleType('torchaudio'), types.ModuleType('torchaudio.functional')
                ta.functional = af; af.resample = None; sys.modules.update({'torchaudio': ta, 'torchaudio.functional': af})
            self._mos = AutoModel.from_pretrained(os.path.join(EV, 'utmos'), trust_remote_code=True).eval()
        with self.torch.inference_mode():
            return float(self._mos(self.torch.from_numpy(x[:SR * 12].copy()), sampling_rate=SR).scores[0])

    def _load_clap(self):
        t = self.torch
        from transformers import AutoModel
        self._clap = AutoModel.from_pretrained(os.path.join(EV, 'vclap'), trust_remote_code=True).eval()
        L = lambda p: t.load(p, map_location='cpu', weights_only=False)
        b = L(os.path.join(EV, 'heads/heads.pt'))
        self._heads = []
        mu, sd = b['emb_mu'].float(), b['emb_sd'].float()
        for k, s in b['heads'].items(): self._heads.append((k, mu, sd, s))
        g = L(os.path.join(EV, 'gen/genuineness_head.pt'))
        T = lambda a: t.tensor(np.asarray(a), dtype=t.float32).reshape(-1)
        self._heads.append(('genuine', T(g['mu']), T(g['sd']), g['state_dict']))
        for p in sorted(glob.glob(os.path.join(EV, 'vnet/regression/*.pt'))):
            c = L(p)
            self._heads.append(('v_' + os.path.basename(p)[:-3], T(c['mu']), T(c['sd']), c['state_dict']))

    def clap(self, x):
        if self._clap is None: self._load_clap()
        with self.torch.inference_mode(), self.torch.autocast('cpu', dtype=self.torch.bfloat16):
            return self._clap.encode_waveform(self.torch.from_numpy(x[:SR * 30].copy())).reshape(-1).float()

    def clap_text(self, texts):
        if self._clap is None: self._load_clap()
        if self._tok is None:
            from transformers import AutoTokenizer
            self._tok = AutoTokenizer.from_pretrained(os.path.join(EV, 'vclap'), trust_remote_code=True)
        tk = self._tok(list(texts), padding=True, truncation=True, max_length=128, return_tensors='pt')
        with self.torch.inference_mode():
            return self._clap.encode_text(tk['input_ids'], attention_mask=tk['attention_mask']).float().numpy()

    def attrs(self, e):
        F = self.torch.nn.functional
        out = {}
        with self.torch.inference_mode():
            for k, mu, sd, s in self._heads:
                h = F.linear((e - mu) / sd, s['f1.weight'], s['f1.bias'])
                if 'f3.weight' in s:
                    h = F.gelu(F.layer_norm(h, h.shape[-1:], s['ln.weight'], s['ln.bias']))
                    h = F.gelu(F.linear(h, s['f2.weight'], s['f2.bias']))
                    h = F.linear(h, s['f3.weight'], s['f3.bias'])
                else:
                    h = F.linear(F.gelu(h), s['f2.weight'], s['f2.bias'])
                out[k] = round(float(h[0]), 3)
        return out

    def judge(self, path_or_x, text=None, asr=True, attrs=True, mos=None, spk=True):
        x = load(path_or_x, SR)[0] if isinstance(path_or_x, str) else path_or_x
        r = acoustics(x, SR, text)
        a, b, _, _ = speech_bounds(x, SR)
        y = x[max(0, a - 800):b + 1600]
        if len(y) < 1600: y = np.pad(y, (0, 1600 - len(y)))
        emb = {}
        if asr:
            r['asr'] = self.asr(y)
            if text is not None:
                r['wer'] = round(wer(text, r['asr']), 3); r['cer'] = round(cer(text, r['asr']), 3)
        if spk: emb['spk'] = self.spk(y)
        if self.use_mos if mos is None else mos: r['mos'] = round(self.mos(y), 3)
        if attrs:
            e = self.clap(y)
            r['attr'] = self.attrs(e)
            emb['clap'] = e.numpy()
        return r, emb


def cos(a, b):
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
