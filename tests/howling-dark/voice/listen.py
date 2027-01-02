"""Machine listeners that judge a take. None of them ship with the game.

words     Parakeet TDT 0.6B v2 (sherpa-onnx)
quality   UTMOS22 naturalness, 1..5
identity  3D-Speaker CAM++ speaker embedding
feeling   audeering wav2vec2 arousal, dominance and valence, 0..1
emotion   emotion2vec+ classes
pitch     Praat

Model files are fetched by setup.sh into $STUDIO/m.
"""
import difflib, math, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

D = os.environ.get("STUDIO", "/tmp/s") + "/m"
N = int(os.environ.get("LISTEN_THREADS", os.cpu_count() or 4))
CLASSES = ["angry", "disgusted", "fearful", "happy", "neutral", "other", "sad", "surprised", "unknown"]
_m = {}


def to16(x, sr):
    x = np.asarray(x, np.float32)
    if x.ndim > 1: x = x.mean(1)
    if sr == 16000: return x
    g = math.gcd(sr, 16000)
    return resample_poly(x, 16000 // g, sr // g).astype(np.float32)


def load(p): return to16(*sf.read(p, dtype="float32"))


def _get(k, make):
    if k not in _m: _m[k] = make()
    return _m[k]


def _pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))


def shape(x):
    """Where speech starts and ends, the longest pause inside it and the dead air beyond 0.8 s per pause."""
    n = len(x) // 320
    none = dict(t0=0.0, t1=0.0, speech=0.0, gap=0.0, idle=0.0)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    r = lambda v: round(float(v), 2)
    return dict(t0=r(on[0] * 0.02), t1=r((on[-1] + 1) * 0.02), speech=r((on[-1] - on[0] + 1) * 0.02), gap=r(g.max()), idle=r(np.maximum(0, g - 0.8).sum()))


def words(x):
    import sherpa_onnx
    a = D + "/asr/"
    r = _get("asr", lambda: sherpa_onnx.OfflineRecognizer.from_transducer(encoder=a + "encoder.int8.onnx", decoder=a + "decoder.int8.onnx",
             joiner=a + "joiner.int8.onnx", tokens=a + "tokens.txt", num_threads=N, model_type="nemo_transducer"))
    s = r.create_stream(); z = np.zeros(5000, np.float32)
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32)); r.decode_stream(s)
    return s.result.text.strip()


FILL = re.compile(r"\b(ha|haha|hah|heh|ah|oh|uh|um|er|hm+|m+|huh|o+h|eh|ugh|and|hundred|thousand)\b")


def letters(t):
    """A rough phonetic skeleton, forgiving of spelling."""
    t = re.sub(r"\[[^\]]*\]|<[^>]*>", " ", t).lower().replace("’", "'").replace("-", " ")
    if re.search(r"\d", t):
        from num2words import num2words
        t = re.sub(r"(?<=\d),(?=\d)", "", t)
        t = re.sub(r"(\d+)(st|nd|rd|th)\b", lambda m: " " + num2words(int(m[1]), to="ordinal") + " ", t)
        t = re.sub(r"\d+", lambda m: " " + num2words(int(m[0])) + " ", t)
    t = re.sub(r"our\b", "or", t)
    t = re.sub(r"[^a-z]", "", FILL.sub(" ", t))
    for a, b in (("ph", "f"), ("ck", "k"), ("c", "k"), ("q", "k"), ("z", "s"), ("y", "i"), ("h", "")): t = t.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", t)


def alike(wants, got):
    """Agreement between script and transcript, and the longest stretch lost or invented."""
    b, best = letters(got), (0.0, 99)
    for w in wants:
        a = letters(w)
        if not a: return 1.0, 0
        sm = difflib.SequenceMatcher(None, a, b, autojunk=False); r = sm.ratio()
        if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal"] or [0]))
    return best


def _onnx(name, x):
    def make():
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = N; o.log_severity_level = 3
        return ort.InferenceSession(f"{D}/{name}.onnx", o, providers=["CPUExecutionProvider"])
    s = _get(name, make)
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[-1][0]


def quality(x): return float(_onnx("utmos", _pad(x[:16000 * 10])))


def emotion(x): return {k: round(float(v), 2) for k, v in zip(CLASSES, _onnx("e2v", _pad(x[:16000 * 12]))) if v >= 0.03}


def feeling(x):
    x = _pad(x[:16000 * 12])
    return [float(v) for v in _onnx("dim", (x - x.mean()) / np.sqrt(x.var() + 1e-7))]


def identity(x):
    import sherpa_onnx
    e = _get("spk", lambda: sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=f"{D}/spk.onnx", num_threads=N)))
    s = e.create_stream(); s.accept_waveform(16000, _pad(x)); s.input_finished()
    v = np.array(e.compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def pitch(x):
    """(median Hz, 10-90% spread in semitones)"""
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array["frequency"]
    p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    return round(float(np.median(p))), round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1)


def listen(x, wants, ref=None, keep=False):
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o["speech"] < 0.12: return dict(o, acc=0.0, lost=99, heard="", sim=0.0, mos=0.0, f0=0, rng=0.0, aro=0.0, dom=0.0, val=0.0, emo={})
    seg = x[int(o["t0"] * 16000):int(o["t1"] * 16000)]
    o["heard"] = words(seg)
    acc, lost = alike(wants, o["heard"])
    o.update(acc=round(acc, 3), lost=lost)
    v = identity(seg)
    if ref is not None: o["sim"] = round(float(v @ ref), 3)
    if keep: o["vp"] = [round(float(c), 3) for c in v]
    o["mos"] = round(quality(seg), 2); o["f0"], o["rng"] = pitch(seg)
    a, d, val = feeling(seg)
    o.update(aro=round(a, 3), dom=round(d, 3), val=round(val, 3), emo=emotion(seg))
    return o
