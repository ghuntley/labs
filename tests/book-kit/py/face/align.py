"""Forced alignment of phones to audio with CTC acoustic models."""
import os, re, json, math, unicodedata, warnings
import numpy as np
from numba import njit

HOME = os.environ.get('FACE_HOME', '/tmp/kit/face')
SR, STEP = 16000, 0.02

MODELS = {
    'phoneme': dict(repo='facebook/wav2vec2-lv-60-espeak-cv-ft', dir='wav2vec2-lv-60-espeak-cv-ft', licence='Apache-2.0'),
    'char': dict(repo='facebook/wav2vec2-base-960h', dir='wav2vec2-base-960h', licence='Apache-2.0'),
}

ARPA = ['AA', 'AE', 'AH', 'AX', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
        'B', 'CH', 'D', 'DH', 'F', 'G', 'HH', 'JH', 'K', 'L', 'M', 'N', 'NG', 'P', 'R', 'S', 'SH', 'T', 'TH', 'V', 'W', 'Y', 'Z', 'ZH']
# extra acoustic units: rhotic and syllabic fusions the multilingual model emits as one token
FUSED = {('AA', 'R'): 'AAR', ('AO', 'R'): 'AOR', ('OW', 'R'): 'AOR', ('EH', 'R'): 'EHR', ('IH', 'R'): 'IHR', ('IY', 'R'): 'IHR', ('UH', 'R'): 'UHR', ('UW', 'R'): 'UHR',
         ('AX', 'L'): 'AXL', ('AY', 'ER'): 'AYER'}
UNITS = ARPA + ['AAR', 'AOR', 'EHR', 'IHR', 'UHR', 'AXL', 'AYER', 'DX']
U = {u: i + 1 for i, u in enumerate(UNITS)}       # column 0 is blank
VOW = set(ARPA[:16]) | {'AAR', 'AOR', 'EHR', 'IHR', 'UHR', 'AXL', 'AYER'}
STOPS = {'P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH'}

# IPA -> unit for the multilingual vocabulary. Exact entries first.
IPA = {'ɑːɹ': 'AAR', 'ɔːɹ': 'AOR', 'oːɹ': 'AOR', 'ɛɹ': 'EHR', 'ɪɹ': 'IHR', 'ʊɹ': 'UHR', 'əl': 'AXL', 'aɪɚ': 'AYER', 'aɪə': 'AYER', 'ɾ': 'DX', 'ɽ': 'DX',
       'aɪ': 'AY', 'ai': 'AY', 'ae': 'AY', 'aʊ': 'AW', 'au': 'AW', 'ɑu': 'AW', 'eɪ': 'EY', 'ei': 'EY', 'ɛɪ': 'EY', 'oʊ': 'OW', 'əʊ': 'OW', 'ou': 'OW', 'əɪ': 'OW',
       'ɔɪ': 'OY', 'oɪ': 'OY', 'ɔø': 'OY', 'tʃ': 'CH', 'tS': 'CH', 'tɕ': 'CH', 'dʒ': 'JH', 'dZ': 'JH', 'dʑ': 'JH', 'ts': 'S', 'iə': 'IH', 'eə': 'EH', 'ʊə': 'UH', 'ər': 'ER',
       'n̩': 'N', 'l̩': 'L', 'r̩': 'ER', 'ɚ': 'ER', 'ɝ': 'ER', 'ɜ': 'ER', 'ᵻ': 'AX', 'ʔ': None, 'ʲ': None, '1': None, '??': None}
ONE = {'a': 'AA', 'ɑ': 'AA', 'ä': 'AA', 'ɒ': 'AA', 'æ': 'AE', 'ʌ': 'AH', 'ɐ': 'AX', 'ə': 'AX', 'ɵ': 'AX', 'ɘ': 'AX', 'ɔ': 'AO', 'ɛ': 'EH', 'e': 'EY', 'œ': 'ER', 'ø': 'ER',
       'ɪ': 'IH', 'ɨ': 'IH', 'i': 'IY', 'y': 'IY', 'o': 'OW', 'ʊ': 'UH', 'u': 'UW', 'ʉ': 'UW', 'ɯ': 'UW',
       'b': 'B', 'β': 'V', 'd': 'D', 'ɖ': 'D', 'ð': 'DH', 'f': 'F', 'ɸ': 'F', 'ɡ': 'G', 'g': 'G', 'ɣ': 'G', 'ɟ': 'G', 'h': 'HH', 'ħ': 'HH', 'ɦ': 'HH', 'x': 'K', 'χ': 'K', 'ç': 'HH',
       'k': 'K', 'c': 'K', 'q': 'K', 'l': 'L', 'ɫ': 'L', 'ɭ': 'L', 'ʎ': 'L', 'ɬ': 'L', 'm': 'M', 'n': 'N', 'ɲ': 'N', 'ɳ': 'N', 'ŋ': 'NG', 'ɴ': 'NG', 'N': 'NG', 'p': 'P',
       'ɹ': 'R', 'r': 'R', 'ʁ': 'R', 'ɻ': 'R', 's': 'S', 'ʃ': 'SH', 'ɕ': 'SH', 'ʂ': 'SH', 'S': 'SH', 't': 'T', 'ʈ': 'T', 'θ': 'TH', 'v': 'V', 'ʋ': 'V', 'w': 'W', 'j': 'Y', 'ʝ': 'Y',
       'z': 'Z', 'ʒ': 'ZH', 'ʑ': 'ZH', 'ʐ': 'ZH', 'ʕ': 'AA', 'X': 'K'}


def ipa_unit(tok):
    if tok in IPA: return IPA[tok]
    t = re.sub(r'[:ː.ˤ\[\dʲʰ^"]', '', tok)
    if len(t) > 1 and t.endswith('ɜ'): t = t[:-1]          # tone mark in this vocabulary
    if t in IPA: return IPA[t]
    t2 = ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c))
    if t2 in IPA: return IPA[t2]
    if t2[:2] in IPA: return IPA[t2[:2]]
    return ONE.get(t2[:1]) if t2 else None


# How acceptable each heard unit is for an expected one (log domain weights).
NEAR = [('AA', 'AO', .6), ('AA', 'AH', .3), ('AA', 'AE', .15), ('AA', 'AAR', .3), ('AO', 'OW', .25), ('AO', 'AOR', .3), ('AH', 'AX', .8), ('AH', 'ER', .15), ('AH', 'UH', .2),
        ('AX', 'IH', .5), ('AX', 'ER', .3), ('AX', 'AXL', .3), ('AX', 'UH', .25), ('AX', 'AH', .8), ('AE', 'EH', .3), ('EH', 'IH', .2), ('EH', 'EY', .25), ('EH', 'EHR', .3),
        ('IH', 'IY', .4), ('IH', 'IHR', .3), ('ER', 'EH', .1), ('ER', 'R', .3), ('UH', 'UW', .5), ('UH', 'UHR', .3), ('EY', 'IY', .1), ('AY', 'AA', .1), ('AY', 'AYER', .4), ('AW', 'AA', .1),
        ('T', 'DX', .9), ('D', 'DX', .9), ('T', 'D', .3), ('P', 'B', .3), ('K', 'G', .3), ('S', 'Z', .4), ('F', 'V', .3), ('TH', 'DH', .5), ('SH', 'ZH', .5), ('CH', 'JH', .4),
        ('CH', 'SH', .2), ('JH', 'ZH', .3), ('N', 'NG', .3), ('M', 'N', .15), ('N', 'DX', .15), ('L', 'AXL', .4), ('TH', 'F', .15), ('DH', 'D', .2), ('W', 'UW', .1), ('Y', 'IY', .1),
        ('R', 'AAR', .2), ('R', 'AOR', .2), ('V', 'W', .1), ('HH', 'K', .05)]


def confusion(loose=False):
    n = len(UNITS) + 1; C = np.eye(n)
    for a, b, w in NEAR:
        C[U[a], U[b]] = max(C[U[a], U[b]], w); C[U[b], U[a]] = max(C[U[b], U[a]], w)
    for (a, b), f in FUSED.items():
        C[U[f], U[a]] = 0.8; C[U[f], U[b]] = 0.3
    if loose:
        for a in UNITS:
            for b in UNITS:
                if a != b and (a in VOW) == (b in VOW): C[U[a], U[b]] = max(C[U[a], U[b]], 0.12 if a in VOW else 0.04)
    return C


def unit(p):
    """ARPAbet with stress -> acoustic unit."""
    b = p.rstrip('012')
    if b == 'AH' and p.endswith('0'): return 'AX'
    return b


# ------------------------------------------------------------------ acoustic model
class Acoustic:
    def __init__(self, kind='phoneme', threads=None, precision=None):
        import torch
        warnings.filterwarnings('ignore')
        from transformers import Wav2Vec2ForCTC
        from transformers.utils import logging
        logging.set_verbosity_error(); logging.disable_progress_bar()
        self.torch, self.kind = torch, kind
        torch.set_num_threads(threads or os.cpu_count() or 4)
        d = os.path.join(HOME, 'models', MODELS[kind]['dir'])
        self.vocab = json.load(open(os.path.join(d, 'vocab.json')))
        m = Wav2Vec2ForCTC.from_pretrained(d).eval()
        precision = precision or os.environ.get('FACE_PRECISION') or default_precision()
        self.precision = precision
        if precision == 'int8': m = torch.ao.quantization.quantize_dynamic(m, {torch.nn.Linear}, dtype=torch.qint8)
        self.model = m
        if kind == 'phoneme':
            M = np.zeros((len(self.vocab), len(UNITS) + 1), np.float32)
            for tok, i in self.vocab.items():
                if tok.startswith('<'): continue
                u = ipa_unit(tok)
                if u: M[i, U[u]] = 1
            M[self.vocab.get('<pad>', 0), 0] = 1
            self.M = M; self.labels = ['-'] + UNITS
        else:
            self.labels = [None] * len(self.vocab)
            for tok, i in self.vocab.items(): self.labels[i] = tok
            self.M = None

    def _run(self, x):
        t = self.torch
        x = (x - x.mean()) / (x.std() + 1e-7)
        with t.inference_mode():
            inp = t.from_numpy(x.astype(np.float32))[None]
            if self.precision == 'bf16':
                with t.autocast('cpu', dtype=t.bfloat16): lg = self.model(inp).logits[0].float()
            else: lg = self.model(inp).logits[0]
            return t.softmax(lg, -1).numpy()

    def __call__(self, x):
        """-> posterior (frames, units) at 50 Hz. Long audio is processed in overlapping windows."""
        pad = 3200                                           # context helps very short clips
        x = np.pad(x, (pad, pad))
        n = len(x); W, O = 20 * SR, 2 * SR
        if n <= W + 4 * SR: P = self._run(x)
        else:
            parts, s = [], 0
            while s < n:
                a, b = max(0, s - O), min(n, s + W + O)
                q = self._run(x[a:b]); i0 = (s - a) // 320; i1 = i0 + W // 320
                parts.append(q[i0:i1] if s + W < n else q[i0:]); s += W
            P = np.concatenate(parts)
        P = P[pad // 320:len(P) - pad // 320 + 1] if len(P) > 2 * (pad // 320) else P
        return P @ self.M if self.M is not None else P


def default_precision():
    try:
        f = open('/proc/cpuinfo').read()
        if 'amx_bf16' in f or 'avx512_bf16' in f: return 'bf16'
    except OSError: pass
    return 'int8'


# ------------------------------------------------------------------ graph Viterbi
NEG = -1e30


@njit(cache=True)
def _viterbi(E, blank, col, pstart, pred, pcost, skip_same, is_end, endcost, fill):
    """CTC Viterbi over a DAG of token nodes.
    E[T, C] log emissions; node i uses column col[i]. Predecessors of i: pred[pstart[i]:pstart[i+1]] (-1 = start).
    Each node has an emitting state and a following blank state. fill[i] >= 0 marks a filler node: one looping state."""
    T, N = E.shape[0], col.shape[0]
    A = np.full(N, NEG); B = np.full(N, NEG); S = 0.0
    nA = np.empty(N); nB = np.empty(N)
    bA = np.zeros((T, N), np.int32); bB = np.zeros((T, N), np.int8)
    for t in range(T):
        bl = blank[t]
        for i in range(N):
            e = E[t, col[i]]
            best = A[i]; arg = -1                       # stay
            for k in range(pstart[i], pstart[i + 1]):
                p = pred[k]; c = pcost[k]
                if p < 0:
                    if S + c > best: best = S + c; arg = k * 2 + 0x40000000
                else:
                    if B[p] + c > best: best = B[p] + c; arg = k * 2 + 1
                    if skip_same[k] == 0 and A[p] + c > best: best = A[p] + c; arg = k * 2
            nA[i] = best + e if best > NEG / 2 else NEG
            bA[t, i] = arg
            if fill[i] >= 0:
                nB[i] = NEG; bB[t, i] = 0
            elif A[i] > B[i]: nB[i] = A[i] + bl; bB[t, i] = 1
            else: nB[i] = B[i] + bl if B[i] > NEG / 2 else NEG; bB[t, i] = 0
        S = S + bl
        A[:] = nA; B[:] = nB
    best = NEG; node = -1; inb = False
    for i in range(N):
        if is_end[i]:
            if A[i] + endcost[i] > best: best = A[i] + endcost[i]; node = i; inb = False
            if B[i] + endcost[i] > best: best = B[i] + endcost[i]; node = i; inb = True
    path = np.full(T, -1, np.int32)
    if node < 0: return path, NEG
    t = T - 1
    while t >= 0 and node >= 0:
        if inb:
            if bB[t, node] == 1: inb = False
            t -= 1; continue
        path[t] = node; arg = bA[t, node]; t -= 1
        if arg == -1: continue
        if arg >= 0x40000000: break
        k = arg // 2; inb = (arg % 2) == 1; node = pred[k]
    return path, best


class Graph:
    def __init__(self):
        self.col, self.preds, self.fill, self.info = [], [], [], []

    def add(self, col, preds, info=None, fill=False):
        """preds: [(node, cost)]"""
        self.col.append(col); self.preds.append(preds); self.fill.append(0 if fill else -1); self.info.append(info)
        return len(self.col) - 1

    def chain(self, toks, preds, opt_cost=-2.5):
        """toks: [(col, info, optional)]. Returns exit list."""
        cur = list(preds)
        for col, info, opt in toks:
            i = self.add(col, cur, info)
            cur = [(i, 0.0)] + ([(p, c + (opt if isinstance(opt, float) else opt_cost)) for p, c in cur] if opt else [])
        return cur

    def run(self, E, blank, ends):
        N = len(self.col)
        pstart = np.zeros(N + 1, np.int64); pred, pc, same = [], [], []
        for i, ps in enumerate(self.preds):
            for p, c in ps:
                pred.append(p); pc.append(c); same.append(1 if p >= 0 and self.col[p] == self.col[i] and self.fill[p] < 0 and self.fill[i] < 0 else 0)
            pstart[i + 1] = len(pred)
        is_end = np.zeros(N, np.bool_); ec = np.zeros(N)
        for p, c in ends:
            if p >= 0: is_end[p] = True; ec[p] = c
        return _viterbi(np.ascontiguousarray(E, np.float64), np.ascontiguousarray(blank, np.float64), np.array(self.col, np.int64), pstart,
                        np.array(pred, np.int64), np.array(pc, np.float64), np.array(same, np.int8), is_end, ec, np.array(self.fill, np.int64))


def spans(path):
    """[(node, f0, f1)] in order."""
    out = []
    for t, n in enumerate(path):
        if n < 0: continue
        if out and out[-1][0] == n and out[-1][2] == t: out[-1][2] = t + 1
        else: out.append([int(n), t, t + 1])
    return out


# ------------------------------------------------------------------ phoneme alignment
_C = {}
def _conf(loose):
    if loose not in _C: _C[loose] = confusion(loose)
    return _C[loose]


def word_units(pron):
    """-> [(unit, [arpa phones], optional cost or 0)]"""
    out, i = [], 0
    us = [unit(p) for p in pron]
    while i < len(us):
        u = us[i]; nx = us[i + 1] if i + 1 < len(us) else None
        f = FUSED.get((u, nx))
        if f and not (nx == 'R' and i + 2 < len(us) and us[i + 2] in VOW and u != 'AA'):
            out.append((f, [pron[i], pron[i + 1]], 0)); i += 2; continue
        opt = 0
        if u in ('T', 'D') and 0 < i and (i == len(us) - 1 or nx not in VOW) and us[i - 1] not in VOW: opt = -3.0
        elif u == 'HH' and i == 0 and len(us) <= 4 and pron[-1] != 'AH1': opt = -4.0 if any(p.endswith('0') for p in pron) else 0
        elif u == 'AX' and 0 < i < len(us) - 1 and len(us) > 4: opt = -4.0
        elif u == 'R' and i > 0 and us[i - 1] in VOW: opt = -3.0
        out.append((u, [pron[i]], opt)); i += 1
    return out


def emissions(P):
    """Columns: strict units, loose units, filler."""
    n = len(UNITS) + 1
    Q = P.astype(np.float64).copy(); Q[:, 0] = 0
    strict = np.log(Q @ _conf(False).T + 1e-6); loose = np.log(Q @ _conf(True).T + 1e-6)
    strict = np.maximum(strict, -9); loose = np.maximum(loose, -6)
    top = np.log(P.max(1) + 1e-6)
    fill = (top - 1.2)[:, None]
    blank = np.log(P[:, 0] + 1e-4)
    # a stretch left to the audio: cheaper than a poor fit, dearer than a good one
    span = np.where(P[:, 1:].max(1) > 0.3, np.log(P[:, 1:].max(1) + 1e-6) - 0.9, blank - 0.02)[:, None]
    return np.concatenate([strict, loose, fill, span], 1), blank, 2 * n


def align_phones(P, words, filler=True, cue_at=()):
    """words: text.Word list. -> dict(toks=[(word, unit, [phones], f0, f1, score)], fills=[(f0, f1)], spans=[(first word, end word, f0, f1)], conf)
    Runs of words marked `free` take whatever audio lies between their neighbours."""
    E, blank, F = emissions(P); n = len(UNITS) + 1
    G = Graph()

    def gap(cur, cost):
        if not filler: return cur
        f = G.add(F, [(p, c + cost) for p, c in cur], None, True)
        return cur + [(f, 0.0)]
    cur = [(-1, 0.0)] if words and getattr(words[0], 'free', False) else gap([(-1, 0.0)], -3.0 if 0 in cue_at else -7.0)
    for wi, w in enumerate(words):
        if getattr(w, 'free', False):
            if wi == 0 or not words[wi - 1].free:
                j = wi
                while j < len(words) and words[j].free: j += 1
                cur = [(G.add(F + 1, cur, ('free', wi, j), True), 0.0)]
            continue
        off = 0 if w.known else n
        outs, seen = [], set()
        for k, pr in enumerate(w.prons):
            key = tuple(unit(p) for p in pr)
            if key in seen or not pr: continue
            seen.add(key)
            toks = [[U[u] + off, (wi, u, ph), (o if w.known else (o or -3.5))] for u, ph, o in word_units(pr) if u in U]
            if not toks: continue
            if all(t[2] for t in toks):
                j = next((j for j, t in enumerate(toks) if t[1][1] in VOW), 0); toks[j][2] = 0
            outs += G.chain(toks, [(p, c - (0.7 if k else 0)) for p, c in cur])
        best = {}
        for p, c in outs:
            if p not in best or c > best[p]: best[p] = c
        cur = sorted(best.items(), key=lambda x: -x[1])[:6] or cur
        last = wi == len(words) - 1
        if not last and getattr(words[wi + 1], 'free', False): pass
        elif wi + 1 in cue_at: cur = gap(cur, -3.0)
        elif last: cur = gap(cur, -7.0)
        elif w.brk: cur = gap(cur, -9.0)
    if not G.col: return dict(toks=[], fills=[], conf=0.0)
    path, score = G.run(E, blank, cur)
    if score <= NEG / 2: return dict(toks=[], fills=[], conf=0.0)
    toks, fills, free = [], [], []
    for node, a, b in spans(path):
        info = G.info[node]
        if info is None: fills.append((a, b)); continue
        if info[0] == 'free': free.append((info[1], info[2], a, b)); continue
        c = G.col[node] % n
        toks.append((*info, a, b, float(np.exp(E[a:b, c]).max())))
    return dict(toks=toks, fills=fills, spans=free, conf=confidence(P, toks, words, free))


def confidence(P, toks, words, free=()):
    """Agreement between the free phone recognition and the aligned transcript, 0..1."""
    if not toks: return 0.0
    heard = [h for h in free_phones(P) if not any(a <= h[1] < b for _, _, a, b in free)]
    sc = np.array([t[5] for t in toks]); kn = np.array([words[t[0]].known for t in toks])
    s = sc[kn] if kn.sum() >= 3 else np.minimum(1, sc * 1.5)
    mean = float(np.mean(np.minimum(1, s * 1.6)))
    cover = min(1.0, len(toks) / max(1, len(heard)))
    return float(np.clip(mean * (0.4 + 0.6 * cover), 0, 1))


def free_phones(P):
    """Greedy recognition -> [(unit, f0, f1, p)]."""
    ids = P.argmax(1); out = []
    for t, i in enumerate(ids):
        if i == 0: continue
        if out and out[-1][0] == UNITS[i - 1] and out[-1][2] == t: out[-1][2] = t + 1; out[-1][3] = max(out[-1][3], float(P[t, i]))
        else: out.append([UNITS[i - 1], t, t + 1, float(P[t, i])])
    return [tuple(o) for o in out]


UNFUSE = {'AAR': ['AA1', 'R'], 'AOR': ['AO1', 'R'], 'EHR': ['EH1', 'R'], 'IHR': ['IH1', 'R'], 'UHR': ['UH1', 'R'], 'AXL': ['AH0', 'L'], 'AYER': ['AY1', 'ER0'], 'DX': ['D'], 'AX': ['AH0']}
def unfuse(u): return UNFUSE.get(u) or [u + '1' if u in VOW else u]


# ------------------------------------------------------------------ character alignment (faster, coarser)
CH_OF = {'B': 'b', 'CH': 'ct', 'D': 'd', 'DH': 't', 'F': 'fp', 'G': 'g', 'HH': 'hw', 'JH': 'jgd', 'K': 'kcqx', 'L': 'l', 'M': 'm', 'N': 'nk', 'NG': 'n', 'P': 'p', 'R': 'rw',
         'S': 'scx', 'SH': 'stc', 'T': 't', 'TH': 't', 'V': 'vf', 'W': 'wou', 'Y': 'yuie', 'Z': 'zsx', 'ZH': 'sgz'}


def letters_for(word, pron):
    """Assign each phone a letter index by a small monotonic alignment."""
    w = [c for c in word]; n, m = len(pron), len(w)
    if not m: return [0] * n
    def fit(p, c):
        b = p.rstrip('012')
        if b in VOW: return 0 if c in 'aeiouy' else 2
        return 0 if c in CH_OF.get(b, '') else 1.5
    INF = 1e9; D = np.full((n + 1, m + 1), INF); D[0, 0] = 0; bk = {}
    for j in range(1, m + 1): D[0, j] = D[0, j - 1] + 1; bk[0, j] = (0, j - 1)
    for i in range(1, n + 1):
        D[i, 0] = D[i - 1, 0] + 2; bk[i, 0] = (i - 1, 0)
        for j in range(1, m + 1):
            opts = ((D[i - 1, j - 1] + fit(pron[i - 1], w[j - 1]), (i - 1, j - 1)), (D[i, j - 1] + 0.8, (i, j - 1)), (D[i - 1, j] + 1.6, (i - 1, j)))
            D[i, j], bk[i, j] = min(opts)
    pos = [None] * n; i, j = n, m
    while i > 0 or j > 0:
        pi, pj = bk[i, j]
        if pi == i - 1: pos[pi] = min(m - 1, pj if pj < j else max(0, j - 1))
        i, j = pi, pj
    return pos


def align_chars(P, labels, words):
    lab = {c: i for i, c in enumerate(labels)}
    E = np.maximum(np.log(P.astype(np.float64) + 1e-6), -10); blank = np.log(P[:, 0] + 1e-4)
    G = Graph(); cur = [(-1, 0.0)]; spell = []
    for wi, w in enumerate(words):
        s = ''.join(c for c in w.w.upper() if c in lab and c != '|') or 'A'
        spell.append(s.lower())
        cur = G.chain([(lab[c], (wi, ci), 0) for ci, c in enumerate(s)], cur)
        if wi < len(words) - 1: cur = G.chain([(lab['|'], None, -1.0)], cur)
    if not G.col: return dict(toks=[], fills=[], conf=0.0)
    path, score = G.run(E, blank, cur)
    if score <= NEG / 2: return dict(toks=[], fills=[], conf=0.0)
    at = {}; sc = []
    for node, a, b in spans(path):
        if G.info[node] is None: continue
        at[G.info[node]] = (a, b); sc.append(float(P[a:b, G.col[node]].max()))
    toks = []
    for wi, w in enumerate(words):
        pr = w.prons[0]; pos = letters_for(spell[wi], pr); last = -1
        fr = [at.get((wi, c), (max(last, 0), max(last, 0) + 1))[0] for c in pos]
        # phones sharing a letter are spread toward the next distinct one
        i = 0
        while i < len(pr):
            j = i
            while j + 1 < len(pr) and fr[j + 1] <= fr[i]: j += 1
            nxt = fr[j + 1] if j + 1 < len(pr) else fr[i] + 2 * (j - i + 1)
            for k in range(i, j + 1):
                f = fr[i] + (nxt - fr[i]) * (k - i) / (j - i + 1)
                toks.append((wi, unit(pr[k]), [pr[k]], f, f + 1, 0.7))
            i = j + 1
    heard = int(((P.argmax(1)[1:] != P.argmax(1)[:-1]) & (P.argmax(1)[1:] != 0)).sum())
    conf = float(np.clip(np.mean(np.minimum(1, np.array(sc) * 1.6)) * (0.4 + 0.6 * min(1, len(sc) / max(1, heard * 0.85))), 0, 1)) if sc else 0.0
    return dict(toks=toks, fills=[], conf=conf)
