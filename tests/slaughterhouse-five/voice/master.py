"""Masters the chosen takes and packs them, one file per chapter.
  python master.py QUEUE lines.json GAME_DIR"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.ndimage import uniform_filter1d, maximum_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import VOICES
from direction import MOODS
from direct import best

SR = 44100


def frames(a, w):
    n = max(1, len(a) // w); return np.sqrt((a[:n * w].reshape(n, -1) ** 2).mean(1)) if len(a) >= w else np.array([np.sqrt((a ** 2).mean())])


def tidy(a, longest=1.3):
    """Trim the ends and shorten any pause that drags."""
    w = SR // 100; e = frames(a, w); on = np.where(e > max(e.max() * 0.012, 2e-4))[0]
    if not len(on): return a
    keep, s = [], max(0, on[0] - 6)
    for i, j in zip(on[:-1], on[1:]):
        if (j - i) / 100 > longest:
            h = int(longest * 50); keep.append(a[s * w:(i + h) * w]); s = j - h
    keep.append(a[s * w:min(len(a), (on[-1] + 18) * w)])
    out = keep[0].copy()
    for k in keep[1:]:
        f = min(880, len(out), len(k)); r = np.linspace(0, 1, f)
        out = np.concatenate([out[:-f], out[-f:] * (1 - r) + k[:f] * r, k[f:]])
    f = min(300, len(out) // 4); out[:f] *= np.linspace(0, 1, f)
    g = min(2600, len(out) // 4); out[-g:] *= np.linspace(1, 0, g)
    return out


def filt(a, f, kind='band'): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), a)


def impulse(sec, seed, lo=180, hi=5500, pre=0.0):
    n = int(SR * sec); t = np.arange(n) / SR; r = np.random.default_rng(seed)
    ir = filt(r.standard_normal(n), [lo, hi]) * np.exp(-t * 6.9 / sec) * np.minimum(1, t / 0.01)
    ir = np.concatenate([np.zeros(int(pre * SR)), ir]); return ir / np.sqrt((ir ** 2).sum())


IR = {'booth': impulse(0.3, 3), 'hall': impulse(1.3, 8, pre=0.02), 'vast': impulse(3.0, 5, pre=0.04), 'field': impulse(0.9, 11, 400, 3000, 0.09)}


def verb(a, k, wet):
    ir = IR[k]; w = fftconvolve(a, ir)[:len(a) + int(len(ir) * 0.6)]; o = np.zeros(len(w)); o[:len(a)] = a
    o += w * wet; f = min(len(o) // 4, SR // 5); o[-f:] *= np.linspace(1, 0, f); return o


def repitch(a, semis):
    """Shift pitch and keep the length."""
    import parselmouth
    from parselmouth.praat import call
    snd = parselmouth.Sound(a.astype(np.float64), SR); p = snd.to_pitch().selected_array['frequency']; p = p[p > 0]
    if len(p) < 5: return a
    m = call(snd, 'To Manipulation', 0.01, 60, 600); tier = call(m, 'Extract pitch tier')
    call(tier, 'Multiply frequencies', snd.xmin, snd.xmax, 2 ** (semis / 12)); call([tier, m], 'Replace pitch tier')
    o = call(m, 'Get resynthesis (overlap-add)').values[0]
    return np.pad(o, (0, max(0, len(a) - len(o))))[:len(a)]


def late(a, sec): d = int(SR * sec); return np.concatenate([np.zeros(d), a[:len(a) - d]])


def level(a, db):
    e = frames(filt(a, 150, 'high'), SR // 20); act = e[e > e.max() * 0.1]
    return a * (10 ** (db / 20) / (np.sqrt((act ** 2).mean()) + 1e-7))


def tame(a, ceiling=0.89):
    """A gentle peak limiter."""
    g = np.minimum(1, ceiling / (maximum_filter1d(np.abs(a), SR // 100) + 1e-9))
    return np.clip(a * uniform_filter1d(g, SR // 100), -0.98, 0.98)


def effect(l):
    if l['who'] == 'drunk' or (l['v'] == 'ohare' and l.get('m') == 'call'): return 'phone'
    if l['who'] == 'loud': return 'horn'
    if l.get('m') == 'chicago' and l['v'] == 'billy': return 'arena'
    return VOICES[l['v']].get('fx')


def master(a, l):
    fx = effect(l); target = -20 + MOODS[l['mood']]['g']
    a = level(filt(tidy(a), 75, 'high'), target); t = np.arange(len(a)) / SR
    if fx == 'alien':  # speech through a computer and a small electric organ
        ring = a * np.sin(2 * np.pi * 62 * t)
        shimmer = late(repitch(a, 12), 0.018) * 0.10 + late(repitch(a, -5), 0.011) * 0.16
        comb = late(a, 0.0065) * 0.35
        a = verb(level(a * 0.9 + ring * 0.22 + shimmer + comb, target), 'hall', 0.16)
    elif fx == 'god': a = verb(level(a + repitch(a, -5) * 0.55 + repitch(a, -12) * 0.3, target), 'vast', 0.45)
    elif fx == 'phone': a = level(np.tanh(filt(filt(a, [380, 3100]), [380, 3100]) * 5), target - 1)
    elif fx == 'radio': a = verb(level(np.tanh(filt(a, [160, 5200]) * 2), target), 'booth', 0.08)
    elif fx == 'horn':
        b = np.tanh(filt(a, [550, 3400]) * 8); b = np.pad(b, (0, SR)); a = verb(level(b + late(b, 0.23) * 0.3 + late(b, 0.51) * 0.15, target - 1), 'vast', 0.4)
    elif fx == 'arena': a = verb(a + late(filt(a, [300, 3000]), 0.11) * 0.12, 'vast', 0.16)
    elif fx == 'quartet':
        o = a + sum(late(repitch(a, s), d) * g for s, d, g in ((-5, 0.02, 0.5), (4, 0.03, 0.4), (-12, 0.015, 0.4)))
        a = verb(level(o, target), 'hall', 0.22)
    elif l['who'] != 'n': a = verb(a, 'booth', 0.05)
    return tame(a).astype(np.float32)


def mp3(a, kbps=40):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def read(f):
    a, sr = sf.read(f, dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    return a if sr == SR else resample_poly(a, SR, sr)


def pack(q, lines, game):
    os.makedirs(f'{game}/assets/voice', exist_ok=True)
    L = [l for l in json.load(open(lines)) if l['v'] in VOICES]; B = best(q)
    todo = {l['k']: l for l in L if l['k'] in B}

    def one(k):
        a = master(read(B[k][1]), todo[k]); return k, (mp3(a), round(len(a) / SR, 2))
    with ThreadPoolExecutor(os.cpu_count()) as ex: done = dict(ex.map(one, todo))
    groups = {}
    for l in L:
        if l['k'] in done: groups.setdefault(l['ch'], []).append((l['k'], *done[l['k']]))
    index = {}
    for ch, items in groups.items():
        tab, pos = {}, 0
        for k, b, d in items: tab[k] = [pos, len(b), d]; pos += len(b)
        open(f'{game}/assets/voice/v{ch}.bin', 'wb').write(b''.join(b for _, b, _ in items)); index[ch] = tab
    with open(f'{game}/core/voiceidx.js', 'w') as f:
        f.write('// Generated by tests/slaughterhouse-five/voice/master.py: [offset, bytes, seconds] per line.\nexport const VOICE = ' + json.dumps(index, separators=(',', ':')) + ';\n')
    print(f"packed {len(done)} lines, {sum(d for _, d in done.values()) / 60:.1f} min, {sum(len(b) for b, _ in done.values()) / 1e6:.1f} MB, missing {len({l['k'] for l in L}) - len(done)}")


if __name__ == '__main__': pack(*sys.argv[1:])
