"""Forced alignment of phonemes to recorded speech.

A wav2vec 2.0 phoneme recogniser (facebook/wav2vec2-lv-60-espeak-cv-ft, Apache 2.0) scores every
20 ms frame; a Viterbi search finds the best path through the phones of the script, choosing
between alternative pronunciations on the way.
"""
import hashlib, json, os
import numpy as np
from lexicon import HOME, VOWELS, base

STEP = 0.02  # seconds per frame
PAD, KEEP = 0.2, 12

# ARPAbet -> recogniser labels that count as that phone. The cast has many accents, so each set is generous.
IPA = {
    'AA': 'ɑː ɑ a aː ɒ ɔ ɑːɹ ä ɑ̃ a. a.ː ɑ: ɐɐ', 'AE': 'æ a ɛ æː ɛː ä', 'AH': 'ʌ ə ɐ ɜ ɐ̃ ɵ', 'AX': 'ə ɐ ᵻ ɪ ʌ ɜ ɨ əl ɚ ɵ', 'AO': 'ɔ ɔː ɑː ɑ ɒ o oː ɔːɹ oːɹ ɔ̃',
    'AW': 'aʊ au æ a ɑu5', 'AY': 'aɪ ai aɪə aɪɚ æi a aː', 'EH': 'ɛ e eː ɛː ɛɹ eə e̞ ɛ̃ æ', 'ER': 'ɚ ɜː ɜ ə ər ɹ ɐ', 'EY': 'eɪ e eː ɛɪ əɪ ei5', 'IH': 'ɪ ᵻ i ɨ ɪɹ iə ə',
    'IY': 'iː i ɪ iə iːː ɪː i:', 'OW': 'oʊ əʊ o oː oːɹ ɔ ɵ ou5 o:', 'OY': 'ɔɪ oɪ ɔ', 'UH': 'ʊ u ʉ ʊɹ ʊə ə', 'UW': 'uː u ʉ ʊ ju y yː u: ɯ',
    'B': 'b bː β bʰ', 'CH': 'tʃ tɕ tS tʃʰ tʃʲ', 'D': 'd ɾ ɖ dː ʔ dʒ', 'DH': 'ð d v θ', 'F': 'f ɸ', 'G': 'ɡ ɣ ɟ ɡː', 'HH': 'h x ç ħ', 'JH': 'dʒ dʑ dZ ʒ',
    'K': 'k kʰ c x q kː ʔ', 'L': 'l ɫ əl ɭ ʎ l̩ lː', 'M': 'm', 'N': 'n n̩ ŋ ɲ ɳ', 'NG': 'ŋ n ɴ', 'P': 'p pʰ pː', 'R': 'ɹ r ɾ ɻ ʁ ɚ r̩ ɽ ʋ', 'S': 's s̪ ts', 'SH': 'ʃ ɕ ʂ S',
    'T': 't ɾ ʔ tʰ t̪ ʈ tː tʃ ts', 'TH': 'θ f t s', 'V': 'v ʋ β w f', 'W': 'w ʋ u ʊ', 'Y': 'j i ʝ', 'Z': 'z s', 'ZH': 'ʒ ʑ ʐ dʒ',
}
# The recogniser often writes vowel + r as one label; the r after it gets partial credit.
RHOTIC = 'ɑːɹ ɔːɹ oːɹ ɛɹ ɪɹ ʊɹ aɪɚ'
FAMILIES = ['AA AE AH AW AY', 'AH AX ER', 'AO OW OY AA', 'EH EY AE', 'IH IY AX', 'UH UW OW', 'B P', 'D T DH', 'G K', 'F V TH', 'S Z', 'SH ZH CH JH', 'M N NG', 'L R W', 'Y IY']
CLASSES = list(IPA)
CID = {c: i + 1 for i, c in enumerate(CLASSES)}  # 0 is blank
_model = _table = None


def cls(p): return 'AX' if p == 'AH0' else base(p)


def table():
    global _table
    if _table is None:
        v = json.load(open(f'{HOME}/m/vocab.json'))
        G = np.zeros((len(v), len(CLASSES) + 1), np.float32); G[v['<pad>'], 0] = 1
        for c, s in IPA.items():
            for t in s.split():
                if t in v: G[v[t], CID[c]] = 1
        for t in RHOTIC.split(): G[v[t], CID['R']] = 0.3
        _table = G
    return _table


def model():
    global _model
    if _model is None:
        import torch
        from transformers import Wav2Vec2ForCTC
        torch.set_num_threads(int(os.environ.get('LIPS_THREADS', os.cpu_count() or 4)))
        _model = Wav2Vec2ForCTC.from_pretrained(f'{HOME}/m').eval()
    return _model


def emissions(x):
    """x: 16 kHz mono. -> (frames, len(CLASSES) + 1) probabilities, column 0 blank."""
    key = hashlib.sha1(np.asarray(x, '<f4').tobytes()).hexdigest()[:20]
    f = f'{HOME}/post/{key}.npz'
    if os.path.exists(f):
        z = np.load(f); idx, val = z['i'], z['v'].astype(np.float32)
    else:
        import torch
        m = model(); y = np.asarray(x, np.float32)
        n = max(1, len(x) // 320); z = np.zeros(int(PAD * 16000), np.float32)
        y = np.concatenate([z, (y - y.mean()) / np.sqrt(y.var() + 1e-7), z]).astype(np.float32)
        with torch.inference_mode(): p = m(torch.from_numpy(y)[None]).logits[0].softmax(-1).numpy()
        p = p[np.minimum(np.arange(n) + round(PAD / STEP), len(p) - 1)]
        p[:, 1:4] = 0
        idx = np.argsort(-p[:, 1:], 1)[:, :KEEP] + 1
        idx = np.concatenate([np.zeros((n, 1), int), idx], 1)
        val = np.take_along_axis(p, idx, 1)
        os.makedirs(f'{HOME}/post', exist_ok=True)
        np.savez(f, i=idx.astype(np.int16), v=val.astype(np.float16))
        val = val.astype(np.float16).astype(np.float32)
    return (table()[idx] * val[..., None]).sum(1)


def scores(E):
    """Log scores. A phone also earns some credit from any phone of its family, which carries
    the path through accents, shouts and effects."""
    P = np.clip(E, 0, 1)
    fam = np.zeros_like(P)
    for g in FAMILIES:
        c = [CID[s] for s in g.split()]
        fam[:, c] = np.maximum(fam[:, c], P[:, c].max(1, keepdims=True))
    vow = [CID[c] for c in CLASSES if c in VOWELS or c == 'AX']; con = [i for i in range(1, P.shape[1]) if i not in vow]
    broad = np.zeros_like(P); broad[:, vow] = P[:, vow].max(1, keepdims=True); broad[:, con] = P[:, con].max(1, keepdims=True)
    top = P[:, 1:].max(1, keepdims=True)
    L = np.log(P + 0.25 * fam + 0.06 * broad + 0.01 * top + 1e-5)
    L[:, 0] = np.log(P[:, 0] + 1e-5)
    return L


def viterbi(E, words, alt=0.5):
    """words: [[pron, other pron, ...], ...].
    -> [(word index, phone, frame, confidence 0..1)] or None when the audio is too short."""
    T = len(E); L = scores(E)
    # state 0 leads nowhere, state 1 is the opening silence
    em, own, ph, preds = [0, 0], [-1, -1], ['', ''], [[], [(1, 0.0)]]

    def add(e, w, p, pr):
        em.append(e); own.append(w); ph.append(p); preds.append([(len(em) - 1, 0.0)] + pr); return len(em) - 1

    exits = [(1, 0.0)]
    for wi, alts in enumerate(words):
        nxt = []
        for ai, pron in enumerate(alts):
            prev = [(s, c + (alt if ai else 0.0)) for s, c in exits]
            for p in pron:
                e = CID[cls(p)]
                s = add(e, wi, p, [(q, c) for q, c in prev if em[q] != e])
                prev = [(s, 0.0), (add(0, wi, '', [(s, 0.0)]), 0.0)]
            nxt += prev
        if nxt: exits = nxt
    S = len(em); K = max(len(p) for p in preds)
    src = np.zeros((S, K), np.int32); cost = np.zeros((S, K), np.float32)
    for s, pr in enumerate(preds):
        for k, (q, c) in enumerate(pr): src[s, k] = q; cost[s, k] = c
    em = np.array(em); emx = L[:, em].astype(np.float32); rows = np.arange(S)
    NEG = -1e9
    v = np.full(S, NEG, np.float32); v[1] = 0
    back = np.zeros((T, S), np.int32)
    for t in range(T):
        c = v[src] - cost; a = c.argmax(1)
        back[t] = src[rows, a]; v = c[rows, a] + emx[t]; v[0] = NEG
    s = max(exits, key=lambda e: v[e[0]])[0]
    if v[s] < NEG / 2: return None
    path = [0] * T
    for t in range(T - 1, -1, -1): path[t] = s; s = back[t, s]
    out, t = [], 0
    while t < T:
        s = path[t]; u = t
        while u < T and path[u] == s: u += 1
        if em[s] > 0:
            k = t + int(np.argmax(L[t:u, em[s]]))
            # confidence: how close this phone came to the best guess on its frame
            out.append((own[s], ph[s], k, float(np.exp(L[k, em[s]] - L[k, 1:].max()) * min(1.0, (1 - E[k, 0]) * 2))))
        t = u
    return out
