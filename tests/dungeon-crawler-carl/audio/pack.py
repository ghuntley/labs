# Masters the recorded takes and packs them per chapter.
# python pack.py WORK QUEUE <game dir> [--codec opus|mp3] [--kbps 28]
#
# Each clip is encoded on its own and the clips of a chapter are laid end to end in
# assets/voice/<chapter>.bin. js/voice.js maps lineKey() to [byte offset, bytes, seconds].
import argparse, glob, hashlib, json, os, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, pyloudnorm, soxr
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from pedalboard import Pedalboard, Compressor, HighpassFilter, LowpassFilter, PeakFilter, HighShelfFilter, LowShelfFilter, Distortion, Chorus, Gain, Delay
from cast import CAST
from moods import MOODS
import perform as P

SR = 44100
TARGET = -18.0   # LUFS
meter = pyloudnorm.Meter(SR, block_size=0.2)
rng = np.random.default_rng(3)

def ir(sec, lo=200, hi=5000, pre=0.012):
    n = int(SR * sec); t = np.arange(n) / SR
    x = sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), rng.standard_normal(n)) * np.exp(-t * 6.9 / sec)
    x = np.concatenate([np.zeros(int(SR * pre)), x])
    return (x / np.sqrt((x ** 2).sum())).astype(np.float32)
ROOM, HALL, ARENA = ir(0.35), ir(1.1, 250, 4500, 0.025), ir(1.8, 150, 3500, 0.04)

def verb(y, h, wet, tail=0.35):
    w = fftconvolve(y, h)[:len(y) + int(SR * tail)]
    out = np.zeros(len(w), np.float32); out[:len(y)] = y
    return out + w.astype(np.float32) * wet

class Shift:
    """Moves pitch and formants together by resampling, which keeps the voice clean."""
    def __init__(self, st): self.k = 2 ** (st / 12)

def run(b, y):
    y = y.astype(np.float32); fx = []
    for f in b:
        if isinstance(f, Shift):
            if fx: y = Pedalboard(fx)(y[None], SR)[0]; fx = []
            y = soxr.resample(y, SR * f.k, SR).astype(np.float32)
        else: fx.append(f)
    return Pedalboard(fx)(y[None], SR)[0] if fx else y

BASE = [HighpassFilter(70), PeakFilter(300, -1.5, 1.0), PeakFilter(3200, 1.5, 0.8)]
COMP = lambda: Compressor(threshold_db=-22, ratio=2.5, attack_ms=8, release_ms=120)
RADIO = lambda: [PeakFilter(140, 2, 0.9), PeakFilter(2800, 2, 0.9), HighShelfFilter(8000, 1.5), Compressor(threshold_db=-24, ratio=4, attack_ms=4, release_ms=100)]

CHAINS = {
    '': (lambda: [*BASE, COMP()], ROOM, 0.05),
    'studio': (lambda: [HighpassFilter(60), LowShelfFilter(160, 2), PeakFilter(350, -2, 1), HighShelfFilter(7000, 1.5), COMP()], ROOM, 0.02),
    'system': (lambda: [HighpassFilter(90), *RADIO(), Chorus(rate_hz=0.6, depth=0.1, centre_delay_ms=9, mix=0.1)], HALL, 0.08),
    'herald': (lambda: [Shift(-1.5), HighpassFilter(60), LowShelfFilter(150, 3), Delay(0.012, 0.35, 0.18), Compressor(threshold_db=-26, ratio=5, attack_ms=3, release_ms=100)], ARENA, 0.14),
    'pa': (lambda: [HighpassFilter(200), LowpassFilter(7000), PeakFilter(1800, 3, 1), Compressor(threshold_db=-24, ratio=4), Delay(0.11, 0.12, 0.06)], ARENA, 0.09),
    'tv': (lambda: [HighpassFilter(120), LowpassFilter(10000), *RADIO()], HALL, 0.08),
    'goblin': (lambda: [Shift(2), HighpassFilter(130), PeakFilter(1300, 4, 1.4), Distortion(3), Gain(-3), COMP()], ROOM, 0.05),
    'goblinlite': (lambda: [Shift(1), HighpassFilter(120), PeakFilter(1400, 2.5, 1.2), COMP()], ROOM, 0.05),
    'giant': (lambda: [Shift(-2.5), LowShelfFilter(180, 3), PeakFilter(2500, 2, 1), COMP()], ARENA, 0.1),
    'speaker': (lambda: [HighpassFilter(180), LowpassFilter(8000), PeakFilter(1500, 2.5, 1.2), Chorus(rate_hz=5, depth=0.06, centre_delay_ms=5, mix=0.15), COMP()], ROOM, 0.04),
    'robot': (lambda: [HighpassFilter(150), Delay(0.007, 0.45, 0.25), PeakFilter(2000, 3, 1), COMP()], ROOM, 0.04),
    'fairy': (lambda: [Shift(2.5), HighpassFilter(180), HighShelfFilter(5000, 2), Chorus(rate_hz=3, depth=0.08, mix=0.1), COMP()], HALL, 0.06),
    'chat': (lambda: [HighpassFilter(240), LowpassFilter(7000), PeakFilter(2000, 2.5, 1), Chorus(rate_hz=1.2, depth=0.15, centre_delay_ms=12, mix=0.18), COMP()], HALL, 0.1),
}

def loud(y):
    z = y if len(y) > SR * 0.5 else np.tile(y, int(SR * 0.6 / max(len(y), 1)) + 1)
    l = meter.integrated_loudness(z)
    return l if np.isfinite(l) else -30.0

def level(y, target): return y * 10 ** (np.clip(target - loud(y), -20, 30) / 20)

def limit(y, ceil=0.89):
    """Look-ahead peak limiter that leaves everything under the ceiling alone."""
    a = np.abs(y)
    if a.max() <= ceil: return y
    w = int(SR * 0.006)
    g = np.minimum(1, ceil / np.maximum(a, 1e-6))
    g = minimum_filter1d(g, 2 * w + 1)
    g = uniform_filter1d(g, w)
    g = np.minimum(g, uniform_filter1d(minimum_filter1d(g, 8 * w), 6 * w) * 0.5 + g * 0.5)
    return np.clip(y * g, -ceil, ceil)

def master(y, chain, db):
    mk, h, wet = CHAINS[chain]
    y = level(y.astype(np.float32), -20)
    f = int(SR * 0.008); y[:f] *= np.linspace(0, 1, f); y[-f * 3:] *= np.linspace(1, 0, f * 3)
    y = np.concatenate([y, np.zeros(int(SR * 0.05), np.float32)])
    y = run(mk(), y)
    y = verb(y, h, wet, 0.4 if wet > 0.1 else 0.15)
    y = level(y, TARGET + db)
    y = limit(y)
    n = int(SR * 0.08); y[-n:] *= np.linspace(1, 0, n)
    return y.astype(np.float32)

def encode(y, codec, kbps):
    with tempfile.TemporaryDirectory() as d:
        sf.write(f'{d}/a.wav', y, SR)
        if codec == 'opus': args, out = ['-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-application', 'audio', '-compression_level', '10', '-frame_duration', '40', '-page_duration', '4000000'], f'{d}/a.ogg'
        else: args, out = ['-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ar', '24000', '-write_xing', '0', '-id3v2_version', '0'], f'{d}/a.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/a.wav', '-ac', '1', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', *args, out], check=True)
        return open(out, 'rb').read()

def frames(y, hop=441):
    n = len(y) // hop
    return 20 * np.log10(np.sqrt((y[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-9) if n else np.array([-90.0])

def trim(y, lead=0.03, tail=0.12, longest=1.6):
    """Drops silence around a take and shortens any pause inside it that drags."""
    db = frames(y); on = np.where(db > max(db.max() - 40, -60))[0]
    if len(on) < 3: return y
    H = 441; cuts = []; start = max(0, on[0] * H - int(lead * SR))
    for a, b in zip(on[:-1], on[1:]):
        if (b - a) / 100 > longest:
            keep = int(longest * 0.6 * SR / 2); cuts.append(y[start:a * H + keep]); start = b * H - keep
    cuts.append(y[start:min(len(y), (on[-1] + 1) * H + int(tail * SR))])
    out = cuts[0].copy(); x = int(0.02 * SR)
    for c in cuts[1:]:
        r = np.linspace(0, 1, x, dtype=np.float32); out[-x:] = out[-x:] * (1 - r) + c[:x] * r; out = np.concatenate([out, c[x:]])
    return out

TAKES = {}
def index_takes(queue):
    """Finds the best recording of every clip across all phases of the queue."""
    for f in sorted(glob.glob(f'{queue}/out/*/*.json')):
        tid = os.path.basename(f)[:-5].split('-')[0]
        if not os.path.exists(f[:-5] + '.flac'): continue
        m = json.load(open(f))
        if m.get('best') is None: continue
        picks = [next(t for t in s['takes'] if t['i'] == s['best']) for s in m.get('segs', [m])]
        # a retake that passes is preferred: it was asked for because the first one had a fault
        again = 0.75 if '-' in os.path.basename(f) else 0
        rank = (all(t['ok'] for t in picks), sum(t['score'] for t in picks) / len(picks) + again)
        if tid not in TAKES or rank >= TAKES[tid][0]: TAKES[tid] = (rank, f[:-5] + '.flac', m)

def load(path):
    y, sr = sf.read(path, dtype='float32')
    return soxr.resample(y, sr, SR).astype(np.float32) if sr != SR else y

def build(c):
    ch = CAST[c['who']]
    chain = 'chat' if c['src'] in ('chat', 'cchat') else ch['fx']
    hit = TAKES.get(P.take_id(c))
    if not hit: return None
    _, path, m = hit; y = load(path); out = []
    if c.get('call') and CALL:
        out += [master(trim(load(CALL)), chain, MOODS['glee']['db'] + ch['gain']), np.zeros(int(SR * 0.1), np.float32)]
    if 'segs' in m:
        # each piece keeps its own loudness; the differences between them are softened
        parts = [(y[int(s['at'][0] * SR):int(s['at'][1] * SR)], MOODS[s['mood']]['db']) for s in m['segs']]
        ref = loud(np.concatenate([p for p, _ in parts])); z = np.zeros(len(y), np.float32)
        for (p, db), s in zip(parts, m['segs']):
            g = np.clip((ref - loud(p)) * 0.6 + db, -8, 8); i = int(s['at'][0] * SR); z[i:i + len(p)] = p * 10 ** (g / 20)
        db = sum(d * len(p) for p, d in parts) / max(1, sum(len(p) for p, _ in parts))
        y = trim(z)
    else:
        y = trim(y); tot = sum(len(t) for t, _ in c['parts']); db = sum(MOODS[q]['db'] * len(t) for t, q in c['parts']) / tot
    out.append(master(y, chain, db + ch['gain']))
    return np.concatenate(out)
CALL = None

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('work'); ap.add_argument('queue'); ap.add_argument('game'); ap.add_argument('--codec', default='opus'); ap.add_argument('--kbps', type=int, default=28)
    ap.add_argument('--partial', action='store_true'); ap.add_argument('--keep', action='store_true')
    a = ap.parse_args()
    clips = P.plan(a.work); index_takes(a.queue)
    call = next(c for c in clips if c['key'] == 'ach.0'); CALL = TAKES.get(P.take_id(call), (0, None))[1]
    os.makedirs(f'{a.game}/assets/voice', exist_ok=True); os.makedirs(f'{a.work}/final', exist_ok=True); os.makedirs(f'{a.work}/cache', exist_ok=True)
    here = os.path.dirname(os.path.abspath(__file__))
    recipe = b''.join(open(os.path.join(here, f), 'rb').read() for f in ('pack.py', 'cast.py', 'moods.py')) + f'{a.codec}{a.kbps}'.encode()
    ident = lambda p: f'{p}:{os.path.getsize(p)}:{os.path.getmtime(p)}' if p else ''
    def one(c):
        hit = TAKES.get(P.take_id(c))
        if not hit: return None
        # encoded clips are kept, so packing again only redoes what changed
        h = hashlib.sha1(recipe + json.dumps([ident(hit[1]), ident(CALL) if c.get('call') else '', c['src']]).encode()).hexdigest()
        f = f'{a.work}/cache/{h}'
        if os.path.exists(f + '.json') and not a.keep: return open(f, 'rb').read(), json.load(open(f + '.json'))
        y = build(c)
        if a.keep: sf.write(f"{a.work}/final/{c['pack']}_{c['key']}.wav", soxr.resample(y, SR, 24000), 24000)
        r = encode(y, a.codec, a.kbps), round(len(y) / SR, 2)
        open(f, 'wb').write(r[0]); json.dump(r[1], open(f + '.json', 'w'))
        return r
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(one, clips))
    missing = [c for c, r in zip(clips, res) if r is None]
    if missing and not a.partial: raise SystemExit(f'{len(missing)} clips missing, e.g. {missing[0]}')
    packs, index, barks, total = {}, {}, {}, 0
    for c, r in zip(clips, res):
        if r is None: continue
        buf = packs.setdefault(c['pack'], bytearray()); e = [len(buf), len(r[0]), r[1]]; buf += r[0]; total += r[1]
        if c['w'] == 'k': barks.setdefault(c['group'], []).append(e + [c['text'], c['who']])
        else: index.setdefault(c['pack'], {})[c['key']] = e
    size = 0
    for p, buf in packs.items(): open(f'{a.game}/assets/voice/{p}.bin', 'wb').write(buf); size += len(buf)
    J = lambda o: json.dumps(o, separators=(',', ':'), ensure_ascii=False)
    with open(f'{a.game}/js/voice.js', 'w') as f:
        f.write(f'// Recordings in assets/voice/<pack>.bin ({a.codec}), baked by tests/dungeon-crawler-carl/audio/pack.py.\n// Each clip is [byteOffset, bytes, seconds]. Barks add caption and speaker; lines are keyed by lineKey(who, text).\n')
        f.write('export const VOICE = {\n' + ''.join(f'  {k}: {J(v)},\n' for k, v in barks.items()) + '};\n')
        f.write('export const PACKS = {\n' + ''.join(f'  {J(k)}: {J(v)},\n' for k, v in index.items()) + '};\n')
    print(f'{len(clips) - len(missing)} clips, {total / 60:.1f} min, {size / 1e6:.1f} MB, {len(missing)} missing')
