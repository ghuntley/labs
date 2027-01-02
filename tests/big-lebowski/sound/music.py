"""The original score: takes generated with ACE-Step 1.5 (MIT) through audio.cpp and cut into seamless loops,
and cues composed in compose.py.

  python music.py setup
  python music.py gen [take] [names...]    render take N of each cue in score.txt into $SOUND_WORK/gen
  python compose.py [names...]             render the composed cues there too
  python music.py judge [names...]         measure every take: tempo, steadiness, style fit, stray vocals
  python music.py build [names...]         cut, master and encode the best take of each cue
  python music.py manifest                 write games/big-lebowski/js/sound/tracks.js

Tracks named in TEMPO (js/core/cues.js) are warped beat by beat onto exactly that tempo and start on a downbeat.
picks.json may name a take per cue, or {take, from, bars} to choose where the loop is cut; `rigid` stretches it evenly.
Take `c` is the composed version from compose.py.
"""
import ctypes, ctypes.util, glob, json, math, os, re, subprocess, sys, zlib
import numpy as np, soundfile as sf, pyloudnorm
from scipy.ndimage import gaussian_filter1d, minimum_filter1d, uniform_filter1d
from scipy.signal import resample_poly, stft

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/big-lebowski'))
W = os.environ.get('SOUND_WORK', '/tmp/mus')
BIN = os.environ.get('AUDIOCPP_DIR', f'{W}/acpp' if os.path.isdir(f'{W}/acpp') else '/tmp/dr/acpp')
MODEL = f'{W}/ace-step-1.5-turbo-q8_0.gguf'
SR, PAD = 44100, 0.5
G = f'{W}/gen'; os.makedirs(G, exist_ok=True)
cues = open(f'{GAME}/js/core/cues.js').read()
TEMPO = {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', re.search(r'TEMPO = \{([^}]*)\}', cues)[1])}
FREE = {'manor', 'avant', 'sorrow', 'western'}          # rubato is welcome here
VOCAL = {'western', 'manor'}                            # wordless voices belong
PICKS = os.path.join(HERE, 'picks.json')


def score():
    out = {}
    for ln in open(os.path.join(HERE, 'score.txt')):
        if not ln.strip() or ln.startswith('#'): continue
        n, bpm, key, meter, sec, lufs, labels, text, *more = [p.strip() for p in ln.split('|')]
        out[n] = dict(name=n, bpm=int(bpm), key=key, meter=int(meter), sec=float(sec), lufs=float(lufs), labels=[l.strip() for l in labels.split(';')], text=text,
                      form='\n\n'.join(f'[{t.strip()}]' for t in more[0].split(';')) if more and more[0] else '[Instrumental]')
        assert TEMPO.get(n, int(bpm)) == int(bpm), n
    return out


def setup():
    H = 'https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main'
    for url, f in ((f'{H}/ACE-Step1.5-GGUF/turbo/ace-step-1.5-turbo-q8_0.gguf', MODEL), (f'{H}/CED-GGUF/ced-small-f32.gguf', f'{W}/ced.gguf'),
                   ('https://huggingface.co/shiwano/beat-this-gguf/resolve/main/beat_this-final0.gguf', f'{W}/beat.gguf')):
        if not os.path.exists(f): subprocess.run(['curl', '-fsSL', '--retry', '5', '-C', '-', '-o', f + '.part', url], check=True); os.replace(f + '.part', f)


def cli(*a, **kw):
    cmd = [f'{BIN}/audiocpp_cli', '--backend', 'cpu', '--threads', str(os.cpu_count()), *a]
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    return subprocess.run(cmd, **kw)


def gen(take='0', *names):
    reqs = []
    for n, c in score().items():
        if names and n not in names: continue
        i = f'{n}_{take}'
        if os.path.exists(f'{G}/{i}.wav'): continue
        text = c['text'] + (' Steady tempo throughout, full arrangement from the first bar.' if n not in FREE else ' Consistent mood throughout.')
        if n not in VOCAL: text += ' Instrumental only.'
        o = {'lyrics': c['form'], 'language': 'unknown', 'duration_sec': c['sec'] + 16, 'bpm': c['bpm'], 'keyscale': c['key'],
             'timesignature': str(c['meter']), 'use_cot_caption': 'false', 'shift': 3.0, 'route': 'text2music'}
        if c['key'] == 'auto':  # leaving the key open lets the planner restate the description in its own words
            del o['keyscale']; o['use_cot_caption'] = 'true'
        reqs.append({'id': i, 'text': text, 'seed': zlib.crc32(i.encode()) % 100000, 'options': o})
    if not reqs: return
    json.dump(reqs, open(f'{W}/gen.json', 'w'))
    cli('--task', 'gen', '--family', 'ace_step', '--model', MODEL, '--session-option', 'ace_step.vae_tile_frames=320',
        '--session-option', 'ace_step.vae_tile_overlap_frames=32', '--request-sequence', f'{W}/gen.json', '--out-dir', G, '--peak-policy', 'lookahead', '--metrics', check=True)


def mono(a, sr, to):
    g = math.gcd(sr, to); return resample_poly(a.mean(1), to // g, sr // g).astype(np.float32)


def beats(a, sr):
    sf.write(f'{W}/bt.wav', mono(a, sr, 22050), 22050)
    cli('--task', 'midi', '--family', 'beat_this', '--model', f'{W}/beat.gguf', '--audio', f'{W}/bt.wav', '--out', f'{W}/bt.json', capture_output=True, check=True)
    d = json.load(open(f'{W}/bt.json')); return np.array(d['beats'], float), np.array(d['downbeats'], float)


def windows(a, sr, n=6):
    """AudioSet tags for n ten-second windows spread over the music."""
    x = mono(a, sr, 16000); reqs = []
    for k, t in enumerate(np.linspace(min(3, max(0, len(x) / 16000 - 10)), max(0, len(x) / 16000 - 10), n)):
        f = f'{W}/tg{k}.wav'; sf.write(f, x[int(t * 16000):int((t + 10) * 16000)], 16000); reqs.append({'audio': f, 'options': {'top_k': 200}})
    json.dump(reqs, open(f'{W}/tg.json', 'w'))
    o = cli('--task', 'cls', '--family', 'ced', '--model', f'{W}/ced.gguf', '--request-sequence', f'{W}/tg.json', capture_output=True, text=True).stdout
    return [{s['label']: s['score'] for s in json.loads(l.split('=', 1)[1])['data']['scores']} for l in o.splitlines() if l.startswith('custom_schema_output=')]


def mean_tags(R): return {l: sum(r.get(l, 0) for r in R) / len(R) for l in {l for r in R for l in r}}


VOICE = ('Singing', 'Male singing', 'Female singing', 'Child singing', 'Synthetic singing', 'Rapping', 'Speech', 'Vocal music', 'Choir', 'A capella', 'Chant', 'Yodeling')
PLAIN = {'Music', 'Musical instrument', 'Plucked string instrument', 'Keyboard (musical)', 'Bowed string instrument', 'Wind instrument, woodwind instrument'}


def grid(b, want):
    """Fits a steady beat: (seconds per beat, phase, share of beats on the grid)."""
    if len(b) < 8: return 60 / want, 0.0, 0.0
    d = np.diff(b); p0 = float(np.median(d))
    for k in (0.5, 2, 1.5, 2 / 3):
        if abs(p0 * k * want / 60 - 1) < 0.08 and abs(p0 * want / 60 - 1) > 0.1: p0 *= k
    # the period that lines up the most beats
    best = (-1, p0, 0.0)
    for p in np.concatenate([p0 * np.linspace(0.96, 1.04, 801), [60 / want]]):
        z = np.exp(2j * np.pi * b / p).mean()
        if abs(z) > best[0]: best = (abs(z), p, (np.angle(z) / (2 * np.pi)) * p)
    _, p, o = best
    for _ in range(3):
        idx = np.round((b - o) / p); keep = np.abs(b - (o + idx * p)) < 0.07
        if keep.sum() < 8: break
        p, o = (float(v) for v in np.polyfit(idx[keep], b[keep], 1))
    err = np.abs((b - o + p / 2) % p - p / 2)
    return float(p), float(o % p), float((err < 0.06).mean())


FPS = 22050 / 110


def onsets(a, sr):
    """Spectral flux about 200 times a second."""
    x = mono(a, sr, 22050); _, _, Z = stft(x, 22050, nperseg=1024, noverlap=1024 - 110)
    P = np.log1p(200 * np.abs(Z) / (np.abs(Z).max() + 1e-9))
    o = np.concatenate([[0], np.maximum(0, np.diff(P, axis=1)).mean(0)])
    o = np.maximum(0, o - uniform_filter1d(o, 100))
    return o / (o.std() + 1e-9)


def track(a, sr, b, p):
    """Follows the beat through slow drift. Returns one time per beat, smoothed, and how well the beats agree with it."""
    o = onsets(a, sr); n = len(o); t = np.arange(n) / FPS
    act = gaussian_filter1d(o, 2) * 0.5
    hit = np.zeros(n); idx = np.clip(np.round(np.asarray(b) * FPS).astype(int), 0, n - 1); hit[idx] = 1
    act = act + gaussian_filter1d(hit, 3) * 12
    P = p * FPS; lags = np.arange(int(P * 0.9), int(P * 1.1) + 1); pen = 400 * np.log(lags / P) ** 2
    sc = act.copy(); back = np.full(n, -1)
    for i in range(lags[0], n):
        L = lags[lags <= i]; c = sc[i - L] - pen[:len(L)]; j = int(c.argmax())
        if c[j] > 0: sc[i] = act[i] + c[j]; back[i] = i - L[j]
    i = n - int(P) + int(sc[n - int(P):].argmax()); path = []
    while i >= 0: path.append(i); i = back[i]
    T = t[path[::-1]]
    # a local straight-line fit over a few bars removes jitter and keeps drift
    k = np.arange(len(T)); S = np.empty_like(T); h = 8
    for j in k:
        lo, hi = max(0, j - h), min(len(T), j + h + 1); w = 1 - np.abs(k[lo:hi] - j) / (h + 1)
        m, c = np.polyfit(k[lo:hi] - j, T[lo:hi], 1, w=w); S[j] = c
    if len(b) < 8: return S, 0.0
    near = np.abs(b[:, None] - S[None]).min(1)
    return S, float((near < 0.06).mean())


def warp(a, sr, src, dst):
    """Time-stretches a so that each time in src lands on the matching time in dst, keeping pitch."""
    lib = ctypes.CDLL(ctypes.util.find_library('rubberband') or 'librubberband.so.2')
    vp, ui, fp = ctypes.c_void_p, ctypes.c_uint, ctypes.POINTER(ctypes.POINTER(ctypes.c_float))
    lib.rubberband_new.restype = vp; lib.rubberband_new.argtypes = [ui, ui, ctypes.c_int, ctypes.c_double, ctypes.c_double]
    lib.rubberband_study.argtypes = lib.rubberband_process.argtypes = [vp, fp, ui, ctypes.c_int]
    lib.rubberband_retrieve.argtypes = [vp, fp, ui]; lib.rubberband_retrieve.restype = ui
    lib.rubberband_available.argtypes = [vp]; lib.rubberband_available.restype = ctypes.c_int
    lib.rubberband_set_expected_input_duration.argtypes = lib.rubberband_set_max_process_size.argtypes = [vp, ui]
    lib.rubberband_set_key_frame_map.argtypes = [vp, ui, ctypes.POINTER(ui), ctypes.POINTER(ui)]
    lib.rubberband_delete.argtypes = [vp]
    n, ch = a.shape; B = 8192
    s = np.round(np.asarray(src) * sr).astype(int); d = np.round(np.asarray(dst) * sr).astype(int)
    r = (d[-1] - d[0]) / (s[-1] - s[0]); N = int(d[-1] + (n - s[-1]) * r)
    st = lib.rubberband_new(sr, ch, 0x10000000, N / n, 1.0)  # offline, both channels together
    lib.rubberband_set_expected_input_duration(st, n); lib.rubberband_set_max_process_size(st, B)
    x = np.ascontiguousarray(a.T, dtype=np.float32); buf = np.zeros((ch, B), np.float32)
    ptr = lambda arr, i=0: (ctypes.POINTER(ctypes.c_float) * ch)(*[arr[c, i:].ctypes.data_as(ctypes.POINTER(ctypes.c_float)) for c in range(ch)])
    for i in range(0, n, B): lib.rubberband_study(st, ptr(x, i), min(B, n - i), i + B >= n)
    keep = (s > 0) & (s < n) & (d > 0) & (d < N); s, d = s[keep], d[keep]
    lib.rubberband_set_key_frame_map(st, len(s), (ui * len(s))(*s.tolist()), (ui * len(s))(*d.tolist()))
    out = []
    for i in range(0, n, B):
        lib.rubberband_process(st, ptr(x, i), min(B, n - i), i + B >= n)
        while (m := lib.rubberband_available(st)) > 0: out.append(buf[:, :lib.rubberband_retrieve(st, ptr(buf), min(m, B))].copy())
    lib.rubberband_delete(st)
    y = np.concatenate(out, 1).T
    return np.pad(y, ((0, max(0, N - len(y))), (0, 0)))[:N]


def rms_db(a, sr, hop=0.5):
    n = int(sr * hop); m = a.mean(1); k = len(m) // n
    return 20 * np.log10(np.sqrt((m[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-6)


def span(e, hop, drop=15):
    """Median level and the time the music stops."""
    med = np.median(e[e > e.max() - 20]); live = np.where(e > med - drop)[0]
    return med, (live[-1] + 1) * hop if len(live) else len(e) * hop


def judge(*names):
    S = score()
    for f in sorted(glob.glob(f'{G}/*.wav')):
        i = os.path.basename(f)[:-4]; n = i.split('_')[0]
        if n not in S or (names and n not in names) or (os.path.exists(f'{G}/{i}.json') and not names): continue
        if os.path.exists(f'{G}/{i}.json') and json.load(open(f'{G}/{i}.json')).get('loop'): continue
        c = S[n]; a, sr = sf.read(f, dtype='float32')
        e = rms_db(a, sr); med, end = span(e, 0.5); live = a[:int(end * sr)]
        b, d = beats(a, sr); b = b[b < end]; d = d[d < end]
        p, o, steady = grid(b, c['bpm']); R = windows(live, sr); T = mean_tags(R)
        fit = sum(sorted((T.get(l, 0) for l in c['labels']), reverse=True)[:3])
        vs = [sum(r.get(l, 0) for l in VOICE) for r in R]; voc = float(np.mean(vs)); vmax = float(max(vs))
        e = e[8:max(9, int(end * 2) - 8)]; holes = float((e < med - 12).mean())
        off = abs(60 / p / c['bpm'] - 1)
        s = 2 * fit + T.get('Music', 0) - (0 if n in VOCAL else 4 * voc + 2 * max(0, vmax - 0.1)) - 4 * holes - 0.05 * max(0, c['sec'] - end + 8) - 0.05 * max(0, e.std() - 4)
        follow = steady
        if n in TEMPO:
            _, follow = track(live, sr, b, p)
            s += 0.5 * steady + follow - 20 * max(0, off - 0.04)
        elif n not in FREE: s += steady - 5 * max(0, off - 0.03)
        r = dict(score=round(float(s), 3), bpm=round(60 / p, 3), phase=o, steady=round(steady, 2), follow=round(follow, 2), fit=round(fit, 3), voc=round(voc, 3),
                 vmax=round(vmax, 3), holes=round(holes, 3), end=end, beats=[float(x) for x in b], down=[float(x) for x in d],
                 top=[l for l, _ in sorted(T.items(), key=lambda z: -z[1])[:10]], tags={l: round(v, 3) for l, v in sorted(T.items(), key=lambda z: -z[1])[:30]})
        json.dump(r, open(f'{G}/{i}.json', 'w'))
        print(f"{i:12} {s:5.2f} bpm={r['bpm']:.1f}/{c['bpm']} steady={steady:.2f}/{follow:.2f} fit={fit:.2f} voc={voc:.2f}/{vmax:.2f} holes={holes:.2f} end={end:.0f} {', '.join([l for l in r['top'] if l not in PLAIN][:5])}", flush=True)


def feats(a):
    """Chroma and coarse spectrum every 50 ms, for matching loop ends."""
    x = mono(a, SR, 11025); f, _, Z = stft(x, 11025, nperseg=4096, noverlap=4096 - 551); P = np.abs(Z) ** 2
    ok = (f > 80) & (f < 4000); pc = np.round(12 * np.log2(f[ok] / 440)) % 12
    C = np.stack([P[ok][pc == k].sum(0) for k in range(12)]); C = np.sqrt(C); C = C / (np.linalg.norm(C, axis=0) + 1e-9)
    edges = np.geomspace(60, 5000, 17); B = np.stack([P[(f >= lo) & (f < hi)].sum(0) for lo, hi in zip(edges, edges[1:])])
    B = np.log10(B + 1e-7); return C, B


NOTES = 'C C# D D# E F F# G G# A A# B'.split()
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def key_of(a, asked):
    """The major key whose notes suit the music, as a pitch class. The key asked for wins unless another fits clearly better."""
    x = mono(a, SR, 11025); f, _, Z = stft(x, 11025, nperseg=8192, noverlap=4096)
    ok = (f > 100) & (f < 2000); m = 12 * np.log2(f[ok] / 440) + 9; pc = np.round(m).astype(int) % 12
    Q = np.abs(Z[ok]); Q = np.maximum(Q / (np.median(Q, axis=0) + 1e-9) - 2, 0) * (np.cos(np.pi * (m - np.round(m))) ** 2)[:, None]
    v = np.array([Q[pc == k].sum() for k in range(12)])
    fit = np.array([max(np.corrcoef(v, np.roll(MAJOR, k))[0, 1], np.corrcoef(v, np.roll(MINOR, (k + 9) % 12))[0, 1]) for k in range(12)])
    best = int(np.nanargmax(fit))
    if asked == 'auto': return best
    root, mode = asked.split(); want = (NOTES.index(root) + (3 if mode == 'minor' else 0)) % 12
    return best if fit[best] > fit[want] + 0.12 else want


def find_loop(a, c, p, o, down, gridded, pick={}):
    bar = p * c['meter']; C, B = feats(a); fr = lambda t: int(round(t * 11025 / 551))
    e = rms_db(a, SR, 0.25); med, dur = span(e, 0.25, 10); dur = min(dur, len(a) / SR)
    if gridded:
        # which beat of the bar is the downbeat
        votes = np.bincount([int(round((t - o) / p)) % c['meter'] for t in down] or [0], minlength=c['meter'])
        first = o + int(votes.argmax()) * p
        starts = [first + k * bar for k in range(int(dur / bar)) if 1.0 <= first + k * bar <= max(16, dur - c['sec'] * 0.7)]
        nb = max(4, int(round(c['sec'] / bar / 4)) * 4)
        lens = [m * bar for m in sorted({nb + d for d in (8, 4, 0, -4, -8, -12, -16)} | {nb - 2, nb - 6}, reverse=True) if m >= 8 and m * bar > min(24, c['sec'] * 0.6)]
        if 'from' in pick: starts = [first + round((pick['from'] - first) / bar) * bar]
        if 'bars' in pick: lens = [pick['bars'] * bar]
    else:
        starts = list(np.arange(3, max(12, dur - c['sec'] * 0.8), 0.5)); lens = list(np.arange(max(20, c['sec'] - 20), c['sec'] + 4, 0.25))
        if 'from' in pick: starts = [pick['from']]
        if 'len' in pick: lens = [pick['len']]
    best = (1e9, starts[0] if starts else 1.0, lens[-1] if lens else min(c['sec'], dur - 8))
    w = int(min(3.0, max(2.0, bar)) * 20); pre = 20
    quiet = np.concatenate([[0], np.cumsum(e < med - 8)])
    for s in starts:
        i = fr(s)
        for L in lens:
            if s + L > dur - 1.5: continue
            j = fr(s + L); ww = min(w, C.shape[1] - j)
            if ww < 20 or i < pre: continue
            ch = 1 - (C[:, i - pre:i + ww] * C[:, j - pre:j + ww]).sum(0).mean()
            sp = np.abs(B[:, i - pre:i + ww] - B[:, j - pre:j + ww]).mean()
            u, v = int(s * 4), int((s + L) * 4); seg = e[u:v]
            cost = ch * 3 + sp + 6 * (quiet[v] - quiet[u]) / (v - u) + 0.03 * abs(L - c['sec']) + 0.06 * abs(e[u:u + 8].mean() - e[v - 8:v].mean())
            cost += 0.04 * max(0, np.percentile(seg, 90) - np.percentile(seg, 10) - 6) + 0.05 * max(0, med - np.median(seg) - 1)
            if gridded:
                m = int(round(L / bar)); cost += 0 if m % 8 == 0 else 0.08 if m % 4 == 0 else 0.2
            if cost < best[0]: best = (cost, s, L)
    return best


def ff(a, sr, chain):
    sf.write(f'{W}/fi.wav', a, sr, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{W}/fi.wav', '-af', chain, '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_f32le', f'{W}/fo.wav'], check=True)
    return sf.read(f'{W}/fo.wav', dtype='float32')[0]


def limit(y, ceil=0.89):
    """A gentle look-ahead limiter that wraps around the loop."""
    pk = np.abs(y).max(1)
    if pk.max() <= ceil: return y
    n = int(0.01 * SR); g = np.minimum(1, ceil / (pk + 1e-9))
    g = uniform_filter1d(minimum_filter1d(g, 4 * n, mode='wrap'), 2 * n, mode='wrap')
    return y * g[:, None]


def encode(n, c, y, M, info, pc):
    g = 10 ** ((c['lufs'] + 0.45 - pyloudnorm.Meter(SR).integrated_loudness(y)) / 20); y = limit(y * g).astype(np.float32)  # the encoder loses 0.45 dB
    pd = int(PAD * SR); sf.write(f'{W}/fo.wav', np.concatenate([y[-pd:], y, y[:pd]]), SR, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{W}/fo.wav', '-c:a', 'libmp3lame', '-b:a', '96k', f'{GAME}/assets/music/{n}.mp3'], check=True)
    M[n] = dict(len=round(len(y) / SR, 5), start=PAD, bpm=info.pop('bpm'), key=(pc - 7 + 6) % 12 - 6, **info)


def build(*names):
    S = score(); picks = json.load(open(PICKS)) if os.path.exists(PICKS) else {}
    mp = os.path.join(HERE, 'music.json'); M = json.load(open(mp)) if os.path.exists(mp) else {}
    os.makedirs(f'{GAME}/assets/music', exist_ok=True)
    for n, c in S.items():
        if names and n not in names: continue
        takes = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{G}/{n}_*.json')}
        if not takes: print('no take for', n); continue
        pick = picks.get(n, {}); pick = pick if isinstance(pick, dict) else {'take': pick}
        i = f'{n}_{pick["take"]}' if 'take' in pick else max(takes, key=lambda k: takes[k]['score']); r = takes[i]
        a, sr = sf.read(f'{G}/{i}.wav', dtype='float32'); p, o, down = 60 / r['bpm'], r['phase'], r['down']
        if r.get('loop'):  # composed by compose.py: already one exact loop
            assert sr == SR and (n not in TEMPO or r['bpm'] == TEMPO[n]), i
            root, mode = r['key'].split()
            encode(n, c, a, M, dict(bpm=r['bpm'], take=i), (NOTES.index(root) + (3 if mode == 'minor' else 0)) % 12)
            print(f'{n:10} {i:12} composed, len {len(a) / SR:5.1f}s', flush=True); json.dump(M, open(mp, 'w'), indent=0); continue
        a = ff(a, sr, 'highpass=f=35,equalizer=f=2200:t=q:w=1.2:g=-2.5,acompressor=threshold=-18dB:ratio=2:attack=20:release=250')
        k = 1.0; gridded = n in TEMPO or (n not in FREE and r['steady'] > 0.6)
        if n in TEMPO or (gridded and r['steady'] < 0.9 and 'beats' in r):
            q = 60 / c['bpm'] if n in TEMPO else p; k = q / p
            if abs(k - 1) > 0.12: print(f'WARNING {n}: {r["bpm"]} bpm is far from {c["bpm"]}')
            # a take that holds one tempo throughout is stretched evenly; others are followed beat by beat
            T = o + np.arange(int((len(a) / SR - o) / p)) * p if pick.get('rigid') else track(a, SR, np.array(r['beats']), p)[0]
            D = T[0] * k + np.arange(len(T)) * q
            a = warp(a, SR, T[::2] if len(T) % 2 else np.append(T[::2], T[-1]), D[::2] if len(T) % 2 else np.append(D[::2], D[-1]))
            down = list(np.interp(down, T, D)); p = q; o = D[0] % q
        cost, s, L = find_loop(a, c, p, o, down, gridded, pick)
        # cut just ahead of the downbeat so its attack stays whole
        lead = 0.01 if gridded else 0
        i0, N = int(round((s - lead) * SR)), int(round(L * SR))
        x = min(i0, int(SR * (min(p, 0.4) if gridded else 2.5)))
        y = a[i0:i0 + N].copy()
        # the audio just before the loop start fades in over the loop's last moments, so the seam is continuous
        t = np.linspace(0, 1, x, dtype=np.float32)[:, None]
        A, Bf = y[-x:], a[i0 - x:i0]; rho = float(np.clip((A * Bf).sum() / (np.sqrt((A * A).sum() * (Bf * Bf).sum()) + 1e-9), 0, 1))
        g1, g2 = np.cos(t * np.pi / 2), np.sin(t * np.pi / 2); norm = np.sqrt(g1 ** 2 + g2 ** 2 + 2 * rho * g1 * g2)
        y[-x:] = (A * g1 + Bf * g2) / norm
        pc = key_of(y, c['key'])
        encode(n, c, y, M, dict(bpm=round(60 / p, 2), take=i, at=round(s, 2)), pc)
        print(f'{n:10} {i:12} from {s:5.1f}s len {L:5.1f}s ({L / p / c["meter"]:.1f} bars) seam {cost:.2f} stretch {k:.3f} key {NOTES[pc]}', flush=True)
        json.dump(M, open(mp, 'w'), indent=0)
    manifest()


def manifest():
    ld = lambda f: json.load(open(os.path.join(HERE, f))) if os.path.exists(os.path.join(HERE, f)) else {}
    M, B = ld('music.json'), ld('built.json'); J = lambda v: json.dumps(v, separators=(',', ':'))
    rows = lambda d: ''.join(f'  {k}: {J(v)},\n' for k, v in sorted(d.items()))
    part = lambda kind: {k.split('/')[1]: v for k, v in B.items() if k.startswith(kind + '/')}
    open(f'{GAME}/js/sound/tracks.js', 'w').write(
        '// Generated by tests/big-lebowski/sound/music.py manifest.\n'
        '// assets/music/<name>.mp3 loops over [start, start + len]; the loop begins on a downbeat. `key` shifts G major onto the key of the track.\n'
        'export const TRACKS = {\n' + rows({k: {q: v[q] for q in ('len', 'start', 'bpm', 'key')} for k, v in M.items()}) + '};\n'
        '// assets/sfx/pack.bin: name -> [byte offset, bytes, [[start, length] of each take]].\n'
        'export const SAMPLES = {\n' + rows(part('sfx')) + '};\n'
        '// assets/amb/<name>.mp3 and assets/amb/loop_<name>.mp3 loop for this many seconds from 0.25.\n'
        'export const BEDS = {\n' + rows(part('amb')) + '};\n'
        'export const LOOPED = {\n' + rows(part('loop')) + '};\n')


if __name__ == '__main__':
    globals()[sys.argv[1]](*sys.argv[2:])
