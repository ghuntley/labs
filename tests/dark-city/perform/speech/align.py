"""Force-aligns the text of every voiced line to its recording, phoneme by phoneme.

  python align.py [emit] [fit] [chapter...]

`emit` runs a phoneme CTC model (facebook/wav2vec2-lv-60-espeak-cv-ft, Apache-2.0) over each clip and
caches what it hears. `fit` finds the likeliest path of the expected phonemes through that and writes
$DC_SPEECH/align.json.
"""
import json, os, re, sys, time
import numpy as np
from numba import njit
from common import WORK, MODELS, SR, manifest, audio
from say import spoken

MODEL = 'facebook/wav2vec2-lv-60-espeak-cv-ft'
HOP = 0.02
PHONES = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split()
PI = {p: i + 1 for i, p in enumerate(PHONES)}  # 0 is the CTC blank
VOWELS = set(PHONES[:15])

# What the model's symbols count as. Several English sounds share a symbol in other accents.
IPA = {
    'AA': 'ɑː ɑ ɑ: a aː ɒ ä ɐ', 'AE': 'æ æː a aː', 'AH': 'ʌ ə ɐ ɜ ɐ̃', 'AO': 'ɔ ɔː ɒ o oː ɑ ɑː', 'AW': 'aʊ au əʊ',
    'AY': 'aɪ ai aɪə aɪɚ', 'EH': 'ɛ ɛː e eə', 'ER': 'ɚ ɜː ɜ ɝ ə', 'EY': 'eɪ ɛɪ e eː', 'IH': 'ɪ ᵻ ɨ i', 'IY': 'iː i i: ɪ',
    'OW': 'oʊ əʊ o oː o:', 'OY': 'ɔɪ oɪ', 'UH': 'ʊ u', 'UW': 'uː u u: ʉ ʊ',
    'B': 'b', 'CH': 'tʃ tS', 'D': 'd ɾ ʔ', 'DH': 'ð', 'F': 'f', 'G': 'ɡ g', 'HH': 'h', 'JH': 'dʒ dZ', 'K': 'k', 'L': 'l ɫ əl l̩',
    'M': 'm', 'N': 'n n̩', 'NG': 'ŋ', 'P': 'p', 'R': 'ɹ r ɻ ɚ', 'S': 's', 'SH': 'ʃ S', 'T': 't ɾ ʔ', 'TH': 'θ', 'V': 'v',
    'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ',
}
# r-coloured vowels: one symbol for a vowel and the R after it
RHOTIC = {'ɑːɹ': 'AA', 'ɔːɹ': 'AO', 'oːɹ': 'OW', 'ɛɹ': 'EH', 'ɪɹ': 'IH', 'ʊɹ': 'UH', 'aɪɚ': 'AY'}
# sounds easily taken for one another
NEAR = [('T', 'D'), ('S', 'Z'), ('K', 'G'), ('P', 'B'), ('F', 'V'), ('TH', 'DH'), ('CH', 'JH'), ('SH', 'ZH'), ('AH', 'IH'), ('AA', 'AO'),
        ('EH', 'AE'), ('IH', 'IY'), ('N', 'NG'), ('AH', 'ER'), ('AA', 'AH'), ('AO', 'OW'), ('UH', 'UW'), ('AH', 'EH'), ('DH', 'D'), ('ER', 'R')]

LEX = {
    'walenski': 'W AH0 L EH1 N S K IY0', 'shryber': 'SH R AY1 B ER0', 'schreber': 'SH R AY1 B ER0', 'husselbeck': 'HH AH1 S AH0 L B EH2 K',
    'aitch': 'EY1 CH', 'automat': 'AO1 T AH0 M AE2 T', 'curdle': 'K ER1 D AH0 L', 'loafing': 'L OW1 F IH0 NG', 'noggin': 'N AA1 G IH0 N',
    'practising': 'P R AE1 K T IH0 S IH0 NG', 'shh': 'SH', 'mm': 'M', 'hmm': 'HH M', 'sh': 'SH',
}
_d = None


def lexicon():
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
        for w, p in LEX.items(): _d[w] = [p.split()]
    return _d


def pronounce(w):
    D = lexicon()
    if w in D: return D[w]
    for suf in ("'s", 's', "'"):
        if w.endswith(suf) and w[:-len(suf)] in D:
            b = D[w[:-len(suf)]][0]
            if suf == "'": return [b]
            return [b + (['IH0', 'Z'] if b[-1] in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH') else ['S'] if b[-1] in ('P', 'T', 'K', 'F', 'TH') else ['Z'])]
    return [guess(w)]


def guess(w):
    """Rough letter-to-sound rules for a word nobody listed."""
    two = dict(sh='SH', ch='CH', th='TH', ph='F', ck='K', ng='NG', ee='IY1', ea='IY1', oo='UW1', ou='AW1', ow='OW1', ai='EY1', ay='EY1', oa='OW1', er='ER0', qu='K W')
    one = dict(a='AE1', b='B', c='K', d='D', e='EH1', f='F', g='G', h='HH', i='IH1', j='JH', k='K', l='L', m='M', n='N', o='AA1', p='P', q='K',
               r='R', s='S', t='T', u='AH1', v='V', w='W', x='K S', y='IY0', z='Z')
    out, i = [], 0
    while i < len(w):
        if w[i:i + 2] in two: out += two[w[i:i + 2]].split(); i += 2; continue
        if w[i] in one and not (w[i] == 'e' and i == len(w) - 1 and i > 2): out += one[w[i]].split()
        i += 1
    return out or ['AH0']


def words(text):
    """[(word, punctuation after it)]"""
    t = spoken(text).replace('’', "'").replace('-', ' ')
    out = []
    for m in re.finditer(r"([A-Za-z']+)([^A-Za-z]*)", t):
        w = m[1].lower().strip("'")
        if not w: continue
        p = m[2].strip()
        out.append((w, '…' if '..' in p else '?' if '?' in p else '!' if '!' in p else '.' if '.' in p else ',' if re.search('[,;:]', p) else ''))
    return out


def emit(rows):
    import torch
    from transformers import Wav2Vec2ForCTC
    torch.set_num_threads(int(os.environ.get('TH', os.cpu_count() or 4)))
    d = os.path.join(MODELS, MODEL.split('/')[1])
    if not os.path.exists(d + '/config.json'):
        from huggingface_hub import snapshot_download
        snapshot_download(MODEL, allow_patterns=['*.json', 'pytorch_model.bin'], local_dir=d)
    V = json.load(open(d + '/vocab.json'))
    M = Wav2Vec2ForCTC.from_pretrained(d).eval()
    blank = V['<pad>']
    # folding matrix from the model's symbols to ours
    F = np.zeros((len(V), len(PHONES) + 1), np.float32)
    F[blank, 0] = 1
    for p, syms in IPA.items():
        for k, s in enumerate(syms.split()):
            if s in V: F[V[s], PI[p]] = max(F[V[s], PI[p]], 1.0 if k < 2 else 0.6)
    for s, p in RHOTIC.items():
        if s in V: F[V[s], PI[p]] = 1; F[V[s], PI['R']] = 0.8
    if 'əl' in V: F[V['əl'], PI['AH']] = 0.6
    for a, b in NEAR:
        for s in IPA[a].split()[:1]:
            if s in V: F[V[s], PI[b]] = max(F[V[s], PI[b]], 0.12)
        for s in IPA[b].split()[:1]:
            if s in V: F[V[s], PI[a]] = max(F[V[s], PI[a]], 0.12)
    os.makedirs(WORK + '/emit', exist_ok=True)
    t0, done = time.time(), 0
    for i, r in enumerate(rows):
        f = f"{WORK}/emit/{r['key']}.npy"
        if os.path.exists(f): continue
        a = audio(r)
        pad = np.zeros(int(0.2 * SR), np.float32)  # a little silence either side steadies the edges
        x = np.concatenate([pad, a, pad]); x = (x - x.mean()) / (x.std() + 1e-7)
        with torch.inference_mode(): lg = M(torch.from_numpy(x.astype(np.float32))[None]).logits[0]
        P = torch.softmax(lg, -1).numpy()
        E = P @ F
        E[:, 1:] += 0.02 * (1 - P[:, blank:blank + 1])  # any sound at all is some evidence
        np.save(f, np.log(np.maximum(E, 1e-6))[10:].astype(np.float16))
        done += len(a) / SR
        if i % 50 == 0: print(f'{i}/{len(rows)} {done:.0f}s of audio in {time.time() - t0:.0f}s', flush=True)


@njit(cache=True)
def viterbi(E, tok, skip):
    """CTC best path. tok: state symbols (blank between). skip[s]: cost of passing over state s, or inf."""
    T, S = E.shape[0], len(tok)
    NEG = -1e30
    D = np.full((T, S), NEG); B = np.zeros((T, S), np.int32)
    D[0, 0] = E[0, tok[0]]
    if S > 1: D[0, 1] = E[0, tok[1]]
    for t in range(1, T):
        for s in range(S):
            best, arg = D[t - 1, s], s
            if s > 0 and D[t - 1, s - 1] > best: best, arg = D[t - 1, s - 1], s - 1
            if s > 1 and tok[s] != 0 and tok[s] != tok[s - 2] and D[t - 1, s - 2] > best: best, arg = D[t - 1, s - 2], s - 2
            if s > 3 and tok[s] != 0 and skip[s - 2] < 1e9 and D[t - 1, s - 4] - skip[s - 2] > best: best, arg = D[t - 1, s - 4] - skip[s - 2], s - 4
            D[t, s] = best + E[t, tok[s]]; B[t, s] = arg
    s = S - 1 if S < 2 or D[T - 1, S - 1] >= D[T - 1, S - 2] else S - 2
    path = np.zeros(T, np.int32)
    for t in range(T - 1, -1, -1):
        path[t] = s; s = B[t, s]
    return path, D[T - 1, S - 1] if S < 2 else max(D[T - 1, S - 1], D[T - 1, S - 2])


def base(p): return p.rstrip('012')


def path_for(E, prons):
    seq = [(wi, p) for wi, pr in enumerate(prons) for p in pr]
    tok = np.zeros(2 * len(seq) + 1, np.int64); skip = np.full(len(tok), np.inf)
    for i, (_, p) in enumerate(seq):
        tok[2 * i + 1] = PI[base(p)]
        # sounds commonly swallowed in running speech may be passed over
        if base(p) in ('T', 'D', 'HH', 'R', 'DH', 'L') or p == 'AH0': skip[2 * i + 1] = 7.0
    path, score = viterbi(E, tok, skip)
    return seq, path, score


def fit_one(r):
    E = np.load(f"{WORK}/emit/{r['key']}.npy").astype(np.float64)
    W = words(r['text'])
    if not W: return None
    cands = [pronounce(w)[:3] for w, _ in W]
    prons = [c[0] for c in cands]
    seq, path, score = path_for(E, prons)
    # try the other pronunciations of words that have them
    tried = 0
    for wi, c in enumerate(cands):
        for alt in c[1:]:
            if tried > 24: break
            tried += 1
            q = prons[:wi] + [alt] + prons[wi + 1:]
            s2, p2, sc2 = path_for(E, q)
            # a shorter reading is not better for being shorter
            if sc2 - 1.5 * max(0, len(seq) - len(s2)) > score + 1.0: prons, seq, path, score = q, s2, p2, sc2
    spans = {}
    for t, s in enumerate(path):
        if s % 2: spans.setdefault(s // 2, [t, t])[1] = t
    free = E.max(1)
    ph = []
    for i, (wi, p) in enumerate(seq):
        if i in spans:
            a, b = spans[i]
            conf = float(np.exp(E[a:b + 1, PI[base(p)]] - np.maximum(E[a:b + 1, 1:].max(1), E[a:b + 1, PI[base(p)]])).max())
            ph.append([wi, p, a * HOP, (b + 1) * HOP, round(conf, 2)])
        else: ph.append([wi, p, None, None, 0.0])
    # swallowed sounds sit between their neighbours
    for i, x in enumerate(ph):
        if x[2] is None:
            t = ph[i - 1][3] if i else 0.0
            x[2] = x[3] = t
    loss = float((free.sum() - score) / max(1, len(seq)))
    return dict(key=r['key'], words=W, ph=ph, loss=round(loss, 3), conf=round(float(np.mean([x[4] for x in ph])), 3))


def fit(rows):
    f = WORK + '/align.json'
    out = json.load(open(f)) if os.path.exists(f) else {}
    for r in rows:
        if os.path.exists(f"{WORK}/emit/{r['key']}.npy"):
            a = fit_one(r)
            if a: out[r['key']] = a
    json.dump(out, open(f, 'w'))
    L = sorted(out.values(), key=lambda a: -a['loss']); by = {r['key']: r for r in manifest()}
    print(len(out), 'aligned; median loss', np.median([a['loss'] for a in L]), 'median conf', np.median([a['conf'] for a in L]))
    for a in L[:25]:
        r = by[a['key']]; print(f"{a['loss']:.2f} {a['conf']:.2f} {r['id']} {r['speaker']} {r['mood']} {r['fx']} | {r['text'][:70]}")


if __name__ == '__main__':
    args = sys.argv[1:]; steps = [a for a in args if a in ('emit', 'fit')] or ['emit', 'fit']; chs = [a for a in args if a not in steps]
    rows = [r for r in manifest() if not chs or set(chs) & set(r['chs'])]
    if 'emit' in steps: emit(rows)
    if 'fit' in steps: fit(rows)
