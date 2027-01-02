# Trims, levels and places each take, joins multi-part lines and packs one
# file of MP3 clips per chapter with an index for the game.
#   python master.py script.json QUEUE [partial]
import hashlib, io, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, pyloudnorm
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
import plan, record, review
from plan import HERE, CAST
from review import WORK
from moods import MOODS

SR = record.KEEP
LUFS = -17.0
QUALITY = os.environ.get('MP3_Q', '8')  # LAME VBR quality, about 40 kbit/s
MODEL = 'Fish Audio Drama 3'
PICK = {}
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-martian'))
meter = pyloudnorm.Meter(SR, block_size=0.4)

def sos(kind, f, order=2): return butter(order, f, kind, fs=SR, output='sos')
def peak(f, db, q=1.0):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]); a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A])
    return b / a[0], a / a[0]
def shelf(f, db, high):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * al; g = -1 if high else 1
    b = [A * ((A + 1) - g * (A - 1) * c + r), g * 2 * A * ((A - 1) - g * (A + 1) * c), A * ((A + 1) - g * (A - 1) * c - r)]
    a = [(A + 1) + g * (A - 1) * c + r, -g * 2 * ((A - 1) + g * (A + 1) * c), (A + 1) + g * (A - 1) * c - r]
    return np.array(b) / a[0], np.array(a) / a[0]

HP = sos('highpass', 75)
EQ = [shelf(160, 0.5, False), peak(320, -1.0, 1.2), peak(3200, 1.0, 0.9)]

def impulse(sec, seed, lp):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-6.9 * t / sec); ir[:int(0.008 * SR)] = 0
    ir = sosfilt(sos('bandpass', [250, lp]), ir); return ir / np.sqrt((ir ** 2).sum())
ROOM = impulse(0.32, 3, 5000)

def loudness(y):
    z = y if len(y) > SR * 0.5 else np.tile(y, int(np.ceil(SR * 0.6 / max(1, len(y)))))
    v = meter.integrated_loudness(z.astype(np.float64))
    return v if np.isfinite(v) else -30.0

def compress(y, thr=-20, ratio=2.5, att=0.008, rel=0.12):
    hop = SR // 1000; n = len(y) // hop
    if n < 2: return y
    e = 10 * np.log10((y[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10)
    over = np.maximum(0, e - thr) * (1 - 1 / ratio)
    g = np.zeros(n); s = 0.0; ka, kr = 1 - np.exp(-0.001 / att), 1 - np.exp(-0.001 / rel)
    for i in range(n):
        s += (over[i] - s) * (ka if over[i] > s else kr); g[i] = s
    return y * 10 ** (-np.interp(np.arange(len(y)), np.arange(n) * hop + hop / 2, g) / 20)

def limit(y, ceil=0.84):  # headroom for the game's voice gain
    hop = SR // 500; n = -(-len(y) // hop); p = np.pad(np.abs(y), (0, n * hop - len(y))).reshape(n, hop).max(1)
    g = np.minimum(1, ceil / np.maximum(p, 1e-6))
    g = np.minimum.reduce([np.roll(np.pad(g, 3, constant_values=1), k)[3:-3] for k in range(-3, 4)])
    g = np.convolve(np.pad(g, 2, mode='edge'), np.ones(5) / 5, 'valid')
    return np.clip(y * np.interp(np.arange(len(y)), np.arange(n) * hop + hop / 2, g), -ceil, ceil)

def place(y, fx):
    if fx == 'room':
        y = np.concatenate([y, np.zeros(int(0.2 * SR))])
        return y + 0.10 * fftconvolve(y, ROOM)[:len(y)]
    if fx == 'suit':  # close and a little boxy, as inside a helmet
        z = sosfilt(sos('highpass', 140), y); z = lfilter(*peak(900, 2.5, 1.4), z); z = sosfilt(sos('lowpass', 7000), z)
        d = int(0.0035 * SR); z[d:] += 0.18 * z[:-d].copy()
        return 0.75 * z + 0.25 * y
    if fx == 'radio':  # band-limited and lightly driven, still fully intelligible
        z = sosfilt(sos('bandpass', [320, 3800], 3), y); z = lfilter(*peak(1800, 3, 1.0), z)
        z = np.tanh(z * 3) / 3
        return 0.85 * z + 0.15 * y
    if fx == 'synth':
        d = int(0.006 * SR); z = y.copy(); z[d:] += 0.6 * y[:-d]; d2 = int(0.011 * SR); z[d2:] += 0.35 * y[:-d2]
        t = np.arange(len(y)) / SR
        return sosfilt(sos('highpass', 180), 0.85 * z + 0.15 * z * np.sin(2 * np.pi * 55 * t))
    return y

def fade(y, a=0.008, b=0.04):
    na, nb = min(len(y) // 2, int(a * SR)), min(len(y) // 2, int(b * SR))
    y = y.copy(); y[:na] *= np.linspace(0, 1, na); y[len(y) - nb:] *= np.linspace(1, 0, nb); return y

def tighten(y, longest):
    """Shortens silences inside a take that run past `longest` seconds."""
    hop = SR // 100; n = len(y) // hop
    if n < 10: return y
    d = 10 * np.log10((y[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10)
    on = np.where(d > max(np.percentile(d, 97) - 38, -58))[0]
    out, at, keep = [], 0, int(longest * 100)
    for a, b in zip(on[:-1], on[1:]):
        if b - a - 1 > keep:
            cut0, cut1 = (a + 1 + keep // 2) * hop, (b - keep // 2) * hop
            out.append(fade(y[at:cut0], 0.001 if not out else 0.02, 0.02)); at = cut1
    if not out: return y
    out.append(fade(y[at:], 0.02, 0.001)); return np.concatenate(out)

def clip(seg):
    j, t, _, path, i = PICK[seg['key']]
    y = record.read(path)[1][i].astype(np.float64)
    a, b = t['t0'], t['t1']
    if not j.get('event'):  # drop stray noise well clear of the words
        if t.get('w0', 0) > (1.8 if j.get('airy') else 1.0): a = max(a, t['t0'] - 0.05 + t['w0'] - 0.5)
        if t.get('w1', 0) > 1.8: b = min(b, t['t1'] + 0.1 - t['w1'] + 1.2)
    y = y[max(0, int((a - 0.06) * SR)):min(len(y), int((b + 0.14) * SR))]
    y = tighten(y, 1.3 if j.get('beat') else 0.95)
    y = fade(sosfilt(HP, y), 0.012, 0.06)
    for ba in EQ: y = lfilter(*ba, y)
    y = y * 10 ** ((-20 - loudness(y)) / 20)
    y = compress(y, thr=-22, ratio=2.5)
    y = place(y, seg.get('fx', 'dry'))
    target = LUFS + MOODS[seg['mood']]['db'] * min(1.2, seg['k']) + CAST[seg['who']].get('db', 0)
    return fade(limit(y * 10 ** ((target - loudness(y)) / 20)), 0.004, 0.06)

def line(l):
    out, marks, n = [np.zeros(int(0.03 * SR))], [], int(0.03 * SR)
    for i, s in enumerate(l['segs']):
        if i:
            prev = l['segs'][i - 1]
            gap = 0.25 if prev['who'] != s['who'] else 0.05 if prev['text'].endswith(',') else 0.15
            if prev['text'].rstrip().endswith('silence.'): gap = 0.8
            out.append(np.zeros(int(gap * SR))); n += int(gap * SR); marks.append(n / SR)
        c = clip(s); out.append(c); n += len(c)
    out.append(np.zeros(int(0.05 * SR)))
    return np.concatenate(out).astype(np.float32), marks

def encode(y):
    buf = io.BytesIO(); sf.write(buf, y, SR, format='WAV', subtype='PCM_16')
    with tempfile.NamedTemporaryFile(suffix='.mp3') as f:  # a seekable file, so the VBR header is written
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-q:a', QUALITY, '-ac', '1', '-ar', '24000',
                        '-id3v2_version', '0', '-write_id3v1', '0', '-f', 'mp3', f.name], input=buf.getvalue(), capture_output=True, check=True)
        return open(f.name, 'rb').read()

def one(l):
    y, marks = line(l)
    os.makedirs(f'{WORK}/final', exist_ok=True)
    sf.write(f"{WORK}/final/{l['id'].replace('/', '_')}.wav", y, SR, subtype='PCM_16')
    return encode(y), len(y) / SR, marks

def num(k): return str(int(k)) if float(k).is_integer() else repr(k)

def main():
    script = json.load(open(sys.argv[1]))
    h = hashlib.sha1()
    for l in script:
        for s in l['segs']: h.update(('|'.join([l['id'], s['who'], s['mood'], num(s['k']), s['say']]) + '\n').encode())
    byid = {l['id']: l for l in script}
    for s in plan.segments(script): byid[s['id']]['segs'][s['part']]['key'] = s['key']
    PICK.update({k: review.choose(v) for k, v in review.gather(sys.argv[2]).items()})
    missing = [l['id'] for l in script if not all(s['key'] in PICK for s in l['segs'])]
    if missing and len(sys.argv) <= 3: raise SystemExit(f'{len(missing)} lines are not recorded, e.g. {missing[:5]}')
    script = [l for l in script if l['id'] not in set(missing)]
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(one, script))
    os.makedirs(f'{GAME}/assets/v', exist_ok=True)
    chs = {}
    for l, (mp3, dur, marks) in zip(script, res):
        c = chs.setdefault(l['ch'], {'data': [], 'l': {}})
        c['data'].append(mp3); c['l'][l['id']] = [len(mp3), round(dur * 100)] + [round(m * 100) for m in marks]
    index = {}
    for n, c in sorted(chs.items()):
        data = b''.join(c['data']); f = f'{n:02d}.mp3'
        open(f'{GAME}/assets/v/{f}', 'wb').write(data)
        index[n] = {'f': f, 'h': hashlib.sha1(data).hexdigest()[:8], 'l': c['l']}
    doc = {'model': MODEL, 'script': h.hexdigest()[:12], 'ch': index}
    open(f'{GAME}/story/voices.js', 'w').write('// Generated by tests/the-martian/voice/master.py. Do not edit.\nexport const VOICES = ' + json.dumps(doc, separators=(',', ':')) + ';\n')
    print(f"{len(res)} lines, {sum(r[1] for r in res) / 60:.1f} min, {sum(len(r[0]) for r in res) / 1e6:.1f} MB")

if __name__ == '__main__': main()
