"""From aligned spikes to timed segments, prominence and performance events."""
import numpy as np
from . import align as A

# Relative share of the gap before and after each unit's spike, fitted against forced alignments of read speech.
SHARE = {'AA': (15, 89), 'AE': (21, 79), 'AH': (11, 62), 'AX': (12, 37), 'AO': (34, 69), 'AW': (16, 106), 'AY': (14, 80), 'EH': (14, 58), 'ER': (4, 70), 'EY': (8, 75), 'IH': (16, 42), 'IY': (8, 52), 'OW': (13, 57), 'OY': (24, 139), 'UH': (10, 53), 'UW': (7, 60), 'B': (35, 19), 'CH': (33, 134), 'D': (21, 34), 'DH': (24, 37), 'F': (35, 62), 'G': (33, 35), 'HH': (31, 144), 'JH': (28, 83), 'K': (35, 68), 'L': (26, 60), 'M': (30, 35), 'N': (23, 32), 'NG': (42, 46), 'P': (38, 149), 'R': (21, 345), 'S': (19, 69), 'SH': (26, 87), 'T': (26, 61), 'TH': (30, 58), 'V': (30, 37), 'W': (29, 119), 'Y': (26, 200), 'Z': (17, 41), 'ZH': (20, 17), 'AAR': (22, 90), 'AOR': (20, 165), 'EHR': (25, 86), 'IHR': (27, 92), 'UHR': (18, 119), 'AXL': (90, 48), 'AYER': (18, 113), 'DX': (25, 150)}
CHAR_SHARE = [(2.0, 0.8), (1.0, 1.1), (1.1, 1.1), (0.9, 1.2), (1.1, 1.3)]
STOP = {'P', 'B', 'T', 'D', 'K', 'G', 'DX'}; AFF = {'CH', 'JH'}; NAS = {'M', 'N', 'NG'}; LIQ = {'L', 'R', 'W', 'Y'}
FRIC = {'F', 'V', 'TH', 'DH', 'S', 'Z', 'SH', 'ZH', 'HH'}
SIB = {'S', 'Z', 'SH', 'ZH', 'CH', 'JH'}
DIPH = {'AY': ('AA', 'IH'), 'AW': ('AA', 'UH'), 'EY': ('EH', 'IY'), 'OW': ('AO', 'UH'), 'OY': ('AO', 'IH')}


def group(u):
    return 'V' if u in A.VOW else 'S' if u in STOP else 'A' if u in AFF else 'N' if u in NAS else 'L' if u in LIQ else 'F'


# typical and longest reach (s) before the first spike and after the last spike of a phrase
ONSET = {'V': (0.07, 0.16), 'S': (0.07, 0.09), 'A': (0.07, 0.10), 'N': (0.08, 0.16), 'L': (0.06, 0.12), 'F': (0.07, 0.18)}
OFFSET = {'V': (0.16, 0.6), 'S': (0.06, 0.12), 'A': (0.12, 0.25), 'N': (0.10, 0.25), 'L': (0.12, 0.3), 'F': (0.12, 0.3)}


class Seg:
    __slots__ = ('c', 't0', 't1', 'w', 'lex', 'amp', 'prom', 'first', 'f0', 'score', 'glide')
    def __init__(self, c, t0, t1, w=-1, lex=0, score=1.0):
        self.c, self.t0, self.t1, self.w, self.lex, self.score = c, t0, t1, w, lex, score
        self.amp = 0.0; self.prom = 0; self.first = False; self.f0 = None; self.glide = False
    def __repr__(self): return f'{self.c}[{self.t0:.2f}-{self.t1:.2f}]'


def _active(F):
    """Frames carrying speech sound, a little stricter than F.speech."""
    return (F.e > max(F.top - 26, F.thr)) | (F.hi > max(F.htop - 18, F.top - 40))


def _reach(act, t, direction, limit, typical, slack=3):
    """Walk from t while sound continues."""
    n = len(act); i = int(round(t * 100)); i = min(n - 1, max(0, i)); k = i; miss = 0; last = i
    steps = int(limit * 100)
    for _ in range(steps):
        k += direction
        if k < 0 or k >= n: break
        if act[k]: last = k; miss = 0
        else:
            miss += 1
            if miss > slack: break
    return abs(last - i) / 100


def _silent_run(act, a, b):
    i, j = int(a * 100), int(b * 100)
    best = run = 0; end = i
    for k in range(max(0, i), min(len(act), j)):
        run = run + 1 if not act[k] else 0
        if run > best: best, end = run, k
    return best / 100, (end - best + 1) / 100


def segment(toks, F, words, kind='phoneme', sung=False):
    """toks from align -> [Seg] without gaps filled."""
    if not toks: return []
    act = _active(F)
    sp = [t[3] * A.STEP for t in toks]
    def share(u):
        if kind == 'char': return CHAR_SHARE['VSNLF'.index(group(u).replace('A', 'S'))]
        return SHARE.get(u, (25, 60))
    n = len(toks); t0 = [0.0] * n; t1 = [0.0] * n

    def onset(i, floor):
        g = group(toks[i][1]); typ, lim = ONSET[g]
        r = typ if g in 'SA' else max(0.03, min(lim, _reach(act, sp[i], -1, lim, typ) + 0.01))
        return max(floor, sp[i] - r, 0.0)

    def offset(i, ceil):
        g = group(toks[i][1]); typ, lim = OFFSET[g]
        if sung and g in 'VNL': lim = 2.5
        r = _reach(act, sp[i], 1, lim, typ, 4)
        r = max(0.04, min(lim, r)) if g != 'S' else max(0.04, min(lim, r + 0.02))
        return min(ceil, sp[i] + r, F.dur)

    t0[0] = onset(0, 0.0)
    for i in range(n - 1):
        a, b = toks[i], toks[i + 1]; d = sp[i + 1] - sp[i]
        edge = a[0] != b[0]
        brk = words[a[0]].brk if edge and 0 <= a[0] < len(words) else 0
        pause = False
        if d > 0.16 and (edge or d > 0.5):
            run, _ = _silent_run(act, sp[i] + 0.03, sp[i + 1] - (0.06 if group(b[1]) in 'SA' else 0.02))
            pause = run >= (0.07 if brk else 0.12) or (edge and d > (0.55 if not sung else 3.0) and (brk or d > 0.8))
        if pause:
            t1[i] = offset(i, sp[i + 1] - 0.08); t0[i + 1] = onset(i + 1, t1[i] + 0.02)
            if t0[i + 1] - t1[i] < 0.05: t1[i] = t0[i + 1] = (t1[i] + t0[i + 1]) / 2
        else:
            post, pre = share(a[1])[1], share(b[1])[0]
            m = sp[i] + d * post / (post + pre) + (0.014 if kind == 'char' else 0)
            # consonants do not stretch without limit inside a phrase
            ga, gb = group(a[1]), group(b[1])
            if ga != 'V' and gb == 'V' and m - sp[i] > 0.16: m = sp[i] + 0.16
            if gb != 'V' and ga == 'V' and sp[i + 1] - m > 0.14: m = sp[i + 1] - 0.14
            t1[i] = t0[i + 1] = m
    t1[-1] = max(offset(n - 1, F.dur), min(F.dur, sp[-1] + 0.03))

    segs = []
    for i, (w, u, ph, _, _, sc) in enumerate(toks):
        parts = []
        for p in ph:
            b = p.rstrip('012'); lex = int(p[-1]) if p[-1].isdigit() else 0
            if b in DIPH:
                x, y = DIPH[b]; parts += [(x, lex, 0.6), (y, -1, 0.4)]
            elif b == 'AH' and lex == 0: parts.append(('AX', 0, 1.0))
            else: parts.append((b, lex, 1.0 if b in A.VOW or len(ph) == 1 else 0.6))
        tot = sum(p[2] for p in parts); c = t0[i]
        if len(parts) > 1 and t1[i] - t0[i] > 0.25:       # keep offglides inside the sounding part of a long vowel
            e_ = F.span(F.mid, t0[i], t1[i]); live = np.where(e_ > e_.max() - 15)[0]
            if len(live) and (i == n - 1 or t0[i + 1] > t1[i]): t1[i] = max(t0[i] + 0.2, min(t1[i], t0[i] + (live[-1] + 4) / 100))
        for b, lex, wt in parts:
            e = c + (t1[i] - t0[i]) * wt / tot
            sg = Seg(b, c, e, w, max(lex, 0), sc); sg.glide = lex < 0; segs.append(sg); c = e
    seen = set()
    for s in segs:
        if s.w >= 0 and s.w not in seen: s.first = True; seen.add(s.w)
    return segs


VOWELS = {'AA', 'AE', 'AH', 'AX', 'EH', 'IH', 'IY', 'AO', 'UH', 'UW', 'ER'}
# mean duration (s) used to normalise lengthening and to lay out text without audio
DUR = {'AA': .11, 'AE': .11, 'AH': .08, 'AX': .055, 'EH': .09, 'IH': .07, 'IY': .09, 'AO': .11, 'UH': .07, 'UW': .09, 'ER': .09,
       'P': .09, 'B': .065, 'T': .07, 'D': .055, 'K': .085, 'G': .07, 'CH': .12, 'JH': .09, 'F': .1, 'V': .06, 'TH': .09, 'DH': .045, 'S': .1, 'Z': .075,
       'SH': .11, 'ZH': .08, 'HH': .065, 'M': .075, 'N': .06, 'NG': .075, 'L': .065, 'R': .065, 'W': .06, 'Y': .06}


def runs(mask, min_len=1, join=0):
    """[(i, j)] of True runs."""
    m = np.concatenate([[0], mask.astype(np.int8), [0]]); d = np.diff(m)
    r = list(zip(np.where(d == 1)[0], np.where(d == -1)[0])); out = []
    for i, j in r:
        if out and i - out[-1][1] <= join: out[-1][1] = j
        else: out.append([i, j])
    return [(i, j) for i, j in out if j - i >= min_len]


def nuclei(F, i, j):
    """Syllable-like peaks of loudness in frames [i, j)."""
    from scipy.ndimage import gaussian_filter1d
    from scipy.signal import find_peaks
    e = gaussian_filter1d(F.mid[i:j].astype(float), 2.0)
    if len(e) < 5: return []
    pk, _ = find_peaks(np.concatenate([[e.min() - 10], e, [e.min() - 10]]), distance=9, prominence=4)
    return [i + p - 1 for p in pk]


def guess_vowel(F, i, j, ref=None):
    """Rough vowel class from band balance."""
    i = max(0, i); j = max(i + 1, min(len(F.e), j))
    lo, f1, f2 = (float(np.mean(a[i:j])) for a in (F.lo, F.f1, F.f2))
    o, f = f1 - lo, f2 - lo
    ro, rf = ref or (-4.0, -14.0)
    o -= ro; f -= rf
    if o > 3: return 'AA' if f > -3 else 'AO'
    if f > 4: return 'IY' if o < -3 else 'EH'
    if f < -5: return 'UW' if o < -2 else 'AO'
    return 'AH' if o > -2 else 'AX'


def band_ref(F):
    m = F.mid > F.mtop - 15
    if m.sum() < 5: return None
    return float(np.median(F.f1[m] - F.lo[m])), float(np.median(F.f2[m] - F.lo[m]))


def acoustic_segs(F, i=0, j=None, ref=None, kind=None):
    """Segments from sound alone for frames [i, j)."""
    j = len(F.e) if j is None else j
    out = []
    if j - i < 4: return out
    act = _active(F)[i:j] & ((F.mid[i:j] > F.mtop - 28) | (F.hi[i:j] > F.htop - 18))
    for a, b in runs(act, 6, 6):
        a += i; b += i
        if kind in ('breath', 'sigh', 'gasp', 'other'):
            out.append(Seg(kind, a / 100, b / 100)); continue
        pk = [p for p in nuclei(F, a, b) if F.mid[p] > F.mtop - 24]
        if kind in ('laugh', 'sob'):
            cuts = [a] + [(p + q) // 2 for p, q in zip(pk, pk[1:])] + [b]
            for c0, c1 in zip(cuts, cuts[1:]):
                if c1 - c0 >= 4: out.append(Seg(kind, c0 / 100, c1 / 100))
            continue
        if not pk:
            if b - a >= 8: out.append(Seg('S' if F.hi[a:b].mean() > F.mid[a:b].mean() else 'AX', a / 100, b / 100))
            continue
        cuts = [a] + [p + int(np.argmin(F.mid[p:q + 1])) for p, q in zip(pk, pk[1:])] + [b]
        for k, p in enumerate(pk):
            c0, c1 = cuts[k], cuts[k + 1]
            v0, v1 = max(c0, p - 7), min(c1, p + 9)
            if v0 - c0 >= 3:
                sib = F.hi[c0:v0].mean() - F.mid[c0:v0].mean() > -3
                dip = F.mid[c0:v0].min() < F.mid[p] - 18
                out.append(Seg('S' if sib else 'B' if dip and k > 0 and (k % 3 == 1) else 'D', c0 / 100, v0 / 100))
            else: v0 = c0
            s = Seg(guess_vowel(F, p - 3, p + 4, ref), v0 / 100, (v1 if c1 - v1 >= 4 else c1) / 100, -1, 1); s.first = True; out.append(s)
            if c1 - v1 >= 4: out.append(Seg('S' if F.hi[v1:c1].mean() > F.mid[v1:c1].mean() else 'N', v1 / 100, c1 / 100))
    return out


def is_laugh(F, i, j):
    pk = nuclei(F, i, j)
    if len(pk) < 3: return False
    d = np.diff(pk) / 100
    return 0.12 < d.mean() < 0.32 and d.std() < 0.07


def fill_gaps(segs, F, words, cues, flags, free=None):
    """Give sound the transcript does not cover a shape: laughter, breaths, sighs, ad-libs."""
    edges = []
    prev_t, prev_w = 0.0, -1
    for s in segs + [None]:
        t = s.t0 if s else F.dur
        if t - prev_t > 0.12: edges.append((prev_t, t, prev_w, s.w if s else len(words)))
        if s: prev_t, prev_w = s.t1, s.w
    ref = band_ref(F); extra = []
    for a, b, wa, wb in edges:
        cue = next((k for wi, k in cues if wa < wi <= wb or (wi == wb)), None)
        i, j = int(a * 100) + 3, int(b * 100) - 3
        if j - i < 10: continue
        loud = (F.mid[i:j] > F.mtop - 20)
        voiced = F.voiced[i:j].mean() if j > i else 0
        heard = [h for h in (free or []) if a + 0.05 < h[1] * A.STEP < b - 0.05 and h[3] > 0.5]
        if cue:
            got = acoustic_segs(F, i, j, ref, cue)
            if not got and cue in ('gasp', 'sigh', 'breath'):
                got = [Seg(cue, a + 0.03, min(b - 0.03, a + 0.4))] if b - a > 0.25 else []
            extra += got; continue
        if loud.sum() < 15:
            # an audible in-breath before a phrase
            nz = (F.e[i:j] > F.top - 42) & (F.hi[i:j] > F.top - 55)
            rr = runs(nz, 15, 3)
            if rr and wb < len(words):
                r0, r1 = rr[-1]
                if (j - i) - r1 < 25 and r1 - r0 < 70: extra.append(Seg('breath', (i + r0) / 100, (i + r1) / 100))
            continue
        cons = len([h for h in heard if h[0] not in A.VOW and h[0] != 'HH'])
        if 'laugh' in flags or ('cry' not in flags and cons < 2 and j - i > 45 and is_laugh(F, i, j)):
            extra += acoustic_segs(F, i, j, ref, 'laugh'); continue
        if 'cry' in flags: extra += acoustic_segs(F, i, j, ref, 'sob'); continue
        if len(heard) >= 3:
            toks = [(-1, u, A.unfuse(u), f0, f1, p) for u, f0, f1, p in heard]
            got = segment(toks, F, [])
            for g in got: g.t0 = max(g.t0, a); g.t1 = min(g.t1, b)
            extra += [g for g in got if g.t1 - g.t0 > 0.01]; continue
        if voiced > 0.3 or loud.sum() > 25:
            extra += acoustic_segs(F, i, j, ref, 'other' if loud.sum() < 30 and not heard else None)
    return sorted(segs + extra, key=lambda s: s.t0)


def text_segs(words, dur=None, rate=1.0):
    """Lay words out in time without audio."""
    segs, t = [], 0.08
    for wi, w in enumerate(words):
        first = True
        for p in w.prons[0]:
            b = p.rstrip('012'); lex = int(p[-1]) if p[-1].isdigit() else 0
            parts = [(DIPH[b][0], lex, 1.0), (DIPH[b][1], -1, 0.7)] if b in DIPH else [('AX' if b == 'AH' and lex == 0 else b, lex, 1.0)]
            for c, l, k in parts:
                d = DUR.get(c, .07) * k * rate * (1.25 if l == 1 and not w.func else 1.0) * (0.85 if w.func else 1.0)
                s = Seg(c, t, t + d, wi, max(l, 0)); s.glide = l < 0; s.first = first; first = False; segs.append(s); t += d
        if w.brk:
            if segs: segs[-1].t1 += 0.05; t += 0.05
            t += {1: 0.18, 2: 0.38, 3: 0.5}[w.brk]
    total = t
    if dur and total > 0:
        k = dur / total
        for s in segs: s.t0 *= k; s.t1 *= k
        total = dur
    return segs, total


def warp_to_speech(segs, total, F):
    """Spread a text layout over the voiced parts of a clip (fallback when alignment fails)."""
    act = F.mid > F.mtop - 25
    idx = np.where(act)[0]
    if len(idx) < 10 or not segs: return segs
    # compress layout pauses, then map cumulative layout time onto cumulative active time
    lay, c = [], 0.0
    for s in segs: d = s.t1 - s.t0; lay.append((c, c + d)); c += d
    cum = np.cumsum(act) / max(1, act.sum())
    tt = np.arange(len(act)) / 100
    for s, (a, b) in zip(segs, lay):
        s.t0 = float(np.interp(a / c, cum[idx], tt[idx])); s.t1 = max(s.t0 + 0.02, float(np.interp(b / c, cum[idx], tt[idx])))
    for p, q in zip(segs, segs[1:]):
        if q.t0 - p.t1 < 0.12: p.t1 = q.t0
        elif q.t0 < p.t1: p.t1 = q.t0
    return segs


def measure(segs, F):
    """Loudness and pitch of every segment. Long vowels are divided so the jaw can follow them."""
    if F is None:
        for s in segs: s.amp = (0.75 if s.lex == 1 else 0.55) if s.c in VOWELS else 0.4
        return segs
    out = []
    for s in segs:
        d = s.t1 - s.t0
        if d > 0.32 and (s.c in VOWELS or s.c in ('laugh', 'sob', 'other', 'sigh', 'M', 'N')):
            k = int(d / 0.16)
            for j in range(k):
                q = Seg(s.c, s.t0 + d * j / k, s.t0 + d * (j + 1) / k, s.w, s.lex if j == 0 else 0, s.score)
                q.first = s.first and j == 0; q.glide = s.glide or j > 0; out.append(q)
        else: out.append(s)
    segs[:] = out
    lv = lambda s: float(np.percentile(F.span(F.mid, s.t0, s.t1), 75))
    V = [lv(s) for s in segs if s.c in VOWELS]
    top = float(np.percentile(V, 90)) if len(V) >= 4 else F.mtop - 2
    top = max(top, F.mtop - 8)
    for s in segs:
        if s.c in SIB or s.c in ('F', 'TH'):
            v = float(np.percentile(F.span(F.hi, s.t0, s.t1), 80)); s.amp = float(np.clip((v - (F.htop - 24)) / 24, 0, 1)) * 0.8
        else:
            s.amp = float(np.clip((lv(s) - (top - 20)) / 21, 0, 1))
        f = F.span(F.f0, s.t0, s.t1); f = f[f > 0]
        s.f0 = float(12 * np.log2(np.percentile(f, 75) / 100)) if len(f) >= 2 else None
    return segs


def phrases(segs, words, gap=0.22):
    """[(i, j)] index ranges of segments between pauses."""
    out, a = [], None
    for i, s in enumerate(segs):
        if s.c == 'breath':
            if a is not None: out.append((a, i)); a = None
            continue
        if a is None: a = i; continue
        p = segs[i - 1]; g = s.t0 - p.t1
        brk = words[p.w].brk if 0 <= p.w < len(words) and p.w != s.w else 0
        if g > gap or (brk >= 2 and g > 0.08): out.append((a, i)); a = i
    if a is not None: out.append((a, len(segs)))
    return out


def prominence(segs, words, F):
    """Score each syllable nucleus and mark the accented ones. Returns [(t, strength)]."""
    f0s = [s.f0 for s in segs if s.f0 is not None and s.c in VOWELS]
    med = float(np.median(f0s)) if f0s else 0; sd = max(1.5, float(np.std(f0s))) if f0s else 2
    beats = []
    for a, b in phrases(segs, words):
        nuc = [i for i in range(a, b) if segs[i].c in VOWELS and not segs[i].glide]
        if not nuc: continue
        amps = np.array([segs[i].amp for i in nuc]); am, asd = amps.mean(), max(0.08, amps.std())
        score = {}
        for n, i in enumerate(nuc):
            s = segs[i]; w = words[s.w] if 0 <= s.w < len(words) else None
            j = i + 1; diph = False; amp = s.amp; f0 = s.f0
            while j < b and segs[j].glide:
                diph |= segs[j].c != s.c; amp = max(amp, segs[j].amp)
                if segs[j].f0 is not None: f0 = max(f0 if f0 is not None else -99, segs[j].f0)
                j += 1
            d = segs[j - 1].t1 - s.t0
            exp = DUR[s.c] * (1.6 if diph else 1) * (1.4 if n == len(nuc) - 1 else 1)
            sc = {0: -0.6, 1: 0.5, 2: 0.0}[min(2, s.lex)]
            if w is not None:
                if w.func: sc -= 0.9
                if w.caps: sc += 1.5
                if w.excl: sc += 0.3
            if F is not None:
                sc += 0.6 * np.clip((amp - am) / asd, -2, 2) + 0.6 * np.clip(np.log(max(d, 0.02) / exp) / 0.4, -2, 2)
                if f0 is not None: sc += 0.7 * np.clip((f0 - med) / sd, -2, 2.5)
            score[i] = float(sc)
            s.prom = 1 if s.lex >= 1 and not (w is not None and w.func) else 0
        # pick accents greedily, at most one per word and spaced out
        span = segs[b - 1].t1 - segs[a].t0
        want = max(1, int(round(span / 1.1))) if span > 0.25 else 0
        chosen = []
        for i in sorted(nuc, key=lambda i: -score[i]):
            if len(chosen) >= want: break
            if chosen and score[i] < 0.6: break
            if score[i] < -0.5: break
            s = segs[i]
            if any(abs(s.t0 - segs[c].t0) < 0.45 or (s.w >= 0 and s.w == segs[c].w) for c in chosen): continue
            chosen.append(i)
        for i in chosen:
            s = segs[i]; k = float(np.clip(0.45 + 0.18 * score[i], 0.3, 1.0))
            s.prom = 3 if k > 0.75 else 2
            j = i + 1
            while j < len(segs) and segs[j].glide: segs[j].prom = s.prom - 1; j += 1
            beats.append((s.t0 + min(0.05, (s.t1 - s.t0) / 2), k))
    return sorted(beats)


YES = {'yes', 'yeah', 'yep', 'aye', 'sure', 'exactly', 'indeed', 'absolutely', 'right', 'agreed', 'certainly', 'definitely', 'okay', 'of'}
NO = {'no', 'nope', 'never', 'nah', 'nothing', 'neither', 'impossible'}
WH = {'what', 'why', 'how', 'where', 'who', 'when', 'which', 'whose', 'whom'}


def events(segs, words, beats, F):
    ev = [(t, 'beat', k) for t, k in beats]
    ph = phrases(segs, words)
    for n, (a, b) in enumerate(ph):
        t0, t1 = segs[a].t0, segs[b - 1].t1
        ev.append((t0, 'phrase', min(1, (t1 - t0) / 4)))
        ws = []
        for s in segs[a:b]:
            if 0 <= s.w < len(words) and (not ws or ws[-1] != s.w): ws.append(s.w)
        last = words[ws[-1]] if ws else None
        q = bool(last and last.q)
        if q:
            # rising for yes/no questions, falling for most wh- questions
            k = ws[-1]
            while k > 0 and words[k - 1].sent == last.sent: k -= 1
            head = [words[i].w for i in range(k, min(k + 3, len(words)))]
            rise = not any(h.split("'")[0] in WH for h in head)
            if F is not None:
                f = [s.f0 for s in segs[a:b] if s.f0 is not None]
                if len(f) >= 3: rise = (f[-1] - np.median(f[:-1]) > 1.0) or (rise and f[-1] - np.median(f[:-1]) > -1.5)
            ev.append((max(t0, t1 - 0.5), 'question', 1.0 if rise else 0.4))
        ev.append((t1, 'end', 1.0 if (last is None or last.brk >= 2 or n == len(ph) - 1) else 0.5))
        if last and last.brk == 3 and n < len(ph) - 1: ev.append((t1, 'think', 0.6))
        if n + 1 < len(ph):
            g = segs[ph[n + 1][0]].t0 - t1
            if g > 0.7 and not (last and last.brk == 3): ev.append((t1 + 0.1, 'think', min(1, g / 1.5)))
        if ws:
            w0 = words[ws[0]]
            short = len(ws) <= 4 or w0.brk
            if w0.w in NO and (short or w0.w == 'never'): ev.append((t0, 'shake', 0.8 if w0.excl else 0.6))
            elif w0.w in YES and short and (w0.w != 'of' or (len(ws) > 1 and words[ws[1]].w == 'course')) and not w0.q: ev.append((t0, 'nod', 0.6))
            txt = ' '.join(words[i].w for i in ws[:5])
            if any(p in txt for p in ("i don't know", 'who knows', 'i guess', 'whatever', 'i dunno', 'beats me', 'no idea')): ev.append((t0 + 0.1, 'shrug', 0.6))
    return ev
