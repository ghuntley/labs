"""The original score, generated with ACE-Step 1.5 (MIT) through audio.cpp and cut into seamless loops.

  python music.py setup
  python music.py gen [take] [names...]    render take N of each cue in score.txt into $SOUND_WORK/gen
  python music.py judge [names...]         measure every take: tempo, steadiness, style fit, stray vocals
  python music.py build [names...]         cut, master and encode the best take of each cue
  python music.py manifest                 write games/big-lebowski/js/sound/tracks.js

Tracks named in TEMPO (js/core/cues.js) are stretched to exactly that tempo and start on a downbeat.
"""
import glob, json, math, os, re, subprocess, sys, zlib
import numpy as np, soundfile as sf, pyloudnorm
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
        n, bpm, key, meter, sec, lufs, labels, text = [p.strip() for p in ln.split('|')]
        out[n] = dict(name=n, bpm=int(bpm), key=key, meter=int(meter), sec=float(sec), lufs=float(lufs), labels=[l.strip() for l in labels.split(';')], text=text)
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
        if n not in VOCAL: text += ' Instrumental only, no vocals.'
        reqs.append({'id': i, 'text': text, 'seed': zlib.crc32(i.encode()) % 100000,
                     'options': {'lyrics': '[Instrumental]', 'duration_sec': c['sec'] + 14, 'bpm': c['bpm'], 'keyscale': c['key'],
                                 'timesignature': str(c['meter']), 'use_cot_caption': 'false', 'shift': 3.0, 'route': 'text2music'}})
    if not reqs: return
    json.dump(reqs, open(f'{W}/gen.json', 'w'))
    cli('--task', 'gen', '--family', 'ace_step', '--model', MODEL, '--session-option', 'ace_step.vae_tile_frames=320',
        '--session-option', 'ace_step.vae_tile_overlap_frames=32', '--request-sequence', f'{W}/gen.json', '--out-dir', G, '--peak-policy', 'lookahead', '--metrics', check=True)


def mono(a, sr, to):
    g = math.gcd(sr, to); return resample_poly(a.mean(1), to // g, sr // g).astype(np.float32)


def beats(a, sr):
    sf.write(f'{W}/bt.wav', mono(a, sr, 22050), 22050)
    cli('--task', 'midi', '--family', 'beat_this', '--model', f'{W}/beat.gguf', '--audio', f'{W}/bt.wav', '--out', f'{W}/bt.json', capture_output=True, check=True)
    d = json.load(open(f'{W}/bt.json')); return np.array(d['beats']), np.array(d['downbeats'])


def tags(a, sr):
    x = mono(a, sr, 16000); reqs = []
    for k, t in enumerate(np.linspace(4, max(5, len(x) / 16000 - 22), 4)):
        f = f'{W}/tg{k}.wav'; sf.write(f, x[int(t * 16000):int((t + 10) * 16000)], 16000); reqs.append({'audio': f, 'options': {'top_k': 120}})
    json.dump(reqs, open(f'{W}/tg.json', 'w'))
    o = cli('--task', 'cls', '--family', 'ced', '--model', f'{W}/ced.gguf', '--request-sequence', f'{W}/tg.json', capture_output=True, text=True).stdout
    R = [{s['label']: s['score'] for s in json.loads(l.split('=', 1)[1])['data']['scores']} for l in o.splitlines() if l.startswith('custom_schema_output=')]
    return {l: sum(r.get(l, 0) for r in R) / len(R) for l in {l for r in R for l in r}}


def grid(b, want):
    """Fits a steady beat: (seconds per beat, phase, share of beats on the grid)."""
    if len(b) < 8: return 60 / want, 0.0, 0.0
    d = np.diff(b); p0 = float(np.median(d))
    for k in (0.5, 2, 1.5, 2 / 3):
        if abs(p0 * k * want / 60 - 1) < 0.06 and abs(p0 * want / 60 - 1) > 0.1: p0 *= k
    # the period that lines up the most beats
    best = (-1, p0, 0.0)
    for p in np.concatenate([p0 * np.linspace(0.97, 1.03, 601), [60 / want]]):
        z = np.exp(2j * np.pi * b / p).mean()
        if abs(z) > best[0]: best = (abs(z), p, (np.angle(z) / (2 * np.pi)) * p)
    _, p, o = best
    for _ in range(3):
        idx = np.round((b - o) / p); keep = np.abs(b - (o + idx * p)) < 0.07
        if keep.sum() < 8: break
        p, o = (float(v) for v in np.polyfit(idx[keep], b[keep], 1))
    err = np.abs((b - o + p / 2) % p - p / 2)
    return float(p), float(o % p), float((err < 0.06).mean())


def rms_db(a, sr, hop=0.5):
    n = int(sr * hop); m = a.mean(1); k = len(m) // n
    return 20 * np.log10(np.sqrt((m[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-6)


def judge(*names):
    S = score()
    for f in sorted(glob.glob(f'{G}/*.wav')):
        i = os.path.basename(f)[:-4]; n = i.split('_')[0]
        if n not in S or (names and n not in names) or (os.path.exists(f'{G}/{i}.json') and not names): continue
        c = S[n]; a, sr = sf.read(f, dtype='float32')
        b, d = beats(a, sr); p, o, steady = grid(b, c['bpm']); T = tags(a, sr)
        fit = sum(sorted((T.get(l, 0) for l in c['labels']), reverse=True)[:3])
        voc = sum(T.get(l, 0) for l in ('Singing', 'Male singing', 'Female singing', 'Rapping', 'Speech', 'Vocal music'))
        e = rms_db(a, sr); med = np.median(e[e > e.max() - 20]); live = np.where(e > med - 15)[0]
        end = (live[-1] + 1) * 0.5 if len(live) else len(a) / sr
        e = e[8:max(9, int(end * 2) - 8)]; holes = float((e < med - 12).mean())
        off = abs(60 / p / c['bpm'] - 1)
        s = 2 * fit + T.get('Music', 0) - (0 if n in VOCAL else 4 * voc) - 4 * holes - 0.05 * max(0, c['sec'] - end + 8) - 0.05 * max(0, e.std() - 4)
        if n not in FREE: s += steady - 10 * max(0, off - 0.03) * (2 if n in TEMPO else 0.5)
        r = dict(score=round(float(s), 3), bpm=round(60 / p, 2), phase=o, steady=round(steady, 2), fit=round(fit, 3), voc=round(voc, 3), holes=holes,
                 down=[float(x) for x in d], top=[l for l, _ in sorted(T.items(), key=lambda z: -z[1])[:8]])
        json.dump(r, open(f'{G}/{i}.json', 'w'))
        print(f"{i:12} {s:5.2f} bpm={r['bpm']}/{c['bpm']} steady={steady:.2f} fit={fit:.2f} voc={voc:.2f} holes={holes:.2f} {', '.join(r['top'][1:6])}", flush=True)


def feats(a):
    """Chroma and coarse spectrum every 50 ms, for matching loop ends."""
    x = mono(a, SR, 11025); f, _, Z = stft(x, 11025, nperseg=2048, noverlap=2048 - 551); P = np.abs(Z) ** 2
    ok = (f > 80) & (f < 4000); pc = np.round(12 * np.log2(f[ok] / 440)) % 12
    C = np.stack([P[ok][pc == k].sum(0) for k in range(12)]); C = C / (np.linalg.norm(C, axis=0) + 1e-9)
    edges = np.geomspace(60, 5000, 17); B = np.stack([P[(f >= lo) & (f < hi)].sum(0) for lo, hi in zip(edges, edges[1:])])
    B = np.log10(B + 1e-7); return C, B


def find_loop(a, c, p, o, down, steady):
    bar = p * c['meter']; C, B = feats(a); fr = lambda t: int(t * 11025 / 551)
    e = rms_db(a, SR, 0.25); med = np.median(e[e > e.max() - 20]); dur = (np.where(e > med - 10)[0][-1] + 1) * 0.25
    if steady > 0.6 and c['name'] not in FREE:
        # which beat of the bar is the downbeat
        votes = np.bincount([int(round((t - o) / p)) % c['meter'] for t in down] or [0], minlength=c['meter'])
        first = o + int(votes.argmax()) * p
        starts = [first + k * bar for k in range(int(dur / bar)) if 0.6 <= first + k * bar <= 14]
        nb = max(4, int(round(c['sec'] / bar / 4)) * 4)
        lens = [m * bar for m in (nb, nb - 4, nb + 4, nb - 8, nb - 2, nb - 12, nb - 6) if m >= 4]
    else:
        starts = list(np.arange(3, 12, 0.25)); lens = list(np.arange(max(16, c['sec'] - 20), c['sec'] + 4, 0.25))
    best = (1e9, 3.0, min(c['sec'], dur - 8))
    w = 40
    for s in starts:
        i = fr(s)
        for L in lens:
            if s + L > dur - 2.5: continue
            j = fr(s + L)
            if j + w > C.shape[1] or i < 10: continue
            ch = 1 - (C[:, i - 10:i + w] * C[:, j - 10:j + w]).sum(0).mean()
            sp = np.abs(B[:, i - 10:i + w] - B[:, j - 10:j + w]).mean()
            seg = e[int(s * 4):int((s + L) * 4)]
            cost = ch * 2 + sp + 3 * (seg < med - 10).mean() + 0.02 * abs(L - c['sec']) + 0.05 * abs(e[int(s * 4):int(s * 4) + 8].mean() - e[int((s + L) * 4) - 8:int((s + L) * 4)].mean())
            if cost < best[0]: best = (cost, s, L)
    return best


def ff(a, sr, chain):
    sf.write(f'{W}/fi.wav', a, sr, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{W}/fi.wav', '-af', chain, '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_f32le', f'{W}/fo.wav'], check=True)
    return sf.read(f'{W}/fo.wav', dtype='float32')[0]


def build(*names):
    S = score(); picks = json.load(open(PICKS)) if os.path.exists(PICKS) else {}
    mp = os.path.join(HERE, 'music.json'); M = json.load(open(mp)) if os.path.exists(mp) else {}
    os.makedirs(f'{GAME}/assets/music', exist_ok=True)
    for n, c in S.items():
        if names and n not in names: continue
        takes = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{G}/{n}_*.json')}
        if not takes: print('no take for', n); continue
        i = f'{n}_{picks[n]}' if n in picks else max(takes, key=lambda k: takes[k]['score']); r = takes[i]
        a, sr = sf.read(f'{G}/{i}.wav', dtype='float32'); p, o, down = 60 / r['bpm'], r['phase'], r['down']
        k = 1.0
        if n in TEMPO:
            k = r['bpm'] / c['bpm']
            if abs(k - 1) > 0.12: print(f'WARNING {n}: {r["bpm"]} bpm is far from {c["bpm"]}')
        chain = 'highpass=f=35,equalizer=f=2200:t=q:w=1.2:g=-2.5,acompressor=threshold=-18dB:ratio=2:attack=20:release=250'
        if abs(k - 1) > 0.0015: chain = f'rubberband=tempo={1 / k:.6f}:transients=crisp,' + chain
        else: k = 1.0
        a = ff(a, sr, chain); p *= k; o *= k; down = [t * k for t in down]
        if n in TEMPO: p = 60 / c['bpm']
        cost, s, L = find_loop(a, c, p, o, down, r['steady'])
        i0, N = int(round(s * SR)), int(round(L * SR))
        x = min(i0, int(SR * (min(p, 0.5) if n not in FREE and r['steady'] > 0.6 else 2.5)))
        y = a[i0:i0 + N].copy()
        # the audio just before the loop start fades in over the loop's last moments, so the seam is continuous
        t = np.linspace(0, 1, x, dtype=np.float32)[:, None]
        y[-x:] = y[-x:] * np.cos(t * np.pi / 2) + a[i0 - x:i0] * np.sin(t * np.pi / 2)
        g = 10 ** ((c['lufs'] - pyloudnorm.Meter(SR).integrated_loudness(y)) / 20); y *= g
        kn, ce = 0.7, 0.97; m = np.abs(y) > kn; y[m] = np.sign(y[m]) * (kn + (ce - kn) * np.tanh((np.abs(y[m]) - kn) / (ce - kn)))
        pd = int(PAD * SR); sf.write(f'{W}/fo.wav', np.concatenate([y[-pd:], y, y[:pd]]), SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{W}/fo.wav', '-c:a', 'libmp3lame', '-b:a', '96k', f'{GAME}/assets/music/{n}.mp3'], check=True)
        root, mode = c['key'].split(); pc = 'C C# D D# E F F# G G# A A# B'.split().index(root) + (3 if mode == 'minor' else 0)
        M[n] = dict(len=round(N / SR, 5), start=PAD, bpm=round(60 / p, 2), key=(pc - 7 + 6) % 12 - 6, take=i)
        print(f'{n:10} {i:12} from {s:5.1f}s len {L:5.1f}s seam {cost:.2f} stretch {k:.3f}', flush=True)
        json.dump(M, open(mp, 'w'), indent=0)
    manifest()


def manifest():
    ld = lambda f: json.load(open(os.path.join(HERE, f))) if os.path.exists(os.path.join(HERE, f)) else {}
    M, B = ld('music.json'), ld('built.json'); J = lambda v: json.dumps(v, separators=(',', ':'))
    rows = lambda d: ''.join(f'  {k}: {J(v)},\n' for k, v in sorted(d.items()))
    part = lambda kind: {k.split('/')[1]: v for k, v in B.items() if k.startswith(kind + '/')}
    open(f'{GAME}/js/sound/tracks.js', 'w').write(
        '// Generated by tests/big-lebowski/sound/music.py manifest.\n'
        '// assets/music/<name>.mp3 loops over [start, start + len]; the loop begins on a downbeat. `key` shifts G major onto the track's key.\n'
        'export const TRACKS = {\n' + rows({k: {q: v[q] for q in ('len', 'start', 'bpm', 'key')} for k, v in M.items()}) + '};\n'
        '// assets/sfx/pack.bin: name -> [byte offset, bytes, [[start, length] of each take]].\n'
        'export const SAMPLES = {\n' + rows(part('sfx')) + '};\n'
        '// assets/amb/<name>.mp3 and assets/amb/loop_<name>.mp3 loop for this many seconds from 0.25.\n'
        'export const BEDS = {\n' + rows(part('amb')) + '};\n'
        'export const LOOPED = {\n' + rows(part('loop')) + '};\n')


if __name__ == '__main__':
    globals()[sys.argv[1]](*sys.argv[2:])
