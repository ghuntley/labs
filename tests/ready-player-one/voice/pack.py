# Polish the takes and pack one MP3 sprite per chapter plus an index.
# python pack.py WORK
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf, pyloudnorm
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from cast import CAST
from delivery import D

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(f'{HERE}/../../../games/ready-player-one')
W = sys.argv[1]; SR = 24000
rng = np.random.default_rng(7)

def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def delay(x, ms, g):
    n = int(SR * ms / 1000); y = np.zeros_like(x); y[n:] = x[:-n] * g; return y
def verb(x, sec, wet, tone=4000):
    n = int(SR * sec); ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(ir, 'low', tone); ir /= np.sqrt((ir ** 2).sum())
    return np.concatenate([x, np.zeros(n - 1)]) + wet * fftconvolve(x, ir)
def ring(x, f, wet): return x * (1 - wet) + wet * x * np.sin(2 * np.pi * f * np.arange(len(x)) / SR)
def crush(x, hold, bits, wet):
    y = np.repeat(x[::hold], hold)[:len(x)]; q = 2 ** bits; return x * (1 - wet) + wet * np.round(y * q) / q
def shift(x, semis):  # pitch shift that keeps the timing
    import parselmouth
    from parselmouth.praat import call
    s = parselmouth.Sound(x, SR); m = call(s, 'To Manipulation', 0.01, 60, 500)
    t = call(m, 'Extract pitch tier'); call(t, 'Multiply frequencies', s.xmin, s.xmax, 2 ** (semis / 12))
    call([t, m], 'Replace pitch tier'); y = call(m, 'Get resynthesis (overlap-add)').values[0]
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]
def comp(x, th=-22, ratio=2.5):  # gentle broadcast compression
    h = SR // 200; n = len(x) // h
    if n < 4: return x
    e = 10 * np.log10((x[:n * h].reshape(n, h) ** 2).mean(1) + 1e-10)
    g = np.minimum(0, (th - e) * (1 - 1 / ratio)); o = np.zeros(n); c = 0.0
    for i in range(n):
        c += (g[i] - c) * (0.5 if g[i] < c else 0.04); o[i] = c
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(n) * h + h / 2, o) / 20)
def stutter(x, at):
    i = int(at * SR); g = x[i:i + int(0.075 * SR)].copy(); f = 120
    g[:f] *= np.linspace(0, 1, f); g[-f:] *= np.linspace(1, 0, f)
    return np.concatenate([x[:i], g, g, x[i:]])

def onset_after(x, frac):
    h = SR // 100; n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))
    i = int(n * frac); lo = max(0, i - 25); w = e[lo:i + 25]
    if not len(w): return 0
    j = lo + int(np.argmin(w))
    while j < n - 1 and e[j] < e.max() * 0.15: j += 1
    return j / 100

def fx(x, name, text=''):
    if name == 'sys': return verb(x + delay(x, 11, 0.25), 0.5, 0.12, 6000)
    if name == 'wizard': return verb(x, 1.3, 0.18)
    if name == 'lich': return verb(ring(x + 0.45 * filt(shift(x, -7), 'low', 1200), 55, 0.15), 1.6, 0.25, 3000)
    if name == 'arcade': return verb(crush(ring(x, 70, 0.25), 3, 6, 0.35), 1.0, 0.2)
    if name == 'wopr': return crush(ring(x + delay(x, 6, 0.6), 110, 0.35), 2, 7, 0.4)
    if name == 'cyborg': return ring(x + delay(x, 8, 0.5), 60, 0.2)
    if name == 'helmet': return filt(x + delay(x, 5, 0.4), 'band', [250, 4500])
    if name == 'news': return filt(x, 'band', [140, 7500])
    if name == 'max':
        m = re.search(r'\b([A-Za-z])-\1-', text, re.I)
        if m: x = stutter(x, 0.03 if m.start() == 0 else onset_after(x, m.start() / len(text)))
        return ring(x + delay(x, 9, 0.3), 90, 0.1)
    if name == 'comm': return filt(x, 'band', [220, 6000]) * 0.8 + x * 0.35
    if name == 'pa':
        y = filt(x, 'band', [180, 5000]); y = np.concatenate([y, np.zeros(int(SR * 0.5))])
        return verb(y + delay(y, 180, 0.25) + delay(y, 360, 0.1), 1.4, 0.25)
    return x

meter = pyloudnorm.Meter(SR)
def loud(x): return meter.integrated_loudness(x if len(x) > SR // 2 else np.tile(x, 4))
def clean(x):
    L = loud(x)
    if np.isfinite(L): x = x * 10 ** (np.clip(-19 - L, -20, 24) / 20)
    x = filt(x, 'high', 70)
    x = x + 0.25 * filt(x, 'band', [2500, 5000])  # a little presence
    return comp(x)
def master(x, db):
    L = loud(x)
    if np.isfinite(L): x = x * 10 ** (np.clip(-18 + db - L, -20, 20) / 20)
    a = np.abs(x); x = np.where(a > 0.7, np.sign(x) * (0.7 + 0.28 * np.tanh((a - 0.7) / 0.28)), x)
    f = int(0.012 * SR); x[:f] *= np.linspace(0, 1, f); g = int(0.04 * SR); x[-g:] *= np.linspace(1, 0, g)
    return x

def main():
    os.makedirs(f'{GAME}/assets/voice', exist_ok=True)
    packs = {}
    for l in json.load(open(f'{W}/script.json')): packs.setdefault(l['pack'], []).append(l)
    index, total = {}, 0
    for p, ls in packs.items():
        gap = np.zeros(int(SR * 0.3)); out, pos, idx = [gap], len(gap), {}
        for l in ls:
            f = f"{W}/cut/{l['key']}"
            if not os.path.exists(f + '.json'): continue
            m = json.load(open(f + '.json')); x, sr = sf.read(f + '.wav')
            x = resample_poly(x, SR // 300, sr // 300)
            name = CAST[m['v']].get('fx')
            if m['v'] == 'sorrento' and m.get('ch') in (34, 35) or m.get('b') == 'titan': name = 'pa'
            elif not name and l['call'] and m['v'] != 'wade': name = 'comm'
            x = master(fx(clean(x), name, l['text']), np.mean([D[q['d']]['db'] for q in m['parts']]))
            if name in ('sys', 'wizard', 'lich', 'arcade', 'pa'):  # keep the tail short
                e = np.abs(x); i = np.where(e > e.max() * 0.01)[0]
                if len(i): x = x[:i[-1] + 1].copy(); g = int(0.05 * SR); x[-g:] *= np.linspace(1, 0, g)
            e = idx[l['key']] = [round(pos / SR * 1000), round(len(x) / SR * 1000)]
            faces = [D[q['d']]['face'] for q in m['parts']]
            if len(faces) > 1 and faces[0] != faces[1]: e += [faces[0], round(m['parts'][1]['at'] * 1000), faces[1]]
            elif faces[0]: e.append(faces[0])
            out += [x, gap]; pos += len(x) + len(gap)
        if not idx: continue
        index[p] = idx; total += pos / SR
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            sf.write(t.name, np.concatenate(out), SR)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-c:a', 'libmp3lame', '-b:a', '40k', '-ac', '1', '-map_metadata', '-1', f'{GAME}/assets/voice/{p}.mp3'], check=True)
    body = ',\n'.join(f'  {p}: {json.dumps(i, separators=(",", ":"))}' for p, i in index.items())
    open(f'{GAME}/js/voice-index.js', 'w').write('// Generated by tests/ready-player-one/voice/pack.py: [start ms, length ms, expression, turn ms, later expression] in assets/voice/<pack>.mp3\nexport const VOICES = {\n' + body + '\n};\n')
    print(f'{sum(map(len, index.values()))} lines, {total / 60:.1f} min')

if __name__ == '__main__': main()
