"""Cuts usable clips out of field recordings."""
import numpy as np
from scipy.ndimage import uniform_filter1d, maximum_filter1d
from dsp import SR, N, env, fade, hp


def events(x, dur, rise=9.0, gap=None):
    """Onsets of separate hits: [(start, end)] in samples, strongest first."""
    hop = 0.005; e = env(x, hop)
    if len(e) < 8: return []
    top = e.max(); floor = np.percentile(e, 15)
    s = uniform_filter1d(e, 3)
    out, i, n = [], 0, len(e)
    back = 8
    while i < n:
        prev = s[max(0, i - back):i].min() if i else floor - 20
        if s[i] > max(top - 22, floor + 10) and s[i] - prev > rise:
            j = i
            while j > 0 and i - j < 12 and e[j - 1] < e[j] + 1 and e[j - 1] > max(prev + 3, floor + 4): j -= 1
            k = min(n, j + int(dur / hop))
            pk = j + int(np.argmax(e[j:min(n, j + int(min(dur, 0.25) / hop)) + 1]))
            # end where it has died away
            m = pk
            lim = max(e[pk] - 38, floor + 3)
            while m < k and not (s[m:m + 8] < lim).all(): m += 1
            out.append((e[pk], N(max(0, j - 1) * hop), N(min(n, m + 2) * hop)))
            i = max(m, pk + int((gap or min(dur, 0.18)) / hop))
        else: i += 1
    out.sort(reverse=True)
    return [(a, min(len(x), b)) for _, a, b in out]


def loudest(x, dur):
    """Start of the stretch of `dur` seconds holding the most energy."""
    e = env(x, 0.02); w = max(1, int(dur / 0.02))
    if len(e) <= w: return 0
    p = 10 ** (e / 10); c = np.concatenate([[0], np.cumsum(p)])
    return N(int(np.argmax(c[w:] - c[:-w])) * 0.02)


def one(x, dur, mode='hit'):
    """The best single event of a recording.
    hit: from the first strong onset. span: the busiest stretch, faded at both ends. head: from the first sound."""
    x = hp(x, 30)
    e = env(x)
    if e.max() < -70: return None
    top = e.max(); floor = np.percentile(e, 10)
    if mode == 'span':
        a = loudest(x, dur); y = x[a:a + N(dur)]
        return fade(y, min(0.25, dur * 0.12), min(0.6, dur * 0.25))
    thr = top - (30 if mode == 'head' else 18)
    thr = max(thr, min(floor + 8, top - 6))
    on = np.where(e > thr)[0]
    i = on[0]
    if mode == 'hit':
        # prefer the strongest event when the first is weak
        pk = int(np.argmax(e))
        if (pk - i) * 0.005 > dur * 0.6:
            i = pk
            while i > 0 and e[i - 1] > thr and (pk - i) * 0.005 < dur * 0.5: i -= 1
    while i > 0 and e[i - 1] > max(top - 40, floor + 4) and e[i - 1] <= e[i] + 2: i -= 1
    a = max(0, N(i * 0.005 - 0.004)); y = x[a:a + N(dur)]
    f = env(y); live = np.where(f > max(f.max() - 45, -75))[0]
    y = y[:N((live[-1] + 4) * 0.005)] if len(live) else y
    return fade(y, 0.002, min(0.4, len(y) / SR * 0.3))


def many(x, dur, n, least=0.06):
    """Up to n consistent events from one recording."""
    x = hp(x, 40)
    ev = [(a, b) for a, b in events(x, dur) if b - a >= N(least)]
    if not ev: return []
    clips = [x[a:b] for a, b in ev[:n * 3]]
    if len(clips) > n:
        # keep the ones most like each other
        F = np.array([_shape(c) for c in clips]); med = np.median(F, 0)
        order = np.argsort(((F - med) ** 2).sum(1)); clips = [clips[i] for i in sorted(order[:n])]
    return [fade(c, 0.002, min(0.08, len(c) / SR * 0.4)) for c in clips]


def _shape(c):
    f = np.abs(np.fft.rfft(c * np.hanning(len(c)), 8192)) ** 2; k = np.fft.rfftfreq(8192, 1 / SR)
    cen = np.log((f * k).sum() / (f.sum() + 1e-12) + 50)
    return [cen * 2, np.log(len(c) / SR), np.log(np.abs(c).max() + 1e-6)]


def steady(x, sec, xf=1.0):
    """Start of the steadiest stretch long enough for a loop."""
    need = sec + xf
    if len(x) < N(need): return None
    e = env(x, 0.25); w = int(need / 0.25)
    best, at = 1e9, 0
    for i in range(0, max(1, len(e) - w), 4):
        s = e[i:i + w]; cost = s.std() + 0.3 * (s.max() - np.median(s)) - 0.02 * np.median(s)
        if cost < best: best, at = cost, i
    return min(N(at * 0.25), len(x) - N(need))
