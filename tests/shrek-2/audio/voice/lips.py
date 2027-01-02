"""Builds lip sync tracks from the finished voices.

  bash lips.sh [chapter ...]            (or: python lips.py [--lines DIR] [chapter ...])

Reads games/shrek-2/assets/audio/voice/<chapter>.ogg and the script, aligns phonemes to every line
(lexicon.py, align.py) and writes <chapter>.json, which games/shrek-2/audio/lips.js plays:

  [loudness, legacy shapes, word starts, words, phones, beats, reach]

loudness       one character per 40 ms from ALPHABET, 0..31
legacy shapes  run lengths over the same frames, 'M3A4E2', in the seven shapes A E I O U M F
word starts    centiseconds; words are separated by spaces
phones         sound classes with lengths in centiseconds, '_8M6A12s7'; '_' rests, upper case is firm
beats          flat [centiseconds, strength 0..100, ...] of the stressed syllables
reach          how widely this delivery moves the mouth, in percent
"""
import difflib, json, os, re, subprocess, sys, tempfile
import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit'), os.path.dirname(HERE)]
import align, codec, direct, lexicon
from lexicon import base, stress, vowel, norm, DIPH
from speak import speak, SAY

ROOT = os.path.normpath(os.path.join(HERE, '../../../..'))
GAME = f'{ROOT}/games/shrek-2'
SR, HZ = 16000, 25
ALPHABET = '0123456789abcdefghijklmnopqrstuv'

# ARPAbet -> sound class of lips.js. Diphthongs glide through two.
SOUND = dict(AA='a', AE='c', AH='u', AX='x', AO='o', EH='e', ER='r', IH='j', IY='i', UH='q', UW='v', AW='av', AY='ai', EY='ei', OW='ov', OY='oi',
             M='m', B='m', P='m', F='f', V='f', L='l', S='s', Z='s', T='d', D='d', N='d', K='k', G='k', NG='k', SH='h', ZH='h', CH='h', JH='h', TH='t', DH='t', Y='y', R='g', W='w', HH='n')
VOWELS = 'acuexijoqvr'
# class -> legacy shape; the rest borrow the vowel beside them
OLD = dict(a='A', c='A', u='A', e='E', x='E', i='I', j='I', o='O', q='U', v='U', r='E', m='M', f='F', h='U', w='U')
STOPS, FRIC = {'P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH'}, {'F', 'V', 'S', 'Z', 'SH', 'ZH', 'TH', 'DH', 'HH'}
LEAST = dict(m=0.06, f=0.06, w=0.05, h=0.06, t=0.06, l=0.05, g=0.05, s=0.05)  # shortest showing of the telling consonants

# How widely the mouth moves in each mood, and under each manner in the direction.
REACH = dict(shouting=1.2, furious=1.15, panicked=1.12, excited=1.1, triumphant=1.1, grandiose=1.1, singing=1.1, surprised=1.08, desperate=1.08, angry=1.06, commanding=1.06,
             urgent=1.05, cheerful=1.04, awed=1.03, joking=1.03, sly=0.95, flirty=0.95, menacing=0.92, embarrassed=0.92, tender=0.9, calm=0.92, cold=0.88, sad=0.86, weary=0.85,
             grieving=0.85, bored=0.82, whisper=0.68)
MANNER = dict(whisper=0.72, soft=0.9, teeth=0.75, mouthful=0.85, shout=1.12, loud=1.08)

def lead(p):
    """How far a sound begins before the recogniser marks it."""
    b = base(p); return 0.05 if b in STOPS else 0.03 if vowel(p) else 0.04 if b in FRIC else 0.035


def manner(p):
    b = base(p)
    return 'V' if vowel(p) else 'hiss' if b in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH', 'F', 'TH') else 'stop' if b in STOPS else ''


class Edges:
    """Finds where a vowel meets an obstruent from the sound itself, every 5 ms."""
    LO, HI = signal.butter(4, [250, 1200], 'band', fs=SR, output='sos'), signal.butter(4, 3000, 'high', fs=SR, output='sos')

    def __init__(s, x):
        x = np.pad(x, (0, 400))
        s.lo = uniform_filter1d(frames(signal.sosfiltfilt(s.LO, x), 80), 3)
        s.tilt = uniform_filter1d(frames(signal.sosfiltfilt(s.HI, x), 80), 3) - s.lo

    def find(s, a, b, t0, t1, guess):
        """Boundary between phones a and b marked at t0 and t1, or `guess` when the sound is unclear."""
        ka, kb = manner(a), manner(b)
        if not ka or not kb or (ka == 'V') != (kb == 'V'): return guess
        c = kb if ka == 'V' else ka
        sig = s.tilt if c == 'hiss' else s.lo
        i0, i1 = max(int(t0 * 200), int((guess - 0.07) * 200)), min(len(sig), int(min(t1 + 0.06, guess + 0.07) * 200))
        if i1 - i0 < 10: return guess
        seg = sig[i0:i1] if (c == 'hiss') == (ka == 'V') else -sig[i0:i1]
        cs = np.cumsum(seg); n = len(seg); k = np.arange(3, n - 3)
        d = (cs[-1] - cs[k]) / (n - 1 - k) - cs[k] / (k + 1)
        at = (i0 + k + 1) / 200
        j = int(np.argmax(d - 60 * np.abs(at - guess)))
        return float(0.25 * guess + 0.75 * at[j]) if d[j] > 9 else guess


def usual(p):
    b = base(p); return (0.16 if b in DIPH else 0.12 if stress(p) else 0.07) if vowel(p) else 0.1 if b in FRIC else 0.07


def longest(p):
    b = base(p)
    return (0.8 if b in DIPH else 0.65 if stress(p) else 0.4) if vowel(p) else 0.35 if b in FRIC or b in ('M', 'N', 'NG', 'L') else 0.18


# ------------------------------------------------------------------ script
class Word:
    def __init__(s, text):
        s.text = text; s.show = text.strip('"“”(),;:¡¿'); s.w = norm(text).strip("'")
        s.stop = bool(re.search(r'[.!?,;:…]["”\')]*$', text)); s.bang = '!' in text; s.ask = '?' in text
        s.drawn = lexicon.drawn(text); s.marked = 0.0


def tokens(text):
    out = []
    for t in re.split(r'\s+|(—|–|--)|/|(?<=\.\.\.)|(?<=…)', text):
        if not t: continue
        if norm(t).strip("'"): out.append(Word(t))
        elif out and re.search(r'[.!?…—–-]', t): out[-1].stop = True
    return out


def joined(text): return tuple(p for q in re.split(r'[\s-]+', text) if norm(q).strip("'") for p in lexicon.say(norm(q))[0])


def prons(part):
    """Alternatives for one written part, including how the cast was told to say it."""
    w = norm(part); alts = list(lexicon.say(w))
    bare = re.sub(r'^[^\w]+|[^\w.]+$', '', part)
    if re.fullmatch(r'(?:[A-Za-z]\.){2,}', bare) and bare not in SAY: return [joined(' '.join(c for c in bare if c.isalpha()))]
    for k in (bare, bare.rstrip('.')):
        if k in SAY:
            r = joined(SAY[k])
            if r and re.fullmatch(r'sh+', w): alts = [r]
            elif r and r not in alts: alts.insert(0 if w.strip("'") not in lexicon.load() else 1, r)
            break
    return [a for a in alts if a][:4]


def script(line):
    """-> (display words, [(display index, alternatives)], manners asked for in the direction)"""
    W = tokens(line['text'])
    S = tokens(line['say']) if line.get('say') else W
    if S is W: owner = list(range(len(W)))
    else:
        owner = [min(len(W) - 1, int(i * len(W) / max(1, len(S)))) for i in range(len(S))]
        for a, b, n in difflib.SequenceMatcher(None, [w.w for w in W], [w.w for w in S], autojunk=False).get_matching_blocks():
            for k in range(n): owner[b + k] = a + k
        for i in range(1, len(owner)): owner[i] = max(owner[i], owner[i - 1])
    units = []
    for i, w in enumerate(S):
        parts = [p for p in re.split(r'-+', w.text) if norm(p).strip("'")]
        got = [prons(p) for p in parts]
        last = norm(parts[-1]).strip("'") if parts else ''
        for k in range(len(parts) - 1):  # a stutter repeats the opening of the word
            a = norm(parts[k]).strip("'")
            if len(a) <= 2 and last.startswith(a) and len(last) > len(a) and got[-1]:
                full = got[-1][0]; n = next((j for j, p in enumerate(full) if vowel(p)), 0)
                got[k] = [tuple(p[:-1] + '0' if vowel(p) else p for p in full[:n + 1])]
        if re.fullmatch(r'h[ai]+yah', w.w): got = [[('HH', 'IY1')], [('Y', 'AA1')]]
        units += [(owner[i], g) for g in got if g]
    # emphasis the writer asked for
    said = speak(line.get('say') or line['text']); P = direct.parse(line, said)
    sw = [norm(t).strip("'") for t in said.split()]
    for spans, k in ((P['emph'], 1.0), (P['slow'], 0.6)):
        for a, b in spans:
            i0 = len(said[:a].split()); n = max(1, len(said[a:b].split()))
            for j in range(i0, min(len(sw), i0 + n)):
                cands = [i for i, w in enumerate(W) if w.w == sw[j] or sw[j] in [norm(p).strip("'") for p in w.text.split('-')]]
                if cands: W[min(cands, key=lambda i: abs(i / len(W) - j / len(sw)))].marked = k
    return W, units, P['mods']


# ------------------------------------------------------------------ listening
def frames(x, hop=160):
    n = max(1, len(x) // hop); x = np.pad(x, (0, max(0, n * hop - len(x))))
    return 10 * np.log10((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10)


def band(x, lo, hi): return signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)


def pitch(x):
    """Semitones above the line's median every 10 ms, nan where unvoiced."""
    import parselmouth
    n = max(1, len(x) // 160); out = np.full(n, np.nan)
    if len(x) < SR * 0.15: return out
    p = parselmouth.Sound(x.astype(np.float64), SR).to_pitch_ac(time_step=0.01, pitch_floor=65, pitch_ceiling=700)
    f = p.selected_array['frequency']; i = np.clip((p.xs() * 100).astype(int), 0, n - 1); ok = f > 0
    if ok.sum() >= 5: out[i[ok]] = 12 * np.log2(f[ok] / np.median(f[ok]))
    return out


def runs(mask):
    d = np.diff(np.concatenate([[0], np.asarray(mask, np.int8), [0]]))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


# ------------------------------------------------------------------ timing
def repair(path):
    """Phones the recogniser barely heard are respaced between the ones it did."""
    t = np.array([k * align.STEP for _, _, k, _ in path]); c = np.array([q for *_, q in path])
    sure = np.where(c > 0.25)[0]
    for a, b in zip(sure, sure[1:]):
        if b - a < 2: continue
        wt = np.array([usual(path[i][1]) for i in range(a, b)])
        if t[b] - t[a] > wt.sum() * 3: continue
        even = t[a] + (t[b] - t[a]) * np.cumsum(wt)[:-1] / wt.sum()
        k = np.clip(c[a + 1:b] / 0.25, 0, 1) * 0.5
        t[a + 1:b] = k * t[a + 1:b] + (1 - k) * even
    return t


def rescue(path, voiced):
    """Unheard sounds at either end of a line (a hum, a cry) belong in the unclaimed stretch of voice there."""
    path = list(path); n = len(path)
    sure = [i for i, q in enumerate(path) if q[3] > 0.4]
    if not sure: return path
    R = [(a / 100, b / 100) for a, b in runs(uniform_filter1d(voiced.astype(float), 7) > 0.5) if b - a >= 8]

    def lay(idx, a, b):
        wt = np.cumsum([0] + [usual(path[i][1]) for i in idx]); wt = wt / wt[-1]
        for k, i in enumerate(idx): path[i] = (*path[i][:2], (a + lead(path[i][1]) + (b - a) * wt[k]) / align.STEP, 0.3)
    i = sure[0]
    while i > 0 and path[i - 1][0] == path[sure[0]][0]: i -= 1
    if i > 0:
        edge = path[sure[0]][2] * align.STEP - 0.1 * (sure[0] - i + 1)
        free = [r for r in R if r[1] < edge - 0.05]
        if free and path[0][2] * align.STEP > free[-1][1]: lay(range(i), free[-1][0], free[-1][1])
    j = sure[-1]
    while j < n - 1 and path[j + 1][0] == path[sure[-1]][0]: j += 1
    if j < n - 1:
        edge = path[sure[-1]][2] * align.STEP + 0.12 * (j - sure[-1] + 1)
        free = [r for r in R if r[0] > edge + 0.05]
        if free and path[-1][2] * align.STEP < free[0][0]: lay(range(j + 1, n), free[0][0], free[0][1])
    return path


def spread(units, voiced, dur):
    """Fallback: lay the phones evenly over the voiced stretches."""
    seq = [(u, p) for u, (_, alts) in enumerate(units) for p in alts[0]]
    on = np.where(voiced)[0] / 100
    if not len(on): on = np.arange(0, max(dur, 0.02), 0.01)
    wt = np.cumsum([0] + [usual(p) for _, p in seq]); wt = wt / wt[-1]
    at = lambda f: float(on[min(len(on) - 1, int(f * len(on)))])
    return [(u, p, at(wt[i]), max(at(wt[i]) + 0.02, at(wt[i + 1]))) for i, (u, p) in enumerate(seq)]


def segment(path, units, W, voiced, audible, dur, held, edges):
    """-> [(unit, phone, start, end)]"""
    t = repair(path); P = [p for _, p, _, _ in path]; U = [u for u, *_ in path]; n = len(P)
    on = np.array([max(0.0, t[i] - lead(P[i])) for i in range(n)])
    for i in range(1, n):
        if t[i] - t[i - 1] < 0.6: on[i] = edges.find(P[i - 1], P[i], t[i - 1], t[i], on[i])
        on[i] = max(on[i], on[i - 1] + 0.02)
    F = lambda s: int(np.clip(round(s * 100), 0, len(voiced)))
    long = lambda i: held or W[units[U[i]][0]].drawn
    cap = lambda i: longest(P[i]) * (5 if long(i) else 1)
    last = lambda i: cap(i) if vowel(P[i]) or long(i) else min(cap(i), 0.3 if base(P[i]) == 'M' else 0.2)  # before a pause

    def back(i, floor):
        """Where phone i begins after a pause, following the sound backwards."""
        b = base(P[i])
        if b in STOPS: return max(floor, on[i])
        most = (0.6 if long(i) else 0.25) if vowel(P[i]) else (0.6 if long(i) else 0.16) if b in ('M', 'N', 'S', 'SH', 'F', 'Z', 'HH') else 0.1
        lim = F(max(floor, t[i] - most)); k = F(t[i])
        while k > lim and voiced[max(0, k - 3):k].any(): k -= 1
        return max(floor, min(on[i], k / 100))

    def forth(i, ceil):
        lim = F(min(ceil, on[i] + last(i))); k = F(t[i])
        while k < lim and voiced[k:k + 4].any(): k += 1
        return min(ceil, max(t[i] + 0.05, k / 100))

    start, end = on.copy(), np.zeros(n)
    start[0] = back(0, 0.0)
    for i in range(n - 1):
        edge = U[i] != U[i + 1]; a, b = F(t[i]), F(on[i + 1])
        least = 18 if not edge else 6 if W[units[U[i]][0]].stop else 9 if base(P[i + 1]) in STOPS else 7
        quiet = [r for r in runs(~audible[a:b]) if r[1] - r[0] >= least] if b > a else []
        if quiet:
            q0, q1 = max(quiet, key=lambda r: r[1] - r[0])
            end[i] = min(on[i + 1], max(t[i] + 0.04, min((a + q0) / 100, on[i] + last(i))))
            start[i + 1] = back(i + 1, max(end[i], min(on[i + 1], (a + q1) / 100)))
        elif on[i + 1] - on[i] > cap(i) + 0.2:
            end[i] = on[i] + cap(i); start[i + 1] = back(i + 1, end[i])
        else: end[i] = on[i + 1]
    end[n - 1] = forth(n - 1, dur)
    # A glide or liquid drawn out before its vowel hands the extra time to the vowel.
    for i in range(n - 1):
        if base(P[i]) in ('W', 'Y', 'R', 'L', 'HH') and vowel(P[i + 1]) and U[i] == U[i + 1] and end[i] - start[i] > 0.11 and end[i] == start[i + 1]:
            end[i] = start[i + 1] = start[i] + 0.11
    return [(U[i], P[i], float(start[i]), float(max(end[i], start[i] + 0.02))) for i in range(n)]


# ------------------------------------------------------------------ emphasis
def prominence(seg, units, W, loud, f0):
    """-> {segment index: (score, phrase)} for every vowel, from spelling stress, word class, loudness, pitch and length."""
    V = [i for i, s in enumerate(seg) if vowel(s[1])]
    if not V: return {}
    wid = lambda i: units[seg[i][0]][0]

    def cut(a, i):
        k = min(len(a) - 1, int(seg[i][2] * 100)); return a[k:max(k + 2, int(seg[i][3] * 100))]
    L = np.array([cut(loud, i).max() for i in V])
    D = np.array([np.log((seg[i][3] - seg[i][2] + 0.03) / usual(seg[i][1])) for i in V])
    H, M = [], []
    for i in V:
        f = cut(f0, i); f = f[np.isfinite(f)]
        H.append(np.percentile(f, 85) if len(f) > 1 else np.nan); M.append(np.ptp(f) if len(f) > 2 else 0.0)
    H, M = np.array(H), np.array(M)

    def z(v, s):
        if np.isfinite(v).sum() < 2: return np.zeros(len(v))
        return np.nan_to_num(np.clip((v - np.nanmean(v)) / max(s, np.nanstd(v)), -2, 2))
    zL, zD, zH, zM = z(L, 3.0), z(D, 0.35), z(H, 2.0), z(M, 1.5)
    # The last heavy word of each phrase carries its main beat.
    nuclear, phrase, last, ph = {}, {}, None, 0
    for k, i in enumerate(V):
        w = W[wid(i)]; phrase[i] = ph
        if stress(seg[i][1]) == 1 and (w.w not in lexicon.LIGHT or w.w in lexicon.STRONG or w.marked): last = i
        nxt = V[k + 1] if k + 1 < len(V) else None
        if nxt is None or (wid(nxt) != wid(i) and (w.stop or seg[nxt][2] - seg[i][3] > 0.3)):
            if last is not None: nuclear[last] = 0.35 + (0.2 if w.bang or w.ask else 0)
            last = None; ph += 1
    main = {}
    for i in V:
        u = seg[i][0]; r = {1: 3, 2: 2, 0: 1}[stress(seg[i][1])]
        if u not in main or r > main[u][0]: main[u] = (r, i)
    out = {}
    for k, i in enumerate(V):
        w, st = W[wid(i)], stress(seg[i][1])
        kind = 1.0 if w.marked or len(W) == 1 or w.w in lexicon.STRONG else 0.65 if w.w in lexicon.MID else 0.3 if w.w in lexicon.LIGHT else 1.0
        heard = 0.28 * zL[k] + 0.3 * zH[k] + 0.18 * zD[k] + 0.1 * zM[k]
        s = {1: 1.0, 2: 0.45, 0: 0.0}[st] * kind + heard * (0.5 + 0.5 * kind) + nuclear.get(i, 0)
        if main[seg[i][0]][1] == i: s += 1.2 * w.marked + (0.4 if w.drawn else 0) + (0.35 if w.w in lexicon.STRONG else 0)
        out[i] = (float(s), phrase[i])
    return out


def beats(seg, prom, line):
    """Stressed syllables. Strength is mostly relative within the line; performers scale it by mood themselves."""
    live = 0.5 + 0.5 * REACH.get(line.get('mood'), 1.0) * (0.85 + 0.25 * float(line.get('power', 0.6)))
    if not prom: return []
    # Every phrase gets its strongest syllable; long phrases get more, and no long stretch goes without one.
    order = sorted(prom, key=lambda i: -prom[i][0]); chosen, tops = [], {}
    best = min(prom[order[0]][0], 2.6)
    at = lambda i: seg[i][2] + min(0.06, (seg[i][3] - seg[i][2]) * 0.4)
    clear = lambda t, d: all(abs(t - c) >= d for c, _ in chosen)

    def add(i, k=1.0):
        s = prom[i][0]
        rel = 0.4 + 0.58 * (0.5 * np.clip((s - 0.6) / 1.8, 0, 1) + 0.5 * np.clip(1 - (best - s) / 1.4, 0, 1)) if len(prom) > 2 else 0.9
        chosen.append((at(i), float(np.clip(rel * k * live, 0.2, 1.0))))
    for i in order:
        s, ph = prom[i]
        if ph in tops: continue
        tops[ph] = min(s, 2.4)
        if (s > 0.5 or not chosen) and clear(at(i), 0.36): add(i)
    for i in order:
        s, ph = prom[i]
        if s > 1.0 and s > tops[ph] - 1.3 and clear(at(i), 0.5): add(i, 0.85)
    for i in order:
        if prom[i][0] > 0.3 and clear(at(i), 0.9): add(i, 0.75)
    return sorted(chosen)


def reach(line, mods):
    r = REACH.get(line.get('mood'), 1.0) * (0.88 + 0.2 * float(line.get('power', 0.6)))
    for m in mods: r *= MANNER.get(m, 1.0)
    return int(round(100 * np.clip(r, 0.6, 1.25)))


# ------------------------------------------------------------------ tracks
def sounds(seg, prom, units, W):
    """-> [[class, start, end, firm]]"""
    out = []
    for i, (u, p, a, b) in enumerate(seg):
        c = SOUND[align.cls(p)]
        if vowel(p):
            firm = prom.get(i, (0, 0))[0] > 0.7 or (stress(p) == 1 and W[units[u][0]].w not in lexicon.LIGHT)
            if c == 'x' and firm: c = 'u'
        else: firm = not (base(p) in ('T', 'D', 'DH', 'N', 'HH') and b - a < 0.05)
        if len(c) == 2 and b - a < 0.09: out.append([c[0], a, b, firm])
        elif len(c) == 2:
            m = a + (b - a) * 0.55
            out += [[c[0], a, m, firm], [c[1], m, b, firm]]
        elif out and out[-1][0] == c and a - out[-1][2] < 0.03 and not vowel(p): out[-1][2] = b; out[-1][3] = out[-1][3] or firm
        else: out.append([c, a, b, firm])
    spare = lambda s: max(0, (s[2] - s[1]) - LEAST.get(s[0], 0.05)) * 0.6
    for i, s in enumerate(out):
        need = LEAST.get(s[0], 0) - (s[2] - s[1])
        if need <= 0: continue
        prev = out[i - 1] if i else None; nxt = out[i + 1] if i + 1 < len(out) else None
        r0 = max(0, s[1] - prev[2]) + spare(prev) if prev else s[1]
        r1 = max(0, nxt[1] - s[2]) + spare(nxt) if nxt else need
        if prev and prev[0] == 'm' and s[0] != 'm': r0 = max(0, s[1] - prev[2])  # lips part before the next shape
        g0 = min(r0, need * (0.7 if s[0] == 'm' else 0.5)); g1 = min(r1, need - g0); g0 = min(r0, need - g1)
        s[1] -= g0; s[2] += g1
        if prev: prev[2] = min(prev[2], s[1])
        if nxt: nxt[1] = max(nxt[1], s[2])
    return out


def envelope(x):
    """Loudness 0..1 every 40 ms, with the contrast between syllables brought out."""
    y = band(x, 200, 3000); h = SR // HZ; n = max(1, int(np.ceil(len(x) / h)))
    e = 10 * np.log10((np.pad(y, (0, n * h - len(y))).reshape(n, h) ** 2).mean(1) + 1e-10)
    v = np.clip((e - (np.percentile(e, 95) - 28)) / 28, 0, 1) ** 1.2
    sm = np.convolve(np.pad(v, 3, mode='edge'), np.ones(7) / 7, 'valid')
    return np.clip(v + 0.6 * (v - sm), 0, 1) * (v > 0.05)


def legacy(S, v):
    """The seven-shape track for faces that know only those."""
    n = len(v); shape = ['M'] * n; rank = np.zeros(n)
    vow = [OLD[s[0]] if s[0] in VOWELS else None for s in S]
    for i, (c, a, b, _) in enumerate(S):
        f0, f1 = int(a * HZ + 0.5), int(b * HZ + 0.5)
        if c == 'z':
            for f in range(max(0, f0), min(n, f1)):
                if v[f] > 0.06: shape[f] = 'A' if v[f] > 0.6 else 'E'
            continue
        sh = OLD.get(c) or next((vow[j] for j in (i + 1, i + 2, i - 1, i - 2) if 0 <= j < len(S) and vow[j] and abs(S[j][1] - a) < 0.35), 'E')
        r = 3 if c in 'mf' else 2 if vow[i] else 1
        if f1 <= f0:
            if r == 1 or (r == 2 and b - a < 0.025): continue
            f0 = int((a + b) / 2 * HZ); f1 = f0 + 1
        for f in range(max(0, f0), min(n, f1)):
            if rank[f] > r: continue
            shape[f], rank[f] = sh, r
    return shape


def encode(S):
    out, at = [], 0
    for c, a, b, firm in S:
        i, j = max(at, int(round(a * 100))), int(round(b * 100))
        if j <= i: continue
        if i > at: out.append(f'_{i - at}')
        out.append(f'{c.upper() if firm else c}{j - i}'); at = j
    return ''.join(out)


def track(x, line):
    """x: 16 kHz mono. -> (track, confidence 0..1)"""
    dur = len(x) / SR
    W, units, mods = script(line)
    e = uniform_filter1d(frames(x), 3); top = np.percentile(e, 95)
    voiced = e > max(top - 32, -60); audible = e > max(top - 27, -58)
    loud = uniform_filter1d(frames(band(x, 250, 3000)), 5) - top
    cry = bool(W) and direct.is_noise(speak(line.get('say') or line['text']))
    path = align.viterbi(align.emissions(x), [a for _, a in units]) if units else None
    conf = float(np.mean([q for *_, q in path])) if path else 0.0
    if path and conf >= (0.5 if cry else 0.2): seg = segment(rescue(path, voiced), units, W, voiced, audible, dur, cry or line.get('mood') == 'singing', Edges(x))
    else: seg = spread(units, voiced, dur) if units else []
    prom = prominence(seg, units, W, loud, pitch(x)) if seg else {}
    S = sounds(seg, prom, units, W)
    B = beats(seg, prom, line)

    # Sound outside the script: laughs, sighs, gasps.
    free = e > max(top - 24, -55)
    for c, a, b, _ in S: free[max(0, int(a * 100) - 6):int(b * 100) + 8] = False
    taken = np.zeros(len(e), bool)
    for c, a, b, _ in S: taken[int(a * 100):int(b * 100) + 1] = True
    spans = []
    for a, b in runs(free):
        if b - a < 4: continue
        if spans and a - spans[-1][1] < 22 and not taken[spans[-1][1]:a].any(): spans[-1][1] = b; spans[-1][2] += b - a
        else: spans.append([a, b, b - a])
    S += [['z', a / 100, b / 100, False] for a, b, k in spans if k >= 15]
    S.sort(key=lambda s: s[1])
    for p, q in zip(S, S[1:]): p[2] = min(p[2], q[1])
    S = [s for s in S if s[2] > s[1]]
    if not B and S: B = [((S[0][1] + S[0][2]) / 2, 0.5)]

    v = envelope(x); shape = legacy(S, v)
    env = ''.join(ALPHABET[int(round(q * 31))] for q in v)
    rl, k = [], 0
    while k < len(shape):
        j = k
        while j < len(shape) and shape[j] == shape[k]: j += 1
        rl.append(f'{shape[k]}{j - k}'); k = j
    starts = {}
    for u, p, a, b in seg: starts.setdefault(units[u][0], a)
    times, last = [], 0.0
    for i in range(len(W)):
        last = max(last, min(dur, starts.get(i, last))); times.append(int(round(last * 100)))
    return [env, ''.join(rl), times, ' '.join(w.show for w in W), encode(S), [q for t, s in B for q in (int(round(t * 100)), int(round(s * 100)))], reach(line, mods)], conf


def load_lines(d=None):
    if d: return direct.load_lines(d)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node', f'{ROOT}/tests/shrek-2/tools/lines.mjs', tmp], check=True, capture_output=True)
        return direct.load_lines(tmp)


def build(only=(), lines=None):
    book = json.loads(open(f'{GAME}/audio/lines.js').read().split('LINES = ', 1)[1].strip().rstrip(';'))
    L = load_lines(lines); D = f'{GAME}/assets/audio/voice'; allc = []
    for ch in sorted(book):
        if only and ch not in only: continue
        x = codec.decode(open(f'{D}/{ch}.ogg', 'rb').read(), SR)
        text = {l['id']: l for l in L.get(ch, [])}
        old = json.load(open(f'{D}/{ch}.json')) if os.path.exists(f'{D}/{ch}.json') else {}
        out, done, cs = {}, {}, []
        for i, (a, n) in book[ch].items():
            l = text.get(i) or {'text': old[i][3] if i in old else ''}
            key = (a, n, l['text'], l.get('say'), l.get('mood'), l.get('power'), l.get('dir'))
            if key not in done: done[key] = track(x[a // 3:(a + n) // 3].copy(), l)
            out[i], c = done[key]; cs.append(c)
            if c < 0.4: print(f'  weak {c:.2f} {ch}/{i} {l.get("who", "")}: {l["text"][:70]}')
        with open(f'{D}/{ch}.json', 'w') as f: json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
        allc += cs; print(f'{ch}: {len(cs)} lines, confidence {np.mean(cs):.2f}', flush=True)
    if allc: print(f'{len(allc)} tracks, mean confidence {np.mean(allc):.2f}')


if __name__ == '__main__':
    a = sys.argv[1:]; src = None
    if '--lines' in a: i = a.index('--lines'); src = a[i + 1]; del a[i:i + 2]
    build(a, src)
