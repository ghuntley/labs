"""Masters the chosen takes and packs them per chapter for games/rendezvous-with-rama/js/voice.js.
  python pack.py QUEUE lines.json [--cache DIR] [--partial]
Each take is trimmed, overlong pauses are shortened, the level is matched (keeping a little of
each mood's own loudness), gently compressed and encoded as mono MP3.
"""
import argparse, collections, glob, hashlib, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from moods import MOODS
from jobs import line_id

GAME = os.path.normpath(os.path.join(HERE, '../../../games/rendezvous-with-rama'))
SR, TARGET, KBPS = 44100, -17.5, 48


def frames(a, n):
    k = len(a) // n
    return 20 * np.log10(np.sqrt((a[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-9)


def trim(a, longest=1.1):
    n = SR // 50; db = frames(a, n); on = np.where(db > max(db.max() - 40, -58))[0]
    if not len(on): return a
    keep, prev = [], on[0]
    for i, j in zip(on[:-1], on[1:]):
        if (j - i) / 50 > longest + 0.3:
            h = int(longest * 25); keep.append((prev, i + h)); prev = j - h
    keep.append((prev, on[-1]))
    out, f = [], int(0.02 * SR)
    for k, (i, j) in enumerate(keep):
        s = a[max(0, i * n - (int(0.06 * SR) if k == 0 else 0)):min(len(a), (j + 1) * n + (int(0.18 * SR) if k == len(keep) - 1 else 0))].copy()
        s[:f] *= np.linspace(0, 1, f); s[-f:] *= np.linspace(1, 0, f); out.append(s)
    return np.concatenate([np.zeros(int(0.03 * SR)), *out, np.zeros(int(0.05 * SR))])


def loudness(a):
    """Gated, roughly K-weighted level in dB."""
    w = sosfilt(butter(2, 120, 'high', fs=SR, output='sos'), a)
    w = w + 0.5 * sosfilt(butter(1, 1500, 'high', fs=SR, output='sos'), w)
    db = frames(w, SR // 20)
    if not len(db): return -60
    act = db[db > db.max() - 20]
    return 10 * np.log10(np.mean(10 ** (act / 10)))


def compress(a, thr=-22, ratio=2.5):
    n = SR // 200; db = frames(np.pad(a, (0, n)), n)
    over = np.maximum(0, db - thr) * (1 - 1 / ratio)
    g, cur = np.zeros_like(over), 0.0
    for i, o in enumerate(over):
        cur += (o - cur) * (0.5 if o > cur else 0.04); g[i] = cur
    return a * 10 ** (-np.interp(np.arange(len(a)), np.arange(len(g)) * n + n / 2, g) / 20)


def master(a, gain=0.0):
    a = sosfilt(butter(2, 70, 'high', fs=SR, output='sos'), trim(a.astype(np.float64)))
    a = a * 10 ** ((TARGET - loudness(a)) / 20)
    a = compress(a)
    a = a * 10 ** ((TARGET + gain - loudness(a)) / 20)
    # soft ceiling
    c = 0.7; m = np.abs(a) > c
    a[m] = np.sign(a[m]) * (c + (1 - c) * 0.9 * np.tanh((np.abs(a[m]) - c) / ((1 - c) * 0.9)))
    return a.astype(np.float32)


def encode(a):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-ar', '32000',
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.tobytes(), capture_output=True, check=True).stdout


def takes(q):
    """The best take of every line across all production phases."""
    best = {}
    for f in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(f)[:-5]
        if ph.startswith('a-'): continue  # auditions
        d = f'{q}/out/{ph}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
        for j in json.load(open(f)):
            if j['id'] + '.json' not in have: continue
            r = json.load(open(f"{d}/{j['id']}.json"))
            t = next((t for t in r['takes'] if t['i'] == r['best']), None)
            if not t: continue
            # a retake was asked for because the first take had a flaw the score may not see;
            # lines chosen for the trailer keep that performance in the game
            key = (t['ok'], t['score'] + (0.6 if 'retake' in ph else 0.1 if 'trailer' in ph else 0))
            if j['id'] not in best or key > best[j['id']][0]: best[j['id']] = (key, f"{d}/{j['id']}.flac", t)
    return best


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('q'); ap.add_argument('src'); ap.add_argument('--cache', default='/tmp/rd/mp3'); ap.add_argument('--partial', action='store_true')
    A = ap.parse_args(); os.makedirs(A.cache, exist_ok=True)
    lines = json.load(open(A.src)); best = takes(A.q)
    missing = [l for l in lines if line_id(l) not in best]
    if missing and not A.partial: sys.exit(f'{len(missing)} lines have no take, e.g. {missing[0]["text"]}')

    def one(l):
        i = line_id(l); _, src, _ = best[i]; c = f"{A.cache}/{os.path.basename(os.path.dirname(src))}-{i}"
        if not os.path.exists(c + '.json'):
            a, sr = sf.read(src, dtype='float32'); assert sr == SR
            a = master(a, MOODS.get(l['mood'], MOODS['tell'])[4])
            open(c + '.mp3', 'wb').write(encode(a)); json.dump(len(a) / SR, open(c + '.json', 'w'))
        return i, (open(c + '.mp3', 'rb').read(), json.load(open(c + '.json')))

    todo = {line_id(l): l for l in lines if line_id(l) in best}
    with ThreadPoolExecutor(4) as ex: clips = dict(ex.map(one, todo.values()))
    by = collections.defaultdict(list)
    for l in lines: by[l['ch']].append(l)
    os.makedirs(f'{GAME}/assets/voice', exist_ok=True)
    index, total, size = {}, 0, 0
    for ch, ls in sorted(by.items()):
        blob, idx = b'', []
        for l in ls:
            mp3, dur = clips.get(line_id(l), (b'', 0)); blob += mp3; idx += [len(mp3), round(dur * 100)]; total += dur
        if not blob: continue
        open(f'{GAME}/assets/voice/c{ch:02d}.bin', 'wb').write(blob); index[ch] = idx; size += len(blob)
    with open(f'{GAME}/js/voices.js', 'w') as f:
        script = '\n'.join(f"{l['ch']}|{l['who']}|{l['text']}" for l in lines)
        f.write('// Written by tests/rendezvous-with-rama/voice/pack.py: [bytes, centiseconds, ...] for each line of each chapter.\n')
        f.write(f"export const SCRIPT = '{hashlib.sha1(script.encode()).hexdigest()[:12]}'; // the words these clips speak\nexport const VOICES = {{\n")
        for ch, idx in index.items(): f.write(f'{ch}:[{",".join(map(str, idx))}],\n')
        f.write('};\n')
    print(f'{len(lines) - len(missing)}/{len(lines)} lines, {total / 60:.1f} min, {size / 1e6:.1f} MB')
