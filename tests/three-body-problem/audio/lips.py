"""Mouth shapes for a recorded line, 25 a second. Each byte holds a shape in its top three bits and how open
the mouth is in the low five. Shapes come from the spelling of each word, laid over the span in which the
speech recogniser heard that word; openness and hiss come from the sound itself. Read by js/acting.js."""
import re
import numpy as np

HZ = 25
REST, AA, EE, OO, UU, FF, MM, SS = range(8)
VOWELS = (AA, EE, OO, UU)

RULES = [(r'tion|sion', [SS, EE]), (r'ough', [OO]), (r'igh', [AA, EE]), (r'oo|ew|ue|ui', [UU]), (r'ou|ow', [AA, UU]),
         (r'ee|ea|ie|ey', [EE]), (r'oi|oy', [OO, EE]), (r'oa|aw|au|o', [OO]), (r'ai|ay', [EE]), (r'a', [AA]), (r'u', [AA]),
         (r'(?<=[a-z])y\b', [EE]), (r'i|e|y', [EE]), (r'qu', [UU]), (r'w', [UU]), (r'ph|[fv]', [FF]), (r'mb\b|[mbp]', [MM]),
         (r'sh|ch|[szjc]', [SS]), (r'r', [UU]), (r'[a-z]', [None])]
RULE = re.compile('|'.join(f'({p})' for p, _ in RULES))


def spell(word):
    """[(shape or None, weight)] for a written word."""
    w = re.sub(r'[^a-z]', '', word.lower())
    if len(w) > 3 and w.endswith('e') and w[-2] not in 'aeioul': w = w[:-1]  # silent final e
    out = []
    for m in RULE.finditer(w):
        for s in RULES[m.lastindex - 1][1]:
            if out and out[-1][0] == s: continue
            out.append((s, 2.0 if s in VOWELS and m.group() not in ('w', 'r', 'qu') else 1.0))
    return out or [(EE, 1.0)]


def track(x, sr, text, words=()):
    """x: mono samples. words: [(word, start seconds)] in the same timeline."""
    hop = sr // HZ; n = max(1, -(-len(x) // hop))
    p = np.pad(np.asarray(x, float), (hop, hop * 2)); win = np.hanning(hop * 2)
    fr = np.stack([p[i * hop + hop // 2:i * hop + hop // 2 + 2 * hop] * win for i in range(n)])
    S = np.abs(np.fft.rfft(fr, axis=1)) ** 2; fq = np.fft.rfftfreq(2 * hop, 1 / sr)
    band = lambda a, b: S[:, (fq >= a) & (fq < b)].sum(1) + 1e-10
    lo, mid, hi, sib = band(150, 500), band(500, 1300), band(1300, 3500), band(3500, 9000)
    e = 10 * np.log10(lo + mid + hi); top = np.percentile(e, 95)
    v = np.clip((e - (top - 26)) / 26, 0, 1) ** 1.3
    v *= 0.65 + 0.35 * np.clip(mid / (lo + mid) * 2.5, 0, 1)  # open vowels carry more in the middle band
    o = np.zeros(n); s = 0.0
    for i in range(n): s += (v[i] - s) * (0.8 if v[i] > s else 0.55); o[i] = s
    o = np.minimum(1, o / max(0.5, np.percentile(o, 97)))
    hiss = (sib > (lo + mid + hi) * 1.5) & (10 * np.log10(sib) > top - 24)
    act = (o > 0.1) | hiss
    # where each word lies
    if words:
        spans = []
        for k, (w, t0) in enumerate(words):
            sh = spell(w); L = sum(q for _, q in sh)
            t1 = words[k + 1][1] if k + 1 < len(words) else n / HZ
            t1 = min(max(t1, t0 + 0.08), t0 + 0.15 + 0.09 * L)
            spans.append((sh, max(0, t0 - 0.03), t1))
    else:
        spans = [([q for w in text.split() for q in spell(w)], 0, n / HZ)]
    shape = np.full(n, -1)
    for sh, t0, t1 in spans:
        idx = [i for i in range(int(t0 * HZ), min(n, int(np.ceil(t1 * HZ)))) if act[i] or (0 < i < n - 1 and act[i - 1] and act[i + 1])]
        if not idx or not sh: continue
        cum = np.cumsum([q for _, q in sh]); cum = cum / cum[-1]
        for j, i in enumerate(idx):
            a, b = j / len(idx), (j + 1) / len(idx)
            hit = [sh[k][0] for k in range(len(sh)) if cum[k] > a and (cum[k - 1] if k else 0) < b]
            # closures are brief but the most visible, so they win their frame
            pick = next((q for q in (MM, FF) if q in hit), None)
            if pick is None: pick = sh[min(len(sh) - 1, int(np.searchsorted(cum, (a + b) / 2)))][0]
            if pick is not None: shape[i] = pick
    # other consonants take the shape of the vowel coming next
    nxt = -1; filled = shape.copy()
    for i in range(n - 1, -1, -1):
        if shape[i] in VOWELS: nxt = shape[i]
        elif shape[i] < 0: filled[i] = nxt
        if not act[i] and i and not act[i - 1]: nxt = -1
    out = np.zeros(n, np.uint8); prev = EE
    for i in range(n):
        if not act[i]: continue
        q = filled[i] if filled[i] >= 0 else prev
        if hiss[i] and q not in (FF, MM) and o[i] < 0.5: q = SS
        if q in VOWELS: prev = q
        k = {MM: 0.1, FF: 0.4, SS: 0.45, UU: 0.75, EE: 0.85}.get(q, 1.0)
        out[i] = (int(q) << 5) | int(round(np.clip(max(o[i], 0.25) * k, 0, 1) * 31))
    return out.tobytes()
