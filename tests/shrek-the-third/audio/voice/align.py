#!/usr/bin/env python3
"""Force-aligns every finished take to its phonemes and writes lip sync tracks for pack.py.

  align.py script.json PARTS_DIR [--only REGEX] [--show] [--shard 0/4]

Writes PARTS_DIR/<id>.lips.json: {v, s, p, w, b, conf}. The format is described in games/shrek-the-third/audio/lips.js.
Phoneme posteriors every 10 ms come from Charsiu's frame classifier (MIT, https://github.com/lingjzhu/charsiu),
pronunciations from the CMU Pronouncing Dictionary (BSD). Both are fetched into $ALIGN_HOME (default /tmp/al).
Needs torch, transformers, numpy, scipy, soundfile and praat-parselmouth.
"""
import argparse, hashlib, json, os, re, unicodedata, urllib.request
import numpy as np, soundfile as sf
from scipy import signal
from scipy.ndimage import gaussian_filter1d

HOME = os.environ.get('ALIGN_HOME', '/tmp/al')
HF = 'https://huggingface.co/charsiu/en_w2v2_fc_10ms/resolve/e9bf8dd314313fc57f6e4d0b5425bde4bbeac80f/'
DICT = 'https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict'
VOCAB = '_ NG F M AE R UW N IY AW V UH OW AA ER HH Z K CH W EY ZH T EH Y AH B P TH DH AO G L JH OY SH D AY S IH'.split()
ID = {p: i for i, p in enumerate(VOCAB)}
SHAPES = 'rest A E I O U M F L S K R'.split()
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
SR, FPS, HOP = 24000, 25, 4   # 10 ms frames per output frame

# Mouth shape per phoneme. Diphthongs glide from the first to the second.
VIS = {'AA': 'A', 'AE': 'A', 'AH': 'A', 'AY': 'AE', 'AW': 'AU', 'EH': 'E', 'EY': 'EI', 'IH': 'I', 'IY': 'I', 'AO': 'O', 'OW': 'OU', 'OY': 'OI',
       'UH': 'U', 'UW': 'U', 'ER': 'R', 'M': 'M', 'B': 'M', 'P': 'M', 'F': 'F', 'V': 'F', 'W': 'U', 'Y': 'I', 'R': 'R',
       'L': 'L', 'T': 'L', 'D': 'L', 'N': 'L', 'TH': 'L', 'DH': 'L', 'S': 'S', 'Z': 'S', 'SH': 'S', 'ZH': 'S', 'CH': 'S', 'JH': 'S',
       'K': 'K', 'G': 'K', 'NG': 'K', 'HH': None}
VOWELS = set('AA AE AH AY AW EH EY IH IY AO OW OY UH UW ER'.split())

LEX = {k: v for k, v in (l.split(':') for l in '''ahem:AH0 HH EH1 M|arr:AA1 R|aweigh:AH0 W EY1|babagoo:B AE1 B AH0 G UW2|blimey:B L AY1 M IY0|bonkalot:B AA1 NG K AH0 L AA2 T
charmingeth:CH AA1 R M IH0 NG EH0 TH|daaadaaa:D AA1 D AA0|dearie:D IH1 R IY0|dearies:D IH1 R IY0 Z|eth:EH1 TH|eugh:AH1|ew:IY1 UW0|fiddlesworth:F IH1 D AH0 L Z W ER2 TH
gingy:JH IH1 N JH IY0|jinjy:JH IH1 N JH IY0|grrr:G ER1|grr:G ER1|mmm:M|mm:M|hm:HH M|hmm:HH M|mornin:M AO1 R N IH0 N|noggin:N AA1 G AH0 N|oof:UH1 F|oopsie:UW1 P S IY0
owww:AW1|peekaboo:P IY1 K AH0 B UW2|pendragon:P EH1 N D R AE2 G AH0 N|pinyata:P IH0 N Y AA1 T AH0|princeling:P R IH1 N S L IH0 NG|psst:P S T|ptoo:P T UW1
raaawr:R AA1 R|rawr:R AA1 R|rumpelstiltskin:R AH1 M P AH0 L S T IH2 L T S K IH0 N|senyor:S EH0 N Y AO1 R|smoted:S M OW1 T IH0 D|smush:S M AH1 SH|snookums:S N UH1 K AH0 M Z
splendour:S P L EH1 N D ER0|stumplepumper:S T AH1 M P AH0 L P AH2 M P ER0|tinkerwhatsit:T IH1 NG K ER0 W AH2 T S IH0 T|wazzity:W AA1 Z IH0 T IY0|wizzity:W IH1 Z IH0 T IY0
wheee:W IY1|whee:W IY1|yowch:Y AW1 CH|woostersher:W UH1 S T ER0 SH ER0|farkwad:F AA1 R K W AA2 D|dron:D R AA1 NG|pinchley:P IH1 N CH L IY0|hort:HH AO1 R T|rah:R AA1|ool:UW1 L
gwinneveer:G W IH1 N AH0 V IH2 R|doo:D UW1|ter:T ER1|ree:R IY1|magnificence:M AE0 G N IH1 F IH0 S AH0 N S|verily:V EH1 R AH0 L IY0|loftiest:L AO1 F T IY0 AH0 S T
messily:M EH1 S AH0 L IY0|wriggling:R IH1 G AH0 L IH0 NG|squish:S K W IH1 SH|sprig:S P R IH1 G|insoles:IH1 N S OW2 L Z|guh:G AH1|fuh:F AH1|luh:L AH1|duh:D AH1|muh:M AH1
kuh:K AH1|puh:P AH1|ih:IH1|huh:HH AH1|shuh:SH AH1|suh:S AH1|buh:B AH1|tuh:T AH1|wuh:W AH1|nuh:N AH1|ruh:R AH1'''.replace('\n', '|').split('|'))}

WEAK = set('''a an the of to and or in on at is it i you we he she they my your his her our their for be am are was were do does did so but as if me us him them
that this with by from have has had will would can could should shall may might must i'm i'll i've i'd you're you'll we're he's she's it's that's there's than
been being its into up just'''.split())

RULES = [('tion', 'SH AH N'), ('ough', 'AO'), ('igh', 'AY'), ('tch', 'CH'), ('dge', 'JH'), ('th', 'TH'), ('sh', 'SH'), ('ch', 'CH'), ('ph', 'F'), ('wh', 'W'), ('ck', 'K'),
         ('ng', 'NG'), ('qu', 'K W'), ('ee', 'IY'), ('ea', 'IY'), ('ie', 'IY'), ('oo', 'UW'), ('ou', 'AW'), ('ow', 'OW'), ('oa', 'OW'), ('oi', 'OY'), ('oy', 'OY'),
         ('ai', 'EY'), ('ay', 'EY'), ('au', 'AO'), ('aw', 'AO'), ('ew', 'UW'), ('er', 'ER'), ('ir', 'ER'), ('ur', 'ER'), ('ar', 'AA R'), ('or', 'AO R'),
         ('a', 'AE'), ('e', 'EH'), ('i', 'IH'), ('o', 'AA'), ('u', 'AH'), ('y', 'IY'), ('b', 'B'), ('c', 'K'), ('d', 'D'), ('f', 'F'), ('g', 'G'), ('h', 'HH'), ('j', 'JH'),
         ('k', 'K'), ('l', 'L'), ('m', 'M'), ('n', 'N'), ('p', 'P'), ('q', 'K'), ('r', 'R'), ('s', 'S'), ('t', 'T'), ('v', 'V'), ('w', 'W'), ('x', 'K S'), ('z', 'Z')]


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True); urllib.request.urlretrieve(url, path + '.part'); os.replace(path + '.part', path)
    return path


_D = None
def cmu():
    global _D
    if _D is None:
        _D = {}
        for l in open(fetch(DICT, f'{HOME}/cmudict.dict')):
            w, *p = l.split('#')[0].split(); _D.setdefault(re.sub(r'\(\d\)$', '', w), []).append(p)
        for k, v in LEX.items(): _D[k] = [v.split()]
    return _D


def plural(p):
    return p + (['IH0', 'Z'] if p[-1] in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH') else ['S'] if p[-1] in ('P', 'T', 'K', 'F', 'TH') else ['Z'])


def known(w):
    D = cmu()
    if w in D: return D[w][0]
    for suf, add in (("'s", plural), ("s'", lambda p: p), ('s', plural), ('es', plural), ('ing', lambda p: p + ['IH0', 'NG']), ('ed', lambda p: p + (['IH0', 'D'] if p[-1] in 'TD' else ['T'] if p[-1] in ('P', 'K', 'F', 'S', 'SH', 'CH') else ['D'])),
                     ('ly', lambda p: p + ['L', 'IY0']), ('er', lambda p: p + ['ER0'])):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            b = w[:-len(suf)]
            for c in (b, b + 'e', b[:-1] if len(b) > 2 and b[-1] == b[-2] else ''):
                if c in D: return add(D[c][0])
    for pre, add in (('un', ['AH0', 'N']), ('over', ['OW2', 'V', 'ER0']), ('re', ['R', 'IY0'])):
        if w.startswith(pre) and len(w) > len(pre) + 2 and w[len(pre):] in D: return add + D[w[len(pre):]][0]
    if w.endswith("'s"):
        k = known(w[:-2]); return plural(k) if k else None
    for i in range(len(w) - 3, 2, -1):   # compounds
        if w[:i] in D and w[i:] in D and len(w) > 6: return D[w[:i]][0] + [x.replace('1', '2') for x in D[w[i:]][0]]
    return None


def guess(w):
    s = re.sub(r'(.)\1{2,}', r'\1\1', w.replace("'", ''))
    if len(s) > 3 and re.search(r'[^aeiou]e$', s): s = s[:-1]
    out = []
    while s:
        k, v = next(r for r in RULES if s.startswith(r[0])); s = s[len(k):]
        for p in v.split():
            if not out or out[-1] != p: out.append(p)
    first = True
    for i, p in enumerate(out):
        if p in VOWELS: out[i] = p + ('1' if first else '0'); first = False
    return out


def pronounce(w): return known(w) or guess(w)
def ids(ph): return [ID[p.rstrip('012')] for p in ph]


def fit(L, toks, **kw):
    """Align, then swap in whichever dictionary variant of each word suits this take."""
    path = viterbi(L, [ids(t[1]) for t in toks], **kw); D = cmu(); changed = False
    for w, (word, ph, emph, end) in enumerate(toks):
        alts = D.get(word, [])[:4]
        if len(alts) < 2: continue
        fr = [t for t, o in enumerate(path) if o[0] == w]
        if not fr: continue
        seg = L[fr[0]:fr[-1] + 1]
        def score(p):
            k = ids(p)
            if len(seg) < len(k) * 3: return -1e9
            return sum(seg[t, k[o[1]]] if o[0] >= 0 else -5 for t, o in enumerate(viterbi(seg, [k])))
        best = max(alts, key=score)
        if best != ph: toks[w] = (word, best, emph, end); changed = True
    return viterbi(L, [ids(t[1]) for t in toks], **kw) if changed else path


def tokens(said):
    """-> [(word, phonemes, emphasised, ends a phrase)]"""
    t = unicodedata.normalize('NFKD', re.sub(r'\[.*?\]', ' ', said)).encode('ascii', 'ignore').decode()
    out, emph = [], False
    for m in re.finditer(r"<(/?)(\w+)>|([A-Za-z']+)([^A-Za-z'<]*)", t):
        if m.group(2):
            if m.group(2) == 'emphasis': emph = not m.group(1)
            continue
        w = m.group(3).strip("'").lower()
        if w: out.append((w, pronounce(w), emph, bool(re.search(r'[.!?,;:]', m.group(4)))))
    return out


_M = None
def posteriors(a):
    global _M
    import torch
    if _M is None:
        from transformers import Wav2Vec2ForCTC, logging
        logging.set_verbosity_error(); logging.disable_progress_bar()
        torch.set_num_threads(int(os.environ.get('ALIGN_THREADS', 4)))
        for f in ('config.json', 'pytorch_model.bin'): fetch(HF + f, f'{HOME}/m/{f}')
        _M = Wav2Vec2ForCTC.from_pretrained(f'{HOME}/m').eval()
    x = signal.resample_poly(a, 2, 3).astype(np.float32)
    x = np.pad(x, (0, max(0, 8000 - len(x))))
    x = (x - x.mean()) / (x.std() + 1e-7)
    with torch.inference_mode(): l = _M(torch.from_numpy(x)[None]).logits[0, :, :len(VOCAB)].numpy().astype(np.float64)
    l -= l.max(1, keepdims=True)
    return l - np.log(np.exp(l).sum(1, keepdims=True))


def viterbi(L, words, fill=2.5, enter=8.0, edgefill=1.2):
    """L: [T, 40] log posteriors. words: [[phoneme ids]]. -> per frame (word, phone) or (-1, -1) for a gap."""
    T = len(L); n = sum(map(len, words))
    least = 3 if T > n * 4 else 2 if T > n * 2.6 else 1
    gap = np.maximum(L[:, 0], L[:, 1:].max(1) - fill); edge = np.maximum(L[:, 0], L[:, 1:].max(1) - edgefill)
    # states: (emission column, owner, may loop, may skip)
    col, own, loop, skip, cost = [], [], [], [], []
    def add(c, o, lp, sk, e=0.0): col.append(c); own.append(o); loop.append(lp); skip.append(sk); cost.append(e)
    add(0, (-1, -1), True, True)
    for wi, w in enumerate(words):
        for pi, p in enumerate(w):
            for k in range(least): add(p, (wi, pi), k == least - 1, False)
        last = wi == len(words) - 1
        add(0, (-1, -1), True, True, 0.0 if last else enter)
    S = len(col); E = L[:, col].copy(); G = np.array([o[0] < 0 for o in own]); E[:, G] = gap[:, None]; E[:, 0] = E[:, -1] = edge
    loop, skip, cost = np.array(loop), np.array(skip), np.array(cost)
    jump = np.zeros(S, bool); jump[2:] = skip[1:-1]   # may hop over the optional state before
    NEG = -1e18; dp = np.full(S, NEG); dp[0] = E[0, 0]; dp[1] = E[0, 1]
    bp = np.zeros((T, S), np.int8); idx = np.arange(S)
    for t in range(1, T):
        a = np.where(loop, dp, NEG)
        b = np.concatenate([[NEG], dp[:-1]]) - cost
        c = np.where(jump, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        st = np.stack([a, b, c]); k = st.argmax(0); bp[t] = k; dp = st[k, idx] + E[t]
    s = S - 1 if dp[S - 1] >= dp[S - 2] else S - 2
    path = [None] * T
    for t in range(T - 1, -1, -1): path[t] = own[s]; s -= int(bp[t, s])
    return path


def energy(a, T):
    n = SR // 100; x = np.pad(a, (0, max(0, T * n - len(a))))[:T * n].reshape(T, n)
    return 10 * np.log10((x.astype(np.float64) ** 2).mean(1) + 1e-10)


def pitch(a, T):
    import parselmouth
    snd = parselmouth.Sound(a.astype(np.float64), SR)
    f = snd.to_pitch_ac(time_step=0.01, pitch_floor=65, pitch_ceiling=700).selected_array['frequency']
    if (f > 0).sum() > 10:
        m = np.median(f[f > 0])
        P = snd.to_pitch_ac(time_step=0.01, pitch_floor=max(60, m * 0.55), pitch_ceiling=min(900, m * 2.0))
    else: P = snd.to_pitch_ac(time_step=0.01, pitch_floor=65, pitch_ceiling=700)
    f, ts = P.selected_array['frequency'], P.xs()
    out = np.zeros(T)
    for t, v in zip(ts, f):
        i = int(t * 100)
        if 0 <= i < T: out[i] = v
    return out


def shape(ph, u=0.0):
    base, st = ph.rstrip('012'), ph[-1] if ph[-1].isdigit() else ''
    if base == 'AH' and st == '0': return 'E'   # schwa: a smaller opening
    v = VIS[base]
    if v and len(v) == 2: return v[0] if u < 0.6 else v[1]
    return v


def q(x): return ''.join(B36[int(round(v * 35))] for v in np.clip(x, 0, 1))


def track(a, said, shown=None):
    """a: the finished take, or its uncoloured twin."""
    m = max(1, len(a) // (SR // FPS))
    L = posteriors(a); T = len(L)
    toks = tokens(said)
    db = energy(a, T); top = np.percentile(db, 95); loud = np.clip((db - (top - 30)) / 28, 0, 1)
    f0 = pitch(a, T); voiced = f0 > 0
    ref = np.median(f0[voiced]) if voiced.sum() > 5 else 150.0
    st = np.where(voiced, 12 * np.log2(np.maximum(f0, 1) / ref), np.nan)
    n = sum(len(t[1]) for t in toks)
    def run(**kw):
        path = fit(L, toks, **kw) if n and T > n + 2 else [(-1, -1)] * T
        words = [ids(t[1]) for t in toks]; spans = {}
        for t, o in enumerate(path):
            if o[0] >= 0: spans.setdefault(o, [t, t])[1] = t + 1
        return path, spans, float(np.mean([np.exp(L[s:e, words[w][p]]).mean() for (w, p), (s, e) in spans.items()])) if spans else 0.0
    path, spans, conf = run()
    if spans and conf < 0.6:   # whispers and song: trust the words over the model's own guess
        path, spans, c2 = run(fill=8.0, edgefill=5.0); conf = max(conf, c2)
    if conf < 0.12: spans, path = {}, [(-1, -1)] * T   # the words do not fit: follow the sound alone

    vis = ['rest'] * T
    for (w, p), (s, e) in spans.items():
        ph = toks[w][1]
        for t in range(s, e):
            v = shape(ph[p], (t - s) / (e - s))
            if v is None: v = shape(ph[p + 1]) if p + 1 < len(ph) else 'K'
            vis[t] = v or 'K'
    # Sound outside the words: laughter, sighs, gasps.
    free = L.argmax(1); t = 0
    while t < T:
        if path[t][0] >= 0: t += 1; continue
        e = t
        while e < T and path[e][0] < 0: e += 1
        if e - t >= 8 or not spans:
            for i in range(t, e):
                if free[i] and loud[i] > 0.3: vis[i] = shape(VOCAB[free[i]], 0.3) or 'E'
                elif loud[i] > 0.55 and voiced[i]: vis[i] = 'E'
        elif t > 0 and e < T:   # a blink between words keeps the mouth where it was
            for i in range(t, e): vis[i] = vis[t - 1]
        t = e

    # Prominence of each vowel from loudness, pitch, length and lexical stress.
    syl = []
    for (w, p), (s, e) in sorted(spans.items()):
        ph = toks[w][1][p]
        if ph.rstrip('012') not in VOWELS: continue
        seg = st[s:e]; pk = np.nanmax(seg) if np.isfinite(seg).any() else np.nan
        syl.append(dict(w=w, s=s, e=e, lex={'1': 1.0, '2': 0.6}.get(ph[-1], 0.15), db=float(np.percentile(db[s:e], 80)), pk=pk, d=e - s))
    stress = np.zeros(T); wscore = {}; beats = []
    if syl:
        def z(k):   # relative to the line, discounting the natural fall toward its end
            v = np.array([x[k] for x in syl], float); ok = np.isfinite(v); u = np.arange(len(v))
            if not ok.any(): return np.zeros(len(v))
            if ok.sum() > 4 and k != 'd': v = v - np.polyval(np.polyfit(u[ok], v[ok], 1), u) * 0.7
            return (v - np.nanmean(v)) / (np.nanstd(v) + 1e-3)
        zd, zp, zl = z('db'), np.nan_to_num(z('pk')), z('d')
        for i, x in enumerate(syl):
            w, _, emph, _ = toks[x['w']]
            ac = np.clip(0.4 * zd[i] + 0.4 * zp[i] + 0.2 * zl[i], -2, 2) if len(syl) > 2 else 0.5
            sc = 0.15 + 0.45 * x['lex'] + 0.2 * ac - (0.25 if w in WEAK else 0) + (0.35 if emph else 0)
            x['sc'] = float(np.clip(sc, 0.05, 1))
            if x['sc'] > wscore.get(x['w'], (0,))[0]: wscore[x['w']] = (x['sc'], (x['s'] + x['e']) / 200)
            c = (x['s'] + x['e']) / 2; r = np.arange(max(0, int(c) - 30), min(T, int(c) + 30))
            stress[r] = np.maximum(stress[r], x['sc'] * np.exp(-((r - c) / 9.0) ** 2))
        for sc, c in sorted(wscore.values(), reverse=True):
            if (sc >= 0.6 or not beats) and all(abs(c - b) > 0.5 for b in beats): beats.append(c)
        beats.sort()

    # Melody, bridged over consonants and easing back to level in pauses.
    mel = np.zeros(T)
    if voiced.sum() > 5:
        ii = np.where(voiced)[0]; fill = np.interp(np.arange(T), ii, st[ii])
        near = gaussian_filter1d(voiced.astype(float), 8)
        mel = gaussian_filter1d(np.clip(fill / 8, -1, 1), 3) * np.clip(near * 2, 0, 1)

    out = []
    for i in range(m):
        seg = vis[i * HOP:(i + 1) * HOP] or ['rest']
        out.append(max(set(seg), key=lambda v: (seg.count(v) + (1.5 if v in 'MF' else 0), v)))
    for (w, p), (s, e) in spans.items():   # every lip closure survives downsampling
        v = vis[s]
        if v in ('M', 'F'):
            i0, i1 = s // HOP, min(m - 1, (e - 1) // HOP)
            if v not in out[i0:i1 + 1] and (s + e) // 2 // HOP < m: out[(s + e) // 2 // HOP] = v
    down = lambda x: np.array([x[i * HOP:(i + 1) * HOP].mean() if i * HOP < T else 0.0 for i in range(m)])
    W = []
    for w, tk in enumerate(toks):
        ss = [spans[(w, p)] for p in range(len(tk[1])) if (w, p) in spans]
        if ss: W.append([tk[0], ss[0][0] / 100, ss[-1][1] / 100, round(wscore.get(w, (0.3,))[0], 2)])
    if shown and len(shown) == len(W):
        for x, s in zip(W, shown): x[0] = s
    return dict(v=''.join(B36[SHAPES.index(v)] for v in out), s=q(down(stress)), p=q(down(mel) * 0.5 + 0.5), w=W, b=[round(b, 2) for b in beats], conf=round(conf, 3))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('script'); ap.add_argument('src'); ap.add_argument('--only'); ap.add_argument('--show', action='store_true'); ap.add_argument('--force', action='store_true'); ap.add_argument('--shard', default='0/1')
    A = ap.parse_args()
    R = {r['id']: r for r in json.load(open(f'{A.src}/report.json'))}
    confs = []
    k, of = map(int, A.shard.split('/'))
    for l in json.load(open(A.script))[k::of]:
        jid = l['id'] + '_0'; f = f'{A.src}/{jid}.wav'; o = f'{A.src}/{jid}.lips.json'
        if not os.path.exists(f) or (A.only and not re.search(A.only, jid)): continue
        if os.path.exists(f'{A.src}/{jid}.dry.wav'): f = f'{A.src}/{jid}.dry.wav'
        raw = open(f, 'rb').read(); h = hashlib.sha1(raw).hexdigest()[:12]
        if os.path.exists(o) and not A.force and json.load(open(o)).get('h') == h: tr = json.load(open(o))
        else:
            a = sf.read(f, dtype='float32')[0]; r = R.get(jid, {})
            said = r.get('said') or l['parts'][0]['text']
            tr = track(a, said, re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)*", l['text']))
            tr['h'] = h; json.dump(tr, open(o, 'w'))
        confs.append((tr['conf'], jid))
        if A.show:
            print(f"{jid} conf {tr['conf']}  " + ' '.join(f'{w}[{s:.2f}-{e:.2f} {k}]' for w, s, e, k in tr['w']), tr['b'])
            print(''.join('.' if c == '0' else SHAPES[int(c, 36)] for c in tr['v']))
    confs.sort()
    if confs: print(f'{len(confs)} tracks, median confidence {confs[len(confs) // 2][0]:.2f}; weakest:', *[f'{c} {j}' for c, j in confs[:8]], sep='\n  ')


if __name__ == '__main__': main()
