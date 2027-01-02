"""Gives God's voice its weight: a little deeper, a low octave beneath, a faint double beside it."""
import numpy as np, parselmouth
from parselmouth.praat import call
from scipy.signal import butter, sosfilt, lfilter

SR = 24000


def median_f0(a):
    p = parselmouth.Sound(a, SR).to_pitch_ac(pitch_floor=60, pitch_ceiling=350).selected_array['frequency']
    p = p[p > 0]
    return float(np.median(p)) if len(p) > 5 else 0.


def shift(a, ratio, f0=110):
    """Move the pitch by `ratio` without changing length."""
    if abs(ratio - 1) < .005 or not f0: return a
    s = parselmouth.Sound(a, SR)
    try:
        m = call(s, 'To Manipulation', .01, 60, 350)
        t = call(m, 'Extract pitch tier')
        call(t, 'Multiply frequencies', s.xmin, s.xmax, ratio)
        call([t, m], 'Replace pitch tier')
        o = call(m, 'Get resynthesis (overlap-add)').values[0]
        return np.pad(o, (0, max(0, len(a) - len(o))))[:len(a)]
    except Exception:
        return a


def shelf(a, f, db, kind):
    # RBJ shelving biquad
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * al
    if kind == 'low':
        b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]
        d = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    else:
        b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]
        d = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    return lfilter(np.array(b) / d[0], np.array(d) / d[0], a)


def divine(a, target=92, most=2.5, sub=.16, twin=.1, f0=None):
    a = np.asarray(a, float)
    f0 = f0 or median_f0(a)
    if not f0: return a
    st = float(np.clip(12 * np.log2(target / f0), -most, 0))
    r = 2 ** (st / 12)
    main = shift(a, r, f0)
    out = shelf(main, 160, 3.0, 'low')
    out = shelf(out, 3500, 1.5, 'high')
    if sub:
        low = sosfilt(butter(2, 420, 'low', fs=SR, output='sos'), shift(a, r * .5, f0))
        out = out + sub * low
    if twin:
        t = shift(a, r * 2 ** (.18 / 12), f0); d = int(SR * .018)
        t = np.concatenate([np.zeros(d), t[:-d]])
        out = out + twin * sosfilt(butter(2, 250, 'high', fs=SR, output='sos'), t)
    return out
