"""Splits each spoken list of oracle words into single words and checks them.

python3 words.py OUT_DIR cmudict.dict DEST
Clips go to DEST/g/ and DEST/index.json names the best take of every word.
Needs the wav2vec2 CTC model that work.sh fetches.
"""
import difflib, glob, json, os, re, sys
import numpy as np, soundfile as sf, onnxruntime as ort
from scipy.signal import resample_poly

SR = 24000
HOME = os.environ.get('VOX_HOME', '/tmp/vox')
_ctc = _asr = None
VOC = json.load(open(f'{HOME}/ctc.json'))
INV = {v: k for k, v in VOC.items()}


def emissions(a):
    global _ctc
    if _ctc is None:
        o = ort.SessionOptions(); o.intra_op_num_threads = 4
        _ctc = ort.InferenceSession(f'{HOME}/ctc.onnx', o, providers=['CPUExecutionProvider'])
    x = resample_poly(a, 2, 3).astype(np.float32); x = (x - x.mean()) / (x.std() + 1e-7)
    l = _ctc.run(None, {_ctc.get_inputs()[0].name: x[None]})[0][0]
    l = l - l.max(1, keepdims=True); return l - np.log(np.exp(l).sum(1, keepdims=True))


def greedy(E):
    out, prev = '', 0
    for t in E.argmax(1):
        if t != prev and t: out += INV[int(t)]
        prev = t
    return out.replace('|', ' ').strip().lower()


def align(E, words):
    """Viterbi CTC alignment. Returns [(start, end, mean log prob)] in frames per word."""
    tok, own = [], []
    for i, w in enumerate(words):
        for c in w.upper():
            if c in VOC: tok.append(VOC[c]); own.append(i)
    n, T = len(tok), len(E)
    ext = np.zeros(2 * n + 1, int); ext[1::2] = tok
    S = len(ext); NEG = -1e9
    dp = np.full(S, NEG); dp[0] = E[0, 0]; dp[1] = E[0, ext[1]]
    bp = np.zeros((T, S), np.int8)
    skip = np.zeros(S, bool); skip[3::2] = ext[3::2] != ext[1:-2:2]
    # the word separator counts as blank
    E2 = E.copy(); E2[:, 0] = np.logaddexp(E[:, 0], E[:, 4])
    for t in range(1, T):
        a = dp; b = np.concatenate([[NEG], dp[:-1]]); c = np.where(skip, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        st = np.stack([a, b, c]); k = st.argmax(0); bp[t] = k; dp = st[k, np.arange(S)] + E2[t, ext]
    s = S - 1 if dp[S - 1] > dp[S - 2] else S - 2
    path = np.zeros(T, int)
    for t in range(T - 1, -1, -1): path[t] = s; s -= int(bp[t, s])
    res = []
    for i in range(len(words)):
        fr = [t for t in range(T) if path[t] % 2 and own[path[t] // 2] == i]
        if not fr: res.append((0, 0, -20.)); continue
        res.append((fr[0], fr[-1] + 1, float(np.mean([E[t, ext[path[t]]] for t in fr]))))
    return res


def hiss(a):
    from scipy.signal import butter, sosfilt
    return energy(sosfilt(butter(4, 3500, 'high', fs=SR, output='sos'), a))


def energy(a):
    h = SR // 100; n = len(a) // h
    return np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1))


def split(a, words):
    E = emissions(a); sp = align(E, words); k = len(a) / SR / len(E) * 100  # centiseconds per frame
    e = energy(a); hs = hiss(a); n = len(e)
    es = np.convolve(e / (e.max() + 1e-9) + hs / (hs.max() + 1e-9), np.ones(3) / 3, 'same')
    cuts = [0]
    for i, ((s0, e0, _), (s1, e1, _)) in enumerate(zip(sp, sp[1:])):
        lo, hi = int(e0 * k), int(s1 * k)
        if hi - lo < 6: m = (lo + hi) // 2; lo, hi = m - 4, m + 4
        lo = max(cuts[-1] + 1, lo); hi = min(n - 1, max(lo + 1, hi))
        seg = es[lo:hi + 1]
        q = np.where(seg <= max(seg.min() * 1.5, .012))[0]
        cuts.append(lo + int(q[len(q) // 2]))
    cuts.append(n)
    h = SR // 100
    return [(a[c0 * h:c1 * h], p, greedy(E[int(c0 / k):int(c1 / k) + 1])) for c0, c1, (_, _, p) in zip(cuts, cuts[1:], sp)]


def trim(a, pre=3, post=8):
    h = SR // 100; e = energy(a)
    if not len(e): return a
    on = np.where(e > max(.0015, e.max() * .02))[0]
    if not len(on): return a
    return a[max(0, on[0] - pre) * h:min(len(a), (on[-1] + post) * h)]


def asr():
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        _asr = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=4)
    return _asr


def hear(a, most=10):
    x = resample_poly(a, 2, 3); z = np.zeros(5000, np.float32)
    x = np.concatenate([z, (x / (np.abs(x).max() + 1e-6) * .7).astype(np.float32), z])
    seg, _ = asr().transcribe(x, beam_size=2, language='en', condition_on_previous_text=False, temperature=0, without_timestamps=True, max_new_tokens=most, no_speech_threshold=None, log_prob_threshold=None)
    return ' '.join(s.text.strip() for s in seg)


NUM = dict(zip('0 1 2 3 4 5 6 7 8 9 10 12 100 1000'.split(), 'zero one two three four five six seven eight nine ten twelve hundred thousand'.split()))
D = {}
SAME = {'psalm': {'some', 'sam', 'salm', 'psalms'}, 'shore': {'sure', 'shaw'}, 'forth': {'4th', 'fourth'}}


def load_dict(p):
    for line in open(p):
        w, *ph = line.split('#')[0].split()
        D.setdefault(re.sub(r'\(\d+\)$', '', w), set()).add(' '.join(re.sub(r'\d', '', x) for x in ph))


def toks(s):
    return [NUM.get(w, w) for w in re.findall(r"[a-z0-9']+", s.lower())]


def alike(w, heard):
    """How well what was heard matches the word, counting homophones."""
    t = toks(heard)
    if not t: return 0.
    j = ''.join(t)
    if j == w or j in SAME.get(w, ()): return 1.
    if D.get(w, set()) & D.get(j, set()): return 1.
    brit = lambda s: re.sub(r'our', 'or', s).replace('fulfil', 'fulfill')
    if brit(j) == brit(w): return 1.
    if len(t) == 1 and (D.get(brit(w), set()) & D.get(j, set())): return 1.
    r = difflib.SequenceMatcher(None, w, j).ratio()
    if len(t) > 1: r = min(r, .7)
    return r


def check(c, w, said, p, g):
    gs = max(alike(w, g), alike(said, g))
    if gs >= .85 and p > -1.5: h, s = g, gs
    else: h = hear(c); s = max(alike(w, h), alike(said, h))
    return {'sim': round(s, 2), 'ctc': round(gs, 2), 'p': round(p, 2), 'heard': h, 'g': g, 'dur': round(len(c) / SR, 2)}


def good(r):
    w = r['w']
    if r['dur'] < max(.26, .1 + .035 * len(w)) or r['dur'] > 1.8: return False
    h = ''.join(toks(r['heard']))
    if r['sim'] < 1 and h != w and h.startswith(w) and h[len(w):] in ('s', 'es', 'd', 'ed', 'er', 'ing', 'ly'): return False
    return r['sim'] >= .8 or (r['sim'] >= .6 and r['ctc'] >= .7)


def grade(r): return r['sim'] + .6 * r['ctc'] + .05 * max(-10, r['p']) - (0 if .25 < r['dur'] < 1.6 else 1)


def main(src, dic, dest):
    load_dict(dic); os.makedirs(dest + '/g', exist_ok=True)
    for f in sorted(glob.glob(f'{src}/*.json')):
        i = os.path.basename(f)[:-5]; out = f'{dest}/g/{i}.json'
        if os.path.exists(out): continue
        r = json.load(open(f))
        if 'raw' not in r: continue
        said, W, off = r['raw'], r['list'], 1
        a, _ = sf.read(f[:-5] + '.flac')
        parts = split(a, said)[off:off + len(W)]
        recs = []
        for k, (w, (c, p, g)) in enumerate(zip(W, parts)):
            c = trim(c)
            if len(c) < SR // 10: continue
            q = check(c, w, said[off + k], p, g); q.update(w=w, f=f'{i}_{k}')
            sf.write(f"{dest}/g/{q['f']}.flac", c, SR); recs.append(q)
        json.dump(recs, open(out, 'w')); print(i, sum(map(good, recs)), '/', len(W), flush=True)
    best = {}
    for f in sorted(glob.glob(f'{dest}/g/*.json')):
        for q in json.load(open(f)):
            b = best.get(q['w'])
            if not b or (good(q), grade(q)) > (good(b), grade(b)): best[q['w']] = q
    json.dump(best, open(f'{dest}/index.json', 'w'))
    print(len(best), 'words,', sum(map(good, best.values())), 'good')


if __name__ == '__main__': main(*sys.argv[1:4])
